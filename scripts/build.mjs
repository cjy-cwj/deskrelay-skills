import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { archive } from './zip.mjs';

const root = new URL('../', import.meta.url);
const repo = 'https://github.com/cjy-cwj/deskrelay-skills';
const home = 'https://cjy-cwj.github.io/deskrelay-skills/';
const plugin = 'plugins/deskrelay/';
const folder = plugin + 'skills/';
const read = async name => (await readFile(new URL(name, root), 'utf8')).replaceAll('\r\n', '\n');
export const version = JSON.parse(await read('package.json')).version;
const common = ['SKILL.md', 'agents/openai.yaml', 'scripts/run.mjs'];
const skills = {
  'relay-diff': [...common, 'assets/before.csv', 'assets/after.csv', 'scripts/diff.mjs', 'scripts/report.mjs'],
  'relay-handoff': [...common, 'assets/example.json', 'scripts/handoff.mjs'],
  'relay-page': [...common, 'assets/example.md', 'scripts/page.mjs']
};
const plugins = ['.codex-plugin/plugin.json', '.antigravity-plugin/plugin.json', 'assets/mark.svg', 'package.json', 'cordis.patch.yml', 'index.mjs', 'LICENSE'];
const files = ['LICENSE', 'README.md', 'README.en.md', 'CONTRIBUTING.md', '.agents/plugins/marketplace.json', ...plugins.map(f => plugin + f)];

async function client() {
  const notes = JSON.parse(await read(folder + 'relay-handoff/assets/example.json'));
  const before = await read(folder + 'relay-diff/assets/before.csv');
  const after = await read(folder + 'relay-diff/assets/after.csv');
  const markdown = await read(folder + 'relay-page/assets/example.md');
  const data = JSON.stringify({ before, after, notes, markdown }).replaceAll('<', '\\u003c');
  const parts = ["(() => {\n'use strict';", 'const demo = ' + data + ';'];
  const modules = ['relay-diff/scripts/diff.mjs', 'relay-diff/scripts/report.mjs', 'relay-handoff/scripts/handoff.mjs', 'relay-page/scripts/page.mjs'];
  for (const file of [...modules.map(name => folder + name), 'site/table-input.mjs']) {
    const body = (await read(file)).replace(/^export (?=function |const )/gmu, '');
    if (/^(?:export|import)\s/mu.test(body)) throw Error('Unsupported browser module ' + file);
    parts.push('// ' + file + '\n' + body);
  }
  parts.push(await read('site/client.mjs'), '})();');
  const script = parts.join('\n');
  if (/<\/script/iu.test(script)) throw Error('Invalid script terminator.');
  return script;
}

export async function html(offline = false) {
  const bundle = 'DeskRelay-' + version + '.zip';
  const variables = {
    STYLE: await read('site/style.css') + (offline ? '' : await read('site/downloads.css')),
    SCRIPT: await client(), VERSION: version,
    ICON: Buffer.from(await read(plugin + 'assets/mark.svg')).toString('base64'),
    REPO: repo, DOWNLOAD: offline ? home : './',
    BUNDLE: (offline ? home : repo + '/releases/download/v' + version + '/') + bundle,
    MIRROR: offline ? '' : '<a href="./' + bundle + '" download>备用下载</a>',
    COUNTS: offline ? '' : '<a class="source" href="' + home + 'downloads/">下载量对比 <svg><use href="#i-arrow"/></svg></a>',
    KIT_ENTRY: offline ? '' : '<p>项目里已经有一些 Skill？<a href="' + home + 'pick/">从七项中选出缺少的几项，打成一个 ZIP ↗</a></p>' +
      '<p>想用字幕出题或制作离线答题卡？<a href="' + home + 'kit/">试用复习包生成器，下载六个 Skill 的合集 ↗</a></p>' +
      '<p>在维护开源项目？<a href="' + home + 'downloads/">比较两次 GitHub 下载记录，单独获取统计 Skill ↗</a></p>'
  };
  return (await read('site/index.html')).replace(/@@([A-Z_]+)@@/gu, (_, key) => {
    if (!Object.hasOwn(variables, key)) throw Error('Unknown variable ' + key);
    return variables[key];
  });
}

export async function release() {
  const site = new Map([['.nojekyll', ''], ['index.html', await html()], ['LICENSE', await read('LICENSE')]]);
  site.set('preview.png', await readFile(new URL('site/preview.png', root)));
  const full = new Map([['deskrelay-skills/DeskRelay.html', await html(true)]]);
  for (const file of files) full.set('deskrelay-skills/' + file, await read(file));
  for (const [id, own] of Object.entries(skills)) {
    const single = new Map([[id + '/LICENSE', await read('LICENSE')]]);
    for (const name of own) {
      const file = id + '/' + name;
      const content = await read(folder + file);
      single.set(file, content);
      full.set('deskrelay-skills/' + folder + file, content);
    }
    site.set(id + '-' + version + '.zip', archive(single));
  }
  site.set('DeskRelay-' + version + '.zip', archive(full));
  const sums = [];
  for (const [key, content] of site) {
    if (key.endsWith('.zip')) sums.push(createHash('sha256').update(content).digest('hex') + '  ' + key);
  }
  const current = sums.sort().join('\n') + '\n';
  site.set('SHA256SUMS-' + version + '.txt', current);
  // v0.1.0 distributed a link to this unversioned list. Retain those entries.
  site.set('SHA256SUMS.txt', current + (await read('site/previous-checksums.txt')).trim() + '\n');
  return site;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = new URL('dist/', root);
  await mkdir(target, { recursive: true });
  const outputs = process.argv.includes('--preview') ? new Map([['index.html', await html()]]) : await release();
  for (const [file, data] of outputs) {
    await writeFile(new URL(file, target), data);
    console.log(file, Buffer.byteLength(data));
  }
}
