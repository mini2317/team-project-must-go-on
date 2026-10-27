import {deliverableGoal} from '../functions/goal-planning.mjs';
import {scheduleOf,validDate} from '../functions/schedule.mjs';
import {mountScheduleImport} from './schedule-import.mjs';

export function mountGoalPlanner(root,{opening,owner,cached,remember=()=>{},save,creation=false,onBack,onCancel,t,esc,icon}){
 if(!root)return {dispose(){},dirty:()=>false};
 const state=cached||{board:structuredClone(scheduleOf(opening.board)),revision:opening.board?.revision||0,editId:null};
 const original=state.board.goals?.find(g=>g.id===state.editId),entry=g=>({id:g?.id||'plan:'+crypto.randomUUID(),title:g?.title||'',date:state.board.events.find(e=>e.id===g?.eventId)?.date||'',eventId:g?.eventId||'event:'+crypto.randomUUID()});
 state.entries??=[entry(original)];let busy=false,error='',disposed=false;
 const keep=()=>remember(structuredClone(state));
 function render(){
  if(disposed)return;
  root.innerHTML=`<section class="goal-editor goal-deliverables"><header><h3>${t(creation?'무엇을 언제 제출하나요?':original?'목표 수정':'목표 추가')}</h3>${!original&&owner?`<button type="button" class="text goal-import" data-goal-import>${icon('file')}${t('PDF에서 일정 가져오기')}</button>`:''}</header>${owner?`<div class="goal-entries">${state.entries.map((e,i)=>`<div class="goal-entry"><label>${t(creation?'제출물 또는 목표 (선택)':'목표')}<input data-goal-title="${i}" maxlength="100" value="${esc(e.title)}" placeholder="${t('예: 중간 발표, 구현 계획 보고서')}"></label><label>${t('날짜 (선택)')}<input type="date" data-goal-date="${i}" value="${esc(e.date)}" aria-label="${esc(t('{name} 날짜',{name:e.title||t('목표')}))}"></label>${state.entries.length>1?`<button type="button" class="goal-entry-remove" data-goal-remove-entry="${i}" aria-label="${esc(t('{name} 빼기',{name:e.title||t('목표')}))}">${icon('close')}</button>`:''}</div>`).join('')}</div>${!original&&state.entries.length+(state.board.goals?.length||0)<10?`<button type="button" class="text goal-add-entry" data-goal-add-entry>${icon('plus')}${t('제출 일정 추가')}</button>`:''}${error?`<p class="goal-error" role="alert">${esc(error)}</p>`:''}<footer>${original?`<button type="button" class="text" data-goal-remove>${t('목표 지우기')}</button>`:''}<button type="button" class="${creation?'goal-previous':'text'}" ${creation?'data-goal-back':'data-goal-cancel'}>${creation?icon('back'):''}${t(creation?'이전':'취소')}</button><button type="button" class="primary" data-goal-save>${t(creation?'만들기':'저장')}${icon('next')}</button></footer>`:`<p>${t('프로젝트 소유자가 목표를 정하면 여기서 확인할 수 있어요.')}</p>`}<div data-goal-import-host></div></section>`;
  if(busy)root.querySelectorAll('button,input').forEach(el=>el.disabled=true);
 }
 async function persist(remove=false){
  const entries=state.entries.filter(e=>e.title.trim()||e.date);
  if(!remove&&(!creation&&!entries.length||entries.some(e=>!e.title.trim()||e.date&&!validDate(e.date)))){error=t('목표 이름과 날짜를 확인해 주세요.');render();return;}
  const board=structuredClone(state.board);board.goals=(board.goals||[]).filter(g=>g.id!==original?.id);
  if(!remove)for(const e of entries){
   const goal=original?structuredClone(original):deliverableGoal(e.title,e.id),event=board.events.find(x=>x.id===e.eventId),changed=goal.title!==e.title.trim()||goal.eventId!==(e.date?e.eventId:null)||event?.date!==(e.date||undefined);
   goal.title=e.title.trim();goal.eventId=e.date?e.eventId:null;if(changed)goal.checks.forEach(c=>delete c.confirmation);
   if(e.date){if(event)event.date=e.date;else board.events.push({id:e.eventId,title:goal.title,date:e.date});}board.goals.push(goal);
  }
  if(board.goals.length>10||board.events.length>30){error=t('목표는 10개, 일정은 30개까지 만들 수 있어요.');render();return;}
  board.focusGoalId=board.goals.some(g=>g.id===state.board.focusGoalId)?state.board.focusGoalId:board.goals[0]?.id||null;
  busy=true;error='';render();
  try{const result=await save({kind:'board',value:board,expectedRevision:state.revision});if(!disposed){state.board=structuredClone(scheduleOf(result.board));state.revision=result.board.revision;remember(null);onCancel?.();}}
  catch(err){if(!disposed)error=err.message;}finally{busy=false;if(!disposed)render();}
 }
 function input(e){const el=e.target,index=el.dataset.goalTitle??el.dataset.goalDate;if(index===undefined)return;state.entries[+index][el.dataset.goalTitle!==undefined?'title':'date']=el.value;keep();}
 async function click(e){const el=e.target.closest('button');if(!el||!root.contains(el)||busy)return;e.stopPropagation();if(!owner)return;
  if(el.hasAttribute('data-goal-back')){keep();onBack();return;}if(el.hasAttribute('data-goal-cancel')){onCancel?.();return;}
  if(el.hasAttribute('data-goal-save')){await persist();return;}if(el.hasAttribute('data-goal-remove')){await persist(true);return;}
  if(el.hasAttribute('data-goal-add-entry')){state.entries.push(entry());keep();render();return;}
  if(el.dataset.goalRemoveEntry!==undefined){state.entries.splice(+el.dataset.goalRemoveEntry,1);keep();render();return;}
  if(el.hasAttribute('data-goal-import'))mountScheduleImport(root.querySelector('[data-goal-import-host]'),{t,esc,icon,onAdd:events=>{
   if(disposed)return;const rows=state.entries.filter(e=>e.title.trim()||e.date),added=events.filter(e=>!rows.some(r=>r.title.trim()===e.title&&r.date===e.date));
   if(rows.length+added.length+(state.board.goals?.length||0)>10)return t('목표는 10개까지 가져올 수 있어요. 필요한 일정만 선택해 주세요.');
   state.entries=[...rows,...added.map(e=>({...entry(),title:e.title,date:e.date}))];keep();error='';render();
  }});
 }
 root.addEventListener('input',input);root.addEventListener('click',click);render();
 return {dirty:()=>!!state.entries.some(e=>e.title||e.date),dispose(){disposed=true;root.removeEventListener('input',input);root.removeEventListener('click',click);}};
}
