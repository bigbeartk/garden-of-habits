import { expect, test, type Page } from '@playwright/test';

// không gọi Open-Meteo thật; service worker phải chặn, nếu không request đi vòng qua page.route
test.use({ serviceWorkers: 'block' });

/**
 * Dời giờ của trang, đồng hồ vẫn chạy. Không dùng `page.clock`: nó giả cả đồng hồ của animation,
 * WebKit có lúc để menu / bảng đứng giữa chừng.
 */
async function startAt(page: Page, at: Date) {
  await page.addInitScript((shift) => {
    const Real = Date;
    window.Date = class extends Real {
      constructor(...args: unknown[]) {
        super(...((args.length ? args : [Real.now() + shift]) as [number]));
      }
      static now() { return Real.now() + shift; }
    } as DateConstructor;
  }, at.getTime() - Date.now());
}

async function mockWeather(page: Page, code: number, more: Record<string, number> = {}) {
  await page.route('https://geocoding-api.open-meteo.com/**', (route) => route.fulfill({
    json: { results: [{ name: 'Đà Nẵng', admin1: 'Đà Nẵng', country: 'Việt Nam', latitude: 16.07, longitude: 108.22 }] },
  }));
  await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: { current: { weather_code: code, ...more } } }));
}

async function goTab(page: Page, name: string) {
  const open = page.getByRole('button', { name: 'Mở menu' });
  await expect(open.or(page.getByRole('button', { name: 'Đóng menu' }))).toBeVisible();
  if (await open.isVisible()) await open.click();
  await page.getByRole('button', { name, exact: true }).click();
  await page.mouse.click(5, 300);
}

test('chọn thành phố thì trời Hôm nay theo thời tiết; tắt thì như cũ', async ({ page }) => {
  await startAt(page, new Date(2026, 9, 2, 10, 0));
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
  await startAt(page, new Date(2026, 9, 2, 10, 0));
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

test('mã mưa phùn nhưng trời nắng mạnh thì hiện trời quang', async ({ page }) => {
  await startAt(page, new Date(2026, 9, 2, 12, 0));
  await mockWeather(page, 53, { interval: 900, precipitation: 0.13, cloud_cover: 84, is_day: 1, shortwave_radiation: 704, terrestrial_radiation: 1073 });
  await page.goto('./');
  await goTab(page, 'Cài đặt');
  await page.getByRole('button', { name: 'Chọn thành phố' }).click();
  await page.getByRole('searchbox').fill('Đà Nẵng');
  await page.getByRole('button', { name: 'Tìm', exact: true }).click();
  await page.getByRole('button', { name: /Đà Nẵng/ }).click();
  await goTab(page, 'Hôm nay');
  await expect(page.getByTestId('sky')).toHaveAttribute('data-weather', 'clear');
});

// chọn từng kiểu ngay ở Hôm nay (không cần thành phố, không gọi mạng) + ảnh soát hình 8 kiểu × 4 buổi
const KINDS = {
  clear: 'Trời quang', cloudy: 'Nhiều mây', windy: 'Có gió', fog: 'Sương mù', drizzle: 'Mưa phùn', rain: 'Mưa', heavy: 'Mưa to', thunder: 'Dông',
};
for (const hour of [8, 12, 16, 21]) {
  test(`tự chọn 8 kiểu trời lúc ${hour}h`, async ({ page }) => {
    test.setTimeout(90_000);
    await startAt(page, new Date(2026, 9, 2, hour, 0));
    let calls = 0;
    await page.route('https://api.open-meteo.com/**', (route) => { calls++; return route.abort(); });
    await page.goto('./');
    await goTab(page, 'Hôm nay');
    const sky = page.getByTestId('sky');
    for (const [kind, name] of Object.entries(KINDS)) {
      await page.getByRole('button', { name: 'Mở tuỳ chọn hiển thị' }).click();
      await page.getByRole('button', { name: /^Chọn thời tiết:/ }).click();
      await page.getByRole('radio', { name, exact: true }).click();
      await expect(sky).toHaveAttribute('data-weather', kind);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.locator('#sky-options-tray')).toHaveCount(0);
      // màu trời chuyển dần trong 1 giây
      await page.waitForFunction(() => document.querySelector('.sky')!.getAnimations().length === 0);
      await page.screenshot({ path: `test-results/weather/${kind}-${hour}.png` });
    }
    await page.reload();
    await goTab(page, 'Hôm nay');
    await expect(sky).toHaveAttribute('data-weather', 'thunder');
    expect(calls).toBe(0);
  });
}

async function pickSky(page: Page, name: string) {
  await page.getByRole('button', { name: 'Mở tuỳ chọn hiển thị' }).click();
  await page.getByRole('button', { name: /^Chọn thời tiết:/ }).click();
  await page.getByRole('radio', { name, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#sky-options-tray')).toHaveCount(0);
  await page.waitForFunction(() => document.querySelector('.sky')!.getAnimations().length === 0);
}

/** Dừng mọi chuyển động của trời ở giây thứ `s` (tua, không phải chờ). */
const seek = (page: Page, s: number) => page.evaluate((ms) => {
  for (const el of document.querySelectorAll('.sky__decor *')) for (const a of el.getAnimations()) { a.pause(); a.currentTime = ms; }
}, s * 1000);

for (const hour of [12, 21]) {
  test(`dông lúc ${hour}h: sét nhỏ, lâu lâu mới loé; gió nhỏ`, async ({ page }) => {
    await startAt(page, new Date(2026, 9, 2, hour, 0));
    await page.goto('./');
    await goTab(page, 'Hôm nay');
    await pickSky(page, 'Dông');
    const bolts = page.locator('.sky__bolt');
    await expect(bolts).toHaveCount(2);
    // trọn một vòng 18 giây, mỗi mẫu cách 0,1 giây: số tia đang sáng
    const lit = await bolts.evaluateAll((els) => Array.from({ length: 180 }, (_, i) => els.filter((el) => {
      for (const a of el.getAnimations()) { a.pause(); a.currentTime = 20_000 + i * 100; }
      return Number(getComputedStyle(el).opacity) > 0.05;
    }).length));
    expect(Math.max(...lit)).toBe(1);
    expect(lit.filter(Boolean).length).toBeLessThan(180 * 0.15);
    for (const b of await bolts.all()) expect((await b.boundingBox())!.height).toBeLessThan(70);
    for (const [n, s] of [[1, 20.3], [2, 29.3]]) {
      await seek(page, s);
      await page.screenshot({ path: `test-results/weather/bolt${n}-${hour}.png` });
    }
    await pickSky(page, 'Có gió');
    for (const [n, s] of [[1, 1.1], [2, 2.3]]) {
      await seek(page, s);
      await page.screenshot({ path: `test-results/weather/wind${n}-${hour}.png` });
    }
  });
}
