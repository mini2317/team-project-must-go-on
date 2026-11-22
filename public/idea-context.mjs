import {VALIDITY_ROLES,IMPLEMENTATION_ROLES,isValidityJudgment,judgmentStatus,JUDGMENT_STATUS,owners} from '../functions/project-schema.mjs';
import {NODE_TYPES,nodeTitle} from '../functions/project-types.mjs';

// The idea tab's two working views (2026-11-21, user: "타당성은 표처럼 있고 뭐가 맞는지 체크체크로 확인하는 것이고 구현은 트리같은
// 뷰가 되어야", "AI가 올린 건 논의 탭으로"): 타당성 is a checklist table of the team's judgments, 구현 is a tree from each 해결법
// to what it is built from and the work on each, with who is on it and whether they said it is finished (구현 끝). Neither
// view lists AI proposals for the team any more: those wait in the 논의 tab.
const role=n=>n?.span?.label||n?.role;
const content=n=>typeof n?.content==='string'&&n.content.trim()&&!n.temporary&&!n.removed&&!['memo','question','draft','future-discussion'].includes(n.kind);
const recordsOf=opening=>(opening.work?.records||[]).filter(r=>!r.human&&!r.research);
const githubRef=(url,type)=>{
  const match=String(url||'').match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(issues|pull)\/(\d+)(?:[/?#]|$)/i);
  if(match?.[2].toLowerCase()!==type)return null;
  return {url:`https://github.com/${match[1]}/${type}/${match[3]}`,label:`${match[1]} #${match[3]}`};
};
const webUrl=url=>typeof url==='string'&&/^https?:\/\//i.test(url)&&URL.canParse(url);
const title=n=>nodeTitle(n.content)||n.label;
export const kindLabel=r=>NODE_TYPES.nodes[r]?.label||'판단';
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
const kindChip=(r,icon)=>`<span class="neighbor-symbol idea-kind role-${r}" aria-hidden="true">${icon(NODE_TYPES.nodes[r]?.icon||'problem')}</span>`;
const avatar=(m,esc)=>`<span class="idea-avatar" style="--peer:${esc(m.color||'#5f6b7f')}" title="${esc(m.name)}">${esc([...(m.name||'?')][0]||'?')}</span>`;

// ── 타당성: a checklist table ────────────────────────────────────────────────────────────────────────────────────────────
// Sources a judgment rests on, each for or against it (D195: 뒷받침 / 반박·한계).
function sourcesOf(n,graph,nodes){
  const attached=graph.edges.filter(e=>!e.memo&&!e.alt&&e.to===n.id).map(e=>nodes.get(e.from)).filter(s=>role(s)==='evidence'&&s.material&&!s.rejectedPreview);
  return [...(n.evidence||[]),...attached.map(s=>({material:s.material,usage:s.usage||s.content}))].map(e=>({text:e.usage||e.material?.text||'',against:e.material?.category?.kind==='limitation'}));
}
export function renderValidityTable(graph,opening,filter,ui){
  const {t,esc,icon,markdown,nodeButton,kindFilter='all'}=ui,saved=opening.map?.judgments||{},nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  const statusOf=n=>judgmentStatus(n,saved[n.id]);
  const judgments=graph.nodes.filter(isValidityJudgment).sort((a,b)=>VALIDITY_ROLES.indexOf(role(a))-VALIDITY_ROLES.indexOf(role(b)));
  const counts={all:judgments.length,pending:0,confirmed:0,excluded:0};
  const kinds=[...new Set(judgments.map(role))],matching=judgments.filter(n=>!kinds.includes(kindFilter)||role(n)===kindFilter);
  counts.all=matching.length;
  for(const n of matching)counts[statusOf(n)]++;
  const segment=(key,label,state)=>`<button type="button" aria-pressed="${filter===key}" data-workspace-action="validity-filter" data-id="${key}">${state?statusMark(state):icon('checklist')}<span>${esc(t(label))}</span><span class="idea-count">${counts[key]}</span></button>`;
  const row=n=>{
    const status=statusOf(n),editable=!n.rejectedPreview&&ui.canReview(n);
    const sources=sourcesOf(n,graph,nodes),support=sources.filter(s=>!s.against).length,against=sources.length-support;
    const relations=[...new Map(graph.edges.filter(e=>!e.memo&&!e.alt&&(e.to===n.id||e.from===n.id)).map(e=>nodes.get(e.to===n.id?e.from:e.to))
      .filter(o=>o&&isValidityJudgment(o)&&!o.rejectedPreview).map(o=>[o.id,o])).values()].slice(0,3);
    const talks=openTalks(opening.map,n.id).length;
    const evidence=sources.length||n.reason?`<details class="idea-evidence"><summary>${support?`<span class="idea-ev is-support">${icon('evidence')}${esc(t('뒷받침 {n}',{n:support}))}</span>`:''}${against?`<span class="idea-ev is-against">${icon('warning')}${esc(t('반박·한계 {n}',{n:against}))}</span>`:''}${n.reason?`<span class="idea-ev">${icon('quote')}${esc(t('정한 이유'))}</span>`:''}</summary>
      ${n.reason?`<article class="markdown-body idea-reason">${markdown(n.reason)}</article>`:''}${sources.length?`<ul>${sources.map(s=>`<li class="${s.against?'is-against':'is-support'}">${icon(s.against?'warning':'evidence')}<span>${esc(s.text||t('관련 자료'))}</span></li>`).join('')}</ul>`:''}</details>`:'';
    const meta=[evidence,relations.length?`<span class="idea-related">${icon('link')}${relations.map(o=>nodeButton(o,title(o))).join('')}</span>`:'',
      talks?`<button type="button" class="idea-talk" data-workspace-action="project-tab" data-tab="sessions">${icon('session')}${esc(t('논의 중 {n}',{n:talks}))}</button>`:''].filter(Boolean).join('');
    const name=t('{title} · {action}',{title:title(n),action:t('확정')});
    const mark=`<span class="idea-state is-${status}">${statusMark(status)}${esc(t(JUDGMENT_STATUS[status]))}</span>`;
    const toggle=editable&&status!=='excluded'?`<span class="idea-toggle"><button type="button" class="ai-switch" role="switch" aria-checked="${status==='confirmed'}" aria-label="${esc(name)}" data-workspace-action="map-judgment" data-id="${esc(n.id)}" data-status="${status==='confirmed'?'pending':'confirmed'}"></button><span class="idea-state is-${status}">${esc(t(JUDGMENT_STATUS[status]))}</span></span>`:mark;
    const control=`<div class="idea-row-controls">${toggle}${editable?`<details class="idea-row-menu"><summary aria-label="${esc(t('판단 메뉴'))}" title="${esc(t('판단 메뉴'))}"><span aria-hidden="true">···</span></summary><button type="button" class="text idea-exclude" data-workspace-action="map-judgment" data-id="${esc(n.id)}" data-status="${status==='excluded'?'pending':'excluded'}">${icon(status==='excluded'?'refresh':'close')}${esc(t(status==='excluded'?'다시 검토':'이 판단 제외'))}</button></details>`:''}</div>`;
    return `<tr class="is-${status}" data-judgment-row="${esc(n.id)}"><td>
      <div class="idea-judgment-text">${editable?`<textarea data-inline-judgment="${esc(n.id)}" maxlength="4000" aria-label="${esc(t('판단 내용'))}" hidden>${esc(n.content||'')}</textarea>`:`<article class="markdown-body">${markdown(n.content)}</article>`}</div>
      ${meta?`<div class="idea-meta">${meta}</div>`:''}</td>
      <td class="idea-state-cell">${control}</td></tr>`;
  };
  const shown=matching.filter(n=>filter==='all'||statusOf(n)===filter),groups=[];
  for(const n of shown){const r=role(n),last=groups.at(-1);if(last?.role===r)last.rows.push(n);else groups.push({role:r,rows:[n]});}
  const body=groups.map(g=>{const all=judgments.filter(n=>role(n)===g.role),done=all.filter(n=>statusOf(n)==='confirmed').length;
    return `<tbody><tr class="idea-group"><th colspan="2" scope="rowgroup"><span class="idea-group-name">${kindChip(g.role,icon)}<span>${esc(t(kindLabel(g.role)))}</span></span><small>${esc(t('{done}/{all} 확정',{done,all:all.length}))}</small></th></tr>${g.rows.map(row).join('')}</tbody>`;}).join('');
  const intro=counts.all?t('AI는 확정된 판단을 팀의 기준으로 읽어요.'):t('회의에서 정한 문제, 기대효과, 검증 기준이 여기에 쌓여요.');
  const pct=counts.all?Math.round(counts.confirmed/counts.all*100):0;
  return `<section class="idea-validity"><header class="idea-context-heading"><div><h2>${esc(t('타당성 판단'))}</h2><p>${esc(intro)}</p></div>
      ${counts.all?`<p class="idea-progress"><span class="idea-progress-bar" style="--done:${pct}%"></span><span><strong>${counts.confirmed}</strong>/${counts.all} ${esc(t('확정'))}</span></p>`:''}</header>
    ${counts.all?`<div class="idea-filter-bar"><div class="ai-segments idea-segments" role="group" aria-label="${esc(t('판단 상태'))}">${segment('all','전체')}${segment('pending','검토 필요','pending')}${segment('confirmed','확정','confirmed')}${segment('excluded','제외','excluded')}</div>${kinds.length>1?`<label class="idea-kind-filter"><span>${esc(t('종류'))}</span><select data-validity-kind><option value="all">${esc(t('모든 종류'))}</option>${kinds.map(key=>`<option value="${key}"${key===kindFilter?' selected':''}>${esc(t(kindLabel(key)))}</option>`).join('')}</select></label>`:''}</div>`:''}
    ${shown.length?`<div class="idea-table-wrap idea-panel"><table aria-label="${esc(t('타당성 판단'))}"><colgroup><col><col class="idea-col-state"></colgroup>${body}</table></div>`:
      `<div class="idea-context-empty${counts.all?' idea-panel':''}"><p>${esc(t(counts.all?'이 상태의 판단이 없어요.':'아직 팀이 기록한 타당성 판단이 없어요.'))}</p>${counts.all?'':`<button type="button" class="text" data-workspace-action="project-tab" data-tab="sessions">${esc(t('논의에서 시작하기'))} ${icon('next')}</button>`}</div>`}</section>`;
}

// ── 구현: a tree ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// 해결법 → what it is built from (기능, 처리 방식, 기술 …) → the work on each. A work is 진행 중 until its 담당자 (the person who
// sent it) marks it 구현 끝; a merged pull request shows as 병합 확인 but does not finish the work by itself.
export function implementationTree(graph,opening){
  const kept=graph.nodes.filter(content),nodes=new Map(kept.map(n=>[n.id,n])),map=opening.map||{},own=owners({...graph,nodes:kept});
  const marks=Object.entries(map.implemented||{}).flatMap(([id,list])=>(list||[]).map(mark=>({id,mark})));
  const merged=new Set(marks.filter(({mark})=>mark.merged&&mark.url).map(({mark})=>githubRef(mark.url,'pull')?.url||mark.url));
  const works=[],byNode=new Map(),attach=(id,w)=>{if(!nodes.has(id))return;const list=byNode.get(id)||byNode.set(id,[]).get(id);if(!list.includes(w))list.push(w);w.nodes.add(id);};
  for(const r of recordsOf(opening)){
    const items=(r.items||[]).map((item,index)=>({item,index})).filter(({item})=>item.type!=='audience');
    const pull=(r.artifacts||[]).flatMap(a=>{const ref=githubRef(a.url,'pull');return ref?[{...ref,merged:merged.has(ref.url)}]:[];});
    const w={record:r,by:r.assignee||r.by||null,done:r.done||null,pull,issues:(r.artifacts||[]).map(a=>githubRef(a.url,'issues')).filter(Boolean),
      links:(r.artifacts||[]).filter(a=>webUrl(a.url)&&!githubRef(a.url,'issues')&&!githubRef(a.url,'pull')),nodes:new Set(),
      recorded:items.filter(({item})=>item.status==='recorded'&&!item.declared),team:items.filter(({item})=>item.status==='open').length,merged:pull.length>0&&pull.every(p=>p.merged)};
    w.state=w.done?'done':w.merged?'merged':'progress';
    // A work sits under what it built: what it said it implemented, what the team adopted from it, and a decision the worker
    // refined in their own record (Codex reported its work that way, 2026-11-21).
    for(const {item} of items)if(item.relation==='implements'||item.status==='adopted'||item.type==='claim'&&item.status==='recorded')attach(item.adoptedNode||item.decision,w);
    for(const {id,mark} of marks)if(mark.workId===r.id)attach(id,w);
    works.push(w);
  }
  // A merged pull request the GitHub hook marked on a node with no work record behind it.
  const seen=new Set(works.flatMap(w=>w.pull.map(p=>p.url)));
  for(const {id,mark} of marks){const pr=githubRef(mark.url,'pull');if(mark.workId&&works.some(w=>w.record.id===mark.workId)||!pr||seen.has(pr.url)||!nodes.has(id))continue;seen.add(pr.url);
    const w={record:{id:pr.url,summary:mark.summary||pr.label},by:null,done:null,pull:[{...pr,merged:!!mark.merged}],issues:[],links:[],nodes:new Set(),recorded:[],team:0,merged:!!mark.merged,hook:true};
    w.state=w.merged?'merged':'progress';attach(id,w);works.push(w);}
  const stateOf=id=>{const ws=byNode.get(id)||[];return !ws.length?'todo':ws.some(w=>w.state==='progress')?'progress':ws.some(w=>w.state==='done')?'done':'merged';};
  const sort=(a,b)=>IMPLEMENTATION_ROLES.indexOf(role(a))-IMPLEMENTATION_ROLES.indexOf(role(b))||(a.createdAt||0)-(b.createdAt||0);
  const impl=kept.filter(n=>IMPLEMENTATION_ROLES.includes(role(n))&&!n.rejectedPreview),implIds=new Set(impl.map(n=>n.id));
  // A tree, not a list: a 처리 방식 sits under the 기능 it serves, a 기술 under its 처리 방식 (the map's own links, same 해결법).
  const parent=new Map();
  for(const e of graph.edges)if(!e.memo&&!e.alt&&!e.extra&&!e.future&&implIds.has(e.from)&&implIds.has(e.to)&&!parent.has(e.to)&&own.get(e.from)===own.get(e.to))parent.set(e.to,e.from);
  for(const [child] of [...parent]){const seen=new Set([child]);for(let x=parent.get(child);x;x=parent.get(x)){if(seen.has(x)){parent.delete(child);break;}seen.add(x);}}
  const item=n=>({node:n,state:stateOf(n.id),works:byNode.get(n.id)||[],children:impl.filter(c=>parent.get(c.id)===n.id).sort(sort).map(item)});
  const heads=kept.filter(n=>role(n)==='solution'&&!n.rejectedPreview&&own.get(n.id)===n.id);
  const top=n=>!parent.has(n.id);
  const solutions=heads.map(s=>({node:s,items:impl.filter(n=>own.get(n.id)===s.id&&top(n)).sort(sort).map(item)}));
  const loose=impl.filter(n=>!heads.some(s=>own.get(n.id)===s.id)&&top(n)).sort(sort).map(item);
  const detached=works.filter(w=>![...w.nodes].some(id=>implIds.has(id)));
  const counted=works.filter(w=>!w.hook||w.nodes.size);
  return {solutions,loose,detached,works,
    counts:{all:impl.length+detached.length,progress:counted.filter(w=>w.state==='progress').length,done:counted.filter(w=>w.state!=='progress').length,todo:impl.filter(n=>stateOf(n.id)==='todo').length}};
}
const STATE_LABEL={todo:'작업 전',progress:'진행 중',done:'구현 끝',merged:'병합 확인'};

export function renderImplementationTree(graph,opening,ui,filter='all'){
  const {t,esc,icon,nodeButton}=ui,{solutions,loose,detached,counts}=implementationTree(graph,opening);
  const member=uid=>ui.member?.(uid)||{name:t('팀원'),color:'#5f6b7f'};
  const link=(url,label,symbol)=>webUrl(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${symbol?icon(symbol):''}<span>${esc(label)}</span></a>`:'';
  const workPasses=w=>filter==='all'||filter==='progress'&&w.state==='progress'||filter==='done'&&w.state!=='progress';
  const passesSelf=i=>filter==='all'||(filter==='todo'?i.state==='todo':i.works.some(workPasses));
  const itemPasses=i=>passesSelf(i)||i.children.some(itemPasses);
  const flat=items=>items.flatMap(i=>[i,...flat(i.children)]);
  const state=s=>`<span class="impl-state is-${s}">${statusMark(s)}${esc(t(STATE_LABEL[s]))}</span>`;
  const workRow=w=>{
    const r=w.record,who=w.by?member(w.by):null,mine=!w.hook&&(!r.startedAt||!!r.submittedAt)&&!!ui.canMark?.(r),checkOpen=w.done&&[...Object.values(opening.map?.rebuttals||{}).filter(x=>x.outcome==='discuss'),...Object.values(opening.map?.checks||{}).filter(x=>x.outcome==='open')].some(x=>x.work===r.id);
    const issues=w.recorded.filter(({item})=>item.kind==='issue').length;
    const mark=mine?w.done?`<button type="button" class="text impl-undo" data-workspace-action="work-done" data-id="${esc(r.id)}" data-done="false">${esc(t('구현 끝 취소'))}</button>`:
      `<button type="button" class="impl-done-button" data-workspace-action="work-done" data-id="${esc(r.id)}" data-done="true">${icon('check')}<span>${esc(t('구현 끝'))}</span></button>`:'';
    const recorded=w.recorded.length?`<details class="impl-records"><summary>${icon('file')}${esc(t('구현 기록 {n}',{n:w.recorded.length}))}</summary><ul>${w.recorded.map(({item,index})=>`<li>${kindChip(item.kind||'feature',icon)}<p>${esc(item.text)}</p>${item.kind==='issue'&&ui.fix?ui.fix(`work:${r.id}|${index}`):''}${mine?`<span class="impl-record-actions"><button type="button" class="text" data-workspace-action="work-decide" data-id="${esc(`${r.id}|${index}|adopt`)}">${icon('plus')}${esc(t('맵에 넣기'))}</button><button type="button" class="text" data-workspace-action="work-decide" data-id="${esc(`${r.id}|${index}|exclude`)}">${esc(t('빼기'))}</button></span>`:''}</li>`).join('')}</ul></details>`:'';
    // 담당 바꾸기: whoever may hand the work on opens the name as a menu of the project's members.
    const team=!w.hook&&ui.canAssign?.(r)?(ui.members?.()||[]):[];
    const owner=!who?`<span class="impl-owner is-hook">${icon('github')}<span>GitHub</span></span>`:team.length>1?`<details class="impl-owner impl-assign"><summary title="${esc(t('담당 바꾸기'))}">${avatar(who,esc)}<span>${esc(who.name)}</span><svg class="impl-caret" viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></summary>
        <div class="impl-assign-menu" role="menu"><small>${esc(t('담당 바꾸기'))}</small>${team.map(m=>`<button type="button" role="menuitemradio" aria-checked="${m.uid===w.by}" data-workspace-action="work-assign" data-id="${esc(`${r.id}|${m.uid}`)}">${avatar(m,esc)}<span>${esc(m.name)}</span>${m.uid===w.by?icon('check'):''}</button>`).join('')}</div></details>`:
      `<span class="impl-owner" title="${esc(t('담당'))}">${avatar(who,esc)}<span>${esc(who.name)}</span></span>`;
    return `<li class="impl-work is-${w.state}"><div class="impl-work-head">${owner}
        <strong class="impl-work-title">${esc(r.summary||t('작업'))}</strong>${state(w.state)}${mark}</div>
      ${r.startedAt?`${r.plan?`<p class="impl-note">${icon('file')}<span>${esc(r.plan)}</span></p>`:''}${(r.items||[]).filter(it=>it.declared&&it.relation==='implements').map(it=>`<p class="impl-note${it.outcome==='differs'?' is-issue':''}">${it.outcome==='as_decided'?statusMark('done'):icon(it.outcome==='differs'?'warning':'clock')}<span>${esc(nodeTitle(it.decisionText||graph.nodes.find(n=>n.id===it.decision)?.content||it.decision))} — ${esc(t(it.outcome==='as_decided'?'결정대로 완료':it.outcome==='differs'?'결정과 달라짐':'작업 중'))}${it.text?` · ${esc(it.text)}`:''}</span></p>`).join('')}`:''}
      ${w.pull.length||w.issues.length||w.links.length?`<p class="impl-links">${w.pull.map(p=>link(p.url,p.label,p.merged?'git-merge':'git-pull-request')).join('')}${w.issues.map(i=>link(i.url,i.label,'git-issue')).join('')}${w.links.map(a=>link(a.url,a.title||t('작업 링크'),'link')).join('')}</p>`:''}
      ${r.stale?.length?`<p class="impl-note is-issue">${icon('warning')}<span>${esc(t('이 결과를 만든 뒤 바탕이 된 결정이 바뀌었어요. 다시 확인해요.'))}</span></p>`:''}
      ${w.done?`<p class="impl-note is-done">${statusMark('done')}<span>${esc(t('{name}님이 구현 끝을 표시했어요.',{name:member(w.done.by).name}))}</span>${checkOpen?`<button type="button" class="text" data-workspace-action="project-tab" data-tab="sessions">${esc(t('구현 이슈 논의 보기'))}${icon('next')}</button>`:''}</p>`:''}
      ${issues&&!w.done?`<p class="impl-note is-issue">${icon('warning')}<span>${esc(t('개발 중 이슈 {n}개: 구현 끝을 누르면 팀 논의로 올라가요.',{n:issues}))}</span></p>`:''}
      ${w.team?`<p class="impl-note is-team">${icon('session')}<span>${esc(t('팀이 정할 것 {n}개는 논의 탭에 있어요.',{n:w.team}))}</span><button type="button" class="text" data-workspace-action="project-tab" data-tab="sessions">${esc(t('논의로 가기'))}${icon('next')}</button></p>`:''}
      ${recorded}</li>`;
  };
  const people=ws=>{const ids=[...new Set(ws.map(w=>w.by).filter(Boolean))];return ids.length?`<span class="impl-avatars" aria-label="${esc(t('담당'))}">${ids.slice(0,4).map(id=>avatar(member(id),esc)).join('')}</span>`:'';};
  // A work that built a 기능 and its 화면 too shows once, under the 기능; the 화면 keeps its state and who is on it.
  const itemRow=(i,above=new Set())=>{const ws=i.works.filter(w=>workPasses(w)&&!above.has(w)),r=role(i.node),kids=i.children.filter(itemPasses),seen=new Set([...above,...i.works]);
    return `<li class="impl-node is-${i.state}${passesSelf(i)?'':' is-context'}"><div class="impl-node-head">${statusMark(i.state)}${kindChip(r,icon)}<span class="impl-node-text"><small>${esc(t(kindLabel(r)))}</small>${nodeButton(i.node,title(i.node))}</span>${people(i.works)}</div>${['issue','feature'].includes(r)&&ui.fix?ui.fix('node:'+i.node.id,r):''}
      ${ws.length?`<ul class="impl-works">${ws.map(workRow).join('')}</ul>`:''}${kids.length?`<ul class="impl-branches">${kids.map(k=>itemRow(k,seen)).join('')}</ul>`:''}</li>`;};
  const branch=(heading,items)=>{const shown=items.filter(itemPasses);if(!shown.length)return '';
    const every=flat(items),done=every.filter(i=>i.state==='done'||i.state==='merged').length;
    return `<li class="impl-root"><header>${heading}<small class="impl-root-count">${esc(t('{done}/{all} 구현 끝',{done,all:every.length}))}</small></header><ul class="impl-branches">${shown.map(i=>itemRow(i)).join('')}</ul></li>`;};
  const free=filter==='todo'?[]:detached.filter(workPasses);
  const roots=[...solutions.map(s=>branch(`${kindChip('solution',icon)}<h3>${nodeButton(s.node,title(s.node))}</h3>`,s.items)),
    branch(`${kindChip('feature',icon)}<h3>${esc(t('해결법이 정해지지 않은 구현 판단'))}</h3>`,loose),
    free.length?`<li class="impl-root is-detached"><header><span class="neighbor-symbol idea-kind" aria-hidden="true">${icon('file')}</span><h3>${esc(t('그 밖의 작업'))}</h3></header><ul class="impl-works is-root">${free.map(workRow).join('')}</ul></li>`:''].filter(Boolean);
  const segment=(key,label,s)=>`<button type="button" aria-pressed="${filter===key}" data-workspace-action="implementation-filter" data-id="${key}">${s?statusMark(s):icon('branch')}<span>${esc(t(label))}</span><span class="idea-count">${counts[key]}</span></button>`;
  return `<section class="idea-implementation"><header class="idea-context-heading"><div><h2>${esc(t('구현 흐름'))}</h2><p>${esc(t('해결법마다 무엇으로 만드는지와 그 작업을 누가 맡고 있는지 보여요. 담당자가 구현 끝을 누를 때 남은 개발 중 이슈가 있으면 팀 논의가 열려요.'))}</p></div></header>
    <div class="ai-segments idea-segments" role="group" aria-label="${esc(t('구현 상태'))}">${segment('all','전체')}${segment('progress','진행 중','progress')}${segment('done','구현 끝','done')}${segment('todo','작업 전','todo')}</div>
    ${roots.length?`<div class="idea-panel"><ul class="impl-tree">${roots.join('')}</ul></div>`:`<div class="idea-context-empty idea-panel"><p>${esc(t(filter==='all'?'아직 기록된 구현 판단이나 작업이 없어요.':'이 상태의 작업이 없어요.'))}</p>${filter==='all'?`<button type="button" class="text" data-workspace-action="project-tab" data-tab="ai">${esc(t('AI 작업 보기'))} ${icon('next')}</button>`:''}</div>`}</section>`;
}
