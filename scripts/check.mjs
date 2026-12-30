import { resolve } from 'node:path';
import { audit } from './audit.mjs';
import { read } from './knolo.mjs';

try {
  const args=process.argv.slice(2), replay=args[0]==='--replay';
  if(replay) args.shift();
  if(args.length!==5) throw Error('Usage: node scripts/check.mjs [--replay] IMAGE POLICY PIN CASES RESULT_DIRECTORY');
  const [image,policy,pinFile,caseFile,out]=args.map(a=>resolve(a));
  const result=await audit({image,policy,pin:await read(pinFile),cases:await read(caseFile),out,replay});
  console.log(JSON.stringify(result,null,2));
  if(Object.values(result.cases).some(c=>!c.pass)) process.exitCode=1;
} catch (err) {
  console.error(err.message);
  process.exitCode=2;
}
