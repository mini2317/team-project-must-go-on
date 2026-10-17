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

export function layoutGraph(nodes, edges, saved = {}, sizes = {}) {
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
  const size=id=>sizes[id]||{width:NODE_WIDTH,height:NODE_HEIGHT};
  const groupHeight=group=>group.reduce((sum,n)=>sum+size(n.id).height+gap,-gap);
  const contentHeight=Math.max(0,...[...groups.values()].map(groupHeight));
  const positions=new Map();let x=padding;
  columns.forEach(rank=>{
    const group=groups.get(rank).sort((a,b)=>parentOrder(a)-parentOrder(b) || order.get(a.id)-order.get(b.id));
    let y=padding+(contentHeight-groupHeight(group))/2;
    for(const n of group){positions.set(n.id,{x,y,...(sizes[n.id]||{})});y+=size(n.id).height+gap;}
    x+=Math.max(...group.map(n=>size(n.id).width))+112;
  });
  for(const n of nodes) {const p=saved[n.id];if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0)Object.assign(positions.get(n.id),{x:p.x,y:p.y});}
  for(const n of nodes.filter(n=>n.temporary)) {
    const p=positions.get(n.id);
    while([...positions].some(([id,q])=>id!==n.id&&p.x<q.x+size(id).width+20&&p.x+size(n.id).width+20>q.x&&p.y<q.y+size(id).height+20&&p.y+size(n.id).height+20>q.y))p.y+=size(n.id).height+gap;
  }
  return resizeGraph({positions});
}

export function resizeGraph(layout) {
  const points=[...layout.positions.values()];
  layout.width=Math.max(500,...points.map(p=>p.x+(p.width??NODE_WIDTH)+100));
  layout.height=Math.max(270,...points.map(p=>p.y+(p.height??NODE_HEIGHT)+100));
  return layout;
}

export function dragPosition(start,dx,dy,zoom) {
  return {...start,x:Math.max(24,Math.min(100000,start.x+dx/zoom)),y:Math.max(24,Math.min(100000,start.y+dy/zoom))};
}

export function edgeRoute(a,b,layout) {
  const aw=a.width??NODE_WIDTH,ah=a.height??NODE_HEIGHT,bw=b.width??NODE_WIDTH,bh=b.height??NODE_HEIGHT;
  const dx=b.x+bw/2-a.x-aw/2,dy=b.y+bh/2-a.y-ah/2;
  const horizontal=Math.abs(dx)/((aw+bw)/2+40)>=Math.abs(dy)/((ah+bh)/2+40);
  const direction=(horizontal?dx:dy)>=0?1:-1;
  const start={x:a.x+aw/2,y:a.y+ah/2},end={x:b.x+bw/2,y:b.y+bh/2};
  const axis=horizontal?'x':'y',halfA=horizontal?aw/2:ah/2,halfB=horizontal?bw/2:bh/2;
  start[axis]+=direction*halfA;end[axis]-=direction*halfB;
  const bend=Math.max(0,Math.min(80,(Math.abs(horizontal?dx:dy)-halfA-halfB)/2));
  const c1={...start,[axis]:Math.max(0,start[axis]+direction*bend)};
  const c2={...end,[axis]:Math.max(0,end[axis]-direction*bend)};
  const curve={path:`M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`,
    label:{x:(start.x+3*c1.x+3*c2.x+end.x)/8,y:(start.y+3*c1.y+3*c2.y+end.y)/8}};
  if(!layout)return curve;
  const cards=[...layout.positions.values()].map(p=>({left:p.x-(p===a||p===b?0:12),right:p.x+(p.width??NODE_WIDTH)+(p===a||p===b?0:12),top:p.y-(p===a||p===b?0:12),bottom:p.y+(p.height??NODE_HEIGHT)+(p===a||p===b?0:12),endpoint:p===a||p===b}));
  const inside=(p,r)=>p.x>r.left+.001&&p.x<r.right-.001&&p.y>r.top+.001&&p.y<r.bottom-.001;
  const samples=Array.from({length:41},(_,i)=>{const t=i/40,u=1-t;return {x:u*u*u*start.x+3*u*u*t*c1.x+3*u*t*t*c2.x+t*t*t*end.x,y:u*u*u*start.y+3*u*u*t*c1.y+3*u*t*t*c2.y+t*t*t*end.y};});
  if(!cards.some(r=>!r.endpoint&&samples.some(p=>inside(p,r))))return curve;
  const out={...start,[axis]:Math.max(8,start[axis]+direction*52)},into={...end,[axis]:Math.max(8,end[axis]-direction*52)};
  const candidates=[];
  for(const x of [(out.x+into.x)/2,...cards.flatMap(r=>[Math.max(8,r.left-44),r.right+44])])candidates.push([start,out,{x,y:out.y},{x,y:into.y},into,end]);
  for(const y of [(out.y+into.y)/2,...cards.flatMap(r=>[Math.max(8,r.top-44),r.bottom+44])])candidates.push([start,out,{x:out.x,y},{x:into.x,y},into,end]);
  const distance=(p,q)=>Math.abs(p.x-q.x)+Math.abs(p.y-q.y);
  const clear=points=>points.every((p,i)=>!i||cards.every(r=>{
    const q=points[i-1];
    return p.x===q.x ? !(p.x>r.left+.001&&p.x<r.right-.001&&Math.max(p.y,q.y)>r.top+.001&&Math.min(p.y,q.y)<r.bottom-.001)
      : !(p.y>r.top+.001&&p.y<r.bottom-.001&&Math.max(p.x,q.x)>r.left+.001&&Math.min(p.x,q.x)<r.right-.001);
  }));
  const valid=candidates.filter(clear).map(points=>({points,cost:points.reduce((sum,p,i)=>sum+(i?distance(points[i-1],p):0),0)})).sort((a,b)=>a.cost-b.cost);
  if(!valid.length)return curve; // shortcut: 겹친 카드 사이에 통로가 없으면 원래 연결을 유지한다.
  const unique=valid[0].points.filter((p,i,all)=>!i||distance(p,all[i-1])>.001);
  const points=unique.filter((p,i,all)=>!i||i===all.length-1||!((p.x===all[i-1].x&&p.x===all[i+1].x)||(p.y===all[i-1].y&&p.y===all[i+1].y)));
  let path=`M ${points[0].x} ${points[0].y}`;
  for(let i=1;i<points.length-1;i++){
    const p=points[i],prev=points[i-1],next=points[i+1],radius=Math.min(10,distance(p,prev)/2,distance(p,next)/2);
    const before={x:p.x+Math.sign(prev.x-p.x)*radius,y:p.y+Math.sign(prev.y-p.y)*radius},after={x:p.x+Math.sign(next.x-p.x)*radius,y:p.y+Math.sign(next.y-p.y)*radius};
    path+=` L ${before.x} ${before.y} Q ${p.x} ${p.y} ${after.x} ${after.y}`;
  }
  path+=` L ${end.x} ${end.y}`;
  let remaining=points.reduce((sum,p,i)=>sum+(i?distance(points[i-1],p):0),0)/2,label=start;
  for(let i=1;i<points.length;i++){
    const prev=points[i-1],p=points[i],length=distance(prev,p);
    if(remaining<=length){label={x:prev.x+(p.x-prev.x)*remaining/length,y:prev.y+(p.y-prev.y)*remaining/length};break;}remaining-=length;
  }
  return {path,label};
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

export function withRecommendedGaps(graph,recommendations) {
  const nodes=[...graph.nodes],edges=[...graph.edges],ids=new Set(nodes.map(n=>n.id));
  for(const rec of recommendations) {
    const gap=rec.gap;
    if(!gap||!rec.targetIds.every(id=>ids.has(id))||ids.has(gap.id))continue;
    nodes.push({...gap,plannedAgendaId:rec.plannedAgendaId||null});ids.add(gap.id);edges.push(...gap.edges);
  }
  return {nodes,edges};
}
