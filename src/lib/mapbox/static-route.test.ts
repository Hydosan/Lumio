import { describe, expect, it } from 'vitest';
import { encodePolyline, staticTourMapUrl } from './static-route';

describe('encodePolyline', () => {
  it('matches the reference example', () => {
    // From Google's polyline documentation
    expect(encodePolyline([[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]])).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  });
});

describe('staticTourMapUrl', () => {
  it('needs a token and at least one stop', () => {
    expect(staticTourMapUrl([], 'pk.x')).toBeNull();
    expect(staticTourMapUrl([{ lng: 121.47, lat: 31.23 }], undefined)).toBeNull();
  });
  it('draws a numbered route with the first stop in red', () => {
    const url = staticTourMapUrl(
      [
        { lng: 121.47, lat: 31.23 },
        { lng: 113.26, lat: 23.13 },
      ],
      'pk.test',
    )!;
    expect(url).toContain('/styles/v1/mapbox/light-v11/static/path-3+161616-0.85(');
    expect(url).toContain('pin-s-1+e51919(');
    expect(url).toContain('pin-s-2+161616(');
    expect(url).toContain('/auto/1200x640@2x?access_token=pk.test&padding=60');
  });
  it('centres a single stop', () => {
    expect(staticTourMapUrl([{ lng: 121.47, lat: 31.23 }], 'pk.t')).toMatch(/,9\/1200x640@2x\?access_token=pk\.t$/);
  });
});
