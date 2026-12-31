// Scope, scoring, dates and gaps. No DOM and no files, so the page, the command line and the MCP server share it.

export const SCHEMA = 'ccc-assessment/1';
export const STATUSES = ['done', 'partial', 'missing', 'na'];
export const SIDES = ['P', 'T'];
const VALUE = { done: 1, partial: 0.5, missing: 0 };

// What gets a result: every subcontrol, and every main control that has none.
const cache = new WeakMap();
export function units(data) {
  if (!cache.has(data)) {
    cache.set(data, data.subdomains.flatMap((sub) => sub.controls.flatMap((c) => (c.items || [c]).map((u) => ({
      id: u.id, ar: u.ar, en: u.en, public: u.public, months: u.months, periodic: u.periodic === true,
      side: c.side, page_ar: c.page_ar, page_en: c.page_en, ecc: c.ecc, sub, parent: c.items ? c : null,
    })))));
  }
  return cache.get(data);
}

export const sides = (role) => (role === 'both' ? SIDES : role === 'P' || role === 'T' ? [role] : []);

// Levels 1 to 3 are identical in the two annexes. Only level 4, public data, lets some units go.
export const status = (u, level) => (!level ? null : level < 4 ? 'must' : u.public);

export function counts(data, level) {
  return Object.fromEntries(SIDES.map((side) => {
    const n = { must: 0, optional: 0, none: 0 };
    for (const u of units(data)) if (u.side === side) n[status(u, level) || 'must'] += 1;
    return [side, n];
  }));
}

export function emptyAssessment() {
  return { schema: SCHEMA, entity: { name: '', provider: '', role: '', level: 0 }, start: '', units: {}, asks: {} };
}

// Reads a saved file and keeps only what belongs to it.
export function clean(data, input) {
  const out = emptyAssessment();
  if (!input || typeof input !== 'object') return out;
  const e = input.entity || {};
  for (const k of ['name', 'provider']) out.entity[k] = String(e[k] || '').slice(0, 200);
  if (['P', 'T', 'both'].includes(e.role)) out.entity.role = e.role;
  if ([1, 2, 3, 4].includes(Number(e.level))) out.entity.level = Number(e.level);
  if (/^\d{4}-\d{2}-\d{2}$/.test(input.start || '')) out.start = input.start;
  const take = (from, id, fields) => {
    const v = (from || {})[id];
    if (!v || typeof v !== 'object') return null;
    const keep = {};
    if (STATUSES.includes(v.status)) keep.status = v.status;
    for (const k of fields) if (typeof v[k] === 'string' && v[k].trim()) keep[k] = v[k].slice(0, 2000);
    return Object.keys(keep).length ? keep : null;
  };
  for (const u of units(data)) {
    const own = take(input.units, u.id, ['owner', 'evidence']); if (own) out.units[u.id] = own;
    const ask = u.side === 'P' && take(input.asks, u.id, ['note']); if (ask) out.asks[u.id] = ask;
  }
  return out;
}

export function score(list, answers) {
  const n = { done: 0, partial: 0, missing: 0, na: 0, open: 0 };
  let sum = 0;
  for (const u of list) {
    const st = (answers[u.id] || {}).status;
    n[st || 'open'] += 1;
    if (st && st !== 'na') sum += VALUE[st];
  }
  // An unanswered unit counts as not met. Leaving it out would show a high figure on the first answer.
  const base = list.length - n.na;
  return { total: list.length, base, counts: n, percent: base ? Math.floor((sum / base) * 1000) / 10 : null };
}

export const binding = (data, side, level) => units(data).filter((u) => u.side === side && status(u, level) === 'must');
export const mine = (data, a) => sides(a.entity.role).flatMap((side) => binding(data, side, a.entity.level));

export function evaluate(data, a) {
  const { role, level } = a.entity;
  return {
    role, level,
    sides: Object.fromEntries(sides(role).map((side) => [side, score(binding(data, side, level), a.units)])),
    provider: role === 'P' ? null : score(binding(data, 'P', level), a.asks),
  };
}

// What the provider did not confirm in full. Unanswered questions are kept apart from refusals.
export function providerGaps(data, a) {
  const list = binding(data, 'P', a.entity.level);
  const pick = (f) => list.filter((u) => f((a.asks[u.id] || {}).status));
  return { missing: pick((s) => s === 'missing'), partial: pick((s) => s === 'partial'), open: pick((s) => !s) };
}

/* dates */
const iso = (d) => d.toISOString().slice(0, 10);
export function addMonths(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))));
}
// The document says "at least every", so a date on the weekend moves back to Thursday, never forward.
export function workday(day) {
  const d = new Date(`${day}T00:00:00Z`);
  const back = { 5: 1, 6: 2 }[d.getUTCDay()] || 0;
  d.setUTCDate(d.getUTCDate() - back);
  return iso(d);
}

// One year of the tasks whose interval the document states. 2-9-P-1-1 states two: external parts, then internal.
export function calendar(data, a, start) {
  const out = [];
  for (const u of mine(data, a)) {
    (u.months || []).forEach((every, i) => {
      const part = u.months.length > 1 ? ['external', 'internal'][i] : null;
      for (let n = every; n <= 12; n += every) out.push({ date: workday(addMonths(start, n)), unit: u, every, part });
    });
  }
  return out.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
}
export const periodic = (data, a) => mine(data, a).filter((u) => u.periodic);

const ics1 = (s) => String(s).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
function foldLine(line) {
  // Lines of a calendar file hold 75 bytes, and Arabic letters take two.
  const out = []; let cur = ''; let n = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (n + b > 73) { out.push(cur); cur = ' '; n = 1; }
    cur += ch; n += b;
  }
  return [...out, cur].join('\r\n');
}
export function ics(events, words, lang, now = new Date()) {
  const stamp = `${now.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SiteQ8//Saudi-Cloud-Controls//EN', 'CALSCALE:GREGORIAN'];
  for (const e of events) {
    const day = e.date.replace(/-/g, '');
    const next = new Date(`${e.date}T00:00:00Z`); next.setUTCDate(next.getUTCDate() + 1);
    const title = words[e.part ? `cal_${e.part}` : e.unit.sub.id === '2-10' ? 'cal_test' : 'cal_scan'];
    lines.push('BEGIN:VEVENT', `UID:${e.unit.id}-${e.every}-${day}@ccc-2-2024`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${iso(next).replace(/-/g, '')}`,
      `SUMMARY:${ics1(`${title} (${e.unit.id})`)}`, `DESCRIPTION:${ics1(e.unit[lang])}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  return `${[...lines, 'END:VCALENDAR'].map(foldLine).join('\r\n')}\r\n`;
}

const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
export function csv(data, a, lang, w) {
  const { role, level } = a.entity;
  const rows = [[w.c_control, w.c_side, w.c_topic, w.c_text, w.c_page, w.c_must, w.c_status, w.c_owner, w.c_evidence, ...(role === 'P' ? [] : [w.c_answer, w.c_note])]];
  for (const u of units(data).filter((x) => role !== 'P' || x.side === 'P')) {
    const v = a.units[u.id] || {}; const q = a.asks[u.id] || {}; const st = status(u, level);
    // The customer's own columns stay empty on the provider's lines unless the entity is both.
    const own = sides(role).includes(u.side) || !role;
    rows.push([`\u200e${u.id}`, w[`side_${u.side}`], u.sub[lang], u[lang], lang === 'ar' ? u.page_ar : u.page_en, st ? w[st] : '', own ? w[`st_${v.status || 'open'}`] : '', v.owner, v.evidence,
      ...(role === 'P' ? [] : [u.side === 'P' ? w[`an_${q.status || 'open'}`] : '', q.note])]);
  }
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export const fold = (s) => String(s || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
export function search(data, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return units(data).filter((u) => {
    const hay = fold([u.id, u.ar, u.en, u.sub.ar, u.sub.en].join(' '));
    return words.every((x) => hay.includes(x));
  }).map((u) => u.id);
}
