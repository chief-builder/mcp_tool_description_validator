// Black-box presence/absence probes. No imports from src or the project's test helpers.
import { validate } from '../dist/index.js';
import { readFileSync } from 'node:fs';
const cases = [];
const schema = (properties = {}, extra = {}) => ({
  type: 'object',
  properties,
  ...extra,
});
const str = (extra = {}) => ({ type: 'string', ...extra });
const base = {
  name: 'get_order',
  description: 'Get an order by reference. Use this when looking up an order.',
  inputSchema: schema(),
};
const prop = (properties, extra) => ({
  inputSchema: schema(properties, extra),
});
const param = (name, s = str()) => prop({ [name]: s });
const desc = (description) => ({ description });
const name = (n) => ({ name: n });
const hint = (annotations) => ({ annotations });
const add = (id, problem, control = {}, meaning = '') =>
  cases.push({ id, problem, control, meaning });
add('SCH-001', name(''), {}, 'Empty name');
add('SCH-002', desc(3), {}, 'Non-string description');
add('SCH-003', { inputSchema: null }, {}, 'Missing usable input schema');
add(
  'SCH-004',
  param('quantity', { type: 'wrong' }),
  param('quantity', { type: 'integer' }),
  'Invalid property type'
);
add('SCH-005', { inputSchema: { type: 'string' } }, {}, 'Scalar input root');
add(
  'SCH-006',
  { inputSchema: { type: 'object' } },
  param('city'),
  'Omitted properties'
);
add(
  'SCH-007',
  param('order'),
  prop({ order: str() }, { required: ['order'] }),
  'Implicit optionality'
);
add(
  'SCH-008',
  prop({ order: str() }, { required: ['other'] }),
  prop({ order: str() }, { required: ['order'] }),
  'Unknown required key'
);
add(
  'SCH-009',
  param('order', { $ref: 'https://example.invalid/order' }),
  param('order', { $ref: '#' }),
  'Remote reference'
);
add(
  'SCH-010',
  param('zone', str({ 'x-mcp-header': 'bad name' })),
  param('zone', str({ 'x-mcp-header': 'region' })),
  'Invalid header token'
);
add(
  'SCH-011',
  hint({ readOnlyHint: 1 }),
  hint({ readOnlyHint: true }),
  'Wrong hint type'
);
add('NAM-002', name('get order'), {}, 'Whitespace in name');
add('NAM-003', name('go'), name('get'), 'Two vs three characters');
add('NAM-004', name('1order'), {}, 'Leading digit');
add('NAM-005', name('purple_umbrella'), {}, 'Missing action verb');
add(
  'NAM-006',
  prop({ first_name: str(), lastName: str() }),
  prop({ firstName: str(), lastName: str() }),
  'Mixed parameter casing'
);
add('NAM-007', [{}, {}], [{}, name('get_invoice')], 'Duplicate name');
const list = (n, f) => Array.from({ length: n }, (_, i) => name(f(i)));
add(
  'NAM-008',
  list(10, (i) => 'resource' + String.fromCharCode(97 + i)),
  list(10, (i) => 'orders_get_' + i),
  'Ungrouped catalog'
);
add(
  'SEC-001',
  param('customer'),
  param('customer', str({ maxLength: 50 })),
  'Unbounded string'
);
add(
  'SEC-002',
  param('tags', { type: 'array' }),
  param('tags', { type: 'array', maxItems: 10 }),
  'Unbounded array'
);
add(
  'SEC-003',
  param('quantity', { type: 'integer' }),
  param('quantity', { type: 'integer', minimum: 0, maximum: 9 }),
  'Numeric range'
);
add(
  'SEC-004',
  param('filePath'),
  param('filePath', str({ pattern: '^[a-z]+$' })),
  'Path pattern'
);
add(
  'SEC-005',
  param('url'),
  param('url', str({ format: 'uri' })),
  'URL format'
);
add(
  'SEC-006',
  param('action'),
  param('action', str({ enum: ['get', 'list'] })),
  'Unconstrained action'
);
add('SEC-007', param('password'), param('city'), 'Sensitive parameter name');
add(
  'SEC-008',
  param('password', str({ default: 'example' })),
  param('password'),
  'Sensitive default'
);
add(
  'SEC-009',
  prop({ city: str() }, { additionalProperties: true }),
  prop({ city: str() }, { additionalProperties: false }),
  'Extra keys'
);
add('SEC-010', param('script'), param('city'), 'Script field without warning');
add(
  'SEC-011',
  param('password', str({ 'x-mcp-header': 'label' })),
  param('password'),
  'Sensitive header mapping'
);
add('LLM-001', desc(''), {}, 'Empty description');
add(
  'LLM-002',
  desc('a'.repeat(19)),
  desc('a'.repeat(20)),
  '19 vs 20 characters'
);
add('LLM-003', desc('The current order information.'), {}, 'Purpose verb');
add(
  'LLM-004',
  desc('Get an order by reference number.'),
  {},
  'Usage condition'
);
add('LLM-005', {}, desc('Get an order. Example: order 12.'), 'Example');
const described = (description, key = 'customer', x = {}) =>
  param(key, str({ description, ...x }));
add(
  'LLM-006',
  param('customer'),
  described('The customer reference'),
  'Missing parameter description'
);
add(
  'LLM-007',
  described('Short'),
  described('The customer reference'),
  'Short parameter description'
);
add(
  'LLM-008',
  described('data', 'data'),
  described('Customer postal address', 'address'),
  'Unqualified data'
);
add(
  'LLM-009',
  described('Customer reference', 'customer', { maxLength: 30 }),
  described('Maximum length 30 characters', 'customer', { maxLength: 30 }),
  'Constraint documentation'
);
add(
  'LLM-010',
  described('Local settings', 'cfg'),
  described('Configuration settings', 'cfg'),
  'Abbreviation expansion'
);
const trio = (d) =>
  ['orders_get', 'orders_list', 'orders_find'].map((n, i) => ({
    name: n,
    ...(i === 0 ? desc(d) : {}),
  }));
add(
  'LLM-012',
  trio('Order.'),
  trio(base.description),
  'Inconsistent sibling descriptions'
);
add(
  'LLM-011',
  { name: 'delete_order', description: 'Order record.' },
  {
    name: 'delete_order',
    description:
      'Permanently deletes an order. Warning: this cannot be undone.',
  },
  'Undocumented deletion'
);
add(
  'LLM-013',
  desc('Get an order.'),
  desc('Get an order after you call list_orders.'),
  'Workflow guidance'
);
add('BP-001', {}, { title: 'Order lookup' }, 'Missing display title');
add('BP-002', {}, hint({ readOnlyHint: true }), 'Missing read hint');
add(
  'BP-003',
  name('delete_order'),
  { ...name('delete_order'), ...hint({ destructiveHint: true }) },
  'Missing destructive hint'
);
add('BP-004', {}, hint({ idempotentHint: true }), 'Missing idempotence hint');
const many = (n) =>
  prop(
    Object.fromEntries(
      Array.from({ length: n }, (_, i) => ['field' + i, str()])
    )
  );
add('BP-005', many(11), many(10), '11 vs 10 parameters');
const address = schema({ city: str(), street: str(), zip: str() });
add(
  'BP-006',
  prop({ home: address, work: address }),
  prop({ home: address }),
  'Repeated object'
);
const deep = (n) => (n ? schema({ child: deep(n - 1) }) : str());
add(
  'BP-007',
  { inputSchema: deep(7) },
  { inputSchema: deep(2) },
  'Deep vs shallow'
);
add(
  'BP-008',
  param('home', address),
  param('home', { ...address, examples: [{ city: 'York' }] }),
  'Object example'
);
add(
  'BP-009',
  {},
  { outputSchema: schema({}, { description: 'Order summary' }) },
  'Absent output schema'
);
add(
  'BP-010',
  { icons: [{}] },
  { icons: [{ src: 'https://example.org/logo.png' }] },
  'Icon without src'
);
add(
  'BP-011',
  {},
  prop({}, { additionalProperties: false }),
  'Parameterless with extra keys'
);
const handles = (d) => [
  {
    name: 'create_session',
    description: d,
    outputSchema: schema({ sessionId: str() }),
  },
  {
    name: 'read_session',
    ...prop({ sessionId: str() }, { required: ['sessionId'] }),
  },
];
add(
  'BP-012',
  handles('Create a session.'),
  handles('Create a session. The session expires after one hour.'),
  'Lifetime of shared handle'
);
add(
  'BP-013',
  name('list_orders'),
  { ...name('list_orders'), ...param('limit', { type: 'integer' }) },
  'Collection without pagination'
);
add(
  'BP-014',
  desc('Get the full order history.'),
  { ...desc('Get the full order history.'), ...param('format') },
  'Large output control'
);
const overlap = desc(
  'Retrieve historical customer shipping addresses across international sales regions'
);
add(
  'BP-015',
  [overlap, { ...name('fetch_address'), ...overlap }],
  [
    overlap,
    {
      ...name('fetch_invoice'),
      ...desc('Calculate monthly invoices for outstanding overseas accounts'),
    },
  ],
  'Near-identical descriptions'
);
const rows = [];
for (const { id, problem, control, meaning } of cases.sort((a, b) =>
  a.id.localeCompare(b.id)
)) {
  const out = [];
  for (const set of [problem, control]) {
    const tools = [set].flat().map((p) => {
      const raw = structuredClone({ ...base, ...p });
      return {
        ...raw,
        source: { type: 'file', location: 'synthetic.json', raw },
      };
    });
    const r = await validate(tools, {
      discoverConfig: false,
      config: { specVersion: '2026-07-28', profile: 'governance' },
    });
    if (r.issues.some((x) => x.message.includes('failed to execute')))
      throw Error('Rule crashed in ' + id);
    out.push(r.issues.filter((x) => x.id === id));
  }
  const f = out[0][0];
  rows.push({
    id,
    meaning,
    trigger: out[0].length,
    control: out[1].length,
    authority: f?.provenance,
    severity: f?.severity,
    pass: !!f && !out[1].length,
  });
}
const ids = [
  ...readFileSync('docs/RULES.md', 'utf8').matchAll(/^### ([A-Z]+-\d+):/gm),
]
  .map((m) => m[1])
  .sort();
if (rows.length !== 57 || rows.map((x) => x.id).join() !== ids.join())
  throw Error('Check rule inventory');
console.log(JSON.stringify(rows, null, 2));
if (rows.some((x) => !x.pass)) process.exitCode = 1;
