import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { grade, paired, examples, checkSplit } from '../src/core.js';
import { optimize } from '../src/optimize.js';
import { createRun, pool } from '../src/run.js';

const suite = examples['triage.json'];
const directory = (t) => {
  const root = mkdtempSync(join(tmpdir(), 'promptbraid-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  return join(root, 'exp.pbrun');
};
const stable = async (input) =>
  JSON.stringify({
    label: /charged|refund/.test(input) ? 'billing' : /crash/.test(input) ? 'bug' : 'other',
  });

test('nested fields, arrays, escaped pointers and exact absence', () => {
  const rules = {
    paths: [
      { path: '/a~1b/0/name', type: 'string', length: 2 },
      { path: '/a~1b/0/value', type: 'number', min: 0, max: 1 },
      { path: '/~0', oneOf: [null, 3] },
      { path: '/hidden', exists: false },
    ],
  };
  const body = { 'a/b': [{ name: '😃字', value: 0.7 }], '~': null };
  assert.ok(grade(JSON.stringify(body), rules).pass);
  body['a/b'][0].value = '0.7';
  assert.deepEqual(grade(JSON.stringify(body), rules).failed, ['paths[1]']);
  assert.ok(grade('[1,2]', { paths: [{ path: '', type: 'array', length: 2 }] }).pass);
  assert.throws(() => grade('{}', { paths: [{ path: '/a~', exists: true }] }));
  assert.ok(!grade('{}', { paths: [{ path: '/constructor', exists: true }] }).pass);
});
test('exact paired comparison counts only paired observations', () => {
  const a = Array.from({ length: 11 }, (_, i) => ({ name: i, pass: i > 9 ? null : false }));
  const b = a.map((x) => ({ ...x, pass: true }));
  const stat = paired(a, b);
  assert.equal(stat.pending, 1);
  assert.equal(stat.deltaPoints, 100);
  assert.equal(stat.exactP, 2 / 1024);
  assert.equal(paired(b, b).exactP, 1);
  assert.equal(paired([], []).exactP, null);
});
test('holdout leakage from identical rendered inputs costs no requests', async () => {
  const bad = structuredClone(suite);
  bad.cases.at(-1).vars = bad.cases[0].vars;
  let calls = 0;
  assert.equal(checkSplit(bad).overlaps.length, 1);
  await assert.rejects(
    optimize(bad, async () => calls++),
    /same rendered/,
  );
  assert.equal(calls, 0);
});
test('resume reuses completed receipts, charges a lost attempt, and locks the suite', async (t) => {
  const checkpoint = directory(t);
  let n = 0;
  await assert.rejects(
    optimize(
      suite,
      async (input) => {
        if (++n === 4) throw Error('interrupted');
        return stable(input);
      },
      { checkpoint },
    ),
    /interrupted/,
  );
  assert.equal(n, 4);
  let fresh = 0;
  const result = await optimize(
    suite,
    async (input) => {
      fresh++;
      return stable(input);
    },
    { checkpoint, resume: true },
  );
  const expected = await optimize(suite, stable);
  assert.deepEqual(result.variants, expected.variants);
  assert.equal(fresh, expected.calls - 3);
  assert.equal(result.execution.reused, 3);
  assert.equal(result.calls, expected.calls + 1);
  const again = await optimize(suite, () => assert.fail('No calls expected'), {
    checkpoint,
    resume: true,
  });
  assert.equal(again.execution.started, 0);
  assert.equal(again.calls, result.calls);
  await assert.rejects(
    optimize({ ...suite, title: 'changed' }, stable, { checkpoint, resume: true }),
    /mismatch/,
  );
  assert.ok(!readdirSync(checkpoint).includes('writer.pid'));
  assert.doesNotMatch(readFileSync(join(checkpoint, 'run.json'), 'utf8'), /ticket/);
});
test('checkpoint excludes a second writer until the owner closes', (t) => {
  const checkpoint = directory(t),
    opts = { checkpoint, budget: 4 };
  const run = createRun(stable, opts);
  try {
    assert.throws(() => createRun(stable, { ...opts, resume: true }), /being used/);
  } finally {
    run.close();
  }
});
test('budget includes retries and retry delay cannot be bypassed', async () => {
  let attempts = 0,
    delays = [];
  const run = createRun(
    async () => {
      attempts++;
      throw Object.assign(Error('429'), { transient: true, delay: 1200 });
    },
    {
      retries: 2,
      budget: 2,
      delay: async (n) => {
        delays.push(n);
      },
    },
  );
  await assert.rejects(run.execute('1', ''), /budget/);
  assert.equal(attempts, 2);
  assert.equal(delays[0], 1200);
  const tooLong = createRun(
    async () => {
      throw Object.assign(Error('429'), { transient: true, delay: 90000 });
    },
    { budget: 5, retries: 1 },
  );
  await assert.rejects(tooLong.execute('1', ''), /long delay/);
});
test('bounded workers preserve case order and wait for in-flight work on failure', async () => {
  let pending = 0,
    peak = 0;
  const list = Array.from({ length: 35 }, (_, i) => async () => {
    peak = Math.max(++pending, peak);
    await new Promise((r) => setTimeout(r, 1 + (i % 5)));
    pending--;
    return i;
  });
  const result = await pool(list, 4);
  assert.equal(peak, 4);
  assert.deepEqual(
    result,
    Array.from({ length: 35 }, (_, i) => i),
  );
  list[2] = async () => {
    throw Error('down');
  };
  await assert.rejects(pool(list, 5), /down/);
  assert.equal(pending, 0);
});
test('partial provider metering is labeled separately from total sample count', async () => {
  let n = 0;
  const client = async () =>
    ++n % 2 ? { answer: 'x', ms: n, inputTokens: 10, outputTokens: 2 } : { answer: 'y', ms: n };
  const r = await optimize(suite, client, { concurrency: 2 });
  assert.equal(r.execution.p95Ms, n);
  assert.equal(r.execution.withUsage, n / 2);
  assert.equal(r.execution.inputTokens, n * 5);
  assert.doesNotMatch(JSON.stringify(r), /charged twice/);
});
