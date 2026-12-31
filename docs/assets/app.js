import bundle from '../data/bundle.js';
import * as core from './core.js';
import { ask, askName } from './ask.js';

const { data, ui } = bundle;
const KEY = 'ccc:v1';
const root = document.documentElement;
const $ = (s, from = document) => from.querySelector(s);
const $$ = (s, from = document) => [...from.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window: the page works, it just forgets */ } } };

const TABS = ['list', 'ask', 'dates', 'report', 'sources'];
const UP = 'https://cdn.nca.gov.sa/api/files/public/upload/';
const LINKS = { src_ar: `${UP}bd85b958-45a7-4b65-8eb1-cc1361c91233_CCC-2-2024-.pdf`, src_en: `${UP}6d5408a3-d8e6-4e96-963b-2c7198e5b7c2_CCC-2-2024-EN-.pdf`, src_page: 'https://nca.gov.sa/ar/regulatory-documents/controls-list/ccc/', src_fine: 'https://nca.gov.sa/ar/news/cybersecurity-violations/' };
const FINES = [['15,000', '60,000'], ['30,000', '100,000'], ['200,000', '1,000,000'], ['1,000,000', '5,000,000']];

let a = core.emptyAssessment();
try { a = core.clean(data, JSON.parse(store.get(KEY))); } catch { /* a damaged save starts empty */ }
const want = new URLSearchParams(location.search).get('lang');
let lang = want === 'en' || want === 'ar' ? want : store.get('ccc:lang') === 'en' ? 'en' : 'ar';
let tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'list';
let show = 'must';
let query = '';
const opened = { list: new Set(), ask: new Set() };

const all = core.units(data);
const t = (k, v = {}) => ui[k][lang].replace(/\{(\w+)\}/g, (_, x) => v[x]);
// Control numbers read left to right, also inside an Arabic sentence.
const ids = (s) => esc(s).replace(/\d+(?:-(?:\d+|[PT]))+/g, '<span class="num">$&</span>');
const num = (s) => `<span class="num">${esc(s)}</span>`;
const role = () => a.entity.role;
const level = () => a.entity.level;
const ready = () => role() && level();
const mode = () => (tab === 'ask' ? 'ask' : 'list');
const book = () => (mode() === 'ask' ? a.asks : a.units);
const st = (id, from = a.units) => (from[id] || {}).status;
const save = () => store.set(KEY, JSON.stringify(a));
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(lang === 'ar' ? 'ar-u-ca-gregory-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const sub = (id) => data.subdomains.find((s) => s.id === id);

// Arabic counts: 3 to 10 take the plural, 11 to 99 the accusative, 100 and up start again.
function word(n) {
  if (lang === 'en') return `mandatory ${n === 1 ? 'requirement' : 'requirements'}`;
  const r = n % 100;
  return r >= 3 && r <= 10 ? 'متطلبات ملزمة' : r >= 11 ? 'متطلبا ملزما' : 'متطلب ملزم';
}

function flash(text) {
  const f = $('#flash'); f.textContent = text; f.classList.add('on');
  clearTimeout(flash.t); flash.t = setTimeout(() => f.classList.remove('on'), 2400);
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const l = Object.assign(document.createElement('a'), { href: url, download: name });
  l.click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function chrome() {
  root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t('title');
  for (const [id, k] of [['t-title', 'title'], ['t-edition', 'edition'], ['ask', 'ask_h'], ['lead', 'lead'], ['l-role', 'role'], ['l-level', 'level'], ['skip', 'skip'], ['f-1', 'indep'], ['f-2', 'private'], ['f-code', 'code']]) $(`#${id}`).textContent = t(k);
  $('#lang').textContent = lang === 'ar' ? 'English' : 'العربية';
  $('#lang').lang = lang === 'ar' ? 'en' : 'ar';
  $('#theme').setAttribute('aria-label', t('theme'));
  const radio = (name, v, k, on) => `<label><input type="radio" name="${name}" value="${v}" ${on ? 'checked' : ''}><span>${t(k)}</span></label>`;
  $('#role').innerHTML = ['P', 'T', 'both'].map((v) => radio('role', v, `role_${v}`, role() === v)).join('');
  $('#level').innerHTML = [1, 2, 3, 4].map((v) => radio('level', v, `lv_${v}`, level() === v)).join('');
  $('#tabs').setAttribute('aria-label', t('tabs'));
  $('#tabs').innerHTML = TABS.map((k) => `<button type="button" role="tab" id="tab-${k}" data-tab="${k}" aria-controls="main" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}">${t(`t_${k}`)}</button>`).join('');
}

function answer() {
  if (!ready()) { $('#answer').innerHTML = `<p>${t('pick')}</p>`; return; }
  const c = core.counts(data, level());
  const mine = core.sides(role());
  const parts = (side) => { const b = core.binding(data, side, level()); const s = b.filter((u) => u.parent).length; return t(side === 'P' ? 'made' : 'made_T', { s, m: b.length - s }); };
  $('#answer').innerHTML = `<div class="totals">${mine.map((s) => `<p class="count side-${s}"><b>${c[s].must}</b><span>${word(c[s].must)}${mine.length > 1 ? `<small>${t(`side_${s}`)}</small>` : ''}</span></p>`).join('')}</div>`
    + (mine.length === 1 ? `<p>${parts(mine[0])}</p>` : '')
    + (role() === 'T' ? `<p>${t('and_P', { n: c.P.must, w: word(c.P.must) })}</p>` : '')
    + `<p>${level() < 4 ? t('same') : mine.length === 1 ? t('lighter', { o: c[mine[0]].optional }) : t('same')}</p>`
    + `<details class="fits"><summary>${t('fits')}</summary>${mine.map((s) => `<p>${t(`fits_${s}`)}</p>`).join('')}<p>${t('fits_e')}</p></details>`;
}

/* the board: every topic once, the provider's requirements on one side of its name and the customer's on the other */
function block(u) {
  const own = core.sides(role()).includes(u.side);
  const from = own ? a.units : a.asks;
  const s = core.status(u, level()) || 'must';
  return `<i class="${s === 'none' ? 'none' : st(u.id, from) || s}"></i>`;
}
function board() {
  const c = core.counts(data, level());
  const mine = core.sides(role());
  $('#board').dataset.role = role();
  $('#board').innerHTML = `<div class="heads">${core.SIDES.map((s) => `<p class="side-${s}"><b>${t(`side_${s}`)}</b>${level() ? num(c[s].must) : ''}</p>`).join('')}</div>`
    + data.domains.map((d) => `<div class="group">${data.subdomains.filter((s) => s.domain === d.id).map((s) => {
      const us = all.filter((u) => u.sub === s);
      const left = us.filter((u) => mine.includes(u.side) && core.status(u, level()) === 'must' && !['done', 'na'].includes(st(u.id))).length;
      return `<button type="button" class="line" data-go="${s.id}" aria-label="${s.id} ${esc(s[lang])}${left ? `${lang === 'ar' ? '،' : ','} ${t('left')} ${left}` : ''}"><span class="blocks side-P">${us.filter((u) => u.side === 'P').map(block).join('')}</span><span class="name">${s[`short_${lang}`]}</span><span class="blocks side-T">${us.filter((u) => u.side === 'T').map(block).join('')}</span></button>`;
    }).join('')}</div>`).join('')
    + `<ul class="key">${['must', ...(level() === 4 ? ['optional'] : []), 'done', 'partial', 'missing'].map((k) => `<li><span class="blocks"><i class="${k}"></i></span>${t(`k_${k}`)}</li>`).join('')}</ul>`;
}

/* the list, used for the entity's own results and for the provider's answers */
const listSides = () => (mode() === 'ask' ? ['P'] : role() ? core.sides(role()) : core.SIDES);
function visible(s) {
  const hit = query ? new Set(core.search(data, query)) : null;
  return all.filter((u) => {
    if (u.sub !== s || !listSides().includes(u.side) || (hit && !hit.has(u.id))) return false;
    if (show === 'all' || !level()) return true;
    if (core.status(u, level()) !== 'must') return false;
    return show === 'must' || !(mode() === 'ask' ? st(u.id, a.asks) : ['done', 'na'].includes(st(u.id)));
  });
}
function progress(s) {
  const must = all.filter((u) => u.sub === s && listSides().includes(u.side) && core.status(u, level()) === 'must');
  if (!must.length) return '<small></small>';
  const n = must.filter((u) => st(u.id, book()) === 'done').length;
  return `<small class="${n === must.length ? 'full' : ''}">${t(mode() === 'ask' ? 'ans_n' : 'done_n', { n, m: must.length })}</small>`;
}
function unit(u) {
  const isAsk = mode() === 'ask'; const v = book()[u.id] || {}; const s = core.status(u, level());
  const field = (f, label, max) => `<label>${label}<input data-f="${f}" data-u="${u.id}" value="${esc(v[f])}" maxlength="${max}"></label>`;
  return `<div class="ctl side-${u.side}" id="c-${u.id}"><div class="t">${num(u.id)}<p>${u[lang]}</p><small>${s ? `<span class="${s === 'must' ? 'm' : ''}">${t(s)}</span>` : ''}<span>${t('page', { n: lang === 'ar' ? u.page_ar : u.page_en })}</span>${u.ecc.length ? `<span>${ids(t('ecc', { n: u.ecc.join(' ') }))}</span>` : ''}</small></div>`
    + (ready() ? `<div class="set" role="group" aria-label="${u.id}">${core.STATUSES.map((x) => `<button type="button" data-set="${u.id}" data-v="${x}" aria-pressed="${v.status === x}">${t(`${isAsk ? 'an' : 'st'}_${x}`)}</button>`).join('')}</div>`
      + `<div class="note ${isAsk ? 'one' : ''}">${isAsk ? field('note', t('note'), 2000) : field('owner', t('owner'), 200) + field('evidence', t('ev_field'), 2000)}</div>` : '') + '</div>';
}
function topic(s) {
  const us = visible(s); const two = listSides().length > 1;
  return `<div class="inside"><p class="say">${s[`goal_${lang}`]}</p>`
    + core.SIDES.map((side) => { const list = us.filter((u) => u.side === side); return list.length ? `${two ? `<h4 class="who side-${side}">${t(`side_${side}`)}</h4>` : ''}${list.map(unit).join('')}` : ''; }).join('')
    + (mode() === 'ask' ? '' : `<div class="help"><h4>${t('evidence')}</h4><ul>${s.evidence.map((x) => `<li>${x[lang]}</li>`).join('')}</ul><p>${t('ours')}</p></div>`) + '</div>';
}
function rows() {
  const open = opened[mode()];
  $('#rows').innerHTML = data.domains.map((d) => {
    const list = data.subdomains.filter((s) => s.domain === d.id && visible(s).length);
    return list.length ? `<h3 class="dom">${d[lang]}</h3>${list.map((s) => `<details class="topic" id="s-${s.id}" data-s="${s.id}" ${open.has(s.id) ? 'open' : ''}><summary>${num(s.id)}<b>${s[lang]}</b>${progress(s)}</summary>${open.has(s.id) ? topic(s) : ''}</details>`).join('')}` : '';
  }).join('') || `<p class="say">${t('nothing')}</p>`;
}
const bar = (m) => `<div class="bar" aria-hidden="true">${[['', m.counts.done], ['p', m.counts.partial], ['m', m.counts.missing], ['n', m.counts.na]].map(([k, n]) => `<i class="${k}" data-w="${(n / m.total) * 100}"></i>`).join('')}</div>`;
const tally = (m, k) => `<dl>${['done', 'partial', 'missing', 'na', 'open'].map((x) => `<dt>${t(`${k}_${x}`)}</dt><dd>${m.counts[x]}</dd>`).join('')}</dl>`;
function side() {
  const box = $('#side');
  if (!ready()) { box.innerHTML = `<p>${t('pick')}</p>`; return; }
  const e = core.evaluate(data, a);
  if (mode() === 'ask') box.innerHTML = `<p class="big side-P">${e.provider.counts.done}<small>/${e.provider.total}</small></p><p>${t('ask_n', { n: e.provider.counts.done, m: e.provider.total })}</p>${bar(e.provider)}${tally(e.provider, 'an')}`;
  else {
    const left = data.subdomains.filter((s) => core.mine(data, a).some((u) => u.sub === s && !['done', 'na'].includes(st(u.id)))).slice(0, 4);
    box.innerHTML = Object.entries(e.sides).map(([s, m]) => `<div class="side-${s}"><p class="big">${m.percent ?? 0}%</p><p>${t(`met_${s}`)}</p>${bar(m)}${tally(m, 'st')}</div>`).join('') + `<p>${t('counted')}</p>`
      + `<div class="first"><h3>${left.length ? t('first') : ''}</h3>${left.length ? `<ul>${left.map((s) => `<li><a href="#s-${s.id}" data-go="${s.id}">${num(s.id)}<span>${s[lang]}</span></a></li>`).join('')}</ul>` : `<p>${t('all_met')}</p>`}</div>`;
  }
  widths(box);
}
const widths = (box) => $$('[data-w]', box).forEach((i) => i.style.setProperty('width', `${i.dataset.w}%`));
const finder = () => `<div class="find"><input type="search" id="q" value="${esc(query)}" placeholder="${t('search')}" aria-label="${t('search')}"><div class="pick" role="group" aria-label="${t('filter')}">${['must', 'open', 'all'].map((k) => `<button type="button" data-show="${k}" aria-pressed="${show === k}">${t(`f_${k}`)}</button>`).join('')}</div></div>`;
const text = (id, k, v) => `<label class="field">${t(k)}<input id="${id}" value="${esc(v)}" maxlength="200" autocomplete="off"></label>`;

const VIEWS = {
  list() { $('#main').innerHTML = `<div class="work"><div>${finder()}<div id="rows"></div></div><aside class="side" id="side"></aside></div>`; rows(); side(); },
  ask() {
    if (role() === 'P') {
      $('#main').innerHTML = `<h2>${t('own_t')}</h2><p class="say">${t('own_p')}</p>${text('provider', 'entity', a.entity.provider)}${level() ? `<button type="button" class="btn" data-do="ask">${t('own_b')}</button>` : `<p>${t('pick')}</p>`}`;
      return;
    }
    $('#main').innerHTML = `<h2>${t('ask_t')}</h2><p class="say">${t('ask_p')} ${ids(t('ask_why'))}</p>${ready() ? `<div class="pair">${text('entity', 'entity', a.entity.name)}${text('provider', 'provider', a.entity.provider)}<button type="button" class="btn" data-do="ask">${t('form')}</button></div><div class="work"><div>${finder()}<div id="rows"></div></div><aside class="side" id="side"></aside></div>` : `<p class="field">${t('pick')}</p>`}`;
    if (ready()) { rows(); side(); }
  },
  dates() {
    const start = a.start || today();
    const list = ready() ? core.calendar(data, a, start) : [];
    const again = ready() ? core.periodic(data, a) : [];
    const title = (e) => t(e.part ? `cal_${e.part}` : e.unit.sub.id === '2-10' ? 'cal_test' : 'cal_scan');
    $('#main').innerHTML = `<h2>${t('dates_t')}</h2><p class="say">${t('dates_p')}</p>`
      + (ready() ? `<div class="pair"><label class="field">${t('start')}<input type="date" id="start" value="${start}"></label>${list.length ? `<button type="button" class="btn" data-do="ics">${t('ics')}</button>` : ''}</div>`
        + `<table class="cal"><thead><tr><th scope="col">${t('c_when')}</th><th scope="col">${t('c_task')}</th><th scope="col">${t('c_every')}</th></tr></thead><tbody>${list.map((e, i) => `<tr class="side-${e.unit.side}"><th scope="row">${list[i - 1]?.date === e.date ? '' : day(e.date)}</th><td>${title(e)} ${num(e.unit.id)}</td><td>${t(`e_${e.every}`)}</td></tr>`).join('')}</tbody></table>`
        + (again.length ? `<h2 class="next">${t('per_t')}</h2><p class="say">${t('per_p')}</p><ul class="again">${again.map((u) => `<li class="side-${u.side}">${num(u.id)}<span>${u[lang]}</span></li>`).join('')}</ul>` : '') : `<p class="field">${t('pick')}</p>`);
  },
  report() {
    const e = core.evaluate(data, a);
    const fact = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
    const list = ready() ? core.mine(data, a) : [];
    const gaps = ready() && role() !== 'P' ? core.providerGaps(data, a) : null;
    const short = gaps ? [...gaps.missing, ...gaps.partial] : [];
    const head = (ks) => `<thead><tr>${ks.map((k) => `<th scope="col">${t(k)}</th>`).join('')}</tr></thead>`;
    $('#main').innerHTML = `<div class="row"><button type="button" class="btn" data-do="print">${t('print')}</button><button type="button" class="btn alt" data-do="save">${t('save')}</button><button type="button" class="btn alt" data-do="open">${t('open')}</button><button type="button" class="btn alt" data-do="csv">${t('csv')}</button><button type="button" class="btn bad" data-do="clear">${t('clear')}</button><input type="file" id="file" accept=".json,application/json" hidden></div>`
      + `<div class="paper"><h2>${t('rep_t')}</h2><p class="say">${t('edition')}</p><div class="facts">${fact(t('rep_for'), esc(role() === 'P' ? a.entity.provider : a.entity.name) || t('rep_unset'))}${role() === 'T' ? fact(t('side_P'), esc(a.entity.provider) || t('rep_unset')) : ''}${fact(t('rep_role'), role() ? t(`r_${role()}`) : t('rep_unset'))}${fact(t('rep_level'), level() ? t(`lv_${level()}`) : t('rep_unset'))}${fact(t('rep_date'), day(today()))}</div>`
      + (ready() ? `<div class="scores">${Object.entries(e.sides).map(([s, m]) => `<div class="side-${s}"><p class="big">${m.percent ?? 0}%</p><p>${t(`met_${s}`)}</p>${bar(m)}</div>`).join('')}</div>` : '')
      + (list.length ? `<table class="rep">${head(['c_control', 'c_text', 'c_status', 'c_owner', 'c_evidence'])}<tbody>${list.map((u) => { const v = a.units[u.id] || {}; return `<tr><th scope="row">${num(u.id)}</th><td>${u[lang]}</td><td class="s-${v.status || 'open'}">${t(`st_${v.status || 'open'}`)}</td><td>${esc(v.owner)}</td><td>${esc(v.evidence)}</td></tr>`; }).join('')}</tbody></table>` : `<p>${t('pick')}</p>`)
      + (gaps ? `<h3 class="next">${t('gap_t')}</h3>${short.length ? `<table class="rep four">${head(['c_control', 'c_text', 'c_answer', 'c_note'])}<tbody>${short.map((u) => { const v = a.asks[u.id]; return `<tr><th scope="row">${num(u.id)}</th><td>${u[lang]}</td><td class="s-${v.status}">${t(`an_${v.status}`)}</td><td>${esc(v.note)}</td></tr>`; }).join('')}</tbody></table>` : `<p>${t('gap_no')}</p>`}${gaps.open.length ? `<p class="say">${t('gap_open', { n: gaps.open.length })}</p>` : ''}` : '')
      + `<p class="say last">${t('counted')} ${t('indep')}</p></div>`;
    widths($('#main'));
  },
  sources() {
    $('#main').innerHTML = `<div class="src"><section><h2>${t('src_t')}</h2><p class="say">${t('src_p')}</p><ul>${Object.entries(LINKS).map(([k, u]) => `<li><a href="${u}">${t(k)}</a></li>`).join('')}</ul></section>`
      + `<section><h3>${t('dif_t')}</h3><ul class="say">${['dif_1', 'dif_2', 'dif_3'].map((k) => `<li>${ids(t(k))}</li>`).join('')}</ul></section>`
      + `<section><h3>${t('fine_t')}</h3><p class="say">${t('fine_p')}</p><table class="fine"><thead><tr><th scope="col">${t('fine_size')}</th><th scope="col">${t('fine_from')}</th><th scope="col">${t('fine_to')}</th></tr></thead><tbody>${FINES.map(([x, y], i) => `<tr><th scope="row">${t(`size_${i + 1}`)}</th><td>${num(x)}</td><td>${num(y)}</td></tr>`).join('')}</tbody></table><p class="say">${t('fine_unit')}</p></section></div>`;
  },
};

function refresh() { answer(); board(); }
function view(k, move) {
  tab = k;
  $$('#tabs button').forEach((b) => { const on = b.dataset.tab === k; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  VIEWS[k]();
  if (move) { history.replaceState(null, '', `#${k}`); if ($('#tabs').getBoundingClientRect().top <= 0) scrollTo({ top: $('#main').getBoundingClientRect().top + scrollY - $('#tabs').offsetHeight }); }
}
function redraw(id, sel) {
  board(); side();
  const s = all.find((u) => u.id === id).sub; const box = $(`#s-${s.id}`);
  if (!visible(s).length) { rows(); ($('.topic summary') || $('#q')).focus({ preventScroll: true }); return; }
  $('summary small', box).outerHTML = progress(s);
  $('.inside', box).outerHTML = topic(s);
  ($(sel, box) || $('summary', box)).focus({ preventScroll: true });
}
function go(id) {
  const s = sub(id);
  tab = tab === 'ask' && ready() && role() !== 'P' && all.some((u) => u.sub === s && u.side === 'P') ? 'ask' : 'list';
  query = ''; opened[mode()].add(id);
  if (!visible(s).length) show = 'all';
  // A topic with nothing for this role has no row, so there is nowhere to go.
  if (!visible(s).length) { show = 'must'; if (role() !== 'T' || !ready()) return; tab = 'ask'; opened.ask.add(id); if (!visible(s).length) show = 'all'; }
  view(tab); history.replaceState(null, '', `#${tab}`);
  $$('.line').forEach((c) => c.setAttribute('aria-current', c.dataset.go === id));
  const box = $(`#s-${id}`);
  box.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $('summary', box).focus({ preventScroll: true });
}

const DO = {
  print: () => print(),
  save() { download('ccc-assessment.json', JSON.stringify(a, null, 1), 'application/json'); flash(t('saved')); },
  open: () => $('#file').click(),
  csv() { download('ccc-register.csv', core.csv(data, a, lang, Object.fromEntries(Object.keys(ui).map((k) => [k, ui[k][lang]]))), 'text/csv'); flash(t('saved')); },
  ics() { download('ccc-dates.ics', core.ics(core.calendar(data, a, a.start || today()), Object.fromEntries(Object.keys(ui).map((k) => [k, ui[k][lang]])), lang), 'text/calendar'); flash(t('saved')); },
  ask() {
    // A provider hands over its results only: owners and the places of evidence stay inside.
    const from = role() === 'P' ? { ...a, asks: Object.fromEntries(Object.entries(a.units).filter(([, v]) => v.status).map(([k, v]) => [k, { status: v.status }])) } : a;
    download(askName(lang), ask(data, from, lang, t(`lv_${level()}`)), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); flash(t('saved'));
  },
  clear() { if (confirm(t('sure'))) { a = core.emptyAssessment(); opened.list.clear(); opened.ask.clear(); save(); chrome(); refresh(); view(tab); flash(t('cleared')); } },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('button, a[data-go]');
  if (!b) return;
  const d = b.dataset;
  if (d.tab) view(d.tab, true);
  else if (d.go) { e.preventDefault(); go(d.go); }
  else if (d.set) {
    const from = book(); const c = from[d.set] || (from[d.set] = {});
    if (c.status === d.v) delete c.status; else c.status = d.v;
    if (!Object.keys(c).length) delete from[d.set];
    save(); redraw(d.set, `[data-set="${d.set}"][data-v="${d.v}"]`);
  } else if (d.show) { show = d.show; view(tab); $(`[data-show="${show}"]`).focus({ preventScroll: true }); }
  else if (d.do) DO[d.do]();
  else if (b.id === 'lang') { lang = lang === 'ar' ? 'en' : 'ar'; store.set('ccc:lang', lang); chrome(); refresh(); view(tab); }
  else if (b.id === 'theme') { const now = root.dataset.theme === 'dark' ? 'light' : 'dark'; root.dataset.theme = now; store.set('ccc:theme', now); }
});
document.addEventListener('toggle', (e) => {
  const box = e.target;
  if (!box.matches?.('.topic')) return;
  const open = opened[mode()];
  if (box.open) { open.add(box.dataset.s); if (!$('.inside', box)) box.insertAdjacentHTML('beforeend', topic(sub(box.dataset.s))); } else open.delete(box.dataset.s);
}, true);
document.addEventListener('input', (e) => {
  const x = e.target; const d = x.dataset;
  if (x.id === 'q') { query = x.value; rows(); }
  else if (x.id === 'entity') { a.entity.name = x.value; save(); }
  else if (x.id === 'provider') { a.entity.provider = x.value; save(); }
  else if (d.f) {
    const from = book(); const c = from[d.u] || (from[d.u] = {});
    if (x.value.trim()) c[d.f] = x.value; else delete c[d.f];
    if (!Object.keys(c).length) delete from[d.u];
    save();
  }
});
document.addEventListener('change', async (e) => {
  const x = e.target;
  if (x.name === 'role') { a.entity.role = x.value; save(); refresh(); view(tab); }
  else if (x.name === 'level') { a.entity.level = Number(x.value); save(); refresh(); view(tab); }
  else if (x.id === 'start' && x.value) { a.start = x.value; save(); view('dates'); $('#start').focus(); }
  else if (x.id === 'file' && x.files[0]) {
    try {
      const j = JSON.parse(await x.files[0].text());
      if (j.schema !== core.SCHEMA) throw new Error('schema');
      a = core.clean(data, j); save(); chrome(); refresh(); view(tab); flash(t('opened'));
    } catch { flash(t('badfile')); }
  }
});
document.addEventListener('keydown', (e) => {
  if (!e.target.matches?.('[role=tab]') || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const step = (e.key === 'ArrowLeft') === (lang === 'ar') ? 1 : -1;
  const i = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (TABS.indexOf(tab) + step + TABS.length) % TABS.length;
  view(TABS[i], true); $(`#tab-${TABS[i]}`).focus();
});

const theme = store.get('ccc:theme');
root.dataset.theme = theme === 'dark' || theme === 'light' ? theme : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
chrome(); refresh(); view(tab);
