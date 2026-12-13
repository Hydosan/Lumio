import type {
  CoordPrecision,
  EventSource,
  EventStatus,
  EventType,
  SourcePlatform,
} from '@/db/schema';

export interface EventListItem {
  id: string;
  slug: string;
  title: string;
  titleEn: string | null;
  artists: string[];
  eventType: EventType;
  status: EventStatus;
  startTime: string;
  endTime: string | null;
  cityZh: string;
  cityEn: string;
  venueId: string;
  venueName: string;
  address: string | null;
  lng: number;
  lat: number;
  coordPrecision: CoordPrecision;
  priceMin: number | null;
  priceMax: number | null;
  posterUrl: string | null;
  description: string | null;
  source: EventSource;
  sourcePlatform: SourcePlatform;
  ticketUrl: string | null;
  lastSeenAt: string;
  /** The top or featured artist on the bill, when the show gets the HOT tag. */
  hotArtist?: string | null;
}

export interface CityCountItem {
  cityZh: string;
  cityEn: string;
  count: number;
}

export interface EventsApiResponse {
  events: EventListItem[];
  meta: {
    total: number;
    lastSyncedAt: string | null;
    lastSyncStatus: string | null;
    cityCounts: CityCountItem[];
    dbConfigured: boolean;
  };
  error?: string;
}

export interface EventDetailResponse {
  event: EventListItem;
  relatedAtVenue: EventListItem[];
}

export interface VenueSearchItem {
  id: string;
  nameZh: string;
  cityZh: string;
  cityEn: string;
  address: string | null;
  lng: number;
  lat: number;
  coordPrecision: CoordPrecision;
}
