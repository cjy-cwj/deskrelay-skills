import {test} from 'node:test';
import assert from 'node:assert/strict';
import {faceRows,paperCode} from '../kit/card.mjs';
import {validateDraft} from '../kit/card-draft.mjs';
import {countReturns,countFiles,countNotes,collectMessage,mostMissed} from '../kit/batch.mjs';
import {packetBytes,checksum} from '../kit/store-zip.mjs';

const bank=[
  {question:'Pick one (prompt-371)',options:['first','second'],kind:'single',answer:'B'},
  {question:'Pick several',options:['foo','bar','baz'],kind:'multiple',answer:'AC'},
  {question:'Long input',options:[],kind:'text',answer:'answer-642',explanation:'secret-861'}
];
const faces=faceRows(bank),code=paperCode(faces,checksum);
const tools={validateDraft,evaluateBank(qs,answers){
  return {rows:qs.map((q,i)=>({number:i+1,status:!answers[i]?'skip':q.answer===answers[i]?'correct':'wrong'}))};
}};
const full=['B','AC','answer-642'],miss=['B','B',null];
const bytes=raw=>new TextEncoder().encode(raw);
function file(id,values=full,other={}){
  const name='responses-'+code+'-'+id.toString(16).padStart(12,'0')+(other.suffix??'')+'.json';
  const raw=bytes(JSON.stringify(values));
  return {name,size:raw.length,arrayBuffer:async()=>raw.buffer,...other};
}
const run=(items,progress)=>countReturns(items,bank,faces,code,tools,progress);
const report=()=>run([file(1),file(2,miss),file(3,['B','AB','input-731']),file(2,miss,{suffix:' (1)'})]);

test('one export counts once. The response denominator includes unanswered questions',async()=>{
  const value=await report();
  assert.equal(value.included,3);
  assert.equal(value.excluded,1);
  assert.deepEqual(value.counts,{included:3,copy:1});
  assert.deepEqual(value.totals,{correct:5,wrong:3,skip:1});
  assert.deepEqual(value.rows,[
    {number:1,correct:3,wrong:0,skip:0},{number:2,correct:1,wrong:2,skip:0},
    {number:3,correct:1,wrong:1,skip:1}]);
  assert.deepEqual(value.slips.map(r=>r.status),['included','included','included','copy']);
  assert.match(collectMessage(value),/选中 4 份，计入 3 份/u);
  assert.match(countNotes(value),/副本 1 份/u);
  assert.equal(mostMissed(value.rows,'wrong'),'第 2 题（2 份）');
  assert.equal(mostMissed(value.rows,'skip'),'第 3 题（1 份）');
});

test('identical answers under distinct export numbers count separately, including empty cards',async()=>{
  const v=await run([file(1),file(2),file(3,[null,null,null])]);
  assert.equal(v.included,3);
  assert.equal(v.totals.correct,6);
  assert.equal(v.totals.skip,3);
  assert.equal(mostMissed(v.rows,'skip'),'第 1、2、3 题（各 1 份）');
  assert.equal(mostMissed(v.rows,'wrong'),'无');
});
test('normalized copies do not suppress the unnumbered original when selected first',async()=>{
  const v=await run([file(3,['b','CA','answer-642 '],{suffix:' (1)'}),file(3),file(3,full,{suffix:'(2)'})]);
  assert.equal(v.included,1);
  assert.deepEqual(v.slips.map(r=>r.status),['copy','included','copy']);
  assert.deepEqual(v.totals,{correct:3,wrong:0,skip:0});
});
test('Windows and Chinese-style save suffixes match without widening the paper code',async()=>{
  const v=await run([file(1,full,{suffix:'　（１２）'}),file(1,full,{suffix:'(２)'}),
    file(1),file(2,miss,{suffix:'（１）'}),file(3,miss,{suffix:'（tmp）'})]);
  assert.deepEqual(v.slips.map(r=>r.status),['copy','copy','included','included','name']);
  assert.deepEqual(v.totals,{correct:4,wrong:1,skip:1});
});
test('a second selection starts from zero and an example never labels real exports',async()=>{
  const first=await report(),next=await run([file(2,miss)]);
  assert.equal(first.included,3);
  assert.equal(next.included,1);
  assert.match(countFiles(first,true).get('summary.html'),/示例/u);
  for(const data of countFiles(next).values())assert.ok(!data.includes('示例'));
  assert.deepEqual(next.totals,{correct:1,wrong:1,skip:1});
});
test('all valid conflicting copies are excluded independently of input order',async()=>{
  const set=[file(1),file(2,miss),file(1,full,{suffix:' (1)'}),file(1,miss,{suffix:' (2)'})];
  for(const inputs of [set,set.toReversed()]){
    const v=await run(inputs);
    assert.equal(v.included,1);
    assert.equal(v.excluded,3);
    assert.equal(v.counts.conflict,3);
    assert.deepEqual(v.totals,{correct:1,wrong:1,skip:1});
  }
});
test('unknown, oversized and mismatched files are rejected without reading their contents',async()=>{
  let reads=0;
  const fail=async()=>{reads++;throw Error('unexpected read');};
  const otherCode=code==='AAAAAAAA'?'BBBBBBBB':'AAAAAAAA';
  const v=await run([file(1,full,{name:'private-name.json',arrayBuffer:fail}),
    file(2,full,{name:file(2).name.replace(code,otherCode),arrayBuffer:fail}),
    file(3,full,{size:0,arrayBuffer:fail}),file(4,full,{size:1048577,arrayBuffer:fail}),
    file(5,full,{name:'responses-'+code+'.json',arrayBuffer:fail}),file(6)]);
  assert.deepEqual(v.counts,{name:2,other:1,size:2,included:1});
  assert.equal(reads,0);
});
test('bad UTF-8, a failed read, changed size and malformed responses leave valid cards usable',async()=>{
  const progress=[];
  const v=await run([file(1,full,{size:1,arrayBuffer:async()=>new Uint8Array([255])}),
    file(2,full,{arrayBuffer:async()=>{throw Error('private-source-42');}}),
    file(3,full,{size:1}),file(4,[1]),file(5,['A','DD',null]),file(6,['B','AC','x'.repeat(261)]),file(7)],
    (index,total)=>progress.push([index,total]));
  assert.deepEqual(v.counts,{read:3,format:3,included:1});
  assert.deepEqual(progress,Array.from({length:8},(_,i)=>[i,7]));
  assert.ok(!JSON.stringify(v).includes('private-source-42'));
});
test('empty and excessive batches stop before reads, and cancellation stops a stale job',async()=>{
  const huge=file(1,full,{size:1048576,arrayBuffer:async()=>{throw Error('first read');}});
  await assert.rejects(run([]),/100/u);
  await assert.rejects(run(Array(101).fill(file(1))),/100/u);
  await assert.rejects(run(Array(17).fill(huge)),/16 MiB/u);
  let reads=0;
  const slow=file(2,full,{arrayBuffer:async()=>{reads++;return file(2).arrayBuffer();}});
  await assert.rejects(run([slow,slow],i=>{if(i===1)throw Error('cancelled');}),/cancelled/u);
  assert.equal(reads,1);
});
test('only summary counts enter the HTML, CSV and ZIP. The example is marked in each file',async()=>{
  const v=await report(),result=countFiles(v);
  assert.deepEqual([...result.keys()],['summary.html','by-question.csv']);
  const html=result.get('summary.html'),csv=result.get('by-question.csv');
  assert.ok(csv.startsWith('\ufeff题号,计入份数,答对,答错,未答,答对占比'));
  assert.ok(csv.endsWith('\r\n1,3,3,0,0,100.0%\r\n2,3,1,2,0,33.3%\r\n3,3,1,1,1,33.3%\r\n'));
  assert.match(html,/default-src 'none'/u);
  assert.doesNotMatch(html,/<script|<img|<a |https:|<form|localStorage|fetch\(/iu);
  for(const text of [JSON.stringify(v),html,csv,new TextDecoder().decode(packetBytes(result))]){
    assert.doesNotMatch(text,/prompt-371|secret-861|input-731|answer-642|responses-|000000000002/u);
  }
  assert.throws(()=>packetBytes(new Map([...result,['questions.json','private key']])),/清单/u);
  for(const text of countFiles(v,true).values())assert.ok(text.includes('示例'));
});
test('zero usable responses never produce a misleading report full of zeroes',async()=>{
  const none=await run([file(1,['A']),file(2,['Z','B',null])]);
  assert.equal(none.included,0);
  assert.throws(()=>countFiles(none),/格式/u);
  const real=await report();
  for(const bad of [{code:'<script>'},{excluded:0},{counts:{other:'a'}},{rows:[{number:1,correct:-1,wrong:4,skip:0}]}])
    assert.throws(()=>countFiles({...real,...bad}),/无效/u);
});
test('100 files with 600 answers each keep one row for every question in input order',async()=>{
  const qs=Array.from({length:600},(_,i)=>({...bank[0],question:'Private question '+i}));
  const layout=faceRows(qs),key=paperCode(layout,checksum);
  const cards=Array.from({length:100},(_,i)=>{
    const f=file(i,Array(600).fill(i%2?'B':null));
    f.name=f.name.replace(code,key);
    return f;
  });
  const v=await countReturns(cards,qs,layout,key,tools);
  assert.deepEqual(v.totals,{correct:30000,wrong:0,skip:30000});
  assert.equal(v.rows.length,600);
  assert.equal(v.rows[599].number,600);
  assert.match(mostMissed(v.rows,'skip'),/等 600 题/u);
  const output=countFiles(v);
  assert.equal(output.get('by-question.csv').trim().split('\n').length,601);
  assert.ok(!output.get('summary.html').includes('Private question'));
});
