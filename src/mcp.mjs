// A read-only MCP server over standard input and output. It answers from the bundled data and opens no connection.
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import * as core from './core.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const NOTE = 'Independent summary of CCC-2:2024. The Arabic document of the National Cybersecurity Authority is the text that counts. The evidence is a suggestion of this toolkit. P marks the cloud provider and T the customer.';
const str = (description) => ({ type: 'string', description });
const ROLE = { type: 'string', enum: ['P', 'T', 'both'], description: 'P for the cloud provider, T for the customer, or both' };
const LEVEL = { type: 'integer', enum: [1, 2, 3, 4], description: 'Highest data class: 1 top secret, 2 secret, 3 confidential, 4 public' };

export function tools(data) {
  const all = core.units(data);
  const flat = (u, level) => ({ id: u.id, side: u.side === 'P' ? 'provider' : 'customer', topic: u.sub.en, topic_ar: u.sub.ar, text: u.en, text_ar: u.ar, page_ar: u.page_ar, page_en: u.page_en, extends_ecc: u.ecc, confidential_and_above: 'must', public_data: u.public, ...(level ? { at_your_level: core.status(u, level) } : {}) });
  const check = (role, level) => {
    if (role !== undefined && !ROLE.enum.includes(role)) throw new Error('role must be P, T or both');
    if (level !== undefined && !LEVEL.enum.includes(level)) throw new Error('level must be 1, 2, 3 or 4');
  };
  return {
    ccc_scope: { description: 'How many requirements bind the provider or the customer at a data class, and their numbers', props: { role: ROLE, level: LEVEL }, need: ['role', 'level'],
      run: ({ role, level }) => { check(role, level); const c = core.counts(data, level); return { ...Object.fromEntries(core.sides(role).map((s) => [s === 'P' ? 'provider' : 'customer', { ...c[s], mandatory: core.binding(data, s, level).map((u) => u.id) }])), notes: ['A requirement here is a subcontrol, or a main control that has none.', 'Levels 1 to 3 carry the same requirements.', 'The Essential Cybersecurity Controls (ECC) apply as well.'] }; } },
    ccc_topics: { description: 'The 24 topics with the number of requirements on each side', props: {}, run: () => data.subdomains.map((s) => ({ id: s.id, en: s.en, ar: s.ar, provider: all.filter((u) => u.sub === s && u.side === 'P').length, customer: all.filter((u) => u.sub === s && u.side === 'T').length })) },
    ccc_topic: { description: 'One topic in full: the requirements of both sides and suggested evidence', props: { id: str('Topic number such as 2-2') }, need: ['id'], run: ({ id }) => { const s = data.subdomains.find((x) => x.id === id); if (!s) throw new Error(`No topic ${id}. Topics run from 1-1 to 4-1.`); return s; } },
    ccc_search: { description: 'Requirements that match words in Arabic or English, or a number', props: { query: str('Words or a control number'), role: ROLE, level: LEVEL }, need: ['query'], run: ({ query, role, level }) => { check(role, level); const ids = new Set(core.search(data, query)); return all.filter((u) => ids.has(u.id) && (!role || core.sides(role).includes(u.side))).map((u) => flat(u, level)); } },
    ccc_report: { description: 'Score, open work, provider gaps and dates of an assessment saved by the page or the command line', props: { assessment: { type: 'object', description: 'The content of the saved file' }, start: str('The day the recurring work was last done, YYYY-MM-DD') }, need: ['assessment'],
      run: ({ assessment, start }) => {
        if (assessment.schema !== core.SCHEMA) throw new Error(`Expected a file with schema ${core.SCHEMA}`);
        if (start && !/^\d{4}-\d{2}-\d{2}$/.test(start)) throw new Error('start must be YYYY-MM-DD');
        const a = core.clean(data, assessment); const from = start || a.start; const g = core.providerGaps(data, a); const ids = (x) => x.map((u) => u.id);
        return { entity: a.entity, ...core.evaluate(data, a), open: ids(core.mine(data, a).filter((u) => !['done', 'na'].includes((a.units[u.id] || {}).status))), ...(a.entity.role === 'P' ? {} : { provider_gaps: { no: ids(g.missing), partly: ids(g.partial), unanswered: ids(g.open) } }), dates: from ? core.calendar(data, a, from).map((e) => ({ date: e.date, id: e.unit.id, every_months: e.every, part: e.part })) : [] };
      } },
  };
}
export function answer(data, m) {
  const T = tools(data);
  const ok = (result) => ({ jsonrpc: '2.0', id: m.id, result });
  const bad = (code, message) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } });
  if (!m || typeof m !== 'object' || typeof m.method !== 'string') return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } };
  if (m.id === undefined) return null;
  if (m.method === 'initialize') return ok({ protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'saudi-cloud-controls', version }, instructions: NOTE });
  if (m.method === 'ping') return ok({});
  if (m.method === 'tools/list') return ok({ tools: Object.entries(T).map(([name, x]) => ({ name, description: x.description, inputSchema: { type: 'object', properties: x.props, required: x.need || [] }, annotations: { readOnlyHint: true, openWorldHint: false } })) });
  if (m.method === 'tools/call') {
    const name = m.params?.name;
    if (!Object.hasOwn(T, name)) return bad(-32602, `Unknown tool ${name}`);
    const args = m.params.arguments || {};
    try {
      for (const k of T[name].need || []) if (args[k] === undefined || args[k] === null) throw new Error(`${k} is required`);
      return ok({ content: [{ type: 'text', text: JSON.stringify(T[name].run(args), null, 1) }] });
    } catch (e) { return ok({ isError: true, content: [{ type: 'text', text: e.message }] }); }
  }
  return bad(-32601, `Unknown method ${m.method}`);
}

export function serveMcp(data) {
  createInterface({ input: process.stdin }).on('line', (line) => {
    if (!line.trim()) return;
    let m; try { m = JSON.parse(line); } catch { process.stdout.write('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}}\n'); return; }
    const r = answer(data, m);
    if (r) process.stdout.write(`${JSON.stringify(r)}\n`);
  });
}
