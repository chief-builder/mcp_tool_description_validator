// Run after npm run assess. Only the disposable copy of dist is changed.
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
const temp = mkdtempSync('.mutation-');
try {
  for (const f of ['package.json', 'bin', 'dist', 'examples', 'verification'])
    cpSync(f, join(temp, f), { recursive: true });
  const run = (target) => {
    if (target) {
      const args = target.startsWith('report')
        ? ['verification/reports.mjs', '.', target]
        : target.startsWith('offline')
          ? ['verification/offline-guards.mjs', target]
          : target.startsWith('snapshot')
            ? ['verification/snapshot.mjs', target]
            : target.startsWith('exception')
              ? ['verification/exception-guards.mjs', '--probe']
              : target.startsWith('lock')
                ? ['verification/lock-guards.mjs']
                : target.startsWith('policy')
                  ? ['verification/policy-guards.mjs']
                  : target.includes('-')
                    ? ['verification/discovery.mjs', '--probe', target]
                    : ['verification/guard-probes.mjs'];
      const probe = spawnSync(process.execPath, args, {
        cwd: temp,
        encoding: 'utf8',
        timeout: 30000,
      });
      if (probe.error || probe.status !== 0)
        throw probe.error ?? new Error(probe.stderr || 'Probe failed');
      const data = JSON.parse(probe.stdout);
      if (Array.isArray(data)) return data[0].accepted === null ? [] : [target];
      return Object.entries(data)
        .filter(([, passed]) => !passed)
        .map(([key]) => key);
    }
    const result = spawnSync(
      process.execPath,
      ['verification/check-validator.mjs'],
      { cwd: temp, encoding: 'utf8', timeout: 90000 }
    );
    if (result.error || result.signal)
      throw result.error ?? new Error(result.signal);
    const report = JSON.parse(result.stdout);
    if (report.total !== 37)
      throw new Error('Review the regression suite size');
    return report.tests.filter((t) => !t.pass).map((t) => t.id);
  };
  if (run().length) throw new Error('Clean control failed');
  const rows = [];
  for (const [before, after, expected, guard] of [
    [
      'reportSchema.parse(data)',
      'reportSchema.parse({...data,reportVersion:1})',
      'reportVersion',
      true,
    ],
    [
      'reportSchema.parse(data)',
      'reportSchema.parse(Object.fromEntries(Object.entries(data).filter(([key])=>key!=="reason")))',
      'reportStrict',
      true,
    ],
    [
      '? parseJson(input) : copyJson(input)',
      '? JSON.parse(input) : copyJson(input)',
      'reportKeys',
      true,
    ],
    ['rules.size === r.settings.rules.length', 'true', 'reportRules', true],
    [
      'same(disabled, r.skippedSpecificationRules)',
      'true',
      'reportSkipped',
      true,
    ],
    ['same(aggregateResults(groups), r.summary)', 'true', 'reportCounts', true],
    ['r.valid === (errors === 0)', 'true', 'reportValid', true],
    [
      'r.specificationStatus === (violation',
      'true || r.specificationStatus === (violation',
      'reportStatus',
      true,
    ],
    ['allowed === (blockingErrors === 0)', 'true', 'reportGate', true],
    [
      'f?.severity === "error" && !f.incomplete',
      'true && !f.incomplete',
      'reportReference',
      true,
    ],
    [
      '!input.length && !settings.length',
      '!settings.length',
      'reportInput',
      true,
    ],
    [
      '!findings.length && !outcomesChanged.length',
      '!findings.length',
      'reportExpiry',
      true,
    ],

    [
      'checkConsistency(report);',
      'checkConsistency(report);report.reason="PRIVATE-REASON";',
      'reportPrivacy',
      true,
    ],
    [': verifySnapshot(input);', ': input;', 'offlineObject', true],
    ['layer.specVersion !== target', 'false', 'offlineTarget', true],
    [
      'Object.keys(body).some((key) => key !== "snapshot" && key !== "config")',
      'false',
      'offlineAuthority',
      true,
    ],
    [
      'validateRequestConfig(copyJson(supplied.config))',
      'copyJson(supplied.config)',
      'offlineConfig',
      true,
    ],
    ['size > limit', 'size > limit + 1', 'offlineBytes', true],
    [
      'checkLimits(stack.length, ++count)',
      'checkLimits(stack.length - 1, ++count)',
      'offlineDepth',
      true,
    ],
    ['parseJson(text, 5e4)', 'parseJson(text, 50001)', 'offlineCount', true],
    [
      'catalog.tools.length > Math.min(maxTools, DEFAULT_MAX_TOOLS)',
      'catalog.tools.length > Math.min(maxTools, DEFAULT_MAX_TOOLS) + 1',
      'offlineTools',
      true,
    ],
    ['media !== "application/json"', 'false', 'offlineMedia', true],
    [
      'location: "catalog/tools/" + index',
      'location: process.cwd()',
      'offlineSource',
      true,
    ],
    [
      'discoverConfig: false, config, operatorPolicy',
      'discoverConfig: true, config, operatorPolicy',
      'offlineAmbient',
      true,
    ],
    ['if (locked) checkLayer(locked, config);', 'void 0;', 'offlineLock', true],

    [
      'decimalKey(text) !== decimalKey(String(value))',
      'false',
      'snapshotPrecision',
      true,
    ],
    ['} = plainOptions(options);', '} = options;', 'snapshotOptions', true],
    [
      'verify && data.contentHash !== contentHash',
      'false',
      'snapshotHash',
      true,
    ],
    ['!names || names.has(name)', '!names', 'snapshotKeys', true],
    ['size > MAX_BYTES', 'false', 'snapshotSize', true],
    [
      'depth > MAX_DEPTH || count > MAX_VALUES',
      'count > MAX_VALUES',
      'snapshotDepth',
      true,
    ],
    [
      'depth > MAX_DEPTH || count > MAX_VALUES',
      'depth > MAX_DEPTH',
      'snapshotCount',
      true,
    ],
    ['maxItems: 1e4', 'maxItems: 10001', 'snapshotTools', true],
    ['if (!shape(data)) invalid();', 'void 0;', 'snapshotSource', true],
    ['Number.isSafeInteger(v)', 'true', 'snapshotNumber', true],
    [
      'const d = Object.getOwnPropertyDescriptor(v, key);',
      'const d = {enumerable:true,value:v[key]};',
      'snapshotGetter',
      true,
    ],
    ['Object.hasOwn(record, key.value)', 'false', 'snapshotYaml', true],
    [
      'await link(temporary, path);',
      'await writeFile(path, text);',
      'snapshotOverwrite',
      true,
    ],
    ['fieldValue(tool, "source")', 'tool.source', 'exceptionAccessor', true],
    [
      'Object.getOwnPropertyDescriptor(tools, index)',
      '{value:tools[index],enumerable:true}',
      'exceptionElement',
      true,
    ],
    [
      'item.catalogDigest !== identity.digest',
      'false',
      'exceptionDigest',
      true,
    ],
    ['identity.counts.get(item.tool) !== 1', 'false', 'exceptionUnique', true],
    [
      'now < Date.parse(item.expiresAt)',
      'now <= Date.parse(item.expiresAt)',
      'exceptionExpiry',
      true,
    ],
    ['!executionFailed(issue) &&', 'true &&', 'exceptionCrash', true],
    [
      '!issue.incomplete && !executionFailed(issue)',
      'true && !executionFailed(issue)',
      'exceptionIncomplete',
      true,
    ],
    [
      '(issue.provenance === "governance" || issue.provenance === "heuristic")',
      'true',
      'exceptionSpec',
      true,
    ],
    [
      '{ id: match.id, issueIndex,',
      '{ reason: match.reason, id: match.id, issueIndex,',
      'exceptionRedact',
      true,
    ],
    [
      'const summary = aggregateResults(toolResults);',
      'const summary = aggregateResults(toolResults.map(t => ({...t,issues: t.issues.filter(i=>i.id!=="SEC-005")})));',
      'exceptionScore',
      true,
    ],
    [
      'result.policyDecision?.allowed ?? result.valid',
      'result.valid',
      'exceptionCI',
      true,
    ],
    [
      'throw new Error("Invalid or unreadable operator policy");',
      'return undefined;',
      'lockMissing',
      true,
    ],
    [
      'throw new Error("Operator settings are not request options");',
      'void 0;',
      'lockRoot',
      true,
    ],
    [
      'if (locked && overrides) checkLayer(locked, overrides);',
      'void 0;',
      'lockRequest',
      true,
    ],
    [
      'layer[field] !== base[field]',
      'field !== "profile" && layer[field] !== base[field]',
      'lockProfile',
      true,
    ],
    ['checkLayer(base, layer);', 'void 0;', 'lockFile', true],
    [
      '.literal(1, { error: "Expected policyVersion 1" })',
      '.custom(value => value === 1 || value === "1")',
      'policyString',
      true,
    ],
    [
      'policyVersionSchema.safeParse(policyVersion)',
      'policyVersionSchema.safeParse(undefined)',
      'policyBase',
      true,
    ],
    [
      'requestConfigSchema.safeParse(raw)',
      'requestConfigSchema.safeParse({...raw,policyVersion:1})',
      'policyRequest',
      true,
    ],
    [
      'userConfigSchema.omit({ llm: true })',
      'userConfigSchema',
      'policyLLM',
      true,
    ],
    ['if (seen.has(next))', 'if (false)', 'cycle', true],
    [
      '      signal,',
      '      signal: AbortSignal.timeout(timeout),',
      'deadline',
      true,
    ],
    [
      'raw: { ...tool, source: void 0 }',
      'raw: tool.source?.raw',
      'source',
      true,
    ],
    ['llm: void 0', 'llm: options.config?.llm', 'noModel', true],
    ...[
      ['cli', '""'],
      ['library', 'void 0'],
    ].flatMap(([consumer, model]) => {
      const original = 'model: ' + model + ', apiKey: void 0, baseUrl: void 0';
      return [
        ['Key', ', apiKey: void 0'],
        ['URL', ', baseUrl: void 0'],
      ].map(([suffix, field]) => [
        original,
        original.replace(field, ''),
        consumer + suffix,
        true,
      ]);
    }),
    ['if (depth > 64)', 'if (depth > 65)', 'depth', true],
    ['if (++count > 5e4)', 'if (++count > 50001)', 'count', true],
    [
      'if (received > MAX_RESPONSE_BYTES)',
      'if (received > MAX_RESPONSE_BYTES + 1)',
      'http-bytes-8388609',
      true,
    ],
    [
      'if (frameBytes > MAX_RESPONSE_BYTES)',
      'if (frameBytes > MAX_RESPONSE_BYTES + 1)',
      'stdio-bytes-8388609',
      true,
    ],
    [
      'if (total > MAX_DISCOVERY_TOOLS)',
      'if (total > MAX_DISCOVERY_TOOLS + 1)',
      'http-tools-10001',
      true,
    ],
    [
      '(i.originalSeverity ?? i.severity)',
      'i.severity',
      'file no unconditional pass warning',
    ],
    [
      'skippedSpecificationRules.length > 0',
      'false',
      'HTTP no unconditional pass false',
    ],
    [
      'ctx.toolIndex ?? ctx.allTools.indexOf(tool)',
      'ctx.allTools.indexOf(tool)',
      'duplicate names via repeated object',
    ],
  ]) {
    const chunks = readdirSync(join(temp, 'dist'))
      .filter((f) => f.endsWith('.js'))
      .map((f) => join(temp, 'dist', f))
      .filter((f) => readFileSync(f, 'utf8').includes(before));
    if (chunks.length !== 1)
      throw new Error('Recheck built mutation site ' + before);
    const path = chunks[0];
    const source = readFileSync(path, 'utf8');
    const target = guard ? expected : undefined;
    if (guard && run(target).length)
      throw new Error('Baseline failed ' + expected);
    let failed;
    try {
      writeFileSync(path, source.replace(before, after));
      failed = run(target);
    } finally {
      writeFileSync(path, source);
    }
    if (run(target).length) throw new Error('Restoration failed ' + expected);
    rows.push({
      before,
      after,
      expected,
      failed,
      detected: failed.includes(expected) && (!guard || failed.length === 1),
    });
  }
  const replay = spawnSync(
    process.execPath,
    ['--import', 'tsx', 'verification/replay-mutations.mjs'],
    { encoding: 'utf8', timeout: 60000 }
  );
  if (replay.error || replay.status !== 0)
    throw replay.error ?? new Error(replay.stderr || 'Replay controls failed');
  rows.push(...JSON.parse(replay.stdout));
  console.log(JSON.stringify(rows, null, 2));
  if (rows.some((r) => !r.detected)) process.exitCode = 1;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
