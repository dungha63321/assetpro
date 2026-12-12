import { Router } from 'express';
import { requireAuth } from '../auth.ts';
import { createRequest, getPool, sql, withTransaction } from '../db.ts';
import {
  dateOrNull,
  getActorJoinSql,
  HttpError,
  intOrNull,
  notifyUser,
  parsePagination,
  reqInt,
  reqStr,
  strOrNull,
} from '../helpers.ts';

const router = Router();
router.use(requireAuth);

router.get('/overview', async (req, res, next) => {
  try {
    const pool = await getPool();
    const eid = req.user!.employeeId;

    const result = await pool
      .request()
      .input('eid', sql.Int, eid)
      .input('uid', sql.Int, req.user!.userId)
      .query(`
        SELECT
          (SELECT COUNT(*) FROM AssetHistory WHERE Employee_ID = @eid AND End_Date IS NULL) AS activeAssets,
          (SELECT COUNT(*) FROM Handover WHERE Employee_ID = @eid) AS totalHandovers,
          (SELECT COUNT(*) FROM AssetDamageReport WHERE Employee_ID = @eid AND Report_Status LIKE N'%Chờ%') AS pendingReports,
          (SELECT COUNT(*) FROM Recall WHERE Employee_ID = @eid) AS recalledCount,
          (SELECT COUNT(*) FROM Notifications WHERE User_ID = @uid AND Is_Read = 0) AS unreadNotifications
      `);

    return res.json(result.recordset[0]);
  } catch (err) {
    return next(err);
  }
});

router.get('/asset-types', async (_req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query(`SELECT AssetType_ID, AssetType_Name FROM AssetType WHERE Is_Active = 1 ORDER BY AssetType_Name`);
    return res.json({ items: result.recordset });
  } catch (err) {
    return next(err);
  }
});

router.get('/assets', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const assetTypeId = intOrNull(req.query.assetTypeId);
    const status = strOrNull(req.query.status, 50);

    const pool = await getPool();
    const request = pool
      .request()
      .input('eid', sql.Int, req.user!.employeeId)
      .input('offset', sql.Int, offset)
      .input('pageSize', sql.Int, pageSize);

    const filters: string[] = ['ah.Employee_ID = @eid', 'ah.End_Date IS NULL'];
    if (search) {
      request.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search)');
    }
    if (assetTypeId) {
      request.input('assetTypeId', sql.Int, assetTypeId);
      filters.push('a.AssetType_ID = @assetTypeId');
    }
    if (status && status !== 'Tất cả') {
      request.input('status', sql.NVarChar(50), status);
      filters.push('(a.Asset_Status = @status OR ah.Usage_Status = @status)');
    }

    const whereSql = `WHERE ${filters.join(' AND ')}`;

    const countRes = await request.query(`
      SELECT COUNT(DISTINCT a.Asset_ID) AS total
      FROM AssetHistory ah
      INNER JOIN Asset a ON ah.Asset_ID = a.Asset_ID
      ${whereSql}
    `);

    const statsRes = await pool
      .request()
      .input('eid', sql.Int, req.user!.employeeId)
      .query(`
        SELECT
          COUNT(DISTINCT CASE WHEN ah.End_Date IS NULL THEN ah.Asset_ID END) AS totalAssigned,
          COUNT(DISTINCT CASE WHEN ah.End_Date IS NULL AND a.Asset_Status = N'Đang sử dụng' THEN ah.Asset_ID END) AS inUseCount,
          COUNT(DISTINCT CASE WHEN ah.End_Date IS NULL AND a.Warranty_Expiry IS NOT NULL AND a.Warranty_Expiry BETWEEN CAST(GETDATE() AS date) AND DATEADD(day, 30, CAST(GETDATE() AS date)) THEN ah.Asset_ID END) AS expiringWarranty,
          (SELECT COUNT(*) FROM Recall WHERE Employee_ID = @eid) AS recalledCount
        FROM AssetHistory ah
        INNER JOIN Asset a ON ah.Asset_ID = a.Asset_ID
        WHERE ah.Employee_ID = @eid
      `);

    const itemsRes = await request.query(`
      SELECT
        a.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        a.Asset_Status,
        a.Purchase_Date,
        a.Warranty_Expiry,
        a.Description,
        at.AssetType_ID,
        at.AssetType_Name,
        d.Department_Name,
        ah.Start_Date AS Assigned_Date,
        ah.Usage_Status,
        ah.Note AS History_Note
      FROM AssetHistory ah
      INNER JOIN Asset a ON ah.Asset_ID = a.Asset_ID
      INNER JOIN AssetType at ON a.AssetType_ID = at.AssetType_ID
      LEFT JOIN Department d ON a.Department_ID = d.Department_ID
      ${whereSql}
      ORDER BY ah.Start_Date DESC, a.Asset_ID DESC
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
    `);

    return res.json({
      items: itemsRes.recordset,
      total: countRes.recordset[0]?.total ?? 0,
      stats: statsRes.recordset[0],
      page,
      pageSize,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/assets/:id', async (req, res, next) => {
  try {
    const assetId = reqInt(req.params.id, 'tài sản');
    const pool = await getPool();

    const accessCheck = await pool
      .request()
      .input('aid', sql.Int, assetId)
      .input('eid', sql.Int, req.user!.employeeId)
      .query(`
        SELECT TOP 1 1 AS allowed
        FROM AssetHistory
        WHERE Asset_ID = @aid AND Employee_ID = @eid
        UNION
        SELECT TOP 1 1 AS allowed
        FROM Handover
        WHERE Asset_ID = @aid AND Employee_ID = @eid
      `);

    if (!accessCheck.recordset[0]) {
      throw new HttpError(403, 'Bạn chỉ được phép xem chi tiết tài sản được cấp phát cho mình.');
    }

    const assetRes = await pool
      .request()
      .input('aid', sql.Int, assetId)
      .query(`
        SELECT a.*, at.AssetType_Name, d.Department_Name
        FROM Asset a
        INNER JOIN AssetType at ON a.AssetType_ID = at.AssetType_ID
        LEFT JOIN Department d ON a.Department_ID = d.Department_ID
        WHERE a.Asset_ID = @aid
      `);

    const historyRes = await pool
      .request()
      .input('aid', sql.Int, assetId)
      .input('eid', sql.Int, req.user!.employeeId)
      .query(`
        SELECT ah.*, e.Full_Name
        FROM AssetHistory ah
        INNER JOIN Employee e ON ah.Employee_ID = e.Employee_ID
        WHERE ah.Asset_ID = @aid AND ah.Employee_ID = @eid
        ORDER BY ah.Start_Date DESC, ah.History_ID DESC
      `);

    return res.json({
      asset: assetRes.recordset[0] || null,
      history: historyRes.recordset,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/history', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const assetId = intOrNull(req.query.assetId);
    const usageStatus = strOrNull(req.query.usageStatus, 50);
    const startDate = dateOrNull(req.query.startDate);
    const endDate = dateOrNull(req.query.endDate);

    const pool = await getPool();
    const request = pool
      .request()
      .input('eid', sql.Int, req.user!.employeeId)
      .input('offset', sql.Int, offset)
      .input('pageSize', sql.Int, pageSize);

    const filters: string[] = ['ah.Employee_ID = @eid'];
    if (search) {
      request.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search OR ah.Note LIKE @search)');
    }
    if (assetId) {
      request.input('assetId', sql.Int, assetId);
      filters.push('ah.Asset_ID = @assetId');
    }
    if (usageStatus && usageStatus !== 'Tất cả') {
      request.input('usageStatus', sql.NVarChar(50), usageStatus);
      filters.push('ah.Usage_Status = @usageStatus');
    }
    if (startDate) {
      request.input('startDate', sql.Date, startDate);
      filters.push('ah.Start_Date >= @startDate');
    }
    if (endDate) {
      request.input('endDate', sql.Date, endDate);
      filters.push('ah.Start_Date <= @endDate');
    }

    const whereSql = `WHERE ${filters.join(' AND ')}`;

    const countRes = await request.query(`
      SELECT COUNT(*) AS total
      FROM AssetHistory ah
      INNER JOIN Asset a ON ah.Asset_ID = a.Asset_ID
      ${whereSql}
    `);

    const itemsRes = await request.query(`
      SELECT
        ah.History_ID,
        ah.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        ah.Start_Date,
        ah.End_Date,
        ah.Usage_Status,
        ah.Note,
        e.Full_Name AS Employee_Name
      FROM AssetHistory ah
      INNER JOIN Asset a ON ah.Asset_ID = a.Asset_ID
      INNER JOIN Employee e ON ah.Employee_ID = e.Employee_ID
      ${whereSql}
      ORDER BY ah.Start_Date DESC, ah.History_ID DESC
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
    `);

    return res.json({
      items: itemsRes.recordset,
      total: countRes.recordset[0]?.total ?? 0,
      page,
      pageSize,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/handovers', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);

    const pool = await getPool();
    const actorJoin = await getActorJoinSql(pool, 'Handover', 'Handover_By', 'h.Handover_By', 'hb');

    const request = pool
      .request()
      .input('eid', sql.Int, req.user!.employeeId)
      .input('offset', sql.Int, offset)
      .input('pageSize', sql.Int, pageSize);

    const filters: string[] = ['h.Employee_ID = @eid'];
    if (search) {
      request.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search OR h.Condition LIKE @search)');
    }
    const whereSql = `WHERE ${filters.join(' AND ')}`;

    const countRes = await request.query(`
      SELECT COUNT(*) AS total
      FROM Handover h
      INNER JOIN Asset a ON h.Asset_ID = a.Asset_ID
      ${whereSql}
    `);

    const itemsRes = await request.query(`
      SELECT
        h.Handover_ID,
        h.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        at.AssetType_Name,
        d.Department_Name,
        h.Handover_Date,
        h.Condition,
        h.Note,
        ${actorJoin.nameExpr} AS Handover_By_Name
      FROM Handover h
      INNER JOIN Asset a ON h.Asset_ID = a.Asset_ID
      INNER JOIN AssetType at ON a.AssetType_ID = at.AssetType_ID
      LEFT JOIN Department d ON a.Department_ID = d.Department_ID
      ${actorJoin.joinSql}
      ${whereSql}
      ORDER BY h.Handover_Date DESC, h.Handover_ID DESC
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
    `);

    return res.json({
      items: itemsRes.recordset,
      total: countRes.recordset[0]?.total ?? 0,
      page,
      pageSize,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/damage-reports', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const pool = await getPool();
    const procJoin = await getActorJoinSql(
      pool,
      'AssetDamageReport',
      'Processed_By',
      'r.Processed_By',
      'pb'
    );

    const countRes = await pool
      .request()
      .input('eid', sql.Int, req.user!.employeeId)
      .query(`SELECT COUNT(*) AS total FROM AssetDamageReport WHERE Employee_ID = @eid`);

    const itemsRes = await pool
      .request()
      .input('eid', sql.Int, req.user!.employeeId)
      .input('offset', sql.Int, offset)
      .input('pageSize', sql.Int, pageSize)
      .query(`
        SELECT
          r.Report_ID,
          r.Asset_ID,
          a.Asset_Code,
          a.Asset_Name,
          r.Report_Date,
          r.Damage_Description,
          r.Report_Status,
          r.Processed_Date,
          r.Note,
          ${procJoin.nameExpr} AS Processed_By_Name
        FROM AssetDamageReport r
        INNER JOIN Asset a ON r.Asset_ID = a.Asset_ID
        ${procJoin.joinSql}
        WHERE r.Employee_ID = @eid
        ORDER BY r.Report_Date DESC, r.Report_ID DESC
        OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
      `);

    return res.json({
      items: itemsRes.recordset,
      total: countRes.recordset[0]?.total ?? 0,
      page,
      pageSize,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/damage-reports', async (req, res, next) => {
  try {
    const assetId = reqInt(req.body?.assetId, 'tài sản');
    const damageDescription = reqStr(req.body?.damageDescription, 'mô tả sự cố / hư hỏng', 255);
    const note = strOrNull(req.body?.note, 255);

    const reportId = await withTransaction(async (tx) => {
      // Verify the asset is assigned to this employee (active AssetHistory or Handover)
      const checkRes = await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('eid', sql.Int, req.user!.employeeId)
        .query(`
          SELECT TOP 1 a.Asset_Code, a.Asset_Name
          FROM Asset a
          WHERE a.Asset_ID = @aid
            AND (
              EXISTS (SELECT 1 FROM AssetHistory ah WHERE ah.Asset_ID = @aid AND ah.Employee_ID = @eid AND ah.End_Date IS NULL)
              OR EXISTS (SELECT 1 FROM Handover h WHERE h.Asset_ID = @aid AND h.Employee_ID = @eid)
            )
        `);

      const asset = checkRes.recordset[0];
      if (!asset) {
        throw new HttpError(403, 'Bạn chỉ có thể báo cáo hỏng đối với tài sản đang được cấp cho bạn.');
      }

      const insertRes = await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('eid', sql.Int, req.user!.employeeId)
        .input('desc', sql.NVarChar(255), damageDescription)
        .input('note', sql.NVarChar(255), note)
        .query(`
          INSERT INTO AssetDamageReport (Asset_ID, Employee_ID, Report_Date, Damage_Description, Report_Status, Note)
          OUTPUT INSERTED.Report_ID
          VALUES (@aid, @eid, CAST(GETDATE() AS date), @desc, N'Chờ xử lý', @note)
        `);

      // Notify all active ADMIN users
      const adminsRes = await createRequest(tx).query(`
        SELECT u.User_ID
        FROM Users u
        INNER JOIN Role r ON u.Role_ID = r.Role_ID
        WHERE u.Is_Active = 1 AND r.Is_Active = 1
          AND LOWER(LTRIM(RTRIM(r.Role_Name))) IN ('admin', 'administrator', N'quản trị viên', 'quan tri vien')
      `);

      for (const adminRow of adminsRes.recordset) {
        await notifyUser(
          () => createRequest(tx),
          adminRow.User_ID,
          `Báo cáo hỏng tài sản ${asset.Asset_Code}`,
          `${req.user!.fullName} đã báo cáo sự cố cho tài sản ${asset.Asset_Name}: ${damageDescription}`,
          'DAMAGE_REPORT'
        );
      }

      return insertRes.recordset[0].Report_ID;
    });

    return res.status(201).json({ ok: true, reportId, message: 'Đã gửi báo cáo tài sản hỏng.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
