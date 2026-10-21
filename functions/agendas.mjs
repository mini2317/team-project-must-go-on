import {preparationGraph} from './preparation-graph.mjs';
import {AGENDA_ITEMS} from './project-types.mjs';

// Explicit graph gaps and recorded decisions only; this is not a model recommendation.
export function agendaCards(opening,projectType){
  const graph=preparationGraph(opening,projectType),cards=[],addressed=new Set(graph.nodes.filter(n=>n.agenda&&n.decision?.status==='accepted').map(n=>n.agenda.targetId));
  for(const node of graph.nodes){
    if(node.kind==='memo'&&node.content.trim()){if(!addressed.has(node.id))cards.push({id:`memo:${node.id}`,role:'memo',targetId:node.id,title:'메모 이어서 이야기하기',question:'이 메모에서 이어서 이야기할 내용은 무엇인가요?',reason:'회의에서 나중에 이야기할 내용으로 남긴 메모예요.',source:node.content,recommended:true});continue;}
    if(node.temporary){
      let parent=graph.nodes.find(n=>n.id===node.anchor),seen=new Set([node.id]);
      while(parent&&!parent.content&&!seen.has(parent.id)){seen.add(parent.id);parent=graph.nodes.find(n=>n.id===(graph.edges.find(e=>e.to===parent.id)?.from));}
      const next=graph.nodes.find(n=>n.id===graph.edges.find(e=>e.from===node.id)?.to);
      cards.push({id:`gap:${node.id}`,role:node.role,targetId:node.id,fills:true,title:node.label,question:node.question,reason:node.role==='solution'&&next?.content?'현재 불편·피해와 기대효과 사이에 해결법이 연결되지 않았어요.':node.reason,source:parent?.content||parent?.source||'',sourceLabel:parent?.label||'관련 판단',...(next?.content?{next:{label:next.label,content:next.content}}:{}),recommended:true});
    }else if(node.content&&node.decision?.status==='deferred'&&!addressed.has(node.id)){
      const role=node.span?.label||'goal',item=AGENDA_ITEMS.find(item=>item.id===role);if(!item)continue;
      cards.push({id:`review:${node.id}`,role,targetId:node.id,title:'보류한 판단 다시 살펴보기',question:item.question,reason:node.reason||'회의에서 아직 채택 여부를 정하지 않은 내용이에요.',source:node.content,recommended:true});
    }
  }
  const anchors=graph.nodes.filter(n=>!n.temporary&&n.content&&(['problem','goal'].includes(n.span?.label)||n.kind==='purpose'));
  for(const anchor of anchors)for(const item of AGENDA_ITEMS.filter(item=>!['goal','memo'].includes(item.id)))cards.push({id:`explore:${anchor.id}:${item.id}`,role:item.id,targetId:anchor.id,title:item.label,question:item.question,reason:'이 판단에서 이어서 검토할 내용을 직접 선택했어요.',source:anchor.content,recommended:false});
  return cards;
}
