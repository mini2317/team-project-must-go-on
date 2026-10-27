import {newGoal} from '../functions/goal-planning.mjs';
import {scheduleOf,validDate,addEvents} from '../functions/schedule.mjs';
import {mountScheduleImport} from './schedule-import.mjs';

export function mountGoalPlanner(root,{opening,owner,cached,remember=()=>{},save,suggest,creation=false,onBack,onCancel,t,esc,icon}){
 if(!root)return {dispose(){},dirty:()=>false};
 const state=cached||{board:structuredClone(scheduleOf(opening.board)),revision:opening.board?.revision||0,editId:null};
 const original=state.board.goals?.find(g=>g.id===state.editId);
 state.purpose??={id:original?.id||'plan:'+crypto.randomUUID(),title:original?.title||'',eventId:original?.eventId||null};
 state.events??=structuredClone(state.board.events);let busy=false,error='',disposed=false;
 const keep=()=>remember(structuredClone(state));
 function render(){
  if(disposed)return;
  root.innerHTML=`<section class="goal-editor purpose-editor"><header><h3 id="purpose-question">${t(creation?'이번 프로젝트로 무엇을 이루고 싶나요?':'이번에 이루려는 것은 무엇인가요?')}</h3></header>${owner?`<textarea class="purpose-input" data-goal-title maxlength="100" rows="3" aria-labelledby="purpose-question" placeholder="${t('예: 중간 발표에서 우리 해결법의 필요성과 구현 가능성을 설득하고 싶어요.')}">${esc(state.purpose.title)}</textarea>${creation?`<section class="purpose-dates"><header><h4>${t('발표와 제출 일정')}</h4><button type="button" class="text goal-import" data-goal-import>${icon('file')}${t('PDF에서 가져오기')}</button></header>${state.events.map((e,i)=>`<div class="purpose-date-row"><label>${t('일정 이름')}<input data-purpose-event="${i}" data-event-key="title" maxlength="100" value="${esc(e.title)}" placeholder="${t('예: 중간 발표')}"></label><label>${t('날짜')}<input type="date" data-purpose-event="${i}" data-event-key="date" value="${esc(e.date)}"></label><button type="button" class="icon-button" data-purpose-remove="${i}" aria-label="${esc(t('{name} 빼기',{name:e.title||t('일정')}))}">${icon('close')}</button></div>`).join('')}<button type="button" class="text goal-add-entry" data-purpose-add ${state.events.length>=30?'disabled':''}>${icon('plus')}${t('일정 추가')}</button></section>`:''}${state.events.length&&(!creation||state.events.length>1)?`<label class="purpose-related">${t('함께 준비할 일정 (선택)')}<select data-purpose-related><option value="">${t('연결하지 않음')}</option>${state.events.filter(e=>e.title.trim()&&e.date).map(e=>`<option value="${esc(e.id)}" ${state.purpose.eventId===e.id?'selected':''}>${esc(e.title)} / ${esc(e.date)}</option>`).join('')}</select></label>`:''}${error?`<p class="goal-error" role="alert">${esc(error)}</p>`:''}<footer>${original?`<button type="button" class="text" data-goal-remove>${t('목적 지우기')}</button>`:''}<button type="button" class="${creation?'goal-previous':'text'}" ${creation?'data-goal-back':'data-goal-cancel'}>${creation?icon('back'):''}${t(creation?'이전':'취소')}</button><button type="button" class="primary" data-goal-save>${t(busy?'목적을 살펴보는 중…':creation?'만들기':'저장')}${busy?'':icon('next')}</button></footer>`:`<p>${t('프로젝트 소유자가 목표를 정하면 여기서 확인할 수 있어요.')}</p>`}<div data-goal-import-host></div></section>`;
  if(busy)root.querySelectorAll('button,input,textarea,select').forEach(el=>el.disabled=true);
 }
 async function persist(remove=false){
  const title=state.purpose.title.trim(),events=state.events.filter(e=>e.title.trim()||e.date);
  if(!remove&&(!creation&&!title||events.some(e=>!e.title.trim()||!validDate(e.date)))){error=t('목적과 일정의 이름, 날짜를 확인해 주세요.');render();return;}
  const board=structuredClone(state.board);board.goals=(board.goals||[]).filter(g=>g.id!==original?.id);board.events=events.map(e=>({...e,title:e.title.trim()}));
  busy=true;error='';render();
  try{
   if(!remove&&title){
    const unchanged=original?.title===title;
    let goal=unchanged&&original.checks.length?structuredClone(original):newGoal('purpose',state.purpose.id);
    if(!unchanged||!goal.checks.length){
     // Keep failed or ambiguous interpretation empty rather than inventing a checklist.
     if(state.interpreted?.title!==title){let checks=[];try{checks=(await suggest(title)).checks;}catch{}if(disposed)return;state.interpreted={title,checks};keep();}
     goal.checks=state.interpreted.checks.map(type=>({type,required:true,scope:'all'}));
    }
    goal.title=title;goal.eventId=state.purpose.eventId||(creation&&events.length===1?events[0].id:null);if(goal.eventId!==original?.eventId)goal.checks.forEach(c=>delete c.confirmation);board.goals.push(goal);
   }
   board.focusGoalId=board.goals.some(g=>g.id===state.board.focusGoalId)?state.board.focusGoalId:board.goals[0]?.id||null;
   const result=await save({kind:'board',value:board,expectedRevision:state.revision});if(!disposed){state.board=structuredClone(scheduleOf(result.board));state.revision=result.board.revision;remember(null);onCancel?.();}
  }catch(err){if(!disposed)error=err.message;}finally{busy=false;if(!disposed)render();}
 }
 function input(e){const el=e.target;if(el.hasAttribute('data-goal-title'))state.purpose.title=el.value;else if(el.dataset.purposeEvent!==undefined)state.events[+el.dataset.purposeEvent][el.dataset.eventKey]=el.value;else if(el.hasAttribute('data-purpose-related'))state.purpose.eventId=el.value||null;else return;keep();}
 function changed(e){if(e.target.hasAttribute('data-purpose-related'))input(e);else if(e.target.dataset.purposeEvent!==undefined){input(e);render();}}
 async function click(e){const el=e.target.closest('button');if(!el||!root.contains(el)||busy)return;e.stopPropagation();if(!owner)return;
  if(el.hasAttribute('data-goal-back')){keep();onBack();return;}if(el.hasAttribute('data-goal-cancel')){onCancel?.();return;}
  if(el.hasAttribute('data-goal-save')){await persist();return;}if(el.hasAttribute('data-goal-remove')){await persist(true);return;}
  if(el.hasAttribute('data-purpose-add')){state.events.push({id:'event:'+crypto.randomUUID(),title:'',date:''});keep();render();return;}
  if(el.dataset.purposeRemove!==undefined){const [removed]=state.events.splice(+el.dataset.purposeRemove,1);if(state.purpose.eventId===removed.id)state.purpose.eventId=null;keep();render();return;}
  if(el.hasAttribute('data-goal-import'))mountScheduleImport(root.querySelector('[data-goal-import-host]'),{t,esc,icon,onAdd:events=>{if(disposed)return;state.events=addEvents(state.events,events);keep();error='';render();}});
 }
 root.addEventListener('input',input);root.addEventListener('change',changed);root.addEventListener('click',click);render();
 return {dirty:()=>state.purpose.title!==(original?.title||'')||JSON.stringify(state.events)!==JSON.stringify(state.board.events)||state.purpose.eventId!==(original?.eventId||null),dispose(){disposed=true;root.removeEventListener('input',input);root.removeEventListener('change',changed);root.removeEventListener('click',click);}};
}
