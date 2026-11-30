import {documentSources,meetingDocuments} from './meeting-documents.mjs';
import {randomBytes} from 'node:crypto';
import {DISCUSSION_SCHEMA,DISCUSSION_METHODS,OUTCOME_ROLES,isDiscussion,resultConnection,discussionGraph,discussionSources} from './discussion-results.mjs';
import {error,object,projectId,joined,projectGraph,mapState,meetingSize,hash,logged,blockInput} from './workspace-common.mjs';
import {isReviewable,JUDGMENT_STATUS,IMPLEMENTATION_ROLES} from './project-schema.mjs';
import {materialUrl} from './preparation-graph.mjs';
// 팀원 AI가 올린 판단 (D393, 한 사람 동의): shown at the end of a meeting so the meeting can settle them too.
const personalOf=graph=>graph.nodes.filter(n=>n.personal&&isReviewable(n)&&!['rejected','alternative'].includes(n.decision?.status));
export const DISCUSSION_ACTIONS=['discussions.start','discussions.result','discussions.finish','discussions.suggest','discussions.cancel'];
const idOK=id=>typeof id==='string'&&!['__proto__','prototype','constructor'].includes(id)&&/^[a-zA-Z0-9:_-]{1,100}$/.test(id);
const contentNode=(g,id)=>g.nodes.find(n=>n.id===id&&!n.temporary&&n.kind!=='memo');
const MAX_RESULTS=30;
// 관련 자료 링크 (2026-11-28, user: "논의마다 아이디어 맵에 있는 거에 첨부할 수 있게", "회의록에서 링크나 그런 것도 뽑아서 붙여주면"):
// a result carries up to 5 links (from the document or added by hand); at finish each becomes a 관련 자료 node on its decision.
const MAX_LINKS=5;
// 관련 자료 (2026-11-28, user: "관련 자료 추가는 이전에 이미지도 되고 막 이것저것 되었던 거 같은데"): the same material pages as the
// idea map's (text and link, image, file, quote blocks). Files must be this project's uploads.
function resultMaterials(list,pid){
 if(list===undefined)return [];
 if(!Array.isArray(list)||list.length>MAX_LINKS)error('invalid-argument','관련 자료는 결정마다 5개까지 붙일 수 있어요.');
 return list.map(m=>{object(m,['text','blocks']);if(typeof m.text!=='string'||m.text.length>2000||!Array.isArray(m.blocks)||m.blocks.length>10)error('invalid-argument','자료 내용을 확인해 주세요.');
  const page={text:m.text,blocks:m.blocks.map(blockInput)};if(!page.text.trim()&&!page.blocks.length)error('invalid-argument','자료를 넣어 주세요.');
  for(const bl of page.blocks)if(bl.file&&!String(bl.file.path||'').startsWith(`projects/${pid}/files/`))error('permission-denied','이 프로젝트에 올린 파일만 붙일 수 있어요.');
  return page;});
}
function resultLinks(list){
 if(list===undefined)return [];
 if(!Array.isArray(list)||list.length>MAX_LINKS)error('invalid-argument','링크는 결정마다 5개까지 붙일 수 있어요.');
 return list.map(l=>{object(l,['url','text']);const url=materialUrl(l.url);if(!url||l.url.length>2000)error('invalid-argument','링크 주소는 http:// 또는 https://로 시작해야 해요.');
  if(l.text!==undefined&&(typeof l.text!=='string'||l.text.length>500))error('invalid-argument','링크 설명은 500자까지 적을 수 있어요.');return {url:l.url,...(l.text?.trim()?{text:l.text.trim()}:{})};});
}
// 채택 / 제외 / 검토 필요 (2026-11-28, user: "그냥 아이디어 탭과 똑같이", "제외한다는 판단이잖아"): every result keeps the idea map's
// state on the server, so a 제외 is the team's too. 제외 never reaches the map; 검토 필요 does, as a judgment still to review.
const statusOf=r=>r.status||'confirmed';
// 구현 판단은 해결법에 딸려 온다 (2026-11-28, user: "기능같은 건 어느 해결법에 연결되는지 알아야"): an implementation judgment that
// reaches the map needs a link; with a single 해결법 on the map the system takes it.
const needsSolution=r=>r.kind==='add'&&IMPLEMENTATION_ROLES.includes(r.role)&&statusOf(r)!=='excluded';
function onlySolution(graph,role,nodeId){
 const solutions=graph.nodes.filter(n=>n.role==='solution'&&!n.temporary&&n.content?.trim());
 return solutions.length===1&&resultConnection(graph,role,solutions[0].id,nodeId)?solutions[0]:null;
}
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
// One result as stored: checked against the map and the meeting document of this moment.
// A new judgment may hang under another result of this meeting (a 기능 under the 해결법 decided in the same meeting).
const scopeWithout=(meeting,graph,id)=>discussionGraph({...meeting,results:Object.fromEntries(Object.entries(meeting.results||{}).filter(([k])=>k!==id))},graph);
function storedResult(r,{old,graph,sources,now,uid,existing,pid=''}){
 const scope=r.kind==='update'?graph:scopeWithout(old,graph,r.id);
 const target=r.targetId?contentNode(scope,r.targetId):null;
 if(r.targetId&&!target||r.kind==='update'&&!target)error('invalid-argument','관련된 기존 결정을 골라 주세요.');
 if(r.kind==='add'&&!OUTCOME_ROLES.some(x=>x.id===r.role))error('invalid-argument','결정의 종류를 골라 주세요.');
 const nodeId='node:'+hash(old.id+':'+r.id).slice(0,24),connection=r.kind==='add'&&target?resultConnection(scope,r.role,target.id,nodeId):null;
 if(r.kind==='add'&&target&&!connection)error('invalid-argument','이 종류와 직접 이어질 수 있는 결정을 골라 주세요.');
 const reason=resultReason(r.reason,existing?.reason,sources,now);
 const links=resultLinks(r.links??existing?.links),materials=r.materials!==undefined?resultMaterials(r.materials,pid):existing?.materials||[];
 return {id:r.id,kind:r.kind,...(links.length?{links}:{}),...(materials.length?{materials}:{}),text:r.text.trim(),quote:r.quote||'',nodeId,status:r.status||existing?.status||'confirmed',...(r.kind==='add'?{role:r.role}:{}),targetId:target?.id||null,...(target?{baseContent:target.content}:{}),...(connection?{connection}:{}),...(reason?{reason}:{}),by:uid,updatedAt:now};
}
export async function discussionAction(action,input,{db,uid,suggest,verdicts}){
 object(input,['projectId','meetingId','expectedRevision',...(action==='discussions.cancel'?[]:['mapRevision']),...(action==='discussions.start'?['question','targetId','questionId','method']:action==='discussions.result'?['result','removeId','judgment']:action==='discussions.finish'?['closeQuestion','notesRevision']:[])]);
 const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
 // 판단 정리 (2026-11-28, user: "회의 문서에서 판단 찾기라는 어색한 말보단 더 좋은 방법이"): the page asks for it by itself once
 // the document rests; the server writes what it found straight into the meeting's results, once per document revision.
 if(action==='discussions.suggest'){
  const p=(await ref.get()).data();joined(p,uid);const m=p.openingMeeting;
  if(!isDiscussion(m)||m.phase!=='active'||m.id!==input.meetingId)error('failed-precondition','진행 중인 논의를 확인해 주세요.');
  const text=p.meetingNotes?.meetingId===m.id?p.meetingNotes.text:'',revision=p.meetingNotes?.revision||0;
  if(!text.trim()||m.extracted?.notesRevision===revision)return {meeting:m};
  if(!suggest)error('unavailable','결정을 정리하지 못했어요. 직접 쓸 수 있어요.');
  const graph=projectGraph(p),nodes=graph.nodes.filter(n=>!n.temporary).map(n=>({id:n.id,role:n.role,content:n.content.slice(0,2000)})).slice(0,80);
  let found;try{found=await suggest({text,question:m.question,nodes,project:p});}catch{error('unavailable','결정을 정리하지 못했어요. 직접 쓸 수 있어요.');}
  // 처음 판정 (discussion-verdicts.mjs): the system's state for each; without it, 검토 필요.
  const personal=personalOf(graph).slice(0,10).map(n=>({id:n.id,role:n.role,content:n.content.slice(0,2000)}));
  let picked={candidates:found.map(r=>({status:'pending',kind:r.kind})),personal:{}};
  if(verdicts&&(found.length||personal.length))try{picked=await verdicts({notes:text,candidates:found,personal,nodes});}catch{}
  return db.runTransaction(async tx=>{
   const cur=(await tx.get(ref)).data();joined(cur,uid);const old=cur.openingMeeting,now=Date.now(),g=projectGraph(cur);
   if(old?.id!==m.id||old.phase!=='active'||(cur.meetingNotes?.revision||0)!==revision||old.extracted?.notesRevision===revision)return {meeting:old};
   if((cur.mapRevision||0)!==(p.mapRevision||0))error('failed-precondition','프로젝트 결정이 바뀌었어요. 다시 정리해 주세요.');
   const meeting=discussionCandidates(old,g,found,picked,now,uid,revision,cur.meetingNotes);
   const update={openingMeeting:meeting,updatedAt:now};meetingSize(cur,update);tx.update(ref,update);return {meeting};
  });
 }
 if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','논의 버전을 확인해 주세요.');
 return db.runTransaction(async tx=>{
  const p=(await tx.get(ref)).data();joined(p,uid);const old=p.openingMeeting,now=Date.now(),graph=projectGraph(p);
  if(action==='discussions.finish'&&isDiscussion(old)&&old.phase==='completed'&&old.id===input.meetingId&&old.revision===input.expectedRevision+1)return {meeting:old,map:mapState(p)};
  if(action==='discussions.cancel'&&isDiscussion(old)&&old.phase==='cancelled'&&old.id===input.meetingId&&old.revision===input.expectedRevision+1)return {meeting:old};
  // 블록 단위 합치기 (2026-11-28, user: "다른 두 사람이 동시에 뭔가 할 때 충돌할 일 없음?"): a result edit made against an older meeting
  // still applies when nobody touched that block (or that teammate judgment) since; only the same block written meanwhile is refused.
  const blockRev=()=>input.judgment!==undefined?old?.judgments?.[input.judgment?.nodeId]?.rev:input.removeId!==undefined?old?.results?.[input.removeId]?.rev:old?.results?.[input.result?.id]?.rev;
  const stale=(old?.revision||0)!==input.expectedRevision;
  if(stale&&action==='discussions.result'&&Number.isSafeInteger(input.expectedRevision)&&input.expectedRevision<(old?.revision||0)){
   // The block it hangs under counts too: a parent written after what this edit saw is a change it has not seen.
   const parent=input.result?.targetId?Object.values(old?.results||{}).find(x=>x.nodeId===input.result.targetId):null;
   if((blockRev()||0)>input.expectedRevision||(parent?.rev||0)>input.expectedRevision||input.removeId!==undefined&&!old?.results?.[input.removeId])error('failed-precondition','다른 팀원이 이 결정을 먼저 고쳤어요. 최신 내용을 확인해 주세요.');
  }else if(stale)error('failed-precondition','팀의 논의가 바뀌었어요. 최신 내용을 확인해 주세요.');
  if(action==='discussions.start'){
   if(old?.phase==='active')error('failed-precondition','진행하던 회의를 먼저 마쳐 주세요.');
   if(input.mapRevision!==(p.mapRevision||0))error('failed-precondition','아이디어 맵이 바뀌었어요. 다시 확인해 주세요.');
   if(typeof input.question!=='string'||!input.question.trim()||input.question.length>500||!Object.hasOwn(DISCUSSION_METHODS,input.method))error('invalid-argument','함께 다룰 질문과 진행 방식을 확인해 주세요.');
   if(input.targetId&&!contentNode(graph,input.targetId))error('invalid-argument','관련 결정을 확인해 주세요.');
   if(input.questionId&&p.mapQuestions?.[input.questionId]?.status!=='open')error('failed-precondition','아직 열린 질문을 골라 주세요.');
   const meeting={schema:DISCUSSION_SCHEMA,id:randomBytes(12).toString('hex'),revision:(old?.revision||0)+1,phase:'active',question:input.question.trim(),method:input.method,targetId:input.targetId||null,questionId:input.questionId||null,candidates:[],decisions:{},requirements:{items:{}},results:{},judgments:{},startedAt:now,startedBy:uid};
   const update={openingMeeting:meeting,meetingNotes:{meetingId:meeting.id,revision:0,text:''},updatedAt:now};meetingSize(p,update);tx.update(ref,update);return {meeting,notes:update.meetingNotes};
  }
  if(!isDiscussion(old)||old.id!==input.meetingId||old.phase!=='active')error('failed-precondition','진행 중인 논의를 확인해 주세요.');
  if(action==='discussions.cancel'){
   const cancelled={...old,phase:'cancelled',revision:old.revision+1,cancelledAt:now,cancelledBy:uid};
   tx.update(ref,{openingMeeting:cancelled,meetingNotes:null,updatedAt:now});return {meeting:cancelled};
  }
  const meeting={...old,revision:old.revision+1};
  if(action==='discussions.result'){
   const results={...old.results};
   if(input.judgment!==undefined){
    // 팀원 AI 판단의 상태: kept with the meeting so everyone sees it, applied when the meeting ends.
    object(input.judgment,['nodeId','status']);const {nodeId,status}=input.judgment;
    if(input.result!==undefined||input.removeId!==undefined||!personalOf(graph).some(n=>n.id===nodeId)||!Object.hasOwn(JUDGMENT_STATUS,status))error('failed-precondition','팀원 AI 결정이 바뀌었어요. 최신 내용을 확인해 주세요.');
    meeting.judgments={...old.judgments,[nodeId]:{status,by:uid,at:now,rev:meeting.revision}};
   }else if(input.removeId!==undefined){if(!Object.hasOwn(results,input.removeId)||input.result!==undefined)error('invalid-argument','지울 결과를 확인해 주세요.');delete results[input.removeId];}
   else{
    const r=input.result;object(r,['id','kind','text','role','targetId','quote','reason','status','links','materials','documentId']);
    if(!idOK(r.id)||!['add','update','question'].includes(r.kind)||typeof r.text!=='string'||!r.text.trim()||r.text.length>4000||typeof r.quote!=='string'||r.quote.length>4000||r.status!==undefined&&!Object.hasOwn(JUDGMENT_STATUS,r.status))error('invalid-argument','남길 결과를 확인해 주세요.');
    const text=p.meetingNotes?.meetingId===old.id?p.meetingNotes.text:'';
    if(r.quote&&!text.includes(r.quote))error('failed-precondition','출처 문서가 바뀌었어요. 인용한 내용을 다시 확인해 주세요.');
    if(!results[r.id]&&Object.keys(results).length>=MAX_RESULTS)error('resource-exhausted','결과는 30개까지 담을 수 있어요.');
    results[r.id]=storedResult(r,{old,graph,pid:projectId(input.projectId),sources:discussionSources(graph,{notes:text,notesRevision:p.meetingNotes?.revision||0,board:p.board,mapRevision:p.mapRevision||0}),now,uid,existing:results[r.id]});results[r.id].sources=documentSources(p.meetingNotes,r.quote).filter(d=>!r.documentId||d.id===r.documentId);results[r.id].rev=meeting.revision;
    // Children follow the parent's text while both are drafts in this meeting; published-context snapshots stay unchanged.
    const before=old.results?.[r.id],after=results[r.id];
    if(before?.kind==='add'&&after.kind==='add'&&before.text!==after.text)for(const [key,child] of Object.entries(results)){
     if(child.targetId===after.nodeId&&child.baseContent===before.text)results[key]={...child,baseContent:after.text};
    }
   }
   meeting.results=results;const update={openingMeeting:meeting,updatedAt:now};meetingSize(p,update);tx.update(ref,update);return {meeting};
  }
  if(input.mapRevision!==(p.mapRevision||0)||input.notesRevision!==(p.meetingNotes?.revision||0))error('failed-precondition','맵이나 논의 문서가 바뀌었어요. 최신 내용을 확인한 뒤 마쳐 주세요.');
  if(meeting.extracted&&meeting.extracted.notesRevision!==(p.meetingNotes?.revision||0))error('failed-precondition','정리한 뒤 문서가 바뀌었어요. 내용을 다시 정리해 주세요.');
  if(input.closeQuestion!==undefined&&typeof input.closeQuestion!=='boolean')error('invalid-argument','질문 확인 상태를 확인해 주세요.');
  if(Object.values(meeting.results).some(r=>needsSolution(r)&&!r.targetId))error('failed-precondition','구현 결정을 연결할 결정을 골라 주세요.');
  const nodes={...p.mapNodes},edits={...p.mapEdits},questions={...p.mapQuestions},mapJudgments={...p.mapJudgments},changed=new Set();
  for(const r of Object.values(meeting.results)){
   const status=statusOf(r);if(status==='excluded')continue;
   const source={meetingId:meeting.id,resultId:r.id,question:meeting.question,quote:r.quote,...(r.reason?{reason:r.reason}:{}),...(r.sources?.length?{documents:r.sources}:{})};
   if(r.quote&&!(p.meetingNotes?.text||'').includes(r.quote))error('failed-precondition','결과의 출처 문서가 바뀌었어요. 해당 결과를 다시 확인해 주세요.');
   const host=r.targetId&&r.kind!=='update'?Object.values(meeting.results).find(x=>x.kind==='add'&&x.nodeId===r.targetId):null;
   if(host&&statusOf(host)==='excluded')error('failed-precondition','이어진 결정을 제외했어요. 잇는 결정을 다시 골라 주세요.');
   const target=r.targetId?(contentNode(graph,r.targetId)||(host?{id:r.targetId,content:host.text}:null)):null;
   if(r.targetId&&(!target||target.content!==r.baseContent))error('failed-precondition','결과와 연결된 결정이 바뀌었어요. 해당 결과를 다시 확인해 담아 주세요.');
   if(r.kind==='add'){
    const c=target?resultConnection(scopeWithout(meeting,graph,r.id),r.role,target.id,r.nodeId):null;
    if(target&&!c)error('failed-precondition','이어질 관계가 바뀌었어요. 해당 결과를 다시 확인해 주세요.');
    nodes[r.nodeId]={role:r.role,content:r.text,from:c?.to===r.nodeId?[c.from]:[],to:c?.from===r.nodeId?[c.to]:[],by:uid,createdAt:now,meetingId:meeting.id,source};
    if(status==='pending')mapJudgments[r.nodeId]={status:'pending',by:uid,at:now,meetingId:meeting.id};
   }else if(r.kind==='update'&&status==='confirmed'){
    if(changed.has(r.targetId))error('invalid-argument','같은 결정의 수정안은 하나만 남겨 주세요.');changed.add(r.targetId);
    edits[r.targetId]={...edits[r.targetId],content:r.text,by:uid,updatedAt:now,source};
   }else questions[r.nodeId]={id:r.nodeId,question:r.text,targetId:r.targetId,status:'open',meetingId:meeting.id,quote:r.quote,source,...(r.kind==='update'?{proposal:true}:{})};
  }
  for(const r of Object.values(meeting.results)){
   if(statusOf(r)==='excluded'||!r.links?.length&&!r.materials?.length)continue;const on=r.kind==='add'?r.nodeId:r.kind==='update'&&statusOf(r)==='confirmed'?r.targetId:null;if(!on)continue;
   for(const l of r.links||[]){const id='added:'+hash(meeting.id+':'+r.id+':'+l.url).slice(0,24),material={text:l.text||'',blocks:[{kind:'link',url:l.url}]};
    nodes[id]={role:'evidence',content:l.text||l.url,material,from:[],to:[on],by:uid,createdAt:now,meetingId:meeting.id};}
   (r.materials||[]).forEach((material,i)=>{const id='added:'+hash(meeting.id+':'+r.id+':m'+i).slice(0,24),content=material.text||material.blocks.map(b=>b.file?.name||b.url||b.quote||'').join('\n');
    nodes[id]={role:'evidence',content,material,from:[],to:[on],by:uid,createdAt:now,meetingId:meeting.id};});
  }
  if(meeting.questionId&&input.closeQuestion===true){if(!questions[meeting.questionId])error('failed-precondition','원래 질문을 다시 확인해 주세요.');questions[meeting.questionId]={...questions[meeting.questionId],status:'resolved',resolvedBy:meeting.id};}
  // 팀원 AI 판단: what the meeting chose becomes the team's, as map.judgment does (workspace.mjs). Others stay as they were.
  const personalIds=new Set(personalOf(graph).map(n=>n.id)),judged=Object.entries(meeting.judgments||{}).filter(([id,j])=>personalIds.has(id)&&Object.hasOwn(JUDGMENT_STATUS,j?.status));
  for(const [id,j] of judged){mapJudgments[id]={status:j.status,by:uid,at:now,meetingId:meeting.id};edits[id]={...edits[id],personal:false,review:{by:uid,at:now,choice:j.status,meetingId:meeting.id}};}
  if(p.meetingNotes?.removedDocuments?.length)meeting.removedDocuments=p.meetingNotes.removedDocuments;meeting.documents=meetingDocuments(p.meetingNotes);meeting.document=p.meetingNotes?.text||'';meeting.completedAt=now;meeting.phase='completed';
  meeting.resultGraph=JSON.parse(JSON.stringify(discussionGraph(meeting,graph)));
  const applied=Object.values(meeting.results).filter(r=>statusOf(r)!=='excluded');
  const changedMap=applied.length>0||judged.length>0||!!(meeting.questionId&&input.closeQuestion),update={mapNodes:nodes,mapEdits:edits,mapQuestions:questions,mapJudgments,mapRevision:(p.mapRevision||0)+(changedMap?1:0),openingMeeting:meeting,openingMeetings:{...p.openingMeetings,[meeting.id]:meeting},updatedAt:now,...logged(p,uid,now,{type:'discussion.finish',meetingId:meeting.id,before:[],after:applied.map(r=>({id:r.nodeId,label:r.role||r.kind,content:r.text}))})};
  meetingSize(p,update);tx.update(ref,update);return {meeting,map:mapState({...p,...update})};
 });
}

export function discussionCandidates(old,g,found,picked,now,uid,revision,notes){
 const results={...old.results},seen=new Set([...Object.values(results).map(r=>r.text.trim()),...g.nodes.map(n=>String(n.content||'').trim())]);
   found.forEach((c,i)=>{
    if(seen.has(c.text.trim())||Object.keys(results).length>=MAX_RESULTS)return;seen.add(c.text.trim());
    const v=picked.candidates[i]||{status:'pending',kind:c.kind},kind=v.kind==='update'&&c.targetId?'update':c.kind==='update'&&!c.targetId?'add':v.kind;
    const id='auto:'+hash(old.id+':'+c.text).slice(0,20);
    // A 해결법 found in the same document (discussion-pipeline.mjs targetIndex): the node that result becomes, if it was kept.
    const sibling=Number.isInteger(c.targetIndex)&&found[c.targetIndex]?'auto:'+hash(old.id+':'+found[c.targetIndex].text).slice(0,20):null;
    const siblingNode=sibling&&results[sibling]?results[sibling].nodeId:null;
    let r={id,kind,text:c.text,...(Array.isArray(c.links)&&c.links.length?{links:c.links.slice(0,MAX_LINKS).map(url=>({url}))}:{}),role:kind==='add'?c.role:undefined,targetId:c.targetId||siblingNode||null,quote:c.quote,status:v.status,reason:c.reason?{key:null,text:c.reason}:null};
    if(kind==='add'&&!OUTCOME_ROLES.some(x=>x.id===r.role))return;
    const scope=discussionGraph({...old,results},g);
    if(kind==='add'&&r.targetId&&!resultConnection(scope,r.role,r.targetId))r.targetId=null;
    if(kind==='add'&&!r.targetId&&IMPLEMENTATION_ROLES.includes(r.role))r.targetId=onlySolution(scope,r.role,'draft:outcome')?.id||null;
    try{results[id]=storedResult(r,{old:{...old,results},graph:g,sources:[],now,uid:'system',existing:null});results[id].sources=documentSources(notes,c.quote);}catch{}
   });
   const judgments={...old.judgments};
   for(const [id,status] of Object.entries(picked.personal||{}))if(status&&!judgments[id])judgments[id]={status,by:'system',at:now};
   const meeting={...old,revision:old.revision+1,results,judgments,extracted:{notesRevision:revision,at:now}};
 return meeting;

}
