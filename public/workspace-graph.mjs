import {nodeProse} from './node-preview.mjs';
import {futureAgendas} from '../functions/agendas.mjs';
import {preparationGraph,nodeRole} from '../functions/preparation-graph.mjs';
import {NODE_TYPES,discussionDefinition} from '../functions/project-types.mjs';
import {nodeText,nodeDescription,renderNodeAssets} from './preparation-form.mjs';
import dagre from '../node_modules/@dagrejs/dagre/dist/dagre.esm.js';

const NODE_WIDTH=248,NODE_HEIGHT=146;
export function resizeGraph(layout) {
  const points=[...layout.positions.values()];
  layout.width=Math.max(500,...points.map(p=>p.x+(p.width??NODE_WIDTH)+100));
  layout.height=Math.max(270,...points.map(p=>p.y+(p.height??NODE_HEIGHT)+100));
  return layout;
}
export function dragPosition(start,dx,dy,zoom) {
  return {...start,x:Math.max(24,Math.min(100000,start.x+dx/zoom)),y:Math.max(24,Math.min(100000,start.y+dy/zoom))};
}
export const openingGraph=preparationGraph;
// The shared canvas never falls back to a member’s unreviewed preparation.
export const sharedGraph=(opening,projectType)=>openingGraph(opening&&{...opening,answers:[],mappings:[]},projectType);
// View-only DISCUSSION_CATALOG options; replacing a displayed gap never changes the underlying graph or its saved positions.
export function futureDiscussionGraph(graph,opening,projectType){
 const cards=futureAgendas(opening,projectType),replaced=new Map(),nodes=[];
 for(const card of cards){
  const id='future:'+card.id,definition=discussionDefinition(card);
  nodes.push({id,kind:'future-discussion',role:'future',temporary:true,label:card.title,content:card.question,futureAgenda:card,definition});
  if(card.fills)for(const target of card.targetIds||[card.targetId])if(graph.nodes.some(n=>n.id===target&&n.temporary))replaced.set(target,id);
 }
 const edges=graph.edges.map(e=>({...e,from:replaced.get(e.from)||e.from,to:replaced.get(e.to)||e.to,...(replaced.has(e.from)||replaced.has(e.to)?{future:true,direction:edgeDirection(graph,e)}:{})})).filter(e=>e.from!==e.to);
 for(const n of nodes){if(n.futureAgenda.fills)continue;const anchor=graph.nodes.find(p=>p.id===n.futureAgenda.targetId);if(anchor)edges.push({from:anchor.id,to:n.id,future:true,direction:n.definition.future.direction});}
 return {base:graph,nodes:[...graph.nodes.filter(n=>!replaced.has(n.id)),...nodes],edges:[...new Map(edges.map(e=>[e.from+'>'+e.to,e])).values()]};
}
export function trimGraphSpace(positions){
  if(!positions.size)return {x:0,y:0};
  const x=Math.min(...[...positions.values()].map(p=>p.x))-44,y=Math.min(...[...positions.values()].map(p=>p.y))-44;
  for(const p of positions.values()){p.x-=x;p.y-=y;}return {x,y};
}
// Placement describes where the target sits relative to the source; it never reverses the logical arrow.
export const edgeDirection=(model,edge)=>{
  const from=model.nodes.find(n=>n.id===edge.from),to=model.nodes.find(n=>n.id===edge.to);
  if(edge.future)return edge.direction;
  // A plain model (the record's preview in the wrap-up) reads left to right only: a tidy tree instead of the map's placements.
  if(model.plain)return 'right';
  if(edge.memo)return 'down';
  return (from?.topology?NODE_TYPES.nodes[nodeRole(from)]?.placement:NODE_TYPES.nodes[nodeRole(from)]?.legacyPlacement||NODE_TYPES.nodes[nodeRole(from)]?.placement)?.[nodeRole(to)]||'right';
};
export function layoutOpeningGraph(model,positions={},sizes={}){
  const graph=new dagre.graphlib.Graph({multigraph:true}).setGraph({rankdir:'LR',nodesep:44,ranksep:110,marginx:44,marginy:44}).setDefaultEdgeLabel(()=>({}));
  const horizontal=[],vertical=[];
  for(const node of model.nodes)graph.setNode(node.id,sizes[node.id]||{width:300,height:146});
  for(const [i,edge] of model.edges.entries()){
    if(!graph.hasNode(edge.from)||!graph.hasNode(edge.to))continue;const direction=edgeDirection(model,edge);
    if(['up','down'].includes(direction))vertical.push(direction==='down'?{from:edge.from,to:edge.to}:{from:edge.to,to:edge.from});
    else{const from=direction==='left'?edge.to:edge.from,to=direction==='left'?edge.from:edge.to;horizontal.push({from,to});graph.setEdge(from,to,{},String(i));}
  }
  dagre.layout(graph);
  const kept=id=>{const p=positions[id];return p&&Number.isFinite(p.x)&&p.x>=0&&Number.isFinite(p.y)&&p.y>=0;};
  const placed=new Map(model.nodes.map(node=>{const p=graph.node(node.id),saved=positions[node.id];return [node.id,{width:p.width,height:p.height,x:kept(node.id)?saved.x:p.x-p.width/2,y:kept(node.id)?saved.y:p.y-p.height/2}];}));
  // In one dagre column, a card with something hanging above it goes to the top and one with something below it to the
  // bottom, so a sibling never sits between a card and the card above it (2026-11-12, user report).
  const above=new Set(vertical.map(e=>e.to)),below=new Set(vertical.map(e=>e.from)),columnOf=new Map();
  for(const node of model.nodes)if(!kept(node.id)){const p=graph.node(node.id),k=Math.round(p.x);(columnOf.get(k)||columnOf.set(k,[]).get(k)).push(node.id);}
  for(const ids of columnOf.values())if(ids.length>1){let y=Math.min(...ids.map(id=>placed.get(id).y));const rank=id=>above.has(id)&&!below.has(id)?0:below.has(id)&&!above.has(id)?2:1;
    for(const id of [...ids].sort((a,b)=>rank(a)-rank(b)||placed.get(a).y-placed.get(b).y)){const p=placed.get(id);p.y=y;y+=p.height+44;}}
  // Horizontal chains move together when a branch or a piece of evidence belongs above/below them.
  const groups=[],groupOf=new Map();
  for(const node of model.nodes){
    if(groupOf.has(node.id))continue;const group={ids:new Set([node.id])};groups.push(group);const pending=[node.id];
    while(pending.length){const id=pending.pop();groupOf.set(id,group);for(const edge of horizontal){const near=edge.from===id?edge.to:edge.to===id?edge.from:null;if(near&&!group.ids.has(near)){group.ids.add(near);pending.push(near);}}}
  }
  const bounds=group=>{const boxes=[...group.ids].map(id=>placed.get(id));return {x:Math.min(...boxes.map(p=>p.x)),y:Math.min(...boxes.map(p=>p.y)),width:Math.max(...boxes.map(p=>p.x+p.width))-Math.min(...boxes.map(p=>p.x)),height:Math.max(...boxes.map(p=>p.y+p.height))-Math.min(...boxes.map(p=>p.y))};};
  const shift=(group,dx,dy)=>{for(const id of group.ids)if(!kept(id)){const p=placed.get(id);p.x+=dx;p.y+=dy;}};
  for(const group of groups){const saved=[...group.ids].find(kept);if(saved){const base=graph.node(saved),p=placed.get(saved);shift(group,p.x-(base.x-base.width/2),p.y-(base.y-base.height/2));}}
  const occupied=new Map([...placed].filter(([id])=>kept(id))),done=new Set(),columns=new Map(),lanes=new Map();let row=44;
  const incoming=group=>vertical.filter(e=>groupOf.get(e.to)===group&&groupOf.get(e.from)!==group);
  const overlaps=(a,b)=>a.x<b.x+b.width+24&&b.x<a.x+a.width+24&&a.y<b.y+b.height+24&&b.y<a.y+a.height+24;
  const avoid=(ids,move)=>{let hit;while((hit=[...ids].flatMap(id=>[...occupied].filter(([other,p])=>!ids.has(other)&&overlaps(placed.get(id),p)).map(([,p])=>p.y+p.height-placed.get(id).y+32)).sort((a,b)=>b-a)[0]))move(hit);};
  // shortcut: conflicting placement cycles use best-effort layout; use a constraint solver if strict placement becomes necessary.
  while(done.size<groups.length){
    const group=groups.find(g=>!done.has(g)&&incoming(g).every(e=>done.has(groupOf.get(e.from))))||groups.find(g=>!done.has(g));
    const saved=[...group.ids].some(kept),links=incoming(group).filter(e=>done.has(groupOf.get(e.from))),box=bounds(group);
    if(!saved){
      if(links.length){const key=links.map(e=>e.from).sort().join('|'),column=columns.get(key)||0;columns.set(key,column+1);
        const siblings=groups.filter(g=>incoming(g).map(e=>e.from).sort().join('|')===key).length;const dx=links.reduce((sum,e)=>{const a=placed.get(e.from),b=placed.get(e.to);return sum+a.x+a.width/2-b.x-b.width/2;},0)/links.length+(links.every(e=>nodeRole(model.nodes.find(n=>n.id===e.from))==='problem'&&(nodeRole(model.nodes.find(n=>n.id===e.to))==='solution'||model.nodes.find(n=>n.id===e.from)?.topology&&nodeRole(model.nodes.find(n=>n.id===e.to))==='effect'))?column-(siblings-1)/2:column%2)*(box.width+32),dy=Math.max(...links.map(e=>{const a=placed.get(e.from),b=placed.get(e.to);return a.y+a.height+72-b.y;}));shift(group,dx,dy);
      }else{
        // Cards that all sit above the same card (two mechanisms of one solution) share a row side by side; stacked in one column,
        // the lower one's arrow would run behind the upper one and read as a chain (2026-11-12, user report).
        const key=vertical.filter(e=>groupOf.get(e.from)===group&&groupOf.get(e.to)!==group).map(e=>groups.indexOf(groupOf.get(e.to))).sort().join('|'),lane=key&&lanes.get(key);
        if(lane){shift(group,lane.right+32-box.x,lane.y-box.y);lane.right+=32+box.width;}
        else{shift(group,44-box.x,row-box.y);if(key)lanes.set(key,{y:row,right:44+box.width});row+=box.height+44;}}
      avoid(group.ids,dy=>shift(group,0,dy));
    }else for(const id of group.ids)if(!kept(id)){const p=placed.get(id);p.x=Math.max(44,p.x);p.y=Math.max(44,p.y);avoid(new Set([id]),dy=>{p.y+=dy;});occupied.set(id,p);}
    for(const id of group.ids)occupied.set(id,placed.get(id));done.add(group);
  }
  // Centered branches can extend left of the canvas; normalize only a fresh automatic layout.
  if(![...placed.keys()].some(kept)&&[...placed.values()].some(p=>p.x<0||p.y<0))trimGraphSpace(placed);
  return resizeGraph({positions:placed});
}
const center=p=>({x:p.x+p.width/2,y:p.y+p.height/2});
// Drag physics: only edges pointing into the held card are elastic (they stretch up to a limit before pulling);
// edges leaving it and every other edge keep their length, so cards further along follow naturally. Cards push each other apart. The held card stays under the pointer; nothing else moves unless a limit is hit.
// ponytail: fixed slack, tune here if the strings feel too loose or too tight.
export const stretchLimit=rest=>rest+Math.min(120,rest*.3);
export function settleGraph(start,edges,fixedId,fixedPos,rest,{gap=32,iterations=40}={}){
  const p=new Map([...start].map(([id,v])=>[id,{...v}]));p.set(fixedId,{...fixedPos});
  const shift=(id,dx,dy)=>{if(id===fixedId)return;const v=p.get(id);v.x+=dx;v.y+=dy;};
  // Moves b by (dx,dy) and a by the opposite, splitting the correction when neither is held.
  const share=(a,b,dx,dy)=>{if(a===fixedId)shift(b,dx,dy);else if(b===fixedId)shift(a,-dx,-dy);else{shift(a,-dx/2,-dy/2);shift(b,dx/2,dy/2);}};
  const ids=[...p.keys()];
  for(let k=0;k<iterations;k++){
    let changed=false;
    edges.forEach((e,i)=>{const a=p.get(e.from),b=p.get(e.to);if(!a||!b)return;
      const ca=center(a),cb=center(b),d=Math.hypot(cb.x-ca.x,cb.y-ca.y),limit=e.to===fixedId?stretchLimit(rest[i]||0):rest[i]||0;if(rest[i]&&d>limit+.5){const over=d-limit;share(e.from,e.to,(ca.x-cb.x)/d*over,(ca.y-cb.y)/d*over);changed=true;}});
    for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const a=p.get(ids[i]),b=p.get(ids[j]);
      const ox=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)+gap,oy=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)+gap;if(ox<=.5||oy<=.5)continue;
      const ca=center(a),cb=center(b);if(ox<oy)share(ids[i],ids[j],(cb.x>=ca.x?1:-1)*ox,0);else share(ids[i],ids[j],0,(cb.y>=ca.y?1:-1)*oy);changed=true;}
    if(!changed)break;
  }
  // Cards pushed past the top/left edge bring the whole map back into view.
  const minX=Math.min(0,...[...p.values()].map(v=>v.x)),minY=Math.min(0,...[...p.values()].map(v=>v.y));
  if(minX<0||minY<0)for(const v of p.values()){v.x-=minX;v.y-=minY;}
  return p;
}
// An arrow whose curve would cross another card goes around it instead: out of its port, along a lane just past the cards
// it would hit, and into the target's port, with rounded corners (2026-11-12, user: long arrows ran behind cards).
export function routeAround(a,b,direction='right',cards=[]){
  // A card laid out beside its source (it also belongs to a horizontal chain) gets a side arrow, not one that leaves the
  // bottom and has to turn back.
  if(direction==='down'&&b.y<a.y+a.height||direction==='up'&&b.y+b.height>a.y)direction=b.x>=a.x+a.width?'right':b.x+b.width<=a.x?'left':direction;
  else if(direction==='right'&&b.x<a.x+a.width||direction==='left'&&b.x+b.width>a.x)direction=b.y>=a.y+a.height?'down':b.y+b.height<=a.y?'up':direction;
  const plain=fixedRoute(a,b,direction),vertical=direction==='up'||direction==='down',positive=direction==='right'||direction==='down',sign=positive?1:-1;
  // u: the arrow's main axis, v: across it
  const U=p=>vertical?{u:p.y,v:p.x,lu:p.height,lv:p.width}:{u:p.x,v:p.y,lu:p.width,lv:p.height};
  const nums=plain.match(/-?[\d.]+/g).map(Number),[sx,sy,c1x,c1y,c2x,c2y,ex,ey]=nums,at=(t,a0,a1,a2,a3)=>(1-t)**3*a0+3*(1-t)**2*t*a1+3*(1-t)*t**2*a2+t**3*a3;
  const inside=(x,y,p)=>x>p.x-6&&x<p.x+p.width+6&&y>p.y-6&&y<p.y+p.height+6;
  const hit=cards.filter(p=>p!==a&&p!==b&&Array.from({length:19},(_,i)=>(i+1)/20).some(t=>inside(at(t,sx,c1x,c2x,ex),at(t,sy,c1y,c2y,ey),p)));
  if(!hit.length)return plain;
  const s=vertical?{u:sy,v:sx}:{u:sx,v:sy},e=vertical?{u:ey,v:ex}:{u:ex,v:ey},us=s.u+sign*24,ue=e.u-sign*24;
  const lo=Math.min(...hit.map(p=>U(p).v))-28,hi=Math.max(...hit.map(p=>U(p).v+U(p).lv))+28;
  const lane=Math.abs(lo-s.v)+Math.abs(lo-e.v)<=Math.abs(hi-s.v)+Math.abs(hi-e.v)?lo:hi,r=12,d1=lane>s.v?1:-1,d2=e.v>lane?1:-1;
  const P=(u,v)=>vertical?`${v} ${u}`:`${u} ${v}`;
  return `M ${P(s.u,s.v)} L ${P(us-sign*r,s.v)} Q ${P(us,s.v)} ${P(us,s.v+d1*r)} L ${P(us,lane-d1*r)} Q ${P(us,lane)} ${P(us+sign*r,lane)} L ${P(ue-sign*r,lane)} Q ${P(ue,lane)} ${P(ue,lane+d2*r)} L ${P(ue,e.v-d2*r)} Q ${P(ue,e.v)} ${P(ue+sign*r,e.v)} L ${P(e.u,e.v)}`;
}
export function fixedRoute(a,b,direction='right'){
  const vertical=direction==='up'||direction==='down',positive=direction==='right'||direction==='down',sign=positive?1:-1;
  const start=vertical?{x:a.x+a.width/2,y:positive?a.y+a.height:a.y}:{x:positive?a.x+a.width:a.x,y:a.y+a.height/2};
  const end=vertical?{x:b.x+b.width/2,y:positive?b.y:b.y+b.height}:{x:positive?b.x:b.x+b.width,y:b.y+b.height/2};
  // A reused node may sit behind the source; do not inflate its return curve by that distance.
  const bend=Math.max(24,sign*(vertical?end.y-start.y:end.x-start.x)/2);
  return vertical?`M ${start.x} ${start.y} C ${start.x} ${start.y+sign*bend}, ${end.x} ${end.y-sign*bend}, ${end.x} ${end.y}`:`M ${start.x} ${start.y} C ${start.x+sign*bend} ${start.y}, ${end.x-sign*bend} ${end.y}, ${end.x} ${end.y}`;
}
// A node in the delete dialog keeps its canvas header, content and images.
// Card icons come from NODE_TYPES (an empty slot has its own); older nodes without a declared role keep the problem/solution mark of their type.
export const nodeIcon=n=>n.temporary?NODE_TYPES.empty.icon:n.kind==='question'?'session':NODE_TYPES.nodes[nodeRole(n)]?.icon||'problem';
export function nodeCard(n,{t,esc,icon},body=null){const role=n.span?.label||n.role;return `<div class="cloud-map-node ${n.kind}${role?' role-'+role:''} static-node"><span>${n.kind==='memo'?'':icon(nodeIcon(n))} ${t(n.label||'제안')}</span>${body??(n.temporary?'':`${nodeProse(nodeDescription(n),nodeRole(n),{esc})}${renderNodeAssets(n,{t,esc,icon,compact:true})}`)}</div>`;}
// Shared map tools (idea map, meeting, records): re-layout, then zoom.
export function mapControls(t,icon,extra=''){return `<div class="cloud-map-controls" role="group" aria-label="${t('맵 도구')}"><button type="button" class="map-align" data-workspace-action="graph-align">${icon('align')} ${t('맵 정렬')}</button>${extra}<span class="map-tools-gap"></span><button type="button" data-cloud-zoom="out" aria-label="${t('축소')}">${icon('minus')}</button><span data-cloud-percent>100%</span><button type="button" data-cloud-zoom="in" aria-label="${t('확대')}">${icon('plus')}</button><button type="button" data-cloud-zoom="reset" aria-label="${t('배율 100%로 복원')}" title="${t('배율 100%로 복원')}">${icon('refresh')}</button><button type="button" data-cloud-zoom="fit" aria-label="${t('전체 보기')}" title="${t('전체 보기')}">${icon('fit')}</button></div>`;}
export function mountOpeningGraph(root,model,positions={},view={},onDeselect=()=>{}){
  if(!root?.querySelectorAll)return;
  const stage=root.querySelector('[data-cloud-stage]');if(!stage)return;
  const cards=[...stage.querySelectorAll('[data-cloud-node]')],sizes=Object.fromEntries(cards.map(el=>[el.dataset.cloudNode,{width:300,height:el.offsetHeight}]));
  let layout=layoutOpeningGraph(model,positions,sizes),translationLayout=false,layoutChanged=()=>{},pendingLayout=null,viewChanged=()=>{};
  if(view.shared)for(const [id,p] of Object.entries(positions))if(layout.positions.has(id)&&Number.isFinite(p.x)&&Number.isFinite(p.y))Object.assign(layout.positions.get(id),{x:p.x,y:p.y});
  const add=model.nodes.find(n=>n.kind==='memo-add');if(add){const parent=layout.positions.get(add.parentId),p=layout.positions.get(add.id);p.x=parent.x+(parent.width-p.width)/2;p.y=Math.max(parent.y+parent.height+60,...[...layout.positions].filter(([id,v])=>id!==add.id&&Math.abs(v.x-p.x)<310).map(([,v])=>v.y+v.height+50));}
  // Projection positions stay in the canvas cache; they never create saved claims.
  for(const [id,p] of layout.positions)positions[id]={...p};
  const firstView=view.zoom===undefined;let zoom=view.zoom||1;const surface=root.querySelector('[data-cloud-surface]'),controls=root.parentElement?.querySelector('.cloud-map-controls');
  function scale(){const changed=view.zoom!==zoom;if(surface){surface.style.width=`${parseFloat(stage.style.width)*zoom}px`;surface.style.height=`${parseFloat(stage.style.height)*zoom}px`;stage.style.transform=`scale(${zoom})`;}if(controls){controls.querySelector('[data-cloud-percent]').textContent=`${Math.round(zoom*1000)/10}%`;controls.querySelector('[data-cloud-zoom="out"]').disabled=zoom<=.1;controls.querySelector('[data-cloud-zoom="in"]').disabled=zoom>=2;}view.zoom=zoom;if(changed)viewChanged();}
  const draw=()=>{
    stage.style.width=`${Math.max(1,...[...layout.positions.values()].map(p=>p.x+p.width+44))}px`;
    stage.style.height=`${Math.max(1,...[...layout.positions.values()].map(p=>p.y+p.height+44))}px`;
    for(const card of cards){const p=layout.positions.get(card.dataset.cloudNode);card.style.left=`${p.x}px`;card.style.top=`${p.y}px`;}
    for(const tools of stage.querySelectorAll('[data-meeting-tools]')){const p=layout.positions.get(tools.dataset.meetingTools);if(p){tools.style.left=p.x+'px';tools.style.top=(p.y+p.height+8)+'px';tools.style.width=p.width+'px';}}
    const svg=stage.querySelector('svg');svg.setAttribute('width',stage.style.width);svg.setAttribute('height',stage.style.height);
    // NODE_TYPES picks matching ports too, so dragging never flips an arrow to another side.
    svg.querySelector('g').innerHTML=model.edges.map(e=>`<path class="${[e.temporary?'cloud-gap-edge':'',e.rejected?'history-rejected-edge':'',e.context?'history-context-edge':'',e.future?'future-edge':'',e.memo?'memo-edge':''].filter(Boolean).join(' ')}" d="${routeAround(layout.positions.get(e.from),layout.positions.get(e.to),edgeDirection(model,e),[...layout.positions.values()])}" marker-end="url(#cloud-arrow)"/>`).join('');
    scale();
  };
  draw();
  // A meeting map opens zoomed out just enough to fit its width (not below 60%) so one option reads on one screen.
  if(firstView&&(root.dataset?.meetingMap!==undefined||root.dataset?.historyMap!==undefined||root.dataset?.wrapMap!==undefined)&&root.clientWidth){const fit=(root.clientWidth-24)/parseFloat(stage.style.width);if(fit<1){zoom=Math.max(.6,fit);scale();}}
  root.scrollLeft=view.left||0;root.scrollTop=view.top||0;
  // The meeting opens on the proposal under discussion, wherever it sits on the whole map.
  if(view.center&&layout.positions.has(view.center)){const p=layout.positions.get(view.center);root.scrollLeft=Math.max(0,p.x*zoom-root.clientWidth/4);root.scrollTop=Math.max(0,(p.y+p.height/2)*zoom-root.clientHeight/2);view.left=root.scrollLeft;view.top=root.scrollTop;}delete view.center;
  const zoomTo=value=>{const x=(root.scrollLeft+root.clientWidth/2)/zoom,y=(root.scrollTop+root.clientHeight/2)/zoom;zoom=Math.max(.001,Math.min(2,value));scale();root.scrollLeft=Math.max(0,x*zoom-root.clientWidth/2);root.scrollTop=Math.max(0,y*zoom-root.clientHeight/2);};
  // Fit frames the cards themselves (not the whole stage), so no empty strip is shown on any side.
  const fit=()=>{const boxes=[...layout.positions.values()];if(!boxes.length)return;const left=Math.min(...boxes.map(p=>p.x)),top=Math.min(...boxes.map(p=>p.y)),right=Math.max(...boxes.map(p=>p.x+p.width)),bottom=Math.max(...boxes.map(p=>p.y+p.height)),pad=24;
    zoom=Math.max(.1,Math.min(2,(root.clientWidth-pad*2)/(right-left),(root.clientHeight-pad*2-(controls?.offsetHeight?controls.offsetHeight+20:0))/(bottom-top)));scale();root.scrollLeft=Math.max(0,left*zoom-pad);root.scrollTop=Math.max(0,top*zoom-pad);};
  controls?.addEventListener('click',e=>{const action=e.target.closest('[data-cloud-zoom]')?.dataset.cloudZoom;if(!action)return;if(action==='fit'){fit();return;}zoomTo(action==='reset'?1:Math.max(.1,zoom+(action==='in'?.2:-.2)));});
  root.addEventListener('scroll',()=>{view.left=root.scrollLeft;view.top=root.scrollTop;viewChanged();});
  // Pinch (trackpad, or Ctrl/Cmd + wheel) zooms the map around the pointer instead of the whole page.
  const zoomAt=(value,clientX,clientY)=>{const box=root.getBoundingClientRect?.()||{left:0,top:0},ox=clientX-box.left,oy=clientY-box.top,x=(root.scrollLeft+ox)/zoom,y=(root.scrollTop+oy)/zoom;zoom=Math.max(.1,Math.min(2,value));scale();root.scrollLeft=Math.max(0,x*zoom-ox);root.scrollTop=Math.max(0,y*zoom-oy);};
  root.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();zoomAt(zoom*Math.exp(-e.deltaY*.01),e.clientX,e.clientY);},{passive:false});
  let pinchFrom=null;
  root.addEventListener('gesturestart',e=>{e.preventDefault();pinchFrom=zoom;});
  root.addEventListener('gesturechange',e=>{if(pinchFrom===null)return;e.preventDefault();zoomAt(pinchFrom*e.scale,e.clientX,e.clientY);});
  root.addEventListener('gestureend',e=>{e.preventDefault();pinchFrom=null;});
  if((root.dataset?.meetingMap!==undefined||root.dataset?.historyMap!==undefined||view.revealId)){const selected=view.revealId?cards.find(card=>card.dataset.cloudNode===view.revealId):cards.find(card=>card.getAttribute('aria-pressed')==='true'),p=selected&&layout.positions.get(selected.dataset.cloudNode);if(p){if(view.revealZoom){zoom=Math.min(1.15,Math.max(.4,(root.clientWidth-40)/p.width));scale();}root.scrollLeft=Math.max(0,p.x*zoom-(root.clientWidth-p.width*zoom)/2);root.scrollTop=Math.max(0,p.y*zoom-(root.clientHeight-p.height*zoom)/2);}delete view.revealId;delete view.revealZoom;}
  let drag=null,pan=null,suppress=false;
  // Edges behave like strings: connected nodes follow only when their edge is pulled taut (its length at drag start).
  // Pressing empty space and dragging pans the map; pressing a card drags the card.
  root.addEventListener('pointerdown',e=>{suppress=false;if(e.target.matches?.('textarea,input')||e.target.isContentEditable||e.target.closest?.('[data-workspace-action="image-open"]'))return;const card=e.target.closest('[data-cloud-node]');if(e.button!==0)return;
    if(!card){if(e.target.closest?.('button,a,select,input,textarea,form,label,[contenteditable]'))return;pan={x:e.clientX,y:e.clientY,left:root.scrollLeft,top:root.scrollTop,moved:false};root.classList?.add('is-panning');return;}const control=e.target.closest?.('button,a,input,textarea,select');if(control&&control!==card)return;e.preventDefault();const future=card.classList?.contains('future-discussion'),start=new Map([...layout.positions].filter(([id])=>future||!model.nodes.find(n=>n.id===id)?.futureAgenda).map(([id,p])=>[id,{...p}]));drag={card,future,id:card.dataset.cloudNode,x:e.clientX,y:e.clientY,start,rest:model.edges.filter(e=>!e.future).map(edge=>{const a=start.get(edge.from),b=start.get(edge.to);return a&&b?Math.hypot(center(a).x-center(b).x,center(a).y-center(b).y):0;}),pulled:new Set(),moved:false};card.setPointerCapture(e.pointerId);});
  root.addEventListener('pointermove',e=>{if((drag||pan)&&e.buttons===0){release(e);return;}if(pan){const dx=e.clientX-pan.x,dy=e.clientY-pan.y;if(!pan.moved&&Math.hypot(dx,dy)<4)return;pan.moved=true;root.scrollLeft=Math.max(0,pan.left-dx);root.scrollTop=Math.max(0,pan.top-dy);return;}if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<5)return;drag.moved=true;
    const point=dragPosition(drag.start.get(drag.id),dx,dy,zoom);drag.target=drag.future?new Map([...drag.start].map(([id,p])=>[id,id===drag.id?point:p])):settleGraph(drag.start,model.edges.filter(e=>!e.future),drag.id,point,drag.rest);
    drag.pulled=new Set([...drag.target].filter(([id,p])=>{const o=drag.start.get(id);return p.x!==o.x||p.y!==o.y;}).map(([id])=>id));ease(drag.target,drag.id);layoutChanged();});
  // Pulled cards glide toward where the strings put them rather than snapping there.
  let easing=null,goal=null,held=null;
  function ease(target,heldId){
    goal=target;held=heldId||null;
    if(held)layout.positions.set(held,{...target.get(held)});
    if(easing)return;
    const step=()=>{let moving=false;for(const [id,goalPos] of goal){const p=layout.positions.get(id);if(!p||id===held&&drag)continue;const dx=goalPos.x-p.x,dy=goalPos.y-p.y;if(Math.abs(dx)<.5&&Math.abs(dy)<.5){layout.positions.set(id,{...goalPos});continue;}moving=true;layout.positions.set(id,{...p,x:p.x+dx*.28,y:p.y+dy*.28});}
      draw();if(view.shared)layoutChanged();easing=moving?(globalThis.requestAnimationFrame||(fn=>setTimeout(fn,16)))(step):null;};
    if(globalThis.requestAnimationFrame)easing=requestAnimationFrame(step);else{for(const [id,p] of goal)layout.positions.set(id,{...p});draw();}
  }
  const release=e=>{if(pan){if(pan.moved){suppress=true;layoutChanged();}pan=null;root.classList?.remove('is-panning');return;}if(!drag)return;if(drag.moved){const target=e.type==='pointercancel'?drag.start:drag.target;if(!translationLayout||view.shared)for(const [id,p] of target)positions[id]={...p};ease(target);suppress=true;layoutChanged();}drag=null;if(pendingLayout){const next=pendingLayout;pendingLayout=null;receiveLayout(next);}};
  root.addEventListener('pointerup',release);root.addEventListener('pointercancel',release);root.addEventListener('lostpointercapture',release);
  root.addEventListener('dragstart',e=>{if(e.target.closest?.('[data-cloud-node]'))e.preventDefault();});
  root.addEventListener('click',e=>{if(suppress){e.preventDefault();e.stopPropagation();suppress=false;}},{capture:true});
  // Selecting a node re-renders the map; keep keyboard focus on the chosen node so arrow keys keep working.
  root.addEventListener('click',e=>{if(e.target.closest('[data-meeting-tools]'))return;const card=e.target.closest('[data-cloud-node]');if(card)view.focusId=card.dataset.cloudNode;else if(!e.target.closest('button,a,input,textarea,select')){delete view.focusId;delete view.revealId;onDeselect();}});
  root.addEventListener('keydown',e=>{if(e.target.matches?.('textarea,input')||e.target.isContentEditable)return;const step={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[e.key];if(!step)return;
    const current=e.target.closest('[data-cloud-node]')||cards.find(c=>c.getAttribute('aria-pressed')==='true');
    if(current&&!e.shiftKey){const from=center(layout.positions.get(current.dataset.cloudNode)),[sx,sy]=step;
      const neighbors=[...new Set(model.edges.flatMap(edge=>edge.from===current.dataset.cloudNode?[edge.to]:edge.to===current.dataset.cloudNode?[edge.from]:[]))].filter(id=>{const p=layout.positions.get(id);if(!p)return false;const c=center(p),dx=c.x-from.x,dy=c.y-from.y;return sx?Math.sign(dx)===Math.sign(sx)&&Math.abs(dx)>=Math.abs(dy):Math.sign(dy)===Math.sign(sy)&&Math.abs(dy)>Math.abs(dx);});
      // Only an unambiguous single neighbor is selected; otherwise the key does nothing.
      if(neighbors.length===1){e.preventDefault();view.focusId=neighbors[0];cards.find(c=>c.dataset.cloudNode===neighbors[0])?.click();}return;}
    const card=e.target.closest('[data-cloud-node]');if(!card||card.classList?.contains('future-discussion')||!e.shiftKey)return;e.preventDefault();const id=card.dataset.cloudNode,p=dragPosition(layout.positions.get(id),...step,1);layout.positions.set(id,p);if(!translationLayout)for(const [key,value] of layout.positions)positions[key]={...value};draw();});
  if(view.focusId){const target=cards.find(c=>c.dataset.cloudNode===view.focusId);delete view.focusId;target?.focus({preventScroll:false});}
  function receiveLayout(value){if(drag||pan){pendingLayout=value;return;}for(const [id,p] of Object.entries(value.positions||{}))if(typeof id==='string'&&id.length<=300&&Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&p.x>=0&&p.y>=0&&p.x<1000000&&p.y<1000000){const next={...layout.positions.get(id),x:p.x,y:p.y};Object.defineProperty(positions,id,{value:next,writable:true,enumerable:true,configurable:true});if(layout.positions.has(id))layout.positions.set(id,next);}draw();if(value.camera&&Number.isFinite(value.view?.zoom)&&value.view.zoom>=.1&&value.view.zoom<=2){zoom=value.view.zoom;scale();root.scrollLeft=Math.max(0,value.view.left||0);root.scrollTop=Math.max(0,value.view.top||0);}}
  return {root,dragging:()=>!!drag||!!pan,room:root.hasAttribute?.('data-meeting-map')?'meeting':root.hasAttribute?.('data-cloud-map')?'ideas':null,onLayout(fn){layoutChanged=fn;},onViewport(fn){viewChanged=fn;},shareLayout(value){view.shared=value;},snapshot:()=>({positions:Object.fromEntries(Object.entries({...positions,...Object.fromEntries(layout.positions)}).map(([id,p])=>[id,{x:p.x,y:p.y}])),view:{zoom,left:root.scrollLeft,top:root.scrollTop}}),receiveLayout,remeasure(translated=false){translationLayout=translated;const measured=Object.fromEntries(cards.map(el=>[el.dataset.cloudNode,{width:300,height:el.offsetHeight}]));layout=layoutOpeningGraph(model,translated&&!view.shared?{}:positions,measured);draw();}};
}
