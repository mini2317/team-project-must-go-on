import {preparationItems,answerKey,FORM_SCHEMA,AGENDA_SCHEMA,isPreparationSchema,preparationDefinition,formPreparationItems,SESSION_DEFINITION,SUB_SESSIONS,agendaRoles} from './project-types.mjs';

const GRAPH=SESSION_DEFINITION.graph,CHAIN=GRAPH.formChain;

export const nodeRole=node=>node?.span?.label||node?.role;
// One 자료 page is one node: an optional description and its link, quote and file blocks.
// Older shapes still read: a single material is a page of one block, and 글 blocks become the description.
export function materialUrl(value){if(typeof value!=='string'||!/^https?:\/\/\S+$/i.test(value))return null;try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&url.hostname?url:null;}catch{return null;}}
export function materialPage(entry){
  if(!entry)return undefined;const blocks=entry.blocks||(entry.kind?[entry]:[]);
  const text=[entry.blocks?entry.text:'',...blocks.filter(b=>b.kind==='text').map(b=>b.text)].filter(v=>v?.trim()).join('\n');
  return {...(text?{text}:{}),...(entry.target?{target:{...entry.target}}:{}),blocks:blocks.filter(b=>b.kind!=='text')};
}
const materialOf=(prep,i)=>prep.materials&&prep.spans[i]?.label==='evidence'?materialPage(prep.materials[prep.spans.slice(0,i).filter(span=>span.label==='evidence').length]):undefined;
// Adding a node on the map follows the session's chain (문제 → 이유 → 해결법 → 기대효과, 자료 off 문제):
// what may come right after a role, and which roles must be written between two nodes to link them.
export const previousRoles=role=>CHAIN.includes(role)?[...(CHAIN.indexOf(role)>0?[CHAIN[CHAIN.indexOf(role)-1]]:[]),'evidence']:[];
export const nextRoles=role=>[...(CHAIN.includes(role)&&role!==CHAIN.at(-1)?[CHAIN[CHAIN.indexOf(role)+1]]:[]),...(role==='evidence'?['problem','importance','solution','effect','goal']:[])];
export const addable=node=>!!node&&!node.temporary&&!['memo','question','memo-add','draft'].includes(node.kind)&&(CHAIN.includes(nodeRole(node))||Object.hasOwn(GRAPH.formBranches,nodeRole(node)));
// A direct link joins a role to the next one, or a branch (자료) to its host.
export const linkable=(fromRole,toRole)=>CHAIN.includes(fromRole)&&CHAIN[CHAIN.indexOf(fromRole)+1]===toRole||fromRole==='evidence'&&['goal',...CHAIN].includes(toRole);
const linked=(model,from,to)=>model.edges.some(e=>!e.memo&&e.from===from&&e.to===to);
// Linking two nodes: the earlier role starts; roles between them are written as new nodes, or none when they are next to each other.
export function linkPlan(model,fromId,toId){
  const a=model.nodes.find(n=>n.id===fromId),b=model.nodes.find(n=>n.id===toId);if(!addable(a)||!addable(b)||a.id===b.id)return null;
  const [start,end]=linkable(nodeRole(b),nodeRole(a))||CHAIN.indexOf(nodeRole(b))>=0&&CHAIN.indexOf(nodeRole(b))<CHAIN.indexOf(nodeRole(a))?[b,a]:[a,b];
  if(linkable(nodeRole(start),nodeRole(end)))return linked(model,start.id,end.id)?null:{start,end,roles:[]};
  const i=CHAIN.indexOf(nodeRole(start)),j=CHAIN.indexOf(nodeRole(end));
  return i>=0&&j>i+1?{start,end,roles:CHAIN.slice(i+1,j)}:null;
}
// Moving one end of an existing link: the kept end stays, the new end must still follow the chain.
export function retargetable(model,edge,keep,id){
  const node=model.nodes.find(n=>n.id===id),other=model.nodes.find(n=>n.id===(keep==='from'?edge.from:edge.to));
  if(!node||!other||node.temporary||['memo','question','draft','memo-add'].includes(node.kind)||id===edge.from||id===edge.to)return false;
  const [from,to]=keep==='from'?[other,node]:[node,other];return linkable(nodeRole(from),nodeRole(to))&&!linked(model,from.id,to.id);
}
// Where an agenda answer attaches by default: the node before the slot it fills, or the node it was asked from.
export function suggestedLinks(model,agenda){
  const target=model.nodes.find(n=>n.id===agenda?.targetId);if(!target)return [];
  if(!target.temporary)return [target.id];
  const before=model.edges.find(e=>!e.memo&&e.to===target.id)?.from;return model.nodes.some(n=>n.id===before&&!n.temporary)?[before]:[];
}
export const linkOptions=(model,role)=>model.nodes.filter(n=>!n.temporary&&n.content&&!['memo','question','draft','memo-add'].includes(n.kind)&&(role==='evidence'?linkable(role,nodeRole(n)):linkable(nodeRole(n),role)));
// Map link edits the owner made, applied over the drawn graph by time; a removed link stays removed until added again. Nodes are never touched.
export function applyMapLinks(model,links={},filled=new Map()){
  const real=id=>filled.get(id)?.id||id,has=id=>model.nodes.some(n=>n.id===id),items=preparationDefinition(AGENDA_SCHEMA);
  for(const link of Object.values(links||{}).sort((a,b)=>(a.at||0)-(b.at||0))){
    const from=real(link.from),to=real(link.to);
    if(link.state==='removed'){for(let i=model.edges.length-1;i>=0;i--)if(!model.edges[i].memo&&model.edges[i].from===from&&model.edges[i].to===to)model.edges.splice(i,1);}
    else if(has(from)&&has(to)&&!linked(model,from,to))model.edges.push({from,to,relation:nodeRole(model.nodes.find(n=>n.id===from))==='evidence'?'supports':items.find(item=>item.id===nodeRole(model.nodes.find(n=>n.id===to)))?.relation});
  }
  return model;
}
// A sibling copies every link into and out of the node, so it stands as an alternative in the same place.
export const siblingLinks=(model,id)=>({from:model.edges.filter(e=>!e.memo&&e.to===id).map(e=>e.from),to:model.edges.filter(e=>!e.memo&&e.from===id).map(e=>e.to)});
// What one map addition creates before anything is saved: drafts in order (draft:0, draft:1, …) with their links,
// and for an appended node the empty slot after it that a later agenda fills. The server saves the same plan.
export function additionPlan(model,{mode,from,target,role}={}){
  const node=model.nodes.find(n=>n.id===from);if(!addable(node))return null;
  if(mode==='link'){
    const plan=linkPlan(model,from,target);if(!plan)return null;if(!plan.roles.length)return {drafts:[],link:{from:plan.start.id,to:plan.end.id}};
    // An empty slot already on the way is filled for its role instead of adding a node next to it; only missing steps are new.
    const linked=(a,b)=>model.edges.some(e=>!e.memo&&e.from===a&&e.to===b),drafts=[],links=[];let prev=plan.start.id;
    const connect=(a,b)=>{if(a.startsWith('draft:'))drafts[+a.slice(6)].to.push(b);else if(b.startsWith('draft:'))drafts[+b.slice(6)].from.push(a);else if(!linked(a,b))links.push({from:a,to:b});};
    plan.roles.forEach((role,i)=>{
      const open=n=>n.temporary&&nodeRole(n)===role&&!drafts.some(d=>d.gapId===n.id),gap=model.nodes.find(n=>open(n)&&linked(prev,n.id))||(i===plan.roles.length-1?model.nodes.find(n=>open(n)&&linked(n.id,plan.end.id)):null);
      const before=drafts.at(-1);
      if(gap){drafts.push({role,gapId:gap.id,from:[prev],to:[]});if(!linked(prev,gap.id))connect(prev,gap.id);if(before?.gapId)before.to=[gap.id];prev=gap.id;}
      else{drafts.push({role,from:[],to:[]});connect(prev,`draft:${i}`);if(before?.gapId)before.to=[`draft:${i}`];prev=`draft:${i}`;}
    });
    // A filled slot keeps its own links; its from/to only tell the prompt what sits around it.
    if(drafts.at(-1).gapId)drafts.at(-1).to=[plan.end.id];
    connect(prev,plan.end.id);
    return {drafts,...(links.length?{links}:{})};
  }
  if(mode==='prepend'){if(!previousRoles(nodeRole(node)).includes(role))return null;return {drafts:[{role,from:[],to:[from]}]};}
  if(mode==='append'){if(!nextRoles(nodeRole(node)).includes(role))return null;const after=nextRoles(role).find(r=>CHAIN.includes(r));return {drafts:[{role,from:[from],to:[]}],...(after?{gap:{role:after,from:['draft:0'],to:[]}}:{})};}
  if(mode==='sibling')return {drafts:[{role:nodeRole(node),...siblingLinks(model,from)}]};
  return null;
}
// Each draft is asked like a one-slot sub-session when its neighbors match a template; otherwise by the item's own question.
export function draftPrompt(model,plan,i){
  const draft=plan.drafts[i],find=id=>model.nodes.find(n=>n.id===id),roleOf=id=>id?.startsWith('draft:')?plan.drafts[+id.slice(6)]?.role:nodeRole(find(id));
  const short=value=>{const text=String(value||'').replace(/\s+/g,' ').trim();return text.length>40?text.slice(0,40)+'…':text;},values={};
  const prev=draft.from[0],next=draft.to[0],before=find(prev),beforeThat=before&&find(model.edges.find(e=>!e.memo&&e.to===before.id)?.from);
  for(const n of [beforeThat,before,find(next)])if(n?.content)values[nodeRole(n)]=short(n.content);
  const template=SUB_SESSIONS.find(t=>t.slots.length===1&&t.slots[0]===draft.role&&t.after===roleOf(prev)&&(!t.before||t.before===roleOf(next)));
  const text=template?.prompts[draft.role];
  if(text&&[...text.matchAll(/\{(\w+)\}/g)].every(([,key])=>values[key]))return {text,values};
  const item=preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===draft.role);return {text:item?.question||'',values:{},hint:item?.hint||''};
}
// An empty slot is drawn once per place: it goes when a node of its role already sits between the same neighbors
// (a deleted sibling of a 해법 that is still there), or when another empty slot already does. Slots an answer is filling stay.
export function dedupeGaps(model){
  const place=id=>`${model.edges.filter(e=>!e.memo&&e.to===id).map(e=>e.from).sort()}>${model.edges.filter(e=>!e.memo&&e.from===id).map(e=>e.to).sort()}`;
  const filling=new Set(model.nodes.map(n=>n.fillTarget??n.agenda?.targetId).filter(Boolean)),taken=new Set(model.nodes.filter(n=>!n.temporary&&n.kind!=='memo').map(n=>`${nodeRole(n)}|${place(n.id)}`));
  for(const node of model.nodes.filter(n=>n.temporary)){
    const at=place(node.id),key=`${nodeRole(node)}|${at}`;if(at==='>'||filling.has(node.id))continue;
    if(!taken.has(key)){taken.add(key);continue;}
    for(let i=model.edges.length-1;i>=0;i--)if(model.edges[i].from===node.id||model.edges[i].to===node.id)model.edges.splice(i,1);
    for(const memo of model.nodes.filter(n=>n.kind==='memo'&&n.memo?.parentId===node.id))memo.memo={...memo.memo,parentId:null};
    model.nodes.splice(model.nodes.indexOf(node),1);
  }
  return model;
}
// Nodes the owner added on the map, with their links; a link whose other end is gone is dropped.
export function applyMapNodes(model,added={}){
  const items=preparationDefinition(AGENDA_SCHEMA),relation=role=>items.find(i=>i.id===role)?.relation,has=id=>model.nodes.some(n=>n.id===id);
  for(const [id,n] of Object.entries(added||{})){const item=items.find(i=>i.id===n.role);if(!item||has(id))continue;
    model.nodes.push(n.gap?{id,kind:'gap',temporary:true,label:item.label,content:'',role:n.role,question:item.question,reason:'추가한 노드 다음 단계가 비어 있어요.',added:true}:{id,kind:'element',type:item.type,label:item.label,content:n.content,role:n.role,uid:n.by,...(n.material?{material:n.material}:{}),added:true});}
  for(const [id,n] of Object.entries(added||{})){if(!has(id))continue;
    for(const from of n.from||[])if(has(from))model.edges.push({from,to:id,relation:relation(n.role)});
    for(const to of n.to||[]){const target=model.nodes.find(x=>x.id===to);if(target)model.edges.push({from:id,to,relation:relation(nodeRole(target))});}}
  return model;
}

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
      removals:Object.fromEntries(Object.entries(meeting.removals||{}).filter(([id])=>belongs(id)||meeting.memos?.[id]?.candidateId===candidate.id)),
      ...(meeting.links?.[candidate.id]?{links:meeting.links[candidate.id]}:{})};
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
        const roles=agendaRoles(mapping.agenda),links=mapping.links??prep.links;let previous=[],current=[],role=null;
        for(const [i,span] of prep.spans.entries()){
          const item=preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===span.label);if(!item)continue;
          const nodeId=i?`${id}:${span.label}:${i}`:id,slot=roles.indexOf(span.label),decision=i?mapping.nodeDecisions?.[nodeId]||mapping.decision:mapping.decision;
          // Entries of one slot are siblings; the next slot follows every one of them (해법 둘 → 같은 기대효과).
          if(span.label!=='evidence'&&span.label!==role){previous=current;current=[];role=span.label;}
          const material=materialOf(prep,i);if(span.label!=='evidence')current.push(nodeId);
          nodes.push({id:nodeId,kind:'element',type:item.type,label:item.label,content:mapping.content.slice(span.start,span.end),span,...base,...(material?{material}:{}),agenda:mapping.agenda,fillTarget:mapping.agenda?.targetIds?.[slot]??mapping.agenda?.targetId,...(links?.length?{customLinks:true,...(span.label===prep.spans[0].label?{links}:{})}:{}),...(span.label!=='evidence'&&previous.length?{follows:[...previous]}:{}),...(shared?{decision,reason:decision?.reason||prep.reason}:{})});
        }
        for(const evidence of nodes.filter(n=>n.id.startsWith(id)&&n.material?.target)){
          const target=nodes.filter(n=>(n.id===id||n.id.startsWith(id+':'))&&nodeRole(n)===evidence.material.target.role)[evidence.material.target.index];
          if(target){edges.push({from:evidence.id,to:target.id,relation:'supports'});evidence.evidenceAttached=true;}
        }
        continue;
      }
      // Form proposals have no content of their own, so no separate bundle node is drawn; the problem starts the chain.
      if(!form)nodes.push({id,type:'problem',kind:form?'proposal':purpose?'purpose':'problem',label:form?'제안 묶음':shared?(mapping.decision?.status==='accepted'?'팀이 채택한 방향':'보류한 방향'):mapping.preview?'내 준비 / 미리보기':purpose?'프로젝트 방향 / 초안':'문제 초안 / 미확정',content:form?'':(purpose?prep.statement:prep.problem)||mapping.content,...base,...(shared?{decision:mapping.decision,reason:mapping.decision?.reason||prep.reason}: {})});
      // Children are listed in item order (goal, importance, solution, evidence) so edges from the anchor do not cross.
      const definition=preparationDefinition(prep.schema),ROLE_ORDER=[...GRAPH.legacyRoles,...definition.map(item=>item.id)],children=[];
      for(const [i,span] of prep.spans.entries()){
        const content=mapping.content.slice(span.start,span.end);if(!content.trim())continue;
        const material=materialOf(prep,i);
        children.push({order:ROLE_ORDER.indexOf(span.label),start:span.start,node:{id:`${id}:${span.label}:${i}`,kind:'element',...(material?{material}:{}),...(form?{type:definition.find(item=>item.id===span.label)?.type}:{}),label:definition.find(item=>item.id===span.label)?.label||GRAPH.legacyLabels[span.label],content,span,...base,...(shared?{decision:mapping.nodeDecisions?.[`${id}:${span.label}:${i}`]||mapping.decision,reason:mapping.nodeDecisions?.[`${id}:${span.label}:${i}`]?.reason||mapping.decision?.reason||prep.reason}: {})},relation:definition.find(item=>item.id===span.label)?.relation||GRAPH.legacyRelations[span.label]});
      }
      // Missing links stay visible even when this preparation deliberately stopped before them.
      const modes=(form?formPreparationItems:preparationItems)(mapping.requirements||opening.requirements);
      if(purpose&&latest.get(key(mapping))===mapping)for(const {id:role,label,question,reason,hint,relation} of definition.filter(item=>(!form||item.id!=='evidence'||modes.evidence==='required')&&(opening.requirements||(form||['goal','importance'].includes(item.id)))&&(modes[item.id]!=='later'||form&&GRAPH.formAlwaysShown.includes(item.id))))if(!prep.spans.some(span=>span.label===role&&mapping.content.slice(span.start,span.end).trim()))
        children.push({order:ROLE_ORDER.indexOf(role),start:Infinity,node:{id:`gap:${id}:${role}`,kind:'gap',temporary:true,label,content:'',role,question,reason:reason||hint,anchor:id,meetingId:mapping.meetingId||null,ownerUid:mapping.uid,proposalId:mapping.proposalId,mode:modes[role]},relation,temporary:true});
      children.sort((x,y)=>x.order-y.order||x.start-y.start);nodes.push(...children.map(c=>c.node));
      if(form){
        let previous=[];
        for(const role of GRAPH.formChain){
          const layer=children.filter(c=>(c.node.span?.label||c.node.role)===role);
          for(const parent of previous)for(const child of layer)edges.push({from:parent.id,to:child.node.id,relation:child.relation,...(child.temporary||parent.temporary?{temporary:true}:{})});
          previous=layer.map(c=>c.node);
        }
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
    const filled=new Map();
    for(const node of nodes.filter(n=>n.agenda&&!n.evidenceAttached)){
      // Links chosen in preparation or the meeting replace where the answer attaches; it then fills no slot.
      if(node.customLinks){for(const from of node.links||[])if(nodes.some(n=>n.id===(filled.get(from)?.id||from)))edges.push({... (nodeRole(node)==='evidence'?{from:node.id,to:filled.get(from)?.id||from}:{from:filled.get(from)?.id||from,to:node.id}),relation:preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===node.span.label)?.relation});continue;}
      const targetId=node.fillTarget??node.agenda.targetId,replacement=filled.get(targetId),target=nodes.find(n=>n.id===targetId)||replacement;if(!target)continue;
      if(target.temporary&&node.decision?.status==='accepted'){
        for(const edge of edges){if(edge.to===target.id){edge.to=node.id;delete edge.temporary;}if(edge.from===target.id)edge.from=node.id;}
        filled.set(target.id,node);nodes.splice(nodes.indexOf(target),1);
      }else if(replacement&&node.decision?.status==='accepted'){for(const edge of edges.filter(e=>e.to===replacement.id))edges.push({...edge,to:node.id});for(const edge of edges.filter(e=>e.from===replacement.id))edges.push({...edge,from:node.id});}
      else edges.push({...(nodeRole(node)==='evidence'?{from:node.id,to:target.id}:{from:target.id,to:node.id}),relation:node.agenda.fills?'proposes_fill':preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===node.span.label)?.relation,temporary:node.decision?.status!=='accepted'});
    }
    // Slots answered together stay one path (solution -> its effect) even before they fill the map.
    for(const node of nodes.filter(n=>n.follows))for(const from of node.follows)if(nodes.some(m=>m.id===from)&&!edges.some(e=>e.from===from&&e.to===node.id))edges.push({from,to:node.id,relation:preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===node.span.label)?.relation});
    applyMapLinks({nodes,edges},opening.map?.links,filled);
    dedupeGaps({nodes,edges});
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
    const edit=edits[node.id];node.edit=edit;
    if(edit.material)node.material=edit.material;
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
      for(const key of ['uid','material','edit','decision'])delete node[key];
      Object.assign(node,{kind:'gap',temporary:true,deleted:true,content:'',role,anchor:into.find(e=>!e.memo)?.from||node.anchor||out.find(e=>!e.memo)?.to,question:item?.question||node.label,reason:'지운 내용이 있던 자리예요.'});delete node.span;delete node.decision;continue;
    }
    for(let i=model.edges.length-1;i>=0;i--)if(model.edges[i].from===id||model.edges[i].to===id)model.edges.splice(i,1);
    for(const child of model.nodes.filter(n=>n.kind==='memo'&&n.memo?.parentId===id))child.memo={...child.memo,parentId:null};
    model.nodes.splice(model.nodes.indexOf(node),1);
  }
  return model;
}
