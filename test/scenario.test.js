import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  replayTrace,
  prepareTrace,
  observedUsage,
  scenarioGrid,
  demoTrace,
} from '../src/scenario.js';

// Deliberately slow independent reference using literal Unicode characters and LRU.
function reference(trace, opts) {
  const active = [];
  return trace.rows.map((row) => {
    while (active.length && row.at - active[0].at >= opts.ttl * 1000) active.shift();
    let best = null,
      n = 0;
    for (const previous of active) {
      if (previous.group !== row.group) continue;
      const a = Array.from(previous.serialized),
        b = Array.from(row.serialized);
      let i = 0;
      while (i < a.length && a[i] === b[i]) i++;
      const bytes = Buffer.byteLength(a.slice(0, i).join(''));
      if (bytes >= n) {
        n = bytes;
        best = previous.id + 1;
      }
    }
    const index = active.findIndex((p) => p.group === row.group && p.serialized === row.serialized);
    if (index !== -1) active.splice(index, 1);
    active.push(row);
    if (active.length > opts.capacity) active.shift();
    return [best, n];
  });
}
test('compressed prefix index matches brute force over irregular times, Unicode and evictions', () => {
  let seed = 195;
  const r = (max) => (seed = (seed * 16807) % 2147483647) % max;
  for (let j = 0; j < 55; j++) {
    let at = 0;
    const items = Array.from({ length: 85 }, () => {
      at += r(800);
      return {
        at_ms: at,
        tenant: r(2),
        request: {
          model: 'x' + r(2),
          input: ['a', 'b', 'ab', 'ab中', 'x', '😀', '😃', 'a😄', 'a😀'][r(9)],
        },
      };
    });
    const trace = prepareTrace(items);
    const opts = { capacity: 1 + r(30), ttl: 1 + r(9) };
    const expected = reference(trace, opts);
    const result = replayTrace(trace, opts);
    assert.deepEqual(
      result.outcomes.map((x) => [x.source, x.shared]),
      expected,
    );
    assert.deepEqual(replayTrace(trace, opts), result);
    assert.ok(result.simulation.indexNodes <= trace.groups + 2 * trace.rows.length);
  }
});
test('distinct duplicate values refresh TTL and recency without taking a second slot', () => {
  const t = prepareTrace(['a', 'b', 'a', 'c', 'b'].map((input) => ({ input })));
  const r = replayTrace(t, { capacity: 2, minimum: 1, block: 1 });
  assert.equal(r.outcomes[2].source, 1);
  assert.equal(r.simulation.evictions, 2);
  assert.equal(r.outcomes[4].source, 4);
});
test('known zeros, unavailable counters, nested OpenAI and Claude counters stay separate', () => {
  assert.equal(observedUsage({ input_tokens: 3 }), null);
  assert.equal(
    observedUsage({ input_tokens: 4, input_tokens_details: { cached_tokens: 7 } }),
    null,
  );
  assert.equal(
    observedUsage({ prompt_tokens: 8, prompt_tokens_details: { cached_tokens: 0 } }).read,
    0,
  );
  const m = observedUsage({
    cache_read_input_tokens: 12,
    cache_creation_input_tokens: 5,
    input_tokens: 3,
  });
  assert.equal(m.total, 20);
  const input = demoTrace();
  const t = prepareTrace(input);
  assert.equal(replayTrace(t).measured.share, 31.25);
  assert.equal(scenarioGrid(t).length, 5);
});
test('chronology and settings validation', () => {
  assert.throws(() => prepareTrace([{ at_ms: 1, input: 'a' }, { input: 'x' }]), /all records/);
  assert.throws(
    () =>
      prepareTrace([
        { at_ms: 2, input: 'a' },
        { at_ms: 1, input: 'x' },
      ]),
    /Times/,
  );
  assert.throws(() => replayTrace(prepareTrace([{ input: 'x' }]), { block: 0 }), /setting/);
});
test('isolate routing, skip remote histories, suppress private keys and request text', () => {
  const records = ['a', 'b', 'b', 'b'].map((v, i) => ({
    tenant: 'acct-secret',
    request: {
      model: 'model-secret',
      prompt_cache_key: v,
      input: { 'secret-path': 'sensitive-' + i },
    },
  }));
  records[1].request.previous_response_id = 'secret-id';
  const r = replayTrace(prepareTrace(records));
  assert.equal(r.excluded, 1);
  assert.equal(r.outcomes[2].source, null);
  assert.equal(r.outcomes[3].source, 3);
  assert.doesNotMatch(JSON.stringify(r), /secret|sensitive/);
});
test('time to live and floor-to-block boundary are explicit', () => {
  const run = prepareTrace([0, 999, 1999].map((at_ms) => ({ at_ms, input: 'hello' })));
  const r = replayTrace(run, { ttl: 1, minimum: 8, block: 8 });
  assert.equal(r.outcomes[1].credited, 16);
  assert.equal(r.outcomes[2].reason, 'expired');
});
test('CLI never treats missing measurements as hits', () => {
  const run = (args, input) =>
    spawnSync(process.execPath, ['cli.js', '--trace', '--json', ...args], {
      input,
      encoding: 'utf8',
    });
  assert.equal(run(['--demo', '--min-observed', '30']).status, 0);
  assert.equal(run(['--demo', '--min-observed', '32']).status, 2);
  assert.equal(run(['-', '--min-observed', '0'], '{"input":"text"}').status, 2);
});
