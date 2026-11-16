// Starting, preparing, reviewing, memoing and finishing a meeting. Every write checks membership, owner, round and revision.
import {randomBytes} from 'node:crypto';
import {restore,restoreText} from './anonymize.mjs';
import {nodifyAdditions,problemGaps,ROLE_OF,RUN_ID,editedLinks,resolutions} from './nodify-map.mjs';
import {openRebuttals} from './evidence-types.mjs';
import {answerKey,isSolutionTopology} from './project-types.mjs';
import {preparationGraph,cardTargets,meetingMappings,memoParents,linkOptions,suggestedLinks} from './preparation-graph.mjs';
import {error,hash,object,projectId,openingPhase,joined,projectAgendas,queuedPlan,meetingAnswers,projectScope,roundInput,currentQuestion,readyAnswers,belongsTo,meetingTargets,resourceCatalog,projectGraph,meetingSize,mapState} from './workspace-common.mjs';

// A card is settled once adopted, kept as an alternative, rejected, merged into another card (D201), or left for a later
// discussion (deferred: 다음에 정하기, opens a follow-up on the map when the meeting ends).
export const CARD_DONE=['accepted','alternative','rejected','merged','deferred'];
export const MEETING_ACTIONS=['meetings.start','meetings.prepare','meetings.review','meetings.finish','meetings.memo'];
export async function meetingAction(action,input,{db,uid}){
 const starting=action==='meetings.start',preparing=action==='meetings.prepare',reviewing=action==='meetings.review',memoAction=action==='meetings.memo';
 object(input,['projectId','expectedRevision','roundId',...(starting?['answerRevisions','scopeRevision','accessRevision','skipUnprepared']:['meetingId']),...(reviewing?['nodeId','status','reason','note','text','remove','misplaced','links','check','mergeIds','unmerge','drop']:memoAction?['parentId','memoId','content']:action==='meetings.finish'?['nodify']:[])]);
 if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','회의 버전을 확인해 주세요.');
 const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
 return db.runTransaction(async tx=>{
   const project=(await tx.get(ref)).data();joined(project,uid);
   if(project.openingMeeting?.schema==='collaboration-v1'&&project.openingMeeting.phase==='active')error('failed-precondition','공동 논의의 결과 확인에서 마쳐 주세요.');
   roundInput(project,input);const previous=project.openingMeeting,now=Date.now();
   if((previous?.revision||0)!==input.expectedRevision)error('failed-precondition','회의 내용이 바뀌었습니다. 새로고침 후 다시 확인해 주세요.');
   // 기록에서 찾은 판단 (D234): judgments picked from one nodification run of this project join the map when the meeting
   // finishes. The run record is read here (reads come before writes); the client only names the run and the picks.
   let nodified=null,nodifiedRun=null,recordFixes=[],recordGraph=null;
   if(input.nodify!==undefined){
     object(input.nodify,['runId','picks','edits','anchors','followUps','links','plans']);const {runId,picks,edits={},anchors={},followUps=[],links={},plans=[]}=input.nodify;
     // 다시 이야기할 것: picked judgments the team chose to talk about again (each opens a follow-up on its new map node).
     if(!Array.isArray(plans)||plans.length>100||plans.some(id=>!picks.includes(id))||new Set(plans).size!==plans.length)error('invalid-argument','계획으로 고른 판단을 확인해 주세요.');
     if(!Array.isArray(followUps)||followUps.length>20||followUps.some(id=>!picks.includes(id))||new Set(followUps).size!==followUps.length)error('invalid-argument','다시 이야기할 것을 확인해 주세요.');
     if(typeof runId!=='string'||!/^[a-f\d]{24}$/.test(runId)||!Array.isArray(picks)||!picks.length||picks.length>100||picks.some(id=>typeof id!=='string'||!/^n\d{1,4}$/.test(id)))error('invalid-argument','맵에 넣을 판단을 확인해 주세요.');
     // Texts the team corrected before adding (only for picked judgments, plain text, at most 4,000 characters).
     if(!edits||typeof edits!=='object'||Array.isArray(edits)||Object.entries(edits).some(([id,text])=>!picks.includes(id)||typeof text!=='string'||!text.trim()||text.length>4000))error('invalid-argument','고친 글을 확인해 주세요.');
     const stored=(await tx.get(ref.collection('nodifyRuns').doc(runId))).data();if(!stored)error('not-found','노드화 기록이 없어요.');
     // The run is kept masked (anonymize.mjs); what goes on the map gets the originals back.
     const run={...stored,text:restoreText(stored.text,stored.anonymized,stored.anonymizedForms),result:restore(stored.result,stored.anonymized)};nodifiedRun={runId,title:run.title||String(run.text||'').split('\n').map(l=>l.trim()).find(Boolean)?.slice(0,80)||''};
     // An anchor is one the system recommended for that group, or any map node the group's top judgment may hang under (직접 고르기).
     const mapGraph=recordGraph=projectGraph(project),hangs=(c,m)=>{const top=run.result.nodes.find(n=>n.id===c.top),role=ROLE_OF[top?.type]?.[0],node=mapGraph.nodes.find(n=>n.id===m&&!['memo','question'].includes(n.kind));return !!(role&&node&&(node.temporary?node.kind==='gap'&&(node.role||node.span?.label)===role:true));};
     if(!anchors||typeof anchors!=='object'||Array.isArray(anchors)||Object.entries(anchors).some(([c,m])=>{const cl=(run.result.clusters||[]).find(x=>x.id===c);return !cl||m!==null&&(typeof m!=='string'||!cl.anchors?.some(a=>a.mapId===m)&&!hangs(cl,m));}))error('invalid-argument','이어 붙일 곳을 확인해 주세요.');
     // Link edits: each end is a picked judgment or (for `from`) a node on the map; any pair of kinds may be linked (a pair NODE_TYPES does not name is drawn as 관련, 2026-11-16),
     // a removal must be a link the run found, and the judgments' links must not come round in a loop.
     const pairs=x=>Array.isArray(x)&&x.length<=60&&x.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==='string'&&v.length<=80)&&p[0]!==p[1]);
     if(!links||typeof links!=='object'||Array.isArray(links)||Object.keys(links).some(k=>!['add','remove'].includes(k))||!pairs(links.add||[])||!pairs(links.remove||[]))error('invalid-argument','연결을 확인해 주세요.');
     const runNode=id=>run.result.nodes.find(n=>n.id===id),roleOfEnd=id=>RUN_ID.test(id)?ROLE_OF[runNode(id)?.type]?.[0]:mapGraph.nodes.find(n=>n.id===id&&!n.temporary&&!['memo','question'].includes(n.kind))&&(mapGraph.nodes.find(n=>n.id===id).span?.label||mapGraph.nodes.find(n=>n.id===id).role);
     for(const [from,to] of links.add||[])if(!picks.includes(to)||RUN_ID.test(from)&&!picks.includes(from)||!roleOfEnd(from)||!roleOfEnd(to))error('invalid-argument','이을 수 없는 연결이 있어요.');
     for(const [from,to] of links.remove||[])if(!run.result.links.some(l=>l.from===from&&l.to===to))error('invalid-argument','지울 연결을 확인해 주세요.');
     {const all=editedLinks(run.result,links).filter(l=>RUN_ID.test(l.from)),seen=new Set(),on=new Set(),loop=id=>{if(on.has(id))return true;if(seen.has(id))return false;seen.add(id);on.add(id);const r=all.filter(l=>l.from===id).some(l=>loop(l.to));on.delete(id);return r;};
      if(run.result.nodes.some(n=>loop(n.id)))error('invalid-argument','연결이 돌고 있어요. 하나를 지워 주세요.');}
     const runIds={},result={...run.result,nodes:run.result.nodes.map(n=>edits[n.id]?{...n,text:edits[n.id].trim()}:n)};
     // Fixes the record brings to nodes already there (resolutions), kept with what the node said before.
     recordFixes=resolutions(result,picks).flatMap(r=>{const node=mapGraph.nodes.find(n=>n.id===r.target&&!n.temporary&&!['memo','question'].includes(n.kind));return node?[{...r,role:node.span?.label||node.role,label:node.label||'',before:node.content}]:[];});
     const gapSet=new Set(Object.values(anchors).filter(m=>typeof m==='string'&&mapGraph.nodes.some(n=>n.id===m&&n.temporary&&n.kind==='gap')));
     nodified=nodifyAdditions(result,picks,(kind,from)=>runIds[from]=(kind==='memo'?'memo:':'added:')+randomBytes(12).toString('hex'),anchors,links,gapSet,plans);
     nodified.followUps=followUps.map(id=>runIds[id]);if(nodified.followUps.some(id=>!nodified.nodes[id]))error('invalid-argument','메모가 된 판단은 다시 이야기할 것으로 담을 수 없어요.');
     if(!Object.keys(nodified.nodes).length&&!Object.keys(nodified.memos).length&&!Object.keys(nodified.fills||{}).length&&!recordFixes.length)error('invalid-argument','맵에 넣을 수 있는 판단이 없어요.');
     {const gaps=problemGaps(nodified.nodes,mapGraph,()=>'added:'+randomBytes(12).toString('hex'));for(const g of gaps)nodified.nodes[g.id]=g.node;nodified.problemGaps=gaps.map(g=>g.id);}
     if(Object.keys(project.mapNodes||{}).length+Object.keys(nodified.nodes).length>300)error('resource-exhausted','맵에 추가한 노드가 너무 많습니다.');
     if(Object.keys(project.mapMemos||{}).length+Object.keys(nodified.memos).length>100)error('resource-exhausted','메모는 최대 100개까지 만들 수 있습니다.');
     const source={nodifyRun:runId};
     for(const n of Object.values(nodified.nodes))Object.assign(n,{by:uid,createdAt:now,source});
     for(const m of Object.values(nodified.memos))Object.assign(m,{createdBy:uid,by:uid,updatedAt:now,source});
   }
   if(starting){
     const agendas=previous?.phase==='completed'?[]:projectAgendas(project);
     // 집중할 문제 고르기는 없앴다(2026-11-14): 열린 채 남은 그 회의는 새 회의가 덮는다.
     if(previous?.phase==='active'&&previous.schema!=='problem-selection-v1')error('failed-precondition','준비 상태와 진행 중인 회의를 확인해 주세요.');
     const ready=previous?.phase==='completed'?[]:readyAnswers(project);
     object(input.answerRevisions,[...project.memberIds,...meetingAnswers(project).filter(a=>a.shared||project.memberIds.includes(a.uid)).map(answerKey)]);
     if(!Number.isSafeInteger(input.scopeRevision)||!Number.isSafeInteger(input.accessRevision)||input.scopeRevision!==(project.openingRequirements?.revision||0)||input.accessRevision!==(project.accessRevision||0)||Object.keys(input.answerRevisions).length!==ready.length||ready.some(a=>input.answerRevisions[answerKey(a)]!==a.revision))error('failed-precondition','준비 내용이나 참여자가 바뀌었습니다. 새로고침 후 회의를 시작해 주세요.');
     // D232: with skipUnprepared the team may start right away, even before anyone prepared; the meeting then holds only its document.
     if(!ready.length&&agendas.length&&input.skipUnprepared!==true)error('failed-precondition','한 명 이상 준비를 마친 뒤 회의를 시작해 주세요.');
     // The owner may start with only the agendas that have a finished preparation (skipUnprepared); the rest keep their drafts for later.
     if(input.skipUnprepared!==true&&agendas.some(agenda=>!ready.some(a=>a.agenda?.id===agenda.id)))error('failed-precondition','각 안건마다 한 개 이상의 준비를 마친 뒤 회의를 시작해 주세요.');
     const resumed=previous?.phase==='preparing'?previous:null,id=resumed?.id||randomBytes(12).toString('hex');
     const unchanged=new Set(),same=(a,b)=>a.content===b.content&&JSON.stringify({...a.preparation,stage:'ready'})===JSON.stringify({...b.preparation,stage:'ready'});
     const candidates=ready.map(a=>{const old=resumed?.candidates.find(c=>answerKey(c)===answerKey(a));if(old&&same(old,a))unchanged.add(old.id);return {id:old?.id||hash(`${id}:${answerKey(a)}`).slice(0,24),...a,...(project.openingRoundId?{roundId:project.openingRoundId,agenda:a.agenda||project.openingAgenda}:{})};});
     const changed=resumed?.candidates.filter(c=>!unchanged.has(c.id))||[],keep=id=>!resumed?.candidates.some(c=>belongsTo(c,id)&&!unchanged.has(c.id)),retain=entries=>Object.fromEntries(Object.entries(entries||{}).filter(([id])=>keep(id)));
     const meeting={...resumed,schema:'opening-meeting-v1',cardDecisions:true,topology:'supporting-importance-v1',id,revision:(resumed?.revision||0)+1,phase:'active',startedAt:resumed?.startedAt||now,startedBy:resumed?.startedBy||uid,question:candidates.length?currentQuestion(project):'',requirements:{revision:project.openingRequirements?.revision||0,items:project.openingRequirements||!project.openingAgenda?projectScope(project):{}},candidates,contextMemos:Object.fromEntries(candidates.filter(c=>c.agenda?.targetId?.startsWith('memo:')).map(c=>[c.agenda.targetId,{parentId:null,content:c.agenda.source,createdBy:uid}])),memos:Object.fromEntries(Object.entries(resumed?.memos||{}).map(([id,memo])=>[id,memo.parentId&&!keep(memo.parentId)?{...memo,parentId:null,previousParentId:memo.parentId}:memo])),decisions:retain(resumed?.decisions),edits:retain(resumed?.edits),removals:retain(resumed?.removals),links:Object.fromEntries(Object.entries(resumed?.links||{}).filter(([id])=>unchanged.has(id))),notes:Object.fromEntries(Object.entries(resumed?.notes||{}).map(([id,notes])=>[id,retain(notes)])),...(changed.length?{superseded:[...(resumed.superseded||[]),{at:now,candidates:changed,decisions:resumed.decisions,edits:resumed.edits||{},removals:resumed.removals||{},notes:resumed.notes||{},memos:resumed.memos||{},links:resumed.links||{}}]}:{})};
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
     // 관계 검토 (D214): the owner can mark that the node under review leaves the map when the meeting ends.
     if(input.drop!==undefined){
       const candidate=previous.candidates.find(c=>input.nodeId===`purpose:${c.id}`&&c.agenda?.reviewId);
       if(!candidate||typeof input.drop!=='boolean'||[input.status,input.text,input.note,input.links].some(v=>v!==undefined))error('invalid-argument','관계 검토의 판단을 확인해 주세요.');
       meeting.reviewDrops={...previous.reviewDrops,[candidate.agenda.reviewId]:input.drop};
       const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
     }
     // The facilitator can point an agenda answer at other (or several) existing nodes; the answer itself is unchanged.
     if(input.links!==undefined){
       const candidate=previous.candidates.find(c=>input.nodeId===`purpose:${c.id}`),shared=projectGraph(project),role=candidate?.preparation.spans[0]?.label;
       if(!candidate?.agenda||[input.status,input.text,input.note,input.remove,input.misplaced].some(v=>v!==undefined))error('invalid-argument','안건 답변을 골라 연결 대상을 바꿔 주세요.');
       const allowed=new Set([...linkOptions(shared,role).filter(n=>!belongsTo(candidate,n.id)).map(n=>n.id),...suggestedLinks(shared,candidate.agenda)]);
       if(!Array.isArray(input.links)||!input.links.length||input.links.length>5||new Set(input.links).size!==input.links.length||input.links.some(id=>!allowed.has(id)))error('invalid-argument','이 판단과 이어질 수 있는 노드를 골라 주세요.');
       meeting.links={...previous.links,[candidate.id]:[...input.links]};
       const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
     }
     if(input.misplaced!==undefined){
       error('failed-precondition','안 전체의 채택 또는 제외를 정해 주세요.');
     }
     if(input.remove!==undefined){
       error('failed-precondition','회의 중에는 노드를 지우지 않습니다. 안 전체의 채택 또는 제외를 정해 주세요.');
     }
     if(memo)error('invalid-argument','메모는 메모 기능으로 수정해 주세요.');
     // Shared elaboration cards (D201): every member can rewrite and merge them; judging them stays with the owner.
     const cardOf=id=>previous.cardDecisions?previous.candidates.find(c=>isSolutionTopology(c.preparation.topology)&&cardTargets(c).some(n=>n.id===id)):null,cardNode=id=>cardTargets(cardOf(id)).find(n=>n.id===id);
     const group=c=>previous.candidates.filter(x=>isSolutionTopology(x.preparation.topology)&&x.agenda?.targetId===c.agenda?.targetId),textOf=id=>previous.edits?.[id]?.content??graph.nodes.find(n=>n.id===id)?.content??'';
     if(previous.decisions?.[input.nodeId]?.status==='merged'&&(input.status!==undefined||input.text!==undefined||input.mergeIds!==undefined||input.check!==undefined))error('failed-precondition','다른 카드에 합친 카드예요. 합치기를 먼저 풀어 주세요.');
     if(input.mergeIds!==undefined||input.unmerge!==undefined){
       const card=cardOf(input.nodeId);if(!card||[input.status,input.text,input.note,input.check].some(v=>v!==undefined)||input.mergeIds!==undefined&&input.unmerge!==undefined)error('invalid-argument','합칠 카드를 확인해 주세요.');
       meeting.decisions={...previous.decisions};const kept=previous.edits?.[input.nodeId];
       if(input.unmerge===true){
         if(!kept?.mergedFrom?.length)error('failed-precondition','합친 카드가 아니에요.');
         for(const id of kept.mergedFrom)if(meeting.decisions[id]?.status==='merged'&&meeting.decisions[id].into===input.nodeId)delete meeting.decisions[id];
         const edits={...previous.edits};if(kept.premerge)edits[input.nodeId]=kept.premerge;else delete edits[input.nodeId];meeting.edits=edits;
       }else{
         const role=cardNode(input.nodeId).role,peers=new Set(group(card).flatMap(c=>cardTargets(c)).filter(n=>n.role===role&&n.id!==input.nodeId).map(n=>n.id));
         if(!Array.isArray(input.mergeIds)||!input.mergeIds.length||input.mergeIds.length>10||new Set(input.mergeIds).size!==input.mergeIds.length||input.mergeIds.some(id=>!peers.has(id)||previous.decisions?.[id]?.status==='merged'||previous.removals?.[id]||previous.edits?.[id]?.mergedFrom?.length))error('invalid-argument','같은 해결법의 같은 종류 카드만 합칠 수 있어요.');
         const content=[textOf(input.nodeId),...input.mergeIds.map(textOf)].map(v=>v.trim()).filter(Boolean).join('\n\n');if(content.length>4000)error('invalid-argument','합친 글이 4,000자를 넘어요. 먼저 카드 글을 줄여 주세요.');
         meeting.edits={...previous.edits,[input.nodeId]:{content,by:uid,updatedAt:now,mergedFrom:[...(kept?.mergedFrom||[]),...input.mergeIds],premerge:kept?.mergedFrom?kept.premerge:(kept||null)}};
         for(const id of input.mergeIds)meeting.decisions[id]={status:'merged',into:input.nodeId,reason:'',by:uid,updatedAt:now};
       }
       const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
     }
     if(input.text!==undefined){
       
       if(typeof input.text!=='string'||!input.text.trim()||input.text.length>4000)error('invalid-argument','노드 내용은 1~4,000자로 적어 주세요.');
       if(target&&!graph.nodes.some(n=>n.id===input.nodeId&&!n.temporary))error('invalid-argument','수정할 내용이 있는 노드를 선택해 주세요.');
       meeting.edits={...previous.edits,[input.nodeId]:{...previous.edits?.[input.nodeId],content:input.text,by:uid,updatedAt:now,...(slot?{filled:true}:{})}};
     }
     // 확인이 필요해요 (D201): an adopted card can carry what still has to be checked; it opens a verification card when the meeting ends.
     if(input.check!==undefined){
       if(!cardOf(input.nodeId)||typeof input.check!=='string'||input.check.length>300)error('invalid-argument','무엇을 확인할지 300자 이내로 적어 주세요.');
       if((input.status??previous.decisions?.[input.nodeId]?.status)!=='accepted')error('failed-precondition','채택한 카드에만 확인할 내용을 남길 수 있어요.');
     }
     if(slot&&!filled&&input.text===undefined)error('invalid-argument','빈 칸은 먼저 내용을 채워 주세요.');
     if(input.status!==undefined){
       const card=cardOf(input.nodeId);
       if(!['accepted','rejected','deferred',...(card?['alternative']:[])].includes(input.status)||typeof input.reason!=='string'||input.reason.length>2000)error('invalid-argument','채택 또는 제외와 판단 이유를 확인해 주세요.');
       if(card){
         const targets=cardTargets(card),selected=targets.find(n=>n.id===input.nodeId),techs=targets.filter(n=>n.role==='technology'),tech=selected.role==='technologyReason'?techs[selected.parent||0]:null;
         if(input.status==='accepted'&&tech&&previous.decisions[tech.id]?.status==='rejected')error('failed-precondition','사용 기술을 먼저 채택해 주세요.');
         const check=input.status==='accepted'?(input.check??previous.decisions?.[input.nodeId]?.check)?.trim():'';
         meeting.decisions={...previous.decisions,[input.nodeId]:{status:input.status,reason:'',by:uid,updatedAt:now,...(check?{check}:{})}};
         if(input.status==='rejected'&&selected.role==='technology')for(const child of targets.filter(n=>n.role==='technologyReason'&&(n.parent||0)===techs.indexOf(selected)))meeting.decisions[child.id]={status:'rejected',reason:'',by:uid,updatedAt:now};
       }else{
         const whole=previous.candidates.find(c=>input.nodeId===`purpose:${c.id}`);if(!whole)error('invalid-argument','안 전체에 대한 판단을 선택해 주세요.');
         const group=isSolutionTopology(whole.preparation.topology)?previous.candidates.filter(c=>isSolutionTopology(c.preparation.topology)&&c.agenda?.targetId===whole.agenda?.targetId):[whole];meeting.decisions={...previous.decisions};
         for(const candidate of group)for(const id of meetingTargets(candidate))meeting.decisions[id]={status:input.status,reason:input.reason,by:uid,updatedAt:now};
       }
     }else if(input.reason!==undefined)error('invalid-argument','판단과 함께 이유를 보내 주세요.');
     else if(input.check!==undefined){const d={...previous.decisions[input.nodeId]};if(input.check.trim())d.check=input.check.trim();else delete d.check;meeting.decisions={...previous.decisions,[input.nodeId]:{...d,by:uid,updatedAt:now}};}
     if(input.note!==undefined){
       if(typeof input.note!=='string'||input.note.length>2000)error('invalid-argument','의견은 2,000자 이내로 적어 주세요.');
       meeting.notes={...previous.notes,[uid]:{...previous.notes?.[uid],[input.nodeId]:{text:input.note,updatedAt:now}}};
     }
     if(input.status===undefined&&input.note===undefined&&input.text===undefined&&input.check===undefined)error('invalid-argument','판단이나 의견을 남겨 주세요.');
     const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
   }
   const decisions={...meeting.decisions};
   for(const candidate of meeting.candidates){if(meeting.cardDecisions&&isSolutionTopology(candidate.preparation.topology)){if(cardTargets(candidate).some(n=>!CARD_DONE.includes(decisions[n.id]?.status)))error('failed-precondition','각 카드의 채택 또는 제외를 먼저 정해 주세요.');continue;}const root=`purpose:${candidate.id}`,decision=decisions[root];if(!['accepted','rejected','deferred'].includes(decision?.status))error('failed-precondition','각 안의 채택 또는 제외를 먼저 정해 주세요.');for(const id of meetingTargets(candidate))decisions[id]={...decision};}
   Object.assign(meeting,{phase:'completed',decisions,completedAt:now,completedBy:uid});
   // Rebuttal sessions: an adopted rewrite becomes the node's text, adopting none keeps it; either way the rebuttal is answered.
   const rebuttalChanges={},rebuttals={...project.mapRebuttals},edits={...project.mapEdits},requeue=[];
   const answerText=c=>{const span=c.preparation.spans.find(s=>s.label===c.agenda.role),edited=Object.entries(meeting.edits||{}).find(([id,e])=>(id===`purpose:${c.id}`||id.startsWith(`purpose:${c.id}:`))&&e.content!==undefined)?.[1].content;return (edited??(span?c.content.slice(span.start,span.end):'')).trim();};
   for(const c of meeting.candidates.filter(c=>c.agenda?.rebuts&&!c.agenda.reviewId)){
     const target=c.agenda.targetId,rid=c.agenda.rebuttalId??target,accepted=decisions[`purpose:${c.id}`]?.status==='accepted',open=rebuttals[rid];if(!open)continue;
     if(accepted&&rebuttalChanges[target])error('failed-precondition','재논의에서는 고친 안을 하나만 채택해 주세요.');
     const text=answerText(c);
     if(decisions[`purpose:${c.id}`]?.status==='deferred'){rebuttals[rid]={...open,updatedAt:now};requeue.push(`rebut:${rid}`);continue;}
     if(accepted&&text){rebuttalChanges[target]=true;edits[target]={...edits[target],content:text,by:uid,updatedAt:now};}
     rebuttals[rid]={...open,outcome:accepted&&text?'revise':'keep',reason:decisions[`purpose:${c.id}`]?.reason||'',meetingId:meeting.id,by:uid,updatedAt:now};
   }
   // 관계 검토 (D214): adopting a changed text revises the node, adopting none (or the same text) keeps it, and a marked drop
   // removes it from the map. The outcome is recorded with the relation's facts, so a kept relation stays quiet until they change.
   const reviews={...project.mapReviews},removals={...project.mapRemovals},groups=new Map();let reviewed=false;
   for(const c of meeting.candidates.filter(c=>c.agenda?.reviewId)){if(!groups.has(c.agenda.reviewId))groups.set(c.agenda.reviewId,[]);groups.get(c.agenda.reviewId).push(c);}
   const current=groups.size?projectGraph(project):null;
   for(const [rid,group] of groups){
     const agenda=group[0].agenda,target=agenda.targetId,node=current.nodes.find(n=>n.id===target&&!n.temporary);let text='';
     for(const c of group)if(decisions[`purpose:${c.id}`]?.status==='accepted'){if(text)error('failed-precondition','관계 검토에서는 고친 안을 하나만 채택해 주세요.');text=answerText(c);}
     const outcome=meeting.reviewDrops?.[rid]&&node?'drop':text&&node&&text!==node.content.trim()?'revise':'keep';
     if(outcome==='revise')edits[target]={...edits[target],content:text,by:uid,updatedAt:now};
     if(outcome==='drop')removals[target]={label:node.label||'',content:node.content,by:uid,updatedAt:now};
     const why=group.map(c=>decisions[`purpose:${c.id}`]?.reason).find(Boolean)||'';
     reviews[rid]={kind:agenda.reviewKind,fingerprint:agenda.reviewFingerprint,targetId:target,outcome,reason:why,meetingId:meeting.id,by:uid,updatedAt:now};reviewed=true;
   }
   // Fixes from the record: a card of this meeting takes the new text into the meeting's edits unless the team left it out,
   // and the team's decision on it stands (the record does not remove it); other nodes are rewritten or taken off the map.
   let recordFixed=false;const recordChanges=[];
   // A record group that fills a map gap writes its text into that gap (as 노드 추가 does), and the record keeps it.
   for(const [gap,f] of Object.entries(nodified?.fills||{})){edits[gap]={...edits[gap],content:f.content,by:uid,updatedAt:now,fromRecord:nodifiedRun.runId};recordFixed=true;recordChanges.push({kind:'fill',target:gap,role:f.role,before:'',after:f.content});}
   for(const r of recordFixes){const card=meeting.candidates.some(c=>belongsTo(c,r.target));
     if(card){if(r.kind!=='edit'||decisions[r.target]?.status==='rejected')continue;meeting.edits={...meeting.edits,[r.target]:{...meeting.edits?.[r.target],content:r.text,by:uid,updatedAt:now,fromRecord:nodifiedRun.runId}};}
     else{recordFixed=true;if(r.kind==='edit')edits[r.target]={...edits[r.target],content:r.text,by:uid,updatedAt:now};else removals[r.target]={label:r.label,content:r.before,by:uid,updatedAt:now};}
     recordChanges.push({kind:r.kind,target:r.target,role:r.role,before:r.before,...(r.kind==='edit'?{after:r.text}:{})});}
   // 확인이 필요해요 (D201): each adopted card's note opens a check and queues its verification card at once, like a rebuttal;
   // a verification meeting held from that card closes the check when it adopts a proposal.
   const checks={...project.mapChecks},plan=project.agendaPlan||{revision:0,choices:{}},choices={...plan.choices};let checked=false;
   for(const c of meeting.candidates.filter(c=>c.agenda?.checkId)){const open=checks[c.agenda.checkId];if(open?.outcome==='open'&&decisions[`purpose:${c.id}`]?.status==='accepted'){checks[c.agenda.checkId]={...open,outcome:'done',answeredIn:meeting.id,updatedAt:now};checked=true;}}
   for(const [nodeId,d] of Object.entries(decisions))if(d?.status==='accepted'&&d.check&&meeting.candidates.some(c=>cardTargets(c).some(n=>n.id===nodeId))){
     if(Object.values(checks).filter(x=>x.outcome==='open').length>=50)break;
     const id='ck'+hash(`${meeting.id}:${nodeId}`).slice(0,16);checks[id]={nodeId,question:d.check,outcome:'open',meetingId:meeting.id,by:d.by||uid,createdAt:now,updatedAt:now};
     if(Object.values(choices).filter(v=>v==='queued').length<20)choices[`check:${id}`]='queued';checked=true;
   }
   // 다음에 정하기: a card or proposal left for later stays on the map (as before for 보류) and opens a follow-up, prepared and
   // closed like a rebuttal (outcome 'discuss' → revise/keep). So do the judgments picked as 다시 이야기할 것 from the record.
   const FOLLOW_UP='지난 회의에서 정하지 못했어요. 어떻게 정할까요?';let followed=false;
   const follow=(nodeId,question=FOLLOW_UP)=>{const id='fu'+hash(`${meeting.id}:${nodeId}`).slice(0,16);if(rebuttals[id]||openRebuttals(rebuttals).length>=50)return;
     rebuttals[id]={nodeId,question,outcome:'discuss',kind:'followup',meetingId:meeting.id,sources:[],by:uid,createdAt:now,updatedAt:now};
     if(Object.values(choices).filter(v=>v==='queued').length<20)choices[`rebut:${id}`]='queued';followed=true;};
   for(const id of requeue)if(Object.values(choices).filter(v=>v==='queued').length<20){choices[id]='queued';followed=true;}
   for(const c of meeting.candidates){if(c.agenda?.rebuts)continue;
     if(meeting.cardDecisions&&isSolutionTopology(c.preparation.topology)){for(const n of cardTargets(c))if(decisions[n.id]?.status==='deferred')follow(n.id);}
     else if(decisions[`purpose:${c.id}`]?.status==='deferred')follow(`purpose:${c.id}`);}
   for(const id of nodified?.followUps||[])follow(id,'회의에서 반대나 질문이 남은 채 끝났어요. 어떻게 정할까요?');
   for(const id of nodified?.problemGaps||[])follow(id,Object.values(nodified.nodes).some(n=>n.from.includes(id))?'회의 기록에서 이 해결법이 풀려는 문제를 찾지 못했어요. 어떤 문제를 풀려고 하나요?':'회의 기록에서 이 프로젝트가 풀려는 문제를 찾지 못했어요. 어떤 문제를 풀려고 하나요?');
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
   // What was picked from a record (D234) stays with the meeting so the 기록 tab can show it.
   // Each node keeps where it hangs (from), with those map nodes as they read then (parents), and the fixes to nodes already there.
   if(nodified){const parents=[...new Set(Object.values(nodified.nodes).flatMap(n=>n.from).filter(id=>!nodified.nodes[id]))].flatMap(id=>{const n=recordGraph.nodes.find(x=>x.id===id);return n?[{id,role:n.span?.label||n.role,content:n.content}]:[];});
     meeting.nodified={...nodifiedRun,nodes:Object.entries(nodified.nodes).map(([id,n])=>({id,role:n.role,content:n.content,from:n.from})),parents,changes:recordChanges,...(nodified.alternatives?.length?{alternatives:nodified.alternatives}:{})};}
   // 회의 작업대 (D227): the scope and comparison stay with the record, and with the node on the map unless the proposal was left out.
   const worked=project.meetingWorkbench?.meetingId===meeting.id?project.meetingWorkbench.nodes:{};if(Object.keys(worked).length)meeting.workbench=worked;
   const workedNodes=Object.entries(worked).filter(([id])=>decisions[id]?.status!=='rejected');
   const rebutted=followed||meeting.candidates.some(c=>c.agenda?.rebuts&&!c.agenda.reviewId&&project.mapRebuttals?.[c.agenda.rebuttalId??c.agenda.targetId]);
   const sharedRevision=(project.openingSharedRevision||0)+1,update={...(rebutted||reviewed||recordFixed?{mapEdits:edits,mapRevision:(project.mapRevision||0)+1}:{}),...(rebutted?{mapRebuttals:rebuttals}:{}),...(reviewed?{mapReviews:reviews}:{}),...(reviewed||recordFixed?{mapRemovals:removals}:{}),...(workedNodes.length?{mapWorkbench:{...project.mapWorkbench,...Object.fromEntries(workedNodes)}}:{}),...(checked?{mapChecks:checks}:{}),...(checked||followed?{agendaPlan:{...plan,revision:plan.revision+1,choices}}:{}),openingSharedRevision:sharedRevision,questionSuggestions:null,resources,openingMeeting:meeting,openingMeetings:{...project.openingMeetings,[meeting.id]:meeting},openingSharedMappings:mappings,updatedAt:now};
   if(nodified)Object.assign(update,{mapNodes:{...project.mapNodes,...Object.fromEntries(Object.entries(nodified.nodes).map(([id,n])=>[id,{...n,meetingId:meeting.id}]))},mapMemos:{...project.mapMemos,...nodified.memos},mapRevision:(project.mapRevision||0)+1});
   meetingSize(project,update);tx.update(ref,update);return {meeting,sharedRevision,resources:resourceCatalog({...published,resources}),sharedMappings:Object.values(mappings),...(rebutted||checked||followed||reviewed||recordFixed||workedNodes.length||nodified?{map:mapState({...project,...update})}:{}),...(checked||followed?{plan:update.agendaPlan}:{})};
 });
}
