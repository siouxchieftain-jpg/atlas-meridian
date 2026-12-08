import { describe, expect, it } from 'vitest';
import instrumentJson from '../../src/content/instrument.json';
import vocab from '../../src/content/vocab.json';
import { cases } from '../../src/content';
import type { CaseId, InstrumentItem } from '../../src/content/types';
import { detailValue, minutesValue } from '../../src/engine/forms';
import { deriveThread, type ThreadInput } from '../../src/engine/thread';
import { emptyDps, emptyGp, type DpsWork } from '../../src/state/types';
import { CORE_DPS, CORE_GP } from '../../src/study/parts';

// The instrument as the app types it (the JSON import alone does not know `anchors.mid` or the options of every item).
const instrument = instrumentJson as unknown as { forms: { key: string; pages: { items: InstrumentItem[] }[] }[] };

// 3.9.6: ruling B-22 (REVIEWS/v3.9/11-build-record.md), from the checked question plan (project doc 21).
describe('3.9.6', () => {
  const form = (key: string) => instrument.forms.find((x) => x.key === key)!;
  const item = (key: string, id: string) => form(key).pages.flatMap((p) => p.items).find((x) => x.id === id)!;
  const done = { start: 0, end: 4 * 60000 };

  it('F4: sends neither minutes nor «detaljer» for a case that was not worked (pilot 4 read «Torbjørn nei» for a worked case)', () => {
    const skipped = { start: 5, end: 5 };
    expect(minutesValue({ kari: done, torbjorn: skipped })).toBe('Kari 4, i alt 4');
    expect(detailValue({ kari: done, torbjorn: skipped }, { kari: true, torbjorn: true }, {})).toBe('Kari nei');
    expect(detailValue({ kari: done }, { kari: true, torbjorn: true }, {})).toBe('Kari nei');
  });

  it('F4 (check 28): a case opened and never ended sends neither minutes nor «detaljer»', () => {
    const open = { start: 0 };
    expect(minutesValue({ kari: done, torbjorn: open })).toBe('Kari 4, i alt 4');
    expect(detailValue({ kari: done, torbjorn: open }, { kari: true, torbjorn: true }, { torbjorn: true })).toBe('Kari nei');
  });

  it('F1 (check 28): in every case form the decision with ATLAS sits alone between two stop pages, so two moves from the stop page before it reach the one after it', () => {
    for (const [v, keys] of [['V1', ['S3.fastlege', 'S3.dps']], ['V3', ['S4.fastlege', 'S4.dps']], ['V4', ['S5.fastlege', 'S5.dps']], ['V2', ['S7.fastlege', 'S7.dps']]] as const)
      for (const key of keys) {
        const pages = form(key).pages;
        const at = pages.findIndex((p) => p.items.some((x) => x.id === `D-${v}-D2`));
        const stopOnly = (i: number) => pages[i]?.items.every((x) => x.type === 'stop') === true;
        expect(stopOnly(at - 1), `${key}: the page before D2`).toBe(true);
        expect(stopOnly(at + 1), `${key}: the page after D2`).toBe(true);
        expect(pages[at].items.map((x) => x.id).filter((id) => !id.startsWith('NOTE')), key).toEqual([`E11-${v}`, `D-${v}-D2`, `D-${v}-B2`]);
        // The stop page after D2 is the form's last stop page, so no later move can be taken for it.
        expect(pages.slice(at + 2).some((p) => p.items.some((x) => x.type === 'stop')), key).toBe(false);
      }
  });

  it('F2: both roles take the cases in one order, Torbjørn last', () => {
    expect(CORE_GP).toEqual(['kari', 'erlend', 'astrid', 'torbjorn']);
    expect(CORE_DPS).toEqual(CORE_GP);
  });

  it('F3: ATLAS offers DPS the four outcomes of the form, yes to no, in the form\'s words', () => {
    expect(vocab.outcomeOrder).toEqual(['rett', 'info', 'samtale', 'retur']);
    const choices = vocab.outcomeOrder.map((o) => (vocab.outcomes as Record<string, { choice: { nb: string } }>)[o].choice.nb);
    const form4 = item('S3.dps', 'D-V1-D1').options!.map((o) => o.nb).slice(0, 4);
    // Each ATLAS choice opens with the form's words; «Ikke rett» goes on to say what follows (back to the GP with reasons).
    choices.forEach((c, i) => expect(c.startsWith(form4[i]), `${c} | ${form4[i]}`).toBe(true));
  });

  it('F3: a call to an assessment consultation ends the DPS thread, as a right does', () => {
    const input = (caseId: CaseId, dps: Partial<DpsWork>): ThreadInput => ({
      caseId,
      content: cases[caseId],
      viewer: 'dps',
      mode: 'study',
      gpPlayed: false,
      dpsPlayed: false,
      held: false,
      gp: emptyGp(),
      dps: { ...emptyDps(), ...dps },
    });
    for (const caseId of ['kari', 'erlend', 'torbjorn'] as const) {
      const t = deriveThread(input(caseId, { sent: true, outcome: 'samtale' }));
      expect(t.ended).toBe(true);
      expect(t.messages.at(-1)?.outcome).toBe('samtale');
    }
  });

  it('labels the certainty scale at 1, the middle and 7 (C14)', () => {
    for (const f of instrument.forms)
      for (const it of f.pages.flatMap((p) => p.items))
        if (it.type === 'confidence7') expect(it.anchors?.mid?.nb, `${f.key} ${it.id}`).toBe('Verken sikker eller usikker');
  });

  it('asks «Hvis ja: hva?» as required in Erlend only, on both sides (decision 2, option C)', () => {
    for (const [v, keys] of [['V1', ['S3.fastlege', 'S3.dps']], ['V3', ['S4.fastlege', 'S4.dps']], ['V4', ['S5.fastlege', 'S5.dps']], ['V2', ['S7.fastlege', 'S7.dps']]] as const)
      for (const key of keys) expect(item(key, `HVA-${v}`).required, `${key}`).toBe(v === 'V3');
  });

  it('keeps E11 on the same required page as the decision with ATLAS, so no route can skip it', () => {
    for (const [v, keys] of [['V1', ['S3.fastlege', 'S3.dps']], ['V3', ['S4.fastlege', 'S4.dps']], ['V4', ['S5.fastlege', 'S5.dps']], ['V2', ['S7.fastlege', 'S7.dps']]] as const)
      for (const key of keys) {
        const page = form(key).pages.find((p) => p.items.some((x) => x.id === `D-${v}-D2`))!;
        const e11 = page.items.find((x) => x.id === `E11-${v}`);
        expect(e11?.required, key).toBe(true);
      }
  });

  it('cuts C1-02 and adds C1-07 and C4-05 in the closing forms (decisions 6 and 7; C23)', () => {
    const ids = (key: string) => form(key).pages.flatMap((p) => p.items).map((x) => x.id);
    expect(ids('S2.dps')).not.toContain('C1-02');
    expect(ids('S2.dps').indexOf('C1-07')).toBe(ids('S2.dps').indexOf('C1-03') + 1);
    expect(ids('S2.fastlege').indexOf('C1-07')).toBe(ids('S2.fastlege').indexOf('C1-03') + 1);
    expect(ids('S2.dps').indexOf('C4-05')).toBe(ids('S2.dps').indexOf('C4-03') - 1);
  });
});
