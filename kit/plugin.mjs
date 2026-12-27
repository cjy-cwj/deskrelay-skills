// DeepSeek Harness registration only. The client loads the individual
// instructions on request. No lesson data is passed to this adapter.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

export const name='deskrelay-kit';
export const inject=['skills'];
const names=['relay-handoff','relay-diff','relay-page','treeferry','studyloop','relay-worksheet'];
function manifest(id) {
  const path=fileURLToPath(new URL('./skills/'+id+'/SKILL.md',import.meta.url));
  const raw=readFileSync(path,'utf8').replaceAll('\r\n','\n');
  const fields=/^---\nname: ([a-z-]+)\ndescription: ("[^\n]+")\n---\n([\s\S]+)$/u.exec(raw);
  if (!fields || fields[1]!==id || !fields[3].trim()) throw Error('Bad Skill metadata for '+id);
  return {name:id,description:JSON.parse(fields[2]),content:fields[3].trim(),path,
    source:'runtime',resourceBase:{kind:'directory',path:dirname(path)}};
}
export function apply(ctx) {
  for (const skill of names.map(manifest)) ctx.skills.register(skill);
}
