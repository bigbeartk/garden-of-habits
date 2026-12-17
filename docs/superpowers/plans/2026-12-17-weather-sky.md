# Bầu trời theo thời tiết — kế hoạch

> Thực hiện trực tiếp trong phiên (superpowers:executing-plans), TDD. Người dùng yêu cầu làm luôn.

**Spec:** `docs/superpowers/specs/2026-12-17-weather-sky-design.md`

**Ràng buộc:** không chọn thành phố hoặc tắt công tắc → không gọi mạng; test không gọi mạng thật; chữ mới có cả vi + en; hết hạn yêu cầu 10 giây; làm mới sau 1 giờ; thử lại sau 10 phút.

## Review Focus
- Phản hồi thiếu trường / HTTP lỗi → coi như lỗi, trời như cũ.
- Đổi thành phố → không hiện thời tiết của thành phố cũ.
- Kết quả tìm cũ về muộn không đè kết quả mới.
- Tắt công tắc → không gọi mạng.
- Bản đệm của hôm trước không dùng khi mất mạng.

## Task 1: domain
`src/domain/weather.ts`: `WeatherKind='clear'|'cloudy'|'rain'`, `WeatherPlace{name,region,country,lat,lon}`, `WeatherNow{lat,lon,kind,at}`, `kindOfCode(code)`, `cacheFor(cache,place,now)`, `isStale(cache,place,now)`, `fetchWeatherKind(fetchFn,place)`, `searchPlaces(fetchFn,query,lang)`. `DayDeps.fetch?: typeof fetch`. Test: `tests/unit/domain/weather.test.ts`.

## Task 2: dữ liệu
Setting `showWeather` (BOOLEAN_SETTINGS), `weatherPlace`, `weatherNow`; sao lưu `showWeather`, `weatherPlace` (replace theo file, merge khi chưa có, không sao lưu `weatherNow`). Test: `tests/unit/db/backup.test.ts`.

## Task 3: trời
`src/hooks/useWeather.ts`: `useWeather(now): WeatherKind|null`. `SkyBackground` thêm prop `weather`, `data-weather`. `TodayScreen` dùng; `FutureDayScreen` không. Test: `tests/unit/screens/TodayWeather.test.tsx`.

## Task 4: Cài đặt
`src/components/WeatherCard.tsx` (công tắc, thành phố, BottomSheet tìm, ghi nguồn), chữ `t.weather.*`. Test: `tests/unit/components/WeatherCard.test.tsx`.

## Task 5: E2E, tài liệu
`tests/e2e/weather.spec.ts` (chặn route Open-Meteo), thêm vào `layout.spec.ts`, soát ảnh WebKit; `docs/android.md`, `CLAUDE.md`.
