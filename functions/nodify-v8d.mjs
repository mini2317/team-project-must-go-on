// Nodification with Gemini and the v8d criteria (2026-11-14, user: "v8기준으로 업데이트하고 gemini쪽을 프롬프트 엔지니어링해서
// 노드화시켜보자", "flash로 하고"). One call reads the whole record and answers nodes (15 v8 types), links, the discussion as
// issues (positions 채택/보류/제외, arguments, revisions, plan), 꺼내기만 했던 이야기 (ideas) and materials
// (output/labeling-package-v8d/AI-지시서.md 4, 5; prompt in nodify-prompts.json "v8d"). v8dResult turns it into the run
// result the wrap-up already reads: 채택 -> 확정, 제외 -> 버림, the old side of a revision -> 바뀜, 보류 -> 다시 이야기할 것.
// Model: flash-lite (2026-11-15, user: flash costs too much); thinking is capped so long records do not run out of output. Dev check (flash) on 15 Opus v8 documents (output/nodify/results/gemini-v8d-{short,long,long-fewshot}.json): node F1 0.67 short, 0.43 long; few-shot was worse.
import PROMPTS from './nodify-prompts.json' with {type:'json'};
export const V8D_MODEL='gemini-3.5-flash-lite';
export const V8D_TYPES=['대상 사용자','해결할 문제','기존과 다른 점','기대효과','범위','확인 방법','확인 결과','해결법','기능','화면과 흐름','데이터','처리 방식','기술','지킬 조건','개발 중 이슈'];
const S=(p,r)=>({type:'OBJECT',properties:p,required:r}),STR={type:'STRING'},INT={type:'INTEGER'},LINK=S({from:STR,to:STR,evidence:STR,evidence_occurrence:INT},['from','to']);
export const V8D_SCHEMA=S({
  nodes:{type:'ARRAY',items:S({nid:STR,type:{type:'STRING',enum:V8D_TYPES},text:STR,occurrence:INT},['nid','type','text'])},
  links:{type:'ARRAY',items:LINK},unlisted:{type:'ARRAY',items:LINK},
  issues:{type:'ARRAY',items:S({iid:STR,question:STR,from:{type:'STRING',nullable:true},positions:{type:'ARRAY',items:S({nid:STR,status:{type:'STRING',enum:['채택','보류','제외']}},['nid','status'])},
    plan:{...S({text:STR,occurrence:INT},['text']),nullable:true},planNode:{type:'STRING',nullable:true}},['iid','question','positions'])},
  revisions:{type:'ARRAY',items:LINK},
  arguments:{type:'ARRAY',items:S({stance:{type:'STRING',enum:['찬성','반대']},target:STR,source:{type:'STRING',enum:['팀','외부']},text:{type:'STRING',nullable:true},occurrence:INT,node:{type:'STRING',nullable:true}},['stance','target','source'])},
  ideas:{type:'ARRAY',items:STR},
  materials:{type:'ARRAY',items:S({node:STR,stance:{type:'STRING',enum:['뒷받침','반박']},text:STR,occurrence:INT},['node','stance','text'])}},
  ['nodes','links','issues','revisions','arguments','ideas','materials']);

export const v8dEngine=({projectId,token,fetcher=fetch})=>async text=>{
  const res=await fetcher(`https://aiplatform.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/locations/global/publishers/google/models/${V8D_MODEL}:generateContent`,{method:'POST',
    headers:{authorization:`Bearer ${token}`,'content-type':'application/json','x-goog-user-project':projectId},
    body:JSON.stringify({systemInstruction:{parts:[{text:PROMPTS.v8d}]},contents:[{role:'user',parts:[{text:'### 회의 기록\n'+text}]}],generationConfig:{temperature:0,responseMimeType:'application/json',responseSchema:V8D_SCHEMA,maxOutputTokens:32768}}),
    signal:AbortSignal.timeout(240000),redirect:'error'});
  if(!res.ok)throw Error('Gemini unavailable');
  const data=await res.json(),c=data.candidates?.[0];if(c?.finishReason!=='STOP')throw Error('Incomplete Gemini answer');
  return JSON.parse(c.content.parts.filter(p=>!p.thought).map(p=>p.text||'').join(''));
};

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
// Siblings grouped into one node (2026-11-15, user: "동일한 종류의 노드가 무진장 동일한 노드로부터 튀어나오는데 이후에 뭐
// 없는 애들끼리 묶으라고"). A rule, no model: nodes that hang from the same one node and nothing else, are of the same kind,
// lead nowhere (no link out) and have no part of their own in the discussion (not an option, a reason, a revised option, a
// plan or a material's node) become one node of that kind whose blocks are their texts. Ideas group only with ideas. Two or more make a group.
// A node no link reaches or leaves stands in for its section instead: the same kind under the same heading (#) groups the same
// way (2026-11-15, user: the found cards all came out apart).
// Returns [[nid, ...], ...], each group in record order.
export function groupSiblings(raw,o,text=''){
  const heads=[...String(text).matchAll(/^#{1,6}\s.*$/gm)].map(m=>m.index),section=i=>'#'+heads.filter(h=>h<=i).length;
  const own=new Set([...(o?.issues||[]).flatMap(q=>[...(q.positions||[]).map(p=>p.nid),q.from,q.planNode]),...(o?.arguments||[]).flatMap(g=>[g.target,g.node]),
    ...(o?.revisions||[]).flatMap(r=>[r.from,r.to]),...(o?.materials||[]).map(m=>m.node)].filter(Boolean)),idea=new Set(o?.ideas||[]);
  const links=(o?.links||[]).filter(l=>raw[l.from]&&raw[l.to]&&l.from!==l.to),ups={},outs=new Set(links.map(l=>l.from));
  for(const l of links)(ups[l.to]??=new Set()).add(l.from);
  const by={};
  for(const n of Object.values(raw)){const up=ups[n.nid];if(outs.has(n.nid)||own.has(n.nid)||up&&up.size!==1)continue;(by[(up?[...up][0]:section(n.start))+'\0'+n.type+'\0'+idea.has(n.nid)]??=[]).push(n);}
  return Object.values(by).filter(g=>g.length>1).map(g=>g.sort((a,b)=>a.start-b.start).map(n=>n.nid));
}
// The model's answer, kept only where it holds: node text must be in the record, ids must exist, values must be known.
export function v8dResult(o,text){
  const ids={},nodes=[];let dropped=0;
  const raw={};
  for(const n of o?.nodes||[]){const f=locate(text,n.text,n.occurrence);if(!f||!V8D_TYPES.includes(n.type)||raw[n.nid]){dropped++;continue;}raw[n.nid]={nid:n.nid,type:n.type,...f};}
  const into={};for(const g of groupSiblings(raw,o,text))for(const k of g.slice(1))into[k]=g[0];
  // A group is one node: its blocks are the members' texts in record order, each with its own place in the record.
  for(const n of Object.values(raw)){if(into[n.nid])continue;
    const members=[n,...Object.keys(into).filter(k=>into[k]===n.nid).map(k=>raw[k])].sort((a,b)=>a.start-b.start);
    ids[n.nid]=`n${nodes.length+1}`;nodes.push({id:ids[n.nid],type:n.type,text:members.map(m=>m.text).join('\n'),start:members[0].start,end:members[0].end,state:'제안',
      ...(members.length>1?{blocks:members.map(m=>({text:m.text,start:m.start,end:m.end}))}:{})});}
  for(const [k,p] of Object.entries(into))ids[k]=ids[p];
  const N=Object.fromEntries(nodes.map(n=>[n.id,n])),id=x=>ids[x],seen=new Set();
  const links=(o?.links||[]).filter(l=>id(l.from)&&id(l.to)&&id(l.from)!==id(l.to)).map(l=>({from:id(l.from),to:id(l.to)})).filter(l=>{const k=l.from+'>'+l.to;if(seen.has(k))return false;seen.add(k);return true;});
  const discussion=[],followUps=[],row=(action,targets,rowText,results=[])=>{const a=at(text,rowText),d={id:`d${discussion.length+1}`,action,text:rowText||'',targets,results,start:a<0?0:a,end:a<0?0:a+rowText.length};discussion.push(d);return d;};
  const issues=[];
  for(const q of o?.issues||[]){
    const positions=(q.positions||[]).filter(p=>id(p.nid)&&['채택','보류','제외'].includes(p.status)).map(p=>({node:id(p.nid),status:p.status}));
    if(!positions.length)continue;
    const plan=q.plan&&at(text,q.plan.text,q.plan.occurrence)>=0?q.plan.text:'';
    issues.push({question:String(q.question||'').slice(0,300),from:id(q.from)||null,positions,plan});
    for(const p of positions){const n=N[p.node];
      if(p.status==='채택'){n.state='확정';row('확정',[n.id],n.text);}
      else if(p.status==='제외'){n.state='버림';row('버림',[n.id],n.text);}
      else followUps.push({node:n.id,from:row('질문',[n.id],plan||String(q.question||'')).id,plan});}
  }
  for(const r of o?.revisions||[]){const a=id(r.from),b=id(r.to);if(!a||!b)continue;N[a].state='바뀜';row('고침',[a],at(text,r.evidence)>=0?r.evidence:N[b].text,[b]);}
  for(const g of o?.arguments||[]){const t=id(g.target);if(!t)continue;const s=g.node&&id(g.node)?N[id(g.node)].text:g.text;if(typeof s==='string'&&at(text,s)>=0)row(g.stance==='반대'?'반대':'찬성',[t],s);}
  const materials=(o?.materials||[]).filter(m=>id(m.node)&&at(text,m.text,m.occurrence)>=0).map((m,i)=>{const a=at(text,m.text,m.occurrence);return {id:`m${i+1}`,text:m.text,node:id(m.node),stance:m.stance,start:a,end:a+m.text.length};});
  const ideas=[...new Set((o?.ideas||[]).map(id).filter(Boolean))];
  return {nodes,links,discussion,materials,followUps:followUps.filter((f,i)=>followUps.findIndex(x=>x.node===f.node)===i),issues,ideas,stats:{dropped,questions:0,failed:0}};
}
