import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { assess, classify, validate } from '../scripts/contract.mjs';
import { build, checkedImage, read, root, inScratch, receipt } from '../scripts/knolo.mjs';
import { audit } from '../scripts/audit.mjs';
import { scenario } from '../scripts/scenario.mjs';
import { sources } from '../scripts/edits.mjs';

const cases=await read(join(root,'cases.json'));
const [probe]=cases;
const live={objectId:'one',source:probe.sources[0],locator:'lines 1-4',body:probe.line};
const practice={...live,objectId:'two',source:'cards/workshop.md'};
const release=rev=>join(root,'example',rev);
const image=rev=>join(release(rev),'pack.v5');
const bundle=(rev,id='handoff')=>join(release(rev),'evidence',id+'.receipt.json');

test('literal matching requires an approved source and an unmodified line in the same hit',()=>{
  const wrong={...live,body:'Practice only: '+probe.line};
  assert.equal(assess(probe,'all',[wrong,practice]).reason,'line-missing');
  assert.equal(assess(probe,'all',[practice]).reason,'source-missing');
  assert.ok(assess(probe,'all',[practice,live]).pass);
  assert.ok(!assess(probe,'all',[{...live,source:live.source+'.old'}]).pass);
  assert.ok(!assess(probe,'all',[{...practice,body:'source: '+live.source+'\n\n'+probe.line}]).pass);
});
test('top-k, empty results and partial matches cannot be rescued by an out-of-scope answer',()=>{
  assert.ok(!assess({...probe,limit:1},'all',[practice,live]).pass);
  assert.equal(assess(probe,'none',[]).reason,'incomplete-match');
  assert.equal(assess(probe,'partial',[live]).reason,'incomplete-match');
  assert.ok(assess(probe,'all',[{...live,body:'Lead\r\n '+probe.line+' \r\nEnd'}]).pass);
});
test('mislabeled and malformed cases never turn a suite green',()=>{
  for(const bad of [[],[probe,probe],...[
    {id:'../a'},{id:'__proto__'},{sources:[]},{sources:['../a']},{sources:['C:/a']},
    {line:' '},{line:'two\nlines'},{query:''},{limit:0},{limit:6},{limit:2.5},{typo:true}
  ].map(update=>[{...probe,...update}])]) assert.throws(()=>validate(bad));
  assert.equal(validate(cases).length,2);
});
test('interaction label requires all three predecessors to pass',()=>{
  const names=['base','desk','floor','merged','fixed'];
  for(let n=0;n<32;n++) {
    const series=Object.fromEntries(names.map((name,i)=>[name,{pass:Boolean(n&(1<<i))}]));
    const result=classify(series);
    assert.equal(result.startsWith('interaction-'),(n&15)===7);
    assert.equal(result==='interaction-repaired',n===23);
  }
});
test('fixtures differ by independent edits and one heading fix',async()=>{
  const sets=await sources();
  const changes=(a,b)=>Object.keys(sets[a]).filter(k=>sets[a][k]!==sets[b][k]).sort();
  assert.deepEqual(changes('base','desk'),['projector-desk.md']);
  assert.deepEqual(changes('base','floor'),['projector-floor.md']);
  assert.deepEqual(changes('base','merged'),['projector-desk.md','projector-floor.md']);
  assert.deepEqual(changes('merged','fixed'),['projector-desk.md']);
});
test('every published bundle replays offline, every source reproduces its pin', {timeout:150000}, async()=>{
  const report=await scenario(join(root,'example'),'replay');
  assert.deepEqual(Object.values(report.runs).map(r=>r.results.handoff.hits.filter(h=>h.eligible).length),
    [2,1,1,0,1]);
  for(const [rev,run] of Object.entries(report.runs)) {
    const view=await checkedImage(image(rev),run.pin);
    assert.equal(view.objects.length,6);
    for(const obj of view.objects) {
      assert.equal(obj.meta.scope,'files');
      assert.match(obj.meta.path,/^cards\/[a-z-]+\.md$/);
    }
  }
});
test('a valid card cannot substitute for a different image or query',async()=>{
  await inScratch(async tmp=>{
    await assert.rejects(receipt(tmp,image('fixed'),bundle('merged')));
    const at=release('base');
    const checks=[{...probe,query:'focus chart'}];
    await assert.rejects(checkedImage(image('base'),await read(join(release('merged'),'pin.json'))));
    await assert.rejects(audit({image:image('base'),policy:join(at,'policy.json'),
      cases:checks,pin:await read(join(at,'pin.json')),out:join(at,'evidence'),replay:true}),/queries differ/);
  });
});
test('a new UTF-8 pack works without the film-club script, including partial and zero hits',async()=>{
  await inScratch(async tmp=>{
    const dir=join(tmp,'外借 台账');
    const line='请将蓝色卡套放在第 8 格。';
    const pin=await build(tmp,{'desk.md':'# Badge handover\n'+line+'\n'},dir);
    const t={id:'match',query:'badge handover',line,limit:1,sources:['cards/desk.md']};
    const out=join(dir,'evidence');
    const opts={image:join(dir,'pack.v5'),policy:join(dir,'policy.json'),pin,
      cases:[t,{...t,id:'part',query:'badge moonbeam'},{...t,id:'empty',query:'moonbeam'}],out};
    const result=await audit(opts);
    assert.ok(result.cases.match.pass);
    assert.equal(result.cases.part.match,'partial');
    assert.equal(result.cases.empty.match,'none');
    await assert.rejects(audit(opts),e=>e.code==='EEXIST');
    const raw=await readFile(join(out,'match.receipt.json'),'utf8');
    assert.ok(!raw.includes(tmp));
    assert.equal(JSON.parse(raw).receipt.query,t.query);
  });
});
test('CI distinguishes coverage failure (1) from unusable input (2)',async()=>{
  await inScratch(async cwd=>{
    const exec=promisify(execFile), dir=release('merged');
    const args=[join(root,'scripts/check.mjs'),'--replay',image('merged'),join(dir,'policy.json'),
      join(dir,'pin.json'),join(root,'cases.json'),join(dir,'evidence')];
    await assert.rejects(exec(process.execPath,args,{cwd,windowsHide:true}),
      err=>err.code===1&&JSON.parse(err.stdout).cases.handoff.reason==='source-missing');
    await assert.rejects(exec(process.execPath,args.slice(0,3),{cwd,windowsHide:true}),
      err=>err.code===2);
  });
});
test('the illustrated review matches the checked-in cases, cards and CLI outputs', async()=>{
  const {renderReport}=await import('../scripts/report.mjs');
  const file=join(root,'example','review.html');
  assert.equal(await readFile(file,'utf8'),await renderReport(join(root,'example')));
});
