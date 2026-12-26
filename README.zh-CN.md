# PromptBraid · 提示词优化与回归测试

把提示词改写、训练集选优和独立验收放在一起。先用可检查的规则整理提示词，再通过真实模型输出判断哪些用例变好、哪些退步。

**[中文演示](https://huaflower2004.github.io/promptbraid/?lang=zh)** · [下载](https://github.com/HuaFlower2004/promptbraid/releases/latest) · [English](README.md) · [中文工作台](docs/index.html?lang=zh) · [示例用例集](examples/triage.json) · [模拟评测报告](examples/sample-report.json)

**[安装 Codex](https://huaflower2004.github.io/promptbraid/?lang=zh&install=codex)** · **[安装 Claude Code](https://huaflower2004.github.io/promptbraid/?lang=zh&install=claude)** · [Plugin ZIP](https://github.com/HuaFlower2004/promptbraid/releases/download/v0.3.1/promptbraid-plugin-0.3.1.zip) · [隐私](PRIVACY.md) · [视频与可复现实例](https://huaflower2004.github.io/promptbraid/walkthrough/)

![提示词工作台](docs/tour.gif)

### 添加到编程助手

每个仓库单独提供一个自建市场。需要支持插件命令的客户端、Git 和 Node.js 20+。安装前请核对来源。**仅运行所用客户端对应的两条命令。** 安装会让客户端按需启动本机只读 MCP 服务，无需额外运行 npm install。

#### Codex CLI

```sh
codex plugin marketplace add https://github.com/HuaFlower2004/promptbraid.git
codex plugin add promptbraid@odk-promptbraid
```

#### Claude Code

```sh
claude plugin marketplace add https://github.com/HuaFlower2004/promptbraid.git
claude plugin install promptbraid@odk-promptbraid
```

打开新会话试试以下请求。

```text
Codex   $promptbraid:test-prompt 保留全部模板变量，优化提示词并设计验收用例。
Claude  /promptbraid:test-prompt 保留全部模板变量，优化提示词并设计验收用例。
```

优化模板、预估调用量、比较已提供的两版输出。插件工具不会发起付费模型调用。 可用工具为 `rewrite_prompt` · `plan_experiment` · `compare_answers`。

[安装、离线使用与卸载说明](PLUGIN.md) · [界面与插件更新](CHANGELOG.md)

按 `Ctrl+K` 或 `⌘K` 搜索操作。新增逐行差异视图和模板变量高亮，复制时仍然只复制候选文本。 可切换深浅主题。已安装的助手可能将工具参数与结果传给自身服务，请先移除敏感数据。

## 断点续跑与验收

在“测试用例”中逐条编辑变量和规则，改变迭代次数、重复次数即可估计调用量。若训练集和保留集存在完全相同的渲染输入，程序会在请求前停止。含义重复但措辞不同的样本仍需人工排查。

```sh
node cli.js optimize examples/triage.json --live --endpoint http://127.0.0.1:11434/v1/chat/completions --model MODEL --rounds 2 --concurrency 3 --checkpoint triage.pbrun --retries 1 --budget 25 --gate --min-holdout 90 -o report.json
```

- **恢复中断**。重复同一条命令并加 `--resume`。模型、端点、用例集和迭代参数必须一致。已经完成的调用直接复用。即使没有收到响应，已经发出的请求也会计入本地预算。重发可能产生额外费用。
- **保管快照**。只有显式设置 `--checkpoint` 才会存储回复。该目录含明文答案和改写草稿，请勿提交或共享。程序不会保存认证密钥，同一实验只允许一个写入进程。
- **控制请求**。并发 1–8，超时 1–600 秒。HTTP 429、502、503、504 可设最多三次重试，重试消耗同一预算。等待要求过长或请求超时会停止。
- **验收结果**。可查看已测得的延迟分位数和端点实际返回的 Token 计数。开启 `--gate` 后，如果保留集出现退步，或者通过率低于 `--min-holdout`，命令返回 2。[精确配对 McNemar 检验](https://www.statsmodels.org/stable/generated/statsmodels.stats.contingency_tables.mcnemar.html)只使用两版通过状态不同的用例。样本太少、存在关联或重复使用同一保留集时，不能据此保证上线效果。

### 检查嵌套 JSON

```json
{"paths":[{"path":"/rows/0/score","type":"number","min":0,"max":1},{"path":"/internal","exists":false}]}
```

用空路径表示根节点。路径里的斜线写作 `~1`，波浪号写作 `~0`。支持值相等、枚举、字段存在性、类型、数值范围、数组长度和字符串码点数。

**开发者入口**　[TypeScript 用例](scripts/api-example.mts) · [版本说明](CHANGELOG.md)。在源码目录运行 `npm test` 验证核心功能。运行 `npm ci --ignore-scripts` 安装锁定的开发工具，再用 `npm run test:types` 和 `npm run test:browser` 检查类型与离线交互。后者需要 Chrome。

[界面截图](docs/studio.png)

## 不用模型也能先试

双击 `docs/index.html`。点击“新建”，写入自己的中英文提示词。工具支持编程、审查、提取、摘要、翻译等任务，可设置输出格式、缺失信息处理、相邻重复行去重与动态输入后移。草稿保留变量集合，可能增加字数，采用前请检查语义。

点“编辑或粘贴”即可手动改写。还可以点“复制改写要求”，自行交给现有的 ChatGPT 或 Claude，再把结果粘贴回来。网页不会主动发送数据。手动草稿需保留原始变量，导出时将写入 `candidate`，命令行会使用这份草稿参与选优。点“恢复自动改写”可再次调整规则。

在“测试用例”中编写输入、检查规则和分组。“对比结果”支持粘贴两版回答或导入答案文件。内置答案是虚构的，编辑原提示词或修改测试后会清空。将 `examples/sample-report.json` 拖进窗口，查看一次模拟选优报告。

在仓库根目录使用 Node.js 20 或更高版本，无需安装额外依赖。

```sh
node cli.js --demo
node cli.js rewrite prompt.txt --type coding --format "只返回统一补丁" --inspect
node cli.js compare examples/triage.json examples/answers.json --gate
node cli.js optimize examples/triage.json --rounds 2
```

最后一条命令仅预演，输出候选草稿和请求次数上限。网页不请求模型。命令行只有明确使用 `optimize --live` 才会联网调用端点。

## 让模型生成新版本并实测

示例使用本机 [Chat Completions 兼容接口](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)，请把 MODEL 替换为已部署的模型名。程序只接受回环地址的 HTTP 或 HTTPS 端点。

```sh
node cli.js optimize examples/triage.json --live --endpoint http://127.0.0.1:11434/v1/chat/completions --model MODEL --rounds 2 --repeats 1 --budget 40 --gate -o report.json
```

如果可信端点要求认证，使用环境变量 `PROMPTBRAID_API_KEY`。实测会把渲染后的提示词、样例输入及训练失败反馈发给选定端点，可能产生费用。请求次数预算无法限定 Token 数和账单。输出报告包含候选提示词、用例名和失败规则，公开前请检查。

1. 先验证用例集，并根据 `轮数 + 重复次数 × ((2 + 轮数) × 训练数 + 2 × 验收数)` 计算请求上限。超出预算则不发请求。
2. 对比原始与规则改写版本。每个用例必须在全部重复运行中都通过。可追加 1–5 轮模型改写，每轮最多使用五个训练失败案例。变量集合变化、重复或格式无效的候选会被跳过。
3. 原先通过的训练用例如果退步，该版本会被淘汰。优先看通过数，同分时选择 UTF-8 字节更少的模板。
4. 固定入选版本后才运行 holdout。若验收用例退步，报告会警告，`--gate` 返回 2。结果仅供复核，不会替换生产环境中的提示词。

## 测试格式

参考 [triage.json](examples/triage.json)。每条用例填写 `name`、`split`、`vars`、`check`。`train` 用于选优，`holdout` 用于验收。`{{ticket}}`、`{{文本}}` 和 `{{a.b}}` 都按字面字段名匹配。

| 规则 | 含义 |
| --- | --- |
| `equals` | 去除两端空白后完全相同 |
| `includes`、`excludes` | 必须包含、不得包含的字符串数组，区分大小写 |
| `maxChars` | Unicode 码点数上限 |
| `jsonKeys`、`exactKeys` | JSON 对象必需键和精确键集合 |
| `jsonValues` | 对指定字段做递归值比较 |

[答案文件](examples/answers.json)中 `before` 和 `after` 按用例顺序排列，JSON null 表示待测。`compare --gate` 在答案缺失或出现退步时返回 2。`optimize --gate` 在没有保留集或保留集退步时返回 2。输入错误返回 1。规则只能验证可表达的条件，事实性、完整性与语义保真仍需人工检查。

执行 `npm test` 可运行含本地模拟接口的测试，`npm run build` 更新网页和示例。[贡献说明](CONTRIBUTING.md) · [MIT 许可证](LICENSE)
