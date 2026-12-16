import { validate } from '../core/validator.js';
import {
  checkLayer,
  lockedConfig,
  parseOperatorPolicy,
  validateRequestConfig,
  type ConfigOverrides,
  type OperatorPolicy,
} from '../core/config.js';
import type { ToolDefinition, ValidationResult } from '../types/index.js';
import { copyJson, plainOptions } from './data.js';
import {
  parseSnapshot,
  verifySnapshot,
  type CatalogSnapshot,
} from './index.js';

export type SnapshotConfig = Omit<ConfigOverrides, 'llm'>;
export interface ValidateSnapshotOptions {
  config?: SnapshotConfig;
  /** Trusted application setting. Never forward network input here. */
  operatorPolicy?: OperatorPolicy;
}

export class SnapshotInputError extends Error {
  constructor() {
    super('Invalid snapshot or incompatible configuration');
  }
}

// Keep every source separate until conflicts have been checked. Never use
// source labels, discovery arguments or config paths from an imported file.
export function prepareSnapshot(
  input: unknown,
  options: ValidateSnapshotOptions = {},
  base?: SnapshotConfig
) {
  try {
    const supplied = plainOptions(options);
    if (
      Reflect.ownKeys(supplied).some(
        (k) => k !== 'config' && k !== 'operatorPolicy'
      )
    )
      throw new SnapshotInputError();
    const snapshot =
      typeof input === 'string' ? parseSnapshot(input) : verifySnapshot(input);
    const target = snapshot.specVersion;
    const operatorPolicy =
      supplied.operatorPolicy === undefined
        ? undefined
        : parseOperatorPolicy(supplied.operatorPolicy);
    const locked = operatorPolicy && lockedConfig(operatorPolicy);
    const overrides =
      supplied.config === undefined
        ? {}
        : validateRequestConfig(copyJson(supplied.config));
    for (const layer of [base, overrides]) {
      if (!layer) continue;
      if (layer.specVersion !== undefined && layer.specVersion !== target)
        throw new SnapshotInputError();
      if (locked) checkLayer(locked, layer);
    }
    const config: SnapshotConfig = {
      ...base,
      ...overrides,
      specVersion: target,
      rules: { ...base?.rules, ...overrides.rules },
      output: { ...base?.output, ...overrides.output },
    };
    // The lock fixes a default target even when the document omits it.
    if (locked) checkLayer(locked, config);
    const tools = snapshot.catalog.tools.map(
      (raw, index) =>
        ({
          ...raw,
          source: { type: 'file', location: 'catalog/tools/' + index, raw },
        }) as ToolDefinition
    );
    return {
      snapshot,
      ruleSettings: locked?.rules ?? config.rules ?? {},
      config,
      run: () =>
        validate(tools, { discoverConfig: false, config, operatorPolicy }),
    };
  } catch {
    throw new SnapshotInputError();
  }
}

/** Check a snapshot against its embedded revision without discovery or model calls. */
export async function validateSnapshot(
  input: string | CatalogSnapshot,
  options: ValidateSnapshotOptions = {}
): Promise<ValidationResult> {
  return prepareSnapshot(input, options).run();
}
