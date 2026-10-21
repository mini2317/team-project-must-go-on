import {preparationGraph} from './preparation-graph.mjs';
import {AGENDA_ITEMS,SESSION_DEFINITION} from './project-types.mjs';

const CARDS=SESSION_DEFINITION.agendaCards;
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
  const graph=preparationGraph(opening,projectType),cards=[],addressed=new Set(graph.nodes.filter(n=>n.agenda&&n.decision?.status==='accepted').map(n=>n.agenda.targetId));
  for(const node of graph.nodes){
    // Notes only become agendas when someone explicitly chooses a discussion type from the map.
    if(node.kind==='memo'){
      if(node.content.trim())for(const topic of MEMO_TOPICS){const item=AGENDA_ITEMS.find(i=>i.id===topic.role);cards.push({id:`memo:${node.id}:${topic.id}`,role:topic.role,targetId:node.id,title:topic.title,question:`${item.question}\n${node.content}`,reason:topic.description,source:node.content,directOnly:true,recommended:false});}
      continue;
    }
    if(node.temporary){
      let parent=graph.nodes.find(n=>n.id===node.anchor),seen=new Set([node.id]);
      while(parent&&!parent.content&&!seen.has(parent.id)){seen.add(parent.id);parent=graph.nodes.find(n=>n.id===(graph.edges.find(e=>e.to===parent.id)?.from));}
      const next=graph.nodes.find(n=>n.id===graph.edges.find(e=>e.from===node.id)?.to);
      cards.push({id:`gap:${node.id}`,role:node.role,targetId:node.id,fills:true,title:node.label,question:node.question,reason:node.role==='solution'&&next?.content?CARDS.solutionGapReason:node.reason,source:parent?.content||parent?.source||'',sourceLabel:parent?.label||'관련 판단',...(next?.content?{next:{label:next.label,content:next.content}}:{}),recommended:true});
    }else if(node.content&&node.decision?.status==='deferred'&&!addressed.has(node.id)){
      const role=node.span?.label||CARDS.review.defaultRole,item=AGENDA_ITEMS.find(item=>item.id===role);if(!item)continue;
      cards.push({id:`review:${node.id}`,role,targetId:node.id,title:CARDS.review.title,question:item.question,reason:node.reason||CARDS.review.reason,source:node.content,recommended:true});
    }
  }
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
