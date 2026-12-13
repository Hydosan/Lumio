import { describe, expect, it } from 'vitest';
import { hotArtistFor, rankHotArtists, TOP_LIMIT } from './hot';

const show = (title: string, artists: string[], cityZh: string, priceMax = 200) => ({
  title,
  artists,
  cityZh,
  priceMin: null,
  priceMax,
});

describe('rankHotArtists', () => {
  it('ranks artists headlining a tour in three or more cities', () => {
    const shows = ['上海', '广州', '成都'].map((c) => show(`加木「随机播放」2026巡演-${c}站`, ['加木', '暖场A'], c));
    const hot = rankHotArtists(shows);
    expect(hot.names).toEqual([{ name: '加木', reason: 'top', cities: 3 }]);
    expect(hotArtistFor({ artists: ['加木'] }, hot)).toBe('加木');
    expect(hotArtistFor({ artists: ['暖场A'] }, hot)).toBeNull();
  });

  it('ignores guests, party brands and tours in fewer cities', () => {
    const cities = ['上海', '广州', '成都', '北京'];
    const shows = [
      ...cities.map((c) => show(`WhyNot双脚离地说唱派对巡演${c}站 嘉宾 绵阳Star`, ['双脚离地WhyNot', '绵阳Star'], c)),
      ...['上海', '广州'].map((c) => show(`小明巡演${c}站`, ['小明'], c)),
    ];
    expect(rankHotArtists(shows).names).toEqual([]);
  });

  it('keeps only the biggest tours', () => {
    const shows = Array.from({ length: TOP_LIMIT + 3 }, (_, i) =>
      ['甲', '乙', '丙'].map((c) => show(`Artist${i} Tour ${c}站`, [`Artist${i}`], c, 100 + i)),
    ).flat();
    expect(rankHotArtists(shows).names).toHaveLength(TOP_LIMIT);
  });

  it('matches featured names by their Latin or Chinese part', () => {
    const hot = rankHotArtists([], ['GAI', '派克特']);
    expect(hotArtistFor({ artists: ['Capper', 'GAI周延'] }, hot)).toBe('GAI周延');
    expect(hotArtistFor({ artists: ['PACT派克特'] }, hot)).toBe('PACT派克特');
    expect(hotArtistFor({ artists: ['GAIA'] }, hot)).toBeNull();
  });
});
