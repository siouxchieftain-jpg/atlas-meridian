import type { CoreCaseId, FormKey, Role } from '../content/types';
import type { FormStep, Intervju, RoleChoice } from '../state/types';
import { readSession, removeSession, writeSession, browseFlag } from '../state/persist';
import { rolleValue } from '../state/study';
import { instrument } from '../content';

/** The pilot round answers into its own copy of the study forms; the study round into the study forms. */
export type Round = 'pilot' | 'study';

/** The study's own forms. R1 and R2 (review mode) are the same in both rounds. */
export const STUDY_FORM_KEYS: FormKey[] = ['S1', 'S2.fastlege', 'S2.dps', 'S3.fastlege', 'S3.dps', 'S4.fastlege', 'S4.dps', 'S5.fastlege', 'S5.dps', 'S7.fastlege', 'S7.dps', 'S8', 'S9'];

/** Runtime configuration, edited by the owner in public/atlas-config.json. */
export interface AtlasConfig {
  /**
   * The addresses in use, for example https://nettskjema.no/a/123456. Empty = not ready. In the pilot round the
   * study forms come from `pilotForms`, so no pilot answer ever lands in a study form.
   */
  forms: Partial<Record<FormKey, string>>;
  /** «pilot» until the owner switches to «study» in atlas-config.json. A missing value is the study round. */
  round: Round;
  /** The first day of the study (ISO date), shown in the closed message. */
  opens?: string;
  /** The last day the study takes answers (ISO date). After it, Velkommen says the study has ended (study round only). */
  closes?: string;
  /** The information letter Velkommen links to. */
  informationLetter?: string;
  /** Contact lines shown on Velkommen. */
  contact?: { nb: string; en: string };
}

export const NETTSKJEMA_ORIGIN = 'https://nettskjema.no';

let config: AtlasConfig = { forms: {}, round: 'study' };
let loaded = false;

/** The file as the owner writes it. */
interface ConfigFile {
  round?: string;
  forms?: Record<string, unknown>;
  pilotForms?: Record<string, unknown>;
  studyPeriod?: { opens?: unknown; closes?: unknown };
  informationLetter?: string;
  contact?: { nb?: string; en?: string };
}

const isoDate = (v: unknown): string | undefined => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : undefined);

/** The configuration from the file's shape: the round picks the study forms; R1 and R2 come from `forms` in both rounds. */
export function resolveConfig(json: ConfigFile): AtlasConfig {
  const round: Round = json.round === 'pilot' ? 'pilot' : 'study';
  const pick = (set: Record<string, unknown> | undefined, k: string) => {
    const v = set?.[k];
    return typeof v === 'string' && v.trim() ? v.trim() : undefined;
  };
  const forms: AtlasConfig['forms'] = {};
  const keys = new Set([...Object.keys(json.forms ?? {}), ...STUDY_FORM_KEYS]);
  keys.forEach((k) => {
    const study = (STUDY_FORM_KEYS as string[]).includes(k);
    const v = study && round === 'pilot' ? pick(json.pilotForms, k) : pick(json.forms, k);
    if (v) forms[k as FormKey] = v;
  });
  const contact = json.contact && (json.contact.nb?.trim() || json.contact.en?.trim()) ? { nb: json.contact.nb ?? '', en: json.contact.en ?? '' } : undefined;
  const informationLetter = json.informationLetter?.trim() ? json.informationLetter.trim() : undefined;
  return { forms, round, opens: isoDate(json.studyPeriod?.opens), closes: isoDate(json.studyPeriod?.closes), informationLetter, contact };
}

export async function loadConfig(): Promise<AtlasConfig> {
  if (loaded) return config;
  try {
    const res = await fetch(`./atlas-config.json?v=${encodeURIComponent(__ATLAS_VERSJON__)}`, { cache: 'no-store' });
    if (res.ok) config = resolveConfig((await res.json()) as ConfigFile);
  } catch {
    config = { forms: {}, round: 'study' };
  }
  loaded = true;
  return config;
}

/** The locked `versjon`: the build, and «-pilot» on every answer collected in the pilot round. */
export function versjonValue(): string {
  return config.round === 'pilot' ? `${__ATLAS_VERSJON__}-pilot` : __ATLAS_VERSJON__;
}

/**
 * True once the study's last day has passed: Velkommen then says the study has ended and starts nothing. Never in the
 * pilot round, and never without a closing date.
 */
export function studyClosed(today: string = osloToday()): boolean {
  return config.round === 'study' && !!config.closes && today > config.closes;
}

/** Today's date in Norway (YYYY-MM-DD), so the study closes at Norwegian midnight whatever the computer's clock zone. */
export function osloToday(now: Date = new Date()): string {
  try {
    // sv-SE writes dates as YYYY-MM-DD.
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Oslo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function getConfig(): AtlasConfig {
  return config;
}

/* ---------- Which form a step uses ---------- */

export function formKeyFor(step: FormStep, role: Role): FormKey {
  const r = role === 'gp' ? 'fastlege' : 'dps';
  switch (step) {
    case 'S1':
      return 'S1';
    case 'S2':
      return `S2.${r}` as FormKey;
    case 'S3':
      // One form per role since 3.6: the decision item offers each role its own choices (F-29, I-1).
      return `S3.${r}` as FormKey;
    case 'S4':
      return `S4.${r}` as FormKey;
    case 'S5':
      return `S5.${r}` as FormKey;
    case 'S7':
      // Both roles since 3.9.5 (DPS had no Torbjørn before).
      return `S7.${r}` as FormKey;
    case 'S8':
      return 'S8';
    case 'S9':
      return 'S9';
  }
}

export const STEP_CASE: Partial<Record<FormStep, CoreCaseId>> = { S3: 'kari', S4: 'erlend', S5: 'astrid', S7: 'torbjorn' };
export const STEP_VIGNETT: Partial<Record<FormStep, string>> = { S3: 'V1', S4: 'V3', S5: 'V4', S7: 'V2', S8: 'V5' };

/** `steg` value: S1 … S8, with `-etter` for a case form opened after «Vis ATLAS». */
export function stegValue(step: FormStep, visAtlas: Partial<Record<CoreCaseId, boolean>>): string {
  const c = STEP_CASE[step];
  return c && visAtlas[c] ? `${step}-etter` : step;
}

export interface LockedFields {
  [codebook: string]: string;
}

/**
 * The locked context for a study form. Values are Norwegian in both languages.
 * `studienavn` (the random study name) sorts one person's forms together; it
 * is empty only before a role is chosen, and an empty value is never sent.
 */
export function studyLocked(
  step: FormStep,
  roleChoice: RoleChoice | undefined,
  intervju: Intervju | undefined,
  visAtlas: Partial<Record<CoreCaseId, boolean>>,
  studienavn?: string,
  caseTime?: Partial<Record<string, { start?: number; end?: number }>>,
  guideDetail?: Partial<Record<string, boolean>>,
): LockedFields {
  const fields: LockedFields = {
    rolle: rolleValue(roleChoice),
    intervju: intervju ?? 'Vil ikke svare',
    studienavn: studienavn ?? '',
    steg: stegValue(step, visAtlas),
  };
  const vignett = STEP_VIGNETT[step];
  if (vignett) fields.vignett = vignett;
  fields.versjon = versjonValue();
  if (step === 'S2' && caseTime) fields.minutter = minutesValue(caseTime);
  if (step === 'S2' && caseTime) fields.detaljer = detailValue(caseTime, visAtlas, guideDetail ?? {});
  return fields;
}

const CASE_LABEL: Record<CoreCaseId, string> = { kari: 'Kari', erlend: 'Erlend', astrid: 'Astrid', torbjorn: 'Torbjørn' };

/**
 * 3.9.2 (B-16): minutes per core case, from the case shown without ATLAS (after the briefing) to its end, then the sum
 * of the rounded values: «Kari 7, Erlend 9, i alt 16». Only cases with both times; pauses and form time inside a case
 * are counted in. Empty when no case is done (never sent).
 */
export function minutesValue(caseTime: Partial<Record<string, { start?: number; end?: number }>>): string {
  const parts: string[] = [];
  let sum = 0;
  (Object.keys(CASE_LABEL) as CoreCaseId[]).forEach((c) => {
    const t = caseTime[c];
    // A case skipped without being worked has the same start and end (one «done»): it is left out (check 17, S8).
    if (t?.start === undefined || t.end === undefined || t.end - t.start < 1000) return;
    const m = Math.max(1, Math.round((t.end - t.start) / 60000));
    sum += m;
    parts.push(`${CASE_LABEL[c]} ${m}`);
  });
  return parts.length ? `${parts.join(', ')}, i alt ${sum}` : '';
}

/**
 * 3.9.4: for each core case that was worked to its end with ATLAS shown, whether the participant opened the detail under
 * the criteria overview («Vis hva DPS ser etter») before their own decision: «Kari ja, Erlend nei». The cases with minutes,
 * except Astrid; empty when no case is done (never sent). It is a record of one press, kept in the browser until the closing form is sent.
 */
export function detailValue(
  caseTime: Partial<Record<string, { start?: number; end?: number }>>,
  visAtlas: Partial<Record<string, boolean>>,
  guideDetail: Partial<Record<string, boolean>>,
): string {
  const parts: string[] = [];
  (Object.keys(CASE_LABEL) as CoreCaseId[]).forEach((c) => {
    const t = caseTime[c];
    if (t?.start === undefined || t.end === undefined || t.end - t.start < 1000) return;
    if (!visAtlas[c]) return;
    // Astrid's detail stays open from the start, as in 3.9.3 (her screens carry a tested principle): nothing to record.
    if (c === 'astrid') return;
    parts.push(`${CASE_LABEL[c]} ${guideDetail[c] ? 'ja' : 'nei'}`);
  });
  return parts.join(', ');
}

/**
 * The locked context for S9, the feedback form: who (role and study name), where (`side`, the screen, and `seksjon`,
 * the part) and the build. No step, so one person can send it as often as they like.
 */
export function feedbackLocked(roleChoice: RoleChoice | undefined, studienavn: string | undefined, side: string, seksjon: string): LockedFields {
  return { rolle: rolleValue(roleChoice), studienavn: studienavn ?? '', side, seksjon, versjon: versjonValue() };
}

/**
 * Build the address for a Nettskjema form with locked, pre-filled fields:
 * `CB<codebook>=<value>&LCK<codebook>=true`. Values use encodeURIComponent
 * (never URLSearchParams, which writes spaces as +). Empty values are never
 * sent. The new-tab address never carries embed=1.
 */
export function buildFormUrl(address: string, locked: LockedFields, embed: boolean, formKey?: FormKey): string {
  const parts: string[] = [];
  if (embed) parts.push('embed=1');
  // Only the fields the form has (3.8, part C, F19): since Jishnu's ruling of 24 November the forms keep «studienavn»
  // alone (S1 also «rolle» and «intervju»; S9 also where the feedback is about). The app keeps the rest for itself.
  const keep = formKey ? instrument.forms.find((f) => f.key === formKey)?.locked : undefined;
  Object.entries(locked).forEach(([k, v]) => {
    if (keep && !(keep as string[]).includes(k)) return;
    if (v === undefined || v === null || String(v).trim() === '') return;
    parts.push(`CB${k}=${encodeURIComponent(String(v))}`);
    parts.push(`LCK${k}=true`);
  });
  const sep = address.includes('?') ? '&' : '?';
  return `${address}${sep}${parts.join('&')}`;
}

/* ---------- Preview forms ---------- */

const PREVIEW_KEY = 'atlas.preview';

/** True when the address carried `?forhandsvisning` in this browser session. */
export function previewFlag(): boolean {
  // The hosted mock (3.7) and «Se deg rundt» never send a form.
  if (__ATLAS_MOCK__ || browseFlag()) return true;
  return readSession<boolean>(PREVIEW_KEY) === true;
}

export function setPreviewFlag(on: boolean): void {
  if (on) writeSession(PREVIEW_KEY, true);
  else removeSession(PREVIEW_KEY);
}

/** Safari (and iOS browsers) start on the new-tab route: sending from a frame may need a third-party cookie. */
export function prefersNewTab(): boolean {
  const ua = navigator.userAgent;
  const isSafari = /Safari\//.test(ua) && !/(Chrome|Chromium|Edg|OPR|Firefox)\//.test(ua);
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  return isSafari || isIOS;
}
