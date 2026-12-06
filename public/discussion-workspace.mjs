import {demoMode} from './demo-mode.mjs';
import {mountDecisionPlacement} from './decision-placement.mjs';
import {renderValidityTable,renderImplementationTree} from './idea-context.mjs';
import {workspaceTabs,activateWorkspaceTab} from './workspace-tabs.mjs';
import {mountDocumentWriters} from './document-writer.mjs';
import {DISCUSSION_METHODS,OUTCOME_ROLES,CURRENT_OUTCOME_ROLES,discussionGraph,resultConnection} from '../functions/discussion-results.mjs';
import {NODE_TYPES} from '../functions/project-types.mjs';
import {nodeTitle} from './node-preview.mjs';
import {renderMarkdown} from './markdown-preview.mjs';
import {renderMaterials} from './preparation-form.mjs';
import {runTimeline} from './slide-composer.mjs';
const kinds={add:'새 결정',update:'기존 결정 수정',question:'다음에 확인할 질문'};
export function discussionEntry(opening,{owner,t,esc,icon}){
 const questions=Object.values(opening.map?.questions||{}).filter(q=>q.status==='open');
 return `<section class="collaboration-entry"><button type="button" class="primary" data-workspace-action="discussion-open" ${owner?'':'disabled'}>${icon('subject')} ${t('함께 논의하기')}</button>${questions.length?`<div class="collaboration-followups"><h3>${t('다음에 확인할 질문')}</h3>${questions.map(q=>`<button type="button" data-workspace-action="discussion-open" data-question-id="${esc(q.id)}" ${owner?'':'disabled'}><span data-content-text>${esc(q.question)}</span>${icon('next')}</button>`).join('')}</div>`:''}</section>`;
}
export function renderDiscussionWorkspace(m,{owner,t,esc,icon}){
 return `<section class="collaboration-workspace"><header class="collaboration-head">${owner?`<button type="button" class="text collaboration-back" data-workspace-action="discussion-cancel" data-id="${esc(m.id)}">${icon('back')} ${t('논의로 돌아가기')}</button>`:''}<h2 data-content-text>${esc(m.question)}</h2></header><div class="collaboration-content"><div data-meeting-notes-host></div><div data-discussion-results></div></div></section>`;
}
export function openDiscussionStart(root,{graph,questionId=null,question='',targetId='',t,esc,icon,start}){
 const nodes=graph.nodes.filter(n=>!n.temporary&&n.kind!=='memo'),dialog=document.createElement('dialog');dialog.className='collaboration-start';dialog.setAttribute('aria-label',t('함께 논의하기'));
 dialog.innerHTML=`<form><header><h3>${t('함께 논의하기')}</h3><button type="button" data-close class="icon-button" aria-label="${t('닫기')}">${icon('close')}</button></header><label>${t('함께 다룰 질문')}<input name="question" required maxlength="500" value="${esc(question)}" placeholder="${t('이번에 무엇을 함께 정할까요?')}"></label><label>${t('관련된 결정')}<select name="targetId"><option value="">${t('새 주제로 시작')}</option>${nodes.map(n=>`<option value="${esc(n.id)}" ${n.id===targetId?'selected':''}>${esc(t(n.label))} / ${esc(nodeTitle(n.content))}</option>`).join('')}</select></label><p role="alert" data-error></p><footer><button type="submit" class="primary">${t('논의 시작')} ${icon('next')}</button></footer></form>`;
 root.append(dialog);dialog.showModal();dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());
 dialog.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('[type=submit]');button.disabled=true;try{await start({question:form.elements.question.value,targetId:form.elements.targetId.value||null,questionId,method:form.elements.targetId.value?'compare':'explore'});dialog.close();}catch(err){dialog.querySelector('[data-error]').textContent=t(err.message);button.disabled=false;}});
}
const STATES=[['confirmed','채택'],['excluded','제외'],['pending','검토 필요']];
const REMOVE_MARK='<svg class="judgment-x" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 3.5 12.5 12.5M12.5 3.5 3.5 12.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const BLOCK_KEYS=['kind','text','url','quote','source','file','name','preview'];
const IMPLEMENTATION=['issue','feature','mechanism','technology','technologyReason','data','dataPlan','screen','flow'];
export function mountDiscussionResults(host,{meeting,graph,mapRevision,notes={},board={},initialJobs=[],positions={},owner,t,esc,icon,save,suggest,pull,flushNotes,finish,changed,attach,requestAi,cancelAi,aiOptions=()=>'',aiInput=()=>({}),aiReady=()=>false,showSource=()=>{},pickMaterial=null,loadImages=()=>{},runStage=async()=>null}){
 let previewTab='project',placement=null,stage='find';const openReasons=new Set();
 let step=Object.keys(meeting.results||{}).length?'results':'write',method=initialJobs.some(j=>j.target==='discussion:'+meeting.id)?'mine':'service',jobId=initialJobs.find(j=>j.target==='discussion:'+meeting.id)?.id||null,jobs=initialJobs,resultWriters=null,pendingEdits=Promise.resolve(),pendingWrites=0,textDrafts=new Map(),editError='';
 let m=meeting,g=graph,revision=mapRevision,draft=null,busy=false,reading=false,error='',review=false,preview=null,picker=null,context={notes:notes.text||'',notesRevision:notes.revision||0,board,mapRevision};
 const sources=()=>g.nodes.filter(n=>!n.temporary&&n.kind!=='memo'),node=id=>sources().find(n=>n.id===id);
 const roleOf=r=>r.kind==='add'?r.role:r.kind==='update'?node(r.targetId)?.role:null;
 const label=r=>t(r.kind==='question'?kinds.question:r.kind==='update'?kinds.update:NODE_TYPES.nodes[r.role]?.label||OUTCOME_ROLES.find(x=>x.id===r.role)?.label||kinds.add);
 const chip=r=>{const role=roleOf(r);return `<span class="neighbor-symbol idea-kind ${role?`role-${role}`:'is-question'}" aria-hidden="true">${icon(role?NODE_TYPES.nodes[role]?.icon||'problem':'question')}</span>`;};
 // A new judgment may hang under the map or under another result of this meeting (discussions.mjs scopeWithout).
 const scope=r=>discussionGraph({...m,results:Object.fromEntries(Object.entries(m.results||{}).filter(([k])=>k!==r.id))},g);
 const links=r=>{if(r.kind!=='add')return [];const model=scope(r);return model.nodes.filter(n=>!n.temporary&&n.kind!=='memo'&&n.content?.trim()&&(!IMPLEMENTATION.includes(r.role)||n.role==='solution'||IMPLEMENTATION.includes(n.role))&&!!resultConnection(model,r.role,n.id,r.nodeId));};
 const needsSolution=r=>r.kind==='add'&&IMPLEMENTATION.includes(r.role)&&(r.status||'confirmed')!=='excluded'&&!r.targetId;
 const personal=()=>g.nodes.filter(n=>n.personal&&!n.temporary&&n.kind!=='memo'&&n.content?.trim());
 const toggle=(key,state,name,action,disabled)=>`<div class="judgment-toggle" role="group" aria-label="${esc(t('{title} 결정 상태',{title:name}))}">${STATES.map(([v,l])=>`<button type="button" class="is-${v}" aria-pressed="${state===v}" data-result="${action}" data-key="${esc(key)}" data-status="${v}" ${disabled?'disabled':''}>${esc(t(l))}</button>`).join('')}</div>`;
 // 관련 자료 링크: links on a result go into the map with it as 관련 자료 (functions/discussions.mjs resultLinks).
 const linkList=(r,key,edit)=>{const links=r.links||[],mats=r.materials||[];if(!links.length&&!mats.length&&!edit)return '';
  return `<div class="decision-links">${links.map((l,i)=>`<p class="decision-link-item">${icon('link')}<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.text||l.url)}</a>${edit?`<button type="button" class="icon-button" data-result="link-remove" data-key="${esc(key)}" data-index="${i}" aria-label="${esc(t('링크 빼기'))}">${icon('close')}</button>`:''}</p>`).join('')}${mats.map((mat,i)=>`<div class="decision-material">${renderMaterials(mat,{t,esc,icon})}${edit?`<button type="button" class="icon-button" data-result="material-remove" data-key="${esc(key)}" data-index="${i}" aria-label="${esc(t('자료 빼기'))}">${icon('close')}</button>`:''}</div>`).join('')}${edit&&pickMaterial&&key!=='draft'&&links.length+mats.length<5?`<button type="button" class="text decision-material-add" data-result="material-add" data-key="${esc(key)}">${icon('link')} ${t('관련 자료 추가')}</button>`:''}</div>`;};
 // 원문 보기 (2026-11-28, user: "원문 어디서 나온 건지 … 살펴볼 수 있는 버튼"): an icon in the head opens the meeting document at it.
 const sourceButton=r=>{const d=r.sources?.[0];return d?`<button type="button" class="icon-button decision-source" data-result="source" data-key="${esc(r.id)}" data-document="${esc(d.id)}" aria-label="${esc(t('원문에서 보기'))}" title="${esc(t('원문에서 보기'))}">${icon('quote')}</button>`:'';};
 function block(r,isDraft=false){
  const key=isDraft?'draft':r.id,state=r.status||'confirmed',name=nodeTitle(r.text)||t('결정'),change=r.kind==='update'?node(r.targetId):null,edit=owner;
  const role=r.kind==='add'&&edit?`<select class="decision-role" data-field="role" data-key="${esc(key)}" aria-label="${t('결정 종류')}">${[...CURRENT_OUTCOME_ROLES,...(CURRENT_OUTCOME_ROLES.some(x=>x.id===r.role)?[]:OUTCOME_ROLES.filter(x=>x.id===r.role))].map(x=>`<option value="${x.id}" ${r.role===x.id?'selected':''}>${esc(t(x.label))}</option>`).join('')}</select>`:`<strong>${label(r)}</strong>`;
  const move=review&&r.kind==='add'&&!isDraft&&edit?dragHandle(r,key):'';
  const head=`<div class="decision-card-head">${move}${chip(r)}${role}${edit?`<div class="judgment-controls">${sourceButton(r)}${isDraft?'':toggle(key,state,name,'status',busy)}<button type="button" class="judgment-remove" data-result="${isDraft?'draft-cancel':'remove'}" data-key="${esc(key)}" aria-label="${esc(t('{title} 빼기',{title:name}))}" title="${esc(t('빼기'))}" ${busy?'disabled':''}>${REMOVE_MARK}</button></div>`:!edit?`<span class="idea-state is-${state}">${esc(t(STATES.find(s=>s[0]===state)[1]))}</span>`:''}</div>`;
  const options=links(r),target=scope(r).nodes.find(n=>n.id===r.targetId),link=review&&r.kind==='add'&&(options.length||r.targetId||IMPLEMENTATION.includes(r.role))?`<div class="decision-link ${needsSolution(r)?'is-missing':''}"><span>${t('위 항목')}</span><button type="button" class="decision-target-chip" data-placement-result="${esc(key)}" ${!edit||busy||isDraft||state==='excluded'?'disabled':''} title="${esc(target?nodeTitle(target.content):t('연결할 결정 고르기'))}">${icon('branch')}<span>${esc(target?nodeTitle(target.content):t('넣을 위치 고르기'))}</span></button>${edit&&r.targetId?`<button type="button" class="decision-unlink" data-result="unlink" data-key="${esc(key)}" aria-label="${t('이 결정의 연결 빼기')}">${icon('close')}</button>`:''}</div>`:'';

  return `<li class="decision-card is-${state}" data-block="${esc(key)}">${head}${change?`<div class="decision-change"><small>${t('바꿀 결정')}</small><p data-content-text>${esc(nodeTitle(change.content))}</p></div>`:''}${edit?`<textarea class="decision-text" data-field="text" data-key="${esc(key)}" rows="2" maxlength="4000" aria-label="${t('결정 내용')}" placeholder="${t('정한 내용을 적어 주세요.')}">${esc(textDrafts.get(key)??r.text??'')}</textarea>`:`<article class="markdown-body" data-content-text>${renderMarkdown(r.text)}</article>`}${review?`<div class="review-connection">${link}${change?`<small>${t('선택한 기존 결정의 내용을 이 내용으로 바꿔요.')}</small>`:''}</div>`:''}${edit?`<details class="decision-reason-fold" data-reason-key="${esc(key)}" ${r.reason?.text||openReasons.has(key)?'open':''}><summary>${icon('quote')} ${t('이유')}${r.reason?.text?'':` <small>${t('선택')}</small>`}</summary><textarea class="decision-reason" data-field="reason" data-key="${esc(key)}" rows="2" maxlength="4000" aria-label="${t('이유')}" placeholder="${t('왜 이렇게 정했는지 적어 주세요.')}">${esc(textDrafts.get('reason:'+key)??r.reason?.text??'')}</textarea></details>`:r.reason?.text?`<p class="decision-reason-text"><small>${t('이유')}</small> ${esc(r.reason.text)}</p>`:''}${linkList(r,key,edit&&!isDraft)}</li>`;
 }
 function personalList(){
  const list=personal();if(!list.length)return '';
  return `<section class="decision-personal"><h4>${icon('subject')} ${t('팀원이 AI와 정해 올린 결정')}</h4><p>${t('고른 상태는 회의를 마칠 때 반영돼요.')}</p><ul>${list.map(n=>{const state=m.judgments?.[n.id]?.status||'pending';return `<li class="decision-card is-${state}"><div class="decision-card-head"><span class="neighbor-symbol idea-kind role-${n.role}" aria-hidden="true">${icon(NODE_TYPES.nodes[n.role]?.icon||'problem')}</span><strong>${esc(t(n.label||NODE_TYPES.nodes[n.role]?.label||'결정'))}</strong>${owner&&!review?toggle(n.id,state,nodeTitle(n.content),'personal',busy):`<span class="idea-state is-${state}">${esc(t(STATES.find(s=>s[0]===state)[1]))}</span>`}</div><article class="markdown-body" data-content-text>${renderMarkdown(n.content)}</article></li>`;}).join('')}</ul></section>`;
 }
 function previewList(){
  const model=discussionGraph(m,g),ui={t,esc,icon,markdown:renderMarkdown,canReview:()=>false,nodeButton:(_n,text)=>`<article class="markdown-body">${renderMarkdown(text)}</article>`,nodeText:n=>`<article class="markdown-body">${renderMarkdown(n.content)}</article>`};
  return `<div class="collaboration-preview">${workspaceTabs([{id:'project',title:t('프로젝트'),symbol:'checklist'},{id:'implementation',title:t('구현'),symbol:'branch'}],previewTab,{label:t('반영할 결정'),esc,icon,attribute:'data-preview-tab',panel:'review-preview'})}${previewTab==='project'?renderValidityTable(model,{map:{}},'all',ui):renderImplementationTree(model,{map:{}},ui)}</div>`;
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
 function methodPicker(){return `<div class="organize-method">${workspaceTabs([{id:'service',title:t('서비스에서 정리'),symbol:'checklist'},{id:'mine',title:t('내 AI로 정리'),symbol:'spark'}],method,{label:t('정리 방식'),esc,icon,attribute:'data-organize-method',panel:'organize-method'})}<small>${t('정리 대상: 회의의 전체 문서')}</small>${method==='mine'?`<div>${aiOptions()}</div>${!aiReady()?`<p class="run-now is-stale">${t('요청을 받을 내 AI 연결을 켜 주세요.')} <button type="button" class="run-now-link" data-workspace-action="project-tab" data-tab="ai">${t('AI 작업에서 연결하기')}</button></p>`:''}`:''}</div>`;}
 function dragHandle(r,key){return `<button type="button" class="decision-drag-handle" data-placement-result="${esc(key)}" data-placement-drag draggable="true" aria-label="${esc(t('{title} 옮기기',{title:nodeTitle(r.text)||t('결정')}))}" title="${t('끌어서 부모 아래로 옮기기')}" ${busy||r.status==='excluded'||!links(r).length?'disabled':''}>${icon('grip')}</button>`;}
 function decoratePreview(){
  const model=discussionGraph(m,g);host.querySelectorAll('.collaboration-preview .idea-filter-bar').forEach(el=>el.remove());
  for(const n of model.nodes){
   const item=host.querySelector(`.collaboration-preview [data-judgment-row="${CSS.escape(n.id)}"]`);if(!item)continue;const row=item.matches('.impl-root-text')?item.parentElement:item;row.dataset.placementTarget=n.id;
   const pick=document.createElement('button');pick.type='button';pick.className='decision-place-here';pick.dataset.placementPick=n.id;pick.textContent=t('이 아래로 넣기');pick.setAttribute('aria-label',t('{title} 아래로 넣기',{title:nodeTitle(n.content)}));pick.hidden=true;(row.matches('tr')?row.firstElementChild:row).append(pick);
   const result=Object.values(m.results||{}).find(r=>r.nodeId===n.id&&r.kind==='add');if(result&&owner){const handle=document.createElement('span');handle.innerHTML=dragHandle(result,result.id);(row.matches('tr')?row.firstElementChild:row).prepend(handle.firstElementChild);}
   if(n.context===true)continue;const kind=n.context===false?'changed':'new';row.classList.add('review-'+kind);
  }
 }
 // 진행 체크리스트 (2026-11-29, user: "로딩이 좀 애매한 거 같아 일단 바로 넘겨버리고 이전에 있던 클로드 작업 체크리스트처럼"):
 // the service's steps with the one running now (functions/discussion-pipeline.mjs stages), or my AI's job timeline.
 const STAGES=[['find','결정 찾기'],['group','같은 결정 묶기'],['solution','해결법 정하기'],['map','맵과 대조'],['reason','이유 찾기'],['judge','처음 상태 고르기']];
 function progressView(job){
  if(jobId)return `<div class="decision-progress">${runTimeline(job||{stage:'sent'},t,Date.now(),{reading:'회의 문서 읽기',writing:'결정 찾고 정리하기',uploading:'찾은 결정 올리기'})}<button type="button" class="text" data-result="cancel-ai">${t('요청 취소')}</button></div>`;
  const at=Math.max(0,STAGES.findIndex(([id])=>id===stage));
  return `<ol class="decision-progress progress-checklist" role="status" aria-live="polite">${STAGES.map(([id,label],i)=>`<li class="is-${i<at?'done':i===at?'now':'todo'}"><span class="progress-mark" aria-hidden="true">${i<at?icon('check'):''}</span>${esc(t(label))}</li>`).join('')}</ol>`;
 }
 function render(){
  resultWriters?.dispose();review=step==='connect';
  const cards=[...(draft?[block(draft,true)]:[]),...Object.values(m.results||{}).map(r=>block(r))];
  const job=jobs.find(j=>j.id===jobId),waiting=!!jobId&&!job?.failure,working=reading||waiting;
  const title=step==='write'?'회의 내용 정리':step==='connect'?'맵에 넣을 자리':'찾은 결정';
  host.innerHTML=`<section class="collaboration-results"><header class="review-heading"><div><h3>${t(title)}</h3></div>${step==='results'&&!working?`<div><button type="button" class="text" data-result="new">${icon('plus')} ${t('직접 추가')}</button></div>`:''}</header>
  ${step==='write'?methodPicker():''}${working?progressView(job):''}
  ${error||job?.failure?`<p role="alert">${esc(error||job.failureReason||t('AI 정리가 끝나지 않았어요. 다시 시도해 주세요.'))}</p>`:''}
  ${step!=='write'&&!working?`<div class="${review?'review-layout':''}"><div>${cards.length?`<ol class="collaboration-result-list decision-cards">${cards.join('')}</ol>`:`<p class="collaboration-empty">${t('찾은 결정이 없어요. 회의 문서에서 문장을 골라 담거나 직접 추가할 수 있어요.')}</p>`}${personalList()}</div>${review?`<section class="review-map-panel"><h4>${t('아이디어 맵 미리보기')}</h4><p class="connection-guide" data-placement-status role="status" aria-live="polite">${t('회의에서 나온 항목을 트리의 원하는 부모 아래로 끌어 놓으세요.')}</p>${previewList()}</section>`:''}</div>`:''}
  <footer>${review&&owner&&!working&&demoMode()?`<button type="button" class="demo-shortcut" data-result="demo-place">빈 자리 자동으로 채우기 (시연)</button>`:''}${step!=='write'?`<button type="button" data-result="${review?'results-back':'back'}">${t('이전 단계')}</button>`:''}${!working?`<button type="button" class="primary" data-result="${step==='write'?'organize':review?'finish':'review'}" ${busy||!owner||step==='write'&&method==='mine'&&!aiReady()?'disabled':''}>${t(review?'맵에 넣고 마치기':'다음 단계')}</button>`:''}${review&&m.questionId?`<label><input type="checkbox" data-close-question> ${t('처음의 질문을 해결했어요')}</label>`:''}</footer></section>`;
  if(review)decoratePreview();
  if(!review)placement?.cancel();else placement?.refresh();
  resultWriters=mountDocumentWriters(host,{t,esc,icon,selector:'textarea.decision-text,textarea.decision-reason'});
  for(const a of host.querySelectorAll('textarea.decision-reason'))grow(a);
  loadImages(host);
 }
 const grow=a=>{a.style.height='auto';a.style.height=a.scrollHeight+2+'px';};
 const wire=r=>({id:r.id,kind:r.kind,text:r.text,...(r.materials?{materials:r.materials.map(p=>({text:p.text||'',blocks:(p.blocks||[]).map(bl=>Object.fromEntries(Object.entries(bl).filter(([k])=>BLOCK_KEYS.includes(k))))}))}:{}),...(r.links?.length?{links:r.links.map(l=>({url:l.url,...(l.text?{text:l.text}:{})}))}:{}),...(r.kind==='add'?{role:r.role}:{}),targetId:r.targetId||null,quote:r.quote||'',status:r.status||'confirmed',reason:r.reason?.text?{key:r.reason.source?.key||r.reason.key||null,text:r.reason.text}:null});
 async function send(input){const value=await save({meetingId:m.id,expectedRevision:m.revision,...input});m=value.meeting;changed(m);}
 async function run(fn){if(busy)return;busy=true;error='';try{await fn();}catch(err){error=t(err.message);try{await receiveLatest();}catch{}}finally{busy=false;if(host.isConnected)render();}}
 async function receiveLatest(){const v=await pull();m=v.meeting;g=v.graph;revision=v.mapRevision;jobs=v.jobs||[];context={notes:v.notes?.text||'',documents:v.notes?.documents,notesRevision:v.notesRevision,board:v.board,mapRevision:revision};changed(m);}
 // 결과 정리: once, when the meeting ends, for a document revision not read yet (the server checks it again).
 async function read(){
  if(reading||!host.isConnected)return;
  reading=true;error='';render();
  try{await flushNotes();await receiveLatest();stage='find';step='results';render();
   if(method==='mine'){const r=await requestAi({meetingId:m.id,...aiInput()});jobId=r.request;await receiveLatest();return;}
   if(context.notes.trim()&&m.extracted?.notesRevision!==context.notesRevision){
    const runId=[...crypto.getRandomValues(new Uint8Array(12))].map(x=>x.toString(16).padStart(2,'0')).join('');
    const poll=setInterval(async()=>{try{const run=await runStage(runId);if(reading&&run?.stage&&run.stage!==stage){stage=run.stage;render();}}catch{}},1500);
    try{const v=await suggest({meetingId:m.id,runId});if(v?.meeting){m=v.meeting;changed(m);}}finally{clearInterval(poll);}
   }}catch(err){error=t(err.message);}
  finally{reading=false;if(host.isConnected)render();}
 }

 // Editing in place: a field saves when it is left (change), a draft once it has text.
 host.addEventListener('input',e=>{if(e.target.matches('textarea.decision-text'))textDrafts.set(e.target.dataset.key,e.target.value);if(e.target.matches('textarea.decision-text,textarea.decision-reason'))grow(e.target);});
 host.addEventListener('change',e=>{
  const f=e.target.dataset.field,key=e.target.dataset.key;if(!f||!key)return;
  const base=key==='draft'?draft:m.results?.[key];if(!base)return;
  const next={...base};
  if(f==='text')next.text=e.target.value.trim();
  if(f==='reason')next.reason=e.target.value.trim()?{key:null,text:e.target.value.trim()}:null;
  if(f==='role'){next.role=e.target.value;if(next.targetId&&!links(next).some(n=>n.id===next.targetId))next.targetId=null;}
  if(f==='targetId')next.targetId=e.target.value||null;
  if(key==='draft'){draft=next;if(!next.text){if(f==='text'){editError=error=t('결정 내용을 적어 주세요.');render();}else if(['role','targetId'].includes(f))render();return;}}
  else if(!next.text){editError=error=t('결정 내용을 적어 주세요.');render();return;}
  if(f==='text'){pendingWrites++;pendingEdits=pendingEdits.then(async()=>{await send({result:wire({...base,text:next.text})});if(textDrafts.get(key)?.trim()===next.text)textDrafts.delete(key);editError='';if(key==='draft')draft=null;}).catch(e=>{editError=error=t(e.message);}).finally(()=>{pendingWrites--;if(!placement.active()&&!editing())render();});return;}
  run(async()=>{await send({result:wire(next)});if(key==='draft')draft=null;});
 });
 host.addEventListener('submit',e=>{const f=e.target.closest('[data-link-key]');if(!f)return;e.preventDefault();
  const key=f.dataset.linkKey,url=f.elements.url.value.trim(),r=m.results?.[key];if(!r||!url)return;
  if(!/^https?:\/\//i.test(url)){error=t('링크 주소는 http:// 또는 https://로 시작해야 해요.');render();return;}
  run(()=>send({result:wire({...r,links:[...(r.links||[]),{url}]})}));});
 host.addEventListener('toggle',e=>{const d=e.target.closest?.('[data-reason-key]');if(d)d.open?openReasons.add(d.dataset.reasonKey):openReasons.delete(d.dataset.reasonKey);},true);
 host.addEventListener('focusout',e=>{const card=e.target.closest('[data-block]');if(!card||card.contains(e.relatedTarget))return;const r=m.results?.[card.dataset.block]||draft;const area=card.querySelector('textarea.decision-text');if(area&&area.value!==(r?.text||''))area.dispatchEvent(new Event('change',{bubbles:true}));const why=card.querySelector('textarea.decision-reason');if(why&&why.value.trim()!==(r?.reason?.text||''))why.dispatchEvent(new Event('change',{bubbles:true}));});
 host.addEventListener('click',async e=>{
  const methodButton=e.target.closest('[data-organize-method]');if(methodButton){const before=method==='service'?0:1;method=methodButton.dataset.organizeMethod;render();activateWorkspaceTab(host.querySelector('[data-organize-method]')?.parentElement,before);return;}const previewButton=e.target.closest('[data-preview-tab]');if(previewButton){const before=previewTab==='project'?0:1;previewTab=previewButton.dataset.previewTab;render();activateWorkspaceTab(host.querySelector('[data-preview-tab]')?.parentElement,before);return;}
  const mk=e.target.closest('[data-mark]');if(mk){host.querySelector(`[data-block="${CSS.escape(mk.dataset.mark)}"]`)?.scrollIntoView({behavior:'smooth',block:'center'});return;}
  const b=e.target.closest('[data-result]');if(!b||busy)return;const a=b.dataset.result;await pendingEdits;if(pendingWrites||busy||placement.saving())return;if(editError&&!['source','remove'].includes(a)){error=editError;render();return;}error='';
  if(a==='layout'){render();return;}if(a==='back'){step='write';review=false;render();return;}if(a==='results-back'){step='results';review=false;render();return;}if(a==='organize'){await read();return;}if(a==='source'){const r=m.results[b.dataset.key],d=r?.sources?.find(d=>d.id===b.dataset.document);if(d)showSource(d);return;}if(a==='cancel-ai'){await run(async()=>{await cancelAi(jobId);jobId=null;step='write';await receiveLatest();});return;}
  if(a==='retry'){read();return;}
  // 시연 모드: 연결할 결정을 아직 고르지 않은 구현 결정마다 첫 해결법(없으면 첫 후보) 아래에 둔다.
  if(a==='demo-place'){await run(async()=>{for(const r of Object.values(m.results||{}).filter(needsSolution)){const target=links(r).find(n=>n.role==='solution')||links(r)[0];if(target)await send({result:wire({...r,targetId:target.id})});}});return;}
  if(a==='draft-cancel'){draft=null;render();return;}
  if(a==='new'){draft={id:'outcome:'+crypto.randomUUID(),kind:'add',role:'feature',targetId:null,text:'',quote:'',status:'confirmed'};render();host.querySelector('[data-block="draft"] textarea.decision-text')?.focus();return;}
  if(a==='unlink'){const r=m.results?.[b.dataset.key];if(r)await run(()=>send({result:wire({...r,targetId:null})}));return;}
  if(a==='material-add'){const r=m.results?.[b.dataset.key];if(!r)return;const mat=await pickMaterial({content:r.text});if(mat)await run(()=>send({result:wire({...r,materials:[...(r.materials||[]),{text:mat.text||'',blocks:mat.blocks||[]}]})}));return;}
  if(a==='material-remove'){const r=m.results?.[b.dataset.key];if(r)run(()=>send({result:wire({...r,materials:(r.materials||[]).filter((_,i)=>i!==+b.dataset.index)})}));return;}
  if(a==='link-remove'){const r=m.results?.[b.dataset.key];if(r)run(()=>send({result:wire({...r,links:(r.links||[]).filter((_,i)=>i!==+b.dataset.index)})}));return;}
  if(a==='attach'){openAttach();return;}
  if(a==='status'){const r=m.results?.[b.dataset.key];if(r&&(r.status||'confirmed')!==b.dataset.status)run(()=>send({result:wire({...r,status:b.dataset.status})}));return;}
  if(a==='remove'){const id=b.dataset.key;if(m.results?.[id])run(async()=>{await send({removeId:id});textDrafts.delete(id);editError='';});return;}
  if(a==='personal'){if((m.judgments?.[b.dataset.key]?.status||'pending')!==b.dataset.status)run(()=>send({judgment:{nodeId:b.dataset.key,status:b.dataset.status}}));return;}
  if(a==='review'){await run(async()=>{await flushNotes();await receiveLatest();if(m.extracted&&m.extracted.notesRevision!==context.notesRevision)throw Error(t('문서가 바뀌었어요. 내용을 다시 정리해 주세요.'));step='connect';review=true;draft=null;});return;}
  if(a==='finish'){
   busy=true;b.disabled=true;
   try{
    if(Object.values(m.results||{}).some(needsSolution))throw Error(t('구현 결정을 연결할 결정을 골라 주세요.'));
    const closeQuestion=!!host.querySelector('[data-close-question]')?.checked;await flushNotes();if(m.extracted&&m.extracted.notesRevision!==context.notesRevision)throw Error(t('정리한 뒤 문서가 바뀌었어요. 문서로 돌아가 다시 정리해 주세요.'));const v=await pull();
    if(v.meeting.revision!==m.revision||v.mapRevision!==revision){m=v.meeting;g=v.graph;revision=v.mapRevision;changed(m);throw Error(t('팀의 결과나 맵이 바뀌었어요. 미리보기를 다시 확인해 주세요.'));}
    await finish({meetingId:m.id,expectedRevision:m.revision,mapRevision:revision,notesRevision:v.notesRevision,closeQuestion});return;
   }catch(err){error=t(err.message);}finally{busy=false;if(host.isConnected)render();}
  }
 });
 async function flushEdits(){for(const area of host.querySelectorAll('textarea.decision-text'))if(textDrafts.has(area.dataset.key))area.dispatchEvent(new Event('change',{bubbles:true}));await pendingEdits;if(editError)throw Error(editError);}
 placement=mountDecisionPlacement(host,{t,label:key=>nodeTitle(m.results?.[key]?.text||''),targets:key=>links(m.results?.[key]||{}).map(n=>n.id),start:(key,keepTab)=>{const r=m.results?.[key],tab=IMPLEMENTATION.includes(r?.role)||r?.role==='rule'?'implementation':'project';if(!keepTab&&previewTab!==tab){previewTab=tab;const panel=host.querySelector('.collaboration-preview');if(panel){panel.outerHTML=previewList();decoratePreview();}}},error:err=>{error=t(err.message);render();},place:async(key,targetId)=>{
  await flushEdits();const r=m.results?.[key];if(!r||!links(r).some(n=>n.id===targetId))throw Error(t('연결할 결정이 바뀌었어요. 다시 골라 주세요.'));
  if(r.targetId===targetId)return;busy=true;try{await send({result:wire({...r,targetId})});}finally{busy=false;render();}
 }});
 // 문장 골라 담기 (2026-11-28, user: "문서에서 고르기는 뭐하는건지 모르겠어"): selecting text in the meeting document shows
 // "결정으로 담기" next to it; the sentence becomes a result block with the selection as its source.
 document.querySelectorAll('.select-to-decision').forEach(el=>el.remove());
 const floater=document.createElement('button');floater.type='button';floater.className='select-to-decision';floater.hidden=true;floater.innerHTML=`${icon('plus')} ${t('결정으로 담기')}`;document.body.append(floater);
 let picked='';
 const notesArea=()=>document.querySelector('[data-meeting-notes-host] textarea[data-meeting-notes], .meeting-notes textarea[data-meeting-notes]');
 const onSelect=()=>{const sel=document.getSelection(),area=notesArea(),dom=area?.documentWriter?.dom;
  const text=sel&&!sel.isCollapsed?sel.toString().trim():'';
  if(!owner||!dom||!text||text.length<2||text.length>4000||!dom.contains(sel.anchorNode)||!dom.contains(sel.focusNode)){floater.hidden=true;picked='';return;}
  picked=text;const rect=sel.getRangeAt(0).getBoundingClientRect();floater.style.top=Math.max(8,rect.top-44)+'px';floater.style.left=Math.max(8,rect.left)+'px';floater.hidden=false;};
 document.addEventListener('selectionchange',onSelect);
 floater.addEventListener('mousedown',e=>e.preventDefault());
 floater.addEventListener('click',()=>{const text=picked,area=notesArea();floater.hidden=true;picked='';if(!text)return;
  const quote=area?.value.includes(text)?text:'';
  run(async()=>{await flushNotes();if(step==='write')step='results';await send({result:wire({id:'outcome:'+crypto.randomUUID(),kind:'add',role:'feature',targetId:null,text,quote,status:'confirmed'})});document.getSelection()?.removeAllRanges();});});
 render();
 const editing=()=>!!draft?.text?.trim()||host.contains(document.activeElement)&&(document.activeElement.isContentEditable||document.activeElement.matches?.('textarea,select'));
 return {host,meetingId:m.id,receive(next,model,mapRev,extra){if(next.id!==m.id)return;m=next;if(model){g=model;revision=mapRev;}if(extra){context={...extra,mapRevision:revision};jobs=extra.jobs||jobs;}if(!jobId){jobId=jobs.find(j=>j.target==='discussion:'+m.id)?.id||null;if(jobId){method='mine';step='results';}}if(jobId&&m.extracted?.request===jobId&&m.extracted?.notesRevision===context.notesRevision){jobId=null;step='results';}if(!busy&&!reading&&!pendingWrites&&!picker?.open&&!placement.active()&&!editing())render();},dirty:()=>!!draft?.text?.trim()||!!textDrafts.size,flush:flushEdits,dispose(){document.removeEventListener('selectionchange',onSelect);floater.remove();placement.dispose();resultWriters?.dispose();picker?.close();preview?.dispose?.();}};
}

