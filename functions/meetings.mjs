// Starting, preparing, reviewing, memoing and finishing a meeting. Every write checks membership, owner, round and revision.
import {randomBytes} from 'node:crypto';
import {answerKey,isSolutionTopology} from './project-types.mjs';
import {preparationGraph,cardTargets,meetingMappings,memoParents,linkOptions,suggestedLinks} from './preparation-graph.mjs';
import {error,hash,object,projectId,openingPhase,joined,projectAgendas,queuedPlan,meetingAnswers,projectScope,roundInput,currentQuestion,readyAnswers,belongsTo,meetingTargets,resourceCatalog,projectGraph,meetingSize,mapState} from './workspace-common.mjs';

export const MEETING_ACTIONS=['meetings.start','meetings.prepare','meetings.review','meetings.finish','meetings.memo'];
export async function meetingAction(action,input,{db,uid}){
 const starting=action==='meetings.start',preparing=action==='meetings.prepare',reviewing=action==='meetings.review',memoAction=action==='meetings.memo';
 object(input,['projectId','expectedRevision','roundId',...(starting?['answerRevisions','scopeRevision','accessRevision','skipUnprepared']:['meetingId']),...(reviewing?['nodeId','status','reason','note','text','remove','misplaced','links']:memoAction?['parentId','memoId','content']:[])]);
 if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','회의 버전을 확인해 주세요.');
 const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
 return db.runTransaction(async tx=>{
   const project=(await tx.get(ref)).data();joined(project,uid);
   roundInput(project,input);const previous=project.openingMeeting,now=Date.now();
   if(!reviewing&&project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 회의를 시작하거나 마칠 수 있습니다.');
   if((previous?.revision||0)!==input.expectedRevision)error('failed-precondition','회의 내용이 바뀌었습니다. 새로고침 후 다시 확인해 주세요.');
   if(starting){
     if(previous?.phase==='active'||openingPhase(project)!=='active')error('failed-precondition','준비 상태와 진행 중인 회의를 확인해 주세요.');
     const ready=readyAnswers(project);
     object(input.answerRevisions,[...project.memberIds,...meetingAnswers(project).filter(a=>a.shared||project.memberIds.includes(a.uid)).map(answerKey)]);
     if(!Number.isSafeInteger(input.scopeRevision)||!Number.isSafeInteger(input.accessRevision)||input.scopeRevision!==(project.openingRequirements?.revision||0)||input.accessRevision!==(project.accessRevision||0)||Object.keys(input.answerRevisions).length!==ready.length||ready.some(a=>input.answerRevisions[answerKey(a)]!==a.revision))error('failed-precondition','준비 내용이나 참여자가 바뀌었습니다. 새로고침 후 회의를 시작해 주세요.');
     if(!ready.length)error('failed-precondition','한 명 이상 준비를 마친 뒤 회의를 시작해 주세요.');
     // The owner may start with only the agendas that have a finished preparation (skipUnprepared); the rest keep their drafts for later.
     if(input.skipUnprepared!==true&&projectAgendas(project).some(agenda=>!ready.some(a=>a.agenda?.id===agenda.id)))error('failed-precondition','각 안건마다 한 개 이상의 준비를 마친 뒤 회의를 시작해 주세요.');
     const resumed=previous?.phase==='preparing'?previous:null,id=resumed?.id||randomBytes(12).toString('hex');
     const unchanged=new Set(),same=(a,b)=>a.content===b.content&&JSON.stringify({...a.preparation,stage:'ready'})===JSON.stringify({...b.preparation,stage:'ready'});
     const candidates=ready.map(a=>{const old=resumed?.candidates.find(c=>answerKey(c)===answerKey(a));if(old&&same(old,a))unchanged.add(old.id);return {id:old?.id||hash(`${id}:${answerKey(a)}`).slice(0,24),...a,...(project.openingRoundId?{roundId:project.openingRoundId,agenda:a.agenda||project.openingAgenda}:{})};});
     const changed=resumed?.candidates.filter(c=>!unchanged.has(c.id))||[],keep=id=>!resumed?.candidates.some(c=>belongsTo(c,id)&&!unchanged.has(c.id)),retain=entries=>Object.fromEntries(Object.entries(entries||{}).filter(([id])=>keep(id)));
     const meeting={...resumed,schema:'opening-meeting-v1',cardDecisions:true,topology:'supporting-importance-v1',id,revision:(resumed?.revision||0)+1,phase:'active',startedAt:resumed?.startedAt||now,startedBy:resumed?.startedBy||uid,question:currentQuestion(project),requirements:{revision:project.openingRequirements?.revision||0,items:projectScope(project)},candidates,contextMemos:Object.fromEntries(candidates.filter(c=>c.agenda?.targetId?.startsWith('memo:')).map(c=>[c.agenda.targetId,{parentId:null,content:c.agenda.source,createdBy:uid}])),memos:Object.fromEntries(Object.entries(resumed?.memos||{}).map(([id,memo])=>[id,memo.parentId&&!keep(memo.parentId)?{...memo,parentId:null,previousParentId:memo.parentId}:memo])),decisions:retain(resumed?.decisions),edits:retain(resumed?.edits),removals:retain(resumed?.removals),links:Object.fromEntries(Object.entries(resumed?.links||{}).filter(([id])=>unchanged.has(id))),notes:Object.fromEntries(Object.entries(resumed?.notes||{}).map(([id,notes])=>[id,retain(notes)])),...(changed.length?{superseded:[...(resumed.superseded||[]),{at:now,candidates:changed,decisions:resumed.decisions,edits:resumed.edits||{},removals:resumed.removals||{},notes:resumed.notes||{},memos:resumed.memos||{},links:resumed.links||{}}]}:{})};
     const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
   }
   if(!previous||previous.id!==input.meetingId||previous.phase!=='active')error('failed-precondition','진행 중인 회의를 확인해 주세요.');
   const meeting={...previous,revision:previous.revision+1};
   if(preparing){
     meeting.phase='preparing';
     const nextPlan=queuedPlan(project);
     const update={openingMeeting:meeting,agendaPlan:nextPlan,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting,plan:nextPlan};
   }
   if(memoAction){
     if(project.ownerId!==uid)error('permission-denied','진행자만 메모를 작성할 수 있습니다.');
     if(typeof input.content!=='string'||input.content.length>2000)error('invalid-argument','메모는 2,000자 이내로 적어 주세요.');
     let id=input.memoId,memo=id&&Object.hasOwn(previous.memos||{},id)?previous.memos[id]:null;
     if(id!==undefined&&(typeof id!=='string'||!/^memo:[a-f\d]{24}$/.test(id)||!memo))error('invalid-argument','메모를 확인해 주세요.');
     if(previous.removals?.[id])error('failed-precondition','이미 지운 메모예요.');
     if(!memo){
       const graph=preparationGraph({schema:'purpose-v1',mappings:previous.candidates,answers:[],requirements:previous.requirements},'problem-solving');
       const parent=graph.nodes.find(n=>n.id===input.parentId),parentMemo=Object.hasOwn(previous.memos||{},input.parentId)?previous.memos[input.parentId]:null,candidate=parent&&previous.candidates.find(c=>parent.id===`purpose:${c.id}`||parent.id.startsWith(`purpose:${c.id}:`)||parent.id.startsWith(`gap:purpose:${c.id}:`));
       if(!candidate&&!parentMemo)error('invalid-argument','메모를 연결할 노드를 확인해 주세요.');
       if(Object.keys(previous.memos||{}).length>=100)error('resource-exhausted','회의 메모는 최대 100개까지 만들 수 있습니다.');
       id='memo:'+randomBytes(12).toString('hex');memo={parentId:input.parentId,candidateId:candidate?.id||parentMemo.candidateId,createdBy:uid};
     }else if(input.parentId!==undefined){
       const graph=preparationGraph({schema:'purpose-v1',mappings:previous.candidates,answers:[],requirements:previous.requirements,edits:previous.edits,memos:previous.memos,removals:previous.removals},'problem-solving');
       if(input.parentId!==null&&!memoParents(graph,id).some(n=>n.id===input.parentId))error('invalid-argument','순환하지 않는 연결할 노드를 선택해 주세요.');
       const candidate=previous.candidates.find(c=>belongsTo(c,input.parentId||''));
       memo={...memo,parentId:input.parentId,candidateId:candidate?.id||previous.memos?.[input.parentId]?.candidateId||memo.candidateId};
     }
     meeting.memos={...previous.memos,[id]:{...memo,content:input.content,by:uid,updatedAt:now}};const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting,memoId:id};
   }
   if(reviewing){
     // Targets are judged nodes; empty slots can be filled (and judged once filled); past removals remain readable.
     const graph=preparationGraph({schema:'purpose-v1',mappings:previous.candidates,answers:[],requirements:previous.requirements},'problem-solving');
     const target=typeof input.nodeId==='string'&&previous.candidates.some(c=>meetingTargets(c).includes(input.nodeId)),slot=!target&&graph.nodes.some(n=>n.id===input.nodeId&&n.temporary&&previous.candidates.some(c=>belongsTo(c,n.id)));
     const memo=typeof input.nodeId==='string'&&Object.hasOwn(previous.memos||{},input.nodeId),filled=slot&&!!previous.edits?.[input.nodeId];
     if(!target&&!slot&&!memo)error('invalid-argument','회의에서 검토할 노드를 선택해 주세요.');
     if(previous.removals?.[input.nodeId])error('failed-precondition','이미 지운 노드예요.');
     // The facilitator can point an agenda answer at other (or several) existing nodes; the answer itself is unchanged.
     if(input.links!==undefined){
       if(project.ownerId!==uid)error('permission-denied','진행자만 연결 대상을 바꿀 수 있습니다.');
       const candidate=previous.candidates.find(c=>input.nodeId===`purpose:${c.id}`),shared=projectGraph(project),role=candidate?.preparation.spans[0]?.label;
       if(!candidate?.agenda||[input.status,input.text,input.note,input.remove,input.misplaced].some(v=>v!==undefined))error('invalid-argument','안건 답변을 골라 연결 대상을 바꿔 주세요.');
       const allowed=new Set([...linkOptions(shared,role).filter(n=>!belongsTo(candidate,n.id)).map(n=>n.id),...suggestedLinks(shared,candidate.agenda)]);
       if(!Array.isArray(input.links)||!input.links.length||input.links.length>5||new Set(input.links).size!==input.links.length||input.links.some(id=>!allowed.has(id)))error('invalid-argument','이 판단과 이어질 수 있는 노드를 골라 주세요.');
       meeting.links={...previous.links,[candidate.id]:[...input.links]};
       const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
     }
     if(input.misplaced!==undefined){
       if(project.ownerId!==uid)error('permission-denied','진행자만 함께 내린 판단을 기록할 수 있습니다.');
       error('failed-precondition','안 전체의 채택 또는 제외를 정해 주세요.');
     }
     if(input.remove!==undefined){
       if(project.ownerId!==uid)error('permission-denied','진행자만 회의를 관리할 수 있습니다.');
       error('failed-precondition','회의 중에는 노드를 지우지 않습니다. 안 전체의 채택 또는 제외를 정해 주세요.');
     }
     if(memo)error('invalid-argument','메모는 메모 기능으로 수정해 주세요.');
     if(input.text!==undefined){
       if(project.ownerId!==uid)error('permission-denied','진행자만 노드 내용을 수정할 수 있습니다.');
       if(typeof input.text!=='string'||!input.text.trim()||input.text.length>4000)error('invalid-argument','노드 내용은 1~4,000자로 적어 주세요.');
       if(target&&!graph.nodes.some(n=>n.id===input.nodeId&&!n.temporary))error('invalid-argument','수정할 내용이 있는 노드를 선택해 주세요.');
       meeting.edits={...previous.edits,[input.nodeId]:{...previous.edits?.[input.nodeId],content:input.text,by:uid,updatedAt:now,...(slot?{filled:true}:{})}};
     }
     if(slot&&!filled&&input.text===undefined)error('invalid-argument','빈 칸은 먼저 내용을 채워 주세요.');
     if(input.status!==undefined){
       if(project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 함께 내린 판단을 기록할 수 있습니다.');
       if(!['accepted','rejected'].includes(input.status)||typeof input.reason!=='string'||input.reason.length>2000)error('invalid-argument','채택 또는 제외와 판단 이유를 확인해 주세요.');
       const card=previous.cardDecisions&&previous.candidates.find(c=>isSolutionTopology(c.preparation.topology)&&cardTargets(c).some(n=>n.id===input.nodeId));
       if(card){
         const targets=cardTargets(card),selected=targets.find(n=>n.id===input.nodeId),techs=targets.filter(n=>n.role==='technology'),tech=selected.role==='technologyReason'?techs[selected.parent||0]:null;
         if(input.status==='accepted'&&tech&&previous.decisions[tech.id]?.status==='rejected')error('failed-precondition','사용 기술을 먼저 채택해 주세요.');
         meeting.decisions={...previous.decisions,[input.nodeId]:{status:input.status,reason:'',by:uid,updatedAt:now}};
         if(input.status==='rejected'&&selected.role==='technology')for(const child of targets.filter(n=>n.role==='technologyReason'&&(n.parent||0)===techs.indexOf(selected)))meeting.decisions[child.id]={status:'rejected',reason:'',by:uid,updatedAt:now};
       }else{
         const whole=previous.candidates.find(c=>input.nodeId===`purpose:${c.id}`);if(!whole)error('invalid-argument','안 전체에 대한 판단을 선택해 주세요.');
         const group=isSolutionTopology(whole.preparation.topology)?previous.candidates.filter(c=>isSolutionTopology(c.preparation.topology)&&c.agenda?.targetId===whole.agenda?.targetId):[whole];meeting.decisions={...previous.decisions};
         for(const candidate of group)for(const id of meetingTargets(candidate))meeting.decisions[id]={status:input.status,reason:input.reason,by:uid,updatedAt:now};
       }
     }else if(input.reason!==undefined)error('invalid-argument','판단과 함께 이유를 보내 주세요.');
     if(input.note!==undefined){
       if(typeof input.note!=='string'||input.note.length>2000)error('invalid-argument','의견은 2,000자 이내로 적어 주세요.');
       meeting.notes={...previous.notes,[uid]:{...previous.notes?.[uid],[input.nodeId]:{text:input.note,updatedAt:now}}};
     }
     if(input.status===undefined&&input.note===undefined&&input.text===undefined)error('invalid-argument','판단이나 의견을 남겨 주세요.');
     const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
   }
   const decisions={...meeting.decisions};
   for(const candidate of meeting.candidates){if(meeting.cardDecisions&&isSolutionTopology(candidate.preparation.topology)){if(cardTargets(candidate).some(n=>!['accepted','rejected'].includes(decisions[n.id]?.status)))error('failed-precondition','각 카드의 채택 또는 제외를 먼저 정해 주세요.');continue;}const root=`purpose:${candidate.id}`,decision=decisions[root];if(!['accepted','rejected'].includes(decision?.status))error('failed-precondition','각 안의 채택 또는 제외를 먼저 정해 주세요.');for(const id of meetingTargets(candidate))decisions[id]={...decision};}
   Object.assign(meeting,{phase:'completed',decisions,completedAt:now,completedBy:uid});
   // Rebuttal sessions: an adopted rewrite becomes the node's text, adopting none keeps it; either way the rebuttal is answered.
   const rebuttalChanges={},rebuttals={...project.mapRebuttals},edits={...project.mapEdits};
   for(const c of meeting.candidates.filter(c=>c.agenda?.rebuts)){
     const target=c.agenda.targetId,rid=c.agenda.rebuttalId??target,accepted=decisions[`purpose:${c.id}`]?.status==='accepted',open=rebuttals[rid];if(!open)continue;
     if(accepted&&rebuttalChanges[target])error('failed-precondition','반박 대응에서는 고친 안을 하나만 채택해 주세요.');
     const span=c.preparation.spans.find(s=>s.label===c.agenda.role),edited=Object.entries(meeting.edits||{}).find(([id,e])=>(id===`purpose:${c.id}`||id.startsWith(`purpose:${c.id}:`))&&e.content!==undefined)?.[1].content,text=(edited??(span?c.content.slice(span.start,span.end):'')).trim();
     if(accepted&&text){rebuttalChanges[target]=true;edits[target]={...edits[target],content:text,by:uid,updatedAt:now};}
     rebuttals[rid]={...open,outcome:accepted&&text?'revise':'keep',reason:decisions[`purpose:${c.id}`]?.reason||'',meetingId:meeting.id,by:uid,updatedAt:now};
   }
   // The record keeps the map as it stood around this meeting's inputs: map nodes and links that reach them (through other
   // map nodes and links), the earlier proposals those join, and the map edits and removals on all of these. Later map
   // changes then no longer alter how this record reads, and the rest of the map is not copied into it.
   const owns=(mid,id)=>id===`purpose:${mid}`||id.startsWith(`purpose:${mid}:`)||id.startsWith(`gap:purpose:${mid}:`),reach=new Set();
   for(const c of meeting.candidates){for(const span of c.preparation.spans)if(span.referenceId)reach.add(span.referenceId);reach.add(`purpose:${c.id}`);if(c.agenda?.targetId)reach.add(c.agenda.targetId);}
   const touches=id=>reach.has(id)||meeting.candidates.some(c=>owns(c.id,id));let size;
   do{size=reach.size;
     for(const l of Object.values(project.mapLinks||{}))if(touches(l.from)||touches(l.to)){reach.add(l.from);reach.add(l.to);}
     for(const [id,n] of Object.entries(project.mapNodes||{}))if(touches(id)||[...(n.from||[]),...(n.to||[])].some(touches))for(const x of [id,...(n.from||[]),...(n.to||[])])reach.add(x);
   }while(size!==reach.size);
   const context=Object.keys(project.openingSharedMappings||{}).filter(mid=>[...reach].some(id=>owns(mid,id))),kept=id=>touches(id)||context.some(mid=>owns(mid,id));
   const pick=entries=>Object.fromEntries(Object.entries(entries||{}).filter(([id])=>kept(id)));
   meeting.map={nodes:pick(project.mapNodes),edits:pick(project.mapEdits),removals:pick(project.mapRemovals),links:Object.fromEntries(Object.entries(project.mapLinks||{}).filter(([,l])=>kept(l.from)&&kept(l.to))),context};
   const mappings={...project.openingSharedMappings};
   for(const mapping of meetingMappings(meeting))mappings[mapping.id]=mapping;
   const published={...project,openingSharedMappings:mappings},sources=resourceCatalog(published),resources={...project.resources};for(const source of sources)if(!resources[source.id])resources[source.id]={material:source.material,revision:source.revision||0};
   meeting.map.resourceUses=Object.fromEntries(Object.entries(project.resourceUses||{}).filter(([,use])=>kept(use.nodeId)));
   const usedSources=new Set(sources.filter(s=>s.uses.some(use=>kept(use.nodeId))).map(s=>s.id));meeting.map.resources=Object.fromEntries(Object.entries(resources).filter(([id])=>usedSources.has(id)));
   // The meeting's shared document is kept with its record.
   if(project.meetingNotes?.meetingId===meeting.id&&project.meetingNotes.text.trim())meeting.document=project.meetingNotes.text;
   const rebutted=meeting.candidates.some(c=>c.agenda?.rebuts&&project.mapRebuttals?.[c.agenda.rebuttalId??c.agenda.targetId]);
   const sharedRevision=(project.openingSharedRevision||0)+1,update={...(rebutted?{mapRebuttals:rebuttals,mapEdits:edits,mapRevision:(project.mapRevision||0)+1}:{}),openingSharedRevision:sharedRevision,questionSuggestions:null,resources,openingMeeting:meeting,openingMeetings:{...project.openingMeetings,[meeting.id]:meeting},openingSharedMappings:mappings,updatedAt:now};
   meetingSize(project,update);tx.update(ref,update);return {meeting,sharedRevision,resources:resourceCatalog({...published,resources}),sharedMappings:Object.values(mappings),...(rebutted?{map:mapState({...project,...update})}:{})};
 });
}
