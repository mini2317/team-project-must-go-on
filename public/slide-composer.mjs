import {documentPrompt} from './document-prompt.mjs';
import {outlineMarkdown} from './outline-markdown.mjs';
import {renderMarkdown} from './markdown-preview.mjs';
import {HISTRON} from '../functions/project-types.mjs';
import {renderNodeAssets} from './preparation-form.mjs';
import {moveItem,orderGrip,mountReordering} from './reorder.mjs';

// A palette drag copies a reference; a drag from a page moves it. The graph itself never changes.
export function transferSlideNode(sections,{id,from=null,to=null,index}={}){
 if(typeof id!=='string'||from!==null&&(!Number.isInteger(from)||!sections[from]?.nodeIds.includes(id))||to!==null&&(!Number.isInteger(to)||!sections[to]))return false;
 if(from===null&&to===null)return false;
 const target=to===null?null:sections[to].nodeIds,origin=from===null?null:sections[from].nodeIds;
 if(target?.includes(id)&&from!==to)return false;
 if(target&&from!==to&&target.length>=60)return false;
 if(from===to){const at=target.indexOf(id),next=index===undefined?target.length-1:Math.max(0,Math.min(target.length-1,index));return moveItem(target,at,next);}
 if(origin)origin.splice(origin.indexOf(id),1);
 if(target)target.splice(index===undefined?target.length:Math.max(0,Math.min(target.length,index)),0,id);
 return true;
}
export function mountSlideComposer(root,{value,cached,graph,remember=()=>{},save,copy,imageUrl,constraints={},title='',t,esc,icon}){
 let draft=structuredClone(cached||value||{revision:0,sections:[]}),dirty=!!cached,current=0,query='',mode='nodes',error='',timer=null,saving=null,sequence=0,disposed=false,drag=null,ignoreClickUntil=0;
 const alive=()=>!disposed&&root.isConnected!==false,node=id=>graph.nodes.find(n=>n.id===id&&!n.temporary&&!n.removed);
 const symbol=n=>`<span class="neighbor-symbol role-${esc(n.role||'')}">${icon(HISTRON.nodes[n.role]?.icon||'map')}</span>`;
 const context=n=>{if(n.role==='problem')return '';const seen=new Set([n.id]);let layer=[n.id];for(let depth=0;depth<3;depth++){layer=[...new Set(graph.edges.filter(e=>!e.memo).flatMap(e=>layer.includes(e.from)?[e.to]:layer.includes(e.to)?[e.from]:[]))].filter(id=>!seen.has(id));layer.forEach(id=>seen.add(id));const problems=layer.map(node).filter(n=>n?.role==='problem');if(problems.length)return problems.map(n=>n.content).join(' / ');}return '';};
 const candidates=graph.nodes.filter(n=>!n.temporary&&!n.removed&&!['question','memo-add'].includes(n.kind)).map(n=>({node:n,context:context(n)}));
 const palette=()=>candidates.filter(({node:n,context})=>[n.content,t(n.label||'메모'),context].join(' ').toLocaleLowerCase().includes(query)).map(({node:n,context})=>`<button type="button" class="slide-pick" data-slide-node="${esc(n.id)}" data-slide-drag="${esc(n.id)}" aria-pressed="${!!draft.sections[current]?.nodeIds.includes(n.id)}"><span class="slide-pick-label">${symbol(n)}<strong>${t(n.label||'메모')}</strong>${icon(draft.sections[current]?.nodeIds.includes(n.id)?'check':'plus')}</span><span class="slide-pick-content">${esc(n.content)}</span>${context?`<small class="slide-pick-context">${esc(context)}</small>`:''}</button>`).join('')||`<p class="slide-library-empty">${t('고를 노드가 없어요.')}</p>`;
 const markdown=()=>outlineMarkdown(draft,graph,{title,t}),prompt=format=>documentPrompt(draft,graph,{format,constraints,markdown:markdown(),t}),output=()=>mode==='markdown'?markdown():prompt(mode);
 const errors=()=>error?`<p role="alert">${esc(error)} <button type="button" class="text" data-slide-retry>${t('다시 시도')}</button></p>`:'';
 function update(){if(!alive())return;const el=root.querySelector('[data-slide-errors]');if(el)el.innerHTML=errors();const preview=root.querySelector('[data-prompt-text]');if(preview)preview.value=output();const doc=root.querySelector('[data-outline-preview]');if(doc)doc.innerHTML=renderMarkdown(markdown());}
 function render(){
  current=Math.max(0,Math.min(current,draft.sections.length-1));const slide=draft.sections[current];
  const pages=`<aside class="slide-navigation"><div class="slide-thumbnails" data-order-list="outline">${draft.sections.map((s,i)=>`<div class="slide-thumbnail-row" data-order-item="${i}" data-slide-drop="${i}"><div class="slide-thumbnail-number">${i+1}${orderGrip({t,icon})}</div><button class="slide-thumbnail" type="button" data-slide-select="${i}" aria-pressed="${i===current}"><strong data-thumbnail-title="${i}">${esc(s.title)}</strong>${s.nodeIds.slice(0,3).map(id=>`<span>${esc(node(id)?.content||t('대상 없음'))}</span>`).join('')}</button></div>`).join('')}</div><button class="slide-add text" type="button" data-section-add ${draft.sections.length>=20?'disabled':''}>${icon('plus')} ${t('장 추가')}</button></aside>`;
  const cards=slide?.nodeIds.map((id,i)=>{const n=node(id);return `<article class="slide-node" data-slide-drag="${esc(id)}" data-from="${current}" data-drop-index="${i}"><header>${n?symbol(n):icon('info')}<strong>${t(n?.label||'대상 없음')}</strong><button type="button" class="order-grip" data-slide-drag="${esc(id)}" data-from="${current}" aria-label="${t('순서 바꾸기')}">${icon('grip')}</button><button type="button" class="icon-button" data-slide-remove-node="${esc(id)}" aria-label="${t('슬라이드에서 빼기')}">${icon('close')}</button></header><p>${esc(n?.content||t('대상 없음'))}</p>${n?renderNodeAssets(n,{t,esc,icon}):''}</article>`;}).join('');
  const editor=slide?`<section class="slide-composer"><div class="slide-composer-toolbar"><div class="record-view-tabs" role="group" aria-label="${t('구성 보기')}">${[['nodes','노드'],['markdown','마크다운'],['report','보고서 프롬프트'],['ppt','PPT 프롬프트']].map(([id,label])=>`<button type="button" data-composer-mode="${id}" aria-pressed="${mode===id}">${t(label)}</button>`).join('')}</div><button type="button" class="icon-button" data-section-remove="${current}" aria-label="${t('슬라이드 지우기')}">${icon('trash')}</button></div>${mode==='nodes'?`<div class="slide-canvas" data-slide-drop="${current}"><input class="slide-direct-title" data-section-title="${current}" aria-label="${t('슬라이드 제목')}" maxlength="100" value="${esc(slide.title)}"><div class="slide-canvas-nodes">${cards||`<div class="slide-canvas-empty">${icon('slides')}<p>${t('노드를 끌어와 이 장에 담으세요.')}</p></div>`}</div></div>`:`<section class="document-prompt"><header><p>${t(mode==='markdown'?'장 순서대로 노드의 연결을 읽어 글로 이었어요. 고치려면 노드와 장 구성을 바꾸세요.':mode==='report'?'위 마크다운 흐름을 바탕으로 보고서를 쓰게 하는 프롬프트예요.':'위 마크다운 흐름을 바탕으로 발표 자료를 만들게 하는 프롬프트예요.')}</p><button type="button" data-prompt-copy aria-label="${t(mode==='markdown'?'마크다운 복사':'프롬프트 복사')}"><span data-copy-icon>${icon('copy')}</span></button></header>${mode==='markdown'?`<article class="outline-document markdown-body" data-outline-preview>${renderMarkdown(markdown())}</article>`:`<textarea data-prompt-text readonly aria-label="${t('생성할 문서의 프롬프트')}" rows="22">${esc(output())}</textarea>`}</section>`}</section>`:`<section class="slide-start slide-canvas-empty">${icon('slides')}<h2>${t('발표와 보고서의 흐름을 만들어 보세요.')}</h2><p>${t('장을 나누고 노드를 순서대로 담으면 문서에 쓸 프롬프트가 정리돼요.')}</p><button type="button" class="primary" data-section-add>${icon('plus')} ${t('첫 장 만들기')}</button></section>`;
  root.innerHTML=`<section class="slide-workspace"><div data-slide-errors>${errors()}</div><div class="slide-layout${slide?'':' is-empty'}">${slide?pages:''}${editor}<aside class="slide-library" data-slide-drop="library"><h3>${t('아이디어에서 가져오기')}</h3><input type="search" data-slide-search aria-label="${t('노드 찾기')}" placeholder="${t('노드 찾기')}" value="${esc(query)}"><div class="slide-library-list" data-slide-library>${palette()}</div><p class="slide-drop-remove">${t('여기에 놓으면 이 장에서 빠져요.')}</p></aside></div></section>`;
  for(const img of root.querySelectorAll('img[data-storage-src]'))imageUrl?.(img.dataset.storageSrc).then(url=>{if(img.isConnected)img.src=url;},()=>{img.alt=t('사진을 불러오지 못했어요.');});
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(()=>{void flush().catch(()=>{});},600);}
 function changed(){dirty=true;sequence++;error='';remember(structuredClone(draft));update();schedule();}
 async function flush(){
  clearTimeout(timer);if(saving){await saving;if(dirty&&!disposed)return flush();return;}if(!dirty||disposed)return;
  if(draft.sections.some(s=>!s.title.trim())){error=t('슬라이드 제목을 입력해 주세요.');update();throw Error(error);}
  const mark=sequence,{revision=0,...payload}=structuredClone(draft);
  saving=(async()=>{try{const result=await save({kind:'outline',value:payload,expectedRevision:revision});draft.revision=result.outline.revision;if(!disposed){dirty=sequence!==mark;remember(dirty?structuredClone(draft):null);}}catch(err){error=err.message;throw err;}finally{saving=null;update();}})();
  await saving;if(dirty&&!disposed)return flush();
 }
 function addSlide(){if(draft.sections.length>=20)return false;draft.sections.push({id:'section:'+crypto.randomUUID(),title:t('새 슬라이드'),nodeIds:[]});current=draft.sections.length-1;return true;}
 function transfer(data){if(!node(data.id)&&data.from===null)return false;if(transferSlideNode(draft.sections,data)){changed();render();return true;}return false;}
 root.addEventListener('input',e=>{if(e.target.dataset.sectionTitle!==undefined){draft.sections[+e.target.dataset.sectionTitle].title=e.target.value;const title=root.querySelector(`[data-thumbnail-title="${e.target.dataset.sectionTitle}"]`);if(title)title.textContent=e.target.value;changed();}if(e.target.hasAttribute('data-slide-search')){query=e.target.value.toLocaleLowerCase();root.querySelector('[data-slide-library]').innerHTML=palette();}});
 root.addEventListener('click',async e=>{
  const el=e.target.closest('button');if(!el||Date.now()<ignoreClickUntil)return;
  if(el.dataset.composerMode){mode=el.dataset.composerMode;render();return;}
  if(el.hasAttribute('data-prompt-copy')){await copy(el,output());return;}
  if(el.hasAttribute('data-slide-retry')){void flush().catch(()=>{});return;}
  if(el.dataset.slideSelect!==undefined){current=+el.dataset.slideSelect;render();return;}
  if(el.dataset.slideNode){if(!draft.sections.length&&!addSlide())return;const chosen=draft.sections[current].nodeIds.includes(el.dataset.slideNode);transfer({id:el.dataset.slideNode,from:chosen?current:null,to:chosen?null:current});return;}
  if(el.dataset.slideRemoveNode){transfer({id:el.dataset.slideRemoveNode,from:current,to:null});return;}
  if(el.hasAttribute('data-section-add')){if(addSlide()){changed();render();root.querySelector('[data-section-title]')?.focus();}return;}
  if(el.dataset.sectionRemove!==undefined){draft.sections.splice(+el.dataset.sectionRemove,1);changed();render();}
 });
 function clearDrag(){if(!drag)return;drag.ghost?.remove();drag.target?.classList.remove('is-drop-target');root.classList?.remove('is-node-dragging');drag=null;}
 root.addEventListener('pointerdown',e=>{const card=e.target.closest?.('[data-slide-drag]');if(!card||e.button!==0)return;const control=e.target.closest('button,input,textarea');if(control&&control!==card&&!control.hasAttribute('data-slide-drag'))return;e.preventDefault();drag={card,id:card.dataset.slideDrag,from:card.dataset.from===undefined?null:+card.dataset.from,x:e.clientX,y:e.clientY,pointer:e.pointerId};card.setPointerCapture?.(e.pointerId);});
 root.addEventListener('pointermove',e=>{if(!drag)return;if(e.buttons===0){clearDrag();return;}if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;e.preventDefault();if(!drag.ghost){drag.ghost=drag.card.cloneNode(true);drag.ghost.classList.add('slide-drag-ghost');root.append(drag.ghost);root.classList.add('is-node-dragging');}drag.ghost.style.left=`${e.clientX+12}px`;drag.ghost.style.top=`${e.clientY+12}px`;drag.target?.classList.remove('is-drop-target');drag.target=root.ownerDocument.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slide-drop]');if(drag.target&&root.contains(drag.target))drag.target.classList.add('is-drop-target');});
 root.addEventListener('pointerup',e=>{if(!drag)return;const state=drag;if(state.card.hasPointerCapture?.(e.pointerId))state.card.releasePointerCapture(e.pointerId);if(state.ghost){e.preventDefault();ignoreClickUntil=Date.now()+250;const hit=root.ownerDocument.elementFromPoint(e.clientX,e.clientY),target=hit?.closest('[data-slide-drop]');clearDrag();if(target&&root.contains(target)){if(target.dataset.slideDrop!=='library'||state.from!==null)transfer({id:state.id,from:state.from,to:target.dataset.slideDrop==='library'?null:+target.dataset.slideDrop,...(hit.closest('[data-drop-index]')?{index:+hit.closest('[data-drop-index]').dataset.dropIndex}:{})});}}else clearDrag();});
 root.addEventListener('pointercancel',clearDrag);root.addEventListener('lostpointercapture',()=>{if(drag&&!drag.card.hasPointerCapture?.(drag.pointer))clearDrag();});
 root.addEventListener('keydown',e=>{const handle=e.target.closest?.('button[data-slide-drag][data-from]');if(!handle||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const from=+handle.dataset.from,at=draft.sections[from].nodeIds.indexOf(handle.dataset.slideDrag);transfer({id:handle.dataset.slideDrag,from,to:from,index:at+(e.key==='ArrowUp'?-1:1)});});
 mountReordering(root,(list,from,to)=>{if(list!=='outline')return;const selected=draft.sections[current]?.id;if(moveItem(draft.sections,from,to)){current=draft.sections.findIndex(s=>s.id===selected);changed();render();}});
 render();if(dirty)schedule();return {dirty:()=>dirty,flush,dispose:()=>{disposed=true;clearTimeout(timer);clearDrag();}};
}
