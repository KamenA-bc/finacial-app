import { test, expect } from '@playwright/test';

test.describe('Export UX E2E', () => {
    test.beforeEach(async ({ context, page }) => {
        await context.addCookies([
            {
                name: 'e2e-test-auth',
                value: 'true',
                url: 'http://localhost:3000',
            },
        ]);
        await page.goto('/');
    });

    test('opens export options (Excel, CSV, PDF) and closes cleanly', async ({ page }) => {
        const viewport = page.viewportSize();
        const isMobile = Boolean(viewport && viewport.width < 640);

        if (isMobile) {
            await page.getByRole('button', { name: 'Още' }).click();
            const exportEntry = page.getByRole('menuitem', { name: /експорт на данни/i });
            await expect(exportEntry).toBeVisible();
            await exportEntry.click();

            const dialog = page.getByRole('dialog', { name: /експорт на данни/i });
            await expect(dialog).toBeVisible();
            await expect(dialog).toHaveAttribute('aria-modal', 'true');
            await expect(dialog.getByRole('menuitem', { name: /excel/i })).toBeVisible();
            await expect(dialog.getByRole('menuitem', { name: /csv/i })).toBeVisible();
            await expect(dialog.getByRole('menuitem', { name: /pdf/i })).toBeVisible();
            await expect(dialog.getByText(/Как да импортирате в Google Sheets/)).toBeVisible();

            await page.keyboard.press('Escape');
            await expect(dialog).not.toBeVisible();
            return;
        }

        // Desktop: top-bar ExportDropdown
        const exportTrigger = page.getByRole('button', { name: /експорт|експортиране/i });
        await expect(exportTrigger).toBeVisible();
        await exportTrigger.click();

        const excelOption = page.getByRole('menuitem', { name: /excel/i });
        const csvOption = page.getByRole('menuitem', { name: /csv/i });
        const pdfOption = page.getByRole('menuitem', { name: /pdf/i });

        await expect(excelOption).toBeVisible();
        await expect(csvOption).toBeVisible();
        await expect(pdfOption).toBeVisible();

        await page.keyboard.press('Escape');
        await expect(excelOption).not.toBeVisible();
    });
});
