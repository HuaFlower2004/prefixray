# PrefixRay privacy information

HuaFlower2004 maintains this MIT-licensed developer tool. This notice covers the local plugin, its optional standalone CLI and the browser demo. Last updated 26 December 2026.

## What runs on your device

Enabling the plugin lets the host start a local Node.js server over standard input and output. It has no HTTP listener, analytics, automatic startup hook or remote model client. The MCP server does not open personal data files at startup.

Model request bodies and traces may carry names, prompts and tenant identifiers. Tools project those inputs locally to measure prefix drift and simulate cache reuse. Reports include masked field paths, sizes, time and token counters. Full request bodies can remain in a candidate export.

## Who can receive the data

The MCP server does not send inputs or results to the maintainer. Your assistant can send tool arguments, results and chat history to its service according to your client and workspace settings. Use the standalone CLI with local files for sensitive material and omit credentials from inputs.

The simulation runs on supplied records. It does not request billing or cache information from a model provider.

The hosted pages and downloads use GitHub. GitHub may process network identifiers and request logs under its [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The static demo processes example data in the browser. Opening a support issue shares what you post publicly.

## Retention and control

The MCP tools keep no persistent query log. Request data is processed in memory and is released when the process ends. Host conversation history, local client logs and third-party services follow their own retention settings. The browser may store your theme until you clear site data.

Delete any local trace, proposed request and report files you export to clear those copies.

Disable or uninstall the plugin through the host to remove its tools. Uninstalling does not delete files you saved separately. For privacy questions, use [project support](https://github.com/HuaFlower2004/prefixray/issues) without sharing private details. Use short fictional JSON requests without authorization headers, customer data, real tenant IDs or API keys.
