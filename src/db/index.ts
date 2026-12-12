import { AsyncLocalStorage } from 'node:async_hooks';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

function createDb(connectionString: string, viaHyperdrive: boolean) {
  const client = postgres(connectionString, {
    // Hyperdrive pools for us; keep the per-request client small.
    max: 5,
    // Supabase's transaction pooler (the DATABASE_URL fallback) can't use
    // prepared statements; Hyperdrive can.
    prepare: viaHyperdrive,
    // Skip the extra round trip that looks up custom types; we use none.
    fetch_types: false,
  });
  return drizzle(client, { schema });
}

export type AppDb = ReturnType<typeof createDb>;

/**
 * Per-request database scope, opened by the Cloudflare Worker entry
 * (worker/index.ts). Workers can't share a socket between requests, so each
 * request gets its own client, connected through Hyperdrive.
 */
interface DbScope {
  hyperdriveConnectionString?: string;
  db?: AppDb;
}

export const dbScope = new AsyncLocalStorage<DbScope>();

function resolveConnection(): { url: string; viaHyperdrive: boolean } | null {
  const hyperdrive = dbScope.getStore()?.hyperdriveConnectionString;
  if (hyperdrive) return { url: hyperdrive, viaHyperdrive: true };
  const url = process.env.DATABASE_URL?.trim();
  return url ? { url, viaHyperdrive: false } : null;
}

export function isDatabaseConfigured(): boolean {
  return resolveConnection() !== null;
}

let processDb: AppDb | null = null;

/**
 * Returns the database for the current request (on Workers) or a lazy
 * process-wide client (Node: next dev, scripts, tests). Never connects at
 * import time, so builds succeed without credentials.
 */
export function getDb(): AppDb {
  const conn = resolveConnection();
  if (!conn) {
    throw new Error('DATABASE_URL is not configured');
  }
  const scope = dbScope.getStore();
  if (scope) {
    scope.db ??= createDb(conn.url, conn.viaHyperdrive);
    return scope.db;
  }
  processDb ??= createDb(conn.url, conn.viaHyperdrive);
  return processDb;
}
