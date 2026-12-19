import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDeps } from '../app/deps';
import type { PlantDB } from '../db/db';
import { getSetting, setSetting } from '../db/settings';
import { cacheFor, fetchWeatherKind, isStale, type WeatherKind } from '../domain/weather';

const RETRY_AFTER = 10 * 60 * 1000;
/** lần gọi gần nhất của mỗi nơi; giữ ngoài component để đổi tab không gọi lại ngay sau khi lỗi */
const attempts = new WeakMap<PlantDB, { key: string; at: number; busy: boolean }>();

/** Thời tiết để vẽ bầu trời; `null` = vẽ trời như thường. Tự lấy mới khi bản đệm đã cũ. */
export function useWeather(now: Date): WeatherKind | null {
  const deps = useDeps();
  // đọc song song: await nối tiếp trong liveQuery dễ mất dấu bảng đọc sau
  const state = useLiveQuery(async () => {
    const [on, place, cache, choice] = await Promise.all([
      getSetting(deps.db, 'showWeather'), getSetting(deps.db, 'weatherPlace'), getSetting(deps.db, 'weatherNow'),
      getSetting(deps.db, 'weatherChoice'),
    ]);
    // tự chọn kiểu trời thì không cần nơi nào, nên cũng không gọi mạng
    const fixed = on !== false && choice && choice !== 'auto' ? choice : null;
    return { place: on === false || fixed ? undefined : place, cache, fixed };
  }, [deps.db]);
  const place = state?.place;
  const cache = state?.cache;

  useEffect(() => {
    if (!place || !isStale(cache, place, now)) return;
    const key = `${place.lat},${place.lon}`;
    const last = attempts.get(deps.db);
    if (last?.key === key && (last.busy || now.getTime() - last.at < RETRY_AFTER)) return;
    const attempt = { key, at: now.getTime(), busy: true };
    attempts.set(deps.db, attempt);
    fetchWeatherKind(deps.fetch ?? ((...a) => fetch(...a)), place)
      .then((kind) => setSetting(deps.db, 'weatherNow', { lat: place.lat, lon: place.lon, kind, at: deps.now().getTime() }))
      // mất mạng: giữ bản đệm (nếu còn dùng được), thử lại sau
      .catch(() => {})
      .finally(() => {
        attempt.busy = false;
      });
  }, [deps, place, cache, now]);

  if (state?.fixed) return state.fixed;
  return place ? cacheFor(cache, place, now) : null;
}
