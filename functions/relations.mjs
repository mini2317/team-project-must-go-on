// +/−/0 between cards of one slot inside a 해결법 box, and between 해결법 cards (2026-11-18, D261; user: "그 내부에서 또
// 걔네들끼리의 +/-/0을 따져야", "CPU로 해봐"). Two embeddings per card, from the nodify-embed Modal CPU server
// (servers/embed/app.py): its text through bge-m3 and the design question it answers (written by Gemini) through
// Qwen3-Embedding. A pair whose questions are close (≥ 0.9) is about the same thing; then close texts (≥ 0.7) are + and
// the rest −; otherwise 0, which is not returned. Thresholds from the 11/17 experiment's same-slot pairs (515, user and
// Claude labels): + precision 0.56, − 0.60, 0 0.95. A system judgment for the screen; nothing on the map changes.
// Only the cache (tmgo_projects/{id}/mapEmbeddings, server-only) is written. Texts are masked (anonymize.mjs) before any model reads them.
import {HttpsError} from 'firebase-functions/v2/https';
import {createHash} from 'node:crypto';
import {joined,projectId as checkedId,projectGraph} from './workspace-common.mjs';
import {owners,SLOTS,PROJECT} from './project-schema.mjs';
import {anonymize} from './anonymize.mjs';
import {gemini} from './nodify-v8d.mjs';
import {NODE_TYPES} from './project-types.mjs';

export const THRESHOLDS={question:0.9,text:0.7},MAX_PAIRS=400,MAX_NODES=300;
export const EMBED_URL='https://ekdmsdlfma--nodify-embed-embedder-embed.us-east.modal.run';
const fail=(code,message)=>{throw new HttpsError(code,message);};
const role=n=>n.span?.label||n.role,hash=t=>createHash('sha256').update(t).digest('hex').slice(0,32);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);

// The cards with text, and the pairs to judge: 해결법 cards with each other; other cards with the cards of the same slot in
// the same 해결법 box (해결할 문제 and 누구 among their own kind).
export function candidatePairs(graph){
  const cards=graph.nodes.filter(n=>!n.temporary&&!['memo','question'].includes(n.kind)&&typeof n.content==='string'&&n.content.trim()&&(role(n)==='solution'||SLOTS.includes(role(n)))).slice(0,MAX_NODES);
  const own=owners({...graph,nodes:cards}),groups=new Map();
  for(const n of cards){const r=role(n),k=r==='solution'?'solution':PROJECT.includes(r)?r:own.get(n.id)?own.get(n.id)+'|'+r:null;if(k)(groups.get(k)||groups.set(k,[]).get(k)).push(n);}
  const pairs=[];for(const list of groups.values())for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)pairs.push([list[i].id,list[j].id]);
  return {cards,pairs:pairs.slice(0,MAX_PAIRS)};
}
export function judge(pairs,vec,th=THRESHOLDS){
  return pairs.flatMap(([a,b])=>{const x=vec[a],y=vec[b];if(!x||!y)return [];const q=dot(x.q,y.q);if(q<th.question)return [];
    return [{a,b,rel:dot(x.t,y.t)>=th.text?'+':'-'}];});
}

const QUESTIONS_PROMPT=`팀 프로젝트 맵의 판단 목록이다. 판단마다 그 판단이 답하는 설계 물음을 짧은 한국어 질문 하나로 쓴다.
- 질문에는 판단의 답(무엇을 고르거나 정했는지)을 넣지 않는다. 예: "소리로 알린다" → "고양이 위치를 어떻게 알릴까?"
- 같은 물음에 답하는 판단(같은 자리를 두고 다투거나 같은 것을 말하는 판단)에는 글자까지 똑같은 질문을 쓴다.
- 목록의 모든 id에 하나씩 답한다.`;
const QUESTIONS_SCHEMA={type:'OBJECT',properties:{questions:{type:'ARRAY',items:{type:'OBJECT',properties:{id:{type:'STRING'},q:{type:'STRING'}},required:['id','q']}}},required:['questions']};

export async function handleRelations(request,db,deps){
  const uid=request.auth?.uid;if(!uid)fail('unauthenticated','로그인이 필요합니다.');
  const {action,input,expectedUid}=request.data||{};
  if(expectedUid!==uid)fail('permission-denied','계정이 변경되었습니다. 다시 열어 주세요.');
  if(action!=='relations.judge')fail('invalid-argument','알 수 없는 요청이에요.');
  const id=checkedId(input?.projectId),ref=db.collection('tmgo_projects').doc(id),snap=await ref.get(),project=snap.exists?snap.data():null;joined(project,uid);
  const {cards,pairs}=candidatePairs(projectGraph(project));
  if(!pairs.length)return {relations:[],pairs:0};
  const used=[...new Set(pairs.flat())],byId=new Map(cards.map(n=>[n.id,n])),cache=ref.collection('mapEmbeddings'),docId=nid=>hash('node:'+nid);
  const stored=new Map((await db.getAll(...used.map(n=>cache.doc(docId(n))))).map((d,i)=>[used[i],d.exists?d.data():null]));
  const stale=used.filter(n=>stored.get(n)?.hash!==hash(byId.get(n).content));
  if(stale.length){
    const names=(await db.getAll(...project.memberIds.map(m=>db.doc(`tmgo_profiles/${m}`)))).map(d=>d.data()?.name).filter(Boolean);
    const masked=new Map(used.map(n=>[n,anonymize(byId.get(n).content,{names}).text.slice(0,2000)]));
    // Questions are written for every judged card at once, so cards about the same thing get the same wording.
    let answer;try{answer=await deps.questions(JSON.stringify({judgments:used.map(n=>({id:n,kind:NODE_TYPES.nodes[role(byId.get(n))]?.label||role(byId.get(n)),text:masked.get(n)}))}));}catch(err){console.warn('relations questions failed',err?.message);fail('unavailable','관계를 따지지 못했어요. 다시 시도해 주세요.');}
    const q=new Map((answer?.questions||[]).filter(x=>used.includes(x.id)&&typeof x.q==='string'&&x.q.trim()).map(x=>[x.id,x.q.trim().slice(0,300)]));
    const todo=used.filter(n=>q.has(n));
    let vectors;try{vectors=await deps.embed({texts:todo.map(n=>masked.get(n)),questions:todo.map(n=>q.get(n))});}catch(err){console.warn('relations embed failed',err?.message);fail('unavailable','관계를 따지지 못했어요. 다시 시도해 주세요.');}
    const batch=db.batch();
    todo.forEach((n,i)=>{const v={nodeId:n,hash:hash(byId.get(n).content),question:q.get(n),t:vectors.texts[i],q:vectors.questions[i],at:Date.now()};stored.set(n,v);batch.set(cache.doc(docId(n)),v);});
    await batch.commit();
  }
  return {relations:judge(pairs,Object.fromEntries(used.map(n=>[n,stored.get(n)]))),pairs:pairs.length};
}

export const relationsDeps=({embedUrl,embedKey,projectId,accessToken})=>({
  questions:async input=>gemini({projectId,token:await accessToken()},QUESTIONS_PROMPT,QUESTIONS_SCHEMA,16384)(input),
  embed:async body=>{const res=await fetch(embedUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:embedKey(),...body}),signal:AbortSignal.timeout(240000),redirect:'error'});
    if(!res.ok)throw Error('embed '+res.status);const out=await res.json();if(out.texts?.length!==body.texts.length||out.questions?.length!==body.questions.length)throw Error('embed shape');return out;},
});
