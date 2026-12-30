import { resolve } from 'node:path';
import { read } from './knolo.mjs';
import { orders, parseOrder } from './orders.mjs';
import { selected, validatePlan } from './combinations.mjs';
import { rehearse } from './rehearse.mjs';

try {
  const args=process.argv.slice(2);
  const replay=args[0]==='--replay';
  if (replay) args.shift();
  const checkOrder=args[0]==='--order';
  const spec=checkOrder ? args.splice(0,2)[1] : undefined;
  if (args.length!==4 || args.some(arg=>arg.startsWith('--')) || (checkOrder && !spec))
    throw Error('Usage: node scripts/isolate.mjs [--replay] [--order desk,index,floor] CARDS PLAN CASES OUTPUT');
  const [folder,manifest,queries,out]=args.map(item=>resolve(item));
  const plan=await read(manifest), cases=await read(queries);
  if (checkOrder) {
    validatePlan(plan,cases);
    parseOrder(plan.edits,spec);
  }
  const {changes,runs,decision}=await rehearse({folder,plan,cases,out,replay});
  const describe=mask=>selected(changes,mask).join(' + ') || 'base';
  console.log(runs.length+' images, '+(runs.length*cases.length)+' verified receipts');
  for (const item of decision.review) {
    const cause=item.minimal.map(describe).join(' or ');
    console.log(item.id+': '+item.status+(cause?' | minimal failures: '+cause:''));
  }
  for (const option of decision.rollback) {
    console.log('All checks pass without '+option.remove.join(' + ')+' (subset-'+option.keep+')');
  }
  console.log('Final version: '+(decision.green?'PASS':'HOLD'));
  const {serial,passing,best,chosen}=orders(changes,cases,runs,spec);
  const compact=p=>p.steps.map(ids=>ids.join('+')).join(',');
  console.log(passing+'/'+serial.length+' single-edit orders pass every check at every step');
  if (best) {
    console.log('One passing order: '+compact(best));
    if (best.width>1) console.log('Minimum required atomic batch size: '+best.width);
  } else console.log('No passing path from the original to the full version.');
  if (chosen) {
    const first=chosen.firstFailure;
    console.log('Requested order '+compact(chosen)+': '+(chosen.pass?'PASS':
      'HOLD at step '+first.step+' (subset-'+first.mask+') | '+first.failed.join(', ')));
    if (chosen.width>1) console.log('Edits joined with + must be published atomically.');
  }
  if (!decision.green || (chosen && !chosen.pass)) process.exitCode=1;
} catch (error) {
  console.error(error.message);
  process.exitCode=2;
}
