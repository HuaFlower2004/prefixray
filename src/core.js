// A reproducible comparison model, deliberately independent of provider tokenizers.
// Order top-level prompt fields explicitly. Keep nested key and array order intact.
export const fields = [
  'model',
  'tools',
  'tool_choice',
  'response_format',
  'text',
  'reasoning',
  'thinking',
  'instructions',
  'system',
  'messages',
  'input',
  'prompt',
];
const encoder = new TextEncoder();
const bytes = (str) => encoder.encode(str).length;
const record = (x) => x && typeof x === 'object' && !Array.isArray(x);
const same = (values) => values.every((v) => v === values[0]);
const own = (x, k) => x != null && Object.hasOwn(x, k);
const pathString = (path) =>
  path.map((k) => '/' + String(k).replaceAll('~', '~0').replaceAll('/', '~1')).join('');
export function at(item, path) {
  return path.reduce((v, k) => (own(v, k) ? v[k] : undefined), item);
}

export function parseRequests(input) {
  // Suppress parser diagnostics containing potentially sensitive strings.
  const text = input.trim();
  if (!text) throw Error('Empty input.');
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    const rows = text.split(/\r?\n/);
    value = [];
    for (let i = 0; i < rows.length; i++) {
      if (!rows[i].trim()) continue;
      try {
        value.push(JSON.parse(rows[i]));
      } catch {
        throw Error('Expected JSON, an array or JSONL. Check line ' + (i + 1) + '.');
      }
    }
  }
  return Array.isArray(value) ? value : [value];
}

function validate(x, depth = 0) {
  if (depth > 80) throw Error('JSON nesting exceeds 80 levels.');
  if (typeof x === 'number' && !Number.isFinite(x)) throw Error('Numbers must be finite.');
  if (x && typeof x === 'object') for (const value of Object.values(x)) validate(value, depth + 1);
}

export function project(request) {
  if (
    !record(request) ||
    !['input', 'messages', 'system', 'instructions', 'prompt'].some((k) => own(request, k))
  )
    throw Error('Each request needs input, messages, instructions, system or prompt.');
  validate(request);
  return Object.fromEntries(fields.filter((k) => own(request, k)).map((k) => [k, request[k]]));
}

// Use an entire Unicode code point as the smallest matching unit.
export function commonLength(strings) {
  const first = strings[0];
  let n = first.length;
  for (let j = 1; j < strings.length; j++) {
    let i = 0;
    const other = strings[j];
    while (i < n && first.charCodeAt(i) === other.charCodeAt(i)) i++;
    n = i;
  }
  if (n && /[\ud800-\udbff]/.test(first[n - 1]) && /[\udc00-\udfff]/.test(first[n] || '')) n--;
  return n;
}

// Follow serialization order, including array lengths and object insertion order.
export function difference(values, path = []) {
  if (same(values)) return null;
  if (values.every(Array.isArray)) {
    const limit = Math.max(...values.map((v) => v.length));
    for (let i = 0; i < limit; i++) {
      const d = difference(
        values.map((v) => v[i]),
        path.concat(i),
      );
      if (d) return d;
    }
  } else if (values.every(record)) {
    const keys = values.map(Object.keys);
    const limit = Math.max(...keys.map((v) => v.length));
    for (let i = 0; i < limit; i++) {
      const names = keys.map((keys) => keys[i]);
      if (!same(names)) {
        const orderOnly = same(keys.map((k) => JSON.stringify([...k].sort())));
        const available = names.filter((k) => k !== undefined);
        return {
          path: !orderOnly && same(available) ? path.concat(available[0]) : path,
          reason: orderOnly ? 'keys' : 'shape',
        };
      }
      const d = difference(
        values.map((v) => v[names[0]]),
        path.concat(names[0]),
      );
      if (d) return d;
    }
  } else {
    return { path, reason: values.includes(undefined) ? 'length' : 'value' };
  }
  return null;
}

function measure(projected) {
  const strings = projected.map((item) => JSON.stringify(item));
  const sizes = strings.map(bytes);
  const common = bytes(strings[0].slice(0, commonLength(strings)));
  const changed = difference(projected);
  return { common, sizes, percent: (100 * common) / Math.max(...sizes), changed };
}

function substitute(items, path, values) {
  return items.map((item, i) => {
    const copy = structuredClone(item);
    const container = at(copy, path.slice(0, -1));
    container[path.at(-1)] = values[i];
    return copy;
  });
}

function propose(requests, projected, baseline) {
  const diff = baseline.changed;
  if (!diff) return null;
  const path = diff.path,
    values = projected.map((v) => at(v, path));
  const choices = [];
  function consider(kind, p, parts) {
    const trial = substitute(projected, p, parts);
    const stats = measure(trial);
    if (stats.common > baseline.common)
      choices.push({
        kind,
        path: p,
        gain: stats.common - baseline.common,
        stats,
        requests: substitute(requests, p, parts),
      });
  }
  // Sorting is offered only if it makes every tool list exactly identical.
  if (path[0] === 'tools' && projected.every((v) => Array.isArray(v.tools))) {
    const lists = projected.map((v) =>
      [...v.tools].sort((a, b) => {
        const x = JSON.stringify(a),
          y = JSON.stringify(b);
        return x < y ? -1 : x > y ? 1 : 0;
      }),
    );
    if (same(lists.map((v) => JSON.stringify(v)))) consider('tools', ['tools'], lists);
  }
  if (diff.reason === 'keys' && path.length && values.every(record)) {
    const sorted = values.map((v) =>
      Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((k) => [k, v[k]]),
      ),
    );
    if (same(sorted.map((v) => JSON.stringify(v)))) consider('keys', path, sorted);
  }
  // Preserve role, block, all text and line separator style. Never cross messages.
  if (
    ['system', 'instructions', 'messages', 'input', 'prompt'].includes(path[0]) &&
    ['system', 'instructions', 'content', 'text', 'input', 'prompt'].includes(path.at(-1)) &&
    values.every((v) => typeof v === 'string' && v.includes('\n'))
  ) {
    const seps = values.map((v) => (v.includes('\r\n') ? '\r\n' : '\n'));
    const lines = values.map((v, i) => v.split(seps[i]));
    if (same(lines.map((rows) => rows.length)) && lines[0].length <= 10000) {
      const stable = [],
        variable = [];
      const tail = lines.every((r) => r.at(-1) === '') ? [lines[0].length - 1] : [];
      for (let i = 0; i < lines[0].length - tail.length; i++) {
        (same(lines.map((r) => r[i])) ? stable : variable).push(i);
      }
      if (stable.length && variable.length) {
        const order = stable.concat(variable, tail);
        const updated = lines.map((r, i) => order.map((j) => r[j]).join(seps[i]));
        consider('lines', path, updated);
      }
    }
  }
  return choices.sort((a, b) => b.gain - a.gain)[0] || null;
}

export function analyze(requests) {
  if (!Array.isArray(requests) || requests.length < 2 || requests.length > 200)
    throw Error('Compare 2 to 200 requests.');
  const projected = requests.map(project);
  const stats = measure(projected);
  const skipped = new Set(requests.flatMap(Object.keys).filter((k) => !fields.includes(k)));
  const warnings = [];
  if (skipped.size) warnings.push('excluded');
  if (!same(projected.map((v) => v.model))) warnings.push('model');
  if (requests.some((v) => own(v, 'previous_response_id') || own(v, 'conversation')))
    warnings.push('history');
  if (!same(requests.map((v) => v.prompt_cache_key))) warnings.push('routing');
  const candidate = propose(requests, projected, stats);
  return { ...stats, skipped: skipped.size, warnings, candidate };
}

// Keep prompts and unknown keys out of the default CLI and exported JSON.
const safeKeys = new Set([
  ...fields,
  'content',
  'role',
  'type',
  'name',
  'description',
  'function',
  'parameters',
  'properties',
  'items',
  'input_schema',
  'arguments',
  'cache_control',
  'required',
  'strict',
]);
export function pointer(path, mask = false) {
  return (
    pathString(path.map((k) => (mask && typeof k === 'string' && !safeKeys.has(k) ? '*' : k))) ||
    '(root)'
  );
}
export function report(result) {
  const { common, sizes, percent, changed, skipped, warnings, candidate } = result;
  return {
    format: 'prefixray/v1',
    unit: 'projected UTF-8 bytes',
    count: sizes.length,
    sizes,
    common,
    percent: +percent.toFixed(3),
    first: changed ? pointer(changed.path, true) : null,
    reason: changed?.reason ?? null,
    excludedKeys: skipped,
    warnings,
    candidate: candidate
      ? {
          kind: candidate.kind,
          path: pointer(candidate.path, true),
          common: candidate.stats.common,
          gain: candidate.gain,
        }
      : null,
  };
}

const rules = [
  'You are a release engineer. Read the supplied change and return a concise review.',
  'Group breaking behavior, migrations and follow-up work into separate sections.',
  'Use evidence from the diff. Reference a path and a line when available.',
  'Avoid guesses. If information is missing, ask one specific question.',
  'For each risk, provide one small reproducible check and describe the expected result.',
  'Keep code identifiers unchanged. Preserve technical terms from the original report.',
  'Prioritize user-visible issues. Leave out formatting preferences and generated files.',
  'Finish with a one-sentence summary of the impact for the on-call engineer.',
].join('\n');
const tools = ['search_files', 'read_patch', 'list_owners'].map((name) => ({
  name,
  description: name.replaceAll('_', ' ') + ' in this workspace',
  input_schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
}));
export const examples = {
  timestamp: ['09:14:22', '13:42:01', '17:38:55'].map((time, i) => ({
    model: 'demo-chat',
    messages: [
      { role: 'system', content: 'Review rules\nRun time: 2026-05-18 ' + time + ' UTC\n' + rules },
      {
        role: 'user',
        content: [
          'Review the login change.',
          'Check the export handler.',
          'Inspect the retry logic.',
        ][i],
      },
    ],
    temperature: 0.1,
  })),
  tools: [tools, [tools[1], tools[2], tools[0]]].map((list, i) => ({
    model: 'demo-messages',
    tools: list,
    system: rules,
    messages: [{ role: 'user', content: i ? 'Review parser.ts' : 'Review client.ts' }],
  })),
  continuation: [false, true].map((more) => ({
    model: 'demo-responses',
    instructions: rules,
    input: [
      { role: 'user', content: 'Check this change.' },
      ...(more ? [{ role: 'assistant', content: 'Please include the diff.' }] : []),
    ],
  })),
};
