import {preparationItems,answerKey,FORM_SCHEMA,AGENDA_SCHEMA,isPreparationSchema,preparationDefinition,formPreparationItems,SESSION_DEFINITION,agendaRoles} from './project-types.mjs';

const GRAPH=SESSION_DEFINITION.graph;

export function memoParents(model,id){
  const descendants=new Set([id]);let size;
  do{size=descendants.size;for(const edge of model.edges)if(descendants.has(edge.from))descendants.add(edge.to);}while(size!==descendants.size);
  return model.nodes.filter(n=>!descendants.has(n.id)&&n.kind!=='question'&&n.kind!=='memo-add');
}

// The live map and the completed snapshot use the same saved meeting content.
export function meetingMappings(meeting){
  return meeting.candidates.map(candidate=>{
    const belongs=id=>id===`purpose:${candidate.id}`||id.startsWith(`purpose:${candidate.id}:`)||id.startsWith(`gap:purpose:${candidate.id}:`);
    return {...candidate,meetingId:meeting.id,requirements:meeting.requirements,question:meeting.question,
      decision:meeting.decisions[`purpose:${candidate.id}`]||{status:'deferred',reason:''},
      nodeDecisions:Object.fromEntries(Object.entries(meeting.decisions).filter(([id])=>belongs(id))),
      edits:Object.fromEntries(Object.entries(meeting.edits||{}).filter(([id])=>belongs(id))),
      memos:Object.fromEntries(Object.entries(meeting.memos||{}).filter(([,memo])=>memo.candidateId===candidate.id)),
      removals:Object.fromEntries(Object.entries(meeting.removals||{}).filter(([id])=>belongs(id)||meeting.memos?.[id]?.candidateId===candidate.id))};
  });
}

// With viewerUid, the map is a private preview of the viewer's own preparation: nothing is official before a meeting.
export function preparationGraph(opening,projectType,viewerUid,preview=false){
  if(!opening)return {nodes:[],edges:[]};
  if(!preview&&opening.meeting?.phase==='active'){
    const live=meetingMappings(opening.meeting),ids=new Set(live.map(m=>m.id));
    opening={...opening,sharedMappings:[...(opening.sharedMappings||[]).filter(m=>!ids.has(m.id)),...live]};
  }
  const shared=!preview&&(opening.sharedMappings?.length||Object.keys(opening.map?.memos||{}).length);
  if(shared)opening={...opening,mappings:opening.sharedMappings||[],answers:[]};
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
      const prep=mapping.preparation,purpose=isPreparationSchema(prep.schema),form=prep.schema===FORM_SCHEMA,id=`${purpose?'purpose':'problem'}:${mapping.id}`,base={schema:prep.schema||null,...(mapping.proposalId?{proposalId:mapping.proposalId}:{}),uid:mapping.uid,revision:mapping.revision,source:mapping.content,reason:prep.reason,meetingId:mapping.meetingId||null};
      if(prep.schema===AGENDA_SCHEMA){
        // One node per slot. The first keeps the proposal id; later slots of a sub-session get their own id, target and decision.
        const roles=agendaRoles(mapping.agenda);let previous=null;
        for(const [i,span] of prep.spans.entries()){
          const item=preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===span.label);if(!item)continue;
          const nodeId=i?`${id}:${span.label}:${i}`:id,slot=roles.indexOf(span.label),decision=i?mapping.nodeDecisions?.[nodeId]||mapping.decision:mapping.decision;
          nodes.push({id:nodeId,kind:'element',type:item.type,label:item.label,content:mapping.content.slice(span.start,span.end),span,...base,agenda:mapping.agenda,fillTarget:mapping.agenda?.targetIds?.[slot]??mapping.agenda?.targetId,...(previous?{follows:previous}:{}),...(shared?{decision,reason:decision?.reason||prep.reason}:{})});
          previous=nodeId;
        }
        continue;
      }
      // Form proposals have no content of their own, so no separate bundle node is drawn; the problem starts the chain.
      if(!form)nodes.push({id,type:'problem',kind:form?'proposal':purpose?'purpose':'problem',label:form?'제안 묶음':shared?(mapping.decision?.status==='accepted'?'팀이 채택한 방향':'보류한 방향'):mapping.preview?'내 준비 / 미리보기':purpose?'프로젝트 방향 / 초안':'문제 초안 / 미확정',content:form?'':(purpose?prep.statement:prep.problem)||mapping.content,...base,...(shared?{decision:mapping.decision,reason:mapping.decision?.reason||prep.reason}: {})});
      // Children are listed in item order (goal, importance, solution, evidence) so edges from the anchor do not cross.
      const definition=preparationDefinition(prep.schema),ROLE_ORDER=[...GRAPH.legacyRoles,...definition.map(item=>item.id)],children=[];
      for(const [i,span] of prep.spans.entries()){
        const content=mapping.content.slice(span.start,span.end);if(!content.trim())continue;
        children.push({order:ROLE_ORDER.indexOf(span.label),start:span.start,node:{id:`${id}:${span.label}:${i}`,kind:'element',...(form?{type:definition.find(item=>item.id===span.label)?.type}:{}),label:definition.find(item=>item.id===span.label)?.label||GRAPH.legacyLabels[span.label],content,span,...base,...(shared?{decision:mapping.nodeDecisions?.[`${id}:${span.label}:${i}`]||mapping.decision,reason:mapping.nodeDecisions?.[`${id}:${span.label}:${i}`]?.reason||mapping.decision?.reason||prep.reason}: {})},relation:definition.find(item=>item.id===span.label)?.relation||GRAPH.legacyRelations[span.label]});
      }
      // Missing links stay visible even when this preparation deliberately stopped before them.
      const modes=(form?formPreparationItems:preparationItems)(mapping.requirements||opening.requirements);
      if(purpose&&latest.get(key(mapping))===mapping)for(const {id:role,label,question,reason,hint,relation} of definition.filter(item=>(opening.requirements||(form||['goal','importance'].includes(item.id)))&&(modes[item.id]!=='later'||form&&GRAPH.formAlwaysShown.includes(item.id))))if(!prep.spans.some(span=>span.label===role&&mapping.content.slice(span.start,span.end).trim()))
        children.push({order:ROLE_ORDER.indexOf(role),start:Infinity,node:{id:`gap:${id}:${role}`,kind:'gap',temporary:true,label,content:'',role,question,reason:reason||hint,anchor:id,meetingId:mapping.meetingId||null,ownerUid:mapping.uid,proposalId:mapping.proposalId,mode:modes[role]},relation,temporary:true});
      children.sort((x,y)=>x.order-y.order||x.start-y.start);nodes.push(...children.map(c=>c.node));
      if(form){
        let previous=[];
        for(const role of GRAPH.formChain){
          const layer=children.filter(c=>(c.node.span?.label||c.node.role)===role);
          for(const parent of previous)for(const child of layer)edges.push({from:parent.id,to:child.node.id,relation:child.relation,...(child.temporary||parent.temporary?{temporary:true}:{})});
          previous=layer.map(c=>c.node);
        }
        // Side branches hang off one chain role (자료 → 문제) instead of joining the chain.
        for(const [branch,host] of Object.entries(GRAPH.formBranches))for(const child of children.filter(c=>(c.node.span?.label||c.node.role)===branch))for(const parent of children.filter(c=>(c.node.span?.label||c.node.role)===host))edges.push({from:parent.node.id,to:child.node.id,relation:child.relation,...(child.temporary?{temporary:true}:{})});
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
    applyMeetingContent({nodes,edges},opening.map?.edits,opening.map?.memos,opening.map?.removals);
    const filled=new Map();
    for(const node of nodes.filter(n=>n.agenda)){
      const targetId=node.fillTarget??node.agenda.targetId,replacement=filled.get(targetId),target=nodes.find(n=>n.id===targetId)||replacement;if(!target)continue;
      if(target.temporary&&node.decision?.status==='accepted'){
        for(const edge of edges){if(edge.to===target.id){edge.to=node.id;delete edge.temporary;}if(edge.from===target.id)edge.from=node.id;}
        filled.set(target.id,node);nodes.splice(nodes.indexOf(target),1);
      }else if(replacement&&node.decision?.status==='accepted'){for(const edge of edges.filter(e=>e.to===replacement.id))edges.push({...edge,to:node.id});for(const edge of edges.filter(e=>e.from===replacement.id))edges.push({...edge,from:node.id});}
      else edges.push({from:target.id,to:node.id,relation:node.agenda.fills?'proposes_fill':preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===node.span.label)?.relation,temporary:node.decision?.status!=='accepted'});
    }
    // Slots answered together stay one path (solution -> its effect) even before they fill the map.
    for(const node of nodes.filter(n=>n.follows&&nodes.some(m=>m.id===n.follows)))if(!edges.some(e=>e.from===node.follows&&e.to===node.id))edges.push({from:node.follows,to:node.id,relation:preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===node.span.label)?.relation});
    for(const node of nodes.filter(n=>n.temporary))node.anchor=edges.find(e=>e.to===node.id)?.from||node.anchor;
    for(const edge of edges){if(edge.relation==='proposes_fill'||nodes.some(n=>(n.id===edge.from||n.id===edge.to)&&(n.temporary||n.decision?.status==='deferred')))edge.temporary=true;else delete edge.temporary;}
    if(projectType==='game')for(const answer of opening.answers.filter(a=>!a.preparation&&a.content?.trim()))nodes.push({id:`answer:${answer.uid}`,kind:'proposal',label:'이전 제안 / 미확정',content:answer.content,uid:answer.uid,revision:answer.revision,updatedAt:answer.updatedAt});
    return {nodes,edges};
  }
  const nodes=[{id:'opening-question',kind:'question',content:opening.question},...opening.answers.filter(a=>a.content?.trim()).map(a=>({id:`answer:${a.uid}`,kind:'proposal',content:a.content,uid:a.uid,revision:a.revision,updatedAt:a.updatedAt}))];
  return {nodes,edges:nodes.slice(1).map(n=>({from:nodes[0].id,to:n.id,relation:'responds'}))};
}

// Meeting changes over the frozen preparation: text edits (an edit on an empty slot fills it), memos, and removals.
// Removed content stays in records; a removed node that was linked stays in the live graph as an empty slot.
export function applyMeetingContent(model,edits={},memos={},removals={},{keepRemoved=false}={}){
  for(const node of model.nodes)if(edits[node.id]){
    node.originalContent=node.content;node.content=edits[node.id].content;node.edit=edits[node.id];
    if(node.temporary&&node.content.trim()){node.temporary=false;node.kind='element';node.filled=true;}
  }
  let pending=Object.entries(memos),added;
  do{added=false;pending=pending.filter(([id,memo])=>{
    const existing=model.nodes.find(n=>n.id===id);if(existing){
      if(existing.kind==='memo'){existing.content=memo.content;existing.memo=memo;for(let i=model.edges.length-1;i>=0;i--)if(model.edges[i].to===id&&model.edges[i].memo)model.edges.splice(i,1);if(memo.parentId&&model.nodes.some(n=>n.id===memo.parentId))model.edges.push({from:memo.parentId,to:id,relation:'memo_for',memo:true});}
      return false;
    }
    const parent=model.nodes.find(n=>n.id===memo.parentId);if(memo.parentId&&!parent)return true;
    model.nodes.push({id,kind:'memo',type:'memo',label:'메모',content:memo.content,uid:memo.createdBy||memo.by,candidateId:memo.candidateId,meetingId:memo.meetingId||parent?.meetingId||null,memo});if(parent)model.edges.push({from:parent.id,to:id,relation:'memo_for',memo:true});added=true;return false;
  });}while(added&&pending.length);
  for(const [id,memo] of pending)model.nodes.push({id,kind:'memo',type:'memo',label:'메모',content:memo.content,uid:memo.createdBy||memo.by,candidateId:memo.candidateId,meetingId:memo.meetingId||null,memo});
  for(const [id,removal] of Object.entries(removals||{})){
    const node=model.nodes.find(n=>n.id===id);if(!node)continue;
    if(keepRemoved){node.removed=removal;continue;}
    const into=model.edges.filter(e=>e.to===id),out=model.edges.filter(e=>e.from===id);
    // A node linked to any other node leaves an empty slot in its place; only unlinked nodes and memos disappear.
    if(node.kind!=='memo'&&(into.some(e=>!e.memo)||out.some(e=>!e.memo))){
      const role=node.span?.label||node.role,item=preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===role);
      Object.assign(node,{kind:'gap',temporary:true,deleted:true,content:'',role,anchor:into.find(e=>!e.memo)?.from||node.anchor||out.find(e=>!e.memo)?.to,question:item?.question||node.label,reason:'지운 내용이 있던 자리예요.'});delete node.span;delete node.decision;continue;
    }
    for(let i=model.edges.length-1;i>=0;i--)if(model.edges[i].from===id||model.edges[i].to===id)model.edges.splice(i,1);
    for(const child of model.nodes.filter(n=>n.kind==='memo'&&n.memo?.parentId===id))child.memo={...child.memo,parentId:null};
    model.nodes.splice(model.nodes.indexOf(node),1);
  }
  return model;
}
