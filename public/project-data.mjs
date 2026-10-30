import {GOAL_PRESETS,GOAL_TOPICS,GOAL_ICONS} from '../functions/goal-planning.mjs';
import {evidenceType,kindClass,mountEvidenceTypes} from './evidence.mjs';
import {mountSlideComposer} from './slide-composer.mjs';
import {formDraft,mountPreparationForm,renderMaterials,materialText,sourceTitle,sourceSearchText} from './preparation-form.mjs';
import {materialUrl} from '../functions/preparation-graph.mjs';
import {HISTRON} from '../functions/project-types.mjs';
import {scheduleOf,daysUntil,validDate,addEvents} from '../functions/schedule.mjs';
import {mountScheduleImport} from './schedule-import.mjs';
import {mountImageEditor} from './image-editor.mjs';

export function mountProjectData(root,{projectName='',kind,integrated=false,owner=false,editGoal=()=>{},editPurpose=()=>{},value,cached,remember=()=>{},sources=[],graph,constraints={},copy,save,reload,saveSource,questions,openSource=()=>{},selected:initialSource,upload,imageUrl,locate,t,esc,icon,classify,classifySlide,linkPreview}){
 if(kind==='outline')return mountSlideComposer(root,{value,cached,graph,sources,classifySlide,remember,save,reload,copy,imageUrl,constraints,title:projectName,t,esc,icon});
 const initial=v=>kind==='board'?{revision:v?.revision||0,...scheduleOf(v)}:v||{revision:0,sections:[]};
 let draft=structuredClone(cached||initial(value)),dirty=!!cached,busy=false,error='',editing=null,selectedSource=initialSource||sources[0]?.id,query='',filter='all',scheduleEditor=null,disposed=false,questionAt=0;
 const node=id=>graph.nodes.find(n=>n.id===id&&!n.temporary),message=()=>error?`<p role="alert">${esc(error)}</p>`:'';
 const symbol=n=>`<span class="neighbor-symbol role-${esc(n.role||'')}">${icon(HISTRON.nodes[n.role]?.icon||'map')}</span>`;
 let categoryController,editorController;
 function render(){
  categoryController?.dispose();editorController?.dispose();
  if(kind==='questions'){
   const open=(questions?.list||[]).filter(q=>!questions.dismissed.includes(q.id)&&!sources.some(s=>s.material.question&&s.material.text===q.question));if(questionAt>=open.length)questionAt=0;
   const kept=sources.filter(s=>s.material.question);
   root.innerHTML=`<section class="question-page"><header class="data-page-heading"><h2>${t('예상 질문')}</h2></header>${message()}<section class="question-cards"><header><div><h3>${t('준비할 질문')}</h3><p>${t('아직 정하지 않았거나 세션에서 묻지 않은 것이에요. 발표에서 받으면 어떻게 답할지 준비해 두세요.')}</p></div>${open.length>3?`<button type="button" class="text" data-question-more>${icon('refresh')} ${t('다른 질문')} <span>${Math.floor(questionAt/3)+1}/${Math.ceil(open.length/3)}</span></button>`:''}</header>${open.length?`<div class="question-card-list">${open.slice(questionAt,questionAt+3).map(q=>`<article class="question-card"><p data-content-text>${esc(q.question)}</p>${q.about?(q.nodeId?`<button type="button" class="text question-about" data-locate="${esc(q.nodeId)}">${icon('map')} <span data-content-text>${esc(q.about)}</span></button>`:`<span class="question-about" data-content-text>${esc(q.about)}</span>`):''}<footer><button type="button" class="text" data-question-dismiss="${esc(q.id)}">${t('버리기')}</button><button type="button" class="primary" data-question-keep="${esc(q.id)}">${icon('plus')} ${t('자료실에 넣기')}</button></footer></article>`).join('')}</div>`:`<p class="question-empty">${t('지금 맵에서 새로 준비할 질문은 없어요.')}</p>`}</section>${kept.length?`<section class="question-kept"><h3>${t('자료실에 넣은 질문')} <span>${kept.length}</span></h3><ul>${kept.map(s=>`<li><button type="button" class="text" data-source-open="${esc(s.id)}">${icon('question')}<span data-content-text>${esc(s.material.text||'')}</span>${icon('next')}</button></li>`).join('')}</ul></section>`:''}</section>`;
   return;
  }
  if(kind==='materials'){
   const kinds=s=>{const b=s.material.blocks||[];return s.material.question?'question':b.some(x=>x.kind==='image')?'image':b[0]?.kind||'text';};
   const FILTERS=[['all','전체',()=>true],['link','링크',s=>kinds(s)==='link'],['quote','인용',s=>kinds(s)==='quote'],['file','파일',s=>kinds(s)==='file'],['image','이미지',s=>kinds(s)==='image'],['question','예상 질문',s=>kinds(s)==='question']];
   const shown=FILTERS.find(f=>f[0]===filter)||FILTERS[0],pills=FILTERS.filter(([id,,test])=>id==='all'||sources.some(test));
   const detail=s=>{const b=(s.material.blocks||[])[0],text=b?.kind==='link'?materialUrl(b.url)?.hostname||'':b?.kind==='quote'?b.source||'':b?.file?.name||'';return text===sourceTitle(s.material,t)?'':text;};
   const lead=s=>{const image=(s.material.blocks||[]).find(b=>b.kind==='image'&&b.file?.path);return image?`<img class="source-thumb" data-storage-src="${esc(image.file.path)}" alt="">`:`<span class="source-type-icon kind-${kinds(s)}">${icon({quote:'quote',link:'link',file:'file',text:'report',question:'question'}[kinds(s)]||'file')}</span>`;};
   const filtered=sources.filter(s=>shown[2](s)&&sourceSearchText(s).includes(query));if(!filtered.some(s=>s.id===selectedSource))selectedSource=filtered[0]?.id;
   const selected=sources.find(s=>s.id===selectedSource);
      root.innerHTML=`<section class="source-library"><header class="data-page-heading"><h2>${t('자료실')}</h2><button type="button" class="primary" data-source-new>${icon('plus')} ${t('자료 추가')}</button></header>${message()}${sources.length?`<div class="library-layout"><aside class="library-browser"><input class="source-search" type="search" data-source-search aria-label="${t('자료 찾기')}" placeholder="${t('자료 찾기')}" value="${esc(query)}"><div class="source-filters" role="group" aria-label="${t('자료 종류')}">${pills.map(([id,label])=>`<button type="button" data-source-filter="${id}" aria-pressed="${shown[0]===id}">${t(label)}</button>`).join('')}</div><div class="source-list">${sources.map(s=>`<button type="button" class="library-item${kindClass(s.material)}" data-source-toggle="${esc(s.id)}" data-source-row data-search="${esc(sourceSearchText(s))}" aria-pressed="${selectedSource===s.id}" ${shown[2](s)&&sourceSearchText(s).includes(query)?'':'hidden'} ${shown[2](s)?'':'data-filtered'}>${lead(s)}<span class="source-row-title"><strong>${esc(sourceTitle(s.material,t))}</strong>${detail(s)?`<small>${esc(detail(s))}</small>`:''}</span>${s.uses.length?`<span class="library-linked" title="${t('연결된 노드')}">${t('{n}곳',{n:s.uses.length})}</span>`:''}</button>`).join('')}</div><p class="source-list-empty" data-source-none ${filtered.length?'hidden':''}>${t('맞는 자료가 없어요.')}</p></aside><section class="library-detail${selected?kindClass(selected.material):''}"${selected?` data-evidence-card="${esc(selected.id)}"`:''}>${selected?`<header><span>${lead(selected)}</span><h3>${esc(sourceTitle(selected.material,t))}</h3>${evidenceType(selected.material,{t,esc,icon,key:selected.id})}<button type="button" class="text library-edit" data-source-edit="${sources.indexOf(selected)}">${icon('edit')} ${t('수정')}</button></header>${selected.material.blocks?.length?`<div class="source-library-content">${renderMaterials({blocks:selected.material.blocks},{t,esc,icon})}</div>`:''}${selected.uses.length?`<section class="source-row-uses-list"><h4>${t('연결된 노드')}</h4><div class="source-uses">${selected.uses.map(use=>{const n=node(use.nodeId);return `<button type="button" data-locate="${esc(use.nodeId)}">${n?symbol(n):icon('map')}<span><small>${t(use.label||'제안')}</small>${esc(use.content||'')}${use.usage?`<em class="source-use-statement">${esc(use.usage)}</em>`:''}</span>${icon('next')}</button>`;}).join('')}</div></section>`:''}`:`<p class="library-detail-empty">${t('자료를 고르면 내용과 연결된 노드를 볼 수 있어요.')}</p>`}</section></div>`:`<div class="source-library-empty">${icon('file')}<h3>${t('함께 쓸 자료를 모아 두세요.')}</h3><p>${t('링크, 사진, 파일을 모아 두고 아이디어에 관련 자료로 연결할 수 있어요.')}</p></div>`}<div data-source-editor></div></section>`;
   if(editing){const host=root.querySelector('[data-source-editor]');host.innerHTML=`<dialog class="source-editor" aria-label="${t('자료')}"><header><h3>${t('자료')}</h3><button type="button" class="icon-button" data-source-close aria-label="${t('닫기')}">${icon('close')}</button></header><div data-source-form></div></dialog>`;const dialog=host.querySelector('dialog');dialog.showModal();dialog.addEventListener('cancel',()=>{editing=null;});
    editorController=mountPreparationForm(host.querySelector('[data-source-form]'),editing.draft,{t,esc,icon,sourceMode:true,agenda:{role:'evidence'},classify,linkPreview,upload,imageUrl,rendered:loadImages,save:async input=>{const material=input.preparation.materials?.[0];if(!material)throw Error(t('자료를 넣어 주세요.'));const {text='',blocks,category}=material,result=await saveSource({sourceId:editing.source?.id,material:{text,blocks,...(category?{category}:{}),...(editing.source?.material.question?{question:true}:{})},expectedRevision:editing.source?.revision||0});sources=result.resources;selectedSource=result.sourceId||editing.source?.id;editing=null;render();return {answer:{revision:1}};}});
   }categoryController=mountEvidenceTypes(root,{icon,t,entries:()=>!editing&&selected&&!selected.material.question?[{key:selected.id,material:selected.material,source:selected,targets:selected.uses.slice(0,3).map(use=>({label:use.label||'',content:use.content||''}))}]:[],classify,change:async entry=>{const result=await saveSource({sourceId:entry.source.id,expectedRevision:entry.source.revision,material:entry.material});sources=result.resources;render();},failed:err=>{error=err.message;render();}});loadImages();return;
  }
  if(kind==='board'){
   const goalsOf=id=>integrated?(draft.goals||[]).filter(g=>id?g.eventId===id:!g.eventId||!draft.events.some(e=>e.id===g.eventId)):[];
   const goalTitle=g=>g.kind==='purpose'&&g.title===g.checks.map(c=>c.text||GOAL_TOPICS[c.type]).join(', ').slice(0,100)?g.checks.map(c=>c.text||t(GOAL_TOPICS[c.type])).join(', '):g.title;
   const goalContent=g=>{const auto=g.kind==='purpose'&&g.checks?.length&&g.title===g.checks.map(c=>c.text||GOAL_TOPICS[c.type]).join(', ').slice(0,100);return auto?`<span class="schedule-goal-items">${g.checks.map(c=>`<span class="schedule-goal-item">${icon(GOAL_ICONS[c.type]||'check')}<span data-content-text>${esc(c.text||t(GOAL_TOPICS[c.type]))}</span></span>`).join('')}</span>`:`<span class="schedule-goal-item">${icon('check')}<span data-content-text>${esc(goalTitle(g))}</span></span>`;};
   const presetContent=()=>`<span class="schedule-goal-items">${(GOAL_PRESETS[draft.purpose]?.checks||[]).map(type=>`<span class="schedule-goal-item">${icon(GOAL_ICONS[type])}<span>${t(GOAL_TOPICS[type])}</span></span>`).join('')}</span>`;
   const goalList=(list,eventId)=>integrated&&(list.length||owner&&eventId)?`<ul class="schedule-goals">${list.map(g=>`<li>${owner?`<button type="button" class="schedule-goal" data-goal-edit="${esc(g.id)}">${goalContent(g)}</button><button type="button" class="icon-button schedule-goal-remove" data-goal-remove="${esc(g.id)}" aria-label="${esc(t('{name} 목표 지우기',{name:g.title}))}">${icon('trash')}</button>`:`<span class="schedule-goal">${goalContent(g)}</span>`}</li>`).join('')}${owner&&eventId?`<li><button type="button" class="text schedule-goal-add" data-goal-add="${esc(eventId)}" ${(draft.goals?.length||0)>=10?'disabled':''}>${icon('plus')} ${t('목표 추가')}</button></li>`:''}</ul>`:'';
   const next=[...draft.events].filter(e=>daysUntil(e.date)>=0).sort((a,b)=>a.date.localeCompare(b.date))[0]?.id;
   const day=date=>{const [y,m,d]=date.split('-').map(Number);return {main:`${y!==new Date().getFullYear()?y+'.':''}${String(m).padStart(2,'0')}.${String(d).padStart(2,'0')}`,sub:t(['일','월','화','수','목','금','토'][new Date(y,m-1,d).getDay()])};};
   const sorted=[...draft.events].sort((a,b)=>a.date.localeCompare(b.date)),monthOf=e=>e?.date.slice(0,7);
   const events=sorted.map((e,i)=>{const days=daysUntil(e.date),d=day(e.date);return `${i===0||monthOf(e)!==monthOf(sorted[i-1])?`<li class="schedule-month" aria-hidden="true">${t('{y}년 {m}월',{y:e.date.slice(0,4),m:+e.date.slice(5,7)})}</li>`:''}<li class="schedule-event${e.id===next?' is-next':''}${days<0?' is-past':''}"><button type="button" class="schedule-event-view" data-event-edit="${esc(e.id)}" aria-label="${esc(t('{title} 고치기',{title:e.title}))}"><span class="schedule-day"><strong>${esc(d.main)}</strong><small>${esc(d.sub)}</small></span><span class="schedule-title" data-content-text>${esc(e.title)}</span><span class="schedule-when">${esc(days===0?t('오늘'):days<0?t('지남'):`D-${days}`)}</span></button>${goalList(goalsOf(e.id),e.id)}</li>`;}).join('');
   const undated=goalsOf(null),conditions=draft.conditions.map(c=>`<li class="schedule-condition"><button type="button" class="schedule-condition-view" data-condition-edit="${esc(c.id)}"><span data-content-text>${esc(c.text)}</span>${icon('edit')}</button></li>`).join('');
   root.innerHTML=`<section class="project-data-page schedule-page${integrated?' is-integrated':''}"><header class="data-page-heading"><h2>${t('일정')}</h2><div class="schedule-head-actions"><button type="button" data-event-import ${draft.events.length>=30?'disabled':''}>${icon('file')} ${t('PDF에서 가져오기')}</button><button type="button" class="primary" data-event-add ${draft.events.length>=30?'disabled':''}>${icon('plus')} ${t('일정 추가')}</button></div></header>${!scheduleEditor?message():''}<section class="schedule-purpose"><h3>${t('프로젝트 전체 목표')}</h3>${undated.length?goalList(undated,null):owner?`<button type="button" class="text" data-purpose-edit>${draft.purpose?presetContent():t('전체 목표 정하기')}</button>`:`<p>${draft.purpose?presetContent():t('아직 정하지 않았어요.')}</p>`}</section><div class="schedule-columns"><section class="schedule-section">${events?`<ol class="schedule-events">${events}</ol>`:`<p class="schedule-empty">${t('아직 일정이 없어요.')}</p>`}</section><section class="schedule-section schedule-conditions-section"><h3>${t('조건')}</h3>${conditions?`<ul class="schedule-conditions">${conditions}</ul>`:''}<button type="button" class="text schedule-add" data-condition-add ${draft.conditions.length>=50?'disabled':''}>${icon('plus')} ${t('조건 추가')}</button></section></div><div data-schedule-import></div>${scheduleEditor?scheduleDialog():''}</section>`;
   const dialog=root.querySelector('[data-schedule-dialog]');if(dialog){dialog.showModal?.();dialog.addEventListener?.('cancel',e=>{e.preventDefault();if(!busy){scheduleEditor=null;error='';render();}});dialog.querySelector('[data-schedule-field]')?.focus();}
   return;
  }

 }
 function scheduleDialog(){
  const e=scheduleEditor,title=e.type==='event'?e.existing?'일정 수정':'일정 추가':e.type==='condition'?e.existing?'조건 수정':'조건 추가':'이 목표를 지울까요?';
  return `<dialog class="schedule-dialog" data-schedule-dialog aria-labelledby="schedule-dialog-title"><form data-schedule-form><header><h3 id="schedule-dialog-title">${t(title)}</h3><button type="button" class="icon-button" data-schedule-cancel aria-label="${t('닫기')}" ${busy?'disabled':''}>${icon('close')}</button></header>${e.type==='goal'?`<p class="schedule-goal-preview">${esc(e.value.title)}</p>`:e.type==='event'?`<label>${t('일정 이름')}<input data-schedule-field="title" value="${esc(e.value.title)}" maxlength="100" required ${busy?'disabled':''}></label><label>${t('날짜')}<input type="date" data-schedule-field="date" value="${esc(e.value.date)}" required ${busy?'disabled':''}></label>`:`<label>${t('조건')}<textarea data-schedule-field="text" rows="3" maxlength="300" required ${busy?'disabled':''}>${esc(e.value.text)}</textarea></label>`}${message()}<footer>${e.existing&&e.type!=='goal'?`<button type="button" class="text schedule-delete" data-schedule-remove ${busy?'disabled':''}>${icon('trash')} ${t('지우기')}</button>`:''}<button type="button" data-schedule-cancel ${busy?'disabled':''}>${t('취소')}</button><button type="submit" class="${e.type==='goal'?'danger':'primary'}" ${busy?'disabled':''}>${t(e.type==='goal'?'지우기':'저장')}</button></footer></form></dialog>`;
 }
 async function commitBoard(next,{importing=false}={}){
  const {revision,...body}=next;busy=true;error='';if(!importing)render();
  try{const result=await save({kind:'board',value:body,expectedRevision:revision});remember(null);if(!disposed){value=result.board;draft=structuredClone(initial(value));dirty=false;scheduleEditor=null;if(importing)render();}return true;}
  catch(err){if(!disposed)error=err.message;return false;}finally{busy=false;if(!disposed&&!importing)render();}
 }
 async function removeScheduleItem(){
  const e=scheduleEditor,next=structuredClone(draft);
  if(e.type==='event'){if(next.goals?.some(g=>g.eventId===e.value.id)){error=t('일정을 지우려면 연결된 목표를 먼저 지워 주세요.');render();return;}next.events=next.events.filter(x=>x.id!==e.value.id);}
  if(e.type==='condition')next.conditions=next.conditions.filter(x=>x.id!==e.value.id);
  if(e.type==='goal'){next.goals=next.goals.filter(g=>g.id!==e.value.id);if(next.focusGoalId===e.value.id)next.focusGoalId=next.goals[0]?.id||null;}
  await commitBoard(next);
 }
 const loadImages=()=>{for(const img of root.querySelectorAll('img[data-storage-src]:not([src])'))imageUrl(img.dataset.storageSrc).then(url=>{if(img.isConnected)img.src=url;},()=>{img.alt=t('사진을 불러오지 못했어요.');});};
 root.addEventListener('input',e=>{
  if(e.target.dataset.scheduleField&&scheduleEditor){scheduleEditor.value[e.target.dataset.scheduleField]=e.target.value;error='';}
  if(e.target.hasAttribute('data-source-search')){query=e.target.value.toLocaleLowerCase();const rows=[...root.querySelectorAll('[data-source-row]')];rows.forEach(row=>row.hidden=row.hasAttribute('data-filtered')||!row.dataset.search.includes(query));const none=root.querySelector('[data-source-none]');if(none)none.hidden=rows.some(row=>!row.hidden);}

 });
 root.addEventListener('submit',async e=>{
  if(!e.target.matches?.('[data-schedule-form]')||!scheduleEditor||busy)return;e.preventDefault();
  const edit=scheduleEditor;if(edit.type==='goal'){await removeScheduleItem();return;}
  const v=edit.value,next=structuredClone(draft);
  if(edit.type==='event'){if(!v.title.trim()||v.title.length>100||!validDate(v.date)){error=t('일정의 이름과 날짜를 확인해 주세요.');render();return;}const row={...v,title:v.title.trim()},i=next.events.findIndex(x=>x.id===v.id);if(i<0)next.events.push(row);else next.events[i]=row;}
  if(edit.type==='condition'){if(!v.text.trim()||v.text.length>300){error=t('조건을 입력해 주세요.');render();return;}const row={...v,text:v.text.trim()},i=next.conditions.findIndex(x=>x.id===v.id);if(i<0)next.conditions.push(row);else next.conditions[i]=row;}
  await commitBoard(next);
 });
 root.addEventListener('click',async e=>{
  const el=e.target.closest('button');if(!el||busy)return;
  if(el.dataset.locate){locate(el.dataset.locate);return;}
  if(el.dataset.sourceFilter){filter=el.dataset.sourceFilter;render();return;}
  if(el.dataset.sourceOpen){openSource(el.dataset.sourceOpen);return;}
  if(el.hasAttribute('data-question-more')){questionAt+=3;render();return;}
  if(el.dataset.questionKeep||el.dataset.questionDismiss){const id=el.dataset.questionKeep||el.dataset.questionDismiss,q=questions.list.find(x=>x.id===id);if(!q)return;busy=true;error='';el.disabled=true;
   try{if(el.dataset.questionDismiss)questions.dismissed=(await questions.dismiss(id)).dismissedQuestions;else{const result=await saveSource({material:{question:true,text:q.question,blocks:q.about?[{kind:'quote',quote:q.about,source:t('관련 판단')}]:[]},expectedRevision:0});sources=result.resources;selectedSource=result.sourceId;}}catch(err){error=err.message;}busy=false;render();return;}
  if(el.dataset.sourceToggle){selectedSource=el.dataset.sourceToggle;render();return;}
  if(el.hasAttribute('data-source-new')||el.dataset.sourceEdit!==undefined){const source=sources[+el.dataset.sourceEdit],d=formDraft(null,null,{role:'evidence'});if(source){d.materials=[structuredClone(source.material)];d.fields.evidence=materialText(d.materials[0]);}else d.materials=[{text:'',blocks:[]}];editing={source,draft:d};render();return;}
  if(el.hasAttribute('data-source-close')){editing=null;render();return;}
  if(el.dataset.workspaceAction==='image-open'&&kind==='materials'){
   e.stopPropagation();const source=sources.find(s=>s.material.blocks.some(b=>b.file?.path===el.dataset.id)),block=source?.material.blocks.find(b=>b.file?.path===el.dataset.id);if(!block)return;
   mountImageEditor(root,{file:block.file,load:()=>imageUrl(block.file.path),upload,t,esc,icon,apply:async file=>{const material=structuredClone(source.material);material.blocks.find(b=>b.file?.path===block.file.path).file=file;const result=await saveSource({sourceId:source.id,expectedRevision:source.revision,material:{text:material.text||'',blocks:material.blocks}});sources=result.resources;render();}});return;
  }
  if(el.hasAttribute('data-event-import')){mountScheduleImport(root.querySelector('[data-schedule-import]'),{t,esc,icon,onAdd:async events=>{const next=structuredClone(draft);next.events=addEvents(next.events,events);if(!await commitBoard(next,{importing:true}))return error;}});return;}
  if(el.dataset.goalEdit){editGoal(el.dataset.goalEdit);return;}if(el.dataset.goalAdd){editGoal(null,el.dataset.goalAdd);return;}
  if(el.hasAttribute('data-schedule-cancel')){scheduleEditor=null;error='';render();return;}
  if(el.hasAttribute('data-schedule-remove')){await removeScheduleItem();return;}
  if(el.hasAttribute('data-purpose-edit')){if(owner)editPurpose?.();return;}
  if(el.dataset.goalRemove){const goal=draft.goals?.find(g=>g.id===el.dataset.goalRemove);if(owner&&goal){scheduleEditor={type:'goal',value:structuredClone(goal)};error='';render();}return;}
  if(el.hasAttribute('data-event-add')){const d=new Date();scheduleEditor={type:'event',existing:false,value:{id:'event:'+crypto.randomUUID(),title:'',date:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}};error='';render();return;}
  if(el.dataset.eventEdit){const row=draft.events.find(x=>x.id===el.dataset.eventEdit);if(row){scheduleEditor={type:'event',existing:true,value:structuredClone(row)};error='';render();}return;}
  if(el.hasAttribute('data-condition-add')){scheduleEditor={type:'condition',existing:false,value:{id:'condition:'+crypto.randomUUID(),text:''}};error='';render();return;}
  if(el.dataset.conditionEdit){const row=draft.conditions.find(x=>x.id===el.dataset.conditionEdit);if(row){scheduleEditor={type:'condition',existing:true,value:structuredClone(row)};error='';render();}}

 });
 render();return {dirty:()=>dirty,editEvent(id){if(kind!=='board')return;const row=draft.events.find(e=>e.id===id);if(row){scheduleEditor={type:'event',existing:true,value:structuredClone(row)};render();}},dispose(){disposed=true;categoryController?.dispose();editorController?.dispose();}};
}
