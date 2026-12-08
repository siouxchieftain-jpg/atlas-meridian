/**
 * 3.9.7 (ruling B-24): has a case form reached the stop page after the questions on the decision with ATLAS (D2, B2)?
 *
 * ATLAS cannot see answers. Nettskjema will not leave a page with a required item unanswered, so reaching the stop
 * page after the decision questions means they are answered. What ATLAS can see differs by route:
 *
 * - The practice form (preview) reports the page it shows: the answer is exact.
 * - Nettskjema in the panel reports only a page change («scrollToStart», no direction) and the page's height. Every
 *   copy of a form starts on page 1, and the way to the decision questions always passes the stop page after page 1.
 *   The stop page after the decision questions carries one short line, so it is clearly shorter than every page seen
 *   before it in the same copy, the stop page after page 1 included. A move back to that earlier stop page is
 *   recognised by its height and does not count.
 * - A form in a new tab cannot be seen at all: never reached; the participant says it.
 */
import type { InstrumentForm } from '../content/types';

/** The share of the shortest earlier page below which a page counts as the short stop page. */
export const SHORT_SHARE = 0.85;

/** The 0-based index of the page holding the stop after the decision questions (its id starts «STOPP3»). */
export function decisionStopIndex(def: InstrumentForm | undefined): number {
  if (!def) return -1;
  return def.pages.findIndex((p) => p.items.some((it) => it.type === 'stop' && /^STOPP3-/.test(it.id)));
}

export interface StopSignal {
  route: string;
  /** Preview: the page shown, 0-based. */
  pageIndex?: number;
  /** Panel: the height Nettskjema last reported for each count of page changes (index 0 is the first page). */
  heights?: (number | undefined)[];
  pageChanges: number;
}

export function decisionStopReached(sig: StopSignal, def: InstrumentForm | undefined): boolean {
  const stop = decisionStopIndex(def);
  if (stop < 0) return false;
  if (sig.route === 'preview') return sig.pageIndex === stop;
  if (sig.route !== 'panel') return false;
  // The count and the height must agree (B-24): the stop page cannot come before as many moves as there are pages
  // before it. Back moves and a copy made again only add moves, so this never holds ATLAS back on the way forward;
  // it stops a short earlier stop page (Erlend's GP severity stop) from counting (check 30).
  if (sig.pageChanges < stop) return false;
  const h = sig.heights ?? [];
  const now = h[sig.pageChanges];
  if (!now) return false;
  const before = h.slice(0, sig.pageChanges).filter((x): x is number => typeof x === 'number' && x > 0);
  // At least page 1 and the stop page after it must have been seen in this copy.
  if (before.length < 2) return false;
  return now < SHORT_SHARE * Math.min(...before);
}
