import type sql from 'mssql';
import { getActorTarget, getSqlDriver } from './db.ts';
import type { AuthUser } from './auth.ts';

export function parsePagination(query: Record<string, unknown>) {
  const pageRaw = Number(query.page ?? 1);
  const sizeRaw = Number(query.pageSize ?? 10);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const pageSize =
    Number.isFinite(sizeRaw) && sizeRaw >= 1 ? Math.min(Math.floor(sizeRaw), 100) : 10;
  const offset = (page - 1) * pageSize;
  return { page, pageSize, offset };
}

export function strOrNull(val: unknown, maxLen?: number): string | null {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  if (!s) return null;
  return maxLen ? s.slice(0, maxLen) : s;
}

export function reqStr(val: unknown, fieldLabel: string, maxLen?: number): string {
  const s = strOrNull(val, maxLen);
  if (!s) {
    throw new HttpError(400, `Vui lòng nhập ${fieldLabel}.`);
  }
  return s;
}

export function intOrNull(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  if (!Number.isInteger(n) || n <= 0) {
    throw new HttpError(400, 'Giá trị ID không hợp lệ.');
  }
  return n;
}

export function reqInt(val: unknown, fieldLabel: string): number {
  const n = Number(val);
  if (!Number.isInteger(n) || n <= 0) {
    throw new HttpError(400, `Vui lòng chọn ${fieldLabel} hợp lệ.`);
  }
  return n;
}

export function numOrNull(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) {
    throw new HttpError(400, 'Giá trị số không hợp lệ (không được âm).');
  }
  return n;
}

export function dateOrNull(val: unknown): Date | null {
  if (val === undefined || val === null || val === '') return null;
  const d = new Date(String(val));
  if (Number.isNaN(d.getTime())) {
    throw new HttpError(400, 'Định dạng ngày không hợp lệ.');
  }
  return d;
}

export function reqDate(val: unknown, fieldLabel: string): Date {
  const d = dateOrNull(val);
  if (!d) {
    throw new HttpError(400, `Vui lòng chọn ${fieldLabel}.`);
  }
  return d;
}

export class HttpError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function getActorId(
  pool: sql.ConnectionPool,
  tableName: string,
  columnName: string,
  user: AuthUser
): Promise<number> {
  const target = await getActorTarget(pool, tableName, columnName);
  return target === 'Users' ? user.userId : user.employeeId;
}

export async function getActorJoinSql(
  pool: sql.ConnectionPool,
  tableName: string,
  columnName: string,
  sourceExpr: string,
  aliasPrefix: string
): Promise<{ joinSql: string; nameExpr: string }> {
  const target = await getActorTarget(pool, tableName, columnName);

  if (target === 'Users') {
    return {
      joinSql: `LEFT JOIN Users ${aliasPrefix}_u ON ${sourceExpr} = ${aliasPrefix}_u.User_ID
                LEFT JOIN Employee ${aliasPrefix}_e ON ${aliasPrefix}_u.Employee_ID = ${aliasPrefix}_e.Employee_ID`,
      nameExpr: `COALESCE(${aliasPrefix}_e.Full_Name, ${aliasPrefix}_u.Username)`,
    };
  }

  return {
    joinSql: `LEFT JOIN Employee ${aliasPrefix}_e ON ${sourceExpr} = ${aliasPrefix}_e.Employee_ID`,
    nameExpr: `${aliasPrefix}_e.Full_Name`,
  };
}

export async function notifyUser(
  requestFactory: () => sql.Request,
  userId: number,
  title: string,
  message: string,
  type: string
) {
  const driver = getSqlDriver();

  await requestFactory()
    .input('nUserId', driver.Int, userId)
    .input('nTitle', driver.NVarChar(200), title.slice(0, 200))
    .input('nMessage', driver.NVarChar(1000), message.slice(0, 1000))
    .input('nType', driver.NVarChar(50), type.slice(0, 50))
    .query(`
      INSERT INTO Notifications (User_ID, Title, Message, Type, Is_Read, Created_At)
      VALUES (@nUserId, @nTitle, @nMessage, @nType, 0, SYSDATETIME())
    `);
}

export async function findUserIdByEmployeeId(
  requestFactory: () => sql.Request,
  employeeId: number
): Promise<number | null> {
  const driver = getSqlDriver();

  const res = await requestFactory()
    .input('empIdLookup', driver.Int, employeeId)
    .query(`
      SELECT TOP 1 User_ID
      FROM Users
      WHERE Employee_ID = @empIdLookup
        AND Is_Active = 1
    `);

  return res.recordset[0]?.User_ID ?? null;
}