import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { WeatherCard } from '../../../src/components/WeatherCard';
import { getSetting, setSetting } from '../../../src/db/settings';
import { makeDeps, renderWithDeps } from '../helpers';

const hit = (name: string, latitude: number) => ({ name, admin1: 'Vùng', country: 'Việt Nam', latitude, longitude: 1 });
const ok = (results: unknown[]) => ({ ok: true, json: async () => ({ results }) }) as Response;

async function search(q: string) {
  fireEvent.click(await screen.findByRole('button', { name: /Chọn thành phố|Đổi thành phố/ }));
  fireEvent.change(screen.getByRole('searchbox', { name: 'Tên thành phố' }), { target: { value: q } });
  fireEvent.click(screen.getByRole('button', { name: 'Tìm' }));
}

describe('thẻ Thời tiết', () => {
  it('tìm, chọn, rồi bỏ chọn thành phố', async () => {
    const { deps } = makeDeps();
    deps.fetch = vi.fn(async () => ok([hit('Huế', 16)]));
    renderWithDeps(<WeatherCard />, deps);
    expect(await screen.findByText('Chưa chọn thành phố')).toBeInTheDocument();
    await search('Huế');
    fireEvent.click(await screen.findByRole('button', { name: /Huế/ }));
    await waitFor(async () => expect((await getSetting(deps.db, 'weatherPlace'))?.name).toBe('Huế'));
    expect(await screen.findByText('Huế, Vùng, Việt Nam')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn' }));
    await waitFor(async () => expect(await getSetting(deps.db, 'weatherPlace')).toBeUndefined());
  });

  it('không thấy và lỗi mạng đều báo rõ', async () => {
    const { deps } = makeDeps();
    deps.fetch = vi.fn(async () => ok([]));
    renderWithDeps(<WeatherCard />, deps);
    await search('zzz');
    expect(await screen.findByText('Không tìm thấy thành phố nào.')).toBeInTheDocument();
    deps.fetch = vi.fn(() => Promise.reject(new Error('offline')));
    fireEvent.click(screen.getByRole('button', { name: 'Tìm' }));
    expect(await screen.findByText('Không tìm được. Kiểm tra mạng rồi thử lại nhé.')).toBeInTheDocument();
  });

  it('kết quả cũ về muộn không đè kết quả mới', async () => {
    const { deps } = makeDeps();
    let finishOld!: (r: Response) => void;
    deps.fetch = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>((r) => { finishOld = r; }))
      .mockImplementationOnce(async () => ok([hit('Mới', 2)]));
    renderWithDeps(<WeatherCard />, deps);
    await search('cũ');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'mới' } });
    fireEvent.submit(screen.getByRole('searchbox').closest('form')!);
    await screen.findByRole('button', { name: /Mới/ });
    await act(async () => finishOld(ok([hit('Cũ', 1)])));
    expect(screen.queryByRole('button', { name: /^Cũ/ })).not.toBeInTheDocument();
  });

  it('công tắc ghi showWeather', async () => {
    const { deps } = makeDeps();
    await setSetting(deps.db, 'showWeather', true);
    renderWithDeps(<WeatherCard />, deps);
    fireEvent.click(await screen.findByRole('switch', { name: 'Hiệu ứng thời tiết' }));
    await waitFor(async () => expect(await getSetting(deps.db, 'showWeather')).toBe(false));
  });

  it('chọn một kiểu trời: lưu lại và bật hiệu ứng, không cần thành phố', async () => {
    const { deps } = makeDeps();
    await setSetting(deps.db, 'showWeather', false);
    renderWithDeps(<WeatherCard />, deps);
    const group = await screen.findByRole('radiogroup', { name: 'Chọn thời tiết' });
    expect(within(group).getAllByRole('radio')).toHaveLength(9);
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Theo khu vực' })).toBeChecked());
    fireEvent.click(within(group).getByRole('radio', { name: 'Sương mù' }));
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Sương mù' })).toBeChecked());
    expect(await getSetting(deps.db, 'weatherChoice')).toBe('fog');
    expect(await getSetting(deps.db, 'showWeather')).toBe(true);
  });

  it('chọn Theo khu vực khi chưa có thành phố thì mở bảng thành phố; chọn thành phố thì về theo khu vực', async () => {
    const { deps } = makeDeps();
    deps.fetch = vi.fn(async () => ok([hit('Huế', 16)]));
    await setSetting(deps.db, 'weatherChoice', 'rain');
    renderWithDeps(<WeatherCard />, deps);
    fireEvent.click(await screen.findByRole('radio', { name: 'Theo khu vực' }));
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Tên thành phố' }), { target: { value: 'Huế' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm' }));
    await setSetting(deps.db, 'weatherChoice', 'rain');
    fireEvent.click(await screen.findByRole('button', { name: /Huế/ }));
    await waitFor(async () => expect(await getSetting(deps.db, 'weatherChoice')).toBe('auto'));
  });
});
