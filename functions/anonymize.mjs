// Masking personal details before a record reaches any model, and putting them back at the end (2026-11-17, user: "익명화는
// 훨씬 작은 모델", "링크를 익명화하면 딕셔너리에 뭐가 뭐에 대응되는지 저장해두고 다시 끝에서 익명화를 풀자").
// Links, e-mail addresses and phone numbers by rule; people's names from the project's member names and a name detector
// (pii-detector.mjs, KoELECTRA-small PII NER). Each original gets one token for the whole record ([PERSON_A], [LINK_1], ...),
// and the map {token: original} is kept with the run so restore() can put the originals back in what the models answer.
const RULES=[['LINK',/\bhttps?:\/\/[^\s)<>\]"']+|\bwww\.[^\s)<>\]"']+/g],['EMAIL',/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],['PHONE',/\b01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}\b|\b0\d{1,2}[-.\s]\d{3,4}[-.\s]\d{4}\b/g]];
export const TOKEN=/\[(?:PERSON_[A-Z]\d*|LINK_\d+|EMAIL_\d+|PHONE_\d+)\]/g;
const letter=i=>String.fromCharCode(65+i%26)+(i>=26?Math.floor(i/26):'');
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// A Latin name only as a whole word; a Korean name anywhere (particles follow it directly: "서진이", "서진님").
const pattern=name=>new RegExp(/^[A-Za-z]/.test(name)?`(?<![A-Za-z])${escape(name)}(?![A-Za-z])`:escape(name),'g');
// Names the detector found, cleaned: a Latin name loses the Korean particle glued to it ("Alex은"), and words shorter than two
// characters or with digits are dropped.
export function cleanNames(found){
  const out=new Set();
  for(let w of found){w=String(w).trim();const latin=w.match(/^([A-Za-z][A-Za-z .'-]*?)[가-힣]+$/);if(latin)w=latin[1].trim();
    if(w.length>=2&&!/\d|\[/.test(w))out.add(w);}
  return [...out];
}
// A given name alone is the same person as the one full name it ends (Korean, "서진" → "이서진") or starts (Latin, "Drew" →
// "Drew Kim") when exactly one such full name is in the list (2026-11-17, user: "성 + 이름까지 같은 토큰으로"); with two
// candidates ("민규": 허민규, 강민규) it stays its own token.
export function fullName(name,names){
  const full=names.filter(f=>f!==name&&(/^[가-힣]{2}$/.test(name)?/^[가-힣]{3,4}$/.test(f)&&f.endsWith(name):/^[A-Za-z]+$/.test(name)&&f.startsWith(name+' ')));
  return full.length===1?full[0]:name;
}
// map {token: full name} is what restore() puts back in what the models write. forms {token: [each occurrence as written]}
// is kept only for tokens written more than one way, so restoreText() gives the record back exactly.
export function anonymize(text,{names=[]}={}){
  const map={},forms={},tokenOf=new Map();let out=String(text);
  for(const [kind,re] of RULES){let n=0;out=out.replace(re,m=>{if(!tokenOf.has(m)){const token=`[${kind}_${++n}]`;tokenOf.set(m,token);map[token]=m;}return tokenOf.get(m);});}
  // One pass, longest name first at each place, so "이서진" is not read as "서진"; letters go by first appearance of the person.
  const list=[...new Set(names.map(x=>String(x).trim()).filter(x=>x.length>=2))].filter(n=>pattern(n).test(out)).sort((a,b)=>b.length-a.length);
  if(!list.length)return {text:out,map,forms};
  const seen={},person=new Map();
  out=out.replace(new RegExp(list.map(n=>pattern(n).source).join('|'),'g'),m=>{const full=fullName(m,list);
    if(!person.has(full)){const token=`[PERSON_${letter(person.size)}]`;person.set(full,token);map[token]=full;seen[token]=[];}
    const token=person.get(full);seen[token].push(m);return token;});
  for(const [token,list] of Object.entries(seen))if(list.some(x=>x!==map[token]))forms[token]=list;
  return {text:out,map,forms};
}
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
