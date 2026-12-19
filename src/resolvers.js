// Backend for the Jira issue panel.
import Resolver from '@forge/resolver';
import { isForgePlatformError } from '@forge/api';
import { listDecisions, createDecision, setLink, loadSamples } from './lib/store.js';
import { getIssue, getMyself } from './lib/jira.js';
import { analyzeIssue, issueToText } from './lib/text.js';
import { SAMPLE_DECISIONS } from './lib/samples.js';

const resolver = new Resolver();

const issueKeyOf = (context) => String(context?.extension?.issue?.key || '').toUpperCase();

async function panelData(issueKey) {
  const [issue, all] = await Promise.all([getIssue(issueKey), listDecisions()]);
  const { linked, related, conflicts } = analyzeIssue(all, issueKey, issueToText(issue));
  return { issueKey, linked, related, conflicts, total: all.length };
}

const wrap = (fn) => async (req) => {
  try {
    return { ok: true, ...(await fn(req)) };
  } catch (err) {
    // Let Forge handle its own errors, e.g. the "Allow access" consent prompt.
    if (isForgePlatformError(err)) throw err;
    console.error(err);
    return { ok: false, error: err.userFacing ? err.message : 'Something went wrong. Please reload the panel.' };
  }
};

resolver.define(
  'getPanelData',
  wrap(({ context }) => panelData(issueKeyOf(context)))
);

resolver.define(
  'createDecision',
  wrap(async ({ payload, context }) => {
    const issueKey = issueKeyOf(context);
    const owner = await getMyself();
    const created = await createDecision({ ...payload, issueKey }, owner);
    return { created: created.id, ...(await panelData(issueKey)) };
  })
);

resolver.define(
  'setLink',
  wrap(async ({ payload, context }) => {
    const issueKey = issueKeyOf(context);
    await setLink(payload.id, issueKey, payload.linked === true);
    return panelData(issueKey);
  })
);

resolver.define(
  'loadSamples',
  wrap(async ({ context }) => {
    const result = await loadSamples(SAMPLE_DECISIONS);
    return { ...result, ...(await panelData(issueKeyOf(context))) };
  })
);

export const handler = resolver.getDefinitions();
