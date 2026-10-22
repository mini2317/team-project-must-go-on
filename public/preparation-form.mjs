import {FORM_SCHEMA,AGENDA_SCHEMA,FORM_ITEMS,AGENDA_ITEMS,PREPARATION_MODES,formPreparationItems,agendaItems,agendaModes,agendaRoles} from '../functions/project-types.mjs';

// A slot can take several entries: each 해법 becomes its own node, and 자료 entries are typed (글, 링크, 인용문, 파일).
export const MULTI_ROLES=['solution'];
export const MATERIAL_KINDS=[{id:'text',label:'글'},{id:'link',label:'링크'},{id:'quote',label:'인용문'},{id:'file',label:'파일'}];
export const MAX_FILE_BYTES=10*1024*1024;
// The text a material leaves in the answer (and on its node); the typed fields travel beside it in preparation.materials.
export function materialText(m){
  const note=(m.text||'').trim();
  if(m.kind==='link')return m.url?.trim()?[note,m.url.trim()].filter(Boolean).join('\n'):'';
  if(m.kind==='quote')return m.quote?.trim()?[`“${m.quote.trim()}”`,m.source?.trim()&&`— ${m.source.trim()}`,note].filter(Boolean).join('\n'):'';
  if(m.kind==='file')return m.file?[note,`[파일] ${m.file.name}`].filter(Boolean).join('\n'):'';
  return note;
}
const materialMeta=m=>({kind:m.kind,...(m.text?.trim()?{text:m.text.trim()}:{}),...(m.kind==='link'?{url:m.url.trim()}:{}),...(m.kind==='quote'?{quote:m.quote.trim(),...(m.source?.trim()?{source:m.source.trim()}:{})}:{}),...(m.kind==='file'?{file:{path:m.file.path,name:m.file.name,size:m.file.size,type:m.file.type||''}}:{})});
const sizeLabel=bytes=>bytes>=1048576?`${(bytes/1048576).toFixed(1)}MB`:`${Math.max(1,Math.round(bytes/1024))}KB`;
// How a saved material reads on a node panel or a record: a real link, a quote with its source, or a file to download.
export function renderMaterial(m,{t,esc,icon}){
  const note=m.text?`<p class="material-note">${esc(m.text)}</p>`:'';
  if(m.kind==='link'&&/^https?:\/\//i.test(m.url||''))return `<div class="material-view">${icon('map')}<div><a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(m.url)}</a>${note}</div></div>`;
  if(m.kind==='quote')return `<div class="material-view"><blockquote><p>${esc(m.quote)}</p>${m.source?`<cite>${esc(m.source)}</cite>`:''}</blockquote>${note}</div>`;
  if(m.kind==='file'&&m.file)return `<div class="material-view">${icon('file')}<div><button type="button" class="material-download" data-workspace-action="material-download" data-id="${esc(m.file.path)}" data-tab="${esc(m.file.name)}">${esc(m.file.name)} <small>${sizeLabel(m.file.size)}</small></button>${note}</div></div>`;
  return `<div class="material-view"><p>${esc(m.text||'')}</p></div>`;
}
// The evidence field mirrors its materials only once there are some, so saved text in a hidden or untouched slot is never cleared.
function syncEvidence(d){if(d.fields&&Object.hasOwn(d.fields,'evidence')&&d.materials?.length)d.fields.evidence=d.materials.map(materialText).filter(Boolean).join('\n\n');}

export function formDraft(answer,cached,agenda){
  const schema=agenda?AGENDA_SCHEMA:FORM_SCHEMA,items=agenda?agendaItems(agenda):FORM_ITEMS;
  const prep=answer?.preparation,texts=id=>prep?.spans?.filter(span=>span.label===id).map(span=>answer.content.slice(span.start,span.end))||[];
  const fields=Object.fromEntries(items.map(item=>[item.id,MULTI_ROLES.includes(item.id)?texts(item.id)[0]||'':texts(item.id).join('\n')]));
  const extras=Object.fromEntries(MULTI_ROLES.map(role=>[role,texts(role).slice(1)]));
  // Evidence written before materials existed becomes one 글 entry; nothing is dropped.
  const materials=prep?.materials?prep.materials.map(m=>({...m,...(m.file?{file:{...m.file}}:{})})):texts('evidence').length?[{kind:'text',text:texts('evidence').join('\n')}]:[];
  const base={schema,raw:answer?.content||'',revision:answer?.revision||0,stage:prep?.stage==='ready'?'ready':'write',fields,extras,materials,busy:false,...(agenda?{roles:agendaRoles(agenda)}:{}),...(prep?.links?{links:[...prep.links]}:{})};
  syncEvidence(base);
  if(cached?.schema===schema&&cached.revision===base.revision&&['write','ready'].includes(cached.stage)&&items.every(item=>typeof cached.fields?.[item.id]==='string'&&cached.fields[item.id].length<=4000)){const draft={...base,...cached,extras:cached.extras||base.extras,materials:(cached.materials||base.materials).map(m=>({...m,uploading:false})),busy:false};syncEvidence(draft);return draft;}
  return base;
}
export function formSubmission(draft){
  let raw='';const spans=[],materials=[];
  const order=draft.schema===AGENDA_SCHEMA?(draft.roles?.length?draft.roles.map(role=>AGENDA_ITEMS.find(item=>item.id===role)).filter(Boolean):AGENDA_ITEMS):FORM_ITEMS;
  for(const item of order){
    const entries=item.id==='evidence'&&draft.materials?.some(m=>materialText(m))?draft.materials.filter(m=>!m.uploading).map(m=>[materialText(m),m]):[draft.fields[item.id]||'',...(draft.extras?.[item.id]||[])].map(text=>[text]);
    for(const [text,material] of entries){if(!text.trim())continue;raw+=(raw?'\n\n':'')+item.label+'\n';const start=raw.length;raw+=text;spans.push({label:item.id,start,end:raw.length});if(material)materials.push(materialMeta(material));}
  }
  return {answer:raw,expectedRevision:draft.revision,preparation:{schema:draft.schema,stage:draft.stage,statement:draft.fields.problem||Object.values(draft.fields).find(text=>text.trim())||'',reason:'',spans,...(materials.length?{materials}:{}),...(draft.schema===AGENDA_SCHEMA&&draft.links?.length?{links:draft.links}:{})}};
}
export function mountPreparationForm(root,d,{t,icon,esc,save,remember=()=>{},requirements,canEditScope,addAnother,agenda,links,upload}){
  const items=agenda?agendaItems(agenda):FORM_ITEMS,modes=agenda?agendaModes(agenda):formPreparationItems(requirements),missing=()=>items.filter(item=>modes[item.id]==='required'&&!d.fields[item.id].trim());let invalid=false,error='';
  d.extras??=Object.fromEntries(MULTI_ROLES.map(role=>[role,[]]));d.materials??=[];
  const info=text=>`<p class="first-info">${icon('info')}<span>${esc(text)}</span></p>`;let linking=false,previewTimer=null;
  const badLink=()=>d.materials.some(m=>m.kind==='link'&&m.url?.trim()&&!/^https?:\/\/\S+$/i.test(m.url.trim()));
  // The answer shows the map node it will attach to (and asks whether that is right); another node, or several, can be chosen.
  const linkSection=()=>{if(!links)return '';const chosen=d.links?links.options.filter(o=>d.links.includes(o.id)):links.suggested,row=o=>`<li><small>${esc(o.label)}</small>${esc(o.content)}</li>`;
    return `<section class="preparation-links"><h3>${t('이어질 노드')}</h3>${linking?`<fieldset><legend>${t('이 판단과 이을 노드를 골라 주세요. 여러 개 골라도 돼요.')}</legend>${links.options.map(o=>`<label><input type="checkbox" data-preparation-link value="${esc(o.id)}" ${chosen.some(c=>c.id===o.id)?'checked':''}><span><small>${esc(o.label)}</small>${esc(o.content)}</span></label>`).join('')}</fieldset><div class="preparation-link-actions"><button type="button" data-preparation-action="links-cancel">${t('취소')}</button><button type="button" class="primary" data-preparation-action="links-save">${t('저장')}</button></div>`:`<p>${t(chosen.length?'이 판단이 해당 노드와 연결되는 것이 맞나요?':'아직 이어질 노드가 정해지지 않았어요.')}</p>${chosen.length?`<ul>${chosen.map(row).join('')}</ul>`:''}${links.options.length?`<button type="button" data-preparation-action="links-edit">${t(chosen.length?'다른 노드로 바꾸기':'이을 노드 고르기')}</button>`:''}`}<div class="preparation-preview" data-preparation-preview></div></section>`;};
  const showPreview=()=>links?.mountPreview?.(root.querySelector('[data-preparation-preview]'),formSubmission(d));
  const later=()=>{clearTimeout(previewTimer);previewTimer=setTimeout(showPreview,250);};
  const materialEditor=(m,i)=>{
    const kinds=`<div class="material-kinds" role="radiogroup" aria-label="${t('자료 종류')}">${MATERIAL_KINDS.map(k=>`<label><input type="radio" name="material-kind-${i}" value="${k.id}" data-material-kind="${i}" ${m.kind===k.id?'checked':''}><span>${t(k.label)}</span></label>`).join('')}</div>`;
    const input=(field,label,value,type='text')=>`<label class="material-field"><span>${t(label)}</span>${type==='area'?`<textarea data-material-field="${field}" data-index="${i}" maxlength="${field==='quote'?4000:2000}">${esc(value||'')}</textarea>`:`<input type="${type}" data-material-field="${field}" data-index="${i}" maxlength="${field==='source'?500:2000}" value="${esc(value||'')}" ${type==='url'?'placeholder="https://"':''}>`}</label>`;
    const body=m.kind==='link'?input('url','링크 주소',m.url,'url')+input('text','설명 (선택)',m.text,'area'):m.kind==='quote'?input('quote','인용문',m.quote,'area')+input('source','출처 (선택)',m.source)+input('text','설명 (선택)',m.text,'area'):m.kind==='file'?`${m.file?`<p class="material-file">${icon('file')} ${esc(m.file.name)} <small>${sizeLabel(m.file.size)}</small></p>`:m.uploading?`<p class="material-file" role="status">${t('파일을 올리고 있어요.')}</p>`:`<label class="material-field"><span>${t('파일 (10MB까지)')}</span><input type="file" data-material-file="${i}"></label>`}${input('text','설명 (선택)',m.text,'area')}`:input('text','내용',m.text,'area');
    return `<div class="material-entry">${kinds}${body}<button type="button" class="text" data-preparation-action="material-remove" data-index="${i}">${icon('close')} ${t('이 자료 빼기')}</button></div>`;
  };
  // A new required item can make a previously ready answer incomplete without deleting its saved values.
  if(d.stage==='ready'&&missing().length)d.stage='write';
  function render(){
    const ready=d.stage==='ready';
    if(!ready&&['required','optional'].includes(modes.evidence)&&items.some(item=>item.id==='evidence')&&!d.materials.length)d.materials.push({kind:'text',text:d.fields.evidence||''});
    const value=item=>{
      if(item.id==='evidence'&&d.materials.some(m=>materialText(m)))return `<div class="preparation-materials">${d.materials.filter(m=>materialText(m)).map(m=>renderMaterial(materialMeta(m),{t,esc,icon})).join('')}</div>`;
      const all=[d.fields[item.id],...(d.extras[item.id]||[])].filter(text=>text?.trim());
      return all.length>1?`<ul class="preparation-values">${all.map(text=>`<li>${esc(text)}</li>`).join('')}</ul>`:`<p class="preparation-value">${esc(all[0]||'')||t('입력하지 않았어요.')}</p>`;
    };
    const editor=(item,bad)=>{
      if(item.id==='evidence')return `<div class="material-list">${d.materials.map(materialEditor).join('')}<button type="button" class="preparation-more" data-preparation-action="material-add">${icon('plus')} ${t('자료 추가')}</button></div>`;
      const extras=MULTI_ROLES.includes(item.id)?`${d.extras[item.id].map((text,i)=>`<div class="preparation-extra"><textarea data-preparation-extra="${item.id}" data-index="${i}" maxlength="4000" aria-label="${t('{label} {n}',{label:t(item.label),n:i+2})}">${esc(text)}</textarea><button type="button" class="text" data-preparation-action="extra-remove" data-role="${item.id}" data-index="${i}" aria-label="${t('이 {label} 빼기',{label:t(item.label)})}">${icon('close')}</button></div>`).join('')}<button type="button" class="preparation-more" data-preparation-action="extra-add" data-role="${item.id}">${icon('plus')} ${t('{label} 하나 더',{label:t(item.label)})}</button>`:'';
      return `<textarea id="preparation-${item.id}" data-preparation-field="${item.id}" maxlength="4000" ${modes[item.id]==='required'?'required':''} aria-describedby="preparation-${item.id}-hint${bad?' preparation-'+item.id+'-error':''}" ${bad?'aria-invalid="true"':''}>${esc(d.fields[item.id])}</textarea>${extras}`;
    };
    const field=item=>{const bad=invalid&&missing().some(m=>m.id===item.id),status=PREPARATION_MODES.find(mode=>mode.id===modes[item.id]);return `<section class="preparation-field${bad?' needs-input':''}"><label for="preparation-${item.id}"><span class="preparation-question-text">${item.prompt?t(item.prompt.text,item.prompt.values):t(item.question)}</span><small class="preparation-requirement">${icon(status.icon)} ${t(status.label)}</small></label>${ready?value(item):`<p id="preparation-${item.id}-hint" class="preparation-hint">${t(item.hint||item.reason)}</p>${editor(item,bad)}${bad?`<div id="preparation-${item.id}-error">${info(t('필수 항목을 입력해 주세요.'))}</div>`:''}`}</section>`;};
    const groups=['required','optional'].map(mode=>{const fields=items.filter(item=>modes[item.id]===mode);return fields.length?`<section class="preparation-group mode-${mode}" aria-label="${t(PREPARATION_MODES.find(m=>m.id===mode).label)}">${fields.map(field).join('')}</section>`:'';}).join('');
    root.innerHTML=`<section class="preparation-form"><header><h2>${t(ready?'준비한 내용':'내 제안')}</h2>${canEditScope?`<button class="text" type="button" data-workspace-action="requirements-edit" aria-label="${t('준비 범위 수정')}" title="${t('준비 범위 수정')}">${icon('edit')} ${t('준비 범위 수정')}</button>`:''}</header><form data-preparation-form novalidate>${groups}${linkSection()}<footer>${ready?`<button type="button" data-preparation-action="edit">${t('수정하기')}</button>${addAnother?`<button class="primary" type="button" data-preparation-action="add">${icon('plus')} ${t('다른 안 준비하기')}</button>`:''}`:`<button class="primary" type="submit">${t('준비 마치기')} ${icon('check')}</button>`}</footer>${error?`<p class="first-info" role="alert">${icon('info')}<span>${esc(error)}</span></p>`:''}</form></section>`;
    root.querySelectorAll('button,textarea,input').forEach(el=>el.disabled=d.busy);remember(d);showPreview();
  }
  async function persist(){const input=formSubmission(d);if(input.answer.length>4000)throw new Error(t('전체 준비 내용은 4,000자 이내로 적어 주세요.'));const result=await save(input);d.raw=input.answer;d.revision=result.answer.revision;}
  const changed=()=>{syncEvidence(d);d.raw=formSubmission(d).answer;remember(d);later();};
  root.addEventListener('input',e=>{
    const key=e.target.dataset?.preparationField,extra=e.target.dataset?.preparationExtra,field=e.target.dataset?.materialField,kind=e.target.dataset?.materialKind;
    if(items.some(item=>item.id===key)){d.fields[key]=e.target.value;changed();return;}
    if(extra&&d.extras[extra]){d.extras[extra][+e.target.dataset.index]=e.target.value;changed();return;}
    if(field&&d.materials[+e.target.dataset.index]){d.materials[+e.target.dataset.index][field]=e.target.value;changed();return;}
    if(kind!==undefined&&d.materials[+kind]){d.materials[+kind].kind=e.target.value;changed();render();}
  });
  root.addEventListener('change',async e=>{
    const index=e.target.dataset?.materialFile;if(index===undefined)return;const file=e.target.files?.[0],m=d.materials[+index];if(!file||!m)return;
    if(file.size>MAX_FILE_BYTES){error=t('파일은 10MB까지 올릴 수 있어요.');render();return;}
    if(!upload){error=t('파일을 올릴 수 없어요.');render();return;}
    m.uploading=true;error='';render();
    try{m.file=await upload(file);}catch(err){error=err.message||t('파일을 올리지 못했어요.');}finally{m.uploading=false;changed();render();}
  });
  root.addEventListener('submit',async e=>{if(!e.target.matches('[data-preparation-form]'))return;e.preventDefault();if(d.busy)return;
    if(missing().length){invalid=true;render();root.querySelector(`[data-preparation-field="${missing()[0].id}"]`)?.focus();return;}
    if(badLink()){error=t('링크 주소는 http:// 또는 https://로 시작해야 해요.');render();return;}
    if(d.materials.some(m=>m.uploading)){error=t('파일을 다 올린 뒤 준비를 마쳐 주세요.');render();return;}
    d.busy=true;d.stage='ready';error='';render();
    try{await persist();invalid=false;}catch(err){d.stage='write';error=err.message;}finally{d.busy=false;render();}
  });
  root.addEventListener('click',async e=>{const target=e.target.closest('[data-preparation-action]'),action=target?.dataset.preparationAction;if(d.busy||!action)return;
    if(action==='add'){addAnother?.();return;}
    if(action==='extra-add'){d.extras[target.dataset.role].push('');render();return;}
    if(action==='extra-remove'){d.extras[target.dataset.role].splice(+target.dataset.index,1);changed();render();return;}
    if(action==='material-add'){d.materials.push({kind:'text',text:''});render();return;}
    if(action==='material-remove'){d.materials.splice(+target.dataset.index,1);if(!d.materials.length)d.fields.evidence='';changed();render();return;}
    if(action==='links-edit'||action==='links-cancel'){linking=action==='links-edit';render();return;}
    if(action==='links-save'){const picked=[...(root.querySelectorAll?.('[data-preparation-link]:checked')||[])].map(el=>el.value),previous=d.links;
      d.links=picked.length&&picked.join()!==links.suggested.map(o=>o.id).join()?picked:undefined;linking=false;
      // While writing, the choice waits for 준비 마치기; once ready it is saved right away.
      if(d.stage!=='ready'){changed();render();return;}
      d.busy=true;error='';render();
      try{await persist();}catch(err){d.links=previous;linking=true;error=err.message;}finally{d.busy=false;render();}return;}
    if(action==='edit'){d.busy=true;d.stage='write';error='';render();try{await persist();}catch(err){d.stage='ready';error=err.message;}finally{d.busy=false;render();}}
  });
  render();
}
