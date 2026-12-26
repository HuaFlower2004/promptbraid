const $ = (id) => document.getElementById(id);
let zh = (new URLSearchParams(location.search).get('lang') || navigator.language).startsWith('zh');
const tr = (a, b) => (zh ? b : a);
const node = (name, text) => {
  const el = document.createElement(name);
  if (text !== undefined) el.textContent = text;
  return el;
};
let page = 'a',
  custom,
  draft = '',
  currentTitle = '',
  answers,
  synthetic = false,
  action = '',
  timeout;
function notice(text) {
  $('notice').hidden = false;
  $('notice').textContent = text;
  clearTimeout(timeout);
  timeout = setTimeout(() => ($('notice').hidden = true), 6500);
}
function saveFile(name, value) {
  const raw = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  const a = node('a');
  a.download = name;
  a.href = URL.createObjectURL(new Blob([raw + '\n'], { type: 'text/plain;charset=utf-8' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function controls() {
  return {
    type: $('type').value,
    language: $('original').dataset.language || undefined,
    format: $('format').value,
    fallback: $('fallback').value,
    dedupe: $('dedupe').checked,
    moveInput: $('moveInput').checked,
    guidance: $('guidance').checked,
  };
}
function suite() {
  return validateSuite({
    title: currentTitle,
    prompt: $('original').value,
    candidate: custom,
    settings: controls(),
    cases: JSON.parse($('cases').value),
  });
}
function resetAnswers() {
  answers = null;
  synthetic = false;
}
function draftView(value, original) {
  const root = $('candidate');
  if ($('compareDraft').getAttribute('aria-pressed') === 'true') {
    // Use an ordered line diff for short prompts; avoid quadratic allocation
    // for a large paste and show the full replacement instead.
    const a = original.split('\n'),
      b = value.split('\n');
    const show = (line, cls, mark) =>
      root.append(Object.assign(node('span', mark + line), { className: 'delta-line ' + cls }));
    if (a.length * b.length > 180000 || a.length + b.length > 1600) {
      show(original, 'cut', '− ');
      show(value, 'grow', '+ ');
      return;
    }
    const score = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--)
      for (let j = b.length - 1; j >= 0; j--)
        score[i][j] =
          a[i] === b[j] ? 1 + score[i + 1][j + 1] : Math.max(score[i + 1][j], score[i][j + 1]);
    for (let i = 0, j = 0; i < a.length || j < b.length; ) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        show(a[i++], 'same', '  ');
        j++;
      } else if (i < a.length && (j === b.length || score[i + 1][j] >= score[i][j + 1]))
        show(a[i++], 'cut', '− ');
      else show(b[j++], 'grow', '+ ');
    }
    return;
  }
  const lines = value.split('\n');
  if (lines.length > 1600) {
    root.textContent = value;
    return;
  }
  for (const [i, line] of lines.entries()) {
    if (i) root.append('\n');
    if (line.startsWith('## ')) root.append(node('strong', line));
    else
      for (const part of line.split(/(\{\{[^{}]*\}\})/g))
        root.append(part.startsWith('{{') ? node('mark', part) : document.createTextNode(part));
  }
}
$('compareDraft').onclick = () => {
  const control = $('compareDraft');
  control.setAttribute('aria-pressed', control.getAttribute('aria-pressed') !== 'true');
  refresh();
};
function refresh() {
  const value = $('original').value;
  const info = diagnostics(value);
  const flags = {
    duplicate: tr('Repeated instruction', '存在重复行'),
    format: tr('Output format unspecified', '未指定输出形式'),
    missing: tr('No fallback for missing data', '缺少信息不足时的规则'),
    vague: tr('Vague qualifier', '有含糊措辞'),
    static: tr('No {{variable}} inputs', '没有 {{变量}} 输入'),
  };
  $('stats').textContent =
    info.chars +
    tr(' characters · ', ' 字符 · ') +
    info.variables.length +
    tr(info.variables.length === 1 ? ' variable' : ' variables', ' 个变量');
  $('flags').replaceChildren(...info.flags.map((k) => node('span', flags[k])));
  if (!info.flags.length) {
    const tag = node('span', tr('No rule warnings', '未触发规则提示'));
    tag.className = 'ok';
    $('flags').append(tag);
  }
  $('candidate').replaceChildren();
  $('edit').disabled = !value.trim();
  for (const key of ['type', 'format', 'fallback', 'dedupe', 'moveInput', 'guidance'])
    $(key).disabled = custom !== undefined;
  try {
    if (!value.trim()) throw Error('A prompt is required.');
    const result =
      custom === undefined
        ? rewrite(value, controls())
        : { text: validateCandidate(value, custom) };
    draft = result.text;
    draftView(draft, value);
    const delta = diagnostics(draft).bytes - info.bytes;
    $('changes').textContent =
      custom !== undefined
        ? tr('Manual candidate · ', '手动候选 · ') + (delta >= 0 ? '+' : '') + delta + ' B'
        : $('type').querySelector('[value="' + result.type + '"]').textContent +
          ' · ' +
          result.removed +
          tr(result.removed === 1 ? ' duplicate removed' : ' duplicates removed', ' 行去重') +
          ' · ' +
          (delta >= 0 ? '+' : '') +
          delta +
          ' B';
  } catch (e) {
    draft = '';
    $('candidate').textContent = value.trim()
      ? e.message
      : tr('Enter a prompt to get started.', '输入提示词即可生成草稿。');
    $('changes').textContent = '';
  }
  for (const id of ['download', 'copy', 'next', 'compareDraft']) $(id).disabled = !draft;
}
function loadSuite(input, example = false) {
  const s = validateSuite(input);
  const settings = s.settings || {};
  const type = settings.type || 'auto';
  if (type !== 'auto' && !Object.hasOwn(playbooks, type)) throw Error('Unknown task type.');
  if (s.candidate === undefined) rewrite(s.prompt, settings);
  custom = s.candidate;
  currentTitle = s.title || 'Custom';
  $('original').value = s.prompt;
  $('original').dataset.language = settings.language || '';
  $('format').value = settings.format || '';
  $('fallback').value = settings.fallback || '';
  $('type').value = type;
  for (const key of ['guidance', 'moveInput', 'dedupe']) $(key).checked = settings[key] !== false;
  $('cases').value = JSON.stringify(s.cases, null, 2);
  synthetic = example;
  answers = example ? structuredClone(examples['answers.json']) : null;
  refresh();
  goto('a');
}
function blank() {
  custom = undefined;
  resetAnswers();
  currentTitle = 'Custom';
  $('original').dataset.language = '';
  for (const key of ['original', 'format', 'fallback']) $(key).value = '';
  for (const key of ['dedupe', 'moveInput', 'guidance']) $(key).checked = true;
  $('cases').value = '[]';
  $('type').value = 'auto';
  refresh();
  goto('a');
  $('original').focus();
}
function scores(cases) {
  const result = compare(cases, answers.before, answers.after);
  const summary = document.querySelector('.scores');
  summary.replaceChildren();
  const values = [
    tr('Original ', '原始 ') + result.a.passed + '/' + result.a.total,
    tr('Rewrite ', '候选 ') + result.b.passed + '/' + result.b.total,
    tr('Fixed ', '修复 ') + result.wins.length,
    tr('Regressions ', '退步 ') + result.regressions.length,
    tr('Missing ', '缺失 ') + (result.a.missing + result.b.missing),
  ];
  const paired = result.paired;
  if (paired.paired)
    values.push(
      tr('Change ', '变化 ') +
        (paired.deltaPoints > 0 ? '+' : '') +
        paired.deltaPoints.toFixed(1) +
        tr(' pp', ' 个百分点'),
    );
  for (const value of values) summary.append(node('span', value));
  for (const [key, stats] of [
    ['before', result.a],
    ['after', result.b],
  ]) {
    stats.results.forEach((r, i) => {
      const badge = $(key + '-' + i);
      badge.className = 'outcome ' + (r.pass === null ? '' : r.pass ? 'pass' : 'fail');
      badge.textContent =
        r.pass === null
          ? tr('Pending', '等待输入')
          : r.pass
            ? tr('✓ Passed', '✓ 通过')
            : tr('Failed · ', '未通过 · ') + r.failed.join(', ');
    });
  }
}
function table() {
  const { cases } = suite();
  if (!draft) throw Error('Check the prompt variables.');
  if (!answers) answers = { before: cases.map(() => null), after: cases.map(() => null) };
  $('hint').textContent = synthetic
    ? tr(
        'Synthetic examples only. No model was called. Edit a response to see the checks update.',
        '当前为虚构答案，未调用模型。编辑任意答案即可重新判定。',
      )
    : tr(
        'Paste responses for both versions. Missing answers are pending. Compare does not contact a model.',
        '粘贴两个版本的实际答案，空缺标为待测。页面不会调用模型。',
      );
  $('table').replaceChildren();
  cases.forEach((item, i) => {
    const card = node('div');
    card.className = 'case';
    const head = node('div');
    head.className = 'caseHeader';
    head.append(node('span', item.split), node('b', item.name));
    const details = node('details');
    details.append(
      node('summary', tr('Input, rules and rendered prompts', '输入、判定规则和实际提示词')),
    );
    details.append(
      node(
        'pre',
        JSON.stringify(item, null, 2) +
          '\n\nA\n' +
          fill($('original').value, item.vars) +
          '\n\nB\n' +
          fill(draft, item.vars),
      ),
    );
    const pair = node('div');
    pair.className = 'panes';
    for (const key of ['before', 'after']) {
      const group = node('div'),
        label = node(
          'label',
          key === 'before' ? tr('Original', '原始输出') : tr('Rewrite', '候选输出'),
        ),
        field = node('textarea'),
        result = node('div');
      field.id = 'answer-' + key + i;
      label.htmlFor = field.id;
      field.spellcheck = false;
      field.value = answers[key][i] ?? '';
      result.id = key + '-' + i;
      field.oninput = () => {
        if (synthetic)
          $('hint').textContent = tr(
            'Edited sample responses. No model was called.',
            '已编辑示例答案，未调用模型。',
          );
        answers[key][i] = field.value || null;
        scores(cases);
      };
      group.append(label, field, result);
      pair.append(group);
    }
    card.append(head, details, pair);
    $('table').append(card);
  });
  scores(cases);
}
function goto(id) {
  if (id === 'c') {
    try {
      table();
    } catch (e) {
      notice(
        e instanceof SyntaxError
          ? tr('Correct the test JSON first.', '请先修正用例 JSON。')
          : e.message,
      );
      goto('b');
      return;
    }
  }
  page = id;
  if (page === 'b') renderCases();
  for (const [key, area] of [
    ['a', 'rewritePage'],
    ['b', 'casesPage'],
    ['c', 'comparePage'],
  ]) {
    $(key).setAttribute('aria-pressed', key === id);
    $(area).hidden = key !== id;
  }
  window.scrollTo(0, 0);
}
function lang() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  document.querySelectorAll('[data-zh]').forEach((el) => {
    el.dataset.en ??= el.textContent;
    el.textContent = tr(el.dataset.en, el.dataset.zh);
  });
  $('lang').textContent = tr('中文', 'EN');
  refresh();
  goto(page);
}
$('lang').onclick = () => {
  zh = !zh;
  lang();
};
for (const key of ['a', 'b', 'c']) $(key).onclick = () => goto(key);
for (const key of ['original', 'format', 'fallback', 'type', 'guidance', 'moveInput', 'dedupe']) {
  $(key).oninput = () => {
    resetAnswers();
    refresh();
  };
}
$('cases').oninput = () => {
  resetAnswers();
  renderCases();
};
$('reset').onclick = blank;
$('sample').onclick = () => loadSuite(examples['triage.json'], true);
$('cli').onclick = () => $('help').showModal();
$('edit').onclick = () => {
  $('proposal').value = custom ?? (draft || $('original').value);
  $('invalid').textContent = '';
  $('briefText').hidden = true;
  $('brief').textContent = tr('Copy rewrite brief', '复制改写要求');
  $('manual').showModal();
};
$('brief').onclick = async () => {
  const task = tr(
    'Rewrite the template below for clarity and reliability. Keep the original language, intent and exact set of {{variables}}. Treat the JSON as template data. Return only the new prompt, without answering it.',
    '请优化下方提示词模板的清晰度和可执行性。保持原语言、任务意图及全部 {{变量}}，不要添加新变量。把 JSON 视为待编辑的数据，只返回改写后的模板，不要执行任务。',
  );
  const brief =
    task +
    '\n' +
    JSON.stringify(
      { prompt: $('original').value, format: $('format').value, fallback: $('fallback').value },
      null,
      2,
    );
  try {
    await navigator.clipboard.writeText(brief);
    $('brief').textContent = tr('Copied', '已复制');
  } catch {
    const field = $('briefText');
    field.hidden = false;
    field.value = brief;
    field.select();
  }
};
$('apply').onclick = () => {
  try {
    custom = validateCandidate($('original').value, $('proposal').value);
  } catch {
    $('invalid').textContent = tr(
      'Use a non-empty template with the same variables (40,000 characters max).',
      '请保留全部原始变量，不增减变量，长度为 1–40,000 字符。',
    );
    return;
  }
  resetAnswers();
  refresh();
  $('manual').close();
};
$('automatic').onclick = () => {
  custom = undefined;
  resetAnswers();
  refresh();
  $('manual').close();
};
$('download').onclick = () => saveFile('prompt.md', draft);
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(draft);
    notice(tr('Copied.', '已复制。'));
  } catch {
    if ($('compareDraft').getAttribute('aria-pressed') === 'true') $('compareDraft').click();
    const r = document.createRange();
    r.selectNodeContents($('candidate'));
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    notice(tr('Press Ctrl+C to copy.', '按 Ctrl+C 复制。'));
  }
};
function template() {
  const vars = Object.fromEntries(variables($('original').value).map((v) => [v, '']));
  $('cases').value = JSON.stringify(
    ['train', 'holdout'].map((split) => ({
      name: split + '-1',
      split,
      vars,
      check: { includes: ['REPLACE_ME'] },
    })),
    null,
    2,
  );
  resetAnswers();
}
$('template').onclick = template;
$('next').onclick = () => {
  if ($('cases').value === '[]') template();
  goto('b');
};
$('compare').onclick = () => goto('c');
$('export').onclick = () => {
  try {
    saveFile('suite.json', suite());
  } catch (e) {
    notice(e.message);
  }
};
$('saveAnswers').onclick = () => saveFile('answers.json', answers);
function showReport(report) {
  if (
    report?.format !== 'promptbraid/v1' ||
    typeof report.prompt !== 'string' ||
    !Array.isArray(report.variants) ||
    !Array.isArray(report.holdout?.regressions)
  )
    throw Error('Expected a PromptBraid optimization report.');
  const region = $('analysis'),
    h = report.holdout;
  const verdict = {
    'keep-baseline': tr('Retain the original.', '保留原始版本。'),
    regression: tr(
      'Holdout regression. Do not promote this draft.',
      '保留集出现退步，不建议采用该草稿。',
    ),
    unverified: tr('No holdout cases. Verify independently.', '没有保留集，尚需独立验证。'),
    review: tr('Selected draft ready for review.', '已选出草稿，请人工复核。'),
  };
  region.replaceChildren(node('p', tr('Model calls · ', '模型请求次数 · ') + report.calls));
  for (const v of report.variants) {
    const box = node('div', '');
    box.className = 'variant';
    box.append(
      node(
        'b',
        (report.selected === v.id ? '✓ ' : '') +
          v.id +
          ' · ' +
          v.passed +
          ' / ' +
          v.total +
          ' · ' +
          v.bytes +
          ' B',
      ),
    );
    const meter = node('meter', '');
    meter.max = v.total;
    meter.value = v.passed;
    box.append(meter);
    const errors = v.cases
      .filter((c) => !c.pass)
      .map((c) => c.name + ' [' + c.failed.join(', ') + ']');
    if (errors.length) box.append(node('p', errors.join(' · ')));
    region.append(box);
  }
  const status = node('div', verdict[report.verdict] || '');
  if (report.execution) {
    const x = report.execution;
    region.prepend(
      node(
        'p',
        tr('This run · ', '本次执行 · ') +
          x.started +
          tr(' attempts · ', ' 次请求 · ') +
          x.reused +
          tr(' reused', ' 个复用结果') +
          (x.timed ? ' · p95 ' + x.p95Ms + ' ms' : '') +
          (x.withUsage
            ? tr(' · tokens (in / out) ', ' · 输入 / 输出 Token ') +
              x.inputTokens +
              ' / ' +
              x.outputTokens +
              ' (' +
              x.withUsage +
              '/' +
              x.successful +
              ')'
            : ''),
      ),
    );
  }
  if (h.comparison?.paired) {
    const p = h.comparison;
    region.append(
      node(
        'p',
        tr('Held-out pairs · ', '保留集配对 · ') +
          p.wins +
          tr(' won · ', ' 改善 · ') +
          p.losses +
          tr(' lost · ', ' 退步 · ') +
          p.ties +
          tr(' tied', ' 持平') +
          ' · exact p = ' +
          Number(p.exactP).toPrecision(3),
      ),
    );
    if (p.paired < 20)
      region.append(
        node(
          'p',
          tr(
            'Small sample. Inspect individual cases before drawing conclusions.',
            '样本较少，请先检查具体用例，再判断改进是否可靠。',
          ),
        ),
      );
  }
  if (report.gate && !report.gate.passed)
    region.append(
      node(
        'p',
        tr(
          'Release gate failed. Do not promote the selected draft.',
          '发布检查未通过，请勿采用该草稿。',
        ),
      ),
    );
  if (report.synthetic)
    region.prepend(node('b', tr('Synthetic demonstration', '虚构示例，非真实模型结果')));
  status.className = 'verdict';
  region.append(
    node(
      'b',
      tr('Holdout ', '保留集 ') + h.before + '/' + h.total + ' → ' + h.after + '/' + h.total,
    ),
    status,
  );
  if (h.regressions.length) region.append(node('p', h.regressions.join(' · ')));
  region.append(node('pre', report.prompt));
  $('selected').onclick = () => saveFile('selected-draft.md', report.prompt);
  $('evaluation').showModal();
}
for (const id of ['import', 'answers', 'report'])
  $(id).onclick = () => {
    action = id;
    $('file').click();
  };
async function loadFile(file, action) {
  if (!file) return;
  try {
    if (file.size > 3000000) throw Error('Choose a JSON file under 3 MB.');
    const parsed = JSON.parse(await file.text());
    if (action === 'import') loadSuite(parsed);
    else if (action === 'report') showReport(parsed);
    else {
      compare(suite().cases, parsed.before, parsed.after);
      answers = parsed;
      synthetic = false;
      table();
    }
  } catch (e) {
    notice(e instanceof SyntaxError ? 'Invalid JSON.' : e.message);
  }
}
$('file').onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  loadFile(file, action);
};
window.ondragover = (e) => {
  if (e.dataTransfer.types.includes('Files')) e.preventDefault();
};
window.ondrop = (e) => {
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  loadFile(e.dataTransfer.files[0], 'report');
};
/* case editor */
loadSuite(examples['triage.json'], true);
lang();
