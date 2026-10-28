// Choosing a focus hides the other problem branches without deleting their source mappings or past records.
export function problemBranch(graph,id){
 const seen=new Set([id]),pending=[id],support=new Set(['importance','technologyReason','verification','criterion','result']);
 while(pending.length){const at=pending.pop();for(const e of graph.edges.filter(e=>!e.memo)){const next=e.from===at?e.to:e.to===at&&support.has(graph.nodes.find(n=>n.id===e.from)?.role)?e.from:null;if(!next||seen.has(next)||graph.nodes.some(n=>n.id===next&&n.role==='problem')&&next!==id)continue;seen.add(next);pending.push(next);}}
 return seen;
}
export function focusedProblems(graph,selection){
 if(!selection?.excluded?.length)return graph;const keep=problemBranch(graph,selection.winnerId),hide=new Set(selection.excluded.flatMap(id=>[...problemBranch(graph,id)].filter(n=>!keep.has(n))));
 return {...graph,nodes:graph.nodes.filter(n=>!hide.has(n.id)),edges:graph.edges.filter(e=>!hide.has(e.from)&&!hide.has(e.to))};
}
