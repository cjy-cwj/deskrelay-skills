import {scope,snapshot,encodeRecord,identity,MAX_RELEASES,MAX_FILES} from './record.mjs';

const pageSize=100;
const apiRoot='https://api.github.com/repos/';
const tooLarge=()=>Error('响应过大或分页过多，本次未生成记录。请减少仓库数量。');
const malformed=()=>Error('GitHub 返回的发布信息不完整，本次未生成记录。');

async function jsonPage(response,budget){
  const reader=response.body?.getReader();
  if(!reader)throw malformed();
  let size=0;
  const parts=[];
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      budget.left-=value.byteLength;
      if(size>12*1024*1024||budget.left<0){
        await reader.cancel();
        throw tooLarge();
      }
      parts.push(value);
    }
  } finally {reader.releaseLock();}
  let data;
  try {
    const bytes=new Uint8Array(size);
    let pos=0;
    for(const part of parts){bytes.set(part,pos);pos+=part.length;}
    data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  }catch{throw malformed();}
  if(!Array.isArray(data)||data.length>pageSize)throw malformed();
  return data;
}

async function pages(path,limit,context){
  const {fetcher,signal,budget}=context;
  const rows=[];
  for(let number=1;number<=Math.ceil(limit/pageSize)+1;number++){
    if(++budget.calls>32)throw tooLarge();
    const url=apiRoot+path+'?per_page='+pageSize+'&page='+number;
    let response;
    try{
      response=await fetcher(url,{signal,method:'GET',credentials:'omit',cache:'no-store',
        redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/vnd.github+json'}});
    }catch{
      if(signal?.aborted)throw Error('读取中止或超时，本次未生成记录。');
      throw Error('无法连接 GitHub，或仓库发生跳转。请使用当前公开仓库名。');
    }
    if(response.status!==200 || response.redirected){
      if(response.status===404)throw Error('公开仓库或版本不存在，请核对仓库名与访问范围。');
      if(response.status===403||response.status===429)throw Error('GitHub 暂时限制公开请求，请稍后再试或打开已保存的记录。');
      throw Error('GitHub 返回 HTTP '+response.status+'，本次未生成记录。');
    }
    const data=await jsonPage(response,budget);
    if(rows.length+data.length>limit)throw tooLarge();
    rows.push(...data);
    // Only inspect pagination flags. Never follow a URL from the response,
    // an attachment, release text or a previously imported snapshot.
    const link=response.headers.get('link');
    const more=/\brel\s*=\s*"?next\b/iu.test(link??'');
    if(more&&!data.length)throw malformed();
    if(!more && (link || data.length<pageSize))return rows;
  }
  throw tooLarge();
}

async function oneRepository(owner,slug,context){
  const path=owner+'/'+slug+'/releases';
  const records=await pages(path,MAX_RELEASES,context);
  const releases=[];
  for(const item of records){
    if(item?.draft===true)continue;
    if(item?.draft!==false || !item.published_at || !Array.isArray(item.assets))throw malformed();
    const id=identity(item.id);
    let assets=item.assets;
    // Use the dedicated list for long embedded arrays, including releases
    // with many platforms. Do not silently accept a truncated first page.
    if(assets.length>=30) {
      const all=await pages(path+'/'+id+'/assets',MAX_FILES,context);
      const full=new Map(all.map(a=>[a.id,a.name]));
      if(assets.some(a=>!full.has(a.id)||full.get(a.id)!==a.name))throw malformed();
      assets=all;
    }
    const uploaded=[];
    for(const a of assets){
      if(a?.state==='starter')continue;
      if(a?.state!=='uploaded')throw malformed();
      uploaded.push([a.name,a.download_count,a.id]);
      if(++context.budget.files>MAX_FILES)throw tooLarge();
    }
    releases.push({id,version:item.tag_name,at:item.published_at,pre:item.prerelease,assets:uploaded});
  }
  return {slug,releases};
}

export async function publicRecord(names,{fetcher=fetch,signal,clock=()=>new Date().toISOString()}={}){
  const {owner,slugs}=scope(names);
  const timeout=AbortSignal.timeout(45000);
  const context={fetcher,signal:signal?AbortSignal.any([signal,timeout]):timeout,
    budget:{files:0,calls:0,left:32*1024*1024}};
  const repos=[];
  for(const slug of slugs){
    try{repos.push(await oneRepository(owner,slug,context));}
    catch(e){
      if(context.signal.aborted)throw Error('读取中止或超时，本次未生成记录。');
      throw Error(owner+'/'+slug+' · '+e.message);
    }
  }
  const doc=snapshot({owner,repos,sampledAt:clock()});
  encodeRecord(doc);
  return doc;
}
