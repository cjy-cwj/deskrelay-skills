import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {archive} from '../scripts/zip.mjs';
import {html,release} from '../scripts/build.mjs';
import {build as downloads} from '../downloads/build.mjs';
import {digest} from '../kit/sources.mjs';
import {inputs,cards,presets,samples} from '../picker/catalog.mjs';
import {fragment,guide,render} from '../picker/build.mjs';
import {orderedNames,fromLink,toHash,selectionInfo,selectedZip} from '../picker/select.mjs';

const base='deskrelay-selection/';
const names=cards.map(c=>c.id);
function example(){
  const first=new Map([[base+'README.md','Read this before using any files.']]);
  const bundle={cards,presets,readme:fragment(first),guides:{},skills:{}};
  const included=new Map();
  for(const [index,id] of names.entries()){
    const docs=new Map([[base+'guides/'+id+'.md','示例 '+id]]);
    const files=new Map([
      [base+'skills/'+id+'/SKILL.md','---\nname: '+id+'\n---\n练习\n'],
      [base+'skills/'+id+'/LICENSE','license '+id],
      [base+'skills/'+id+'/assets/fixture.txt',Buffer.from([0,42,index,255,128])],
      [base+'skills/'+id+'/scripts/demo.mjs','export const test = '+index+';']
    ]);
    bundle.guides[id]=fragment(docs);
    bundle.skills[id]=fragment(files);
    included.set(id,[...docs,...files]);
  }
  return {bundle,first,included};
}

test('all nonempty selections match the standard ZIP writer byte for byte in any order',()=>{
  const {bundle,first,included}=example();
  assert.equal(names.length,7);
  for(let mask=1;mask<2**names.length;mask++){
    const ids=names.filter((id,i)=>mask&(1<<i));
    const expected=new Map([...first,...ids.flatMap(id=>included.get(id))]);
    const encoded=archive(expected);
    assert.ok(encoded.equals(selectedZip(bundle,ids)),String(mask));
    assert.ok(encoded.equals(selectedZip(bundle,ids.slice().reverse())),String(mask));
    assert.deepEqual(selectionInfo(bundle,ids),{size:encoded.length,count:expected.size});
    for(const language of ['en','zh']){
      const hash=toHash(bundle,language,ids.slice().reverse());
      assert.deepEqual(fromLink(bundle,hash),{language,names:ids});
    }
  }
});

test('copy and restore a preset, an empty list, or a two-skill download without accepting other names',()=>{
  const bundle={cards,presets};
  for(const preset of presets){
    for(const language of ['en','zh']){
      const parsed=fromLink(bundle,'#'+language+'/'+preset.id);
      assert.deepEqual(parsed.names,orderedNames(cards,preset.ids));
      assert.equal(parsed.language,language);
    }
  }
  assert.deepEqual(fromLink(bundle,'#en/relay-releases,treeferry').names,['relay-releases','treeferry']);
  assert.deepEqual(fromLink(bundle,'#en').names,presets[0].ids);
  assert.deepEqual(fromLink(bundle,'').names,presets[0].ids);
  assert.deepEqual(fromLink(bundle,toHash(bundle,'en',[])),{language:'en',names:[]});
  for(const bad of ['#en/..','#zh/tree%2Fferry','#en/treeFerry','#en/tree,tree','#en/constructor',
    '#en/__proto__','#en/treeferry,treeferry','#en/treeferry,missing','#en/relay-diff?user=a','#zh/'+'x'.repeat(400)]){
    const parsed=fromLink(bundle,bad);
    assert.equal(parsed.invalid,true);
    assert.deepEqual(parsed.names,[]);
  }
  assert.throws(()=>toHash(bundle,'unknown',names));
});
test('empty, duplicate and unexpected selections fail before constructing a ZIP',()=>{
  const {bundle}=example();
  for(const bad of [[],['..'],['__proto__'],['constructor'],[names[0],names[0]],['treeferry','x'],null,{}])
    assert.throws(()=>selectedZip(bundle,bad));
  const broken=structuredClone(bundle);
  broken.readme.entries[0]=5000;
  assert.throws(()=>selectedZip(broken,names),/directory/u);
  const oversized=structuredClone(bundle);
  oversized.readme.size=3*1024*1024;
  assert.throws(()=>selectedZip(oversized,names),/size/u);
});

test('catalog pins complete distributions and includes the independently published release skill',async()=>{
  const core=await release();
  const counts=await downloads();
  assert.equal(new Set(names).size,7);
  assert.deepEqual([...new Set(inputs.map(i=>i.name))].sort(),[...names].sort());
  for(const spec of inputs){
    assert.match(spec.pinned,/^https:\/\/raw\.githubusercontent\.com\/cjy-cwj\/[a-z-]+\/[0-9a-f]{40}\//u);
    assert.ok(spec.pinned.endsWith('/'+spec.archive));
    assert.match(spec.hash,/^[0-9a-f]{64}$/u);
    for(const path of ['LICENSE','SKILL.md','agents/openai.yaml'])assert.ok(spec.files.includes(spec.name+'/'+path));
    assert.equal(new Set(spec.files).size,spec.files.length);
    assert.ok(spec.files.every(k=>k.startsWith(spec.name+'/')&&!k.includes('..')));
    if(core.has(spec.archive))assert.equal(digest(core.get(spec.archive)),spec.hash);
    if(spec.name==='relay-releases')assert.equal(digest(counts.site.get(spec.archive)),spec.hash);
  }
  for(const card of cards){
    for(const pair of [card.label,card.detail,card.example])assert.ok(pair.length===2&&pair.every(t=>t.trim()));
    for(const url of [card.demo,card.demoEn].filter(Boolean))assert.equal(new URL(url).origin,'https://cjy-cwj.github.io');
  }
});

test('each guide has a runnable example using only assets from that skill',()=>{
  assert.deepEqual(Object.keys(samples).sort(),names.slice().sort());
  for(const card of cards){
    const spec=inputs.find(row=>row.name===card.id);
    const [command,zh,en]=samples[card.id];
    const text=guide(card,spec,new Map());
    for(const line of [command,zh,en,spec.pinned,spec.hash])assert.ok(line&&text.includes(line));
    assert.ok(command.startsWith('node skills/'+card.id+'/scripts/'));
    const args=command.split(' ');
    assert.ok(args.every(token=>/^[\p{L}0-9_.\/-]+$/u.test(token)&&!token.includes('..')));
    const paths=args.filter(arg=>arg.includes('/'));
    assert.ok(paths.length>=2);
    for(const path of paths)assert.ok(path.startsWith('skills/')&&spec.files.includes(path.slice(7)),path);
    if(args.includes('--out'))assert.match(args[args.indexOf('--out')+1],/^[a-z]+-demo\.(html|md|zip)$/u);
  }
});

test('standalone picker embeds only local code, with hashes matching both policy directives',async()=>{
  const {bundle}=example();
  const page=await render(bundle);
  assert.match(page,/connect-src 'none'/u);
  assert.doesNotMatch(page,/<script[^>]+src|rel="stylesheet"|@@[A-Z_]+@@|localStorage|sendBeacon|fetch\(/iu);
  for(const tag of ['style','script']){
    const code=page.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
    const hash=createHash('sha256').update(code).digest('base64');
    assert.ok(page.includes(tag+"-src 'sha256-"+hash+"'"));
    if(tag==='script')new Script(code);
  }
  const ids=[...page.matchAll(/\sid="([\w-]+)"/gu)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const [,id] of page.matchAll(/byId\('([\w-]+)'\)/gu))assert.ok(ids.includes(id),id);
});

test('project catalog links to the picker while the existing offline plugin stays independent',async()=>{
  const url='https://cjy-cwj.github.io/deskrelay-skills/pick/';
  assert.ok((await html()).includes(url));
  assert.ok(!(await html(true)).includes(url));
  for(const path of ['README.md','README.en.md']){
    const text=await readFile(new URL('../.github/'+path,import.meta.url),'utf8');
    assert.ok(text.includes(url));
    assert.ok(text.includes('../picker/README.md'));
  }
});
