# PrefixRay release notes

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
