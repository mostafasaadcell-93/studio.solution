import { expect, test } from '@playwright/test';

import { visibleText } from './helpers';

test('legal pages open without an account (store links point here)', async ({ page }) => {
  for (const [doc, title] of [['privacy', 'Privacy Policy'], ['terms', 'Terms of Service'], ['how-it-works', 'How payments work']] as const) {
    await page.goto(`/legal/${doc}`);
    await expect(visibleText(page, title)).toBeVisible();
  }
});

test('an old or missing reset link explains what to do', async ({ page }) => {
  await page.goto('/reset-password');
  await expect(visibleText(page, 'This link has expired')).toBeVisible({ timeout: 15_000 });
});

test('welcome screen in Arabic is right-to-left', async ({ page }) => {
  await page.goto('/welcome');
  await page.evaluate(() => localStorage.setItem('ch.language', 'ar'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});
