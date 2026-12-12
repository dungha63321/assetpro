import { Router } from 'express';
import { requireAdmin, requireAuth } from '../auth.ts';
import { createRequest, getPool, sql, withTransaction } from '../db.ts';
import {
  dateOrNull,
  findUserIdByEmployeeId,
  getActorId,
  getActorJoinSql,
  HttpError,
  intOrNull,
  notifyUser,
  numOrNull,
  parsePagination,
  reqDate,
  reqInt,
  reqStr,
  strOrNull,
} from '../helpers.ts';

const router = Router();
router.use(requireAuth, requireAdmin);

/* ========================== HANDOVER ========================== */

router.get('/handovers', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const departmentId = intOrNull(req.query.departmentId);

    const pool = await getPool();
    const actor = await getActorJoinSql(pool, 'Handover', 'Handover_By', 'h.Handover_By', 'hb');

   const statsRes = await pool.request().query(`
  SELECT
    COUNT(*) AS totalHandovers,
    SUM(CASE WHEN ah.Asset_ID IS NOT NULL THEN 1 ELSE 0 END) AS activeHandovers,
    SUM(CASE WHEN ah.Asset_ID IS NULL THEN 1 ELSE 0 END) AS endedHandovers
  FROM Handover h
  OUTER APPLY (
    SELECT TOP 1 Asset_ID
    FROM AssetHistory
    WHERE AssetHistory.Asset_ID = h.Asset_ID
      AND AssetHistory.Employee_ID = h.Employee_ID
      AND AssetHistory.End_Date IS NULL
  ) ah
`);

    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search OR e.Full_Name LIKE @search OR d.Department_Name LIKE @search)');
    }
    if (departmentId) {
      reqObj.input('deptId', sql.Int, departmentId);
      filters.push('e.Department_ID = @deptId');
    }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const countRes = await reqObj.query(`
      SELECT COUNT(*) AS total
      FROM Handover h
      INNER JOIN Asset a ON h.Asset_ID = a.Asset_ID
      INNER JOIN Employee e ON h.Employee_ID = e.Employee_ID
      LEFT JOIN Department d ON e.Department_ID = d.Department_ID
      ${whereSql}
    `);

    const itemsRes = await reqObj.query(`
      SELECT
        h.Handover_ID,
        h.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        h.Employee_ID,
        e.Full_Name AS Employee_Name,
        d.Department_ID,
        d.Department_Name,
        h.Handover_Date,
        h.Condition,
        h.Note,
        ${actor.nameExpr} AS Handover_By_Name,
        CASE WHEN EXISTS (
          SELECT 1 FROM AssetHistory ah
          WHERE ah.Asset_ID = h.Asset_ID AND ah.Employee_ID = h.Employee_ID AND ah.End_Date IS NULL
        ) THEN N'Đang hiệu lực' ELSE N'Đã kết thúc' END AS Handover_Status
      FROM Handover h
      INNER JOIN Asset a ON h.Asset_ID = a.Asset_ID
      INNER JOIN Employee e ON h.Employee_ID = e.Employee_ID
      LEFT JOIN Department d ON e.Department_ID = d.Department_ID
      ${actor.joinSql}
      ${whereSql}
      ORDER BY h.Handover_Date DESC, h.Handover_ID DESC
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

router.post('/handovers', async (req, res, next) => {
  try {
    const assetId = reqInt(req.body?.assetId, 'tài sản');
    const employeeId = reqInt(req.body?.employeeId, 'nhân viên nhận');
    const handoverDate = reqDate(req.body?.handoverDate, 'ngày bàn giao');
    const condition = strOrNull(req.body?.condition, 255) || 'Tốt';
    const note = strOrNull(req.body?.note, 255);

    const handoverId = await withTransaction(async (tx, pool) => {
      const assetCheck = await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .query(`SELECT Asset_Code, Asset_Name, Asset_Status FROM Asset WHERE Asset_ID = @aid`);
      const asset = assetCheck.recordset[0];
      if (!asset) throw new HttpError(404, 'Không tìm thấy tài sản.');
      if (asset.Asset_Status.includes('Thanh lý')) {
        throw new HttpError(400, 'Tài sản đã thanh lý, không thể bàn giao.');
      }

      const empCheck = await createRequest(tx)
        .input('eid', sql.Int, employeeId)
        .query(`SELECT Department_ID, Full_Name FROM Employee WHERE Employee_ID = @eid`);
      const emp = empCheck.recordset[0];
      if (!emp) throw new HttpError(404, 'Không tìm thấy nhân viên.');

      const handoverBy = await getActorId(pool, 'Handover', 'Handover_By', req.user!);

      const insRes = await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('eid', sql.Int, employeeId)
        .input('hDate', sql.Date, handoverDate)
        .input('cond', sql.NVarChar(255), condition)
        .input('byId', sql.Int, handoverBy)
        .input('note', sql.NVarChar(255), note)
        .query(`
          INSERT INTO Handover (Asset_ID, Employee_ID, Handover_Date, Condition, Handover_By, Note)
          OUTPUT INSERTED.Handover_ID
          VALUES (@aid, @eid, @hDate, @cond, @byId, @note)
        `);

      // Close any existing active history for this asset
      await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('endDate', sql.Date, handoverDate)
        .query(`
          UPDATE AssetHistory
          SET End_Date = @endDate, Usage_Status = N'Đã kết thúc'
          WHERE Asset_ID = @aid AND End_Date IS NULL
        `);

      // Open new AssetHistory record
      await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('eid', sql.Int, employeeId)
        .input('sDate', sql.Date, handoverDate)
        .input('note', sql.NVarChar(255), note || `Bàn giao tài sản (${condition})`)
        .query(`
          INSERT INTO AssetHistory (Asset_ID, Employee_ID, Start_Date, End_Date, Usage_Status, Note)
          VALUES (@aid, @eid, @sDate, NULL, N'Đang sử dụng', @note)
        `);

      // Update Asset status & department
      await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('deptId', sql.Int, emp.Department_ID)
        .query(`
          UPDATE Asset
          SET Asset_Status = N'Đang sử dụng', Department_ID = @deptId
          WHERE Asset_ID = @aid
        `);

      const targetUserId = await findUserIdByEmployeeId(() => createRequest(tx), employeeId);
      if (targetUserId) {
        await notifyUser(
          () => createRequest(tx),
          targetUserId,
          `Bàn giao tài sản ${asset.Asset_Code}`,
          `Bạn đã được bàn giao tài sản ${asset.Asset_Name} (${asset.Asset_Code}). Tình trạng: ${condition}.`,
          'HANDOVER'
        );
      }

      return insRes.recordset[0].Handover_ID;
    });

    return res.status(201).json({ ok: true, handoverId });
  } catch (err) {
    return next(err);
  }
});

router.put('/handovers/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'phiếu bàn giao');
    const handoverDate = reqDate(req.body?.handoverDate, 'ngày bàn giao');
    const condition = strOrNull(req.body?.condition, 255);
    const note = strOrNull(req.body?.note, 255);

    const pool = await getPool();
    const resUpd = await pool
      .request()
      .input('id', sql.Int, id)
      .input('hDate', sql.Date, handoverDate)
      .input('cond', sql.NVarChar(255), condition)
      .input('note', sql.NVarChar(255), note)
      .query(`
        UPDATE Handover
        SET Handover_Date = @hDate, Condition = @cond, Note = @note
        OUTPUT INSERTED.*
        WHERE Handover_ID = @id
      `);
    if (!resUpd.recordset[0]) throw new HttpError(404, 'Không tìm thấy phiếu bàn giao.');
    return res.json({ item: resUpd.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/handovers/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'phiếu bàn giao');
    const pool = await getPool();
    const delRes = await pool.request().input('id', sql.Int, id).query(`DELETE FROM Handover WHERE Handover_ID = @id`);
    if (delRes.rowsAffected[0] === 0) throw new HttpError(404, 'Không tìm thấy phiếu bàn giao.');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/* ========================== RECALL ========================== */

router.get('/recalls', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const startDate = dateOrNull(req.query.startDate);
    const endDate = dateOrNull(req.query.endDate);

    const pool = await getPool();
    const actor = await getActorJoinSql(pool, 'Recall', 'Recall_By', 'r.Recall_By', 'rb');

    const statsRes = await pool.request().query(`SELECT COUNT(*) AS totalRecalls FROM Recall`);
    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];

    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search OR e.Full_Name LIKE @search OR r.Reason LIKE @search)');
    }
    if (startDate) {
      reqObj.input('sDate', sql.Date, startDate);
      filters.push('r.Recall_Date >= @sDate');
    }
    if (endDate) {
      reqObj.input('eDate', sql.Date, endDate);
      filters.push('r.Recall_Date <= @eDate');
    }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const countRes = await reqObj.query(`
      SELECT COUNT(*) AS total
      FROM Recall r
      INNER JOIN Asset a ON r.Asset_ID = a.Asset_ID
      INNER JOIN Employee e ON r.Employee_ID = e.Employee_ID
      ${whereSql}
    `);

    const itemsRes = await reqObj.query(`
      SELECT
        r.Recall_ID,
        r.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        r.Employee_ID,
        e.Full_Name AS Employee_Name,
        r.Recall_Date,
        r.Condition,
        r.Reason,
        r.Note,
        ${actor.nameExpr} AS Recall_By_Name
      FROM Recall r
      INNER JOIN Asset a ON r.Asset_ID = a.Asset_ID
      INNER JOIN Employee e ON r.Employee_ID = e.Employee_ID
      ${actor.joinSql}
      ${whereSql}
      ORDER BY r.Recall_Date DESC, r.Recall_ID DESC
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

router.post('/recalls', async (req, res, next) => {
  try {
    const assetId = reqInt(req.body?.assetId, 'tài sản');
    const employeeId = reqInt(req.body?.employeeId, 'nhân viên thu hồi');
    const recallDate = reqDate(req.body?.recallDate, 'ngày thu hồi');
    const condition = strOrNull(req.body?.condition, 255) || 'Bình thường';
    const reason = reqStr(req.body?.reason, 'lý do thu hồi', 255);
    const note = strOrNull(req.body?.note, 255);
    const nextAssetStatus = strOrNull(req.body?.nextAssetStatus, 50) || 'Sẵn sàng';

    const recallId = await withTransaction(async (tx, pool) => {
      const assetRes = await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .query(`SELECT Asset_Code, Asset_Name FROM Asset WHERE Asset_ID = @aid`);
      const asset = assetRes.recordset[0];
      if (!asset) throw new HttpError(404, 'Không tìm thấy tài sản.');

      const recallBy = await getActorId(pool, 'Recall', 'Recall_By', req.user!);
      const insRes = await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('eid', sql.Int, employeeId)
        .input('rDate', sql.Date, recallDate)
        .input('cond', sql.NVarChar(255), condition)
        .input('byId', sql.Int, recallBy)
        .input('reason', sql.NVarChar(255), reason)
        .input('note', sql.NVarChar(255), note)
        .query(`
          INSERT INTO Recall (Asset_ID, Employee_ID, Recall_Date, Condition, Recall_By, Reason, Note)
          OUTPUT INSERTED.Recall_ID
          VALUES (@aid, @eid, @rDate, @cond, @byId, @reason, @note)
        `);

      // Close open AssetHistory for this asset & employee
      await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('rDate', sql.Date, recallDate)
        .input('note', sql.NVarChar(255), note || reason)
        .query(`
          UPDATE AssetHistory
          SET End_Date = @rDate, Usage_Status = N'Đã thu hồi', Note = COALESCE(Note, @note)
          WHERE Asset_ID = @aid AND End_Date IS NULL
        `);

      await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('status', sql.NVarChar(50), nextAssetStatus)
        .query(`UPDATE Asset SET Asset_Status = @status WHERE Asset_ID = @aid`);

      const targetUserId = await findUserIdByEmployeeId(() => createRequest(tx), employeeId);
      if (targetUserId) {
        await notifyUser(
          () => createRequest(tx),
          targetUserId,
          `Thu hồi tài sản ${asset.Asset_Code}`,
          `Tài sản ${asset.Asset_Name} (${asset.Asset_Code}) đã được thu hồi. Lý do: ${reason}`,
          'RECALL'
        );
      }

      return insRes.recordset[0].Recall_ID;
    });

    return res.status(201).json({ ok: true, recallId });
  } catch (err) {
    return next(err);
  }
});

router.delete('/recalls/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'phiếu thu hồi');
    const pool = await getPool();
    const delRes = await pool.request().input('id', sql.Int, id).query(`DELETE FROM Recall WHERE Recall_ID = @id`);
    if (delRes.rowsAffected[0] === 0) throw new HttpError(404, 'Không tìm thấy phiếu thu hồi.');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/* ========================== TRANSFER ========================== */

router.get('/transfers', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const startDate = dateOrNull(req.query.startDate);
    const endDate = dateOrNull(req.query.endDate);

    const pool = await getPool();
    const actor = await getActorJoinSql(pool, 'Transfer', 'Transfer_By', 't.Transfer_By', 'tb');

    const statsRes = await pool.request().query(`SELECT COUNT(*) AS totalTransfers FROM Transfer`);

    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search OR eTo.Full_Name LIKE @search OR dTo.Department_Name LIKE @search)');
    }
    if (startDate) {
      reqObj.input('sDate', sql.Date, startDate);
      filters.push('t.Transfer_Date >= @sDate');
    }
    if (endDate) {
      reqObj.input('eDate', sql.Date, endDate);
      filters.push('t.Transfer_Date <= @eDate');
    }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const countRes = await reqObj.query(`
      SELECT COUNT(*) AS total
      FROM Transfer t
      INNER JOIN Asset a ON t.Asset_ID = a.Asset_ID
      LEFT JOIN Employee eTo ON t.To_Employee_ID = eTo.Employee_ID
      LEFT JOIN Department dTo ON t.To_Department_ID = dTo.Department_ID
      ${whereSql}
    `);

    const itemsRes = await reqObj.query(`
      SELECT
        t.Transfer_ID,
        t.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        t.From_Employee_ID,
        eFrom.Full_Name AS From_Employee_Name,
        t.To_Employee_ID,
        eTo.Full_Name AS To_Employee_Name,
        t.From_Department_ID,
        dFrom.Department_Name AS From_Department_Name,
        t.To_Department_ID,
        dTo.Department_Name AS To_Department_Name,
        t.Transfer_Date,
        t.Reason,
        t.Note,
        ${actor.nameExpr} AS Transfer_By_Name
      FROM Transfer t
      INNER JOIN Asset a ON t.Asset_ID = a.Asset_ID
      LEFT JOIN Employee eFrom ON t.From_Employee_ID = eFrom.Employee_ID
      LEFT JOIN Employee eTo ON t.To_Employee_ID = eTo.Employee_ID
      LEFT JOIN Department dFrom ON t.From_Department_ID = dFrom.Department_ID
      LEFT JOIN Department dTo ON t.To_Department_ID = dTo.Department_ID
      ${actor.joinSql}
      ${whereSql}
      ORDER BY t.Transfer_Date DESC, t.Transfer_ID DESC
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

router.post('/transfers', async (req, res, next) => {
  try {
    const assetId = reqInt(req.body?.assetId, 'tài sản');
    const fromEmployeeId = intOrNull(req.body?.fromEmployeeId);
    const toEmployeeId = intOrNull(req.body?.toEmployeeId);
    const fromDepartmentId = intOrNull(req.body?.fromDepartmentId);
    const toDepartmentId = reqInt(req.body?.toDepartmentId, 'phòng ban nhận');
    const transferDate = reqDate(req.body?.transferDate, 'ngày điều chuyển');
    const reason = reqStr(req.body?.reason, 'lý do điều chuyển', 255);
    const note = strOrNull(req.body?.note, 255);

    const transferId = await withTransaction(async (tx, pool) => {
      const assetRes = await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .query(`SELECT Asset_Code, Asset_Name, Department_ID FROM Asset WHERE Asset_ID = @aid`);
      const asset = assetRes.recordset[0];
      if (!asset) throw new HttpError(404, 'Không tìm thấy tài sản.');

      const transferBy = await getActorId(pool, 'Transfer', 'Transfer_By', req.user!);
      const insRes = await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('fEmp', sql.Int, fromEmployeeId)
        .input('tEmp', sql.Int, toEmployeeId)
        .input('fDept', sql.Int, fromDepartmentId ?? asset.Department_ID ?? null)
        .input('tDept', sql.Int, toDepartmentId)
        .input('tDate', sql.Date, transferDate)
        .input('reason', sql.NVarChar(255), reason)
        .input('byId', sql.Int, transferBy)
        .input('note', sql.NVarChar(255), note)
        .query(`
          INSERT INTO Transfer (Asset_ID, From_Employee_ID, To_Employee_ID, From_Department_ID, To_Department_ID, Transfer_Date, Reason, Transfer_By, Note)
          OUTPUT INSERTED.Transfer_ID
          VALUES (@aid, @fEmp, @tEmp, @fDept, @tDept, @tDate, @reason, @byId, @note)
        `);

      // Update Asset Department & Status
      await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('tDept', sql.Int, toDepartmentId)
        .input('status', sql.NVarChar(50), toEmployeeId ? 'Đang sử dụng' : 'Sẵn sàng')
        .query(`UPDATE Asset SET Department_ID = @tDept, Asset_Status = @status WHERE Asset_ID = @aid`);

      // Close active history and create new if toEmployeeId specified
      await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('tDate', sql.Date, transferDate)
        .query(`
          UPDATE AssetHistory
          SET End_Date = @tDate, Usage_Status = N'Đã điều chuyển'
          WHERE Asset_ID = @aid AND End_Date IS NULL
        `);

      if (toEmployeeId) {
        await createRequest(tx)
          .input('aid', sql.Int, assetId)
          .input('eid', sql.Int, toEmployeeId)
          .input('tDate', sql.Date, transferDate)
          .input('note', sql.NVarChar(255), note || reason)
          .query(`
            INSERT INTO AssetHistory (Asset_ID, Employee_ID, Start_Date, End_Date, Usage_Status, Note)
            VALUES (@aid, @eid, @tDate, NULL, N'Đang sử dụng', @note)
          `);

        const targetUid = await findUserIdByEmployeeId(() => createRequest(tx), toEmployeeId);
        if (targetUid) {
          await notifyUser(
            () => createRequest(tx),
            targetUid,
            `Điều chuyển tài sản ${asset.Asset_Code}`,
            `Tài sản ${asset.Asset_Name} (${asset.Asset_Code}) đã được điều chuyển cho bạn. Lý do: ${reason}`,
            'TRANSFER'
          );
        }
      }

      if (fromEmployeeId && fromEmployeeId !== toEmployeeId) {
        const fromUid = await findUserIdByEmployeeId(() => createRequest(tx), fromEmployeeId);
        if (fromUid) {
          await notifyUser(
            () => createRequest(tx),
            fromUid,
            `Điều chuyển tài sản ${asset.Asset_Code}`,
            `Tài sản ${asset.Asset_Name} (${asset.Asset_Code}) đã được điều chuyển sang bộ phận khác.`,
            'TRANSFER'
          );
        }
      }

      return insRes.recordset[0].Transfer_ID;
    });

    return res.status(201).json({ ok: true, transferId });
  } catch (err) {
    return next(err);
  }
});

router.delete('/transfers/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'phiếu điều chuyển');
    const pool = await getPool();
    const delRes = await pool.request().input('id', sql.Int, id).query(`DELETE FROM Transfer WHERE Transfer_ID = @id`);
    if (delRes.rowsAffected[0] === 0) throw new HttpError(404, 'Không tìm thấy phiếu điều chuyển.');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/* ========================== MAINTENANCE ========================== */

router.get('/maintenance', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const assetId = intOrNull(req.query.assetId);
    const status = strOrNull(req.query.status, 50);
    const startDate = dateOrNull(req.query.startDate);
    const endDate = dateOrNull(req.query.endDate);

    const pool = await getPool();
    const actor = await getActorJoinSql(pool, 'Maintenance', 'Maintenance_By', 'm.Maintenance_By', 'mb');

    const statsRes = await pool.request().query(`
      SELECT
        COUNT(*) AS totalRequests,
        SUM(CASE WHEN Maintenance_Status LIKE N'%Đang%' OR Maintenance_Status LIKE N'%Chờ%' THEN 1 ELSE 0 END) AS inProgressCount,
        SUM(CASE WHEN Maintenance_Status LIKE N'%Hoàn thành%' OR Maintenance_Status LIKE N'%Đã hoàn thành%' THEN 1 ELSE 0 END) AS completedCount,
        SUM(CASE WHEN Maintenance_Status LIKE N'%Hủy%' OR Maintenance_Status LIKE N'%Tạm dừng%' THEN 1 ELSE 0 END) AS cancelledCount
      FROM Maintenance
    `);

    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search OR m.Description LIKE @search OR m.Provider LIKE @search)');
    }
    if (assetId) {
      reqObj.input('assetId', sql.Int, assetId);
      filters.push('m.Asset_ID = @assetId');
    }
    if (status && status !== 'Tất cả') {
      reqObj.input('status', sql.NVarChar(50), status);
      filters.push('m.Maintenance_Status = @status');
    }
    if (startDate) {
      reqObj.input('sDate', sql.Date, startDate);
      filters.push('m.Maintenance_Date >= @sDate');
    }
    if (endDate) {
      reqObj.input('eDate', sql.Date, endDate);
      filters.push('m.Maintenance_Date <= @eDate');
    }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const countRes = await reqObj.query(`
      SELECT COUNT(*) AS total
      FROM Maintenance m
      INNER JOIN Asset a ON m.Asset_ID = a.Asset_ID
      ${whereSql}
    `);

    const itemsRes = await reqObj.query(`
      SELECT
        m.Maintenance_ID,
        m.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        m.Maintenance_Date,
        m.Maintenance_Type,
        m.Description,
        m.Cost,
        m.Provider,
        m.Maintenance_Status,
        m.Completion_Date,
        m.Maintenance_By,
        m.Note,
        ${actor.nameExpr} AS Maintenance_By_Name
      FROM Maintenance m
      INNER JOIN Asset a ON m.Asset_ID = a.Asset_ID
      ${actor.joinSql}
      ${whereSql}
      ORDER BY m.Maintenance_Date DESC, m.Maintenance_ID DESC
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

router.post('/maintenance', async (req, res, next) => {
  try {
    const assetId = reqInt(req.body?.assetId, 'tài sản');
    const maintenanceDate = reqDate(req.body?.maintenanceDate, 'ngày bảo trì');
    const maintenanceType = strOrNull(req.body?.maintenanceType, 100);
    const description = strOrNull(req.body?.description, 255);
    const cost = numOrNull(req.body?.cost);
    const provider = strOrNull(req.body?.provider, 150);
    const status = reqStr(req.body?.maintenanceStatus || 'Đang xử lý', 'trạng thái bảo trì', 50);
    const completionDate = dateOrNull(req.body?.completionDate);
    const note = strOrNull(req.body?.note, 255);

    const maintenanceId = await withTransaction(async (tx, pool) => {
      const byId = await getActorId(pool, 'Maintenance', 'Maintenance_By', req.user!);
      const insRes = await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('mDate', sql.Date, maintenanceDate)
        .input('mType', sql.NVarChar(100), maintenanceType)
        .input('desc', sql.NVarChar(255), description)
        .input('cost', sql.Decimal(18, 2), cost)
        .input('provider', sql.NVarChar(150), provider)
        .input('status', sql.NVarChar(50), status)
        .input('cDate', sql.Date, completionDate)
        .input('byId', sql.Int, byId)
        .input('note', sql.NVarChar(255), note)
        .query(`
          INSERT INTO Maintenance (Asset_ID, Maintenance_Date, Maintenance_Type, Description, Cost, Provider, Maintenance_Status, Completion_Date, Maintenance_By, Note)
          OUTPUT INSERTED.Maintenance_ID
          VALUES (@aid, @mDate, @mType, @desc, @cost, @provider, @status, @cDate, @byId, @note)
        `);

      if (status.includes('Đang') || status.includes('Chờ')) {
        await createRequest(tx)
          .input('aid', sql.Int, assetId)
          .query(`UPDATE Asset SET Asset_Status = N'Đang bảo trì' WHERE Asset_ID = @aid`);
      }

      return insRes.recordset[0].Maintenance_ID;
    });

    return res.status(201).json({ ok: true, maintenanceId });
  } catch (err) {
    return next(err);
  }
});

router.put('/maintenance/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'phiếu bảo trì');
    const maintenanceDate = reqDate(req.body?.maintenanceDate, 'ngày bảo trì');
    const maintenanceType = strOrNull(req.body?.maintenanceType, 100);
    const description = strOrNull(req.body?.description, 255);
    const cost = numOrNull(req.body?.cost);
    const provider = strOrNull(req.body?.provider, 150);
    const status = reqStr(req.body?.maintenanceStatus, 'trạng thái bảo trì', 50);
    const completionDate = dateOrNull(req.body?.completionDate);
    const note = strOrNull(req.body?.note, 255);

    const updated = await withTransaction(async (tx) => {
      const updRes = await createRequest(tx)
        .input('id', sql.Int, id)
        .input('mDate', sql.Date, maintenanceDate)
        .input('mType', sql.NVarChar(100), maintenanceType)
        .input('desc', sql.NVarChar(255), description)
        .input('cost', sql.Decimal(18, 2), cost)
        .input('provider', sql.NVarChar(150), provider)
        .input('status', sql.NVarChar(50), status)
        .input('cDate', sql.Date, completionDate)
        .input('note', sql.NVarChar(255), note)
        .query(`
          UPDATE Maintenance
          SET Maintenance_Date = @mDate, Maintenance_Type = @mType, Description = @desc,
              Cost = @cost, Provider = @provider, Maintenance_Status = @status,
              Completion_Date = @cDate, Note = @note
          OUTPUT INSERTED.*
          WHERE Maintenance_ID = @id
        `);

      const row = updRes.recordset[0];
      if (!row) throw new HttpError(404, 'Không tìm thấy phiếu bảo trì.');

      if (status.includes('Hoàn thành') || status.includes('Đã hoàn thành')) {
        // Restore Asset_Status based on active AssetHistory
        await createRequest(tx)
          .input('aid', sql.Int, row.Asset_ID)
          .query(`
            UPDATE Asset
            SET Asset_Status = CASE
              WHEN EXISTS (SELECT 1 FROM AssetHistory WHERE Asset_ID = @aid AND End_Date IS NULL)
              THEN N'Đang sử dụng'
              ELSE N'Sẵn sàng'
            END
            WHERE Asset_ID = @aid AND Asset_Status LIKE N'%Bảo trì%'
          `);
      } else if (status.includes('Đang')) {
        await createRequest(tx)
          .input('aid', sql.Int, row.Asset_ID)
          .query(`UPDATE Asset SET Asset_Status = N'Đang bảo trì' WHERE Asset_ID = @aid`);
      }

      return row;
    });

    return res.json({ item: updated });
  } catch (err) {
    return next(err);
  }
});

router.delete('/maintenance/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'phiếu bảo trì');
    const pool = await getPool();
    const delRes = await pool.request().input('id', sql.Int, id).query(`DELETE FROM Maintenance WHERE Maintenance_ID = @id`);
    if (delRes.rowsAffected[0] === 0) throw new HttpError(404, 'Không tìm thấy phiếu bảo trì.');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/* ========================== DISPOSAL ========================== */

router.get('/disposals', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const status = strOrNull(req.query.status, 50);
    const startDate = dateOrNull(req.query.startDate);
    const endDate = dateOrNull(req.query.endDate);

    const pool = await getPool();
    const actor = await getActorJoinSql(pool, 'Disposal', 'Disposal_By', 'dp.Disposal_By', 'db');

    const statsRes = await pool.request().query(`
      SELECT
        COUNT(*) AS totalDisposals,
        SUM(CASE WHEN Disposal_Status LIKE N'%Đã%' OR Disposal_Status LIKE N'%Hoàn%' THEN 1 ELSE 0 END) AS processedCount,
        SUM(CASE WHEN Disposal_Status LIKE N'%Đang%' OR Disposal_Status LIKE N'%Chờ%' THEN 1 ELSE 0 END) AS pendingCount,
        SUM(CASE WHEN Disposal_Status LIKE N'%Từ chối%' THEN 1 ELSE 0 END) AS rejectedCount
      FROM Disposal
    `);

    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search OR dp.Reason LIKE @search)');
    }
    if (status && status !== 'Tất cả') {
      reqObj.input('status', sql.NVarChar(50), status);
      filters.push('dp.Disposal_Status = @status');
    }
    if (startDate) {
      reqObj.input('sDate', sql.Date, startDate);
      filters.push('dp.Disposal_Date >= @sDate');
    }
    if (endDate) {
      reqObj.input('eDate', sql.Date, endDate);
      filters.push('dp.Disposal_Date <= @eDate');
    }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const countRes = await reqObj.query(`
      SELECT COUNT(*) AS total
      FROM Disposal dp
      INNER JOIN Asset a ON dp.Asset_ID = a.Asset_ID
      ${whereSql}
    `);

    const itemsRes = await reqObj.query(`
      SELECT
        dp.Disposal_ID,
        dp.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        at.AssetType_Name,
        dp.Disposal_Date,
        dp.Reason,
        dp.Disposal_Value,
        dp.Disposal_Status,
        dp.Note,
        ${actor.nameExpr} AS Disposal_By_Name
      FROM Disposal dp
      INNER JOIN Asset a ON dp.Asset_ID = a.Asset_ID
      INNER JOIN AssetType at ON a.AssetType_ID = at.AssetType_ID
      ${actor.joinSql}
      ${whereSql}
      ORDER BY dp.Disposal_Date DESC, dp.Disposal_ID DESC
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

router.post('/disposals', async (req, res, next) => {
  try {
    const assetId = reqInt(req.body?.assetId, 'tài sản');
    const disposalDate = reqDate(req.body?.disposalDate, 'ngày thanh lý');
    const reason = reqStr(req.body?.reason, 'lý do thanh lý', 255);
    const disposalValue = numOrNull(req.body?.disposalValue);
    const disposalStatus = reqStr(req.body?.disposalStatus || 'Đã xử lý', 'trạng thái thanh lý', 50);
    const note = strOrNull(req.body?.note, 255);

    const disposalId = await withTransaction(async (tx, pool) => {
      const byId = await getActorId(pool, 'Disposal', 'Disposal_By', req.user!);
      const insRes = await createRequest(tx)
        .input('aid', sql.Int, assetId)
        .input('dDate', sql.Date, disposalDate)
        .input('reason', sql.NVarChar(255), reason)
        .input('val', sql.Decimal(18, 2), disposalValue)
        .input('status', sql.NVarChar(50), disposalStatus)
        .input('byId', sql.Int, byId)
        .input('note', sql.NVarChar(255), note)
        .query(`
          INSERT INTO Disposal (Asset_ID, Disposal_Date, Reason, Disposal_Value, Disposal_Status, Disposal_By, Note)
          OUTPUT INSERTED.Disposal_ID
          VALUES (@aid, @dDate, @reason, @val, @status, @byId, @note)
        `);

      if (disposalStatus.includes('Đã xử lý') || disposalStatus.includes('Hoàn thành')) {
        await createRequest(tx)
          .input('aid', sql.Int, assetId)
          .input('dDate', sql.Date, disposalDate)
          .query(`
            UPDATE Asset SET Asset_Status = N'Đã thanh lý' WHERE Asset_ID = @aid;
            UPDATE AssetHistory SET End_Date = @dDate, Usage_Status = N'Đã thanh lý'
            WHERE Asset_ID = @aid AND End_Date IS NULL;
          `);
      }

      return insRes.recordset[0].Disposal_ID;
    });

    return res.status(201).json({ ok: true, disposalId });
  } catch (err) {
    return next(err);
  }
});

router.put('/disposals/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'phiếu thanh lý');
    const disposalDate = reqDate(req.body?.disposalDate, 'ngày thanh lý');
    const reason = reqStr(req.body?.reason, 'lý do thanh lý', 255);
    const disposalValue = numOrNull(req.body?.disposalValue);
    const disposalStatus = reqStr(req.body?.disposalStatus, 'trạng thái thanh lý', 50);
    const note = strOrNull(req.body?.note, 255);

    const row = await withTransaction(async (tx) => {
      const updRes = await createRequest(tx)
        .input('id', sql.Int, id)
        .input('dDate', sql.Date, disposalDate)
        .input('reason', sql.NVarChar(255), reason)
        .input('val', sql.Decimal(18, 2), disposalValue)
        .input('status', sql.NVarChar(50), disposalStatus)
        .input('note', sql.NVarChar(255), note)
        .query(`
          UPDATE Disposal
          SET Disposal_Date = @dDate, Reason = @reason, Disposal_Value = @val,
              Disposal_Status = @status, Note = @note
          OUTPUT INSERTED.*
          WHERE Disposal_ID = @id
        `);
      const updated = updRes.recordset[0];
      if (!updated) throw new HttpError(404, 'Không tìm thấy phiếu thanh lý.');

      if (disposalStatus.includes('Đã xử lý') || disposalStatus.includes('Hoàn thành')) {
        await createRequest(tx)
          .input('aid', sql.Int, updated.Asset_ID)
          .input('dDate', sql.Date, disposalDate)
          .query(`
            UPDATE Asset SET Asset_Status = N'Đã thanh lý' WHERE Asset_ID = @aid;
            UPDATE AssetHistory SET End_Date = @dDate, Usage_Status = N'Đã thanh lý'
            WHERE Asset_ID = @aid AND End_Date IS NULL;
          `);
      }
      return updated;
    });

    return res.json({ item: row });
  } catch (err) {
    return next(err);
  }
});

router.delete('/disposals/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'phiếu thanh lý');
    const pool = await getPool();
    const delRes = await pool.request().input('id', sql.Int, id).query(`DELETE FROM Disposal WHERE Disposal_ID = @id`);
    if (delRes.rowsAffected[0] === 0) throw new HttpError(404, 'Không tìm thấy phiếu thanh lý.');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/* ========================== DEPRECIATION ========================== */

router.get('/depreciation', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const assetId = intOrNull(req.query.assetId);
    const startDate = dateOrNull(req.query.startDate);
    const endDate = dateOrNull(req.query.endDate);

    const pool = await getPool();
    const statsRes = await pool.request().query(`
      SELECT
        COUNT(DISTINCT Asset_ID) AS totalAssets,
        COALESCE(SUM(Depreciation_Amount), 0) AS totalDepreciated,
        COALESCE(SUM(Remaining_Value), 0) AS totalRemaining,
        COALESCE(AVG(Depreciation_Rate), 0) AS avgRate
      FROM Depreciation
    `);

    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search OR dp.Note LIKE @search)');
    }
    if (assetId) {
      reqObj.input('assetId', sql.Int, assetId);
      filters.push('dp.Asset_ID = @assetId');
    }
    if (startDate) {
      reqObj.input('sDate', sql.Date, startDate);
      filters.push('dp.Depreciation_Date >= @sDate');
    }
    if (endDate) {
      reqObj.input('eDate', sql.Date, endDate);
      filters.push('dp.Depreciation_Date <= @eDate');
    }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const countRes = await reqObj.query(`
      SELECT COUNT(*) AS total
      FROM Depreciation dp
      INNER JOIN Asset a ON dp.Asset_ID = a.Asset_ID
      ${whereSql}
    `);

    const itemsRes = await reqObj.query(`
      SELECT
        dp.Depreciation_ID,
        dp.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        at.AssetType_Name,
        a.Purchase_Date,
        a.Asset_Status,
        dp.Depreciation_Date,
        dp.Original_Value,
        dp.Depreciation_Rate,
        dp.Depreciation_Amount,
        dp.Remaining_Value,
        dp.Note
      FROM Depreciation dp
      INNER JOIN Asset a ON dp.Asset_ID = a.Asset_ID
      INNER JOIN AssetType at ON a.AssetType_ID = at.AssetType_ID
      ${whereSql}
      ORDER BY dp.Depreciation_Date DESC, dp.Depreciation_ID DESC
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

router.post('/depreciation', async (req, res, next) => {
  try {
    const assetId = reqInt(req.body?.assetId, 'tài sản');
    const depDate = reqDate(req.body?.depreciationDate, 'ngày khấu hao');
    const originalValue = numOrNull(req.body?.originalValue);
    const rate = numOrNull(req.body?.depreciationRate);
    if (originalValue === null || rate === null) {
      throw new HttpError(400, 'Vui lòng nhập nguyên giá và tỷ lệ khấu hao.');
    }
    const amount =
      numOrNull(req.body?.depreciationAmount) ?? Math.round((originalValue * rate) / 100);
    const remaining =
      numOrNull(req.body?.remainingValue) ?? Math.max(0, originalValue - amount);
    const note = strOrNull(req.body?.note, 255);

    const pool = await getPool();
    const insRes = await pool
      .request()
      .input('aid', sql.Int, assetId)
      .input('dDate', sql.Date, depDate)
      .input('orig', sql.Decimal(18, 2), originalValue)
      .input('rate', sql.Decimal(8, 2), rate)
      .input('amt', sql.Decimal(18, 2), amount)
      .input('rem', sql.Decimal(18, 2), remaining)
      .input('note', sql.NVarChar(255), note)
      .query(`
        INSERT INTO Depreciation (Asset_ID, Depreciation_Date, Original_Value, Depreciation_Rate, Depreciation_Amount, Remaining_Value, Note)
        OUTPUT INSERTED.*
        VALUES (@aid, @dDate, @orig, @rate, @amt, @rem, @note)
      `);

    return res.status(201).json({ item: insRes.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/depreciation/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'bản ghi khấu hao');
    const depDate = reqDate(req.body?.depreciationDate, 'ngày khấu hao');
    const originalValue = numOrNull(req.body?.originalValue);
    const rate = numOrNull(req.body?.depreciationRate);
    if (originalValue === null || rate === null) {
      throw new HttpError(400, 'Vui lòng nhập nguyên giá và tỷ lệ khấu hao.');
    }
    const amount =
      numOrNull(req.body?.depreciationAmount) ?? Math.round((originalValue * rate) / 100);
    const remaining =
      numOrNull(req.body?.remainingValue) ?? Math.max(0, originalValue - amount);
    const note = strOrNull(req.body?.note, 255);

    const pool = await getPool();
    const updRes = await pool
      .request()
      .input('id', sql.Int, id)
      .input('dDate', sql.Date, depDate)
      .input('orig', sql.Decimal(18, 2), originalValue)
      .input('rate', sql.Decimal(8, 2), rate)
      .input('amt', sql.Decimal(18, 2), amount)
      .input('rem', sql.Decimal(18, 2), remaining)
      .input('note', sql.NVarChar(255), note)
      .query(`
        UPDATE Depreciation
        SET Depreciation_Date = @dDate, Original_Value = @orig, Depreciation_Rate = @rate,
            Depreciation_Amount = @amt, Remaining_Value = @rem, Note = @note
        OUTPUT INSERTED.*
        WHERE Depreciation_ID = @id
      `);

    if (!updRes.recordset[0]) throw new HttpError(404, 'Không tìm thấy bản ghi khấu hao.');
    return res.json({ item: updRes.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/depreciation/:id', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'bản ghi khấu hao');
    const pool = await getPool();
    const delRes = await pool.request().input('id', sql.Int, id).query(`DELETE FROM Depreciation WHERE Depreciation_ID = @id`);
    if (delRes.rowsAffected[0] === 0) throw new HttpError(404, 'Không tìm thấy bản ghi khấu hao.');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/* ========================== ASSET HISTORY ========================== */

router.get('/asset-history', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const assetId = intOrNull(req.query.assetId);
    const employeeId = intOrNull(req.query.employeeId);
    const status = strOrNull(req.query.status, 50);

    const pool = await getPool();
    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search OR e.Full_Name LIKE @search OR ah.Note LIKE @search)');
    }
    if (assetId) {
      reqObj.input('assetId', sql.Int, assetId);
      filters.push('ah.Asset_ID = @assetId');
    }
    if (employeeId) {
      reqObj.input('empId', sql.Int, employeeId);
      filters.push('ah.Employee_ID = @empId');
    }
    if (status && status !== 'Tất cả') {
      reqObj.input('status', sql.NVarChar(50), status);
      filters.push('ah.Usage_Status = @status');
    }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const countRes = await reqObj.query(`
      SELECT COUNT(*) AS total
      FROM AssetHistory ah
      INNER JOIN Asset a ON ah.Asset_ID = a.Asset_ID
      INNER JOIN Employee e ON ah.Employee_ID = e.Employee_ID
      ${whereSql}
    `);

    const itemsRes = await reqObj.query(`
      SELECT
        ah.History_ID,
        ah.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        ah.Employee_ID,
        e.Full_Name AS Employee_Name,
        d.Department_Name,
        ah.Start_Date,
        ah.End_Date,
        ah.Usage_Status,
        ah.Note
      FROM AssetHistory ah
      INNER JOIN Asset a ON ah.Asset_ID = a.Asset_ID
      INNER JOIN Employee e ON ah.Employee_ID = e.Employee_ID
      LEFT JOIN Department d ON e.Department_ID = d.Department_ID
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

/* ========================== DAMAGE REPORTS (ADMIN) ========================== */

router.get('/damage-reports', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const search = strOrNull(req.query.search, 100);
    const status = strOrNull(req.query.status, 50);

    const pool = await getPool();
    const procJoin = await getActorJoinSql(
      pool,
      'AssetDamageReport',
      'Processed_By',
      'r.Processed_By',
      'pb'
    );

    const statsRes = await pool.request().query(`
      SELECT
        COUNT(*) AS totalReports,
        SUM(CASE WHEN Report_Status LIKE N'%Chờ%' THEN 1 ELSE 0 END) AS pendingReports,
        SUM(CASE WHEN Report_Status LIKE N'%Đang%' THEN 1 ELSE 0 END) AS processingReports,
        SUM(CASE WHEN Report_Status LIKE N'%Đã xử lý%' OR Report_Status LIKE N'%Hoàn%' THEN 1 ELSE 0 END) AS resolvedReports
      FROM AssetDamageReport
    `);

    const reqObj = pool.request().input('offset', sql.Int, offset).input('pageSize', sql.Int, pageSize);
    const filters: string[] = [];
    if (search) {
      reqObj.input('search', sql.NVarChar(120), `%${search}%`);
      filters.push('(a.Asset_Code LIKE @search OR a.Asset_Name LIKE @search OR e.Full_Name LIKE @search OR r.Damage_Description LIKE @search)');
    }
    if (status && status !== 'Tất cả') {
      reqObj.input('status', sql.NVarChar(50), status);
      filters.push('r.Report_Status = @status');
    }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const countRes = await reqObj.query(`
      SELECT COUNT(*) AS total
      FROM AssetDamageReport r
      INNER JOIN Asset a ON r.Asset_ID = a.Asset_ID
      INNER JOIN Employee e ON r.Employee_ID = e.Employee_ID
      ${whereSql}
    `);

    const itemsRes = await reqObj.query(`
      SELECT
        r.Report_ID,
        r.Asset_ID,
        a.Asset_Code,
        a.Asset_Name,
        r.Employee_ID,
        e.Full_Name AS Employee_Name,
        r.Report_Date,
        r.Damage_Description,
        r.Report_Status,
        r.Processed_Date,
        r.Note,
        ${procJoin.nameExpr} AS Processed_By_Name
      FROM AssetDamageReport r
      INNER JOIN Asset a ON r.Asset_ID = a.Asset_ID
      INNER JOIN Employee e ON r.Employee_ID = e.Employee_ID
      ${procJoin.joinSql}
      ${whereSql}
      ORDER BY r.Report_Date DESC, r.Report_ID DESC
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

router.put('/damage-reports/:id/process', async (req, res, next) => {
  try {
    const id = reqInt(req.params.id, 'báo cáo hỏng');
    const status = reqStr(req.body?.reportStatus, 'trạng thái xử lý', 50);
    const note = strOrNull(req.body?.note, 255);

    const row = await withTransaction(async (tx, pool) => {
      const processedBy = await getActorId(pool, 'AssetDamageReport', 'Processed_By', req.user!);
      const updRes = await createRequest(tx)
        .input('id', sql.Int, id)
        .input('status', sql.NVarChar(50), status)
        .input('byId', sql.Int, processedBy)
        .input('note', sql.NVarChar(255), note)
        .query(`
          UPDATE AssetDamageReport
          SET Report_Status = @status,
              Processed_By = @byId,
              Processed_Date = CAST(GETDATE() AS date),
              Note = @note
          OUTPUT INSERTED.*
          WHERE Report_ID = @id
        `);

      const updated = updRes.recordset[0];
      if (!updated) throw new HttpError(404, 'Không tìm thấy báo cáo hỏng.');

      const assetRes = await createRequest(tx)
        .input('aid', sql.Int, updated.Asset_ID)
        .query(`SELECT Asset_Code, Asset_Name FROM Asset WHERE Asset_ID = @aid`);
      const asset = assetRes.recordset[0];

      const empUserId = await findUserIdByEmployeeId(
        () => createRequest(tx),
        updated.Employee_ID
      );
      if (empUserId && asset) {
        await notifyUser(
          () => createRequest(tx),
          empUserId,
          `Cập nhật báo cáo hỏng ${asset.Asset_Code}`,
          `Báo cáo sự cố tài sản ${asset.Asset_Name} (${asset.Asset_Code}) đã chuyển sang trạng thái: ${status}.`,
          'DAMAGE_REPORT'
        );
      }

      return updated;
    });

    return res.json({ item: row });
  } catch (err) {
    return next(err);
  }
});

export default router;
