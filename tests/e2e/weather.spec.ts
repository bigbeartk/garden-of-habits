import { expect, test, type Page } from '@playwright/test';

// không gọi Open-Meteo thật; service worker phải chặn, nếu không request đi vòng qua page.route
test.use({ serviceWorkers: 'block' });

async function mockWeather(page: Page, code: number) {
  await page.route('https://geocoding-api.open-meteo.com/**', (route) => route.fulfill({
    json: { results: [{ name: 'Đà Nẵng', admin1: 'Đà Nẵng', country: 'Việt Nam', latitude: 16.07, longitude: 108.22 }] },
  }));
  await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: { current: { weather_code: code } } }));
}

async function goTab(page: Page, name: string) {
  const open = page.getByRole('button', { name: 'Mở menu' });
  await expect(open.or(page.getByRole('button', { name: 'Đóng menu' }))).toBeVisible();
  if (await open.isVisible()) await open.click();
  await page.getByRole('button', { name, exact: true }).click();
  await page.mouse.click(5, 300);
}

test('chọn thành phố thì trời Hôm nay theo thời tiết; tắt thì như cũ', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 9, 2, 10, 0));
  await mockWeather(page, 63);
  await page.goto('./');
  await expect(page.getByTestId('sky')).toBeVisible();
  await expect(page.getByTestId('sky')).not.toHaveAttribute('data-weather', /./);

  await goTab(page, 'Cài đặt');
  await page.getByRole('button', { name: 'Chọn thành phố' }).click();
  await page.getByRole('searchbox', { name: 'Tên thành phố' }).fill('Đà Nẵng');
  await page.getByRole('button', { name: 'Tìm', exact: true }).click();
  await page.getByRole('button', { name: /Đà Nẵng/ }).click();
  await expect(page.getByText('Đà Nẵng, Việt Nam')).toBeVisible();

  await goTab(page, 'Hôm nay');
  await expect(page.getByTestId('sky')).toHaveAttribute('data-weather', 'rain');

  await goTab(page, 'Cài đặt');
  await page.getByRole('switch', { name: 'Hiệu ứng thời tiết' }).click();
  await goTab(page, 'Hôm nay');
  await expect(page.getByTestId('sky')).not.toHaveAttribute('data-weather', /./);
});

test('bật thời tiết ngay ở Hôm nay: chưa có thành phố thì mở bảng chọn', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 9, 2, 10, 0));
  await mockWeather(page, 63);
  await page.goto('./');
  await goTab(page, 'Hôm nay');
  await page.getByRole('button', { name: 'Mở tuỳ chọn hiển thị' }).click();
  const weather = page.getByRole('switch', { name: 'Hiện thời tiết' });
  await expect(weather).not.toBeChecked();
  await weather.click();
  await page.getByRole('searchbox', { name: 'Tên thành phố' }).fill('Đà Nẵng');
  await page.getByRole('button', { name: 'Tìm', exact: true }).click();
  await page.getByRole('button', { name: /Đà Nẵng/ }).click();
  await expect(page.getByTestId('sky')).toHaveAttribute('data-weather', 'rain');
  await page.getByRole('button', { name: 'Mở tuỳ chọn hiển thị' }).click();
  await expect(weather).toBeChecked();
  await weather.click();
  await expect(page.getByTestId('sky')).not.toHaveAttribute('data-weather', /./);
});

// ảnh soát hình: 3 kiểu trời × 4 buổi
for (const [kind, code] of [['clear', 0], ['cloudy', 3], ['rain', 63]] as const) {
  for (const hour of [8, 12, 16, 21]) {
    test(`trời ${kind} lúc ${hour}h`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(2026, 9, 2, hour, 0));
      await mockWeather(page, code);
      await page.goto('./');
      await goTab(page, 'Cài đặt');
      await page.getByRole('button', { name: 'Chọn thành phố' }).click();
      await page.getByRole('searchbox').fill('Đà Nẵng');
      await page.getByRole('button', { name: 'Tìm', exact: true }).click();
      await page.getByRole('button', { name: /Đà Nẵng/ }).click();
      await goTab(page, 'Hôm nay');
      await expect(page.getByTestId('sky')).toHaveAttribute('data-weather', kind);
      await page.waitForTimeout(1500); // màu trời chuyển mất 1 giây
      await page.screenshot({ path: `test-results/weather/${kind}-${hour}.png` });
    });
  }
}
