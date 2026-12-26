#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { analyze, report, parseRequests, examples } from './src/core.js';
import {
  prepareTrace,
  replayTrace,
  scenarioGrid,
  demoTrace,
  traceOptions,
} from './src/scenario.js';

const usage = `PrefixRay · compare the shared prefix of local LLM request bodies

  prefixray --demo
  prefixray --trace --demo --grid
  prefixray --trace workload.jsonl --ttl 300 --capacity 256 --block 64 --minimum 64 --json
  --spacing 1000    assumed gap (ms) for traces without at_ms
  --min-observed 50 require measured read-token share of at least 50% and full counters
  --min-reuse 20    require simulated shared-byte ratio of at least 20%
  prefixray first.json second.json --json
  prefixray requests.jsonl --min-bytes 512
  prefixray --text first.txt second.txt
  prefixray - < requests.jsonl

  --min-share 0..100   fail below this percent of the longest projection
  --min-bytes N        fail below N shared UTF-8 bytes
  --emit-candidate     print proposed request bodies, including private text
  --json               print a compact report without prompt values

Exit 0: pass, 1: invalid input or no requested candidate, 2: below threshold.
Measurements describe compact JSON projections, not provider cache hits.`;
function main() {
  const { values: v, positionals: files } = parseArgs({
    allowPositionals: true,
    options: {
      demo: { type: 'boolean' },
      trace: { type: 'boolean' },
      grid: { type: 'boolean' },
      ...Object.fromEntries(
        [...Object.keys(traceOptions), 'min-observed', 'min-reuse'].map((k) => [
          k,
          { type: 'string' },
        ]),
      ),
      json: { type: 'boolean' },
      text: { type: 'boolean' },
      help: { type: 'boolean' },
      'min-bytes': { type: 'string' },
      'min-share': { type: 'string' },
      'emit-candidate': { type: 'boolean' },
    },
  });
  if (v.help || process.argv.length === 2) return console.log(usage);
  if (v.demo && (files.length || v.text)) throw Error('Use --demo alone or supply input paths.');
  if (v.json && v['emit-candidate']) throw Error('Choose either --json or --emit-candidate.');
  const minBytes = Number(v['min-bytes'] ?? 0),
    minPercent = Number(v['min-share'] ?? 0);
  if (!Number.isSafeInteger(minBytes) || minBytes < 0 || !(minPercent >= 0 && minPercent <= 100))
    throw Error('Invalid thresholds. See --help.');
  if (files.filter((f) => f === '-').length > 1) throw Error('Use stdin only once.');
  let size = 0;
  const requests = v.demo
    ? v.trace
      ? demoTrace()
      : examples.timestamp
    : files.flatMap((path) => {
        const data = readFileSync(path === '-' ? 0 : path, 'utf8');
        size += Buffer.byteLength(data);
        if (size > 8_000_000) throw Error('Inputs exceed 8 MB.');
        return v.text ? [{ input: data }] : parseRequests(data);
      });
  if (
    !v.trace &&
    ['grid', 'min-reuse', 'min-observed', ...Object.keys(traceOptions)].some(
      (k) => v[k] !== undefined,
    )
  )
    throw Error('These options require --trace.');
  if (v.trace) {
    if (v['emit-candidate'] || v['min-bytes'] || v['min-share'])
      throw Error('Trace mode uses --min-reuse and --min-observed.');
    const settings = Object.fromEntries(
      Object.entries(traceOptions).map(([k, val]) => [k, Number(v[k] ?? val)]),
    );
    const trace = prepareTrace(requests, settings.spacing);
    const r = replayTrace(trace, settings),
      s = r.simulation,
      m = r.measured;
    if (v.grid) r.grid = scenarioGrid(trace, settings);
    for (const key of ['min-reuse', 'min-observed'])
      if (v[key] !== undefined) {
        const level = Number(v[key]);
        if (!(level >= 0 && level <= 100)) throw Error('Invalid gate.');
        const value = key === 'min-reuse' ? s.share : m.provided === r.count ? m.share : null;
        if (value === null || value < level) process.exitCode = 2;
      }
    if (v.json) return console.log(JSON.stringify(r, null, 2));
    console.log('Trace · ' + r.count + ' rows · ' + r.groups + ' groups · ' + r.clock + ' time');
    console.log(
      'Simulated: ' +
        s.reusableBytes +
        ' / ' +
        s.bytes +
        ' B · ' +
        s.hits +
        ' hits · ' +
        r.excluded +
        ' excluded',
    );
    console.log(
      'Observed: ' +
        m.readTokens +
        ' / ' +
        m.inputTokens +
        ' tokens · ' +
        m.provided +
        '/' +
        r.count +
        ' rows metered',
    );
    if (r.grid) for (const g of r.grid) console.log(g.name, g.reusableBytes + ' B');
    return;
  }
  const result = analyze(requests),
    r = report(result);
  if (v['emit-candidate']) {
    if (!result.candidate) throw Error('No supported rearrangement increased the prefix.');
    console.error(
      'Review the proposed order carefully. These bodies include the original content.',
    );
    console.log(JSON.stringify(result.candidate.requests, null, 2));
  } else if (v.json) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(
      `PrefixRay   ${r.count} requests · ${r.common} / ${Math.max(...r.sizes)} B shared (${r.percent}%)`,
    );
    console.log(r.first ? `First change   ${r.first} (${r.reason})` : 'Identical projected JSON.');
    if (r.candidate)
      console.log(
        `What if        ${r.candidate.kind} at ${r.candidate.path} → ${r.candidate.common} B (+${r.candidate.gain})`,
      );
    if (r.warnings.length)
      console.log(
        'Check          ' + r.warnings.join(', ') + ' · excluded keys: ' + r.excludedKeys,
      );
    console.log('Local projection only. Check actual cache usage with the provider.');
  }
  if (result.common < minBytes || result.percent < minPercent) process.exitCode = 2;
}
try {
  main();
} catch (e) {
  console.error('prefixray:', e.message);
  process.exitCode = 1;
}
