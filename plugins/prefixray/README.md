# PrefixRay for Codex and Claude Code

See where LLM requests diverge and try prefix changes locally, in a browser or CI.

The plugin provides a skill, local MCP tools and a bundled CLI. Node.js 20 or newer must be available on PATH. There is no package installation step, no background hook and no account sign-in at startup.

Try asking “Compare these requests and identify the first break in the shared prefix.” in an enabled session. For Claude Code, use `/prefixray:compare-prefix`. In Codex, select the plugin skill from the skills menu.

Run `node cli.js --demo` inside this folder to see a synthetic result.

[Source and full documentation](https://github.com/HuaFlower2004/prefixray) · [Offline studio](docs/index.html) · [Privacy](PRIVACY.md)

```text
/plugin install prefixray --marketplace HuaFlower2004/prefixray
```
