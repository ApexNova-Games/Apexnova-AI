import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

const { Pool } = pg;

declare global {
  // eslint-disable-next-line no-var
  var _postgresPool: pg.Pool | undefined;
}

function getPool(): pg.Pool {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
    });
    global._postgresPool.on('error', (err) => {
      console.error('[CloudSQL] Idle pool client error:', err.message);
    });
  }
  return global._postgresPool;
}

export const db = drizzle(getPool(), { schema });
export { schema };
