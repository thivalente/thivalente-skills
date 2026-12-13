import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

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
