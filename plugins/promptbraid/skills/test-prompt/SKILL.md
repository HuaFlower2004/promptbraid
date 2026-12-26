---
name: test-prompt
description: Improve a prompt template, check its variables, compare saved model answers against tests, or plan a holdout experiment. 提示词优化与回归评测。
---

# PromptBraid

Use `rewrite_prompt` on the supplied template and output contract. Preserve its meaning, language and exact set of double-brace variables. Show the draft and one concrete test of its weakest requirement. Explain when an added instruction is only a suggestion.

If test cases and before/after outputs are available, call `compare_answers` with answers in case order. Missing output is untested. Report wins, losses, held-out failures and one regression example. Use `plan_experiment` to estimate calls and detect repeated inputs before considering live evaluation.

Do not present the demo's synthetic answers as evidence. Use `node "<root>/cli.js" optimize suite.json --rounds 2` to preview a local experiment. Live runs require explicit consent for the selected endpoint and budget. Never embed an API key in a prompt, command argument, report or checkpoint shared with others.

The plugin root `<root>` is two directories above this SKILL.md. Resolve it from the installed skill path. The bundled CLI needs Node.js 20+. Use ordinary user-approved local commands when MCP is unavailable.
