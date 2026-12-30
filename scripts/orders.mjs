import assert from 'node:assert/strict';
import { selected } from './combinations.mjs';

// Commas are visible releases. All edits joined by + must appear atomically.
export function parseOrder(changes, spec) {
  assert.ok(typeof spec==='string' && spec.length>0 && spec.length<=163,
    'Expected --order with comma-separated edit IDs');
  const todo=new Map(changes.map(({id},i)=>[id,1<<i]));
  const groups=spec.split(',').map(part=>{
    let set=0;
    for (const id of part.split('+')) {
      assert.ok(todo.has(id),'Use each edit exactly once in --order');
      set |= todo.get(id);
      todo.delete(id);
    }
    return set;
  });
  assert.equal(todo.size,0,'Use each edit exactly once in --order');
  return groups;
}

// Evaluate *all* queries at every exposed version, including the starting one.
// At four edits there are only 75 ordered partitions, 24 of them serial.
export function orders(changes,cases,runs,requested) {
  assert.ok(changes.length>=1 && changes.length<=4 && cases.length>0);
  const full=(1<<changes.length)-1;
  assert.equal(runs.length,full+1,'Missing runs');
  const failures=runs.map((run,mask)=>{
    assert.equal(run.mask,mask,'Run order mismatch');
    return cases.map(test=>test.id).filter(id=>{
      const pass=run.cases[id]?.pass;
      assert.equal(typeof pass,'boolean','Missing outcome');
      return !pass;
    });
  });
  function assess(groups) {
    let mask=0, firstFailure=null;
    const steps=groups.map(batch=>selected(changes,batch));
    const width=Math.max(...steps.map(step=>step.length));
    for (let step=0; step<=groups.length; step++) {
      if (step) mask |= groups[step-1];
      if (failures[mask].length) {
        firstFailure={step,mask,failed:failures[mask]};
        break;
      }
    }
    return {steps,width,firstFailure,pass:firstFailure===null};
  }

  const serial=[];
  let best=null;
  function visit(remaining,groups) {
    if (remaining) {
      for (let next=1; next<=remaining; next++) {
        if ((remaining & next)===next) visit(remaining ^ next,[...groups,next]);
      }
      return;
    }
    const plan=assess(groups);
    if (plan.width===1) serial.push(plan);
    // Prefer the smallest maximum batch, then the most observable steps.
    if (plan.pass && (!best || plan.width<best.width ||
        (plan.width===best.width && plan.steps.length>best.steps.length))) best=plan;
  }
  visit(full,[]);
  const chosen=requested===undefined ? null : assess(parseOrder(changes,requested));
  return {serial,passing:serial.filter(plan=>plan.pass).length,best,chosen};
}
