import { expect, type Page } from '@playwright/test';

export const TIMEZONE = 'Asia/Kolkata';

/** Today's weekday name in the test timezone, e.g. "Monday". */
export const todayWeekday = () =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: TIMEZONE }).format(new Date());

export async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(process.env.E2E_EMAIL!);
  await page.getByLabel('Password').fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
