// What a teammate's AI reads through MCP (wiki/mcp-design.md, 2026-11-19, user: "v2까지 싹 다 해봐"): the team's decisions
// that hold now, by 해결법 box and kind, with where each came from. Pure: a project document in, plain data and Markdown out.
// A decision is a judgment on the idea map that is not a gap, memo or question, not rejected or kept as an alternative, and
// not left out among alternatives (mapAlternatives exclude, with what hangs under it).
import {NODE_TYPES} from './project-types.mjs';
import {projectGraph} from './workspace-common.mjs';

const roleOf=n=>n.span?.label||n.role;
const label=r=>NODE_TYPES.nodes[r]?.label||r;
const PROJECT=['problem','audience','difference','effect','feasibility','rule'];

export function decisions(project){
  const graph=projectGraph(project),edges=graph.edges.filter(e=>!e.extra&&!e.memo&&!e.temporary);
  const out=new Set([...Object.values(project.mapAlternatives||{}).flatMap(set=>Object.values(set||{})).filter(c=>c?.status==='exclude'&&c.nodeId).map(c=>c.nodeId)]);
  for(const id of [...out])for(const e of edges)if(out.has(e.from))out.add(e.to);
  const nodes=graph.nodes.filter(n=>!n.temporary&&!['memo','question','gap'].includes(n.kind)&&typeof n.content==='string'&&n.content.trim()&&!['rejected','alternative'].includes(n.decision?.status)&&!out.has(n.id));
  const byId=new Map(nodes.map(n=>[n.id,n])),up=id=>edges.find(e=>e.to===id&&byId.has(e.from))?.from;
  const solutionOf=id=>{const seen=new Set();for(let x=up(id);x&&!seen.has(x);x=up(x)){seen.add(x);if(roleOf(byId.get(x))==='solution')return x;}return null;};
  const implemented=project.mapImplemented||{};
  return nodes.map(n=>({id:n.id,kind:roleOf(n),label:label(roleOf(n)),text:String(n.content).trim(),parent:up(n.id)||null,solution:roleOf(n)==='solution'?n.id:solutionOf(n.id),implemented:(implemented[n.id]||[]).length}));
}

// Open questions on the map that an AI should not treat as settled.
export function openItems(project){
  const rebut=Object.entries(project.mapRebuttals||{}).filter(([,r])=>r.outcome==='discuss').map(([id,r])=>({id,nodeId:r.nodeId,question:r.question}));
  return {rebuttals:rebut};
}

// The context as one Markdown document: project columns, then each 해결법 box with its kinds. Filters: one solution, some kinds.
export function contextMarkdown(project,{solution=null,kinds=null}={}){
  const all=decisions(project),pick=d=>!kinds||kinds.includes(d.kind)||kinds.includes(d.label);
  const line=d=>`- [${d.id}] ${d.text.replace(/\n+/g,' ')}${d.implemented?` (구현됨 ${d.implemented})`:''}`;
  const out=[`# ${project.name||'프로젝트'}: 지금 유효한 결정`,'','결정마다 [id]가 있다. 작업을 올릴 때 이 id로 어떤 결정을 다뤘는지 적는다(submit_work).',''];
  if(!solution){const proj=all.filter(d=>PROJECT.includes(d.kind)&&!d.solution&&pick(d));
    if(proj.length){out.push('## 프로젝트');for(const k of PROJECT){const ds=proj.filter(d=>d.kind===k);if(ds.length){out.push(`### ${label(k)}`,...ds.map(line));}}out.push('');}}
  const sols=all.filter(d=>d.kind==='solution'&&(!solution||d.id===solution));
  for(const s of sols){out.push(`## 해결법 [${s.id}] ${s.text.replace(/\n+/g,' ')}`);
    const inside=all.filter(d=>d.solution===s.id&&d.id!==s.id&&pick(d)),kindsHere=[...new Set(inside.map(d=>d.kind))];
    for(const k of kindsHere)out.push(`### ${label(k)}`,...inside.filter(d=>d.kind===k).map(line));
    if(!inside.length)out.push('(아직 정한 것 없음)');out.push('');}
  if(!solution){const loose=all.filter(d=>!d.solution&&d.kind!=='solution'&&!PROJECT.includes(d.kind)&&pick(d));if(loose.length)out.push('## 해결법이 정해지지 않은 결정',...loose.map(line),'');}
  const open=openItems(project).rebuttals;if(open.length)out.push('## 아직 논의 중 (확정이 아님)',...open.map(r=>`- [${r.nodeId}] ${r.question}`),'');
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
export function explainDecision(project,id){
  const d=decisions(project).find(x=>x.id===id);if(!d)return null;
  const meetings=Object.values(project.openingMeetings||{}).filter(m=>(m.nodified?.nodes||[]).some(n=>n.id===id)||(m.candidates||[]).some(c=>c.id===id)).map(m=>({title:m.nodified?.title||m.title||'회의',completedAt:m.completedAt||null}));
  const touches=e=>e.nodeId===id||e.before?.id===id||e.after?.id===id||(Array.isArray(e.after)&&e.after.some(a=>a.id===id));
  const changes=(project.mapLog||[]).filter(touches).map(e=>({at:e.at,type:e.type,before:e.before?.content||null,after:Array.isArray(e.after)?null:e.after?.content||null}));
  return {...d,meetings,changes,work:project.mapImplemented?.[id]||[]};
}
