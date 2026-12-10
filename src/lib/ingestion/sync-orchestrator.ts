import { metric } from '@vercel/functions';
import { and, eq, gt, isNull, lt, or } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import {
  events,
  feedSources,
  syncRuns,
  type FeedSourceRow,
  type SyncTriggerType,
} from '@/db/schema';
import { resolveChinaCity } from '@/lib/cities';
import { normalizeVenueName, resolveVenueLocation, type ResolvedVenueLocation } from '@/lib/amap/geocode';
import { buildDedupeKey, buildEventSlug, SOURCE_PRIORITY } from './dedupe';
import { findDuplicateEventInDb, runAutomatedDuplicateCheck } from './duplicate-check';
import { classifyEventType, isRapEvent } from './rap-classifier';
import {
  fetchShowstartFeed,
  parseShowstartRssXml,
  type ParsedShowstartEvent,
} from './rsshub-showstart';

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

  // 2. Overlap guard: skip if a sync started within the last 10 minutes is still running
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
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

  // 3. Fetch & parse feeds in small polite batches
  const BATCH_SIZE = 3;
  for (let i = 0; i < feedsToRun.length; i += BATCH_SIZE) {
    const batch = feedsToRun.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (feed) => {
        try {
          const { xml } = await fetchShowstartFeed(feed.routePath);
          const parsedItems = parseShowstartRssXml(xml, { cityHintZh: feed.cityHintZh });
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
      }),
    );

    if (i + BATCH_SIZE < feedsToRun.length) {
      await sleep(250);
    }
  }

  // 4. Geocode unique venues once (bounded concurrency) & upsert events
  let eventsInserted = 0;
  let eventsUpdated = 0;
  const now = new Date();
  const uniqueEvents = Array.from(dedupedBySourceId.values());

  const venueCache = new Map<string, ResolvedVenueLocation>();
  const uniqueVenueInputs = new Map<
    string,
    { venueName: string; cityZh: string; venueTypeHint: 'livehouse' | 'arena' | 'outdoor' }
  >();

  for (const item of uniqueEvents) {
    const canonicalCity = resolveChinaCity(item.cityZh)?.cityZh ?? item.cityZh.trim();
    const venueKey = `${canonicalCity}|${normalizeVenueName(item.venueName)}`;
    if (!uniqueVenueInputs.has(venueKey)) {
      const eventType = classifyEventType(item.title, item.venueName);
      const venueTypeHint =
        eventType === 'festival' ? 'outdoor' : eventType === 'concert' ? 'arena' : 'livehouse';
      uniqueVenueInputs.set(venueKey, {
        venueName: item.venueName,
        cityZh: canonicalCity,
        venueTypeHint,
      });
    }
  }

  const venueEntries = Array.from(uniqueVenueInputs.entries());
  const WORKER_BATCH = 4;
  for (let i = 0; i < venueEntries.length; i += WORKER_BATCH) {
    const batch = venueEntries.slice(i, i + WORKER_BATCH);
    await Promise.all(
      batch.map(async ([venueKey, input]) => {
        try {
          const resolved = await resolveVenueLocation(input);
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
            (await resolveVenueLocation({
              venueName: item.venueName,
              cityZh: canonicalCity,
              venueTypeHint:
                eventType === 'festival' ? 'outdoor' : eventType === 'concert' ? 'arena' : 'livehouse',
            }));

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

          const existing = await db
            .select()
            .from(events)
            .where(
              or(
                and(eq(events.source, 'showstart_rss'), eq(events.sourceEventId, item.sourceEventId)),
                eq(events.dedupeKey, dedupeKey),
              ),
            )
            .limit(1);

          const effectiveEndMs = item.endTime
            ? item.endTime.getTime()
            : item.startTime.getTime() + 6 * 60 * 60 * 1000;
          const computedStatus = effectiveEndMs < now.getTime() ? 'past' : 'upcoming';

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
