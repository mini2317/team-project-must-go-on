import {preparationGraph,nodeRole} from '../functions/preparation-graph.mjs';
import {currentRecommendations,agendaConstraints} from '../functions/agendas.mjs';
import {isSolutionTopology,DISCUSSION_LOOKS,discussionLook,discussionDefinition,KINEXIN,HISTRON} from '../functions/project-types.mjs';
const look=card=>DISCUSSION_LOOKS[discussionLook(card)];
const excerpt=text=>{const s=String(text||'').replace(/\s+/g,' ').trim();return s.length>100?s.slice(0,100)+'…':s;};
export function agendaReason(card,opening,{t,content=value=>value}){
 const source=card.source?content(excerpt(card.source)):'';
 if(card.goal?.checks?.length){const g=card.goal;return t('‘{goal}’ 준비에서 아직 확인할 내용이 있어요: {condition}. {action}',{goal:content(g.title),condition:t(g.checks[0].label),action:g.checks.some(c=>c.prerequisite)?t('이 내용을 준비하려면 먼저 문제와 해결 방향을 정해야 해요.'):card.action==='outline'?t('각 장의 주장과 관련 자료를 정리해 보세요.'):source?t('‘{source}’에서 이 내용을 함께 정해 보세요.',{source}):t('이번에는 이 부분을 함께 정해 보세요.')})+(g.event?' '+t('{date} {event} 준비와 연결돼 있어요.',{date:g.event.date,event:content(g.event.title)}):'');}
 if(card.scheduleTrigger){const e=card.scheduleTrigger;return t('{date}에 ‘{event}’ 일정이 있지만, 슬라이드 구성은 아직 비어 있어요. 전달할 주장과 자료 순서를 먼저 정리해 보세요.',{date:e.date,event:content(e.title)});}
 if(card.fills)return t('‘{source}’에서 이어질 ‘{topic}’ 항목이 아직 비어 있어요. 이번에는 이 부분에 들어갈 내용을 함께 정해 보세요.',{source:source||t('현재 정한 내용'),topic:t(card.title)});
 if(card.semanticCheck==='training')return t('‘{source}’에 필요한 학습 데이터를 어디서 구하고 어떻게 준비할지 더 정해야 해요. 데이터 확보 방법부터 함께 살펴보세요.',{source});
 if(card.semanticCheck==='reuse')return t('‘{source}’을 활용할 때 기존 기술과 우리 팀이 새로 만드는 부분을 구분해 보세요. 이 해결법만의 가치를 설명하는 데 도움이 돼요.',{source});
 if(card.id.startsWith('verify:'))return t('‘{source}’을 확인할 방법을 더 정리할 수 있어요. 무엇을 확인하고 어떤 결과를 기준으로 판단할지 함께 정해 보세요.',{source});
 if(card.main&&card.targetId){
  const graph=preparationGraph(opening||{},'problem-solving'),related=graph.nodes.filter(n=>!n.temporary&&(n.scopeId===card.targetId||graph.edges.some(e=>e.from===card.targetId&&e.to===n.id))),roles=new Set(related.map(nodeRole));
  const missing=card.roles.filter(role=>!roles.has(role)).slice(0,3).map(role=>t(HISTRON.nodes[role]?.label||role));
  return missing.length?t('‘{source}’을 더 구체화할 수 있어요. 아직 정리되지 않은 {items}부터 이야기해 보세요.',{source,items:missing.join(', ')}):t('‘{source}’을 어떻게 만들고 사용할지 더 구체적으로 살펴볼 수 있어요.',{source});
 }
 if(card.action==='outline')return t('지금까지 정한 내용을 발표나 보고서로 이어 볼 차례예요. 각 장에서 전할 주장과 이를 뒷받침할 자료를 순서대로 정리해 보세요.');
 return t(card.reason||'');
}
function reasonMarkup(card,opening,{t,esc}){
 const fragments=[],text=agendaReason(card,opening,{t,content:value=>{fragments.push(value);return `\uFFF0${fragments.length-1}\uFFF1`;}});
 return esc(text).replace(/\uFFF0(\d+)\uFFF1/g,(_,i)=>`<span data-content-text>${esc(fragments[+i])}</span>`);
}
export function agendaDetails(card,opening,{t,esc,icon}){
 const definition=discussionDefinition(card),constraints=agendaConstraints(opening),blocked=card.evaluation?.blockedBy||[],notice=blocked.some(k=>k.endsWith('-unknown'))?'이 주제를 지금 다룰 만큼 정보가 충분하지 않아요. 필요한 내용을 더 적거나 직접 선택해 주세요.':blocked.includes('goal')?'이번 준비 목표의 남은 조건과 직접 연결되지 않아 추천에서 뺐어요. 직접 선택할 수 있어요.':blocked.includes('fit')?'지금 정한 일정이나 조건으로는 이번에 다루기 어려울 수 있어요. 아래 내용을 확인해 주세요.':blocked.includes('uncovered')?'현재 기록에 이 내용의 답이 있어, 같은 내용을 다시 추천하지 않았어요.':blocked.includes('need')?'현재 작성한 내용만으로는 이 주제가 다음 순서인지 분명하지 않아요.':blocked.length?'다른 안건을 먼저 추천했어요.':'';
 const sections={eligibility:notice?`<section class="future-eligibility"><h4>${t('지금 추천하지 않은 이유')}</h4><p>${t(notice)}</p></section>`:'',question:`<p class="future-question">${esc(t(card.question,card.questionValues||{}))}</p>`,source:card.source?`<section><h4>${t('지금 정한 내용')}</h4><p>${esc(card.source||'')}</p></section>`:'',reason:card.reason||card.fills?`<section><h4>${t('추천 이유')}</h4><p>${reasonMarkup(card,opening,{t,esc})}</p></section>`:'',constraints:constraints.length?`<section class="agenda-constraints"><h4>${icon('calendar')} ${t('일정과 조건')}</h4><ul>${constraints.map(c=>`<li>${esc(c.text)}</li>`).join('')}</ul></section>`:''};
 return definition.future.panel.map(key=>sections[key]||'').join('');
}
// One deck of what the map actually asks for (empty slots, deferred decisions, memos); the generic
// "explore this further" cards only appear when the map asks for nothing. Cards taken off the list return at the end.
export function renderAgendaDeck({cards,choices={},index=0,owner,memos=[],editing=false,opening,browsing=false,recommending=false,t,esc,icon}){
  const recommendations=currentRecommendations(opening)?opening.agendaRecommendations:null;
  const main=cards.filter(c=>c.main),open=cards.filter(card=>(!card.main||card.recommended)&&(browsing||!card.directOnly)&&!card.id.startsWith('memo:')&&choices[card.id]!=='queued'),asked=open.filter(card=>card.recommended),pool=browsing?open:recommendations?asked:asked.length?asked:open;
  const available=pool.map((card,i)=>[card,i]).sort(([a,i],[b,j])=>(choices[a.id]==='deferred')-(choices[b.id]==='deferred')||i-j).map(([card])=>card),position=available.length?Math.min(index,available.length-1):0,card=available[position];
  const mainButton=c=>`<button type="button" class="discussion-look-${discussionLook(c)}" data-workspace-action="agenda-queue" data-id="${esc(c.id)}" ${!owner||choices[c.id]==='queued'?'disabled':''}>${icon(look(c).icon)}<strong>${t(c.title)}</strong>${c.source?`<span>${esc(c.source)}</span>`:''}${icon('plus')}</button>`;
  const solutionMains=main.filter(c=>isSolutionTopology(c.topology));
  const mainChoices=main.filter(c=>!isSolutionTopology(c.topology)).map(mainButton).join('')+(solutionMains.length?`<button type="button" class="discussion-look-solution-detail" data-workspace-action="agenda-solutions" ${owner?'':'disabled'}>${icon(DISCUSSION_LOOKS['solution-detail'].icon)}<strong>${t('해결법 구체화')}</strong>${icon('plus')}</button>`:'');
  const queued=cards.filter(card=>choices[card.id]==='queued');
  const queue=queued.length?`<aside class="agenda-queue"><h3>${t('고른 주제')} <span>${queued.length}</span></h3><div class="agenda-queue-list">${queued.length?queued.map((card,i)=>`<article class="discussion-look-${discussionLook(card)}"><span class="queue-number">${i+1}</span><div><span class="discussion-mark" aria-hidden="true">${icon(look(card).icon)}</span><strong>${isSolutionTopology(card.topology)?esc(card.source):t(card.title)}</strong>${isSolutionTopology(card.topology)?`<small>${t(card.title)}</small>`:`<p>${esc(card.source||'')}</p>`}${card.goal&&!card.goal.checks.length?`<p class="agenda-goal-changed">${t('현재 목표와의 연결을 다시 확인해 주세요.')}</p>`:''}</div>${owner?`<button class="agenda-remove" data-workspace-action="agenda-defer" data-id="${esc(card.id)}" aria-label="${t('목록에서 빼기')} / ${esc(t(card.title))}" title="${t('목록에서 빼기')}">${icon('close')}</button>`:''}</article>`).join(''):`<p>${t('카드를 골라 준비 목록에 추가하세요.')}</p>`}</div>${owner?`<button class="primary agenda-batch-start" data-workspace-action="agendas-start" ${queued.length?'':'disabled'}>${t(editing?'선택한 주제 적용':'팀원들과 준비하기')} ${icon('next')}</button>`:''}</aside>`:'';
  const definition=card&&discussionDefinition(card),constraints=agendaConstraints(opening);
  const deck=card?`<div class="agenda-deck"><article class="agenda-card discussion-look-${discussionLook(card)}" data-agenda-card="${esc(card.id)}">
    <header class="agenda-card-heading"><span class="agenda-glyph" aria-hidden="true">${icon(look(card).icon)}</span><div><h3>${esc(t(card.title))}</h3></div><span class="agenda-counter">${position+1} / ${available.length}</span></header>
    <div class="agenda-card-body"><p class="agenda-question">${esc(t(card.question,card.questionValues||{}))}</p>
    ${card.source?`<div class="agenda-start"><span>${t('지금 정한 내용')}</span><p>${esc(card.source||'')}</p></div>`:''}
    <p class="agenda-outcome">${icon('next')}<span>${esc(t(definition.outcome))}</span></p>
    ${card.reason||card.fills?`<div class="agenda-reason"><strong>${t('추천 이유')}</strong><p>${reasonMarkup(card,opening,{t,esc})}</p></div>`:''}
    ${card.origin==='jev'&&constraints.length?`<details class="agenda-constraints"><summary>${icon('calendar')} ${t('일정과 조건')}</summary><ul>${constraints.map(c=>`<li>${esc(c.text)}</li>`).join('')}</ul></details>`:''}
    </div>${owner||card.action==='outline'?`<footer>${card.action==='outline'?`<button class="primary" data-workspace-action="agenda-outline">${t('슬라이드에서 구성하기')} ${icon('next')}</button>`:`<button class="primary" data-workspace-action="agenda-queue" data-id="${esc(card.id)}">${icon('plus')} ${t('준비 목록에 추가')}</button>`}</footer>`:''}
  </article></div>${available.length>1?`<div class="agenda-browse"><button data-workspace-action="agenda-prev" ${position===0?'disabled':''}>← ${t('이전 안건')}</button><button data-workspace-action="agenda-next" ${position===available.length-1?'disabled':''}>${t('다음 안건')} →</button></div>`:''}`:`<div class="agenda-deck-empty"><p>${t('여기에서 더 고를 안건이 없어요.')}</p></div>`;
  // Meeting memos are shown as plain notes to keep in mind, not as agenda cards.
  const notes=memos.length?`<section class="agenda-memos"><h3>${t('회의에서 남긴 메모')}</h3><ul>${memos.map(m=>`<li>${esc(m.content)}</li>`).join('')}</ul></section>`:'';
  return `<section class="agenda-planner${!card?' main-only':''}" data-agenda-deck><header><h2>${t(editing?'함께 준비할 주제를 바꿀까요?':'이번에 무엇을 함께 정할까요?')}</h2><p>${t(owner?'주제를 고르면 팀원들이 각자의 생각을 준비할 수 있어요.':'팀이 함께 준비할 주제를 고르고 있어요.')}</p><div class="agenda-tools">${owner?`<button class="agenda-recommend" data-workspace-action="agendas-recommend" ${recommending?'disabled':''}>${icon(recommending?'refresh':'session')} ${t(recommending?'추천 중…':recommendations?'다시 추천받기':'안건 추천')}</button>`:''}<button class="text" data-workspace-action="agenda-browse-all">${t(browsing?'추천으로 돌아가기':'직접 고르기')}</button>${editing?`<button class="text" data-workspace-action="agenda-edit-cancel">${t('준비로 돌아가기')}</button>`:''}</div></header>${recommendations?`<div class="agenda-recommendation-summary"><p>${t(recommendations.fallback?'내용을 판단할 정보가 부족한 후보는 추천에서 뺐어요. 직접 고를 수 있어요.':recommendations.cards.length?'지금 논의할 만한 안건을 골랐어요.':'현재 내용에서 추가로 추천할 안건을 찾지 못했어요.')}</p>${owner&&recommendations.nextOffset!==null&&recommendations.nextOffset!==undefined?`<button class="text" data-workspace-action="agendas-recommend" data-next="${recommendations.nextOffset}" ${recommending?'disabled':''}>${t('다른 후보도 찾아보기')}</button>`:''}</div>`:''}${main.length&&(!card||browsing)?`<div class="main-discussions">${mainChoices}</div>`:''}<div class="agenda-planner-grid${queued.length?'':' no-queue'}"><section class="agenda-candidates">${card||!main.length?deck:''}</section><div class="agenda-side">${queue}${notes}</div></div>${queued.length&&owner?`<div class="agenda-mobile-start"><button type="button" class="primary" data-workspace-action="agendas-start">${t(editing?'선택한 주제 적용':'고른 {n}개 주제 준비하기',{n:queued.length})} ${icon('next')}</button></div>`:''}<p class="workspace-status" data-workspace-status role="status" hidden></p></section>`;
}
