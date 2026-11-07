import {activeGoal} from './goal-planning.mjs';
import {agendaCards,structuralAgenda,compositionEligibility} from './agendas.mjs';
import {preparationGraph,nodeRole} from './preparation-graph.mjs';
import {runProgram} from './graph-programs.mjs';
import {jevJudge,JEV_MODEL} from './jev.mjs';
import {evidenceContent} from './evidence-types.mjs';
import {DISCUSSION_CATALOG,agendaDomain} from './project-types.mjs';
import {workbenchMarkdown} from './workbench-ops.mjs';

const shorten=(text,max=800)=>{text=String(text||'');return text.length>max?text.slice(0,max-24)+' [excerpt truncated]':text;};
const subject=card=>agendaDomain(card)+':'+(card.scopeId?card.scopeId+':'+card.targetId:card.targetId||'project');
const priority=(card,technologyParents)=>card.fills?0:card.main&&card.targetId&&!technologyParents.has(card.targetId)?1:card.semanticCheck?2:card.id.startsWith('verify:')?3:card.main?5:4;
export function agendaCandidates(opening,projectType){
 const graph=preparationGraph(opening,projectType),roles=new Map(graph.nodes.map(n=>[n.id,nodeRole(n)])),technologyParents=new Set(graph.edges.filter(e=>roles.get(e.to)==='technology').map(e=>e.from));
 const cards=agendaCards({...opening,agendaRecommendations:null},projectType).filter(c=>!c.id.startsWith('memo:')&&opening.plan?.choices?.[c.id]!=='queued'&&!(c.reviewPrompt&&opening.plan?.choices?.[c.id]==='deferred')&&!(opening.meeting?.phase==='preparing'&&opening.agendas?.some(a=>a.id===c.id)));
 return cards.sort((a,b)=>(b.goal?.rank||0)-(a.goal?.rank||0)||priority(a,technologyParents)-priority(b,technologyParents)||a.id.localeCompare(b.id));
}
// Each option gets its own branch context. Shared technologies never import another solution's reasons.
export function agendaContext(opening,cards,projectType){
 const graph=preparationGraph(opening,projectType),nodes=[],edges=[],byId=new Map(graph.nodes.map(n=>[n.id,n])),node=id=>byId.get(id);
 for(const [i,card] of cards.entries()){
  const id=`option:${i}`,target=node(card.targetId),scope=node(card.scopeId),ids=new Set([target?.id,scope?.id].filter(Boolean));
  for(const e of graph.edges)if(e.to===card.targetId||e.to===card.scopeId||e.from===card.targetId||e.from===card.scopeId){const n=node(ids.has(e.from)?e.to:e.from);if(n&&(!n.scopeId||!card.scopeId||n.scopeId===card.scopeId))ids.add(n.id);}
  const scopeId=card.scopeId||(nodeRole(target||{})==='solution'?target.id:null);
  if(scopeId)for(const n of graph.nodes)if(n.scopeId===scopeId)ids.add(n.id);
  for(const e of graph.edges)if(ids.has(e.from)&&nodeRole(node(e.from)||{})==='technology'&&(!node(e.to)?.scopeId||node(e.to).scopeId===scopeId))ids.add(e.to);
  const branch=graph.nodes.filter(n=>ids.has(n.id)&&(!n.scopeId||!scopeId||n.scopeId===scopeId));
  if(!card.targetId)branch.push(...graph.nodes.filter(n=>!n.temporary&&nodeRole(n)==='problem').slice(0,3));
  const answerRoles=card.role==='contribution'?['contribution','difference']:card.role==='verification'?['verification','criterion','result']:card.main&&card.targetId?['mechanism','technology','technologyReason','difference','flow','benefit','effect']:[card.role];
  const order=n=>n.id===card.targetId?0:answerRoles.includes(nodeRole(n))&&!n.temporary?1:n.id===scopeId?2:3;branch.sort((a,b)=>order(a)-order(b));
  const ref=id=>branch.findIndex(n=>n.id===id),facts=branch.map((n,j)=>`${j}${n.id===card.targetId?' TARGET':n.id===scopeId?' SCOPE':''} [${nodeRole(n)}${n.temporary?', empty':''}]: ${shorten(n.content,180)}`),relations=graph.edges.filter(e=>ids.has(e.from)&&ids.has(e.to)).map(e=>`${ref(e.from)} -> ${ref(e.to)} (${e.relation||'connected'})`);
  nodes.push({id,role:'agendaOption',content:shorten(`Discussion option: ${card.title}\nQuestion: ${card.question}\nTarget: ${card.targetId||'new problem definition'}\nScope: ${card.scopeId||''}\nDomain: ${agendaDomain(card)} - ${DISCUSSION_CATALOG.recommendation.domains[agendaDomain(card)]}\n${card.semanticCheck==='training'?'Only applicable when this technology explicitly needs model training/fine-tuning.':card.semanticCheck==='reuse'?'Only applicable when this technology reuses an existing model, dataset or architecture.':''}`)});
  nodes.push({id:`state:${i}`,role:'branchContext',content:shorten([...facts,...relations].join('\n'))});edges.push({from:id,to:`state:${i}`,relation:'context'});
  const reasoning=branch.flatMap(n=>{
   const source=n.source,reason=source?.reason,worked=workbenchMarkdown(n.workbench);
   return source?.question||reason?.text||worked.length?[`[${nodeRole(n)}] ${shorten(n.content,120)}\n${source?.question?'Discussed question: '+shorten(source.question,200)+'\n':''}${reason?.text?'Member-selected reason (snapshot at selection, not consensus or proof): '+shorten(reason.text,500)+'\n':''}${worked.length?'Team scope/comparison:\n'+worked.join('\n'):''}`]:[];
  });
  if(reasoning.length){nodes.push({id:`reasoning:${i}`,role:'decisionContext',content:shorten(reasoning.join('\n'),1600)});edges.push({from:id,to:`reasoning:${i}`,relation:'context'});}
  const sources=branch.flatMap(n=>(n.evidence||[]).map(e=>`Attached to ${ref(n.id)} [${e.material?.category?.kind||'unclassified'}]: ${evidenceContent(e.material||{})}${e.usage?'\nAuthor note: '+e.usage:''}`));
  if(sources.length){nodes.push({id:`materials:${i}`,role:'relatedMaterials',content:shorten(sources.join('\n'))});edges.push({from:id,to:`materials:${i}`,relation:'context'});}
 }
 const planned=agendaCards({...opening,agendaRecommendations:null},projectType).filter(c=>opening.plan?.choices?.[c.id]==='queued'||opening.meeting?.phase==='preparing'&&opening.agendas?.some(a=>a.id===c.id)).map(c=>({title:c.title,target:c.targetId||null,scope:c.scopeId||null}));
 if(planned.length)nodes.push({id:'planned',role:'plannedDiscussions',content:shorten(JSON.stringify(planned))});
 const history=(opening.history||[]).slice(0,3).flatMap(m=>m.candidates.filter(c=>cards.some(card=>c.agenda?.targetId===card.targetId||c.agenda?.scopeId===card.scopeId&&card.scopeId||card.main&&!card.targetId)).map(c=>({agenda:c.agenda?.title||'Problem definition',target:c.agenda?.targetId||null,status:m.decisions?.[`purpose:${c.id}`]?.status,prepared:shorten(c.content,180)})));
 if(history.length)nodes.push({id:'recent-history',role:'completedDiscussions',content:shorten(JSON.stringify(history))});
 const goal=activeGoal(opening,projectType);if(goal)nodes.push({id:'goal',role:'preparationGoal',content:shorten(JSON.stringify({title:goal.title,checks:goal.checks.map(c=>({type:c.type,text:c.text,status:c.status,required:c.required,scope:c.scope}))}))});
 const conditions=opening.board?.conditions;if(conditions?.length)nodes.push({id:'conditions',role:'statedContext',content:shorten(conditions.map(c=>c.text).join('\n'))});
 if(cards.some(c=>c.action==='outline')){
  const sections=opening.outline?.sections||[];nodes.push({id:'document-state',role:'documentStructure',content:shorten(JSON.stringify(sections.map(s=>({title:s.title,claim:s.memo||'',contents:s.nodeIds.map(id=>shorten(node(id)?.content,100)),materials:(s.sourceIds||[]).length}))))});
  nodes.push({id:'shared-claims',role:'sharedDecisions',content:shorten(graph.nodes.filter(n=>!n.temporary&&!['memo','question'].includes(n.kind)).map(n=>`[${nodeRole(n)}] ${shorten(n.content,100)}`).join('\n'))});
 }
 return {nodes,edges};
}
export function agendaProgram(cards){
 const questions={};
 for(const [i,card] of cards.entries()){
  if(card.fills||card.scheduleTrigger)continue;
  questions[`needed${i}`]={ask:`Does option:${i} address a concrete unresolved need in its declared domain? Do not decide deadline feasibility or estimate resource costs; the application handles dates and confirmed constraints. Use ONLY its own branch, shared decisions, document structure, the stated preparation goal, recent completed discussions and already planned topics. Interpret a custom goal for subject relevance only, never as a duration or deadline feasibility judgment. Observe the applicability condition. Reopening a generic discussion requires a concrete new need. Do not treat materials or a team choice as proof of correctness. Use uncertainty when context is insufficient.`,yes:'A specific relevant issue remains in this domain.',no:'The option is unrelated, redundant or semantically inapplicable.'};
  questions[`covered${i}`]={ask:`Has the specific question in option:${i} been substantively answered in its branch, latest completed discussion, or existing document structure? The target claim itself is not its elaboration or verification. For solution-detail, check the requested parts separately: how the method addresses the specific problem (mechanism), how it is implemented, and what changes for users. A technology name or an edge to a problem does not answer the mechanism question. Do not require every optional field when the option has a narrower stated scope. More specific linked answers can resolve older statements. A document title or a list of nodes alone is not a coherent argument; inspect slide claims and order. Materials count only for what their text says, not their category or filename.`,yes:'A concrete answer to this exact question and target is present.',no:'The answer is absent, merely promised, or a different topic was addressed.'};
 }
 return {version:1,id:'agenda-priority',why:'The graph program asks only semantic need and coverage. Goal, date and dependency constraints are evaluated deterministically outside the model.',steps:[
  {let:'context',select:{limit:32}},{let:'checks',judge:{context:['$context'],threshold:{yes:.7,no:.3},questions}},
  ...cards.flatMap((c,i)=>{
   const knownNeed=c.fills||!!c.scheduleTrigger;
   const conditions=[...(knownNeed?[]:[{is:[`$checks.needed${i}.value`,true]},{is:[`$checks.covered${i}.value`,false]}])];
   return [{let:`target${i}`,select:{role:`candidate${i}`,limit:1}},{when:{all:conditions},emit:{recommend:{id:`choice${i}`,topic:'next-agenda',role:c.role,target:`$target${i}`,question:'Review this supported discussion option.',because:['$context'],score:`$checks.needed${i}.score`}}}];
  })
 ]};
}
const reason=c=>c.reviewPrompt==='field'?'문제를 정한 뒤, 실제 사용자나 현장에서 확인할 방법을 함께 정해 보세요.':c.reviewPrompt==='evaluation'?'실험에 시간을 쓰기 전에 무엇을 측정하고 무엇과 비교할지 정해 보세요.':c.reviewPrompt==='difference'?'구현을 구체화하기 전에 기존 방식과 다른 부분을 비교해 보세요.':c.scheduleTrigger?'다가오는 발표나 제출을 준비할 문서 구성이 아직 없어요.':c.fills?'아직 정리하지 않은 내용이 있어, 이어서 함께 이야기할 수 있어요.':c.action==='outline'?'채택한 내용을 발표와 보고서의 주장과 근거 순서로 정리할 수 있어요.':c.semanticCheck==='training'?'학습에 필요한 데이터 확보 계획을 확인할 필요가 있어요.':c.semanticCheck==='reuse'?'기존 기술을 활용해 더하는 가치를 구분할 필요가 있어요.':c.id.startsWith('verify:')?'이 판단을 확인할 방법이 아직 정리되지 않았어요.':c.main&&c.targetId?'해결법의 구현과 사용 흐름을 더 구체화할 수 있어요.':'현재 방향에서 아직 다루지 않은 내용을 검토할 수 있어요.';
// Three criteria, each 0–1, weighted by the team on the triangle (percent, summing to 100). No hidden bonuses:
// 목표 = share of the active goal's unmet conditions this discussion fills or unblocks; 마감 = how close that goal's date is
// (28 days or more = 0, the day itself = 1), only for discussions tied to the goal; 필요 = Jev's need × not yet covered (empty slots 1).
export const WEIGHT_KEYS=['goal','deadline','need'],DEFAULT_WEIGHTS={goal:34,deadline:33,need:33};
export const validWeights=w=>!!w&&typeof w==='object'&&!Array.isArray(w)&&Object.keys(w).length===3&&WEIGHT_KEYS.every(k=>Number.isSafeInteger(w[k])&&w[k]>=0&&w[k]<=100)&&WEIGHT_KEYS.reduce((n,k)=>n+w[k],0)===100;
export function recommendationParts(c,score){
 const tied=!!c.goal?.checks?.length,round=v=>Math.round(Math.max(0,Math.min(1,v))*1000)/1000;
 return {goal:tied&&c.goal.open?round(c.goal.checks.length/c.goal.open):0,deadline:tied&&Number.isInteger(c.goal.days)?round(1-c.goal.days/28):0,need:round(score)};
}
const weighted=(c,w)=>c.parts?WEIGHT_KEYS.reduce((n,k)=>n+w[k]*c.parts[k],0)/100:c.score;
// Binary variables select or omit each candidate. Unary predicates, target exclusivity and the five-item bound are hard constraints.
// Scores order feasible combinations; they are model heuristics, not calibrated probabilities.
export function solveAgendaSelection(options,limit=5,weights=DEFAULT_WEIGHTS){
 if(options.length>16||!Number.isInteger(limit)||limit<1||limit>5)throw Error('Agenda solver bounds');
 const weight=c=>weighted(c,weights),feasible=options.filter(o=>!o.blocked.length).sort((a,b)=>weight(b)-weight(a)||a.id.localeCompare(b.id));
 let best=[],objective=-1;
 function search(index,chosen,groups,total){
  if(total>objective){best=[...chosen];objective=total;}
  if(index===feasible.length||chosen.length===limit)return;
  const upper=total+feasible.slice(index,index+limit-chosen.length).reduce((sum,c)=>sum+weight(c),0);if(upper<=objective)return;
  const c=feasible[index];
  if(!groups.has(c.group)){groups.add(c.group);chosen.push(c);search(index+1,chosen,groups,total+weight(c));chosen.pop();groups.delete(c.group);}
  search(index+1,chosen,groups,total);
 }
 search(0,[],new Set(),0);
 const selected=new Set(best.map(c=>c.id)),groups=new Set(best.map(c=>c.group));
 return {selected:best,objective,decisions:options.map(c=>({id:c.id,selected:selected.has(c.id),blockedBy:c.blocked.length?c.blocked:selected.has(c.id)?[]:[groups.has(c.group)?'unique':'capacity']}))};
}
export async function recommendAgendas(opening,projectType,key,fetcher=fetch,offset=0,weights=DEFAULT_WEIGHTS){
 const candidates=agendaCandidates(opening,projectType),selected=[],domains=new Map(),graph=preparationGraph(opening,projectType),targetIds=new Set(graph.nodes.map(n=>n.id));
 for(const c of candidates){const d=agendaDomain(c);if(!domains.has(d))domains.set(d,new Map());const buckets=domains.get(d),k=subject(c);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(c);}
 const ordered=[...domains.values()].map(buckets=>{const list=[];while([...buckets.values()].some(a=>a.length))for(const a of buckets.values())if(a.length)list.push(a.shift());return list;});
 while(ordered.some(a=>a.length)&&selected.length<offset+16)for(const list of ordered)if(list.length&&selected.length<offset+16)selected.push(list.shift());
 const window=selected.slice(offset,offset+16),basis=c=>structuralAgenda(c,graph,opening),goal=activeGoal(opening,projectType),options=[],batches=[];
 const observed=c=>({domain:Object.hasOwn(DISCUSSION_CATALOG.recommendation.domains,agendaDomain(c)),target:!c.targetId||targetIds.has(c.targetId),goal:!!c.reviewPrompt||!goal?.checks.some(c=>c.type!=='custom')||!!c.goal?.checks.length,available:opening.plan?.choices?.[c.id]!=='queued'&&!(opening.meeting?.phase==='preparing'&&opening.agendas?.some(a=>a.id===c.id))});
 const blockedComposition=c=>c.action==='outline'?compositionEligibility(opening,graph,goal):null;
 const evaluate=(c,facts,origin,score)=>{const blocked=blockedComposition(c),checks={...observed(c),...facts,...(blocked?{[blocked]:false}:{})};return {...c,origin,reason:reason(c),score,parts:recommendationParts(c,score),group:subject(c),checks:Object.keys(checks).filter(k=>checks[k]===true),blocked:Object.keys(checks).filter(k=>checks[k]!==true).map(k=>checks[k]===null?k+'-unknown':k)};};
 for(const c of window.filter(c=>basis(c)||!observed(c).goal||blockedComposition(c)))options.push(evaluate(c,basis(c)?{[basis(c)]:true}:{},'structure',1));
 const checked=window.filter(c=>!basis(c)&&observed(c).goal&&!blockedComposition(c));for(let i=0;i<checked.length;i+=5)batches.push(checked.slice(i,i+5));
 let failed=false,modelUsed=false;const trace=[];
 // shortcut: inspect 16 variables per page, with at most two concurrent Jev requests; continue for larger maps.
 for(let b=0;b<batches.length;b+=2){const results=await Promise.all(batches.slice(b,b+2).map(async cards=>{
  const context=agendaContext(opening,cards,projectType);context.nodes.forEach(n=>{if(n.role==='agendaOption')n.role=`candidate${n.id.split(':')[1]}`;});
  return {cards,result:await runProgram(agendaProgram(cards),{graph:context,judge:jevJudge(key,fetcher)})};
 }));
 for(const {cards,result} of results){
  const bad=result.trace.some(s=>['failed','incomplete'].includes(s.status));failed ||=bad;modelUsed ||=!bad;trace.push(result.trace);
  const scores=result.trace.find(t=>t.judgments)?.judgments;
  for(const [i,c] of cards.entries()){
   const knownNeed=c.fills||!!c.scheduleTrigger,judgment=k=>bad?null:scores?.[k]?.value??null;
   const need=knownNeed?true:judgment(`needed${i}`),covered=knownNeed?false:judgment(`covered${i}`);
   const score=bad?0:(knownNeed?1:scores?.[`needed${i}`]?.score||0)*(knownNeed?1:1-(scores?.[`covered${i}`]?.score||0));
   const facts={[c.fills?'gap':c.scheduleTrigger?'deliverable':'need']:need,...(knownNeed?{}:{uncovered:covered===null?null:!covered})};
   options.push(evaluate(c,facts,'jev',score));
  }
 }}
 const limit=goal?3:5,solution=solveAgendaSelection(options,limit,weights),cards=pickedCards(solution);
 // The evaluated options are kept so a weight change re-ranks them without asking Jev again.
 return {cards,solver:{version:2,limit,variables:options.length,objective:solution.objective,decisions:solution.decisions,options:options.map(({id,reason,score,parts,origin,group,blocked,checks})=>({id,reason,score,parts,origin,group,blocked,checks}))},model:modelUsed?JEV_MODEL:null,programId:'agenda-priority',programVersion:DISCUSSION_CATALOG.recommendation.version,fallback:failed,evaluated:window.length,available:candidates.length,candidateOffset:offset,nextOffset:offset+window.length<candidates.length?offset+window.length:null,trace};
}
const pickedCards=solution=>solution.selected.map(({id,reason,score,parts,origin,checks})=>({id,reason,score,parts,origin,checks:[...checks,'unique','capacity']}));
// Same options, new weights: only the ranking changes.
export function reweighAgendas(recommendations,weights){
 const solver=recommendations?.solver;if(solver?.version!==2||!Array.isArray(solver.options))return null;
 const solution=solveAgendaSelection(solver.options,solver.limit,weights);
 return {...recommendations,cards:pickedCards(solution),solver:{...solver,objective:solution.objective,decisions:solution.decisions}};
}
