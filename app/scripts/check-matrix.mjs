// ATLAS 3.9 gate: the instrument against the build spec, section 10 of the vault matrix
// (vault/evaluation/atlas-principle-question-matrix-2026-12.md).
//   node scripts/check-matrix.mjs [path to the matrix page]   (or ATLAS_MATRIX=<path>)
// Every KEEP, REWORD and ADD row must be in each form it names, with its type and whether it is required; REWORD and ADD
// rows also with the matrix's Norwegian text and choices or anchors, exactly. Every CUT row must be absent. And every
// question in the core forms (S1, S2, S3, S4, S5, S7) must be named by some row, so nothing is in the forms unseen.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const instrument = JSON.parse(readFileSync(process.env.ATLAS_INSTRUMENT || join(app, 'src/content/instrument.json'), 'utf8'));
const matrixPath = process.argv[2] || process.env.ATLAS_MATRIX;
if (!matrixPath) {
  console.error('check-matrix: give the path to the matrix page (argument or ATLAS_MATRIX)');
  process.exit(2);
}
const page = readFileSync(matrixPath, 'utf8');
const start = page.indexOf('\n## 10.');
if (start < 0) throw new Error('the matrix page has no section 10');
const end = page.indexOf('\n## ', start + 5);
const section = page.slice(start, end < 0 ? undefined : end);

const CASE_FORMS = { V1: ['S3.fastlege', 'S3.dps'], V3: ['S4.fastlege', 'S4.dps'], V4: ['S5.fastlege', 'S5.dps'], V2: ['S7.fastlege', 'S7.dps'] };
const CORE = ['S1', 'S2.fastlege', 'S2.dps', 'S3.fastlege', 'S3.dps', 'S4.fastlege', 'S4.dps', 'S5.fastlege', 'S5.dps', 'S7.fastlege', 'S7.dps'];
const QUESTION = (it) => !['locked', 'stop', 'note', 'heading'].includes(it.type);
const SKIP_TEXT = new Set(['', '(unchanged)', '(per case)']);
const SKIP_OPTS = new Set(['', '(unchanged)', '(per case)']);

const failures = [];
const fail = (m) => failures.push(m);
const held = [];
const form = (key) => instrument.forms.find((f) => f.key === key);
const itemIn = (key, id) => form(key)?.pages.flatMap((p) => p.items).find((it) => it.id === id);
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

/** Rows as [{ ids, forms, status, type, req, nb, opts }], each id paired with the forms it belongs to. */
const rows = [];
for (const line of section.split('\n')) {
  if (!line.trim().startsWith('|')) continue;
  const c = cells(line);
  if (c.length < 8 || /^-+$/.test(c[0]) || c[0] === 'ID') continue;
  const [idCell, formCell, statusCell, type, req, nb, opts] = c;
  const status = /^(KEEP|REWORD|ADD|CUT)/.exec(statusCell)?.[1];
  if (!status) {
    fail(`matrix row «${idCell}»: status «${statusCell}» is not KEEP, REWORD, ADD or CUT`);
    continue;
  }
  const generic = idCell.includes('Vn');
  const formsNamed = formCell === 'all case forms' ? Object.values(CASE_FORMS).flat() : formCell.split(',').map((s) => s.trim());
  for (const key of formsNamed) if (!form(key)) fail(`matrix row «${idCell}»: no form «${key}» in the instrument`);
  const pairs = [];
  for (const raw of idCell.split(',').map((s) => s.trim())) {
    for (const key of formsNamed) {
      if (generic) {
        const n = Object.keys(CASE_FORMS).find((v) => CASE_FORMS[v].includes(key));
        pairs.push({ id: raw.replace('Vn', n), key });
      } else pairs.push({ id: raw, key });
    }
  }
  rows.push({ pairs, status, type, req, nb, opts, line: idCell });
}

const listed = new Set();
for (const r of rows) {
  for (const { id, key } of r.pairs) {
    listed.add(`${key}|${id}`);
    const it = itemIn(key, id);
    if (r.status === 'CUT') {
      if (it) fail(`${key} ${id}: CUT in the matrix, but in the form`);
      continue;
    }
    if (!it) {
      fail(`${key} ${id}: ${r.status} in the matrix, but not in the form`);
      continue;
    }
    if (r.type) {
      const [t, extra] = r.type.split('+').map((s) => s.trim());
      if (it.type !== t) fail(`${key} ${id}: type ${it.type}, the matrix says ${t}`);
      if (extra === 'Vet ikke' && !it.dontKnow) fail(`${key} ${id}: the matrix gives «Vet ikke», the form has none`);
    }
    if (r.req === 'req' && (!it.required || it.showIf)) fail(`${key} ${id}: should be required${it.showIf ? ' always' : ''}`);
    // 3.9 (check 14, C14-05): «Hva?» is built optional, shown only on «Ja», until a send with «Nei» has been tried in
    // Nettskjema; whether it lets a form through with a hidden required question is untested. Said on every run.
    if (r.req === 'req if Ja' && it.showIf?.option === 'ja' && !it.required) held.push(`${key} ${id}`);
    else if (r.req === 'req if Ja' && !(it.required && it.showIf?.option === 'ja')) fail(`${key} ${id}: should be required and shown only on «Ja»`);
    if (r.req === '' && r.status !== 'KEEP' && it.required) fail(`${key} ${id}: should be optional`);
    if (r.status === 'REWORD' || r.status === 'ADD') {
      if (!SKIP_TEXT.has(r.nb) && it.text.nb !== r.nb) fail(`${key} ${id}: text «${it.text.nb}», the matrix says «${r.nb}»`);
      if (!SKIP_OPTS.has(r.opts) && !/^as /.test(r.opts)) {
        const want = r.opts.split(' / ').map((s) => s.trim());
        const got = it.options ? it.options.map((o) => o.nb) : it.anchors ? [it.anchors.low.nb, it.anchors.high.nb] : [];
        if (JSON.stringify(got) !== JSON.stringify(want)) fail(`${key} ${id}: ${it.options ? 'choices' : 'anchors'} «${got.join(' / ')}», the matrix says «${want.join(' / ')}»`);
      }
      const same = /^as (S\d\.\w+)$/.exec(r.opts);
      if (same) {
        const ref = itemIn(same[1], id.replace(/V\d/, (m) => Object.keys(CASE_FORMS).find((v) => CASE_FORMS[v].includes(same[1])) ?? m));
        const refOpts = ref?.options?.map((o) => o.nb).join(' / ');
        if (!ref || refOpts !== it.options?.map((o) => o.nb).join(' / ')) fail(`${key} ${id}: choices differ from ${same[1]}`);
      }
    }
  }
}

// Nothing in the core forms that the matrix does not name.
for (const key of CORE) {
  for (const it of form(key)?.pages.flatMap((p) => p.items).filter(QUESTION) ?? []) {
    if (!listed.has(`${key}|${it.id}`)) fail(`${key} ${it.id}: in the form, but no matrix row names it`);
  }
}

const counts = Object.fromEntries(['KEEP', 'REWORD', 'ADD', 'CUT'].map((s) => [s, rows.filter((r) => r.status === s).reduce((n, r) => n + r.pairs.length, 0)]));
if (held.length) console.log(`check-matrix: HELD (${held.length}) «Hva?» optional until a «Nei» send is tried in Nettskjema (C14-05): ${held.join(', ')}`);
if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`check-matrix: FAIL (${failures.length})`);
  process.exit(1);
}
console.log(`check-matrix: PASS (${rows.length} rows; per form: KEEP ${counts.KEEP}, REWORD ${counts.REWORD}, ADD ${counts.ADD}, CUT ${counts.CUT})`);
