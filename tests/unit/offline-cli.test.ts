import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { run } from '../../src/cli.js';
import { createSnapshot, serializeSnapshot } from '../../src/snapshot/index.js';

it('preserves offline target and ordinary output settings when config omits a target', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'snapshot-cli-'));
  const prior = process.exitCode;
  const output = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    const path = join(dir, 'snapshot.json'),
      config = join(dir, 'settings.yaml');
    const snapshot = createSnapshot(
      { tools: [{ name: 'echo', inputSchema: { type: 'string' } }] },
      { specVersion: '2025-11-25' }
    );
    await writeFile(path, serializeSnapshot(snapshot));
    await writeFile(config, 'profile: compliance\noutput:\n  format: json\n');
    await run([
      'node',
      'mcp-validate',
      '--snapshot',
      path,
      '--config',
      config,
      '--ci',
    ]);
    expect(process.exitCode).toBe(1);
    expect(output).toHaveBeenCalledOnce();
    expect(JSON.parse(output.mock.calls[0][0])).toMatchObject({
      valid: false,
      metadata: {
        validationProfile: 'compliance',
        mcpSpecVersion: '2025-11-25',
        configUsed: '',
      },
    });
  } finally {
    output.mockRestore();
    process.exitCode = prior;
    await rm(dir, { force: true, recursive: true });
  }
});
