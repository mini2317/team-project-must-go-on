// CRISPER: one small rule layer over the judgment graph, shared by agenda recommendation, sessions and direct map editing.
// It reads a graph snapshot ({nodes, edges} from preparationGraph) and returns plans; it never writes. Functions save a plan
// only after recomputing it here and checking it, and only when a person pressed the action. It sees roles, states and
// links, never meaning. Rules are JSON in session-definition.json (crisper.schema, crisper.rules), not a language of their own.
import {SESSION_DEFINITION,SUB_SESSIONS,preparationDefinition,AGENDA_SCHEMA} from './project-types.mjs';

const SCHEMA=SESSION_DEFINITION.crisper.schema,RULES=SESSION_DEFINITION.crisper.rules,CHAIN=SCHEMA.order,SUPPORTS=SCHEMA.supports;
const NOT_CONTENT=['memo','question','draft','memo-add'];

// ---- Reading ----
export const nodeRole=node=>node?.span?.label||node?.role;
export const nodeState=node=>node?.kind==='memo'?'memo':node?.kind==='question'?'question':node?.temporary?'empty':node?.content?'filled':'blank';
const fits=(node,want={})=>!!node&&(!want.role||nodeRole(node)===want.role)&&(!want.state||nodeState(node)===want.state)&&(!want.decision||node.decision?.status===want.decision);
export const nodes=(model,want)=>model.nodes.filter(n=>fits(n,want));
const find=(model,id)=>model.nodes.find(n=>n.id===id);
// The first neighbor along a non-memo link, in drawing order.
export const step=(model,id,dir)=>model.edges.filter(e=>!e.memo&&(dir==='prev'?e.to:e.from)===id).map(e=>find(model,dir==='prev'?e.from:e.to)).find(Boolean);
export const linked=(model,from,to)=>model.edges.some(e=>!e.memo&&e.from===from&&e.to===to);
// Every node joined to this one by non-memo links, either way.
export function component(model,id){
  const joined=new Set([id]);let size;
  do{size=joined.size;for(const e of model.edges.filter(e=>!e.memo))if(joined.has(e.from)||joined.has(e.to)){joined.add(e.from);joined.add(e.to);}}while(size!==joined.size);
  return joined;
}
// A rule names the focus and the shape on either side: {focus, prev, next}, nested prev/next walk further.
// Returns the bound nodes (`as`) and the extra slots to fill with the focus (`slot`), or null.
export function match(model,rule,focus){
  if(!fits(focus,rule.focus))return null;
  const bound={},slots=[];
  const walk=(node,want)=>{for(const dir of ['prev','next'])if(want[dir]){const near=step(model,node.id,dir);if(!fits(near,want[dir]))return false;if(want[dir].as)bound[want[dir].as]=near;if(want[dir].slot)slots.push(near);if(!walk(near,want[dir]))return false;}return true;};
  return walk(focus,rule)?{bound,slots}:null;
}
export const rule=name=>RULES[name];

// ---- Type constraints ----
// A direct link joins a role to the next one in order, or a supporting role (자료) to what it supports.
export const linkable=(fromRole,toRole)=>CHAIN.includes(fromRole)&&CHAIN[CHAIN.indexOf(fromRole)+1]===toRole||fromRole===SUPPORTS.from&&SUPPORTS.to.includes(toRole);
export const previousRoles=role=>CHAIN.includes(role)?[...(CHAIN.indexOf(role)>0?[CHAIN[CHAIN.indexOf(role)-1]]:[]),SUPPORTS.from]:[];
export const nextRoles=role=>[...(CHAIN.includes(role)&&role!==CHAIN.at(-1)?[CHAIN[CHAIN.indexOf(role)+1]]:[]),...(role===SUPPORTS.from?CHAIN.concat(SUPPORTS.to.filter(r=>!CHAIN.includes(r))):[])];
const contentNode=node=>!!node&&!node.temporary&&!NOT_CONTENT.includes(node.kind);
export const addable=node=>contentNode(node)&&(CHAIN.includes(nodeRole(node))||Object.hasOwn(SESSION_DEFINITION.graph.formBranches,nodeRole(node)));

// ---- Plans ----
// Linking two nodes: the earlier role starts; roles between them are written as new nodes, or none when they are next to each other.
export function linkPlan(model,fromId,toId){
  const a=find(model,fromId),b=find(model,toId);if(!addable(a)||!addable(b)||a.id===b.id)return null;
  const [start,end]=linkable(nodeRole(b),nodeRole(a))||CHAIN.indexOf(nodeRole(b))>=0&&CHAIN.indexOf(nodeRole(b))<CHAIN.indexOf(nodeRole(a))?[b,a]:[a,b];
  if(linkable(nodeRole(start),nodeRole(end)))return linked(model,start.id,end.id)?null:{start,end,roles:[]};
  const i=CHAIN.indexOf(nodeRole(start)),j=CHAIN.indexOf(nodeRole(end));
  return i>=0&&j>i+1?{start,end,roles:CHAIN.slice(i+1,j)}:null;
}
// Moving one end of an existing link: the kept end stays, the new end must still follow the order.
export function retargetable(model,edge,keep,id){
  const node=find(model,id),other=find(model,keep==='from'?edge.from:edge.to);
  if(!other||!contentNode(node)||id===edge.from||id===edge.to)return false;
  const [from,to]=keep==='from'?[other,node]:[node,other];return linkable(nodeRole(from),nodeRole(to))&&!linked(model,from.id,to.id);
}
// Where an agenda answer attaches by default (the node before the slot it fills, or the node it was asked from), and what it may attach to instead.
export function suggestedLinks(model,agenda){
  const target=find(model,agenda?.targetId);if(!target)return [];
  if(!target.temporary)return [target.id];
  const before=model.edges.find(e=>!e.memo&&e.to===target.id)?.from;return model.nodes.some(n=>n.id===before&&!n.temporary)?[before]:[];
}
export const linkOptions=(model,role)=>model.nodes.filter(n=>contentNode(n)&&n.content&&(role===SUPPORTS.from?linkable(role,nodeRole(n)):linkable(nodeRole(n),role)));
// A sibling copies every link into and out of the node, so it stands as an alternative in the same place.
export const siblingLinks=(model,id)=>({from:model.edges.filter(e=>!e.memo&&e.to===id).map(e=>e.from),to:model.edges.filter(e=>!e.memo&&e.from===id).map(e=>e.to)});
// What one map addition creates before anything is saved: drafts in order (draft:0, draft:1, …) with their links,
// and for an appended node the empty slot after it that a later agenda fills. The server saves the same plan.
export function additionPlan(model,{mode,from,target,role}={}){
  const node=find(model,from);if(!addable(node))return null;
  if(mode==='link'){
    const plan=linkPlan(model,from,target);if(!plan)return null;if(!plan.roles.length)return {drafts:[],link:{from:plan.start.id,to:plan.end.id}};
    // An empty slot already on the way is filled for its role instead of adding a node next to it; only missing steps are new.
    const drafts=[],links=[];let prev=plan.start.id;
    const connect=(a,b)=>{if(a.startsWith('draft:'))drafts[+a.slice(6)].to.push(b);else if(b.startsWith('draft:'))drafts[+b.slice(6)].from.push(a);else if(!linked(model,a,b))links.push({from:a,to:b});};
    plan.roles.forEach((role,i)=>{
      const open=n=>n.temporary&&nodeRole(n)===role&&!drafts.some(d=>d.gapId===n.id),gap=model.nodes.find(n=>open(n)&&linked(model,prev,n.id))||(i===plan.roles.length-1?model.nodes.find(n=>open(n)&&linked(model,n.id,plan.end.id)):null);
      const before=drafts.at(-1);
      if(gap){drafts.push({role,gapId:gap.id,from:[prev],to:[]});if(!linked(model,prev,gap.id))connect(prev,gap.id);if(before?.gapId)before.to=[gap.id];prev=gap.id;}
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
// The server's last word on a plan before saving: every new link follows the type constraints (a sibling may copy a link
// its source already has), and every slot it fills is still empty.
export function checkPlan(model,plan){
  if(!plan)return false;
  const role=id=>id.startsWith('draft:')?plan.drafts[+id.slice(6)]?.role:nodeRole(find(model,id));
  const copies=(a,b)=>a.startsWith('draft:')?model.edges.some(e=>!e.memo&&e.to===b&&nodeRole(find(model,e.from))===role(a)):model.edges.some(e=>!e.memo&&e.from===a&&nodeRole(find(model,e.to))===role(b));
  const made=[...(plan.link?[[plan.link.from,plan.link.to]]:[]),...(plan.links||[]).map(l=>[l.from,l.to]),...plan.drafts.flatMap((d,i)=>d.gapId?[]:[...d.from.map(f=>[f,`draft:${i}`]),...d.to.map(t=>[`draft:${i}`,t])]),...(plan.gap?plan.gap.from.map(f=>[f,'gap']):[])];
  const roleAt=id=>id==='gap'?plan.gap.role:role(id);
  return plan.drafts.every(d=>!d.gapId||nodeState(find(model,d.gapId))==='empty')&&made.every(([a,b])=>linkable(roleAt(a),roleAt(b))||b!=='gap'&&copies(a,b));
}

// ---- Prompts ----
const short=value=>{const text=String(value||'').replace(/\s+/g,' ').trim();return text.length>40?text.slice(0,40)+'…':text;};
// A sub-session's question with the bound neighbors read in (cut at 40 characters).
export const ruleValues=bound=>Object.fromEntries(Object.entries(bound).map(([k,n])=>[k,short(n.content)]));
// Each draft is asked like a one-slot sub-session when its neighbors fit that rule's roles; otherwise by the item's own question.
export function draftPrompt(model,plan,i){
  const draft=plan.drafts[i],roleOf=id=>id?.startsWith('draft:')?plan.drafts[+id.slice(6)]?.role:nodeRole(find(model,id)),values={};
  const prev=draft.from[0],next=draft.to[0],before=find(model,prev),beforeThat=before&&find(model,model.edges.find(e=>!e.memo&&e.to===before.id)?.from);
  for(const n of [beforeThat,before,find(model,next)])if(n?.content)values[nodeRole(n)]=short(n.content);
  const template=SUB_SESSIONS.find(t=>{const r=RULES[t.rule];return r&&t.slots.length===1&&r.focus.role===draft.role&&r.prev?.role===roleOf(prev)&&(!r.next||r.next.role===roleOf(next));});
  const text=template?.prompts[draft.role];
  if(text&&[...text.matchAll(/\{(\w+)\}/g)].every(([,key])=>values[key]))return {text,values};
  const item=preparationDefinition(AGENDA_SCHEMA).find(item=>item.id===draft.role);return {text:item?.question||'',values:{},hint:item?.hint||''};
}
