import { metric } from '@vercel/functions';
import { and, eq, gt, inArray, isNull, lt, or } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import {
  events,
  feedSources,
  type EventRow,
  syncRuns,
  venues,
  type FeedSourceRow,
  type SyncTriggerType,
} from '@/db/schema';
import { resolveChinaCity } from '@/lib/cities';
import {
  normalizeVenueName,
  resolveVenueLocation,
  type GeocodeResolveInput,
  type ResolvedVenueLocation,
} from '@/lib/amap/geocode';
import { buildDedupeKey, buildEventSlug, SOURCE_PRIORITY } from './dedupe';
import { findDuplicateEventInDb, runAutomatedDuplicateCheck } from './duplicate-check';
import { classifyEventType, isRapEvent } from './rap-classifier';
import { RequestBudget } from './request-budget';
import type { ParsedShowstartEvent } from './rsshub-showstart';
import {
  activityToParsedEvent,
  routePathToListParams,
  ShowstartClient,
  type ShowstartSite,
} from './showstart-api';

/**
 * Outbound requests one sync run may make. Workers Free allows 50 per
 * invocation; Hyperdrive queries don't count. A few are kept in reserve.
 */
const SUBREQUEST_BUDGET = 44;
/** Left for AMap after Showstart lists and event pages. */
const AMAP_RESERVE = 6;

export interface SyncSummary {
  skipped: boolean;
  skipReason?: string;
  runId?: string;
  status: 'success' | 'partial' | 'failed' | 'skipped';
  feedsAttempted: number;
  feedsSucceeded: number;
  eventsFound: number;
  eventsInserted: number;
  eventsUpdated: number;
  duplicatesRemoved?: number;
  errors: string[];
}

function sameTime(a: Date | null, b: Date | null): boolean {
  return (a?.getTime() ?? null) === (b?.getTime() ?? null);
}

/** True when an upsert would write back exactly what the row already holds. */
function isUnchanged(
  row: EventRow,
  item: ParsedShowstartEvent,
  venue: ResolvedVenueLocation,
  eventType: ReturnType<typeof classifyEventType>,
  computedStatus: 'past' | 'upcoming',
): boolean {
  const status = row.status === 'cancelled' || row.status === 'sold_out' ? row.status : computedStatus;
  const artistsCovered = item.artists.every((artist) => row.artists.includes(artist));
  return (
    row.source === 'showstart_rss' &&
    row.title === item.title &&
    artistsCovered &&
    row.eventType === eventType &&
    row.status === status &&
    sameTime(row.startTime, item.startTime) &&
    sameTime(row.endTime, item.endTime ?? row.endTime) &&
    row.cityZh === venue.cityZh &&
    row.venueId === venue.venueId &&
    row.venueNameSnapshot === venue.venueName &&
    row.addressSnapshot === (venue.address ?? row.addressSnapshot) &&
    row.lng === venue.lng &&
    row.lat === venue.lat &&
    row.coordPrecision === venue.coordPrecision &&
    row.priceMin === (item.priceMin ?? row.priceMin) &&
    row.priceMax === (item.priceMax ?? row.priceMax) &&
    row.posterUrl === (item.posterUrl ?? row.posterUrl) &&
    row.description === (item.rawDescription || row.description) &&
    row.ticketUrl === item.ticketUrl
  );
}

export async function runShowstartSync(options: {
  executionId?: string;
  triggerType: SyncTriggerType;
  feedLimit?: number;
}): Promise<SyncSummary> {
  if (!isDatabaseConfigured()) {
    throw new Error('DATABASE_URL is not configured');
  }

  const startedAtMs = performance.now();
  const db = getDb();

  // 1. Idempotency check for Vercel Schedules duplicate delivery
  if (options.executionId) {
    const existingExec = await db
      .select({ id: syncRuns.id })
      .from(syncRuns)
      .where(eq(syncRuns.executionId, options.executionId))
      .limit(1);

    if (existingExec.length > 0) {
      return {
        skipped: true,
        skipReason: 'duplicate_execution_id',
        runId: existingExec[0].id,
        status: 'skipped',
        feedsAttempted: 0,
        feedsSucceeded: 0,
        eventsFound: 0,
        eventsInserted: 0,
        eventsUpdated: 0,
        errors: [],
      };
    }
  }

  // 2. Overlap guard: skip if a sync started within the last 10 minutes is still running.
  // Older 'running' rows belong to invocations the platform killed; close them out.
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
  await db
    .update(syncRuns)
    .set({
      status: 'failed',
      errorSummary: 'Run was stopped before it finished (time or CPU limit).',
      finishedAt: new Date(),
    })
    .where(and(eq(syncRuns.status, 'running'), lt(syncRuns.startedAt, tenMinutesAgo)));
  const activeRun = await db
    .select({ id: syncRuns.id })
    .from(syncRuns)
    .where(and(eq(syncRuns.status, 'running'), gt(syncRuns.startedAt, tenMinutesAgo)))
    .limit(1);

  if (activeRun.length > 0) {
    return {
      skipped: true,
      skipReason: 'already_running',
      runId: activeRun[0].id,
      status: 'skipped',
      feedsAttempted: 0,
      feedsSucceeded: 0,
      eventsFound: 0,
      eventsInserted: 0,
      eventsUpdated: 0,
      errors: [],
    };
  }

  const [runRow] = await db
    .insert(syncRuns)
    .values({
      executionId: options.executionId ?? null,
      triggerType: options.triggerType,
      status: 'running',
    })
    .returning();

  const enabledFeedsQuery = db
    .select()
    .from(feedSources)
    .where(eq(feedSources.enabled, true));
  const allEnabledFeeds: FeedSourceRow[] = await enabledFeedsQuery;
  const feedsToRun =
    typeof options.feedLimit === 'number' && options.feedLimit > 0
      ? allEnabledFeeds.slice(0, options.feedLimit)
      : allEnabledFeeds;

  let feedsSucceeded = 0;
  const errors: string[] = [];
  const dedupedBySourceId = new Map<string, ParsedShowstartEvent>();

  const budget = new RequestBudget(SUBREQUEST_BUDGET);
  const client = new ShowstartClient(budget.wrap(fetch));
  // AMap free keys reject bursts, so its calls are spaced out.
  const amapFetch = budget.wrap(fetch, { minIntervalMs: 350 });

  // 3. Pull each feed straight from Showstart's API (one shared token)
  for (const feed of feedsToRun) {
    try {
      const params = routePathToListParams(feed.routePath);
      if (!params) throw new Error(`Unsupported route path ${feed.routePath}`);
      const maxPages = params.keyword ? 1 : params.cityCode === '0' ? 6 : 2;
      const activities = await client.listAll(params, maxPages);
      const parsedItems = activities
        .map((item) => activityToParsedEvent(item, { cityHintZh: feed.cityHintZh }))
        .filter((item): item is ParsedShowstartEvent => item !== null);
      const rapItems = parsedItems.filter((item) =>
        isRapEvent(item, { trustedHipHop: feed.trustedHipHop }),
      );

      for (const item of rapItems) {
        if (!dedupedBySourceId.has(item.sourceEventId)) {
          dedupedBySourceId.set(item.sourceEventId, item);
        }
      }

      feedsSucceeded += 1;
      await db
        .update(feedSources)
        .set({
          lastFetchedAt: new Date(),
          lastStatus: 'ok',
          lastError: null,
          itemCount: rapItems.length,
          updatedAt: new Date(),
        })
        .where(eq(feedSources.id, feed.id));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`${feed.name}: ${message}`);
      await db
        .update(feedSources)
        .set({
          lastFetchedAt: new Date(),
          lastStatus: 'error',
          lastError: message.slice(0, 500),
          updatedAt: new Date(),
        })
        .where(eq(feedSources.id, feed.id));
    }
  }

  // 4. Resolve each venue once, then upsert events
  let eventsInserted = 0;
  let eventsUpdated = 0;
  const now = new Date();
  const uniqueEvents = Array.from(dedupedBySourceId.values());

  const venueCache = new Map<string, ResolvedVenueLocation>();
  const uniqueVenueInputs = new Map<string, GeocodeResolveInput & { firstEventId: string; firstStartMs: number }>();

  for (const item of uniqueEvents) {
    const canonicalCity = resolveChinaCity(item.cityZh)?.cityZh ?? item.cityZh.trim();
    const venueKey = `${canonicalCity}|${normalizeVenueName(item.venueName)}`;
    const existing = uniqueVenueInputs.get(venueKey);
    if (!existing) {
      const eventType = classifyEventType(item.title, item.venueName);
      const venueTypeHint =
        eventType === 'festival' ? 'outdoor' : eventType === 'concert' ? 'arena' : 'livehouse';
      uniqueVenueInputs.set(venueKey, {
        venueName: item.venueName,
        cityZh: canonicalCity,
        venueTypeHint,
        firstEventId: item.sourceEventId,
        firstStartMs: item.startTime.getTime(),
      });
    } else if (item.startTime.getTime() < existing.firstStartMs) {
      existing.firstEventId = item.sourceEventId;
      existing.firstStartMs = item.startTime.getTime();
    }
  }

  // One read of the venue table serves every cache lookup in this run.
  const venueRows = await db.select().from(venues);
  const venueRowByKey = new Map(venueRows.map((row) => [`${row.cityZh}|${row.normalizedName}`, row]));
  // Venues already pinned precisely need no lookups at all.
  const preciseVenueKeys = new Set(
    venueRows.filter((row) => row.coordPrecision !== 'city_fallback').map((row) => `${row.cityZh}|${row.normalizedName}`),
  );

  // Showstart event pages carry the venue's coordinates. Soonest shows first;
  // whatever doesn't fit in this run's budget is fetched on the next run.
  const needsLookup = Array.from(uniqueVenueInputs.entries())
    .filter(([key]) => !preciseVenueKeys.has(key))
    .sort((a, b) => a[1].firstStartMs - b[1].firstStartMs);
  const siteBudget = Math.max(0, budget.remaining - AMAP_RESERVE);
  const siteTargets = needsLookup.slice(0, siteBudget);
  const SITE_BATCH = 4;
  for (let i = 0; i < siteTargets.length; i += SITE_BATCH) {
    await Promise.all(
      siteTargets.slice(i, i + SITE_BATCH).map(async ([, input]) => {
        try {
          const site: ShowstartSite | null = await client.fetchEventSite(input.firstEventId);
          if (site) input.knownLocation = { lng: site.lng, lat: site.lat, address: site.address };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`Venue page ${input.cityZh}/${input.venueName}: ${msg}`);
        }
      }),
    );
  }

  const geocodeDeps = {
    fetchImpl: amapFetch,
    findCachedVenue: async (cityZh: string, normalizedName: string) =>
      venueRowByKey.get(`${cityZh}|${normalizedName}`) ?? null,
  };

  // Existing rows for these Showstart ids, fetched in one query.
  const sourceIds = uniqueEvents.map((item) => item.sourceEventId);
  const existingRows =
    sourceIds.length > 0
      ? await db
          .select()
          .from(events)
          .where(and(eq(events.source, 'showstart_rss'), inArray(events.sourceEventId, sourceIds)))
      : [];
  const existingBySourceId = new Map(existingRows.map((row) => [row.sourceEventId ?? '', row]));
  const unchangedIds: string[] = [];
  const venueEntries = Array.from(uniqueVenueInputs.entries());
  const WORKER_BATCH = 4;
  for (let i = 0; i < venueEntries.length; i += WORKER_BATCH) {
    const batch = venueEntries.slice(i, i + WORKER_BATCH);
    await Promise.all(
      batch.map(async ([venueKey, input]) => {
        try {
          const resolved = await resolveVenueLocation(input, geocodeDeps);
          venueCache.set(venueKey, resolved);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`Venue ${input.cityZh}/${input.venueName}: ${msg}`);
        }
      }),
    );
  }

  for (let i = 0; i < uniqueEvents.length; i += WORKER_BATCH) {
    const batch = uniqueEvents.slice(i, i + WORKER_BATCH);
    await Promise.all(
      batch.map(async (item) => {
        try {
          const eventType = classifyEventType(item.title, item.venueName);
          const canonicalCity = resolveChinaCity(item.cityZh)?.cityZh ?? item.cityZh.trim();
          const venueKey = `${canonicalCity}|${normalizeVenueName(item.venueName)}`;
          const venue =
            venueCache.get(venueKey) ??
            (await resolveVenueLocation(
              {
                venueName: item.venueName,
                cityZh: canonicalCity,
                venueTypeHint:
                  eventType === 'festival' ? 'outdoor' : eventType === 'concert' ? 'arena' : 'livehouse',
              },
              geocodeDeps,
            ));

          const dedupeKey = buildDedupeKey({
            cityZh: venue.cityZh,
            startTime: item.startTime,
            venueName: venue.venueName,
            title: item.title,
          });

          const slug = buildEventSlug({
            title: item.title,
            cityEn: venue.cityEn,
            sourceEventId: item.sourceEventId,
            dedupeKey,
          });

          const effectiveEndMs = item.endTime
            ? item.endTime.getTime()
            : item.startTime.getTime() + 6 * 60 * 60 * 1000;
          const computedStatus = effectiveEndMs < now.getTime() ? 'past' : 'upcoming';

          const known = existingBySourceId.get(item.sourceEventId);
          if (known && isUnchanged(known, item, venue, eventType, computedStatus)) {
            unchangedIds.push(known.id);
            return;
          }

          const existing = known
            ? [known]
            : await db.select().from(events).where(eq(events.dedupeKey, dedupeKey)).limit(1);

          const fuzzyMatch =
            existing.length === 0
              ? await findDuplicateEventInDb({
                  title: item.title,
                  artists: item.artists,
                  startTime: item.startTime,
                  endTime: item.endTime,
                  cityZh: venue.cityZh,
                  venueId: venue.venueId,
                  venueName: venue.venueName,
                  lng: venue.lng,
                  lat: venue.lat,
                  coordPrecision: venue.coordPrecision,
                  source: 'showstart_rss',
                  sourceEventId: item.sourceEventId,
                  dedupeKey,
                  posterUrl: item.posterUrl,
                  ticketUrl: item.ticketUrl,
                  priceMin: item.priceMin,
                  priceMax: item.priceMax,
                  addressSnapshot: venue.address,
                  description: item.rawDescription,
                })
              : null;

          const matchedRow = existing[0] ?? fuzzyMatch?.match ?? null;

          if (matchedRow) {
            const upgradeSource = SOURCE_PRIORITY[matchedRow.source] <= SOURCE_PRIORITY.showstart_rss;
            const mergedArtists = Array.from(new Set([...item.artists, ...matchedRow.artists]));
            await db
              .update(events)
              .set({
                title: upgradeSource ? item.title : matchedRow.title,
                artists: mergedArtists,
                eventType,
                status:
                  matchedRow.status === 'cancelled' || matchedRow.status === 'sold_out'
                    ? matchedRow.status
                    : computedStatus,
                startTime: item.startTime,
                endTime: item.endTime ?? matchedRow.endTime,
                cityZh: venue.cityZh,
                cityEn: venue.cityEn,
                venueId: venue.venueId,
                venueNameSnapshot: venue.venueName,
                addressSnapshot: venue.address ?? matchedRow.addressSnapshot,
                lng: venue.lng,
                lat: venue.lat,
                coordPrecision: venue.coordPrecision,
                priceMin: item.priceMin ?? matchedRow.priceMin,
                priceMax: item.priceMax ?? matchedRow.priceMax,
                posterUrl: item.posterUrl ?? matchedRow.posterUrl,
                description: item.rawDescription || matchedRow.description,
                source: upgradeSource ? 'showstart_rss' : matchedRow.source,
                sourcePlatform: upgradeSource ? 'showstart' : matchedRow.sourcePlatform,
                sourceEventId: upgradeSource ? item.sourceEventId : matchedRow.sourceEventId,
                ticketUrl: upgradeSource ? item.ticketUrl : matchedRow.ticketUrl,
                dedupeKey: upgradeSource ? dedupeKey : matchedRow.dedupeKey,
                lastSeenAt: now,
                updatedAt: now,
              })
              .where(eq(events.id, matchedRow.id));
            eventsUpdated += 1;
          } else {
            await db.insert(events).values({
              slug,
              title: item.title,
              artists: item.artists,
              eventType,
              status: computedStatus,
              startTime: item.startTime,
              endTime: item.endTime,
              cityZh: venue.cityZh,
              cityEn: venue.cityEn,
              venueId: venue.venueId,
              venueNameSnapshot: venue.venueName,
              addressSnapshot: venue.address,
              lng: venue.lng,
              lat: venue.lat,
              coordPrecision: venue.coordPrecision,
              priceMin: item.priceMin,
              priceMax: item.priceMax,
              posterUrl: item.posterUrl,
              description: item.rawDescription,
              source: 'showstart_rss',
              sourcePlatform: 'showstart',
              sourceEventId: item.sourceEventId,
              ticketUrl: item.ticketUrl,
              dedupeKey,
              isPublished: true,
              lastSeenAt: now,
            });
            eventsInserted += 1;
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`Event ${item.sourceEventId}: ${msg}`);
        }
      }),
    );
  }

  if (unchangedIds.length > 0) {
    try {
      await db.update(events).set({ lastSeenAt: now }).where(inArray(events.id, unchangedIds));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`Touch unchanged events: ${msg}`);
    }
  }

  let duplicatesRemoved = 0;
  try {
    const dedupeSummary = await runAutomatedDuplicateCheck();
    duplicatesRemoved = dedupeSummary.duplicatesRemoved;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Auto-dedupe: ${msg}`);
  }

  const finalStatus: 'success' | 'partial' | 'failed' =
    feedsToRun.length > 0 && feedsSucceeded === 0
      ? 'failed'
      : errors.length > 0
        ? 'partial'
        : 'success';

  await db
    .update(syncRuns)
    .set({
      status: finalStatus,
      feedsAttempted: feedsToRun.length,
      feedsSucceeded,
      eventsFound: uniqueEvents.length,
      eventsInserted,
      eventsUpdated,
      errorSummary: errors.length > 0 ? errors.slice(0, 10).join('\n') : null,
      finishedAt: new Date(),
    })
    .where(eq(syncRuns.id, runRow.id));

  const durationMs = Math.round(performance.now() - startedAtMs);
  metric('sync.showstart.duration_ms', durationMs, {
    trigger: options.triggerType,
    status: finalStatus,
  });
  metric('sync.showstart.events_upserted', eventsInserted + eventsUpdated, {
    trigger: options.triggerType,
  });

  return {
    skipped: false,
    runId: runRow.id,
    status: finalStatus,
    feedsAttempted: feedsToRun.length,
    feedsSucceeded,
    eventsFound: uniqueEvents.length,
    eventsInserted,
    eventsUpdated,
    duplicatesRemoved,
    errors,
  };
}

export async function archivePastEvents(options: { executionId?: string } = {}): Promise<{
  archivedCount: number;
  skipped: boolean;
}> {
  if (!isDatabaseConfigured()) {
    throw new Error('DATABASE_URL is not configured');
  }
  const db = getDb();

  if (options.executionId) {
    const existing = await db
      .select({ id: syncRuns.id })
      .from(syncRuns)
      .where(eq(syncRuns.executionId, options.executionId))
      .limit(1);
    if (existing.length > 0) {
      return { archivedCount: 0, skipped: true };
    }
  }

  const cutoffSixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
  const now = new Date();

  const updated = await db
    .update(events)
    .set({ status: 'past', updatedAt: now })
    .where(
      and(
        eq(events.status, 'upcoming'),
        or(
          lt(events.endTime, now),
          and(isNull(events.endTime), lt(events.startTime, cutoffSixHoursAgo)),
        ),
      ),
    )
    .returning({ id: events.id });

  metric('archive.past_events', updated.length, { outcome: 'success' });
  return { archivedCount: updated.length, skipped: false };
}
