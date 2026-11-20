// Teammates' AI agents and the team's decisions (wiki/mcp-design.md v0~v2, 2026-11-19, user: "v2까지 싹 다 해봐"). Three
// things live here: personal access tokens for the MCP endpoint (only a hash is stored, in a collection no client can read),
// work records an agent submits (stored as proposals, never applied to decisions on their own), and the team's choice on
// each proposal in the service. Every write goes through these functions after a membership check (D58).
import {randomBytes} from 'node:crypto';
import {error,hash,joined,logged,snapshot,activeTarget} from './workspace-common.mjs';
import {openRebuttals} from './evidence-types.mjs';
import {decisions} from './mcp-context.mjs';
import {NODE_TYPES} from './project-types.mjs';
import {topics,basisInput,staleBasis} from './mcp-topic.mjs';

export const WORK_ACTIONS=['mcp.tokens','work.decide'];
export const RELATIONS=['implements','refines','changes','replaces','questions'];
const str=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max;
const roleFrom=k=>NODE_TYPES.nodes[k]?k:Object.entries(NODE_TYPES.nodes).find(([,v])=>v.label===k)?.[0]||null;

// A submission checked against the decisions that hold now. Returns the items a work record keeps.
export function workItems(input,current){
  const ids=new Set(current.map(d=>d.id)),sols=new Set(current.filter(d=>d.kind==='solution').map(d=>d.id)),items=[];
  const claims=input.claims??[],fresh=input.new_judgments??[],asks=input.audience_questions??[];
  if(!Array.isArray(claims)||claims.length>30||!Array.isArray(fresh)||fresh.length>20||!Array.isArray(asks)||asks.length>10)error('invalid-argument','claims는 30개, new_judgments는 20개, audience_questions는 10개까지예요.');
  for(const c of claims){
    if(!c||!ids.has(c.decision)||!RELATIONS.includes(c.relation))error('invalid-argument',`claims의 decision(지금 유효한 결정 id)과 relation(${RELATIONS.join(', ')})을 확인해 주세요.`);
    if(c.relation!=='implements'&&!str(c.text,2000))error('invalid-argument','implements가 아닌 claim에는 text(2,000자 이내)가 필요해요.');
    items.push({type:'claim',decision:c.decision,relation:c.relation,text:typeof c.text==='string'?c.text.trim().slice(0,2000):'',status:c.relation==='implements'?'applied':'open',...(c.auto?{auto:true}:{})});
  }
  for(const n of fresh){
    const role=roleFrom(n?.kind);
    if(!role||role==='solution'&&n.solution||!str(n?.text,2000)||n.solution!=null&&!sols.has(n.solution))error('invalid-argument','new_judgments의 kind(노드 종류), text, solution(해결법 id 또는 null)을 확인해 주세요.');
    items.push({type:'new',solution:n.solution??null,kind:role,text:n.text.trim(),status:'open',...(n.auto?{auto:true}:{})});
  }
  // 예상 질문 (wiki/team-llm-wiki.md): a question the audience may ask, which the agent raises only when it sees one. It goes to
  // the 예상 질문 tab as a suggestion; adding or dismissing it there settles it.
  for(const q of asks){
    if(!str(q?.question,500)||q.about!=null&&!ids.has(q.about))error('invalid-argument','audience_questions의 question(500자 이내)과 about(결정 id 또는 생략)을 확인해 주세요.');
    items.push({type:'audience',text:q.question.trim(),...(q.about?{decision:q.about}:{}),status:'open'});
  }
  return items;
}

// Open proposals that touch the same place in different ways: changes or replaces of one decision, or new judgments of one
// kind under one solution. Returns {key: [{workId, index}]} for groups of two or more.
export function conflicts(records){
  const groups={};
  for(const w of records)(w.items||[]).forEach((it,index)=>{if(it.status!=='open')return;
    // Only different rewrites of one decision clash. New judgments of one kind under a 해결법 can all hold together
    // (several 기능 are normal), so they are not conflicts (found testing on the live service, 2026-11-19).
    const key=it.type==='claim'&&['changes','replaces'].includes(it.relation)?`d:${it.decision}`:null;
    if(key)(groups[key]??=[]).push({workId:w.id,index,text:it.text});});
  return Object.fromEntries(Object.entries(groups).filter(([,g])=>new Set(g.map(x=>x.text)).size>1));
}
// What the team sees first: how many decisions agents implemented, how many proposals wait, how many clash.
export function workSummary(records){
  const items=records.flatMap(w=>w.items||[]);
  return {records:records.length,implemented:items.filter(i=>i.relation==='implements').length,open:items.filter(i=>i.status==='open').length,conflicts:Object.keys(conflicts(records)).length};
}

// Stores a work record; 'implements' marks the decision at once (evidence only, the decision itself does not change).
export async function submitWork(db,projectId,uid,input,{autoClaims=null}={}){
  const ref=db.doc(`tmgo_projects/${projectId}`),record=ref.collection('workRecords').doc(randomBytes(12).toString('hex'));
  if(!str(input.summary,500))error('invalid-argument','summary(500자 이내)를 적어 주세요.');
  const artifacts=input.artifacts??[];if(!Array.isArray(artifacts)||artifacts.length>10||artifacts.some(a=>!str(typeof a==='string'?a:a?.url,500)))error('invalid-argument','artifacts는 링크 10개까지예요.');
  if(input.details!=null&&!str(input.details,20000))error('invalid-argument','details는 20,000자 이내로 적어 주세요.');
  const evidenceOnly=input.evidence_only===true;
  if(input.evidence_only!=null&&typeof input.evidence_only!=='boolean')error('invalid-argument','evidence_only는 true 또는 false예요.');
  if(evidenceOnly&&(!str(input.topic,200)||(!input.details&&!artifacts.length)||
    [input.claims,input.new_judgments,input.audience_questions].some(list=>list!=null&&(!Array.isArray(list)||list.length))))
    error('invalid-argument','확인 결과에는 안건과 결과 설명 또는 링크를 넣어 주세요. 결정 변경은 별도로 제안하세요.');
  let project=(await ref.get()).data();joined(project,uid);
  // No claims and no new judgments: the system reads the details once and proposes them (v2). They stay proposals.
  let claimInput=input;
  if(!evidenceOnly&&!(input.claims?.length)&&!(input.new_judgments?.length)&&!(input.audience_questions?.length)){
    if(!input.details||!autoClaims)error('invalid-argument','claims나 new_judgments를 적거나, details에 한 일을 적어 주세요.');
    const found=await autoClaims(input.details,decisions(project).map(d=>({id:d.id,kind:d.label,text:d.text.slice(0,300),solution:d.solution})));
    claimInput={claims:(found.claims||[]).map(c=>({...c,auto:true})),new_judgments:(found.new_judgments||[]).map(n=>({...n,auto:true}))};
  }
  const now=Date.now();
  return db.runTransaction(async tx=>{
    project=(await tx.get(ref)).data();joined(project,uid);
    const items=workItems(claimInput,decisions(project));
    // 안건 이어받기 (mcp-topic.mjs): which topic this work answers and which decision versions it worked from.
    if(input.topic!=null&&(typeof input.topic!=='string'||!topics(project).some(c=>c.id===input.topic)))error('invalid-argument','topic에는 list_topics나 get_topic에 나온 안건 id를 적어 주세요.');
    let basis;try{basis=basisInput(input.based_on,project);}catch(e){error('invalid-argument',e.message);}
    const doc={by:uid,agent:typeof input.agent==='string'?input.agent.slice(0,80):'',summary:input.summary.trim(),details:input.details||'',artifacts:artifacts.map(a=>typeof a==='string'?{url:a}:{url:a.url,title:String(a.title||'').slice(0,120)}),items,createdAt:now,...(input.topic?{topic:input.topic}:{}),...(Object.keys(basis).length?{basis}:{})};
    const marks={...project.mapImplemented};
    items.forEach((it,index)=>{if(it.relation==='implements')marks[it.decision]=[...(marks[it.decision]||[]),{workId:record.id,index,summary:doc.summary,url:doc.artifacts[0]?.url||'',by:uid,at:now}].slice(-20);});
    tx.set(record,doc);
    tx.update(ref,{mapImplemented:marks,workRevision:(project.workRevision||0)+1,updatedAt:now,...logged(project,uid,now,{type:'work.submit',workId:record.id,summary:doc.summary.slice(0,120)})});
    return {workId:record.id,items:items.map((it,i)=>({index:i,...it}))};
  });
}

// The team's choice on one proposal, in the service. adopt applies it to the map (new node, rewrite or rebuttal); discuss
// opens a follow-up on the decision for the next meeting; exclude closes it. The decision before a rewrite stays in the map log.
export async function workAction(action,input,{db,uid}){
  const ref=db.doc(`tmgo_projects/${typeof input?.projectId==='string'&&/^[a-f\d]{32}$/.test(input.projectId)?input.projectId:error('invalid-argument','프로젝트를 확인해 주세요.')}`);
  if(action==='mcp.tokens'){
    const project=(await ref.get()).data();joined(project,uid);
    if(input.op==='create'){
      if(!str(input.label,40))error('invalid-argument','연결 이름(40자 이내)을 적어 주세요.');
      const mine=Object.values(project.mcpTokens||{}).filter(t=>t.uid===uid);if(mine.length>=5)error('resource-exhausted','연결은 한 사람당 5개까지예요.');
      const token='tmgo_'+randomBytes(24).toString('hex'),h=hash(token),id=h.slice(0,12),now=Date.now();
      await db.doc(`tmgo_mcp_tokens/${h}`).set({uid,projectId:ref.id,write:input.write!==false,label:input.label.trim(),createdAt:now});
      await ref.update({[`mcpTokens.${id}`]:{uid,label:input.label.trim(),write:input.write!==false,createdAt:now,hash:h}});
      return {token,id};
    }
    // A person's own connection (u:{grant}) lives in their private registry; cutting it ends it everywhere.
    if(input.op==='revoke'&&typeof input.id==='string'&&input.id.startsWith('u:')){const grant=input.id.slice(2),t=project.mcpTokens?.[input.id],owner=t?.uid||uid;
      if(owner!==uid&&project.ownerId!==uid)error('invalid-argument','연결을 찾지 못했어요.');
      const pref=db.doc(`tmgo_private/${owner}`),e=((await pref.get()).data()?.mcpTokens||{})[grant];
      if(e?.hash){const r=(await db.doc(`tmgo_mcp_tokens/${e.hash}`).get()).data();await db.doc(`tmgo_mcp_tokens/${e.hash}`).delete();if(r?.access)await db.doc(`tmgo_mcp_tokens/${r.access}`).delete();}
      const {FieldValue}=await import('firebase-admin/firestore');await pref.set({mcpTokens:{[grant]:FieldValue.delete()}},{merge:true});
      if(t){const rest={...project.mcpTokens};delete rest[input.id];await ref.update({mcpTokens:rest});}return {ok:true};}
    if(input.op==='revoke'){const t=project.mcpTokens?.[input.id];if(!t||t.uid!==uid&&project.ownerId!==uid)error('invalid-argument','연결을 찾지 못했어요.');
      await db.doc(`tmgo_mcp_tokens/${t.hash}`).delete();const rest={...project.mcpTokens};delete rest[input.id];await ref.update({mcpTokens:rest});return {ok:true};}
    error('invalid-argument','연결 동작을 확인해 주세요.');
  }
  if(action==='work.decide'){
    if(typeof input.workId!=='string'||!/^[a-f\d]{24}$/.test(input.workId)||!Number.isSafeInteger(input.index)||!['adopt','exclude','discuss'].includes(input.choice))error('invalid-argument','작업 제안을 확인해 주세요.');
    const wref=ref.collection('workRecords').doc(input.workId);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);const work=(await tx.get(wref)).data(),it=work?.items?.[input.index];
      if(!it||it.status!=='open')error('failed-precondition','이미 정했거나 없는 제안이에요.');
      const now=Date.now(),current=decisions(project),target=it.type==='claim'?current.find(d=>d.id===it.decision):null;
      if(it.type==='claim'&&!target)error('failed-precondition','이 제안이 가리키는 결정이 지금 맵에 없어요.');
      let update={},status='excluded';
      const discuss=question=>{const rebuttals={...project.mapRebuttals},plan=project.agendaPlan||{revision:0,choices:{}},choices={...plan.choices},nodeId=target?.id||it.solution;
        if(!nodeId)error('failed-precondition','논의를 열 결정이 없어요. 채택하거나 빼 주세요.');
        if(openRebuttals(rebuttals).length>=50)error('resource-exhausted','열린 재논의는 50개까지 둘 수 있어요.');
        const id='rb'+randomBytes(8).toString('hex');rebuttals[id]={nodeId,question:question.slice(0,500),outcome:'discuss',sources:[],by:uid,createdAt:now,updatedAt:now,work:input.workId};choices[`rebut:${id}`]='queued';
        return {mapRebuttals:rebuttals,agendaPlan:{...plan,revision:plan.revision+1,choices}};};
      if(input.choice==='discuss'||input.choice==='adopt'&&it.relation==='questions'){
        update=discuss(it.relation==='questions'?it.text:`AI 작업 제안: ${it.text}`);status='discussing';
      }else if(input.choice==='adopt'){
        if(target&&activeTarget(project,target.id))error('failed-precondition','진행 중인 회의의 결정은 회의에서 정해 주세요.');
        const mapRevision=(project.mapRevision||0)+1;
        if(it.type==='new'||it.relation==='refines'){
          const id='added:'+randomBytes(12).toString('hex'),role=it.type==='new'?it.kind:target.kind,from=it.type==='new'?(it.solution?[it.solution]:[]):[target.id];
          if(Object.keys(project.mapNodes||{}).length>=300)error('resource-exhausted','맵에 추가한 노드가 너무 많습니다.');
          update={mapNodes:{...project.mapNodes,[id]:{role,content:it.text,from,to:[],by:uid,createdAt:now,work:input.workId}},mapRevision,...logged(project,uid,now,{type:'node.add',mode:'work',after:[{id,label:role,content:it.text.slice(0,120)}]})};
        }else{
          const before=snapshot({id:target.id,label:target.kind,content:target.text});
          update={mapEdits:{...project.mapEdits,[target.id]:{...project.mapEdits?.[target.id],content:it.text,by:uid,updatedAt:now,work:input.workId}},mapRevision,...logged(project,uid,now,{type:'node.edit',before,after:{id:target.id,label:target.kind,content:it.text.slice(0,120)},work:input.workId})};
        }
        status='adopted';
      }
      const items=work.items.map((x,i)=>i===input.index?{...x,status,decidedBy:uid,decidedAt:now}:x);
      tx.update(wref,{items});tx.update(ref,{...update,workRevision:(project.workRevision||0)+1,updatedAt:now});
      return {status};
    });
  }
  error('invalid-argument','지원하지 않는 요청입니다.');
}

// A connection as people see it: never the hash. The team list lets everyone see who connected which AI (2026-11-20).
const connection=(id,t)=>({id,label:t.label,write:t.write,createdAt:t.createdAt,oauth:!!t.oauth,follow:!!t.follow,lastUsedAt:t.lastUsedAt||null});

// For projects.get: the latest work records, their conflicts and summary, and the caller's own connections (no secrets).
export async function workView(db,id,project,uid,own={}){
  const snap=await db.doc(`tmgo_projects/${id}`).collection('workRecords').orderBy('createdAt','desc').limit(40).get();
  // An AI audience question is settled in the 예상 질문 tab: added to the document, or dismissed there.
  const added=new Set((project.qa?.items||[]).map(i=>i.from)),dismissed=new Set(project.dismissedQuestions||[]);
  const records=snap.docs.map(d=>({id:d.id,...d.data()})).map(r=>({...r,items:(r.items||[]).map((it,i)=>it.type!=='audience'?it:{...it,status:added.has(`ai:${r.id}.${i}`)?'adopted':dismissed.has(`ai:${r.id}.${i}`)?'excluded':'open'})}));
  // A result whose basis decision changed since it was made is flagged for a second look (only that result).
  const titles=new Map(topics(project).map(c=>[c.id,c.title]));
  for(const r of records){r.stale=staleBasis(r,project);if(r.topic)r.topicTitle=titles.get(r.topic)||null;}
  return {revision:project.workRevision||0,records,conflicts:conflicts(records),summary:workSummary(records),me:Object.keys(own.mcpTokens||{}).length>0,tokens:Object.entries(project.mcpTokens||{}).filter(([,t])=>t.uid===uid).map(([tid,t])=>connection(tid,t)),team:[...Object.entries(project.mcpTokens||{}),...Object.entries(own.mcpTokens||{}).filter(([g])=>!project.mcpTokens?.['u:'+g]).map(([g,t])=>['u:'+g,{...t,uid}])].map(([tid,t])=>({...connection(tid,t),uid:t.uid})).sort((a,b)=>(b.lastUsedAt||0)-(a.lastUsedAt||0)||b.createdAt-a.createdAt),github:project.github?.connectedAt?{connectedAt:project.github.connectedAt}:null};
}
