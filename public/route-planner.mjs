import {routePlan,nextRouteStep} from '../functions/route-plan.mjs';
import {GOAL_TOPICS,goalStamp} from '../functions/goal-planning.mjs';
import {scheduleOf,daysUntil} from '../functions/schedule.mjs';
import {mountGoalPlanner} from './goal-planner.mjs';

const SYMBOLS={'decide-problem':'problem',detail:'solution',verify:'eye',review:'branch',outline:'slides',question:'session',future:'eye',team:'subject'};

export function mountRoutePlanner(root,{opening,projectType,owner,save,suggest,prepare,openSlides,resume,editEvent,t,esc,icon}){
 if(!root)return {dispose(){},dirty:()=>false};
 let board=structuredClone(scheduleOf(opening.board)),revision=opening.board?.revision||0,expanded=null,selection=null,goalEditor=null,busy=false,error='',disposed=false,focusData=[];
 const ctx=()=>({...opening,board}),plan=()=>routePlan(ctx(),projectType);
 const title=s=>s.team?s.title:s.kind==='decide-problem'?t('해결할 문제 정하기'):s.future?t('핵심 기술 검토'):t(s.card?.title||s.title);
 const source=s=>s.solution?.content||s.card?.source||'';
 const fact=f=>t(f.message||f.text,Object.fromEntries(Object.entries(f.values||{}).map(([k,v])=>[k,Array.isArray(v)?v.map(x=>t(x)).join(', '):v])));
 function restoreFocus(){[...root.querySelectorAll('button')].find(el=>focusData.length&&focusData.every(([key,value])=>el.dataset[key]===value))?.focus();}
 function close(){goalEditor?.dispose();goalEditor=null;selection=null;draw();restoreFocus();}
 async function persist(next){
  busy=true;error='';draw();
  try{const result=await save({kind:'board',value:next,expectedRevision:revision});if(disposed)return;board=structuredClone(scheduleOf(result.board));revision=result.board.revision;selection=null;}
  catch(err){if(!disposed)error=err.message;}finally{busy=false;if(!disposed){draw();if(!selection)restoreFocus();}}
 }
 function row(s,steps){
  const required=s.requires.map(id=>steps.find(x=>x.id===id)).filter(Boolean),note=s.state==='blocked'?required.length?t('먼저: {items}',{items:required.map(title).join(', ')}):t('사용 기술을 정한 뒤 검토할 수 있어요.'):s.state==='optional'?t('여유가 되면'):'';
  return `<li><button type="button" class="route-step is-${s.state}" data-route-step="${esc(s.id)}"><span class="route-step-icon">${icon(SYMBOLS[s.kind]||'session')}</span><span><strong ${s.team?'data-content-text':''}>${esc(title(s))}</strong>${source(s)?`<span class="route-step-source" data-content-text>${esc(source(s))}</span>`:''}${note?`<small>${esc(note)}</small>`:''}</span>${icon('next')}</button></li>`;
 }
 function groups(list,steps,g){
  const next=nextRouteStep({steps},g.id),others=list.filter(s=>s!==next),awaiting=g.checks.filter(c=>c.ready&&c.status!=='met'),ongoing=opening.phase==='active'&&opening.meeting?.phase!=='completed';
  const reason={'decide-problem':'함께 정할 문제와 해결 방향부터 준비해요.',review:'아직 결정되지 않은 방향을 먼저 검토해요.',detail:'이 해결법을 어떻게 만들고 사용할지 정리할 차례예요.',question:'현재 방향에서 더 정할 내용을 함께 살펴봐요.',verify:'이 판단을 확인할 방법을 준비해요.',outline:'정한 내용을 발표나 보고서의 순서로 연결해요.'};
  return `${ongoing?`<section class="route-next"><h3>${t('진행 중인 논의')}</h3><button type="button" class="primary" data-route-resume>${t('이어서 준비하기')}${icon('next')}</button></section>`:next?`<section class="route-next"><span>${t('다음 할 일')}</span><button type="button" class="route-next-title" data-route-step="${esc(next.id)}">${icon(SYMBOLS[next.kind]||'session')}<h3>${esc(title(next))}</h3></button>${source(next)?`<p class="route-next-source" data-content-text>${esc(source(next))}</p>`:''}<p data-content-text>${esc(next.facts.some(f=>f.tag==='map')?fact(next.facts.find(f=>f.tag==='map')):t(reason[next.kind]||'현재 방향에서 더 정할 내용을 함께 살펴봐요.'))}</p>${next.kind==='outline'?`<button type="button" class="primary" data-route-slides>${t('슬라이드 열기')}${icon('next')}</button>`:owner?`<button type="button" class="primary" data-route-begin="${esc(next.id)}">${t('함께 준비하기')}${icon('next')}</button>`:''}</section>`:`<p class="route-empty">${t(g.kind==='purpose'?!g.checks.length?'아직 이 목적에 맞는 논의를 찾지 못했어요.':'현재 맵에서 더 추천할 논의가 없어요.':g.complete?'준비가 끝났어요.':'추천할 논의가 없어요.')}</p>${g.kind==='purpose'&&!g.checks.length&&owner?`<button type="button" class="text" data-route-retry="${esc(g.id)}">${t('다시 살펴보기')}</button>`:''}`}${others.length?`<details class="route-later"><summary>${t('다른 논의')}${icon('down')}</summary><ul class="route-steps">${others.map(s=>row(s,steps)).join('')}</ul></details>`:''}${awaiting.length?`<details class="route-awaiting route-later"><summary>${t('준비한 내용 확인')}${icon('down')}</summary>${awaiting.map(c=>`<div><span>${esc(c.text||t(GOAL_TOPICS[c.type]))}</span>${owner?`<button type="button" class="text" data-route-confirm="${c.type}" data-route-goal-id="${esc(g.id)}">${t('확인')}</button>`:`<small>${t('팀 확인 대기')}</small>`}</div>`).join('')}</details>`:''}`;
 }
 function draw(){
  if(disposed||root.isConnected===false)return;
  goalEditor?.dispose();goalEditor=null;
  const {goals,steps}=plan(),ordered=[...goals].sort((a,b)=>(a.event?.date||'9999').localeCompare(b.event?.date||'9999'));
  if(!expanded)expanded=new Set([ordered.find(g=>g.id===board.focusGoalId&&!g.complete)?.id||ordered.find(g=>!g.complete)?.id||ordered[0]?.id]);
  const team=steps.filter(s=>s.team);
  root.innerHTML=`<section class="route-planner"><header class="route-head"><h2>${t('일정')}</h2>${owner?`<button type="button" class="route-add-goal" data-route-new-goal ${goals.length>=10?'disabled':''}>${icon('plus')}${t(goals.length?'목적 추가':'목적 정하기')}</button>`:''}</header>${error&&!selection?`<p class="route-error" role="alert">${esc(error)}</p>`:''}<div class="route-milestones">${ordered.map(g=>{

   const days=g.event?daysUntil(g.event.date):null,date=g.event?.date;
   return `<article class="route-milestone${g.kind==='purpose'&&!date?' purpose-undated':''}">${g.kind==='purpose'&&!date?'':`<${date&&editEvent?'button type="button"':'div'} class="route-when" ${date&&editEvent?`data-route-date="${esc(g.event.id)}" aria-label="${esc(t('{name} 일정 수정',{name:g.event.title}))}"`:''}>${date?`<time datetime="${date}"><span>${date.slice(0,4)}</span><strong>${date.slice(5).replace('-','.')}</strong></time><small>${t(days===0?'오늘':days<0?'지남':'D-{days}',{days})}</small>`:`<span>${icon('calendar')}</span><small>${t('날짜 미정')}</small>`}</${date&&editEvent?'button':'div'}>`}<details class="route-goal" name="route-goals" data-route-section="${esc(g.id)}" ${expanded.has(g.id)?'open':''}><summary><span>${g.kind==='purpose'?`<span class="purpose-eyebrow">${t('이번에 이루려는 것')}</span>`:''}<strong data-content-text>${esc(g.title)}</strong><small>${g.complete&&g.kind!=='purpose'?t('준비가 끝났어요.'):g.event&&g.event.title!==g.title?`<span data-content-text>${esc(g.event.title)}</span>`:''}</small></span>${icon('down')}</summary><div class="route-work">${groups(steps.filter(s=>s.serves.some(x=>x.goal.id===g.id)),steps,g)}</div></details>${owner?`<button type="button" class="route-edit" data-route-edit-goal="${esc(g.id)}" aria-label="${esc(t('{name} 수정',{name:g.title}))}" title="${t('수정')}">${icon('edit')}</button>`:''}</article>`;
  }).join('')}</div>${team.length||owner&&goals.length?`<section class="route-team"><header>${team.length?`<h3>${t('팀 논의')}</h3>`:''}${owner?`<button type="button" class="text" data-route-new-step>${icon('plus')}${t('논의 추가')}</button>`:''}</header>${team.length?`<ul class="route-steps">${team.map(s=>row(s,steps)).join('')}</ul>`:''}</section>`:''}${selection?`<dialog class="route-dialog" data-route-dialog aria-label="${t(selection.type==='goal'?'목표':selection.type==='new-step'?'논의 추가':'논의 상세')}" aria-modal="true"><button type="button" class="route-dialog-close" data-route-close aria-label="${t('닫기')}">${icon('close')}</button>${selection.type==='goal'?'<div data-route-goal-editor></div>':selection.type==='new-step'?newStep():stepDetails(steps.find(s=>s.id===selection.id),steps)}${error?`<p class="route-error" role="alert">${esc(error)}</p>`:''}</dialog>`:''}</section>`;
  if(selection){
   const dialog=root.querySelector('[data-route-dialog]');dialog?.showModal?.();dialog?.addEventListener?.('cancel',e=>{e.preventDefault();close();});
   if(selection.type==='goal')goalEditor=mountGoalPlanner(root.querySelector('[data-route-goal-editor]'),{opening:ctx(),projectType,owner,suggest,t,esc,icon,onCancel:close,cached:{board:structuredClone(board),revision,editId:selection.id||null,choosing:!selection.id},save:async input=>{
    const result=await save({...input,expectedRevision:revision});if(disposed)return result;board=structuredClone(scheduleOf(result.board));revision=result.board.revision;close();return result;
   }});
   else root.querySelector(selection.type==='new-step'?'[data-route-field="title"]':'[data-route-close]')?.focus();
  }
  if(busy)root.querySelectorAll('button,input,select,textarea').forEach(el=>el.disabled=true);
 }
 function newStep(){return `<h3>${t('논의 추가')}</h3><label class="route-field">${t('이름')}<input data-route-field="title" maxlength="100" value="${esc(selection.title||'')}" placeholder="${t('예: 경쟁 서비스 살펴보기')}"></label><label class="route-field">${t('메모')}<textarea data-route-field="note" maxlength="300" rows="3">${esc(selection.note||'')}</textarea></label><footer class="route-buttons"><button type="button" class="text" data-route-close>${t('취소')}</button><button type="button" class="primary" data-route-save-step>${t('추가')}</button></footer>`;}
 function stepDetails(s,steps){
  if(!s)return '';
  const required=s.requires.map(id=>steps.find(x=>x.id===id)).filter(Boolean),soft=s.soft.filter(id=>!s.requires.includes(id)).map(id=>steps.find(x=>x.id===id)).filter(Boolean);
  const lost=s.serves.filter(x=>!steps.some(other=>other.id!==s.id&&other.state!=='skipped'&&other.serves.some(y=>y.goal.id===x.goal.id&&y.type===x.type)));
  const canPrepare=owner&&s.kind!=='outline'&&!s.future&&!s.team&&['ready','optional'].includes(s.state);
  return `<h3 ${s.team?'data-content-text':''}>${esc(title(s))}</h3>${source(s)?`<p class="route-source" data-content-text>${esc(source(s))}</p>`:''}<section class="route-reason"><h4>${t('추천 이유')}</h4><ul>${s.facts.map(f=>`<li data-content-text>${esc(fact(f).replaceAll('·',', '))}</li>`).join('')}</ul></section>${required.length?`<section class="route-prerequisites"><h4>${t('먼저 할 논의')}</h4>${required.map(x=>`<button type="button" class="text" data-route-step="${esc(x.id)}">${esc(title(x))}${icon('next')}</button>`).join('')}</section>`:''}${soft.length?`<details class="route-soft"><summary>${t('함께 참고할 논의')}</summary>${soft.map(x=>`<button type="button" class="text" data-route-step="${esc(x.id)}">${esc(title(x))}</button>`).join('')}</details>`:''}${s.card?.question?`<section class="route-question"><h4>${t('함께 생각할 질문')}</h4><p>${esc(t(s.card.question,s.card.questionValues||{}))}</p></section>`:''}${owner&&s.state!=='skipped'&&!s.team&&!s.future&&lost.length?`<p class="route-warning">${esc(t('빼면 {parts}이 비게 돼요.',{parts:[...new Set(lost.map(x=>x.label))].join(', ')}))}</p>`:''}<footer class="route-buttons">${owner?s.state==='skipped'?`<button type="button" class="text" data-route-unskip>${t('다시 넣기')}</button>`:s.team?`<button type="button" class="text" data-route-remove-step>${t('지우기')}</button>`:!s.future?`<button type="button" class="text" data-route-skip>${t('이번엔 빼기')}</button>`:'':''}${canPrepare?`<button type="button" class="primary" data-route-prepare>${t('이 논의 준비하기')}${icon('next')}</button>`:''}${s.kind==='outline'?`<button type="button" class="primary" data-route-slides>${t('슬라이드 열기')}</button>`:''}</footer>`;
 }
 async function click(e){
  const el=e.target.closest('button');if(!el||!root.contains(el)||busy)return;
  if(el.hasAttribute('data-route-close')){close();return;}if(el.dataset.routeDate){editEvent?.(el.dataset.routeDate);return;}
  if(el.dataset.routeStep){if(!selection)focusData=Object.entries(el.dataset);selection={type:'step',id:el.dataset.routeStep};error='';draw();return;}
  if(el.hasAttribute('data-route-slides')){openSlides();return;}if(el.hasAttribute('data-route-resume')){resume();return;}
  if(!owner)return;
  if(el.dataset.routeRetry){const next=structuredClone(board),goal=next.goals.find(g=>g.id===el.dataset.routeRetry);if(!goal)return;busy=true;error='';draw();try{const {checks}=await suggest(goal.title);if(disposed)return;if(!checks.length)throw Error(t('아직 이 목적에 맞는 논의를 찾지 못했어요.'));goal.checks=checks.map(type=>({type,required:true,scope:'all'}));await persist(next);}catch(err){if(!disposed)error=err.message;}finally{busy=false;if(!disposed)draw();}return;}
  if(el.hasAttribute('data-route-new-goal')||el.dataset.routeEditGoal){focusData=Object.entries(el.dataset);selection={type:'goal',id:el.dataset.routeEditGoal||null};error='';draw();return;}
  if(el.hasAttribute('data-route-new-step')){focusData=Object.entries(el.dataset);selection={type:'new-step',title:'',note:''};error='';draw();return;}
  const current=plan(),s=current.steps.find(x=>x.id===(el.dataset.routeBegin||selection?.id));
  if((el.hasAttribute('data-route-prepare')||el.dataset.routeBegin)&&s){busy=true;error='';draw();try{await prepare(s.id);}catch(err){if(!disposed)error=err.message;}finally{busy=false;if(!disposed)draw();}return;}
  if(el.dataset.routeConfirm){const next=structuredClone(board),g=next.goals.find(g=>g.id===el.dataset.routeGoalId),c=g?.checks.find(c=>c.type===el.dataset.routeConfirm);if(c){c.confirmation=goalStamp(opening);await persist(next);}return;}
  const route=()=>({skipped:[...(board.route?.skipped||[])],added:[...(board.route?.added||[])]});
  if(el.hasAttribute('data-route-save-step')){if(!selection.title.trim()){error=t('논의 이름을 적어 주세요.');draw();return;}const r=route();r.added.push({id:'route:'+crypto.randomUUID(),title:selection.title.trim(),...(selection.note.trim()?{note:selection.note.trim()}:{})});await persist({...board,route:r});return;}
  if(!s)return;
  const r=route();
  if(el.hasAttribute('data-route-skip')){r.skipped.push(s.id);await persist({...board,route:r});}
  if(el.hasAttribute('data-route-unskip')){r.skipped=r.skipped.filter(id=>id!==s.id);await persist({...board,route:r});}
  if(el.hasAttribute('data-route-remove-step')){r.added=r.added.filter(x=>x.id!==s.id);await persist({...board,route:r});}
 }
 function input(e){if(selection?.type==='new-step'&&['title','note'].includes(e.target.dataset.routeField))selection[e.target.dataset.routeField]=e.target.value;}
 function toggle(e){const el=e.target;if(el.dataset?.routeSection){if(el.open)expanded.add(el.dataset.routeSection);else expanded.delete(el.dataset.routeSection);}}
 root.addEventListener('click',click);root.addEventListener('input',input);root.addEventListener('toggle',toggle,true);draw();
 return {dirty:()=>selection?.type==='new-step'||!!goalEditor?.dirty(),dispose(){disposed=true;goalEditor?.dispose();root.removeEventListener('click',click);root.removeEventListener('input',input);root.removeEventListener('toggle',toggle,true);}};
}
