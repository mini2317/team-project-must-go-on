// Runs on the server and in the browser, so equality is key-order-free JSON rather than node:util.
const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));

// Two people saved slides from the same starting point (base). Per slide: if only one side changed it, that side wins;
// if both did, the later save (mine) wins. Order follows mine when I reordered, else theirs; slides either side added stay.
// A slide one side deleted stays deleted unless the other side changed it meanwhile.
// ponytail: per-slide last-write-wins; text-level merging inside one slide needs a CRDT if two people type in the same box.
export function mergeOutline(base=[],mine=[],theirs=[]){
 const byId=list=>new Map(list.map(s=>[s.id,s])),B=byId(base),M=byId(mine),T=byId(theirs);
 const pick=id=>{const b=B.get(id),m=M.get(id),t=T.get(id);
  if(!b)return m||t;                       // added on one side (an id is never added on both)
  if(!m)return t&&!same(t,b)?t:null;       // I deleted it: keep only if they changed it
  if(!t)return !same(m,b)?m:null;          // they deleted it: keep only if I changed it
  return same(m,b)?t:m;};
 // Reordering means the slides both lists share are in a different order; adding or deleting is not reordering.
 const ids=list=>list.map(s=>s.id),moved=list=>{const shared=ids(list).filter(id=>B.has(id)),was=ids(base).filter(id=>shared.includes(id));return !same(shared,was);};
 const [first,second]=moved(mine)?[ids(mine),ids(theirs)]:[ids(theirs),ids(mine)],order=[...first];
 // A slide only the other list has goes right after the slide it followed there.
 second.forEach((id,i)=>{if(order.includes(id))return;const before=second.slice(0,i).reverse().find(x=>order.includes(x));order.splice(before?order.indexOf(before)+1:0,0,id);});
 return order.map(pick).filter(Boolean);
}


// Old projects keep their first document in sections. Extra documents have independent draft revisions.
export function outlineDocument(outline,id=''){
 if(!outline)return null;
 if(id)return Object.hasOwn(outline.documents||{},id)?outline.documents[id]:null;
 const {sections=[],name,revision=0,defaultRevision=revision}=outline;
 return {sections,revision:defaultRevision,...(name?{name}:{})};
}
export const validOutlineId=id=>typeof id==='string'&&/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(id);
