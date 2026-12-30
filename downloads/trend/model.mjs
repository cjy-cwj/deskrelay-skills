import {validated,decodeRecord,instant,MAX_BYTES} from '../relay-releases/scripts/record.mjs';
import {reportFor} from '../relay-releases/scripts/compare.mjs';
import {counterFlow,intervalFlow,contributions} from './flow.mjs';

import {maxRecords,maxInputBytes,failure,zipAllowance,packSnapshots,unpackSnapshots} from './archive.mjs';
export {maxRecords,maxInputBytes,failure};
export const maxEntries=80000;
export const fieldNames=['appeared','fromZero','continued','decreased','gone','intoTools','outOfTools'];

function normalized(item){
  const record=validated(item);
  const iso=stamp=>new Date(instant(stamp)).toISOString();
  record.sampledAt=iso(record.sampledAt);
  for(const r of record.repos)for(const rel of r.releases)rel.at=iso(rel.at);
  return record;
}
function identityFree(record){
  return JSON.stringify(record.repos.map(r=>[r.slug,r.releases.map(v=>
    [v.version,v.at,v.assets.map(([file,n])=>[file,n])])]));
}
function validQuantity(n){
  if(!Number.isInteger(n)||n<2||n>maxRecords)throw failure('quantity');
}

// Same instant, including equivalent UTC offsets, represents one check.
// Keep the richer version only if both projections agree on every counter.
export function prepare(input){
  if(!Array.isArray(input))throw failure('quantity');
  validQuantity(input.length);
  const times=new Map();
  let scopeKey,seen=0;
  for(const [index,item] of input.entries()){
    let record;
    try{record=normalized(item);}catch{throw failure('malformed',index+1);}
    seen+=record.totals.files;
    if(seen>maxEntries)throw failure('entries');
    const key=JSON.stringify([record.owner,...record.repos.map(r=>r.slug)]);
    if(scopeKey!==undefined&&scopeKey!==key)throw failure('scope',index+1);
    scopeKey=key;
    const current=times.get(record.sampledAt);
    if(current){
      const equal=current.schema===record.schema?JSON.stringify(current)===JSON.stringify(record):
        identityFree(current)===identityFree(record);
      if(!equal)throw failure('conflict',index+1);
      if(current.schema>=record.schema)continue;
    }
    times.set(record.sampledAt,record);
  }
  if(times.size<2)throw failure('times');
  const records=[...times.values()].sort((a,b)=>instant(a.sampledAt)-instant(b.sampledAt));
  return {records,owner:records[0].owner,slugs:records[0].repos.map(r=>r.slug),duplicates:input.length-records.length};
}

async function readBytes(source,position){
  try{
    const bytes=new Uint8Array(await source.arrayBuffer());
    if(bytes.length===source.size)return bytes;
  }catch{}
  throw failure('unreadable',position);
}

export async function readSeries(sources){
  if(!Number.isInteger(sources?.length)||sources.length<1||sources.length>maxRecords)throw failure('quantity');
  const inputs=Array.from(sources);
  const isZip=file=>/\.zip$/iu.test(file?.name??'');
  const bundles=inputs.filter(isZip);
  if(bundles.length>1)throw failure('multiple');
  const loose=inputs.filter(file=>!isZip(file));
  validQuantity(loose.length+2*bundles.length);
  let total=0;
  for(const [i,file] of loose.entries()){
    if(!Number.isSafeInteger(file?.size)||file.size<1||file.size>MAX_BYTES)throw failure('size',i+1);
    total+=file.size;
  }
  if(total>maxInputBytes)throw failure('totalSize');
  let packed=[];
  if(bundles.length){
    const zip=bundles[0];
    if(!Number.isSafeInteger(zip.size)||zip.size<22)throw failure('archive');
    if(zip.size+total>maxInputBytes+zipAllowance)throw failure('totalSize');
    packed=unpackSnapshots(await readBytes(zip));
    validQuantity(packed.length+loose.length);
    if(packed.reduce((n,b)=>n+b.length,total)>maxInputBytes)throw failure('totalSize');
  }
  const records=[];
  let files=0;
  function append(bytes){
    let data;
    try{data=decodeRecord(bytes);}catch{throw failure('malformed',records.length+1);}
    files+=data.totals.files;
    if(files>maxEntries)throw failure('entries');
    records.push(data);
  }
  for(const bytes of packed)append(bytes);
  for(const file of loose)append(await readBytes(file,records.length+1));
  return prepare(records);
}

export function historyBytes(set){
  return packSnapshots(prepare(set.records).records);
}

function project(report,slug){
  if(!slug)return report;
  const result=report.repos.find(repo=>repo.slug===slug);
  if(!result)throw failure('project');
  return result;
}
export function seriesFor(set,slug=''){
  const rows=[];
  for(const [i,record] of set.records.entries()){
    const report=reportFor(record,i?set.records[i-1]:null);
    const repo=project(report,slug);
    rows.push({at:record.sampledAt,id:record.schema===2,all:repo.stats.downloads,tools:repo.stats.primary,
      flow:i?{all:intervalFlow(repo),tools:intervalFlow(repo,true)}:null});
  }
  return rows;
}
export function inspectInterval(set,index,slug='',include=true){
  if(!Number.isInteger(index)||index<1||index>=set.records.length)throw failure('interval');
  const report=reportFor(set.records[index],set.records[index-1]);
  // Keep the old counter and its replacement together, even when the new
  // archive still has zero downloads.
  const parts=project(report,slug).rows.map(row=>contributions(row,!include)).filter(rows=>rows.length);
  const weight=rows=>Math.max(...rows.map(r=>Math.abs(r.delta)));
  return parts.sort((a,b)=>weight(b)-weight(a)).flat();
}
export function rangeFor(series,start=0,include=true){
  if(!Number.isInteger(start)||start<0||start>=series.length-1)throw failure('interval');
  return counterFlow(series,series[start].at,include);
}
const protectCell=value=>{
  let text=String(value??'');
  if(typeof value==='string'&&/^[\s\u200b-\u200f]*[+=@＝＋＠－-]/u.test(text))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
};
const table=rows=>'\ufeff'+rows.map(row=>row.map(protectCell).join(',')).join('\r\n')+'\r\n';
export function segmentTable(set,series,{start=0,slug='',include=true}={}){
  rangeFor(series,start,include);
  const mode=include?'all':'tools';
  const list=[['owner','repository','scope','start_utc','end_utc','matching','start_count','end_count','net',
    'incoming','up_from_zero','up_from_positive','decreases','outgoing','reclassified_in','reclassified_out']];
  for(let i=start+1;i<series.length;i++){
    const row=series[i],prior=series[i-1];
    list.push([set.owner,slug||'*',mode,prior.at,row.at,prior.id&&row.id?'asset-id':'tag-and-name',
      prior[mode],row[mode],row[mode]-prior[mode],...fieldNames.map(key=>row.flow[mode][key])]);
  }
  return table(list);
}
export function changesTable(set,index,slug='',include=true){
  const rows=inspectInterval(set,index,slug,include);
  const records=[['owner','repository','scope','start_utc','end_utc','matching','event','reason','old_tag','old_file',
    'old_id','old_count','new_tag','new_file','new_id','new_count','contribution']];
  for(const {slug:project,basis,event,key,delta,before:a,after:b} of rows){
    records.push([set.owner,project,include?'all':'tools',set.records[index-1].sampledAt,set.records[index].sampledAt,
      basis==='id'?'asset-id':'tag-and-name',event,key,a?.tag,a?.name,a?.id,a?.n,b?.tag,b?.name,b?.id,b?.n,delta]);
  }
  return table(records);
}
