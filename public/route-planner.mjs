import {scheduleOf} from '../functions/schedule.mjs';
import {mountGoalPlanner} from './goal-planner.mjs';

// 일정 shows dates as milestones with their main goals (the list lives in project-data); discussions are not listed here,
// the 논의 tab recommends them. This only opens the goal editor for a milestone: a goal is what the team wants by that date.
export function mountRoutePlanner(root,{opening,projectType,owner,save,t,esc,icon}){
 if(!root)return {dispose(){},dirty:()=>false,openGoal(){}};
 let board=structuredClone(scheduleOf(opening.board)),revision=opening.board?.revision||0,selection=null,goalEditor=null,disposed=false,focus=null,busy=false;
 function close(){if(busy)return;goalEditor?.dispose();goalEditor=null;selection=null;draw();focus?.focus?.();}
 function draw(){
  if(disposed||root.isConnected===false)return;
  goalEditor?.dispose();goalEditor=null;
  root.innerHTML=selection?`<dialog class="route-dialog" data-route-dialog aria-label="${t(selection.projectPurpose?'프로젝트 전체 목표':'주요 목표')}" aria-modal="true"><button type="button" class="route-dialog-close" data-route-close aria-label="${t('닫기')}">${icon('close')}</button><div data-route-goal-editor></div></dialog>`:'';
  if(!selection)return;
  const dialog=root.querySelector('[data-route-dialog]');dialog?.showModal?.();dialog?.addEventListener?.('cancel',e=>{e.preventDefault();close();});
  const original=board.goals?.find(g=>g.id===selection.id);
  goalEditor=mountGoalPlanner(root.querySelector('[data-route-goal-editor]'),{opening:{...opening,board},projectType,owner,t,esc,icon,projectPurpose:!!selection.projectPurpose,onCancel:close,onBusy:value=>{busy=value;const close=root.querySelector('[data-route-close]');if(close)close.disabled=value;},
   cached:{board:structuredClone(board),revision,editId:selection.id||null,purpose:{id:original?.id||'plan:'+crypto.randomUUID(),title:original?.title||'',eventId:original?.eventId??selection.eventId??null}},
   save:async input=>{const result=await save({...input,expectedRevision:revision});if(disposed)return result;board=structuredClone(scheduleOf(result.board));revision=result.board.revision;busy=false;close();return result;}});
 }
 function click(e){if(e.target.closest('[data-route-close]'))close();}
 root.addEventListener('click',click);draw();
 return {
  // Opens the editor for one main goal (or a new one for the given date).
  openPurpose(){if(!owner)return;focus=globalThis.document?.activeElement;selection={projectPurpose:true};draw();},
  openGoal(id=null,eventId=null){if(!owner)return;focus=globalThis.document?.activeElement;selection={id,eventId,projectPurpose:!!id&&!board.goals?.find(g=>g.id===id)?.eventId};draw();},
  dirty:()=>!!goalEditor?.dirty(),dispose(){disposed=true;goalEditor?.dispose();root.removeEventListener('click',click);}};
}
