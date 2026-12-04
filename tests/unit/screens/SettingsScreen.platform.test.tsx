import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { SettingsScreen } from '../../../src/screens/SettingsScreen';
import { CATALOG } from '../../../src/content/catalog';
import type { PlatformKind } from '../../../src/platform';
import { makeDeps, renderWithDeps } from '../helpers';

const fake = { kind: 'android' as PlatformKind, standalone: false, installable: false };
const promptInstall = vi.fn(async () => 'accepted' as const);
vi.mock('../../../src/platform', async (orig) => ({
  ...(await orig<typeof import('../../../src/platform')>()),
  isNative: () => fake.kind === 'native',
  platformKind: () => fake.kind,
  isStandalone: () => fake.standalone,
  onInstallAvailable: (cb: (a: boolean) => void) => { cb(fake.installable); return () => {}; },
  promptInstall: () => promptInstall(),
}));
vi.mock('../../../src/db/share', () => ({ shareOrDownload: vi.fn().mockResolvedValue(undefined) }));

async function openGuide() {
  const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
  const user = userEvent.setup();
  renderWithDeps(<SettingsScreen />, deps);
  await user.click(await screen.findByRole('button', { name: 'Hướng dẫn cài app' }));
  return { dialog: await screen.findByRole('dialog', { name: 'Cài app lên màn hình chính' }), user };
}

describe('SettingsScreen theo nền tảng (PWA)', () => {
  beforeEach(() => {
    Object.assign(fake, { kind: 'android', standalone: false, installable: false });
    promptInstall.mockClear();
  });

  it('PWA Android: bảng hướng dẫn hiện bước Chrome', async () => {
    const { dialog } = await openGuide();
    expect(within(dialog).getByText(/Thêm vào màn hình chính/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/Safari/)).not.toBeInTheDocument();
  });

  it('PWA iOS: bảng hướng dẫn hiện bước Safari', async () => {
    fake.kind = 'ios';
    const { dialog } = await openGuide();
    expect(within(dialog).getByText(/Safari/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Thêm vào MH chính/)).toBeInTheDocument();
  });

  it('có sự kiện cài: nút Cài app ngay gọi promptInstall', async () => {
    fake.installable = true;
    const { dialog, user } = await openGuide();
    await user.click(within(dialog).getByRole('button', { name: 'Cài app ngay' }));
    expect(promptInstall).toHaveBeenCalledTimes(1);
  });

  it('không có sự kiện cài: không có nút', async () => {
    const { dialog } = await openGuide();
    expect(within(dialog).queryByRole('button', { name: 'Cài app ngay' })).not.toBeInTheDocument();
  });

  it('đang standalone: hiện "App đã được cài", không có nút cài', async () => {
    Object.assign(fake, { standalone: true, installable: true });
    const { dialog } = await openGuide();
    expect(within(dialog).getByText(/App đã được cài trên máy này/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Cài app ngay' })).not.toBeInTheDocument();
  });

  it('sao lưu trên PWA Android nhắc Google Drive', async () => {
    const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
    const user = userEvent.setup();
    renderWithDeps(<SettingsScreen />, deps);
    await user.click(screen.getByRole('button', { name: '💾 Sao lưu dữ liệu' }));
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Google Drive');
    expect(status).not.toHaveTextContent('iCloud');
  });

  it.each([
    ['android', /· PWA Android$/],
    ['ios', /· PWA iOS$/],
  ] as const)('phiên bản ghi rõ bản %s', async (kind, re) => {
    fake.kind = kind;
    const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
    renderWithDeps(<SettingsScreen />, deps);
    expect(await screen.findByTestId('app-version')).toHaveTextContent(re);
  });

  it('máy tính: phiên bản không ghi nền tảng', async () => {
    fake.kind = 'desktop';
    const { deps } = makeDeps(new Date(2026, 9, 2, 10, 0), CATALOG);
    renderWithDeps(<SettingsScreen />, deps);
    expect(await screen.findByTestId('app-version')).not.toHaveTextContent(/PWA|Android/);
  });
});
