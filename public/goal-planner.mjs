import {GOAL_PRESETS,GOAL_CHECKS,newGoal,goalStates,activeGoal,goalStamp} from '../functions/goal-planning.mjs';
import {scheduleOf} from '../functions/schedule.mjs';

const TASK_ICONS={problem:'problem',solution:'solution',implementation:'settings',feasibility:'eye',slides:'slides',custom:'edit'};
const PRESET_DESCRIPTIONS={proposal:'풀어야 할 문제와 해결 방향을 정해요.',implementation:'사용할 기술과 사용 흐름을 구체화해요.',mvp:'핵심 기능이 실제로 작동하는지 확인해요.',custom:'팀에 필요한 다른 목표를 직접 정해요.'};
const PREPARATION_LABELS={problem:'해결할 문제 정하기',solution:'해결 방향 고르기',implementation:'구현 방식과 사용 흐름 정리',feasibility:'핵심 기술 검토',slides:'발표와 보고서 구성',custom:'직접 추가'};

export function mountGoalPlanner(root,{opening,projectType,owner,full=false,cached,remember=()=>{},save,suggest,locate,openSlides,t,esc,icon}){
 if(!root)return {dispose(){},dirty:()=>false};
 let state=cached||{board:structuredClone(scheduleOf(opening.board)),revision:opening.board?.revision||0,editId:null},busy=false,error='',disposed=false,adjusting=false,adding=false;
 const board=()=>state.board,goals=()=>board().goals||[],editing=()=>goals().find(g=>g.id===state.editId),keep=()=>remember(structuredClone(state));
 const presets=()=>Object.entries(GOAL_PRESETS).map(([id,p])=>`<button type="button" data-goal-preset="${id}"><span class="goal-preset-icon">${icon({proposal:'problem',implementation:'solution',mvp:'check',custom:'edit'}[id])}</span><strong>${t(p.title)}</strong><span>${t(PRESET_DESCRIPTIONS[id])}</span>${icon('next')}</button>`).join('');
 const context=()=>({...opening,board:board()}),message=()=>error?`<p class="goal-error" role="alert">${esc(error)}</p>`:'';
 async function persist(proceed=false){
  busy=true;error='';render();
  try{const result=await save({kind:'board',value:board(),expectedRevision:state.revision},{proceed});if(disposed)return;state={board:structuredClone(scheduleOf(result.board)),revision:result.board.revision,editId:null};remember(null);render();}
  catch(err){if(!disposed){error=err.message;render();}}finally{busy=false;if(!disposed)render();}
 }
 function fitFields(){for(const el of root.querySelectorAll('textarea')){el.style.height='auto';el.style.height=(el.scrollHeight+2)+'px';}}
 function render(){
  const goal=activeGoal(context(),projectType),g=editing();
  if(g){
   const tasks=g.checks.map(c=>{const label=t(PREPARATION_LABELS[c.type]),scoped=['implementation','feasibility'].includes(c.type),meta=[...(!c.required?[t('여유가 되면')]:[]),...(scoped?[t(c.scope==='all'?'선택한 해결법 모두':'하나 이상의 해결법')]:[])];return `<li><div class="goal-task-line"><span class="goal-task-icon">${icon(TASK_ICONS[c.type])}</span><div>${c.type==='custom'?`<textarea data-goal-custom rows="1" aria-label="${t('직접 적은 준비 내용')}" maxlength="200" placeholder="${t('준비할 내용을 적어 주세요')}">${esc(c.text||'')}</textarea>`:`<strong>${label}</strong>`}${!adjusting&&meta.length?`<p>${meta.join(' / ')}</p>`:''}</div>${adjusting?`<button type="button" class="goal-task-remove" data-goal-remove-check="${c.type}" aria-label="${esc(t('{item} 빼기',{item:label}))}" title="${t('빼기')}">${icon('close')}</button>`:''}</div>${adjusting?`<div class="goal-task-options"><label><span>${t('준비 수준')}</span><select data-goal-required="${c.type}"><option value="true" ${c.required?'selected':''}>${t('꼭 준비')}</option><option value="false" ${!c.required?'selected':''}>${t('여유가 되면')}</option></select></label>${scoped?`<label><span>${t('적용할 해결법')}</span><select data-goal-scope="${c.type}"><option value="all" ${c.scope==='all'?'selected':''}>${t('선택한 해결법 모두')}</option><option value="any" ${c.scope==='any'?'selected':''}>${t('하나 이상의 해결법')}</option></select></label>`:''}</div>`:''}</li>`;}).join('');
   const available=Object.keys(GOAL_CHECKS).filter(type=>!g.checks.some(c=>c.type===type));
   root.innerHTML=`<section class="goal-editor"><header><h3>${t(adjusting?'준비할 내용을 바꿔요':'이 목표로 준비할까요?')}</h3></header><label class="goal-title-field"><span class="sr-only">${t('준비 목표')}</span><textarea data-goal-field="title" rows="1" maxlength="100" placeholder="${t('예: 중간 발표에서 구현 계획 설명하기')}">${esc(g.title)}</textarea></label><label class="goal-event-field">${icon('calendar')}<select data-goal-field="eventId" aria-label="${t('관련 일정')}"><option value="">${t('일정 연결 (선택)')}</option>${board().events.map(e=>`<option value="${esc(e.id)}" ${g.eventId===e.id?'selected':''}>${esc(e.date+' '+e.title)}</option>`).join('')}</select></label><div class="goal-task-heading"><h4>${t('이렇게 준비해요')}</h4>${adjusting?`<button type="button" class="text" data-goal-suggest ${busy?'disabled':''}>${icon('spark')} ${t('준비 항목 추천')}</button>`:`<button type="button" class="text" data-goal-adjust>${t('바꾸기')}</button>`}</div><ul class="goal-task-list">${tasks}</ul>${adjusting&&available.length?`${adding?`<div class="goal-add-options">${available.map(type=>`<button type="button" data-goal-add-check="${type}">${icon(TASK_ICONS[type])}${t(PREPARATION_LABELS[type])}</button>`).join('')}</div>`:`<button type="button" class="goal-add-task text" data-goal-add>${icon('plus')}${t('준비할 내용 추가')}</button>`}`:''}${message()}<footer>${owner&&opening.board?.goals?.some(x=>x.id===g.id)?`<button type="button" class="text" data-goal-remove>${t('목표 지우기')}</button>`:''}<button type="button" class="text" data-goal-cancel>${t('취소')}</button>${adjusting?`<button type="button" class="primary" data-goal-review>${t('목표 확인하기')} ${icon('next')}</button>`:`<button type="button" class="primary" data-goal-save ${busy?'disabled':''}>${t('이 목표로 논의하기')} ${icon('next')}</button>`}</footer></section>`;
  }else if(!goal){
   root.innerHTML=`<section class="goal-start"><header><h3>${t(owner?'이번에 마칠 일을 골라 주세요':'아직 준비 목표가 없어요')}</h3><p>${t(owner?'목표에 맞춰 다음 논의를 찾아드려요.':'프로젝트 소유자가 목표를 정하면 여기서 확인할 수 있어요.')}</p></header>${owner?`<div class="goal-presets">${presets()}</div>`:''}</section>`;
  }else{
   const states=goalStates(context(),projectType),required=goal.checks.some(c=>c.required)?goal.checks.filter(c=>c.required):goal.checks,done=required.filter(c=>c.status==='met').length;
   root.innerHTML=`<section class="goal-overview${goal.complete?' is-complete':''}"><header><span class="goal-start-icon">${icon(goal.complete?'check':'map')}</span><div><span class="goal-eyebrow">${t('이번 준비 목표')}</span><h3 data-content-text>${esc(goal.title)}</h3>${goal.event?`<p class="goal-date">${icon('calendar')} ${esc(goal.event.date)} <span data-content-text>${esc(goal.event.title)}</span></p>`:''}</div>${owner?`<button type="button" class="text" data-goal-edit>${icon('edit')} ${t('수정')}</button>`:''}</header><details><summary>${t('준비 상태 확인')}<span class="goal-count" aria-label="${esc(t('필요한 조건 {total}개 중 {done}개 확인',{total:required.length,done}))}">${done}/${required.length}</span></summary><ul class="goal-state-list">${goal.checks.map(c=>`<li class="goal-state-${c.status}"><span class="goal-state-icon">${icon(c.status==='met'?'check':c.ready?'info':'circle')}</span><div><strong ${c.type==='custom'?'data-content-text':''}>${esc(c.text||t(GOAL_CHECKS[c.type]))}</strong><p>${t(c.status==='met'?'확인했어요':c.stale?'관련 판단이 바뀌었어요. 다시 확인해 주세요.':c.ready?'내용이 모였어요. 팀에서 확인해 주세요.':'관련 내용을 더 준비해야 해요.')}${!c.required?' '+t('있으면 좋아요'):''}</p>${['implementation','feasibility'].includes(c.type)?`<small>${t(c.scope==='all'?'선택한 해결법 모두':'하나 이상의 해결법')}</small>`:''}</div>${owner&&c.ready&&c.status!=='met'?`<button type="button" data-goal-confirm="${c.type}">${t('확인')}</button>`:c.type==='slides'?`<button type="button" class="text" data-goal-slides>${t('보기')}</button>`:c.refs.length?`<button type="button" class="text" data-goal-locate="${esc(c.refs[0])}">${t('보기')}</button>`:''}</li>`).join('')}</ul></details>${full?`<footer class="goal-manage">${states.length>1?`<select aria-label="${t('준비 목표')}" data-goal-focus ${owner?'':'disabled'}>${states.map(g=>`<option value="${esc(g.id)}" ${goal.id===g.id?'selected':''}>${esc(g.title)}</option>`).join('')}</select>`:''}${owner&&states.length<10?`<button type="button" class="text" data-goal-new aria-label="${t('다음 목표 추가')}" title="${t('다음 목표 추가')}">${icon('plus')}</button>`:''}</footer>`:''}${message()}</section>`;
  }
  fitFields();if(busy)root.querySelectorAll('button,input,select,textarea').forEach(el=>el.disabled=true);
 }
 function input(e){const g=editing(),el=e.target;if(!g)return;
  if(el.dataset.goalField){g[el.dataset.goalField]=el.dataset.goalField==='eventId'?(el.value||null):el.value;g.checks.forEach(c=>delete c.confirmation);keep();}
  if(el.hasAttribute('data-goal-custom')){const c=g.checks.find(c=>c.type==='custom');c.text=el.value;delete c.confirmation;keep();}fitFields();
 }
 async function change(e){const el=e.target,g=editing();
  for(const [field,key] of [['goalScope','scope'],['goalRequired','required']])if(el.dataset[field]&&g){const c=g.checks.find(c=>c.type===el.dataset[field]);c[key]=key==='required'?el.value==='true':el.value;delete c.confirmation;keep();}
  if(el.hasAttribute('data-goal-focus')&&owner){board().focusGoalId=el.value;await persist();}
 }
 async function click(e){const el=e.target.closest('button');if(!el||!root.contains(el)||busy)return;e.stopPropagation();
  const goal=activeGoal(context(),projectType);
  if(el.hasAttribute('data-goal-slides')){openSlides();return;}
  if(el.dataset.goalLocate){locate(el.dataset.goalLocate);return;}
  if(!owner)return;
  if(el.dataset.goalPreset){adjusting=false;adding=false;const id=state.editId||'plan:'+crypto.randomUUID(),next=newGoal(el.dataset.goalPreset,id);next.title=t(next.title);next.checks.forEach(c=>{if(c.text)c.text=t(c.text);});board().goals=[...goals().filter(g=>g.id!==id),next];board().focusGoalId=id;state.editId=id;keep();render();return;}
  if(el.hasAttribute('data-goal-adjust')){adjusting=true;adding=false;render();return;}
  if(el.hasAttribute('data-goal-review')){if(!editing().checks.length){error=t('준비할 내용을 하나 이상 추가해 주세요.');render();return;}error='';adjusting=false;adding=false;render();return;}
  if(el.hasAttribute('data-goal-add')){adding=true;render();return;}
  if(el.dataset.goalAddCheck){const type=el.dataset.goalAddCheck;if(!Object.hasOwn(GOAL_CHECKS,type)||editing().checks.some(c=>c.type===type))return;editing().checks.push({type,required:true,scope:'all',...(type==='custom'?{text:''}:{})});adding=false;keep();render();root.querySelector(type==='custom'?'[data-goal-custom]':`[data-goal-required="${type}"]`)?.focus();return;}
  if(el.dataset.goalRemoveCheck){editing().checks=editing().checks.filter(c=>c.type!==el.dataset.goalRemoveCheck);keep();render();root.querySelector('[data-goal-add]')?.focus();return;}
  if(el.hasAttribute('data-goal-new')){adjusting=false;adding=false;const next=newGoal('custom','plan:'+crypto.randomUUID());board().goals=[...goals(),next];state.editId=next.id;keep();render();return;}
  if(el.hasAttribute('data-goal-edit')){adjusting=false;adding=false;state.editId=goal.id;keep();render();return;}
  if(el.hasAttribute('data-goal-cancel')){state={board:structuredClone(scheduleOf(opening.board)),revision:opening.board?.revision||0,editId:null};remember(null);error='';render();return;}
  if(el.hasAttribute('data-goal-remove')){board().goals=goals().filter(g=>g.id!==state.editId);board().focusGoalId=goals()[0]?.id||null;await persist();return;}
  if(el.dataset.goalConfirm){const c=goals().find(g=>g.id===goal.id).checks.find(c=>c.type===el.dataset.goalConfirm);c.confirmation=goalStamp(opening);await persist();return;}
  if(el.hasAttribute('data-goal-save')){const g=editing();if(!g?.title?.trim()||!g.checks.length||g.checks.some(c=>c.type==='custom'&&!c.text?.trim())){error=t('목표와 준비할 내용을 입력해 주세요.');render();return;}board().focusGoalId=g.id;await persist(true);return;}
  if(el.hasAttribute('data-goal-suggest')){const g=editing();if(!g.title?.trim()){error=t('준비 목표를 먼저 적어 주세요.');render();return;}busy=true;error='';render();try{const result=await suggest(g.title);if(disposed)return;if(result.checks.length)g.checks=g.checks.filter(c=>c.type!=='custom'||c.text?.trim());for(const type of result.checks)if(!g.checks.some(c=>c.type===type))g.checks.push({type,required:true,scope:'all'});if(!result.checks.length)error=t('목표에 맞는 준비 항목을 찾지 못했어요. 직접 추가해 주세요.');keep();}catch(err){if(!disposed)error=err.message;}finally{busy=false;if(!disposed)render();}}
 }
 globalThis.addEventListener?.('resize',fitFields);root.addEventListener('input',input);root.addEventListener('change',change);root.addEventListener('click',click);render();
 return {dirty:()=>!!state.editId,dispose(){disposed=true;globalThis.removeEventListener?.('resize',fitFields);root.removeEventListener('input',input);root.removeEventListener('change',change);root.removeEventListener('click',click);}};
}
