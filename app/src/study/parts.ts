import type { CoreCaseId, Role } from '../content/types';
import type { StringKey } from '../i18n/strings';
import { roleOf, stepIndex } from '../state/study';
import type { StepId, StudyState } from '../state/types';

/** The GP's four cases, in the study's fixed order (decision 8; Torbjørn core since 3.9, B-1). */
export const CORE_GP: CoreCaseId[] = ['kari', 'erlend', 'astrid', 'torbjorn'];
/** DPS works four since 3.9.5: Torbjørn is the clear case on both sides (DP1 and DP3 read on the DPS side too). */
export const CORE_DPS: CoreCaseId[] = ['kari', 'erlend', 'astrid', 'torbjorn'];

/** The role's core cases, in order. With no role yet, the GP's list (the longer one). */
export function coreCases(role: Role | undefined): CoreCaseId[] {
  return role === 'dps' ? CORE_DPS : CORE_GP;
}

/**
 * The core cases of the participant this state belongs to. A DPS participant who went past Torbjørn's step under 3.9.4
 * (three cases, then «Avslutning») keeps the three: Torbjørn is never put in front of them after the fact (check 24).
 */
export function coreOf(state: StudyState): CoreCaseId[] {
  const role = roleOf(state.roleChoice);
  if (role === 'dps' && legacyDps(state)) return CORE_DPS.filter((c) => c !== 'torbjorn');
  return coreCases(role);
}

/** 3.9.4 and earlier: DPS went from Astrid straight to «helhet»; such a state has Astrid done, no Torbjørn, and a step past his. */
function legacyDps(state: StudyState): boolean {
  return !state.phase?.torbjorn && state.phase?.astrid === 'done' && stepIndex(state.furthest) > stepIndex('torbjorn');
}

/** The last core case of the role: where part 2 ends and what comes before «helhet». */
export function lastCore(role: Role | undefined): CoreCaseId {
  const list = coreCases(role);
  return list[list.length - 1];
}

/**
 * v3.1 shows the study as three parts, not nine steps: «Bli kjent» (welcome, Om deg, the tour), the three cases, and
 * «Avslutning» (S2, S6, the extras and Takk).
 */
export type StudyPart = 1 | 2 | 3;

export function partOf(furthest: StepId): StudyPart {
  const i = stepIndex(furthest);
  if (i <= stepIndex('omvisning')) return 1;
  // «torbjorn» is the last case for both roles (3.9.5), so it closes part 2.
  if (i <= stepIndex('torbjorn')) return 2;
  return 3;
}

/** The first of the role's cases that is not done; none once all are. */
export function currentCase(state: StudyState): CoreCaseId | undefined {
  return coreOf(state).find((c) => state.phase[c] !== 'done');
}

export function casesDone(state: StudyState): number {
  return coreOf(state).filter((c) => state.phase[c] === 'done').length;
}

/** Every one of the role's cases is done. */
export function allCasesDone(state: StudyState): boolean {
  return casesDone(state) === coreOf(state).length;
}

/** A case between «Start saken» and its summary. */
export function caseInProgress(state: StudyState, c: CoreCaseId): boolean {
  const p = state.phase[c] ?? 'briefing';
  return p !== 'briefing' && p !== 'done';
}

/** «Tre pasienter» for the GP, «Tre henvisninger» for DPS. */
export function partTwoLabel(role: Role): StringKey {
  return role === 'gp' ? 'partCasesGp' : 'partCasesDps';
}

/** The path segment the `side` values use for the role. */
export function roleSeg(role: Role): 'fastlege' | 'dps' {
  return role === 'gp' ? 'fastlege' : 'dps';
}

/**
 * The `side` a study page sends with S9: the screen, and on a case screen the case
 * (`fastlege/kari/konsultasjon`, `dps/hjem`). A case's summary page asks about the case as a whole, so it is
 * `<role>/<case>/saken`, with the case's parts. Before S1 is sent there is no feedback.
 */
export function studySide(role: Role, path: string[]): string | null {
  const [, section, a, b] = path;
  const seg = roleSeg(role);
  switch (section) {
    case undefined:
    case 'velkommen':
      return null;
    case 'sak': {
      if (!a) return null;
      if (!b || b === 'orientering') return `${seg}/${a}/orientering`;
      if (b === 'oppsummering') return `${seg}/${a}/saken`;
      return `${seg}/${a}/${b}`;
    }
    case 'ekstra':
      return a === 'to-fastleger' ? `${seg}/to-fastleger` : `${seg}/ekstra`;
    case 'steg':
      return `${seg}/studien`;
    default:
      return `${seg}/${section}`;
  }
}
