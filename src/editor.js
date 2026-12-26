// Inlined after workspace controls. The JSON editor is the sole source of truth.
let editing = -1,
  rowsForEdit = [],
  currentVars = {};
function editCase(rows, i) {
  editing = i;
  rowsForEdit = rows;
  const row = rows[i];
  $('caseName').value = row?.name || '';
  $('caseSplit').value = row?.split || (rows.length ? 'holdout' : 'train');
  currentVars = { ...(row?.vars ?? {}) };
  $('caseVars').replaceChildren();
  for (const [index, key] of variables($('original').value).entries()) {
    const value = Object.hasOwn(currentVars, key) ? currentVars[key] : '';
    const label = node('label', key + (typeof value === 'string' ? '' : ' (JSON)'));
    const input = node('textarea');
    input.id = 'var-' + index;
    label.htmlFor = input.id;
    input.dataset.key = key;
    input.dataset.json = String(typeof value !== 'string');
    input.value = typeof value === 'string' ? value : JSON.stringify(value);
    $('caseVars').append(label, input);
  }
  const check = row?.check ?? { equals: '' };
  const first = Object.keys(check)[0];
  const rule =
    Object.keys(check).length === 1 && ['includes', 'equals', 'jsonValues'].includes(first)
      ? first
      : 'custom';
  $('rule').value = rule;
  $('ruleValue').value =
    rule === 'custom'
      ? JSON.stringify(check, null, 2)
      : rule === 'equals'
        ? check.equals
        : rule === 'includes'
          ? check.includes.join('\n')
          : JSON.stringify(check.jsonValues, null, 2);
  $('caseError').textContent = '';
  $('caseEdit').showModal();
}
function applyCases(rows) {
  $('cases').value = JSON.stringify(rows, null, 2);
  resetAnswers();
  renderCases();
}
$('saveCase').onclick = () => {
  try {
    const check = $('rule').value;
    const input = $('ruleValue').value;
    const v = Object.fromEntries(
      [...$('caseVars').querySelectorAll('textarea')].map((field) => [
        field.dataset.key,
        field.dataset.json === 'true' ? JSON.parse(field.value) : field.value,
      ]),
    );
    const name = $('caseName').value.trim();
    if (!name || rowsForEdit.some((x, i) => i !== editing && x.name === name))
      throw Error(tr('Choose a unique name.', '请填写不重复的名称。'));
    const rules =
      check === 'custom'
        ? JSON.parse(input)
        : {
            [check]:
              check === 'equals'
                ? input
                : check === 'includes'
                  ? input.split(/\r?\n/).filter(Boolean)
                  : JSON.parse(input),
          };
    validateChecks(rules);
    const row = {
      ...rowsForEdit[editing],
      name,
      split: $('caseSplit').value,
      vars: { ...currentVars, ...v },
      check: rules,
    };
    const next = [...rowsForEdit];
    if (editing < 0) next.push(row);
    else next[editing] = row;
    if (next.length > 100) throw Error('100 cases maximum.');
    applyCases(next);
    $('caseEdit').close();
  } catch (e) {
    $('caseError').textContent =
      e instanceof SyntaxError ? tr('Check JSON syntax.', '请检查 JSON。') : e.message;
  }
};
function sourceRows() {
  const parsed = JSON.parse($('cases').value);
  if (
    !Array.isArray(parsed) ||
    parsed.length > 100 ||
    parsed.some((row) => !row || typeof row !== 'object')
  )
    throw Error('Expected a JSON array of up to 100 cases.');
  return parsed;
}
function renderCases() {
  const box = $('caseCards'),
    note = $('estimate');
  note.className = '';
  box.replaceChildren();
  const rounds = Number($('rounds').value),
    repeats = Number($('repeats').value);
  $('planCommand').textContent =
    'node cli.js optimize suite.json --rounds ' + rounds + ' --repeats ' + repeats;
  try {
    const rows = sourceRows();
    if ($('cases').hidden) {
      for (const [i, item] of rows.entries()) {
        const line = node('div', '');
        line.className = 'caseLine';
        const edit = node('button', tr('Edit', '编辑')),
          remove = node('button', tr('Remove', '移除'));
        edit.onclick = () => editCase(rows, i);
        remove.onclick = () => {
          applyCases(rows.filter((_, j) => j !== i));
          const undo = node('button', tr('Undo removal', '撤销移除'));
          const value = $('cases').value;
          undo.onclick = () => {
            if ($('cases').value === value) applyCases(rows);
          };
          box.append(undo);
        };
        line.append(
          node('span', item.split),
          node('b', item.name),
          node('small', Object.keys(item.check || {}).join(' + ')),
          edit,
          remove,
        );
        box.append(line);
      }
    }
    if (!rows.length) {
      note.textContent = tr(
        'Add your first case to estimate the run.',
        '添加第一个用例后即可预估请求次数。',
      );
      return;
    }
    const data = suite();
    const limit = estimatedCalls(data, rounds, repeats);
    const { overlaps, holdout } = checkSplit(data);
    note.textContent =
      tr('Train ', '训练 ') +
      (rows.length - holdout) +
      tr(' · Holdout ', ' · 保留 ') +
      holdout +
      tr(' · Up to ', ' · 最多 ') +
      limit +
      tr(' requests before retries', ' 次请求（不含重试）');
    if (overlaps.length) {
      note.className = 'warning';
      note.textContent += tr(' · Overlapping inputs: ', ' · 输入重复：') + overlaps.join(', ');
    }
  } catch (error) {
    note.className = 'warning';
    note.textContent =
      error instanceof SyntaxError ? tr('Invalid case JSON.', '用例 JSON 无效。') : error.message;
  }
}
$('toggleCases').onclick = () => {
  $('cases').hidden = !$('cases').hidden;
  $('toggleCases').textContent = $('cases').hidden
    ? tr('Edit JSON', '编辑 JSON')
    : tr('Show cases', '显示用例');
  renderCases();
};
$('addCase').onclick = () => {
  try {
    editCase(sourceRows(), -1);
  } catch {
    notice(tr('Fix the JSON first.', '请先修复 JSON。'));
  }
};
$('rounds').oninput = $('repeats').oninput = renderCases;
$('template').onclick = () => {
  template();
  renderCases();
};
