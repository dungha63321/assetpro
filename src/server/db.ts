import sql from 'mssql';

export interface FkTargetMap {
  [tableAndColumn: string]: {
    refTable: 'Users' | 'Employee' | string;
    refColumn: string;
  };
}

let cachedPool: sql.ConnectionPool | null = null;
let poolConnecting: Promise<sql.ConnectionPool> | null = null;
let cachedFkTargets: FkTargetMap | null = null;
// Lưu driver thực tế đang được sử dụng để tạo Pool.
let activeSqlDriver: typeof sql = sql;

export function getSqlDriver(): typeof sql {
  return activeSqlDriver;
}

export function createRequest(
  target?: sql.ConnectionPool | sql.Transaction
): sql.Request {
  return new activeSqlDriver.Request(target);
}

export function getDbConfigSummary() {
  const authMode = (process.env.DB_AUTH_MODE || 'sql').toLowerCase();
  const server = process.env.DB_SERVER || '';
  const database = process.env.DB_NAME || 'quanlytaisandoanhnghiep';
  const port = process.env.DB_PORT ? Number(process.env.DB_PORT) : 1433;
  const instanceName = process.env.DB_INSTANCE || '';
  const user = process.env.DB_USER || '';
  const password = process.env.DB_PASSWORD || '';
  const encrypt = process.env.DB_ENCRYPT === 'true';
  const trustServerCertificate = process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false';

  const configured =
    Boolean(server) &&
    Boolean(database) &&
    (authMode === 'windows' || (Boolean(user) && Boolean(password)));

  return {
    authMode,
    server,
    database,
    port,
    instanceName,
    user,
    password,
    encrypt,
    trustServerCertificate,
    configured,
  };
}

export class DatabaseUnavailableError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, code = 'DB_UNAVAILABLE', statusCode = 503) {
    super(message);
    this.name = 'DatabaseUnavailableError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export async function getPool(): Promise<sql.ConnectionPool> {
  if (cachedPool && cachedPool.connected) {
    return cachedPool;
  }

  if (poolConnecting) {
    return poolConnecting;
  }

  const cfg = getDbConfigSummary();

  if (!cfg.configured) {
    throw new DatabaseUnavailableError(
      'Chưa cấu hình đầy đủ thông tin kết nối SQL Server (DB_SERVER, DB_NAME, DB_USER, DB_PASSWORD trong biến môi trường).',
      'DB_NOT_CONFIGURED',
      503
    );
  }

  poolConnecting = (async () => {
    try {
      let pool: sql.ConnectionPool;

      if (cfg.authMode === 'windows') {
        // Windows Integrated Authentication only works on Windows local machines with msnodesqlv8
        const serverTarget = cfg.instanceName
          ? `${cfg.server}\\${cfg.instanceName}`
          : cfg.server;
        const msnodesql = await import('mssql/msnodesqlv8.js').catch(() => null);
        if (!msnodesql) {
          throw new DatabaseUnavailableError(
            'Chế độ DB_AUTH_MODE=windows yêu cầu gói msnodesqlv8 trên hệ điều hành Windows. Để dùng đa nền tảng và deploy Vercel, hãy bật Mixed Mode (SQL Server Authentication) và đặt DB_AUTH_MODE=sql.',
            'WINDOWS_AUTH_DRIVER_MISSING',
            503
          );
        }
        const winConfig: sql.config = {
          server: serverTarget,
          database: cfg.database,
          driver: 'msnodesqlv8',
          options: {
            trustedConnection: true,
            trustServerCertificate: true,
          },
          pool: {
            max: 10,
            min: 0,
            idleTimeoutMillis: 30000,
          },
        } as sql.config;
        activeSqlDriver = msnodesql.default as typeof sql;
pool = await new activeSqlDriver.ConnectionPool(winConfig).connect();
      } else {
        const sqlConfig: sql.config = {
          server: cfg.server,
          database: cfg.database,
          user: cfg.user,
          password: cfg.password,
          ...(cfg.instanceName ? {} : { port: cfg.port }),
          options: {
            encrypt: cfg.encrypt,
            trustServerCertificate: cfg.trustServerCertificate,
            ...(cfg.instanceName ? { instanceName: cfg.instanceName } : {}),
            enableArithAbort: true,
          },
          connectionTimeout: 10000,
          requestTimeout: 15000,
          pool: {
            max: 10,
            min: 0,
            idleTimeoutMillis: 30000,
          },
        };
        activeSqlDriver = sql;
pool = await new activeSqlDriver.ConnectionPool(sqlConfig).connect();
      }

      pool.on('error', () => {
        cachedPool = null;
      });

      cachedPool = pool;
      await resolveFkTargets(pool);
      return pool;
    } catch (err) {
      cachedPool = null;
      if (err instanceof DatabaseUnavailableError) {
        throw err;
      }
      const message = err instanceof Error ? err.message : 'Lỗi kết nối SQL Server';
      throw new DatabaseUnavailableError(
        `Không thể kết nối tới SQL Server (${cfg.database}): ${message}`,
        'DB_CONNECTION_FAILED',
        503
      );
    } finally {
      poolConnecting = null;
    }
  })();

  return poolConnecting;
}

/**
 * Inspects sys.foreign_key_columns once per connection lifecycle so *_By columns
 * (Handover_By, Recall_By, Transfer_By, Maintenance_By, Disposal_By, Processed_By)
 * automatically bind the exact referenced ID (User_ID or Employee_ID).
 */
export async function resolveFkTargets(pool: sql.ConnectionPool): Promise<FkTargetMap> {
  if (cachedFkTargets) {
    return cachedFkTargets;
  }
  const result = await pool.request().query(`
    SELECT
      OBJECT_NAME(fkc.parent_object_id) AS TableName,
      COL_NAME(fkc.parent_object_id, fkc.parent_column_id) AS ColumnName,
      OBJECT_NAME(fkc.referenced_object_id) AS RefTable,
      COL_NAME(fkc.referenced_object_id, fkc.referenced_column_id) AS RefColumn
    FROM sys.foreign_key_columns fkc
    WHERE OBJECT_SCHEMA_NAME(fkc.parent_object_id) = 'dbo'
  `);
  const map: FkTargetMap = {};
  for (const row of result.recordset) {
    map[`${row.TableName}.${row.ColumnName}`] = {
      refTable: row.RefTable,
      refColumn: row.RefColumn,
    };
  }
  cachedFkTargets = map;
  return map;
}

export async function getActorTarget(
  pool: sql.ConnectionPool,
  tableName: string,
  columnName: string
): Promise<'Users' | 'Employee'> {
  const map = await resolveFkTargets(pool);
  const entry = map[`${tableName}.${columnName}`];
  if (entry?.refTable === 'Users') {
    return 'Users';
  }
  return 'Employee';
}


export async function withTransaction<T>(
  callback: (tx: sql.Transaction, pool: sql.ConnectionPool) => Promise<T>
): Promise<T> {
  const pool = await getPool();
  const driver = getSqlDriver();
  const tx = new driver.Transaction(pool);

  await tx.begin();

  try {
    const result = await callback(tx, pool);
    await tx.commit();
    return result;
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // Bỏ qua lỗi rollback nếu transaction đã bị SQL Server hủy.
    }

    throw err;
  }
}

export { sql };