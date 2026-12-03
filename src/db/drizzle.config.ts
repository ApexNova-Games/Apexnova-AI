import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/db/schema.ts',
  dialect: 'postgresql',
  dbCredentials: {
    host: process.env.SQL_HOST || 'localhost',
    database: process.env.SQL_DB_NAME || 'postgres',
    user: process.env.SQL_ADMIN_USER || 'postgres',
    password: process.env.SQL_ADMIN_PASSWORD || '',
    ssl: process.env.SQL_SSL === 'true' ? { rejectUnauthorized: false } : false,
  },
});
