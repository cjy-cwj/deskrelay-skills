import {MAX_BYTES,validated} from '../relay-releases/scripts/record.mjs';

// DeskRelay's two record bundles use a fixed stored ZIP32 layout. No general
// decompressor, path resolution, filesystem writes or per-entry allocation.
export const maxRecords=60;
export const maxInputBytes=12*1024*1024;
export const failure=(code,position)=>Object.assign(new Error(code),{code,position});
const maxNameBytes=32;
export const zipAllowance=22+maxRecords*(30+46+2*maxNameBytes);
const allowedName=/^(?:snapshot-\d{1,2}-\d{4}-\d{2}-\d{2}|downloads-\d{17})\.json$/u;

const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
function checksum(bytes){
  let value=0xffffffff;
  for(const byte of bytes)value=(value>>>8)^crcTable[(value^byte)&255];
  return (value^0xffffffff)>>>0;
}

// Rebuilding just the headers lets us check every fixed field, both copies
// of the names, CRCs, offsets, directory size and end record on import.
function parts(files){
  const local=[],directory=[];
  let start=0,indexBytes=0;
  for(const {name,data} of files){
    const header=new Uint8Array(30),central=new Uint8Array(46);
    const a=new DataView(header.buffer),b=new DataView(central.buffer);
    a.setUint32(0,0x04034b50,true);
    a.setUint16(4,20,true);
    a.setUint16(6,0x0800,true);
    a.setUint16(12,0x5821,true);
    a.setUint32(14,checksum(data),true);
    a.setUint32(18,data.length,true);
    a.setUint32(22,data.length,true);
    a.setUint16(26,name.length,true);
    b.setUint32(0,0x02014b50,true);
    b.setUint16(4,20,true);
    central.set(header.subarray(4),6);
    b.setUint32(42,start,true);
    local.push(header,name,data);
    directory.push(central,name);
    start+=header.length+name.length+data.length;
    indexBytes+=central.length+name.length;
  }
  const end=new Uint8Array(22),view=new DataView(end.buffer);
  view.setUint32(0,0x06054b50,true);
  view.setUint16(8,files.length,true);
  view.setUint16(10,files.length,true);
  view.setUint32(12,indexBytes,true);
  view.setUint32(16,start,true);
  return [...local,...directory,end];
}

export function unpackSnapshots(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<22)throw failure('archive');
  if(bytes.length>maxInputBytes+zipAllowance)throw failure('totalSize');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const files=[];
  let pos=0,total=0,previous='';
  while(pos+30<=bytes.length&&view.getUint32(pos,true)===0x04034b50){
    if(files.length>=maxRecords)throw failure('quantity');
    const n=view.getUint16(pos+26,true),length=view.getUint32(pos+18,true);
    const start=pos+30+n,end=start+length;
    if(!n||n>maxNameBytes||view.getUint16(pos+8,true)!==0||view.getUint16(pos+28,true)!==0||
       length!==view.getUint32(pos+22,true)||end>bytes.length)throw failure('archive');
    if(!length||length>MAX_BYTES)throw failure('size',files.length+1);
    if((total+=length)>maxInputBytes)throw failure('totalSize');
    const name=bytes.subarray(pos+30,start),label=String.fromCharCode(...name);
    if(!allowedName.test(label)||label<=previous)throw failure('archive');
    previous=label;
    files.push({name,data:bytes.subarray(start,end)});
    pos=end;
  }
  if(files.length<2)throw failure('archive');
  pos=0;
  for(const chunk of parts(files)){
    // Local names and data are already views at the correct input offset.
    const inPlace=chunk.buffer===bytes.buffer&&chunk.byteOffset===bytes.byteOffset+pos;
    if(!inPlace&&chunk.some((byte,i)=>byte!==bytes[pos+i]))throw failure('archive');
    pos+=chunk.length;
  }
  if(pos!==bytes.length)throw failure('archive');
  return files.map(file=>file.data);
}

// Always project onto the known schema before export. Sequence numbers keep
// different observations on the same UTC day distinct.
export function packSnapshots(records){
  if(records.length<2||records.length>maxRecords)throw failure('quantity');
  const encoder=new TextEncoder();
  let total=0;
  const files=records.map((raw,i)=>{
    const record=validated(raw);
    const label='snapshot-'+String(i+1).padStart(2,'0')+'-'+record.sampledAt.slice(0,10)+'.json';
    if(!allowedName.test(label))throw failure('malformed',i+1);
    const data=encoder.encode(JSON.stringify(record)+'\n');
    if(data.length>MAX_BYTES)throw failure('size',i+1);
    if((total+=data.length)>maxInputBytes)throw failure('totalSize');
    return {name:encoder.encode(label),data};
  });
  const chunks=parts(files);
  const result=new Uint8Array(chunks.reduce((n,chunk)=>n+chunk.length,0));
  let pos=0;
  for(const chunk of chunks){result.set(chunk,pos);pos+=chunk.length;}
  return result;
}
