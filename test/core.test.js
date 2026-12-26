import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import {
  analyze,
  report,
  project,
  pointer,
  parseRequests,
  examples,
  commonLength,
} from '../src/core.js';

test('JSON, arrays, JSONL, BOM, CRLF, private parse errors', () => {
  const body = '{"input":"test"}';
  assert.equal(parseRequests('\ufeff' + body).length, 1);
  assert.equal(parseRequests('[' + body + ']').length, 1);
  assert.equal(parseRequests(body + '\r\n\n' + body).length, 2);
  assert.throws(
    () => parseRequests(body + '\nSECRET'),
    (e) => !e.message.includes('SECRET'),
  );
  assert.throws(() => analyze([{}, {}]), /request/i);
  assert.throws(() => analyze([{ input: 'test' }]), /2 to 200/);
});
test('first position in a group, stable candidate and original values', () => {
  const input = structuredClone(examples.timestamp);
  const stats = analyze(input);
  assert.equal(stats.common, 96);
  assert.equal(stats.candidate.stats.common, 737);
  assert.equal(analyze(stats.candidate.requests).common, 737);
  assert.equal(report(stats).first, '/messages/0/content');
  assert.deepEqual(input, examples.timestamp);
  assert.equal(stats.candidate.requests[0].temperature, 0.1);
  for (const [i, item] of stats.candidate.requests.entries()) {
    const parts = (x) => x.messages[0].content.split('\n').sort();
    assert.deepEqual(parts(item), parts(input[i]));
    assert.equal(item.messages[1].content, input[i].messages[1].content);
  }
});
test('multi-byte Unicode prefixes use complete characters', () => {
  assert.equal(commonLength(['a😀', 'a😄']), 1);
  const result = analyze([{ input: '中😀' }, { input: '中🙃' }]);
  assert.equal(result.common, Buffer.byteLength('{"input":"中'));
  assert.equal(result.percent, (result.common / result.sizes[0]) * 100);
});
test('normalizes top-level order and ignores unrelated data', () => {
  const r = analyze([
    { input: 'x', model: 'm', temperature: 2 },
    { model: 'm', input: 'x', stream: true },
  ]);
  assert.equal(r.percent, 100);
  assert.equal(r.changed, null);
  assert.equal(r.skipped, 2);
  assert.ok(
    analyze([
      { input: 'x', model: 'a' },
      { input: 'x', model: 'b' },
    ]).warnings.includes('model'),
  );
});
test('nested object order, masked keys, array appends and missing fields', () => {
  const key = 'private~/secret';
  assert.equal(pointer([key]), '/private~0~1secret');
  const order = analyze([
    { input: { [key]: { b: 1, a: 2 } } },
    { input: { [key]: { a: 2, b: 1 } } },
  ]);
  assert.equal(order.changed.reason, 'keys');
  assert.equal(order.candidate.stats.percent, 100);
  assert.equal(report(order).first, '/input/*');
  assert.doesNotMatch(JSON.stringify(report(order)), /private|secret/);
  assert.equal(report(analyze(examples.continuation)).first, '/input/1');
  assert.equal(analyze([{ input: { a: 1 } }, { input: { a: 1, b: 2 } }]).changed.reason, 'shape');
});
test('only equivalent tool lists can be normalized', () => {
  const input = structuredClone(examples.tools);
  assert.equal(analyze(input).candidate.kind, 'tools');
  input[1].tools[0] = { name: 'other' };
  assert.equal(analyze(input).candidate, null);
});
test('projection warnings include external history and routing', () => {
  const r = analyze([
    { input: 'x', prompt_cache_key: 'k', previous_response_id: 'r' },
    { input: 'x' },
  ]);
  assert.deepEqual(r.warnings, ['excluded', 'history', 'routing']);
  assert.throws(() => project({ input: Infinity }), /finite/);
});
test('CRLF line content survives a proposed move', () => {
  const items = ['a', 'b'].map((v) => ({ input: v + '\r\nstable\r\nmore' }));
  assert.equal(analyze(items).candidate.requests[0].input, 'stable\r\nmore\r\na');
  const ending = items.map((r) => ({ input: r.input + '\r\n' }));
  assert.equal(analyze(ending).candidate.requests[0].input, 'stable\r\nmore\r\na\r\n');
  assert.equal(analyze(items.map((v) => ({ input: { image_url: v.input } }))).candidate, null);
});
test('seeded prefix comparison agrees with an independent Unicode reference', () => {
  const alphabet = ['中', 'x', 'a', '\n', '😀', '😄', '\\', '"', '\t'];
  let state = 501;
  const random = (n) => (state = (state * 16807) % 2147483647) % n;
  const str = (n) => Array.from({ length: n }, () => alphabet[random(alphabet.length)]).join('');
  for (let i = 0; i < 120; i++) {
    const shared = str(random(40));
    const group = Array.from({ length: 2 + random(4) }, () => ({ input: shared + str(random(8)) }));
    const rows = group.map((v) => Array.from(JSON.stringify(v)));
    let n = 0;
    while (n < rows[0].length && rows.every((r) => r[n] === rows[0][n])) n++;
    assert.equal(analyze(group).common, Buffer.byteLength(rows[0].slice(0, n).join('')));
  }
});
test('CLI status distinguishes bad input, regressions and valid comparisons', () => {
  const run = (args, input) =>
    spawnSync(process.execPath, ['cli.js', ...args], { input, encoding: 'utf8' });
  const file = readFileSync('examples/timestamp.jsonl', 'utf8');
  const result = run(['-', '--json', '--min-share', '80'], file);
  assert.equal(result.status, 2);
  assert.equal(JSON.parse(result.stdout).candidate.gain, 641);
  assert.doesNotMatch(result.stdout, /2026-05|login/);
  assert.equal(run(['--demo', '--min-bytes', '96']).status, 0);
  assert.equal(run(['examples/timestamp.jsonl', '--min-bytes', '96']).status, 0);
  assert.equal(run(['--text', 'examples/tools.jsonl', 'examples/continuation.jsonl']).status, 0);
  assert.equal(run(['--demo', '--min-share', '101']).status, 1);
  assert.equal(run(['-'], '{"input":"x"}').status, 1);
  assert.doesNotMatch(run(['-'], 'secret text').stderr, /secret text/);
});
