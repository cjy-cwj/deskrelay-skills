import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { selected } from './combinations.mjs';

const template=readFileSync(new URL('./map.html',import.meta.url),'utf8').replaceAll('\r\n','\n');
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const tr=(en,zh)=>'<span lang="en">'+en+'</span><span lang="zh-Hans">'+zh+'</span>';
const status={
  stable:tr('Always covered','全部命中'),
  regression:tr('Lost after edits','改后缺失'),
  masked:tr('Failure hidden in final','部分组合会漏'),
  recovered:tr('Now covered','已恢复'),
  preexisting:tr('Failed before and after','改动前后都漏')
};
const reasons={
  covered:tr('Approved source and line found','指定来源和原句都在'),
  'source-missing':tr('Approved source absent','缺指定来源'),
  'line-missing':tr('No approved hit has the line','指定来源里缺原句'),
  'incomplete-match':tr('Incomplete query match','查询词未全部命中')
};

export function renderPage({changes,cases,runs,decision},{links=true,zh=false}={}) {
  const full=runs.length-1;
  const names=ids=>ids.map(id=>'<bdi>'+esc(id)+'</bdi>').join(' + ');
  const label=mask=>mask===0?tr('Original','原稿'):names(selected(changes,mask));
  const columns=cases.map(test=>'<th scope="col">'+esc(test.id)+'</th>').join('');
  const cells=runs.map(({mask,cases:rows})=>{
    const hits=cases.map(({id},i)=>{
      const {pass}=rows[id];
      const text=pass?tr('Pass','通过'):tr('Hold','拦下');
      return '<td><a class="pill '+(pass?'ok':'no')+'" href="#r'+mask+'-'+i+'">'+text+' ↘</a></td>';
    }).join('');
    return '<tr'+(mask===full?' class="last"':'')+'><th scope="row">'+label(mask)+'</th>'+hits+'</tr>';
  }).join('');
  const cards=changes.map(({card,from,to,line,id})=>
    '<article><b>'+esc(id)+'</b><small>'+esc(card)+' · L'+line+'</small>'+
    '<div class="minus">− '+esc(from)+'</div><div class="plus">+ '+esc(to)+'</div></article>').join('');
  const findings=decision.review.map(({status:key,id,minimal})=>
    '<div class="finding"><b>'+esc(id)+'</b>'+status[key]+(minimal.length?
      '<small>'+tr('Smallest by inclusion','不能再删减的失败组合')+'</small><ul>'+
      minimal.map(mask=>'<li>'+label(mask)+'</li>').join('')+'</ul>':'')+'</div>').join('');
  const revert=decision.rollback.map(({keep,remove})=>
    '<li>'+tr('Remove ','撤回 ')+names(remove)+' <i>→</i> '+tr('keep ','保留 ')+label(keep)+'</li>').join('');
  const advice=decision.green?tr('The full set passes every check. Look for failures in partial releases too.',
    '全部改动合在一起通过。若分批发布，还要看中间组合。'):
    revert?'<ul>'+revert+'</ul><p>'+tr('Each option passes every saved query with the fewest edits undone. No files were changed.',
      '每个选项都能让全部查询通过，撤回项数最少。原稿未改动。')+'</p>':
      tr('No tested combination meets every requirement. Review the original and the checks.',
        '没有任何组合能满足全部要求。请先看原稿和检查规则。');
  function evidence(run,test,index) {
    const row=run.cases[test.id];
    const path=run.dir+'/evidence/'+test.id;
    assert.match(path,/^[a-z0-9-]+\/evidence\/[a-z0-9-]+$/);
    const items=row.hits.map(hit=>
      '<li><span class="src">'+esc(hit.source)+' · '+esc(hit.locator)+'</span>'+
      '<span class="tags">'+(hit.approved?tr('Approved','指定来源'):tr('Other source','其他来源'))+
      ' · '+(hit.hasLine?tr('Line present','含原句'):tr('No line','无原句'))+'</span></li>').join('');
    const detail='<details><summary>'+tr('Image and receipt','镜像和回执')+'</summary>'+
      '<code>sha256 '+esc(run.pin.sha256)+'</code><code>stateRoot '+esc(run.pin.stateRoot)+'</code>'+
      '<code>receiptId '+esc(row.receiptId)+'</code><code>bundleSha256 '+esc(row.bundleSha256)+'</code>'+
      (links?'<a href="'+path+'.receipt.json">'+tr('Receipt JSON','回执原文')+'</a> · <a href="'+path+
      '.output.json">'+tr('Verify and cite','核验与引用输出')+'</a>':'')+'</details>';
    return '<section class="record" id="r'+run.mask+'-'+index+'"><div class="ruler"><b>'+
      label(run.mask)+' / '+esc(test.id)+'</b><a href="#grid">'+tr('All subsets','全部组合')+' ↑</a></div>'+
      '<h3>'+reasons[row.reason]+'</h3><p>'+tr('Find','查询')+' <q>'+esc(test.query)+'</q> · '+
      tr('Top ','前 ')+test.limit+tr(' hits',' 条')+' · '+tr('Match','匹配')+' '+esc(row.match)+'</p>'+
      '<blockquote>'+esc(test.line)+'</blockquote><p>'+tr('Allowed','指定')+' · '+test.sources.map(esc).join(', ')+'</p>'+
      (items?'<ol>'+items+'</ol>':'<p>'+tr('No results','无结果')+'</p>')+detail+'</section>';
  }
  const records=runs.map(run=>cases.map((item,i)=>evidence(run,item,i)).join('')).join('');
  const slots={columns,cells,cards,findings,records,advice,zh:zh?' checked':'',lang:zh?'zh-Hans':'en',
    state:decision.green?'ok':'no',verdict:decision.green?tr('Pass','通过'):tr('Hold','拦下'),
    count:runs.length,receipts:runs.length*cases.length};
  return template.replace(/@@([a-z]+)@@/g,(_,key)=>{
    assert.ok(Object.hasOwn(slots,key));
    return slots[key];
  });
}
