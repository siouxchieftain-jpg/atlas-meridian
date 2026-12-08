import { expect, test } from '@playwright/test';
import { mockNettskjema, recordSubmissions, submissions, configWithoutForms } from './mock';
import { answerOnSummary, caseOnlyThenAtlas, doTour, finishCaseHome, openCurrentCase, panel, pastDecisionPause, place, sendForm, startStudy, toHome, toStopPage, confirmPage1, showAllParts, startCase } from './helpers';

// No check depends on the addresses the site holds: with none, review mode gives feedback in its preview forms.
// A check that needs forms routes them to the stand-in (mockNettskjema), which takes precedence.
test.beforeEach(async ({ context }) => {
  await configWithoutForms(context);
});

test('a DPS clinician completes the core study, with the GP marker shown only after placing', async ({ page }) => {
  await mockNettskjema(page);
  await recordSubmissions(page);
  await startStudy(page, 'DPS-kliniker', 'Ja');
  await sendForm(page);
  await toHome(page);
  await expect(page.locator('[data-start-hero]').getByRole('heading', { level: 1, name: 'Start med omvisningen' })).toBeVisible();
  await expect(page.locator('[data-home-part="inntak"]').getByRole('heading', { level: 2, name: 'Inntaket i dag' })).toBeVisible();
  await doTour(page);

  // Kari: the case-only letter has no «Hva fastlegen var usikker på».
  await openCurrentCase(page);
  await startCase(page);
  await expect(page.getByText('Hva fastlegen var usikker på')).toHaveCount(0);
  await toStopPage(page);
  await confirmPage1(page);
  await panel(page).getByRole('button', { name: 'Vis ATLAS' }).click();
  await showAllParts(page);
  await expect(page.getByText('Hva fastlegen var usikker på').first()).toBeVisible();
  // B7: no GP marker or reading before the DPS clinician places the case.
  await expect(page.getByText(/Henvisende fastlege plasserte saken/)).toHaveCount(0);
  await place(page, 2);
  await expect(page.getByText(/Henvisende fastlege plasserte saken/).filter({ visible: true }).first()).toBeVisible();
  await page.getByLabel('Avklare først: be fastlegen om flere opplysninger').check({ force: true });
  await expect(page.getByRole('button', { name: 'Send vurderingen' })).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('textbox', { name: /Spørsmål til fastlegen/ }).fill('Hvordan er søvnen nå?');
  await page.getByRole('button', { name: 'Send vurderingen' }).click();
  // 3.9.1 (B-11): the two questions on the decision first; the rest of the form is on the summary (D-3).
  await expect(panel(page)).toBeVisible();
  await pastDecisionPause(page);
  await expect(panel(page)).toBeHidden();
  await page.getByRole('button', { name: 'Fortsett' }).click();
  await page.getByLabel('Ikke rett til nødvendig helsehjelp: tilbake til fastlegen med begrunnelse og råd').check({ force: true });
  await page.getByLabel('Utilstrekkelig informasjon').check({ force: true });
  await page.getByRole('textbox', { name: /Råd til fastlegen/ }).fill('Beskriv tidligere episoder.');
  await page.getByRole('button', { name: 'Send vurderingen' }).click();
  await expect(page.getByText('Kvittering').first()).toBeVisible();
  await page.getByRole('button', { name: 'Gå til oppsummeringen' }).click();
  await answerOnSummary(page);
  await expect(page.locator('[data-case-prompt="kari"]')).toBeVisible();
  await finishCaseHome(page);

  // Erlend: the plain line from DPS's own record is there in both states.
  await openCurrentCase(page);
  await startCase(page);
  await expect(page.getByText('Tidligere henvisning avslått 12. november 2025')).toBeVisible();
  await toStopPage(page);
  await confirmPage1(page);
  await panel(page).getByRole('button', { name: 'Vis ATLAS' }).click();
  await showAllParts(page);
  await place(page, 5);
  await page.getByLabel('Rett til nødvendig helsehjelp, med frist').check({ force: true });
  await page.getByRole('button', { name: 'Send vurderingen' }).click();
  await pastDecisionPause(page);
  await page.getByRole('button', { name: 'Fortsett' }).click();
  await answerOnSummary(page);
  await finishCaseHome(page);

  // Astrid: the answer to the GP's question.
  await openCurrentCase(page);
  await caseOnlyThenAtlas(page);
  await page.locator('[data-section="composer"] textarea').fill('Beskriv mønsteret over tid.');
  await page.getByRole('button', { name: 'Send svaret' }).click();
  await pastDecisionPause(page);
  await page.getByRole('button', { name: 'Fortsett' }).click();
  await answerOnSummary(page);
  await finishCaseHome(page);

  // Torbjørn (3.9.5, ruling B-21): a clear case on the DPS side too; the decision in the DPS outcomes.
  await openCurrentCase(page);
  await caseOnlyThenAtlas(page);
  await place(page, 5);
  await page.getByLabel('Rett til nødvendig helsehjelp, med frist').check({ force: true });
  await page.getByRole('button', { name: 'Send vurderingen' }).click();
  await pastDecisionPause(page);
  await page.getByRole('button', { name: 'Fortsett' }).click();
  await answerOnSummary(page);
  await finishCaseHome(page);
  // After the four referrals: S2, the one closing form (S6 merged into it in 3.8, F92).
  await page.locator('[data-start-hero]').getByRole('button', { name: 'Gå til avslutningen' }).click();
  await sendForm(page);
  await page.getByRole('button', { name: 'Avslutt', exact: true }).click();
  // 3.9.7 (B-24): the reasons stay in review mode; the study ends with the thank-you and a contact line.
  await expect(page.getByText('Spørsmål om studien? Kontakt Jishnu Das', { exact: false })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Hvorfor ATLAS ser slik ut' })).toHaveCount(0);

  const sent = await submissions(page);
  expect(sent.map((s) => s.key)).toEqual(['S1', 'S3.dps', 'S4.dps', 'S5.dps', 'S7.dps', 'S2.dps']);
  // 3.8, part C: the role and the interview answer in S1 only; the study name in every form joins them.
  expect(sent[0].fields.rolle).toBe('DPS-inntak');
  expect(sent[0].fields.intervju).toBe('Ja');
  for (const s of sent.slice(1, -1)) expect(s.fields, s.key).toEqual({ studienavn: sent[0].fields.studienavn });
  // 3.9.2 (B-16): the closing form also carries the minutes per case (four DPS cases since 3.9.5) and the sum.
  const closing = sent[sent.length - 1];
  expect(closing.fields.studienavn).toBe(sent[0].fields.studienavn);
  expect(closing.fields.minutter).toMatch(/^Kari \d+, Erlend \d+, Astrid \d+, Torbjørn \d+, i alt \d+$/);
  // 3.9.4 «detaljer» covers Torbjørn on the DPS side too (3.9.5); Astrid's detail is open from the start, so not recorded.
  expect(closing.fields.detaljer).toMatch(/^Kari (ja|nei), Erlend (ja|nei), Torbjørn (ja|nei)$/);
});

test('the DPS card covers every role in intake, sends DPS-inntak and the study name shown on Om deg', async ({ page }) => {
  await mockNettskjema(page);
  await recordSubmissions(page);
  await page.goto('/');
  const card = page.locator('[data-role-card="dps"]');
  await expect(card.getByText('Gjelder også andre roller i inntaket.', { exact: false })).toBeVisible();
  await card.getByRole('button', { name: 'Start som ansatt i DPS' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Om deg' })).toBeVisible();
  const name = (await page.locator('[data-studienavn-value]').first().textContent())?.trim() ?? '';
  expect(name).toMatch(/^\S+ \S+ \d{2}$/);
  await page.getByLabel('Vil ikke svare').check({ force: true });
  await page.getByRole('button', { name: 'Lagre og åpne skjemaet' }).click();
  await sendForm(page);
  await expect(page.getByRole('button', { name: 'Til oversikten' })).toBeVisible();
  const s1 = (await submissions(page))[0];
  expect(s1.fields.rolle).toBe('DPS-inntak');
  expect(s1.fields.intervju).toBe('Vil ikke svare');
  expect(s1.fields.studienavn).toBe(name);
  await toHome(page);
  // The start page greets the participant by the same study name, with the name's animal (3.4).
  await expect(page.locator('[data-start-greeting]')).toContainText(name);
  await expect(page.locator('[data-start-hero] [data-name-mark]')).toHaveAttribute('data-animal', name.split(' ')[1]);
  await page.locator('[data-start-tour]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start omvisningen' }).click();
  await expect(page.getByText('DPS, inntak · punkt 1 av', { exact: false })).toBeVisible();
});
