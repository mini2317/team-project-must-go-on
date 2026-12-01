// Graph rule primitives shared by agenda recommendation, preparation and direct map editing.
// Steps and semantic conditions live in graph-programs.mjs; only jev.mjs performs model I/O.
// These primitives read a snapshot and return plans, never writes. NODE_TYPES constrains node roles and links;
// existing shape patterns remain JSON rules in session-definition.json.
import {SESSION_DEFINITION,SUB_SESSIONS,NODE_TYPES,FORM_TOPOLOGY,preparationDefinition,AGENDA_SCHEMA} from './project-types.mjs';

const RULES=SESSION_DEFINITION.graphRules.rules,CHAIN=NODE_TYPES.order,NODES=NODE_TYPES.nodes;
const NOT_CONTENT=['memo','question','draft','memo-add'];

// ---- Reading ----
export const nodeRole=node=>node?.span?.label||node?.role;
export const nodeState=node=>node?.kind==='memo'?'memo':node?.kind==='question'?'question':node?.temporary?'empty':node?.content?'filled':'blank';
const fits=(node,want={})=>!!node&&(!want.role||nodeRole(node)===want.role)&&(!want.state||nodeState(node)===want.state)&&(!want.decision||node.decision?.status===want.decision);
export const nodes=(model,want)=>model.nodes.filter(n=>fits(n,want));
const find=(model,id)=>model.nodes.find(n=>n.id===id);
// The first neighbor along a non-memo link, in drawing order.
export const step=(model,id,dir,want)=>model.edges.filter(e=>!e.memo&&(dir==='prev'?e.to:e.from)===id).map(e=>find(model,dir==='prev'?e.from:e.to)).find(n=>fits(n,want));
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
  const walk=(node,want)=>{for(const dir of ['prev','next'])if(want[dir]){const candidates=model.edges.filter(e=>!e.memo&&(dir==='prev'?e.to:e.from)===node.id).map(e=>find(model,dir==='prev'?e.from:e.to)).filter(n=>fits(n,want[dir]));if(candidates.length!==1)return false;const near=candidates[0];if(want[dir].as)bound[want[dir].as]=near;if(want[dir].slot)slots.push(near);if(!walk(near,want[dir]))return false;}return true;};
  return walk(focus,rule)?{bound,slots}:null;
}
export const rule=name=>RULES[name];

// ---- Type constraints ----
// A direct link joins a role to one NODE_TYPES lists after it (next), or a supporting role (자료) to what it attaches to.
export const linkable=(fromRole,toRole)=>!!(NODES[fromRole]?.next?.includes(toRole)||NODES[fromRole]?.attachesTo?.includes(toRole));
// linksTo: a link a person may draw by hand, kept out of forms and build-on menus (새롭게 제공하는 가치 ↔ 차별점).
const joined=(a,b)=>!!(NODES[a]?.linksTo?.includes(b)||NODES[b]?.linksTo?.includes(a));
const allowed=(model,from,to)=>joined(from,to)||(!model.nodes.some(n=>n.topology)&&['problem','solution','effect'].includes(from)&&['problem','solution','effect'].includes(to)?['problem:solution','solution:effect','solution:problem'].includes(from+':'+to):linkable(from,to));
// Whether NODE_TYPES names this pair (next, attachesTo, linksTo, legacy orders). Any other link is still allowed and is drawn
// as a dotted 관련 link (2026-11-16, user: "막는 건 없애자 점선으로 관련을 나타내자").
export const typed=(from,to)=>joined(from,to)||linkable(from,to)||!!NODES[from]?.legacyNext?.includes(to)||['problem:solution','solution:effect','solution:problem'].includes(from+':'+to);
export const previousRoles=role=>Object.hasOwn(NODES,role)?Object.keys(NODES).filter(r=>linkable(r,role)):[];
export const nextRoles=role=>[...(NODES[role]?.next||[]),...(NODES[role]?.attachesTo||[])];
// The earlier answer a page of this role continues: the step before it on the main path, or the one role it attaches to
// (불편 → 문제). 자료 attaches to many and names its own target instead.
// A role off the main chain with exactly one role leading to it (기술 → 기술로 얻는 것) takes that one as its earlier answer.
export const parentRole=role=>{const n=NODES[role];if(!n)return null;const at=CHAIN.indexOf(role);if(at>0)return CHAIN[at-1];if(n.attachesTo?.length===1)return n.attachesTo[0];if(at===0)return null;const from=Object.keys(NODES).filter(r=>!CHAIN.includes(r)&&(NODES[r].next?.includes(role)||NODES[r].legacyNext?.includes(role)));return from.length===1?from[0]:null;};
const contentNode=node=>!!node&&!node.temporary&&!NOT_CONTENT.includes(node.kind);
// Only roles NODE_TYPES declares can be built on from the map.
export const addable=node=>contentNode(node)&&Object.hasOwn(NODES,nodeRole(node));

// ---- Plans ----
// Whether a path of non-memo links already runs from one node to another; a link back along it would make a loop.
export function reaches(model,from,to){
  const seen=new Set([from]),queue=[from];
  while(queue.length){const id=queue.shift();if(id===to)return true;for(const e of model.edges)if(!e.memo&&e.from===id&&!seen.has(e.to)){seen.add(e.to);queue.push(e.to);}}
  return false;
}
// Linking two nodes: a direct link in the clicked direction when NODE_TYPES allows it (a 해결법 may lead to a new 문제),
// else a link along the main order with its earlier role first; roles between them are written as new nodes. Any other pair
// is linked directly in the clicked direction as 관련 (2026-11-16). Never a loop.
export function linkPlan(model,fromId,toId){
  const a=find(model,fromId),b=find(model,toId);if(!addable(a)||!addable(b)||a.id===b.id)return null;
  const direct=(start,end)=>linked(model,start.id,end.id)?null:{start,end,roles:[]},ahead=(x,y)=>CHAIN.indexOf(nodeRole(y))===CHAIN.indexOf(nodeRole(x))+1;
  if(allowed(model,nodeRole(a),nodeRole(b))&&!reaches(model,b.id,a.id))return direct(a,b);
  const [start,end]=allowed(model,nodeRole(b),nodeRole(a))&&(ahead(b,a)||NODES[nodeRole(b)]?.attachesTo)||CHAIN.indexOf(nodeRole(b))>=0&&CHAIN.indexOf(nodeRole(b))<CHAIN.indexOf(nodeRole(a))?[b,a]:[a,b];
  if(reaches(model,end.id,start.id))return reaches(model,b.id,a.id)?null:direct(a,b);
  if(allowed(model,nodeRole(start),nodeRole(end))&&(ahead(start,end)||NODES[nodeRole(start)]?.attachesTo))return direct(start,end);
  const i=CHAIN.indexOf(nodeRole(start)),j=CHAIN.indexOf(nodeRole(end));
  return i>=0&&j>i+1?{start,end,roles:CHAIN.slice(i+1,j)}:reaches(model,b.id,a.id)?null:direct(a,b);
}
// Moving one end of an existing link: the kept end stays; any new end is fine unless it doubles a link or makes a loop.
export function retargetable(model,edge,keep,id){
  const node=find(model,id),other=find(model,keep==='from'?edge.from:edge.to);
  if(!other||!contentNode(node)||id===edge.from||id===edge.to)return false;
  const [from,to]=keep==='from'?[other,node]:[node,other];return !linked(model,from.id,to.id)&&!reaches(model,to.id,from.id);
}
// Where an agenda answer attaches by default (the node before the slot it fills, or the node it was asked from), and what it may attach to instead.
export function suggestedLinks(model,agenda){
  const target=find(model,agenda?.targetId);if(!target)return [];
  if(!target.temporary)return [target.id];
  const supports=NODES[nodeRole(target)]?.attachesTo?.length,before=model.edges.find(e=>!e.memo&&(supports?e.from:e.to)===target.id)?.[supports?'to':'from'];return model.nodes.some(n=>n.id===before&&!n.temporary)?[before]:[];
}
export const linkOptions=(model,role)=>model.nodes.filter(n=>contentNode(n)&&n.content);
// A sibling copies every link into and out of the node, so it stands as an alternative in the same place.
export const siblingLinks=(model,id)=>({from:model.edges.filter(e=>!e.memo&&e.to===id).map(e=>e.from),to:model.edges.filter(e=>!e.memo&&e.from===id).map(e=>e.to)});
// What one map addition creates before anything is saved: drafts in order (draft:0, draft:1, …) with their links,
// and for an appended node the empty slot after it that a later agenda fills. The server saves the same plan.
export function additionPlan(model,{mode,from,target,role}={}){
  if(role==='rule'&&(mode!=='append'||!model.nodes.some(n=>nodeRole(n)==='solution'&&!n.temporary&&reaches(model,n.id,from))))return null;
  if(mode==='root')return !from&&!target&&NODES[role]&&!NODES[role].retired&&!['empty','evidence'].includes(role)?{drafts:[{role,from:[],to:[]}]}:null;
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
  if(role==='importance'&&model.nodes.some(n=>n.topology===FORM_TOPOLOGY))return null;
  if(mode==='prepend'){if(!previousRoles(nodeRole(node)).includes(role))return null;return {drafts:[{role,from:[],to:[from]}]};}
  if(mode==='append'){if(!allowed(model,nodeRole(node),role))return null;const after=node.topology||!CHAIN.includes(role)?null:CHAIN[CHAIN.indexOf(role)+1];return {drafts:[{role,from:[from],to:[]}],...(after?{gap:{role:after,from:['draft:0'],to:[]}}:{})};}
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
  return plan.drafts.every(d=>!d.gapId||nodeState(find(model,d.gapId))==='empty')&&made.every(([a,b])=>allowed(model,roleAt(a),roleAt(b))||b!=='gap'&&copies(a,b));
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
