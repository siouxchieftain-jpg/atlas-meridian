// 3.9.7 (ruling B-24): ATLAS sees the stop page after the decision questions, and nothing else.
import { describe, expect, it } from 'vitest';
import instrumentJson from '../../src/content/instrument.json';
import type { InstrumentForm } from '../../src/content/types';
import { decisionStopIndex, decisionStopReached } from '../../src/study/decisionStop';

const forms = (instrumentJson as unknown as { forms: InstrumentForm[] }).forms;
const CASE_FORMS = ['S3.fastlege', 'S3.dps', 'S4.fastlege', 'S4.dps', 'S5.fastlege', 'S5.dps', 'S7.fastlege', 'S7.dps'];
const def = (k: string) => forms.find((f) => f.key === k)!;

describe('the stop page after the decision questions', () => {
  it('every case form has one, with one short line, and the page-1 stop fits any visit', () => {
    for (const k of CASE_FORMS) {
      const i = decisionStopIndex(def(k));
      expect(i, k).toBeGreaterThan(0);
      const items = def(k).pages[i].items;
      expect(items, k).toHaveLength(1);
      expect(items[0].text.nb, k).toBe('Takk. Gå tilbake til ATLAS.');
      const first = def(k).pages.flatMap((p) => p.items).find((it) => /^STOPP-/.test(it.id))!;
      expect(first.text.nb, k).not.toMatch(/Første gang/);
    }
  });

  it('the practice form: reached exactly on that page', () => {
    const d = def('S3.dps');
    const i = decisionStopIndex(d);
    expect(decisionStopReached({ route: 'preview', pageIndex: i, pageChanges: 9 }, d)).toBe(true);
    expect(decisionStopReached({ route: 'preview', pageIndex: i - 1, pageChanges: 9 }, d)).toBe(false);
    expect(decisionStopReached({ route: 'preview', pageIndex: 1, pageChanges: 9 }, d)).toBe(false);
  });

  // Heights as Nettskjema might report them: page 1 tall, the page-1 stop short, the decision page tall, the decision
  // stop shortest.
  const P1 = 1400, STOP1 = 520, DEC = 1500, STOP3 = 330;
  const d = def('S3.fastlege');

  it('Nettskjema in the panel: the normal path moves on at the short stop page', () => {
    expect(decisionStopReached({ route: 'panel', heights: [P1, STOP1, DEC, STOP3], pageChanges: 3 }, d)).toBe(true);
  });

  it('does not move on at the decision page, or back at the page-1 stop', () => {
    expect(decisionStopReached({ route: 'panel', heights: [P1, STOP1, DEC], pageChanges: 2 }, d)).toBe(false);
    // From the decision page back to the page-1 stop: four moves, the height of the page-1 stop.
    expect(decisionStopReached({ route: 'panel', heights: [P1, STOP1, DEC, DEC, STOP1], pageChanges: 4 }, d)).toBe(false);
  });

  it('a form that started over on page 1 (Jishnu, 8 Dec) is not fooled', () => {
    // The first copy went to the stop page after page 1 and was then lost (a reload); the copy made again starts with
    // no heights and no moves. Its page 1 and its stop page must be passed again before the short page counts.
    expect(decisionStopReached({ route: 'panel', heights: [P1], pageChanges: 0 }, d)).toBe(false);
    expect(decisionStopReached({ route: 'panel', heights: [P1, STOP1], pageChanges: 1 }, d)).toBe(false);
    expect(decisionStopReached({ route: 'panel', heights: [P1, STOP1, DEC], pageChanges: 2 }, d)).toBe(false);
    expect(decisionStopReached({ route: 'panel', heights: [P1, STOP1, DEC, STOP3], pageChanges: 3 }, d)).toBe(true);
    // A short page before the count allows it is never the stop page (check 30).
    expect(decisionStopReached({ route: 'panel', heights: [P1, DEC, STOP3], pageChanges: 2 }, d)).toBe(false);
  });

  it("Erlend's GP form: its severity stop, short as it may be, is not the decision stop (check 30)", () => {
    const e = def('S4.fastlege');
    const stop = decisionStopIndex(e);
    expect(stop).toBe(8);
    // Pages 1 to 3, the page-1 stop, the two severity pages, the severity stop (shorter than 85 % of the page-1 stop),
    // the decision page, the decision stop.
    const h = [P1, P1, P1, 500, 900, 900, 420, DEC, STOP3];
    expect(decisionStopReached({ route: 'panel', heights: h.slice(0, 7), pageChanges: 6 }, e)).toBe(false);
    expect(decisionStopReached({ route: 'panel', heights: h.slice(0, 8), pageChanges: 7 }, e)).toBe(false);
    expect(decisionStopReached({ route: 'panel', heights: h, pageChanges: 8 }, e)).toBe(true);
  });

  it('no height yet, or too little seen: no move', () => {
    expect(decisionStopReached({ route: 'panel', heights: [P1, STOP1, DEC], pageChanges: 3 }, d)).toBe(false);
    expect(decisionStopReached({ route: 'panel', heights: [STOP3], pageChanges: 0 }, d)).toBe(false);
  });

  it('a new tab is never seen', () => {
    expect(decisionStopReached({ route: 'tab', heights: [P1, STOP1, DEC, STOP3], pageChanges: 3 }, d)).toBe(false);
  });
});
