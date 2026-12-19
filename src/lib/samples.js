// Demo decisions so judges (and your video) start with a realistic ledger.
// Every item is marked sample: true and shown with a "Sample" label.
const d = (n, date, owner, fields) => ({
  id: `DEC-${String(n).padStart(3, '0')}`,
  status: 'Accepted',
  linkedIssues: [],
  ownerAccountId: null,
  ownerName: `${owner} (sample)`,
  createdAt: `${date}T10:00:00.000Z`,
  sample: true,
  ...fields,
});

export const SAMPLE_DECISIONS = [
  d(1, '2026-03-12', 'Priya Nair', {
    title: 'Store auth tokens in httpOnly cookies',
    decision: 'Session and refresh tokens are stored only in secure, httpOnly, SameSite=Strict cookies.',
    rationale: 'Tokens readable by JavaScript can be stolen through any XSS bug. Our 2025 pen test flagged this as high risk.',
    rejectedAlternatives: ['localStorage', 'sessionStorage', 'tokens in URL'],
    tags: ['auth', 'security', 'session', 'token', 'login', 'frontend'],
  }),
  d(2, '2026-01-20', 'Arjun Mehta', {
    title: 'PostgreSQL for all new services',
    decision: 'New backend services use our managed PostgreSQL cluster as their primary database.',
    rationale: 'One database engine means one backup, monitoring and on-call playbook. JSONB covers our document-style needs.',
    rejectedAlternatives: ['MongoDB', 'DynamoDB', 'Cassandra'],
    tags: ['database', 'backend', 'storage', 'service', 'data'],
  }),
  d(3, '2026-05-04', 'Sara Lopez', {
    title: 'Cursor-based pagination for public APIs',
    decision: 'All public list endpoints use opaque cursor pagination with a maximum page size of 100.',
    rationale: 'Offset pagination skipped and duplicated rows under concurrent writes and got slow on big tables.',
    rejectedAlternatives: ['offset pagination', 'page numbers'],
    tags: ['api', 'pagination', 'endpoint', 'performance'],
    supersedes: ['DEC-009'],
  }),
  d(4, '2026-02-02', 'Tom Becker', {
    title: 'No production deploys on Fridays',
    decision: 'Production deployments happen Monday to Thursday. Friday is for staging and fixes behind flags.',
    rationale: 'Three of our last four weekend incidents started with a Friday afternoon release.',
    rejectedAlternatives: ['Friday deploys', 'Friday release'],
    tags: ['release', 'deployment', 'production', 'process'],
  }),
  d(5, '2026-06-18', 'Mei Chen', {
    title: 'Support the last two major iOS and Android versions',
    decision: 'The mobile app supports the two latest major versions of iOS and Android only.',
    rationale: 'Older versions are under 4% of active users but take about 30% of mobile QA time.',
    rejectedAlternatives: ['iOS 16', 'Android 13'],
    tags: ['mobile', 'ios', 'android', 'compatibility'],
  }),
  d(6, '2026-04-09', 'Priya Nair', {
    title: 'All customer-facing text goes through translation files',
    decision: 'No hardcoded user-facing strings. Every label and message uses the i18n translation files.',
    rationale: 'We launch in Hindi, German and Japanese this year; hardcoded strings blocked the last two launches.',
    rejectedAlternatives: ['hardcoded strings', 'hardcoded text'],
    tags: ['i18n', 'localisation', 'translation', 'ui', 'copy'],
  }),
  d(7, '2026-07-01', 'Lena Fischer', {
    title: 'Discounts above 20% need Finance approval',
    decision: 'Any customer discount above 20% must be approved by Finance before the quote is sent.',
    rationale: 'Deep discounts in Q1 cut gross margin by 6 points; Finance needs visibility before commitments.',
    rejectedAlternatives: ['sales-only approval', 'manager-only approval'],
    tags: ['pricing', 'discount', 'sales', 'finance', 'quote', 'renewal'],
  }),
  d(8, '2026-08-14', 'Arjun Mehta', {
    title: 'Retries use exponential backoff, at most 3 attempts',
    decision: 'Calls to other services retry at most 3 times with exponential backoff and jitter.',
    rationale: 'Unbounded retries turned a 2-minute payment provider blip into a 40-minute outage in July.',
    rejectedAlternatives: ['infinite retry', 'unlimited retries', 'retry forever'],
    tags: ['reliability', 'retry', 'integration', 'payment', 'api'],
  }),
  d(9, '2025-11-03', 'Sara Lopez', {
    title: 'Offset pagination for list endpoints',
    decision: 'List endpoints accept page and pageSize parameters.',
    rationale: 'Simplest to build for the first version of the public API.',
    rejectedAlternatives: [],
    tags: ['api', 'pagination', 'endpoint'],
    status: 'Superseded',
    supersededBy: 'DEC-003',
    supersededReason: 'Offset pagination broke under concurrent writes; replaced by cursor pagination.',
    supersededAt: '2026-05-04T10:00:00.000Z',
  }),
];
