import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { App } from '../../../src/app/App';
import { handleBack } from '../../../src/app/back';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { CATALOG } from '../../../src/content/catalog';
import { ensureToday, markGreeted } from '../../../src/domain/dayService';
import { CalendarScreen } from '../../../src/screens/CalendarScreen';
import { SettingsScreen } from '../../../src/screens/SettingsScreen';
import { makeDeps, renderWithDeps } from '../helpers';

const back = () => act(() => { handleBack(); });

describe('nút Back của Android', () => {
  it('đóng bảng (BottomSheet) đang mở', () => {
    const onClose = vi.fn();
    const { unmount } = render(<BottomSheet open title="Ghi chú" onClose={onClose}><p>x</p></BottomSheet>);
    back();
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    expect(handleBack()).toBe(false);
  });

  it('ở tab khác Lịch thì về Lịch; đang ở Lịch thì không còn gì để lùi (thoát app)', async () => {
    const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
    renderWithDeps(<App />, deps); // lần đầu trong ngày: tự sang tab Hôm nay
    expect(await screen.findByTestId('speech-bubble')).toBeInTheDocument();
    back();
    expect(await screen.findByTestId('calendar-card')).toBeInTheDocument();
    expect(handleBack()).toBe(false);
  });

  it('menu nổi đang mở thì Back thu menu lại trước', async () => {
    const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
    await markGreeted(deps, (await ensureToday(deps)).date);
    renderWithDeps(<App />, deps);
    const toggle = await screen.findByRole('button', { name: 'Mở menu' });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    back();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('calendar-card')).toBeInTheDocument();
  });

  it('ngày tương lai → quay lại lưới Lịch', async () => {
    const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
    const user = userEvent.setup();
    renderWithDeps(<CalendarScreen />, deps);
    await user.click(await screen.findByTestId('day-2026-10-10'));
    expect(await screen.findByTestId('future-day')).toBeInTheDocument();
    back();
    expect(await screen.findByTestId('calendar-card')).toBeInTheDocument();
  });

  it('màn Mẫu → quay lại Cài đặt', async () => {
    const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
    const user = userEvent.setup();
    renderWithDeps(<SettingsScreen />, deps);
    await user.click(await screen.findByRole('button', { name: 'Quản lý mẫu' }));
    expect(await screen.findByRole('button', { name: 'Quay lại Cài đặt' })).toBeInTheDocument();
    back();
    expect(await screen.findByRole('button', { name: '💾 Sao lưu dữ liệu' })).toBeInTheDocument();
  });

  it('đang soạn mẫu → huỷ soạn, vẫn ở màn Mẫu', async () => {
    const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
    const user = userEvent.setup();
    renderWithDeps(<SettingsScreen />, deps);
    await user.click(await screen.findByRole('button', { name: 'Quản lý mẫu' }));
    await user.click(await screen.findByRole('button', { name: '＋ Mẫu mới' }));
    expect(await screen.findByLabelText('Tên mẫu')).toBeInTheDocument();
    back();
    expect(screen.queryByLabelText('Tên mẫu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quay lại Cài đặt' })).toBeInTheDocument();
  });
});

describe('nút Back trong PWA Android (cử chỉ Back = popstate)', () => {
  const pop = () => act(() => { window.dispatchEvent(new PopStateEvent('popstate', { state: null })); });
  beforeEach(() => {
    history.replaceState(null, '');
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/131.0 Mobile', configurable: true });
  });
  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).userAgent;
    vi.restoreAllMocks();
  });

  it('Back đóng bảng trước, rồi về Lịch, ở Lịch thì rời trang', async () => {
    const backSpy = vi.spyOn(history, 'back').mockImplementation(() => {});
    const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
    const user = userEvent.setup();
    renderWithDeps(<App />, deps); // lần đầu trong ngày: tự sang tab Hôm nay
    await user.click(await screen.findByRole('button', { name: 'Ghi chú' }, { timeout: 5000 }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    pop();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByTestId('calendar-card')).not.toBeInTheDocument(); // vẫn ở Hôm nay
    expect(backSpy).not.toHaveBeenCalled();
    pop();
    expect(await screen.findByTestId('calendar-card', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(backSpy).not.toHaveBeenCalled();
    pop();
    expect(backSpy).toHaveBeenCalledTimes(1);
  });

  it('đóng bảng bằng nút X rồi Back: về Lịch, không rời trang', async () => {
    const backSpy = vi.spyOn(history, 'back').mockImplementation(() => {});
    const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
    const user = userEvent.setup();
    renderWithDeps(<App />, deps);
    await user.click(await screen.findByRole('button', { name: 'Ghi chú' }, { timeout: 5000 }));
    await user.click(await screen.findByRole('button', { name: 'Đóng' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    pop();
    expect(await screen.findByTestId('calendar-card', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(backSpy).not.toHaveBeenCalled();
    expect(history.state).toEqual({ goh: 'back' });
  });

  it('Back ở Lịch không rời được trang (PWA đã cài) → mở bảng → Back vẫn đóng bảng, không thoát app', async () => {
    const backSpy = vi.spyOn(history, 'back').mockImplementation(() => {});
    const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
    const user = userEvent.setup();
    renderWithDeps(<App />, deps);
    await screen.findByRole('button', { name: 'Ghi chú' }, { timeout: 5000 });
    const popReal = () => { history.replaceState(null, ''); pop(); }; // như Back thật: rời mục lính gác
    popReal(); // Hôm nay → Lịch
    expect(await screen.findByTestId('calendar-card', {}, { timeout: 5000 })).toBeInTheDocument();
    popReal(); // Lịch, hết lớp → exitApp, nhưng history.back() không đi đâu được
    expect(backSpy).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Mở menu' }));
    await user.click(screen.getByRole('button', { name: 'Hôm nay' }));
    await user.click(await screen.findByRole('button', { name: 'Ghi chú' }, { timeout: 5000 }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    // máy thật: thiếu lính gác thì Back đóng luôn PWA, không có popstate nào
    expect(history.state).toEqual({ goh: 'back' });
    popReal();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(backSpy).toHaveBeenCalledTimes(1); // không thoát
  });
});
