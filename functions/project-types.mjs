// The session definition (questions, project types, items, modes, map links, agenda card texts) lives in
// session-definition.json; this module resolves it and keeps the rules that read it. See wiki/graph-dsl.md.
// The browser build inlines the JSON in place of this import.
import SESSION from './session-definition.json' with {type:'json'};
// NODE_TYPES: one file per node type (functions/node-types/). Each says what the node is, its name and relation,
// how it links (read by graph-rules.mjs), and how its card and selection panel look. The browser build inlines these too.
import PROBLEM from './node-types/problem.json' with {type:'json'};
import IMPORTANCE from './node-types/importance.json' with {type:'json'};
import SOLUTION from './node-types/solution.json' with {type:'json'};
import MECHANISM from './node-types/mechanism.json' with {type:'json'};
import BENEFIT from './node-types/benefit.json' with {type:'json'};
import EFFECT from './node-types/effect.json' with {type:'json'};
import EVIDENCE from './node-types/evidence.json' with {type:'json'};
import EMPTY from './node-types/empty.json' with {type:'json'};
import AUDIENCE from './node-types/audience.json' with {type:'json'};
import REALITY from './node-types/reality.json' with {type:'json'};
import FEASIBILITY from './node-types/feasibility.json' with {type:'json'};
import TECHNOLOGY from './node-types/technology.json' with {type:'json'};
import TECHNOLOGYREASON from './node-types/technologyReason.json' with {type:'json'};
import DIFFERENCE from './node-types/difference.json' with {type:'json'};
import FLOW from './node-types/flow.json' with {type:'json'};
import DATAPLAN from './node-types/dataPlan.json' with {type:'json'};
import CONTRIBUTION from './node-types/contribution.json' with {type:'json'};
import VERIFICATION from './node-types/verification.json' with {type:'json'};
import CRITERION from './node-types/criterion.json' with {type:'json'};
import RESULT from './node-types/result.json' with {type:'json'};
import FEATURE from './node-types/feature.json' with {type:'json'};
import RULE from './node-types/rule.json' with {type:'json'};
import ISSUE from './node-types/issue.json' with {type:'json'};
import SCREEN from './node-types/screen.json' with {type:'json'};
import DATA from './node-types/data.json' with {type:'json'};
import DISCUSSION_CATALOG from './discussion-catalog.json' with {type:'json'};
export {DISCUSSION_CATALOG};
// The five claims a project proposal has to explain (wiki/methodology-derivation.md); each node role serves one.
// The colors a person can pick for their initial avatar and cursor; without a pick, one follows from the uid.
// The first eight are the defaults handed out by account id (live-slides peerColor); the rest can only be picked.
export const PROFILE_COLORS=['#d9480f','#2b8a3e','#1971c2','#ae3ec9','#0c8599','#c2255c','#5f3dc4','#e67700','#c92a2a','#5c940d','#087f5b','#364fc7','#862e9c','#a61e4d','#7a5230','#495057'];
export const CLAIMS=DISCUSSION_CATALOG.claims,claimOf=role=>CLAIMS.find(c=>c.roles.includes(role))||null;
// Every discussion card takes its look from DISCUSSION_CATALOG: its main session, the validation sub-session, or the kind of
// discussion the map raised (an empty link, a deferred judgment, a memo, a recommended question, a further look).
export const DISCUSSION_LOOKS={...Object.fromEntries(DISCUSSION_CATALOG.main.map(m=>[m.id,{...m,label:m.title}])),verification:DISCUSSION_CATALOG.validation,composition:{...DISCUSSION_CATALOG.composition,label:DISCUSSION_CATALOG.composition.title},...DISCUSSION_CATALOG.discussions};
export const discussionLook=card=>{const id=String(card?.id||'');return card?.action==='outline'?'composition':card?.main?card.definitionId:card?.definitionId==='verification'?'verification':id.startsWith('memo:')?'memo':card?.followUp?'revisit':id.startsWith('rebut:')?'rebut':id.startsWith('relation:')?'relation':id.startsWith('question:')?'suggestion':card?.subSession==='revisit'?'revisit':card?.fills?'fill':'explore';};
export const agendaDomain=card=>card.action==='outline'?'composition':card.domain||(card.definitionId==='verification'||card.role==='verification'?'verification':card.main?card.definitionId:isSolutionTopology(card.topology)||['mechanism','benefit','technology','technologyReason','dataPlan','contribution','flow','difference'].includes(card.role)?'solution-detail':'problem-definition');
export const discussionDefinition=card=>({composition:DISCUSSION_CATALOG.composition,verification:DISCUSSION_CATALOG.validation,...Object.fromEntries(DISCUSSION_CATALOG.main.map(d=>[d.id,d]))})[agendaDomain(card)]||DISCUSSION_CATALOG.main[0];
const NODES=Object.fromEntries([PROBLEM,AUDIENCE,REALITY,FEASIBILITY,IMPORTANCE,SOLUTION,MECHANISM,BENEFIT,EFFECT,EVIDENCE,TECHNOLOGY,TECHNOLOGYREASON,DIFFERENCE,FLOW,DATAPLAN,CONTRIBUTION,VERIFICATION,CRITERION,RESULT,FEATURE,RULE,ISSUE,SCREEN,DATA].map(node=>[node.role,node]));
// `order` is the main chain, read from each node's step.
export const NODE_TYPES={nodes:NODES,empty:EMPTY,order:Object.values(NODES).filter(n=>n.step).sort((a,b)=>a.step-b.step).map(n=>n.role)};
export const SESSION_DEFINITION=SESSION;
export const OPENING_QUESTION=SESSION.questions.opening;
export const PROJECT_TYPES=SESSION.projectTypes;
export const projectKind = id => PROJECT_TYPES.find(type=>type.id===id)||null;

export const PREPARATION_ITEMS=SESSION.items.purpose;
export const PREPARATION_MODES=SESSION.modes;
// Locked items are always required; older saved values are read as required without rewriting them.
export const preparationItems=value=>Object.fromEntries(PREPARATION_ITEMS.map(item=>[item.id,item.id==='evidence'?'optional':item.locked?'required':value?.items?.[item.id]||(item.id==='goal'?value?.items?.problem:null)||item.defaultMode]));
export const GOAL_ONLY_QUESTION=SESSION.questions.goalOnly;
export const answerKey=answer=>answer.uid+(answer.proposalId?`/${answer.proposalId}`:'');
export const personalQuestion=items=>preparationItems(items).importance==='later'?SESSION.questions.personalGoalOnly:SESSION.questions.personal;
// The opening question joins the questions of every included item, keeping the user's combined goal+importance sentence.
export const openingQuestion=items=>{
  if(items?.problem)return formItems(Object.hasOwn(items,'importance')?null:FORM_TOPOLOGY).filter(item=>item.id!=='evidence'&&formPreparationItems({items})[item.id]!=='later').map(item=>item.question).join(' ');
  const modes=preparationItems({items}),rest=PREPARATION_ITEMS.filter(item=>!['goal','importance','evidence'].includes(item.id)&&modes[item.id]!=='later').map(item=>item.question);
  return [modes.importance==='later'?GOAL_ONLY_QUESTION:OPENING_QUESTION,...rest].join(' ');
};
// Composed questions are translated sentence by sentence.
export const translateQuestion=(question,t)=>String(question||'').split(/(?<=\?)\s+/).map(part=>t(part)).join(' ');
// Long composed questions read better as the main question plus a short list of follow-up questions.
export const questionMarkup=(question,t,esc)=>{const [main,...more]=String(question||'').split(/(?<=\?)\s+/).filter(Boolean).map(part=>esc(t(part)));return `<span class="question-main">${main||''}</span>${more.length?`<ul class="question-more">${more.map(part=>`<li>${part}</li>`).join('')}</ul>`:''}`;};

// The legacy span editor remains readable; new preparations use explicit fields, without automatic classification.
export const FORM_SCHEMA=SESSION.schemas.form;
export const AGENDA_SCHEMA=SESSION.schemas.agenda;
// Item lists may reuse another list ({include}) or a purpose item ({extends}, then overriding fields).
// A form or agenda item whose id is a NODE_TYPES node takes that node's name and relation; the item keeps only how it is asked.
const named=item=>NODES[item.id]?{...item,label:NODES[item.id].label,relation:NODES[item.id].relation}:item;
const resolveItems=(list,lists)=>list.flatMap(({include,extends:base,...item})=>include?lists[include]:(base?[{...PREPARATION_ITEMS.find(entry=>entry.id===base),...item}]:[item]).map(named));
export const FORM_ITEMS=resolveItems(SESSION.items.form,{});
export const FORM_TOPOLOGY='problem-branches-v3';
export const isSolutionTopology=value=>['solution-details-v1','solution-details-v2'].includes(value);
export const isProblemTopology=value=>['problem-branches-v2',FORM_TOPOLOGY].includes(value);
// Old answers keep their reason spans; new problem proposals use attached evidence instead.
export const formItems=topology=>topology===FORM_TOPOLOGY?FORM_ITEMS.filter(item=>item.id!=='importance'):FORM_ITEMS;
export const AGENDA_ITEMS=resolveItems(SESSION.items.agenda,{form:FORM_ITEMS});
export const SUB_SESSIONS=SESSION.subSessions.templates;
// An agenda fills one slot, or several in a sub-session (e.g. solution then its effect), each with its own mode and prompt.
// Agenda questions are templates; this fills in the neighbor content the sub-session read (Korean source text).
export const agendaQuestion=agenda=>String(agenda?.question||'').replace(/\{(\w+)\}/g,(_,key)=>agenda.questionValues?.[key]??'');
export const agendaRoles=agenda=>agenda?.roles||(agenda?.role?[agenda.role]:[]);
export const agendaModes=agenda=>agenda?.modes||(agenda?.role?{[agenda.role]:'required'}:{});
export const agendaItems=agenda=>agendaRoles(agenda).map(role=>{const item=AGENDA_ITEMS.find(i=>i.id===role);return item&&{...item,...(agenda.prompts?.[role]?{prompt:agenda.prompts[role]}:{})};}).filter(Boolean);
export const isPreparationSchema=schema=>schema==='purpose-v1'||schema===FORM_SCHEMA||schema===AGENDA_SCHEMA;
export const preparationDefinition=schema=>schema===AGENDA_SCHEMA?AGENDA_ITEMS:schema===FORM_SCHEMA?FORM_ITEMS:PREPARATION_ITEMS;
// Retired items (no v6 type, 2026-11-10) are not asked by default; a scope saved earlier keeps its mode.
export const formPreparationItems=(value,topology=value?.topology)=>Object.fromEntries(formItems(topology).map(item=>[item.id,item.id==='evidence'?'optional':item.locked?'required':value?.items?.[item.id]||(item.retired||item.since&&value?.items?'later':item.defaultMode)]));
// The one role among these whose NODE_TYPES steps lead to this role (기술 → 기술로 얻는 것, 검증 → 판단 기준), if any.
export const itemParent=(role,roles)=>{const from=roles.filter(p=>NODES[p]?.next?.includes(role)||NODES[p]?.legacyNext?.includes(role));return from.length===1?from[0]:null;};
export function missingPreparation(preparation,raw,requirements){
  if(!isPreparationSchema(preparation?.schema))return [];
  if(preparation.schema===AGENDA_SCHEMA){
   const filled=role=>preparation.spans.filter(span=>span.label===role&&raw.slice(span.start,span.end).trim()),roles=Object.keys(requirements?.items||{});
   // A required step that grows from another (기술 → 기술로 얻는 것) is needed under every answered parent, not only once.
   return AGENDA_ITEMS.filter(item=>{if(requirements?.items?.[item.id]!=='required')return false;const own=filled(item.id),parent=itemParent(item.id,roles),count=parent?filled(parent).length:0;
    return !own.length||Array.from({length:count},(_,i)=>i).some(i=>!own.some(span=>(span.parent??0)===i));});
  }
  const form=preparation.schema===FORM_SCHEMA||requirements?.items?.problem,items=form?formItems(preparation.topology):PREPARATION_ITEMS,modes=form?formPreparationItems(requirements,preparation.topology):preparationItems(requirements);
  return items.filter(item=>modes[item.id]==='required'&&!preparation.spans.some(span=>(span.label===item.id||preparation.schema==='purpose-v1'&&item.id==='problem'&&span.label==='goal')&&raw.slice(span.start,span.end).trim()));
}
// A shared mind map is ready when at least one of its ideas is (D225).
export const sharedPreparationReady=(answer,agenda,requirements)=>answer?.preparation?.ideas?answer.preparation.ideas.some(i=>i.preparation.stage==='ready'&&sharedPreparationReady({content:i.content,preparation:i.preparation},agenda,requirements)):!!answer?.content?.trim()&&isPreparationSchema(answer?.preparation?.schema)&&!missingPreparation(answer.preparation,answer.content,agenda?{items:agendaModes(agenda)}:requirements).length;
// One preparation the whole team writes together (D167, D222): 해결법 구체화, and a 문제정의 prepared as a mind map. With no agenda
// (the first preparation), the requirements' method decides.
export const sharedPreparation=(agenda,requirements)=>agenda?isSolutionTopology(agenda.topology)||agenda.method==='mindmap'&&isProblemTopology(agenda.topology)&&!agenda.rebuts:requirements?.method==='mindmap';
// How another screen (and a server prompt) names a node: its first heading, else its first sentence, without Markdown marks. Saved text is unchanged.
export function nodeTitle(text){
 const lines=String(text||'').split('\n').map(l=>l.trim()).filter(l=>l&&!/^<!-- tmgo:columns=[0-9,]+ -->$/.test(l)),heading=lines.find(l=>/^#{1,6}\s+\S/.test(l));
 const plain=(heading||lines[0]||'').replace(/^#{1,6}\s+|^(?:[-+*]|\d+[.)]|>)\s+/g,'').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/(\*\*|__|\*|_|`|~~)(.+?)\1/g,'$2').trim();
 const sentence=heading?plain:plain.split(/(?<=[.!?。])\s/)[0];
 return sentence.length>80?sentence.slice(0,80)+'…':sentence;
}
