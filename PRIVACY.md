# PromptBraid privacy information

HuaFlower2004 maintains this MIT-licensed developer tool. This notice covers the local plugin, its optional standalone CLI and the browser demo. Last updated 26 December 2026.

## What runs on your device

Enabling the plugin lets the host start a local Node.js server over standard input and output. It has no HTTP listener, analytics, automatic startup hook or remote model client. The MCP server does not open personal data files at startup.

Prompt templates, example inputs and saved answers may include text about people. Tools use them to rewrite instructions, detect split overlap and compare deterministic checks. A draft contains the source text. Reports may include case names.

## Who can receive the data

The MCP server does not send inputs or results to the maintainer. Your assistant can send tool arguments, results and chat history to its service according to your client and workspace settings. Use the standalone CLI with local files for sensitive material and omit credentials from inputs.

Only a separately invoked CLI run with --live can send prompts, examples and model requests to the endpoint you select. Evaluate its own privacy and retention terms first. Offline MCP checks make no model requests.

The hosted pages and downloads use GitHub. GitHub may process network identifiers and request logs under its [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The static demo processes example data in the browser. Opening a support issue shares what you post publicly.

## Retention and control

The MCP tools keep no persistent query log. Request data is processed in memory and is released when the process ends. Host conversation history, local client logs and third-party services follow their own retention settings. The browser may store your theme until you clear site data.

A live CLI experiment can save a plaintext checkpoint when requested. Remove checkpoints and downloaded reports from their chosen locations to clear these copies.

Disable or uninstall the plugin through the host to remove its tools. Uninstalling does not delete files you saved separately. For privacy questions, use [project support](https://github.com/HuaFlower2004/promptbraid/issues) without sharing private details. Use synthetic variables and invented answers. Keep endpoints, model credentials, raw customer tickets and checkpoints out of bug reports.
