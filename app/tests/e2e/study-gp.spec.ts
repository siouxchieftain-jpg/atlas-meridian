import { expect, test } from '@playwright/test';
import { mockNettskjema, recordSubmissions, submissions, configWithoutForms } from './mock';
import { answerOnSummary, caseOnlyThenAtlas, doTour, finishCaseHome, frame, frameSteg, openCurrentCase, panel, pastDecisionPause, place, sendForm, startStudy, toHome } from './helpers';

// No check depends on the addresses the site holds: with none, review mode gives feedback in its preview forms.
// A check that needs forms routes them to the stand-in (mockNettskjema), which takes precedence.
test.beforeEach(async ({ context }) => {
  await configWithoutForms(context);
});

test('a GP completes the whole study on the panel route, with the right locked values', async ({ page }) => {
  await mockNettskjema(page);
  await recordSubmissions(page);
  await startStudy(page, 'Fastlege', 'Nei');
  expect(await frameSteg(page)).toBe('S1');
  await sendForm(page);
  // v3.1: after the first form, the start page; the cases wait for the tour, which starts from its greeting (3.4).
  await toHome(page);
  await expect(page.locator('[data-start-hero]')).toContainText('Sakene åpner seg etter omvisningen.');
  await doTour(page);

  // Kari: from the list, case only, page 1, stop page, «Vis ATLAS», own work, the reply, then the rest of the form on
  // the summary (3.9, D-3).
  await openCurrentCase(page);
  await caseOnlyThenAtlas(page);
  await expect(panel(page)).toBeHidden();
  await expect(page.getByText('Skjemaet åpnes igjen når ATLAS ber om det', { exact: false })).toBeVisible();
  await expect(page.getByText('Systemets vurdering', { exact: true })).toHaveCount(0);
  await place(page, 3);
  await expect(page.locator('[data-reading]')).toBeVisible();
  // 3.9.4: the criteria overview shows at once; what DPS looks for, with its place in the guideline, opens on request.
  const guide = page.locator('[data-section="guide"]').filter({ visible: true }).first();
  await expect(guide.getByRole('heading', { name: 'Notatet mot prioriteringsveilederen' })).toBeVisible();
  await expect(guide.locator('li')).toHaveCount(6);
  await expect(guide.locator('[data-guide-detail-row]')).toHaveCount(0);
  await guide.locator('[data-guide-detail-toggle]').click();
  await expect(guide.locator('[data-guide-detail-row]')).toHaveCount(5);
  for (const link of await guide.locator('[data-guide-detail-row] a').all()) {
    expect(await link.getAttribute('href')).toMatch(/^https:\/\/www\.helsedirektoratet\.no\/veiledere\/prioriteringsveiledere\/psykisk-helsevern-for-voksne\/(fagspesifikk-innledning|tilstander-for)-/);
    expect(await link.getAttribute('target')).toBe('_blank');
  }
  await page.getByLabel('Henvis', { exact: true }).check({ force: true });
  await page.getByRole('button', { name: 'Lagre beslutning' }).click();
  await page.getByRole('button', { name: 'Skriv henvisningen' }).click();
  await page.getByRole('button', { name: 'Send henvisning' }).click();
  // 3.9.1 (B-11): the form opens at the questions on the decision; the reply waits for «Jeg har svart».
  await expect(panel(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fortsett' })).toHaveCount(0);
  // 3.10 (B-27, 9): no «Sendt» page; the referral page says it was sent, and the box in its head asks for the questions.
  await expect(page.locator('[data-referral-sent-line]')).toBeVisible();
  await expect(page.locator('[data-decision-pause]')).toBeVisible();
  // Through the decision page to the stop page: one press goes on, with no second question (check 16).
  await frame(page).locator('#next').click();
  await frame(page).locator('#next').click();
  await expect(frame(page).locator('#body')).toHaveText(/^Stopp her/);
  await page.locator('[data-decision-pause]').getByRole('button', { name: 'Jeg har svart' }).click();
  await expect(page.locator('[data-decision-pause]')).toHaveCount(0);
  await expect(panel(page)).toBeHidden();
  await page.getByRole('button', { name: 'Fortsett' }).click();
  await expect(page.getByText('Avklare først', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Ikke svar nå' }).click();
  await page.getByRole('button', { name: 'Gå til oppsummeringen' }).click();
  // The summary holds the rest of the form; the question about the screens and the way on follow the send.
  await expect(page.locator('[data-case-prompt]')).toHaveCount(0);
  await answerOnSummary(page);
  await expect(page.locator('[data-case-prompt="kari"]')).toContainText('Før du går videre til Erlend');
  // 3.4: cases end on the list, where Kari is done and Erlend is next.
  await expect(page.locator('[data-case-go-on]')).toHaveText('Til timelisten');
  await finishCaseHome(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Timeliste i dag' })).toBeVisible();
  await expect(page.locator('[data-list-case="kari"]').getByText('Ferdig')).toBeVisible();
  await expect(page.locator('[data-list-case="erlend"] [data-list-open]')).toBeVisible();

  // Erlend: the GP starts in the referral draft after «Vis ATLAS»; the system's reading waits for the second severity
  // pair in the form (3.9, B-3).
  await openCurrentCase(page);
  await caseOnlyThenAtlas(page);
  await expect(page.getByRole('heading', { name: 'Ny henvisning', level: 1 })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Funksjonsfall' })).toHaveValue('');
  const pause = page.locator('[data-form-pause]');
  await expect(pause).toBeVisible();
  await pause.getByRole('button', { name: 'Åpne skjemaet' }).click();
  await expect(panel(page)).toBeVisible();
  await pause.getByRole('button', { name: 'Jeg har svart: vis «Systemets vurdering»' }).click();
  await expect(pause).toHaveCount(0);
  await expect(panel(page)).toBeHidden();
  await page.getByRole('button', { name: 'Lagre utkast' }).click();
  // 3.9.4: a press after Erlend's own decision (the draft saved) is not recorded («Erlend nei» below).
  const erlendGuide = page.locator('[data-section="guide"]').filter({ visible: true }).first();
  await erlendGuide.locator('[data-guide-detail-toggle]').click();
  await expect(erlendGuide.locator('[data-guide-detail-row]')).toHaveCount(5);
  await pastDecisionPause(page);
  await page.getByRole('button', { name: 'Fortsett' }).click();
  await expect(page.getByRole('heading', { name: 'Din plan', level: 1 })).toBeVisible();
  await page.getByLabel('Følg opp i allmennpraksis').check({ force: true });
  await page.getByRole('button', { name: 'Lagre plan' }).click();
  await page.getByRole('button', { name: 'Gå til oppsummeringen' }).click();
  await answerOnSummary(page);
  await expect(page.getByText('utkastet ble lagret og ikke sendt').first()).toBeVisible();
  await finishCaseHome(page);

  // Astrid: the structured return, a question, the answer, Din plan.
  await openCurrentCase(page);
  await caseOnlyThenAtlas(page);
  await expect(page.getByRole('heading', { name: 'Retur med råd fra DPS' })).toBeVisible();
  await page.locator('[data-section="composer"] textarea').fill('Hva manglet i henvisningen?');
  await page.getByRole('button', { name: 'Send spørsmålet', exact: true }).click();
  await pastDecisionPause(page);
  await page.getByRole('button', { name: 'Fortsett' }).click();
  await page.getByLabel('Følg opp i allmennpraksis').check({ force: true });
  await page.getByRole('button', { name: 'Lagre plan' }).click();
  await page.getByRole('button', { name: 'Gå til oppsummeringen' }).click();
  await answerOnSummary(page);
  await expect(page.locator('[data-case-prompt="astrid"]')).toContainText('Før du går videre til Torbjørn');
  await expect(page.locator('[data-case-go-on]')).toHaveText('Til timelisten');
  await finishCaseHome(page);

  // Torbjørn, the GP's fourth case (3.9, B-1): the same frame as the others.
  await openCurrentCase(page);
  await expect(page.getByText('Sak 4 av 4', { exact: false }).first()).toBeVisible();
  await caseOnlyThenAtlas(page);
  await place(page, 5);
  await page.getByLabel('Henvis', { exact: true }).check({ force: true });
  await page.getByRole('button', { name: 'Lagre beslutning' }).click();
  await page.getByRole('button', { name: 'Skriv henvisningen' }).click();
  // 3.9.4: a press after the GP's own decision is not recorded (the closing form says «Torbjørn nei» below).
  const after = page.locator('[data-section="guide"]').filter({ visible: true }).first();
  await expect(after.getByRole('heading', { name: 'Henvisningen mot prioriteringsveilederen' })).toBeVisible();
  await after.locator('[data-guide-detail-toggle]').click();
  await expect(after.locator('[data-guide-detail-row]')).toHaveCount(5);
  await page.getByRole('button', { name: 'Send henvisning' }).click();
  await pastDecisionPause(page);
  await page.getByRole('button', { name: /^(Fortsett|Gå til oppsummeringen)$/ }).first().click();
  if (await page.getByRole('button', { name: 'Gå til oppsummeringen' }).isVisible()) await page.getByRole('button', { name: 'Gå til oppsummeringen' }).click();
  await answerOnSummary(page);
  await expect(page.locator('[data-case-prompt="torbjorn"]')).toContainText('Før du går videre: vil du si noe');
  // After the last case the way on is the start page, where the last part starts.
  await expect(page.locator('[data-case-go-on]')).toHaveText('Til oversikten');
  await finishCaseHome(page);
  await expect(page.locator('[data-start-hero]').getByRole('heading', { level: 1, name: 'Sakene er ferdige' })).toBeVisible();

  // S2 comes after the cases (decision 3), the one closing form since 3.8 (F92), then Takk: the reasons open only there.
  await page.locator('[data-start-hero]').getByRole('button', { name: 'Gå til avslutningen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Avslutning' })).toBeVisible();
  await sendForm(page);
  await page.getByRole('button', { name: 'Avslutt', exact: true }).click();
  // 3.9.7 (B-24): the reasons stay in review mode; the study ends with the thank-you and a contact line.
  await expect(page.getByText('Spørsmål om studien? Kontakt Jishnu Das', { exact: false })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Hvorfor ATLAS ser slik ut' })).toHaveCount(0);

  const sent = await submissions(page);
  // The order of the forms is the v3.1 order: the overall impression after the cases.
  expect(sent.map((s) => s.key)).toEqual(['S1', 'S3.fastlege', 'S4.fastlege', 'S5.fastlege', 'S7.fastlege', 'S2.fastlege']);
  // 3.8, part C (Jishnu, 24 November): S1 carries the role, the interview answer and the study name; every other
  // form only the study name, which joins it to S1. The form itself says the step, the case and the role.
  const name = sent[0].fields.studienavn;
  expect(name).toBeTruthy();
  expect(sent[0].fields).toEqual({ rolle: 'Fastlege', intervju: 'Nei', studienavn: name });
  for (const s of sent.slice(1, -1)) expect(s.fields, s.key).toEqual({ studienavn: name });
  // 3.9.2 (B-16): the closing form also carries the minutes per case, all four GP cases and the sum.
  const closing = sent[sent.length - 1];
  expect(closing.fields.studienavn).toBe(name);
  expect(closing.fields.minutter).toMatch(/^Kari \d+, Erlend \d+, Astrid \d+, Torbjørn \d+, i alt \d+$/);
  // 3.9.4: and whether the detail under the criteria overview was opened, per case (opened in Kari only).
  expect(closing.fields.detaljer).toBe('Kari ja, Erlend nei, Torbjørn nei');
});
