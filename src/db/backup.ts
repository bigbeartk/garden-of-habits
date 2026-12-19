import { WEATHER_KINDS } from '../domain/weather';
import { z } from 'zod';
import { SCHEMA_VERSION, type PlantDB } from './db';
import { deleteSetting, getSetting, setSetting, BOOLEAN_SETTINGS, type BooleanSetting } from './settings';
import { GROWTH_STAGES } from '../domain/growth';
import { PERIODS } from '../domain/period';
import { formatDate } from '../domain/dayKey';
import { vi } from '../i18n/vi';

export const BACKUP_FORMAT = 'chau-cay-chibi-backup';
export const BACKUP_REMIND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

const TodoSchema = z.object({
  id: z.string(),
  text: z.string(),
  done: z.boolean(),
  doneAt: z.number().nullable(),
  order: z.number(),
  period: z.enum(PERIODS).default('morning'), // file phiên bản 1 chưa có buổi
  reminderId: z.string().optional(), // việc đến từ Nhắc việc; file cũ chưa có
});

const DaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  plantId: z.string(),
  potId: z.string(),
  specialId: z.string().nullable(),
  styleId: z.string().optional(), // dáng cây; file cũ chưa có
  bugId: z.string().optional(), // côn trùng của ngày; file cũ chưa có
  isRestDay: z.boolean(),
  title: z.string().optional(),
  speech: z.string().optional(), // file cũ chưa có
  greetedAt: z.number().nullable(),
  note: z.string(),
  todos: z.array(TodoSchema),
  finalStage: z.enum(GROWTH_STAGES),
  createdAt: z.number(),
  updatedAt: z.number(),
});

const TemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  items: z.array(
    z.union([
      z.string().transform((text) => ({ text, period: 'morning' as const })), // file phiên bản 1
      z.object({ text: z.string(), period: z.enum(PERIODS) }),
    ]),
  ),
  isDefault: z.boolean(),
  weekdays: z.array(z.number().int().min(0).max(6)).optional(), // file cũ chưa có
  createdAt: z.number(),
  updatedAt: z.number(),
});

const PlannedSchema = z.object({
  id: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  text: z.string(),
  period: z.enum(PERIODS),
  createdAt: z.number(),
});

const ReminderSchema = z.object({
  id: z.string(),
  text: z.string(),
  autoToday: z.boolean(),
  doneAt: z.number().nullable(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

const HABIT_COLORS = ['peach', 'mint', 'butter', 'lavender', 'sky', 'rose', 'sage', 'cocoa'] as const;

const HabitSchema = z.object({
  id: z.string(),
  name: z.string(),
  icon: z.string(),
  color: z.enum(HABIT_COLORS),
  weekdays: z.array(z.number().int().min(0).max(6)),
  order: z.number(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  pauses: z.array(z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() })).optional(), // khoảng dừng; file cũ chưa có
  createdAt: z.number(),
  updatedAt: z.number(),
});

const HabitCheckSchema = z.object({ habitId: z.string(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), at: z.number() });

const BackupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.number(),
  days: z.array(DaySchema),
  templates: z.array(TemplateSchema),
  planned: z.array(PlannedSchema).default([]), // file phiên bản 1–2 chưa có
  plannedGoals: z.array(z.object({ date: z.string(), title: z.string() })).default([]), // file phiên bản 1–3 chưa có
  reminders: z.array(ReminderSchema).default([]), // file phiên bản 1–4 chưa có
  habits: z.array(HabitSchema).default([]), // file phiên bản 1–5 chưa có
  habitChecks: z.array(HabitCheckSchema).default([]),
  gardenView: z.enum(['plants', 'habits']).optional(), // file cũ chưa có
  calendarBg: z.object({ mime: z.string(), base64: z.string().regex(/^[A-Za-z0-9+/]*={0,2}$/) }).nullable(),
  calendarTheme: z.enum(['default', 'cat', 'dog', 'grass', 'rain', 'gamer', 'photo']).optional(), // file cũ chưa có
  menuIcon: z.enum(['auto', 'flower', 'cat', 'dog', 'grass', 'rain', 'gamer', 'heart']).optional(), // icon nút menu; file cũ chưa có
  plantSway: z.enum(['off', 'gentle', 'bouncy']).optional(), // mức đung đưa của cây; file cũ chưa có
  // các công tắc bật/tắt (BOOLEAN_SETTINGS); file cũ có thể chưa có
  showCalendarBgButton: z.boolean().optional(),
  showNoteDot: z.boolean().optional(),
  showPlantSpeech: z.boolean().optional(),
  showHabitStrip: z.boolean().optional(),
  showWeather: z.boolean().optional(),
  weatherPlace: z.object({ name: z.string(), region: z.string(), country: z.string(), lat: z.number(), lon: z.number() }).optional(), // file cũ chưa có
  weatherChoice: z.enum(['auto', ...WEATHER_KINDS]).optional(), // kiểu trời tự chọn; file cũ chưa có
  gardenOnlyPlanted: z.boolean().optional(),
  gardenSeparateSpecial: z.boolean().optional(),
  unlockedSpecials: z.array(z.string()).optional(), // cây đặc biệt đã mở khoá; file cũ chưa có
  unlockedStyles: z.array(z.string()).optional(), // dáng cây đã mở khoá; file cũ chưa có
  unlockedPlants: z.array(z.string()).optional(), // loài cây khoá đã mở; file cũ chưa có
  language: z.enum(['vi', 'en']).optional(), // ngôn ngữ giao diện; file cũ chưa có
});

export type BackupFile = z.infer<typeof BackupSchema>;
export type BackupErrorCode = keyof typeof vi.backup.errors;
/** `error`: câu tiếng Việt (giữ cho test cũ); giao diện dịch bằng `t.backup.errors[code](path)`. */
export type ParseResult = { ok: true; backup: BackupFile } | { ok: false; error: string; code: BackupErrorCode; path?: string };

const fail = (code: BackupErrorCode, path?: string): ParseResult =>
  ({ ok: false, code, error: vi.backup.errors[code](path), ...(path !== undefined ? { path } : {}) });
export type RestoreMode = 'replace' | 'merge';

export function bytesToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/** Mọi bảng mà sao lưu/khôi phục đụng tới (dùng cho transaction). */
const tables = (db: PlantDB) => [db.days, db.templates, db.settings, db.planned, db.plannedGoals, db.reminders, db.habits, db.habitChecks];

export async function createBackup(db: PlantDB, now: number): Promise<BackupFile> {
  return db.transaction('r', tables(db), async () => {
    const days = await db.days.orderBy('date').toArray();
    const templates = await db.templates.orderBy('createdAt').toArray();
    const planned = await db.planned.orderBy('date').toArray();
    const plannedGoals = await db.plannedGoals.toArray();
    const reminders = await db.reminders.orderBy('id').toArray();
    const habits = await db.habits.orderBy('order').toArray();
    const habitChecks = await db.habitChecks.toArray();
    const gardenView = await getSetting(db, 'gardenView');
    const bg = await getSetting(db, 'calendarBg');
    const calendarTheme = await getSetting(db, 'calendarTheme');
    const menuIcon = await getSetting(db, 'menuIcon');
    const plantSway = await getSetting(db, 'plantSway');
    const unlockedSpecials = await getSetting(db, 'unlockedSpecials');
    const unlockedStyles = await getSetting(db, 'unlockedStyles');
    const unlockedPlants = await getSetting(db, 'unlockedPlants');
    const language = await getSetting(db, 'language');
    const weatherPlace = await getSetting(db, 'weatherPlace');
    const weatherChoice = await getSetting(db, 'weatherChoice');
    const switches: Partial<Record<BooleanSetting, boolean>> = {};
    for (const key of BOOLEAN_SETTINGS) {
      const v = await getSetting(db, key);
      if (v !== undefined) switches[key] = v;
    }
    return {
      format: BACKUP_FORMAT,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: now,
      days,
      templates,
      planned,
      plannedGoals,
      reminders,
      habits,
      habitChecks,
      ...(gardenView ? { gardenView } : {}),
      calendarBg: bg ? { mime: bg.mime, base64: bytesToBase64(bg.data) } : null,
      ...(calendarTheme ? { calendarTheme } : {}),
      ...(menuIcon ? { menuIcon } : {}),
      ...(plantSway ? { plantSway } : {}),
      ...(unlockedSpecials ? { unlockedSpecials } : {}),
      ...(unlockedStyles ? { unlockedStyles } : {}),
      ...(unlockedPlants ? { unlockedPlants } : {}),
      ...(language ? { language } : {}),
      ...(weatherPlace ? { weatherPlace } : {}),
      ...(weatherChoice ? { weatherChoice } : {}),
      ...switches,
    };
  });
}

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup);
}

export function backupFileName(date: Date): string {
  return `chau-cay-backup-${formatDate(date)}.json`;
}

export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('notJson');
  }
  if (typeof raw !== 'object' || raw === null || (raw as { format?: unknown }).format !== BACKUP_FORMAT) {
    return fail('wrongFormat');
  }
  const version = (raw as { schemaVersion?: unknown }).schemaVersion;
  if (typeof version === 'number' && version > SCHEMA_VERSION) {
    return fail('tooNew');
  }
  const result = BackupSchema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    return fail('corrupt', issue.path.join('.'));
  }
  return { ok: true, backup: result.data };
}

export async function restoreBackup(db: PlantDB, backup: BackupFile, mode: RestoreMode): Promise<{ days: number; templates: number }> {
  const bg = backup.calendarBg ? { mime: backup.calendarBg.mime, data: base64ToBytes(backup.calendarBg.base64) } : null;
  return db.transaction('rw', tables(db), async () => {
    let days = 0;
    let templates = 0;
    if (mode === 'replace') {
      await db.days.clear();
      await db.templates.clear();
      await db.planned.clear();
      await db.plannedGoals.clear();
      await db.reminders.clear();
      await db.days.bulkPut(backup.days);
      await db.templates.bulkPut(backup.templates);
      await db.planned.bulkPut(backup.planned);
      await db.plannedGoals.bulkPut(backup.plannedGoals);
      await db.reminders.bulkPut(backup.reminders);
      await db.habits.clear();
      await db.habitChecks.clear();
      await db.habits.bulkPut(backup.habits);
      const habitIds = new Set(backup.habits.map((h) => h.id));
      await db.habitChecks.bulkPut(backup.habitChecks.filter((c) => habitIds.has(c.habitId)));
      if (backup.gardenView) await setSetting(db, 'gardenView', backup.gardenView);
      else await deleteSetting(db, 'gardenView');
      if (bg) await setSetting(db, 'calendarBg', bg);
      else await deleteSetting(db, 'calendarBg');
      if (backup.calendarTheme) await setSetting(db, 'calendarTheme', backup.calendarTheme);
      else await deleteSetting(db, 'calendarTheme');
      if (backup.menuIcon) await setSetting(db, 'menuIcon', backup.menuIcon);
      else await deleteSetting(db, 'menuIcon');
      if (backup.plantSway) await setSetting(db, 'plantSway', backup.plantSway);
      else await deleteSetting(db, 'plantSway');
      if (backup.unlockedSpecials) await setSetting(db, 'unlockedSpecials', backup.unlockedSpecials);
      else await deleteSetting(db, 'unlockedSpecials');
      if (backup.unlockedStyles) await setSetting(db, 'unlockedStyles', backup.unlockedStyles);
      else await deleteSetting(db, 'unlockedStyles');
      if (backup.unlockedPlants) await setSetting(db, 'unlockedPlants', backup.unlockedPlants);
      else await deleteSetting(db, 'unlockedPlants');
      if (backup.weatherPlace) await setSetting(db, 'weatherPlace', backup.weatherPlace);
      else await deleteSetting(db, 'weatherPlace');
      if (backup.weatherChoice) await setSetting(db, 'weatherChoice', backup.weatherChoice);
      else await deleteSetting(db, 'weatherChoice');
      // file không có ngôn ngữ (file cũ): giữ ngôn ngữ đang dùng, đừng xoá về mặc định
      if (backup.language) await setSetting(db, 'language', backup.language);
      for (const key of BOOLEAN_SETTINGS) {
        const v = backup[key];
        if (v !== undefined) await setSetting(db, key, v);
        else await deleteSetting(db, key);
      }
      days = backup.days.length;
      templates = backup.templates.length;
    } else {
      for (const d of backup.days) {
        const cur = await db.days.get(d.date);
        if (!cur || d.updatedAt > cur.updatedAt) {
          await db.days.put(d);
          days++;
        }
      }
      for (const t of backup.templates) {
        const cur = await db.templates.get(t.id);
        if (!cur || t.updatedAt > cur.updatedAt) {
          await db.templates.put(t);
          templates++;
        }
      }
      for (const p of backup.planned) {
        if (!(await db.planned.get(p.id))) await db.planned.put(p);
      }
      for (const g of backup.plannedGoals) {
        if (!(await db.plannedGoals.get(g.date))) await db.plannedGoals.put(g);
      }
      for (const r of backup.reminders) {
        const cur = await db.reminders.get(r.id);
        if (!cur || r.updatedAt > cur.updatedAt) await db.reminders.put(r);
      }
      for (const h of backup.habits) {
        const cur = await db.habits.get(h.id);
        if (!cur || h.updatedAt > cur.updatedAt) await db.habits.put(h);
      }
      for (const c of backup.habitChecks) {
        if ((await db.habits.get(c.habitId)) && !(await db.habitChecks.get([c.habitId, c.date]))) await db.habitChecks.put(c);
      }
      if (backup.gardenView && !(await getSetting(db, 'gardenView'))) await setSetting(db, 'gardenView', backup.gardenView);
      if (bg && !(await getSetting(db, 'calendarBg'))) await setSetting(db, 'calendarBg', bg);
      if (backup.calendarTheme && !(await getSetting(db, 'calendarTheme'))) await setSetting(db, 'calendarTheme', backup.calendarTheme);
      if (backup.menuIcon && !(await getSetting(db, 'menuIcon'))) await setSetting(db, 'menuIcon', backup.menuIcon);
      if (backup.plantSway && !(await getSetting(db, 'plantSway'))) await setSetting(db, 'plantSway', backup.plantSway);
      if (backup.unlockedSpecials) {
        const mine = (await getSetting(db, 'unlockedSpecials')) ?? [];
        await setSetting(db, 'unlockedSpecials', [...new Set([...mine, ...backup.unlockedSpecials])]);
      }
      if (backup.unlockedStyles) {
        const mine = (await getSetting(db, 'unlockedStyles')) ?? [];
        await setSetting(db, 'unlockedStyles', [...new Set([...mine, ...backup.unlockedStyles])]);
      }
      if (backup.unlockedPlants) {
        const mine = (await getSetting(db, 'unlockedPlants')) ?? [];
        await setSetting(db, 'unlockedPlants', [...new Set([...mine, ...backup.unlockedPlants])]);
      }
      if (backup.weatherPlace && !(await getSetting(db, 'weatherPlace'))) await setSetting(db, 'weatherPlace', backup.weatherPlace);
      if (backup.weatherChoice && !(await getSetting(db, 'weatherChoice'))) await setSetting(db, 'weatherChoice', backup.weatherChoice);
      if (backup.language && (await getSetting(db, 'language')) === undefined) await setSetting(db, 'language', backup.language);
      for (const key of BOOLEAN_SETTINGS) {
        const v = backup[key];
        if (v !== undefined && (await getSetting(db, key)) === undefined) await setSetting(db, key, v);
      }
    }
    const defaults = (await db.templates.toArray())
      .filter((t) => t.isDefault)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    for (const t of defaults.slice(1)) await db.templates.put({ ...t, isDefault: false });
    return { days, templates };
  });
}

export function needsBackupReminder(lastBackupAt: number | null, oldestDataAt: number | null, now: number): boolean {
  if (oldestDataAt === null) return false;
  const reference = lastBackupAt ?? oldestDataAt;
  return now - reference > BACKUP_REMIND_AFTER_MS;
}
