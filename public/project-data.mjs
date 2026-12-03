import {sourceDocument,mountSourceDocument} from './source-document.mjs';
import {renderMarkdown} from './markdown-preview.mjs';
import {activateWorkspaceTab,workspaceTabs} from './workspace-tabs.mjs';
import {GOAL_PRESETS,GOAL_TOPICS,GOAL_ICONS} from '../functions/goal-planning.mjs';
import {evidenceType,kindClass,mountEvidenceTypes} from './evidence.mjs';
import {mountSlideComposer,deckResultCards} from './slide-composer.mjs';
import {formDraft,mountPreparationForm,renderMaterials,materialText,sourceTitle,sourceSearchText} from './preparation-form.mjs';
import {materialUrl} from '../functions/preparation-graph.mjs';
import {NODE_TYPES} from '../functions/project-types.mjs';
import {scheduleOf,daysUntil,validDate,addEvents} from '../functions/schedule.mjs';
import {mountScheduleImport} from './schedule-import.mjs';
import {pickNotionPage} from './notion.mjs';
import {mountImageEditor} from './image-editor.mjs';
import {cachedProjectFileUrl} from './image-cache.mjs';

export function mountProjectData(root,{resultSlot=null,canDeleteDeck=()=>false,decks={},deckBrief,deckFiles,saveBrief,readTemplate,aiConnections,automaticRun,pptJob,reportJob,cancelDeck,loadDecks,aiCanSend=false,deckPending=false,reportPending=false,deckSeen=false,reportSeen=false,requestDeck,attachSource,sessionFor=()=>null,outlineMode,rememberOutlineMode,members=[],materialSection,resultsOnly=false,rememberMaterialSection=()=>{},projectName='',kind,integrated=false,owner=false,editGoal=()=>{},editPurpose=()=>{},value,cached,remember=()=>{},sources=[],raw=[],select=null,graph,constraints={},copy,save,reload,saveSource,questions=[],upload,imageUrl,locate,t,esc,icon,classify,classifySlide,linkPreview}){
 if(kind==='outline')return mountSlideComposer(root,{decks,deckBrief,deckFiles,saveBrief,readTemplate,upload,aiConnections,automaticRun,pptJob,reportJob,cancelDeck,aiCanSend,deckPending,reportPending,deckSeen,reportSeen,requestDeck,sessionFor,outlineMode,rememberOutlineMode,members,value,cached,graph,sources,questions,classifySlide,remember,save,reload,copy,imageUrl,constraints,title:projectName,t,esc,icon});
 const initial=v=>kind==='board'?{revision:v?.revision||0,...scheduleOf(v)}:v||{revision:0,sections:[]};
 let draft=structuredClone(cached||initial(value)),dirty=kind==='materials'?false:!!cached,busy=false,error='',editing=null,selectedSource=select||sources[0]?.id,query='',filter='all',section=materialSection||(select?.startsWith('raw:meeting:')?'meeting':select?.startsWith('raw:work:')?'work':'team'),scheduleEditor=null,disposed=false;
 const node=id=>graph.nodes.find(n=>n.id===id&&!n.temporary),message=()=>error?`<p role="alert">${esc(error)}</p>`:'';
 const symbol=n=>`<span class="neighbor-symbol role-${esc(n.role||'')}">${icon(NODE_TYPES.nodes[n.role]?.icon||'map')}</span>`;
 const archive={items:{},next:null,loading:false,loaded:false,error:''};
 async function loadArchive(more=false){
  if(!loadDecks||archive.loading)return;
  archive.loading=true;archive.error='';render();
  try{
   const result=await loadDecks(more?archive.next:null);
   archive.items=more?{...archive.items,...result.items}:result.items;archive.next=result.next;archive.loaded=true;
  }catch(err){archive.error=err.message;}
  finally{archive.loading=false;if(!disposed)render();}
 }
 let categoryController,editorController,sourceWriter;const sourceDrafts=new Map(Object.entries(cached?.sourceDrafts||{}));
 for(const [id,d] of sourceDrafts)if(id.startsWith('draft:')&&!sources.some(s=>s.id===id))sources.unshift({id,isDraft:true,revision:0,material:structuredClone(d.material),uses:[]});
 const keepDrafts=()=>remember(sourceDrafts.size?{sourceDrafts:Object.fromEntries(sourceDrafts)}:null);
 function render(){
  categoryController?.dispose();editorController?.dispose();sourceWriter?.dispose();sourceWriter=null;
  if(kind==='materials'){
   // 원자료 (wiki/team-llm-wiki.md ①): meeting documents and AI work as they were put in, read-only beside the materials.
   const all=[...sources,...raw.map(r=>({id:r.id,raw:r.raw,at:r.at,body:r.text,links:r.links||[],wiki:r.wiki,material:{text:r.title,blocks:[]},uses:[]}))];
   const kinds=s=>{const b=s.material.blocks||[];return s.raw?s.raw:s.material.question?'question':b.some(x=>x.kind==='image')?'image':b[0]?.kind||'text';};
   const FILTERS=[['all','전체',()=>true],['link','링크',s=>kinds(s)==='link'],['quote','인용',s=>kinds(s)==='quote'],['file','파일',s=>kinds(s)==='file'],['image','이미지',s=>kinds(s)==='image'],['question','예상 질문',s=>kinds(s)==='question'],['meeting','회의 문서',s=>kinds(s)==='meeting'],['work','AI 작업 원문',s=>kinds(s)==='work']];
   // Three shelves (2026-11-20, user: "자료실에 AI들이 올린 것도, 회의록도 따로 다 볼 수 있게"): what the team keeps, the meeting
   // records, and what AI tools sent back. Type filters belong to the team's own materials.
   const SECTIONS=[['team','팀 자료',s=>!s.raw],['meeting','회의 기록',s=>s.raw==='meeting'],['work','AI가 올린 자료',s=>s.raw==='work'||s.raw==='wiki'],['results','결과물',()=>false]];
   const symbols={team:'file',meeting:'history',work:'spark',results:'slides'};
   const tabs=workspaceTabs(SECTIONS.map(([id,title,test])=>({id,title:t(title),symbol:symbols[id],...(id==='results'?{}:{count:all.filter(test).length})})),section,{esc,icon,label:t('자료 묶음'),attribute:'data-source-section',panel:'source-panel'});
   if(section==='results'){
    const items=archive.loaded?archive.items:decks;
    // 결과물 (2026-11-28, user: "로딩이 되는 거 같냐 … 없으면 아이콘이랑 해서 … 결과물이란 글자랑 … 말도 지워"): no heading, what is
    // already here shows at once, and an empty shelf says so with an icon once the archive has answered.
    root.innerHTML=`<section class="source-library${resultsOnly?' results-page':''}">${resultsOnly?'':`<header class="data-page-heading"><h2>${t('자료실')}</h2></header>${tabs}`}
     <section id="source-panel" role="tabpanel" aria-labelledby="source-panel-results" class="deck-list library-results">
      <p class="workspace-status" data-deck-canva-status role="status" hidden></p>
      ${deckResultCards(items,{members,t,esc,icon,slot:resultSlot,canDelete:canDeleteDeck})}
      ${archive.error?`<p role="alert">${esc(archive.error)}</p><button type="button" data-result-retry>${t('다시 시도')}</button>`:''}
      ${archive.loaded&&!Object.keys(items).length?`<div class="project-empty-view results-empty"><div class="project-empty-content">${icon('slides')}<h3>${t('아직 받은 결과물이 없어요.')}</h3><p>${t('보고서 / PPT 탭에서 내 AI에 맡기면 여기에 올라와요.')}</p></div></div>`:''}
      ${archive.next?`<button type="button" data-result-more ${archive.loading?'disabled':''}>${t('더 보기')}</button>`:''}
     </section></section>`;
    if(imageUrl)loadImages();
    if(!archive.loaded&&!archive.loading&&!archive.error&&loadDecks)queueMicrotask(()=>{if(!disposed&&section==='results'&&!archive.loaded)void loadArchive();});
    return;
   }
   const shelf=(SECTIONS.find(x=>x[0]===section)||SECTIONS[0])[2];
   const base=FILTERS.find(f=>f[0]===filter&&!['meeting','work'].includes(f[0]))||FILTERS[0],shown=[base[0],base[1],s=>shelf(s)&&base[2](s)],pills=section==='team'?FILTERS.filter(([id,,test])=>!['meeting','work'].includes(id)&&(id==='all'||all.some(x=>!x.raw&&test(x)))):[];
   const detail=s=>{if(s.wiki)return `r${s.wiki.revision} · ${new Date(s.at).toLocaleDateString()}`;if(s.raw)return s.at?new Date(s.at).toLocaleDateString():'';const b=(s.material.blocks||[])[0],text=b?.kind==='link'?materialUrl(b.url)?.hostname||'':b?.kind==='quote'?b.source||'':b?.file?.name||'';return text===sourceTitle(s.material,t)?'':text;};
   const lead=s=>{const image=(s.material.blocks||[]).find(b=>b.kind==='image'&&b.file?.path);return image?`<img class="source-thumb" data-storage-src="${esc(image.file.path)}" alt="">`:`<span class="source-type-icon kind-${kinds(s)}">${icon({quote:'quote',link:'link',file:'file',text:'report',question:'question',meeting:'history',wiki:'report',work:'spark'}[kinds(s)]||'file')}</span>`;};
   const wikiPage=s=>{const w=s.wiki,by=(who,agent)=>[who,agent].filter(Boolean).map(esc).join(' · '),ruled=w.decisions.map(node).filter(Boolean);
    return `<p class="wiki-meta">${t('마지막 갱신')} ${esc(new Date(s.at).toLocaleDateString())} · ${by(w.who,w.agent)} · r${w.revision}</p><article class="markdown-body library-minutes">${renderMarkdown(s.body||'')}</article>${ruled.length?`<section class="source-row-uses-list"><h4>${t('이 문서가 따르는 결정')}</h4><div class="source-uses">${ruled.map(n=>`<button type="button" data-locate="${esc(n.id)}">${symbol(n)}<span class="markdown-body">${renderMarkdown(n.content||'')}</span>${icon('next')}</button>`).join('')}</div></section>`:''}${w.changes.length?`<details class="wiki-changes"><summary>${t('바뀐 기록 {n}',{n:w.changes.length})}</summary><ol>${w.changes.map(c=>`<li><span>r${c.revision} · ${esc(new Date(c.at).toLocaleDateString())} · ${by(c.who,c.agent)}</span>${esc(c.change)}</li>`).join('')}</ol></details>`:''}`;};
   const filtered=all.filter(s=>shown[2](s)&&sourceSearchText(s).includes(query));if(!filtered.some(s=>s.id===selectedSource))selectedSource=filtered[0]?.id;
   const selected=all.find(s=>s.id===selectedSource);
      root.innerHTML=`<section class="source-library"><header class="data-page-heading"><h2>${t('자료실')}</h2><div class="source-library-actions"><button type="button" class="notion-action" data-source-notion>${icon('notion')} ${t('노션에서 가져오기')}</button><button type="button" class="primary" data-source-new>${icon('plus')} ${t('자료 추가')}</button></div></header>${message()}${tabs}<div id="source-panel" role="tabpanel" aria-labelledby="source-panel-${section}">${all.length?`<div class="library-layout"><aside class="library-browser"><input class="source-search" type="search" data-source-search aria-label="${t('자료 찾기')}" placeholder="${t('자료 찾기')}" value="${esc(query)}"><div class="source-filters" role="group" aria-label="${t('자료 종류')}">${pills.length>1?'':''}${pills.map(([id,label])=>`<button type="button" data-source-filter="${id}" aria-pressed="${shown[0]===id}">${t(label)}</button>`).join('')}</div><div class="source-list">${all.map((s,i)=>`${section==='work'&&['wiki','work'].includes(s.raw)&&s.raw!==all[i-1]?.raw&&all.some(x=>x.raw==='wiki')&&all.some(x=>x.raw==='work')?`<p class="library-group">${t(s.raw==='wiki'?'지금 상태':'받은 원문')}</p>`:''}<button type="button" class="library-item${kindClass(s.material)}" data-source-toggle="${esc(s.id)}" data-source-row data-search="${esc(sourceSearchText(s))}" aria-pressed="${selectedSource===s.id}" ${shown[2](s)&&sourceSearchText(s).includes(query)?'':'hidden'} ${shown[2](s)?'':'data-filtered'}>${lead(s)}<span class="source-row-title"><strong>${esc(sourceTitle(s.material,t))}</strong>${detail(s)?`<small>${esc(detail(s))}</small>`:''}</span>${s.uses.length?`<span class="library-linked" title="${t('연결된 노드')}">${t('{n}곳',{n:s.uses.length})}</span>`:''}</button>`).join('')}</div><p class="source-list-empty" data-source-none ${filtered.length?'hidden':''}>${t('맞는 자료가 없어요.')}</p></aside><section class="library-detail${selected?kindClass(selected.material):''}"${selected?` data-evidence-card="${esc(selected.id)}"`:''}>${selected?`${selected.raw?`<header><span>${lead(selected)}</span><h3>${esc(sourceTitle(selected.material,t))}</h3>${selected.raw==='meeting'?`<button type="button" class="icon-button raw-record-link" data-workspace-action="node-record" data-id="${esc(selected.id.slice('raw:meeting:'.length))}" data-record-view="graph" aria-label="${t('기록에서 결정 변경 보기')}" title="${t('기록에서 결정 변경 보기')}">${icon('link')}</button>`:''}</header>`:''}${selected.raw?`${selected.links.length?`<p class="raw-links">${selected.links.map(l=>/^https?:\/\//.test(l.url||'')?`<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.title||l.url)}</a>`:'').join('')}</p>`:''}${selected.wiki?wikiPage(selected):`<article class="markdown-body library-minutes">${renderMarkdown(selected.body||t('적힌 내용이 없어요.'))}</article>`}`:''}${!selected.raw?sourceDocument(selected,{t,esc,icon,meta:evidenceType(selected.material,{t,esc,icon,key:selected.id})}):''}${!selected.raw&&attachSource?`<details class="source-connect"><summary>${icon('link')} ${t('결정에 연결')}</summary><div class="source-connect-options">${graph.nodes.filter(n=>!n.temporary&&!n.removed&&!['memo','question'].includes(n.kind)&&!selected.uses.some(u=>u.nodeId===n.id)).map(n=>`<button type="button" data-source-connect="${esc(n.id)}">${symbol(n)}<span>${esc(n.content||'')}</span>${icon('plus')}</button>`).join('')}</div></details>`:''}${selected.uses.length?`<section class="source-row-uses-list"><h4>${t('이 자료를 근거로 사용하는 결정')}</h4><div class="source-uses">${selected.uses.map(use=>{const n=node(use.nodeId);return `<button type="button" data-locate="${esc(use.nodeId)}">${n?symbol(n):icon('map')}<span><small>${t(use.label||'제안')}</small><span class="markdown-body">${renderMarkdown(use.content||'')}</span>${use.usage?`<em class="source-use-statement">${esc(use.usage)}</em>`:''}</span>${icon('next')}</button>`;}).join('')}</div></section>`:''}`:`<p class="library-detail-empty">${t('자료를 고르면 내용과 연결된 노드를 볼 수 있어요.')}</p>`}</section></div>`:`<div class="source-library-empty">${icon('file')}<h3>${t('함께 쓸 자료를 모아 두세요.')}</h3><p>${t('링크, 사진, 파일을 모아 두고 아이디어에 관련 자료로 연결할 수 있어요.')}</p></div>`}</div><div data-source-editor></div></section>`;
   if(selected&&!selected.raw)sourceWriter=mountSourceDocument(root,selected,{t,esc,icon,save:saveSource,upload,rendered:loadImages,cached:sourceDrafts.get(selected.id),remember:value=>{if(value)sourceDrafts.set(selected.id,value);else sourceDrafts.delete(selected.id);keepDrafts();},changed:(result,oldId,fresh)=>{sources=result.resources;selectedSource=fresh.id;if(oldId!==fresh.id)sourceDrafts.delete(oldId);keepDrafts();const label=[...root.querySelectorAll('[data-source-toggle]')].find(el=>el.dataset.sourceToggle===oldId)?.querySelector('.source-row-title strong');if(label)label.textContent=sourceTitle(fresh.material,t);}});
   if(editing){const host=root.querySelector('[data-source-editor]');host.innerHTML=`<dialog class="source-editor" aria-label="${t('자료')}"><header><h3>${t('자료')}</h3><button type="button" class="icon-button" data-source-close aria-label="${t('닫기')}">${icon('close')}</button></header><div data-source-form></div></dialog>`;const dialog=host.querySelector('dialog');dialog.showModal();dialog.addEventListener('cancel',()=>{editing=null;});
    editorController=mountPreparationForm(host.querySelector('[data-source-form]'),editing.draft,{t,esc,icon,sourceMode:true,agenda:{role:'evidence'},classify,linkPreview,upload,imageUrl,rendered:loadImages,save:async input=>{const material=input.preparation.materials?.[0];if(!material)throw Error(t('자료를 넣어 주세요.'));const {text='',blocks,category}=material,result=await saveSource({sourceId:editing.source?.id,material:{text,blocks,...(category?{category}:{}),...(editing.source?.material.question?{question:true}:{})},expectedRevision:editing.source?.revision||0});sources=result.resources;selectedSource=result.sourceId||editing.source?.id;editing=null;render();return {answer:{revision:1}};}});
   }categoryController=mountEvidenceTypes(root,{icon,t,entries:()=>!editing&&!sourceWriter?.dirty()&&selected&&!selected.raw&&!selected.material.question?[{key:selected.id,material:selected.material,source:selected,targets:selected.uses.slice(0,3).map(use=>({label:use.label||'',content:use.content||''}))}]:[],classify,change:async entry=>{const result=await saveSource({sourceId:entry.source.id,expectedRevision:entry.source.revision,material:entry.material});sources=result.resources;render();},failed:err=>{error=err.message;render();}});loadImages();return;
  }
  if(kind==='board'){
   const goalsOf=id=>integrated?(draft.goals||[]).filter(g=>id?g.eventId===id:g.eventId&&!draft.events.some(e=>e.id===g.eventId)):[];
   const goalTitle=g=>g.kind==='purpose'&&g.title===g.checks.map(c=>c.text||GOAL_TOPICS[c.type]).join(', ').slice(0,100)?g.checks.map(c=>c.text||t(GOAL_TOPICS[c.type])).join(', '):g.title;
   const goalContent=g=>{const auto=g.kind==='purpose'&&g.checks?.length&&g.title===g.checks.map(c=>c.text||GOAL_TOPICS[c.type]).join(', ').slice(0,100);return auto?`<span class="schedule-goal-items">${g.checks.map(c=>`<span class="schedule-goal-item">${icon(GOAL_ICONS[c.type]||'check')}<span data-content-text>${esc(c.text||t(GOAL_TOPICS[c.type]))}</span></span>`).join('')}</span>`:`<span class="schedule-goal-item">${icon('check')}<span data-content-text>${esc(goalTitle(g))}</span></span>`;};
   const presetContent=()=>`<span class="schedule-goal-items">${(GOAL_PRESETS[draft.purpose]?.checks||[]).map(type=>`<span class="schedule-goal-item">${icon(GOAL_ICONS[type])}<span>${t(GOAL_TOPICS[type])}</span></span>`).join('')}</span>`;
   const goalList=(list,eventId)=>integrated&&(list.length||owner&&eventId)?`<ul class="schedule-goals">${list.map(g=>`<li>${owner?`<button type="button" class="schedule-goal" data-goal-edit="${esc(g.id)}">${goalContent(g)}</button><button type="button" class="icon-button schedule-goal-remove" data-goal-remove="${esc(g.id)}" aria-label="${esc(t('{name} 목표 지우기',{name:g.title}))}">${icon('trash')}</button>`:`<span class="schedule-goal">${goalContent(g)}</span>`}</li>`).join('')}${owner&&eventId?`<li><button type="button" class="text schedule-goal-add" data-goal-add="${esc(eventId)}" ${(draft.goals?.length||0)>=10?'disabled':''}>${icon('plus')} ${t('목표 추가')}</button></li>`:''}</ul>`:'';
   const next=[...draft.events].filter(e=>daysUntil(e.date)>=0).sort((a,b)=>a.date.localeCompare(b.date))[0]?.id;
   const day=date=>{const [y,m,d]=date.split('-').map(Number);return {main:`${y!==new Date().getFullYear()?y+'.':''}${String(m).padStart(2,'0')}.${String(d).padStart(2,'0')}`,sub:t(['일','월','화','수','목','금','토'][new Date(y,m-1,d).getDay()])};};
   const sorted=[...draft.events].sort((a,b)=>a.date.localeCompare(b.date)),monthOf=e=>e?.date.slice(0,7);
   const events=sorted.map((e,i)=>{const days=daysUntil(e.date),d=day(e.date);return `${i===0||monthOf(e)!==monthOf(sorted[i-1])?`<li class="schedule-month" aria-hidden="true">${t('{y}년 {m}월',{y:e.date.slice(0,4),m:+e.date.slice(5,7)})}</li>`:''}<li class="schedule-event${e.id===next?' is-next':''}${days<0?' is-past':''}"><button type="button" class="schedule-event-view" data-event-edit="${esc(e.id)}" aria-label="${esc(t('{title} 고치기',{title:e.title}))}"><span class="schedule-day"><strong>${esc(d.main)}</strong><small>${esc(d.sub)}</small></span><span class="schedule-title" data-content-text>${esc(e.title)}</span><span class="schedule-when">${esc(days===0?t('오늘'):days<0?t('지남'):`D-${days}`)}</span></button>${goalList(goalsOf(e.id),e.id)}</li>`;}).join('');
   const undated=goalsOf(null),conditions=draft.conditions.map(c=>`<li class="schedule-condition"><button type="button" class="schedule-condition-view" data-condition-edit="${esc(c.id)}"><span data-content-text>${esc(c.text)}</span>${icon('edit')}</button></li>`).join('');
   root.innerHTML=`<section class="project-data-page schedule-page${integrated?' is-integrated':''}"><header class="data-page-heading"><h2>${t('일정')}</h2><div class="schedule-head-actions"><button type="button" data-event-import ${draft.events.length>=30?'disabled':''}>${icon('file')} ${t('PDF에서 가져오기')}</button><button type="button" class="primary" data-event-add ${draft.events.length>=30?'disabled':''}>${icon('plus')} ${t('일정 추가')}</button></div></header>${!scheduleEditor?message():''}${undated.length?`<section class="schedule-purpose"><h3>${t('날짜 미정')}</h3>${goalList(undated,null)}</section>`:''}<div class="schedule-columns"><section class="schedule-section">${events?`<ol class="schedule-events">${events}</ol>`:`<p class="schedule-empty">${t('아직 일정이 없어요.')}</p>`}</section><section class="schedule-section schedule-conditions-section"><h3>${t('조건')}</h3>${conditions?`<ul class="schedule-conditions">${conditions}</ul>`:''}<button type="button" class="text schedule-add" data-condition-add ${draft.conditions.length>=50?'disabled':''}>${icon('plus')} ${t('조건 추가')}</button></section></div><div data-schedule-import></div>${scheduleEditor?scheduleDialog():''}</section>`;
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
 const loadImages=()=>{for(const img of root.querySelectorAll('img[data-storage-src]:not([src])')){const cached=cachedProjectFileUrl?.(img.dataset.storageSrc);if(cached){img.src=cached;continue;}imageUrl(img.dataset.storageSrc).then(url=>{if(img.isConnected)img.src=url;},()=>{img.alt=t('사진을 불러오지 못했어요.');});}};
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
  if(el.dataset.locate){if(sourceWriter&&!await sourceWriter.flush())return;locate(el.dataset.locate);return;}
  if(el.dataset.sourceConnect){if(sourceWriter&&!await sourceWriter.flush())return;el.disabled=true;try{const src=sources.find(s=>s.id===selectedSource),result=await attachSource({sourceId:src.id,sourceRevision:src.revision,nodeId:el.dataset.sourceConnect});sources=result.resources;error='';render();}catch(err){error=err.message;el.disabled=false;const status=root.querySelector('[data-source-save-status]');if(status)status.textContent=error;}return;}
  if(el.dataset.sourceFilter){if(sourceWriter&&!await sourceWriter.flush())return;filter=el.dataset.sourceFilter;render();return;}
  if(el.hasAttribute('data-result-more')||el.hasAttribute('data-result-retry')){await loadArchive(!!archive.next);return;}
  if(el.dataset.sourceSection&&section!==el.dataset.sourceSection){if(sourceWriter&&!await sourceWriter.flush())return;const before=[...(el.parentElement?.querySelectorAll('[role=tab]')||[])].findIndex(tab=>tab.getAttribute('aria-selected')==='true');section=el.dataset.sourceSection;rememberMaterialSection(section);filter='all';selectedSource=null;render();activateWorkspaceTab(root.querySelector('[data-workspace-tabs]'),before);return;}
  if(el.dataset.sourceToggle){if(sourceWriter&&!await sourceWriter.flush())return;selectedSource=el.dataset.sourceToggle;render();return;}
  // A Notion page becomes a material: its link and the start of its text, saved like any other material (D208).
  if(el.hasAttribute('data-source-notion')){const page=await pickNotionPage({t,esc,icon});if(!page)return;const text=page.markdown.replace(/\n{3,}/g,'\n\n').trim(),cut=(v,n)=>v.length>n?v.slice(0,n-1)+'…':v;
   try{const result=await saveSource({material:{title:cut(page.title,160),text:cut(text||page.title,2000),blocks:page.url?[{kind:'link',url:page.url,preview:{url:page.url,title:cut(page.title,200),site:'Notion',...(text?{description:cut(text.replace(/\s+/g,' '),500)}:{})}}]:[]},expectedRevision:0});sources=result.resources;selectedSource=result.sourceId;error='';}catch(err){error=err.message;}render();return;}
  if(el.hasAttribute('data-source-new')){if(sourceWriter&&!await sourceWriter.flush())return;const fresh={id:'draft:'+Date.now(),isDraft:true,revision:0,material:{title:'',text:'',blocks:[]},uses:[]};sources=[fresh,...sources];selectedSource=fresh.id;section='team';render();sourceWriter?.focus();return;}
  if(el.dataset.sourceEdit!==undefined){const source=sources[+el.dataset.sourceEdit],d=formDraft(null,null,{role:'evidence'});if(source){d.materials=[structuredClone(source.material)];d.fields.evidence=materialText(d.materials[0]);}else d.materials=[{text:'',blocks:[]}];editing={source,draft:d};render();return;}
  if(el.hasAttribute('data-source-close')){editing=null;render();return;}
  if(el.dataset.workspaceAction==='image-open'&&kind==='materials'){
   e.stopPropagation();const source=sources.find(s=>s.material.blocks.some(b=>b.file?.path===el.dataset.id)),block=source?.material.blocks.find(b=>b.file?.path===el.dataset.id);if(!block)return;
   mountImageEditor(root,{file:block.file,load:()=>imageUrl(block.file.path),upload,t,esc,icon,apply:async file=>{const material=structuredClone(source.material);material.blocks.find(b=>b.file?.path===block.file.path).file=file;const result=await saveSource({sourceId:source.id,expectedRevision:source.revision,material:{text:material.text||'',blocks:material.blocks}});sources=result.resources;render();}});return;
  }
  if(el.hasAttribute('data-event-import')){mountScheduleImport(root.querySelector('[data-schedule-import]'),{t,esc,icon,onAdd:async events=>{const next=structuredClone(draft),before=new Set(next.events.map(e=>e.id));next.events=addEvents(next.events,events);
   // Goals Jev suggested for an imported date are saved as that date's goals (at most 10 goals in all).
   next.goals=[...(next.goals||[])];for(const e of next.events.filter(e=>!before.has(e.id))){const picked=events.find(x=>x.date===e.date&&x.title.trim()===e.title);if(picked?.checks?.length&&next.goals.length<10)next.goals.push({id:'plan:'+crypto.randomUUID(),kind:'purpose',title:picked.checks.map(type=>GOAL_TOPICS[type]).join(', ').slice(0,100),eventId:e.id,checks:picked.checks.map(type=>({type,required:true,scope:'all'}))});}
   if(!await commitBoard(next,{importing:true}))return error;}});return;}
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
 render();return {dirty:()=>dirty||!!sourceWriter?.dirty()||sourceDrafts.size>0,flush:()=>sourceWriter?.flush(),editEvent(id){if(kind!=='board')return;const row=draft.events.find(e=>e.id===id);if(row){scheduleEditor={type:'event',existing:true,value:structuredClone(row)};render();}},dispose(){disposed=true;categoryController?.dispose();editorController?.dispose();sourceWriter?.dispose();}};
}
