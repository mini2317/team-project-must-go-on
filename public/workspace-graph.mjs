import {PREPARATION_ITEMS,preparationItems} from '../functions/project-types.mjs';
import {layoutGraph,edgeRoute,dragPosition} from './graph.mjs';

// With viewerUid, the map is a private preview of the viewer's own preparation: nothing is official before a meeting.
export function openingGraph(opening,projectType,viewerUid,preview=false){
  if(!opening)return {nodes:[],edges:[]};
  const shared=!preview&&opening.sharedMappings?.length;
  if(shared)opening={...opening,mappings:opening.sharedMappings,answers:[]};
  else if(viewerUid){
    const own=opening.answers?.find(a=>a.uid===viewerUid);
    const mine=own?.preparation&&!['write','paused'].includes(own.preparation.stage)?[{id:'mine',uid:viewerUid,content:own.content,revision:own.revision,preparation:own.preparation,preview:true}]:[];
    opening={...opening,mappings:mine,answers:(opening.answers||[]).filter(a=>a.uid===viewerUid)};
  }
  if(projectType==='problem-solving'||opening.schema==='purpose-v1'){
    const nodes=[],edges=[];
    const latest=new Map();
    for(const mapping of opening.mappings||[])if(mapping.preparation.schema==='purpose-v1'&&(!latest.has(mapping.uid)||mapping.revision>latest.get(mapping.uid).revision))latest.set(mapping.uid,mapping);
    // Older revisions of the same member's mapping are kept in storage but not drawn again.
    for(const mapping of opening.mappings||[]){
      if(mapping.preparation.schema==='purpose-v1'&&latest.get(mapping.uid)!==mapping)continue;
      if(shared&&mapping.decision?.status==='rejected')continue;
      const prep=mapping.preparation,purpose=prep.schema==='purpose-v1',id=`${purpose?'purpose':'problem'}:${mapping.id}`,base={schema:prep.schema||null,uid:mapping.uid,revision:mapping.revision,source:mapping.content,reason:prep.reason,meetingId:mapping.meetingId||null};
      nodes.push({id,type:'problem',kind:purpose?'purpose':'problem',label:shared?(mapping.decision?.status==='accepted'?'팀이 채택한 방향':'보류한 방향'):mapping.preview?'내 준비 · 미리보기':purpose?'프로젝트 방향 · 초안':'문제 초안 · 미확정',content:(purpose?prep.statement:prep.problem)||mapping.content,...base,...(shared?{decision:mapping.decision,reason:mapping.decision?.reason||prep.reason}: {})});
      // Children are listed in item order (goal, importance, solution, evidence) so edges from the anchor do not cross.
      const ROLE_ORDER=['who','when','what',...PREPARATION_ITEMS.map(item=>item.id)],children=[];
      for(const [i,span] of prep.spans.entries()){
        const content=mapping.content.slice(span.start,span.end);if(!content.trim())continue;
        children.push({order:ROLE_ORDER.indexOf(span.label),start:span.start,node:{id:`${id}:${span.label}:${i}`,kind:'element',label:{who:'대상',when:'상황',what:'불편',goal:'해결·달성하려는 것',importance:'중요한 이유',solution:'해결법',evidence:'자료'}[span.label],content,span,...base,...(shared?{decision:mapping.nodeDecisions?.[`${id}:${span.label}:${i}`]||mapping.decision,reason:mapping.nodeDecisions?.[`${id}:${span.label}:${i}`]?.reason||mapping.decision?.reason||prep.reason}: {})},relation:{who:'has_subject',when:'occurs_in',what:'manifests_as',goal:'describes_goal',importance:'has_importance',solution:'has_solution',evidence:'has_material'}[span.label]});
      }
      // Only explicit preparation roles are checked; this does not infer missing meaning from prose. Excluded items get no placeholder.
      const modes=preparationItems(mapping.requirements||opening.requirements);
      if(purpose&&latest.get(mapping.uid)===mapping)for(const {id:role,label,question,reason,relation} of PREPARATION_ITEMS.filter(item=>(opening.requirements||['goal','importance'].includes(item.id))&&modes[item.id]!=='later'))if(!prep.spans.some(span=>span.label===role&&mapping.content.slice(span.start,span.end).trim()))
        children.push({order:ROLE_ORDER.indexOf(role),start:Infinity,node:{id:`gap:${id}:${role}`,kind:'gap',temporary:true,label,content:'',role,question,reason,anchor:id,ownerUid:mapping.uid,mode:modes[role]},relation,temporary:true});
      for(const child of children.sort((x,y)=>x.order-y.order||x.start-y.start)){nodes.push(child.node);edges.push({from:id,to:child.node.id,relation:child.relation,...(child.temporary?{temporary:true}:{})});}
    }
    if(projectType==='game')for(const answer of opening.answers.filter(a=>!a.preparation&&a.content?.trim()))nodes.push({id:`answer:${answer.uid}`,kind:'proposal',label:'이전 제안 · 미확정',content:answer.content,uid:answer.uid,revision:answer.revision,updatedAt:answer.updatedAt});
    return {nodes,edges};
  }
  const nodes=[{id:'opening-question',kind:'question',content:opening.question},...opening.answers.filter(a=>a.content?.trim()).map(a=>({id:`answer:${a.uid}`,kind:'proposal',content:a.content,uid:a.uid,revision:a.revision,updatedAt:a.updatedAt}))];
  return {nodes,edges:nodes.slice(1).map(n=>({from:nodes[0].id,to:n.id,relation:'responds'}))};
}
export function mountOpeningGraph(root,model,positions={}){
  if(!root?.querySelectorAll)return;
  const stage=root.querySelector('[data-cloud-stage]');if(!stage)return;
  const cards=[...stage.querySelectorAll('[data-cloud-node]')],sizes=Object.fromEntries(cards.map(el=>[el.dataset.cloudNode,{width:300,height:el.offsetHeight}]));
  const layout=layoutGraph(model.nodes,model.edges,positions,sizes);
  const draw=()=>{
    stage.style.width=`${Math.max(layout.width,...[...layout.positions.values()].map(p=>p.x+p.width+60))}px`;
    stage.style.height=`${Math.max(layout.height,...[...layout.positions.values()].map(p=>p.y+p.height+60))}px`;
    for(const card of cards){const p=layout.positions.get(card.dataset.cloudNode);card.style.left=`${p.x}px`;card.style.top=`${p.y}px`;}
    const svg=stage.querySelector('svg');svg.setAttribute('width',stage.style.width);svg.setAttribute('height',stage.style.height);
    svg.querySelector('g').innerHTML=model.edges.map(e=>`<path ${e.temporary?'class="cloud-gap-edge" ':''}d="${edgeRoute(layout.positions.get(e.from),layout.positions.get(e.to),layout).path}" marker-end="url(#cloud-arrow)"/>`).join('');
  };
  draw();
  if(root.dataset?.meetingMap!==undefined){const selected=cards.find(card=>card.getAttribute('aria-pressed')==='true'),p=selected&&layout.positions.get(selected.dataset.cloudNode);if(p){root.scrollLeft=Math.max(0,p.x-(root.clientWidth-p.width)/2);root.scrollTop=Math.max(0,p.y-(root.clientHeight-p.height)/2);}}
  let drag=null,suppress=false;
  root.addEventListener('pointerdown',e=>{const card=e.target.closest('[data-cloud-node]');if(!card||e.button!==0)return;drag={card,id:card.dataset.cloudNode,x:e.clientX,y:e.clientY,start:{...layout.positions.get(card.dataset.cloudNode)},moved:false};card.setPointerCapture(e.pointerId);});
  root.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<5)return;drag.moved=true;layout.positions.set(drag.id,dragPosition(drag.start,dx,dy,1));draw();});
  const release=e=>{if(!drag)return;if(drag.moved){if(e.type==='pointercancel'){layout.positions.set(drag.id,drag.start);draw();}else positions[drag.id]={...layout.positions.get(drag.id)};suppress=true;}drag=null;};
  root.addEventListener('pointerup',release);root.addEventListener('pointercancel',release);
  root.addEventListener('click',e=>{if(suppress){e.preventDefault();e.stopPropagation();suppress=false;}},{capture:true});
  root.addEventListener('keydown',e=>{const card=e.target.closest('[data-cloud-node]'),step={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[e.key];if(!card||!e.shiftKey||!step)return;e.preventDefault();const id=card.dataset.cloudNode,p=dragPosition(layout.positions.get(id),...step,1);layout.positions.set(id,p);positions[id]={...p};draw();});
}
