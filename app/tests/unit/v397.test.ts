// 3.9.7 to 3.9.8 (ruling B-24): where a case form stands against the stop page after the decision questions.
import { describe, expect, it } from 'vitest';
import instrumentJson from '../../src/content/instrument.json';
import type { InstrumentForm } from '../../src/content/types';
import { decisionStopIndex, decisionStopPossible } from '../../src/study/decisionStop';

const forms = (instrumentJson as unknown as { forms: InstrumentForm[] }).forms;
const CASE_FORMS = ['S3.fastlege', 'S3.dps', 'S4.fastlege', 'S4.dps', 'S5.fastlege', 'S5.dps', 'S7.fastlege', 'S7.dps'];
const def = (k: string) => forms.find((f) => f.key === k)!;

describe('the stop page after the decision questions', () => {
  it('every case form has one, which names the press, and the page-1 stop fits any visit', () => {
    for (const k of CASE_FORMS) {
      const i = decisionStopIndex(def(k));
      expect(i, k).toBeGreaterThan(0);
      const items = def(k).pages[i].items;
      expect(items, k).toHaveLength(1);
      expect(items[0].text.nb, k).toBe('Takk. Gå tilbake til ATLAS og trykk «Jeg har svart».');
      const first = def(k).pages.flatMap((p) => p.items).find((it) => /^STOPP-/.test(it.id))!;
      expect(first.text.nb, k).not.toMatch(/Første gang/);
    }
    // Erlend's GP form keeps its own first stop: the form comes back before «Systemets vurdering» (B-3).
    const erlend = def('S4.fastlege').pages.flatMap((p) => p.items).find((it) => it.id === 'STOPP-V3')!;
    expect(erlend.text.nb).toMatch(/før du ser «Systemets vurdering»/);
  });

  it('the practice form: «Jeg har svart» is marked exactly on that page, and nowhere else', () => {
    const d = def('S3.dps');
    const i = decisionStopIndex(d);
    expect(decisionStopPossible({ route: 'preview', pageIndex: i, pageChanges: 9 }, d)).toBe(true);
    expect(decisionStopPossible({ route: 'preview', pageIndex: i - 1, pageChanges: 9 }, d)).toBe(false);
    expect(decisionStopPossible({ route: 'preview', pageIndex: 1, pageChanges: 9 }, d)).toBe(false);
  });

  it('Nettskjema: marked only once the page count allows the form to be at «Takk»', () => {
    const d = def('S3.fastlege');
    const stop = decisionStopIndex(d);
    expect(decisionStopPossible({ route: 'panel', pageChanges: stop - 1 }, d)).toBe(false);
    expect(decisionStopPossible({ route: 'panel', pageChanges: stop }, d)).toBe(true);
    // Erlend's GP form: its severity stop comes before; the mark waits for all the pages before the decision stop.
    const e = def('S4.fastlege');
    expect(decisionStopIndex(e)).toBe(8);
    expect(decisionStopPossible({ route: 'panel', pageChanges: 6 }, e)).toBe(false);
    expect(decisionStopPossible({ route: 'panel', pageChanges: 8 }, e)).toBe(true);
    // A copy made again (a reload) starts at page 1 with no moves: the mark waits again.
    expect(decisionStopPossible({ route: 'panel', pageChanges: 0 }, d)).toBe(false);
    // 3.10.9 (live test 17 Dec): moves made before the questions were asked (back and on through page 1) do not count
    // on their own; from the hold the form needs two moves (the questions, then «Takk»).
    expect(decisionStopPossible({ route: 'panel', pageChanges: stop + 2, midAt: stop + 1 }, d)).toBe(false);
    expect(decisionStopPossible({ route: 'panel', pageChanges: stop + 3, midAt: stop + 1 }, d)).toBe(true);
    expect(decisionStopPossible({ route: 'panel', pageChanges: stop - 1, midAt: stop - 3 }, d)).toBe(false);
    // A tab is never watched (its press is marked from the start by the card, not here).
    expect(decisionStopPossible({ route: 'tab', pageChanges: 99 }, d)).toBe(false);
  });
});
