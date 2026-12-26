import { createHash, randomUUID } from 'node:crypto';
import {
  writeFileSync,
  unlinkSync,
  existsSync,
  readFileSync,
  mkdirSync,
  renameSync,
  closeSync,
  openSync,
  fsyncSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

export const digest = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const validCount = (x) => (Number.isSafeInteger(x) && x >= 0 ? x : null);
const allowedModel = (name) => typeof name === 'string' && !!name.trim() && name.length <= 256;
export function endpointClient(endpoint, model, apiKey, { timeout = 60 } = {}) {
  const url = new URL(endpoint);
  if (url.username || url.password || url.search || url.hash)
    throw Error('Supply a plain endpoint without credentials or query strings.');
  if (
    url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  )
    throw Error('Only HTTPS or loopback HTTP is supported.');
  if (!allowedModel(model)) throw Error('Choose a model.');
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 600)
    throw Error('Timeout must be 1–600 seconds.');
  const call = async (prompt) => {
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
    const start = performance.now();
    const res = await fetch(url, {
      method: 'POST',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(timeout * 1000),
      body: JSON.stringify({ model, stream: false, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!res.ok) {
      const e = Error('Model endpoint returned HTTP ' + res.status + '.');
      const retry = res.headers.get('retry-after');
      if (retry != null)
        e.delay = /^\d+$/.test(retry)
          ? 1000 * Number(retry)
          : Math.max(0, Date.parse(retry) - Date.now());
      e.transient = [429, 502, 503, 504].includes(res.status);
      await res.body?.cancel();
      throw e;
    }
    const chunks = [];
    let n = 0;
    for await (const chunk of res.body) {
      n += chunk.length;
      if (n > 2_000_000) throw Error('Model response exceeds 2 MB.');
      chunks.push(chunk);
    }
    let payload;
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      throw Error('Invalid model response.');
    }
    const choice = payload?.choices?.[0];
    if (['length', 'content_filter'].includes(choice?.finish_reason))
      throw Error('Incomplete model response. Verify endpoint limits.');
    const answer = choice?.message?.content;
    if (typeof answer !== 'string') throw Error('Expected choices[0].message.content text.');
    return {
      answer,
      ms: Math.round(performance.now() - start),
      inputTokens: validCount(payload.usage?.prompt_tokens),
      outputTokens: validCount(payload.usage?.completion_tokens),
    };
  };
  // Preserve the original callable API returning plain text.
  const client = async (input) => (await call(input)).answer;
  client.measure = call;
  client.identity = { model, endpoint: digest(url.href) };
  return client;
}

// A run is a collection of independent receipts. A crash never requires
// deserializing a partial log or reissuing completed requests.
function atomic(file, body) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  const handle = openSync(tmp, 'wx', 0o600);
  try {
    try {
      writeFileSync(handle, JSON.stringify(body));
      fsyncSync(handle);
    } finally {
      closeSync(handle);
    }
    renameSync(tmp, file);
  } catch (e) {
    try {
      unlinkSync(tmp);
    } catch {}
    throw e;
  }
}
function read(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw Error('Unreadable checkpoint. Retain the directory for inspection.');
  }
}
function lock(dir) {
  const file = join(dir, 'writer.pid'),
    owner = { pid: process.pid, token: randomUUID() };
  function claim() {
    writeFileSync(file, JSON.stringify(owner), { flag: 'wx', mode: 0o600 });
  }
  try {
    claim();
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    const pid = read(file).pid;
    if (!Number.isInteger(pid) || pid < 1) throw Error('Invalid writer lock.');
    const guard = join(dir, 'recover.lock');
    writeFileSync(guard, 'recover', { flag: 'wx', mode: 0o600 });
    try {
      if (read(file).pid !== pid) throw Error('Checkpoint is being used.');
      try {
        process.kill(pid, 0);
        throw Error('Checkpoint is being used.');
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
      unlinkSync(file);
      claim();
    } finally {
      unlinkSync(guard);
    }
  }
  return () => {
    if (read(file).token === owner.token) unlinkSync(file);
  };
}
export function createRun(
  complete,
  { checkpoint, resume = false, retries = 0, budget, identity, delay = wait },
) {
  if (!Number.isInteger(retries) || retries < 0 || retries > 3)
    throw Error('Retries must be 0..3.');
  if (resume && !checkpoint) throw Error('Pass --checkpoint DIR to resume.');
  const key = digest({
    protocol: 'promptbraid/2',
    identity,
    client: complete.identity ?? 'library',
  });
  const journal = { key, attempts: 0, completed: 0 };
  let root,
    unlock,
    reused = 0,
    started = 0;
  if (checkpoint) {
    root = resolve(checkpoint);
    if (!existsSync(root) && resume) throw Error('Checkpoint missing.');
    if (!resume) mkdirSync(root, { mode: 0o700 });
    unlock = lock(root);
    try {
      const file = join(root, 'run.json');
      if (resume) {
        const prior = read(file);
        if (
          prior.key !== key ||
          !Number.isSafeInteger(prior.attempts) ||
          prior.attempts < 0 ||
          !Number.isSafeInteger(prior.completed) ||
          prior.completed < 0 ||
          prior.completed > prior.attempts
        )
          throw Error(
            'Checkpoint mismatch. Suite, model, endpoint, rounds and repeats must match.',
          );
        Object.assign(journal, prior);
      } else atomic(file, journal);
    } catch (e) {
      unlock();
      throw e;
    }
  }
  const persist = () => {
    if (root) atomic(join(root, 'run.json'), journal);
  };
  const measured = [];
  async function execute(id, prompt) {
    if (Buffer.byteLength(prompt) > 1_000_000) throw Error('Rendered prompt exceeds 1 MB.');
    const path = root ? join(root, digest([key, id, prompt]) + '.json') : null;
    if (path && existsSync(path)) {
      const previous = read(path);
      if (typeof previous.answer !== 'string' || previous.key !== key || previous.id !== id)
        throw Error('Invalid checkpoint receipt.');
      reused++;
      measured.push(previous);
      return previous.answer;
    }
    for (let n = 0; ; n++) {
      if (journal.attempts >= budget)
        throw Error('Request budget reached. Resume only after reviewing the budget.');
      journal.attempts++;
      started++;
      persist();
      let result;
      try {
        result = await (complete.measure ?? complete)(prompt);
      } catch (e) {
        if (!e?.transient || n >= retries) throw e;
        const ms = Number.isFinite(e.delay) ? Math.max(e.delay, 250 * 2 ** n) : 250 * 2 ** n;
        if (ms > 60000) throw Error('Provider requested a long delay. Resume later.');
        await delay(ms);
        continue;
      }
      const answer = typeof result === 'string' ? result : result?.answer;
      if (typeof answer !== 'string') throw Error('Missing model text.');
      const receipt = {
        id,
        key,
        answer,
        ms: validCount(result?.ms),
        inputTokens: validCount(result?.inputTokens),
        outputTokens: validCount(result?.outputTokens),
      };
      if (path) atomic(path, receipt);
      measured.push(receipt);
      journal.completed++;
      persist();
      return answer;
    }
  }
  return {
    execute,
    close: () => unlock?.(),
    report() {
      const times = measured
        .map((v) => v.ms)
        .filter((v) => v !== null)
        .sort((a, b) => a - b);
      const tokens = measured.filter((v) => v.inputTokens != null && v.outputTokens != null);
      const quantile = (f) => (times.length ? times[Math.ceil(times.length * f) - 1] : null);
      return {
        fingerprint: key,
        model: complete.identity?.model ?? null,
        attempts: journal.attempts,
        reused,
        started,
        successful: measured.length,
        timed: times.length,
        p50Ms: quantile(0.5),
        p95Ms: quantile(0.95),
        withUsage: tokens.length,
        inputTokens: tokens.length ? tokens.reduce((n, v) => n + v.inputTokens, 0) : null,
        outputTokens: tokens.length ? tokens.reduce((n, v) => n + v.outputTokens, 0) : null,
      };
    },
  };
}

export async function pool(tasks, concurrency) {
  let next = 0,
    stopped = false,
    error;
  const out = [];
  async function worker() {
    while (!stopped && next < tasks.length) {
      const i = next++;
      try {
        out[i] = await tasks[i]();
      } catch (e) {
        if (!stopped) error = e;
        stopped = true;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(tasks.length, concurrency) }, worker));
  if (stopped) throw error;
  return out;
}
