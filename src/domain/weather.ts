import { dayKey } from './dayKey';

/** Thời tiết chỉ để trang trí bầu trời (spec 2026-12-17-weather-sky). */
export type WeatherKind = 'clear' | 'cloudy' | 'rain';
export interface WeatherPlace { name: string; region: string; country: string; lat: number; lon: number }
/** bộ nhớ đệm lần lấy gần nhất */
export interface WeatherNow { lat: number; lon: number; kind: WeatherKind; at: number }

export const WEATHER_TTL = 60 * 60 * 1000;
export const WEATHER_TIMEOUT = 10_000;

/** Mã WMO: mưa (kể cả dông), trời quang, còn lại (mây, sương, tuyết, mã lạ) là nhiều mây. */
export function kindOfCode(code: number): WeatherKind {
  if (code === 0 || code === 1) return 'clear';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95 && code <= 99)) return 'rain';
  return 'cloudy';
}

const samePlace = (c: WeatherNow, p: WeatherPlace) => c.lat === p.lat && c.lon === p.lon;

/** Bản đệm còn hiện được: đúng nơi, và của hôm nay (mốc 4:00) hoặc mới lấy. */
export function cacheFor(cache: WeatherNow | undefined, place: WeatherPlace, now: Date): WeatherKind | null {
  if (!cache || !samePlace(cache, place)) return null;
  const fresh = now.getTime() - cache.at < WEATHER_TTL;
  return fresh || dayKey(new Date(cache.at)) === dayKey(now) ? cache.kind : null;
}

export function isStale(cache: WeatherNow | undefined, place: WeatherPlace, now: Date): boolean {
  return !cache || !samePlace(cache, place) || now.getTime() - cache.at >= WEATHER_TTL;
}

async function getJson(fetchFn: typeof fetch, base: string, params: Record<string, string>): Promise<unknown> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), WEATHER_TIMEOUT);
  try {
    const res = await fetchFn(`${base}?${new URLSearchParams(params)}`, { signal: abort.signal });
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchWeatherKind(fetchFn: typeof fetch, place: WeatherPlace): Promise<WeatherKind> {
  const body = (await getJson(fetchFn, 'https://api.open-meteo.com/v1/forecast', {
    latitude: String(place.lat), longitude: String(place.lon), current: 'weather_code',
  })) as { current?: { weather_code?: unknown } };
  const code = body.current?.weather_code;
  if (typeof code !== 'number') throw new Error('Open-Meteo: no weather_code');
  return kindOfCode(code);
}

interface GeoResult { name?: string; admin1?: string; country?: string; latitude?: number; longitude?: number }

export async function searchPlaces(fetchFn: typeof fetch, query: string, lang: string): Promise<WeatherPlace[]> {
  const body = (await getJson(fetchFn, 'https://geocoding-api.open-meteo.com/v1/search', {
    name: query.trim(), count: '8', language: lang, format: 'json',
  })) as { results?: GeoResult[] };
  return (body.results ?? []).flatMap((r) =>
    r.name && typeof r.latitude === 'number' && typeof r.longitude === 'number'
      ? [{ name: r.name, region: r.admin1 ?? '', country: r.country ?? '', lat: r.latitude, lon: r.longitude }]
      : []);
}
