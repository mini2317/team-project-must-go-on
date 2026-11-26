// Putting the originals back in runs saved before 2026-11-26. Until then a record was masked before any model read it
// (names, links, e-mail addresses, phone numbers became tokens such as [PERSON_A], [LINK_1]) and the run kept the map
// {token: original}. Masking was removed (2026-11-26, user: "익명화하는 부분은 그냥 빼자 서비스에서도 빼고"); new runs carry
// no map, and these two only read the old ones.
export const TOKEN=/\[(?:PERSON_[A-Z]\d*|LINK_\d+|EMAIL_\d+|PHONE_\d+)\]/g;
export function restore(value,map){
  if(!map||!Object.keys(map).length)return value;
  if(typeof value==='string')return value.replace(TOKEN,t=>map[t]??t);
  if(Array.isArray(value))return value.map(v=>restore(v,map));
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,restore(v,map)]));
  return value;
}
// The record itself: the n-th place of a token gets what was written there (forms), else the full name.
export function restoreText(text,map,forms={}){
  if(!map||!Object.keys(map).length)return text;const at={};
  return String(text).replace(TOKEN,t=>{const i=at[t]=(at[t]??-1)+1;return forms?.[t]?.[i]??map[t]??t;});
}
