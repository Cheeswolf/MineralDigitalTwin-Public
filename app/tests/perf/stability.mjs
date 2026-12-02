// T15: long-run stability. Default 30 minutes against a production preview.
// Usage: STABILITY_MINUTES=30 node tests/perf/stability.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(import.meta.dirname, '../task-007');
fs.mkdirSync(OUT, { recursive: true });
const URL = process.env.STABILITY_URL ?? 'http://localhost:5191/';
const MINUTES = Number(process.env.STABILITY_MINUTES ?? 30);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const devices = ['BN-01', 'FD-01', 'BM-01', 'SU-01', 'PU-01', 'CY-01'];

(async () => {
  const browser = await chromium.launch(
    process.env.PW_CHROMIUM_PATH
      ? { executablePath: process.env.PW_CHROMIUM_PATH, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }
      : { channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  );
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const failed = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('requestfailed', (r) => failed.push(r.url()));
  await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.__mdtSceneReady), null, { timeout: 60000 });

  const started = Date.now();
  const endAt = started + MINUTES * 60_000;
  const samples = [];
  let i = 0;
  let lastEvent = 0;
  let lastReset = 0;
  while (Date.now() < endAt) {
    i += 1;
    const elapsed = Date.now() - started;
    try {
      // Continuous interaction: select devices, toggle views, pause/resume.
      if (i % 2 === 0) {
        await page.getByTestId(`device-row-${devices[i % devices.length]}`).click().catch(() => {});
      }
      await page.getByTestId(i % 4 === 0 ? 'view-diagram' : 'view-3d').click().catch(() => {});
      await page.getByTestId('pause-toggle').click().catch(() => {});
      await page.getByTestId('pause-toggle').click().catch(() => {});
      if (elapsed - lastEvent > 120_000) {
        const event = ['event-pump', 'event-bearing', 'event-classification'][(i / 2) % 3 | 0];
        await page.getByTestId(event).click().catch(() => {});
        lastEvent = elapsed;
      }
      if (elapsed - lastReset > 300_000) {
        await page.getByTestId('reset-sim').click().catch(() => {});
        lastReset = elapsed;
      }
      const memory = await page.evaluate(() => (performance.memory ? performance.memory.usedJSHeapSize : null));
      const stats = await page.evaluate(() => window.__mdtStats?.() ?? null);
      const state = await page.evaluate(() => (window.__mdtState ? window.__mdtState() : null));
      samples.push({ t: elapsed, memory, stats, state, pageErrors: pageErrors.length, consoleErrors: consoleErrors.length, failed: failed.length });
    } catch (e) {
      samples.push({ t: elapsed, error: String(e) });
    }
    await sleep(15_000);
  }

  const result = {
    at: new Date().toISOString(),
    url: URL,
    requestedMinutes: MINUTES,
    actualMinutes: Math.round((Date.now() - started) / 6000) / 10,
    samples: samples.length,
    pageErrors,
    consoleErrors,
    failed,
    memoryFirst: samples[0]?.memory ?? null,
    memoryLast: samples.at(-1)?.memory ?? null,
    maxHistory: Math.max(...samples.map((s) => s.state?.history ?? 0)),
    minFps: Math.min(...samples.map((s) => s.stats?.fps ?? 999)),
    lastState: samples.at(-1)?.state ?? null,
    series: samples,
  };
  fs.writeFileSync(path.join(OUT, 'stability.json'), JSON.stringify(result, null, 2));
  await browser.close();
  console.log(JSON.stringify({ ...result, series: undefined }, null, 2));
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});

