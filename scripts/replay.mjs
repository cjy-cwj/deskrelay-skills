import { join } from 'node:path';
import { root } from './knolo.mjs';
import { scenario } from './scenario.mjs';
await scenario(join(root,'example'),'replay');
console.log('All five rebuilt images, ten receipt pairs and coverage results match the checkout.');
