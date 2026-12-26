export type Request = Record<string, unknown>;
export type Path = (string | number)[];
export type Diff = { path: Path; reason: 'keys' | 'shape' | 'length' | 'value' };
export type Stats = { sizes: number[]; percent: number; common: number; changed: Diff | null };
export type Analysis = Stats & {
  skipped: number;
  warnings: string[];
  candidate: {
    kind: 'lines' | 'tools' | 'keys';
    path: Path;
    gain: number;
    requests: Request[];
    stats: Stats;
  } | null;
};
export interface Report {
  format: 'prefixray/v1';
  unit: string;
  count: number;
  sizes: number[];
  common: number;
  percent: number;
  first: string | null;
  reason: string | null;
  excludedKeys: number;
  warnings: string[];
  candidate: { kind: string; path: string; common: number; gain: number } | null;
}
export const fields: string[];
export const examples: Record<string, Request[]>;
export function at(item: Request, path: Path): unknown;
export function parseRequests(text: string): Request[];
export function project(request: Request): Request;
export function commonLength(strings: string[]): number;
export function difference(values: unknown[], path?: Path): Diff | null;
export function analyze(requests: Request[]): Analysis;
export function pointer(path: Path, mask?: boolean): string;
export function report(result: Analysis): Report;
export type Settings = {
  ttl: number;
  capacity: number;
  block: number;
  minimum: number;
  spacing: number;
};
export type Reading = { read: number; total: number; source: 'chat' | 'responses' | 'messages' };
export interface Trace {
  rows: {
    id: number;
    at: number;
    request: Request;
    body: Request;
    serialized: string;
    size: number;
    group: number;
    implicit: boolean;
    actual: Reading | null;
    hasUsage: boolean;
  }[];
  groups: number;
  clock: 'recorded' | 'synthetic';
  spacing: number;
  bytes: number;
}
export interface TraceResult {
  format: 'prefixray/trace-v1';
  clock: Trace['clock'];
  settings: Settings;
  count: number;
  groups: number;
  excluded: number;
  simulation: {
    eligible: number;
    bytes: number;
    reusableBytes: number;
    share: number | null;
    hits: number;
    evictions: number;
    expired: number;
    indexNodes: number;
    reasons: Record<string, number>;
  };
  measured: {
    provided: number;
    invalid: number;
    withReads: number;
    inputTokens: number;
    readTokens: number;
    share: number | null;
  };
  changes: { path: string; count: number; tailBytes: number }[];
  outcomes: {
    row: number;
    at_ms: number;
    group: number;
    bytes: number;
    source: number | null;
    shared: number;
    credited: number;
    reason: string;
    path: string | null;
    actual: Reading | null;
  }[];
}
export const traceOptions: Settings;
export function configuration(input?: Partial<Settings>): Settings;
export function observedUsage(usage: unknown): Reading | null;
export function prepareTrace(inputs: Request[], spacing?: number): Trace;
export function replayTrace(trace: Trace, input?: Partial<Settings>): TraceResult;
export function scenarioGrid(
  trace: Trace,
  options?: Partial<Settings>,
): {
  name: string;
  settings: Settings;
  share: number | null;
  reusableBytes: number;
  hits: number;
}[];
export function demoTrace(): Request[];
