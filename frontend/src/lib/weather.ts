/* Weather at ride time from Open-Meteo: free, no API key, works straight from the browser.
   Recent rides use the forecast API (it keeps the last ~3 months of hourly data), older ones the archive. */
import { outline, type Ride, type Weather } from './ride';

const HOURLY = 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation,is_day';
const day = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Weather at the middle of the ride, where the ride started. Null if there's no route or the lookup fails. */
export async function lookupWeather(r: Ride, signal?: AbortSignal): Promise<Weather | null> {
  const pts = outline(r); if (!pts.length) return null;
  const [lat, lng] = pts[0], mid = (r.start + r.end) / 2;
  if (mid > Date.now() + 3600_000) return null;
  const recent = Date.now() - mid < 80 * 86400_000;
  const base = recent ? 'https://api.open-meteo.com/v1/forecast' : 'https://archive-api.open-meteo.com/v1/archive';
  const q = new URLSearchParams({ latitude: lat.toFixed(3), longitude: lng.toFixed(3), hourly: HOURLY, start_date: day(mid - 3600_000), end_date: day(mid + 3600_000), timeformat: 'unixtime', wind_speed_unit: 'kmh' });
  const res = await fetch(`${base}?${q}`, { signal });
  if (!res.ok) return null;
  const j = await res.json();
  const h = j?.hourly; if (!h?.time?.length) return null;
  // nearest hour that actually has a reading
  let best = -1, gap = Infinity;
  h.time.forEach((t: number, i: number) => { const g = Math.abs(t * 1000 - mid); if (g < gap && h.temperature_2m?.[i] != null) { gap = g; best = i } });
  if (best < 0 || gap > 2 * 3600_000) return null;
  const n = (k: string) => { const v = h[k]?.[best]; return typeof v === 'number' && isFinite(v) ? v : null };
  const r1 = (v: number | null) => v == null ? null : Math.round(v * 10) / 10;
  const t = n('temperature_2m'); if (t == null) return null;
  return {
    t: r1(t)!, feels: r1(n('apparent_temperature')), code: Math.round(n('weather_code') ?? 0),
    wind: Math.round(n('wind_speed_10m') ?? 0), gust: n('wind_gusts_10m') == null ? null : Math.round(n('wind_gusts_10m')!),
    dir: Math.round(n('wind_direction_10m') ?? 0) % 360, rain: r1(n('precipitation')) ?? 0, day: n('is_day') !== 0,
  };
}

/** WMO weather codes in plain words, with the icon to draw. */
export type Sky = 'clear' | 'partly' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';
export function sky(code: number): { label: string; kind: Sky } {
  if (code === 0) return { label: 'Clear', kind: 'clear' };
  if (code === 1) return { label: 'Mostly clear', kind: 'partly' };
  if (code === 2) return { label: 'Partly cloudy', kind: 'partly' };
  if (code === 3) return { label: 'Overcast', kind: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Fog', kind: 'fog' };
  if (code >= 51 && code <= 57) return { label: code >= 56 ? 'Freezing drizzle' : 'Drizzle', kind: 'drizzle' };
  if (code >= 61 && code <= 67) return { label: code >= 66 ? 'Freezing rain' : code === 61 ? 'Light rain' : code === 65 ? 'Heavy rain' : 'Rain', kind: 'rain' };
  if (code >= 71 && code <= 77) return { label: code === 71 ? 'Light snow' : code === 75 ? 'Heavy snow' : 'Snow', kind: 'snow' };
  if (code >= 80 && code <= 82) return { label: code === 80 ? 'Showers' : 'Heavy showers', kind: 'rain' };
  if (code === 85 || code === 86) return { label: 'Snow showers', kind: 'snow' };
  if (code >= 95) return { label: code === 95 ? 'Thunderstorm' : 'Thunderstorm, hail', kind: 'storm' };
  return { label: 'Cloudy', kind: 'cloud' };
}

/** Where the wind came from, as a compass point. */
export function windFrom(deg: number) { return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8] }

/** Temperature in the rider's units: °F alongside miles, °C alongside km. */
export const temp = (c: number, units: 'km' | 'mi') => units === 'mi' ? `${Math.round(c * 9 / 5 + 32)}°F` : `${Math.round(c)}°C`;
