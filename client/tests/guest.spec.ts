import { test, expect } from '@playwright/test';
import { mockAuthApi } from './mockApi';

// Temporary guest mode (ENABLE_GUEST_MODE, on by default in builds while Google sign-in is set up).
test('a guest reaches the board after accepting fair play, and can leave', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await mockAuthApi(page, { loggedIn: false });
  await page.goto('/#/login');

  await page.getByTestId('guest-login').click();

  // Guests accept the policy too.
  await expect(page).toHaveURL(/#\/fair-play/);
  await page.getByTestId('policy-scroll').evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.getByTestId('accept-fair-play').click();

  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('current-user')).toHaveText('Guest');

  // Same tab: a reload keeps guest mode.
  await page.reload();
  await expect(page.getByTestId('board')).toBeVisible();

  await page.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(/#\/login/);
  await page.goto('/');
  await expect(page).toHaveURL(/#\/welcome/);
});
