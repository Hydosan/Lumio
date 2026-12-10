import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema';

function createDb() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not configured');
  }
  const sql = neon(databaseUrl);
  return drizzle(sql, { schema });
}

export type AppDb = ReturnType<typeof createDb>;

let _db: AppDb | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

/**
 * Lazy singleton DB initializer so `next build` succeeds without `DATABASE_URL`.
 */
export function getDb(): AppDb {
  if (!_db) {
    _db = createDb();
  }
  return _db;
}
