import { dayKey } from './dayKey';

/** Thời tiết chỉ để trang trí bầu trời (spec 2026-12-17-weather-sky). */
export const WEATHER_KINDS = ['clear', 'cloudy', 'windy', 'fog', 'drizzle', 'rain', 'heavy', 'thunder'] as const;
export type WeatherKind = (typeof WEATHER_KINDS)[number];
/** 'auto' = theo thời tiết thật của thành phố đã chọn; còn lại = người dùng tự chọn, không gọi mạng */
export type WeatherChoice = 'auto' | WeatherKind;
export interface WeatherPlace { name: string; region: string; country: string; lat: number; lon: number }
/** bộ nhớ đệm lần lấy gần nhất */
export interface WeatherNow { lat: number; lon: number; kind: WeatherKind; at: number }

export const WEATHER_TTL = 20 * 60 * 1000;
export const WEATHER_TIMEOUT = 10_000;

/** Các số đo "hiện tại" của Open-Meteo mà app dùng (tên trường theo API). */
const FIELDS = [
  'weather_code', 'precipitation', 'cloud_cover', 'wind_speed_10m', 'wind_gusts_10m', 'is_day', 'shortwave_radiation', 'terrestrial_radiation',
] as const;
export type WeatherReading = { weather_code: number; interval?: number } & Partial<Record<(typeof FIELDS)[number], number>>;

const DRIZZLE_RATE = 0.3; // mm/giờ: dưới mức này gần như không ai thấy ướt
const RAIN_RATE = 1;
const HEAVY_RATE = 8;
const WINDY_SPEED = 30; // km/giờ: cây nhỏ đung đưa
const WINDY_GUSTS = 50;
const SUNNY_SHARE = 0.6; // phần nắng tới được mặt đất so với ngoài khí quyển
const SUN_HIGH = 200; // W/m² ngoài khí quyển: thấp hơn là mặt trời sát chân trời, tỉ lệ trên không đáng tin

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/**
 * Kiểu trời từ số đo hiện tại. Mã WMO là của mô hình dự báo và hay báo "mưa phùn" khi trời đang nắng,
 * nên lượng mưa thật và bức xạ mặt trời được ưu tiên; thiếu số đo nào thì theo mã.
 */
export function kindOf(r: WeatherReading): WeatherKind {
  const code = r.weather_code;
  if (code >= 95 && code <= 99) return 'thunder';

  const precipitation = num(r.precipitation);
  const rate = precipitation === undefined ? undefined : (precipitation * 3600) / (num(r.interval) ?? 900);
  const sky = num(r.terrestrial_radiation) ?? 0;
  const sunny = r.is_day === 1 && sky >= SUN_HIGH && (num(r.shortwave_radiation) ?? 0) / sky >= SUNNY_SHARE;
  const drizzleCode = code >= 51 && code <= 57;
  const heavyCode = code === 65 || code === 67 || code === 82;
  const wetCode = drizzleCode || (code >= 61 && code <= 67) || (code >= 80 && code <= 82);

  if (wetCode && rate === undefined) return drizzleCode ? 'drizzle' : heavyCode ? 'heavy' : 'rain';
  if (wetCode && rate !== undefined) {
    if (rate >= HEAVY_RATE || (heavyCode && rate >= RAIN_RATE)) return 'heavy';
    if (rate >= RAIN_RATE) return 'rain';
    if (rate >= DRIZZLE_RATE && !sunny) return 'drizzle';
  }
  if (code === 45 || code === 48) return 'fog';
  if ((num(r.wind_speed_10m) ?? 0) >= WINDY_SPEED || (num(r.wind_gusts_10m) ?? 0) >= WINDY_GUSTS) return 'windy';
  if (sunny || code === 0 || code === 1) return 'clear';
  // mã mưa nhưng mưa không đáng kể: nhìn lượng mây
  if (wetCode && (num(r.cloud_cover) ?? 100) < 50) return 'clear';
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
    latitude: String(place.lat), longitude: String(place.lon), current: FIELDS.join(','),
  })) as { current?: Partial<WeatherReading> };
  if (num(body.current?.weather_code) === undefined) throw new Error('Open-Meteo: no weather_code');
  return kindOf(body.current as WeatherReading);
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
