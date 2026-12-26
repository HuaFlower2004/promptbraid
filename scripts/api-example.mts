import { examples, checkSplit, grade } from 'promptbraid';
import { optimize } from 'promptbraid/node';
const suite = examples['triage.json'];
console.log(checkSplit(suite), grade('{"ok":true}', { jsonKeys: ['ok'] }));
const run = await optimize(suite, async () => '{"label":"other"}');
console.log(run.selected, run.holdout.comparison);
