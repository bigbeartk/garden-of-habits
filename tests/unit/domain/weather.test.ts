import { describe, expect, it, vi } from 'vitest';
import { cacheFor, fetchWeatherKind, isStale, kindOf, searchPlaces, WEATHER_KINDS } from '../../../src/domain/weather';

const place = { name: 'Đà Nẵng', region: 'Đà Nẵng', country: 'Việt Nam', lat: 16.07, lon: 108.22 };
const at = new Date(2026, 9, 2, 10, 0).getTime();
const cache = { lat: 16.07, lon: 108.22, kind: 'rain' as const, at };
const HOUR = 3_600_000;
const TTL = 20 * 60_000;
const json = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

describe('kindOf: chỉ có mã thời tiết', () => {
  it.each([
    [0, 'clear'], [1, 'clear'], [2, 'cloudy'], [3, 'cloudy'], [45, 'fog'], [48, 'fog'], [71, 'cloudy'], [86, 'cloudy'],
    [51, 'drizzle'], [57, 'drizzle'], [61, 'rain'], [63, 'rain'], [80, 'rain'], [65, 'heavy'], [67, 'heavy'], [82, 'heavy'],
    [95, 'thunder'], [99, 'thunder'], [1234, 'cloudy'],
  ])('mã %i → %s', (code, kind) => expect(kindOf({ weather_code: code })).toBe(kind));
});

describe('kindOf: số đo chỉnh lại mã', () => {
  const sun = { is_day: 1, shortwave_radiation: 704, terrestrial_radiation: 1073 };
  it('Đà Nẵng 19/12/2026 12:30: mã mưa phùn nhưng mưa li ti, nắng mạnh → trời quang', () => {
    expect(kindOf({ weather_code: 53, interval: 900, precipitation: 0.13, cloud_cover: 84, wind_speed_10m: 8, wind_gusts_10m: 22.3, ...sun })).toBe('clear');
  });
  it('mưa li ti, không nắng: theo lượng mây', () => {
    expect(kindOf({ weather_code: 51, interval: 900, precipitation: 0.03, cloud_cover: 90 })).toBe('cloudy');
    expect(kindOf({ weather_code: 51, interval: 900, precipitation: 0.03, cloud_cover: 20 })).toBe('clear');
  });
  it.each([[0.1, 'drizzle'], [0.5, 'rain'], [2.5, 'heavy']])('%f mm trong 15 phút → %s', (precipitation, kind) => {
    expect(kindOf({ weather_code: 61, interval: 900, precipitation, cloud_cover: 100 })).toBe(kind);
  });
  it('nắng mạnh mà mưa đáng kể: vẫn là mưa', () => {
    expect(kindOf({ weather_code: 61, interval: 900, precipitation: 0.5, ...sun })).toBe('rain');
  });
  it('dông luôn là dông', () => expect(kindOf({ weather_code: 95, interval: 900, precipitation: 0, ...sun })).toBe('thunder'));
  it('nắng mạnh dù báo nhiều mây → quang; mặt trời sát chân trời thì không xét', () => {
    expect(kindOf({ weather_code: 3, ...sun })).toBe('clear');
    expect(kindOf({ weather_code: 3, is_day: 1, shortwave_radiation: 70, terrestrial_radiation: 100 })).toBe('cloudy');
  });
  it('gió mạnh hoặc giật mạnh → gió; đang mưa thì vẫn là mưa', () => {
    expect(kindOf({ weather_code: 1, wind_speed_10m: 30 })).toBe('windy');
    expect(kindOf({ weather_code: 3, wind_speed_10m: 10, wind_gusts_10m: 50 })).toBe('windy');
    expect(kindOf({ weather_code: 1, wind_speed_10m: 29, wind_gusts_10m: 49 })).toBe('clear');
    expect(kindOf({ weather_code: 63, wind_speed_10m: 40 })).toBe('rain');
  });
  it('số đo hỏng (null, chữ) thì coi như không có', () => {
    expect(kindOf({ weather_code: 61, precipitation: null, wind_speed_10m: 'x' } as never)).toBe('rain');
  });
  it('đủ 8 kiểu', () => expect(WEATHER_KINDS).toHaveLength(8));
});

describe('bộ nhớ đệm', () => {
  it('cùng toạ độ, cùng ngày: dùng được', () => expect(cacheFor(cache, place, new Date(at + 5 * HOUR))).toBe('rain'));
  it('khác toạ độ: không dùng', () => expect(cacheFor(cache, { ...place, lat: 21 }, new Date(at))).toBeNull());
  it('hôm trước: không dùng', () => expect(cacheFor(cache, place, new Date(at + 24 * HOUR))).toBeNull());
  it('vừa qua mốc 4:00 nhưng mới lấy: vẫn dùng', () => {
    const late = new Date(2026, 9, 3, 3, 55).getTime();
    expect(cacheFor({ ...cache, at: late }, place, new Date(2026, 9, 3, 4, 10))).toBe('rain');
  });
  it('cũ sau 20 phút, hoặc khác nơi, hoặc chưa có', () => {
    expect(isStale(cache, place, new Date(at + TTL - 1))).toBe(false);
    expect(isStale(cache, place, new Date(at + TTL))).toBe(true);
    expect(isStale(cache, { ...place, lon: 1 }, new Date(at))).toBe(true);
    expect(isStale(undefined, place, new Date(at))).toBe(true);
  });
});

describe('fetchWeatherKind', () => {
  it('gửi đúng toạ độ, đổi mã ra loại', async () => {
    const f = json({ current: { weather_code: 61 } });
    await expect(fetchWeatherKind(f, place)).resolves.toBe('rain');
    const url = new URL((f as unknown as { mock: { calls: [string][] } }).mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      latitude: '16.07', longitude: '108.22',
      current: 'weather_code,precipitation,cloud_cover,wind_speed_10m,wind_gusts_10m,is_day,shortwave_radiation,terrestrial_radiation',
    });
  });
  it.each([[{}, true], [{ current: {} }, true], [{ current: { weather_code: 1 } }, false]])('phản hồi hỏng thì ném lỗi %#', async (body, ok) => {
    await expect(fetchWeatherKind(json(body, ok), place)).rejects.toThrow();
  });
});

describe('searchPlaces', () => {
  it('đổi kết quả thành địa điểm, bỏ dòng thiếu toạ độ', async () => {
    const f = json({ results: [{ name: 'Đà Nẵng', admin1: 'Đà Nẵng', country: 'Việt Nam', latitude: 16.07, longitude: 108.22 }, { name: 'x' }] });
    await expect(searchPlaces(f, '  Đà Nẵng ', 'vi')).resolves.toEqual([place]);
    const url = new URL((f as unknown as { mock: { calls: [string][] } }).mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe('https://geocoding-api.open-meteo.com/v1/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({ name: 'Đà Nẵng', count: '8', language: 'vi', format: 'json' });
  });
  it('không có results → danh sách rỗng', async () => {
    await expect(searchPlaces(json({}), 'zzz', 'en')).resolves.toEqual([]);
  });
  it('HTTP lỗi → ném', async () => {
    await expect(searchPlaces(json({}, false), 'a', 'en')).rejects.toThrow();
  });
});
