// Only preset IDs can be shared. No path or byte in a ZIP comes from a URL.
export function orderedNames(cards,values){
  if(!Array.isArray(values)||values.length>cards.length||new Set(values).size!==values.length)
    throw Error('Invalid selection');
  const names=cards.map(c=>c.id).filter(id=>values.includes(id));
  if(names.length!==values.length)throw Error('Unknown skill');
  return names;
}
export function fromLink(bundle,hash){
  const {cards,presets}=bundle;
  const fallback={language:'zh',names:orderedNames(cards,presets[0].ids)};
  if(hash===''||hash==='#')return fallback;
  const invalid={language:'zh',names:[],invalid:true};
  if(typeof hash!=='string'||hash.length>220)return invalid;
  const match=/^#(zh|en)(?:\/([a-z,-]+))?$/u.exec(hash);
  if(!match)return invalid;
  const [,language,key]=match;
  const preset=presets.find(p=>p.id===key);
  if(!key)return {...fallback,language};
  const ids=preset?preset.ids:key==='none'?[]:key.split(',');
  try{return {language,names:orderedNames(cards,ids)};}
  catch{return {...invalid,language};}
}
export function toHash(bundle,language,names){
  if(!['en','zh'].includes(language))throw Error('Unknown language');
  return '#'+language+'/'+(orderedNames(bundle.cards,names).join(',')||'none');
}

const decode=data=>{
  const binary=atob(data);
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return bytes;
};
function fragments(bundle,values){
  const names=orderedNames(bundle.cards,values).sort();
  if(!names.length)throw Error('Pick a skill');
  // This order matches scripts/zip.mjs, including the top-level README.
  return [bundle.readme,...names.map(id=>bundle.guides[id]),...names.map(id=>bundle.skills[id])];
}
export function selectionInfo(bundle,values){
  let size=22,count=0;
  for(const block of fragments(bundle,values)){
    size+=block.size;
    count+=block.entries.length;
  }
  if(!Number.isSafeInteger(size)||size>2*1024*1024||!count||count>1000)throw Error('Invalid package size');
  return {size,count};
}

// Join prebuilt, allowlisted sections. Only central-directory offsets and
// the final ZIP record need to change. No file picker, parser or extraction.
export function selectedZip(bundle,values){
  const {size,count}=selectionInfo(bundle,values);
  const chunks=fragments(bundle,values);
  const out=new Uint8Array(size);
  const view=new DataView(out.buffer);
  const offsets=[];
  let pos=0;
  for(const block of chunks){
    const data=decode(block.local);
    offsets.push(pos);
    out.set(data,pos);
    pos+=data.length;
  }
  const centralStart=pos;
  for(const [i,block] of chunks.entries()){
    const dir=decode(block.central);
    out.set(dir,pos);
    for(const index of block.entries){
      const at=pos+index;
      if(index<0||index+46>dir.length||view.getUint32(at,true)!==0x02014b50)throw Error('Invalid directory');
      const local=offsets[i]+view.getUint32(at+42,true);
      if(local>=centralStart||view.getUint32(local,true)!==0x04034b50)throw Error('Invalid file');
      view.setUint32(at+42,local,true);
    }
    pos+=dir.length;
  }
  if(pos!==size-22)throw Error('Package length changed');
  view.setUint32(pos,0x06054b50,true);
  view.setUint16(pos+8,count,true);
  view.setUint16(pos+10,count,true);
  view.setUint32(pos+12,pos-centralStart,true);
  view.setUint32(pos+16,centralStart,true);
  return out;
}
