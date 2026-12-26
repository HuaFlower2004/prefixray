# PrefixRay release notes

## 0.3.1

Run `node scripts/walkthrough.mjs` in a checkout to replay five local MCP calls and three unsupported-operation checks on synthetic data. [Watch and inspect the examples](https://huaflower2004.github.io/prefixray/walkthrough/). This release adds clearer installation fallback guidance, support and software terms links, and local data retention details. The server exposes the same tools as 0.3.0.

新增可离线复现的 MCP 示例、操作边界检查和带字幕的视频，补齐支持入口、使用许可、数据保留说明与独立技能安装指引。

## 0.3.0

Install the plugin from this repository in Codex or Claude Code. The package includes a dedicated skill, 2 read-only local MCP tools and a CLI fallback. [Installation guide](PLUGIN.md)

Copy the first changing path and compare original and proposed prefix lengths visually. Switch color schemes, search commands with Ctrl+K or ⌘K, and copy the installation steps from the interface.

### 中文更新

新增双客户端独立插件市场、只读 MCP 工具、安装面板、深浅主题和快捷操作。新增首个变化路径复制与调整前后的可复用长度对比。

## 0.2.0

Replay up to 50,000 request records across isolated routes. Compare five capacity and expiry scenarios and inspect the closest earlier request behind each result.

The timeline uses a compressed Unicode prefix index. A fixed-TTL, distinct-entry LRU model reports byte reuse separately from usage counters. Synthetic times are identified. Missing token measurements fail explicit observed-usage gates.

### Inspect a sample workload

```sh
node cli.js --trace examples/workload.jsonl --grid
```

Default reports hide raw values and custom names. Timing, sizes, counts and common key names remain visible. Candidate exports contain original inputs.

The Node.js 20+ CLI and browser app have no runtime packages. Type declarations and an [executable TypeScript example](scripts/api-example.mts) cover the public surface. CI runs unit and integration tests on Windows and Linux and checks the generated page in headless Chrome.

### 中文更新

新增时序模拟、五种参数对比、输入分组和计量覆盖检查。模拟复用字节与服务商报告的缓存 Token 分开展示。

[中文文档](README.zh-CN.md) · [English](README.md)
