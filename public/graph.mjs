export const NODE_WIDTH = 248, NODE_HEIGHT = 146;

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

export function layoutGraph(nodes, edges, saved = {}) {
  const ranks=new Map(nodes.map(n=>[n.id,0]));
  const incoming=new Map(nodes.map(n=>[n.id,0])),outgoing=new Map(nodes.map(n=>[n.id,[]]));
  for(const e of edges) if(ranks.has(e.from)&&ranks.has(e.to)){incoming.set(e.to,incoming.get(e.to)+1);outgoing.get(e.from).push(e.to);}
  const queue=nodes.filter(n=>!incoming.get(n.id)).map(n=>n.id);
  for(let i=0;i<queue.length;i++) for(const id of outgoing.get(queue[i])) {
    ranks.set(id,Math.max(ranks.get(id),ranks.get(queue[i])+1));
    incoming.set(id,incoming.get(id)-1);if(!incoming.get(id))queue.push(id);
  }
  const groups=new Map();
  for(const n of nodes) {const rank=ranks.get(n.id);if(!groups.has(rank)) groups.set(rank,[]);groups.get(rank).push(n);}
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
  for(const n of nodes) {const p=saved[n.id];if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0)positions.set(n.id,{x:p.x,y:p.y});}
  return resizeGraph({positions});
}

export function resizeGraph(layout) {
  const points=[...layout.positions.values()];
  layout.width=Math.max(500,...points.map(p=>p.x+NODE_WIDTH+100));
  layout.height=Math.max(270,...points.map(p=>p.y+NODE_HEIGHT+100));
  return layout;
}

export function dragPosition(start,dx,dy,zoom) {
  return {x:Math.max(24,Math.min(100000,start.x+dx/zoom)),y:Math.max(24,Math.min(100000,start.y+dy/zoom))};
}

export function edgeRoute(a,b) {
  const dx=b.x-a.x,dy=b.y-a.y;
  const horizontal=Math.abs(dx)/(NODE_WIDTH+40)>=Math.abs(dy)/(NODE_HEIGHT+40);
  const direction=(horizontal?dx:dy)>=0?1:-1;
  const start={x:a.x+NODE_WIDTH/2,y:a.y+NODE_HEIGHT/2};
  const end={x:b.x+NODE_WIDTH/2,y:b.y+NODE_HEIGHT/2};
  const axis=horizontal?'x':'y',half=horizontal?NODE_WIDTH/2:NODE_HEIGHT/2;
  start[axis]+=direction*half;end[axis]-=direction*half;
  const bend=Math.max(0,Math.min(80,(Math.abs(horizontal?dx:dy)-half*2)/2));
  const c1={...start,[axis]:Math.max(0,start[axis]+direction*bend)};
  const c2={...end,[axis]:Math.max(0,end[axis]-direction*bend)};
  return {path:`M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`,
    label:{x:(start.x+3*c1.x+3*c2.x+end.x)/8,y:(start.y+3*c1.y+3*c2.y+end.y)/8}};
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
