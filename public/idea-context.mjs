import {VALIDITY_ROLES,IMPLEMENTATION_ROLES,isValidityJudgment,judgmentStatus,JUDGMENT_STATUS} from '../functions/project-schema.mjs';
import {NODE_TYPES,nodeTitle} from '../functions/project-types.mjs';

const role=n=>n?.span?.label||n?.role;
const content=n=>typeof n?.content==='string'&&n.content.trim()&&!n.temporary&&!n.removed&&!['memo','question','draft','future-discussion'].includes(n.kind);
const workItems=(r,nodes)=> (r.items||[]).flatMap((item,index)=>item.type==='audience'?[]:[{item,index,record:r,role:item.kind||role(nodes.get(item.decision))}]);
const recordsOf=opening=>(opening.work?.records||[]).filter(r=>!r.human&&!r.research);
const githubRef=(url,type)=>{
  const match=String(url||'').match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(issues|pull)\/(\d+)(?:[/?#]|$)/i);
  if(match?.[2].toLowerCase()!==type)return null;
  return {url:`https://github.com/${match[1]}/${type}/${match[3]}`,label:`${match[1]} #${match[3]}`};
};
const webUrl=url=>typeof url==='string'&&/^https?:\/\//i.test(url)&&URL.canParse(url);
const title=n=>nodeTitle(n.content)||n.label;
const openQuestions=map=>[...Object.values(map?.rebuttals||{}).filter(q=>q.outcome==='discuss'),...Object.values(map?.questions||{}).filter(q=>q.status==='open')];

function proposal({item,index,record},nodes,{t,esc,icon},statusOf){
  const target=nodes.get(item.decision),available=!item.decision||(target&&statusOf(target)==='confirmed');
  const action=(choice,label,option)=>`<button type="button" data-workspace-action="work-decide" data-id="${esc(`${record.id}|${index}|${choice}${option===undefined?'':`|${option}`}`)}">${esc(label)}</button>`;
  const confirm=item.type==='choice'?(item.options||[]).map((text,option)=>action('adopt',text,option)).join(''):item.relation==='questions'?'':action('adopt',t('채택'));
  return `<div class="idea-proposal"><p>${esc(item.text)}</p>${target?`<small>${esc(t('관련 판단'))} · ${esc(title(target))}</small>`:''}
    ${item.reason?`<p class="idea-evidence">${esc(item.reason)}</p>`:''}
    <div class="idea-actions">${available?`${confirm}${item.decision||item.solution?action('discuss',t('논의에 올리기')):''}`:`<small>${esc(t('이 제안이 바탕으로 삼은 판단을 먼저 확인하세요.'))}</small>`}${action('exclude',t('제외'))}</div></div>`;
}

export function renderValidityTable(graph,opening,filter,ui){
  const {t,esc,icon,markdown,nodeButton}=ui,saved=opening.map?.judgments||{},nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  const statusOf=n=>judgmentStatus(n,saved[n.id]);
  const judgments=graph.nodes.filter(isValidityJudgment).sort((a,b)=>VALIDITY_ROLES.indexOf(role(a))-VALIDITY_ROLES.indexOf(role(b)));
  const proposals=recordsOf(opening).flatMap(r=>workItems(r,nodes)).filter(w=>w.item.status==='open'&&VALIDITY_ROLES.includes(w.role));
  const questions=openQuestions(opening.map).filter(q=>nodes.has(q.nodeId||q.targetId)&&isValidityJudgment(nodes.get(q.nodeId||q.targetId)));
  const pending=proposals.length+questions.length;
  const counts={all:judgments.length+pending,confirmed:0,pending,excluded:0};
  for(const n of judgments)counts[statusOf(n)]++;
  const button=(n,status,label,symbol)=>`<button type="button" class="text" data-workspace-action="map-judgment" data-id="${esc(n.id)}" data-status="${status}" aria-label="${esc(t('{title} · {action}',{title:title(n),action:t(label)}))}">${icon(symbol)} ${esc(t(label))}</button>`;
  const label=n=>esc(t(NODE_TYPES.nodes[role(n)]?.label||n.label||'판단'));
  const badge=status=>`<strong class="idea-state is-${status}">${icon({confirmed:'check',pending:'question',excluded:'close'}[status])}${esc(t(JUDGMENT_STATUS[status]))}</strong>`;
  const rows=judgments.filter(n=>filter==='all'||statusOf(n)===filter).map(n=>{
    const status=statusOf(n),editable=!n.rejectedPreview&&ui.canReview(n);
    const edges=graph.edges.filter(e=>!e.memo&&!e.alt&&(e.to===n.id||e.from===n.id));
    const sources=[...(n.evidence||[]),...edges.filter(e=>e.to===n.id).flatMap(e=>{
      const source=nodes.get(e.from);
      return role(source)==='evidence'&&source.material&&!source.rejectedPreview?[source]:[];
    })];
    const relations=edges.map(e=>nodes.get(e.to===n.id?e.from:e.to)).filter(other=>other&&isValidityJudgment(other)&&!other.rejectedPreview);
    const refs=[...new Map(relations.map(other=>[other.id,other])).values()].slice(0,3);
    return `<tr role="row" data-judgment-row="${esc(n.id)}"><th scope="row">${label(n)}</th><td><article class="markdown-body">${markdown(n.content)}</article>
      ${refs.length?`<p class="idea-related">${refs.map(other=>nodeButton(other,title(other))).join('')}</p>`:''}
      ${sources.length||n.reason?`<details class="idea-evidence"><summary>${esc(t('근거와 이유'))}${sources.length?` <span>${sources.length}</span>`:''}</summary>
        ${n.reason?`<article class="markdown-body">${markdown(n.reason)}</article>`:''}${sources.map(e=>`<p>${esc(e.usage||e.material?.text||t('관련 자료'))}</p>`).join('')}</details>`:''}
      ${nodeButton(n,t('자세히 보기'))}</td><td>${badge(status)}
      ${editable?`<div class="idea-actions">${status==='pending'?button(n,'confirmed','확정하기','check'):button(n,'pending','다시 검토','refresh')}${status==='excluded'?'':button(n,'excluded','제외','close')}</div>`:''}</td></tr>`;
  });
  if(filter==='all'||filter==='pending')for(const w of proposals)rows.push(`<tr role="row"><th scope="row">${esc(t(NODE_TYPES.nodes[w.role]?.label||'판단'))}</th><td>${proposal(w,nodes,ui,statusOf)}</td><td>${badge('pending')}</td></tr>`);
  if(filter==='all'||filter==='pending')for(const q of questions)rows.push(`<tr role="row"><th scope="row">${esc(t('열린 질문'))}</th><td><p>${esc(q.question)}</p>${nodeButton(nodes.get(q.nodeId||q.targetId),t('관련 판단'))}</td><td>${badge('pending')}</td></tr>`);
  return `<section><header class="idea-context-heading"><h2>${esc(t('타당성 판단'))}</h2><p>${esc(t('문제와 기대효과, 검증 근거를 확인해 팀의 기준을 정하세요. 검토 중이거나 제외한 판단은 AI의 확정 맥락에서 빠져요.'))}</p></header>
    ${counts.all?`<div class="idea-filters" role="group" aria-label="${esc(t('판단 상태'))}">${Object.entries(counts).map(([key,count])=>`<button type="button" aria-pressed="${filter===key}" data-workspace-action="validity-filter" data-id="${key}">${esc(t(JUDGMENT_STATUS[key]||'전체'))} <span>${count}</span></button>`).join('')}</div>`:''}
    ${rows.length?`<div class="idea-table-wrap"><table role="table" aria-label="${esc(t('타당성 판단'))}"><thead><tr><th scope="col">${esc(t('항목'))}</th><th scope="col">${esc(t('판단과 근거'))}</th><th scope="col">${esc(t('상태'))}</th></tr></thead><tbody role="rowgroup">${rows.join('')}</tbody></table></div>`:
      `<div class="idea-context-empty"><p>${esc(t(counts.all?'이 상태의 판단이 없어요.':'아직 팀이 기록한 타당성 판단이 없어요.'))}</p>${counts.all?'':`<button type="button" class="text" data-workspace-action="project-tab" data-tab="sessions">${esc(t('논의에서 시작하기'))} ${icon('next')}</button>`}</div>`}</section>`;
}

export function implementationTree(graph,opening){
  const nodes=new Map(graph.nodes.filter(content).map(n=>[n.id,n])),map=opening.map||{};
  const issues=new Map(),detached=[],handledNodes=new Set();
  const issue=(key,name,url='',node=null)=>{
    if(!issues.has(key))issues.set(key,{name,url,node,work:[],nodes:[],questions:[]});
    return issues.get(key);
  };
  const issueForNode=new Map();
  for(const n of nodes.values())if(role(n)==='issue'&&!n.rejectedPreview){
    const root=issue(n.id,title(n),'',n);
    issueForNode.set(n.id,root);
    if(map.nodes?.[n.id]?.topic)issueForNode.set(map.nodes[n.id].topic,root);
  }
  const byDecision=new Map();
  for(const e of graph.edges){
    if(e.memo||e.alt||e.temporary)continue;
    const root=issueForNode.get(e.from)||issueForNode.get(e.to),n=nodes.get(issueForNode.has(e.from)?e.to:e.from);
    if(!root||!n||!IMPLEMENTATION_ROLES.includes(role(n))||role(n)==='issue')continue;
    root.nodes.push(n);handledNodes.add(n.id);
    if(!byDecision.has(n.id))byDecision.set(n.id,new Set());
    byDecision.get(n.id).add(root);
  }
  const related=id=>issueForNode.has(id)?[issueForNode.get(id)]:[...(byDecision.get(id)||[])];
  const questionsByWork=new Map(),unassignedQuestions=[];
  for(const q of openQuestions(map)){
    const target=q.nodeId||q.targetId;
    if(q.work){
      if(!questionsByWork.has(q.work))questionsByWork.set(q.work,[]);
      questionsByWork.get(q.work).push(q);
    }else if(related(target).length)for(const root of related(target))root.questions.push(q);
    else if(IMPLEMENTATION_ROLES.includes(role(nodes.get(target))))unassignedQuestions.push(q);
  }
  const marks=Object.entries(map.implemented||{}).flatMap(([id,list])=>list.map(mark=>({id,mark})));
  const merged=new Set(marks.filter(({mark})=>mark.merged&&mark.url).map(({mark})=>githubRef(mark.url,'pull')?.url||mark.url));
  const shown=new Set(),shownLinks=new Set();
  for(const r of recordsOf(opening)){
    const links=(r.artifacts||[]).map(a=>githubRef(a.url,'issues')).filter(Boolean);
    const pull=(r.artifacts||[]).flatMap(a=>{const ref=githubRef(a.url,'pull');return ref?[{...ref,merged:merged.has(ref.url)}]:[];});
    const artifacts=(r.artifacts||[]).filter(a=>webUrl(a.url)&&!githubRef(a.url,'issues')&&!githubRef(a.url,'pull'));
    const items=workItems(r,nodes),questions=questionsByWork.get(r.id)||[];
    const review=items.filter(w=>!VALIDITY_ROLES.includes(w.role));
    const pending=review.filter(w=>w.item.status==='open');
    const settled=review.filter(w=>['adopted','discussing','excluded'].includes(w.item.status));
    const implemented=items.filter(w=>w.item.relation==='implements').map(w=>nodes.get(w.item.decision)).filter(Boolean);
    if(!links.length&&!pull.length&&!questions.length&&!pending.length&&!implemented.length&&!items.some(w=>IMPLEMENTATION_ROLES.includes(w.role)))continue;
    const topicNode=map.rebuttals?.[r.topic?.replace(/^rebut:/,'')]?.nodeId;
    const linked=links.map(link=>{
      const root=issue(link.url,link.label,link.url);
      if(r.agent==='GitHub 이슈'&&links.length===1&&r.summary)root.name=r.summary;
      return root;
    });
    const roots=new Set([...linked,...related(r.topic),...related(topicNode),...items.flatMap(w=>related(w.item.decision))]);
    const entry={record:r,pending,settled,questions,implemented,pull,artifacts,merged:pull.length>0&&pull.every(pr=>pr.merged),reported:items.some(w=>w.item.relation==='implements')};
    if(roots.size)for(const root of roots)root.work.push(entry);
    else detached.push(entry);
    shown.add(r.id);
    for(const pr of pull)shownLinks.add(pr.url);
    for(const n of implemented)handledNodes.add(n.id);
  }
  const byMark=new Map();
  for(const {id,mark} of marks){
    const pr=githubRef(mark.url,'pull');
    if((!mark.merged&&shown.has(mark.workId))||(pr&&shownLinks.has(pr.url)))continue;
    const key=pr?.url||mark.workId||mark.url||`${id}|${mark.at}`,n=nodes.get(id);
    if(!byMark.has(key))byMark.set(key,{entry:{record:{summary:mark.summary||pr?.label||tallyTitle},pending:[],settled:[],questions:[],implemented:[],pull:pr?[{...pr,merged:!!mark.merged}]:[],artifacts:!pr&&webUrl(mark.url)?[{url:mark.url}]:[],merged:!!mark.merged,reported:true},roots:new Set()});
    const {entry,roots}=byMark.get(key);
    if(mark.merged){entry.merged=true;if(entry.pull.length)entry.pull[0].merged=true;}
    if(n&&!entry.implemented.includes(n)){entry.implemented.push(n);handledNodes.add(n.id);}
    for(const root of related(id))roots.add(root);
  }
  for(const {entry,roots} of byMark.values()){
    if(roots.size)for(const root of roots)root.work.push(entry);
    else detached.push(entry);
  }
  for(const [id,list] of questionsByWork)if(!shown.has(id))unassignedQuestions.push(...list);
  return {issues:[...issues.values()],detached,unassignedQuestions,nodes,loose:[...nodes.values()].filter(n=>role(n)!=='issue'&&IMPLEMENTATION_ROLES.includes(role(n))&&!handledNodes.has(n.id))};
}
const tallyTitle='구현 기록';

export function renderImplementationTree(graph,opening,ui){
  const {t,esc,icon,markdown,nodeButton}=ui,{issues,detached,unassignedQuestions,nodes,loose}=implementationTree(graph,opening);
  const statusOf=n=>judgmentStatus(n,opening.map?.judgments?.[n.id]);
  const link=(url,label)=>webUrl(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`:'';
  const questions=list=>list.map(q=>`<li class="idea-tree-entry"><strong class="idea-state is-pending">${icon('question')}${esc(t('팀 판단 필요'))}</strong><p>${esc(q.question)}</p>${nodes.has(q.nodeId||q.targetId)?nodeButton(nodes.get(q.nodeId||q.targetId),t('관련 판단')):''}</li>`).join('');
  const nodeList=list=>list.map(n=>`<li class="idea-tree-entry"><small>${esc(t(n.label||NODE_TYPES.nodes[role(n)]?.label||'판단'))}</small><p>${nodeButton(n,title(n))}</p></li>`).join('');
  const settled=list=>list.map(({item})=>{
    const answer=item.status==='adopted'&&(item.adoptedText||item.options?.[item.option]);
    return `<li class="idea-tree-entry"><strong class="idea-state ${item.status==='adopted'?'is-confirmed':''}">${esc(t({adopted:'채택',discussing:'논의 중',excluded:'제외'}[item.status]))}</strong><p>${esc(item.text)}</p>${answer?`<p><strong>${esc(answer)}</strong></p>`:''}</li>`;
  }).join('');
  const work=list=>list.map(w=>`<li class="idea-tree-entry"><header><strong>${esc(t(w.record.summary||tallyTitle))}</strong><span class="idea-state ${w.merged?'is-confirmed':''}">${icon(w.merged?'git-merge':'file')}${esc(t(w.merged?'병합 확인':w.reported?'구현 기록':w.record.agent==='GitHub 이슈'?'이슈 기록':'작업 기록'))}</span></header>
    ${w.pull.length||w.artifacts.length?`<p class="idea-tree-links">${w.pull.map(p=>`<span>${link(p.url,p.label)}${p.merged&&!w.merged?` <small>${esc(t('병합 확인'))}</small>`:''}</span>`).join(' ')}${w.artifacts.map(a=>link(a.url,a.title||t('작업 링크'))).join(' ')}</p>`:''}
    ${w.record.details?`<details><summary>${esc(t('작업 내용'))}</summary><article class="markdown-body">${markdown(w.record.details)}</article></details>`:''}
    ${w.implemented.length||w.pending.length||w.questions.length||w.settled.length?`<ul class="idea-branches">${nodeList(w.implemented)}${w.pending.map(p=>`<li class="idea-tree-entry"><strong class="idea-state is-pending">${icon('question')}${esc(t('팀 판단 필요'))}</strong>${proposal(p,nodes,ui,statusOf)}</li>`).join('')}${questions(w.questions)}${settled(w.settled)}</ul>`:''}</li>`).join('');
  const root=(heading,body)=>`<li class="idea-tree-root"><header>${heading}</header>${body?`<ul class="idea-branches">${body}</ul>`:''}</li>`;
  const priority=i=>Number(i.questions.length>0||i.work.some(w=>w.pending.length||w.questions.length));
  const roots=issues.sort((a,b)=>priority(b)-priority(a)).map(i=>root(`<h3>${i.url?link(i.url,i.name):nodeButton(i.node,i.name)}</h3>`,nodeList(i.nodes)+work(i.work)+questions(i.questions)));
  if(detached.length||unassignedQuestions.length)roots.push(root(`<h3>${esc(t('연결된 이슈가 없는 작업과 질문'))}</h3>`,work(detached)+questions(unassignedQuestions)));
  if(loose.length)roots.push(root(`<h3>${esc(t('기록된 구현 판단'))}</h3>`,nodeList(loose)));
  return `<section><header class="idea-context-heading"><h2>${esc(t('구현 흐름'))}</h2><p>${esc(t('이슈에서 이어진 작업과 PR, 팀이 답해야 할 질문을 함께 보세요.'))}</p></header>
    ${roots.length?`<ul class="idea-tree">${roots.join('')}</ul>`:`<div class="idea-context-empty"><p>${esc(t('아직 기록된 구현 판단이나 이슈가 없어요.'))}</p><button type="button" class="text" data-workspace-action="project-tab" data-tab="ai">${esc(t('AI 작업 보기'))} ${icon('next')}</button></div>`}</section>`;
}
