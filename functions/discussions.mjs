import {randomBytes} from 'node:crypto';
import {DISCUSSION_SCHEMA,DISCUSSION_METHODS,OUTCOME_ROLES,isDiscussion,resultConnection,discussionGraph,discussionSources} from './discussion-results.mjs';
import {error,object,projectId,joined,projectGraph,mapState,meetingSize,hash,logged} from './workspace-common.mjs';
import {isReviewable,JUDGMENT_STATUS} from './project-schema.mjs';
// 팀원 AI가 올린 결정 (D393, 한 사람 동의): shown at the end of a meeting so the meeting can settle them too.
const personalOf=graph=>graph.nodes.filter(n=>n.personal&&isReviewable(n)&&!['rejected','alternative'].includes(n.decision?.status));
export const DISCUSSION_ACTIONS=['discussions.start','discussions.result','discussions.finish','discussions.suggest'];
const idOK=id=>typeof id==='string'&&!['__proto__','prototype','constructor'].includes(id)&&/^[a-zA-Z0-9:_-]{1,100}$/.test(id);
const contentNode=(g,id)=>g.nodes.find(n=>n.id===id&&!n.temporary&&n.kind!=='memo');
function resultReason(value,old,sources,now){
 if(value===undefined)return old||null;if(value===null)return null;
 object(value,['key','text']);
 if(typeof value.text!=='string'||!value.text.trim()||value.text.length>4000||value.key!==null&&(typeof value.key!=='string'||!value.key||value.key.length>500))error('invalid-argument','이유를 확인해 주세요.');
 const text=value.text.trim();
 // Editing a result keeps its already confirmed source snapshot, even if that source was changed later.
 if(old&&text===old.text&&value.key===(old.source?.key||null))return old;
 if(value.key===null)return {text,source:null,recordedAt:now};
 const source=sources.find(s=>s.key===value.key);if(!source||source.text!==text)error('failed-precondition','참고한 내용이 바뀌었어요. 다시 골라 주세요.');
 return {text,source:{key:source.key,kind:source.kind,label:source.label,revision:source.revision},recordedAt:now};
}
export async function discussionAction(action,input,{db,uid,suggest,verdicts}){
 object(input,['projectId','meetingId','expectedRevision','mapRevision',...(action==='discussions.start'?['question','targetId','questionId','method']:action==='discussions.result'?['result','removeId']:action==='discussions.finish'?['closeQuestion','notesRevision','judgments']:[])]);
 const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
 if(action==='discussions.suggest'){
  const p=(await ref.get()).data();joined(p,uid);const m=p.openingMeeting;
  if(!isDiscussion(m)||m.phase!=='active'||m.id!==input.meetingId)error('failed-precondition','진행 중인 논의를 확인해 주세요.');
  if(!suggest)error('unavailable','직접 결과를 남기거나 잠시 뒤 다시 요청해 주세요.');
  const text=p.meetingNotes?.meetingId===m.id?p.meetingNotes.text:'';
  if(!text.trim())error('invalid-argument','먼저 함께 논의한 내용을 적어 주세요.');
  const graph=projectGraph(p),nodes=graph.nodes.filter(n=>!n.temporary).map(n=>({id:n.id,role:n.role,content:n.content.slice(0,2000)})).slice(0,80);
  let results;try{results=await suggest({text,question:m.question,nodes});}catch{error('unavailable','판단을 찾지 못했어요. 직접 쓸 수 있어요.');}
  // 처음 판정: the system's default for each one; without it, what the extraction said (discussion-verdicts.mjs).
  const personal=personalOf(graph).slice(0,10).map(n=>({id:n.id,role:n.role,content:n.content.slice(0,2000)}));
  let picked={candidates:results.map(r=>r.kind==='update'?'update':'add'),personal:{}},judged=false;
  if(verdicts&&(results.length||personal.length))try{picked=await verdicts({notes:text,candidates:results,personal,nodes});judged=true;}catch{}
  results=results.map((r,i)=>({...r,verdict:picked.candidates[i]||'add'}));
  const current=(await ref.get()).data();joined(current,uid);
  if(current.openingMeeting?.id!==m.id||current.openingMeeting.phase!=='active'||current.meetingNotes?.revision!==p.meetingNotes?.revision)error('failed-precondition','논의 문서가 바뀌었어요. 다시 정리해 주세요.');
  return {suggestions:results,personal:Object.fromEntries(personal.map(n=>[n.id,picked.personal[n.id]||null])),judged,notesRevision:p.meetingNotes.revision};
 }
 if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','논의 버전을 확인해 주세요.');
 return db.runTransaction(async tx=>{
  const p=(await tx.get(ref)).data();joined(p,uid);const old=p.openingMeeting,now=Date.now(),graph=projectGraph(p);
  if(action==='discussions.finish'&&isDiscussion(old)&&old.phase==='completed'&&old.id===input.meetingId&&old.revision===input.expectedRevision+1)return {meeting:old,map:mapState(p)};
  if((old?.revision||0)!==input.expectedRevision)error('failed-precondition','팀의 논의가 바뀌었어요. 최신 내용을 확인해 주세요.');
  if(action==='discussions.start'){
   if(['active','preparing'].includes(old?.phase))error('failed-precondition','진행하던 회의를 먼저 마쳐 주세요.');
   if(input.mapRevision!==(p.mapRevision||0))error('failed-precondition','아이디어 맵이 바뀌었어요. 다시 확인해 주세요.');
   if(typeof input.question!=='string'||!input.question.trim()||input.question.length>500||!Object.hasOwn(DISCUSSION_METHODS,input.method))error('invalid-argument','함께 다룰 질문과 진행 방식을 확인해 주세요.');
   if(input.targetId&&!contentNode(graph,input.targetId))error('invalid-argument','관련 판단을 확인해 주세요.');
   if(input.questionId&&p.mapQuestions?.[input.questionId]?.status!=='open')error('failed-precondition','아직 열린 질문을 골라 주세요.');
   const meeting={schema:DISCUSSION_SCHEMA,id:randomBytes(12).toString('hex'),revision:(old?.revision||0)+1,phase:'active',question:input.question.trim(),method:input.method,targetId:input.targetId||null,questionId:input.questionId||null,candidates:[],decisions:{},requirements:{items:{}},results:{},startedAt:now,startedBy:uid};
   const update={openingMeeting:meeting,meetingNotes:{meetingId:meeting.id,revision:0,text:''},updatedAt:now};meetingSize(p,update);tx.update(ref,update);return {meeting,notes:update.meetingNotes};
  }
  if(!isDiscussion(old)||old.id!==input.meetingId||old.phase!=='active')error('failed-precondition','진행 중인 논의를 확인해 주세요.');
  const meeting={...old,revision:old.revision+1};
  if(action==='discussions.result'){
   const results={...old.results};
   if(input.removeId!==undefined){if(!Object.hasOwn(results,input.removeId)||input.result!==undefined)error('invalid-argument','지울 결과를 확인해 주세요.');delete results[input.removeId];}
   else{
    const r=input.result;object(r,['id','kind','text','role','targetId','quote','reason']);
    if(!idOK(r.id)||!['add','update','question'].includes(r.kind)||typeof r.text!=='string'||!r.text.trim()||r.text.length>4000||typeof r.quote!=='string'||r.quote.length>4000)error('invalid-argument','남길 결과를 확인해 주세요.');
    const text=p.meetingNotes?.meetingId===old.id?p.meetingNotes.text:'';
    if(r.quote&&!text.includes(r.quote))error('failed-precondition','출처 문서가 바뀌었어요. 인용한 내용을 다시 확인해 주세요.');
    const target=r.targetId?contentNode(r.kind==='question'?discussionGraph(old,graph):graph,r.targetId):null;
    if(r.targetId&&!target||r.kind==='update'&&!target)error('invalid-argument','관련된 기존 판단을 골라 주세요.');
    if(r.kind==='add'&&!OUTCOME_ROLES.some(x=>x.id===r.role))error('invalid-argument','판단의 종류를 골라 주세요.');
    const nodeId='node:'+hash(old.id+':'+r.id).slice(0,24),connection=r.kind==='add'&&target?resultConnection(graph,r.role,target.id,nodeId):null;
    if(r.kind==='add'&&target&&!connection)error('invalid-argument','이 종류와 직접 이어질 수 있는 판단을 골라 주세요.');
    if(!results[r.id]&&Object.keys(results).length>=30)error('resource-exhausted','결과는 30개까지 담을 수 있어요.');
    const reason=resultReason(r.reason,results[r.id]?.reason,discussionSources(graph,{notes:text,notesRevision:p.meetingNotes?.revision||0,board:p.board,mapRevision:p.mapRevision||0}),now);
    results[r.id]={id:r.id,kind:r.kind,text:r.text.trim(),quote:r.quote,nodeId,...(r.kind==='add'?{role:r.role}:{}),targetId:target?.id||null,...(target?{baseContent:target.content}:{}),...(connection?{connection}:{}),...(reason?{reason}:{}),by:uid,updatedAt:now};
   }
   meeting.results=results;const update={openingMeeting:meeting,updatedAt:now};meetingSize(p,update);tx.update(ref,update);return {meeting};
  }
  if(input.mapRevision!==(p.mapRevision||0)||input.notesRevision!==(p.meetingNotes?.revision||0))error('failed-precondition','맵이나 논의 문서가 바뀌었어요. 최신 내용을 확인한 뒤 마쳐 주세요.');
  if(input.closeQuestion!==undefined&&typeof input.closeQuestion!=='boolean')error('invalid-argument','질문 확인 상태를 확인해 주세요.');
  const judgments=input.judgments===undefined?{}:input.judgments;
  if(!judgments||typeof judgments!=='object'||Array.isArray(judgments)||Object.keys(judgments).length>40)error('invalid-argument','팀원 AI 판단의 상태를 확인해 주세요.');
  const personalIds=new Set(personalOf(graph).map(n=>n.id));
  for(const [id,status] of Object.entries(judgments))if(!personalIds.has(id)||!Object.hasOwn(JUDGMENT_STATUS,status))error('failed-precondition','팀원 AI 판단이 바뀌었어요. 최신 내용을 확인해 주세요.');
  const nodes={...p.mapNodes},edits={...p.mapEdits},questions={...p.mapQuestions},changed=new Set();
  for(const r of Object.values(meeting.results)){
   const source={meetingId:meeting.id,resultId:r.id,question:meeting.question,quote:r.quote,...(r.reason?{reason:r.reason}:{})};
   if(r.quote&&!(p.meetingNotes?.text||'').includes(r.quote))error('failed-precondition','결과의 출처 문서가 바뀌었어요. 해당 결과를 다시 확인해 주세요.');
   const target=r.targetId?(contentNode(graph,r.targetId)||(r.kind==='question'?Object.values(meeting.results).find(x=>x.kind==='add'&&x.nodeId===r.targetId)&&{id:r.targetId,content:Object.values(meeting.results).find(x=>x.nodeId===r.targetId).text}:null)):null;
   if(r.targetId&&(!target||target.content!==r.baseContent))error('failed-precondition','결과와 연결된 판단이 바뀌었어요. 해당 결과를 다시 확인해 담아 주세요.');
   if(r.kind==='add'){
    const c=target?resultConnection(graph,r.role,target.id,r.nodeId):null;
    if(target&&!c)error('failed-precondition','이어질 관계가 바뀌었어요. 해당 결과를 다시 확인해 주세요.');
    nodes[r.nodeId]={role:r.role,content:r.text,from:c?.to===r.nodeId?[c.from]:[],to:c?.from===r.nodeId?[c.to]:[],by:uid,createdAt:now,meetingId:meeting.id,source};
   }else if(r.kind==='update'){
    if(changed.has(r.targetId))error('invalid-argument','같은 판단의 수정안은 하나만 남겨 주세요.');changed.add(r.targetId);
    edits[r.targetId]={...edits[r.targetId],content:r.text,by:uid,updatedAt:now,source};
   }else questions[r.nodeId]={id:r.nodeId,question:r.text,targetId:r.targetId,status:'open',meetingId:meeting.id,quote:r.quote,source};
  }
  if(meeting.questionId&&input.closeQuestion===true){if(!questions[meeting.questionId])error('failed-precondition','원래 질문을 다시 확인해 주세요.');questions[meeting.questionId]={...questions[meeting.questionId],status:'resolved',resolvedBy:meeting.id};}
  // 팀원 AI 결정: what the meeting chose becomes the team's, as map.judgment does (workspace.mjs).
  const mapJudgments={...p.mapJudgments};const reviewedEdits={};
  for(const [id,status] of Object.entries(judgments)){mapJudgments[id]={status,by:uid,at:now,meetingId:meeting.id};reviewedEdits[id]={...edits[id],personal:false,review:{by:uid,at:now,choice:status,meetingId:meeting.id}};}
  Object.assign(edits,reviewedEdits);meeting.judgments=judgments;
  meeting.document=p.meetingNotes?.text||'';meeting.completedAt=now;meeting.phase='completed';
  meeting.resultGraph=JSON.parse(JSON.stringify(discussionGraph(meeting,graph)));
  const changedMap=Object.keys(meeting.results).length>0||Object.keys(judgments).length>0||!!(meeting.questionId&&input.closeQuestion),update={mapNodes:nodes,mapEdits:edits,mapQuestions:questions,mapJudgments,mapRevision:(p.mapRevision||0)+(changedMap?1:0),openingMeeting:meeting,openingMeetings:{...p.openingMeetings,[meeting.id]:meeting},updatedAt:now,...logged(p,uid,now,{type:'discussion.finish',meetingId:meeting.id,before:[],after:Object.values(meeting.results).map(r=>({id:r.nodeId,label:r.role||r.kind,content:r.text}))})};
  meetingSize(p,update);tx.update(ref,update);return {meeting,map:mapState({...p,...update})};
 });
}
