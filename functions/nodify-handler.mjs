// Callable handler for nodification (test MVP). Any project member may run it; results are saved as a run record
// under the project and never change the idea map. Engines: fine-tuned Qwen on Cloud Run, or Gemini with the long prompt.
import {HttpsError} from 'firebase-functions/v2/https';
import {joined,projectId as checkedId,projectGraph} from './workspace-common.mjs';
import {linkable} from './graph-rules.mjs';
import {v8dEngine,v8dGrouper,v8dResult,applyGroups,applySets,mergeScreens,V8D_MODEL,gemini} from './nodify-v8d.mjs';
import {SOLUTION_PROMPT,SOLUTION_SCHEMA,solutionInput,earlierSolutions,readSolutions,solutionLinks,solutionAnchors} from './nodify-solutions.mjs';
import {extract,relate,mapProposals,clusterAnchors,KINDS,MAX_TEXT,TYPES,textHash,newRunId,qwenEngine,geminiEngine,GEMINI_MODEL,jevJudge,recheckIssues,mapPassage} from './nodify.mjs';
import {meetmapEngine,MEETMAP_MODEL} from './meetmap.mjs';
import {ROLE_OF} from './nodify-map.mjs';
import {NODE_TYPES} from './project-types.mjs';
import {restoreText} from './anonymize.mjs';
import {queueJob,runnerConnection,execution} from './ai-jobs.mjs';
import {jobView} from './mcp-work.mjs';
import {discussionAction} from './discussions.mjs';
import {pipelineSuggestions,reasonReader} from './discussion-pipeline.mjs';
import {judgeDiscussion} from './discussion-verdicts.mjs';

const fail=(code,message)=>{throw new HttpsError(code,message);};
const runSummary=(id,r)=>({id,at:r.at,by:r.by,kind:r.kind,engine:r.engine,title:r.title,excerpt:restoreText(r.text,r.anonymized,r.anonymizedForms).split('\n').map(l=>l.replace(/^[#>*\-\s]+/,'').trim()).find(Boolean)?.slice(0,80)||'',chars:r.text.length,nodes:r.result?.nodes?.length||0});

export async function handleNodify(request,db,deps){
  const uid=request.auth?.uid;if(!uid)fail('unauthenticated','로그인이 필요합니다.');
  // Same envelope as the workspace callable: {action, input, expectedUid}.
  const {action,input:raw,expectedUid}=request.data||{},input={...(raw||{}),action};
  if(expectedUid!==uid)fail('permission-denied','계정이 변경되었습니다. 다시 열어 주세요.');
  const id=checkedId(input.projectId),ref=db.collection('tmgo_projects').doc(id);
  const snap=await ref.get();const project=snap.exists?snap.data():null;joined(project,uid);
  const runs=ref.collection('nodifyRuns');
  if(input.action==='nodify.list'){
    const q=await runs.orderBy('at','desc').limit(20).get();
    return {runs:q.docs.map(d=>runSummary(d.id,d.data()))};
  }
  if(input.action==='nodify.get'){
    if(typeof input.runId!=='string'||!/^[a-f\d]{24}$/.test(input.runId))fail('invalid-argument','기록을 확인해 주세요.');
    const d=await runs.doc(input.runId).get();if(!d.exists)fail('not-found','기록이 없어요.');
    // A run my AI is doing shows where the runner is (the same timeline as documents).
    const job=d.data().status==='running'&&Object.values(project.deckRequests||{}).find(r=>r.runId===input.runId);
    return {run:{id:d.id,...d.data(),...(job?{job:jobView(job)}:{})}};
  }
  // One knock on the GPU server so it starts booting before the record is run; the browser decides when (record step,
  // typing), at most every 90 s, never on a timer. A request Modal receives starts a container even if we stop waiting.
  // Cancel a run still working (the person went back): only the one who started it; the run checks this between steps.
  if(input.action==='nodify.cancel'){
    if(typeof input.runId!=='string'||!/^[a-f\d]{24}$/.test(input.runId))fail('invalid-argument','기록을 확인해 주세요.');
    const d=await runs.doc(input.runId).get();if(d.exists&&d.data().by===uid&&d.data().status==='running'){await runs.doc(input.runId).update({status:'cancelled'});
      await db.runTransaction(async tx=>{const p=(await tx.get(ref)).data(),next={...p.deckRequests};for(const [k,r] of Object.entries(next))if(r.runId===input.runId&&r.uid===uid)delete next[k];tx.update(ref,{deckRequests:next});});}
    return {ok:true};
  }
  if(input.action==='nodify.wake'){await deps.wake();return {ok:true};}
  // 함께 논의하기 결과 정리 (discussion-pipeline.mjs): the verified steps over the meeting document, written as the meeting's
  // results with the system's first state. Here rather than in workspace for the longer time the steps take.
  if(input.action==='nodify.discussion'){
    // The page names a run (runId) and reads its stage with nodify.get while the steps work; the run keeps no meeting text.
    const {runId,...rest}=raw||{};if(runId!==undefined&&(typeof runId!=='string'||!/^[a-f\d]{24}$/.test(runId)))fail('invalid-argument','기록을 확인해 주세요.');
    const ref=runId?runs.doc(runId):null;if(ref){try{await ref.create({by:uid,at:Date.now(),kind:'discussion',engine:'discussion',title:'',text:'',status:'running',stage:'find'});}catch{fail('already-exists','같은 기록이 이미 있어요. 다시 해 주세요.');}}
    const stage=s=>ref?.update({stage:s}).catch(()=>{});
    try{const out=await discussionAction('discussions.suggest',rest,{db,uid,suggest:task=>pipelineSuggestions(task.text,task.project,deps,stage),verdicts:deps.verdicts});await ref?.update({status:'done',stage:'done'}).catch(()=>{});return out;}
    catch(error){await ref?.update({status:'failed'}).catch(()=>{});throw error;}
  }
  if(input.action!=='nodify.run')fail('invalid-argument','지원하지 않는 요청입니다.');
  const engineName=input.engine;
  const original=typeof input.text==='string'?input.text.replace(/\r\n?/g,'\n').trim():'';
  if(!original)fail('invalid-argument','노드로 바꿀 글을 넣어 주세요.');
  if(original.length>MAX_TEXT)fail('invalid-argument',`글은 ${MAX_TEXT.toLocaleString()}자까지 넣을 수 있어요.`);
  // 회의록, 채팅, AI 요약 구분은 모델이 쓰지 않아 묻지 않는다(2026-11-14). 옛 클라이언트가 보내면 그대로 남긴다.
  const kind=Object.hasOwn(KINDS,input.kind)?input.kind:'minutes';
  if(!['qwen','gemini','meetmap','mine'].includes(engineName))fail('invalid-argument','추출 모델을 골라 주세요.');
  const title=typeof input.title==='string'?input.title.trim().slice(0,80):'';
  // 내 AI (ai-jobs.mjs): the run waits for the person's runner, which needs to be on.
  const own=engineName==='mine'?(await db.doc(`tmgo_private/${uid}`).get()).data()||{}:null,route=own&&runnerConnection(project,id,uid,own,input.recipient);
  if(own&&!route)fail('failed-precondition','내 AI 연결을 먼저 켜 주세요. 켜 두면 복사 없이 내 AI가 바로 정리해요.');
  const engine=own?null:engineName==='meetmap'?await deps.meetmap():engineName==='qwen'?deps.qwen():await deps.v8d();
  if(!own&&!engine)fail('failed-precondition','이 추출 모델은 아직 준비되지 않았어요.');
  const judge=own?null:deps.judge();if(!own&&!judge)fail('failed-precondition','관계 판단 서버 키가 설정되지 않았어요.');
  // The browser names the run (runId) so it can read the judgments found so far while this call is still working.
  if(input.runId!==undefined&&(typeof input.runId!=='string'||!/^[a-f\d]{24}$/.test(input.runId)))fail('invalid-argument','기록을 확인해 주세요.');
  const exec=own?execution(input,route):{};
  const runId=input.runId||newRunId(),runRef=runs.doc(runId),model=own?route.runner:engineName==='qwen'?'Qwen3.5-4B + LoRA':engineName==='meetmap'?MEETMAP_MODEL:V8D_MODEL;
  // The record goes to the models as written (2026-11-26, user: "익명화하는 부분은 그냥 빼자 서비스에서도 빼고"). Runs saved
  // before then were masked and keep their map (anonymized); the browser and meetings.finish still put those originals back.
  const text=original;
  const base={by:uid,at:Date.now(),kind,engine:engineName,model,title,text,textHash:textHash(original)};
  try{await runRef.create({...base,status:'running',partial:{nodes:[]}});}catch{fail('already-exists','같은 기록이 이미 있어요. 다시 해 주세요.');}
  if(own){
    await db.runTransaction(async tx=>{const p=(await tx.get(ref)).data();joined(p,uid);queueJob(tx,ref,p,{uid,kind:'record',title:title||'회의록 정리',runId,recipient:route.id,runner:route.runner,...exec});});
    await deps.signal?.(uid)?.catch?.(()=>{});
    return {run:{id:runId,...base,status:'running',job:{automatic:true,seen:false,running:false,failure:null}}};
  }
  // Partial judgments (node types only; discussion rows wait for the end) at most once a second, one write at a time.
  let last=0,writing=Promise.resolve(),pending=null;
  const flush=()=>{const nodes=pending;pending=null;last=Date.now();writing=writing.then(()=>runRef.update({partial:{nodes}})).catch(()=>{});};
  const progress=spans=>{pending=spans.filter(x=>TYPES.includes(x.label)).map((x,i)=>({id:`p${i}`,type:x.label,text:x.text,start:x.start,end:x.end}));if(Date.now()-last>=1000)flush();};
  const t0=Date.now();
  const cancelled=async()=>(await runRef.get()).data()?.status==='cancelled';
  const unavailable=async()=>{await runRef.update({status:'failed'}).catch(()=>{});fail('unavailable','추출 모델이 응답하지 않았어요. 잠시 뒤 다시 해 주세요. 첫 요청은 서버가 켜지는 데 몇 분 걸릴 수 있어요.');};
  let ex,issues={changed:0},rel;
  if(engineName==='meetmap'){
    const sized=value=>{if(Buffer.byteLength(JSON.stringify(value))>800000)throw Error('논의 지도가 너무 커요. 기록을 나누어 주세요.');return value;};
    // MeetMap AI-Map over the whole record, then one judgment per dialogue node (D241); the rest is the usual map step below.
    try{
      const map=await engine.map(text,async map=>{if(!await cancelled())await runRef.update(sized({partial:{nodes:[],dialogueMap:map}}));},cancelled);
      rel=await engine.judge(map,linkable,ROLE_OF);sized(rel);ex={chunks:map.turns.length,failedChunks:0,dropped:0};
    }catch(err){
      if(await cancelled())return {run:{id:runId,...base,status:'cancelled'}};
      await runRef.update({status:'failed'});fail('unavailable',err.message||'논의 지도를 만들지 못했어요. 다시 시도해 주세요.');
    }
  }else if(engineName==='gemini'){
    // v8d: one call over the whole record; nodes, links and the discussion come from the answer, no Jev link questions.
    let answer;try{answer=await engine(text);}catch(err){console.warn('nodify v8d failed',err?.message);await unavailable();}
    if(await cancelled())return {run:{id:runId,...base,status:'cancelled'}};
    rel=v8dResult(answer,text);ex={chunks:1,failedChunks:0,dropped:rel.stats.dropped};
    // Second call: groups of found nodes that make one judgment, each with a summary. A failed call leaves the nodes as they are.
    const grouper=rel.nodes.length>1&&await deps.v8dGroup?.();
    if(grouper){try{const g=await grouper(rel.nodes);rel=applySets(applyGroups(rel,g.groups),g.sets);}catch(err){console.warn('nodify grouping failed',err?.message);}}
    rel=mergeScreens(rel);
  }else{
    ex=await extract(text,engine,progress);if(pending)flush();await writing;
    if(await cancelled())return {run:{id:runId,...base,status:'cancelled'}};
    if(ex.failedChunks===ex.chunks)await unavailable();
    issues=await recheckIssues(ex.spans,judge);ex.spans=issues.spans;
    rel=await relate(ex.spans,judge,undefined,text);
  }
  if(await cancelled())return {run:{id:runId,...base,status:'cancelled'}};
  const mapNodes=projectGraph(project).nodes.filter(n=>n.kind!=='gap'&&n.kind!=='memo'&&typeof n.content==='string'&&n.content.trim()).map(n=>({id:n.id,role:n.role||n.span?.label,content:n.content}));
  // Which 해결법 each judgment is about (nodify-solutions.mjs, D272): links inside the record now, map places after grouping.
  let solutionOf={};const earlier=earlierSolutions(project,mapNodes),assign=engineName!=='meetmap'&&rel.nodes.some(n=>n.type!=='해결법')&&await deps.solutions?.();
  if(assign){try{solutionOf=readSolutions(await assign(solutionInput(text,rel.nodes,earlier)),rel.nodes,earlier);rel={...rel,links:[...rel.links,...solutionLinks(rel,solutionOf)]};}catch(err){console.warn('nodify solutions failed',err?.message);}}
  const map=await mapProposals(rel,mapNodes,judge);
  const graph=projectGraph(project),gaps=graph.nodes.filter(n=>n.kind==='gap'&&n.temporary&&(n.role||n.span?.label)).map(n=>({id:n.id,role:n.role||n.span?.label,label:n.label||NODE_TYPES.nodes[n.role]?.label||'',question:n.question||''}));
  const grouped=await clusterAnchors(rel,mapNodes,judge,graph.edges.filter(e=>!e.memo&&!e.temporary&&!e.extra),undefined,id=>mapPassage(graph,id,role=>NODE_TYPES.nodes[role]?.label||role),text,gaps);
  const clusters=solutionAnchors(grouped.clusters,solutionOf,new Set(earlier.map(e=>e.id)));
  const result={nodes:rel.nodes,links:rel.links,discussion:rel.discussion,materials:rel.materials,followUps:rel.followUps,proposals:map.proposals,clusters,...(rel.sets?.length?{sets:rel.sets}:{}),...(Object.keys(solutionOf).length?{solutionOf}:{}),...(rel.dialogueMap?{dialogueMap:rel.dialogueMap}:{}),...(rel.issues?{issues:rel.issues,ideas:rel.ideas}:{}),
    stats:{issuesRelabeled:issues.changed,chunks:ex.chunks,failedChunks:ex.failedChunks,droppedSpans:ex.dropped,questions:rel.stats.questions+map.stats.questions,failedQuestions:rel.stats.failed+map.stats.failed,mapNodes:mapNodes.length,seconds:Math.round((Date.now()-t0)/1000)}};
  if(await cancelled())return {run:{id:runId,...base,status:'cancelled'}};
  joined((await ref.get()).data(),uid);
  const run={...base,status:'done',result};
  await runRef.set(run);
  return {run:{id:runId,...run}};
}

export const nodifyDeps=({jevKey,qwenUrl,qwenKey,projectId,accessToken})=>({
  judge:()=>jevKey()?jevJudge(jevKey()):null,
  verdicts:task=>judgeDiscussion(task,jevKey()),
  reasons:async()=>projectId?reasonReader({projectId,token:await accessToken()}):null,
  wake:async()=>{if(!qwenUrl||!qwenKey())return;try{await fetch(`${qwenUrl}/health`,{signal:AbortSignal.timeout(1500),redirect:'error'});}catch{}},
  qwen:()=>qwenUrl&&qwenKey()?qwenEngine({url:qwenUrl,idToken:async()=>qwenKey()}):null,
  gemini:async()=>projectId?geminiEngine({projectId,token:await accessToken()}):null,
  meetmap:async()=>projectId?meetmapEngine({projectId,token:await accessToken()}):null,
  v8d:async()=>projectId?v8dEngine({projectId,token:await accessToken()}):null,
  v8dGroup:async()=>projectId?v8dGrouper({projectId,token:await accessToken()}):null,
  solutions:async()=>projectId?gemini({projectId,token:await accessToken()},SOLUTION_PROMPT,SOLUTION_SCHEMA,8192):null,
});
