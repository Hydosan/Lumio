import { describe, expect, it, vi } from 'vitest';
import { bd09ToGcj02 } from '@/lib/geo/coord-transform';
import { BudgetExhaustedError, RequestBudget } from './request-budget';
import {
  activityToParsedEvent,
  parseShowstartEventSite,
  routePathToListParams,
  ShowstartClient,
} from './showstart-api';

describe('routePathToListParams', () => {
  it('maps city and style routes', () => {
    expect(routePathToListParams('/showstart/event/0/6')).toEqual({ cityCode: '0', showStyle: '6' });
    expect(routePathToListParams('/showstart/event/21')).toEqual({ cityCode: '21', showStyle: undefined });
  });

  it('decodes keyword search routes', () => {
    expect(routePathToListParams('/showstart/search/event/%E8%AF%B4%E5%94%B1')).toEqual({
      cityCode: '0',
      keyword: '说唱',
    });
  });

  it('rejects anything else', () => {
    expect(routePathToListParams('/douban/event/1')).toBeNull();
  });
});

describe('parseShowstartEventSite', () => {
  const html =
    '<script>window.__NUXT__=(function(a,b){return {data:[{detail:{title:"x",' +
    'site:{userType:3,id:21095046,name:"CAVE ART VENUE",avatar:"https:\\u002F\\u002Fs2.showstart.com\\u002Fa.png",' +
    'longitude:121.428738,latitude:31.204661,cityName:"上海",address:"上海市长宁区IM Shanghai长宁国际LG-37",contact:b},' +
    'styles:"HipHop"}}]}}(0,null));</script>';

  it('reads the venue block and converts BD-09 to GCJ-02', () => {
    const site = parseShowstartEventSite(html);
    expect(site).not.toBeNull();
    expect(site?.siteId).toBe('21095046');
    expect(site?.name).toBe('CAVE ART VENUE');
    expect(site?.address).toBe('上海市长宁区IM Shanghai长宁国际LG-37');
    // AMap places this venue at 121.421875,31.198525 (GCJ-02).
    expect(site?.lng).toBeCloseTo(121.4219, 2);
    expect(site?.lat).toBeCloseTo(31.1985, 2);
  });

  it('returns null without coordinates', () => {
    expect(parseShowstartEventSite('<html>site:{id:1,name:"x",address:b}</html>')).toBeNull();
    expect(parseShowstartEventSite('<html></html>')).toBeNull();
  });
});

describe('bd09ToGcj02', () => {
  it('removes the Baidu offset', () => {
    const { lng, lat } = bd09ToGcj02(121.394799, 31.196339);
    expect(Math.abs(lng - 121.389461)).toBeLessThan(0.002);
    expect(Math.abs(lat - 31.191237)).toBeLessThan(0.002);
  });
});

describe('activityToParsedEvent', () => {
  it('maps a list item', () => {
    const parsed = activityToParsedEvent({
      id: 315189,
      title: '甜鱼NOSWEET【LAST RAIN】2.0 &amp; 广州站',
      poster: 'https://s2.showstart.com/img/p.png',
      performers: '甜鱼NoSweet/嘉宾A',
      price: '¥66起',
      showTime: '2026/12/12 19:30',
      siteName: '疆进酒·OMNI SPACE 广州 2号馆',
      cityName: '广州',
    });
    expect(parsed).toMatchObject({
      sourceEventId: '315189',
      title: '甜鱼NOSWEET【LAST RAIN】2.0 & 广州站',
      artists: ['甜鱼NoSweet', '嘉宾A'],
      cityZh: '广州',
      venueName: '疆进酒·OMNI SPACE 广州 2号馆',
      priceMin: 66,
      priceMax: null,
      ticketUrl: 'https://www.showstart.com/event/315189',
    });
    expect(parsed?.startTime.toISOString()).toBe('2026-12-12T11:30:00.000Z');
  });

  it('skips items without a usable time or city', () => {
    expect(activityToParsedEvent({ id: 1, title: 'x', showTime: '待定', cityName: '广州' })).toBeNull();
    expect(activityToParsedEvent({ id: 1, title: 'x', showTime: '2026/12/12 19:30', cityName: '火星' })).toBeNull();
  });
});

describe('ShowstartClient', () => {
  it('gets a token once, signs requests and pages through results', async () => {
    const calls: Array<{ url: string; headers: Record<string, string>; body?: string }> = [];
    const fetchImpl = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), headers: init?.headers as Record<string, string>, body: init?.body as string });
      if (String(url).endsWith('/waf/gettoken')) {
        return Response.json({ state: '1', result: { accessToken: { access_token: 'tok' }, idToken: { id_token: 'idt' } } });
      }
      const page = JSON.parse(String(init?.body)).pageNo;
      return Response.json({
        state: '1',
        result: { totalPage: 2, result: [{ id: Number(page), title: `t${page}` }] },
      });
    });
    const client = new ShowstartClient(fetchImpl as unknown as typeof fetch);
    const items = await client.listAll({ cityCode: '0', showStyle: '6' }, 5);

    expect(items.map((i) => i.id)).toEqual([1, 2]);
    expect(calls).toHaveLength(3);
    expect(calls[1].headers.cusat).toBe('tok');
    expect(calls[1].headers.cookie).toContain('accessToken=tok');
    expect(calls[1].headers.crpsign).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.parse(calls[1].body!)).toMatchObject({ cityCode: '0', showStyle: '6', pageSize: '100' });
  });

  it('surfaces API errors', async () => {
    const fetchImpl = vi.fn(async () => Response.json({ state: '0', msg: 'denied' }));
    const client = new ShowstartClient(fetchImpl as unknown as typeof fetch);
    await expect(client.listPage({ cityCode: '0' }, 1)).rejects.toThrow(/denied/);
  });
});

describe('RequestBudget', () => {
  it('stops at the limit', async () => {
    const budget = new RequestBudget(2);
    const fetchImpl = budget.wrap((async () => new Response('ok')) as unknown as typeof fetch);
    await fetchImpl('https://a');
    await fetchImpl('https://b');
    await expect(fetchImpl('https://c')).rejects.toBeInstanceOf(BudgetExhaustedError);
    expect(budget.remaining).toBe(0);
  });
});
