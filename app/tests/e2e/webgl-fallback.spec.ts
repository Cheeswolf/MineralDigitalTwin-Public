import { expect, test } from '@playwright/test';
import path from 'node:path';

test('WebGL 不可用时显示工艺图、列表与同源数据（不替代三维交付）', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto('/');
  await expect(page.locator('.app')).toHaveAttribute('data-webgl', 'no');
  await expect(page.getByTestId('webgl-fallback')).toContainText('不支持 WebGL');
  await expect(page.getByTestId('process-diagram')).toBeVisible();
  await expect(page.getByTestId('kpi-feed')).toContainText('60.0');
  await page.getByTestId('device-row-SU-01').click();
  await expect(page.getByTestId('details-panel')).toContainText('矿浆池');
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.screenshot({ path: path.resolve(import.meta.dirname, '../task-007/after/11-webgl-fallback.png') });
  expect(pageErrors).toEqual([]);
});
