import { sql } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from './index';
import { feedSources } from './schema';

export interface SeedFeedDefinition {
  name: string;
  routePath: string;
  cityHintZh: string | null;
  trustedHipHop: boolean;
  enabled: boolean;
}

/**
 * Strictly real ShowStart RSSHub feed definitions (showStyle=6 is ShowStart HipHop).
 * Zero mock events or fake venues are ever seeded.
 */
export const DEFAULT_FEED_SOURCES: SeedFeedDefinition[] = [
  {
    name: '秀动全国 HipHop 专场 (Style 6)',
    routePath: '/showstart/event/0/6',
    cityHintZh: null,
    trustedHipHop: true,
    enabled: true,
  },
  {
    name: '秀动搜索 · 说唱',
    routePath: '/showstart/search/event/%E8%AF%B4%E5%94%B1',
    cityHintZh: null,
    trustedHipHop: false,
    enabled: true,
  },
  {
    name: '秀动搜索 · hiphop',
    routePath: '/showstart/search/event/hiphop',
    cityHintZh: null,
    trustedHipHop: false,
    enabled: true,
  },
  {
    name: '秀动搜索 · rap',
    routePath: '/showstart/search/event/rap',
    cityHintZh: null,
    trustedHipHop: false,
    enabled: true,
  },
  { name: '北京 HipHop', routePath: '/showstart/event/10/6', cityHintZh: '北京', trustedHipHop: true, enabled: true },
  { name: '上海 HipHop', routePath: '/showstart/event/21/6', cityHintZh: '上海', trustedHipHop: true, enabled: true },
  { name: '成都 HipHop', routePath: '/showstart/event/28/6', cityHintZh: '成都', trustedHipHop: true, enabled: true },
  { name: '广州 HipHop', routePath: '/showstart/event/20/6', cityHintZh: '广州', trustedHipHop: true, enabled: true },
  { name: '深圳 HipHop', routePath: '/showstart/event/755/6', cityHintZh: '深圳', trustedHipHop: true, enabled: true },
  { name: '杭州 HipHop', routePath: '/showstart/event/571/6', cityHintZh: '杭州', trustedHipHop: true, enabled: true },
  { name: '重庆 HipHop', routePath: '/showstart/event/23/6', cityHintZh: '重庆', trustedHipHop: true, enabled: true },
  { name: '武汉 HipHop', routePath: '/showstart/event/27/6', cityHintZh: '武汉', trustedHipHop: true, enabled: true },
  { name: '长沙 HipHop', routePath: '/showstart/event/731/6', cityHintZh: '长沙', trustedHipHop: true, enabled: true },
  { name: '西安 HipHop', routePath: '/showstart/event/29/6', cityHintZh: '西安', trustedHipHop: true, enabled: true },
  { name: '南京 HipHop', routePath: '/showstart/event/25/6', cityHintZh: '南京', trustedHipHop: true, enabled: true },
  { name: '苏州 HipHop', routePath: '/showstart/event/512/6', cityHintZh: '苏州', trustedHipHop: true, enabled: true },
  { name: '天津 HipHop', routePath: '/showstart/event/22/6', cityHintZh: '天津', trustedHipHop: true, enabled: true },
  { name: '郑州 HipHop', routePath: '/showstart/event/371/6', cityHintZh: '郑州', trustedHipHop: true, enabled: true },
  { name: '厦门 HipHop', routePath: '/showstart/event/592/6', cityHintZh: '厦门', trustedHipHop: true, enabled: true },
  { name: '昆明 HipHop', routePath: '/showstart/event/871/6', cityHintZh: '昆明', trustedHipHop: true, enabled: true },
  { name: '沈阳 HipHop', routePath: '/showstart/event/24/6', cityHintZh: '沈阳', trustedHipHop: true, enabled: true },
  { name: '太原 HipHop', routePath: '/showstart/event/351/6', cityHintZh: '太原', trustedHipHop: true, enabled: true },
  { name: '青岛 HipHop', routePath: '/showstart/event/532/6', cityHintZh: '青岛', trustedHipHop: true, enabled: true },
  { name: '济南 HipHop', routePath: '/showstart/event/531/6', cityHintZh: '济南', trustedHipHop: true, enabled: true },
];

export async function seedFeedSources(): Promise<number> {
  if (!isDatabaseConfigured()) {
    throw new Error('DATABASE_URL is not configured');
  }
  const db = getDb();

  await db
    .insert(feedSources)
    .values(
      DEFAULT_FEED_SOURCES.map((f) => ({
        name: f.name,
        routePath: f.routePath,
        cityHintZh: f.cityHintZh,
        trustedHipHop: f.trustedHipHop,
        enabled: f.enabled,
      })),
    )
    .onConflictDoUpdate({
      target: feedSources.routePath,
      set: {
        name: sql`excluded.name`,
        cityHintZh: sql`excluded.city_hint_zh`,
        trustedHipHop: sql`excluded.trusted_hip_hop`,
        updatedAt: new Date(),
      },
    });

  return DEFAULT_FEED_SOURCES.length;
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('/src/db/seed.ts');

if (isDirectRun) {
  seedFeedSources()
    .then((count) => {
      console.log(`Seeded ${count} real ShowStart RSSHub feed_sources (0 mock events).`);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
