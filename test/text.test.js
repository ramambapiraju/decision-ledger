import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeIssue, searchDecisions, containsPhrase, adfToText, issueToText, parseList } from '../src/lib/text.js';
import { SAMPLE_DECISIONS as S } from '../src/lib/samples.js';

const issue = (summary, desc, labels = []) => ({
  fields: { summary, labels, description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: desc }] }] } },
});

test('flags a conflict when an issue proposes a ruled-out option', () => {
  const t = issueToText(issue('Move login session token to localStorage', 'Cookies break on the new subdomain, so keep the JWT in local storage instead.'));
  const r = analyzeIssue(S, 'SCRUM-5', t);
  assert.deepEqual(r.conflicts.map((c) => c.decisionId), ['DEC-001']);
  assert.equal(r.related[0].id, 'DEC-001');
});

test('MongoDB proposal conflicts with the PostgreSQL decision', () => {
  const r = analyzeIssue(S, 'SCRUM-6', issueToText(issue('Use MongoDB for the new analytics service', 'Store events as documents.', ['backend'])));
  assert.ok(r.conflicts.some((c) => c.decisionId === 'DEC-002'));
});

test('superseded decisions never raise conflicts', () => {
  const r = analyzeIssue(S, 'X-1', 'Add page numbers and offset pagination to the orders endpoint');
  assert.ok(r.conflicts.every((c) => c.decisionId !== 'DEC-009'));
  assert.ok(r.conflicts.some((c) => c.decisionId === 'DEC-003'));
});

test('business issue finds the discount decision without a conflict', () => {
  const r = analyzeIssue(S, 'SALES-2', 'Offer Acme a 30% discount on their renewal quote');
  assert.equal(r.related[0].id, 'DEC-007');
  assert.equal(r.conflicts.length, 0);
});

test('unrelated issue gets nothing', () => {
  const r = analyzeIssue(S, 'X-2', 'Update the office holiday calendar for December');
  assert.equal(r.related.length, 0);
  assert.equal(r.conflicts.length, 0);
});

test('linked decisions are listed separately', () => {
  const ds = S.map((d) => (d.id === 'DEC-004' ? { ...d, linkedIssues: ['REL-9'] } : d));
  const r = analyzeIssue(ds, 'rel-9', 'Plan the Friday release of version 2.4');
  assert.deepEqual(r.linked.map((d) => d.id), ['DEC-004']);
  assert.ok(r.conflicts.some((c) => c.decisionId === 'DEC-004'));
  assert.ok(!r.related.some((d) => d.id === 'DEC-004'));
});

test('search ranks by topic and hides superseded by default', () => {
  assert.equal(searchDecisions(S, 'auth tokens')[0].id, 'DEC-001');
  assert.ok(!searchDecisions(S, 'pagination').some((d) => d.id === 'DEC-009'));
  assert.ok(searchDecisions(S, 'pagination', { includeSuperseded: true }).some((d) => d.id === 'DEC-009'));
  assert.equal(searchDecisions(S, 'DEC-005')[0].id, 'DEC-005');
});

test('phrase matching is whole-word and tolerant of spacing', () => {
  assert.ok(containsPhrase('keep it in Local Storage', 'localStorage'));
  assert.ok(!containsPhrase('the iOS 160 beta', 'iOS 16'));
  assert.ok(containsPhrase('drop iOS 16 support', 'iOS 16'));
  assert.ok(!containsPhrase('retrying forever is bad', 'retry forever'));
});

test('helpers', () => {
  assert.equal(adfToText({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }, { type: 'mention', attrs: { text: '@Bo' } }] }] }), 'a @Bo');
  assert.deepEqual(parseList('a, b,, A ;c'), ['a', 'b', 'c']);
});
