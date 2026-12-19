import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { handleBack } from '../../../src/app/back';
import { CATALOG } from '../../../src/content/catalog';
import { CalendarScreen } from '../../../src/screens/CalendarScreen';
import { setSetting } from '../../../src/db/settings';
import { makeDay, makeDeps, renderWithDeps } from '../helpers';

const TODAY = '2026-10-15', YESTERDAY = '2026-10-14', BEFORE = '2026-10-13';

async function setup(withYesterday = true) {
  const { deps, clock } = makeDeps(new Date(2026, 9, 15, 10, 0), CATALOG);
  const todos = [{ id: 'a', text: 'Đọc sách', done: false, doneAt: null, order: 0, period: 'morning' as const }];
  await deps.db.days.bulkPut([BEFORE, ...(withYesterday ? [YESTERDAY] : []), TODAY].map((date) => makeDay({ date, todos, greetedAt: 1 })));
  await deps.db.habits.put({ id: 'h', name: 'Uống nước', icon: '💧', color: 'sky', weekdays: [0, 1, 2, 3, 4, 5, 6], order: 0, startDate: '2026-10-01', createdAt: 0, updatedAt: 0 });
  const user = userEvent.setup();
  renderWithDeps(<CalendarScreen />, deps);
  const cell = await screen.findByTestId(`day-${YESTERDAY}`);
  await waitFor(() => expect(cell).toHaveAttribute('data-status', withYesterday ? 'plant' : 'missed'));
  await user.click(cell);
  const view = await screen.findByTestId('yesterday');
  const day = async (d: string) => deps.db.days.get(d);
  return { deps, clock, user, view, day };
}

describe('màn hôm qua', () => {
  it('sửa được việc, mục tiêu, ghi chú, thói quen; hôm nay không đổi', async () => {
    const { deps, user, view, day } = await setup();
    const today = await day(TODAY);
    await user.click(await within(view).findByRole('checkbox', { name: 'Hoàn thành: Đọc sách' }));
    await waitFor(async () => expect((await day(YESTERDAY))!.finalStage).toBe('bloom'));
    await user.click(within(view).getByRole('button', { name: 'Thêm việc buổi Tối' }));
    await user.type(within(view).getByLabelText('Việc mới buổi Tối'), 'Rửa bát{Enter}');
    await user.type(within(view).getByLabelText('Mục tiêu ngày này'), 'Gọn gàng{Enter}');
    await user.click(await within(view).findByRole('switch', { name: 'Thói quen: Uống nước' }));
    await user.click(within(view).getByRole('button', { name: 'Ghi chú' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ghi chú hôm qua' });
    await user.type(within(dialog).getByRole('textbox'), 'vui');
    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    await waitFor(async () => {
      const d = (await day(YESTERDAY))!;
      expect(d).toMatchObject({ title: 'Gọn gàng', note: 'vui' });
      expect(d.todos.map((t) => t.text)).toEqual(['Đọc sách', 'Rửa bát']);
      expect(d.bugId).toBeTruthy();
    });
    expect((await deps.db.habitChecks.toArray()).map((c) => c.date)).toEqual([YESTERDAY]);
    expect(await day(TODAY)).toEqual(today);
  });

  it('tắt dải thói quen ở Hôm nay thì hôm qua vẫn tick được thói quen', async () => {
    const { deps, view } = await setup();
    await setSetting(deps.db, 'showHabitStrip', false);
    await act(() => new Promise<void>((r) => { setTimeout(r, 100); }));
    expect(await within(view).findByRole('switch', { name: 'Thói quen: Uống nước' })).toBeInTheDocument();
  });

  it('bật ngày nghỉ rồi thức dậy', async () => {
    const { user, view, day } = await setup();
    await user.click(await within(view).findByRole('button', { name: 'Ngày tiết kiệm năng lượng' }));
    expect(await within(view).findByTestId('rest-message')).toHaveTextContent('Hôm qua');
    expect((await day(YESTERDAY))!.isRestDay).toBe(true);
    await user.click(within(view).getByRole('button', { name: 'Thức dậy' }));
    expect(await within(view).findByText('Đọc sách')).toBeInTheDocument();
  });

  it('quên mở app: chỉ xem thì không tạo gì, bấm bù mới tạo', async () => {
    const { user, view, day } = await setup(false);
    const button = await within(view).findByRole('button', { name: 'Bù ngày hôm qua' });
    expect(within(view).getByTestId('plant-scene')).toHaveAttribute('data-mode', 'wilted');
    expect(await day(YESTERDAY)).toBeUndefined();
    await user.click(button);
    expect(await within(view).findByTestId('todo-section-morning')).toBeInTheDocument();
    expect(await day(YESTERDAY)).toBeDefined();
  });

  it('nút quay lại và Back Android về lịch', async () => {
    const { user, view } = await setup();
    await user.click(within(view).getByRole('button', { name: 'Quay lại Lịch' }));
    await user.click(await screen.findByTestId(`day-${YESTERDAY}`));
    await screen.findByTestId('yesterday');
    act(() => { handleBack(); });
    expect(await screen.findByTestId('calendar-card')).toBeInTheDocument();
  });

  it('qua 4:00 thì tự đóng', async () => {
    const { clock } = await setup();
    clock.current = new Date(2026, 9, 16, 4, 0);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(await screen.findByTestId('calendar-card')).toBeInTheDocument();
    expect(screen.queryByTestId('yesterday')).not.toBeInTheDocument();
  });

  it('hôm kia vẫn chỉ xem trong bảng chi tiết', async () => {
    const { user, view } = await setup();
    await user.click(within(view).getByRole('button', { name: 'Quay lại Lịch' }));
    await user.click(await screen.findByTestId(`day-${BEFORE}`));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
