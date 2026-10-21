import {preparationGraph} from '../functions/preparation-graph.mjs';
import dagre from '../node_modules/@dagrejs/dagre/dist/dagre.esm.js';
import {resizeGraph,edgeRoute,dragPosition} from './graph.mjs';

export const openingGraph=preparationGraph;
export function layoutOpeningGraph(model,positions={},sizes={}){
  const graph=new dagre.graphlib.Graph({multigraph:true}).setGraph({rankdir:'LR',nodesep:44,ranksep:110,marginx:44,marginy:44}).setDefaultEdgeLabel(()=>({}));
  for(const node of model.nodes)graph.setNode(node.id,sizes[node.id]||{width:300,height:146});
  model.edges.forEach((edge,i)=>{if(graph.hasNode(edge.from)&&graph.hasNode(edge.to))graph.setEdge(edge.from,edge.to,{},String(i));});
  dagre.layout(graph);
  return resizeGraph({positions:new Map(model.nodes.map(node=>{const p=graph.node(node.id),saved=positions[node.id];return [node.id,{width:p.width,height:p.height,x:saved&&Number.isFinite(saved.x)&&saved.x>=0?saved.x:p.x-p.width/2,y:saved&&Number.isFinite(saved.y)&&saved.y>=0?saved.y:p.y-p.height/2}];}))});
}
export function mapControls(t,icon){return `<div class="cloud-map-controls" role="group" aria-label="${t('맵 배율')}"><button type="button" data-cloud-zoom="out" aria-label="${t('축소')}">${icon('minus')}</button><button type="button" data-cloud-zoom="reset" aria-label="${t('배율 100%로 복원')}"><span data-cloud-percent>100%</span></button><button type="button" data-cloud-zoom="in" aria-label="${t('확대')}">${icon('plus')}</button><button type="button" data-cloud-zoom="fit">${icon('fit')} ${t('전체 보기')}</button></div>`;}
export function mountOpeningGraph(root,model,positions={},view={}){
  if(!root?.querySelectorAll)return;
  const stage=root.querySelector('[data-cloud-stage]');if(!stage)return;
  const cards=[...stage.querySelectorAll('[data-cloud-node]')],sizes=Object.fromEntries(cards.map(el=>[el.dataset.cloudNode,{width:300,height:el.offsetHeight}]));
  const layout=layoutOpeningGraph(model,positions,sizes);
  const routes=[],moved=new Set(Object.keys(positions).filter(id=>layout.positions.has(id)));
  const firstView=view.zoom===undefined;let zoom=view.zoom||1;const surface=root.querySelector('[data-cloud-surface]'),controls=root.parentElement?.querySelector('.cloud-map-controls');
  function scale(){if(surface){surface.style.width=`${parseFloat(stage.style.width)*zoom}px`;surface.style.height=`${parseFloat(stage.style.height)*zoom}px`;stage.style.transform=`scale(${zoom})`;}if(controls){controls.querySelector('[data-cloud-percent]').textContent=`${Math.round(zoom*1000)/10}%`;controls.querySelector('[data-cloud-zoom="out"]').disabled=zoom<=.1;controls.querySelector('[data-cloud-zoom="in"]').disabled=zoom>=2;}view.zoom=zoom;}
  const draw=()=>{
    stage.style.width=`${Math.max(layout.width,...[...layout.positions.values()].map(p=>p.x+p.width+60))}px`;
    stage.style.height=`${Math.max(layout.height,...[...layout.positions.values()].map(p=>p.y+p.height+60))}px`;
    for(const card of cards){const p=layout.positions.get(card.dataset.cloudNode);card.style.left=`${p.x}px`;card.style.top=`${p.y}px`;}
    const svg=stage.querySelector('svg');svg.setAttribute('width',stage.style.width);svg.setAttribute('height',stage.style.height);
    // Edges keep the route computed at mount; only edges of nodes that were moved follow them, so nothing else shifts.
    svg.querySelector('g').innerHTML=model.edges.map((e,i)=>{const free=moved.has(e.from)||moved.has(e.to);if(!free&&!routes[i])routes[i]=edgeRoute(layout.positions.get(e.from),layout.positions.get(e.to),layout).path;return `<path ${e.temporary?'class="cloud-gap-edge" ':''}d="${free?edgeRoute(layout.positions.get(e.from),layout.positions.get(e.to)).path:routes[i]}" marker-end="url(#cloud-arrow)"/>`;}).join('');
    scale();
  };
  draw();
  // A meeting map opens zoomed out just enough to fit its width (not below 60%) so one option reads on one screen.
  if(firstView&&root.dataset?.meetingMap!==undefined&&root.clientWidth){const fit=(root.clientWidth-24)/parseFloat(stage.style.width);if(fit<1){zoom=Math.max(.6,fit);scale();}}
  root.scrollLeft=view.left||0;root.scrollTop=view.top||0;
  const zoomTo=value=>{const x=(root.scrollLeft+root.clientWidth/2)/zoom,y=(root.scrollTop+root.clientHeight/2)/zoom;zoom=Math.max(.001,Math.min(2,value));scale();root.scrollLeft=Math.max(0,x*zoom-root.clientWidth/2);root.scrollTop=Math.max(0,y*zoom-root.clientHeight/2);};
  controls?.addEventListener('click',e=>{const action=e.target.closest('[data-cloud-zoom]')?.dataset.cloudZoom;if(!action)return;zoomTo(action==='fit'?Math.min((root.clientWidth-24)/parseFloat(stage.style.width),(root.clientHeight-24)/parseFloat(stage.style.height)):action==='reset'?1:Math.max(.1,zoom+(action==='in'?.2:-.2)));});
  root.addEventListener('scroll',()=>{view.left=root.scrollLeft;view.top=root.scrollTop;});
  if(root.dataset?.meetingMap!==undefined){const selected=cards.find(card=>card.getAttribute('aria-pressed')==='true'),p=selected&&layout.positions.get(selected.dataset.cloudNode);if(p){root.scrollLeft=Math.max(0,p.x*zoom-(root.clientWidth-p.width*zoom)/2);root.scrollTop=Math.max(0,p.y*zoom-(root.clientHeight-p.height*zoom)/2);}}
  let drag=null,suppress=false;
  // Edges behave like strings: connected nodes follow only when their edge is pulled taut (its length at drag start).
  const center=p=>({x:p.x+p.width/2,y:p.y+p.height/2});
  root.addEventListener('pointerdown',e=>{const card=e.target.closest('[data-cloud-node]');if(!card||e.button!==0)return;const start=new Map([...layout.positions].map(([id,p])=>[id,{...p}]));drag={card,id:card.dataset.cloudNode,x:e.clientX,y:e.clientY,start,rest:model.edges.map(edge=>{const a=start.get(edge.from),b=start.get(edge.to);return a&&b?Math.hypot(center(a).x-center(b).x,center(a).y-center(b).y):0;}),pulled:new Set(),moved:false};card.setPointerCapture(e.pointerId);});
  root.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<5)return;drag.moved=true;
    const next=new Map([...drag.start].map(([id,p])=>[id,{...p}]));next.set(drag.id,dragPosition(drag.start.get(drag.id),dx,dy,zoom));
    const queue=[drag.id],seen=new Set(queue);
    while(queue.length){const u=queue.shift();model.edges.forEach((edge,i)=>{const v=edge.from===u?edge.to:edge.to===u?edge.from:null;if(!v||seen.has(v)||!next.has(v))return;const a=center(next.get(u)),p=next.get(v),b=center(p),d=Math.hypot(b.x-a.x,b.y-a.y),rest=drag.rest[i];if(d<=rest||!d)return;
      const k=rest/d;next.set(v,{...p,x:Math.max(0,a.x+(b.x-a.x)*k-p.width/2),y:Math.max(0,a.y+(b.y-a.y)*k-p.height/2)});seen.add(v);queue.push(v);});}
    drag.pulled=seen;for(const id of seen){layout.positions.set(id,next.get(id));moved.add(id);}for(const [id,p] of drag.start)if(!seen.has(id))layout.positions.set(id,{...p});draw();});
  const release=e=>{if(!drag)return;if(drag.moved){if(e.type==='pointercancel'){for(const [id,p] of drag.start)layout.positions.set(id,p);draw();}else for(const id of drag.pulled)positions[id]={...layout.positions.get(id)};suppress=true;}drag=null;};
  root.addEventListener('pointerup',release);root.addEventListener('pointercancel',release);
  root.addEventListener('click',e=>{if(suppress){e.preventDefault();e.stopPropagation();suppress=false;}},{capture:true});
  // Selecting a node re-renders the map; keep keyboard focus on the chosen node so arrow keys keep working.
  root.addEventListener('click',e=>{const card=e.target.closest('[data-cloud-node]');if(card)view.focusId=card.dataset.cloudNode;});
  root.addEventListener('keydown',e=>{const step={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[e.key];if(!step)return;
    const current=e.target.closest('[data-cloud-node]')||cards.find(c=>c.getAttribute('aria-pressed')==='true');
    if(current&&!e.shiftKey){const from=center(layout.positions.get(current.dataset.cloudNode)),[sx,sy]=step;
      const neighbors=[...new Set(model.edges.flatMap(edge=>edge.from===current.dataset.cloudNode?[edge.to]:edge.to===current.dataset.cloudNode?[edge.from]:[]))].filter(id=>{const p=layout.positions.get(id);if(!p)return false;const c=center(p),dx=c.x-from.x,dy=c.y-from.y;return sx?Math.sign(dx)===Math.sign(sx)&&Math.abs(dx)>=Math.abs(dy):Math.sign(dy)===Math.sign(sy)&&Math.abs(dy)>Math.abs(dx);});
      // Only an unambiguous single neighbor is selected; otherwise the key does nothing.
      if(neighbors.length===1){e.preventDefault();view.focusId=neighbors[0];cards.find(c=>c.dataset.cloudNode===neighbors[0])?.click();}return;}
    const card=e.target.closest('[data-cloud-node]');if(!card||!e.shiftKey)return;e.preventDefault();const id=card.dataset.cloudNode,p=dragPosition(layout.positions.get(id),...step,1);layout.positions.set(id,p);positions[id]={...p};moved.add(id);draw();});
  if(view.focusId){const target=cards.find(c=>c.dataset.cloudNode===view.focusId);delete view.focusId;target?.focus({preventScroll:false});}
}
