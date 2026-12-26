---
name: compare-prefix
description: Find the first changing path between LLM request bodies, or simulate prompt prefix reuse across a timed workload with separate provider usage. 提示词前缀与缓存复用分析。
---

# PrefixRay

Use `compare_prefix` for two or more request bodies. Report the first divergent path and shared UTF-8 bytes in the local projection. If a candidate increases the shared prefix, explain the changed ordering and ask the user to check meaning before adopting it.

Use `simulate_cache` for a chronological workload. Describe the routing groups, capacity and expiry model. Keep simulated byte reuse separate from provider-reported read tokens. State the measurement coverage. Do not infer cost savings or provider hit rates from matching bytes.

For private files, prefer `node "<root>/cli.js" requests.jsonl --json` or `node "<root>/cli.js" --trace requests.jsonl --grid --json`. Leave raw prompts and API headers out of reports unless the user explicitly requests them.

The plugin root `<root>` is two directories above this SKILL.md. Resolve it from the installed skill path. The bundled CLI needs Node.js 20+. Use ordinary user-approved local commands when MCP is unavailable.
