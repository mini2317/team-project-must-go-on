import {createMock,DEMO_EXPERIENCE,sourceTraces} from './mock.mjs';
import {withRecommendedGaps,layoutGraph,resizeGraph,dragPosition,edgeRoute,fitGraph} from './graph.mjs';
const app = document.querySelector('#app');
const dialog = document.querySelector('#node-dialog');
const TYPES = { problem:'문제 정의', subject:'대상', context:'상황', observation:'불편', solution:'해결안', evidence:'근거', decision:'결정' };
let graphProject=null,graphScope='all',graphSelection=null,graphPanel=null,graphView=null,graphLayout=null,graphData=null,graphResize=null,graphEvents=null;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ICONS = {
  problem:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/>',
  subject:'<circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/>',
  context:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  observation:'<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v4m0 4v.1"/>',
  solution:'<path d="M8 15a7 7 0 1 1 8 0l-1 3H9l-1-3Zm1 6h6m-6-3h6"/>',
  evidence:'<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 12h5m-5 4h8"/>',
  decision:'<circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/>',
  map:'<circle cx="5" cy="12" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="19" cy="19" r="3"/><path d="m8 11 8-5m-8 7 8 5"/>',
  session:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8m-8 6h5M9 2v4m6-4v4"/>',
  history:'<path d="M3 10a9 9 0 1 1 1 8M3 3v7h7m2-4v6l4 2"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
  fit:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M9 9h6v6H9z"/>',
  align:'<rect x="2" y="4" width="5" height="6" rx="1"/><rect x="10" y="14" width="5" height="6" rx="1"/><rect x="18" y="4" width="4" height="6" rx="1"/><path d="M7 7h5v7m3 3h5v-7"/>',
  move:'<path d="M12 3v18M3 12h18m-12-6 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3"/>',
  file:'<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 12h8m-8 4h5"/>',
  edit:'<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14v6Z"/>',
  check:'<path d="m5 12 4 4L20 5"/>',alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4v.1"/>',
  spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>'
};
const icon=name=>`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||ICONS.map}</svg>`;
const relationName=relation=>({has_subject:'대상',occurs_in:'발생 상황',manifests_as:'관찰된 불편',considers:'해결안',selected_by:'선택·판단',supports:'뒷받침',challenges:'반박'})[relation]||'연결';
let room = null, tab = 'session', busy = false, dirty = false, storageAvailable = true;
let currentId = new URLSearchParams(location.search).get('project');
const mock=createMock(localStorage);
let toastTimer;
function readLocal(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function writeLocal(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { storageAvailable = false; toast('이 브라우저에 임시 저장할 수 없습니다. 목업 진행 내용을 저장하려면 브라우저의 사이트 데이터 설정을 확인해 주세요.', true); } }
function toast(message, error = false) {
  const element = document.querySelector('#toast');
  element.textContent = message; element.className = `show${error ? ' error' : ''}`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { element.className = ''; }, error ? 7500 : 4000);
}
async function request(action='',data,method='POST'){return mock.request(action,data,method,room?.id||currentId);}
function adopt(result) {
  room = result.room; currentId = room.id;selectedAgendaId=readLocal(`teamflow.mock.agenda.${room.id}`,null);
  history.replaceState(null, '', `?project=${room.id}`);
  tab = room.sessions.some(s => s.status === 'open' && !s.archivedAt) ? 'session' : 'map'; dirty = false; render();
}
const openSession = () => room.sessions.find(s=>s.id===selectedAgendaId&&s.status==='open'&&!s.archivedAt)||room.sessions.find(s=>s.status==='open'&&!s.archivedAt&&(!activeMeeting()||s.meetingId===activeMeeting().id));
const draftKey = s => `teamflow.mock.draft.${room.id}.${s.id}.${room.me.id}`;
let selectedAnswer = null,selectedAgendaId=null,mapMode='graph',selectedSourceId=null,showGaps=false;
const activeMeeting=()=>room.meetings?.find(m=>m.status==='open');
const FIELD_LABELS = { who:'누가', when:'언제 · 어떤 상황에서', what:'어떤 불편을 겪었나요?' };
const FOLLOW_UP = { who:'이 일을 겪은 사람은 누구인가요?', when:'언제, 어디서 또는 어떤 상황에서 일어났나요?', what:'구체적으로 어떤 점이 어렵거나 불편했나요?' };
function markedSource(raw, analysis) {
  const spans = (analysis?.spans || []).filter(s => Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= 0 && s.end <= raw.length && s.end > s.start).sort((a,b)=>a.start-b.start);
  let cursor=0,html='';
  for (const span of spans) { if (span.start < cursor) continue; html+=esc(raw.slice(cursor,span.start))+`<mark class="span-${esc(span.label)}" title="${esc(FIELD_LABELS[span.label])}">${esc(raw.slice(span.start,span.end))}</mark>`; cursor=span.end; }
  return html+esc(raw.slice(cursor));
}
function steps(s) {
  const current = s.stage === 'review' ? 1 : ['finalize','done'].includes(s.stage) ? 2 : 0;
  return `<ol class="session-steps">${['개인 준비','후보 검토','문제 확정'].map((label,i)=>`<li ${i===current?'aria-current="step"':''}><span>${i+1}.</span> ${label}</li>`).join('')}</ol>`;
}
function firstContent(s) {
  return `${steps(s)}${s.stage==='finalize'?finalizeContent(s):s.stage==='review' ? reviewContent(s) : prepareContent(s)}`;
}
function previewGraph(graph, problem) {
  const nodes=graph.nodes.filter(n=>n.id===problem.id||graph.edges.some(e=>e.from===problem.id&&e.to===n.id));
  const edges=graph.edges.filter(e=>e.from===problem.id),layout=layoutGraph(nodes,edges,{},nodeSizes(nodes));
  const key=`preview-${problem.id}`;
  return `<div class="preview-scroll" tabindex="0" role="region" aria-label="확정할 문제의 연결 미리보기. 좁은 화면에서는 좌우로 이동할 수 있습니다."><svg class="problem-preview" viewBox="0 0 ${layout.width} ${layout.height}" role="img" aria-labelledby="${key}-title" aria-describedby="${key}-description"><title id="${key}-title">${esc(problem.title)}: 문제 정의에서 대상·상황·불편으로 이어지는 연결</title><desc id="${key}-description">${esc(nodes.map(n=>TYPES[n.type]+': '+n.detail).join('; '))}</desc><defs><marker id="${key}-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z" fill="#8194b2"/></marker></defs>${edges.map(e=>{const route=edgeRoute(layout.positions.get(e.from),layout.positions.get(e.to),layout);return `<g class="graph-edge"><path d="${route.path}" marker-end="url(#${key}-arrow)"/><g class="edge-label" transform="translate(${route.label.x},${route.label.y})"><rect x="-38" y="-12" width="76" height="24" rx="5"/><text text-anchor="middle" dominant-baseline="central">${relationName(e.relation)}</text></g></g>`;}).join('')}${nodes.map(n=>{const p=layout.positions.get(n.id);return `<g class="type-${n.type}"><title>${esc(n.detail)}</title><rect class="preview-card" x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" rx="12"/><foreignObject x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}"><div xmlns="http://www.w3.org/1999/xhtml" class="preview-card-body"><span class="graph-node-type">${icon(n.type)} ${TYPES[n.type]}</span><strong>${esc(n.title)}</strong></div></foreignObject></g>`;}).join('')}</svg></div>`;
}
function finalizeContent(s) {
  const graph=s.preview||{nodes:[],edges:[]};
  const problems=graph.nodes.filter(n=>n.type==='problem');
  return `<section class="finalize-content"><h2>이 연결로 시작할까요?</h2><p class="muted">남긴 문제마다 대상·상황·불편이 연결됩니다. 아직 맵에 저장되지 않은 미리보기입니다.</p>${problems.map(p=>`<article class="final-problem">${previewGraph(graph,p)}<details class="preview-origin"><summary>선택한 이유와 원래 경험 확인</summary><p><strong>유지 이유</strong><br>${esc(p.reason)}</p><p><strong>문제 설명</strong><br>${esc(p.detail)}</p><blockquote>${esc(p.source)}</blockquote></details></article>`).join('')}<div class="next-explanation">${icon('evidence')}<p><strong>다음에는 이 불편을 확인할 근거를 모읍니다.</strong><span>경험이나 자료를 불편 노드에 연결하고, 해결안과 선택 이유를 이어갑니다. 근거와 해결안은 팀이 논의해 추가합니다.</span></p></div>${room.me.isOwner?'<div class="form-actions between"><button data-action="back-review">후보 다시 검토</button><button class="primary" data-action="finish">이 안건 확정해 맵에 반영</button></div>':'<p class="muted">진행자가 확정하면 이 연결이 맵에 반영됩니다.</p>'}</section>`;
}
function prepareContent(s) {
  const mine=s.answers.find(a=>a.memberId===room.me.id),c=mine?.candidate,draft=readLocal(draftKey(s),null);
  const raw=draft?.raw ?? mine?.raw ?? '';
  const localFields=draft?.answerVersion === mine?.version ? draft?.fields : null;
  const missing=c?.analysis?.missing || [];
  const canStart=s.submittedCount===room.members.length && s.submittedCount===s.confirmedCount && !pendingDraft(s);
  return `<div class="prepare-layout"><section class="writing"><h2>${esc(s.question)}</h2><p class="muted">이 안건에는 경험 하나를 적으세요. 다른 경험은 같은 세션에 새 안건으로 추가할 수 있습니다. 대상·상황·불편을 점검한 뒤 팀과 함께 검토합니다. 이 목업의 답변은 다른 사용자에게 전송되지 않습니다.</p><form id="answer-form" data-version="${esc(mine?.version || '')}"><label for="raw-answer">나의 경험</label><textarea id="raw-answer" name="raw" maxlength="4000" placeholder="예: 팀원들이 주제 선정 회의에서 다음에 무엇을 논의할지 몰라 같은 이야기를 반복했다." required>${esc(raw)}</textarea><button type="button" class="quiet sample-fill" data-action="sample-experience">샘플 경험 채우기</button><div class="form-actions between"><span id="draft-state" class="muted">${mine?'이 브라우저에 저장됨':'작성 중인 내용은 자동으로 임시 저장됩니다.'}</span><button type="submit" class="primary">${c?'수정한 경험 다시 정리':'대상·상황·불편 정리하기'}</button></div></form>${mine?.error?`<div class="error-note"><p>${esc(mine.error)}</p><button data-action="retry-summary">다시 분석하기</button></div>`:''}${c?`<section class="content-check"><h2>${c.confirmed?'경험 준비가 완료됐습니다':'경험의 핵심을 확인해 주세요'}</h2><p class="muted">${c.confirmed?'후보 검토로 넘어갈 준비가 됐습니다. 내용은 수정할 수 있습니다.':c.method==='sample'?'미리 준비한 샘플 구간입니다. 내용과 연결을 확인해 주세요.':'직접 쓴 경험은 아래 세 요소로 나눠 적어 주세요. 실제 모델 분석은 수행하지 않습니다.'}</p><div class="source-highlight">${markedSource(mine.raw,c.analysis)}</div><form id="fields-form" data-version="${esc(mine.version)}">${['who','when','what'].map(k=>`<label class="field-label field-${k}" for="field-${k}">${FIELD_LABELS[k]}</label>${missing.includes(k)&&!c.confirmed?`<p class="follow-up">${FOLLOW_UP[k]}</p>`:''}${k==='what'?`<textarea id="field-${k}" name="${k}" maxlength="2000" required>${esc(localFields?.[k]??c.fields[k])}</textarea>`:`<input id="field-${k}" name="${k}" maxlength="500" value="${esc(localFields?.[k]??c.fields[k])}" required>`}`).join('')}<div class="form-actions"><button type="submit" class="primary">${c.confirmed?'정리한 내용 저장':'경험 준비 완료'}</button></div></form></section>`:''}</section><aside class="participants"><h2>개인 준비 → 후보 검토</h2><p class="muted">대상·상황·불편을 확인한 뒤, 이 경험을 우리 팀이 다룰지 검토합니다.</p><p>${s.confirmedCount?'경험 준비가 완료됐습니다.':'아직 경험을 정리하는 중입니다.'}</p><button class="primary full" data-action="publish" ${canStart?'':'disabled'}>후보 검토로 가기</button><p class="mock-note">한 명이 흐름을 체험하는 목업입니다.</p></aside></div>`;
}
function reviewContent(s) {
  if (!s.answers.some(a=>a.id===selectedAnswer)) selectedAnswer=s.answers[0]?.id;
  const a=s.answers.find(a=>a.id===selectedAnswer),r=s.reviews.find(r=>r.answerId===a?.id),fields=a?.candidate?.fields;
  const pending=s.reviews.filter(r=>r.status==='pending').length,kept=s.reviews.filter(r=>r.status==='keep').length;
  return `<p class="review-intro">우리 팀이 다룰 경험을 남기고, 남기거나 제외한 이유를 적으세요. 확인한 불편을 문제 정의로 채워 두었습니다. 필요한 표현만 다듬으세요.</p><div class="review-layout"><section class="candidate-list"><h2>경험 후보</h2>${s.answers.map(answer=>{const review=s.reviews.find(r=>r.answerId===answer.id);return `<button class="candidate-row ${answer.id===selectedAnswer?'selected':''}" data-action="review-candidate" data-id="${esc(answer.id)}"><span class="candidate-author">${esc(answer.author)}<span>${{pending:'검토 전',keep:'유지',exclude:'제외'}[review?.status]}</span></span><strong>${esc(answer.candidate.fields.what)}</strong></button>`;}).join('')}<div class="review-progress"><p class="muted">${s.answers.length-pending} / ${s.answers.length}개 검토 완료 · ${kept}개 유지</p>${room.me.isOwner?`<button class="primary full" data-action="${kept?'finalize':'finish'}" ${pending?'disabled':''}>${kept?'남길 문제 정의 확인':'후보 검토 마치기'}</button>`:''}${!pending&&!kept?'<p class="muted">모두 제외하면 문제를 확정하지 않고 세션을 마칩니다. 새 세션에서 다른 경험을 탐색할 수 있습니다.</p>':''}</div></section><section class="review-detail"><h2>${esc(a?.author)}의 경험</h2><blockquote>${esc(a?.raw)}</blockquote><dl class="experience-fields">${['who','when','what'].map(k=>`<div><dt>${FIELD_LABELS[k]}</dt><dd>${esc(fields?.[k])}</dd></div>`).join('')}</dl><form id="review-form" data-answer-id="${esc(a?.id)}" data-version="${r?.version||1}" data-revision="${room.revision}"><label for="review-status">이 후보를 어떻게 할까요?</label><select id="review-status" name="status"><option value="keep" ${r?.status!=='exclude'?'selected':''}>유지하고 문제 정의하기</option><option value="exclude" ${r?.status==='exclude'?'selected':''}>제외하기</option></select><label for="review-reason">판단 이유</label><textarea id="review-reason" name="reason" maxlength="2000" placeholder="이 경험을 우리 팀이 다루려는 이유, 또는 이번에 제외하는 이유는 무엇인가요?" required>${esc(r?.reason)}</textarea><div id="problem-definition" ${r?.status==='exclude'?'hidden':''}><label for="problem-title">문제 정의</label><textarea id="problem-title" name="problemTitle" maxlength="4000" placeholder="예: 다음에 논의할 질문을 정하기 어렵다" ${r?.status==='exclude'?'':'required'}>${esc(r?.problemTitle||a?.candidate?.title)}</textarea><p class="field-help">불편 문구를 기본으로 사용합니다. 대상·상황·불편의 연결은 유지됩니다.</p><details class="problem-detail-edit"><summary>문제 설명 다듬기 · 기본은 원래 경험</summary><label for="problem-detail">문제 설명</label><textarea id="problem-detail" name="problemDetail" maxlength="4000">${esc(r?.problemDetail||a?.raw)}</textarea></details></div><p class="form-error" role="alert"></p><div class="form-actions"><button class="primary" type="submit">검토 결과 저장</button></div></form></section></div>`;
}
function pendingDraft(s) {
  const draft = readLocal(draftKey(s), null), mine = s.answers.find(a => a.memberId === room.me.id);
  if (!draft) return false;
  if ((draft.raw || '').trim() !== (mine?.raw || '')) return true;
  if (s.flow === 'problem-selection' && draft.answerVersion === mine?.version && draft.fields) return ['who','when','what'].some(k => draft.fields[k] !== undefined && draft.fields[k] !== mine?.candidate?.fields?.[k]);
  return draft.answerVersion === mine?.version && ((draft.title !== undefined && draft.title !== mine?.candidate?.title) || (draft.detail !== undefined && draft.detail !== mine?.candidate?.detail) || (draft.reason !== undefined && draft.reason !== (mine?.candidate?.reason||'')));
}
function entry() {
  const saved=mock.list();
  app.innerHTML=`<main class="entry"><div class="entry-inner"><a class="product-name" href="./">팀플은 계속되어야 한다</a><h1>경험에서 시작하는<br>우리 팀의 첫 문제.</h1><p class="muted">경험을 정리하고, 함께 다룰 문제를 고른 뒤 연결 그래프를 만들어 보세요.</p><div class="entry-actions"><button class="primary" data-action="new-demo">첫 세션 체험하기 →</button><button data-action="example-map">연결된 예시 맵 보기</button></div><p class="mock-note">인터랙션 목업 · 로그인 없이 체험합니다.<br>입력은 이 브라우저에만 저장되며 실제 AI 분석·공동 편집은 제공하지 않습니다.</p>${saved.length?`<section class="recent-projects"><h2>이어서 체험하기</h2>${saved.map(c=>`<button class="project-row" data-action="open-room" data-id="${esc(c.id)}">${esc(c.name)}<span>열기 →</span></button>`).join('')}</section>`:''}</div></main>`;
}
function heading(title, subtitle, action = '') { return `<div class="page-heading row between"><div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`; }
function nodeBody(n,context=false) {
  return `<span class="graph-node-type">${icon(n.type)} ${TYPES[n.type]}</span><strong>${esc(n.title)}</strong><span class="graph-node-note">${context?'다른 원문의 연결 맥락':nodeNote(n)}</span>`;
}
function nodeSizes(nodes) {
  const measure=document.createElement('div');measure.className='graph-measure';
  measure.innerHTML=nodes.map(n=>`<button type="button" class="graph-node type-${n.type}" data-size-id="${esc(n.id)}">${nodeBody(n)}</button>`).join('');
  document.body.append(measure);
  const sizes=Object.fromEntries([...measure.children].map(el=>[el.dataset.sizeId,{width:el.offsetWidth,height:el.offsetHeight}]));
  measure.remove();return sizes;
}
function mapContent() {
  if(graphProject!==room.id) {graphProject=room.id;graphScope='all';graphSelection=null;graphPanel=null;graphView=null;mapMode='graph';selectedSourceId=null;showGaps=false;}
  const traces=sourceTraces(room),mapped=new Set(traces.flatMap(t=>t.nodeIds));
  if(!traces.some(t=>t.id===selectedSourceId)&&selectedSourceId!=='unlinked')selectedSourceId=traces[0]?.id||'unlinked';
  const trace=traces.find(t=>t.id===selectedSourceId);
  const originIds=new Set(trace?.nodeIds||room.nodes.filter(n=>!mapped.has(n.id)).map(n=>n.id));
  const visibleIds=new Set(originIds);
  for(const e of room.edges)if(originIds.has(e.from)||originIds.has(e.to)){visibleIds.add(e.from);visibleIds.add(e.to);}
  const base=mapMode==='sources'?{nodes:room.nodes.filter(n=>visibleIds.has(n.id)),edges:room.edges.filter(e=>visibleIds.has(e.from)&&visibleIds.has(e.to))}:{nodes:room.nodes,edges:room.edges};
  graphScope=mapMode==='sources'?`source:${selectedSourceId}`:'all';
  graphData=showGaps?withRecommendedGaps(base,room.recommendations):base;
  graphLayout=layoutGraph(graphData.nodes,graphData.edges,room.positions,nodeSizes(graphData.nodes));
  if(graphSelection && !graphData.nodes.some(n=>n.id===graphSelection)) {graphSelection=null;if(graphPanel==='node') graphPanel=null;}
  const selected=room.nodes.find(n=>n.id===graphSelection);
  const nearby=new Set(graphSelection?[graphSelection,...graphData.edges.filter(e=>e.from===graphSelection||e.to===graphSelection).flatMap(e=>[e.from,e.to])]:[]);
  const paths=graphPaths();
  return `${heading('아이디어 맵','논의의 연결과 출발한 원문을 확인하세요. 필요한 안건은 세션에서 고릅니다.')}<section class="graph-workspace ${graphPanel?'with-panel':''}"><div class="graph-board"><div class="graph-toolbar"><div class="map-view-tabs" role="tablist" aria-label="맵 보기"><button role="tab" aria-selected="${mapMode==='graph'}" data-action="map-mode" data-mode="graph">${icon('map')} 전체 맵</button><button role="tab" aria-selected="${mapMode==='sources'}" data-action="map-mode" data-mode="sources">${icon('file')} 원문 추적</button></div><div class="graph-toolbar-actions"><button class="small" data-action="show-gaps" aria-pressed="${showGaps}" ${room.nodes.length?'':'disabled'}>${icon('alert')} 빠진 부분 표시</button><button class="small" data-action="graph-align" ${room.nodes.length?'':'disabled'} title="현재 보이는 노드를 연결 방향에 따라 다시 배치">${icon('align')} 좌→우 정렬</button><button class="small" data-action="add-node">${icon('plus')} 노드 추가</button></div></div>${mapMode==='sources'?sourcePanel(traces,trace,mapped):''}${graphData.nodes.length?`<div class="graph-viewport" id="graph-viewport" tabindex="0" role="region" aria-label="노드 연결 그래프. 노드를 드래그해 배치하고, 선택하면 이유를 확인합니다. 방향키로 화면을 이동하며 Shift와 방향키로 초점 노드를 옮깁니다."><div class="graph-stage" id="graph-stage"><svg class="graph-lines" viewBox="0 0 ${graphLayout.width} ${graphLayout.height}" aria-hidden="true"><defs>${['structural','supports','challenges','empty'].map(t=>`<marker id="arrow-${t}" class="arrow-${t}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker>`).join('')}</defs><g id="graph-edges">${paths}</g></svg>${graphData.nodes.map(n=>`<button class="graph-node type-${n.type} ${n.temporary?'is-empty':''} ${mapMode==='sources'&&!originIds.has(n.id)&&!n.temporary?'is-context':''} ${n.id===graphSelection?'is-selected':graphSelection&&!nearby.has(n.id)?'is-dim':''}" title="${n.temporary?'누락 이유와 추천 안건 보기':'드래그로 이동 · 클릭해 내용과 이유 보기'}" data-action="${n.temporary?'view-rec':'select-node'}" data-key="${esc(n.key)}" data-id="${esc(n.id)}" data-node-id="${esc(n.id)}" data-type="${n.type}" aria-label="${n.temporary?TYPES[n.type]+' 누락 · 세션에서 안건 보기':TYPES[n.type]+': '+esc(n.title)}">${nodeBody(n,mapMode==='sources'&&!originIds.has(n.id)&&!n.temporary)}<span class="node-port port-left"></span><span class="node-port port-right"></span><span class="node-port port-top"></span><span class="node-port port-bottom"></span></button>`).join('')}</div></div><div class="graph-controls"><span class="graph-help">${icon('move')} 노드 드래그로 배치 · 클릭해 이유 보기</span><div class="zoom-controls"><button data-action="graph-zoom-out" aria-label="축소" title="축소">${icon('minus')}</button><span id="graph-zoom-level">100%</span><button data-action="graph-zoom-in" aria-label="확대" title="확대">${icon('plus')}</button><button data-action="graph-fit" aria-label="전체 그래프 보기" title="전체 그래프 보기">${icon('fit')}</button></div></div>`:`<div class="empty">${icon('map')}<h3>${mapMode==='sources'?'이 원문에서 생성된 노드가 없습니다.':'아직 확정한 문제가 없습니다.'}</h3><p>${mapMode==='sources'?'제외한 답변이나 아직 맵에 연결하지 않은 기록은 노드를 만들지 않습니다.':'첫 세션에서 문제를 확정하면 구성 요소와 연결이 여기에 나타납니다.'}</p><button class="primary" data-action="tab" data-tab="session">첫 세션 진행</button></div>`}<footer class="graph-legend">${Object.keys(TYPES).filter(t=>graphData.nodes.some(n=>n.type===t)).map(t=>`<span class="type-${t}">${icon(t)} ${TYPES[t]}</span>`).join('')}${graphData.edges.some(e=>e.relation==='supports')?'<span class="edge-key"><i></i>뒷받침</span>':''}${graphData.edges.some(e=>e.relation==='challenges')?'<span class="edge-key refutes"><i></i>반박</span>':''}</footer></div>${graphPanel?`<aside class="graph-inspector"><header><h2>${graphPanel==='node'&&selected?icon(selected.type)+' '+TYPES[selected.type]:'빠진 부분'}</h2><button class="quiet small" data-action="graph-close-panel" aria-label="상세 패널 닫기">${icon('close')}</button></header>${graphPanel==='node'&&selected?nodeInspector(selected):gapInspector(room.recommendations.filter(r=>graphData.nodes.some(n=>n.id===r.targetId)))}</aside>`:''}</section>`;
}
function graphPaths() {
  return graphData.edges.map(e=>{
    const a=graphLayout.positions.get(e.from),b=graphLayout.positions.get(e.to);
    if(!a||!b) return '';
    const route=edgeRoute(a,b,graphLayout);
    const relation=relationName(e.relation),style=e.temporary?'empty':['supports','challenges'].includes(e.relation)?e.relation:'structural';
    const focused=graphSelection&&(e.from===graphSelection||e.to===graphSelection);
    return `<g class="graph-edge edge-${style} ${focused?'is-focused':graphSelection?'is-dim':''}" data-from="${esc(e.from)}" data-to="${esc(e.to)}"><path d="${route.path}" marker-end="url(#arrow-${style})"/><g class="edge-label" transform="translate(${route.label.x},${route.label.y})"><rect x="${-(relation.length*11+18)/2}" y="-11" width="${relation.length*11+18}" height="22" rx="5"/><text text-anchor="middle" dominant-baseline="central">${relation}</text></g></g>`;
  }).join('');
}
function nodeNote(node) {
  if(node.temporary) return `${icon('alert')} 아직 비어 있음 · 이유 보기`;
  if(node.type==='evidence') return `${icon('file')} ${node.sourceRef?'출처 기록됨':node.source?'세션 원답변 있음':'출처 추가 필요'}`;
  const links=room.edges.filter(e=>e.to===node.id&&['supports','challenges'].includes(e.relation));
  return links.some(e=>e.relation==='challenges')?`${icon('alert')} 반박 근거 있음`:links.some(e=>e.relation==='supports')?`${icon('check')} 뒷받침 근거 있음`:`${icon('file')} ${node.source?'원답변 있음':'직접 작성'}`;
}
function nodeInspector(node) {
  const related=room.edges.filter(e=>e.from===node.id||e.to===node.id);
  const origin=sourceTraces(room).find(t=>t.nodeIds.includes(node.id));
  const same=(a,b)=>a?.trim()===b?.trim();
  const detail=node.detail&&!same(node.title,node.detail)&&!same(node.source,node.detail)?node.detail:'';
  const meeting=room.meetings.find(m=>m.id===room.sessions.find(s=>s.id===node.sessionId)?.meetingId);
  return `<div class="inspector-actions"><button class="quiet small" data-action="edit-node" data-id="${esc(node.id)}">${icon('edit')} 편집</button>${node.type!=='evidence'?`<button class="quiet small" data-action="add-evidence" data-id="${esc(node.id)}">${icon('plus')} 근거 연결</button>`:''}</div><div class="inspector-body"><section class="inspector-section"><h3>내용</h3><p class="node-content">${esc(node.title)}</p>${detail?`<p class="inspector-detail">${esc(detail)}</p>`:''}</section><section class="inspector-section"><h3>남긴 이유</h3><p class="${node.reason?'':'muted'}">${node.reason?esc(node.reason):'아직 기록하지 않았습니다.'}</p></section><section class="inspector-section"><h3>연결</h3>${related.length?related.map(e=>{const other=room.nodes.find(n=>n.id===(e.from===node.id?e.to:e.from));return other?`<button class="neighbor type-${other.type}" data-action="select-node" data-id="${esc(other.id)}"><span>${e.from===node.id?'→ ':'← '}${relationName(e.relation)} · ${TYPES[other.type]}</span><strong>${icon(other.type)} ${esc(other.title)}</strong></button>`:'';}).join(''):'<p class="muted">아직 연결이 없습니다.</p>'}</section>${node.sourceRef||node.sourceExcerpt?`<section class="inspector-section"><h3>근거 자료</h3>${node.sourceRef?`<dl><dt>출처</dt><dd>${esc(node.sourceRef)}</dd></dl>`:''}${node.sourceExcerpt?`<dl><dt>인용·관찰 내용</dt><dd>${esc(node.sourceExcerpt)}</dd></dl>`:''}</section>`:''}${node.source?`<section class="inspector-section"><div class="inspector-section-heading"><h3>출발한 원문</h3>${origin?`<button class="quiet small" data-action="trace-node" data-id="${esc(origin.id)}">${icon('file')} 추적</button>`:''}</div><p class="source-meta">${esc(node.author)}${meeting?' · '+esc(meeting.title):''}</p>${same(node.source,node.title)?'<p class="muted">위 내용은 원문과 같습니다.</p>':`<blockquote class="source-document">${markedSource(node.source,origin?.candidate?.analysis)}</blockquote>`}</section>`:'<section class="inspector-section"><h3>출처</h3><p class="muted">맵에서 직접 작성한 노드입니다.</p></section>'}</div>`;
}
function mountGraph(showAll=false) {
  graphResize?.disconnect();graphEvents?.abort();
  const viewport=document.querySelector('#graph-viewport'),stage=document.querySelector('#graph-stage');
  if(!viewport||!stage) return;
  graphEvents=new AbortController();const signal=graphEvents.signal;
  placeGraph();
  const signature=room.id+':'+graphScope+':'+graphData.nodes.map(n=>n.id).join(',')+':'+graphData.edges.map(e=>e.from+e.to+e.relation).join(',');
  const fit=()=>{
    const width=viewport.clientWidth,height=viewport.clientHeight;
    let view=fitGraph(graphLayout,width,height);
    if(width<600 && !showAll){const node=graphData.nodes.find(n=>n.id===graphSelection)||graphData.nodes.find(n=>n.type==='problem')||graphData.nodes[0];const p=graphLayout.positions.get(node.id);view={zoom:.85,x:width/2-(p.x+p.width/2)*.85,y:height/2-(p.y+p.height/2)*.85};}
    graphView={...view,signature,width,height};applyGraphView();
  };
  if(!graphView||graphView.signature!==signature||graphView.width!==viewport.clientWidth||graphView.height!==viewport.clientHeight) fit();else applyGraphView();
  let drag=null,swallowClick=false;
  viewport.addEventListener('pointerdown',e=>{
    if(e.button!==0||busy||drag)return;
    const node=e.target.closest('.graph-node');if(node?.classList.contains('is-empty'))return;
    swallowClick=false;
    drag={x:e.clientX,y:e.clientY,viewX:graphView.x,viewY:graphView.y,node,id:node?.dataset.nodeId,start:node?graphLayout.positions.get(node.dataset.nodeId):null,moved:false};
    (node||viewport).setPointerCapture(e.pointerId);
  },{signal});
  viewport.addEventListener('pointermove',e=>{
    if(!drag)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<5)return;
    drag.moved=true;swallowClick=true;
    if(drag.node){drag.node.classList.add('is-dragging');graphLayout.positions.set(drag.id,dragPosition(drag.start,dx,dy,graphView.zoom));resizeGraph(graphLayout);placeGraph();}
    else {viewport.classList.add('is-panning');graphView.x=drag.viewX+dx;graphView.y=drag.viewY+dy;applyGraphView();}
  },{signal});
  const release=e=>{
    if(!drag)return;
    const current=drag;drag=null;viewport.classList.remove('is-panning');current.node?.classList.remove('is-dragging');
    if(current.node&&current.moved){
      if(e.type==='pointercancel'){graphLayout.positions.set(current.id,current.start);resizeGraph(graphLayout);placeGraph();}
      else savePosition(current.id,graphLayout.positions.get(current.id));
    }
  };
  viewport.addEventListener('pointerup',release,{signal});viewport.addEventListener('pointercancel',release,{signal});
  viewport.addEventListener('click',e=>{if(swallowClick){e.preventDefault();e.stopPropagation();swallowClick=false;}},{capture:true,signal});
  viewport.addEventListener('wheel',e=>{e.preventDefault();if(e.ctrlKey||e.metaKey) zoomGraph(Math.exp(-e.deltaY*.003));else {graphView.x-=e.deltaX;graphView.y-=e.deltaY;applyGraphView();}},{passive:false,signal});
  viewport.addEventListener('keydown',e=>{const movement={ArrowLeft:[40,0],ArrowRight:[-40,0],ArrowUp:[0,40],ArrowDown:[0,-40]}[e.key];if(movement){e.preventDefault();const node=e.target.closest('.graph-node');if(e.shiftKey&&node&&!node.classList.contains('is-empty')&&!busy){const id=node.dataset.nodeId;graphLayout.positions.set(id,dragPosition(graphLayout.positions.get(id),-movement[0],-movement[1],1));resizeGraph(graphLayout);placeGraph();savePosition(id,graphLayout.positions.get(id));}else{graphView.x+=movement[0];graphView.y+=movement[1];applyGraphView();}}else if(['+','=','-','0','Escape'].includes(e.key)){e.preventDefault();if(e.key==='0'){graphView={...fitGraph(graphLayout,viewport.clientWidth,viewport.clientHeight),signature,width:viewport.clientWidth,height:viewport.clientHeight};applyGraphView();}else if(e.key==='Escape'){graphSelection=null;graphPanel=null;render();}else zoomGraph(e.key==='-'?1/1.2:1.2);}},{signal});
  graphResize=new ResizeObserver(()=>{if(graphView.width!==viewport.clientWidth||graphView.height!==viewport.clientHeight)fit();});graphResize.observe(viewport);
}
function placeGraph() {
  const stage=document.querySelector('#graph-stage');
  stage.style.width=`${graphLayout.width}px`;stage.style.height=`${graphLayout.height}px`;
  stage.querySelectorAll('.graph-node').forEach(el=>{const p=graphLayout.positions.get(el.dataset.nodeId);el.style.height=`${p.height}px`;el.style.left=`${p.x}px`;el.style.top=`${p.y}px`;});
  stage.querySelector('.graph-lines').setAttribute('viewBox',`0 0 ${graphLayout.width} ${graphLayout.height}`);
  stage.querySelector('#graph-edges').innerHTML=graphPaths();
}
async function savePosition(id,position) {
  busy=true;
  try{room=await request('positions',{positions:{[id]:position}});}
  catch(error){render();toast(error.message,true);}
  finally{busy=false;}
}
function applyGraphView() {
  const stage=document.querySelector('#graph-stage');if(!stage||!graphView)return;
  stage.style.transform=`translate(${graphView.x}px,${graphView.y}px) scale(${graphView.zoom})`;
  document.querySelector('#graph-zoom-level').textContent=`${Math.round(graphView.zoom*100)}%`;
}
function zoomGraph(factor) {
  const viewport=document.querySelector('#graph-viewport');if(!viewport||!graphView)return;
  const zoom=Math.max(.05,Math.min(2,graphView.zoom*factor)),ratio=zoom/graphView.zoom;
  graphView.x=viewport.clientWidth/2-(viewport.clientWidth/2-graphView.x)*ratio;graphView.y=viewport.clientHeight/2-(viewport.clientHeight/2-graphView.y)*ratio;graphView.zoom=zoom;applyGraphView();
}
function recommendationDiagram(r) {
  const ids=new Set(r.contextIds),nodes=room.nodes.filter(n=>ids.has(n.id));
  if(r.gap)nodes.push(r.gap);
  const shown=new Set(nodes.map(n=>n.id)),edges=[...room.edges,...(r.gap?.edges||[])].filter(e=>shown.has(e.from)&&shown.has(e.to));
  const context=document.createElement('canvas').getContext('2d');
  context.font='12px '+getComputedStyle(document.body).fontFamily;
  const lines=title=>{
    const rows=[];let line='';
    for(const char of Array.from(title)){
      if(char==='\n'||line&&context.measureText(line+char).width>160){rows.push(line);line='';}
      if(char!=='\n')line+=char;
    }
    if(line)rows.push(line);return rows;
  };
  const labels=new Map(nodes.map(n=>[n.id,lines(n.title)]));
  const sizes=Object.fromEntries(nodes.map(n=>[n.id,{width:184,height:Math.max(80,labels.get(n.id).length*17+48)}]));
  const layout=layoutGraph(nodes,edges,{},sizes),positions=layout.positions;
  const marker=`rec-${r.key.replace(/[^a-z0-9-]/gi,'')}`;
  return `<svg class="recommendation-diagram" viewBox="0 0 ${layout.width} ${layout.height}" style="min-width:${layout.width}px" role="img" aria-label="${esc(r.reason)}"><defs><marker id="${marker}" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0 L6 3.5 L0 7 Z" fill="#8595af"/></marker></defs>${edges.map(e=>{const route=edgeRoute(positions.get(e.from),positions.get(e.to),layout);return `<path class="mini-edge ${e.temporary?'is-gap':''} ${e.relation==='challenges'?'is-challenge':''}" d="${route.path}" marker-end="url(#${marker})"/><text class="mini-relation" x="${route.label.x}" y="${route.label.y-7}" text-anchor="middle">${esc(relationName(e.relation))}</text>`;}).join('')}${nodes.map(n=>{const p=positions.get(n.id);return `<g class="type-${n.type} ${n.temporary?'mini-gap':''}" transform="translate(${p.x},${p.y})"><rect class="mini-node" width="${p.width}" height="${p.height}" rx="7"/><text class="mini-type" x="12" y="22">${esc(TYPES[n.type])}${n.temporary?' · 비어 있음':''}</text>${labels.get(n.id).map((line,i)=>`<text class="mini-title" x="12" y="${43+i*17}">${esc(line)}</text>`).join('')}</g>`;}).join('')}</svg>`;
}

function recommendationCard(r) {
  return `<article class="rec-card visual-rec" id="recommendation-${esc(r.key)}"><h3>${esc(r.title)}</h3><p class="rec-reason">${esc(r.reason)}</p><div class="recommendation-visual">${recommendationDiagram(r)}</div><p class="rec-question">${esc(r.question)}</p><div class="rec-actions"><button class="primary" data-action="${r.plannedAgendaId?'open-agenda':'start-rec'}" data-id="${esc(r.plannedAgendaId)}" data-key="${esc(r.key)}">${r.plannedAgendaId?'진행 중인 안건 열기':activeMeeting()?'이번 세션에 추가':'이 안건으로 세션 시작'}</button><button data-action="focus-rec-map" data-key="${esc(r.key)}">맵에서 확인</button><button class="quiet" data-action="${r.deferred?'restore':'defer'}" data-key="${esc(r.key)}">${r.deferred?'다시 추천':'나중에'}</button></div></article>`;
}
function recs() {
  const active=room.recommendations.filter(r=>!r.deferred),deferred=room.recommendations.filter(r=>r.deferred);
  return `<section class="session-recommendations"><header><h2>${activeMeeting()?'이번 세션에 더할 안건':'다음 세션에서 다룰 안건'}</h2><p class="muted">${room.nodes.length?'실제 연결에서 빠진 부분을 찾았습니다. 점선 테두리는 아직 없는 노드이며, 자료의 타당성을 판정한 결과는 아닙니다.':'아직 확정된 연결이 없습니다. 안건을 확정한 뒤 추천을 확인할 수 있습니다.'}</p></header><div class="recommendation-grid">${active.length?active.map(recommendationCard).join(''):`<p class="note">${room.nodes.length?'현재 기준에서 빠진 연결을 찾지 못했습니다. 논의가 충분한지는 팀이 확인해 주세요.':'문제를 확정하면 연결을 바탕으로 다음 안건을 제안합니다.'}</p>`}</div>${deferred.length?`<section class="deferred-topics"><h3>나중에 살펴볼 안건</h3><div class="recommendation-grid">${deferred.map(recommendationCard).join('')}</div></section>`:''}</section>`;
}
function sessionHubContent() {
  const meeting=activeMeeting(),agendas=meeting?room.sessions.filter(s=>s.meetingId===meeting.id&&!s.archivedAt):[];
  const removed=room.sessions.filter(s=>s.archivedAt);
  const viewed=agendas.find(s=>s.id===selectedAgendaId)||agendas.find(s=>s.status==='open')||agendas.at(-1);
  if(viewed)selectedAgendaId=viewed.id;
  const targets=viewed?(viewed.targetIds||[viewed.targetId]).map(id=>room.nodes.find(n=>n.id===id)).filter(Boolean):[];
  const created=viewed?room.nodes.filter(n=>n.sessionId===viewed.id):[];
  const label=s=>s.flow?'문제 고르기':TYPES[s.type]+' 논의';
  return `${heading(meeting?.title||'다음 세션 준비','다룰 안건을 고르고, 하나씩 정리하세요.',`<div class="row wrap"><button data-action="new-problem">${icon('plus')} 문제 안건 추가</button>${meeting?`<button data-action="close-meeting" class="primary" ${agendas.some(s=>s.status==='open')?'disabled':''}>세션 마치기</button>`:''}</div>`)}${meeting?`<div class="session-workspace"><nav class="agenda-list" aria-label="이번 세션의 안건"><h2>안건</h2>${agendas.map((s,i)=>`<button data-action="open-agenda" data-id="${esc(s.id)}" class="${viewed?.id===s.id?'selected':''}" ${viewed?.id===s.id?'aria-current="true"':''}><span class="agenda-icon">${icon(s.status==='published'?'check':s.type)}</span><span class="agenda-label"><small>${i+1} · ${s.status==='published'?'완료':'진행 중'}</small><strong>${esc(label(s))}</strong>${s.targetId?`<span>${esc(room.nodes.find(n=>n.id===s.targetId)?.title)}</span>`:''}</span></button>`).join('')||'<p class="muted">다룰 안건이 없습니다. 아래 추천에서 추가하거나 새 문제를 찾아보세요.</p>'}</nav><section class="agenda-editor" aria-label="선택한 안건">${viewed?`<header class="agenda-header"><h2>${icon(viewed.type)} ${esc(label(viewed))}</h2><button class="quiet small" data-action="archive-agenda" data-id="${esc(viewed.id)}" title="답변과 초안은 보관하며, 확정한 맵 노드는 유지됩니다.">${icon('minus')} 안건 제외</button></header>${targets.length>1?`<div class="comparison-targets"><h3>함께 비교할 대안</h3>${targets.map(n=>`<p>${icon(n.type)} ${esc(n.title)}</p>`).join('')}</div>`:''}${viewed.status==='open'?sessionContent():`<div class="completed-agenda"><h3>${icon('check')} 맵에 반영했습니다</h3><p>${created.length?'확정한 노드를 확인하거나 다른 안건을 이어가세요.':'후보를 제외하여 새 노드는 만들지 않았습니다.'}</p><div class="row wrap">${created.map(n=>`<button class="small" data-action="view-node" data-id="${esc(n.id)}">${icon(n.type)} ${esc(n.title)}</button>`).join('')}</div><button data-action="tab" data-tab="map">아이디어 맵 보기</button></div>`}`:'<div class="empty"><h2>이번에 다룰 안건을 추가하세요</h2></div>'}</section></div>`:''}${removed.length?`<details class="removed-agendas"><summary>제외한 안건 ${removed.length}개</summary><p class="muted">답변과 초안은 보관됩니다. 마친 세션의 미완료 안건은 현재 세션으로 복구합니다. 확정된 노드와 원문 기록은 제외해도 유지됩니다.</p>${removed.map(s=>`<div class="removed-agenda"><span>${icon(s.type)} ${esc(label(s))}${s.targetId?`<small>${esc(room.nodes.find(n=>n.id===s.targetId)?.title)}</small>`:''}</span><button class="small" data-action="restore-agenda" data-id="${esc(s.id)}">${icon('history')} 복구</button></div>`).join('')}</details>`:''}${recs()}`;
}
function sourcePanel(traces,trace,mapped) {
  const unlinked=room.nodes.filter(n=>!mapped.has(n.id)),originIds=new Set(trace?.nodeIds||unlinked.map(n=>n.id));
  const hasContext=room.edges.some(e=>originIds.has(e.from)!==originIds.has(e.to));
  return `<section class="source-browser"><div class="source-tabs" role="tablist" aria-label="원문 선택">${traces.map((t,i)=>`<button role="tab" aria-selected="${selectedSourceId===t.id}" data-action="source-tab" data-id="${esc(t.id)}">${icon('file')} 원문 ${i+1}</button>`).join('')}${unlinked.length||!traces.length?`<button role="tab" aria-selected="${selectedSourceId==='unlinked'}" data-action="source-tab" data-id="unlinked">원문 연결 없는 노드</button>`:''}</div><div class="source-panel"><article><h2>${trace?'출발한 원문':'원문 연결을 확인할 수 없는 노드'}</h2>${trace?`<p class="muted">${esc(trace.author)} · ${esc(room.meetings?.find(m=>m.id===room.sessions.find(s=>s.id===trace.sessionId)?.meetingId)?.title||'이전 세션')}</p><blockquote class="source-document">${markedSource(trace.raw,trace.candidate?.analysis)}</blockquote><p class="muted">원문은 당시 기록이며, 연결된 노드는 이후에 수정될 수 있는 현재 내용입니다.</p>`:'<p class="muted">직접 추가했거나 이전 원문과의 대응을 확정할 수 없는 노드입니다. 같은 문장이라는 이유로 출처를 합치지 않습니다.</p>'}</article><article><h2>${trace?'이 원문에서 생성된 노드':'원문 연결이 없는 현재 노드'}</h2>${(trace?room.nodes.filter(n=>trace.nodeIds.includes(n.id)):unlinked).map(n=>`<button class="source-node type-${n.type}" data-action="select-node" data-id="${esc(n.id)}"><span>${icon(n.type)} ${TYPES[n.type]}</span><strong>${esc(n.title)}</strong></button>`).join('')||`<p class="muted">${trace?.excluded?'검토에서 제외한 원문입니다. 맵에 노드를 만들지 않았습니다.':'연결된 노드가 없습니다.'}</p>`}${hasContext?'<p class="muted">아래 맵의 옅은 노드는 연결 맥락입니다. 원문에서 생성된 노드와 구분합니다.</p>':''}</article></div></section>`;
}
function gapInspector(checks) {
  return `<div class="gap-inspector"><p class="muted">연결 유무를 점검한 결과입니다. 모든 팀에 같은 노드가 필수라는 뜻은 아닙니다.</p>${checks.length?checks.map(r=>`<article><h3>${esc(r.title)}</h3><p>${esc(r.reason)}</p><button class="small" data-action="view-rec" data-key="${esc(r.key)}">세션에서 안건 보기</button></article>`).join(''):'<p>현재 보기에서 빠진 연결을 찾지 못했습니다.</p>'}</div>`;
}
function sessionContent() {
  const s = openSession();
  if (s?.flow === 'problem-selection') return firstContent(s);
  if(!s)return '';
  const mine = s.answers.find(a => a.memberId === room.me.id), candidate = mine?.candidate;
  const draft = readLocal(draftKey(s), null);
  const raw = draft?.raw ?? mine?.raw ?? '';
  const title = draft?.answerVersion === mine?.version ? draft?.title ?? candidate?.title ?? '' : candidate?.title ?? '';
  const detail = draft?.answerVersion === mine?.version ? draft?.detail ?? candidate?.detail ?? '' : candidate?.detail ?? '';
  const target = room.nodes.find(n => n.id === s.targetId);
  const evidence = draft && draft.answerVersion === mine?.version ? {...candidate,relation:draft.relation ?? candidate?.relation,sourceRef:draft.sourceRef ?? candidate?.sourceRef,sourceExcerpt:draft.sourceExcerpt ?? candidate?.sourceExcerpt} : candidate;
  const canPublish = s.submittedCount > 0 && s.submittedCount === s.confirmedCount && !pendingDraft(s);
  const step = candidate?.confirmed ? 3 : candidate ? 2 : 1;
  return `<div class="session-grid"><section class="panel session-card">${target && (s.targetIds?.length||1)===1 ? `<p class="muted">연결할 생각: ${esc(target.title)}</p>` : ''}<h2 class="session-question">${esc(s.question)}</h2>${s.type==='solution'?'<p class="muted">한 답변에는 방법 하나만 적어 주세요. 서로 다른 방법은 별도 해결안으로 연결됩니다.</p>':''}<div class="stepper"><span class="${step === 1 ? 'current' : ''}"><b>1</b>생각 적기</span><span class="${step === 2 ? 'current' : ''}"><b>2</b>노드 확인</span><span class="${step === 3 ? 'current' : ''}"><b>3</b>맵에 반영</span></div><form id="answer-form" data-version="${esc(mine?.version || '')}"><label for="raw-answer">나의 답변</label><textarea id="raw-answer" name="raw" maxlength="4000" placeholder="정리되지 않은 생각도 괜찮아요. 구체적인 상황과 이유를 적어 주세요." required>${esc(raw)}</textarea><div class="row between wrap"><span class="saved-note" id="draft-state">${draft ? '이 브라우저에 작성 중인 내용이 있어요.' : mine ? '이 브라우저에 원답변이 저장되어 있어요.' : '작성 내용은 이 브라우저에 임시 저장돼요.'}</span><div class="form-actions"><button type="submit" class="primary">${candidate ? '답변 변경하고 다시 정리' : room.llmEnabled ? '저장하고 요약하기' : '저장하고 노드 준비하기'} →</button></div></div></form>${mine?.error ? `<div class="note warning">${esc(mine.error)}<div class="row wrap"><button class="small" data-action="retry-summary">요약 다시 시도</button><button class="small" data-action="manual-summary">원문으로 직접 정리</button></div></div>` : ''}${candidate || mine?.error ? `<section class="candidate"><div class="row between"><h3>${candidate?.confirmed ? '✓ 공개할 노드를 확인했어요' : '맵에 남길 생각을 확인해 주세요'}</h3><span class="tag">${candidate?.method === 'llm' ? 'AI 요약 · 확인 필요' : candidate?.method === 'manual' ? '직접 정리' : '원문 발췌'}</span></div><p class="muted">${candidate?.method === 'llm' ? '원답변과 의미가 같은지 확인하고, 필요한 부분을 고쳐 주세요.' : '원문에서 제목을 발췌했어요. 의미가 빠지지 않게 직접 다듬어 주세요.'}</p><form id="candidate-form" data-version="${esc(mine.version)}"><label for="candidate-title">노드 내용</label><textarea id="candidate-title" name="title" maxlength="4000" required>${esc(title)}</textarea><label for="candidate-detail">설명</label><textarea id="candidate-detail" name="detail" maxlength="4000" required>${esc(detail)}</textarea><label for="candidate-reason">이 노드를 남긴 이유</label><textarea id="candidate-reason" name="reason" maxlength="2000" placeholder="이 내용이나 대안을 남기는 이유를 기록하세요.">${esc(draft?.answerVersion===mine?.version?draft?.reason??candidate?.reason:candidate?.reason)}</textarea>${s.type==='evidence'?evidenceInputs(evidence):''}<div class="form-actions"><button type="submit" class="primary">내용 확인 완료 ✓</button></div></form></section>` : ''}</section><aside class="panel session-side"><h2>이 안건의 진행</h2><p class="muted">${mine?.candidate?.confirmed?'노드 내용을 확인했습니다.':'원답변을 적고 노드 내용을 확인해 주세요.'}</p><div class="note">이 안건을 확정하면 맵에 반영됩니다. 같은 세션의 다른 안건과 작성 중인 초안은 그대로 유지됩니다.</div><button class="primary session-publish" data-action="publish" ${canPublish?'':'disabled'}>이 안건 확정해 맵에 반영</button></aside></div>`;
}
function historyContent() {
  const meetings=(room.meetings||[]).filter(m=>room.sessions.some(s=>s.meetingId===m.id&&s.status==='published')).toReversed();
  return `${heading('회의 기록','세션별 안건과 원문, 확정·제외한 이유를 확인하세요.')}<div class="history-list">${meetings.length?meetings.map(m=>`<article class="panel history-card"><header class="row between"><h2>${esc(m.title)} · ${m.status==='open'?'진행 중':'완료'}</h2><time>${new Date(m.publishedAt||m.createdAt).toLocaleString('ko-KR')}</time></header>${room.sessions.filter(s=>s.meetingId===m.id&&s.status==='published').map(s=>`<section class="history-agenda"><h3>${esc(s.flow?'문제 고르기':TYPES[s.type]+' 논의')}</h3>${s.answers.map(a=>{const r=s.reviews?.find(r=>r.answerId===a.id);return `<section class="answer-card"><h3>${esc(a.author)}의 답변${r?' · '+(r.status==='keep'?'유지':'제외'):''}</h3>${r?`<p><strong>판단 이유</strong><br>${esc(r.reason)}</p>${r.status==='keep'?`<p><strong>확정한 문제</strong><br>${esc(r.problemTitle)}</p>`:''}`:`<p>${esc(a.candidate?.title)}</p>${a.candidate?.detail?.trim()!==a.candidate?.title?.trim()?`<p>${esc(a.candidate?.detail)}</p>`:''}`}<button class="small" data-action="trace-node" data-id="${esc(a.id)}">${icon('file')} 원문과 생성 노드 추적</button></section>`;}).join('')}</section>`).join('')}</article>`).join(''):'<div class="panel empty"><h2>아직 마친 안건이 없습니다.</h2><p>확정 전 답변은 회의 기록에 표시하지 않습니다.</p></div>'}</div>`;
}

function render() {
  if (!room) return entry();
  const names = { session:'세션', map:'아이디어 맵', history:'회의 기록' };
  const content = tab === 'map' ? mapContent() : tab === 'history' ? historyContent() : sessionHubContent();
  app.innerHTML = `<div class="shell"><aside class="sidebar"><div class="workspace-name">${esc(room.name)}</div><nav class="nav" aria-label="프로젝트 메뉴">${Object.keys(names).map((t,i)=>`<button data-action="tab" data-tab="${t}" class="${tab===t?'active':''}" ${tab===t?'aria-current="page"':''}><span class="nav-icon" aria-hidden="true">${icon(t)}</span>${names[t]}</button>`).join('')}</nav><div class="sidebar-bottom"><div class="identity"><span class="avatar">${esc(room.me.name.slice(0,1))}</span><div>${esc(room.me.name)}<small>목업 체험</small></div></div><button class="quiet" data-action="home">체험 목록</button></div></aside><main><header class="topbar"><div class="breadcrumb"><span>${esc(room.name)}</span><span>/</span><strong>${names[tab]}</strong></div><span class="mock-status">목업 · 이 브라우저에만 저장</span></header><div class="content">${content}</div></main></div>`;
  mountGraph();
}
function evidenceInputs(node, relation='supports') {
  return `<label for="evidence-relation">이 근거가 연결 대상에 하는 역할</label><select id="evidence-relation" name="relation"><option value="supports" ${(node?.relation||relation)==='supports'?'selected':''}>뒷받침한다</option><option value="challenges" ${(node?.relation||relation)==='challenges'?'selected':''}>반박한다</option></select><label for="evidence-source">자료 출처</label><input id="evidence-source" name="sourceRef" maxlength="2000" value="${esc(node?.sourceRef||'')}" placeholder="문서명·URL·조사 일자 등"><label for="evidence-excerpt">인용·관찰 내용</label><textarea id="evidence-excerpt" name="sourceExcerpt" maxlength="4000" placeholder="자료에서 확인한 내용과 한계를 기록하세요.">${esc(node?.sourceExcerpt||'')}</textarea>`;
}
function nodeDialog(id = null, presetType='evidence', presetTarget=null) {
  const n=room.nodes.find(n=>n.id===id), type=n?.type||presetType;
  const links=n?room.edges.filter(e=>n.type==='evidence'?e.from===n.id && ['supports','challenges'].includes(e.relation):e.to===n.id && !['supports','challenges'].includes(e.relation)):[];
  const targets=links.map(e=>n.type==='evidence'?e.to:e.from);
  dialog.innerHTML=`<div class="row between"><h2 id="dialog-title">${n?'노드와 연결 확인':'노드 추가'}</h2><button type="button" class="quiet" data-action="close-dialog" aria-label="닫기">✕</button></div><form id="node-form" data-id="${n?.id||''}" data-type="${type}" data-version="${n?.version||''}" data-revision="${room.revision}"><label for="node-type">노드 유형</label><select id="node-type" name="type" ${n?'disabled':''}>${Object.keys(TYPES).map(t=>`<option value="${t}" ${t===type?'selected':''}>${TYPES[t]}</option>`).join('')}</select><label for="node-title">노드 내용</label><textarea id="node-title" name="title" maxlength="4000" required>${esc(n?.title||'')}</textarea><label for="node-detail">설명</label><textarea id="node-detail" name="detail" maxlength="4000" required>${esc(n?.detail||'')}</textarea><div id="evidence-fields" ${type==='evidence'?'':'hidden'}>${evidenceInputs(n,links[0]?.relation)}</div><fieldset class="node-targets"><legend>연결 대상</legend><p class="muted">같은 노드를 여러 문제·주장에 연결할 수 있습니다.</p><div id="node-target-options"></div></fieldset><label for="node-reason">이 노드를 남긴 이유</label><textarea id="node-reason" name="reason" maxlength="2000" placeholder="왜 이 내용을 남겼는지, 선택하거나 판단한 이유를 기록하세요.">${esc(n?.reason||'')}</textarea>${n?.source?`<details><summary>원답변 보기 · ${esc(n.author)}</summary><div class="source-text">${esc(n.source)}</div></details>`:''}<p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" data-action="close-dialog">취소</button><button type="submit" class="primary">${n?'변경 사항 저장':'맵에 추가'}</button></div></form>`;
  parentOptions(type,presetTarget?[presetTarget]:targets);
  dialog.showModal();
}
function parentOptions(type, selected=[]) {
  const parentType={subject:'problem',context:'problem',observation:'problem',solution:'problem',decision:'solution'}[type];
  const nodes=room.nodes.filter(n=>type==='evidence'?n.type!=='evidence':n.type===parentType);
  const element=document.querySelector('#node-target-options');
  document.querySelector('#evidence-fields').hidden=type!=='evidence';
  element.innerHTML=type==='problem'?'<p class="muted">독립된 문제 정의로 시작합니다.</p>':nodes.length?nodes.map(n=>`<label class="target-option"><input type="checkbox" name="targetIds" value="${esc(n.id)}" ${selected.includes(n.id)?'checked':''}><span><small>${TYPES[n.type]}</small>${esc(n.title)}</span></label>`).join(''):`<p class="muted">먼저 ${TYPES[parentType]||'연결할 내용'} 노드를 만들어 주세요.</p>`;
}
async function openRoom(id) {
  currentId = id;
  try { room = await request();selectedAgendaId=readLocal(`teamflow.mock.agenda.${room.id}`,null); tab = room.sessions.some(s => s.status === 'open' && !s.archivedAt) ? 'session' : 'map'; history.replaceState(null, '', `?project=${room.id}`); dirty = false; render(); }
  catch (e) { room = null; render(); toast(e.message, true); }
}
async function update(action, data, method) {
  const next = await request(action, data, method); room = next; dirty = false; render(); return next;
}
function saveDraft(e) {
  if(e.target.closest('#node-form')) return;
  const s = room && openSession();
  if (!s || !['raw-answer','candidate-title','candidate-detail','candidate-reason','field-who','field-when','field-what','evidence-relation','evidence-source','evidence-excerpt'].includes(e.target.id)) { if (e.target.closest('#review-form')) dirty = true; return; }
  dirty = true;
  const mine = s.answers.find(a => a.memberId === room.me.id);
  writeLocal(draftKey(s), { raw: document.querySelector('#raw-answer')?.value, title: document.querySelector('#candidate-title')?.value, detail: document.querySelector('#candidate-detail')?.value, reason:document.querySelector('#candidate-reason')?.value, relation:document.querySelector('#evidence-relation')?.value, sourceRef:document.querySelector('#evidence-source')?.value, sourceExcerpt:document.querySelector('#evidence-excerpt')?.value, fields: Object.fromEntries(['who','when','what'].map(k=>[k,document.querySelector(`#field-${k}`)?.value])), answerVersion: mine?.version });
  const note = document.querySelector('#draft-state'); if (note) note.textContent = storageAvailable ? '작성 중 · 이 브라우저에 임시 저장됨' : '임시 저장 불가 · 브라우저 저장 설정을 확인해 주세요';
}
document.addEventListener('input',saveDraft);
document.addEventListener('change', e => { if(e.target.id === 'evidence-relation') saveDraft(e); if (e.target.id === 'node-type') parentOptions(e.target.value); if (e.target.id === 'review-status') { document.querySelector('#problem-definition').hidden = e.target.value === 'exclude'; document.querySelectorAll('#problem-definition [name=problemTitle]').forEach(input=>{input.required=e.target.value==='keep';}); } });
document.addEventListener('submit', async e => {
  const form = e.target; if (!['answer-form','candidate-form','node-form','fields-form','review-form'].includes(form.id)) return;
  e.preventDefault(); if (busy) return;
  const formData = new FormData(form);
  const fields = Object.fromEntries(formData);
  const button = form.querySelector('button[type="submit"]');
  const buttonText=button.textContent;
  busy = true; button.disabled = true;
  if (form.id==='answer-form') button.textContent='내용 점검 중…';
  try {
    if (form.id === 'answer-form') {
      const s = openSession();
      room = await request('answers', { sessionId: s.id, raw: fields.raw, answerVersion: form.dataset.version || undefined });
      // 원답변은 요약 연결 전에 저장한다. 오류가 나도 이 단계의 결과는 유지된다.
      try { room = await request('summarize', { sessionId: s.id }); }
      catch (error) { room = await request(); toast(error.message, true); }
      const latest=readLocal(draftKey(s),null);
      const changed=latest?.raw !== undefined && latest.raw !== fields.raw;
      if (!changed) writeLocal(draftKey(s), { raw: fields.raw });
      dirty=changed; render();
    } else if (form.id === 'candidate-form' || form.id === 'fields-form') {
      const s = openSession();
      if (document.querySelector('#raw-answer').value.trim() !== s.answers.find(a => a.memberId === room.me.id)?.raw) throw new Error('원답변을 수정했어요. 먼저 답변을 저장하고 다시 정리해 주세요.');
      room = await request('confirm', { ...fields, fields: Object.fromEntries(['who','when','what'].map(k=>[k,fields[k]])), sessionId: s.id, answerVersion: form.dataset.version });
      const mine = openSession().answers.find(a => a.memberId === room.me.id);
      writeLocal(draftKey(s), { raw: mine.raw, title: mine.candidate.title, detail: mine.candidate.detail, reason:mine.candidate.reason, fields: mine.candidate.fields, answerVersion: mine.version }); dirty = false; render(); toast(s.flow === 'problem-selection' ? '개인 경험 준비를 완료했습니다.' : '노드 내용을 확인했습니다.');
    } else if (form.id === 'review-form') {
      room = await request('review', {...fields, sessionId: openSession().id, answerId: form.dataset.answerId, version:Number(form.dataset.version), revision: Number(form.dataset.revision)}); dirty=false; render(); toast('후보 검토 결과를 저장했습니다.');
    } else if (form.id === 'node-form') {
      const id = form.dataset.id;
      room = await request(id ? `nodes/${id}` : 'nodes', { ...fields, targetIds:formData.getAll('targetIds'), revision:Number(form.dataset.revision), version:Number(form.dataset.version) }, id ? 'PATCH' : 'POST');
      dialog.close(); render(); toast(id ? '생각과 연결을 수정했어요.' : '새 생각을 연결했어요.');
    }
  } catch (error) {
    const output = form.querySelector('.form-error');
    if (output) output.textContent = error.message; else toast(error.message, true);
  } finally { busy = false; if (button.isConnected) { button.disabled = false; button.textContent=buttonText; } }
});
document.addEventListener('click', async e => {
  const button = e.target.closest('button[data-action]'); if (!button || button.disabled || busy) return;
  const { action, id, key } = button.dataset;
  if(dirty&&(document.querySelector('#review-form')||!storageAvailable)&&['tab','home','open-room','open-agenda','start-rec','new-problem','close-meeting','view-rec','archive-agenda','restore-agenda'].includes(action)){toast('작성 중인 내용을 먼저 저장해 주세요.',true);return;}
  if(action==='open-agenda'){selectedAgendaId=id;selectedAnswer=null;writeLocal(`teamflow.mock.agenda.${room.id}`,id);dirty=false;render();document.querySelector('.agenda-editor')?.scrollIntoView({block:'start'});return;}
  if(action==='map-mode'){mapMode=button.dataset.mode;graphPanel=null;graphSelection=null;graphView=null;render();return;}
  if(action==='source-tab'||action==='trace-node'){tab='map';graphProject=room.id;selectedSourceId=id;mapMode='sources';graphSelection=null;graphPanel=null;graphView=null;render();return;}
  if(action==='show-gaps'){showGaps=!showGaps;graphPanel=showGaps?'gaps':null;graphSelection=null;graphView=null;render();return;}
  if(action==='view-rec'){tab='session';render();document.getElementById(`recommendation-${key}`)?.scrollIntoView({block:'center'});return;}
  if(action==='view-node'||action==='focus-rec-map'){const target=action==='view-node'?id:room.recommendations.find(r=>r.key===key)?.targetId;tab='map';graphProject=room.id;mapMode='graph';graphScope='all';showGaps=action==='focus-rec-map';graphSelection=target;graphPanel='node';graphView=null;render();return;}

  if(action==='graph-align'){busy=true;try{room=await request('positions',{positions:Object.fromEntries(graphData.nodes.filter(n=>!n.temporary).map(n=>[n.id,null]))});graphView=null;render();mountGraph(true);toast('현재 보이는 노드를 좌→우로 정렬했습니다.');}catch(error){toast(error.message,true);}finally{busy=false;}return;}
  if(action==='new-demo'||action==='example-map'){
    if(dirty){toast('작성 중인 내용을 먼저 저장해 주세요.',true);return;}
    busy=true;try{adopt(await request('projects',{example:action==='example-map'}));}catch(error){toast(error.message,true);}finally{busy=false;}return;
  }
  if(action==='sample-experience'){const input=document.querySelector('#raw-answer');input.value=DEMO_EXPERIENCE;input.dispatchEvent(new Event('input',{bubbles:true}));return;}
  if (action === 'tab') { if (dirty && document.querySelector('#review-form')) { toast('작성 중인 검토 결과를 먼저 저장해 주세요.',true); return; } tab = button.dataset.tab; dirty = false; render(); window.scrollTo(0, 0); return; }
  if (action === 'home') { if (dirty && document.querySelector('#review-form')) { toast('작성 중인 검토 결과를 먼저 저장해 주세요.',true); return; } room = null; history.replaceState(null, '', location.pathname); entry(); return; }
  if (action === 'open-room') return openRoom(id);
  if(action==='select-node'){if(graphData&&!graphData.nodes.some(n=>n.id===id)){mapMode='graph';graphScope='all';graphView=null;}graphSelection=id;graphPanel='node';render();[...document.querySelectorAll('.graph-node')].find(n=>n.dataset.nodeId===id)?.focus({preventScroll:true});return;}
  if(action==='graph-close-panel'){graphPanel=null;graphSelection=null;render();return;}
  if(action==='graph-zoom-in'||action==='graph-zoom-out'){zoomGraph(action==='graph-zoom-in'?1.2:1/1.2);return;}
  if(action==='graph-fit'){graphView=null;mountGraph(true);return;}
  if (action === 'edit-node' || action === 'add-node') return nodeDialog(id);
  if (action === 'add-evidence' || action === 'add-element') return nodeDialog(null,action==='add-evidence'?'evidence':button.dataset.type,id);
  if (action === 'review-candidate') { if (dirty) { toast('작성 중인 검토 결과를 먼저 저장해 주세요.',true); return; } selectedAnswer=id; render(); return; }
  if (action === 'close-dialog') return dialog.close();
  busy = true;
  try {
    if (action === 'publish') {
      const current=openSession();if(dirty||pendingDraft(current))throw new Error('작성 중인 변경 내용을 먼저 저장하고 확인해 주세요.');
      room=await request('publish',{sessionId:current.id,revision:room.revision});selectedAgendaId=room.sessions.find(s=>s.status==='open'&&!s.archivedAt&&s.id!==current.id)?.id||current.id;
      if(room.sessions.find(s=>s.id===current.id)?.stage==='review')selectedAgendaId=current.id;
      writeLocal(`teamflow.mock.agenda.${room.id}`,selectedAgendaId);tab='session';dirty=false;render();toast(current.flow?'정리한 경험을 후보로 검토하세요.':'이 안건을 확정해 맵에 반영했습니다.');
    } else if (action === 'finalize' || action === 'back-review') { if (dirty) throw new Error('작성 중인 검토 결과를 먼저 저장해 주세요.'); await update(action,{sessionId:openSession().id,revision:room.revision}); window.scrollTo(0,0); }
    else if (action === 'finish') {
      if(dirty)throw new Error('작성 중인 검토 결과를 먼저 저장해 주세요.');
      const sessionId=openSession().id;room=await request('finish',{sessionId,revision:room.revision});selectedAgendaId=room.sessions.find(s=>s.status==='open'&&!s.archivedAt)?.id||sessionId;writeLocal(`teamflow.mock.agenda.${room.id}`,selectedAgendaId);tab='session';dirty=false;render();toast('이 안건을 마쳤습니다. 다른 안건을 이어가거나 세션을 마쳐 주세요.');
    } else if(action==='archive-agenda'||action==='restore-agenda') {
      room=await request(action,{sessionId:id});
      const restored=room.sessions.find(s=>s.id===id);
      selectedAgendaId=action==='restore-agenda'&&restored.status==='open'?id:room.sessions.find(s=>s.meetingId===activeMeeting()?.id&&s.status==='open'&&!s.archivedAt)?.id||null;
      writeLocal(`teamflow.mock.agenda.${room.id}`,selectedAgendaId);selectedAnswer=null;dirty=false;render();
      toast(action==='archive-agenda'?'안건을 제외했습니다. 제외한 안건에서 복구할 수 있습니다.':'안건과 작성 내용을 복구했습니다.');
    } else if (action === 'close-meeting') {room=await request('close-meeting',{meetingId:activeMeeting().id});selectedAgendaId=null;dirty=false;render();toast('세션을 마쳤습니다. 다음 안건을 골라 보세요.');}
    else if (action === 'start-rec' || action === 'new-problem') {
      const rec=room.recommendations.find(r=>r.key===key);
      if(action==='start-rec'&&!rec)throw new Error('현재 추천 안건을 선택해 주세요.');
      room=await request('sessions',{type:rec?.type||'problem',targetId:rec?.targetId||null,key:rec?.key});selectedAgendaId=room.sessions.at(-1).id;writeLocal(`teamflow.mock.agenda.${room.id}`,selectedAgendaId);tab='session';dirty=false;render();document.querySelector('.agenda-list')?.scrollIntoView({block:'start'});toast('세션에 안건을 추가했습니다.');
    } else if (action === 'defer' || action === 'restore') await update('defer', { key, deferred: action === 'defer', revision: room.revision });
    else if (action === 'retry-summary') { await update('summarize', { sessionId: openSession().id }); }
    else if (action === 'manual-summary') {
      const s = openSession(), mine = s.answers.find(a => a.memberId === room.me.id);
      mine.candidate = { title: mine.raw, detail: mine.raw, method: 'manual', confirmed: false }; render();
    }
  } catch (error) { toast(error.message, true); if (error.status === 409) { try { room = await request(); render(); } catch {} } }
  finally { busy = false; }
});
window.addEventListener('beforeunload', e => { if (dirty && (!storageAvailable||document.querySelector('#review-form'))) { e.preventDefault(); e.returnValue = ''; } });
if(currentId) await openRoom(currentId);else entry();
