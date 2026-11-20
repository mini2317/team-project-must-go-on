import {mountDocumentWriters,focusWriting} from './document-writer.mjs';
import {CLAIMS} from '../functions/project-types.mjs';
import {exportToNotion} from './notion.mjs';

// 예상 질문: one document the team writes together — each question with the team's answer. Questions found on the map sit in
// the same list and are answered in place; the first keystroke makes one part of the document. A question a session answers
// is queued as a session topic (owner) and opens the session tab at it. Ignored questions fold away and can be brought back. Typing saves on its own; a teammate's save
// arrives live. Two people editing the same question: the later save wins for that question (no CRDT).
export function mountQaDocument(root,{aiPrompt='',value,capacity='',suggestions=[],dismissed=[],save,dismiss,restore,locate,startSession,owner=false,t,esc,icon}){
 let draft={revision:value?.revision||0,items:structuredClone(value?.items||[])},baseline=structuredClone(draft.items),edits=0,timer=null,saving=null,error='',writers=null,disposed=false;
 const open=()=>suggestions.filter(q=>!dismissed.includes(q.id)&&!draft.items.some(i=>i.from===q.id));
 // The claim a question tests is shown as a large icon and its name beside the question, not as a chip.
 const kind=(id,label)=>{const c=CLAIMS.find(c=>c.id===id);return `<div class="qa-kind" style="--claim-bg:${c?.colors.bg||'#eef0f3'};--claim-ink:${c?.colors.ink||'#58667a'}"><span class="qa-kind-icon">${icon(c?.icon||'question')}</span><strong>${t(c?.label||label||'직접 적은 질문')}</strong></div>`;};
 const actions=q=>`${q.nodeId?`<button type="button" class="text" data-locate="${esc(q.nodeId)}">${icon('eye')} ${t('맵에서 보기')}</button>`:''}<button type="button" class="text" data-qa-dismiss="${esc(q.id)}" title="${t('이 질문 무시하기')}">${t('무시하기')}</button>`;
 function render(){
  // Keep the caret where it was when a teammate's save re-renders the page.
  const active=root.ownerDocument?.activeElement,item=active?.closest?.('[data-qa-id]')?.dataset.qaId,field=active?.closest?.('.document-writer')?'answer':active?.dataset?.qaQuestion!==undefined?'question':null,writer=field==='answer'&&active.closest('.document-writer').querySelector('textarea')?.documentWriter?.selection(),plain=field==='question'?[active.selectionStart,active.selectionEnd]:null;
  writers?.dispose();
  const list=open(),ignored=suggestions.filter(q=>dismissed.includes(q.id)&&!draft.items.some(i=>i.from===q.id)),full=draft.items.length>=60;
  const saved=draft.items.map((q,i)=>{const found=suggestions.find(s=>s.id===q.from);return `<li class="qa-item" data-qa-id="${esc(q.id)}">${kind(found?.claim,found?.label)}<div class="qa-main"><header><span class="qa-tools">${found?.nodeId?`<button type="button" class="text" data-locate="${esc(found.nodeId)}">${icon('eye')} ${t('맵에서 보기')}</button>`:''}<button type="button" class="icon-button" data-qa-remove aria-label="${t('질문 지우기')}" title="${t('질문 지우기')}">${icon('trash')}</button></span></header><textarea class="qa-question" data-qa-question rows="1" maxlength="500" placeholder="${t('질문')}" aria-label="${t('질문')} ${i+1}">${esc(q.question)}</textarea><p class="qa-answer-label">${t('팀의 답변')}</p><textarea data-qa-answer maxlength="4000" rows="3" placeholder="${t('답변을 적어 주세요.')}" aria-label="${t('답')} ${i+1}">${esc(q.answer)}</textarea></div></li>`;}).join('');
  let inSessions=false;const found=[...list.filter(q=>!q.cardId),...list.filter(q=>q.cardId)].map(q=>q.cardId&&startSession?`${!inSessions?(inSessions=true,'<li class="qa-session-divider" role="separator"></li>'):''}<li class="qa-item is-session" data-qa-suggestion="${esc(q.id)}">${kind(q.claim,q.label)}<div class="qa-main"><header><span class="qa-tools">${actions(q)}</span></header><p class="qa-question-text" data-content-text>${esc(q.question)}</p><button type="button" class="primary qa-session" data-qa-session="${esc(q.cardId)}">${icon('session')} ${t(owner?'세션 진행하기':'세션에서 보기')}</button></div></li>`:`<li class="qa-item is-suggested" data-qa-suggestion="${esc(q.id)}">${kind(q.claim,q.label)}<div class="qa-main"><header><span class="qa-tools">${actions(q)}</span></header><p class="qa-question-text" data-content-text>${esc(q.question)}</p>${full?'':`<p class="qa-answer-label">${t('팀의 답변')}</p><textarea data-qa-answer maxlength="4000" rows="3" placeholder="${t('답변을 적어 주세요.')}" aria-label="${t('답')}"></textarea>`}</div></li>`).join('');
  root.innerHTML=`<section class="qa-page"><header class="data-page-heading"><h2>${t('예상 질문')}</h2>${aiPrompt?`<div class="qa-ai"><button type="button" class="text topic-handoff" data-workspace-action="copy-code" data-handoff="questions" data-value="${esc(aiPrompt)}" title="${t('내 Claude Code나 Codex에 붙여 넣을 한 줄을 복사해요')}"><span data-copy-icon>${icon('spark')}</span>${t('교수 피드백 관점으로 AI에게 질문 맡기기')}</button></div>`:''}${draft.items.length?`<button type="button" class="text notion-action" data-qa-notion>${icon('notion')} ${t('노션으로 보내기')}</button>`:''}</header>${error?`<p role="alert">${esc(error)}</p>`:''}
   ${saved||found?`<ol class="qa-list">${saved}${found}</ol>`:`<p class="qa-empty">${t('아직 질문이 없어요. 직접 추가하거나 맵을 채우면 질문이 생겨요.')}</p>`}
   <button type="button" class="text qa-add" data-qa-add ${full?'disabled':''}>${icon('plus')} ${t('질문 직접 추가')}</button>
   ${capacity}${ignored.length?`<details class="qa-ignored"><summary>${icon('next')}<span>${t('무시한 질문 {n}개',{n:ignored.length})}</span></summary><ul>${ignored.map(q=>`<li>${kind(q.claim,q.label)}<p data-content-text>${esc(q.question)}</p><button type="button" class="text qa-restore" data-qa-restore="${esc(q.id)}">${icon('refresh')}${t('되살리기')}</button></li>`).join('')}</ul></details>`:''}</section>`;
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
 root.addEventListener('input',e=>{
  const host=e.target.closest('[data-qa-id],[data-qa-suggestion]');if(!host)return;
  // The first answer to a question found on the map makes it part of the document, in place, without moving the caret.
  if(host.dataset.qaSuggestion!==undefined){const q=suggestions.find(s=>s.id===host.dataset.qaSuggestion);if(!q||e.target.dataset.qaAnswer===undefined||draft.items.length>=60)return;const entry={id:'qa:'+crypto.randomUUID(),question:q.question,answer:'',from:q.id};draft.items.push(entry);delete host.dataset.qaSuggestion;host.dataset.qaId=entry.id;}
  const item=draft.items.find(i=>i.id===host.dataset.qaId);if(!item)return;
  if(e.target.dataset.qaQuestion!==undefined){item.question=e.target.value;fit(e.target);}else if(e.target.dataset.qaAnswer!==undefined)item.answer=e.target.value;else return;changed();});
 root.addEventListener('click',async e=>{const el=e.target.closest('button');if(!el)return;
  if(el.dataset.locate){await flush().catch(()=>{});locate(el.dataset.locate);return;}
  if(el.hasAttribute('data-qa-notion')){await flush().catch(()=>{});const markdown=draft.items.filter(q=>q.question.trim()).map(q=>`## ${q.question.trim()}\n\n${q.answer.trim()||'_'+t('아직 답을 적지 않았어요.')+'_'}`).join('\n\n');await exportToNotion({kind:'qa',markdown:`# ${t('예상 질문')}\n\n${markdown}`,title:t('예상 질문'),t,esc,icon});return;}
  if(el.dataset.qaSession){await flush().catch(()=>{});el.disabled=true;try{await startSession(el.dataset.qaSession);}catch(err){error=err.message;el.disabled=false;if(!disposed)render();}return;}
  if(el.hasAttribute('data-qa-add')){draft.items.push({id:'qa:'+crypto.randomUUID(),question:'',answer:''});changed();render();root.querySelector(`[data-qa-id="${CSS.escape(draft.items.at(-1).id)}"] [data-qa-question]`)?.focus();return;}
  if(el.hasAttribute('data-qa-remove')){const id=el.closest('[data-qa-id]').dataset.qaId;draft.items=draft.items.filter(i=>i.id!==id);changed();render();return;}
  const id=el.dataset.qaDismiss||el.dataset.qaRestore;
  if(id){el.disabled=true;try{dismissed=(await (el.dataset.qaDismiss?dismiss(id):restore(id))).dismissedQuestions;}catch(err){error=err.message;}render();}
 });
 render();
 return {dirty:()=>edits>0,flush,
  receive(next){if(disposed||!next||next.revision<=draft.revision)return;
   // A live update while I have unsaved typing waits; my next save merges against it on the server.
   if(edits)return;draft={revision:next.revision,items:structuredClone(next.items)};baseline=structuredClone(next.items);render();},
  dispose(){clearTimeout(timer);if(edits)void flush().catch(()=>{});disposed=true;writers?.dispose();}};
}
