// Issue register command (`/issues`). Lists the active issue register and plans which selected issues may run, in which order.
// It decides eligibility mechanically; the AI host executes the planned issues through the existing workflow and norms.
// It never runs an issue, calls an AI, merges, installs or publishes. The only writes are the explicit `--set` and `--remove`
// operations on the register itself: the register is the progress record, so there is no second state store.
//
// Usage (from the project root):
//   node <installation>/issues.mjs [--json] [--root <dir>] [--register <path>]              list every active issue (read-only)
//   node <installation>/issues.mjs <ID> [<ID> ...] | All [--json] ...                        validate the selection and plan it (read-only)
//   node <installation>/issues.mjs --set <ID> <status> ...                                   record a status change of one issue
//   node <installation>/issues.mjs --remove <ID> --accepted ...                              remove an accepted issue from the register
// Register path: --register, else `.agents/project.json` > `issues.register`, else `docs/ISSUES.md`.
// Exit codes: 0 = success; 1 = usage error, invalid register, invalid selection or refused write.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const STATUSES = ['open', 'in progress', 'blocked', 'ready for validation'];
export const DEFAULT_REGISTER = 'docs/ISSUES.md';
export const ALL = 'all';

// Allowed status transitions. Removal (acceptance) is a separate operation, only from `ready for validation`.
const TRANSITIONS = {
  open: ['in progress', 'blocked'],
  'in progress': ['ready for validation', 'blocked', 'open'],
  blocked: ['open'],
  'ready for validation': ['in progress'],
};

const HEADING = /^##\s+([A-Za-z][A-Za-z0-9]*-\d+)\s+[—–-]\s+(.+?)\s*$/;
const ID = /^[A-Za-z][A-Za-z0-9]*-\d+$/;
const FIELD = /\*\*([A-Za-z][A-Za-z ]*?):\*\*\s*([^*]*)/g;
const NEXT_ID = /^Next ID:\s*([A-Za-z][A-Za-z0-9]*-\d+)\b/m;

const normalizeId = value => String(value).trim().toUpperCase();
const idNumber = id => Number(id.split('-').pop());
const idPrefix = id => id.slice(0, id.lastIndexOf('-'));
const cleanValue = value => value.trim().replace(/\.$/, '').trim();

// Summary for listing: first paragraph after the field line, at most two sentences and ~240 characters.
function summarize(paragraph) {
  const text = paragraph.replace(/\s+/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  let summary = '';
  for (const sentence of sentences.slice(0, 2)) {
    const next = `${summary}${summary ? ' ' : ''}${sentence.trim()}`;
    if (summary && next.length > 240) break;
    summary = next;
  }
  return summary.length > 240 ? `${summary.slice(0, 237).trimEnd()}...` : summary;
}

export function parseRegister(text) {
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  const issues = [];
  const errors = [];
  const nextMatch = NEXT_ID.exec(lines.join('\n'));
  const nextId = nextMatch ? normalizeId(nextMatch[1]) : null;
  if (!nextId) errors.push('The register has no "Next ID:" line.');
  let current = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const heading = HEADING.exec(line);
    if (heading) {
      current = { id: normalizeId(heading[1]), title: heading[2], line: index, statusLine: null, paragraphs: [] };
      issues.push(current);
      continue;
    }
    if (/^#{1,2}\s/.test(line)) { current = null; continue; }
    if (!current) continue;
    if (current.statusLine === null && /^\*\*Status:\*\*/.test(line.trim())) { current.statusLine = index; continue; }
    if (current.statusLine !== null && line.trim() && !/^\*\*[A-Za-z ]+:\*\*/.test(line.trim())) {
      const last = current.paragraphs.at(-1);
      if (last && lines[index - 1].trim()) current.paragraphs[current.paragraphs.length - 1] = `${last} ${line.trim()}`;
      else current.paragraphs.push(line.trim());
    }
  }
  const seen = new Set();
  for (const issue of issues) {
    if (seen.has(issue.id)) errors.push(`Duplicated issue ID in the register: ${issue.id}.`);
    seen.add(issue.id);
    const fields = {};
    if (issue.statusLine === null) errors.push(`${issue.id}: missing "**Status:**" line.`);
    else for (const match of lines[issue.statusLine].matchAll(FIELD)) fields[match[1].trim().toLowerCase()] = cleanValue(match[2]);
    issue.status = fields.status?.toLowerCase() ?? null;
    if (issue.statusLine !== null && !STATUSES.includes(issue.status)) errors.push(`${issue.id}: invalid status "${fields.status ?? ''}" (expected: ${STATUSES.join(', ')}).`);
    const depends = fields['depends on'] ?? '';
    issue.dependsOn = /^(none|)$/i.test(depends) ? [] : depends.split(/\s*,\s*/).map(normalizeId);
    for (const dep of issue.dependsOn) {
      if (!ID.test(dep)) errors.push(`${issue.id}: invalid dependency "${dep}".`);
      else if (dep === issue.id) errors.push(`${issue.id}: an issue cannot depend on itself.`);
      else if (nextId && idPrefix(dep) !== idPrefix(nextId)) {
        errors.push(`${issue.id}: dependency ${dep} is not an ID of this register (expected prefix ${idPrefix(nextId)}).`);
      } else if (nextId && (idNumber(dep) < 1 || idNumber(dep) >= idNumber(nextId))) {
        errors.push(`${issue.id}: dependency ${dep} was never assigned (next ID is ${nextId}).`);
      }
    }
    const authorization = (fields.authorization ?? 'granted').toLowerCase();
    if (!['granted', 'deferred'].includes(authorization)) errors.push(`${issue.id}: invalid authorization "${fields.authorization}" (expected: granted, deferred).`);
    issue.authorization = authorization;
    issue.summary = summarize(issue.paragraphs[0] ?? '');
    delete issue.paragraphs;
  }
  // Dependency cycles among active issues can never be satisfied.
  const byId = new Map(issues.map(issue => [issue.id, issue]));
  const state = new Map();
  const visit = (id, path) => {
    if (state.get(id) === 'done') return;
    if (state.get(id) === 'visiting') { errors.push(`Dependency cycle: ${[...path, id].join(' -> ')}.`); return; }
    state.set(id, 'visiting');
    for (const dep of byId.get(id)?.dependsOn ?? []) if (byId.has(dep)) visit(dep, [...path, id]);
    state.set(id, 'done');
  };
  for (const issue of issues) visit(issue.id, []);
  return { nextId, issues, errors };
}

// `/issues` arguments: none = list; `All` = every active issue; otherwise explicit IDs. Nothing is executed when this fails.
export function parseSelection(args, register) {
  const errors = [];
  if (args.length === 0) return { mode: 'list', ids: [], errors };
  const lowered = args.map(arg => String(arg).trim().toLowerCase());
  if (lowered.includes(ALL)) {
    if (args.length > 1) errors.push('"All" cannot be combined with other arguments.');
    return { mode: 'all', ids: register.issues.map(issue => issue.id), errors };
  }
  const ids = args.map(normalizeId);
  const known = new Set(register.issues.map(issue => issue.id));
  const counted = new Set();
  for (const [index, id] of ids.entries()) {
    if (!ID.test(id)) errors.push(`Invalid issue ID: "${args[index]}".`);
    else if (counted.has(id)) errors.push(`Duplicated issue ID in the selection: ${id}.`);
    else if (!known.has(id)) errors.push(`Unknown issue ID: ${id} (not in the active register).`);
    counted.add(id);
  }
  return { mode: 'ids', ids: [...new Set(ids)], errors };
}

// Plan the selection. Register order is priority order; a dependency always runs before its dependents.
// A dependency is satisfied when it is an assigned ID of this register that is no longer present (accepted and removed),
// or when it is part of the same selection and is itself runnable or awaiting validation (it then runs first).
// parseRegister must already have rejected foreign, never-assigned and malformed IDs; absence alone is not satisfaction.
// Anything else holds the dependent. Unselected issues are never added.
export function planIssues(register, selection) {
  if (register.errors.length) throw new Error(`Invalid register: ${register.errors.join(' ')}`);
  const byId = new Map(register.issues.map(issue => [issue.id, issue]));
  const selected = new Set(selection.ids);
  const verdict = new Map();
  const decide = id => {
    if (verdict.has(id)) return verdict.get(id);
    const issue = byId.get(id);
    let result;
    if (issue.status === 'blocked') result = { kind: 'skipped', reason: 'blocked', detail: 'The issue is blocked; record the resolution (status open) before running it.' };
    else if (issue.authorization === 'deferred') result = { kind: 'skipped', reason: 'deferred', detail: 'The issue is explicitly deferred and not authorized for execution.' };
    else {
      const holds = [];
      for (const dep of issue.dependsOn) {
        if (!byId.has(dep)) continue;
        if (!selected.has(dep)) { holds.push(`${dep} is still active and not selected`); continue; }
        const depVerdict = decide(dep);
        if (depVerdict.kind === 'skipped') holds.push(`${dep} cannot run (${depVerdict.reason})`);
      }
      if (holds.length) result = { kind: 'skipped', reason: 'dependency', detail: `Waiting for dependencies: ${holds.join('; ')}.` };
      else if (issue.status === 'ready for validation') result = { kind: 'awaiting' };
      else result = { kind: 'run', action: issue.status === 'in progress' ? 'resume' : 'start' };
    }
    verdict.set(id, result);
    return result;
  };
  const ordered = [];
  const placed = new Set();
  const place = id => {
    if (placed.has(id)) return;
    placed.add(id);
    for (const dep of byId.get(id).dependsOn) if (selected.has(dep)) place(dep);
    ordered.push(id);
  };
  for (const issue of register.issues) if (selected.has(issue.id)) place(issue.id);
  const run = [];
  const awaiting = [];
  const skipped = [];
  for (const id of ordered) {
    const { title } = byId.get(id);
    const result = decide(id);
    if (result.kind === 'run') run.push({ id, title, action: result.action, dependsOn: byId.get(id).dependsOn.filter(dep => selected.has(dep)) });
    else if (result.kind === 'awaiting') awaiting.push({ id, title });
    else skipped.push({ id, title, reason: result.reason, detail: result.detail });
  }
  return { mode: selection.mode, selection: selection.ids, run, awaiting, skipped };
}

// Replace only the status value of one entry, preserving every other byte of the register.
export function setStatus(text, id, status) {
  const register = parseRegister(text);
  if (register.errors.length) throw new Error(`Invalid register: ${register.errors.join(' ')}`);
  const target = normalizeId(id);
  const wanted = String(status).trim().toLowerCase().replace(/-/g, ' ');
  if (!STATUSES.includes(wanted)) throw new Error(`Invalid status "${status}" (expected: ${STATUSES.join(', ')}).`);
  const issue = register.issues.find(item => item.id === target);
  if (!issue) throw new Error(`Unknown issue ID: ${target}.`);
  if (issue.status === wanted) return String(text);
  if (!TRANSITIONS[issue.status].includes(wanted)) throw new Error(`${target}: transition "${issue.status}" -> "${wanted}" is not allowed.`);
  if (wanted === 'in progress') {
    if (issue.authorization === 'deferred') throw new Error(`${target} is explicitly deferred and not authorized for execution.`);
    const active = new Map(register.issues.map(item => [item.id, item]));
    const pending = issue.dependsOn.filter(dep => active.has(dep) && active.get(dep).status !== 'ready for validation');
    if (pending.length) throw new Error(`${target} depends on unfinished issues: ${pending.join(', ')}.`);
  }
  const eol = String(text).includes('\r\n') ? '\r\n' : '\n';
  const lines = String(text).split(/\r?\n/);
  lines[issue.statusLine] = lines[issue.statusLine].replace(/(\*\*Status:\*\*\s*)[^*]*?(\.?\s*(?=\*\*|$))/, `$1${wanted}$2`);
  return lines.join(eol);
}

// Remove an entry only after validation and the user's acceptance. Its dependencies must already be accepted (removed).
export function removeIssue(text, id, { accepted = false } = {}) {
  const register = parseRegister(text);
  if (register.errors.length) throw new Error(`Invalid register: ${register.errors.join(' ')}`);
  const target = normalizeId(id);
  const index = register.issues.findIndex(item => item.id === target);
  if (index < 0) throw new Error(`Unknown issue ID: ${target}.`);
  const issue = register.issues[index];
  if (!accepted) throw new Error(`${target}: removal requires the user's explicit acceptance (--accepted).`);
  if (issue.status !== 'ready for validation') throw new Error(`${target}: only an issue ready for validation can be removed (current status: ${issue.status}).`);
  const active = new Set(register.issues.map(item => item.id));
  const pending = issue.dependsOn.filter(dep => active.has(dep));
  if (pending.length) throw new Error(`${target}: accept its dependencies first: ${pending.join(', ')}.`);
  const eol = String(text).includes('\r\n') ? '\r\n' : '\n';
  const lines = String(text).split(/\r?\n/);
  const nextHeading = lines.findIndex((line, at) => at > issue.line && /^#{1,2}\s/.test(line));
  const end = nextHeading < 0 ? lines.length : nextHeading;
  lines.splice(issue.line, end - issue.line);
  while (lines.length > 1 && lines.at(-1) === '' && lines.at(-2) === '') lines.pop();
  return lines.join(eol);
}

export function formatList(register, registerPath) {
  const lines = [`Active issues — ${registerPath} (${register.issues.length})`, ''];
  if (!register.issues.length) lines.push('The register is empty.');
  for (const issue of register.issues) {
    const notes = [issue.status];
    if (issue.dependsOn.length) notes.push(`depends on ${issue.dependsOn.join(', ')}`);
    if (issue.authorization === 'deferred') notes.push('deferred');
    lines.push(`${issue.id}  ${issue.title}  [${notes.join('; ')}]`);
    if (issue.summary) lines.push(`        ${issue.summary}`);
  }
  return lines.join('\n');
}

export function formatPlan(plan) {
  const lines = [`Issue plan — ${plan.mode === 'all' ? 'All' : plan.selection.join(' ')}`, ''];
  lines.push(plan.run.length ? 'Run in this order, one at a time:' : 'Nothing to run.');
  plan.run.forEach((item, index) => lines.push(`  ${index + 1}. ${item.id} ${item.title} (${item.action})${item.dependsOn.length ? ` after ${item.dependsOn.join(', ')}` : ''}`));
  if (plan.awaiting.length) lines.push('', 'Awaiting validation (not executed again):', ...plan.awaiting.map(item => `  ${item.id} ${item.title}`));
  if (plan.skipped.length) lines.push('', 'Not executed:', ...plan.skipped.map(item => `  ${item.id} ${item.title} — ${item.reason}: ${item.detail}`));
  return lines.join('\n');
}

export function parseArgs(argv) {
  const options = { json: false, root: null, register: null, set: null, remove: null, accepted: false, selection: [] };
  const value = (index, flag) => {
    if (index + 1 >= argv.length || argv[index + 1].startsWith('--')) throw new Error(`${flag} requires a value.`);
    return argv[index + 1];
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') options.json = true;
    else if (arg === '--accepted') options.accepted = true;
    else if (arg === '--root') options.root = value(index++, arg);
    else if (arg === '--register') options.register = value(index++, arg);
    else if (arg === '--remove') options.remove = value(index++, arg);
    else if (arg === '--set') { options.set = { id: value(index, arg), status: value(index + 1, arg) }; index += 2; }
    else if (arg.startsWith('--')) throw new Error(`Unknown option: ${arg}.`);
    else options.selection.push(arg);
  }
  if ((options.set || options.remove) && options.selection.length) throw new Error('--set and --remove cannot be combined with a selection.');
  if (options.set && options.remove) throw new Error('Use either --set or --remove.');
  if (options.accepted && !options.remove) throw new Error('--accepted only applies to --remove.');
  return options;
}

export function resolveRegister(root, explicit) {
  if (explicit) return resolve(root, explicit);
  const projectFile = join(root, '.agents/project.json');
  if (existsSync(projectFile)) {
    const configured = JSON.parse(readFileSync(projectFile, 'utf8'))?.issues?.register;
    if (typeof configured === 'string' && configured.trim()) return resolve(root, configured);
  }
  return resolve(root, DEFAULT_REGISTER);
}

function writeAtomically(path, content) {
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, content);
  renameSync(temporary, path);
}

export function main(argv, { root: defaultRoot = process.cwd(), out = console.log, err = console.error } = {}) {
  let options;
  const fail = (message, errors = [message]) => { if (argv.includes('--json')) out(JSON.stringify({ error: message, errors }, null, 2)); else err(message); return 1; };
  try { options = parseArgs(argv); } catch (error) { return fail(`${error.message} Usage: issues [<ID> ... | All] [--json] [--root <dir>] [--register <path>] | --set <ID> <status> | --remove <ID> --accepted`); }
  const root = resolve(options.root ?? defaultRoot);
  let path;
  try { path = resolveRegister(root, options.register); } catch (error) { return fail(`Cannot read .agents/project.json: ${error.message}`); }
  if (!existsSync(path)) return fail(`Issue register not found: ${path}`);
  const text = readFileSync(path, 'utf8');
  const shown = relative(root, path) || path;
  try {
    if (options.set || options.remove) {
      const updated = options.set ? setStatus(text, options.set.id, options.set.status) : removeIssue(text, options.remove, { accepted: options.accepted });
      if (updated !== text) writeAtomically(path, updated);
      const result = options.set ? { updated: normalizeId(options.set.id), status: options.set.status.replace(/-/g, ' ').toLowerCase() } : { removed: normalizeId(options.remove) };
      out(options.json ? JSON.stringify(result, null, 2) : options.set ? `${result.updated}: ${result.status}` : `${result.removed} removed from ${shown}`);
      return 0;
    }
  } catch (error) { return fail(error.message); }
  const register = parseRegister(text);
  if (register.errors.length) return fail(`Invalid issue register ${shown}:\n- ${register.errors.join('\n- ')}`, register.errors);
  const selection = parseSelection(options.selection, register);
  if (selection.errors.length) return fail(`Invalid selection; nothing was executed:\n- ${selection.errors.join('\n- ')}`, selection.errors);
  if (selection.mode === 'list') {
    const listed = register.issues.map(({ id, title, status, dependsOn, authorization, summary }) => ({ id, title, status, dependsOn, authorization, summary }));
    out(options.json ? JSON.stringify({ register: shown, nextId: register.nextId, issues: listed }, null, 2) : formatList(register, shown));
    return 0;
  }
  const plan = planIssues(register, selection);
  out(options.json ? JSON.stringify({ register: shown, ...plan }, null, 2) : formatPlan(plan));
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
