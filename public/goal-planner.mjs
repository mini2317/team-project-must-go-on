import {GOAL_PRESETS,GOAL_CHECKS,newGoal,goalStates,activeGoal,goalStamp} from '../functions/goal-planning.mjs';
import {scheduleOf} from '../functions/schedule.mjs';

export function mountGoalPlanner(root,{opening,projectType,owner,full=false,cached,remember=()=>{},save,suggest,locate,openSlides,t,esc,icon}){
 if(!root)return {dispose(){},dirty:()=>false};
 let state=cached||{board:structuredClone(scheduleOf(opening.board)),revision:opening.board?.revision||0,editId:null},busy=false,error='',disposed=false;
 const board=()=>state.board,goals=()=>board().goals||[],editing=()=>goals().find(g=>g.id===state.editId),keep=()=>remember(structuredClone(state));
 const presets=()=>Object.entries(GOAL_PRESETS).map(([id,p])=>`<button type="button" data-goal-preset="${id}" aria-pressed="${editing()?.kind===id}">${icon({proposal:'problem',implementation:'solution',mvp:'check',custom:'edit'}[id])}<span>${t(p.title)}</span></button>`).join('');
 const context=()=>({...opening,board:board()}),message=()=>error?`<p class="goal-error" role="alert">${esc(error)}</p>`:'';
 async function persist(){
  busy=true;error='';render();
  try{const result=await save({kind:'board',value:board(),expectedRevision:state.revision});if(disposed)return;state={board:structuredClone(scheduleOf(result.board)),revision:result.board.revision,editId:null};remember(null);render();}
  catch(err){if(!disposed){error=err.message;render();}}finally{busy=false;if(!disposed)render();}
 }
 function render(){
  const goal=activeGoal(context(),projectType),g=editing();
  if(g){
   root.innerHTML=`<section class="goal-editor"><header><div><h3>${t('이번에 어디까지 준비할까요?')}</h3><p>${t('팀에 필요한 조건을 고르면, 다음 논의를 추천할 때 참고해요.')}</p></div></header><label class="goal-title-field"><strong>${t('준비 목표')}</strong><input data-goal-field="title" maxlength="100" value="${esc(g.title)}" placeholder="${t('예: 중간 발표에서 구현 계획 설명하기')}"></label><label class="goal-event-field"><strong>${t('관련 일정')}</strong><select data-goal-field="eventId"><option value="">${t('날짜 미정')}</option>${board().events.map(e=>`<option value="${esc(e.id)}" ${g.eventId===e.id?'selected':''}>${esc(e.date+' '+e.title)}</option>`).join('')}</select></label><div class="goal-check-heading"><h4>${t('이때 준비돼 있어야 할 것')}</h4><button type="button" class="text" data-goal-suggest ${busy?'disabled':''}>${icon('spark')} ${t('목표에 맞게 추천')}</button></div><ul class="goal-check-editor">${Object.entries(GOAL_CHECKS).map(([type,label])=>{const c=g.checks.find(c=>c.type===type);return `<li><label class="goal-check-include"><input type="checkbox" data-goal-check="${type}" ${c?'checked':''}><span>${t(label)}</span></label>${c?`${type==='custom'?`<input data-goal-custom aria-label="${t('직접 정한 조건')}" maxlength="200" value="${esc(c.text||'')}" placeholder="${t('팀이 확인할 조건을 적어 주세요')}">`:''}<details class="goal-check-settings"><summary>${t(c.required?'필수':'권장')}${['implementation','feasibility'].includes(type)?' / '+t(c.scope==='all'?'선택한 해결법 모두':'하나 이상의 해결법'):''}</summary><div class="goal-check-options">${['implementation','feasibility'].includes(type)?`<select data-goal-scope="${type}" aria-label="${t('확인할 해결법 범위')}"><option value="all" ${c.scope==='all'?'selected':''}>${t('선택한 해결법 모두')}</option><option value="any" ${c.scope==='any'?'selected':''}>${t('하나 이상의 해결법')}</option></select>`:''}<select data-goal-required="${type}" aria-label="${t('이 조건의 필요성')}"><option value="true" ${c.required?'selected':''}>${t('꼭 필요해요')}</option><option value="false" ${!c.required?'selected':''}>${t('있으면 좋아요')}</option></select></div></details>`:''}</li>`;}).join('')}</ul><p class="goal-help">${t('추천 조건은 저장하기 전까지 적용되지 않아요.')}</p>${message()}<footer>${owner&&opening.board?.goals?.some(x=>x.id===g.id)?`<button type="button" class="text" data-goal-remove>${t('목표 지우기')}</button>`:''}<button type="button" data-goal-cancel>${t('취소')}</button><button type="button" class="primary" data-goal-save ${busy?'disabled':''}>${t('이 목표로 준비하기')} ${icon('next')}</button></footer></section>`;
  }else if(!goal){
   root.innerHTML=`<section class="goal-start"><span class="goal-start-icon">${icon('map')}</span><div><h3>${t('이번 준비 목표를 정해 볼까요?')}</h3><p>${t('필요한 논의를 추천하는 데 참고해요.')}</p>${owner?`<div class="goal-presets">${presets()}</div>`:''}</div></section>`;
  }else{
   const states=goalStates(context(),projectType),required=goal.checks.some(c=>c.required)?goal.checks.filter(c=>c.required):goal.checks,done=required.filter(c=>c.status==='met').length;
   root.innerHTML=`<section class="goal-overview${goal.complete?' is-complete':''}"><header><span class="goal-start-icon">${icon(goal.complete?'check':'map')}</span><div><span class="goal-eyebrow">${t('이번 준비 목표')}</span><h3 data-content-text>${esc(goal.title)}</h3>${goal.event?`<p class="goal-date">${icon('calendar')} ${esc(goal.event.date)} <span data-content-text>${esc(goal.event.title)}</span></p>`:''}</div>${owner?`<button type="button" class="text" data-goal-edit>${icon('edit')} ${t('수정')}</button>`:''}</header><details><summary>${t('준비 상태 확인')}<span class="goal-count" aria-label="${esc(t('필요한 조건 {total}개 중 {done}개 확인',{total:required.length,done}))}">${done}/${required.length}</span></summary><ul class="goal-state-list">${goal.checks.map(c=>`<li class="goal-state-${c.status}"><span class="goal-state-icon">${icon(c.status==='met'?'check':c.ready?'info':'circle')}</span><div><strong ${c.type==='custom'?'data-content-text':''}>${esc(c.text||t(GOAL_CHECKS[c.type]))}</strong><p>${t(c.status==='met'?'확인했어요':c.stale?'관련 판단이 바뀌었어요. 다시 확인해 주세요.':c.ready?'내용이 모였어요. 팀에서 확인해 주세요.':'관련 내용을 더 준비해야 해요.')}${!c.required?' '+t('있으면 좋아요'):''}</p>${['implementation','feasibility'].includes(c.type)?`<small>${t(c.scope==='all'?'선택한 해결법 모두':'하나 이상의 해결법')}</small>`:''}</div>${owner&&c.ready&&c.status!=='met'?`<button type="button" data-goal-confirm="${c.type}">${t('확인')}</button>`:c.type==='slides'?`<button type="button" class="text" data-goal-slides>${t('보기')}</button>`:c.refs.length?`<button type="button" class="text" data-goal-locate="${esc(c.refs[0])}">${t('보기')}</button>`:''}</li>`).join('')}</ul></details>${full?`<footer class="goal-manage">${states.length>1?`<select aria-label="${t('준비 목표')}" data-goal-focus ${owner?'':'disabled'}>${states.map(g=>`<option value="${esc(g.id)}" ${goal.id===g.id?'selected':''}>${esc(g.title)}</option>`).join('')}</select>`:''}${owner&&states.length<10?`<button type="button" class="text" data-goal-new aria-label="${t('다음 목표 추가')}" title="${t('다음 목표 추가')}">${icon('plus')}</button>`:''}</footer>`:''}${message()}</section>`;
  }
  if(busy)root.querySelectorAll('button,input,select').forEach(el=>el.disabled=true);
 }
 function input(e){const g=editing(),el=e.target;if(!g)return;
  if(el.dataset.goalField){g[el.dataset.goalField]=el.dataset.goalField==='eventId'?(el.value||null):el.value;g.checks.forEach(c=>delete c.confirmation);keep();}
  if(el.hasAttribute('data-goal-custom')){const c=g.checks.find(c=>c.type==='custom');c.text=el.value;delete c.confirmation;keep();}
 }
 async function change(e){const el=e.target,g=editing();
  if(el.dataset.goalCheck&&g){const type=el.dataset.goalCheck;g.checks=g.checks.filter(c=>c.type!==type);if(el.checked)g.checks.push({type,required:true,scope:'all',...(type==='custom'?{text:''}:{})});keep();render();}
  for(const [field,key] of [['goalScope','scope'],['goalRequired','required']])if(el.dataset[field]&&g){const c=g.checks.find(c=>c.type===el.dataset[field]);c[key]=key==='required'?el.value==='true':el.value;delete c.confirmation;keep();const summary=el.closest('.goal-check-settings')?.querySelector('summary');if(summary)summary.textContent=t(c.required?'필수':'권장')+(['implementation','feasibility'].includes(c.type)?' / '+t(c.scope==='all'?'선택한 해결법 모두':'하나 이상의 해결법'):'');}
  if(el.hasAttribute('data-goal-focus')&&owner){board().focusGoalId=el.value;await persist();}
 }
 async function click(e){const el=e.target.closest('button');if(!el||!root.contains(el)||busy)return;e.stopPropagation();
  const goal=activeGoal(context(),projectType);
  if(el.hasAttribute('data-goal-slides')){openSlides();return;}
  if(el.dataset.goalLocate){locate(el.dataset.goalLocate);return;}
  if(!owner)return;
  if(el.dataset.goalPreset){const id=state.editId||'plan:'+crypto.randomUUID(),next=newGoal(el.dataset.goalPreset,id);board().goals=[...goals().filter(g=>g.id!==id),next];board().focusGoalId=id;state.editId=id;keep();render();return;}
  if(el.hasAttribute('data-goal-new')){const next=newGoal('custom','plan:'+crypto.randomUUID());board().goals=[...goals(),next];state.editId=next.id;keep();render();return;}
  if(el.hasAttribute('data-goal-edit')){state.editId=goal.id;keep();render();return;}
  if(el.hasAttribute('data-goal-cancel')){state={board:structuredClone(scheduleOf(opening.board)),revision:opening.board?.revision||0,editId:null};remember(null);error='';render();return;}
  if(el.hasAttribute('data-goal-remove')){board().goals=goals().filter(g=>g.id!==state.editId);board().focusGoalId=goals()[0]?.id||null;await persist();return;}
  if(el.dataset.goalConfirm){const c=goals().find(g=>g.id===goal.id).checks.find(c=>c.type===el.dataset.goalConfirm);c.confirmation=goalStamp(opening);await persist();return;}
  if(el.hasAttribute('data-goal-save')){const g=editing();if(!g?.title?.trim()||!g.checks.length||g.checks.some(c=>c.type==='custom'&&!c.text?.trim())){error=t('목표와 확인할 조건을 적어 주세요.');render();return;}board().focusGoalId=g.id;await persist();return;}
  if(el.hasAttribute('data-goal-suggest')){const g=editing();if(!g.title?.trim()){error=t('준비 목표를 먼저 적어 주세요.');render();return;}busy=true;error='';render();try{const result=await suggest(g.title);if(disposed)return;if(result.checks.length)g.checks=g.checks.filter(c=>c.type!=='custom'||c.text?.trim());for(const type of result.checks)if(!g.checks.some(c=>c.type===type))g.checks.push({type,required:true,scope:'all'});if(!result.checks.length)error=t('목표에 맞는 조건을 좁히지 못했어요. 직접 골라 주세요.');keep();}catch(err){if(!disposed)error=err.message;}finally{busy=false;if(!disposed)render();}}
 }
 root.addEventListener('input',input);root.addEventListener('change',change);root.addEventListener('click',click);render();
 return {dirty:()=>!!state.editId,dispose(){disposed=true;root.removeEventListener('input',input);root.removeEventListener('change',change);root.removeEventListener('click',click);}};
}
