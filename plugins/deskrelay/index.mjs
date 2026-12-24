// DeepSeek Harness adapter. Activation reads only the three bundled instruction files.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

export const name = 'deskrelay';
export const inject = ['skills'];

const names = ['relay-handoff', 'relay-diff', 'relay-page'];
function definition(id) {
  const path = fileURLToPath(new URL('./skills/' + id + '/SKILL.md', import.meta.url));
  const raw = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  // All packaged descriptions are single JSON strings, a subset of YAML.
  const data = /^---\nname: ([a-z-]+)\ndescription: ("[^\n]+")\n---\n([\s\S]+)$/u.exec(raw);
  if (!data || data[1] !== id || !data[3].trim()) throw Error('Invalid DeskRelay skill ' + id);
  return {
    name: id, description: JSON.parse(data[2]), source: 'runtime',
    content: data[3].trim(), path, resourceBase: { kind: 'directory', path: dirname(path) }
  };
}

export function apply(ctx) {
  const skills = names.map(definition);
  for (const skill of skills) ctx.skills.register(skill);
}
