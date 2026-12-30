// A retrieval contract is deliberately narrow. It makes no claim about real-world truth.
import assert from 'node:assert/strict';

export function validate(cases) {
  assert.ok(Array.isArray(cases)&&cases.length>0&&cases.length<=50,'Expected 1–50 checks');
  const ids=new Set();
  for(const entry of cases) {
    assert.deepEqual(Object.keys(entry).sort(),['id','limit','line','query','sources']);
    const {id,query,limit,sources,line}=entry;
    assert.equal(typeof id,'string','Case id must be text');
    assert.match(id,/^[a-z][a-z0-9-]{0,39}$/);
    assert.ok(!ids.has(id),'Repeated case id: '+id);
    ids.add(id);
    assert.ok(Number.isInteger(limit)&&limit>0&&limit<=5,'Choose a limit between 1 and 5');
    assert.ok(Array.isArray(sources)&&sources.length>0,'Name approved sources explicitly');
    for(const s of [query,line,...sources]) {
      assert.ok(typeof s==='string' && s.trim()===s && s.length>0 && s.length<=1024 && !/[\r\n\0]/u.test(s),
        'Expected nonempty, trimmed, single-line text');
    }
    assert.ok(sources.every(p=>!p.startsWith('/')&&!p.includes('\\')&&!p.split('/').includes('..')&&!p.includes(':')),
      'Use exact, relative source paths with forward slashes');
  }
  return cases;
}

export function assess(test, match, rows) {
  const hits=rows.slice(0,test.limit).map(({objectId,source,body,locator},i)=>{
    const approved=test.sources.includes(source);
    const lines=body.split(/\r?\n/u);
    const found=lines.findIndex(s=>s.trim()===test.line);
    return {rank:i+1,objectId,source,locator,approved,hasLine:found!==-1,
      eligible:approved && found!==-1 && match==='all'};
  });
  const witness=hits.find(h=>h.eligible);
  const reason=witness?'covered':match!=='all'?'incomplete-match':
    !hits.some(h=>h.approved)?'source-missing':'line-missing';
  return {pass:Boolean(witness),reason,match,hits};
}

export function classify(rows) {
  const {base,desk,floor,merged,fixed}=rows;
  if(!base.pass) return 'baseline-failed';
  if(!desk.pass||!floor.pass) return 'branch-failed';
  if(merged.pass) return fixed.pass?'stable':'fix-regression';
  return fixed.pass?'interaction-repaired':'interaction-open';
}
