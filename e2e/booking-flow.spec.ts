import { expect, test } from '@playwright/test';

import { button, login, session, USERS, visibleText } from './helpers';

/**
 * The whole money path with 3 people: client1 books Karim Haddad (creative1), pays the 30% deposit and the
 * balance (test payments), they chat, the admin fast-forwards past the job, the client confirms and reviews,
 * Karim withdraws and the admin marks the payout as sent.
 * Needs a TEST project with fresh demo data (npm run seed:demo) and test payments allowed.
 */
test('booking from request to payout', async ({ browser }) => {
  const client = await session(browser);
  const creative = await session(browser);
  const admin = await session(browser, { wide: true });
  const c = client.page;
  const k = creative.page;
  const a = admin.page;

  // 1. Client asks Karim for a quote (wedding, the 20th of next month, 4:00 PM)
  await login(c, USERS.client1);
  await c.getByRole('tab', { name: 'Explore' }).click();
  await visibleText(c, 'Karim Haddad').click();
  await button(c, 'Request a quote').click();
  await visibleText(c, 'Wedding').click();
  await c.getByRole('button', { name: /^Date/ }).first().click();
  await button(c, 'Next month').click();
  await c.getByRole('button', { name: /\b20 / }).first().click();
  await button(c, 'Done').click();
  await c.getByRole('button', { name: /^Start/ }).first().click();
  await c.getByText('4:00 PM', { exact: true }).locator('visible=true').first().click();
  await c.getByRole('radio', { name: 'Essential' }).click();
  await c.getByRole('checkbox').first().click();
  await button(c, 'Send request').click();
  await expect(c).toHaveURL(/bookings/);

  // 2. Karim sends the quote
  await login(k, USERS.creative1);
  await button(k, 'Send quote').click();
  await button(k, /^Send quote ·/).click();
  await expect(k).toHaveURL(/today|requests/);

  // 3. Client pays the 30% deposit → contact unlocks
  await c.reload();
  await visibleText(c, 'Review quote →').click();
  await button(c, /deposit with Whish/).click();
  await button(c, 'Simulate successful payment').click();
  await button(c, 'View booking').click();
  await expect(c).toHaveURL(/\/booking\//);
  const bookingPath = new URL(c.url()).pathname;
  const bookingId = bookingPath.split('/').pop()!;
  await expect(visibleText(c, 'Contact unlocked')).toBeVisible();

  // 4. They chat
  await button(c, 'Chat').click();
  // Regression: booking + chat both watch the booking live; this used to crash the chat.
  await expect(c.getByPlaceholder(/Message/)).toBeVisible();
  await c.getByPlaceholder(/Message/).fill('Hi Karim! Can you share the plan for the day?');
  await button(c, 'Send').click();
  await k.goto(bookingPath.replace('/booking/', '/chat/'));
  await expect(visibleText(k, /Can you share the plan/)).toBeVisible();
  await k.getByPlaceholder(/Message/).fill('Of course. Ceremony at 5, dinner at 8.');
  await button(k, 'Send').click();
  await expect(visibleText(c, /Ceremony at 5/)).toBeVisible({ timeout: 20_000 });

  // 5. Client pays the 70% balance
  await c.goto(bookingPath);
  await button(c, /^Pay balance/).click();
  await button(c, 'Simulate successful payment').click();
  await button(c, 'View booking').click();
  await expect(visibleText(c, 'Paid in full')).toBeVisible();

  // 6. Admin moves the job into the past and runs the scheduled jobs
  await login(a, USERS.admin);
  await a.goto(`/admin/bookings/${bookingId}`);
  await expect(visibleText(a, /Ceremony at 5/)).toBeVisible(); // chat transcript for disputes
  const now = new Date();
  const jobDay = new Date(now.getFullYear(), now.getMonth() + 1, 20);
  const days = Math.ceil((jobDay.getTime() - now.getTime()) / 86_400_000) + 1;
  await button(a, 'Move dates back').click();
  await a.locator('input:visible, textarea:visible').last().fill(String(days));
  await a.getByRole('button', { name: 'Confirm', exact: true }).last().click();
  await button(a, 'Run scheduled jobs now').click();
  await a.waitForTimeout(2000);

  // 7. Client confirms and reviews (a phone number in the review is blocked)
  await c.goto(bookingPath);
  await button(c, 'Confirm job done').click();
  await button(c, 'Leave a review').click();
  await button(c, '5 stars').click();
  await visibleText(c, 'Punctual').click();
  const reviewBox = c.locator('textarea:visible').first();
  await reviewBox.fill('Amazing work, call me on 71 234 567');
  await expect(visibleText(c, /can.t be shared/)).toBeVisible();
  await reviewBox.fill('Amazing work, calm and on time. Highly recommend!');
  await button(c, 'Post review').click();
  await c.waitForTimeout(2000);

  // 8. Karim withdraws his $810 (900 − 10% commission)
  await k.goto('/wallet');
  await expect(visibleText(k, '$810')).toBeVisible();
  await button(k, 'Withdraw to Whish').click();
  await k.getByRole('button', { name: /^Withdraw \$/ }).click();
  await k.waitForTimeout(2000);

  // 9. Admin sends it from Whish and records the reference
  await a.goto('/admin');
  await visibleText(a, 'Mark as sent').click();
  await a.locator('input:visible, textarea:visible').last().fill('WH-TEST-0001');
  await a.getByRole('button', { name: 'Confirm', exact: true }).last().click();
  await a.waitForTimeout(2000);

  const noise = (e: string) => /realtime|websocket|useNativeDriver/i.test(e);
  expect(client.errors.filter((e) => !noise(e))).toEqual([]);
  expect(creative.errors.filter((e) => !noise(e))).toEqual([]);
  expect(admin.errors.filter((e) => !noise(e))).toEqual([]);
});
