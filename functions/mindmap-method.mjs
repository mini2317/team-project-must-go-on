// 준비 방법: 마인드맵 (D219). A member writes the first discussion as a free mind map; the system (Jev) judges which elements
// (문제, 해결이 필요한 이유, 기대효과, 해결법) the writing already holds, and the AI (Gemini) writes a node text for each
// element found, from that writing only. The result fills the same form fields, so meetings and the map are unchanged.
export const MINDMAP_ROLES=['problem','importance','effect','solution'];
export const MINDMAP_LIMITS={nodes:80,text:500,total:4000};
const invalid=()=>{throw Error('Invalid mind map');};
// The mind map kept with a preparation: a tree of short texts; a manual mark says the member saw an element the system did not.
export function mindmapInput(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['kind','center','nodes','marks'].includes(k))||value.center!==undefined&&(typeof value.center!=='string'||value.center.length>MINDMAP_LIMITS.text)||value.kind!=='mindmap'||!Array.isArray(value.nodes)||value.nodes.length>MINDMAP_LIMITS.nodes)invalid();
  const ids=new Set();let total=0;
  const nodes=value.nodes.map(n=>{if(!n||typeof n!=='object'||Object.keys(n).some(k=>!['id','parent','text'].includes(k))||typeof n.id!=='string'||!/^[\w-]{1,40}$/.test(n.id)||ids.has(n.id)||typeof n.text!=='string'||n.text.length>MINDMAP_LIMITS.text||n.parent!==null&&(typeof n.parent!=='string'||!ids.has(n.parent)))invalid();ids.add(n.id);total+=n.text.length;return {id:n.id,parent:n.parent,text:n.text};});
  if(total>MINDMAP_LIMITS.total)invalid();
  const marks=value.marks===undefined?{}:value.marks;if(!marks||typeof marks!=='object'||Array.isArray(marks)||Object.entries(marks).some(([role,v])=>!MINDMAP_ROLES.includes(role)||!['manual','none'].includes(v)))invalid();
  return {kind:'mindmap',...(value.center?{center:value.center}:{}),nodes,...(Object.keys(marks).length?{marks:{...marks}}:{})};
}
