// Nodification (wiki/nodification-pipeline.md): meeting minutes, chats or AI summaries -> main judgments (nodes),
// links between them, discussion rows (fix/drop/confirm/for/against/question) and materials, plus proposals against the
// current idea map. Results are proposals only: nothing here writes the map.
//   stage 1  span extraction: fine-tuned Qwen3.5-4B (Cloud Run) or Gemini with the long prompt
//   stage 2  links / discussion targets / material targets: rules (allowed type pairs) + Jev yes/no scores
//   stage 3  map proposals: rules (type -> map role) + Jev
import {randomBytes,createHash} from 'node:crypto';
import PROMPTS from './nodify-prompts.json' with {type:'json'};
import PAIRS from './type-pairs.json' with {type:'json'};
import {jevJudge} from './jev.mjs';

import {ROLE_OF} from './nodify-map.mjs';
import {numberLines,decodeRows} from './nodify-compact.mjs';
export {ROLE_OF};
export const TYPES=['누구','불편','기존과 다른 점','만들 것','기능','작동 방식','기술','규칙','좋아지는 것','범위','확인 방법','확인 결과','만들다 생긴 문제'];
export const ACTIONS=['고침','버림','확정','찬성','반대','질문'];
export const LABELS=[...TYPES,...ACTIONS,'자료'];
// review-guideline-v6.md section 3: A -> B means B was decided on the basis of A. Same type = B splits A finer.
export const MEANING={'누구>불편':'A가 겪는 불편','불편>만들 것':'A를 풀려고 만드는 것','불편>좋아지는 것':'A가 줄어든 상태','만들 것>기능':'A가 주는 기능','만들 것>기존과 다른 점':'A가 기존 것과 다른 점','만들 것>좋아지는 것':'A로 좋아지는 것','만들 것>범위':'A를 이번에 어디까지 할지','기능>작동 방식':'A가 돌아가는 방식','기능>좋아지는 것':'A로 좋아지는 것','기능>범위':'A를 이번에 할지','기능>확인 방법':'A가 되는지 확인하는 방법','기능>기술':'A를 구현할 기술','작동 방식>기술':'A를 구현할 기술','규칙>기능':'A를 지키도록 정한 것','규칙>작동 방식':'A를 지키도록 정한 것','좋아지는 것>확인 방법':'A가 이뤄졌는지 확인하는 방법','확인 방법>확인 결과':'A로 확인한 결과','작동 방식>만들다 생긴 문제':'A를 만들다 생긴 문제','기술>만들다 생긴 문제':'A를 만들다 생긴 문제','확인 결과>만들다 생긴 문제':'A에서 드러난 문제','만들다 생긴 문제>작동 방식':'A를 풀려고 정한 것','만들다 생긴 문제>기술':'A를 풀려고 정한 것','누구>기능':'A가 쓰는 기능','만들 것>작동 방식':'A가 돌아가는 방식','작동 방식>확인 방법':'A가 되는지 확인하는 방법','규칙>확인 방법':'A를 지켰는지 확인하는 방법','만들다 생긴 문제>확인 방법':'A가 풀렸는지 확인하는 방법'};
// v8 names (Gemini v8d) read their meaning from the v6 pair; 화면과 흐름, 데이터 and 처리 방식 were 작동 방식.
const V6_NAME={'대상 사용자':'누구','해결할 문제':'불편','해결법':'만들 것','기대효과':'좋아지는 것','화면과 흐름':'작동 방식','데이터':'작동 방식','처리 방식':'작동 방식','지킬 조건':'규칙','개발 중 이슈':'만들다 생긴 문제'};
export const meaning=(a,b)=>a===b?'B는 A를 더 잘게 나눈 것':MEANING[`${V6_NAME[a]||a}>${V6_NAME[b]||b}`]||null;
// Map roles a new judgment may correspond to (functions/node-types). Types without a map role stay proposals without a map target.
// Chosen on the dev split (output/nodify/results/tune-relations.json, 2026-11-09): link F1 .44 with ko2 at .4; for discussion
// targets and materials Jev said no to almost every pair, and the nearest-judgment rule alone scored higher (.30 / .08), so
// a threshold above 1 skips those Jev questions and uses the rule.
export const THRESHOLDS={link:.4,target:1.01,material:1.01,same:.6};
export const KINDS={minutes:'회의록',chat:'채팅 기록',summary:'AI 요약본'};
export const MAX_TEXT=30000,WINDOW=2500;

export function windows(text){
  const out=[];let start=0;
  while(start<text.length){let end=Math.min(text.length,start+WINDOW);if(end<text.length){const cut=text.lastIndexOf('\n',end-1);if(cut>start+WINDOW/2)end=cut+1;}out.push([start,end]);start=end;}
  return out;
}
export function locate(text,s,occurrence=1){let at=-1;for(let i=0;i<Math.max(1,occurrence|0);i++){at=text.indexOf(s,at+1);if(at<0)return -1;}return at;}
// Model output -> spans that exist verbatim in the chunk; anything else is dropped and counted.
export function checkedSpans(raw,chunk,offset){
  const list=Array.isArray(raw?.spans)?raw.spans:[];let dropped=0;const out=[];
  for(const s of list.slice(0,200)){
    if(!s||!LABELS.includes(s.label)||typeof s.text!=='string'||!s.text.trim()||s.text.length>1500){dropped++;continue;}
    const at=locate(chunk,s.text,Number.isInteger(s.occurrence)?s.occurrence:1);
    if(at<0){dropped++;continue;}
    out.push({label:s.label,text:s.text,start:offset+at,end:offset+at+s.text.length});
  }
  return {spans:out,dropped};
}
const parseJson=s=>{const m=String(s||'').match(/\{[\s\S]*\}/);try{return m?JSON.parse(m[0]):null;}catch{return null;}};
const pool=async(items,n,fn)=>{const out=new Array(items.length);let i=0;await Promise.all(Array.from({length:Math.min(n,items.length)},async()=>{while(i<items.length){const k=i++;out[k]=await fn(items[k],k);}}));return out;};

// Stage 1 engines. Each returns raw {spans:[{label,text,occurrence}]} per chunk.
// Complete span objects inside a JSON answer that is still being written (streamed): each match is one finished span.
const SPAN_OBJECT=/\{\s*"label"\s*:\s*"((?:[^"\\]|\\.)*)"\s*,\s*"text"\s*:\s*"((?:[^"\\]|\\.)*)"\s*,\s*"occurrence"\s*:\s*(\d+)\s*\}/g;
export const finishedSpans=text=>[...String(text).matchAll(SPAN_OBJECT)].flatMap(m=>{try{return [{label:JSON.parse(`"${m[1]}"`),text:JSON.parse(`"${m[2]}"`),occurrence:+m[3]}];}catch{return [];}});
// nodify-prompts.json says which answer the served adapter was trained for: JSON spans (run 3) or compact rows (run 4).
export const qwenEngine=({url,idToken,fetcher=fetch,wait=720000,format=PROMPTS.qwenFormat||'json'})=>async(chunk,onPartial)=>{
  const compact=format==='compact',read=content=>compact?{spans:decodeRows(chunk,content)}:parseJson(content);
  // The GPU server (Modal, 2026-11-11; Cloud Run before) scales to zero; while it boots (minutes) it may answer 429/5xx, so keep
  // asking for up to 12 minutes. Modal answers a request still running after 150 s with a 303 to its result, which is followed.
  const body=JSON.stringify({model:'nodify',temperature:0,max_tokens:1536,...(onPartial?{stream:true}:{}),chat_template_kwargs:{enable_thinking:false},messages:[{role:'system',content:PROMPTS.qwen},{role:'user',content:'### 글\n'+(compact?numberLines(chunk):chunk)}]}),until=Date.now()+wait;
  let res;
  // A request that waits too long for an instance (or drops) is asked again too, until the deadline.
  for(;;){try{res=await fetcher(`${url}/v1/chat/completions`,{method:'POST',headers:{authorization:`Bearer ${await idToken()}`,'content-type':'application/json'},body,signal:AbortSignal.timeout(300000),redirect:'follow'});}catch(err){if(Date.now()>until)throw err;res=null;}
    if(res&&(res.ok||![429,500,502,503,504].includes(res.status)||Date.now()>until))break;await new Promise(r=>setTimeout(r,15000));}
  if(!res.ok)throw Error('Qwen server unavailable');
  if(!onPartial||!res.body){const data=await res.json();return read(data.choices?.[0]?.message?.content);}
  // Streamed: read server-sent events, hand over the spans finished so far, and parse the whole answer at the end.
  const reader=res.body.getReader(),decoder=new TextDecoder();let buffer='',content='',seen=0;
  for(;;){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const lines=buffer.split('\n');buffer=lines.pop();
    for(const line of lines){const data=line.startsWith('data:')?line.slice(5).trim():'';if(!data||data==='[DONE]')continue;try{content+=JSON.parse(data).choices?.[0]?.delta?.content||'';}catch{}}
    const spans=compact?decodeRows(chunk,content.slice(0,content.lastIndexOf('\n')+1)):finishedSpans(content);if(spans.length>seen){seen=spans.length;onPartial({spans});}}
  return read(content);
};
const SCHEMA={type:'OBJECT',properties:{spans:{type:'ARRAY',items:{type:'OBJECT',properties:{label:{type:'STRING',enum:LABELS},text:{type:'STRING'},occurrence:{type:'INTEGER'}},required:['label','text']}}},required:['spans']};
export const GEMINI_MODEL='gemini-3.5-flash-lite';
export const geminiEngine=({projectId,token,fetcher=fetch})=>async chunk=>{
  const res=await fetcher(`https://aiplatform.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/locations/global/publishers/google/models/${GEMINI_MODEL}:generateContent`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json','x-goog-user-project':projectId},body:JSON.stringify({systemInstruction:{parts:[{text:PROMPTS.gemini}]},contents:[{role:'user',parts:[{text:'### 글\n'+chunk}]}],generationConfig:{temperature:0,responseMimeType:'application/json',responseSchema:SCHEMA,maxOutputTokens:8192}}),signal:AbortSignal.timeout(120000),redirect:'error'});
  if(!res.ok)throw Error('Gemini unavailable');
  const data=await res.json(),c=data.candidates?.[0];if(c?.finishReason!=='STOP')throw Error('Incomplete Gemini answer');
  return parseJson(c.content.parts.filter(p=>!p.thought).map(p=>p.text||'').join(''));
};

export async function extract(text,engine,onProgress=null){
  const parts=windows(text);let dropped=0,failed=0;
  // Spans finished so far in each window, reported together (in text order) whenever one window adds some.
  const partial=parts.map(()=>[]),report=k=>raw=>{partial[k]=checkedSpans(raw,text.slice(...parts[k]),parts[k][0]).spans;onProgress([...partial.flat()].sort((a,b)=>a.start-b.start));};
  // 8 at once: the Qwen server serves 8 sequences together (vLLM --max-num-seqs=8).
  const results=await pool(parts,8,async([s,e],k)=>{try{return await engine(text.slice(s,e),onProgress?report(k):undefined);}catch(err){failed++;console.warn('nodify chunk failed',err?.message);return null;}});
  const spans=[];
  results.forEach((raw,k)=>{const r=checkedSpans(raw,text.slice(...parts[k]),parts[k][0]);dropped+=r.dropped;spans.push(...r.spans);});
  spans.sort((a,b)=>a.start-b.start||a.end-b.end);
  // the same label on overlapping text twice (window edge, repeated answer) is one span
  const unique=spans.filter((s,i)=>!spans.slice(0,i).some(t=>t.label===s.label&&t.start<s.end&&s.start<t.end));
  return {spans:unique,dropped,chunks:parts.length,failedChunks:failed};
}

// Jev in batches; a failed batch scores 0 (no link) and is counted.
async function score(judge,items,stats){
  const out={};
  const batches=[];for(let i=0;i<items.length;i+=16)batches.push(items.slice(i,i+16));
  await pool(batches,4,async batch=>{
    const nodes=new Map();batch.forEach(q=>q.nodes.forEach(n=>nodes.set(n.id,n)));
    try{const r=await judge({graph:{edges:[]},nodes:[...nodes.values()],questions:Object.fromEntries(batch.map(q=>[q.id,{ask:q.ask,yes:q.yes,no:q.no}])),focusIds:[...new Set(batch.flatMap(q=>q.focus))]});Object.assign(out,r.scores);}
    catch(err){stats.failed+=batch.length;console.warn('nodify jev failed',err?.message);}
  });
  return out;
}
const jevNode=n=>({id:n.id,role:n.type||n.label,content:n.text});
// The passage a span sits in, for Jev to read as context (cfg.context): a few lines around it and the nearest heading above.
export function excerpt(text,start,end,max=800){
  const lineStart=i=>text.lastIndexOf('\n',i-1)+1,lineEnd=i=>{const j=text.indexOf('\n',i);return j<0?text.length:j;};
  let a=lineStart(Math.max(0,start-300)),b=lineEnd(Math.min(text.length,end+200));
  if(b-a>max){a=Math.max(a,start-Math.floor((max-(end-start))/2));b=Math.min(b,a+max);}
  const head=text.slice(Math.max(0,a-1500),a).match(/(^|\n)(#{1,6} [^\n]*)(?![\s\S]*\n#{1,6} )/)?.[2];
  return {id:`x${a}`,role:'원문',content:(head&&!text.slice(a,b).startsWith(head)?head+'\n…\n':'')+text.slice(a,b)};
}
const withContext=(q,text,spans)=>{if(!text)return q;const ctx=[...new Map(spans.map(x=>excerpt(text,x.start,x.end)).map(c=>[c.id,c])).values()];
  return {...q,nodes:[...q.nodes,...ctx],ask:`${q.ask} 판단이 나온 원문(${ctx.map(c=>c.id).join(', ')})을 함께 읽고 정한다.`};};
// Stopgap until the v8 labels and retraining: the extractor learned 불편 from 11 examples and 만들다 생긴 문제 from 72, so text
// like "문제: …" comes back as an issue. Jev is asked once per issue span whether users or the field suffer it; above 0.5 it
// becomes 불편. A failed batch keeps the extractor's label.
export async function recheckIssues(spans,judge,{text='',context=false}={}){
  const items=spans.map((x,i)=>[x,`i${i}`]).filter(([x])=>x.label==='만들다 생긴 문제').map(([x,id])=>({id:`q${id}`,span:x,nodes:[{id,role:'판단',content:x.text}],focus:[id],
    ask:`${id}는 사용자나 현장이 겪는 불편이다. 팀이 만들고 있는 물건(코드, 화면, 서버)에서 생긴 문제가 아니다.`,yes:'사용자나 현장이 겪는 불편이다',no:'팀이 만드는 물건에서 생긴 문제다'})).map(q=>context?withContext(q,text,[q.span]):q);
  if(!items.length)return {spans,changed:0,failed:0};
  const stats={failed:0},sc=await score(judge,items,stats),user=new Set(items.filter(q=>(sc[q.id]??0)>0.5).map(q=>q.span));
  return {spans:spans.map(x=>user.has(x)?{...x,label:'불편'}:x),changed:user.size,failed:stats.failed};
}

// Jev question wordings; the pipeline uses CONFIG.templates, chosen on the dev split (output/nodify/tune_relations.mjs).
const ACT_EN={고침:'changes',버림:'drops',확정:'confirms',찬성:'supports',반대:'objects to',질문:'asks about'};
const sub=(m,id)=>m.replace('A',id);
export const TEMPLATES={
  link:{
    en:(a,b,m)=>({ask:`Node ${b.id} (${b.type}) was decided on the basis of node ${a.id} (${a.type}); in this relation B is "${m}" with A=${a.id}, B=${b.id}. Is that what the team's text says?`,yes:`The text links ${b.id} to ${a.id} this way.`,no:`The text does not link them this way.`}),
    ko:(a,b,m)=>({ask:`${b.id}(${b.type})는 ${sub(m,a.id)}이다.`,yes:'맞다',no:'아니다'}),
    ko2:(a,b,m)=>({ask:`팀은 ${a.id}(${a.type})를 바탕으로 ${b.id}(${b.type})를 정했다. 즉 ${b.id}는 ${sub(m,a.id)}이다.`,yes:'두 판단이 이렇게 이어진다',no:'이렇게 이어지지 않는다'}),
  },
  target:{
    en:(d,n)=>({ask:`Utterance ${d.id} is a ${d.action} (${ACT_EN[d.action]}) of node ${n.id}. Is ${n.id} the judgment this utterance is about?`,yes:`${d.id} is about ${n.id}.`,no:`${d.id} is about something else.`}),
    ko:(d,n)=>({ask:`발언 ${d.id}(${d.action})는 판단 ${n.id}에 대한 것이다.`,yes:'맞다',no:'아니다'}),
  },
  material:{
    en:(m,n)=>({ask:`Material ${m.id} (a number, survey, case, link or quote) is evidence for or against judgment ${n.id}.`,yes:`${m.id} is evidence about ${n.id}.`,no:`${m.id} is not about ${n.id}.`}),
    ko:(m,n)=>({ask:`자료 ${m.id}는 판단 ${n.id}의 근거이거나 반례다.`,yes:'맞다',no:'아니다'}),
  },
  same:{
    en:(n,m)=>({ask:`New judgment ${n.id} from a meeting states the same team judgment as map node ${m.id} (possibly reworded or updated).`,yes:`${n.id} and ${m.id} are the same judgment.`,no:`They are different judgments.`}),
    ko:(n,m)=>({ask:`회의에서 나온 판단 ${n.id}는 맵의 판단 ${m.id}와 같은 내용이다(표현이 다르거나 고쳐졌을 수 있다).`,yes:'같은 판단이다',no:'다른 판단이다'}),
  },
};
// context: link questions also give Jev the passage the two judgments sit in (2026-11-12, output/nodify/results/compare-context.json:
// dev link F1 0.457 -> 0.533 at 0.4). The 불편 recheck stays without it (0.906 -> 0.872 with it). mapContext: anchor questions
// also give the map node's place in the idea map (2026-11-12, user's idea; no gold for anchors, so not measured).
// anchorSource: anchor questions also give the passage the top judgment sits in (2026-11-12, output/nodify/results/compare-anchor.json:
// reviewer graphs as simulated maps, 217 nodes, top-1 0.359 -> 0.677, top-3 0.608 -> 0.931; choosing the parent type first was worse).
export const CONFIG={templates:{link:'ko2',target:'ko',material:'ko',same:'ko'},th:THRESHOLDS,fallback:true,context:true,mapContext:true,anchorSource:true};

// Document structure (Markdown headings and indented lists). A line's parent is the nearest non-empty line above it that
// it sits under: a heading of a higher level, or (for body lines) a less indented body line or any heading. Lines with no
// headings or indents above them have no parent.
export function outline(text){
  const lines=[];let at=0;
  for(const raw of String(text).split('\n')){const h=raw.match(/^\s{0,3}(#{1,6})\s/),indent=raw.match(/^\s*/)[0].replace(/\t/g,'    ').length;
    lines.push({start:at,end:at+raw.length,blank:!raw.trim(),heading:h?h[1].length:0,indent});at+=raw.length+1;}
  for(let i=0;i<lines.length;i++){const L=lines[i];if(L.blank)continue;
    for(let j=i-1;j>=0;j--){const P=lines[j];if(P.blank)continue;
      if(L.heading?P.heading&&P.heading<L.heading:P.heading||P.indent<L.indent){L.parent=j;break;}}}
  return lines;
}
// Parent-child links read from the structure: a judgment's parent is the first judgment found walking up its line's
// parents, when that pair of types may be linked. Section = the nearest heading a line sits under.
export function structureLinks(nodes,text){
  const lines=outline(text),lineOf=pos=>lines.findIndex(l=>pos>=l.start&&pos<=l.end),on=i=>nodes.filter(n=>lineOf(n.start)===i);
  const links=[],section={};
  for(const n of nodes){const i=lineOf(n.start);let h=i;
    while(h>=0&&lines[h]&&!lines[h].heading)h=lines[h].parent??-1;section[n.id]=h;
    for(let p=lines[i]?.parent;p!==undefined;p=lines[p].parent){const up=on(p).filter(x=>x!==n&&meaning(x.type,n.type));if(up.length){links.push({from:up[0].id,to:n.id,score:1,source:'structure'});break;}}}
  return {links,section};
}

export async function relate(spans,judge,cfg=CONFIG,text=''){
  const th=cfg.th,T=k=>TEMPLATES[k][cfg.templates[k]];
  const nodes=spans.filter(s=>TYPES.includes(s.label)).map((s,i)=>({id:`n${i+1}`,type:s.label,text:s.text,start:s.start,end:s.end}));
  const acts=spans.filter(s=>ACTIONS.includes(s.label)).map((s,i)=>({id:`d${i+1}`,action:s.label,text:s.text,start:s.start,end:s.end}));
  const mats=spans.filter(s=>s.label==='자료').map((s,i)=>({id:`m${i+1}`,text:s.text,start:s.start,end:s.end}));
  const near=(a,b,span=3000)=>Math.abs(a.start-b.start)<=span;
  const qs=[],stats={failed:0,questions:0};
  // The text's own outline links first; Jev is asked only about pairs in the same section that the outline left unlinked.
  const outlined=text?structureLinks(nodes,text):{links:[],section:{}},has=new Set(outlined.links.map(l=>l.to));
  for(const a of nodes)for(const b of nodes){
    if(a===b||!near(a,b)||!meaning(a.type,b.type)||has.has(b.id)||(text&&outlined.section[a.id]!==outlined.section[b.id]))continue;
    const q={id:`l:${a.id}:${b.id}`,nodes:[a,b].map(jevNode),focus:[a.id,b.id],...T('link')(a,b,meaning(a.type,b.type))};qs.push(cfg.context?withContext(q,text,[a,b]):q);
  }
  for(const d of th.target>1?[]:acts)for(const n of nodes){
    if(!(n.start<=d.end+300&&n.start>=d.start-2500))continue;
    qs.push({id:`t:${d.id}:${n.id}`,nodes:[{id:d.id,role:d.action,content:d.text},jevNode(n)],focus:[d.id,n.id],...T('target')(d,n)});
  }
  for(const m of th.material>1?[]:mats)for(const n of nodes){
    if(!near(m,n,1500))continue;
    qs.push({id:`m:${m.id}:${n.id}`,nodes:[{id:m.id,role:'material',content:m.text},jevNode(n)],focus:[m.id,n.id],...T('material')(m,n)});
  }
  stats.questions=qs.length;
  const sc=await score(judge,qs.slice(0,600),stats);
  const links=[...outlined.links];for(const q of qs){if(q.id[0]==='l'&&(sc[q.id]||0)>=th.link){const [,a,b]=q.id.split(':');links.push({from:a,to:b,score:sc[q.id]});}}
  // nearest judgment at or before a span (same position counts), else the nearest after it: the rule fallback when Jev says no to all
  const nearest=x=>{const before=nodes.filter(n=>n.start<=x.start).at(-1),after=nodes.find(n=>n.start>x.start);return before&&x.start-before.end<=600?before:after&&after.start-x.end<=200?after:before||null;};
  const discussion=acts.map(d=>{
    let t=nodes.filter(n=>(sc[`t:${d.id}:${n.id}`]||0)>=th.target);
    if(!t.length&&cfg.fallback){const n=nearest(d);if(n)t=[n];}
    // a fix points from the old judgment to the same-type judgment that comes right after the utterance
    const results=d.action==='고침'?nodes.filter(n=>n.start>=d.start-50&&n.start<=d.end+400&&t.some(x=>x.type===n.type&&x!==n)&&!t.includes(n)):[];
    return {...d,targets:t.filter(n=>!results.includes(n)).map(n=>n.id),results:results.map(n=>n.id)};
  });
  const materials=mats.map(m=>{const best=nodes.map(n=>[n.id,sc[`m:${m.id}:${n.id}`]||0]).sort((a,b)=>b[1]-a[1])[0];return {...m,node:best&&best[1]>=th.material?best[0]:cfg.fallback?nearest(m)?.id??null:null};});
  // current state: discussion rows applied in text order
  const state=Object.fromEntries(nodes.map(n=>[n.id,'제안']));
  // open: still 제안 and the last row about it was 반대 or 질문 -> shown as a follow-up discussion, not a settled judgment
  const open={};
  for(const d of [...discussion].sort((a,b)=>a.start-b.start))for(const t of d.targets){if(d.action==='고침')state[t]='바뀜';else if(d.action==='버림')state[t]='버림';else if(d.action==='확정'&&state[t]==='제안')state[t]='확정';open[t]=d.action==='반대'||d.action==='질문'?d.id:null;}
  const followUps=nodes.filter(n=>state[n.id]==='제안'&&open[n.id]).map(n=>({node:n.id,from:open[n.id]}));
  return {nodes:nodes.map(n=>({...n,state:state[n.id]})),links,discussion,materials,followUps,stats};
}

// Stage 3: proposals against the current map. Only existing map nodes of a matching role are compared.
// A dropped or changed judgment that matches a map node becomes a drop/replace proposal; nothing is applied here.
// Groups of found judgments that the links join (connected parts), each with its top judgment and up to three places on
// the current idea map it could hang under, ranked by the same Jev link question as stage 2 times how often a node of that
// map node's kind sits above one of the top's kind. Scores are not calibrated probabilities.
// Where a map node sits, written like the map's Markdown view: its line of parents from the root, then a few nodes under it.
// Jev reads it as context when it chooses where a found group hangs (cfg.mapContext).
export function mapPassage(graph,id,labelOf=role=>role){
  const nodes=new Map(graph.nodes.map(n=>[n.id,n])),line=n=>`${labelOf(n.role)}: ${String(n.content||'').replace(/\s+/g,' ').slice(0,80)}`;
  const chain=[];let cur=id;const seen=new Set();
  while(cur&&nodes.has(cur)&&!seen.has(cur)){seen.add(cur);chain.unshift(cur);cur=graph.edges.find(e=>e.to===cur&&nodes.has(e.from))?.from;}
  const kids=graph.edges.filter(e=>e.from===id&&nodes.has(e.to)).slice(0,5).map(e=>e.to);
  return [...chain.map((x,i)=>`${'  '.repeat(i)}- ${x===id?'(이 노드) ':''}${line(nodes.get(x))}`),...kids.map(k=>`${'  '.repeat(chain.length)}- ${line(nodes.get(k))}`)].join('\n');
}
// gaps: the map's empty slots ({id, role, label, question}). A group whose top has a slot's role is also asked whether it
// fills that slot (2026-11-15, user: "양식처럼 싹 가노드가 있다고 취급하고, 거기서 붙이거나 넣는 걸로"); such an anchor
// carries fill:true.
// Kind pairs instead of the kind grammar (2026-11-16, user: "종류 문법보다는 그냥 관계 수치로", "이미 맵에 있는 노드 종류의
// 관계 %를 이미 맵이 아는거잖아"). Any map node may be a place; P(parent kind | child kind) from the labels (type-pairs.json)
// and from this project's map links, each add-one smoothed over the 15 kinds, weigh the Jev score by the square root of
// their product. On the seojin-ine test map (38 cross-meeting links, gold from the manual map) this raised the gold
// parent's mean reciprocal rank from 0.44 to 0.52; the kind grammar as a filter lowered it to 0.34. One project, so a rough
// check, not a measured gain.
const pairShare=(counts,child,parent)=>{const row=counts?.[child]||{},total=Object.values(row).reduce((s,x)=>s+x,0);return ((row[parent]||0)+1)/(total+PAIRS.roles.length);};
export function pairWeights(mapEdges=[],roleOf={}){
  const own={};for(const e of mapEdges){const a=roleOf[e.from],b=roleOf[e.to];if(a&&b)((own[b]??={})[a]=(own[b][a]||0)+1);}
  return (parent,child)=>Math.sqrt(pairShare(PAIRS.counts,child,parent)*pairShare(own,child,parent));
}
export async function clusterAnchors(rel,mapNodes,judge,mapEdges=[],cfg=CONFIG,passage=null,text='',gaps=[]){
  const ids=rel.nodes.map(n=>n.id),group=Object.fromEntries(ids.map(id=>[id,id])),find=x=>group[x]===x?x:(group[x]=find(group[x]));
  for(const l of rel.links)group[find(l.from)]=find(l.to);
  // A set (대안 or 같은 대상) is one group, so its nodes hang in one place on the map (2026-11-16).
  for(const st of rel.sets||[])for(const id of st.nodes.slice(1))if(id in group&&st.nodes[0] in group)group[find(id)]=find(st.nodes[0]);
  const byRoot={};for(const n of rel.nodes)(byRoot[find(n.id)]??=[]).push(n);
  const typeOf=Object.fromEntries(Object.entries(ROLE_OF).reverse().map(([type,roles])=>[roles[0],type]));   // the first (v6) name wins
  const clusters=Object.values(byRoot).map((nodes,i)=>{const inside=new Set(nodes.map(n=>n.id)),top=nodes.find(n=>!rel.links.some(l=>l.to===n.id&&inside.has(l.from)))||nodes[0];return {id:`c${i+1}`,top:top.id,nodes:nodes.map(n=>n.id)};});
  const N=Object.fromEntries(rel.nodes.map(n=>[n.id,n])),qs=[],stats={failed:0,questions:0},weights={};
  const weight=pairWeights(Array.isArray(mapEdges)?mapEdges:[],Object.fromEntries(mapNodes.map(m=>[m.id,m.role])));
  for(const c of clusters){const top=N[c.top],role=ROLE_OF[top.type]?.[0];if(!role)continue;
    for(const g of gaps.filter(g=>g.role===role)){const where=passage?passage(g.id):'';
      const q={id:`a:${c.id}:${g.id}`,nodes:[{id:g.id,role:'빈 자리',content:`${g.label}${g.question?`: ${g.question}`:''}`.slice(0,800)},jevNode(top),...(where?[{id:`ctx_${g.id}`,role:'아이디어 맵',content:where}]:[])],focus:[g.id,top.id],
        ask:`${top.id}(${top.type})는 아이디어 맵의 빈 자리 ${g.id}(${g.label})를 채우는 판단이다.${where?` 아이디어 맵에서 그 빈 자리가 있는 곳(ctx_${g.id})을 함께 보고 정한다.`:''}`,yes:'그 빈 자리를 채운다',no:'그 빈 자리와 관계없다'};
      qs.push(cfg.anchorSource?withContext(q,text,[top]):q);}
    const w=Object.fromEntries(mapNodes.map(m=>[m.id,weight(m.role,role)])),top60=[...mapNodes].sort((x,y)=>w[y.id]-w[x.id]).slice(0,60),most=Math.max(...top60.map(m=>w[m.id]),0)||1;
    for(const m of top60)weights[`a:${c.id}:${m.id}`]=w[m.id]/most;
    for(const m of top60){const a={id:m.id,type:typeOf[m.role]||m.role};
      const q={id:`a:${c.id}:${m.id}`,nodes:[{id:m.id,role:a.type,content:String(m.content).slice(0,800)},jevNode(top)],focus:[m.id,top.id],...TEMPLATES.link[cfg.templates.link](a,top,meaning(a.type,top.type)||'A를 바탕으로 정한 것')};
      const where=cfg.mapContext&&passage?passage(m.id):'';
      const mq=where?{...q,nodes:[...q.nodes,{id:`ctx_${m.id}`,role:'아이디어 맵',content:where}],ask:`${q.ask} 아이디어 맵에서 ${m.id}가 있는 자리(ctx_${m.id})를 함께 보고 정한다.`}:q;
      qs.push(cfg.anchorSource?withContext(mq,text,[top]):mq);}}
  stats.questions=qs.length;
  const sc=await score(judge,qs.slice(0,400),stats);
  const gapIds=new Set(gaps.map(g=>g.id));
  for(const c of clusters)c.anchors=qs.filter(q=>q.id.startsWith(`a:${c.id}:`)).map(q=>{const mapId=q.id.slice(`a:${c.id}:`.length);return {mapId,score:(sc[q.id]??0)*(weights[q.id]??1),...(gapIds.has(mapId)?{fill:true}:{})};}).sort((x,y)=>y.score-x.score).slice(0,3);
  return {clusters,stats};
}

export async function mapProposals(rel,mapNodes,judge,cfg=CONFIG){
  const th=cfg.th,qs=[],stats={failed:0,questions:0};
  for(const n of rel.nodes)for(const m of mapNodes.filter(m=>ROLE_OF[n.type]?.includes(m.role)).slice(0,40)){
    qs.push({id:`s:${n.id}:${m.id}`,nodes:[jevNode(n),{id:m.id,role:m.role,content:String(m.content).slice(0,800)}],focus:[n.id,m.id],...TEMPLATES.same[cfg.templates.same](n,m)});
  }
  stats.questions=qs.length;
  const sc=await score(judge,qs.slice(0,400),stats),out=[];
  for(const n of rel.nodes){
    const best=qs.filter(q=>q.id.startsWith(`s:${n.id}:`)).map(q=>[q.id.split(':')[2],sc[q.id]||0]).sort((a,b)=>b[1]-a[1])[0];
    const m=best&&best[1]>=th.same?mapNodes.find(x=>x.id===best[0]):null,score=best?.[1]??null;
    if(m){
      const base={node:n.id,mapId:m.id,mapRole:m.role,mapText:String(m.content).slice(0,300),score};
      if(n.state==='버림')out.push({...base,kind:'drop'});
      else if(n.state==='바뀜'){const fix=rel.discussion.find(d=>d.action==='고침'&&d.targets.includes(n.id));out.push({...base,kind:'replace',with:fix?.results||[]});}
      else out.push({...base,kind:String(m.content).trim()===n.text.trim()?'same':'update'});
    }else if(n.state!=='버림'&&n.state!=='바뀜')out.push({node:n.id,kind:ROLE_OF[n.type]?.length?'add':'new-type',score});
  }
  return {proposals:out,stats};
}

export const textHash=text=>createHash('sha256').update(text).digest('hex');
export const newRunId=()=>randomBytes(12).toString('hex');
export {jevJudge};
