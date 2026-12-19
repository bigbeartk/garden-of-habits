import {
  BACKUP_FORMAT, BACKUP_REMIND_AFTER_MS, backupFileName, base64ToBytes, bytesToBase64, createBackup,
  needsBackupReminder, parseBackup, restoreBackup, serializeBackup,
} from '../../../src/db/backup';
import { getSetting, setSetting } from '../../../src/db/settings';
import { makeDay, makeDb } from '../helpers';

const tpl = (id: string, isDefault: boolean, updatedAt: number) => ({
  id, name: id, items: [{ text: 'x', period: 'morning' as const }], isDefault, createdAt: 1, updatedAt,
});

async function seeded() {
  const db = makeDb();
  await db.days.bulkPut([
    makeDay({ date: '2026-10-01', note: 'một', updatedAt: 10 }),
    makeDay({ date: '2026-10-02', todos: [{ id: 't', text: 'A', done: true, doneAt: 5, order: 0, period: 'evening' }], finalStage: 'bloom', updatedAt: 20 }),
  ]);
  await db.templates.put({ ...tpl('sang', true, 3), weekdays: [0, 6] }); // weekdays phải đi qua sao lưu
  await setSetting(db, 'calendarBg', { mime: 'image/jpeg', data: new Uint8Array([9, 8, 7]).buffer });
  return db;
}

describe('backup', () => {
  it('base64 khứ hồi', () => {
    const bytes = new Uint8Array(70000).map((_, i) => i % 256);
    expect([...new Uint8Array(base64ToBytes(bytesToBase64(bytes.buffer)))]).toEqual([...bytes]);
  });

  it('sao lưu rồi khôi phục (thay thế) ra dữ liệu giống hệt', async () => {
    const src = await seeded();
    const text = serializeBackup(await createBackup(src, 1000));
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const dst = makeDb();
    await dst.days.put(makeDay({ date: '2020-01-01' }));
    const res = await restoreBackup(dst, parsed.backup, 'replace');
    expect(res).toEqual({ days: 2, templates: 1 });
    expect(await dst.days.toArray()).toEqual(await src.days.toArray());
    expect(await dst.templates.toArray()).toEqual(await src.templates.toArray());
    expect([...new Uint8Array((await getSetting(dst, 'calendarBg'))!.data)]).toEqual([9, 8, 7]);
  });

  it('parseBackup: JSON hỏng', () => {
    expect(parseBackup('{oops')).toEqual({ ok: false, code: 'notJson', error: 'File không phải JSON hợp lệ.' });
  });

  it('parseBackup: file không phải của app', () => {
    const r = parseBackup(JSON.stringify({ hello: 1 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('không phải file sao lưu');
  });

  it('parseBackup: phiên bản mới hơn', () => {
    const r = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 999 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('phiên bản app mới hơn');
  });

  it('parseBackup: thiếu trường thì báo vị trí lỗi', () => {
    const r = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 1, exportedAt: 1, days: [{ date: 'x' }], templates: [], calendarBg: null }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('days.0');
  });

  it('gộp: bản mới hơn thắng, giữ dữ liệu chỉ có ở máy', async () => {
    const src = await seeded();
    const backup = await createBackup(src, 1000);
    const dst = makeDb();
    await dst.days.bulkPut([
      makeDay({ date: '2026-10-01', note: 'mới hơn ở máy', updatedAt: 99 }),
      makeDay({ date: '2026-10-02', note: 'cũ ở máy', updatedAt: 1 }),
      makeDay({ date: '2026-09-30', note: 'chỉ ở máy' }),
    ]);
    const res = await restoreBackup(dst, backup, 'merge');
    expect(res).toEqual({ days: 1, templates: 1 });
    expect((await dst.days.get('2026-10-01'))!.note).toBe('mới hơn ở máy');
    expect((await dst.days.get('2026-10-02'))!.finalStage).toBe('bloom');
    expect((await dst.days.get('2026-09-30'))!.note).toBe('chỉ ở máy');
  });

  it('gộp: chỉ còn một mẫu mặc định (mẫu sửa gần nhất)', async () => {
    const src = makeDb();
    await src.templates.put(tpl('tu-file', true, 50));
    const backup = await createBackup(src, 1000);
    const dst = makeDb();
    await dst.templates.put(tpl('o-may', true, 10));
    await restoreBackup(dst, backup, 'merge');
    const defaults = (await dst.templates.toArray()).filter((t) => t.isDefault).map((t) => t.id);
    expect(defaults).toEqual(['tu-file']);
  });

  it('backupFileName', () => {
    expect(backupFileName(new Date(2026, 9, 2))).toBe('chau-cay-backup-2026-10-02.json');
  });

  it('needsBackupReminder', () => {
    const now = 100 * BACKUP_REMIND_AFTER_MS;
    expect(needsBackupReminder(null, null, now)).toBe(false);
    expect(needsBackupReminder(null, now - BACKUP_REMIND_AFTER_MS - 1, now)).toBe(true);
    expect(needsBackupReminder(now - 1000, now - 10 * BACKUP_REMIND_AFTER_MS, now)).toBe(false);
    expect(needsBackupReminder(now - BACKUP_REMIND_AFTER_MS - 1, 0, now)).toBe(true);
  });
});

describe('parseBackup báo lỗi tiếng Việt', () => {
  it('trường sai kiểu không lộ thông báo tiếng Anh của zod', () => {
    const r = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 1, exportedAt: 1, days: 'x', templates: [], calendarBg: null }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toBe('File sao lưu bị hỏng hoặc thiếu dữ liệu (ở "days").');
    }
  });

  it('ảnh nền hỏng bị phát hiện ngay khi đọc file', () => {
    const r = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 1, exportedAt: 1, days: [], templates: [], calendarBg: { mime: 'image/jpeg', base64: '%%%không phải base64%%%' } }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe('File sao lưu bị hỏng hoặc thiếu dữ liệu (ở "calendarBg.base64").');
  });
});

describe('tương thích file sao lưu cũ', () => {
  it('ngày không có trường title (bản app cũ) vẫn khôi phục được', async () => {
    const day = makeDay({ date: '2026-10-01', note: 'cũ' }) as unknown as Record<string, unknown>;
    delete day.title;
    const r = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 1, exportedAt: 1, days: [day], templates: [], calendarBg: null }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const db = makeDb();
    await restoreBackup(db, r.backup, 'replace');
    expect((await db.days.get('2026-10-01'))!.note).toBe('cũ');
  });

  it('tiêu đề được giữ khi sao lưu rồi khôi phục', async () => {
    const src = makeDb();
    await src.days.put(makeDay({ date: '2026-10-01', title: 'Ngày đẹp' }));
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    expect(r.ok && r.backup.days[0].title).toBe('Ngày đẹp');
  });
});

describe('file sao lưu phiên bản 1 (chưa có buổi)', () => {
  it('việc và mẫu cũ được xếp vào buổi sáng khi khôi phục', async () => {
    const r = parseBackup(JSON.stringify({
      format: BACKUP_FORMAT, schemaVersion: 1, exportedAt: 1, calendarBg: null,
      days: [{ ...makeDay({ date: '2026-10-01' }), todos: [{ id: 'a', text: 'Cũ', done: false, doneAt: null, order: 0 }] }],
      templates: [{ id: 't', name: 'Mẫu', items: ['A'], isDefault: true, createdAt: 1, updatedAt: 1 }],
    }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.backup.days[0].todos[0].period).toBe('morning');
    expect(r.backup.templates[0].items).toEqual([{ text: 'A', period: 'morning' }]);
  });

  it('file mới ghi schemaVersion hiện tại', async () => {
    expect((await createBackup(makeDb(), 1)).schemaVersion).toBe(6);
  });
});

describe('sao lưu việc đã lên lịch', () => {
  const planned = { id: 'p1', date: '2026-10-09', text: 'Khám răng', period: 'afternoon' as const, createdAt: 5 };

  it('sao lưu rồi khôi phục giữ việc đã lên lịch', async () => {
    const src = makeDb();
    await src.planned.put(planned);
    const backup = await createBackup(src, 1);
    expect(backup.schemaVersion).toBe(6);
    const r = parseBackup(serializeBackup(backup));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const dst = makeDb();
    await dst.planned.put({ ...planned, id: 'cu', text: 'Sẽ bị xoá khi thay thế' });
    await restoreBackup(dst, r.backup, 'replace');
    expect(await dst.planned.toArray()).toEqual([planned]);
  });

  it('gộp: thêm việc đã lên lịch chưa có, giữ việc của máy', async () => {
    const src = makeDb();
    await src.planned.put(planned);
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await dst.planned.put({ ...planned, id: 'may', text: 'Của máy' });
    await restoreBackup(dst, r.backup, 'merge');
    expect((await dst.planned.toArray()).map((p) => p.id).sort()).toEqual(['may', 'p1']);
  });

  it('file cũ không có việc đã lên lịch vẫn khôi phục được', () => {
    const r = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 2, exportedAt: 1, days: [], templates: [], calendarBg: null }));
    expect(r.ok && r.backup.planned).toEqual([]);
  });
});

describe('sao lưu mục tiêu ngày tương lai', () => {
  it('khôi phục giữ mục tiêu; file cũ không có thì coi là rỗng', async () => {
    const src = makeDb();
    await src.plannedGoals.put({ date: '2026-10-09', title: 'Đi khám răng' });
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect(await dst.plannedGoals.toArray()).toEqual([{ date: '2026-10-09', title: 'Đi khám răng' }]);
    const old = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 3, exportedAt: 1, days: [], templates: [], planned: [], calendarBg: null }));
    expect(old.ok && old.backup.plannedGoals).toEqual([]);
  });
});

describe('sao lưu kiểu hình nền lịch', () => {
  it('giữ calendarTheme khi khôi phục', async () => {
    const src = makeDb();
    await setSetting(src, 'calendarTheme', 'cat');
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect(await getSetting(dst, 'calendarTheme')).toBe('cat');
  });
});

describe('sao lưu nền cún', () => {
  it('giữ calendarTheme dog khi khôi phục', async () => {
    const src = makeDb();
    await setSetting(src, 'calendarTheme', 'dog');
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect(await getSetting(dst, 'calendarTheme')).toBe('dog');
  });
});

describe('sao lưu nền mới', () => {
  it('nhận calendarTheme rain và gamer', async () => {
    for (const theme of ['rain', 'gamer'] as const) {
      const src = makeDb();
      await setSetting(src, 'calendarTheme', theme);
      const r = parseBackup(serializeBackup(await createBackup(src, 1)));
      expect(r.ok && r.backup.calendarTheme).toBe(theme);
    }
  });
});

describe('sao lưu công tắc nút hình nền', () => {
  it('giữ showCalendarBgButton khi khôi phục', async () => {
    const src = makeDb();
    await setSetting(src, 'showCalendarBgButton', false);
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect(await getSetting(dst, 'showCalendarBgButton')).toBe(false);
  });
});

describe('sao lưu công tắc chấm ghi chú', () => {
  it('giữ showNoteDot khi khôi phục (thay thế và gộp)', async () => {
    const src = makeDb();
    await setSetting(src, 'showNoteDot', false);
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect(await getSetting(dst, 'showNoteDot')).toBe(false);
    const dst2 = makeDb();
    await restoreBackup(dst2, r.backup, 'merge');
    expect(await getSetting(dst2, 'showNoteDot')).toBe(false);
  });
});

describe('sao lưu công tắc hiện lời cây nói', () => {
  it('giữ showPlantSpeech khi khôi phục (thay thế và gộp)', async () => {
    const src = makeDb();
    await setSetting(src, 'showPlantSpeech', false);
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect(await getSetting(dst, 'showPlantSpeech')).toBe(false);
    const dst2 = makeDb();
    await restoreBackup(dst2, r.backup, 'merge');
    expect(await getSetting(dst2, 'showPlantSpeech')).toBe(false);
  });

  it('lời cây nói của ngày đi theo bản ghi ngày', async () => {
    const src = makeDb();
    await src.days.put(makeDay({ date: '2026-10-02', speech: 'Hôm nay vui nha' }));
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect((await dst.days.get('2026-10-02'))?.speech).toBe('Hôm nay vui nha');
  });

  it('file cũ còn plantSaysNote vẫn khôi phục được', async () => {
    const src = makeDb();
    const json = JSON.parse(serializeBackup(await createBackup(src, 1)));
    json.plantSaysNote = true;
    expect(parseBackup(JSON.stringify(json)).ok).toBe(true);
  });
});

describe('sao lưu công tắc Khu vườn', () => {
  it('giữ gardenOnlyPlanted khi khôi phục', async () => {
    const src = makeDb();
    await setSetting(src, 'gardenOnlyPlanted', true);
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect(await getSetting(dst, 'gardenOnlyPlanted')).toBe(true);
  });
});

describe('sao lưu công tắc tách riêng cây đặc biệt', () => {
  it('giữ gardenSeparateSpecial khi khôi phục', async () => {
    const src = makeDb();
    await setSetting(src, 'gardenSeparateSpecial', true);
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect(await getSetting(dst, 'gardenSeparateSpecial')).toBe(true);
  });
});

describe('sao lưu cây đặc biệt đã mở khoá', () => {
  async function backupWith(keys: string[]) {
    const src = makeDb();
    await setSetting(src, 'unlockedSpecials', keys);
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    return r.backup;
  }

  it('thay thế: lấy đúng danh sách trong file (file không có thì xoá)', async () => {
    const dst = makeDb();
    await setSetting(dst, 'unlockedSpecials', ['rose|gold']);
    await restoreBackup(dst, await backupWith(['corn|glow']), 'replace');
    expect(await getSetting(dst, 'unlockedSpecials')).toEqual(['corn|glow']);
    await restoreBackup(dst, await createBackup(makeDb(), 1), 'replace');
    expect(await getSetting(dst, 'unlockedSpecials')).toBeUndefined();
  });

  it('gộp: lấy cả hai danh sách, không trùng', async () => {
    const dst = makeDb();
    await setSetting(dst, 'unlockedSpecials', ['rose|gold', 'corn|glow']);
    await restoreBackup(dst, await backupWith(['corn|glow', 'cactus|crystal']), 'merge');
    expect(await getSetting(dst, 'unlockedSpecials')).toEqual(['rose|gold', 'corn|glow', 'cactus|crystal']);
  });

  it('file cũ không có trường này vẫn đọc được', () => {
    const r = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 1, exportedAt: 1, days: [], templates: [], calendarBg: null }));
    expect(r.ok).toBe(true);
  });
});

describe('sao lưu côn trùng của ngày', () => {
  it('khứ hồi bugId; ngày không có bugId vẫn đọc được', async () => {
    const src = makeDb();
    await src.days.put(makeDay({ date: '2026-09-01', bugId: 'luna-moth' }));
    await src.days.put(makeDay({ date: '2026-09-02' }));
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect((await dst.days.get('2026-09-01'))?.bugId).toBe('luna-moth');
    expect((await dst.days.get('2026-09-02'))?.bugId).toBeUndefined();
  });
});

describe('sao lưu dáng cây', () => {
  it('khứ hồi styleId của ngày', async () => {
    const src = makeDb();
    await src.days.put(makeDay({ date: '2026-09-01', styleId: 'giant' }));
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect((await dst.days.get('2026-09-01'))?.styleId).toBe('giant');
  });

  async function backupWith(keys: string[]) {
    const src = makeDb();
    await setSetting(src, 'unlockedStyles', keys);
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    return r.backup;
  }

  it('thay thế: lấy đúng danh sách trong file (file không có thì xoá)', async () => {
    const dst = makeDb();
    await setSetting(dst, 'unlockedStyles', ['rose|dome']);
    await restoreBackup(dst, await backupWith(['sunflower|mini']), 'replace');
    expect(await getSetting(dst, 'unlockedStyles')).toEqual(['sunflower|mini']);
    await restoreBackup(dst, await createBackup(makeDb(), 1), 'replace');
    expect(await getSetting(dst, 'unlockedStyles')).toBeUndefined();
  });

  it('gộp: hợp hai danh sách, không trùng', async () => {
    const dst = makeDb();
    await setSetting(dst, 'unlockedStyles', ['rose|dome', 'sunflower|mini']);
    await restoreBackup(dst, await backupWith(['sunflower|mini', 'corn|popcorn']), 'merge');
    expect(await getSetting(dst, 'unlockedStyles')).toEqual(['rose|dome', 'sunflower|mini', 'corn|popcorn']);
  });

  it('file cũ không có styleId / unlockedStyles vẫn đọc được', () => {
    const r = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 4, exportedAt: 1, days: [makeDay({ date: '2026-09-01' })], templates: [], calendarBg: null }));
    expect(r.ok).toBe(true);
  });
});

describe('sao lưu việc nhắc', () => {
  const rem = { id: 'r1', text: 'Mua quà', autoToday: true, doneAt: null, createdAt: 1, updatedAt: 5 };

  it('khôi phục giữ việc nhắc và reminderId của todo', async () => {
    const src = makeDb();
    await src.reminders.put(rem);
    await src.days.put(makeDay({ date: '2026-10-05', todos: [{ id: 't', text: 'Mua quà', done: false, doneAt: null, order: 0, period: 'morning', reminderId: 'r1' }] }));
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await dst.reminders.put({ ...rem, id: 'cu' });
    await restoreBackup(dst, r.backup, 'replace');
    expect(await dst.reminders.toArray()).toEqual([rem]);
    expect((await dst.days.get('2026-10-05'))!.todos[0].reminderId).toBe('r1');
  });

  it('gộp: theo id, bản updatedAt lớn hơn thắng', async () => {
    const src = makeDb();
    await src.reminders.bulkPut([rem, { ...rem, id: 'r2', text: 'Mới' }]);
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await dst.reminders.put({ ...rem, text: 'Máy mới hơn', updatedAt: 9 });
    await restoreBackup(dst, r.backup, 'merge');
    expect((await dst.reminders.orderBy('id').toArray()).map((x) => x.text)).toEqual(['Máy mới hơn', 'Mới']);
  });

  it('file cũ không có việc nhắc vẫn khôi phục được', () => {
    const r = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 4, exportedAt: 1, days: [], templates: [], calendarBg: null }));
    expect(r.ok && r.backup.reminders).toEqual([]);
  });
});

describe('language trong sao lưu', () => {
  it('createBackup ghi language nếu đã chọn', async () => {
    const db = makeDb();
    await setSetting(db, 'language', 'en');
    expect((await createBackup(db, 1)).language).toBe('en');
  });

  it('replace: file có language → ghi; file không có → giữ ngôn ngữ của máy', async () => {
    const db = makeDb();
    await setSetting(db, 'language', 'en');
    const base = await createBackup(makeDb(), 1); // không có language
    await restoreBackup(db, base, 'replace');
    expect(await getSetting(db, 'language')).toBe('en');
    await restoreBackup(db, { ...base, language: 'vi' }, 'replace');
    expect(await getSetting(db, 'language')).toBe('vi');
  });

  it('merge: máy đã chọn → giữ; máy chưa chọn → lấy từ file', async () => {
    const a = makeDb();
    await setSetting(a, 'language', 'vi');
    const file = { ...(await createBackup(makeDb(), 1)), language: 'en' as const };
    await restoreBackup(a, file, 'merge');
    expect(await getSetting(a, 'language')).toBe('vi');
    const b = makeDb();
    await restoreBackup(b, file, 'merge');
    expect(await getSetting(b, 'language')).toBe('en');
  });

  it('parseBackup nhận language và từ chối giá trị lạ', async () => {
    const ok = parseBackup(JSON.stringify({ ...(await createBackup(makeDb(), 1)), language: 'en' }));
    expect(ok.ok && ok.backup.language).toBe('en');
    const bad = parseBackup(JSON.stringify({ ...(await createBackup(makeDb(), 1)), language: 'fr' }));
    expect(bad.ok).toBe(false);
  });
});

describe('sao lưu icon nút menu', () => {
  it('giữ menuIcon khi khôi phục; gộp chỉ lấy khi máy chưa chọn', async () => {
    const src = makeDb();
    await setSetting(src, 'menuIcon', 'heart');
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect(await getSetting(dst, 'menuIcon')).toBe('heart');
    const mine = makeDb();
    await setSetting(mine, 'menuIcon', 'cat');
    await restoreBackup(mine, r.backup, 'merge');
    expect(await getSetting(mine, 'menuIcon')).toBe('cat');
  });
});

describe('sao lưu mức đung đưa của cây', () => {
  it('giữ plantSway khi khôi phục; gộp chỉ lấy khi máy chưa chọn; file cũ không có vẫn đọc được', async () => {
    const src = makeDb();
    await setSetting(src, 'plantSway', 'bouncy');
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'merge');
    expect(await getSetting(dst, 'plantSway')).toBe('bouncy');
    const mine = makeDb();
    await setSetting(mine, 'plantSway', 'off');
    await restoreBackup(mine, r.backup, 'merge');
    expect(await getSetting(mine, 'plantSway')).toBe('off');
    await restoreBackup(mine, r.backup, 'replace');
    expect(await getSetting(mine, 'plantSway')).toBe('bouncy');

    const old = parseBackup(serializeBackup(await createBackup(makeDb(), 1)));
    if (!old.ok) throw new Error(old.error);
    expect(old.backup.plantSway).toBeUndefined();
    await restoreBackup(mine, old.backup, 'replace');
    expect(await getSetting(mine, 'plantSway')).toBeUndefined();
  });
});

describe('thói quen trong sao lưu', () => {
  const H = { id: 'h1', name: 'Uống nước', icon: '💧', color: 'sky' as const, weekdays: [1, 3], order: 0, startDate: '2026-10-01', createdAt: 1, updatedAt: 1 };

  it('xuất rồi khôi phục (replace) giữ thói quen, lần tick và gardenView', async () => {
    const src = makeDb();
    await src.habits.add(H);
    await src.habitChecks.add({ habitId: 'h1', date: '2026-10-05', at: 9 });
    await setSetting(src, 'gardenView', 'habits');
    const parsed = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!parsed.ok) throw new Error(parsed.error);
    const dst = makeDb();
    await restoreBackup(dst, parsed.backup, 'replace');
    expect(await dst.habits.toArray()).toEqual([H]);
    expect(await dst.habitChecks.toArray()).toEqual([{ habitId: 'h1', date: '2026-10-05', at: 9 }]);
    expect(await getSetting(dst, 'gardenView')).toBe('habits');
  });

  it('giữ các khoảng dừng của thói quen', async () => {
    const src = makeDb();
    const P = { ...H, pauses: [{ from: '2026-10-03', to: '2026-10-05' }, { from: '2026-10-07', to: null }] };
    await src.habits.add(P);
    const parsed = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!parsed.ok) throw new Error(parsed.error);
    const dst = makeDb();
    await restoreBackup(dst, parsed.backup, 'replace');
    expect(await dst.habits.toArray()).toEqual([P]);
  });

  it('file v5 không có thói quen → [] và không xoá gardenView khi gộp', async () => {
    const r = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 5, exportedAt: 1, days: [], templates: [], calendarBg: null }));
    if (!r.ok) throw new Error(r.error);
    expect(r.backup.habits).toEqual([]);
    expect(r.backup.habitChecks).toEqual([]);
    const db = makeDb();
    await setSetting(db, 'gardenView', 'habits');
    await restoreBackup(db, r.backup, 'merge');
    expect(await getSetting(db, 'gardenView')).toBe('habits');
  });

  it('gộp: thói quen mới hơn thắng, lần tick hợp lại, bỏ tick mồ côi', async () => {
    const db = makeDb();
    await db.habits.add({ ...H, name: 'Cũ', updatedAt: 1 });
    await db.habitChecks.add({ habitId: 'h1', date: '2026-10-05', at: 1 });
    const r = parseBackup(JSON.stringify({
      format: BACKUP_FORMAT, schemaVersion: 6, exportedAt: 1, days: [], templates: [], calendarBg: null,
      habits: [{ ...H, name: 'Mới', updatedAt: 5 }],
      habitChecks: [{ habitId: 'h1', date: '2026-10-07', at: 2 }, { habitId: 'ghost', date: '2026-10-07', at: 2 }],
    }));
    if (!r.ok) throw new Error(r.error);
    await restoreBackup(db, r.backup, 'merge');
    expect((await db.habits.get('h1'))!.name).toBe('Mới');
    expect((await db.habitChecks.toArray()).map((c) => c.date).sort()).toEqual(['2026-10-05', '2026-10-07']);
    expect(await db.habitChecks.where('habitId').equals('ghost').count()).toBe(0);
  });

  it('replace bỏ tick mồ côi trong file', async () => {
    const r = parseBackup(JSON.stringify({
      format: BACKUP_FORMAT, schemaVersion: 6, exportedAt: 1, days: [], templates: [], calendarBg: null,
      habits: [], habitChecks: [{ habitId: 'ghost', date: '2026-10-07', at: 2 }],
    }));
    if (!r.ok) throw new Error(r.error);
    const db = makeDb();
    await restoreBackup(db, r.backup, 'replace');
    expect(await db.habitChecks.count()).toBe(0);
  });

  it('thói quen sai màu → file hỏng', () => {
    const r = parseBackup(JSON.stringify({
      format: BACKUP_FORMAT, schemaVersion: 6, exportedAt: 1, days: [], templates: [], calendarBg: null, habits: [{ ...H, color: 'neon' }],
    }));
    expect(r.ok).toBe(false);
  });
});

describe('sao lưu công tắc hiện thói quen ở Hôm nay', () => {
  it('giữ showHabitStrip khi khôi phục (thay thế và gộp)', async () => {
    const src = makeDb();
    await setSetting(src, 'showHabitStrip', false);
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    const dst = makeDb();
    await restoreBackup(dst, r.backup, 'replace');
    expect(await getSetting(dst, 'showHabitStrip')).toBe(false);
    const dst2 = makeDb();
    await restoreBackup(dst2, r.backup, 'merge');
    expect(await getSetting(dst2, 'showHabitStrip')).toBe(false);
  });
});

describe('sao lưu loài cây đã mở khoá', () => {
  async function backupWith(ids: string[]) {
    const src = makeDb();
    await setSetting(src, 'unlockedPlants', ids);
    const r = parseBackup(serializeBackup(await createBackup(src, 1)));
    if (!r.ok) throw new Error(r.error);
    return r.backup;
  }

  it('xuất ra file', async () => {
    expect((await backupWith(['tomato'])).unlockedPlants).toEqual(['tomato']);
  });

  it('thay thế: lấy đúng danh sách trong file (file không có thì xoá)', async () => {
    const dst = makeDb();
    await setSetting(dst, 'unlockedPlants', ['daisy']);
    await restoreBackup(dst, await backupWith(['tomato']), 'replace');
    expect(await getSetting(dst, 'unlockedPlants')).toEqual(['tomato']);
    await restoreBackup(dst, await createBackup(makeDb(), 1), 'replace');
    expect(await getSetting(dst, 'unlockedPlants')).toBeUndefined();
  });

  it('gộp: hợp hai danh sách, không trùng; file không có thì giữ của máy', async () => {
    const dst = makeDb();
    await setSetting(dst, 'unlockedPlants', ['daisy', 'tomato']);
    await restoreBackup(dst, await backupWith(['tomato', 'strawberry']), 'merge');
    expect(await getSetting(dst, 'unlockedPlants')).toEqual(['daisy', 'tomato', 'strawberry']);
    await restoreBackup(dst, await createBackup(makeDb(), 1), 'merge');
    expect(await getSetting(dst, 'unlockedPlants')).toEqual(['daisy', 'tomato', 'strawberry']);
  });
});

describe('thời tiết trong sao lưu', () => {
  const place = { name: 'Đà Nẵng', region: 'Đà Nẵng', country: 'Việt Nam', lat: 16.07, lon: 108.22 };
  const other = { ...place, name: 'Huế', lat: 16.46, lon: 107.59 };

  async function exported() {
    const src = makeDb();
    await setSetting(src, 'weatherPlace', place);
    await setSetting(src, 'showWeather', false);
    await setSetting(src, 'weatherNow', { lat: 16.07, lon: 108.22, kind: 'rain', at: 1 });
    const parsed = parseBackup(serializeBackup(await createBackup(src, 2)));
    if (!parsed.ok) throw new Error(parsed.error);
    return parsed.backup;
  }

  it('giữ thành phố và công tắc, không sao lưu bộ nhớ đệm', async () => {
    const backup = await exported();
    expect(backup).not.toHaveProperty('weatherNow');
    const dst = makeDb();
    await restoreBackup(dst, backup, 'replace');
    expect(await getSetting(dst, 'weatherPlace')).toEqual(place);
    expect(await getSetting(dst, 'showWeather')).toBe(false);
  });

  it('gộp: máy đã chọn thành phố thì giữ; chưa chọn thì lấy từ file', async () => {
    const backup = await exported();
    const mine = makeDb();
    await setSetting(mine, 'weatherPlace', other);
    await restoreBackup(mine, backup, 'merge');
    expect(await getSetting(mine, 'weatherPlace')).toEqual(other);
    const empty = makeDb();
    await restoreBackup(empty, backup, 'merge');
    expect(await getSetting(empty, 'weatherPlace')).toEqual(place);
  });

  it('thay thế bằng file không có thành phố thì bỏ thành phố', async () => {
    const dst = makeDb();
    await setSetting(dst, 'weatherPlace', place);
    const empty = await createBackup(makeDb(), 1);
    await restoreBackup(dst, empty, 'replace');
    expect(await getSetting(dst, 'weatherPlace')).toBeUndefined();
  });
});

describe('sao lưu kiểu trời tự chọn', () => {
  it('thay thế theo file; gộp chỉ lấy khi máy chưa chọn; kiểu lạ thì báo lỗi', async () => {
    const src = makeDb();
    await setSetting(src, 'weatherChoice', 'fog');
    const text = serializeBackup(await createBackup(src, 1));
    const r = parseBackup(text);
    if (!r.ok) throw new Error(r.error);
    const mine = makeDb();
    await restoreBackup(mine, r.backup, 'merge');
    expect(await getSetting(mine, 'weatherChoice')).toBe('fog');
    await setSetting(mine, 'weatherChoice', 'windy');
    await restoreBackup(mine, r.backup, 'merge');
    expect(await getSetting(mine, 'weatherChoice')).toBe('windy');
    await restoreBackup(mine, r.backup, 'replace');
    expect(await getSetting(mine, 'weatherChoice')).toBe('fog');
    const old = parseBackup(serializeBackup(await createBackup(makeDb(), 1)));
    if (!old.ok) throw new Error(old.error);
    await restoreBackup(mine, old.backup, 'replace');
    expect(await getSetting(mine, 'weatherChoice')).toBeUndefined();
    expect(parseBackup(text.replace('"fog"', '"lava"')).ok).toBe(false);
  });
});
