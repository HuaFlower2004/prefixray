# PrefixRay

**Where did my prompt prefix break?** Compare 2–200 LLM request bodies, find the first changing field, and preview a longer shared prefix without sending a request.

**[Live demo](https://huaflower2004.github.io/prefixray/)** · [Download](https://github.com/HuaFlower2004/prefixray/releases/latest) · [简体中文](README.zh-CN.md) · [Example JSONL](examples/timestamp.jsonl) · [Inspector screenshot](docs/inspector.png)

**[Install for Codex](https://huaflower2004.github.io/prefixray/?lang=en&install=codex)** · **[Install for Claude Code](https://huaflower2004.github.io/prefixray/?lang=en&install=claude)** · [Plugin ZIP](https://github.com/HuaFlower2004/prefixray/releases/download/v0.3.1/prefixray-plugin-0.3.1.zip) · [Privacy](PRIVACY.md) · [Walkthrough and reproducible cases](https://huaflower2004.github.io/prefixray/walkthrough/)

![A timestamp moves below stable instructions, then a changing tool order is normalized](docs/tour.gif)

### Use with a coding assistant

This repository is an independent marketplace for one plugin. Use a plugin-enabled client with Git and Node.js 20+ on PATH. Review the source, then run only the two commands for your client. The host may start the bundled read-only MCP process. No extra npm install is needed.

#### Codex CLI

```sh
codex plugin marketplace add https://github.com/HuaFlower2004/prefixray.git
codex plugin add prefixray@odk-prefixray
```

#### Claude Code

```sh
claude plugin marketplace add https://github.com/HuaFlower2004/prefixray.git
claude plugin install prefixray@odk-prefixray
```

Start a new chat and try the matching command.

```text
Codex   $prefixray:compare-prefix Compare these requests and identify the first break in the shared prefix.
Claude  /prefixray:compare-prefix Compare these requests and identify the first break in the shared prefix.
```

Compare two or more request bodies, or simulate prefix reuse across an ordered trace. Actual usage counters stay separate from projected bytes. Available tools include `compare_prefix` · `simulate_cache`.

[Setup, offline install and removal](PLUGIN.md) · [Release notes](CHANGELOG.md)

Press `Ctrl+K` or `⌘K` for quick actions. Copy the first changing path and compare original and proposed prefix lengths visually. Light and dark themes are available. The host may send tool arguments and replies to its service. Remove sensitive data first.

## Replay a workload in Trace lab

Use **Trace lab** for up to 50,000 rows. Import the [example workload](examples/workload.jsonl), adjust TTL, capacity, block size and minimum prefix, then compare five scenarios. Select a row to inspect the closest earlier request in the regular inspector. The demo contains synthetic usage counters.

```sh
node cli.js --trace examples/workload.jsonl --grid
node cli.js --trace examples/workload.jsonl --ttl 300 --capacity 256 --block 64 --minimum 64 --json
```

One optional envelope per line lets you compare provider counters separately from the simulation.

```json
{"at_ms":0,"tenant":"demo","provider":"example","request":{"model":"model-a","input":"Hello"},"usage":{"input_tokens":120,"input_tokens_details":{"cached_tokens":0}}}
```

- Use increasing or equal timestamps in milliseconds. Omit all timestamps to assume one second per row or set `--spacing`. `--ttl` is in seconds.
- The compressed prefix index separates tenant, provider, model and routing key. Each eligible request refreshes its exact projected entry. Capacity counts distinct entries across groups. Entries expire at the TTL boundary. The least recently used entry is removed at capacity. Implicit server-side conversations are excluded from byte simulation.
- Take the longest shared prefix with a live prior entry, breaking ties in favor of the latest. Round bytes down to a full block and apply the minimum. This local model cannot reproduce a provider's tokenizer or routing.
- The measured ratio uses only complete token counters from [OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching) or [Claude](https://platform.claude.com/docs/en/build-with-claude/prompt-caching). For Claude, total input includes reads, cache creation and uncached input. Missing counters are distinct from zero. `--min-observed 50` requires coverage for every row. `--min-reuse 30` gates simulated bytes. Failed gates return 2.

Trace reports use relative timestamps, row numbers, anonymous group numbers, byte counts, masked paths and usage totals. Treat even timing and token metadata as potentially sensitive.

**For integrators** — [Typed API example](scripts/api-example.mts) · [Release notes](CHANGELOG.md). Core tests use `npm test`. In a source checkout, run `npm ci --ignore-scripts` to install pinned development tools. Run `npm run test:types` and `npm run test:browser` to check the public types and offline UI. Browser tests require Chrome.

A timestamp near the beginning of the [sample system message](examples/timestamp.jsonl) leaves **96 of 807 bytes** in common. Moving that line within the same message increases the shared prefix to **737 bytes**. These are reproducible measurements of a local JSON representation. Actual cache hits, tokens and costs require provider telemetry.

## Try the example

**Browser** — Use **Download raw file** on [index.html](docs/index.html), then open it locally. Click **Preview change**, inspect the proposed JSON, or select the tool-order example. Paste a JSON array or JSONL under **Add requests**. Multiple JSON files work too.

**CLI** — From this checkout with Node.js 20+, run the following. No model, API key, package install or network is needed.

```sh
node cli.js --demo
node cli.js examples/tools.jsonl --json
node cli.js examples/continuation.jsonl --min-share 80
```

For a local executable, run `npm install -g .` in this checkout. Use it with stored request bodies from your application.

```sh
prefixray a.json b.json
prefixray --text before.txt after.txt
prefixray requests.jsonl --json --min-bytes 512
prefixray requests.jsonl --emit-candidate > proposed.json
```

| Input or option | Meaning |
| --- | --- |
| `FILE ...` or `-` | JSON object, array, or JSONL. Stdin may appear once. Combined size limit of 8 MB. |
| `--text` | Wrap each plain text file in a separate `input` field. |
| `--json` | Report metrics and masked paths. No prompt values. |
| `--min-share 0..100`, `--min-bytes N` | Check the original input against either or both thresholds. |
| `--emit-candidate` | Write full, potentially sensitive, proposed request bodies to stdout if a supported change improves the prefix. |

Exit codes are `0` for success, `1` for invalid input or no requested candidate, and `2` when a threshold fails. Use `--min-share` on a small, stable fixture set in CI. A growing conversation naturally changes the denominator.

## What it measures

1. Project each request onto these top-level keys in a fixed order, dropping absent keys and ignoring other top-level properties.

   ```text
   model → tools → tool_choice → response_format → text → reasoning → thinking
   → instructions → system → messages → input → prompt
   ```

2. Serialize with JavaScript's compact `JSON.stringify`. Keep array order and nested key order as JS represents them. Compare all requests from the start, through the last complete Unicode code point shared by every request.
3. Count UTF-8 bytes including JSON syntax. Divide by the longest projection's byte length for the displayed percentage. The path is a JSON pointer. Unknown key names are masked as `*` in exported reports.

The browser can try a stable partition of equal-length sets of text lines within one field, a common order for identical tool sets, or a common key order for equivalent objects. It keeps roles and turns in place. **Reordering may change model behavior.** Review proposed changes and run your own evaluations.

The tool accepts common Chat Completions, Responses and Messages request shapes. It uses its own projection. It cannot observe server-side conversation history, templates, cache breakpoints, retention, minimum token lengths or routing. A model mismatch or a changed routing key deserves separate attention. See the [OpenAI caching guide](https://developers.openai.com/api/docs/guides/prompt-caching) and [Claude caching guide](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) for provider behavior.

## Privacy and library use

The web inspector processes data in memory. The **JSON** download is a metrics report. **Inspect edit** and **Save full JSON** expose full bodies, including keys omitted from comparison. Supply request bodies only. Remove credentials and sensitive values before sharing files or screenshots.

```js
import { analyze, parseRequests, report } from './src/core.js';
import { readFileSync } from 'node:fs';

const input = parseRequests(readFileSync('examples/tools.jsonl', 'utf8'));
const result = analyze(input);     // can include full proposed requests
console.log(report(result));       // metrics and masked paths only
```

## Development

Run `npm test` for unit, Unicode, privacy and CLI checks. Edit `src/`, then `npm run build` to regenerate the standalone inspector and fixtures. [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
