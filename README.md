# Decision Ledger for Jira + Rovo

Teams keep re-arguing things they already decided. Decision Ledger remembers each decision with
who made it, when, why and which options were ruled out. Then it brings that context back to every
Jira issue and warns when new work contradicts it.

- **Rovo agent "Decision Ledger"** with 4 actions: find decisions, check an issue against past
  decisions, log a decision from a conversation, supersede an old decision.
- **Jira issue panel** showing decisions linked to the issue, related decisions ranked by
  relevance, and a warning when the issue mentions an option a decision ruled out.
- **Trust by design:** data is kept only in Forge storage, there are no external services and no
  LLM bill, and Jira is read as the current user, so people only see issues they can already open.

Built for Codegeist 2026 ("Build with context. Ship with confidence").

---

## 1. Run it yourself (about 30 minutes)

You need Node.js 22 or 24 (`node -v`) and an Atlassian account.

```bash
npm install -g @forge/cli          # Forge CLI
forge login                        # paste an API token from id.atlassian.com → Security → API tokens
                                   # (choose "Create API token with scopes" → Forge)

cd decision-ledger
npm install
forge register                     # name it "Decision Ledger"; this writes your app id into manifest.yml
forge site provision               # free 90-day demo site with Jira, Confluence and Rovo
forge deploy
forge install                      # choose Jira, then enter your demo site URL
```

Then:
1. Open any Jira issue on the demo site. Find the **Decision Ledger** panel (use the panel icon
   under the issue title if it isn't open), click **Allow access** once, then click
   **Load sample decisions**.
2. Open Rovo Chat → Agents → **Decision Ledger**, or open it from a Jira issue.

While coding, `forge tunnel` reloads your changes live. If you add scopes to `manifest.yml`, run
`forge deploy` and then `forge install --upgrade`. Run `forge lint` before each deploy.

Run the matching-logic tests with `npm test`.

## 2. Get the installation link for judges

```bash
forge deploy -e production
forge install -e production        # on your demo site, to check it once more
```

Developer Console (developer.atlassian.com/console/myapps) → Decision Ledger → **Distribution** →
**Edit** → enable **Sharing**, fill in the details (support contact, privacy note), select **Jira**,
save, and copy the **installation link**. Test the link on a second site before submitting.

## 3. Instructions for judges (paste into Devpost)

1. Use a Jira Cloud site with Rovo enabled. The easiest is a Forge demo site: `forge site provision`.
2. Install with the installation link, choosing Jira.
3. Open any issue, open the **Decision Ledger** panel, click **Allow access**, then
   **Load sample decisions** (9 clearly labelled sample decisions; this only works on an empty ledger).
4. Create an issue with summary **"Move login session token to localStorage"**. The panel shows
   **Possible conflict with DEC-001**, with who decided, when and why.
5. In Rovo Chat, choose the **Decision Ledger** agent and try:
   - "Has anything been decided that affects SCRUM-1?" (use your issue key)
   - "What have we decided about databases?"
   - "Record a decision: we'll use feature flags for every risky release, because rollbacks took
     hours. We ruled out long-lived release branches. Link it to SCRUM-1."
   - "DEC-010 replaces DEC-004 because we now use feature flags." (`DEC-010` will be the decision
     you just recorded)
6. More issues to try: "Use MongoDB for the new analytics service" (conflicts with DEC-002),
   "Offer Acme a 30% discount on renewal" (related: Finance approval),
   "Plan the Friday release of 2.4" (conflicts with DEC-004).

## 4. How it works

| Piece | File |
|---|---|
| Agent prompt, actions, panel, scopes | `manifest.yml` |
| Rovo actions | `src/actions.js` |
| Panel backend | `src/resolvers.js` |
| Panel UI (UI Kit) | `src/frontend/index.jsx` |
| Storage (Forge KVS) | `src/lib/store.js` |
| Relevance + conflict logic | `src/lib/text.js` |
| Jira reads (as user) | `src/lib/jira.js` |
| Sample decisions | `src/lib/samples.js` |

- **Relevance:** words from the issue's summary, description, labels and components are compared
  with each decision. Tags weigh 3, title words 2, and decision and rationale words 1. A decision
  shows up from a score of 4.
- **Conflict:** an *Accepted* decision whose ruled-out option appears as a whole phrase in the issue.
  Matching tolerates spacing, so "local storage" matches "localStorage". Superseded decisions never
  conflict.
- **Agent reasoning:** the actions return structured data, and Rovo judges the finer cases
  (conflict, related, or not relevant) and explains why. So there's no separate LLM to pay for.

Forge modules used: `rovo:agent`, `action` (4), `jira:issuePanel` (UI Kit), `function`, Forge KVS
storage. Scopes: `storage:app`, `read:jira-work`, `read:jira-user`.
