import test from 'node:test';
import assert from 'node:assert/strict';
import {
  variables,
  fill,
  diagnostics,
  rewrite,
  validateSuite,
  grade,
  compare,
  examples,
} from '../src/core.js';
import { optimize, estimatedCalls, endpointClient } from '../src/optimize.js';
import { spawnSync } from 'node:child_process';

const suite = examples['triage.json'];
test('literal substitution, Chinese variables, missing fields', () => {
  assert.deepEqual(variables('{{文本}} {{a.b}} {{文本}}'), ['a.b', '文本']);
  assert.equal(fill('{{文本}}', { 文本: '$1{{other}}' }), '$1{{other}}');
  assert.throws(() => fill('{{constructor}}', {}), /Missing/);
});
test('rewrite preserves fenced examples, moves variable and records edits', () => {
  const content = '总结\n总结\n{{文本}}\n```js\nlog()\nlog()\n```';
  const out = rewrite(content);
  assert.equal(out.type, 'summary');
  assert.equal(out.moved, 1);
  assert.equal(out.removed, 1);
  assert.ok(out.text.endsWith('{{文本}}'));
  assert.match(out.text, /log\(\)\nlog\(\)/);
  assert.throws(() => rewrite(content, { format: '{{new}}' }), /changed/);
  assert.ok(diagnostics(content).flags.includes('duplicate'));
});
test('checks for Unicode, nested JSON and extra keys', () => {
  assert.ok(grade('好😀', { maxChars: 2, includes: ['好'], excludes: ['x'] }).pass);
  const check = { exactKeys: ['info'], jsonValues: { info: { a: 1, b: ['z'] } } };
  assert.ok(grade('{"info":{"b":["z"],"a":1}}', check).pass);
  assert.ok(!grade('{"info":{"b":["z"],"a":1},"x":1}', check).pass);
  assert.deepEqual(grade('```json\n{}\n```', { jsonKeys: ['a'] }).failed, ['json']);
  assert.throws(() => grade('any', { unknown: true }));
  assert.throws(() => validateSuite({ ...suite, cases: [suite.cases[0], suite.cases[0]] }));
});
test('missing and regressed rows stay separate', () => {
  const { before, after } = examples['answers.json'];
  const result = compare(suite.cases, before, after);
  assert.equal(result.wins.length, 3);
  assert.equal(result.b.passed, 5);
  const missing = compare(suite.cases, after, [null, ...before.slice(1)]);
  assert.equal(missing.regressions.length, 2);
  assert.equal(missing.b.missing, 1);
  assert.equal(missing.complete, false);
});
test('optimizer isolates holdout and reports a regression', async () => {
  const group = {
    prompt: 'x {{text}}',
    cases: [
      { name: 'known', split: 'train', vars: { text: 'train-input' }, check: { equals: 'yes' } },
      {
        name: 'hidden',
        split: 'holdout',
        vars: { text: 'holdout-secret' },
        check: { equals: 'safe' },
      },
    ],
  };
  let calls = 0;
  const result = await optimize(
    group,
    async (prompt) => {
      calls++;
      if (prompt.startsWith('Improve')) {
        assert.ok(!prompt.includes('holdout-secret'));
        assert.ok(!prompt.includes('safe'));
        return JSON.stringify({ prompt: 'fixed {{text}}' });
      }
      const testCase = prompt.includes('holdout-secret');
      if (testCase) assert.ok(calls > 3);
      return prompt.startsWith('fixed') ? 'yes' : testCase ? 'safe' : 'no';
    },
    { rounds: 1 },
  );
  assert.equal(result.selected, 'revision-1');
  assert.equal(result.verdict, 'regression');
  assert.deepEqual(result.holdout.regressions, ['hidden']);
  assert.equal(result.calls, estimatedCalls(group, 1));
  assert.ok(!JSON.stringify(result).includes('holdout-secret'));
});
test('budget blocks all model calls up front, rejects lost variables', async () => {
  let calls = 0;
  await assert.rejects(
    optimize(
      suite,
      async () => {
        calls++;
      },
      { rounds: 3, budget: 1 },
    ),
    /budget/,
  );
  assert.equal(calls, 0);
  assert.equal(estimatedCalls(suite, 1, 2), 27);
  const run = await optimize(
    suite,
    async (text) => (text.startsWith('Improve') ? '{"prompt":"missing"}' : 'other'),
    { rounds: 1 },
  );
  assert.deepEqual(run.rejected, ['revision-1']);
  assert.equal(run.selected, 'baseline');
  assert.throws(() => endpointClient('http://example.com/v1/chat/completions', 'mock'));
});
test('training ties keep the shorter version, repeated failures are not averaged away', async () => {
  let calls = 0;
  const run = await optimize(
    suite,
    async () => (++calls % 2 === 0 ? 'wrong' : '{"label":"billing"}'),
    { repeats: 2 },
  );
  assert.equal(run.selected, 'baseline');
  assert.equal(run.variants[0].passed, 0);
});
test('CLI defaults to a network-free preview', () => {
  const r = spawnSync(
    process.execPath,
    ['cli.js', 'optimize', 'examples/triage.json', '--endpoint', 'bad', '--rounds', '2'],
    { encoding: 'utf8' },
  );
  assert.equal(r.status, 0, r.stderr);
  const info = JSON.parse(r.stdout);
  assert.equal(info.mode, 'dry-run');
  assert.equal(info.upperBound, 18);
});
test('manual candidates preserve variables and replace the structured slot', async () => {
  assert.throws(() => validateSuite({ ...suite, candidate: 'lost variable' }), /variables/);
  const candidate = 'Edited {{ticket}}';
  const r = await optimize({ ...suite, candidate }, async (request) => {
    assert.ok(!request.startsWith('## Task'));
    return 'other';
  });
  assert.equal(r.variants[1].id, 'manual');
  assert.equal(r.prompt, candidate);
});
