import {DISCUSSION_METHODS,OUTCOME_ROLES,discussionGraph,resultConnection,discussionSources} from '../functions/discussion-results.mjs';
import {NODE_TYPES} from '../functions/project-types.mjs';
import {mountOpeningGraph,mapControls,nodeCard} from './workspace-graph.mjs';
import {nodeTitle} from './node-preview.mjs';
import {renderMarkdown} from './markdown-preview.mjs';
import {mountDocumentWriters} from './document-writer.mjs';
const kinds={add:'새 판단',update:'기존 판단 수정',question:'다음에 확인할 질문'};
export function discussionEntry(opening,{owner,t,esc,icon}){
 const questions=Object.values(opening.map?.questions||{}).filter(q=>q.status==='open');
 return `<section class="collaboration-entry"><button type="button" class="primary" data-workspace-action="discussion-open" ${owner?'':'disabled'}>${icon('subject')} ${t('함께 논의하기')}</button>${questions.length?`<div class="collaboration-followups"><h3>${t('다음에 확인할 질문')}</h3>${questions.map(q=>`<button type="button" data-workspace-action="discussion-open" data-question-id="${esc(q.id)}" ${owner?'':'disabled'}><span data-content-text>${esc(q.question)}</span>${icon('next')}</button>`).join('')}</div>`:''}</section>`;
}
export function renderDiscussionWorkspace(m,{owner,t,esc,icon}){
 return `<section class="collaboration-workspace"><header><small>${t('공동 논의')}</small><h2 data-content-text>${esc(m.question)}</h2></header><details class="collaboration-guide"><summary>${icon('session')} ${t(DISCUSSION_METHODS[m.method].label)}</summary><ol>${DISCUSSION_METHODS[m.method].steps.map(s=>`<li>${t(s)}</li>`).join('')}</ol></details><div class="collaboration-content"><div data-meeting-notes-host></div><div data-discussion-results></div></div></section>`;
}
export function openDiscussionStart(root,{graph,questionId=null,question='',targetId='',t,esc,icon,start}){
 const nodes=graph.nodes.filter(n=>!n.temporary&&n.kind!=='memo'),dialog=document.createElement('dialog');dialog.className='collaboration-start';dialog.setAttribute('aria-label',t('함께 논의하기'));
 dialog.innerHTML=`<form><header><h3>${t('함께 논의하기')}</h3><button type="button" data-close class="icon-button" aria-label="${t('닫기')}">${icon('close')}</button></header><label>${t('함께 다룰 질문')}<input name="question" required maxlength="500" value="${esc(question)}" placeholder="${t('이번에 무엇을 함께 정할까요?')}"></label><label>${t('관련된 판단')}<select name="targetId"><option value="">${t('새 주제로 시작')}</option>${nodes.map(n=>`<option value="${esc(n.id)}" ${n.id===targetId?'selected':''}>${esc(t(n.label))} / ${esc(nodeTitle(n.content))}</option>`).join('')}</select></label><fieldset><legend>${t('진행 방식')}</legend>${Object.entries(DISCUSSION_METHODS).map(([id,method])=>`<label class="collaboration-method"><input type="radio" name="method" value="${id}" ${id===(targetId?'compare':'explore')?'checked':''}><span><strong>${t(method.label)}</strong><small>${t(method.steps[0])}</small></span></label>`).join('')}</fieldset><p role="alert" data-error></p><footer><button type="submit" class="primary">${t('논의 시작')} ${icon('next')}</button></footer></form>`;
 root.append(dialog);dialog.showModal();dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());
 dialog.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('[type=submit]');button.disabled=true;try{await start({question:form.elements.question.value,targetId:form.elements.targetId.value||null,questionId,method:form.elements.method.value});dialog.close();}catch(err){dialog.querySelector('[data-error]').textContent=t(err.message);button.disabled=false;}});
}
// 회의 마무리 (2026-11-28, user: "확인하며 담기도 뭔 소린지 모르겠고", "아이콘이랑 색 좀 넣어라", "아이디어 맵에서 3개 선택하는 거처럼
// 채택할 거랑 수정할 거 제외할 거를 선택하게 하고 그 초기 판정은 시스템이 던져주게", "X도 그래도 넣어두자"): every result the
// meeting may leave is one card with its kind's icon and color, a 채택 / 수정 / 제외 toggle and an X. 채택 adds it to the map, 수정
// changes the decision it names into it, 제외 keeps it visible but leaves it out. "회의 문서에서 판단 찾기" fills the cards with the
// system's first choice (functions/discussion-verdicts.mjs); people change it. Decisions a teammate's AI sent (팀 확인 전) are
// listed below with the idea map's own three states, picked by the system when the document dealt with them, applied on finish.
const VERDICTS=[['add','채택','confirmed'],['update','수정','update'],['drop','제외','excluded']];
const REMOVE_MARK='<svg class="judgment-x" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 3.5 12.5 12.5M12.5 3.5 3.5 12.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const PERSONAL_STATES=[['confirmed','채택'],['excluded','제외'],['pending','검토 필요']];
export function mountDiscussionResults(host,{meeting,graph,mapRevision,notes={},board={},positions={},owner,t,esc,icon,save,suggest,pull,flushNotes,finish,changed}){
 let m=meeting,g=graph,revision=mapRevision,draft=null,busy=false,error='',dropped=[],picks={},judged=false,systemIds=new Set(),review=false,preview=null,writers=null,picker=null,context={notes:notes.text||'',notesRevision:notes.revision||0,board,mapRevision};
 const hasDraft=()=>!!(draft?.text.trim()||draft?.reason);
 const reasonView=r=>r?.text?`<div class="outcome-reason"><small>${t('이유')}${r.source?` / ${t(r.source.label)} / ${t('선택 당시 내용')}`:''}</small><article class="markdown-body" data-content-text>${renderMarkdown(r.text)}</article></div>`:'';
 const fresh=()=>({id:'outcome:'+crypto.randomUUID(),kind:'add',role:'technology',targetId:m.targetId&&resultConnection(g,'technology',m.targetId)?m.targetId:'',text:'',quote:''});
 const sources=()=>g.nodes.filter(n=>!n.temporary&&n.kind!=='memo'),node=id=>sources().find(n=>n.id===id);
 const targetTitle=id=>nodeTitle(node(id)?.content||Object.values(m.results||{}).find(r=>r.nodeId===id)?.text||'');
 const roleOf=r=>r.kind==='add'?r.role:r.kind==='update'?node(r.targetId)?.role:null;
 const title=r=>t(r.kind==='question'?kinds.question:r.kind==='update'?kinds.update:OUTCOME_ROLES.find(x=>x.id===r.role)?.label||kinds.add);
 const chip=r=>{const role=roleOf(r);return `<span class="neighbor-symbol idea-kind ${role?`role-${role}`:'is-question'}" aria-hidden="true">${icon(role?NODE_TYPES.nodes[role]?.icon||'problem':'question')}</span>`;};
 // 수정 needs the decision it changes; 채택 of a change needs that decision's kind for the new card.
 const canUpdate=r=>r.kind!=='question'&&!!r.targetId&&!!node(r.targetId),addRole=r=>r.kind==='add'?r.role:OUTCOME_ROLES.some(x=>x.id===node(r.targetId)?.role)?node(r.targetId).role:null;
 const personal=()=>g.nodes.filter(n=>n.personal&&!n.temporary&&n.kind!=='memo'&&n.content?.trim());
 const verdictOf=r=>r.kind==='update'?'update':'add';
 function toggle(r,state,key){
  const name=nodeTitle(r.text)||t('판단');
  return `<div class="judgment-controls"><div class="judgment-toggle" role="group" aria-label="${esc(t('{title} 판단 상태',{title:name}))}">${VERDICTS.map(([v,label,css])=>`<button type="button" class="is-${css}" aria-pressed="${state===v}" data-result="verdict" data-key="${esc(key)}" data-verdict="${v}" ${!owner||busy||v==='update'&&!canUpdate(r)||v==='add'&&r.kind!=='question'&&!addRole(r)?'disabled':''}>${esc(t(r.kind==='question'&&v==='add'?'남기기':label))}</button>`).join('')}</div><button type="button" class="judgment-remove" data-result="discard" data-key="${esc(key)}" aria-label="${esc(t('{title} 지우기',{title:name}))}" title="${esc(t('지우기'))}" ${!owner||busy?'disabled':''}>${REMOVE_MARK}</button></div>`;
 }
 function card(r,state,key,saved){
  const change=r.kind==='update'||state==='update'?node(r.targetId):null;
  return `<li class="decision-card is-${state}"><div class="decision-card-head">${chip(state==='update'?{...r,kind:'update'}:r)}<strong>${title(state==='update'?{...r,kind:'update'}:r)}</strong>${r.system?`<small class="decision-system">${icon('spark')} ${t('시스템이 고름')}</small>`:''}${owner&&!review?toggle(r,state,key):''}</div>${change?`<div class="decision-change"><small>${t('바꿀 판단')}</small><p data-content-text>${esc(nodeTitle(change.content))}</p></div>`:''}<article class="markdown-body" data-content-text>${renderMarkdown(r.text)}</article>${r.kind==='add'&&r.targetId&&state!=='update'?`<small>${t('이어질 판단')}: ${esc(targetTitle(r.targetId))}</small>`:''}${reasonView(r.reason)}${r.quote?`<details><summary>${t('원문')}</summary><p>${esc(r.quote)}</p></details>`:''}${saved&&!review&&state!=='drop'?`<div class="result-tools"><button type="button" class="icon-button" data-result="edit" data-id="${esc(r.id)}" aria-label="${t('글 고치기')}" title="${t('글 고치기')}">${icon('edit')}</button></div>`:''}</li>`;
 }
 function personalList(){
  const list=personal();if(!list.length)return '';
  return `<section class="decision-personal"><h4>${icon('subject')} ${t('팀원이 AI와 정해 올린 판단')}</h4><p>${t(judged?'회의 문서에서 다룬 판단은 시스템이 골라 두었어요. 마치면 반영돼요.':'고른 상태는 회의를 마칠 때 반영돼요.')}</p><ul>${list.map(n=>{const state=picks[n.id]?.status||'pending';return `<li class="decision-card is-${state}"><div class="decision-card-head"><span class="neighbor-symbol idea-kind role-${n.role}" aria-hidden="true">${icon(NODE_TYPES.nodes[n.role]?.icon||'problem')}</span><strong>${esc(t(n.label||NODE_TYPES.nodes[n.role]?.label||'판단'))}</strong>${picks[n.id]?.system?`<small class="decision-system">${icon('spark')} ${t('시스템이 고름')}</small>`:''}${owner&&!review?`<div class="judgment-toggle" role="group" aria-label="${esc(t('{title} 판단 상태',{title:nodeTitle(n.content)}))}">${PERSONAL_STATES.map(([v,label])=>`<button type="button" class="is-${v}" aria-pressed="${state===v}" data-result="personal" data-id="${esc(n.id)}" data-status="${v}" ${busy?'disabled':''}>${esc(t(label))}</button>`).join('')}</div>`:`<span class="idea-state is-${state}">${esc(t(PERSONAL_STATES.find(s=>s[0]===state)[1]))}</span>`}</div><article class="markdown-body" data-content-text>${renderMarkdown(n.content)}</article></li>`;}).join('')}</ul></section>`;
 }
 function render(){
  preview?.dispose?.();writers?.dispose();
  const saved=Object.values(m.results||{}),cards=[...saved.map(r=>card({...r,system:systemIds.has(r.id)},verdictOf(r),'result:'+r.id,true)),...dropped.map((r,i)=>card(r,'drop','drop:'+i,false))];
  host.innerHTML=`<section class="collaboration-results"><header><h3>${t(review?'맵에 반영할 결과':'함께 남길 결과')}</h3>${!review?`<div><button type="button" class="text" data-result="suggest" ${busy?'disabled':''}>${icon('spark')} ${t('회의 문서에서 판단 찾기')}</button><button type="button" class="text" data-result="from-notes" ${busy?'disabled':''}>${icon('edit')} ${t('문서에서 직접 고르기')}</button><button type="button" class="text" data-result="new" ${busy?'disabled':''}>${icon('plus')} ${t('직접 쓰기')}</button></div>`:''}</header>${error?`<p role="alert">${esc(error)}</p>`:''}${cards.length?`<ol class="collaboration-result-list decision-cards">${cards.join('')}</ol>`:`<p class="collaboration-empty">${t('회의 문서에서 판단을 찾거나 직접 쓰세요. 결론 없이 마칠 수도 있어요.')}</p>`}${draft&&!review?editor():''}${personalList()}${review?`<div class="collaboration-preview">${mapControls(t,icon).replace('data-workspace-action="graph-align"','data-result="layout"')}<div data-result-preview class="cloud-map"></div></div>`:''}<footer>${review?`<button type="button" data-result="back">${t('논의로 돌아가기')}</button>${m.questionId?`<label><input type="checkbox" data-close-question> ${t('처음의 질문을 해결했어요')}</label>`:''}`:''}<button type="button" class="primary" data-result="${review?'finish':'review'}" ${busy||!owner?'disabled':''}>${t(review?'확인하고 마치기':'결과 확인하고 마치기')} ${icon('next')}</button></footer></section>`;
  if(draft&&!review)writers=mountDocumentWriters(host,{t,esc,icon,selector:'textarea[data-outcome-text]'});
  if(review){const model=discussionGraph(m,g),root=host.querySelector('[data-result-preview]');root.innerHTML=`<div class="cloud-map-surface" data-cloud-surface><div class="cloud-map-stage" data-cloud-stage><svg aria-hidden="true"><defs><marker id="cloud-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker></defs><g></g></svg>${model.nodes.map(n=>nodeCard(n,{t,esc,icon}).replace(' static-node','').replace('class="cloud-map-node',`data-cloud-node="${esc(n.id)}" class="cloud-map-node`)).join('')}</div></div>`;preview=mountOpeningGraph(root,model,structuredClone(positions), {},()=>{});}
 }
 function editor(){
  const targets=[...sources(),...(draft.kind==='question'?Object.values(m.results||{}).filter(r=>r.kind==='add').map(r=>({id:r.nodeId,label:OUTCOME_ROLES.find(x=>x.id===r.role)?.label||r.role,content:r.text})):[])].filter(n=>draft.kind!=='add'||!!resultConnection(g,draft.role,n.id));
  return `<form class="outcome-editor"><label>${t('남길 내용')}<select data-field="kind">${Object.entries(kinds).map(([id,label])=>`<option value="${id}" ${draft.kind===id?'selected':''}>${t(label)}</option>`).join('')}</select></label>${draft.kind==='add'?`<label>${t('판단 종류')}<select data-field="role">${OUTCOME_ROLES.map(r=>`<option value="${r.id}" ${draft.role===r.id?'selected':''}>${t(r.label)}</option>`).join('')}</select></label>`:''}<label>${t('관련된 판단')}<select data-field="targetId" ${draft.kind==='update'?'required':''}><option value="">${t(draft.kind==='update'?'수정할 판단 선택':'연결하지 않음')}</option>${targets.map(n=>`<option value="${esc(n.id)}" ${draft.targetId===n.id?'selected':''}>${t(n.label)} / ${esc(nodeTitle(n.content))}</option>`).join('')}</select></label><textarea data-outcome-text maxlength="4000" rows="3" required aria-label="${t('결과 내용')}">${esc(draft.text)}</textarea><div class="outcome-reason-editor">${reasonView(draft.reason)}<button type="button" class="text" data-result="reason">${t(draft.reason?'이유 바꾸기':'이유 연결')}</button>${draft.reason?`<button type="button" class="text" data-result="reason-remove">${t('빼기')}</button>`:''}</div>${draft.quote?`<details><summary>${t('원문')}</summary><p>${esc(draft.quote)}</p></details>`:''}<footer><button type="button" data-result="cancel">${t('취소')}</button><button type="submit" class="primary" ${busy?'disabled':''}>${t('결과에 담기')}</button></footer></form>`;
 }
 const wire=result=>Object.fromEntries(['id','kind','text','role','targetId','quote','reason'].filter(k=>result[k]!==undefined).map(k=>[k,k==='reason'&&result.reason?{key:result.reason.source?.key||result.reason.key||null,text:result.reason.text}:result[k]]));
 async function send(result,removeId){const value=await save({meetingId:m.id,expectedRevision:m.revision,...(removeId?{removeId}:{result:wire(result)})});m=value.meeting;changed(m);}
 // A candidate as the result it becomes under a verdict: 채택 keeps a change's target as the link of a new card.
 function asResult(c,verdict){
  if(c.kind==='question')return {id:c.id,kind:'question',text:c.text,role:null,targetId:c.targetId||null,quote:c.quote||'',reason:c.reason||null};
  if(verdict==='update')return {id:c.id,kind:'update',text:c.text,targetId:c.targetId,quote:c.quote||'',reason:c.reason||null};
  const role=addRole(c),link=c.targetId&&resultConnection(g,role,c.targetId)?c.targetId:null;
  return {id:c.id,kind:'add',role,text:c.text,targetId:link,quote:c.quote||'',reason:c.reason||null};
 }
 host.addEventListener('input',e=>{if(e.target.hasAttribute('data-outcome-text')&&draft)draft.text=e.target.value;});
 host.addEventListener('change',e=>{if(e.target.dataset.field&&draft){draft[e.target.dataset.field]=e.target.value;if(['kind','role'].includes(e.target.dataset.field)){draft.targetId='';render();}}});
 host.addEventListener('submit',async e=>{if(!e.target.matches('.outcome-editor'))return;e.preventDefault();if(busy)return;busy=true;error='';try{await send({...draft,targetId:draft.targetId||null,reason:draft.reason||null});draft=null;}catch(err){error=t(err.message);try{await receiveLatest();}catch{}}finally{busy=false;render();}});
 async function receiveLatest(){const v=await pull();m=v.meeting;g=v.graph;revision=v.mapRevision;context={notes:v.notes?.text||'',notesRevision:v.notesRevision,board:v.board,mapRevision:revision};changed(m);}
 const find=key=>key.startsWith('result:')?{saved:true,r:m.results?.[key.slice(7)]}:{saved:false,r:dropped[+key.slice(5)]};
 host.addEventListener('click',async e=>{
  const b=e.target.closest('[data-result]');if(!b||busy)return;const a=b.dataset.result;error='';
  if(a==='personal'){picks[b.dataset.id]={status:b.dataset.status,system:false};render();return;}
  if(a==='reason-remove'){draft.reason=null;render();return;}
  if(a==='reason'||a==='from-notes'){
   if(a==='from-notes'&&hasDraft()){error=t('작성 중인 결과를 먼저 담거나 취소해 주세요.');render();return;}
   busy=true;b.disabled=true;
   try{await flushNotes();await receiveLatest();const options=discussionSources(g,context).filter(s=>a!=='from-notes'||s.kind==='notes');
    picker=openContextPicker(host,{sources:options,reason:a==='reason',t,esc,icon,pick:source=>{
     if(a==='reason')draft.reason={key:source.key,text:source.text,...(source.key?{source:{label:source.label}}:{})};
     else draft={...fresh(),text:source.text,quote:source.text};
     render();
    }});
   }catch(err){error=t(err.message);render();}finally{busy=false;b.disabled=false;}return;
  }
  if(['new','edit'].includes(a)){
   if(hasDraft()){error=t('작성 중인 결과를 먼저 담거나 취소해 주세요.');render();return;}
   draft=a==='edit'?{...m.results[b.dataset.id]}:fresh();review=false;render();return;
  }
  if(a==='layout'){render();return;}if(a==='cancel'){draft=null;render();return;}if(a==='back'){review=false;render();return;}
  if(hasDraft()){error=t('작성 중인 결과를 먼저 담거나 취소해 주세요.');render();return;}
  busy=true;b.disabled=true;
  try{
   if(a==='verdict'||a==='discard'){
    const {saved,r}=find(b.dataset.key);if(!r)return;const v=b.dataset.verdict;
    systemIds.delete(r.id);
    if(a==='discard'){if(saved)await send(null,r.id);else dropped.splice(+b.dataset.key.slice(5),1);}
    else if(saved&&v==='drop'){await send(null,r.id);dropped.push({...r,system:false});}
    else if(saved&&v!==verdictOf(r)){await send(asResult(r,v));}
    else if(!saved&&v!=='drop'){await send(asResult(r,v));dropped.splice(+b.dataset.key.slice(5),1);}
   }
   if(a==='suggest'){
    await flushNotes();const v=await suggest({meetingId:m.id});judged=!!v.judged;
    for(const [id,status] of Object.entries(v.personal||{}))if(status)picks[id]={status,system:true};
    for(const s of v.suggestions||[]){
     const c={...s,id:'outcome:'+crypto.randomUUID(),reason:s.reason?{key:null,text:s.reason}:null,system:judged};
     if(s.verdict==='drop'||s.verdict==='add'&&s.kind!=='question'&&!addRole(c)||s.verdict==='update'&&!canUpdate(c)){dropped.push(c);continue;}
     try{await send(asResult(c,s.verdict));if(judged)systemIds.add(c.id);}catch(err){dropped.push(c);error=t(err.message);}
    }
    if(!(v.suggestions||[]).length)error=t('회의 문서에서 확실한 판단을 찾지 못했어요. 직접 쓸 수 있어요.');
   }
   if(a==='review'){await flushNotes();await receiveLatest();review=true;draft=null;}
   if(a==='finish'){
    const closeQuestion=!!host.querySelector('[data-close-question]')?.checked;await flushNotes();const v=await pull();
    if(v.meeting.revision!==m.revision||v.mapRevision!==revision){m=v.meeting;g=v.graph;revision=v.mapRevision;changed(m);throw Error(t('팀의 결과나 맵이 바뀌었어요. 미리보기를 다시 확인해 주세요.'));}
    const ids=new Set(personal().map(n=>n.id)),judgments=Object.fromEntries(Object.entries(picks).filter(([id,p])=>ids.has(id)&&p.status!=='pending').map(([id,p])=>[id,p.status]));
    await finish({meetingId:m.id,expectedRevision:m.revision,mapRevision:revision,notesRevision:v.notesRevision,closeQuestion,...(Object.keys(judgments).length?{judgments}:{})});return;
   }
  }catch(err){error=t(err.message);}
  finally{busy=false;if(host.isConnected)render();}
 });
 render();return {host,meetingId:m.id,receive(next,model,mapRev,extra){if(next.id!==m.id)return;m=next;if(model){g=model;revision=mapRev;}if(extra)context={...extra,mapRevision:revision};if(!draft&&!busy&&!picker?.open)render();},dirty:hasDraft,dispose(){picker?.close();preview?.dispose?.();writers?.dispose();}};
}

function openContextPicker(root,{sources,reason,t,esc,icon,pick}){
 const dialog=document.createElement('dialog');dialog.className='context-picker';dialog.setAttribute('aria-label',t(reason?'이유로 남길 내용':'문서에서 가져오기'));
 dialog.innerHTML=`<header><h3>${t(reason?'이유로 남길 내용':'문서에서 가져오기')}</h3><button type="button" class="icon-button" data-close aria-label="${t('닫기')}">${icon('close')}</button></header><input type="search" data-find aria-label="${t('내용 찾기')}" placeholder="${t('내용 찾기')}"><div data-options></div>${reason?`<form><label>${t('직접 적기')}<textarea maxlength="4000" rows="2" required aria-label="${t('이유')}"></textarea></label><button type="submit">${t('이유에 담기')}</button></form>`:''}`;
 const list=dialog.querySelector('[data-options]'),search=dialog.querySelector('[data-find]');
 function show(){const q=search.value.trim().toLowerCase();list.innerHTML=sources.map((s,i)=>({...s,i})).filter(s=>(s.label+' '+s.text).toLowerCase().includes(q)).map(s=>`<button type="button" data-choice="${s.i}"><small>${t(s.label)}</small><span>${esc(s.text)}</span></button>`).join('')||`<p>${t('가져올 내용이 없어요.')}</p>`;}
 const choose=s=>{dialog.close();pick(s);};search.oninput=show;list.onclick=e=>{const b=e.target.closest('[data-choice]');if(b)choose(sources[+b.dataset.choice]);};
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.querySelector('form')?.addEventListener('submit',e=>{e.preventDefault();choose({key:null,text:e.target.querySelector('textarea').value.trim()});});
 dialog.addEventListener('close',()=>dialog.remove());root.append(dialog);show();dialog.showModal();return dialog;
}
