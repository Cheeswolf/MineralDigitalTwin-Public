import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 5190);
const PREVIEW = process.env.E2E_PREVIEW === '1';
const baseURL = `http://127.0.0.1:${PORT}`;
const executablePath = process.env.PW_CHROMIUM_PATH;
const launchOptions = executablePath
  ? { executablePath, args: ['--ignore-gpu-blocklist'] }
  : { channel: 'chrome', args: ['--ignore-gpu-blocklist'] };

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'test-results/html' }]],
  outputDir: 'test-results/artifacts',
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions,
  },
  webServer: {
    command: PREVIEW ? 'npm run preview' : 'npm run dev',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { PORT: String(PORT) },
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      testIgnore: /webgl-fallback\.spec\.ts/,
    },
    {
      name: 'no-webgl',
      use: { ...devices['Desktop Chrome'], launchOptions: { ...launchOptions, args: [...(launchOptions.args ?? []), '--disable-webgl', '--disable-webgl2'] } },
      testMatch: /webgl-fallback\.spec\.ts/,
    },
  ],
});
