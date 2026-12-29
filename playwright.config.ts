import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for End-to-End browser testing.
 * Runs tests against the local Next.js dev server.
 */
export default defineConfig({
    testDir: './e2e',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: 1,
    reporter: 'list',
    timeout: 30000,
    use: {
        baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:3000',
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
    },
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },
        {
            name: 'mobile-chrome',
            use: { ...devices['Pixel 5'] },
        },
    ],
    ...(process.env.PLAYWRIGHT_TEST_BASE_URL
        ? {}
        : {
              webServer: {
                  command: 'npm run dev',
                  url: 'http://localhost:3000',
                  reuseExistingServer: !process.env.CI,
                  timeout: 120000,
              },
          }),
});
