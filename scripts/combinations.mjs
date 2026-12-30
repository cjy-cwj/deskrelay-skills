import assert from 'node:assert/strict';
import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validate } from './contract.mjs';

const decoder = new TextDecoder('utf-8', { fatal:true });
const fields = (row, keys) => assert.deepEqual(Object.keys(row).sort(),keys);
const idPattern = /^[a-z][a-z0-9-]{0,39}$/;
const reserved = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i;

export function validatePlan(plan, cases) {
  fields(plan,['cards','edits','license']);
  const {license,cards,edits}=plan;
  assert.ok(typeof license==='string' && /^[a-zA-Z0-9][a-zA-Z0-9.+-]{0,63}$/.test(license),
    'Specify the existing SPDX license identifier for the cards');
  assert.ok(Array.isArray(cards) && cards.length>0 && cards.length<=32,'Name 1–32 cards');
  assert.equal(new Set(cards).size,cards.length,'Duplicate card');
  for (const name of cards) {
    assert.ok(typeof name==='string' && /^[a-z][a-z0-9-]{0,58}\.md$/.test(name)
      && !reserved.test(name),'Use simple Markdown filenames');
  }
  assert.ok(Array.isArray(edits) && edits.length>0 && edits.length<=4,'Specify 1–4 edits');
  const names=new Set();
  for (const edit of edits) {
    fields(edit,['card','from','id','to']);
    const {card,from,id,to}=edit;
    assert.ok(typeof id==='string' && idPattern.test(id) && !names.has(id),'Use distinct edit IDs');
    names.add(id);
    assert.ok(cards.includes(card),'Edit refers to an unlisted card');
    for (const line of [from,to]) {
      assert.ok(typeof line==='string' && line.trim() && line.length<=1024 && !/[\r\n\0]/.test(line),
        'Each replacement must be a single nonempty line');
    }
    assert.notEqual(from.trim(),to.trim(),'No effective change');
  }
  validate(cases);
  assert.ok(cases.length*(1<<edits.length)<=64,'Limit a run to 64 case evaluations');
  for (const test of cases) {
    assert.ok(!reserved.test(test.id),'Choose a portable case ID');
    for (const src of test.sources) {
      assert.ok(cards.some(name=>'cards/'+name===src),'An approved source is missing from the manifest');
    }
  }
}

export async function prepare(folder, plan, cases) {
  validatePlan(plan,cases);
  const {cards,edits}=plan;
  const lines=new Map();
  for (const name of cards) {
    const path=join(folder,name);
    const info=await lstat(path);
    assert.ok(info.isFile() && info.size<=65536,'Expected a regular Markdown file up to 64 KiB');
    const text=decoder.decode(await readFile(path)).replaceAll('\r\n','\n');
    assert.ok(text.trim() && !/[\0\r]/.test(text),'Expected nonempty UTF-8 Markdown with LF or CRLF');
    lines.set(name,text.split('\n'));
  }

  // Resolve locations against the original file once. A replacement may
  // introduce another edit's search text. Applying it must not move the edit.
  const seen=new Set();
  const changes=edits.map(({card,from,to,id})=>{
    const original=lines.get(card);
    const index=original.indexOf(from);
    assert.ok(index>=0 && original.lastIndexOf(from)===index,id+' must match exactly one complete line');
    const key=card+':'+index;
    assert.ok(!seen.has(key),'Two changes target the same line');
    seen.add(key);
    return {id,card,from,to,line:index+1};
  });
  function render(mask) {
    assert.ok(Number.isInteger(mask) && mask>=0 && mask<(1<<changes.length));
    const output={};
    for (const [name,original] of lines) {
      const copy=original.slice();
      changes.forEach(({card,line,to},index)=>{
        if (card===name && (mask & (1<<index))) copy[line-1]=to;
      });
      output[name]=copy.join('\n');
    }
    return output;
  }
  return {changes,render};
}

export function selected(changes,mask) {
  return changes.filter((_,index)=>mask & (1<<index)).map(edit=>edit.id);
}

// Exhaustive enumeration matters here. A third change can hide a failure,
// and its removal can expose it again. A nearest-neighbour test is insufficient.
export function diagnose(changes, cases, runs) {
  const full=(1<<changes.length)-1;
  assert.equal(runs.length,full+1,'Missing runs');
  for (const [mask,run] of runs.entries()) {
    assert.equal(run.mask,mask,'Run order mismatch');
    for (const {id} of cases) assert.equal(typeof run.cases[id]?.pass,'boolean','Missing outcome');
  }
  const review=cases.map(({id})=>{
    const bad=runs.filter(run=>!run.cases[id].pass).map(run=>run.mask);
    const before=runs[0].cases[id].pass;
    const after=runs[full].cases[id].pass;
    const status=!before ? (after?'recovered':'preexisting')
      : !after?'regression':bad.length?'masked':'stable';
    const minimal=before ? bad.filter(b=>!bad.some(a=>a!==b && (a & b)===a)) : [];
    return {id,status,failures:bad,minimal};
  });
  const passes=runs.filter(run=>cases.every(({id})=>run.cases[id].pass));
  const green=passes.some(run=>run.mask===full);
  let rollback=[];
  if (!green && passes.length) {
    const counts=passes.map(run=>selected(changes,full ^ run.mask).length);
    const least=Math.min(...counts);
    rollback=passes.filter((_,i)=>counts[i]===least)
      .map(run=>({keep:run.mask,remove:selected(changes,full ^ run.mask)}));
  }
  return {green,review,rollback};
}
