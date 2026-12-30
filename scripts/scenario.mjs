import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdir, readFile } from 'node:fs/promises';
import { root, read, json, inScratch, build } from './knolo.mjs';
import { revisions, sources } from './edits.mjs';
import { audit } from './audit.mjs';
import { classify } from './contract.mjs';

export async function scenario(dest,mode='fresh') {
  const cards=await sources(), cases=await read(join(root,'cases.json'));
  const replay=mode==='replay';
  const runs={};
  for(const rev of revisions) {
    const release=join(dest,rev);
    const pin=await inScratch(async scratch=>{
      const generated=replay?join(scratch,'rebuilt'):release;
      const built=await build(scratch,cards[rev],generated);
      if(replay) {
        assert.deepEqual(await read(join(release,'pin.json')),built);
        for(const name of ['pack.v5','policy.json']) {
          assert.deepEqual(await readFile(join(generated,name)),await readFile(join(release,name)),name+' differs on rebuild');
        }
      }
      return built;
    });
    const {cases:results}=await audit({image:join(release,'pack.v5'),policy:join(release,'policy.json'),
      pin,cases,out:join(release,'evidence'),replay});
    runs[rev]={pin,results};
    console.log(rev.padEnd(7),Object.entries(results).map(([id,r])=>id+': '+r.reason).join('  '));
  }
  const summary={};
  for(const test of cases) {
    const series=Object.fromEntries(revisions.map(r=>[r,runs[r].results[test.id]]));
    summary[test.id]=classify(series);
  }
  // Expectations only live in this example. check.mjs decides from arbitrary user contracts.
  assert.deepEqual(summary,{handoff:'interaction-repaired',control:'stable'});
  for(const rev of revisions) {
    const r=runs[rev].results.handoff;
    assert.equal(r.match,'all'); assert.equal(r.hits.length,2);
    assert.ok(r.hits.some(h=>h.hasLine),'The line remains visible even in the failing merge');
  }
  assert.equal(runs.merged.results.handoff.reason,'source-missing');
  assert.equal(new Set(revisions.map(r=>runs[r].pin.sha256)).size,5);
  const report={summary,cases,runs};
  if(replay) assert.deepEqual(await read(join(dest,'comparison.json')),report);
  else await json(join(dest,'comparison.json'),report);
  return report;
}

export async function publishExample(dest) {
  await mkdir(dest);
  return scenario(dest);
}
