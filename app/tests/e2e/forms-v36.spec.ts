import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { configWithoutForms } from './mock';
import { HOME_HEADING, openCurrentCase, panel, place, confirmPage1, showAllParts, startCase } from './helpers';

// ATLAS 3.6, the form pass, in the app's own preview forms (built from the same instrument as the Nettskjema forms): the
// decision without ATLAS comes before B1 and again with ATLAS before B2, in each role's and case's words, with «Ikke
// bestemt» as a choice; Kari's form follows the role; S2 asks C1-06, offers «Vet ikke» on C3-01 and requires C4-02 and
// C-CUCF-02. The preview flag keeps every answer in the browser, so no check reaches Nettskjema.
test.beforeEach(async ({ context }) => {
  await configWithoutForms(context);
});

type Role = 'fastlege' | 'dps-kliniker';
type Case = 'kari' | 'erlend' | 'astrid';
const ORDER: Case[] = ['kari', 'erlend', 'astrid'];
const STEP: Record<Case, string> = { kari: 'S3', erlend: 'S4', astrid: 'S5' };

/** The decision item as each role meets it, by case: the question and its choices. */
// 3.9.6 (B-22, decision 1): yes to no on both sides.
const GP_KEEP = ['Henvise til DPS', 'Beholde pasienten i allmennpraksis', 'Ikke bestemt'];
const DPS_REF = [
  'Rett til nødvendig helsehjelp, med frist',
  'Avklare først: be fastlegen om flere opplysninger',
  'Avklare først: kalle inn pasienten til vurderingssamtale',
  'Ikke rett til nødvendig helsehjelp',
  'Ikke bestemt',
];
const DECISION: Record<Role, Record<Case, { q: RegExp; options: string[] }>> = {
  fastlege: {
    kari: { q: /^Hva ville du gjort nå\?/, options: ['Henvise til DPS', 'Beholde og følge opp med en plan for ny vurdering', 'Beholde pasienten i allmennpraksis', 'Ikke bestemt'] },
    erlend: { q: /^Hva ville du gjort nå\?/, options: GP_KEEP },
    astrid: {
      q: /^Hva vil du gjøre videre for Astrid\?/,
      options: [
        'Henvise til DPS på nytt med ny eller endret informasjon',
        'Henvise til DPS på nytt med samme innhold',
        'Følge opp selv og henvise til et annet tilbud (for eksempel kommunal psykisk helsetjeneste)',
        'Følge opp selv',
        'Ikke bestemt',
      ],
    },
  },
  'dps-kliniker': {
    kari: { q: /^Hvordan ville du vurdert henvisningen\?/, options: DPS_REF },
    erlend: { q: /^Hvordan ville du vurdert henvisningen\?/, options: DPS_REF },
    astrid: { q: /^Hva ville du svart fastlegen\?/, options: ['Endre vurderingen: rett til nødvendig helsehjelp', 'Be om en ny henvisning med mer informasjon', 'Stå ved avslaget og forklare mer', 'Stå ved avslaget slik det er', 'Ikke bestemt'] },
  },
};

/** A participant's stored progress at a case (the tour done, the cases before it done), with the preview flag on. */
async function seed(page: Page, role: Role, at: Case | 'end') {
  // 3.9 (B-1) and 3.9.5 (B-21): the fourth case, Torbjørn (S7), is done too at the end, for both roles.
  const done: string[] = at === 'end' ? [...ORDER, 'torbjorn'] : ORDER.slice(0, ORDER.indexOf(at));
  const steps: Record<string, string> = { ...STEP, torbjorn: 'S7' };
  const sent = (steg: string) => ({ status: 'sent', at: '2026-10-20T00:00:00.000Z', steg, via: 'panel' });
  const ledger: Record<string, object> = { S1: sent('S1') };
  for (const c of done) ledger[steps[c]] = sent(`${steps[c]}-etter`);
  const state = {
    v: 2,
    roleChoice: role,
    intervju: 'Nei',
    studienavn: 'Ivrig ugle 42',
    furthest: at === 'end' ? 'helhet' : at,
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
  };
  await page.addInitScript((s) => {
    if (!window.sessionStorage.getItem('seeded')) {
      window.localStorage.setItem('atlas.study.v2', JSON.stringify(s));
      window.sessionStorage.setItem('atlas.preview', 'true');
      window.sessionStorage.setItem('seeded', '1');
    }
  }, state);
}

const previewForm = (page: Page) => panel(page).locator('form');

/** The questions on the preview form's page, in order: each radio group's or text box's accessible name. */
async function questionNames(form: Locator): Promise<string[]> {
  return form.locator('[role="radiogroup"], textarea, input[type="text"], input[type="checkbox"]').evaluateAll((els) =>
    els.map((el) => {
      const by = el.getAttribute('aria-labelledby');
      const fromIds = by ? by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ') : '';
      const own = el.id ? document.querySelector(`label[for="${el.id}"]`)?.textContent ?? '' : '';
      return (fromIds || own).replace(/\s+/g, ' ').trim();
    }),
  );
}

async function toCasePage1(page: Page, role: Role, c: Case) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await seed(page, role, c);
  await page.goto('/#/studie/hjem');
  // The start page first: opening a case before it has drawn took the wrong way in (review S1).
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
  await openCurrentCase(page);
  await startCase(page);
  await expect(previewForm(page).getByRole('heading', { level: 2 })).toContainText(/Side 1 av \d/);
}

/** Answer every scale on the open page (the middle point), then «Neste»: until the stop card covers the form. */
async function toStopCard(page: Page) {
  const form = previewForm(page);
  for (let i = 0; i < 4; i++) {
    if (await panel(page).locator('[data-next-step="show-atlas"]').isVisible()) return;
    for (const g of await form.getByRole('radiogroup').all()) {
      const four = g.getByRole('radio', { name: '4', exact: true });
      if (await four.count()) await four.check({ force: true });
    }
    await form.getByRole('button', { name: 'Neste', exact: true }).click();
  }
  await expect(panel(page).locator('[data-next-step="show-atlas"]')).toBeVisible();
}

/** From the case's last page of work to its summary, where the rest of the form is (3.9, D-3). */
async function toSummaryForm(page: Page) {
  for (let i = 0; i < 6; i++) {
    if (await page.locator('[data-summary-form]').isVisible()) break;
    const plan = page.getByLabel('Følg opp i allmennpraksis').first();
    const save = page.getByRole('button', { name: 'Lagre plan' });
    if ((await save.isVisible()) && (await plan.isEnabled()) && !(await plan.isChecked())) {
      await plan.check({ force: true });
      await save.click();
    }
    const toSummary = page.getByRole('button', { name: 'Gå til oppsummeringen' });
    const next = page.getByRole('button', { name: /^(Ikke svar nå|Fortsett)$/ }).filter({ visible: true }).first();
    await toSummary.or(next).first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined);
    if (await page.locator('[data-summary-form]').isVisible()) break;
    if (await toSummary.isVisible()) await toSummary.click();
    else if (await next.isVisible()) await next.click();
  }
  await expect(page.locator('[data-summary-form]')).toBeVisible();
  if (!(await panel(page).isVisible())) await page.locator('[data-summary-open-form]').click();
  await expect(panel(page)).toBeVisible();
}

async function answerDecision(form: Locator, role: Role, c: Case, choice: number) {
  const group = form.getByRole('radiogroup').first();
  await expect(group).toHaveAccessibleName(DECISION[role][c].q);
  await group.getByRole('radio', { name: DECISION[role][c].options[choice], exact: true }).check({ force: true });
}

for (const role of ['fastlege', 'dps-kliniker'] as const) {
  for (const c of ORDER) {
    test(`${role}, ${c}: page 1 asks the decision, then how sure, and both are required`, async ({ page }) => {
      await toCasePage1(page, role, c);
      const form = previewForm(page);
      const names = await questionNames(form);
      expect(names[0]).toMatch(DECISION[role][c].q);
      expect(names[1]).toMatch(/^Hvor sikker er du på beslutningen din\?/);
      for (const n of names) expect(n).not.toContain('(valgfritt)');
      const group = form.getByRole('radiogroup').first();
      await expect(group.getByRole('radio')).toHaveCount(DECISION[role][c].options.length);
      for (const o of DECISION[role][c].options) await expect(group.getByRole('radio', { name: o, exact: true })).toBeVisible();
      // Nothing is chosen at the start, and «Neste» stops at the decision until it is answered.
      for (const r of await group.getByRole('radio').all()) await expect(r).not.toBeChecked();
      await form.getByRole('button', { name: 'Neste', exact: true }).click();
      await expect(form.getByText('Svar på spørsmålet før du går videre.')).toBeVisible();
      await expect(form.getByRole('heading', { level: 2 })).toContainText(/Side 1 av \d/);
      await answerDecision(form, role, c, DECISION[role][c].options.length - 1);
      await form.getByRole('button', { name: 'Neste', exact: true }).click();
      // B1 is still unanswered: the form stays on page 1.
      await expect(form.getByRole('heading', { level: 2 })).toContainText(/Side 1 av \d/);
      // 3.8: the practice form is watched like Nettskjema: the stop page is covered by the card with one action.
      await toStopCard(page);
      const axe = await new AxeBuilder({ page }).include('[data-form-panel]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }
}

/** The participant's own work with ATLAS in each case, up to the page-2 moment (the steps the journey tests take). */
const WORK: Record<Role, Record<Case, (page: Page) => Promise<void>>> = {
  fastlege: {
    kari: async (page) => {
      await place(page, 3);
      await page.getByLabel('Henvis', { exact: true }).filter({ visible: true }).check({ force: true });
      await page.getByRole('button', { name: 'Lagre beslutning' }).click();
      await page.getByRole('button', { name: 'Skriv henvisningen' }).click();
      await page.getByRole('button', { name: 'Send henvisning' }).click();
    },
    erlend: async (page) => {
      await expect(page.getByRole('heading', { name: 'Ny henvisning', level: 1 })).toBeVisible();
      await page.getByRole('button', { name: 'Lagre utkast' }).click();
    },
    astrid: async (page) => {
      await expect(page.getByRole('heading', { name: 'Retur med råd fra DPS' })).toBeVisible();
      await page.locator('[data-section="composer"] textarea').fill('Hva manglet i henvisningen?');
      await page.getByRole('button', { name: 'Send spørsmålet', exact: true }).click();
    },
  },
  'dps-kliniker': {
    kari: async (page) => {
      await place(page, 2);
      // The form's choices carry the app's words, so the app's own control is the visible one.
      await page.getByLabel('Rett til nødvendig helsehjelp, med frist', { exact: true }).filter({ visible: true }).check({ force: true });
      await page.getByRole('button', { name: 'Send vurderingen' }).click();
    },
    erlend: async (page) => {
      await place(page, 5);
      await page.getByLabel('Rett til nødvendig helsehjelp, med frist', { exact: true }).filter({ visible: true }).check({ force: true });
      await page.getByRole('button', { name: 'Send vurderingen' }).click();
    },
    astrid: async (page) => {
      await page.locator('[data-section="composer"] textarea').fill('Beskriv mønsteret over tid.');
      await page.getByRole('button', { name: 'Send svaret' }).click();
    },
  },
};

for (const role of ['fastlege', 'dps-kliniker'] as const) {
  for (const c of ORDER) {
    test(`${role}, ${c}: the last page asks the check item, then the decision again, empty, then B2`, async ({ page }) => {
      await toCasePage1(page, role, c);
      const form = previewForm(page);
      await answerDecision(form, role, c, 0);
      await toStopCard(page);
      await confirmPage1(page);
      await panel(page).getByRole('button', { name: 'Vis ATLAS' }).click();
      await showAllParts(page);
      await WORK[role][c](page);
      // 3.9.1 (B-11): right after the own decision the form opens at the decision with ATLAS, before the reply.
      await expect(panel(page)).toBeVisible();
      await expect(page.locator('[data-decision-pause]')).toBeVisible();
      for (let i = 0; i < 6; i++) {
        if (await form.getByRole('radiogroup', { name: /^Har du nå sett saken med ATLAS\?/ }).isVisible()) break;
        for (const g of await form.getByRole('radiogroup').all()) {
          const four = g.getByRole('radio', { name: '4', exact: true });
          if (await four.count()) await four.check({ force: true });
        }
        await form.getByRole('button', { name: 'Neste', exact: true }).click();
      }
      // The decision page is two before the last: a stop page and the rest follow.
      const heading = (await form.getByRole('heading', { level: 2 }).textContent()) ?? '';
      const [, at, of] = /Side (\d+) av (\d+)/.exec(heading) ?? [];
      // 3.9.3 (B-17, check 19): Kari's DPS form ends with one more page, the DP9 reading question on its own.
      expect(Number(at)).toBe(Number(of) - (role === 'dps-kliniker' && c === 'kari' ? 3 : 2));
      const names = await questionNames(form);
      expect(names[0]).toMatch(/^Har du nå sett saken med ATLAS\?/);
      expect(names[1]).toMatch(DECISION[role][c].q);
      expect(names[2]).toMatch(/^Hvor sikker er du på beslutningen din\?/);
      const again = form.getByRole('radiogroup').nth(1);
      await expect(again.getByRole('radio')).toHaveCount(DECISION[role][c].options.length);
      // The decision with ATLAS starts empty: page 1's answer is not carried over.
      for (const r of await again.getByRole('radio').all()) await expect(r).not.toBeChecked();
    });
  }
}

for (const role of ['fastlege', 'dps-kliniker'] as const) {
  test(`${role}: Avslutning (3.9) asks C1-06, offers «Vet ikke» on C3-01, keeps the reasons out and ends with the method items`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await seed(page, role, 'end');
    await page.goto('/#/studie/hjem');
    await page.locator('[data-start-hero]').getByRole('button', { name: 'Gå til avslutningen' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Avslutning' })).toBeVisible();
    const form = page.locator('[data-form-panel] form');
    const names = await questionNames(form);
    const at = (re: RegExp) => names.findIndex((n) => re.test(n));
    // C1-06 is asked, and optional.
    const c106 = at(/^Det var tydelig for meg når jeg kunne støtte meg på det ATLAS viste/);
    expect(c106).toBeGreaterThanOrEqual(0);
    expect(names[c106]).toContain('(valgfritt)');
    // 3.9 (matrix section 10): the written reasons after each statement are cut.
    expect(names.filter((n) => /^Forklar vurdering/.test(n))).toHaveLength(0);
    expect(names[at(/^Hvordan vurderer du evnen ATLAS/)]).toContain('(valgfritt)');
    // C3-01: the seven points, then «Vet ikke».
    // C3-01 asks about the participant's own side (B-22): the wording follows the role (check 29).
    const ownSide = role === 'fastlege' ? /^ATLAS ivaretar mine behov som fastlege/ : /^ATLAS ivaretar inntaksteamets behov/;
    const c301 = form.getByRole('radiogroup', { name: ownSide });
    await expect(c301.getByRole('radio')).toHaveCount(8);
    await expect(c301.getByRole('radio').last()).toHaveAccessibleName('Vet ikke');
    await c301.getByRole('radio', { name: 'Vet ikke' }).check({ force: true });
    await expect(c301.getByRole('radio', { name: 'Vet ikke' })).toBeChecked();
    if (role === 'dps-kliniker') expect(names[at(/^Svarene og spørsmålene fra fastlegene/)]).toContain('etter mine vurderinger');
    const axe = await new AxeBuilder({ page }).include('[data-form-panel]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    // The forms are in Norwegian only (3.8, F17): in English the form stays Norwegian, and a line says so.
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.locator('[data-forms-norwegian]').first()).toHaveText('The forms are in Norwegian, as in Nettskjema.');
    await expect(form.getByRole('radiogroup', { name: ownSide }).getByRole('radio').last()).toHaveAccessibleName('Vet ikke');
    // Page 2: the method items M-01 to M-03 (B-7), then the two required questions.
    for (const g of await form.getByRole('radiogroup').all()) {
      const four = g.getByRole('radio', { name: '4', exact: true });
      if (await four.count()) await four.check({ force: true });
    }
    await form.getByRole('button', { name: 'Neste', exact: true }).click();
    const last = await questionNames(form);
    expect(last[0]).toMatch(/^Hvordan fungerte det for deg å gjøre denne studien alene på nett\?/);
    expect(last.some((n) => /^Lignet sakene på saker du møter i arbeidet ditt\?/.test(n))).toBe(true);
    for (const r of [/^Hva er den mest verdifulle egenskapen ved ATLAS\?/, /^Hva er din største bekymring med ATLAS\?/]) expect(last.find((n) => r.test(n))).not.toContain('(valgfritt)');
  });
}

test('3.8: the practice form marks «Neste» only once page 1 is answered; the panel names it and offers no second button', async ({ page }) => {
  await toCasePage1(page, 'fastlege', 'kari');
  const form = previewForm(page);
  await expect(form.locator('[data-next-mark]')).toHaveCount(0);
  await expect(panel(page).getByText('Trykk nå: «Neste» nederst i skjemaet, når du har svart på første del.')).toBeVisible();
  await expect(panel(page).getByRole('button', { name: 'Vis ATLAS' })).toHaveCount(0);
  await answerDecision(form, 'fastlege', 'kari', 0);
  // One of two required questions answered: still no mark.
  await expect(form.locator('[data-next-mark]')).toHaveCount(0);
  await form.getByRole('radiogroup').nth(1).getByRole('radio', { name: '4', exact: true }).check({ force: true });
  await expect(form.locator('[data-next-mark]').getByRole('button', { name: 'Neste', exact: true })).toBeVisible();
  await expect(form.locator('[data-next-mark]')).toContainText('Trykk her');
});

// 3.9.6 (B-22, F1; check 29): after the decision with ATLAS (D2, B2) the stop page gets a card above the form with one
// action, «Jeg har svart». The card is advisory: the form stays in view and in use, focus stays where it is, and the
// preview marks no «Neste» while the card marks its button. The stop page in Nettskjema is the only barrier.
for (const role of ['fastlege', 'dps-kliniker'] as const) {
  for (const c of ['kari', 'erlend'] as const) {
    test(`3.9.8: ${role}, ${c}: «Jeg har svart» is marked only at the «Takk» page, and the reply waits for it`, async ({ page }) => {
      await toCasePage1(page, role, c);
      const form = previewForm(page);
      await answerDecision(form, role, c, 0);
      await toStopCard(page);
      await confirmPage1(page);
      await panel(page).getByRole('button', { name: 'Vis ATLAS' }).click();
      await showAllParts(page);
      await WORK[role][c](page);
      await expect(page.locator('[data-decision-pause]')).toBeVisible();
      const card = panel(page).locator('[data-next-step="decision-done"]');
      // Up to the decision with ATLAS: no card yet.
      for (let i = 0; i < 6; i++) {
        if (await form.getByRole('radiogroup', { name: /^Har du nå sett saken med ATLAS\?/ }).isVisible()) break;
        for (const g of await form.getByRole('radiogroup').all()) {
          const four = g.getByRole('radio', { name: '4', exact: true });
          if (await four.count()) await four.check({ force: true });
        }
        await form.getByRole('button', { name: 'Neste', exact: true }).click();
      }
      await expect(card).toHaveCount(0);
      // Answer E11, D2 and B2, then on to the stop page.
      await form.getByRole('radiogroup').first().getByRole('radio').first().check({ force: true });
      await answerDecisionAt(form, 1, role, c);
      await form.getByRole('radiogroup').nth(2).getByRole('radio', { name: '4', exact: true }).check({ force: true });
      // Answered but not moved on: «Jeg har svart» is there but not marked; one marked press only (B-24).
      const pause = page.locator('[data-decision-pause]');
      const done = pause.locator('[data-decision-done]');
      await expect(pause).toBeVisible();
      await expect(pause.locator('[data-next-mark]')).toHaveCount(0);
      await form.getByRole('button', { name: 'Neste', exact: true }).click();
      // 3.9.8: at «Takk» the press is marked, and it alone takes the case on to the reply.
      if (DECISION_CARD_OFF) {
        await expect(card).toHaveCount(0);
        await expect(form.getByText('Takk. Gå tilbake til ATLAS og trykk «Jeg har svart».')).toBeVisible();
        await expect(pause.locator('[data-next-mark]')).toHaveCount(1);
        // 3.10 (end walk): at «Takk» the form's «Neste» carries no mark; ATLAS's «Jeg har svart» is the one.
        await expect(form.locator('[data-next-mark]')).toHaveCount(0);
        await done.click();
        await expect(pause).toHaveCount(0);
        // 3.10 (end walk): then the task card holds the one way on, marked.
        await expect(page.locator('[data-task-go-on]')).toBeVisible();
        await expect(page.locator('[data-next-mark]').filter({ visible: true })).toHaveCount(1);
        await expect(page.locator('[data-case-remaining]').first()).not.toContainText('spørsmålene om beslutningen din');
        return;
      }
      if (role === 'fastlege' && c === 'erlend') {
        // The severity pair (B-3) was not answered first, so the form was held on page 2 and the count of moves does not
        // hold: no card in the panel; the card in ATLAS asks alone (check 29).
        await expect(card).toHaveCount(0);
        await expect(page.locator('[data-decision-pause]')).toBeVisible();
        return;
      }
      await expect(card).toBeVisible();
      // The question is the card's first line and its name.
      await expect(card.locator('p').first()).toHaveText('Har du svart på spørsmålene om beslutningen din?');
      await expect(card).toHaveAccessibleName('Har du svart på spørsmålene om beslutningen din?');
      // The form stays in view and in use; focus is not taken; one mark only.
      await expect(form).toBeVisible();
      await expect(form.getByRole('button', { name: 'Neste', exact: true })).toBeEnabled();
      await expect(card.getByRole('button', { name: 'Jeg har svart' })).not.toBeFocused();
      await expect(form.locator('[data-next-mark]')).toHaveCount(0);
      await expect(panel(page).locator('[data-press-now]')).toHaveCount(1);
      await card.getByRole('button', { name: 'Jeg har svart' }).click();
      await expect(card).toHaveCount(0);
    });
  }
}

const DECISION_CARD_OFF = true;

async function answerDecisionAt(form: Locator, nth: number, role: Role, c: Case) {
  const group = form.getByRole('radiogroup').nth(nth);
  await expect(group).toHaveAccessibleName(DECISION[role][c].q);
  await group.getByRole('radio', { name: DECISION[role][c].options[0], exact: true }).check({ force: true });
}
