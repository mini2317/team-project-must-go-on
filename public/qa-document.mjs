import {mountDocumentWriters,focusWriting} from './document-writer.mjs';

// 예상 질문: one document the team writes together — each question with the team's answer. Typing saves on its own;
// a teammate's save arrives live. Two people editing the same question: the later save wins for that question (no CRDT).
export function mountQaDocument(root,{value,suggestions=[],dismissed=[],save,dismiss,locate,startSession,t,esc,icon}){
 let draft={revision:value?.revision||0,items:structuredClone(value?.items||[])},baseline=structuredClone(draft.items),edits=0,timer=null,saving=null,error='',writers=null,disposed=false;
 const open=()=>suggestions.filter(q=>!dismissed.includes(q.id)&&!draft.items.some(i=>i.from===q.id));
 function render(){
  // Keep the caret where it was when a teammate's save re-renders the page.
  const active=root.ownerDocument?.activeElement,item=active?.closest?.('[data-qa-id]')?.dataset.qaId,field=active?.closest?.('.document-writer')?'answer':active?.dataset?.qaQuestion!==undefined?'question':null,writer=field==='answer'&&active.closest('.document-writer').querySelector('textarea')?.documentWriter?.selection(),plain=field==='question'?[active.selectionStart,active.selectionEnd]:null;
  writers?.dispose();
  const list=open();
  root.innerHTML=`<section class="qa-page"><header class="data-page-heading"><h2>${t('예상 질문')}</h2></header><p class="qa-intro">${t('발표에서 받을 만한 질문과 우리 답을 팀이 함께 정리하는 문서예요. 적으면 자동으로 저장되고 팀원 화면에도 바로 보여요.')}</p>${error?`<p role="alert">${esc(error)}</p>`:''}
   <ol class="qa-list">${draft.items.map((q,i)=>`<li class="qa-item" data-qa-id="${esc(q.id)}"><span class="qa-number">${i+1}</span><div><textarea class="qa-question" data-qa-question rows="1" maxlength="500" placeholder="${t('질문')}" aria-label="${t('질문')} ${i+1}">${esc(q.question)}</textarea><textarea data-qa-answer maxlength="4000" rows="3" placeholder="${t('우리 답을 적어 주세요.')}" aria-label="${t('답')} ${i+1}">${esc(q.answer)}</textarea></div><button type="button" class="icon-button" data-qa-remove aria-label="${t('질문 지우기')}" title="${t('질문 지우기')}">${icon('trash')}</button></li>`).join('')}</ol>
   ${draft.items.length?'':`<p class="qa-empty">${t('아직 적은 질문이 없어요. 아래 맵에서 찾은 질문을 넣거나 직접 추가하세요.')}</p>`}
   <button type="button" class="text qa-add" data-qa-add ${draft.items.length>=60?'disabled':''}>${icon('plus')} ${t('질문 추가')}</button>
   ${list.length?`<section class="qa-suggestions"><h3>${t('맵에서 찾은 질문')}</h3><p>${t('세션으로 답할 질문은 세션을 진행하면 사라져요. 나머지는 문서에 넣고 답을 적어요.')}</p><ul>${list.map(q=>`<li><p data-content-text>${esc(q.question)}</p><div>${q.nodeId?`<button type="button" class="icon-button" data-locate="${esc(q.nodeId)}" aria-label="${t('맵에서 보기')}" title="${t('맵에서 보기')}">${icon('map')}</button>`:''}<button type="button" class="text" data-qa-dismiss="${esc(q.id)}" title="${t('이 질문 무시하기')}">${t('무시하기')}</button>${q.cardId&&startSession?`<button type="button" class="primary qa-session" data-qa-session="${esc(q.cardId)}">${icon('session')} ${t('세션 진행하기')}</button>`:`<button type="button" class="primary" data-qa-take="${esc(q.id)}" ${draft.items.length>=60?'disabled':''}>${icon('plus')} ${t('문서에 넣기')}</button>`}</div></li>`).join('')}</ul></section>`:''}</section>`;
  writers=mountDocumentWriters(root,{t,esc,icon,selector:'textarea[data-qa-answer]'});
  for(const area of root.querySelectorAll('[data-qa-question]'))fit(area);
  if(item){const host=root.querySelector(`[data-qa-id="${CSS.escape(item)}"]`);if(field==='answer'&&writer)focusWriting(host?.querySelector('textarea[data-qa-answer]'),writer.from,writer.to);else if(field==='question'){const area=host?.querySelector('[data-qa-question]');area?.focus();area?.setSelectionRange?.(...plain);}}
 }
 const fit=area=>{area.style.height='auto';area.style.height=area.scrollHeight+'px';};
 const changed=()=>{edits++;clearTimeout(timer);timer=setTimeout(()=>void flush().catch(()=>{}),700);};
 async function flush(){
  clearTimeout(timer);timer=null;if(saving)await saving;if(!edits)return;
  const sent=edits,items=structuredClone(draft.items);
  saving=(async()=>{try{const result=await save({kind:'qa',value:{items},base:baseline,expectedRevision:draft.revision});const qa=result.qa||{revision:draft.revision,items};
   draft.revision=qa.revision;baseline=structuredClone(qa.items);error='';
   // Someone else saved meanwhile and the server merged: show the merged document unless more typing happened.
   if(edits===sent){edits=0;if(!disposed&&JSON.stringify(qa.items)!==JSON.stringify(draft.items)){draft.items=structuredClone(qa.items);render();}}}
   catch(err){error=err.message;if(!disposed)render();throw err;}finally{saving=null;}})();
  return saving;
 }
 root.addEventListener('input',e=>{const host=e.target.closest('[data-qa-id]'),item=host&&draft.items.find(i=>i.id===host.dataset.qaId);if(!item)return;
  if(e.target.dataset.qaQuestion!==undefined){item.question=e.target.value;fit(e.target);}else if(e.target.dataset.qaAnswer!==undefined)item.answer=e.target.value;else return;changed();});
 root.addEventListener('click',async e=>{const el=e.target.closest('button');if(!el)return;
  if(el.dataset.locate){await flush().catch(()=>{});locate(el.dataset.locate);return;}
  if(el.dataset.qaSession){await flush().catch(()=>{});startSession(el.dataset.qaSession);return;}
  if(el.hasAttribute('data-qa-add')){draft.items.push({id:'qa:'+crypto.randomUUID(),question:'',answer:''});changed();render();root.querySelector('.qa-item:last-child [data-qa-question]')?.focus();return;}
  if(el.hasAttribute('data-qa-remove')){const id=el.closest('[data-qa-id]').dataset.qaId;draft.items=draft.items.filter(i=>i.id!==id);changed();render();return;}
  if(el.dataset.qaTake){const q=suggestions.find(s=>s.id===el.dataset.qaTake);if(!q)return;draft.items.push({id:'qa:'+crypto.randomUUID(),question:q.question,answer:'',from:q.id});changed();render();root.querySelector('.qa-item:last-child [data-qa-answer]')?.closest('li')?.querySelector('.ProseMirror')?.focus();return;}
  if(el.dataset.qaDismiss){el.disabled=true;try{dismissed=(await dismiss(el.dataset.qaDismiss)).dismissedQuestions;}catch(err){error=err.message;}render();}
 });
 render();
 return {dirty:()=>edits>0,flush,
  receive(next){if(disposed||!next||next.revision<=draft.revision)return;
   // A live update while I have unsaved typing waits; my next save merges against it on the server.
   if(edits)return;draft={revision:next.revision,items:structuredClone(next.items)};baseline=structuredClone(next.items);render();},
  dispose(){clearTimeout(timer);if(edits)void flush().catch(()=>{});disposed=true;writers?.dispose();}};
}
