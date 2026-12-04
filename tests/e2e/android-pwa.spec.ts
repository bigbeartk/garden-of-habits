import { expect, test, type Page } from '@playwright/test';

/**
 * PWA trên Android (Chrome, UA Pixel 7): chỉ chạy ở project `android-pixel` (playwright.config.ts).
 * Kiểm những gì khác bản PWA iOS: hướng dẫn cài theo Chrome, nút Back của Android, nhãn phiên bản.
 */

async function goTab(page: Page, name: 'Lịch' | 'Hôm nay' | 'Khu vườn' | 'Cài đặt') {
  const open = page.getByRole('button', { name: 'Mở menu' });
  await expect(open.or(page.getByRole('button', { name: 'Đóng menu' }))).toBeVisible();
  if (await open.isVisible()) await open.click();
  await page.getByRole('button', { name, exact: true }).click();
}

test('hướng dẫn cài app hiện bước Chrome, phiên bản ghi · PWA Android', async ({ page }) => {
  await page.goto('/');
  await goTab(page, 'Cài đặt');
  await expect(page.getByTestId('app-version')).toHaveText(/· PWA Android$/);
  await page.getByRole('button', { name: 'Hướng dẫn cài app' }).click();
  const sheet = page.getByRole('dialog', { name: 'Cài app lên màn hình chính' });
  await expect(sheet.getByText('Thêm vào màn hình chính')).toBeVisible();
  await expect(sheet.getByText('Safari')).toHaveCount(0);
});

test('Back của Android: đóng bảng, rồi về Lịch, rồi rời trang', async ({ page }) => {
  await page.goto('about:blank');
  await page.goto('/');
  // lần đầu trong ngày app tự sang Hôm nay
  const note = page.getByRole('button', { name: 'Ghi chú' });
  await expect(note).toBeVisible();
  await note.click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();

  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(note).toBeVisible(); // vẫn ở Hôm nay
  expect(page.url()).not.toBe('about:blank');

  await page.goBack();
  await expect(page.getByTestId('calendar-card')).toBeVisible();
  expect(page.url()).not.toBe('about:blank');

  await page.goBack();
  await expect.poll(() => page.url()).toBe('about:blank');
});
