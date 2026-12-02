import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SHOTS = path.resolve(import.meta.dirname, '../task-007/after');
fs.mkdirSync(SHOTS, { recursive: true });

const PROD = process.env.E2E_PREVIEW === '1';
const NAMES: Record<string, string> = {
  'BN-01': '给料仓',
  'FD-01': '板式给料机',
  'BM-01': '溢流型球磨机',
  'SU-01': '矿浆池',
  'PU-01': '渣浆泵',
  'CY-01': '水力旋流器组',
};
const IDS = Object.keys(NAMES);

function track(page: Page) {
  const state = { consoleErrors: [] as string[], pageErrors: [] as string[], failed: [] as string[] };
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    if (!PROD && text.includes('synchronously unmount a root')) return;
    state.consoleErrors.push(text);
  });
  page.on('pageerror', (e) => state.pageErrors.push(String(e)));
  page.on('requestfailed', (r) => state.failed.push(`${r.url()} ${r.failure()?.errorText}`));
  return state;
}

async function ready(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('sim-badge')).toContainText('模拟数据');
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.__mdtCamera && window.__mdtSceneReady));
  await page.waitForTimeout(1500);
}

const camera = (page: Page) => page.evaluate(() => window.__mdtCamera!());
const state = (page: Page) => page.evaluate(() => window.__mdtState!());
const advance = async (page: Page, seconds: number) => {
  await page.evaluate((n) => window.__mdtAdvance!(n), seconds);
  await page.waitForTimeout(250);
};

async function metricValue(page: Page, label: string): Promise<number> {
  const row = page.locator('.metric').filter({ hasText: label });
  await expect(row).toHaveCount(1);
  const text = await row.locator('b').innerText();
  return Number(text.match(/([0-9.]+)/)?.[1] ?? '0');
}

async function settle(page: Page) {
  let previous = await camera(page);
  for (let i = 0; i < 24; i++) {
    await page.waitForTimeout(250);
    const now = await camera(page);
    const moved = Math.hypot(...now.position.map((v, i) => v - previous.position[i]));
    if (moved < 0.01) return now;
    previous = now;
  }
  return camera(page);
}

async function clearSelection(page: Page) {
  if ((await page.getByTestId('details-panel').count()) > 0) {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('details-panel')).toHaveCount(0);
    await settle(page);
  }
}

async function pickOnCanvas(page: Page, id: string) {
  await clearSelection(page);
  const canvas = (await page.locator('canvas').boundingBox())!;
  const projected = await page.evaluate((target) => window.__mdtProjectBox!(target), id);
  expect(projected).not.toBeNull();
  const points = projected!.points;
  const minX = Math.min(...points.map((p) => p.x));
  const maxX = Math.max(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const maxY = Math.max(...points.map((p) => p.y));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const candidates: [number, number][] = [
    [cx, cy],
    [cx, cy + (maxY - minY) * 0.12],
    [cx, cy - (maxY - minY) * 0.12],
    [cx + (maxX - minX) * 0.12, cy],
    [cx - (maxX - minX) * 0.12, cy],
    [cx, maxY - (maxY - minY) * 0.2],
  ];
  for (const [px, py] of candidates) {
    if (px < 0 || py < 0 || px > canvas.width || py > canvas.height) continue;
    await page.mouse.click(canvas.x + px, canvas.y + py);
    await page.waitForTimeout(250);
    if ((await page.getByTestId('details-panel').count()) > 0) {
      const text = await page.getByTestId('details-panel').innerText();
      if (text.includes(NAMES[id])) return { x: px, y: py };
    }
    await clearSelection(page);
  }
  throw new Error(`canvas pick failed for ${id}`);
}

test.describe('V1.0 产品验收（Task 007 回归）', () => {
  test('T09/T01 加载总览：模拟标识、KPI、六设备和标签、无异常与外部请求', async ({ page }) => {
    const errors = track(page);
    const external: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (!['127.0.0.1', 'localhost'].includes(url.hostname) && url.protocol !== 'data:') external.push(request.url());
    });
    await ready(page);
    await expect(page.getByTestId('sim-badge')).toContainText('本地模拟');
    await expect(page.getByTestId('kpi-feed')).toContainText('60.0');
    await expect(page.getByTestId('kpi-overflow')).toContainText('60.0');
    await expect(page.getByTestId('kpi-power')).toContainText('600');
    await expect(page.getByTestId('kpi-p80')).toContainText('75.0');
    for (const id of IDS) await expect(page.getByTestId(`device-row-${id}`)).toBeVisible();
    const labels = await page.$$eval('.scene-label', (els) => els.map((e) => e.textContent));
    for (const id of IDS) expect(labels.some((text) => text?.includes(id))).toBe(true);
    const canvasBox = (await page.locator('canvas').boundingBox())!;
    for (const id of IDS) {
      const projected = await page.evaluate((target) => window.__mdtProjectBox!(target), id);
      expect(projected).not.toBeNull();
      for (const point of projected!.points) {
        expect(point.x).toBeGreaterThanOrEqual(4);
        expect(point.x).toBeLessThanOrEqual(canvasBox.width - 4);
        expect(point.y).toBeGreaterThanOrEqual(4);
        expect(point.y).toBeLessThanOrEqual(canvasBox.height - 4);
      }
    }
    await page.screenshot({ path: path.join(SHOTS, '01-overview-1440.png') });
    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.failed).toEqual([]);
    expect(external).toEqual([]);
  });

  test('T09 六个设备逐一真实画布拾取；聚焦/Esc 复位误差 ≤0.1 m', async ({ page }) => {
    await ready(page);
    const home = await page.evaluate(() => window.__mdtHome!);
    const picked: Record<string, { x: number; y: number }> = {};
    for (const id of IDS) {
      picked[id] = await pickOnCanvas(page, id);
      await expect(page.getByTestId('details-panel')).toContainText(NAMES[id]);
      const focused = await camera(page);
      expect(Math.hypot(...focused.position.map((v, i) => v - home.position[i]))).toBeGreaterThan(5);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('details-panel')).toHaveCount(0);
      const back = await settle(page);
      expect(Math.hypot(...back.position.map((v, i) => v - home.position[i]))).toBeLessThanOrEqual(0.1);
      expect(Math.hypot(...back.target.map((v, i) => v - home.target[i]))).toBeLessThanOrEqual(0.1);
    }
    fs.writeFileSync(path.join(SHOTS, '../pick-points.json'), JSON.stringify(picked, null, 2));
    await page.getByTestId('device-row-BM-01').click();
    await settle(page);
    await page.screenshot({ path: path.join(SHOTS, '02-mill-detail-1440.png') });
  });

  test('T09 拖拽不误选，空白点击取消选择', async ({ page }) => {
    await ready(page);
    const box = (await page.locator('canvas').boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.55);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.45, { steps: 10 });
    await page.mouse.up();
    await expect(page.getByTestId('details-panel')).toHaveCount(0);
    await page.mouse.click(box.x + 30, box.y + 30);
    await expect(page.getByTestId('details-panel')).toHaveCount(0);
  });

  test('T09 左键拖拽旋转：相机位置变化、目标稳定且不误选', async ({ page }) => {
    await ready(page);
    const before = await camera(page);
    const box = (await page.locator('canvas').boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.55);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.43, { steps: 14 });
    await page.mouse.up();
    const after = await settle(page);
    expect(Math.hypot(...after.position.map((v, i) => v - before.position[i]))).toBeGreaterThan(0.5);
    expect(Math.hypot(...after.target.map((v, i) => v - before.target[i]))).toBeLessThanOrEqual(0.05);
    await expect(page.getByTestId('details-panel')).toHaveCount(0);
  });

  test('T11 工艺图同 ID 选择、水边界与 3D↔工艺图 10 次切换', async ({ page }) => {
    const errors = track(page);
    await ready(page);
    await page.getByTestId('view-diagram').click();
    await expect(page.getByTestId('process-diagram')).toBeVisible();
    await expect(page.locator('[data-testid^="diagram-"]')).toHaveCount(6);
    await expect(page.getByTestId('process-diagram')).toContainText('工艺水');
    await page.getByTestId('diagram-PU-01').click();
    await expect(page.getByTestId('details-panel')).toContainText('渣浆泵');
    await page.screenshot({ path: path.join(SHOTS, '03-process-diagram-1440.png') });
    for (let i = 0; i < 10; i++) {
      await page.getByTestId('view-3d').click();
      await expect(page.locator('canvas')).toBeVisible();
      await page.getByTestId('view-diagram').click();
      await expect(page.getByTestId('process-diagram')).toBeVisible();
    }
    await page.getByTestId('view-3d').click();
    await page.waitForTimeout(1200);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('T12 泵故障：流量/压力下降、池位上升、溢流下降，图上同状态，报警定位与恢复', async ({ page }) => {
    await ready(page);
    await page.getByTestId('reset-sim').click();
    const baseLevel = await page.getByTestId('overview-panel').innerText();
    expect(baseLevel).toContain('54.1');

    await page.getByTestId('device-row-PU-01').click();
    await page.getByTestId('event-pump').click();
    await advance(page, 20);
    await expect(page.getByTestId('device-status')).toContainText('报警');
    await page.getByTestId('reset-view').click();
    const faultOverview = await page.getByTestId('overview-panel').innerText();
    const faultLevel = Number(faultOverview.match(/矿浆池液位\s*([0-9.]+)/)?.[1] ?? '0');
    expect(faultLevel).toBeGreaterThan(54.1);
    await page.getByTestId('device-row-PU-01').click();
    await expect(page.getByTestId('details-panel')).toContainText('渣浆泵');
    const flow = await metricValue(page, '流量');
    const pressure = await metricValue(page, '旋流器入口压力');
    expect(flow).toBeLessThan(150);
    expect(pressure).toBeLessThan(80);
    const pumpTrend = await page.getByTestId('trend-chart').locator('strong').innerText();
    expect(Math.abs(Number(pumpTrend.match(/([0-9.]+)/)?.[1] ?? '0') - pressure)).toBeLessThanOrEqual(1);
    await expect(page.getByTestId('device-row-PU-01')).toContainText('报警');
    await expect(page.getByTestId('kpi-overflow')).not.toContainText('60.0');
    await expect(page.getByTestId('alerts-list')).toContainText('泵');
    const levelWithFault = await page.evaluate(() => window.__mdtState!());
    expect(levelWithFault.alerts).toBeGreaterThan(0);
    await page.getByTestId('view-diagram').click();
    await expect(page.getByTestId('diagram-PU-01')).toContainText('报警');
    await page.getByTestId('view-3d').click();
    await expect(page.getByTestId('details-panel')).toContainText('渣浆泵');
    await page.locator('[data-testid="alerts-list"] .alert-line').first().click();
    await page.screenshot({ path: path.join(SHOTS, '04-pump-fault-1440.png') });
    await page.getByTestId('event-restore').click();
    await advance(page, 30);
    await expect(page.getByTestId('device-status')).toContainText('运行');
    await page.getByTestId('reset-sim').click();
  });

  test('T12 轴承温升：温度/振动上升、3D/工艺图/告警一致；恢复与复位', async ({ page }) => {
    await ready(page);
    await page.getByTestId('reset-sim').click();
    await page.getByTestId('device-row-BM-01').click();
    await page.getByTestId('event-bearing').click();
    await advance(page, 50);
    await expect(page.getByTestId('device-status')).toContainText('报警');
    const temp = await metricValue(page, '轴承温度');
    const vibration = await metricValue(page, '振动速度');
    expect(temp).toBeGreaterThan(70);
    expect(vibration).toBeGreaterThan(3.5);
    const bearingTrend = await page.getByTestId('trend-chart').locator('strong').innerText();
    expect(Math.abs(Number(bearingTrend.match(/([0-9.]+)/)?.[1] ?? '0') - temp)).toBeLessThanOrEqual(1);
    await expect(page.getByTestId('device-row-BM-01')).toContainText('报警');
    await expect(page.getByTestId('trend-chart')).toBeVisible();
    await page.getByTestId('view-diagram').click();
    await expect(page.getByTestId('diagram-BM-01')).toContainText('报警');
    await page.getByTestId('view-3d').click();
    await page.screenshot({ path: path.join(SHOTS, '05-bearing-fault-1440.png') });
    await page.getByTestId('event-restore').click();
    await advance(page, 180);
    await expect(page.getByTestId('device-status')).toContainText('运行');
    await page.getByTestId('reset-sim').click();
    await expect(page.getByTestId('overview-panel')).toBeVisible();
  });

  test('T12 分级异常：P80 上升、返砂比例变化、恢复正常（非 reset）；复位', async ({ page }) => {
    await ready(page);
    await page.getByTestId('reset-sim').click();
    await page.getByTestId('device-row-CY-01').click();
    await expect(page.getByTestId('details-panel')).toContainText('底流返回比例');
    const baseReturn = await metricValue(page, '底流返回比例');
    expect(baseReturn).toBeGreaterThan(60);
    await page.getByTestId('event-classification').click();
    await advance(page, 40);
    await expect(page.getByTestId('device-status')).toContainText('预警');
    const p80 = await metricValue(page, '溢流 P80');
    const faultReturn = await metricValue(page, '底流返回比例');
    expect(p80).toBeGreaterThan(90);
    expect(faultReturn).toBeLessThan(60);
    expect(faultReturn).toBeLessThan(baseReturn - 5);
    const classTrend = await page.getByTestId('trend-chart').locator('strong').innerText();
    expect(Math.abs(Number(classTrend.match(/([0-9.]+)/)?.[1] ?? '0') - p80)).toBeLessThanOrEqual(1);
    await expect(page.getByTestId('device-row-CY-01')).toContainText('预警');
    await page.getByTestId('view-diagram').click();
    await expect(page.getByTestId('diagram-CY-01')).toContainText('预警');
    await page.getByTestId('view-3d').click();
    await page.screenshot({ path: path.join(SHOTS, '06-classification-1440.png') });
    await page.getByTestId('event-restore').click();
    await advance(page, 240);
    await expect(page.getByTestId('device-status')).toContainText('运行');
    expect(await metricValue(page, '底流返回比例')).toBeGreaterThan(64);
    await page.getByTestId('reset-sim').click();
  });

  test('T10 六设备详情字段与趋势完整；BN 给矿口径明确', async ({ page }) => {
    await ready(page);
    for (const id of IDS) {
      await page.getByTestId(`device-row-${id}`).click();
      const panel = page.getByTestId('details-panel');
      await expect(panel).toBeVisible();
      const text = await panel.innerText();
      expect(text).not.toContain('undefined');
      expect(text).not.toContain('NaN');
      await expect(page.getByTestId('trend-chart')).toBeVisible();
    }
    await page.getByTestId('device-row-BN-01').click();
    await expect(page.getByTestId('trend-chart')).toContainText('不是独立料位测量');
  });

  test('T15 历史上限 900：产品 store 真实 step 1800 次，滚动淘汰且最后样本=当前快照', async ({ page }) => {
    await ready(page);
    await page.getByTestId('reset-sim').click();
    await advance(page, 1000);
    let s = await state(page);
    expect(s.history).toBe(900);
    expect(s.firstTick).toBe(s.lastTick! - 899);
    expect(s.lastTick).toBe(s.tick);
    await advance(page, 1800);
    s = await state(page);
    expect(s.history).toBe(900);
    expect(s.firstTick).toBe(s.lastTick! - 899);
    expect(s.lastTick).toBe(s.tick);
    expect(s.tick).toBeGreaterThanOrEqual(2800);
    await page.getByTestId('device-row-BM-01').click();
    await expect(page.getByTestId('trend-chart')).toBeVisible();
    await page.getByTestId('device-row-SU-01').click();
    await expect(page.getByTestId('details-panel')).toContainText('矿浆池');
    fs.writeFileSync(
      path.join(SHOTS, '../history-bound.json'),
      JSON.stringify({ checkedAt: new Date().toISOString(), ticks: s.tick, history: s.history, firstTick: s.firstTick, lastTick: s.lastTick }, null, 2),
    );
  });

  test('T13 资料与假设：端点/渲染曲线重力自检全部通过', async ({ page }) => {
    await ready(page);
    await page.getByTestId('open-info').click();
    await expect(page.getByTestId('info-modal')).toBeVisible();
    const audit = await page.evaluate(() => window.__mdtTopologyAudit!());
    expect(audit.length).toBe(9);
    for (const edge of audit) {
      expect(edge.fromErrorM).toBeLessThanOrEqual(0.15);
      expect(edge.toErrorM).toBeLessThanOrEqual(0.15);
      if (edge.gravityOk !== null) expect(edge.gravityOk).toBe(true);
      if (edge.curveGravityOk !== null) expect(edge.curveGravityOk).toBe(true);
    }
    await page.screenshot({ path: path.join(SHOTS, '07-info-modal-1440.png') });
  });

  test('T09 滚轮缩放与右键平移分别可操作，相机目标随之变化', async ({ page }) => {
    await ready(page);
    const before = await camera(page);
    const dist = (a: typeof before, b: typeof before) => Math.hypot(...a.position.map((v, i) => v - b.position[i]));
    const center = (await page.locator('canvas').boundingBox())!;
    await page.mouse.move(center.x + center.width / 2, center.y + center.height / 2);
    await page.mouse.wheel(0, -500);
    const zoomed = await settle(page);
    expect(Math.abs(dist(before, zoomed))).toBeGreaterThan(0.5);
    const targetBefore = zoomed.target;
    await page.mouse.move(center.x + center.width / 2, center.y + center.height / 2);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(center.x + center.width / 2 + 90, center.y + center.height / 2 + 40, { steps: 10 });
    await page.mouse.up({ button: 'right' });
    const panned = await settle(page);
    expect(Math.hypot(...panned.target.map((v, i) => v - targetBefore[i]))).toBeGreaterThan(0.2);
  });

  test('T13 1280×720：干净总览、工艺图、详情滚动与关键控件', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await ready(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await expect(page.getByTestId('sim-badge')).toBeVisible();
    await expect(page.getByTestId('event-pump')).toBeVisible();
    const canvasBox = (await page.locator('canvas').boundingBox())!;
    for (const id of IDS) {
      const projected = await page.evaluate((target) => window.__mdtProjectBox!(target), id);
      expect(projected).not.toBeNull();
      for (const point of projected!.points) {
        expect(point.x).toBeGreaterThanOrEqual(4);
        expect(point.x).toBeLessThanOrEqual(canvasBox.width - 4);
        expect(point.y).toBeGreaterThanOrEqual(4);
        expect(point.y).toBeLessThanOrEqual(canvasBox.height - 4);
      }
    }
    await page.screenshot({ path: path.join(SHOTS, '08-overview-1280.png') });
    await page.getByTestId('view-diagram').click();
    await expect(page.getByTestId('process-diagram')).toBeVisible();
    await page.screenshot({ path: path.join(SHOTS, '09-diagram-1280.png') });
    await page.getByTestId('view-3d').click();
    await page.getByTestId('device-row-SU-01').click();
    await expect(page.getByTestId('details-panel')).toContainText('矿浆池');
    await page.screenshot({ path: path.join(SHOTS, '10-detail-1280.png') });
  });
});
