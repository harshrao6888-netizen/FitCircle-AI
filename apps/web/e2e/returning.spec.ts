import { expect, test } from '@playwright/test';
import { signIn, TIMEZONE } from './helpers';

test.use({ timezoneId: TIMEZONE });

/** Desktop: the same user signs in again; data persisted and the sidebar layout works. */
test('returning user on desktop', async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveURL(/\/$/);
  const sidebar = page.getByRole('navigation', { name: 'Main' }).first();
  await expect(sidebar).toBeVisible();
  await expect(page.getByText('1 / 3')).toBeVisible();

  await sidebar.getByRole('link', { name: 'AI Coach' }).click();
  await expect(page.getByText('Personalised')).toBeVisible();
  await expect(page.getByText('Is my bench press improving?')).toBeVisible();

  await sidebar.getByRole('link', { name: 'Progress' }).click();
  await expect(page.getByText('79.4 kg').first()).toBeVisible();

  // Sign out: protected pages send you back to the login page.
  await sidebar.getByRole('link', { name: 'Profile' }).click();
  await page.getByRole('button', { name: /^Sign out$/ }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/progress');
  await expect(page).toHaveURL(/\/login/);
});
