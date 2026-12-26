import { tool, str, pick, obj, list, int } from './schema.mjs';
import {
  rewrite,
  diagnostics,
  validateSuite,
  compare,
  checkSplit,
  estimatedCalls,
} from '../src/core.js';
const suite = obj(
  'PromptBraid suite containing prompt, optional candidate, and cases with name, vars, split and check.',
);
const answers = list(
  { anyOf: [str('Saved answer', 100000, 0), { type: 'null' }] },
  1,
  100,
  'Case-order outputs. Use null for an unanswered case.',
);
export const tools = [
  tool(
    'rewrite_prompt',
    'Return an offline, editable prompt rewrite, preserving template variables. Does not call a model.',
    {
      prompt: str('Template or task to refine.', 40000),
      type: pick(
        ['auto', 'general', 'coding', 'extraction', 'summary', 'translation', 'review'],
        'Task playbook. Default is auto.',
      ),
      format: str('Output requirements.', 4000),
      fallback: str('How to handle missing evidence.', 2000),
      language: pick(['en', 'zh'], 'Language of new guidance.'),
    },
    ['prompt'],
    ({ prompt, ...settings }) => ({
      ...rewrite(prompt, settings),
      diagnostics: diagnostics(prompt),
    }),
    'Supply a template with consistent variables.',
  ),
  tool(
    'plan_experiment',
    'Check for duplicate training and holdout inputs and estimate the maximum model calls before retries. Never invokes a provider.',
    {
      suite,
      rounds: int(0, 5, 'Revision rounds.'),
      repeats: int(1, 5, 'Repetitions per input.'),
    },
    ['suite'],
    ({ suite, rounds = 0, repeats = 1 }) => {
      const split = checkSplit(validateSuite(suite));
      return {
        upperBound: estimatedCalls(suite, rounds, repeats),
        holdout: split.holdout,
        overlapCount: split.overlaps.length,
        ready: !!split.holdout && !split.overlaps.length,
      };
    },
  ),
  tool(
    'compare_answers',
    'Grade paired answers with the supplied deterministic checks and summarize regressions. Outputs are not echoed.',
    { suite, before: answers, after: answers },
    ['suite', 'before', 'after'],
    ({ suite, before, after }) => {
      const test = validateSuite(suite).cases;
      return compare(test, before, after);
    },
  ),
];
