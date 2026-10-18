import {CASES,LABELS,RELATIONS,QUESTIONS,createStore,questions,recommendedQuestion,answerQuestion,deferQuestion,reviseNode} from './differentiation.mjs';

const STATUS={pending:'아직 다루지 않음',answered:'답변 기록 있음',deferred:'보류함',review:'다시 살펴보기'};
export function mountDifferentiation({app,icon,esc,diagram}) {
  const store=createStore(localStorage),params=new URLSearchParams(location.search);
  let caseId=CASES.some(c=>c.id===params.get('case'))?params.get('case'):'comparison';
  let state,view=['session','map','history'].includes(params.get('view'))?params.get('view'):'session',selectedNode=null,error='',notice='',unsaved=false,nodeDirty=false,drag=null,suppressClick=false;
  const warned=new Set();
  const info=text=>`<p class="adaptive-info">${icon('info')}<span>${esc(text)}</span></p>`;
  const current=()=>questions(state).find(q=>q.id===state.activeQuestion)||recommendedQuestion(state);
  const values=q=>state.drafts[q.id]||{text:q.record?.action==='answer'?q.record.text:q.answer?.title||'',reason:q.record?.reason||q.answer?.reason||''};
  function commit(next,keepDraft=false) {
    try{store.save(next);state=next;unsaved=false;error='';return true;}
    catch(e){if(keepDraft){state=next;unsaved=true;}error=e.message;return false;}
  }
  function url() {history.replaceState(null,'',`?flow=differentiation&case=${caseId}${view==='session'?'':`&view=${view}`}`);}
  function load() {
    try{state=store.load(caseId);selectedNode=null;error='';unsaved=false;nodeDirty=false;url();render();}
    catch(e){app.innerHTML=`<main class="adaptive-load-error"><h1>저장한 검토를 열지 못했습니다</h1><p>${esc(e.message)}</p><a href="./">체험 목록으로 돌아가기</a></main>`;}
  }
  function graphSvg(q=null,positions=state.positions) {
    const rec=q?{key:`adaptive-${q.id}`,reason:q.reason,contextIds:q.contextIds,gap:q.gap}:{key:'adaptive-map',reason:'이 목표에 남긴 실제 노드와 관계',contextIds:state.nodes.map(n=>n.id)};
    return diagram({...rec,interactive:true,positions:q?{}:positions},state,LABELS,RELATIONS);
  }
  function graph(q=null) {
    return `<div class="adaptive-graph" tabindex="0" role="region" aria-label="${q?'질문에 사용한 관련 노드와 비어 있는 연결':'전체 판단 그래프. 노드를 끌거나 Shift와 방향키로 옮길 수 있습니다.'}">${graphSvg(q)}</div>`;
  }
  function nodeDetail() {
    const n=state.nodes.find(n=>n.id===selectedNode);
    if(!n)return '';
    return `<section class="adaptive-node-detail"><header><h2>${icon('map')} ${esc(LABELS[n.type])}</h2><button class="quiet small" type="button" data-goal-action="close-node" aria-label="노드 상세 닫기">${icon('close')}</button></header><form id="adaptive-node-form" data-node-id="${esc(n.id)}"><label for="adaptive-node-title">내용</label><textarea id="adaptive-node-title" name="text" maxlength="4000">${esc(n.title)}</textarea><label for="adaptive-node-reason">수정 이유 · 선택</label><textarea id="adaptive-node-reason" name="reason" maxlength="2000" rows="2">${esc(n.reason||'')}</textarea><button type="submit" class="full">수정하고 질문 다시 살펴보기</button><button type="button" class="quiet full" data-goal-action="cancel-node">수정 취소</button></form><div class="adaptive-node-source"><h3>${icon('file')} 이 내용의 출처</h3><p>${esc(n.source.label)}</p>${n.source.text!==n.title?`<blockquote>${esc(n.source.text)}</blockquote>`:''}</div>${info(n.type==='verification'?'검증 계획입니다. 측정 자료나 효과 입증으로 표시하지 않습니다.':n.status==='hypothesis'?'현재 사례의 가설입니다. 사실로 검증됐다는 의미가 아닙니다.':'사용자가 남긴 판단의 기록입니다. 내용의 진실성을 보증하지 않습니다.')}</section>`;
  }
  function navigation() {
    return `<aside class="sidebar adaptive-sidebar"><a class="workspace-name" href="./">팀플은 계속되어야 한다</a><p class="adaptive-sidebar-goal">차별성 검토</p><nav class="nav" aria-label="목표 세션 메뉴">${[['session','session','세션'],['map','map','판단 그래프'],['history','history','검토 기록']].map(([id,glyph,label])=>`<button data-goal-action="view" data-view="${id}" ${view===id?'class="active" aria-current="page"':''}>${icon(glyph)}${label}</button>`).join('')}</nav><div class="sidebar-bottom"><p>구조 점검 규칙으로 진행하는<br>설계 검증 체험입니다.</p><a href="./">이전 목업·저장한 프로젝트</a></div></aside>`;
  }
  function topics() {
    return `<section class="adaptive-topics"><h2>세션에서 다룰 논의</h2>${questions(state).map(q=>`<button data-goal-action="question" data-id="${q.id}" class="adaptive-topic ${current()?.id===q.id?'selected':''}"><span>${esc(q.short)}</span><small class="status-${q.status}">${esc(STATUS[q.status])}</small>${icon('next')}</button>`).join('')}</section>`;
  }
  function session() {
    const q=current();
    if(!q)return `<div class="adaptive-layout"><section class="adaptive-summary"><span class="adaptive-kicker">차별성 검토</span><h1>남긴 판단을 다음 논의에 이어가세요</h1><p>현재 질문은 답변했거나 보류했습니다. 필요한 논의를 다시 선택할 수 있습니다.</p>${questions(state).map(item=>`<article><h2>${esc(item.short)}</h2><p>${item.answer?esc(item.answer.title):'보류한 질문입니다. 답변은 아직 남기지 않았습니다.'}</p><button data-goal-action="question" data-id="${item.id}">${item.answer?'답변 다시 살펴보기':'이 논의 이어가기'} ${icon('next')}</button></article>`).join('')}${info('실제 편익은 아직 검증하지 않았습니다. 검증 계획과 측정 결과는 구분해서 남겨야 합니다.')}<button data-goal-action="view" data-view="map" class="primary">판단 그래프 보기 ${icon('map')}</button></section><aside class="adaptive-context">${topics()}${nodeDetail()}</aside></div>`;
    const draft=values(q);
    return `<header class="adaptive-question-heading"><span class="adaptive-kicker">${esc(state.goal.title)}</span><h1>${esc(q.title)}</h1>${q.status==='review'?info('관련 내용이 변경돼 이전 답변을 다시 살펴보는 중입니다. 기존 답변은 보존돼 있습니다.'):''}</header><div class="adaptive-layout"><section class="adaptive-answer"><form id="adaptive-answer-form" data-question-id="${q.id}"><label for="adaptive-answer">팀의 답변</label><textarea id="adaptive-answer" name="text" maxlength="4000" placeholder="${esc(q.placeholder)}">${esc(draft.text)}</textarea><div id="adaptive-input-hint">${warned.has(q.id)?info('답변을 남기면 다음 질문을 정하는 데 도움이 됩니다. 다시 진행하면 이 질문을 보류하고 넘어갑니다.'):info(q.prompt)}</div><label for="adaptive-reason">이유·남은 우려 <span>선택</span></label><textarea id="adaptive-reason" name="reason" maxlength="2000" placeholder="선택한 이유나 아직 확인하지 못한 점을 남겨도 좋아요.">${esc(draft.reason)}</textarea><p class="adaptive-destination">${icon('map')} 답변은 <strong>${esc(q.label)}</strong> 노드로 아래 관련 내용에 연결됩니다.</p><div class="adaptive-answer-actions"><button type="submit" class="primary">${q.answer?'답변 수정하고 다음 질문 보기':'답변을 그래프에 반영'} ${icon('next')}</button><button type="button" class="quiet" data-goal-action="defer" data-id="${q.id}">이 질문은 보류</button></div><div id="adaptive-button-hint">${warned.has(q.id)?info('한 번 더 진행하면 답변 없이 보류하고 다음 질문을 봅니다.'):info('반영한 노드와 관계를 다시 읽어 다음 질문을 고릅니다. 순서는 언제든 바꿀 수 있습니다.')}</div></form><section class="adaptive-connection"><h2>${icon('map')} 이 질문과 연결된 내용</h2>${graph(q)}<p>노드를 누르면 내용과 출처를 확인·수정할 수 있습니다. 점선은 아직 연결되지 않은 기록입니다.</p></section></section><aside class="adaptive-context"><section class="adaptive-why"><h2>${icon('info')} 이 질문이 필요한 이유</h2><p>${esc(q.reason)}</p></section>${topics()}${nodeDetail()}</aside></div>`;
  }
  function records() {
    return `<header class="adaptive-question-heading"><h1>검토 기록</h1><p>이전 답변과 수정 이유, 질문을 고를 때 사용한 연결을 보존합니다.</p></header><div class="adaptive-records">${state.records.length?[...state.records].reverse().map(r=>{
      const q=QUESTIONS.find(item=>item.id===r.questionId),n=state.nodes.find(item=>item.id===r.nodeId);
      return `<article><header><h2>${esc(q?.short||LABELS[n?.type]||'노드 수정')}</h2><span>${r.action==='defer'?'보류':r.action==='revise'?'내용 수정':r.sourceKind==='fixture'?'준비된 가상 기록':'답변 반영'}</span></header>${r.before&&r.before!==r.text?`<h3>수정 전</h3><p>${esc(r.before)}</p><h3>수정 후</h3>`:''}${r.text?`<p>${esc(r.text)}</p>`:''}${r.reason?`<h3>이유·남은 우려</h3><p>${esc(r.reason)}</p>`:''}${r.trace?`<div class="adaptive-record-trace"><h3>이 질문을 고를 때 본 내용</h3><ul>${(r.trace.nodes||r.trace.nodeIds.map(id=>({title:id}))).map(node=>`<li>${esc(node.title)}</li>`).join('')}</ul><small>당시 입력 버전과 연결 경로를 함께 보관합니다.</small></div>`:''}</article>`;
    }).join(''):'<p class="muted">답변하거나 보류한 논의가 이곳에 남습니다.</p>'}</div>`;
  }
  function render() {
    const names={session:'세션',map:'판단 그래프',history:'검토 기록'};
    app.innerHTML=`<div class="shell adaptive-shell">${navigation()}<main><header class="topbar"><div class="breadcrumb"><span>차별성 검토</span><span>/</span><strong>${names[view]}</strong></div><span class="mock-status">이 브라우저에만 저장 · 실제 AI 호출 없음</span></header><div class="adaptive-content"><div class="adaptive-case-bar"><label for="adaptive-case">검증용 사례</label><select id="adaptive-case">${CASES.map(c=>`<option value="${c.id}" ${caseId===c.id?'selected':''}>${esc(c.title)}</option>`).join('')}</select><span>가상 사례 · 경쟁 서비스 비교 결과 아님</span></div><div id="adaptive-message" role="status" aria-live="polite">${error?`<p class="error-note">${esc(error)}</p>`:notice?info(notice):''}</div>${view==='session'?session():view==='history'?records():`<header class="adaptive-question-heading"><h1>이 목표의 판단 그래프</h1><p>기존 내용과 직접 남긴 답변이 어떻게 연결됐는지 살펴보세요.</p></header><div class="adaptive-map-layout"><section class="adaptive-map-board"><div class="adaptive-map-toolbar"><span>노드 드래그 · 클릭해 내용 확인</span><button class="small" data-goal-action="align">${icon('align')} 좌→우 정렬</button></div>${graph()}${info('편익은 가설이고 검증 계획은 계획입니다. 연결됐다는 사실이 효과를 입증하지 않습니다.')}</section><aside class="adaptive-context">${nodeDetail()||'<p class="muted adaptive-select-note">노드를 눌러 내용과 출처를 확인하세요.</p>'}${topics()}</aside></div>`}</div></main></div>`;
  }
  function showError() {const el=app.querySelector('#adaptive-message');if(el)el.innerHTML=`<p class="error-note">${esc(error)}</p>`;}
  app.addEventListener('input',e=>{
    if(e.target.closest('#adaptive-answer-form')){
      const form=e.target.closest('form'),id=form.dataset.questionId;
      const next=structuredClone(state);next.drafts[id]={text:form.elements.text.value,reason:form.elements.reason.value};next.revision++;
      if(!commit(next,true))showError();
    }
    if(e.target.closest('#adaptive-node-form'))nodeDirty=true;
  });
  app.addEventListener('change',e=>{
    if(e.target.id!=='adaptive-case')return;
    if(unsaved||nodeDirty){error='저장하지 못한 입력이 있습니다. 현재 내용을 저장하거나 복사한 뒤 사례를 바꿔 주세요.';showError();e.target.value=caseId;return;}
    caseId=e.target.value;notice='';load();
  });
  app.addEventListener('submit',e=>{
    if(!['adaptive-answer-form','adaptive-node-form'].includes(e.target.id))return;
    e.preventDefault();const form=e.target,data=Object.fromEntries(new FormData(form));
    try{
      if(form.id==='adaptive-node-form'){
        if(!commit(reviseNode(state,form.dataset.nodeId,data.text,data.reason))){showError();return;}
        nodeDirty=false;notice='수정한 내용을 바탕으로 관련 질문을 다시 살펴봅니다. 이전 내용은 검토 기록에 남겼습니다.';selectedNode=null;view='session';url();render();return;
      }
      const id=form.dataset.questionId;
      if(nodeDirty){error='오른쪽에서 수정 중인 노드 내용을 먼저 저장해 주세요.';showError();return;}
      if(!data.text.trim()&&!warned.has(id)){warned.add(id);render();app.querySelector('#adaptive-answer')?.focus();return;}
      const next=data.text.trim()?answerQuestion(state,id,data.text,data.reason):deferQuestion(state,id,data.reason);
      if(!commit(next)){showError();return;}
      notice=data.text.trim()?'답변을 노드로 연결했습니다. 바뀐 연결에서 다음 질문을 골랐습니다.':'답변 없이 이 질문을 보류했습니다. 내용은 나중에 이어갈 수 있습니다.';
      selectedNode=null;render();app.querySelector('.adaptive-question-heading h1')?.scrollIntoView({block:'start'});
    }catch(e){error=e.message;showError();}
  });
  app.addEventListener('click',e=>{
    if(suppressClick){suppressClick=false;e.preventDefault();return;}
    const node=e.target.closest('[data-adaptive-node]');
    if(node){if(unsaved||nodeDirty){error='수정 중인 내용을 먼저 저장해 주세요.';showError();return;}selectedNode=node.dataset.adaptiveNode;render();app.querySelector('.adaptive-node-detail')?.scrollIntoView({block:'nearest'});return;}
    const button=e.target.closest('[data-goal-action]');if(!button)return;
    if(button.dataset.goalAction==='cancel-node'){nodeDirty=false;selectedNode=null;render();return;}
    if(unsaved||nodeDirty){error='저장하지 못한 내용이 있습니다. 먼저 저장하거나 입력 내용을 복사해 주세요.';showError();return;}
    notice='';error='';
    if(button.dataset.goalAction==='view'){view=button.dataset.view;selectedNode=null;url();render();}
    if(button.dataset.goalAction==='close-node'){selectedNode=null;render();}
    if(button.dataset.goalAction==='align'){const next=structuredClone(state);next.positions={};next.revision++;if(commit(next))render();else showError();}
    if(button.dataset.goalAction==='question'){
      const next=structuredClone(state);next.activeQuestion=button.dataset.id;next.revision++;
      if(commit(next)){view='session';url();render();}else showError();
    }
    if(button.dataset.goalAction==='defer'){
      const id=button.dataset.id,reason=state.drafts[id]?.reason||'';
      if(commit(deferQuestion(state,id,reason))){notice='이 질문을 보류했습니다. 오른쪽 논의 목록에서 다시 이어갈 수 있습니다.';render();}else showError();
    }
  });
  app.addEventListener('pointerdown',e=>{
    const node=e.target.closest('[data-adaptive-node]');
    if(view!=='map'||!node||e.button!==0||unsaved||nodeDirty)return;
    const matrix=node.ownerSVGElement.getScreenCTM();if(!matrix)return;
    drag={id:node.dataset.adaptiveNode,pointerId:e.pointerId,inverse:matrix.inverse(),point:new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()),start:{x:Number(node.dataset.nodeX),y:Number(node.dataset.nodeY)},positions:state.positions,container:node.closest('.adaptive-graph'),moved:false};
  });
  app.addEventListener('pointermove',e=>{
    if(!drag||drag.pointerId!==e.pointerId)return;
    const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(drag.inverse),dx=point.x-drag.point.x,dy=point.y-drag.point.y;
    if(!drag.moved&&Math.hypot(dx,dy)<4)return;
    if(!drag.moved)app.setPointerCapture(e.pointerId);
    drag.moved=true;drag.positions={...state.positions,[drag.id]:{x:Math.max(24,Math.min(100000,drag.start.x+dx)),y:Math.max(24,Math.min(100000,drag.start.y+dy))}};
    drag.container.innerHTML=graphSvg(null,drag.positions);
  });
  const release=e=>{
    if(!drag||drag.pointerId!==e.pointerId)return;
    const movement=drag;drag=null;if(app.hasPointerCapture(e.pointerId))app.releasePointerCapture(e.pointerId);
    if(e.type==='pointercancel'){movement.container.innerHTML=graphSvg();return;}
    if(movement.moved){suppressClick=true;const next=structuredClone(state);next.positions=movement.positions;next.revision++;if(commit(next))render();else{movement.container.innerHTML=graphSvg();showError();}}
  };
  app.addEventListener('pointerup',release);app.addEventListener('pointercancel',release);
  app.addEventListener('keydown',e=>{
    if(!e.target.matches('[data-adaptive-node]'))return;
    if(['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));return;}
    const delta={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]}[e.key];
    if(view!=='map'||!e.shiftKey||!delta||unsaved||nodeDirty)return;
    e.preventDefault();const id=e.target.dataset.adaptiveNode,next=structuredClone(state);
    next.positions[id]={x:Math.max(24,Math.min(100000,Number(e.target.dataset.nodeX)+delta[0])),y:Math.max(24,Math.min(100000,Number(e.target.dataset.nodeY)+delta[1]))};next.revision++;
    if(commit(next)){render();[...app.querySelectorAll('[data-adaptive-node]')].find(node=>node.dataset.adaptiveNode===id)?.focus({preventScroll:true});}else showError();
  });
  window.addEventListener('beforeunload',e=>{if(unsaved||nodeDirty){e.preventDefault();e.returnValue='';}});
  load();
}
