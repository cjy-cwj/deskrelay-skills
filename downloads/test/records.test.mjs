import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {MAX_BYTES,repoName,scope,snapshot,validated,decodeRecord,encodeRecord,assetType,instant} from '../relay-releases/scripts/record.mjs';
import {reportFor,summaryTable,detailTable} from '../relay-releases/scripts/compare.mjs';

const old='2025-03-01T00:00:00Z',now='2025-03-02T00:00:00Z';
const snap=(assets,sampledAt=now,extra={})=>snapshot({owner:'examples',sampledAt,repos:[
  {slug:'beta',releases:[{version:'v2',id:91,pre:false,at:old,assets,...extra}]},
  {slug:'alpha',releases:[]}
]});
const fixture=name=>decodeRecord(readFileSync(new URL('../relay-releases/assets/'+name+'.json',import.meta.url)));
const tweak=(op)=>{const t=snap([['x',1,11]]);op(t,t.repos[1].releases[0]);return t;};
const legacy=record=>snapshot({...record,schema:1,repos:record.repos.map(r=>({...r,releases:r.releases.map(s=>({...s,assets:s.assets.map(a=>a.slice(0,2))}))}))});

test('only validated public repository names can reach the fixed origin',()=>{
  assert.deepEqual(repoName(' A-B/.github '),{owner:'a-b',slug:'.github'});
  for(const s of ['/a','a/','a/..','a/.','a/b/c','user/repo?token','a/%2F','a/hi#1','a/hi\\b','a/ a','a/中文','user:abc/site','https://github.com/a/b','-a/ok','a--b/ok','x'.repeat(40)+'/a','x/'+'a'.repeat(101)])
    assert.throws(()=>repoName(s));
  assert.deepEqual(scope(['Demo/b','demo/a']),{owner:'demo',slugs:['a','b']});
  for(const a of [[],['a/b','B/a'],['a/b','A/B'],Array.from({length:9},(_,i)=>'a/r'+i)])assert.throws(()=>scope(a));
});

test('invalid dates, reversed order and cross-account comparisons fail closed',()=>{
  assert.equal(instant('2024-02-29T08:00:00+08:00'),instant('2024-02-29T00:00:00Z'));
  for(const s of ['2025-02-29T00:00:00Z','2025-04-31T00:00:00Z','2025-03-01','2025-01-01T24:01:00Z','2025-01-01T01:00:00+14:01',null])assert.throws(()=>instant(s));
  const a=snap([],old), b=snap([]);
  assert.throws(()=>reportFor(a,b),/早于/u);
  assert.throws(()=>reportFor(a,{...a,sampledAt:'2025-03-01T08:00:00+08:00'}),/早于/u);
  assert.throws(()=>reportFor(b,{...a,owner:'other'}),/账号/u);
  assert.throws(()=>reportFor(b,snapshot({...a,repos:[a.repos[1]]})),/仓库/u);
  assert.throws(()=>snap([],old,{at:now}),/晚于/u);
});

test('schema and totals protect against accidental truncation, not forgery',()=>{
  for(const edit of [
    r=>delete r.schema,r=>r.schema=9,r=>r.kind='sample',r=>r.owner=42,r=>r.repos.pop(),
    r=>r.totals.files=99,r=>r.totals.downloads=4,r=>delete r.totals.auxiliary,
    (r,t)=>delete t.id,(r,t)=>t.id=-1,(r,t)=>delete t.pre,(r,t)=>t.pre='false',(r,t)=>delete t.at,
    (r,t)=>t.assets[0]=['x',1],(r,t)=>t.assets[0][2]=0,(r,t)=>t.assets[0][2]=1.1,
    (r,t)=>t.assets[0][0]='\u202eexe',(r,t)=>t.assets[0][0]='\ud800',(r,t)=>t.version=' ',
    (r,t)=>t.assets[0][1]='1',(r,t)=>t.assets[0][1]=null
  ])assert.throws(()=>validated(tweak(edit)));
  assert.throws(()=>snap([['sum',Number.MAX_SAFE_INTEGER,1],['next',1,2]]),/精确/u);
  assert.throws(()=>snap([['x',-1,1]]));
  assert.throws(()=>snap([['x',0,1],['x',2,2]]),/文件名重复/u);
  assert.throws(()=>snap([['x',0,1],['y',2,1]]),/附件 ID 重复/u);
  assert.throws(()=>snapshot(tweak((r,t)=>r.repos[1].releases.push({...t,id:5}))),/标签重复/u);
  assert.throws(()=>snapshot(tweak((r,t)=>r.repos[1].releases.push({...t,version:'v1'}))),/发布 ID 重复/u);
  assert.throws(()=>snapshot(tweak((r,t)=>r.repos[1].releases.push({...t,id:5,version:'v1'}))),/附件 ID 重复/u);
});

test('only release data survives a round trip, including empty repositories and zero files',()=>{
  const raw=tweak((r,t)=>{r.notes='private-marker';t.body='private-marker';r.repos[0].visitors=10;r.repos[1].token='private-marker';});
  const exported=encodeRecord(raw);
  assert.doesNotMatch(exported,/private-marker|token|visitors|clones|credentials/u);
  const roundTrip=decodeRecord(Buffer.from('\ufeff'+exported));
  assert.deepEqual(roundTrip,snap([['x',1,11]]));
  assert.deepEqual(snap([]).totals,{versions:1,files:0,downloads:0,auxiliary:0});
  for(const b of [null,new Uint8Array(),Buffer.from([0xff]),Buffer.from('{}'),new Uint8Array(MAX_BYTES+1)])assert.throws(()=>decodeRecord(b));
  const huge=snap(Array.from({length:9000},(_,i)=>['z'.repeat(244)+i,1,i+1]));
  assert.throws(()=>encodeRecord(huge),/2 MiB/u);
});

test('auxiliary rules preserve ordinary files and are explicit about metadata',()=>{
  for(const s of ['build.zip','guide.html','sources.zip','some.json','SHA256-tool.zip','report.md','source.json','logo.svg','checksummer.exe'])assert.equal(assetType(s),'file',s);
  for(const s of ['SHA256SUMS-0.1.txt','CHECKSUM','MD5SUMS','x.zip.asc','file.sha256.txt','build.sigstore.json','download.sha1','app.minisig'])assert.equal(assetType(s),'check',s);
  for(const s of ['sources.json','project.cdx.json','app.spdx.json','sbom.json','log.intoto.jsonl'])assert.equal(assetType(s),'manifest',s);
});

test('synthetic fixtures reconcile repository, file, checksum, prerelease and change counts',()=>{
  const r=reportFor(fixture('after'),fixture('before'));
  assert.deepEqual(r.stats,{versions:3,files:8,downloads:135,primary:122,checks:11,manifests:2,preVersions:1,preDownloads:15});
  assert.equal(r.was.downloads,99);
  assert.equal(r.net,36);
  assert.deepEqual(r.split,{incoming:51,outgoing:32,counters:17,matched:4,renamed:1,replaced:1,drops:0});
  assert.deepEqual(r.repos.map(x=>[x.slug,x.was.downloads,x.stats.downloads]),[['ink-reader',12,15],['note-kit',87,120]]);
  assert.equal(r.rows.reduce((n,x)=>n+x.net,0),r.net);
});

test('replacement is not a negative counter increment, even with the same tag and name',()=>{
  const result=reportFor(snap([['app.zip',30,2]]),snap([['app.zip',500,1]],old));
  assert.equal(result.net,-470);
  assert.equal(result.rows[0].event,'replaced');
  assert.equal(result.rows[0].change,null);
  assert.equal(result.split.incoming,30);
  assert.equal(result.split.outgoing,500);
  assert.equal(result.split.drops,0);
  assert.equal(result.split.matched,0);
});

test('matching by ID takes precedence over a name swap and a tag rename',()=>{
  const a=snap([['a',3,1],['b',5,2]],old);
  const b=snap([['a',6,2],['b',3,1]]);
  const r=reportFor(b,a);
  assert.equal(r.split.renamed,2);
  assert.equal(r.split.replaced,0);
  assert.deepEqual(r.rows.map(x=>x.change),[1,0]);
  const other=reportFor(snap([['a',4,1],['b',5,2]],now,{version:'fixed'}),a);
  assert.equal(other.split.renamed,2);
  assert.equal(other.net,1);
  const extra=reportFor(snap([['a',7,3],['b',3,1]]),a);
  assert.deepEqual(extra.rows.map(x=>x.event),['added','moved','removed']);
});

test('drops and classification changes are visible even when net totals cancel',()=>{
  const r=reportFor(snap([['a.asc',3,1],['b',5,2]]),snap([['a',5,1],['b',3,2]],old));
  assert.equal(r.net,0);assert.equal(r.split.drops,1);
  assert.equal(r.rows[0].event,'moved');assert.equal(r.rows[0].change,null);
  assert.equal(r.was.primary,8);assert.equal(r.stats.primary,5);
  const d=reportFor(snap([['x',0,1]]),snap([['x',3,1]],old));
  assert.equal(d.rows[0].event,'decreased');
  assert.equal(d.rows[0].change,null);
});

test('zero to absent, absent to zero and a first observation are three separate cases',()=>{
  const r=reportFor(snap([['new',0,2]]),snap([['old',0,1]],old));
  assert.deepEqual(r.rows.map(x=>[x.event,x.before?.n,x.after?.n]),[['added',undefined,0],['removed',0,undefined]]);
  const first=reportFor(snap([['x',0,1]]));
  assert.equal(first.net,null);assert.equal(first.rows[0].net,null);
  assert.equal(first.rows[0].event,'now');
  assert.equal(first.rows[0].change,null);
  assert.equal(first.repos[0].stats.files,0);
});

test('legacy imports are matched by exact tag and filename with no ID growth claims',()=>{
  const a=legacy(snap([['pack',20,1],['extra.minisig',1,2]],old));
  assert.equal(a.totals.auxiliary,0);
  const r=reportFor(snap([['pack',5,3],['extra.minisig',1,2]]),a);
  assert.equal(r.legacy,true);assert.equal(r.split.replaced,0);assert.equal(r.split.drops,1);
  assert.equal(r.was.checks,1);assert.ok(r.rows.every(x=>x.change===null));
  assert.equal(reportFor(a).preKnown,false);
  assert.equal(validated(a).schema,1);
});

test('spreadsheet exports preserve missing data, signed deltas and neutralize formula prefixes',()=>{
  const report=reportFor(snap([[' =abc,"z"',0,7],['+2',1,9],['＠abc',0,10]],now,{version:'-tag'}),
    snap([['@x',3,3]],old));
  const detail=detailTable(report),summary=summaryTable(report);
  assert.ok(detail.startsWith('\ufeff'));assert.ok(summary.includes('\r\n'));
  assert.ok(detail.includes('"\' =abc,""z"""'));
  assert.ok(detail.includes('"\'-tag"'));assert.ok(detail.includes('"\'+2"'));
  assert.ok(detail.includes('"\'@x"'));assert.ok(detail.includes('"\'＠abc"'));
  assert.equal(detail.split('\r\n').length,6);
  assert.ok(summary.includes('"-2"'));assert.ok(summary.includes('"examples/alpha"'));
  assert.equal(detailTable(report,[]).split('\r\n').length,2);
});
