import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export type CoordPrecision = 'venue_exact' | 'address_geocode' | 'city_fallback';
export type VenueType = 'livehouse' | 'arena' | 'outdoor' | 'club';
export type EventType = 'livehouse' | 'concert' | 'festival';
export type EventStatus = 'upcoming' | 'sold_out' | 'cancelled' | 'past';
export type EventSource = 'showstart_rss' | 'xiaohongshu' | 'community' | 'admin';
export type SourcePlatform =
  | 'showstart'
  | 'xiaohongshu'
  | 'damai'
  | 'maoyan'
  | 'wechat'
  | 'other';
export type SubmissionStatus = 'pending' | 'approved' | 'rejected';
export type SyncTriggerType = 'schedule' | 'manual';
export type SyncRunStatus = 'running' | 'success' | 'partial' | 'failed';

export const venues = pgTable(
  'venues',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    nameZh: text('name_zh').notNull(),
    nameEn: text('name_en'),
    normalizedName: text('normalized_name').notNull(),
    aliases: jsonb('aliases').$type<string[]>().notNull().default([]),
    cityZh: text('city_zh').notNull(),
    cityEn: text('city_en').notNull(),
    provinceZh: text('province_zh'),
    address: text('address'),
    lng: doublePrecision('lng').notNull(),
    lat: doublePrecision('lat').notNull(),
    coordPrecision: text('coord_precision').$type<CoordPrecision>().notNull().default('city_fallback'),
    amapPoiId: text('amap_poi_id'),
    venueType: text('venue_type').$type<VenueType>().notNull().default('livehouse'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('venues_city_normalized_uidx').on(table.cityZh, table.normalizedName),
    index('venues_city_idx').on(table.cityZh),
  ],
);

export const events = pgTable(
  'events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    titleEn: text('title_en'),
    artists: jsonb('artists').$type<string[]>().notNull().default([]),
    eventType: text('event_type').$type<EventType>().notNull().default('livehouse'),
    status: text('status').$type<EventStatus>().notNull().default('upcoming'),
    startTime: timestamp('start_time', { withTimezone: true }).notNull(),
    endTime: timestamp('end_time', { withTimezone: true }),
    cityZh: text('city_zh').notNull(),
    cityEn: text('city_en').notNull(),
    venueId: uuid('venue_id')
      .references(() => venues.id, { onDelete: 'restrict' })
      .notNull(),
    venueNameSnapshot: text('venue_name_snapshot').notNull(),
    addressSnapshot: text('address_snapshot'),
    lng: doublePrecision('lng').notNull(),
    lat: doublePrecision('lat').notNull(),
    coordPrecision: text('coord_precision').$type<CoordPrecision>().notNull().default('city_fallback'),
    priceMin: integer('price_min'),
    priceMax: integer('price_max'),
    posterUrl: text('poster_url'),
    description: text('description'),
    source: text('source').$type<EventSource>().notNull(),
    sourcePlatform: text('source_platform').$type<SourcePlatform>().notNull().default('showstart'),
    sourceEventId: text('source_event_id'),
    ticketUrl: text('ticket_url'),
    dedupeKey: text('dedupe_key').notNull(),
    isPublished: boolean('is_published').notNull().default(true),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('events_slug_uidx').on(table.slug),
    uniqueIndex('events_source_event_uidx')
      .on(table.source, table.sourceEventId)
      .where(sql`${table.sourceEventId} IS NOT NULL`),
    index('events_dedupe_key_idx').on(table.dedupeKey),
    index('events_published_status_start_idx').on(table.isPublished, table.status, table.startTime),
    index('events_city_start_idx').on(table.cityZh, table.startTime),
    index('events_lng_lat_idx').on(table.lng, table.lat),
    index('events_venue_id_idx').on(table.venueId),
  ],
);

export const eventSubmissions = pgTable(
  'event_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    artists: jsonb('artists').$type<string[]>().notNull().default([]),
    eventType: text('event_type').$type<EventType>().notNull().default('livehouse'),
    startTime: timestamp('start_time', { withTimezone: true }).notNull(),
    endTime: timestamp('end_time', { withTimezone: true }),
    cityZh: text('city_zh').notNull(),
    venueName: text('venue_name').notNull(),
    address: text('address'),
    priceMin: integer('price_min'),
    priceMax: integer('price_max'),
    sourcePlatform: text('source_platform').$type<SourcePlatform>().notNull().default('other'),
    ticketUrl: text('ticket_url').notNull(),
    posterUrl: text('poster_url'),
    notes: text('notes'),
    status: text('status').$type<SubmissionStatus>().notNull().default('pending'),
    reviewerNote: text('reviewer_note'),
    publishedEventId: uuid('published_event_id').references(() => events.id, { onDelete: 'set null' }),
    ipHash: text('ip_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  },
  (table) => [
    index('submissions_status_created_idx').on(table.status, table.createdAt),
    index('submissions_ip_created_idx').on(table.ipHash, table.createdAt),
    index('submissions_published_event_idx')
      .on(table.publishedEventId)
      .where(sql`${table.publishedEventId} IS NOT NULL`),
  ],
);

export const feedSources = pgTable(
  'feed_sources',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    routePath: text('route_path').notNull(),
    cityHintZh: text('city_hint_zh'),
    trustedHipHop: boolean('trusted_hip_hop').notNull().default(true),
    enabled: boolean('enabled').notNull().default(true),
    lastFetchedAt: timestamp('last_fetched_at', { withTimezone: true }),
    lastStatus: text('last_status'),
    lastError: text('last_error'),
    itemCount: integer('item_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('feed_sources_route_path_uidx').on(table.routePath)],
);

export const syncRuns = pgTable(
  'sync_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    executionId: text('execution_id'),
    triggerType: text('trigger_type').$type<SyncTriggerType>().notNull().default('manual'),
    status: text('status').$type<SyncRunStatus>().notNull().default('running'),
    feedsAttempted: integer('feeds_attempted').notNull().default(0),
    feedsSucceeded: integer('feeds_succeeded').notNull().default(0),
    eventsFound: integer('events_found').notNull().default(0),
    eventsInserted: integer('events_inserted').notNull().default(0),
    eventsUpdated: integer('events_updated').notNull().default(0),
    errorSummary: text('error_summary'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('sync_runs_execution_id_uidx')
      .on(table.executionId)
      .where(sql`${table.executionId} IS NOT NULL`),
    index('sync_runs_started_at_idx').on(table.startedAt),
  ],
);

/**
 * One row per UTC day: how many Mapbox map loads (billable `Map` inits) our
 * site reported. Mapbox bills web maps per load on a calendar-month basis.
 */
export const mapboxUsageDaily = pgTable(
  'mapbox_usage_daily',
  {
    day: date('day', { mode: 'string' }).primaryKey(),
    mapLoads: integer('map_loads').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [check('mapbox_usage_daily_map_loads_nonneg', sql`${table.mapLoads} >= 0`)],
);

/**
 * Artists the admin marks as featured: their shows get the HOT tag, alongside
 * the artists headlining the biggest tours (see lib/events/hot.ts).
 */
export const featuredArtists = pgTable(
  'featured_artists',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('featured_artists_name_uidx').on(sql`lower(${table.name})`),
    check('featured_artists_name_len', sql`char_length(${table.name}) between 1 and 80`),
  ],
);

export type FeaturedArtistRow = typeof featuredArtists.$inferSelect;
export type VenueRow = typeof venues.$inferSelect;
export type NewVenueRow = typeof venues.$inferInsert;
export type EventRow = typeof events.$inferSelect;
export type NewEventRow = typeof events.$inferInsert;
export type EventSubmissionRow = typeof eventSubmissions.$inferSelect;
export type FeedSourceRow = typeof feedSources.$inferSelect;
export type SyncRunRow = typeof syncRuns.$inferSelect;
export type MapboxUsageDailyRow = typeof mapboxUsageDaily.$inferSelect;
