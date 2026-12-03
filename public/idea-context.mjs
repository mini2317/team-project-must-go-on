import {renderMarkdown} from './markdown-preview.mjs';
import {renderMaterials} from './preparation-form.mjs';
import {VALIDITY_ROLES,IMPLEMENTATION_ROLES,isValidityJudgment,isReviewable,judgmentStatus,JUDGMENT_STATUS,owners} from '../functions/project-schema.mjs';
import {NODE_TYPES,nodeTitle} from '../functions/project-types.mjs';

// The idea tab's two working views (2026-11-21, user: "타당성은 표처럼 있고 뭐가 맞는지 체크체크로 확인하는 것이고 구현은 트리같은
// 뷰가 되어야", "AI가 올린 건 논의 탭으로"): 타당성 is a checklist table of the team's judgments, 구현 is a tree from each 해결법
// to the features, mechanisms, technology and constraints the team has chosen. Neither
// view lists AI proposals for the team any more: those wait in the 논의 tab.
const role=n=>n?.span?.label||n?.role;
const content=n=>typeof n?.content==='string'&&n.content.trim()&&!n.temporary&&!n.removed&&!['memo','question','draft','future-discussion'].includes(n.kind);
const title=n=>nodeTitle(n.content)||n.label;
// 접은 상태 (2026-12-03, user: "접었던 게 탭 전환만 해도 풀려버림"): what someone folded or opened stays that way while the page is
// open, in both views. The workspace records each toggle (rememberFold).
const folds=new Map();
export const rememberFold=(key,open)=>{if(key)folds.set(key,!!open);};
const folded=(key,open=true)=>!(folds.get(key)??open);
// A judgment's reason and materials fold the same way in the table and in the tree (2026-12-03, user: "혼자 확인한 결정에 달린
// 자료들도 그냥 다른 것들처럼 접을 수 있으면", "AI가 올린 자료들도 마찬가지로").
function evidenceFold(n,sources,ui){
  // 정한 이유와 자료는 따로 접는다 (2026-12-03, user: "정한 이유랑 자료는 따로따로 접고 펼 수 있게 해라").
  const {t,esc,icon,markdown}=ui,against=sources.filter(s=>s.against).length,caret=`<span class="idea-fold-caret" aria-hidden="true">${icon('down')}</span>`;
  const fold=(key,summary,body)=>`<details class="idea-evidence" data-fold="${esc(key)}"${folded(key)?'':' open'}><summary>${caret}${summary}</summary>${body}</details>`;
  return (sources.length?fold(`evidence:${n.id}`,`<span class="idea-ev is-materials">${icon('evidence')}<span>${esc(t('자료'))}</span><span class="idea-related-count">${sources.length}</span></span>${against?`<span class="idea-ev is-against">${icon('warning')}${esc(t('반박/한계 {n}',{n:against}))}</span>`:''}`,
    `<div class="idea-evidence-list">${sources.map(s=>evidenceBody(s,ui)).join('')}</div>`):'')
   +(n.reason?fold(`reason:${n.id}`,`<span class="idea-ev">${icon('quote')}${esc(t('정한 이유'))}</span>`,`<article class="markdown-body idea-reason">${(markdown||renderMarkdown)(n.reason)}</article>`):'');
}
export const kindLabel=r=>NODE_TYPES.nodes[r]?.label||'결정';
const openTalks=(map,id)=>[...Object.values(map?.rebuttals||{}).filter(q=>q.outcome==='discuss'&&q.nodeId===id),...Object.values(map?.questions||{}).filter(q=>q.status==='open'&&(q.nodeId||q.targetId)===id),
  ...Object.values(map?.checks||{}).filter(c=>c.outcome==='open'&&c.nodeId===id)];

// Linear-style status marks (D209), drawn the same in both views: a dashed ring (not started), a dashed ring with a dot (to
// review), a half-filled ring (in progress), a filled check (done or confirmed), a merge mark, a crossed ring (excluded).
export function statusMark(state){
  const ring='<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.6"/>',check='<circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M5 8.2 7 10.2 11 5.9" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>';
  const body={todo:'<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.4 2.2"/>',
    pending:'<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.4 2.2"/><circle cx="8" cy="8" r="2" fill="currentColor"/>',
    progress:ring+'<path d="M8 4a4 4 0 0 1 0 8z" fill="currentColor"/>',done:check,confirmed:check,
    merged:'<circle cx="8" cy="8" r="7" fill="currentColor"/><circle cx="5.8" cy="5" r="1.2" fill="#fff"/><circle cx="5.8" cy="11" r="1.2" fill="#fff"/><circle cx="10.4" cy="8" r="1.2" fill="#fff"/><path d="M5.8 6.2v3.6M5.8 6.6c0 1.2 1.2 1.4 3.4 1.4" fill="none" stroke="#fff" stroke-width="1.2"/>',
    excluded:ring+'<path d="M5.6 5.6 10.4 10.4M10.4 5.6 5.6 10.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'}[state]||ring;
  return `<svg class="status-mark is-${state}" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${body}</svg>`;
}
// 채택, 제외, 검토 필요 (2026-11-27, user: "채택 / 제외 / 검토 필요로 3단계로 토글", "완전 삭제는 그냥 "X"로 굵게 해서 만들어 ...으로
// 해놓고 이상하게 하지 말고"): one three-way toggle for every judgment (map.judgment), and a bold X beside it that takes the
// judgment off the map (map.remove, asked once). A judgment a meeting left out shows its mark only: the meeting decides it again.
export const JUDGMENT_STATES=['confirmed','excluded','pending'];
const REMOVE_MARK='<svg class="judgment-x" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 3.5 12.5 12.5M12.5 3.5 3.5 12.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
// 출처 (2026-11-28, user: "어디서 나온 말인지 원문 추적할 수 있도록 X버튼 옆에 링크 버튼"): opens the meeting it came from and the AI work on it.
const SOURCE_MARK='<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M6.5 9.5 9.5 6.5M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
// toggle:false (팀 규칙, which has no status) leaves the X alone; before: what goes ahead of it (a 채택 button on a review card).
export function judgmentControls(n,status,{t,esc,editable=true,toggle=true,before='',review=false}){
  const name=nodeTitle(n.content)||n.label||t('결정');
  if(!editable)return toggle?`<span class="idea-state is-${status}">${statusMark(status)}${esc(t(JUDGMENT_STATUS[status]))}</span>`:'';
  const states=review?['confirmed','excluded']:JUDGMENT_STATES;
  return `<div class="judgment-controls">${before}${toggle?`<div class="judgment-toggle" role="group" aria-label="${esc(t('{title} 결정 상태',{title:name}))}">${states.map(key=>`<button type="button" class="is-${key}" aria-pressed="${!review&&status===key}" data-workspace-action="${review?'context-review':'map-judgment'}" data-id="${esc(n.id)}" ${review?`data-choice="${key==='confirmed'?'confirm':'exclude'}"`:`data-status="${key}"`}>${esc(t(JUDGMENT_STATUS[key]))}</button>`).join('')}</div>`:''}<button type="button" class="judgment-source" data-workspace-action="judgment-source" data-id="${esc(n.id)}" aria-label="${esc(t('{title} 출처',{title:name}))}" title="${esc(t('출처'))}">${SOURCE_MARK}</button><button type="button" class="judgment-remove" data-workspace-action="map-remove" data-id="${esc(n.id)}" aria-label="${esc(t('{title} 지우기',{title:name}))}" title="${esc(t('지우기'))}">${REMOVE_MARK}</button></div>`;
}
const decidedOut=n=>n.rejectedPreview||['rejected','alternative'].includes(n.decision?.status);
const kindChip=(r,icon)=>`<span class="neighbor-symbol idea-kind role-${r}" aria-hidden="true">${icon(NODE_TYPES.nodes[r]?.icon||'problem')}</span>`;
const addMaterialButton=(n,editable,{t,esc,icon})=>editable?`<button type="button" class="idea-add-material" data-workspace-action="source-create" data-id="${esc(n.id)}">${icon('plus')}<span>${esc(t('자료 추가'))}</span></button>`:'';

// ── 타당성: a checklist table ────────────────────────────────────────────────────────────────────────────────────────────
// Sources a judgment rests on, each for or against it (D195: 뒷받침 / 반박·한계).
function sourcesOf(n,graph,nodes){
  const attached=graph.edges.filter(e=>!e.memo&&!e.alt&&e.to===n.id).map(e=>nodes.get(e.from)).filter(s=>role(s)==='evidence'&&s.material&&!s.rejectedPreview);
  return [...(n.evidence||[]),...attached.map(s=>({material:s.material,usage:s.usage||s.material.usage||(!s.material.text?s.content:'')}))].map(e=>{const kind=e.material?.category?.kind||'';return {text:e.usage||e.material?.text||'',material:e.material,sourceId:e.material?.sourceId||e.material?.id||e.sourceId||e.id,kind,against:kind==='limitation'};});
}
function evidenceBody(s,{t,esc,icon}){
  const usage=s.material&&s.text&&s.text!==s.material.text?s.text:'',material=s.material;
  const tone=s.against?' is-against':s.kind==='support'?' is-support':'';
  const heading=s.against?'반박/한계':s.kind==='support'?'뒷받침':'자료';
  return `<article class="idea-evidence-card${tone}"><header class="idea-evidence-heading"><span class="idea-ev${tone}">${icon(s.against?'warning':'evidence')}${esc(t(heading))}</span>${s.sourceId?`<button type="button" class="text idea-evidence-open" data-workspace-action="open-material" data-id="${esc(s.sourceId)}">${esc(t('자료 열기'))}${icon('next')}</button>`:''}</header>
    ${material?.title?`<strong class="idea-evidence-title">${esc(material.title)}</strong>`:''}${usage?`<article class="markdown-body material-usage">${renderMarkdown(usage)}</article>`:''}${material?renderMaterials(material,{t,esc,icon}):`<article class="markdown-body">${renderMarkdown(s.text||t('관련 자료'))}</article>`}</article>`;
}
// 상태와 종류 거르기: the same bar over 타당성 and 구현 (2026-11-28, user: "구현쪽도 타당성쪽처럼 필터가 있어야 할 듯").
function filterBar(counts,filter,kinds,kindFilter,{t,esc,icon}){
  if(!counts.all)return '';
  const segment=(key,label,state)=>`<button type="button" aria-pressed="${filter===key}" data-workspace-action="validity-filter" data-id="${key}">${state?statusMark(state):icon('checklist')}<span>${esc(t(label))}</span><span class="idea-count">${counts[key]}</span></button>`;
  return `<div class="idea-filter-bar"><div class="ai-segments idea-segments" role="group" aria-label="${esc(t('결정 상태'))}">${segment('all','전체')}${segment('pending','검토 필요','pending')}${segment('confirmed','채택','confirmed')}${segment('excluded','제외','excluded')}</div>${kinds.length>1?`<label class="idea-kind-filter"><span>${esc(t('종류'))}</span><select data-validity-kind><option value="all">${esc(t('모든 종류'))}</option>${kinds.map(key=>`<option value="${key}"${key===kindFilter?' selected':''}>${esc(t(kindLabel(key)))}</option>`).join('')}</select></label>`:''}</div>`;
}
export function renderValidityTable(graph,opening,filter,ui){
  const {t,esc,icon,markdown,nodeButton,kindFilter='all'}=ui,saved=opening.map?.judgments||{},nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  const statusOf=n=>judgmentStatus(n,saved[n.id]);
  // Old rejected meeting candidates belong to the record, not the current context or its status counts.
  const judgments=graph.nodes.filter(n=>isValidityJudgment(n)&&!decidedOut(n)).sort((a,b)=>VALIDITY_ROLES.indexOf(role(a))-VALIDITY_ROLES.indexOf(role(b)));
  const counts={all:judgments.length,pending:0,confirmed:0,excluded:0};
  const kinds=[...new Set(judgments.map(role))],matching=judgments.filter(n=>!kinds.includes(kindFilter)||role(n)===kindFilter);
  counts.all=matching.length;
  for(const n of matching)counts[statusOf(n)]++;
  const row=n=>{
    const status=statusOf(n),editable=!decidedOut(n)&&ui.canReview(n);
    const sources=sourcesOf(n,graph,nodes);
    const relations=[...new Map(graph.edges.filter(e=>!e.memo&&!e.alt&&(e.to===n.id||e.from===n.id)).map(e=>nodes.get(e.to===n.id?e.from:e.to))
      .filter(o=>o&&isValidityJudgment(o)&&!decidedOut(o)&&statusOf(o)!=='excluded').map(o=>[o.id,o])).values()];
    const talks=openTalks(opening.map,n.id).length;
    const evidence=evidenceFold(n,sources,ui);
    const meta=[evidence,relations.length?`<details class="idea-related" data-fold="related:${esc(n.id)}"${folded(`related:${n.id}`,false)?'':' open'}><summary class="idea-related-label"><span class="idea-fold-caret" aria-hidden="true">${icon('down')}</span>${icon('link')}<span>${esc(t('연결된 결정'))}</span><span class="idea-related-count">${relations.length}</span></summary><ul class="idea-related-links">${relations.map(o=>`<li data-related-decision="${esc(o.id)}"><span class="idea-related-kind">${kindChip(role(o),icon)}${esc(t(kindLabel(role(o))))}</span>${nodeButton(o,title(o))}</li>`).join('')}</ul></details>`:'',
      talks?`<button type="button" class="idea-talk" data-workspace-action="project-tab" data-tab="sessions">${icon('session')}${esc(t('논의 중 {n}',{n:talks}))}</button>`:'',addMaterialButton(n,editable,ui)].filter(Boolean).join('');
    const control=`<div class="idea-row-controls">${judgmentControls(n,status,{t,esc,editable})}</div>`;
    return `<tr class="is-${status}${n.personal?' is-person':''}" data-judgment-row="${esc(n.id)}"><td class="idea-judgment-cell">
      <div class="idea-judgment-text">${n.personal?ui.personMark?.(n)||'':''}${editable?`<textarea data-inline-judgment="${esc(n.id)}" maxlength="4000" aria-label="${esc(t('결정 내용'))}" hidden>${esc(n.content||'')}</textarea>`:`<article class="markdown-body">${markdown(n.content)}</article>`}</div>
      ${meta?`<div class="idea-meta">${meta}</div>`:''}</td>
      <td class="idea-state-cell">${control}</td></tr>`;
  };
  const shown=matching.filter(n=>filter==='all'||statusOf(n)===filter),groups=[];
  for(const n of shown){const r=role(n),last=groups.at(-1);if(last?.role===r)last.rows.push(n);else groups.push({role:r,rows:[n]});}
  const body=groups.map(g=>{const all=judgments.filter(n=>role(n)===g.role);
    return `<tbody><tr class="idea-group"><th colspan="2" scope="rowgroup"><span class="idea-group-name">${kindChip(g.role,icon)}<span>${esc(t(kindLabel(g.role)))}</span></span></th></tr>${g.rows.map(row).join('')}</tbody>`;}).join('');
  // No heading, intro or 채택 count (2026-11-28, user: "타당성 판단, … 4/4 채택 다 빼라.. 구현쪽도 마찬가지고").
  return `<section class="idea-validity">
    ${filterBar(counts,filter,kinds,kindFilter,ui)}
    ${shown.length?`<div class="idea-table-wrap idea-panel"><table aria-label="${esc(t('프로젝트 결정'))}"><colgroup><col><col class="idea-col-state"></colgroup>${body}</table></div>`:
      `<div class="idea-context-empty${counts.all?' idea-panel':''}"><p>${esc(t(counts.all?'이 상태의 결정이 없어요.':'아직 팀이 기록한 프로젝트 결정이 없어요.'))}</p>${counts.all?'':`<button type="button" class="text" data-workspace-action="project-tab" data-tab="sessions">${esc(t('논의에서 시작하기'))} ${icon('next')}</button>`}</div>`}</section>`;
}

// Implementation is the team's design context. Work records never create nodes or completion states here.
const CONTEXT_ROLES=[...IMPLEMENTATION_ROLES,'rule'];
export function implementationTree(graph){
  const kept=graph.nodes.filter(n=>content(n)&&!n.rejectedPreview&&!['rejected','alternative'].includes(n.decision?.status)),own=owners({...graph,nodes:kept});
  const impl=kept.filter(n=>CONTEXT_ROLES.includes(role(n))),ids=new Set(impl.map(n=>n.id)),parent=new Map();
  for(const e of graph.edges)if(!e.memo&&!e.alt&&!e.extra&&!e.future&&ids.has(e.from)&&ids.has(e.to)&&!parent.has(e.to)&&own.get(e.from)===own.get(e.to))parent.set(e.to,e.from);
  for(const [child] of [...parent]){const seen=new Set([child]);for(let x=parent.get(child);x;x=parent.get(x)){if(seen.has(x)){parent.delete(child);break;}seen.add(x);}}
  const sort=(a,b)=>CONTEXT_ROLES.indexOf(role(a))-CONTEXT_ROLES.indexOf(role(b))||(a.createdAt||0)-(b.createdAt||0);
  const item=n=>({node:n,children:impl.filter(c=>parent.get(c.id)===n.id).sort(sort).map(item)});
  const heads=kept.filter(n=>role(n)==='solution'&&own.get(n.id)===n.id),top=n=>!parent.has(n.id);
  return {solutions:heads.map(n=>({node:n,items:impl.filter(c=>own.get(c.id)===n.id&&top(c)).sort(sort).map(item)})),
    loose:impl.filter(n=>!heads.some(s=>own.get(n.id)===s.id)&&top(n)).sort(sort).map(item)};
}
export function renderImplementationTree(graph,opening,ui,filter='all'){
  const {t,esc,icon,nodeButton,kindFilter='all'}=ui,tree=implementationTree(graph),nodes=new Map(graph.nodes.map(n=>[n.id,n])),saved=opening.map?.judgments||{};
  const statusOf=n=>judgmentStatus(n,saved[n.id]),controls=n=>`<span class="impl-node-controls">${judgmentControls(n,statusOf(n),{t,esc,toggle:isReviewable(n),editable:!decidedOut(n)&&!!ui.canReview?.(n)})}</span>`;
  // Counts over every node in the tree; a filtered row keeps the rows above it so it stays under its 해결법.
  const all=[];const walk=i=>{all.push(i.node);i.children.forEach(walk);};tree.solutions.forEach(s=>{all.push(s.node);s.items.forEach(walk);});tree.loose.forEach(walk);
  const kinds=[...new Set(all.map(role))],counts={all:0,pending:0,confirmed:0,excluded:0};
  const kindOk=n=>!kinds.includes(kindFilter)||role(n)===kindFilter,match=n=>kindOk(n)&&(filter==='all'||statusOf(n)===filter);
  for(const n of all)if(kindOk(n)){counts.all++;counts[statusOf(n)]++;}
  const filtering=filter!=='all'||kinds.includes(kindFilter);
  const prune=i=>{const children=i.children.map(prune).filter(Boolean);return match(i.node)||children.length?{...i,children}:null;};
  const solutions=tree.solutions.map(s=>({...s,items:s.items.map(prune).filter(Boolean)})).filter(s=>!filtering||match(s.node)||s.items.length),loose=tree.loose.map(prune).filter(Boolean);
  const editable=n=>!decidedOut(n)&&!!ui.canReview?.(n);
  const row=i=>{const n=i.node,sources=sourcesOf(n,graph,nodes),fold=evidenceFold(n,sources,ui),questions=openTalks(opening.map,n.id),addMaterial=addMaterialButton(n,editable(n),ui);
    // 한 사람 동의 (D393): a judgment only the person whose AI sent it agreed to says so here too, where the team reads the tree.
    const person=n.personal?ui.personMark?.(n)||'':'';
    return `<li class="impl-node${n.personal?' is-person':''} is-${statusOf(n)}"><div class="impl-node-head" data-judgment-row="${esc(n.id)}">${kindChip(role(n),icon)}<span class="impl-node-text"><small>${esc(t(kindLabel(role(n))))}${person}</small>${ui.nodeText?ui.nodeText(n):nodeButton(n,n.content)}</span>${controls(n)}</div>
      ${fold?`<div class="impl-node-meta impl-node-fold">${fold}</div>`:''}
      ${role(n)==='rule'&&editable(n)&&tree.loose.some(item=>item.node.id===n.id)?`<div class="impl-node-meta"><label>${esc(t('해결법에 연결'))} <select data-rule-solution="${esc(n.id)}" aria-label="${esc(t('{title} 연결할 해결법',{title:nodeTitle(n.content)}))}"><option value="">${esc(t('해결법 선택'))}</option>${tree.solutions.filter(s=>statusOf(s.node)!=='excluded').map(s=>`<option value="${esc(s.node.id)}">${esc(nodeTitle(s.node.content))}</option>`).join('')}</select></label></div>`:''}
      ${addMaterial?`<div class="impl-node-meta">${addMaterial}</div>`:''}
      ${questions.length?`<div class="impl-context-questions">${questions.map(q=>`<p>${icon('question')}<span>${esc(q.question||q.text||'')}</span></p>`).join('')}<button type="button" class="text" data-workspace-action="project-tab" data-tab="sessions">${esc(t('논의 탭에서 정하기'))}</button></div>`:''}
      ${i.children.length?`<ul class="impl-branches">${i.children.map(row).join('')}</ul>`:''}</li>`;};
  const branch=(label,node,items,show=false)=>{const sources=sourcesOf(node,graph,nodes),addMaterial=addMaterialButton(node,editable(node),ui);
    return items.length||show?`<li class="impl-root"><header>${label}</header>${sources.length?`<div class="impl-node-meta impl-node-fold">${evidenceFold({...node,reason:''},sources,ui)}</div>`:''}${addMaterial?`<div class="impl-node-meta">${addMaterial}</div>`:''}<ul class="impl-branches">${items.map(row).join('')}</ul></li>`:'';};
  const rootLabel=node=>`<small class="impl-root-label">${esc(t(kindLabel('solution')))}${node.personal?ui.personMark?.(node)||'':''}</small>`;
  const roots=[...solutions.map(s=>branch(`${kindChip('solution',icon)}<div class="impl-root-text is-${statusOf(s.node)}" data-judgment-row="${esc(s.node.id)}">${rootLabel(s.node)}${ui.nodeText?ui.nodeText(s.node):nodeButton(s.node,s.node.content)}</div>${controls(s.node)}`,s.node,s.items,true)),...loose.map(i=>row(i))].filter(Boolean);
  return `<section class="idea-implementation">${filterBar(counts,filter,kinds,kindFilter,ui)}
    ${roots.length?`<div class="idea-panel"><ul class="impl-tree impl-context-tree">${roots.join('')}</ul></div>`:`<div class="idea-context-empty idea-panel"><p>${esc(t(filtering?'이 상태의 결정이 없어요.':'아직 구현에 관한 결정이 없어요.'))}</p></div>`}</section>`;
}
