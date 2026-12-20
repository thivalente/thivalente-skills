// On-demand environment diagnosis (`doctor`). Answers: "are this machine and this checkout ready for Harness?".
// READ-ONLY: never installs, fixes, authenticates or writes; not called by the card flow (not by /develop, not by
// the coordinator). A person runs it at adoption, after changing the environment, or to investigate a failure.
//
// Principles (inspired by `flutter doctor` and `mise doctor`, without depending on either):
//  - one command, readable output, each problem with the indicated fix; what could not be verified is stated, not hidden;
//  - the project is the source of requirements: versions come from the manifests it already versions (global.json, dotnet-tools.json,
//    package.json#packageManager), asking the tool itself when it knows how to apply the rule (`dotnet --version` honours
//    global.json); what no manifesto declares goes in `.agents/project.json` > `doctor.checks` (like `mise doctor project`:
//    command that exits 0 = pass, `hint` shows the fix);
//  - one failing check does not stop the others.
// Nothing project-specific lives here: what applies to everyone (package, Harness Node, GitHub, Git) is global.
// Secrets: no command output is forwarded without `redact`, and no credential configuration is read.
//
// Usage (from the project root): node <installation>/doctor.mjs [--json] [--root <folder>]
// Exit codes: 0 = no problems (unverified items may exist); 1 = at least one problem or usage error.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrap } from './runtime.mjs';
import { resolveCommand } from './executor.mjs';
import { validateGateConfig } from './gates.mjs';
import { checkPack, composePack } from './rules-pack.mjs';

export const OK = 'ok';
export const PROBLEM = 'problem';
export const UNVERIFIED = 'unverified';

// Harness own requirement (controlled-mode journal uses `node:sqlite`, stable from Node 22.13).
export const MIN_NODE = [22, 13];

const SECRET = /\b(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]+|\b(?:token|authorization|password)\b\s*[=:]\s*\S+/gi;
export const redact = text => String(text ?? '').replace(SECRET, '[redacted]');
const firstLine = text => redact(String(text ?? '').split(/\r?\n/).find(line => line.trim()) ?? '').trim().slice(0, 300);
const AUTH_FAILURE = /gh auth login|not logged in|authentication required|bad credentials|HTTP 401/i;
const NETWORK = /could not resolve|timed? ?out|network|ENOTFOUND|EAI_AGAIN|dial tcp|connection (?:refused|reset)|unable to access/i;

// Runs WITHOUT a shell (same resolution as the package executor: on Windows, direct `.exe` and shim `node <script>.js %*`).
// Returns {status, stdout, stderr, missing, timedOut}; never throws.
export function defaultRun(command, args = [], { cwd, timeout = 30000 } = {}) {
  let file = command;
  let argv = args;
  if (process.platform === 'win32') {
    const found = resolveCommand(command);
    if (!found) return { status: null, stdout: '', stderr: '', missing: true };
    if (found.kind === 'shim') {
      if (!found.script) return { status: null, stdout: '', stderr: `${basename(command)}: shim .cmd outside the pattern "node <script>.js %*"`, missing: false };
      file = process.execPath;
      argv = [found.script, ...args];
    } else file = found.path;
  }
  const result = spawnSync(file, argv, {
    cwd, timeout, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, GH_PROMPT_DISABLED: '1', GIT_TERMINAL_PROMPT: '0', NO_COLOR: '1' },
  });
  return {
    status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '',
    missing: result.error?.code === 'ENOENT', timedOut: result.error?.code === 'ETIMEDOUT',
  };
}

const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
// First dotted numeric sequence ("PowerShell 7.6.0" -> [7,6,0]); null if none.
const parseVersion = value => { const m = /\d+(?:\.\d+)*/.exec(String(value ?? '')); return m ? m[0].split('.').map(Number) : null; };
const compareVersions = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i += 1) { const d = (a[i] ?? 0) - (b[i] ?? 0); if (d) return d; } return 0; };
const compact = value => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);

export function runDoctor({ root = process.cwd(), project, profile, run = defaultRun, deps = {} } = {}) {
  const checks = [];
  const add = (group, title, status, detail, fix) => { checks.push({ group, title, status, detail: detail ?? null, fix: fix ?? null }); return status; };
  const guard = (group, title, body) => {
    try { body(); } catch (error) { add(group, title, UNVERIFIED, `Unexpected failure while checking: ${firstLine(error?.message ?? error)}`); }
  };
  const cmd = (command, args, options = {}) => run(command, args, { cwd: root, ...options });
  const unreachable = result => result.timedOut || NETWORK.test(`${result.stderr}`);
  const projectFile = resolve(root, '.agents/project.json');

  // ---- Harness installation ------------------------------------------------------------------------------------------
  const G_HARNESS = 'Harness installation';
  guard(G_HARNESS, 'Installed package and project binding', () => {
    if (!project) {
      try { project = readJson(projectFile); } catch (error) {
        add(G_HARNESS, 'Installed package and project binding', PROBLEM, `.agents/project.json unreadable or missing (${firstLine(error.message)})`, 'Run from the project root (or --root) and confirm that .agents/project.json exists and is valid JSON.');
        return;
      }
    }
    try {
      const verified = (deps.verifyInstallation ?? bootstrap)(projectFile);
      add(G_HARNESS, 'Installed package and project binding', OK, `revision ${String(verified.source_revision).slice(0, 12)}, ${verified.files} intact files in ${verified.installation}`);
    } catch (error) {
      add(G_HARNESS, 'Installed package and project binding', PROBLEM, firstLine(error.message), 'Reinstall or update the package (thivalente-skills installer) and align harness.installation, source_revision and bundle_digest in .agents/project.json. Do not edit files in the installed package.');
    }
  });
  if (!project) return finish(checks);

  guard(G_HARNESS, 'Harness Node.js', () => {
    const version = deps.nodeVersion ?? process.versions.node;
    const [major, minor] = version.split('.').map(Number);
    const supported = major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1]);
    const need = `Node ${MIN_NODE.join('.')} or later`;
    if (supported) add(G_HARNESS, 'Harness Node.js', OK, `Node ${version} (controlled mode requires ${need}: SQLite journal)`);
    // The journal (node:sqlite) is controlled-mode only; the package declares no assisted-mode minimum: without `develop.run` there is
    // no verifiable requirement, so this is neither a problem nor a pass.
    else if (compact(project.develop?.run)) add(G_HARNESS, 'Harness Node.js', PROBLEM, `Node ${version}; controlled mode (develop.run) requires ${need}`, `Install ${need}.`);
    else add(G_HARNESS, 'Harness Node.js', UNVERIFIED, `Node ${version}; the package requires ${need} only in controlled mode, which this project does not configure (develop.run). The assisted-mode minimum is not declared by the package.`);
  });

  let profileData = profile ?? null;
  let profileNote = null;
  guard(G_HARNESS, 'Files referenced in .agents/project.json', () => {
    const develop = project.develop ?? {};
    const references = [];
    for (const key of ['bootstrap', 'entry', 'close', 'run', 'profile']) if (compact(develop[key])) references.push([`develop.${key}`, develop[key]]);
    for (const [name, value] of Object.entries(develop.owners ?? {})) if (typeof value === 'string' && /[\\/]/.test(value)) references.push([`develop.owners.${name}`, value]);
    const missing = references.filter(([, path]) => !existsSync(resolve(root, path)));
    if (!profileData && compact(develop.profile) && !missing.some(([key]) => key === 'develop.profile')) {
      try { profileData = readJson(resolve(root, develop.profile)); } catch (error) { profileNote = `unreadable profile (${firstLine(error.message)})`; }
    }
    if (!compact(develop.profile)) profileNote = 'develop.profile is not configured';
    if (missing.some(([key]) => key === 'develop.profile')) profileNote = 'profile file is missing';
    add(G_HARNESS, 'Files referenced in .agents/project.json', missing.length ? PROBLEM : OK,
      missing.length ? `missing: ${missing.map(([key, path]) => `${key} → ${path}`).join('; ')}` : `${references.length} paths present`,
      missing.length ? 'Restore the files or fix the paths in .agents/project.json.' : null);
  });

  guard(G_HARNESS, 'Project rule pack (develop.rules)', () => {
    const manifest = project.develop?.rules;
    if (manifest == null) {
      add(G_HARNESS, 'Project rule pack (develop.rules)', UNVERIFIED, 'the project declares no rule pack; stages load only the Harness norms and run only the gates in develop.gates', 'If the project has its own quality rules, declare them in a rule pack and point develop.rules to its manifest.');
      return;
    }
    const problems = checkPack(root, manifest);
    if (problems.length) add(G_HARNESS, 'Project rule pack (develop.rules)', PROBLEM, problems.join('; '), 'Fix the rule pack manifest; `node <installation>/rules-pack.mjs check` shows the same errors.');
    else add(G_HARNESS, 'Project rule pack (develop.rules)', OK, `${composePack(root, manifest).length} winning rules in ${manifest}`);
  });

  guard(G_HARNESS, 'Gates per closing stage (develop.gates)', () => {
    const declared = project.develop?.gates;
    if (declared == null) {
      add(G_HARNESS, 'Gates per closing stage (develop.gates)', PROBLEM, 'develop.gates is not configured; stage closure is refused without it', 'Declare develop.gates in .agents/project.json: every closing stage with its gates (an explicit empty list means no gate).');
      return;
    }
    try {
      const config = validateGateConfig(declared);
      add(G_HARNESS, 'Gates per closing stage (develop.gates)', OK, Object.entries(config).map(([stage, gates]) => `${stage}: ${gates.length}`).join(', ') || 'no stage declared');
    } catch (error) {
      add(G_HARNESS, 'Gates per closing stage (develop.gates)', PROBLEM, firstLine(error.message), 'Fix develop.gates in .agents/project.json.');
    }
  });

  // ---- Required tools, from versioned manifests -----------------------------------------------------------------------
  const G_TOOLS = 'Project-required tools';
  let manifests = null;
  guard(G_TOOLS, 'Versioned repository manifests', () => {
    const listed = cmd('git', ['ls-files', '-z', '--', ':(glob)**/global.json', ':(glob)**/package.json', ':(glob)**/dotnet-tools.json']);
    if (listed.status !== 0) {
      add(G_TOOLS, 'Versioned repository manifests', UNVERIFIED, `could not list versioned files (${firstLine(listed.stderr) || 'git unavailable'})`);
      return;
    }
    manifests = listed.stdout.split('\0').filter(Boolean).sort();
  });

  for (const path of manifests?.filter(file => basename(file) === 'global.json') ?? []) {
    const title = `.NET SDK (${path})`;
    guard(G_TOOLS, title, () => {
      const declared = readJson(resolve(root, path)).sdk;
      if (!compact(declared?.version)) return;
      const result = cmd('dotnet', ['--version'], { cwd: resolve(root, dirname(path)) });
      if (result.missing) { add(G_TOOLS, title, PROBLEM, 'dotnet not found on PATH', `Install the .NET SDK ${declared.version} (https://dotnet.microsoft.com/download).`); return; }
      if (result.status !== 0) { add(G_TOOLS, title, PROBLEM, `no SDK satisfies ${path}: ${firstLine(result.stderr || result.stdout)}`, `Install the .NET SDK ${declared.version} (rollForward: ${declared.rollForward ?? 'patch'}) — https://dotnet.microsoft.com/download.`); return; }
      add(G_TOOLS, title, OK, `SDK ${result.stdout.trim()} selected (required: ${declared.version}, rollForward ${declared.rollForward ?? 'patch'})`);
    });
  }

  for (const path of manifests?.filter(file => basename(file) === 'dotnet-tools.json') ?? []) {
    const title = `Local .NET tools (${path})`;
    guard(G_TOOLS, title, () => {
      const declared = Object.entries(readJson(resolve(root, path)).tools ?? {});
      if (!declared.length) return;
      // There is no side-effect-free check that proves the tool is usable: `dotnet tool list` only READS the manifesto and lists the
      // tool even if it was never restored (isolated experiment in docs/DOCTOR.md), and `dotnet tool run` would execute
      // the tool. So it is never passed or failed here: the diagnosis only reports what the manifesto declares.
      add(G_TOOLS, title, UNVERIFIED, `declared: ${declared.map(([id, { version }]) => `${id} ${version}`).join(', ')}. The diagnosis does not prove they are restored and usable (\`dotnet tool list\` only reads the manifesto; running them would be a side effect).`, '`dotnet tool restore` at the repository root (downloads packages; the diagnosis does not run it).');
    });
  }

  for (const path of manifests?.filter(file => basename(file) === 'package.json') ?? []) {
    guard(G_TOOLS, `Package manager (${path})`, () => {
      const declared = compact(readJson(resolve(root, path)).packageManager);
      if (!declared) return;
      const title = `Package manager (${path})`;
      const match = /^([a-z][a-z0-9_-]*)@(\d[^+\s]*)(?:\+.+)?$/.exec(declared);
      if (!match) { add(G_TOOLS, title, UNVERIFIED, `packageManager "${firstLine(declared)}" is not in name@version format`); return; }
      const [, name, version] = match;
      // Outside the project directory: the manager does not switch versions or download anything just because of the diagnosis.
      const result = run(name, ['--version'], { cwd: tmpdir(), timeout: 20000 });
      if (result.missing) { add(G_TOOLS, title, PROBLEM, `${name} not found on PATH (declared: ${name}@${version})`, `Run \`corepack enable\` and \`corepack prepare ${name}@${version} --activate\`, or install ${name}.`); return; }
      if (result.status !== 0) { add(G_TOOLS, title, UNVERIFIED, `${name} --version failed: ${firstLine(result.stderr)}`); return; }
      const found = result.stdout.trim().replace(/^v/, '');
      if (found === version) add(G_TOOLS, title, OK, `${name} ${found}`);
      else add(G_TOOLS, title, UNVERIFIED, `${name} ${found} is installed; the project declares ${name}@${version}. Managers such as pnpm 10+ and corepack switch to the declared version themselves (needs network the first time), so the mismatch was not treated as an error.`, `\`corepack prepare ${name}@${version} --activate\`.`);
    });
  }

  guard(G_TOOLS, 'Project-declared checks', () => {
    const declared = project.doctor?.checks;
    if (declared == null) return;
    if (!Array.isArray(declared)) { add(G_TOOLS, 'Project-declared checks', UNVERIFIED, 'doctor.checks must be a list of {name, run, hint}'); return; }
    declared.forEach((entry, index) => {
      const name = compact(entry?.name) ?? `doctor.checks[${index}]`;
      if (!Array.isArray(entry?.run) || !entry.run.length || entry.run.some(part => typeof part !== 'string' || !part)) {
        add(G_TOOLS, name, UNVERIFIED, '`run` must be a non-empty list [command, ...args]');
        return;
      }
      const result = cmd(entry.run[0], entry.run.slice(1), { timeout: Number(entry.timeout_ms) > 0 ? Number(entry.timeout_ms) : 15000 });
      const fix = compact(entry.hint) ?? `Install or fix \`${entry.run[0]}\`.`;
      if (result.missing) add(G_TOOLS, name, PROBLEM, `${entry.run[0]} not found on PATH`, fix);
      else if (result.timedOut) add(G_TOOLS, name, PROBLEM, `\`${entry.run.join(' ')}\` exceeded the time limit`, fix);
      else if (result.status !== 0) add(G_TOOLS, name, PROBLEM, `\`${entry.run.join(' ')}\` exited with code ${result.status}${firstLine(result.stderr || result.stdout) ? `: ${firstLine(result.stderr || result.stdout)}` : ''}`, fix);
      else if (entry.min_version != null) {
        const required = parseVersion(entry.min_version);
        const found = parseVersion(result.stdout);
        if (!required) add(G_TOOLS, name, UNVERIFIED, `invalid min_version: "${String(entry.min_version).slice(0, 40)}" (use dot-separated numbers)`);
        else if (!found) add(G_TOOLS, name, UNVERIFIED, `could not read a version from the output of \`${entry.run.join(' ')}\`: ${firstLine(result.stdout)}`, fix);
        else if (compareVersions(found, required) < 0) add(G_TOOLS, name, PROBLEM, `version ${found.join('.')} installed; the project requires ${required.join('.')} or later`, fix);
        else add(G_TOOLS, name, OK, `${firstLine(result.stdout)} (minimum ${required.join('.')})`);
      }
      else add(G_TOOLS, name, OK, firstLine(result.stdout) || 'command ran successfully');
    });
  });

  // ---- GitHub (card provider, repository and board) -------------------------------------------------------------------
  const G_GITHUB = 'GitHub: authentication, repository and board';
  guard(G_GITHUB, 'Card provider', () => {
    const provider = project.work_items?.provider;
    const repository = compact(project.work_items?.repository);
    if (provider !== 'github-issues' || !repository) {
      add(G_GITHUB, 'Card provider', UNVERIFIED, provider ? `provider "${provider}" has no diagnosis check yet` : 'work_items.provider/repository are not configured in .agents/project.json');
      return;
    }
    const version = cmd('gh', ['--version']);
    if (version.missing) {
      add(G_GITHUB, 'GitHub CLI (gh)', PROBLEM, 'gh not found on PATH', 'Install GitHub CLI (https://cli.github.com/) and run `gh auth login`.');
      add(G_GITHUB, 'Repository and board access', UNVERIFIED, 'depends on gh');
      return;
    }
    add(G_GITHUB, 'GitHub CLI (gh)', OK, firstLine(version.stdout));
    // A single query proves authentication and access. `gh auth status` is not used: it fails if ANY configured account/host
    // is invalid, even when this repository's account works (false problem).
    const repo = cmd('gh', ['repo', 'view', repository, '--json', 'nameWithOwner,viewerPermission']);
    if (repo.status !== 0) {
      if (unreachable(repo)) add(G_GITHUB, `Repository access ${repository}`, UNVERIFIED, 'no network or timed out while querying GitHub', 'Retry with network access.');
      else if (AUTH_FAILURE.test(repo.stderr)) add(G_GITHUB, 'GitHub authentication', PROBLEM, 'gh is not authenticated for this repository', 'Run `gh auth login` (account with repository access).');
      else add(G_GITHUB, `Repository access ${repository}`, PROBLEM, firstLine(repo.stderr), 'Use an account with repository access (`gh auth login`) or check work_items.repository.');
      if (repo.status !== 0 && (unreachable(repo) || AUTH_FAILURE.test(repo.stderr))) { add(G_GITHUB, 'Project board', UNVERIFIED, 'depends on repository access'); return; }
    } else {
      add(G_GITHUB, 'GitHub authentication', OK, 'gh authenticated (credentials not shown)');
      const permission = JSON.parse(repo.stdout).viewerPermission;
      const writable = ['WRITE', 'MAINTAIN', 'ADMIN'].includes(permission);
      add(G_GITHUB, `Repository access ${repository}`, writable ? OK : PROBLEM, `permission ${permission}${writable ? '' : ' (the flow publishes branches and comments on cards)'}`, writable ? null : 'Obtain write permission on the repository.');
    }

    const board = profileData?.github?.project;
    if (!board?.owner || !board?.number) {
      add(G_GITHUB, 'Project board', UNVERIFIED, profileNote ?? 'profile has no github.project.owner/number');
      return;
    }
    const fields = cmd('gh', ['project', 'field-list', String(board.number), '--owner', String(board.owner), '--format', 'json']);
    if (fields.status !== 0) {
      const scope = /scope|\bproject\b.*(?:permission|required)/i.test(fields.stderr);
      add(G_GITHUB, `Board access "${board.name ?? board.number}"`, unreachable(fields) ? UNVERIFIED : PROBLEM, firstLine(fields.stderr) || (fields.timedOut ? 'timed out while querying the board' : 'failure with no gh message'),
        scope ? 'Run `gh auth refresh -s project` to grant the project scope.' : unreachable(fields) ? 'Retry with network access.' : 'Check github.project (owner/number) in the profile and permission on the board.');
      return;
    }
    add(G_GITHUB, `Board access "${board.name ?? board.number}"`, OK, 'board fields read');
    if (!deps.checkBoard) { add(G_GITHUB, 'Required board columns', UNVERIFIED, 'the project did not supply a column checker (--apply checks them when moving the card)'); return; }
    try {
      deps.checkBoard(board, JSON.parse(fields.stdout));
      add(G_GITHUB, 'Required board columns', OK, 'ten columns and IDs match the profile');
    } catch (error) {
      add(G_GITHUB, 'Required board columns', PROBLEM, firstLine(error.message), 'Adjust status_values/status_ids in the project profile or create the column on the board (never recreate existing options).');
    }
  });

  // ---- Git: remote, base, identity and hooks --------------------------------------------------------------------------
  const G_GIT = 'Git';
  guard(G_GIT, 'Git repository', () => {
    const top = cmd('git', ['rev-parse', '--show-toplevel']);
    if (top.status !== 0) { add(G_GIT, 'Git repository', PROBLEM, 'the folder is not a Git repository', 'Run inside the project checkout (or use --root).'); return; }
    add(G_GIT, 'Git repository', OK, 'valid checkout');

    // `origin` is the package default remote (entry queries `origin` and the close `gitAdapter` publishes to it).
    const repository = compact(project.work_items?.repository);
    const origin = cmd('git', ['remote', 'get-url', 'origin']);
    if (origin.status !== 0) add(G_GIT, 'origin remote', PROBLEM, 'origin remote missing (package default for querying and publishing branches)', 'Configure the remote: `git remote add origin <repository url>`.');
    else if (!repository) add(G_GIT, 'origin remote', UNVERIFIED, 'work_items.repository is not configured: nothing to compare');
    else {
      // Only owner/name goes to the report: the URL may carry a credential.
      const actual = /[:/]([^/:]+\/[^/]+?)(?:\.git)?\/?$/.exec(origin.stdout.trim())?.[1];
      if (!actual) add(G_GIT, 'origin remote', UNVERIFIED, 'the origin URL is not in owner/repository form; it was not compared with work_items.repository');
      else if (actual.toLowerCase() === repository.toLowerCase()) add(G_GIT, 'origin remote', OK, `points to ${actual}`);
      // A mismatch does not prove an error: a fork or mirror flow is not verifiable here and the package neither declares nor forbids it.
      else add(G_GIT, 'origin remote', UNVERIFIED, `points to ${actual}, and cards belong to ${repository}. Entry looks for branches on origin and PRs on ${repository}; if origin is an intentional fork or mirror, nothing to fix.`, `If unintentional: git remote set-url origin <url of ${repository}>.`);
    }

    const base = compact(profileData?.git?.base_branch);
    if (!base) add(G_GIT, 'Integration base branch', UNVERIFIED, profileNote ?? 'profile has no git.base_branch');
    else {
      const ref = cmd('git', ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${base}`]);
      add(G_GIT, 'Integration base branch', ref.status === 0 ? OK : PROBLEM, ref.status === 0 ? `origin/${base} present` : `origin/${base} missing in this checkout`, ref.status === 0 ? null : `git fetch origin ${base}`);
    }

    // Close and commits need identity; Git config or the variables Git itself honours are valid.
    const env = deps.env ?? process.env;
    const has = (key, ...variables) => compact(cmd('git', ['config', '--get', key]).stdout) || variables.every(variable => compact(env[variable]));
    const missing = [['user.name', 'GIT_AUTHOR_NAME', 'GIT_COMMITTER_NAME'], ['user.email', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_EMAIL']].filter(([key, ...variables]) => !has(key, ...variables)).map(([key]) => key);
    add(G_GIT, 'Commit identity', missing.length ? PROBLEM : OK, missing.length ? `not configured: ${missing.join(', ')}` : 'name and email are set (values not shown)', missing.length ? 'git config --global user.name "Your Name" && git config --global user.email "you@example.com"' : null);
    // Versioned hooks are NOT checked here: where they live (.githooks, husky, other) is a project convention, not a Harness
    // contract. A project that depends on them declares them in `doctor.checks`.
  });

  return finish(checks);
}

function finish(checks) {
  const summary = { ok: 0, problem: 0, unverified: 0 };
  for (const item of checks) summary[item.status] += 1;
  return { status: summary.problem ? PROBLEM : OK, summary, checks };
}

const LABEL = { [OK]: '[ok]      ', [PROBLEM]: '[PROBLEM] ', [UNVERIFIED]: '[?]       ' };

export function formatReport(report, root = process.cwd()) {
  const lines = [`Harness environment diagnosis — ${basename(resolve(root))}`, ''];
  let group = null;
  for (const item of report.checks) {
    if (item.group !== group) { if (group !== null) lines.push(''); group = item.group; lines.push(group); }
    lines.push(`  ${LABEL[item.status]} ${item.title}${item.detail ? ` — ${item.detail}` : ''}`);
    if (item.fix) lines.push(`             ${item.status === UNVERIFIED ? 'Suggestion' : 'How to fix'}: ${item.fix}`);
  }
  const { ok, problem, unverified } = report.summary;
  lines.push('', `Summary: ${ok} passed, ${problem} problem(s), ${unverified} unverified ([?] = could not conclude; not an error).`);
  lines.push(problem ? 'Result: there are problems to fix before starting cards in this environment.' : 'Result: no problems found.');
  return lines.join('\n');
}

export function parseArgs(argv) {
  const options = { json: false, root: null };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') options.json = true;
    else if (arg === '--root') {
      if (index + 1 >= argv.length || argv[index + 1].startsWith('--')) throw new Error('--root requires a directory.');
      options.root = argv[(index += 1)];
    } else throw new Error(`Unknown argument: ${arg}. Usage: doctor [--json] [--root <folder>].`);
  }
  return options;
}

// Command-line entry; `deps.checkBoard` lets the project supply the column checker it already has.
export function main(argv, { root: defaultRoot = process.cwd(), out = console.log, err = console.error, run, deps = {}, project, profile } = {}) {
  let options;
  try { options = parseArgs(argv); } catch (error) { err(error.message); return 1; }
  const root = resolve(options.root ?? defaultRoot);
  if (!existsSync(root)) { err(`Folder does not exist: ${root}`); return 1; }
  const report = runDoctor({ root, project, profile, run, deps });
  out(options.json ? JSON.stringify(report, null, 2) : formatReport(report, root));
  return report.status === PROBLEM ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
