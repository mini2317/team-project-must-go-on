const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const sameDraft=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
// Lists keep their order as one value; overlapping edits require an explicit choice.
export function mergeDraft(base,local,remote,prefer){
 if(sameDraft(local,base))return {value:structuredClone(remote)};
 if(sameDraft(remote,base)||sameDraft(local,remote))return {value:structuredClone(local)};
 const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
 if([base,local,remote].every(object)){
  const value={};let conflict=false;
  for(const key of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])){const result=mergeDraft(base[key],local[key],remote[key],prefer);if(result.conflict)conflict=true;if(result.value!==undefined)value[key]=result.value;}
  return {value,conflict};
 }
 return prefer?{value:structuredClone(prefer==='local'?local:remote)}:{value:structuredClone(local),conflict:true};
}
// Plain text patches leave the other editors (and their undo/IME state) mounted.
export function fieldChanges(before,after){
 const {fields:a={},extras:ax={},...left}=before,{fields:b={},extras:bx={},...right}=after;if(!sameDraft(left,right))return null;
 const changes=[];for(const role of new Set([...Object.keys(a),...Object.keys(b),...Object.keys(ax),...Object.keys(bx)])){const old=[a[role]||'',...(ax[role]||[])],next=[b[role]||'',...(bx[role]||[])];if(old.length!==next.length)return null;for(let index=0;index<next.length;index++)if(old[index]!==next[index])changes.push({role,index,value:next[index]});}return changes;
}
