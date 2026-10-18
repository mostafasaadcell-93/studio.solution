import { expect, type Browser, type Page } from '@playwright/test';

export const PASSWORD = 'demo-pass-123';
export const USERS = {
  admin: 'admin@demo.creativehub.app',
  client1: 'client1@demo.creativehub.app',
  client2: 'client2@demo.creativehub.app',
  creative1: 'creative1@demo.creativehub.app',
} as const;

/** A separate browser session (its own login), with page errors collected. */
export async function session(browser: Browser, opts: { wide?: boolean } = {}) {
  const ctx = await browser.newContext({ viewport: opts.wide ? { width: 1440, height: 1000 } : { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/websocket|realtime/i.test(m.text())) errors.push(m.text().slice(0, 500));
  });
  return { ctx, page, errors };
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto('/sign-in');
  const inputs = page.locator('input:visible');
  await inputs.nth(0).fill(email);
  await inputs.nth(1).fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).last().click();
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 20_000 });
}

/** Only visible matches: stacked screens keep hidden copies of their text. */
export const visibleText = (page: Page, text: string | RegExp) =>
  typeof text === 'string' ? page.locator(`text="${text}" >> visible=true`).first() : page.getByText(text).locator('visible=true').first();

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).locator('visible=true').first();
