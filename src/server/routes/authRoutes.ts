import { Router } from 'express';
import {
  clearSessionCookie,
  hashPassword,
  normalizeRole,
  requireAuth,
  setSessionCookie,
  signAuthToken,
  verifyPassword,
} from '../auth.ts';
import { getDbConfigSummary, getPool, sql } from '../db.ts';
import { HttpError, reqStr, strOrNull } from '../helpers.ts';

const router = Router();

router.get('/health', async (_req, res) => {
  const summary = getDbConfigSummary();
  if (!summary.configured) {
    return res.status(503).json({
      ok: false,
      dbConnected: false,
      database: summary.database,
      authMode: summary.authMode,
      message:
        'Chưa cấu hình biến môi trường SQL Server (DB_SERVER, DB_NAME, DB_USER, DB_PASSWORD).',
    });
  }

  try {
    const pool = await getPool();
    await pool.request().query('SELECT 1 AS ok');
    return res.json({
      ok: true,
      dbConnected: true,
      database: summary.database,
      authMode: summary.authMode,
    });
  } catch (err) {
    return res.status(503).json({
      ok: false,
      dbConnected: false,
      database: summary.database,
      authMode: summary.authMode,
      message: err instanceof Error ? err.message : 'Không thể kết nối SQL Server.',
    });
  }
});

router.post('/auth/login', async (req, res, next) => {
  try {
    const username = reqStr(req.body?.username, 'tên đăng nhập', 50);
    const password = reqStr(req.body?.password, 'mật khẩu', 255);
    const rememberMe = Boolean(req.body?.rememberMe);

    const pool = await getPool();
    const result = await pool
      .request()
      .input('username', sql.NVarChar(50), username)
      .query(`
        SELECT TOP 1
          u.User_ID,
          u.Username,
          u.Password,
          u.Employee_ID,
          COALESCE(NULLIF(u.Email, ''), e.Email) AS Email,
          COALESCE(NULLIF(u.Phone, ''), e.Phone) AS Phone,
          COALESCE(NULLIF(u.Address, ''), e.Address) AS Address,
          u.Role_ID,
          u.Is_Active,
          r.Role_Name,
          r.Is_Active AS Role_Active,
          e.Full_Name,
          e.Department_ID,
          e.Position,
          e.Status AS Employee_Active,
          d.Department_Name
        FROM Users u
        INNER JOIN Role r ON u.Role_ID = r.Role_ID
        INNER JOIN Employee e ON u.Employee_ID = e.Employee_ID
        LEFT JOIN Department d ON e.Department_ID = d.Department_ID
        WHERE u.Username = @username
      `);

    const user = result.recordset[0];
    if (!user) {
      return res.status(401).json({ error: 'Tài khoản hoặc mật khẩu không chính xác.' });
    }

    const { valid, needsRehash } = await verifyPassword(password, user.Password);
    if (!valid) {
      return res.status(401).json({ error: 'Tài khoản hoặc mật khẩu không chính xác.' });
    }

    if (!user.Is_Active || !user.Role_Active || !user.Employee_Active) {
      return res.status(403).json({ error: 'Tài khoản hoặc nhân viên đã ngừng hoạt động.' });
    }

    const normalizedRole = normalizeRole(user.Role_Name);
    if (!normalizedRole) {
      return res.status(403).json({
        error: 'Vai trò tài khoản không hợp lệ. Hệ thống chỉ hỗ trợ ADMIN và EMPLOYEE.',
      });
    }

    // Transparently upgrade any legacy non-bcrypt password in Users.Password to bcrypt
    if (needsRehash) {
      const upgradedHash = await hashPassword(password);
      await pool
        .request()
        .input('userId', sql.Int, user.User_ID)
        .input('pwHash', sql.NVarChar(255), upgradedHash)
        .query(`UPDATE Users SET Password = @pwHash WHERE User_ID = @userId`);
    }

    const token = signAuthToken({ userId: user.User_ID, role: normalizedRole }, rememberMe);
    setSessionCookie(res, req, token, rememberMe);

    const unreadRes = await pool
      .request()
      .input('uid', sql.Int, user.User_ID)
      .query(`SELECT COUNT(*) AS cnt FROM Notifications WHERE User_ID = @uid AND Is_Read = 0`);

    return res.json({
      token,
      user: {
        userId: user.User_ID,
        username: user.Username,
        employeeId: user.Employee_ID,
        fullName: user.Full_Name,
        email: user.Email || null,
        phone: user.Phone || null,
        address: user.Address || null,
        departmentId: user.Department_ID,
        departmentName: user.Department_Name || '',
        position: user.Position || null,
        roleId: user.Role_ID,
        roleName: user.Role_Name,
        role: normalizedRole,
      },
      unreadNotifications: unreadRes.recordset[0]?.cnt ?? 0,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/auth/logout', (req, res) => {
  clearSessionCookie(res, req);
  return res.json({ ok: true });
});

router.get('/auth/me', requireAuth, async (req, res, next) => {
  try {
    const pool = await getPool();
    const unreadRes = await pool
      .request()
      .input('uid', sql.Int, req.user!.userId)
      .query(`SELECT COUNT(*) AS cnt FROM Notifications WHERE User_ID = @uid AND Is_Read = 0`);

    const empRes = await pool
      .request()
      .input('eid', sql.Int, req.user!.employeeId)
      .query(`
        SELECT Gender, Date_Of_Birth, Status
        FROM Employee
        WHERE Employee_ID = @eid
      `);

    return res.json({
      user: {
        ...req.user!,
        gender: empRes.recordset[0]?.Gender ?? null,
        dateOfBirth: empRes.recordset[0]?.Date_Of_Birth ?? null,
        status: empRes.recordset[0]?.Status ?? true,
      },
      unreadNotifications: unreadRes.recordset[0]?.cnt ?? 0,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/auth/change-password', requireAuth, async (req, res, next) => {
  try {
    const currentPassword = reqStr(req.body?.currentPassword, 'mật khẩu hiện tại', 255);
    const newPassword = reqStr(req.body?.newPassword, 'mật khẩu mới', 255);
    if (newPassword.length < 6) {
      throw new HttpError(400, 'Mật khẩu mới phải có ít nhất 6 ký tự.');
    }

    const pool = await getPool();
    const userRes = await pool
      .request()
      .input('uid', sql.Int, req.user!.userId)
      .query(`SELECT Password FROM Users WHERE User_ID = @uid`);

    const stored = userRes.recordset[0]?.Password;
    const { valid } = await verifyPassword(currentPassword, stored);
    if (!valid) {
      return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
    }

    const hashed = await hashPassword(newPassword);
    await pool
      .request()
      .input('uid', sql.Int, req.user!.userId)
      .input('pw', sql.NVarChar(255), hashed)
      .query(`UPDATE Users SET Password = @pw WHERE User_ID = @uid`);

    return res.json({ ok: true, message: 'Đổi mật khẩu thành công.' });
  } catch (err) {
    return next(err);
  }
});

router.put('/auth/profile', requireAuth, async (req, res, next) => {
  try {
    const email = strOrNull(req.body?.email, 255);
    const phone = strOrNull(req.body?.phone, 20);
    const address = strOrNull(req.body?.address, 255);

    const pool = await getPool();
    await pool
      .request()
      .input('uid', sql.Int, req.user!.userId)
      .input('eid', sql.Int, req.user!.employeeId)
      .input('email', sql.NVarChar(255), email)
      .input('phone', sql.NVarChar(20), phone)
      .input('address', sql.NVarChar(255), address)
      .query(`
        UPDATE Users SET Email = @email, Phone = @phone, Address = @address WHERE User_ID = @uid;
        UPDATE Employee SET Email = @email, Phone = @phone, Address = @address WHERE Employee_ID = @eid;
      `);

    return res.json({ ok: true, message: 'Cập nhật thông tin cá nhân thành công.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
