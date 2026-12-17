import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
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
