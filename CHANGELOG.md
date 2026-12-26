# PromptBraid release notes

## 0.3.1

Run `node scripts/walkthrough.mjs` in a checkout to replay five local MCP calls and three unsupported-operation checks on synthetic data. [Watch and inspect the examples](https://huaflower2004.github.io/promptbraid/walkthrough/). This release adds clearer installation fallback guidance, support and software terms links, and local data retention details. The server exposes the same tools as 0.3.0.

新增可离线复现的 MCP 示例、操作边界检查和带字幕的视频，补齐支持入口、使用许可、数据保留说明与独立技能安装指引。

## 0.3.0

Install the plugin from this repository in Codex or Claude Code. The package includes a dedicated skill, 3 read-only local MCP tools and a CLI fallback. [Installation guide](PLUGIN.md)

Toggle Diff for an ordered line comparison. Variables remain highlighted in the draft. Copy always exports the clean candidate. Switch color schemes, search commands with Ctrl+K or ⌘K, and copy the installation steps from the interface.

### 中文更新

新增双客户端独立插件市场、只读 MCP 工具、安装面板、深浅主题和快捷操作。新增逐行差异视图和模板变量高亮，复制时仍然只复制候选文本。

## 0.2.0

Edit test cases, estimate call budgets, and resume interrupted evaluations. Review paired holdout results, request latency and reported token usage.

Live evaluation blocks exact train/holdout duplicates. Supports nested JSON pointer assertions, bounded retries and concurrent workers. Completed responses can be reused from an opt-in checkpoint. A model or suite change invalidates resume. Gates can enforce a minimum holdout pass rate.

### Preview a run without calling a model

```sh
node cli.js optimize examples/triage.json --rounds 2
```

Live evaluation sends data only to the endpoint you configure and may incur costs. Checkpoints contain raw replies. Keep them separate from version control and never attach them to public issues.

The Node.js 20+ CLI and browser app have no runtime packages. Type declarations and an [executable TypeScript example](scripts/api-example.mts) cover the public surface. CI runs unit and integration tests on Windows and Linux and checks the generated page in headless Chrome.

### 中文更新

支持可视化建用例、嵌套 JSON 校验、重复样本检查、并发评测、断点续跑和保留集配对对比。默认不调用模型。

[中文文档](README.zh-CN.md) · [English](README.md)
