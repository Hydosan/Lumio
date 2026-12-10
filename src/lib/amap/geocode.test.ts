import { describe, expect, it, vi } from 'vitest';
import type { VenueRow } from '@/db/schema';
import { normalizeVenueName, resolveVenueLocation } from './geocode';

describe('resolveVenueLocation', () => {
  it('normalizes venue names consistently', () => {
    expect(normalizeVenueName('MAO Livehouse (上海店)')).toBe('maolivehouse上海店');
  });

  it('returns exact cached venue immediately without calling Amap', async () => {
    const fetchSpy = vi.fn();
    const cachedVenue: VenueRow = {
      id: 'v-1',
      nameZh: '乐空间',
      nameEn: null,
      normalizedName: '乐空间',
      aliases: [],
      cityZh: '北京',
      cityEn: 'Beijing',
      provinceZh: '北京',
      address: '北新桥板桥南巷7号',
      lng: 116.414,
      lat: 39.941,
      coordPrecision: 'venue_exact',
      amapPoiId: 'B0001',
      venueType: 'livehouse',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await resolveVenueLocation(
      { venueName: '乐空间', cityZh: '北京' },
      {
        findCachedVenue: async () => cachedVenue,
        saveVenue: async () => cachedVenue,
        fetchImpl: fetchSpy as unknown as typeof fetch,
        amapWebServiceKey: 'test-key',
      },
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.coordPrecision).toBe('venue_exact');
    expect(result.lng).toBe(116.414);
  });

  it('resolves exact POI via Amap v3/place/text and caches it', async () => {
    const savedRecords: unknown[] = [];
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: '1',
        pois: [
          {
            id: 'B00156F9IZ',
            name: 'MAO Livehouse上海',
            address: '重庆南路308号白玉兰剧场3层',
            location: '121.472075,31.209942',
          },
        ],
      }),
    });

    const result = await resolveVenueLocation(
      { venueName: 'MAO Livehouse上海', cityZh: '上海市' },
      {
        findCachedVenue: async () => null,
        saveVenue: async (rec) => {
          savedRecords.push(rec);
          return {
            id: 'v-2',
            nameZh: rec.nameZh,
            nameEn: null,
            normalizedName: rec.normalizedName,
            aliases: [],
            cityZh: rec.cityZh,
            cityEn: rec.cityEn,
            provinceZh: rec.provinceZh,
            address: rec.address,
            lng: rec.lng,
            lat: rec.lat,
            coordPrecision: rec.coordPrecision,
            amapPoiId: rec.amapPoiId,
            venueType: rec.venueType,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
        },
        fetchImpl: fetchMock as unknown as typeof fetch,
        amapWebServiceKey: 'test-key',
      },
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(savedRecords).toHaveLength(1);
    expect(result).toMatchObject({
      cityZh: '上海',
      cityEn: 'Shanghai',
      lng: 121.472075,
      lat: 31.209942,
      coordPrecision: 'venue_exact',
      amapPoiId: 'B00156F9IZ',
    });
  });

  it('uses address geocode when explicit address is provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: '1',
        geocodes: [
          {
            location: '104.065,30.657',
            formatted_address: '四川省成都市成华区',
          },
        ],
      }),
    });

    const result = await resolveVenueLocation(
      { venueName: '正火艺术中心', cityZh: '成都', address: '东洪路666号' },
      {
        findCachedVenue: async () => null,
        saveVenue: async (rec) => ({
          id: 'v-3',
          nameZh: rec.nameZh,
          nameEn: null,
          normalizedName: rec.normalizedName,
          aliases: [],
          cityZh: rec.cityZh,
          cityEn: rec.cityEn,
          provinceZh: rec.provinceZh,
          address: rec.address,
          lng: rec.lng,
          lat: rec.lat,
          coordPrecision: rec.coordPrecision,
          amapPoiId: rec.amapPoiId,
          venueType: rec.venueType,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
        fetchImpl: fetchMock as unknown as typeof fetch,
        amapWebServiceKey: 'test-key',
      },
    );

    expect(result.coordPrecision).toBe('address_geocode');
    expect(result.lng).toBe(104.065);
  });

  it('degrades gracefully to city centroid fallback when Amap returns nothing', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: '1', pois: [], geocodes: [] }),
    });

    const result = await resolveVenueLocation(
      { venueName: '神秘地下空间', cityZh: '长沙' },
      {
        findCachedVenue: async () => null,
        saveVenue: async (rec) => ({
          id: 'v-4',
          nameZh: rec.nameZh,
          nameEn: null,
          normalizedName: rec.normalizedName,
          aliases: [],
          cityZh: rec.cityZh,
          cityEn: rec.cityEn,
          provinceZh: rec.provinceZh,
          address: rec.address,
          lng: rec.lng,
          lat: rec.lat,
          coordPrecision: rec.coordPrecision,
          amapPoiId: rec.amapPoiId,
          venueType: rec.venueType,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
        fetchImpl: fetchMock as unknown as typeof fetch,
        amapWebServiceKey: 'test-key',
      },
    );

    expect(result.coordPrecision).toBe('city_fallback');
    expect(result.cityZh).toBe('长沙');
    expect(result.lng).toBeCloseTo(112.938814, 3);
  });
});
