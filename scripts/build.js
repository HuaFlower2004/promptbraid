import { decorate } from '../src/decorate.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { examples } from '../src/core.js';
import { optimize } from '../src/optimize.js';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const read = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
mkdirSync('docs', { recursive: true });
mkdirSync('examples', { recursive: true });
const code = ['core', 'app']
  .map((name) => read('src/' + name + '.js').replace(/^export /gm, ''))
  .join('\n')
  .replace('/* case editor */', () => read('src/editor.js'));
const page = read('src/page.html')
  .replace('/* css */', () => read('src/style.css'))
  .replace('/* js */', () => code.replace(/<\/script/gi, '<\\/script'));
writeFileSync('docs/index.html', decorate(page));
// Deterministic mock fixture, not an observed quality benchmark.
const sample = await optimize(
  examples['triage.json'],
  async (prompt) => {
    if (prompt.startsWith('Improve'))
      return JSON.stringify({
        prompt:
          'Return JSON with one "label" key. Use billing for payments, bug for errors, other for unclear requests.\n{{ticket}}',
      });
    const label = /charged|refund/.test(prompt)
      ? 'billing'
      : /crash/.test(prompt)
        ? 'bug'
        : 'other';
    return prompt.startsWith('Classify') ? label : JSON.stringify({ label });
  },
  { rounds: 1, budget: 14 },
);
writeFileSync(
  'examples/sample-report.json',
  JSON.stringify({ ...sample, synthetic: true }, null, 2) + '\n',
);
for (const [file, value] of Object.entries(examples))
  writeFileSync(
    'examples/' + file,
    typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n',
  );
