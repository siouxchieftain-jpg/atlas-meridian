/**
 * 3.9.7 to 3.9.8 (ruling B-24): where is a case form, against the stop page after the questions on the decision with
 * ATLAS (D2, B2)? Nettskjema will not leave a page with a required item unanswered, so reaching that stop page means
 * they are answered. The participant always presses «Jeg har svart» there (one flow, as the «Takk» page says); this
 * decides only when that press is marked as the next one.
 *
 * - The practice form (preview) reports the page it shows: exact.
 * - Nettskjema reports only a page change («scrollToStart», no direction) and a height; its heights do not tell its
 *   stop pages apart (measured 8 Dec, `REVIEWS/v3.9/11-build-record.md`). The page count says whether the form has
 *   moved far enough to be there (back moves only add to it).
 * - A form in a new tab cannot be seen: the press is marked from the start.
 */
import type { InstrumentForm } from '../content/types';

/** The 0-based index of the page holding the stop after the decision questions (its id starts «STOPP3»). */
export function decisionStopIndex(def: InstrumentForm | undefined): number {
  if (!def) return -1;
  return def.pages.findIndex((p) => p.items.some((it) => it.type === 'stop' && /^STOPP3-/.test(it.id)));
}

export interface StopSignal {
  route: string;
  /** Preview: the page shown, 0-based. */
  pageIndex?: number;
  pageChanges: number;
  /** 3.10.9: the count when the decision questions were asked; from there the form needs two moves (questions, stop). */
  midAt?: number;
}

/** The form is, or (in Nettskjema) can be, on the stop page after the decision questions. */
export function decisionStopPossible(sig: StopSignal, def: InstrumentForm | undefined): boolean {
  const stop = decisionStopIndex(def);
  if (stop < 0) return false;
  if (sig.route === 'preview') return sig.pageIndex === stop;
  // 3.10.9 (live test 17 Dec): moves made earlier (back and on through page 1) must not mark «Jeg har svart» early, so
  // the count also runs from when the questions were asked.
  return sig.route === 'panel' && sig.pageChanges >= stop && (sig.midAt === undefined || sig.pageChanges - sig.midAt >= 2);
}
