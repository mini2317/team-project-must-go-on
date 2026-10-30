import {focusWriting} from './document-writer.mjs';
import {formDraft,formSubmission,mountPreparationForm} from './preparation-form.mjs';
import {mergeDraft,sameDraft,fieldChanges} from './draft-merge.mjs';
const editable=d=>Object.fromEntries(['fields','extras','parents','nodeRefs','materials','links','stage'].filter(k=>d[k]!==undefined).map(k=>[k,structuredClone(d[k])]));
export function mountSharedPreparation(root,{answer,agenda,cacheKey,save,pull,legacy=[],changed=()=>{},...ui}){
 if(!root)return {dirty:()=>false,flush:async()=>{},ready:()=>answer?.preparation?.stage==='ready',finish:async()=>{},edit:async()=>{},dispose(){}};
 let draft=formDraft(answer,null,agenda),base,incoming=null,error='',timer,poll,writing=null,pending=null,disposed=false,controller,deferred=null,compositionTimer;draft.stage='write';base=editable(draft);
 try{const cached=JSON.parse(globalThis.localStorage?.getItem(cacheKey)||'null');if(cached?.base&&cached?.draft){const result=mergeDraft(cached.base,cached.draft,base);if(result.conflict){incoming=answer;Object.assign(draft,cached.draft);draft.revision=cached.revision;base=cached.base;}else Object.assign(draft,result.value);}}catch{}
 draft.stage='write';base.stage='write';draft.raw=formSubmission(draft).answer;
 const dirty=()=>!sameDraft(base,editable(draft));
 const keep=()=>{try{if(dirty())globalThis.localStorage?.setItem(cacheKey,JSON.stringify({base,draft:editable(draft),revision:draft.revision}));else globalThis.localStorage?.removeItem(cacheKey);}catch{}};
 function status(){if(disposed)return;const el=root.querySelector('[data-shared-status]');if(!el)return;el.innerHTML=incoming?`<section class="shared-conflict" role="alert"><p>${ui.t('같은 내용을 함께 수정했어요. 어느 변경을 반영할까요?')}</p><details><summary>${ui.t('수정 내용 비교')}</summary><h4>${ui.t('내 변경')}</h4><pre>${ui.esc(formSubmission(draft).answer)}</pre><h4>${ui.t('팀원 변경')}</h4><pre>${ui.esc(incoming.content||'')}</pre></details><div><button type="button" data-shared-resolve="local">${ui.t('내 변경 반영')}</button><button type="button" data-shared-resolve="remote">${ui.t('팀원 변경 반영')}</button></div></section>`:error?`<p role="alert">${ui.esc(error)} <button type="button" class="text" data-shared-retry>${ui.t('다시 시도')}</button></p>`:'';}
 function render(){
  if(disposed)return;const active=root.ownerDocument?.activeElement,field=active?.dataset?.preparationField,index=active?.dataset?.index,at=active?.documentWriter?.selection().from??active?.selectionStart,end=active?.documentWriter?.selection().to??active?.selectionEnd;
  controller?.dispose();root.innerHTML=`<div class="shared-heading">${ui.icon('team')}<span>${ui.t('팀이 함께 준비해요')}</span></div><div data-shared-status></div><div data-shared-form></div>${legacy.length?`<details class="shared-legacy"><summary>${ui.t('이전에 개인적으로 준비한 내용')}</summary>${legacy.map((a,i)=>`<pre>${ui.esc(a.content)}</pre>${!draft.raw.trim()?`<button type="button" class="text" data-shared-import="${i}">${ui.t('공동 준비로 가져오기')}</button>`:''}`).join('')}</details>`:''}`;
  controller=mountPreparationForm(root.querySelector('[data-shared-form]'),draft,{...ui,agenda,footer:false,save:()=>write(),remember:()=>{keep();if(dirty()&&!draft.busy&&!incoming)schedule();},rendered:ui.rendered});status();
  if(field){const el=root.querySelector(`[data-preparation-field="${field}"][data-index="${index||0}"]`);focusWriting(el,at,end);}
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(()=>void write().catch(()=>{}),450);}
 function receive(latest,prefer){
  if(!latest||latest.revision<=draft.revision)return;if(controller?.composing?.()){deferred=latest;return false;}
  const remoteDraft=formDraft(latest,null,agenda);remoteDraft.stage='write';const remote=editable(remoteDraft);if(pending&&latest.revision===pending.revision&&sameDraft(remote,pending.remote)){base=pending.sent;draft.revision=latest.revision;keep();changed(latest);return true;}const merged=mergeDraft(base,editable(draft),remote,prefer);
  if(merged.conflict){incoming=latest;keep();status();return false;}
  const previous=editable(draft);Object.assign(draft,merged.value,{revision:latest.revision,busy:false});draft.raw=formSubmission(draft).answer;if(!Object.hasOwn(merged.value,'links'))delete draft.links;
  base=remote;incoming=null;error='';keep();const patches=fieldChanges(previous,editable(draft));if(patches&&controller.patchFields?.(patches))status();else render();changed(latest);return true;
 }
 async function write(){
  clearTimeout(timer);while(!disposed&&controller?.composing?.())await new Promise(resolve=>setTimeout(resolve,40));if(writing){await writing;if(dirty()&&!disposed&&!incoming)return write();return {answer:{revision:draft.revision}};}if(disposed)return;
  if(incoming)throw Error(ui.t('겹친 수정 내용을 먼저 확인해 주세요.'));
  if(!dirty())return {answer:{revision:draft.revision}};
  const run=async retry=>{const input=formSubmission(draft),sent=editable(draft);pending={revision:draft.revision+1,sent,remote:editable(formDraft({content:input.answer,preparation:input.preparation},null,agenda))};if(input.answer.length>4000)throw Error(ui.t('전체 준비 내용은 4,000자 이내로 적어 주세요.'));
   try{const result=await save(input);if(result.answer.revision>=draft.revision){base=sent;draft.revision=result.answer.revision;}error='';if(!disposed){changed(result.answer,result);keep();}return result;}
   catch(err){if(!retry){const latest=await pull().catch(()=>null);if(latest&&latest.revision>draft.revision){if(!receive(latest))throw Error(ui.t('겹친 수정 내용을 먼저 확인해 주세요.'));return run(true);}}throw err;}
  };
  writing=run(false).catch(err=>{error=ui.t(err.message);if(!disposed){keep();status();}throw err;}).finally(()=>{writing=null;pending=null;if(!disposed&&dirty()&&!incoming&&!error)schedule();});
  return writing;
 }
 async function flush(){let result=await write();while(!disposed&&dirty()&&!incoming)result=await write();return result;}
 root.addEventListener('click',async event=>{const picked=event.target.closest?.('[data-shared-import]');if(picked&&!draft.raw.trim()){const source=legacy[+picked.dataset.sharedImport];if(source){const next=formDraft(source,null,agenda);Object.assign(draft,editable(next),{stage:'write',raw:source.content});keep();render();schedule();}return;}const resolve=event.target.closest?.('[data-shared-resolve]');if(resolve&&incoming){receive(incoming,resolve.dataset.sharedResolve);void write().catch(()=>{});}else if(event.target.closest?.('[data-shared-retry]')){error='';void write().catch(()=>{});}});
 async function refresh(){if(disposed)return;if(writing||draft.busy){poll=setTimeout(refresh,5000);return;}try{const latest=await pull();if(!disposed)receive(latest);}catch{}finally{if(!disposed)poll=setTimeout(refresh,5000);}}
 root.addEventListener('compositionend',()=>{clearTimeout(compositionTimer);compositionTimer=setTimeout(()=>{if(disposed||!deferred)return;const latest=deferred;deferred=null;receive(latest);},80);});
 render();poll=setTimeout(refresh,3000);
 return {receive,dirty,flush,composing:()=>!!controller?.composing?.(),ready:()=>!!formSubmission(draft).answer.trim(),finish:()=>controller.finish(),edit:()=>controller.edit(),dispose(){disposed=true;clearTimeout(timer);clearTimeout(poll);clearTimeout(compositionTimer);controller?.dispose();keep();}};
}
