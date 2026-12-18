// MINIMAL AI-tool adapters: they only translate interface (command line and output).
// No stage rule, no flow decision. The core and `harness-run` know none of them: the project chooses the
// adapter by NAME (`builtinAdapters` below, or a project-declared module; see harness-run). Flags checked via
// `claude --help` (2.1.341) and `codex exec --help` / `codex exec resume --help` (0.175.0). The parse OUTPUT format was
// checked against a real minimal run of each tool (inline fixtures in adapters.test.mjs); real
// error/quota/denial formats were NOT captured: so text-based permission denied and quota only apply on failure (exit != 0,
// is_error or error event), never by substring on a success output.
// Contract (adapter module = default export of an object with these three members):
//   name: string
//   buildLaunch({prompt, cwd, sessionId, limits, permission}) -> {command, args, env, input}
//   parse(runProcess result) -> {sessionId, costUsd, tokens, turns, denied, quota, text}
//   unapplied(permission) -> string[]   (OPTIONAL) names of the neutral intents the adapter does NOT apply
//     (`denyPaths`, `commands`); empty or missing = applies everything. Informational only: the caller (`harness-run`) refuses or accepts.
// `permission` is a NEUTRAL INTENT, the same for all: {denyPaths: [glob], commands: [command line]} = the owner edits the
// work, not the denied paths, and may run only the listed commands. Each adapter translates it to its tool
// (or ignores it if the tool has no equivalent). Shim (.cmd) commands/executables are resolved by the executor.
// The prompt goes on stdin (`input`), never on the command line. Resume only by explicit ID.

const QUOTA = /rate.?limit|usage limit|quota|overloaded|too many requests|\b429\b/i;
const DENIED = /permission denied|PERMISSION_DENIED|not permitted|requires approval/i;

const lines = (s) => String(s ?? '').split(/\r?\n/).filter((l) => l.trim().startsWith('{'));
const jsonLines = (s) => lines(s).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
const failedExit = (r) => r?.exitCode !== 0; // missing/null exitCode (killed by signal, timeout) counts as failure
const empty = { sessionId: null, costUsd: null, tokens: null, turns: null, denied: false, quota: false, text: '' };

// Claude Code: `-p` with a single JSON output. There is no turn cap in the CLI (only --max-budget-usd).
// Neutral permission -> `--allowedTools` (read, edit and `Bash(<command>:*)` per command) and `--disallowedTools`
// (`Edit(<glob>)`/`Write(<glob>)` per denied path; denial wins). `--permission-prompts none` denies what would ask for approval.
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
  // The tool list does not prove restriction of every host resource.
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
      // Structured denial: informational; the coordinator only blocks if there was no real checkpoint progress.
      denied: (o?.permission_denials?.length ?? 0) > 0,
      quota: failure && QUOTA.test(`${o?.is_error ? text : ''} ${result.stderr ?? ''}`),
      text,
    };
  },
};

// Codex: `codex exec --json` (JSONL). `resume` does not accept -s/-C: the directory comes from spawn (cwd) and
// sandbox via `-c sandbox_mode` (marked obsolete in help, the only option available there).
// There is no turn or cost cap in the CLI. Neutral permission -> `workspace-write` sandbox (writes only in the working
// directory); the CLI has no equivalent of `denyPaths`/`commands`, which have no effect here.
// The Windows `codex.cmd` shim is resolved by the executor (common to any npm shim), not here.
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
  // No CLI equivalent: `denyPaths` and `commands` are not applied (only the workspace-write sandbox).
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

// Built-in package adapters, by name (reserved names: a project module cannot use them).
export const builtinAdapters = { [claudeAdapter.name]: claudeAdapter, [codexAdapter.name]: codexAdapter };
