// The idea map as a project schema (2026-11-18, user: "서비스 아이디어 맵도 라벨링 사이트의 스키마 보기로 맞춰"). 해결할 문제
// and 누구 stand apart as the project's own columns. Each 해결법 is one box with the nodes that belong to it (2026-11-18, user:
// "같은 묶음끼리 박스로 묶으면 좋을 거 같은데", "해결책마다 노드가 있는 거 아니었어?"): the 해결법, then one column per slot it
// holds in the slot order of the chains below, then its empty slots as 가노드. A node belongs to the 해결법 its upper links lead
// to; one that leads to none or to several is in a 미분류 box. Anything that is not a slot (memos, questions, older kinds, 향후
// 논의) goes in a last box so nothing leaves the map. Pure: nodes, links and sizes in, card positions, labels and boxes out.
import {NODE_TYPES} from './project-types.mjs';
export const CHAINS=[['problem','audience'],['feature','mechanism','screen','data','technology'],['difference','effect','verification','result'],['feasibility','rule']];
export const SLOTS=CHAINS.flat(),PROJECT=['problem','audience'],IMPLEMENTATION=SLOTS.filter(r=>!PROJECT.includes(r));
const role=n=>n.span?.label||n.role,label=r=>NODE_TYPES.nodes[r]?.label||r;
const slotted=n=>!['memo','question','future-discussion'].includes(n.kind)&&(role(n)==='solution'||SLOTS.includes(role(n)));

// 팀 규칙 is not here (2026-11-21): a review status would take it out of get_context's 팀 규칙, which every agent must follow.
export const VALIDITY_ROLES=['problem','goal','audience','importance','reality','difference','effect','benefit','feasibility','criterion','verification','result','contribution'];
export const IMPLEMENTATION_ROLES=['issue','feature','mechanism','technology','technologyReason','data','dataPlan','screen','flow'];
export const JUDGMENT_STATUS={confirmed:'채택',pending:'검토 필요',excluded:'제외'};
export const isValidityJudgment=n=>!n.temporary&&!n.removed&&!['memo','question','draft'].includes(n.kind)&&VALIDITY_ROLES.includes(role(n))&&!!n.content?.trim();
// 구현 판단도 같은 세 상태 (2026-11-27, user: "구현 판단이나 타당성 판단이나 결국 채택 / 제외는 똑같이 필요하지 않아?", "채택 / 제외 /
// 검토 필요로 3단계로 토글"): every judgment, validity or implementation, is 채택, 제외 or 검토 필요. A judgment nobody has set
// stays 채택 as before. 팀 규칙 still has no status (above); the team takes one off the map instead.
// 해결법은 구현 트리의 뿌리이며, 부모 해결법을 요구하는 하위 역할 목록과 구분한다.
export const REVIEWED_ROLES=['solution',...VALIDITY_ROLES,...IMPLEMENTATION_ROLES];
export const isReviewable=n=>!n.temporary&&!n.removed&&!['memo','question','draft'].includes(n.kind)&&REVIEWED_ROLES.includes(role(n))&&!!n.content?.trim();
export function judgmentStatus(node,review){
  if(node.rejectedPreview||['rejected','alternative'].includes(node.decision?.status))return 'excluded';
  return review?.status||(Object.hasOwn(JUDGMENT_STATUS,node.judgment)?node.judgment:null)||(node.decision?.sourceStatus==='deferred'||node.decision?.status==='deferred'?'pending':'confirmed');
}

// 해결법 that say the same thing share one box (2026-11-18, user: "카드는 둘 다 남기고 같은 상자에 넣게 하는거지 중요한 건 같은
// 상자냐 아니냐고"): the same text once spaces and punctuation are set aside. Both cards stay; nothing is merged or saved.
// Returns each 해결법's box: the id of the first 해결법 with its text.
export function solutionBoxes(model){
  const key=n=>String(n.content||'').replace(/[\s\p{P}]/gu,'').toLowerCase(),first=new Map(),out=new Map();
  for(const n of model.nodes)if(slotted(n)&&role(n)==='solution'){const k=key(n);if(!k){out.set(n.id,n.id);continue;}if(!first.has(k))first.set(k,n.id);out.set(n.id,first.get(k));}
  // 해결법 the system judged + (model.pluses, functions/relations.mjs) share a box too.
  const top=id=>out.get(id)===id?id:top(out.get(id));
  for(const e of model.pluses||[])if(out.has(e.from)&&out.has(e.to)){const a=top(e.from),b=top(e.to);if(a!==b)for(const [id,v] of out)if(top(v)===b)out.set(id,a);}
  return out;
}
// The box each node belongs to (null: none or several), following upper links to a 해결법; an empty slot card names its own (anchor).
export function owners(model){
  const box=solutionBoxes(model),byId=new Map(model.nodes.map(n=>[n.id,n])),parents=new Map();
  for(const e of model.edges||[])if(!e.memo&&!e.future&&!e.alt&&!e.extra&&byId.has(e.from)&&byId.has(e.to))(parents.get(e.to)||parents.set(e.to,[]).get(e.to)).push(e.from);
  const out=new Map();
  for(const n of model.nodes){if(!slotted(n)||PROJECT.includes(role(n)))continue;if(role(n)==='solution'){out.set(n.id,box.get(n.id));continue;}if(n.anchor){out.set(n.id,n.anchor);continue;}
    const found=new Set(),seen=new Set([n.id]),queue=[...(parents.get(n.id)||[])];
    for(const p of queue){if(seen.has(p))continue;seen.add(p);if(role(byId.get(p))==='solution')found.add(box.get(p));else queue.push(...(parents.get(p)||[]));}
    out.set(n.id,found.size===1?[...found][0]:null);}
  return out;
}

// The map with a 가노드 for each slot nothing fills yet, never saved: 해결할 문제, 누구 and 해결법 once (slot:<role>), and each
// 해결법's next empty slot in each chain, in its box (slot:<해결법 id>:<role>). `base` keeps the map without them, so linking and adding never
// offer a 가노드 as a real node.
export function withSlots(graph){
  const own=owners(graph),gap=(r,anchor)=>({id:anchor?`slot:${anchor}:${r}`:'slot:'+r,kind:'gap',temporary:true,slot:true,role:r,label:label(r),content:'',question:NODE_TYPES.nodes[r]?.question||'',...(anchor?{anchor}:{})});
  const has=new Set(graph.nodes.filter(slotted).map(role)),gaps=['solution',...PROJECT].filter(r=>!has.has(r)).map(r=>gap(r));
  // Fewer empty cards (2026-11-18, user: "빈 칸은 줄여줘"): per chain, only the slot after the last one this 해결법 fills.
  const box=solutionBoxes(graph);for(const s of graph.nodes.filter(n=>slotted(n)&&role(n)==='solution'&&!n.temporary&&box.get(n.id)===n.id)){const mine=new Set(graph.nodes.filter(n=>own.get(n.id)===s.id).map(role));
    for(const chain of CHAINS.slice(1)){const next=chain[chain.findLastIndex(r=>mine.has(r))+1];if(next&&!mine.has(next))gaps.push(gap(next,s.id));}}
  return gaps.length?{...graph,nodes:[...graph.nodes,...gaps],base:graph.base||graph}:graph;
}

// Inside a column, cards that relate get their own box (2026-11-18, user: "상자 안에서 마찬가지로 네모박스쳐야지", "그 내부에서 또
// 걔네들끼리의 +/-/0을 따져야"): + for cards that say the same thing (the same text once spaces and punctuation are set
// aside), − for cards a meeting record kept as alternatives (model.alts: one of them is picked); 0 (no box) otherwise.
// A column is a list of items: a node id, or {kind:'+'|'-', items}. A − box may hold + boxes.
const textKey=n=>String(n?.content||'').replace(/[\s\p{P}]/gu,'').toLowerCase();
export function relate(ids,model){
  const byId=new Map(model.nodes.map(n=>[n.id,n])),units=[],byKey=new Map();
  for(const id of ids){const k=textKey(byId.get(id));if(k&&byKey.has(k))byKey.get(k).push(id);else{const u=[id];units.push(u);if(k)byKey.set(k,u);}}
  // The system's + (model.pluses) joins units first; − edges (model.alts; system:true when the system judged them) then group them.
  for(const e of model.pluses||[]){const a=units.findIndex(u=>u.includes(e.from)),b=units.findIndex(u=>u.includes(e.to));if(a>=0&&b>=0&&a!==b){units[a].push(...units[b]);units.splice(b,1);}}
  const unitOf=new Map(units.flatMap((u,i)=>u.map(id=>[id,i]))),up=units.map((_,i)=>i),find=i=>up[i]===i?i:(up[i]=find(up[i])),system=new Set();
  for(const e of model.alts||[])if(unitOf.has(e.from)&&unitOf.has(e.to)){up[find(unitOf.get(e.from))]=find(unitOf.get(e.to));if(e.system)system.add(e.from);}
  const plus=u=>u.length>1?{kind:'+',items:u}:u[0],groups=new Map();
  units.forEach((u,i)=>(groups.get(find(i))||groups.set(find(i),[]).get(find(i))).push(u));
  return [...groups.values()].map(g=>g.length>1?{kind:'-',items:g.map(plus),...(g.flat().some(id=>system.has(id))?{system:true}:{})}:plus(g[0]));
}

// The project columns, one box per 해결법 text (its columns: the 해결법 cards, filled slots, empty slots), then 미분류 and 그 밖.
export function schemaColumns(model){
  const own=owners(model),of=(list,r)=>list.filter(n=>slotted(n)&&role(n)===r).map(n=>n.id);
  const columns=list=>{const filled=r=>list.some(n=>role(n)===r&&!n.temporary),impl=IMPLEMENTATION.filter(r=>of(list,r).length);
    return [...impl.filter(filled),...impl.filter(r=>!filled(r))].map(r=>relate(of(list,r),model));};
  const box=solutionBoxes(model),solutions=model.nodes.filter(n=>slotted(n)&&role(n)==='solution'),heads=solutions.filter(n=>box.get(n.id)===n.id);
  const boxes=heads.map(h=>({solution:h.id,columns:[relate(solutions.filter(n=>box.get(n.id)===h.id).map(n=>n.id),model),...columns(model.nodes.filter(n=>role(n)!=='solution'&&own.get(n.id)===h.id))]}));
  const loose=model.nodes.filter(n=>own.has(n.id)&&own.get(n.id)===null);if(loose.length)boxes.push({solution:null,label:'해결법이 정해지지 않은 노드',columns:columns(loose)});
  const other=model.nodes.filter(n=>!slotted(n)).map(n=>n.id);if(other.length)boxes.push({solution:null,label:'그 밖',columns:[other]});
  return {project:PROJECT.map(r=>relate(of(model.nodes,r),model)).filter(c=>c.length),boxes};
}

// Card positions on the canvas (the map's card width), with the section labels and the boxes to draw. Columns carry no
// label of their own: each card names its kind.
export function schemaLayout(model,sizes={}){
  const W=300,GAP=28,V=14,PAD=16,HEAD=30,TOP=40,IN=10,ARROW=40,size=id=>sizes[id]||{width:W,height:146};
  const cols=schemaColumns(model),positions=new Map(),labels=[],boxes=[];
  // The + box carries no label (2026-11-18, user: "+(같은 관계) 칩은 빼라").
  // An item at (x, y): a card, or a box around its items. Returns its bottom and right edges.
  // A − group has no box (2026-11-18, user: "하나 고르라는 거는 그냥 화살표 <->로 표시하자"): its items sit one under another and
  // the canvas joins them with two-way arrows (model.alts).
  const place=(item,x,y)=>{if(typeof item==='string'){const h=size(item).height;positions.set(item,{x,y,width:W,height:h});return [y+h,x+W];}
    if(item.kind==='-'){let cy=y,right=x+W,bottom=y;for(const child of item.items){const [b,r]=place(child,x,cy);bottom=b;cy=b+ARROW;right=Math.max(right,r);}return [bottom,right];}
    let cy=y+IN,right=x+IN+W;for(const child of item.items){const [b,r]=place(child,x+IN,cy);cy=b+V;right=Math.max(right,r);}
    boxes.push({x,y,width:right+IN-x,height:cy-V+IN-y,text:'',kind:item.kind});return [cy-V+IN,right+IN];};
  const column=(items,x,y)=>{let bottom=y,right=x+W;for(const item of items){const [b,r]=place(item,x,y);bottom=b;right=Math.max(right,r);y=b+V;}return [bottom,right];};
  let x=20;if(cols.project.length){labels.push({x,y:8,text:'프로젝트',kind:'section'});for(const c of cols.project){x=column(c,x,TOP)[1]+GAP;}x+=20;}
  let y=TOP;if(cols.boxes.some(b=>b.solution))labels.push({x,y:8,text:'해결법',kind:'section'});
  for(const b of cols.boxes){const top=y+(b.label?HEAD:PAD);let cx=x+PAD,bottom=top;
    for(const c of b.columns){const [bt,r]=column(c,cx,top);bottom=Math.max(bottom,bt);cx=r+GAP;}
    boxes.push({x,y,width:cx-GAP+PAD-x,height:bottom+PAD-y,text:b.label||''});y=bottom+PAD+24;}
  // 해결법 boxes are filled, so they go under the relation boxes inside them.
  return {positions,labels,boxes:boxes.sort((a,b)=>!!a.kind-!!b.kind)};
}

// The links the schema draws (2026-11-18, user: "화살표 다시 들여오면 어떰.. 같은 애들끼리는 이미 상자로 묶었으니", "해결할 문제랑
// 해결법을 이으라고 한 적은 없는데"): only links between two nodes of the same 해결법 box, neither of them a 해결법 (e.g. 기능 →
// 처리 방식). Links across sections or boxes, and from a 해결법, are left to the boxes.
export function schemaLinks(model){
  const own=owners(model),byId=new Map(model.nodes.map(n=>[n.id,n])),inner=id=>role(byId.get(id)||{})!=='solution'&&own.get(id);
  return (model.edges||[]).filter(e=>inner(e.from)&&own.get(e.from)===own.get(e.to)&&inner(e.to));
}
