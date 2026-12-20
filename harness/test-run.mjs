// Test-run evaluation: verdict by count, required names, timeout and cancellation.
// Decides the result of ONE run only. Does NOT store a receipt, hash inputs, or check validity:
// the consumer (`uc-evidence.mjs` of the project) owns baseline, scope, inputs, tool versions and receipt location,
// and writes those fields on the same `gate-<name>.json` receipt.
// No dependencies; the process executor (`executor.mjs`) is injectable and defaults to the package one.
import { readFileSync, rmSync, statSync } from 'node:fs';

export const RESULTS = ['passed', 'failed', 'timeout', 'cancelled', 'pending', 'no_tests', 'invalid_report', 'environment_changed'];
export const REPORT_FORMATS = ['junit', 'trx'];

// node --test format: TAP ("# tests N") or spec reporter summary ("ℹ tests N").
// Only the final summary counts: uses the LAST "tests N" occurrence; earlier lines are ignored.
export function parseNodeTest(output) {
  const matches = [...output.matchAll(/^(?:#|ℹ)\s+tests\s+(\d+)/gm)];
  if (!matches.length) return { tests: null };
  const last = matches.at(-1);
  const tail = output.slice(last.index);
  const field = name => {
    const match = new RegExp(`^(?:#|ℹ)\\s+${name}\\s+(\\d+)`, 'm').exec(tail);
    return match ? Number(match[1]) : null;
  };
  return { tests: Number(last[1]), failed: field('fail') ?? 0, skipped: (field('skipped') ?? 0) + (field('todo') ?? 0) };
}

// Native structured reports from the tools. Formats: 'junit' (Vitest, Playwright, node --test and any JUnit XML emitter)
// and 'trx' (native to dotnet test; the dotnet junit logger is third-party). Both return {tests, failed, skipped, cases:[{name, status}]},
// status passed|failed|skipped. Counts come from the cases read, never from summary attributes the report declares.
// Exact test title = testcase `name` attribute (junit) or UnitTestResult `testName` (trx); classname is not included.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = value => value.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, named) =>
  named ? ENTITIES[named.toLowerCase()] : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)));

// Minimal left-to-right tokenizer: '<testcase>' inside CDATA or a comment never becomes an element.
// onOpen(local, attrs), onClose(local); throws Error on malformed or unbalanced XML.
function walkXml(text, onOpen, onClose) {
  const token = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)(?:[\w.-]+:)?([\w.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
  const attribute = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  const stack = [];
  for (let at = text.indexOf('<'); at !== -1; at = text.indexOf('<', token.lastIndex)) {
    token.lastIndex = at;
    const m = token.exec(text);
    if (!m) throw new Error('xml_malformed');
    const [, closing, local, raw, selfClosing] = m;
    if (local === undefined) continue; // comment, CDATA, instruction or DOCTYPE
    if (closing) {
      if (stack.pop() !== local) throw new Error('xml_malformed');
      onClose(local);
      continue;
    }
    const attrs = {};
    for (const a of raw.matchAll(attribute)) attrs[a[1]] = decode(a[2] ?? a[3]);
    onOpen(local, attrs);
    if (selfClosing) onClose(local); else stack.push(local);
  }
  if (stack.length) throw new Error('xml_malformed');
}

const summarize = cases => ({
  tests: cases.length,
  failed: cases.filter(c => c.status === 'failed').length,
  skipped: cases.filter(c => c.status === 'skipped').length,
  cases,
});

export function parseJUnit(xml) {
  const cases = [];
  let current = null;
  let root = null;
  walkXml(xml, (local, attrs) => {
    root ??= local;
    if (local === 'testcase') {
      if (current) throw new Error('nested_testcase'); // fail-closed: nested would hide a later failure
      cases.push(current = { name: attrs.name ?? '', status: 'passed' });
    }
    else if (current && (local === 'failure' || local === 'error')) current.status = 'failed';
    else if (current && local === 'skipped' && current.status === 'passed') current.status = 'skipped';
  }, local => { if (local === 'testcase') current = null; });
  if (root !== 'testsuites' && root !== 'testsuite') throw new Error('not_junit');
  return summarize(cases);
}

// TRX: outcome Passed passes; NotExecuted is skipped; any other (Failed, Error, Timeout, Aborted, Inconclusive...) fails.
// Results inside InnerResults (data-driven test aggregates) are not recounted.
export function parseTrx(xml) {
  const cases = [];
  let root = null;
  let inner = 0;
  walkXml(xml, (local, attrs) => {
    root ??= local;
    if (local === 'InnerResults') inner++;
    else if (local === 'UnitTestResult' && !inner)
      cases.push({ name: attrs.testName ?? '', status: attrs.outcome === 'Passed' ? 'passed' : attrs.outcome === 'NotExecuted' ? 'skipped' : 'failed' });
  }, local => { if (local === 'InnerResults') inner--; });
  if (root !== 'TestRun') throw new Error('not_trx');
  return summarize(cases);
}

const REPORT_PARSERS = { junit: parseJUnit, trx: parseTrx };

// Read the observed report ({format, text}). Missing, empty or unreadable text never passes: returns {invalid: reason}.
export function readReport({ format, text } = {}) {
  const parser = REPORT_PARSERS[format];
  if (!parser) return { invalid: 'report_format_unknown' };
  if (text === undefined) return { invalid: 'report_unreadable' };
  if (typeof text !== 'string') return { invalid: 'report_missing' };
  const body = text.replace(/^﻿/, '');
  if (!body.trim()) return { invalid: 'report_empty' };
  try { return { summary: parser(body) }; } catch { return { invalid: 'report_unreadable' }; }
}

// parse may be a function (stdout, stderr) => number | {tests, failed}, or a regex with one numeric group.
function countTests(parse, stdout, stderr) {
  const text = `${stdout ?? ''}\n${stderr ?? ''}`;
  let parsed;
  if (parse instanceof RegExp) {
    const match = parse.exec(text);
    parsed = { tests: match ? Number(match[1]) : null };
  } else if (typeof parse === 'function') parsed = parse(stdout ?? '', stderr ?? '');
  else parsed = parseNodeTest(text);
  if (typeof parsed === 'number') parsed = { tests: parsed };
  const tests = Number.isFinite(parsed?.tests) ? parsed.tests : null;
  return { tests, failed: parsed?.failed ?? 0, skipped: parsed?.skipped ?? 0 };
}

// A required name counts only if it is the EXACT title of a passed test (ok / ✔), never on failure
// and never with a "# SKIP" or "# TODO" directive (skipped is not passed).
export function passedNames(output, names) {
  const titles = output.split(/\r?\n/).map(l => l.trim()).flatMap(l => {
    const m = /^ok\s+\d+\s+-\s+(.*?)(?:\s+#\s*(.*))?$/.exec(l) ?? /^✔\s+(.*?)(?:\s+\([\d.]+ms\))?(?:\s+#\s*(.*))?$/.exec(l);
    return m && !/^(skip|todo)\b/i.test(m[2] ?? '') ? [m[1]] : [];
  });
  return names.filter(name => titles.includes(name));
}

// Name passed in the report: at least one case with that name passed and none with the same name failed.
export function reportPassedNames(summary, names) {
  return names.filter(name => {
    const same = summary.cases.filter(c => c.name === name);
    return same.some(c => c.status === 'passed') && !same.some(c => c.status === 'failed');
  });
}

// expect.min_tests: default 1 (exit 0 with zero tests is not a pass). `0` declares a validation gate without a count
// (validator, preflight): the count is no longer required, but failure, timeout and cancellation still apply.
// Required names exist only with a count (min_tests >= 1).
// `report` ({format, text}; text null if the file does not exist) switches the source of counts and titles: instead of stdout, the tool's
// structured report is used. The rest (min_tests, exact names, skipped does not pass, failure fails) is identical for every format.
export function evaluate({ status, exitCode, stdout = '', stderr = '', expect = {}, report }) {
  if (status === 'timeout') return { result: 'timeout', tests: null };
  if (status === 'cancelled') return { result: 'cancelled', tests: null };
  if (status === 'spawn_error') return { result: 'failed', tests: null, reason: 'spawn_error' };
  const min = expect.min_tests ?? 1;
  const read = report ? readReport(report) : null;
  const count = () => read ? (read.summary ?? { tests: null }) : countTests(expect.parse, stdout, stderr);
  if (exitCode !== 0) return { result: 'failed', tests: min === 0 ? null : count().tests, reason: 'exit_code' };
  if (min === 0) return { result: 'passed', tests: null };
  if (read?.invalid) return { result: 'invalid_report', tests: null, reason: read.invalid };
  const { tests, failed, skipped } = count();
  if (failed > 0) return { result: 'failed', tests, reason: 'failed_tests' };
  // Optional skip ceiling (gate enforcement passes 0 unless the project allows skips): above it the run fails.
  if (Number.isInteger(expect.max_skipped) && (skipped ?? 0) > expect.max_skipped) return { result: 'failed', tests, reason: 'skipped_tests', skipped };
  const executed = tests === null ? null : tests - skipped;
  if (executed === null || executed < min)
    return { result: 'no_tests', tests: executed, reason: executed === null ? 'count_unreadable' : 'below_min_tests' };
  const wanted = expect.names ?? [];
  const found = read ? reportPassedNames(read.summary, wanted) : passedNames(`${stdout}\n${stderr}`, wanted);
  const missing = wanted.filter(n => !found.includes(n));
  if (missing.length) return { result: 'no_tests', tests: executed, reason: 'required_test_missing', missing };
  return { result: 'passed', tests: executed };
}

// Run the command (no shell) with timeout/cancellation and evaluate. Returns the verdict plus the observed raw output.
// `executor` is the package runProcess (the caller passes the verified version); `onOutput({stream, chunk})` mirrors output.
// `report` = {format, path}: ABSOLUTE path the project command writes (the consumer validates it is relative and inside the repository).
// The file is deleted before the run; whatever exists afterwards was created by it. The text read is evaluated and the path returned in `report`.
// Missing => null (report_missing). Directory, unreadable or over the cap => undefined (report_unreadable). Never throws.
function readReportFile(path, maxBytes) {
  let st;
  try { st = statSync(path); } catch { return null; }
  if (!st.isFile() || st.size > maxBytes) return undefined;
  try { return readFileSync(path, 'utf8'); } catch { return undefined; }
}

// Cleanup (H-011): the command runs contained (`contain`, default on: Windows job / POSIX process group; see executor.mjs) and
// listening TCP ports are read before and after (`ports`, default on). A process of the run that survived the kill, or a new listener
// born during the run that descends from it or is an orphan, fails the run (`process_leftover`, `port_leftover`) whatever the tests
// said; the original verdict stays in `ran` and the details in `cleanup`. Listeners of other processes are never touched.
export async function runTest({ command, args = [], cwd = process.cwd(), env, expect = {}, timeoutMs, signal, onOutput, maxOutputBytes = 64 * 1024 * 1024, executor, report, contain = true, ports = true } = {}) {
  const tools = executor && !ports ? null : await import('./executor.mjs');
  const run = executor ?? tools.runProcess;
  const startedAtMs = Date.now();
  if (report) {
    try { rmSync(report.path, { force: true }); } catch (error) {
      return { result: 'invalid_report', tests: null, reason: 'report_not_removable', error: String(error?.message ?? error), exitCode: null, signal: null, stdout: '', stderr: '', startedAtMs, endedAtMs: Date.now() };
    }
  }
  const listenersBefore = ports ? await tools.listListeners() : null;
  let observed;
  try {
    observed = await run({ command, args, cwd, env, timeoutMs, signal, onOutput, maxOutputBytes, contain });
  } catch (error) {
    return { result: 'failed', tests: null, reason: 'executor_error', error: String(error?.message ?? error), exitCode: null, signal: null, stdout: '', stderr: '', startedAtMs, endedAtMs: Date.now() };
  }
  const cleanup = {};
  if (observed.leftovers?.length) cleanup.process_leftover = observed.leftovers;
  if (ports) {
    const after = listenersBefore ? await tools.listListeners() : null;
    if (!after) cleanup.ports_checked = false;
    else {
      const strays = tools.strayListeners({ before: listenersBefore, after, table: await tools.processTable(), sinceMs: observed.startedAtMs ?? startedAtMs,
        ours: [observed.pid, ...(observed.tree ?? []).map(p => p.pid)] });
      if (strays.length) cleanup.port_leftover = strays;
    }
  }
  const left = cleanup.process_leftover ? 'process_leftover' : cleanup.port_leftover ? 'port_leftover' : null;
  const observedReport = report ? { format: report.format, text: readReportFile(report.path, maxOutputBytes) } : undefined;
  const verdict = evaluate({ ...observed, expect, report: observedReport });
  return {
    ...verdict,
    ...(left ? { result: 'failed', reason: left, ran: verdict.result } : {}),
    ...(Object.keys(cleanup).length ? { cleanup } : {}),
    ...(observed.contained != null ? { contained: observed.contained } : {}),
    ...(report ? { report: { format: report.format, path: report.path } } : {}),
    exitCode: observed.exitCode ?? null,
    signal: observed.signal ?? null,
    stdout: observed.stdout ?? '',
    stderr: observed.stderr ?? '',
    startedAtMs: observed.startedAtMs ?? startedAtMs,
    endedAtMs: observed.endedAtMs ?? Date.now(),
    ...(observed.error ? { error: observed.error } : {}),
    ...(observed.detail ? { detail: observed.detail } : {}),
    ...(observed.shimPath ? { shimPath: observed.shimPath } : {}),
  };
}

// A diagnostic failure is RED only when the report ties the assertion to the
// exact test. Runner errors and other failures do not prove the behaviour.
export function inspectAssertionRed({ status, exitCode, report, test, expectedMessage } = {}) {
  if (status !== 'exited' || !Number.isInteger(exitCode) || exitCode === 0 || !test?.trim() || !expectedMessage?.trim() || !['junit', 'trx'].includes(report?.format) || typeof report.text !== 'string')
    return { valid: false, reason: 'execution_invalid' };
  const parsed = readReport(report);
  if (!parsed.summary || parsed.summary.tests !== 1 || parsed.summary.failed !== 1 || parsed.summary.skipped !== 0 || parsed.summary.cases[0]?.name !== test)
    return { valid: false, reason: 'test_mismatch' };
  if (report.format === 'trx') {
    const results = [...report.text.matchAll(/<(?:[\w.-]+:)?UnitTestResult\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?UnitTestResult\s*>/gi)];
    if (results.length !== 1) return { valid: false, reason: 'assertion_not_proven' };
    const messages = [...results[0][1].matchAll(/<(?:[\w.-]+:)?Message\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?Message\s*>/gi)];
    const stacks = [...results[0][1].matchAll(/<(?:[\w.-]+:)?StackTrace\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?StackTrace\s*>/gi)];
    const text = value => decode(value.replace(/^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/, '$1'));
    if (messages.length !== 1 || stacks.length !== 1) return { valid: false, reason: 'assertion_not_proven' };
    const message = text(messages[0][1]); const stack = text(stacks[0][1]);
    const xunit = /Xunit\.Sdk\.(?:Equal|NotEqual|True|False|Contains|DoesNotContain|Throws|Empty|NotEmpty|Single|Null|NotNull|Same|NotSame|Collection|InRange|NotInRange|Matches|DoesNotMatch|StartsWith|EndsWith|IsType|IsNotType|All)Exception\b/.test(`${message} ${stack}`) || /^Assert\.(?:Equal|NotEqual|True|False|Contains|DoesNotContain|Throws|Empty|NotEmpty|Single|Null|NotNull|Same|NotSame|Collection|InRange|NotInRange|Matches|DoesNotMatch|StartsWith|EndsWith|IsType|IsNotType|All)\(\) Failure\b/.test(message.trim());
    if (!message.includes(expectedMessage) || !xunit) return { valid: false, reason: 'assertion_not_proven' };
    return { valid: true, test, type: 'xunit-trx', message };
  }
  let active = false; let failure = null; let root = null;
  try {
    walkXml(report.text, (local, attrs) => {
      root ??= local;
      if (local === 'testcase') active = attrs.name === test;
      if (active && (local === 'failure' || local === 'error')) {
        if (failure) throw new Error('multiple_failures');
        failure = { kind: local, type: attrs.type ?? '', message: attrs.message ?? '' };
      }
    }, local => { if (local === 'testcase') active = false; });
  } catch { return { valid: false, reason: 'report_invalid' }; }
  const failureBodies = [...report.text.matchAll(/<failure\b[^>]*>([\s\S]*?)<\/failure\s*>/gi)];
  const nodeAssertion = failure?.type === 'testCodeFailure' && failureBodies.length === 1 && /cause:\s*AssertionError\s*\[ERR_ASSERTION\]/.test(failureBodies[0][1]);
  const typedAssertion = /(?:AssertionError|Assert(?:ion)?Exception|Xunit\.Sdk\.(?:Equal|NotEqual|True|False|Contains|DoesNotContain|Throws|Empty|NotEmpty|Single|Null|NotNull|Same|NotSame|Collection|InRange|NotInRange|Matches|DoesNotMatch|StartsWith|EndsWith|IsType|IsNotType|All)Exception)$/.test(failure?.type ?? '');
  if (!['testsuite', 'testsuites'].includes(root) || failure?.kind !== 'failure' || !(typedAssertion || nodeAssertion) || !failure.message.includes(expectedMessage))
    return { valid: false, reason: 'assertion_not_proven' };
  return { valid: true, test, type: failure.type, message: failure.message };
}

// Compare metadata taken from real receipts; origin and the functional relation
// of the message to the defect must be verified by the owner/reviewer.
export function verifyFailToPass({ red, green, testFile, changedFiles = [] } = {}) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!red?.assertion?.valid || !red.platform || !red.versions || !red.normative?.source_revision || !red.normative?.bundle_digest || !red.referenceCommit || !green?.referenceCommit || !red.report?.sha256 || !green?.report?.sha256 || red.result !== 'failed' || red.stable !== true || green?.result !== 'passed' || green.stable !== true || !red.runId || !green.runId || red.runId === green.runId || !testFile || !red.inputs?.[testFile] || red.inputs[testFile] !== green.inputs?.[testFile] || red.platform !== green.platform || red.report.format !== green.report.format || !same(red.command, green.command) || !same(red.required, green.required) || !same(red.normative, green.normative) || !same(red.versions, green.versions) || !red.required?.includes(red.assertion.test))
    return { valid: false, reason: 'receipts_diverge' };
  const allowed = new Set(changedFiles);
  if (allowed.has(testFile)) return { valid: false, reason: 'test_changed' };
  const keys = new Set([...Object.keys(red.inputs ?? {}), ...Object.keys(green.inputs ?? {})]);
  const unexpected = [...keys].filter(key => red.inputs?.[key] !== green.inputs?.[key] && !allowed.has(key));
  if (unexpected.length) return { valid: false, reason: 'inputs_changed', files: unexpected.sort() };
  if (![...allowed].some(key => red.inputs?.[key] !== green.inputs?.[key])) return { valid: false, reason: 'no_correction' };
  return { valid: true, test: red.assertion.test };
}
