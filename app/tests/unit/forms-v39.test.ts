import { describe, expect, it, vi } from 'vitest';
import { instrument } from '../../src/content';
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
const CASE_FORMS = { V1: ['S3.fastlege', 'S3.dps'], V3: ['S4.fastlege', 'S4.dps'], V4: ['S5.fastlege', 'S5.dps'], V2: ['S7.fastlege'] } as const;

describe('every core case asks the same frame (matrix section 10)', () => {
  for (const [v, keys] of Object.entries(CASE_FORMS)) {
    for (const key of keys) {
      it(`${key}: confidence in the decision, before and after, worded alike; what changed, and «Hva?» only on «Ja»`, () => {
        for (const n of [1, 2]) {
          const b = item(key, `D-${v}-B${n}`);
          expect(b.text.nb).toBe('Hvor sikker er du på beslutningen din?');
          expect(b.anchors).toEqual({ low: { nb: 'Svært usikker', en: 'Very unsure' }, high: { nb: 'Svært sikker', en: 'Very sure' } });
        }
        const changed = item(key, `ENDRET-${v}`);
        expect(changed.text.nb).toBe('Var det noe som endret synet ditt på saken?');
        expect(changed.options?.map((o) => [o.nb, o.code])).toEqual([
          ['Nei, ingenting', 'nei'],
          ['Ja', 'ja'],
        ]);
        expect(changed.required).toBe(true);
        // Ruling B-4: «Hva?» is shown only after «Ja», on the same page. It is not marked required: whether Nettskjema
        // lets a form through with a hidden required question is untested, and a «Nei» must never block (check 14, C14-05).
        const what = item(key, `HVA-${v}`);
        expect(what.required).toBe(false);
        expect(what.showIf).toEqual({ item: changed.codebook, option: 'ja' });
        const last = form(key).pages.at(-1)!.items.map((it) => it.id);
        expect(last.indexOf(`HVA-${v}`)).toBe(last.indexOf(`ENDRET-${v}`) + 1);
        expect(last.indexOf(`ENDRET-${v}`)).toBeGreaterThan(last.indexOf(`D-${v}-B2`));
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
      ['E11-V2', 'NOTE-V2', 'D-V2-D2', 'D-V2-B2', 'ENDRET-V2', 'HVA-V2', 'D-V2-01', 'studienavn'],
    ]);
    expect(f.intro.nb).not.toMatch(/valgfri/);
    expect(items('S7.fastlege').map((it) => it.id)).not.toEqual(expect.arrayContaining(['D-V2-02']));
    expect(items('S7.fastlege').map((it) => it.id)).not.toEqual(expect.arrayContaining(['D-V2-03']));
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
      ['E11-V3', 'D-V3-D2', 'D-V3-B2', 'ENDRET-V3', 'HVA-V3', 'studienavn'],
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

describe('the Nettskjema routing for «Hva?» (nettskjema.mjs, ruling B-4)', () => {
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
    expect(m.routingWanted(form('S3.fastlege'))).toEqual([{ codebook: 'hva_v1', item: 'endret_v1', option: 'ja' }]);
    expect(m.routingWanted(form('S5.dps'))).toEqual([
      { codebook: 'hva_v4', item: 'endret_v4', option: 'ja' },
    ]);
    expect(m.routingWanted(form('S2.fastlege'))).toEqual([]);
  });

  it('sets «Hva?» to show only on the «Ja» answer\'s id, and sends the elements back with nothing else changed', async () => {
    const m = await load();
    const f = form('S3.dps');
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
