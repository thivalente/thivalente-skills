// Adaptadores MÍNIMOS de ferramentas de IA: só traduzem interface (linha de comando e saída).
// Sem regra de etapa, sem decisão de fluxo. O núcleo e o `harness-run` não conhecem nenhum deles: o projeto escolhe o
// adaptador por NOME (`builtinAdapters` abaixo, ou módulo próprio declarado no projeto; ver harness-run). Flags conferidas por
// `claude --help` (2.1.341) e `codex exec --help` / `codex exec resume --help` (0.175.0). O formato de SAÍDA de parse foi
// conferido contra uma execução real mínima de cada ferramenta (fixtures inline em adapters.test.mjs); formatos de
// erro/quota/negação reais NÃO foram capturados: por isso permissão negada e quota por TEXTO só valem em falha (exit != 0,
// is_error ou evento de erro), nunca por substring em saída de sucesso.
// Contrato (módulo de adaptador = export default de um objeto com estes três membros):
//   name: string
//   buildLaunch({prompt, cwd, sessionId, limits, permission}) -> {command, args, env, input}
//   parse(result de runProcess) -> {sessionId, costUsd, tokens, turns, denied, quota, text}
//   unapplied(permission) -> string[]   (OPCIONAL) nomes das intenções neutras que o adaptador NÃO aplica
//     (`denyPaths`, `commands`); vazio ou ausente = aplica tudo. Só informa: quem recusa ou aceita é o chamador (`harness-run`).
// `permission` é uma INTENÇÃO NEUTRA, igual para todos: {denyPaths: [glob], commands: [linha de comando]} = o owner edita o
// trabalho, não os caminhos negados, e pode rodar só os comandos listados. Cada adaptador a traduz para a sua ferramenta
// (ou a ignora, se a ferramenta não tem equivalente). Comandos/executáveis do shim (.cmd) são resolvidos pelo executor.
// O prompt vai por stdin (`input`), nunca na linha de comando. Retomada só por ID explícito.

const QUOTA = /rate.?limit|usage limit|quota|overloaded|too many requests|\b429\b/i;
const DENIED = /permission denied|PERMISSION_DENIED|not permitted|requires approval/i;

const lines = (s) => String(s ?? '').split(/\r?\n/).filter((l) => l.trim().startsWith('{'));
const jsonLines = (s) => lines(s).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
const failedExit = (r) => r?.exitCode !== 0; // exitCode ausente/nulo (morto por sinal, timeout) conta como falha
const empty = { sessionId: null, costUsd: null, tokens: null, turns: null, denied: false, quota: false, text: '' };

// Claude Code: `-p` com saída JSON única. Não existe teto de turnos na CLI (só --max-budget-usd).
// Permissão neutra -> `--allowedTools` (leitura, edição e `Bash(<comando>:*)` por comando) e `--disallowedTools`
// (`Edit(<glob>)`/`Write(<glob>)` por caminho negado; negação prevalece). `--permission-prompts none` nega o que pediria aprovação.
export const claudeAdapter = {
  name: 'claude',
  buildLaunch({ prompt, sessionId, limits = {}, permission = {} }) {
    const tools = ['Read', 'Glob', 'Grep', ...(permission.readOnly ? [] : ['Edit', 'Write', ...(permission.commands ?? []).map((c) => `Bash(${c}:*)`)])];
    const denied = [...(permission.readOnly ? ['Edit', 'Write', 'Bash'] : []), ...(permission.denyPaths ?? []).flatMap((p) => [`Edit(${p})`, `Write(${p})`])];
    const args = ['-p', '--output-format', 'json', '--permission-mode', 'dontAsk',
      '--permission-prompts', 'none', '--allowedTools', tools.join(',')];
    if (denied.length) args.push('--disallowedTools', denied.join(','));
    if (limits.maxBudgetUsd > 0) args.push('--max-budget-usd', String(limits.maxBudgetUsd));
    if (sessionId) args.push('--resume', sessionId);
    return { command: 'claude', args, env: {}, input: prompt };
  },
  // A lista de ferramentas não comprova restrição de todos os recursos do host.
  unapplied: (permission = {}) => permission.readOnly ? ['readOnly'] : [],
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
// Não há teto de turnos nem de custo na CLI. Permissão neutra -> sandbox `workspace-write` (escreve só no diretório de
// trabalho); a CLI não tem equivalente a `denyPaths`/`commands`, que ficam sem efeito aqui.
// O shim `codex.cmd` do Windows é resolvido pelo executor (comum a qualquer shim npm), não aqui.
export const codexAdapter = {
  name: 'codex',
  reviewIsolation: 'fresh-read-only',
  buildLaunch({ prompt, cwd, sessionId, permission = {} }) {
    const sandbox = permission.readOnly ? 'read-only' : 'workspace-write';
    const args = sessionId
      ? ['exec', 'resume', '--json', '-c', `sandbox_mode="${sandbox}"`, sessionId, '-']
      : ['exec', '--json', '-s', sandbox, ...(cwd ? ['-C', cwd] : []), '-'];
    return { command: 'codex', args, env: {}, input: prompt };
  },
  // Sem equivalente na CLI: `denyPaths` e `commands` não são aplicados (só o sandbox workspace-write).
  unapplied: (permission = {}) => ['denyPaths', 'commands'].filter((k) => (permission?.[k] ?? []).length > 0),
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

// Adaptadores embutidos no pacote, por nome (nomes reservados: um módulo do projeto não pode usá-los).
export const builtinAdapters = { [claudeAdapter.name]: claudeAdapter, [codexAdapter.name]: codexAdapter };
