// Rovo agent actions. Each returns plain data; the agent turns it into an answer.
import { isForgePlatformError } from '@forge/api';
import { listDecisions, createDecision, supersede, getDecision } from './lib/store.js';
import { getIssue, getMyself } from './lib/jira.js';
import { analyzeIssue, issueToText, searchDecisions, forAgent } from './lib/text.js';

const issueKeyFrom = (payload) =>
  String(payload?.issueKey || payload?.context?.jira?.issueKey || '')
    .trim()
    .toUpperCase();

/** Turn errors into a message the agent can relay, instead of a failed action. */
async function safely(fn) {
  try {
    return await fn();
  } catch (err) {
    // Let Forge handle its own errors, e.g. the "Allow access" consent prompt.
    if (isForgePlatformError(err)) throw err;
    console.error(err);
    return {
      ok: false,
      error: err.userFacing ? err.message : 'Decision Ledger hit an unexpected error. Please try again.',
    };
  }
}

export const findDecisions = (payload) =>
  safely(async () => {
    const query = String(payload?.query || '').trim();
    if (!query) return { ok: false, error: 'Please give a few keywords to search for.' };
    const all = await listDecisions();
    const matches = searchDecisions(all, query, { includeSuperseded: payload?.includeSuperseded === true });
    return {
      ok: true,
      query,
      ledgerSize: all.length,
      results: matches.map((d) => ({ ...forAgent(d), relevance: d.score, matchedTerms: d.matchedTerms })),
      note: matches.length ? undefined : 'No matching decisions. Try broader keywords, or offer to record one.',
    };
  });

export const checkIssue = (payload) =>
  safely(async () => {
    const issueKey = issueKeyFrom(payload);
    if (!issueKey) return { ok: false, error: 'Which issue? Open a Jira issue or give an issue key like SCRUM-12.' };
    const [issue, all] = await Promise.all([getIssue(issueKey), listDecisions()]);
    const text = issueToText(issue);
    const { linked, related, conflicts } = analyzeIssue(all, issueKey, text);
    return {
      ok: true,
      issue: { key: issueKey, summary: issue.fields?.summary, text: text.slice(0, 3000) },
      linkedDecisions: linked.map(forAgent),
      relatedDecisions: related.map((d) => ({ ...forAgent(d), relevance: d.score, matchedTerms: d.matchedTerms })),
      possibleConflicts: conflicts.map((c) => ({
        decisionId: c.decisionId,
        issueMentionsRuledOutOption: c.mentioned,
      })),
      ledgerSize: all.length,
    };
  });

export const logDecision = (payload) =>
  safely(async () => {
    const owner = await getMyself();
    const record = await createDecision({ ...payload, issueKey: issueKeyFrom(payload) }, owner);
    return {
      ok: true,
      message: `Recorded ${record.id}${record.linkedIssues.length ? ` and linked it to ${record.linkedIssues[0]}` : ''}.`,
      decision: forAgent(record),
    };
  });

export const supersedeDecision = (payload) =>
  safely(async () => {
    const owner = await getMyself();
    const oldId = String(payload?.oldDecisionId || '').trim().toUpperCase();
    const newId = String(payload?.newDecisionId || '').trim().toUpperCase();
    const before = await getDecision(oldId);
    if (before?.status === 'Superseded') {
      return { ok: false, error: `${oldId} was already superseded by ${before.supersededBy}.` };
    }
    const { oldDecision, newDecision } = await supersede(oldId, newId, payload?.reason, owner);
    return {
      ok: true,
      message: `${oldDecision.id} is now superseded by ${newDecision.id}.`,
      oldDecision: forAgent(oldDecision),
      newDecision: forAgent(newDecision),
    };
  });
