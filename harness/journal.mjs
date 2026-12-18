// Local SQLite journal for the coordinator. Stores ONLY operations, attempts, processes,
// reservations, operational budget, suspensions and receipts, tied to the unit identity
// (`provider:repository:itemId[:unit]`) and the expected checkpoint revision. Never stores
// phase/stage or decides the next activity: the published checkpoint is the only authority.
// Requires Node >= 22.13 (built-in `node:sqlite`; 22.5-22.12 needed --experimental-sqlite); no npm dependencies.
// File location: decided by the caller. Suggestion (not implemented here):
// `<home>/.agents/harness/journal.sqlite`, one per user/installation.
// Absence of a journal or of a record NEVER authorizes anything; the caller suspends the unit.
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

// Suspension severity: a later suspension never downgrades a more severe earlier one.
const SEVERITY = { quota: 1, 'no-progress': 2, budget: 3, manual: 3, transfer: 4, permission: 5 };

const n = (v) => (v === undefined ? null : v);
const j = (v) => (v === undefined ? null : JSON.stringify(v));
const unj = (s) => (s == null ? null : JSON.parse(s));
const filled = (s) => typeof s === 'string' && s.trim() !== '';
const need = (cond, msg) => { if (!cond) throw new Error(msg); };
// Error/note text: a string passes through; Error uses the message; an object becomes JSON (never "[object Object]").
const text = (v) => (v == null ? null : typeof v === 'string' ? v : v instanceof Error ? v.message : JSON.stringify(v));
const owner = (p, s) => (p == null ? null : { pid: p, startedAtMs: s });

export const MIN_NODE = [22, 13];
export function assertNodeVersion(version = process.versions.node) {
  const [maj, min] = String(version).split('.').map(Number);
  need(maj > MIN_NODE[0] || (maj === MIN_NODE[0] && min >= MIN_NODE[1]), `journal: requires Node >= ${MIN_NODE.join('.')} (found ${version}); without it the node:sqlite module is unavailable`);
}

export function openJournal(path, { now = Date.now, id = randomUUID, nodeVersion } = {}) {
  assertNodeVersion(nodeVersion);
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout = 5000');
  try {
    db.exec('PRAGMA journal_mode = WAL');
    // Create and verify in the same transaction: concurrent opens neither corrupt nor duplicate the schema.
    db.exec('BEGIN IMMEDIATE');
    try {
      const v = db.prepare('PRAGMA user_version').get().user_version;
      const tables = db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table'").get().n;
      need(v <= SCHEMA_VERSION, `journal: schema v${v} is newer than supported (v${SCHEMA_VERSION})`);
      need(v === 0 ? tables === 0 : v === SCHEMA_VERSION, `journal: unknown schema (v${v})`);
      if (v === 0) { db.exec(SCHEMA); db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`); }
      db.exec('COMMIT');
    } catch (e) { try { db.exec('ROLLBACK'); } catch { /* no transaction */ } throw e; }
  } catch (e) { db.close(); throw e; }

  const q = (sql) => db.prepare(sql);
  const tx = (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  const op = (opId) => { const o = q('SELECT * FROM ops WHERE id=?').get(opId); need(o, `unknown operation: ${opId}`); return o; };
  const move = (opId, to, from, set) => tx(() => {
    const o = op(opId);
    need(from.includes(o.status), `invalid transition: ${o.status} -> ${to}`);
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
      .run(unit, b.launches + launches, b.ms + ms, b.turns + turns, tokens == null ? b.tokens : (b.tokens ?? 0) + tokens, // unknown stays null
        costUsd == null ? b.costUsd : (b.costUsd ?? 0) + costUsd, b.allowance.launches, b.allowance.ms);
  };
  const holder = (unit) => {
    const r = q('SELECT unit, worktree, revision, execution, owner_pid, owner_started_at_ms FROM reservations WHERE unit=?').get(unit);
    return r ? { unit: r.unit, worktree: r.worktree, revision: r.revision, execution: r.execution, owner: owner(r.owner_pid, r.owner_started_at_ms) } : null;
  };
  const sameOwner = (a, b) => (a == null && b == null) || (a != null && b != null && a.pid === b.pid && a.startedAtMs === b.startedAtMs);
  const suspendIn = (unit, reason, { kind = 'manual', until = null } = {}) => {
    need(filled(unit) && filled(reason), 'suspend requires unit and reason');
    const cur = q('SELECT kind FROM suspensions WHERE unit=?').get(unit);
    if (cur && (SEVERITY[cur.kind] ?? 3) > (SEVERITY[kind] ?? 3)) return false; // keep the more severe one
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
    // `owner` = identity ({pid, startedAtMs}) of the coordinator process that reserved.
    // Same execution: idempotent only with the SAME owner; a different owner (another process) is refused.
    reserve({ unit, worktree, revision, execution, owner: o }) {
      need(filled(unit) && filled(execution), 'reserve requires unit and execution');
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

    // Optional `consume` and `attempt` enter the SAME transaction: there is no launch without a charge.
    begin({ execution, unit, revision, activity, kind, detail, consume, attempt }) {
      need(filled(execution) && filled(unit) && filled(revision), 'begin requires execution, unit and revision');
      return tx(() => {
        need(holder(unit)?.execution === execution, `unit ${unit} is not reserved for execution ${execution}`);
        need(!q("SELECT 1 FROM ops WHERE unit=? AND status='uncertain'").get(unit),
          `unit ${unit} has an uncertain operation: reconcile (resolve) before a new effect`);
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
      need(outcome === 'confirmed' || outcome === 'failed', 'resolve: outcome must be confirmed or failed');
      need(evidence != null && evidence !== '', 'resolve requires reconciliation evidence');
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

    // Upsert by (op, pid): missing fields keep the previous value (refined identity, tree observed later).
    recordProcess(opId, { pid, startedAtMs, command, tree }) {
      op(opId);
      need(Number.isInteger(pid), 'recordProcess requires pid');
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
    // Lifts only a quota suspension whose `until` has elapsed; records the operation for audit. Never lifts another.
    expireSuspension: (unit, atMs) => tx(() => {
      const s = q('SELECT kind, until FROM suspensions WHERE unit=?').get(unit);
      if (!s || s.kind !== 'quota' || s.until == null || s.until > atMs) return false;
      q('DELETE FROM suspensions WHERE unit=?').run(unit);
      q("INSERT INTO ops(id, execution, unit, kind, detail, status, at, updated) VALUES(?,?,?,?,?, 'confirmed', ?, ?)")
        .run(id(), 'sistema', unit, 'quota-expired', j({ until: s.until }), now(), now());
      return true;
    }),
    // Refunds the charge of a launch that NEVER came to exist (environment failure: missing tool/shim). Decrements 1
    // launch and 1 attempt (unit, activity, operation revision), never below zero, and marks the operation so it is not
    // refunded twice. Only for a launch already closed (failed) or still pending; never uncertain/confirmed.
    refund(opId) {
      return tx(() => {
        const o = op(opId);
        need(['pending', 'failed'].includes(o.status), `refund: operation ${o.status} cannot be refunded`);
        if (unj(o.evidence)?.refunded) return false;
        q('UPDATE budget SET launches = max(0, launches - 1) WHERE unit=?').run(o.unit);
        q('UPDATE attempts SET count = max(0, count - 1) WHERE unit=? AND activity=? AND revision=?').run(o.unit, o.activity ?? '', o.revision);
        q('UPDATE ops SET evidence=?, updated=? WHERE id=?').run(j({ ...(unj(o.evidence) ?? {}), refunded: true }), now(), opId);
        return true;
      });
    },
    // Only with a human reference. `extend` INCREASES the unit's effective cap (persisted; see budget().allowance).
    // Authorized HUMAN resume zeros the unit's "no-progress" ATTEMPTS (otherwise it re-suspends immediately, because attempts of
    // (unit, activity, revision) persist). NEVER zeros budget (launches/ms/turns/tokens/cost) nor the allowance, which only
    // grows via `extend`: the human reopens repetition, not spend.
    resume(unit, authorizationRef, { extend } = {}) {
      need(filled(authorizationRef), 'resume requires a human authorization reference');
      const add = { launches: extend?.launches ?? 0, ms: extend?.ms ?? 0 };
      need(Number.isInteger(add.launches) && add.launches >= 0 && Number.isFinite(add.ms) && add.ms >= 0, 'extend requires non-negative values');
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
      need(filled(by) && filled(reference) && filled(checkpointRevision), 'authorizeControlled requires by, reference and checkpointRevision');
      const opId = id();
      q("INSERT INTO ops(id, execution, unit, revision, kind, detail, status, at, updated) VALUES(?,?,?,?, 'authorize-controlled', ?, 'confirmed', ?, ?)")
        .run(opId, by, unit, checkpointRevision, j({ by, reference }), now(), now());
      return opId;
    },
    // No automatic expiry: valid until `revoke`. Returns the recorded authorization (by, reference, checkpoint revision).
    revokeControlled(unit, { by, reference }) {
      need(filled(by) && filled(reference), 'revokeControlled requires by and reference');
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
    // Evidence only: does not change budget or reservations. A unit with no local record stays suspended until resume.
    importTransfer(receipt) {
      need(receipt && filled(receipt.unit), 'invalid receipt');
      return tx(() => {
        q('INSERT INTO transfers(id, unit, receipt, at) VALUES(?,?,?,?)').run(id(), receipt.unit, j(receipt), now());
        const known = !!q('SELECT 1 FROM ops WHERE unit=? LIMIT 1').get(receipt.unit);
        if (!known) suspendIn(receipt.unit, 'unknown transfer-receipt import', { kind: 'transfer' });
        return { known, suspended: !known };
      });
    },
    transfers: (unit) => q('SELECT receipt FROM transfers WHERE unit=? ORDER BY at, rowid').all(unit).map((r) => unj(r.receipt)),

    close: () => db.close(),
  };
}
