import { afterEach, describe, expect, it, vi } from 'vitest';
import * as dbModule from '@/db';
import { runXiaohongshuSync } from './sync-xiaohongshu';
import {
  callEveryInfraXiaohongshu,
  fetchXiaohongshuNoteDetail,
  isLikelyXiaohongshuShowNote,
  parseChineseEventDateTime,
  parseXiaohongshuNoteToEvent,
  searchXiaohongshuNotes,
  type XiaohongshuNoteRaw,
} from './xiaohongshu';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('EveryInfra Xiaohongshu API client', () => {
  it('sends Bearer auth, xiaohongshu platform payload, and preserves xsec_token URLs verbatim', async () => {
    const noteUrl =
      'https://www.xiaohongshu.com/explore/69ab11223344?xsec_token=AB99_test_token%3D&xsec_source=pc_search';

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              id: '69ab11223344',
              url: noteUrl,
              title: '法老 2026 成都专场',
              text: '12月20日 20:00 成都正火艺术中心',
            },
          ],
          next_page_token: 'page_2_tok',
          billing: { charged_usd: 0.005556 },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          results: {
            id: '69ab11223344',
            url: noteUrl,
            title: '法老 2026 成都专场',
            text: 'full body',
          },
          billing: { charged_usd: 0.005556 },
        }),
      });

    const searchRes = await searchXiaohongshuNotes('说唱专场 livehouse', {
      apiKey: 'test-everyinfra-key',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(searchRes.rows).toHaveLength(1);
    expect(searchRes.nextPageToken).toBe('page_2_tok');
    expect(searchRes.chargedUsd).toBeCloseTo(0.005556);

    const [endpoint, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(endpoint).toBe('https://api.everyinfra.com/api/v1/social');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer test-everyinfra-key',
    );
    expect(JSON.parse(String(init.body))).toEqual({
      platform: 'xiaohongshu',
      action: 'search',
      params: { keyword: '说唱专场 livehouse', sort: 'newest' },
    });

    const detailRes = await fetchXiaohongshuNoteDetail(noteUrl, {
      apiKey: 'test-everyinfra-key',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const [, detailInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(String(detailInit.body)).params.url).toBe(noteUrl);
    expect(detailRes.note?.id).toBe('69ab11223344');
  });

  it('throws clear error on API HTTP failure', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({
        error: { code: 'UNAUTHORIZED', message: 'Invalid API key' },
      }),
    });

    await expect(
      callEveryInfraXiaohongshu(
        'search',
        { keyword: '说唱' },
        { apiKey: 'bad-key', fetchImpl: fetchMock as unknown as typeof fetch },
      ),
    ).rejects.toThrow(/UNAUTHORIZED: Invalid API key/);
  });
});

describe('Xiaohongshu rap show pre-filter & parser', () => {
  const refNow = new Date('2026-12-10T04:00:00.000Z'); // 2026-12-10 12:00 CST

  it('rejects ticket resales, shoppable goods notes, and OOTD/recaps while accepting tour posts', () => {
    const resaleNote: XiaohongshuNoteRaw = {
      id: 'n1',
      url: 'https://www.xiaohongshu.com/explore/n1',
      title: '原价出两张成都说唱livehouse门票',
      text: '有事去不了了 转票',
    };
    const goodsNote: XiaohongshuNoteRaw = {
      id: 'n2',
      url: 'https://www.xiaohongshu.com/explore/n2',
      title: '说唱演出现场辣妹穿搭OOTD',
      text: 'Livehouse拍照穿搭分享',
      is_goods_note: true,
    };
    const realShowNote: XiaohongshuNoteRaw = {
      id: 'n3',
      url: 'https://www.xiaohongshu.com/explore/n3?xsec_token=tok',
      title: '官宣｜早安 2026「Kill The Stage」上海站开票！',
      text: '时间：2026年12月25日 20:00\n场地：上海 瓦肆 VAS SHANGHAI\n票价：预售 ¥188 / 全价 ¥268',
    };

    expect(isLikelyXiaohongshuShowNote(resaleNote)).toBe(false);
    expect(isLikelyXiaohongshuShowNote(goodsNote)).toBe(false);
    expect(isLikelyXiaohongshuShowNote(realShowNote)).toBe(true);
  });

  it('parses Chinese full date, month/day, year rollover, and HH:MM ranges into CST Date objects', () => {
    const full = parseChineseEventDateTime('演出时间：2026年12月25日 19:30-22:00', refNow);
    expect(full?.startTime.toISOString()).toBe('2026-12-25T11:30:00.000Z');
    expect(full?.endTime?.toISOString()).toBe('2026-12-25T14:00:00.000Z');

    // Month/day without year rolls into next year when >60 days before reference date
    const nextYear = parseChineseEventDateTime('1月18日 上海MAO现场见！', refNow);
    expect(nextYear?.startTime.toISOString()).toBe('2027-01-18T12:00:00.000Z');

    // Never confuses decimals with dates when no date pattern matches
    expect(parseChineseEventDateTime('昨天现场太炸了！大家记得关注', refNow)).toBeNull();
  });

  it('extracts structured event data with posterless fallback null', () => {
    const note: XiaohongshuNoteRaw = {
      id: 'xhs9988',
      url: 'https://www.xiaohongshu.com/explore/xhs9988?xsec_token=xyz',
      title: '地下说唱派对【圣诞特别专场】杭州站',
      text: '时间：2026.12.24 20:30\n场地：杭州酒球会Livehouse\n嘉宾：Step.Jad / 左元杰\n门票：早鸟¥98 / 全价¥158',
      posted_at: '2026-12-09T10:00:00+00:00',
      images: [],
      image_url: null,
    };

    const parsed = parseXiaohongshuNoteToEvent(note, { now: refNow });
    expect(parsed).not.toBeNull();
    expect(parsed).toMatchObject({
      sourceEventId: 'xhs9988',
      cityZh: '杭州',
      cityEn: 'Hangzhou',
      venueName: '杭州酒球会Livehouse',
      artists: ['Step.Jad', '左元杰'],
      priceMin: 98,
      priceMax: 158,
      posterUrl: null,
      ticketUrl: 'https://www.xiaohongshu.com/explore/xhs9988?xsec_token=xyz',
    });
    expect(parsed?.startTime.toISOString()).toBe('2026-12-24T12:30:00.000Z');
  });

  it('skips sync gracefully without errors when EVERYINFRA_API_KEY is unset', async () => {
    vi.stubEnv('EVERYINFRA_API_KEY', '');
    vi.spyOn(dbModule, 'isDatabaseConfigured').mockReturnValue(true);

    const summary = await runXiaohongshuSync({ triggerType: 'manual' });
    expect(summary).toMatchObject({
      skipped: true,
      skipReason: 'missing_everyinfra_api_key',
      status: 'skipped',
      eventsInserted: 0,
    });
  });
});
