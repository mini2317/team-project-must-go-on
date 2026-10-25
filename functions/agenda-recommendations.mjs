import {agendaCards} from './agendas.mjs';
import {preparationGraph,nodeRole} from './preparation-graph.mjs';
import {runProgram} from './crisper-program.mjs';
import {jevJudge,JEV_MODEL} from './crisper-jev.mjs';
import {evidenceContent} from './evidence-types.mjs';
import {scheduleLines} from './schedule.mjs';

const shorten=(text,max=800)=>{text=String(text||'');return text.length>max?text.slice(0,max-24)+' [excerpt truncated]':text;};
const subject=card=>card.scopeId?card.scopeId+':'+card.targetId:card.targetId||'project';
const priority=(card,technologyParents)=>card.fills?0:card.main&&card.targetId&&!technologyParents.has(card.targetId)?1:card.semanticCheck?2:card.id.startsWith('verify:')?3:card.main?5:4;
export function agendaCandidates(opening,projectType){
 const graph=preparationGraph(opening,projectType),roles=new Map(graph.nodes.map(n=>[n.id,nodeRole(n)])),technologyParents=new Set(graph.edges.filter(e=>roles.get(e.to)==='technology').map(e=>e.from));
 const cards=agendaCards({...opening,agendaRecommendations:null},projectType).filter(c=>!c.id.startsWith('memo:')&&opening.plan?.choices?.[c.id]!=='queued'&&!(opening.meeting?.phase==='preparing'&&opening.agendas?.some(a=>a.id===c.id)));
 return cards.sort((a,b)=>priority(a,technologyParents)-priority(b,technologyParents)||a.id.localeCompare(b.id));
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
  const answerRoles=card.role==='contribution'?['contribution','difference']:card.role==='verification'?['verification','criterion','result']:card.main&&card.targetId?['technology','technologyReason','difference','flow','effect']:[card.role];
  const order=n=>n.id===card.targetId?0:answerRoles.includes(nodeRole(n))&&!n.temporary?1:n.id===scopeId?2:3;branch.sort((a,b)=>order(a)-order(b));
  const ref=id=>branch.findIndex(n=>n.id===id),facts=branch.map((n,j)=>`${j}${n.id===card.targetId?' TARGET':n.id===scopeId?' SCOPE':''} [${nodeRole(n)}${n.temporary?', empty':''}]: ${shorten(n.content,180)}`),relations=graph.edges.filter(e=>ids.has(e.from)&&ids.has(e.to)).map(e=>`${ref(e.from)} -> ${ref(e.to)} (${e.relation||'connected'})`);
  nodes.push({id,role:'agendaOption',content:shorten(`Discussion option: ${card.title}\nQuestion: ${card.question}\nTarget: ${card.targetId||'new problem definition'}\nScope: ${card.scopeId||''}\n${card.semanticCheck==='training'?'Only applicable when this technology explicitly needs model training/fine-tuning.':card.semanticCheck==='reuse'?'Only applicable when this technology reuses an existing model, dataset or architecture.':''}`)});
  nodes.push({id:`state:${i}`,role:'branchContext',content:shorten([...facts,...relations].join('\n'))});edges.push({from:id,to:`state:${i}`,relation:'context'});
  const sources=branch.flatMap(n=>(n.evidence||[]).map(e=>`Attached to ${ref(n.id)} [${e.material?.category?.kind||'unclassified'}]: ${evidenceContent(e.material||{})}${e.usage?'\nAuthor note: '+e.usage:''}`));
  if(sources.length){nodes.push({id:`materials:${i}`,role:'relatedMaterials',content:shorten(sources.join('\n'))});edges.push({from:id,to:`materials:${i}`,relation:'context'});}
 }
 const planned=agendaCards({...opening,agendaRecommendations:null},projectType).filter(c=>opening.plan?.choices?.[c.id]==='queued'||opening.meeting?.phase==='preparing'&&opening.agendas?.some(a=>a.id===c.id)).map(c=>({title:c.title,target:c.targetId||null,scope:c.scopeId||null}));
 if(planned.length)nodes.push({id:'planned',role:'plannedDiscussions',content:shorten(JSON.stringify(planned))});
 const history=(opening.history||[]).slice(0,3).flatMap(m=>m.candidates.filter(c=>cards.some(card=>c.agenda?.targetId===card.targetId||c.agenda?.scopeId===card.scopeId&&card.scopeId||card.main&&!card.targetId)).map(c=>({agenda:c.agenda?.title||'Problem definition',target:c.agenda?.targetId||null,status:m.decisions?.[`purpose:${c.id}`]?.status,prepared:shorten(c.content,180)})));
 if(history.length)nodes.push({id:'recent-history',role:'completedDiscussions',content:shorten(JSON.stringify(history))});
 const constraints=scheduleLines(opening.board);if(constraints.length)nodes.push({id:'constraints',role:'constraint',content:shorten(constraints.join('\n'))});
 return {nodes,edges};
}
export function agendaProgram(cards){
 const questions=Object.fromEntries(cards.flatMap((card,i)=>[
  [`needed${i}`,{ask:`Does option:${i} address a concrete unresolved need that this team can discuss now, given ONLY its own branch, recent completed discussions, already planned topics and constraints? Observe the option's applicability condition. Excerpts marked truncated may omit context; use an uncertain score when the supplied context is insufficient. Existence of an empty slot is relevant; repeating a generic session without a concrete new need is not. Do not treat materials or a team choice as proof of correctness.`,yes:'There is a specific relevant unresolved issue and the prerequisites for this discussion exist.',no:'The option is unrelated, redundant, inapplicable, or requires an unresolved prior discussion.'}],
  [`covered${i}`,{ask:`Has the specific question in option:${i} already been substantively answered in its own branch or latest completed discussion? The target claim itself is not its elaboration or verification. More specific linked answers can resolve questions left open in an older target statement. Materials count only for what their provided text actually says; a category, filename or a link alone is not a result.`,yes:'A concrete answer to this exact question and target is present.',no:'The answer is absent, merely promised, or a different topic/target was addressed.'}]
 ]));
 return {version:1,id:'agenda-priority',why:'Bounded next-agenda relevance and coverage checks over supported discussion options.',steps:[
  {let:'context',select:{limit:32}},{let:'checks',judge:{context:['$context'],threshold:{yes:.7,no:.3},questions}},
  ...cards.flatMap((c,i)=>[{let:`target${i}`,select:{role:`candidate${i}`,limit:1}},{when:{all:[{is:[`$checks.needed${i}.value`,true]},{is:[`$checks.covered${i}.value`,false]}]},emit:{recommend:{id:`choice${i}`,topic:'next-agenda',role:c.role,target:`$target${i}`,question:'Review this supported discussion option.',because:['$context'],score:`$checks.needed${i}.score`}}}])
 ]};
}
const reason=c=>c.fills?'연결된 내용 사이에 아직 비어 있는 항목이 있어요.':c.semanticCheck==='training'?'학습에 필요한 데이터 확보 계획을 확인할 필요가 있어요.':c.semanticCheck==='reuse'?'기존 기술을 활용해 더하는 가치를 구분할 필요가 있어요.':c.id.startsWith('verify:')?'이 판단을 확인할 방법이 아직 정리되지 않았어요.':c.main&&c.targetId?'해결법의 구현과 사용 흐름을 더 구체화할 수 있어요.':'현재 방향에서 아직 다루지 않은 내용을 검토할 수 있어요.';
export async function recommendAgendas(opening,projectType,key,fetcher=fetch,offset=0){
 const candidates=agendaCandidates(opening,projectType),selected=[];
 // Interleave branches so a large first branch does not consume the entire request budget.
 const buckets=new Map();for(const c of candidates){const k=subject(c);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(c);}
 while(selected.length<offset+16&&[...buckets.values()].some(a=>a.length))for(const list of buckets.values())if(list.length&&selected.length<offset+16)selected.push(list.shift());
 const window=selected.slice(offset,offset+16),semantic=window.filter(c=>!c.fills),batches=[semantic.slice(0,8),semantic.slice(8,16)].filter(a=>a.length),results=await Promise.all(batches.map(async cards=>{
  const context=agendaContext(opening,cards,projectType);
  // The option has a stable per-batch role for CRISPER selection, independent of user content.
  context.nodes.forEach(n=>{if(n.role==='agendaOption')n.role=`candidate${n.id.split(':')[1]}`;});
  const result=await runProgram(agendaProgram(cards),{graph:context,judge:jevJudge(key,fetcher)});
  const failed=result.trace.some(s=>['failed','incomplete'].includes(s.status));
  const suggestions=failed?cards.filter(c=>c.fills).map(c=>({...c,origin:'structure',reason:reason(c),score:0})):result.outputs.map(o=>{const i=Number(o.id.slice(6)),c=cards[i],scores=result.trace.find(t=>t.judgments)?.judgments;return {...c,origin:'jev',reason:reason(c),score:o.score*(1-(scores?.[`covered${i}`]?.score||0))};});
  return {suggestions,failed,trace:result.trace};
 }));
 const structural=window.filter(c=>c.fills).map(c=>({...c,origin:'structure',reason:reason(c),score:1}));
 const seen=new Set(),cards=[...structural,...results.flatMap(r=>r.suggestions)].sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).filter(c=>{const k=subject(c);if(seen.has(k))return false;seen.add(k);return true;}).slice(0,5).map(({id,reason,score,origin})=>({id,reason,score,origin}));
 return {cards,model:results.some(r=>!r.failed)?JEV_MODEL:null,programId:'agenda-priority',programVersion:1,fallback:results.some(r=>r.failed),evaluated:window.length,available:candidates.length,candidateOffset:offset,nextOffset:offset+window.length<candidates.length?offset+window.length:null,trace:results.map(r=>r.trace)};
}
