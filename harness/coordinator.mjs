// Coordenador local, serial, sem daemon. APLICA a decisão do runtime (decide) e não decide fluxo:
// reserva a unidade, registra a operação antes do efeito, aciona o adaptador, observa, reconcilia e
// reconsulta decide(). Fase/etapa só existem no checkpoint (vistos via decide); o diário guarda
// operações, tentativas, processos, reservas e orçamento. Tempo e ids são injetáveis.
//
// Contrato de decide({ effects }): effects:false (padrão) = descoberta SOMENTE LEITURA; effects:true = mesma entrada
// com persistência de pedido de fechamento e sincronização do board. Os efeitos de decide({ effects: true }) só
// ocorrem com autorização controlada + reserva confirmada + recuperação concluída (owner() conferido antes de cada
// chamada). Sem autorização/com suspensão, nenhum decide é chamado; órfão vivo/incerto => held sem efeitos.
//
// Limites reais da ferramenta (não prometidos aqui): o teto de custo só vale se o adaptador o traduz para a sua CLI
// (limits.maxBudgetUsd, repassado quando limits.maxCostUsd é informado); não há teto de turnos nem de tokens. Turnos, tokens e custo são apenas OBSERVADOS (parse) e acumulados no diário; o teto
// efetivo por lançamento é o tempo (perLaunch.timeoutMs) e o cumulativo é lançamentos/tempo/custo informado.
import { createHash } from 'node:crypto';
import { revisionOfState } from './close.mjs';

export const DEFAULT_LIMITS = { maxLaunches: 10, maxMs: 2 * 60 * 60 * 1000, maxAttemptsNoProgress: 2, quotaBackoffMs: 15 * 60 * 1000,
  perLaunch: { timeoutMs: 30 * 60 * 1000 } };
const PROCESS_STARTED_AT = Date.now() - Math.round(process.uptime() * 1000);

// Revisão do coordenador = hash do checkpoint serializado (`revisionOfState`). A de close.mjs é o hash do arquivo remoto
// bruto; coincidem quando o arquivo foi gravado por `serializeCheckpoint`. Arquivo editado à mão diverge e é tratado
// como revisão alterada. Sem estado, 'sem-checkpoint'.
const defaultRevisionOf = (entry) => (entry?.state ? revisionOfState(entry.state) : 'sem-checkpoint');

// Traduz o resultado REAL de executeDevelop/runDevelopChain ({outcome, session:{entry, route}, wait_for}) para o formato
// que o coordenador consome. Concluído = outcome 'stopped' com route.activity 'done'; 'interrupted' vira 'stopped'.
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
// Etapas concluídas + etapa atual + fase: o que mede avanço (a revisão sozinha pode mudar por edição humana).
const stageOf = (d) => JSON.stringify([d?.entry?.completed ?? [], d?.entry?.next ?? null, d?.entry?.phase ?? null]);
export const progressKey = (d) => createHash('sha256').update(`${stageOf(d)}|${revisionOf(d)}`).digest('hex');
const advanced = (before, now) => now.outcome === 'done' || stageOf(now) !== before;

// Sessão nova recebe só owner, escopo, referências e pendência.
export function buildPrompt(unit, d) {
  const e = d.entry ?? {};
  return [`Owner: ${d.route?.invoke ?? 'indefinido'}`, `Escopo: unidade ${unit}`,
    `Referências: checkpoint revisão ${revisionOf(d)}; fase ${e.phase ?? 'n/d'}`,
    `Pendência: atividade ${d.route?.activity ?? 'n/d'}`].join('\n');
}

// Recuperação após queda: operação pendente/incerta só é resolvida depois de observar TODOS os processos
// registrados e o checkpoint ATUAL. Nunca decide pelo snapshot como autoridade: sem `detail.stage` registrado,
// trata como NÃO avançou e deixa a operação incerta (falha segura; nunca 'confirmed').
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
    if (op.status === 'pending') journal.uncertain(op.id, 'recuperação: coordenador anterior não concluiu a operação');
    const evidence = { stageBefore: known ? op.detail.stage : null, stageNow: stageOf(d), revisionBefore: op.revision, revisionNow: revisionOf(d), progressKey: progressKey(d) };
    if (moved) {
      journal.resolve(op.id, 'confirmed', evidence);
      journal.recordProgress(unit, op.activity, op.revision, progressKey(d));
    } else if (known && op.status === 'pending') {
      journal.resolve(op.id, 'failed', evidence); // processos mortos e checkpoint sem o efeito: seguro repetir
    } else return { held: 'resultado_incerto', op: op.id }; // incerta: reconciliação humana/externa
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
  // Reserva só é tomada se o dono NÃO estiver vivo por identidade (pid + início), nunca por idade.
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
    // Descoberta SOMENTE LEITURA: alimenta a recuperação; órfão vivo/operação incerta => held sem nenhum efeito.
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
    // Autorização + reserva + recuperação concluídas: a partir daqui decide({ effects: true }) pode ter efeitos.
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
      if (b.launches >= maxLaunches) return suspend('budget', `orçamento de lançamentos esgotado (${b.launches}/${maxLaunches})`);
      if (b.ms >= maxMs) return suspend('budget', `orçamento de tempo esgotado (${b.ms}/${maxMs} ms)`);
      if (limits.maxCostUsd > 0 && (b.costUsd ?? 0) >= limits.maxCostUsd) return suspend('budget', `orçamento de custo esgotado (${b.costUsd}/${limits.maxCostUsd} USD)`);
      // Revisão da decisão corrente na reserva (idempotente: mesma execution e owner); recusa = reserva perdida.
      if (!journal.reserve({ unit, worktree, revision: rev, execution, owner: who }).ok) return lost();
      const count = journal.attempts(unit, activity, rev) + 1;
      if (count > limits.maxAttemptsNoProgress) return suspend('no-progress', `sem progresso em ${activity} na revisão ${rev} após ${count - 1} tentativas`);

      // Teto efetivo do lançamento: o menor entre o por-lançamento e o que resta do orçamento de tempo.
      const timeoutMs = Math.min(limits.perLaunch.timeoutMs ?? Infinity, maxMs - b.ms);
      const maxBudgetUsd = limits.maxCostUsd > 0 ? limits.maxCostUsd - (b.costUsd ?? 0) : limits.perLaunch.maxBudgetUsd;
      const t0 = now();
      // Lançamento validado ANTES do begin: adaptador do projeto que lança ou devolve forma inválida não cobra nem abre operação.
      let launch;
      try { const prompt = review ? [`Revisão independente somente leitura da unidade ${unit}.`, `Escopo: ${review.scope}`, `Referências: ${review.references.join('; ')}`, `Foco: ${review.focus ?? 'revisão material do escopo'}`, 'Não corrija; relate apenas achados materiais com evidências.'].join('\n') : [buildPrompt(unit, d), ...(reviewFeedback ? [`Resultado da revisão independente (revisão ${rev}):\n${reviewFeedback}`] : [])].join('\n\n'); launch = adapter.buildLaunch({ prompt, cwd, sessionId: review ? null : sid, limits: { ...limits.perLaunch, ...(maxBudgetUsd > 0 ? { maxBudgetUsd } : {}) }, permission: review ? { ...permission, readOnly: true } : permission }); } catch (e) {
        return out('blocked', { reason: 'adapter_invalid', error: String(e?.message ?? e) });
      }
      if (!validLaunch(launch)) return out('blocked', { reason: 'adapter_invalid', error: 'buildLaunch deve devolver {command: string não vazia, args: string[]}' });
      const resumedReview = !review && reviewFeedback ? feedbackOpId : null;
      // Cobrança do lançamento e da tentativa na MESMA transação do begin: não há lançamento sem cobrança.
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
        if (journal.op(opId).status === 'pending') journal.uncertain(opId, `exceção no lançamento: ${e?.message ?? e}`); // efeito desconhecido
        throw e;
      } finally {
        // Tempo, turnos, tokens e custo observados são cobrados mesmo em falha (por startedAt da operação).
        journal.consume(unit, { ms: Math.max(0, (res?.endedAtMs ?? now()) - (res?.startedAtMs ?? t0)), turns: p.turns ?? 0, tokens: p.tokens ?? null, costUsd: p.costUsd ?? null });
      }
      if (!review) { sid = p.sessionId ?? sid; if (resumedReview) { reviewFeedback = null; feedbackOpId = null; feedbackRevision = null; } }
      if (!owner()) return lost(); // operação fica pendente para o dono atual reconciliar

      if (res.status === 'cancelled' || signal?.aborted) { journal.fail(opId, 'cancelado pelo usuário'); return out('cancelled'); }
      // Ferramenta ausente/shim: erro de AMBIENTE (nenhum processo foi criado). Não é tentativa sem progresso: devolve a cobrança.
      if (res.status === 'spawn_error' && res.pid == null) {
        journal.fail(opId, `ambiente: ${res.error ?? 'ferramenta indisponível'}`, { retryable: false });
        journal.refund(opId);
        return out('error', { reason: 'ferramenta_indisponivel', op: opId, error: res.error ?? null, detail: res.detail ?? null, path: res.shimPath ?? null });
      }
      if (res.leftovers?.length || (res.status === 'spawn_error' && res.pid != null)) {
        journal.uncertain(opId, `resultado incerto: ${res.error ?? 'processos remanescentes'}`);
        return out('error', { reason: 'resultado_incerto', op: opId });
      }

      if (!owner()) return lost(); // posse conferida antes de qualquer decide com efeitos
      if (review) {
        const fresh = await decide({ effects: false });
        if (!owner()) return lost();
        if (p.denied) { journal.fail(opId, 'permissão negada'); return { ...suspend('permission', 'permissão negada pela ferramenta'), status: 'blocked', stop: 3, implementationSessionId: sid }; }
        if (p.quota) { journal.fail(opId, 'quota/rate-limit', { retryable: true }); return suspend('quota', 'quota ou rate-limit da ferramenta', { backoffMs: limits.quotaBackoffMs, until: now() + limits.quotaBackoffMs, implementationSessionId: sid }, now() + limits.quotaBackoffMs); }
        if (res.status !== 'exited' || res.exitCode !== 0 || !p.sessionId || p.sessionId === sid || typeof p.text !== 'string' || !p.text.trim() || p.text.length > 100000 || revisionOf(fresh) !== rev) {
          journal.fail(opId, 'revisão independente não comprovada');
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
        try { requested = JSON.parse(p.text ?? '')?.harness_review ?? null; } catch { /* resposta comum do owner */ }
      }
      const fresh = await decide({ effects: !requested });
      if (!owner()) return lost();
      if (fresh.outcome === 'blocked') {
        // Bloqueio (ex.: fechamento incerto/recusado/divergente) não é avanço: não confirma nem zera tentativas.
        const why = `decisão bloqueada após o lançamento: ${fresh.reason ?? 'sem motivo'}`;
        if (ok) journal.uncertain(opId, why); else journal.fail(opId, why, { retryable: true });
        return out('blocked', { reason: fresh.reason ?? null, decision: fresh });
      }
      if (requested) {
        if (advanced(before, fresh) || revisionOf(fresh) !== rev) {
          journal.fail(opId, 'checkpoint mudou durante pedido de revisão');
          return out('blocked', { reason: 'review_request_stale', implementationSessionId: sid });
        }
        if (!sid || typeof requested.scope !== 'string' || !requested.scope.trim() || !Array.isArray(requested.references) || !requested.references.length || requested.references.some(x => typeof x !== 'string' || !x.trim()) || (requested.focus != null && typeof requested.focus !== 'string') || adapter.reviewIsolation !== 'fresh-read-only' || adapter.unapplied?.({ readOnly: true })?.includes('readOnly')) {
          journal.fail(opId, 'pedido de revisão independente inválido');
          return out('blocked', { reason: 'review_request_invalid' });
        }
        journal.confirm(opId, { exitCode: 0, status: res.status, reviewRequested: true, sessionId: sid });
        review = { scope: requested.scope, references: requested.references, ...(requested.focus != null ? { focus: requested.focus } : {}) };
        queuedReview = true; reviewFeedback = null; d = fresh;
        continue;
      }
      if (advanced(before, fresh)) {
        // Avanço real do checkpoint vence sinais textuais ou estruturados de negação/quota.
        journal.confirm(opId, { exitCode: res.exitCode, status: res.status, progressKey: progressKey(fresh), sessionId: p.sessionId, denied: p.denied || undefined });
        journal.recordProgress(unit, activity, rev, progressKey(fresh));
      } else if (p.denied) {
        journal.fail(opId, 'permissão negada');
        return { ...suspend('permission', 'permissão negada pela ferramenta'), status: 'blocked', stop: 3 };
      } else if (p.quota) {
        journal.fail(opId, 'quota/rate-limit', { retryable: true });
        return suspend('quota', 'quota ou rate-limit da ferramenta', { backoffMs: limits.quotaBackoffMs, until: now() + limits.quotaBackoffMs }, now() + limits.quotaBackoffMs);
      } else if (revisionOf(fresh) !== rev) {
        journal.fail(opId, 'revisão do checkpoint mudou durante a execução: efeito descartado (stale)', { retryable: true });
      } else if (ok) {
        journal.confirm(opId, { exitCode: 0, status: res.status, noProgress: true });
      } else journal.fail(opId, `falha: ${res.status} exit=${res.exitCode}`, { retryable: true });
      d = fresh;
    }
  } finally {
    journal.release(unit, execution);
  }
}
