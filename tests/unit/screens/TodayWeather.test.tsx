import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { getSetting, setSetting } from '../../../src/db/settings';
import { TodayScreen } from '../../../src/screens/TodayScreen';
import { makeDeps, renderWithDeps } from '../helpers';

const place = { name: 'Đà Nẵng', region: 'Đà Nẵng', country: 'Việt Nam', lat: 16.07, lon: 108.22 };
const at = new Date(2026, 9, 2, 10, 0).getTime();
const reply = (code: number) => vi.fn(async () => ({ ok: true, json: async () => ({ current: { weather_code: code } }) })) as unknown as typeof fetch;
const sky = () => screen.getByTestId('sky');
const settle = () => new Promise((r) => setTimeout(r, 200));

async function setup(fetchFn: typeof fetch) {
  const { deps } = makeDeps();
  deps.fetch = fetchFn;
  return deps;
}

describe('bầu trời theo thời tiết', () => {
  it('chưa chọn thành phố: không gọi mạng, trời như cũ', async () => {
    const f = reply(61);
    const deps = await setup(f);
    renderWithDeps(<TodayScreen />, deps);
    await screen.findByTestId('sky');
    await settle();
    expect(f).not.toHaveBeenCalled();
    expect(sky()).not.toHaveAttribute('data-weather');
  });

  it('đã chọn: hiện thời tiết và lưu bộ nhớ đệm, chỉ gọi một lần', async () => {
    const f = reply(61);
    const deps = await setup(f);
    await setSetting(deps.db, 'weatherPlace', place);
    renderWithDeps(<TodayScreen />, deps);
    await waitFor(() => expect(sky()).toHaveAttribute('data-weather', 'rain'));
    expect(await getSetting(deps.db, 'weatherNow')).toEqual({ lat: 16.07, lon: 108.22, kind: 'rain', at });
    await settle();
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('tắt công tắc: không gọi mạng, không hiện bản đệm', async () => {
    const f = reply(61);
    const deps = await setup(f);
    await setSetting(deps.db, 'weatherPlace', place);
    await setSetting(deps.db, 'showWeather', false);
    await setSetting(deps.db, 'weatherNow', { lat: 16.07, lon: 108.22, kind: 'rain', at });
    renderWithDeps(<TodayScreen />, deps);
    await screen.findByTestId('sky');
    await settle();
    expect(f).not.toHaveBeenCalled();
    expect(sky()).not.toHaveAttribute('data-weather');
  });

  it('mất mạng: dùng bản đệm cũ trong ngày', async () => {
    const f = vi.fn(() => Promise.reject(new Error('offline'))) as unknown as typeof fetch;
    const deps = await setup(f);
    await setSetting(deps.db, 'weatherPlace', place);
    await setSetting(deps.db, 'weatherNow', { lat: 16.07, lon: 108.22, kind: 'cloudy', at: at - 3 * 3_600_000 });
    renderWithDeps(<TodayScreen />, deps);
    await waitFor(() => expect(f).toHaveBeenCalled());
    await waitFor(() => expect(sky()).toHaveAttribute('data-weather', 'cloudy'));
  });
});

describe('tuỳ chọn trên trời: công tắc thời tiết', () => {
  const openTray = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Mở tuỳ chọn hiển thị' }));
    return screen.findByRole('switch', { name: 'Hiện thời tiết' });
  };

  it('đã chọn thành phố: tắt thì trời như thường, bật lại thì hiện', async () => {
    const deps = await setup(reply(61));
    await setSetting(deps.db, 'weatherPlace', place);
    renderWithDeps(<TodayScreen />, deps);
    await waitFor(() => expect(sky()).toHaveAttribute('data-weather', 'rain'));
    const sw = await openTray();
    expect(sw).toBeChecked();
    fireEvent.click(sw);
    expect(sw).not.toBeChecked();
    await waitFor(() => expect(sky()).not.toHaveAttribute('data-weather'));
    expect(await getSetting(deps.db, 'showWeather')).toBe(false);
    fireEvent.click(sw);
    await waitFor(() => expect(sky()).toHaveAttribute('data-weather', 'rain'));
  });

  it('chưa chọn thành phố: công tắc tắt, bật lên thì mở bảng chọn; chọn xong là có thời tiết', async () => {
    const f = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('geocoding')
        ? { results: [{ name: 'Huế', admin1: 'Huế', country: 'Việt Nam', latitude: 16, longitude: 1 }] }
        : { current: { weather_code: 61 } },
    })) as unknown as typeof fetch;
    const deps = await setup(f);
    await setSetting(deps.db, 'showWeather', false);
    renderWithDeps(<TodayScreen />, deps);
    const sw = await openTray();
    expect(sw).not.toBeChecked();
    fireEvent.click(sw);
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Tên thành phố' }), { target: { value: 'Huế' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm' }));
    fireEvent.click(await screen.findByRole('button', { name: /Huế/ }));
    await waitFor(async () => expect(await getSetting(deps.db, 'showWeather')).toBe(true));
    await waitFor(() => expect(sky()).toHaveAttribute('data-weather', 'rain'), { timeout: 3000 });
  });

  it('chạm ra ngoài thì dải thu lại', async () => {
    const deps = await setup(reply(0));
    renderWithDeps(<TodayScreen />, deps);
    await openTray();
    fireEvent.pointerDown(sky());
    expect(await screen.findByRole('button', { name: 'Mở tuỳ chọn hiển thị' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('tự chọn kiểu trời: hiện ngay, không gọi mạng; công tắc tắt/bật vẫn chạy', async () => {
    const f = reply(0);
    const deps = await setup(f);
    renderWithDeps(<TodayScreen />, deps);
    fireEvent.click(await screen.findByRole('button', { name: 'Mở tuỳ chọn hiển thị' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Chọn thời tiết: Theo khu vực' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Mưa to' }));
    await waitFor(() => expect(sky()).toHaveAttribute('data-weather', 'heavy'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const sw = await openTray();
    expect(sw).toBeChecked();
    expect(screen.getByRole('button', { name: 'Chọn thời tiết: Mưa to' })).toBeInTheDocument();
    fireEvent.click(sw);
    await waitFor(() => expect(sky()).not.toHaveAttribute('data-weather'));
    fireEvent.click(sw);
    await waitFor(() => expect(sky()).toHaveAttribute('data-weather', 'heavy'));
    expect(f).not.toHaveBeenCalled();
  });
});
