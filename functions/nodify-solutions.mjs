// Which 해결법 each found judgment is about (D272, 2026-11-19, user: "구현해"). Gemini applies the rules found in the labels:
// S1 the solution most recently introduced or named again in this record, S2 a revised solution is the same solution, S3 with
// no solution in this record, the one the previous meeting talked about last. On the same 82 labeled judgments an LLM
// alone got 85%, with these rules 95% (Gemini flash-lite) to 99% (Codex) (output/solution-rule/).
// The answer only places things: a judgment whose solution is in this record hangs under it; one whose solution is on the
// map gets that solution as its recommended place. The team still confirms in the wrap-up.
export const SOLUTION_PROMPT=`You read one team meeting record. Its judgments were already found: each has an id, a kind, a one-line text and where it starts in the record. "earlier" lists the 해결법 (solutions) already on the team's map from earlier meetings, in order; the one marked "previous" is the solution the previous meeting talked about last.
For every judgment that is not of kind 해결법, 해결할 문제 or 대상 사용자, decide which solution it is about, by these rules:
S1 current solution: at the judgment's start, the 해결법 most recently either introduced in this record or named again (a heading, an agenda item, or a phrase that clearly refers back to a solution by name or key noun, here or in "earlier").
S2 lineage: a 해결법 in this record that revises or narrows an earlier one is the same solution; answer with the earlier one's id.
S3 carry-over: if this record has no current solution at that point, use the "previous" solution of "earlier".
If none applies, answer null. Use only the given ids.
Output only JSON: {"nodes":[{"id":"<judgment id>","solution":"<solution id or null>"}]}`;
export const SOLUTION_SCHEMA={type:'OBJECT',properties:{nodes:{type:'ARRAY',items:{type:'OBJECT',properties:{id:{type:'STRING'},solution:{type:'STRING',nullable:true}},required:['id']}}},required:['nodes']};
const ROOTS=new Set(['해결법','해결할 문제','대상 사용자']);
export const solutionInput=(text,nodes,earlier)=>JSON.stringify({record:text,judgments:nodes.map(n=>({id:n.id,kind:n.type,text:n.text,start:n.start})),earlier});
// The map's solutions in order, the one the latest finished meeting record named last marked previous.
export function earlierSolutions(project,mapNodes){
  const sols=mapNodes.filter(n=>n.role==='solution').map(n=>({id:n.id,text:String(n.content).slice(0,300)})),ids=new Set(sols.map(s=>s.id));
  const latest=Object.values(project.openingMeetings||{}).sort((a,b)=>(b.completedAt||0)-(a.completedAt||0)).flatMap(m=>(m.nodified?.nodes||[]).filter(n=>n.role==='solution'&&ids.has(n.id)).map(n=>n.id).slice(-1))[0];
  return sols.map(s=>s.id===latest?{...s,previous:true}:s);
}
// Keeps only answers that name a judgment that may have a solution and a solution that exists.
export function readSolutions(answer,nodes,earlier){
  const N=new Map(nodes.map(n=>[n.id,n])),ok=id=>N.get(id)?.type==='해결법'||earlier.some(e=>e.id===id),out={};
  for(const x of answer?.nodes||[]){const n=N.get(x?.id);if(n&&!ROOTS.has(n.type)&&typeof x.solution==='string'&&ok(x.solution)&&x.solution!==n.id)out[n.id]=x.solution;}
  return out;
}
// A judgment with no parent in the record hangs under its solution when that solution is in the record (one parent: the map is
// a tree). Returns the links to add.
export function solutionLinks(rel,solutionOf){
  const has=id=>rel.links.some(l=>l.to===id),N=new Set(rel.nodes.map(n=>n.id)),out=[];
  for(const [id,s] of Object.entries(solutionOf))if(N.has(s)&&!has(id)&&!out.some(l=>l.to===id))out.push({from:s,to:id,by:'solution-rule'});
  return out;
}
// A group whose top judgment's solution is on the map gets that solution as its first recommended place.
export function solutionAnchors(clusters,solutionOf,mapIds){
  return clusters.map(c=>{const s=solutionOf[c.top];if(!s||!mapIds.has(s))return c;return {...c,anchors:[{mapId:s,score:1,rule:true},...(c.anchors||[]).filter(a=>a.mapId!==s)].slice(0,3)};});
}
