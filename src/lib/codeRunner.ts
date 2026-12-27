import type { CodingExercise } from '../types';

export interface CodeRunResult {
  ok: boolean;
  output: string;
  ranAt: string;
  durationMs: number;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function safeFormatJsValue(value: unknown, seen = new WeakSet<object>()): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  if (typeof value === 'function') {
    return `[Function ${value.name || 'anonymous'}]`;
  }
  if (typeof value === 'symbol') return value.toString();
  if (typeof value === 'object') {
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    if (value instanceof Error) return `${value.name}: ${value.message}`;
    if (Array.isArray(value)) {
      return `[${value.map((v) => safeFormatJsValue(v, seen)).join(', ')}]`;
    }
    if (value instanceof Set) {
      return `Set(${value.size}) {${[...value].map((v) => safeFormatJsValue(v, seen)).join(', ')}}`;
    }
    if (value instanceof Map) {
      return `Map(${value.size}) {${[...value.entries()]
        .map(([k, v]) => `${safeFormatJsValue(k, seen)} => ${safeFormatJsValue(v, seen)}`)
        .join(', ')}}`;
    }
    try {
      return JSON.stringify(value);
    } catch {
      return Object.prototype.toString.call(value);
    }
  }
  return String(value);
}

// ============================================================================
// JavaScript Sandbox Runner
// ============================================================================

export function runJavaScriptCode(code: string, exercise: CodingExercise): CodeRunResult {
  const started = performance.now();
  const trimmed = code.trim();
  if (!trimmed) {
    return {
      ok: false,
      output: 'Editor is empty. Type JavaScript code (e.g., console.log("Hello")) and click Run Code.',
      ranAt: nowTimeLabel(),
      durationMs: Math.round(performance.now() - started),
    };
  }

  const logs: string[] = [];
  const capturedConsole = {
    log: (...args: unknown[]) => logs.push(args.map((a) => safeFormatJsValue(a)).join(' ')),
    info: (...args: unknown[]) => logs.push(args.map((a) => safeFormatJsValue(a)).join(' ')),
    debug: (...args: unknown[]) => logs.push(args.map((a) => safeFormatJsValue(a)).join(' ')),
    warn: (...args: unknown[]) => logs.push(`[warn] ${args.map((a) => safeFormatJsValue(a)).join(' ')}`),
    error: (...args: unknown[]) => logs.push(`[error] ${args.map((a) => safeFormatJsValue(a)).join(' ')}`),
    table: (data: unknown) => logs.push(safeFormatJsValue(data)),
    clear: () => {
      logs.length = 0;
    },
  };
  const capturedAlert = (msg?: unknown) => {
    logs.push(`[alert] ${safeFormatJsValue(msg)}`);
  };

  try {
    // Avoid variable name collisions (e.g., `const out = ...` in user code) by returning exported functions directly.
    const wrappedBody = `
      "use strict";
      ${code}
      return {
        calcProgress: typeof calcProgress === "function" ? calcProgress : null,
        summarizeCourseCohort: typeof summarizeCourseCohort === "function" ? summarizeCourseCohort : null,
        formatLessonStatus: typeof formatLessonStatus === "function" ? formatLessonStatus : null
      };
    `;

    let exported: {
      calcProgress: ((completed: number, total: number) => unknown) | null;
      summarizeCourseCohort: ((learners: unknown[]) => unknown) | null;
      formatLessonStatus: ((title: string, completed: boolean) => unknown) | null;
    } = {
      calcProgress: null,
      summarizeCourseCohort: null,
      formatLessonStatus: null,
    };

    try {
      const runner = new Function('console', 'alert', wrappedBody);
      const result = runner(capturedConsole, capturedAlert) as typeof exported | null;
      if (result) exported = result;
    } catch (innerErr) {
      // If user wrote a bare top-level `return`, fallback to running user code directly without the trailing return block
      if (innerErr instanceof SyntaxError && /return/i.test(innerErr.message)) {
        const directRunner = new Function('console', 'alert', `"use strict";\n${code}`);
        const directVal = directRunner(capturedConsole, capturedAlert);
        if (directVal !== undefined) {
          logs.push(`=> ${safeFormatJsValue(directVal)}`);
        }
      } else {
        throw innerErr;
      }
    }

    const lines: string[] = [...logs];

    if (exported?.calcProgress) {
      const fn = exported.calcProgress;
      const runCase = (label: string, fnCall: () => unknown) => {
        try {
          lines.push(`${label} => ${safeFormatJsValue(fnCall())}`);
        } catch (err) {
          lines.push(`${label} => Error: ${err instanceof Error ? err.message : String(err)}`);
        }
      };
      if (exercise.id === 'code-js-1' || exercise.id === 'code-exam-web') {
        lines.push('--- Built-in Test Checks ---');
        runCase('calcProgress(3, 4) [expected 75]', () => fn(3, 4));
        runCase('calcProgress(0, 0) [expected 0]', () => fn(0, 0));
        runCase('calcProgress(-2, 10) [expected 0]', () => fn(-2, 10));
        runCase('calcProgress(15, 10) [expected 100]', () => fn(15, 10));
      }
    }

    if (exported?.summarizeCourseCohort && exercise.id === 'code-exam-web') {
      const fn = exported.summarizeCourseCohort;
      try {
        const res = fn([
          { name: 'A', completed: 20, total: 20 },
          { name: 'B', completed: 10, total: 20 },
        ]);
        lines.push(
          `summarizeCourseCohort(...) => ${safeFormatJsValue(res)} [expected {"count":2,"completedCount":1,"averagePct":75}]`,
        );
      } catch (err) {
        lines.push(`summarizeCourseCohort(...) => Error: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const durationMs = Math.max(1, Math.round(performance.now() - started));
    return {
      ok: true,
      output:
        lines.length > 0
          ? lines.join('\n')
          : 'Code executed cleanly (no console output). Add console.log(...) to print values.',
      ranAt: nowTimeLabel(),
      durationMs,
    };
  } catch (err) {
    return {
      ok: false,
      output: `${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`,
      ranAt: nowTimeLabel(),
      durationMs: Math.max(1, Math.round(performance.now() - started)),
    };
  }
}

// ============================================================================
// In-Browser Python 3 Transpiler & Sandbox Runtime
// ============================================================================

interface PyTokenMask {
  code: string;
  literals: string[];
}

function formatPyValue(val: unknown, inCollection = false): string {
  if (val === null || val === undefined) return 'None';
  if (typeof val === 'boolean') return val ? 'True' : 'False';
  if (typeof val === 'number') {
    if (Object.is(val, -0)) return '0';
    return String(val);
  }
  if (typeof val === 'string') {
    return inCollection ? `'${val.replace(/'/g, "\\'")}'` : val;
  }
  if (Array.isArray(val)) {
    const isTuple = (val as unknown as { __isTuple?: boolean }).__isTuple === true;
    const inner = val.map((item) => formatPyValue(item, true)).join(', ');
    if (isTuple) {
      return val.length === 1 ? `(${inner},)` : `(${inner})`;
    }
    return `[${inner}]`;
  }
  if (val instanceof Set) {
    if (val.size === 0) return 'set()';
    return `{${[...val].map((item) => formatPyValue(item, true)).join(', ')}}`;
  }
  if (typeof val === 'function') {
    return `<function ${val.name || 'lambda'}>`;
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>).map(
      ([k, v]) => `'${k}': ${formatPyValue(v, true)}`,
    );
    return `{${entries.join(', ')}}`;
  }
  return String(val);
}

function pyBool(val: unknown): boolean {
  if (val === null || val === undefined || val === false) return false;
  if (typeof val === 'number') return val !== 0 && !Number.isNaN(val);
  if (typeof val === 'string') return val.length > 0;
  if (Array.isArray(val)) return val.length > 0;
  if (val instanceof Set) return val.size > 0;
  if (typeof val === 'object') return Object.keys(val).length > 0;
  return Boolean(val);
}

function pyIter(val: unknown): unknown[] {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') return [...val];
  if (val instanceof Set) return [...val];
  if (val && typeof val === 'object') return Object.keys(val);
  throw new TypeError(`'${typeof val}' object is not iterable`);
}

function pyIn(needle: unknown, haystack: unknown): boolean {
  if (typeof haystack === 'string') {
    return haystack.includes(String(needle));
  }
  if (Array.isArray(haystack)) {
    return haystack.some((item) => pyEq(item, needle));
  }
  if (haystack instanceof Set) {
    return haystack.has(needle);
  }
  if (haystack && typeof haystack === 'object') {
    return Object.prototype.hasOwnProperty.call(haystack, String(needle));
  }
  throw new TypeError(`argument of type '${typeof haystack}' is not iterable`);
}

function pyEq(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, idx) => pyEq(v, b[idx]));
  }
  return false;
}

function pyIndex(target: unknown, idx: unknown): unknown {
  if (Array.isArray(target) || typeof target === 'string') {
    const n = Number(idx);
    if (!Number.isInteger(n)) throw new TypeError('indices must be integers');
    const actual = n < 0 ? target.length + n : n;
    if (actual < 0 || actual >= target.length) {
      throw new RangeError('IndexError: index out of range');
    }
    return target[actual];
  }
  if (target && typeof target === 'object') {
    const key = String(idx);
    if (!(key in (target as Record<string, unknown>))) {
      throw new Error(`KeyError: '${key}'`);
    }
    return (target as Record<string, unknown>)[key];
  }
  throw new TypeError(`'${typeof target}' object is not subscriptable`);
}

function pySlice(target: unknown, start: unknown, end: unknown): unknown {
  if (!Array.isArray(target) && typeof target !== 'string') {
    throw new TypeError(`'${typeof target}' object is not subscriptable`);
  }
  const len = target.length;
  const norm = (val: unknown, def: number) => {
    if (val === null || val === undefined) return def;
    const n = Number(val);
    return n < 0 ? Math.max(0, len + n) : Math.min(len, n);
  };
  const s = norm(start, 0);
  const e = norm(end, len);
  return target.slice(s, e);
}

function pyFloorDiv(a: unknown, b: unknown): number {
  const nb = Number(b);
  if (nb === 0) throw new Error('ZeroDivisionError: integer division or modulo by zero');
  return Math.floor(Number(a) / nb);
}

function pyDiv(a: unknown, b: unknown): number {
  const nb = Number(b);
  if (nb === 0) throw new Error('ZeroDivisionError: division by zero');
  return Number(a) / nb;
}

function pyTuple(items: unknown[]): unknown[] {
  const copy = [...items];
  Object.defineProperty(copy, '__isTuple', { value: true, enumerable: false });
  return copy;
}

function pyMethod(target: unknown, name: string, args: unknown[]): unknown {
  if (typeof target === 'string') {
    switch (name) {
      case 'lower':
        return target.toLowerCase();
      case 'upper':
        return target.toUpperCase();
      case 'title':
        return target.replace(/\b\w/g, (c) => c.toUpperCase());
      case 'strip':
        return args.length ? target : target.trim();
      case 'lstrip':
        return target.trimStart();
      case 'rstrip':
        return target.trimEnd();
      case 'split': {
        const sep = args[0] === undefined || args[0] === null ? /\s+/ : String(args[0]);
        if (args[0] === undefined || args[0] === null) {
          return target.trim() ? target.trim().split(/\s+/) : [];
        }
        return target.split(sep);
      }
      case 'join':
        return pyIter(args[0]).map((item) => formatPyValue(item, false)).join(target);
      case 'replace':
        return target.split(String(args[0])).join(String(args[1]));
      case 'startswith':
        return target.startsWith(String(args[0]));
      case 'endswith':
        return target.endsWith(String(args[0]));
      case 'find':
        return target.indexOf(String(args[0]));
      case 'count':
        return args[0] ? target.split(String(args[0])).length - 1 : 0;
      case 'isdigit':
        return /^\d+$/.test(target);
      case 'isalpha':
        return /^[a-zA-Z]+$/.test(target);
    }
  }
  if (Array.isArray(target)) {
    switch (name) {
      case 'append':
        target.push(args[0]);
        return null;
      case 'extend':
        target.push(...pyIter(args[0]));
        return null;
      case 'pop': {
        if (target.length === 0) throw new Error('IndexError: pop from empty list');
        if (args.length === 0) return target.pop();
        const idx = Number(args[0]);
        const actual = idx < 0 ? target.length + idx : idx;
        if (actual < 0 || actual >= target.length) throw new Error('IndexError: pop index out of range');
        return target.splice(actual, 1)[0];
      }
      case 'insert': {
        const idx = Number(args[0]);
        target.splice(idx, 0, args[1]);
        return null;
      }
      case 'remove': {
        const i = target.findIndex((item) => pyEq(item, args[0]));
        if (i === -1) throw new Error('ValueError: list.remove(x): x not in list');
        target.splice(i, 1);
        return null;
      }
      case 'clear':
        target.length = 0;
        return null;
      case 'sort': {
        const reverse = Boolean(args[0]);
        target.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0) * (reverse ? -1 : 1));
        return null;
      }
      case 'reverse':
        target.reverse();
        return null;
      case 'copy':
        return [...target];
      case 'count':
        return target.filter((item) => pyEq(item, args[0])).length;
      case 'index': {
        const i = target.findIndex((item) => pyEq(item, args[0]));
        if (i === -1) throw new Error('ValueError: value is not in list');
        return i;
      }
    }
  }
  if (target instanceof Set) {
    switch (name) {
      case 'add':
        target.add(args[0]);
        return null;
      case 'remove':
      case 'discard':
        target.delete(args[0]);
        return null;
    }
  }
  if (target && typeof target === 'object') {
    const rec = target as Record<string, unknown>;
    switch (name) {
      case 'get': {
        const k = String(args[0]);
        return k in rec ? rec[k] : (args.length > 1 ? args[1] : null);
      }
      case 'keys':
        return Object.keys(rec);
      case 'values':
        return Object.values(rec);
      case 'items':
        return Object.entries(rec).map(([k, v]) => pyTuple([k, v]));
      case 'update':
        if (args[0] && typeof args[0] === 'object') Object.assign(rec, args[0]);
        return null;
      case 'pop': {
        const k = String(args[0]);
        if (k in rec) {
          const v = rec[k];
          delete rec[k];
          return v;
        }
        if (args.length > 1) return args[1];
        throw new Error(`KeyError: '${k}'`);
      }
    }
    const candidate = rec[name];
    if (typeof candidate === 'function') {
      return (candidate as (...a: unknown[]) => unknown)(...args);
    }
  }
  throw new TypeError(`AttributeError: object has no attribute '${name}'`);
}

function maskPythonStringsAndStripComments(raw: string): PyTokenMask {
  const literals: string[] = [];
  let out = '';
  let i = 0;
  const n = raw.length;

  const pushLiteral = (jsExpr: string) => {
    const idx = literals.length;
    literals.push(jsExpr);
    out += `__PYLIT_${idx}__`;
  };

  while (i < n) {
    const ch = raw[i];
    // Line comment
    if (ch === '#') {
      while (i < n && raw[i] !== '\n') i++;
      continue;
    }

    // f-string or plain string literal
    const isF = (ch === 'f' || ch === 'F') && (raw[i + 1] === '"' || raw[i + 1] === "'");
    const isR = (ch === 'r' || ch === 'R') && (raw[i + 1] === '"' || raw[i + 1] === "'");
    const qStart = isF || isR ? i + 1 : i;
    const q = raw[qStart];

    if (q === '"' || q === "'") {
      const triple = raw.slice(qStart, qStart + 3) === q.repeat(3);
      const delim = triple ? q.repeat(3) : q;
      let j = qStart + delim.length;
      let content = '';
      let closed = false;
      while (j < n) {
        if (!isR && raw[j] === '\\' && j + 1 < n) {
          const esc = raw[j + 1];
          if (esc === 'n') content += '\n';
          else if (esc === 't') content += '\t';
          else if (esc === 'r') content += '\r';
          else content += esc;
          j += 2;
          continue;
        }
        if (raw.slice(j, j + delim.length) === delim) {
          j += delim.length;
          closed = true;
          break;
        }
        if (!triple && raw[j] === '\n') break;
        content += raw[j];
        j++;
      }
      if (!closed) {
        throw new SyntaxError('SyntaxError: unterminated string literal');
      }
      if (isF) {
        // Convert f-string `{expr}` or `{expr:.1f}` safely
        const parts: string[] = [];
        let k = 0;
        while (k < content.length) {
          if (content[k] === '{' && content[k + 1] === '{') {
            parts.push(JSON.stringify('{'));
            k += 2;
          } else if (content[k] === '}' && content[k + 1] === '}') {
            parts.push(JSON.stringify('}'));
            k += 2;
          } else if (content[k] === '{') {
            let depth = 1;
            let m = k + 1;
            while (m < content.length && depth > 0) {
              if (content[m] === '{') depth++;
              else if (content[m] === '}') depth--;
              m++;
            }
            const rawInner = content.slice(k + 1, m - 1);
            const colonIdx = rawInner.lastIndexOf(':');
            let exprText = rawInner;
            let spec = '';
            if (colonIdx > 0 && /^\.\d+f$/.test(rawInner.slice(colonIdx + 1).trim())) {
              exprText = rawInner.slice(0, colonIdx);
              spec = rawInner.slice(colonIdx + 1).trim();
            }
            const compiledExpr = transformPythonExpr(exprText.trim());
            if (spec) {
              const decimals = Number.parseInt(spec.slice(1, -1), 10);
              parts.push(`Number(${compiledExpr}).toFixed(${decimals})`);
            } else {
              parts.push(`__pyFormat(${compiledExpr}, false)`);
            }
            k = m;
          } else {
            let m = k;
            while (m < content.length && content[m] !== '{' && content[m] !== '}') m++;
            parts.push(JSON.stringify(content.slice(k, m)));
            k = m;
          }
        }
        pushLiteral(parts.length > 0 ? `(${parts.join(' + ')})` : '""');
      } else {
        pushLiteral(JSON.stringify(content));
      }
      i = j;
      continue;
    }

    out += ch;
    i++;
  }

  return { code: out, literals };
}

function splitTopLevel(expr: string, sep = ','): string[] {
  const parts: string[] = [];
  let depthParen = 0;
  let depthBracket = 0;
  let depthBrace = 0;
  let start = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '(') depthParen++;
    else if (ch === ')') depthParen--;
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket--;
    else if (ch === '{') depthBrace++;
    else if (ch === '}') depthBrace--;
    else if (
      depthParen === 0 &&
      depthBracket === 0 &&
      depthBrace === 0 &&
      expr.slice(i, i + sep.length) === sep
    ) {
      parts.push(expr.slice(start, i));
      start = i + sep.length;
      i += sep.length - 1;
    }
  }
  parts.push(expr.slice(start));
  return parts;
}

function findTopLevelKeyword(expr: string, keyword: string): number {
  let depthParen = 0;
  let depthBracket = 0;
  let depthBrace = 0;
  const re = new RegExp(`\\b${keyword}\\b`, 'g');
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '(') depthParen++;
    else if (ch === ')') depthParen--;
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket--;
    else if (ch === '{') depthBrace++;
    else if (ch === '}') depthBrace--;
    if (depthParen === 0 && depthBracket === 0 && depthBrace === 0) {
      re.lastIndex = i;
      const match = re.exec(expr);
      if (match && match.index === i) {
        return i;
      }
    }
  }
  return -1;
}

function transformComprehensionBody(rawInner: string): string | null {
  const forIdx = findTopLevelKeyword(rawInner, 'for');
  if (forIdx === -1) return null;
  const bodyExpr = rawInner.slice(0, forIdx).trim();
  const rest = rawInner.slice(forIdx + 3).trim();
  const inIdx = findTopLevelKeyword(rest, 'in');
  if (inIdx === -1) return null;
  const target = rest.slice(0, inIdx).trim();
  const afterIn = rest.slice(inIdx + 2).trim();
  const ifIdx = findTopLevelKeyword(afterIn, 'if');
  const iterExpr = (ifIdx !== -1 ? afterIn.slice(0, ifIdx) : afterIn).trim();
  const condExpr = ifIdx !== -1 ? afterIn.slice(ifIdx + 2).trim() : null;

  const targetBinding = target.includes(',')
    ? `[${target.split(',').map((t) => t.trim()).join(', ')}]`
    : target;

  const compiledIter = transformPythonExpr(iterExpr);
  const compiledBody = transformPythonExpr(bodyExpr);
  const compiledCond = condExpr ? transformPythonExpr(condExpr) : null;

  return `((() => { const __res = []; for (const ${targetBinding} of __pyIter(${compiledIter})) { __pyStep(); ${
    compiledCond ? `if (__pyBool(${compiledCond})) ` : ''
  }__res.push(${compiledBody}); } return __res; })())`;
}

function expandChainedComparisons(expr: string): string {
  // Handle simple chained comparisons like `0 <= score <= 100`
  const ops = ['<=', '>=', '==', '!=', '<', '>'];
  const tokens: { text: string; isOp: boolean }[] = [];
  let depth = 0;
  let last = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    if (depth === 0) {
      const two = expr.slice(i, i + 2);
      const one = expr[i];
      const matched = ops.includes(two) ? two : ops.includes(one) ? one : null;
      // Avoid matching inside `=>` or unary minus
      if (matched && !(matched === '>' && i > 0 && expr[i - 1] === '=')) {
        tokens.push({ text: expr.slice(last, i).trim(), isOp: false });
        tokens.push({ text: matched, isOp: true });
        i += matched.length - 1;
        last = i + 1;
      }
    }
  }
  if (tokens.length < 3) return expr;
  tokens.push({ text: expr.slice(last).trim(), isOp: false });
  // Only rewrite when at least 2 top-level comparison ops and none of the chunks have top-level boolean keywords
  const opCount = tokens.filter((t) => t.isOp).length;
  if (opCount < 2) return expr;
  const validTerms = tokens.every(
    (t) => t.isOp || (t.text.length > 0 && findTopLevelKeyword(t.text, 'and') === -1 && findTopLevelKeyword(t.text, 'or') === -1),
  );
  if (!validTerms) return expr;

  const clauses: string[] = [];
  for (let idx = 0; idx < tokens.length - 2; idx += 2) {
    const left = tokens[idx].text;
    const op = tokens[idx + 1].text;
    const right = tokens[idx + 2].text;
    if (op === '==') clauses.push(`__pyEq(${left}, ${right})`);
    else if (op === '!=') clauses.push(`(!__pyEq(${left}, ${right}))`);
    else clauses.push(`((${left}) ${op} (${right}))`);
  }
  return `(${clauses.join(' && ')})`;
}

const PY_METHODS = new Set([
  'lower',
  'upper',
  'title',
  'strip',
  'lstrip',
  'rstrip',
  'split',
  'join',
  'replace',
  'startswith',
  'endswith',
  'find',
  'count',
  'isdigit',
  'isalpha',
  'append',
  'extend',
  'pop',
  'insert',
  'remove',
  'clear',
  'sort',
  'reverse',
  'copy',
  'index',
  'get',
  'keys',
  'values',
  'items',
  'update',
  'add',
  'discard',
]);

function rewritePythonMethodCalls(expr: string): string {
  // Scan for `<target>.<method>(<args>)` for known Python built-in methods
  let result = '';
  let i = 0;
  while (i < expr.length) {
    if (expr[i] === '.') {
      const m = expr.slice(i + 1).match(/^([a-zA-Z_]\w*)\s*\(/);
      if (m && PY_METHODS.has(m[1])) {
        const methodName = m[1];
        // Find target backwards in `result`
        let endTarget = result.length - 1;
        while (endTarget >= 0 && /\s/.test(result[endTarget])) endTarget--;
        let startTarget = endTarget;
        let dParen = 0;
        let dBrack = 0;
        while (startTarget >= 0) {
          const c = result[startTarget];
          if (c === ')') dParen++;
          else if (c === '(') {
            if (dParen === 0) break;
            dParen--;
          } else if (c === ']') dBrack++;
          else if (c === '[') {
            if (dBrack === 0) break;
            dBrack--;
          } else if (dParen === 0 && dBrack === 0 && !/[a-zA-Z0-9_.]/.test(c)) {
            break;
          }
          startTarget--;
        }
        startTarget++;
        const targetExpr = result.slice(startTarget, endTarget + 1);

        // Find matching closing paren for args
        const openParenIdx = i + 1 + m[0].length - 1;
        let depth = 1;
        let j = openParenIdx + 1;
        while (j < expr.length && depth > 0) {
          if (expr[j] === '(') depth++;
          else if (expr[j] === ')') depth--;
          j++;
        }
        const argsRaw = expr.slice(openParenIdx + 1, j - 1).trim();
        const compiledArgs = argsRaw
          ? splitTopLevel(argsRaw, ',').map((a) => transformPythonExpr(a.trim())).join(', ')
          : '';
        if (targetExpr) {
          result = `${result.slice(0, startTarget)}__pyMethod(${targetExpr}, ${JSON.stringify(methodName)}, [${compiledArgs}])`;
          i = j;
          continue;
        }
      }
    }
    result += expr[i];
    i++;
  }
  return result;
}

function rewritePythonBrackets(expr: string): string {
  // Handle `[...]` list comprehensions vs slices `[a:b]` vs negative indexing `arr[-1]`
  let out = '';
  let i = 0;
  while (i < expr.length) {
    if (expr[i] === '[') {
      let depth = 1;
      let j = i + 1;
      while (j < expr.length && depth > 0) {
        if (expr[j] === '[') depth++;
        else if (expr[j] === ']') depth--;
        j++;
      }
      const inner = expr.slice(i + 1, j - 1);
      // Determine if indexing/slicing (preceded by identifier, `)`, `]`, or `__PYLIT_N__`)
      const prevTrim = out.trimEnd();
      const isIndexing = /[a-zA-Z0-9_)\]]$/.test(prevTrim);
      if (isIndexing) {
        // Extract target expression cleanly
        let endTarget = prevTrim.length - 1;
        let startTarget = endTarget;
        let dP = 0;
        let dB = 0;
        while (startTarget >= 0) {
          const c = prevTrim[startTarget];
          if (c === ')') dP++;
          else if (c === '(') {
            if (dP === 0) break;
            dP--;
          } else if (c === ']') dB++;
          else if (c === '[') {
            if (dB === 0) break;
            dB--;
          } else if (dP === 0 && dB === 0 && !/[a-zA-Z0-9_.]/.test(c)) {
            break;
          }
          startTarget--;
        }
        startTarget++;
        const target = prevTrim.slice(startTarget);
        const colonParts = splitTopLevel(inner, ':');
        if (colonParts.length === 2) {
          const s = colonParts[0].trim() ? transformPythonExpr(colonParts[0].trim()) : 'null';
          const e = colonParts[1].trim() ? transformPythonExpr(colonParts[1].trim()) : 'null';
          out = `${prevTrim.slice(0, startTarget)}__pySlice(${target}, ${s}, ${e})`;
        } else {
          out = `${prevTrim.slice(0, startTarget)}__pyIndex(${target}, ${transformPythonExpr(inner.trim())})`;
        }
      } else {
        const comp = transformComprehensionBody(inner);
        if (comp) {
          out += comp;
        } else {
          const items = inner.trim()
            ? splitTopLevel(inner, ',')
                .map((x) => x.trim())
                .filter((x) => x.length > 0)
                .map((x) => transformPythonExpr(x))
            : [];
          out += `[${items.join(', ')}]`;
        }
      }
      i = j;
      continue;
    }
    if (expr[i] === '(') {
      let depth = 1;
      let j = i + 1;
      while (j < expr.length && depth > 0) {
        if (expr[j] === '(') depth++;
        else if (expr[j] === ')') depth--;
        j++;
      }
      const inner = expr.slice(i + 1, j - 1);
      const prevTrim = out.trimEnd();
      const isCall = /[a-zA-Z0-9_)\]]$/.test(prevTrim);
      if (isCall) {
        // Function call: check if inner is a generator comprehension like `sum(1 for s in valid if s >= 70)`
        const comp = transformComprehensionBody(inner);
        if (comp) {
          out += `(${comp})`;
        } else {
          const parts = inner.trim()
            ? splitTopLevel(inner, ',').map((arg) => {
                // Support keyword arg `round(..., ndigits=1)` or `sorted(..., reverse=True)` gracefully
                const trimmedArg = arg.trim();
                const kwMatch = trimmedArg.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
                if (kwMatch && kwMatch[1] !== '') {
                  return transformPythonExpr(kwMatch[2]);
                }
                return transformPythonExpr(trimmedArg);
              })
            : [];
          out += `(${parts.join(', ')})`;
        }
      } else {
        const comp = transformComprehensionBody(inner);
        if (comp) {
          out += comp;
        } else {
          const items = splitTopLevel(inner, ',')
            .map((x) => x.trim())
            .filter((x, idx, arr) => !(idx === arr.length - 1 && x === ''));
          if (items.length >= 2 || (inner.trim().endsWith(',') && items.length === 1)) {
            out += `__pyTuple([${items.map((x) => transformPythonExpr(x)).join(', ')}])`;
          } else {
            out += `(${transformPythonExpr(inner.trim())})`;
          }
        }
      }
      i = j;
      continue;
    }
    out += expr[i];
    i++;
  }
  return out;
}

function transformPythonExpr(rawExpr: string): string {
  const trimmed = rawExpr.trim();
  if (!trimmed) return '';

  // Ternary `a if cond else b` at top level
  const ifIdx = findTopLevelKeyword(trimmed, 'if');
  if (ifIdx !== -1) {
    const afterIf = trimmed.slice(ifIdx + 2);
    const elseIdx = findTopLevelKeyword(afterIf, 'else');
    if (elseIdx !== -1) {
      const trueBranch = trimmed.slice(0, ifIdx).trim();
      const condBranch = afterIf.slice(0, elseIdx).trim();
      const falseBranch = afterIf.slice(elseIdx + 4).trim();
      return `(__pyBool(${transformPythonExpr(condBranch)}) ? (${transformPythonExpr(trueBranch)}) : (${transformPythonExpr(falseBranch)}))`;
    }
  }

  // Handle `or` / `and` at top level cleanly
  const orIdx = findTopLevelKeyword(trimmed, 'or');
  if (orIdx !== -1) {
    const left = transformPythonExpr(trimmed.slice(0, orIdx));
    const right = transformPythonExpr(trimmed.slice(orIdx + 2));
    return `(__pyBool(${left}) ? (${left}) : (${right}))`;
  }
  const andIdx = findTopLevelKeyword(trimmed, 'and');
  if (andIdx !== -1) {
    const left = transformPythonExpr(trimmed.slice(0, andIdx));
    const right = transformPythonExpr(trimmed.slice(andIdx + 3));
    return `(__pyBool(${left}) ? (${right}) : (${left}))`;
  }

  // Handle top-level `not x`
  if (/^not\b/.test(trimmed)) {
    return `(!__pyBool(${transformPythonExpr(trimmed.slice(3))}))`;
  }

  // Handle `not in` / `in` at top level
  const notInIdx = findTopLevelKeyword(trimmed, 'not');
  if (notInIdx > 0) {
    const afterNot = trimmed.slice(notInIdx + 3).trimStart();
    if (/^in\b/.test(afterNot)) {
      const left = transformPythonExpr(trimmed.slice(0, notInIdx));
      const right = transformPythonExpr(afterNot.slice(2));
      return `(!__pyIn(${left}, ${right}))`;
    }
  }
  const inIdx = findTopLevelKeyword(trimmed, 'in');
  if (inIdx > 0) {
    const left = transformPythonExpr(trimmed.slice(0, inIdx));
    const right = transformPythonExpr(trimmed.slice(inIdx + 2));
    return `__pyIn(${left}, ${right})`;
  }

  let expr = trimmed;
  expr = rewritePythonBrackets(expr);
  expr = rewritePythonMethodCalls(expr);
  expr = expandChainedComparisons(expr);

  // Replace Python keywords / operators
  expr = expr
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bFalse\b/g, 'false')
    .replace(/\bNone\b/g, 'null')
    .replace(/\bis\s+not\b/g, '!==')
    .replace(/\bis\b/g, '===')
    .replace(/([^=!<>+\-*/])\/\/([^=])/g, '$1 / $2') // fallback handled below
    ;

  // Handle integer floor division `a // b` via helper when simple expressions surround `//`
  expr = expr.replace(
    /([a-zA-Z0-9_.)\]]+)\s*\/\/\s*([a-zA-Z0-9_.(\[-]+)/g,
    '__pyFloorDiv($1, $2)',
  );

  return expr;
}

interface LogicalLine {
  lineNum: number;
  indent: number;
  text: string;
}

function buildLogicalPythonLines(maskedCode: string): LogicalLine[] {
  const rawLines = maskedCode.split('\n');
  const result: LogicalLine[] = [];
  let buffer = '';
  let bufferIndent = 0;
  let bufferLineNum = 1;
  let parenDepth = 0;

  const countBalance = (s: string) => {
    for (const ch of s) {
      if (ch === '(' || ch === '[' || ch === '{') parenDepth++;
      else if (ch === ')' || ch === ']' || ch === '}') parenDepth--;
    }
  };

  for (let idx = 0; idx < rawLines.length; idx++) {
    const line = rawLines[idx];
    const trimmed = line.trim();
    if (!buffer) {
      if (!trimmed) continue;
      const expandedLeading = line.match(/^[\t ]*/)?.[0].replace(/\t/g, '    ').length ?? 0;
      bufferIndent = expandedLeading;
      bufferLineNum = idx + 1;
      buffer = trimmed;
    } else {
      buffer += ` ${trimmed}`;
    }
    parenDepth = 0;
    countBalance(buffer);

    if (buffer.endsWith('\\')) {
      buffer = buffer.slice(0, -1).trimEnd();
      continue;
    }
    if (parenDepth <= 0) {
      result.push({ lineNum: bufferLineNum, indent: bufferIndent, text: buffer });
      buffer = '';
    }
  }
  if (buffer) {
    result.push({ lineNum: bufferLineNum, indent: bufferIndent, text: buffer });
  }
  return result;
}

function splitHeaderColon(stmt: string): { header: string; inlineSuite: string } | null {
  let dP = 0;
  let dB = 0;
  let dC = 0;
  for (let i = 0; i < stmt.length; i++) {
    const ch = stmt[i];
    if (ch === '(') dP++;
    else if (ch === ')') dP--;
    else if (ch === '[') dB++;
    else if (ch === ']') dB--;
    else if (ch === '{') dC++;
    else if (ch === '}') dC--;
    else if (ch === ':' && dP === 0 && dB === 0 && dC === 0) {
      return {
        header: stmt.slice(0, i).trim(),
        inlineSuite: stmt.slice(i + 1).trim(),
      };
    }
  }
  return null;
}

function compileSinglePythonStmt(stmt: string, declaredScope: Set<string>): string {
  const s = stmt.trim();
  if (!s || s === 'pass') return '';
  if (s === 'break') return 'break;';
  if (s === 'continue') return 'continue;';
  if (s.startsWith('return')) {
    const rest = s.slice(6).trim();
    if (!rest) return 'return null;';
    const topParts = splitTopLevel(rest, ',');
    if (topParts.length > 1) {
      return `return __pyTuple([${topParts.map((p) => transformPythonExpr(p)).join(', ')}]);`;
    }
    return `return ${transformPythonExpr(rest)};`;
  }
  if (s.startsWith('raise')) {
    const rest = s.slice(5).trim();
    return `throw new Error(${rest ? transformPythonExpr(rest) : '"RuntimeError"'});`;
  }
  if (s.startsWith('global ') || s.startsWith('nonlocal ')) {
    return '';
  }

  // Compound assignment: `x += expr`, `x -= expr`, `x *= expr`, `x /= expr`, `x %= expr`
  const augMatch = s.match(/^([a-zA-Z_]\w*)\s*(\+=|-=|\*=|\/=|%=|\/\/=)\s*(.+)$/);
  if (augMatch) {
    const [, varName, op, rhs] = augMatch;
    if (op === '//=') {
      return `${varName} = __pyFloorDiv(${varName}, ${transformPythonExpr(rhs)});`;
    }
    if (op === '/=') {
      return `${varName} = __pyDiv(${varName}, ${transformPythonExpr(rhs)});`;
    }
    return `${varName} ${op} ${transformPythonExpr(rhs)};`;
  }

  // Dict/list subscript assignment: `obj[key] = expr`
  const idxAssign = s.match(/^([a-zA-Z_]\w*)\[(.+?)\]\s*=\s*(.+)$/);
  if (idxAssign) {
    const [, objName, keyExpr, valExpr] = idxAssign;
    return `${objName}[${transformPythonExpr(keyExpr)}] = ${transformPythonExpr(valExpr)};`;
  }

  // Tuple unpacking or single variable assignment: `a, b = expr` or `x = expr`
  // Guard against `==`, `!=`, `<=`, `>=`
  let eqPos = -1;
  let dP = 0;
  let dB = 0;
  let dC = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') dP++;
    else if (ch === ')') dP--;
    else if (ch === '[') dB++;
    else if (ch === ']') dB--;
    else if (ch === '{') dC++;
    else if (ch === '}') dC--;
    else if (
      ch === '=' &&
      dP === 0 &&
      dB === 0 &&
      dC === 0 &&
      s[i + 1] !== '=' &&
      s[i - 1] !== '!' &&
      s[i - 1] !== '<' &&
      s[i - 1] !== '>'
    ) {
      eqPos = i;
      break;
    }
  }

  if (eqPos > 0) {
    const lhs = s.slice(0, eqPos).trim();
    const rhs = s.slice(eqPos + 1).trim();
    const lhsVars = lhs.split(',').map((v) => v.trim());
    if (lhsVars.every((v) => /^[a-zA-Z_]\w*$/.test(v))) {
      const rhsParts = splitTopLevel(rhs, ',');
      const compiledRhs =
        rhsParts.length > 1 && lhsVars.length > 1
          ? `[${rhsParts.map((p) => transformPythonExpr(p)).join(', ')}]`
          : transformPythonExpr(rhs);

      if (lhsVars.length === 1) {
        const name = lhsVars[0];
        if (!declaredScope.has(name)) {
          declaredScope.add(name);
          return `var ${name} = ${compiledRhs};`;
        }
        return `${name} = ${compiledRhs};`;
      }
      const undeclared = lhsVars.filter((v) => !declaredScope.has(v));
      undeclared.forEach((v) => declaredScope.add(v));
      const declPrefix = undeclared.length > 0 ? `var ${undeclared.join(', ')}; ` : '';
      return `${declPrefix}([${lhsVars.join(', ')}] = ${compiledRhs});`;
    }
  }

  return `${transformPythonExpr(s)};`;
}

function compilePythonToJs(rawCode: string): string {
  const { code: masked, literals } = maskPythonStringsAndStripComments(rawCode);
  const logicalLines = buildLogicalPythonLines(masked);

  const indentStack = [0];
  const scopeStack: Set<string>[] = [new Set<string>()];
  const blockKinds: string[] = ['root'];
  const jsLines: string[] = [];

  const closeTopBlock = () => {
    indentStack.pop();
    blockKinds.pop();
    scopeStack.pop();
    jsLines.push('}');
  };

  for (const item of logicalLines) {
    while (indentStack.length > 1 && item.indent < indentStack[indentStack.length - 1]) {
      closeTopBlock();
    }
    if (item.indent > indentStack[indentStack.length - 1]) {
      throw new SyntaxError(`IndentationError on line ${item.lineNum}: unexpected indent`);
    }

    const currentScope = scopeStack[scopeStack.length - 1];
    const txt = item.text;

    const defMatch = txt.match(/^def\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)\s*:(.*)$/);
    if (defMatch) {
      const [, fnName, rawParams, inlineRest] = defMatch;
      currentScope.add(fnName);
      const paramNames: string[] = [];
      const paramList = rawParams.trim()
        ? splitTopLevel(rawParams, ',').map((p) => {
            const eq = p.indexOf('=');
            if (eq !== -1) {
              const pName = p.slice(0, eq).trim();
              paramNames.push(pName);
              return `${pName} = ${transformPythonExpr(p.slice(eq + 1))}`;
            }
            const pName = p.trim();
            paramNames.push(pName);
            return pName;
          })
        : [];
      jsLines.push(`function ${fnName}(${paramList.join(', ')}) { __pyStep();`);
      const fnScope = new Set<string>(paramNames);
      if (inlineRest.trim()) {
        jsLines.push(`  ${compileSinglePythonStmt(inlineRest, fnScope)}`);
        jsLines.push('}');
      } else {
        indentStack.push(item.indent + 1); // placeholder until next indented line adjusts? Wait: handle exact indent!
        scopeStack.push(fnScope);
        blockKinds.push('def');
      }
      // Adjust indentStack placeholder on next line if block started
      if (!inlineRest.trim()) {
        const nextLine = logicalLines[logicalLines.indexOf(item) + 1];
        if (!nextLine || nextLine.indent <= item.indent) {
          throw new SyntaxError(`IndentationError on line ${item.lineNum}: expected an indented block`);
        }
        indentStack[indentStack.length - 1] = nextLine.indent;
      }
      continue;
    }

    const headerSplit = splitHeaderColon(txt);
    const isCompoundHeader =
      headerSplit &&
      /^(if|elif|else|for|while|try|except)\b/.test(headerSplit.header);

    if (isCompoundHeader && headerSplit) {
      const { header, inlineSuite } = headerSplit;
      const pushBlockOrInline = (jsOpen: string, extraBindings: string[] = []) => {
        jsLines.push(jsOpen);
        if (inlineSuite) {
          jsLines.push(`  ${compileSinglePythonStmt(inlineSuite, currentScope)}`);
          jsLines.push('}');
        } else {
          const nextLine = logicalLines[logicalLines.indexOf(item) + 1];
          if (!nextLine || nextLine.indent <= item.indent) {
            throw new SyntaxError(`IndentationError on line ${item.lineNum}: expected an indented block`);
          }
          indentStack.push(nextLine.indent);
          const childScope = new Set<string>(currentScope);
          extraBindings.forEach((b) => childScope.add(b));
          scopeStack.push(childScope);
          blockKinds.push('block');
        }
      };

      if (/^if\s+/.test(header)) {
        pushBlockOrInline(`if (__pyBool(${transformPythonExpr(header.slice(2))})) {`);
      } else if (/^elif\s+/.test(header)) {
        pushBlockOrInline(`else if (__pyBool(${transformPythonExpr(header.slice(4))})) {`);
      } else if (header === 'else') {
        pushBlockOrInline('else {');
      } else if (/^while\s+/.test(header)) {
        pushBlockOrInline(`while (__pyBool(${transformPythonExpr(header.slice(5))})) { __pyStep();`);
      } else if (/^for\s+/.test(header)) {
        const forParts = header.slice(3).trim();
        const inIdx = findTopLevelKeyword(forParts, 'in');
        if (inIdx === -1) {
          throw new SyntaxError(`SyntaxError on line ${item.lineNum}: invalid for-loop syntax`);
        }
        const target = forParts.slice(0, inIdx).trim();
        const iterExpr = forParts.slice(inIdx + 2).trim();
        const bindings = target.split(',').map((b) => b.trim());
        const bindingJs = bindings.length > 1 ? `[${bindings.join(', ')}]` : bindings[0];
        pushBlockOrInline(
          `for (const ${bindingJs} of __pyIter(${transformPythonExpr(iterExpr)})) { __pyStep();`,
          bindings,
        );
      } else if (header === 'try') {
        pushBlockOrInline('try {');
      } else if (/^except\b/.test(header)) {
        const asMatch = header.match(/\bas\s+([a-zA-Z_]\w*)$/);
        const errVar = asMatch ? asMatch[1] : '__pyErr';
        pushBlockOrInline(`catch (${errVar}) {`, asMatch ? [asMatch[1]] : []);
      }
      continue;
    }

    // Multiple semicolon-separated simple statements on a single line (e.g. `a = 1; print(a)`)
    const subStmts = splitTopLevel(txt, ';');
    for (const sub of subStmts) {
      const compiled = compileSinglePythonStmt(sub, currentScope);
      if (compiled) jsLines.push(compiled);
    }
  }

  while (indentStack.length > 1) {
    closeTopBlock();
  }

  // Restore masked literals
  let finalJs = jsLines.join('\n');
  finalJs = finalJs.replace(/__PYLIT_(\d+)__/g, (_, idxStr: string) => {
    const idx = Number.parseInt(idxStr, 10);
    return literals[idx] ?? '""';
  });

  return finalJs;
}

export function runPythonCode(code: string, exercise: CodingExercise): CodeRunResult {
  const started = performance.now();
  const trimmed = code.trim();
  if (!trimmed) {
    return {
      ok: false,
      output: 'Editor is empty. Type Python code (e.g., print("Hello")) and click Run Code.',
      ranAt: nowTimeLabel(),
      durationMs: Math.round(performance.now() - started),
    };
  }

  const outputs: string[] = [];
  let steps = 0;
  const MAX_STEPS = 50000;

  const __pyStep = () => {
    steps++;
    if (steps > MAX_STEPS) {
      throw new Error('ExecutionTimeoutError: Loop exceeded 50,000 steps (check for infinite loops).');
    }
  };

  const runtime = {
    __pyStep,
    __pyBool: pyBool,
    __pyIter: pyIter,
    __pyIn: pyIn,
    __pyEq: pyEq,
    __pyIndex: pyIndex,
    __pySlice: pySlice,
    __pyFloorDiv: pyFloorDiv,
    __pyDiv: pyDiv,
    __pyTuple: pyTuple,
    __pyMethod: pyMethod,
    __pyFormat: formatPyValue,
    print: (...args: unknown[]) => {
      outputs.push(args.map((a) => formatPyValue(a, false)).join(' '));
    },
    len: (x: unknown) => {
      if (typeof x === 'string' || Array.isArray(x)) return x.length;
      if (x instanceof Set) return x.size;
      if (x && typeof x === 'object') return Object.keys(x).length;
      throw new TypeError(`object of type '${typeof x}' has no len()`);
    },
    sum: (iter: unknown, start = 0) => {
      let acc = Number(start);
      for (const item of pyIter(iter)) {
        acc += Number(item);
      }
      return acc;
    },
    min: (...args: unknown[]) => {
      const items = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      if (items.length === 0) throw new Error('ValueError: min() arg is an empty sequence');
      return Math.min(...items.map(Number));
    },
    max: (...args: unknown[]) => {
      const items = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      if (items.length === 0) throw new Error('ValueError: max() arg is an empty sequence');
      return Math.max(...items.map(Number));
    },
    abs: (x: unknown) => Math.abs(Number(x)),
    round: (x: unknown, ndigits = 0) => {
      const factor = 10 ** Number(ndigits);
      return Math.round(Number(x) * factor) / factor;
    },
    pow: (a: unknown, b: unknown) => Number(a) ** Number(b),
    range: (a: unknown, b?: unknown, step?: unknown) => {
      const start = b === undefined ? 0 : Number(a);
      const stop = b === undefined ? Number(a) : Number(b);
      const st = step === undefined ? 1 : Number(step);
      if (st === 0) throw new Error('ValueError: range() arg 3 must not be zero');
      const res: number[] = [];
      if (st > 0) {
        for (let i = start; i < stop; i += st) {
          __pyStep();
          res.push(i);
        }
      } else {
        for (let i = start; i > stop; i += st) {
          __pyStep();
          res.push(i);
        }
      }
      return res;
    },
    int: (x: unknown) => {
      if (typeof x === 'boolean') return x ? 1 : 0;
      const n = Number.parseInt(String(x), 10);
      if (Number.isNaN(n)) throw new Error(`ValueError: invalid literal for int(): '${String(x)}'`);
      return n;
    },
    float: (x: unknown) => {
      const n = Number(x);
      if (Number.isNaN(n)) throw new Error(`ValueError: could not convert string to float: '${String(x)}'`);
      return n;
    },
    str: (x: unknown = '') => formatPyValue(x, false),
    bool: (x: unknown = false) => pyBool(x),
    list: (x?: unknown) => (x === undefined ? [] : [...pyIter(x)]),
    tuple: (x?: unknown) => (x === undefined ? pyTuple([]) : pyTuple(pyIter(x))),
    set: (x?: unknown) => new Set(x === undefined ? [] : pyIter(x)),
    dict: (x?: unknown) => {
      if (!x) return {};
      const res: Record<string, unknown> = {};
      for (const pair of pyIter(x)) {
        if (Array.isArray(pair) && pair.length >= 2) {
          res[String(pair[0])] = pair[1];
        }
      }
      return res;
    },
    sorted: (iter: unknown, reverse = false) => {
      const copy = [...pyIter(iter)];
      copy.sort((a, b) => (Number(a) < Number(b) || String(a) < String(b) ? -1 : 1) * (reverse ? -1 : 1));
      return copy;
    },
    reversed: (iter: unknown) => [...pyIter(iter)].reverse(),
    enumerate: (iter: unknown, start = 0) => pyIter(iter).map((val, idx) => pyTuple([idx + Number(start), val])),
    zip: (...iters: unknown[]) => {
      const lists = iters.map(pyIter);
      const minLen = lists.length ? Math.min(...lists.map((l) => l.length)) : 0;
      const out: unknown[] = [];
      for (let i = 0; i < minLen; i++) {
        out.push(pyTuple(lists.map((l) => l[i])));
      }
      return out;
    },
    any: (iter: unknown) => pyIter(iter).some(pyBool),
    all: (iter: unknown) => pyIter(iter).every(pyBool),
    isinstance: (obj: unknown, typ: unknown): boolean => {
      if (Array.isArray(typ)) {
        return typ.some((t): boolean => runtime.isinstance(obj, t));
      }
      if (typ === runtime.int) return typeof obj === 'number' && Number.isInteger(obj);
      if (typ === runtime.float) return typeof obj === 'number';
      if (typ === runtime.str) return typeof obj === 'string';
      if (typ === runtime.bool) return typeof obj === 'boolean';
      if (typ === runtime.list) return Array.isArray(obj);
      if (typ === runtime.dict) return Boolean(obj && typeof obj === 'object' && !Array.isArray(obj));
      return false;
    },
    type: (obj: unknown) => {
      if (obj === null) return "<class 'NoneType'>";
      if (typeof obj === 'boolean') return "<class 'bool'>";
      if (typeof obj === 'number') return Number.isInteger(obj) ? "<class 'int'>" : "<class 'float'>";
      if (typeof obj === 'string') return "<class 'str'>";
      if (Array.isArray(obj)) return "<class 'list'>";
      return "<class 'dict'>";
    },
    input: (prompt = '') => {
      if (prompt) outputs.push(String(prompt));
      return '';
    },
  };

  try {
    const compiledJs = compilePythonToJs(code);
    const paramNames = Object.keys(runtime);
    const paramValues = Object.values(runtime);

    const runnerCode = `
      "use strict";
      ${compiledJs}
      return {
        evaluate_score: typeof evaluate_score === "function" ? evaluate_score : null,
        summarize_assessments: typeof summarize_assessments === "function" ? summarize_assessments : null
      };
    `;

    const fn = new Function(...paramNames, runnerCode);
    const exported = fn(...paramValues) as {
      evaluate_score: ((scores: unknown) => unknown) | null;
      summarize_assessments: ((records: unknown) => unknown) | null;
    };

    const lines = [...outputs];

    if (exported?.evaluate_score && exercise.id === 'code-py-1') {
      lines.push('--- Lab Verification ---');
      try {
        const res1 = exported.evaluate_score([85, 90, 78]);
        const res2 = exported.evaluate_score([]);
        const res3 = exported.evaluate_score([50, 62, 68]);
        lines.push(`evaluate_score([85, 90, 78]) => ${formatPyValue(res1, true)} (expected 'Pass')`);
        lines.push(`evaluate_score([]) => ${formatPyValue(res2, true)} (expected 'Review')`);
        lines.push(`evaluate_score([50, 62, 68]) => ${formatPyValue(res3, true)} (expected 'Review')`);
      } catch (testErr) {
        lines.push(`Lab test error: ${testErr instanceof Error ? testErr.message : String(testErr)}`);
      }
    }

    if (exported?.summarize_assessments && (exercise.id === 'code-exam-python' || exercise.isExam)) {
      lines.push('--- Capstone Exam Verification ---');
      try {
        const r1 = exported.summarize_assessments([
          pyTuple(['101', 88]),
          pyTuple(['102', 74]),
          pyTuple(['103', 120]),
        ]);
        const r2 = exported.summarize_assessments([]);
        lines.push(
          `summarize_assessments([("101", 88), ("102", 74), ("103", 120)]) => ${formatPyValue(r1, true)}`,
        );
        lines.push(`summarize_assessments([]) => ${formatPyValue(r2, true)}`);
      } catch (testErr) {
        lines.push(`Exam test error: ${testErr instanceof Error ? testErr.message : String(testErr)}`);
      }
    }

    return {
      ok: true,
      output:
        lines.length > 0
          ? lines.join('\n')
          : 'Python code executed cleanly (no print output). Add print(...) to inspect results.',
      ranAt: nowTimeLabel(),
      durationMs: Math.max(1, Math.round(performance.now() - started)),
    };
  } catch (err) {
    return {
      ok: false,
      output: `${err instanceof Error ? err.message : String(err)}`,
      ranAt: nowTimeLabel(),
      durationMs: Math.max(1, Math.round(performance.now() - started)),
    };
  }
}

// ============================================================================
// HTML/CSS Preview + Isolated Console Bridge
// ============================================================================

export function buildSandboxedHtmlSrcDoc(htmlCode: string, runToken: string): string {
  const bridgeScript = `<script>
(function() {
  var token = ${JSON.stringify(runToken)};
  function post(level, args) {
    try {
      var text = Array.prototype.slice.call(args).map(function(a) {
        if (typeof a === 'string') return a;
        try { return JSON.stringify(a); } catch (e) { return String(a); }
      }).join(' ');
      window.parent.postMessage({ source: 'lifevika-html-sandbox', token: token, level: level, text: text }, '*');
    } catch (e) {}
  }
  var origLog = console.log;
  var origWarn = console.warn;
  var origErr = console.error;
  console.log = function() { post('log', arguments); if (origLog) origLog.apply(console, arguments); };
  console.warn = function() { post('warn', arguments); if (origWarn) origWarn.apply(console, arguments); };
  console.error = function() { post('error', arguments); if (origErr) origErr.apply(console, arguments); };
  window.addEventListener('error', function(ev) {
    post('error', [ev.message || 'Script error']);
  });
})();
</script>`;

  if (/<\/body>/i.test(htmlCode)) {
    return htmlCode.replace(/<\/body>/i, `${bridgeScript}</body>`);
  }
  return `${htmlCode}\n${bridgeScript}`;
}
