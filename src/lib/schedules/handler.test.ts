import { describe, expect, it } from 'vitest';
import { CRON_SECRET_HEADER, isAuthorizedScheduleRequest } from './handler';

const req = (secret?: string) =>
  new Request('https://example.com/api/schedules/x', {
    method: 'POST',
    headers: secret === undefined ? {} : { [CRON_SECRET_HEADER]: secret },
  });

describe('isAuthorizedScheduleRequest', () => {
  it('accepts the matching secret', () => {
    expect(isAuthorizedScheduleRequest(req('s3cret'), 's3cret')).toBe(true);
  });
  it('rejects a wrong or missing secret', () => {
    expect(isAuthorizedScheduleRequest(req('nope'), 's3cret')).toBe(false);
    expect(isAuthorizedScheduleRequest(req(), 's3cret')).toBe(false);
  });
  it('rejects everything when no secret is configured', () => {
    expect(isAuthorizedScheduleRequest(req(''), undefined)).toBe(false);
    expect(isAuthorizedScheduleRequest(req('x'), '')).toBe(false);
  });
});
