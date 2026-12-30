import { test, expect, type Page } from '@playwright/test';

const BASE_URL = (process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const MOCK_USER_ID = '11111111-1111-4111-8111-111111111111';

function buildUnsignedMockSessionCookie(): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      sub: MOCK_USER_ID,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'mock-autocomplete@test.local',
      exp: nowSec + 3600,
      iat: nowSec,
    })
  ).toString('base64url');
  const session = {
    access_token: `${header}.${payload}.mock`,
    refresh_token: 'mock-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: nowSec + 3600,
    user: {
      id: MOCK_USER_ID,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'mock-autocomplete@test.local',
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  };
  return `base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`;
}

async function resolveSupabaseProjectRef(page: Page): Promise<string | null> {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    try {
      const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname;
      const match = host.match(/^([a-z0-9-]+)\.supabase\.co$/i);
      if (match) return match[1];
    } catch {
      // fall through to script scan
    }
  }

  const scriptUrls = await page.evaluate(() =>
    Array.from(document.querySelectorAll('script[src]'))
      .map((el) => (el as HTMLScriptElement).src)
      .filter((src) => src.includes('/_next/static/'))
  );

  for (const src of scriptUrls) {
    try {
      const res = await page.request.get(src);
      if (!res.ok()) continue;
      const body = await res.text();
      const match = body.match(/https:\/\/([a-z0-9-]+)\.supabase\.co/i);
      if (match) return match[1];
    } catch {
      // ignore chunk read errors
    }
  }
  return null;
}

test.describe('Mobile Above-the-Fold Dashboard Layout', () => {
  test.beforeEach(async ({ context, page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await context.addCookies([
      {
        name: 'e2e-test-auth',
        value: 'true',
        url: BASE_URL,
      },
    ]);
    await page.goto(`${BASE_URL}/`);
  });

  test('places Quick Entry above the fold, KPIs side-by-side, profile ring + bottom tab bar + export modal with no overflow', async ({
    page,
  }) => {
    const quickHeading = page.getByRole('heading', { name: 'Бързо въвеждане' });
    await expect(quickHeading).toBeVisible();

    const quickCardBox = await quickHeading.locator('..').boundingBox();
    expect(quickCardBox, 'Expected Quick Entry card bounding box').not.toBeNull();
    expect(quickCardBox!.y).toBeLessThan(300);

    const dailyBox = await page.getByText('Дневна печалба').boundingBox();
    const monthlyBox = await page.getByText('Месечна печалба').boundingBox();
    expect(dailyBox).not.toBeNull();
    expect(monthlyBox).not.toBeNull();
    expect(Math.abs(dailyBox!.y - monthlyBox!.y)).toBeLessThan(16);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    // No Export button in the mobile top bar or bottom of feed
    await expect(page.getByRole('button', { name: /експортирай/i })).toHaveCount(0);

    // Top-right profile avatar opens minimal popover with sign-out ONLY
    const avatarBtn = page.getByRole('button', { name: 'Профил' });
    await expect(avatarBtn).toBeVisible();
    await avatarBtn.click();
    const profileMenu = page.getByRole('menu', { name: 'Профил' });
    await expect(profileMenu).toBeVisible();
    await expect(profileMenu.getByRole('menuitem', { name: 'Изход' })).toBeVisible();
    await expect(profileMenu.getByRole('menuitem')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(profileMenu).not.toBeVisible();

    // Persistent bottom tab bar with 3 tabs + "Още"
    const bottomNav = page.getByRole('navigation', { name: 'Основна навигация' });
    await expect(bottomNav).toBeVisible();
    await expect(bottomNav.getByRole('link', { name: 'Табло' })).toBeVisible();
    await expect(bottomNav.getByRole('link', { name: 'История' })).toBeVisible();
    await expect(bottomNav.getByRole('link', { name: 'Статистика' })).toBeVisible();

    // "Още" sheet shows ONLY "Експорт на данни" -> opens centered locking Export modal
    await bottomNav.getByRole('button', { name: 'Още' }).click();
    const moreMenu = page.getByRole('menu', { name: 'Още' });
    await expect(moreMenu).toBeVisible();
    await expect(moreMenu.getByRole('menuitem')).toHaveCount(1);
    await moreMenu.getByRole('menuitem', { name: /експорт на данни/i }).click();

    const exportDialog = page.getByRole('dialog', { name: 'Експорт на данни' });
    await expect(exportDialog).toBeVisible();
    await expect(exportDialog).toHaveAttribute('aria-modal', 'true');
    await expect(exportDialog.getByRole('menuitem', { name: /pdf/i })).toBeVisible();
    await expect(exportDialog.getByRole('menuitem', { name: /excel/i })).toBeVisible();
    await expect(exportDialog.getByRole('menuitem', { name: /csv/i })).toBeVisible();
    await exportDialog.getByRole('button', { name: 'Затвори' }).click();
    await expect(exportDialog).not.toBeVisible();
  });
});

test.describe('Decimal Keyboard Input & Progressive Inline Math Strip', () => {
  test.beforeEach(async ({ context, page }) => {
    await context.addCookies([
      {
        name: 'e2e-test-auth',
        value: 'true',
        url: BASE_URL,
      },
    ]);
    await page.goto(`${BASE_URL}/`);
  });

  test('supports text/decimal attributes, progressive reveal, comma addition, ÷2 split, and validation', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const incomeInput = page.locator('#quick-income-amount');
    await expect(incomeInput).toHaveAttribute('type', 'text');
    await expect(incomeInput).toHaveAttribute('inputmode', 'decimal');

    const toolbar = page.getByRole('toolbar', { name: 'Бързи изчисления' });
    await expect(toolbar).toHaveCount(0);

    await incomeInput.click();
    await expect(toolbar).toBeVisible();

    await incomeInput.fill('12,50');
    await page.getByRole('button', { name: 'Събиране (+)' }).click();
    await incomeInput.type('4,20');

    await expect(toolbar).toContainText('16,70');
    await page.getByRole('button', { name: 'Изчисли сумата' }).click();
    await expect(incomeInput).toHaveValue('16.70');

    await incomeInput.fill('38,40');
    await page.getByRole('button', { name: 'Раздели на 2' }).click();
    await expect(incomeInput).toHaveValue('19.20');

    await incomeInput.fill('12++');
    await page.getByRole('button', { name: 'Добави приход' }).click();
    await expect(page.getByText('Моля, въведете валидно число')).toBeVisible();

    await incomeInput.fill('0');
    await page.getByRole('button', { name: 'Добави приход' }).click();
    await expect(page.getByText('Сумата трябва да е по-голяма от 0')).toBeVisible();

    await page.getByRole('button', { name: /разход/i }).first().click();
    const expenseInput = page.locator('#quick-expense-amount');
    await expect(expenseInput).toHaveAttribute('type', 'text');
    await expect(expenseInput).toHaveAttribute('inputmode', 'decimal');

    expect(errors).toHaveLength(0);
  });
});

test.describe('0ms In-Memory Description Autocomplete', () => {
  test('filters mocked history, auto-fills category & flags on click and keyboard, and dismisses on Escape', async ({
    context,
    page,
  }) => {
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const mockedExpenses = [
      {
        id: 'mock-exp-1',
        date: todayIso,
        amount: 45.2,
        description: 'Lidl',
        category: 'Магазини (Храна/Вода)',
        is_work_expense: false,
        is_with_kami: true,
        is_with_others: false,
      },
      {
        id: 'mock-exp-2',
        date: todayIso,
        amount: 180,
        description: 'Хотел София',
        category: 'Фирмени разходи',
        is_work_expense: true,
        is_with_kami: false,
        is_with_others: false,
      },
    ];
    const mockedIncome = [
      {
        id: 'mock-inc-1',
        date: todayIso,
        amount: 950,
        description: 'Консултация',
        is_work_income: true,
        is_with_kami: false,
      },
    ];

    await context.addCookies([
      {
        name: 'e2e-test-auth',
        value: 'true',
        url: BASE_URL,
      },
    ]);

    await page.route('**/rest/v1/expense_entries*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockedExpenses),
      });
    });

    await page.route('**/rest/v1/income_entries*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockedIncome),
      });
    });

    await page.route('**/auth/v1/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: {
            id: MOCK_USER_ID,
            aud: 'authenticated',
            role: 'authenticated',
            email: 'mock-autocomplete@test.local',
          },
        }),
      });
    });

    await page.goto(`${BASE_URL}/`);
    const projectRef = await resolveSupabaseProjectRef(page);
    test.skip(!projectRef, 'Supabase project ref could not be detected from client bundle');

    await context.addCookies([
      {
        name: `sb-${projectRef}-auth-token`,
        value: buildUnsignedMockSessionCookie(),
        url: BASE_URL,
      },
    ]);

    await page.goto(`${BASE_URL}/`);
    await page.getByRole('button', { name: /разход/i }).first().click();

    const descInput = page.locator('#quick-expense-desc');
    await descInput.click();
    await descInput.fill('li');

    const listbox = page.getByRole('listbox', { name: 'Предложения за описание' });
    await expect(listbox).toBeVisible();
    const lidlOption = page.getByRole('option', { name: /Lidl/i });
    await expect(lidlOption).toContainText('Магазини (Храна/Вода)');
    await expect(lidlOption).toContainText('Kami');

    await lidlOption.click();
    await expect(descInput).toHaveValue('Lidl');
    await expect(page.locator('#quick-expense-category')).toHaveValue('Магазини (Храна/Вода)');
    await expect(page.getByRole('button', { name: 'Kami' })).toHaveAttribute('aria-pressed', 'true');

    // Keyboard Escape dismissal + ArrowDown & Enter selection without submitting form
    await descInput.fill('хот');
    await expect(listbox).toBeVisible();
    await descInput.press('Escape');
    await expect(listbox).toHaveCount(0);

    await descInput.press('ArrowDown');
    await expect(page.getByRole('option', { name: /Хотел София/i })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await descInput.press('Enter');

    await expect(descInput).toHaveValue('Хотел София');
    await expect(page.locator('#quick-expense-category')).toHaveValue('Фирмени разходи');
    await expect(page.getByRole('button', { name: 'Работни' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });
});
