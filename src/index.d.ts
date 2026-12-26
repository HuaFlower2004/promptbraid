export type Task = 'general' | 'coding' | 'review' | 'translation' | 'summary' | 'extraction';
export type Vars = Record<string, unknown>;
export type RewriteSettings = {
  type?: Task | 'auto';
  format?: string;
  fallback?: string;
  guidance?: boolean;
  moveInput?: boolean;
  dedupe?: boolean;
  language?: 'zh' | 'en';
};
export type PathRule = {
  path: string;
  type?: 'string' | 'number' | 'boolean' | 'array' | 'object' | 'integer' | 'null';
  oneOf?: unknown[];
  equals?: unknown;
  min?: number;
  max?: number;
  length?: number;
  exists?: boolean;
};
export type Check = {
  includes?: string[];
  excludes?: string[];
  equals?: string;
  maxChars?: number;
  jsonKeys?: string[];
  exactKeys?: string[];
  jsonValues?: Vars;
  paths?: PathRule[];
};
export type Case = { name: string; vars: Vars; split: 'train' | 'holdout'; check: Check };
export type Suite = {
  title?: string;
  prompt: string;
  candidate?: string;
  settings?: RewriteSettings;
  cases: Case[];
};
export type Grade = { pass: boolean | null; failed: string[] };
export type Result = Grade & { name: string; split: Case['split'] };
export type Stats = { results: Result[]; passed: number; missing: number; total: number };
export type Pairs = {
  wins: number;
  losses: number;
  ties: number;
  pending: number;
  paired: number;
  deltaPoints: number | null;
  exactP: number | null;
};
export const examples: {
  'triage.json': Suite;
  'answers.json': { before: string[]; after: string[] };
};
export const playbooks: Record<Task, string[]>;
export function variables(text: string): string[];
export function fill(text: string, vars: Vars): string;
export function diagnostics(text: string): {
  chars: number;
  bytes: number;
  variables: string[];
  flags: string[];
};
export function taskType(text: string): Task;
export function rewrite(
  prompt: string,
  settings?: RewriteSettings,
): { text: string; type: Task; removed: number; moved: number };
export function grade(answer: string | null, check: Check): Grade;
export function validateCandidate(original: string, text: string): string;
export function validateSuite(suite: unknown): Suite;
export function tally(cases: Case[], outputs: (string | null)[]): Stats;
export function paired(
  a: Pick<Result, 'name' | 'pass'>[],
  b: Pick<Result, 'name' | 'pass'>[],
): Pairs;
export function checkSplit(suite: Suite): { overlaps: string[]; holdout: number };
export function compare(
  cases: Case[],
  before: (string | null)[],
  after: (string | null)[],
): { a: Stats; b: Stats; wins: string[]; regressions: string[]; complete: boolean; paired: Pairs };
export function estimatedCalls(suite: Suite, rounds?: number, repeats?: number): number;
