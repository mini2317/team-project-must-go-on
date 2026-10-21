import {preparationItems,answerKey,FORM_SCHEMA,isPreparationSchema,preparationDefinition,formPreparationItems} from '../functions/project-types.mjs';
import dagre from '../node_modules/@dagrejs/dagre/dist/dagre.esm.js';
import {resizeGraph,edgeRoute,dragPosition} from './graph.mjs';

// With viewerUid, the map is a private preview of the viewer's own preparation: nothing is official before a meeting.
export function openingGraph(opening,projectType,viewerUid,preview=false){
  if(!opening)return {nodes:[],edges:[]};
  const shared=!preview&&opening.sharedMappings?.length;
  if(shared)opening={...opening,mappings:opening.sharedMappings,answers:[]};
  else if(viewerUid){
    const mine=(opening.answers||[]).filter(a=>a.uid===viewerUid&&a.preparation&&!['write','paused'].includes(a.preparation.stage)).map(a=>({...a,id:a.proposalId?`mine:${a.proposalId}`:'mine',preview:true}));
    opening={...opening,mappings:mine,answers:(opening.answers||[]).filter(a=>a.uid===viewerUid)};
  }
  if(projectType==='problem-solving'||opening.schema==='purpose-v1'){
    const nodes=[],edges=[];
    const latest=new Map();
    for(const mapping of opening.mappings||[])if(isPreparationSchema(mapping.preparation.schema)&&(!latest.has(answerKey(mapping))||mapping.revision>latest.get(answerKey(mapping)).revision))latest.set(answerKey(mapping),mapping);
    // Older revisions of the same member's mapping are kept in storage but not drawn again.
    for(const mapping of opening.mappings||[]){
      if(isPreparationSchema(mapping.preparation.schema)&&latest.get(answerKey(mapping))!==mapping)continue;
      if(shared&&mapping.decision?.status==='rejected')continue;
      const prep=mapping.preparation,purpose=isPreparationSchema(prep.schema),form=prep.schema===FORM_SCHEMA,id=`${purpose?'purpose':'problem'}:${mapping.id}`,base={schema:prep.schema||null,...(mapping.proposalId?{proposalId:mapping.proposalId}:{}),uid:mapping.uid,revision:mapping.revision,source:mapping.content,reason:prep.reason,meetingId:mapping.meetingId||null};
      nodes.push({id,type:form?'proposal':'problem',kind:form?'proposal':purpose?'purpose':'problem',label:form?'제안 묶음':shared?(mapping.decision?.status==='accepted'?'팀이 채택한 방향':'보류한 방향'):mapping.preview?'내 준비 · 미리보기':purpose?'프로젝트 방향 · 초안':'문제 초안 · 미확정',content:form?'':(purpose?prep.statement:prep.problem)||mapping.content,...base,...(shared?{decision:mapping.decision,reason:mapping.decision?.reason||prep.reason}: {})});
      // Children are listed in item order (goal, importance, solution, evidence) so edges from the anchor do not cross.
      const definition=preparationDefinition(prep.schema),ROLE_ORDER=['who','when','what',...definition.map(item=>item.id)],children=[];
      for(const [i,span] of prep.spans.entries()){
        const content=mapping.content.slice(span.start,span.end);if(!content.trim())continue;
        children.push({order:ROLE_ORDER.indexOf(span.label),start:span.start,node:{id:`${id}:${span.label}:${i}`,kind:'element',...(form?{type:definition.find(item=>item.id===span.label)?.type}:{}),label:definition.find(item=>item.id===span.label)?.label||{who:'대상',when:'상황',what:'불편',goal:'해결·달성하려는 것',importance:'해결이 필요한 이유',solution:'해결법',evidence:'자료'}[span.label],content,span,...base,...(shared?{decision:mapping.nodeDecisions?.[`${id}:${span.label}:${i}`]||mapping.decision,reason:mapping.nodeDecisions?.[`${id}:${span.label}:${i}`]?.reason||mapping.decision?.reason||prep.reason}: {})},relation:definition.find(item=>item.id===span.label)?.relation||{who:'has_subject',when:'occurs_in',what:'manifests_as',goal:'describes_goal',importance:'has_importance',solution:'has_solution',evidence:'has_material'}[span.label]});
      }
      // Only explicit preparation roles are checked; this does not infer missing meaning from prose. Excluded items get no placeholder.
      const modes=(form?formPreparationItems:preparationItems)(mapping.requirements||opening.requirements);
      if(purpose&&latest.get(answerKey(mapping))===mapping)for(const {id:role,label,question,reason,hint,relation} of definition.filter(item=>(opening.requirements||(form||['goal','importance'].includes(item.id)))&&modes[item.id]!=='later'))if(!prep.spans.some(span=>span.label===role&&mapping.content.slice(span.start,span.end).trim()))
        children.push({order:ROLE_ORDER.indexOf(role),start:Infinity,node:{id:`gap:${id}:${role}`,kind:'gap',temporary:true,label,content:'',role,question,reason:reason||hint,anchor:id,ownerUid:mapping.uid,proposalId:mapping.proposalId,mode:modes[role]},relation,temporary:true});
      for(const child of children.sort((x,y)=>x.order-y.order||x.start-y.start)){nodes.push(child.node);edges.push({from:id,to:child.node.id,relation:child.relation,...(child.temporary?{temporary:true}:{})});}
    }
    if(projectType==='game')for(const answer of opening.answers.filter(a=>!a.preparation&&a.content?.trim()))nodes.push({id:`answer:${answer.uid}`,kind:'proposal',label:'이전 제안 · 미확정',content:answer.content,uid:answer.uid,revision:answer.revision,updatedAt:answer.updatedAt});
    return {nodes,edges};
  }
  const nodes=[{id:'opening-question',kind:'question',content:opening.question},...opening.answers.filter(a=>a.content?.trim()).map(a=>({id:`answer:${a.uid}`,kind:'proposal',content:a.content,uid:a.uid,revision:a.revision,updatedAt:a.updatedAt}))];
  return {nodes,edges:nodes.slice(1).map(n=>({from:nodes[0].id,to:n.id,relation:'responds'}))};
}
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
