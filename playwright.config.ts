import { defineConfig } from '@playwright/test';

// Chrome (installed) for H.264 video; WebKit stands in for Safari.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  globalSetup: './tests/e2e/global-setup.ts',
  use: { baseURL: 'http://localhost:5180', viewport: { width: 1280, height: 720 } },
  webServer: { command: 'npx vite --port 5180 --strictPort', url: 'http://localhost:5180', reuseExistingServer: true },
  projects: [
    { name: 'chrome', use: { browserName: 'chromium', channel: 'chrome' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
