// Run from the root of a built validator checkout with Node 22.18+.
// Reads synthetic fixtures only, with no model calls or network access.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
const { validateFile, createApp, formatSarifOutput, validate } = await import(
  pathToFileURL(resolve('dist/index.js'))
);
const dir = mkdtempSync(join(tmpdir(), 'mcp-review-'));
const file = join(dir, 'tool.json');
const app = createApp({ logger: () => {} });
const tests = [];
const check = (id, expected, actual) =>
  tests.push({
    id,
    expected,
    actual,
    pass: JSON.stringify(actual) === JSON.stringify(expected),
  });
const modern = '2026-07-28',
  legacy = '2025-11-25';
const tool = JSON.parse(readFileSync('examples/polished-tools.json', 'utf8'))
  .tools[0];
const bad = { ...tool, inputSchema: { ...tool.inputSchema, type: 'string' } };
const api = async (tools, config = {}) =>
  app.request('/validate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tools, config }),
  });
async function run(t, config = {}) {
  writeFileSync(file, JSON.stringify(t));
  return validateFile(file, { config, discoverConfig: false });
}
try {
  for (const v of [modern, legacy]) {
    for (const [id, patch, expected] of [
      ['control', {}, true],
      ['input type', { inputSchema: bad.inputSchema }, false],
      ['description', { description: 7 }, false],
      ['title', { title: 7 }, false],
      ['hint', { annotations: { readOnlyHint: 'yes' } }, false],
      ['icon missing src', { icons: [{}] }, false],
      ['string output', { outputSchema: { type: 'string' } }, v === modern],
      [
        'invalid schema',
        {
          inputSchema: { type: 'object', properties: { id: { type: 'xyz' } } },
        },
        false,
      ],
      [
        'invalid header',
        {
          inputSchema: {
            type: 'object',
            properties: { id: { type: 'string', 'x-mcp-header': 'bad name' } },
          },
        },
        v === legacy,
      ],
    ]) {
      const r = await run(
        { ...tool, ...patch },
        { specVersion: v, profile: 'compliance' }
      );
      check(v + ' ' + id, expected, r.compliant);
    }
  }
  for (const severity of ['warning', false]) {
    const config = { rules: { 'SCH-005': severity } };
    const r = await run(bad, config);
    // Contract invariant for Option D. Policy may pass, but an unchecked
    // or known-invalid input must never be reported as fully compliant.
    check(
      'file no unconditional pass ' + severity,
      false,
      r.compliant === true
    );
    const http = await (await api([bad], config)).json();
    check(
      'HTTP no unconditional pass ' + severity,
      false,
      http.compliant === true
    );
  }
  check(
    'legacy execution shape',
    false,
    (await run({ ...tool, execution: 9 }, { specVersion: legacy })).compliant
  );
  const first = await (await api([tool])).json();
  const second = await (await api([{ ...tool, source: { raw: {} } }])).json();
  check(
    'HTTP result independent of caller provenance',
    first.issues.map((i) => i.id),
    second.issues.map((i) => i.id)
  );
  const x = await run(bad);
  const sarif = JSON.parse(formatSarifOutput(x)).runs[0].results;
  check(
    'SARIF carries rule and authority',
    true,
    sarif.some(
      (i) =>
        i.ruleId === 'SCH-005' && i.properties.provenance === 'specification'
    )
  );
  check(
    'HTTP rejects invalid request config',
    400,
    (await api([tool], { rules: { 'UNKNOWN-099': true } })).status
  );
  check(
    'HTTP diagnoses missing name',
    true,
    (
      await (await api([{ inputSchema: { type: 'object' } }])).json()
    ).issues.some((i) => i.id === 'SCH-001')
  );
  const a = {
    ...tool,
    source: { type: 'file', location: 'example.json', raw: tool },
  };
  check(
    'duplicate names via two objects',
    true,
    (await validate([a, { ...a }], { discoverConfig: false })).issues.some(
      (i) => i.id === 'NAM-007'
    )
  );
  check(
    'duplicate names via repeated object',
    true,
    (await validate([a, a], { discoverConfig: false })).issues.some(
      (i) => i.id === 'NAM-007'
    )
  );
  for (const [profile, exit, errors] of [
    ['governance', 1, 9],
    ['compliance', 0, 0],
  ]) {
    const c = spawnSync(
      process.execPath,
      [
        'bin/mcp-validate.js',
        'examples/needs-work-tools.json',
        '--profile',
        profile,
        '--ci',
        '--format',
        'json',
      ],
      { encoding: 'utf8' }
    );
    const j = JSON.parse(c.stdout);
    check(profile + ' CLI exit', exit, c.status);
    check(
      profile + ' policy errors (v0.2 snapshot)',
      errors,
      j.summary.issuesBySeverity.error
    );
    check(profile + ' compliant', true, j.compliant);
    check(profile + ' finding count (v0.2 snapshot)', 35, j.issues.length);
  }
  const failed = tests.filter((t) => !t.pass).length;
  console.log(
    JSON.stringify(
      {
        node: process.version,
        version: x.metadata.validatorVersion,
        total: tests.length,
        passed: tests.length - failed,
        failed,
        tests,
      },
      null,
      2
    )
  );
  if (failed) process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
