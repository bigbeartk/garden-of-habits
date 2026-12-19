import { describe, expect, it } from 'vitest';
import {
  LockedDayError, addTodo, changePlant, changePot, deleteTodo, editTodo, ensureToday, makeUpYesterday, moveTodo, setDaySpeech, setRestDay, setTitle, toggleTodo,
} from '../../../src/domain/dayService';
import { BUGS } from '../../../src/content/bugs';
import { ensureDayBug, toggleHabit } from '../../../src/domain/habitService';
import { addPlanned, setPlannedGoal } from '../../../src/domain/plannedService';
import { listUnlockedStyles } from '../../../src/domain/styleUnlocks';
import type { Reminder, Todo } from '../../../src/domain/types';
import { makeDay, makeDeps } from '../helpers';

const TODAY = '2026-10-10', YESTERDAY = '2026-10-09', BEFORE = '2026-10-08';
const todo = (id: string, extra: Partial<Todo> = {}): Todo => ({ id, text: id, done: false, doneAt: null, order: 0, period: 'morning', ...extra });

async function setup() {
  const { deps, clock } = makeDeps(new Date(2026, 9, 10, 10, 0));
  await deps.db.days.bulkPut([BEFORE, YESTERDAY, TODAY].map((date) => makeDay({ date, greetedAt: 1, todos: [todo('a'), todo('b', { order: 1 })] })));
  const day = async (d: string) => (await deps.db.days.get(d))!;
  return { deps, clock, day };
}

describe('sửa ngày hôm qua', () => {
  it('mọi thao tác chạy được và cây tính lại; hôm nay không đổi', async () => {
    const { deps, day } = await setup();
    const before = await day(TODAY);
    expect((await toggleTodo(deps, YESTERDAY, 'a')).day.finalStage).toBe('bud');
    expect((await addTodo(deps, YESTERDAY, 'c', 'evening')).todos).toHaveLength(3);
    await editTodo(deps, YESTERDAY, 'b', 'B2');
    await moveTodo(deps, YESTERDAY, 'b', 'evening', 0);
    const c = (await day(YESTERDAY)).todos.find((t) => t.text === 'c')!;
    await deleteTodo(deps, YESTERDAY, c.id);
    await setTitle(deps, YESTERDAY, 'Dọn nhà');
    await changePlant(deps, YESTERDAY, 'corn');
    await changePot(deps, YESTERDAY, 'terracotta');
    await setRestDay(deps, YESTERDAY, true);
    expect(await day(YESTERDAY)).toMatchObject({ title: 'Dọn nhà', plantId: 'corn', potId: 'terracotta', isRestDay: true, finalStage: 'bud' });
    expect((await day(YESTERDAY)).todos.map((t) => [t.text, t.period])).toEqual([['a', 'morning'], ['B2', 'evening']]);
    expect(await day(TODAY)).toEqual(before);
  });

  it('hôm kia bị khoá; lời cây nói chỉ sửa được hôm nay', async () => {
    const { deps } = await setup();
    await expect(toggleTodo(deps, BEFORE, 'a')).rejects.toBeInstanceOf(LockedDayError);
    await expect(setTitle(deps, BEFORE, 'x')).rejects.toBeInstanceOf(LockedDayError);
    await expect(setDaySpeech(deps, YESTERDAY, 'x')).rejects.toBeInstanceOf(LockedDayError);
  });

  it('theo mốc 4:00', async () => {
    const { deps, clock } = await setup();
    clock.current = new Date(2026, 9, 11, 3, 0); // vẫn là ngày 10
    await toggleTodo(deps, YESTERDAY, 'a');
    clock.current = new Date(2026, 9, 11, 4, 0);
    await expect(toggleTodo(deps, YESTERDAY, 'a')).rejects.toBeInstanceOf(LockedDayError);
  });

  it('bỏ tick ngày ra hoa thứ 10: dáng đã mở vẫn giữ', async () => {
    const { deps } = await setup();
    await deps.db.days.bulkPut(Array.from({ length: 9 }, (_, i) => makeDay({ date: `2026-09-0${i + 1}`, finalStage: 'bloom' })));
    await deps.db.days.put(makeDay({ date: YESTERDAY, finalStage: 'bloom', todos: [todo('a', { done: true, doneAt: 1 })] }));
    expect(await listUnlockedStyles(deps)).toContain('sunflower|mini');
    await toggleTodo(deps, YESTERDAY, 'a');
    expect(await listUnlockedStyles(deps)).toContain('sunflower|mini');
  });
});

describe('việc nhắc ở hôm qua', () => {
  const reminder: Reminder = { id: 'r', text: 'Gọi mẹ', autoToday: true, doneAt: null, createdAt: 1, updatedAt: 1 };
  async function withReminder(todayDone = false) {
    const s = await setup();
    await s.deps.db.reminders.put({ ...reminder, doneAt: todayDone ? 5 : null });
    await s.deps.db.days.put(makeDay({ date: YESTERDAY, todos: [todo('y', { reminderId: 'r', text: 'Gọi mẹ' })] }));
    await s.deps.db.days.put(makeDay({ date: TODAY, finalStage: 'bud', todos: [todo('a', { done: true, doneAt: 1 }), todo('t', { order: 1, reminderId: 'r', text: 'Gọi mẹ', done: todayDone, doneAt: todayDone ? 5 : null })] }));
    return { ...s, r: async () => (await s.deps.db.reminders.get('r'))! };
  }

  it('tick thì gỡ bản chưa xong hôm nay, bỏ tick thì có lại đúng một lần', async () => {
    const { deps, day, r } = await withReminder();
    await toggleTodo(deps, YESTERDAY, 'y');
    expect((await r()).doneAt).not.toBeNull();
    expect((await day(TODAY)).todos.map((t) => t.id)).toEqual(['a']);
    expect((await day(TODAY)).finalStage).toBe('bloom');
    await toggleTodo(deps, YESTERDAY, 'y');
    expect((await r()).doneAt).toBeNull();
    expect((await day(TODAY)).todos.filter((t) => t.reminderId === 'r')).toHaveLength(1);
    expect((await day(TODAY)).finalStage).toBe('bud');
  });

  it('bản hôm nay đã xong thì giữ nguyên', async () => {
    const { deps, day, r } = await withReminder(true);
    const before = await day(TODAY);
    await toggleTodo(deps, YESTERDAY, 'y');
    await toggleTodo(deps, YESTERDAY, 'y');
    expect((await day(TODAY)).todos).toEqual(before.todos);
    expect((await r()).doneAt).not.toBeNull();
  });

  it('sửa chữ hoặc xoá ở hôm qua không đổi việc nhắc', async () => {
    const { deps, r } = await withReminder();
    await editTodo(deps, YESTERDAY, 'y', 'Khác');
    await deleteTodo(deps, YESTERDAY, 'y');
    expect(await r()).toEqual(reminder);
  });
});

it('thói quen: tick hôm qua, bốc côn trùng cho hôm qua; hôm kia bị khoá', async () => {
  const { deps, day } = await setup();
  await deps.db.habits.put({ id: 'h', name: 'Nước', icon: '💧', color: 'sky', weekdays: [0, 1, 2, 3, 4, 5, 6], order: 0, startDate: '2026-10-01', createdAt: 0, updatedAt: 0 });
  expect(await toggleHabit(deps, 'h', YESTERDAY)).toBe(true);
  expect((await deps.db.habitChecks.toArray()).map((c) => c.date)).toEqual([YESTERDAY]);
  const bug = await ensureDayBug(deps, YESTERDAY, BUGS);
  expect(bug).not.toBeNull();
  expect((await day(YESTERDAY)).bugId).toBe(bug);
  await expect(toggleHabit(deps, 'h', BEFORE)).rejects.toBeInstanceOf(LockedDayError);
});

describe('bù ngày hôm qua', () => {
  it('nạp mẫu đúng thứ của hôm qua, việc và mục tiêu đã lên lịch; không thêm việc nhắc; gọi lại không tạo lại', async () => {
    const { deps, clock } = makeDeps(new Date(2026, 9, 7, 10, 0));
    await ensureToday(deps);
    await addPlanned(deps, YESTERDAY, 'Khám răng', 'evening');
    await setPlannedGoal(deps, YESTERDAY, 'Khoẻ');
    const item = (text: string) => [{ text, period: 'morning' as const }];
    await deps.db.templates.bulkPut([
      { id: 'd', name: 'd', items: item('Mặc định'), isDefault: true, createdAt: 1, updatedAt: 1 },
      { id: 'fri', name: 'f', items: item('Thứ sáu'), isDefault: false, weekdays: [5], createdAt: 2, updatedAt: 2 },
      { id: 'sat', name: 's', items: item('Thứ bảy'), isDefault: false, weekdays: [6], createdAt: 3, updatedAt: 3 },
    ]);
    await deps.db.reminders.put({ id: 'r', text: 'Nhắc', autoToday: true, doneAt: null, createdAt: 1, updatedAt: 1 });
    clock.current = new Date(2026, 9, 10, 10, 0); // thứ Bảy
    const made = await makeUpYesterday(deps);
    expect(made).toMatchObject({ date: YESTERDAY, title: 'Khoẻ' });
    expect(made.greetedAt).not.toBeNull();
    expect(made.todos.map((t) => t.text)).toEqual(['Mặc định', 'Thứ sáu', 'Khám răng']);
    expect(await deps.db.planned.count()).toBe(0);
    expect(await deps.db.plannedGoals.count()).toBe(0);
    expect(await makeUpYesterday(deps)).toEqual(made);
  });

  it('chưa dùng app trước hôm qua thì không bù được', async () => {
    const { deps } = makeDeps();
    await ensureToday(deps);
    await expect(makeUpYesterday(deps)).rejects.toBeInstanceOf(LockedDayError);
  });
});
