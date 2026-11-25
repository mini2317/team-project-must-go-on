import {materialUrl} from '../functions/preparation-graph.mjs';
import {mountDocumentWriters} from './document-writer.mjs';
import {renderMaterials,sourceTitle,MATERIAL_KINDS,MAX_FILE_BYTES} from './preparation-form.mjs';

export function sourceAttachments(material,{t,esc,icon}){
 return material.blocks.map((b,i)=>`<div class="source-attachment"><header><span>${icon(MATERIAL_KINDS.find(k=>k.id===b.kind)?.icon||'file')} ${t(MATERIAL_KINDS.find(k=>k.id===b.kind)?.label||'자료')}</span><button type="button" class="icon-button" data-source-block-remove="${i}" aria-label="${t('첨부 빼기')}">${icon('close')}</button></header>${b.kind==='quote'?`<label>${t('인용문')}<textarea data-source-block="${i}" data-source-block-field="quote" maxlength="4000">${esc(b.quote||'')}</textarea></label><label>${t('인용 출처')}<input data-source-block="${i}" data-source-block-field="source" maxlength="500" value="${esc(b.source||'')}"></label>`:`${renderMaterials({blocks:[b]},{t,esc,icon})}${b.kind==='link'?`<label>${t('출처 주소')}<input type="url" data-source-block="${i}" data-source-block-field="url" value="${esc(b.url||'')}" aria-label="${t('출처 주소')}" placeholder="https://"></label>`:''}`}</div>`).join('');
}
export function sourceDocument(source,{t,esc,icon,meta=''}){
 const m=source.material;
 return `<div class="source-document" data-source-document><input class="source-document-title" data-source-field="title" aria-label="${t('자료 제목')}" placeholder="${t('제목 없음')}" maxlength="160" value="${esc(source.isDraft?'':sourceTitle(m,t))}">${meta?`<div class="source-document-meta">${meta}</div>`:''}<textarea data-source-field="text" aria-label="${t('자료 본문')}" placeholder="${t('내용을 쓰거나 /로 블록을 추가하세요.')}" maxlength="2000">${esc(m.text||'')}</textarea><p class="source-save-status" data-source-save-status role="status"></p><button type="button" class="text" data-source-retry hidden>${icon('refresh')} ${t('다시 저장')}</button><section class="source-document-attachments" data-source-attachments ${m.blocks.length?'':'hidden'}>${sourceAttachments(m,{t,esc,icon})}</section><details class="source-attach-menu"><summary>${icon('plus')} ${t('출처·파일 추가')}</summary><div>${MATERIAL_KINDS.map(k=>`<button type="button" data-source-block-add="${k.id}">${icon(k.icon)} ${t(k.label)}</button>`).join('')}</div></details></div>`;
}

// The document stays mounted while saving; a newer edit is never replaced by an older response.
export function mountSourceDocument(root,source,{t,esc,icon,save,upload,rendered=()=>{},changed=()=>{},remember=()=>{},cached}){
 const entry=root.querySelector('[data-source-document]');if(!entry)return null;
 const title=entry.querySelector('[data-source-field="title"]'),body=entry.querySelector('[data-source-field="text"]'),status=entry.querySelector('[data-source-save-status]'),retry=entry.querySelector('[data-source-retry]');
 let material=structuredClone(cached?.material||source.material),base=JSON.stringify(source.material),timer=null,saving=null,disposed=false;
 if(cached){title.value=material.title??sourceTitle(material,t);body.value=material.text||'';}
 const writer=mountDocumentWriters(entry,{t,esc,icon,selector:'textarea[data-source-field="text"]'});
 const dirty=()=>JSON.stringify(material)!==base;
 const notify=()=>remember(dirty()?{material:structuredClone(material)}:null);
 const show=(value,failed=false)=>{if(disposed)return;status.textContent=t(value);status.setAttribute('role',failed?'alert':'status');retry.hidden=!failed;};
 async function flush(){
  clearTimeout(timer);if(saving){const ok=await saving;if(!ok)return false;if(dirty())return flush();return true;}if(!dirty()){show(source.isDraft?'':'저장됨');return true;}
  if(!material.text?.trim()&&!material.blocks.length){show('본문이나 첨부를 넣어 주세요.');return false;}
  if(material.blocks.some(b=>b.kind==='link'&&!materialUrl(b.url)||b.kind==='quote'&&!b.quote?.trim())){show('출처 주소나 인용문을 채워 주세요.');return false;}
  const snapshot=structuredClone(material);show('저장 중…');let ok=false;
  saving=(async()=>{try{const result=await save({sourceId:source.isDraft?undefined:source.id,expectedRevision:source.revision||0,material:snapshot}),fresh=result.resources.find(s=>s.id===(result.sourceId||source.id));
   if(!fresh)throw Error(t('저장한 자료를 찾지 못했어요.'));
   const oldId=source.id;source.id=fresh.id;source.revision=fresh.revision;source.isDraft=false;source.material=structuredClone(fresh.material);base=JSON.stringify(snapshot);notify();changed(result,oldId,source);show('저장됨');ok=true;
  }catch(error){show(error.message,true);notify();}finally{saving=null;}return ok;})();await saving;
  if(ok&&dirty())return flush();return ok;
 }
 function input(event){const el=event.target;if(typeof el.value!=='string')return;
  if(el.dataset.sourceField)material[el.dataset.sourceField]=el.value;
  else if(el.dataset.sourceBlock!==undefined){const b=material.blocks[+el.dataset.sourceBlock];if(b)b[el.dataset.sourceBlockField]=el.value;}
  else return;
  notify();show('저장 대기');clearTimeout(timer);timer=setTimeout(()=>void flush(),650);
 }
 function repaintAttachments(){const host=entry.querySelector('[data-source-attachments]');host.innerHTML=sourceAttachments(material,{t,esc,icon});host.hidden=!material.blocks.length;rendered();notify();}
 entry.addEventListener('click',async event=>{
  const add=event.target.closest('[data-source-block-add]'),remove=event.target.closest('[data-source-block-remove]');
  if(remove){material.blocks.splice(+remove.dataset.sourceBlockRemove,1);repaintAttachments();void flush();return;}
  if(!add)return;if(material.blocks.length>=10){show('자료는 10개까지 붙일 수 있어요.',true);return;}
  const kind=add.dataset.sourceBlockAdd;entry.querySelector('.source-attach-menu').open=false;
  if(kind==='link'||kind==='quote'){material.blocks.push(kind==='link'?{kind,url:''}:{kind,quote:'',source:''});repaintAttachments();entry.querySelector('[data-source-attachments] .source-attachment:last-child input, [data-source-attachments] .source-attachment:last-child textarea')?.focus();return;}
  const pick=entry.ownerDocument.createElement('input');pick.type='file';if(kind==='image')pick.accept='image/*';
  pick.addEventListener('change',async()=>{const file=pick.files?.[0];if(!file)return;if(file.size>MAX_FILE_BYTES||kind==='image'&&!file.type.startsWith('image/')){show('10MB 이하의 올바른 파일을 골라 주세요.',true);return;}show('파일을 올리는 중…');try{const attached=await upload(file);if(disposed)return;material.blocks.push({kind,file:attached});repaintAttachments();await flush();}catch(error){show(error.message,true);}});pick.click();
 });
 entry.addEventListener('input',input);
 const leave=e=>{if(!entry.contains(e.relatedTarget))void flush();};entry.addEventListener('focusout',leave);
 retry.addEventListener('click',()=>void flush());
 return {dirty,flush,focus(){body.documentWriter?.focus();},dispose(){clearTimeout(timer);if(dirty()&&!saving)void flush();disposed=true;notify();writer.dispose();entry.removeEventListener('input',input);entry.removeEventListener('focusout',leave);}};
}
