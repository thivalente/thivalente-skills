// Diário SQLite local do coordenador. Guarda SOMENTE operações, tentativas, processos,
// reservas, orçamento operacional, suspensões e recibos, ligados à identidade da unidade
// (`provider:repository:itemId[:unit]`) e à revisão esperada do checkpoint. Nunca guarda
// fase/etapa nem decide a próxima atividade: o checkpoint publicado é a única autoridade.
// Exige Node >= 22.13 (módulo embutido `node:sqlite`; em 22.5-22.12 exigia --experimental-sqlite); sem dependências npm.
// Localização do arquivo: decidida por quem chama. Sugestão (não implementada aqui):
// `<home>/.agents/harness/journal.sqlite`, única por usuário/instalação.
// Ausência de diário ou de registro NUNCA autoriza nada; quem chama suspende a unidade.
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';

export const SCHEMA_VERSION = 2;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS reservations(unit TEXT PRIMARY KEY, worktree TEXT, revision TEXT, execution TEXT NOT NULL, at INTEGER,
  owner_pid INTEGER, owner_started_at_ms INTEGER);
CREATE TABLE IF NOT EXISTS ops(id TEXT PRIMARY KEY, execution TEXT NOT NULL, unit TEXT NOT NULL, revision TEXT, activity TEXT,
  kind TEXT, detail TEXT, status TEXT NOT NULL, result TEXT, error TEXT, retryable INTEGER, evidence TEXT,
  at INTEGER, updated INTEGER);
CREATE INDEX IF NOT EXISTS ops_unit ON ops(unit, status);
CREATE TABLE IF NOT EXISTS processes(op_id TEXT NOT NULL, pid INTEGER NOT NULL, started_at_ms INTEGER, command TEXT, tree TEXT,
  PRIMARY KEY(op_id, pid));
CREATE TABLE IF NOT EXISTS attempts(unit TEXT, activity TEXT, revision TEXT, count INTEGER NOT NULL DEFAULT 0, evidence TEXT,
  PRIMARY KEY(unit, activity, revision));
CREATE TABLE IF NOT EXISTS budget(unit TEXT PRIMARY KEY, launches INTEGER NOT NULL DEFAULT 0, ms INTEGER NOT NULL DEFAULT 0,
  turns INTEGER NOT NULL DEFAULT 0, tokens INTEGER, cost_usd REAL, allow_launches INTEGER NOT NULL DEFAULT 0, allow_ms INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS suspensions(unit TEXT PRIMARY KEY, reason TEXT, kind TEXT, at INTEGER, until INTEGER);
CREATE TABLE IF NOT EXISTS transfers(id TEXT PRIMARY KEY, unit TEXT, receipt TEXT, at INTEGER);
`;

// Gravidade das suspensões: uma suspensão posterior nunca rebaixa a anterior mais grave.
const SEVERITY = { quota: 1, 'no-progress': 2, budget: 3, manual: 3, transfer: 4, permission: 5 };

const n = (v) => (v === undefined ? null : v);
const j = (v) => (v === undefined ? null : JSON.stringify(v));
const unj = (s) => (s == null ? null : JSON.parse(s));
const filled = (s) => typeof s === 'string' && s.trim() !== '';
const need = (cond, msg) => { if (!cond) throw new Error(msg); };
// Texto de erro/nota: string passa direto; Error usa a mensagem; objeto vira JSON (nunca "[object Object]").
const text = (v) => (v == null ? null : typeof v === 'string' ? v : v instanceof Error ? v.message : JSON.stringify(v));
const owner = (p, s) => (p == null ? null : { pid: p, startedAtMs: s });

export const MIN_NODE = [22, 13];
export function assertNodeVersion(version = process.versions.node) {
  const [maj, min] = String(version).split('.').map(Number);
  need(maj > MIN_NODE[0] || (maj === MIN_NODE[0] && min >= MIN_NODE[1]), `diário: exige Node >= ${MIN_NODE.join('.')} (encontrado ${version}); sem isso o módulo node:sqlite não está disponível`);
}

export function openJournal(path, { now = Date.now, id = randomUUID, nodeVersion } = {}) {
  assertNodeVersion(nodeVersion);
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout = 5000');
  try {
    db.exec('PRAGMA journal_mode = WAL');
    // Criação e verificação na mesma transação: aberturas concorrentes não corrompem nem duplicam o schema.
    db.exec('BEGIN IMMEDIATE');
    try {
      const v = db.prepare('PRAGMA user_version').get().user_version;
      const tables = db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table'").get().n;
      need(v <= SCHEMA_VERSION, `diário: schema v${v} é mais novo que o suportado (v${SCHEMA_VERSION})`);
      need(v === 0 ? tables === 0 : v === SCHEMA_VERSION, `diário: schema desconhecido (v${v})`);
      if (v === 0) { db.exec(SCHEMA); db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`); }
      db.exec('COMMIT');
    } catch (e) { try { db.exec('ROLLBACK'); } catch { /* sem transação */ } throw e; }
  } catch (e) { db.close(); throw e; }

  const q = (sql) => db.prepare(sql);
  const tx = (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  const op = (opId) => { const o = q('SELECT * FROM ops WHERE id=?').get(opId); need(o, `operação desconhecida: ${opId}`); return o; };
  const move = (opId, to, from, set) => tx(() => {
    const o = op(opId);
    need(from.includes(o.status), `transição inválida: ${o.status} -> ${to}`);
    q('UPDATE ops SET status=?, result=?, error=?, retryable=?, evidence=?, updated=? WHERE id=?')
      .run(to, n(set.result ?? o.result), n(set.error ?? o.error), n(set.retryable ?? o.retryable), n(set.evidence ?? o.evidence), now(), opId);
  });
  const budgetRow = (unit) => {
    const r = q('SELECT launches, ms, turns, tokens, cost_usd, allow_launches, allow_ms FROM budget WHERE unit=?').get(unit);
    return { launches: r?.launches ?? 0, ms: r?.ms ?? 0, turns: r?.turns ?? 0, tokens: r?.tokens ?? null, costUsd: r?.cost_usd ?? null,
      allowance: { launches: r?.allow_launches ?? 0, ms: r?.allow_ms ?? 0 } };
  };
  const consumeIn = (unit, { launches = 0, ms = 0, turns = 0, tokens = null, costUsd = null } = {}) => {
    const b = budgetRow(unit);
    q('INSERT OR REPLACE INTO budget(unit, launches, ms, turns, tokens, cost_usd, allow_launches, allow_ms) VALUES(?,?,?,?,?,?,?,?)')
      .run(unit, b.launches + launches, b.ms + ms, b.turns + turns, tokens == null ? b.tokens : (b.tokens ?? 0) + tokens, // desconhecido permanece null
        costUsd == null ? b.costUsd : (b.costUsd ?? 0) + costUsd, b.allowance.launches, b.allowance.ms);
  };
  const holder = (unit) => {
    const r = q('SELECT unit, worktree, revision, execution, owner_pid, owner_started_at_ms FROM reservations WHERE unit=?').get(unit);
    return r ? { unit: r.unit, worktree: r.worktree, revision: r.revision, execution: r.execution, owner: owner(r.owner_pid, r.owner_started_at_ms) } : null;
  };
  const sameOwner = (a, b) => (a == null && b == null) || (a != null && b != null && a.pid === b.pid && a.startedAtMs === b.startedAtMs);
  const suspendIn = (unit, reason, { kind = 'manual', until = null } = {}) => {
    need(filled(unit) && filled(reason), 'suspend exige unit e reason');
    const cur = q('SELECT kind FROM suspensions WHERE unit=?').get(unit);
    if (cur && (SEVERITY[cur.kind] ?? 3) > (SEVERITY[kind] ?? 3)) return false; // mantém a mais grave
    q('INSERT OR REPLACE INTO suspensions(unit, reason, kind, at, until) VALUES(?,?,?,?,?)').run(unit, reason, kind, now(), n(until));
    return true;
  };
  const suspend = (unit, reason, o) => tx(() => suspendIn(unit, reason, o));
  const pendingOps = (unit) => q("SELECT * FROM ops WHERE unit=? AND status IN ('pending','uncertain') ORDER BY at, rowid").all(unit)
    .map((o) => ({ ...o, detail: unj(o.detail) }));
  const controlled = (unit) => {
    const r = q("SELECT id, kind, detail, revision FROM ops WHERE unit=? AND kind IN ('authorize-controlled','revoke-controlled') AND status='confirmed' ORDER BY rowid DESC LIMIT 1").get(unit);
    if (!r || r.kind !== 'authorize-controlled') return null;
    const d = unj(r.detail) ?? {};
    return { opId: r.id, by: d.by, reference: d.reference, checkpointRevision: r.revision };
  };

  return {
    // `owner` = identidade ({pid, startedAtMs}) do processo do coordenador que reservou.
    // Mesma execution: idempotente só com o MESMO owner; owner diferente (outro processo) é recusado.
    reserve({ unit, worktree, revision, execution, owner: o }) {
      need(filled(unit) && filled(execution), 'reserve exige unit e execution');
      return tx(() => {
        const h = holder(unit);
        if (h && (h.execution !== execution || !sameOwner(h.owner, o ?? null))) return { ok: false, reason: 'held', holder: h };
        q('INSERT OR REPLACE INTO reservations(unit, worktree, revision, execution, at, owner_pid, owner_started_at_ms) VALUES(?,?,?,?,?,?,?)')
          .run(unit, n(worktree), n(revision), execution, now(), n(o?.pid), n(o?.startedAtMs));
        return { ok: true };
      });
    },
    release: (unit, execution) => tx(() => q('DELETE FROM reservations WHERE unit=? AND execution=?').run(unit, execution).changes > 0),
    holder,

    // `consume` e `attempt` (opcionais) entram na MESMA transação: não há lançamento sem cobrança.
    begin({ execution, unit, revision, activity, kind, detail, consume, attempt }) {
      need(filled(execution) && filled(unit) && filled(revision), 'begin exige execution, unit e revision');
      return tx(() => {
        need(holder(unit)?.execution === execution, `unidade ${unit} não está reservada para a execução ${execution}`);
        need(!q("SELECT 1 FROM ops WHERE unit=? AND status='uncertain'").get(unit),
          `unidade ${unit} tem operação incerta: reconciliar (resolve) antes de novo efeito`);
        const opId = id();
        q("INSERT INTO ops(id, execution, unit, revision, activity, kind, detail, status, at, updated) VALUES(?,?,?,?,?,?,?, 'pending', ?, ?)")
          .run(opId, execution, unit, revision, n(activity), n(kind), j(detail), now(), now());
        if (consume) consumeIn(unit, consume);
        if (attempt) {
          q('INSERT INTO attempts(unit, activity, revision, count) VALUES(?,?,?,1) ON CONFLICT(unit, activity, revision) DO UPDATE SET count = count + 1')
            .run(unit, activity ?? '', revision);
        }
        return opId;
      });
    },
    confirm: (opId, result) => move(opId, 'confirmed', ['pending'], { result: j(result) }),
    fail: (opId, error, { retryable = false } = {}) =>
      move(opId, 'failed', ['pending'], { error: text(error), retryable: retryable ? 1 : 0 }),
    uncertain: (opId, note) => move(opId, 'uncertain', ['pending'], { error: text(note) }),
    resolve(opId, outcome, evidence) {
      need(outcome === 'confirmed' || outcome === 'failed', 'resolve: outcome deve ser confirmed ou failed');
      need(evidence != null && evidence !== '', 'resolve exige evidência da reconciliação');
      move(opId, outcome, ['uncertain'], { evidence: j(evidence) });
    },
    pendingOps,
    pendingReview(unit) {
      const rows = q("SELECT id, revision, activity, kind, status, detail, result FROM ops WHERE unit=? ORDER BY rowid DESC").all(unit);
      const consumed = new Set();
      for (const row of rows) {
        const detail = unj(row.detail) ?? {};
        if (row.kind === 'launch' && row.status === 'confirmed' && detail.resumedReview) consumed.add(detail.resumedReview);
        const result = unj(row.result) ?? {};
        if (row.kind === 'launch' && row.status === 'confirmed' && result.queuedReview)
          return consumed.has(row.id) ? null : { opId: row.id, revision: row.revision, ...result };
      }
      return null;
    },
    op: (opId) => ({ ...op(opId), detail: unj(op(opId).detail) }),

    // Upsert por (op, pid): campos ausentes preservam o valor anterior (identidade refinada, árvore observada depois).
    recordProcess(opId, { pid, startedAtMs, command, tree }) {
      op(opId);
      need(Number.isInteger(pid), 'recordProcess exige pid');
      q(`INSERT INTO processes(op_id, pid, started_at_ms, command, tree) VALUES(?,?,?,?,?)
         ON CONFLICT(op_id, pid) DO UPDATE SET started_at_ms = coalesce(excluded.started_at_ms, started_at_ms),
           command = coalesce(excluded.command, command), tree = coalesce(excluded.tree, tree)`)
        .run(opId, pid, n(startedAtMs), n(command), j(tree));
    },
    processes: (unit) => q('SELECT p.op_id AS opId, p.pid, p.started_at_ms AS startedAtMs, p.command, p.tree FROM processes p JOIN ops o ON o.id=p.op_id WHERE o.unit=? ORDER BY p.rowid')
      .all(unit).map((p) => ({ ...p, tree: unj(p.tree) })),

    attempt: (unit, activity, revision) => tx(() => {
      q('INSERT INTO attempts(unit, activity, revision, count) VALUES(?,?,?,1) ON CONFLICT(unit, activity, revision) DO UPDATE SET count = count + 1')
        .run(unit, activity ?? '', revision);
      return q('SELECT count FROM attempts WHERE unit=? AND activity=? AND revision=?').get(unit, activity ?? '', revision).count;
    }),
    attempts: (unit, activity, revision) => q('SELECT count FROM attempts WHERE unit=? AND activity=? AND revision=?').get(unit, activity ?? '', revision)?.count ?? 0,
    recordProgress: (unit, activity, revision, evidenceHash) => tx(() => {
      const r = q('SELECT evidence FROM attempts WHERE unit=? AND activity=? AND revision=?').get(unit, activity ?? '', revision);
      if (r && r.evidence === evidenceHash) return false;
      q('INSERT INTO attempts(unit, activity, revision, count, evidence) VALUES(?,?,?,0,?) ON CONFLICT(unit, activity, revision) DO UPDATE SET count = 0, evidence = excluded.evidence')
        .run(unit, activity ?? '', revision, evidenceHash);
      return true;
    }),

    budget: budgetRow,
    consume: (unit, c) => tx(() => { consumeIn(unit, c); return budgetRow(unit); }),

    suspend,
    suspension: (unit) => { const s = q('SELECT unit, reason, kind, at, until FROM suspensions WHERE unit=?').get(unit); return s ? { ...s } : null; },
    // Só levanta suspensão por quota com `until` vencido; registra a operação para auditoria. Nunca levanta outra.
    expireSuspension: (unit, atMs) => tx(() => {
      const s = q('SELECT kind, until FROM suspensions WHERE unit=?').get(unit);
      if (!s || s.kind !== 'quota' || s.until == null || s.until > atMs) return false;
      q('DELETE FROM suspensions WHERE unit=?').run(unit);
      q("INSERT INTO ops(id, execution, unit, kind, detail, status, at, updated) VALUES(?,?,?,?,?, 'confirmed', ?, ?)")
        .run(id(), 'sistema', unit, 'quota-expired', j({ until: s.until }), now(), now());
      return true;
    }),
    // Devolve a cobrança de um lançamento que NÃO chegou a existir (falha de ambiente: ferramenta ausente/shim). Decrementa 1
    // lançamento e 1 tentativa (unidade, atividade, revisão da operação), nunca abaixo de zero, e marca a operação para não
    // devolver duas vezes. Só vale para operação de lançamento já encerrada (failed) ou ainda pendente; nunca incerta/confirmada.
    refund(opId) {
      return tx(() => {
        const o = op(opId);
        need(['pending', 'failed'].includes(o.status), `refund: operação ${o.status} não pode ser devolvida`);
        if (unj(o.evidence)?.refunded) return false;
        q('UPDATE budget SET launches = max(0, launches - 1) WHERE unit=?').run(o.unit);
        q('UPDATE attempts SET count = max(0, count - 1) WHERE unit=? AND activity=? AND revision=?').run(o.unit, o.activity ?? '', o.revision);
        q('UPDATE ops SET evidence=?, updated=? WHERE id=?').run(j({ ...(unj(o.evidence) ?? {}), refunded: true }), now(), opId);
        return true;
      });
    },
    // Só com referência humana. `extend` AUMENTA o teto efetivo da unidade (persistido; ver budget().allowance).
    // A retomada HUMANA autorizada zera as TENTATIVAS "sem progresso" da unidade (senão re-suspende na hora, pois attempts da
    // (unidade, atividade, revisão) persistem). NUNCA zera orçamento (launches/ms/turnos/tokens/custo) nem o allowance, que só
    // cresce por `extend`: o humano reabre a repetição, não o gasto.
    resume(unit, authorizationRef, { extend } = {}) {
      need(filled(authorizationRef), 'resume exige referência de autorização humana');
      const add = { launches: extend?.launches ?? 0, ms: extend?.ms ?? 0 };
      need(Number.isInteger(add.launches) && add.launches >= 0 && Number.isFinite(add.ms) && add.ms >= 0, 'extend exige valores não negativos');
      tx(() => {
        q('INSERT INTO ops(id, execution, unit, revision, kind, detail, status, at, updated) VALUES(?, ?, ?, NULL, ?, ?, ?, ?, ?)')
          .run(id(), 'humano', unit, 'resume', j({ authorizationRef, extend: extend ?? null }), 'confirmed', now(), now());
        q('DELETE FROM suspensions WHERE unit=?').run(unit);
        q('UPDATE attempts SET count = 0 WHERE unit=?').run(unit);
        if (add.launches || add.ms) {
          q('INSERT OR IGNORE INTO budget(unit) VALUES(?)').run(unit);
          q('UPDATE budget SET allow_launches = allow_launches + ?, allow_ms = allow_ms + ? WHERE unit=?').run(add.launches, add.ms, unit);
        }
      });
    },

    authorizeControlled(unit, { by, reference, checkpointRevision }) {
      need(filled(by) && filled(reference) && filled(checkpointRevision), 'authorizeControlled exige by, reference e checkpointRevision');
      const opId = id();
      q("INSERT INTO ops(id, execution, unit, revision, kind, detail, status, at, updated) VALUES(?,?,?,?, 'authorize-controlled', ?, 'confirmed', ?, ?)")
        .run(opId, by, unit, checkpointRevision, j({ by, reference }), now(), now());
      return opId;
    },
    // Sem expiração automática: vale até `revoke`. Devolve a autorização registrada (by, reference, revisão do checkpoint).
    revokeControlled(unit, { by, reference }) {
      need(filled(by) && filled(reference), 'revokeControlled exige by e reference');
      const opId = id();
      q("INSERT INTO ops(id, execution, unit, kind, detail, status, at, updated) VALUES(?,?,?, 'revoke-controlled', ?, 'confirmed', ?, ?)")
        .run(opId, by, unit, j({ by, reference }), now(), now());
      return opId;
    },
    revoke(unit, ref, { by = 'humano' } = {}) { return this.revokeControlled(unit, { by, reference: ref }); },
    controlledAuthorization: controlled,
    isControlledAuthorized: (unit) => controlled(unit) !== null,

    exportTransfer(unit) {
      const body = { schema: 1, unit, exportedAt: now(), budget: budgetRow(unit),
        opIds: q('SELECT id FROM ops WHERE unit=? ORDER BY at, rowid').all(unit).map((o) => o.id) };
      const hash = createHash('sha256').update(JSON.stringify(body)).digest('hex');
      return Object.freeze({ ...body, budget: Object.freeze(body.budget), opIds: Object.freeze(body.opIds), hash });
    },
    // Só evidência: não altera orçamento nem reservas. Unidade sem registro local fica suspensa até resume.
    importTransfer(receipt) {
      need(receipt && filled(receipt.unit), 'recibo inválido');
      return tx(() => {
        q('INSERT INTO transfers(id, unit, receipt, at) VALUES(?,?,?,?)').run(id(), receipt.unit, j(receipt), now());
        const known = !!q('SELECT 1 FROM ops WHERE unit=? LIMIT 1').get(receipt.unit);
        if (!known) suspendIn(receipt.unit, 'importação de recibo de transferência desconhecida', { kind: 'transfer' });
        return { known, suspended: !known };
      });
    },
    transfers: (unit) => q('SELECT receipt FROM transfers WHERE unit=? ORDER BY at, rowid').all(unit).map((r) => unj(r.receipt)),

    close: () => db.close(),
  };
}
