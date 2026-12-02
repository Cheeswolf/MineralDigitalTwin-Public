// T14: headed real-GPU performance sample. Requires a production preview on 5191.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(import.meta.dirname, '../task-007');
fs.mkdirSync(OUT, { recursive: true });
const URL = process.env.PERF_URL ?? 'http://localhost:5191/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch(
    process.env.PW_CHROMIUM_PATH
      ? { executablePath: process.env.PW_CHROMIUM_PATH, headless: false, args: ['--ignore-gpu-blocklist'] }
      : { channel: 'chrome', headless: false, args: ['--ignore-gpu-blocklist'] },
  );
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.__mdtSceneReady), null, { timeout: 60000 });
  await sleep(10_000); // warm-up
  const sample = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const frames = [];
        let last = performance.now();
        const start = last;
        const tick = (now) => {
          frames.push(now - last);
          last = now;
          if (now - start < 60_000) requestAnimationFrame(tick);
          else resolve({ frames, durationMs: now - start });
        };
        requestAnimationFrame(tick);
      }),
  );
  const stats = await page.evaluate(() => window.__mdtStats?.() ?? null);
  const sorted = [...sample.frames].sort((a, b) => a - b);
  const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
  const avg = sample.frames.reduce((a, b) => a + b, 0) / sample.frames.length;
  const result = {
    at: new Date().toISOString(),
    url: URL,
    viewport: '1440x900',
    durationMs: Math.round(sample.durationMs),
    frames: sample.frames.length,
    fpsMedian: Math.round(1000 / q(0.5)),
    fpsAvg: Math.round(1000 / avg),
    frameP50ms: Math.round(q(0.5) * 10) / 10,
    frameP95ms: Math.round(q(0.95) * 10) / 10,
    calls: stats?.calls ?? null,
    triangles: stats?.triangles ?? null,
    dpr: stats?.dpr ?? null,
    renderer: stats?.renderer ?? null,
    errors,
  };
  fs.writeFileSync(path.join(OUT, 'perf.json'), JSON.stringify(result, null, 2));
  await page.screenshot({ path: path.join(OUT, 'after/12-perf-overview.png') });
  await browser.close();
  console.log(JSON.stringify(result, null, 2));
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});


