// The idea map as a project schema (2026-11-18, user: "서비스 아이디어 맵도 라벨링 사이트의 스키마 보기로 맞춰"), the layout the
// labeling site's 서비스 맵 drew first: 해결할 문제 and 누구 stand apart as the project's own columns, then the 해결법 and one
// column per slot it holds, in the slot order of the chains below. A slot with nothing yet is a 가노드 at the end. Judgments of
// one slot that cannot both hold (대안, and every 해결법 but the latest) sit together in one dashed box the team decides on.
// Anything that is not a slot (memos, questions, older kinds, 향후 논의) goes in a last column so nothing leaves the map.
// Pure: nodes and sizes in, card positions and the labels and boxes to draw out.
import {NODE_TYPES} from '../functions/project-types.mjs';
export const CHAINS=[['problem','audience'],['feature','mechanism','screen','data','technology'],['difference','effect','verification','result'],['feasibility','rule']];
export const SLOTS=CHAINS.flat(),PROJECT=['problem','audience'],IMPLEMENTATION=SLOTS.filter(r=>!PROJECT.includes(r));
const role=n=>n.span?.label||n.role,label=r=>NODE_TYPES.nodes[r]?.label||r;
const slotted=n=>!['memo','question','future-discussion'].includes(n.kind)&&(role(n)==='solution'||SLOTS.includes(role(n)));

// The map with a 가노드 for every slot nothing fills yet (ids slot:<role>, never saved). `base` keeps the map without them,
// so linking and adding never offer a 가노드 as a real node.
export function withSlots(graph){
  const has=new Set(graph.nodes.filter(slotted).map(role)),gap=r=>({id:'slot:'+r,kind:'gap',temporary:true,slot:true,role:r,label:label(r),content:'',question:NODE_TYPES.nodes[r]?.question||''});
  const missing=['solution',...SLOTS].filter(r=>!has.has(r));
  return missing.length?{...graph,nodes:[...graph.nodes,...missing.map(gap)],base:graph.base||graph}:graph;
}

// Columns of groups of node ids. A group of two or more is a − box. The 해결법 column leads with the latest 해결법.
export function schemaColumns(model){
  const nodes=model.nodes,order=new Map(nodes.map((n,i)=>[n.id,i])),of=r=>nodes.filter(n=>slotted(n)&&role(n)===r);
  const up={},find=x=>up[x]===undefined||up[x]===x?(up[x]=x):(up[x]=find(up[x])),join=(a,b)=>{up[find(a)]=find(b);};
  for(const e of model.alts||[])if(order.has(e.from)&&order.has(e.to))join(e.from,e.to);
  const solutions=of('solution').filter(n=>!n.temporary),top=solutions.at(-1);for(const s of solutions)if(s!==top)join(s.id,top.id);
  const groups=list=>{const g={};for(const n of list)(g[find(n.id)]??=[]).push(n.id);return Object.values(g).sort((a,b)=>order.get(a[0])-order.get(b[0]));};
  const column=r=>({role:r,label:label(r),groups:groups(of(r))});
  const solution=column('solution');if(top)solution.groups.sort((a,b)=>b.includes(top.id)-a.includes(top.id)).forEach(g=>g.sort((a,b)=>(b===top.id)-(a===top.id)));
  const filled=r=>of(r).some(n=>!n.temporary),impl=IMPLEMENTATION.filter(r=>of(r).length);
  const other=nodes.filter(n=>!slotted(n)).map(n=>[n.id]);
  return {project:PROJECT.filter(r=>of(r).length).map(column),solution:[solution,...[...impl.filter(filled),...impl.filter(r=>!filled(r))].map(column)],...(other.length?{other:{role:'other',label:'그 밖',groups:other}}:{})};
}

// Card positions on the canvas (the map's card width), with the section labels and the − boxes to draw. Columns carry no
// label of their own: each card names its kind.
export function schemaLayout(model,sizes={}){
  const W=300,GAP=28,SECTION=48,V=14,PAD=12,TOP=40,size=id=>sizes[id]||{width:W,height:146};
  const cols=schemaColumns(model),positions=new Map(),labels=[],boxes=[];let x=20;
  const place=(col)=>{let y=TOP;
    for(const g of col.groups){const box=g.length>1;if(box)y+=22;const y0=y;
      for(const id of g){const h=size(id).height;positions.set(id,{x:box?x+PAD:x,y,width:box?W-PAD*2:W,height:h});y+=h+V;}
      if(box){boxes.push({x:x-2,y:y0-24,width:W+4,height:y-y0+20,text:`− 함께 성립하지 않음 · 팀이 정할 것 ${g.length}개`});y+=14;}}
    x+=W+GAP;};
  const section=(text,list)=>{if(!list.length)return;labels.push({x,y:8,text,kind:'section'});list.forEach(place);x+=SECTION-GAP;};
  section('프로젝트',cols.project);section('해결법',cols.solution);if(cols.other)section('그 밖',[cols.other]);
  return {positions,labels,boxes};
}
