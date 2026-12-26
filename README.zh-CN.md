# PrefixRay

**提示词前缀到底从哪儿开始变了？** 一次比较 2–200 个 LLM 请求体，定位第一个变化的字段，在本机模拟调整顺序后的效果。

**[中文演示](https://huaflower2004.github.io/prefixray/?lang=zh)** · [下载](https://github.com/HuaFlower2004/prefixray/releases/latest) · [English](README.md) · [示例 JSONL](examples/timestamp.jsonl) · [网页截图](docs/inspector.png)

**[安装 Codex](https://huaflower2004.github.io/prefixray/?lang=zh&install=codex)** · **[安装 Claude Code](https://huaflower2004.github.io/prefixray/?lang=zh&install=claude)** · [Plugin ZIP](https://github.com/HuaFlower2004/prefixray/releases/download/v0.3.1/prefixray-plugin-0.3.1.zip) · [隐私](PRIVACY.md) · [视频与可复现实例](https://huaflower2004.github.io/prefixray/walkthrough/)

![演示移动时间戳并固定工具顺序](docs/tour.gif)

### 添加到编程助手

每个仓库单独提供一个自建市场。需要支持插件命令的客户端、Git 和 Node.js 20+。安装前请核对来源。**仅运行所用客户端对应的两条命令。** 安装会让客户端按需启动本机只读 MCP 服务，无需额外运行 npm install。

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

打开新会话试试以下请求。

```text
Codex   $prefixray:compare-prefix 找出这批请求里最早变化的字段，解释缓存复用情况。
Claude  /prefixray:compare-prefix 找出这批请求里最早变化的字段，解释缓存复用情况。
```

比较请求体或回放有序请求序列，实际用量数据与投影字节分别显示。 可用工具为 `compare_prefix` · `simulate_cache`。

[安装、离线使用与卸载说明](PLUGIN.md) · [界面与插件更新](CHANGELOG.md)

按 `Ctrl+K` 或 `⌘K` 搜索操作。新增首个变化路径复制与调整前后的可复用长度对比。 可切换深浅主题。已安装的助手可能将工具参数与结果传给自身服务，请先移除敏感数据。

## 在时序模拟中回放真实请求序列

点击“时序模拟”，导入[工作负载样例](examples/workload.jsonl)，调整有效期、容量、分块和最短前缀，比较五种设置。点击某行可以跳转到原有的两条请求对比界面。内置计量是虚构数据。支持最多 50,000 行。

```sh
node cli.js --trace examples/workload.jsonl --grid
node cli.js --trace examples/workload.jsonl --ttl 300 --capacity 256 --block 64 --minimum 64 --json
```

每行可使用下列结构，单独附上调用端获得的用量计数。

```json
{"at_ms":0,"tenant":"demo","provider":"example","request":{"model":"model-a","input":"Hello"},"usage":{"input_tokens":120,"input_tokens_details":{"cached_tokens":0}}}
```

- 时间戳使用毫秒，需按非递减顺序排列。若全部省略，则默认相邻记录相隔一秒，也可用 `--spacing` 调整。`--ttl` 单位为秒。
- 前缀索引按租户、服务商、模型和路由键分组。每次请求刷新完全相同的投影条目。所有分组共享总容量，条目到期即淘汰，容量满时优先淘汰最久未使用的条目。依赖服务端隐藏历史的请求不参与字节模拟。
- 从未过期的条目中选择公共前缀最长的一条，同长度优先最近请求。按完整分块向下取整，再应用最小前缀要求。模拟不包含提供方的实际分词与路由。
- 实测读取比例只用完整的 [OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching) 或 [Claude](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) 计数。Claude 输入总数包括缓存读取、缓存写入和未缓存输入。缺少数据不会当成零。`--min-observed 50` 要求每一条都有计量，且读取比例达到 50%。`--min-reuse 30` 单独检查模拟字节比例。未达标返回 2。

时序报告使用相对时间、行号、匿名分组、字节数、隐藏自定义键名的路径与用量统计。分享前仍要检查是否能从调用时间和规模推断业务信息。

**开发者入口**　[TypeScript 用例](scripts/api-example.mts) · [版本说明](CHANGELOG.md)。在源码目录运行 `npm test` 验证核心功能。运行 `npm ci --ignore-scripts` 安装锁定的开发工具，再用 `npm run test:types` 和 `npm run test:browser` 检查类型与离线交互。后者需要 Chrome。

[内置样例](examples/timestamp.jsonl)的系统消息开头带了时间戳。三次请求最长投影为 807 字节，共享前缀只有 **96 字节**。把时间戳移到同一段末尾，共享部分增长到 **737 字节**。这些数字衡量本地 JSON 投影。真实缓存命中、Token 用量和费用请查看服务商记录。

## 快速试用

**网页**　用 GitHub 文件页的 Download raw file 下载 [index.html](docs/index.html)，双击打开并切换中文。点击“预览调整”查看变化，也可以切换到工具顺序样例。“输入请求”支持 JSON 数组、JSONL 或多个本地 JSON 文件。

**命令行**　在本项目根目录用 Node.js 20 或更高版本运行，无需安装依赖或调用模型。

```sh
node cli.js --demo
node cli.js examples/tools.jsonl --json
node cli.js examples/continuation.jsonl --min-share 80
```

运行 `npm install -g .` 安装本地命令后，可在自己的项目使用。

```sh
prefixray a.json b.json
prefixray --text before.txt after.txt
prefixray requests.jsonl --json --min-bytes 512
prefixray requests.jsonl --emit-candidate > proposed.json
```

| 输入或参数 | 功能 |
| --- | --- |
| `FILE ...` 或 `-` | 接受单个请求体、请求数组、JSONL。标准输入最多使用一次。总大小限 8 MB。 |
| `--text` | 每个纯文本文件作为单独请求的 `input` 字段。 |
| `--json` | 仅输出指标及已隐藏自定义键名的路径，省略提示词内容。 |
| `--min-share 0..100`、`--min-bytes N` | 对原始输入设置百分比、共享字节数或双重阈值。 |
| `--emit-candidate` | 如果能增加共享前缀，输出完整候选请求体，可能包含隐私内容。 |

通过检查返回 `0`，输入不合法或要求输出的候选不存在时返回 `1`，未达阈值返回 `2`。在 CI 中建议用固定的脱敏样本。多轮对话自然增长也会改变百分比的分母。

## 计算方法

1. 按以下顺序保留存在的顶层字段，忽略其余顶层属性。

   ```text
   model → tools → tool_choice → response_format → text → reasoning → thinking
   → instructions → system → messages → input → prompt
   ```

2. 用 `JSON.stringify` 生成紧凑 JSON，数组及嵌套对象沿用 JavaScript 的顺序。从开头比较所有请求，止于最后一个完整相同的 Unicode 码点。
3. 计算 UTF-8 字节数，包含 JSON 语法字符。除以最长投影的字节数得到百分比。首次差异用 JSON 指针标明。报告中自定义键名替换为 `*`。

自动尝试的操作包括把同一文本字段中变化的行移到末尾、为相同工具集合固定顺序、对等价对象统一键顺序。仅在行数相同的文本间尝试移动。工具保持角色和对话轮次的顺序。**调整顺序可能改变模型输出**，采用前请检查语义并做评测。

工具支持常见 Chat Completions、Responses、Messages 请求结构。服务端历史、模板、缓存断点、有效期、最短 Token 数和路由都可能影响实际结果。模型不同或路由键变化时请单独核查。详见 [OpenAI 文档](https://developers.openai.com/api/docs/guides/prompt-caching) 和 [Claude 文档](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)。

## 隐私与开发

网页在本机内存中处理请求。JSON 按钮导出指标报告。“查看改动”和“保存完整 JSON”会暴露完整输入，包括未参与比较的字段。只提供请求体，分享文件或截图前请移除敏感信息。

库接口 `analyze` 可能返回完整候选请求，记录日志时使用 `report(analyze(requests))`。运行 `npm test` 执行测试，修改 `src/` 后运行 `npm run build` 生成独立网页和样例。[贡献说明](CONTRIBUTING.md) · [MIT 许可证](LICENSE)
