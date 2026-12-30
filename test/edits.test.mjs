import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { read, root, inScratch } from '../scripts/knolo.mjs';
import { prepare, diagnose, validatePlan, selected } from '../scripts/combinations.mjs';
import { orders, parseOrder } from '../scripts/orders.mjs';
import { exampleMap } from '../scripts/example-map.mjs';
import { renderPage } from '../scripts/map.mjs';

const plan=await read(join(root,'merge.json'));
const cases=await read(join(root,'cases.json'));
const three=['a','b','c'].map(id=>({id}));
const call=promisify(execFile);
const toy=(bad,other=[])=>Array.from({length:8},(_,mask)=>({
  mask,cases:{handoff:{pass:!bad.includes(mask)},control:{pass:!other.includes(mask)}}
}));

test('all strictly smaller failures count, even when a one-step rollback passes',()=>{
  const result=diagnose(three,cases,toy([1,7]));
  assert.deepEqual(result.review[0],{id:'handoff',status:'regression',failures:[1,7],minimal:[1]});
  assert.equal(result.rollback.length,3);
  assert.deepEqual(result.rollback.map(x=>x.remove),[['c'],['b'],['a']]);
});

test('distinguishes recovered, preexisting, masked and stable cases',()=>{
  const result=diagnose(three,cases,toy([3,4],[0,2]));
  assert.ok(result.green);
  assert.deepEqual(result.review.map(r=>r.status),['masked','recovered']);
  assert.deepEqual(result.review[0].minimal,[3,4]);
  assert.deepEqual(result.review[1].minimal,[]);
  assert.deepEqual(result.rollback,[]);
  const broken=diagnose(three,cases,toy([0,1,2,3,4,5,6,7]));
  assert.deepEqual(broken.review.map(r=>r.status),['preexisting','stable']);
  assert.ok(!broken.green);
  assert.deepEqual(broken.rollback,[]);
});

test('propose only the shortest reverts that fix all queries together',()=>{
  const result=diagnose(three,cases,toy([1,3,5,7],[2,3,6,7]));
  assert.deepEqual(result.rollback,[{keep:4,remove:['a','b']}]);
  assert.deepEqual(selected(three,result.rollback[0].keep),['c']);
  assert.throws(()=>diagnose(three,cases,toy([]).slice(1)),/Missing runs/);
  assert.throws(()=>diagnose(three,cases,toy([]).reverse()),/order/);
  assert.throws(()=>diagnose(three,[{id:'other'}],toy([])),/Missing outcome/);
});

test('check all 256 three-edit pass patterns against an independent set oracle',()=>{
  const sets=[[],['a'],['b'],['a','b'],['c'],['a','c'],['b','c'],['a','b','c']];
  for (let word=0; word<256; word++) {
    const bad=sets.map((_,i)=>i).filter(mask=>(word>>mask)&1);
    const minimal=bad.includes(0)?[]:bad.filter(i=>!bad.some(j=>
      i!==j && sets[j].every(name=>sets[i].includes(name))));
    const {review,rollback,green}=diagnose(three,cases,toy(bad));
    assert.deepEqual(review[0].minimal,minimal);
    const ok=sets.map((_,i)=>i).filter(i=>!bad.includes(i));
    assert.equal(green,ok.includes(7));
    const longest=Math.max(...ok.map(i=>sets[i].length));
    assert.deepEqual(rollback.map(r=>r.keep),green?[]:ok.filter(i=>sets[i].length===longest));
  }
});

test('all three-edit rollout decisions match an independent list of 13 schedules for every pass pattern',()=>{
  const schedules=[
    [0,1,3,7],[0,1,5,7],[0,2,3,7],[0,2,6,7],[0,4,5,7],[0,4,6,7],
    [0,1,7],[0,2,7],[0,3,7],[0,4,7],[0,5,7],[0,6,7],[0,7]
  ];
  for (let word=0; word<256; word++) {
    const bad=Array.from({length:8},(_,i)=>i).filter(i=>word & (1<<i));
    const {serial,passing,best}=orders(three,cases,toy(bad));
    const clear=path=>!path.some(mask=>bad.includes(mask));
    const expected=schedules.find(clear);
    assert.equal(serial.length,6);
    assert.equal(passing,schedules.slice(0,6).filter(clear).length);
    assert.equal(best?.width??0,expected?5-expected.length:0);
    assert.equal(best?.steps.length??0,expected?expected.length-1:0);
    for (const plan of best?[...serial,best]:serial) {
      const path=[0];
      for (const ids of plan.steps) {
        const weights=ids.map(id=>({a:1,b:2,c:4})[id]);
        path.push(path.at(-1)+weights.reduce((a,b)=>a+b,0));
      }
      assert.ok(schedules.some(seq=>seq.join()===path.join()));
      const first=path.findIndex(mask=>bad.includes(mask));
      assert.equal(plan.pass,first<0);
      assert.equal(plan.firstFailure?.step??-1,first);
      assert.equal(plan.firstFailure?.mask,path[first]);
    }
  }
});

test('query conflicts, baseline failure, four-edit batches and strict order syntax',()=>{
  const divergent=orders(three,cases,toy([1,2,3],[4,5,6]),'c,a+b');
  assert.equal(divergent.passing,0);
  assert.equal(divergent.best.width,3);
  assert.deepEqual(divergent.chosen.firstFailure,{step:1,mask:4,failed:['control']});
  assert.equal(orders(three,cases,toy([0]),'b,a,c').chosen.firstFailure.step,0);
  assert.deepEqual(orders(three,cases,toy([3],[3]),'b,a,c').chosen.firstFailure.failed,['handoff','control']);
  assert.equal(orders(three,cases,toy([3]),'b,a+c').chosen.pass,true);
  const four=[...three,{id:'d'}];
  const runs=Array.from({length:16},(_,mask)=>({mask,cases:{
    handoff:{pass:[0,3,7,15].includes(mask)},control:{pass:true}
  }}));
  const result=orders(four,cases,runs,'b+a,c,d');
  assert.equal(result.serial.length,24);
  assert.equal(new Set(result.serial.map(p=>p.steps.join())).size,24);
  assert.deepEqual(result.best.steps,[['a','b'],['c'],['d']]);
  assert.equal(result.chosen.pass,true);
  assert.equal(result.best.width,2);
  assert.equal(result.passing,0);
  for (const spec of ['', 'a,a,c','a+b,c,','xa,b,c','a++b,c','a+b','a,b,c,d','a, b,c','a,b,c+']) {
    assert.throws(()=>parseOrder(three,spec),/--order/);
  }
  assert.throws(()=>orders(three,cases,toy([]).reverse()),/order/);
  assert.throws(()=>orders(three,cases,toy([]).slice(0,7)),/Missing runs/);
  assert.throws(()=>orders(three,[{id:'lost'}],toy([])),/Missing outcome/);
});

test('manifest, costs, source paths and replacement conflicts are checked',async()=>{
  assert.doesNotThrow(()=>validatePlan(plan,cases));
  const edit=plan.edits[0];
  const folder=join(root,'cards');
  for (const cards of [[],['../outside.md'],['nul.md'],[3],['hello.md','hello.md']]) {
    assert.throws(()=>validatePlan({...plan,cards},cases));
  }
  for (const inconsistent of [{id:4},{id:'../../'}, {card:'missing.md'},{from:edit.to},{to:'x\ny'}]) {
    assert.throws(()=>validatePlan({...plan,edits:[{...edit,...inconsistent}]},cases));
  }
  assert.throws(()=>validatePlan({...plan,edits:[]},cases));
  assert.throws(()=>validatePlan({...plan,license:''},cases));
  assert.throws(()=>validatePlan({...plan,edits:[edit,edit]},cases));
  assert.throws(()=>validatePlan(plan,[{...cases[0],id:'con'}]),/portable/);
  assert.throws(()=>validatePlan(plan,[{...cases[0],sources:['other.md']}]),/missing/);
  const many=Array.from({length:17},(_,i)=>({...cases[0],id:'c'+i}));
  assert.throws(()=>validatePlan(plan,many),/64 case/);
  await assert.rejects(prepare(folder,{...plan,edits:[edit,{...edit,id:'collision'}]},cases),/same line/);
  await assert.rejects(prepare(folder,{...plan,edits:[{...edit,from:'absent'}]},cases),/exactly one/);
});

test('adjacent edits use original line positions, normalize CRLF, leave unlisted files alone',async()=>{
  await inScratch(async dir=>{
    const file=join(dir,'memo.md');
    await writeFile(file,'旧标题\r\n交接\r\n');
    await writeFile(join(dir,'other.md'),'ignore');
    const p={cards:['memo.md'],license:'CC0-1.0',edits:[
      {id:'title',card:'memo.md',from:'旧标题',to:'交接'},
      {id:'note',card:'memo.md',from:'交接',to:'取件'}
    ]};
    const tests=[{...cases[0],sources:['cards/memo.md']}];
    const {render}=await prepare(dir,p,tests);
    assert.deepEqual(render(3),{'memo.md':'交接\n取件\n'});
    assert.deepEqual(render(0),{'memo.md':'旧标题\n交接\n'});
    assert.throws(()=>render(4));
    assert.equal(await readFile(file,'utf8'),'旧标题\r\n交接\r\n');
    await writeFile(file,'旧标题\n旧标题\n交接\n');
    await assert.rejects(prepare(dir,p,tests),/exactly one/);
    await writeFile(file,Buffer.from([0xfe,0xff]));
    await assert.rejects(prepare(dir,p,tests),/utf-8/i);
  });
});

test('bilingual snapshot links to original receipt outputs and escapes user text',async()=>{
  const page=await exampleMap();
  assert.equal(await readFile(join(root,'example','isolation.html'),'utf8'),page);
  assert.equal((page.match(/\.receipt\.json"/g)||[]).length,8);
  for (const [,path] of page.matchAll(/href="([^#][^"]+\.json)"/g)) {
    assert.ok(await read(join(root,'example',path)));
  }
  const bad='<img src="x">@@grid@@';
  const report=await read(join(root,'example','merged','evidence','results.json'));
  const probe={changes:[],runs:[{mask:0,dir:'merged',...report}],
    cases:[{...cases[0],query:bad}],decision:{green:false,review:[],rollback:[]}};
  const html=renderPage(probe);
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img src=&quot;x&quot;&gt;@@grid@@'));
  assert.ok(!html.includes('<script'));
});

test('real Box and MCP subsets, CLI replay, refusal to overwrite, stale summary detection',async()=>{
  await inScratch(async cwd=>{
    const dir=join(cwd,'edits');
    const run=(...opts)=>call(process.execPath,[join(root,'scripts','isolate.mjs'),...opts,
      join(root,'cards'),join(root,'merge.json'),join(root,'cases.json'),dir],
      {cwd,windowsHide:true,timeout:180000});
    const held=err=>err.code===1 && err.stdout.includes('minimal failures: desk + floor')
      && err.stdout.includes('control: stable') && err.stdout.includes('8 verified receipts');
    await assert.rejects(run(),held);
    const summary=await read(join(dir,'diagnosis.json'));
    assert.deepEqual(summary.decision.rollback,[{keep:1,remove:['floor']},{keep:2,remove:['desk']}]);
    for (const [i,name] of ['base','desk','floor','merged'].entries()) {
      assert.deepEqual(summary.runs[i].pin,await read(join(root,'example',name,'pin.json')));
    }
    await assert.rejects(run(),err=>err.code===2 && err.stderr.includes('EEXIST'));
    await assert.rejects(run('--replay'),held);
    await writeFile(join(dir,'diagnosis.json'),'{}\n');
    await assert.rejects(run('--replay'),err=>err.code===2 && err.stderr.includes('Saved diagnosis differs'));
  });
});

test('a real three-edit release is green with exactly one unsafe intermediate combination',async()=>{
  await inScratch(async cwd=>{
    const dir=join(cwd,'staging');
    const run=(...opts)=>call(process.execPath,[join(root,'scripts','isolate.mjs'),...opts,
      join(root,'cards'),join(root,'staged.json'),join(root,'cases.json'),dir],
      {cwd,windowsHide:true,timeout:240000});
    await assert.rejects(run('--order','desk,index,index'),err=>err.code===2 && /exactly once/.test(err.stderr));
    const {stdout}=await run();
    assert.match(stdout,/16 verified receipts/);
    assert.match(stdout,/handoff: masked/);
    assert.match(stdout,/Final version: PASS/);
    assert.match(stdout,/4\/6 single-edit orders/);
    const result=await read(join(dir,'diagnosis.json'));
    const {decision}=result;
    const page=renderPage(result,{snapshot:true});
    assert.equal(page,await readFile(join(root,'example','orders.html'),'utf8'));
    assert.equal((page.match(/Step 2 fails/g)||[]).length,2);
    assert.equal((page.match(/href="#r3-0"/g)||[]).length,3);
    assert.ok(!page.includes('receiptId') && !page.includes('<script'));
    await assert.rejects(run('--replay','--order','desk,floor,index'),err=>err.code===1 &&
      /HOLD at step 2 \(subset-3\) \| handoff/.test(err.stdout) && /Final version: PASS/.test(err.stdout));
    assert.match((await run('--replay','--order','desk,index,floor')).stdout,/desk,index,floor: PASS/);
    assert.deepEqual(decision.review[0],{id:'handoff',status:'masked',failures:[3],minimal:[3]});
    assert.deepEqual(decision.review[1].failures,[]);
  });
});
