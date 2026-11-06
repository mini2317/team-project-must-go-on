import {applyOp,workbenchKinds,startEntry,WORKBENCH_LIMITS} from '../functions/workbench-ops.mjs';
export {workbenchKinds};
// 회의 작업대 (D227): the tool a judgment opens in the meeting, above the map. Everyone edits at once; each change is sent on its
// own, and a teammate's change arrives live without moving my caret.
const id=()=>'w'+Math.random().toString(36).slice(2,10);
const TITLES={scope:'이번 학기 범위 가르기',compare:'기존 프로젝트와 비교하기'},HINTS={scope:'이번 학기에 꼭 만들 것과 뒤로 미룰 것을 나눠요. 미룬 것은 향후 계획으로 남아요.',compare:'같은 항목으로 비교해요. 비어 있는 칸은 아직 모르는 것으로 남아요.'};
const scopeMarkup=(e,{t,esc,icon})=>{const column=(side,label)=>`<section class="scope-column is-${side}"><h5>${t(label)}</h5><ul>${e.items.filter(i=>i.side===side).map(i=>`<li><input data-wb="scope-text" data-id="${esc(i.id)}" maxlength="${WORKBENCH_LIMITS.text}" value="${esc(i.text)}" aria-label="${t(label)}"><button type="button" class="icon-button" data-wb="scope-side" data-id="${esc(i.id)}" data-side="${side==='core'?'later':'core'}" title="${t(side==='core'?'뒤로 미루기':'이번 학기로 옮기기')}" aria-label="${t(side==='core'?'뒤로 미루기':'이번 학기로 옮기기')}">${icon(side==='core'?'next':'back')}</button><button type="button" class="icon-button" data-wb="scope-remove" data-id="${esc(i.id)}" aria-label="${t('지우기')}">${icon('close')}</button></li>`).join('')}</ul><button type="button" class="text" data-wb="scope-add" data-side="${side}">${icon('plus')} ${t('항목 추가')}</button></section>`;return `<div class="scope-columns">${column('core','이번 학기에 만들 것')}${column('later','뒤로 미룰 것')}</div>`;};
const compareMarkup=(e,{t,esc,icon})=>`<div class="compare-scroll"><table class="compare-table"><thead><tr><th scope="col">${t('비교 대상')}</th>${e.criteria.map(c=>`<th scope="col"><span class="compare-head"><input data-wb="criterion-text" data-id="${esc(c.id)}" maxlength="${WORKBENCH_LIMITS.text}" value="${esc(t(c.text))}" aria-label="${t('비교 항목')}"><button type="button" class="icon-button" data-wb="criterion-remove" data-id="${esc(c.id)}" aria-label="${t('비교 항목 지우기')}">${icon('close')}</button></span></th>`).join('')}<th class="compare-add"><button type="button" class="icon-button" data-wb="criterion-add" title="${t('비교 항목 추가')}" aria-label="${t('비교 항목 추가')}">${icon('plus')}</button></th></tr></thead><tbody>${e.rows.map(r=>`<tr class="${r.id==='ours'?'is-ours':''}"><th scope="row">${r.id==='ours'?esc(t(r.name)):`<span class="compare-head"><input data-wb="row-name" data-id="${esc(r.id)}" maxlength="${WORKBENCH_LIMITS.text}" value="${esc(r.name)}" placeholder="${t('프로젝트나 서비스 이름')}" aria-label="${t('비교 대상')}"><button type="button" class="icon-button" data-wb="row-remove" data-id="${esc(r.id)}" aria-label="${t('비교 대상 지우기')}">${icon('close')}</button></span>`}</th>${e.criteria.map(c=>`<td><textarea data-wb="cell" data-id="${esc(r.id)}" data-criterion="${esc(c.id)}" rows="2" maxlength="${WORKBENCH_LIMITS.text}" aria-label="${esc(t(r.name)+' / '+t(c.text))}">${esc(r.cells?.[c.id]||'')}</textarea></td>`).join('')}<td></td></tr>`).join('')}</tbody></table></div><button type="button" class="text" data-wb="row-add">${icon('plus')} ${t('비교 대상 추가')}</button>`;

export function mountMeetingWorkbench(host,{value,meetingId,nodeId,kinds,send,t,esc,icon}){
 let doc=value?.meetingId===meetingId?value:{revision:0,nodes:{}},error='',disposed=false,sending=0,waiting=null;const timers=new Map(),ui={t,esc,icon};
 const entry=kind=>doc.nodes?.[nodeId]?.[kind];
 const setEntry=(kind,next)=>{doc={...doc,nodes:{...doc.nodes,[nodeId]:{...doc.nodes?.[nodeId],[kind]:next}}};};
 function render(){if(disposed)return;const a=host.ownerDocument?.activeElement,f=host.contains?.(a)?{wb:a.dataset.wb,id:a.dataset.id,c:a.dataset.criterion,from:a.selectionStart,to:a.selectionEnd}:null;
  host.innerHTML=kinds.map(kind=>{const e=entry(kind);return `<section class="meeting-workbench" data-kind="${kind}"><header><h4>${icon(kind==='scope'?'calendar':'branch')} ${t(TITLES[kind])}</h4><p>${t(HINTS[kind])}</p></header>${error?`<p role="alert">${esc(error)}</p>`:''}${e?(kind==='scope'?scopeMarkup(e,ui):compareMarkup(e,ui)):`<button type="button" class="primary" data-wb="start" data-kind="${kind}">${t(kind==='scope'?'범위 가르기 시작':'비교표 만들기')}</button>`}</section>`;}).join('');
  if(f){const el=[...host.querySelectorAll(`[data-wb="${f.wb}"]`)].find(x=>x.dataset.id===f.id&&x.dataset.criterion===f.c);el?.focus?.();el?.setSelectionRange?.(f.from,f.to);}
 }
 async function push(kind,op){sending++;try{const result=await send({meetingId,nodeId,kind,op});error='';take(result.workbench);}catch(err){error=err.message;render();}finally{sending--;if(!sending&&waiting){const w=waiting;waiting=null;take(w);}}}
 // My own change shows at once; the saved state follows.
 function act(kind,op,draw=true){try{setEntry(kind,applyOp(kind,entry(kind),op));}catch{return;}if(draw)render();void push(kind,op);}
 function take(next){if(disposed||!next||next.meetingId!==meetingId||next.revision<=(doc.revision||0))return;if(sending||timers.size){waiting=next;return;}doc=next;render();}
 const kindOf=el=>el.closest('[data-kind]')?.dataset.kind;
 const later=(key,fn)=>{clearTimeout(timers.get(key));timers.set(key,setTimeout(()=>{timers.delete(key);fn();},500));};
 host.addEventListener('input',e=>{const el=e.target,w=el.dataset?.wb,k=kindOf(el),i=el.dataset?.id,v=el.value;if(!w)return;
  const op=w==='scope-text'?{type:'text',id:i,text:v}:w==='criterion-text'?{type:'criterion-text',id:i,text:v}:w==='row-name'?{type:'row-name',id:i,name:v}:w==='cell'?{type:'cell',id:i,criterion:el.dataset.criterion,text:v}:null;
  if(op){try{setEntry(k,applyOp(k,entry(k),op));}catch{return;}later(`${w}:${i}:${el.dataset.criterion||''}`,()=>void push(k,op));}});
 host.addEventListener('click',e=>{const el=e.target.closest?.('button[data-wb]');if(!el)return;const w=el.dataset.wb,k=kindOf(el),i=el.dataset.id;
  if(w==='start'){setEntry(k,startEntry(k));render();void push(k,{type:'start'});return;}
  if(w==='scope-add'){const n=id();act(k,{type:'add',id:n,text:'',side:el.dataset.side});[...host.querySelectorAll('[data-wb="scope-text"]')].find(x=>x.dataset.id===n)?.focus();return;}
  if(w==='scope-side')return act(k,{type:'side',id:i,side:el.dataset.side});
  if(w==='scope-remove')return act(k,{type:'remove',id:i});
  if(w==='criterion-add'){const n=id();act(k,{type:'criterion-add',id:n,text:''});[...host.querySelectorAll('[data-wb="criterion-text"]')].find(x=>x.dataset.id===n)?.focus();return;}
  if(w==='criterion-remove')return act(k,{type:'criterion-remove',id:i});
  if(w==='row-add'){const n=id();act(k,{type:'row-add',id:n,name:''});[...host.querySelectorAll('[data-wb="row-name"]')].find(x=>x.dataset.id===n)?.focus();return;}
  if(w==='row-remove')return act(k,{type:'row-remove',id:i});});
 render();
 return {host,key:`${meetingId}:${nodeId}`,meetingId,receive:take,dirty:()=>timers.size>0||sending>0,dispose(){for(const t2 of timers.values())clearTimeout(t2);disposed=true;}};
}
// Read-only, on the map and in records.
export function renderWorkbench(w,{t,esc}){
 if(!w)return '';const parts=[];
 if(w.scope?.items?.length){const of=side=>w.scope.items.filter(i=>i.side===side&&i.text.trim());parts.push(`<section class="inspector-section"><h4>${t('이번 학기에 만들 것')}</h4><ul class="scope-readonly">${of('core').map(i=>`<li data-content-text>${esc(i.text)}</li>`).join('')||`<li>${t('아직 없어요')}</li>`}</ul>${of('later').length?`<h4>${t('뒤로 미룬 것')}</h4><ul class="scope-readonly">${of('later').map(i=>`<li data-content-text>${esc(i.text)}</li>`).join('')}</ul>`:''}</section>`);}
 const c=w.compare;if(c?.rows?.length&&c.criteria?.length)parts.push(`<section class="inspector-section"><h4>${t('기존 프로젝트와 비교')}</h4><div class="compare-scroll"><table class="compare-table is-readonly"><thead><tr><th scope="col">${t('비교 대상')}</th>${c.criteria.map(x=>`<th scope="col">${esc(t(x.text))}</th>`).join('')}</tr></thead><tbody>${c.rows.map(r=>`<tr class="${r.id==='ours'?'is-ours':''}"><th scope="row">${esc(t(r.name))}</th>${c.criteria.map(x=>`<td data-content-text>${esc(r.cells?.[x.id]||'')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`);
 return parts.join('');
}
