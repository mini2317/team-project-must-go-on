// 관계 검토 (D214): relations between the team's past decisions that need another look, found by rules only. Every relation
// comes with the observed facts behind it; the team decides in a meeting (keep, revise, or drop), and a kept relation is not
// raised again until one of its facts changes (its fingerprint). Nothing here changes the map.
// A rule only finds a candidate. 'changed' and 'parallel' are shown only after Jev read the texts and judged that the team
// should look again (map.reviewChecks, same fingerprint); an unjudged candidate stays hidden (pending) until it is judged.
import {NODE_TYPES,nodeTitle} from './project-types.mjs';
import {nodeRole} from './preparation-graph.mjs';

const real=n=>n&&!n.temporary&&!['memo','question','memo-add'].includes(n.kind)&&!n.removed&&!n.deleted;
// A short stable id for map keys, the same in the browser and on the server (FNV-1a, not a security hash).
export function relationKey(text){let h=0x811c9dc5;for(const c of String(text)){h^=c.codePointAt(0);h=Math.imul(h,16777619)>>>0;}return h.toString(16).padStart(8,'0');}
const supporting=role=>!!NODE_TYPES.nodes[role]?.attachesTo?.length;

// When a node was last decided: its meeting decision, or when it was added or filled on the map.
export function decidedAt(node,opening){
  const mapping=(opening.sharedMappings||[]).find(m=>node.id===`purpose:${m.id}`||node.id.startsWith(`purpose:${m.id}:`)||node.id.startsWith(`gap:purpose:${m.id}:`));
  if(mapping)return mapping.nodeDecisions?.[node.id]?.updatedAt||mapping.decision?.updatedAt||0;
  return opening.map?.nodes?.[node.id]?.createdAt||opening.map?.edits?.[node.id]?.updatedAt||0;
}
const changedAt=(node,opening)=>opening.map?.edits?.[node.id]?.content!==undefined?opening.map.edits[node.id].updatedAt||0:0;
const day=ms=>{const d=new Date(ms);return `${d.getMonth()+1}/${d.getDate()}`;};

export const JUDGED=['changed','parallel'];
// D225: off in the MVP (no agenda cards, no Jev checks). Turn on only with a basis for the rules.
export const RELATION_REVIEWS=false;
export function reviewRelations(opening,graph,{pending=false}={}){
  const nodes=graph.nodes.filter(real),byId=new Map(nodes.map(n=>[n.id,n])),edges=graph.edges.filter(e=>!e.memo&&!e.temporary&&byId.has(e.from)&&byId.has(e.to));
  const kept=opening.map?.reviews||{},judged=opening.map?.reviewChecks||{},found=[];
  const add=(kind,key,target,fingerprint,reason,values,extra={})=>{const id=`${kind}-${relationKey(key)}`;if(kept[id]?.fingerprint===fingerprint&&kept[id].outcome==='keep')return;
    const check=judged[id]?.fingerprint===fingerprint?judged[id]:null;if(pending?!JUDGED.includes(kind)||check:JUDGED.includes(kind)&&!check?.needed)return;found.push({id,kind,targetId:target.id,targetRole:nodeRole(target),fingerprint,reason,values,...extra});};
  // 1. A node changed after nodes below it were decided. Jev checks its children first and goes further down only through a
  // node it judged affected (and the team has not kept), so a change is followed along the graph as far as it reaches.
  // A node decided or edited after the change already saw it, and its own edit starts its own walk.
  const below=new Map();for(const e of edges)if(!supporting(nodeRole(byId.get(e.from))))below.set(e.from,[...(below.get(e.from)||[]),e.to]);
  for(const up of nodes){
    const changed=changedAt(up,opening);if(!changed)continue;
    const fingerprint=String(changed),queue=[{id:up.id,path:[]}],seen=new Set([up.id]);
    while(queue.length){const {id,path}=queue.shift();for(const next of below.get(id)||[]){
      if(seen.has(next))continue;seen.add(next);const low=byId.get(next),decided=decidedAt(low,opening);
      if(!decided||decided>=changed||changedAt(low,opening)>=changed)continue;
      const key=`${up.id}>${low.id}`,rid=`changed-${relationKey(key)}`;
      add('changed',key,low,fingerprint,'‘{upper}’이(가) {changed}에 바뀌었는데, 그 아래 ‘{lower}’는 {decided}에 정한 뒤로 다시 보지 않았어요.',{upper:nodeTitle(up.content),lower:nodeTitle(low.content),changed:day(changed),decided:day(decided)},{upperId:up.id,pathIds:path});
      if(judged[rid]?.fingerprint===fingerprint&&judged[rid].needed&&!(kept[rid]?.fingerprint===fingerprint&&kept[rid].outcome==='keep'))queue.push({id:next,path:[...path,next]});
    }}
  }
  // 2. A decision left on its own: what it hung from is gone from the map.
  for(const n of nodes){const role=nodeRole(n);if(['problem','evidence'].includes(role)||supporting(role))continue;
    // A link to an empty slot still counts: only a node with nothing at all around it is left on its own.
    if(!graph.edges.some(e=>!e.memo&&(e.from===n.id||e.to===n.id)))add('orphan',n.id,n,'orphan','‘{lower}’이(가) 이어져 있던 판단이 맵에서 빠져 혼자 남았어요.',{lower:nodeTitle(n.content)});}
  // 3. Several solutions adopted for one problem: the newest one is asked whether it should stand beside the others.
  for(const p of nodes.filter(n=>nodeRole(n)==='problem')){
    const solutions=edges.filter(e=>e.from===p.id).map(e=>byId.get(e.to)).filter(n=>nodeRole(n)==='solution');
    if(solutions.length<2)continue;const newest=[...solutions].sort((a,b)=>decidedAt(b,opening)-decidedAt(a,opening))[0];
    add('parallel',p.id,newest,solutions.map(s=>s.id).sort().join(','),'‘{upper}’ 문제에 채택한 해결법이 {n}개예요. ‘{lower}’를 다른 해결법과 함께 둘지 정해요.',{upper:nodeTitle(p.content),lower:nodeTitle(newest.content),n:String(solutions.length)},{upperId:p.id,solutionIds:solutions.map(x=>x.id)});
  }
  // Material marked 반박과 한계 is only a hint (D198); it opens no relation here.
  return found;
}
