import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const hash = content => createHash('sha256').update(content).digest('hex');
export const normalizeText = content => content.replace(/\r\n/g, '\n');
export const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
export const expandHome = path => path.startsWith('~/') ? resolve(homedir(), path.slice(2)) : resolve(path);
export function inside(root, path) {
  const absolute = resolve(root, path);
  const difference = relative(root, absolute);
  if (!difference || difference === '..' || difference.startsWith('../') || difference.startsWith('..\\') || isAbsolute(difference))
    throw new Error(`Path outside the allowed directory: ${path}`);
  return absolute;
}

export function verifyInstallation(root, revision) {
  if (!revision || !/^[a-f0-9]{40}$/.test(revision))
    throw new Error('A full normative revision is required.');
  const manifest = readJson(resolve(root, 'manifest.json'));
  if (manifest.source_revision !== revision || manifest.source_repository !== 'thivalente/Harness')
    throw new Error('The installation does not match the required normative revision.');
  const required = ['norms/EXECUTION.md', 'norms/VISUAL-APPROVAL.md', 'norms/ACCEPTANCE-CRITERIA.md', 'runtime.mjs'];
  for (const name of required)
    if (!manifest.files?.[name]) throw new Error(`Required component missing from the manifest: ${name}`);
  for (const [name, expected] of Object.entries(manifest.files)) {
    const path = inside(root, name);
    if (!existsSync(path) || hash(normalizeText(readFileSync(path, 'utf8'))) !== expected)
      throw new Error(`Integrity check failed: ${name}`);
  }
  return { source_repository: manifest.source_repository, source_revision: revision, files: Object.keys(manifest.files).length };
}

export function criterionIdentity(item, sequence, keyPattern) {
  if (!item?.provider || !item.repository || !item.id || !Number.isSafeInteger(sequence) || sequence < 1)
    throw new Error('A verifiable item identity and a positive sequence are required.');
  let key = item.id;
  if (keyPattern) {
    const pattern = new RegExp(keyPattern);
    const match = pattern.exec(item.id);
    if (!keyPattern.startsWith('^') || !keyPattern.endsWith('$') || !match?.groups?.key)
      throw new Error('The configured extraction must match the whole item and produce the key group.');
    key = match.groups.key;
  }
  const local = `AC-${encodeURIComponent(key)}-${String(sequence).padStart(3, '0')}`;
  return { local, canonical: `${encodeURIComponent(item.provider)}:${encodeURIComponent(item.repository)}:${encodeURIComponent(item.id)}#${local}` };
}

export function requirementsRevision(text) {
  const normalized = normalizeText(text).split('\n').map(line => line.trimEnd()).join('\n').trim();
  return { revision: hash(normalized), normalized };
}

const nonempty = value => typeof value === 'string' && !!value.trim();
const commitId = value => /^[a-f0-9]{40}$/.test(value ?? '');
const digestId = value => /^[a-f0-9]{64}$/.test(value ?? '');
const references = value => Array.isArray(value) && value.length > 0 && value.every(nonempty);
const validScenarios = value => Array.isArray(value) && value.length > 0 && value.every(scenario => /^AC-(?:[A-Za-z0-9._~-]|%[0-9A-Fa-f]{2})+-\d{3,}$/.test(scenario?.criterion ?? '') && nonempty(scenario?.text));
function humanDecision(decision) {
  return decision?.kind === 'human' && nonempty(decision.by) && nonempty(decision.reference) && nonempty(decision.at) && Number.isFinite(Date.parse(decision.at));
}
export function validateVisual(visual) {
  if (visual?.status !== 'approved') return;
  if (!humanDecision(visual.decision) || !commitId(visual.commit) || !commitId(visual.base) || !digestId(visual.requirements?.revision) || !nonempty(visual.requirements?.snapshot) || !references(visual.scope) || !Array.isArray(visual.gates) || !visual.gates.length || visual.gates.some(gate => !nonempty(gate.name) || gate.result !== 'passed' || !Array.isArray(gate.evidence) || !gate.evidence.length || gate.evidence.some(file => !nonempty(file.path) || !digestId(file.hash))))
    throw new Error('Visual approval requires a human decision, commit/base, requirements, scope and proven gates.');
}

export function verifyVisualReferences(state, execute, checkpointCommit) {
  validateVisual(state.visual);
  if (state.visual?.status !== 'approved') return;
  if (!commitId(checkpointCommit)) throw new Error('A checkpoint commit is required to verify approval.');
  const visual = state.visual;
  execute(['merge-base', '--is-ancestor', visual.base, visual.commit]);
  execute(['merge-base', '--is-ancestor', visual.commit, checkpointCommit]);
  const artifact = path => {
    if (!nonempty(path) || path.startsWith('/') || path.includes('\\') || path.split('/').includes('..') || path.includes(':')) throw new Error('Visual reference is outside the published tree.');
    return execute(['show', `${checkpointCommit}:${path}`]);
  };
  if (requirementsRevision(artifact(visual.requirements.snapshot)).revision !== visual.requirements.revision) throw new Error('The approved-requirements snapshot does not match the recorded revision.');
  for (const gate of visual.gates)
    for (const file of gate.evidence)
      if (hash(normalizeText(artifact(file.path))) !== file.hash) throw new Error('Visual gate evidence is missing or does not match.');
}

const stages = ['project', 'branch', 'spec', 'frontend', 'backend', 'e2e', 'final_checkpoints', 'manual'];
export function validateState(state) {
  validateVisual(state?.visual);
  validateHumanIntervention(state?.human_intervention, state?.phase);
  if (state?.scenario_approval != null && (!humanDecision(state.scenario_approval.decision) || !digestId(state.scenario_approval.requirements_revision) || !references(state.scenario_approval.evidence) || !references(state.scenario_approval.presentation_evidence) || !validScenarios(state.scenario_approval.scenarios)))
    throw new Error('Scenario approval requires a human decision, revision and evidence.');
  if (state?.scenario_approval?.scenario_decisions != null && (!Array.isArray(state.scenario_approval.scenario_decisions) || state.scenario_approval.scenario_decisions.length !== state.scenario_approval.scenarios.length || state.scenario_approval.scenario_decisions.some((item, index) => JSON.stringify(item.scenario) !== JSON.stringify(state.scenario_approval.scenarios[index]) || !humanDecision(item.decision) || !references(item.evidence) || !digestId(item.requirements_revision))))
    throw new Error('Each scenario requires a decision and evidence bound to its revision.');
  if (state?.scenario_approval?.pending != null && (!Array.isArray(state.scenario_approval.pending) || state.scenario_approval.pending.some(item => !nonempty(item?.criterion) || !nonempty(item?.text))))
    throw new Error('Pending scenarios require a criterion and text.');
  if (state?.human_intervention?.status === 'pending' && state.phase === 'development' && ![state.current_stage, state.current_stage === 'publish' ? 'reconcile_publication' : state.current_stage].includes(state.human_intervention.return_activity))
    throw new Error('A human hold must return to the current development stage.');
  const ordered = state?.role === 'aggregate' ? ['project', 'final_checkpoints', 'manual'] : stages;
  if (state?.role === 'aggregate') validateAggregate(state);
  if (!state?.work_item?.provider || !state.work_item.repository || !state.work_item.id || !state.unit || !/^[a-f0-9]{40}$/.test(state.norm_revision ?? ''))
    throw new Error('Checkpoint is missing identity or a normative revision.');
  if ((state.completed?.includes('branch') || state.current_stage === 'frontend') && !state.branch)
    throw new Error('Code activity requires an identified branch.');
  if (!['analysis', 'ready', 'development', 'done'].includes(state.phase) || ![...stages.filter(stage => stage !== 'branch'), 'publish'].includes(state.current_stage))
    throw new Error('Invalid phase or stage.');
  if (!Array.isArray(state.completed) || new Set(state.completed).size !== state.completed.length)
    throw new Error('Invalid completed stages.');
  const expected = ordered.slice(0, state.completed.length);
  if (JSON.stringify(expected) !== JSON.stringify(state.completed))
    throw new Error('Completed stages are out of order.');
  for (const stage of state.completed) {
    const checkpoint = state.checkpoints?.[stage];
    if (checkpoint?.status !== 'done' || !Array.isArray(checkpoint.evidence) || !checkpoint.evidence.length)
      throw new Error(`Completion without an explicit checkpoint: ${stage}`);
  }
  if (state.decomposition != null && state.decomposition !== 'done' && state.decomposition !== 'not_applicable')
    throw new Error('Invalid persisted decomposition.');
  if (state.phase === 'analysis') {
    if (!['project', 'frontend'].includes(state.current_stage) || state.completed.some(stage => !['project', 'branch'].includes(stage)))
      throw new Error('Visual analysis does not complete specification or the definitive frontend.');
  } else if (state.phase === 'ready') {
    const approved = state.visual?.status === 'approved' && state.current_stage === 'spec' && state.completed.includes('branch');
    const nonVisual = state.visual?.status === 'not_applicable' && state.visual.reason && state.current_stage === 'project';
    if ((!approved && !nonVisual) || state.completed.includes('frontend'))
      throw new Error('Visual Ready requires approval and pending planning.');
    if (state.decomposition !== 'done' && state.decomposition !== 'not_applicable')
      throw new Error('Ready requires recorded decomposition.');
  } else if (state.phase === 'development') {
    const next = state.role === 'aggregate' ? ordered[state.completed.length] ?? 'publish' : state.completed.length < 2 ? 'project' : stages[state.completed.length] ?? 'publish';
    if (state.current_stage !== next)
      throw new Error('The current stage is not the first unfinished stage.');
  } else if (state.current_stage !== 'publish' || state.completed.length !== ordered.length || !state.integration?.confirmed)
    throw new Error('Done requires confirmed integration and completed stages.');
  return { phase: state.phase, next: state.current_stage, completed: state.completed };
}

export function validateAggregate(state) {
  const aggregate = state.aggregate;
  const identity = item => JSON.stringify([item?.provider, item?.repository, item?.id, item?.unit]);
  if (!['development', 'done'].includes(state.phase) || !['final_checkpoints', 'manual', 'publish'].includes(state.current_stage) || !digestId(state.requirements?.revision) || aggregate?.requirements_revision !== state.requirements.revision || !commitId(aggregate?.commit) || !nonempty(aggregate.base_ref) || !references(aggregate.evidence) || !Array.isArray(aggregate.expected_units) || !aggregate.expected_units.length || !Array.isArray(aggregate.deliveries))
    throw new Error('Integrated acceptance requires requirements, an integrated revision and explicit expected units.');
  const expected = aggregate.expected_units.map(identity);
  const delivered = aggregate.deliveries.map(delivery => identity(delivery.work_item));
  if (new Set(expected).size !== expected.length || new Set(delivered).size !== delivered.length || JSON.stringify([...expected].sort()) !== JSON.stringify([...delivered].sort()) || aggregate.expected_units.some(item => !item.provider || !item.repository || !item.id || !item.unit))
    throw new Error('Integrated acceptance has a missing, extra or duplicate delivery.');
  if (aggregate.deliveries.some(delivery => !nonempty(delivery.pr) || !commitId(delivery.merge_commit) || !references(delivery.evidence) || delivery.post_merge?.result !== 'passed' || delivery.post_merge?.commit !== aggregate.commit || !references(delivery.post_merge?.evidence)))
    throw new Error('Deliveries require integration and post-merge validation of the integrated set.');
  if (state.completed?.includes('manual') && (!humanDecision(aggregate.acceptance?.decision) || aggregate.acceptance.commit !== aggregate.commit || aggregate.acceptance.requirements_revision !== state.requirements.revision))
    throw new Error('Integrated human acceptance is missing or bound to another revision.');
}

export function prepareIntegratedAcceptance(state, aggregate) {
  if (state.checkpoints?.project?.status !== 'done') throw new Error('Parent identity and scope are not yet proven.');
  if (state.role === 'aggregate') throw new Error('Parent already prepared; resume the checkpoint without restarting acceptance.');
  const prepared = { ...state, role: 'aggregate', phase: 'development', current_stage: 'final_checkpoints', completed: ['project'], aggregate, prior_checkpoints: state.checkpoints, checkpoints: { project: state.checkpoints.project } };
  validateState(prepared);
  return prepared;
}

export function verifyPublication(root, manifest) {
  if (!manifest?.work_item || !Array.isArray(manifest.files)) throw new Error('A reviewed scope manifesto is required.');
  const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 64 * 1024 * 1024 });
  const compare = (expectedFiles, actualPaths, revision) => {
    if (!Array.isArray(expectedFiles)) throw new Error('Accumulated scope is required.');
    const files = new Map(expectedFiles.map(file => [file.path, file.hash]));
    if (files.size !== expectedFiles.length || actualPaths.length !== files.size || actualPaths.some(path => !files.has(path))) throw new Error('Content diverges from the authorized reviewed scope.');
    for (const [path, expected] of files) {
      inside(root, path);
      const entries = git(['ls-tree', '-z', revision, '--', path]).toString();
      const actual = entries ? hash(git(['show', `${revision}:${path}`])) : null;
      if (actual !== expected) throw new Error(`Content diverges from the validated revision: ${path}`);
    }
  };
  const staged = git(['diff', '--cached', '--name-only', '-z', '--no-renames']).toString().split('\0').filter(Boolean);
  const delivery = manifest.delivery;
  if (!nonempty(delivery?.base_ref) || !commitId(delivery.base_commit) || !commitId(delivery.head_commit)) throw new Error('Explicit base and HEAD of the accumulated delivery are required.');
  if (git(['rev-parse', `${delivery.base_ref}^{commit}`]).toString().trim() !== delivery.base_commit || git(['rev-parse', 'HEAD']).toString().trim() !== delivery.head_commit) throw new Error('Base or HEAD changed since the scope review.');
  const base = git(['merge-base', delivery.base_commit, delivery.head_commit]).toString().trim();
  const tree = git(['write-tree']).toString().trim();
  compare(manifest.files, staged, tree);
  const accumulated = git(['diff', '--name-only', '-z', '--no-renames', base, tree]).toString().split('\0').filter(Boolean);
  compare(delivery.files, accumulated, tree);
  return { valid: true, paths: staged, delivery_paths: accumulated, base, tree, head: delivery.head_commit, work_item: manifest.work_item };
}

// Default owner of each activity when the project binds none: the generic Harness process owners of the
// linear flow (packaged skills `harness-<activity>`, H-005), and the canonical refinement skill. Decomposition
// and Ready have no generic owner yet (H-010): their defaults name no packaged skill.
export const defaultDevelopOwners = {
  backend: 'harness-backend',
  decomposition: 'decomposition',
  e2e: 'harness-e2e',
  final_checkpoints: 'harness-final-checkpoints',
  frontend: 'harness-frontend',
  manual: 'harness-manual',
  project: 'harness-project',
  publish: 'harness-publish',
  ready: 'ready',
  refinement: 'feature-refinement',
  spec: 'harness-spec',
};

export function resolveDevelopOwner(key, configured) {
  if (configured && Object.prototype.hasOwnProperty.call(configured, key))
    return configured[key] ?? null;
  return defaultDevelopOwners[key] ?? key;
}

function statusKey(status, values) {
  return Object.entries(values ?? {}).find(([, name]) => name === status)?.[0] ?? null;
}

function hasAcceptanceCriteria(body) {
  return /AC-(?:[A-Za-z0-9._~-]|%[0-9A-Fa-f]{2})+-\d{3}\b/.test(body);
}

function visualNotApplicable(entry) {
  return entry.visual?.status === 'not_applicable';
}

function preparationComplete(entry) {
  return entry.decomposition === 'done' || entry.decomposition === 'not_applicable';
}

export const boardStatusKeys = ['backlog', 'to_analyze', 'analysis', 'analysis_review', 'ready', 'todo', 'in_progress', 'human_review', 'awaiting_merge', 'done'];

export function validateHumanIntervention(intervention, phase) {
  if (intervention == null) return;
  if (!['pending', 'resolved'].includes(intervention.status) || !['analysis', 'development'].includes(intervention.phase) || (intervention.status === 'pending' && intervention.phase !== phase && !(phase === 'ready' && intervention.phase === 'analysis')) || !nonempty(intervention.reason) || !nonempty(intervention.decision_pending) || !nonempty(intervention.return_activity) || !references(intervention.evidence))
    throw new Error('A human hold requires phase, reason, pending decision, return activity and evidence.');
  if (!['refinement', 'frontend_analysis', 'decomposition', 'ready', 'project', 'spec', 'frontend', 'backend', 'e2e', 'final_checkpoints', 'manual', 'publish', 'reconcile_publication'].includes(intervention.return_activity))
    throw new Error('Invalid human return activity.');
  if (intervention.status === 'resolved' && (!humanDecision(intervention.resolution?.decision) || !['resume', 'changes_requested', 'approved'].includes(intervention.resolution?.outcome) || !references(intervention.resolution?.evidence)))
    throw new Error('A sufficient human reply requires an attributed decision and evidence.');
}

// Approval stays on the checkpoint even after another intervention opens.
export function recordScenarioApproval(state) {
  const intervention = state?.human_intervention;
  validateHumanIntervention(intervention, state?.phase);
  if (intervention?.status !== 'resolved' || intervention.phase !== 'analysis' || intervention.return_activity !== 'refinement' || intervention.resolution?.outcome !== 'approved' || !digestId(intervention.requirements_revision) || intervention.requirements_revision !== state.requirements?.revision)
    throw new Error('Scenario approval does not match the intervention and requirements.');
  if (!validScenarios(intervention.scenarios))
    throw new Error('Approval requires the presented scenarios with their criteria.');
  return { ...state, scenario_approval: { requirements_revision: intervention.requirements_revision, scenarios: structuredClone(intervention.scenarios), presentation_evidence: [...intervention.evidence], decision: intervention.resolution.decision, evidence: intervention.resolution.evidence } };
}

// Semantic classification is the owner's responsibility and is recorded on the checkpoint.
export function reconcileEditorialRequirements(before, requirements, impact) {
  if (!before?.requirements || !requirements || requirementsRevision(requirements.normalized ?? '').revision !== requirements.revision || impact?.classification !== 'editorial' || impact.previous_revision !== before.requirements.revision || impact.current_revision !== requirements.revision || !nonempty(impact.decision) || !references(impact.evidence) || !Array.isArray(impact.affected) || impact.affected.length)
    throw new Error('Editorial requirements reconciliation requires coherent revisions, analysis and evidence, with no functional impact.');
  const approval = before.scenario_approval;
  if (approval && (approval.requirements_revision !== before.requirements.revision || (approval.pending?.length ?? 0)))
    throw new Error('A divergent or pending approval cannot be reconciled as editorial.');
  let revisedApproval = approval;
  if (approval) {
    const scenarios = impact.scenarios ?? approval.scenarios;
    const comparison = compareScenarioApprovals(approval.scenarios, scenarios, impact.editorial ?? []);
    if (comparison.pending.length || comparison.removed.length) throw new Error('An editorial change must preserve every scenario through proven equivalence.');
    const existing = approval.scenario_decisions ?? approval.scenarios.map(scenario => ({ scenario, decision: approval.decision, evidence: approval.evidence, requirements_revision: approval.original_requirements_revision ?? approval.requirements_revision }));
    const scenarioDecisions = scenarios.map(scenario => {
      const pair = comparison.preserved.find(item => JSON.stringify(item.current) === JSON.stringify(scenario));
      const prior = existing.find(item => JSON.stringify(item.scenario) === JSON.stringify(pair?.approved));
      if (!prior) throw new Error('Editorial scenario decision was not found.');
      return { ...prior, scenario };
    });
    revisedApproval = { ...approval, scenarios, scenario_decisions: scenarioDecisions, original_requirements_revision: approval.original_requirements_revision ?? approval.requirements_revision, requirements_revision: requirements.revision };
  }
  return { ...before, requirements, requirements_impact: impact, ...(approval ? { scenario_approval: revisedApproval } : {}) };
}

// Compare examples identified by criterion; editorial equivalences are
// explicit owner analysis, not a semantic conclusion from the hash.
export function compareScenarioApprovals(approved, current, editorial = []) {
  const identity = scenario => `${scenario.criterion}\u0000${requirementsRevision(scenario.text).revision}`;
  const valid = scenario => typeof scenario?.criterion === 'string' && /^AC-(?:[A-Za-z0-9._~-]|%[0-9A-Fa-f]{2})+-\d{3,}$/.test(scenario.criterion) && nonempty(scenario.text);
  if (!Array.isArray(approved) || !Array.isArray(current) || !Array.isArray(editorial) || !approved.every(valid) || !current.every(valid))
    throw new Error('Scenarios require an identifiable criterion and non-empty text.');
  const old = new Map(approved.map(scenario => [identity(scenario), scenario]));
  const next = new Map(current.map(scenario => [identity(scenario), scenario]));
  if (old.size !== approved.length || next.size !== current.length)
    throw new Error('Duplicate scenarios do not have an unambiguous identity.');
  const usedOld = new Set();
  const usedNew = new Set();
  const preserved = [];
  for (const [key, scenario] of next) {
    if (old.has(key)) { preserved.push({ approved: old.get(key), current: scenario }); usedOld.add(key); usedNew.add(key); }
  }
  for (const item of editorial) {
    if (!valid(item?.before) || !valid(item?.after) || item.before.criterion !== item.after.criterion || !nonempty(item.reason))
      throw new Error('Editorial equivalence requires an identical criterion and a justification.');
    const beforeKey = identity(item.before);
    const afterKey = identity(item.after);
    if (!old.has(beforeKey) || !next.has(afterKey) || usedOld.has(beforeKey) || usedNew.has(afterKey))
      throw new Error('Editorial equivalence does not match unique scenarios from both revisions.');
    preserved.push({ approved: old.get(beforeKey), current: next.get(afterKey), editorial_reason: item.reason });
    usedOld.add(beforeKey); usedNew.add(afterKey);
  }
  return { preserved, pending: [...next].filter(([key]) => !usedNew.has(key)).map(([, scenario]) => scenario), removed: [...old].filter(([key]) => !usedOld.has(key)).map(([, scenario]) => scenario) };
}

// Machine contract: a functional-reconciliation hold carries `kind: 'functional_reconciliation'`; `reason` is display text only.
// Checkpoints written before the contract value carry no `kind`: only for those, the two historical reason strings are read.
export const FUNCTIONAL_RECONCILIATION = 'functional_reconciliation';
const LEGACY_FUNCTIONAL_REASONS = new Set(['Mudança funcional dos requisitos', 'Functional change to requirements']);
const isFunctionalKind = intervention => intervention?.kind === FUNCTIONAL_RECONCILIATION || (intervention?.kind == null && LEGACY_FUNCTIONAL_REASONS.has(intervention?.reason));

// A resolved history does not turn later interventions into reconciliation.
export function isFunctionalReconciliationIntervention(state) {
  const impact = state?.requirements_impact;
  const intervention = state?.human_intervention;
  return impact?.classification === 'functional' && isFunctionalKind(intervention) && intervention.requirements_revision === impact.candidate?.revision && Array.isArray(impact.scope) && JSON.stringify(intervention.scenarios) === JSON.stringify(impact.scope) && JSON.stringify(intervention.evidence) === JSON.stringify(impact.evidence);
}

export function isActiveFunctionalReconciliation(state) {
  return isFunctionalReconciliationIntervention(state) && state.requirements_impact.resolution == null && state.human_intervention.status === 'pending';
}

// The analysis identifies affected rules, including scenarios whose text stayed the same.
export function beginFunctionalReconciliation(before, candidate, impact) {
  const approval = before?.scenario_approval;
  const superseded = isActiveFunctionalReconciliation(before) && before.human_intervention.requirements_revision !== candidate?.revision;
  if (!approval || approval.requirements_revision !== before.requirements?.revision || (before.human_intervention?.status === 'pending' && !superseded) || !['analysis', 'ready', 'development'].includes(before.phase) || requirementsRevision(candidate?.normalized ?? '').revision !== candidate?.revision || candidate.revision === before.requirements.revision || impact?.classification !== 'functional' || impact.resolution != null || impact.previous_revision !== before.requirements.revision || impact.current_revision !== candidate.revision || !nonempty(impact.decision) || !references(impact.evidence) || !Array.isArray(impact.affected) || !validScenarios(impact.scenarios))
    throw new Error('Functional reconciliation requires a valid approval, a candidate revision and an impact analysis.');
  const comparison = compareScenarioApprovals(approval.scenarios, impact.scenarios, impact.editorial ?? []);
  const affected = new Set(impact.affected);
  if (impact.affected.some(criterion => !approval.scenarios.some(item => item.criterion === criterion) && !impact.scenarios.some(item => item.criterion === criterion))) throw new Error('An affected criterion does not belong to the scenarios.');
  const preserved = comparison.preserved.filter(pair => !affected.has(pair.current.criterion));
  const changed = comparison.preserved.filter(pair => affected.has(pair.current.criterion)).map(pair => ({ change: 'changed', before: pair.approved, after: pair.current }));
  const removed = [...comparison.removed];
  const additions = [];
  for (const scenario of comparison.pending) {
    const matching = removed.filter(previous => previous.criterion === scenario.criterion);
    const candidates = comparison.pending.filter(next => next.criterion === scenario.criterion);
    if (matching.length === 1 && candidates.length === 1) {
      changed.push({ change: 'changed', before: matching[0], after: scenario });
      removed.splice(removed.indexOf(matching[0]), 1);
    } else additions.push({ change: 'added', after: scenario });
  }
  const scope = [...changed, ...additions, ...removed.map(previous => ({ change: 'removed', before: previous }))];
  if (!scope.length) throw new Error('A functional change requires an explicit affected scope.');
  const returnActivity = before.phase === 'development' ? before.current_stage : 'refinement';
  const intervention = { status: 'pending', kind: FUNCTIONAL_RECONCILIATION, phase: before.phase === 'development' ? 'development' : 'analysis', reason: 'Functional change to requirements', decision_pending: 'Approve the identified behavior changes', return_activity: returnActivity, evidence: impact.evidence, requirements_revision: candidate.revision, scenarios: scope };
  return { ...before, requirements_impact: { ...impact, candidate, preserved, scope, ...(superseded ? { superseded_intervention: before.human_intervention } : {}) }, human_intervention: intervention };
}

export function approveFunctionalReconciliation(before, resolution, currentRevision) {
  const impact = before?.requirements_impact;
  const intervention = before?.human_intervention;
  if (!isActiveFunctionalReconciliation(before) || currentRevision !== impact.candidate?.revision || intervention.requirements_revision !== currentRevision || resolution?.requirements_revision !== currentRevision || resolution?.outcome !== 'approved' || !humanDecision(resolution.decision) || !references(resolution.evidence))
    throw new Error('Functional approval requires an explicit reply to the current candidate revision.');
  const previous = before.scenario_approval;
  const existingDecisions = previous.scenario_decisions ?? previous.scenarios.map(scenario => ({ scenario, decision: previous.decision, evidence: previous.evidence, requirements_revision: previous.original_requirements_revision ?? previous.requirements_revision }));
  const decisions = impact.scenarios.map(scenario => {
    const preserved = impact.preserved.find(pair => JSON.stringify(pair.current) === JSON.stringify(scenario));
    if (!preserved) return { scenario, decision: resolution.decision, evidence: resolution.evidence, requirements_revision: currentRevision };
    const prior = existingDecisions.find(item => JSON.stringify(item.scenario) === JSON.stringify(preserved.approved));
    if (!prior) throw new Error('Prior decision for the preserved scenario was not found.');
    return { ...prior, scenario };
  });
  return { ...before, requirements: impact.candidate, requirements_impact: { ...impact, resolution }, human_intervention: { ...intervention, status: 'resolved', resolution }, scenario_approval: { ...previous, requirements_revision: currentRevision, scenarios: impact.scenarios, scenario_decisions: decisions, pending: [] } };
}

// Transfer to Git cannot replace a decision or another item's checkpoint.
export function validateCheckpointTransfer(cardState, branchState) {
  validateState(cardState);
  validateState(branchState);
  if (cardState.branch || !nonempty(branchState.branch) || JSON.stringify(cardState.work_item) !== JSON.stringify(branchState.work_item) || cardState.unit !== branchState.unit || cardState.norm_revision !== branchState.norm_revision)
    throw new Error('Checkpoint transfer with divergent identity, branch or norm.');
  for (const field of ['requirements', 'scenario_approval', 'human_intervention'])
    if (JSON.stringify(cardState[field] ?? null) !== JSON.stringify(branchState[field] ?? null))
      throw new Error(`Checkpoint transfer changed ${field}.`);
  for (const stage of cardState.completed)
    if (!branchState.completed.includes(stage) || JSON.stringify(cardState.checkpoints?.[stage]) !== JSON.stringify(branchState.checkpoints?.[stage]))
      throw new Error(`Checkpoint transfer changed stage ${stage}.`);
  return true;
}

// Provenance is not scenario approval: it records only the valid checkpoint
// observed at the adoption cut and limits reuse to the same revision.
export function makeLegacyAdoptionProvenance(state, sourceCommit, sourceRevision, targetNorm, authorization) {
  validateState(state);
  if (!nonempty(authorization) || state.scenario_approval || !['ready', 'development', 'done'].includes(state.phase) || !commitId(sourceCommit) || !digestId(sourceRevision) || !commitId(targetNorm) || targetNorm === state.norm_revision || !digestId(state.requirements?.revision))
    throw new Error('Provenance requires a published valid checkpoint from before adoption, with identified requirements.');
  const checkpoints = Object.fromEntries(state.completed.map(stage => [stage, state.checkpoints[stage]]));
  return { authorization, source_commit: sourceCommit, source_checkpoint_revision: sourceRevision, previous_norm_revision: state.norm_revision, adoption_norm_revision: targetNorm, requirements_revision: state.requirements.revision, phase: state.phase, completed: [...state.completed], checkpoints_hash: hash(JSON.stringify(checkpoints)) };
}

export function validLegacyAdoption(state, body) {
  const proof = state?.harness_impact?.legacy_adoption;
  if (!proof || !nonempty(proof.authorization) || state.scenario_approval || !commitId(proof.source_commit) || !digestId(proof.source_checkpoint_revision) || !commitId(proof.previous_norm_revision) || !commitId(proof.adoption_norm_revision) || !digestId(proof.requirements_revision) || !Array.isArray(proof.completed) || !['ready', 'development', 'done'].includes(proof.phase) || state.requirements?.revision !== proof.requirements_revision || requirementsRevision(body).revision !== proof.requirements_revision || proof.completed.some((stage, index) => state.completed?.[index] !== stage))
    return false;
  const checkpoints = Object.fromEntries(proof.completed.map(stage => [stage, state.checkpoints?.[stage]]));
  return hash(JSON.stringify(checkpoints)) === proof.checkpoints_hash;
}

export function routeDevelop(entry, options = {}) {
  if (!entry?.item?.id) throw new Error('A card identity is required.');
  const body = String(options.body ?? '');
  const owner = key => resolveDevelopOwner(key, options.owners);
  const kind = statusKey(entry.status, options.status_values);
  const selected = kind === 'todo';
  const route = (activity, invoke, wait_for = null, auto_continue = true) => ({ activity, invoke, wait_for, auto_continue });
  const intervention = entry.human_intervention;
  validateHumanIntervention(intervention, entry.phase);
  if (entry.checkpoint_transfer)
    return route('reconcile_checkpoint', null, 'checkpoint_conflict', false);
  const approval = entry.state?.scenario_approval;
  const legacyAdoption = validLegacyAdoption(entry.state, body);
  const approvedScenarios = approval && humanDecision(approval.decision) && references(approval.evidence) && references(approval.presentation_evidence) && validScenarios(approval.scenarios) && approval.requirements_revision === requirementsRevision(body).revision && (approval.pending == null || (Array.isArray(approval.pending) && approval.pending.length === 0));
  if ((entry.phase === 'development' && !['todo', 'in_progress', 'human_review', 'awaiting_merge'].includes(kind)) ||
      (entry.phase === 'ready' && !['analysis', 'analysis_review', 'ready', 'todo'].includes(kind)) ||
      (entry.phase === 'analysis' && ['ready', 'in_progress', 'human_review', 'awaiting_merge', 'done'].includes(kind)) ||
      (entry.phase === 'done' && !['awaiting_merge', 'human_review', 'done', ...(entry.role === 'aggregate' ? ['in_progress'] : [])].includes(kind)))
    return route('reconcile_checkpoint', null, 'checkpoint_conflict', false);
  if (selected && !['ready', 'development'].includes(entry.phase))
    return route('reconcile_checkpoint', null, 'readiness_required', false);
  if (isActiveFunctionalReconciliation(entry.state) && intervention?.status === 'pending' && intervention.requirements_revision !== requirementsRevision(body).revision)
    return route('reconcile_requirements', owner('project'));
  if (intervention?.status === 'pending')
    return route(intervention.return_activity, null, entry.visual?.status === 'awaiting_approval' ? 'human_visual_approval' : 'human_intervention', false);
  if (entry.requirements_changed || (entry.state?.requirements?.revision && entry.state.requirements.revision !== requirementsRevision(body).revision))
    return route('reconcile_requirements', owner('project'));
  if (!approval && entry.state?.human_intervention?.status === 'resolved' && entry.state.requirements?.revision === requirementsRevision(body).revision) {
    try {
      recordScenarioApproval(entry.state);
      return route('reconcile_checkpoint', owner('project'));
    } catch { /* Without an explicit decision and verifiable content, do not assume approval. */ }
  }
  if (entry.phase === 'development' && entry.state?.role !== 'aggregate' && !approvedScenarios && !legacyAdoption)
    return route('reconcile_checkpoint', null, 'readiness_required', false);
  if (entry.phase === 'done')
    return route('done', null, null, false);
  if (kind === 'awaiting_merge' && entry.phase === 'development' && entry.checkpoints?.[entry.next]?.status === 'blocked' && references(entry.checkpoints[entry.next].evidence))
    return route(entry.next, owner(entry.next));
  if (entry.action === 'reconcile_publication' || kind === 'awaiting_merge')
    return route('reconcile_publication', owner('publish'));
  if (entry.phase === 'development') {
    if (!entry.next) throw new Error('Resume requires an explicit stage.');
    if (kind === 'human_review' && !(intervention?.status === 'resolved' && intervention.phase === 'development' && [entry.next, entry.next === 'publish' ? 'reconcile_publication' : entry.next].includes(intervention.return_activity)))
      return route(entry.next, null, 'checkpoint_conflict', false);
    const next = entry.next;
    return route(next, owner(next));
  }
  if ((entry.phase === 'ready' || kind === 'ready') && !approvedScenarios && !legacyAdoption)
    return route('reconcile_checkpoint', null, 'readiness_required', false);
  if (kind === 'human_review' || (kind === 'analysis_review' && !intervention && entry.visual?.status !== 'awaiting_approval'))
    return route('reconcile_checkpoint', null, 'checkpoint_conflict', false);
  if (kind === 'done')
    return route('reconcile_checkpoint', null, 'checkpoint_conflict', false);
  const refined = /\bREFINED\b/.test(body) && hasAcceptanceCriteria(body);
  if (!refined)
    return route('refinement', owner('refinement'));
  const visualReady = entry.visual?.status === 'approved' || visualNotApplicable(entry);
  if (visualReady) {
    if (!preparationComplete(entry)) {
      if (selected) return route('decomposition', null, 'readiness_required', false);
      return route('decomposition', owner('decomposition'));
    }
    if (selected)
      return route('development', owner(entry.branch ? 'spec' : 'project'));
    if (kind !== 'ready') {
      if (!approvedScenarios && !legacyAdoption)
        return route('refinement', owner('refinement'));
      return route('ready', owner('ready'));
    }
    return route('wait_selection', null, 'human_selection', false);
  }
  if (kind === 'ready' || selected)
    return route('reconcile_checkpoint', null, 'readiness_required', false);
  if (entry.visual?.status === 'awaiting_approval')
    return route('frontend_analysis', owner('frontend'));
  if (!approvedScenarios && intervention?.status === 'resolved' && intervention.return_activity === 'refinement')
    return route('refinement', owner('refinement'));
  return route('frontend_analysis', owner(entry.branch ? 'frontend' : 'project'));
}

// Status changes are effects of the same route, never another technical phase.
export function developTransitions(entry, route, statusValues) {
  const kind = statusKey(entry.status, statusValues);
  if (!kind) throw new Error('Card status is not mapped.');
  if ((route.wait_for === 'human_selection' && !(kind === 'analysis_review' && entry.phase === 'ready' && entry.human_intervention?.status === 'resolved')) || ['checkpoint_conflict', 'readiness_required'].includes(route.wait_for)) return [];
  const phase = entry.phase === 'development' ? 'development' : 'analysis';
  let targets;
  if (route.activity === 'reconcile_checkpoint') targets = [];
  else if (route.activity === 'reconcile_requirements' && entry.human_intervention?.status === 'pending' && ['analysis_review', 'human_review'].includes(kind)) targets = [];
  else if (route.wait_for === 'human_selection') targets = ['analysis', 'ready'];
  else if (route.wait_for && route.wait_for !== 'human_selection')
    targets = [phase === 'development' ? 'human_review' : 'analysis_review'];
  else if (route.activity === 'ready' && entry.phase === 'ready') targets = kind === 'analysis_review' ? ['analysis', 'ready'] : ['ready'];
  else if (route.activity === 'done') targets = ['done'];
  else if (route.activity === 'reconcile_publication') targets = [];
  else if (phase === 'development' || route.activity === 'development') targets = ['in_progress'];
  else if (kind === 'ready' && route.activity === 'wait_selection') targets = [];
  else targets = kind === 'backlog' ? ['to_analyze', 'analysis'] : ['analysis'];
  let source = kind;
  return targets.filter(key => key !== kind).map(key => {
    if (!statusValues[key]) throw new Error(`Required status unavailable: ${key}`);
    const resolved = entry.human_intervention?.status === 'resolved';
    const pending = entry.human_intervention?.status === 'pending';
    const allowed =
      (key === 'to_analyze' && source === 'backlog') ||
      (key === 'analysis' && (source === 'to_analyze' || (source === 'analysis_review' && resolved && entry.human_intervention.phase === 'analysis'))) ||
      (key === 'analysis_review' && ['analysis', 'ready'].includes(source) && pending && ['analysis', 'ready'].includes(entry.phase)) ||
      (key === 'ready' && source === 'analysis' && entry.phase === 'ready' && preparationComplete(entry)) ||
      (key === 'in_progress' && source === 'todo' && ['ready', 'development'].includes(entry.phase) && preparationComplete(entry) && ['approved', 'not_applicable'].includes(entry.visual?.status)) ||
      (key === 'in_progress' && source === 'human_review' && entry.phase === 'development' && resolved && entry.human_intervention.phase === 'development' && [entry.next, entry.next === 'publish' ? 'reconcile_publication' : entry.next].includes(entry.human_intervention.return_activity)) ||
      (key === 'in_progress' && source === 'awaiting_merge' && entry.phase === 'development' && entry.checkpoints?.[entry.next]?.status === 'blocked' && references(entry.checkpoints[entry.next].evidence)) ||
      (key === 'human_review' && ['in_progress', 'awaiting_merge'].includes(source) && entry.phase === 'development' && pending) ||
      (key === 'done' && entry.phase === 'done' && entry.integration?.confirmed && (['awaiting_merge', 'human_review'].includes(source) || (source === 'in_progress' && entry.role === 'aggregate')));
    if (!allowed) throw new Error(`Incompatible transition: ${source} -> ${key}.`);
    source = key;
    return key;
  });
}

export function runDevelopChain(session, handlers, control = {}) {
  if (!session?.entry?.item?.id) throw new Error('A card identity is required.');
  const current = {
    body: session.body ?? '',
    entry: { ...session.entry },
    log: [...(session.log ?? [])],
    owners: session.owners,
    pending: null,
    status_values: session.status_values ?? {},
  };
  const limit = Number.isInteger(control.maxSteps) ? control.maxSteps : 24;
  for (let step = 0; step < limit; step += 1) {
    const route = routeDevelop(current.entry, { body: current.body, owners: current.owners, status_values: current.status_values });
    current.route = route;
    current.log.push({ activity: route.activity, auto_continue: route.auto_continue, invoke: route.invoke, wait_for: route.wait_for });
    if (control.interruptBefore === route.activity && (!control.interruptInvoke || control.interruptInvoke === route.invoke)) {
      current.pending = route.activity;
      control.onPause?.(current, route);
      return { outcome: 'interrupted', session: current, wait_for: null };
    }
    control.beforeRoute?.(current, route);
    if (route.wait_for || !route.invoke) {
      current.pending = route.activity;
      control.onPause?.(current, route);
      return { outcome: route.wait_for ? 'waiting' : 'stopped', session: current, wait_for: route.wait_for };
    }
    const handler = handlers?.dispatch ?? handlers?.[route.activity] ?? handlers?.[route.invoke];
    if (typeof handler !== 'function')
      throw new Error(`Owner missing for ${route.activity}.`);
    const before = JSON.stringify({ body: current.body, entry: current.entry });
    const result = handler(current, route);
    if (result?.status === 'handoff') {
      current.pending = route.activity;
      control.onPause?.(current, route);
      return { outcome: 'invoke', session: current, wait_for: route.wait_for };
    }
    if (result?.status === 'blocked') {
      if (result.entry) current.entry = { ...current.entry, ...result.entry };
      if (result.body != null) current.body = result.body;
      current.pending = route.activity;
      const waiting = { ...route, wait_for: result.wait_for ?? 'human_intervention' };
      current.route = waiting;
      control.onPause?.(current, waiting);
      return { outcome: 'blocked', session: current, wait_for: waiting.wait_for };
    }
    if (result?.body != null) current.body = result.body;
    if (result?.entry) current.entry = { ...current.entry, ...result.entry };
    if (result?.status) current.entry.status = result.status;
    control.afterOwner?.(current, route);
    if (route.activity === 'refinement' && before === JSON.stringify({ body: current.body, entry: current.entry })) {
      current.pending = route.activity;
      return { outcome: 'blocked', session: current, wait_for: null, reason: 'The owner did not produce verifiable progress; resume after correcting the record.' };
    }
  }
  throw new Error('The chain exceeded the step limit.');
}

function splitDiscovery(discovered) {
  const { body, ...entry } = discovered;
  return { body: body ?? '', entry };
}

export function executeDevelop(options) {
  if (typeof options?.discover !== 'function') throw new Error('Card discovery is required.');
  const control = { ...(options.control ?? {}) };
  const previousPause = control.onPause;
  const previousRoute = control.beforeRoute;
  control.beforeRoute = (session, route) => {
    if (!route.wait_for) options.synchronize?.(session, route);
    previousRoute?.(session, route);
  };
  const previousOwner = control.afterOwner;
  control.onPause = (session, route) => {
    options.persist?.(session, route);
    if (route.wait_for) options.synchronize?.(session, route);
    previousPause?.(session, route);
  };
  control.afterOwner = (session, route) => {
    options.persist?.(session, route);
    if (route.activity === 'reconcile_requirements' && session.entry.requirements_reconciliation) options.synchronize?.(session, route);
    if (typeof options.rediscover === 'function') {
      const recovered = splitDiscovery(options.rediscover());
      session.body = recovered.body;
      session.entry = recovered.entry;
    }
    previousOwner?.(session, route);
  };
  const dispatch = (session, route) => {
    const handler = options.handlers?.[route.activity] ?? options.handlers?.[route.invoke];
    if (typeof handler !== 'function')
      return { status: 'handoff' };
    return handler(session, route);
  };
  const discovered = splitDiscovery(options.discover());
  return runDevelopChain({
    body: discovered.body,
    entry: discovered.entry,
    log: options.log ?? [],
    owners: options.ownersMap,
    status_values: options.status_values ?? {},
  }, { dispatch }, control);
}

export function bootstrap(projectFile) {
  const project = readJson(projectFile);
  const config = project.harness;
  if (!config?.installation || !config.source_revision || !/^[a-f0-9]{64}$/.test(config.bundle_digest ?? '')) throw new Error('Harness installation configuration or package digest is missing.');
  const root = config.installation.startsWith('~/') ? expandHome(config.installation) : resolve(dirname(projectFile), '..', config.installation);
  if (hash(normalizeText(readFileSync(resolve(root, 'manifest.json'), 'utf8'))) !== config.bundle_digest)
    throw new Error('The installed package does not match the package selected by the project.');
  const selectedSkill = config.refinement_skill?.startsWith('~/') ? expandHome(config.refinement_skill) : resolve(dirname(projectFile), '..', config.refinement_skill ?? '');
  if (selectedSkill !== resolve(root, 'skills/feature-refinement/SKILL.md'))
    throw new Error('The selected skill does not belong to the canonical installation.');
  if (config.develop_skill) {
    const selectedDevelop = config.develop_skill.startsWith('~/') ? expandHome(config.develop_skill) : resolve(dirname(projectFile), '..', config.develop_skill);
    if (selectedDevelop !== resolve(root, 'skills/develop/SKILL.md'))
      throw new Error('The selected develop skill does not belong to the canonical installation.');
  }
  return { ...verifyInstallation(root, config.source_revision), installation: root, norms: resolve(root, 'norms') };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [action, path, extra] = process.argv.slice(2);
    let result;
    if (action === 'bootstrap') result = bootstrap(resolve(path));
    else if (action === 'aggregate') result = prepareIntegratedAcceptance(readJson(resolve(path)), readJson(resolve(extra)));
    else if (action === 'state') result = validateState(readJson(resolve(path)));
    else if (action === 'requirements') result = requirementsRevision(readFileSync(resolve(path), 'utf8'));
    else if (action === 'identity') result = criterionIdentity(readJson(resolve(path)), Number(extra));
    else if (action === 'scope') result = verifyPublication(resolve(path), readJson(resolve(extra)));
    else if (action === 'route') result = routeDevelop(readJson(resolve(path)), extra ? readJson(resolve(extra)) : {});
    else throw new Error('Use aggregate parent.json integrations.json | bootstrap project.json | state checkpoint.json | requirements body.md | identity item.json sequence | scope repo scope.json | route entry.json options.json.');
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
