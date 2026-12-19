import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { CATALOG } from '../../../src/content/catalog';
import { makeDay, makeDeps, renderWithDeps } from '../helpers';

const capture = vi.hoisted(() => vi.fn());
const share = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../../../src/utils/screenshot', () => ({ captureScreen: capture }));
vi.mock('../../../src/db/share', () => ({ shareOrDownload: share }));

const wait = (ms: number) => act(() => new Promise<void>((r) => { setTimeout(r, ms); }));

async function openMenu() {
  const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
  await deps.db.days.put(makeDay({ date: '2026-10-02', greetedAt: 1 }));
  renderWithDeps(<App />, deps);
  await screen.findByTestId('calendar-card');
  fireEvent.click(screen.getByRole('button', { name: 'Mở menu' }));
}
const tab = (name: string) => screen.getByRole('button', { name });
async function hold(ms = 600) {
  const button = tab('Lịch');
  fireEvent.pointerDown(button, { clientX: 10, clientY: 10 });
  await wait(ms);
  fireEvent.pointerUp(button);
  fireEvent.click(button);
}
const dialog = () => screen.queryByRole('dialog', { name: 'Chia sẻ tờ lịch' });

describe('giữ nút Lịch để chia sẻ', () => {
  beforeEach(() => {
    capture.mockReset().mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
    share.mockClear();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });

  // cú chạm mới gỡ bộ nuốt click còn treo của ca vừa xong
  afterEach(() => { fireEvent.pointerDown(window); });

  it('mở bảng, chụp sau khi menu đã đóng, gửi đúng file', async () => {
    let menuGone = false;
    capture.mockImplementation(async () => {
      menuGone = !document.querySelector('#fnav-tabs');
      return new Blob(['png'], { type: 'image/png' });
    });
    await openMenu();
    await hold();
    expect(await screen.findByRole('img', { name: 'Ảnh tờ lịch' }, { timeout: 3000 })).toHaveAttribute('src', 'blob:x');
    expect(menuGone).toBe(true);
    expect(capture).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(document.body); // cú chạm mới
    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const file = (share.mock.calls[0] as unknown as [File])[0];
    expect([file.name, file.type]).toEqual(['garden-2026-10.png', 'image/png']);
  });

  it('tên tháng chỉ là chữ, không có nút chia sẻ', async () => {
    await openMenu();
    expect(screen.queryByRole('button', { name: 'Chia sẻ lịch' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tháng 10, 2026' })).toBeInTheDocument();
  });

  it('giữ từ tab khác: về Lịch, mở bảng; lần sau vào Lịch không tự mở lại', async () => {
    await openMenu();
    fireEvent.click(tab('Cài đặt'));
    await hold();
    expect(screen.getByTestId('calendar-card')).toBeInTheDocument();
    expect(dialog()).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    await waitFor(() => expect(dialog()).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Mở menu' }));
    fireEvent.click(tab('Cài đặt'));
    fireEvent.click(tab('Lịch'));
    await wait(100);
    expect(dialog()).not.toBeInTheDocument();
  });

  it('giữ khi đang mở ngày tương lai: về lưới lịch rồi mở bảng', async () => {
    await openMenu();
    fireEvent.click(screen.getByTestId('day-2026-10-20'));
    await screen.findByTestId('future-day');
    await hold();
    expect(screen.getByTestId('calendar-card')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'Ảnh tờ lịch' }, { timeout: 3000 })).toBeInTheDocument();
  });

  it('click muộn sau khi thả tay không đóng bảng', async () => {
    await openMenu();
    fireEvent.pointerDown(tab('Lịch'), { clientX: 10, clientY: 10 });
    await wait(600);
    fireEvent.pointerUp(window);
    fireEvent.click(document.querySelector('.sheet__backdrop')!);
    await wait(100);
    expect(dialog()).toBeInTheDocument();
  });

  it('chạm nhanh thì chỉ chuyển tab', async () => {
    await openMenu();
    fireEvent.click(tab('Cài đặt'));
    await hold(200);
    expect(screen.getByTestId('calendar-card')).toBeInTheDocument();
    await wait(500);
    expect(dialog()).not.toBeInTheDocument();
  });

  it('di tay ra xa thì không chia sẻ', async () => {
    await openMenu();
    fireEvent.pointerDown(tab('Lịch'), { clientX: 10, clientY: 10 });
    fireEvent.pointerMove(tab('Lịch'), { clientX: 40, clientY: 10 });
    await wait(600);
    expect(dialog()).not.toBeInTheDocument();
  });

  it('tạo ảnh lỗi thì báo, không có nút gửi', async () => {
    capture.mockReset().mockRejectedValue(new Error('boom'));
    await openMenu();
    await hold();
    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent('Không tạo được ảnh');
    expect(screen.queryByRole('button', { name: 'Chia sẻ' })).not.toBeInTheDocument();
  });
});
