import { expect, test } from '@playwright/test';
import { mockNettskjema } from './mock';
import { startCase, toFirstCase } from './helpers';

test.use({ viewport: { width: 1600, height: 1000 } });

// 3.10.2: the record as three cards; the guide before ATLAS follows what the participant has opened.
test('3.10.2: the note, medicines and history are cards; opening them marks them and moves the guide on', async ({ page }) => {
  await mockNettskjema(page);
  await toFirstCase(page, 'Fastlege');
  await startCase(page);
  const cards = page.locator('[data-record-cards]');
  await expect(cards.locator('[data-record-part]')).toHaveCount(3);
  await expect(cards.locator('[data-record-count]')).toHaveAttribute('data-record-count', '1');
  const guide = page.locator('[data-page-guide]');
  await expect(guide.locator('[data-pg-step="now"]')).toContainText('Om saken');
  await cards.locator('[data-record-open="meds"]').click();
  await expect(guide.locator('[data-pg-step="now"]')).toContainText('legemidlene og historikken');
  await cards.locator('[data-record-open="history"]').click();
  await expect(cards.locator('[data-record-count]')).toHaveAttribute('data-record-count', '3');
  await expect(cards.locator('[data-record-unseen]')).toHaveCount(0);
  await expect(guide.locator('[data-pg-step="now"]')).not.toContainText('legemidlene og historikken');
});
