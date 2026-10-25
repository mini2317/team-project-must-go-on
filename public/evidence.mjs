import {EVIDENCE_TYPES,evidenceExcerpt,metadataOnly} from '../functions/evidence-types.mjs';
let automatic=true;try{automatic=globalThis.localStorage?.getItem('tmgo.evidenceAuto')!=='0';}catch{}
const listeners=new Set(),requests=new Map();
export const evidenceAuto=()=>automatic;
export function setEvidenceAuto(value){automatic=!!value;try{globalThis.localStorage?.setItem('tmgo.evidenceAuto',value?'1':'0');}catch{}for(const notify of listeners)notify();}
export const evidenceToggle=t=>`<label class="evidence-auto"><span>${t('성격 자동 분류')}</span><input type="checkbox" data-evidence-auto ${automatic?'checked':''}><i aria-hidden="true"></i></label>`;
const kindClass=type=>type?` evidence-kind-${type.id}`:'';
const suggested=(value,t,material)=>value?value.manual?'':t('자동으로 고른 성격이에요. 눌러서 바꿀 수 있어요.'):material&&metadataOnly(material)&&evidenceExcerpt(material).trim()?t('설명이나 링크 제목을 적으면 자동으로 분류해요.'):'';
export function evidenceType(material,{t,esc,key,icon}){
 const value=material?.category,selected=EVIDENCE_TYPES.find(c=>c.id===value?.kind),mark=selected&&icon?icon(selected.icon):'';
 if(key===undefined)return selected?`<span class="evidence-type-label${kindClass(selected)}">${mark}${t(selected.label)}</span>`:'';
 return `<label class="evidence-type${kindClass(selected)}" title="${esc(suggested(value,t,material))}"><span class="evidence-type-icon" aria-hidden="true">${mark}</span><select data-evidence-category="${esc(key)}" aria-label="${t('자료 성격')}"><option value="" ${selected?'':'selected'} disabled>${t('성격 선택')}</option>${EVIDENCE_TYPES.map(c=>`<option value="${c.id}" ${value?.kind===c.id?'selected':''}>${t(c.label)}</option>`).join('')}</select><i aria-hidden="true"></i></label>`;
}
// The same small controls serve draft evidence, the map inspector and the library.
export function mountEvidenceTypes(root,{entries,classify,change=()=>{},failed=()=>{},icon,t=x=>x}){
 let disposed=false,timer,generation=0,attempted=new WeakMap();const pending=new Set(),observed=new WeakMap();
 const current=entry=>!disposed&&root.isConnected!==false&&entries().some(e=>e.key===entry.key&&e.material===entry.material);
 const paint=()=>{if(disposed||root.isConnected===false)return;for(const input of root.querySelectorAll?.('[data-evidence-auto]')||[])input.checked=automatic;for(const select of root.querySelectorAll?.('[data-evidence-category]')||[]){const entry=entries().find(e=>e.key===select.dataset.evidenceCategory);if(!entry)continue;select.value=entry?.material.category?.kind||'';const type=EVIDENCE_TYPES.find(c=>c.id===select.value),box=select.parentElement;if(box){box.className=`evidence-type${kindClass(type)}${pending.has(entry.material)?' is-classifying':''}`;box.title=suggested(entry.material.category,t,entry.material);const mark=box.querySelector?.('.evidence-type-icon');if(mark&&icon)mark.innerHTML=type?icon(type.icon):'';}select.parentElement?.classList.toggle('is-classifying',pending.has(entry?.material));select.setAttribute?.('aria-busy',String(pending.has(entry?.material)));}};
 const commit=async entry=>{const controls=[...(root.querySelectorAll?.('[data-evidence-category]')||[])].filter(el=>el.dataset.evidenceCategory===entry.key);controls.forEach(el=>el.disabled=true);try{await change(entry);}finally{if(current(entry))controls.forEach(el=>el.disabled=false);}};
 async function scan(){if(!automatic||!classify||disposed||root.isConnected===false)return;const epoch=generation;for(const entry of entries()){
   const material=entry.material,targets=entry.targets||[],text=evidenceExcerpt(material)+'\n'+JSON.stringify(targets);if(!evidenceExcerpt(material).trim()||metadataOnly(material)||material.blocks?.some(b=>b.uploading)||pending.has(material)||material.category?.manual||material.category||attempted.get(material)===text)continue;
   attempted.set(material,text);pending.add(material);paint();
   try{let response=requests.get(text);if(!response){response=Promise.resolve(classify(material,targets)).catch(()=>({kind:null}));requests.set(text,response);if(requests.size>50)requests.delete(requests.keys().next().value);}const result=await response;
    if(automatic&&epoch===generation&&current(entry)&&!material.category?.manual&&evidenceExcerpt(material)+'\n'+JSON.stringify(entry.targets||[])===text&&EVIDENCE_TYPES.some(c=>c.id===result.kind)){const previous=material.category;material.category={kind:result.kind,manual:false};try{await commit(entry);}catch{if(current(entry))material.category=previous;}}
   }catch{}finally{pending.delete(material);paint();if(current(entry)&&automatic&&(evidenceExcerpt(material)+'\n'+JSON.stringify(entry.targets||[])!==text||epoch!==generation))refresh();}
   if(disposed||!automatic||epoch!==generation)return;
  }}
 const refresh=()=>{if(disposed)return;for(const entry of entries()){const text=evidenceExcerpt(entry.material),before=observed.get(entry.material);observed.set(entry.material,text);if(before!==undefined&&before!==text&&entry.material.category&&!entry.material.category.manual){delete entry.material.category;Promise.resolve(change(entry)).catch(()=>{});}}paint();clearTimeout(timer);timer=setTimeout(scan,800);};
 const input=event=>{if(!disposed&&event.target.matches?.('[data-page-field],[data-block-field],[data-add-file]'))refresh();};
 const choose=async event=>{if(disposed)return;const target=event.target;if(target.matches?.('[data-evidence-auto]')){setEvidenceAuto(target.checked);return;}if(target.dataset?.evidenceCategory!==undefined){const entry=entries().find(e=>e.key===target.dataset.evidenceCategory);if(entry&&EVIDENCE_TYPES.some(c=>c.id===target.value)){const previous=entry.material.category;entry.material.category={kind:target.value,manual:true};try{await commit(entry);}catch(error){if(current(entry))entry.material.category=previous;failed(error);}paint();}}};
 const toggle=()=>{generation++;if(automatic)attempted=new WeakMap();refresh();};listeners.add(toggle);root.addEventListener('input',input);root.addEventListener('change',choose);refresh();
 return {refresh,dispose(){disposed=true;generation++;clearTimeout(timer);listeners.delete(toggle);root.removeEventListener?.('input',input);root.removeEventListener?.('change',choose);}};
}
