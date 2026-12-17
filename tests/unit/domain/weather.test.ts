import { describe, expect, it, vi } from 'vitest';
import { cacheFor, fetchWeatherKind, isStale, kindOfCode, searchPlaces } from '../../../src/domain/weather';

const place = { name: 'Đà Nẵng', region: 'Đà Nẵng', country: 'Việt Nam', lat: 16.07, lon: 108.22 };
const at = new Date(2026, 9, 2, 10, 0).getTime();
const cache = { lat: 16.07, lon: 108.22, kind: 'rain' as const, at };
const HOUR = 3_600_000;
const json = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

describe('kindOfCode', () => {
  it.each([
    [0, 'clear'], [1, 'clear'], [2, 'cloudy'], [3, 'cloudy'], [45, 'cloudy'], [48, 'cloudy'], [71, 'cloudy'], [86, 'cloudy'],
    [51, 'rain'], [67, 'rain'], [80, 'rain'], [82, 'rain'], [95, 'rain'], [99, 'rain'], [1234, 'cloudy'],
  ])('mã %i → %s', (code, kind) => expect(kindOfCode(code)).toBe(kind));
});

describe('bộ nhớ đệm', () => {
  it('cùng toạ độ, cùng ngày: dùng được', () => expect(cacheFor(cache, place, new Date(at + 5 * HOUR))).toBe('rain'));
  it('khác toạ độ: không dùng', () => expect(cacheFor(cache, { ...place, lat: 21 }, new Date(at))).toBeNull());
  it('hôm trước: không dùng', () => expect(cacheFor(cache, place, new Date(at + 24 * HOUR))).toBeNull());
  it('vừa qua mốc 4:00 nhưng mới lấy: vẫn dùng', () => {
    const late = new Date(2026, 9, 3, 3, 50).getTime();
    expect(cacheFor({ ...cache, at: late }, place, new Date(2026, 9, 3, 4, 10))).toBe('rain');
  });
  it('cũ sau 1 giờ, hoặc khác nơi, hoặc chưa có', () => {
    expect(isStale(cache, place, new Date(at + HOUR - 1))).toBe(false);
    expect(isStale(cache, place, new Date(at + HOUR))).toBe(true);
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
    expect(Object.fromEntries(url.searchParams)).toEqual({ latitude: '16.07', longitude: '108.22', current: 'weather_code' });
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
