import {DISCUSSION_METHODS,OUTCOME_ROLES,discussionGraph,resultConnection,discussionSources} from '../functions/discussion-results.mjs';
import {NODE_TYPES} from '../functions/project-types.mjs';
import {nodeTitle} from './node-preview.mjs';
import {renderMarkdown} from './markdown-preview.mjs';
const kinds={add:'새 결정',update:'기존 결정 수정',question:'다음에 확인할 질문'};
export function discussionEntry(opening,{owner,t,esc,icon}){
 const questions=Object.values(opening.map?.questions||{}).filter(q=>q.status==='open');
 return `<section class="collaboration-entry"><button type="button" class="primary" data-workspace-action="discussion-open" ${owner?'':'disabled'}>${icon('subject')} ${t('함께 논의하기')}</button>${questions.length?`<div class="collaboration-followups"><h3>${t('다음에 확인할 질문')}</h3>${questions.map(q=>`<button type="button" data-workspace-action="discussion-open" data-question-id="${esc(q.id)}" ${owner?'':'disabled'}><span data-content-text>${esc(q.question)}</span>${icon('next')}</button>`).join('')}</div>`:''}</section>`;
}
export function renderDiscussionWorkspace(m,{owner,t,esc,icon}){
 return `<section class="collaboration-workspace"><header><h2 data-content-text>${esc(m.question)}</h2></header><div class="collaboration-content"><div data-meeting-notes-host></div><div data-discussion-results></div></div></section>`;
}
export function openDiscussionStart(root,{graph,questionId=null,question='',targetId='',t,esc,icon,start}){
 const nodes=graph.nodes.filter(n=>!n.temporary&&n.kind!=='memo'),dialog=document.createElement('dialog');dialog.className='collaboration-start';dialog.setAttribute('aria-label',t('함께 논의하기'));
 dialog.innerHTML=`<form><header><h3>${t('함께 논의하기')}</h3><button type="button" data-close class="icon-button" aria-label="${t('닫기')}">${icon('close')}</button></header><label>${t('함께 다룰 질문')}<input name="question" required maxlength="500" value="${esc(question)}" placeholder="${t('이번에 무엇을 함께 정할까요?')}"></label><label>${t('관련된 결정')}<select name="targetId"><option value="">${t('새 주제로 시작')}</option>${nodes.map(n=>`<option value="${esc(n.id)}" ${n.id===targetId?'selected':''}>${esc(t(n.label))} / ${esc(nodeTitle(n.content))}</option>`).join('')}</select></label><p role="alert" data-error></p><footer><button type="submit" class="primary">${t('논의 시작')} ${icon('next')}</button></footer></form>`;
 root.append(dialog);dialog.showModal();dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());
 dialog.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('[type=submit]');button.disabled=true;try{await start({question:form.elements.question.value,targetId:form.elements.targetId.value||null,questionId,method:form.elements.targetId.value?'compare':'explore'});dialog.close();}catch(err){dialog.querySelector('[data-error]').textContent=t(err.message);button.disabled=false;}});
}
// 회의 마무리 (2026-11-28, user: "확인하며 담기도 뭔 소린지 모르겠고", "아이콘이랑 색 좀 넣어라", "그냥 아이디어 탭과 똑같이",
// "블럭으로 되어 있어서 알아서 수정하고 추가하며 넣을 수 있게", "기능같은 건 어느 해결법에 연결되는지 알아야", "제외한다는 판단이잖아",
// "시스템이 고름같은 이상한 거 넣지 마라"): every result is a block the team edits in place, with its kind's icon and color and the
// idea map's 채택 / 제외 / 검토 필요 toggle and X. All of it lives on the server, so everyone sees the same states. When the
// meeting ends (결과 확인하고 마치기), the server runs the verified steps over the document once (functions/discussion-pipeline.mjs,
// 2026-11-28 user: "원래 파이프라인 쓰면 안 됨?"); what it finds arrives as
// blocks with the system's first state. Judgments a teammate's AI sent (팀 확인 전) are listed below with the same toggle.
const STATES=[['confirmed','채택'],['excluded','제외'],['pending','검토 필요']];
const REMOVE_MARK='<svg class="judgment-x" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 3.5 12.5 12.5M12.5 3.5 3.5 12.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const IMPLEMENTATION=['issue','feature','mechanism','technology','technologyReason','data','dataPlan','screen','flow'];
export function mountDiscussionResults(host,{meeting,graph,mapRevision,notes={},board={},positions={},owner,t,esc,icon,save,suggest,pull,flushNotes,finish,changed,attach}){
 let m=meeting,g=graph,revision=mapRevision,draft=null,busy=false,reading=false,error='',review=false,preview=null,picker=null,context={notes:notes.text||'',notesRevision:notes.revision||0,board,mapRevision};
 const sources=()=>g.nodes.filter(n=>!n.temporary&&n.kind!=='memo'),node=id=>sources().find(n=>n.id===id);
 const roleOf=r=>r.kind==='add'?r.role:r.kind==='update'?node(r.targetId)?.role:null;
 const label=r=>t(r.kind==='question'?kinds.question:r.kind==='update'?kinds.update:NODE_TYPES.nodes[r.role]?.label||OUTCOME_ROLES.find(x=>x.id===r.role)?.label||kinds.add);
 const chip=r=>{const role=roleOf(r);return `<span class="neighbor-symbol idea-kind ${role?`role-${role}`:'is-question'}" aria-hidden="true">${icon(role?NODE_TYPES.nodes[role]?.icon||'problem':'question')}</span>`;};
 // A new judgment may hang under the map or under another result of this meeting (discussions.mjs scopeWithout).
 const scope=r=>discussionGraph({...m,results:Object.fromEntries(Object.entries(m.results||{}).filter(([k])=>k!==r.id))},g);
 const links=r=>{if(r.kind!=='add')return [];const model=scope(r);return model.nodes.filter(n=>!n.temporary&&n.kind!=='memo'&&n.content?.trim()&&(!IMPLEMENTATION.includes(r.role)||n.role==='solution'||IMPLEMENTATION.includes(n.role))&&!!resultConnection(model,r.role,n.id));};
 const needsSolution=r=>r.kind==='add'&&IMPLEMENTATION.includes(r.role)&&(r.status||'confirmed')!=='excluded'&&!r.targetId;
 const personal=()=>g.nodes.filter(n=>n.personal&&!n.temporary&&n.kind!=='memo'&&n.content?.trim());
 const toggle=(key,state,name,action,disabled)=>`<div class="judgment-toggle" role="group" aria-label="${esc(t('{title} 결정 상태',{title:name}))}">${STATES.map(([v,l])=>`<button type="button" class="is-${v}" aria-pressed="${state===v}" data-result="${action}" data-key="${esc(key)}" data-status="${v}" ${disabled?'disabled':''}>${esc(t(l))}</button>`).join('')}</div>`;
 // 관련 자료 링크: links on a result go into the map with it as 관련 자료 (functions/discussions.mjs resultLinks).
 const linkList=(r,key,edit)=>{const links=r.links||[];if(!links.length&&!edit)return '';
  return `<div class="decision-links">${links.map((l,i)=>`<p class="decision-link-item">${icon('link')}<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.text||l.url)}</a>${edit?`<button type="button" class="icon-button" data-result="link-remove" data-key="${esc(key)}" data-index="${i}" aria-label="${esc(t('링크 빼기'))}">${icon('close')}</button>`:''}</p>`).join('')}${edit&&links.length<5?`<form class="decision-link-add" data-link-key="${esc(key)}"><input type="url" name="url" required maxlength="2000" placeholder="https://" aria-label="${esc(t('붙일 링크'))}"><button type="submit">${icon('link')} ${t('링크 붙이기')}</button></form>`:''}</div>`;};
 function block(r,isDraft=false){
  const key=isDraft?'draft':r.id,state=r.status||'confirmed',name=nodeTitle(r.text)||t('결정'),change=r.kind==='update'?node(r.targetId):null,edit=owner;
  const role=r.kind==='add'&&edit?`<select class="decision-role" data-field="role" data-key="${esc(key)}" aria-label="${t('결정 종류')}">${OUTCOME_ROLES.map(x=>`<option value="${x.id}" ${r.role===x.id?'selected':''}>${esc(t(x.label))}</option>`).join('')}</select>`:`<strong>${label(r)}</strong>`;
  const head=`<div class="decision-card-head">${chip(r)}${role}${edit&&!isDraft?`<div class="judgment-controls">${toggle(key,state,name,'status',busy)}<button type="button" class="judgment-remove" data-result="remove" data-key="${esc(key)}" aria-label="${esc(t('{title} 지우기',{title:name}))}" title="${esc(t('지우기'))}" ${busy?'disabled':''}>${REMOVE_MARK}</button></div>`:!edit?`<span class="idea-state is-${state}">${esc(t(STATES.find(s=>s[0]===state)[1]))}</span>`:''}</div>`;
  const options=links(r),link=r.kind==='add'&&(options.length||r.targetId||IMPLEMENTATION.includes(r.role))?`<label class="decision-link ${needsSolution(r)?'is-missing':''}"><span>${t(IMPLEMENTATION.includes(r.role)?'어느 해결법에 딸리나':'이어질 결정')}</span>${edit?`<select data-field="targetId" data-key="${esc(key)}"><option value="">${t(IMPLEMENTATION.includes(r.role)?'해결법을 골라 주세요':'잇지 않음')}</option>${options.map(n=>`<option value="${esc(n.id)}" ${r.targetId===n.id?'selected':''}>${esc(t(n.label||''))} / ${esc(nodeTitle(n.content))}</option>`).join('')}</select>`:`<em>${esc(nodeTitle(scope(r).nodes.find(n=>n.id===r.targetId)?.content||''))}</em>`}</label>`:'';
  return `<li class="decision-card is-${state}" data-block="${esc(key)}">${head}${change?`<div class="decision-change"><small>${t('바꿀 결정')}</small><p data-content-text>${esc(nodeTitle(change.content))}</p></div>`:''}${edit?`<textarea class="decision-text" data-field="text" data-key="${esc(key)}" rows="2" maxlength="4000" aria-label="${t('결정 내용')}" placeholder="${t('정한 내용을 적어 주세요.')}">${esc(r.text||'')}</textarea>`:`<article class="markdown-body" data-content-text>${renderMarkdown(r.text)}</article>`}${link}${edit?`<textarea class="decision-reason" data-field="reason" data-key="${esc(key)}" rows="1" maxlength="4000" aria-label="${t('이유')}" placeholder="${t('이유 (선택)')}">${esc(r.reason?.text||'')}</textarea>`:r.reason?.text?`<p class="decision-reason-text"><small>${t('이유')}</small> ${esc(r.reason.text)}</p>`:''}${linkList(r,key,edit&&!isDraft)}${r.quote?`<details><summary>${t('원문')}</summary><p>${esc(r.quote)}</p></details>`:''}</li>`;
 }
 function personalList(){
  const list=personal();if(!list.length)return '';
  return `<section class="decision-personal"><h4>${icon('subject')} ${t('팀원이 AI와 정해 올린 결정')}</h4><p>${t('고른 상태는 회의를 마칠 때 반영돼요.')}</p><ul>${list.map(n=>{const state=m.judgments?.[n.id]?.status||'pending';return `<li class="decision-card is-${state}"><div class="decision-card-head"><span class="neighbor-symbol idea-kind role-${n.role}" aria-hidden="true">${icon(NODE_TYPES.nodes[n.role]?.icon||'problem')}</span><strong>${esc(t(n.label||NODE_TYPES.nodes[n.role]?.label||'결정'))}</strong>${owner&&!review?toggle(n.id,state,nodeTitle(n.content),'personal',busy):`<span class="idea-state is-${state}">${esc(t(STATES.find(s=>s[0]===state)[1]))}</span>`}</div><article class="markdown-body" data-content-text>${renderMarkdown(n.content)}</article></li>`;}).join('')}</ul></section>`;
 }
 // 맵에 반영할 결과 (2026-11-28, user: "이 그래프 뷰는 더 이상 안 쓰는데 … 그냥 아이디어 맵 그대로 가져다 붙이고 어디에 생기는건지
 // 하이라이트같은 거 해서 보여주는 식으로"): the idea tab's grouped list of the map as it will be, with this meeting's new and
 // changed judgments marked. Read only.
 // 원문 표시 (2026-11-28, user: "하이라이트나 그런 건 뭐가 어떻게 들어간거야?"): in the wrap-up the meeting document is shown with each
 // result's original sentence marked in its kind's color; a mark takes you to its block.
 function markedNotes(){
  const text=context.notes||'';if(!text.trim())return '';
  const spans=Object.values(m.results||{}).filter(r=>(r.status||'confirmed')!=='excluded').map(r=>{const q=String(r.quote||'').trim(),at=q?text.indexOf(q):-1;return at<0?null:{at,end:at+q.length,r};}).filter(Boolean).sort((a,b)=>a.at-b.at);
  let out='',pos=0;for(const s of spans){if(s.at<pos)continue;const role=roleOf(s.r);out+=esc(text.slice(pos,s.at))+`<mark class="result-source-mark ${role?`role-${role}`:'is-question'}" data-mark="${esc(s.r.id)}" title="${esc(label(s.r))}">${esc(text.slice(s.at,s.end))}</mark>`;pos=s.end;}
  return `<details class="result-source" open><summary>${icon('file')} ${t('회의 문서에서 찾은 곳')}</summary><div class="result-source-doc">${out+esc(text.slice(pos))}</div></details>`;
 }
 function previewList(){
  const model=discussionGraph(m,g),ORDER=['audience','problem','difference','effect','feasibility','verification','result','solution','feature','screen','data','mechanism','technology','rule','issue'];
  const kept=model.nodes.filter(n=>!n.temporary&&!n.removed&&!n.rejectedPreview&&n.content?.trim()&&!['rejected','alternative'].includes(n.decision?.status));
  const mark=n=>n.context===true?'':n.context===false?'changed':'new';
  const groups=[...ORDER.map(r=>[r,kept.filter(n=>n.kind!=='memo'&&n.role===r)]),['question',kept.filter(n=>n.kind==='memo'&&n.context!==true)]].filter(([,rows])=>rows.length);
  const chipFor=r=>`<span class="neighbor-symbol idea-kind ${r==='question'?'is-question':`role-${r}`}" aria-hidden="true">${icon(r==='question'?'question':NODE_TYPES.nodes[r]?.icon||'problem')}</span>`;
  const row=n=>{const k=mark(n);return `<tr class="${k?`is-${k}`:''}"><td><div class="idea-judgment-text"><article class="markdown-body">${renderMarkdown(n.content)}</article></div></td><td class="idea-state-cell">${k?`<span class="result-mark is-${k}">${esc(t(k==='new'?'새로':'바뀜'))}</span>`:''}</td></tr>`;};
  return `<div class="collaboration-preview idea-validity"><div class="idea-table-wrap idea-panel"><table aria-label="${esc(t('아이디어 맵'))}"><colgroup><col><col class="idea-col-state"></colgroup>${groups.map(([r,rows])=>`<tbody><tr class="idea-group"><th colspan="2" scope="rowgroup"><span class="idea-group-name">${chipFor(r)}<span>${esc(t(r==='question'?'다음에 확인할 질문':NODE_TYPES.nodes[r]?.label||r))}</span></span></th></tr>${rows.map(row).join('')}</tbody>`).join('')}</table></div></div>`;
 }
 // 맵의 결정에 자료 붙이기: any decision already on the idea map gets a link now (map.material), during the discussion.
 function openAttach(){
  const options=sources().filter(n=>n.content?.trim()&&(n.role||n.span?.label)!=='evidence');if(!options.length){error=t('자료를 붙일 결정이 아직 맵에 없어요.');render();return;}
  const d=document.createElement('dialog');d.className='attach-dialog';d.setAttribute('aria-label',t('맵의 결정에 자료 붙이기'));
  d.innerHTML=`<form><header><h3>${t('맵의 결정에 자료 붙이기')}</h3><button type="button" class="icon-button" data-close aria-label="${t('닫기')}">${icon('close')}</button></header>
   <label>${t('결정')}<select name="node">${options.map(n=>`<option value="${esc(n.id)}">${esc(t(n.label||NODE_TYPES.nodes[n.role]?.label||''))} / ${esc(nodeTitle(n.content))}</option>`).join('')}</select></label>
   <label>${t('링크')}<input type="url" name="url" required maxlength="2000" placeholder="https://"></label>
   <label>${t('설명 (선택)')}<input name="text" maxlength="500"></label>
   <p role="alert" data-attach-error></p><footer><button type="button" data-close>${t('취소')}</button><button type="submit" class="primary">${t('붙이기')}</button></footer></form>`;
  host.append(d);d.showModal();d.addEventListener('close',()=>d.remove());
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,btn=f.querySelector('[type=submit]');btn.disabled=true;
   try{await attach({nodeId:f.elements.node.value,url:f.elements.url.value.trim(),text:f.elements.text.value.trim()});await receiveLatest();d.close();render();}
   catch(err){d.querySelector('[data-attach-error]').textContent=t(err.message);btn.disabled=false;}});
 }
 function render(){
  preview?.dispose?.();
  const cards=[...(draft&&!review?[block(draft,true)]:[]),...Object.values(m.results||{}).map(r=>block(r))];
  host.innerHTML=`<section class="collaboration-results"><header><h3>${t(review?'맵에 반영할 결과':'함께 남길 결과')}</h3>${!review&&owner?`<div><button type="button" class="text" data-result="from-notes" ${busy?'disabled':''}>${icon('edit')} ${t('문서에서 고르기')}</button><button type="button" class="text" data-result="new" ${busy||draft?'disabled':''}>${icon('plus')} ${t('직접 쓰기')}</button>${attach?`<button type="button" class="text" data-result="attach" ${busy?'disabled':''}>${icon('link')} ${t('맵의 결정에 자료 붙이기')}</button>`:''}</div>`:''}</header>${review&&!reading?markedNotes():''}${reading?`<p class="decision-reading" role="status">${icon('spark')} ${t('회의 문서를 읽고 결정을 정리하고 있어요. 1분쯤 걸릴 수 있어요.')}</p>`:''}${error?`<p role="alert">${esc(error)}${owner&&!review?` <button type="button" class="text" data-result="retry">${t('다시 정리')}</button>`:''}</p>`:''}${cards.length?`<ol class="collaboration-result-list decision-cards">${cards.join('')}</ol>`:`<p class="collaboration-empty">${t(context.notes.trim()?'회의 문서에서 정한 것을 찾으면 여기에 보여요. 직접 쓸 수도 있어요.':'회의 문서를 적으면 정한 것을 찾아 여기에 보여요. 결론 없이 마칠 수도 있어요.')}</p>`}${personalList()}${review?previewList():''}<footer>${review?`<button type="button" data-result="back">${t('논의로 돌아가기')}</button>${m.questionId?`<label><input type="checkbox" data-close-question> ${t('처음의 질문을 해결했어요')}</label>`:''}`:''}<button type="button" class="primary" data-result="${review?'finish':'review'}" ${busy||!owner?'disabled':''}>${t(review?'확인하고 마치기':'결과 확인하고 마치기')} ${icon('next')}</button></footer></section>`;
  for(const a of host.querySelectorAll('textarea.decision-text,textarea.decision-reason'))grow(a);
 }
 const grow=a=>{a.style.height='auto';a.style.height=a.scrollHeight+2+'px';};
 const wire=r=>({id:r.id,kind:r.kind,text:r.text,...(r.links?.length?{links:r.links.map(l=>({url:l.url,...(l.text?{text:l.text}:{})}))}:{}),...(r.kind==='add'?{role:r.role}:{}),targetId:r.targetId||null,quote:r.quote||'',status:r.status||'confirmed',reason:r.reason?.text?{key:r.reason.source?.key||r.reason.key||null,text:r.reason.text}:null});
 async function send(input){const value=await save({meetingId:m.id,expectedRevision:m.revision,...input});m=value.meeting;changed(m);}
 async function run(fn){if(busy)return;busy=true;error='';try{await fn();}catch(err){error=t(err.message);try{await receiveLatest();}catch{}}finally{busy=false;if(host.isConnected)render();}}
 async function receiveLatest(){const v=await pull();m=v.meeting;g=v.graph;revision=v.mapRevision;context={notes:v.notes?.text||'',notesRevision:v.notesRevision,board:v.board,mapRevision:revision};changed(m);}
 // 결과 정리: once, when the meeting ends, for a document revision not read yet (the server checks it again).
 async function read(){
  if(reading||!host.isConnected)return;
  reading=true;error='';render();
  try{await flushNotes();await receiveLatest();if(context.notes.trim()&&m.extracted?.notesRevision!==context.notesRevision){const v=await suggest({meetingId:m.id});if(v?.meeting){m=v.meeting;changed(m);}}}catch(err){error=t(err.message);}
  finally{reading=false;if(host.isConnected)render();}
 }
 // Editing in place: a field saves when it is left (change), a draft once it has text.
 host.addEventListener('input',e=>{if(e.target.matches('textarea.decision-text,textarea.decision-reason'))grow(e.target);});
 host.addEventListener('change',e=>{
  const f=e.target.dataset.field,key=e.target.dataset.key;if(!f||!key)return;
  const base=key==='draft'?draft:m.results?.[key];if(!base)return;
  const next={...base};
  if(f==='text')next.text=e.target.value.trim();
  if(f==='reason')next.reason=e.target.value.trim()?{key:null,text:e.target.value.trim()}:null;
  if(f==='role'){next.role=e.target.value;if(next.targetId&&!links(next).some(n=>n.id===next.targetId))next.targetId=null;}
  if(f==='targetId')next.targetId=e.target.value||null;
  if(key==='draft'){draft=next;if(!next.text){if(['role','targetId'].includes(f))render();return;}}
  else if(!next.text){render();return;}
  run(async()=>{await send({result:wire(next)});if(key==='draft')draft=null;});
 });
 host.addEventListener('submit',e=>{const f=e.target.closest('[data-link-key]');if(!f)return;e.preventDefault();
  const key=f.dataset.linkKey,url=f.elements.url.value.trim(),r=m.results?.[key];if(!r||!url)return;
  if(!/^https?:\/\//i.test(url)){error=t('링크 주소는 http:// 또는 https://로 시작해야 해요.');render();return;}
  run(()=>send({result:wire({...r,links:[...(r.links||[]),{url}]})}));});
 host.addEventListener('click',async e=>{
  const mk=e.target.closest('[data-mark]');if(mk){host.querySelector(`[data-block="${CSS.escape(mk.dataset.mark)}"]`)?.scrollIntoView({behavior:'smooth',block:'center'});return;}
  const b=e.target.closest('[data-result]');if(!b||busy)return;const a=b.dataset.result;error='';
  if(a==='layout'){render();return;}if(a==='back'){review=false;render();return;}
  if(a==='retry'){read();return;}
  if(a==='new'){draft={id:'outcome:'+crypto.randomUUID(),kind:'add',role:'feature',targetId:null,text:'',quote:'',status:'confirmed'};render();host.querySelector('[data-block="draft"] textarea.decision-text')?.focus();return;}
  if(a==='from-notes'){
   busy=true;b.disabled=true;
   try{await flushNotes();await receiveLatest();const options=discussionSources(g,context).filter(s=>s.kind==='notes');
    picker=openContextPicker(host,{sources:options,reason:false,t,esc,icon,pick:source=>{draft={id:'outcome:'+crypto.randomUUID(),kind:'add',role:'feature',targetId:null,text:source.text,quote:source.text,status:'confirmed'};render();}});
   }catch(err){error=t(err.message);render();}finally{busy=false;b.disabled=false;}return;
  }
  if(a==='link-remove'){const r=m.results?.[b.dataset.key];if(r)run(()=>send({result:wire({...r,links:(r.links||[]).filter((_,i)=>i!==+b.dataset.index)})}));return;}
  if(a==='attach'){openAttach();return;}
  if(a==='status'){const r=m.results?.[b.dataset.key];if(r&&(r.status||'confirmed')!==b.dataset.status)run(()=>send({result:wire({...r,status:b.dataset.status})}));return;}
  if(a==='remove'){const id=b.dataset.key;if(m.results?.[id])run(()=>send({removeId:id}));return;}
  if(a==='personal'){if((m.judgments?.[b.dataset.key]?.status||'pending')!==b.dataset.status)run(()=>send({judgment:{nodeId:b.dataset.key,status:b.dataset.status}}));return;}
  if(a==='review'){review=true;draft=null;await read();return;}
  if(a==='finish'){
   busy=true;b.disabled=true;
   try{
    if(Object.values(m.results||{}).some(needsSolution))throw Error(t('구현 결정은 어느 해결법에 딸린 것인지 골라 주세요.'));
    const closeQuestion=!!host.querySelector('[data-close-question]')?.checked;await flushNotes();const v=await pull();
    if(v.meeting.revision!==m.revision||v.mapRevision!==revision){m=v.meeting;g=v.graph;revision=v.mapRevision;changed(m);throw Error(t('팀의 결과나 맵이 바뀌었어요. 미리보기를 다시 확인해 주세요.'));}
    await finish({meetingId:m.id,expectedRevision:m.revision,mapRevision:revision,notesRevision:v.notesRevision,closeQuestion});return;
   }catch(err){error=t(err.message);}finally{busy=false;if(host.isConnected)render();}
  }
 });
 render();
 const editing=()=>!!draft?.text?.trim()||host.contains(document.activeElement)&&document.activeElement.matches?.('textarea,select');
 return {host,meetingId:m.id,receive(next,model,mapRev,extra){if(next.id!==m.id)return;m=next;if(model){g=model;revision=mapRev;}if(extra)context={...extra,mapRevision:revision};if(!busy&&!reading&&!picker?.open&&!editing())render();},dirty:()=>!!draft?.text?.trim(),dispose(){picker?.close();preview?.dispose?.();}};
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
