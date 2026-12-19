import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  ButtonGroup,
  Heading,
  Inline,
  Label,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Em,
  Text,
  TextArea,
  Textfield,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const cardStyle = xcss({
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'border.radius',
  padding: 'space.150',
});

const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

const EMPTY_FORM = { title: '', decision: '', rationale: '', rejectedAlternatives: '', tags: '' };

function DecisionCard({ d, linked, onToggleLink, busy }) {
  const superseded = d.status === 'Superseded';
  return (
    <Box xcss={cardStyle}>
      <Stack space="space.075">
        <Inline space="space.075" alignBlock="center" shouldWrap>
          <Lozenge appearance={superseded ? 'default' : 'success'} isBold={!superseded}>
            {d.id}
          </Lozenge>
          {superseded && <Lozenge appearance="removed">Superseded by {d.supersededBy}</Lozenge>}
          {d.sample && <Lozenge appearance="new">Sample</Lozenge>}
          <Text>
            <Strong>{d.title}</Strong>
          </Text>
        </Inline>
        <Text>{d.decision}</Text>
        <Text>
          <Strong>Why: </Strong>
          {d.rationale}
        </Text>
        {d.rejectedAlternatives?.length > 0 && (
          <Text>
            <Strong>Ruled out: </Strong>
            {d.rejectedAlternatives.join(', ')}
          </Text>
        )}
        {superseded && d.supersededReason && (
          <Text>
            <Strong>Replaced because: </Strong>
            {d.supersededReason}
          </Text>
        )}
        <Inline space="space.100" alignBlock="center" spread="space-between" shouldWrap>
          <Text size="small">
            <Em>
              Recorded by {d.ownerName} on {formatDate(d.createdAt)}
              {d.matchedTerms?.length ? ` · matches: ${d.matchedTerms.join(', ')}` : ''}
            </Em>
          </Text>
          <Button appearance="subtle" spacing="compact" isDisabled={busy} onClick={() => onToggleLink(d.id, !linked)}>
            {linked ? 'Unlink' : 'Link to this issue'}
          </Button>
        </Inline>
      </Stack>
    </Box>
  );
}

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [notice, setNotice] = useState(null);

  const run = async (name, payload) => {
    setBusy(true);
    setError(null);
    try {
      const res = await invoke(name, payload);
      if (!res?.ok) {
        setError(res?.error || 'Something went wrong.');
        return null;
      }
      setData(res);
      return res;
    } catch (e) {
      setError('Could not reach Decision Ledger. Please reload the panel.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    run('getPanelData');
  }, []);

  const field = (name) => ({
    id: `dl-${name}`,
    name,
    value: form[name],
    isDisabled: busy,
    onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  const submit = async () => {
    if (!form.title.trim() || !form.decision.trim() || !form.rationale.trim()) {
      setError('Title, decision and rationale are required.');
      return;
    }
    const res = await run('createDecision', form);
    if (res) {
      setNotice(`Recorded ${res.created} and linked it to ${res.issueKey}.`);
      setForm(EMPTY_FORM);
      setShowForm(false);
    }
  };

  const toggleLink = (id, linked) => run('setLink', { id, linked });

  if (!data && !error) return <Spinner label="Loading decisions" />;

  const byId = Object.fromEntries([...(data?.linked || []), ...(data?.related || [])].map((d) => [d.id, d]));

  return (
    <Stack space="space.200">
      {error && <SectionMessage appearance="error">{error}</SectionMessage>}
      {notice && <SectionMessage appearance="success">{notice}</SectionMessage>}

      {data?.conflicts?.map((c) => {
        const d = byId[c.decisionId];
        return (
          <SectionMessage key={c.decisionId} appearance="warning" title={`Possible conflict with ${c.decisionId}`}>
            <Text>
              This issue mentions <Strong>{c.mentioned.join(', ')}</Strong>, which was ruled out in "{d?.title}" (
              {d?.ownerName}, {formatDate(d?.createdAt)}).
            </Text>
            <Text>
              <Strong>Why: </Strong>
              {d?.rationale}
            </Text>
          </SectionMessage>
        );
      })}

      {data && data.total === 0 && (
        <SectionMessage appearance="information" title="Your decision ledger is empty">
          <Text>Record your first decision below, or load sample decisions to try the app.</Text>
          <Button isDisabled={busy} onClick={() => run('loadSamples').then((r) => r && setNotice(`Loaded ${r.loaded} sample decisions.`))}>
            Load sample decisions
          </Button>
        </SectionMessage>
      )}

      {data?.linked?.length > 0 && (
        <Stack space="space.100">
          <Heading size="xsmall">Decisions linked to this issue</Heading>
          {data.linked.map((d) => (
            <DecisionCard key={d.id} d={d} linked onToggleLink={toggleLink} busy={busy} />
          ))}
        </Stack>
      )}

      {data?.related?.length > 0 && (
        <Stack space="space.100">
          <Heading size="xsmall">Related decisions</Heading>
          {data.related.map((d) => (
            <DecisionCard key={d.id} d={d} linked={false} onToggleLink={toggleLink} busy={busy} />
          ))}
        </Stack>
      )}

      {data && data.total > 0 && !data.linked?.length && !data.related?.length && (
        <Text>
          <Em>No past decisions look relevant to this issue.</Em>
        </Text>
      )}

      {showForm ? (
        <Box xcss={cardStyle}>
          <Stack space="space.100">
            <Heading size="xsmall">Log a decision for {data?.issueKey}</Heading>
            <Label labelFor="dl-title">Title</Label>
            <Textfield {...field('title')} placeholder="e.g. Store auth tokens in httpOnly cookies" />
            <Label labelFor="dl-decision">Decision</Label>
            <TextArea {...field('decision')} placeholder="What was decided?" />
            <Label labelFor="dl-rationale">Rationale</Label>
            <TextArea {...field('rationale')} placeholder="Why?" />
            <Label labelFor="dl-rejectedAlternatives">Ruled-out alternatives (comma-separated)</Label>
            <Textfield {...field('rejectedAlternatives')} placeholder="e.g. localStorage, sessionStorage" />
            <Label labelFor="dl-tags">Tags (comma-separated)</Label>
            <Textfield {...field('tags')} placeholder="e.g. auth, security" />
            <ButtonGroup>
              <Button appearance="primary" isDisabled={busy} onClick={submit}>
                Save decision
              </Button>
              <Button appearance="subtle" isDisabled={busy} onClick={() => setShowForm(false)}>
                Cancel
              </Button>
            </ButtonGroup>
          </Stack>
        </Box>
      ) : (
        <Inline space="space.100" alignBlock="center" spread="space-between" shouldWrap>
          <Button isDisabled={busy} onClick={() => { setNotice(null); setShowForm(true); }}>
            Log a decision
          </Button>
          <Text size="small">
            <Em>Tip: ask the Decision Ledger agent in Rovo "Has anything been decided that affects this issue?"</Em>
          </Text>
        </Inline>
      )}
    </Stack>
  );
}

ForgeReconciler.render(<App />);
