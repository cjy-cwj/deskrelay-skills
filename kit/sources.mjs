import { createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';

// The inputs are the published, standalone packages. A new release of one
// project must not silently change the contents of this bundle.
const common = ['SKILL.md','LICENSE','agents/openai.yaml'];
export const sources = [
  ['relay-handoff','0.1.2','deskrelay-skills/relay-handoff-0.1.2.zip',
    '1faa404e5b9b2ddbd5b869b77ac720da90764dd37c7cfd9362f2084b5a36ff23',
    ['scripts/handoff.mjs','scripts/run.mjs','assets/example.json']],
  ['relay-diff','0.1.2','deskrelay-skills/relay-diff-0.1.2.zip',
    'f8b0acc2c19a02e703a98cdd74dd96acd6d9c9823bf1d993213ff17b8e8a1b52',
    ['scripts/diff.mjs','scripts/report.mjs','scripts/run.mjs','assets/before.csv','assets/after.csv']],
  ['relay-page','0.1.2','deskrelay-skills/relay-page-0.1.2.zip',
    'c2f3f8a77b9ebfc5239379288c06b8eb72750dcaf1ae9f3bc1ad3bea256f59b9',
    ['scripts/page.mjs','scripts/run.mjs','assets/example.md']],
  ['treeferry','0.5.0','treeferry/treeferry-skill.zip',
    'c04cba824d9b25e5ccf13acd42d92458e1ea67b787ca720fcf106bb900b3c31c',
    ['scripts/treeferry.mjs','assets/before.txt','assets/after.txt']],
  ['studyloop','0.3.0','studyloop/studyloop-skill.zip',
    'f138d38d73378fff3fbb116eab96c2fee29a50121aedd97d8e58c1830545984a',
    ['scripts/studyloop.mjs','assets/math.txt','assets/answers.json','assets/questions.csv','assets/intro.vtt']]
].map(([name,version,location,hash,files])=>({
  name,version,hash,url:'https://cjy-cwj.github.io/'+location,archive:location.split('/').at(-1),
  files:[...common,...files].map(file=>name+'/'+file)
}));
export const digest = data=>createHash('sha256').update(data).digest('hex');

// Published Pages links are convenient for people, but two of the public
// filenames intentionally track their latest release. Build from the exact
// Pages commits instead and include each fixed URL in the release manifest.
const snapshots = new Map([
  ['deskrelay-skills','5498c1434982605ad933f6d5dbd5e5a6c0e1954f'],
  ['treeferry','1be1dbdfa323f5e89034870e4663db743f5154a7'],
  ['studyloop','4eca7355ca1ea2d0f154b76bf971e2d68942e49b']
]);
export function snapshotURL(spec) {
  const repo=new URL(spec.url).pathname.split('/')[1];
  const revision=snapshots.get(repo);
  if(!revision || !sources.includes(spec)) throw Error('Unknown release input');
  return 'https://raw.githubusercontent.com/cjy-cwj/'+repo+'/'+revision+'/'+spec.archive;
}

// The five small ZIPs all use store mode. Parse only the exact versioned
// inputs above. Never extract a file into a user-supplied destination.
export function unpack(spec, data) {
  function requireValue(ok) { if (!ok) throw Error('Check release input: '+spec.archive); }
  requireValue(Buffer.isBuffer(data) && data.length>=22 && data.length<1024*1024);
  requireValue(digest(data)===spec.hash);
  const end = data.length-22;
  requireValue(data.readUInt32LE(end)===0x06054b50 && !data.readUInt16LE(end+20));
  const directory = data.readUInt32LE(end+16);
  requireValue(data.readUInt16LE(end+10)===spec.files.length &&
    data.readUInt32LE(end+12)+directory===end);
  const result = new Map();
  let pos=directory, start=0;
  for (let i=0;i<spec.files.length;i++) {
    requireValue(pos+46<=end && data.readUInt32LE(pos)===0x02014b50 && data.readUInt16LE(pos+10)===0);
    const n=data.readUInt16LE(pos+28), size=data.readUInt32LE(pos+24);
    const key=data.subarray(pos+46,pos+46+n).toString();
    requireValue(spec.files.includes(key) && !result.has(key));
    requireValue(data.readUInt32LE(pos+42)===start && data.readUInt32LE(start)===0x04034b50);
    requireValue(data.readUInt16LE(start+8)===0 && data.readUInt16LE(start+26)===n && !data.readUInt16LE(start+28));
    requireValue(data.subarray(start+30,start+30+n).toString()===key && data.readUInt32LE(start+18)===size);
    const at=start+30+n;
    requireValue(at+size<=directory && data.readUInt32LE(start+22)===size);
    const raw=data.subarray(at,at+size);
    requireValue(crc32(raw)===data.readUInt32LE(pos+16) && crc32(raw)===data.readUInt32LE(start+14));
    result.set(key,raw);
    start=at+size;
    pos+=46+n;
  }
  requireValue(pos===end && start===directory);
  return result;
}
