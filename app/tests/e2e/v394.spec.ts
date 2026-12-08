import { expect, test } from '@playwright/test';
import { mockNettskjema } from './mock';
import { answerOnSummary, caseOnlyThenAtlas, frame, panel, place, toFirstCase } from './helpers';

// 3.9.4 (pilot session 3, 4 December): a GP who did not refer Kari came to «Din plan», where the one possible plan
// looked like a plain card, «Lagre plan» stayed grey, the form was put away, and nothing on the page led on.
test('a GP who does not refer Kari gets from the decision to the summary without a dead end', async ({ page }) => {
  await mockNettskjema(page);
  await toFirstCase(page);
  await caseOnlyThenAtlas(page);
  await place(page, 3);
  await page.getByLabel('Ikke henvis', { exact: true }).check({ force: true });
  await page.getByRole('button', { name: 'Lagre beslutning' }).click();
  // The questions on the decision, in the form; then on.
  await expect(panel(page)).toBeVisible();
  await frame(page).locator('#next').click();
  await frame(page).locator('#next').click();
  await page.locator('[data-decision-stuck]').click();
  await page.locator('[data-decision-pause]').getByRole('button', { name: 'Jeg har svart' }).click();
  await page.getByRole('button', { name: 'Fortsett' }).click();
  await expect(page.getByRole('heading', { name: 'Din plan', level: 1 })).toBeVisible();
  // The one plan is already chosen, and the next press is marked.
  await expect(page.getByLabel('Følg opp i allmennpraksis')).toBeChecked();
  const save = page.getByRole('button', { name: 'Lagre plan' });
  await expect(save).toBeEnabled();
  await expect(page.locator('[data-next-mark]').filter({ has: save })).toBeVisible();
  await save.click();
  const on = page.getByRole('button', { name: 'Gå til oppsummeringen' });
  await expect(page.locator('[data-next-mark]').filter({ has: on })).toBeVisible();
  await on.click();
  // The summary holds the rest of the form, and the case ends there.
  await answerOnSummary(page);
  await expect(page.locator('[data-case-prompt="kari"]')).toBeVisible();
});

test('a locked case names the case just before it, not the case in progress', async ({ page }) => {
  await mockNettskjema(page);
  await toFirstCase(page);
  await page.goto('/#/studie/liste');
  await expect(page.getByRole('heading', { level: 1, name: 'Timeliste i dag' })).toBeVisible();
  await expect(page.locator('[data-list-case="erlend"]')).toContainText('Åpnes når du er ferdig med Kari');
  await expect(page.locator('[data-list-case="astrid"]')).toContainText('Åpnes når du er ferdig med Erlend');
  await expect(page.locator('[data-list-case="torbjorn"]')).toContainText('Åpnes når du er ferdig med Astrid');
});
