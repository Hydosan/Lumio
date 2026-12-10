import { metric } from '@vercel/functions';
import { and, eq, gt } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import { events, syncRuns, type SyncTriggerType } from '@/db/schema';
import { resolveVenueLocation } from '@/lib/amap/geocode';
import { resolveChinaCity } from '@/lib/cities';
import { buildDedupeKey, buildEventSlug, SOURCE_PRIORITY } from './dedupe';
import { findDuplicateEventInDb, runAutomatedDuplicateCheck } from './duplicate-check';
import { classifyEventType } from './rap-classifier';
import {
  fetchXiaohongshuNoteDetail,
  getXiaohongshuKeywords,
  isLikelyXiaohongshuShowNote,
  parseXiaohongshuNoteToEvent,
  searchXiaohongshuNotes,
  type ParsedXiaohongshuEvent,
  type XiaohongshuNoteRaw,
} from './xiaohongshu';

export interface XiaohongshuSyncSummary {
  skipped: boolean;
  skipReason?: string;
  runId?: string;
  status: 'success' | 'partial' | 'failed' | 'skipped';
  keywordsSearched: number;
  notesFound: number;
  noteDetailsFetched: number;
  eventsParsed: number;
  eventsInserted: number;
  eventsUpdated: number;
  duplicatesRemoved: number;
  chargedUsd: number;
  errors: string[];
}

export async function runXiaohongshuSync(options: {
  executionId?: string;
  triggerType: SyncTriggerType;
  maxKeywords?: number;
  maxNoteDetails?: number;
}): Promise<XiaohongshuSyncSummary> {
  if (!isDatabaseConfigured()) {
    throw new Error('DATABASE_URL is not configured');
  }

  const apiKey = process.env.EVERYINFRA_API_KEY?.trim();
  if (!apiKey) {
    return {
      skipped: true,
      skipReason: 'missing_everyinfra_api_key',
      status: 'skipped',
      keywordsSearched: 0,
      notesFound: 0,
      noteDetailsFetched: 0,
      eventsParsed: 0,
      eventsInserted: 0,
      eventsUpdated: 0,
      duplicatesRemoved: 0,
      chargedUsd: 0,
      errors: [],
    };
  }

  const startedAtMs = performance.now();
  const db = getDb();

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
        keywordsSearched: 0,
        notesFound: 0,
        noteDetailsFetched: 0,
        eventsParsed: 0,
        eventsInserted: 0,
        eventsUpdated: 0,
        duplicatesRemoved: 0,
        chargedUsd: 0,
        errors: [],
      };
    }
  }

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
      keywordsSearched: 0,
      notesFound: 0,
      noteDetailsFetched: 0,
      eventsParsed: 0,
      eventsInserted: 0,
      eventsUpdated: 0,
      duplicatesRemoved: 0,
      chargedUsd: 0,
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

  const allKeywords = getXiaohongshuKeywords();
  const keywords =
    typeof options.maxKeywords === 'number' && options.maxKeywords > 0
      ? allKeywords.slice(0, options.maxKeywords)
      : allKeywords;
  const maxDetails = options.maxNoteDetails ?? 18;

  let keywordsSucceeded = 0;
  let chargedUsd = 0;
  const errors: string[] = [];
  const candidateMap = new Map<string, XiaohongshuNoteRaw>();

  for (const keyword of keywords) {
    try {
      const res = await searchXiaohongshuNotes(keyword, { apiKey, sort: 'newest' });
      chargedUsd += res.chargedUsd;
      keywordsSucceeded += 1;
      for (const note of res.rows) {
        if (note.id && !candidateMap.has(note.id)) {
          candidateMap.set(note.id, note);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`Search "${keyword}": ${msg}`);
    }
  }

  const existingXhsRows = await db
    .select({ sourceEventId: events.sourceEventId })
    .from(events)
    .where(eq(events.source, 'xiaohongshu'));
  const existingXhsIds = new Set(
    existingXhsRows.map((r) => r.sourceEventId).filter((v): v is string => Boolean(v)),
  );

  const likelyNotes = Array.from(candidateMap.values())
    .filter((note) => isLikelyXiaohongshuShowNote(note))
    .filter((note) => !existingXhsIds.has(note.id))
    .slice(0, maxDetails);

  let noteDetailsFetched = 0;
  const parsedEvents: ParsedXiaohongshuEvent[] = [];

  for (const stub of likelyNotes) {
    try {
      const detail = await fetchXiaohongshuNoteDetail(stub.url, { apiKey });
      chargedUsd += detail.chargedUsd;
      noteDetailsFetched += 1;

      const fullNote = detail.note ?? stub;
      const parsed = parseXiaohongshuNoteToEvent(fullNote);
      if (parsed) {
        parsedEvents.push(parsed);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`Note ${stub.id}: ${msg}`);
    }
  }

  let eventsInserted = 0;
  let eventsUpdated = 0;
  const now = new Date();

  for (const item of parsedEvents) {
    try {
      const eventType = classifyEventType(item.title, item.venueName);
      const canonicalCity = resolveChinaCity(item.cityZh)?.cityZh ?? item.cityZh;
      const venue = await resolveVenueLocation({
        venueName: item.venueName,
        cityZh: canonicalCity,
        venueTypeHint:
          eventType === 'festival' ? 'outdoor' : eventType === 'concert' ? 'arena' : 'livehouse',
      });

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
        sourcePrefix: 'xhs',
      });

      const dup = await findDuplicateEventInDb({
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
        source: 'xiaohongshu',
        sourceEventId: item.sourceEventId,
        dedupeKey,
        posterUrl: item.posterUrl,
        ticketUrl: item.ticketUrl,
        priceMin: item.priceMin,
        priceMax: item.priceMax,
        description: item.rawDescription,
      });

      const computedStatus =
        (item.endTime ? item.endTime.getTime() : item.startTime.getTime() + 6 * 3600 * 1000) <
        now.getTime()
          ? 'past'
          : 'upcoming';

      if (dup) {
        const matched = dup.match;
        const higherAuthority =
          SOURCE_PRIORITY[matched.source] > SOURCE_PRIORITY.xiaohongshu;
        const mergedArtists = Array.from(new Set([...matched.artists, ...item.artists]));

        if (higherAuthority) {
          const upgradeCoords =
            matched.coordPrecision === 'city_fallback' &&
            venue.coordPrecision !== 'city_fallback';

          await db
            .update(events)
            .set({
              artists: mergedArtists,
              posterUrl: matched.posterUrl ?? item.posterUrl,
              priceMin: matched.priceMin ?? item.priceMin,
              priceMax: matched.priceMax ?? item.priceMax,
              endTime: matched.endTime ?? item.endTime,
              lng: upgradeCoords ? venue.lng : matched.lng,
              lat: upgradeCoords ? venue.lat : matched.lat,
              coordPrecision: upgradeCoords ? venue.coordPrecision : matched.coordPrecision,
              venueId: upgradeCoords ? venue.venueId : matched.venueId,
              venueNameSnapshot: upgradeCoords ? venue.venueName : matched.venueNameSnapshot,
              addressSnapshot: matched.addressSnapshot ?? venue.address,
              lastSeenAt: now,
              updatedAt: now,
            })
            .where(eq(events.id, matched.id));
        } else {
          await db
            .update(events)
            .set({
              title: item.title,
              artists: mergedArtists,
              eventType,
              status:
                matched.status === 'cancelled' || matched.status === 'sold_out'
                  ? matched.status
                  : computedStatus,
              startTime: item.startTime,
              endTime: item.endTime ?? matched.endTime,
              cityZh: venue.cityZh,
              cityEn: venue.cityEn,
              venueId: venue.venueId,
              venueNameSnapshot: venue.venueName,
              addressSnapshot: venue.address ?? matched.addressSnapshot,
              lng: venue.lng,
              lat: venue.lat,
              coordPrecision: venue.coordPrecision,
              priceMin: item.priceMin ?? matched.priceMin,
              priceMax: item.priceMax ?? matched.priceMax,
              posterUrl: item.posterUrl ?? matched.posterUrl,
              description: item.rawDescription || matched.description,
              ticketUrl: item.ticketUrl || matched.ticketUrl,
              lastSeenAt: now,
              updatedAt: now,
            })
            .where(eq(events.id, matched.id));
        }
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
          source: 'xiaohongshu',
          sourcePlatform: 'xiaohongshu',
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
      errors.push(`Upsert ${item.sourceEventId}: ${msg}`);
    }
  }

  let duplicatesRemoved = 0;
  try {
    const dedupe = await runAutomatedDuplicateCheck();
    duplicatesRemoved = dedupe.duplicatesRemoved;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Auto-dedupe: ${msg}`);
  }

  const finalStatus: 'success' | 'partial' | 'failed' =
    keywords.length > 0 && keywordsSucceeded === 0
      ? 'failed'
      : errors.length > 0
        ? 'partial'
        : 'success';

  await db
    .update(syncRuns)
    .set({
      status: finalStatus,
      feedsAttempted: keywords.length,
      feedsSucceeded: keywordsSucceeded,
      eventsFound: parsedEvents.length,
      eventsInserted,
      eventsUpdated,
      errorSummary: errors.length > 0 ? errors.slice(0, 10).join('\n') : null,
      finishedAt: new Date(),
    })
    .where(eq(syncRuns.id, runRow.id));

  try {
    const durationMs = Math.round(performance.now() - startedAtMs);
    metric('sync.xiaohongshu.duration_ms', durationMs, {
      trigger: options.triggerType,
      status: finalStatus,
    });
    metric('sync.xiaohongshu.events_upserted', eventsInserted + eventsUpdated, {
      trigger: options.triggerType,
    });
  } catch {
    // Ignore outside Vercel runtime
  }

  return {
    skipped: false,
    runId: runRow.id,
    status: finalStatus,
    keywordsSearched: keywords.length,
    notesFound: candidateMap.size,
    noteDetailsFetched,
    eventsParsed: parsedEvents.length,
    eventsInserted,
    eventsUpdated,
    duplicatesRemoved,
    chargedUsd: Number(chargedUsd.toFixed(6)),
    errors,
  };
}
