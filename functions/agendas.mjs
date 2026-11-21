import {activeGoal,goalRelevance,descendants,real} from './goal-planning.mjs';
import {preparationGraph} from './preparation-graph.mjs';
import {match,rule,ruleValues,step,component,nodeRole} from './graph-rules.mjs';
import {AGENDA_ITEMS,SESSION_DEFINITION,SUB_SESSIONS,NODE_TYPES,DISCUSSION_CATALOG,isProblemTopology,isSolutionTopology,agendaDomain,nodeTitle} from './project-types.mjs';
import {scheduleOf,scheduleDate} from './schedule.mjs';
import {openRebuttals} from './evidence-types.mjs';
import {reviewRelations,RELATION_REVIEWS} from './relation-reviews.mjs';

const CARDS=SESSION_DEFINITION.agendaCards,TEMPLATES=Object.fromEntries(SUB_SESSIONS.map(t=>[t.id,t]));
const short=value=>{const text=String(value||'').replace(/\s+/g,' ').trim();return text.length>40?text.slice(0,40)+'…':text;};

// Sub-sessions are picked by the shape of the hole: each template names a graph rule matched on the empty slot.
// The card reads the neighbors that rule binds into its prompts and fills the slot plus any the rule marks. Rules only, no model.
function subSession(graph,gap,handled){
  for(const t of SUB_SESSIONS.filter(t=>t.rule)){
    const found=match(graph,rule(t.rule),gap);if(!found)continue;
    const slots=[gap,...found.slots],values=ruleValues(found.bound),prev=Object.values(found.bound)[0]||step(graph,gap.id,'prev');slots.forEach(slot=>handled.add(slot.id));
    const prompts=Object.fromEntries(slots.map(slot=>[slot.role,{text:t.prompts[slot.role],values}]));
    return {id:slots.length>1?`sub:${t.id}:${gap.id}`:`gap:${gap.id}`,subSession:t.id,role:slots[0].role,...(slots.length>1?{roles:slots.map(slot=>slot.role),targetIds:slots.map(slot=>slot.id)}:{}),targetId:gap.id,fills:true,modes:t.modes,prompts,slotLabels:slots.map(slot=>slot.label),title:t.title,question:prompts[slots[0].role].text,questionValues:values,reason:t.reason,source:prev?.content||'',sourceLabel:prev?.label||'관련 판단',recommended:true};
  }
  return null;
}
export const MEMO_TOPICS=[
  {id:'problem',role:'problem',title:'문제 구체화',description:'해결할 문제와 대상을 분명히 해요.'},
  {id:'solution',role:'solution',title:'해결법 검토',description:'문제를 해결할 방법을 검토해요.'},
  {id:'effect',role:'effect',title:'기대효과 검토',description:'해결한 뒤 생길 변화를 검토해요.'},
  {id:'evidence',role:'evidence',title:'근거 확인',description:'판단을 뒷받침할 자료를 확인해요.'},
  {id:'open',role:'memo',title:'자유 논의',description:'정해진 항목 밖의 생각이나 할 일을 논의해요.'}
];

// A presentation date is not an instruction to stop deciding and start writing slides.
export function compositionEligibility(opening,graph,goal=activeGoal(opening,'problem-solving')){
 const selected=graph.nodes.filter(n=>!n.temporary&&n.decision?.status!=='rejected');
 if(!selected.some(n=>nodeRole(n)==='solution'))return 'prerequisite';
 if(goal?.checks.some(c=>c.required&&c.type!=='slides'&&!c.ready))return 'prerequisite';
 if(goal?.checks.some(c=>c.type==='slides'&&c.status!=='met'))return null;
 const today=opening.today||scheduleDate(),soon=scheduleOf(opening.board).events.some(e=>new RegExp(DISCUSSION_CATALOG.composition.deliverableWords,'i').test(e.title)&&e.date>=today&&(Date.parse(e.date)-Date.parse(today))/86400000<=7);
 return soon?null:'timing';
}

function hasDifference(solution,graph){
 const parents=new Set(graph.edges.filter(e=>e.to===solution.id&&graph.nodes.some(n=>n.id===e.from&&real(n)&&nodeRole(n)==='problem')).map(e=>e.from));
 return descendants(graph,solution.id).some(n=>nodeRole(n)==='difference')||graph.edges.some(e=>parents.has(e.from)&&graph.nodes.some(n=>n.id===e.to&&real(n)&&nodeRole(n)==='difference'));
}
// These are invitations to review an unrecorded plan, not claims that the team has never checked it.
function reviewPrompt(card,graph,opening){
 const target=graph.nodes.find(n=>n.id===card.targetId&&real(n));if(!target)return null;
 const nearby=graph.edges.filter(e=>!e.memo&&(e.from===target.id||e.to===target.id)).map(e=>graph.nodes.find(n=>n.id===(e.from===target.id?e.to:e.from))).filter(n=>n&&real(n));
 const planned=nearby.filter(n=>nodeRole(n)==='verification').some(n=>graph.edges.some(e=>e.from===n.id&&graph.nodes.some(x=>x.id===e.to&&real(x)&&nodeRole(x)==='criterion')));
 if(card.id.startsWith('verify:')&&planned)return null;
 const early=!graph.nodes.some(n=>real(n)&&nodeRole(n)==='technology'),proposal=scheduleOf(opening.board).events.some(e=>e.date>=opening.today&&/제안|기획|proposal|企划|提案/i.test(e.title));
 if(card.id.startsWith('verify:')&&nodeRole(target)==='problem'&&!nearby.some(n=>nodeRole(n)==='reality')&&(early||proposal))return 'field';
 if(card.id.startsWith('verify:')&&['effect','benefit'].includes(nodeRole(target)))return 'evaluation';
 if(card.id.startsWith('difference:')&&!hasDifference(target,graph))return 'difference';
 return null;
}
export function capacityChecks(opening={},projectType){
 if(projectType!=='problem-solving')return [];
 const graph=preparationGraph({...opening,answers:[],mappings:[]},projectType),{events,conditions}=scheduleOf(opening.board);
 return graph.nodes.filter(n=>real(n)&&['solution','verification'].includes(nodeRole(n))).map(n=>{
  const basis=JSON.stringify([n.content,events,conditions]),saved=opening.plan?.capacity?.[n.id];
  return {id:n.id,content:n.content,basis,answer:saved?.basis===basis?saved.answer:null};
 });
}

// Observable missing steps do not need a model to confirm that they are absent.
export function structuralAgenda(card,graph,opening){
 if(card.action==='outline'&&compositionEligibility(opening,graph))return null;
 if(card.reviewPrompt)return 'review';
 if(card.fills)return 'gap';
 if(card.scheduleTrigger)return 'deliverable';
 if(card.id==='main:problem-definition'&&!graph.nodes.some(n=>nodeRole(n)==='problem'))return 'prerequisite';
 const checks=card.goal?.checks||[];
 if(card.main&&card.targetId){
  const roles=new Set(descendants(graph,card.targetId).map(nodeRole));
  if(checks.some(c=>['implementation','feasibility'].includes(c.type))&&!roles.has('technology'))return 'prerequisite';
 }
 if(card.definitionId==='verification'&&card.reviewRole==='technology'&&checks.some(c=>c.type==='feasibility')){
  const roles=new Set(descendants(graph,card.targetId).map(nodeRole));
  if(['verification','criterion','result'].some(role=>!roles.has(role)))return 'prerequisite';
 }
 if(card.action==='outline'&&checks.some(c=>c.type==='slides')){
  const sections=opening.outline?.sections||[];
  if(!sections.length||sections.some(s=>!s.memo?.trim()||!s.nodeIds?.length&&!s.sourceIds?.length))return 'deliverable';
 }
 return null;
}

// Explicit graph gaps and recorded decisions only; this is not a model recommendation.
export function agendaCards(opening,projectType){
  opening={...opening,today:opening.today||scheduleDate()};
  const graph=preparationGraph(opening,projectType),cards=[],handled=new Set(),gaps=[];
  // A topic about one node is answered once the map holds a node of the topic's kind under it (2026-11-21, user: "회의록에서는
  // 무슨 안건들이 논의되었는지는 연결지을 수 있지 않나? 그러라고 지금 관계를 막 파악하고"): a decision made in the meeting (map.decide)
  // and a judgment the meeting record put there (회의록 정리, attached by the relation judgment) both close it. Answered topics
  // leave the list; reopening goes through 재논의.
  const answered=(targetId,role)=>graph.edges.some(e=>!e.memo&&e.from===targetId&&graph.nodes.some(n=>n.id===e.to&&!n.temporary&&nodeRole(n)===role));
  if(opening.questionSuggestions?.mapRevision===(opening.map?.revision||0)&&opening.questionSuggestions?.boardRevision===(opening.board?.revision||0))cards.push(...opening.questionSuggestions.cards);
  if(projectType==='problem-solving'){
    for(const definition of DISCUSSION_CATALOG.main){const anchors=definition.anchorRole?graph.nodes.filter(n=>!n.temporary&&nodeRole(n)===definition.anchorRole):[null];for(const anchor of anchors)cards.push({...definition,definitionId:definition.id,definitionVersion:DISCUSSION_CATALOG.version,id:`main:${definition.id}${anchor?':'+anchor.id:''}`,main:true,role:definition.roles[0],targetId:anchor?.id||null,source:anchor?.content||'',context:anchor?graph.edges.filter(e=>e.to===anchor.id).map(e=>graph.nodes.find(n=>n.id===e.from&&nodeRole(n)==='problem')).find(Boolean)?.content||'':'',question:definition.question||definition.title,reason:'',recommended:false});}
    for(const node of graph.nodes.filter(n=>!n.temporary&&DISCUSSION_CATALOG.validation.targets[nodeRole(n)]&&!answered(n.id,'verification'))){const target=DISCUSSION_CATALOG.validation.targets[nodeRole(node)];cards.push({...DISCUSSION_CATALOG.validation,definitionId:'verification',definitionVersion:DISCUSSION_CATALOG.version,...target,id:`verify:${node.id}`,role:'verification',targetId:node.id,source:node.content,constraints:opening.board?scheduleOf(opening.board):null,reason:'',directOnly:true,recommended:false,prompts:{verification:{text:target.question,values:{}}}});}
  }
  // A rebuttal raised on the map: the member's own question, asked about one node. A follow-up (kind 'followup') is the same
  // record opened by a meeting for what it left for later (다음에 정하기, 다시 이야기할 것; functions/meetings.mjs). Each member prepares how the node should
  // read in answer; adopting one revises the node, adopting none keeps it (functions/meetings.mjs).
  if(projectType==='problem-solving')for(const r of openRebuttals(opening.map?.rebuttals)){
    const node=graph.nodes.find(n=>n.id===r.nodeId&&!n.temporary);if(!node)continue;
    const role=nodeRole(node),label=NODE_TYPES.nodes[role]?.label||node.label||'';
    cards.push({id:`rebut:${r.id}`,rebuttalId:r.id,role,targetId:node.id,rebuts:true,domain:agendaDomain({role})||'problem-definition',topology:'single-slot-v2',...(r.kind==='followup'?{followUp:true,title:'후속 논의',reason:'지난 회의에서 정하지 못하고 넘긴 내용이에요.'}:r.kind==='issue'?{followUp:true,title:'구현 이슈',reason:'담당자가 구현을 끝내며 남긴 이슈예요.'}:{title:'재논의',reason:'팀원이 맵에서 이 내용에 재논의 질문을 올렸어요.'}),question:r.question,source:node.content,sourceLabel:label,modes:{[role]:'required'},prompts:{[role]:{text:r.kind==='followup'?'‘{node}’를 어떻게 정할까요? 지금 글 그대로 정해도 된다면 그대로 적어 주세요.':'이 질문에 답하도록 ‘{node}’를 어떻게 고칠까요? 고치지 않아도 된다면 지금 내용을 그대로 적고, 이유는 메모로 남겨 주세요.',values:{node:nodeTitle(node.content)},hint:'회의에서 채택한 글로 이 노드의 글이 바뀌어요.'}},recommended:false});
  }
  // 확인이 필요해요 (D201): a meeting adopted this card but left a question to check; it is prepared like any verification,
  // with the team's own question, and adopting a proposal for it closes the check (functions/meetings.mjs).
  if(projectType==='problem-solving')for(const [id,c] of Object.entries(opening.map?.checks||{})){
    if(c.outcome!=='open')continue;const node=graph.nodes.find(n=>n.id===c.nodeId&&!n.temporary);if(!node)continue;
    cards.push({...DISCUSSION_CATALOG.validation,definitionId:'verification',definitionVersion:DISCUSSION_CATALOG.version,title:c.work?'구현 확인':'확인 필요',id:`check:${id}`,checkId:id,role:'verification',targetId:node.id,source:node.content,question:c.question,constraints:opening.board?scheduleOf(opening.board):null,reason:c.work?'담당자가 구현을 끝냈다고 표시했어요.':'회의에서 채택하면서 확인이 필요하다고 남긴 내용이에요.',recommended:false,prompts:{verification:{text:c.question,values:{}}}});
  }
  // 관계 검토 (D214): a relation between past decisions that needs another look. Prepared like a rebuttal (a rewrite of the node
  // below, starting from its current text); the meeting keeps, revises or drops that node (functions/meetings.mjs).
  // D225: 관계 검토 is out of the MVP until its rules have a basis; the module, data and meeting handling stay.
  if(RELATION_REVIEWS&&projectType==='problem-solving')for(const r of reviewRelations(opening,graph)){
    const node=graph.nodes.find(n=>n.id===r.targetId),label=NODE_TYPES.nodes[r.targetRole]?.label||node?.label||'';if(!node)continue;
    cards.push({id:`relation:${r.id}`,reviewId:r.id,reviewKind:r.kind,reviewFingerprint:r.fingerprint,reviewValues:r.values,...(r.upperId?{upperId:r.upperId}:{}),role:r.targetRole,targetId:node.id,rebuts:true,domain:agendaDomain({role:r.targetRole})||'problem-definition',topology:'single-slot-v2',title:'관계 검토',question:r.reason.replace(/\{(\w+)\}/g,(_,k)=>r.values[k]??''),reason:'팀이 내린 판단 사이에서 다시 볼 관계를 찾았어요.',source:node.content,sourceLabel:label,modes:{[r.targetRole]:'required'},prompts:{[r.targetRole]:{text:'이 관계를 보고 ‘{node}’를 어떻게 할까요?',values:{node:nodeTitle(node.content)},hint:'그대로 두려면 지금 글을 그대로 두고, 고치려면 고친 글을 적어 주세요. 맵에서 뺄지는 회의에서 정해요.'}},recommended:false});
  }
  if(projectType==='problem-solving')for(const technology of graph.nodes.filter(n=>!n.temporary&&nodeRole(n)==='technology')){
    for(const edge of graph.edges.filter(e=>e.to===technology.id&&graph.nodes.find(n=>n.id===e.from&&nodeRole(n)==='solution'))){
      const solution=graph.nodes.find(n=>n.id===edge.from);
      for(const [role,title,question,semanticCheck] of [['dataPlan','데이터 확보 계획','필요한 데이터를 어디서 어떻게 확보하나요?','training'],['contribution','새롭게 제공하는 가치','기존 기술을 활용해 무엇을 새롭게 제공하나요?','reuse']])
        if(!answered(technology.id,role)&&!cards.some(c=>c.id===`question:${solution.id}:${technology.id}:${role}`))cards.push({id:`question:${solution.id}:${technology.id}:${role}`,role,targetId:technology.id,scopeId:solution.id,title,question,source:technology.content,sourceLabel:'사용 기술',context:solution.content,semanticCheck,directOnly:true,recommended:false});
    }
  }
  for(const node of graph.nodes){
    // Notes only become agendas when someone explicitly chooses a discussion type from the map.
    if(node.kind==='memo'){
      if(node.content.trim())for(const topic of MEMO_TOPICS){const item=AGENDA_ITEMS.find(i=>i.id===topic.role);cards.push({id:`memo:${node.id}:${topic.id}`,role:topic.role,targetId:node.id,title:topic.title,question:`${item.question}\n${node.content}`,reason:topic.description,source:node.content,directOnly:true,recommended:false});}
      continue;
    }
    if(node.temporary){gaps.push(node);continue;}

  }
  // Empty slots go in chain order, so a solution claims the effect after it before that effect is asked alone.
  const order=NODE_TYPES.order,others=cards.splice(0);
  for(const node of gaps.sort((a,b)=>(order.indexOf(a.role)+1||9)-(order.indexOf(b.role)+1||9))){
    if(handled.has(node.id))continue;
    if((isProblemTopology(node.topology)||isSolutionTopology(node.topology))){
      const edge=graph.edges.find(e=>node.role==='importance'?e.from===node.id:e.to===node.id),anchor=graph.nodes.find(n=>n.id===(node.role==='importance'?edge?.to:edge?.from));
      if((!anchor||anchor.temporary)&&node.role!=='problem')continue;const item=AGENDA_ITEMS.find(i=>i.id===node.role);
      cards.push({id:`gap:${node.id}`,role:node.role,targetId:node.id,fills:true,domain:isSolutionTopology(node.topology)?'solution-detail':'problem-definition',topology:'single-slot-v2',title:item.label,question:item.question,reason:'',source:anchor?.content||'',sourceLabel:anchor?.label||'',recommended:true});continue;
    }
    // Ask the first unresolved main step, not every empty descendant of a deleted chain.
    const before=new Set(),pending=[node.id];
    while(pending.length){const id=pending.pop();for(const edge of graph.edges.filter(e=>!e.memo&&e.to===id)){const parent=graph.nodes.find(n=>n.id===edge.from);if(parent&&NODE_TYPES.order.includes(nodeRole(parent))&&!before.has(parent.id)){before.add(parent.id);pending.push(parent.id);}}}
    if([...before].some(id=>graph.nodes.find(n=>n.id===id)?.temporary))continue;
    if(node.role==='importance'&&graph.edges.some(e=>e.from===node.id&&graph.nodes.find(n=>n.id===e.to)?.temporary))continue;
    const shaped=subSession(graph,node,handled);if(shaped){cards.push(shaped);continue;}
    let parent=graph.nodes.find(n=>n.id===node.anchor),seen=new Set([node.id]);
    while(parent&&!parent.content&&!seen.has(parent.id)){seen.add(parent.id);parent=graph.nodes.find(n=>n.id===(graph.edges.find(e=>e.to===parent.id)?.from));}
    const next=graph.nodes.find(n=>n.id===graph.edges.find(e=>e.from===node.id)?.to);
    cards.push({id:`gap:${node.id}`,role:node.role,targetId:node.id,fills:true,title:node.label,question:node.question,reason:node.role==='solution'&&next?.content?CARDS.solutionGapReason:node.reason,source:parent?.content||'',sourceLabel:parent?.label||'관련 판단',...(next?.content?{next:{label:next.label,content:next.content}}:{}),recommended:true});
  }
  cards.push(...others);
  if(projectType==='problem-solving')for(const solution of graph.nodes.filter(n=>real(n)&&nodeRole(n)==='solution')){
    if(hasDifference(solution,graph))continue;
    cards.push({id:`difference:${solution.id}`,role:'difference',targetId:solution.id,domain:'solution-detail',topology:'single-slot-v2',title:'기존 방식과 다른 점',question:'기존 방식과 무엇이 다른가요?',source:solution.content,recommended:false});
  }
  const anchors=graph.nodes.filter(n=>!n.temporary&&n.content&&(CARDS.explore.anchorRoles.includes(n.span?.label)||n.kind==='purpose'));
  // Existing (including deferred) content is not missing. Ask once per connected group, never once per neighbor.
  const explored=new Set();
  for(const anchor of anchors){
    if(isProblemTopology(anchor.topology))continue;
    const connected=component(graph,anchor.id),roles=new Set(graph.nodes.filter(n=>connected.has(n.id)).map(nodeRole)),group=[...connected].sort()[0];
    for(const item of AGENDA_ITEMS.filter(item=>!CARDS.explore.skipItems.includes(item.id)&&!roles.has(item.id))){
      const key=group+':'+item.id;if(explored.has(key))continue;explored.add(key);
      cards.push({id:`explore:${anchor.id}:${item.id}`,role:item.id,targetId:anchor.id,title:item.label,question:item.question,reason:CARDS.explore.reason,source:anchor.content,recommended:false});
    }
  }
  if(projectType==='problem-solving'&&graph.nodes.some(n=>!n.temporary&&nodeRole(n)==='problem'))cards.push({...DISCUSSION_CATALOG.composition,id:'compose:outline',role:'document',scheduleTrigger:!opening.outline?.sections?.length&&!compositionEligibility(opening,graph)?scheduleOf(opening.board).events.find(e=>e.date>=(opening.today||scheduleDate())&&(Date.parse(e.date)-Date.parse(opening.today||scheduleDate()))/86400000<=7&&new RegExp(DISCUSSION_CATALOG.composition.deliverableWords,'i').test(e.title))||null:null,source:graph.nodes.filter(n=>!n.temporary&&nodeRole(n)==='problem').map(n=>n.content).slice(0,3).join(' / '),recommended:false});
  const reviewRole=id=>{const pending=[id],seen=new Set();while(pending.length){const at=pending.shift();if(seen.has(at))continue;seen.add(at);const n=graph.nodes.find(n=>n.id===at),role=nodeRole(n||{});if(Object.hasOwn(DISCUSSION_CATALOG.validation.targets,role))return role;if(['verification','criterion','result'].includes(role))pending.push(...graph.edges.filter(e=>!e.memo&&(e.to===at||role==='verification'&&e.from===at&&Object.hasOwn(DISCUSSION_CATALOG.validation.targets,nodeRole(graph.nodes.find(n=>n.id===e.to)||{})))).map(e=>e.to===at?e.from:e.to));}return null;};
  const goal=activeGoal(opening,projectType),unique=[...new Map(cards.map(c=>{const value={...c,...(opening.plan?.scopes?.[c.id]?{modes:opening.plan.scopes[c.id]}:{}),...(opening.plan?.methods?.[c.id]?{method:opening.plan.methods[c.id]}:{}),domain:agendaDomain(c),reviewRole:reviewRole(c.targetId)};value.reviewPrompt=reviewPrompt(value,graph,opening);return [c.id,{...value,...(goal?{goal:goalRelevance(value,opening,projectType,goal)}:{})}];})).values()].map(c=>({...c,...(c.reviewPrompt?{directOnly:false}:{}),recommended:c.reviewPrompt?opening.plan?.choices?.[c.id]!=='deferred':c.recommended||(!goal?.checks.some(c=>c.type!=='custom')||!!c.goal?.checks.length)&&!!structuralAgenda(c,graph,opening)}));
  if(currentRecommendations(opening)){
    const ranked=new Map(opening.agendaRecommendations.cards.map((r,i)=>[r.id,{...r,rank:i}]));
    return unique.map(c=>ranked.has(c.id)?{...c,...ranked.get(c.id),directOnly:false,recommended:true}:{...c,recommended:false}).sort((a,b)=>(a.rank??999)-(b.rank??999));
  }
  return unique;
}
export const currentRecommendations=opening=>!!opening?.agendaRecommendations&&(!opening.agendaRecommendations.today||opening.agendaRecommendations.today===scheduleDate())&&opening.agendaRecommendations.programVersion===DISCUSSION_CATALOG.recommendation.version&&(opening.agendaRecommendations.sharedRevision||0)===(opening.sharedRevision||0)&&opening.agendaRecommendations.outlineRevision===(opening.outline?.revision||0)&&opening.agendaRecommendations.mapRevision===(opening.map?.revision||0)&&opening.agendaRecommendations.boardRevision===(opening.board?.revision||0)&&opening.agendaRecommendations.meetingRevision===(opening.meeting?.revision||0)&&(opening.agendaRecommendations.roundId||null)===(opening.roundId||null)&&(opening.agendaRecommendations.requirementsRevision||0)===(opening.requirements?.revision||0)&&opening.agendaRecommendations.meetingId===(opening.meeting?.id||null);


// A paused meeting keeps its current agendas available even if their original gap has changed.
export function preparationCards(opening,projectType){
  const cards=agendaCards(opening,projectType);
  if(opening.meeting?.phase!=='preparing')return cards;
  const current=opening.agendas?.length?opening.agendas:opening.agenda?[opening.agenda]:[];
  return [...current,...cards.filter(c=>!current.some(a=>a.id===c.id))];
}

export const agendaConstraints=opening=>{const {events,conditions}=scheduleOf(opening?.board),today=opening?.today||scheduleDate();return [...events.filter(e=>e.date>=today).map(e=>({id:e.id,text:e.date+' '+e.title})),...conditions];};
// DISCUSSION_CATALOG's supported options are projected only; a future discussion is never a saved claim.
export function futureAgendas(opening,projectType){return agendaCards(opening,projectType).filter(c=>!c.id.startsWith('memo:')&&!(opening.meeting?.phase==='preparing'&&opening.agendas?.some(a=>a.id===c.id))).map(c=>({...c,evaluation:currentRecommendations(opening)?opening.agendaRecommendations.solver?.decisions.find(d=>d.id===c.id):undefined}));}
