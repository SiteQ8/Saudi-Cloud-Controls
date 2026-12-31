import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as core from '../src/core.js';
import { ask } from '../src/ask.js';
import { answer } from '../src/mcp.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const data = json('data/controls.json'); const ui = json('data/ui.json');
const all = core.units(data);
const words = (l) => Object.fromEntries(Object.keys(ui).map((k) => [k, ui[k][l]]));
const cli = (...a) => spawnSync(process.execPath, [join(root, 'bin/cli.mjs'), ...a], { encoding: 'utf8' });
const AR = /[\u0600-\u06FF]/;
const numbers = (s) => (s.replace(/\{\w+\}/g, '').replace(/,(?=\d)/g, '').match(/\d+/g) || []).sort();
const make = (role, level) => { const a = core.emptyAssessment(); a.entity.role = role; a.entity.level = level; return a; };

test('the counts are those the NCA document states', () => {
  assert.equal(data.domains.length, 4); assert.equal(data.subdomains.length, 24);
  for (const [side, main, subs] of [['P', 37, 94], ['T', 18, 26]]) {
    const c = data.subdomains.flatMap((s) => s.controls).filter((x) => x.side === side);
    assert.equal(c.length, main); assert.equal(c.flatMap((x) => x.items || []).length, subs);
  }
});

test('levels follow the two annexes', () => {
  for (const l of [1, 2, 3]) assert.deepEqual(core.counts(data, l), { P: { must: 106, optional: 0, none: 0 }, T: { must: 29, optional: 0, none: 0 } });
  assert.deepEqual(core.counts(data, 4), { P: { must: 82, optional: 23, none: 1 }, T: { must: 21, optional: 7, none: 1 } });
  assert.deepEqual(all.filter((u) => u.public === 'none').map((u) => u.id), ['2-3-P-1-9', '2-3-T-1-1']);
});

test('numbers run in order and pages never go back', () => {
  let ar = 0; let en = 0;
  for (const s of data.subdomains) {
    const n = { P: 0, T: 0 };
    for (const c of s.controls) {
      n[c.side] += 1; assert.equal(c.id, `${s.id}-${c.side}-${n[c.side]}`);
      assert.ok(c.page_ar >= ar && c.page_ar <= 26 && c.page_en >= en && c.page_en <= 28, c.id); ar = c.page_ar; en = c.page_en;
      (c.items || []).forEach((x, j) => assert.equal(x.id, `${c.id}-${j + 1}`));
    }
  }
});

test('every text has both languages, the same numbers, and clean Arabic', () => {
  const pairs = [];
  const add = (w, x, sentence) => pairs.push([w, x.ar, x.en, sentence]);
  for (const d of data.domains) add(d.id, d);
  for (const s of data.subdomains) {
    add(s.id, s); add(`${s.id} short`, { ar: s.short_ar, en: s.short_en }); add(`${s.id} goal`, { ar: s.goal_ar, en: s.goal_en }, true);
    for (const c of s.controls) { add(c.id, c, true); for (const i of c.items || []) add(i.id, i, true); }
    for (const x of s.evidence) add(`${s.id} evidence`, x, true);
  }
  for (const [k, v] of Object.entries(ui)) add(k, v);
  for (const [w, x, en, sentence] of pairs) {
    assert.ok(x && en, w);
    assert.ok(!AR.test(en), `${w}: Arabic inside the English`);
    assert.ok(!/[\u064B-\u0652]/.test(x), `${w}: diacritics`);
    assert.ok(!/[;؛]|\s،|،(?!\s)/.test(x), `${w}: punctuation`);
    const dots = (x.replace(/(\d)\.(?=\d)/g, '$1').match(/\./g) || []).length;
    assert.ok(dots <= 1 && (!dots || x.trim().endsWith('.')), `${w}: a period closes the sentence only`);
    if (sentence) assert.ok(x.endsWith('.') && en.endsWith('.'), `${w}: closing period`);
    assert.deepEqual(numbers(x), numbers(en), `${w}: numbers differ`);
  }
});

test('scoring counts unanswered as not met and leaves out what does not apply', () => {
  const a = make('T', 3);
  assert.equal(core.evaluate(data, a).sides.T.percent, 0); assert.equal(core.evaluate(data, a).sides.P, undefined);
  a.units = { '2-2-T-1-1': { status: 'done' }, '2-2-T-1-2': { status: 'partial' }, '2-2-T-1-3': { status: 'na' }, '2-2-P-1-1': { status: 'done' } };
  const m = core.evaluate(data, a).sides.T;
  assert.equal(m.total, 29); assert.equal(m.base, 28); assert.equal(m.percent, 5.3);
  for (const u of all) a.units[u.id] = { status: 'na' };
  assert.equal(core.evaluate(data, a).sides.T.percent, null);
});

test('provider gaps keep refusals apart from silence', () => {
  const a = make('T', 4); a.asks = { '1-1-P-1-1': { status: 'missing' }, '1-2-P-1-1': { status: 'partial' }, '1-2-P-1-2': { status: 'done' }, '1-3-P-1-1': { status: 'missing' } };
  const g = core.providerGaps(data, a);
  assert.deepEqual([g.missing.length, g.partial.length, g.open.length], [1, 1, 79], 'a recommended requirement is not a gap');
  assert.equal(core.evaluate(data, make('P', 4)).provider, null);
});

test('dates follow the stated intervals and never land late', () => {
  assert.equal(core.addMonths('2027-01-31', 1), '2027-02-28'); assert.equal(core.addMonths('2027-11-30', 3), '2028-02-29');
  assert.equal(core.workday('2027-01-01'), '2026-12-31'); assert.equal(core.workday('2027-01-02'), '2026-12-31'); assert.equal(core.workday('2027-01-03'), '2027-01-03');
  const n = (role) => core.calendar(data, make(role, 4), '2027-01-03').length;
  assert.equal(n('P'), 12 + 4 + 2); assert.equal(n('T'), 4); assert.equal(n('both'), 22);
  for (const l of ['ar', 'en']) {
    const f = core.ics(core.calendar(data, make('both', 1), '2027-01-03'), words(l), l);
    assert.equal(f.match(/BEGIN:VEVENT/g).length, 22); assert.ok(f.split('\r\n').every((x) => Buffer.byteLength(x) <= 75)); assert.ok(!f.includes('undefined'));
    assert.equal(new Set(f.match(/UID:.*/g)).size, 22);
  }
});

test('a loaded file is cleaned', () => {
  const a = core.clean(data, { entity: { name: 'x', role: 'X', level: 9 }, units: { '9-9-P-1': { status: 'done' }, '2-1-T-1-1': { status: 'great', owner: 'IT' } }, asks: { '2-1-T-1-1': { status: 'done' }, '2-1-P-1-1': { status: 'done', note: 7 } } });
  assert.deepEqual(a.entity, { name: 'x', provider: '', role: '', level: 0 });
  assert.deepEqual(a.units, { '2-1-T-1-1': { owner: 'IT' } }); assert.deepEqual(a.asks, { '2-1-P-1-1': { status: 'done' } });
  assert.deepEqual(core.clean(data, null), core.emptyAssessment());
});

test('the spreadsheet does not run what a user typed', () => {
  const a = make('P', 1); a.units['1-1-P-1-1'] = { owner: '=HYPERLINK("x")' };
  const out = core.csv(data, a, 'en', words('en'));
  assert.ok(out.includes('"\'=HYPERLINK(""x"")"')); assert.equal(out.trim().split('\r\n').length, 107);
  assert.equal(core.csv(data, make('T', 1), 'ar', words('ar')).trim().split('\r\n').length, 136);
});

test('search finds Arabic without its spelling variants, and numbers', () => {
  assert.ok(core.search(data, 'النسخ الإحتياطيه').includes('2-8-P-1-1'));
  assert.deepEqual(core.search(data, '2-9-t-1-2'), ['2-9-T-1-2']);
});

test('the Word forms are readable zips with every binding question', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ask-')); const a = make('T', 4); a.entity.name = 'A & B <Co>'; a.asks['1-1-P-1-1'] = { status: 'done', note: 'x\u0001<y>' };
  for (const l of ['ar', 'en']) for (const v of [3, 4]) { a.entity.level = v; writeFileSync(join(dir, `${l}${v}.docx`), ask(data, a, l, 'x')); }
  const r = spawnSync('python3', ['-I', '-c', 'import sys,zipfile,glob,re\nfrom xml.dom.minidom import parseString\nout=[]\nfor f in sorted(glob.glob(sys.argv[1]+"/*.docx")):\n z=zipfile.ZipFile(f); assert z.testzip() is None\n for i in z.namelist(): parseString(z.read(i))\n out.append(len(set(re.findall(r">\\u200e?(\\d+-\\d+-P[-\\d]+)<",z.read("word/document.xml").decode()))))\nprint(out)', dir], { encoding: 'utf8' });
  if (r.error) return;
  assert.equal(r.stdout.trim(), '[106, 82, 106, 82]', r.stderr);
});

test('the command line', () => {
  assert.match(cli('scope', '--role', 'customer', '--data', 'public').stdout, /^Customer: 21 Mandatory, 7 Recommended\nProvider: 82/);
  assert.match(cli('--ar', 'scope', '--role', 'provider', '--data', 'secret').stdout, /^مقدم الخدمة: 106 ملزم/);
  assert.equal(cli('scope', '--role', 'boss').status, 1); assert.equal(cli('scope').status, 1); assert.equal(cli('constructor').status, 1);
  const dir = mkdtempSync(join(tmpdir(), 'cli-')); const f = join(dir, 'a.json');
  assert.equal(cli('init', f, '--name', 'Demo', '--role', 'customer', '--data', 'confidential').status, 0);
  assert.equal(cli('init', f, '--role', 'customer', '--data', 'secret').status, 1, 'never writes over an assessment');
  assert.match(cli('report', f).stdout, /^Demo\n\n0% of the customer/); assert.match(cli('dates', f, '--start', '2027-01-03').stdout, /2027-04-01 {2}2-9-T-1-1/);
  assert.equal(cli('ask', f, '--out', join(dir, 'q.docx')).status, 0); assert.ok(existsSync(join(dir, 'q.docx')));
});

test('the MCP server', () => {
  const call = (name, args) => answer(data, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  const read = (r) => JSON.parse(r.result.content[0].text);
  assert.equal(answer(data, { jsonrpc: '2.0', id: 1, method: 'tools/list' }).result.tools.length, 5);
  assert.equal(read(call('ccc_scope', { role: 'T', level: 4 })).customer.mandatory.length, 21);
  assert.ok(call('ccc_scope', { role: 'T', level: 7 }).result.isError); assert.ok(call('ccc_topic', {}).result.isError); assert.ok(call('toString', {}).error);
  assert.equal(read(call('ccc_report', { assessment: make('T', 1), start: '2027-01-03' })).dates.length, 4);
  assert.equal(answer(data, { jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});

test('the site is built from the current data and keeps its policy', () => {
  assert.equal(spawnSync(process.execPath, [join(root, 'scripts/build.mjs'), '--check']).status, 0);
  for (const p of ['docs/index.html', 'docs/about/index.html', 'docs/about/en/index.html']) {
    const h = readFileSync(join(root, p), 'utf8');
    assert.match(h, /default-src 'none'/); assert.ok(!/\sstyle=|\son\w+=|<script>/.test(h), p);
    for (const [, u] of h.matchAll(/(?:src|href|poster)="([^"#]+)"/g)) if (!/^https?:/.test(u)) { const f = join(root, p, '..', u); assert.ok(existsSync(u.endsWith('/') ? join(f, 'index.html') : f), `${p}: ${u}`); }
  }
});

test('plain text: no long dashes, no other name for the Gulf', () => {
  const walk = (d) => readdirSync(d).flatMap((n) => (['.git', 'node_modules'].includes(n) ? [] : statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  for (const f of walk(root)) if (['.js', '.mjs', '.json', '.md', '.html', '.css', '.svg'].includes(extname(f))) assert.ok(!/[\u2012-\u2015\u2212]/.test(readFileSync(f, 'utf8')), relative(root, f));
});
