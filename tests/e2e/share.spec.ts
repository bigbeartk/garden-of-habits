import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const STAGES = ['bloom', 'bloom', 'bud', 'bloom', 'sprout', 'bloom', 'bud'];
const PLANTS = [['cherry', 'polka'], ['rose', 'rose-porcelain'], ['watermelon', 'tin-bucket'], ['orange', 'wood'], ['sunflower', 'terracotta']];

/** Tháng 11/2026 đủ ngày, có ngày nghỉ, ngày bỏ lỡ, cây đặc biệt. */
function backup(theme: string) {
  const days = Array.from({ length: 30 }, (_, i) => i + 1).filter((d) => d !== 13).map((d) => ({
    date: `2026-11-${String(d).padStart(2, '0')}`,
    plantId: PLANTS[d % 5][0], potId: PLANTS[d % 5][1], specialId: d === 5 ? 'glow' : d === 19 ? 'gold' : null,
    isRestDay: d === 8, greetedAt: 1, note: 'bí mật', todos: [], finalStage: STAGES[d % 7], createdAt: 1, updatedAt: 1,
  }));
  return JSON.stringify({
    format: 'chau-cay-chibi-backup', schemaVersion: 6, exportedAt: 1, days, templates: [], calendarBg: null,
    ...(theme === 'default' ? {} : { calendarTheme: theme }),
    // ảnh nền của người dùng: một ô PNG xanh
    ...(theme === 'photo' ? { calendarBg: { mime: 'image/png', base64: PIXEL } } : {}),
  });
}

const CASES = [...['default', 'cat', 'dog', 'grass', 'rain', 'gamer', 'photo'].map((theme) => ({ theme, from: 'Lịch' })), { theme: 'default', from: 'Cài đặt' }];
for (const { theme, from } of CASES) {
  test(`ảnh chia sẻ y hệt màn hình, nền ${theme}, giữ nút Lịch từ ${from}`, async ({ page, browserName }, info) => {
    await page.clock.setFixedTime(new Date(2026, 10, 30, 10, 0));
    await page.goto('./');
    const open = page.getByRole('button', { name: 'Mở menu' });
    await open.click();
    await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
    await page.getByTestId('restore-input').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup(theme)) });
    await page.getByRole('button', { name: 'Gộp với dữ liệu hiện tại' }).click();
    await expect(page.getByText(/Đã khôi phục/)).toBeVisible();
    await page.getByRole('button', { name: 'Quay lại Lịch' }).click();

    await expect(page.getByTestId('mini-plant').first()).toBeVisible();
    await expect(page.locator('.screen--calendar')).toHaveAttribute('data-theme', theme);
    await expect(page.locator('#fnav-tabs')).toHaveCount(0);
    // WebKit của Playwright trên Windows không vẽ backdrop-filter (Safari thật có): kính mờ so ở Chromium
    if (browserName === 'webkit') await page.addStyleTag({ content: '.is-glass { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }' });
    // cho mọi chuyển động dừng ở một khung hình để chụp hai lần ra cùng một cảnh
    await page.evaluate(() => {
      for (const x of document.getAnimations()) {
        x.pause();
        x.currentTime = 2600;
      }
      document.querySelectorAll('svg').forEach((s) => s.pauseAnimations());
    });
    const real = await page.screenshot();
    await open.click();
    if (from !== 'Lịch') await page.getByRole('button', { name: from, exact: true }).click();
    await page.getByRole('button', { name: 'Lịch', exact: true }).click({ delay: 700 }); // giữ
    const img = page.getByRole('img', { name: 'Ảnh tờ lịch' });
    await expect(img).toBeVisible({ timeout: 20_000 });
    const result = await img.evaluate(async (el: HTMLImageElement, real64) => {
      const pixels = async (image: HTMLImageElement) => {
        await image.decode();
        const c = document.createElement('canvas');
        c.width = image.naturalWidth;
        c.height = image.naturalHeight;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        return { c, ctx, d: ctx.getImageData(0, 0, c.width, c.height) };
      };
      const screenImg = new Image();
      screenImg.src = `data:image/png;base64,${real64}`;
      const a = await pixels(screenImg);
      const b = await pixels(el);
      const shared = b.c.toDataURL().split(',')[1];
      let off = 0, sum = 0;
      const W = a.c.width, A = a.d.data, B = b.d.data.slice();
      const at = (i: number, j: number) => Math.max(Math.abs(A[i] - B[j]), Math.abs(A[i + 1] - B[j + 1]), Math.abs(A[i + 2] - B[j + 2]));
      // viền có thể lệch dưới 1 điểm ảnh (máy có tỉ lệ lẻ): chỉ tính là khác khi cả 8 điểm quanh đó cũng khác
      const reallyOff = (i: number) => [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1].every((k) => !(at(i, i + k * 4) <= 32));
      const n = a.d.data.length / 4;
      for (let i = 0; i < a.d.data.length; i += 4) {
        const diff = at(i, i);
        sum += diff;
        if (diff > 32 && reallyOff(i)) off++;
        b.d.data[i] = b.d.data[i + 1] = b.d.data[i + 2] = 255 - Math.min(255, diff * 4);
      }
      b.ctx.putImageData(b.d, 0, 0);
      return { size: [b.c.width, b.c.height], want: [a.c.width, a.c.height], off: off / n, mean: sum / n, shared, diff: b.c.toDataURL().split(',')[1] };
    }, real.toString('base64'));
    const out = `test-results/share/${info.project.name}`;
    mkdirSync(out, { recursive: true });
    const name = from === 'Lịch' ? theme : `${theme}-from-settings`;
    writeFileSync(`${out}/${name}.png`, Buffer.from(result.shared, 'base64'));
    writeFileSync(`${out}/${name}-screen.png`, real);
    writeFileSync(`${out}/${name}-diff.png`, Buffer.from(result.diff, 'base64'));
    console.log(`${theme}: lệch ${(result.off * 100).toFixed(3)}% điểm ảnh, trung bình ${result.mean.toFixed(3)}/255`);
    expect(result.size).toEqual(result.want);
    expect(result.off, 'tỉ lệ điểm ảnh khác màn hình').toBeLessThan(browserName === 'webkit' ? 0.001 : 0.01); // Chrome làm tròn vị trí khác ở tỉ lệ điểm ảnh lẻ (2,625)
    expect(result.mean, 'độ lệch màu trung bình').toBeLessThan(browserName === 'webkit' ? 0.2 : 4);
    await expect(page.getByRole('button', { name: 'Chia sẻ', exact: true })).toBeVisible();
  });
}
