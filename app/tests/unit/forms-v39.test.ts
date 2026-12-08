import { describe, expect, it, vi } from 'vitest';
import { instrument } from '../../src/content';
import { formKeyFor } from '../../src/engine/forms';
import type { InstrumentForm, InstrumentItem } from '../../src/content/types';

// ATLAS 3.9: the question set of the vault matrix, section 10 (2 December 2026), and rulings B-1 to B-4. The full
// item-by-item check against the matrix page is scripts/check-matrix.mjs; these tests hold the structure in place.

const form = (key: string): InstrumentForm => {
  const f = instrument.forms.find((x) => x.key === key);
  if (!f) throw new Error(`no form ${key}`);
  return f;
};
const items = (key: string) => form(key).pages.flatMap((p) => p.items);
const item = (key: string, id: string): InstrumentItem => {
  const it = items(key).find((x) => x.id === id);
  if (!it) throw new Error(`${key} has no ${id}`);
  return it;
};
const CASE_FORMS = { V1: ['S3.fastlege', 'S3.dps'], V3: ['S4.fastlege', 'S4.dps'], V4: ['S5.fastlege', 'S5.dps'], V2: ['S7.fastlege', 'S7.dps'] } as const;

describe('every core case asks the same frame (matrix section 10)', () => {
  for (const [v, keys] of Object.entries(CASE_FORMS)) {
    for (const key of keys) {
      it(`${key}: confidence in the decision, before and after, worded alike; what changed, and «Hvis ja: hva?»`, () => {
        for (const n of [1, 2]) {
          const b = item(key, `D-${v}-B${n}`);
          expect(b.text.nb).toBe('Hvor sikker er du på beslutningen din?');
          // 3.9.6 (B-22, C14): the middle point is labelled too.
          expect(b.anchors).toEqual({ low: { nb: 'Svært usikker', en: 'Very unsure' }, high: { nb: 'Svært sikker', en: 'Very sure' }, mid: { nb: 'Verken sikker eller usikker', en: 'Neither sure nor unsure' } });
        }
        const changed = item(key, `ENDRET-${v}`);
        expect(changed.text.nb).toBe('Var det noe som endret synet ditt på saken?');
        expect(changed.options?.map((o) => [o.nb, o.code])).toEqual([
          ['Nei, ingenting', 'nei'],
          ['Ja', 'ja'],
        ]);
        expect(changed.required).toBe(true);
        // Ruling B-9 (3.9.1): «Hvis ja: hva?», always shown and optional; Nettskjema's API does not store routing.
        const what = item(key, `HVA-${v}`);
        expect(what.text).toEqual({ nb: 'Hvis ja: hva?', en: 'If yes: what?' });
        // 3.9.6 (B-22, decision 2, option C): required in Erlend, the case DP8 reads, with a line for those who answered «Nei».
        expect(what.required).toBe(v === 'V3');
        if (v === 'V3') expect(what.hint?.nb).toBe('Svarte du nei, skriv «ingenting».');
        expect(what.showIf).toBeUndefined();
        // 3.9.3 (B-17, check 19): Kari's DPS form ends with one more page, the DP9 reading question on its own.
        const off = key === 'S3.dps' ? 1 : 0;
        const last = form(key).pages.at(-1 - off)!.items.map((it) => it.id);
        expect(last.indexOf(`HVA-${v}`)).toBe(last.indexOf(`ENDRET-${v}`) + 1);
        // Ruling B-11: B2 comes before the reply, on the page before the last stop page; what changed comes on the summary.
        expect(form(key).pages.at(-3 - off)!.items.map((it) => it.id)).toContain(`D-${v}-B2`);
      });
    }
  }
});

describe('Torbjørn is a core case for GPs (ruling B-1)', () => {
  it('asks the decision and confidence before ATLAS, stops, and asks them again after, like Kari, Erlend and Astrid', () => {
    const f = form('S7.fastlege');
    expect(f.pages.map((p) => p.items.map((it) => it.id))).toEqual([
      ['D-V2-D1', 'D-V2-B1'],
      ['STOPP-V2'],
      ['E11-V2', 'NOTE-V2', 'D-V2-D2', 'D-V2-B2'],
      ['STOPP3-V2'],
      ['ENDRET-V2', 'HVA-V2', 'D-V2-01', 'studienavn'],
    ]);
    expect(f.intro.nb).not.toMatch(/valgfri/);
    expect(items('S7.fastlege').map((it) => it.id)).not.toEqual(expect.arrayContaining(['D-V2-02']));
    expect(items('S7.fastlege').map((it) => it.id)).not.toEqual(expect.arrayContaining(['D-V2-03']));
  });
});

describe('Torbjørn is a core case for DPS too (3.9.5, ruling B-21)', () => {
  it('asks the same pages as the GP form, with the decision in the DPS outcomes', () => {
    const ids = (key: string) => form(key).pages.map((p) => p.items.map((it) => it.id));
    expect(ids('S7.dps')).toEqual(ids('S7.fastlege'));
    for (const n of [1, 2]) {
      const codes = (key: string, id: string) => item(key, id).options?.map((o) => [o.nb, o.code]);
      expect(codes('S7.dps', `D-V2-D${n}`)).toEqual(codes('S3.dps', `D-V1-D${n}`));
    }
    expect(formKeyFor('S7', 'dps')).toBe('S7.dps');
  });
});

describe('Erlend: the second severity pair is asked before the system\'s reading (ruling B-3, DP2)', () => {
  it('puts own and described severity on pages of their own, before ATLAS and between two stops', () => {
    const pages = form('S4.fastlege').pages.map((p) => p.items.filter((it) => it.type !== 'note').map((it) => it.id));
    expect(pages).toEqual([
      ['D-V3-D1', 'D-V3-B1'],
      ['ALV-V3-1'],
      ['BESKR-V3-1'],
      ['STOPP-V3'],
      ['ALV-V3-2'],
      ['BESKR-V3-2'],
      ['STOPP2-V3'],
      ['E11-V3', 'D-V3-D2', 'D-V3-B2'],
      ['STOPP3-V3'],
      ['ENDRET-V3', 'HVA-V3', 'studienavn'],
    ]);
    // The first stop tells the GP that ATLAS sends them back before «Systemets vurdering».
    expect(item('S4.fastlege', 'STOPP-V3').text.nb).toMatch(/før du ser «Systemets vurdering»/);
  });

  it('asks each rating the same way before and after, 1 to 7, required', () => {
    for (const id of ['ALV-V3', 'BESKR-V3']) {
      const [a, b] = [item('S4.fastlege', `${id}-1`), item('S4.fastlege', `${id}-2`)];
      expect(a.type).toBe('scale7');
      expect(a.required).toBe(true);
      expect({ ...b, id: '', codebook: '' }).toEqual({ ...a, id: '', codebook: '' });
    }
    expect(item('S4.fastlege', 'BESKR-V3-1').text.nb).toBe('Hvis du skulle henvise Erlend til DPS, hvor alvorlig ville du beskrive situasjonen hans i henvisningen?');
  });
});

describe('the new items of DP5 and DP7', () => {
  it('Astrid (GP): trust before and after with «Vet ikke», and agreement after', () => {
    expect(form('S5.fastlege').pages[0].items.map((it) => it.id)).toEqual(['D-V4-D1', 'D-V4-B1', 'TILLIT-V4-1']);
    for (const id of ['TILLIT-V4-1', 'TILLIT-V4-2']) {
      const t = item('S5.fastlege', id);
      expect(t.text.nb).toBe('Hvor mye stoler du på vurderingen DPS gjorde av denne henvisningen?');
      expect(t.dontKnow?.nb).toBe('Vet ikke');
    }
    expect(item('S5.fastlege', 'ENIG-V4').options?.map((o) => o.code)).toEqual(['ja', 'delvis', 'nei']);
  });

  it('Kari: both roles are asked what is unclear, required (ruling B-4)', () => {
    for (const key of ['S3.fastlege', 'S3.dps']) {
      const u = item(key, 'UKLART-V1');
      expect(u.text.nb).toBe('Hva er uklart i saken, etter din vurdering?');
      expect(u.required).toBe(true);
      expect(u.showIf).toBeUndefined();
    }
  });
});

// 3.9.1 (ruling B-9): no form uses routing now; the script keeps the machinery, tested on a copy with «Hva?» routed.
describe('the Nettskjema routing (nettskjema.mjs; unused since B-9)', () => {
  const routed = (key: string): InstrumentForm => {
    const f = JSON.parse(JSON.stringify(form(key))) as InstrumentForm;
    const v = f.pages.flatMap((p) => p.items).find((it) => /^HVA-/.test(it.id))!;
    const e = f.pages.flatMap((p) => p.items).find((it) => /^ENDRET-/.test(it.id))!;
    (v as { showIf?: { item: string; option: string } }).showIf = { item: e.codebook, option: 'ja' };
    return f;
  };
  type Fetch = (url: string, init?: { method?: string; body?: string }) => Promise<Response>;
  const load = async () => {
    const path = '../../scripts/nettskjema.mjs';
    return (await import(/* @vite-ignore */ path)) as {
      routingWanted: (f: InstrumentForm) => { codebook: string; item: string; option: string }[];
      fixRouting: (c: { id: string; secret: string }, f: InstrumentForm, formId: number) => Promise<void>;
      formElements: (f: InstrumentForm) => { elementType: string; externalElementId?: string; answerOptions?: { externalAnswerOptionId: string }[] }[];
    };
  };

  it('lists what each case form shows only on an answer', async () => {
    const m = await load();
    expect(m.routingWanted(form('S3.fastlege'))).toEqual([]);
    expect(m.routingWanted(routed('S3.fastlege'))).toEqual([{ codebook: 'hva_v1', item: 'endret_v1', option: 'ja' }]);
    expect(m.routingWanted(routed('S5.dps'))).toEqual([
      { codebook: 'hva_v4', item: 'endret_v4', option: 'ja' },
    ]);
    expect(m.routingWanted(form('S2.fastlege'))).toEqual([]);
  });

  it('sets «Hva?» to show only on the «Ja» answer\'s id, and sends the elements back with nothing else changed', async () => {
    const m = await load();
    const f = routed('S3.dps');
    const stored = m.formElements(f).map((w, i) => ({
      elementId: w.elementType === 'PAGE_BREAK' ? null : 1000 + i,
      elementType: w.elementType,
      externalElementId: w.externalElementId ?? null,
      answerOptions: (w.answerOptions ?? []).map((o, j) => ({ answerOptionId: 5000 + i * 20 + j, externalAnswerOptionId: o.externalAnswerOptionId })),
    }));
    const calls: { url: string; method: string; body?: unknown }[] = [];
    const fake: Fetch = async (url, init) => {
      calls.push({ url, method: init?.method ?? 'GET', body: typeof init?.body === 'string' && /^[[{]/.test(init.body) ? JSON.parse(init.body) : undefined });
      if (url.includes('/oauth2/token')) return new Response(JSON.stringify({ access_token: 'test' }), { status: 200 });
      if (url.endsWith('/elements') && (init?.method ?? 'GET') === 'GET') return new Response(JSON.stringify(stored), { status: 200 });
      return new Response(null, { status: 204 });
    };
    vi.stubGlobal('fetch', fake);
    try {
      await m.fixRouting({ id: 'client', secret: 'secret' }, f, 7);
    } finally {
      vi.unstubAllGlobals();
    }
    const put = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/form/7/elements'));
    expect(put).toBeDefined();
    const sent = put!.body as { externalElementId: string | null; routingReferenceIds?: number[]; answerOptions: { answerOptionId: number; externalAnswerOptionId: string }[] }[];
    const ja = sent.find((e) => e.externalElementId === 'endret_v1')!.answerOptions.find((o) => o.externalAnswerOptionId === 'ja')!.answerOptionId;
    expect(sent.find((e) => e.externalElementId === 'hva_v1')!.routingReferenceIds).toEqual([ja]);
    expect(sent.filter((e) => e.routingReferenceIds).length).toBe(1);
    expect(sent.length).toBe(stored.length);
    expect(calls.every((c) => /nettskjema\.no/.test(c.url))).toBe(true);
  });
});
