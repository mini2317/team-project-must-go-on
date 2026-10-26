import {evidenceType,kindClass,mountEvidenceTypes} from './evidence.mjs';
import {mountSlideComposer} from './slide-composer.mjs';
import {formDraft,mountPreparationForm,renderMaterials,materialText,sourceTitle,sourceSearchText} from './preparation-form.mjs';
import {materialUrl} from '../functions/preparation-graph.mjs';
import {HISTRON} from '../functions/project-types.mjs';
import {scheduleOf,daysUntil,addEvents} from '../functions/schedule.mjs';
import {mountScheduleImport} from './schedule-import.mjs';
import {mountImageEditor} from './image-editor.mjs';

export function mountProjectData(root,{projectName='',kind,value,cached,remember=()=>{},sources=[],graph,constraints={},copy,save,saveSource,upload,imageUrl,locate,t,esc,icon,classify,classifySlide,linkPreview}){
 if(kind==='outline')return mountSlideComposer(root,{value,cached,graph,sources,classifySlide,remember,save,copy,imageUrl,constraints,title:projectName,t,esc,icon});
 const initial=v=>kind==='board'?{revision:v?.revision||0,...scheduleOf(v)}:v||{revision:0,sections:[]};
 let draft=structuredClone(cached||initial(value)),dirty=!!cached,busy=false,error='',editing=null,selectedSource=sources[0]?.id,query='',filter='all',editingEvent=null;
 const node=id=>graph.nodes.find(n=>n.id===id&&!n.temporary),message=()=>error?`<p role="alert">${esc(error)}</p>`:'';
 // Like settings: no standing save button, a bar appears while there are unsaved changes.
 const actions=()=>`${message()}<div class="settings-unsaved" role="region" aria-label="${t('저장하지 않은 변경 사항')}" ${dirty?'':'hidden'}><p>${t('저장하지 않은 변경 사항이 있어요!')}</p><div><button type="button" class="text" data-data-reset ${busy?'disabled':''}>${t('재설정')}</button><button type="button" class="primary" data-data-save ${busy?'disabled':''}>${t('변경 저장')}</button></div></div>`;
 const symbol=n=>`<span class="neighbor-symbol role-${esc(n.role||'')}">${icon(HISTRON.nodes[n.role]?.icon||'map')}</span>`;
 let categoryController,editorController;
 function render(){
  categoryController?.dispose();editorController?.dispose();
  if(kind==='materials'){
   const kinds=s=>{const b=s.material.blocks||[];return b.some(x=>x.kind==='image')?'image':b[0]?.kind||'text';};
   const FILTERS=[['all','전체',()=>true],['link','링크',s=>kinds(s)==='link'],['quote','인용',s=>kinds(s)==='quote'],['file','파일',s=>kinds(s)==='file'],['image','이미지',s=>kinds(s)==='image']];
   const shown=FILTERS.find(f=>f[0]===filter)||FILTERS[0],pills=FILTERS.filter(([id,,test])=>id==='all'||sources.some(test));
   const detail=s=>{const b=(s.material.blocks||[])[0],text=b?.kind==='link'?materialUrl(b.url)?.hostname||'':b?.kind==='quote'?b.source||'':b?.file?.name||'';return text===sourceTitle(s.material,t)?'':text;};
   const lead=s=>{const image=(s.material.blocks||[]).find(b=>b.kind==='image'&&b.file?.path);return image?`<img class="source-thumb" data-storage-src="${esc(image.file.path)}" alt="">`:`<span class="source-type-icon kind-${kinds(s)}">${icon({quote:'quote',link:'link',file:'file',text:'report'}[kinds(s)]||'file')}</span>`;};
   const filtered=sources.filter(s=>shown[2](s)&&sourceSearchText(s).includes(query));if(!filtered.some(s=>s.id===selectedSource))selectedSource=filtered[0]?.id;
   const selected=sources.find(s=>s.id===selectedSource);
   root.innerHTML=`<section class="source-library"><header class="data-page-heading"><h2>${t('자료실')}</h2><button type="button" class="primary" data-source-new>${icon('plus')} ${t('자료 추가')}</button></header>${message()}${sources.length?`<div class="library-layout"><aside class="library-browser"><input class="source-search" type="search" data-source-search aria-label="${t('자료 찾기')}" placeholder="${t('자료 찾기')}" value="${esc(query)}"><div class="source-filters" role="group" aria-label="${t('자료 종류')}">${pills.map(([id,label])=>`<button type="button" data-source-filter="${id}" aria-pressed="${shown[0]===id}">${t(label)}</button>`).join('')}</div><div class="source-list">${sources.map(s=>`<button type="button" class="library-item${kindClass(s.material)}" data-source-toggle="${esc(s.id)}" data-source-row data-search="${esc(sourceSearchText(s))}" aria-pressed="${selectedSource===s.id}" ${shown[2](s)&&sourceSearchText(s).includes(query)?'':'hidden'} ${shown[2](s)?'':'data-filtered'}>${lead(s)}<span class="source-row-title"><strong>${esc(sourceTitle(s.material,t))}</strong>${detail(s)?`<small>${esc(detail(s))}</small>`:''}</span>${s.uses.length?`<span class="library-linked" title="${t('연결된 노드')}">${t('{n}곳',{n:s.uses.length})}</span>`:''}</button>`).join('')}</div><p class="source-list-empty" data-source-none ${filtered.length?'hidden':''}>${t('맞는 자료가 없어요.')}</p></aside><section class="library-detail${selected?kindClass(selected.material):''}"${selected?` data-evidence-card="${esc(selected.id)}"`:''}>${selected?`<header><span>${lead(selected)}</span><h3>${esc(sourceTitle(selected.material,t))}</h3>${evidenceType(selected.material,{t,esc,icon,key:selected.id})}<button type="button" class="text library-edit" data-source-edit="${sources.indexOf(selected)}">${icon('edit')} ${t('수정')}</button></header>${selected.material.blocks?.length?`<div class="source-library-content">${renderMaterials({blocks:selected.material.blocks},{t,esc,icon})}</div>`:''}${selected.uses.length?`<section class="source-row-uses-list"><h4>${t('연결된 노드')}</h4><div class="source-uses">${selected.uses.map(use=>{const n=node(use.nodeId);return `<button type="button" data-locate="${esc(use.nodeId)}">${n?symbol(n):icon('map')}<span><small>${t(use.label||'제안')}</small>${esc(use.content||'')}${use.usage?`<em class="source-use-statement">${esc(use.usage)}</em>`:''}</span>${icon('next')}</button>`;}).join('')}</div></section>`:''}`:`<p class="library-detail-empty">${t('자료를 고르면 내용과 연결된 노드를 볼 수 있어요.')}</p>`}</section></div>`:`<div class="source-library-empty">${icon('file')}<h3>${t('함께 쓸 자료를 모아 두세요.')}</h3><p>${t('링크, 사진, 파일을 모아 두고 아이디어에 관련 자료로 연결할 수 있어요.')}</p></div>`}<div data-source-editor></div></section>`;
   if(editing){const host=root.querySelector('[data-source-editor]');host.innerHTML=`<dialog class="source-editor" aria-label="${t('자료')}"><header><h3>${t('자료')}</h3><button type="button" class="icon-button" data-source-close aria-label="${t('닫기')}">${icon('close')}</button></header><div data-source-form></div></dialog>`;const dialog=host.querySelector('dialog');dialog.showModal();dialog.addEventListener('cancel',()=>{editing=null;});
    editorController=mountPreparationForm(host.querySelector('[data-source-form]'),editing.draft,{t,esc,icon,sourceMode:true,agenda:{role:'evidence'},classify,linkPreview,upload,imageUrl,rendered:loadImages,save:async input=>{const material=input.preparation.materials?.[0];if(!material)throw Error(t('자료를 넣어 주세요.'));const {text='',blocks,category}=material,result=await saveSource({sourceId:editing.source?.id,material:{text,blocks,...(category?{category}:{})},expectedRevision:editing.source?.revision||0});sources=result.resources;selectedSource=result.sourceId||editing.source?.id;editing=null;render();return {answer:{revision:1}};}});
   }categoryController=mountEvidenceTypes(root,{icon,t,entries:()=>!editing&&selected?[{key:selected.id,material:selected.material,source:selected,targets:selected.uses.slice(0,3).map(use=>({label:use.label||'',content:use.content||''}))}]:[],classify,change:async entry=>{const result=await saveSource({sourceId:entry.source.id,expectedRevision:entry.source.revision,material:entry.material});sources=result.resources;render();},failed:err=>{error=err.message;render();}});loadImages();return;
  }
  if(kind==='board'){
   // A dated list to read (date, name, how far away), with conditions beside it on wide screens. A row opens for editing
   // when tapped (or when just added); rows left without a name are dropped on save.
   const when=date=>{const n=daysUntil(date);return n===0?t('오늘'):n>0?`D-${n}`:t('지남');},next=[...draft.events].filter(e=>e.date&&daysUntil(e.date)>=0).sort((a,b)=>a.date.localeCompare(b.date))[0]?.id;
   const day=date=>{if(!date)return {main:'',sub:''};const [y,m,d]=date.split('-').map(Number),week=new Date(y,m-1,d).getDay();return {main:`${y!==new Date().getFullYear()?y+'.':''}${String(m).padStart(2,'0')}.${String(d).padStart(2,'0')}`,sub:t(['일','월','화','수','목','금','토'][week])};};
   const row=e=>{const state=`${e.id===next?' is-next':''}${e.date&&daysUntil(e.date)<0?' is-past':''}`;
    if(editingEvent===e.id)return `<li class="schedule-event is-editing${state}"><input type="date" data-event-field="date" data-id="${esc(e.id)}" value="${esc(e.date)}" aria-label="${t('날짜')}" required><input data-event-field="title" data-id="${esc(e.id)}" value="${esc(t(e.title))}" maxlength="100" placeholder="${t('예: 중간 발표')}" aria-label="${t('일정 이름')}"><button type="button" class="icon-button" data-event-done aria-label="${t('완료')}" title="${t('완료')}">${icon('check')}</button><button type="button" class="icon-button" data-event-remove="${esc(e.id)}" aria-label="${t('이 일정 지우기')}" title="${t('지우기')}">${icon('trash')}</button></li>`;
    const d=day(e.date);return `<li class="schedule-event${state}"><button type="button" class="schedule-event-view" data-event-edit="${esc(e.id)}" aria-label="${esc(t('{title} 고치기',{title:t(e.title)||t('이름 없는 일정')}))}"><span class="schedule-day"><strong>${esc(d.main)}</strong><small>${esc(d.sub)}</small></span><span class="schedule-title">${esc(t(e.title))||`<em>${t('이름 없음')}</em>`}</span>${e.date?`<span class="schedule-when">${esc(when(e.date))}</span>`:''}</button></li>`;};
   // Grouped by month in date order; undated events come last.
   const sorted=[...draft.events].sort((a,b)=>(a.date||'9').localeCompare(b.date||'9')),monthOf=e=>e?.date?e.date.slice(0,7):'';
   const events=sorted.map((e,i)=>`${i===0||monthOf(e)!==monthOf(sorted[i-1])?`<li class="schedule-month" aria-hidden="true">${monthOf(e)?t('{y}년 {m}월',{y:monthOf(e).slice(0,4),m:+monthOf(e).slice(5)}):t('날짜 미정')}</li>`:''}${row(e)}`).join('');
   const conditions=draft.conditions.map(c=>`<li class="schedule-condition"><input data-condition-field data-id="${esc(c.id)}" value="${esc(c.text)}" maxlength="300" placeholder="${t('예: 매주 화요일 오후에만 모두 모일 수 있어요')}" aria-label="${t('조건')}"><button type="button" class="icon-button" data-condition-remove="${esc(c.id)}" aria-label="${t('이 조건 지우기')}" title="${t('지우기')}">${icon('trash')}</button></li>`).join('');
   root.innerHTML=`<section class="project-data-page schedule-page"><header class="data-page-heading"><h2>${t('일정')}</h2><div class="schedule-head-actions"><button type="button" data-event-import ${draft.events.length>=30?'disabled':''}>${icon('file')} ${t('PDF에서 가져오기')}</button><button type="button" class="primary" data-event-add ${draft.events.length>=30?'disabled':''}>${icon('plus')} ${t('일정 추가')}</button></div></header><div class="schedule-columns"><section class="schedule-section"><h3>${t('날짜')}</h3>${events?`<ol class="schedule-events">${events}</ol>`:`<p class="schedule-empty">${t('발표나 제출처럼 정해진 날짜를 적어 두세요.')}</p>`}</section><section class="schedule-section schedule-conditions-section"><h3>${t('조건')}</h3>${conditions?`<ul class="schedule-conditions">${conditions}</ul>`:`<p class="schedule-empty">${t('모일 수 있는 시간, 발표 길이처럼 지켜야 할 조건을 적어 두세요.')}</p>`}<button type="button" class="text schedule-add" data-condition-add ${draft.conditions.length>=50?'disabled':''}>${icon('plus')} ${t('조건 추가')}</button></section></div><div data-data-actions>${actions()}</div><div data-schedule-import></div></section>`;return;
  }

 }
 const changed=()=>{dirty=true;remember(structuredClone(draft));error='';const target=root.querySelector('[data-data-actions]');if(target)target.innerHTML=actions();};
 const loadImages=()=>{for(const img of root.querySelectorAll('img[data-storage-src]:not([src])'))imageUrl(img.dataset.storageSrc).then(url=>{if(img.isConnected)img.src=url;},()=>{img.alt=t('사진을 불러오지 못했어요.');});};
 root.addEventListener('input',e=>{
  if(e.target.dataset.eventField){const ev=draft.events.find(x=>x.id===e.target.dataset.id);if(ev){ev[e.target.dataset.eventField]=e.target.value;changed();}}
  if(e.target.hasAttribute('data-condition-field')){const c=draft.conditions.find(x=>x.id===e.target.dataset.id);if(c){c.text=e.target.value;changed();}}
  if(e.target.hasAttribute('data-source-search')){query=e.target.value.toLocaleLowerCase();const rows=[...root.querySelectorAll('[data-source-row]')];rows.forEach(row=>row.hidden=row.hasAttribute('data-filtered')||!row.dataset.search.includes(query));const none=root.querySelector('[data-source-none]');if(none)none.hidden=rows.some(row=>!row.hidden);}

 });
 // A picked date re-sorts the list and updates its D-day; typing a name does not redraw, so focus stays.
 root.addEventListener('change',e=>{if(e.target.dataset.eventField==='date')render();});
 root.addEventListener('click',async e=>{
  const el=e.target.closest('button');if(!el||busy)return;
  if(el.dataset.locate){locate(el.dataset.locate);return;}
  if(el.dataset.sourceFilter){filter=el.dataset.sourceFilter;render();return;}
  if(el.dataset.sourceToggle){selectedSource=el.dataset.sourceToggle;render();return;}
  if(el.hasAttribute('data-source-new')||el.dataset.sourceEdit!==undefined){const source=sources[+el.dataset.sourceEdit],d=formDraft(null,null,{role:'evidence'});if(source){d.materials=[structuredClone(source.material)];d.fields.evidence=materialText(d.materials[0]);}else d.materials=[{text:'',blocks:[]}];editing={source,draft:d};render();return;}
  if(el.hasAttribute('data-source-close')){editing=null;render();return;}
  if(el.dataset.workspaceAction==='image-open'&&kind==='materials'){
   e.stopPropagation();const source=sources.find(s=>s.material.blocks.some(b=>b.file?.path===el.dataset.id)),block=source?.material.blocks.find(b=>b.file?.path===el.dataset.id);if(!block)return;
   mountImageEditor(root,{file:block.file,load:()=>imageUrl(block.file.path),upload,t,esc,icon,apply:async file=>{const material=structuredClone(source.material);material.blocks.find(b=>b.file?.path===block.file.path).file=file;const result=await saveSource({sourceId:source.id,expectedRevision:source.revision,material:{text:material.text||'',blocks:material.blocks}});sources=result.resources;render();}});return;
  }
  if(el.hasAttribute('data-event-add')){const id='event:'+crypto.randomUUID(),d=new Date(),date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;draft.events.push({id,title:'',date});editingEvent=id;changed();render();root.querySelector(`[data-event-field="title"][data-id="${id}"]`)?.focus();return;}
  // Dates picked from a PDF join the list as new rows and are saved like any other edit; one already listed (same date and name) is not added again.
  if(el.hasAttribute('data-event-import')){mountScheduleImport(root.querySelector('[data-schedule-import]'),{t,esc,icon,onAdd:events=>{draft.events=addEvents(draft.events,events);changed();render();}});return;}
  if(el.dataset.eventEdit){editingEvent=el.dataset.eventEdit;render();root.querySelector(`[data-event-field="title"][data-id="${editingEvent}"]`)?.focus();return;}
  if(el.hasAttribute('data-event-done')){editingEvent=null;render();return;}
  if(el.dataset.eventRemove){if(draft.goals?.some(g=>g.eventId===el.dataset.eventRemove)){error=t('이 일정에 연결된 준비 목표의 날짜를 먼저 바꿔 주세요.');render();return;}draft.events=draft.events.filter(x=>x.id!==el.dataset.eventRemove);changed();render();return;}
  if(el.hasAttribute('data-condition-add')){const id='condition:'+crypto.randomUUID();draft.conditions.push({id,text:''});changed();render();root.querySelector(`[data-condition-field][data-id="${id}"]`)?.focus();return;}
  if(el.dataset.conditionRemove){draft.conditions=draft.conditions.filter(x=>x.id!==el.dataset.conditionRemove);changed();render();return;}
  if(el.hasAttribute('data-data-reset')){draft=structuredClone(initial(value));dirty=false;error='';remember(null);render();return;}
  if(el.hasAttribute('data-data-save')){busy=true;error='';render();root.querySelectorAll('button,input,textarea').forEach(el=>el.disabled=true);try{const {revision,...rest}=draft,value=kind==='board'?{...rest,events:rest.events.filter(e=>e.title.trim()&&e.date),conditions:rest.conditions.filter(c=>c.text.trim())}:rest,result=await save({kind,value,expectedRevision:revision});draft=structuredClone(initial(result[kind]));dirty=false;remember(null);}catch(err){error=err.message;}finally{busy=false;render();}}
 });
 render();return {dirty:()=>dirty,dispose(){categoryController?.dispose();editorController?.dispose();}};
}
