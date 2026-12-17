// ATLAS 3.10 (ruling B-27): button-sized choices, the grey tick, one «Trykk her», the referral page, no «Sendt» page.
import { expect, test, type Page } from '@playwright/test';
import { HOME_HEADING, confirmPage1, openCurrentCase, panel, place, showAllParts, startCase } from './helpers';

type Role = 'fastlege' | 'dps-kliniker';
const ORDER = ['kari', 'erlend', 'astrid'];
const STEP: Record<string, string> = { kari: 'S3', erlend: 'S4', astrid: 'S5', torbjorn: 'S7' };

test.use({ viewport: { width: 1600, height: 1000 } });

async function seed(page: Page, role: Role, at: string, extra: Record<string, unknown> = {}) {
  const done = ORDER.slice(0, ORDER.indexOf(at));
  const sent = (steg: string) => ({ status: 'sent', at: '2026-10-20T00:00:00.000Z', steg, via: 'panel' });
  const ledger: Record<string, object> = { S1: sent('S1') };
  for (const c of done) ledger[STEP[c]] = sent(`${STEP[c]}-etter`);
  const state = {
    v: 2,
    roleChoice: role,
    intervju: 'Nei',
    studienavn: 'Ivrig ugle 42',
    furthest: at,
    route: 'panel',
    ledger,
    visAtlas: Object.fromEntries(done.map((c) => [c, true])),
    page1: {},
    phase: Object.fromEntries(done.map((c) => [c, 'done'])),
    gp: {},
    dps: {},
    tour: { part: 0, step: 0, done: true, started: true },
    extra: {},
    prompts: Object.fromEntries(done.map((c) => [c, 'later'])),
    feedbackSent: [],
    ...extra,
  };
  await page.addInitScript((s) => {
    if (!window.sessionStorage.getItem('seeded')) {
      window.localStorage.setItem('atlas.study.v2', JSON.stringify(s));
      window.sessionStorage.setItem('atlas.preview', 'true');
      window.sessionStorage.setItem('seeded', '1');
    }
  }, state);
}

const form = (page: Page) => panel(page).locator('form');

async function toAtlas(page: Page) {
  await page.goto('/#/studie/hjem');
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
  await openCurrentCase(page);
  await startCase(page);
  for (let i = 0; i < 4; i++) {
    if (await panel(page).locator('[data-next-step="show-atlas"]').isVisible()) break;
    for (const g of await form(page).getByRole('radiogroup').all()) {
      const four = g.getByRole('radio', { name: '4', exact: true });
      const undecided = g.getByRole('radio', { name: 'Ikke bestemt', exact: true });
      if (await four.count()) await four.check({ force: true });
      else if (await undecided.count()) await undecided.check({ force: true });
    }
    await form(page).getByRole('button', { name: 'Neste', exact: true }).click();
  }
  await confirmPage1(page);
  await panel(page).getByRole('button', { name: 'Vis ATLAS' }).click();
  await page.waitForTimeout(1800);
}


test('3.10: choices are button-sized with a mark, and the guide marks «Omtalt» with a grey tick', async ({ page }) => {
  await seed(page, 'fastlege', 'kari');
  await toAtlas(page);
  await showAllParts(page);
  const henvis = page.locator('[data-section="decision"] label').filter({ hasText: 'Henvis' }).first();
  const box = await henvis.boundingBox();
  expect(box && box.width).toBeLessThanOrEqual(262);
  await expect(page.locator('[data-section="decision"] [data-choice-dot]').first()).toBeVisible();
  await expect(page.locator('[data-section="guide"] [data-guide-mark="on"]').first()).toBeVisible();
});

test('3.10: while the reading waits for the form, one «Trykk her», on «Åpne skjemaet»', async ({ page }) => {
  await seed(page, 'fastlege', 'erlend');
  await toAtlas(page);
  await place(page, 3);
  await page.getByRole('button', { name: /Mot veilederen/ }).first().click();
  const pause = page.locator('[data-form-pause]').filter({ visible: true });
  await expect(pause).toBeVisible();
  await expect(page.locator('[data-next-mark]').filter({ visible: true })).toHaveCount(1);
  await expect(pause.locator('[data-next-mark]').getByRole('button', { name: 'Åpne skjemaet' })).toBeVisible();
});

test('3.10: the referral page has three steps, the record beside it, no pins; a send stays on the page', async ({ page }) => {
  await seed(page, 'fastlege', 'kari');
  await toAtlas(page);
  await showAllParts(page);
  await place(page, 3);
  await page.getByRole('radio', { name: 'Henvis', exact: true }).filter({ visible: true }).first().check({ force: true });
  await page.getByRole('button', { name: 'Lagre beslutning' }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Skriv henvisningen' }).filter({ visible: true }).first().click();
  // B-28a (3): fields the case leaves empty by design (Kari's «Risikovurdering») are not named or ringed; the question to
  // DPS, the GP's own to write, is (check 35).
  await expect(page.locator('[data-referral-steps]')).toHaveAttribute('data-referral-steps', 'fill');
  await expect(page.locator('[data-referral-steps]')).toContainText('Spørsmål til DPS');
  await expect(page.locator('[data-referral-steps]')).not.toContainText('Risikovurdering');
  await expect(page.locator('[data-next-field]')).toHaveCount(1);
  await expect(page.locator('[data-referral-aside] [data-record-column]')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Notat og journal' })).toHaveCount(0);
  await expect(page.locator('[data-referral-draft] [data-guide-pin]')).toHaveCount(0);
  await page.locator('[data-next-field] textarea').fill('Ber om vurdering.');
  // Then «Se over Fra ATLAS» until that block has been read, then «Send» (coherence review).
  await expect(page.locator('[data-referral-steps]')).toHaveAttribute('data-referral-steps', /look|send/);
  await page.locator('[data-section="fra-atlas"]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-referral-steps]')).toHaveAttribute('data-referral-steps', 'send', { timeout: 6000 });
  await page.getByRole('button', { name: /^Send henvisning/ }).click();
  await expect(page).toHaveURL(/\/studie\/sak\/kari\/henvisning$/);
  await expect(page.locator('[data-referral-sent-line]')).toBeVisible();
  await expect(page.locator('[data-decision-pause]')).toBeVisible();
});

test('3.10: Astrid’s new referral: the guide once at the top, no side panel, and a «Nå» line for this page', async ({ page }) => {
  await seed(page, 'fastlege', 'astrid', {
    ledger: {
      S1: { status: 'sent', at: '2026-10-20T00:00:00.000Z', steg: 'S1', via: 'panel' },
      S3: { status: 'sent', at: '2026-10-20T00:00:00.000Z', steg: 'S3-etter', via: 'panel' },
      S4: { status: 'sent', at: '2026-10-20T00:00:00.000Z', steg: 'S4-etter', via: 'panel' },
      S5: { status: 'sent', at: '2026-10-20T00:00:00.000Z', steg: 'S5-etter', via: 'panel' },
    },
    visAtlas: { kari: true, erlend: true, astrid: true },
    phase: { kari: 'done', erlend: 'done', astrid: 'reply' },
    gp: { astrid: { tags: [], description: '', decisionReason: '', messages: [], planReason: '', plan: 'henvisPaNytt', planSaved: true } },
  });
  await page.goto('/#/studie/sak/astrid/henvisning');
  await expect(page.locator('[data-guide-strip]')).toBeVisible();
  await expect(page.locator('aside[aria-label="ATLAS"]')).toHaveCount(0);
  await expect(page.locator('[data-case-remaining]')).toContainText('skriv den nye henvisningen');
  await page.getByRole('button', { name: /^Send henvisning/ }).click();
  await expect(page).toHaveURL(/\/studie\/sak\/astrid\/oppsummering$/);
});

for (const role of ['fastlege', 'dps-kliniker'] as const) {
  test(`3.10 (B-28): Astrid’s ATLAS sits in the task boxes, not a side panel (${role})`, async ({ page }) => {
    await seed(page, role, 'astrid');
    await toAtlas(page);
    // No ATLAS side panel; the guide is the one part in «Oppgaven din».
    await expect(page.locator('aside[aria-label="ATLAS"]')).toHaveCount(0);
    await expect(page.locator('[data-task-modules] [data-section="guide"]')).toHaveCount(1);
    await expect(page.locator('[data-guide-step]')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Vis alle delene' })).toHaveCount(0);
    // Her own task line and a «Nå» line that fits a guide already open.
    // The one part to read ticks after it has been open a little over a second (check 35); then the line says what is next.
    await expect(page.getByText(/0 av 1 gjort/)).toHaveCount(0, { timeout: 6000 });
    await expect(page.getByText(/^Neste:/).first()).toBeVisible();
  });

  test(`3.10 (B-28): review mode keeps Astrid’s ATLAS panel (${role})`, async ({ page }) => {
    await page.goto(`/#/gjennomgang/${role === 'fastlege' ? 'fastlege' : 'dps'}/sak/astrid/${role === 'fastlege' ? 'konsultasjon' : 'vurdering'}`);
    await expect(page.locator('[data-section="guide"]').first()).toBeVisible();
    await expect(page.locator('[data-task-modules]')).toHaveCount(0);
  });
}

test('3.10.8 (L9, L10): the referral and the record share the width, and «Gå til» takes the cursor to the empty field', async ({ page }) => {
  await seed(page, 'fastlege', 'kari');
  await toAtlas(page);
  await showAllParts(page);
  await place(page, 3);
  await page.getByRole('radio', { name: 'Henvis', exact: true }).filter({ visible: true }).first().check({ force: true });
  await page.getByRole('button', { name: 'Lagre beslutning' }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Skriv henvisningen' }).filter({ visible: true }).first().click();
  const draft = (await page.locator('[data-referral-draft]').boundingBox())!;
  const aside = (await page.locator('[data-referral-aside]').boundingBox())!;
  // L9: no wide empty band between the referral and the record, and the referral keeps the larger share.
  expect(aside.x - (draft.x + draft.width)).toBeLessThan(48);
  expect(draft.width).toBeGreaterThan(aside.width);
  const field = (await page.locator('[data-next-field] textarea').boundingBox())!;
  expect(field.width).toBeGreaterThan(draft.width * 0.8);
  await page.locator('[data-referral-steps]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/v3108-referral.png' });
  // L10: one press takes the cursor to the empty field.
  const go = page.locator('[data-go-next-field]');
  await expect(go).toHaveText('Gå til «Spørsmål til DPS»');
  await go.click();
  await expect(page.locator('[data-next-field] textarea')).toBeFocused();
  await expect(page.locator('[data-next-field] textarea')).toBeInViewport();
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-results/v3108-gofield.png' });
  await page.locator('[data-next-field] textarea').fill('Ber om vurdering.');
  await expect(go).toHaveCount(0);
});
