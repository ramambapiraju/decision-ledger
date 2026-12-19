// Pure text helpers: no Forge imports, so they can be unit tested with plain Node.

const STOPWORDS = new Set(
  `a an and are as at be been but by can could do does for from has have how i if in into is it its
  of on or our should so that the their them then there these this to use used using was we were what
  when where which who will with would you your all any new add make get set need needs also only not
  via per after before about over under more less than just like want wants issue task story bug fix
  update change support allow please team`.split(/\s+/).filter(Boolean)
);

/** Lower-case, strip accents and punctuation, collapse spaces. */
export function normalize(text = '') {
  return String(text)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Very light stemmer: enough to match "tokens"/"token", "deploys"/"deploy". */
function stem(word) {
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 4 && word.endsWith('es') && /(ss|x|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

/** Split text into meaningful, stemmed tokens. */
export function tokenize(text = '') {
  return normalize(text)
    .split(' ')
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w))
    .map(stem);
}

/** "a, b ,c" or ["a","b"] -> ["a","b","c"] (trimmed, unique, non-empty). */
export function parseList(value) {
  const items = Array.isArray(value) ? value : String(value ?? '').split(/[,;\n]/);
  const seen = new Set();
  const out = [];
  for (const raw of items) {
    const item = String(raw).trim();
    const key = item.toLowerCase();
    if (item && !seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

/** Flatten Atlassian Document Format (Jira descriptions) to plain text. */
export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join(' ');
  let text = node.type === 'text' ? node.text || '' : '';
  if (node.type === 'mention' || node.type === 'emoji') text = node.attrs?.text || '';
  if (node.type === 'inlineCard' || node.type === 'blockCard') text = node.attrs?.url || '';
  if (node.content) text += ' ' + adfToText(node.content);
  return text.replace(/\s+/g, ' ').trim();
}

/** Text of a Jira issue that matters for matching. */
export function issueToText(issue) {
  if (!issue) return '';
  const f = issue.fields || {};
  return [
    f.summary,
    adfToText(f.description),
    (f.labels || []).join(' '),
    (f.components || []).map((c) => c.name).join(' '),
  ]
    .filter(Boolean)
    .join('\n');
}

/** Does the (normalized) text contain this phrase as whole words? */
export function containsPhrase(text, phrase) {
  const p = normalize(phrase);
  if (!p) return false;
  const t = ` ${normalize(text)} `;
  if (t.includes(` ${p} `)) return true;
  // "local storage" vs "localStorage": compare without spaces for longer phrases.
  const squashed = p.replace(/ /g, '');
  if (squashed.length >= 8) {
    const tokens = normalize(text).split(' ');
    for (let i = 0; i < tokens.length; i++) {
      let joined = '';
      for (let j = i; j < Math.min(tokens.length, i + 4); j++) {
        joined += tokens[j];
        if (joined === squashed) return true;
        if (joined.length > squashed.length) break;
      }
    }
  }
  return false;
}

/**
 * Score how relevant a decision is to some text.
 * Tags weigh 3, title words 2, decision/rationale words 1; each term counts once.
 * Returns { score, matchedTerms }.
 */
export function scoreDecision(decision, text) {
  const textTokens = new Set(tokenize(text));
  const weights = new Map();
  const add = (source, weight) => {
    for (const t of tokenize(source)) weights.set(t, Math.max(weights.get(t) || 0, weight));
  };
  add(decision.decision, 1);
  add(decision.rationale, 1);
  add(decision.title, 2);
  add((decision.tags || []).join(' '), 3);

  let score = 0;
  const matched = [];
  for (const [term, weight] of weights) {
    if (textTokens.has(term)) {
      score += weight;
      matched.push(term);
    }
  }
  // Multi-word tags such as "feature flags" get a bonus when the whole phrase appears.
  for (const tag of decision.tags || []) {
    if (tag.includes(' ') && containsPhrase(text, tag)) score += 2;
  }
  matched.sort((a, b) => (weights.get(b) || 0) - (weights.get(a) || 0));
  return { score, matchedTerms: matched.slice(0, 6) };
}

/** Accepted decisions whose ruled-out alternatives are mentioned in the text. */
export function findConflicts(decisions, text) {
  const conflicts = [];
  for (const d of decisions) {
    if (d.status !== 'Accepted') continue;
    const hits = (d.rejectedAlternatives || []).filter((alt) => containsPhrase(text, alt));
    if (hits.length) conflicts.push({ decisionId: d.id, mentioned: hits });
  }
  return conflicts;
}

export const RELATED_THRESHOLD = 4;

/**
 * Everything the panel and the agent need about one issue.
 * decisions: all decisions in the ledger. issueKey: e.g. "SCRUM-12". text: issue text.
 */
export function analyzeIssue(decisions, issueKey, text, { limit = 5 } = {}) {
  const key = String(issueKey || '').toUpperCase();
  const linked = decisions.filter((d) => (d.linkedIssues || []).includes(key));
  const linkedIds = new Set(linked.map((d) => d.id));

  const related = decisions
    .filter((d) => !linkedIds.has(d.id))
    .map((d) => ({ ...d, ...scoreDecision(d, text) }))
    .filter((d) => d.score >= RELATED_THRESHOLD)
    .sort((a, b) => b.score - a.score || (a.status === 'Accepted' ? -1 : 1))
    .slice(0, limit);

  const conflicts = findConflicts(decisions, text);
  // A conflicting decision must always be visible, even if its score was low.
  const shownIds = new Set([...linkedIds, ...related.map((d) => d.id)]);
  for (const c of conflicts) {
    if (!shownIds.has(c.decisionId)) {
      const d = decisions.find((x) => x.id === c.decisionId);
      related.unshift({ ...d, ...scoreDecision(d, text) });
    }
  }
  return { linked, related, conflicts };
}

/** Rank decisions for a free-text search. */
export function searchDecisions(decisions, query, { includeSuperseded = false, limit = 8 } = {}) {
  return decisions
    .filter((d) => includeSuperseded || d.status === 'Accepted')
    .map((d) => {
      const { score, matchedTerms } = scoreDecision(d, query);
      const idHit = normalize(query).includes(normalize(d.id)) ? 10 : 0;
      return { ...d, score: score + idHit, matchedTerms };
    })
    .filter((d) => d.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Compact view of a decision for the agent. */
export function forAgent(d) {
  return {
    id: d.id,
    title: d.title,
    status: d.status,
    decision: d.decision,
    rationale: d.rationale,
    ruledOut: d.rejectedAlternatives || [],
    tags: d.tags || [],
    recordedBy: d.ownerName || 'Unknown',
    recordedOn: (d.createdAt || '').slice(0, 10),
    linkedIssues: d.linkedIssues || [],
    supersededBy: d.supersededBy || undefined,
    supersededReason: d.supersededReason || undefined,
    sample: d.sample || undefined,
  };
}
