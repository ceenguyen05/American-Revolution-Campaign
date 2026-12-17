/** Shared by the specs that go through Title > Campaign. Not a spec itself. */
import { expect, type Page } from '@playwright/test';

/**
 * Presses Campaign in the title menu and waits for the mission select. A new game asks first
 * who the player is in the missions without a named figure; that screen is answered here.
 */
export async function pressCampaign(page: Page): Promise<void> {
  await page.getByTestId('menu-campaign').click();
  const picker = page.getByTestId('character-select');
  const select = page.getByTestId('mission-select');
  await expect(picker.or(select)).toBeVisible();
  if (await picker.isVisible()) {
    await page.getByTestId('character-male').click();
    await page.getByTestId('character-begin').click();
  }
  await expect(select).toBeVisible();
}

/** Answers the character screen that comes up before a choice mission with no pick on record. */
export async function answerCharacter(page: Page, sex: 'male' | 'female' = 'male'): Promise<void> {
  await expect(page.getByTestId('character-select')).toBeVisible();
  await page.getByTestId(`character-${sex}`).click();
  await page.getByTestId('character-begin').click();
}
