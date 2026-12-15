import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const installer = resolve(dirname(fileURLToPath(import.meta.url)), 'install.mjs');
test('cópia controlada preserva destino divergente e bloqueia atualização alterada', () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-install-'));
  const install = target => spawnSync(process.execPath, [installer, target], { encoding: 'utf8' });
  try {
    const target = join(root, 'managed');
    assert.equal(install(target).status, 0);
    assert.equal(install(target).status, 0, 'intact managed installation can be refreshed deliberately');
    const norm = join(target, 'norms/EXECUTION.md');
    writeFileSync(norm, 'user change');
    assert.equal(install(target).status, 1);
    assert.equal(readFileSync(norm, 'utf8'), 'user change');
    const unmanaged = join(root, 'unmanaged'); mkdirSync(unmanaged);
    writeFileSync(join(unmanaged, 'notes.txt'), 'preserve');
    assert.equal(install(unmanaged).status, 1);
    assert.equal(readFileSync(join(unmanaged, 'notes.txt'), 'utf8'), 'preserve');
  } finally {
    const absolute = resolve(root);
    assert.ok(!relative(resolve(tmpdir()), absolute).startsWith('..') && basename(absolute).startsWith('harness-install-'));
    rmSync(absolute, { recursive: true, force: true });
  }
});

test('instalação contém todos os arquivos do manifesto (inclusive módulos de fechamento e modo controlado) com os hashes registrados', () => {
  const root = mkdtempSync(join(tmpdir(), 'harness-install-'));
  try {
    const target = join(root, 'managed');
    assert.equal(spawnSync(process.execPath, [installer, target], { encoding: 'utf8' }).status, 0);
    const manifest = JSON.parse(readFileSync(join(target, 'manifest.json'), 'utf8'));
    const installation = JSON.parse(readFileSync(join(target, 'installation.json'), 'utf8'));
    const sha = bytes => createHash('sha256').update(bytes).digest('hex');
    for (const module of ['close.mjs', 'journal.mjs', 'executor.mjs', 'coordinator.mjs', 'adapters.mjs', 'test-run.mjs'])
      assert.ok(manifest.files[module], `manifesto lista ${module}`);
    for (const [name, expected] of Object.entries(manifest.files)) {
      const bytes = readFileSync(join(target, name));
      assert.equal(sha(bytes.toString('utf8').replace(/\r\n/g, '\n')), expected, `manifesto: ${name}`);
      assert.equal(installation.files[name], sha(bytes), `installation.json: ${name}`);
    }
  } finally {
    const absolute = resolve(root);
    assert.ok(!relative(resolve(tmpdir()), absolute).startsWith('..') && basename(absolute).startsWith('harness-install-'));
    rmSync(absolute, { recursive: true, force: true });
  }
});
