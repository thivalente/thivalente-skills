// Adaptadores MÍNIMOS de ferramentas de IA: só traduzem interface (linha de comando e saída).
// Sem regra de etapa, sem decisão de fluxo. Flags conferidas por `claude --help` (2.1.341) e
// `codex exec --help` / `codex exec resume --help` (0.175.0). O formato de SAÍDA de parse foi conferido contra
// uma execução real mínima de cada ferramenta (fixtures inline em adapters.test.mjs); formatos de erro/quota/negação
// reais NÃO foram capturados: por isso permissão negada e quota por TEXTO só valem em falha (exit != 0, is_error
// ou evento de erro), nunca por substring em saída de sucesso.
//   buildLaunch({prompt, cwd, sessionId, limits, permission}) -> {command, args, env, input}
//   parse(result de runProcess) -> {sessionId, costUsd, tokens, turns, denied, quota, text}
// O prompt vai por stdin (`input`), nunca na linha de comando. Retomada só por ID explícito.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { resolveCommand } from './executor.mjs';

const QUOTA = /rate.?limit|usage limit|quota|overloaded|too many requests|\b429\b/i;
const DENIED = /permission denied|PERMISSION_DENIED|not permitted|requires approval/i;

const lines = (s) => String(s ?? '').split(/\r?\n/).filter((l) => l.trim().startsWith('{'));
const jsonLines = (s) => lines(s).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
const failedExit = (r) => r?.exitCode !== 0; // exitCode ausente/nulo (morto por sinal, timeout) conta como falha
const empty = { sessionId: null, costUsd: null, tokens: null, turns: null, denied: false, quota: false, text: '' };

// Claude Code: `-p` com saída JSON única. Não existe teto de turnos na CLI (só --max-budget-usd).
// permission: {mode='dontAsk', allowedTools=[...]}; `--permission-prompts none` nega o que pediria aprovação.
export const claudeAdapter = {
  name: 'claude',
  buildLaunch({ prompt, sessionId, limits = {}, permission = {} }) {
    const tools = permission.allowedTools ?? ['Read', 'Glob', 'Grep', 'Edit', 'Write'];
    const args = ['-p', '--output-format', 'json', '--permission-mode', permission.mode ?? 'dontAsk',
      '--permission-prompts', 'none', '--allowedTools', tools.join(',')];
    if (permission.disallowedTools?.length) args.push('--disallowedTools', permission.disallowedTools.join(','));
    if (limits.maxBudgetUsd > 0) args.push('--max-budget-usd', String(limits.maxBudgetUsd));
    if (sessionId) args.push('--resume', sessionId);
    return { command: 'claude', args, env: {}, input: prompt };
  },
  parse(result) {
    const o = jsonLines(result.stdout).reverse().find((x) => x.type === 'result') ?? null;
    const text = String(o?.result ?? result.stdout ?? '');
    const failure = !!o?.is_error || failedExit(result);
    const u = o?.usage;
    const tokens = u ? ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'].reduce((a, k) => a + (u[k] ?? 0), 0) : null;
    return {
      ...empty,
      sessionId: o?.session_id ?? null,
      costUsd: o?.total_cost_usd ?? null,
      tokens,
      turns: o?.num_turns ?? null,
      // Negação estruturada: informa; o coordenador só bloqueia se não houve avanço real do checkpoint.
      denied: (o?.permission_denials?.length ?? 0) > 0,
      quota: failure && QUOTA.test(`${o?.is_error ? text : ''} ${result.stderr ?? ''}`),
      text,
    };
  },
};

// Codex: `codex exec --json` (JSONL). `resume` não aceita -s/-C: o diretório vem do spawn (cwd) e o
// sandbox por `-c sandbox_mode` (opção marcada como obsoleta na ajuda, única disponível ali).
// Não há teto de turnos nem de custo na CLI.
export const codexAdapter = {
  name: 'codex',
  // No Windows `codex` é um shim `codex.cmd` (não executável sem shell). Lê-se o próprio shim para achar o entrypoint
  // JS (`<dir do shim>/node_modules/@openai/codex/bin/codex.js`, conferido em C:\Program Files\nodejs\codex.cmd) e roda-se
  // `node <entry>`; se não existir, mantém `codex` (o executor recusa shim com erro de ambiente explícito).
  buildLaunch({ prompt, cwd, sessionId, permission = {} }, { platform = process.platform, env = process.env, resolve = resolveCommand, exists = existsSync } = {}) {
    const sandbox = permission.sandbox ?? 'workspace-write';
    const args = sessionId
      ? ['exec', 'resume', '--json', '-c', `sandbox_mode="${sandbox}"`, sessionId, '-']
      : ['exec', '--json', '-s', sandbox, ...(cwd ? ['-C', cwd] : []), '-'];
    if (platform === 'win32') {
      const shim = resolve('codex', { env, platform });
      const entry = shim && shim.kind === 'shim' ? join(dirname(shim.path), 'node_modules', '@openai', 'codex', 'bin', 'codex.js') : null;
      if (entry && exists(entry)) return { command: process.execPath, args: [entry, ...args], env: {}, input: prompt };
    }
    return { command: 'codex', args, env: {}, input: prompt };
  },
  parse(result) {
    const ev = jsonLines(result.stdout);
    const failures = ev.filter((e) => /error|failed/.test(e.type ?? '')).map((e) => JSON.stringify(e)).join(' ');
    const failure = failures !== '' || failedExit(result);
    const msgs = ev.filter((e) => e.item?.type === 'agent_message').map((e) => e.item.text);
    const done = ev.filter((e) => e.type === 'turn.completed');
    const tokens = done.some((e) => e.usage) ? done.reduce((a, e) => a + (e.usage?.input_tokens ?? 0) + (e.usage?.output_tokens ?? 0), 0) : null;
    return {
      ...empty,
      sessionId: ev.find((e) => e.type === 'thread.started')?.thread_id ?? null,
      tokens,
      turns: done.length || null,
      denied: failure && DENIED.test(`${failures} ${failedExit(result) ? result.stderr ?? '' : ''}`),
      quota: failure && QUOTA.test(`${failures} ${failedExit(result) ? result.stderr ?? '' : ''}`),
      text: msgs.at(-1) ?? '',
    };
  },
};

// Genérico (testes/ferramentas próprias): comando fixo, prompt por stdin, sem retomada de sessão.
export function genericAdapter({ command, args = [], env = {} }) {
  return {
    name: 'generic',
    buildLaunch: ({ prompt }) => ({ command, args, env, input: prompt }),
    parse(result) {
      const out = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
      const failure = failedExit(result); // texto só vale em falha
      return { ...empty, denied: failure && DENIED.test(out), quota: failure && QUOTA.test(out), text: String(result.stdout ?? '').trim() };
    },
  };
}
