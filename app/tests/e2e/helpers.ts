import { expect, type Page } from '@playwright/test';

export const frame = (page: Page) => page.frameLocator('iframe[data-form-frame]');
export const panel = (page: Page) => page.locator('[data-form-panel]');

/** The step ATLAS keeps for the open form (S3, S3-etter). Since 3.8 (part C) it is not in the form's address. */
export async function frameSteg(page: Page): Promise<string | null> {
  return page.locator('iframe[data-form-frame]').getAttribute('data-steg');
}

/** Send the open mock form: Neste until the last page, then Send. */
export async function sendForm(page: Page) {
  const f = frame(page);
  await expect(f.locator('#page')).toHaveText(/^Side \d av \d$/);
  for (let i = 0; i < 10; i++) {
    if (await f.locator('#send').isVisible()) break;
    await f.locator('#next').click();
  }
  await f.locator('#send').click();
}

/** Page 1 of a vignette form, then on to the stop page. */
export async function toStopPage(page: Page) {
  // Most case forms stop on page 2; Erlend's GP form stops on page 4, after the first severity pair (3.9, B-3).
  await expect(frame(page).locator('#page')).toHaveText(/^Side 1 av \d$/);
  for (let i = 0; i < 6; i++) {
    if ((await frame(page).locator('#body').textContent())?.startsWith('Stopp her')) break;
    await frame(page).locator('#next').click();
  }
  await expect(frame(page).locator('#body')).toHaveText(/^Stopp her/);
}

export async function startStudy(page: Page, role: 'Fastlege' | 'DPS-kliniker', intervju: 'Ja' | 'Nei' | 'Vil ikke svare' = 'Nei') {
  await page.goto('/');
  // The role is chosen on Velkommen, with its card; Om deg asks the one question left.
  await page.getByRole('button', { name: role === 'Fastlege' ? 'Start som fastlege' : 'Start som ansatt i DPS' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Om deg' })).toBeVisible();
  await page.getByLabel(intervju, { exact: true }).check({ force: true });
  await page.getByRole('button', { name: 'Lagre og åpne skjemaet' }).click();
  await expect(page.locator('iframe[data-form-frame]')).toBeVisible();
}

/**
 * The start page's heading (3.4): the study's next step, for either role («Start med omvisningen», «Sak 1 av 3: Kari
 * Nordli», «Sakene er ferdige»). The document title stays «Oversikten · ATLAS».
 */
export const HOME_HEADING = /^(Start med omvisningen|Du er midt i omvisningen|Sak \d av [34]: .+|Fortsett sak \d: .+|Sakene er ferdige)$/;

/** The list where every case starts (3.4): «Timeliste i dag» or «Mottatte henvisninger». */
export const LIST_HEADING = /^(Timeliste i dag|Mottatte henvisninger)$/;

/** After S1 is sent: on to the start page (v3.1). */
export async function toHome(page: Page) {
  await page.getByRole('button', { name: 'Til oversikten' }).click();
  await expect(page.locator('[data-start-hero]').getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
}

/** Through the tour, from the next button to the closing screen (the study's part first, then ATLAS's). */
export async function clickThroughTour(page: Page) {
  for (let i = 0; i < 30; i++) {
    if (await page.locator('[data-tour-prompt], [data-tour-end]').first().isVisible()) break;
    await page.getByRole('button', { name: /^(Neste|Neste del|Avslutt omvisningen)$/ }).click();
  }
}

/**
 * From the overview after S1: the card before the tour, the tour to its end, and back to the overview with the cases
 * open. The question about the tour is left unanswered («Til oversikten» answers «later»).
 */
export async function doTour(page: Page) {
  await page.locator('[data-start-tour]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start omvisningen' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await clickThroughTour(page);
  await page.getByRole('button', { name: 'Til oversikten' }).click();
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
}

/**
 * Opens the current case (3.9.5, ruling B-21): from the start page its sheen leads to the list (a case left in the middle
 * goes on from the start page's sheen), and the case starts from its own card in the list, past the briefing.
 */
export async function openCurrentCase(page: Page) {
  const hero = page.locator('[data-start-hero]');
  const listStart = page.locator('[data-list-case] [data-open-case]');
  // Wait for the start page or the list to draw before choosing the way in: isVisible() does not wait (3.6 review S1).
  await expect(hero.or(listStart).first()).toBeVisible();
  if (await hero.isVisible()) {
    if (await hero.locator('[data-open-case]').isVisible()) {
      await hero.locator('[data-open-case]').click();
      // A case not yet started opens on its briefing from the start page: start it there (wait for either page first).
      const start = page.getByRole('button', { name: 'Start saken' });
      await expect(start.or(page.locator('[data-case-head], [data-atlas-card]')).first()).toBeVisible();
      if (await start.isVisible()) await start.click();
    } else {
      await hero.locator('[data-to-list]').click();
      await expect(page.getByRole('heading', { level: 1, name: LIST_HEADING })).toBeVisible();
      await listStart.click();
    }
  } else await listStart.click();
  await expect(page.locator('[data-case-head], [data-atlas-card]').first()).toBeVisible();
}

/**
 * 3.9.5: the case starts from the list's card, so a test that pressed «Start saken» on the briefing finds the case
 * already started. Presses it only where the briefing is on screen (a case opened another way).
 */
export async function startCase(page: Page) {
  const start = page.getByRole('button', { name: 'Start saken' });
  if (await start.isVisible().catch(() => false)) await start.click();
}

/** S1, the overview, the tour and Kari's briefing: ready for the first case (v3.1). */
export async function toFirstCase(page: Page, role: 'Fastlege' | 'DPS-kliniker' = 'Fastlege', intervju: 'Ja' | 'Nei' | 'Vil ikke svare' = 'Nei') {
  await startStudy(page, role, intervju);
  await sendForm(page);
  await toHome(page);
  await doTour(page);
  await openCurrentCase(page);
}

/**
 * The summary's way on, past the question about the case (3.4): after cases 1 and 2 to the list, after case 3 to the
 * start page.
 */
export async function finishCaseHome(page: Page) {
  await page.locator('[data-case-go-on]').click();
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`${LIST_HEADING.source}|${HOME_HEADING.source}`) })).toBeVisible();
}

/** Place the case with the visible band control (below 1024 px it sits in the ATLAS overlay). */
export async function place(page: Page, index: number) {
  await page.getByRole('combobox', { name: 'Plasser saken' }).filter({ visible: true }).first().click();
  await page.getByRole('option').nth(index).click();
}

/**
 * Page 1 is answered (3.8): in a form ATLAS can watch, its move to the stop page is taken as the answer and a card covers
 * the stop page with «Trykk nå: Vis ATLAS»; elsewhere «Jeg har svart på side 1» is pressed.
 */
export async function confirmPage1(page: Page) {
  const card = panel(page).locator('[data-next-step="show-atlas"]');
  const btn = panel(page).getByRole('button', { name: /^(Ja, )?[Jj]eg har svart på første del$/ });
  // The quiet fallback shows for a moment before the form's page change reaches ATLAS: wait for the card first.
  const carded = await card.waitFor({ state: 'visible', timeout: 3000 }).then(
    () => true,
    () => false,
  );
  if (!carded) await btn.click();
}

/** Start a case and answer page 1 up to the stop page, then press «Vis ATLAS» from the panel. */
export async function caseOnlyThenAtlas(page: Page) {
  await startCase(page);
  await expect(page.getByText('Uten ATLAS', { exact: true }).first()).toBeVisible();
  await toStopPage(page);
  await confirmPage1(page);
  await panel(page).getByRole('button', { name: 'Vis ATLAS' }).click();
  await showAllParts(page);
}

/**
 * 3.8: the ATLAS parts sit in the boxes under «Oppgaven din», one open at a time. Tests that act on several parts turn
 * on «Vis alle delene» once; the choice holds in this browser.
 */
export async function showAllParts(page: Page) {
  const btn = page.getByRole('button', { name: 'Vis alle delene' });
  // Review mode and Astrid keep the panel: no boxes there, so nothing to do.
  const there = await btn
    .or(page.getByRole('button', { name: 'Vis én del om gangen' }))
    .first()
    .waitFor({ state: 'visible', timeout: 4000 })
    .then(
      () => true,
      () => false,
    );
  if (there && (await btn.isVisible())) await btn.click();
}

/**
 * 3.9 (D-3): the rest of a case form is answered on the case's summary page. From the last case page: «Gå til
 * oppsummeringen», then the form (opened by the page, or by «Svar på skjemaet»), sent to the end.
 */
/** From the case's last page of work to its summary, where the rest of the form is (3.9, D-3); the form shown. */
/** 3.9.1 (B-11): after the own decision, the two questions in the form, then «Jeg har svart». */
export async function pastDecisionPause(page: Page) {
  const card = page.locator('[data-decision-pause]');
  await expect(card).toBeVisible();
  // In a narrow window the form lies over the page; the participant closes it to reach the card.
  if ((await panel(page).isVisible()) && (await panel(page).getAttribute('data-inline')) === 'false') await panel(page).getByRole('button', { name: 'Skjul skjemaet' }).click();
  // 3.9.7 (B-24): where ATLAS sees the form it moves on by itself; the test mock's frame reports no page heights, so
  // the quiet fallback is used: «Har du svart, men ATLAS går ikke videre?», then «Jeg har svart».
  const stuck = card.locator('[data-decision-stuck]');
  if (await stuck.isVisible().catch(() => false)) await stuck.click();
  await card.getByRole('button', { name: 'Jeg har svart' }).click();
  await expect(card).toHaveCount(0);
}

/** 3.9.1 (B-11): past the decision pause if the case shows one (a form held or skipped shows none). */
export async function maybePastDecisionPause(page: Page) {
  const card = page.locator('[data-decision-pause]');
  const there = await card.waitFor({ state: 'visible', timeout: 1500 }).then(() => true, () => false);
  if (there) await pastDecisionPause(page);
}

export async function toSummaryForm(page: Page) {
  for (let i = 0; i < 8; i++) {
    if (await page.locator('[data-summary-form]').isVisible()) break;
    if (await page.locator('[data-decision-pause]').isVisible()) await pastDecisionPause(page);
    const plan = page.getByLabel('Følg opp i allmennpraksis').first();
    const save = page.getByRole('button', { name: 'Lagre plan' });
    // 3.9.4: where only one plan is possible it is already chosen; «Lagre plan» is what is left.
    if ((await save.isVisible()) && (await plan.isEnabled()) && (await save.isEnabled())) {
      if (!(await plan.isChecked())) await plan.check({ force: true });
      await save.click();
    } else if ((await save.isVisible()) && (await plan.isEnabled()) && !(await plan.isChecked())) {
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

export async function answerOnSummary(page: Page) {
  await expect(page.locator('[data-summary-form]')).toBeVisible();
  if (!(await panel(page).isVisible())) await page.locator('[data-summary-open-form]').click();
  await expect(panel(page)).toBeVisible();
  await sendForm(page);
  await expect(page.locator('[data-case-prompt]')).toBeVisible();
}

export async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'horizontal page scroll').toBeLessThanOrEqual(0);
}
