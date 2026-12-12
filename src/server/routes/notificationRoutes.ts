import { Router } from 'express';
import { requireAuth } from '../auth.ts';
import { getPool, sql } from '../db.ts';
import { HttpError, parsePagination, reqInt } from '../helpers.ts';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query);
    const filter = String(req.query.filter || 'all');

    const pool = await getPool();
    const whereClause =
      filter === 'unread' ? 'WHERE User_ID = @uid AND Is_Read = 0' : 'WHERE User_ID = @uid';

    const countRes = await pool
      .request()
      .input('uid', sql.Int, req.user!.userId)
      .query(`SELECT COUNT(*) AS total FROM Notifications ${whereClause}`);

    const unreadRes = await pool
      .request()
      .input('uid', sql.Int, req.user!.userId)
      .query(`SELECT COUNT(*) AS unread FROM Notifications WHERE User_ID = @uid AND Is_Read = 0`);

    const itemsRes = await pool
      .request()
      .input('uid', sql.Int, req.user!.userId)
      .input('offset', sql.Int, offset)
      .input('pageSize', sql.Int, pageSize)
      .query(`
        SELECT Notification_ID, User_ID, Title, Message, Type, Is_Read, Created_At
        FROM Notifications
        ${whereClause}
        ORDER BY Created_At DESC, Notification_ID DESC
        OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
      `);

    return res.json({
      items: itemsRes.recordset,
      total: countRes.recordset[0]?.total ?? 0,
      unreadCount: unreadRes.recordset[0]?.unread ?? 0,
      page,
      pageSize,
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    const notificationId = reqInt(req.params.id, 'thông báo');
    const pool = await getPool();
    const result = await pool
      .request()
      .input('nid', sql.Int, notificationId)
      .input('uid', sql.Int, req.user!.userId)
      .query(`
        UPDATE Notifications
        SET Is_Read = 1
        WHERE Notification_ID = @nid AND User_ID = @uid
      `);

    if (result.rowsAffected[0] === 0) {
      throw new HttpError(404, 'Không tìm thấy thông báo thuộc tài khoản của bạn.');
    }
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.patch('/read-all', async (req, res, next) => {
  try {
    const pool = await getPool();
    await pool
      .request()
      .input('uid', sql.Int, req.user!.userId)
      .query(`UPDATE Notifications SET Is_Read = 1 WHERE User_ID = @uid AND Is_Read = 0`);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
