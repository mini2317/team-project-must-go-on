// 준비 방법: 마인드맵 (D219). A member writes the first discussion as a free mind map; the system (Jev) judges which elements
// (문제, 해결이 필요한 이유, 기대효과, 해결법) the writing already holds, and the AI (Gemini) writes a node text for each
// element found, from that writing only. The result fills the same form fields, so meetings and the map are unchanged.
export const MINDMAP_ROLES=['problem','importance','effect','solution'];
export const MINDMAP_LIMITS={nodes:80,text:500,total:4000};
const invalid=()=>{throw Error('Invalid mind map');};
// The mind map kept with a preparation: a tree of short texts; a manual mark says the member saw an element the system did not.
export function mindmapInput(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['kind','center','nodes','marks','tags','summaries'].includes(k))||value.center!==undefined&&(typeof value.center!=='string'||value.center.length>MINDMAP_LIMITS.text)||value.kind!=='mindmap'||!Array.isArray(value.nodes)||value.nodes.length>MINDMAP_LIMITS.nodes)invalid();
  const ids=new Set();let total=0;
  const nodes=value.nodes.map(n=>{if(!n||typeof n!=='object'||Object.keys(n).some(k=>!['id','parent','text'].includes(k))||typeof n.id!=='string'||!/^[\w-]{1,40}$/.test(n.id)||ids.has(n.id)||typeof n.text!=='string'||n.text.length>MINDMAP_LIMITS.text||n.parent!==null&&(typeof n.parent!=='string'||!ids.has(n.parent)))invalid();ids.add(n.id);total+=n.text.length;return {id:n.id,parent:n.parent,text:n.text};});
  if(total>MINDMAP_LIMITS.total)invalid();
  const marks=value.marks===undefined?{}:value.marks;if(!marks||typeof marks!=='object'||Array.isArray(marks)||Object.entries(marks).some(([key,v])=>{const [idea,role]=key.split(':');return !ids.has(idea)||!MINDMAP_ROLES.includes(role)||!['manual','none'].includes(v);}))invalid();
  // What the system read in each branch (D222): the text it judged (h), the element (r, or null) and its score (s).
  const tags=value.tags===undefined?{}:value.tags;if(!tags||typeof tags!=='object'||Array.isArray(tags)||Object.entries(tags).some(([id,g])=>!ids.has(id)||!g||typeof g!=='object'||Object.keys(g).some(k=>!['h','r','s'].includes(k))||typeof g.h!=='string'||g.h.length>MINDMAP_LIMITS.text||g.r!==null&&!MINDMAP_ROLES.includes(g.r)||typeof g.s!=='number'||!(g.s>=0&&g.s<=1)))invalid();
  // The node text for each idea and element (D225): the AI's summary, which a member confirms or rewrites.
  const summaries=value.summaries===undefined?{}:value.summaries;if(!summaries||typeof summaries!=='object'||Array.isArray(summaries)||Object.entries(summaries).some(([key,v])=>{const [idea,role]=key.split(':');return !ids.has(idea)||!MINDMAP_ROLES.includes(role)||!v||typeof v!=='object'||Object.keys(v).some(k=>!['text','confirmed','edited'].includes(k))||typeof v.text!=='string'||v.text.length>1000||typeof v.confirmed!=='boolean'||v.edited!==undefined&&typeof v.edited!=='boolean';}))invalid();
  return {kind:'mindmap',...(value.center?{center:value.center}:{}),nodes,...(Object.keys(marks).length?{marks:{...marks}}:{}),...(Object.keys(summaries).length?{summaries:Object.fromEntries(Object.entries(summaries).map(([k,v])=>[k,{text:v.text,confirmed:v.confirmed,...(v.edited?{edited:true}:{})}]))}:{}),...(Object.keys(tags).length?{tags:Object.fromEntries(Object.entries(tags).map(([id,g])=>[id,{h:g.h,r:g.r,s:g.s}]))}:{})};
}
