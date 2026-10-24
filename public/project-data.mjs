import {documentPrompt} from './document-prompt.mjs';
import {formDraft,mountPreparationForm,renderMaterials,materialText,renderNodeAssets,sourceTitle,sourceSearchText} from './preparation-form.mjs';
import {HISTRON} from '../functions/project-types.mjs';
import {mountImageEditor} from './image-editor.mjs';
import {moveItem,orderGrip,mountReordering} from './reorder.mjs';

export function mountProjectData(root,{kind,value,cached,remember=()=>{},sources=[],graph,constraints={},copy,save,saveSource,upload,imageUrl,locate,t,esc,icon}){
 let draft=structuredClone(cached||value||{revision:0,...(kind==='board'?{deadline:'',conditions:''}:{sections:[]})}),dirty=!!cached,busy=false,error='',editing=null,current=0,query='',promptOpen=false,promptFormat='ppt';
 const node=id=>graph.nodes.find(n=>n.id===id&&!n.temporary),message=()=>error?`<p role="alert">${esc(error)}</p>`:'';
 const actions=()=>`${dirty?`<button type="button" class="primary" data-data-save ${busy?'disabled':''}>${t('변경 저장')}</button>`:''}${message()}${kind==='outline'?`<button type="button" data-document-prompt aria-expanded="${promptOpen}" ${draft.sections.length?'':'disabled'}>${icon('file')} ${t('프롬프트')}</button>`:''}`;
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
   root.innerHTML=`<section class="source-library"><header><h2>${t('자료')}</h2><button type="button" class="primary" data-source-new>${icon('plus')} ${t('자료 추가')}</button></header><input class="source-search" type="search" data-source-search aria-label="${t('자료 찾기')}" placeholder="${t('자료 찾기')}" value="${esc(query)}">${message()}<div class="source-library-list">${sources.map((s,i)=>`<article class="source-library-item" data-source-row data-search="${esc(sourceSearchText(s))}" ${sourceSearchText(s).includes(query)?'':'hidden'}><header><span class="source-type-icon">${icon(s.material.blocks?.[0]?.kind||'file')}</span><h3>${esc(sourceTitle(s.material,t))}</h3><button type="button" class="text" data-source-edit="${i}">${icon('edit')} ${t('수정')}</button></header>${s.material.blocks?.length?`<div class="source-library-content">${renderMaterials({blocks:s.material.blocks},{t,esc,icon})}</div>`:''}<footer><h4>${t('사용처')}</h4><div class="source-uses">${s.uses.map(use=>{const n=node(use.nodeId);return `<button type="button" data-locate="${esc(use.nodeId)}">${n?symbol(n):icon('map')}<span><small>${t(use.label||'제안')}</small>${esc(use.content||'')}</span>${icon('next')}</button>`;}).join('')||`<span class="source-unused">${t('아직 연결된 노드가 없어요.')}</span>`}</div></footer></article>`).join('')||`<div class="source-library-empty">${icon('file')}<p>${t('아직 자료가 없어요.')}</p></div>`}</div><div data-source-editor></div></section>`;
   if(editing){const host=root.querySelector('[data-source-editor]');host.innerHTML=`<dialog class="source-editor" aria-label="${t('자료')}"><header><h3>${t('자료')}</h3><button type="button" class="icon-button" data-source-close aria-label="${t('닫기')}">${icon('close')}</button></header><div data-source-form></div></dialog>`;const dialog=host.querySelector('dialog');dialog.showModal();dialog.addEventListener('cancel',()=>{editing=null;});
    mountPreparationForm(host.querySelector('[data-source-form]'),editing.draft,{t,esc,icon,sourceMode:true,agenda:{role:'evidence'},upload,imageUrl,rendered:loadImages,save:async input=>{const material=input.preparation.materials?.[0];if(!material)throw Error(t('자료를 넣어 주세요.'));const {text='',blocks}=material,result=await saveSource({sourceId:editing.source?.id,material:{text,blocks},expectedRevision:editing.source?.revision||0});sources=result.resources;editing=null;render();return {answer:{revision:1}};}});
   }loadImages();return;
  }
  if(kind==='board'){
   root.innerHTML=`<section class="project-data-page schedule-page"><h2>${t('일정')}</h2><label>${t('마감일')}<input type="date" data-board="deadline" value="${esc(draft.deadline||'')}"></label><label>${t('기타 제약조건')}<textarea data-board="conditions" maxlength="6000" rows="9">${esc(draft.conditions||'')}</textarea></label><footer data-data-actions>${actions()}</footer></section>`;return;
  }
  current=Math.max(0,Math.min(current,draft.sections.length-1));const slide=draft.sections[current];
  root.innerHTML=`<section class="slide-workspace"><header class="slide-page-heading"><h2>${t('슬라이드')}</h2><div data-data-actions>${actions()}</div></header>${promptOpen?`<section class="document-prompt"><header><div role="group" aria-label="${t('결과물')}">${['ppt','report'].map(f=>`<button type="button" data-prompt-format="${f}" aria-pressed="${promptFormat===f}">${t(f==='ppt'?'PPT':'보고서')}</button>`).join('')}</div><button type="button" data-prompt-copy aria-label="${t('프롬프트 복사')}"><span data-copy-icon>${icon('copy')}</span></button></header><textarea data-prompt-text readonly aria-label="${t('생성할 문서의 프롬프트')}" rows="14">${esc(documentPrompt(draft,graph,{format:promptFormat,constraints,t}))}</textarea></section>`:''}<div class="slide-layout"><aside class="slide-navigation"><div class="slide-thumbnails" data-order-list="outline">${draft.sections.map((s,i)=>`<div class="slide-thumbnail-row" data-order-item="${i}"><div class="slide-thumbnail-number">${i+1}${orderGrip({t,icon})}</div><button class="slide-thumbnail" type="button" data-slide-select="${i}" aria-pressed="${i===current}"><strong>${esc(s.title)}</strong>${s.nodeIds.slice(0,3).map(id=>`<span>${esc(node(id)?.content||t('대상 없음'))}</span>`).join('')}</button></div>`).join('')}</div><button class="slide-add text" type="button" data-section-add ${draft.sections.length>=20?'disabled':''}>${icon('plus')} ${t('슬라이드 추가')}</button></aside><section class="slide-composer">${slide?`<div class="slide-title-row"><span>${current+1}</span><input data-section-title="${current}" aria-label="${t('슬라이드 제목')}" maxlength="100" value="${esc(slide.title)}"><button type="button" class="icon-button" data-section-remove="${current}" aria-label="${t('슬라이드 지우기')}">${icon('trash')}</button></div>`:''}<div class="slide-canvas"><h3 data-slide-title>${esc(slide?.title||t('새 슬라이드'))}</h3><div class="slide-canvas-nodes" data-order-list="nodes:${current}">${slide?.nodeIds.length?slide.nodeIds.map((id,i)=>{const n=node(id);return `<article class="slide-node" data-order-item="${i}"><header>${n?symbol(n):icon('info')}<strong>${t(n?.label||'대상 없음')}</strong>${orderGrip({t,icon})}<button type="button" class="icon-button" data-slide-remove-node="${esc(id)}" aria-label="${t('슬라이드에서 빼기')}">${icon('close')}</button></header><p>${esc(n?.content||t('대상 없음'))}</p>${n?renderNodeAssets(n,{t,esc,icon}):''}</article>`;}).join(''):`<div class="slide-canvas-empty">${icon('slides')}<p>${t('노드를 골라 슬라이드에 담으세요.')}</p></div>`}</div></div></section><aside class="slide-library"><h3>${t('노드')}</h3><input type="search" data-slide-search aria-label="${t('노드 찾기')}" placeholder="${t('노드 찾기')}" value="${esc(query)}"><div class="slide-library-list" data-slide-library>${palette()}</div></aside></div></section>`;loadImages();
 }
 const changed=()=>{dirty=true;remember(structuredClone(draft));error='';const target=root.querySelector('[data-data-actions]');if(target)target.innerHTML=actions();const preview=root.querySelector('[data-prompt-text]');if(preview)preview.value=documentPrompt(draft,graph,{format:promptFormat,constraints,t});};
 const loadImages=()=>{for(const img of root.querySelectorAll('img[data-storage-src]:not([src])'))imageUrl(img.dataset.storageSrc).then(url=>{if(img.isConnected)img.src=url;},()=>{img.alt=t('사진을 불러오지 못했어요.');});};
 const addSlide=()=>{if(draft.sections.length>=20)return;draft.sections.push({id:'section:'+crypto.randomUUID(),title:t('새 슬라이드'),nodeIds:[]});current=draft.sections.length-1;};
 root.addEventListener('input',e=>{
  if(e.target.dataset.board){draft[e.target.dataset.board]=e.target.value;changed();}
  if(e.target.dataset.sectionTitle!==undefined){draft.sections[+e.target.dataset.sectionTitle].title=e.target.value;const title=root.querySelector('[data-slide-title]');if(title)title.textContent=e.target.value;changed();}
  if(e.target.hasAttribute('data-source-search')){query=e.target.value.toLocaleLowerCase();root.querySelectorAll('[data-source-row]').forEach(row=>row.hidden=!row.dataset.search.includes(query));}
  if(e.target.hasAttribute('data-slide-search')){query=e.target.value.toLocaleLowerCase();root.querySelector('[data-slide-library]').innerHTML=palette();}
 });
 root.addEventListener('click',async e=>{
  const el=e.target.closest('button');if(!el||busy)return;
  if(el.hasAttribute('data-document-prompt')){promptOpen=!promptOpen;render();return;}
  if(el.dataset.promptFormat){promptFormat=el.dataset.promptFormat;render();return;}
  if(el.hasAttribute('data-prompt-copy')){await copy(el,documentPrompt(draft,graph,{format:promptFormat,constraints,t}));return;}
  if(el.dataset.locate){locate(el.dataset.locate);return;}
  if(el.hasAttribute('data-source-new')||el.dataset.sourceEdit!==undefined){const source=sources[+el.dataset.sourceEdit],d=formDraft(null,null,{role:'evidence'});if(source){d.materials=[structuredClone(source.material)];d.fields.evidence=materialText(d.materials[0]);}else d.materials=[{text:'',blocks:[]}];editing={source,draft:d};render();return;}
  if(el.hasAttribute('data-source-close')){editing=null;render();return;}
  if(el.dataset.workspaceAction==='image-open'&&kind==='materials'){
   e.stopPropagation();const source=sources.find(s=>s.material.blocks.some(b=>b.file?.path===el.dataset.id)),block=source?.material.blocks.find(b=>b.file?.path===el.dataset.id);if(!block)return;
   mountImageEditor(root,{file:block.file,load:()=>imageUrl(block.file.path),upload,t,esc,icon,apply:async file=>{const material=structuredClone(source.material);material.blocks.find(b=>b.file?.path===block.file.path).file=file;const result=await saveSource({sourceId:source.id,expectedRevision:source.revision,material:{text:material.text||'',blocks:material.blocks}});sources=result.resources;render();}});return;
  }
  if(el.dataset.slideSelect!==undefined){current=+el.dataset.slideSelect;render();return;}
  if(el.dataset.slideNode){if(!draft.sections.length)addSlide();const slide=draft.sections[current],id=el.dataset.slideNode;if(slide.nodeIds.includes(id))slide.nodeIds=slide.nodeIds.filter(x=>x!==id);else if(slide.nodeIds.length<60)slide.nodeIds.push(id);changed();render();return;}
  if(el.dataset.slideRemoveNode){draft.sections[current].nodeIds=draft.sections[current].nodeIds.filter(id=>id!==el.dataset.slideRemoveNode);changed();render();return;}
  if(el.hasAttribute('data-section-add')){addSlide();changed();render();return;}
  if(el.dataset.sectionRemove!==undefined){draft.sections.splice(+el.dataset.sectionRemove,1);changed();render();return;}
  if(el.hasAttribute('data-data-save')){busy=true;error='';render();root.querySelectorAll('button,input,textarea').forEach(el=>el.disabled=true);try{const {revision,...value}=draft,result=await save({kind,value,expectedRevision:revision});draft=structuredClone(result[kind]);dirty=false;remember(null);}catch(err){error=err.message;}finally{busy=false;render();}}
 });
 mountReordering(root,(list,from,to)=>{const selected=draft.sections[current]?.id,items=list==='outline'?draft.sections:draft.sections[+list.slice(6)]?.nodeIds;if(items&&moveItem(items,from,to)){if(list==='outline')current=draft.sections.findIndex(s=>s.id===selected);changed();render();}});
 render();return {dirty:()=>dirty};
}
