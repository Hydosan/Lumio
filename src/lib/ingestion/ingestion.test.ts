import { describe, expect, it, vi } from 'vitest';
import { buildDedupeKey, buildEventSlug } from './dedupe';
import { classifyEventType, isRapEvent } from './rap-classifier';
import {
  fetchShowstartFeed,
  parseShowstartPrice,
  parseShowstartRssXml,
  parseShowstartTimeRange,
} from './rsshub-showstart';

const SAMPLE_SHOWSTART_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:atom="http://www.w3.org/2005/Atom" version="2.0">
  <channel>
    <title>秀动网 - 搜演出 - 说唱</title>
    <item>
      <title>NB中文说唱派对【冬季城市专场】北京站</title>
      <description>&lt;img src="https://s2.showstart.com/img/2026/1111/15/30/poster1.jpg" referrerpolicy="no-referrer"&gt;&lt;p&gt;演出时间：2026/12/11 19:30&lt;/p&gt;&lt;p&gt;地址：北京 - 乐空间&lt;/p&gt;&lt;p&gt;艺人：NOBREATH说唱派对/MC A&lt;/p&gt;&lt;p&gt;票价：¥44起&lt;/p&gt;</description>
      <link>https://www.showstart.com/event/313511</link>
      <guid isPermaLink="false">https://www.showstart.com/event/313511</guid>
    </item>
    <item>
      <title>法老 2026 个人体育馆演唱会 · 成都站</title>
      <description>&lt;img src="https://s2.showstart.com/img/2026/1111/15/30/poster2.jpg"&gt;&lt;p&gt;演出时间：2026/12/20 19:00 - 22:00&lt;/p&gt;&lt;p&gt;地址：成都 - 凤凰山体育公园综合体育馆&lt;/p&gt;&lt;p&gt;艺人：法老&lt;/p&gt;&lt;p&gt;票价：¥380 - ¥980&lt;/p&gt;</description>
      <link>https://www.showstart.com/event/400001</link>
      <guid isPermaLink="false">https://www.showstart.com/event/400001</guid>
    </item>
    <item>
      <title>某单口喜剧脱口秀专场</title>
      <description>&lt;p&gt;演出时间：2026/12/15 20:00&lt;/p&gt;&lt;p&gt;地址：上海 - 笑果空间&lt;/p&gt;&lt;p&gt;艺人：张三&lt;/p&gt;&lt;p&gt;票价：¥120起&lt;/p&gt;</description>
      <link>https://www.showstart.com/event/400002</link>
      <guid isPermaLink="false">https://www.showstart.com/event/400002</guid>
    </item>
  </channel>
</rss>`;

describe('parseShowstartRssXml', () => {
  it('extracts CST timestamps, artists, city, venue, price range, and poster URL', () => {
    const items = parseShowstartRssXml(SAMPLE_SHOWSTART_XML);
    expect(items).toHaveLength(3);

    expect(items[0]).toMatchObject({
      sourceEventId: '313511',
      title: 'NB中文说唱派对【冬季城市专场】北京站',
      cityZh: '北京',
      cityEn: 'Beijing',
      venueName: '乐空间',
      artists: ['NOBREATH说唱派对', 'MC A'],
      priceMin: 44,
      priceMax: null,
      posterUrl: 'https://s2.showstart.com/img/2026/1111/15/30/poster1.jpg',
      ticketUrl: 'https://www.showstart.com/event/313511',
    });
    expect(items[0].startTime.toISOString()).toBe('2026-12-11T11:30:00.000Z');

    expect(items[1]).toMatchObject({
      sourceEventId: '400001',
      cityZh: '成都',
      venueName: '凤凰山体育公园综合体育馆',
      priceMin: 380,
      priceMax: 980,
    });
    expect(items[1].endTime?.toISOString()).toBe('2026-12-20T14:00:00.000Z');
  });
});

describe('parseShowstartTimeRange & parseShowstartPrice', () => {
  it('handles multi-day ranges and free shows', () => {
    const range = parseShowstartTimeRange('2026/12/25 - 2026/12/26');
    expect(range?.startTime.toISOString()).toBe('2026-12-25T11:30:00.000Z');
    expect(range?.endTime?.toISOString()).toBe('2026-12-26T14:30:00.000Z');

    expect(parseShowstartPrice('免费')).toEqual({ priceMin: 0, priceMax: 0 });
    expect(parseShowstartPrice('¥128 - ¥288')).toEqual({ priceMin: 128, priceMax: 288 });
  });
});

describe('rap-classifier', () => {
  it('accepts rap/artist shows and rejects comedy/non-music noise', () => {
    const items = parseShowstartRssXml(SAMPLE_SHOWSTART_XML);
    expect(isRapEvent(items[0], { trustedHipHop: false })).toBe(true);
    expect(isRapEvent(items[1], { trustedHipHop: false })).toBe(true);
    expect(isRapEvent(items[2], { trustedHipHop: true })).toBe(false);

    expect(classifyEventType(items[0].title, items[0].venueName)).toBe('livehouse');
    expect(classifyEventType(items[1].title, items[1].venueName)).toBe('concert');
    expect(classifyEventType('2026 AYO! 音乐节 成都站', '非遗博览园')).toBe('festival');
  });
});

describe('dedupe & slug', () => {
  it('builds deterministic dedupe keys and ASCII-safe slugs', () => {
    const key = buildDedupeKey({
      cityZh: '北京',
      startTime: new Date('2026-12-11T11:30:00.000Z'),
      venueName: '乐空间',
      title: 'NB中文说唱派对',
    });
    expect(key).toBe('北京|2026-12-11|乐空间|nb中文说唱派对');
    expect(
      buildEventSlug({
        title: 'NB中文说唱派对',
        cityEn: 'Beijing',
        sourceEventId: '313511',
        dedupeKey: key,
      }),
    ).toBe('beijing-nb-ss-313511');
  });
});

describe('fetchShowstartFeed mirror failover', () => {
  it('fails over from 403 mirror to healthy mirror', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 403, text: async () => 'Forbidden' })
      .mockResolvedValueOnce({ ok: true, status: 200, text: async () => SAMPLE_SHOWSTART_XML });

    const res = await fetchShowstartFeed('/showstart/event/0/6', {
      baseUrls: ['https://rsshub.app', 'https://rsshub.rssforever.com'],
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(res.mirrorUsed).toBe('https://rsshub.rssforever.com');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
