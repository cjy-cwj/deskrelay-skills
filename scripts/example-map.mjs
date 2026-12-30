import { join } from 'node:path';
import assert from 'node:assert/strict';
import { read, root } from './knolo.mjs';
import { prepare } from './combinations.mjs';
import { assemble } from './rehearse.mjs';
import { sources } from './edits.mjs';
import { renderPage } from './map.mjs';

// Link to the exact, already recorded MCP evidence for the four combinations.
// The fifth, repaired release is a different edit and is shown in review.html.
export async function exampleMap(options) {
  const plan=await read(join(root,'merge.json'));
  const cases=await read(join(root,'cases.json'));
  const {changes,render}=await prepare(join(root,'cards'),plan,cases);
  const original=await sources();
  const runs=[];
  for (const [mask,dir] of ['base','desk','floor','merged'].entries()) {
    assert.deepEqual(render(mask),original[dir]);
    const report=await read(join(root,'example',dir,'evidence','results.json'));
    runs.push({mask,dir,...report});
  }
  return renderPage(assemble(plan,changes,cases,runs),options);
}
