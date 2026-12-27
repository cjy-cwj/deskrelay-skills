import {readFile} from 'node:fs/promises';
import {snapshot,decodeRecord} from '../relay-releases/scripts/record.mjs';

// The first and last examples are the same demo-workshop fixtures that ship
// with relay-releases. Intermediate checks are fictional, including a swap.
export async function examples(){
  const read=async file=>decodeRecord(await readFile(new URL('../relay-releases/assets/'+file+'.json',import.meta.url)));
  const first=await read('before'),last=await read('after');
  const interim=(template,day,values,keepOldWindows=false)=>{
    const data=structuredClone(template);
    data.sampledAt='2025-02-0'+day+'T08:00:00Z';
    for(const repo of data.repos)for(const release of repo.releases)for(const asset of release.assets){
      if(keepOldWindows&&asset[2]===17)asset[2]=11;
      asset[1]=values[asset[2]];
    }
    return snapshot(data);
  };
  return [first,interim(first,3,{10:53,11:32,12:7,15:12,16:1}),
    interim(last,5,{10:56,11:32,12:8,15:12,16:1,20:0,21:8,22:0},true),
    interim(last,6,{10:59,12:8,15:13,16:2,17:0,20:9,21:15,22:2}),last];
}
