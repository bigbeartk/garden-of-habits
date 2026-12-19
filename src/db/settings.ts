import type { PlantDB } from './db';
import type { CalendarBg, CalendarTheme, GardenView, MenuIconChoice, PlantSway } from '../domain/types';
import type { Lang } from '../i18n/lang';
import type { WeatherChoice, WeatherNow, WeatherPlace } from '../domain/weather';

export interface SettingsShape {
  calendarBg: CalendarBg;
  calendarTheme: CalendarTheme;
  /** Khu vườn đang xem Cây hay Thói quen; không có = 'plants' */
  gardenView: GardenView;
  /** icon nút menu nổi; không có = 'auto' (theo hình nền lịch) */
  menuIcon: MenuIconChoice;
  /** hiện nút tròn đổi hình nền ngay trên trang Lịch (mặc định: có) */
  showCalendarBgButton: boolean;
  /** hiện chấm đỏ ở ô lịch của ngày có ghi chú (mặc định: có) */
  showNoteDot: boolean;
  /** hiện bong bóng lời cây nói của ngày ở màn Hôm nay (mặc định: có) */
  showPlantSpeech: boolean;
  /** cây ở màn Hôm nay đung đưa kiểu nào; không có = 'gentle' */
  plantSway: PlantSway;
  /** hiện dải thói quen ở màn Hôm nay (mặc định: có); tắt thì vẫn xem/quản lý ở Khu vườn */
  showHabitStrip: boolean;
  /** màn Khu vườn chỉ hiện luống có ít nhất 1 ngày (mặc định: không) */
  gardenOnlyPlanted: boolean;
  /** màn Khu vườn tách ngày cây đặc biệt thành luống riêng (mặc định: không) */
  gardenSeparateSpecial: boolean;
  /** bầu trời theo thời tiết thật (mặc định: có; cần chọn thành phố hoặc tự chọn kiểu trời) */
  showWeather: boolean;
  weatherPlace: WeatherPlace;
  /** kiểu trời ở màn Hôm nay; không có = 'auto' (theo thành phố) */
  weatherChoice: WeatherChoice;
  /** bộ nhớ đệm thời tiết, không sao lưu */
  weatherNow: WeatherNow;
  lastBackupAt: number;
  /** cây đặc biệt đã tung trúng, dạng 'plantId|specialId'; chọn lại được ở bảng Đổi cây */
  unlockedSpecials: string[];
  /** dáng cây đã mở khoá (đủ ngày ra hoa), dạng 'plantId|styleId'; mở rồi giữ luôn */
  unlockedStyles: string[];
  /** loài cây khoá đã được người dùng chọn mở (mỗi 90 ngày đạt một lượt); mở rồi giữ luôn */
  unlockedPlants: string[];
  /** ngày ('YYYY-MM-DD') đã góp vào mở dáng; mỗi ngày chỉ góp một lần dù bỏ tick, đổi loài rồi tick lại */
  styleBloomCredit: string;
  /** ngôn ngữ giao diện; không có = chưa giải lần nào (resolveLang ghi ở lần mở đầu) */
  language: Lang;
}

export async function getSetting<K extends keyof SettingsShape>(db: PlantDB, key: K): Promise<SettingsShape[K] | undefined> {
  const row = await db.settings.get(key);
  return row?.value as SettingsShape[K] | undefined;
}

export async function setSetting<K extends keyof SettingsShape>(db: PlantDB, key: K, value: SettingsShape[K]): Promise<void> {
  await db.settings.put({ key, value });
}

export async function deleteSetting(db: PlantDB, key: keyof SettingsShape): Promise<void> {
  await db.settings.delete(key);
}

/** Các công tắc bật/tắt; đều có trong file sao lưu (tuỳ chọn, file cũ có thể thiếu). */
export const BOOLEAN_SETTINGS = ['showCalendarBgButton', 'showNoteDot', 'showPlantSpeech', 'gardenOnlyPlanted', 'gardenSeparateSpecial', 'showHabitStrip', 'showWeather'] as const;
export type BooleanSetting = (typeof BOOLEAN_SETTINGS)[number];
