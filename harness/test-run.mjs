import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { canonical, hashContent } from './close.mjs';

// Estado: DISPONÍVEL no pacote, mas AINDA NÃO LIGADO a coordenador nem a script de projeto (o MotionHub segue com
// `uc-evidence.mjs`); substituí-lo pelo recibo é decisão humana pendente.
// Hash de conteúdo (CRLF normalizado para LF) e serialização estável vêm de close.mjs.
// Executor de comando de teste que produz recibo. O recibo registra o que foi executado e
// com quais entradas; o hash sozinho nunca comprova sucesso (ver verifyReceipt).

export const RESULTS = ['passed', 'failed', 'timeout', 'cancelled', 'pending', 'no_tests', 'environment_changed'];

const sha256 = data => createHash('sha256').update(data).digest('hex');
const posix = path => path.replace(/\\/g, '/');

export const commandLine = (command, args = []) => [command, ...args].join(' ');

// Calcula as entradas (hash por arquivo), excluindo o próprio arquivo do recibo.
export function hashInputs(paths, cwd, receiptPath) {
  const excluded = receiptPath ? resolve(cwd, receiptPath) : null;
  const inputs = [];
  const skipped = [];
  for (const path of [...new Set(paths ?? [])]) {
    const absolute = resolve(cwd, path);
    const name = posix(relative(cwd, absolute));
    if (excluded && absolute === excluded) { skipped.push(name); continue; }
    const ok = existsSync(absolute) && statSync(absolute).isFile();
    inputs.push({ path: name, sha256: ok ? hashContent(readFileSync(absolute)) : 'missing' });
  }
  inputs.sort((a, b) => a.path.localeCompare(b.path));
  return { inputs, skipped };
}

// Formato node --test: TAP ("# tests N") ou resumo do reporter spec ("ℹ tests N").
// Só o resumo final conta: usa a ÚLTIMA ocorrência de "tests N"; linhas anteriores são ignoradas.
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

// parse pode ser função (stdout, stderr) => número | {tests, failed}, ou regex com um grupo numérico.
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

// Um nome obrigatório só conta se é o título EXATO de um teste aprovado (ok / ✔), nunca em falha
// e nunca com diretiva "# SKIP" ou "# TODO" (pulado não é aprovado).
export function passedNames(output, names) {
  const titles = output.split(/\r?\n/).map(l => l.trim()).flatMap(l => {
    const m = /^ok\s+\d+\s+-\s+(.*?)(?:\s+#\s*(.*))?$/.exec(l) ?? /^✔\s+(.*?)(?:\s+\([\d.]+ms\))?(?:\s+#\s*(.*))?$/.exec(l);
    return m && !/^(skip|todo)\b/i.test(m[2] ?? '') ? [m[1]] : [];
  });
  return names.filter(name => titles.includes(name));
}

export function evaluate({ status, exitCode, stdout = '', stderr = '', expect = {} }) {
  if (status === 'timeout') return { result: 'timeout', tests: null };
  if (status === 'cancelled') return { result: 'cancelled', tests: null };
  if (exitCode !== 0) return { result: 'failed', tests: countTests(expect.parse, stdout, stderr).tests, reason: 'exit_code' };
  const { tests, failed, skipped } = countTests(expect.parse, stdout, stderr);
  if (failed > 0) return { result: 'failed', tests, reason: 'failed_tests' };
  const executed = tests === null ? null : tests - skipped;
  const min = expect.min_tests ?? 1;
  if (executed === null || executed < min)
    return { result: 'no_tests', tests: executed, reason: executed === null ? 'count_unreadable' : 'below_min_tests' };
  const wanted = expect.names ?? [];
  const found = passedNames(`${stdout}\n${stderr}`, wanted);
  const missing = wanted.filter(n => !found.includes(n));
  if (missing.length) return { result: 'no_tests', tests: executed, reason: 'required_test_missing', missing };
  return { result: 'passed', tests: executed };
}

function finalize(body) {
  const receipt = { ...body };
  receipt.digest = sha256(canonical(body));
  return receipt;
}

const iso = ms => new Date(ms).toISOString();

function baseReceipt({ unit, gate, command, args = [], cwd, inputs, receiptPath, expect, tools, base, platform }) {
  const { inputs: hashed, skipped } = hashInputs(inputs, cwd, receiptPath);
  return {
    version: 1,
    unit, gate,
    command: commandLine(command, args),
    argv: [command, ...args],
    inputs: hashed,
    excluded_inputs: skipped,
    receipt_path: receiptPath ? posix(relative(cwd, resolve(cwd, receiptPath))) : null,
    tools: tools ?? {},
    base: base ?? null,
    platform: platform ?? process.platform,
    expect: { min_tests: expect?.min_tests ?? 1, names: expect?.names ?? [] },
  };
}

// Recibo de comando ainda não executado. Nunca é sucesso.
export function pendingReceipt(options) {
  return finalize({ ...baseReceipt({ cwd: process.cwd(), ...options }), result: 'pending', exit_code: null, tests: null, started_at: null, ended_at: null });
}

export async function runTest(options) {
  const { unit, gate, command, args = [], cwd = process.cwd(), inputs = [], receiptPath, expect = {},
    timeoutMs, signal, env, now = Date.now, tools, base, platform } = options;
  const executor = options.executor ?? (await import('./executor.mjs')).runProcess;
  const common = baseReceipt({ unit, gate, command, args, cwd, inputs, receiptPath, expect, tools, base, platform });
  const startedAtMs = now();
  let run;
  try {
    run = await executor({ command, args, cwd, env, timeoutMs, signal });
  } catch (error) {
    return finalize({ ...common, result: 'failed', reason: 'executor_error', error: String(error?.message ?? error),
      exit_code: null, tests: null, started_at: iso(startedAtMs), ended_at: iso(now()) });
  }
  const verdict = evaluate({ ...run, expect });
  // As entradas são conferidas de novo DEPOIS da execução: mudança durante a execução nunca é aprovada.
  const after = hashInputs(inputs, cwd, receiptPath).inputs;
  const changed = canonical(after) !== canonical(common.inputs);
  return finalize({
    ...common,
    ...verdict,
    ...(changed ? { result: 'environment_changed', reason: 'inputs_changed_during_run', observed_result: verdict.result } : {}),
    exit_code: run.exitCode ?? null,
    started_at: iso(run.startedAtMs ?? startedAtMs),
    ended_at: iso(run.endedAtMs ?? now()),
  });
}

const toMap = current => Array.isArray(current)
  ? Object.fromEntries(current.map(i => [i.path, i.sha256]))
  : (current ?? {});

// Verifica se o recibo ainda vale para o contexto atual. Invalida só o que mudou, com a razão.
// `accepted` é verdadeiro apenas se o recibo é válido E o resultado registrado é `passed`:
// recibo válido de falha, pendente, timeout etc. nunca é aceito como sucesso.
export function verifyReceipt(receipt, currentInputs, env = {}) {
  const invalidated = [];
  const { digest, ...body } = receipt ?? {};
  if (!receipt || digest !== sha256(canonical(body)))
    invalidated.push({ kind: 'integrity', name: 'receipt', reason: 'integrity_failed' });
  if (!RESULTS.includes(receipt?.result))
    invalidated.push({ kind: 'integrity', name: 'result', reason: 'integrity_failed' });
  const current = toMap(currentInputs);
  const covered = new Set((receipt?.inputs ?? []).map(input => input.path));
  for (const path of Object.keys(current))
    if (!covered.has(path) && path !== receipt?.receipt_path) invalidated.push({ kind: 'input', name: path, reason: 'input_added' });
  for (const input of receipt?.inputs ?? []) {
    if (receipt.receipt_path && input.path === receipt.receipt_path)
      invalidated.push({ kind: 'self_reference', name: input.path, reason: 'integrity_failed' });
    if (!(input.path in current)) invalidated.push({ kind: 'input', name: input.path, reason: 'input_missing' });
    else if (current[input.path] !== input.sha256) invalidated.push({ kind: 'input', name: input.path, reason: 'inputs_changed' });
  }
  for (const field of ['unit', 'gate', 'base'])
    if (env[field] !== undefined && env[field] !== receipt?.[field])
      invalidated.push({ kind: field, name: field, reason: `${field}_changed` });
  if (env.command !== undefined && env.command !== receipt?.command)
    invalidated.push({ kind: 'command', name: 'command', reason: 'command_changed' });
  if (env.platform !== undefined && env.platform !== receipt?.platform)
    invalidated.push({ kind: 'platform', name: 'platform', reason: 'environment_changed' });
  for (const [name, version] of Object.entries(env.tools ?? {}))
    if (receipt?.tools?.[name] !== version)
      invalidated.push({ kind: 'tool', name, reason: 'environment_changed' });
  for (const name of Object.keys(receipt?.tools ?? {}))
    if (env.tools && !(name in env.tools))
      invalidated.push({ kind: 'tool', name, reason: 'environment_changed' });
  const valid = invalidated.length === 0;
  return { valid, accepted: valid && receipt.result === 'passed', result: receipt?.result ?? null, invalidated };
}
