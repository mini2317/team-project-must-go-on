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
  let zoom=view.zoom||1;const surface=root.querySelector('[data-cloud-surface]'),controls=root.parentElement?.querySelector('.cloud-map-controls');
  function scale(){if(surface){surface.style.width=`${parseFloat(stage.style.width)*zoom}px`;surface.style.height=`${parseFloat(stage.style.height)*zoom}px`;stage.style.transform=`scale(${zoom})`;}if(controls){controls.querySelector('[data-cloud-percent]').textContent=`${Math.round(zoom*1000)/10}%`;controls.querySelector('[data-cloud-zoom="out"]').disabled=zoom<=.1;controls.querySelector('[data-cloud-zoom="in"]').disabled=zoom>=2;}view.zoom=zoom;}
  const draw=()=>{
    stage.style.width=`${Math.max(layout.width,...[...layout.positions.values()].map(p=>p.x+p.width+60))}px`;
    stage.style.height=`${Math.max(layout.height,...[...layout.positions.values()].map(p=>p.y+p.height+60))}px`;
    for(const card of cards){const p=layout.positions.get(card.dataset.cloudNode);card.style.left=`${p.x}px`;card.style.top=`${p.y}px`;}
    const svg=stage.querySelector('svg');svg.setAttribute('width',stage.style.width);svg.setAttribute('height',stage.style.height);
    svg.querySelector('g').innerHTML=model.edges.map(e=>`<path ${e.temporary?'class="cloud-gap-edge" ':''}d="${edgeRoute(layout.positions.get(e.from),layout.positions.get(e.to),layout).path}" marker-end="url(#cloud-arrow)"/>`).join('');
    scale();
  };
  draw();
  root.scrollLeft=view.left||0;root.scrollTop=view.top||0;
  const zoomTo=value=>{const x=(root.scrollLeft+root.clientWidth/2)/zoom,y=(root.scrollTop+root.clientHeight/2)/zoom;zoom=Math.max(.001,Math.min(2,value));scale();root.scrollLeft=Math.max(0,x*zoom-root.clientWidth/2);root.scrollTop=Math.max(0,y*zoom-root.clientHeight/2);};
  controls?.addEventListener('click',e=>{const action=e.target.closest('[data-cloud-zoom]')?.dataset.cloudZoom;if(!action)return;zoomTo(action==='fit'?Math.min((root.clientWidth-24)/parseFloat(stage.style.width),(root.clientHeight-24)/parseFloat(stage.style.height)):action==='reset'?1:Math.max(.1,zoom+(action==='in'?.2:-.2)));});
  root.addEventListener('scroll',()=>{view.left=root.scrollLeft;view.top=root.scrollTop;});
  if(root.dataset?.meetingMap!==undefined){const selected=cards.find(card=>card.getAttribute('aria-pressed')==='true'),p=selected&&layout.positions.get(selected.dataset.cloudNode);if(p){root.scrollLeft=Math.max(0,p.x*zoom-(root.clientWidth-p.width*zoom)/2);root.scrollTop=Math.max(0,p.y*zoom-(root.clientHeight-p.height*zoom)/2);}}
  let drag=null,suppress=false;
  root.addEventListener('pointerdown',e=>{const card=e.target.closest('[data-cloud-node]');if(!card||e.button!==0)return;drag={card,id:card.dataset.cloudNode,x:e.clientX,y:e.clientY,start:{...layout.positions.get(card.dataset.cloudNode)},moved:false};card.setPointerCapture(e.pointerId);});
  root.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<5)return;drag.moved=true;layout.positions.set(drag.id,dragPosition(drag.start,dx,dy,zoom));draw();});
  const release=e=>{if(!drag)return;if(drag.moved){if(e.type==='pointercancel'){layout.positions.set(drag.id,drag.start);draw();}else positions[drag.id]={...layout.positions.get(drag.id)};suppress=true;}drag=null;};
  root.addEventListener('pointerup',release);root.addEventListener('pointercancel',release);
  root.addEventListener('click',e=>{if(suppress){e.preventDefault();e.stopPropagation();suppress=false;}},{capture:true});
  root.addEventListener('keydown',e=>{const card=e.target.closest('[data-cloud-node]'),step={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[e.key];if(!card||!e.shiftKey||!step)return;e.preventDefault();const id=card.dataset.cloudNode,p=dragPosition(layout.positions.get(id),...step,1);layout.positions.set(id,p);positions[id]={...p};draw();});
}
