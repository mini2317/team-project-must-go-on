import {GOAL_TOPICS,GOAL_ICONS,newGoal} from '../functions/goal-planning.mjs';
import {scheduleOf,validDate,addEvents} from '../functions/schedule.mjs';
import {mountScheduleImport} from './schedule-import.mjs';

export function mountGoalPlanner(root,{opening,owner,cached,remember=()=>{},save,creation=false,projectPurpose=false,onBack,onCancel,onBusy=()=>{},t,esc,icon}){
 if(!root)return {dispose(){},dirty:()=>false};
 const state=cached||{board:structuredClone(scheduleOf(opening.board)),revision:opening.board?.revision||0,editId:null};
 const original=state.board.goals?.find(g=>g.id===state.editId);
 state.purpose??={id:original?.id||'plan:'+crypto.randomUUID(),eventId:original?.eventId||null};
 state.checks??=structuredClone(original?.checks||(projectPurpose&&state.board.purpose?newGoal(state.board.purpose,'').checks:[]));state.events??=structuredClone(state.board.events);state.targets??={};state.goalIds??={};
 const event=state.board.events.find(e=>e.id===state.purpose.eventId);let busy=false,error='',disposed=false;
 const keep=()=>remember(structuredClone(state));
 const checkChoices=(checks,eventId='')=>`<div class="goal-check-choices" role="group" aria-label="${t(eventId||event?'이번 일정에서 어떤 상태에 도달하고 싶나요?':'프로젝트 전체 목표')}">${Object.entries(GOAL_TOPICS).map(([type,label])=>`<button type="button" data-goal-check="${type}" data-goal-event="${esc(eventId)}" aria-pressed="${checks.some(c=>c.type===type)}">${icon(GOAL_ICONS[type])}<span>${t(label)}</span></button>`).join('')}</div>${checks.some(c=>c.type==='custom')?`<input class="goal-custom" data-goal-custom data-goal-event="${esc(eventId)}" maxlength="200" aria-label="${t('직접 정한 목표')}" placeholder="${t('예: 실제 기기에서 핵심 기능 시연')}" value="${esc(checks.find(c=>c.type==='custom').text||'')}">`:''}`;
 function render(){
  if(disposed)return;
  // Creation (D206): the two ways to add dates sit together on top, dates follow as cards, an empty list says what to do.
  const dates=`<div class="purpose-dates"><div class="purpose-date-tools"><button type="button" class="purpose-tool" data-purpose-add ${state.events.length>=30?'disabled':''}>${icon('plus')}${t('일정 추가')}</button><button type="button" class="purpose-tool goal-import" data-goal-import>${icon('file')}${t('PDF에서 가져오기')}</button></div>${state.events.map((e,i)=>`<section class="creation-date-goal"><div class="purpose-date-row"><label>${t('일정 이름')}<input data-purpose-event="${i}" data-event-key="title" maxlength="100" value="${esc(e.title)}" placeholder="${t('예: 중간 발표')}"></label><label>${t('날짜')}<input type="date" data-purpose-event="${i}" data-event-key="date" value="${esc(e.date)}"></label><button type="button" class="icon-button" data-purpose-remove="${i}" aria-label="${esc(t('{name} 빼기',{name:e.title||t('일정')}))}">${icon('close')}</button></div><h4>${t('이번 일정에서 어떤 상태에 도달하고 싶나요?')}</h4>${checkChoices(state.targets[e.id]||[],e.id)}</section>`).join('')}${!state.events.length?`<div class="creation-dates-empty">${icon('calendar')}<p>${t('아직 일정이 없어요. 직접 추가하거나 강의계획서 PDF에서 가져올 수 있어요.')}</p></div>`:''}</div>`;
  root.innerHTML=`<section class="goal-editor purpose-editor"><header>${!creation&&event?`<p class="purpose-context">${esc(event.title)} / ${esc(event.date)}</p>`:''}<h3 id="purpose-question">${t(creation?'일정과 목표':event?'이번 일정에서 어떤 상태에 도달하고 싶나요?':'프로젝트에서 무엇을 해냈으면 좋겠나요?')}</h3>${creation?`<p class="purpose-intro">${t('날짜마다 그때까지 도달하고 싶은 상태를 골라요. 일정은 나중에 추가해도 괜찮아요.')}</p>`:''}</header>${owner?`${creation?dates:checkChoices(state.checks)}${error?`<p class="goal-error" role="alert">${esc(error)}</p>`:''}<footer><button type="button" class="${creation?'goal-previous':'text'}" ${creation?'data-goal-back':'data-goal-cancel'}>${creation?icon('back'):''}${t(creation?'이전':'취소')}</button><button type="button" class="primary" data-goal-save>${t(busy?'저장 중…':creation?'만들기':'저장')}${busy?'':icon('next')}</button></footer>`:`<p>${t('프로젝트 소유자가 목표를 정하면 여기서 확인할 수 있어요.')}</p>`}<div data-goal-import-host></div></section>`;
  if(busy)root.querySelectorAll('button,input,textarea,select').forEach(el=>el.disabled=true);
 }
 const titleOf=checks=>checks.map(c=>c.text||GOAL_TOPICS[c.type]).join(', ').slice(0,100);
 const goal=(checks,id,eventId)=>({id,kind:'purpose',title:titleOf(checks),eventId,checks:structuredClone(checks)});
 async function persist(){
  const events=state.events.filter(e=>e.title.trim()||e.date||state.targets[e.id]?.length),checks=creation?[...state.checks,...events.flatMap(e=>state.targets[e.id]||[])]:state.checks;
  if(!creation&&!checks.length||checks.some(c=>c.type==='custom'&&!c.text?.trim())){error=t('목표를 고르고 직접 정한 조건을 확인해 주세요.');render();return;}
  if(events.some(e=>!e.title.trim()||!validDate(e.date))){error=t('일정의 이름과 날짜를 확인해 주세요.');render();return;}
  const board=structuredClone(state.board);board.events=events.map(e=>({...e,title:e.title.trim()}));
  board.goals=(board.goals||[]).filter(g=>g.id!==original?.id);
  if(creation){
   if(state.checks.length)board.goals.push(goal(state.checks,state.purpose.id,null));
   for(const e of events){const selected=state.targets[e.id]||[];if(selected.length){state.goalIds[e.id]??='plan:'+crypto.randomUUID();board.goals.push(goal(selected,state.goalIds[e.id],e.id));}}
   board.focusGoalId=board.goals.find(g=>g.eventId)?.id||board.goals[0]?.id||null;
  }else{
   const value=original?{...structuredClone(original),checks:structuredClone(state.checks)}:goal(state.checks,state.purpose.id,state.purpose.eventId||null);
   if(original?.kind==='purpose'&&original.title===titleOf(original.checks))value.title=titleOf(state.checks);
   value.eventId=state.purpose.eventId||null;if(value.eventId!==original?.eventId)value.checks.forEach(c=>delete c.confirmation);board.goals.push(value);board.focusGoalId=value.id;if(projectPurpose)board.purpose=null;
  }
  if(board.goals.length>10){error=t('목표는 10개까지 정할 수 있어요.');render();return;}
  busy=true;onBusy(true);error='';keep();render();
  try{const result=await save({kind:'board',value:board,expectedRevision:state.revision});if(!disposed){state.board=structuredClone(scheduleOf(result.board));state.revision=result.board.revision;remember(null);onCancel?.();}}
  catch(err){if(!disposed)error=err.message;}finally{busy=false;if(!disposed){onBusy(false);render();}}
 }
 const checksFor=el=>el.dataset.goalEvent?(state.targets[el.dataset.goalEvent]??=[]):state.checks;
 function input(e){const el=e.target;if(el.hasAttribute('data-goal-custom'))checksFor(el).find(c=>c.type==='custom').text=el.value;else if(el.dataset.purposeEvent!==undefined)state.events[+el.dataset.purposeEvent][el.dataset.eventKey]=el.value;else return;keep();}
 async function click(e){const el=e.target.closest('button');if(!el||!root.contains(el)||busy)return;e.stopPropagation();if(!owner)return;
  if(el.dataset.goalCheck){const checks=checksFor(el),type=el.dataset.goalCheck,i=checks.findIndex(c=>c.type===type);if(i>=0)checks.splice(i,1);else checks.push(structuredClone((!creation&&original?.checks.find(c=>c.type===type))||{type,required:true,scope:'all',...(type==='custom'?{text:''}:{})}));keep();error='';render();root.querySelector(`[data-goal-check="${type}"][data-goal-event="${el.dataset.goalEvent||''}"]`)?.focus();return;}
  if(el.hasAttribute('data-goal-back')){keep();onBack();return;}if(el.hasAttribute('data-goal-cancel')){onCancel?.();return;}
  if(el.hasAttribute('data-goal-save')){await persist();return;}
  if(el.hasAttribute('data-purpose-add')){state.events.push({id:'event:'+crypto.randomUUID(),title:'',date:''});keep();render();return;}
  if(el.dataset.purposeRemove!==undefined){const [removed]=state.events.splice(+el.dataset.purposeRemove,1);delete state.targets[removed.id];delete state.goalIds[removed.id];keep();render();return;}
  if(el.hasAttribute('data-goal-import'))mountScheduleImport(root.querySelector('[data-goal-import-host]'),{t,esc,icon,onAdd:events=>{if(disposed)return;const before=new Set(state.events.map(e=>e.id));state.events=addEvents(state.events,events);
   // Goals Jev suggested for an imported date become that date's targets; they can still be changed here.
   for(const e of state.events.filter(e=>!before.has(e.id))){const picked=events.find(x=>x.date===e.date&&x.title.trim()===e.title);if(picked?.checks?.length)state.targets[e.id]=picked.checks.map(type=>({type,required:true,scope:'all'}));}
   keep();error='';render();}});
 }
 root.addEventListener('input',input);root.addEventListener('click',click);render();
 return {dirty:()=>JSON.stringify(state.events)!==JSON.stringify(state.board.events)||(creation?Object.values(state.targets).some(c=>c.length):JSON.stringify(state.checks)!==JSON.stringify(original?.checks||[])),dispose(){disposed=true;root.removeEventListener('input',input);root.removeEventListener('click',click);}};
}
