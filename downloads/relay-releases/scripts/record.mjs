// Portable snapshots contain only public release metadata. Import by
// projection so local paths, traffic and unrelated API fields never travel.
export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_REPOS = 8;
export const MAX_RELEASES = 1000;
export const MAX_FILES = 20000;
export const LABELS = {file:'发布文件',check:'校验与签名',manifest:'来源与清单'};

export function repoName(s) {
  if(typeof s!=='string' || s.length>140) throw Error('请填写 owner/repo 格式的公开仓库名称。');
  const parts=s.trim().toLowerCase().split('/');
  const [owner,slug]=parts;
  if(parts.length!==2 || owner.length>39 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(owner) ||
     !/^[a-z0-9_.-]{1,100}$/u.test(slug) || slug==='.' || slug==='..')
    throw Error('请填写 owner/repo 格式的公开仓库名称，勿粘贴网址或令牌。');
  return {owner,slug};
}

export function scope(names) {
  if(!Array.isArray(names)||!names.length||names.length>MAX_REPOS)
    throw Error('一次填写同一账号的 1 至 '+MAX_REPOS+' 个仓库。');
  const parsed=names.map(repoName);
  const owner=parsed[0].owner, slugs=parsed.map(r=>r.slug);
  if(parsed.some(row=>row.owner!==owner))throw Error('请分开查询不同账号的仓库。');
  if(new Set(slugs).size!==slugs.length)throw Error('仓库名称重复。');
  return {owner,slugs:slugs.sort()};
}

export function instant(s) {
  if(typeof s==='string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/u.test(s)){
    const ms=Date.parse(s);
    if(Number.isFinite(ms) && new Date(s.slice(0,10)+'T00:00:00Z').toISOString().slice(0,10)===s.slice(0,10))return ms;
  }
  throw Error('记录缺少有效日期、时间或时区。');
}

export function count(n) {
  if(!Number.isSafeInteger(n) || n<0)throw Error('下载次数缺失或超出可精确表示的范围。');
  return n;
}
export function identity(n) {
  if(!Number.isSafeInteger(n) || n<1)throw Error('发布或附件缺少有效的数字 ID。');
  return n;
}
function label(s) {
  if(typeof s!=='string'||!s.trim()||s.length>255||!s.isWellFormed()||
    /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(s))
    throw Error('标签或文件名为空、过长或包含控制字符。');
  return s;
}

// Classification is an explicit filename heuristic, never a content probe.
export function assetType(name,schema=2) {
  if(/^sources\.json$/iu.test(name))return 'manifest';
  if(/^(?:sha(?:1|256|512)sums?|checksums?|md5sums?)(?:[._-].*)?$|\.(?:sha256|sha512|md5|sig|asc)$/iu.test(name))return 'check';
  if(schema===2){
    if(/(?:^|[._-])(?:sbom|spdx|cdx|intoto|provenance)(?:[._-].*)?\.(?:jsonl?|xml|yaml|yml|spdx)$|\.(?:spdx|sbom)$/iu.test(name))return 'manifest';
    if(/^(?:sha(?:1|224|256|384|512)|md5)[._-]?(?:sums?|checksums?)(?:[._-].*)?$|\.(?:sha1|sha224|sha384|sha256sum|sha512sum|minisig|sigstore|sigstore\.json|gpg|sha(?:256|512)\.txt)$/iu.test(name))return 'check';
  }
  return 'file';
}

function unique(set,value,text) {
  if(set.has(value))throw Error(text+(text.endsWith('ID')?' ':'')+'重复，请检查记录是否完整。');
  set.add(value);
}
const order=(a,b)=>a<b?-1:a>b?1:0;

// In schema 1 assets were [name,count]. Never invent an ID for an old file.
// Schema 2 adds release ID and prerelease status and stores [name,count,id].
export function snapshot({owner,sampledAt,repos,schema=2}) {
  if(schema!==1&&schema!==2)throw Error('不支持此记录版本。');
  if(!Array.isArray(repos)||!repos.length||repos.length>MAX_REPOS || typeof owner!=='string')
    throw Error('记录中缺少仓库或仓库过多。');
  const at=instant(sampledAt);
  const names=repos.map(r=>{
    if(typeof r?.slug!=='string'||r.slug!==r.slug.trim()||owner!==owner.trim())throw Error('仓库名称无效。');
    return owner+'/'+r.slug;
  });
  const group=scope(names);
  const totals={versions:0,files:0,downloads:0,auxiliary:0};
  const result=repos.map((repo,index)=>{
    const slug=repoName(names[index]).slug;
    if(!Array.isArray(repo.releases)||repo.releases.length>MAX_RELEASES)throw Error('版本缺失或单个仓库超过 1000 个版本。');
    const tags=new Set(), releaseIds=new Set(), assetIds=new Set();
    const releases=repo.releases.map(release=>{
      const version=label(release?.version);
      unique(tags,version,'版本标签');
      if(instant(release.at)>at)throw Error('版本发布时间晚于记录时间，请检查系统时钟。');
      const row={version,at:release.at};
      if(schema===2){
        row.id=identity(release.id);
        unique(releaseIds,row.id,'发布 ID');
        if(typeof release.pre!=='boolean')throw Error('记录缺少预发布标记。');
        row.pre=release.pre;
      }
      if(!Array.isArray(release.assets))throw Error('版本缺少附件列表。');
      totals.versions++;
      const files=new Set();
      row.assets=release.assets.map(tuple=>{
        if(!Array.isArray(tuple)||tuple.length!==schema+1)throw Error('附件字段不完整。');
        const name=label(tuple[0]), n=count(tuple[1]), item=[name,n];
        unique(files,name,'同一版本的文件名');
        if(schema===2){
          const id=identity(tuple[2]);
          unique(assetIds,id,'附件 ID');
          item.push(id);
        }
        if(++totals.files>MAX_FILES)throw Error('附件超过 2 万个，请缩小仓库范围。');
        totals.downloads=count(totals.downloads+n);
        if(assetType(name,schema)!=='file')totals.auxiliary+=n;
        return item;
      }).sort((a,b)=>order(a[0],b[0]));
      return row;
    }).sort((a,b)=>instant(b.at)-instant(a.at)||order(a.version,b.version));
    return {slug,releases};
  }).sort((a,b)=>order(a.slug,b.slug));
  return {kind:'github-release-downloads',schema,owner:group.owner,sampledAt,repos:result,totals};
}

export function validated(raw) {
  if(raw?.kind!=='github-release-downloads' || ![1,2].includes(raw.schema))
    throw Error('请选择此工具导出的完整记录 JSON。');
  const record=snapshot(raw);
  if(Object.entries(record.totals).some(([k,v])=>raw.totals?.[k]!==v))
    throw Error('记录总数和附件明细不符，请重新导出。');
  return record;
}
export function decodeRecord(bytes) {
  if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.byteLength>MAX_BYTES)
    throw Error('请选择非空、大小不超过 2 MiB 的 JSON 记录。');
  let raw;
  try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
  catch{throw Error('记录必须是完整的 UTF-8 JSON 文件。');}
  return validated(raw);
}
export function encodeRecord(record) {
  const text=JSON.stringify(validated(record))+'\n';
  if(new TextEncoder().encode(text).length>MAX_BYTES)throw Error('超过 2 MiB，请减少仓库数量。');
  return text;
}
