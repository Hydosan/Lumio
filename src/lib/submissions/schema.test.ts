import { describe, expect, it } from 'vitest';
import { parseSubmissionPayload } from './schema';

describe('parseSubmissionPayload', () => {
  const validPayload = {
    title: '法老 2026 成都站',
    artistsRaw: '法老 / 秃子2Z',
    eventType: 'livehouse',
    startTimeLocal: '2026-12-20T20:00',
    cityZh: '成都市',
    venueName: 'CH8冇独空间',
    address: '东郊记忆',
    priceMin: 180,
    priceMax: 320,
    sourcePlatform: 'damai',
    ticketUrl: 'https://detail.damai.cn/item.htm?id=12345',
    posterUrl: '',
    notes: 'VIP提前入场',
    website: '',
  };

  it('validates and parses CST datetime, city, and artists list', () => {
    const res = parseSubmissionPayload(validPayload);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.cityZh).toBe('成都');
    expect(res.data.artists).toEqual(['法老', '秃子2Z']);
    expect(res.data.startTime.toISOString()).toBe('2026-12-20T12:00:00.000Z');
  });

  it('rejects honeypot spam and non-http ticket URLs', () => {
    const botRes = parseSubmissionPayload({ ...validPayload, website: 'https://spam.example' });
    expect(botRes).toEqual({ ok: false, error: 'BOT_DETECTED' });

    const urlRes = parseSubmissionPayload({ ...validPayload, ticketUrl: 'javascript:alert(1)' });
    expect(urlRes).toEqual({ ok: false, error: 'INVALID_TICKET_URL' });
  });
});
