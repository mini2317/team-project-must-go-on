// 회의 작업대 (D227): what a meeting does with a judgment beyond adopting it. A 범위 judgment is split into what this semester
// builds and what waits; a 차별점 judgment becomes a table comparing the same items across existing projects. Every member edits
// it during the meeting, one small change at a time, so two people working on different cells do not collide. Shared by the
// browser (optimistic edits) and Functions (the same change, validated).
export const WORKBENCH_LIMITS={items:30,criteria:10,rows:8,text:300};
export const DEFAULT_CRITERIA=['대상 사용자','핵심 기능','한계','오픈소스 활용'];
// Which tool a node opens. A proposal nobody answered these for can still decide them from its problem node.
export const workbenchKinds=(role,{root=false,roles=[]}={})=>role==='feasibility'?['scope']:role==='difference'?['compare']:root&&role==='problem'?[...(roles.includes('feasibility')?[]:['scope']),...(roles.includes('difference')?[]:['compare'])]:[];
const items=text=>String(text||'').split(/\r?\n|,|、/).map(s=>s.replace(/^[\s\-*•\d.)]+/,'').trim()).filter(Boolean).slice(0,WORKBENCH_LIMITS.items);
export function startEntry(kind,text='',makeId=i=>`s${i}`){
  if(kind==='scope')return {items:items(text).map((s,i)=>({id:makeId(i),text:s.slice(0,WORKBENCH_LIMITS.text),side:'core'}))};
  return {criteria:DEFAULT_CRITERIA.map((s,i)=>({id:makeId(i),text:s})),rows:[{id:'ours',name:'우리 프로젝트',cells:{}}]};
}
const bad=()=>{throw Error('Invalid workbench change');};
const validId=v=>typeof v==='string'&&/^[\w-]{1,40}$/.test(v),validText=v=>typeof v==='string'&&v.length<=WORKBENCH_LIMITS.text;
const swap=(list,id,change)=>{if(!list.some(x=>x.id===id))bad();return list.map(x=>x.id===id?change(x):x);};
export function applyOp(kind,entry,op){
  if(!op||typeof op!=='object')bad();
  if(kind==='scope'){
    const list=entry?.items||[];
    if(op.type==='add'){if(!validId(op.id)||!validText(op.text)||!['core','later'].includes(op.side)||list.length>=WORKBENCH_LIMITS.items||list.some(x=>x.id===op.id))bad();return {items:[...list,{id:op.id,text:op.text,side:op.side}]};}
    if(op.type==='text'){if(!validText(op.text))bad();return {items:swap(list,op.id,x=>({...x,text:op.text}))};}
    if(op.type==='side'){if(!['core','later'].includes(op.side))bad();return {items:swap(list,op.id,x=>({...x,side:op.side}))};}
    if(op.type==='remove')return {items:list.filter(x=>x.id!==op.id)};
    bad();
  }
  const criteria=entry?.criteria||[],rows=entry?.rows||[];
  if(op.type==='criterion-add'){if(!validId(op.id)||!validText(op.text)||criteria.length>=WORKBENCH_LIMITS.criteria||criteria.some(x=>x.id===op.id))bad();return {criteria:[...criteria,{id:op.id,text:op.text}],rows};}
  if(op.type==='criterion-text'){if(!validText(op.text))bad();return {criteria:swap(criteria,op.id,x=>({...x,text:op.text})),rows};}
  if(op.type==='criterion-remove')return {criteria:criteria.filter(x=>x.id!==op.id),rows:rows.map(r=>{const {[op.id]:gone,...cells}=r.cells||{};return {...r,cells};})};
  if(op.type==='row-add'){if(!validId(op.id)||!validText(op.name)||rows.length>=WORKBENCH_LIMITS.rows||rows.some(x=>x.id===op.id))bad();return {criteria,rows:[...rows,{id:op.id,name:op.name,cells:{}}]};}
  if(op.type==='row-name'){if(!validText(op.name)||op.id==='ours')bad();return {criteria,rows:swap(rows,op.id,x=>({...x,name:op.name}))};}
  if(op.type==='row-remove'){if(op.id==='ours')bad();return {criteria,rows:rows.filter(x=>x.id!==op.id)};}
  if(op.type==='cell'){if(!validText(op.text)||!criteria.some(c=>c.id===op.criterion))bad();return {criteria,rows:swap(rows,op.id,x=>({...x,cells:{...x.cells,[op.criterion]:op.text}}))};}
  bad();
}
const line=v=>String(v||'').replace(/\s+/g,' ').replace(/\|/g,'/').trim();
// The outcome as Markdown, for the map document and the slides. Empty cells stay visible as what is still unknown.
export function workbenchMarkdown(w,t=x=>x){
  const out=[];
  if(w?.scope?.items?.length){const of=side=>w.scope.items.filter(i=>i.side===side&&i.text.trim()).map(i=>line(i.text));if(of('core').length)out.push(`- ${t('이번 학기에 만들 것')}: ${of('core').join(', ')}`);if(of('later').length)out.push(`- ${t('뒤로 미룬 것')}: ${of('later').join(', ')}`);}
  const c=w?.compare;if(c?.rows?.length&&c.criteria?.length&&(c.rows.length>1||c.rows.some(r=>Object.values(r.cells||{}).some(v=>v.trim())))){
    out.push('',`| ${t('비교 대상')} | ${c.criteria.map(x=>line(x.text)).join(' | ')} |`,`|${' --- |'.repeat(c.criteria.length+1)}`,...c.rows.map(r=>`| ${line(t(r.name))} | ${c.criteria.map(x=>line(r.cells?.[x.id])||'-').join(' | ')} |`));
  }
  return out;
}
