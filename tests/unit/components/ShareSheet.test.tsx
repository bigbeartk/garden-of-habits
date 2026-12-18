import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { CalendarScreen } from '../../../src/screens/CalendarScreen';
import { makeDeps, renderWithDeps } from '../helpers';

const render = vi.hoisted(() => vi.fn());
const share = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../../../src/utils/screenshot', () => ({ captureScreen: render }));
vi.mock('../../../src/db/share', () => ({ shareOrDownload: share }));

describe('chia sẻ tờ lịch', () => {
  beforeEach(() => {
    render.mockReset();
    share.mockClear();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });

  it('mở bảng xem trước, bấm Chia sẻ thì gửi đúng file', async () => {
    render.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
    renderWithDeps(<CalendarScreen />, makeDeps().deps);
    fireEvent.click(await screen.findByRole('button', { name: 'Chia sẻ lịch' }));
    expect(await screen.findByRole('img', { name: 'Ảnh tờ lịch' })).toHaveAttribute('src', 'blob:x');
    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const file = (share.mock.calls[0] as unknown as [File])[0];
    expect([file.name, file.type]).toEqual(['garden-2026-10.png', 'image/png']);
  });

  it('mở bằng cách chạm tên tháng; chân lịch không còn nút chia sẻ', async () => {
    render.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
    renderWithDeps(<CalendarScreen />, makeDeps().deps);
    const button = await screen.findByRole('button', { name: 'Chia sẻ lịch' });
    expect(screen.getByTestId('calendar-head')).toContainElement(button);
    expect(screen.getByRole('heading', { name: 'Tháng 10, 2026' })).toBeInTheDocument();
  });

  it('tạo ảnh lỗi thì báo, không có nút gửi', async () => {
    render.mockRejectedValue(new Error('boom'));
    renderWithDeps(<CalendarScreen />, makeDeps().deps);
    fireEvent.click(await screen.findByRole('button', { name: 'Chia sẻ lịch' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tạo được ảnh');
    expect(screen.queryByRole('button', { name: 'Chia sẻ' })).not.toBeInTheDocument();
  });
});
