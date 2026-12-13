import { describe, expect, it } from 'vitest';
import { artistLatin, cleanShowTitle, englishShowTitle, orderedArtists, showTitle, usefulDescription } from './display';

const ev = (title: string, artists: string[], cityZh = '成都', eventType: 'livehouse' | 'concert' | 'festival' = 'livehouse') => ({
  title,
  titleEn: null,
  artists,
  cityZh,
  eventType,
});

describe('cleanShowTitle', () => {
  it('drops the city stop, guest list and theme aside', () => {
    expect(cleanShowTitle('街头fortune说唱派对杭州站(丘比特主题巡演) · 嘉宾亚当魔星&Akemen&Alyway', '杭州')).toBe('街头fortune说唱派对');
    expect(cleanShowTitle('AThree「1,2,3」巡演·济南站（嘉宾：马赫mood、SHarK米尔艾力）', '济南')).toBe('AThree「1,2,3」巡演');
    expect(cleanShowTitle('李大奔BENZO 2026「RUNWAY TO SHOW·即刻登场」个人巡回演唱会-北京站', '北京')).toBe(
      '李大奔BENZO 2026「RUNWAY TO SHOW·即刻登场」个人巡回演唱会',
    );
  });

  it('drops leading and embedded dates and promo brackets', () => {
    expect(cleanShowTitle('12.20 | “关于我”陈老师LILC 生日限定专场', '广州')).toBe('“关于我”陈老师LILC 生日限定专场');
    expect(cleanShowTitle('【圣诞专场】RoughGang野火中文说唱派对·南昌站', '南昌')).toBe('RoughGang野火中文说唱派对');
    expect(cleanShowTitle('【环岛UGA】嘉宾:delphia!&5IVE5IVE', '长春')).toBe('环岛UGA');
  });

  it('keeps the first half of a bilingual title and falls back to the original', () => {
    expect(cleanShowTitle('陳嫺靜 Hsien Ching 下次再見 See you Next time —— 東地球巡迴 East Earth Tour 上海站', '上海')).toBe(
      '陳嫺靜 Hsien Ching 下次再見 See you Next time',
    );
    expect(cleanShowTitle('成都站', '成都')).toBe('成都站');
  });
});

describe('englishShowTitle', () => {
  it('uses a stored English title first', () => {
    expect(englishShowTitle({ ...ev('任意', []), titleEn: 'Stored Title' })).toBe('Stored Title');
  });
  it('translates common words and keeps English titles', () => {
    expect(englishShowTitle(ev('WhyNot双脚离地中文说唱派对南昌站 嘉宾 1CEKary', ['双脚离地WhyNot'], '南昌'))).toBe(
      'WhyNot Chinese Rap Party',
    );
    expect(englishShowTitle(ev('YangYang 4444 2026 Live Tour-北京站', ['YangYang'], '北京'))).toBe('YangYang 4444 2026 Live Tour');
  });
  it('falls back to the headliners named in the title', () => {
    expect(englishShowTitle(ev('加木「随机播放」2026巡演-广州站', ['加木'], '广州'))).toBe('加木 2026 Tour');
    expect(englishShowTitle(ev('小艾斯《我不能回家》巡演', ['阿某', 'Juniorxx小艾斯']))).toMatch(/^Juniorxx & .* Tour$/);
  });
  it('never leaves doubled or dangling ampersands', () => {
    const t = showTitle(ev('NOMAD｜中文说唱派对·厦门｜DiorGoFlex&迪诺哥&YoungCashJason', ['陈苛铭DiorGoFlex'], '厦门'), 'en');
    expect(t).not.toMatch(/&\s*&|&$/);
  });
});

describe('helpers', () => {
  it('artistLatin keeps short Latin parts whole', () => {
    expect(artistLatin('陈苛铭DiorGoFlex')).toBe('DiorGoFlex');
    expect(artistLatin('绵阳Star')).toBe('绵阳Star');
    expect(artistLatin('亚当魔星')).toBe('亚当魔星');
  });
  it('orderedArtists puts headliners first and de-duplicates', () => {
    expect(orderedArtists({ title: '陈一豪「也不高尚」巡演', artists: ['Clear', '陈一豪', 'Kuzu Mellow', 'Kuzu Mellow'] })).toEqual([
      '陈一豪',
      'Clear',
      'Kuzu Mellow',
    ]);
  });
  it('usefulDescription hides the imported summary line', () => {
    expect(usefulDescription('演出时间：2026.12.13 20:00 | 地址：成都 - X | 票价：¥58起')).toBeNull();
    expect(usefulDescription('现场有签售')).toBe('现场有签售');
    expect(usefulDescription('  ')).toBeNull();
  });
});
