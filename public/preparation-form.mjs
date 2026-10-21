import {FORM_SCHEMA,AGENDA_SCHEMA,FORM_ITEMS,AGENDA_ITEMS,PREPARATION_MODES,formPreparationItems,agendaItems,agendaModes,agendaRoles} from '../functions/project-types.mjs';

export function formDraft(answer,cached,agenda){
  const schema=agenda?AGENDA_SCHEMA:FORM_SCHEMA,items=agenda?agendaItems(agenda):FORM_ITEMS;
  const prep=answer?.preparation,fields=Object.fromEntries(items.map(item=>[item.id,prep?.spans?.filter(span=>span.label===item.id).map(span=>answer.content.slice(span.start,span.end)).join('\n')||'']));
  const base={schema,raw:answer?.content||'',revision:answer?.revision||0,stage:prep?.stage==='ready'?'ready':'write',fields,busy:false,...(agenda?{roles:agendaRoles(agenda)}:{})};
  if(cached?.schema===schema&&cached.revision===base.revision&&['write','ready'].includes(cached.stage)&&items.every(item=>typeof cached.fields?.[item.id]==='string'&&cached.fields[item.id].length<=4000))return {...base,...cached,busy:false};
  return base;
}
export function formSubmission(draft){
  let raw='';const spans=[];
  const order=draft.schema===AGENDA_SCHEMA?(draft.roles?.length?draft.roles.map(role=>AGENDA_ITEMS.find(item=>item.id===role)).filter(Boolean):AGENDA_ITEMS):FORM_ITEMS;
  for(const item of order){const text=draft.fields[item.id]||'';if(!text.trim())continue;raw+=(raw?'\n\n':'')+item.label+'\n';const start=raw.length;raw+=text;spans.push({label:item.id,start,end:raw.length});}
  return {answer:raw,expectedRevision:draft.revision,preparation:{schema:draft.schema,stage:draft.stage,statement:draft.fields.problem||Object.values(draft.fields).find(text=>text.trim())||'',reason:'',spans}};
}
export function mountPreparationForm(root,d,{t,icon,esc,save,remember=()=>{},requirements,canEditScope,addAnother,agenda}){
  const items=agenda?agendaItems(agenda):FORM_ITEMS,modes=agenda?agendaModes(agenda):formPreparationItems(requirements),missing=()=>items.filter(item=>modes[item.id]==='required'&&!d.fields[item.id].trim());let invalid=false,error='';
  const info=text=>`<p class="first-info">${icon('info')}<span>${esc(text)}</span></p>`;
  // A new required item can make a previously ready answer incomplete without deleting its saved values.
  if(d.stage==='ready'&&missing().length)d.stage='write';
  function render(){
    const ready=d.stage==='ready';
    const field=item=>{const bad=invalid&&missing().some(m=>m.id===item.id),status=PREPARATION_MODES.find(mode=>mode.id===modes[item.id]);return `<section class="preparation-field${bad?' needs-input':''}"><label for="preparation-${item.id}"><span class="preparation-question-text">${item.prompt?t(item.prompt.text,item.prompt.values):t(item.question)}</span><small class="preparation-requirement">${icon(status.icon)} ${t(status.label)}</small></label>${ready?`<p class="preparation-value">${esc(d.fields[item.id])||t('입력하지 않았어요.')}</p>`:`<p id="preparation-${item.id}-hint" class="preparation-hint">${t(item.hint||item.reason)}</p><textarea id="preparation-${item.id}" data-preparation-field="${item.id}" maxlength="4000" ${modes[item.id]==='required'?'required':''} aria-describedby="preparation-${item.id}-hint${bad?' preparation-'+item.id+'-error':''}" ${bad?'aria-invalid="true"':''}>${esc(d.fields[item.id])}</textarea>${bad?`<div id="preparation-${item.id}-error">${info(t('필수 항목을 입력해 주세요.'))}</div>`:''}`}</section>`;};
    const groups=['required','optional'].map(mode=>{const fields=items.filter(item=>modes[item.id]===mode);return fields.length?`<section class="preparation-group mode-${mode}" aria-label="${t(PREPARATION_MODES.find(m=>m.id===mode).label)}">${fields.map(field).join('')}</section>`:'';}).join('');
    root.innerHTML=`<section class="preparation-form"><header><h2>${t(ready?'준비한 내용':'내 제안')}</h2>${canEditScope?`<button class="text" type="button" data-workspace-action="requirements-edit" aria-label="${t('준비 범위 수정')}" title="${t('준비 범위 수정')}">${icon('edit')} ${t('준비 범위 수정')}</button>`:''}</header><form data-preparation-form novalidate>${groups}<footer>${ready?`<button type="button" data-preparation-action="edit">${t('수정하기')}</button>${addAnother?`<button class="primary" type="button" data-preparation-action="add">${icon('plus')} ${t('다른 안 준비하기')}</button>`:''}`:`<button class="primary" type="submit">${t('준비 마치기')} ${icon('check')}</button>`}</footer>${error?`<p class="first-info" role="alert">${icon('info')}<span>${esc(error)}</span></p>`:''}</form></section>`;
    root.querySelectorAll('button,textarea').forEach(el=>el.disabled=d.busy);remember(d);
  }
  async function persist(){const input=formSubmission(d);if(input.answer.length>4000)throw new Error(t('전체 준비 내용은 4,000자 이내로 적어 주세요.'));const result=await save(input);d.raw=input.answer;d.revision=result.answer.revision;}
  root.addEventListener('input',e=>{const key=e.target.dataset.preparationField;if(!items.some(item=>item.id===key))return;d.fields[key]=e.target.value;d.raw=formSubmission(d).answer;remember(d);});
  root.addEventListener('submit',async e=>{if(!e.target.matches('[data-preparation-form]'))return;e.preventDefault();if(d.busy)return;
    if(missing().length){invalid=true;render();root.querySelector(`[data-preparation-field="${missing()[0].id}"]`)?.focus();return;}
    d.busy=true;d.stage='ready';error='';render();
    try{await persist();invalid=false;}catch(err){d.stage='write';error=err.message;}finally{d.busy=false;render();}
  });
  root.addEventListener('click',async e=>{const action=e.target.closest('[data-preparation-action]')?.dataset.preparationAction;if(d.busy||!action)return;
    if(action==='add'){addAnother?.();return;}
    if(action==='edit'){d.busy=true;d.stage='write';error='';render();try{await persist();}catch(err){d.stage='ready';error=err.message;}finally{d.busy=false;render();}}
  });
  render();
}
