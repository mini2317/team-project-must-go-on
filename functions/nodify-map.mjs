// Picked nodification results as map additions (D234, wiki/nodification-pipeline.md). Pure, so the meeting wrap-up preview
// and meetings.finish build the same nodes. Every v6 type is a map role now; the memo path stays for
// a type without one. Links: nodify links between picked judgments, and from the map node a
// parent judgment was matched to ('same'/'update'). Only 'add' and 'new-type' proposals can be picked: the rest already sit
// on the map or were dropped in the record.
// v6 types are the service's node types (2026-11-10): one role each, ids kept from the earlier roles where they match.
export const ROLE_OF={'누구':['audience'],'불편':['problem'],'기존과 다른 점':['difference'],'만들 것':['solution'],'기능':['feature'],'작동 방식':['mechanism'],'기술':['technology'],'규칙':['rule'],'좋아지는 것':['effect'],'범위':['feasibility'],'확인 방법':['verification'],'확인 결과':['result'],'만들다 생긴 문제':['issue']};
export const pickable=(result,id)=>['add','new-type'].includes((result.proposals||[]).find(p=>p.node===id)?.kind);

// anchors: {clusterId: mapId} — where a group's top judgment hangs on the idea map: a recommended one or one the team
// picked (meetings.finish checks it is a map node the top may hang under).
export function nodifyAdditions(result,picks,newId,anchors={}){
  const prop=Object.fromEntries((result.proposals||[]).map(p=>[p.node,p])),chosen=result.nodes.filter(n=>picks.includes(n.id)&&pickable(result,n.id));
  const ids=Object.fromEntries(chosen.map(n=>[n.id,newId(ROLE_OF[n.type]?.[0]?'node':'memo',n.id)])),memo=new Set(chosen.filter(n=>!ROLE_OF[n.type]?.[0]).map(n=>ids[n.id]));
  const at=id=>ids[id]||(['same','update'].includes(prop[id]?.kind)?prop[id].mapId:null),nodes={},memos={};
  for(const n of chosen){
    const c=(result.clusters||[]).find(c=>c.top===n.id),anchor=c&&typeof anchors[c.id]==='string'?anchors[c.id]:null;
    const parents=[...new Set([...result.links.filter(l=>l.to===n.id).map(l=>at(l.from)),anchor].filter(id=>id&&!memo.has(id)))],role=ROLE_OF[n.type]?.[0];
    if(role)nodes[ids[n.id]]={role,content:n.text,from:parents,to:[]};
    else memos[ids[n.id]]={content:`${n.type}: ${n.text}`,parentId:parents[0]||null};
  }
  return {nodes,memos};
}
