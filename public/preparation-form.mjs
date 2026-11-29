import {nodeTitle} from './node-preview.mjs';
import {mountDocumentWriters,focusWriting} from './document-writer.mjs';
import {renderMarkdown} from './markdown-preview.mjs';
import {evidenceType,evidenceMark,kindClass,mountEvidenceTypes} from './evidence.mjs';
import {moveItem,orderGrip,mountReordering} from './reorder.mjs';
import {FORM_SCHEMA,AGENDA_SCHEMA,FORM_TOPOLOGY,isProblemTopology,isSolutionTopology,formItems,AGENDA_ITEMS,PREPARATION_MODES,NODE_TYPES,formPreparationItems,agendaItems,agendaModes,agendaRoles,itemParent} from '../functions/project-types.mjs';
import {mountImageEditor} from './image-editor.mjs';
import {materialPage,materialUrl,parentRole} from '../functions/preparation-graph.mjs';
import {cachedProjectFileUrl} from './image-cache.mjs';
const storageImgAttrs=(path,esc)=>{const cached=cachedProjectFileUrl(path);return `${cached?`src="${esc(cached)}" `:''}data-storage-src="${esc(path)}"`;};

// Every question can take several answers, written one page at a time (‹ 1/2 ›); each page becomes its own node.
// Evidence keeps its optional description, attachment blocks and editable category.
export const MATERIAL_KINDS=[{id:'link',label:'링크',icon:'link'},{id:'quote',label:'인용문',icon:'quote'},{id:'image',label:'이미지',icon:'image'},{id:'file',label:'파일',icon:'file'}];
export const MAX_FILE_BYTES=10*1024*1024;

export const sourceSearchText=source=>[source.material.title,source.material.text,...(source.material.blocks||[]).flatMap(b=>[b.file?.name,b.name,b.url,b.quote,b.source])].filter(Boolean).join(' ').toLocaleLowerCase();
export function sourceTitle(material,t){if(material.title?.trim())return material.title.trim();const first=(material.text||'').split('\n').map(s=>s.trim()).find(Boolean)||'';const plain=first.replace(/^#{1,6}\s+/, '').replace(/[*_`]/g,'').split(/\s*\|/)[0].trim();if(plain)return plain.length>80?plain.slice(0,79)+'…':plain;return material.blocks?.map(b=>b.file?.name||b.name||b.preview?.title||b.url&&materialUrl(b.url)?.hostname||b.quote||b.source).find(Boolean)||t('자료');}
export function sourcePreview(material,{t,esc,icon}){
 const blocks=material.blocks||[],image=blocks.find(b=>b.kind==='image'&&b.file),details=blocks.filter(b=>b!==image).slice(0,2),kind=image?'image':blocks[0]?.kind||'file';
 return `<span class="source-preview-head">${icon(kind==='quote'?'quote':kind)}<strong>${esc(sourceTitle(material,t))}</strong>${evidenceType(material,{t,esc,icon})}</span>${image?`<img class="source-preview-image" ${storageImgAttrs(image.file.path,esc)} alt="${esc(image.file.name)}">`:''}${details.map(detail=>`<span class="source-preview-detail">${esc(detail.file?.name||detail.quote||detail.url||'')}</span>`).join('')}`;
}
export function pickSource(root,sources,{t,esc,icon,rendered=()=>{}},select){
 const dialog=document.createElement('dialog');dialog.className='resource-picker';dialog.setAttribute('aria-label',t('자료에서 가져오기'));dialog.innerHTML=`<header><h3>${t('자료에서 가져오기')}</h3><button type="button" class="icon-button" data-close aria-label="${t('닫기')}">${icon('close')}</button></header><input autofocus type="search" aria-label="${t('자료 찾기')}" placeholder="${t('자료 찾기')}"><div class="resource-options">${sources.map((s,i)=>`<button type="button" data-source="${i}" data-search="${esc(sourceSearchText(s))}">${sourcePreview(s.material,{t,esc,icon})}${icon('plus')}</button>`).join('')}</div><p data-empty ${sources.length?'hidden':''}>${t('가져올 자료가 없어요.')}</p><p role="alert" data-error></p>`;root.append(dialog);dialog.showModal();rendered(dialog);
 dialog.addEventListener('input',()=>{const q=dialog.querySelector('input').value.toLocaleLowerCase();const rows=[...dialog.querySelectorAll('[data-source]')];for(const el of rows)el.hidden=!el.dataset.search.includes(q);dialog.querySelector('[data-empty]').hidden=rows.some(el=>!el.hidden);});
 let busy=false;dialog.addEventListener('click',async event=>{const button=event.target.closest('[data-source]');if(button&&!busy){busy=true;button.disabled=true;try{await select(sources[+button.dataset.source]);if(dialog.isConnected)dialog.close();}catch(err){button.disabled=false;busy=false;dialog.querySelector('[data-error]').textContent=err.message;}}else if(event.target.closest('[data-close]'))dialog.close();});dialog.addEventListener('close',()=>dialog.remove());
}


function blockText(m){
  const note=(m.text||'').trim();
  if(m.kind==='link')return m.url?.trim()?[note,m.url.trim()].filter(Boolean).join('\n'):'';
  if(m.kind==='quote')return m.quote?.trim()?[`“${m.quote.trim()}”`,m.source?.trim()&&`— ${m.source.trim()}`].filter(Boolean).join('\n'):'';
  if(m.kind==='file')return m.file?`[파일] ${m.file.name}`:'';
  if(m.kind==='image')return m.file?`[이미지] ${m.file.name}`:'';
  return note;
}
const blockMeta=m=>({kind:m.kind,...(m.name?{name:m.name}:{}),...(m.text?.trim()?{text:m.text.trim()}:{}),...(m.kind==='link'?{url:m.url.trim(),...(m.preview&&m.preview.url===m.url.trim()?{preview:{...m.preview}}:{})}:{}),...(m.kind==='quote'?{quote:m.quote.trim(),...(m.source?.trim()?{source:m.source.trim()}:{})}:{}),...(['file','image'].includes(m.kind)?{file:{path:m.file.path,name:m.file.name,size:m.file.size,type:m.file.type||''}}:{})});
// The text an evidence page leaves in the answer (and on its node); the typed page travels beside it in preparation.materials.
export const materialText=page=>[page?.usage?.trim(),page?.text?.trim(),...(page?.blocks||[]).map(blockText)].filter(Boolean).join('\n');
const sizeLabel=bytes=>bytes>=1048576?`${(bytes/1048576).toFixed(1)}MB`:`${Math.max(1,Math.round(bytes/1024))}KB`;
// How a saved block reads on a node panel or a record: a real link, a quote with its source, or a file to download.
export function renderMaterial(m,{t,esc,icon,nodeId='',index=''}){
  const note=m.text?`<p class="material-note">${esc(m.text)}</p>`:'';
  if(m.kind==='link'&&materialUrl(m.url)){const url=materialUrl(m.url);return `<div class="material-view"><a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer" class="material-link-card" title="${esc(m.url)}">${icon('link')}<span><strong>${esc(m.name||m.preview?.title||url.hostname)}</strong>${m.name||m.preview?.title?`<small>${esc(m.preview?.site||url.hostname)}</small>`:''}${m.preview?.description?`<small class="material-link-desc">${esc(m.preview.description)}</small>`:''}</span>${icon('next')}</a>${note}</div>`;}
  if(m.kind==='quote')return `<div class="material-view"><blockquote><p>${esc(m.quote)}</p>${m.source?`<cite>${esc(m.source)}</cite>`:''}</blockquote></div>`;
  // An image shows itself (loaded through the storage rules after render) and opens larger on click.
  if(m.kind==='image'&&m.file)return `<figure class="material-image"><button type="button" data-workspace-action="image-open" data-node="${esc(nodeId)}" data-index="${index}" data-id="${esc(m.file.path)}" data-tab="${esc(m.file.name)}" aria-label="${esc(t('{name} 크게 보기',{name:m.file.name}))}"><img ${storageImgAttrs(m.file.path,esc)} alt="${esc(m.file.name)}"></button><figcaption>${esc(m.file.name)}</figcaption></figure>`;
  if(m.kind==='file'&&m.file)return `<div class="material-view">${icon('file')}<div><button type="button" class="material-download" data-workspace-action="material-download" data-id="${esc(m.file.path)}" data-tab="${esc(m.file.name)}">${esc(m.file.name)} <small>${sizeLabel(m.file.size)}</small></button></div></div>`;
  // A text block may be a Markdown table an AI attached (2026-11-20); it is drawn as Markdown.
  return `<div class="material-view markdown-body">${renderMarkdown(m.text||'')}</div>`;
}
export function renderMaterials(entry,options){
  const page=materialPage(entry);if(!page)return '';const {t,esc,icon,nodeId='',editable=false}=options;
  const tools=index=>{const m=page.blocks[index],image=m.kind==='image';return `<div class="material-entry-tools">${orderGrip(options)}<button type="button" class="icon-button" data-workspace-action="${image?'image-open':'material-edit'}" ${image?`data-node="${esc(nodeId)}" data-id="${esc(m.file.path)}" data-tab="${esc(m.file.name)}"`:`data-id="${esc(nodeId)}"`} data-index="${index}" aria-label="${t(image?'사진 편집':m.kind==='file'?'파일 수정':'자료 수정')}" title="${t(image?'사진 편집':m.kind==='file'?'이름 바꾸기':'수정')}">${icon('edit')}</button><button type="button" class="icon-button" data-workspace-action="material-remove" data-id="${esc(nodeId)}" data-index="${index}" aria-label="${t('자료 빼기')}" title="${t('빼기')}">${icon('trash')}</button></div>`;};
  const table=/^\s*(\*\*[^\n]*\*\*\s*\n\s*)?\|/.test(page.text||'');
  return `${page.text?`<div class="material-desc markdown-body">${renderMarkdown(page.text)}</div>`:''}<div class="material-stack" ${editable?`data-order-list="map:${esc(nodeId)}"`:''}>${page.blocks.map((m,index)=>`<div class="material-entry" data-order-item="${index}">${editable?tools(index):''}${renderMaterial(m,{...options,index})}</div>`).join('')}</div>${editable?`<div class="block-adds inspector-material-adds">${MATERIAL_KINDS.map(k=>`<button type="button" class="block-add" data-workspace-action="material-add" data-id="${esc(nodeId)}" data-kind="${k.id}">${icon('plus')} ${t(k.label)}</button>`).join('')}</div>`:''}`;
}
// Only the description is prose. Attachments are drawn separately instead of inflating the card with full URLs.
export const nodeDescription=node=>node.material&&node.originalContent===undefined?materialPage(node.material)?.text||'':node.content;
export function renderNodeAssets(node,{t,esc,icon,compact=false}){
 if(node.temporary||node.removed)return '';
 const assets=blocks=>blocks.length?`<span class="node-assets">${blocks.slice(0,compact?2:blocks.length).map((m,index)=>{
  if(m.kind==='image'&&m.file)return `<span class="node-asset-image"><img data-workspace-action="image-open" data-node="${esc(node.id)}" data-index="${index}" data-id="${esc(m.file.path)}" data-tab="${esc(m.file.name)}" ${storageImgAttrs(m.file.path,esc)} alt="${esc(m.file.name)}" draggable="false"></span>`;
  if(m.kind==='link'&&materialUrl(m.url)){const url=materialUrl(m.url);return `<span class="node-asset-link" title="${esc(m.url)}">${icon('link')}<span><b>${esc(m.name||m.preview?.title||url.hostname)}</b></span></span>`;}
  if(m.kind==='quote')return `<span class="node-asset-quote">${esc(m.quote)}${m.source?`<small>${esc(m.source)}</small>`:''}</span>`;
  return m.file?`<span class="node-asset-file">${icon('file')}<span>${esc(m.file.name)}</span></span>`:'';
 }).join('')}${compact&&blocks.length>2?`<small class="node-material-count">${t('자료 {n}개',{n:blocks.length})}</small>`:''}</span>`:'';
 const own=assets(materialPage(node.material)?.blocks||[]),all=node.evidence||[],evidence=compact?all.slice(0,1):all;
 return own+(evidence.length?`<span class="node-supports"><span class="node-supports-label">${t('관련 자료')}</span>${evidence.map(e=>`<span class="node-support-item${kindClass(e.material)}">${e.usage||e.material.text?`<span class="node-support-title">${esc(e.usage||e.material.text)}</span>`:''}${evidenceType(e.material,{t,esc,icon})}${assets(e.material.blocks||[])}</span>`).join('')}${compact&&all.length>1?`<small class="node-material-count">${t('관련 자료 {n}개',{n:all.length})}</small>`:''}</span>`:'');
}
export function renderNodeDocument(node,{t,esc}){const text=nodeDescription(node);return text?`<section class="inspector-section node-document"><h4>${t('내용')}</h4><article class="markdown-body" data-content-text>${renderMarkdown(text)}</article></section>`:'';}
// Attachments stay separate from the full source document in the inspector.
export function renderNodeContent(node,options){
  if(node.evidence?.length)return node.evidence.map(e=>`<article class="node-evidence${kindClass(e.material)}"${options.editableEvidence?` data-evidence-card="${options.esc(e.id)}"`:''}><header>${evidenceMark(e.material,options.icon)}<strong>${options.esc(e.usage||sourceTitle(e.material,options.t))}</strong>${evidenceType(e.material,{...options,...(options.editableEvidence?{key:e.id}:{})})}${options.editableEvidence?`<div class="evidence-tools"><button type="button" class="icon-button" data-workspace-action="source-edit" data-id="${options.esc(node.id)}" data-source="${options.esc(e.id)}" aria-label="${options.t('관련 자료 수정')}">${options.icon('edit')}</button><button type="button" class="icon-button" data-workspace-action="source-detach" data-id="${options.esc(node.id)}" data-source="${options.esc(e.id)}" aria-label="${options.t('이 노드에서 빼기')}">${options.icon('trash')}</button></div>`:''}</header>${renderMaterials({...e.material,text:e.usage&&e.usage!==e.material.text?e.material.text:''},{...options,nodeId:node.id,editable:false})}</article>`).join('');
  const page=materialPage(node.material);if(!page)return '';
  return renderMaterials({blocks:page.blocks},{...options,nodeId:node.id});
}
// Canvas cards are already buttons: thumbnails contain no nested controls and reserve their space before loading.
export const nodeText=node=>node.material&&node.originalContent===undefined?materialText(materialPage(node.material)):node.content;

const pagesOf=(d,id)=>id==='evidence'?d.materials:[d.fields[id]||'',...(d.extras[id]||[])];
// The earlier answer a page continues (a page index of the question before it), only when that question has two or more
// answers: the one picked on this page, else the page with the same number (or the last one).
function pageParent(d,role,k){
  if(isProblemTopology(d.topology))return undefined;
  const before=parentRole(role),answered=before?pagesOf(d,before).map((text,i)=>typeof text==='string'&&text.trim()?i:-1).filter(i=>i>=0):[];
  if(answered.length<2)return undefined;const picked=d.parents?.[role]?.[k];
  return answered.includes(picked)?picked:answered.includes(k)?k:answered.at(-1);
}
function syncEvidence(d){if(d.fields&&Object.hasOwn(d.fields,'evidence')&&d.materials?.length)d.fields.evidence=d.materials.map(materialText).filter(Boolean).join('\n\n');}

// What the member wrote behind a confirmed summary, by answer (role:page) (D225).
const originalsOf=prep=>{const seen={},out={};prep.spans.forEach((span,i)=>{const k=seen[span.label]=(seen[span.label]??-1)+1;if(prep.originals[i])out[`${span.label}:${k}`]=prep.originals[i];});return out;};
export function formDraft(answer,cached,agenda){
  const schema=agenda?AGENDA_SCHEMA:FORM_SCHEMA,topology=answer?.preparation?.topology||(!answer?.preparation?(agenda?.topology||(!agenda?FORM_TOPOLOGY:undefined)):undefined),items=agenda?agendaItems(agenda):formItems(topology);
  const prep=answer?.preparation,texts=id=>prep?.spans?.filter(span=>span.label===id).map(span=>answer.content.slice(span.start,span.end))||[];
  const fields=Object.fromEntries(items.map(item=>[item.id,item.id==='evidence'?texts(item.id).join('\n'):texts(item.id)[0]||'']));
  const extras=Object.fromEntries(items.filter(item=>item.id!=='evidence').map(item=>[item.id,texts(item.id).slice(1)]));
  const parents=Object.fromEntries(items.map(item=>[item.id,prep?.spans?.filter(span=>span.label===item.id).map(span=>span.parent)||[]]).filter(([,list])=>list.some(p=>p!==undefined)));
  // Evidence written before pages existed becomes 메모 pages; nothing is dropped.
  const materials=prep?.materials?prep.materials.map(entry=>{const page=materialPage(entry);return {...page,text:page.text||'',blocks:page.blocks.map(m=>({...m,...(m.file?{file:{...m.file}}:{})}))};}):texts('evidence').map(text=>({text,blocks:[]}));
  const base={schema,...(prep?.topology?{topology:prep.topology}:!prep&&agenda?.topology?{topology:agenda.topology}:!prep&&!agenda?{topology:FORM_TOPOLOGY}:{}),raw:answer?.content||'',revision:answer?.revision||0,stage:prep?.stage==='ready'?'ready':'write',fields,extras,parents,nodeRefs:Object.fromEntries(items.map(item=>[item.id,prep?.spans?.filter(s=>s.label===item.id).map(s=>s.referenceId)||[]])),materials,busy:false,...(agenda?{roles:agendaRoles(agenda)}:{}),...(prep?.links?{links:[...prep.links]}:{}),...(prep?.method?{method:structuredClone(prep.method),methodChoice:'mindmap'}:{}),...(prep?.originals?{originals:originalsOf(prep)}:{})};
  // A rebuttal answer starts from the node's current text, so keeping it is no work and a revision is an edit (D213).
  const rebutRole=agenda?.rebuts&&agendaRoles(agenda).find(r=>r!=='evidence');if(!answer&&rebutRole&&agenda.source&&!base.fields[rebutRole]?.trim())base.fields[rebutRole]=agenda.source;
  syncEvidence(base);
  if(cached?.schema===schema&&cached.revision===base.revision&&['write','ready'].includes(cached.stage)&&items.every(item=>typeof cached.fields?.[item.id]==='string'&&cached.fields[item.id].length<=4000)){
    const materials=Array.isArray(cached.materials)?cached.materials.map(entry=>{const page=materialPage(entry);return {...page,text:page.text||'',blocks:page.blocks.filter(m=>!m.uploading)};}):base.materials;
    const draft={...base,...cached,extras:{...base.extras,...cached.extras},materials,busy:false};if(!prep&&!cached.topology&&Object.hasOwn(cached.fields,'importance'))delete draft.topology;delete draft.page;syncEvidence(draft);return draft;
  }
  return base;
}
export function formSubmission(draft){
  if(draft.topology)for(const page of draft.materials||[])if(!page.id&&!page.sourceId)page.id='source:'+crypto.randomUUID();
  let raw='';const spans=[],materials=[],originals=[];
  const order=draft.schema===AGENDA_SCHEMA?(draft.roles?.length?[...new Set([...draft.roles,'evidence'])].map(role=>AGENDA_ITEMS.find(item=>item.id===role)).filter(Boolean):AGENDA_ITEMS):formItems(draft.topology);
  for(const item of order){
    const pages=item.id==='evidence'&&draft.materials?.some(page=>materialText(page))?draft.materials.map(page=>({...page,blocks:(page.blocks||[]).filter(b=>!b.uploading)})).map(page=>[materialText(page),page]):[draft.fields[item.id]||'',...(draft.extras?.[item.id]||[])].map(text=>[text]);
    for(const [k,[text,page]] of pages.entries()){if(!text.trim())continue;raw+=(raw?'\n\n':'')+item.label+'\n';const start=raw.length;raw+=text;originals.push(page?null:draft.originals?.[`${item.id}:${k}`]??null);const parent=page?undefined:pageParent(draft,item.id,k),answered=parent===undefined?[]:pagesOf(draft,parentRole(item.id)).map((t,i)=>t.trim()?i:-1).filter(i=>i>=0);spans.push({label:item.id,start,end:raw.length,...(draft.nodeRefs?.[item.id]?.[k]?{referenceId:draft.nodeRefs[item.id][k]}:{}),...(parent===undefined?{}:{parent:answered.indexOf(parent)})});if(page)materials.push({...(page.target?{target:{role:page.target.role,index:pagesOf(draft,page.target.role).slice(0,page.target.index).filter(text=>text.trim()).length}}:{}),...(page.text?.trim()?{text:page.text.trim()}:{}),...(page.usage!==undefined?{usage:page.usage.trim()}:{}),...(page.category?{category:{...page.category}}:{}),blocks:page.sourceId?structuredClone(page.blocks):page.blocks.filter(b=>blockText(b)).map(blockMeta)});}
  }
  const nonempty=(draft.materials||[]).filter(materialText);materials.forEach((m,i)=>{for(const k of ['id','sourceId'])if(nonempty[i]?.[k])m[k]=nonempty[i][k];});
  return {answer:raw,expectedRevision:draft.revision,preparation:{schema:draft.schema,...(draft.topology?{topology:draft.topology}:{}),stage:draft.stage,statement:draft.fields.problem||Object.values(draft.fields).find(text=>text.trim())||'',reason:'',spans,...(materials.length?{materials}:{}),...(draft.schema===AGENDA_SCHEMA&&draft.links?.length?{links:draft.links}:{}),...(originals.some(Boolean)?{originals}:{})}};
}
// footer:false hides this form's own buttons when several agenda forms share one 준비 마치기; the returned controller drives them.
export function mountPreparationForm(root,d,{t,icon,esc,save,addAnother,remember=()=>{},requirements,canEditScope,agenda,links,preview,upload,imageUrl,resources=[],reusableNodes=[],sourceMode=false,targets:fixedTargets,linkPreview,footer=true,rendered=()=>{},classify,categoryChange,summarize,needsSummary}){
  const items=agenda?agendaItems(agenda):formItems(d.topology),modes=agenda?{...agendaModes(agenda),evidence:agendaRoles(agenda).includes('evidence')?'required':'optional'}:formPreparationItems(requirements,d.topology),missing=()=>items.filter(item=>{if(modes[item.id]!=='required')return false;if(!pagesOf(d,item.id).some(page=>item.id==='evidence'?materialText(page):page?.trim()))return true;
    // Same rule as the server: each answered parent (기술) needs its own required child (기술로 얻는 것).
    const parent=agenda&&itemParent(item.id,items.map(i=>i.id)),answered=parent?pagesOf(d,parent).map((text,i)=>text.trim()?i:-1).filter(i=>i>=0):[];
    return answered.some(i=>!pagesOf(d,item.id).some((text,k)=>text.trim()&&(pageParent(d,item.id,k)??answered[0])===i));});let invalid=false,error='',activeMaterial=0;
  d.extras??={};for(const item of items)if(item.id!=='evidence')d.extras[item.id]??=[];d.materials??=[];const pageAt={};
  // 해결법 구체화 is built as cards around the solution, not asked question by question: an optional item shows once someone adds it.
  // A link's public title and description come from the server once typing stops; a changed address drops the old one.
  const loading=new WeakSet(),linkLine=m=>loading.has(m)?t('링크 정보를 불러오는 중이에요.'):m.preview&&m.preview.url===m.url?.trim()?esc([m.preview.title,m.preview.site].filter(Boolean).join(', ')||m.preview.description):'';
  const previewTimers=new WeakMap();
  const fetchPreview=(m,i)=>{clearTimeout(previewTimers.get(m));const url=m.url?.trim();if(m.preview&&m.preview.url!==url)delete m.preview;if(!linkPreview||!url||!materialUrl(url)||m.preview?.url===url){loading.delete(m);return;}
    previewTimers.set(m,setTimeout(async()=>{loading.add(m);const slot=()=>root.querySelector?.(`[data-link-preview="${i}"]`);if(slot())slot().innerHTML=linkLine(m);let preview=null;try{preview=await linkPreview(url);}catch{}loading.delete(m);
      if(m.url?.trim()===url){if(preview)m.preview=preview;changed();categoryControls?.refresh();}if(slot())slot().innerHTML=linkLine(m);},700));};
  const rebutting=!!agenda?.rebuts;
  const elaborating=isSolutionTopology(d.topology)&&!sourceMode,opened=elaborating?(d.opened instanceof Set?d.opened:(d.opened=new Set(agenda?.roles?.includes('mechanism')?['mechanism']:[]))):new Set();
  const visible=role=>{const pages=pagesOf(d,role);return pages.length>1||!!pages[0]?.trim()||opened.has(role)||modes[role]==='required';};
  const info=text=>`<p class="first-info">${icon('info')}<span>${esc(text)}</span></p>`;let choosing=null;
  const badLink=()=>d.materials.some(page=>page.blocks?.some(m=>m.kind==='link'&&m.url?.trim()&&!materialUrl(m.url.trim())));
  const current=id=>Math.min(pageAt[id]||0,Math.max(0,pagesOf(d,id).length-1));
  const chosen=()=>choosing??d.links??links?.suggested.map(o=>o.id)??[];
  // After 준비 마치기 the answer shows as nodes on the map; the nodes it attaches to can be changed by clicking them there.
  const nodesView=()=>{
    if(rebutting)return `<section class="rebuttal-proposals"><h3>${t('수정 제안')}</h3><ol>${items.filter(item=>item.id!=='evidence').flatMap(item=>pagesOf(d,item.id).map((text,i)=>`<li><article class="markdown-body" data-content-text>${renderMarkdown(text)}</article>${d.materials.filter(page=>(page.target?.role||items.find(x=>x.id!=='evidence')?.id)===item.id&&(page.target?.index||0)===i).map(page=>renderMaterials(page,{t,esc,icon})).join('')}</li>`)).join('')}</ol></section>`;
    if(!preview)return '';
    const ask=links&&(links.options.length||links.suggested.length);
    return `<section class="preparation-nodes"><h3>${t('맵에 이렇게 들어가요')}</h3>${ask?(choosing?`<p>${t('이을 노드를 맵에서 눌러 고르세요. 여러 개 골라도 돼요.')}</p>`:`<p>${t(chosen().length?'이 결정이 해당 노드와 연결되는 것이 맞나요?':'아직 이어질 노드가 정해지지 않았어요.')}</p>`):''}<div class="preparation-preview" data-preparation-preview></div>${ask?`<div class="preparation-link-actions">${choosing?`<button type="button" data-preparation-action="links-cancel">${t('취소')}</button><button type="button" class="primary" data-preparation-action="links-save" ${choosing.length?'':'disabled'}>${t('이 노드로 잇기')}</button>`:links.options.length?`<button type="button" data-preparation-action="links-edit">${t(chosen().length?'다른 노드로 바꾸기':'이을 노드 고르기')}</button>`:''}</div>`:''}</section>`;
  };
  // The preview follows the choice being made; choosing exactly the suggested nodes is no override, as when it is saved.
  const override=ids=>ids?.length&&ids.join()!==(links?.suggested||[]).map(o=>o.id).join()?ids:undefined;
  const showPreview=()=>{if(d.stage==='ready'&&!rebutting)preview?.(root.querySelector('[data-preparation-preview]'),formSubmission({...d,links:choosing?override(choosing):d.links}),{choosing:!!choosing,chosen:chosen()});};
  // Pages sit at the top right of the question: ‹ 1/2 › to move, + for another answer, the bin to drop this one.
  const pager=(item,count,index)=>rebutting&&count===1?`<button type="button" class="text rebuttal-add" data-preparation-action="page-add" data-role="${item.id}">${icon('plus')} ${t('다른 제안 추가')}</button>`:isProblemTopology(d.topology)&&item.id==='problem'?'':`<div class="answer-pager" role="group" aria-label="${rebutting?t('수정 제안'):t('{label} 답',{label:t(item.label)})}"><button type="button" class="icon-button" data-preparation-action="page-prev" data-role="${item.id}" aria-label="${t('이전 답')}" title="${t('이전 답')}" ${index?'':'disabled'}>‹</button><span aria-live="polite">${index+1} / ${count}</span><button type="button" class="icon-button" data-preparation-action="page-next" data-role="${item.id}" aria-label="${t('다음 답')}" title="${t('다음 답')}" ${index<count-1?'':'disabled'}>›</button><button type="button" class="icon-button" data-preparation-action="page-add" data-role="${item.id}" aria-label="${t('답 하나 더')}" title="${t('답 하나 더')}">${icon('plus')}</button>${count>1?`<button type="button" class="icon-button" data-preparation-action="page-remove" data-role="${item.id}" aria-label="${t('이 답 지우기')}" title="${t('이 답 지우기')}">${icon('trash')}</button>`:''}</div>`;
  const evidencePage=(page,pageIndex=activeMaterial)=>{
    const usage=page.usage!==undefined?`<label class="evidence-usage"><span>${t('설명 (선택)')}</span><textarea data-page-field="usage" rows="2" maxlength="2000" placeholder="${t('설명을 덧붙일 수 있어요.')}">${esc(page.usage)}</textarea></label>`:'';
    if(page.sourceId)return usage+`<div class="reused-material">${renderMaterials(page,{t,esc,icon})}</div>`;
    const input=(m,i,field,label,type='text')=>type==='area'?`<textarea data-block-field="${field}" data-index="${i}" maxlength="4000" aria-label="${t(label)}" placeholder="${t(label)}">${esc(m[field]||'')}</textarea>`:`<input type="${type}" data-block-field="${field}" data-index="${i}" maxlength="${field==='source'?500:2000}" aria-label="${t(label)}" value="${esc(m[field]||'')}" placeholder="${type==='url'?'https://':t(label)}">`;
    const body=(m,i)=>m.kind==='image'&&m.file?.path?`<button type="button" class="block-image" data-preparation-action="image-edit" data-index="${i}" aria-label="${esc(t('{name} 크게 보기',{name:m.file.name}))}"><img ${storageImgAttrs(m.file.path,esc)} alt="${esc(m.file.name)}"><span>${esc(m.file.name)} <small>${sizeLabel(m.file.size)}</small></span></button>`:m.kind==='link'?`<div class="block-stack">${input(m,i,'url','링크 주소','url')}<span class="link-preview" data-link-preview="${i}" aria-live="polite">${linkLine(m)}</span></div>`:m.kind==='quote'?`<div class="block-stack">${input(m,i,'quote','인용문','area')}${input(m,i,'source','출처 (선택)')}</div>`:m.uploading?`<span class="block-file is-uploading" aria-busy="true">${esc(m.file?.name||'')}</span>`:`<span class="block-file">${esc(m.file?.name||'')} <small>${m.file?sizeLabel(m.file.size):''}</small></span>`;
    const blocks=page.blocks.map((m,i)=>`<div class="material-block kind-${m.kind}" data-order-item="${i}">${orderGrip({t,icon})}<span class="block-icon" aria-hidden="true">${icon(MATERIAL_KINDS.find(k=>k.id===m.kind)?.icon||'file')}</span>${body(m,i)}<button type="button" class="icon-button" data-preparation-action="block-remove" data-index="${i}" aria-label="${t('이 {label} 지우기',{label:t(MATERIAL_KINDS.find(k=>k.id===m.kind)?.label||'')})}" title="${t('지우기')}">${icon('trash')}</button></div>`).join('');
    // 파일 opens the file picker at once, so no empty file block is ever shown.
    const adds=`<div class="block-adds"><button type="button" class="block-add" data-preparation-action="block-add" data-kind="link">${icon('plus')} ${t('링크')}</button><button type="button" class="block-add" data-preparation-action="block-add" data-kind="quote">${icon('plus')} ${t('인용문')}</button><label class="block-add">${icon('plus')} ${t('이미지')}<input type="file" accept="image/*" class="file-input" data-add-file="image" aria-label="${t('이미지 (10MB까지)')}"></label><label class="block-add">${icon('plus')} ${t('파일')}<input type="file" class="file-input" data-add-file="file" aria-label="${t('파일 (10MB까지)')}"></label></div>`;
    return `${adds}${blocks?`<div class="material-blocks" data-order-list="blocks:${pageIndex}">${blocks}</div>`:''}${usage||`<textarea class="material-description" data-page-field="text" maxlength="2000" aria-label="${t('자료 설명 (선택)')}" placeholder="${t('설명 (선택)')}">${esc(page.text||'')}</textarea>`}`;
  };
  // A new required item can make a previously ready answer incomplete without deleting its saved values.
  if(d.stage==='ready'&&missing().length)d.stage='write';
  // When the question before has two or more answers, this page says which one it continues; with one answer there is nothing to pick.
  const parentPicker=item=>{
    const before=parentRole(item.id),beforeItem=items.find(i=>i.id===before),k=current(item.id),picked=pageParent(d,item.id,k);if(!beforeItem||picked===undefined)return '';
    const answered=pagesOf(d,before).map((text,i)=>({text,i})).filter(p=>p.text.trim());
    return `<div class="answer-parent" role="radiogroup" aria-label="${t('이어지는 {label}',{label:t(beforeItem.label)})}"><span class="answer-parent-label">${icon(NODE_TYPES.nodes[before]?.icon||'problem')} ${t(beforeItem.label)}</span>${answered.map((p,n)=>`<button type="button" role="radio" aria-checked="${p.i===picked}" data-preparation-action="page-parent" data-role="${item.id}" data-parent="${p.i}"><b>${n+1}</b><span>${esc(p.text.replace(/\s+/g,' ').trim().slice(0,24))}</span></button>`).join('')}</div>`;
  };
  let writers=null;
  // 요약 확인 (D225): before an answer becomes a node, the member sees it as a short node text and confirms or rewrites it.
  // What they wrote stays as the original; 수정하기 brings it back to edit.
  let confirming=null;
  const setPage=(role,k,text)=>{if(k)d.extras[role][k-1]=text;else d.fields[role]=text;};
  const summaryCards=()=>confirming.map((c,i)=>{const node=NODE_TYPES.nodes[c.role];return `<article class="element-card is-present" style="--head:${node?.colors.head||'#eef0f3'};--ink:${node?.colors.ink||'#3d475b'}"><header><i>${icon(node?.icon||'info')}</i><strong>${t(node?.label||c.role)}</strong></header><textarea data-summary-text="${i}" rows="2" maxlength="1000" aria-label="${t('{label} 노드 글',{label:t(node?.label||c.role)})}">${esc(c.summary)}</textarea><details class="summary-original"><summary>${t('내가 쓴 원문')}</summary><textarea data-summary-original="${i}" rows="3" maxlength="4000" aria-label="${t('내가 쓴 원문')}">${esc(c.original)}</textarea><button type="button" class="text" data-summary="again" data-index="${i}">${icon('refresh')} ${t('다시 요약')}</button></details></article>`;}).join('');
  function renderConfirm(){root.innerHTML=`<section class="summary-confirm"><header><h2>${t('맵에 들어갈 노드를 확인해 주세요')}</h2><p>${t('쓴 글을 노드 글로 정리했어요. 맞으면 그대로 두고, 다르면 고쳐 주세요. 쓴 글은 원문으로 남아요.')}</p></header>${error?`<p class="form-error" role="alert">${esc(error)}</p>`:''}<div class="summary-cards">${summaryCards()}</div><footer><button type="button" data-summary="back">${t('답 고치기')}</button><button type="button" class="primary" data-summary="confirm">${t('맞아요, 준비 마치기')} ${icon('check')}</button></footer></section>`;for(const a of root.querySelectorAll('textarea[data-summary-text]')){a.style.height='auto';a.style.height=a.scrollHeight+'px';}}
  function render(){
    writers?.dispose();if(confirming){renderConfirm();return;}
    const ready=d.stage==='ready';

    const editor=(item,bad)=>{
      const pages=pagesOf(d,item.id),index=current(item.id);
      const candidates=reusableNodes.filter(n=>n.role===item.id&&(['technology','flow'].includes(item.id)||item.id==='effect'&&d.topology==='solution-details-v2')),ref=d.nodeRefs?.[item.id]?.[index];
      const reuse=candidates.length?`<select data-node-reference="${item.id}" data-index="${index}" aria-label="${t('기존 노드 가져오기')}"><option value="">${t('새로 작성')}</option>${candidates.map(n=>`<option value="${esc(n.id)}" ${ref===n.id?'selected':''}>${esc(n.content)}</option>`).join('')}</select>`:'';
      const body=item.id==='evidence'?`<div class="material-page">${evidencePage(pages[index])}</div>`:`<textarea id="preparation-${item.id}" data-preparation-field="${item.id}" data-index="${index}" ${ref?'readonly':''} ${rebutting?`placeholder="${esc(t('수정할 내용을 적어 주세요.'))}"`:""} maxlength="4000" ${modes[item.id]==='required'?'required':''} aria-describedby="preparation-${item.id}-hint${bad?' preparation-'+item.id+'-error':''}" ${bad?'aria-invalid="true"':''}>${esc(pages[index]||'')}</textarea>`;
      return reuse+body;
    };
    const evidence=(role,index)=>{

      const defaultRole=items.find(i=>i.id!=='evidence')?.id||'evidence';
      const pages=d.materials.map((page,i)=>({page,i})).filter(({page})=>(page.target?.role||defaultRole)===role&&(page.target?.index||0)===index);
    return `<section class="question-evidence${pages.length?' has-evidence':''}" data-order-list="evidence:${role}:${index}">${pages.map(({page,i})=>`<details class="question-evidence-page${kindClass(page)}" data-evidence-card="${i}" data-material-index="${i}" data-order-item="${i}" ${i===activeMaterial?'open':''}><summary class="evidence-page-heading">${orderGrip({t,icon})}${evidenceMark(page,icon)}<span>${esc(page.usage||sourceTitle(page,t))}</span>${evidenceType(page,{t,esc,icon,key:String(i)})}<button type="button" class="icon-button" data-preparation-action="evidence-remove" aria-label="${t('관련 자료 지우기')}">${icon('trash')}</button></summary>${evidencePage(page,i)}</details>`).join('')}<div class="evidence-add-actions"><button type="button" class="text" data-preparation-action="evidence-add" data-role="${role}" data-answer-index="${index}">${icon('plus')} ${t('관련 자료 추가')}</button>${resources.length?`<button type="button" class="text" data-preparation-action="evidence-reuse" data-role="${role}" data-answer-index="${index}">${icon('file')} ${t('자료실에서 가져오기')}</button>`:''}</div>${invalid&&modes.evidence==='required'&&!d.materials.some(materialText)?info(t('관련 자료를 하나 이상 붙여 주세요.')):''}</section>`;
    };
    const card=(role,i,inner='')=>{
      const item=items.find(x=>x.id===role),look=NODE_TYPES.nodes[role],bad=invalid&&missing().some(m=>m.id===role),ref=d.nodeRefs?.[role]?.[i];
      const candidates=reusableNodes.filter(n=>n.role===role&&(['technology','flow'].includes(role)||role==='effect'&&d.topology==='solution-details-v2'));
      const reuse=candidates.length?`<select data-node-reference="${role}" data-index="${i}" aria-label="${t('기존 노드 가져오기')}"><option value="">${t('새로 작성')}</option>${candidates.map(n=>`<option value="${esc(n.id)}" ${ref===n.id?'selected':''}>${esc(n.content)}</option>`).join('')}</select>`:'';
      // A required card that grows from another (기술 → 기술로 얻는 것) stays while it is the only one under its own parent.
      const parent=itemParent(role,items.map(x=>x.id)),under=j=>{const picked=d.parents?.[role]?.[j];return picked!==undefined&&picked<pagesOf(d,parent).length?picked:pageParent(d,role,j)??0;};
      const removable=modes[role]!=='required'||(parent?pagesOf(d,role).some((_,k)=>k!==i&&under(k)===under(i)):pagesOf(d,role).length>1);
      return `<article class="elab-card role-${role}${bad&&!pagesOf(d,role)[i]?.trim()?' needs-input':''}"><header><span class="elab-mark" aria-hidden="true">${icon(look?.icon||'solution')}</span><strong>${t(item.label)}</strong>${modes[role]==='required'?`<small class="elab-required">${t('필수')}</small>`:''}${removable?`<button type="button" class="icon-button" data-preparation-action="page-remove" data-role="${role}" data-answer-index="${i}" aria-label="${t('이 {label} 지우기',{label:t(item.label)})}" title="${t('지우기')}">${icon('trash')}</button>`:''}</header>${['mechanism','effect'].includes(role)?`<p class="elab-question">${esc(item.prompt?t(item.prompt.text,item.prompt.values):t(item.question))}</p>`:''}${reuse}<textarea data-preparation-field="${role}" data-index="${i}" ${ref?'readonly':''} maxlength="4000" rows="2" placeholder="${['mechanism','effect'].includes(role)?'':esc(item.prompt?t(item.prompt.text,item.prompt.values):t(item.question))}" aria-label="${esc(t(item.label))}">${esc(pagesOf(d,role)[i]||'')}</textarea>${bad&&!pagesOf(d,role)[i]?.trim()?info(t('필수 항목을 입력해 주세요.')):''}${evidence(role,i)}${inner}</article>`;
    };
    const elaborationCards=()=>{
      const has=role=>items.some(x=>x.id===role),reasonsOf=k=>has('technologyReason')&&visible('technologyReason')?pagesOf(d,'technologyReason').map((_,j)=>j).filter(j=>{const picked=d.parents?.technologyReason?.[j];return (picked!==undefined&&picked<pagesOf(d,'technology').length?picked:pageParent(d,'technologyReason',j)??0)===k;}):[];
      const techs=has('technology')&&visible('technology')?pagesOf(d,'technology').map((_,k)=>card('technology',k,`${reasonsOf(k).map(j=>card('technologyReason',j)).join('')}${has('technologyReason')?`<button type="button" class="text elab-add-inner" data-preparation-action="elab-add" data-role="technologyReason" data-parent="${k}">${icon('plus')} ${t('이 기술로 얻는 것')}</button>`:''}`)).join(''):'';
      const principle=has('mechanism')&&visible('mechanism')?pagesOf(d,'mechanism').map((_,i)=>card('mechanism',i)).join(''):'';
      const rest=['difference','flow','benefit','effect'].filter(role=>has(role)&&visible(role)).map(role=>pagesOf(d,role).map((_,i)=>card(role,i)).join('')).join('');
      const adds=['mechanism','technology','difference','flow','benefit','effect'].filter(has).map(role=>`<button type="button" data-preparation-action="elab-add" data-role="${role}">${icon('plus')} ${t(items.find(x=>x.id===role).label)}</button>`).join('');
      return `<section class="elab-board"><article class="elab-anchor">${agenda?.context?`<div class="elab-problem"><small>${t('해결할 문제')}</small><p data-content-text>${esc(nodeTitle(agenda.context))}</p></div>`:''}<small>${t('구체화하는 해결법')}</small><strong>${esc(nodeTitle(agenda?.source))}</strong></article><div class="elab-cards">${principle}${techs}${rest}</div><div class="elab-adds">${adds}</div></section>`;
    };
    const field=item=>{const bad=invalid&&missing().some(m=>m.id===item.id),status=PREPARATION_MODES.find(mode=>mode.id===modes[item.id]);return `<section class="preparation-field${bad?' needs-input':''}"><label for="preparation-${item.id}"><span class="preparation-question-text">${rebutting?t('수정 제안'):item.prompt?t(item.prompt.text,item.prompt.values):t(item.question)}</span><small class="preparation-requirement">${icon(status.icon)} ${t(status.label)}</small></label><div class="preparation-subhead"><p id="preparation-${item.id}-hint" class="preparation-hint">${t(rebutting?'현재 내용이 채워져 있어요. 고쳐 적으면 채택될 때 현재 내용을 대신하고, 그대로 두면 유지돼요.':item.prompt?.hint||item.hint||item.reason)}</p>${pager(item,pagesOf(d,item.id).length,current(item.id))}</div><div data-parent-picker="${item.id}">${parentPicker(item)}</div>${editor(item,bad)}${evidence(item.id,current(item.id))}${bad?`<div id="preparation-${item.id}-error">${info(t('필수 항목을 입력해 주세요.'))}</div>`:''}</section>`;};
    const groups=['required','optional'].map(mode=>{const fields=items.filter(item=>item.id!=='evidence'&&modes[item.id]===mode);return fields.length?`<section class="preparation-group mode-${mode}" aria-label="${t(PREPARATION_MODES.find(m=>m.id===mode).label)}">${fields.map(field).join('')}</section>`:'';}).join('');
    const actions=footer?`<footer>${ready?`<button type="button" data-preparation-action="edit">${t('수정하기')}</button>${addAnother&&!elaborating?`<button type="button" class="text" data-preparation-action="another">${icon('plus')} ${t('다른 안 준비하기')}</button>`:''}`:`<button class="primary" type="submit">${t(sourceMode?'저장':'준비 마치기')} ${sourceMode?'':icon('check')}</button>`}</footer>`:'';
    root.innerHTML=`<section class="preparation-form${ready?' is-ready':''}${rebutting?' is-rebuttal':''}">${footer&&!sourceMode&&(!rebutting||ready)?`<header><h2>${t(ready?'준비한 내용':elaborating?'함께 구체화하기':agenda?'내 제안':'내 생각 준비하기')}</h2>${canEditScope?`<button class="text" type="button" data-workspace-action="requirements-edit" aria-label="${t('준비할 내용 바꾸기')}" title="${t('준비할 내용 바꾸기')}">${icon('edit')} ${t('준비할 내용 바꾸기')}</button>`:''}</header>${!ready&&!agenda?`<p class="preparation-intro">${t('다음 회의 전까지 아래 질문에 답해 주세요. 정리되지 않은 생각이어도 괜찮아요.')}</p>${canEditScope?`<p class="preparation-intro-note">${t('질문을 바꾸려면 오른쪽 위 ‘준비할 내용 바꾸기’를 눌러요.')}</p>`:''}`:''}`:''}${!ready&&sourceMode?`<div class="evidence-tools-bar">${evidenceType(d.materials[0],{t,esc,icon,key:'0'})}</div>`:''}<form data-preparation-form novalidate>${ready?nodesView():sourceMode?evidencePage(d.materials[0],0):elaborating?elaborationCards():groups+(items.every(item=>item.id==='evidence')?evidence('evidence',0):'')}${actions}${error?`<p class="first-info" role="alert">${icon('info')}<span>${esc(error)}</span></p>`:''}</form></section>`;
    root.querySelectorAll('button,textarea,input,select').forEach(el=>el.disabled=d.busy||el.disabled);remember(d);showPreview();writers=mountDocumentWriters(root,{t,esc,icon});rendered(root);categoryControls?.refresh();
  }
  async function persist(){const input=formSubmission(d);if(input.answer.length>4000)throw new Error(t('전체 준비 내용은 4,000자 이내로 적어 주세요.'));const result=await save(input);d.raw=input.answer;d.revision=result.answer.revision;}
  const changed=()=>{syncEvidence(d);d.raw=formSubmission(d).answer;remember(d);};
  const page=()=>d.materials[activeMaterial];
  const locate=e=>{const el=e.target.closest?.('[data-material-index]');if(el?.dataset?.materialIndex!==undefined)activeMaterial=+el.dataset.materialIndex;};
  mountReordering(root,(key,from,to)=>{
    const [kind,pageIndex]=key.split(':');
    if(d.busy)return;
    if(moveItem(kind==='blocks'?d.materials[+pageIndex]?.blocks:d.materials,from,to)){changed();render();}
  });
  root.addEventListener('input',e=>{
    locate(e);
    const key=e.target.dataset?.preparationField,field=e.target.dataset?.blockField;
    if(['text','usage'].includes(e.target.dataset?.pageField)&&page()){page()[e.target.dataset.pageField]=e.target.value;const title=e.target.closest?.('[data-material-index]')?.querySelector?.('summary>span');if(title)title.textContent=e.target.value||t('새 관련 자료');changed();return;}
    if(items.some(item=>item.id===key)){const i=+e.target.dataset.index||0;if(i)d.extras[key][i-1]=e.target.value;else d.fields[key]=e.target.value;changed();
      // The question after this one may now have two answers to pick from (or one fewer); its pick is redrawn in place, keeping focus here.
      for(const next of items.filter(item=>parentRole(item.id)===key)){const slot=root.querySelector(`[data-parent-picker="${next.id}"]`);if(slot)slot.innerHTML=parentPicker(next);}
      return;}
    if(field&&page()?.blocks[+e.target.dataset.index]){const m=page().blocks[+e.target.dataset.index];m[field]=e.target.value;if(field==='url'&&m.kind==='link'){fetchPreview(m,+e.target.dataset.index);const slot=root.querySelector?.(`[data-link-preview="${e.target.dataset.index}"]`);if(slot)slot.innerHTML=linkLine(m);}changed();}
  });
  root.addEventListener('change',async e=>{
    locate(e);
    if(e.target.dataset?.nodeReference){const role=e.target.dataset.nodeReference,index=+e.target.dataset.index,source=reusableNodes.find(n=>n.id===e.target.value&&n.role===role);d.nodeRefs??={};(d.nodeRefs[role]??=[])[index]=source?.id;if(index)d.extras[role][index-1]=source?.content||'';else d.fields[role]=source?.content||'';changed();render();return;}
    if(e.target.dataset?.addFile===undefined)return;const file=e.target.files?.[0],current=page(),kind=e.target.dataset.addFile==='image'?'image':'file';if(!file||!current)return;
    if(kind==='image'&&!/^image\//.test(file.type||'')){error=t('이미지 파일을 골라 주세요.');render();return;}
    if(file.size>MAX_FILE_BYTES){error=t('파일은 10MB까지 올릴 수 있어요.');render();return;}
    if(!upload){error=t('파일을 올릴 수 없어요.');render();return;}
    const m={kind,uploading:true,file:{name:file.name,size:file.size}};current.blocks.push(m);error='';render();
    try{m.file=await upload(file);}catch(err){current.blocks.splice(current.blocks.indexOf(m),1);error=err.message||t('파일을 올리지 못했어요.');}finally{m.uploading=false;changed();render();}
  });
  // Returns whether the answer is now ready; a missing required item or a bad link stops it and is shown in place.
  async function finish(){
    if(d.busy)return false;
    if(missing().length){if(sourceMode)error=t('자료를 넣어 주세요.');invalid=true;const first=missing()[0];pageAt[first.id]=0;render();focusWriting(root.querySelector(`[data-preparation-field="${first.id}"]`));return false;}
    if(d.materials.some(m=>materialText(m)&&m.target&&!pagesOf(d,m.target.role)?.[m.target.index]?.trim())){error=t('자료를 붙일 답변을 먼저 적어 주세요.');render();return false;}
    if(badLink()){error=t('링크 주소는 http:// 또는 https://로 시작해야 해요.');render();return false;}
    if(d.materials.some(page=>page.blocks?.some(m=>m.uploading))){error=t('파일을 다 올린 뒤 준비를 마쳐 주세요.');render();return false;}
    if(summarize&&footer&&!rebutting&&!sourceMode){
      const list=items.filter(i=>i.id!=='evidence'&&modes[i.id]!=='later').flatMap(item=>pagesOf(d,item.id).map((text,k)=>({key:`${item.id}:${k}`,role:item.id,text})).filter(x=>x.text.trim()));
      // The writer's words stay unless the system finds them long or fragmentary; then only those are summarized and confirmed.
      d.busy=true;error='';render();let chosen=[];try{const needs=(await needsSummary(list)).needs||{};chosen=list.filter(x=>needs[x.key]);}catch{chosen=[];}
      if(!chosen.length){d.busy=false;d.originals={};return complete();}
      let summaries={};try{summaries=(await summarize(chosen)).summaries||{};}catch(err){error=err.message;}d.busy=false;
      confirming=chosen.map(x=>({key:x.key,role:x.role,original:x.text,summary:summaries[x.key]||x.text}));render();return false;
    }
    return complete();
  }
  async function complete(){
    d.busy=true;d.stage='ready';error='';render();
    try{await persist();invalid=false;return true;}catch(err){d.stage='write';error=err.message;return false;}finally{d.busy=false;render();}
  }
  async function confirmSummaries(){
    d.originals={};for(const c of confirming){const [role,k]=c.key.split(':'),text=c.summary.trim()||c.original;setPage(role,+k,text);if(text!==c.original)d.originals[c.key]=c.original;}
    confirming=null;return complete();
  }
  root.addEventListener('input',e=>{const i=e.target.dataset?.summaryText,o=e.target.dataset?.summaryOriginal;if(o!==undefined&&confirming)confirming[+o].original=e.target.value;if(i!==undefined&&confirming){confirming[+i].summary=e.target.value;e.target.style.height='auto';e.target.style.height=e.target.scrollHeight+'px';}});
  root.addEventListener('click',async e=>{const b=e.target.closest?.('[data-summary]');if(!b||!confirming)return;
    if(b.dataset.summary==='again'){const c=confirming[+b.dataset.index];if(!c.original.trim())return;b.disabled=true;try{const r=await summarize([{key:c.key,role:c.role,text:c.original}]);c.summary=r.summaries?.[c.key]||c.original;error='';}catch(err){error=err.message;}render();return;}
    if(b.dataset.summary==='back'){confirming=null;error='';render();}else void confirmSummaries();});
  async function edit(){if(d.busy)return;for(const [key,text] of Object.entries(d.originals||{})){const [role,k]=key.split(':');setPage(role,+k,text);}d.originals={};d.busy=true;d.stage='write';choosing=null;error='';render();try{await persist();}catch(err){d.stage='ready';error=err.message;}finally{d.busy=false;render();}}
  root.addEventListener('submit',async e=>{if(!e.target.matches('[data-preparation-form]'))return;e.preventDefault();await finish();});
  root.addEventListener('click',async e=>{
    locate(e);
    const pick=e.target.closest?.('[data-preview-pick]')?.dataset.previewPick;
    if(pick&&choosing&&!d.busy){choosing=choosing.includes(pick)?choosing.filter(id=>id!==pick):[...choosing,pick];render();return;}
    const target=e.target.closest('[data-preparation-action]'),action=target?.dataset.preparationAction,role=target?.dataset.role;if(d.busy||!action)return;
    if(action==='another'&&d.stage==='ready'){addAnother?.();return;}
    if(action==='evidence-add'){activeMaterial=d.materials.length;d.materials.push({text:'',blocks:[],...(role==='evidence'?{}:{target:{role,index:+target.dataset.answerIndex}})});changed();render();return;}
    if(action==='evidence-reuse'){
      pickSource(root,resources,{t,esc,icon,rendered},s=>{d.materials.push({...structuredClone(s.material),sourceId:s.id,target:{role,index:+target.dataset.answerIndex}});changed();render();});return;
    }
    if(action==='evidence-remove'){e.preventDefault();d.materials.splice(activeMaterial,1);if(!d.materials.length)d.fields.evidence='';changed();render();return;}
    if(action==='image-edit'){
      const block=page()?.blocks[+target.dataset.index];if(!block?.file||!imageUrl)return;
      mountImageEditor(root,{file:block.file,load:()=>imageUrl(block.file.path),upload,t,esc,icon,apply:file=>{block.file=file;changed();render();}});return;
    }
    if(action==='page-parent'){d.parents??={};(d.parents[role]??=[])[current(role)]=+target.dataset.parent;changed();render();return;}
    if(action==='page-prev'||action==='page-next'){pageAt[role]=current(role)+(action==='page-next'?1:-1);render();return;}
    if(action==='elab-add'){const pages=pagesOf(d,role);let i;if(!visible(role)||(pages.length===1&&!pages[0].trim()&&!opened.has(role)&&modes[role]!=='required')){i=0;}else{d.extras[role].push('');i=pagesOf(d,role).length-1;}opened.add(role);
      if(role==='technologyReason'&&target.dataset.parent!==undefined){d.parents??={};(d.parents.technologyReason??=[])[i]=+target.dataset.parent;}
      // A new 기술 brings an empty required 기술로 얻는 것 with it, so the requirement is visible under each one.
      if(role==='technology'&&modes.technologyReason==='required'&&items.some(x=>x.id==='technologyReason')){d.extras.technologyReason.push('');d.parents??={};(d.parents.technologyReason??=[])[pagesOf(d,'technologyReason').length-1]=i;}changed();render();focusWriting(root.querySelector(`[data-preparation-field="${role}"][data-index="${i}"]`));return;}
    if(action==='page-add'){if(role==='evidence')d.materials.push({text:'',blocks:[]});else d.extras[role].push('');pageAt[role]=pagesOf(d,role).length-1;render();focusWriting(root.querySelector(`[data-preparation-field="${role}"]`));return;}
    if(action==='page-remove'){const i=target.dataset.answerIndex!==undefined?+target.dataset.answerIndex:current(role);
      // The last card of an optional item clears and hides instead of leaving an empty card behind.
      if(elaborating&&pagesOf(d,role).length===1){if(d.materials.some(m=>m.target?.role===role&&materialText(m))){error=t('이 답에 붙인 자료를 먼저 빼 주세요.');render();return;}d.fields[role]='';d.nodeRefs?.[role]?.splice(0,1);opened.delete(role);changed();render();return;}if(d.materials.some(m=>m.target?.role===role&&m.target.index===i&&materialText(m))){error=t('이 답에 붙인 자료를 먼저 빼 주세요.');render();return;}d.materials=d.materials.filter(m=>m.target?.role!==role||m.target.index!==i);for(const m of d.materials)if(m.target?.role===role&&m.target.index>i)m.target.index--;// Picks shift with the pages: this page's pick goes, and pages after it that pointed at it fall back to the default.
      d.nodeRefs?.[role]?.splice(i,1);d.parents??={};d.parents[role]?.splice(i,1);for(const [other,list] of Object.entries(d.parents))if(parentRole(other)===role)d.parents[other]=list.map(p=>p===i?undefined:p>i?p-1:p);
      if(role==='evidence'){d.materials.splice(i,1);if(!d.materials.length)d.fields.evidence='';}else if(i){d.extras[role].splice(i-1,1);}else{d.fields[role]=d.extras[role].shift()??'';}pageAt[role]=Math.max(0,i-1);changed();render();return;}
    if(action==='block-add'){page()?.blocks.push({kind:target.dataset.kind});render();root.querySelector(`[data-block-field][data-index="${page().blocks.length-1}"]`)?.focus();return;}
    if(action==='block-remove'){page()?.blocks.splice(+target.dataset.index,1);if(!d.materials.some(materialText))d.fields.evidence='';changed();render();return;}
    if(action==='links-edit'){choosing=[...chosen()];render();return;}
    if(action==='links-cancel'){choosing=null;render();return;}
    if(action==='links-save'){const previous=d.links,picked=choosing;
      d.links=override(picked);choosing=null;d.busy=true;error='';render();
      try{await persist();}catch(err){d.links=previous;choosing=picked;error=err.message;}finally{d.busy=false;render();}return;}
    if(action==='edit')await edit();
  });
  const categoryControls=mountEvidenceTypes(root,{icon,t,entries:()=>d.stage==='ready'?[]:d.materials.map((material,i)=>({key:String(i),material,targets:fixedTargets||(material.target?[{label:items.find(x=>x.id===material.target.role)?.label||'',content:pagesOf(d,material.target.role)[material.target.index]||''}]:[])})),classify,change:async entry=>{await categoryChange?.(entry.material);changed();},failed:err=>{error=err.message;render();}});
  render();
  function patchFields(changes){
    const areas=changes.map(change=>({change,area:root.querySelector(`textarea[data-preparation-field="${change.role}"][data-index="${change.index}"]`)}));if(areas.some(({area})=>!area))return false;
    for(const {area,change} of areas){if(area.documentWriter)area.documentWriter.setText(change.value);else area.value=change.value;}
    for(const item of items){const slot=root.querySelector(`[data-parent-picker="${item.id}"]`);if(slot)slot.innerHTML=parentPicker(item);}return true;
  }
  return {finish,edit,patchFields,ready:()=>d.stage==='ready',composing:()=>!!writers?.composing(),dispose:()=>{writers?.dispose();categoryControls.dispose();}};
}
