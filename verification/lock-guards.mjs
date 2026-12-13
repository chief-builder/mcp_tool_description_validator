import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createApp, validate } from '../dist/index.js';
const lock = { policyVersion: 1, lock: true };
const dir = mkdtempSync(join(tmpdir(), 'lock-'));
try {
  const probe = async (options) => {
    try {
      await validate([], { operatorPolicy: lock, ...options });
      return false;
    } catch (e) {
      return /Policy conflict/.test(e.message);
    }
  };
  const path = join(dir, 'config.json');
  writeFileSync(path, JSON.stringify({ rules: { 'SEC-005': false } }));
  const app = createApp({ operatorPolicy: lock, logger: () => {} });
  const post = async (body) =>
    app.request('/validate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tools: [], ...body }),
    });
  const missing = spawnSync(
    process.execPath,
    [
      'bin/mcp-validate.js',
      'examples/polished-tools.json',
      '--policy',
      join(dir, 'missing'),
    ],
    { timeout: 8000, encoding: 'utf8' }
  );
  console.log(
    JSON.stringify({
      lockMissing:
        missing.status === 2 && /operator policy/.test(missing.stderr),
      lockRoot: (await post({ operatorPolicy: lock })).status === 400,
      lockRequest:
        (await post({ config: { rules: { 'SEC-005': false } } })).status ===
        400,
      lockProfile: await probe({ config: { profile: 'compliance' } }),
      lockFile: await probe({
        configPath: path,
        config: { rules: { 'SEC-005': true } },
      }),
      lockControl:
        (await post({ config: { profile: 'governance' } })).status === 200,
    })
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
