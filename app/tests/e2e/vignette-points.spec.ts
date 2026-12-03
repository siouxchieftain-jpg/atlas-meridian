import { expect, test, type Page } from '@playwright/test';
import { mockNettskjema, recordSubmissions, submissions, configWithoutForms } from './mock';
import { HOME_HEADING, frame, frameSteg, openCurrentCase, panel, place, sendForm, toStopPage, toSummaryForm, confirmPage1, showAllParts } from './helpers';

// No check depends on the addresses the site holds: with none, review mode gives feedback in its preview forms.
// A check that needs forms routes them to the stand-in (mockNettskjema), which takes precedence.
test.beforeEach(async ({ context }) => {
  await configWithoutForms(context);
});

/**
 * S5 gate, per vignette and role: a reload, a closed panel, a reset, a skip
 * and a failed send at the points of a vignette, each checked for the `steg`
 * value the form carries. Each run starts from a seeded study state at the
 * vignette's briefing, so every vignette is reached the same way.
 */

type Role = 'gp' | 'dps';
type Vignette = 'kari' | 'erlend' | 'astrid';
const STEG: Record<Vignette, string> = { kari: 'S3', erlend: 'S4', astrid: 'S5' };
const FORM_KEY: Record<Role, Record<Vignette, string>> = {
  gp: { kari: 'S3.fastlege', erlend: 'S4.fastlege', astrid: 'S5.fastlege' },
  dps: { kari: 'S3.dps', erlend: 'S4.dps', astrid: 'S5.dps' },
};
const BEFORE: Record<Vignette, Vignette[]> = { kari: [], erlend: ['kari'], astrid: ['kari', 'erlend'] };

function seedState(role: Role, v: Vignette) {
  const sent = (steg: string) => ({ status: 'sent', at: '2026-10-12T10:00:00Z', steg, via: 'panel' });
  const ledger: Record<string, object> = { S1: sent('S1') };
  const visAtlas: Record<string, boolean> = {};
  const phase: Record<string, string> = {};
  for (const b of BEFORE[v]) {
    ledger[STEG[b]] = sent(`${STEG[b]}-etter`);
    visAtlas[b] = true;
    phase[b] = 'done';
  }
  return {
    v: 2,
    roleChoice: role === 'gp' ? 'fastlege' : 'dps-kliniker',
    intervju: 'Nei',
    furthest: v,
    route: 'panel',
    ledger,
    visAtlas,
    page1: {},
    phase,
    gp: {},
    dps: {},
    tour: { part: 5, step: 0, done: true, started: true },
    extra: {},
    prompts: {},
    feedbackSent: [],
  };
}

async function seed(page: Page, role: Role, v: Vignette) {
  const state = seedState(role, v);
  await page.addInitScript((s) => {
    // Seed once: a reload must keep what the test did after the seed.
    if (!window.sessionStorage.getItem('seeded')) {
      window.localStorage.setItem('atlas.study.v2', JSON.stringify(s));
      window.sessionStorage.setItem('seeded', '1');
    }
  }, state);
}

/** The participant's own work with ATLAS up to and including the own decision (Appendix A (3)). */
async function ownDecision(page: Page, role: Role, v: Vignette) {
  // Below 1024 px the ATLAS panel is an end overlay: open it first.
  const openPanel = page.getByRole('button', { name: 'Vis ATLAS-panelet' });
  const usesPanel = !(role === 'gp' && v !== 'kari') && !(role === 'dps' && v === 'astrid');
  if (usesPanel && (await openPanel.isVisible())) await openPanel.click();
  const visible = (l: ReturnType<Page['getByRole']>) => l.filter({ visible: true }).first();
  if (role === 'gp') {
    if (v === 'kari') {
      await place(page, 3);
      await page.getByLabel('Henvis', { exact: true }).filter({ visible: true }).first().check({ force: true });
      await visible(page.getByRole('button', { name: 'Lagre beslutning' })).click();
      await visible(page.getByRole('button', { name: 'Skriv henvisningen' })).click();
      await visible(page.getByRole('button', { name: 'Send henvisning' })).click();
    } else if (v === 'erlend') {
      await page.getByRole('button', { name: 'Lagre utkast' }).click();
    } else {
      await page.locator('[data-section="composer"] textarea').fill('Hva manglet i henvisningen?');
      await page.getByRole('button', { name: 'Send', exact: true }).click();
    }
    return;
  }
  if (v === 'astrid') {
    await page.locator('[data-section="composer"] textarea').fill('Beskriv mønsteret over tid.');
    await page.getByRole('button', { name: 'Send svaret' }).click();
    return;
  }
  await place(page, 3);
  await page.getByLabel('Rett til nødvendig helsehjelp, med frist').filter({ visible: true }).first().check({ force: true });
  await visible(page.getByRole('button', { name: 'Send vurderingen' })).click();
}

async function startCase(page: Page) {
  // v3.1: between steps the study opens on the overview; the case opens from its card.
  await page.goto('/#/studie/hjem');
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
  await openCurrentCase(page);
  await page.getByRole('button', { name: 'Start saken' }).click();
  await expect(page.getByText('Uten ATLAS', { exact: true }).first()).toBeVisible();
}

async function confirmAndShow(page: Page) {
  await confirmPage1(page);
  await panel(page).getByRole('button', { name: 'Vis ATLAS' }).click();
  await showAllParts(page);
  await expect(panel(page)).toBeHidden();
}

const CASES: [Role, Vignette][] = [
  ['gp', 'kari'],
  ['gp', 'erlend'],
  ['gp', 'astrid'],
  ['dps', 'kari'],
  ['dps', 'erlend'],
  ['dps', 'astrid'],
];

for (const [role, v] of CASES) {
  const steg = STEG[v];
  const name = `${role === 'gp' ? 'GP' : 'DPS'} ${v}`;

  test.describe(name, () => {
    test(`reloads: page 1 again as ${steg} before «Vis ATLAS», ${steg}-etter at the page-2 moment after it`, async ({ page }) => {
      await mockNettskjema(page);
      await seed(page, role, v);
      await startCase(page);
      expect(await frameSteg(page)).toBe(steg);
      await toStopPage(page);
      await page.reload();
      // Case-only state again: page 1, the same steg, the confirmation asked again.
      await expect(frame(page).locator('#page')).toHaveText(/^Side 1 av \d$/);
      expect(await frameSteg(page)).toBe(steg);
      await toStopPage(page);
      await confirmAndShow(page);
      await page.reload();
      await expect(page.locator('iframe[data-form-frame]')).toHaveCount(0);
      await ownDecision(page, role, v);
      // 3.9 (D-3): the rest of the form opens on the summary.
      await toSummaryForm(page);
      expect(await frameSteg(page)).toBe(`${steg}-etter`);
      await expect(panel(page).getByText('Skjemaet er åpnet på nytt. Svar på alle sidene nå.')).toBeVisible();
    });

    test(`a closed panel keeps the same form: ${steg} through to the last page`, async ({ page }) => {
      await page.setViewportSize({ width: 1000, height: 800 });
      await mockNettskjema(page);
      await recordSubmissions(page);
      await seed(page, role, v);
      await startCase(page);
      await toStopPage(page);
      await panel(page).getByRole('button', { name: 'Skjul skjemaet' }).click();
      await expect(panel(page)).toBeHidden();
      await page.getByRole('button', { name: 'Vis skjemaet' }).click();
      // The stop page: page 2 in most forms, page 4 in Erlend's GP form (3.9, B-3).
      await expect(frame(page).locator('#body')).toHaveText(/^Stopp her/);
      await confirmAndShow(page);
      // Held between «Vis ATLAS» and the page-2 moment: no way to open it early.
      await expect(page.getByRole('button', { name: 'Vis skjemaet' })).toHaveCount(0);
      await ownDecision(page, role, v);
      await toSummaryForm(page);
      await expect(panel(page).getByText('Nå skal du svare på resten av skjemaet. Trykk nå: «Neste side» nederst i skjemaet. Teksten på stoppsiden gjelder ikke lenger.')).toBeVisible();
      await expect(frame(page).locator('#body')).toHaveText(/^Stopp her/);
      await sendForm(page);
      await expect(panel(page)).toBeHidden();
      const sent = await submissions(page);
      // Since 3.8 (part C) the form is told by its own address; no step value goes with the answers.
      expect(sent.map((s) => [s.key, s.fields.steg])).toEqual([[FORM_KEY[role][v], undefined]]);
    });

    test(`a reset after «Vis ATLAS» keeps the record: the form opens as ${steg}-etter`, async ({ page }) => {
      await mockNettskjema(page);
      await seed(page, role, v);
      await startCase(page);
      await toStopPage(page);
      await confirmAndShow(page);
      await page.getByRole('button', { name: 'Hjelp' }).click();
      await page.getByRole('menuitem', { name: 'Start ufullførte steg på nytt' }).click();
      await page.getByRole('button', { name: 'Ja, start på nytt' }).click();
      // The case is no longer in progress: back on the overview, with the case on its card.
      await expect(page).toHaveURL(/#\/studie\/hjem$/);
      await openCurrentCase(page);
      await page.getByRole('button', { name: 'Start saken' }).click();
      expect(await frameSteg(page)).toBe(`${steg}-etter`);
    });

    test(`a skip at the page-2 moment lets the case go on; «Svar likevel» opens ${steg}-etter`, async ({ page }) => {
      await mockNettskjema(page);
      await seed(page, role, v);
      await startCase(page);
      await toStopPage(page);
      await confirmAndShow(page);
      await ownDecision(page, role, v);
      await toSummaryForm(page);
      await panel(page).getByText('Hopp over skjemaet').click();
      await expect(panel(page)).toBeHidden();
      // A skipped form ends the case on its summary too: the way on shows.
      await expect(page.locator('[data-case-go-on]')).toBeVisible();
      await page.goto('/#/studie/steg');
      await page.getByRole('button', { name: 'Svar likevel' }).first().click();
      await expect(panel(page)).toBeVisible();
      expect(await frameSteg(page)).toBe(`${steg}-etter`);
    });

    test(`a failed send offers a retry in the same form, and the retry is sent as ${steg}`, async ({ page }) => {
      await mockNettskjema(page, { failOnce: [FORM_KEY[role][v]] });
      await recordSubmissions(page);
      await seed(page, role, v);
      await startCase(page);
      await toStopPage(page);
      await confirmAndShow(page);
      await ownDecision(page, role, v);
      await toSummaryForm(page);
      await sendForm(page);
      await expect(panel(page).getByText('Sendingen feilet. Prøv igjen i skjemaet, eller åpne det i en ny fane.')).toBeVisible();
      await frame(page).locator('#send').click();
      await expect(panel(page)).toBeHidden();
      const sent = await submissions(page);
      // Since 3.8 (part C) the form is told by its own address; no step value goes with the answers.
      expect(sent.map((s) => [s.key, s.fields.steg])).toEqual([[FORM_KEY[role][v], undefined]]);
    });
  });
}
