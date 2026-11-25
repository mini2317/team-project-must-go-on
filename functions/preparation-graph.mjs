import {focusedProblems} from './problem-choice.mjs';
import {preparationItems,answerKey,FORM_SCHEMA,AGENDA_SCHEMA,isPreparationSchema,preparationDefinition,formPreparationItems,formItems,isProblemTopology,isSolutionTopology,SESSION_DEFINITION,NODE_TYPES,agendaRoles} from './project-types.mjs';

// Graph rules (type constraints, plans, prompts) live in graph-rules.mjs; they are re-exported here for existing callers.
import {nodeRole,linked,typed} from './graph-rules.mjs';

const GRAPH=SESSION_DEFINITION.graph;
const supporting=role=>!!NODE_TYPES.nodes[role]?.attachesTo?.length;
const relationFor=(from,to)=>!typed(from,to)?'related':NODE_TYPES.nodes[from]?.attachesTo?.includes(to)?from==='evidence'?'supports':NODE_TYPES.nodes[from].relation:preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===to)?.relation;
export {nodeRole,parentRole,previousRoles,nextRoles,addable,linkable,linkPlan,retargetable,suggestedLinks,linkOptions,siblingLinks,additionPlan,draftPrompt} from './graph-rules.mjs';
// One 자료 page is one node: an optional description and its link, quote and file blocks.
// Older shapes still read: a single material is a page of one block, and 글 blocks become the description.
export function materialUrl(value){if(typeof value!=='string'||!/^https?:\/\/\S+$/i.test(value))return null;try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&url.hostname?url:null;}catch{return null;}}
export function materialPage(entry){
  if(!entry)return undefined;const blocks=entry.blocks||(entry.kind?[entry]:[]);
  const text=[entry.blocks||!entry.kind?entry.text:'',...blocks.filter(b=>b.kind==='text').map(b=>b.text)].filter(v=>v?.trim()).join('\n');
  return {...(entry.title?{title:entry.title}:{}),...(text?{text}:{}),...(entry.id?{id:entry.id}:{}),...(entry.sourceId?{sourceId:entry.sourceId}:{}),...(entry.target?{target:{...entry.target}}:{}),...(entry.usage!==undefined?{usage:entry.usage}:{}),...(entry.category?{category:{...entry.category}}:{}),blocks:blocks.filter(b=>b.kind!=='text')};
}
// Sources are stored once; uses name the exact judgment. Completed records keep their own attachment snapshots.
export function graphResources(graph,stored={}){
  const sources=new Map(Object.entries(stored).map(([id,s])=>[id,{...s,id,uses:[]}]));
  // A 관련 자료 node on the map is used by the nodes it points at, not by itself (2026-11-21: the 자료실 listed a material as
  // linked to its own card).
  const usedBy=n=>{const to=(graph.edges||[]).filter(e=>e.from===n.id&&!e.memo).map(e=>graph.nodes.find(x=>x.id===e.to)).filter(x=>x&&x.material!==n.material);return nodeRole(n)==='evidence'&&to.length?to:[n];};
  for(const use of [...(graph.references||[]),...graph.nodes.filter(n=>n.material).flatMap(n=>usedBy(n).map(t=>({id:n.material.sourceId||n.material.id||'node:'+n.id,material:n.material,nodeId:t.id,label:t.label,content:t.content})))]){
    const page=materialPage(use.material),usage=page.usage,material={...(page.title?{title:page.title}:{}),...(page.text?{text:page.text}:{}),...(page.category?{category:page.category}:{}),blocks:page.blocks};if(!material.text&&!material.blocks.length&&usage)material.text=usage;const source=sources.get(use.id)||{id:use.id,material,revision:0,uses:[]};
    if(!source.uses.some(n=>n.nodeId===use.nodeId))source.uses.push({nodeId:use.nodeId,label:use.label,content:use.content,...((use.usage??usage)!==undefined?{usage:use.usage??usage}:{})});sources.set(use.id,source);
  }
  return [...sources.values()];
}
function separateReferences(model,stored={},overrides={}){
  const references=[];for(const node of model.nodes)if(node.material){const id=node.material.sourceId||node.material.id||'node:'+node.id;if(stored[id]?.material)node.material={...stored[id].material,...(node.material.sourceId?{sourceId:node.material.sourceId}:{}),...(node.material.id?{id:node.material.id}:{}),...(node.material.target?{target:node.material.target}:{}),...(node.material.usage!==undefined?{usage:node.material.usage}:{})};}
  for(const node of model.nodes.filter(n=>n.role==='evidence'&&n.topology&&n.material)){
    const targets=model.edges.filter(e=>e.from===node.id&&!e.memo).map(e=>model.nodes.find(n=>n.id===e.to)).filter(Boolean),id=node.material.sourceId||node.material.id||'node:'+node.id,material=stored[id]?.material||node.material;
    for(const target of targets)if(!references.some(r=>r.id===id&&r.nodeId===target.id))references.push({id,material,nodeId:target.id,label:target.label,content:target.content,...(node.material.usage!==undefined?{usage:node.material.usage}:{})});
    model.nodes.splice(model.nodes.indexOf(node),1);model.edges=model.edges.filter(e=>e.from!==node.id&&e.to!==node.id);
  }
  for(const use of Object.values(overrides)){const existing=references.findIndex(r=>r.id===use.sourceId&&r.nodeId===use.nodeId),target=model.nodes.find(n=>n.id===use.nodeId&&!n.temporary),source=stored[use.sourceId];if(use.state==='attached'&&target&&source){const reference={id:use.sourceId,nodeId:target.id,label:target.label,content:target.content,material:source.material,...(use.usage!==undefined?{usage:use.usage}:{})};if(existing>=0)references[existing]=reference;else references.push(reference);}else if(existing>=0)references.splice(existing,1);}
  for(const use of references){const target=model.nodes.find(n=>n.id===use.nodeId);(target.evidence??=[]).push(use);}
  if(references.length)model.references=references;return model;
}
const materialOf=(prep,i)=>prep.materials&&prep.spans[i]?.label==='evidence'?materialPage(prep.materials[prep.spans.slice(0,i).filter(span=>span.label==='evidence').length]):undefined;
// Map link edits the owner made, applied over the drawn graph by time; a removed link stays removed until added again. Nodes are never touched.
export function applyMapLinks(model,links={},filled=new Map()){
  const real=id=>filled.get(id)?.id||id,has=id=>model.nodes.some(n=>n.id===id);
  for(const link of Object.values(links||{}).sort((a,b)=>(a.at||0)-(b.at||0))){
    const from=real(link.from),to=real(link.to);
    if(link.state==='removed'){for(let i=model.edges.length-1;i>=0;i--)if(!model.edges[i].memo&&model.edges[i].from===from&&model.edges[i].to===to)model.edges.splice(i,1);}
    else if(has(from)&&has(to)&&!linked(model,from,to))model.edges.push({from,to,relation:relationFor(nodeRole(model.nodes.find(n=>n.id===from)),nodeRole(model.nodes.find(n=>n.id===to)))});
  }
  return model;
}
// An empty slot is drawn once per place: it goes when a node of its role already sits between the same neighbors
// (a deleted sibling of a 해법 that is still there), or when another empty slot already does. Slots an answer is filling stay.
export function dedupeGaps(model){
  const place=id=>`${model.edges.filter(e=>!e.memo&&e.to===id).map(e=>e.from).sort()}>${model.edges.filter(e=>!e.memo&&e.from===id).map(e=>e.to).sort()}`;
  const filling=new Set(model.nodes.map(n=>n.fillTarget??n.agenda?.targetId).filter(Boolean)),taken=new Set(model.nodes.filter(n=>!n.temporary&&n.kind!=='memo').map(n=>`${nodeRole(n)}|${place(n.id)}`));
  for(const node of model.nodes.filter(n=>n.temporary)){
    const at=place(node.id),key=`${nodeRole(node)}|${at}`;
    if(nodeRole(node)!=='difference'){if(at==='>'||filling.has(node.id))continue;if(!taken.has(key)){taken.add(key);continue;}}
    for(let i=model.edges.length-1;i>=0;i--)if(model.edges[i].from===node.id||model.edges[i].to===node.id)model.edges.splice(i,1);
    for(const memo of model.nodes.filter(n=>n.kind==='memo'&&n.memo?.parentId===node.id))memo.memo={...memo.memo,parentId:null};
    model.nodes.splice(model.nodes.indexOf(node),1);
  }
  return model;
}
// Nodes the owner added on the map, with their links; a link whose other end is gone is dropped.
export function applyMapNodes(model,added={}){
  const items=preparationDefinition(AGENDA_SCHEMA),has=id=>model.nodes.some(n=>n.id===id);
  for(const [id,n] of Object.entries(added||{})){const item=items.find(i=>i.id===n.role);if(!item||has(id))continue;
    model.nodes.push(n.gap?{id,kind:'gap',temporary:true,label:item.label,content:'',role:n.role,question:item.question,reason:'추가한 노드 다음 단계가 비어 있어요.',added:true}:{id,kind:'element',label:item.label,content:n.content,role:n.role,...(n.meetingId?{meetingId:n.meetingId}:{}),...(n.source?{source:n.source}:{}),...(n.plan?{plan:true}:{}),...(n.topology?{topology:n.topology,scopeId:n.scopeId}:{}),uid:n.by,...(n.material?{material:n.material}:{}),...(n.personal?{personal:true}:{}),...(n.reason?{reason:n.reason}:{}),added:true});}
  for(const [id,n] of Object.entries(added||{})){if(!has(id))continue;
    for(const from of n.from||[])if(has(from))model.edges.push({from,to:id,relation:relationFor(nodeRole(model.nodes.find(n=>n.id===from)),n.role)});
    for(const to of n.to||[]){const target=model.nodes.find(x=>x.id===to);if(target)model.edges.push({from:id,to,relation:relationFor(n.role,nodeRole(target))});}}
  return model;
}

export function memoParents(model,id){
  const descendants=new Set([id]);let size;
  do{size=descendants.size;for(const edge of model.edges)if(descendants.has(edge.from))descendants.add(edge.to);}while(size!==descendants.size);
  return model.nodes.filter(n=>!descendants.has(n.id)&&n.kind!=='question'&&n.kind!=='memo-add');
}

// The live map and the completed snapshot use the same saved meeting content.
export const cardTargets=candidate=>candidate.preparation.spans.flatMap((span,i)=>span.label==='evidence'?[]:[{id:i?`purpose:${candidate.id}:${span.label}:${i}`:`purpose:${candidate.id}`,role:span.label,parent:span.parent,index:i}]);
export function meetingMappings(meeting){
  return meeting.candidates.map(candidate=>{
    const belongs=id=>id===`purpose:${candidate.id}`||id.startsWith(`purpose:${candidate.id}:`)||id.startsWith(`gap:purpose:${candidate.id}:`);
    return {...candidate,meetingId:meeting.id,requirements:meeting.requirements,question:meeting.question,
      decision:meeting.cardDecisions&&isSolutionTopology(candidate.preparation.topology)?{status:cardTargets(candidate).some(n=>meeting.decisions[n.id]?.status==='accepted')?'accepted':'rejected',reason:''}:meeting.decisions[`purpose:${candidate.id}`]||{status:'accepted',reason:''},
      nodeDecisions:Object.fromEntries(Object.entries(meeting.decisions).filter(([id])=>belongs(id))),
      edits:Object.fromEntries(Object.entries(meeting.edits||{}).filter(([id])=>belongs(id))),
      memos:Object.fromEntries(Object.entries(meeting.memos||{}).filter(([,memo])=>memo.candidateId===candidate.id)),
      removals:Object.fromEntries(Object.entries(meeting.removals||{}).filter(([id])=>belongs(id)||meeting.memos?.[id]?.candidateId===candidate.id)),
      ...(meeting.links?.[candidate.id]?{links:meeting.links[candidate.id]}:{})};
  });
}

// With viewerUid, the map is a private preview of the viewer's own preparation: nothing is official before a meeting.
// The idea map is a tree (2026-11-15, user: "나무로 가자"; 1.4% of labeled nodes had two parents): each node hangs under one
// node, the first link into it. Other links into it are kept and marked extra; the map does not draw them and the node's
// panel lists them as related nodes. Memo links do not count. Saved links are not changed.
// Empty slots (gap nodes) that are not tied to any real node are dropped from the map (2026-11-15, user: "가노드들만
// 남아있으면 걍 없애"): a group of nodes joined by links where every node is a gap. Stored nodes are not changed.
export function dropLoneGaps(model){
  const gap=n=>n.kind==='gap'&&n.temporary,ids=new Set(model.nodes.map(n=>n.id)),group=new Map(model.nodes.map(n=>[n.id,n.id]));
  const find=x=>group.get(x)===x?x:(group.set(x,find(group.get(x))),group.get(x));
  for(const e of model.edges)if(ids.has(e.from)&&ids.has(e.to))group.set(find(e.from),find(e.to));
  const real=new Set(model.nodes.filter(n=>!gap(n)).map(n=>find(n.id))),gone=new Set(model.nodes.filter(n=>gap(n)&&!real.has(find(n.id))).map(n=>n.id));
  if(!gone.size)return model;
  return {...model,nodes:model.nodes.filter(n=>!gone.has(n.id)),edges:model.edges.filter(e=>!gone.has(e.from)&&!gone.has(e.to))};
}
export function asTree(model){const placed=new Set();for(const e of model.edges){if(e.memo||e.alt)continue;if(placed.has(e.to))e.extra=true;else placed.add(e.to);}return model;}
export function preparationGraph(opening,projectType,viewerUid,preview=false){
  if(!opening)return {nodes:[],edges:[]};
  const shared=!preview&&(opening.sharedMappings?.length||Object.keys(opening.map?.memos||{}).length);
  if(shared){const accepted=d=>d?.status==='deferred'?{...d,status:'accepted',sourceStatus:'deferred'}:d;opening={...opening,mappings:(opening.sharedMappings||[]).map(m=>({...m,decision:accepted(m.decision),nodeDecisions:Object.fromEntries(Object.entries(m.nodeDecisions||{}).map(([id,d])=>[id,accepted(d)]))})),answers:[]};}
  else if(viewerUid){
    const mine=(opening.answers||[]).filter(a=>a.uid===viewerUid&&a.preparation&&!['write','paused'].includes(a.preparation.stage)).map(a=>({...a,id:a.proposalId?`mine:${a.proposalId}`:'mine',preview:true,...((a.agenda||opening.agenda)?{agenda:a.agenda||opening.agenda,roundId:opening.roundId}:{})}));
    opening={...opening,mappings:mine,answers:(opening.answers||[]).filter(a=>a.uid===viewerUid)};
  }
  if(projectType==='problem-solving'||opening.schema==='purpose-v1'){
    const nodes=[],edges=[];
    const latest=new Map();
    const key=m=>`${m.roundId||''}:${answerKey(m)}`;
    for(const mapping of opening.mappings||[])if(isPreparationSchema(mapping.preparation.schema)&&(!latest.has(key(mapping))||mapping.revision>latest.get(key(mapping)).revision))latest.set(key(mapping),mapping);
    // Older revisions of the same member's mapping are kept in storage but not drawn again.
    for(const mapping of opening.mappings||[]){
      if(isPreparationSchema(mapping.preparation.schema)&&latest.get(key(mapping))!==mapping)continue;
      if(shared&&mapping.decision?.status==='rejected')continue;
      const prep=mapping.preparation,purpose=isPreparationSchema(prep.schema),form=prep.schema===FORM_SCHEMA,id=`${purpose?'purpose':'problem'}:${mapping.id}`,base={schema:prep.schema||null,...(mapping.agenda?.scopeId?{scopeId:mapping.agenda.scopeId}:{}),...(prep.topology?{topology:prep.topology}:{}),...(mapping.proposalId?{proposalId:mapping.proposalId}:{}),uid:mapping.uid,revision:mapping.revision,source:mapping.content,reason:prep.reason,meetingId:mapping.meetingId||null};
      if(prep.schema===AGENDA_SCHEMA){
        if((isProblemTopology(prep.topology)||isSolutionTopology(prep.topology)||prep.topology==='verification-v1')){
          const own=prep.spans.map((span,i)=>{const role=span.label,item=preparationDefinition(AGENDA_SCHEMA).find(x=>x.id===role),decision=mapping.nodeDecisions?.[i?`${id}:${role}:${i}`:id]||mapping.decision;return {id:i?`${id}:${role}:${i}`:id,kind:'element',role,label:item.label,span,content:mapping.content.slice(span.start,span.end),...(prep.originals?.[i]?{original:prep.originals[i]}:{}),...base,...(span.referenceId?{referenceId:span.referenceId}:{}),contextAgenda:mapping.agenda,scopeId:mapping.agenda?.targetId||id,...(materialOf(prep,i)?{material:materialOf(prep,i)}:{}),...(shared?{decision}:{})};});
          if(prep.topology!=='verification-v1')for(const role of agendaRoles(mapping.agenda))if(!(prep.topology==='solution-details-v2'&&mapping.agenda?.modes?.[role]!=='required')&&!own.some(n=>n.role===role)){const item=preparationDefinition(AGENDA_SCHEMA).find(x=>x.id===role);if(item.since&&isProblemTopology(prep.topology))continue;own.push({id:`gap:${id}:${role}`,kind:'gap',temporary:true,role,label:item.label,question:item.question,content:'',...base,scopeId:mapping.agenda.targetId||id});}
          const problem=own.find(n=>n.role==='problem'),verification=own.find(n=>n.role==='verification'),technologies=own.filter(n=>n.role==='technology');nodes.push(...own);
          for(const n of own){let parent,direction='out';
            if(n.role==='evidence'){const at=n.material?.target;parent=own.filter(x=>x.role===(at?.role||'problem'))[at?.index||0];direction='in';}
            else if(isProblemTopology(prep.topology)){if(n===problem)continue;parent=problem;direction=supporting(n.role)?'in':'out';}
            else if(isSolutionTopology(prep.topology)){if(n.role==='technologyReason'){parent=technologies[n.span?.parent||0];direction='out';}else parent={id:mapping.agenda.targetId};}
            else if(prep.topology==='verification-v1'){if(n===verification){parent={id:mapping.agenda.targetId};direction='in';}else parent=verification;}
            if(parent)edges.push({...(direction==='in'?{from:n.id,to:parent.id}:{from:parent.id,to:n.id}),relation:n.role==='evidence'?'supports':n.role==='importance'?'motivates':NODE_TYPES.nodes[n.role]?.relation});
          }
          continue;
        }
        // One node per slot. The first keeps the proposal id; later slots of a sub-session get their own id, target and decision.
        const roles=agendaRoles(mapping.agenda),links=mapping.links??prep.links;let previous=[],current=[],role=null;
        for(const [i,span] of prep.spans.entries()){
          const item=preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===span.label);if(!item)continue;
          const nodeId=i?`${id}:${span.label}:${i}`:id,slot=roles.indexOf(span.label),decision=mapping.nodeDecisions?.[nodeId]||mapping.decision;
          // Entries of one slot are siblings; the next slot follows every one of them (해법 둘 → 같은 기대효과).
          if(span.label!=='evidence'&&span.label!==role){previous=current;current=[];role=span.label;}
          const material=materialOf(prep,i);if(span.label!=='evidence')current.push(nodeId);
          nodes.push({id:nodeId,kind:'element',label:item.label,content:mapping.content.slice(span.start,span.end),...(prep.originals?.[i]?{original:prep.originals[i]}:{}),role:span.label,span,...base,...(material?{material}:{}),agenda:mapping.agenda,fillTarget:mapping.agenda?.targetIds?.[slot]??mapping.agenda?.targetId,...(links?.length?{customLinks:true,...(span.label===prep.spans[0].label?{links}:{})}:{}),...(span.label!=='evidence'&&previous.length?{follows:span.parent!==undefined&&previous[span.parent]?[previous[span.parent]]:[...previous]}:{}),...(shared?{decision,reason:decision?.reason||prep.reason}:{})});
        }
        for(const evidence of nodes.filter(n=>n.id.startsWith(id)&&n.material?.target)){
          const target=nodes.filter(n=>(n.id===id||n.id.startsWith(id+':'))&&nodeRole(n)===evidence.material.target.role)[evidence.material.target.index];
          if(target){edges.push({from:evidence.id,to:target.id,relation:'supports'});evidence.evidenceAttached=true;}
        }
        continue;
      }
      // Form proposals have no content of their own, so no separate bundle node is drawn; the problem starts the chain.
      if(!form)nodes.push({id,role:'goal',kind:form?'proposal':purpose?'purpose':'problem',label:form?'제안 묶음':shared?(mapping.decision?.status==='accepted'?'팀이 채택한 방향':'보류한 방향'):mapping.preview?'내 준비 / 미리보기':purpose?'프로젝트 방향 / 초안':'문제 초안 / 미확정',content:form?'':(purpose?prep.statement:prep.problem)||mapping.content,...base,...(shared?{decision:mapping.decision,reason:mapping.decision?.reason||prep.reason}: {})});
      // Children are listed in item order (goal, importance, solution, evidence) so edges from the anchor do not cross.
      const definition=form?formItems(prep.topology):preparationDefinition(prep.schema),ROLE_ORDER=[...GRAPH.legacyRoles,...definition.map(item=>item.id)],children=[];
      for(const [i,span] of prep.spans.entries()){
        const content=mapping.content.slice(span.start,span.end);if(!content.trim())continue;
        const material=materialOf(prep,i);
        children.push({order:ROLE_ORDER.indexOf(span.label),start:span.start,node:{id:`${id}:${span.label}:${i}`,kind:'element',...(material?{material}:{}),role:span.label,label:definition.find(item=>item.id===span.label)?.label||GRAPH.legacyLabels[span.label],content,...(prep.originals?.[i]?{original:prep.originals[i]}:{}),span,...base,...(shared?{decision:mapping.nodeDecisions?.[`${id}:${span.label}:${i}`]||mapping.decision,reason:mapping.nodeDecisions?.[`${id}:${span.label}:${i}`]?.reason||mapping.decision?.reason||prep.reason}: {})},relation:opening.legacyTopology&&span.label==='importance'?'motivated_by':definition.find(item=>item.id===span.label)?.relation||GRAPH.legacyRelations[span.label]});
      }
      // Missing links stay visible even when this preparation deliberately stopped before them.
      const modes=(form?formPreparationItems:preparationItems)(mapping.requirements||opening.requirements);
      if(purpose&&latest.get(key(mapping))===mapping)for(const {id:role,label,question,reason,hint,relation} of definition.filter(item=>!item.since&&(!form||item.id!=='evidence'||modes.evidence==='required')&&(opening.requirements||(form||['goal','importance'].includes(item.id)))&&(modes[item.id]!=='later'||form&&GRAPH.formAlwaysShown.includes(item.id))))if(!prep.spans.some(span=>span.label===role&&mapping.content.slice(span.start,span.end).trim()))
        children.push({order:ROLE_ORDER.indexOf(role),start:Infinity,node:{id:`gap:${id}:${role}`,kind:'gap',temporary:true,label,content:'',role,...(prep.topology?{topology:prep.topology}:{}),question,reason:reason||hint,anchor:id,meetingId:mapping.meetingId||null,ownerUid:mapping.uid,proposalId:mapping.proposalId,mode:modes[role]},relation,temporary:true});
      children.sort((x,y)=>x.order-y.order||x.start-y.start);nodes.push(...children.map(c=>c.node));
      if(form&&isProblemTopology(prep.topology)){
        const problem=children.find(c=>nodeRole(c.node)==='problem');
        if(problem)for(const child of children.filter(c=>c!==problem)){
          const role=nodeRole(child.node),target=role==='evidence'?child.node.material?.target:null;
          const parent=target?children.filter(c=>nodeRole(c.node)===target.role)[target.index]:problem;
          if(!parent)continue;
          edges.push({...(role==='importance'||role==='evidence'?{from:child.node.id,to:parent.node.id}:{from:parent.node.id,to:child.node.id}),relation:role==='evidence'?'supports':child.relation,...(child.temporary||parent.temporary?{temporary:true}:{})});
          if(child.node.temporary)child.node.anchor=parent.node.id;
        }
      }else if(form){
        let previous=[];
        for(const role of opening.legacyTopology?['problem','importance','solution','effect']:NODE_TYPES.order){
          const layer=children.filter(c=>(c.node.span?.label||c.node.role)===role);
          // A page that named the earlier answer it continues follows only that one; older pages follow every answer before them.
          for(const child of layer)for(const parent of child.node.span?.parent!==undefined&&previous[child.node.span.parent]?[previous[child.node.span.parent]]:previous)edges.push({from:parent.id,to:child.node.id,relation:child.relation,...(child.temporary||parent.temporary?{temporary:true}:{})});
          previous=layer.map(c=>c.node);
        }
        // Importance supports the problem; it is not a step that produces a solution.
        for(const child of children.filter(c=>!opening.legacyTopology&&nodeRole(c.node)==='importance'))for(const parent of (problems=>child.node.span?.parent!==undefined&&problems[child.node.span.parent]?[problems[child.node.span.parent]]:problems)(children.filter(c=>nodeRole(c.node)==='problem')))edges.push({from:child.node.id,to:parent.node.id,relation:'motivates',...(child.temporary||parent.temporary?{temporary:true}:{})});
        // Evidence names an exact answer page; older pages keep their original problem as the default.
        for(const child of children.filter(c=>(c.node.span?.label||c.node.role)==='evidence')){
          const target=child.node.material?.target||{role:'problem',index:0},parent=children.filter(c=>(c.node.span?.label||c.node.role)===target.role)[target.index];
          if(parent)edges.push({from:child.node.id,to:parent.node.id,relation:'supports',...(child.temporary?{temporary:true}:{})});
        }
        for(const child of children)if(child.node.temporary)child.node.anchor=edges.find(e=>e.to===child.node.id)?.from||id;
      }else for(const child of children)edges.push({from:id,to:child.node.id,relation:child.relation,...(child.temporary?{temporary:true}:{})});
    }
    for(const mapping of opening.mappings||[])if(!(shared&&mapping.decision?.status==='rejected')){
      applyMeetingContent({nodes,edges},mapping.edits,mapping.memos,mapping.removals);
      // A slot filled in a meeting follows its own decision, else the proposal's, like the other nodes.
      if(shared)for(const node of nodes)if(node.filled&&node.id.startsWith(`gap:purpose:${mapping.id}:`)){
        node.decision=mapping.nodeDecisions?.[node.id]||mapping.decision;node.reason=node.decision?.reason||mapping.decision?.reason||'';
      }
    }
    // A note is not a rejected decision: keep it standalone when its source proposal leaves the live map.
    for(const mapping of opening.mappings||[])if(shared&&mapping.decision?.status==='rejected')applyMeetingContent({nodes,edges},{},mapping.memos,mapping.removals);
    applyMeetingContent({nodes,edges},opening.edits,opening.memos,opening.removals,{keepRemoved:opening.keepRemoved});
    applyMapNodes({nodes,edges},opening.map?.nodes);
    applyMeetingContent({nodes,edges},opening.map?.edits,opening.map?.memos,opening.map?.removals);
    // Meeting views and records judge frozen candidates by the meeting's saved decisions, so an accepted fill takes its slot there too.
    if(opening.decisions)for(const node of nodes){const owner=(opening.mappings||[]).find(m=>node.id===`purpose:${m.id}`||node.id.startsWith(`purpose:${m.id}:`)||node.id.startsWith(`gap:purpose:${m.id}:`));if(owner&&node.kind!=='memo'&&!node.temporary)node.decision=opening.decisions[node.id]||opening.decisions[`purpose:${owner.id}`]||null;}
    const filled=new Map(),slotEdges=new Map();
    for(const node of nodes.filter(n=>n.agenda&&!n.evidenceAttached)){
      // Links chosen in preparation or the meeting replace where the answer attaches; it then fills no slot.
      if(node.customLinks){for(const from of node.links||[])if(nodes.some(n=>n.id===(filled.get(from)?.id||from)))edges.push({... (supporting(nodeRole(node))?{from:node.id,to:filled.get(from)?.id||from}:{from:filled.get(from)?.id||from,to:node.id}),relation:supporting(nodeRole(node))?relationFor(nodeRole(node),nodeRole(nodes.find(n=>n.id===(filled.get(from)?.id||from)))):relationFor(nodeRole(nodes.find(n=>n.id===(filled.get(from)?.id||from))),node.span.label)});continue;}
      const targetId=node.fillTarget??node.agenda.targetId,replacement=filled.get(targetId),target=nodes.find(n=>n.id===targetId)||replacement;if(!target)continue;
      // A rebuttal answer is a proposed rewrite of its node: shown beside it while judged, never a node of its own on the shared map
      // (an adopted one becomes the node's text when the meeting ends).
      if(node.agenda.rebuts){if(shared){nodes.splice(nodes.indexOf(node),1);for(let i=edges.length-1;i>=0;i--)if(edges[i].from===node.id||edges[i].to===node.id)edges.splice(i,1);}else edges.push({from:target.id,to:node.id,relation:'proposes_revision',temporary:true});continue;}
      if(target.temporary&&node.decision?.status==='accepted'){
        slotEdges.set(target.id,edges.filter(e=>!e.memo&&(e.from===target.id||e.to===target.id)).map(e=>({...e})));
        for(const edge of edges){if(edge.to===target.id){edge.to=node.id;delete edge.temporary;}if(edge.from===target.id)edge.from=node.id;}
        filled.set(target.id,node);nodes.splice(nodes.indexOf(target),1);
      }else if(replacement&&node.decision?.status==='accepted'){for(const edge of slotEdges.get(targetId)||[])edges.push({...edge,from:edge.from===targetId?node.id:edge.from,to:edge.to===targetId?node.id:edge.to});}
      else edges.push({...(supporting(nodeRole(node))?{from:node.id,to:target.id}:{from:target.id,to:node.id}),relation:node.agenda.fills?'proposes_fill':preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===node.span.label)?.relation,temporary:node.decision?.status!=='accepted'});
    }
    // Slots answered together stay one path (solution -> its effect) even before they fill the map.
    for(const node of nodes.filter(n=>n.follows))for(const from of node.follows)if(nodes.some(m=>m.id===from)&&!edges.some(e=>e.from===from&&e.to===node.id))edges.push({from,to:node.id,relation:preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===node.span.label)?.relation});
    applyMapLinks({nodes,edges},opening.map?.links,filled);
    dedupeGaps({nodes,edges});
    for(const node of nodes.filter(n=>n.temporary))node.anchor=edges.find(e=>e.to===node.id)?.from||node.anchor;
    for(const edge of edges){if(edge.relation==='proposes_fill'||nodes.some(n=>(n.id===edge.from||n.id===edge.to)&&(n.temporary||n.decision?.status==='deferred')))edge.temporary=true;else delete edge.temporary;}
    if(projectType==='game')for(const answer of opening.answers.filter(a=>!a.preparation&&a.content?.trim()))nodes.push({id:`answer:${answer.uid}`,kind:'proposal',label:'이전 제안 / 미확정',content:answer.content,uid:answer.uid,revision:answer.revision,updatedAt:answer.updatedAt});
    for(const n of [...nodes])if(n.referenceId){if(shared&&n.decision?.status==='rejected'){for(let i=edges.length-1;i>=0;i--)if(edges[i].from===n.id||edges[i].to===n.id)edges.splice(i,1);nodes.splice(nodes.indexOf(n),1);continue;}let source=nodes.find(s=>s.id===n.referenceId&&s.role===n.role);if(!source&&shared){const item=preparationDefinition(AGENDA_SCHEMA).find(i=>i.id===n.role);source={id:n.referenceId,role:n.role,kind:'gap',temporary:true,content:'',label:n.label,question:item.question,topology:n.topology,scopeId:n.scopeId};nodes.push(source);}if(!source)continue;for(const edge of edges){if(edge.from===n.id)edge.from=source.id;if(edge.to===n.id)edge.to=source.id;}nodes.splice(nodes.indexOf(n),1);}
    // A card merged into another (D201) is drawn as that card: its links move there and it leaves the map.
    for(const n of [...nodes])if(n.decision?.status==='merged'&&nodes.some(m=>m.id===n.decision.into)){const into=n.decision.into;for(const edge of edges){if(edge.from===n.id)edge.from=into;if(edge.to===n.id)edge.to=into;}nodes.splice(nodes.indexOf(n),1);}
    for(let i=edges.length-1;i>=0;i--)if(edges[i].from===edges[i].to||edges.findIndex(e=>e.from===edges[i].from&&e.to===edges[i].to&&!!e.memo===!!edges[i].memo)<i)edges.splice(i,1);
    // An alternative is kept, not adopted: like a rejected card it is off the live map and shown from the records (D201).
    if(shared)for(const n of [...nodes])if(n.decision?.status==='alternative'){nodes.splice(nodes.indexOf(n),1);for(let i=edges.length-1;i>=0;i--)if(edges[i].from===n.id||edges[i].to===n.id)edges.splice(i,1);}
    if(shared)for(const n of [...nodes])if(n.decision?.status==='rejected'){nodes.splice(nodes.indexOf(n),1);for(let i=edges.length-1;i>=0;i--)if(edges[i].from===n.id||edges[i].to===n.id)edges.splice(i,1);}
  for(const n of nodes)if(opening.map?.workbench?.[n.id])n.workbench=opening.map.workbench[n.id];
  for(const [id,q] of Object.entries(opening.map?.questions||{}))if(q.status==='open'){
    nodes.push({id,kind:'memo',role:'memo',label:'다음에 확인할 질문',content:q.question,meetingId:q.meetingId,...(q.source?{source:q.source}:{}),memo:{parentId:q.targetId||null},questionId:id});
    if(q.targetId&&nodes.some(n=>n.id===q.targetId))edges.push({from:q.targetId,to:id,memo:true});
  }
    return dropLoneGaps(asTree(focusedProblems(separateReferences({nodes,edges},opening.map?.resources,opening.map?.resourceUses),shared?opening.map?.selection:null)));
  }
  const nodes=[{id:'opening-question',kind:'question',content:opening.question},...opening.answers.filter(a=>a.content?.trim()).map(a=>({id:`answer:${a.uid}`,kind:'proposal',content:a.content,uid:a.uid,revision:a.revision,updatedAt:a.updatedAt}))];
  return {nodes,edges:nodes.slice(1).map(n=>({from:nodes[0].id,to:n.id,relation:'responds'}))};
}

// Meeting changes over the frozen preparation: text edits (an edit on an empty slot fills it), memos, and removals.
// Removed content stays in records; a removed node that was linked stays in the live graph as an empty slot.
export function applyMeetingContent(model,edits={},memos={},removals={},{keepRemoved=false}={}){
  for(const node of model.nodes)if(edits[node.id]){
    const edit=edits[node.id];node.edit=edit;if(edit.original)node.original=edit.original;if(edit.source){node.source=edit.source;node.meetingId=edit.source.meetingId;}
    if(edit.material)node.material=edit.material;
    if(edit.plan!==undefined)node.plan=edit.plan;
    if(edit.personal!==undefined)node.personal=edit.personal;
    if(edit.uid)node.uid=edit.uid;
    if(edit.reason!==undefined)node.reason=edit.reason;
    if(edit.content!==undefined){node.originalContent=node.content;node.content=edit.content;
      if(node.temporary&&node.content.trim()){node.temporary=false;node.kind='element';node.filled=true;}
    }
  }
  let pending=Object.entries(memos),added;
  do{added=false;pending=pending.filter(([id,memo])=>{
    const existing=model.nodes.find(n=>n.id===id);if(existing){
      if(existing.kind==='memo'){existing.content=memo.content;existing.memo=memo;for(let i=model.edges.length-1;i>=0;i--)if(model.edges[i].to===id&&model.edges[i].memo)model.edges.splice(i,1);if(memo.parentId&&model.nodes.some(n=>n.id===memo.parentId))model.edges.push({from:memo.parentId,to:id,relation:'memo_for',memo:true});}
      return false;
    }
    const parent=model.nodes.find(n=>n.id===memo.parentId);if(memo.parentId&&!parent)return true;
    model.nodes.push({id,kind:'memo',role:'memo',label:'메모',content:memo.content,uid:memo.createdBy||memo.by,candidateId:memo.candidateId,meetingId:memo.meetingId||parent?.meetingId||null,memo});if(parent)model.edges.push({from:parent.id,to:id,relation:'memo_for',memo:true});added=true;return false;
  });}while(added&&pending.length);
  for(const [id,memo] of pending)model.nodes.push({id,kind:'memo',role:'memo',label:'메모',content:memo.content,uid:memo.createdBy||memo.by,candidateId:memo.candidateId,meetingId:memo.meetingId||null,memo});
  for(const [id,removal] of Object.entries(removals||{})){
    const node=model.nodes.find(n=>n.id===id);if(!node)continue;
    if(keepRemoved){node.removed=removal;continue;}
    const into=model.edges.filter(e=>e.to===id),out=model.edges.filter(e=>e.from===id);
    // A node linked to any other node leaves an empty slot in its place; only unlinked nodes and memos disappear.
    if(node.kind!=='memo'&&(into.some(e=>!e.memo)||out.some(e=>!e.memo))){
      const role=node.span?.label||node.role,item=preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===role);
      for(const key of ['uid','material','edit','decision'])delete node[key];
      Object.assign(node,{kind:'gap',temporary:true,deleted:true,content:'',role,anchor:into.find(e=>!e.memo)?.from||node.anchor||out.find(e=>!e.memo)?.to,question:item?.question||node.label,reason:'지운 내용이 있던 자리예요.'});delete node.span;delete node.decision;continue;
    }
    for(let i=model.edges.length-1;i>=0;i--)if(model.edges[i].from===id||model.edges[i].to===id)model.edges.splice(i,1);
    for(const child of model.nodes.filter(n=>n.kind==='memo'&&n.memo?.parentId===id))child.memo={...child.memo,parentId:null};
    model.nodes.splice(model.nodes.indexOf(node),1);
  }
  return model;
}
