import type { Suite, Pairs } from './index.js';
export type Complete = ((
  prompt: string,
) => Promise<
  string | { answer: string; ms?: number; inputTokens?: number; outputTokens?: number }
>) & { identity?: { model: string; endpoint: string } };
export type Evaluation = { name: string; pass: boolean; failed: string[]; failedRuns: number };
export interface Report {
  format: 'promptbraid/v1';
  calls: number;
  repeats: number;
  execution: {
    attempts: number;
    started: number;
    successful: number;
    reused: number;
    fingerprint: string;
    model: string | null;
    p50Ms: number | null;
    p95Ms: number | null;
    timed: number;
    withUsage: number;
    inputTokens: number | null;
    outputTokens: number | null;
  };
  variants: {
    id: string;
    bytes: number;
    passed: number;
    total: number;
    regressions: string[];
    cases: Evaluation[];
  }[];
  rejected: string[];
  selected: string;
  prompt: string;
  verdict: 'keep-baseline' | 'unverified' | 'regression' | 'review';
  holdout: {
    total: number;
    before: number;
    after: number;
    regressions: string[];
    comparison: Pairs;
    baseline: Evaluation[];
    selected: Evaluation[];
  };
}
export function endpointClient(
  endpoint: string,
  model: string,
  key?: string,
  options?: { timeout?: number },
): Complete;
export function optimize(
  suite: Suite,
  complete: Complete,
  options?: {
    rounds?: number;
    repeats?: number;
    budget?: number;
    concurrency?: number;
    checkpoint?: string;
    resume?: boolean;
    retries?: number;
  },
): Promise<Report>;
