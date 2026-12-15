// Avaliação de execução de testes: veredito por contagem, nomes obrigatórios, timeout e cancelamento.
// Só decide o resultado de UMA execução. NÃO guarda recibo, NÃO calcula hash de entradas, NÃO verifica validade:
// quem tem baseline, escopo, entradas, versões de ferramenta e local do recibo é o consumidor
// (`uc-evidence.mjs` do projeto), que grava estes campos no mesmo recibo `gate-<nome>.json`.
// Sem dependências; o executor de processos (`executor.mjs`) é injetável e, por padrão, o do pacote.

export const RESULTS = ['passed', 'failed', 'timeout', 'cancelled', 'pending', 'no_tests', 'environment_changed'];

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

// expect.min_tests: padrão 1 (exit 0 com zero testes não é aprovado). `0` declara um gate de validação sem contagem
// (validador, preflight): a contagem deixa de ser exigida, mas falha, timeout e cancelamento continuam valendo.
// Nomes obrigatórios só existem com contagem (min_tests >= 1).
export function evaluate({ status, exitCode, stdout = '', stderr = '', expect = {} }) {
  if (status === 'timeout') return { result: 'timeout', tests: null };
  if (status === 'cancelled') return { result: 'cancelled', tests: null };
  if (status === 'spawn_error') return { result: 'failed', tests: null, reason: 'spawn_error' };
  const min = expect.min_tests ?? 1;
  if (exitCode !== 0) return { result: 'failed', tests: min === 0 ? null : countTests(expect.parse, stdout, stderr).tests, reason: 'exit_code' };
  if (min === 0) return { result: 'passed', tests: null };
  const { tests, failed, skipped } = countTests(expect.parse, stdout, stderr);
  if (failed > 0) return { result: 'failed', tests, reason: 'failed_tests' };
  const executed = tests === null ? null : tests - skipped;
  if (executed === null || executed < min)
    return { result: 'no_tests', tests: executed, reason: executed === null ? 'count_unreadable' : 'below_min_tests' };
  const wanted = expect.names ?? [];
  const found = passedNames(`${stdout}\n${stderr}`, wanted);
  const missing = wanted.filter(n => !found.includes(n));
  if (missing.length) return { result: 'no_tests', tests: executed, reason: 'required_test_missing', missing };
  return { result: 'passed', tests: executed };
}

// Executa o comando (sem shell) com timeout/cancelamento e avalia. Devolve o veredito mais o bruto observado.
// `executor` é runProcess do pacote (o chamador passa a versão verificada); `onOutput({stream, chunk})` espelha a saída.
export async function runTest({ command, args = [], cwd = process.cwd(), env, expect = {}, timeoutMs, signal, onOutput, maxOutputBytes = 64 * 1024 * 1024, executor } = {}) {
  const run = executor ?? (await import('./executor.mjs')).runProcess;
  const startedAtMs = Date.now();
  let observed;
  try {
    observed = await run({ command, args, cwd, env, timeoutMs, signal, onOutput, maxOutputBytes });
  } catch (error) {
    return { result: 'failed', tests: null, reason: 'executor_error', error: String(error?.message ?? error), exitCode: null, signal: null, stdout: '', stderr: '', startedAtMs, endedAtMs: Date.now() };
  }
  return {
    ...evaluate({ ...observed, expect }),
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
