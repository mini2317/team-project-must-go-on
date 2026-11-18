// Nodification with Gemini and the v8d criteria (discussion layer dropped, summaries and an AI grouping step added 2026-11-15) (2026-11-14, user: "v8기준으로 업데이트하고 gemini쪽을 프롬프트 엔지니어링해서
// 노드화시켜보자", "flash로 하고"). One call reads the whole record and answers nodes (15 v8 types), links, the discussion as
// issues (positions 채택/보류/제외, arguments, revisions, plan), 꺼내기만 했던 이야기 (ideas) and materials
// (output/labeling-package-v8d/AI-지시서.md 4, 5; prompt in nodify-prompts.json "v8d"). v8dResult turns it into the run
// result the wrap-up already reads: 채택 -> 확정, 제외 -> 버림, the old side of a revision -> 바뀜, 보류 -> 다시 이야기할 것.
// Model: flash-lite (2026-11-15, user: flash costs too much). Dev check (flash) on 15 Opus v8 documents (output/nodify/results/gemini-v8d-{short,long,long-fewshot}.json): node F1 0.67 short, 0.43 long; few-shot was worse.
import PROMPTS from './nodify-prompts.json' with {type:'json'};
export const V8D_MODEL='gemini-3.5-flash-lite';
export const V8D_TYPES=['대상 사용자','해결할 문제','기존과 다른 점','기대효과','범위','확인 방법','확인 결과','해결법','기능','화면과 흐름','데이터','처리 방식','기술','지킬 조건','개발 중 이슈'];
const S=(p,r)=>({type:'OBJECT',properties:p,required:r}),STR={type:'STRING'},INT={type:'INTEGER'},LINK=S({from:STR,to:STR,evidence:STR,evidence_occurrence:INT},['from','to']);
// Nodes with a one-sentence summary (the card's text) and their quote; no discussion layer (2026-11-15, user: "논의 정보는
// 빼는 게 맞는 거 같아. 그건 논의에서 알 수 없어", "노드들을 뽑을 때 ai가 요약하고").
export const V8D_SCHEMA=S({
  nodes:{type:'ARRAY',items:S({nid:STR,type:{type:'STRING',enum:V8D_TYPES},summary:STR,text:STR,occurrence:INT},['nid','type','summary','text'])},
  links:{type:'ARRAY',items:LINK},unlisted:{type:'ARRAY',items:LINK},
  materials:{type:'ARRAY',items:S({node:STR,stance:{type:'STRING',enum:['뒷받침','반박']},text:STR,occurrence:INT},['node','stance','text'])}},
  ['nodes','links','materials']);
export const V8D_GROUP_SCHEMA=S({groups:{type:'ARRAY',items:S({ids:{type:'ARRAY',items:STR},summary:STR},['ids','summary'])},
  sets:{type:'ARRAY',items:S({ids:{type:'ARRAY',items:STR},kind:{type:'STRING',enum:['대안','같은 대상']},topic:STR},['ids','kind','topic'])}},['groups','sets']);

export const gemini=({projectId,token,fetcher=fetch},prompt,schema,maxOutputTokens)=>async input=>{
  const res=await fetcher(`https://aiplatform.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/locations/global/publishers/google/models/${V8D_MODEL}:generateContent`,{method:'POST',
    headers:{authorization:`Bearer ${token}`,'content-type':'application/json','x-goog-user-project':projectId},
    body:JSON.stringify({systemInstruction:{parts:[{text:prompt}]},contents:[{role:'user',parts:[{text:input}]}],generationConfig:{temperature:0,responseMimeType:'application/json',responseSchema:schema,maxOutputTokens}}),
    signal:AbortSignal.timeout(240000),redirect:'error'});
  if(!res.ok)throw Error('Gemini unavailable');
  const data=await res.json(),c=data.candidates?.[0];if(c?.finishReason!=='STOP')throw Error('Incomplete Gemini answer');
  return JSON.parse(c.content.parts.filter(p=>!p.thought).map(p=>p.text||'').join(''));
};
export const v8dEngine=opt=>{const read=gemini(opt,PROMPTS.v8d,V8D_SCHEMA,32768);return text=>read('### 회의 기록\n'+text);};
// The second call: which found nodes make one judgment, with a summary for each group (2026-11-15, user: "노드가 다 나온 다음에
// 어떤 노드들을 다시 묶는 것도 요약하도록").
export const v8dGrouper=opt=>{const ask=gemini(opt,PROMPTS.v8dGroup,V8D_GROUP_SCHEMA,8192);
  return nodes=>ask(JSON.stringify({nodes:nodes.map(n=>({id:n.id,type:n.type,summary:n.text}))}));};


const at=(text,s,occ=1)=>{if(typeof s!=='string'||!s.trim())return -1;let a=-1;for(let i=0;i<Math.max(1,occ|0);i++){a=text.indexOf(s,a+1);if(a<0)return -1;}return a;};
// A node that spans an item and its sub-items is copied across line breaks and indentation, where models drift on spaces.
// Exact first; otherwise the same characters with any run of whitespace standing for any other, and the record's own
// characters are kept (2026-11-15).
export function locate(text,s,occ=1){
  const a=at(text,s,occ);if(a>=0)return {start:a,end:a+s.length,text:s};
  if(typeof s!=='string'||!s.trim())return null;
  const re=new RegExp(s.trim().split(/\s+/).map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s+'),'g');
  let m=null;for(let i=0;i<Math.max(1,occ|0);i++){m=re.exec(text);if(!m)return null;}
  return {start:m.index,end:m.index+m[0].length,text:m[0]};
}
// The model's answer, kept only where it holds: node text must be in the record, ids must exist, values must be known.
export function v8dResult(o,text){
  const nodes=[],ids={};let dropped=0;
  for(const n of o?.nodes||[]){const f=locate(text,n.text,n.occurrence);if(!f||!V8D_TYPES.includes(n.type)||ids[n.nid]){dropped++;continue;}
    const summary=typeof n.summary==='string'&&n.summary.trim()?n.summary.trim().slice(0,400):f.text;
    ids[n.nid]=`n${nodes.length+1}`;nodes.push({id:ids[n.nid],type:n.type,text:summary,quote:f.text,start:f.start,end:f.end,state:'제안'});}
  const id=x=>ids[x],seen=new Set();
  const links=(o?.links||[]).filter(l=>id(l.from)&&id(l.to)&&id(l.from)!==id(l.to)).map(l=>({from:id(l.from),to:id(l.to)})).filter(l=>{const k=l.from+'>'+l.to;if(seen.has(k))return false;seen.add(k);return true;});
  const materials=(o?.materials||[]).filter(m=>id(m.node)&&at(text,m.text,m.occurrence)>=0).map((m,i)=>{const a=at(text,m.text,m.occurrence);return {id:`m${i+1}`,text:m.text,node:id(m.node),stance:m.stance,start:a,end:a+m.text.length};});
  return {nodes,links,discussion:[],materials,followUps:[],stats:{dropped,questions:0,failed:0}};
}
// The grouper's answer, kept only where it holds: known ids, two or more, one type, each node in one group. A group becomes
// one node (the first in record order keeps its id) whose text is the group's summary and whose blocks are the members;
// links and materials move to it.
export function applyGroups(rel,groups){
  const N=Object.fromEntries(rel.nodes.map(n=>[n.id,n])),into={},used=new Set();
  for(const g of groups||[]){const ids=[...new Set(g?.ids||[])].filter(id=>N[id]&&!used.has(id));const summary=typeof g?.summary==='string'?g.summary.trim().slice(0,400):'';
    if(ids.length<2||!summary||new Set(ids.map(id=>N[id].type)).size>1)continue;
    const members=ids.map(id=>N[id]).sort((a,b)=>a.start-b.start),head=members[0];ids.forEach(id=>used.add(id));
    for(const m of members.slice(1))into[m.id]=head.id;
    head.blocks=members.map(m=>({text:m.text,quote:m.quote,start:m.start,end:m.end}));head.text=summary;head.grouped=true;}
  rel={...rel,merged:into};
  const to=id=>into[id]||id,seen=new Set();
  const links=rel.links.map(l=>({from:to(l.from),to:to(l.to)})).filter(l=>l.from!==l.to&&!seen.has(l.from+'>'+l.to)&&seen.add(l.from+'>'+l.to));
  return {...rel,nodes:rel.nodes.filter(n=>!into[n.id]),links,materials:(rel.materials||[]).map(m=>({...m,node:to(m.node)})),stats:{...rel.stats,grouped:Object.keys(into).length}};
}
// Sets from the same call (2026-11-16, user: "대안들에 대해서 채택/제외/보류 판정할 때 다르게 묻지 않는", "꼭 뭔가에서 뭔가가
// 나온 게 아니지만 서로 같은 것에 대해 나온 노드"): 대안 = answers to one question the team picks among; 같은 대상 = different
// judgments about one thing. Kept where they hold: known ids (merged ones follow their group), two or more, each node in one
// set. A set is shown together and hangs in one place on the map; 대안 are judged as a choice.
// 화면과 흐름 (2026-11-16, user: "화면 구성같은 건 하나로 이어줄 필요가 있어보이긴 함... 오히려 각각 노드로 하니까 정신없네",
// "서비스도 합쳐"): screens hanging under the same upper node (the first link into them, the one the tree map keeps) are one card listing each screen, in record order; the first keeps
// its id and the others' links, materials and sets follow it. No new text is written: the card is the members' own lines.
// A screen that is one of a 대안 set stays on its own, so the team can still pick among them.
export const SCREEN_TYPE='화면과 흐름';
export function mergeScreens(rel){
  const inAlt=new Set((rel.sets||[]).filter(st=>st.kind==='alt').flatMap(st=>st.nodes)),bucket={};
  for(const n of rel.nodes)if(n.type===SCREEN_TYPE&&!inAlt.has(n.id)){const ups=rel.links.find(l=>l.to===n.id)?.from||'';(bucket[ups]??=[]).push(n);}
  const into={};const nodes=rel.nodes.map(n=>({...n}));
  for(const members of Object.values(bucket)){if(members.length<2)continue;const head=nodes.find(n=>n.id===members[0].id);
    for(const m of members.slice(1))into[m.id]=head.id;
    const parts=members.flatMap(m=>m.blocks?.length?m.blocks:[{text:m.text,quote:m.quote,start:m.start,end:m.end}]);
    Object.assign(head,{blocks:parts,text:parts.map(b=>'• '+b.text).join('\n'),grouped:false});}
  if(!Object.keys(into).length)return rel;
  const to=id=>into[id]||id,seen=new Set(),merged=Object.fromEntries(Object.entries(rel.merged||{}).map(([k,v])=>[k,to(v)]));
  const links=rel.links.map(l=>({...l,from:to(l.from),to:to(l.to)})).filter(l=>l.from!==l.to&&!seen.has(l.from+'>'+l.to)&&seen.add(l.from+'>'+l.to));
  const sets=(rel.sets||[]).map(st=>({...st,nodes:[...new Set(st.nodes.map(to))]})).filter(st=>st.nodes.length>1);
  return {...rel,nodes:nodes.filter(n=>!into[n.id]),links,sets,merged:{...merged,...into},materials:(rel.materials||[]).map(m=>({...m,node:to(m.node)})),stats:{...rel.stats,screens:Object.keys(into).length}};
}
export function applySets(rel,sets){
  const has=new Set(rel.nodes.map(n=>n.id)),to=id=>rel.merged?.[id]||id,used=new Set(),out=[];
  for(const st of sets||[]){const ids=[...new Set((st?.ids||[]).map(to))].filter(id=>has.has(id)&&!used.has(id)),kind=st?.kind==='대안'?'alt':st?.kind==='같은 대상'?'topic':null;
    if(ids.length<2||!kind)continue;ids.forEach(id=>used.add(id));
    out.push({id:`s${out.length+1}`,kind,topic:typeof st.topic==='string'?st.topic.trim().slice(0,120):'',nodes:ids.sort((a,b)=>rel.nodes.findIndex(n=>n.id===a)-rel.nodes.findIndex(n=>n.id===b))});}
  return {...rel,sets:out};
}
