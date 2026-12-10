import { describe, expect, it } from 'vitest';
import { getCityDisplayName, resolveChinaCity } from './cities';

describe('resolveChinaCity', () => {
  it('resolves Chinese city names with or without 市 suffix', () => {
    expect(resolveChinaCity('成都市')).toMatchObject({
      cityZh: '成都',
      cityEn: 'Chengdu',
    });
    expect(resolveChinaCity('北京')).toMatchObject({
      cityZh: '北京',
      cityEn: 'Beijing',
    });
  });

  it('resolves English names, punctuation variants, and abbreviations', () => {
    expect(resolveChinaCity("Xi'an")).toMatchObject({ cityZh: '西安' });
    expect(resolveChinaCity('xian')).toMatchObject({ cityZh: '西安' });
    expect(resolveChinaCity('SHANGHAI')).toMatchObject({ cityZh: '上海' });
    expect(resolveChinaCity('cd')).toMatchObject({ cityZh: '成都' });
  });

  it('returns null for blank or unknown inputs', () => {
    expect(resolveChinaCity('')).toBeNull();
    expect(resolveChinaCity(null)).toBeNull();
    expect(resolveChinaCity('Atlantis')).toBeNull();
  });

  it('formats display name by locale', () => {
    expect(getCityDisplayName('杭州', 'en')).toBe('Hangzhou');
    expect(getCityDisplayName('杭州', 'zh')).toBe('杭州');
  });
});
