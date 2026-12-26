#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { analyze, report, parseRequests, examples } from './src/core.js';

const usage = `PrefixRay · compare the shared prefix of local LLM request bodies

  prefixray --demo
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
    ? examples.timestamp
    : files.flatMap((path) => {
        const data = readFileSync(path === '-' ? 0 : path, 'utf8');
        size += Buffer.byteLength(data);
        if (size > 8_000_000) throw Error('Inputs exceed 8 MB.');
        return v.text ? [{ input: data }] : parseRequests(data);
      });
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
