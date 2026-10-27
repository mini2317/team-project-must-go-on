import {scheduleOf} from '../functions/schedule.mjs';
import {mountGoalPlanner} from './goal-planner.mjs';

// 일정 shows dates as milestones with their main goals (the list lives in project-data); discussions are not listed here,
// the 논의 tab recommends them. This only opens the goal editor for a milestone: a goal is what the team wants by that date.
export function mountRoutePlanner(root,{opening,graph={nodes:[]},projectType,owner,save,suggest,t,esc,icon}){
 if(!root)return {dispose(){},dirty:()=>false,openGoal(){}};
 let board=structuredClone(scheduleOf(opening.board)),revision=opening.board?.revision||0,selection=null,goalEditor=null,disposed=false,focus=null,busy=false;
 function close(){if(busy)return;goalEditor?.dispose();goalEditor=null;selection=null;draw();focus?.focus?.();}
 function draw(){
  if(disposed||root.isConnected===false)return;
  goalEditor?.dispose();goalEditor=null;
  const slides=opening.outline?.sections||[];
  const preview=slides.length?`<aside class="goal-slide-preview"><h4>${icon('slides')} ${t('슬라이드')}</h4>${slides.map((s,i)=>`<details${i===0?' open':''}><summary><span>${i+1}</span><strong>${esc(s.title||t('제목 없음'))}</strong></summary>${s.memo?`<p class="goal-slide-claim">${esc(s.memo)}</p>`:''}${(s.nodeIds||[]).map(id=>{const n=graph.nodes.find(n=>n.id===id&&!n.temporary&&!n.removed);return n?`<div class="goal-slide-node"><small>${t(n.label||'메모')}</small><p>${esc(n.content)}</p></div>`:'';}).join('')}</details>`).join('')}</aside>`:'';
  root.innerHTML=selection?`<dialog class="route-dialog${preview?' has-slides':''}" data-route-dialog aria-label="${t('주요 목표')}" aria-modal="true"><button type="button" class="route-dialog-close" data-route-close aria-label="${t('닫기')}">${icon('close')}</button><div class="goal-dialog-layout"><div data-route-goal-editor></div>${preview}</div></dialog>`:'';
  if(!selection)return;
  const dialog=root.querySelector('[data-route-dialog]');dialog?.showModal?.();dialog?.addEventListener?.('cancel',e=>{e.preventDefault();close();});
  const original=board.goals?.find(g=>g.id===selection.id);
  goalEditor=mountGoalPlanner(root.querySelector('[data-route-goal-editor]'),{opening:{...opening,board},projectType,owner,suggest,t,esc,icon,onCancel:close,onBusy:value=>{busy=value;const close=root.querySelector('[data-route-close]');if(close)close.disabled=value;},
   cached:{board:structuredClone(board),revision,editId:selection.id||null,purpose:{id:original?.id||'plan:'+crypto.randomUUID(),title:original?.title||'',eventId:original?.eventId??selection.eventId??null}},
   save:async input=>{const result=await save({...input,expectedRevision:revision});if(disposed)return result;board=structuredClone(scheduleOf(result.board));revision=result.board.revision;busy=false;close();return result;}});
 }
 function click(e){if(e.target.closest('[data-route-close]'))close();}
 root.addEventListener('click',click);draw();
 return {
  // Opens the editor for one main goal (or a new one for the given date).
  openGoal(id=null,eventId=null){if(!owner)return;focus=globalThis.document?.activeElement;selection={id,eventId};draw();},
  dirty:()=>!!goalEditor?.dirty(),dispose(){disposed=true;goalEditor?.dispose();root.removeEventListener('click',click);}};
}
