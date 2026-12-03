import { describe, expect, it } from 'vitest';
import instrument from '../../src/content/instrument.json';
import { buildFormUrl, minutesValue, studyLocked } from '../../src/engine/forms';

// 3.9.2: rulings B-14 to B-16 (REVIEWS/v3.9/11-build-record.md).
describe('3.9.2', () => {
  it('measures minutes per core case, then the sum, only for cases with both times', () => {
    const m = 60000;
    expect(minutesValue({ kari: { start: 0, end: 7 * m }, erlend: { start: 0, end: 9.4 * m }, astrid: { start: 5 } })).toBe('Kari 7, Erlend 9, i alt 16');
    expect(minutesValue({ torbjorn: { start: 0, end: 10000 } })).toBe('Torbjørn 1, i alt 1');
    expect(minutesValue({})).toBe('');
    // A skipped case (one «done», no work) is left out.
    expect(minutesValue({ kari: { start: 5000, end: 5000 }, astrid: { start: 0, end: 3 * m } })).toBe('Astrid 3, i alt 3');
  });

  it('sends the minutes in the closing form only', () => {
    const time = { kari: { start: 0, end: 120000 } };
    expect(studyLocked('S2', 'fastlege', undefined, {}, 'Rolig elg 27', time).minutter).toBe('Kari 2, i alt 2');
    expect(studyLocked('S3', 'fastlege', undefined, {}, 'Rolig elg 27', time).minutter).toBeUndefined();
    const url = buildFormUrl('https://nettskjema.no/a/1', studyLocked('S2', 'fastlege', undefined, {}, 'Rolig elg 27', time), true, 'S2.fastlege');
    expect(url).toContain(`CBminutter=${encodeURIComponent('Kari 2, i alt 2')}&LCKminutter=true`);
  });

  it('puts the rival item and the minutes field in both closing forms', () => {
    for (const key of ['S2.fastlege', 'S2.dps']) {
      const f = instrument.forms.find((x) => x.key === key)!;
      const items = f.pages.flatMap((p) => p.items);
      expect(items.find((x) => x.id === 'C-RIV-01')?.required).toBe(false);
      expect(items.find((x) => x.id === 'minutter')?.type).toBe('locked');
      expect(f.locked).toContain('minutter');
    }
  });

  it('gives every certainty item the line for «Ikke bestemt» (F44)', () => {
    const b = instrument.forms.flatMap((f) => f.pages.flatMap((p) => p.items)).filter((x) => x.type === 'confidence7' && /-B[12]$/.test(x.id));
    expect(b.length).toBeGreaterThan(10);
    for (const it of b) expect((it as { hint?: { nb: string } }).hint?.nb).toContain('Ikke bestemt');
  });
});
