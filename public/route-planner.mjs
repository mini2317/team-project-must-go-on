import {routePlan,routeChanges,josa} from '../functions/route-plan.mjs';
import {GOAL_CHECKS,GOAL_TOPICS,GOAL_PRESETS,newGoal,goalStamp} from '../functions/goal-planning.mjs';
import {scheduleOf} from '../functions/schedule.mjs';

// 일정: the route from what the team has decided to each deadline, made of discussions the app can hold.
// The owner edits deadlines (goals), skips or adds discussions; everyone sees why each discussion is there.
const PARTS=['problem','solution','implementation','feasibility','slides','custom'];
const md=d=>d?d.slice(5).split('-').map(Number).join('/'):'';
export function mountRoutePlanner(root,{opening,projectType,owner,projectId,save,prepare,openSlides,t,esc,icon}){
 if(!root)return {dispose(){},dirty:()=>false};
 let board=structuredClone(scheduleOf(opening.board)),revision=opening.board?.revision||0,sel=null,busy=false,error='',disposed=false,drag=null;
 const ctx=()=>({...opening,board:{...opening.board,...board}}),key=`tmgo.route.${projectId}`;
 const ST={ready:'지금 할 수 있어요',blocked:'먼저 필요한 게 있어요',optional:'하면 좋아요',skipped:'이번엔 빼요'},TAG={deadline:'마감',map:'맵',rule:'규칙',record:'회의 기록',team:'팀 메모'};
 const today=opening.today||new Date().toISOString().slice(0,10),dday=d=>Math.round((Date.parse(d)-Date.parse(today))/864e5);
 // What the team saw last time, to say what changed since (a per-browser convenience only).
 let previous=null;try{previous=JSON.parse(localStorage.getItem(key)||'null');}catch{}
 let changes=[];
 async function persist(next,note){
  busy=true;error='';draw();
  try{const result=await save({kind:'board',value:next,expectedRevision:revision});if(disposed)return;board=structuredClone(scheduleOf(result.board));revision=result.board.revision;}
  catch(err){if(!disposed)error=err.message;}finally{busy=false;if(!disposed)draw();}
 }
 const nameOf=g=>g.event?.title||g.title;
 function depth(st,steps,seen=new Set()){if(!st||seen.has(st.id))return 0;seen.add(st.id);const req=[...st.requires,...st.soft.filter(id=>!st.requires.includes(id))];return req.length?1+Math.max(...req.map(r=>depth(steps.find(x=>x.id===r),steps,new Set(seen)))):0;}
 function card(st,steps){const pre=st.requires.map(r=>steps.find(x=>x.id===r)?.title).filter(Boolean);
  const where=st.serves.length?[...new Set(st.serves.map(s=>`${nameOf(s.goal)} · ${s.label}`))].join(' / '):t(st.team?'팀이 추가한 논의':'');
  return `<button type="button" class="route-card is-${st.state}${st.team?' is-team':''}${st.future?' is-future':''}${sel?.type==='step'&&sel.id===st.id?' is-selected':''}" data-route-step="${esc(st.id)}"><span class="route-state">${t(st.team?'팀이 추가함':st.future?'아직 열리지 않았어요':ST[st.state])}</span><strong>${esc(st.title)}</strong>${where?`<small>${esc(where)}</small>`:''}${pre.length?`<small class="route-pre">${t('먼저')}: ${esc(pre.join(', '))}</small>`:''}</button>`;}
 function draw(){
  if(disposed||root.isConnected===false)return;
  const plan=routePlan(ctx(),projectType),{goals,steps,done}=plan;
  const snapshot=steps.map(s=>({id:s.id,title:s.title,state:s.state}));
  if(!changes.length&&previous)changes=routeChanges(previous,snapshot);
  try{localStorage.setItem(key,JSON.stringify(snapshot));}catch{}previous=snapshot;
  if(sel?.type==='step'&&!steps.some(s=>s.id===sel.id))sel=null;
  if(!sel)sel=steps.find(s=>s.state==='ready')?{type:'step',id:steps.find(s=>s.state==='ready').id}:goals[0]?{type:'goal',id:goals[0].id}:null;
  const cols=[];for(const st of steps){const d=depth(st,steps);(cols[d]??=[]).push(st);}
  const lane=list=>{const alts=list.filter(s=>s.alt),rest=list.filter(s=>!s.alt);return rest.map(s=>card(s,steps)).join('')+(alts.length?`<div class="route-alt"><span>${t('채택한 쪽만 이어가요')}</span>${alts.map(s=>card(s,steps)).join('')}</div>`:'');};
  const deadlines=goals.map(g=>`<button type="button" class="route-deadline${sel?.type==='goal'&&sel.id===g.id?' is-selected':''}" data-route-goal="${esc(g.id)}">${g.event?`<span class="route-date">${md(g.event.date)} · ${t('{n}일 남음',{n:dday(g.event.date)})}</span>`:`<span class="route-date">${t('날짜 미정')}</span>`}<strong>${esc(nameOf(g))}</strong>${g.event&&g.title!==g.event.title?`<small>${esc(g.title)}</small>`:''}${g.checks.map(c=>`<span class="route-part is-${c.status==='met'?'met':c.lost?'lost':c.status==='unknown'?'unsure':'missing'}"><i aria-hidden="true">${c.status==='met'?'✓':c.lost?'!':c.status==='unknown'?'?':'·'}</i>${esc(t(c.text||GOAL_TOPICS[c.type]))}</span>`).join('')}</button>`).join('');
  const next=goals.filter(g=>g.event).sort((a,b)=>a.event.date.localeCompare(b.event.date))[0];
  const ready=steps.filter(s=>s.state==='ready').length,left=steps.filter(s=>!['skipped','optional'].includes(s.state)&&!s.team).length;
  const changed=changes.length?`<div class="route-changes"><strong>${t('지난번 이후 바뀐 것')}</strong><ul>${changes.slice(0,6).map(c=>`<li><b>${esc(c.title)}</b> ${t(c.change==='gone'?'더 이상 필요하지 않거나 끝났어요':c.change==='new'?'새로 생겼어요':'이제 할 수 있어요')}</li>`).join('')}</ul><button type="button" class="text" data-route-dismiss>${t('확인')}</button></div>`:'';
  root.innerHTML=`<section class="route-planner"><header class="route-head"><div><h2>${t('마감까지의 논의')}</h2><p>${t('지금 할 수 있는 논의와, 무엇을 기다리는지 보여 줘요.')}</p></div>${owner?`<div class="route-actions"><button type="button" data-route-new-goal>${icon('plus')} ${t('마감 추가')}</button><button type="button" data-route-new-step>${icon('plus')} ${t('논의 직접 추가')}</button></div>`:''}</header>
   <div class="route-counts">${next?`<span>${t('{name}까지',{name:esc(nameOf(next))})} <b>${t('{n}일',{n:dday(next.event.date)})}</b></span>`:''}<span>${t('남은 논의')} <b>${left}</b></span><span>${t('지금 할 수 있는 논의')} <b>${ready}</b></span><span>${t('걸리는 시간은 아직 몰라요')}</span></div>${changed}${error?`<p class="route-error" role="alert">${esc(error)}</p>`:''}
   <div class="route-layout"><div class="route-board"><div class="route" data-route style="grid-template-columns:118px ${cols.map(()=>'176px').join(' ')} 168px"><svg class="route-edges" data-route-edges aria-hidden="true"></svg>
    <div class="route-lane is-past"><span class="route-lane-label">${t('지금까지 정한 것')}</span>${done.length?done.map(d=>`<div class="route-done">✓ ${esc(t(d.label))}</div>`).join(''):`<div class="route-done is-empty">${t('아직 없어요')}</div>`}</div>
    ${cols.map((c,i)=>`<div class="route-lane"><span class="route-lane-label">${t(i===0?'지금 할 수 있는 논의':'그다음')}</span>${lane(c)}</div>`).join('')}
    <div class="route-lane is-deadlines"><span class="route-lane-label">${t('마감')}</span>${deadlines}</div></div>
    <div class="route-legend"><span><i></i> ${t('먼저 끝나야 해요')}</span><span><i class="is-soft"></i> ${t('먼저 하면 좋아요')}</span><span><i class="is-alt"></i> ${t('채택한 쪽만 이어가요')}</span></div></div>
   <aside class="route-panel" data-route-panel>${panel(plan)}</aside></div></section>`;
  if(busy)root.querySelectorAll('button,input,select,textarea').forEach(el=>el.disabled=true);
  requestAnimationFrame(()=>edges(steps));
 }
 function edges(steps){const svg=root.querySelector('[data-route-edges]'),box=root.querySelector('[data-route]');if(!svg||!box)return;const b=box.getBoundingClientRect(),at=(el,right)=>{const r=el.getBoundingClientRect();return [(right?r.right:r.left)-b.left,r.top+r.height/2-b.top];},out=[];
  const path=(from,to,cls)=>{const a=root.querySelector(`[data-route-step="${CSS.escape(from)}"]`),c=root.querySelector(`[data-route-step="${CSS.escape(to)}"]`);if(!a||!c)return;const [x1,y1]=at(a,1),[x2,y2]=at(c,0),m=(x1+x2)/2;out.push(`<path class="${cls}" d="M${x1},${y1} C${m},${y1} ${m},${y2} ${x2},${y2}" marker-end="url(#route-arrow)"/>`);};
  for(const st of steps){for(const r of st.requires)path(r,st.id,st.alt?'is-alt':'');for(const r of st.soft)if(!st.requires.includes(r))path(r,st.id,'is-soft');}
  svg.setAttribute('width',box.scrollWidth);svg.setAttribute('height',box.scrollHeight);
  svg.innerHTML=`<defs><marker id="route-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z"/></marker></defs>${out.join('')}`;}
 function panel({goals,steps}){
  if(sel?.type==='new-step')return `<span class="route-kicker">${t('논의 직접 추가')}</span><h3>${t('팀이 따로 하고 싶은 논의')}</h3><label class="route-field">${t('이름')}<input data-route-field="title" maxlength="100" placeholder="${t('예: 경쟁 서비스 살펴보기')}"></label><label class="route-field">${t('왜 하나요? (팀원에게 보여요)')}<textarea data-route-field="note" maxlength="300" rows="3" placeholder="${t('이 논의는 이 메모로만 설명돼요.')}"></textarea></label><div class="route-buttons"><button type="button" class="primary" data-route-save-step>${t('추가')}</button><button type="button" data-route-cancel>${t('취소')}</button></div>`;
  if(sel?.type==='goal'||sel?.type==='new-goal'){
   const g=sel.type==='goal'?goals.find(x=>x.id===sel.id):null,source=g?board.goals.find(x=>x.id===g.id):sel.draft;if(!source)return '';
   const event=board.events.find(e=>e.id===source.eventId),checks=new Map(source.checks.map(c=>[c.type,c]));
   if(!owner)return `<span class="route-kicker">${t('마감')}</span><h3>${esc(g?nameOf(g):source.title)}</h3><ul class="route-plain">${g.checks.map(c=>`<li>${esc(t(c.text||GOAL_TOPICS[c.type]))} · ${t(c.status==='met'?'준비됐어요':c.status==='unknown'?'소유자 확인이 필요해요':'아직이에요')}</li>`).join('')}</ul><p class="route-muted">${t('마감과 필요한 내용은 프로젝트 소유자가 바꿀 수 있어요.')}</p>`;
   return `<span class="route-kicker">${t(g?'마감':'마감 추가')}</span><h3>${esc(source.title||t('새 마감'))}</h3>${sel.type==='new-goal'?`<label class="route-field">${t('어떤 준비인가요')}<select data-route-field="preset">${Object.entries(GOAL_PRESETS).map(([id,p])=>`<option value="${id}" ${source.kind===id?'selected':''}>${esc(t(p.title))}</option>`).join('')}</select></label>`:''}<label class="route-field">${t('이름')}<input data-route-field="title" maxlength="100" value="${esc(source.title)}"></label><label class="route-field">${t('일정')}<select data-route-field="event"><option value="">${t('날짜 없음')}</option>${board.events.map(e=>`<option value="${esc(e.id)}" ${e.id===source.eventId?'selected':''}>${esc(md(e.date))} ${esc(t(e.title))}</option>`).join('')}</select></label>${event?`<label class="route-field">${t('날짜')}<input type="date" data-route-field="date" value="${esc(event.date)}"></label>`:''}
    <section><h5>${t('이 마감에 필요한 것 (끄면 필요 없는 것으로 봐요)')}</h5>${PARTS.map(type=>{const c=checks.get(type),state=g?.checks.find(x=>x.type===type);return `<div class="route-toggle"><label><input type="checkbox" data-route-part="${type}" ${c?'checked':''}><span>${esc(t(type==='custom'?'직접 정한 조건':GOAL_TOPICS[type]))}${state?` <small>· ${t(state.status==='met'?'준비됐어요':state.lost?'뺀 논의 때문에 비게 돼요':state.status==='unknown'?'준비됐어요. 팀이 확인해 주세요':'아직이에요')}</small>`:''}</span></label>${c&&type==='custom'?`<input data-route-custom value="${esc(c.text||'')}" maxlength="200" placeholder="${t('팀이 확인할 조건')}">`:''}${state?.status==='unknown'&&g?`<button type="button" class="text" data-route-confirm="${type}">${t('확인했어요')}</button>`:''}</div>`;}).join('')}</section>
    <div class="route-buttons"><button type="button" class="primary" data-route-save-goal>${t(g?'바꾸기':'추가')}</button>${g?`<button type="button" data-route-remove-goal>${t('마감 지우기')}</button>`:`<button type="button" data-route-cancel>${t('취소')}</button>`}</div>`;}
  const st=steps.find(s=>s.id===sel?.id);if(!st)return `<h3>${t('남은 논의가 없어요')}</h3><p>${t('모든 마감에 필요한 내용이 준비됐어요.')}</p>`;
  const pre=st.requires.map(r=>steps.find(x=>x.id===r)).filter(Boolean),later=st.soft.filter(r=>!st.requires.includes(r)).map(r=>steps.find(x=>x.id===r)).filter(Boolean);
  const lost=st.serves.filter(s=>steps.filter(x=>x.id!==st.id&&x.state!=='skipped'&&x.serves.some(y=>y.goal.id===s.goal.id&&y.type===s.type)).length===0);
  const canPrepare=owner&&!st.future&&!st.team&&['ready','optional'].includes(st.state);
  return `<span class="route-kicker">${t(st.team?'팀이 추가한 논의':st.future?'아직 열리지 않았어요':ST[st.state])}</span><h3>${esc(st.title)}</h3>
   <section><h5>${t('왜 필요해요?')}</h5><ul class="route-facts">${st.facts.map(f=>`<li><span class="route-tag is-${f.tag}">${t(TAG[f.tag])}</span><span>${esc(t(f.text))}</span></li>`).join('')}</ul></section>
   ${pre.length?`<section><h5>${t('먼저 끝나야 해요')}</h5><ul class="route-plain">${pre.map(x=>`<li><button type="button" class="text" data-route-step="${esc(x.id)}">${esc(x.title)}</button></li>`).join('')}</ul></section>`:''}
   ${later.length?`<section><h5>${t('먼저 하면 좋아요')}</h5><ul class="route-plain">${later.map(x=>`<li><button type="button" class="text" data-route-step="${esc(x.id)}">${esc(x.title)}</button></li>`).join('')}</ul></section>`:''}
   ${st.card?.question?`<section><h5>${t('논의할 질문')}</h5><p>${esc(t(st.card.question,st.card.questionValues||{}))}</p></section>`:''}
   <div class="route-buttons">${canPrepare?`<button type="button" class="primary" data-route-prepare>${t('이 논의 준비하기')} ${icon('next')}</button>`:''}${st.kind==='outline'?`<button type="button" data-route-slides>${t('슬라이드 열기')}</button>`:''}${owner?st.state==='skipped'?`<button type="button" data-route-unskip>${t('다시 넣기')}</button>`:st.team?`<button type="button" data-route-remove-step>${t('지우기')}</button>`:st.future?'':`<button type="button" data-route-skip>${t('이번엔 빼기')}</button>`:''}</div>
   ${owner&&st.state!=='skipped'&&!st.team&&!st.future&&lost.length?`<p class="route-warn">${esc(t('빼면 {parts}이 비게 돼요.',{parts:lost.map(s=>`${nameOf(s.goal)}의 ‘${s.label}’`).join(', ')}))}</p>`:''}
   ${!owner&&!st.team?`<p class="route-muted">${t('논의를 준비 목록에 담는 건 프로젝트 소유자가 할 수 있어요.')}</p>`:''}`;
 }
 const route=()=>({skipped:[...(board.route?.skipped||[])],added:[...(board.route?.added||[])]});
 async function click(e){const el=e.target.closest('button');if(!el||!root.contains(el)||busy)return;
  if(el.dataset.routeStep){sel={type:'step',id:el.dataset.routeStep};draw();return;}
  if(el.dataset.routeGoal){sel={type:'goal',id:el.dataset.routeGoal};draw();return;}
  if(el.hasAttribute('data-route-dismiss')){changes=[];draw();return;}
  if(el.hasAttribute('data-route-slides')){openSlides();return;}
  if(el.hasAttribute('data-route-cancel')){sel=null;draw();return;}
  if(!owner)return;
  const plan=routePlan(ctx(),projectType),st=plan.steps.find(s=>s.id===sel?.id);
  if(el.hasAttribute('data-route-prepare')&&st){busy=true;draw();try{await prepare(st.id);}catch(err){error=err.message;}finally{busy=false;if(!disposed)draw();}return;}
  if(el.hasAttribute('data-route-skip')&&st){const r=route();r.skipped.push(st.id);await persist({...board,route:r});return;}
  if(el.hasAttribute('data-route-unskip')&&st){const r=route();r.skipped=r.skipped.filter(id=>id!==st.id);await persist({...board,route:r});return;}
  if(el.hasAttribute('data-route-remove-step')&&st){const r=route();r.added=r.added.filter(a=>a.id!==st.id);sel=null;await persist({...board,route:r});return;}
  if(el.hasAttribute('data-route-new-step')){sel={type:'new-step'};draw();root.querySelector('[data-route-field="title"]')?.focus();return;}
  if(el.hasAttribute('data-route-save-step')){const title=root.querySelector('[data-route-field="title"]').value.trim(),note=root.querySelector('[data-route-field="note"]').value.trim();if(!title){error=t('논의 이름을 적어 주세요.');draw();return;}const r=route(),id='route:'+crypto.randomUUID();r.added.push({id,title,...(note?{note}:{})});sel={type:'step',id};await persist({...board,route:r});return;}
  if(el.hasAttribute('data-route-new-goal')){sel={type:'new-goal',draft:newGoal('proposal','plan:'+crypto.randomUUID())};draw();return;}
  if(el.dataset.routeConfirm){const g=board.goals.find(x=>x.id===sel.id),c=g?.checks.find(x=>x.type===el.dataset.routeConfirm);if(!c)return;c.confirmation=goalStamp(opening);await persist({...board});return;}
  if(el.hasAttribute('data-route-remove-goal')){const goals=board.goals.filter(g=>g.id!==sel.id);sel=null;await persist({...board,goals,focusGoalId:goals[0]?.id||null});return;}
  if(el.hasAttribute('data-route-save-goal')){
   const draft=sel.type==='goal'?structuredClone(board.goals.find(g=>g.id===sel.id)):structuredClone(sel.draft),field=k=>root.querySelector(`[data-route-field="${k}"]`)?.value;
   draft.title=field('title').trim();draft.eventId=field('event')||null;
   const picked=[...root.querySelectorAll('[data-route-part]:checked')].map(i=>i.dataset.routePart),old=new Map(draft.checks.map(c=>[c.type,c]));
   draft.checks=picked.map(type=>old.get(type)||{type,required:true,scope:'all',...(type==='custom'?{text:''}:{})});const custom=draft.checks.find(c=>c.type==='custom');if(custom)custom.text=root.querySelector('[data-route-custom]')?.value.trim()||custom.text||'';
   if(!draft.title||!draft.checks.length||custom&&!custom.text){error=t('이름과 필요한 것을 적어 주세요.');draw();return;}
   // Changing what a deadline needs, or its wording, asks the team to confirm again.
   for(const c of draft.checks)if(old.get(c.type)?.text!==c.text)delete c.confirmation;
   const events=board.events.map(e=>e.id===draft.eventId&&field('date')?{...e,date:field('date')}:e),goals=sel.type==='goal'?board.goals.map(g=>g.id===draft.id?draft:g):[...board.goals,draft];
   sel={type:'goal',id:draft.id};await persist({...board,events,goals,focusGoalId:board.focusGoalId||draft.id});return;}
 }
 function change(e){if(e.target.dataset.routeField==='preset'&&sel?.type==='new-goal'){const id=sel.draft.id;sel.draft=newGoal(e.target.value,id);draw();}
  if(e.target.dataset.routeField==='event'&&(sel?.type==='goal'||sel?.type==='new-goal')){const draft=sel.type==='goal'?board.goals.find(g=>g.id===sel.id):sel.draft;if(draft){const keep={title:root.querySelector('[data-route-field="title"]').value};draft.eventId=e.target.value||null;if(sel.type==='new-goal')draft.title=keep.title;draw();}}}
 const resize=()=>requestAnimationFrame(()=>edges(routePlan(ctx(),projectType).steps));
 root.addEventListener('click',click);root.addEventListener('change',change);globalThis.addEventListener?.('resize',resize);draw();
 return {dirty:()=>sel?.type==='new-goal'||sel?.type==='new-step',dispose(){disposed=true;root.removeEventListener('click',click);root.removeEventListener('change',change);globalThis.removeEventListener?.('resize',resize);}};
}
