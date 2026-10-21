import {preparationGraph} from './preparation-graph.mjs';
import {AGENDA_ITEMS,SESSION_DEFINITION} from './project-types.mjs';

const CARDS=SESSION_DEFINITION.agendaCards;

// Explicit graph gaps and recorded decisions only; this is not a model recommendation.
export function agendaCards(opening,projectType){
  const graph=preparationGraph(opening,projectType),cards=[],addressed=new Set(graph.nodes.filter(n=>n.agenda&&n.decision?.status==='accepted').map(n=>n.agenda.targetId));
  for(const node of graph.nodes){
    if(node.kind==='memo'&&node.content.trim()){if(!addressed.has(node.id))cards.push({id:`memo:${node.id}`,role:'memo',targetId:node.id,title:CARDS.memo.title,question:CARDS.memo.question,reason:CARDS.memo.reason,source:node.content,recommended:true});continue;}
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
  for(const anchor of anchors)for(const item of AGENDA_ITEMS.filter(item=>!CARDS.explore.skipItems.includes(item.id)))cards.push({id:`explore:${anchor.id}:${item.id}`,role:item.id,targetId:anchor.id,title:item.label,question:item.question,reason:CARDS.explore.reason,source:anchor.content,recommended:false});
  return cards;
}
