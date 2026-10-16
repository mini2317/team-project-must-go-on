export const NODE_WIDTH = 248, NODE_HEIGHT = 146;
const ranks = {evidence:0,subject:1,context:1,observation:1,problem:2,solution:3,decision:4};

export function graphSlice(nodes, edges, problemId = 'all') {
  if (problemId === 'all' || !nodes.some(n=>n.id===problemId && n.type==='problem')) return {nodes,edges};
  const ids=new Set([problemId]);
  let changed=true;
  while(changed) {
    changed=false;
    for(const e of edges) if(ids.has(e.from) && !['supports','challenges'].includes(e.relation) && !ids.has(e.to)) {ids.add(e.to);changed=true;}
  }
  for(const e of edges) if(ids.has(e.to) && ['supports','challenges'].includes(e.relation)) ids.add(e.from);
  return {nodes:nodes.filter(n=>ids.has(n.id)),edges:edges.filter(e=>ids.has(e.from) && ids.has(e.to))};
}

export function layoutGraph(nodes, edges) {
  // shortcut: 유형별 고정 배치다. 실제 팀의 밀집 그래프에서 선이 복잡해지면 배치 알고리즘을 교체한다.
  const groups=new Map();
  for(const n of nodes) {const rank=ranks[n.type]??2;if(!groups.has(rank)) groups.set(rank,[]);groups.get(rank).push(n);}
  const columns=[...groups.keys()].sort((a,b)=>a-b);
  const order=new Map(nodes.map((n,i)=>[n.id,i]));
  const problemOrder=new Map(nodes.filter(n=>n.type==='problem').map((n,i)=>[n.id,i]));
  const parentOrder=n=>{
    const parents=edges.filter(e=>e.to===n.id && problemOrder.has(e.from)).map(e=>problemOrder.get(e.from));
    return parents.length?Math.min(...parents):order.get(n.id);
  };
  const gap=46, padding=62;
  const contentHeight=Math.max(1,...[...groups.values()].map(g=>g.length))*(NODE_HEIGHT+gap)-gap;
  const positions=new Map();
  columns.forEach((rank,column)=>{
    const group=groups.get(rank).sort((a,b)=>parentOrder(a)-parentOrder(b) || order.get(a.id)-order.get(b.id));
    const start=padding+(contentHeight-(group.length*(NODE_HEIGHT+gap)-gap))/2;
    group.forEach((n,i)=>positions.set(n.id,{x:padding+column*(NODE_WIDTH+112),y:start+i*(NODE_HEIGHT+gap)}));
  });
  const routes=edges.filter(e=>positions.has(e.from)&&positions.has(e.to)&&Math.abs(positions.get(e.from).x-positions.get(e.to).x)>NODE_WIDTH+113).length;
  return {positions,width:Math.max(500,columns.length*(NODE_WIDTH+112)-112+padding*2),height:contentHeight+padding*2+routes*26};
}

export function edgeRoute(a,b,index,layout) {
  if(Math.abs(a.x-b.x)>NODE_WIDTH+113) {
    const start={x:a.x+NODE_WIDTH,y:a.y+NODE_HEIGHT/2},end={x:b.x-5,y:b.y+NODE_HEIGHT/2};
    const left=start.x+36,right=end.x-36;
    const bottom=Math.max(...[...layout.positions.values()].map(p=>p.y+NODE_HEIGHT))+38+index*26;
    return {path:`M ${start.x} ${start.y} H ${left-12} Q ${left} ${start.y} ${left} ${start.y+12} V ${bottom-12} Q ${left} ${bottom} ${left+12} ${bottom} H ${right-12} Q ${right} ${bottom} ${right} ${bottom-12} V ${end.y+12} Q ${right} ${end.y} ${right+12} ${end.y} H ${end.x}`,label:{x:(left+right)/2,y:bottom},long:true};
  }
  const direction=b.x>a.x?1:-1;
  const start={x:a.x+(direction===1?NODE_WIDTH:0),y:a.y+NODE_HEIGHT/2};
  const end={x:b.x+(direction===1?0:NODE_WIDTH)-direction*5,y:b.y+NODE_HEIGHT/2};
  const middle=(start.x+end.x)/2;
  return {path:`M ${start.x} ${start.y} C ${middle} ${start.y}, ${middle} ${end.y}, ${end.x} ${end.y}`,label:{x:middle,y:(start.y+end.y)/2},long:false};
}

export function fitGraph(layout,width,height) {
  const zoom=Math.max(.05,Math.min(1,(width-48)/layout.width,(height-48)/layout.height));
  return {zoom,x:(width-layout.width*zoom)/2,y:(height-layout.height*zoom)/2};
}

export function withMissingElements(graph) {
  const nodes=[...graph.nodes],edges=[...graph.edges];
  for(const problem of graph.nodes.filter(n=>n.type==='problem')) {
    for(const [type,relation] of Object.entries({subject:'has_subject',context:'occurs_in',observation:'manifests_as'})) {
      if(edges.some(e=>e.from===problem.id && e.relation===relation)) continue;
      const id=`missing:${problem.id}:${type}`;
      nodes.push({id,type,title:{subject:'누가 겪는 문제인가요?',context:'언제·어디서 발생하나요?',observation:'어떤 점이 불편한가요?'}[type],temporary:true,parentId:problem.id});
      edges.push({from:problem.id,to:id,relation,temporary:true});
    }
  }
  return {nodes,edges};
}
