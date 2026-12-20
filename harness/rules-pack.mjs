#!/usr/bin/env node
// Project rule packs (H-005).
//
// Quality rules belong to each project, not to a stack: two projects on the same stack may have
// different rules. A project declares its pack in `.agents/project.json` > `develop.rules`, the path
// of a JSON manifest relative to the project root:
//
//   { "name": "motionhub",
//     "extends": [{ "path": "vendor/company-pack/pack.json", "sha256": "<packDigest of that pack>" }],
//     "rules": [{ "id": "MH-BE-001", "file": "docs/standards/backend/cqrs.md",
//                 "stages": ["backend"], "globs": ["src/**/*.cs"], "overrides": "CO-BE-004" }] }
//
// Composition is deterministic, so the agent never receives two rules that contradict each other by ID:
// - Harness norms are not part of any pack and cannot be overridden (an override naming a Harness rule
//   ID, such as EX-…, ACC-… or VIS-…, is refused).
// - An inherited pack (`extends`) must match the SHA-256 pinned for it (`packDigest`: its manifest and
//   every file it lists). The project's own rules come after inherited ones; a rule replaces an
//   inherited rule only by naming its ID in `overrides`.
// - The same ID in two packs without an override, or twice in one pack, is a conflict and refuses the
//   load, and so is an inherited ID overridden by two rules (in one pack or across packs). Conflicts in meaning between rules with different IDs are not detectable here.
// Checkable rules belong to gates (`develop.gates`), not to the pack.
//
// Usage:
//   node rules-pack.mjs check [--root <project>]
//   node rules-pack.mjs load <stage> [--paths <file,file>] [--root <project>] [--json]
// `load` prints the winning rules for the stage (rules with `globs` only when a touched path matches;
// without `--paths`, every rule of the stage).
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const STAGES = ['refinement', 'project', 'frontend', 'decomposition', 'ready', 'spec', 'backend', 'e2e', 'final_checkpoints', 'manual', 'publish'];
const HARNESS_ID = /^(?:EX|ACC|VIS)-\d{3}$/;
const RULE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MAX_DEPTH = 8;

const normalize = text => text.replace(/\r\n/g, '\n');
const sha256 = text => createHash('sha256').update(text).digest('hex');
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));

function inside(root, path, what) {
  if (typeof path !== 'string' || !path.trim() || isAbsolute(path)) throw new Error(`${what}: a path relative to the project root is required.`);
  const absolute = resolve(root, path);
  const difference = relative(root, absolute);
  if (!difference || difference.startsWith('..') || isAbsolute(difference)) throw new Error(`${what}: path outside the project root: ${path}`);
  if (!existsSync(absolute)) throw new Error(`${what}: file not found: ${path}`);
  if (lstatSync(absolute).isSymbolicLink() || relative(realpathSync(root), realpathSync(absolute)).startsWith('..')) throw new Error(`${what}: links are not accepted: ${path}`);
  return absolute;
}

// Digest of a pack: its manifest text and every rule file, in the order listed (CRLF normalized).
export function packDigest(root, manifestPath) {
  const absolute = inside(root, manifestPath, 'pack');
  const manifest = JSON.parse(readFileSync(absolute, 'utf8'));
  const hash = createHash('sha256').update(normalize(readFileSync(absolute, 'utf8')));
  for (const rule of Array.isArray(manifest.rules) ? manifest.rules : []) {
    hash.update('\0');
    hash.update(typeof rule?.file === 'string' ? rule.file : '');
    hash.update('\0');
    try { hash.update(normalize(readFileSync(inside(root, rule.file, `rule ${rule.id}`), 'utf8'))); } catch { /* reported by validation */ }
  }
  return hash.digest('hex');
}

function validateManifest(root, manifestPath, manifest) {
  const problems = [];
  const where = `pack ${manifestPath}`;
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return [`${where}: the manifest must be an object.`];
  if (Object.keys(manifest).some(key => /waiv/i.test(key))) problems.push(`${where}: waivers are not accepted.`);
  if (!Array.isArray(manifest.rules)) problems.push(`${where}: "rules" must be a list.`);
  if (manifest.extends !== undefined && !Array.isArray(manifest.extends)) problems.push(`${where}: "extends" must be a list.`);
  const ids = new Set();
  for (const [index, rule] of (Array.isArray(manifest.rules) ? manifest.rules : []).entries()) {
    const label = `${where}: rules[${index}]`;
    if (!rule || typeof rule !== 'object') { problems.push(`${label} must be an object.`); continue; }
    if (Object.keys(rule).some(key => /waiv/i.test(key))) problems.push(`${label}: waivers are not accepted.`);
    if (!RULE_ID.test(rule.id ?? '')) problems.push(`${label}: invalid id.`);
    else if (HARNESS_ID.test(rule.id)) problems.push(`${label}: ${rule.id} is a Harness rule ID.`);
    else if (ids.has(rule.id)) problems.push(`${where}: rule ${rule.id} is declared twice.`);
    ids.add(rule.id);
    try { inside(root, rule.file, `${label} (${rule.id})`); } catch (error) { problems.push(error.message); }
    if (!Array.isArray(rule.stages) || !rule.stages.length || rule.stages.some(stage => !STAGES.includes(stage))) problems.push(`${label} (${rule.id}): "stages" must list owner keys (${STAGES.join(', ')}).`);
    if (rule.globs !== undefined && (!Array.isArray(rule.globs) || rule.globs.some(glob => typeof glob !== 'string' || !glob.trim()))) problems.push(`${label} (${rule.id}): "globs" must be a list of patterns.`);
    if (rule.overrides !== undefined) {
      if (typeof rule.overrides !== 'string' || !rule.overrides) problems.push(`${label} (${rule.id}): "overrides" must name one rule ID.`);
      else if (HARNESS_ID.test(rule.overrides)) problems.push(`${label} (${rule.id}): Harness rule ${rule.overrides} cannot be overridden.`);
    }
  }
  return problems;
}

// Loads a pack and everything it extends; returns the composed rules in order, or throws with every problem.
export function composePack(root, manifestPath, { depth = 0, chain = [] } = {}) {
  if (depth > MAX_DEPTH) throw new Error(`pack ${manifestPath}: extends deeper than ${MAX_DEPTH}.`);
  const absolute = inside(root, manifestPath, 'pack');
  if (chain.includes(absolute)) throw new Error(`pack ${manifestPath}: extends cycle.`);
  let manifest;
  try { manifest = readJson(absolute); } catch (error) { throw new Error(`pack ${manifestPath}: unreadable manifest (${error.message}).`); }
  const problems = validateManifest(root, manifestPath, manifest);
  const inherited = [];
  for (const [index, parent] of (Array.isArray(manifest.extends) ? manifest.extends : []).entries()) {
    try {
      if (!/^[a-f0-9]{64}$/.test(parent?.sha256 ?? '')) throw new Error(`pack ${manifestPath}: extends[${index}] must pin "sha256".`);
      const actual = packDigest(root, parent.path);
      if (actual !== parent.sha256) throw new Error(`pack ${manifestPath}: extends[${index}] ${parent.path} does not match its pinned sha256 (found ${actual}).`);
      inherited.push(...composePack(root, parent.path, { depth: depth + 1, chain: [...chain, absolute] }));
    } catch (error) { problems.push(error.message); }
  }
  // Two inherited packs declaring the same ID conflict.
  const seen = new Map();
  for (const rule of inherited) {
    if (seen.has(rule.id)) problems.push(`conflict: rule ${rule.id} is declared by ${seen.get(rule.id).pack} and ${rule.pack}.`);
    else seen.set(rule.id, rule);
  }
  // `supersedes` lists every inherited ID a rule replaces, directly or through the packs it comes from.
  const own = (Array.isArray(manifest.rules) ? manifest.rules : []).map(rule => ({ ...rule, pack: manifestPath, supersedes: [] }));
  const removed = new Set();
  for (const rule of own) {
    if (rule.overrides !== undefined && typeof rule.overrides === 'string' && !HARNESS_ID.test(rule.overrides)) {
      if (!seen.has(rule.overrides)) problems.push(`pack ${manifestPath}: rule ${rule.id} overrides ${rule.overrides}, which no inherited pack declares.`);
      else {
        removed.add(rule.overrides);
        rule.supersedes = [rule.overrides, ...(seen.get(rule.overrides).supersedes ?? [])];
      }
    }
    if (seen.has(rule.id) && rule.overrides !== rule.id) problems.push(`conflict: rule ${rule.id} is declared by ${seen.get(rule.id).pack} and ${manifestPath} without "overrides".`);
  }
  const composed = [...inherited.filter(rule => !removed.has(rule.id)), ...own];
  // One inherited ID has at most one replacement, and is not both kept and replaced (for example by two
  // packs that extend the same parent), so the winning rule for an ID never depends on order.
  const ids = new Set(composed.map(rule => rule.id));
  const replacedBy = new Map();
  for (const rule of composed) {
    for (const id of rule.supersedes ?? []) {
      if (replacedBy.has(id) && replacedBy.get(id) !== rule) problems.push(`conflict: rule ${id} is overridden by both ${replacedBy.get(id).id} (${replacedBy.get(id).pack}) and ${rule.id} (${rule.pack}).`);
      else replacedBy.set(id, rule);
      if (ids.has(id) && id !== rule.id) problems.push(`conflict: rule ${id} is kept by one pack and overridden by ${rule.id} (${rule.pack}).`);
    }
  }
  if (problems.length) throw new Error([...new Set(problems)].join('\n'));
  return composed;
}

// Glob subset: `**` any directories, `*` any characters except `/`, `?` one character; `/`-separated.
export function globToRegExp(glob) {
  let pattern = '';
  for (let index = 0; index < glob.length; index++) {
    const char = glob[index];
    if (char === '*' && glob[index + 1] === '*') {
      index++;
      if (glob[index + 1] === '/') { index++; pattern += '(?:.*/)?'; } else pattern += '.*';
    } else if (char === '*') pattern += '[^/]*';
    else if (char === '?') pattern += '[^/]';
    else pattern += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${pattern}$`);
}

export function readProjectRules(root) {
  const projectFile = resolve(root, '.agents/project.json');
  if (!existsSync(projectFile)) throw new Error('.agents/project.json not found.');
  return readJson(projectFile).develop?.rules ?? null;
}

// Winning rules of a stage for the touched paths; [] when the project declares no pack.
export function resolveRules({ root, stage, paths = null, manifestPath = readProjectRules(root) }) {
  if (!STAGES.includes(stage)) throw new Error(`Unknown stage: ${stage}`);
  if (manifestPath === null || manifestPath === undefined) return [];
  const touched = paths?.map(path => path.replace(/\\/g, '/').replace(/^\.\//, ''));
  return composePack(root, manifestPath)
    .filter(rule => rule.stages.includes(stage))
    .filter(rule => !rule.globs?.length || touched === null || touched === undefined || touched.some(path => rule.globs.some(glob => globToRegExp(glob).test(path))))
    .map(rule => {
      const text = normalize(readFileSync(resolve(root, rule.file), 'utf8'));
      return { id: rule.id, pack: rule.pack, file: rule.file, overrides: rule.overrides ?? null, bytes: Buffer.byteLength(text, 'utf8'), text };
    });
}

// Problems of the declared pack, for `doctor`; [] when valid or when no pack is declared.
export function checkPack(root, manifestPath = readProjectRules(root)) {
  if (manifestPath === null || manifestPath === undefined) return [];
  try { composePack(root, manifestPath); return []; } catch (error) { return error.message.split('\n'); }
}

function main(argv) {
  const args = [...argv];
  const take = flag => { const index = args.indexOf(flag); if (index < 0) return null; const [, value] = args.splice(index, 2); return value; };
  const root = resolve(take('--root') ?? process.cwd());
  const paths = take('--paths');
  const json = args.includes('--json');
  const [command, stage] = args.filter(arg => arg !== '--json');
  if (command === 'check') {
    const problems = checkPack(root);
    console.log(json ? JSON.stringify({ problems }) : problems.length ? problems.join('\n') : 'rule pack: ok');
    return problems.length ? 1 : 0;
  }
  if (command === 'load' && stage) {
    const rules = resolveRules({ root, stage, paths: paths === null ? null : paths.split(',').filter(Boolean) });
    if (json) console.log(JSON.stringify({ stage, rules: rules.map(({ text, ...rest }) => rest) }, null, 2));
    else console.log(rules.length ? rules.map(rule => `## Project rule ${rule.id} (${rule.file})\n\n${rule.text.trim()}`).join('\n\n') : `No project rules for ${stage}.`);
    return 0;
  }
  console.error('Usage: rules-pack check [--root <dir>] | rules-pack load <stage> [--paths a,b] [--root <dir>] [--json]');
  return 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
