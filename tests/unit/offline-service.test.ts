import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { run } from '../../src/cli.js';
import {
  startServer,
  createApp,
  type StartServerOptions,
} from '../../src/service/server.js';
import { createSnapshot } from '../../src/snapshot/index.js';

vi.mock('../../src/service/server.js', async (original) => ({
  ...(await original<typeof import('../../src/service/server.js')>()),
  startServer: vi.fn(() => ({ on: vi.fn() })),
}));

it('keeps explicit serve settings separate from default target and host model', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'snapshot-serve-'));
  try {
    const config = join(dir, 'host.json');
    await writeFile(
      config,
      JSON.stringify({
        profile: 'compliance',
        llm: { enabled: true, model: 'private', provider: 'openai' },
      })
    );
    await run(['node', 'mcp-validate', 'serve', '--config', config]);
    expect(startServer).toHaveBeenCalledOnce();
    const options = vi.mocked(startServer).mock
      .calls[0][0] as unknown as StartServerOptions;
    expect(options.snapshotConfig).toEqual({ profile: 'compliance' });
    const snapshot = createSnapshot(
      { tools: [] },
      { specVersion: '2025-11-25' }
    );
    const res = await createApp({ ...options, logger: () => {} }).request(
      '/validate-snapshot',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ snapshot }),
      }
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      metadata: {
        validationProfile: 'compliance',
        mcpSpecVersion: '2025-11-25',
        llmAnalysisUsed: false,
      },
    });
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
});
