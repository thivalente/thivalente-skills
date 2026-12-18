// Observable executor of own processes. No dependencies, no global state.
// Windows first (PowerShell/CIM + taskkill); POSIX uses a process group (detached + kill -pid) and `ps` (never run here).
// Does not decide flow: only starts, observes, kills the tree and reports. The caller records in the journal.
//
// runProcess contract:
//  - onSpawn({pid, startedAtMs, command, provisional:true}) runs SYNCHRONOUSLY right after spawn (provisional start = Date.now()
//    before spawn; identity comparison allows ±START_TOLERANCE_MS). If it throws, the process is killed (spawn_error).
//  - onIdentity({pid, startedAtMs}) comes later, with the real OS creation time; it is not called if that cannot be obtained.
//  - While the process runs, the tree is observed in chained queries (no overlap; wait ≈ query duration).
//    Every descendant already seen is accumulated as {pid, startedAtMs}; onTree(full accumulated list) is called as it grows.
//    The result has tree = accumulated and leftovers = who of the accumulated still lived (pid+start) after exit and was killed
//    at the end (leftovers only lists what could NOT be killed).
// Residual limit (not removable without an OS hook): a descendant that is born and dies between two queries is never seen; and a grandchild
// created after the last query whose intermediate died before the next query has no traceable parent and escapes
// (neither tree nor leftovers show it). A dead parent is never followed via a stale ppid (reused-pid risk).
import { spawn, execFile } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, resolve as resolvePath, extname, isAbsolute, basename } from 'node:path';

const WIN = process.platform === 'win32';
// Tolerance when comparing start time: CIM gives ms; `ps lstart` gives seconds.
export const START_TOLERANCE_MS = 2000;
const DEFAULT_MAX_BYTES = 1024 * 1024;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function capture(file, args, timeout = 20000) {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) =>
      resolve({ ok: !err, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') }));
  });
}

const sameStart = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= START_TOLERANCE_MS;

// Map pid -> {pid, ppid, startMs} of every process on the system.
async function snapshot() {
  const map = new Map();
  if (WIN) {
    const script = "Get-CimInstance Win32_Process | Where-Object { $_.CreationDate } | ForEach-Object { '{0} {1} {2}' -f $_.ProcessId, $_.ParentProcessId, ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() }";
    const r = await capture('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script]);
    for (const line of r.stdout.split(/\r?\n/)) {
      const m = /^(\d+) (\d+) (\d+)$/.exec(line.trim());
      if (m) map.set(+m[1], { pid: +m[1], ppid: +m[2], startMs: +m[3] });
    }
  } else {
    const r = await capture('ps', ['-A', '-o', 'pid=,ppid=,lstart=']);
    for (const line of r.stdout.split(/\r?\n/)) {
      const m = /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(line);
      const startMs = m ? Date.parse(m[3]) : NaN;
      if (m && Number.isFinite(startMs)) map.set(+m[1], { pid: +m[1], ppid: +m[2], startMs });
    }
  }
  return map;
}

// Descendants (recursive by ParentProcessId). A child counts only if it was born after the parent (avoids reused pids).
function descendants(snap, rootPid, rootStartMs) {
  const out = [];
  const seen = new Set([rootPid]);
  const queue = [{ pid: rootPid, startMs: snap.get(rootPid)?.startMs ?? rootStartMs }];
  while (queue.length) {
    const parent = queue.shift();
    for (const p of snap.values()) {
      if (p.ppid !== parent.pid || seen.has(p.pid)) continue;
      if (Number.isFinite(parent.startMs) && p.startMs < parent.startMs - START_TOLERANCE_MS) continue;
      seen.add(p.pid);
      out.push(p);
      queue.push(p);
    }
  }
  return out;
}

const keyOf = (pid, startMs) => `${pid}:${startMs}`;
const ident = (p) => ({ pid: p.pid, startedAtMs: p.startMs });
const rootsOf = (target) => (Array.isArray(target) ? target : [target]).filter((r) => r && Number.isFinite(r.pid));

// New descendants (not yet known) of the root and of each known process that is still alive with the same identity.
// Expands only from live known processes: a dead parent with a possibly reused pid is not followed.
function discover(snap, rootPid, rootStartMs, known) {
  const found = new Map();
  const expand = (pid, startMs) => {
    for (const d of descendants(snap, pid, startMs)) if (!known.has(keyOf(d.pid, d.startMs))) found.set(keyOf(d.pid, d.startMs), d);
  };
  expand(rootPid, rootStartMs);
  for (const e of known.values()) {
    const cur = snap.get(e.pid);
    if (cur && sameStart(cur.startMs, e.startedAtMs)) expand(cur.pid, cur.startMs);
  }
  return [...found.values()];
}

export async function getProcessInfo(pid) {
  return (await snapshot()).get(pid) ?? null;
}

// Descendant pids of `pid` (not including itself). Optional `startedAtMs` reinforces the reuse guard.
export async function listTree(pid, { startedAtMs } = {}) {
  return descendants(await snapshot(), pid, startedAtMs).map((p) => p.pid);
}

// Alive only if the pid exists AND the creation time matches (a reused pid is NOT the same process).
export async function isAlive(pid, startedAtMs) {
  const info = await getProcessInfo(pid);
  return !!info && sameStart(info.startMs, startedAtMs);
}

function killOne(pid, tree) {
  if (WIN) return capture('taskkill', ['/PID', String(pid), ...(tree ? ['/T'] : []), '/F'], 15000);
  try { if (tree) process.kill(-pid, 'SIGKILL'); } catch { /* no group */ }
  try { process.kill(pid, 'SIGKILL'); } catch { /* already dead */ }
  return Promise.resolve();
}

// Shortcut for an already observed own process: re-checks PID and creation on
// Windows before asking the OS to kill the tree. Does not replace killTree:
// tracking and cleanup of known descendants continue in parallel.
export async function stopObservedRoot(pid, startedAtMs) {
  if (!WIN || !Number.isInteger(pid) || pid <= 0 || !Number.isFinite(startedAtMs)) return [];
  // Toolhelp is local and does not depend on CIM enumeration. Snapshot before
  // kill: processes that appeared since the last observation are not lost.
  const script = `
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class HarnessTreeSnapshot {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public struct Entry {
    public uint size, usage, pid; public IntPtr heap; public uint module, threads, parent;
    public int priority; public uint flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst=260)] public string exe;
  }
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool Process32FirstW(IntPtr h, ref Entry e);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool Process32NextW(IntPtr h, ref Entry e);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  public static Entry[] Read() {
    var h=CreateToolhelp32Snapshot(2,0); if(h==new IntPtr(-1)) throw new System.ComponentModel.Win32Exception();
    try { var list=new List<Entry>(); var e=new Entry(); e.size=(uint)Marshal.SizeOf(typeof(Entry));
      if(Process32FirstW(h,ref e)) do { list.Add(e); e.size=(uint)Marshal.SizeOf(typeof(Entry)); } while(Process32NextW(h,ref e));
      return list.ToArray(); } finally { CloseHandle(h); }
  }
}
'@
$root=Get-Process -Id ${pid} -ErrorAction SilentlyContinue
if (-not $root -or [Math]::Abs(([DateTimeOffset]$root.StartTime).ToUnixTimeMilliseconds()-${Math.trunc(startedAtMs)}) -gt ${START_TOLERANCE_MS}) { exit }
$taken=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); $all=[HarnessTreeSnapshot]::Read(); $queue=New-Object 'System.Collections.Generic.Queue[System.UInt32]'; $queue.Enqueue(${pid}); $seen=@{ '${pid}'=$true }
while ($queue.Count -gt 0) { $parent=$queue.Dequeue(); foreach ($e in $all) { if ($e.parent -eq $parent -and -not $seen.ContainsKey([string]$e.pid)) { $seen[[string]$e.pid]=$true; $p=Get-Process -Id $e.pid -ErrorAction SilentlyContinue; if ($p) { try { $created=([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds(); if ($created -le $taken) { $queue.Enqueue($e.pid); '{0} {1} {2}' -f $e.pid,$e.parent,$created } } catch {} } } } }
$root=Get-Process -Id ${pid} -ErrorAction SilentlyContinue
if ($root -and [Math]::Abs(([DateTimeOffset]$root.StartTime).ToUnixTimeMilliseconds()-${Math.trunc(startedAtMs)}) -le ${START_TOLERANCE_MS}) { & taskkill /PID ${pid} /T /F | Out-Null }
`;
  const r = await capture('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], 10000);
  if (!r.ok) return [];
  const snap = new Map([[pid, { pid, ppid: 0, startMs: startedAtMs }]]);
  for (const line of r.stdout.split(/\r?\n/)) {
    const m = /^(\d+) (\d+) (\d+)$/.exec(line.trim());
    if (m) snap.set(+m[1], { pid: +m[1], ppid: +m[2], startMs: +m[3] });
  }
  return descendants(snap, pid, startedAtMs).map(ident);
}

// Kill the tree of a process `{pid, startedAtMs}` or of a list of them (e.g. `tree` from runProcess).
// Each item is killed only if pid AND start match; a reused pid is refused. Never kills by port or by name.
// Devolve {refused?, observed, killed, leftovers (pids), procs, leftoverProcs ({pid,startedAtMs})}.
export async function killTree(target) {
  const roots = rootsOf(target);
  const snap = await snapshot();
  const targets = new Map();
  const live = [];
  let refused = 0;
  for (const r of roots) {
    const cur = snap.get(r.pid);
    if (cur && !sameStart(cur.startMs, r.startedAtMs)) { refused++; continue; }
    if (cur) { targets.set(r.pid, cur); live.push(r.pid); }
    for (const d of descendants(snap, r.pid, r.startedAtMs)) targets.set(d.pid, d);
  }
  if (!targets.size && refused) return { refused: 'pid_reused', observed: [], killed: [], leftovers: [], procs: [], leftoverProcs: [] };
  const rootPids = new Set(roots.map((r) => r.pid));
  const observed = [...targets.keys()].filter((p) => !rootPids.has(p));
  await Promise.all(live.map((p) => killOne(p, true)));
  let alive = [];
  for (let attempt = 0; attempt < 6; attempt++) {
    await sleep(attempt === 0 ? 50 : 150);
    const s = await snapshot();
    const more = [];
    for (const r of roots) more.push(...descendants(s, r.pid, r.startedAtMs));
    for (const t of [...targets.values()]) if (s.get(t.pid)?.startMs === t.startMs) more.push(...descendants(s, t.pid, t.startMs));
    for (const d of more) if (!targets.has(d.pid)) { targets.set(d.pid, d); if (!rootPids.has(d.pid)) observed.push(d.pid); }
    alive = [...targets.values()].filter((t) => s.get(t.pid)?.startMs === t.startMs);
    if (!alive.length) break;
    await Promise.all(alive.map((t) => killOne(t.pid, false)));
  }
  const leftovers = alive.map((t) => t.pid);
  return {
    observed,
    killed: [...targets.keys()].filter((p) => !leftovers.includes(p)),
    leftovers,
    procs: [...targets.values()].map(ident),
    leftoverProcs: alive.map(ident),
  };
}

// Recovery after a coordinator crash: informational only; the coordinator decides to wait or kill (killTree).
// Accepts `{pid, startedAtMs}` (returns {alive, reason|tree}) or a list (returns {alive, tree, entries}); in a list,
// alive = some live item with matching identity, and tree = pids of live items and their descendants.
export async function reapOrphan(target) {
  const snap = await snapshot();
  const check = ({ pid, startedAtMs }) => {
    const info = snap.get(pid);
    if (!info) return { pid, startedAtMs, alive: false, reason: 'not_found' };
    if (!sameStart(info.startMs, startedAtMs)) return { pid, startedAtMs, alive: false, reason: 'pid_reused' };
    return { pid, startedAtMs, alive: true, tree: descendants(snap, pid, startedAtMs).map((p) => p.pid) };
  };
  if (!Array.isArray(target)) {
    const { pid, startedAtMs, ...rest } = check(target);
    return rest;
  }
  const entries = target.map(check);
  const alive = entries.filter((e) => e.alive);
  const tree = [...new Set(alive.flatMap((e) => [e.pid, ...e.tree]))];
  return { alive: alive.length > 0, tree, entries: entries.map(({ tree: _t, ...e }) => e) };
}

function makeSink(max, stream, onOutput) {
  const chunks = [];
  let size = 0;
  let truncated = false;
  return {
    push(buf) {
      try { onOutput?.({ stream, chunk: buf.toString('utf8') }); } catch { /* observer must not interfere */ }
      if (size < max) {
        const take = buf.subarray(0, max - size);
        chunks.push(take);
        size += take.length;
        if (take.length < buf.length) truncated = true;
      } else truncated = true;
    },
    text() {
      const s = Buffer.concat(chunks).toString('utf8');
      return truncated ? `${s}\n[... output truncated at ${max} bytes ...]` : s;
    },
  };
}

// Resolve `command` as Windows would (PATH + PATHEXT), WITHOUT a shell. Resolution is Windows-only; on POSIX it returns the command
// as given (spawn resolves via PATH). A command with a path separator is not searched on PATH.
// Returns {path, ext, kind}: kind 'exe' (.exe/.com: direct executable), 'shim' (.cmd/.bat: needs a shell, which is NEVER used
// here; brings `script`, the .js the shim invokes with node, or null if unrecognizable) or 'other'; or null if not found.
// `platform` is injectable for tests.
// npm/pnpm/corepack/cmd-shim generated .cmd/.bat (npm, npx, pnpm...): the only line that matters is the last
// that forwards `%*`, in the form `<node> "<shim dir>\<script>.js" %*`. The script may be a literal or a variable defined
// in `SET "VAR=%~dp0\...js"` (npm/npx). Only that pattern is recognized: the .js is read from the shim file itself (already on
// PATH) and relative to its directory; nothing is interpreted by a shell, arguments never pass through cmd.exe. Any other
// logic (arbitrary .cmd) returns null and stays refused. Limit: npm's optional divert to the user-prefix npm
// (`npm-prefix.js`) is not reproduced; the npm next to the shim is used.
const DP0 = String.raw`(?:%~dp0|%dp0%)[\\/]*`;
const SCRIPT_PATH = String.raw`([^"%&|<>^*?]+\.(?:c|m)?js)`;
const NODE_LAUNCHER = /^(?:(?:%~dp0|%dp0%)[\\/]*)?node(?:\.exe)?$|^%(?:NODE_EXE|_prog)%$/i;
export function nodeShimScript(shimPath, { read = (p) => readFileSync(p, 'utf8') } = {}) {
  let text;
  try { text = read(shimPath); } catch { return null; }
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const last = lines.filter((l) => /%\*$/.test(l)).at(-1);
  const m = last && /(?:^|[\s&|])("[^"]+"|\S+)\s+"([^"]+)"\s+%\*$/.exec(last);
  if (!m || !NODE_LAUNCHER.test(m[1].replace(/"/g, ''))) return null;
  let target = m[2];
  const variable = /^%([A-Za-z_][A-Za-z0-9_]*)%$/.exec(target);
  if (variable) {
    const def = lines.map((l) => new RegExp(`^(?:@)?SET\\s+"${variable[1]}=(${DP0}${SCRIPT_PATH})"$`, 'i').exec(l)).find(Boolean);
    target = def?.[1];
  }
  const rel = target && new RegExp(`^${DP0}${SCRIPT_PATH}$`).exec(target)?.[1];
  if (!rel) return null;
  const script = resolvePath(dirname(shimPath), rel.replace(/\\/g, '/')); // portable: `\` is not a separator on POSIX
  return existsSync(script) ? script : null;
}

export function resolveCommand(command, { env = process.env, platform = process.platform } = {}) {
  if (platform !== 'win32') return { path: command, ext: extname(command).toLowerCase(), kind: 'other' };
  const kindOf = (ext) => (['.exe', '.com'].includes(ext) ? 'exe' : ['.cmd', '.bat'].includes(ext) ? 'shim' : 'other');
  const isFile = (f) => { try { return statSync(f).isFile(); } catch { return false; } };
  const hit = (f) => {
    const ext = extname(f).toLowerCase();
    const kind = kindOf(ext);
    return kind === 'shim' ? { path: f, ext, kind, script: nodeShimScript(f) } : { path: f, ext, kind };
  };
  const key = (n) => Object.keys(env).find((k) => k.toUpperCase() === n);
  const exts = String(env[key('PATHEXT')] ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean);
  const hasDir = /[\\/]/.test(command) || isAbsolute(command);
  const dirs = hasDir ? [''] : String(env[key('PATH')] ?? '').split(';').filter(Boolean);
  const hasExt = extname(command) !== '' && exts.some((e) => e.toLowerCase() === extname(command).toLowerCase());
  for (const dir of dirs) {
    const base = hasDir ? command : join(dir, command);
    if (hasExt && isFile(base)) return hit(base);
    for (const e of exts) if (isFile(base + e)) return hit(base + e);
    if (hasDir && isFile(base)) return hit(base); // explicit path without a known extension: keep as given
  }
  return null;
}

// Run an own process and return an observable result. No implicit shell (shell:false).
// `env` is merged onto process.env. Hook contract: see the file header.
export async function runProcess({
  command, args = [], cwd, env, timeoutMs, input, signal, onSpawn, onIdentity, onTree, onOutput, maxOutputBytes = DEFAULT_MAX_BYTES,
} = {}) {
  const base = { exitCode: null, signal: null, stdout: '', stderr: '', pid: null, tree: [], leftovers: [] };
  const tBefore = Date.now();
  if (signal?.aborted) return { ...base, status: 'cancelled', startedAtMs: tBefore, endedAtMs: Date.now() };

  const fullEnv = { ...process.env };
  if (env) {
    for (const [key, value] of Object.entries(env)) {
      if (WIN) for (const existing of Object.keys(fullEnv)) if (existing.toUpperCase() === key.toUpperCase()) delete fullEnv[existing];
      fullEnv[key] = value;
    }
  }
  // Windows: .cmd/.bat only run via a shell, and a shell is forbidden here. A shim matching `node <script>.js %*` (npm, pnpm...)
  // runs as `node <script> ...args` (no shell, args intact); any other becomes an ENVIRONMENT error, no process created.
  if (WIN) {
    const found = resolveCommand(command, { env: fullEnv });
    if (found?.kind === 'shim') {
      if (!found.script) {
        return { ...base, status: 'spawn_error', error: 'shim_cmd_sem_shell', shimPath: found.path, command: basename(command),
          detail: `"${command}" resolves to shim ${found.path}, which does not follow the "node <script>.js %*" pattern; use the real executable instead of the .cmd`, startedAtMs: tBefore, endedAtMs: Date.now() };
      }
      args = [found.script, ...args];
      command = process.execPath;
    } else if (found && !isAbsolute(command)) command = found.path; // .exe/.com found on PATH: run directly
  }
  const child = spawn(command, args, {
    cwd,
    env: fullEnv,
    shell: false,
    windowsHide: true,
    detached: !WIN,
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
  });
  const exited = new Promise((resolve) => {
    child.once('error', (error) => resolve({ error }));
    child.once('exit', (code, sig) => resolve({ code, sig }));
  });
  const closed = new Promise((resolve) => child.once('close', resolve));
  if (child.pid === undefined) {
    const r = await exited;
    return { ...base, status: 'spawn_error', error: r.error?.message ?? 'failed to start', errorCode: r.error?.code ?? null, startedAtMs: tBefore, endedAtMs: Date.now() };
  }

  const pid = child.pid;
  const out = makeSink(maxOutputBytes, 'stdout', onOutput);
  const err = makeSink(maxOutputBytes, 'stderr', onOutput);
  child.stdout.on('data', (b) => out.push(b));
  child.stderr.on('data', (b) => err.push(b));
  if (input !== undefined) {
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  }

  let startedAtMs = tBefore;
  let reason = null;
  let hookError = null;
  let killing = null;
  let quickStop = null;
  const known = new Map(); // accumulated seen descendants: key pid:start -> {pid, startedAtMs}
  const treeList = () => [...known.values()];
  const kill = () => {
    if (!killing) {
      // The process and already observed descendants stay recorded in the
      // accumulator even if taskkill finishes before the next CIM query.
      if (WIN && identified && child.exitCode === null && child.signalCode === null)
        quickStop = stopObservedRoot(pid, startedAtMs);
      killing = killTree([{ pid, startedAtMs }, ...treeList()]);
    }
    return killing;
  };
  const add = (procs) => {
    let grew = false;
    for (const p of procs) {
      if (p.pid === pid) continue;
      const k = keyOf(p.pid, p.startedAtMs);
      if (!known.has(k)) { known.set(k, { pid: p.pid, startedAtMs: p.startedAtMs }); grew = true; }
    }
    if (grew) { try { onTree?.(treeList()); } catch { /* observer must not interfere */ } }
  };
  const absorb = (snap) => {
    const root = snap.get(pid);
    if (root && !identified && root.startMs >= tBefore - START_TOLERANCE_MS) {
      identified = true;
      startedAtMs = root.startMs;
      try { onIdentity?.({ pid, startedAtMs }); } catch { /* identity is best-effort */ }
    }
    add(discover(snap, pid, startedAtMs, known).map(ident));
  };
  let identified = false;

  // Synchronous onSpawn, before any wait: there is no window where the process exists unknown to the caller.
  const failHook = (e) => { hookError = e; reason ??= 'spawn_error'; kill(); };
  let hookPending = Promise.resolve();
  if (onSpawn) {
    try {
      const p = onSpawn({ pid, startedAtMs: tBefore, command, provisional: true });
      if (p && typeof p.then === 'function') hookPending = p.then(() => {}, failHook);
    } catch (e) { failHook(e); }
  }

  // Periodic tree observation: chained queries, no overlap; pause ≈ duration of the previous query.
  let done = false;
  let wake;
  const woken = new Promise((r) => { wake = r; });
  const watcher = (async () => {
    while (!done) {
      const t0 = Date.now();
      absorb(await snapshot());
      if (done) break;
      let timer;
      await Promise.race([woken, new Promise((r) => { timer = setTimeout(r, Math.max(100, Date.now() - t0)); })]);
      clearTimeout(timer);
    }
  })();

  const terminate = (r) => { reason ??= r; return kill(); };
  const timer = timeoutMs > 0 ? setTimeout(() => { terminate('timeout'); }, timeoutMs) : null;
  const onAbort = () => { terminate('cancelled'); };
  signal?.addEventListener('abort', onAbort, { once: true });

  const r = await exited;
  clearTimeout(timer);
  signal?.removeEventListener('abort', onAbort);
  done = true;
  wake();
  await watcher;
  await hookPending;
  if (quickStop) add(await quickStop);
  const stopped = killing ? await killing : null;
  if (stopped) add(stopped.procs);

  // End: last observation, then kill everything the accumulator still shows alive with a matching identity.
  const snap = await snapshot();
  absorb(snap);
  const alive = treeList().filter((e) => sameStart(snap.get(e.pid)?.startMs, e.startedAtMs));
  const kr = alive.length ? await killTree(alive) : null;
  if (kr) add(kr.procs);
  await Promise.race([closed, sleep(500)]);
  child.stdout.destroy();
  child.stderr.destroy();

  const result = {
    ...base,
    status: reason ?? 'exited',
    exitCode: r.code ?? null,
    signal: r.sig ?? null,
    startedAtMs,
    endedAtMs: Date.now(),
    stdout: out.text(),
    stderr: err.text(),
    pid,
    tree: treeList(),
    leftovers: kr?.leftoverProcs ?? (stopped?.leftoverProcs ?? []).filter((p) => sameStart(snap.get(p.pid)?.startMs, p.startedAtMs)),
  };
  if (hookError) result.error = `onSpawn falhou: ${hookError?.message ?? hookError}`;
  if (r.error) result.error = r.error.message;
  return result;
}
