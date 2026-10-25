import {EVIDENCE_TYPES,OFFERED_TYPES,evidenceExcerpt,metadataOnly} from '../functions/evidence-types.mjs';
const requests=new Map();
// Each material is classified automatically until someone picks a character for it; choosing 자동 분류 hands it back.
export const evidenceKind=material=>EVIDENCE_TYPES.find(c=>c.id===material?.category?.kind);
export const kindClass=material=>{const kind=evidenceKind(material);return kind?` evidence-kind-${kind.id}`:'';};
// The whole material card carries its character: the icon here and the kind class on the element marked data-evidence-card.
export const evidenceMark=(material,icon)=>{const kind=evidenceKind(material);return `<i class="evidence-card-icon" aria-hidden="true">${kind&&icon?icon(kind.icon):''}</i>`;};
const manual=material=>!!material?.category?.manual;
// A material attached to an answer that is still empty waits for that answer.
const waiting=entry=>(entry?.targets||[]).some(c=>!c.content?.trim());
function autoLabel(material,{t,pending,entry}){
  if(pending)return t('자동 분류 중…');
  if(material?.category&&!manual(material))return t('자동 · {label}',{label:t(evidenceKind(material)?.label||'')});
  if(waiting(entry))return t('답을 적으면 자동 분류');
  if(metadataOnly(material||{})&&evidenceExcerpt(material||{}).trim())return t('설명을 적으면 자동 분류');
  return t('자동 분류');
}
export function evidenceType(material,{t,esc,key,icon,entry}){
  const kind=evidenceKind(material),mark=kind&&icon?icon(kind.icon):'';
  if(key===undefined)return kind?`<span class="evidence-type-label${kindClass(material)}">${mark}${t(kind.label)}</span>`:'';
  return `<label class="evidence-type${kindClass(material)}"><span class="evidence-type-icon" aria-hidden="true">${mark}</span><select data-evidence-category="${esc(key)}" aria-label="${t('자료 성격')}"><option value="auto" ${manual(material)?'':'selected'}>${esc(autoLabel(material,{t,entry}))}</option>${[...OFFERED_TYPES,...(kind?.retired&&manual(material)?[kind]:[])].map(c=>`<option value="${c.id}"${manual(material)&&kind?.id===c.id?' selected':''}${c.retired?' disabled':''}>${t(c.label)}</option>`).join('')}</select><i aria-hidden="true"></i></label>`;
}
// The same small controls serve draft evidence, the map inspector and the library.
export function mountEvidenceTypes(root,{entries,classify,change=()=>{},failed=()=>{},icon,t=x=>x}){
  let disposed=false,timer;const pending=new Set(),observed=new WeakMap(),attempted=new WeakMap(),judgedWith=new WeakMap();
  const targetsKey=entry=>JSON.stringify(entry.targets||[]),requestKey=entry=>evidenceExcerpt(entry.material)+'\n'+targetsKey(entry);
  const live=()=>!disposed&&root.isConnected!==false;
  const current=entry=>live()&&entries().some(e=>e.key===entry.key&&e.material===entry.material);
  const paint=()=>{
    if(!live())return;
    for(const select of root.querySelectorAll?.('[data-evidence-category]')||[]){
      const entry=entries().find(e=>e.key===select.dataset.evidenceCategory);if(!entry)continue;const material=entry.material,busy=pending.has(material),kind=evidenceKind(material);
      select.value=manual(material)?kind.id:'auto';if(select.options?.[0])select.options[0].textContent=autoLabel(material,{t,pending:busy,entry});select.setAttribute?.('aria-busy',String(busy));
      const box=select.parentElement;if(box){box.className=`evidence-type${kindClass(material)}${busy?' is-classifying':''}`;const mark=box.querySelector?.('.evidence-type-icon');if(mark&&icon)mark.innerHTML=kind?icon(kind.icon):'';}
    }
    for(const card of root.querySelectorAll?.('[data-evidence-card]')||[]){
      const entry=entries().find(e=>e.key===card.dataset.evidenceCard);if(!entry)continue;const kind=evidenceKind(entry.material);
      for(const c of [...(card.classList||[])])if(c.startsWith('evidence-kind-'))card.classList.remove(c);if(kind)card.classList?.add(`evidence-kind-${kind.id}`);
      const mark=card.querySelector?.('.evidence-card-icon');if(mark&&icon)mark.innerHTML=kind?icon(kind.icon):'';
    }
  };
  const commit=async entry=>{const controls=[...(root.querySelectorAll?.('[data-evidence-category]')||[])].filter(el=>el.dataset.evidenceCategory===entry.key);controls.forEach(el=>el.disabled=true);try{await change(entry);}finally{if(current(entry))controls.forEach(el=>el.disabled=false);}};
  async function scan(){
    if(!classify||!live())return;
    for(const entry of entries()){
      const material=entry.material,key=requestKey(entry);
      if(material.category||pending.has(material)||waiting(entry)||!evidenceExcerpt(material).trim()||metadataOnly(material)||material.blocks?.some(b=>b.uploading)||attempted.get(material)===key)continue;
      attempted.set(material,key);pending.add(material);paint();
      try{
        let response=requests.get(key);if(!response){response=Promise.resolve(classify(material,entry.targets||[])).catch(()=>({kind:null}));requests.set(key,response);if(requests.size>50)requests.delete(requests.keys().next().value);}
        // Only answers are shared; a failed request is dropped so the same material can be tried again later.
        const result=await response;if(!EVIDENCE_TYPES.some(c=>c.id===result.kind)&&requests.get(key)===response)requests.delete(key);
        if(current(entry)&&!material.category&&requestKey(entry)===key&&EVIDENCE_TYPES.some(c=>c.id===result.kind)){material.category={kind:result.kind,manual:false};judgedWith.set(material,targetsKey(entry));try{await commit(entry);}catch{if(current(entry))material.category=null;}}
      }catch{}finally{pending.delete(material);paint();if(current(entry)&&requestKey(entry)!==key)refresh();}
      if(!live())return;
    }
  }
  // Changed material, or an answer rewritten after it was judged, takes back an automatic character (never a manual one).
  const refresh=()=>{
    if(disposed)return;
    for(const entry of entries()){
      const material=entry.material,text=evidenceExcerpt(material),before=observed.get(material);observed.set(material,text);
      const auto=material.category&&!manual(material),rejudge=judgedWith.has(material)&&judgedWith.get(material)!==targetsKey(entry)&&!waiting(entry);
      if(auto&&(before!==undefined&&before!==text||rejudge)){material.category=null;judgedWith.delete(material);Promise.resolve(change(entry)).catch(()=>{});}
    }
    paint();clearTimeout(timer);timer=setTimeout(scan,800);
  };
  const input=event=>{if(!disposed&&event.target.matches?.('[data-page-field],[data-block-field],[data-add-file]'))refresh();};
  const choose=async event=>{
    if(disposed)return;const target=event.target;
    // Leaving an answer counts as having written it: waiting materials are classified then.
    if(target.matches?.('[data-preparation-field]'))return refresh();
    if(target.dataset?.evidenceCategory===undefined)return;const entry=entries().find(e=>e.key===target.dataset.evidenceCategory);if(!entry)return;
    const previous=entry.material.category;
    if(target.value==='auto'){if(!manual(entry.material))return paint();entry.material.category=null;attempted.delete(entry.material);}
    else if(OFFERED_TYPES.some(c=>c.id===target.value))entry.material.category={kind:target.value,manual:true};else return;
    try{await commit(entry);}catch(error){if(current(entry))entry.material.category=previous;failed(error);}
    refresh();
  };
  root.addEventListener('input',input);root.addEventListener('change',choose);refresh();
  return {refresh,dispose(){disposed=true;clearTimeout(timer);root.removeEventListener?.('input',input);root.removeEventListener?.('change',choose);}};
}
