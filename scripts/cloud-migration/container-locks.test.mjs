import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const root = readJson('../../package-lock.json');
const identity = (path, entry) => [path.split('node_modules/').at(-1), entry.version, entry.resolved, entry.integrity].join('|');
const rootRecords = new Set(Object.entries(root.packages).filter(([path]) => path).map(([path, entry]) => identity(path, entry)));
const common = ['@google-cloud/cloud-sql-connector', '@google-cloud/storage', 'pg', 'tsx'];
for (const [kind, direct] of [['maintenance', [...common, '@anthropic-ai/sdk', 'openai', 'pdf-parse']], ['reference', common], ['erasure', [...common, 'firebase-admin']], ['receipt', [...common, 'google-auth-library']], ['restore', common]]) {
  test(`${kind} runtime lock is limited to declared dependencies from the reviewed root lock`, () => {
    const directory=kind==='receipt'||kind==='restore'?`../native-erasure/${kind}-runtime`:`../native-${kind}/runtime`;
    const manifest = readJson(`${directory}/package.json`);
    const lock = readJson(`${directory}/package-lock.json`);
    assert.deepEqual(Object.keys(manifest.dependencies).sort(), direct.sort());
    assert.deepEqual(lock.packages[''].dependencies, manifest.dependencies);
    assert.equal(manifest.engines.node, root.packages[''].engines.node);
    assert.equal(manifest.devDependencies, undefined);
    for (const [name, version] of Object.entries(manifest.dependencies)) {
      assert.equal(version, root.packages[`node_modules/${name}`].version);
      assert.equal(lock.packages[`node_modules/${name}`].version, version);
    }
    for (const [path, entry] of Object.entries(lock.packages)) {
      if (!path) continue;
      assert.notEqual(entry.dev, true, path);
      assert.ok(rootRecords.has(identity(path, entry)), `Review runtime dependency drift: ${path}`);
    }
    assert.ok(Object.keys(lock.packages).length < Object.keys(root.packages).length / 2);
  });
}
