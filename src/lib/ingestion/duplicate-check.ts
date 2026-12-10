import { metric } from '@vercel/functions';
import { and, eq, gte, inArray, lte, ne } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import { eventSubmissions, events, type EventRow } from '@/db/schema';
import {
  buildMergedEventFields,
  chooseCanonicalEvent,
  formatCstDateKey,
  scoreDuplicateMatch,
  type DuplicateComparableEvent,
} from './dedupe';

export interface DuplicatePairLog {
  canonicalId: string;
  removedId: string;
  canonicalTitle: string;
  removedTitle: string;
  confidence: number;
  reason: string;
}

export interface DuplicateCheckSummary {
  scanned: number;
  groupsFound: number;
  duplicatesRemoved: number;
  mergedPairs: DuplicatePairLog[];
}

function toComparable(row: EventRow): DuplicateComparableEvent {
  return {
    id: row.id,
    title: row.title,
    artists: row.artists,
    startTime: row.startTime,
    endTime: row.endTime,
    cityZh: row.cityZh,
    venueId: row.venueId,
    venueName: row.venueNameSnapshot,
    lng: row.lng,
    lat: row.lat,
    coordPrecision: row.coordPrecision,
    source: row.source,
    sourceEventId: row.sourceEventId,
    dedupeKey: row.dedupeKey,
    posterUrl: row.posterUrl,
    ticketUrl: row.ticketUrl,
    priceMin: row.priceMin,
    priceMax: row.priceMax,
    addressSnapshot: row.addressSnapshot,
    description: row.description,
    createdAt: row.createdAt,
  };
}

function cstDayBoundsUtc(date: Date): { start: Date; end: Date } {
  const dateKey = formatCstDateKey(date);
  return {
    start: new Date(`${dateKey}T00:00:00+08:00`),
    end: new Date(`${dateKey}T23:59:59.999+08:00`),
  };
}

export async function findDuplicateEventInDb(
  candidate: DuplicateComparableEvent,
): Promise<{ match: EventRow; confidence: number; reason: string } | null> {
  if (!isDatabaseConfigured()) return null;

  const db = getDb();
  const { start, end } = cstDayBoundsUtc(candidate.startTime);

  const sameCityDayRows = await db
    .select()
    .from(events)
    .where(
      and(
        eq(events.isPublished, true),
        ne(events.status, 'past'),
        eq(events.cityZh, candidate.cityZh),
        gte(events.startTime, start),
        lte(events.startTime, end),
      ),
    );

  let best: { match: EventRow; confidence: number; reason: string } | null = null;
  for (const row of sameCityDayRows) {
    if (candidate.id && row.id === candidate.id) continue;
    const score = scoreDuplicateMatch(candidate, toComparable(row));
    if (score.isDuplicate && (!best || score.confidence > best.confidence)) {
      best = { match: row, confidence: score.confidence, reason: score.reason };
    }
  }

  return best;
}

export async function runAutomatedDuplicateCheck(
  options: { dryRun?: boolean } = {},
): Promise<DuplicateCheckSummary> {
  if (!isDatabaseConfigured()) {
    throw new Error('DATABASE_URL is not configured');
  }

  const db = getDb();
  const activeRows = await db
    .select()
    .from(events)
    .where(and(eq(events.isPublished, true), ne(events.status, 'past')));

  // Partition by cityZh + CST day so pairwise comparison stays small and exact
  const buckets = new Map<string, EventRow[]>();
  for (const row of activeRows) {
    const key = `${row.cityZh}|${formatCstDateKey(row.startTime)}`;
    const list = buckets.get(key) ?? [];
    list.push(row);
    buckets.set(key, list);
  }

  let groupsFound = 0;
  let duplicatesRemoved = 0;
  const mergedPairs: DuplicatePairLog[] = [];
  const now = new Date();

  for (const bucketRows of buckets.values()) {
    if (bucketRows.length < 2) continue;

    const comparables = bucketRows.map(toComparable);
    const visited = new Array<boolean>(bucketRows.length).fill(false);

    for (let i = 0; i < bucketRows.length; i++) {
      if (visited[i]) continue;
      visited[i] = true;
      const clusterIndices = [i];
      const queue = [i];
      let highestConfidence = 0;
      let matchReason = 'exact_dedupe_key';

      while (queue.length > 0) {
        const curr = queue.shift()!;
        for (let j = 0; j < bucketRows.length; j++) {
          if (visited[j]) continue;
          const res = scoreDuplicateMatch(comparables[curr], comparables[j]);
          if (res.isDuplicate) {
            visited[j] = true;
            clusterIndices.push(j);
            queue.push(j);
            if (res.confidence > highestConfidence) {
              highestConfidence = res.confidence;
              matchReason = res.reason;
            }
          }
        }
      }

      if (clusterIndices.length <= 1) continue;

      groupsFound += 1;
      const clusterRows = clusterIndices.map((idx) => bucketRows[idx]);

      let canonicalRow = clusterRows[0];
      for (let k = 1; k < clusterRows.length; k++) {
        const picked = chooseCanonicalEvent(toComparable(canonicalRow), toComparable(clusterRows[k]));
        if (picked.canonical.id === clusterRows[k].id) {
          canonicalRow = clusterRows[k];
        }
      }

      const duplicateRows = clusterRows.filter((r) => r.id !== canonicalRow.id);
      let workingCanonical = toComparable(canonicalRow);
      let updatedLng = canonicalRow.lng;
      let updatedLat = canonicalRow.lat;
      let updatedPrecision = canonicalRow.coordPrecision;
      let updatedVenueId = canonicalRow.venueId;
      let updatedVenueName = canonicalRow.venueNameSnapshot;

      for (const dupRow of duplicateRows) {
        const dupComparable = toComparable(dupRow);
        const merged = buildMergedEventFields(workingCanonical, dupComparable);

        if (merged.upgradeCoords) {
          updatedLng = dupRow.lng;
          updatedLat = dupRow.lat;
          updatedPrecision = dupRow.coordPrecision;
          updatedVenueId = dupRow.venueId;
          updatedVenueName = dupRow.venueNameSnapshot;
        }

        workingCanonical = {
          ...workingCanonical,
          artists: merged.artists,
          posterUrl: merged.posterUrl,
          priceMin: merged.priceMin,
          priceMax: merged.priceMax,
          addressSnapshot: merged.addressSnapshot,
          description: merged.description,
          endTime: merged.endTime,
          ticketUrl: merged.ticketUrl,
          lng: updatedLng,
          lat: updatedLat,
          coordPrecision: updatedPrecision,
        };

        const pairScore = scoreDuplicateMatch(toComparable(canonicalRow), dupComparable);
        mergedPairs.push({
          canonicalId: canonicalRow.id,
          removedId: dupRow.id,
          canonicalTitle: canonicalRow.title,
          removedTitle: dupRow.title,
          confidence: pairScore.confidence || highestConfidence,
          reason: pairScore.isDuplicate ? pairScore.reason : matchReason,
        });
      }

      if (!options.dryRun) {
        const removedIds = duplicateRows.map((d) => d.id);
        await db
          .update(events)
          .set({
            artists: workingCanonical.artists,
            posterUrl: workingCanonical.posterUrl ?? null,
            priceMin: workingCanonical.priceMin ?? null,
            priceMax: workingCanonical.priceMax ?? null,
            addressSnapshot: workingCanonical.addressSnapshot ?? null,
            description: workingCanonical.description ?? null,
            endTime: workingCanonical.endTime ?? null,
            ticketUrl: workingCanonical.ticketUrl ?? null,
            lng: updatedLng,
            lat: updatedLat,
            coordPrecision: updatedPrecision,
            venueId: updatedVenueId,
            venueNameSnapshot: updatedVenueName,
            updatedAt: now,
          })
          .where(eq(events.id, canonicalRow.id));

        await db
          .update(eventSubmissions)
          .set({ publishedEventId: canonicalRow.id })
          .where(inArray(eventSubmissions.publishedEventId, removedIds));

        await db.delete(events).where(inArray(events.id, removedIds));
      }

      duplicatesRemoved += duplicateRows.length;
    }
  }

  try {
    metric('dedupe.automated.removed', duplicatesRemoved, {
      dry_run: String(Boolean(options.dryRun)),
    });
  } catch {
    // Ignore outside Vercel runtime (e.g. CLI script)
  }

  return {
    scanned: activeRows.length,
    groupsFound,
    duplicatesRemoved,
    mergedPairs,
  };
}
