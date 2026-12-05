import { describe, expect, it, vi, afterEach } from 'vitest';
import { parseMaxspeed } from '../speedlimit';
import { lookupWeather, sky, windFrom } from '../weather';
import { simRide } from '../ride';

describe('parseMaxspeed', () => {
  it('reads plain numbers, mph and zone codes', () => {
    expect(parseMaxspeed('50')).toBe(50);
    expect(parseMaxspeed('30 mph')).toBeCloseTo(48.28, 1);
    expect(parseMaxspeed('DE:urban')).toBe(50);
    expect(parseMaxspeed('GB:nsl_single')).toBeCloseTo(96.6, 1);
    expect(parseMaxspeed('50;30')).toBe(50);
  });
  it('skips values with no number', () => {
    for (const v of ['none', 'signals', 'walk;none', 'DE:motorway', '', undefined]) expect(parseMaxspeed(v as any)).toBeNull();
  });
});

describe('weather', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('names WMO codes and wind directions', () => {
    expect(sky(0).label).toBe('Clear'); expect(sky(61).label).toBe('Light rain'); expect(sky(95).kind).toBe('storm');
    expect(windFrom(0)).toBe('N'); expect(windFrom(225)).toBe('SW'); expect(windFrom(350)).toBe('N');
  });
  it('picks the hour nearest the middle of the ride', async () => {
    const t0 = Date.now() - 86400_000, r = simRide(7, t0), mid = (r.start + r.end) / 2;
    const h0 = Math.floor(mid / 3600_000) * 3600;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      expect(url).toContain('api.open-meteo.com/v1/forecast');
      return new Response(JSON.stringify({ hourly: { time: [h0 - 3600, h0, h0 + 3600], temperature_2m: [5, 9.04, 11], apparent_temperature: [3, 7, 9], weather_code: [3, 61, 0], wind_speed_10m: [5, 14.4, 6], wind_gusts_10m: [9, 30, 9], wind_direction_10m: [10, 315, 20], precipitation: [0, 0.4, 0], is_day: [1, 1, 1] } }));
    }));
    const w = await lookupWeather(r);
    const nearest = Math.abs(h0 * 1000 - mid) <= Math.abs((h0 + 3600) * 1000 - mid) ? 'h0' : 'h1';
    if (nearest === 'h0') expect(w).toMatchObject({ t: 9, code: 61, wind: 14, dir: 315, rain: 0.4, gust: 30, day: true });
    else expect(w?.t).toBe(11);
  });
});
