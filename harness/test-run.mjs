// Avaliação de execução de testes: veredito por contagem, nomes obrigatórios, timeout e cancelamento.
// Só decide o resultado de UMA execução. NÃO guarda recibo, NÃO calcula hash de entradas, NÃO verifica validade:
// quem tem baseline, escopo, entradas, versões de ferramenta e local do recibo é o consumidor
// (`uc-evidence.mjs` do projeto), que grava estes campos no mesmo recibo `gate-<nome>.json`.
// Sem dependências; o executor de processos (`executor.mjs`) é injetável e, por padrão, o do pacote.
import { readFileSync, rmSync, statSync } from 'node:fs';

export const RESULTS = ['passed', 'failed', 'timeout', 'cancelled', 'pending', 'no_tests', 'invalid_report', 'environment_changed'];
export const REPORT_FORMATS = ['junit', 'trx'];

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

// Relatórios estruturados nativos das ferramentas. Formatos: 'junit' (Vitest, Playwright, node --test e qualquer emissor de JUnit XML)
// e 'trx' (nativo do dotnet test; o logger junit do dotnet é de terceiros). Ambos devolvem {tests, failed, skipped, cases:[{name, status}]},
// status passed|failed|skipped. As contagens vêm dos casos lidos, nunca dos atributos de resumo que o relatório declara.
// Título exato de um teste = atributo `name` do testcase (junit) ou `testName` do UnitTestResult (trx); classname não entra.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = value => value.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, named) =>
  named ? ENTITIES[named.toLowerCase()] : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)));

// Tokenizador mínimo, da esquerda para a direita: '<testcase>' dentro de CDATA ou comentário nunca vira elemento.
// onOpen(local, attrs), onClose(local); lança Error em XML malformado ou desbalanceado.
function walkXml(text, onOpen, onClose) {
  const token = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)(?:[\w.-]+:)?([\w.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
  const attribute = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  const stack = [];
  for (let at = text.indexOf('<'); at !== -1; at = text.indexOf('<', token.lastIndex)) {
    token.lastIndex = at;
    const m = token.exec(text);
    if (!m) throw new Error('xml_malformed');
    const [, closing, local, raw, selfClosing] = m;
    if (local === undefined) continue; // comentário, CDATA, instrução ou DOCTYPE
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
      if (current) throw new Error('nested_testcase'); // fail-closed: aninhado esconderia falha posterior
      cases.push(current = { name: attrs.name ?? '', status: 'passed' });
    }
    else if (current && (local === 'failure' || local === 'error')) current.status = 'failed';
    else if (current && local === 'skipped' && current.status === 'passed') current.status = 'skipped';
  }, local => { if (local === 'testcase') current = null; });
  if (root !== 'testsuites' && root !== 'testsuite') throw new Error('not_junit');
  return summarize(cases);
}

// TRX: outcome Passed aprova; NotExecuted é pulado; qualquer outro (Failed, Error, Timeout, Aborted, Inconclusive...) reprova.
// Resultados dentro de InnerResults (agregados de testes orientados a dados) não são recontados.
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

// Lê o relatório observado ({format, text}). Texto ausente, vazio ou ilegível nunca aprova: devolve {invalid: motivo}.
export function readReport({ format, text } = {}) {
  const parser = REPORT_PARSERS[format];
  if (!parser) return { invalid: 'report_format_unknown' };
  if (text === undefined) return { invalid: 'report_unreadable' };
  if (typeof text !== 'string') return { invalid: 'report_missing' };
  const body = text.replace(/^﻿/, '');
  if (!body.trim()) return { invalid: 'report_empty' };
  try { return { summary: parser(body) }; } catch { return { invalid: 'report_unreadable' }; }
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

// Nome aprovado no relatório: ao menos um caso com esse nome aprovado e nenhum caso com o mesmo nome reprovado.
export function reportPassedNames(summary, names) {
  return names.filter(name => {
    const same = summary.cases.filter(c => c.name === name);
    return same.some(c => c.status === 'passed') && !same.some(c => c.status === 'failed');
  });
}

// expect.min_tests: padrão 1 (exit 0 com zero testes não é aprovado). `0` declara um gate de validação sem contagem
// (validador, preflight): a contagem deixa de ser exigida, mas falha, timeout e cancelamento continuam valendo.
// Nomes obrigatórios só existem com contagem (min_tests >= 1).
// `report` ({format, text}; text null se o arquivo não existe) troca a fonte de contagem e de títulos: em vez do stdout, vale o relatório
// estruturado da ferramenta. O resto (min_tests, nomes exatos, pulado não aprova, falha reprova) é idêntico para todos os formatos.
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
  const executed = tests === null ? null : tests - skipped;
  if (executed === null || executed < min)
    return { result: 'no_tests', tests: executed, reason: executed === null ? 'count_unreadable' : 'below_min_tests' };
  const wanted = expect.names ?? [];
  const found = read ? reportPassedNames(read.summary, wanted) : passedNames(`${stdout}\n${stderr}`, wanted);
  const missing = wanted.filter(n => !found.includes(n));
  if (missing.length) return { result: 'no_tests', tests: executed, reason: 'required_test_missing', missing };
  return { result: 'passed', tests: executed };
}

// Executa o comando (sem shell) com timeout/cancelamento e avalia. Devolve o veredito mais o bruto observado.
// `executor` é runProcess do pacote (o chamador passa a versão verificada); `onOutput({stream, chunk})` espelha a saída.
// `report` = {format, path}: caminho ABSOLUTO que o comando do projeto grava (o consumidor valida que é relativo e dentro do repositório).
// O arquivo é apagado antes da execução; o que existir depois foi criado por ela. O texto lido é avaliado e o caminho devolvido em `report`.
// Ausente => null (report_missing). Diretório, ilegível ou acima do teto => undefined (report_unreadable). Nunca lança.
function readReportFile(path, maxBytes) {
  let st;
  try { st = statSync(path); } catch { return null; }
  if (!st.isFile() || st.size > maxBytes) return undefined;
  try { return readFileSync(path, 'utf8'); } catch { return undefined; }
}

export async function runTest({ command, args = [], cwd = process.cwd(), env, expect = {}, timeoutMs, signal, onOutput, maxOutputBytes = 64 * 1024 * 1024, executor, report } = {}) {
  const run = executor ?? (await import('./executor.mjs')).runProcess;
  const startedAtMs = Date.now();
  if (report) {
    try { rmSync(report.path, { force: true }); } catch (error) {
      return { result: 'invalid_report', tests: null, reason: 'report_not_removable', error: String(error?.message ?? error), exitCode: null, signal: null, stdout: '', stderr: '', startedAtMs, endedAtMs: Date.now() };
    }
  }
  let observed;
  try {
    observed = await run({ command, args, cwd, env, timeoutMs, signal, onOutput, maxOutputBytes });
  } catch (error) {
    return { result: 'failed', tests: null, reason: 'executor_error', error: String(error?.message ?? error), exitCode: null, signal: null, stdout: '', stderr: '', startedAtMs, endedAtMs: Date.now() };
  }
  const observedReport = report ? { format: report.format, text: readReportFile(report.path, maxOutputBytes) } : undefined;
  return {
    ...evaluate({ ...observed, expect, report: observedReport }),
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

// Uma falha diagnóstica só é RED quando o relatório associa a asserção ao
// teste exato. Erros de runner e outras falhas não provam o comportamento.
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

// Compara metadados obtidos de recibos reais; a origem e a relação funcional
// da mensagem com o defeito devem ser verificadas pelo owner/reviewer.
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
