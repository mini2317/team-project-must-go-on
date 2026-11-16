// Masking personal details before a record reaches any model, and putting them back at the end (2026-11-17, user: "익명화는
// 훨씬 작은 모델", "링크를 익명화하면 딕셔너리에 뭐가 뭐에 대응되는지 저장해두고 다시 끝에서 익명화를 풀자").
// Links, e-mail addresses and phone numbers by rule; people's names from the project's member names and a name detector
// (pii-detector.mjs, KoELECTRA-small PII NER). Each original gets one token for the whole record ([PERSON_A], [LINK_1], ...),
// and the map {token: original} is kept with the run so restore() can put the originals back in what the models answer.
const RULES=[['LINK',/\bhttps?:\/\/[^\s)<>\]"']+|\bwww\.[^\s)<>\]"']+/g],['EMAIL',/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],['PHONE',/\b01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}\b|\b0\d{1,2}[-.\s]\d{3,4}[-.\s]\d{4}\b/g]];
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
export function anonymize(text,{names=[]}={}){
  const map={},tokenOf=new Map();let out=String(text);
  for(const [kind,re] of RULES){let n=0;out=out.replace(re,m=>{if(!tokenOf.has(m)){const token=`[${kind}_${++n}]`;tokenOf.set(m,token);map[token]=m;}return tokenOf.get(m);});}
  // Letters go by first appearance; longer names are replaced first, so "이서진" is masked before "서진".
  const list=[...new Set(names.map(x=>String(x).trim()).filter(x=>x.length>=2))].map(name=>({name,at:out.search(pattern(name))})).filter(x=>x.at>=0);
  const order=[...list].sort((a,b)=>a.at-b.at||b.name.length-a.name.length),token=new Map(order.map((x,i)=>[x.name,`[PERSON_${letter(i)}]`]));
  for(const {name} of [...list].sort((a,b)=>b.name.length-a.name.length)){if(!pattern(name).test(out))continue;map[token.get(name)]=name;out=out.replace(pattern(name),token.get(name));}
  return {text:out,map};
}
export function restore(value,map){
  if(!map||!Object.keys(map).length)return value;
  if(typeof value==='string')return value.replace(/\[(?:PERSON_[A-Z]\d*|LINK_\d+|EMAIL_\d+|PHONE_\d+)\]/g,t=>map[t]??t);
  if(Array.isArray(value))return value.map(v=>restore(v,map));
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,restore(v,map)]));
  return value;
}
