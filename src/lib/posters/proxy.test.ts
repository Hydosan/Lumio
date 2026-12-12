import { describe, expect, it } from 'vitest';
import {
  buildOptimizedShowstartUrl,
  DEFAULT_POSTER_URL,
  getDisplayPosterUrl,
  isAllowedPosterUrl,
  isXiaohongshuPosterHost,
  normalizePosterWidth,
} from './proxy';

describe('poster proxy allowlist, Xiaohongshu CDN & Qiniu WebP optimization', () => {
  it('allows https showstart.com and builds width-scoped proxy URLs', () => {
    const url = 'https://s2.showstart.com/img/2026/1111/15/30/poster.jpg';
    expect(isAllowedPosterUrl(url)).toBe(true);
    expect(getDisplayPosterUrl(url)).toBe(`/api/poster-proxy?url=${encodeURIComponent(url)}&w=360`);
    expect(getDisplayPosterUrl(url, 120)).toBe(`/api/poster-proxy?url=${encodeURIComponent(url)}&w=120`);
    expect(buildOptimizedShowstartUrl(url, 120)).toBe(`${url}?imageView2/2/w/120/q/75/format/webp`);
    expect(buildOptimizedShowstartUrl(url, 360)).toBe(`${url}?imageView2/2/w/360/q/80/format/webp`);
  });

  it('allows Xiaohongshu CDN URLs via proxy without appending Qiniu params', () => {
    const xhsUrl = 'https://sns-webpic-qc.xhscdn.com/20261210/poster123!nd_dft_wlteh_webp_3';
    expect(isXiaohongshuPosterHost('sns-webpic-qc.xhscdn.com')).toBe(true);
    expect(isAllowedPosterUrl(xhsUrl)).toBe(true);
    expect(buildOptimizedShowstartUrl(xhsUrl, 360)).toBe(xhsUrl);
    expect(getDisplayPosterUrl(xhsUrl, 360)).toBe(
      `/api/poster-proxy?url=${encodeURIComponent(xhsUrl)}&w=360`,
    );
  });

  it('exports the local Nano Banana Chinese default poster path', () => {
    expect(DEFAULT_POSTER_URL).toBe('/default-poster-cn.webp');
  });

  it('clamps width buckets cleanly', () => {
    expect(normalizePosterWidth('80')).toBe(120);
    expect(normalizePosterWidth('180')).toBe(180);
    expect(normalizePosterWidth('240')).toBe(180);
    expect(normalizePosterWidth('241')).toBe(360);
    expect(normalizePosterWidth('360')).toBe(360);
    expect(normalizePosterWidth('720')).toBe(720);
    expect(normalizePosterWidth('1200')).toBe(1080);
    expect(normalizePosterWidth(null)).toBe(360);
  });

  it('rejects non-https, private hosts, and lookalike domains', () => {
    expect(isAllowedPosterUrl('http://s2.showstart.com/a.jpg')).toBe(false);
    expect(isAllowedPosterUrl('https://127.0.0.1/a.jpg')).toBe(false);
    expect(isAllowedPosterUrl('https://showstart.com.attacker.tld/a.jpg')).toBe(false);
    expect(isAllowedPosterUrl('https://xhscdn.com.attacker.tld/a.jpg')).toBe(false);
    expect(isAllowedPosterUrl('javascript:alert(1)')).toBe(false);
  });

  it('passes non-showstart/non-xhs https community posters through directly', () => {
    const communityUrl = 'https://cdn.example.com/flyer.jpg';
    expect(getDisplayPosterUrl(communityUrl)).toBe(communityUrl);
    expect(getDisplayPosterUrl(null)).toBeNull();
  });
});
