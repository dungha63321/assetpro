import { Router } from 'express';
import { hashPassword, normalizeRole, requireAdmin, requireAuth } from '../auth.ts';
import { getPool, sql } from '../db.ts';
import {
  dateOrNull,
  HttpError,
  intOrNull,
  numOrNull,
  parsePagination,
  reqInt,
  reqStr,
  strOrNull,
} from '../helpers.ts';

const router = Router();
router.use(requireAuth, requireAdmin);

/* ========================== DASHBOARD & REPORTS ========================== */

router.get('/dashboard', async (req, res, next) => {
  try {
    const startDate = dateOrNull(req.query.startDate);
    const endDate = dateOrNull(req.query.endDate);
    const pool = await getPool();

    const runDashboardQuery = async (name: string, query: () => Promise<any>) => {
      const started = Date.now();
      console.log(`[Dashboard] Bắt đầu: ${name}`);

      try {
        const result = await query();
        console.log(`[Dashboard] Hoàn thành: ${name} - ${Date.now() - started}ms`);
        return result;
      } catch (error) {
        console.error(`[Dashboard] LỖI: ${name} - ${Date.now() - started}ms`, error);
        throw error;
      }
    };

    const kpiRes = await runDashboardQuery('KPI tài sản', () =>
  pool.request().query(`
    SELECT
      COUNT(*) AS totalAssets,
      SUM(CASE WHEN Asset_Status LIKE N'%Đang sử dụng%' THEN 1 ELSE 0 END) AS inUseAssets,
      SUM(CASE WHEN Asset_Status LIKE N'%Bảo trì%' OR Asset_Status LIKE N'%bảo trì%' THEN 1 ELSE 0 END) AS maintenanceAssets,
      SUM(CASE WHEN Asset_Status LIKE N'%Thanh lý%' OR Asset_Status LIKE N'%thanh lý%' THEN 1 ELSE 0 END) AS disposedAssets,
      SUM(CASE WHEN Asset_Status LIKE N'%Ngừng%' THEN 1 ELSE 0 END) AS inactiveAssets,
      SUM(CASE WHEN Asset_Status LIKE N'%Sẵn sàng%' OR Asset_Status LIKE N'%Chờ%' THEN 1 ELSE 0 END) AS readyAssets
    FROM Asset
  `)
);

    const byStatusRes = await runDashboardQuery('Thống kê trạng thái', () => pool.request().query(`
      SELECT Asset_Status AS status, COUNT(*) AS count
      FROM Asset
      GROUP BY Asset_Status
      ORDER BY count DESC
    `)
    );

    const byTypeRes = await runDashboardQuery('Thống kê loại tài sản', () => pool.request().query(`
      SELECT at.AssetType_ID, at.AssetType_Name AS name, COUNT(a.Asset_ID) AS count
      FROM AssetType at
      LEFT JOIN Asset a ON at.AssetType_ID = a.AssetType_ID
      GROUP BY at.AssetType_ID, at.AssetType_Name
      ORDER BY count DESC, at.AssetType_Name ASC
    `)
    );

    const seriesReq = pool.request();
    let handoverWhere = '';
    let recallWhere = '';
    if (startDate) {
      seriesReq.input('sDate', sql.Date, startDate);
      handoverWhere += ' AND Handover_Date >= @sDate';
      recallWhere += ' AND Recall_Date >= @sDate';
    }
    if (endDate) {
      seriesReq.input('eDate', sql.Date, endDate);
      handoverWhere += ' AND Handover_Date <= @eDate';
      recallWhere += ' AND Recall_Date <= @eDate';
    }

    const timelineRes = await runDashboardQuery('Biểu đồ bàn giao và thu hồi', () => seriesReq.query(`
      WITH Dates AS (
        SELECT CONVERT(varchar(7), Handover_Date, 120) AS Period, 1 AS HandoverCnt, 0 AS RecallCnt
        FROM Handover WHERE 1=1 ${handoverWhere}
        UNION ALL
        SELECT CONVERT(varchar(7), Recall_Date, 120) AS Period, 0 AS HandoverCnt, 1 AS RecallCnt
        FROM Recall WHERE 1=1 ${recallWhere}
      )
      SELECT TOP 12 Period AS period, SUM(HandoverCnt) AS handovers, SUM(RecallCnt) AS recalls
      FROM Dates
      WHERE Period IS NOT NULL
      GROUP BY Period
      ORDER BY Period ASC
    `)
    );

    const totalsFlowRes = await runDashboardQuery('Tổng bàn giao và thu hồi', () => seriesReq.query(`
      SELECT
        (SELECT COUNT(*) FROM Handover WHERE 1=1 ${handoverWhere}) AS totalHandovers,
        (SELECT COUNT(*) FROM Recall WHERE 1=1 ${recallWhere}) AS totalRecalls
    `)
    );

    const recentAssetsRes = await runDashboardQuery('Tài sản mới nhất', () => pool.request().query(`
      SELECT TOP 8
        a.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        at.AssetType_Name,
        d.Department_Name,
        a.Asset_Status,
        a.Purchase_Date,
        a.Purchase_Price
      FROM Asset a
      INNER JOIN AssetType at ON a.AssetType_ID = at.AssetType_ID
      LEFT JOIN Department d ON a.Department_ID = d.Department_ID
      ORDER BY a.Asset_ID DESC
    `)
    );

    const extraRes = await runDashboardQuery('Thống kê bổ sung', () => pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM Department WHERE Is_Active = 1) AS totalDepartments,
        (SELECT COUNT(*) FROM Employee WHERE Status = 1) AS totalEmployees,
        (SELECT COUNT(*) FROM AssetDamageReport WHERE Report_Status LIKE N'%Chờ%') AS pendingDamageReports,
        (SELECT COALESCE(SUM(Purchase_Price), 0) FROM Asset) AS totalAssetValue
    `)
    );

    return res.json({
      kpi: kpiRes.recordset[0],
      extra: extraRes.recordset[0],
      byStatus: byStatusRes.recordset,
      byType: byTypeRes.recordset,
      timeline: timelineRes.recordset,
      flowTotals: totalsFlowRes.recordset[0],
      recentAssets: recentAssetsRes.recordset,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/reports/summary', async (req, res, next) => {
  try {
    const startDate = dateOrNull(req.query.startDate);
    const endDate = dateOrNull(req.query.endDate);
    const pool = await getPool();

    const byDeptRes = await pool.request().query(`
      SELECT
        d.Department_ID,
        d.Department_Name,
        COUNT(a.Asset_ID) AS assetCount,
        COALESCE(SUM(a.Purchase_Price), 0) AS totalValue,
        SUM(CASE WHEN a.Asset_Status LIKE N'%Đang sử dụng%' THEN 1 ELSE 0 END) AS inUseCount,
        SUM(CASE WHEN a.Asset_Status LIKE N'%Bảo trì%' THEN 1 ELSE 0 END) AS maintenanceCount
      FROM Department d
      LEFT JOIN Asset a ON d.Department_ID = a.Department_ID
      GROUP BY d.Department_ID, d.Department_Name
      ORDER BY assetCount DESC
    `);

    const depReq = pool.request();
    let dateCond = '';
    if (startDate) {
      depReq.input('sd', sql.Date, startDate);
      dateCond += ' AND dp.Depreciation_Date >= @sd';
    }
    if (endDate) {
      depReq.input('ed', sql.Date, endDate);
      dateCond += ' AND dp.Depreciation_Date <= @ed';
    }

    const depRes = await depReq.query(`
      SELECT
        COALESCE(SUM(dp.Original_Value), 0) AS totalOriginal,
        COALESCE(SUM(dp.Depreciation_Amount), 0) AS totalDepreciated,
        COALESCE(SUM(dp.Remaining_Value), 0) AS totalRemaining
      FROM Depreciation dp
      WHERE 1=1 ${dateCond}
    `);

    const maintCostRes = await pool.request().query(`
      SELECT
        COUNT(*) AS totalMaintenance,
        COALESCE(SUM(Cost), 0) AS totalMaintenanceCost
      FROM Maintenance
    `);

    const disposalValRes = await pool.request().query(`
      SELECT
        COUNT(*) AS totalDisposals,
        COALESCE(SUM(Disposal_Value), 0) AS totalDisposalValue
      FROM Disposal
    `);

    return res.json({
      byDepartment: byDeptRes.recordset,
      depreciation: depRes.recordset[0],
      maintenance: maintCostRes.recordset[0],
      disposal: disposalValRes.recordset[0],
    });
  } catch (err) {
    return next(err);
  }
});

/* ========================== ASSET TYPES ========================== */

router.get('/asset-types', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const status = strOrNull(req.query.status, 20);
    const all = req.query.all === 'true';

    const pool = await getPool();
    const statsRes = await pool.request().query(`
      SELECT
        COUNT(*) AS totalTypes,
        SUM(CASE WHEN Is_Active = 1 THEN 1 ELSE 0 END) AS activeTypes,
        SUM(CASE WHEN Is_Active = 0 THEN 1 ELSE 0 END) AS inactiveTypes,
        (SELECT COUNT(*) FROM Asset) AS totalLinkedAssets
      FROM AssetType
    `);

    if (all) {
      const allRes = await pool
        .request()
        .query(`SELECT AssetType_ID, AssetType_Name, Description, Is_Active FROM AssetType ORDER BY AssetType_Name`);
      return res.json({ items: allRes.recordset, stats: statsRes.recordset[0] });
    }

    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(at.AssetType_Name LIKE @search OR at.Description LIKE @search OR CAST(at.AssetType_ID AS nvarchar(20)) LIKE @search)');
    }
    if (status === 'active') {
      filters.push('at.Is_Active = 1');
    } else if (status === 'inactive') {
      filters.push('at.Is_Active = 0');
    }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const countRes = await reqObj.query(`SELECT COUNT(*) AS total FROM AssetType at ${whereSql}`);
    const itemsRes = await reqObj.query(`
      SELECT
        at.AssetType_ID,
        at.AssetType_Name,
        at.Description,
        at.Is_Active,
        COUNT(a.Asset_ID) AS Asset_Count
      FROM AssetType at
      LEFT JOIN Asset a ON at.AssetType_ID = a.AssetType_ID
      ${whereSql}
      GROUP BY at.AssetType_ID, at.AssetType_Name, at.Description, at.Is_Active
      ORDER BY at.AssetType_ID DESC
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

router.post('/asset-types', async (req, res, next) => {
  try {
    const name = reqStr(req.body?.assetTypeName, 'tên loại tài sản', 100);
    const description = strOrNull(req.body?.description, 255);
    const isActive = req.body?.isActive !== false;

    const pool = await getPool();
    const dup = await pool
      .request()
      .input('name', sql.NVarChar(100), name)
      .query(`SELECT TOP 1 AssetType_ID FROM AssetType WHERE LOWER(AssetType_Name) = LOWER(@name)`);
    if (dup.recordset[0]) {
      throw new HttpError(409, 'Tên loại tài sản đã tồn tại.');
    }

    const result = await pool
      .request()
      .input('name', sql.NVarChar(100), name)
      .input('desc', sql.NVarChar(255), description)
      .input('active', sql.Bit, isActive ? 1 : 0)
      .query(`
        INSERT INTO AssetType (AssetType_Name, Description, Is_Active)
        OUTPUT INSERTED.*
        VALUES (@name, @desc, @active)
      `);

    return res.status(201).json({ item: result.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/asset-types/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'loại tài sản');
    const name = reqStr(req.body?.assetTypeName, 'tên loại tài sản', 100);
    const description = strOrNull(req.body?.description, 255);
    const isActive = req.body?.isActive !== false;

    const pool = await getPool();
    const dup = await pool
      .request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar(100), name)
      .query(`SELECT TOP 1 AssetType_ID FROM AssetType WHERE LOWER(AssetType_Name) = LOWER(@name) AND AssetType_ID <> @id`);
    if (dup.recordset[0]) {
      throw new HttpError(409, 'Tên loại tài sản đã tồn tại.');
    }

    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar(100), name)
      .input('desc', sql.NVarChar(255), description)
      .input('active', sql.Bit, isActive ? 1 : 0)
      .query(`
        UPDATE AssetType
        SET AssetType_Name = @name, Description = @desc, Is_Active = @active
        OUTPUT INSERTED.*
        WHERE AssetType_ID = @id
      `);

    if (!result.recordset[0]) {
      throw new HttpError(404, 'Không tìm thấy loại tài sản.');
    }
    return res.json({ item: result.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/asset-types/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'loại tài sản');
    const pool = await getPool();
    const refCheck = await pool
      .request()
      .input('id', sql.Int, id)
      .query(`SELECT COUNT(*) AS cnt FROM Asset WHERE AssetType_ID = @id`);

    if ((refCheck.recordset[0]?.cnt ?? 0) > 0) {
      throw new HttpError(
        409,
        'Loại tài sản đang được gắn với tài sản trong hệ thống, không thể xóa.'
      );
    }

    const delRes = await pool
      .request()
      .input('id', sql.Int, id)
      .query(`DELETE FROM AssetType WHERE AssetType_ID = @id`);
    if (delRes.rowsAffected[0] === 0) {
      throw new HttpError(404, 'Không tìm thấy loại tài sản.');
    }
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/* ========================== DEPARTMENTS ========================== */

router.get('/departments', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const status = strOrNull(req.query.status, 20);
    const all = req.query.all === 'true';

    const pool = await getPool();
    const statsRes = await pool.request().query(`
      SELECT
        COUNT(*) AS totalDepartments,
        SUM(CASE WHEN Is_Active = 1 THEN 1 ELSE 0 END) AS activeDepartments,
        SUM(CASE WHEN Is_Active = 0 THEN 1 ELSE 0 END) AS inactiveDepartments,
        (SELECT COUNT(*) FROM Employee) AS totalEmployees
      FROM Department
    `);

    if (all) {
      const allRes = await pool
        .request()
        .query(`SELECT Department_ID, Department_Name, Description, Is_Active FROM Department ORDER BY Department_Name`);
      return res.json({ items: allRes.recordset, stats: statsRes.recordset[0] });
    }

    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(d.Department_Name LIKE @search OR d.Description LIKE @search)');
    }
    if (status === 'active') filters.push('d.Is_Active = 1');
    else if (status === 'inactive') filters.push('d.Is_Active = 0');

    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countRes = await reqObj.query(`SELECT COUNT(*) AS total FROM Department d ${whereSql}`);
    const itemsRes = await reqObj.query(`
      SELECT
        d.Department_ID,
        d.Department_Name,
        d.Description,
        d.Is_Active,
        (SELECT COUNT(*) FROM Employee e WHERE e.Department_ID = d.Department_ID) AS Employee_Count,
        (SELECT COUNT(*) FROM Asset a WHERE a.Department_ID = d.Department_ID) AS Asset_Count
      FROM Department d
      ${whereSql}
      ORDER BY d.Department_ID DESC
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

router.post('/departments', async (req, res, next) => {
  try {
    const name = reqStr(req.body?.departmentName, 'tên phòng ban', 100);
    const description = strOrNull(req.body?.description, 255);
    const isActive = req.body?.isActive !== false;

    const pool = await getPool();
    const dup = await pool
      .request()
      .input('name', sql.NVarChar(100), name)
      .query(`SELECT TOP 1 Department_ID FROM Department WHERE LOWER(Department_Name) = LOWER(@name)`);
    if (dup.recordset[0]) {
      throw new HttpError(409, 'Tên phòng ban đã tồn tại.');
    }

    const result = await pool
      .request()
      .input('name', sql.NVarChar(100), name)
      .input('desc', sql.NVarChar(255), description)
      .input('active', sql.Bit, isActive ? 1 : 0)
      .query(`
        INSERT INTO Department (Department_Name, Description, Is_Active)
        OUTPUT INSERTED.*
        VALUES (@name, @desc, @active)
      `);

    return res.status(201).json({ item: result.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/departments/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'phòng ban');
    const name = reqStr(req.body?.departmentName, 'tên phòng ban', 100);
    const description = strOrNull(req.body?.description, 255);
    const isActive = req.body?.isActive !== false;

    const pool = await getPool();
    const dup = await pool
      .request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar(100), name)
      .query(`SELECT TOP 1 Department_ID FROM Department WHERE LOWER(Department_Name) = LOWER(@name) AND Department_ID <> @id`);
    if (dup.recordset[0]) {
      throw new HttpError(409, 'Tên phòng ban đã tồn tại.');
    }

    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar(100), name)
      .input('desc', sql.NVarChar(255), description)
      .input('active', sql.Bit, isActive ? 1 : 0)
      .query(`
        UPDATE Department
        SET Department_Name = @name, Description = @desc, Is_Active = @active
        OUTPUT INSERTED.*
        WHERE Department_ID = @id
      `);

    if (!result.recordset[0]) throw new HttpError(404, 'Không tìm thấy phòng ban.');
    return res.json({ item: result.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/departments/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'phòng ban');
    const pool = await getPool();
    const refCheck = await pool.request().input('id', sql.Int, id).query(`
      SELECT
        (SELECT COUNT(*) FROM Employee WHERE Department_ID = @id) AS empCnt,
        (SELECT COUNT(*) FROM Asset WHERE Department_ID = @id) AS assetCnt,
        (SELECT COUNT(*) FROM Transfer WHERE From_Department_ID = @id OR To_Department_ID = @id) AS transferCnt
    `);
    const ref = refCheck.recordset[0];
    if (ref.empCnt > 0 || ref.assetCnt > 0 || ref.transferCnt > 0) {
      throw new HttpError(
        409,
        'Khi phòng ban đang có nhân viên, tài sản hoặc phiếu điều chuyển liên quan, không thể xóa.'
      );
    }

    const delRes = await pool
      .request()
      .input('id', sql.Int, id)
      .query(`DELETE FROM Department WHERE Department_ID = @id`);
    if (delRes.rowsAffected[0] === 0) throw new HttpError(404, 'Không tìm thấy phòng ban.');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/* ========================== EMPLOYEES ========================== */

router.get('/employees', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const departmentId = intOrNull(req.query.departmentId);
    const status = strOrNull(req.query.status, 20);
    const all = req.query.all === 'true';

    const pool = await getPool();
    const statsRes = await pool.request().query(`
      SELECT
        COUNT(*) AS totalEmployees,
        SUM(CASE WHEN Status = 1 THEN 1 ELSE 0 END) AS activeEmployees,
        SUM(CASE WHEN Status = 0 THEN 1 ELSE 0 END) AS inactiveEmployees,
        (SELECT COUNT(*) FROM Users) AS linkedAccounts
      FROM Employee
    `);

    if (all) {
      const allRes = await pool.request().query(`
        SELECT e.Employee_ID, e.Full_Name, e.Department_ID, d.Department_Name, e.Position, e.Status
        FROM Employee e
        LEFT JOIN Department d ON e.Department_ID = d.Department_ID
        ORDER BY e.Full_Name
      `);
      return res.json({ items: allRes.recordset, stats: statsRes.recordset[0] });
    }

    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(e.Full_Name LIKE @search OR e.Email LIKE @search OR e.Phone LIKE @search OR e.Position LIKE @search)');
    }
    if (departmentId) {
      reqObj.input('departmentId', sql.Int, departmentId);
      filters.push('e.Department_ID = @departmentId');
    }
    if (status === 'active') filters.push('e.Status = 1');
    else if (status === 'inactive') filters.push('e.Status = 0');

    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countRes = await reqObj.query(`SELECT COUNT(*) AS total FROM Employee e ${whereSql}`);
    const itemsRes = await reqObj.query(`
      SELECT
        e.Employee_ID,
        e.Full_Name,
        e.Gender,
        e.Date_Of_Birth,
        e.Phone,
        e.Email,
        e.Address,
        e.Department_ID,
        d.Department_Name,
        e.Position,
        e.Status,
        (SELECT COUNT(*) FROM AssetHistory ah WHERE ah.Employee_ID = e.Employee_ID AND ah.End_Date IS NULL) AS Assigned_Assets
      FROM Employee e
      LEFT JOIN Department d ON e.Department_ID = d.Department_ID
      ${whereSql}
      ORDER BY e.Employee_ID DESC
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

router.post('/employees', async (req, res, next) => {
  try {
    const fullName = reqStr(req.body?.fullName, 'họ và tên', 100);
    const gender =
      req.body?.gender === undefined || req.body?.gender === null || req.body?.gender === ''
        ? null
        : Boolean(req.body.gender);
    const dob = dateOrNull(req.body?.dateOfBirth);
    const phone = strOrNull(req.body?.phone, 20);
    const email = strOrNull(req.body?.email, 100);
    const address = strOrNull(req.body?.address, 255);
    const departmentId = reqInt(req.body?.departmentId, 'phòng ban');
    const position = strOrNull(req.body?.position, 100);
    const status = req.body?.status !== false;

    const pool = await getPool();
    const result = await pool
      .request()
      .input('fullName', sql.NVarChar(100), fullName)
      .input('gender', sql.Bit, gender === null ? null : gender ? 1 : 0)
      .input('dob', sql.Date, dob)
      .input('phone', sql.NVarChar(20), phone)
      .input('email', sql.NVarChar(100), email)
      .input('address', sql.NVarChar(255), address)
      .input('deptId', sql.Int, departmentId)
      .input('position', sql.NVarChar(100), position)
      .input('status', sql.Bit, status ? 1 : 0)
      .query(`
        INSERT INTO Employee (Full_Name, Gender, Date_Of_Birth, Phone, Email, Address, Department_ID, Position, Status)
        OUTPUT INSERTED.*
        VALUES (@fullName, @gender, @dob, @phone, @email, @address, @deptId, @position, @status)
      `);

    return res.status(201).json({ item: result.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/employees/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'nhân viên');
    const fullName = reqStr(req.body?.fullName, 'họ và tên', 100);
    const gender =
      req.body?.gender === undefined || req.body?.gender === null || req.body?.gender === ''
        ? null
        : Boolean(req.body.gender);
    const dob = dateOrNull(req.body?.dateOfBirth);
    const phone = strOrNull(req.body?.phone, 20);
    const email = strOrNull(req.body?.email, 100);
    const address = strOrNull(req.body?.address, 255);
    const departmentId = reqInt(req.body?.departmentId, 'phòng ban');
    const position = strOrNull(req.body?.position, 100);
    const status = req.body?.status !== false;

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .input('fullName', sql.NVarChar(100), fullName)
      .input('gender', sql.Bit, gender === null ? null : gender ? 1 : 0)
      .input('dob', sql.Date, dob)
      .input('phone', sql.NVarChar(20), phone)
      .input('email', sql.NVarChar(100), email)
      .input('address', sql.NVarChar(255), address)
      .input('deptId', sql.Int, departmentId)
      .input('position', sql.NVarChar(100), position)
      .input('status', sql.Bit, status ? 1 : 0)
      .query(`
        UPDATE Employee
        SET Full_Name = @fullName, Gender = @gender, Date_Of_Birth = @dob,
            Phone = @phone, Email = @email, Address = @address,
            Department_ID = @deptId, Position = @position, Status = @status
        OUTPUT INSERTED.*
        WHERE Employee_ID = @id
      `);

    if (!result.recordset[0]) throw new HttpError(404, 'Không tìm thấy nhân viên.');
    return res.json({ item: result.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/employees/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'nhân viên');
    const pool = await getPool();
    const refCheck = await pool.request().input('id', sql.Int, id).query(`
      SELECT
        (SELECT COUNT(*) FROM Users WHERE Employee_ID = @id) AS userCnt,
        (SELECT COUNT(*) FROM Handover WHERE Employee_ID = @id) AS handoverCnt,
        (SELECT COUNT(*) FROM Recall WHERE Employee_ID = @id) AS recallCnt,
        (SELECT COUNT(*) FROM Transfer WHERE From_Employee_ID = @id OR To_Employee_ID = @id) AS transferCnt,
        (SELECT COUNT(*) FROM AssetHistory WHERE Employee_ID = @id) AS histCnt,
        (SELECT COUNT(*) FROM AssetDamageReport WHERE Employee_ID = @id) AS dmgCnt
    `);
    const ref = refCheck.recordset[0];
    if (
      ref.userCnt > 0 ||
      ref.handoverCnt > 0 ||
      ref.recallCnt > 0 ||
      ref.transferCnt > 0 ||
      ref.histCnt > 0 ||
      ref.dmgCnt > 0
    ) {
      throw new HttpError(
        409,
        'Nhân viên đang có tài khoản hoặc lịch sử bàn giao/sử dụng tài sản, không thể xóa.'
      );
    }

    const delRes = await pool
      .request()
      .input('id', sql.Int, id)
      .query(`DELETE FROM Employee WHERE Employee_ID = @id`);
    if (delRes.rowsAffected[0] === 0) throw new HttpError(404, 'Không tìm thấy nhân viên.');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/* ========================== ROLES & USERS ========================== */

router.get('/roles', async (_req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query(`SELECT Role_ID, Role_Name, Description, Is_Active FROM Role WHERE Is_Active = 1`);
    // Strictly expose ONLY ADMIN and EMPLOYEE roles (never MANAGER or 3rd role)
    const filtered = result.recordset
      .map((r) => ({ ...r, NormalizedRole: normalizeRole(r.Role_Name) }))
      .filter((r) => r.NormalizedRole === 'ADMIN' || r.NormalizedRole === 'EMPLOYEE');
    return res.json({ items: filtered });
  } catch (err) {
    return next(err);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const pool = await getPool();

    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(u.Username LIKE @search OR e.Full_Name LIKE @search OR u.Email LIKE @search)');
    }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const countRes = await reqObj.query(`
      SELECT COUNT(*) AS total
      FROM Users u
      INNER JOIN Employee e ON u.Employee_ID = e.Employee_ID
      ${whereSql}
    `);

    const itemsRes = await reqObj.query(`
      SELECT
        u.User_ID,
        u.Username,
        u.Employee_ID,
        u.Email,
        u.Phone,
        u.Address,
        u.Role_ID,
        u.Is_Active,
        r.Role_Name,
        e.Full_Name,
        d.Department_Name
      FROM Users u
      INNER JOIN Role r ON u.Role_ID = r.Role_ID
      INNER JOIN Employee e ON u.Employee_ID = e.Employee_ID
      LEFT JOIN Department d ON e.Department_ID = d.Department_ID
      ${whereSql}
      ORDER BY u.User_ID DESC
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

router.post('/users', async (req, res, next) => {
  try {
    const username = reqStr(req.body?.username, 'tên đăng nhập', 50);
    const password = reqStr(req.body?.password, 'mật khẩu', 255);
    if (password.length < 6) {
      throw new HttpError(400, 'Mật khẩu phải có ít nhất 6 ký tự.');
    }
    const employeeId = reqInt(req.body?.employeeId, 'nhân viên');
    const roleId = reqInt(req.body?.roleId, 'vai trò');
    const email = strOrNull(req.body?.email, 255);
    const phone = strOrNull(req.body?.phone, 20);
    const address = strOrNull(req.body?.address, 255);
    const isActive = req.body?.isActive !== false;

    const pool = await getPool();
    const roleCheck = await pool
      .request()
      .input('roleId', sql.Int, roleId)
      .query(`SELECT Role_Name FROM Role WHERE Role_ID = @roleId AND Is_Active = 1`);
    const normalized = normalizeRole(roleCheck.recordset[0]?.Role_Name);
    if (!normalized) {
      throw new HttpError(400, 'Vai trò không hợp lệ. Chỉ cho phép ADMIN hoặc EMPLOYEE.');
    }

    const dup = await pool
      .request()
      .input('username', sql.NVarChar(50), username)
      .query(`SELECT TOP 1 User_ID FROM Users WHERE LOWER(Username) = LOWER(@username)`);
    if (dup.recordset[0]) {
      throw new HttpError(409, 'Tên đăng nhập đã tồn tại.');
    }

    const pwHash = await hashPassword(password);
    const result = await pool
      .request()
      .input('username', sql.NVarChar(50), username)
      .input('password', sql.NVarChar(255), pwHash)
      .input('employeeId', sql.Int, employeeId)
      .input('email', sql.NVarChar(255), email)
      .input('phone', sql.NVarChar(20), phone)
      .input('address', sql.NVarChar(255), address)
      .input('roleId', sql.Int, roleId)
      .input('isActive', sql.Bit, isActive ? 1 : 0)
      .query(`
        INSERT INTO Users (Username, Password, Employee_ID, Email, Phone, Address, Role_ID, Is_Active)
        OUTPUT INSERTED.User_ID, INSERTED.Username, INSERTED.Employee_ID, INSERTED.Email, INSERTED.Phone, INSERTED.Address, INSERTED.Role_ID, INSERTED.Is_Active
        VALUES (@username, @password, @employeeId, @email, @phone, @address, @roleId, @isActive)
      `);

    return res.status(201).json({ item: result.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/users/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'tài khoản');
    const roleId = reqInt(req.body?.roleId, 'vai trò');
    const email = strOrNull(req.body?.email, 255);
    const phone = strOrNull(req.body?.phone, 20);
    const address = strOrNull(req.body?.address, 255);
    const isActive = req.body?.isActive !== false;
    const newPassword = strOrNull(req.body?.password, 255);

    const pool = await getPool();
    const roleCheck = await pool
      .request()
      .input('roleId', sql.Int, roleId)
      .query(`SELECT Role_Name FROM Role WHERE Role_ID = @roleId AND Is_Active = 1`);
    if (!normalizeRole(roleCheck.recordset[0]?.Role_Name)) {
      throw new HttpError(400, 'Vai trò không hợp lệ. Chỉ cho phép ADMIN hoặc EMPLOYEE.');
    }

    const request = pool
      .request()
      .input('id', sql.Int, id)
      .input('roleId', sql.Int, roleId)
      .input('email', sql.NVarChar(255), email)
      .input('phone', sql.NVarChar(20), phone)
      .input('address', sql.NVarChar(255), address)
      .input('isActive', sql.Bit, isActive ? 1 : 0);

    let pwClause = '';
    if (newPassword) {
      if (newPassword.length < 6) {
        throw new HttpError(400, 'Mật khẩu mới phải có ít nhất 6 ký tự.');
      }
      request.input('pwHash', sql.NVarChar(255), await hashPassword(newPassword));
      pwClause = ', Password = @pwHash';
    }

    const result = await request.query(`
      UPDATE Users
      SET Role_ID = @roleId, Email = @email, Phone = @phone, Address = @address, Is_Active = @isActive ${pwClause}
      OUTPUT INSERTED.User_ID, INSERTED.Username, INSERTED.Employee_ID, INSERTED.Email, INSERTED.Phone, INSERTED.Address, INSERTED.Role_ID, INSERTED.Is_Active
      WHERE User_ID = @id
    `);

    if (!result.recordset[0]) throw new HttpError(404, 'Không tìm thấy tài khoản.');
    return res.json({ item: result.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/users/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'tài khoản');
    if (id === req.user!.userId) {
      throw new HttpError(400, 'Không thể tự xóa tài khoản đang đăng nhập.');
    }

    const pool = await getPool();
    const refRes = await pool
      .request()
      .input('id', sql.Int, id)
      .query(`SELECT COUNT(*) AS cnt FROM Notifications WHERE User_ID = @id`);
    if ((refRes.recordset[0]?.cnt ?? 0) > 0) {
      throw new HttpError(
        409,
        'Tài khoản đã có lịch sử thông báo liên quan, vui lòng chuyển sang trạng thái Ngừng hoạt động thay vì xóa.'
      );
    }

    const delRes = await pool.request().input('id', sql.Int, id).query(`DELETE FROM Users WHERE User_ID = @id`);
    if (delRes.rowsAffected[0] === 0) throw new HttpError(404, 'Không tìm thấy tài khoản.');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/* ========================== ASSETS ========================== */

router.get('/assets', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const assetCode = strOrNull(req.query.assetCode, 50);
    const assetName = strOrNull(req.query.assetName, 100);
    const assetTypeId = intOrNull(req.query.assetTypeId);
    const departmentId = intOrNull(req.query.departmentId);
    const status = strOrNull(req.query.status, 50);
    const all = req.query.all === 'true';

    const pool = await getPool();
    const statsRes = await pool.request().query(`
      SELECT
        COUNT(*) AS totalAssets,
        SUM(CASE WHEN Asset_Status LIKE N'%Đang sử dụng%' THEN 1 ELSE 0 END) AS inUseAssets,
        SUM(CASE WHEN Asset_Status LIKE N'%Bảo trì%' OR Asset_Status LIKE N'%bảo trì%' THEN 1 ELSE 0 END) AS maintenanceAssets,
        SUM(CASE WHEN Asset_Status LIKE N'%Thanh lý%' OR Asset_Status LIKE N'%thanh lý%' THEN 1 ELSE 0 END) AS disposedAssets
      FROM Asset
    `);

    if (all) {
      const allRes = await pool.request().query(`
        SELECT a.Asset_ID, a.Asset_Code, a.Asset_Name, a.AssetType_ID, at.AssetType_Name,
               a.Department_ID, d.Department_Name, a.Asset_Status, a.Purchase_Price, a.Purchase_Date
        FROM Asset a
        INNER JOIN AssetType at ON a.AssetType_ID = at.AssetType_ID
        LEFT JOIN Department d ON a.Department_ID = d.Department_ID
        ORDER BY a.Asset_Code ASC
      `);
      return res.json({ items: allRes.recordset, stats: statsRes.recordset[0] });
    }

    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search OR a.Description LIKE @search)');
    }
    if (assetCode) {
      reqObj.input('assetCode', sql.NVarChar(60), `%${assetCode}%`);
      filters.push('a.Asset_Code LIKE @assetCode');
    }
    if (assetName) {
      reqObj.input('assetName', sql.NVarChar(110), `%${assetName}%`);
      filters.push('a.Asset_Name LIKE @assetName');
    }
    if (assetTypeId) {
      reqObj.input('assetTypeId', sql.Int, assetTypeId);
      filters.push('a.AssetType_ID = @assetTypeId');
    }
    if (departmentId) {
      reqObj.input('departmentId', sql.Int, departmentId);
      filters.push('a.Department_ID = @departmentId');
    }
    if (status && status !== 'Tất cả') {
      reqObj.input('status', sql.NVarChar(50), status);
      filters.push('a.Asset_Status = @status');
    }

    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countRes = await reqObj.query(`SELECT COUNT(*) AS total FROM Asset a ${whereSql}`);
    const itemsRes = await reqObj.query(`
      SELECT
        a.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        a.AssetType_ID,
        at.AssetType_Name,
        a.Department_ID,
        d.Department_Name,
        a.Purchase_Date,
        a.Purchase_Price,
        a.Warranty_Expiry,
        a.Asset_Status,
        a.Description,
        cur.Employee_ID AS Current_Employee_ID,
        cur.Full_Name AS Current_Employee_Name
      FROM Asset a
      INNER JOIN AssetType at ON a.AssetType_ID = at.AssetType_ID
      LEFT JOIN Department d ON a.Department_ID = d.Department_ID
      OUTER APPLY (
        SELECT TOP 1 ah.Employee_ID, e.Full_Name
        FROM AssetHistory ah
        INNER JOIN Employee e ON ah.Employee_ID = e.Employee_ID
        WHERE ah.Asset_ID = a.Asset_ID AND ah.End_Date IS NULL
        ORDER BY ah.Start_Date DESC, ah.History_ID DESC
      ) cur
      ${whereSql}
      ORDER BY a.Asset_ID DESC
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
    const id = reqInt(req.params.id, 'tài sản');
    const pool = await getPool();

    const assetRes = await pool.request().input('id', sql.Int, id).query(`
      SELECT a.*, at.AssetType_Name, d.Department_Name
      FROM Asset a
      INNER JOIN AssetType at ON a.AssetType_ID = at.AssetType_ID
      LEFT JOIN Department d ON a.Department_ID = d.Department_ID
      WHERE a.Asset_ID = @id
    `);
    if (!assetRes.recordset[0]) throw new HttpError(404, 'Không tìm thấy tài sản.');

    const [historyRes, maintenanceRes, depreciationRes, damageRes] = await Promise.all([
      pool.request().input('id', sql.Int, id).query(`
        SELECT ah.*, e.Full_Name
        FROM AssetHistory ah
        INNER JOIN Employee e ON ah.Employee_ID = e.Employee_ID
        WHERE ah.Asset_ID = @id
        ORDER BY ah.Start_Date DESC, ah.History_ID DESC
      `),
      pool.request().input('id', sql.Int, id).query(`
        SELECT * FROM Maintenance WHERE Asset_ID = @id ORDER BY Maintenance_Date DESC
      `),
      pool.request().input('id', sql.Int, id).query(`
        SELECT * FROM Depreciation WHERE Asset_ID = @id ORDER BY Depreciation_Date DESC
      `),
      pool.request().input('id', sql.Int, id).query(`
        SELECT r.*, e.Full_Name
        FROM AssetDamageReport r
        INNER JOIN Employee e ON r.Employee_ID = e.Employee_ID
        WHERE r.Asset_ID = @id
        ORDER BY r.Report_Date DESC
      `),
    ]);

    return res.json({
      asset: assetRes.recordset[0],
      history: historyRes.recordset,
      maintenance: maintenanceRes.recordset,
      depreciation: depreciationRes.recordset,
      damageReports: damageRes.recordset,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/assets', async (req, res, next) => {
  try {
    const assetCode = reqStr(req.body?.assetCode, 'mã tài sản', 50);
    const assetName = reqStr(req.body?.assetName, 'tên tài sản', 100);
    const assetTypeId = reqInt(req.body?.assetTypeId, 'loại tài sản');
    const departmentId = intOrNull(req.body?.departmentId);
    const purchaseDate = dateOrNull(req.body?.purchaseDate);
    const purchasePrice = numOrNull(req.body?.purchasePrice);
    const warrantyExpiry = dateOrNull(req.body?.warrantyExpiry);
    const assetStatus = reqStr(req.body?.assetStatus || 'Sẵn sàng', 'trạng thái tài sản', 50);
    const description = strOrNull(req.body?.description, 255);

    const pool = await getPool();
    const dup = await pool
      .request()
      .input('code', sql.NVarChar(50), assetCode)
      .query(`SELECT TOP 1 Asset_ID FROM Asset WHERE LOWER(Asset_Code) = LOWER(@code)`);
    if (dup.recordset[0]) {
      throw new HttpError(409, 'Mã tài sản đã tồn tại.');
    }

    const result = await pool
      .request()
      .input('code', sql.NVarChar(50), assetCode)
      .input('name', sql.NVarChar(100), assetName)
      .input('typeId', sql.Int, assetTypeId)
      .input('deptId', sql.Int, departmentId)
      .input('pDate', sql.Date, purchaseDate)
      .input('pPrice', sql.Decimal(18, 2), purchasePrice)
      .input('wDate', sql.Date, warrantyExpiry)
      .input('status', sql.NVarChar(50), assetStatus)
      .input('desc', sql.NVarChar(255), description)
      .query(`
        INSERT INTO Asset (Asset_Name, Asset_Code, AssetType_ID, Department_ID, Purchase_Date, Purchase_Price, Warranty_Expiry, Asset_Status, Description)
        OUTPUT INSERTED.*
        VALUES (@name, @code, @typeId, @deptId, @pDate, @pPrice, @wDate, @status, @desc)
      `);

    return res.status(201).json({ item: result.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/assets/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'tài sản');
    const assetCode = reqStr(req.body?.assetCode, 'mã tài sản', 50);
    const assetName = reqStr(req.body?.assetName, 'tên tài sản', 100);
    const assetTypeId = reqInt(req.body?.assetTypeId, 'loại tài sản');
    const departmentId = intOrNull(req.body?.departmentId);
    const purchaseDate = dateOrNull(req.body?.purchaseDate);
    const purchasePrice = numOrNull(req.body?.purchasePrice);
    const warrantyExpiry = dateOrNull(req.body?.warrantyExpiry);
    const assetStatus = reqStr(req.body?.assetStatus, 'trạng thái tài sản', 50);
    const description = strOrNull(req.body?.description, 255);

    const pool = await getPool();
    const dup = await pool
      .request()
      .input('id', sql.Int, id)
      .input('code', sql.NVarChar(50), assetCode)
      .query(`SELECT TOP 1 Asset_ID FROM Asset WHERE LOWER(Asset_Code) = LOWER(@code) AND Asset_ID <> @id`);
    if (dup.recordset[0]) throw new HttpError(409, 'Mã tài sản đã tồn tại.');

    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .input('code', sql.NVarChar(50), assetCode)
      .input('name', sql.NVarChar(100), assetName)
      .input('typeId', sql.Int, assetTypeId)
      .input('deptId', sql.Int, departmentId)
      .input('pDate', sql.Date, purchaseDate)
      .input('pPrice', sql.Decimal(18, 2), purchasePrice)
      .input('wDate', sql.Date, warrantyExpiry)
      .input('status', sql.NVarChar(50), assetStatus)
      .input('desc', sql.NVarChar(255), description)
      .query(`
        UPDATE Asset
        SET Asset_Name = @name, Asset_Code = @code, AssetType_ID = @typeId,
            Department_ID = @deptId, Purchase_Date = @pDate, Purchase_Price = @pPrice,
            Warranty_Expiry = @wDate, Asset_Status = @status, Description = @desc
        OUTPUT INSERTED.*
        WHERE Asset_ID = @id
      `);

    if (!result.recordset[0]) throw new HttpError(404, 'Không tìm thấy tài sản.');
    return res.json({ item: result.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/assets/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'tài sản');
    const pool = await getPool();
    const refRes = await pool.request().input('id', sql.Int, id).query(`
      SELECT
        (SELECT COUNT(*) FROM Handover WHERE Asset_ID = @id) +
        (SELECT COUNT(*) FROM Recall WHERE Asset_ID = @id) +
        (SELECT COUNT(*) FROM Transfer WHERE Asset_ID = @id) +
        (SELECT COUNT(*) FROM Maintenance WHERE Asset_ID = @id) +
        (SELECT COUNT(*) FROM Disposal WHERE Asset_ID = @id) +
        (SELECT COUNT(*) FROM Depreciation WHERE Asset_ID = @id) +
        (SELECT COUNT(*) FROM AssetHistory WHERE Asset_ID = @id) +
        (SELECT COUNT(*) FROM AssetDamageReport WHERE Asset_ID = @id) AS totalRefs
    `);

    if ((refRes.recordset[0]?.totalRefs ?? 0) > 0) {
      throw new HttpError(
        409,
        'Tài sản đã phát sinh dữ liệu nghiệp vụ (bàn giao, thu hồi, bảo trì, khấu hao hoặc lịch sử), không thể xóa.'
      );
    }

    const delRes = await pool.request().input('id', sql.Int, id).query(`DELETE FROM Asset WHERE Asset_ID = @id`);
    if (delRes.rowsAffected[0] === 0) throw new HttpError(404, 'Không tìm thấy tài sản.');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
