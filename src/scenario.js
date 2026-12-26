import { project, difference, pointer } from './core.js';
const utf8 = new TextEncoder();
const positiveCount = (n) => Number.isSafeInteger(n) && n >= 0;

export const traceOptions = { ttl: 300, capacity: 256, block: 64, minimum: 64, spacing: 1000 };
export function configuration(input = {}) {
  const options = { ...traceOptions, ...input };
  for (const [key, max] of [
    ['ttl', 86400 * 30],
    ['capacity', 50000],
    ['block', 1048576],
    ['minimum', 32000000],
    ['spacing', 86400000],
  ]) {
    if (
      !positiveCount(options[key]) ||
      options[key] > max ||
      (!options[key] && ['ttl', 'block', 'capacity'].includes(key))
    )
      throw Error('Invalid setting: ' + key);
  }
  return options;
}

// Use only provider-reported counters. A missing value is different from a measured zero.
export function observedUsage(usage) {
  if (!usage || typeof usage !== 'object') return null;
  let total, read, source;
  if ('cache_read_input_tokens' in usage) {
    const write = usage.cache_creation_input_tokens;
    if (![usage.input_tokens, usage.cache_read_input_tokens, write].every(positiveCount))
      return null;
    read = usage.cache_read_input_tokens;
    total = usage.input_tokens + read + write;
    source = 'messages';
  } else if (usage.input_tokens_details) {
    total = usage.input_tokens;
    read = usage.input_tokens_details.cached_tokens;
    source = 'responses';
  } else {
    total = usage.prompt_tokens;
    read = usage.prompt_tokens_details?.cached_tokens;
    source = 'chat';
  }
  if (!positiveCount(total) || !positiveCount(read) || read > total || total > 1e9) return null;
  return { read, total, source };
}
export function prepareTrace(inputs, spacing = 1000) {
  if (!Array.isArray(inputs) || !inputs.length || inputs.length > 50000)
    throw Error('Use 1–50,000 trace records.');
  if (!positiveCount(spacing) || spacing > 86400000) throw Error('Invalid spacing.');
  const rows = [];
  let last = -1,
    bytes = 0;
  const timed = inputs[0]?.at_ms !== undefined;
  const groups = new Map();
  for (const [id, record] of inputs.entries()) {
    if (!record || typeof record !== 'object' || Array.isArray(record))
      throw Error('Invalid trace record ' + (id + 1));
    if ((record.at_ms !== undefined) !== timed)
      throw Error('Provide at_ms for all records or none.');
    const at = timed ? record.at_ms : id * spacing;
    if (!positiveCount(at) || at < last)
      throw Error('Times must be nonnegative, increasing or equal. Check row ' + (id + 1));
    last = at;
    const req = record.request ?? record;
    const body = project(req);
    const serialized = JSON.stringify(body);
    const size = utf8.encode(serialized).length;
    bytes += size;
    if (bytes > 32000000) throw Error('Combined projections exceed 32 MB.');
    const scope = JSON.stringify([
      record.tenant ?? null,
      record.provider ?? null,
      req.model ?? null,
      req.prompt_cache_key ?? null,
    ]);
    if (!groups.has(scope)) groups.set(scope, groups.size + 1);
    rows.push({
      id,
      at,
      request: req,
      body,
      serialized,
      size,
      group: groups.get(scope),
      implicit: Object.hasOwn(req, 'previous_response_id') || Object.hasOwn(req, 'conversation'),
      actual: observedUsage(record.usage),
      hasUsage: record.usage != null,
    });
  }
  return { rows, groups: groups.size, clock: timed ? 'recorded' : 'synthetic', spacing, bytes };
}

// A compressed radix edge spans [parent.depth, depth) in its latest string.
// The most recent descendant is also the last to expire under LRU + fixed TTL.
// Retain old edges for miss diagnostics, but never match an evicted record.
class PrefixIndex {
  constructor(options) {
    this.opts = options;
    this.roots = new Map();
    this.active = new Map();
    this.evicted = 0;
    this.expired = 0;
    this.nodes = 0;
  }
  edge(depth, row) {
    this.nodes++;
    return { depth, latest: row, children: new Map() };
  }
  observe(row) {
    const { ttl, capacity } = this.opts;
    while (this.active.size) {
      const [key, first] = this.active.entries().next().value;
      if (row.at - first.at < ttl * 1000) break;
      this.active.delete(key);
      first.inactive = 'expired';
      this.expired++;
    }
    const word = row.serialized;
    let root = this.roots.get(row.group);
    if (!root) {
      root = this.edge(0, null);
      this.roots.set(row.group, root);
    }
    let cursor = root,
      depth = 0,
      best = null,
      common = 0,
      cause = 'cold';
    const exactKey = row.group + '|' + word;
    while (depth < word.length) {
      const token = word.codePointAt(depth);
      const node = cursor.children.get(token);
      if (!node) {
        cursor.children.set(token, this.edge(word.length, row));
        break;
      }
      const prev = node.latest;
      if (!prev.inactive) best = prev;
      else if (!best) cause = prev.inactive;
      const end = Math.min(word.length, node.depth);
      while (depth < end && word.codePointAt(depth) === prev.serialized.codePointAt(depth))
        depth += word.codePointAt(depth) > 65535 ? 2 : 1;
      if (!prev.inactive) common = depth;
      if (depth < node.depth) {
        const split = this.edge(depth, row);
        split.children.set(prev.serialized.codePointAt(depth), node);
        if (depth < word.length)
          split.children.set(word.codePointAt(depth), this.edge(word.length, row));
        cursor.children.set(token, split);
        break;
      }
      node.latest = row;
      cursor = node;
    }
    // Updating a duplicate refreshes its position without taking a second slot.
    this.active.delete(exactKey);
    this.active.set(exactKey, row);
    if (this.active.size > capacity) {
      const [key, first] = this.active.entries().next().value;
      this.active.delete(key);
      first.inactive = 'capacity';
      this.evicted++;
    }
    if (common && common < word.length && /[\ud800-\udbff]/.test(word[common - 1])) common--;
    return { best, cause, bytes: best ? utf8.encode(word.slice(0, common)).length : 0 };
  }
}

export function replayTrace(trace, input = {}) {
  const { rows, clock, groups } = trace;
  const opts = configuration({ ...input, spacing: trace.spacing });
  const index = new PrefixIndex(opts);
  const outcomes = [],
    paths = new Map(),
    reasons = {};
  let full = 0,
    reuse = 0,
    hits = 0,
    covered = 0,
    excluded = 0,
    provided = 0,
    observed = 0,
    total = 0,
    invalid = 0;
  for (const original of rows) {
    // Each simulation owns mutable eviction metadata. Never mutate the trace.
    const row = { ...original };
    let source = null,
      shared = 0,
      credited = 0,
      reason = 'server-history',
      path = null;
    if (!row.implicit) {
      const { best, cause, bytes } = index.observe(row);
      full += row.size;
      shared = bytes;
      if (best) {
        source = best.id + 1;
        const d = difference([best.body, row.body]);
        if (d) {
          path = pointer(d.path, true);
          const info = paths.get(path) ?? { path, count: 0, tailBytes: 0 };
          info.count++;
          info.tailBytes += row.size - shared;
          paths.set(path, info);
        }
        const quantized = Math.floor(shared / opts.block) * opts.block;
        credited = quantized >= opts.minimum ? quantized : 0;
        reason = credited ? 'reuse' : 'below-minimum';
        if (credited) hits++;
        reuse += credited;
      } else reason = cause;
    } else excluded++;
    if (row.actual) {
      provided++;
      observed += row.actual.read;
      total += row.actual.total;
      if (row.actual.read > 0) covered++;
    } else if (row.hasUsage) invalid++;
    reasons[reason] = (reasons[reason] ?? 0) + 1;
    outcomes.push({
      row: row.id + 1,
      at_ms: row.at - rows[0].at,
      group: row.group,
      bytes: row.size,
      source,
      shared,
      credited,
      reason,
      path,
      actual: row.actual,
    });
  }
  return {
    format: 'prefixray/trace-v1',
    clock,
    settings: opts,
    count: rows.length,
    groups,
    excluded,
    simulation: {
      eligible: rows.length - excluded,
      bytes: full,
      reusableBytes: reuse,
      share: full ? (100 * reuse) / full : null,
      hits,
      evictions: index.evicted,
      expired: index.expired,
      reasons,
      indexNodes: index.nodes,
    },
    measured: {
      provided,
      invalid,
      withReads: covered,
      inputTokens: total,
      readTokens: observed,
      share: total ? (100 * observed) / total : null,
    },
    changes: [...paths.values()]
      .sort((a, b) => b.tailBytes - a.tailBytes || b.count - a.count)
      .slice(0, 20),
    outcomes,
  };
}
export function scenarioGrid(trace, options = {}) {
  const opts = configuration(options);
  const variants = [
    ['current', {}],
    ['short-ttl', { ttl: Math.max(1, Math.floor(opts.ttl / 4)) }],
    ['long-ttl', { ttl: Math.min(2592000, opts.ttl * 4) }],
    ['more-slots', { capacity: Math.min(50000, opts.capacity * 4) }],
    ['exact-bytes', { minimum: 1, block: 1 }],
  ];
  return variants.map(([name, extra]) => {
    const r = replayTrace(trace, { ...opts, ...extra });
    return {
      name,
      settings: r.settings,
      share: r.simulation.share,
      reusableBytes: r.simulation.reusableBytes,
      hits: r.simulation.hits,
    };
  });
}
export function demoTrace() {
  const rules =
    'Summarize the patch. Preserve names and numbers. Describe one concrete test. '.repeat(5);
  return [0, 4, 7, 12, 27, 50, 55, 68, 94, 112, 520, 532].map((seconds, i) => {
    const label = [1, 3, 6, 9].includes(i) ? 'billing' : 'platform';
    const drift = i === 5 || i === 10;
    return {
      at_ms: seconds * 1000,
      tenant: label,
      provider: 'example',
      request: {
        model: 'demo-model',
        instructions: (drift ? 'Now ' + seconds + '\n' : '') + rules,
        input: 'Review change ' + (i + 1),
      },
      usage: {
        input_tokens: 160,
        input_tokens_details: { cached_tokens: [2, 3, 4, 7, 8].includes(i) ? 120 : 0 },
      },
    };
  });
}
