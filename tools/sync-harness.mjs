import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const [checkout, revision] = process.argv.slice(2);
if (!checkout || !/^[a-f0-9]{40}$/.test(revision ?? '')) throw new Error('Provide a Harness checkout and a full commit.');
const repository = resolve(checkout);
const output = resolve(dirname(fileURLToPath(import.meta.url)), '../harness');
const sourceFiles = {
  'norms/EXECUTION.md': 'docs/EXECUTION.md',
  'norms/ACCEPTANCE-CRITERIA.md': 'docs/ACCEPTANCE-CRITERIA.md',
  'norms/VISUAL-APPROVAL.md': 'docs/VISUAL-APPROVAL.md',
  'runtime.mjs': 'tools/runtime.mjs',
  'journal.mjs': 'tools/journal.mjs',
  'executor.mjs': 'tools/executor.mjs',
  'close.mjs': 'tools/close.mjs',
  'gates.mjs': 'tools/gates.mjs',
  'rules-pack.mjs': 'tools/rules-pack.mjs',
  'coordinator.mjs': 'tools/coordinator.mjs',
  'adapters.mjs': 'tools/adapters.mjs',
  'test-run.mjs': 'tools/test-run.mjs',
  'doctor.mjs': 'tools/doctor.mjs',
  'issues.mjs': 'tools/issues.mjs',
};
// The execution norm is split per activity (Harness H-007): bundle every file under docs/rules.
const ruleSources = execFileSync('git', ['ls-tree', '-r', '--name-only', revision, '--', 'docs/rules'], { cwd: repository, encoding: 'utf8' }).split('\n').filter(Boolean);
for (const source of ruleSources) sourceFiles[`norms/rules/${source.slice('docs/rules/'.length)}`] = source;
const files = {};
for (const [target, source] of Object.entries(sourceFiles)) {
  // Read committed blobs, never stamp dirty source with a clean revision.
  const content = execFileSync('git', ['show', `${revision}:${source}`], { cwd: repository, encoding: 'utf8' }).replace(/\r\n/g, '\n');
  const targetPath = resolve(output, target);
  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, content);
  files[target] = createHash('sha256').update(content).digest('hex');
}
const skillsRoot = resolve(output, '../skills');
const recordSkills = (directory, prefix) => {
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((left, right) => left.name.localeCompare(right.name))) {
    const path = resolve(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Skill source may not be a symlink.');
    if (entry.isDirectory()) recordSkills(path, `${prefix}${entry.name}/`);
    else files[`${prefix}${entry.name}`] = createHash('sha256').update(readFileSync(path, 'utf8').replace(/\r\n/g, '\n')).digest('hex');
  }
};
recordSkills(skillsRoot, 'skills/');
writeFileSync(resolve(output, 'manifest.json'), JSON.stringify({ source_repository: 'thivalente/Harness', source_revision: revision, generated: true, files }, null, 2) + '\n');
console.log(JSON.stringify({ output, revision, files: Object.keys(files).length }));
