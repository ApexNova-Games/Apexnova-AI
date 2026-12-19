import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

const { Pool } = pg;

declare global {
  // eslint-disable-next-line no-var
  var _postgresPool: pg.Pool | undefined;
}

function isTransientIdleDisconnect(err: Error & { code?: string }): boolean {
  const code = err.code || '';
  const msg = (err.message || '').toLowerCase();
  if (
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'EPIPE' ||
    code === '57P01' || // admin_shutdown
    code === '57P02' || // crash_shutdown
    code === '57P03' || // cannot_connect_now (scale-to-zero wake)
    code === '08001' ||
    code === '08003' ||
    code === '08006'
  ) {
    return true;
  }
  return (
    msg.includes('connection terminated unexpectedly') ||
    msg.includes('terminating connection due to administrator command') ||
    msg.includes('server closed the connection unexpectedly') ||
    msg.includes('connection ended unexpectedly') ||
    msg.includes('socket hang up')
  );
}

function getPool(): pg.Pool {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      min: 0,
      max: 10,
      idleTimeoutMillis: 10_000,
      maxLifetimeSeconds: 180,
      connectionTimeoutMillis: 20_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    });
    global._postgresPool.on('error', (err: Error & { code?: string }) => {
      // pg.Pool automatically evicts failed idle clients and opens fresh connections on the next query.
      if (isTransientIdleDisconnect(err)) {
        console.warn('[CloudSQL] Idle client recycled after disconnect:', err.message);
        return;
      }
      console.error('[CloudSQL] Idle pool client error:', err.message);
    });
  }
  return global._postgresPool;
}

export const pool = getPool();
export const db = drizzle(pool, { schema });
export { schema };
