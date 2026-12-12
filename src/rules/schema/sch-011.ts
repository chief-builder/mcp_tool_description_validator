/**
 * SCH-011: Optional tool metadata must match the MCP Tool schema
 *
 * Validates the finalized 2026-07-28 shapes for top-level title, annotations,
 * and _meta. Icon fields are validated by BP-010.
 */

import type { Rule } from '../types.js';
import type { ValidationIssue } from '../../types/index.js';
import { isSchemaObject } from '../utils/schema-walker.js';

const BOOLEAN_HINTS = [
  'readOnlyHint',
  'destructiveHint',
  'idempotentHint',
  'openWorldHint',
] as const;

const rule: Rule = {
  id: 'SCH-011',
  category: 'schema',
  defaultSeverity: 'error',
  description: 'Optional tool metadata must match the MCP Tool schema',
  documentation:
    'https://modelcontextprotocol.io/specification/2026-07-28/server/tools#tool',

  check(tool, ctx) {
    const issues: ValidationIssue[] = [];
    const raw = tool as unknown as Record<string, unknown>;

    const emit = (path: string, message: string, suggestion: string): void => {
      issues.push({
        id: this.id,
        category: this.category,
        severity: this.defaultSeverity,
        message,
        tool: typeof tool.name === 'string' ? tool.name : '(unnamed)',
        path,
        suggestion,
        documentation:
          ctx.specVersion === '2025-11-25'
            ? 'https://modelcontextprotocol.io/specification/2025-11-25/schema#tool'
            : this.documentation,
      });
    };

    if (ctx.specVersion === '2025-11-25') {
      if (
        isSchemaObject(raw.outputSchema) &&
        raw.outputSchema.type !== 'object'
      ) {
        emit(
          'outputSchema.type',
          'Legacy outputSchema must have type "object"',
          'Use an object root for this revision'
        );
      }
      // The legacy Tool definition constrains only direct property entries.
      for (const field of ['inputSchema', 'outputSchema'] as const) {
        const schema = raw[field];
        if (!isSchemaObject(schema) || !isSchemaObject(schema.properties))
          continue;
        for (const [name, value] of Object.entries(schema.properties)) {
          // SCH-004 already reports non-schema primitives.
          if (typeof value === 'boolean') {
            emit(
              field + '.properties.' + name,
              'Legacy MCP requires an object for each top-level property schema',
              value
                ? 'Use {} to allow any value'
                : 'Use {"not": {}} to reject all values'
            );
          }
        }
      }
      const execution = raw.execution;
      if (execution !== undefined) {
        if (!isSchemaObject(execution))
          emit(
            'execution',
            'Legacy execution metadata must be an object',
            'Use a ToolExecution object'
          );
        else if (
          execution.taskSupport !== undefined &&
          !['forbidden', 'optional', 'required'].includes(
            execution.taskSupport as string
          )
        ) {
          emit(
            'execution.taskSupport',
            'Invalid task support setting',
            'Choose forbidden, optional or required'
          );
        }
      }
    }
    if (raw.title !== undefined && typeof raw.title !== 'string') {
      emit(
        'title',
        'Tool "title" must be a string when provided',
        'Use a human-readable string title or remove the field'
      );
    }

    if (raw.annotations !== undefined) {
      if (!isSchemaObject(raw.annotations)) {
        emit(
          'annotations',
          'Tool "annotations" must be an object when provided',
          'Provide an annotations object or remove the field'
        );
      } else {
        if (
          raw.annotations.title !== undefined &&
          typeof raw.annotations.title !== 'string'
        ) {
          emit(
            'annotations.title',
            'annotations.title must be a string when provided',
            'Use a human-readable string title or remove the field'
          );
        }

        for (const hint of BOOLEAN_HINTS) {
          if (
            raw.annotations[hint] !== undefined &&
            typeof raw.annotations[hint] !== 'boolean'
          ) {
            emit(
              `annotations.${hint}`,
              `annotations.${hint} must be a boolean when provided`,
              `Set annotations.${hint} to true or false`
            );
          }
        }
      }
    }

    if (raw._meta !== undefined && !isSchemaObject(raw._meta)) {
      emit(
        '_meta',
        'Tool "_meta" must be an object when provided',
        'Provide a metadata object or remove the field'
      );
    }

    return issues;
  },
};

export default rule;
