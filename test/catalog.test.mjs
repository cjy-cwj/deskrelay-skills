import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,relative,isAbsolute} from 'node:path';
import {version as coreVersion} from '../scripts/build.mjs';
import {kitVersion} from '../kit/adapters.mjs';
import {skillName,version as downloadVersion} from '../downloads/relay-releases/scripts/view.mjs';
import {reportFor} from '../downloads/relay-releases/scripts/compare.mjs';
import {decodeRecord} from '../downloads/relay-releases/scripts/record.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>readFileSync(resolve(root,name),'utf8').replaceAll('\r\n','\n');
const docs=['README.md','README.en.md'].map(file=>read('.github/'+file));
const links=doc=>[...doc.matchAll(/\]\(([^)]+)\)/gu)].map(m=>m[1]);
const hosted=doc=>links(doc).filter(l=>l.startsWith('https://')).sort();

test('the two project guides point to the same downloads, examples and issue form',()=>{
  const picker='https://cjy-cwj.github.io/deskrelay-skills/pick/#';
  // The only locale-specific part is the picker language. Compare all
  // selections and keep comparing every other URL (including fragments).
  const listings=docs.map((doc,index)=>{
    const lang=index===0?'zh':'en';
    const urls=hosted(doc);
    assert.deepEqual(urls.filter(u=>u.startsWith(picker)),
      [picker+lang,picker+lang+'/relay-releases,treeferry']);
    return urls.map(u=>u.startsWith(picker)?u.replace(picker+lang,picker):u).sort();
  });
  assert.deepEqual(listings[0],listings[1]);
  const base='https://github.com/cjy-cwj/deskrelay-skills/releases/download/';
  for(const doc of docs){
    const urls=hosted(doc);
    assert.ok(urls.includes(base+'v'+coreVersion+'/DeskRelay-'+coreVersion+'.zip'));
    assert.ok(urls.includes(base+'kit-v'+kitVersion+'/DeskRelay-Kit-'+kitVersion+'.zip'));
    assert.ok(urls.includes(base+'kit-v'+kitVersion+'/relay-worksheet-'+kitVersion+'.zip'));
    for(const name of [skillName,'Downloads.html'])
      assert.ok(urls.includes(base+'downloads-v'+downloadVersion+'/'+name));
    for(const link of urls){
      const url=new URL(link);
      assert.ok(url.origin==='https://cjy-cwj.github.io'||
        (url.origin==='https://github.com'&&url.pathname.startsWith('/cjy-cwj/')),link);
      assert.equal(url.username+url.password,'');
    }
    for(const local of links(doc).filter(link=>!urls.includes(link))){
      const file=resolve(root,'.github',local);
      const rel=relative(root,file);
      assert.ok(!isAbsolute(rel)&&!rel.startsWith('..')&&statSync(file).isFile(),local);
    }
    assert.equal(doc.split(String.fromCharCode(96).repeat(3)).length,3);
    assert.match(doc,/node downloads\/relay-releases\/scripts\/run\.mjs --sample --format html --out example\.html/u);
    assert.match(doc,/release-example\.svg/u);
  }
});

test('example arithmetic, IDs and event labels come from both synthetic snapshots',()=>{
  const example=name=>decodeRecord(readFileSync(resolve(root,'downloads/relay-releases/assets/'+name+'.json')));
  const a=example('before'),b=example('after'),report=reportFor(b,a);
  const replacements=report.rows.filter(x=>x.event==='replaced');
  assert.equal(replacements.length,1);
  const swapped=replacements[0];
  assert.equal(swapped.before.name,'note-win.zip');
  const added=report.rows.filter(x=>x.event==='added');
  assert.ok(added.length && added.every(x=>x.after.tag==='v1.5.0'));
  const published=added.reduce((sum,r)=>sum+r.after.n,0);
  const labels=[report.was.downloads,'−'+swapped.before.n,'+'+swapped.after.n,'+'+published,
    '+'+report.split.counters,report.stats.downloads,'Net +'+report.net,'ID '+swapped.before.id,
    'ID '+swapped.after.id,added.length+' assets',report.split.matched+' assets'];
  const svg=read('.github/release-example.svg');
  for(const label of labels)assert.ok(svg.includes('>'+label+'</text>'),String(label));
  assert.doesNotMatch(svg,/<script|foreignObject|(?:xlink:)?href=|<image|onload=|url\(/iu);
  for(const doc of docs){
    assert.ok(doc.includes(swapped.before.name));
    assert.ok(doc.includes(String(Math.abs(swapped.net))));
    assert.ok(doc.includes(String(report.net)));
  }
});
