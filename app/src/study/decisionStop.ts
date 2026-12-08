/**
 * 3.9.7 (ruling B-24): where is a case form, against the stop page after the questions on the decision with ATLAS
 * (D2, B2)? ATLAS cannot see answers, but Nettskjema will not leave a page with a required item unanswered, so
 * reaching that stop page means they are answered.
 *
 * - The practice form (preview) reports the page it shows: the answer is exact, and ATLAS moves on by itself.
 * - Nettskjema reports only a page change («scrollToStart», no direction) and a height. Its heights do not tell its
 *   stop pages apart: measured on 8 Dec in the pilot form, the stop after page 1 was 311 px on one visit and 441 px on
 *   the next, and the stop after the decision questions 389 px (`REVIEWS/v3.9/11-build-record.md`). So in Nettskjema
 *   ATLAS never moves on by itself. The page count can only say whether the form has moved far enough to be there
 *   (back moves only add to it): it decides when «Jeg har svart» is marked, never whether ATLAS goes on.
 * - A form in a new tab cannot be seen at all.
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
}

/** The practice form is on the stop page after the decision questions: ATLAS may move on by itself. */
export function decisionStopReached(sig: StopSignal, def: InstrumentForm | undefined): boolean {
  const stop = decisionStopIndex(def);
  return stop >= 0 && sig.route === 'preview' && sig.pageIndex === stop;
}

/** Nettskjema in the panel has moved at least as many pages as lie before that stop page: it can be there. */
export function decisionStopPossible(sig: StopSignal, def: InstrumentForm | undefined): boolean {
  const stop = decisionStopIndex(def);
  return stop >= 0 && sig.route === 'panel' && sig.pageChanges >= stop;
}
