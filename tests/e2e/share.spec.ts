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

for (const theme of ['default', 'cat', 'dog', 'grass', 'rain', 'gamer', 'photo']) {
  test(`ảnh chia sẻ 1080×1920, nền ${theme}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 10, 30, 10, 0));
    await page.goto('./');
    const open = page.getByRole('button', { name: 'Mở menu' });
    await open.click();
    await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
    await page.getByTestId('restore-input').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup(theme)) });
    await page.getByRole('button', { name: 'Gộp với dữ liệu hiện tại' }).click();
    await expect(page.getByText(/Đã khôi phục/)).toBeVisible();
    await page.getByRole('button', { name: 'Quay lại Lịch' }).click();

    await page.getByRole('button', { name: 'Chia sẻ lịch' }).click();
    const img = page.getByRole('img', { name: 'Ảnh tờ lịch' });
    await expect(img).toBeVisible({ timeout: 20_000 });
    const { width, height, data } = await img.evaluate(async (el: HTMLImageElement) => {
      await el.decode();
      const blob = await (await fetch(el.src)).blob();
      const data = await new Promise<string>((r) => {
        const fr = new FileReader();
        fr.onload = () => r(fr.result as string);
        fr.readAsDataURL(blob);
      });
      return { width: el.naturalWidth, height: el.naturalHeight, data };
    });
    expect([width, height]).toEqual([1080, 1920]);
    mkdirSync('test-results/share', { recursive: true });
    writeFileSync(`test-results/share/${theme}.png`, Buffer.from(data.split(',')[1], 'base64'));
    await expect(page.getByRole('button', { name: 'Chia sẻ', exact: true })).toBeVisible();
  });
}
