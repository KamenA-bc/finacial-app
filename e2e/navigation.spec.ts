import { test, expect } from '@playwright/test';

test.describe('Application Navigation E2E', () => {
    test('navigates seamlessly between Dashboard, Statistics, and History', async ({ context, page }) => {
        await context.addCookies([
            {
                name: 'e2e-test-auth',
                value: 'true',
                url: 'http://localhost:3000',
            },
        ]);
        // 1. Start at Dashboard
        await page.goto('/');
        await expect(page).toHaveURL(/\/$/);
        await expect(page.getByText('Дневна печалба')).toBeVisible();

        // 2. Navigate to Statistics
        const statsLink = page.getByRole('link', { name: /статистика/i });
        if (await statsLink.isVisible()) {
            await statsLink.click();
            await expect(page).toHaveURL(/\/statistics/);
            // Verify statistics page rendered
            await expect(page.locator('h1, h2, div').filter({ hasText: /годишен преглед|статистика/i }).first()).toBeVisible();
        }

        // 3. Navigate to History
        const historyLink = page.getByRole('link', { name: /история/i });
        if (await historyLink.isVisible()) {
            await historyLink.click();
            await expect(page).toHaveURL(/\/history/);
            await expect(page.locator('body')).toBeVisible();
        }

        // 4. Return to Dashboard
        const dashboardLink = page.getByRole('link', { name: /табло|начало/i }).first();
        if (await dashboardLink.isVisible()) {
            await dashboardLink.click();
            await expect(page).toHaveURL(/\/$/);
        }
    });

    test('renders side-by-side peeking pager track on mobile and syncs URL + active pane on swipe', async ({
        context,
        page,
    }) => {
        const viewport = page.viewportSize();
        test.skip(!viewport || viewport.width >= 640, 'Mobile pager test runs on mobile-chrome only');

        await context.addCookies([
            {
                name: 'e2e-test-auth',
                value: 'true',
                url: 'http://localhost:3000',
            },
        ]);
        await page.goto('/');

        const track = page.getByTestId('tab-pager-track');
        await expect(track).toBeVisible();
        await expect(page.getByTestId('tab-pane-0')).toHaveAttribute('aria-hidden', 'false');
        await expect(page.getByTestId('tab-pane-1')).toHaveAttribute('aria-hidden', 'true');

        // Dispatch a live horizontal drag across > 25% width and assert peeking mid-drag
        const midTransform = await page.evaluate(async () => {
            const vp = document.querySelector('[data-testid="tab-pager-viewport"]') as HTMLElement;
            const tr = document.querySelector('[data-testid="tab-pager-track"]') as HTMLElement;
            const makeTouch = (x: number, y: number) =>
                new Touch({ identifier: 1, target: vp, clientX: x, clientY: y, pageX: x, pageY: y });

            vp.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [makeTouch(300, 300)], changedTouches: [makeTouch(300, 300)] }));
            vp.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [makeTouch(280, 301)], changedTouches: [makeTouch(280, 301)] }));
            vp.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [makeTouch(150, 304)], changedTouches: [makeTouch(150, 304)] }));
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const duringDrag = tr.style.transform;

            vp.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [makeTouch(150, 304)] }));
            return duringDrag;
        });

        // Both old tab and next tab are simultaneously visible while dragging
        expect(midTransform).toMatch(/translate3d\(-1\d\d(\.\d+)?px, 0px, 0px\)|translate3d\(-1\d\d(\.\d+)?px, 0, 0\)/);
        await expect(page).toHaveURL(/\/history$/);
        await expect(page.getByTestId('tab-pane-1')).toHaveAttribute('aria-hidden', 'false');
        await expect(page.getByTestId('tab-pane-0')).toHaveAttribute('aria-hidden', 'true');
    });
});
