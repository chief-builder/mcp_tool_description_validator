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
  const run = () => {
    const result = spawnSync(
      process.execPath,
      ['verification/check-validator.mjs'],
      { cwd: temp, encoding: 'utf8' }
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
  for (const [before, after, expected] of [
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
    writeFileSync(path, source.replace(before, after));
    const failed = run();
    writeFileSync(path, source);
    rows.push({
      before,
      after,
      expected,
      failed,
      detected: failed.includes(expected),
    });
  }
  console.log(JSON.stringify(rows, null, 2));
  if (rows.some((r) => !r.detected)) process.exitCode = 1;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
