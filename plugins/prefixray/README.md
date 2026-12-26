# PrefixRay for Codex and Claude Code

Compare request bodies to find where a shared prefix ends. Simulate reuse across tenants, routes and time limits. Inspect projected UTF-8 byte counts alongside separately reported token usage when supplied. These local estimates can guide experiments. They cannot establish a provider cache hit, a bill or future savings.

Supply two request bodies for a field comparison. Use a time-ordered trace for a simulation. Measured tokens and projected byte reuse are different quantities.

The plugin provides a skill, local MCP tools and a bundled CLI. Node.js 20 or newer must be available on PATH. There is no package installation step, no background hook and no account sign-in at startup.

Try asking “Compare these requests and identify the first break in the shared prefix.” in an enabled session. For Claude Code, use `/prefixray:compare-prefix`. In Codex, select the plugin skill from the skills menu.

Inspect a [recorded walkthrough](https://huaflower2004.github.io/prefixray/walkthrough/) or open the static demo to try a synthetic example.

The tools work locally. Your host may send arguments and results to its service. Remove sensitive data before sharing inputs. [Support](https://huaflower2004.github.io/prefixray/support/) · [Software terms](https://huaflower2004.github.io/prefixray/terms/)

[Source and full documentation](https://github.com/HuaFlower2004/prefixray) · [Offline studio](docs/index.html) · [Privacy](PRIVACY.md)

```text
/plugin install prefixray --marketplace HuaFlower2004/prefixray
```
