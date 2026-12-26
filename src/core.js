const placeholder = /\{\{\s*([\p{L}_][\p{L}\p{N}_.-]*)\s*\}\}/gu;
const own = (obj, key) => Object.hasOwn(obj, key);
const object = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const identical = (a, b) => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((x, i) => identical(x, b[i]));
  if (object(a) && object(b))
    return (
      Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every((k) => own(b, k) && identical(a[k], b[k]))
    );
  return false;
};
export function variables(text) {
  return [...new Set([...text.matchAll(placeholder)].map((m) => m[1]))].sort();
}
export function fill(template, vars) {
  return template.replace(placeholder, (_, key) => {
    if (!own(vars, key)) throw Error('Missing input variable: ' + key);
    return typeof vars[key] === 'string' ? vars[key] : JSON.stringify(vars[key]);
  });
}
export function diagnostics(text) {
  const trimmed = text.trim();
  const lines = trimmed
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const found = [];
  if (lines.length !== new Set(lines).size) found.push('duplicate');
  if (
    !/(json|csv|yaml|markdown|xml|html|table|format|output|return|reply|word[s]?|输出|返回|格式|字以内|表格|条目)/i.test(
      text,
    )
  )
    found.push('format');
  if (
    !/(missing|unknown|unclear|insufficient|uncertain|no evidence|不确定|缺失|不足|未知|无法|不清楚)/i.test(
      text,
    )
  )
    found.push('missing');
  if (/\b(better|nice|awesome|perfect|etc\.?|good)\b|好一点|更高级|完美|尽量好|等等/i.test(text))
    found.push('vague');
  if (!variables(text).length) found.push('static');
  return {
    chars: [...text].length,
    bytes: new TextEncoder().encode(text).length,
    variables: variables(text),
    flags: found,
  };
}

export const playbooks = {
  general: [
    'State the answer first. Distinguish provided facts from assumptions.',
    '先给出结论，把已知事实和假设分开。',
  ],
  coding: [
    'Preserve the public interface unless a change is requested. Address edge cases and give a focused test for the proposed behavior.',
    '保留未要求修改的公开接口。覆盖边界情况，并给出能验证改动的最小测试。',
  ],
  extraction: [
    'Use only evidence in the input. Keep field values faithful to the source and follow the requested schema exactly.',
    '仅依据输入中的证据，保留字段原意，严格遵守指定的数据结构。',
  ],
  summary: [
    'Lead with the main finding. Retain supported names, dates and quantities. Remove repetition and unsupported conclusions.',
    '先写主要发现，保留有依据的名称、时间和数量，去除重复信息与无依据推断。',
  ],
  translation: [
    'Preserve names, placeholders, code, and formatting. Return only the translation in the requested language.',
    '保留专名、占位符、代码和排版，仅输出目标语言的译文。',
  ],
  review: [
    'Prioritize concrete impact. For each finding, cite the evidence, explain consequences and propose one verifiable correction.',
    '按实际影响排序。逐条给出证据、后果和可验证的修正建议。',
  ],
};
export function taskType(text) {
  if (/翻译|译为|translate|translation/i.test(text)) return 'translation';
  if (/审查|审阅|review|audit/i.test(text)) return 'review';
  if (/提取|抽取|分类|归类|extract|classify|triage|json schema/i.test(text)) return 'extraction';
  if (/摘要|总结|概括|summari[sz]|digest/i.test(text)) return 'summary';
  if (/代码|程序|函数|修复|重构|\b(code|debug|function|refactor|implement|bug)\b/i.test(text))
    return 'coding';
  return 'general';
}
// A transparent rewrite. Preserve fenced code, unrecognized paragraphs and variable names.
// Only standalone variable lines can move from the task text to the data block.
export function rewrite(prompt, settings = {}) {
  if (typeof prompt !== 'string' || !prompt.trim()) throw Error('A prompt is required.');
  const cn = settings.language === 'zh' || (!settings.language && /[\u4e00-\u9fff]/.test(prompt));
  const tr = (en, zh) => (cn ? zh : en);
  const type = settings.type === 'auto' || !settings.type ? taskType(prompt) : settings.type;
  if (!own(playbooks, type)) throw Error('Unknown task type.');
  let fence = '',
    removed = 0,
    previous = '';
  const body = [],
    inputs = [];
  for (const line of prompt.replace(/\r\n/g, '\n').split('\n')) {
    const stripped = line.trim();
    const delimiter = /^(```|~~~)/.exec(stripped)?.[1];
    if (fence || delimiter) {
      if (delimiter) fence = fence === delimiter ? '' : fence || delimiter;
      body.push(line);
      previous = '';
      continue;
    }
    if (settings.dedupe !== false && stripped && line === previous && !variables(line).length) {
      removed++;
      continue;
    }
    previous = line;
    if (
      settings.moveInput !== false &&
      /^\s*\{\{\s*[\p{L}_][\p{L}\p{N}_.-]*\s*\}\}\s*$/u.test(line)
    )
      inputs.push(line);
    else body.push(line);
  }
  const blocks = [];
  const section = (heading, value) => {
    if (value?.trim()) blocks.push('## ' + heading + '\n' + value.trim());
  };
  section(tr('Task', '任务'), body.join('\n') || tr('Process the input below.', '处理下方输入。'));
  if (settings.guidance !== false) section(tr('Approach', '处理要求'), playbooks[type][cn ? 1 : 0]);
  section(tr('Output contract', '输出约定'), settings.format);
  section(tr('When information is missing', '信息不足时'), settings.fallback);
  section(tr('Inputs', '输入数据'), inputs.join('\n'));
  const text = blocks.join('\n\n');
  if (!identical(variables(prompt), variables(text)))
    throw Error('The rewrite changed template variables.');
  return { text, removed, moved: inputs.length, type };
}

const allowed = [
  'equals',
  'includes',
  'excludes',
  'maxChars',
  'jsonKeys',
  'jsonValues',
  'exactKeys',
  'paths',
];
const pathTests = ['equals', 'oneOf', 'type', 'min', 'max', 'length', 'exists'];
function validatePaths(rules) {
  if (!Array.isArray(rules) || !rules.length || rules.length > 100)
    throw Error('paths needs 1–100 JSON pointer checks.');
  for (const r of rules) {
    if (
      !object(r) ||
      typeof r.path !== 'string' ||
      !/^(?:\/(?:[^~/]|~[01])*)*$/.test(r.path) ||
      !pathTests.some((k) => own(r, k)) ||
      Object.keys(r).some((k) => k !== 'path' && !pathTests.includes(k))
    )
      throw Error('Invalid JSON pointer check.');
    if (own(r, 'oneOf') && (!Array.isArray(r.oneOf) || !r.oneOf.length))
      throw Error('oneOf needs choices.');
    if (
      own(r, 'type') &&
      !['array', 'string', 'number', 'integer', 'boolean', 'null', 'object'].includes(r.type)
    )
      throw Error('Invalid JSON type.');
    if (['min', 'max'].some((k) => own(r, k) && !Number.isFinite(r[k])) || r.min > r.max)
      throw Error('Invalid numeric bounds.');
    if (own(r, 'length') && (!Number.isSafeInteger(r.length) || r.length < 0))
      throw Error('Invalid length.');
    if (
      own(r, 'exists') &&
      (typeof r.exists !== 'boolean' || (!r.exists && Object.keys(r).length !== 2))
    )
      throw Error('Invalid existence rule.');
  }
}
function checkPointer(root, rule) {
  let value = root;
  if (rule.path)
    for (const section of rule.path.slice(1).split('/')) {
      const k = section.replaceAll('~1', '/').replaceAll('~0', '~');
      const container = object(value) || (Array.isArray(value) && /^(0|[1-9]\d*)$/.test(k));
      if (!container || !own(value, k)) return rule.exists === false;
      value = value[k];
    }
  if (rule.exists === false) return false;
  const type = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  if (rule.type && (rule.type === 'integer' ? !Number.isSafeInteger(value) : rule.type !== type))
    return false;
  if (own(rule, 'equals') && !identical(value, rule.equals)) return false;
  if (rule.oneOf && !rule.oneOf.some((item) => identical(item, value))) return false;
  if (own(rule, 'min') && (!Number.isFinite(value) || value < rule.min)) return false;
  if (own(rule, 'max') && (!Number.isFinite(value) || value > rule.max)) return false;
  if (
    own(rule, 'length') &&
    (typeof value === 'string' ? [...value].length : Array.isArray(value) ? value.length : null) !==
      rule.length
  )
    return false;
  return true;
}
function validateChecks(check) {
  if (!object(check) || !Object.keys(check).length) throw Error('Each case needs checks.');
  for (const [name, v] of Object.entries(check)) {
    if (!allowed.includes(name)) throw Error('Unknown check: ' + name);
    if (name === 'paths') validatePaths(v);
    if (
      ['includes', 'excludes', 'jsonKeys', 'exactKeys'].includes(name) &&
      !(Array.isArray(v) && v.length && v.every((t) => typeof t === 'string' && t.length))
    )
      throw Error(name + ' requires a non-empty string array.');
    if (name === 'maxChars' && !(Number.isInteger(v) && v > 0))
      throw Error('Invalid character limit.');
    if (name === 'equals' && typeof v !== 'string') throw Error('equals must be text.');
    if (name === 'jsonValues' && (!object(v) || !Object.keys(v).length))
      throw Error('jsonValues must specify fields.');
  }
}
export function grade(answer, check) {
  validateChecks(check);
  if (typeof answer !== 'string') return { pass: null, failed: ['missing'] };
  const failed = [];
  if (own(check, 'equals') && answer.trim() !== check.equals.trim()) failed.push('equals');
  if (check.includes?.some((t) => !answer.includes(t))) failed.push('includes');
  if (check.excludes?.some((t) => answer.includes(t))) failed.push('excludes');
  if (check.maxChars && [...answer].length > check.maxChars) failed.push('maxChars');
  if (check.jsonKeys || check.exactKeys || check.jsonValues || check.paths) {
    let value;
    try {
      value = JSON.parse(answer);
    } catch {}
    if (
      value === undefined ||
      (!object(value) && (check.jsonKeys || check.exactKeys || check.jsonValues))
    )
      failed.push('json');
    else {
      check.paths?.forEach((r, i) => {
        if (!checkPointer(value, r)) failed.push('paths[' + i + ']');
      });
      if (check.jsonKeys?.some((k) => !own(value, k))) failed.push('jsonKeys');
      if (
        check.exactKeys &&
        !identical(Object.keys(value).sort(), [...new Set(check.exactKeys)].sort())
      )
        failed.push('exactKeys');
      if (
        check.jsonValues &&
        Object.entries(check.jsonValues).some(([k, v]) => !own(value, k) || !identical(value[k], v))
      )
        failed.push('jsonValues');
    }
  }
  return { pass: failed.length === 0, failed };
}
export function validateCandidate(original, text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 40000)
    throw Error('Expected 1–40,000 characters.');
  if (!identical(variables(original), variables(text)))
    throw Error('Template variables must match.');
  return text;
}
export function validateSuite(suite) {
  if (
    !object(suite) ||
    typeof suite.prompt !== 'string' ||
    !suite.prompt.trim() ||
    suite.prompt.length > 40000
  )
    throw Error('Expected a prompt with 1–40,000 characters.');
  if (!Array.isArray(suite.cases) || !suite.cases.length || suite.cases.length > 100)
    throw Error('Provide 1–100 cases.');
  if (suite.settings != null && !object(suite.settings)) throw Error('Invalid rewrite settings.');
  const seen = new Set();
  for (const c of suite.cases) {
    if (
      !object(c) ||
      !['train', 'holdout'].includes(c.split) ||
      typeof c.name !== 'string' ||
      !c.name.trim() ||
      seen.has(c.name) ||
      !object(c.vars)
    )
      throw Error('Cases need unique names, vars and a train/holdout split.');
    seen.add(c.name);
    validateChecks(c.check);
    fill(suite.prompt, c.vars);
  }
  if (suite.candidate !== undefined) validateCandidate(suite.prompt, suite.candidate);
  if (!suite.cases.some((c) => c.split === 'train')) throw Error('Add at least one training case.');
  return suite;
}
export function tally(cases, outputs) {
  if (!Array.isArray(outputs) || outputs.length !== cases.length)
    throw Error('Supply one output per case.');
  const results = cases.map((c, i) => ({
    name: c.name,
    split: c.split,
    ...grade(outputs[i], c.check),
  }));
  return {
    results,
    passed: results.filter((r) => r.pass === true).length,
    missing: results.filter((r) => r.pass === null).length,
    total: results.length,
  };
}

export function paired(before, after) {
  if (
    !Array.isArray(before) ||
    before.length !== after.length ||
    before.length > 100 ||
    before.some((row, i) => row.name !== after[i].name)
  )
    throw Error('Paired outcomes must have identical case order.');
  let wins = 0,
    losses = 0,
    ties = 0,
    pending = 0;
  for (let i = 0; i < before.length; i++) {
    const a = before[i].pass,
      b = after[i].pass;
    if (typeof a !== 'boolean' || typeof b !== 'boolean') pending++;
    else if (a === b) ties++;
    else if (b) wins++;
    else losses++;
  }
  const decisive = wins + losses,
    n = decisive + ties;
  let k = 1,
    tail = 1;
  for (let i = 1; i <= Math.min(wins, losses); i++) {
    k *= (decisive - i + 1) / i;
    tail += k;
  }
  const p = decisive ? Math.min(1, (2 * tail) / 2 ** decisive) : 1;
  return {
    wins,
    losses,
    ties,
    pending,
    paired: n,
    deltaPoints: n ? (100 * (wins - losses)) / n : null,
    exactP: n ? p : null,
  };
}
export function checkSplit(suite) {
  const train = new Set(
    suite.cases.filter((c) => c.split === 'train').map((c) => fill(suite.prompt, c.vars)),
  );
  const overlaps = suite.cases
    .filter((c) => c.split === 'holdout' && train.has(fill(suite.prompt, c.vars)))
    .map((c) => c.name);
  return { overlaps, holdout: suite.cases.filter((c) => c.split === 'holdout').length };
}
export function compare(cases, before, after) {
  const a = tally(cases, before),
    b = tally(cases, after);
  const wins = [],
    regressions = [];
  for (let i = 0; i < cases.length; i++) {
    if (a.results[i].pass === true && b.results[i].pass === false) regressions.push(cases[i].name);
    if (a.results[i].pass === false && b.results[i].pass === true) wins.push(cases[i].name);
  }
  return {
    a,
    b,
    wins,
    regressions,
    complete: !a.missing && !b.missing,
    paired: paired(a.results, b.results),
  };
}

const sample = {
  title: 'Support triage',
  prompt:
    'Classify this ticket as billing, bug or other.\nClassify this ticket as billing, bug or other.\n{{ticket}}',
  settings: {
    type: 'extraction',
    format: 'Return only a JSON object with one key, "label". No commentary.',
    fallback: 'Use the label "other" if no issue is clear.',
  },
  cases: [
    ['Duplicate invoice', 'train', 'My card was charged twice.', 'billing'],
    ['Crash report', 'train', 'The app crashes when I attach a photo.', 'bug'],
    ['Unclear request', 'train', 'Could someone call me?', 'other'],
    ['Refund request', 'holdout', 'Please refund my annual subscription.', 'billing'],
    ['Empty message', 'holdout', '', 'other'],
  ].map(([name, split, ticket, label]) => ({
    name,
    split,
    vars: { ticket },
    check: { exactKeys: ['label'], jsonValues: { label } },
  })),
};
export const examples = {
  'triage.json': sample,
  'answers.json': {
    before: ['billing', '{"label":"bug"}', 'Not clear', '{"label":"billing"}', ''],
    after: [
      '{"label":"billing"}',
      '{"label":"bug"}',
      '{"label":"other"}',
      '{"label":"billing"}',
      '{"label":"other"}',
    ],
  },
};

export function estimatedCalls(suite, rounds = 0, repeats = 1) {
  validateSuite(suite);
  if (!Number.isInteger(rounds) || rounds < 0 || rounds > 5) throw Error('rounds must be 0..5.');
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 5)
    throw Error('repeats must be 1..5.');
  const train = suite.cases.filter((c) => c.split === 'train').length;
  return rounds + repeats * ((2 + rounds) * train + 2 * (suite.cases.length - train));
}
