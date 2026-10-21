import {attachment,citation,prepareAttachment,evidenceSources,sourceUrl,storeEvidenceFile,getEvidenceFile} from './evidence-file.mjs';
import {createMock,DEMO_EXPERIENCE,sourceTraces,selectSpan,fieldsFromSpans} from './mock.mjs';
import {withRecommendedGaps,layoutGraph,resizeGraph,dragPosition,edgeRoute,fitGraph} from './graph.mjs';
import {mountDifferentiation} from './differentiation-ui.mjs';
import {mountWorkspace} from './workspace.mjs';
const app = document.querySelector('#app');
const dialog = document.querySelector('#node-dialog');
const TYPES = { problem:'문제 정의', subject:'대상', context:'상황', observation:'불편', solution:'해결안', evidence:'근거', decision:'결정' };
let graphProject=null,graphScope='all',graphSelection=null,graphPanel=null,graphView=null,graphLayout=null,graphData=null,graphResize=null,graphEvents=null;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ICONS = {
  branch:'<circle cx="6" cy="4" r="2"/><circle cx="6" cy="20" r="2"/><circle cx="18" cy="5" r="2"/><path d="M6 6v12m0-5h5a7 7 0 0 0 7-6"/>',
  report:'<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 12h8m-8 4h5"/>',
  projects:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="white"/><circle cx="15" cy="17" r="3" fill="white"/>',
  language:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  problem:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/>',
  subject:'<circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/>',
  context:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  observation:'<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v4m0 4v.1"/>',
  solution:'<path d="M8 15a7 7 0 1 1 8 0l-1 3H9l-1-3Zm1 6h6m-6-3h6"/>',
  evidence:'<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 12h5m-5 4h8"/>',
  decision:'<circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/>',
  game:'<path d="M7 8h10a3 3 0 0 1 3 2l2 8a2 2 0 0 1-3 2l-4-3H9l-4 3a2 2 0 0 1-3-2l2-8a3 3 0 0 1 3-2Z"/><path d="M7 11v5m-2-2.5h4m7-1.5h.01m3 3h.01"/>',
  map:'<circle cx="5" cy="12" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="19" cy="19" r="3"/><path d="m8 11 8-5m-8 7 8 5"/>',
  session:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8m-8 6h5M9 2v4m6-4v4"/>',
  refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 6a8 8 0 0 1 14 6M4 12a8 8 0 0 0 14 6"/>',
  history:'<path d="M3 10a9 9 0 1 1 1 8M3 3v7h7m2-4v6l4 2"/>',
  copy:'<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
  fit:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M9 9h6v6H9z"/>',
  align:'<rect x="2" y="4" width="5" height="6" rx="1"/><rect x="10" y="14" width="5" height="6" rx="1"/><rect x="18" y="4" width="4" height="6" rx="1"/><path d="M7 7h5v7m3 3h5v-7"/>',
  move:'<path d="M12 3v18M3 12h18m-12-6 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3"/>',
  file:'<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 12h8m-8 4h5"/>',
  edit:'<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14v6Z"/>',
  highlighter:'<path d="m14 3 7 7-9 9H5v-7l9-9ZM5 16l3 3m-5 2h8m3-14 3 3"/>',
  next:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4m0-4h.01"/>',
  check:'<path d="m5 12 4 4L20 5"/>',triangle:'<path d="M12 5 4.5 18.5h15z"/>',alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4v.1"/>',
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
  tab = room.meetings.some(m=>m.status==='open')||room.sessions.some(s=>s.status==='deferred'&&!s.archivedAt)?'session':'map'; dirty = false; render();
}
const openSession = () => room.sessions.find(s=>s.id===selectedAgendaId&&s.status==='open'&&!s.archivedAt&&s.meetingId===activeMeeting()?.id)||room.sessions.find(s=>s.status==='open'&&!s.archivedAt&&s.meetingId===activeMeeting()?.id);
const inputKey=s=>`teamflow.mock.input.${room.id}.${s.id}`;
const inputAnswer=s=>{const id=readLocal(inputKey(s),null);return id==='new'?null:s.answers.find(a=>a.memberId===room.me.id&&a.id===id)||s.answers.find(a=>a.memberId===room.me.id);};
const draftKey=(s,answer=inputAnswer(s))=>{
  const base=`teamflow.mock.draft.${room.id}.${s.id}.${room.me.id}`,first=s.answers.find(a=>a.memberId===room.me.id);
  return answer&&answer.id!==first?.id?`${base}.${answer.id}`:!answer&&first?`${base}.new`:base;
};
let annotationField=null,annotationStroke=null;
const warnedSteps=new Set();
let selectedAnswer = null,selectedAgendaId=null,mapMode='graph',selectedSourceId=null,showGaps=false;
const activeMeeting=()=>room.meetings?.find(m=>m.status==='open'&&m.phase!=='planning');
const preparingMeeting=()=>room.meetings?.find(m=>m.status==='open'&&m.phase==='planning');
const FIELD_LABELS = { who:'누가', when:'언제 · 어떤 상황에서', what:'어떤 불편을 겪었나요?' };
const FOLLOW_UP = { who:'이 일을 겪은 사람은 누구인가요?', when:'언제, 어디서 또는 어떤 상황에서 일어났나요?', what:'구체적으로 어떤 점이 어렵거나 불편했나요?' };
function markedSource(raw, analysis) {
  const spans = (analysis?.spans || []).filter(s => Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= 0 && s.end <= raw.length && s.end > s.start).sort((a,b)=>a.start-b.start);
  let cursor=0,html='';
  for (const span of spans) { if (span.start < cursor) continue; html+=esc(raw.slice(cursor,span.start))+`<strong class="source-span" data-field="${esc(span.label)}" title="${esc(FIELD_LABELS[span.label])}">${esc(raw.slice(span.start,span.end))}</strong>`; cursor=span.end; }
  return html+esc(raw.slice(cursor));
}
function steps(s) {
  const current=s.stage==='review'?1:s.stage==='finalize'?2:0;
  return `<ol class="guided-steps">${['경험 정리','문제 살펴보기','맵에 연결'].map((label,i)=>`<li ${i===current?'aria-current="step"':''}><span>${i+1}</span>${label}</li>`).join('')}</ol>`;
}
function firstContent(s) {
  return s.stage==='finalize'?finalizeContent(s):s.stage==='review'?reviewContent(s):prepareContent(s);
}
function answerPicker(s) {
  const mine=inputAnswer(s),noun=s.flow?'경험':s.type==='evidence'?'자료':'의견';
  return `<div class="document-toolbar"><label for="answer-picker">${noun} 원문</label><select id="answer-picker" aria-label="${noun} 선택"><option value="new" ${!mine?'selected':''}>새 ${noun}</option>${s.answers.map((a,i)=>`<option value="${esc(a.id)}" ${mine?.id===a.id?'selected':''}>${noun} ${i+1} · ${a.candidate?.confirmed?'저장됨':'초안'}</option>`).join('')}</select><button class="answer-add" data-action="new-answer">${icon('plus')} 다른 ${noun} 추가</button></div>`;
}
function answerInvitation(s,mine) {
  const noun=s.flow?'경험':s.type==='evidence'?'자료':'의견';
  return mine?.candidate?`<div class="answer-invitation"><h3>다른 ${noun}도 있나요?</h3><button class="answer-add full" data-action="new-answer">${icon('plus')} 다른 ${noun} 추가</button></div>`:'';
}
function attachmentCard(file,editable=false) {
  return `<div class="attachment-card">${icon('file')}<div><strong>${esc(file.name)}</strong><span>${file.kind==='pdf'?'PDF':file.kind==='text'?'텍스트 파일':'첨부 파일'} · ${editable?'첨부됨':'원본 보관됨'}</span></div>${editable?`<button type="button" class="quiet small" data-action="remove-attachment" aria-label="첨부 파일 빼기">${icon('close')}</button>`:`<button type="button" class="small" data-action="download-attachment" data-id="${esc(file.id)}">원본 내려받기</button>`}</div>`;
}
function editorDocument(s,mine,candidate,draft,writing) {
  const raw=draft?.raw??mine?.raw??'',noun=s.flow?'경험':s.type==='evidence'?'자료':'의견';
  return `<section class="document-column">${answerPicker(s)}<div class="document-heading"><p>${s.flow?'문제 발견':'의견 기록'}</p><h2>${s.flow?'어떤 불편을 겪었나요?':esc(s.question)}</h2><span>${s.flow?'상황을 설명하듯 자유롭게 적어 주세요. 다음 단계에서 핵심 구간을 지정합니다.':'생각과 이유를 원문으로 남기세요. 서로 다른 의견은 하나씩 추가할 수 있습니다.'}</span></div>${writing?`<form id="answer-form" data-answer-id="${esc(mine?.id)}" data-version="${esc(mine?.version)}"><label class="sr-only" for="raw-answer">${noun} 원문</label><textarea class="document-input" id="raw-answer" name="raw" maxlength="4000" placeholder="${s.flow?'누가 어떤 상황에서 무엇을 어려워했는지, 떠오르는 경험을 적어 보세요.':'이 질문에 대한 생각과 이유를 적어 주세요.'}" >${esc(raw)}</textarea><footer class="document-footer"><span id="draft-state">이 브라우저에 자동 저장됩니다.</span><div>${s.flow?'<button type="button" class="quiet small" data-action="sample-experience">샘플 채우기</button>':''}</div></footer></form>`:`<div class="document-paper ${annotationField?'pen-active':''}" id="source-editor" data-annotation-field="${esc(annotationField||'')}" tabindex="0" role="region" aria-label="${s.flow?'경험 원문에서 범위 선택':'의견 원문'}" data-answer-id="${esc(mine.id)}">${markedSource(mine.raw,{spans:draft?.answerVersion===mine.version?draft.spans??candidate.analysis?.spans:candidate.analysis?.spans})}</div><footer class="document-footer"><span id="draft-state">${candidate.confirmed?'저장한 원문 · 구간은 언제든 수정할 수 있습니다.':s.flow?'형광펜으로 가져올 원문 범위를 선택하세요.':'오른쪽에서 원문과 노드 내용을 함께 확인하세요.'}</span><button class="quiet small" data-action="edit-source">${icon('edit')} 원문 수정</button></footer>`}</section>`;
}
function navigatorHeading(step,title,description) {
  return `<header class="navigator-heading"><span>${step}</span><h2>${title}</h2><p>${description}</p></header>`;
}
function previewGraph(graph, problem) {
  const nodes=graph.nodes.filter(n=>n.id===problem.id||graph.edges.some(e=>e.from===problem.id&&e.to===n.id));
  const edges=graph.edges.filter(e=>e.from===problem.id),layout=layoutGraph(nodes,edges,{},nodeSizes(nodes));
  const key=`preview-${problem.id}`;
  return `<div class="preview-scroll" tabindex="0" role="region" aria-label="확정할 문제의 연결 미리보기. 좁은 화면에서는 좌우로 이동할 수 있습니다."><svg class="problem-preview" viewBox="0 0 ${layout.width} ${layout.height}" role="img" aria-labelledby="${key}-title" aria-describedby="${key}-description"><title id="${key}-title">${esc(problem.title)}: 문제 정의에서 대상·상황·불편으로 이어지는 연결</title><desc id="${key}-description">${esc(nodes.map(n=>TYPES[n.type]+': '+n.detail).join('; '))}</desc><defs><marker id="${key}-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z" fill="#8194b2"/></marker></defs>${edges.map(e=>{const route=edgeRoute(layout.positions.get(e.from),layout.positions.get(e.to),layout);return `<g class="graph-edge"><path d="${route.path}" marker-end="url(#${key}-arrow)"/><g class="edge-label" transform="translate(${route.label.x},${route.label.y})"><rect x="-38" y="-12" width="76" height="24" rx="5"/><text text-anchor="middle" dominant-baseline="central">${relationName(e.relation)}</text></g></g>`;}).join('')}${nodes.map(n=>{const p=layout.positions.get(n.id);return `<g class="type-${n.type}"><title>${esc(n.detail)}</title><rect class="preview-card" x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" rx="12"/><foreignObject x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}"><div xmlns="http://www.w3.org/1999/xhtml" class="preview-card-body"><span class="graph-node-type">${icon(n.type)} ${TYPES[n.type]}${n.status==='draft'?' · 작성 중':''}</span><strong>${esc(n.title||(n.type==='evidence'?evidenceSources(n)[0]?.file?.name:'')||'근거를 작성해 주세요')}</strong></div></foreignObject></g>`;}).join('')}</svg></div>`;
}
function finalizeContent(s) {
  const graph=s.preview||{nodes:[],edges:[]},problems=graph.nodes.filter(n=>n.type==='problem');
  const diagram=s.flow?problems.map(p=>previewGraph(graph,p)).join(''):resultDiagram(graph,s);
  return `<div class="guided-layout"><section class="document-column preview-document"><div class="document-heading"><p>연결 확인</p><h2>이 연결을 맵에 남깁니다</h2><span>지금 내용으로 이어갈 수 있습니다. 맵에서도 언제든 보완할 수 있습니다.</span></div>${diagram}</section><aside class="session-navigator">${s.flow?steps(s):''}${navigatorHeading('연결 미리보기','지금 내용으로 이어갈까요?',s.flow?'남긴 문제에 대상·상황·불편이 각각 연결됩니다.':'확인한 의견과 연결 대상을 함께 보여줍니다.')}<section class="navigator-note"><h3>맵에 이어가면</h3><p>${graph.nodes.length}개의 노드와 ${graph.edges.length}개의 관계가 맵에 추가됩니다. 원문과 판단 이유도 함께 보존됩니다.</p></section><div class="navigator-footer"><button class="primary full" data-action="${s.flow?'finish':'publish'}">맵으로 이어가기 ${icon('check')}</button><button class="quiet full" data-action="back-review">${s.flow?'후보 다시 검토':'의견 다시 확인'}</button></div></aside></div>`;
}
function prepareContent(s) {
  const mine=inputAnswer(s),c=mine?.candidate,draft=readLocal(draftKey(s),null);
  const writing=!c||draft?.editing||(draft?.raw??mine?.raw)!==mine?.raw||s.type==='evidence'&&draft&&Object.hasOwn(draft,'attachment')&&draft.attachment?.id!==mine?.attachment?.id;
  const fields=draft&&draft.answerVersion===mine?.version?{...c?.fields,...draft.fields}:c?.fields||{};
  const canReview=s.answers.length>0;
  return `<div class="guided-layout">${editorDocument(s,mine,c,draft,writing)}<aside class="session-navigator">${steps(s)}${navigatorHeading(writing?'01 · 원문 작성':'02 · 구성 요소',writing?'먼저 경험을 들려주세요':'무엇이 무엇인지 짚어주세요',writing?'완벽한 문제 문장으로 쓰지 않아도 괜찮습니다. 적은 뒤 다음을 누르세요.':'원문에서 규칙으로 잡은 초안입니다. 잘못 잡힌 곳은 형광펜으로 바꾸세요. 빈 항목은 나중에 보완해도 됩니다.')}${writing?'<button type="submit" form="answer-form" class="primary full navigator-next">다음: 초안 살펴보기 →</button>':''}<div class="navigator-fields">${!writing&&c.method==='manual'&&!Object.values(fields).some(v=>v?.trim())?'<button class="full" data-action="retry-summary">원문에서 초안 다시 잡기</button>':''}${writing?`<ol class="writing-guide"><li><strong>누가</strong><span>어떤 사람이 이 일을 겪었나요?</span></li><li><strong>언제·어디서</strong><span>어떤 상황에서 일어났나요?</span></li><li><strong>어떤 불편</strong><span>무엇이 어렵거나 불편했나요?</span></li></ol>`:`<form id="fields-form" data-answer-id="${esc(mine.id)}" data-version="${esc(mine.version)}">${['who','when','what'].map(k=>`<section class="navigator-field ${annotationField===k?'is-active':''}" data-field-section="${k}"><div><label for="field-${k}">${{who:'누가?',when:'언제·어디서?',what:'어떤 불편?'}[k]}</label><span class="field-range-count" id="field-count-${k}"></span><button type="button" class="annotation-pen ${annotationField===k?'active':''}" data-action="annotation-pen" data-field="${k}" aria-label="${FIELD_LABELS[k]} 형광펜" aria-pressed="${annotationField===k}">${icon('highlighter')}</button></div><p>${FOLLOW_UP[k]}</p><textarea class="source-field" id="field-${k}" name="${k}" rows="2" maxlength="${k==='what'?2000:500}" placeholder="형광펜으로 지정 · 나중에 보완 가능">${esc(fields[k])}</textarea></section>`).join('')}<p class="annotation-help" role="status" id="annotation-help">${annotationField?FIELD_LABELS[annotationField]+'에 해당하는 원문을 선택하세요. 같은 범위를 다시 선택하면 해제됩니다.':'빠진 항목은 나중에 보완해도 됩니다.'}</p><button type="submit" class="quiet full">구성 요소 저장</button></form>`}</div><div class="navigator-footer">${answerInvitation(s,mine)}<p>${s.answers.length}개 경험 · 각 항목은 나중에 수정할 수 있습니다.</p><button class="primary full" data-action="publish" ${canReview?'':'disabled'}>모은 경험을 후보로 검토 ${icon('next')}</button><small>브라우저 규칙 초안 · 실제 AI 분석 없음</small></div></aside></div>`;
}
function reviewContent(s) {
  if(!s.answers.some(a=>a.id===selectedAnswer))selectedAnswer=s.answers[0]?.id;
  const a=s.answers.find(a=>a.id===selectedAnswer),r=s.reviews.find(r=>r.answerId===a?.id),index=s.answers.indexOf(a);
  const pending=s.reviews.filter(r=>r.status==='pending').length,kept=s.reviews.filter(r=>r.status==='keep').length;
  return `<div class="guided-layout"><section class="document-column review-document"><div class="document-toolbar"><label for="review-picker">경험 후보</label><select id="review-picker">${s.answers.map((a,i)=>`<option value="${esc(a.id)}" ${a.id===selectedAnswer?'selected':''}>후보 ${i+1} · ${{pending:'검토 전',keep:'유지',exclude:'제외'}[s.reviews.find(r=>r.answerId===a.id)?.status]}</option>`).join('')}</select></div><div class="document-heading"><p>후보 검토</p><h2>이 경험을 함께 다룰까요?</h2><span>후보 ${index+1} · ${esc(a.author)}</span></div><div class="document-paper">${markedSource(a.raw,a.candidate.analysis)}</div><dl class="review-elements">${['who','when','what'].map(k=>`<div><dt>${FIELD_LABELS[k]}</dt><dd>${a.candidate.fields[k]?.trim()?esc(a.candidate.fields[k]):'<span class="muted">아직 지정하지 않음 · 나중에 보완</span>'}</dd></div>`).join('')}</dl></section><aside class="session-navigator">${steps(s)}${navigatorHeading('03 · 후보 검토','지금 다룰 문제를 살펴보세요','문제와 이유를 살펴보세요. 아직 결정하지 못했거나 빈 항목이 있어도 초안으로 이어갈 수 있습니다.')}<form id="review-form" data-answer-id="${esc(a.id)}" data-version="${r.version}" data-revision="${room.revision}"><label for="review-status">이 후보의 처리</label><select id="review-status" name="status"><option value="keep" ${r.status!=='exclude'?'selected':''}>초안으로 남기기</option><option value="exclude" ${r.status==='exclude'?'selected':''}>이번에는 제외</option></select><label for="review-reason">판단 이유</label><textarea id="review-reason" name="reason" maxlength="2000" placeholder="이유를 남기면 나중에 도움이 됩니다. 비워도 진행할 수 있습니다.">${esc(r.reason)}</textarea><div id="problem-definition" ${r.status==='exclude'?'hidden':''}><label for="problem-title">문제 정의</label><textarea id="problem-title" name="problemTitle" maxlength="4000">${esc(r.problemTitle||a.candidate.title)}</textarea><input type="hidden" name="problemDetail" value="${esc(r.problemDetail||a.raw)}"></div><p class="form-error" role="alert"></p><button type="submit" class="primary full">후보 판단 저장</button></form><div class="navigator-footer"><p>${s.answers.length-pending} / ${s.answers.length}개 검토 · ${kept}개 유지</p>${s.answers[index+1]?`<button data-action="review-candidate" data-id="${esc(s.answers[index+1].id)}" class="full">다음 후보 보기 ${icon('next')}</button>`:''}<button class="primary full" data-action="finish">맵으로 이어가기 ${icon('next')}</button><button class="quiet full" data-action="finalize" ${kept||pending?'':'disabled'}>연결 미리보기</button></div></aside></div>`;
}
function resultDiagram(graph,s) {
  const added=new Set(graph.nodes.map(n=>n.id)),ids=new Set([...added,...graph.edges.flatMap(e=>[e.from,e.to])]);
  return `<div class="result-visual">${recommendationDiagram({key:'result-'+s.id,contextIds:[...ids],reason:'맵에 이어갈 노드와 연결'},{nodes:[...room.nodes.filter(n=>ids.has(n.id)&&!added.has(n.id)),...graph.nodes],edges:graph.edges})}</div>`;
}
function pendingDraft(s) {
  const answers=s.answers.filter(a=>a.memberId===room.me.id);
  return [...answers,null].some(a=>{
    if(!a&&!answers.length)return false;
    const draft=readLocal(draftKey(s,a),null);if(!draft)return false;
    if((draft.raw||'')!==(a?.raw||''))return true;
    if(draft.answerVersion!==a?.version)return false;
    if(s.flow)return ['who','when','what'].some(k=>draft.fields?.[k]!==undefined&&draft.fields[k]!==a?.candidate?.fields?.[k])||draft.spans!==undefined&&JSON.stringify(draft.spans)!==JSON.stringify(a?.candidate?.analysis?.spans||[]);
    return ['title','detail','reason','relation','sourceRef','sourceExcerpt'].some(k=>draft[k]!==undefined&&draft[k]!== (a?.candidate?.[k]||''));
  });
}
function entry() {
  const saved=mock.list();
  app.innerHTML=`<main class="entry"><div class="entry-inner"><a class="product-name" href="./">팀플은 계속되어야 한다</a><h1>우리 팀이 다음에<br>검토할 질문을 찾아보세요.</h1><p class="muted">기존 판단과 연결을 살펴보고, 빠진 비교와 설명을 다음 논의로 이어갑니다.</p><div class="entry-actions"><a class="button-link primary" href="?flow=differentiation">차별성 검토 체험하기 ${icon('next')}</a></div><div class="entry-actions"><button data-action="new-demo">첫 문제 세션 체험</button><button data-action="example-map">기존 예시 맵 보기</button></div><p class="mock-note">인터랙션 목업 · 로그인 없이 체험합니다.<br>입력은 이 브라우저에만 저장되며 실제 AI 분석·공동 편집은 제공하지 않습니다.</p>${saved.length?`<section class="recent-projects"><h2>이어서 체험하기</h2>${saved.map(c=>`<button class="project-row" data-action="open-room" data-id="${esc(c.id)}">${esc(c.name)}<span>열기 →</span></button>`).join('')}</section>`:''}</div></main>`;
}
function heading(title, subtitle, action = '') { return `<div class="page-heading row between"><div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`; }
function nodeBody(n,context=false) {
  return `<span class="graph-node-type">${icon(n.type)} ${TYPES[n.type]}</span><strong>${esc(n.title||(n.type==='evidence'?evidenceSources(n)[0]?.file?.name:'')||'근거를 작성해 주세요')}</strong><span class="graph-node-note">${context?'다른 원문의 연결 맥락':nodeNote(n)}</span>`;
}
function nodeSizes(nodes) {
  const measure=document.createElement('div');measure.className='graph-measure';
  measure.innerHTML=nodes.map(n=>`<button type="button" class="graph-node type-${n.type} ${n.status==='draft'?'is-draft':''}" data-size-id="${esc(n.id)}">${nodeBody(n)}</button>`).join('');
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
  const checked=withRecommendedGaps(base,room.recommendations),missingCount=checked.nodes.filter(n=>n.temporary).length;
  graphData=showGaps?checked:base;
  graphLayout=layoutGraph(graphData.nodes,graphData.edges,room.positions,nodeSizes(graphData.nodes));
  if(graphSelection && !graphData.nodes.some(n=>n.id===graphSelection)) {graphSelection=null;if(graphPanel==='node') graphPanel=null;}
  const selected=room.nodes.find(n=>n.id===graphSelection);
  const nearby=new Set(graphSelection?[graphSelection,...graphData.edges.filter(e=>e.from===graphSelection||e.to===graphSelection).flatMap(e=>[e.from,e.to])]:[]);
  const paths=graphPaths();
  return `${heading('아이디어 맵','안건에서 작성 중인 근거도 맵에 표시됩니다. 노드마다 내용을 보완할 수 있습니다.',`<button data-action="tab" data-tab="session">${activeMeeting()?'세션 이어가기':'다음 세션 준비'} ${icon('next')}</button>`)}<section class="graph-workspace ${graphPanel?'with-panel':''} ${selected?.type==='evidence'?'evidence-workspace':''}"><div class="graph-board"><div class="graph-toolbar"><div class="map-view-tabs" role="tablist" aria-label="맵 보기"><button role="tab" aria-selected="${mapMode==='graph'}" data-action="map-mode" data-mode="graph">${icon('map')} 전체 맵</button><button role="tab" aria-selected="${mapMode==='sources'}" data-action="map-mode" data-mode="sources">${icon('file')} 원문 추적</button></div><div class="graph-toolbar-actions"><button class="small ${missingCount?'has-gaps':''}" data-action="show-gaps" aria-pressed="${showGaps}" title="${missingCount?`아직 내용이 없는 연결 ${missingCount}곳`:'현재 보기에서 빠진 연결을 찾지 못했습니다.'}" ${room.nodes.length?'':'disabled'}>${icon('alert')} 빠진 부분 표시${missingCount?` · ${missingCount}`:''}</button><button class="small" data-action="graph-align" ${room.nodes.length?'':'disabled'} title="현재 보이는 노드를 연결 방향에 따라 다시 배치">${icon('align')} 좌→우 정렬</button><button class="small" data-action="add-node">${icon('plus')} 노드 추가</button></div></div>${mapMode==='sources'?sourcePanel(traces,trace,mapped):''}${graphData.nodes.length?`<div class="graph-viewport" id="graph-viewport" tabindex="0" role="region" aria-label="노드 연결 그래프. 노드를 드래그해 배치하고, 선택하면 이유를 확인합니다. 방향키로 화면을 이동하며 Shift와 방향키로 초점 노드를 옮깁니다."><div class="graph-stage" id="graph-stage"><svg class="graph-lines" viewBox="0 0 ${graphLayout.width} ${graphLayout.height}" aria-hidden="true"><defs>${['structural','supports','challenges','empty'].map(t=>`<marker id="arrow-${t}" class="arrow-${t}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker>`).join('')}</defs><g id="graph-edges">${paths}</g></svg>${graphData.nodes.map(n=>`<button class="graph-node type-${n.type} ${n.temporary?'is-empty':''} ${n.status==='draft'?'is-draft':''} ${n.plannedAgendaId?'is-planned':''} ${mapMode==='sources'&&!originIds.has(n.id)&&!n.temporary?'is-context':''} ${n.id===graphSelection?'is-selected':graphSelection&&!nearby.has(n.id)?'is-dim':''}" title="${n.temporary?(n.plannedAgendaId?'안건 지정됨 · 클릭해 이유 보기':'빠진 이유 확인 · 다음 회의 안건으로 지정'):'드래그로 이동 · 클릭해 내용과 이유 보기'}" data-action="${n.temporary?'select-gap':'select-node'}" data-key="${esc(n.key)}" data-id="${esc(n.id)}" data-node-id="${esc(n.id)}" data-type="${n.type}" aria-label="${n.temporary?TYPES[n.type]+(n.plannedAgendaId?' 누락 · 안건으로 지정됨':' 누락 · 다음 회의 안건 지정'):TYPES[n.type]+(n.status==='draft'?' 작성 중: ':': ')+esc(n.title||(n.type==='evidence'?evidenceSources(n)[0]?.file?.name:'')||'근거를 작성해 주세요')}">${nodeBody(n,mapMode==='sources'&&!originIds.has(n.id)&&!n.temporary)}</button>`).join('')}</div></div><div class="graph-controls"><span class="graph-help">${icon('move')} 노드 드래그로 배치 · 클릭해 이유 보기</span><div class="zoom-controls"><button data-action="graph-zoom-out" aria-label="축소" title="축소">${icon('minus')}</button><span id="graph-zoom-level">100%</span><button data-action="graph-zoom-in" aria-label="확대" title="확대">${icon('plus')}</button><button data-action="graph-zoom-reset" aria-label="배율 100%로 복원" title="배율 100%로 복원">${icon('refresh')}</button><button data-action="graph-fit" aria-label="전체 그래프 보기" title="전체 그래프 보기">${icon('fit')}</button></div></div>`:`<div class="empty">${icon('map')}<h3>${mapMode==='sources'?'이 원문에서 생성된 노드가 없습니다.':'아직 연결한 문제가 없습니다.'}</h3><p>${mapMode==='sources'?'제외한 답변이나 아직 맵에 연결하지 않은 기록은 노드를 만들지 않습니다.':'첫 세션의 경험을 맵으로 이어가면 내용과 연결이 여기에 나타납니다.'}</p><button class="primary" data-action="tab" data-tab="session">첫 세션 진행</button></div>`}<footer class="graph-legend">${Object.keys(TYPES).filter(t=>graphData.nodes.some(n=>n.type===t)).map(t=>`<span class="type-${t}">${icon(t)} ${TYPES[t]}</span>`).join('')}${graphData.edges.some(e=>e.relation==='supports')?'<span class="edge-key"><i></i>뒷받침</span>':''}${graphData.edges.some(e=>e.relation==='challenges')?'<span class="edge-key refutes"><i></i>반박</span>':''}</footer></div>${graphPanel?`<aside class="graph-inspector"><header><h2>${graphPanel==='node'&&selected?icon(selected.type)+' '+TYPES[selected.type]:'빠진 부분'}</h2><button class="quiet small" data-action="graph-close-panel" aria-label="상세 패널 닫기">${icon('close')}</button></header>${graphPanel==='node'&&selected?nodeInspector(selected):gapInspector(room.recommendations.filter(r=>graphData.nodes.some(n=>n.id===r.targetId)))}</aside>`:''}</section>`;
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
  if(node.temporary) return node.plannedAgendaId?`${icon('check')} 다음 회의 안건으로 지정됨`:`${icon('alert')} ${node.type==='evidence'?'비어 있음 · 클릭해 근거 추가':'비어 있음 · 클릭해 안건 지정'}`;
  if(node.status==='draft')return `${icon('edit')} 작성 중 · 아직 완성하지 않은 근거`;
  if(node.type==='evidence') return `${icon('file')} ${evidenceSources(node).length?'출처 '+evidenceSources(node).length+'개':node.source?'세션 원답변 있음':'출처 추가 필요'}`;
  const links=room.edges.filter(e=>e.to===node.id&&['supports','challenges'].includes(e.relation)&&room.nodes.find(n=>n.id===e.from)?.status!=='draft');
  return links.some(e=>e.relation==='challenges')?`${icon('alert')} 반박 근거 있음`:links.some(e=>e.relation==='supports')?`${icon('check')} 뒷받침 근거 있음`:`${icon('file')} ${node.source?'원답변 있음':'직접 작성'}`;
}
function evidenceKey(s){return `teamflow.mock.evidence.${room.id}.${s.id}`;}
function agendaEvidenceNodes(s){return room.nodes.filter(n=>n.type==='evidence'&&n.sessionId===s.id);}
function evidenceItems(s) {
  const nodes=agendaEvidenceNodes(s),selected=readLocal(evidenceKey(s),nodes[0]?.id);
  return nodes.map((n,i)=>`<button class="evidence-item ${n.id===selected?'is-selected':''}" data-action="select-evidence" data-id="${esc(n.id)}"><span>근거 ${i+1} · ${n.status==='draft'?'작성 중':'작성됨'}</span><strong>${esc(n.title||evidenceSources(n)[0]?.file?.name||'근거 설명을 적어 주세요')}</strong></button>`).join('');
}
function evidenceAgendaPreview(s) {
  return recommendationDiagram({key:'evidence-agenda-'+s.id,contextIds:[...(s.targetIds||[s.targetId]),...agendaEvidenceNodes(s).map(n=>n.id)],reason:'이 안건에서 작성 중인 근거와 연결 대상'});
}
function refreshEvidenceAgenda(s) {
  const list=document.querySelector('#agenda-evidence-items'),preview=document.querySelector('#agenda-evidence-preview'),count=document.querySelector('#agenda-evidence-count');
  if(list)list.innerHTML=evidenceItems(s);
  if(preview)preview.innerHTML=evidenceAgendaPreview(s);
  if(count){const nodes=agendaEvidenceNodes(s);count.textContent=`근거 ${nodes.length}개 · 작성 중 ${nodes.filter(n=>n.status==='draft').length}개`;}
}
function evidenceAgenda(s) {
  const nodes=agendaEvidenceNodes(s),saved=readLocal(evidenceKey(s),null),selected=nodes.find(n=>n.id===saved)||nodes[0],target=room.nodes.find(n=>n.id===s.targetId);
  if(selected&&selected.id!==saved)writeLocal(evidenceKey(s),selected.id);
  const legacy=!s.evidencePrepared&&s.answers.some(a=>!room.nodes.some(n=>n.sourceAnswerId===a.id));
  return `<div class="evidence-agenda"><section class="evidence-collection"><header><h2>근거 모으기</h2><p>${esc(target?.title||s.question)}</p><div class="evidence-agenda-actions"><button data-action="new-agenda-evidence">${icon('plus')} ${nodes.length?'다른 근거 추가':'근거 추가'}</button><label class="source-file-add" for="agenda-evidence-files">${icon('file')} 파일 여러 개 추가</label><input class="sr-only" id="agenda-evidence-files" type="file" multiple></div><p class="inline-info">${icon('info')}<span>근거마다 별도 노드로 연결됩니다. 작성 중에도 맵에 보여요.</span></p></header>${legacy?`<section class="legacy-evidence"><p>이 안건에 이전 답변과 첨부가 있습니다.</p><button data-action="collect-evidence" data-id="${esc(s.id)}">이전 작성 내용 이어오기</button></section>`:''}<div id="agenda-evidence-items" class="evidence-items">${evidenceItems(s)}</div>${selected?evidenceInspector(selected,true):'<div class="evidence-empty"><h3>첫 근거를 추가하세요</h3><p>설명과 파일·URL·인용문을 근거별로 남깁니다.</p></div>'}</section><aside class="evidence-agenda-map"><header><h3>맵에 연결된 초안</h3><button class="small" data-action="view-node" data-id="${esc(selected?.id||s.targetId)}">${icon('map')} 전체 맵</button></header><div id="agenda-evidence-preview" class="evidence-preview">${evidenceAgendaPreview(s)}</div><footer><p id="agenda-evidence-count">근거 ${nodes.length}개 · 작성 중 ${nodes.filter(n=>n.status==='draft').length}개</p><button class="primary full" data-action="finish-evidence-agenda" ${nodes.length?'':'disabled'}>이 안건 마치기 ${icon('check')}</button></footer></aside></div>`;
}
function evidenceSourceRow(s,index) {
  const label={file:'파일',url:'URL',quote:'인용문'}[s.type],href=s.type==='url'?sourceUrl(s.url):null;
  return `<section class="evidence-source" data-source-id="${esc(s.id)}" data-source-type="${s.type}" ${s.file?`data-file="${esc(JSON.stringify(s.file))}"`:''}><header><h3>${icon(s.type==='file'?'file':'evidence')} ${label} ${index+1}</h3><button type="button" class="quiet small" data-action="remove-evidence-source" data-id="${esc(s.id)}" aria-label="${label} ${index+1} 빼기">${icon('close')}</button></header>${s.type==='file'?`<strong class="source-filename">${esc(s.file.name)}</strong><button type="button" class="small" data-action="download-attachment" data-id="${esc(s.file.id)}">원본 내려받기</button>`:s.type==='url'?`<label class="sr-only" for="source-${esc(s.id)}">URL ${index+1}</label><input id="source-${esc(s.id)}" data-source-value="url" inputmode="url" maxlength="2000" placeholder="https://…" value="${esc(s.url)}">${href?`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">링크 열기 ↗</a>`:''}`:`<label class="sr-only" for="source-${esc(s.id)}">인용문 ${index+1}</label><textarea id="source-${esc(s.id)}" data-source-value="text" rows="3" maxlength="10000" placeholder="근거로 남길 원문을 붙여 넣으세요.">${esc(s.text)}</textarea><label for="ref-${esc(s.id)}">출처 설명 <span class="muted">선택</span></label><input id="ref-${esc(s.id)}" data-source-value="reference" maxlength="2000" placeholder="문서명·작성자·쪽수 등" value="${esc(s.reference)}">`}</section>`;
}
function evidenceInspector(node,inAgenda=false) {
  const sources=evidenceSources(node),links=room.edges.filter(e=>e.from===node.id&&['supports','challenges'].includes(e.relation)),targets=links.map(e=>e.to),draft=node.status==='draft';
  const agenda=room.sessions?.find(s=>s.id===node.sessionId&&s.status==='open'&&!s.archivedAt);
  return `${!inAgenda&&agenda?`<div class="inspector-actions"><button data-action="open-evidence-agenda" data-id="${esc(agenda.id)}">${icon('session')} 이 근거의 안건으로</button></div>`:''}<form id="evidence-form" data-id="${esc(node.id)}" class="evidence-editor"><p class="evidence-state ${draft?'is-draft':''}" id="evidence-state">${icon(draft?'edit':'check')} ${draft?'작성 중 · 맵에 표시됨':'작성된 근거'}</p><label for="evidence-description">무엇을 뒷받침하거나 반박하는 근거인가요?</label><textarea id="evidence-description" name="description" rows="5" maxlength="4000" placeholder="예: 인터뷰에서 팀원들이 다음 논의 주제를 정하기 어려웠다고 답했다.">${esc(node.title)}</textarea><p class="inline-info">${icon('info')}<span>어떤 근거인지 직접 설명하고 출처를 붙이세요. 작성 중에도 맵에 저장됩니다.</span></p><section class="evidence-sources"><h2>출처</h2><div id="evidence-source-list">${sources.map(evidenceSourceRow).join('')}</div><div class="evidence-add-sources" ${sources.length?'hidden':''}><label class="source-file-add" for="evidence-files">${icon('plus')} 파일</label><input class="sr-only" id="evidence-files" type="file"><button type="button" data-action="add-evidence-source" data-type="url">${icon('plus')} URL</button><button type="button" data-action="add-evidence-source" data-type="quote">${icon('plus')} 인용문</button></div><p class="source-limit">서로 다른 근거는 ‘다른 근거 추가’로 나눠 주세요. 파일당 10MB</p></section><label for="collection-relation">연결한 내용과의 관계</label><select id="collection-relation" name="relation"><option value="supports" ${(node.relation||links[0]?.relation)!=='challenges'?'selected':''}>뒷받침한다</option><option value="challenges" ${(node.relation||links[0]?.relation)==='challenges'?'selected':''}>반박한다</option></select><details class="evidence-targets" ${targets.length?'':'open'}><summary>연결 대상 · ${targets.length}개</summary>${room.nodes.filter(n=>n.type!=='evidence').map(n=>`<label class="target-option"><input type="checkbox" name="targetIds" value="${esc(n.id)}" ${targets.includes(n.id)?'checked':''}><span><small>${TYPES[n.type]}</small>${esc(n.title)}</span></label>`).join('')||'<p class="muted">맵에 연결할 문제나 주장을 먼저 추가하세요.</p>'}</details>${node.source||node.draftSource||node.legacyDetail||node.reason||node.sourceFile?`<details class="legacy-evidence-record"><summary>이전 기록</summary>${node.source?`<h3>원래 답변</h3><p>${esc(node.source)}</p>`:''}${node.draftSource?`<h3>수정 중이던 설명</h3><p>${esc(node.draftSource)}</p>`:''}${node.legacyDetail?`<h3>추가 설명</h3><p>${esc(node.legacyDetail)}</p>`:''}${node.reason?`<h3>남긴 이유</h3><p>${esc(node.reason)}</p>`:''}${node.sourceFile?`<p>${esc(node.sourceFile.name)} · ${node.sourceFile.kind==='pdf'?node.sourceFile.page+'쪽':'문자 '+(node.sourceFile.start+1)+'–'+node.sourceFile.end}</p>`:''}</details>`:''}<p class="form-error" role="alert"></p><footer class="evidence-editor-footer"><p id="evidence-save-state" role="status">이 브라우저에 저장됨</p><button type="submit" class="primary full" ${draft?'':'disabled'}>작성 마치기 ${icon('check')}</button><button type="button" class="quiet full delete-evidence" data-action="delete-evidence" data-id="${esc(node.id)}" ${draft?'':'hidden'}>초안 삭제</button></footer></form>`;
}
function collectionValues(form) {
  return {description:form.elements.description.value,relation:form.elements.relation.value,targetIds:[...form.querySelectorAll('[name="targetIds"]:checked')].map(el=>el.value),sources:[...form.querySelectorAll('[data-source-id]')].map(el=>({id:el.dataset.sourceId,type:el.dataset.sourceType,...(el.dataset.file?{file:JSON.parse(el.dataset.file)}:Object.fromEntries([...el.querySelectorAll('[data-source-value]')].map(field=>[field.dataset.sourceValue,field.value])))}))};
}
async function saveEvidence(form,complete=false) {
  try{
    room=await request(`evidence/${form.dataset.id}`,{...collectionValues(form),status:complete?'complete':'draft'},'PATCH');dirty=false;
    if(document.querySelector('#graph-stage')){
    graphData.nodes=graphData.nodes.map(n=>room.nodes.find(current=>current.id===n.id)||n);
    const sizes=nodeSizes(graphData.nodes);
    for(const card of document.querySelectorAll('.graph-node')){
      const node=graphData.nodes.find(n=>n.id===card.dataset.nodeId);if(!node)continue;
      card.innerHTML=nodeBody(node,card.classList.contains('is-context'));card.classList.toggle('is-draft',node.status==='draft');
      if(!node.temporary)card.setAttribute('aria-label',`${TYPES[node.type]}${node.status==='draft'?' 작성 중':''}: ${node.title||'근거를 작성해 주세요'}`);
      Object.assign(graphLayout.positions.get(node.id),sizes[node.id]);
    }
    const ids=new Set(graphData.nodes.map(n=>n.id));
    graphData.edges=[...room.edges.filter(e=>ids.has(e.from)&&ids.has(e.to)),...graphData.edges.filter(e=>e.temporary)];resizeGraph(graphLayout);placeGraph();
    }else if(openSession()?.type==='evidence')refreshEvidenceAgenda(openSession());
    for(const row of form.querySelectorAll('[data-source-type="url"]')){
      row.querySelector('a')?.remove();const href=sourceUrl(row.querySelector('input').value);
      if(href)row.insertAdjacentHTML('beforeend',`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">링크 열기 ↗</a>`);
    }
    const state=form.querySelector('#evidence-state');state.classList.toggle('is-draft',!complete);state.innerHTML=icon(complete?'check':'edit')+(complete?' 작성된 근거':' 작성 중 · 맵에 표시됨');
    form.querySelector('.form-error').textContent='';form.querySelector('#evidence-save-state').textContent='이 브라우저에 저장됨';form.querySelector('[type="submit"]').disabled=complete;form.querySelector('.delete-evidence').hidden=complete;
    form.querySelector('.evidence-add-sources').hidden=collectionValues(form).sources.length>0;
    const details=form.querySelector('.evidence-targets');details.querySelector('summary').textContent=`연결 대상 · ${collectionValues(form).targetIds.length}개`;
    return true;
  }catch(error){dirty=!complete;form.querySelector('.form-error').textContent=error.message;form.querySelector('#evidence-save-state').textContent=complete?'초안은 맵에 저장되어 있습니다.':'저장하지 못했습니다. 입력 내용을 유지하고 있어요.';return false;}
}
function showEvidence(id) {
  tab='map';graphProject=room.id;mapMode='graph';graphScope='all';showGaps=false;graphSelection=id;graphPanel='node';graphView=null;dirty=false;render();window.scrollTo(0,0);document.getElementById('evidence-description')?.focus({preventScroll:true});
}
async function openEvidence(id=null,targetIds=[]) {
  if(busy)return;busy=true;
  try{if(!id){room=await request('evidence',{description:'',sources:[],targetIds});id=room.nodes.at(-1).id;}showEvidence(id);}
  catch(error){toast(error.message,true);}finally{busy=false;}
}
function nodeInspector(node) {
  if(node.type==='evidence')return evidenceInspector(node);
  const plannedEvidence=room.sessions.find(s=>s.type==='evidence'&&s.status==='open'&&!s.archivedAt&&(s.targetIds||[s.targetId]).includes(node.id));
  const related=room.edges.filter(e=>e.from===node.id||e.to===node.id);
  const origin=sourceTraces(room).find(t=>t.nodeIds.includes(node.id));
  const same=(a,b)=>a?.trim()===b?.trim();
  const detail=node.detail&&!same(node.title,node.detail)&&!same(node.source,node.detail)?node.detail:'';
  const meeting=room.meetings.find(m=>m.id===room.sessions.find(s=>s.id===node.sessionId)?.meetingId);
  return `<div class="inspector-actions"><button class="quiet small" data-action="edit-node" data-id="${esc(node.id)}">${icon('edit')} 편집</button>${node.type!=='evidence'?`<button class="quiet small" data-action="plan-evidence" data-id="${esc(node.id)}" ${plannedEvidence?'disabled':''}>${icon(plannedEvidence?'check':'plus')} ${plannedEvidence?'근거 안건 지정됨':'근거 모으기 안건'}</button>`:''}</div><div class="inspector-body"><section class="inspector-section"><h3>내용</h3><p class="node-content">${esc(node.title)}</p>${detail?`<p class="inspector-detail">${esc(detail)}</p>`:''}</section><section class="inspector-section"><h3>남긴 이유</h3><p class="${node.reason?'':'muted'}">${node.reason?esc(node.reason):'아직 기록하지 않았습니다.'}</p></section><section class="inspector-section"><h3>연결</h3>${related.length?related.map(e=>{const other=room.nodes.find(n=>n.id===(e.from===node.id?e.to:e.from));return other?`<button class="neighbor type-${other.type}" data-action="select-node" data-id="${esc(other.id)}"><span>${e.from===node.id?'→ ':'← '}${relationName(e.relation)}</span><strong>${icon(other.type)} ${esc(other.title)}</strong></button>`:'';}).join(''):'<p class="muted">아직 연결이 없습니다.</p>'}</section>${node.sourceRef||node.sourceExcerpt||node.attachment?`<section class="inspector-section"><h3>근거 자료</h3>${node.attachment&&!node.sourceFile?attachmentCard(node.attachment):''}${node.sourceFile?`<button class="small" data-action="view-file-citation" data-id="${esc(node.id)}">${icon('file')} 파일·인용 위치 보기</button>`:''}${node.sourceRef?`<dl><dt>출처</dt><dd>${esc(node.sourceRef)}</dd></dl>`:''}${node.sourceExcerpt?`<dl><dt>인용·관찰 내용</dt><dd>${esc(node.sourceExcerpt)}</dd></dl>`:''}</section>`:''}${node.source?`<section class="inspector-section"><div class="inspector-section-heading"><h3>출발한 원문</h3>${origin?`<button class="quiet small" data-action="trace-node" data-id="${esc(origin.id)}">${icon('file')} 추적</button>`:''}</div><p class="source-meta">${esc(node.author)}${meeting?' · '+esc(meeting.title):''}</p>${same(node.source,node.title)?'<p class="muted">위 내용은 원문과 같습니다.</p>':`<blockquote class="source-document">${markedSource(node.source,origin?.candidate?.analysis)}</blockquote>`}</section>`:`<section class="inspector-section"><h3>출처</h3><p class="muted">${node.sourceFile||node.attachment?'첨부 파일을 검토해 연결한 근거입니다.':'맵에서 직접 작성한 노드입니다.'}</p></section>`}</div>`;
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
function recommendationDiagram(r,graph=room,types=TYPES,relations=null) {
  const ids=new Set(r.contextIds),nodes=graph.nodes.filter(n=>ids.has(n.id));
  if(r.gap)nodes.push(r.gap);
  const shown=new Set(nodes.map(n=>n.id)),edges=[...graph.edges,...(r.gap?.edges||[])].filter(e=>shown.has(e.from)&&shown.has(e.to));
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
  const labels=new Map(nodes.map(n=>[n.id,lines(n.title||(n.type==='evidence'?evidenceSources(n)[0]?.file?.name:'')||'근거 작성 중')]));
  const sizes=Object.fromEntries(nodes.map(n=>[n.id,{width:184,height:Math.max(80,labels.get(n.id).length*17+48)}]));
  const layout=layoutGraph(nodes,edges,r.positions||{},sizes),positions=layout.positions;
  const marker=`rec-${r.key.replace(/[^a-z0-9-]/gi,'')}`;
  return `<svg class="recommendation-diagram" viewBox="0 0 ${layout.width} ${layout.height}" style="min-width:${layout.width}px" role="${r.interactive?'group':'img'}" aria-label="${esc(r.reason)}"><defs><marker id="${marker}" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0 L6 3.5 L0 7 Z" fill="#8595af"/></marker></defs>${edges.map(e=>{const route=edgeRoute(positions.get(e.from),positions.get(e.to),layout);return `<path class="mini-edge ${e.temporary?'is-gap':''} ${e.relation==='challenges'?'is-challenge':''}" d="${route.path}" marker-end="url(#${marker})"/><text class="mini-relation" x="${route.label.x}" y="${route.label.y-7}" text-anchor="middle">${esc(relations?.[e.relation]||relationName(e.relation))}</text>`;}).join('')}${nodes.map(n=>{const p=positions.get(n.id);return `<g class="type-${n.type} ${n.status==='draft'?'mini-draft':''} ${n.temporary?`mini-gap ${r.plannedAgendaId?'is-planned':''}`:''}" transform="translate(${p.x},${p.y})" ${r.interactive&&!n.temporary?`role="button" tabindex="0" data-adaptive-node="${esc(n.id)}" data-node-x="${p.x}" data-node-y="${p.y}" aria-label="${esc(types[n.type]+': '+n.title)}"`:''}><rect class="mini-node" width="${p.width}" height="${p.height}" rx="7"/><text class="mini-type" x="12" y="22">${esc(types[n.type])}${n.status==='draft'?' · 작성 중':''}${n.temporary?(r.plannedAgendaId?' · 안건 지정됨':' · 비어 있음'):''}</text>${labels.get(n.id).map((line,i)=>`<text class="mini-title" x="12" y="${43+i*17}">${esc(line)}</text>`).join('')}</g>`;}).join('')}</svg>`;
}

function planAgendaButton(r) {
  return `<button class="primary ${r.plannedAgendaId?'is-planned':''}" data-action="plan-rec" data-key="${esc(r.key)}" ${r.plannedAgendaId?'disabled':''}>${r.plannedAgendaId?icon('check')+' 안건으로 지정됨':'다음 회의 안건으로 지정'}</button>`;
}
function recommendationCard(r) {
  return `<article class="rec-card visual-rec ${r.plannedAgendaId?'is-planned':''}" id="recommendation-${esc(r.key)}"><h3>${esc(r.title)}</h3><p class="rec-reason">${esc(r.reason)}</p><div class="recommendation-visual">${recommendationDiagram(r)}</div><p class="rec-question">${esc(r.question)}</p><div class="rec-actions">${planAgendaButton(r)}<button data-action="focus-rec-map" data-key="${esc(r.key)}">맵에서 확인</button><button class="quiet" data-action="${r.deferred?'restore':'defer'}" data-key="${esc(r.key)}">${r.deferred?'다시 추천':'나중에'}</button></div></article>`;
}
function recs() {
  const active=room.recommendations.filter(r=>!r.deferred),deferred=room.recommendations.filter(r=>r.deferred);
  return `<section class="session-recommendations"><header><h2>이어서 살펴볼 주제</h2><p class="muted">${room.nodes.length?'빠진 연결과 비교하지 않은 내용을 바탕으로 제안합니다. 필요한 주제를 다음 회의 안건으로 지정하세요.':'아직 맵에 연결한 내용이 없습니다. 안건을 맵에 연결하면 다음 질문을 추천합니다.'}</p></header><div class="recommendation-grid">${active.length?active.map(recommendationCard).join(''):`<p class="note">${room.nodes.length?'현재 기준에서 빠진 연결을 찾지 못했습니다. 논의가 충분한지는 팀이 확인해 주세요.':'경험을 맵에 연결하면 다음 안건을 제안합니다.'}</p>`}</div>${deferred.length?`<section class="deferred-topics"><h3>나중에 살펴볼 주제</h3><div class="recommendation-grid">${deferred.map(recommendationCard).join('')}</div></section>`:''}</section>`;
}
const agendaTitle=s=>s.flow?'문제 정의':s.question;
function completedAgenda(s) {
  if(s.collectionMoved)return `<div class="agenda-receipt">${icon('edit')}<div><h2>근거를 맵에서 이어 쓰고 있어요</h2><p>원문과 첨부를 보존한 작성 중 근거입니다.</p></div><button class="small" data-action="view-node" data-id="${esc(room.nodes.find(n=>n.sessionId===s.id)?.id)}">맵에서 보기 ${icon('next')}</button></div>`;
  const hasNodes=room.nodes.some(n=>n.sessionId===s.id);
  return `<div class="agenda-receipt">${icon('check')}<div><h2>${hasNodes?'맵에 연결했습니다':'이번 안건을 마쳤습니다'}</h2><p>${hasNodes?'원문과 연결, 남긴 이유는 맵과 기록에서 확인할 수 있습니다.':'맵에 연결할 내용이 없어 새 노드를 만들지 않았습니다. 원문·첨부와 검토 기록은 보관했습니다.'}</p></div><button class="small" data-action="tab" data-tab="map">맵 보기 ${icon('next')}</button></div>`;
}
function agendaRows(agendas,canOpen) {
  return `<div class="agenda-list" aria-label="${canOpen?'다음 회의 안건':'준비한 안건'}">${agendas.map((s,i)=>`<div class="planning-agenda-row"><div class="queued-agenda"><span class="agenda-number">${String(i+1).padStart(2,'0')}</span><div class="agenda-label"><h3 class="agenda-kind">${TYPES[s.type]}</h3>${!s.flow?`<p class="agenda-question">${esc(s.question)}</p>`:''}${s.targetId?`<span>${esc(room.nodes.find(n=>n.id===s.targetId)?.title)}</span>`:''}${s.answers?.length?'<span>작성 내용 보관됨</span>':''}</div>${canOpen?`<button class="small" data-action="open-agenda" data-id="${esc(s.id)}">논의하기 ${icon('next')}</button>`:''}</div><button class="quiet agenda-remove" data-action="archive-agenda" data-id="${esc(s.id)}" aria-label="안건 ${i+1} 제외" title="안건 제외">${icon('close')}</button></div>`).join('')}</div>`;
}
function agendaManagement(s) {
  return `<details class="agenda-management"><summary>${icon('edit')} 안건 관리</summary><div class="agenda-menu">${s.status==='open'?`<button data-action="defer-agenda" data-id="${esc(s.id)}" aria-label="다음에 이어가기" aria-describedby="defer-note-${esc(s.id)}">${icon('history')}<span><strong>다음에 이어가기</strong><small id="defer-note-${esc(s.id)}">작성 내용을 보관하고 안건을 보류합니다.</small></span></button>`:''}<button data-action="archive-agenda" data-id="${esc(s.id)}" aria-label="이 세션에서 제외" aria-describedby="exclude-note-${esc(s.id)}">${icon('close')}<span><strong>이 세션에서 제외</strong><small id="exclude-note-${esc(s.id)}">제외한 안건에서 다시 복구할 수 있습니다.</small></span></button></div></details>`;
}
function sessionHubContent() {
  const meeting=activeMeeting(),preparing=preparingMeeting(),agendas=meeting?room.sessions.filter(s=>s.meetingId===meeting.id&&!s.archivedAt&&s.status!=='deferred'):[];
  const removed=room.sessions.filter(s=>s.archivedAt),deferred=room.sessions.filter(s=>s.status==='deferred'&&!s.archivedAt);
  const viewed=agendas.find(s=>s.id===selectedAgendaId)||agendas.find(s=>s.status==='open')||agendas.at(-1);
  if(viewed)selectedAgendaId=viewed.id;
  const queued=meeting?agendas.filter(s=>s.status==='open'&&s.id!==viewed?.id):room.sessions.filter(s=>s.meetingId===preparing?.id&&s.status==='open'&&!s.archivedAt);
  const intro=heading(meeting?.title||'다음 세션 준비',meeting?'같은 목표를 따라 안건과 결과를 이어갑니다. 세션은 여러 회의에 걸쳐 계속할 수 있습니다.':'현재 진행 중인 세션이 없습니다. 다룰 안건을 모은 뒤 시작하세요.',`<div class="row wrap"><button data-action="new-problem">${icon('plus')} 문제 찾기 안건</button>${meeting?'<button data-action="close-meeting">세션 마치기</button>':''}</div>`);
  const agendaNav=meeting?`<div class="session-route"><div class="agenda-switch"><label for="agenda-picker">현재 안건</label><select id="agenda-picker"><option value="" ${viewed?'':'selected'} disabled>안건을 지정해 주세요</option>${agendas.map((s,i)=>`<option value="${esc(s.id)}" ${viewed?.id===s.id?'selected':''}>${i+1}. ${s.status==='published'?'완료 · ':''}${esc(agendaTitle(s))}</option>`).join('')}</select>${viewed?agendaManagement(viewed):''}</div></div>`:'';
  const body=meeting&&viewed?`<section class="agenda-editor ${viewed.status==='published'?'is-complete':''}" aria-label="선택한 안건">${viewed.status==='open'?sessionContent():completedAgenda(viewed)}</section>`:'';
  const plan=queued.length||!meeting?`<section class="planning-agendas"><h2>${meeting?'다음 회의 안건':'준비한 안건'}</h2>${queued.length?agendaRows(queued,!!meeting):'<p class="empty-agenda">아직 지정한 안건이 없습니다.</p>'}${!meeting?`<footer class="session-start"><button data-action="browse-agendas">${icon('map')} 아이디어 맵에서 안건 찾아보기</button><button class="primary" data-action="start-session" ${queued.length?'':'disabled'}>이 안건으로 세션 시작하기 ${icon('next')}</button></footer>`:''}</section>`:'';
  const backlog=deferred.length?`<section class="backlog"><h2>보류한 안건</h2><p>미완료 안건의 원문과 작성 내용이 보관되어 있습니다.</p>${deferred.map(s=>`<article><div><small>${TYPES[s.type]} · 작성 내용 보관됨</small><h3>${esc(agendaTitle(s))}</h3></div><button data-action="resume-agenda" data-id="${esc(s.id)}">다음 회의 안건으로 지정 ${icon('next')}</button></article>`).join('')}</section>`:'';
  const archive=removed.length?`<details class="removed-agendas"><summary>제외한 안건 ${removed.length}개</summary><p class="muted">답변·초안·연결한 노드는 보존됩니다.</p>${removed.map(s=>`<div class="removed-agenda"><span>${esc(agendaTitle(s))}</span><button class="small" data-action="restore-agenda" data-id="${esc(s.id)}">복구</button></div>`).join('')}</details>`:'';
  return `<div class="session-hub" data-phase="${meeting?'active':'planning'}">${intro}${agendaNav}${body}${plan}${recs()}${backlog}${archive}</div>`;
}
function sourcePanel(traces,trace,mapped) {
  const unlinked=room.nodes.filter(n=>!mapped.has(n.id)),originIds=new Set(trace?.nodeIds||unlinked.map(n=>n.id));
  const hasContext=room.edges.some(e=>originIds.has(e.from)!==originIds.has(e.to));
  return `<section class="source-browser"><div class="source-tabs" role="tablist" aria-label="원문 선택">${traces.map((t,i)=>`<button role="tab" aria-selected="${selectedSourceId===t.id}" data-action="source-tab" data-id="${esc(t.id)}">${icon('file')} 원문 ${i+1}</button>`).join('')}${unlinked.length||!traces.length?`<button role="tab" aria-selected="${selectedSourceId==='unlinked'}" data-action="source-tab" data-id="unlinked">원문 연결 없는 노드</button>`:''}</div><div class="source-panel"><article><h2>${trace?'출발한 원문':'원문 연결을 확인할 수 없는 노드'}</h2>${trace?`<p class="muted">${esc(trace.author)} · ${esc(room.meetings?.find(m=>m.id===room.sessions.find(s=>s.id===trace.sessionId)?.meetingId)?.title||'이전 세션')}</p>${trace.attachment?attachmentCard(trace.attachment):''}${trace.raw?.trim()?`<blockquote class="source-document">${markedSource(trace.raw,trace.candidate?.analysis)}</blockquote>`:''}<p class="muted">원문은 당시 기록이며, 연결된 노드는 이후에 수정될 수 있는 현재 내용입니다.</p>`:'<p class="muted">직접 추가했거나 이전 원문과의 대응을 확정할 수 없는 노드입니다. 같은 문장이라는 이유로 출처를 합치지 않습니다.</p>'}</article><article><h2>${trace?'이 원문에서 생성된 노드':'원문 연결이 없는 현재 노드'}</h2>${(trace?room.nodes.filter(n=>trace.nodeIds.includes(n.id)):unlinked).map(n=>`<button class="source-node type-${n.type}" data-action="select-node" data-id="${esc(n.id)}"><span>${icon(n.type)} ${TYPES[n.type]}</span><strong>${esc(n.title)}</strong></button>`).join('')||`<p class="muted">${trace?.excluded?'검토에서 제외한 원문입니다. 맵에 노드를 만들지 않았습니다.':'연결된 노드가 없습니다.'}</p>`}${hasContext?'<p class="muted">아래 맵의 옅은 노드는 연결 맥락입니다. 원문에서 생성된 노드와 구분합니다.</p>':''}</article></div></section>`;
}
function gapInspector(checks) {
  const selected=checks.find(r=>r.gap?.id===graphSelection);
  return `<div class="gap-inspector"><p class="muted">${selected?'이 부분이 필요한 이유를 확인하고 다음 회의 안건으로 지정하세요.':'연결 유무를 점검한 결과입니다. 모든 팀에 같은 노드가 필수라는 뜻은 아닙니다.'}</p>${(selected?[selected]:checks).map(r=>`<article><h3>${esc(r.title)}</h3><p>${esc(r.reason)}</p><p class="gap-question">${esc(r.question)}</p>${planAgendaButton(r)}</article>`).join('')||'<p>현재 보기에서 빠진 연결을 찾지 못했습니다.</p>'}</div>`;
}
function sessionContent() {
  const s=openSession();if(!s)return '';
  if(s.flow)return firstContent(s);
  if(s.type==='evidence')return evidenceAgenda(s);
  if(s.stage==='finalize')return finalizeContent(s);
  const mine=inputAnswer(s),c=mine?.candidate,draft=readLocal(draftKey(s),null);
  const writing=!c||draft?.editing||(draft?.raw??mine?.raw)!==mine?.raw;
  const values=draft?.answerVersion===mine?.version?{...c,...draft}:c;
  const targets=(s.targetIds||[s.targetId]).map(id=>room.nodes.find(n=>n.id===id)).filter(Boolean);
  const canReview=s.answers.length>0;
  return `<div class="guided-layout">${editorDocument(s,mine,c,draft,writing)}<aside class="session-navigator">${navigatorHeading(writing?'01 · 의견 작성':'02 · 노드 확인',writing?'이 질문에 대한 의견을 적으세요':'맵에 남길 내용을 확인하세요',writing?'하나의 안건에 여러 의견을 모을 수 있습니다. 각 의견의 원문과 이유를 보존합니다.':'원문과 의미가 같은지 확인하고 필요한 내용과 이유를 보완하세요.')}${writing?`<button type="submit" form="answer-form" class="primary full navigator-next">다음: 노드 내용 확인 →</button>`:''}<section class="navigator-targets"><h3>${targets.length>1?'함께 비교할 대안':'연결할 대상'}</h3>${targets.map(n=>`<p>${icon(n.type)} ${esc(n.title)}</p>`).join('')}</section>${!writing?`<form id="candidate-form" data-answer-id="${esc(mine.id)}" data-version="${esc(mine.version)}"><label for="candidate-title">맵에 남길 내용</label><textarea id="candidate-title" name="title" maxlength="4000">${esc(values?.title)}</textarea><label for="candidate-detail">추가 설명 <span class="muted">선택</span></label><textarea id="candidate-detail" name="detail" maxlength="4000" placeholder="내용에 없는 맥락이 필요하면 덧붙이세요.">${esc(values?.detail?.trim()===values?.title?.trim()?'':values?.detail)}</textarea><label for="candidate-reason">이 내용을 남길 이유</label><textarea id="candidate-reason" name="reason" maxlength="2000">${esc(values?.reason)}</textarea><button type="submit" class="quiet full">의견 저장</button></form>`:''}<div class="navigator-footer">${answerInvitation(s,mine)}<p>${s.answers.length}개 의견 · 나중에 수정할 수 있습니다.</p><button class="primary full" data-action="publish" ${canReview?'':'disabled'}>맵으로 이어가기 ${icon('next')}</button>${canReview?'<button class="quiet full" data-action="finalize">연결 미리보기</button>':''}</div></aside></div>`;
}
function historyContent() {
  const meetings=(room.meetings||[]).filter(m=>room.sessions.some(s=>s.meetingId===m.id&&s.status==='published')).toReversed();
  return `${heading('논의 기록','세션별 안건과 원문, 확정·제외한 이유를 확인하세요.')}<div class="history-list">${meetings.length?meetings.map(m=>`<article class="panel history-card"><header class="row between"><h2>${esc(m.title)} · ${m.status==='open'?'진행 중':'완료'}</h2><time>${new Date(m.publishedAt||m.createdAt).toLocaleString('ko-KR')}</time></header>${room.sessions.filter(s=>s.meetingId===m.id&&s.status==='published').map(s=>`<section class="history-agenda"><h3>${esc(s.flow?'문제 고르기':TYPES[s.type]+' 논의')}</h3>${s.type==='evidence'&&room.nodes.some(n=>n.sessionId===s.id)?`<div class="history-evidence-list">${room.nodes.filter(n=>n.type==='evidence'&&n.sessionId===s.id).map(n=>`<button data-action="view-node" data-id="${esc(n.id)}"><span>${n.status==='draft'?'작성 중':'작성됨'}</span>${esc(n.title||evidenceSources(n)[0]?.file?.name||'근거 설명 작성 중')}</button>`).join('')}</div>`:''}${s.answers.map(a=>{const r=s.reviews?.find(r=>r.answerId===a.id);return `<section class="answer-card"><h3>${esc(a.author)}의 답변${r?' · '+({keep:'초안 유지',exclude:'제외',pending:'검토 전 초안'}[r.status]):''}</h3>${r?`<p><strong>판단 이유</strong><br>${esc(r.reason)}</p>${r.status==='keep'?`<p><strong>맵에 남긴 문제</strong><br>${esc(r.problemTitle)}</p>`:''}`:`<p>${esc(a.candidate?.title)}</p>${a.candidate?.detail?.trim()!==a.candidate?.title?.trim()?`<p>${esc(a.candidate?.detail)}</p>`:''}`}<button class="small" data-action="trace-node" data-id="${esc(a.id)}">${icon('file')} 원문과 생성 노드 추적</button></section>`;}).join('')}</section>`).join('')}</article>`).join(''):'<div class="panel empty"><h2>아직 마친 안건이 없습니다.</h2><p>확정 전 답변은 논의 기록에 표시하지 않습니다.</p></div>'}</div>`;
}

function render() {
  if (!room) return entry();
  const names = { session:'세션', map:'아이디어 맵', history:'논의 기록' };
  const content = tab === 'map' ? mapContent() : tab === 'history' ? historyContent() : sessionHubContent();
  app.innerHTML = `<div class="shell"><aside class="sidebar"><div class="workspace-name">${esc(room.name)}</div><nav class="nav" aria-label="프로젝트 메뉴">${Object.keys(names).map((t,i)=>`<button data-action="tab" data-tab="${t}" class="${tab===t?'active':''}" ${tab===t?'aria-current="page"':''}><span class="nav-icon" aria-hidden="true">${icon(t)}</span>${names[t]}</button>`).join('')}</nav><div class="sidebar-bottom"><div class="identity"><span class="avatar">${esc(room.me.name.slice(0,1))}</span><div>${esc(room.me.name)}<small>목업 체험</small></div></div><button class="quiet" data-action="home">체험 목록</button></div></aside><main><header class="topbar"><div class="breadcrumb"><span>${esc(room.name)}</span><span>/</span><strong>${names[tab]}</strong></div><span class="mock-status">목업 · 이 브라우저에만 저장</span></header><div class="content ${tab==='session'?'session-content':''}">${content}</div></main></div>`;
  mountGraph();syncSourceFields();
}
function evidenceExcerpt() {
  const meta=document.getElementById('evidence-file-citation');
  return meta?.value?JSON.parse(meta.dataset.excerpt):document.getElementById('evidence-excerpt')?.value;
}
function nodeDialog(id = null, presetType='solution', presetTarget=null) {
  const n=room.nodes.find(n=>n.id===id), type=n?.type||presetType;
  if(type==='evidence')return openEvidence(id,presetTarget?[presetTarget]:[]);
  const links=n?room.edges.filter(e=>n.type==='evidence'?e.from===n.id && ['supports','challenges'].includes(e.relation):e.to===n.id && !['supports','challenges'].includes(e.relation)):[];
  const targets=links.map(e=>n.type==='evidence'?e.to:e.from);
  dialog.innerHTML=`<div class="row between"><h2 id="dialog-title">${n?'노드와 연결 확인':'노드 추가'}</h2><button type="button" class="quiet" data-action="close-dialog" aria-label="닫기">✕</button></div><form id="node-form" data-id="${n?.id||''}" data-type="${type}" data-version="${n?.version||''}" data-revision="${room.revision}"><label for="node-type">노드 유형</label><select id="node-type" name="type" ${n?'disabled':''}>${Object.keys(TYPES).map(t=>`<option value="${t}" ${t===type?'selected':''}>${TYPES[t]}</option>`).join('')}</select><label for="node-title">노드 내용</label><textarea id="node-title" name="title" maxlength="4000" required>${esc(n?.title||'')}</textarea><label for="node-detail">설명</label><textarea id="node-detail" name="detail" maxlength="4000" required>${esc(n?.detail||'')}</textarea><div id="evidence-fields" ${type==='evidence'?'':'hidden'}></div><fieldset class="node-targets"><legend>연결 대상</legend><p class="muted">같은 노드를 여러 문제·주장에 연결할 수 있습니다.</p><div id="node-target-options"></div></fieldset><label for="node-reason">이 노드를 남긴 이유</label><textarea id="node-reason" name="reason" maxlength="2000" placeholder="왜 이 내용을 남겼는지, 선택하거나 판단한 이유를 기록하세요.">${esc(n?.reason||'')}</textarea>${n?.source?`<details><summary>원답변 보기 · ${esc(n.author)}</summary><div class="source-text">${esc(n.source)}</div></details>`:''}<p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" data-action="close-dialog">취소</button><button type="submit" class="primary">${n?'변경 사항 저장':'맵에 추가'}</button></div></form>`;
  parentOptions(type,presetTarget?[presetTarget]:targets);
  dialog.showModal();
}
function parentOptions(type, selected=[]) {
  const parentType={subject:'problem',context:'problem',observation:'problem',solution:'problem',decision:'solution'}[type];
  const nodes=room.nodes.filter(n=>type==='evidence'?n.type!=='evidence':n.type===parentType);
  const element=document.querySelector('#node-target-options');
  element.innerHTML=type==='problem'?'<p class="muted">독립된 문제 정의로 시작합니다.</p>':nodes.length?nodes.map(n=>`<label class="target-option"><input type="checkbox" name="targetIds" value="${esc(n.id)}" ${selected.includes(n.id)?'checked':''}><span><small>${TYPES[n.type]}</small>${esc(n.title)}</span></label>`).join(''):`<p class="muted">먼저 ${TYPES[parentType]||'연결할 내용'} 노드를 만들어 주세요.</p>`;
}
async function openRoom(id) {
  currentId = id;
  try { room = await request();selectedAgendaId=readLocal(`teamflow.mock.agenda.${room.id}`,null); tab = room.meetings.some(m=>m.status==='open')||room.sessions.some(s=>s.status==='deferred'&&!s.archivedAt)?'session':'map'; history.replaceState(null, '', `?project=${room.id}`); dirty = false; render(); }
  catch (e) { room = null; render(); toast(e.message, true); }
}
async function update(action, data, method) {
  const next = await request(action, data, method); room = next; dirty = false; render(); return next;
}
function showInfoBelow(target,kind,message) {
  if(!target)return null;
  const next=target.nextElementSibling;
  const note=next?.classList.contains(kind)?next:document.createElement('p');
  note.className=`inline-info ${kind}`;
  note.innerHTML=`${icon('info')}<span>${esc(message)}</span>`;
  if(target.id){
    note.id=target.id+'-info';
    const ids=(target.getAttribute('aria-describedby')||'').split(' ').filter(Boolean);
    target.setAttribute('aria-describedby',[...new Set([...ids,note.id])].join(' '));
  }
  if(kind==='button-notice')note.setAttribute('role','status');
  target.after(note);return note;
}
function warnIncomplete(form,button) {
  if(form.id==='answer-form'&&document.getElementById('evidence-attachment')?.value)return false;
  const checks={
    'answer-form':[['raw','경험 원문']],
    'fields-form':[['who','대상'],['when','상황'],['what','불편']],
    'candidate-form':[['title','노드 내용'],['reason','이유']],
    'review-form':[['reason','판단 이유'],...(form.elements.status?.value==='exclude'?[]:[['problemTitle','문제 내용']])]
  }[form.id]||[];
  const missing=checks.filter(([name])=>!form.elements[name]?.value.trim());
  if(!missing.length)return false;
  const key=JSON.stringify([room.id,openSession().id,form.dataset.answerId,form.id,missing.map(([name])=>name)]);
  if(warnedSteps.has(key))return false;
  warnedSteps.add(key);
  let firstNote;
  for(const [name] of missing){
    const field=form.elements[name];field.classList.add('needs-attention');field.closest('.navigator-field')?.classList.add('needs-attention');
    const note=showInfoBelow(field,'field-notice','내용을 적어 두면 다음 논의에 도움이 돼요.');
    firstNote??=note;
  }
  const buttonNote=showInfoBelow(button,'button-notice','한 번 더 누르면 빈 항목을 두고 진행해요.');
  (buttonNote||firstNote)?.scrollIntoView({block:'nearest'});return true;
}
async function saveSource(s,raw) {
  const mine=inputAnswer(s),oldKey=draftKey(s),latest=readLocal(oldKey,null),file=s.type==='evidence'?attachment(document.getElementById('evidence-attachment')?.value??(latest&&Object.hasOwn(latest,'attachment')?latest.attachment:mine?.attachment??latest?.sourceFile??mine?.candidate?.sourceFile)):null;
  if(file)await getEvidenceFile(file.id);
  if(mine?.candidate&&mine.raw===raw&&file?.id===mine.attachment?.id){
    writeLocal(oldKey,{...latest,raw:mine.raw,editing:false});dirty=false;
  }else{
    const ids=new Set(s.answers.map(a=>a.id));
    room=await request('answers',{sessionId:s.id,answerId:mine?.id,append:!mine,raw,...(s.type==='evidence'?{attachment:file}:{})});
    let saved=room.sessions.find(x=>x.id===s.id).answers.find(a=>mine?a.id===mine.id:!ids.has(a.id));
    writeLocal(inputKey(s),saved.id);
    try{room=await request('summarize',{sessionId:s.id,answerId:saved.id});}catch(error){room=await request();toast(error.message,true);}
    saved=room.sessions.find(x=>x.id===s.id).answers.find(a=>a.id===saved.id);
    const currentDraft=readLocal(oldKey,null),changed=currentDraft?.raw!==undefined&&currentDraft.raw!==raw;
    const newKey=draftKey(room.sessions.find(x=>x.id===s.id),saved);
    writeLocal(newKey,{...(s.type==='evidence'?{...latest,attachment:file}:{}),raw:changed?currentDraft.raw:saved.raw,editing:changed,answerVersion:saved.version});
    if(oldKey!==newKey)writeLocal(oldKey,null);
    dirty=changed;annotationField=null;
  }
}
async function saveCandidate(s,form,fields=Object.fromEntries(new FormData(form))) {
  const mine=inputAnswer(s),draft=readLocal(draftKey(s),null);
  if(draft?.raw!==undefined&&draft.raw!==mine.raw)throw new Error('원문을 수정했습니다. 먼저 다음을 눌러 다시 정리해 주세요.');
  if(s.type==='evidence'){fields.sourceExcerpt=evidenceExcerpt();fields.sourceFile=citation(fields.sourceFile,fields.sourceExcerpt);}
  room=await request('confirm',{...fields,fields:Object.fromEntries(['who','when','what'].map(k=>[k,fields[k]])),spans:s.flow?(draft?.answerVersion===mine.version?draft.spans??mine.candidate.analysis?.spans:mine.candidate.analysis?.spans):undefined,sessionId:s.id,answerId:mine.id,answerVersion:form.dataset.version});
  const saved=room.sessions.find(x=>x.id===s.id).answers.find(a=>a.id===mine.id);
  writeLocal(draftKey(s,saved),{raw:saved.raw,...(saved.attachment?{attachment:saved.attachment}:{}),...saved.candidate,spans:saved.candidate.analysis?.spans,answerVersion:saved.version});
  dirty=false;
}
async function skipEmptyAgenda(s) {
  room=await request('defer-agenda',{sessionId:s.id});selectedAgendaId=null;dirty=false;render();
  toast('빈 노드는 만들지 않고 안건을 보류했습니다. 나중에 이어갈 수 있습니다.');
}
async function saveOtherDrafts(s) {
  const selected=inputAnswer(s)?.id;
  for(const a of [...s.answers.filter(a=>a.id!==selected),null]){
    const key=draftKey(s,a),draft=readLocal(key,null);
    if(!draft||!a&&!draft.raw?.trim()&&!draft.attachment)continue;
    let saved=a;
    if((draft.raw?.trim()||draft.attachment)&&(draft.raw!==a?.raw||Object.hasOwn(draft,'attachment')&&draft.attachment?.id!==a?.attachment?.id)){
      const ids=new Set(room.sessions.find(x=>x.id===s.id).answers.map(x=>x.id));
      room=await request('answers',{sessionId:s.id,answerId:a?.id,append:!a,raw:draft.raw,...(s.type==='evidence'?{attachment:Object.hasOwn(draft,'attachment')?draft.attachment:a?.attachment}:{})});
      saved=room.sessions.find(x=>x.id===s.id).answers.find(x=>a?x.id===a.id:!ids.has(x.id));
      room=await request('summarize',{sessionId:s.id,answerId:saved.id});
      if(s.type==='evidence'&&(draft.sourceFile||draft.title?.trim()))room=await request('confirm',{...draft,sessionId:s.id,answerId:saved.id});
    }else if(a&&draft.answerVersion===a.version){
      room=await request('confirm',{...a.candidate,...draft,fields:{...a.candidate?.fields,...draft.fields},spans:draft.spans??a.candidate?.analysis?.spans,sessionId:s.id,answerId:a.id});
    }else continue;
    saved=room.sessions.find(x=>x.id===s.id).answers.find(x=>x.id===saved.id);
    writeLocal(draftKey(room.sessions.find(x=>x.id===s.id),saved),{raw:saved.raw,...(saved.attachment?{attachment:saved.attachment}:{}),...saved.candidate,spans:saved.candidate?.analysis?.spans,answerVersion:saved.version});
    if(!a)writeLocal(key,null);
  }
}
async function prepareToProceed(s,button) {
  const source=document.getElementById('answer-form');
  if(source){
    const raw=source.elements.raw.value;
    if(raw.trim()||document.getElementById('evidence-attachment')?.value){await saveSource(s,raw);render();if(button)button=document.querySelector(`button[data-action="${button.dataset.action}"]`);}
    else if(!s.answers.length||inputAnswer(s)){
      if(warnIncomplete(source,button))return false;
      await skipEmptyAgenda(s);return false;
    }
  }
  const form=document.getElementById(s.flow?'fields-form':'candidate-form');
  if(form){if(warnIncomplete(form,button))return false;await saveCandidate(openSession(),form);}
  await saveOtherDrafts(openSession());return true;
}
async function saveCurrentReview(button) {
  const form=document.getElementById('review-form');
  if(!form)return true;
  if(warnIncomplete(form,button))return false;
  room=await request('review',{...Object.fromEntries(new FormData(form)),sessionId:openSession().id,answerId:form.dataset.answerId,version:Number(form.dataset.version),revision:room.revision});dirty=false;return true;
}
function syncSourceFields(spans) {
  const fields=document.querySelectorAll('.source-field');
  if(!fields.length)return;
  if(!spans){const s=openSession();spans=annotationSpans(s,inputAnswer(s));}
  for(const field of fields){
    field.style.height='auto';field.style.height=`${field.scrollHeight+2}px`;
    const count=spans.filter(s=>s.label===field.name).length;
    document.getElementById('field-count-'+field.name).textContent=count?`${count}곳 선택`:'';
  }
}
function showPublishedGraph(sessionId) {
  tab='session';
  if(room.nodes.some(n=>n.sessionId===sessionId)){tab='map';graphProject=null;}
}
function saveDraft(e) {
  if(e.target.closest('#evidence-form')){dirty=true;void saveEvidence(e.target.closest('form'));return;}
  if(e.target.closest('#node-form'))return;
  const s=room&&openSession();
  if(!s||!['raw-answer','candidate-title','candidate-detail','candidate-reason','field-who','field-when','field-what','evidence-relation','evidence-source','evidence-excerpt','evidence-file-citation','evidence-attachment'].includes(e.target.id)){if(e.target.closest('#review-form'))dirty=true;return;}
  const mine=inputAnswer(s),previous={...mine?.candidate,...readLocal(draftKey(s),{})},value=id=>document.getElementById(id)?.value;
  const fields=Object.fromEntries(['who','when','what'].map(k=>[k,value('field-'+k)]));
  if(e.target.id.startsWith('field-')){
    const label=e.target.id.slice(6),spans=(previous.spans??mine?.candidate?.analysis?.spans??[]).filter(s=>s.label!==label);
    previous.spans=spans;syncSourceFields(spans);const editor=document.getElementById('source-editor');if(editor)editor.innerHTML=markedSource(mine.raw,{spans});
  }
  writeLocal(draftKey(s),{...previous,raw:value('raw-answer')??mine?.raw??previous.raw??'',title:value('candidate-title')??previous.title,detail:value('candidate-detail')??previous.detail,reason:value('candidate-reason')??previous.reason,relation:value('evidence-relation')??previous.relation,sourceRef:value('evidence-source')??previous.sourceRef,sourceExcerpt:document.getElementById('evidence-excerpt')?evidenceExcerpt():previous.sourceExcerpt,sourceFile:document.getElementById('evidence-file-citation')?citation(value('evidence-file-citation'),evidenceExcerpt()):previous.sourceFile,...(document.getElementById('evidence-attachment')?{attachment:attachment(value('evidence-attachment'))}:{}),fields,answerVersion:mine?.version});
  dirty=true;const note=document.getElementById('draft-state');if(note)note.textContent=storageAvailable?'작성 중 · 이 브라우저에 저장됨':'저장할 수 없습니다. 사이트 저장 설정을 확인해 주세요.';
}
function chooseAgenda(id) {
  if(dirty&&(document.querySelector('#review-form')||!storageAvailable)){toast('작성 중인 내용을 먼저 저장해 주세요.',true);return false;}
  selectedAgendaId=id;selectedAnswer=null;annotationField=null;writeLocal(`teamflow.mock.agenda.${room.id}`,id);dirty=false;render();return true;
}
function annotationSpans(s,mine) {
  const draft=readLocal(draftKey(s),null);
  return draft?.answerVersion===mine.version?draft.spans??mine.candidate.analysis?.spans??[]:mine.candidate.analysis?.spans??[];
}
function applyAnnotationSpans(editor,s,mine,spans) {
  const draft=readLocal(draftKey(s),{}),before=annotationSpans(s,mine),fields={...mine.candidate.fields,...draft.fields};
  const previous=fieldsFromSpans(mine.raw,before),next=fieldsFromSpans(mine.raw,spans);
  for(const k of ['who','when','what'])if(previous[k]!==next[k])fields[k]=next[k];
  writeLocal(draftKey(s),{...draft,raw:mine.raw,fields,spans,answerVersion:mine.version});dirty=true;
  editor.innerHTML=markedSource(mine.raw,{spans});
  for(const k of ['who','when','what'])document.getElementById('field-'+k).value=fields[k]||'';
  syncSourceFields(spans);
  document.getElementById('draft-state').textContent='선택한 원문 저장됨 · 정리 완료로 확인해 주세요.';
  document.getElementById('annotation-help').textContent='선택한 구간을 반영했습니다. 떨어진 곳도 더 칠할 수 있고, 칠한 범위를 다시 선택하면 해제됩니다.';
}
function strokeHits(glyphs,from,to) {
  return glyphs.filter(g=>g.rects.some(r=>{
    let lo=0,hi=1;
    for(const [origin,delta,min,max] of [[from.x,to.x-from.x,r.left,r.right],[from.y,to.y-from.y,r.top-2,r.bottom+2]]){
      if(!delta){if(origin<min||origin>max)return false;continue;}
      const a=(min-origin)/delta,b=(max-origin)/delta;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
      if(lo>hi)return false;
    }
    return true;
  }));
}
function sourceGlyphs(editor,raw) {
  const nodes=[],walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let node,offset=0;
  while((node=walker.nextNode())){nodes.push({node,start:offset,end:offset+node.length});offset+=node.length;}
  const range=document.createRange(),glyphs=[];let first=0,last=0;
  for(const {segment,index} of new Intl.Segmenter('ko',{granularity:'grapheme'}).segment(raw)){
    const end=index+segment.length;
    while(first<nodes.length-1&&nodes[first].end<=index)first++;
    while(last<nodes.length-1&&nodes[last].end<end)last++;
    range.setStart(nodes[first].node,index-nodes[first].start);range.setEnd(nodes[last].node,end-nodes[last].start);
    const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom}));
    if(rects.length)glyphs.push({start:index,end,rects});
  }
  return glyphs;
}
function brushMove(e) {
  const stroke=annotationStroke;if(!stroke||stroke.pointerId!==e.pointerId)return;
  const point={x:e.clientX,y:e.clientY},hits=strokeHits(stroke.glyphs,stroke.last,point);stroke.last=point;
  if(!hits.length)return;
  const distance=g=>Math.min(...g.rects.map(r=>(point.x-(r.left+r.right)/2)**2+(point.y-(r.top+r.bottom)/2)**2));
  const head=hits.reduce((a,b)=>distance(a)<distance(b)?a:b);
  stroke.anchor??=head;
  stroke.start=Math.min(stroke.anchor.start,head.start);stroke.end=Math.max(stroke.anchor.end,head.end);
  stroke.hits=new Set(stroke.glyphs.filter(g=>g.start>=stroke.start&&g.end<=stroke.end));
  let cursor=stroke.start;
  for(const s of stroke.before)if(s.start<=cursor&&s.end>cursor)cursor=Math.min(stroke.end,s.end);
  stroke.erase=cursor===stroke.end;
  const origin=stroke.editor.getBoundingClientRect();
  stroke.preview.innerHTML=[...stroke.hits].flatMap(g=>g.rects.map(r=>`<rect x="${r.left-origin.left}" y="${r.top-origin.top+3}" width="${r.right-r.left}" height="${Math.max(3,r.bottom-r.top-5)}" rx="2"/>`)).join('');
  stroke.preview.classList.toggle('is-erase',stroke.erase);
}
function brushEnd(e,cancel=false) {
  const stroke=annotationStroke;if(!stroke||stroke.pointerId!==e.pointerId)return;
  if(!cancel)brushMove(e);
  annotationStroke=null;stroke.preview.remove();
  if(stroke.editor.hasPointerCapture(e.pointerId))stroke.editor.releasePointerCapture(e.pointerId);
  if(cancel||!stroke.hits.size||!stroke.editor.isConnected)return;
  try{
    const s=openSession(),mine=inputAnswer(s);if(mine?.id!==stroke.editor.dataset.answerId)return;
    const spans=selectSpan(mine.raw,stroke.before,stroke.field,stroke.start,stroke.end);
    applyAnnotationSpans(stroke.editor,s,mine,spans);
  }catch(error){toast(error.message,true);}
}
function annotateSelection() {
  const editor=document.getElementById('source-editor'),selection=window.getSelection();
  if(!annotationField||!editor||busy||!selection?.rangeCount||selection.isCollapsed)return;
  const range=selection.getRangeAt(0);
  if(!editor.contains(range.startContainer)||!editor.contains(range.endContainer))return;
  const s=openSession(),mine=inputAnswer(s);if(!s.flow||!mine||mine.id!==editor.dataset.answerId)return;
  const prefix=range.cloneRange();prefix.selectNodeContents(editor);prefix.setEnd(range.startContainer,range.startOffset);
  let start=prefix.toString().length,end=start+range.toString().length;
  if(start===end)return;
  try{
    applyAnnotationSpans(editor,s,mine,selectSpan(mine.raw,annotationSpans(s,mine),annotationField,start,end));selection.removeAllRanges();
  }catch(error){toast(error.message,true);}
}
document.addEventListener('input',saveDraft);
document.addEventListener('pointerdown',e=>{
  const editor=e.target.closest('#source-editor');if(!annotationField||!editor||e.button!==0||busy)return;
  const s=openSession(),mine=inputAnswer(s);if(!s.flow||!mine)return;
  e.preventDefault();editor.focus({preventScroll:true});window.getSelection()?.removeAllRanges();
  const preview=document.createElementNS('http://www.w3.org/2000/svg','svg');preview.classList.add('brush-preview');preview.dataset.field=annotationField;preview.setAttribute('aria-hidden','true');
  annotationStroke={editor,pointerId:e.pointerId,field:annotationField,glyphs:sourceGlyphs(editor,mine.raw),before:annotationSpans(s,mine),hits:new Set(),erase:null,last:{x:e.clientX,y:e.clientY},preview};
  editor.append(preview);editor.setPointerCapture(e.pointerId);brushMove(e);
});
document.addEventListener('pointermove',e=>{if(annotationStroke){const points=e.getCoalescedEvents?.();for(const point of points?.length?points:[e])brushMove(point);}});
document.addEventListener('pointerup',e=>brushEnd(e));
document.addEventListener('pointercancel',e=>brushEnd(e,true));
document.addEventListener('lostpointercapture',e=>brushEnd(e,true));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(annotationStroke)brushEnd({pointerId:annotationStroke.pointerId},true);const menu=document.querySelector('.agenda-management[open]');if(menu){menu.open=false;menu.querySelector('summary').focus();}}});
document.addEventListener('keyup',e=>{if(e.key==='Shift'||e.shiftKey)annotateSelection();});
document.addEventListener('change',async e=>{
  if(e.target.id==='agenda-evidence-files'){
    const files=[...e.target.files],s=openSession();if(!files.length)return;
    if(files.length>30){e.target.value='';toast('파일은 한 번에 30개까지 추가해 주세요.',true);return;}
    busy=true;let errorMessage='';
    try{
      for(const file of files){const stored=prepareAttachment(file);await storeEvidenceFile(stored);room=await request('evidence',{sessionId:s.id,description:'',sources:[{id:crypto.randomUUID(),type:'file',file:attachment(stored)}],targetIds:s.targetIds||[s.targetId]});writeLocal(evidenceKey(s),room.nodes.at(-1).id);}
    }catch(error){errorMessage=error.message;}
    finally{busy=false;dirty=false;render();toast(errorMessage||'파일마다 별도 근거 초안을 만들었습니다. 각각 설명을 적어 주세요.',!!errorMessage);}return;
  }
  if(e.target.id==='evidence-files'){
    const form=e.target.closest('form'),files=[...e.target.files];if(!files.length)return;
    e.target.disabled=true;busy=true;
    try{
      const list=form.querySelector('#evidence-source-list');
      if(list.children.length||files.length>1)throw new Error('다른 근거는 안건에서 별도로 추가해 주세요.');
      for(const file of files){const stored=prepareAttachment(file);await storeEvidenceFile(stored);list.insertAdjacentHTML('beforeend',evidenceSourceRow({id:crypto.randomUUID(),type:'file',file:attachment(stored)},list.children.length));if(!await saveEvidence(form))break;}
    }catch(error){form.querySelector('.form-error').textContent=error.message;}
    finally{busy=false;e.target.disabled=false;e.target.value='';}return;
  }
  if(e.target.closest('#evidence-form')){await saveEvidence(e.target.closest('form'));return;}
  if(e.target.id==='evidence-relation')saveDraft(e);
  if(e.target.id==='node-type'){if(e.target.value==='evidence'){const targets=[...dialog.querySelectorAll('[name=targetIds]:checked')].map(el=>el.value);dialog.close();await openEvidence(null,targets);}else parentOptions(e.target.value);}
  if(e.target.id==='agenda-picker'){if(!chooseAgenda(e.target.value))e.target.value=selectedAgendaId;}
  if(e.target.id==='answer-picker'){
    const s=openSession();if(dirty&&!storageAvailable){toast('작성 내용을 먼저 저장해 주세요.',true);e.target.value=inputAnswer(s)?.id||'new';return;}
    writeLocal(inputKey(s),e.target.value);annotationField=null;dirty=false;render();
  }
  if(e.target.id==='review-picker'){
    if(busy){e.target.value=selectedAnswer;return;}
    busy=true;try{if(!await saveCurrentReview()){e.target.value=selectedAnswer;return;}selectedAnswer=e.target.value;render();}catch(error){toast(error.message,true);e.target.value=selectedAnswer;}finally{busy=false;}
  }
  if(e.target.id==='review-status'){
    document.getElementById('problem-definition').hidden=e.target.value==='exclude';

  }
});
document.addEventListener('submit', async e => {
  if(e.target.id==='evidence-form'){e.preventDefault();if(busy)return;if(await saveEvidence(e.target,true)){render();toast('근거 작성을 마쳤습니다.');}return;}
  const form = e.target; if (!['answer-form','candidate-form','node-form','fields-form','review-form'].includes(form.id)) return;
  e.preventDefault(); if (busy) return;
  const formData = new FormData(form);
  const fields = Object.fromEntries(formData);
  const button = e.submitter||form.querySelector('button[type="submit"]')||document.querySelector(`button[form="${form.id}"]`);
  if(warnIncomplete(form,button))return;
  const buttonText=button.textContent;
  busy = true; button.disabled = true;
  if (form.id==='answer-form') button.textContent='내용 점검 중…';
  try {
    if(form.id==='answer-form') {
      const s=openSession();
      if(!fields.raw.trim()&&!document.getElementById('evidence-attachment')?.value){await skipEmptyAgenda(s);return;}
      await saveSource(s,fields.raw);render();document.querySelector('.guided-layout')?.scrollIntoView({block:'start'});
    }else if(form.id==='candidate-form'||form.id==='fields-form') {
      await saveCandidate(openSession(),form,fields);dirty=false;render();document.querySelector('.navigator-footer')?.scrollIntoView({block:'nearest'});toast('지금 내용을 저장했습니다. 빈 항목은 나중에 보완할 수 있습니다.');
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
  const menu=document.querySelector('.agenda-management[open]');if(menu&&!menu.contains(e.target))menu.open=false;
  const button = e.target.closest('button[data-action]'); if (!button || button.disabled || busy) return;
  const { action, id, key } = button.dataset;
  const collection=document.querySelector('#evidence-form');
  if(collection&&dirty&&!await saveEvidence(collection))return;
  if(action==='add-evidence-source'||action==='remove-evidence-source'){
    const list=collection.querySelector('#evidence-source-list');
    if(action==='add-evidence-source'){
      if(list.children.length){toast('다른 근거는 안건에서 별도로 추가해 주세요.',true);return;}
      const type=button.dataset.type,source={id:crypto.randomUUID(),type,...(type==='url'?{url:''}:{text:'',reference:''})};list.insertAdjacentHTML('beforeend',evidenceSourceRow(source,list.children.length));list.lastElementChild.querySelector('input,textarea').focus();
    }else collection.querySelectorAll('[data-source-id]').forEach(el=>{if(el.dataset.sourceId===id)el.remove();});
    await saveEvidence(collection);return;
  }
  if(action==='open-evidence-agenda'){
    selectedAgendaId=id;tab='session';writeLocal(`teamflow.mock.agenda.${room.id}`,id);dirty=false;render();window.scrollTo(0,0);return;
  }
  if(action==='select-evidence'){
    const s=openSession();writeLocal(evidenceKey(s),id);dirty=false;render();document.getElementById('evidence-description')?.focus({preventScroll:true});return;
  }
  if(action==='new-agenda-evidence'){
    const s=openSession();busy=true;try{room=await request('evidence',{sessionId:s.id,description:'',sources:[],targetIds:s.targetIds||[s.targetId]});writeLocal(evidenceKey(s),room.nodes.at(-1).id);dirty=false;render();document.getElementById('evidence-description')?.focus({preventScroll:true});}catch(error){toast(error.message,true);}finally{busy=false;}return;
  }
  if(action==='finish-evidence-agenda'){
    const s=openSession();busy=true;try{room=await request(action,{sessionId:s.id});tab='session';dirty=false;render();window.scrollTo(0,0);toast('근거 안건을 마쳤습니다. 작성 중인 노드는 그대로 남습니다.');}catch(error){toast(error.message,true);}finally{busy=false;}return;
  }
  if(action==='delete-evidence'){
    try{room=await request(`evidence/${id}`,{},'DELETE');graphSelection=null;graphPanel=null;dirty=false;render();toast('작성 중인 근거를 삭제했습니다.');}catch(error){toast(error.message,true);}return;
  }
  if(action==='collect-evidence'){
    const session=room.sessions.find(s=>s.id===id),drafts=[];
    for(const answer of [...session.answers,null]){
      const draft=readLocal(draftKey(session,answer),null);if(!draft)continue;
      if(!answer&&!draft.raw?.trim()&&!draft.attachment&&!draft.sourceFile)continue;
      const candidate={...answer?.candidate,...draft},file=Object.hasOwn(draft,'attachment')?draft.attachment:answer?.attachment;
      drafts.push({answerId:answer?.id,raw:draft.raw||'',description:candidate.title??draft.raw??answer?.raw??'',detail:candidate.detail,reason:candidate.reason,sources:evidenceSources({...candidate,attachment:file}),relation:candidate.relation});
    }
    busy=true;try{room=await request('collect-evidence',{sessionId:id,drafts});tab='session';selectedAgendaId=id;render();toast('기존 답변과 첨부를 안건의 근거 초안으로 이어왔습니다.');}catch(error){toast(error.message,true);}finally{busy=false;}return;
  }
  if(dirty&&(document.querySelector('#review-form')||!storageAvailable)&&['tab','browse-agendas','home','open-room','open-agenda','new-problem','archive-agenda','restore-agenda','start-session','defer-agenda','resume-agenda','new-answer'].includes(action)){toast('작성 중인 내용을 먼저 저장해 주세요.',true);return;}
  if(dirty&&!storageAvailable&&['plan-rec','close-meeting'].includes(action)){toast('작성 중인 내용을 먼저 저장해 주세요.',true);return;}
  if(action==='download-attachment'){
    try{const file=await getEvidenceFile(id),url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}catch(error){toast(error.message,true);}return;
  }
  if(action==='browse-agendas'){tab='map';graphProject=room.id;mapMode='graph';graphScope='all';showGaps=true;graphPanel='gaps';graphSelection=null;graphView=null;render();window.scrollTo(0,0);return;}
  if(action==='open-agenda'){chooseAgenda(id);return;}
  if(action==='annotation-pen'){
    annotationField=annotationField===button.dataset.field?null:button.dataset.field;
    document.querySelectorAll('.annotation-pen').forEach(el=>{const active=el.dataset.field===annotationField;el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active));});
    document.querySelectorAll('[data-field-section]').forEach(el=>el.classList.toggle('is-active',el.dataset.fieldSection===annotationField));
    document.getElementById('source-editor').classList.toggle('pen-active',!!annotationField);
    document.getElementById('source-editor').dataset.annotationField=annotationField||'';
    document.getElementById('annotation-help').textContent=annotationField?FIELD_LABELS[annotationField]+'에 해당하는 원문을 선택하세요. 같은 범위를 다시 선택하면 해제됩니다.':'빠진 항목은 나중에 보완해도 됩니다.';return;
  }
  if(action==='new-answer'){
    const s=openSession();if(!inputAnswer(s)&&readLocal(draftKey(s),null)?.raw?.trim()){toast('작성 중인 원문에서 먼저 다음을 눌러 주세요.',true);return;}
    writeLocal(inputKey(s),'new');annotationField=null;dirty=false;render();document.getElementById('raw-answer')?.focus();return;
  }
  if(action==='edit-source'){
    const s=openSession();writeLocal(draftKey(s),{...readLocal(draftKey(s),{}),raw:inputAnswer(s).raw,editing:true});annotationField=null;render();return;
  }
  if(action==='map-mode'){mapMode=button.dataset.mode;graphPanel=null;graphSelection=null;graphView=null;render();return;}
  if(action==='source-tab'||action==='trace-node'){tab='map';graphProject=room.id;selectedSourceId=id;mapMode='sources';graphSelection=null;graphPanel=null;graphView=null;render();return;}
  if(action==='show-gaps'){showGaps=!showGaps;graphPanel=showGaps?'gaps':null;graphSelection=null;graphView=null;render();return;}
  if(action==='select-gap'){graphSelection=id;graphPanel='gaps';render();return;}
  if(action==='view-node'||action==='focus-rec-map'){const target=action==='view-node'?id:room.recommendations.find(r=>r.key===key)?.targetId;tab='map';graphProject=room.id;mapMode='graph';graphScope='all';showGaps=action==='focus-rec-map';graphSelection=target;graphPanel='node';graphView=null;render();window.scrollTo(0,0);return;}

  if(action==='graph-align'){busy=true;try{room=await request('positions',{positions:Object.fromEntries(graphData.nodes.filter(n=>!n.temporary).map(n=>[n.id,null]))});graphView=null;render();mountGraph(true);toast('현재 보이는 노드를 좌→우로 정렬했습니다.');}catch(error){toast(error.message,true);}finally{busy=false;}return;}
  if(action==='new-demo'||action==='example-map'){
    if(dirty){toast('작성 중인 내용을 먼저 저장해 주세요.',true);return;}
    busy=true;try{adopt(await request('projects',{example:action==='example-map'}));}catch(error){toast(error.message,true);}finally{busy=false;}return;
  }
  if(action==='sample-experience'){const input=document.querySelector('#raw-answer');input.value=DEMO_EXPERIENCE;input.dispatchEvent(new Event('input',{bubbles:true}));return;}
  if (action === 'tab') { if (dirty && document.querySelector('#review-form')) { toast('작성 중인 검토 결과를 먼저 저장해 주세요.',true); return; } tab = button.dataset.tab; dirty = false; render(); window.scrollTo(0, 0); return; }
  if (action === 'home') { if (dirty && document.querySelector('#review-form')) { toast('작성 중인 검토 결과를 먼저 저장해 주세요.',true); return; } room = null; history.replaceState(null, '', '?demo=1'); entry(); return; }
  if (action === 'open-room') return openRoom(id);
  if(action==='select-node'){if(graphData&&!graphData.nodes.some(n=>n.id===id)){mapMode='graph';graphScope='all';graphView=null;}graphSelection=id;graphPanel='node';render();[...document.querySelectorAll('.graph-node')].find(n=>n.dataset.nodeId===id)?.focus({preventScroll:true});return;}
  if(action==='graph-close-panel'){graphPanel=null;graphSelection=null;render();return;}
  if(action==='graph-zoom-in'||action==='graph-zoom-out'){zoomGraph(action==='graph-zoom-in'?1.2:1/1.2);return;}
  if(action==='graph-zoom-reset'){if(graphView)zoomGraph(1/graphView.zoom);return;}
  if(action==='graph-fit'){graphView=null;mountGraph(true);return;}
  if (action === 'edit-node' || action === 'add-node') return nodeDialog(id);
  if(action==='plan-evidence'){
    busy=true;try{room=await request('sessions',{type:'evidence',targetId:id});render();toast('근거 모으기를 회의 안건으로 지정했습니다.');}catch(error){toast(error.message,true);}finally{busy=false;}return;
  }
  if(action==='add-element')return nodeDialog(null,button.dataset.type,id);

  if (action === 'close-dialog') return dialog.close();
  busy = true;
  try {
    if (action === 'publish') {
      const current=openSession();if(!await prepareToProceed(current,button))return;
      room=await request('publish',{sessionId:current.id,revision:room.revision});selectedAgendaId=current.id;
      if(room.sessions.find(s=>s.id===current.id)?.stage==='review')selectedAgendaId=current.id;
      writeLocal(`teamflow.mock.agenda.${room.id}`,selectedAgendaId);if(current.flow)tab='session';else showPublishedGraph(current.id);dirty=false;render();window.scrollTo(0,0);toast(current.flow?'지금 문제를 살펴보세요. 아직 확정하지 않아도 됩니다.':room.meetings.find(m=>m.id===current.meetingId)?.status==='published'?'모든 안건을 마쳐 세션을 종료했습니다. 맵에 결과를 연결했습니다.':'지금 의견을 맵에 연결했습니다.');
    } else if(action==='review-candidate'){if(!await saveCurrentReview(button))return;selectedAnswer=id;render();}
    else if (action === 'finalize' || action === 'back-review') { const s=openSession();if(action==='finalize'&&!(s.flow?await saveCurrentReview(button):await prepareToProceed(s,button)))return;await update(action,{sessionId:s.id,revision:room.revision}); window.scrollTo(0,0); }
    else if (action === 'finish') {
      if(!await saveCurrentReview(button))return;
      const {id:sessionId,meetingId}=openSession();room=await request('finish',{sessionId,revision:room.revision});selectedAgendaId=sessionId;writeLocal(`teamflow.mock.agenda.${room.id}`,selectedAgendaId);showPublishedGraph(sessionId);dirty=false;render();window.scrollTo(0,0);toast(room.meetings.find(m=>m.id===meetingId)?.status==='published'?'모든 안건을 마쳐 세션을 종료했습니다.':tab==='map'?'지금 내용을 맵에 연결했습니다.':'모든 후보를 제외했습니다. 다른 안건을 이어갈 수 있습니다.');
    } else if(action==='start-session') {
      room=await request(action,{meetingId:preparingMeeting().id});selectedAgendaId=room.sessions.find(s=>s.meetingId===activeMeeting().id&&s.status==='open'&&!s.archivedAt)?.id;writeLocal(`teamflow.mock.agenda.${room.id}`,selectedAgendaId);dirty=false;render();window.scrollTo(0,0);
    } else if(action==='defer-agenda'||action==='resume-agenda'){
      room=await request(action,{sessionId:id});if(action==='defer-agenda')selectedAgendaId=null;dirty=false;annotationField=null;render();toast(action==='defer-agenda'?'안건을 보류했습니다. 작성 내용은 보관됩니다.':'다음 회의 안건으로 지정했습니다.');
    } else if(action==='archive-agenda'||action==='restore-agenda') {
      room=await request(action,{sessionId:id});
      if(selectedAgendaId===id&&action==='archive-agenda')selectedAgendaId=null;
      writeLocal(`teamflow.mock.agenda.${room.id}`,selectedAgendaId);selectedAnswer=null;dirty=false;render();
      toast(action==='archive-agenda'?'안건을 제외했습니다. 제외한 안건에서 복구할 수 있습니다.':'안건과 작성 내용을 복구했습니다.');
    } else if (action === 'close-meeting') {
      if(dirty&&document.querySelector('#review-form')&&!await saveCurrentReview(button))return;
      room=await request('close-meeting',{meetingId:activeMeeting().id,carry:true});selectedAgendaId=null;dirty=false;render();window.scrollTo(0,0);toast('세션을 마쳤습니다. 미완료 안건과 초안은 보관했습니다.');
    } else if (action === 'plan-rec' || action === 'new-problem') {
      if(dirty&&document.querySelector('#review-form')&&!await saveCurrentReview(button))return;
      const rec=room.recommendations.find(r=>r.key===key);
      if(action==='plan-rec'&&!rec)throw new Error('현재 추천 안건을 선택해 주세요.');
      const current=activeMeeting();room=await request('sessions',{type:rec?.type||'problem',targetId:rec?.targetId||null,key:rec?.key});
      if(action==='new-problem'&&current){selectedAgendaId=room.sessions.at(-1).id;annotationField=null;selectedAnswer=null;writeLocal(`teamflow.mock.agenda.${room.id}`,selectedAgendaId);}
      dirty=false;render();toast(action==='plan-rec'?'다음 회의 안건으로 지정했습니다.':'문제 찾기 안건을 추가했습니다.');
    } else if (action === 'defer' || action === 'restore') await update('defer', { key, deferred: action === 'defer', revision: room.revision });
    else if (action === 'retry-summary') {
      const s=openSession(),a=inputAnswer(s);if(pendingDraft(s))throw new Error('작성 중인 내용을 먼저 저장해 주세요.');
      room=await request('summarize',{sessionId:s.id,answerId:a.id});const saved=room.sessions.find(x=>x.id===s.id).answers.find(x=>x.id===a.id);
      writeLocal(draftKey(s,saved),{raw:saved.raw,fields:saved.candidate.fields,spans:saved.candidate.analysis.spans,answerVersion:saved.version});dirty=false;render();
    }
    else if (action === 'manual-summary') {
      const s = openSession(), mine = s.answers.find(a => a.memberId === room.me.id);
      mine.candidate = { title: mine.raw, detail: mine.raw, method: 'manual', confirmed: false }; render();
    }
  } catch (error) { toast(error.message, true); if (error.status === 409) { try { room = await request(); render(); } catch {} } }
  finally { busy = false; }
});
window.addEventListener('beforeunload', e => { if (dirty && (!storageAvailable||document.querySelector('#review-form'))) { e.preventDefault(); e.returnValue = ''; } });
if(new URLSearchParams(location.search).get('flow')==='differentiation')mountDifferentiation({app,icon,esc,diagram:recommendationDiagram});
else if(currentId) await openRoom(currentId);
else if(new URLSearchParams(location.search).has('demo'))entry();
else mountWorkspace({app,icon,esc});
