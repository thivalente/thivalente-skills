// Quality gates at stage closure (H-006).
// Evidence is produced here, by the package executor running the configured command at the current revision.
// A receipt written by an agent is never evidence: gates are always run at closure, never read from a file.
// No signing: a receipt proves what this process observed, not who may later edit a copy of it.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { runTest, readReport, REPORT_FORMATS } from './test-run.mjs';

export const STATEMENT_TYPE = 'https://in-toto.io/Statement/v1';
export const PREDICATE_TYPE = 'https://in-toto.io/attestation/test-result/v0.1';
// Stage that must always prove its gate or record a grounded N/A (no interaction impact).
export const E2E_STAGE = 'e2e';

const nonempty = value => typeof value === 'string' && !!value.trim();
const sha256 = content => createHash('sha256').update(content).digest('hex');
const stable = value => Array.isArray(value) ? value.map(stable)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
const canonical = value => JSON.stringify(stable(value));
const WAIVER = /waiv/i;

export function hasWaiver(value) {
  if (Array.isArray(value)) return value.some(hasWaiver);
  if (value && typeof value === 'object') return Object.entries(value).some(([key, item]) => WAIVER.test(key) || hasWaiver(item));
  return false;
}

// Every gate ends: without `timeout_ms` it gets DEFAULT_GATE_TIMEOUT_MS. It runs contained and is checked for processes and listening
// ports left behind (H-011, see test-run.mjs); a leftover fails the gate and is recorded in the receipt (`harness.cleanup`).
export const DEFAULT_GATE_TIMEOUT_MS = 30 * 60 * 1000;

// Config shape (`develop.gates` of the project): { <stage>: [ { name, command, args?, timeout_ms?, report?: {format, path}, expect?: {min_tests?, names?}, max_skipped? } ] }
// A gate cannot be waived: any key containing "waiv" invalidates the whole configuration.
export function validateGateConfig(config) {
  if (config == null) return {};
  if (typeof config !== 'object' || Array.isArray(config)) throw new Error('develop.gates must map stages to gate lists.');
  if (hasWaiver(config)) throw new Error('A gate cannot be waived; remove the waiver from develop.gates.');
  const out = {};
  for (const [stage, gates] of Object.entries(config)) {
    if (!Array.isArray(gates)) throw new Error(`develop.gates.${stage} must be a list.`);
    const names = new Set();
    out[stage] = gates.map(gate => {
      if (!nonempty(gate?.name) || !nonempty(gate.command)) throw new Error(`Gate in ${stage} needs a name and a command.`);
      if (names.has(gate.name)) throw new Error(`Duplicated gate ${gate.name} in ${stage}.`);
      names.add(gate.name);
      if (gate.args != null && (!Array.isArray(gate.args) || gate.args.some(arg => typeof arg !== 'string'))) throw new Error(`Gate ${gate.name}: args must be strings.`);
      if (gate.report != null && (!REPORT_FORMATS.includes(gate.report.format) || !nonempty(gate.report.path) || isAbsolute(gate.report.path)))
        throw new Error(`Gate ${gate.name}: report needs a format (${REPORT_FORMATS.join('|')}) and a relative path.`);
      if (gate.timeout_ms != null && !(Number.isInteger(gate.timeout_ms) && gate.timeout_ms > 0)) throw new Error(`Gate ${gate.name}: timeout_ms must be a positive integer.`);
      if (gate.max_skipped != null && !(Number.isInteger(gate.max_skipped) && gate.max_skipped >= 0)) throw new Error(`Gate ${gate.name}: max_skipped must be a non-negative integer.`);
      if (gate.expect?.min_tests === 0 && gate.expect?.names?.length) throw new Error(`Gate ${gate.name}: required names need min_tests >= 1.`);
      return gate;
    });
  }
  return out;
}

// Gate configuration of a project: `develop.gates` in `.agents/project.json` (project-owned, never taken from a close request).
export function loadGateConfig(projectRoot) {
  const file = join(projectRoot, '.agents', 'project.json');
  if (!existsSync(file)) throw new Error('Project configuration .agents/project.json not found.');
  const gates = JSON.parse(readFileSync(file, 'utf8'))?.develop?.gates;
  if (gates == null) throw new Error('develop.gates is not configured; stages cannot close with verified gates.');
  return validateGateConfig(gates);
}

const defaultGit = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });

// Revision under test: HEAD plus the content hash of each change in `pending` (the paths the closure itself publishes).
// Any other change, tracked or untracked and not ignored by Git, makes the tree dirty, because it could influence the
// tests without being part of what is published. Only `transient` paths (the gates' own report files) are excluded.
export function currentRevision(cwd, { git = defaultGit, pending = [], transient = [] } = {}) {
  const commit = git(cwd, ['rev-parse', 'HEAD']).trim();
  const changed = git(cwd, ['status', '--porcelain', '--untracked-files=all', '-z']).split('\0').filter(Boolean).map(line => line.slice(3))
    .filter(path => !transient.includes(path));
  const dirty = changed.filter(path => !pending.includes(path));
  const inputs = Object.fromEntries(changed.filter(path => pending.includes(path)).sort().map(path => {
    let content; try { content = readFileSync(resolve(cwd, path)); } catch { content = null; }
    return [path, content == null ? null : sha256(content)];
  }));
  return { commit, dirty, inputs };
}

function testNames(gate, report) {
  if (!gate.report || !report) return {};
  const summary = readReport({ format: gate.report.format, text: report })?.summary;
  if (!summary?.cases) return {};
  const by = status => summary.cases.filter(item => item.status === status).map(item => item.name);
  return { passedTests: by('passed'), failedTests: by('failed'), skippedTests: by('skipped') };
}

// Run every gate required for the closing stages. Returns {ok, receipts, failures, not_applicable}.
// Every closing stage must be declared in the configuration; an explicit empty list means the project requires no gate there.
// e2e with an empty list is N/A only when `visualNotApplicable` (the checkpoint's visual N/A, recorded and approved before
// Ready, not at closure) is true and the request gives a reason; otherwise it blocks.
export async function enforceGates({ stages, config, cwd, notApplicable, visualNotApplicable = false, git = defaultGit, run = runTest, executor, env, signal, pending = [], now = () => new Date().toISOString() } = {}) {
  const gates = validateGateConfig(config);
  const receipts = [];
  const failures = [];
  const fail = (stage, gate, reason, extra = {}) => failures.push({ stage, gate, reason, ...extra });
  const undeclared = stages.filter(stage => !Array.isArray(gates[stage]));
  if (undeclared.length) return { ok: false, receipts, failures: undeclared.map(stage => ({ stage, gate: null, reason: 'gates_not_declared' })) };
  const toRun = stages.flatMap(stage => gates[stage]);
  const transient = toRun.filter(gate => gate.report).map(gate => gate.report.path);
  const before = toRun.length ? currentRevision(cwd, { git, pending, transient }) : { commit: null, dirty: [], inputs: {} };
  if (before.dirty.length) return { ok: false, receipts, failures: [{ stage: null, gate: null, reason: 'dirty_worktree', paths: before.dirty }] };
  let applied = null;
  for (const stage of stages) {
    const list = gates[stage];
    if (stage === E2E_STAGE && !list.length) {
      if (!visualNotApplicable || !nonempty(notApplicable?.reason)) fail(stage, null, 'e2e_gate_missing');
      else applied = { stage, reason: notApplicable.reason, evidence: notApplicable.evidence ?? [] };
      continue;
    }
    if (stage === E2E_STAGE && notApplicable) fail(stage, null, 'not_applicable_with_configured_gate');
    for (const gate of list) {
      const reportPath = gate.report ? resolve(cwd, gate.report.path) : null;
      const expect = { ...(gate.expect ?? {}), max_skipped: gate.max_skipped ?? 0 };
      const startedOn = now();
      const outcome = await run({ command: gate.command, args: gate.args ?? [], cwd, env, expect, timeoutMs: gate.timeout_ms ?? DEFAULT_GATE_TIMEOUT_MS, signal, executor,
        ...(reportPath ? { report: { format: gate.report.format, path: reportPath } } : {}) });
      let reportText = null;
      if (reportPath) { try { reportText = readFileSync(reportPath, 'utf8'); } catch { reportText = null; } }
      const after = currentRevision(cwd, { git, pending, transient });
      const moved = after.commit !== before.commit || after.dirty.length > 0 || canonical(after.inputs) !== canonical(before.inputs);
      const passed = outcome.result === 'passed' && !moved;
      const receipt = {
        _type: STATEMENT_TYPE,
        subject: [{ name: 'revision', digest: { gitCommit: before.commit } }, ...Object.entries(before.inputs).map(([path, digest]) => ({ name: path, digest: { sha256: digest } }))],
        predicateType: PREDICATE_TYPE,
        predicate: {
          result: passed ? 'PASSED' : 'FAILED',
          configuration: [{ name: `gate:${stage}:${gate.name}`, digest: { sha256: sha256(canonical(gate)) } }],
          ...testNames(gate, reportText),
        },
        harness: {
          produced_by: 'harness-executor', stage, gate: gate.name, verdict: outcome.result, reason: moved ? 'revision_changed' : outcome.reason ?? null,
          tests: outcome.tests ?? null, exit_code: outcome.exitCode ?? null, started_at: startedOn, ended_at: now(),
          ...(outcome.ran ? { ran: outcome.ran } : {}), ...(outcome.cleanup ? { cleanup: outcome.cleanup } : {}),
          ...(reportPath ? { report: { format: gate.report.format, path: gate.report.path, sha256: reportText == null ? null : sha256(reportText) } } : {}),
        },
      };
      receipts.push(receipt);
      if (!passed) fail(stage, gate.name, moved ? 'revision_changed' : outcome.reason ?? outcome.result, { verdict: outcome.result });
    }
  }
  return { ok: failures.length === 0, commit: before.commit, inputs: before.inputs, receipts, failures, not_applicable: applied };
}
