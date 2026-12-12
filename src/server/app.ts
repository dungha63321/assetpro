import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import { DatabaseUnavailableError } from './db.ts';
import { HttpError } from './helpers.ts';
import authRoutes from './routes/authRoutes.ts';
import notificationRoutes from './routes/notificationRoutes.ts';
import employeeRoutes from './routes/employeeRoutes.ts';
import adminCatalogRoutes from './routes/adminCatalogRoutes.ts';
import adminOperationsRoutes from './routes/adminOperationsRoutes.ts';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.use('/api', authRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/employee', employeeRoutes);
  app.use('/api/admin', adminCatalogRoutes);
  app.use('/api/admin', adminOperationsRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint không tồn tại.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    if (err instanceof DatabaseUnavailableError) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    // SQL Server constraint errors (547 = FK violation, 2627/2601 = Unique violation)
    const sqlErr = err as { number?: number; message?: string };
    if (sqlErr?.number === 547) {
      return res.status(409).json({
        error: 'Không thể thực hiện do ràng buộc dữ liệu liên quan trong cơ sở dữ liệu.',
      });
    }
    if (sqlErr?.number === 2627 || sqlErr?.number === 2601) {
      return res.status(409).json({ error: 'Dữ liệu bị trùng khóa duy nhất.' });
    }

    console.error('[API Error]', err);
    return res.status(500).json({ error: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.' });
  });

  return app;
}
