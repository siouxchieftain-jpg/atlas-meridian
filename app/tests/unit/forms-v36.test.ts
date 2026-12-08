import { describe, expect, it, vi } from 'vitest';
import { instrument } from '../../src/content';
import { STUDY_FORM_KEYS, formKeyFor } from '../../src/engine/forms';
import type { InstrumentForm, InstrumentItem } from '../../src/content/types';

// ATLAS 3.6, the form pass (improvement plan of 2026-10-20): the decision without and with ATLAS in every case form, Kari's
// form split by role (I-1), the calibration item (I-14), the two written reasons P6 commits to (I-12), «Vet ikke» on the
// other side's needs (I-18) and the DPS wordings (I-17). All are proposals for the owner's rulings (D1, D7, D8, O-G2 to O-G4).

const form = (key: string): InstrumentForm => {
  const f = instrument.forms.find((x) => x.key === key);
  if (!f) throw new Error(`no form ${key}`);
  return f;
};
const item = (key: string, id: string): InstrumentItem => {
  const it = form(key).pages.flatMap((p) => p.items).find((x) => x.id === id);
  if (!it) throw new Error(`${key} has no ${id}`);
  return it;
};
// Questions only: the locked fields, a plain line (3.8, F37) and a part's heading are no questions.
const questions = (items: InstrumentItem[]) => items.filter((it) => !['locked', 'note', 'heading'].includes(it.type));
const nb = (it: InstrumentItem) => (it.options ?? []).map((o) => o.nb);

const CASES = [
  { step: 'S3', v: 'V1' },
  { step: 'S4', v: 'V3' },
  { step: 'S5', v: 'V4' },
] as const;
const ROLES = [
  { role: 'gp', variant: 'fastlege' },
  { role: 'dps', variant: 'dps' },
] as const;

describe('Kari has one form per role (I-1)', () => {
  it('maps step S3 to the role\'s own form, and no study form is called S3 alone', () => {
    expect(formKeyFor('S3', 'gp')).toBe('S3.fastlege');
    expect(formKeyFor('S3', 'dps')).toBe('S3.dps');
    expect(STUDY_FORM_KEYS).not.toContain('S3');
    expect(instrument.forms.map((f) => f.key)).not.toContain('S3');
    for (const k of ['S3.fastlege', 'S3.dps'] as const) expect(STUDY_FORM_KEYS).toContain(k);
  });

  it('keeps everything else of the shared form in both versions: with the decision items taken out, the two are the same', () => {
    const strip = (f: InstrumentForm) => ({
      ...f,
      key: '',
      // 3.8 (F36): the item on what was unclear names each role's own part of ATLAS, so it differs by role too.
      pages: f.pages.map((p) => ({ ...p, items: p.items.filter((it) => !/^(D-V1-(D[12]|05)|FORSTA-V1)$/.test(it.id)) })),
    });
    // 3.9.3 (check 19): FORSTA-V1 sits on a page of its own after the scored items, with the study name, so DPS has one page more.
    const flat = (f: InstrumentForm) => ({ ...strip(f), pages: strip(f).pages.flatMap((p) => p.items) });
    expect(flat(form('S3.dps'))).toEqual(flat(form('S3.fastlege')));
    expect(form('S3.dps').pages.length).toBe(form('S3.fastlege').pages.length + 1);
    // B1, the locked fields, the stop page, the check item and B2 are all still there.
    // 3.9: D-V1-04 is cut; what changed, «Hva?» and what is unclear are added (matrix section 10).
    expect(form('S3.fastlege').pages.flatMap((p) => p.items).map((it) => it.id)).toEqual(expect.arrayContaining(['D-V1-B1', 'STOPP-V1', 'E11-V1', 'D-V1-B2', 'ENDRET-V1', 'HVA-V1', 'UKLART-V1', 'studienavn']));
    // 3.9 (B-7): D-V1-DS is cut in both roles. 3.9.3 (B-17): D-V1-05 is cut for DPS too; FORSTA-V1 takes its place.
    const ids = (k: string) => form(k).pages.flatMap((p) => p.items).map((it) => it.id);
    expect(ids('S3.fastlege')).not.toContain('D-V1-DS');
    expect(ids('S3.dps')).not.toContain('D-V1-DS');
    expect(ids('S3.fastlege')).not.toContain('D-V1-05');
    expect(ids('S3.dps')).not.toContain('D-V1-05');
    expect(item('S3.dps', 'FORSTA-V1').type).toBe('longtext');
  });
});

describe('the decision without and with ATLAS (I-1)', () => {
  for (const { step, v } of CASES) {
    for (const { variant } of ROLES) {
      const key = `${step}.${variant}`;
      it(`${key}: page 1 asks the decision, then B1; the last page asks it again after the check item, then B2`, () => {
        const pages = form(key).pages;
        const [p1, p2] = pages;
        // 3.9: page 1 may go on with the before-ATLAS trust item (Astrid GP, Erlend DPS); Erlend's GP form puts the
        // severity pair on pages of its own before the first stop (ruling B-3).
        expect(questions(p1.items).slice(0, 2).map((it) => it.id)).toEqual([`D-${v}-D1`, `D-${v}-B1`]);
        if (key !== 'S4.fastlege') expect(questions(p2.items).map((it) => it.type)).toEqual(['stop']);
        // 3.9.1 (ruling B-11): the decision and B2 after ATLAS have a page of their own, then a stop page, then the rest.
        // 3.9.3 (B-17, check 19): Kari's DPS form ends with one more page, the DP9 reading question on its own.
        const off = key === 'S3.dps' ? 1 : 0;
        expect(questions(pages.at(-3 - off)!.items).slice(0, 3).map((it) => it.id)).toEqual([`E11-${v}`, `D-${v}-D2`, `D-${v}-B2`]);
        expect(questions(pages.at(-2 - off)!.items).map((it) => it.type)).toEqual(['stop']);
        const d1 = item(key, `D-${v}-D1`);
        const d2 = item(key, `D-${v}-D2`);
        for (const d of [d1, d2]) {
          expect(d.type).toBe('choice');
          expect(d.required).toBe(true);
          expect(d.options?.at(-1)).toEqual({ nb: 'Ikke bestemt', en: 'Not decided', code: 'ikke_bestemt' });
          expect(d.codebook).toMatch(/^d_v[134]_d[12]$/);
          // Waiting for the owner's ruling (D1): the form script leaves the form alone until it is ruled.
          expect(d.draft).toBeUndefined();
        }
        expect(d2.text).toEqual(d1.text);
        expect(d2.options).toEqual(d1.options);
      });
    }
  }

  it('offers the GP keeping or referring, with a plan for reassessment in Kari\'s case (3.9, DP7), and the next step in Astrid\'s', () => {
    const kari = item('S3.fastlege', 'D-V1-D1');
    expect(kari.text.nb).toBe('Hva ville du gjort nå?');
    // 3.9.6 (B-22, decision 1): yes to no on both sides; the codes keep their meaning.
    expect(nb(kari)).toEqual(['Henvise til DPS', 'Beholde og følge opp med en plan for ny vurdering', 'Beholde pasienten i allmennpraksis', 'Ikke bestemt']);
    expect(kari.options?.map((o) => o.code)).toEqual(['henvise', 'beholde_plan', 'beholde', 'ikke_bestemt']);
    for (const [key, id] of [['S4.fastlege', 'D-V3-D1'], ['S7.fastlege', 'D-V2-D1']] as const) {
      const d = item(key, id);
      expect(d.text.nb).toBe('Hva ville du gjort nå?');
      expect(nb(d)).toEqual(['Henvise til DPS', 'Beholde pasienten i allmennpraksis', 'Ikke bestemt']);
      expect(d.options?.map((o) => o.code)).toEqual(['henvise', 'beholde', 'ikke_bestemt']);
    }
    // 3.9 (DP5; wording check 06; check 09): re-referring unchanged is its own choice, apart from new information.
    const plan = item('S5.fastlege', 'D-V4-D1');
    expect(plan.text.nb).toBe('Hva vil du gjøre videre for Astrid?');
    expect(plan.options?.map((o) => o.code)).toEqual(['henvise_ny', 'henvise_samme', 'folge_opp_annet', 'folge_opp', 'ikke_bestemt']);
    expect(nb(plan)[2]).toBe('Følge opp selv og henvise til et annet tilbud (for eksempel kommunal psykisk helsetjeneste)');
  });

  it('offers DPS the outcomes in the words of the law, with clarifying first as two choices (3.9, matrix section 8, check 06)', () => {
    for (const [key, id] of [['S3.dps', 'D-V1-D1'], ['S4.dps', 'D-V3-D1'], ['S7.dps', 'D-V2-D1']] as const) {
      const d = item(key, id);
      expect(d.text.nb).toBe('Hvordan ville du vurdert henvisningen?');
      // 3.9.6 (B-22, decision 1): yes, the two clarify-first choices, no; the matrix's wording kept.
      expect(nb(d)).toEqual([
        'Rett til nødvendig helsehjelp, med frist',
        'Avklare først: be fastlegen om flere opplysninger',
        'Avklare først: kalle inn pasienten til vurderingssamtale',
        'Ikke rett til nødvendig helsehjelp',
        'Ikke bestemt',
      ]);
      expect(d.options?.map((o) => o.code)).toEqual(['rett', 'avklare_info', 'avklare_samtale', 'ikke_rett', 'ikke_bestemt']);
      expect(d.draft).toBeUndefined();
    }
  });

  it('asks DPS in Astrid\'s case what they would answer the GP; 3.8 adds standing by the return and explaining more (F83)', () => {
    const d = item('S5.dps', 'D-V4-D1');
    expect(d.text.nb).toBe('Hva ville du svart fastlegen?');
    // 3.9.1 (ruling B-12, F201): a rejection, and no «Ikke svare nå».
    // 3.9.6 (B-22, decision 8): yes to no; «Vurdere henvisningen på nytt» out (reading the question is the reconsideration),
    // «Endre vurderingen» in. The codes that stay keep their meaning; endre_rett is new, vurdere_pa_nytt retired.
    expect(nb(d)).toEqual(['Endre vurderingen: rett til nødvendig helsehjelp', 'Be om en ny henvisning med mer informasjon', 'Stå ved avslaget og forklare mer', 'Stå ved avslaget slik det er', 'Ikke bestemt']);
    expect(d.options?.map((o) => o.en)).toEqual(['Change the assessment: right to necessary health care', 'Ask for a new referral with more information', 'Stand by the rejection and explain more', 'Stand by the rejection as it is', 'Not decided']);
    expect(d.options?.map((o) => o.code)).toEqual(['endre_rett', 'ny_henvisning', 'sta_ved_forklare', 'sta_ved_returen', 'ikke_bestemt']);
    expect(d.draft).toBeUndefined();
  });

  it('names every decision choice\'s code, so «Ikke bestemt» is the same code in every form', () => {
    for (const { step, v } of CASES) {
      for (const { variant } of ROLES) {
        for (const n of [1, 2]) {
          const d = item(`${step}.${variant}`, `D-${v}-D${n}`);
          expect(d.options?.every((o) => typeof o.code === 'string' && /^[a-z][a-z0-9_]*$/.test(o.code))).toBe(true);
        }
      }
    }
  });
});

describe('Avslutning (S2, with S6 merged into it in 3.8), both roles', () => {
  for (const key of ['S2.fastlege', 'S2.dps']) {
    it(`${key}: keeps the calibration item, a 1 to 7 agreement scale, optional (I-14)`, () => {
      const c = item(key, 'C1-06');
      expect(c.type).toBe('agree7');
      expect(c.required).toBe(false);
      expect(c.anchors).toEqual({ low: { nb: 'Helt uenig', en: 'Strongly disagree' }, high: { nb: 'Helt enig', en: 'Strongly agree' } });
      expect(c.text.nb).toBe('Det var tydelig for meg når jeg kunne støtte meg på det ATLAS viste, og når jeg burde holde meg til min egen vurdering.');
    });

    it(`${key}: every 3.6 change still in the form is ruled (3.7)`, () => {
      for (const id of ['C1-06', 'C3-01', 'C3-03']) expect(item(key, id).draft, id).toBeUndefined();
    });

    // 3.9 replaces I-12 (a required written reason under every block): the explain fields serve no principle and are cut;
    // only the two closing questions are required free text (matrix sections 7 and 10).
    it(`${key}: requires only the two closing questions as free text (3.9)`, () => {
      const required = form(key).pages.flatMap((p) => p.items).filter((it) => it.type === 'longtext' && it.required).map((it) => it.id);
      expect(required).toEqual(['E-01', 'E-02']);
    });

    it(`${key}: the other side's needs can be answered «Vet ikke» (I-18); the written answer is optional in 3.9`, () => {
      expect(item(key, 'C3-01').dontKnow).toEqual({ nb: 'Vet ikke', en: "Don't know" });
      expect(item(key, 'C3-03').required).toBe(false);
    });
  }

  it('words the CUCF item for DPS assessments, ruled as built (O-G4, 3.7)', () => {
    expect(item('S2.dps', 'C-CUCF-01').text).not.toEqual(item('S2.fastlege', 'C-CUCF-01').text);
    expect(item('S2.dps', 'C-CUCF-01').text.nb).toMatch(/^Svarene og spørsmålene fra fastlegene etter mine vurderinger/);
    // 3.9: one comma removed from the GP's wording (supervisors' doc).
    expect(item('S2.fastlege', 'C-CUCF-01').text.nb).toBe('Tilbakemeldingene om hvordan henvisningene mine gikk (tatt imot eller returnert, med begrunnelse) ville hjelpe meg med fremtidige henvisninger.');
  });
});

describe('Astrid for DPS asks about answering the GP, not about a refusal they did not write (O-G3)', () => {
  it('leaves the separate «answered differently» item out: the frame\'s «Endret du noe» asks it (3.9, B-7)', () => {
    const ids = form('S5.dps').pages.flatMap((p) => p.items).map((it) => it.id);
    expect(ids).not.toContain('D-V4-01');
    expect(ids).not.toContain('D-V4-01-HVORDAN');
    expect(ids).toEqual(expect.arrayContaining(['ENDRET-V4', 'HVA-V4']));
  });
});

describe('the Nettskjema elements (nettskjema.mjs)', () => {
  type Element = { elementType: string; externalElementId?: string; isMandatory?: boolean; isHorizontal?: boolean; answerOptions?: { text: string; externalAnswerOptionId: string }[]; description?: string };
  const load = async () => {
    const path = '../../scripts/nettskjema.mjs';
    return (await import(/* @vite-ignore */ path)) as { formElements: (f: InstrumentForm) => Element[] };
  };

  it('builds «Vet ikke» as one row of single choices, 1 to 7 and vet_ikke, with the anchors in the description', async () => {
    const m = await load();
    for (const key of ['S2.fastlege', 'S2.dps']) {
      const c = m.formElements(form(key)).find((e) => e.externalElementId === 'c3_01')!;
      expect(c.elementType).toBe('RADIO');
      expect(c.isHorizontal).toBe(true);
      expect(c.isMandatory).toBe(false);
      expect(c.answerOptions?.map((o) => o.externalAnswerOptionId)).toEqual(['1', '2', '3', '4', '5', '6', '7', 'vet_ikke']);
      // Norwegian only since 3.8 (F17).
      expect(c.answerOptions?.at(-1)?.text).toBe('Vet ikke');
      expect(c.description).toContain('1 = Helt uenig, 7 = Helt enig');
      // Since 3.8 every scale is a row like this one (F18, F86), without «Vet ikke».
      const c106 = m.formElements(form(key)).find((e) => e.externalElementId === 'c1_06')!;
      expect(c106.elementType).toBe('RADIO');
      expect(c106.isHorizontal).toBe(true);
      expect(c106.answerOptions?.map((o) => o.externalAnswerOptionId)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    }
  });

  it('puts the decision before B1 and, after the page breaks, the check item, the decision and B2, in every case form', async () => {
    const m = await load();
    for (const { step, v } of CASES) {
      for (const { variant } of ROLES) {
        const els = m.formElements(form(`${step}.${variant}`));
        const ids = els.map((e) => (e.elementType === 'PAGE_BREAK' ? '|' : e.externalElementId ?? e.elementType));
        const lv = v.toLowerCase();
        const page1 = ids.slice(0, ids.indexOf('|'));
        expect(page1.filter((x) => /^d_v/.test(x)), `${step}.${variant}`).toEqual([`d_${lv}_d1`, `d_${lv}_b1`]);
        // The last page opens with the check item, then one plain line (3.8, F37; after the check, so it does not
        // answer it), the decision and B2.
        // 3.9.1 (B-11): that page is the third from the end, before the stop page and the rest.
        const pageIds = ids.join(',').split('|').map((p) => p.split(',').filter(Boolean));
        // 3.9.3: one page further from the end in Kari's DPS form (the DP9 reading question has the last page).
        const last = pageIds.at(`${step}.${variant}` === 'S3.dps' ? -4 : -3)!;
        expect(last.slice(0, 4), `${step}.${variant}`).toEqual(['kontroll', 'TEXT', `d_${lv}_d2`, `d_${lv}_b2`]);
        // Page 1 holds the decision and B1 first, and nothing to fill in by ATLAS (F19); 3.9 adds the trust item after
        // them in Astrid (GP) and Erlend (DPS).
        expect(page1.filter((x) => !['TEXT', 'HEADING'].includes(x)).slice(0, 2)).toEqual([`d_${lv}_d1`, `d_${lv}_b1`]);
        expect(page1.filter((x) => !['TEXT', 'HEADING'].includes(x)).every((x) => /^(d_v|tillit_)/.test(x))).toBe(true);
        const d1 = els.find((e) => e.externalElementId === `d_${lv}_d1`)!;
        expect(d1.elementType).toBe('RADIO');
        expect(d1.isMandatory).toBe(true);
        expect(d1.answerOptions?.at(-1)).toMatchObject({ text: 'Ikke bestemt', externalAnswerOptionId: 'ikke_bestemt' });
        expect(d1.answerOptions?.map((o) => o.externalAnswerOptionId)).toEqual(item(`${step}.${variant}`, `D-${v}-D1`).options?.map((o) => o.code));
      }
    }
  });
});

describe('the form script holds a form back until its items are ruled, and repairs codebooks after update', () => {
  type Fetch = (url: string, init?: { method?: string; body?: string }) => Promise<Response>;
  const load = async () => {
    const path = '../../scripts/nettskjema.mjs';
    return (await import(/* @vite-ignore */ path)) as {
      draftItems: (f: InstrumentForm) => string[];
      fixCodebook: (c: { id: string; secret: string }, f: InstrumentForm, formId: number) => Promise<void>;
      formElements: (f: InstrumentForm) => { elementType: string; externalElementId?: string; answerOptions?: { externalAnswerOptionId: string }[] }[];
    };
  };

  it('lists no item waiting for a ruling: the 3.6 items were ruled as built on 18 November 2026 (3.7)', async () => {
    const m = await load();
    for (const f of instrument.forms) expect(m.draftItems(f), f.key).toEqual([]);
  });

  it('holds back every form a run names when one holds an unruled item, before reading any credential or sending anything', async () => {
    const { spawnSync } = await import('node:child_process');
    const { join } = await import('node:path');
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    // Vitest runs in app/. A copy of the instrument with one item in S7 marked as waiting, so the check does not depend on
    // which items have been ruled (S6, used before, was merged into S2 in 3.8).
    const script = join(process.cwd(), 'scripts', 'nettskjema.mjs');
    const copy = JSON.parse(JSON.stringify(instrument)) as typeof instrument;
    const s7 = copy.forms.find((f) => f.key === 'S7.fastlege')!;
    s7.pages.flatMap((p) => p.items).find((it) => it.id === 'D-V2-01')!.draft = true;
    for (const f of copy.forms) for (const p of f.pages) for (const it of p.items) if (f.key !== 'S7.fastlege') delete it.draft;
    const file = join(mkdtempSync(join(tmpdir(), 'atlas-hold-')), 'instrument.json');
    writeFileSync(file, JSON.stringify(copy));
    // No credentials file exists at this path: a run that got past the hold would stop on it, saying so.
    const env = { ...process.env, ATLAS_INSTRUMENT: file, NETTSKJEMA_CREDENTIALS: '/nonexistent/atlas.json' };
    const run = (args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env });
    for (const mode of ['create', 'update']) {
      const held = run([mode, '--round', 'pilot', '--only', 'S8,S7.fastlege']);
      expect(held.status, mode).toBe(1);
      expect(held.stdout, mode).toContain("S7.fastlege  holds wording or choices waiting for the owner's ruling: D-V2-01");
      expect(held.stdout, mode).toContain('Nothing was changed.');
      // S8 has nothing waiting, yet it is not touched either: no credential was read for it.
      expect(held.stderr, mode).not.toContain('credentials');
      // Without the held form the run goes on, and stops only at the missing credentials.
      const free = run([mode, '--round', 'pilot', '--only', 'S8']);
      expect(free.stdout + free.stderr, mode).toContain('no credentials file');
    }
  });

  it('sets the codebook names and the named answer codes Nettskjema did not keep, «vet_ikke» among them', async () => {
    const m = await load();
    const f = form('S2.dps');
    const want = m.formElements(f);
    // Nettskjema's elements as a PUT might leave them: ids, but no codebook names and answer codes by place.
    const stored = want.map((w, i) => ({
      elementId: w.elementType === 'PAGE_BREAK' ? null : 1000 + i,
      elementType: w.elementType,
      externalElementId: null,
      answerOptions: (w.answerOptions ?? []).map((_, j) => ({ answerOptionId: 5000 + i * 20 + j, externalAnswerOptionId: String(j + 1) })),
    }));
    const calls: { url: string; method: string; body?: unknown }[] = [];
    const fake: Fetch = async (url, init) => {
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body && typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : undefined });
      if (url.includes('/oauth2/token')) return new Response(JSON.stringify({ access_token: 'test' }), { status: 200 });
      if (url.endsWith('/elements')) return new Response(JSON.stringify(stored), { status: 200 });
      return new Response(null, { status: 204 });
    };
    vi.stubGlobal('fetch', fake);
    try {
      await m.fixCodebook({ id: 'client', secret: 'secret' }, f, 42);
    } finally {
      vi.unstubAllGlobals();
    }
    const put = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/form/42/codebook'));
    expect(put).toBeDefined();
    const body = put!.body as { elementIdsAndExternalElementIdsMap: Record<string, string>; answerOptionIdsAndExternalAnswerOptionIdsMap: Record<string, string> };
    const i301 = want.findIndex((w) => w.externalElementId === 'c3_01');
    expect(body.elementIdsAndExternalElementIdsMap[String(1000 + i301)]).toBe('c3_01');
    // «Vet ikke», the eighth choice, gets its own code; 1 to 7 already match their place.
    expect(body.answerOptionIdsAndExternalAnswerOptionIdsMap[String(5000 + i301 * 20 + 7)]).toBe('vet_ikke');
    expect(body.answerOptionIdsAndExternalAnswerOptionIdsMap[String(5000 + i301 * 20 + 0)]).toBeUndefined();
    // No request went anywhere but the stand-in.
    expect(calls.every((c) => /nettskjema\.no/.test(c.url))).toBe(true);
  });
});
