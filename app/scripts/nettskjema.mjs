// Builds the 15 Nettskjema forms from src/content/instrument.json through the Nettskjema API v3, the same
// file the build sheet and the app's preview forms come from.
//
//   node scripts/nettskjema.mjs plan     what would be created; no login, nothing is sent
//   node scripts/nettskjema.mjs create   creates the forms that have no address yet, writes their addresses
//                                        into public/atlas-config.json, then checks each one (--only S1,S3 limits it)
//   node scripts/nettskjema.mjs update   brings existing forms in line with the instrument; refuses a form with answers
//                                        create and update also leave alone a form that holds an item still waiting for
//                                        the owner's ruling («draft» in the instrument), unless --drafts is passed
//   node scripts/nettskjema.mjs verify   reads every form back and compares it with the instrument
//   node scripts/nettskjema.mjs status   answers per form, open or closed
//   node scripts/nettskjema.mjs open --until 2026-11-30
//                                        opens the forms for answers from now through that day (Norwegian time);
//                                        the study set also needs --study, so it is never opened by a slip
//   node scripts/nettskjema.mjs close    closes the forms now (a form with answers keeps them)
//
// --round pilot works on the pilot set instead: a copy of the study forms (S1 to S9, not R1 and R2), titled
// «(pilot)», whose addresses go under «pilotForms» in atlas-config.json. While the config says "round": "pilot", the
// app answers into this set, so no pilot answer ever lands in a study form.
//
// The API client's ID and secret are read from a file only the owner keeps (default
// %USERPROFILE%/nettskjema-api/atlas.json, or NETTSKJEMA_CREDENTIALS): {"clientId": "...", "clientSecret": "...",
// "editor": "<Nettskjema username>"}; without "editor" (or --editor), create and update take the person who already
// edits the forms the config names. The script never prints the secret or the token, never sends an answer and
// never deletes anything: test answers are deleted by the owner in Nettskjema («Slett alle svar»).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, '..');
// ATLAS_INSTRUMENT points the script at another instrument file; the unit tests use it to check the hold on a copy.
const instrument = JSON.parse(readFileSync(process.env.ATLAS_INSTRUMENT || join(app, 'src/content/instrument.json'), 'utf8'));
const configPath = join(app, 'public/atlas-config.json');

const SITE = 'https://siouxchieftain-jpg.github.io/atlas-meridian/';
const API = 'https://nettskjema.no/api/v3';
const TOKEN_URL = 'https://authorization.nettskjema.no/oauth2/token';
const ANSWER_URL = (id) => `https://nettskjema.no/a/${id}`;
const LONG_TEXT_MAX = 3800;

const SCALES = { agree7: [1, 7], confidence7: [1, 7], helpful7: [1, 7], likely7: [1, 7], scale7: [1, 7], nps11: [0, 10], clarity5: [1, 5] };
const ROLE_LABEL = { fastlege: { nb: 'fastlege', en: 'GP' }, dps: { nb: 'DPS', en: 'DPS' } };

const [, , mode = 'plan', ...rest] = process.argv;
const flag = (name) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
};

/** The set this run works on: the study forms, or the pilot copy of them. */
const ROUND = flag('round') === 'pilot' ? 'pilot' : 'study';
const SET = ROUND === 'pilot' ? 'pilotForms' : 'forms';
const inRound = (form) => ROUND === 'study' || /^S\d/.test(form.key);
const roundForms = () => instrument.forms.filter(inRound);

/** The step a form belongs to (S2.fastlege → S2): sendt.html marks only the form its receipt names. */
const stepOf = (key) => key.split('.')[0];

/* ---------- From the instrument to Nettskjema elements ---------- */

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const para = (s) => `<p>${esc(s)}</p>`;
// 3.8, part C: the forms are in Norwegian only (Jishnu, 24 November; F17, F62). The English stays in the instrument
// for the build sheet and the thesis, and never reaches Nettskjema.
const nb = (t) => t.nb;

export function formTitle(form, round = ROUND) {
  const variant = form.key.split('.')[1];
  const role = variant ? ROLE_LABEL[variant] : undefined;
  const title = role ? `${form.title.nb}, ${role.nb}` : form.title.nb;
  return `ATLAS: ${title}${round === 'pilot' ? ' (pilot)' : ''}`;
}

// Nettskjema's rule for a form title (the API schema's pattern, written so a JavaScript expression accepts it):
// letters, digits, spaces and a short list of signs; «·» and curly quotes are refused. At most 130 characters.
const TITLE_SIGNS = /^[#`'"=!&+{}[\]*;:()/.,?_«»¿¡€¢–\-@\d\s\p{L}]+$/u;
export function titleProblem(title) {
  if (title.length > 130) return `title longer than 130 characters (${title.length})`;
  const bad = [...new Set([...title].filter((ch) => !TITLE_SIGNS.test(ch)))];
  return bad.length ? `title has signs Nettskjema refuses: ${bad.join(' ')}` : undefined;
}

function question(it, type, extra = {}) {
  const description = [];
  if (it.privacyLine) description.push(`<p><em>${esc(nb(instrument.privacyLine))}</em></p>`);
  if (it.hint) description.push(para(nb(it.hint)));
  return {
    elementType: type,
    text: it.text.nb,
    ...(description.length ? { description: description.join('') } : {}),
    isMandatory: it.required === true,
    externalElementId: it.codebook,
    ...extra,
  };
}

function options(it) {
  // A choice is coded by its place unless it names its own code (the decision items, 3.6).
  return it.options.map((o, i) => ({ sequence: i + 1, text: nb(o), externalAnswerOptionId: o.code ?? String(i + 1) }));
}

/** The items still waiting for the owner's ruling (`draft`): a form that holds one is not made or updated without --drafts. */
export function draftItems(form) {
  return form.pages.flatMap((p) => p.items).filter((it) => it.draft).map((it) => it.id);
}
const draftsAllowed = () => rest.includes('--drafts');
function heldForDrafts(form) {
  const ids = draftItems(form);
  if (!ids.length || draftsAllowed()) return false;
  console.log(`${pad(form.key, 12)} holds wording or choices waiting for the owner's ruling: ${ids.join(', ')}`);
  return true;
}

function itemElement(it) {
  if (it.type in SCALES) {
    // Every scale is one row of single choices (3.8, part C; F18, F86): Nettskjema draws its linear scale as a column
    // and a single choice with isHorizontal as a row. The points keep their values (1 to 7), so the data read as before;
    // the anchors stand in the description, and «Vet ikke» after the points is coded vet_ikke (I-18).
    if (it.dontKnow && !it.anchors) throw new Error(`«Vet ikke» is built only on a scale with anchors (${it.id})`);
    const [min, max] = SCALES[it.type];
    const points = Array.from({ length: max - min + 1 }, (_, i) => String(min + i));
    // 3.9.6 (B-22, C14): the labels stand beside their points (1, the middle where set, and 7), as the pilot asked; the
    // value stays the number, so the data read as before. The description line stays for screen readers and the export.
    const midPoint = String(Math.round((min + max) / 2));
    const label = (n) =>
      !it.anchors ? n : n === String(min) ? `${n} ${nb(it.anchors.low)}` : n === String(max) ? `${n} ${nb(it.anchors.high)}` : it.anchors.mid && n === midPoint ? `${n} ${nb(it.anchors.mid)}` : n;
    const q = question(it, 'RADIO', {
      isHorizontal: true,
      answerOptions: [
        ...points.map((n, i) => ({ sequence: i + 1, text: label(n), externalAnswerOptionId: n })),
        ...(it.dontKnow ? [{ sequence: points.length + 1, text: nb(it.dontKnow), externalAnswerOptionId: 'vet_ikke' }] : []),
      ],
    });
    if (it.anchors)
      q.description =
        (q.description ?? '') +
        para(`${min} = ${nb(it.anchors.low)}, ${it.anchors.mid ? `${midPoint} = ${nb(it.anchors.mid)}, ` : ''}${max} = ${nb(it.anchors.high)}`);
    return q;
  }
  switch (it.type) {
    case 'choice':
    case 'importance3':
      return question(it, 'RADIO', { answerOptions: options(it) });
    case 'consent':
      return question(it, 'CHECKBOX', { answerOptions: options(it) });
    case 'text':
      return question(it, 'QUESTION');
    case 'longtext':
      return question(it, 'QUESTION_MULTILINE', { maxNumberOfCharacters: LONG_TEXT_MAX });
    case 'stop':
      // A text element's content is its description; Nettskjema keeps «text» for headings (at most 180 characters).
      return { elementType: 'TEXT', description: `<p><strong>${esc(it.text.nb)}</strong></p>` };
    case 'note':
      return { elementType: 'TEXT', description: para(it.text.nb) };
    case 'heading':
      return { elementType: 'HEADING', text: it.text.nb };
    case 'locked':
      // Filled and locked by ATLAS from the address: CB<codebook>=<value>&LCK<codebook>=true.
      return question({ ...it, required: false }, 'QUESTION');
    default:
      throw new Error(`no Nettskjema element for item type «${it.type}» (${it.id})`);
  }
}

/** The form's elements, in the order the preview shows them. */
export function formElements(form) {
  const out = [];
  // At the top of every form: the intro (with the consent line) and the privacy line.
  const intro = [para(form.intro.nb)];
  if (!form.intro.nb.includes(instrument.consentLine.nb)) intro.push(para(instrument.consentLine.nb));
  intro.push(`<p><em>${esc(nb(instrument.privacyLine))}</em></p>`);
  out.push({ elementType: 'TEXT', description: intro.join('') });
  form.pages.forEach((page, pi) => {
    if (pi > 0) out.push({ elementType: 'PAGE_BREAK' });
    const locked = page.items.filter((it) => it.type === 'locked');
    const lockedBlock = () => [{ elementType: 'HEADING', text: nb(instrument.lockedHeading) }, ...locked.map(itemElement)];
    // The locked fields sit where the preview puts them: first when the page starts with them, else last.
    const lockedFirst = locked.length > 0 && page.items[0]?.type === 'locked';
    if (lockedFirst) out.push(...lockedBlock());
    for (const it of page.items) if (it.type !== 'locked') out.push(itemElement(it));
    if (locked.length > 0 && !lockedFirst) out.push(...lockedBlock());
  });
  return out.map((e, i) => ({ ...e, sequence: i + 1 }));
}

export function formSettings(form, editors) {
  return {
    title: formTitle(form),
    formType: 'DEFAULT',
    languageCode: 'nb',
    // The progress line («2/3, 67 %») drew the eye away from the step at hand (F20).
    shouldHideProgressBar: true,
    collectsPersonalData: false,
    sensitivePersonalDataCollected: false,
    respondentGroup: 'ALL',
    codebookActivated: true,
    postponable: false,
    sendingReceiptToRespondent: false,
    offeringReceiptToRespondent: false,
    editorsSubmissionEmailType: 'NONE',
    receiptText: `${para(form.receipt.nb)}<div><a class="receipt-link-as-button" href="${SITE}sendt.html?skjema=${stepOf(form.key)}" rel="noopener noreferrer">Tilbake til ATLAS</a></div>`,
    editors: editors.map((username) => ({ username })),
  };
}

export function payload(form, editors) {
  return { formSettings: formSettings(form, editors), elements: formElements(form) };
}

/* ---------- Credentials, token and requests (never printed) ---------- */

function credentials() {
  const path = process.env.NETTSKJEMA_CREDENTIALS || join(homedir(), 'nettskjema-api', 'atlas.json');
  if (!existsSync(path)) throw new Error(`no credentials file at ${path}`);
  const c = JSON.parse(readFileSync(path, 'utf8'));
  if (!c.clientId || !c.clientSecret || /^PASTE/.test(c.clientId) || /^PASTE/.test(c.clientSecret)) throw new Error('the credentials file has no client ID or secret');
  const editor = flag('editor') || c.editor;
  return { id: String(c.clientId).trim(), secret: String(c.clientSecret).trim(), editor: editor ? String(editor).trim() : undefined };
}

let token;
async function getToken(c) {
  if (token) return token;
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${c.id}:${c.secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) throw new Error(`token: HTTP ${res.status}`);
  token = (await res.json()).access_token;
  return token;
}

async function api(c, method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await getToken(c)}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : undefined;
}

/* ---------- Addresses in public/atlas-config.json ---------- */

const readConfig = () => JSON.parse(readFileSync(configPath, 'utf8'));
const formIdOf = (address) => {
  const m = /^https:\/\/nettskjema\.no\/a\/(\d+)\/?$/.exec(String(address || '').trim());
  return m ? Number(m[1]) : undefined;
};
const addressOf = (cfg, key) => (cfg[SET] ?? {})[key];
function saveAddress(key, formId) {
  const cfg = readConfig();
  cfg[SET] = { ...(cfg[SET] ?? {}), [key]: ANSWER_URL(formId) };
  writeFileSync(configPath, `${JSON.stringify(cfg, null, 2)}\n`);
}

/**
 * The person who edits the forms beside the API client: --editor, the credentials file's "editor", or else the person
 * already editing the forms this config names (the first editor that is not an API client). Only a username, never a
 * secret, is printed.
 */
async function editorFor(c) {
  if (c.editor) return c.editor;
  const cfg = readConfig();
  for (const [key, address] of Object.entries({ ...(cfg.forms ?? {}), ...(cfg.pilotForms ?? {}) })) {
    const id = formIdOf(address);
    if (!id) continue;
    const s = await api(c, 'GET', `/form/${id}/settings`);
    const human = (s?.editors ?? []).map((e) => e?.username).find((u) => u && !/@apiclient$/.test(u));
    if (human) {
      console.log(`Editor: ${human} (the editor of ${key}, form ${id})`);
      return human;
    }
  }
  return undefined;
}

/* ---------- Verify: the form as stored against the instrument ---------- */

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/<p>\s*<\/p>/g, '').trim();
const plain = (s) =>
  norm(
    String(s ?? '')
      .replace(/<[^>]*>/g, ' ')
      // Nettskjema keeps some signs as numeric references («=» as &#61;), as it does in the receipt (3.8).
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'),
  );

async function verifyForm(c, form, formId) {
  const want = formElements(form);
  const got = await api(c, 'GET', `/form/${formId}/elements`);
  const problems = [];
  if (!Array.isArray(got)) return ['no element list came back'];
  if (got.length !== want.length) problems.push(`${got.length} elements, expected ${want.length}`);
  // In the form's order, as the list comes back («sequence» starts again on each page).
  want.forEach((w, i) => {
    const g = got[i];
    const where = `element ${i + 1} (${w.externalElementId ?? w.elementType})`;
    if (!g) return;
    if (g.elementType !== w.elementType) problems.push(`${where}: type ${g.elementType}, expected ${w.elementType}`);
    if (w.text !== undefined && w.elementType !== 'TEXT' && norm(g.text) !== norm(w.text)) problems.push(`${where}: text differs`);
    if (plain(g.description ?? '') !== plain(w.description ?? '')) problems.push(`${where}: description differs`);
    if (w.externalElementId && g.externalElementId !== w.externalElementId) problems.push(`${where}: codebook «${g.externalElementId ?? ''}», expected «${w.externalElementId}»`);
    if (w.isMandatory !== undefined && Boolean(g.isMandatory) !== w.isMandatory) problems.push(`${where}: required ${Boolean(g.isMandatory)}, expected ${w.isMandatory}`);
    if (w.minimumValue !== undefined && (g.minimumValue !== w.minimumValue || g.maximumValue !== w.maximumValue)) problems.push(`${where}: scale ${g.minimumValue} to ${g.maximumValue}`);
    if (w.answerOptions) {
      // Nettskjema keeps an option's text with HTML entities («Don&#39;t know»), so both sides are compared as plain text.
      const go = (g.answerOptions ?? []).map((o) => `${o.externalAnswerOptionId ?? ''}=${plain(o.text)}`).join('; ');
      const wo = w.answerOptions.map((o) => `${o.externalAnswerOptionId}=${plain(o.text)}`).join('; ');
      if (go !== wo) problems.push(`${where}: options «${go}», expected «${wo}»`);
    }
  });
  problems.push(...routingProblems(got, form));
  const s = await api(c, 'GET', `/form/${formId}/settings`);
  const ws = formSettings(form, []);
  for (const k of ['title', 'respondentGroup', 'collectsPersonalData', 'sensitivePersonalDataCollected', 'codebookActivated', 'shouldHideProgressBar']) {
    if (s?.[k] !== ws[k]) problems.push(`setting ${k}: ${JSON.stringify(s?.[k])}, expected ${JSON.stringify(ws[k])}`);
  }
  problems.push(...receiptProblems(s?.receiptText, form.key));
  return problems;
}

/**
 * The receipt must lead back with the form's own name (`sendt.html?skjema=S3`): sendt.html then marks only that step,
 * and S9's receipt marks none. A receipt without the name would mark whatever step is waiting.
 */
export function receiptProblems(receiptText, key) {
  // Nettskjema stores the link with character references (`skjema&#61;S1`); the browser reads them as `skjema=S1`.
  const text = String(receiptText ?? '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
  if (!text.includes(`${SITE}sendt.html`)) return ['receipt: the button back to ATLAS is missing'];
  const link = `${SITE}sendt.html?skjema=${stepOf(key)}"`;
  if (text.includes(link)) return [];
  const at = text.indexOf(`${SITE}sendt.html`);
  const found = text.slice(at + SITE.length, at + SITE.length + 40).replace(/\s+/g, ' ');
  return [`receipt: the button back to ATLAS does not name the form (sendt.html?skjema=${stepOf(key)}); it reads «${found}»`];
}

/* ---------- Modes ---------- */

const pad = (s, n) => String(s).padEnd(n);

function summaryRow(form) {
  const items = form.pages.flatMap((p) => p.items);
  const questions = items.filter((it) => !['locked', 'stop', 'note', 'heading'].includes(it.type));
  const required = questions.filter((it) => it.required).length;
  return `${pad(form.key, 12)} ${pad(formTitle(form), 62)} ${pad(form.pages.length, 5)} ${pad(questions.length, 9)} ${pad(required, 8)} ${form.locked.join(', ')}`;
}

async function plan() {
  const editors = ['<API-klienten>@apiclient', '<din Nettskjema-bruker>'];
  const all = roundForms().map((f) => ({ key: f.key, body: payload(f, editors) }));
  let schemaNote = 'not checked against the API schema (run with --spec <api-docs.json>)';
  const specPath = flag('spec');
  if (specPath) {
    const { default: Ajv2020 } = await import('ajv/dist/2020.js');
    // Text patterns in the spec use escapes a JavaScript regular expression refuses; the shape is what matters here.
    const spec = JSON.parse(readFileSync(specPath, 'utf8'), (k, v) => (k === 'pattern' ? undefined : v));
    const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
    ajv.addSchema({ $id: 'spec', components: spec.components });
    const check = ajv.compile({ $ref: 'spec#/components/schemas/FormSettingsAndElementsDTO' });
    const bad = all.filter((p) => !check(p.body)).map((p) => `${p.key}: ${ajv.errorsText(check.errors)}`);
    // The request schema is loose, so also insist on the required settings and known element types.
    const required = spec.components.schemas.CreateFormSettingsDTO.required;
    const types = spec.components.schemas.ElementDTO.properties.elementType.enum;
    for (const p of all) {
      for (const r of required) if (p.body.formSettings[r] === undefined) bad.push(`${p.key}: setting ${r} missing`);
      for (const e of p.body.elements) if (!types.includes(e.elementType)) bad.push(`${p.key}: unknown element type ${e.elementType}`);
    }
    if (bad.length) {
      console.error(bad.join('\n'));
      process.exitCode = 1;
    }
    schemaNote = bad.length ? `${bad.length} problems against the API schema` : `${all.length} of ${all.length} match the API schema`;
  }
  // The schema check leaves out text patterns, so the title rule is checked here.
  const titles = roundForms().map((f) => [f.key, titleProblem(formTitle(f))]).filter(([, p]) => p);
  if (titles.length) {
    console.error(titles.map(([k, p]) => `${k}: ${p}`).join('\n'));
    process.exitCode = 1;
  }
  const out = flag('out');
  if (out) writeFileSync(out, `${JSON.stringify(all, null, 2)}\n`);
  console.log('Nettskjema plan: nothing is created and nothing is sent.');
  console.log(`Source: app/src/content/instrument.json, ${roundForms().length} forms (${ROUND === 'pilot' ? 'the pilot set, under pilotForms' : 'the study set, under forms'}). Payloads: ${schemaNote}.`);
  console.log('');
  console.log(`${pad('Form', 12)} ${pad('Title in Nettskjema', 62)} ${pad('Pages', 5)} ${pad('Questions', 9)} ${pad('Required', 8)} Locked fields`);
  for (const f of roundForms()) console.log(summaryRow(f));
  const routed = roundForms().filter((f) => routingWanted(f).length);
  if (routed.length) {
    console.log('');
    console.log('Shown only on an answer (set after create or update, then checked by verify; 3.9, ruling B-4):');
    for (const f of routed) console.log(`  ${pad(f.key, 12)} ${routingWanted(f).map((r) => `${r.codebook} when ${r.item} = ${r.option}`).join('; ')}`);
  }
  const waiting = roundForms().filter((f) => draftItems(f).length);
  if (waiting.length) {
    console.log('');
    console.log('Waiting for the owner\'s ruling (create and update leave these forms alone unless --drafts is passed):');
    for (const f of waiting) console.log(`  ${pad(f.key, 12)} ${draftItems(f).join(', ')}`);
  }
}

/**
 * The forms a run of create or update works on: --only limits them, and a form that holds an item still waiting for the
 * owner's ruling is held back here, before any credential is read or anything is sent.
 */
function formsToWorkOn() {
  const only = flag('only')?.split(',').map((s) => s.trim());
  const forms = roundForms().filter((f) => !only || only.includes(f.key));
  // All or nothing: if any form named is held, none is changed, so a set never ends half one version and half another.
  const held = forms.filter((f) => heldForDrafts(f));
  if (held.length) {
    console.log(`Nothing was changed. Rule the items above first (then remove their «draft» marks), or pass --drafts to change the forms anyway.`);
    process.exitCode = 1;
    return [];
  }
  return forms;
}

async function create() {
  const forms = formsToWorkOn();
  if (!forms.length) return;
  const c = credentials();
  const editor = await editorFor(c);
  if (!editor) throw new Error('no editor: add "editor" to the credentials file or pass --editor <Nettskjema username>');
  const editors = [`${c.id}@apiclient`, editor];
  for (const form of forms) {
    const existing = formIdOf(addressOf(readConfig(), form.key));
    if (existing) {
      console.log(`${pad(form.key, 12)} already has an address (form ${existing}); left as it is`);
      continue;
    }
    const titleBad = titleProblem(formTitle(form));
    if (titleBad) throw new Error(`${form.key}: ${titleBad}`);
    const { formId } = await api(c, 'POST', '/form', payload(form, editors));
    saveAddress(form.key, formId);
    await fixCodebook(c, form, formId);
    await fixRouting(c, form, formId);
    const problems = await verifyForm(c, form, formId);
    console.log(`${pad(form.key, 12)} created: ${ANSWER_URL(formId)}${problems.length ? `\n  check: ${problems.join('\n  check: ')}` : ', checked: matches the instrument'}`);
  }
}

/**
 * The codebook names, set explicitly where Nettskjema did not keep the ones the elements were sent with: after `create`,
 * and after `update`, whose elements replace the form's and may add questions (3.6 adds the decision items and C1-06).
 */
export async function fixCodebook(c, form, formId) {
  const got = await api(c, 'GET', `/form/${formId}/elements`);
  const want = formElements(form);
  const elementMap = {};
  const optionMap = {};
  // The list comes back in the form's order. («sequence» starts again on each page, and a page break has no id.)
  got.forEach((g, i) => {
    const w = want[i];
    if (!w?.externalElementId || g.elementId == null) return;
    if (g.externalElementId !== w.externalElementId) elementMap[g.elementId] = w.externalElementId;
    (g.answerOptions ?? []).forEach((o, j) => {
      const code = w.answerOptions?.[j]?.externalAnswerOptionId;
      if (code && o.answerOptionId != null && o.externalAnswerOptionId !== code) optionMap[o.answerOptionId] = code;
    });
  });
  if (Object.keys(elementMap).length || Object.keys(optionMap).length) {
    await api(c, 'PUT', `/form/${formId}/codebook`, { elementIdsAndExternalElementIdsMap: elementMap, subElementIdsAndExternalElementIdsMap: {}, answerOptionIdsAndExternalAnswerOptionIdsMap: optionMap });
  }
}

/**
 * 3.9 (ruling B-4): an item with `showIf` is shown only when an earlier choice in the form has the named answer (for
 * example «Hva?» only after «Ja»). Nettskjema keeps this as the element's `routingReferenceIds`: the ids of the answer
 * options that show it. Those ids exist only once the form does, so they are set after `create` or `update`, by sending
 * the form's elements back with the ids filled in. Hidden elements are not required by Nettskjema, so «required» holds
 * only when shown.
 */
export function routingWanted(form) {
  return form.pages.flatMap((p) => p.items).filter((it) => it.showIf).map((it) => ({ codebook: it.codebook, ...it.showIf }));
}
function routingIds(got, want) {
  const byCode = new Map(got.filter((g) => g.externalElementId).map((g) => [g.externalElementId, g]));
  return want.map((w) => {
    const target = byCode.get(w.codebook);
    const source = byCode.get(w.item);
    const option = (source?.answerOptions ?? []).find((o) => o.externalAnswerOptionId === w.option);
    return { ...w, target, optionId: option?.answerOptionId };
  });
}
export async function fixRouting(c, form, formId) {
  const want = routingWanted(form);
  if (!want.length) return;
  const got = await api(c, 'GET', `/form/${formId}/elements`);
  const found = routingIds(got, want);
  const missing = found.filter((f) => !f.target || f.optionId == null);
  if (missing.length) throw new Error(`${form.key}: cannot set routing for ${missing.map((m) => m.codebook).join(', ')} (element or option not found)`);
  for (const f of found) f.target.routingReferenceIds = [f.optionId];
  await api(c, 'PUT', `/form/${formId}/elements`, got);
}
function routingProblems(got, form) {
  return routingIds(got, routingWanted(form))
    .filter((f) => !f.target || f.optionId == null || JSON.stringify(f.target.routingReferenceIds ?? []) !== JSON.stringify([f.optionId]))
    .map((f) => `routing: «${f.codebook}» is not shown only on «${f.item}» = «${f.option}»`);
}

/** Brings forms that already exist in line with the instrument. Refuses a form that has answers. */
async function update() {
  const forms = formsToWorkOn();
  if (!forms.length) return;
  const c = credentials();
  const editor = await editorFor(c);
  if (!editor) throw new Error('no editor: add "editor" to the credentials file or pass --editor <Nettskjema username>');
  const editors = [`${c.id}@apiclient`, editor];
  const mine = await api(c, 'GET', '/form/me');
  const answers = new Map((mine ?? []).map((f) => [f.formId, f.numberOfDeliveredSubmissions ?? 0]));
  for (const form of forms) {
    const id = formIdOf(addressOf(readConfig(), form.key));
    if (!id) {
      console.log(`${pad(form.key, 12)} no address yet: use create`);
      continue;
    }
    if ((answers.get(id) ?? 0) > 0) {
      console.log(`${pad(form.key, 12)} has ${answers.get(id)} answers: left as it is. Only your own test answers may be deleted in Nettskjema («Slett alle svar»); pilot or study answers are kept, so export them and stop`);
      continue;
    }
    await api(c, 'PATCH', `/form/${id}/settings`, formSettings(form, editors));
    await api(c, 'PUT', `/form/${id}/elements`, formElements(form));
    await fixCodebook(c, form, id);
    await fixRouting(c, form, id);
    const problems = await verifyForm(c, form, id);
    console.log(`${pad(form.key, 12)} updated${problems.length ? `\n  check: ${problems.join('\n  check: ')}` : ', checked: matches the instrument'}`);
  }
}

async function verify() {
  const c = credentials();
  const cfg = readConfig();
  let bad = 0;
  for (const form of roundForms()) {
    const id = formIdOf(addressOf(cfg, form.key));
    if (!id) {
      // A form without an address would show «ikke klart ennå» in its step, so verify fails on it.
      bad++;
      console.log(`${pad(form.key, 12)} no address yet: use create`);
      continue;
    }
    const problems = await verifyForm(c, form, id);
    if (problems.length) bad++;
    console.log(`${pad(form.key, 12)} ${problems.length ? `${problems.length} differences\n  ${problems.join('\n  ')}` : 'matches the instrument'}`);
  }
  if (bad) process.exitCode = 1;
}

async function status() {
  const c = credentials();
  const cfg = readConfig();
  const mine = await api(c, 'GET', '/form/me');
  const byId = new Map((mine ?? []).map((f) => [f.formId, f]));
  for (const form of roundForms()) {
    const id = formIdOf(addressOf(cfg, form.key));
    const f = id ? byId.get(id) : undefined;
    console.log(`${pad(form.key, 12)} ${id ? (f ? `${f.numberOfDeliveredSubmissions ?? 0} answers, ${f.open ? 'open' : 'closed'}` : `form ${id} is not visible to the client`) : 'no address yet'}`);
  }
}

/**
 * A moment as Nettskjema takes the open period: Norwegian wall time, to the second, with no offset
 * (2026-10-18T18:05:07). Nettskjema writes the period this way, and refused a time in «Z» and one with an offset.
 */
export function osloWallTime(at = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Oslo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}

/** The end of a day in Norway as Nettskjema takes it (2026-11-30T23:59:00), or undefined for anything that is not a date. */
export function osloEndOfDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day ?? ''))) return undefined;
  const noon = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(noon.getTime()) || noon.toISOString().slice(0, 10) !== day) return undefined;
  return `${day}T23:59:00`;
}

/**
 * Sets the open period of every form in the set (--only limits it), then reads back whether each is open. A form that
 * does not read as it should is named, and the run ends with an error.
 */
async function setOpenPeriod(c, period, label, wantOpen) {
  const cfg = readConfig();
  const only = flag('only')?.split(',').map((s) => s.trim());
  for (const form of roundForms()) {
    if (only && !only.includes(form.key)) continue;
    const id = formIdOf(addressOf(cfg, form.key));
    if (!id) {
      console.log(`${pad(form.key, 12)} no address yet`);
      continue;
    }
    // Only the open period changes: the API takes one or more settings and leaves the rest as they are. It answers
    // 204 when all are set, and 207 with the reasons when some are not.
    const partly = await api(c, 'PATCH', `/form/${id}/settings`, period);
    if (partly) {
      process.exitCode = 1;
      console.log(`${pad(form.key, 12)} not every setting was changed: ${JSON.stringify(partly).slice(0, 300)}`);
    }
  }
  const mine = await api(c, 'GET', '/form/me');
  const byId = new Map((mine ?? []).map((f) => [f.formId, f]));
  for (const form of roundForms()) {
    if (only && !only.includes(form.key)) continue;
    const id = formIdOf(addressOf(cfg, form.key));
    const f = id ? byId.get(id) : undefined;
    if (!id) continue;
    const as = f ? (f.open ? 'open' : 'closed') : 'not visible to the client';
    const off = !f || Boolean(f.open) !== wantOpen;
    if (off) process.exitCode = 1;
    console.log(`${pad(form.key, 12)} ${label}: ${as}${f?.openTo ? `, open to ${f.openTo}` : ''}${off ? `  <- expected ${wantOpen ? 'open' : 'closed'}: check the form in Nettskjema` : ''}`);
  }
}

async function open() {
  const openTo = osloEndOfDay(flag('until'));
  if (!openTo) throw new Error('open needs --until YYYY-MM-DD: the last day the forms take answers (Norwegian time)');
  if (ROUND === 'study' && !rest.includes('--study')) throw new Error('this would open the study forms: add --study if that is meant, or use --round pilot');
  // The opening is set an hour back, so the form takes answers at once.
  await setOpenPeriod(credentials(), { openFrom: osloWallTime(new Date(Date.now() - 3_600_000)), openTo }, `opened through ${flag('until')}`, true);
}

async function close() {
  await setOpenPeriod(credentials(), { openTo: osloWallTime() }, 'closed now', false);
}

const modes = { plan, create, update, verify, status, open, close };
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  if (!modes[mode]) {
    console.error(`unknown mode «${mode}»: use plan, create, update, verify, status, open or close`);
    process.exit(2);
  }
  modes[mode]().catch((e) => {
    // Error messages carry the HTTP status and Nettskjema's message, never the secret or the token.
    console.error(`nettskjema ${mode}: ${e.message}`);
    process.exit(1);
  });
}
