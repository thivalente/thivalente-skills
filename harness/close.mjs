import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { hash, inside, normalizeText, recordScenarioApproval as runtimeScenarioApproval, reconcileEditorialRequirements, isActiveFunctionalReconciliation, beginFunctionalReconciliation, approveFunctionalReconciliation, makeLegacyAdoptionProvenance, verifyVisualReferences, requirementsRevision, verifyPublication } from './runtime.mjs';

// Fechamento de etapa e persistência: único caminho que autoriza considerar
// uma etapa concluída. O owner solicita; o runtime valida; o adaptador publica
// e releia. Só `closed` conclui. O runtime continua o único decisor de
// ordem/fase/etapa; aqui só se confere que `completed` ganhou a etapa pedida. Sem diário: a proteção contra repetir o
// efeito é o readback do destino (reconciliação), em qualquer modo.
//
// Limites declarados:
// - `evidence` é conferida ESTRUTURALMENTE pelo núcleo (`evidence_verified:false`
//   na resposta). Só um adaptador com `verifiesEvidence:true` (o gitAdapter)
//   confere existência do arquivo e hash (sha256 do conteúdo normalizado LF).
// - Campos de autoridade (human_intervention, visual, requirements, branch,
//   norm_revision, integration) só mudam nas transições previstas em
//   `checkAuthority`; a referência humana (`resolution`/`approval`/`reconciliation`) é exigida
//   como texto não vazio, mas sua autenticidade não é verificada aqui.
//   `norm_revision` só muda em `update` de reconciliação normativa (ver `checkAuthority`).
// - Se o push for incerto o commit local é desfeito (reset --mixed); o ref
//   local só é realinhado ao remoto (fast-forward por update-ref, sem tocar a árvore
//   de trabalho) quando a retentativa reconcilia (`align`).

const nonempty = value => typeof value === 'string' && !!value.trim();
const message = error => String(error?.message ?? error);
const stable = value => Array.isArray(value) ? value.map(stable)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
export const canonical = value => JSON.stringify(stable(value));
export const serializeCheckpoint = state => `${JSON.stringify(state, null, 2)}\n`;
// Identidade única da unidade (`provider:repository:itemId:unit`); consumidores devem importá-la, não reimplementá-la.
export const canonicalUnit = state => `${state.work_item.provider}:${state.work_item.repository}:${state.work_item.id}:${state.unit}`;

// Revisão de um estado = hash do checkpoint serializado. Coincide com a revisão lida do remoto (hash do arquivo bruto)
// quando o arquivo foi gravado por `serializeCheckpoint`; arquivo editado à mão diverge e conta como revisão alterada.
export const revisionOfState = state => hash(serializeCheckpoint(state));

// Hash do conteúdo com CRLF normalizado para LF (binários, com NUL, ficam intactos).
export function hashContent(buffer) {
  if (typeof buffer === 'string') return hash(normalizeText(buffer));
  if (buffer.includes(0)) return hash(buffer);
  return hash(normalizeText(buffer.toString('utf8')));
}

export function closureError(kind, text) {
  const error = new Error(text);
  error.kind = kind; // 'refused' | 'diverged' | 'uncertain'
  return error;
}

function withTimeout(promise, timeoutMs) {
  if (!timeoutMs) return promise;
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(closureError('uncertain', 'Tempo esgotado; resultado desconhecido.')), timeoutMs); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

const requestKind = request => request.kind ?? 'close';
const requestStages = request => request.stages ?? (request.stage ? [request.stage] : []);

function validateRequest(request) {
  if (!nonempty(request?.unit) || !request.proposedState) throw new Error('Pedido sem unidade ou estado proposto.');
  if (!['close', 'update'].includes(requestKind(request))) throw new Error('kind inválido.');
  if (requestKind(request) === 'update' ? request.stage != null || request.stages != null : requestStages(request).length === 0 || requestStages(request).some(stage => !nonempty(stage)))
    throw new Error(requestKind(request) === 'update' ? 'Atualização não informa etapa.' : 'Pedido sem etapa.');
  if (!Array.isArray(request.evidence) || !request.evidence.length || request.evidence.some(item => !nonempty(item?.path) || !nonempty(item?.hash)))
    throw new Error('Referências de evidência vazias ou incompletas.');
  if (!(request.expectedRevision === null || nonempty(request.expectedRevision))) throw new Error('expectedRevision obrigatória (null só para destino sem checkpoint).');
  if (!request.manifest) throw new Error('Manifesto de escopo obrigatório.');
}

// Reconciliação normativa: só `update`, com `reconciliation` (referência humana) e `harness_impact` coerente;
// nada além de `norm_revision`, `harness_impact` e `requirements_impact` pode mudar. A validade (SHA completo) é do runtime;
// a igualdade com a revisão vinculada pelo projeto é do projeto.
const IMPACT_FIELDS = ['norm_revision', 'harness_impact', 'requirements_impact'];
const without = (state, keys) => Object.fromEntries(Object.entries(state).filter(([key]) => !keys.includes(key)));
function checkReconciliation(request, kind, before, proposed) {
  if (kind !== 'update') throw new Error('Fechamento de etapa não pode alterar norm_revision.');
  if (!nonempty(request.reconciliation)) throw new Error('Alterar norm_revision exige `reconciliation` (referência humana não vazia).');
  const impact = proposed.harness_impact;
  if (!impact || impact.previous_revision !== before.norm_revision || impact.current_revision !== proposed.norm_revision || !nonempty(impact.decision))
    throw new Error('Alterar norm_revision exige `harness_impact` com previous_revision e current_revision coerentes e decision não vazia.');
  if (!same(without(before, IMPACT_FIELDS), without(proposed, IMPACT_FIELDS)))
    throw new Error('Reconciliação de revisão normativa não pode alterar outro campo do checkpoint.');
}

// Campos de autoridade: nunca mudam por fechamento; em atualização só nas transições previstas.
const same = (a, b) => canonical(a ?? null) === canonical(b ?? null);
export function checkAuthority(request, before, proposed) {
  const kind = requestKind(request);
  const stages = kind === 'close' ? requestStages(request) : [];
  const fixed = ['integration'];
  let reconciliation = false;
  const impact = proposed.requirements_impact;
  if (kind === 'update' && isActiveFunctionalReconciliation(proposed) && (before.human_intervention?.status !== 'pending' || before.human_intervention.requirements_revision !== impact.candidate?.revision)) {
    const expected = beginFunctionalReconciliation(before, impact.candidate, Object.fromEntries(Object.entries(impact).filter(([key]) => !['candidate', 'preserved', 'scope', 'superseded_intervention'].includes(key))));
    if (!same(expected, proposed)) throw new Error('Reconciliação funcional divergente da análise.');
    reconciliation = true;
  } else if (kind === 'update' && isActiveFunctionalReconciliation(before) && proposed.human_intervention?.status === 'resolved' && proposed.human_intervention.resolution?.outcome === 'approved') {
    if (!nonempty(request.resolution)) throw new Error('Aprovação funcional exige referência humana.');
    const expected = approveFunctionalReconciliation(before, proposed.human_intervention.resolution, request.current_requirements_revision);
    if (!same(expected, proposed)) throw new Error('Consolidação funcional divergente da decisão.');
    reconciliation = true;
  } else if (!same(before.requirements, proposed.requirements)) {
    if (kind !== 'update') throw new Error('requirements só podem mudar por reconciliação.');
    const expected = reconcileEditorialRequirements(before, proposed.requirements, impact);
    if (!same(expected, proposed)) throw new Error('Reconciliação editorial não pode alterar outros campos.');
    reconciliation = true;
  }
  if (!reconciliation && (before.requirements_impact?.classification === 'functional' || proposed.requirements_impact?.classification === 'functional') && !same(before.requirements_impact, proposed.requirements_impact)) throw new Error('Análise funcional só muda pela reconciliação existente.');
  const previousLegacy = before.harness_impact?.legacy_adoption;
  const nextLegacy = proposed.harness_impact?.legacy_adoption;
  if (previousLegacy && !same(previousLegacy, nextLegacy)) throw new Error('Proveniência de adoção não pode ser alterada ou removida.');
  if (!previousLegacy && nextLegacy && same(before.norm_revision, proposed.norm_revision)) throw new Error('Proveniência histórica só pode ser registrada na adoção normativa.');
  if (!same(before.norm_revision, proposed.norm_revision)) checkReconciliation(request, kind, before, proposed);
  for (const field of fixed) if (!same(before[field], proposed[field])) throw new Error(`Campo de autoridade alterado sem transição prevista: ${field}`);
  if (!reconciliation && !same(before.scenario_approval, proposed.scenario_approval)) {
    if (kind !== 'update' || !nonempty(request.resolution)) throw new Error('Aprovação dos cenários exige atualização com referência humana.');
    let recorded;
    try { recorded = runtimeScenarioApproval(proposed); }
    catch { throw new Error('Aprovação dos cenários exige resolução humana correspondente.'); }
    const recovering = before.scenario_approval == null && before.human_intervention?.status === 'resolved' && same(before.human_intervention, proposed.human_intervention) && request.resolution === before.human_intervention.resolution?.decision?.reference && same(without(before, ['scenario_approval']), without(proposed, ['scenario_approval']));
    if (!same(recorded.scenario_approval, proposed.scenario_approval) || (before.human_intervention?.status !== 'pending' && !recovering))
      throw new Error('Aprovação dos cenários exige resolução da pendência existente ou recuperação de decisão explícita.');
  }
  if (proposed.human_intervention?.status === 'pending' && (!same(before.phase, proposed.phase) || !same(before.current_stage, proposed.current_stage))) throw new Error('human_intervention pendente impede avanço de fase ou etapa.');
  if (before.phase === 'analysis' && ['ready', 'development'].includes(proposed.phase) && (!proposed.scenario_approval || proposed.scenario_approval.requirements_revision !== proposed.requirements?.revision || (proposed.scenario_approval.pending?.length ?? 0) > 0))
    throw new Error('Ready exige aprovação dos cenários para a revisão atual.');
  const branchSet = kind === 'close' && stages.includes('branch') && !nonempty(before.branch) && nonempty(proposed.branch);
  if (!branchSet && !same(before.branch, proposed.branch)) throw new Error('Campo de autoridade alterado sem transição prevista: branch');
  if (kind === 'close') {
    for (const field of ['human_intervention', 'visual']) if (!same(before[field], proposed[field])) throw new Error(`Fechamento de etapa não pode alterar ${field}.`);
    return;
  }
  const from = before.human_intervention ?? null;
  const to = proposed.human_intervention ?? null;
  if (!reconciliation && from?.status === 'pending' && to?.status === 'resolved' && to.phase === 'analysis' && to.return_activity === 'refinement' && to.resolution?.outcome === 'approved' && !same(proposed.scenario_approval, runtimeScenarioApproval(proposed).scenario_approval))
    throw new Error('A resolução aprovada deve preservar a aprovação dos cenários.');
  if (!same(from, to)) {
    const opens = to?.status === 'pending' && (from === null || from.status === 'resolved');
    const resolves = from?.status === 'pending' && to?.status === 'resolved' && same({ ...from, status: null, resolution: null }, { ...to, status: null, resolution: null });
    if (resolves) {
      if (!nonempty(request.resolution)) throw new Error('Resolver pendência humana exige `resolution` (referência humana não vazia).');
    } else if (!opens && !(reconciliation && from?.status === 'pending' && to?.status === 'pending')) throw new Error('Transição de human_intervention não prevista (pendência não pode ser removida sem resolução registrada).');
  }
  if (!same(before.visual, proposed.visual)) {
    const extra = Object.keys(proposed.visual ?? {}).some(key => !['status', 'reason'].includes(key));
    if ((before.visual?.status === 'approved' || proposed.visual?.status === 'approved' || extra) && !nonempty(request.approval))
      throw new Error('Alterar vínculo ou aprovação visual exige `approval` (referência humana não vazia).');
  }
}

function validateTransition(request, current, runtime) {
  const proposed = request.proposedState;
  runtime.validateState(proposed);
  if (canonicalUnit(proposed) !== request.unit) throw new Error('Unidade do pedido diverge da identidade do estado proposto.');
  const before = current.state;
  if (before) {
    runtime.validateState(before);
    if (canonicalUnit(before) !== request.unit) throw new Error('Checkpoint atual pertence a outra unidade.');
  }
  const completed = before?.completed ?? [];
  const stages = requestKind(request) === 'update' ? [] : requestStages(request);
  if (requestKind(request) === 'update' && !before) throw new Error('Atualização exige checkpoint existente.');
  if (canonical(proposed.completed) !== canonical([...completed, ...stages]))
    throw new Error(stages.length ? '`completed` só pode ganhar exatamente as etapas solicitadas, ao final.' : 'Atualização não pode alterar `completed`.');
  for (const stage of completed)
    if (canonical(proposed.checkpoints?.[stage]) !== canonical(before.checkpoints?.[stage])) throw new Error(`Checkpoint já concluído foi alterado: ${stage}`);
  if (!stages.length && canonical(proposed.checkpoints) !== canonical(before.checkpoints)) throw new Error('Atualização não pode alterar `checkpoints`.');
  for (const stage of stages)
    if (proposed.checkpoints?.[stage]?.status !== 'done') throw new Error(`Checkpoint da etapa solicitada ausente: ${stage}`);
  if (!before && proposed.harness_impact?.legacy_adoption) throw new Error('Checkpoint novo não pode declarar proveniência histórica.');
  if (!before && ['ready', 'development', 'done'].includes(proposed.phase) && (!proposed.scenario_approval || proposed.scenario_approval.requirements_revision !== proposed.requirements?.revision || (proposed.scenario_approval.pending?.length ?? 0) > 0))
    throw new Error('Checkpoint novo exige aprovação dos cenários para a revisão atual.');
  if (before) checkAuthority(request, before, proposed);
}

export async function closeStage({ request, runtime, adapter, timeoutMs } = {}) {
  const evidenceVerified = adapter?.verifiesEvidence === true;
  const result = (status, extra = {}) => ({ status, evidence_verified: evidenceVerified, ...extra });
  try { validateRequest(request); runtime.validateState(request.proposedState); }
  catch (error) { return result('refused', { reason: message(error) }); }
  const proposed = request.proposedState;

  let current;
  try { current = await adapter.read(); }
  catch (error) { return result('uncertain', { reason: `Destino ilegível: ${message(error)}` }); }

  // Reconciliação: o destino já tem o estado proposto (tentativa anterior incerta).
  if (current.state && canonical(current.state) === canonical(proposed)) {
    let alignError;
    try { await adapter.align?.(); } catch (error) { alignError = message(error); }
    return result('closed', { revision: current.revision, state: current.state, reconciled: true, ...(alignError ? { align_error: alignError } : {}) });
  }

  try {
    if (request.expectedRevision !== current.revision) throw new Error(`expectedRevision desatualizada (destino em ${current.revision}).`);
    validateTransition(request, current, runtime);
    const proof = proposed.harness_impact?.legacy_adoption;
    if (proof && !current.state?.harness_impact?.legacy_adoption) {
      if (!nonempty(request.reconciliation) || !current.state || current.state.norm_revision === proposed.norm_revision || typeof adapter.verifyLegacyAdoption !== 'function') throw new Error('Adoção histórica exige checkpoint publicado e verificação do adaptador.');
      const expected = makeLegacyAdoptionProvenance(current.state, current.commit, current.revision, proposed.norm_revision, request.reconciliation);
      if (!same(expected, proof)) throw new Error('Proveniência histórica diverge do checkpoint publicado.');
      await adapter.verifyLegacyAdoption(current, proposed);
    }
    await adapter.verifyScope(request.manifest, proposed, request.evidence);
  } catch (error) { return result('refused', { reason: message(error) }); }

  try { await withTimeout(Promise.resolve().then(() => adapter.publish(proposed, request.manifest)), timeoutMs); }
  catch (error) {
    const kind = ['refused', 'diverged'].includes(error?.kind) ? error.kind : 'uncertain';
    return result(kind, { reason: message(error) });
  }

  let readback;
  try { readback = await adapter.readback(); }
  catch (error) {
    return result('uncertain', { reason: `Releitura falhou: ${message(error)}` });
  }
  if (readback.state && canonical(readback.state) === canonical(proposed)) {
    return result('closed', { revision: readback.revision, state: readback.state });
  }
  const changed = readback.revision !== current.revision;
  return result(changed ? 'diverged' : 'uncertain', { reason: 'Releitura não confere com o estado proposto; nada concluído.', revision: readback.revision });
}

const execFileAsync = promisify(execFile);
// Executa um comando com limite de tempo: o filho é encerrado (kill) ao estourar.
export const runCommand = async (command, args, { cwd, timeout, env } = {}) => {
  const { stdout } = await execFileAsync(command, args, { cwd, timeout, killSignal: 'SIGKILL', encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, LC_ALL: 'C', LANG: 'C', ...env } });
  return stdout;
};
const defaultExecute = (args, options) => runCommand('git', args, options);

// Adaptador de referência: Git sem escrita condicional nativa. Usa push normal
// (nunca --force/--force-with-lease), releitura do ref remoto e confronto.
export function gitAdapter({ repo, remote = 'origin', branch, checkpointPath, execute = defaultExecute, runtime = { verifyPublication }, timeoutMs = 120000 }) {
  if (!repo || !branch || !checkpointPath) throw new Error('repo, branch e checkpointPath são obrigatórios.');
  inside(repo, checkpointPath);
  const ref = `refs/remotes/${remote}/${branch}`;
  const run = async args => String(await execute(args, { cwd: repo, timeout: timeoutMs, env: { LC_ALL: 'C', LANG: 'C' } }));

  async function readRemote() {
    try { await run(['fetch', '--quiet', remote, `+refs/heads/${branch}:${ref}`]); }
    catch (error) {
      if (/couldn't find remote ref/i.test(`${error?.stderr ?? ''} ${message(error)}`)) return { state: null, revision: null, commit: null };
      throw error;
    }
    const commit = (await run(['rev-parse', ref])).trim();
    if (!(await run(['ls-tree', ref, '--', checkpointPath])).trim()) return { state: null, revision: null, commit };
    const content = await run(['show', `${ref}:${checkpointPath}`]);
    return { state: JSON.parse(content), revision: hash(content), commit };
  }

  async function verifyEvidence(evidence, manifest) {
    const inManifest = new Set(manifest.files.map(file => file.path));
    for (const item of evidence ?? []) {
      const absolute = inside(repo, item.path);
      let content;
      if (inManifest.has(item.path)) {
        if (!existsSync(absolute) || !statSync(absolute).isFile()) throw new Error(`Evidência inexistente: ${item.path}`);
        content = readFileSync(absolute);
      } else {
        const entry = (await run(['ls-tree', 'HEAD', '--', item.path])).trim();
        if (!/^100\d+ blob /.test(entry)) throw new Error(`Evidência inexistente no ref: ${item.path}`);
        content = await run(['show', `HEAD:${item.path}`]);
      }
      if (hashContent(content) !== item.hash) throw new Error(`Hash da evidência diverge do conteúdo (LF normalizado): ${item.path}`);
    }
  }

  // Confere a instalação e o snapshot realmente vinculados ao checkpoint remoto
  // anterior à adoção; nunca consulta outra revisão remota de normas.
  async function verifyLegacyAdoption(current, proposed) {
    const prior = current.state;
    const previousProject = JSON.parse(await run(['show', `${current.commit}:.agents/project.json`]));
    const config = previousProject.harness;
    if (!config?.installation || config.source_revision !== prior.norm_revision || previousProject.work_items?.provider !== prior.work_item.provider || previousProject.work_items?.repository !== prior.work_item.repository || proposed.norm_revision === prior.norm_revision)
      throw new Error('Configuração anterior não comprova a norma do checkpoint.');
    const snapshot = prior.requirements?.snapshot;
    if (!nonempty(snapshot) || snapshot.startsWith('/') || snapshot.includes('\\') || snapshot.includes(':') || snapshot.split('/').includes('..')) throw new Error('Snapshot anterior inválido.');
    if (requirementsRevision(await run(['show', `${current.commit}:${snapshot}`])).revision !== prior.requirements.revision) throw new Error('Snapshot anterior diverge dos requisitos publicados.');
    if (prior.visual?.status === 'approved') verifyVisualReferences(prior, args => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }), current.commit);
    else if (prior.visual?.status !== 'not_applicable' || !nonempty(prior.visual.reason)) throw new Error('Checkpoint anterior não comprova situação visual válida.');
  }

  async function verifyScope(manifest, state, evidence) {
    const paths = manifest?.files?.map(file => file.path);
    if (!Array.isArray(paths) || !paths.length || paths.some(path => !nonempty(path) || path === '.')) throw new Error('Manifesto sem caminhos explícitos.');
    for (const path of paths) {
      const absolute = inside(repo, path);
      if (existsSync(absolute) && statSync(absolute).isDirectory()) throw new Error(`Manifesto exige arquivos, não diretório: ${path}`);
    }
    const entry = manifest.files.find(file => file.path === checkpointPath);
    if (!entry || entry.hash !== revisionOfState(state)) throw new Error('Manifesto não autoriza o checkpoint proposto neste caminho.');
    if ((await run(['rev-parse', 'HEAD'])).trim() !== manifest.delivery?.head_commit) throw new Error('HEAD local mudou desde a revisão do escopo.');
    if (evidence) await verifyEvidence(evidence, manifest);
  }

  // Estado do índice dos caminhos do manifesto, para restaurar só o que foi adicionado aqui.
  async function snapshotIndex(paths) {
    const out = await run(['ls-files', '-s', '-z', '--', ...paths]);
    const snap = new Map(paths.map(path => [path, null]));
    for (const line of out.split('\0').filter(Boolean)) {
      const match = /^(\d+) ([0-9a-f]+) (\d)\t(.*)$/s.exec(line);
      if (match && match[3] === '0') snap.set(match[4], { mode: match[1], sha: match[2] });
    }
    return snap;
  }
  async function restoreIndex(snap) {
    for (const [path, entry] of snap) {
      try {
        if (entry) await run(['update-index', '--add', '--cacheinfo', `${entry.mode},${entry.sha},${path}`]);
        else await run(['update-index', '--force-remove', '--', path]);
      } catch { /* melhor esforço: o índice permanece como está */ }
    }
  }

  async function publish(state, manifest) {
    const paths = manifest.files.map(file => file.path);
    const parent = (await run(['rev-parse', 'HEAD'])).trim();
    const snap = await snapshotIndex(paths);
    const unstage = () => restoreIndex(snap);
    const rollback = async () => { await run(['reset', '-q', '--mixed', parent]); await restoreIndex(snap); };
    const scratch = mkdtempSync(join(tmpdir(), 'harness-close-'));
    try {
      let scope;
      try {
        // O checkpoint entra pelo índice (hash-object/update-index), sem tocar a árvore de trabalho.
        const file = join(scratch, 'checkpoint.json');
        writeFileSync(file, serializeCheckpoint(state));
        const blob = (await run(['hash-object', '-w', '--no-filters', file])).trim();
        await run(['update-index', '--add', '--cacheinfo', `100644,${blob},${checkpointPath}`]);
        // autocrlf desligado: o blob é o conteúdo exato do arquivo, o que verifyPublication confere.
        for (const path of paths.filter(path => path !== checkpointPath)) await run(['-c', 'core.autocrlf=false', 'add', '--', path]);
        scope = runtime.verifyPublication(repo, manifest);
      } catch (error) { await unstage(); throw closureError('refused', `Escopo recusado: ${message(error)}`); }
      try { await run(['commit', '-q', '-m', `chore(harness): checkpoint ${state.completed.at(-1)} ${state.unit}`]); }
      catch (error) { await unstage(); throw closureError('refused', `Commit recusado (hook ou identidade): ${message(error)}`); }
      if ((await run(['rev-parse', 'HEAD^{tree}'])).trim() !== scope.tree) {
        await rollback();
        throw closureError('refused', 'Árvore do commit difere da árvore validada (hook alterou conteúdo).');
      }
      try { await run(['push', '--quiet', remote, `HEAD:refs/heads/${branch}`]); }
      catch (error) {
        const text = `${error?.stderr ?? ''} ${message(error)}`;
        await rollback();
        if (/non-fast-forward|fetch first|stale info/i.test(text)) throw closureError('diverged', 'Destino mudou por terceiros; push recusado, nada sobrescrito.');
        // Incerto: o remoto pode ter recebido o commit; `align` realinha o ref local na reconciliação.
        throw closureError('uncertain', `Push sem resultado confirmado: ${message(error)}`);
      }
    } finally { rmSync(scratch, { recursive: true, force: true }); }
  }

  // Alinha o branch local ao remoto quando o remoto é descendente (após push incerto que foi aplicado).
  async function align() {
    const head = (await run(['rev-parse', 'HEAD'])).trim();
    const remoteHead = (await run(['rev-parse', ref])).trim();
    if (head === remoteHead) return;
    try { await run(['merge-base', '--is-ancestor', head, remoteHead]); }
    catch { throw new Error('Branch local não é ancestral do remoto; alinhamento manual necessário.'); }
    // Equivale a um fast-forward sem tocar a árvore de trabalho (merge --ff-only recusa quando o
    // arquivo local já tem o conteúdo novo): move o ref e realinha só o índice dos caminhos afetados.
    const changed = (await run(['diff', '--name-only', '-z', head, remoteHead])).split('\0').filter(Boolean);
    await run(['update-ref', '-m', 'harness: alinhar ao remoto', 'HEAD', remoteHead, head]);
    if (changed.length) await run(['reset', '-q', 'HEAD', '--', ...changed]);
  }

  return { read: readRemote, readback: readRemote, verifyScope, verifyLegacyAdoption, publish, align, verifiesEvidence: true };
}
