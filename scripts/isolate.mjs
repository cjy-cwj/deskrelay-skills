import { resolve } from 'node:path';
import { read } from './knolo.mjs';
import { selected } from './combinations.mjs';
import { rehearse } from './rehearse.mjs';

try {
  const args=process.argv.slice(2);
  const replay=args[0]==='--replay';
  if (replay) args.shift();
  if (args.length!==4) throw Error('Usage: node scripts/isolate.mjs [--replay] CARDS PLAN CASES OUTPUT');
  const [folder,manifest,queries,out]=args.map(item=>resolve(item));
  const plan=await read(manifest), cases=await read(queries);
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
  if (!decision.green) process.exitCode=1;
} catch (error) {
  console.error(error.message);
  process.exitCode=2;
}
