// Executor observável de processos próprios. Sem dependências, sem estado global.
// Windows primeiro (PowerShell/CIM + taskkill); POSIX usa grupo de processos (detached + kill -pid) e `ps` (nunca executado aqui).
// Não decide fluxo: apenas inicia, observa, encerra a árvore e relata. Quem registra no diário é o chamador.
//
// Contrato de runProcess:
//  - onSpawn({pid, startedAtMs, command, provisional:true}) roda SÍNCRONO logo após o spawn (início provisório = Date.now()
//    antes do spawn; a comparação de identidade tolera ±START_TOLERANCE_MS). Se lançar, o processo é encerrado (spawn_error).
//  - onIdentity({pid, startedAtMs}) vem depois, com o horário real de criação do SO; não é chamado se não for obtido.
//  - Enquanto o processo roda, a árvore é observada em consultas encadeadas (sem sobreposição; espera ≈ duração da consulta).
//    Todo descendente já visto é acumulado como {pid, startedAtMs}; onTree(lista completa acumulada) é chamado ao crescer.
//    O resultado traz tree = acumulado e leftovers = quem do acumulado ainda vivia (pid+início) após o término e foi encerrado
//    ao final (leftovers só lista o que NÃO conseguiu ser encerrado).
// Limite residual (não eliminável sem hook do SO): descendente que nasce e morre entre duas consultas nunca é visto; e um neto
// criado depois da última consulta cujo intermediário morreu antes da próxima consulta fica sem pai rastreável e escapa
// (nem tree nem leftovers o mostram). Pai morto nunca é seguido por ppid obsoleto (risco de pid reutilizado).
import { spawn, execFile } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, resolve as resolvePath, extname, isAbsolute, basename } from 'node:path';

const WIN = process.platform === 'win32';
// Tolerância na comparação do horário de início: o CIM dá ms; `ps lstart` dá segundos.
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

// Mapa pid -> {pid, ppid, startMs} de todos os processos do sistema.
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

// Descendentes (recursivo por ParentProcessId). Um filho só conta se nasceu depois do pai (evita pid reutilizado).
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

// Novos descendentes (ainda não conhecidos) da raiz e de cada processo conhecido que continua vivo com a mesma identidade.
// Só expande a partir de processos conhecidos vivos: pai morto com pid possivelmente reutilizado não é seguido.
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

// Pids descendentes de `pid` (sem incluir o próprio). `startedAtMs` opcional reforça a guarda contra reutilização.
export async function listTree(pid, { startedAtMs } = {}) {
  return descendants(await snapshot(), pid, startedAtMs).map((p) => p.pid);
}

// Vivo somente se o pid existe E o horário de criação confere (pid reutilizado NÃO é o mesmo processo).
export async function isAlive(pid, startedAtMs) {
  const info = await getProcessInfo(pid);
  return !!info && sameStart(info.startMs, startedAtMs);
}

function killOne(pid, tree) {
  if (WIN) return capture('taskkill', ['/PID', String(pid), ...(tree ? ['/T'] : []), '/F'], 15000);
  try { if (tree) process.kill(-pid, 'SIGKILL'); } catch { /* sem grupo */ }
  try { process.kill(pid, 'SIGKILL'); } catch { /* já morto */ }
  return Promise.resolve();
}

// Atalho para processo próprio já observado: confere novamente PID e criação no
// Windows antes de pedir ao SO que encerre a árvore. Não substitui killTree:
// o rastreio e a limpeza dos descendentes conhecidos continuam em paralelo.
export async function stopObservedRoot(pid, startedAtMs) {
  if (!WIN || !Number.isInteger(pid) || pid <= 0 || !Number.isFinite(startedAtMs)) return [];
  // Toolhelp é local e não depende da enumeração CIM. Faz o retrato antes de
  // encerrar: processos que surgiram desde a última observação não se perdem.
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

// Encerra a árvore de um processo `{pid, startedAtMs}` ou de uma lista deles (ex.: `tree` de runProcess).
// Cada item só é encerrado se pid E início conferem; pid reutilizado é recusado. Nunca mata por porta nem por nome.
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

// Recuperação após queda do coordenador: só informa; quem decide esperar ou encerrar é o coordenador (killTree).
// Aceita `{pid, startedAtMs}` (devolve {alive, reason|tree}) ou lista (devolve {alive, tree, entries}); em lista,
// alive = algum item vivo com identidade conferida, e tree = pids dos itens vivos e seus descendentes.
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
      try { onOutput?.({ stream, chunk: buf.toString('utf8') }); } catch { /* observador não interfere */ }
      if (size < max) {
        const take = buf.subarray(0, max - size);
        chunks.push(take);
        size += take.length;
        if (take.length < buf.length) truncated = true;
      } else truncated = true;
    },
    text() {
      const s = Buffer.concat(chunks).toString('utf8');
      return truncated ? `${s}\n[... saída truncada em ${max} bytes ...]` : s;
    },
  };
}

// Resolve `command` como o Windows faria (PATH + PATHEXT), SEM shell. Só há resolução no Windows; em POSIX devolve o comando
// como veio (o spawn resolve pela PATH). Comando com separador de caminho não é pesquisado na PATH.
// Devolve {path, ext, kind}: kind 'exe' (.exe/.com: executável direto), 'shim' (.cmd/.bat: exige shell, que NUNCA é usado
// aqui; traz `script`, o .js que o shim invoca com node, ou null se não for reconhecível) ou 'other'; ou null se não achar.
// `platform` é injetável para teste.
// Shim .cmd/.bat gerado por npm/pnpm/corepack/cmd-shim (npm, npx, pnpm...): a única linha que importa é a última
// que repassa `%*`, no formato `<node> "<dir do shim>\<script>.js" %*`. O script pode vir literal ou por variável definida
// em `SET "VAR=%~dp0\...js"` (npm/npx). Só esse padrão é reconhecido: o .js é lido do PRÓPRIO arquivo do shim (que já está na
// PATH) e relativo ao diretório dele; nada é interpretado por shell, os argumentos nunca passam por cmd.exe. Qualquer outra
// lógica (.cmd arbitrário) devolve null e continua recusada. Limite: o desvio opcional do npm para o npm do prefixo do
// usuário (`npm-prefix.js`) não é reproduzido; vale o npm ao lado do shim.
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
  const script = resolvePath(dirname(shimPath), rel.replace(/\\/g, '/')); // portátil: `\` não é separador em POSIX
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
    if (hasDir && isFile(base)) return hit(base); // caminho explícito sem extensão conhecida: segue como veio
  }
  return null;
}

// Executa um processo próprio e devolve um resultado observável. Sem shell implícito (shell:false).
// `env` é mesclado sobre process.env. Contrato dos ganchos: ver comentário de topo.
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
  // Windows: .cmd/.bat só rodam via shell, e shell é proibido aqui. Shim no padrão `node <script>.js %*` (npm, pnpm...)
  // roda como `node <script> ...args` (sem shell, args intactos); qualquer outro vira erro de AMBIENTE, nenhum processo criado.
  if (WIN) {
    const found = resolveCommand(command, { env: fullEnv });
    if (found?.kind === 'shim') {
      if (!found.script) {
        return { ...base, status: 'spawn_error', error: 'shim_cmd_sem_shell', shimPath: found.path, command: basename(command),
          detail: `"${command}" resolve para o shim ${found.path}, que não segue o padrão "node <script>.js %*"; use o executável real em vez do .cmd`, startedAtMs: tBefore, endedAtMs: Date.now() };
      }
      args = [found.script, ...args];
      command = process.execPath;
    } else if (found && !isAbsolute(command)) command = found.path; // .exe/.com achado na PATH: executa direto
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
    return { ...base, status: 'spawn_error', error: r.error?.message ?? 'falha ao iniciar', errorCode: r.error?.code ?? null, startedAtMs: tBefore, endedAtMs: Date.now() };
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
  const known = new Map(); // acumulado de descendentes vistos: chave pid:início -> {pid, startedAtMs}
  const treeList = () => [...known.values()];
  const kill = () => {
    if (!killing) {
      // O processo e os descendentes já observados permanecem registrados no
      // acumulado mesmo que taskkill termine antes da próxima consulta CIM.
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
    if (grew) { try { onTree?.(treeList()); } catch { /* observador não interfere */ } }
  };
  const absorb = (snap) => {
    const root = snap.get(pid);
    if (root && !identified && root.startMs >= tBefore - START_TOLERANCE_MS) {
      identified = true;
      startedAtMs = root.startMs;
      try { onIdentity?.({ pid, startedAtMs }); } catch { /* identidade é melhor esforço */ }
    }
    add(discover(snap, pid, startedAtMs, known).map(ident));
  };
  let identified = false;

  // onSpawn síncrono, antes de qualquer espera: não há janela em que o processo exista sem ser conhecido do chamador.
  const failHook = (e) => { hookError = e; reason ??= 'spawn_error'; kill(); };
  let hookPending = Promise.resolve();
  if (onSpawn) {
    try {
      const p = onSpawn({ pid, startedAtMs: tBefore, command, provisional: true });
      if (p && typeof p.then === 'function') hookPending = p.then(() => {}, failHook);
    } catch (e) { failHook(e); }
  }

  // Observação periódica da árvore: consultas encadeadas, sem sobreposição; pausa ≈ duração da consulta anterior.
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

  // Fim: última observação, depois encerra tudo que o acumulado ainda mostra vivo com identidade conferida.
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
