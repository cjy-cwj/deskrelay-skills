import test from 'node:test';
import assert from 'node:assert/strict';
import {publicRecord} from '../relay-releases/scripts/github.mjs';

const clock=()=> '2025-02-01T08:00:00Z';
const file=id=>({id,name:'app-'+id+'.zip',state:'uploaded',download_count:id,
  browser_download_url:'https://outside.invalid/do-not-use',uploader:{login:'private-marker'}});
const release=(id,assets=[])=>({id,tag_name:'v'+id,draft:false,prerelease:false,published_at:clock(),
  assets,body:'private-marker',assets_url:'https://outside.invalid/never-follow'});
const response=(data,link)=>Response.json(data,{headers:link?{link}:{}});
const run=(fetcher,names=['Sample/Demo'])=>publicRecord(names,{fetcher,clock});

test('public mode issues only anonymous GETs to list endpoints and retains no API body or user fields',async()=>{
  const calls=[];
  const doc=await run(async(url,options)=>{
    calls.push(url);
    assert.equal(options.method,'GET');
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.cache,'no-store');
    assert.deepEqual(options.headers,{Accept:'application/vnd.github+json'});
    assert.ok(options.signal instanceof AbortSignal);
    return response(url.includes('/abc/')?[]:[
      {draft:true},
      {...release(1,[file(8),{state:'starter'}]),prerelease:true},
      release(2)
    ]);
  },['Sample/Demo','sample/abc']);
  assert.deepEqual(calls,['abc','demo'].map(n=>'https://api.github.com/repos/sample/'+n+'/releases?per_page=100&page=1'));
  assert.deepEqual(doc.totals,{files:1,versions:2,downloads:8,auxiliary:0});
  assert.equal(doc.repos[1].releases[0].pre,true);
  assert.doesNotMatch(JSON.stringify(doc),/private-marker|do-not-use|outside|uploader|assets_url/u);
});

test('local file names, HTTP URLs and malformed repository lists cannot start an outbound request',async()=>{
  let calls=0;
  for(const names of [['example/repo','example/repo'],['../x'],['https://example.com/x'],['user/repo?x=1'],['a/../b'],['.git/config'],['host\\dir/name'],['a/b','c/d']])
    await assert.rejects(()=>run(async()=>{calls++;return response([]);},names));
  assert.equal(calls,0);
});

test('when the first page is full without a Link header continue, and stop at an explicitly final full page',async()=>{
  const list=Array.from({length:100},(_,i)=>release(i+1));
  let count=0;
  const doc=await run(async()=>{
    count++;
    if(count===1)return response(list);
    if(count===2)return response(list.map(r=>release(r.id+100)),'<https://example.invalid>; rel="prev"');
    throw Error('unexpected third page');
  });
  assert.equal(count,2);
  assert.equal(doc.totals.versions,200);
});

test('short pages with a next link never redirect to arbitrary URLs or accept a missing follow-up page',async()=>{
  const calls=[],next='<https://elsewhere.invalid/next>; rel="next"';
  const doc=await run(async url=>{
    calls.push(url);
    return calls.length===1?response([release(1)],next):response([release(2)]);
  });
  assert.equal(doc.totals.versions,2);
  assert.equal(calls[1],'https://api.github.com/repos/sample/demo/releases?per_page=100&page=2');
  await assert.rejects(()=>run(async()=>response([],next)),/不完整/u);
});

test('long asset lists are read using release IDs and counted once, including subsequent pages',async()=>{
  const all=Array.from({length:107},(_,i)=>file(i+1));
  const calls=[];
  const doc=await run(async url=>{
    calls.push(url);
    if(url.includes('/releases?'))return response([release(53,all.slice(0,30))]);
    return response(url.endsWith('page=1')?all.slice(0,100):all.slice(100));
  });
  assert.deepEqual(calls.slice(1),[1,2].map(i=>'https://api.github.com/repos/sample/demo/releases/53/assets?per_page=100&page='+i));
  assert.equal(doc.totals.files,107);
  assert.equal(doc.totals.downloads,107*108/2);
  await assert.rejects(()=>run(async url=>url.includes('/releases?')?response([release(4,all.slice(0,30))]):response(all.slice(1,30))),/不完整/u);
});

test('a failed second repo, invalid response, duplicate entry or missing count never yields a partial record',async()=>{
  for(const status of [404,403,429,500]){
    await assert.rejects(()=>run(async url=>url.includes('/one/')?response([release(2,[file(1)])]):new Response('',{status}),['org/one','org/two']),/org\/two/u);
  }
  for(const data of [null,{},[{}],[release(1),release(1)],[{...release(1),published_at:null}],
    [release(1,[{...file(1),state:'missing'}])],[release(1,[{...file(1),download_count:undefined}])],
    [{...release(1),draft:undefined}],[{...release(1),assets:null}],Array.from({length:101},(_,i)=>release(i+1))])
    await assert.rejects(()=>run(async()=>response(data)));
  await assert.rejects(()=>run(async()=>new Response('{')),/不完整/u);
  await assert.rejects(()=>run(async()=>new Response(new Uint8Array([0xff]))),/不完整/u);
  await assert.rejects(()=>run(async()=>{throw Error('private network detail');}),/无法连接/u);
});

test('response limits apply before decoding and the request budget stops runaway pagination',async()=>{
  const data=new Uint8Array(12*1024*1024+1);
  await assert.rejects(()=>run(async()=>new Response(data)),/过大/u);
  let calls=0;
  await assert.rejects(()=>run(async()=>response([release(++calls)],'<a>; rel="next"')),/分页/u);
  assert.ok(calls<=32);
});

test('an interrupted fetch never produces a comparison or partial record',async()=>{
  const ctrl=new AbortController();
  await assert.rejects(()=>publicRecord(['example/demo'],{clock,signal:ctrl.signal,
    fetcher:async(_,o)=>{ctrl.abort();o.signal.throwIfAborted();}
  }),/中止/u);
});
