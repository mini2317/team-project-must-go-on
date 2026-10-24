import {formDraft,mountPreparationForm,renderMaterials,materialText,renderNodeAssets,sourceTitle,sourceSearchText} from './preparation-form.mjs';
import {materialUrl} from '../functions/preparation-graph.mjs';
import {HISTRON} from '../functions/project-types.mjs';
import {scheduleOf,daysUntil} from '../functions/schedule.mjs';
import {mountImageEditor} from './image-editor.mjs';
import {moveItem,orderGrip,mountReordering} from './reorder.mjs';

export function mountProjectData(root,{kind,value,cached,remember=()=>{},sources=[],graph,save,saveSource,upload,imageUrl,locate,t,esc,icon}){
 const initial=v=>kind==='board'?{revision:v?.revision||0,...scheduleOf(v)}:v||{revision:0,sections:[]};
 let draft=structuredClone(cached||initial(value)),dirty=!!cached,busy=false,error='',editing=null,current=0,query='',filter='all';const opened=new Set();
 const node=id=>graph.nodes.find(n=>n.id===id&&!n.temporary),message=()=>error?`<p role="alert">${esc(error)}</p>`:'';
 const actions=()=>`${dirty?`<button type="button" class="primary" data-data-save ${busy?'disabled':''}>${t('변경 저장')}</button>`:''}${message()}`;
 const symbol=n=>`<span class="neighbor-symbol role-${esc(n.role||'')}">${icon(HISTRON.nodes[n.role]?.icon||'map')}</span>`;
 const context=n=>{
  if(n.role==='problem')return '';
  const seen=new Set([n.id]);let layer=[n.id];
  for(let depth=0;depth<3;depth++){
   layer=[...new Set(graph.edges.flatMap(e=>layer.includes(e.from)?[e.to]:layer.includes(e.to)?[e.from]:[]))].filter(id=>!seen.has(id));layer.forEach(id=>seen.add(id));
   const problems=layer.map(node).filter(n=>n?.role==='problem');if(problems.length)return problems.map(n=>n.content).join(' / ');
  }
  return '';
 };
 const candidates=graph.nodes.filter(n=>!n.temporary&&!['question','memo-add'].includes(n.kind)).map(n=>({node:n,context:context(n)}));
 const palette=()=>candidates.filter(({node:n,context})=>[n.content,t(n.label||'메모'),context].join(' ').toLocaleLowerCase().includes(query)).map(({node:n,context})=>{
  const chosen=draft.sections[current]?.nodeIds.includes(n.id);
  return `<button type="button" class="slide-pick" data-slide-node="${esc(n.id)}" aria-pressed="${!!chosen}"><span class="slide-pick-label">${symbol(n)}<strong>${t(n.label||'메모')}</strong>${icon(chosen?'check':'plus')}</span><span class="slide-pick-content">${esc(n.content)}</span>${context?`<small class="slide-pick-context">${icon('problem')} ${esc(context)}</small>`:''}</button>`;
 }).join('')||`<p class="slide-library-empty">${t('고를 노드가 없어요.')}</p>`;
 function render(){
  if(kind==='materials'){
   // One line per source: its kind, name and where it is used; opening a line shows the content, the nodes using it and 수정.
   const kinds=s=>{const b=s.material.blocks||[];return b.some(x=>x.kind==='image')?'image':b[0]?.kind||'text';},unused=s=>!s.uses.length;
   const FILTERS=[['all','전체',()=>true],['link','링크',s=>kinds(s)==='link'],['quote','인용',s=>kinds(s)==='quote'],['file','파일',s=>kinds(s)==='file'],['image','이미지',s=>kinds(s)==='image'],['unused','안 쓰인 자료',unused]];
   const shown=FILTERS.find(f=>f[0]===filter)||FILTERS[0],pills=FILTERS.map(([id,label,test])=>[id,label,sources.filter(test).length]).filter(([id,,n])=>id==='all'||n);
   // The second line adds what the name does not already say (a link's site, a quote's source, a file's name).
   const detail=s=>{const b=(s.material.blocks||[])[0],text=b?.kind==='link'?materialUrl(b.url)?.hostname||'':b?.kind==='quote'?b.source||'':b?.file?.name||'';return text===sourceTitle(s.material,t)?'':text;};
   const lead=s=>{const image=(s.material.blocks||[]).find(b=>b.kind==='image'&&b.file?.path);return image?`<img class="source-thumb" data-storage-src="${esc(image.file.path)}" alt="">`:`<span class="source-type-icon kind-${kinds(s)}">${icon({quote:'quote',link:'link',file:'file',text:'edit'}[kinds(s)]||'file')}</span>`;};
   const usedBy=s=>{const roles=[...new Set(s.uses.map(u=>node(u.nodeId)?.role).filter(Boolean))].slice(0,3);return s.uses.length?`<span class="source-row-uses">${roles.map(role=>symbol({role})).join('')}<span>${t('{n}곳',{n:s.uses.length})}</span></span>`:`<span class="source-row-uses is-unused">${t('안 쓰임')}</span>`;};
   const row=(s,i)=>{const isOpen=opened.has(s.id);return `<article class="source-row${isOpen?' is-open':''}" data-source-row data-search="${esc(sourceSearchText(s))}" ${shown[2](s)&&sourceSearchText(s).includes(query)?'':'hidden'} ${shown[2](s)?'':'data-filtered'}><button type="button" class="source-row-head" data-source-toggle="${esc(s.id)}" aria-expanded="${isOpen}">${lead(s)}<span class="source-row-title"><strong>${esc(sourceTitle(s.material,t))}</strong>${detail(s)?`<small>${esc(detail(s))}</small>`:''}</span>${usedBy(s)}${icon('down')}</button>${isOpen?`<div class="source-row-body">${s.material.blocks?.length?`<div class="source-library-content">${renderMaterials({blocks:s.material.blocks},{t,esc,icon})}</div>`:''}${s.uses.length?`<section class="source-row-uses-list"><h4>${t('사용처')}</h4><div class="source-uses">${s.uses.map(use=>{const n=node(use.nodeId);return `<button type="button" data-locate="${esc(use.nodeId)}">${n?symbol(n):icon('map')}<span><small>${t(use.label||'제안')}</small>${esc(use.content||'')}</span>${icon('next')}</button>`;}).join('')}</div></section>`:''}<footer><button type="button" class="text" data-source-edit="${i}">${icon('edit')} ${t('수정')}</button></footer></div>`:''}</article>`;};
   root.innerHTML=`<section class="source-library"><header class="data-page-heading"><h2>${t('자료')}</h2><button type="button" class="primary" data-source-new>${icon('plus')} ${t('자료 추가')}</button></header>${sources.length?`<div class="source-toolbar"><div class="source-filters" role="group" aria-label="${t('자료 종류')}">${pills.map(([id,label,n])=>`<button type="button" data-source-filter="${id}" aria-pressed="${shown[0]===id}">${t(label)} <span>${n}</span></button>`).join('')}</div><input class="source-search" type="search" data-source-search aria-label="${t('자료 찾기')}" placeholder="${t('자료 찾기')}" value="${esc(query)}"></div>`:''}${message()}<div class="source-list">${sources.map(row).join('')}</div>${sources.length?`<p class="source-list-empty" data-source-none ${sources.some(s=>shown[2](s)&&sourceSearchText(s).includes(query))?'hidden':''}>${t('맞는 자료가 없어요.')}</p>`:`<div class="source-library-empty">${icon('file')}<p>${t('아직 자료가 없어요.')}</p></div>`}<div data-source-editor></div></section>`;
   if(editing){const host=root.querySelector('[data-source-editor]');host.innerHTML=`<dialog class="source-editor" aria-label="${t('자료')}"><header><h3>${t('자료')}</h3><button type="button" class="icon-button" data-source-close aria-label="${t('닫기')}">${icon('close')}</button></header><div data-source-form></div></dialog>`;const dialog=host.querySelector('dialog');dialog.showModal();dialog.addEventListener('cancel',()=>{editing=null;});
    mountPreparationForm(host.querySelector('[data-source-form]'),editing.draft,{t,esc,icon,sourceMode:true,agenda:{role:'evidence'},upload,imageUrl,rendered:loadImages,save:async input=>{const material=input.preparation.materials?.[0];if(!material)throw Error(t('자료를 넣어 주세요.'));const {text='',blocks}=material,result=await saveSource({sourceId:editing.source?.id,material:{text,blocks},expectedRevision:editing.source?.revision||0});sources=result.resources;editing=null;render();return {answer:{revision:1}};}});
   }loadImages();return;
  }
  if(kind==='board'){
   // Dates in order with how far away they are; conditions one per line. Rows left without a name are dropped on save.
   const when=date=>{const n=daysUntil(date);return n===0?t('오늘'):n>0?`D-${n}`:t('지남');},next=[...draft.events].filter(e=>e.date&&daysUntil(e.date)>=0).sort((a,b)=>a.date.localeCompare(b.date))[0]?.id;
   const events=[...draft.events].sort((a,b)=>(a.date||'9').localeCompare(b.date||'9')).map(e=>`<li class="schedule-event${e.id===next?' is-next':''}${e.date&&daysUntil(e.date)<0?' is-past':''}"><span class="schedule-when">${e.date?esc(when(e.date)):''}</span><input type="date" data-event-field="date" data-id="${esc(e.id)}" value="${esc(e.date)}" aria-label="${t('날짜')}" required><input data-event-field="title" data-id="${esc(e.id)}" value="${esc(t(e.title))}" maxlength="100" placeholder="${t('예: 중간 발표')}" aria-label="${t('일정 이름')}"><button type="button" class="icon-button" data-event-remove="${esc(e.id)}" aria-label="${t('이 일정 지우기')}" title="${t('지우기')}">${icon('trash')}</button></li>`).join('');
   const conditions=draft.conditions.map(c=>`<li class="schedule-condition"><input data-condition-field data-id="${esc(c.id)}" value="${esc(c.text)}" maxlength="300" placeholder="${t('예: 매주 화요일 오후에만 모두 모일 수 있어요')}" aria-label="${t('조건')}"><button type="button" class="icon-button" data-condition-remove="${esc(c.id)}" aria-label="${t('이 조건 지우기')}" title="${t('지우기')}">${icon('trash')}</button></li>`).join('');
   root.innerHTML=`<section class="project-data-page schedule-page"><header class="data-page-heading"><h2>${t('일정')}</h2><div data-data-actions>${actions()}</div></header><section class="schedule-section"><h3>${t('날짜')}</h3>${events?`<ol class="schedule-events">${events}</ol>`:`<p class="schedule-empty">${t('발표나 제출처럼 정해진 날짜를 적어 두세요.')}</p>`}<button type="button" class="text schedule-add" data-event-add ${draft.events.length>=30?'disabled':''}>${icon('plus')} ${t('일정 추가')}</button></section><section class="schedule-section"><h3>${t('조건')}</h3>${conditions?`<ul class="schedule-conditions">${conditions}</ul>`:`<p class="schedule-empty">${t('모일 수 있는 시간, 발표 길이처럼 지켜야 할 조건을 적어 두세요.')}</p>`}<button type="button" class="text schedule-add" data-condition-add ${draft.conditions.length>=50?'disabled':''}>${icon('plus')} ${t('조건 추가')}</button></section></section>`;return;
  }
  current=Math.max(0,Math.min(current,draft.sections.length-1));const slide=draft.sections[current];
  root.innerHTML=`<section class="slide-workspace"><header class="slide-page-heading"><h2>${t('슬라이드')}</h2><div data-data-actions>${actions()}</div></header><div class="slide-layout"><aside class="slide-navigation"><div class="slide-thumbnails" data-order-list="outline">${draft.sections.map((s,i)=>`<div class="slide-thumbnail-row" data-order-item="${i}"><div class="slide-thumbnail-number">${i+1}${orderGrip({t,icon})}</div><button class="slide-thumbnail" type="button" data-slide-select="${i}" aria-pressed="${i===current}"><strong>${esc(s.title)}</strong>${s.nodeIds.slice(0,3).map(id=>`<span>${esc(node(id)?.content||t('대상 없음'))}</span>`).join('')}</button></div>`).join('')}</div><button class="slide-add text" type="button" data-section-add ${draft.sections.length>=20?'disabled':''}>${icon('plus')} ${t('슬라이드 추가')}</button></aside><section class="slide-composer">${slide?`<div class="slide-title-row"><span>${current+1}</span><input data-section-title="${current}" aria-label="${t('슬라이드 제목')}" maxlength="100" value="${esc(slide.title)}"><button type="button" class="icon-button" data-section-remove="${current}" aria-label="${t('슬라이드 지우기')}">${icon('trash')}</button></div>`:''}<div class="slide-canvas"><h3 data-slide-title>${esc(slide?.title||t('새 슬라이드'))}</h3><div class="slide-canvas-nodes" data-order-list="nodes:${current}">${slide?.nodeIds.length?slide.nodeIds.map((id,i)=>{const n=node(id);return `<article class="slide-node" data-order-item="${i}"><header>${n?symbol(n):icon('info')}<strong>${t(n?.label||'대상 없음')}</strong>${orderGrip({t,icon})}<button type="button" class="icon-button" data-slide-remove-node="${esc(id)}" aria-label="${t('슬라이드에서 빼기')}">${icon('close')}</button></header><p>${esc(n?.content||t('대상 없음'))}</p>${n?renderNodeAssets(n,{t,esc,icon}):''}</article>`;}).join(''):`<div class="slide-canvas-empty">${icon('slides')}<p>${t('노드를 골라 슬라이드에 담으세요.')}</p></div>`}</div></div></section><aside class="slide-library"><h3>${t('노드')}</h3><input type="search" data-slide-search aria-label="${t('노드 찾기')}" placeholder="${t('노드 찾기')}" value="${esc(query)}"><div class="slide-library-list" data-slide-library>${palette()}</div></aside></div></section>`;loadImages();
 }
 const changed=()=>{dirty=true;remember(structuredClone(draft));error='';const target=root.querySelector('[data-data-actions]');if(target)target.innerHTML=actions();};
 const loadImages=()=>{for(const img of root.querySelectorAll('img[data-storage-src]:not([src])'))imageUrl(img.dataset.storageSrc).then(url=>{if(img.isConnected)img.src=url;},()=>{img.alt=t('사진을 불러오지 못했어요.');});};
 const addSlide=()=>{if(draft.sections.length>=20)return;draft.sections.push({id:'section:'+crypto.randomUUID(),title:t('새 슬라이드'),nodeIds:[]});current=draft.sections.length-1;};
 root.addEventListener('input',e=>{
  if(e.target.dataset.eventField){const ev=draft.events.find(x=>x.id===e.target.dataset.id);if(ev){ev[e.target.dataset.eventField]=e.target.value;changed();}}
  if(e.target.hasAttribute('data-condition-field')){const c=draft.conditions.find(x=>x.id===e.target.dataset.id);if(c){c.text=e.target.value;changed();}}
  if(e.target.dataset.sectionTitle!==undefined){draft.sections[+e.target.dataset.sectionTitle].title=e.target.value;const title=root.querySelector('[data-slide-title]');if(title)title.textContent=e.target.value;changed();}
  if(e.target.hasAttribute('data-source-search')){query=e.target.value.toLocaleLowerCase();const rows=[...root.querySelectorAll('[data-source-row]')];rows.forEach(row=>row.hidden=row.hasAttribute('data-filtered')||!row.dataset.search.includes(query));const none=root.querySelector('[data-source-none]');if(none)none.hidden=rows.some(row=>!row.hidden);}
  if(e.target.hasAttribute('data-slide-search')){query=e.target.value.toLocaleLowerCase();root.querySelector('[data-slide-library]').innerHTML=palette();}
 });
 // A picked date re-sorts the list and updates its D-day; typing a name does not redraw, so focus stays.
 root.addEventListener('change',e=>{if(e.target.dataset.eventField==='date')render();});
 root.addEventListener('click',async e=>{
  const el=e.target.closest('button');if(!el||busy)return;
  if(el.dataset.locate){locate(el.dataset.locate);return;}
  if(el.dataset.sourceFilter){filter=el.dataset.sourceFilter;render();return;}
  if(el.dataset.sourceToggle){const id=el.dataset.sourceToggle;if(opened.has(id))opened.delete(id);else opened.add(id);render();return;}
  if(el.hasAttribute('data-source-new')||el.dataset.sourceEdit!==undefined){const source=sources[+el.dataset.sourceEdit],d=formDraft(null,null,{role:'evidence'});if(source){d.materials=[structuredClone(source.material)];d.fields.evidence=materialText(d.materials[0]);}else d.materials=[{text:'',blocks:[]}];editing={source,draft:d};render();return;}
  if(el.hasAttribute('data-source-close')){editing=null;render();return;}
  if(el.dataset.workspaceAction==='image-open'&&kind==='materials'){
   e.stopPropagation();const source=sources.find(s=>s.material.blocks.some(b=>b.file?.path===el.dataset.id)),block=source?.material.blocks.find(b=>b.file?.path===el.dataset.id);if(!block)return;
   mountImageEditor(root,{file:block.file,load:()=>imageUrl(block.file.path),upload,t,esc,icon,apply:async file=>{const material=structuredClone(source.material);material.blocks.find(b=>b.file?.path===block.file.path).file=file;const result=await saveSource({sourceId:source.id,expectedRevision:source.revision,material:{text:material.text||'',blocks:material.blocks}});sources=result.resources;render();}});return;
  }
  if(el.hasAttribute('data-event-add')){const id='event:'+crypto.randomUUID(),d=new Date(),date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;draft.events.push({id,title:'',date});changed();render();root.querySelector(`[data-event-field="title"][data-id="${id}"]`)?.focus();return;}
  if(el.dataset.eventRemove){draft.events=draft.events.filter(x=>x.id!==el.dataset.eventRemove);changed();render();return;}
  if(el.hasAttribute('data-condition-add')){const id='condition:'+crypto.randomUUID();draft.conditions.push({id,text:''});changed();render();root.querySelector(`[data-condition-field][data-id="${id}"]`)?.focus();return;}
  if(el.dataset.conditionRemove){draft.conditions=draft.conditions.filter(x=>x.id!==el.dataset.conditionRemove);changed();render();return;}
  if(el.dataset.slideSelect!==undefined){current=+el.dataset.slideSelect;render();return;}
  if(el.dataset.slideNode){if(!draft.sections.length)addSlide();const slide=draft.sections[current],id=el.dataset.slideNode;if(slide.nodeIds.includes(id))slide.nodeIds=slide.nodeIds.filter(x=>x!==id);else if(slide.nodeIds.length<60)slide.nodeIds.push(id);changed();render();return;}
  if(el.dataset.slideRemoveNode){draft.sections[current].nodeIds=draft.sections[current].nodeIds.filter(id=>id!==el.dataset.slideRemoveNode);changed();render();return;}
  if(el.hasAttribute('data-section-add')){addSlide();changed();render();return;}
  if(el.dataset.sectionRemove!==undefined){draft.sections.splice(+el.dataset.sectionRemove,1);changed();render();return;}
  if(el.hasAttribute('data-data-save')){busy=true;error='';render();root.querySelectorAll('button,input,textarea').forEach(el=>el.disabled=true);try{const {revision,...rest}=draft,value=kind==='board'?{events:rest.events.filter(e=>e.title.trim()&&e.date),conditions:rest.conditions.filter(c=>c.text.trim())}:rest,result=await save({kind,value,expectedRevision:revision});draft=structuredClone(initial(result[kind]));dirty=false;remember(null);}catch(err){error=err.message;}finally{busy=false;render();}}
 });
 mountReordering(root,(list,from,to)=>{const selected=draft.sections[current]?.id,items=list==='outline'?draft.sections:draft.sections[+list.slice(6)]?.nodeIds;if(items&&moveItem(items,from,to)){if(list==='outline')current=draft.sections.findIndex(s=>s.id===selected);changed();render();}});
 render();return {dirty:()=>dirty};
}
