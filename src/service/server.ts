/**
 * HTTP Service Module
 *
 * Hono-based HTTP server providing REST API endpoints for MCP tool validation.
 * Exposes POST /validate, POST /validate-snapshot and GET /health.
 *
 * The service is meant for local or trusted-network use (it has no
 * authentication). Request bodies are untrusted: they are size-limited,
 * must be JSON, and may only override rule and reporting settings.
 */

import {
  prepareSnapshot,
  SnapshotInputError,
  type SnapshotConfig,
} from '../snapshot/validate.js';
import { parseJson } from '../snapshot/data.js';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { serve, type ServerType } from '@hono/node-server';
import { validate } from '../core/validator.js';
import {
  snapshotServerConfig,
  parseOperatorPolicy,
  lockedConfig,
  checkLayer,
  validateUserConfig,
  type OperatorPolicy,
  validateRequestConfig,
  type ConfigOverrides,
} from '../core/config.js';
import { VERSION } from '../version.js';
import type { ToolDefinition, ValidatorConfig } from '../types/index.js';

/** Default host the service binds to. */
export const DEFAULT_HOST = 'localhost';
/** Default port the service listens on. */
export const DEFAULT_PORT = 8080;
/** Default maximum request body size in bytes (1 MiB). */
export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;
/** Default maximum number of tool definitions per request. */
export const DEFAULT_MAX_TOOLS = 1000;

/**
 * Request body for the /validate endpoint.
 */
export interface ValidateRequest {
  /** Array of tool definitions to validate */
  tools: ToolDefinition[];
  /** Optional, untrusted configuration overrides supplied in the request. */
  config?: unknown;
}

/** A structured log entry. Never contains request bodies or headers. */
export interface LogEntry {
  level: 'info' | 'error';
  msg: string;
  [key: string]: unknown;
}

/** Receives structured log entries from the service. */
export type Logger = (entry: LogEntry) => void;

/** Default logger: one JSON object per line on stdout/stderr. */
export const jsonLineLogger: Logger = (entry) => {
  const line = JSON.stringify({ time: new Date().toISOString(), ...entry });
  if (entry.level === 'error') {
    console.error(line);
  } else {
    console.log(line);
  }
};

/** Options for creating the HTTP application. */
export interface CreateAppOptions {
  /** Trusted server startup input only. */
  operatorPolicy?: OperatorPolicy;
  /**
   * Server-side base configuration, resolved once at startup. Requests
   * overlay their own overrides on top of it. When omitted, the built-in
   * defaults are used; the working directory is never searched per request.
   */
  config?: ValidatorConfig;
  /** Explicit snapshot defaults. The CLI uses this to exclude ambient config. */
  snapshotConfig?: SnapshotConfig;
  /** Maximum request body size in bytes. */
  maxBodyBytes?: number;
  /** Maximum number of tool definitions per request. */
  maxTools?: number;
  /** Structured logger (defaults to JSON lines on stdout/stderr). */
  logger?: Logger;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Overlay request overrides on the server's base configuration. The base
 * LLM settings are removed at the call site. Requests cannot supply any.
 */
function mergeRequestConfig(
  base: ConfigOverrides | undefined,
  overrides: ConfigOverrides | undefined
): ConfigOverrides | undefined {
  if (!base) return overrides;
  if (!overrides) return base;
  return {
    ...base,
    ...overrides,
    rules: { ...base.rules, ...(overrides.rules ?? {}) },
    output: { ...base.output, ...(overrides.output ?? {}) },
    llm: base.llm,
  };
}

// Bound the actual stream even when the declared byte count is smaller.
async function snapshotBody(request: Request, limit: number) {
  if (Number(request.headers.get('content-length')) > limit) return null;
  const reader = request.body?.getReader();
  if (!reader) throw new SnapshotInputError();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0,
    text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

/**
 * Create and configure the Hono application.
 *
 * @returns Configured Hono application for validation and health checks
 */
export function createApp(options: CreateAppOptions = {}) {
  const operatorPolicy =
    options.operatorPolicy === undefined
      ? undefined
      : parseOperatorPolicy(options.operatorPolicy);
  const locked = operatorPolicy && lockedConfig(operatorPolicy);
  const base =
    options.config &&
    (locked
      ? validateUserConfig(options.config, 'server configuration')
      : snapshotServerConfig(options.config));
  if (locked && base) checkLayer(locked, base);
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  const maxTools = options.maxTools ?? DEFAULT_MAX_TOOLS;
  const log = options.logger ?? jsonLineLogger;

  const app = new Hono();

  // Request log: method, path, status and duration only.
  app.use('*', async (c, next) => {
    const start = Date.now();
    await next();
    log({
      level: 'info',
      msg: 'request',
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Date.now() - start,
    });
  });

  // Health check endpoint
  app.get('/health', (c) => {
    return c.json({
      status: 'healthy',
      version: VERSION,
    });
  });

  // Only trusted host settings enter the base layer. Never forward a model.
  const { llm: _ignored, ...hostSettings }: ConfigOverrides =
    options.snapshotConfig ?? base ?? {};
  // Preserve legacy startup checks when only the ordinary host is configured.
  const snapshotBase =
    options.snapshotConfig === undefined
      ? undefined
      : validateRequestConfig(hostSettings);
  if (locked && snapshotBase) checkLayer(locked, snapshotBase);
  app.post('/validate-snapshot', async (c) => {
    const media = c.req
      .header('content-type')
      ?.split(';')[0]
      .trim()
      .toLowerCase();
    if (media !== 'application/json')
      return c.json({ error: 'Expected application/json' }, 415);
    let job: ReturnType<typeof prepareSnapshot>;
    try {
      const text = await snapshotBody(
        c.req.raw,
        Math.min(maxBodyBytes, DEFAULT_MAX_BODY_BYTES)
      );
      if (text === null)
        return c.json({ error: 'Snapshot request too large' }, 413);
      const body = parseJson(text, 50_000);
      if (
        !isPlainObject(body) ||
        !Object.hasOwn(body, 'snapshot') ||
        !isPlainObject(body.snapshot) ||
        Object.keys(body).some((key) => key !== 'snapshot' && key !== 'config')
      )
        throw new SnapshotInputError();
      const catalog = body.snapshot.catalog;
      if (
        isPlainObject(catalog) &&
        Array.isArray(catalog.tools) &&
        catalog.tools.length > Math.min(maxTools, DEFAULT_MAX_TOOLS)
      )
        throw new SnapshotInputError();
      job = prepareSnapshot(
        body.snapshot,
        { config: body.config as SnapshotConfig | undefined, operatorPolicy },
        snapshotBase ?? validateRequestConfig(hostSettings)
      );
    } catch {
      return c.json({ error: 'Invalid snapshot or configuration' }, 400);
    }
    try {
      return c.json(await job.run());
    } catch {
      return c.json({ error: 'Snapshot validation failed' }, 500);
    }
  });

  // Validation endpoint
  app.post(
    '/validate',
    bodyLimit({
      maxSize: maxBodyBytes,
      onError: (c) =>
        c.json({ error: `Request body exceeds ${maxBodyBytes} bytes` }, 413),
    }),
    async (c) => {
      // Requiring JSON also forces a CORS preflight for cross-origin
      // browser requests, which this service does not answer.
      const contentType = c.req.header('content-type') ?? '';
      if (!contentType.toLowerCase().startsWith('application/json')) {
        return c.json({ error: 'Content-Type must be application/json' }, 415);
      }

      let body: unknown;
      try {
        body = await c.req.json();
      } catch {
        return c.json({ error: 'Invalid request: malformed JSON' }, 400);
      }

      if (!isPlainObject(body) || !Array.isArray(body.tools)) {
        return c.json({ error: 'Invalid request: tools array required' }, 400);
      }
      // Check the entire parsed tree iteratively before recursive processing.
      const pending = [{ value: body as unknown, depth: 1 }];
      let count = 1;
      while (pending.length) {
        const { value, depth } = pending.pop()!;
        if (value === null || typeof value !== 'object') continue;
        if (depth > 64)
          return c.json({ error: 'Request nesting exceeds 64 levels' }, 400);
        for (const child of Object.values(value)) {
          if (++count > 50000)
            return c.json({ error: 'Request exceeds 50000 values' }, 400);
          pending.push({ value: child, depth: depth + 1 });
        }
      }
      const tools: unknown[] = body.tools;
      if (tools.length > maxTools) {
        return c.json(
          { error: `Invalid request: at most ${maxTools} tools per request` },
          400
        );
      }
      const badIndex = tools.findIndex((tool) => !isPlainObject(tool));
      if (badIndex !== -1) {
        return c.json(
          { error: `Invalid request: tools[${badIndex}] must be an object` },
          400
        );
      }

      let overrides: ConfigOverrides | undefined;
      try {
        if (
          ['operatorPolicy', 'policy', 'lock', 'exceptions'].some((key) =>
            Object.hasOwn(body, key)
          )
        )
          throw new Error('Operator settings are not request options');
        overrides =
          body.config === undefined
            ? undefined
            : validateRequestConfig(body.config);
        if (locked && overrides) checkLayer(locked, overrides);
      } catch (error) {
        return c.json(
          {
            error: 'Invalid request configuration',
            message: error instanceof Error ? error.message : 'Unknown error',
          },
          400
        );
      }

      // Preserve source labels for compatibility. The request defines the schema.
      const toolsWithSource = (tools as ToolDefinition[]).map(
        (tool, index) => ({
          ...tool,
          source: {
            type:
              tool.source?.type === 'server'
                ? ('server' as const)
                : ('file' as const),
            location:
              typeof tool.source?.location === 'string'
                ? tool.source.location
                : `request[${index}]`,
            raw: { ...tool, source: undefined },
          },
        })
      );

      try {
        const result = await validate(toolsWithSource, {
          config: {
            ...mergeRequestConfig(base, overrides),
            llm: undefined,
          },
          discoverConfig: false,
          operatorPolicy,
        });
        return c.json(result);
      } catch (error) {
        // Log the detail server-side; do not echo internals to the caller.
        log({
          level: 'error',
          msg: 'validation failed',
          error: error instanceof Error ? error.message : String(error),
        });
        return c.json({ error: 'Validation failed' }, 500);
      }
    }
  );

  return app;
}

/** Options for starting the HTTP service programmatically. */
export interface StartServerOptions extends CreateAppOptions {
  /** Port number to listen on. */
  port?: number;
  /** Hostname to bind to. */
  host?: string;
}

/** Start the HTTP service using an options object. */
export function startServer(options?: StartServerOptions): ServerType;
/** Start the HTTP service using positional port and hostname arguments. */
export function startServer(port?: number, hostname?: string): ServerType;
export function startServer(
  optionsOrPort: StartServerOptions | number = {},
  positionalHostname?: string
): ServerType {
  const options: StartServerOptions =
    typeof optionsOrPort === 'number'
      ? { port: optionsOrPort, host: positionalHostname }
      : optionsOrPort;
  const port = options.port ?? DEFAULT_PORT;
  const host = options.host ?? DEFAULT_HOST;
  const log = options.logger ?? jsonLineLogger;
  const app = createApp(options);

  return serve({ fetch: app.fetch, port, hostname: host }, (info) => {
    log({
      level: 'info',
      msg: 'listening',
      url: `http://${host}:${info.port}`,
      version: VERSION,
    });
  });
}
