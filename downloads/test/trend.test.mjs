import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
import {encodeRecord,snapshot,MAX_BYTES} from '../relay-releases/scripts/record.mjs';
import {reportFor} from '../relay-releases/scripts/compare.mjs';
import {examples} from '../trend/samples.mjs';
import {prepare,seriesFor,rangeFor,inspectInterval,readSeries,segmentTable,changesTable,maxInputBytes} from '../trend/model.mjs';
import {buildTrend} from '../trend/build.mjs';
import {run} from '../trend/run.mjs';
import {build as original} from '../build.mjs';

const fixtures=await examples();
const data=prepare(fixtures);
const bytes=doc=>new Blob([encodeRecord(doc)]);
const utc=i=>new Date(Date.UTC(2025,0,1,0,i,0)).toISOString();
const make=(i,assets,tag='v1')=>snapshot({owner:'works',sampledAt:utc(i),
  repos:[{slug:'tools',releases:[{version:tag,id:9,pre:false,at:utc(0),assets}]},{slug:'empty',releases:[]}]});
const legacy=doc=>snapshot({...doc,schema:1,repos:doc.repos.map(r=>({slug:r.slug,releases:r.releases.map(v=>
  ({...v,assets:v.assets.map(([name,n])=>[name,n])}))}))});
const code=name=>error=>error.code===name;
const getLines=source=>source.trim().split('\r\n');
const assetPath=name=>fileURLToPath(new URL('../relay-releases/assets/'+name,import.meta.url));
const totals=list=>list.reduce((n,r)=>n+r.delta,0);

test('the five observations include the original two endpoints and visibly explain the drop',()=>{
  const rows=seriesFor(data);
  assert.deepEqual(rows.map(r=>r.all),[99,105,117,108,135]);
  assert.deepEqual(rows.map(r=>r.tools),[91,97,108,96,122]);
  assert.deepEqual(rangeFor(rows),{net:36,appeared:8n,fromZero:15n,continued:45n,decreased:0n,gone:32n,
    intoTools:0n,outOfTools:0n,steps:4,start:0,approximate:0});
  const endpoints=reportFor(fixtures.at(-1),fixtures[0]);
  assert.equal(endpoints.net,36);
  assert.equal(endpoints.split.incoming,51);
  assert.equal(rangeFor(rows,2).net,18);
  assert.equal(rangeFor(rows,3,false).net,26);
  const swaps=inspectInterval(data,3);
  assert.equal(totals(swaps),-9);
  assert.deepEqual(swaps.slice(0,2).map(r=>[r.event,r.key,r.delta,r.before?.id??r.after.id]),
    [['replaced','gone',-32,11],['replaced','appeared',0,17]]);
  assert.equal(totals(swaps.slice(2)),23);
  assert.equal(totals(inspectInterval(data,3,'',false)),-12);
  assert.equal(totals(inspectInterval(data,3,'ink-reader',false)),1);
  assert.equal(rangeFor(seriesFor(data,'note-kit')).net,33);
  assert.equal(rangeFor(seriesFor(data,'ink-reader')).net,3);
  for(const n of [0,-1,1.1,5,NaN])assert.throws(()=>inspectInterval(data,n),code('interval'));
  for(const n of [-1,1.1,4,NaN])assert.throws(()=>rangeFor(rows,n),code('interval'));
  assert.throws(()=>seriesFor(data,'unknown'),code('project'));
});

test('batch sorting, record equivalence and promotion use instants, not order or filename',async()=>{
  const first=structuredClone(fixtures[0]);
  first.sampledAt='2025-02-01T16:00:00+08:00';
  first.repos.reverse();
  first.extra='not public';
  const copy=legacy(first);
  const entries=[...fixtures.slice().reverse(),first,copy];
  const snapshotBefore=structuredClone(entries);
  const collected=prepare(entries);
  assert.deepEqual(entries,snapshotBefore);
  assert.equal(collected.duplicates,2);
  assert.deepEqual(collected.records,data.records);
  assert.deepEqual(prepare(entries.reverse()),collected);
  assert.deepEqual(await readSeries(entries.map(bytes)),collected);
  assert.equal(JSON.stringify(collected).includes('not public'),false);
  const old=prepare([copy,...fixtures.slice(1)]);
  assert.equal(rangeFor(seriesFor(old)).approximate,1);
  assert.equal(rangeFor(seriesFor(old),1).approximate,0);
  assert.match(segmentTable(old,seriesFor(old)),/tag-and-name/u);
});

test('no ambiguous time, scope, malformed instant or partial records are silently accepted',()=>{
  const changed=structuredClone(fixtures[0]);
  changed.repos[0].releases[0].assets[0][2]+=100;
  for(const order of [[changed,fixtures[0]],[fixtures[0],changed]])assert.throws(()=>prepare(order),code('conflict'));
  assert.throws(()=>prepare([fixtures[0],{...legacy(fixtures[1]),sampledAt:fixtures[0].sampledAt}]),code('conflict'));
  assert.throws(()=>prepare([fixtures[0],fixtures[0]]),code('times'));
  const other=snapshot({...fixtures[1],owner:'elsewhere'});
  const subset=snapshot({...fixtures[1],repos:fixtures[1].repos.slice(1)});
  for(const doc of [other,subset])assert.throws(()=>prepare([fixtures[0],doc]),code('scope'));
  for(const bad of [null,{},[],[fixtures[0]],Array(61).fill(fixtures[0])])assert.throws(()=>prepare(bad),code('quantity'));
  for(const doc of [null,{}, {...changed,sampledAt:'2025-02-30T00:00:00Z'}, {...changed,totals:{}}])
    assert.throws(()=>prepare([fixtures[0],doc]),e=>e.code==='malformed'&&e.position===2);
});

test('preflight limits total bytes before reads and each record is rechecked on arrival',async()=>{
  let reads=0;
  const big={size:MAX_BYTES,arrayBuffer(){reads++;throw Error('no read expected');}};
  const good=bytes(fixtures[0]);
  await assert.rejects(readSeries([good]),code('quantity'));
  await assert.rejects(readSeries([good,{size:MAX_BYTES+1}]),code('size'));
  await assert.rejects(readSeries([good,{size:0}]),code('size'));
  await assert.rejects(readSeries(Array(1+maxInputBytes/MAX_BYTES).fill(big)),code('totalSize'));
  assert.equal(reads,0);
  for(const invalid of [{size:5,async arrayBuffer(){return new ArrayBuffer(2);}},big])
    await assert.rejects(readSeries([good,invalid]),e=>e.code==='unreadable'&&e.position===2);
  for(const invalid of [new Blob(['not a record']),new Blob([new Uint8Array([0xfe,0xff])])])
    await assert.rejects(readSeries([good,invalid]),code('malformed'));
  const many=make(0,Array.from({length:1500},(_,i)=>['item'+i,0,i+1]));
  assert.throws(()=>prepare(Array.from({length:54},(_,i)=>({...many,sampledAt:utc(i)}))),code('entries'));
});

test('renames may shift file category without creating new downloads',()=>{
  const first=make(0,[['old.zip',17,4],['attestation.spdx.json',2,5],['kept.txt',5,6],['first.zip',2,7]]);
  const second=make(1,[['old.sig',17,4],['file.zip',3,5],['kept.txt',2,6],['second.zip',2,7]]);
  const set=prepare([first,second]);
  const rows=seriesFor(set);
  const tools=rangeFor(rows,0,false),all=rangeFor(rows);
  assert.deepEqual([tools.net,tools.appeared,tools.intoTools,tools.outOfTools,tools.decreased],[-17,0n,3n,17n,3n]);
  assert.deepEqual([all.net,all.continued,all.fromZero,all.decreased],[-2,1n,0n,3n]);
  const changes=inspectInterval(set,1,'tools',false);
  assert.deepEqual(changes.map(r=>r.key),['outOfTools','intoTools','decreased','renamed']);
  assert.equal(totals(changes),-17);
  assert.equal(rangeFor(seriesFor(set,'empty')).net,0);
  assert.equal(inspectInterval(set,1,'empty').length,0);
  assert.equal(getLines(changesTable(set,1,'empty')).length,1);
  const before=make(0,[['a.zip',8,1],['b.zip',3,2]]);
  const after=make(1,[['a.zip',3,2],['b.zip',8,1]]);
  assert.deepEqual(inspectInterval(prepare([before,after]),1).map(r=>r.key),['renamed','renamed']);
});

test('untrusted names export as data and negative deltas stay numeric',()=>{
  const a=make(0,[['\u200b=2+3',19,1],['a,b"c',0,2]],'＝SUM()');
  const b=make(1,[[' @name',2,1],['a,b"c',5,2]],'＝SUM()');
  const set=prepare([a,b]),csv=changesTable(set,1);
  assert.ok(csv.startsWith('\ufeff'));
  for(const value of ['\u200b=2+3',' @name','＝SUM()'])assert.ok(csv.includes('"'+String.fromCharCode(39)+value+'"'));
  assert.match(csv,/"a,b""c"/u);
  assert.match(csv,/"-17"/u);
  assert.match(csv,/"asset-id"/u);
  assert.doesNotMatch(csv,/clones|private/u);
  const segments=segmentTable(data,seriesFor(data),{start:2,include:false});
  assert.equal(getLines(segments).length,3);
  assert.ok(getLines(segments)[1].endsWith('"108","96","-12","0","9","11","0","32","0","0"'));
});

test('gross counters can exceed a safe integer without losing the net change',()=>{
  const n=Number.MAX_SAFE_INTEGER;
  const records=[0,n,0,2].map((count,i)=>make(i,[['x',count,1]]));
  const result=rangeFor(seriesFor(prepare(records)));
  assert.deepEqual([result.net,result.decreased,result.fromZero],[2,BigInt(n),BigInt(n)+2n]);
});

test('property check against endpoints for mixed IDs, replacements, new tags, drops and names',()=>{
  let seed=9071;
  const n=k=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%k;};
  for(let trial=0;trial<28;trial++){
    const entries=[];
    for(let i=0;i<7;i++){
      const files=[];
      for(let j=0;j<11;j++){
        if(n(7)===0)continue;
        const name=['a','b'][n(2)]+j+(n(5)?'.zip':'.sha256');
        files.push([name,n(30),j+1+20*(n(6)===0)]);
      }
      const r=make(i,files,'v'+n(3));
      entries.push(n(9)===0?legacy(r):r);
    }
    const set=prepare(entries.reverse()),series=seriesFor(set);
    for(const include of [true,false]){
      const field=include?'all':'tools';
      for(let i=1;i<series.length;i++){
        const expected=series[i][field]-series[i-1][field];
        assert.equal(totals(inspectInterval(set,i,'',include)),expected);
        assert.equal(rangeFor(series,i-1,include).net,series.at(-1)[field]-series[i-1][field]);
      }
    }
  }
});

test('offline CLI reads real snapshot files, handles selection and rejects invalid combinations',async()=>{
  const paths=[assetPath('after.json'),assetPath('before.json')];
  assert.match(await run(paths),/99 → 135/u);
  assert.match(await run(['--sample','--lang','en','--tools','--repo','ink-reader']),/11 → 13 · Net \+2/u);
  assert.match(await run(['--sample','--format','changes','--step','3']),/"replaced","gone"/u);
  assert.equal(getLines(await run(['--sample','--format','intervals'])).length,5);
  for(const args of [[],['--sample',...paths],['--tools','--tools',...paths],['--repo','unknown',...paths],
    ['--live'],['--format','changes','--step','0',...paths],['--step','1',...paths],['--format','unknown',...paths],
    ['--sample','--lang','it'],[paths[0],assetPath('page.html')],['--sample','--format','changes','--step','9']])
    await assert.rejects(run(args));
});
test('single file viewer uses fixed samples, no remote resources, a strict CSP and an offline archive',async()=>{
  const a=await buildTrend(),b=await buildTrend();
  assert.equal(a.html,b.html);
  assert.ok(a.zip.equals(b.zip));
  assert.equal(a.pack.size,5);
  assert.equal(a.zip.readUInt32LE(0),0x04034b50);
  assert.equal(a.zip.readUInt16LE(a.zip.length-12),5);
  for(const [file,bytes] of a.pack){
    assert.match(file,/^snapshot-[1-5]-2025-02-\d\d\.json$/u);
    assert.equal(JSON.parse(bytes).owner,'demo-workshop');
  }
  assert.match(a.html,/connect-src 'none'/u);
  assert.doesNotMatch(a.html,/fetch\(|https:\/\/api.github.com|\.innerHTML|localStorage|<\/?iframe|<script [^>]*src|@@[A-Z_]+@@/iu);
  for(const tag of ['style','script']){
    const body=a.html.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
    assert.ok(a.html.includes(tag+"-src 'sha256-"+createHash('sha256').update(body).digest('base64')+"'"));
    if(tag==='script')new Script(body);
  }
  const ids=[...a.html.matchAll(/\sid="([\w-]+)"/gu)].map(match=>match[1]);
  assert.equal(ids.length,new Set(ids).size);
  const code=await readFile(new URL('../trend/client.js',import.meta.url),'utf8');
  for(const [,name]of code.matchAll(/\$\('([\w-]+)'\)/gu))assert.ok(ids.includes(name),name);
});

test('only the hosted counter links into the trend viewer',async()=>{
  const {site}=await original();
  assert.ok(site.get('index.html').includes('href="./trend/"'));
  assert.ok(!site.get('Downloads.html').includes('href="./trend/"'));
  assert.ok(!site.get('SHA256SUMS-0.1.0.txt').includes('index.html'));
  for(const folder of ['../../.github/','../'])for(const file of ['README.md','README.en.md']){
    const text=await readFile(new URL(folder+file,import.meta.url),'utf8');
    assert.ok(text.includes('https://cjy-cwj.github.io/deskrelay-skills/downloads/trend/'));
    assert.ok(text.includes('trend/README.md'));
  }
});
