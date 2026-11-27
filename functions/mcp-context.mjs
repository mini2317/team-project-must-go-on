// What a teammate's AI reads through MCP (wiki/mcp-design.md, 2026-11-19, user: "v2까지 싹 다 해봐"): the team's decisions
// that hold now, by 해결법 box and kind, with where each came from. Pure: a project document in, plain data and Markdown out.
// A decision is a judgment on the idea map that is not a gap, memo or question, not rejected or kept as an alternative, and
// not left out among alternatives (mapAlternatives exclude, with what hangs under it).
import {NODE_TYPES} from './project-types.mjs';
import {projectGraph} from './workspace-common.mjs';
import {isReviewable,judgmentStatus} from './project-schema.mjs';

const roleOf=n=>n.span?.label||n.role;
const label=r=>NODE_TYPES.nodes[r]?.label||r;
const PROJECT=['problem','audience','difference','effect','feasibility'];
// Why a decision holds (wiki/pivot-record-driven-context.md: "이유, 근거 … AI 맥락에도 넣기"): reason nodes that back it
// (해결이 필요한 이유, 실제 문제인 이유), the reason written when a meeting decided it, and the materials attached with what
// each is used to say. Shown under the decision, so an agent reads the why with the what.
const REASONS=['importance','reality'];
const evidenceOf=n=>(n.evidence||[]).slice(0,5).map(e=>({text:String(e.usage||e.material?.text||'').replace(/\s+/g,' ').trim().slice(0,200),url:(e.material?.blocks||[]).find(b=>/^https?:\/\//.test(b.url||''))?.url||'',against:e.material?.category?.kind==='limitation'})).filter(e=>e.text||e.url);

export function decisions(project,graph=projectGraph(project),{includeReview=false}={}){
  const edges=graph.edges.filter(e=>!e.extra&&!e.memo&&!e.temporary);
  const out=new Set([...Object.values(project.mapAlternatives||{}).flatMap(set=>Object.values(set||{})).filter(c=>c?.status==='exclude'&&c.nodeId).map(c=>c.nodeId)]);
  for(const id of [...out])for(const e of edges)if(out.has(e.from))out.add(e.to);
  // A 관련 자료 node (role evidence: what was attached to a decision) is evidence of that decision, not a decision of its own.
  const nodes=graph.nodes.filter(n=>!n.temporary&&!['memo','question','gap'].includes(n.kind)&&roleOf(n)!=='evidence'&&typeof n.content==='string'&&n.content.trim()&&!['rejected','alternative'].includes(n.decision?.status)&&!out.has(n.id)&&(includeReview||!isReviewable(n)||judgmentStatus(n,project.mapJudgments?.[n.id])==='confirmed'));
  const byId=new Map(nodes.map(n=>[n.id,n])),up=id=>edges.find(e=>e.to===id&&byId.has(e.from))?.from;
  const solutionOf=id=>{const seen=new Set();for(let x=up(id);x&&!seen.has(x);x=up(x)){seen.add(x);if(roleOf(byId.get(x))==='solution')return x;}return null;};
  const implemented=project.mapImplemented||{};
  const reasonsOf=id=>edges.filter(e=>e.to===id&&byId.has(e.from)&&REASONS.includes(roleOf(byId.get(e.from)))).map(e=>e.from);
  return nodes.map(n=>({id:n.id,kind:roleOf(n),label:label(roleOf(n)),text:String(n.content).trim(),parent:up(n.id)||null,solution:roleOf(n)==='solution'?n.id:solutionOf(n.id),implemented:(implemented[n.id]||[]).length,
    reasons:REASONS.includes(roleOf(n))?[]:reasonsOf(n.id),reason:String(n.reason||n.source?.reason?.text||'').replace(/\s+/g,' ').trim().slice(0,300),evidence:evidenceOf(n),...(n.personal?{personal:true}:{})}));
}

// Options the team set aside (wiki/pivot-record-driven-context.md: "버린 대안"): judgments a meeting rejected or kept as an
// alternative, and 해결법 left out among alternatives. Only the option itself, not what hangs under it. An agent reads these
// so it does not bring a dropped option back as if new.
export function droppedOptions(project,graph=projectGraph(project)){
  const excluded=new Set(Object.values(project.mapAlternatives||{}).flatMap(set=>Object.values(set||{})).filter(c=>c?.status==='exclude'&&c.nodeId).map(c=>c.nodeId));
  return graph.nodes.filter(n=>!n.temporary&&typeof n.content==='string'&&n.content.trim()&&(excluded.has(n.id)||judgmentStatus(n,project.mapJudgments?.[n.id])==='excluded'))
    .map(n=>({id:n.id,kind:roleOf(n),label:label(roleOf(n)),text:String(n.content).replace(/\s+/g,' ').trim().slice(0,200),status:n.decision?.status==='alternative'?'alternative':'dropped',reason:String(n.reason||'').replace(/\s+/g,' ').trim().slice(0,200)})).slice(0,20);
}

// Open questions on the map that an AI should not treat as settled.
export function openItems(project){
  const rebut=Object.entries(project.mapRebuttals||{}).filter(([,r])=>r.outcome==='discuss').map(([id,r])=>({id,nodeId:r.nodeId,question:r.question}));
  return {rebuttals:rebut};
}

// 한 사람 동의 (2026-11-25): a node only the person whose AI sent it agreed to. Agents read it as that, not as the team's.
const agreed=d=>d.personal?' (한 사람만 동의, 팀 동의 전)':'';

// The context as one Markdown document: project columns, then each 해결법 box with its kinds. Filters: one solution, some kinds.
export function contextMarkdown(project,{solution=null,kinds=null}={}){
  const graph=projectGraph(project),all=decisions(project,graph),pick=d=>!kinds||kinds.includes(d.kind)||kinds.includes(d.label);
  const byId=new Map(all.map(d=>[d.id,d])),nested=new Set(all.flatMap(d=>d.reasons));
  const why=d=>[...d.reasons.map(id=>byId.get(id)).filter(Boolean).map(r=>`  - ${r.label} [${r.id}]: ${r.text.replace(/\n+/g,' ')}`),...(d.reason?[`  - 정한 이유: ${d.reason}`]:[]),
    ...d.evidence.map(e=>`  - ${e.against?'반박 자료':'근거'}: ${e.text||e.url}${e.text&&e.url?` (${e.url})`:''}`)];
  const line=d=>[`- [${d.id}] ${d.text.replace(/\n+/g,' ')}${agreed(d)}`,...why(d)].join('\n');
  const out=[`# ${project.name||'프로젝트'}: 지금 유효한 결정`,'','결정마다 [id]가 있다. 이 id로 이유, 관련 자료와 변경 제안을 연결한다.',''];
  // 팀 규칙 (wiki/team-llm-wiki.md ④): the team's own conventions are the part of the schema a team changes. Every agent reads
  // them first, whatever it was asked to narrow to.
  const rules=all.filter(d=>d.kind==='rule');
  if(rules.length)out.push('## 팀 규칙 (모든 작업에서 따른다)',...rules.map(d=>`${line(d)}${d.solution?` (해결법 [${d.solution}])`:''}`),'');
  if(!solution){const proj=all.filter(d=>PROJECT.includes(d.kind)&&!d.solution&&pick(d));
    if(proj.length){out.push('## 프로젝트');for(const k of PROJECT){const ds=proj.filter(d=>d.kind===k);if(ds.length){out.push(`### ${label(k)}`,...ds.map(line));}}out.push('');}}
  const sols=all.filter(d=>d.kind==='solution'&&(!solution||d.id===solution));
  for(const s of sols){out.push(`## 해결법 [${s.id}] ${s.text.replace(/\n+/g,' ')}`);
    const inside=all.filter(d=>d.solution===s.id&&d.id!==s.id&&d.kind!=='rule'&&pick(d)),kindsHere=[...new Set(inside.map(d=>d.kind))];
    for(const k of kindsHere)out.push(`### ${label(k)}`,...inside.filter(d=>d.kind===k).map(line));
    if(!inside.length)out.push('(아직 정한 것 없음)');out.push('');}
  if(!solution){const loose=all.filter(d=>!d.solution&&!['solution','rule'].includes(d.kind)&&!PROJECT.includes(d.kind)&&!nested.has(d.id)&&pick(d));if(loose.length)out.push('## 해결법이 정해지지 않은 결정',...loose.map(line),'');}
  if(!solution){const dropped=droppedOptions(project,graph);if(dropped.length)out.push('## 버리거나 대안으로 둔 것 (지금 결정이 아니다. 다시 꺼내려면 claims로 제안)',...dropped.map(d=>`- [${d.id}] (${d.label}, ${d.status==='alternative'?'대안으로 둠':'뺌'}) ${d.text}${d.reason?`\n  - 이유: ${d.reason}`:''}`),'');}
  if(!solution){
    const pending=graph.nodes.filter(n=>isReviewable(n)&&judgmentStatus(n,project.mapJudgments?.[n.id])==='pending'&&pick({kind:roleOf(n),label:n.label}));
    if(pending.length)out.push('## 검토할 판단 (채택이 아님)',...pending.map(n=>`- [${n.id}] (${label(roleOf(n))}) ${n.content.replace(/\n+/g,' ')}`),'');
  }
  const open=openItems(project).rebuttals;if(open.length)out.push('## 아직 논의 중 (확정이 아님)',...open.map(r=>`- [${r.nodeId}] ${r.question}`),'');
  // 예상 질문: what the team expects to be asked in the presentation, and whether it has an answer yet. An agent may add
  // audience_questions with submit_work when it sees a question missing; it does not have to.
  if(!solution){const qa=(project.qa?.items||[]).filter(i=>i.question?.trim());if(qa.length)out.push('## 예상 질문',...qa.map(i=>`- (${i.answer?.trim()?'답 있음':'답 없음'}) ${i.question.trim().replace(/\n+/g,' ')}`),'');}
  return out.join('\n').trim()+'\n';
}

// 꺼내 주기 (2026-11-23, D358, output/work-constraint-2026-11-23): one decision as the context for a piece of work. 기능,
// 처리 방식, 개발 중 이슈 are things one finishes; 화면과 흐름, 데이터, 기술, 규칙, 확인 방법 are what the work must keep. From the
// decision the map's links are followed down: what it must keep comes along (and what that hangs), a 처리 방식 right under a 기능
// is part of the same work, and another 기능 or 이슈 is its own work, so the walk stops there. From the decisions above it, the
// 규칙 and 기술 they carry come down too. Rules only, no model call.
const KEEP=['feasibility','screen','flow','data','dataPlan','technology','technologyReason','rule','verification'];
export function contextBundle(project,id){
  const graph=projectGraph(project),all=decisions(project,graph),byId=new Map(all.map(d=>[d.id,d])),d=byId.get(id);if(!d)return null;
  const edges=graph.edges.filter(e=>!e.extra&&!e.memo&&!e.temporary&&!e.alt&&!e.future);
  const kids=x=>edges.filter(e=>e.from===x&&byId.has(e.to)).map(e=>byId.get(e.to));
  const part=[],keep=[],seen=new Set([id]);
  const walk=x=>{for(const c of kids(x)){if(seen.has(c.id))continue;
    const inWork=c.kind==='mechanism'&&(x===id&&d.kind==='feature'||part.some(p=>p.id===x)||x===id&&d.kind==='mechanism');
    if(!KEEP.includes(c.kind)&&!inWork)continue;seen.add(c.id);(inWork?part:keep).push(c);walk(c.id);}};
  walk(id);
  const above=[];for(let x=d.parent,guard=0;x&&byId.has(x)&&guard<20;x=byId.get(x).parent,guard++)above.push(byId.get(x));
  const fromAbove=above.flatMap(a=>kids(a.id).filter(c=>['feasibility','rule','technology'].includes(c.kind)&&!seen.has(c.id)&&seen.add(c.id)).map(c=>({...c,from:a})));
  const team=all.filter(r=>r.kind==='rule'&&!r.solution&&!seen.has(r.id));
  const ids=new Set([id,...part.map(x=>x.id),...keep.map(x=>x.id)]);
  const open=openItems(project).rebuttals.filter(r=>ids.has(r.nodeId));
  const near=new Set(edges.filter(e=>ids.has(e.from)).map(e=>e.to)),dropped=droppedOptions(project,graph).filter(o=>near.has(o.id));
  const one=x=>`- [${x.id}] (${x.label}) ${x.text.replace(/\n+/g,' ')}${agreed(x)}`;
  const why=[...d.reasons.map(r=>byId.get(r)).filter(Boolean).map(r=>`- ${r.label}: ${r.text.replace(/\n+/g,' ')}`),...(d.reason?[`- 정한 이유: ${d.reason}`]:[]),...d.evidence.map(e=>`- ${e.against?'반박 자료':'근거'}: ${e.text||e.url}`)];
  const out=[`# 결정 [${d.id}] (${d.label}) ${d.text.replace(/\n+/g,' ')}`,''];
  if(above.length)out.push('## 위',...above.map(one),'');
  if(why.length)out.push('## 이 결정의 이유',...why,'');
  if(part.length)out.push('## 이 일에 포함',...part.map(one),'');
  out.push('## 지킬 것',...(keep.length||fromAbove.length||team.length?[...keep.map(one),...fromAbove.map(x=>`${one(x)} (위 [${x.from.id}]에서)`),...team.map(x=>`${one(x)} (팀 규칙)`)]:['(맵에 이어진 것이 없다. 화면, 데이터, 규칙을 정했으면 마칠 때 new_judgments로 올린다.)']),'');
  if(open.length)out.push('## 아직 논의 중 (확정이 아님)',...open.map(r=>`- [${r.nodeId}] ${r.question}`),'');
  if(dropped.length)out.push('## 버리거나 대안으로 둔 것 (지금 결정이 아니다)',...dropped.map(o=>`- [${o.id}] (${o.label}) ${o.text}`),'');
  out.push('판단이 없거나 다르면 원래 AI 대화의 사용자에게 먼저 묻는다. 실제 답을 받으면 confirmation과 request_id를 넣어 new_judgments 또는 claims(changes/refines/replaces)로 즉시 반영한다. 별도 올리기 지시를 요구하지 않는다. 회의 원문이나 논의 내용은 코드, 커밋, PR, 문서에 옮기지 않고 결정 [id]로만 가리킨다.');
  return out.join('\n').trim()+'\n';
}

// Decisions that match a query, by character bigrams (rarer pieces weigh more). No model call.
const grams=t=>{const s=String(t).replace(/\s+/g,'');return s.length<2?[s]:[...new Set(Array.from({length:s.length-1},(_,i)=>s.slice(i,i+2)))];};
export function findDecisions(project,query,limit=10){
  const all=decisions(project),df=new Map();for(const d of all)for(const g of grams(d.text))df.set(g,(df.get(g)||0)+1);
  const q=grams(query),score=d=>{const mine=new Set(grams(d.text));return q.reduce((s,g)=>s+(mine.has(g)?Math.log(1+all.length/df.get(g)):0),0);};
  return all.map(d=>({...d,score:score(d)})).filter(d=>d.score>0).sort((a,b)=>b.score-a.score).slice(0,limit);
}

// One decision: what it says, where it sits, the meetings that wrote it, the map changes to it, the AI work on it.
export function explainDecision(project,id,{archived=[]}={}){
  const d=decisions(project).find(x=>x.id===id);if(!d)return null;
  const meetings=Object.values(project.openingMeetings||{}).filter(m=>(m.nodified?.nodes||[]).some(n=>n.id===id)||(m.candidates||[]).some(c=>c.id===id)).map(m=>({title:m.nodified?.title||m.title||'회의',completedAt:m.completedAt||null}));
  const touches=e=>e.nodeId===id||e.before?.id===id||e.after?.id===id||(Array.isArray(e.after)&&e.after.some(a=>a.id===id));
  const recent=new Set((project.mapLog||[]).map(e=>e.id)),log=[...archived.filter(e=>!recent.has(e.id)),...(project.mapLog||[])].sort((a,b)=>(a.at||0)-(b.at||0));
  const changes=log.filter(touches).map(e=>({at:e.at,type:e.type,before:e.before?.content||null,after:Array.isArray(e.after)?null:e.after?.content||null}));
  // open: questions the team raised on this decision and has not settled (아직 논의 중); the PR check warns on them (D294).
  return {...d,meetings,changes,work:project.mapImplemented?.[id]||[],open:openItems(project).rebuttals.filter(r=>r.nodeId===id).map(r=>r.question)};
}
