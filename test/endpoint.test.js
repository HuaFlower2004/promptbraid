import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

test('live CLI against a loopback Chat Completions fixture', async (t) => {
  let requests = 0;
  const server = createServer(async (req, res) => {
    requests++;
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const { model, messages } = JSON.parse(raw);
    if (model !== 'mock' || req.headers.authorization !== 'Bearer mock-placeholder') {
      res.writeHead(400);
      res.end();
      return;
    }
    const prompt = messages[0].content;
    const label = /charged|refund/.test(prompt)
      ? 'billing'
      : /crash/.test(prompt)
        ? 'bug'
        : 'other';
    const content = prompt.startsWith('Improve')
      ? JSON.stringify({ prompt: 'classify {{ticket}} as JSON' })
      : prompt.startsWith('Classify')
        ? label
        : JSON.stringify({ label });
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
  await new Promise((resolve, reject) =>
    server.on('error', reject).listen(0, '127.0.0.1', resolve),
  );
  t.after(() => server.close());
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/v1/chat/completions';
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [
      'cli.js',
      'optimize',
      'examples/triage.json',
      '--live',
      '--endpoint',
      endpoint,
      '--model',
      'mock',
      '--rounds',
      '1',
      '--budget',
      '14',
      '--gate',
    ],
    { env: { ...process.env, PROMPTBRAID_API_KEY: 'mock-placeholder' } },
  );
  const r = JSON.parse(stdout);
  assert.equal(requests, 14);
  assert.equal(r.calls, requests);
  assert.equal(r.selected, 'revision-1');
  assert.equal(r.holdout.after, 2);
  assert.doesNotMatch(stdout, /mock-placeholder|refund my/);
});
