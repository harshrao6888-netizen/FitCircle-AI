import { expect, test } from '@playwright/test';
import { signIn, TIMEZONE, todayWeekday } from './helpers';

test.use({ timezoneId: TIMEZONE });

/**
 * The spec §12 journey for a first-time user (mobile viewport): sign in → onboarding →
 * routine for today → workout with autosave → summary → history and records → weigh-in →
 * coach (consent, streamed reply) → dashboard.
 */
test('first-time user journey', async ({ page }) => {
  await signIn(page);

  // Onboarding (the E2E tables were reset, so there's no profile yet).
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel('Full name').fill('E2E Tester');
  await page.getByLabel('Age').fill('30');
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.getByRole('radio', { name: /Metric/ }).click();
  await page.getByLabel('Height (cm)').fill('175');
  await page.getByLabel('Current weight (kg)').fill('80');
  await page.getByLabel(/Target weight/).fill('75');
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.getByRole('radio', { name: /Strength improvement/ }).click();
  await page.getByRole('radio', { name: /Intermediate/ }).click();
  await page.getByLabel('Workouts per week').selectOption('3');
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.getByLabel('Dietary preference').selectOption({ label: 'Vegetarian' });
  await page.getByLabel('Timezone').selectOption(TIMEZONE);
  await page.getByRole('button', { name: /Finish/ }).click();

  // New user dashboard: empty states, no placeholder numbers.
  await expect(page.getByRole('heading', { name: /E2E/ })).toBeVisible();
  await expect(page.getByText('Rest day')).toBeVisible();
  await expect(page.getByText('Log your first workout')).toBeVisible();

  // A routine scheduled for today.
  await page.goto('/routines/new');
  await page.getByLabel('Routine name').fill('E2E Push');
  await page.getByRole('button', { name: new RegExp(`^${todayWeekday()}`) }).click();
  await page.getByRole('button', { name: /Add exercises/ }).click();
  await page.getByLabel('Search exercises').fill('bench press');
  await page.getByRole('button', { name: /^Barbell Bench Press/ }).click();
  await page.getByRole('button', { name: /^Add 1/ }).click();
  await page.getByRole('button', { name: 'Create routine' }).click();
  await expect(page).toHaveURL(/\/workout$/);

  // Start it from the dashboard, log one set, finish.
  await page.goto('/');
  await expect(page.getByText('E2E Push')).toBeVisible();
  await page.getByRole('button', { name: 'Start workout' }).click();
  await expect(page).toHaveURL(/\/workout\/active/);
  await page.getByLabel('Set 1 weight (kg)').fill('60');
  await page.getByLabel('Set 1 reps').fill('8');
  await page.getByRole('checkbox', { name: 'Set 1 done' }).click();
  // Autosave survives a reload.
  await page.waitForTimeout(2500);
  await page.reload();
  await expect(page.getByLabel('Set 1 weight (kg)')).toHaveValue('60');
  await expect(page.getByRole('checkbox', { name: 'Set 1 done' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.getByRole('button', { name: /Finish/ }).click();
  // Two planned sets weren't done: confirm.
  await page.getByRole('dialog').getByRole('button', { name: 'Finish' }).click();
  await expect(page).toHaveURL(/\/summary/);
  await expect(page.getByText(/480/)).toBeVisible(); // volume 60 × 8

  // History and records.
  await page.goto('/history');
  await expect(page.getByText('E2E Push')).toBeVisible();
  await page.goto('/records');
  await expect(page.getByText('Barbell Bench Press').first()).toBeVisible();
  await expect(page.getByText('60 kg × 8').first()).toBeVisible();

  // Weigh-in.
  await page.goto('/progress');
  await page
    .getByRole('button', { name: /Log weight/ })
    .first()
    .click();
  await page.getByLabel('Weight (kg)').fill('79.4');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('79.4 kg').first()).toBeVisible();

  // Coach: consent sheet on first visit, then a streamed (mock) reply with personal data.
  await page.goto('/coach');
  await page.getByRole('button', { name: 'Allow personalised coaching' }).click();
  await page.getByRole('button', { name: /New chat/ }).click();
  await expect(page).toHaveURL(/\/coach\/.+/);
  await page.getByLabel('Message the coach').fill('Is my bench press improving?');
  await page.getByRole('button', { name: /Send/ }).click();
  await expect(page.getByText(/received your message and your training data/)).toBeVisible();
  await expect(page.getByText(/19 of 20 messages left today/)).toBeVisible();

  // Dashboard reflects everything.
  await page.goto('/');
  await expect(page.getByText('1 / 3')).toBeVisible();
  await expect(page.getByText('79.4 kg')).toBeVisible();
  await expect(page.getByRole('link', { name: /E2E Push/ })).toBeVisible();
  await expect(page.getByText('Log your first workout')).toHaveCount(0);
});
