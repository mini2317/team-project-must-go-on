import {preparationGraph,nodeRole} from './preparation-graph.mjs';

export const GOAL_CHECKS={
 problem:'해결할 문제를 정했어요',solution:'검토할 해결법을 골랐어요',implementation:'구현 방식과 사용 흐름을 설명할 수 있어요',
 feasibility:'핵심 기술의 검토 결과가 있어요',slides:'각 장의 주장과 관련 자료를 정리했어요',custom:'직접 정한 조건'
};
export const GOAL_ICONS={problem:'problem',solution:'solution',implementation:'settings',feasibility:'check',slides:'slides',custom:'edit'};
export const GOAL_TOPICS={problem:'해결할 문제',solution:'해결 방향',implementation:'구현 방식',feasibility:'기술 검토',slides:'발표 흐름',custom:'직접 정한 목표'};
export const GOAL_PRESETS={
 purpose:{title:'팀의 목적',checks:[]},
 proposal:{title:'기획안 작성',checks:['problem','solution','slides']},
 implementation:{title:'개발 계획 수립',checks:['solution','implementation','feasibility','slides']},
 mvp:{title:'시제품 제작',checks:['solution','implementation','feasibility','custom']},
 custom:{title:'직접 작성',checks:['custom']}
};
export const PROJECT_PURPOSES=['proposal','implementation','mvp'];
export function newGoal(kind,id){const preset=GOAL_PRESETS[kind];return {id,kind,title:kind==='custom'?'':preset.title,eventId:null,checks:preset.checks.map(type=>({type,required:true,scope:'all',...(type==='custom'?{text:kind==='mvp'?'작동하는 핵심 흐름을 확인했어요':''}:{})}))};}
// A starting plan for a deliverable, not a claim that its assignment requirements are known.
export function deliverableGoal(title,id){
 const kind=/시연|데모|프로토타입|작동|\bmvp\b|\bdemo\b|prototype|演示|原型|デモ/i.test(title)?'mvp':/구현|기술|설계|implementation|technical|architecture|design|实现|技术|技術|実装|設計/i.test(title)?'implementation':'proposal';
 const goal=newGoal(kind,id);goal.title=title.trim();
 if(kind==='mvp'&&/발표|보고서|presentation|report|报告|発表|レポート/i.test(title))goal.checks.push({type:'slides',required:true,scope:'all'});
 return goal;
}
const plain=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
export function goalsInput(goals,events){
 if(!Array.isArray(goals)||goals.length>10)return null;const ids=new Set(),eventIds=new Set(events.map(e=>e.id));
 for(const g of goals){
  if(!plain(g,['id','kind','title','eventId','checks'])||!/^plan:[a-f\d-]{36}$/.test(g.id)||ids.has(g.id)||!Object.hasOwn(GOAL_PRESETS,g.kind)||typeof g.title!=='string'||!g.title.trim()||g.title.length>100||g.eventId!==null&&!eventIds.has(g.eventId)||!Array.isArray(g.checks)||(!g.checks.length&&g.kind!=='purpose')||g.checks.length>6)return null;
  ids.add(g.id);const types=new Set();
  for(const c of g.checks){if(!plain(c,['type','required','scope','text','confirmation'])||!Object.hasOwn(GOAL_CHECKS,c.type)||types.has(c.type)||typeof c.required!=='boolean'||!['all','any'].includes(c.scope)||c.text!==undefined&&(c.type!=='custom'||typeof c.text!=='string'||c.text.length>200)||c.type==='custom'&&!c.text?.trim())return null;types.add(c.type);
   if(c.confirmation!==undefined&&(!plain(c.confirmation,['mapRevision','outlineRevision','sharedRevision'])||[c.confirmation.mapRevision,c.confirmation.outlineRevision,c.confirmation.sharedRevision].some(n=>!Number.isSafeInteger(n)||n<0)))return null;
  }
 }
 return structuredClone(goals);
}
export const goalStamp=opening=>({mapRevision:opening?.map?.revision||0,outlineRevision:opening?.outline?.revision||0,sharedRevision:opening?.sharedRevision||0});
const confirmed=(check,opening)=>check.confirmation&&Object.entries(goalStamp(opening)).every(([k,v])=>check.confirmation[k]===v);
export const real=n=>!n.temporary&&n.content?.trim()&&n.decision?.status!=='rejected'&&n.decision?.status!=='deferred'&&!n.preview&&!['memo','question'].includes(n.kind);
export const selected=n=>real(n)&&(n.decision?.status==='accepted'||n.added);
export function descendants(graph,id){
 const byId=new Map(graph.nodes.map(n=>[n.id,n])),ids=new Set([id]),pending=[id];
 while(pending.length){const p=pending.pop();for(const e of graph.edges){const next=e.from===p?e.to:e.to===p&&nodeRole(byId.get(e.from)||{})==='verification'?e.from:null,n=byId.get(next);if(!e.memo&&n&&(!n.scopeId||ids.has(n.scopeId)||nodeRole(n)==='technology')&&!ids.has(next)){ids.add(next);pending.push(next);}}}
 return graph.nodes.filter(n=>ids.has(n.id)&&real(n));
}
export function goalStates(opening,projectType='problem-solving'){
 const goals=[...(opening?.board?.goals||[]),...(PROJECT_PURPOSES.includes(opening?.board?.purpose)?[{...newGoal(opening.board.purpose,'project-purpose'),projectPurpose:true}]:[])];if(!goals.length)return [];
 // Only published mappings are planning facts; a personal preparation or an active meeting is never a completed goal.
 const graph=preparationGraph({...opening,mappings:opening?.sharedMappings||[],answers:[]},projectType),nodes=graph.nodes.filter(real),solutions=nodes.filter(n=>nodeRole(n)==='solution'&&selected(n)),problems=nodes.filter(n=>nodeRole(n)==='problem'&&selected(n));
 const checkState=c=>{
  let ready=false,refs=[],missing=[],prerequisites=[];
  if(c.type==='problem'||c.type==='solution'){refs=c.type==='problem'?problems:solutions;ready=refs.length>0;}
  if(c.type==='implementation'||c.type==='feasibility'){
   if(!solutions.length)prerequisites=problems.length?['solution']:['problem','solution'];
   const tests=solutions.map(s=>{const branch=descendants(graph,s.id),roles=new Set(branch.map(nodeRole));
    const good=c.type==='implementation'?roles.has('technology'):roles.has('technology')&&roles.has('verification')&&roles.has('criterion')&&roles.has('result');
    return {s,good,branch};});
   ready=tests.length>0&&(c.scope==='any'?tests.some(t=>t.good):tests.every(t=>t.good));refs=tests.filter(t=>t.good||!ready).flatMap(t=>[t.s,...t.branch]);missing=tests.filter(t=>!t.good).map(t=>t.s.id);
  }
  if(c.type==='slides'){
   if(!problems.length)prerequisites=['problem'];
   const sections=opening?.outline?.sections||[],known=new Set(nodes.map(n=>n.id)),sources=new Set((opening?.resources||[]).map(s=>s.id));
   ready=sections.length>0&&sections.every(s=>s.memo?.trim()&&(s.nodeIds?.some(id=>known.has(id))||s.sourceIds?.some(id=>sources.has(id))));
   refs=nodes.filter(n=>sections.some(s=>s.nodeIds?.includes(n.id)));
  }
  if(c.type==='custom')ready=true;
  const teamConfirmed=confirmed(c,opening),automatic=['problem','solution'].includes(c.type)&&refs.some(n=>n.decision?.status==='accepted'&&!n.edit);
  return {...c,status:ready&&(teamConfirmed||automatic)?'met':ready?'unknown':'unmet',ready,prerequisites,stale:!!c.confirmation&&!teamConfirmed,refs:[...new Set(refs.map(n=>n.id))],missing};
 };
 return goals.map(g=>{const checks=g.checks.map(checkState),required=checks.filter(c=>c.required);return {...g,checks,event:opening.board.events?.find(e=>e.id===g.eventId)||null,complete:checks.length>0&&(required.length?required:checks).every(c=>c.status==='met')};});
}
// Project-wide goals are set aside for now (D204): only a goal tied to a date steers recommendations. Stored ones are kept.
export function activeGoal(opening,projectType){const states=goalStates(opening,projectType).filter(g=>g.event),pending=states.filter(g=>!g.complete),today=opening?.today||new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());return pending.filter(g=>g.event?.date>=today).sort((a,b)=>a.event.date.localeCompare(b.event.date))[0]||pending.find(g=>g.id===opening?.board?.focusGoalId)||pending[0]||states.find(g=>g.id===opening?.board?.focusGoalId)||states[0]||null;}
// Goal relevance and dates are observed facts, never model scores. A missing duration cannot prove a deadline feasible.
export function goalRelevance(card,opening,projectType,goal=activeGoal(opening,projectType)){
 if(!goal)return null;
 const prerequisite=c=>c.prerequisites.includes(card.role)||card.id==='main:problem-definition'&&c.prerequisites.some(r=>['problem','solution'].includes(r));
 const checks=goal.checks.filter(c=>c.status!=='met'&&(!c.missing.length||!card.targetId||!card.main||c.missing.includes(card.targetId))&&(prerequisite(c)||
  c.type==='problem'&&(card.role==='problem'||card.id==='main:problem-definition')||
  c.type==='solution'&&(card.role==='solution'||card.id==='main:problem-definition')||
  c.type==='implementation'&&!card.id.startsWith('difference:')&&(card.main&&card.targetId||['mechanism','benefit','technology','technologyReason','difference','flow','dataPlan','contribution'].includes(card.role))||
  c.type==='feasibility'&&(['verification','criterion','result'].includes(card.role)&&card.reviewRole==='technology'||card.main&&card.targetId||card.semanticCheck)||
  c.type==='slides'&&card.action==='outline'));
 const required=checks.some(c=>c.required),date=goal.event?.date||null,today=opening?.today;
 const days=date&&today?Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000):null;
 return {id:goal.id,title:goal.title,event:goal.event,open:goal.checks.filter(c=>c.status!=='met').length,checks:checks.map(c=>({type:c.type,label:c.text||GOAL_TOPICS[c.type],required:c.required,missing:c.missing,prerequisite:prerequisite(c)})),required,days,rank:checks.length?(required?100:30)+(checks.some(prerequisite)?40:0)+(days===null?0:days<=3?20:days<=7?10:0):0};
}
