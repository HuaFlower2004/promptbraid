# PromptBraid for Codex and Claude Code

Draft a prompt with the original template variables intact. Plan a train and holdout split and compare paired answers against explicit rules. The three MCP tools use local checks, so they can flag missed cases without a model request. Their scores describe the supplied examples only. The separate CLI can run a live experiment with an explicit endpoint and budget.

Provide a short template or a suite with named cases. Compare saved answers in case order. A missing answer is untested. No network request is needed for the example suite.

The plugin provides a skill, local MCP tools and a bundled CLI. Node.js 20 or newer must be available on PATH. There is no package installation step, no background hook and no account sign-in at startup.

Try asking “Refine my prompt without losing variables and show what to test.” in an enabled session. For Claude Code, use `/promptbraid:test-prompt`. In Codex, select the plugin skill from the skills menu.

Inspect a [recorded walkthrough](https://huaflower2004.github.io/promptbraid/walkthrough/) or open the static demo to try a synthetic example.

The tools work locally. Your host may send arguments and results to its service. Remove sensitive data before sharing inputs. [Support](https://huaflower2004.github.io/promptbraid/support/) · [Software terms](https://huaflower2004.github.io/promptbraid/terms/)

[Source and full documentation](https://github.com/HuaFlower2004/promptbraid) · [Offline studio](docs/index.html) · [Privacy](PRIVACY.md)

```text
/plugin install promptbraid --marketplace HuaFlower2004/promptbraid
```
