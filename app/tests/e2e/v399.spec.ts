import { expect, test } from '@playwright/test';
import { mockNettskjema } from './mock';
import { caseOnlyThenAtlas, place, toFirstCase } from './helpers';

// ATLAS 3.9.9 (ruling B-26): layout and styling for attention, no question or form change.

test.use({ viewport: { width: 1600, height: 1000 } });

test('3.9.9: the placement field stands out until placed, carries no «Trykk her», and the reasoning stays closed until pressed', async ({ page }) => {
  await mockNettskjema(page);
  await toFirstCase(page, 'Fastlege');
  await caseOnlyThenAtlas(page);
  const box = page.locator('[data-place-box]').filter({ visible: true }).first();
  await expect(box).toBeVisible();
  // The mark is only for moving on, never on a placement (3.8).
  await expect(box.locator('[data-next-mark]')).toHaveCount(0);
  await place(page, 3);
  await expect(page.locator('[data-place-box]').filter({ visible: true })).toHaveCount(0);
  const reading = page.locator('[data-reading]').filter({ visible: true }).first();
  const toggle = reading.getByRole('button', { name: 'Les begrunnelsen' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(reading.getByRole('button', { name: 'Skjul begrunnelsen' })).toHaveAttribute('aria-expanded', 'true');
});

test('3.9.9: the record is two columns side by side (profile with the self-report, then the note), and the decision box echoes the form', async ({ page }) => {
  await mockNettskjema(page);
  await toFirstCase(page, 'Fastlege');
  await caseOnlyThenAtlas(page);
  const ws = page.locator('[data-record-workspace]').first();
  await ws.scrollIntoViewIfNeeded();
  const profile = ws.locator(':scope > div').nth(0);
  const record = ws.locator(':scope > div').nth(1);
  const a = await profile.boundingBox();
  const b = await record.boundingBox();
  expect(a, 'profile column').not.toBeNull();
  expect(b, 'record column').not.toBeNull();
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(4);
  expect(b!.x).toBeGreaterThan(a!.x + a!.width - 4);
  await expect(record.getByRole('heading', { name: 'Konsultasjonsnotat' })).toBeVisible();
  // The self-report sits under the profile, not in the note's tab.
  await expect(profile.getByRole('button', { name: /selvrapporten/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Ikke henvis' }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Lagre beslutning' }).filter({ visible: true }).first().click();
  // 3.10.9 (live test 17 Dec): the card lists the three things to do, the first marked as now, and is the only guide.
  await expect(page.locator('[data-decision-pause]')).toContainText('Trykk «Neste side» i skjemaet.');
  await expect(page.locator('[data-decision-steps]')).toHaveAttribute('data-decision-steps', '0');
  await expect(page.locator('[data-decision-step="now"]')).toContainText('Neste side');
  await expect(page.locator('[data-pg-step]')).toHaveCount(0);
});
