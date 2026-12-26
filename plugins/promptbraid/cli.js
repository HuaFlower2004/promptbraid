#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync } from 'node:fs';
import { examples, diagnostics, rewrite, validateSuite, compare, checkSplit } from './src/core.js';
import { endpointClient, estimatedCalls, optimize } from './src/optimize.js';

const usage = `PromptBraid · rewrite and test reusable prompts

  promptbraid --demo
  promptbraid rewrite prompt.txt --type coding --format "Unified diff"
  promptbraid compare suite.json answers.json --gate
  promptbraid optimize suite.json --rounds 2 --repeats 1
  promptbraid optimize suite.json --live --model MODEL --endpoint URL --budget 40 -o report.json
  --checkpoint DIR   save private model replies for reuse. Add --resume after an interruption.
  --concurrency 1..8   --timeout 1..600 seconds   --retries 0..3 (default 0)
  --min-holdout 0..100   require this holdout pass percentage with --gate

  No model traffic without optimize --live. Supply a complete Chat Completions
  endpoint. Optional bearer key via PROMPTBRAID_API_KEY. Never pass keys as flags.
  --gate returns exit 2 on regressions or incomplete evaluation.
  Files named - are read from stdin. Full optimization reports include the selected template.`;
function read(path) {
  return readFileSync(path === '-' ? 0 : path, 'utf8').replace(/^\uFEFF/, '');
}
const json = (path) => JSON.parse(read(path));
async function main() {
  const options = { out: { type: 'string', short: 'o' } };
  for (const k of ['demo', 'help', 'live', 'gate', 'inspect', 'resume'])
    options[k] = { type: 'boolean' };
  for (const k of [
    'endpoint',
    'model',
    'budget',
    'rounds',
    'repeats',
    'type',
    'format',
    'fallback',
    'timeout',
    'checkpoint',
    'retries',
    'concurrency',
    'min-holdout',
  ])
    options[k] = { type: 'string' };
  const { values: v, positionals: args } = parseArgs({ options, allowPositionals: true });
  if (v.help || process.argv.length === 2) return console.log(usage);
  const [command, path, answersPath] = args;
  const output = (value) => {
    const text = (typeof value === 'string' ? value : JSON.stringify(value, null, 2)) + '\n';
    if (v.out) writeFileSync(v.out, text);
    else process.stdout.write(text);
  };
  if (v.demo || command === 'compare') {
    const suite = validateSuite(v.demo ? examples['triage.json'] : json(path));
    const { before, after } = v.demo ? examples['answers.json'] : json(answersPath);
    const result = compare(suite.cases, before, after);
    output({ source: v.demo ? 'synthetic' : 'supplied', ...result });
    if (v.gate && (result.regressions.length || !result.complete)) process.exitCode = 2;
    return;
  }
  if (command === 'rewrite' && path) {
    const prompt = read(path),
      r = rewrite(prompt, v);
    return output(v.inspect ? { ...r, diagnostics: diagnostics(prompt) } : r.text);
  }
  if (command !== 'optimize' || !path) throw Error('See --help for usage.');
  const suite = validateSuite(json(path));
  const opts = {
    rounds: Number(v.rounds ?? 0),
    repeats: Number(v.repeats ?? 1),
    budget: Number(v.budget ?? 40),
    checkpoint: v.checkpoint,
    resume: !!v.resume,
    retries: Number(v.retries ?? 0),
    concurrency: Number(v.concurrency ?? 1),
  };
  const minimum = Number(v['min-holdout'] ?? 0);
  if (!(minimum >= 0 && minimum <= 100) || !Number.isSafeInteger(opts.budget) || opts.budget < 1)
    throw Error('Invalid gate or request budget.');
  const upper = estimatedCalls(suite, opts.rounds, opts.repeats);
  const split = checkSplit(suite);
  if (!v.live)
    return output({
      mode: 'dry-run',
      upperBound: upper,
      budget: opts.budget,
      withinBudget: upper <= opts.budget,
      split,
      optionalRetries: opts.retries,
      candidate: suite.candidate ?? rewrite(suite.prompt, suite.settings).text,
    });
  if (!v.endpoint || !v.model) throw Error('--live requires --endpoint and --model.');
  if (v.gate && !split.holdout) {
    process.exitCode = 2;
    return output({ verdict: 'unverified', reason: 'No holdout cases', calls: 0 });
  }
  const complete = endpointClient(v.endpoint, v.model, process.env.PROMPTBRAID_API_KEY, {
    timeout: Number(v.timeout ?? 60),
  });
  const result = await optimize(suite, complete, opts);
  result.gate = {
    minimum,
    passed:
      !!result.holdout.total &&
      !result.holdout.regressions.length &&
      result.holdout.after * 100 >= minimum * result.holdout.total,
  };
  output(result);
  if (v.gate && !result.gate.passed) process.exitCode = 2;
}
main().catch((e) => {
  console.error('promptbraid:', e instanceof SyntaxError ? 'Invalid JSON.' : e.message);
  process.exitCode = 1;
});
