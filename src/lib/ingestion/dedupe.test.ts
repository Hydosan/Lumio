import { describe, expect, it, vi } from 'vitest';
import {
  buildMergedEventFields,
  chooseCanonicalEvent,
  computeBigramsDice,
  normalizeEventTitle,
  scoreDuplicateMatch,
  type DuplicateComparableEvent,
} from './dedupe';

describe('cross-platform duplicate detection engine', () => {
  const showstartShow: DuplicateComparableEvent = {
    id: 'ev-showstart-1',
    title: '【秀动呈献】法老 2026「生于未来」全国巡演 成都站',
    artists: ['法老', '秃子2Z'],
    startTime: new Date('2026-12-20T12:00:00.000Z'), // 2026-12-20 20:00 CST
    cityZh: '成都',
    venueId: 'venue-zhenghuo',
    venueName: '正火艺术中心6号馆',
    lng: 104.1462,
    lat: 30.6789,
    coordPrecision: 'venue_exact',
    source: 'showstart_rss',
    sourceEventId: '412345',
    dedupeKey: '成都|2026-12-20|正火艺术中心6号馆|秀动呈献法老2026生于未来全国巡演成都站',
    posterUrl: 'https://s2.showstart.com/img/pharaoh.jpg',
    ticketUrl: 'https://www.showstart.com/event/412345',
    priceMin: 280,
    priceMax: 480,
  };

  it('matches ShowStart and Xiaohongshu shows with different promo titles at the same venue & CST day', () => {
    const xhsPost: DuplicateComparableEvent = {
      id: 'ev-xhs-1',
      title: '法老成都巡演官宣！正火艺术中心6号馆见🔥',
      artists: ['法老'],
      startTime: new Date('2026-12-20T11:30:00.000Z'),
      cityZh: '成都',
      venueId: 'venue-zhenghuo',
      venueName: '正火艺术中心',
      coordPrecision: 'venue_exact',
      source: 'xiaohongshu',
      sourceEventId: '69ab1234',
      ticketUrl: 'https://www.xiaohongshu.com/explore/69ab1234?xsec_token=abc',
      priceMin: 280,
    };

    const score = scoreDuplicateMatch(showstartShow, xhsPost);
    expect(score.isDuplicate).toBe(true);
    expect(score.confidence).toBeGreaterThanOrEqual(0.9);
    expect(score.reason).toBe('same_venue_and_content');
  });

  it('matches same city + CST day + multi-artist lineup even with city_fallback venue', () => {
    const xhsLineupPost: DuplicateComparableEvent = {
      title: '12/20 成都地下演出 法老 & 秃子2Z 联合专场',
      artists: ['法老', '秃子2Z'],
      startTime: new Date('2026-12-20T12:00:00.000Z'),
      cityZh: '成都',
      venueName: '成都 Livehouse',
      coordPrecision: 'city_fallback',
      source: 'xiaohongshu',
    };

    const score = scoreDuplicateMatch(showstartShow, xhsLineupPost);
    expect(score.isDuplicate).toBe(true);
    expect(score.reason).toBe('same_city_day_multi_artist');
  });

  it('does NOT merge genuinely different rap shows in the same city on the same night', () => {
    const otherShow: DuplicateComparableEvent = {
      title: '马思唯 2026 个人专场 成都站',
      artists: ['马思唯'],
      startTime: new Date('2026-12-20T12:00:00.000Z'),
      cityZh: '成都',
      venueId: 'venue-mao',
      venueName: 'MAO Livehouse成都',
      lng: 104.065,
      lat: 30.655,
      coordPrecision: 'venue_exact',
      source: 'xiaohongshu',
      sourceEventId: '69xy9999',
    };

    const score = scoreDuplicateMatch(showstartShow, otherShow);
    expect(score.isDuplicate).toBe(false);
  });

  it('does NOT merge same artist performing in different cities on the same date window or different days', () => {
    const shanghaiShow: DuplicateComparableEvent = {
      ...showstartShow,
      id: 'ev-showstart-2',
      title: '【秀动呈献】法老 2026「生于未来」全国巡演 上海站',
      sourceEventId: '412346',
      dedupeKey: '上海|2026-12-20|瓦肆vasshanghai|秀动呈献法老2026生于未来全国巡演上海站',
      cityZh: '上海',
      venueId: 'venue-vas',
      venueName: '瓦肆 VAS SHANGHAI',
    };

    expect(scoreDuplicateMatch(showstartShow, shanghaiShow).isDuplicate).toBe(false);
  });

  it('chooses higher-authority canonical source and merges missing metadata cleanly', () => {
    const xhsEnriched: DuplicateComparableEvent = {
      id: 'ev-xhs-2',
      title: '法老成都巡演',
      artists: ['法老', '小精灵'],
      startTime: showstartShow.startTime,
      cityZh: '成都',
      venueName: '正火艺术中心6号馆',
      lng: 104.1462,
      lat: 30.6789,
      coordPrecision: 'venue_exact',
      source: 'xiaohongshu',
      posterUrl: 'https://sns-webpic-qc.xhscdn.com/poster-hi.jpg',
      ticketUrl: 'https://www.xiaohongshu.com/explore/69ab1234',
      priceMin: 280,
      priceMax: 580,
      addressSnapshot: '成都市龙泉驿区东洪路666号',
    };

    const ssSparse: DuplicateComparableEvent = {
      ...showstartShow,
      artists: ['法老'],
      posterUrl: null,
      priceMax: null,
      addressSnapshot: null,
      coordPrecision: 'city_fallback',
    };

    const { canonical, secondary } = chooseCanonicalEvent(xhsEnriched, ssSparse);
    expect(canonical.source).toBe('showstart_rss');
    expect(secondary.source).toBe('xiaohongshu');

    const merged = buildMergedEventFields(canonical, secondary);
    expect(merged.ticketUrl).toBe('https://www.showstart.com/event/412345');
    expect(merged.posterUrl).toBe('https://sns-webpic-qc.xhscdn.com/poster-hi.jpg');
    expect(merged.priceMax).toBe(580);
    expect(merged.artists).toEqual(['法老', '小精灵']);
    expect(merged.upgradeCoords).toBe(true);
  });

  it('normalizes promo brackets and computes CJK bigram similarity accurately', () => {
    expect(normalizeEventTitle('【秀动呈献】2026 说唱专场 · 上海站🔥')).toBe('说唱专场上海站');
    expect(computeBigramsDice('中文说唱派对上海', '中文说唱派对上海站')).toBeGreaterThan(0.8);
    expect(vi.isFakeTimers()).toBe(false);
  });
});
