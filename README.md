# PromptBraid

**Did your new prompt fix the hard cases or just change the wording?** Rewrite a template offline, compare responses case by case, then optionally let a model propose revisions under a fixed request budget.

**[Live demo](https://huaflower2004.github.io/promptbraid/)** · [Download](https://github.com/HuaFlower2004/promptbraid/releases/latest) · [简体中文](README.zh-CN.md) · [Browser workspace](docs/index.html) · [Example suite](examples/triage.json) · [Synthetic report](examples/sample-report.json)

**[Install for Codex](https://huaflower2004.github.io/promptbraid/?lang=en&install=codex)** · **[Install for Claude Code](https://huaflower2004.github.io/promptbraid/?lang=en&install=claude)** · [Plugin ZIP](https://github.com/HuaFlower2004/promptbraid/releases/download/v0.3.1/promptbraid-plugin-0.3.1.zip) · [Privacy](PRIVACY.md) · [Walkthrough and reproducible cases](https://huaflower2004.github.io/promptbraid/walkthrough/)

![A ticket classification prompt before and after a rule-based rewrite](docs/tour.gif)

### Use with a coding assistant

This repository is an independent marketplace for one plugin. Use a plugin-enabled client with Git and Node.js 20+ on PATH. Review the source, then run only the two commands for your client. The host may start the bundled read-only MCP process. No extra npm install is needed.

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

Start a new chat and try the matching command.

```text
Codex   $promptbraid:test-prompt Refine my prompt without losing variables and show what to test.
Claude  /promptbraid:test-prompt Refine my prompt without losing variables and show what to test.
```

Rewrite a prompt, plan a bounded experiment or compare two sets of supplied answers. The plugin itself never makes paid model calls. Available tools include `rewrite_prompt` · `plan_experiment` · `compare_answers`.

[Setup, offline install and removal](PLUGIN.md) · [Release notes](CHANGELOG.md)

Press `Ctrl+K` or `⌘K` for quick actions. Toggle Diff for an ordered line comparison. Variables remain highlighted in the draft. Copy always exports the clean candidate. Light and dark themes are available. The host may send tool arguments and replies to its service. Remove sensitive data first.

## Interrupted runs and release checks

**Test cases** lets you edit inputs without writing an entire suite by hand. Adjust the number of revisions and repetitions to see the call ceiling. Duplicate rendered inputs across train and holdout block live evaluation. Review semantic duplicates yourself.

```sh
node cli.js optimize examples/triage.json --live --endpoint http://127.0.0.1:11434/v1/chat/completions --model MODEL --rounds 2 --concurrency 3 --checkpoint triage.pbrun --retries 1 --budget 25 --gate --min-holdout 90 -o report.json
```

- **Resume** by repeating the exact command with `--resume`. Keep the model, endpoint, suite, rounds and repetitions identical. Finished calls are indexed by experiment and prompt. A dispatched request is charged against the local budget even if its reply is lost. A new attempt can incur another real charge. Raise the budget explicitly if necessary.
- **Protect checkpoints.** The opt-in directory stores plaintext replies and revision drafts. Keep it out of Git and shared folders. The CLI does not store the bearer key. The default path has no checkpoint. Use no more than one writer per experiment.
- **Bound requests.** Use 1–8 concurrent workers, a 1–600 second timeout and up to three retries for HTTP 429, 502, 503 and 504. Retries count toward the same budget. Long provider delays stop the run. Timeouts do not automatically retry.
- **Review the result.** The report includes p50/p95 time for measured completions and token counters only when available. A failed minimum holdout percentage or new holdout regression returns 2 with `--gate`. The [exact paired McNemar comparison](https://www.statsmodels.org/stable/generated/statsmodels.stats.contingency_tables.mcnemar.html) uses discordant case outcomes. Interpret it cautiously with small or correlated samples, repeated tuning, or reused holdouts.

### Nested JSON checks

```json
{"paths":[{"path":"/rows/0/score","type":"number","min":0,"max":1},{"path":"/internal","exists":false}]}
```

Use an empty pointer for the root. Escape `/` as `~1` and `~` as `~0`. Rules accept `equals`, `oneOf`, `exists`, `type`, numeric bounds and array or Unicode string length. All checks must pass.

**For integrators** — [Typed API example](scripts/api-example.mts) · [Release notes](CHANGELOG.md). Core tests use `npm test`. In a source checkout, run `npm ci --ignore-scripts` to install pinned development tools. Run `npm run test:types` and `npm run test:browser` to check the public types and offline UI. Browser tests require Chrome.

[Still image](docs/studio.png)

## Try it without a model

Open `docs/index.html` in a browser. Edit the original or start a new prompt. Choose a task type, specify the output contract, and decide how missing inputs should be handled. The candidate preserves the variable set, leaves fenced examples in place, and can move standalone variable lines below static instructions. Review it before use. The rewrite may grow in size.

Choose **Edit or paste** to compare a manually written version. **Copy rewrite brief** prepares instructions for your existing assistant without sending anything. Paste the result back and keep all variables. This draft is exported as `candidate` and takes the structured version's slot in the CLI. Return to automatic mode from the same dialog.

Use **Test cases** to define train and holdout cases. **Compare** takes pasted answers or an answers file. The sample answers are synthetic. Prompt or suite edits clear them. Drag `examples/sample-report.json` onto the workspace to try the CLI report viewer.

With Node.js 20+ from a checkout, run the following commands.

```sh
node cli.js --demo
node cli.js rewrite prompt.txt --type coding --format "Unified diff" --inspect
node cli.js compare examples/triage.json examples/answers.json --gate
node cli.js optimize examples/triage.json --rounds 2
```

The last command is a dry run. It prints a candidate and the maximum number of model requests. No model traffic is sent without `optimize --live`.

## Run an experiment

Supply the complete URL of a [Chat Completions compatible endpoint](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) and its model name. Only loopback HTTP or HTTPS is accepted. Replace MODEL with a locally served model for the following example.

```sh
node cli.js optimize examples/triage.json --live --endpoint http://127.0.0.1:11434/v1/chat/completions --model MODEL --rounds 2 --repeats 1 --budget 40 --gate -o report.json
```

Open the report in the browser workspace. If authentication is necessary, set `PROMPTBRAID_API_KEY` only for a trusted endpoint. Live mode sends rendered prompts and training failure feedback to that endpoint and may incur charges. Never put keys in a prompt. Reports include the selected prompt, case names and check failures. Review before sharing.

### Selection rules

1. Validate the suite and enforce a call budget before making requests. The upper bound is `rounds + repeats × ((2 + rounds) × train + 2 × holdout)`. This limits calls, not tokens or money.
2. Evaluate the original and the structured rewrite. Each case must pass every repetition. Optionally ask for 1–5 revisions using up to five training failures. Discard malformed, duplicate or variable-changing drafts.
3. Disqualify any draft that breaks a previously passing training case. Prefer more passes, then fewer UTF-8 bytes.
4. Freeze the choice before evaluating held-out inputs. A holdout regression blocks `--gate`. Review the selected draft manually. The report does not change production prompts.

### Suite format

Use [triage.json](examples/triage.json) as a template. A case has `name`, `split`, `vars` and `check`. Placeholders like `{{ticket}}`, `{{文本}}` and `{{a.b}}` refer to literal keys. Each check must pass.

| Check | Input | What is compared |
| --- | --- | --- |
| `equals` | String | Trimmed equality |
| `includes`, `excludes` | String array | Case-sensitive substrings |
| `maxChars` | Positive integer | Unicode code points |
| `jsonKeys`, `exactKeys` | String array | Required or exact top-level JSON object keys |
| `jsonValues` | Object | Top-level values with recursive equality |

In an [answers file](examples/answers.json), `before` and `after` follow case order. A JSON null indicates a missing response. `compare --gate` exits 2 for missing outputs or regressions. `optimize --gate` exits 2 for a holdout regression or missing holdout set. Input errors exit 1. These checks cannot establish factual correctness or semantic equivalence by themselves.

Run `npm test` for offline tests including a local mock server. `npm run build` refreshes the standalone workspace and fixtures. [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
