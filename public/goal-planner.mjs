import {newGoal,GOAL_PRESETS,PROJECT_PURPOSES} from '../functions/goal-planning.mjs';
import {scheduleOf,validDate,addEvents} from '../functions/schedule.mjs';
import {mountScheduleImport} from './schedule-import.mjs';

export function mountGoalPlanner(root,{opening,owner,cached,remember=()=>{},save,suggest,creation=false,projectPurpose=false,onBack,onCancel,onBusy=()=>{},t,esc,icon}){
 if(!root)return {dispose(){},dirty:()=>false};
 const state=cached||{board:structuredClone(scheduleOf(opening.board)),revision:opening.board?.revision||0,editId:null};
 const choosingPurpose=creation||projectPurpose;state.kind??=state.board.purpose||null;
 const original=state.board.goals?.find(g=>g.id===state.editId);
 state.purpose??={id:original?.id||'plan:'+crypto.randomUUID(),title:original?.title||'',eventId:original?.eventId||null};
 state.events??=structuredClone(state.board.events);const event=state.board.events.find(e=>e.id===state.purpose.eventId);let busy=false,error='',disposed=false;
 const descriptions={proposal:'해결할 문제와 해결 방향을 정합니다.',implementation:'구현 방식과 사용할 기술을 정합니다.',mvp:'핵심 기능을 직접 구현합니다.'};
 const choices=()=>`<fieldset class="project-purpose-choices" aria-labelledby="purpose-question">${PROJECT_PURPOSES.map(kind=>`<label><input type="radio" name="projectPurpose" data-purpose-kind value="${kind}" ${state.kind===kind?'checked':''}><span><strong>${t(GOAL_PRESETS[kind].title)}</strong><small>${t(descriptions[kind])}</small></span></label>`).join('')}</fieldset>`;
 const keep=()=>remember(structuredClone(state));
 function render(){
  if(disposed)return;
  root.innerHTML=`<section class="goal-editor purpose-editor"><header>${event?`<p class="purpose-context">${esc(event.title)} / ${esc(event.date)}</p>`:''}<h3 id="purpose-question">${t(event?'이때까지 무엇을 해낼 수 있으면 좋을까요?':choosingPurpose?'어떤 결과물을 만드나요?':'무엇을 해낼 수 있으면 좋을까요?')}</h3></header>${owner?`${choosingPurpose?choices():`<textarea class="purpose-input" data-goal-title maxlength="100" rows="3" aria-labelledby="purpose-question" placeholder="${t('예: 해결법이 왜 필요하고 어떻게 구현할 수 있는지 설명할 수 있어요.')}">${esc(state.purpose.title)}</textarea>`}${creation?`<section class="purpose-dates"><header><h4>${t('발표와 제출 일정')}</h4><button type="button" class="text goal-import" data-goal-import>${icon('file')}${t('PDF에서 가져오기')}</button></header>${state.events.map((e,i)=>`<div class="purpose-date-row"><label>${t('일정 이름')}<input data-purpose-event="${i}" data-event-key="title" maxlength="100" value="${esc(e.title)}" placeholder="${t('예: 중간 발표')}"></label><label>${t('날짜')}<input type="date" data-purpose-event="${i}" data-event-key="date" value="${esc(e.date)}"></label><button type="button" class="icon-button" data-purpose-remove="${i}" aria-label="${esc(t('{name} 빼기',{name:e.title||t('일정')}))}">${icon('close')}</button></div>`).join('')}<button type="button" class="text goal-add-entry" data-purpose-add ${state.events.length>=30?'disabled':''}>${icon('plus')}${t('일정 추가')}</button></section>`:''}${error?`<p class="goal-error" role="alert">${esc(error)}</p>`:''}<footer><button type="button" class="${creation?'goal-previous':'text'}" ${creation?'data-goal-back':'data-goal-cancel'}>${creation?icon('back'):''}${t(creation?'이전':'취소')}</button><button type="button" class="primary" data-goal-save>${t(busy?(choosingPurpose?'저장 중…':'목적을 살펴보는 중…'):creation?'만들기':'저장')}${busy?'':icon('next')}</button></footer>`:`<p>${t('프로젝트 소유자가 목표를 정하면 여기서 확인할 수 있어요.')}</p>`}<div data-goal-import-host></div></section>`;
  if(busy)root.querySelectorAll('button,input,textarea,select').forEach(el=>el.disabled=true);
 }
 async function persist(){
  const title=state.purpose.title.trim(),events=state.events.filter(e=>e.title.trim()||e.date);
  if(!choosingPurpose&&!title||events.some(e=>!e.title.trim()||!validDate(e.date))){error=t('목적과 일정의 이름, 날짜를 확인해 주세요.');render();return;}
  const board=structuredClone(state.board);board.goals=(board.goals||[]).filter(g=>g.id!==original?.id);board.events=events.map(e=>({...e,title:e.title.trim()}));
  if(choosingPurpose)board.purpose=state.kind||null;
  busy=true;onBusy(true);error='';render();
  try{
   if(!choosingPurpose&&title){
    const unchanged=original?.title===title;
    let goal=unchanged&&original.checks.length?structuredClone(original):newGoal('purpose',state.purpose.id);
    if(!unchanged||!goal.checks.length){
     // Keep failed or ambiguous interpretation empty rather than inventing a checklist.
     if(state.interpreted?.title!==title){let checks=[];try{checks=(await suggest(title)).checks;}catch{}if(disposed)return;state.interpreted={title,checks};keep();}
     goal.checks=state.interpreted.checks.map(type=>({type,required:true,scope:'all'}));
    }
    goal.title=title;goal.eventId=state.purpose.eventId||(creation&&events.length===1?events[0].id:null);if(goal.eventId!==original?.eventId)goal.checks.forEach(c=>delete c.confirmation);board.goals.push(goal);
   }
   if(!projectPurpose)board.focusGoalId=board.goals.some(g=>g.id===state.board.focusGoalId)?state.board.focusGoalId:board.goals[0]?.id||null;
   const result=await save({kind:'board',value:board,expectedRevision:state.revision});if(!disposed){state.board=structuredClone(scheduleOf(result.board));state.revision=result.board.revision;remember(null);onCancel?.();}
  }catch(err){if(!disposed)error=err.message;}finally{busy=false;if(!disposed){onBusy(false);render();}}
 }
 function input(e){const el=e.target;if(el.hasAttribute('data-purpose-kind'))state.kind=el.value;else if(el.hasAttribute('data-goal-title'))state.purpose.title=el.value;else if(el.dataset.purposeEvent!==undefined)state.events[+el.dataset.purposeEvent][el.dataset.eventKey]=el.value;else return;keep();}
 function changed(e){if(e.target.hasAttribute('data-purpose-kind'))input(e);else if(e.target.dataset.purposeEvent!==undefined){input(e);render();}}
 async function click(e){const el=e.target.closest('button');if(!el||!root.contains(el)||busy)return;e.stopPropagation();if(!owner)return;
  if(el.hasAttribute('data-goal-back')){keep();onBack();return;}if(el.hasAttribute('data-goal-cancel')){onCancel?.();return;}
  if(el.hasAttribute('data-goal-save')){await persist();return;}
  if(el.hasAttribute('data-purpose-add')){state.events.push({id:'event:'+crypto.randomUUID(),title:'',date:''});keep();render();return;}
  if(el.dataset.purposeRemove!==undefined){const [removed]=state.events.splice(+el.dataset.purposeRemove,1);if(state.purpose.eventId===removed.id)state.purpose.eventId=null;keep();render();return;}
  if(el.hasAttribute('data-goal-import'))mountScheduleImport(root.querySelector('[data-goal-import-host]'),{t,esc,icon,onAdd:events=>{if(disposed)return;state.events=addEvents(state.events,events);keep();error='';render();}});
 }
 root.addEventListener('input',input);root.addEventListener('change',changed);root.addEventListener('click',click);render();
 return {dirty:()=>choosingPurpose?state.kind!==(state.board.purpose||null)||JSON.stringify(state.events)!==JSON.stringify(state.board.events):state.purpose.title!==(original?.title||'')||JSON.stringify(state.events)!==JSON.stringify(state.board.events)||state.purpose.eventId!==(original?.eventId||null),dispose(){disposed=true;root.removeEventListener('input',input);root.removeEventListener('change',changed);root.removeEventListener('click',click);}};
}
