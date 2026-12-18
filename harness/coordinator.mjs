// Local serial coordinator, no daemon. APPLIES the runtime decision (decide) and does not decide flow:
// reserves the unit, records the operation before the effect, invokes the adapter, observes, reconciles and
// re-queries decide(). Phase/stage exist only on the checkpoint (seen via decide); the journal stores
// operations, attempts, processes, reservations and budget. Time and ids are injectable.
//
// Contract of decide({ effects }): effects:false (default) = READ-ONLY discovery; effects:true = the same entry
// with persistence of a close request and board sync. Effects of decide({ effects: true }) only
// happen with controlled authorization + confirmed reservation + completed recovery (owner() checked before each
// call). Without authorization/with a suspension, decide is never called; live/uncertain orphan => held with no effects.
//
// Real tool limits (not promised here): the cost cap only applies if the adapter translates it to its CLI
// (limits.maxBudgetUsd, forwarded when limits.maxCostUsd is given); there is no turn or token cap. Turns, tokens and cost are only OBSERVED (parse) and accumulated in the journal; the effective
// per-launch cap is time (perLaunch.timeoutMs) and the cumulative cap is launches/time/reported cost.
import { createHash } from 'node:crypto';
import { revisionOfState } from './close.mjs';

export const DEFAULT_LIMITS = { maxLaunches: 10, maxMs: 2 * 60 * 60 * 1000, maxAttemptsNoProgress: 2, quotaBackoffMs: 15 * 60 * 1000,
  perLaunch: { timeoutMs: 30 * 60 * 1000 } };
const PROCESS_STARTED_AT = Date.now() - Math.round(process.uptime() * 1000);

// Coordinator revision = hash of the serialized checkpoint (`revisionOfState`). close.mjs uses the hash of the raw remote
// file; they match when the file was written by `serializeCheckpoint`. A hand-edited file diverges and is treated
// as a changed revision. With no state, 'sem-checkpoint'.
const defaultRevisionOf = (entry) => (entry?.state ? revisionOfState(entry.state) : 'sem-checkpoint');

// Translates the REAL result of executeDevelop/runDevelopChain ({outcome, session:{entry, route}, wait_for}) into the format
// the coordinator consumes. Done = outcome 'stopped' with route.activity 'done'; 'interrupted' becomes 'stopped'.
export function normalizeDecision(real, { unit, revisionOf = defaultRevisionOf } = {}) {
  const session = real?.session ?? {};
  const entry = session.entry ?? {};
  const route = session.route ?? { activity: null, invoke: null, wait_for: real?.wait_for ?? null };
  const outcome = real?.outcome === 'stopped' && route.activity === 'done' ? 'done'
    : ['invoke', 'waiting', 'blocked'].includes(real?.outcome) ? real.outcome : 'stopped';
  return {
    outcome,
    route: { activity: route.activity ?? null, invoke: route.invoke ?? null, wait_for: route.wait_for ?? real?.wait_for ?? null },
    entry: {
      revision: String(revisionOf(entry)),
      completed: entry.state?.completed ?? entry.completed ?? [],
      next: route.activity ?? entry.next ?? null,
      phase: entry.phase ?? null,
      unit,
    },
  };
}

const revisionOf = (d) => String(d.entry.revision);
// Completed stages + current stage + phase: what measures progress (revision alone can change from a human edit).
const stageOf = (d) => JSON.stringify([d?.entry?.completed ?? [], d?.entry?.next ?? null, d?.entry?.phase ?? null]);
export const progressKey = (d) => createHash('sha256').update(`${stageOf(d)}|${revisionOf(d)}`).digest('hex');
const advanced = (before, now) => now.outcome === 'done' || stageOf(now) !== before;

// A new session receives only owner, scope, references and pending work.
export function buildPrompt(unit, d) {
  const e = d.entry ?? {};
  return [`Owner: ${d.route?.invoke ?? 'undefined'}`, `Scope: unit ${unit}`,
    `References: checkpoint revision ${revisionOf(d)}; phase ${e.phase ?? 'n/a'}`,
    `Pending: activity ${d.route?.activity ?? 'n/a'}`].join('\n');
}

// Recovery after a crash: a pending/uncertain operation is resolved only after observing ALL recorded
// processes and the CURRENT checkpoint. Never treats the snapshot as authority: without a recorded `detail.stage`,
// treat as NOT advanced and leave the operation uncertain (fail-safe; never 'confirmed').
async function recover({ journal, executor, unit, d, onOrphan }) {
  for (const op of journal.pendingOps(unit)) {
    const alive = [];
    for (const p of journal.processes(unit).filter((x) => x.opId === op.id)) {
      if ((await executor.reapOrphan(p)).alive) alive.push(p);
    }
    if (alive.length && onOrphan !== 'kill') return { held: 'orphan_alive', op: op.id, pid: alive[0].pid };
    for (const p of alive) {
      const k = await executor.killTree(p);
      if (k.refused || k.leftovers?.length) return { held: 'orphan_unkillable', op: op.id, pid: p.pid };
    }
    const known = typeof op.detail?.stage === 'string';
    const moved = known && advanced(op.detail.stage, d);
    if (op.status === 'pending') journal.uncertain(op.id, 'recovery: previous coordinator did not finish the operation');
    const evidence = { stageBefore: known ? op.detail.stage : null, stageNow: stageOf(d), revisionBefore: op.revision, revisionNow: revisionOf(d), progressKey: progressKey(d) };
    if (moved) {
      journal.resolve(op.id, 'confirmed', evidence);
      journal.recordProgress(unit, op.activity, op.revision, progressKey(d));
    } else if (known && op.status === 'pending') {
      journal.resolve(op.id, 'failed', evidence); // dead processes and checkpoint without the effect: safe to retry
    } else return { held: 'resultado_incerto', op: op.id }; // uncertain: human/external reconciliation
  }
  return null;
}

const validLaunch = (l) => !!l && typeof l.command === 'string' && l.command !== '' && Array.isArray(l.args) && l.args.every((a) => typeof a === 'string');

export async function runUnit({ unit, execution, decide, adapter, executor, journal, limits: given, cwd, worktree, signal, now = Date.now, sessionId = null, permission, review = null, onOrphan = 'wait', takeover }) {
  const limits = { ...DEFAULT_LIMITS, ...given, perLaunch: { ...DEFAULT_LIMITS.perLaunch, ...given?.perLaunch } };
  const out = (status, extra = {}) => ({ status, unit, ...extra });
  if (review && (!(typeof review.scope === 'string' && review.scope.trim()) || !Array.isArray(review.references) || !review.references.length || review.references.some(x => typeof x !== 'string' || !x.trim()) || (review.focus != null && typeof review.focus !== 'string'))) return out('blocked', { reason: 'review_context_invalid' });
  if (review && (adapter.reviewIsolation !== 'fresh-read-only' || adapter.unapplied?.({ readOnly: true })?.includes('readOnly'))) return out('blocked', { reason: 'review_isolation_unverified' });
  const authorization = journal.controlledAuthorization(unit);
  if (!authorization) return out('suspended', { reason: 'sem_autorizacao_controlada' });
  let susp = journal.suspension(unit);
  if (susp?.kind === 'quota' && susp.until != null && journal.expireSuspension(unit, now())) susp = null; // backoff vencido
  if (susp) return out('suspended', { reason: susp.reason, kind: susp.kind, until: susp.until });

  const info = await executor.getProcessInfo?.(process.pid);
  const who = { pid: process.pid, startedAtMs: info?.startMs ?? info?.startedAtMs ?? PROCESS_STARTED_AT };
  let r = journal.reserve({ unit, worktree, execution, owner: who });
  // The reservation is taken only if the owner is NOT alive by identity (pid + start), never by age.
  const mayTake = takeover ?? (async (h) => !!h?.owner && typeof executor.isAlive === 'function' && !(await executor.isAlive(h.owner.pid, h.owner.startedAtMs)));
  if (!r.ok && await mayTake(r.holder)) { journal.release(unit, r.holder.execution); r = journal.reserve({ unit, worktree, execution, owner: who }); }
  if (!r.ok) return out('held', { reason: 'reservada', holder: r.holder });
  const owner = () => journal.holder(unit)?.execution === execution;
  const suspend = (kind, reason, extra, until) => { journal.suspend(unit, reason, { kind, until }); return out('suspended', { kind, reason, ...extra }); };
  const lost = () => out('held', { reason: 'reserva_perdida', stale: true });
  let sid = sessionId;
  let queuedReview = false;
  let reviewFeedback = null;
  let feedbackOpId = null;
  let feedbackRevision = null;
  try {
    // READ-ONLY discovery: feeds recovery; live orphan/uncertain operation => held with no effect.
    const discovered = await decide({ effects: false });
    if (!owner()) return lost();
    const orphan = await recover({ journal, executor, unit, d: discovered, onOrphan });
    if (orphan) return out('held', { reason: orphan.held, ...orphan });
    if (!owner()) return lost();
    const pendingReview = journal.pendingReview?.(unit);
    if (pendingReview) {
      if (review || pendingReview.revision !== revisionOf(discovered) || !pendingReview.implementationSessionId || !pendingReview.text)
        return out('blocked', { reason: 'review_recovery_stale' });
      if (sessionId && sessionId !== pendingReview.implementationSessionId) return out('blocked', { reason: 'review_recovery_session_mismatch' });
      sid = pendingReview.implementationSessionId; reviewFeedback = pendingReview.text; feedbackOpId = pendingReview.opId; feedbackRevision = pendingReview.revision;
    }
    // Authorization + reservation + recovery complete: from here decide({ effects: true }) may have effects.
    let d = await decide({ effects: true });
    if (!owner()) return lost();

    for (;;) {
      if (signal?.aborted) return out('cancelled');
      const other = d.unit ?? (typeof d.entry?.unit === 'string' ? d.entry.unit : null);
      if (other && other !== unit) return out('stopped', { reason: 'prioridade_mudou', nextUnit: other });
      if (d.outcome === 'done') return out('done', { decision: d });
      if (d.outcome === 'waiting') return out('waiting', { waitFor: d.route?.wait_for ?? null, decision: d });
      if (d.outcome === 'blocked') return out('blocked', { decision: d });
      if (d.outcome !== 'invoke') return out('stopped', { reason: d.outcome, decision: d });

      const activity = review ? `review:${d.route?.activity}` : d.route?.activity;
      const rev = revisionOf(d);
      if (feedbackOpId && feedbackRevision !== rev) return out('blocked', { reason: 'review_recovery_stale' });
      const before = stageOf(d);
      const b = journal.budget(unit);
      const maxLaunches = limits.maxLaunches + b.allowance.launches;
      const maxMs = limits.maxMs + b.allowance.ms;
      if (b.launches >= maxLaunches) return suspend('budget', `launch budget exhausted (${b.launches}/${maxLaunches})`);
      if (b.ms >= maxMs) return suspend('budget', `time budget exhausted (${b.ms}/${maxMs} ms)`);
      if (limits.maxCostUsd > 0 && (b.costUsd ?? 0) >= limits.maxCostUsd) return suspend('budget', `cost budget exhausted (${b.costUsd}/${limits.maxCostUsd} USD)`);
      // Current-decision revision on the reservation (idempotent: same execution and owner); refusal = reservation lost.
      if (!journal.reserve({ unit, worktree, revision: rev, execution, owner: who }).ok) return lost();
      const count = journal.attempts(unit, activity, rev) + 1;
      if (count > limits.maxAttemptsNoProgress) return suspend('no-progress', `no progress in ${activity} on revision ${rev} after ${count - 1} attempts`);

      // Effective launch cap: the smaller of the per-launch cap and remaining time budget.
      const timeoutMs = Math.min(limits.perLaunch.timeoutMs ?? Infinity, maxMs - b.ms);
      const maxBudgetUsd = limits.maxCostUsd > 0 ? limits.maxCostUsd - (b.costUsd ?? 0) : limits.perLaunch.maxBudgetUsd;
      const t0 = now();
      // Launch validated BEFORE begin: a project adapter that throws or returns an invalid shape neither charges nor opens an operation.
      let launch;
      try { const prompt = review ? [`Independent read-only review of unit ${unit}.`, `Scope: ${review.scope}`, `References: ${review.references.join('; ')}`, `Focus: ${review.focus ?? 'material review of the scope'}`, 'Do not fix; report only material findings with evidence.'].join('\n') : [buildPrompt(unit, d), ...(reviewFeedback ? [`Independent review result (revision ${rev}):\n${reviewFeedback}`] : [])].join('\n\n'); launch = adapter.buildLaunch({ prompt, cwd, sessionId: review ? null : sid, limits: { ...limits.perLaunch, ...(maxBudgetUsd > 0 ? { maxBudgetUsd } : {}) }, permission: review ? { ...permission, readOnly: true } : permission }); } catch (e) {
        return out('blocked', { reason: 'adapter_invalid', error: String(e?.message ?? e) });
      }
      if (!validLaunch(launch)) return out('blocked', { reason: 'adapter_invalid', error: 'buildLaunch must return {command: non-empty string, args: string[]}' });
      const resumedReview = !review && reviewFeedback ? feedbackOpId : null;
      // Launch charge and attempt in the SAME begin transaction: there is no launch without a charge.
      const opId = journal.begin({ execution, unit, revision: rev, activity, kind: 'launch', consume: { launches: 1 }, attempt: true,
        detail: { stage: before, progressKey: progressKey(d), adapter: adapter.name ?? null, startedAt: t0, ...(resumedReview ? { resumedReview } : {}),
          authorization: { opId: authorization.opId, by: authorization.by, checkpointRevision: authorization.checkpointRevision } } });
      let res = null; let p = {};
      try {
        res = await executor.runProcess({ ...launch, cwd, timeoutMs, signal,
          onSpawn: ({ pid, startedAtMs, command }) => journal.recordProcess(opId, { pid, startedAtMs, command }),
          onIdentity: ({ pid, startedAtMs }) => journal.recordProcess(opId, { pid, startedAtMs }),
          onTree: (tree) => { for (const t of tree ?? []) journal.recordProcess(opId, { pid: t.pid, startedAtMs: t.startedAtMs }); } });
        for (const t of res.tree ?? []) journal.recordProcess(opId, { pid: t.pid, startedAtMs: t.startedAtMs });
        p = adapter.parse(res);
      } catch (e) {
        if (journal.op(opId).status === 'pending') journal.uncertain(opId, `exception during launch: ${e?.message ?? e}`); // unknown effect
        throw e;
      } finally {
        // Observed time, turns, tokens and cost are charged even on failure (from the operation startedAt).
        journal.consume(unit, { ms: Math.max(0, (res?.endedAtMs ?? now()) - (res?.startedAtMs ?? t0)), turns: p.turns ?? 0, tokens: p.tokens ?? null, costUsd: p.costUsd ?? null });
      }
      if (!review) { sid = p.sessionId ?? sid; if (resumedReview) { reviewFeedback = null; feedbackOpId = null; feedbackRevision = null; } }
      if (!owner()) return lost(); // operation stays pending for the current owner to reconcile

      if (res.status === 'cancelled' || signal?.aborted) { journal.fail(opId, 'cancelled by the user'); return out('cancelled'); }
      // Missing tool/shim: ENVIRONMENT error (no process was created). Not a no-progress attempt: refund the charge.
      if (res.status === 'spawn_error' && res.pid == null) {
        journal.fail(opId, `environment: ${res.error ?? 'tool unavailable'}`, { retryable: false });
        journal.refund(opId);
        return out('error', { reason: 'ferramenta_indisponivel', op: opId, error: res.error ?? null, detail: res.detail ?? null, path: res.shimPath ?? null });
      }
      if (res.leftovers?.length || (res.status === 'spawn_error' && res.pid != null)) {
        journal.uncertain(opId, `uncertain result: ${res.error ?? 'leftover processes'}`);
        return out('error', { reason: 'resultado_incerto', op: opId });
      }

      if (!owner()) return lost(); // possession checked before any decide with effects
      if (review) {
        const fresh = await decide({ effects: false });
        if (!owner()) return lost();
        if (p.denied) { journal.fail(opId, 'permission denied'); return { ...suspend('permission', 'permission denied by the tool'), status: 'blocked', stop: 3, implementationSessionId: sid }; }
        if (p.quota) { journal.fail(opId, 'quota/rate-limit', { retryable: true }); return suspend('quota', 'tool quota or rate-limit', { backoffMs: limits.quotaBackoffMs, until: now() + limits.quotaBackoffMs, implementationSessionId: sid }, now() + limits.quotaBackoffMs); }
        if (res.status !== 'exited' || res.exitCode !== 0 || !p.sessionId || p.sessionId === sid || typeof p.text !== 'string' || !p.text.trim() || p.text.length > 100000 || revisionOf(fresh) !== rev) {
          journal.fail(opId, 'independent review not proven');
          return out('blocked', { reason: 'review_unverified', implementationSessionId: sid, detail: { status: res.status, exitCode: res.exitCode, sessionPresent: !!p.sessionId, sameSession: !!p.sessionId && p.sessionId === sid, stale: revisionOf(fresh) !== rev } });
        }
        journal.confirm(opId, { sessionId: p.sessionId, revision: rev, scope: review.scope, focus: review.focus ?? null, ...(queuedReview ? { queuedReview: true, implementationSessionId: sid, text: p.text } : {}) });
        if (queuedReview) {
          feedbackOpId = opId; feedbackRevision = rev; reviewFeedback = p.text ?? '';
          review = null; queuedReview = false; d = fresh;
          continue;
        }
        return out('reviewed', { review: { sessionId: p.sessionId, revision: rev, scope: review.scope, text: p.text ?? '' }, implementationSessionId: sid });
      }
      const ok = res.status === 'exited' && res.exitCode === 0;
      let requested = null;
      if (ok && !p.denied && !p.quota) {
        try { requested = JSON.parse(p.text ?? '')?.harness_review ?? null; } catch { /* ordinary owner response */ }
      }
      const fresh = await decide({ effects: !requested });
      if (!owner()) return lost();
      if (fresh.outcome === 'blocked') {
        // A block (e.g. uncertain/refused/diverged close) is not progress: neither confirm nor zero attempts.
        const why = `decision blocked after launch: ${fresh.reason ?? 'no reason'}`;
        if (ok) journal.uncertain(opId, why); else journal.fail(opId, why, { retryable: true });
        return out('blocked', { reason: fresh.reason ?? null, decision: fresh });
      }
      if (requested) {
        if (advanced(before, fresh) || revisionOf(fresh) !== rev) {
          journal.fail(opId, 'checkpoint changed during the review request');
          return out('blocked', { reason: 'review_request_stale', implementationSessionId: sid });
        }
        if (!sid || typeof requested.scope !== 'string' || !requested.scope.trim() || !Array.isArray(requested.references) || !requested.references.length || requested.references.some(x => typeof x !== 'string' || !x.trim()) || (requested.focus != null && typeof requested.focus !== 'string') || adapter.reviewIsolation !== 'fresh-read-only' || adapter.unapplied?.({ readOnly: true })?.includes('readOnly')) {
          journal.fail(opId, 'invalid independent-review request');
          return out('blocked', { reason: 'review_request_invalid' });
        }
        journal.confirm(opId, { exitCode: 0, status: res.status, reviewRequested: true, sessionId: sid });
        review = { scope: requested.scope, references: requested.references, ...(requested.focus != null ? { focus: requested.focus } : {}) };
        queuedReview = true; reviewFeedback = null; d = fresh;
        continue;
      }
      if (advanced(before, fresh)) {
        // Real checkpoint progress beats textual or structured denial/quota signals.
        journal.confirm(opId, { exitCode: res.exitCode, status: res.status, progressKey: progressKey(fresh), sessionId: p.sessionId, denied: p.denied || undefined });
        journal.recordProgress(unit, activity, rev, progressKey(fresh));
      } else if (p.denied) {
        journal.fail(opId, 'permission denied');
        return { ...suspend('permission', 'permission denied by the tool'), status: 'blocked', stop: 3 };
      } else if (p.quota) {
        journal.fail(opId, 'quota/rate-limit', { retryable: true });
        return suspend('quota', 'tool quota or rate-limit', { backoffMs: limits.quotaBackoffMs, until: now() + limits.quotaBackoffMs }, now() + limits.quotaBackoffMs);
      } else if (revisionOf(fresh) !== rev) {
        journal.fail(opId, 'checkpoint revision changed during execution: effect discarded (stale)', { retryable: true });
      } else if (ok) {
        journal.confirm(opId, { exitCode: 0, status: res.status, noProgress: true });
      } else journal.fail(opId, `failure: ${res.status} exit=${res.exitCode}`, { retryable: true });
      d = fresh;
    }
  } finally {
    journal.release(unit, execution);
  }
}
