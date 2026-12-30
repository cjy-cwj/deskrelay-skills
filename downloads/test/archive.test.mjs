import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {archive} from '../../scripts/zip.mjs';
import {snapshot,encodeRecord,MAX_BYTES} from '../relay-releases/scripts/record.mjs';
import {zipAllowance,unpackSnapshots} from '../trend/archive.mjs';
import {prepare,readSeries,seriesFor,historyBytes,maxInputBytes} from '../trend/model.mjs';
import {buildTrend} from '../trend/build.mjs';
import {run} from '../trend/run.mjs';
import {examples} from '../trend/samples.mjs';

const fixture=prepare(await examples());
const {zip,pack}=await buildTrend();
const bundle=(body=zip,name='example.zip')=>new File([body],name);
const loose=record=>new File([encodeRecord(record)],'record.json');
const code=expected=>error=>error.code===expected;
const utc=i=>new Date(Date.UTC(2025,0,1,0,0,0,i)).toISOString();
const doc=(i,n=i,schema=2)=>snapshot({schema,owner:'desk-demo',sampledAt:utc(i),
  repos:[{slug:'one',releases:[{version:'v1',id:11,pre:false,at:utc(0),
    assets:[schema===2?['one.zip',n,15]:['one.zip',n]]}]}]});
const data=(length=2)=>Array.from({length},(_,i)=>doc(i));
const standard=rows=>archive(new Map(rows.map((r,i)=>['downloads-'+String(i).padStart(17,'0')+'.json',encodeRecord(r)])));

test('example ZIP and timestamped bundles give the same results as loose JSON',async()=>{
  assert.deepEqual(await readSeries([bundle()]),fixture);
  assert.deepEqual(await readSeries([bundle(standard([...fixture.records].reverse()),'my copy.ZIP')]),fixture);
  const wrapped=Buffer.concat([Buffer.alloc(23),zip,Buffer.alloc(10)]);
  assert.deepEqual(unpackSnapshots(wrapped.subarray(23,23+zip.length)).map(b=>b.toString()),[...pack.values()]);
});

test('retained observations round-trip with portable names, millisecond times and both schemas',async()=>{
  const raw=[doc(3,4,1),doc(2,3),doc(2,3,1),doc(1,0,1)];
  raw[0].sampledAt='2024-12-31T19:00:00.003-05:00';
  raw[1].extra='ignore-this';
  raw[1].repos[0].path='ignore-this';
  const bytes=historyBytes({records:raw});
  const saved=await readSeries([bundle(bytes)]);
  assert.equal(saved.duplicates,0);
  assert.deepEqual(saved.records,[doc(1,0,1),doc(2,3),doc(3,4,1)]);
  assert.deepEqual(seriesFor(saved).map(r=>r.all),[0,3,4]);
  assert.ok(!Buffer.from(bytes).includes('ignore-this'));
  const entries=new Map(saved.records.map((r,i)=>['snapshot-0'+(i+1)+'-2025-01-01.json',encodeRecord(r)]));
  assert.deepEqual(Buffer.from(bytes),archive(entries));
  assert.deepEqual(historyBytes(saved),bytes);
});

test('extend one archive with new JSON files in any order, merging exact overlaps',async()=>{
  const items=data(6),old=bundle(historyBytes(prepare(items.slice(0,4))));
  const next=await readSeries([loose(items[5]),old,loose(items[3]),loose(items[4])]);
  assert.equal(next.duplicates,1);
  assert.deepEqual(next.records,items);
  assert.deepEqual(await readSeries([bundle(historyBytes(next))]),prepare(items));
  await assert.rejects(readSeries([old,loose(doc(1,9))]),code('conflict'));
  await assert.rejects(readSeries([old,loose(fixture.records[0])]),code('scope'));
  await assert.rejects(readSeries([old,bundle()]),code('multiple'));
});

test('check declared sizes, combined budgets and observation counts before reading extra JSON',async()=>{
  let reads=0;
  const mock=(name,size)=>({name,size,arrayBuffer(){reads++;throw Error('unexpected read');}});
  const fake=mock('first.zip',zip.length),large=mock('extra.json',MAX_BYTES);
  await assert.rejects(readSeries([mock('a.zip',0)]),code('archive'));
  await assert.rejects(readSeries([mock('a.zip',maxInputBytes+zipAllowance+1)]),code('totalSize'));
  await assert.rejects(readSeries([large,mock('a.zip',maxInputBytes+zipAllowance)]),code('totalSize'));
  await assert.rejects(readSeries([fake,fake]),code('multiple'));
  await assert.rejects(readSeries([fake,...Array(59).fill(large)]),code('quantity'));
  const full=historyBytes(prepare(data(60)));
  assert.equal((await readSeries([bundle(full)])).records.length,60);
  await assert.rejects(readSeries([bundle(full),large]),code('quantity'));
  await assert.rejects(readSeries([bundle(),...Array(6).fill(large)]),code('totalSize'));
  assert.equal(reads,0);
  await assert.rejects(readSeries([fake]),code('unreadable'));
  await assert.rejects(readSeries([{name:'a.zip',size:zip.length+1,arrayBuffer:()=>zip}]),code('unreadable'));
});

test('ZIP records enforce individual and aggregate snapshot limits before decoding',async()=>{
  const make=(n,len)=>archive(new Map(Array.from({length:n},(_,i)=>
    ['snapshot-'+String(i+1).padStart(2,'0')+'-2025-01-01.json',Buffer.alloc(len)])));
  for(const [n,len,reason] of [[2,0,'size'],[2,MAX_BYTES+1,'size'],[61,1,'quantity'],[7,MAX_BYTES,'totalSize']]){
    assert.throws(()=>unpackSnapshots(make(n,len)),code(reason));
  }
});

test('the asset entry limit spans the ZIP and extra JSON even when observations repeat',async()=>{
  const items=Array.from({length:16000},(_,i)=>[i+'.zip',1,i+1]);
  const large=doc(0);
  large.repos[0].releases[0].assets=items;
  const first=snapshot(large);
  const saved=bundle(standard([first,{...first,sampledAt:utc(1)},first,first]));
  const another=loose(first);
  assert.equal((await readSeries([saved,another])).duplicates,3);
  await assert.rejects(readSeries([saved,another,loose(doc(2))]),code('entries'));
});

test('reject noncanonical layout, damaged payloads, extra bytes and truncated directories',async()=>{
  const dir=zip.readUInt32LE(zip.length-6),name=zip.readUInt16LE(26),second=30+name+zip.readUInt32LE(18);
  const invalid=[zip.subarray(0,21),zip.subarray(0,-1),zip.subarray(0,dir),Buffer.concat([zip,Buffer.from('x')])];
  for(const pos of [0,4,6,8,14,18,22,26,28,30,30+name,second,dir,dir+8,dir+16,dir+42,dir+46,zip.length-12,zip.length-6,zip.length-1]){
    const bad=Buffer.from(zip);
    bad[pos]^=1;
    invalid.push(bad);
  }
  const duplicate=Buffer.from(zip);
  zip.copy(duplicate,second+30,30,30+name);
  invalid.push(duplicate);
  for(const bytes of invalid)await assert.rejects(readSeries([bundle(bytes)]),code('archive'));
});

test('only flat DeskRelay record names are accepted and each JSON still passes full validation',async()=>{
  const entries=[...pack];
  for(const name of ['notes.txt','images/record.json','snapshot-1-2025-02-01.zip','other.json']){
    const changed=archive(new Map([[name,entries[0][1]],...entries.slice(1)]));
    await assert.rejects(readSeries([bundle(changed)]),code('archive'));
  }
  for(const body of ['{}',Buffer.from([0xff]),'{"kind":"github-release-downloads"}']){
    const bad=archive(new Map([[entries[0][0],body],...entries.slice(1)]));
    await assert.rejects(readSeries([bundle(bad)]),e=>e.code==='malformed'&&e.position===1);
  }
  await assert.rejects(readSeries([bundle(standard([doc(0),doc(0)]))]),code('times'));
  await assert.rejects(readSeries([bundle(standard([doc(0),doc(0,3)]))]),code('conflict'));
  await assert.rejects(readSeries([bundle(standard([doc(0),fixture.records[0]]))]),code('scope'));
});

test('local CLI accepts one ZIP with optional JSON and agrees with unpacked files for each output',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'deskrelay-trend-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const path=join(dir,'History copy.ZIP');
  await writeFile(path,zip);
  const paths=[];
  for(const [name,body] of pack){
    paths.push(join(dir,name));
    await writeFile(paths.at(-1),body);
  }
  for(const args of [[],['--tools','--lang','en'],['--repo','note-kit','--format','intervals'],
    ['--format','changes','--step','3'],['--tools','--format','changes']]){
    assert.equal(await run([...args,path]),await run([...args,...paths]));
  }
  assert.match(await run([paths[0],path,'--lang','en']),/Duplicate snapshots merged 1/u);
  await assert.rejects(run([path,path]),code('multiple'));
  await assert.rejects(run(['--sample',path]));
  await assert.rejects(run([dir]));
  await writeFile(path,'not a bundle');
  await assert.rejects(run([path]),code('archive'));
});
