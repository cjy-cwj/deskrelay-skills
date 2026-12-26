import test from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';
import { release, version } from '../scripts/build.mjs';
import { archive } from '../scripts/zip.mjs';

const files = await release();

function unzipStored(data) {
  const end = data.length - 22;
  assert.equal(data.readUInt32LE(end), 0x06054b50);
  const dir = data.readUInt32LE(end + 16);
  const count = data.readUInt16LE(end + 10);
  let pos = dir;
  const entries = new Map();
  for (let n = 0; n < count; n++) {
    assert.equal(data.readUInt32LE(pos), 0x02014b50);
    assert.equal(data.readUInt16LE(pos + 10), 0);
    const offset = data.readUInt32LE(pos + 42);
    assert.equal(data.readUInt32LE(offset), 0x04034b50);
    const len = data.readUInt16LE(pos + 28);
    const name = data.subarray(pos + 46, pos + 46 + len).toString();
    assert.equal(data.subarray(offset + 30, offset + 30 + len).toString(), name);
    const size = data.readUInt32LE(pos + 24);
    const start = offset + 30 + len;
    const body = data.subarray(start, start + size);
    assert.equal(crc32(body), data.readUInt32LE(pos + 16));
    assert.equal(crc32(body), data.readUInt32LE(offset + 14));
    assert.ok(start + size <= dir);
    assert.ok(!entries.has(name));
    entries.set(name, body.toString());
    pos += 46 + len;
  }
  assert.equal(pos, end);
  return entries;
}

test('all downloads match their listed checksums and each individual skill matches the kit', () => {
  const kit = unzipStored(files.get('DeskRelay-' + version + '.zip'));
  const line = files.get('SHA256SUMS-' + version + '.txt').trim().split('\n');
  assert.equal(line.length, 4);
  for (const entry of line) {
    const [hash, name] = entry.split('  ');
    assert.equal(createHash('sha256').update(files.get(name)).digest('hex'), hash);
    if (!name.startsWith('relay-')) continue;
    const one = unzipStored(files.get(name));
    const id = name.slice(0, -(version.length + 5));
    assert.ok(one.has(id + '/SKILL.md') && one.has(id + '/scripts/run.mjs'));
    for (const [path, text] of one) {
      const target = path.endsWith('/LICENSE') ? 'deskrelay-skills/LICENSE' : 'deskrelay-skills/plugins/deskrelay/skills/' + path;
      assert.equal(kit.get(target), text);
    }
  }
  assert.ok(kit.has('deskrelay-skills/.agents/plugins/marketplace.json'));
  assert.ok(kit.has('deskrelay-skills/plugins/deskrelay/.antigravity-plugin/plugin.json'));
  assert.ok(kit.has('deskrelay-skills/plugins/deskrelay/.codex-plugin/plugin.json'));
  for (const path of kit.keys()) assert.doesNotMatch(path, /(?:^|\/)(?:\.git|\.env|node_modules|profiles)(?:$|[./])/iu);
});

test('the original public checksum URL covers legacy and current ZIP names exactly once', () => {
  const all = files.get('SHA256SUMS.txt').trim().split('\n');
  const filenames = new Set();
  for (const row of all) {
    assert.match(row, /^[a-f0-9]{64}  [A-Za-z-]+-\d+\.\d+\.\d+\.zip$/u);
    const name = row.split('  ')[1];
    assert.ok(!filenames.has(name), name);
    filenames.add(name);
  }
  for (const prior of ['0.1.0', '0.1.1']) {
    for (const name of ['DeskRelay', 'relay-diff', 'relay-page', 'relay-handoff']) {
      assert.ok(filenames.has(name + '-' + prior + '.zip'));
    }
  }
  for (const row of files.get('SHA256SUMS-' + version + '.txt').trim().split('\n')) assert.ok(all.includes(row));
});

test('online and offline demo scripts parse with no external script or data dependency', () => {
  const kit = unzipStored(files.get('DeskRelay-' + version + '.zip'));
  for (const doc of [files.get('index.html'), kit.get('deskrelay-skills/DeskRelay.html')]) {
    assert.doesNotMatch(doc, /@@[A-Z]+@@|<script\s+src|<link\s+rel="stylesheet"/iu);
    const scripts = [...doc.matchAll(/<script>([\s\S]+?)<\/script>/gu)];
    assert.equal(scripts.length, 1);
    assert.doesNotThrow(() => new Script(scripts[0][1]));
    assert.match(scripts[0][1], /function bindTableInput\(/u);
    assert.ok(doc.includes('/issues/new?template=reproduce.md'));
    for (const [, key] of doc.matchAll(/href="\.\/([^"]+)"/gu)) assert.ok(files.has(key), key);
  }
});

test('packaging is byte-stable and rejects unsafe or ambiguous release names', async () => {
  const second = await release();
  assert.deepEqual(files, second);
  for (const path of ['../x', 'a//b', '/root', 'a/./b', 'foo\\bar', 'file.']) assert.throws(() => archive(new Map([[path, 'x']])));
  assert.throws(() => archive(new Map([['Readme', '1'], ['README', '2']])));
});
