import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { enforceGates, hasWaiver, loadGateConfig } from './gates.mjs';
import { hash, inside, normalizeText, recordScenarioApproval as runtimeScenarioApproval, reconcileEditorialRequirements, isActiveFunctionalReconciliation, beginFunctionalReconciliation, approveFunctionalReconciliation, makeLegacyAdoptionProvenance, verifyVisualReferences, requirementsRevision, verifyPublication } from './runtime.mjs';

// Stage close and persistence: the only path that authorizes treating
// a stage as completed. The owner requests; the runtime validates; the adapter publishes
// and rereads. Only `closed` completes. The runtime remains the sole decider of
// order/phase/stage; here we only check that `completed` gained the requested stage. No journal: protection against repeating the
// effect is destination readback (reconciliation), in any mode.
//
// Declared limits:
// - `evidence` is checked STRUCTURALLY by the core (`evidence_verified:false`
//   in the response). Only an adapter with `verifiesEvidence:true` (gitAdapter)
//   checks file existence and hash (sha256 of LF-normalized content).
// - Authority fields (human_intervention, visual, requirements, branch,
//   norm_revision, integration) only change on the transitions specified in
//   `checkAuthority`; the human reference (`resolution`/`approval`/`reconciliation`) is required
//   as non-empty text, but its authenticity is not verified here.
//   `norm_revision` only changes on a normative-reconciliation `update` (see `checkAuthority`).
// - If the push is uncertain the local commit is undone (reset --mixed); the local
//   ref is realigned to remote (fast-forward via update-ref, without touching the working
//   tree) only when the retry reconciles (`align`).
// - Quality gates (H-006): with `gates` ({config, cwd, ...}) every gate configured for a closing stage is RUN here
//   through the package executor at the current revision (HEAD plus the published manifest files); any failure refuses.
//   `gates` = {cwd, config?|projectRoot?}: without `config`, `develop.gates` is read from the project's `.agents/project.json`.
//   Every closing stage must be declared there (an explicit empty list = no gate). Receipts in the request are never trusted.
//   A close without `gates` is refused. An e2e with no configured gate is N/A only when the checkpoint's visual N/A was
//   already recorded. No waiver field is accepted anywhere in a close.

const nonempty = value => typeof value === 'string' && !!value.trim();
const message = error => String(error?.message ?? error);
const stable = value => Array.isArray(value) ? value.map(stable)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
export const canonical = value => JSON.stringify(stable(value));
export const serializeCheckpoint = state => `${JSON.stringify(state, null, 2)}\n`;
// Unique unit identity (`provider:repository:itemId:unit`); consumers must import it, not reimplement it.
export const canonicalUnit = state => `${state.work_item.provider}:${state.work_item.repository}:${state.work_item.id}:${state.unit}`;

// Revision of a state = hash of the serialized checkpoint. Matches the revision read from remote (raw-file hash)
// when the file was written by `serializeCheckpoint`; a hand-edited file diverges and counts as a changed revision.
export const revisionOfState = state => hash(serializeCheckpoint(state));

// Hash of content with CRLF normalized to LF (binaries, with NUL, stay intact).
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
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(closureError('uncertain', 'Timed out; result unknown.')), timeoutMs); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

const requestKind = request => request.kind ?? 'close';
const requestStages = request => request.stages ?? (request.stage ? [request.stage] : []);

function validateRequest(request) {
  if (!nonempty(request?.unit) || !request.proposedState) throw new Error('Request is missing a unit or proposed state.');
  if (!['close', 'update'].includes(requestKind(request))) throw new Error('Invalid kind.');
  if (requestKind(request) === 'update' ? request.stage != null || request.stages != null : requestStages(request).length === 0 || requestStages(request).some(stage => !nonempty(stage)))
    throw new Error(requestKind(request) === 'update' ? 'An update must not name a stage.' : 'Request is missing a stage.');
  if (!Array.isArray(request.evidence) || !request.evidence.length || request.evidence.some(item => !nonempty(item?.path) || !nonempty(item?.hash)))
    throw new Error('Evidence references are empty or incomplete.');
  if (!(request.expectedRevision === null || nonempty(request.expectedRevision))) throw new Error('expectedRevision is required (null only when the destination has no checkpoint).');
  if (!request.manifest) throw new Error('A scope manifesto is required.');
}

// Normative reconciliation: `update` only, with `reconciliation` (human reference) and coherent `harness_impact`;
// nothing besides `norm_revision`, `harness_impact` and `requirements_impact` may change. Validity (full SHA) is the runtime's;
// equality with the revision the project bound is the project's.
const IMPACT_FIELDS = ['norm_revision', 'harness_impact', 'requirements_impact'];
const without = (state, keys) => Object.fromEntries(Object.entries(state).filter(([key]) => !keys.includes(key)));
function checkReconciliation(request, kind, before, proposed) {
  if (kind !== 'update') throw new Error('Stage closure cannot change norm_revision.');
  if (!nonempty(request.reconciliation)) throw new Error('Changing norm_revision requires `reconciliation` (a non-empty human reference).');
  const impact = proposed.harness_impact;
  if (!impact || impact.previous_revision !== before.norm_revision || impact.current_revision !== proposed.norm_revision || !nonempty(impact.decision))
    throw new Error('Changing norm_revision requires `harness_impact` with coherent previous_revision and current_revision and a non-empty decision.');
  if (!same(without(before, IMPACT_FIELDS), without(proposed, IMPACT_FIELDS)))
    throw new Error('Normative-revision reconciliation cannot change another checkpoint field.');
}

// Authority fields: never change on close; on update only on the specified transitions.
const same = (a, b) => canonical(a ?? null) === canonical(b ?? null);
export function checkAuthority(request, before, proposed) {
  const kind = requestKind(request);
  const stages = kind === 'close' ? requestStages(request) : [];
  const fixed = ['integration'];
  let reconciliation = false;
  const impact = proposed.requirements_impact;
  if (kind === 'update' && isActiveFunctionalReconciliation(proposed) && (before.human_intervention?.status !== 'pending' || before.human_intervention.requirements_revision !== impact.candidate?.revision)) {
    const expected = beginFunctionalReconciliation(before, impact.candidate, Object.fromEntries(Object.entries(impact).filter(([key]) => !['candidate', 'preserved', 'scope', 'superseded_intervention'].includes(key))));
    if (!same(expected, proposed)) throw new Error('Functional reconciliation diverges from the analysis.');
    reconciliation = true;
  } else if (kind === 'update' && isActiveFunctionalReconciliation(before) && proposed.human_intervention?.status === 'resolved' && proposed.human_intervention.resolution?.outcome === 'approved') {
    if (!nonempty(request.resolution)) throw new Error('Functional approval requires a human reference.');
    const expected = approveFunctionalReconciliation(before, proposed.human_intervention.resolution, request.current_requirements_revision);
    if (!same(expected, proposed)) throw new Error('Functional consolidation diverges from the decision.');
    reconciliation = true;
  } else if (!same(before.requirements, proposed.requirements)) {
    if (kind !== 'update') throw new Error('requirements can change only through reconciliation.');
    const expected = reconcileEditorialRequirements(before, proposed.requirements, impact);
    if (!same(expected, proposed)) throw new Error('Editorial reconciliation cannot change other fields.');
    reconciliation = true;
  }
  if (!reconciliation && (before.requirements_impact?.classification === 'functional' || proposed.requirements_impact?.classification === 'functional') && !same(before.requirements_impact, proposed.requirements_impact)) throw new Error('A functional analysis changes only through the existing reconciliation.');
  const previousLegacy = before.harness_impact?.legacy_adoption;
  const nextLegacy = proposed.harness_impact?.legacy_adoption;
  if (previousLegacy && !same(previousLegacy, nextLegacy)) throw new Error('Adoption provenance cannot be changed or removed.');
  if (!previousLegacy && nextLegacy && same(before.norm_revision, proposed.norm_revision)) throw new Error('Historical provenance can be recorded only during normative adoption.');
  if (!same(before.norm_revision, proposed.norm_revision)) checkReconciliation(request, kind, before, proposed);
  for (const field of fixed) if (!same(before[field], proposed[field])) throw new Error(`Authority field changed without an allowed transition: ${field}`);
  if (!reconciliation && !same(before.scenario_approval, proposed.scenario_approval)) {
    if (kind !== 'update' || !nonempty(request.resolution)) throw new Error('Scenario approval requires an update with a human reference.');
    let recorded;
    try { recorded = runtimeScenarioApproval(proposed); }
    catch { throw new Error('Scenario approval requires a matching human resolution.'); }
    const recovering = before.scenario_approval == null && before.human_intervention?.status === 'resolved' && same(before.human_intervention, proposed.human_intervention) && request.resolution === before.human_intervention.resolution?.decision?.reference && same(without(before, ['scenario_approval']), without(proposed, ['scenario_approval']));
    if (!same(recorded.scenario_approval, proposed.scenario_approval) || (before.human_intervention?.status !== 'pending' && !recovering))
      throw new Error('Scenario approval requires resolving the existing hold or recovering an explicit decision.');
  }
  if (proposed.human_intervention?.status === 'pending' && (!same(before.phase, proposed.phase) || !same(before.current_stage, proposed.current_stage))) throw new Error('A pending human_intervention blocks phase or stage progress.');
  if (before.phase === 'analysis' && ['ready', 'development'].includes(proposed.phase) && (!proposed.scenario_approval || proposed.scenario_approval.requirements_revision !== proposed.requirements?.revision || (proposed.scenario_approval.pending?.length ?? 0) > 0))
    throw new Error('Ready requires scenario approval for the current revision.');
  const branchSet = kind === 'close' && stages.includes('branch') && !nonempty(before.branch) && nonempty(proposed.branch);
  if (!branchSet && !same(before.branch, proposed.branch)) throw new Error('Authority field changed without an allowed transition: branch');
  if (kind === 'close') {
    for (const field of ['human_intervention', 'visual']) if (!same(before[field], proposed[field])) throw new Error(`Stage closure cannot change ${field}.`);
    return;
  }
  const from = before.human_intervention ?? null;
  const to = proposed.human_intervention ?? null;
  if (!reconciliation && from?.status === 'pending' && to?.status === 'resolved' && to.phase === 'analysis' && to.return_activity === 'refinement' && to.resolution?.outcome === 'approved' && !same(proposed.scenario_approval, runtimeScenarioApproval(proposed).scenario_approval))
    throw new Error('An approved resolution must preserve scenario approval.');
  if (!same(from, to)) {
    const opens = to?.status === 'pending' && (from === null || from.status === 'resolved');
    const resolves = from?.status === 'pending' && to?.status === 'resolved' && same({ ...from, status: null, resolution: null }, { ...to, status: null, resolution: null });
    if (resolves) {
      if (!nonempty(request.resolution)) throw new Error('Resolving a human hold requires `resolution` (a non-empty human reference).');
    } else if (!opens && !(reconciliation && from?.status === 'pending' && to?.status === 'pending')) throw new Error('human_intervention transition is not allowed (a hold cannot be removed without a recorded resolution).');
  }
  if (!same(before.visual, proposed.visual)) {
    const extra = Object.keys(proposed.visual ?? {}).some(key => !['status', 'reason'].includes(key));
    if ((before.visual?.status === 'approved' || proposed.visual?.status === 'approved' || extra) && !nonempty(request.approval))
      throw new Error('Changing a visual binding or approval requires `approval` (a non-empty human reference).');
  }
}

function validateTransition(request, current, runtime) {
  const proposed = request.proposedState;
  runtime.validateState(proposed);
  if (canonicalUnit(proposed) !== request.unit) throw new Error('Request unit diverges from the proposed state identity.');
  const before = current.state;
  if (before) {
    runtime.validateState(before);
    if (canonicalUnit(before) !== request.unit) throw new Error('The current checkpoint belongs to another unit.');
  }
  const completed = before?.completed ?? [];
  const stages = requestKind(request) === 'update' ? [] : requestStages(request);
  if (requestKind(request) === 'update' && !before) throw new Error('An update requires an existing checkpoint.');
  if (canonical(proposed.completed) !== canonical([...completed, ...stages]))
    throw new Error(stages.length ? '`completed` may only gain exactly the requested stages, at the end.' : 'An update cannot change `completed`.');
  for (const stage of completed)
    if (canonical(proposed.checkpoints?.[stage]) !== canonical(before.checkpoints?.[stage])) throw new Error(`A completed checkpoint was changed: ${stage}`);
  if (!stages.length && canonical(proposed.checkpoints) !== canonical(before.checkpoints)) throw new Error('An update cannot change `checkpoints`.');
  for (const stage of stages)
    if (proposed.checkpoints?.[stage]?.status !== 'done') throw new Error(`Checkpoint for the requested stage is missing: ${stage}`);
  if (!before && proposed.harness_impact?.legacy_adoption) throw new Error('A new checkpoint cannot declare historical provenance.');
  if (!before && ['ready', 'development', 'done'].includes(proposed.phase) && (!proposed.scenario_approval || proposed.scenario_approval.requirements_revision !== proposed.requirements?.revision || (proposed.scenario_approval.pending?.length ?? 0) > 0))
    throw new Error('A new checkpoint requires scenario approval for the current revision.');
  if (before) checkAuthority(request, before, proposed);
}

export async function closeStage({ request, runtime, adapter, timeoutMs, gates } = {}) {
  const evidenceVerified = adapter?.verifiesEvidence === true;
  let gateResult = { gates_verified: false };
  const result = (status, extra = {}) => ({ status, evidence_verified: evidenceVerified, ...gateResult, ...extra });
  try { validateRequest(request); runtime.validateState(request.proposedState); }
  catch (error) { return result('refused', { reason: message(error) }); }
  const proposed = request.proposedState;

  let current;
  try { current = await adapter.read(); }
  catch (error) { return result('uncertain', { reason: `Destination unreadable: ${message(error)}` }); }

  // Reconciliation: the destination already has the proposed state (previous uncertain attempt).
  if (current.state && canonical(current.state) === canonical(proposed)) {
    let alignError;
    try { await adapter.align?.(); } catch (error) { alignError = message(error); }
    return result('closed', { revision: current.revision, state: current.state, reconciled: true, ...(alignError ? { align_error: alignError } : {}) });
  }

  try {
    if (request.expectedRevision !== current.revision) throw new Error(`expectedRevision is stale (destination at ${current.revision}).`);
    validateTransition(request, current, runtime);
    const proof = proposed.harness_impact?.legacy_adoption;
    if (proof && !current.state?.harness_impact?.legacy_adoption) {
      if (!nonempty(request.reconciliation) || !current.state || current.state.norm_revision === proposed.norm_revision || typeof adapter.verifyLegacyAdoption !== 'function') throw new Error('Historical adoption requires a published checkpoint and adapter verification.');
      const expected = makeLegacyAdoptionProvenance(current.state, current.commit, current.revision, proposed.norm_revision, request.reconciliation);
      if (!same(expected, proof)) throw new Error('Historical provenance diverges from the published checkpoint.');
      await adapter.verifyLegacyAdoption(current, proposed);
    }
    await adapter.verifyScope(request.manifest, proposed, request.evidence);
  } catch (error) { return result('refused', { reason: message(error) }); }

  if (requestKind(request) === 'close') {
    const stages = requestStages(request);
    if (hasWaiver(without(request, ['proposedState'])) || stages.some(stage => hasWaiver(proposed.checkpoints?.[stage])))
      return result('refused', { reason: 'A gate cannot be waived; remove the waiver from the request.' });
    if (!gates) return result('refused', { reason: 'Stage closure requires gate enforcement (develop.gates); a stage cannot close unverified.' });
    {
      let run;
      try {
        const config = gates.config ?? loadGateConfig(gates.projectRoot ?? gates.cwd);
        run = await enforceGates({ ...gates, config, stages, notApplicable: request.not_applicable, visualNotApplicable: proposed.visual?.status === 'not_applicable' && current.state?.visual?.status === 'not_applicable', pending: request.manifest.files.map(file => file.path) });
      } catch (error) { return result('refused', { reason: `Gate enforcement failed: ${message(error)}` }); }
      gateResult = { gates_verified: run.ok, gate_receipts: run.receipts, ...(run.not_applicable ? { gate_not_applicable: run.not_applicable } : {}) };
      if (!run.ok) return result('refused', { reason: `Gate not passed: ${run.failures.map(f => [f.stage, f.gate, f.reason].filter(Boolean).join('/')).join(', ')}`, gate_failures: run.failures });
    }
  }

  try { await withTimeout(Promise.resolve().then(() => adapter.publish(proposed, request.manifest)), timeoutMs); }
  catch (error) {
    const kind = ['refused', 'diverged'].includes(error?.kind) ? error.kind : 'uncertain';
    return result(kind, { reason: message(error) });
  }

  let readback;
  try { readback = await adapter.readback(); }
  catch (error) {
    return result('uncertain', { reason: `Readback failed: ${message(error)}` });
  }
  if (readback.state && canonical(readback.state) === canonical(proposed)) {
    return result('closed', { revision: readback.revision, state: readback.state });
  }
  const changed = readback.revision !== current.revision;
  return result(changed ? 'diverged' : 'uncertain', { reason: 'Readback does not match the proposed state; nothing was completed.', revision: readback.revision });
}

const execFileAsync = promisify(execFile);
// Run a command with a time limit: the child is killed when it expires.
export const runCommand = async (command, args, { cwd, timeout, env } = {}) => {
  const { stdout } = await execFileAsync(command, args, { cwd, timeout, killSignal: 'SIGKILL', encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, LC_ALL: 'C', LANG: 'C', ...env } });
  return stdout;
};
const defaultExecute = (args, options) => runCommand('git', args, options);

// Reference adapter: Git without native conditional write. Uses a normal push
// (never --force/--force-with-lease), reread of the remote ref, and comparison.
export function gitAdapter({ repo, remote = 'origin', branch, checkpointPath, execute = defaultExecute, runtime = { verifyPublication }, timeoutMs = 120000 }) {
  if (!repo || !branch || !checkpointPath) throw new Error('repo, branch and checkpointPath are required.');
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
        if (!existsSync(absolute) || !statSync(absolute).isFile()) throw new Error(`Evidence does not exist: ${item.path}`);
        content = readFileSync(absolute);
      } else {
        const entry = (await run(['ls-tree', 'HEAD', '--', item.path])).trim();
        if (!/^100\d+ blob /.test(entry)) throw new Error(`Evidence does not exist in the ref: ${item.path}`);
        content = await run(['show', `HEAD:${item.path}`]);
      }
      if (hashContent(content) !== item.hash) throw new Error(`Evidence hash diverges from the content (LF-normalized): ${item.path}`);
    }
  }

  // Checks the installation and snapshot actually bound to the remote checkpoint
  // before adoption; never queries another remote norms revision.
  async function verifyLegacyAdoption(current, proposed) {
    const prior = current.state;
    const previousProject = JSON.parse(await run(['show', `${current.commit}:.agents/project.json`]));
    const config = previousProject.harness;
    if (!config?.installation || config.source_revision !== prior.norm_revision || previousProject.work_items?.provider !== prior.work_item.provider || previousProject.work_items?.repository !== prior.work_item.repository || proposed.norm_revision === prior.norm_revision)
      throw new Error('The previous configuration does not prove the checkpoint norm.');
    const snapshot = prior.requirements?.snapshot;
    if (!nonempty(snapshot) || snapshot.startsWith('/') || snapshot.includes('\\') || snapshot.includes(':') || snapshot.split('/').includes('..')) throw new Error('Previous snapshot is invalid.');
    if (requirementsRevision(await run(['show', `${current.commit}:${snapshot}`])).revision !== prior.requirements.revision) throw new Error('Previous snapshot diverges from the published requirements.');
    if (prior.visual?.status === 'approved') verifyVisualReferences(prior, args => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }), current.commit);
    else if (prior.visual?.status !== 'not_applicable' || !nonempty(prior.visual.reason)) throw new Error('The previous checkpoint does not prove a valid visual situation.');
  }

  async function verifyScope(manifest, state, evidence) {
    const paths = manifest?.files?.map(file => file.path);
    if (!Array.isArray(paths) || !paths.length || paths.some(path => !nonempty(path) || path === '.')) throw new Error('Manifesto has no explicit paths.');
    for (const path of paths) {
      const absolute = inside(repo, path);
      if (existsSync(absolute) && statSync(absolute).isDirectory()) throw new Error(`Manifesto requires files, not a directory: ${path}`);
    }
    const entry = manifest.files.find(file => file.path === checkpointPath);
    if (!entry || entry.hash !== revisionOfState(state)) throw new Error('Manifesto does not authorize the proposed checkpoint at this path.');
    if ((await run(['rev-parse', 'HEAD'])).trim() !== manifest.delivery?.head_commit) throw new Error('Local HEAD changed since the scope review.');
    if (evidence) await verifyEvidence(evidence, manifest);
  }

  // Index state of manifesto paths, so only what was added here is restored.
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
      } catch { /* best effort: the index stays as it is */ }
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
        // The checkpoint enters through the index (hash-object/update-index), without touching the working tree.
        const file = join(scratch, 'checkpoint.json');
        writeFileSync(file, serializeCheckpoint(state));
        const blob = (await run(['hash-object', '-w', '--no-filters', file])).trim();
        await run(['update-index', '--add', '--cacheinfo', `100644,${blob},${checkpointPath}`]);
        // autocrlf off: the blob is the exact file content, which verifyPublication checks.
        for (const path of paths.filter(path => path !== checkpointPath)) await run(['-c', 'core.autocrlf=false', 'add', '--', path]);
        scope = runtime.verifyPublication(repo, manifest);
      } catch (error) { await unstage(); throw closureError('refused', `Scope refused: ${message(error)}`); }
      try { await run(['commit', '-q', '-m', `chore(harness): checkpoint ${state.completed.at(-1)} ${state.unit}`]); }
      catch (error) { await unstage(); throw closureError('refused', `Commit refused (hook or identity): ${message(error)}`); }
      if ((await run(['rev-parse', 'HEAD^{tree}'])).trim() !== scope.tree) {
        await rollback();
        throw closureError('refused', 'Commit tree differs from the validated tree (a hook changed content).');
      }
      try { await run(['push', '--quiet', remote, `HEAD:refs/heads/${branch}`]); }
      catch (error) {
        const text = `${error?.stderr ?? ''} ${message(error)}`;
        await rollback();
        if (/non-fast-forward|fetch first|stale info/i.test(text)) throw closureError('diverged', 'Destination changed by others; push refused, nothing overwritten.');
        // Uncertain: remote may have received the commit; `align` realigns the local ref on reconciliation.
        throw closureError('uncertain', `Push without a confirmed result: ${message(error)}`);
      }
    } finally { rmSync(scratch, { recursive: true, force: true }); }
  }

  // Align the local branch to remote when remote is a descendant (after an uncertain push that landed).
  async function align() {
    const head = (await run(['rev-parse', 'HEAD'])).trim();
    const remoteHead = (await run(['rev-parse', ref])).trim();
    if (head === remoteHead) return;
    try { await run(['merge-base', '--is-ancestor', head, remoteHead]); }
    catch { throw new Error('Local branch is not an ancestor of the remote; manual alignment is required.'); }
    // Equivalent to a fast-forward without touching the working tree (merge --ff-only refuses when the
    // local file already has the new content): move the ref and realign only the index of affected paths.
    const changed = (await run(['diff', '--name-only', '-z', head, remoteHead])).split('\0').filter(Boolean);
    await run(['update-ref', '-m', 'harness: align to remote', 'HEAD', remoteHead, head]);
    if (changed.length) await run(['reset', '-q', 'HEAD', '--', ...changed]);
  }

  return { read: readRemote, readback: readRemote, verifyScope, verifyLegacyAdoption, publish, align, verifiesEvidence: true };
}
