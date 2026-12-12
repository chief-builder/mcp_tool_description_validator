import { describe, it, expect } from 'vitest';
import {
  validate,
  getToolDefinitions,
  createApp,
  analyzeTools,
  createDefaultLLMConfig,
  type ToolDefinition,
} from '../../src/index.js';
import { collectRules, parseRuleOverrides } from '../../src/cli.js';
const tool: ToolDefinition = {
  name: 'get_order',
  description: 'Returns an order by its identifier.',
  inputSchema: { type: 'object', properties: {} },
  source: { type: 'file', location: 'catalog.json', raw: {} },
};
const opts = { discoverConfig: false };
describe('assessment boundaries', () => {
  it('leaves empty catalogs unscored', async () => {
    expect(await validate([], opts)).toMatchObject({
      valid: true,
      compliant: false,
      specificationStatus: 'incomplete',
      summary: { maturityScore: null, maturityLevel: null },
    });
  });
  it('tracks disabled checks only when applicable', async () => {
    const rules = { 'SCH-009': false };
    expect(
      (await validate([tool], { ...opts, config: { rules } }))
        .specificationStatus
    ).toBe('incomplete');
    expect(
      (
        await validate([tool], {
          ...opts,
          config: { rules, specVersion: '2025-11-25' },
        })
      ).specificationStatus
    ).toBe('pass');
  });
  it('rejects an empty CLI setting', () => {
    expect(() => parseRuleOverrides(collectRules('SCH-005=', {}))).toThrow();
  });
  it('keeps a known violation even if another check was skipped', async () => {
    const broken = { ...tool, icons: [{}] } as ToolDefinition;
    expect(
      (
        await validate([broken], {
          ...opts,
          config: { rules: { 'SCH-005': false } },
        })
      ).specificationStatus
    ).toBe('fail');
  });
  it('rejects ambiguous name maps before any model request', async () => {
    await expect(
      analyzeTools([tool, tool], { config: createDefaultLLMConfig() })
    ).rejects.toThrow();
  });
  it('bounds wide HTTP data', async () => {
    const response = await createApp({ logger: () => {} }).request(
      '/validate',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tools: [{ ...tool, _meta: { values: Array(50001).fill(0) } }],
        }),
      }
    );
    expect(response.status).toBe(400);
  });
  it.each([
    [0, /cursor/],
    [10001, /10000/],
  ] as const)('bounds pagination for page size %i', async (size, message) => {
    const client = {
      listTools: async () => ({
        tools: Array(size).fill(tool),
        nextCursor: 'repeat',
      }),
    };
    await expect(
      getToolDefinitions(
        { client } as unknown as Parameters<typeof getToolDefinitions>[0],
        'fake'
      )
    ).rejects.toThrow(message);
  });
});

describe('SPEC-06 legacy property definitions', () => {
  for (const field of ['inputSchema', 'outputSchema'] as const) {
    it.each([true, false])(
      'checks ' + field + ' boolean %s only at the legacy root',
      async (flag) => {
        const run = async (
          specVersion: '2025-11-25' | '2026-07-28',
          value: unknown
        ) => {
          const item = {
            ...tool,
            [field]: { type: 'object', properties: { flag: value } },
          } as ToolDefinition;
          return validate([item], { ...opts, config: { specVersion } });
        };
        const legacy = await run('2025-11-25', flag);
        expect(legacy.specificationStatus).toBe('fail');
        expect(legacy.issues).toContainEqual(
          expect.objectContaining({
            id: 'SCH-011',
            path: field + '.properties.flag',
          })
        );
        expect((await run('2026-07-28', flag)).specificationStatus).toBe(
          'pass'
        );
        expect(
          (
            await run('2025-11-25', {
              type: 'object',
              properties: { nested: flag },
            })
          ).specificationStatus
        ).toBe('pass');
      }
    );
  }
});
