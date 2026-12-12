import { and, gte, lt, sql } from 'drizzle-orm';
import type { AppDb } from '@/db';
import { mapboxUsageDaily } from '@/db/schema';

/** Mapbox GL JS web: map loads included free each calendar month. */
export const MAPBOX_FREE_MAP_LOADS_PER_MONTH = 50_000;

export interface MapboxUsageDay {
  day: string; // YYYY-MM-DD (UTC)
  mapLoads: number;
}

export interface MapboxUsageSummary {
  month: string; // YYYY-MM (UTC)
  today: string;
  monthToDate: number;
  todayLoads: number;
  freeTier: number;
  percentOfFreeTier: number;
  projectedMonthEnd: number;
  previousMonthTotal: number;
  days: MapboxUsageDay[]; // every day of the current month up to today, zero-filled
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function monthBounds(now: Date) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return { start, next, prev };
}

/** Pure: turns stored daily rows into what the admin panel shows. */
export function summarizeMapboxUsage(rows: MapboxUsageDay[], now: Date): MapboxUsageSummary {
  const { start, next, prev } = monthBounds(now);
  const today = isoDay(now);
  const byDay = new Map(rows.map((r) => [r.day, r.mapLoads]));

  const days: MapboxUsageDay[] = [];
  for (let d = new Date(start); isoDay(d) <= today; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = isoDay(d);
    days.push({ day: key, mapLoads: byDay.get(key) ?? 0 });
  }

  const monthToDate = days.reduce((sum, d) => sum + d.mapLoads, 0);
  const prevStart = isoDay(prev);
  const monthStart = isoDay(start);
  const previousMonthTotal = rows
    .filter((r) => r.day >= prevStart && r.day < monthStart)
    .reduce((sum, r) => sum + r.mapLoads, 0);

  const msInMonth = next.getTime() - start.getTime();
  const elapsed = Math.max(now.getTime() - start.getTime(), 60 * 60 * 1000);
  const projectedMonthEnd = Math.round((monthToDate / elapsed) * msInMonth);

  return {
    month: monthStart.slice(0, 7),
    today,
    monthToDate,
    todayLoads: byDay.get(today) ?? 0,
    freeTier: MAPBOX_FREE_MAP_LOADS_PER_MONTH,
    percentOfFreeTier: (monthToDate / MAPBOX_FREE_MAP_LOADS_PER_MONTH) * 100,
    projectedMonthEnd,
    previousMonthTotal,
    days,
  };
}

// Kept identical to the `mapboxUsageDaily` definition in src/db/schema.ts so
// `npm run db:push` sees no difference. Creating it here means a fresh
// production database works without a manual push step.
const CREATE_TABLE_SQL = sql`
  CREATE TABLE IF NOT EXISTS "mapbox_usage_daily" (
    "day" date PRIMARY KEY NOT NULL,
    "map_loads" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "mapbox_usage_daily_map_loads_nonneg" CHECK ("map_loads" >= 0)
  )
`;

let tableReady: Promise<void> | null = null;

function ensureTable(db: AppDb): Promise<void> {
  if (!tableReady) {
    tableReady = db
      .execute(CREATE_TABLE_SQL)
      .then(() => undefined)
      .catch((err: unknown) => {
        tableReady = null; // retry on the next request
        throw err;
      });
  }
  return tableReady;
}

/** Atomically adds one map load to today's (UTC) counter. */
export async function recordMapLoad(db: AppDb): Promise<void> {
  await ensureTable(db);
  await db.execute(sql`
    INSERT INTO "mapbox_usage_daily" ("day", "map_loads", "updated_at")
    VALUES ((now() AT TIME ZONE 'utc')::date, 1, now())
    ON CONFLICT ("day") DO UPDATE
      SET "map_loads" = "mapbox_usage_daily"."map_loads" + 1,
          "updated_at" = now()
  `);
}

export async function getMapboxUsageSummary(
  db: AppDb,
  now: Date = new Date(),
): Promise<MapboxUsageSummary> {
  await ensureTable(db);
  const { prev, next } = monthBounds(now);
  const rows = await db
    .select({ day: mapboxUsageDaily.day, mapLoads: mapboxUsageDaily.mapLoads })
    .from(mapboxUsageDaily)
    .where(and(gte(mapboxUsageDaily.day, isoDay(prev)), lt(mapboxUsageDaily.day, isoDay(next))));
  return summarizeMapboxUsage(rows, now);
}

/**
 * Cheap guard so other sites can't inflate the counter from a browser.
 * (A determined script can still forge headers; the counter is a guide —
 * Mapbox's own account statistics page is the billing source of truth.)
 */
export function isSameOriginRequest(headers: Headers, requestHost: string): boolean {
  const fetchSite = headers.get('sec-fetch-site');
  if (fetchSite) return fetchSite === 'same-origin';
  const origin = headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host === requestHost;
  } catch {
    return false;
  }
}
