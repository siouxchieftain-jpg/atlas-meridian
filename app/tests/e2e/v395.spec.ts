import { expect, test, type Page } from '@playwright/test';
import { mockNettskjema, recordSubmissions, submissions } from './mock';
import { answerOnSummary, caseOnlyThenAtlas, pastDecisionPause, place } from './helpers';

// ATLAS 3.9.5 (ruling B-21): Torbjørn is DPS's fourth case. On the DPS side he runs as Kari does: a request for more
// information gets the GP's scripted reply, then the final choice (check 24).

/** A DPS participant with Kari, Erlend and Astrid done, at Torbjørn's step, the tour done. */
async function seedAtTorbjorn(page: Page) {
  const at = '2026-12-07T00:00:00.000Z';
  const sent = (steg: string) => ({ status: 'sent', at, steg, via: 'panel' });
  const done = ['kari', 'erlend', 'astrid'];
  const state = {
    v: 2,
    roleChoice: 'dps-kliniker',
    intervju: 'Nei',
    studienavn: 'Ivrig ugle 42',
    furthest: 'torbjorn',
    route: 'panel',
    ledger: { S1: sent('S1'), S3: sent('S3-etter'), S4: sent('S4-etter'), S5: sent('S5-etter') },
    visAtlas: Object.fromEntries(done.map((c) => [c, true])),
    page1: {},
    phase: Object.fromEntries(done.map((c) => [c, 'done'])),
    gp: {},
    dps: {},
    tour: { part: 0, step: 0, done: true, started: true },
    extra: {},
    prompts: Object.fromEntries(done.map((c) => [c, 'later'])),
    feedbackSent: [],
  };
  await page.addInitScript((s) => {
    if (!window.sessionStorage.getItem('seeded')) {
      window.localStorage.setItem('atlas.study.v2', JSON.stringify(s));
      window.sessionStorage.setItem('seeded', '1');
    }
  }, state);
}

test('DPS Torbjørn: from his card in the list, a request for information gets the GP’s scripted reply, then the final choice, and S7.dps is sent', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await mockNettskjema(page);
  await recordSubmissions(page);
  await seedAtTorbjorn(page);
  await page.goto('/#/studie/liste');
  await expect(page.getByRole('heading', { level: 1, name: 'Mottatte henvisninger' })).toBeVisible();
  const card = page.locator('[data-study-card]');
  await expect(card.locator('[aria-current="step"]')).toContainText('Torbjørn Viken');
  await page.locator('[data-list-case="torbjorn"] [data-open-case]').click();
  const head = page.locator('[data-case-head="torbjorn"]');
  await expect(head).toContainText('Sak 4 av 4');
  await expect(head).toContainText('Om henvisningen');
  await expect(page.locator('[data-referral-pair]')).toBeVisible();
  await caseOnlyThenAtlas(page);
  await place(page, 5);
  await page.getByLabel('Avklare først: be fastlegen om flere opplysninger').check({ force: true });
  await page.getByRole('textbox', { name: /Spørsmål til fastlegen/ }).fill('Bor han alene?');
  await page.getByRole('button', { name: 'Send vurderingen' }).click();
  await pastDecisionPause(page);
  await page.getByRole('button', { name: 'Fortsett' }).click();
  // The GP's scripted reply, then the final choice.
  await expect(page.getByText(/Torbjørn bor alene\./).first()).toBeVisible();
  await page.getByLabel('Rett til nødvendig helsehjelp, med frist').check({ force: true });
  await page.getByRole('button', { name: 'Send vurderingen' }).click();
  await expect(page.getByText('Rett til nødvendig helsehjelp', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Gå til oppsummeringen' }).click();
  // The summary fills its words for Torbjørn: no placeholder is left.
  await expect(page.locator('main')).not.toContainText('{{');
  await answerOnSummary(page);
  const sentKeys = (await submissions(page)).map((s) => s.key);
  expect(sentKeys).toContain('S7.dps');
});

test('review mode: the GP side’s Torbjørn has no thread with DPS, while DPS’s side shows the GP’s scripted reply after a request', async ({ page }) => {
  // The GP side: the dialogue page is drawn, and holds no reply from the GP to a DPS request.
  await page.goto('/#/gjennomgang/fastlege/sak/torbjorn/dialog');
  await expect(page.getByRole('heading', { level: 1, name: 'Dialog med DPS' })).toBeVisible();
  await expect(page.getByText(/Torbjørn bor alene\./)).toHaveCount(0);
  // Control: DPS asks for information in review mode, and the GP's scripted reply stands in.
  await page.goto('/#/gjennomgang/dps/sak/torbjorn/vurdering');
  await page.getByRole('button', { name: 'Med ATLAS' }).click();
  await page.getByLabel('Avklare først: be fastlegen om flere opplysninger').filter({ visible: true }).first().check({ force: true });
  await page.getByRole('textbox', { name: /Spørsmål til fastlegen/ }).filter({ visible: true }).first().fill('Bor han alene?');
  await page.getByRole('button', { name: 'Send vurderingen' }).filter({ visible: true }).first().click();
  await page.goto('/#/gjennomgang/dps/sak/torbjorn/dialog');
  await expect(page.getByText(/Torbjørn bor alene\./).first()).toBeVisible();
});
