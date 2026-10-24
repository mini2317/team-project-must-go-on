import {formDraft,formSubmission,mountPreparationForm,renderMaterials,materialText} from './preparation-form.mjs';
import {mountImageEditor} from './image-editor.mjs';
import {moveItem,orderGrip,mountReordering} from './reorder.mjs';

export function mountProjectData(root,{kind,value,cached,remember=()=>{},sources=[],graph,save,saveSource,upload,imageUrl,locate,t,esc,icon}){
  let draft=structuredClone(cached||value||{revision:0,...(kind==='board'?{deadline:'',conditions:''}:{sections:[]})}),dirty=!!cached,busy=false,error='',editing=null,expanded=null;
  const message=()=>error?`<p role="alert">${esc(error)}</p>`:'';
  const actions=()=>`<footer>${dirty?`<button type="button" class="primary" data-data-save ${busy?'disabled':''}>${t('변경 저장')}</button>`:''}${message()}</footer>`;
  const node=id=>graph.nodes.find(n=>n.id===id&&!n.temporary);
  function render(){
    if(kind==='materials'){
      root.innerHTML=`<section class="source-library"><header><h2>${t('자료')}</h2><button type="button" class="text" data-source-new>${icon('plus')} ${t('자료 추가')}</button></header>${message()}<div class="source-library-list">${sources.map((s,i)=>`<article class="source-library-item"><div class="source-library-content">${renderMaterials(s.material,{t,esc,icon})}</div><div class="source-uses">${s.uses.map(use=>`<button type="button" class="text" data-locate="${esc(use.nodeId)}">${esc(use.content||t(use.label))}</button>`).join('')}</div><button type="button" class="text" data-source-edit="${i}">${icon('edit')} ${t('수정하기')}</button></article>`).join('')||`<p>${t('아직 자료가 없어요.')}</p>`}</div><div data-source-editor></div></section>`;
      if(editing){const host=root.querySelector('[data-source-editor]');host.innerHTML=`<dialog class="source-editor"><header><h3>${t('자료')}</h3><button type="button" class="icon-button" data-source-close aria-label="${t('닫기')}">${icon('close')}</button></header><div data-source-form></div></dialog>`;const dialog=host.querySelector('dialog');dialog.showModal();dialog.addEventListener('cancel',()=>{editing=null;});
        mountPreparationForm(host.querySelector('[data-source-form]'),editing.draft,{t,esc,icon,sourceMode:true,agenda:{role:'evidence'},upload,imageUrl,rendered:loadImages,save:async input=>{const material=input.preparation.materials?.[0];if(!material)throw Error(t('자료를 넣어 주세요.'));const {text='',blocks}=material;const result=await saveSource({sourceId:editing.source?.id,material:{text,blocks},expectedRevision:editing.source?.revision||0});sources=result.resources;editing=null;render();return {answer:{revision:1}};}});
      }loadImages();return;
    }
    root.innerHTML=`<section class="project-data-page"><h2>${t(kind==='board'?'워크보드':'논리 구성')}</h2>${kind==='board'?`<label>${t('마감일')}<input type="date" data-board="deadline" value="${esc(draft.deadline||'')}"></label><label>${t('기타 제약조건')}<textarea data-board="conditions" maxlength="6000" rows="9">${esc(draft.conditions||'')}</textarea></label>`:`<div data-order-list="outline">${draft.sections.map((s,i)=>`<article class="outline-section" data-order-item="${i}"><header>${orderGrip({t,icon})}<input data-section-title="${i}" aria-label="${t('구역 제목')}" maxlength="100" value="${esc(s.title)}"><button type="button" class="icon-button" data-section-remove="${i}" aria-label="${t('빼기')}">${icon('close')}</button></header><div class="outline-nodes" data-order-list="nodes:${i}">${s.nodeIds.map((id,n)=>`<div class="outline-node-row" data-order-item="${n}">${orderGrip({t,icon})}<button type="button" data-locate="${esc(id)}" ${node(id)?'':'disabled'}><small>${esc(t(node(id)?.label||'대상 없음'))}</small><span>${esc(node(id)?.content||t('대상 없음'))}</span></button></div>`).join('')}</div><details ${expanded===i?'open':''}><summary>${t('노드 선택')}</summary><div class="outline-picks">${graph.nodes.filter(n=>!n.temporary&&!['memo','question'].includes(n.kind)).map(n=>`<label><input type="checkbox" data-section-node="${i}" value="${esc(n.id)}" ${s.nodeIds.includes(n.id)?'checked':''}>${esc(n.content)}</label>`).join('')}</div></details></article>`).join('')}</div><button type="button" class="text" data-section-add>${icon('plus')} ${t('구역 추가')}</button>`}<div data-data-actions>${actions()}</div></section>`;
  }
  const changed=()=>{dirty=true;remember(structuredClone(draft));error='';const target=root.querySelector('[data-data-actions]');if(target)target.innerHTML=actions();};
  const loadImages=()=>{for(const img of root.querySelectorAll('img[data-storage-src]:not([src])'))imageUrl(img.dataset.storageSrc).then(url=>{if(img.isConnected)img.src=url;},()=>{img.alt=t('사진을 불러오지 못했어요.');});};
  root.addEventListener('input',e=>{if(e.target.dataset.board){draft[e.target.dataset.board]=e.target.value;changed();}if(e.target.dataset.sectionTitle!==undefined){draft.sections[+e.target.dataset.sectionTitle].title=e.target.value;changed();}});
  root.addEventListener('change',e=>{if(e.target.dataset.sectionNode!==undefined){const s=draft.sections[+e.target.dataset.sectionNode];s.nodeIds=e.target.checked?[...s.nodeIds,e.target.value]:s.nodeIds.filter(id=>id!==e.target.value);expanded=+e.target.dataset.sectionNode;changed();render();}});
  root.addEventListener('click',async e=>{
    const summary=e.target.closest('summary');if(summary){expanded=summary.parentElement.open?null:+summary.closest('[data-order-item]').dataset.orderItem;return;}
    const el=e.target.closest('button');if(!el||busy)return;
    if(el.dataset.locate){locate(el.dataset.locate);return;}
    if(el.hasAttribute('data-source-new')||el.dataset.sourceEdit!==undefined){const source=sources[+el.dataset.sourceEdit],d=formDraft(null,null,{role:'evidence'});if(source){d.materials=[structuredClone(source.material)];d.fields.evidence=materialText(d.materials[0]);}else d.materials=[{text:'',blocks:[]}];editing={source,draft:d};render();return;}
    if(el.hasAttribute('data-source-close')){editing=null;render();return;}
    if(el.dataset.workspaceAction==='image-open'&&kind==='materials'){
      e.stopPropagation();const source=sources.find(s=>s.material.blocks.some(b=>b.file?.path===el.dataset.id)),block=source?.material.blocks.find(b=>b.file?.path===el.dataset.id);if(!block)return;
      mountImageEditor(root,{file:block.file,load:()=>imageUrl(block.file.path),upload,t,esc,icon,apply:async file=>{const material=structuredClone(source.material);material.blocks.find(b=>b.file?.path===block.file.path).file=file;const result=await saveSource({sourceId:source.id,expectedRevision:source.revision,material:{text:material.text||'',blocks:material.blocks}});sources=result.resources;render();}});return;
    }
    if(el.hasAttribute('data-section-add')){draft.sections.push({id:'section:'+crypto.randomUUID(),title:t('새 구역'),nodeIds:[]});changed();render();return;}
    if(el.dataset.sectionRemove!==undefined){draft.sections.splice(+el.dataset.sectionRemove,1);changed();render();return;}
    if(el.hasAttribute('data-data-save')){busy=true;error='';render();try{const {revision,...value}=draft,result=await save({kind,value,expectedRevision:revision});draft=structuredClone(result[kind]);dirty=false;remember(null);}catch(err){error=err.message;}finally{busy=false;render();}}
  });
  mountReordering(root,(list,from,to)=>{const items=list==='outline'?draft.sections:draft.sections[+list.slice(6)]?.nodeIds;if(items&&moveItem(items,from,to)){changed();render();}});
  render();return {dirty:()=>dirty};
}
