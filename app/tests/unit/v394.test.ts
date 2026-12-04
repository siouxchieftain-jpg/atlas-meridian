import { describe, expect, it } from 'vitest';
import instrument from '../../src/content/instrument.json';
import strings from '../../src/content/strings.json';
import tour from '../../src/content/tour.json';
import vocab from '../../src/content/vocab.json';
import { buildFormUrl, detailValue, studyLocked } from '../../src/engine/forms';

// 3.9.4: the charter (REVIEWS/v3.9/32-v394-charter.md) and ruling B-20 (REVIEWS/v3.9/11-build-record.md).
describe('3.9.4', () => {
  const form = (key: string) => instrument.forms.find((x) => x.key === key)!;
  const items = (key: string) => form(key).pages.flatMap((p) => p.items);
  const done = { start: 0, end: 60000 };

  it('records, per case worked to its end with ATLAS, whether the detail under the overview was opened', () => {
    expect(detailValue({ kari: done, torbjorn: done }, { kari: true, torbjorn: true }, { kari: true })).toBe('Kari ja, Torbjørn nei');
    // The same cases as the minutes: a case skipped, or still open, is left out.
    expect(detailValue({ kari: done, erlend: { start: 5, end: 5 }, astrid: { start: 1 } }, { kari: true, erlend: true, astrid: true }, { erlend: true })).toBe('Kari nei');
    // A case that never showed ATLAS says nothing about the detail.
    expect(detailValue({ kari: done }, {}, { kari: true })).toBe('');
    expect(detailValue({}, {}, {})).toBe('');
    // Astrid's guide stays open from the start, as in 3.9.3, so there is no press to record.
    expect(detailValue({ kari: done, astrid: done }, { kari: true, astrid: true }, { astrid: true })).toBe('Kari nei');
  });

  it('marks a guide marker and a tour step that name the section by its place, not by one title', async () => {
    const guide = (await import('../../src/content/guide.json')).default as { gp: { tour?: string; part: { nb: string } }[]; dps: { tour?: string }[] };
    const ids = new Set((['gp', 'dps'] as const).flatMap((r) => tour[r].parts.flatMap((p) => p.steps.map((x) => x.id))));
    for (const m of [...guide.gp, ...guide.dps]) if (m.tour) expect(ids.has(m.tour), m.tour).toBe(true);
    expect(guide.gp[2].part.nb).toBe('Mot prioriteringsveilederen');
    expect((strings as Record<string, { nb: string }>).decisionPauseText.nb).not.toMatch(/til høyre/);
  });

  it('sends that record with the closing form only, and never when it is empty', () => {
    const locked = studyLocked('S2', 'fastlege', 'Nei', { kari: true }, 'Rolig elg 27', { kari: done }, { kari: true });
    expect(locked.detaljer).toBe('Kari ja');
    expect(buildFormUrl('https://nettskjema.no/a/1', locked, true, 'S2.fastlege')).toContain('CBdetaljer=Kari%20ja&LCKdetaljer=true');
    expect(buildFormUrl('https://nettskjema.no/a/1', studyLocked('S2', 'fastlege', 'Nei', {}, 'Rolig elg 27', {}), true, 'S2.fastlege')).not.toContain('detaljer');
    for (const step of ['S3', 'S4', 'S5', 'S7'] as const) {
      expect(studyLocked(step, 'fastlege', 'Nei', { kari: true }, 'Rolig elg 27', { kari: done }, { kari: true }).detaljer, step).toBeUndefined();
    }
    for (const key of ['S2.fastlege', 'S2.dps']) {
      expect(form(key).locked).toContain('detaljer');
      const it = items(key).find((x) => x.id === 'detaljer')!;
      expect(it.type).toBe('locked');
      // It asks the participant nothing: a locked field, like the minutes.
      expect(items(key).filter((x) => x.type !== 'locked').map((x) => x.id)).not.toContain('detaljer');
    }
  });

  it('gives each criterion its place in the priority guideline, and never a page for one severity level', () => {
    const base = 'https://www.helsedirektoratet.no/veiledere/prioriteringsveiledere/psykisk-helsevern-for-voksne/';
    const allowed = new Set([`${base}fagspesifikk-innledning-psykisk-helsevern-for-voksne`, `${base}tilstander-for-psykisk-helsevern-for-voksne`]);
    for (const [id, c] of Object.entries(vocab.criteria)) {
      expect(c.source.nb.length, id).toBeGreaterThan(20);
      expect(c.source.en.length, id).toBeGreaterThan(20);
      // The page is a chapter of the guideline; a link into one condition or one severity level would itself be a reading of the case.
      expect(allowed.has(c.sourceUrl.split('#')[0]), `${id}: ${c.sourceUrl}`).toBe(true);
    }
    // The states describe the text; none says whether what is written is enough.
    const s = strings as Record<string, { nb: string }>;
    for (const key of ['mentioned', 'partlyMentioned', 'notMentioned', 'notMentionedYet']) expect(s[key].nb).not.toMatch(/fullstendig|trenger|mangler|nok/i);
    expect(s.guideTitle.nb).toBe('Henvisningen mot prioriteringsveilederen');
    expect(s.guideTitleNote.nb).toBe('Notatet mot prioriteringsveilederen');
  });

  it('keeps the tour to one step for the scale and asks for the press that opens the detail', () => {
    for (const role of ['gp', 'dps'] as const) {
      const steps = tour[role].parts.flatMap((p) => p.steps);
      expect(steps.map((x) => x.id)).not.toContain(`${role}-band`);
      const guide = steps.find((x) => x.id === `${role}-guide`)! as { tryIt?: { nb: string } };
      expect(guide.tryIt?.nb).toBe('Prøv: trykk «Vis hva DPS ser etter».');
      for (const st of steps) expect(JSON.stringify(st), st.id).not.toMatch(/\bfaner\b|Resonnement|Informasjonsguiden/);
    }
  });

  it('says «Ikke henvis», not «Behold», on the decision', () => {
    const s = strings as Record<string, { nb: string }>;
    expect(s.decisionHold.nb).toBe('Ikke henvis');
    expect(JSON.stringify(strings)).not.toMatch(/«Behold»/);
  });
});
