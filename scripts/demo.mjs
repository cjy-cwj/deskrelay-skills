import { inScratch } from './knolo.mjs';
import { scenario } from './scenario.mjs';
await inScratch(async path=>{
  const {summary}=await scenario(path);
  console.log('10 new redacted bundles verified and cited. Temporary example:',summary);
});
