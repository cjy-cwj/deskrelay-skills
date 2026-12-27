// Browser/Node ZIP writer for the fixed export names. Only UTF-8 text
// produced by the packet builder enters this uncompressed ZIP.
const allowed=new Set(['worksheet.html','answer-card.html','questions.json','answers.html','report.html','mistakes.json','skipped.json','review.md']);
const aggregated=new Set(['summary.html','by-question.csv']);
const crcTable = Uint32Array.from({length:256},(_,i)=>{
  for (let n=0;n<8;n++) i=(i>>>1)^((i&1)?0xedb88320:0);
  return i>>>0;
});
export function checksum(bytes) {
  let crc=0xffffffff;
  for (const value of bytes) crc=(crc>>>8)^crcTable[(crc^value)&255];
  return (crc^0xffffffff)>>>0;
}

export function packetBytes(files) {
  if (!(files instanceof Map) || !files.size || files.size>allowed.size) throw Error('导出内容为空或数量异常');
  const names=[...aggregated].some(name=>files.has(name))?aggregated:allowed;
  const utf8=new TextEncoder(), chunks=[], headers=[];
  let offset=0, headerSize=0;
  for (const [file,text] of files) {
    if (!names.has(file) || typeof text!=='string') throw Error('导出文件名或类型不在清单中');
    const body=utf8.encode(text), name=utf8.encode(file);
    if (offset+body.length>12*1024*1024) throw Error('本组内容过长，请分组导出');
    const local=new Uint8Array(30), index=new Uint8Array(46);
    const a=new DataView(local.buffer), b=new DataView(index.buffer);
    a.setUint32(0,0x04034b50,true);
    a.setUint16(4,20,true);
    a.setUint16(6,0x0800,true);
    a.setUint16(12,0x5c21,true);
    a.setUint32(14,checksum(body),true);
    a.setUint32(18,body.length,true);
    a.setUint32(22,body.length,true);
    a.setUint16(26,name.length,true);
    b.setUint32(0,0x02014b50,true);
    b.setUint16(4,20,true);
    index.set(local.subarray(4),6);
    b.setUint32(42,offset,true);
    chunks.push(local,name,body);
    headers.push(index,name);
    offset+=local.length+name.length+body.length;
    headerSize+=index.length+name.length;
  }
  const all=new Uint8Array(offset+headerSize+22);
  let cursor=0;
  for (const bytes of [...chunks,...headers]) {all.set(bytes,cursor);cursor+=bytes.length;}
  const end=new DataView(all.buffer,cursor,22);
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,files.size,true);
  end.setUint16(10,files.size,true);
  end.setUint32(12,headerSize,true);
  end.setUint32(16,offset,true);
  return all;
}
