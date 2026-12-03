import { expect, test } from '@playwright/test';

test('boots with the official title and version footer', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('American Revolution: Campaign');
  await expect(page.getByTestId('version')).toHaveText('v1.0.0');
});
