import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { apply } from '../plugins/deskrelay/index.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const plugin = join(root, 'plugins', 'deskrelay');
const dirs = ['relay-diff', 'relay-handoff', 'relay-page'];
const read = file => readFile(file, 'utf8');
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'deskrelay space 中文-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('Codex marketplace, DeepSeek bundle and standalone folders point to the same scripts', async () => {
  const manifest = JSON.parse(await read(join(plugin, '.codex-plugin/plugin.json')));
  const marketplace = JSON.parse(await read(join(root, '.agents/plugins/marketplace.json')));
  assert.equal(marketplace.plugins[0].name, manifest.name);
  assert.equal(join(root, marketplace.plugins[0].source.path), plugin);
  assert.deepEqual((await readdir(join(plugin, manifest.skills))).sort(), dirs);
  const dsh = JSON.parse(await read(join(plugin, 'package.json')));
  const agy = JSON.parse(await read(join(plugin, '.antigravity-plugin/plugin.json')));
  assert.equal(agy.name, manifest.name);
  assert.equal(agy.version, manifest.version);
  assert.ok((await read(join(plugin, agy.logo))).includes('<svg'));
  assert.equal(dsh.version, manifest.version);
  assert.equal(dsh.version, JSON.parse(await read(join(root, 'package.json'))).version);
  assert.ok((await read(join(plugin, dsh.dsh.bundle.patch))).includes('name: ' + dsh.name));
  const registered = new Map();
  apply({ skills: { register(skill) { registered.set(skill.name, skill); } } });
  assert.deepEqual([...registered.keys()].sort(), dirs);
  for (const id of dirs) {
    const skill = registered.get(id);
    assert.ok((await read(skill.path)).replaceAll('\r\n', '\n').includes(skill.content));
    assert.equal(skill.resourceBase.kind, 'directory');
    assert.equal(skill.resourceBase.path, join(plugin, 'skills', id));
    assert.ok((await read(join(skill.resourceBase.path, 'agents/openai.yaml'))).includes('$' + id));
    for (const ref of skill.content.matchAll(/\]\((assets\/[^)]+)\)/gu)) await read(join(skill.resourceBase.path, ref[1]));
  }
});

for (const id of dirs) {
  test(id + ' works alone in a clean directory and refuses to overwrite an existing file', async t => {
    const dir = await fixture(t);
    const folder = join(dir, '独立工具', id);
    await cp(join(plugin, 'skills', id), folder, { recursive: true });
    const asset = file => join(folder, 'assets', file);
    const out = join(dir, '第一份 结果.' + (id === 'relay-handoff' ? 'md' : 'html'));
    const args = {
      'relay-page': ['--input', asset('example.md')],
      'relay-diff': ['--before', asset('before.csv'), '--after', asset('after.csv'), '--key', '报名编号'],
      'relay-handoff': ['--input', asset('example.json')]
    }[id];
    const run = () => spawnSync(process.execPath, [join(folder, 'scripts', 'run.mjs'), ...args, '--out', out], { cwd: dir, encoding: 'utf8' });
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.ok((await read(out)).includes('0012'));
    await writeFile(out, 'keep this');
    assert.equal(run().status, 2);
    assert.equal(await read(out), 'keep this');
  });
}

test('counts-only mode does not print personal row values or write reports', async t => {
  const dir = await fixture(t);
  await writeFile(join(dir, 'a.csv'), 'id,v\n1,old');
  await writeFile(join(dir, 'b.csv'), 'id,v\n1,personal');
  const result = spawnSync(process.execPath, [join(plugin, 'skills/relay-diff/scripts/run.mjs'),
    '--before', 'a.csv', '--after', 'b.csv', '--key', 'id'], { cwd: dir, encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).changed, 1);
  assert.ok(!result.stdout.includes('personal'));
  assert.equal((await readdir(dir)).length, 2);
});
