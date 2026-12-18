import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const [destination] = process.argv.slice(2);
if (!destination) throw new Error('Provide a new or already managed canonical directory.');
const source = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = resolve(destination);
if (target === source || source.startsWith(target + '/') || source.startsWith(target + '\\')) throw new Error('The destination must not contain the source.');
const sourceManifest = JSON.parse(readFileSync(resolve(source, 'harness/manifest.json'), 'utf8'));
for (const [name, expected] of Object.entries(sourceManifest.files)) {
  const path = resolve(source, name.startsWith('skills/') ? name : `harness/${name}`);
  const actual = createHash('sha256').update(readFileSync(path, 'utf8').replace(/\r\n/g, '\n')).digest('hex');
  if (actual !== expected) throw new Error(`Source package stale or altered: ${name}. Regenerate before installing.`);
}
const hashes = root => {
  const result = {};
  const walk = (directory, prefix = '') => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const name = prefix + entry.name;
      if (name === 'installation.json') continue;
      if (entry.isSymbolicLink()) throw new Error('Installation does not allow symbolic links.');
      if (entry.isDirectory()) walk(resolve(directory, entry.name), `${name}/`);
      else result[name] = createHash('sha256').update(readFileSync(resolve(directory, entry.name))).digest('hex');
    }
  };
  walk(root); return result;
};
if (existsSync(target)) {
  if (!existsSync(resolve(target, 'installation.json'))) throw new Error('Existing destination is unmanaged; keep it and choose a new directory.');
  const previous = JSON.parse(readFileSync(resolve(target, 'installation.json'), 'utf8'));
  const actual = hashes(target);
  if (JSON.stringify(Object.entries(actual).sort()) !== JSON.stringify(Object.entries(previous.files).sort()))
    throw new Error('Installation has local changes; update blocked without overwriting.');
  // Do not leave removed package files active. An update with a different file set
  // requires a fresh destination and explicit project rebinding, not deletion.
  const expectedNames = [...Object.keys(hashes(resolve(source, 'harness'))), ...Object.keys(hashes(resolve(source, 'skills'))).map(name => `skills/${name}`)].sort();
  if (JSON.stringify(Object.keys(actual).sort()) !== JSON.stringify(expectedNames))
    throw new Error('File set changed; install into a new directory and rebind deliberately.');
}
mkdirSync(target, { recursive: true });
cpSync(resolve(source, 'harness'), target, { recursive: true });
cpSync(resolve(source, 'skills'), resolve(target, 'skills'), { recursive: true });
const sourceRevision = JSON.parse(readFileSync(resolve(target, 'manifest.json'), 'utf8')).source_revision;
writeFileSync(resolve(target, 'installation.json'), JSON.stringify({ source_revision: sourceRevision, files: hashes(target) }, null, 2) + '\n');
console.log(JSON.stringify({ installation: target, source_revision: sourceRevision, skills: ['develop', 'feature-refinement', 'guided-discovery', 'issues'] }));
