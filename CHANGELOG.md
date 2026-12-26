# PromptBraid release notes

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
