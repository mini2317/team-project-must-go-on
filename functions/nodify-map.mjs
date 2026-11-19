// Picked nodification results as map additions (D234, wiki/nodification-pipeline.md). Pure, so the meeting wrap-up preview
// and meetings.finish build the same nodes. Every v6 type is a map role now; the memo path stays for
// a type without one. Links: nodify links between picked judgments, and from the map node a
// parent judgment was matched to ('same'/'update'). Only 'add' and 'new-type' proposals can be picked: the rest already sit
// on the map or were dropped in the record.
// v6 types are the service's node types (2026-11-10): one role each, ids kept from the earlier roles where they match.
export const ROLE_OF={'누구':['audience'],'불편':['problem'],'기존과 다른 점':['difference'],'만들 것':['solution'],'기능':['feature'],'작동 방식':['mechanism'],'기술':['technology'],'규칙':['rule'],'좋아지는 것':['effect'],'범위':['feasibility'],'확인 방법':['verification'],'확인 결과':['result'],'만들다 생긴 문제':['issue'],
  // v8 names (Gemini v8d, 2026-11-14): 화면과 흐름 and 데이터 are new service types
  '대상 사용자':['audience'],'해결할 문제':['problem'],'해결법':['solution'],'기대효과':['effect'],'화면과 흐름':['screen'],'데이터':['data'],'처리 방식':['mechanism'],'지킬 조건':['rule'],'개발 중 이슈':['issue']};
export const pickable=(result,id)=>['add','new-type'].includes((result.proposals||[]).find(p=>p.node===id)?.kind);
export const resolvable=(result,id)=>!!resolution(result,id);

// The team's own changes to the links before adding (2026-11-13): links {add:[[from,to]],remove:[[from,to]]}. `to` is a found
// judgment (a run id), `from` a found judgment or a map node (any other id); removals only take away links the run found.
export const RUN_ID=/^n\d{1,4}$/;
export function editedLinks(result,links={}){
  const gone=new Set((links.remove||[]).map(([a,b])=>a+'>'+b)),kept=result.links.filter(l=>!gone.has(l.from+'>'+l.to));
  return [...kept,...(links.add||[]).filter(([a,b])=>!kept.some(l=>l.from===a&&l.to===b)).map(([from,to])=>({from,to}))];
}
// anchors: {clusterId: mapId} — where a group's top judgment hangs on the idea map: a recommended one or one the team
// picked (meetings.finish checks it is a map node the top may hang under).
// A found judgment the system matched to a node already on the map or in this meeting (mapProposals) brings a fix, applied
// when its card stays checked (2026-11-13, user: the team should only have to confirm): 'update' rewrites that node with
// the found text, 'replace' with the text the meeting changed it to (that judgment is then not added again), 'drop' takes
// the node off the map. 'same' needs nothing. Only the first fix per node counts.
export function resolution(result,id){
  const p=(result.proposals||[]).find(x=>x.node===id),N=x=>result.nodes.find(n=>n.id===x);if(!p?.mapId||!N(id))return null;
  if(p.kind==='update')return {kind:'edit',target:p.mapId,text:N(id).text};
  if(p.kind==='replace'){const w=(p.with||[]).map(N).find(Boolean);return w?{kind:'edit',target:p.mapId,text:w.text,via:w.id}:null;}
  if(p.kind==='drop')return {kind:'remove',target:p.mapId};
  return null;
}
export function resolutions(result,picks){
  const out=[],seen=new Set();
  for(const id of picks){const r=resolution(result,id);if(r&&!seen.has(r.target)){seen.add(r.target);out.push({node:id,...r});}}
  return out;
}
// The wrap-up preview with the fixes applied: rewritten nodes carry the new text, removed ones leave with their links.
export function applyResolutions(graph,list){
  const edit=Object.fromEntries(list.filter(r=>r.kind==='edit').map(r=>[r.target,r.text])),gone=new Set(list.filter(r=>r.kind==='remove').map(r=>r.target));
  return {...graph,nodes:graph.nodes.filter(n=>!gone.has(n.id)).map(n=>n.id in edit?{...n,content:edit[n.id],...(n.temporary?{temporary:false,kind:'element'}:{})}:n),edges:graph.edges.filter(e=>!gone.has(e.from)&&!gone.has(e.to))};
}
// gaps: map gap (빈 자리) ids a group may fill (2026-11-15, user: "양식처럼 싹 가노드가 있다고 취급하고, 거기서 붙이거나 넣는 걸로"):
// a group whose anchor is one of them and whose top has no parent in the record fills that gap instead of adding a node;
// the top's text goes into fills[gapId] and the group hangs under the gap's id.
// plans: picks the team decided to do but has not done yet (계획, 2026-11-16, user: "계획이라는 상태건 있어야 할 듯"); their map
// nodes carry plan:true until someone marks them done on the map.
export function nodifyAdditions(result,picks,newId,anchors={},links={},gaps=new Set(),plans=[]){
  const absorbed=new Set(resolutions(result,picks).map(r=>r.via).filter(Boolean));
  const prop=Object.fromEntries((result.proposals||[]).map(p=>[p.node,p])),chosen=result.nodes.filter(n=>picks.includes(n.id)&&pickable(result,n.id)&&!absorbed.has(n.id));
  const all=editedLinks(result,links),fill={};
  for(const n of chosen){const c=(result.clusters||[]).find(c=>c.top===n.id),gap=c&&anchors[c.id];if(ROLE_OF[n.type]?.[0]&&gaps.has(gap)&&!all.some(l=>l.to===n.id)&&!Object.values(fill).includes(gap))fill[n.id]=gap;}
  const ids=Object.fromEntries(chosen.map(n=>[n.id,fill[n.id]||newId(ROLE_OF[n.type]?.[0]?'node':'memo',n.id)])),memo=new Set(chosen.filter(n=>!ROLE_OF[n.type]?.[0]).map(n=>ids[n.id]));
  const at=id=>ids[id]||(['same','update'].includes(prop[id]?.kind)?prop[id].mapId:null)||(RUN_ID.test(id)?null:id),nodes={},memos={},fills={};
  for(const n of chosen){
    if(fill[n.id]){fills[fill[n.id]]={role:ROLE_OF[n.type][0],content:n.text};continue;}
    // The group's place is also the place of a node in it that nothing in the group leads to (the other members of a set).
    const c=(result.clusters||[]).find(c=>c.top===n.id)||(result.clusters||[]).find(c=>c.nodes?.includes(n.id)),anchor=c&&typeof anchors[c.id]==='string'?anchors[c.id]:null;
    const parents=[...new Set([...all.filter(l=>l.to===n.id).map(l=>at(l.from)),anchor].filter(id=>id&&!memo.has(id)))],role=ROLE_OF[n.type]?.[0];
    // One parent (the idea map is a tree): the first, which is a found link before the group's anchor.
    if(role)nodes[ids[n.id]]={role,content:n.text,from:parents.slice(0,1),to:[],...(plans.includes(n.id)?{plan:true}:{})};
    else memos[ids[n.id]]={content:`${n.type}: ${n.text}`,parentId:parents[0]||null};
  }
  // 대안 sets: which members reached the map (their new id) and what the others said, so the map can show them side by side
  // with a two-way line when 제외와 대안 보기 is on (2026-11-16, user: "대안끼리 <->로 표시하고 필터로 끄고 켜며 볼 수 있게").
  // Kept only when at least one member is on the map.
  const alternatives=(result.sets||[]).filter(st=>st.kind==='alt').map(st=>({topic:String(st.topic||'').slice(0,200),nodes:st.nodes.flatMap(id=>{const n=result.nodes.find(x=>x.id===id),role=ROLE_OF[n?.type]?.[0];
    return !role?[]:nodes[ids[id]]?[{id:ids[id]}]:[{role,content:String(n.text||'').slice(0,800)}];})})).filter(a=>a.nodes.length>1&&a.nodes.some(x=>x.id));
  return {nodes,memos,fills,alternatives};
}

// A record that never says what problem the team solves (2026-11-15, user: "해결하고자 하는 문제 자체가 없는 경우도 있구나. 가노드를
// 넣어서 구조적으로 안정적으로 묶어주며 이후 논의를 유도"). When neither the map nor the added nodes hold a 해결할 문제, each added
// 해결법 that hangs from nothing gets its own 해결할 문제 gap above it (2026-11-15, user: "가노드는 각각 따로 만들어둬라").
// With no such 해결법, one gap stands alone. Returns the new gaps [{id, node}] (the caller opens a follow-up on each). `nodes` is nodifyAdditions' nodes.
export function problemGaps(nodes,mapGraph,newId){
  const role=n=>n.span?.label||n.role,real=n=>!n.temporary&&!['memo','question'].includes(n.kind);
  if(mapGraph.nodes.some(n=>real(n)&&role(n)==='problem')||Object.values(nodes).some(n=>n.role==='problem'))return [];
  const gap=()=>({id:newId(),node:{role:'problem',gap:true,content:'',from:[],to:[]}});
  const gaps=Object.values(nodes).filter(n=>n.role==='solution'&&!n.from.length).map(n=>{const g=gap();n.from=[g.id];return g;});
  // No 해결법 to hang one under: still one gap, so the next discussion asks what problem the project solves.
  return gaps.length||!Object.keys(nodes).length?gaps:[gap()];
}

// Where a quote sits in the record (shared with the browser's 원문 보기, 2026-11-18).
export const at=(text,s,occ=1)=>{if(typeof s!=='string'||!s.trim())return -1;let a=-1;for(let i=0;i<Math.max(1,occ|0);i++){a=text.indexOf(s,a+1);if(a<0)return -1;}return a;};
// A node that spans an item and its sub-items is copied across line breaks and indentation, where models drift on spaces.
// Exact first; otherwise the same characters with any run of whitespace standing for any other, and the record's own
// characters are kept (2026-11-15).
export function locate(text,s,occ=1){
  const a=at(text,s,occ);if(a>=0)return {start:a,end:a+s.length,text:s};
  if(typeof s!=='string'||!s.trim())return null;
  const re=new RegExp(s.trim().split(/\s+/).map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s+'),'g');
  let m=null;for(let i=0;i<Math.max(1,occ|0);i++){m=re.exec(text);if(!m)return null;}
  return {start:m.index,end:m.index+m[0].length,text:m[0]};
}
