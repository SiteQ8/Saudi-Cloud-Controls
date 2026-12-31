#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync, createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from '../src/core.js';
import { ask, askName } from '../src/ask.js';
import { serveMcp } from '../src/mcp.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const data = JSON.parse(readFileSync(join(root, 'data/controls.json'), 'utf8'));
const ui = JSON.parse(readFileSync(join(root, 'data/ui.json'), 'utf8'));
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, v && !v.startsWith('--') ? 2 : 1); return v && !v.startsWith('--') ? v : true; };
const bare = (n) => { const i = args.indexOf(`--${n}`); if (i < 0) return false; args.splice(i, 1); return true; };
const lang = bare('ar') ? 'ar' : 'en';
const o = { role: flag('role'), data: flag('data'), out: flag('out'), start: flag('start'), name: flag('name'), provider: flag('provider') };
const [cmd = 'help', file] = args;
const t = (k, v = {}) => ui[k][lang].replace(/\{(\w+)\}/g, (_, x) => v[x]);
const die = (m) => { console.error(m); process.exit(1); };

const ROLES = { provider: 'P', customer: 'T', both: 'both' };
const CLASSES = { 'top-secret': 1, secret: 2, confidential: 3, public: 4 };
if (o.role !== undefined && !Object.hasOwn(ROLES, o.role)) die('--role is provider, customer or both');
if (o.data !== undefined && !Object.hasOwn(CLASSES, o.data)) die('--data is top-secret, secret, confidential or public');
if (o.start !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(o.start)) die('--start needs a date such as 2027-01-03');
const role = ROLES[o.role] || ''; const level = CLASSES[o.data] || 0;
const today = () => new Date().toISOString().slice(0, 10);
const words = () => Object.fromEntries(Object.keys(ui).map((k) => [k, ui[k][lang]]));

function load() {
  if (!file) die(`Give the assessment file: ${cmd} assessment.json`);
  let j; try { j = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { die(`${file}: ${e.message}`); }
  if (j.schema !== core.SCHEMA) die(t('badfile'));
  const a = core.clean(data, j);
  if (!a.entity.role || !a.entity.level) die(t('pick'));
  return a;
}
function sayScope(e) {
  const c = core.counts(data, e.level);
  for (const s of core.sides(e.role)) console.log(`${t(`side_${s}`)}: ${c[s].must} ${t('must')}${c[s].optional ? `, ${c[s].optional} ${t('optional')}` : ''}`);
  if (e.role === 'T') console.log(`${t('side_P')}: ${c.P.must} ${t('must')}`);
  console.log(`${t('same')}\n${t('fits_e')}`);
}
function write(f, content) {
  if (existsSync(f)) die(`${f} is already there. Choose another name with --out.`);
  writeFileSync(f, content); console.log(`wrote ${f}`);
}

const commands = {
  help() {
    console.log(`Saudi Cloud Cybersecurity Controls, CCC-2:2024

  scope  --role customer --data confidential   how many requirements bind you
  list   [--role provider] [--data public]     the requirements
  show   2-2                                   one topic, both sides, with evidence
  init   assessment.json --role customer --data confidential --name "..."
  report assessment.json                       the result and what is still open
  ask    assessment.json                       Word questions for your provider
  dates  assessment.json --start 2027-01-03 [--out dates.ics]
  serve                                        the tool on this computer
  mcp                                          the MCP server, over standard input and output

--role is provider, customer or both. --data is top-secret, secret, confidential or public.
Add --ar for Arabic. The page and the command line read the same assessment file.`);
  },
  scope() { if (!role || !level) die('Give --role and --data. Run it without a command to see an example.'); sayScope({ role, level }); },
  list() {
    for (const u of core.units(data)) {
      if (role && !core.sides(role).includes(u.side)) continue;
      const s = core.status(u, level);
      console.log(`${u.id.padEnd(13)}${s ? `[${t(s)}] ` : ''}${u[lang]}`);
    }
  },
  show() {
    const s = data.subdomains.find((x) => x.id === file) || die(`No topic ${file || ''}. Topics run from 1-1 to 4-1.`);
    console.log(`${s.id} ${s[lang]}\n${s[`goal_${lang}`]}`);
    for (const side of core.SIDES) {
      const us = core.units(data).filter((u) => u.sub === s && u.side === side);
      if (us.length) console.log(`\n${t(`side_${side}`)}`);
      for (const u of us) console.log(`  ${u.id}  ${u[lang]} (${t('page', { n: u[`page_${lang}`] })})`);
    }
    console.log(`\n${t('evidence')}`); for (const x of s.evidence) console.log(`  ${x[lang]}`);
    console.log(`\n${t('ours')}`);
  },
  init() {
    if (!role || !level) die('Give --role and --data. Run it without a command to see an example.');
    const text = (v) => (typeof v === 'string' ? v : '');
    const a = core.clean(data, { entity: { role, level, name: text(o.name), provider: text(o.provider) } });
    write(file || 'assessment.json', `${JSON.stringify(a, null, 1)}\n`); sayScope(a.entity);
  },
  report() {
    const a = load(); const e = core.evaluate(data, a);
    if (a.entity.name) console.log(a.entity.name);
    for (const [s, m] of Object.entries(e.sides)) {
      console.log(`\n${m.percent ?? 0}% ${t(`met_${s}`)}`);
      for (const k of ['done', 'partial', 'missing', 'na', 'open']) console.log(`  ${t(`st_${k}`)}: ${m.counts[k]}`);
    }
    if (e.provider) {
      const g = core.providerGaps(data, a);
      console.log(`\n${t('ask_n', { n: e.provider.counts.done, m: e.provider.total })}`);
      for (const u of [...g.missing, ...g.partial]) console.log(`  ${u.id}  ${t(`an_${a.asks[u.id].status}`)}  ${u[lang]}`);
    }
  },
  ask() { const a = load(); write(typeof o.out === 'string' ? o.out : askName(lang), ask(data, a, lang, t(`lv_${a.entity.level}`))); },
  dates() {
    const a = load(); const list = core.calendar(data, a, o.start || a.start || today());
    if (typeof o.out === 'string') return write(o.out, core.ics(list, words(), lang));
    for (const e of list) console.log(`${e.date}  ${e.unit.id.padEnd(12)}${t(e.part ? `cal_${e.part}` : e.unit.sub.id === '2-10' ? 'cal_test' : 'cal_scan')}`);
    console.log(`\n${t('dates_p')}`);
  },
  serve() {
    const docs = join(root, 'docs'); const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.gif': 'image/gif' };
    const s = createServer((q, r) => {
      let p; try { p = normalize(join(docs, decodeURIComponent(q.url.split('?')[0]))); } catch { r.writeHead(400); return r.end(); }
      if (p !== docs && !p.startsWith(docs.endsWith(sep) ? docs : docs + sep)) { r.writeHead(404); return r.end(); }
      if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
      if (!existsSync(p)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': types[extname(p)] || 'text/plain' }); createReadStream(p).pipe(r);
    });
    s.on('error', (e) => die(e.message));
    s.listen(Number(process.env.PORT) || 8080, '127.0.0.1', () => console.log(`http://127.0.0.1:${s.address().port}/  (Ctrl+C stops it)`));
  },
  mcp: () => serveMcp(data),
};
if (!Object.hasOwn(commands, cmd)) die(`Unknown command: ${cmd}. Run it without a command to see the list.`);
await commands[cmd]();
