import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:3000';

test.use({ viewport: { width: 390, height: 844 } });

test.describe('Recap route E2E', () => {
  test.beforeEach(async ({ context }) => {
    await context.addCookies([
      {
        name: 'e2e-test-auth',
        value: 'true',
        url: BASE_URL,
      },
    ]);
  });

  test('renders empty state for current year and closes away from /recap', async ({
    page,
  }) => {
    const currentYear = new Date().getFullYear();

    await page.goto(`/recap/${currentYear}`);
    await expect(page).toHaveURL(new RegExp(`/recap/${currentYear}$`));

    await expect(
      page.getByText(/Още няма достатъчно записи/),
    ).toBeVisible();

    const closeButton = page.getByRole('button', { name: 'Затвори' });
    await expect(closeButton).toBeVisible();
    await closeButton.click();

    await expect(page).not.toHaveURL(/\/recap\//);
  });

  test('renders not-found page for malformed period', async ({ page }) => {
    await page.goto('/recap/abcd');
    await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /could not be found/i }),
    ).toBeVisible();
    await expect(
      page.locator('[aria-roledescription="story"]'),
    ).toHaveCount(0);
  });

  test('renders not-found page for future year period', async ({ page }) => {
    const futureYear = new Date().getFullYear() + 1;
    await page.goto(`/recap/${futureYear}`);
    await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /could not be found/i }),
    ).toBeVisible();
    await expect(
      page.locator('[aria-roledescription="story"]'),
    ).toHaveCount(0);
  });

  test('hides year recap button on statistics page for empty user', async ({
    page,
  }) => {
    await page.goto('/statistics');
    await expect(page).toHaveURL(/\/statistics$/);
    await expect(
      page.getByRole('link', { name: 'Преглед на годината' }),
    ).toHaveCount(0);
  });
});
