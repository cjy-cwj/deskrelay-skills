import { join } from 'node:path';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { inScratch, checkedImage, cli, json, read, mount, withServer, receipt } from './knolo.mjs';
import { validate, assess } from './contract.mjs';

// Never treat text that looks like a path in the body as an approved source.
// Look up object metadata in the pinned image, after getting read permission via MCP.
async function readHit(call, obj, hit) {
  assert.ok(obj && obj.kind==='chunk' && obj.meta?.path,'Expected a Box chunk with path metadata');
  const {imageId,objectId,stateRoot}=hit;
  let start=0;
  const expected=Buffer.from(obj.bytes);
  while(start<expected.length) {
    const next=await call('knolo_get',{imageId,objectId,stateRoot,start});
    assert.equal(next.stateRoot,stateRoot);
    assert.equal(next.objectId,objectId);
    assert.equal(next.start,start);
    assert.ok(next.end>start && next.end<=expected.length,'Read did not advance');
    assert.deepEqual(Buffer.from(next.content),expected.subarray(start,next.end),'Unexpected chunk bytes');
    start=next.end;
  }
  const text=expected.toString('utf8'), bodyStart=text.indexOf('\n\n');
  assert.ok(bodyStart>=0 && text.startsWith('source: '+obj.meta.path+'\n'),'Expected a Box header');
  return {objectId,source:obj.meta.path,locator:obj.meta.locator,body:text.slice(bodyStart+2)};
}

export function bind(test, bundle, response, pin, output) {
  const rec=bundle.receipt;
  const {verify,cite}=output;
  assert.equal(bundle.type,'openclaw-knolo-query-v1');
  assert.equal(bundle.principal,'box:reader');
  assert.deepEqual(bundle.redacted,{caller:true});
  assert.ok(!('caller' in rec) && !('recordDigest' in rec));
  assert.equal(verify.ok,true);
  assert.equal(verify.integrity,'record-and-replay');
  assert.equal(verify.redactedCaller,true);
  assert.equal(verify.receiptId,rec.receiptId);
  assert.equal(verify.decision,'allow');
  assert.equal(verify.byteSha256,pin.sha256);
  assert.equal(verify.stateRoot,pin.stateRoot);
  assert.equal(cite.version,'knolo-verified-answer-v1');
  assert.deepEqual(cite.pack,{byteSha256:pin.sha256,stateRoot:pin.stateRoot});
  assert.equal(rec.query,test.query,'Case and receipt queries differ');
  assert.equal(rec.queryResult.plan.limit,test.limit);
  const ref=response.receipts[0];
  assert.equal(rec.stateRoot,pin.stateRoot);
  assert.equal(rec.match,ref.match);
  assert.equal(rec.queryResult.planRoot,ref.planRoot);
  assert.equal(rec.queryResult.resultRoot,ref.resultRoot);
  assert.equal(rec.hitCount,response.hits.length);
  for (const recorded of [rec.authorization.allowedHits,rec.returned]) {
    assert.deepEqual(recorded.map(h=>h.objectId),response.hits.map(h=>h.objectId),
      'Allowed objects differ from the fresh response');
  }
}

// With replay=true, regenerate the MCP response and check the saved portable bundle against it.
// The original private audit directory is unnecessary. The case file stays an independent input.
export async function audit({image,policy,pin,cases,out,replay=false}) {
  validate(cases);
  const view=await checkedImage(image,pin);
  const index=new Map(view.objects.map(o=>[o.id,o]));
  if(!replay) await mkdir(out,{recursive:false});
  return inScratch(async cwd=>{
    const config=await mount(cwd,image,policy,pin);
    return withServer(cwd,config,async call=>{
      const {mounts}=await call('knolo_status');
      assert.equal(mounts.length,1);
      assert.equal(mounts[0].stateRoot,pin.stateRoot);
      assert.equal(mounts[0].status,'ready');
      const {results}=await call('knolo_verify');
      assert.equal(results.length,1);
      assert.equal(results[0].valid,true);
      assert.equal(results[0].byteSha256,pin.sha256);
      assert.equal(results[0].stateRoot,pin.stateRoot);
      const outcomes={};
      for(const test of cases) {
        const {id,query,limit}=test;
        const response=await call('knolo_search',{query,limit,imageIds:['desk']});
        assert.equal(response.receipts.length,1);
        const ref=response.receipts[0];
        assert.equal(ref.stateRoot,pin.stateRoot);
        assert.equal(ref.imageId,'desk');
        const rows=[];
        for(const hit of response.hits) {
          assert.equal(hit.stateRoot,pin.stateRoot);
          assert.equal(hit.receiptId,ref.receiptId);
          rows.push(await readHit(call,index.get(hit.objectId),hit));
        }
        const file=join(out,id+'.receipt.json');
        if(!replay) await cli(cwd,'receipt','export',ref.receiptId,'--config',config,'--out',file,'--redact');
        const checks=await receipt(cwd,image,file);
        const bundle=await read(file);
        if(!replay) assert.equal(bundle.receipt.receiptId,ref.receiptId);
        bind(test,bundle,response,pin,checks);
        const record=join(out,id+'.output.json');
        if(replay) assert.deepEqual(await read(record),checks,'Saved CLI output differs');
        else await json(record,checks);
        outcomes[id]={...assess(test,ref.match,rows),receiptId:checks.verify.receiptId,
          bundleSha256:checks.cite.bundleSha256};
      }
      const result={pin,cases:outcomes};
      const file=join(out,'results.json');
      if(replay) assert.deepEqual(await read(file),result,'Saved decision differs from fresh retrieval');
      else await json(file,result);
      return result;
    });
  });
}
