// Decisions live only in Forge storage (KVS): nothing leaves Atlassian.
import { kvs, WhereConditions } from '@forge/kvs';
import { parseList } from './text.js';

const PREFIX = 'decision:';
const COUNTER = 'meta:counter';

export async function listDecisions() {
  const all = [];
  let cursor;
  do {
    let q = kvs.query().where('key', WhereConditions.beginsWith(PREFIX)).limit(100);
    if (cursor) q = q.cursor(cursor);
    const page = await q.getMany();
    for (const r of page.results) all.push(r.value);
    cursor = page.nextCursor;
  } while (cursor);
  return all.sort((a, b) => (a.id < b.id ? -1 : 1));
}

export async function getDecision(id) {
  if (!id) return undefined;
  return kvs.get(PREFIX + String(id).trim().toUpperCase());
}

export async function saveDecision(decision) {
  await kvs.set(PREFIX + decision.id, decision);
  return decision;
}

async function nextId() {
  const n = ((await kvs.get(COUNTER)) || 0) + 1;
  await kvs.set(COUNTER, n);
  return `DEC-${String(n).padStart(3, '0')}`;
}

/** Validate input and create a new Accepted decision. */
export async function createDecision(input, owner) {
  const title = String(input.title || '').trim();
  const decision = String(input.decision || '').trim();
  const rationale = String(input.rationale || '').trim();
  const missing = [!title && 'title', !decision && 'decision', !rationale && 'rationale'].filter(Boolean);
  if (missing.length) {
    const err = new Error(`Missing ${missing.join(', ')}.`);
    err.userFacing = true;
    throw err;
  }
  const issueKey = String(input.issueKey || '').trim().toUpperCase();
  const record = {
    id: await nextId(),
    title: title.slice(0, 200),
    decision: decision.slice(0, 2000),
    rationale: rationale.slice(0, 2000),
    rejectedAlternatives: parseList(input.rejectedAlternatives).slice(0, 10),
    tags: parseList(input.tags).map((t) => t.toLowerCase()).slice(0, 10),
    linkedIssues: issueKey ? [issueKey] : [],
    status: 'Accepted',
    ownerAccountId: owner?.accountId || null,
    ownerName: owner?.displayName || 'Unknown',
    createdAt: new Date().toISOString(),
  };
  return saveDecision(record);
}

export async function setLink(id, issueKey, linked) {
  const d = await getDecision(id);
  if (!d) throw Object.assign(new Error(`Decision ${id} not found.`), { userFacing: true });
  const key = String(issueKey).toUpperCase();
  const set = new Set(d.linkedIssues || []);
  linked ? set.add(key) : set.delete(key);
  d.linkedIssues = [...set];
  return saveDecision(d);
}

export async function supersede(oldId, newId, reason, owner) {
  const oldD = await getDecision(oldId);
  const newD = await getDecision(newId);
  if (!oldD || !newD) {
    const missing = [!oldD && oldId, !newD && newId].filter(Boolean).join(' and ');
    throw Object.assign(new Error(`Decision ${missing} not found.`), { userFacing: true });
  }
  if (oldD.id === newD.id) throw Object.assign(new Error('A decision cannot supersede itself.'), { userFacing: true });
  oldD.status = 'Superseded';
  oldD.supersededBy = newD.id;
  oldD.supersededReason = String(reason || '').trim().slice(0, 1000);
  oldD.supersededAt = new Date().toISOString();
  oldD.supersededByName = owner?.displayName || 'Unknown';
  newD.supersedes = [...new Set([...(newD.supersedes || []), oldD.id])];
  await saveDecision(oldD);
  await saveDecision(newD);
  return { oldDecision: oldD, newDecision: newD };
}

/** Load demo decisions (only when the ledger is empty, so real data is never overwritten). */
export async function loadSamples(samples) {
  const existing = await listDecisions();
  if (existing.length) return { loaded: 0, reason: 'The ledger already has decisions.' };
  for (const s of samples) await saveDecision(s);
  const max = Math.max(...samples.map((s) => Number(s.id.split('-')[1])));
  await kvs.set(COUNTER, max);
  return { loaded: samples.length };
}
