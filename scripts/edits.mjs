import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { root } from './knolo.mjs';
import assert from 'node:assert/strict';

export const revisions=['base','desk','floor','merged','fixed'];
export async function sources() {
  const names=['projector-desk','projector-floor','workshop','stock','focus','sleeve'];
  const base={};
  for(const slug of names) {
    const name=slug+'.md';
    base[name]=(await readFile(join(root,'cards',name),'utf8')).replaceAll('\r\n','\n').trimEnd()+'\n';
  }
  const desk={...base,'projector-desk.md':base['projector-desk.md'].replace('Projector return','Projector check-in')};
  const floor={...base,'projector-floor.md':base['projector-floor.md'].replace('Projector return','Projector handback')};
  assert.notEqual(base['projector-desk.md'],desk['projector-desk.md']);
  assert.notEqual(base['projector-floor.md'],floor['projector-floor.md']);
  const merged={...desk,'projector-floor.md':floor['projector-floor.md']};
  const fixed={...merged,'projector-desk.md':merged['projector-desk.md'].replace('check-in','check-in and return')};
  return {base,desk,floor,merged,fixed};
}
