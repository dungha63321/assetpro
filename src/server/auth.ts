import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { getPool, sql } from './db.ts';

export type AppRole = 'ADMIN' | 'EMPLOYEE';

export interface AuthUser {
  userId: number;
  username: string;
  employeeId: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  departmentId: number;
  departmentName: string;
  position: string | null;
  roleId: number;
  roleName: string;
  role: AppRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
function getJwtSecret(): string {
  return process.env.JWT_SECRET || process.env.SESSION_SECRET || EPHEMERAL_SECRET;
}

export const SESSION_COOKIE_NAME = 'assetpro_session';

export function normalizeRole(dbRoleName: string | null | undefined): AppRole | null {
  const val = (dbRoleName || '').trim().toLowerCase();
  if (
    val === 'admin' ||
    val === 'administrator' ||
    val === 'quản trị viên' ||
    val === 'quan tri vien' ||
    val === 'quantrivien'
  ) {
    return 'ADMIN';
  }
  if (
    val === 'employee' ||
    val === 'nhân viên' ||
    val === 'nhan vien' ||
    val === 'nhanvien' ||
    val === 'user' ||
    val === 'staff'
  ) {
    return 'EMPLOYEE';
  }
  return null;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(
  plain: string,
  stored: string
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!stored) {
    return { valid: false, needsRehash: false };
  }
  if (stored.startsWith('$2a$') || stored.startsWith('$2b$') || stored.startsWith('$2y$')) {
    const valid = await bcrypt.compare(plain, stored);
    return { valid, needsRehash: false };
  }
  // Support existing legacy SHA-256 hex or plaintext seed passwords in pre-populated DBs
  // and mark for immediate transparent upgrade to bcrypt on successful login.
  const sha256Hex = crypto.createHash('sha256').update(plain, 'utf8').digest('hex');
  if (/^[a-f0-9]{64}$/i.test(stored)) {
    const a = Buffer.from(sha256Hex, 'utf8');
    const b = Buffer.from(stored.toLowerCase(), 'utf8');
    const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    return { valid, needsRehash: valid };
  }

  const digestInput = crypto.createHash('sha256').update(plain, 'utf8').digest();
  const digestStored = crypto.createHash('sha256').update(stored, 'utf8').digest();
  const valid = crypto.timingSafeEqual(digestInput, digestStored);
  return { valid, needsRehash: valid };
}

export interface JwtPayload {
  userId: number;
  role: AppRole;
}

export function signAuthToken(payload: JwtPayload, rememberMe: boolean): string {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: rememberMe ? '7d' : '12h',
  });
}

export function verifyAuthToken(token: string): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as JwtPayload;
    if (!decoded || typeof decoded.userId !== 'number') {
      return null;
    }
    if (decoded.role !== 'ADMIN' && decoded.role !== 'EMPLOYEE') {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, req: Request, token: string, rememberMe: boolean) {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';

  const cookieParts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
  ];

  if (rememberMe) {
    cookieParts.push(`Max-Age=${7 * 24 * 60 * 60}`);
  }

  if (isHttps) {
    cookieParts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    cookieParts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

export function clearSessionCookie(res: Response, req: Request) {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';

  const cookieParts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];

  if (isHttps) {
    cookieParts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    cookieParts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && typeof req.cookies[SESSION_COOKIE_NAME] === 'string') {
    return req.cookies[SESSION_COOKIE_NAME];
  }
  return null;
}

function verifyMutationCsrf(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  // If Authorization Bearer header is used explicitly, CSRF via cookie does not apply
  if (req.headers.authorization?.startsWith('Bearer ')) {
    return true;
  }
  // Custom header check or Origin vs Host match for cookie-authenticated mutations
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host;
    } catch {
      return false;
    }
  }
  return false;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    if (!verifyMutationCsrf(req)) {
      return res.status(403).json({ error: 'Yêu cầu không hợp lệ (CSRF check failed).' });
    }

    const token = extractTokenFromRequest(req);
    if (!token) {
      return res.status(401).json({ error: 'Chưa đăng nhập hoặc phiên đã hết hạn.' });
    }

    const payload = verifyAuthToken(token);
    if (!payload) {
      return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('userId', sql.Int, payload.userId)
      .query(`
        SELECT TOP 1
          u.User_ID,
          u.Username,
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
        WHERE u.User_ID = @userId
      `);

    const row = result.recordset[0];
    if (!row || !row.Is_Active || !row.Role_Active || !row.Employee_Active) {
      return res.status(401).json({ error: 'Tài khoản đã bị vô hiệu hóa hoặc không tồn tại.' });
    }

    const normalized = normalizeRole(row.Role_Name);
    if (!normalized) {
      return res.status(403).json({
        error: 'Vai trò tài khoản không thuộc hệ thống (chỉ hỗ trợ ADMIN và EMPLOYEE).',
      });
    }

    req.user = {
      userId: row.User_ID,
      username: row.Username,
      employeeId: row.Employee_ID,
      fullName: row.Full_Name,
      email: row.Email || null,
      phone: row.Phone || null,
      address: row.Address || null,
      departmentId: row.Department_ID,
      departmentName: row.Department_Name || '',
      position: row.Position || null,
      roleId: row.Role_ID,
      roleName: row.Role_Name,
      role: normalized,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Chưa đăng nhập.' });
  }
  if (req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Bạn không có quyền Quản trị viên để thực hiện thao tác này.' });
  }
  return next();
}
