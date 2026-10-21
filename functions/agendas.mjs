import {preparationGraph} from './preparation-graph.mjs';
import {AGENDA_ITEMS,SESSION_DEFINITION,SUB_SESSIONS} from './project-types.mjs';

const CARDS=SESSION_DEFINITION.agendaCards,TEMPLATES=Object.fromEntries(SUB_SESSIONS.map(t=>[t.id,t]));
const roleOf=node=>node?.span?.label||node?.role;
const short=value=>{const text=String(value||'').replace(/\s+/g,' ').trim();return text.length>40?text.slice(0,40)+'…':text;};

// Sub-sessions are picked by the shape of the hole: which slots are empty in the chain and what sits on either side.
// The returned card reads those neighbors into its prompts and names the slots it fills. Rules only, no model.
function subSession(graph,gap,handled){
  const near=(id,dir)=>graph.edges.filter(e=>!e.memo&&(dir==='in'?e.to:e.from)===id).map(e=>graph.nodes.find(n=>n.id===(dir==='in'?e.from:e.to))).find(Boolean);
  const filled=(node,role)=>node&&!node.temporary&&node.content&&roleOf(node)===role;
  const prev=near(gap.id,'in'),next=near(gap.id,'out'),role=gap.role;
  const card=(template,slots,values)=>{const t=TEMPLATES[template];slots.forEach(slot=>handled.add(slot.id));const prompts=Object.fromEntries(slots.map(slot=>[slot.role,{text:t.prompts[slot.role],values:Object.fromEntries(Object.entries(values).map(([k,v])=>[k,short(v)]))}]));
    return {id:slots.length>1?`sub:${template}:${gap.id}`:`gap:${gap.id}`,subSession:template,role:slots[0].role,...(slots.length>1?{roles:slots.map(slot=>slot.role),targetIds:slots.map(slot=>slot.id)}:{}),targetId:gap.id,fills:true,modes:t.modes,prompts,slotLabels:slots.map(slot=>slot.label),title:t.title,question:prompts[slots[0].role].text,questionValues:prompts[slots[0].role].values,reason:t.reason,source:prev?.content||'',sourceLabel:prev?.label||'관련 판단',recommended:true};};
  if(role==='solution'&&filled(prev,'importance')&&next?.temporary&&roleOf(next)==='effect')return card('bridge-forward',[gap,next],{importance:prev.content});
  if(role==='solution'&&filled(prev,'importance')&&filled(next,'effect'))return card('bridge',[gap],{importance:prev.content,effect:next.content});
  if(role==='effect'&&filled(prev,'solution')){const reason=near(prev.id,'in');if(filled(reason,'importance'))return card('effect-check',[gap],{solution:prev.content,importance:reason.content});}
  if(role==='importance'&&filled(prev,'problem')&&filled(next,'solution'))return card('need-check',[gap],{problem:prev.content});
  return null;
}
export const MEMO_TOPICS=[
  {id:'problem',role:'problem',title:'문제 구체화',description:'해결할 문제와 대상을 분명히 해요.'},
  {id:'importance',role:'importance',title:'불편과 피해 확인',description:'현재 어떤 불편이나 피해가 생기는지 살펴봐요.'},
  {id:'solution',role:'solution',title:'해결법 검토',description:'문제를 해결할 방법을 검토해요.'},
  {id:'effect',role:'effect',title:'기대효과 검토',description:'해결한 뒤 생길 변화를 검토해요.'},
  {id:'evidence',role:'evidence',title:'근거 확인',description:'판단을 뒷받침할 자료를 확인해요.'},
  {id:'open',role:'memo',title:'자유 논의',description:'정해진 항목 밖의 생각이나 할 일을 논의해요.'}
];

// Explicit graph gaps and recorded decisions only; this is not a model recommendation.
export function agendaCards(opening,projectType){
  const graph=preparationGraph(opening,projectType),cards=[],handled=new Set(),gaps=[],addressed=new Set(graph.nodes.filter(n=>n.agenda&&n.decision?.status==='accepted').map(n=>n.fillTarget??n.agenda.targetId));
  for(const node of graph.nodes){
    // Notes only become agendas when someone explicitly chooses a discussion type from the map.
    if(node.kind==='memo'){
      if(node.content.trim())for(const topic of MEMO_TOPICS){const item=AGENDA_ITEMS.find(i=>i.id===topic.role);cards.push({id:`memo:${node.id}:${topic.id}`,role:topic.role,targetId:node.id,title:topic.title,question:`${item.question}\n${node.content}`,reason:topic.description,source:node.content,directOnly:true,recommended:false});}
      continue;
    }
    if(node.temporary){gaps.push(node);continue;}
    if(node.content&&node.decision?.status==='deferred'&&!addressed.has(node.id)){
      const role=node.span?.label||CARDS.review.defaultRole,item=AGENDA_ITEMS.find(item=>item.id===role);if(!item)continue;
      const revisit=TEMPLATES.revisit,values={content:short(node.content),...(node.reason?{reason:short(node.reason)}:{})},prompt={text:revisit.prompts[node.reason?'withReason':'plain'],values};
      cards.push({id:`review:${node.id}`,subSession:'revisit',role,targetId:node.id,modes:{[role]:'required'},prompts:{[role]:prompt},title:revisit.title,question:prompt.text,questionValues:values,reason:node.reason||CARDS.review.reason,source:node.content,recommended:true});
    }
  }
  // Empty slots go in chain order, so a solution claims the effect after it before that effect is asked alone.
  const order=SESSION_DEFINITION.graph.formChain,others=cards.splice(0);
  for(const node of gaps.sort((a,b)=>(order.indexOf(a.role)+1||9)-(order.indexOf(b.role)+1||9))){
    if(handled.has(node.id))continue;
    const shaped=subSession(graph,node,handled);if(shaped){cards.push(shaped);continue;}
    let parent=graph.nodes.find(n=>n.id===node.anchor),seen=new Set([node.id]);
    while(parent&&!parent.content&&!seen.has(parent.id)){seen.add(parent.id);parent=graph.nodes.find(n=>n.id===(graph.edges.find(e=>e.to===parent.id)?.from));}
    const next=graph.nodes.find(n=>n.id===graph.edges.find(e=>e.from===node.id)?.to);
    cards.push({id:`gap:${node.id}`,role:node.role,targetId:node.id,fills:true,title:node.label,question:node.question,reason:node.role==='solution'&&next?.content?CARDS.solutionGapReason:node.reason,source:parent?.content||parent?.source||'',sourceLabel:parent?.label||'관련 판단',...(next?.content?{next:{label:next.label,content:next.content}}:{}),recommended:true});
  }
  cards.push(...others);
  const anchors=graph.nodes.filter(n=>!n.temporary&&n.content&&(CARDS.explore.anchorRoles.includes(n.span?.label)||n.kind==='purpose'));
  // Existing (including deferred) content is not missing. Ask once per connected group, never once per neighbor.
  const explored=new Set();
  for(const anchor of anchors){
    const connected=new Set([anchor.id]);let size;
    do{size=connected.size;for(const e of graph.edges.filter(e=>!e.memo))if(connected.has(e.from)||connected.has(e.to)){connected.add(e.from);connected.add(e.to);}}while(size!==connected.size);
    const roles=new Set(graph.nodes.filter(n=>connected.has(n.id)).map(n=>n.span?.label||n.role)),group=[...connected].sort()[0];
    for(const item of AGENDA_ITEMS.filter(item=>!CARDS.explore.skipItems.includes(item.id)&&!roles.has(item.id))){
      const key=group+':'+item.id;if(explored.has(key))continue;explored.add(key);
      cards.push({id:`explore:${anchor.id}:${item.id}`,role:item.id,targetId:anchor.id,title:item.label,question:item.question,reason:CARDS.explore.reason,source:anchor.content,recommended:false});
    }
  }
  return cards;
}
