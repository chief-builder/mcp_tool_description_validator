import { types } from 'node:util';
import { isMap, isScalar, isSeq, parseDocument } from 'yaml';

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_DEPTH = 64;
const MAX_VALUES = 500_000;
export function invalid(): never {
  throw new Error('Invalid snapshot data');
}
export function checkBytes(size: number) {
  if (size > MAX_BYTES) throw new Error('Snapshot byte limit exceeded');
}
function checkLimits(depth: number, count: number) {
  if (depth > MAX_DEPTH || count > MAX_VALUES)
    throw new Error('Snapshot structure limit exceeded');
}

// JSON.parse keeps the last occurrence. Check decoded member names first,
// including escaped equivalents. Native parsing still checks the grammar.
export function parseJson(text: string): unknown {
  if (typeof text !== 'string') invalid();
  checkBytes(Buffer.byteLength(text));
  const stack: Set<string>[] = [];
  let count = 0;
  const token = /[{}[\]]|[^\s,:"{}[\]]+/y;
  let i = 0;
  while (i < text.length) {
    if (/[\s,:]/.test(text[i])) {
      i++;
      continue;
    }
    let part: string;
    if (text[i] === '"') {
      const start = i++;
      while (i < text.length && text[i] !== '"') {
        if (text[i] === '\\') i++;
        i++;
      }
      if (i >= text.length) invalid();
      part = text.slice(start, ++i);
    } else {
      token.lastIndex = i;
      const match = token.exec(text);
      if (!match) invalid();
      part = match[0];
      i = token.lastIndex;
    }
    if (part === '}' || part === ']') {
      stack.pop();
      continue;
    }
    if (part === '{' || part === '[') stack.push(new Set());
    if (part[0] === '"') {
      while (i < text.length && /\s/.test(text[i])) i++;
      if (text[i] === ':') {
        const names = stack.at(-1);
        let name: string;
        try {
          name = JSON.parse(part);
        } catch {
          return invalid();
        }
        if (!names || names.has(name)) invalid();
        names.add(name);
        continue;
      }
    } else if (/^[-0-9]/.test(part)) {
      const n = Number(part);
      if (
        !Number.isFinite(n) ||
        (n === 0 && /[1-9]/.test(part.split(/[eE]/)[0])) ||
        (Number.isInteger(n) && !Number.isSafeInteger(n)) ||
        Object.is(n, -0)
      )
        invalid();
    }
    checkLimits(stack.length, ++count);
  }
  try {
    return JSON.parse(text);
  } catch {
    return invalid();
  }
}

// Walk the syntax tree before conversion. Do not coerce mapping keys or
// expand aliases into an unbounded graph.
export function parseYaml(text: string): unknown {
  const doc = parseDocument(text, {
    uniqueKeys: false,
    resolveKnownTags: false,
    prettyErrors: false,
  });
  if (doc.errors.length || doc.warnings.length) invalid();
  let count = 0;
  function visit(node: unknown, depth: number): unknown {
    checkLimits(depth, ++count);
    if (node === null) return null;
    if (isScalar(node) && !node.tag) return node.value;
    checkLimits(depth + 1, count);
    if (isSeq(node) && !node.tag)
      return node.items.map((v) => visit(v, depth + 1));
    if (isMap(node) && !node.tag) {
      const record: Record<string, unknown> = Object.create(null);
      for (const { key, value } of node.items) {
        if (
          !isScalar(key) ||
          key.tag ||
          typeof key.value !== 'string' ||
          Object.hasOwn(record, key.value)
        )
          invalid();
        record[key.value] = visit(value, depth + 1);
      }
      return record;
    }
    return invalid();
  }
  return visit(doc.contents, 0);
}

// Copy only enumerable data properties. Bound expansion even for repeated
// references and never run a getter, proxy trap or custom JSON serializer.
export function copyJson(input: unknown): unknown {
  let count = 0,
    bytes = 0;
  const path = new WeakSet<object>();
  function add(text: string) {
    checkBytes(Buffer.byteLength(text));
    bytes += Buffer.byteLength(JSON.stringify(text));
    checkBytes(bytes);
  }
  function visit(v: unknown, depth: number): unknown {
    checkLimits(depth, ++count);
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'string') {
      add(v);
      return v;
    }
    if (
      typeof v === 'number' &&
      Number.isFinite(v) &&
      !Object.is(v, -0) &&
      (!Number.isInteger(v) || Number.isSafeInteger(v))
    )
      return v;
    if (typeof v !== 'object' || types.isProxy(v) || path.has(v)) invalid();
    checkLimits(depth + 1, count);
    const array = Array.isArray(v);
    if (
      array
        ? Object.getPrototypeOf(v) !== Array.prototype
        : ![Object.prototype, null].includes(Object.getPrototypeOf(v))
    )
      invalid();
    const keys = Reflect.ownKeys(v);
    if (array && keys.length !== v.length + 1) invalid();
    path.add(v);
    const out: Record<string, unknown> = Object.create(null);
    const items: unknown[] = [];
    for (const key of keys) {
      if (array && key === 'length') continue;
      if (typeof key !== 'string') invalid();
      const d = Object.getOwnPropertyDescriptor(v, key);
      if (!d?.enumerable || !('value' in d)) invalid();
      if (array) {
        if (key !== String(items.length)) invalid();
        items.push(visit(d.value, depth + 1));
      } else {
        add(key);
        out[key] = visit(d.value, depth + 1);
      }
    }
    path.delete(v);
    return array ? items : out;
  }
  return visit(input, 0);
}
