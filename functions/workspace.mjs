import {changeDocument} from './meeting-documents.mjs';
import {DISCUSSION_ACTIONS,discussionAction} from './discussions.mjs';
import {isReviewable,judgmentStatus,JUDGMENT_STATUS} from './project-schema.mjs';
import {fileKey} from './deck-brief.mjs';
import {structureInput,structureKey,STRUCTURE_VERSION,structureResult} from './text-structure.mjs';
import {goalStamp,goalsInput} from './goal-planning.mjs';
import {translationInput} from './text-translation.mjs';
import {DISCUSSION_CATALOG} from './project-types.mjs';
import {scheduleDate} from './schedule.mjs';
import {agendaCandidates,DEFAULT_WEIGHTS,WEIGHT_KEYS,validWeights,reweighAgendas} from './agenda-recommendations.mjs';
import {validTargets,openRebuttals,rebuttalIds} from './evidence-types.mjs';
import {fetchLinkPreview,LinkPreviewError} from './link-preview.mjs';
import {validSlideKind} from './slide-kinds.mjs';
import {isDeepStrictEqual} from 'node:util';
import {randomBytes,randomUUID} from 'node:crypto';
import {Timestamp} from 'firebase-admin/firestore';
import {mergeOutline,outlineDocument,validOutlineId} from './outline-merge.mjs';
import {mergeText} from './text-merge.mjs';
import {sharedPreparation,FORM_SCHEMA,agendaRoles,agendaModes,projectKind,PREPARATION_ITEMS,PREPARATION_MODES,preparationItems,openingQuestion,FORM_TOPOLOGY,formItems,isProblemTopology,AGENDA_SCHEMA,isPreparationSchema,formPreparationItems,missingPreparation,sharedPreparationReady,isSolutionTopology} from './project-types.mjs';
import {preparationCards,capacityChecks} from './agendas.mjs';
import {reviewRelations,decidedAt} from './relation-reviews.mjs';
import {mindmapInput,MINDMAP_ROLES} from './mindmap-method.mjs';
import {applyOp,startEntry,workbenchKinds} from './workbench-ops.mjs';
import {preparationGraph} from './preparation-graph.mjs';
import {materialPage,materialUrl,memoParents,additionPlan,linkPlan,retargetable,nodeRole,linkOptions,suggestedLinks} from './preparation-graph.mjs';
import {checkPlan} from './graph-rules.mjs';
import {scheduleInput} from './schedule.mjs';
import {error,hash,required,syncLive,object,profileInput,preparationInput,materialsInput,blockInput,projectId,inviteCode,ownProfile,sharedProfile,openingPhase,summary,joined,onboard,validInvite,inviteStatus,inviteSummary,projectAgendas,queuedPlan,answerAgenda,answerRequirements,projectAnswers,meetingAnswers,projectScope,roundInput,currentQuestion,mapState,snapshot,logged,activeTarget,resourceCatalog,projectGraph,meetingGraph,editGraph,meetingSize,limit} from './workspace-common.mjs';
import {MEETING_ACTIONS,meetingAction} from './meetings.mjs';
import {WORK_ACTIONS,resultFiles,workAction,workView} from './mcp-work.mjs';
import {agentRequest,requestDiscussion} from './ai-jobs.mjs';
import {SIGNAL_ACTIONS} from './live.mjs';
import {OAUTH_ACTIONS,oauthAction} from './mcp-oauth.mjs';
import {upkeepCards} from './upkeep.mjs';
import {topics} from './mcp-topic.mjs';
import {NODE_TYPES} from './project-types.mjs';
export {profileInput,preparationInput,ownProfile,sharedProfile,openingPhase,validInvite,inviteStatus} from './workspace-common.mjs';

async function executeWorkspace(request,db,services={}) {
  const uid=request.auth?.uid;
  if(!uid)error('unauthenticated','Google 로그인이 필요합니다.');
  object(request.data,['action','input','expectedUid']);
  if(request.data.expectedUid!==uid)error('permission-denied','계정이 변경되었습니다. 다시 열어 주세요.');
  const {action,input={}}=request.data;
  const actions=[...DISCUSSION_ACTIONS,'discussions.ai','ai.job','text.structure','text.translate','account','profile.save','project-data.save','sources.save','sources.dismissQuestion','map.rebuttal','meetings.notes','meetings.document','meetings.workbench','sources.attach','sources.detach','projects.create','projects.rename','projects.leave','projects.remove','projects.delete','projects.transfer','projects.get','projects.requirements','projects.start','projects.answer','elaborations.save','projects.connect','meetings.start','meetings.prepare','meetings.review','meetings.finish','meetings.memo','map.edit','map.plan','map.judgment','map.review','map.alternative','map.image','map.material','map.add','map.decide','map.link','map.remove','map.memo','memos.recommend','questions.recommend','agendas.recommend','agendas.weights','schedule.review','goals.suggest','evidence.classify','relations.check','preparation.detect','preparation.extract','preparation.summarize','preparation.needsSummary','slides.classify','links.preview','agendas.capacity','agendas.scope','agendas.choose','agendas.start','agendas.drop','invites.get','invites.create','invites.preview','invites.accept','invites.revoke',...WORK_ACTIONS,...OAUTH_ACTIONS,'upkeep.keep'];
  if(!actions.includes(action))error('invalid-argument','지원하지 않는 요청입니다.');
  await limit(db,uid,action);
  const profileRef=db.doc(`tmgo_profiles/${uid}`);
  if(action==='account') {
    object(input,[]);
    const profile=(await profileRef.get()).data();
    if(!profile?.completedAt)return {profile:null,projects:[]};
    const projects=await db.collection('tmgo_projects').where('memberIds','array-contains',uid).get();
    return {profile:ownProfile(profile),projects:projects.docs.filter(d=>!d.data().deletedAt).map(d=>({...summary(d.id,d.data()),ownAnswer:d.data().openingAnswers?.[uid]?{revision:d.data().openingAnswers[uid].revision,updatedAt:d.data().openingAnswers[uid].updatedAt}:null})).sort((a,b)=>b.updatedAt-a.updatedAt)};
  }
  if(action==='profile.save') {
    // The contact email is the signed-in account's email and cannot be edited.
    const accountEmail=request.auth?.token?.email,profile=profileInput({...input,...(accountEmail?{email:accountEmail}:{})}),now=Date.now();
    await profileRef.set({...profile,completedAt:now,updatedAt:now},{merge:true});
    return {profile:ownProfile((await profileRef.get()).data())};
  }
  const profile=(await profileRef.get()).data();onboard(profile);
  if(action==='links.preview'){
    object(input,['projectId','url']);if(typeof input.url!=='string'||input.url.length>2000||!materialUrl(input.url))error('invalid-argument','링크 주소는 http:// 또는 https://로 시작해야 해요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);joined((await ref.get()).data(),uid);
    // The page is fetched by the server only for members, and only when it is public; a page that cannot be read is no preview, not an error.
    try{const preview=await (services.linkPreview||fetchLinkPreview)(input.url);return {preview:preview?{url:input.url,...preview}:null};}
    catch(err){if(err instanceof LinkPreviewError&&err.reason==='blocked')error('invalid-argument','공개된 링크만 미리 볼 수 있어요.');return {preview:null};}
  }
  // PDF import review (D206): which found dates are project milestones and what state each needs. Suggestions only; nothing is saved.
  if(action==='schedule.review'){
    object(input,['projectId','events']);const ref=input.projectId===undefined?null:db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    if(ref){const p=(await ref.get()).data();joined(p,uid);}else onboard((await profileRef.get()).data());
    if(!Array.isArray(input.events)||!input.events.length||input.events.length>40||input.events.some(e=>!e||typeof e!=='object'||Object.keys(e).some(k=>!['id','title','line'].includes(k))||typeof e.id!=='string'||!/^[\w:.-]{1,60}$/.test(e.id)||typeof e.title!=='string'||!e.title.trim()||e.title.length>100||e.line!==undefined&&(typeof e.line!=='string'||e.line.length>300))||new Set(input.events.map(e=>e.id)).size!==input.events.length)error('invalid-argument','가져온 일정을 확인해 주세요.');
    if(!services.reviewSchedule)error('failed-precondition','일정을 살펴보지 못했어요. 직접 골라 주세요.');
    let result;try{result=await services.reviewSchedule(input.events.map(e=>({id:e.id,title:e.title.trim(),line:e.line||''})));}catch{error('unavailable','일정을 살펴보지 못했어요. 직접 골라 주세요.');}
    const types=['problem','solution','implementation','feasibility','slides'];
    if(!Array.isArray(result?.items)||result.items.length!==input.events.length||result.items.some((r,i)=>r.id!==input.events[i].id||typeof r.keep!=='boolean'||!Array.isArray(r.checks)||r.checks.some(c=>!types.includes(c))))error('internal','일정 검토 결과를 확인하지 못했어요.');
    return {items:result.items};
  }
  if(action==='goals.suggest'){
    object(input,['projectId','title']);const title=required(input.title,'목적',100),ref=input.projectId===undefined?null:db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    const check=async()=>{if(!ref){onboard((await profileRef.get()).data());return;}const p=(await ref.get()).data();joined(p,uid);if(p.ownerId!==uid)error('permission-denied','소유자만 준비 목표를 정하거나 확인할 수 있어요.');};await check();
    if(!services.suggestGoalChecks)error('failed-precondition','목적에 맞는 논의를 찾지 못했어요. 잠시 후 다시 시도해 주세요.');
    let result;try{result=await services.suggestGoalChecks(title);}catch{error('unavailable','목적에 맞는 논의를 찾지 못했어요. 잠시 후 다시 시도해 주세요.');}await check();
    if(!Array.isArray(result.checks)||result.checks.some(c=>!['problem','solution','implementation','feasibility','slides'].includes(c))||new Set(result.checks).size!==result.checks.length)error('internal','추천 조건을 확인하지 못했어요.');return result;
  }
  if(action==='slides.classify'){
    object(input,['projectId','slide']);const slide=input.slide;object(slide,['title','index','count','nodes']);
    const text=(v,n)=>typeof v==='string'&&v.length<=n;if(!text(slide.title,100)||!Number.isSafeInteger(slide.index)||!Number.isSafeInteger(slide.count)||slide.index<0||slide.count<1||slide.count>20||slide.index>=slide.count||!Array.isArray(slide.nodes)||slide.nodes.length>12||slide.nodes.some(n=>{object(n,['role','content']);return !text(n.role,40)||!text(n.content,800);}))error('invalid-argument','슬라이드 내용을 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);joined((await ref.get()).data(),uid);if(!services.classifySlide)error('failed-precondition','슬라이드 자동 분류를 연결하지 못했어요.');
    const result=await services.classifySlide(slide);joined((await ref.get()).data(),uid);return result;
  }
  if(action==='evidence.classify'){
    object(input,['projectId','material','targets']);if(input.targets!==undefined&&!validTargets(input.targets))error('invalid-argument','자료를 붙인 노드를 확인해 주세요.');const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);joined((await ref.get()).data(),uid);
    // The character being judged is not part of the question; a handed-back (null) or old one is ignored.
    const material=materialsInput([{...input.material,category:undefined}],1)[0];if(!services.classifyEvidence)error('failed-precondition','자료 성격 자동 분류를 연결하지 못했어요.');
    const result=await services.classifyEvidence(material,input.targets||[]);joined((await ref.get()).data(),uid);return result;
  }
  // 요약 (D225): what a member wrote, rewritten as short node texts to confirm. Nothing is stored here.
  if(action==='preparation.summarize'||action==='preparation.needsSummary'){
    object(input,['projectId','items']);if(!Array.isArray(input.items)||!input.items.length||input.items.length>10||input.items.some(i=>{object(i,['key','role','text']);return typeof i.key!=='string'||i.key.length>80||typeof i.role!=='string'||i.role.length>40||typeof i.text!=='string'||!i.text.trim()||i.text.length>4000;}))error('invalid-argument','요약할 내용을 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);joined((await ref.get()).data(),uid);
    if(action==='preparation.needsSummary'){if(!services.needsSummary)error('failed-precondition','요약을 연결하지 못했어요.');try{return await services.needsSummary(input.items);}catch{error('unavailable','요약이 필요한지 확인하지 못했어요.');}}
    if(!services.summarizeAnswers)error('failed-precondition','요약을 연결하지 못했어요.');
    const size=input.items.reduce((n,x)=>n+x.text.length,0),month=scheduleDate().slice(0,7),budget=db.doc(`tmgo_limits/${hash('mindmap-month:'+month)}`);
    await db.runTransaction(async tx=>{const used=(await tx.get(budget)).data()?.characters||0;if(used+size>500000)error('resource-exhausted','이번 달 요약 사용량에 도달했어요. 글을 직접 다듬을 수 있어요.');const [year,m]=month.split('-').map(Number);tx.set(budget,{characters:used+size,cleanupAt:Timestamp.fromMillis(Date.UTC(year,m+1,1))});});
    try{return await services.summarizeAnswers(input.items);}catch{error('unavailable','요약하지 못했어요. 글을 직접 다듬을 수 있어요.');}
  }
  // 준비 방법 마인드맵 (D219): the system judges which elements a member's mind map holds (Jev), and the AI writes a node text
  // for the elements found (Gemini). Neither writes to the project; the member saves the result as an ordinary preparation.
  if(action==='preparation.detect'||action==='preparation.extract'){
    object(input,['projectId','question','method','roles','targets']);let method;try{method=mindmapInput(input.method);}catch{error('invalid-argument','마인드맵을 확인해 주세요.');}
    if(typeof input.question!=='string'||input.question.length>500||!Array.isArray(input.roles)||!input.roles.length||input.roles.some(r=>!MINDMAP_ROLES.includes(r))||new Set(input.roles).size!==input.roles.length)error('invalid-argument','확인할 요소를 확인해 주세요.');
    const ids=new Set(method.nodes.map(n=>n.id));if(input.targets!==undefined&&(action!=='preparation.detect'||!Array.isArray(input.targets)||input.targets.length>10||input.targets.some(id=>!ids.has(id))||new Set(input.targets).size!==input.targets.length))error('invalid-argument','확인할 가지를 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);joined((await ref.get()).data(),uid);const task={question:input.question,nodes:method.nodes,roles:input.roles,targets:input.targets||[],tags:method.tags||{}};
    if(action==='preparation.detect'){if(!services.detectElements)error('failed-precondition','요소 확인을 연결하지 못했어요.');try{return await services.detectElements(task);}catch{error('unavailable','요소를 확인하지 못했어요. 직접 표시할 수 있어요.');}}
    if(!services.extractElements)error('failed-precondition','노드 정리를 연결하지 못했어요.');
    // shortcut: a shared monthly character budget bounds spend, like the reading previews.
    const size=method.nodes.reduce((n,x)=>n+x.text.length,0),month=scheduleDate().slice(0,7),budget=db.doc(`tmgo_limits/${hash('mindmap-month:'+month)}`);
    await db.runTransaction(async tx=>{const used=(await tx.get(budget)).data()?.characters||0;if(used+size>500000)error('resource-exhausted','이번 달 노드 정리 사용량에 도달했어요. 노드 글을 직접 적을 수 있어요.');const [year,m]=month.split('-').map(Number);tx.set(budget,{characters:used+size,cleanupAt:Timestamp.fromMillis(Date.UTC(year,m+1,1))});});
    try{return await services.extractElements(task);}catch{error('unavailable','노드로 정리하지 못했어요. 노드 글을 직접 적을 수 있어요.');}
  }
  // 관계 검토 (D216): Jev judges the rule candidates no one has judged yet (a few per call) and the verdicts are kept with
  // each candidate's fingerprint. A verdict is the system's reading, not a team decision, so the map revision stays.
  if(action==='relations.check'){
    object(input,['projectId']);const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);let project=(await ref.get()).data();joined(project,uid);
    if(!services.judgeRelation)error('failed-precondition','관계 검토를 연결하지 못했어요.');
    const openingOf=p=>({schema:'purpose-v1',answers:[],meeting:p.openingMeeting,sharedMappings:Object.values(p.openingSharedMappings||{}),map:mapState(p)});
    const opening=openingOf(project),graph=preparationGraph(opening,project.projectType),node=id=>graph.nodes.find(n=>n.id===id),pending=reviewRelations(opening,graph,{pending:true});
    // The upper text as the lower node was decided against: the first logged edit after that decision keeps it (cut to 120
    // characters); a longer one is read from the map without its edit.
    const before=r=>{const at=decidedAt(node(r.targetId),opening),entry=(project.mapLog||[]).find(e=>e.type==='node.edit'&&e.before?.id===r.upperId&&e.at>at);
      if(entry&&entry.before.content.length<120)return entry.before.content;const edits={...opening.map.edits};delete edits[r.upperId];
      return preparationGraph({...opening,map:{...opening.map,edits}},project.projectType).nodes.find(n=>n.id===r.upperId)?.content||'';};
    const checks={};
    await Promise.all(pending.slice(0,4).map(async r=>{
      const texts=r.kind==='changed'?{upperRole:nodeRole(node(r.upperId)),lowerRole:r.targetRole,before:before(r),after:node(r.upperId).content,lower:node(r.targetId).content,path:(r.pathIds||[]).map(id=>({role:nodeRole(node(id)),content:node(id).content}))}:{problem:node(r.upperId).content,solutions:r.solutionIds.map(id=>node(id).content)};
      try{const verdict=await services.judgeRelation(r,texts);if(verdict)checks[r.id]={fingerprint:r.fingerprint,needed:verdict.needed,score:verdict.score,model:verdict.model,at:Date.now()};}catch{}
    }));
    if(!Object.keys(checks).length)return {map:mapState(project),remaining:pending.length};
    return db.runTransaction(async tx=>{
      project=(await tx.get(ref)).data();joined(project,uid);
      const kept=Object.entries({...project.mapReviewChecks,...checks}).sort(([,a],[,b])=>b.at-a.at).slice(0,200),update={mapReviewChecks:Object.fromEntries(kept),updatedAt:Date.now()};
      meetingSize(project,update);tx.update(ref,update);const next={...project,...update};
      return {map:mapState(next),remaining:Math.max(0,pending.length-Object.keys(checks).length)};
    });
  }
  if(action==='sources.attach'||action==='sources.detach'){
    object(input,['projectId','nodeId','sourceId','expectedRevision','sourceRevision','usage']);if(input.usage!==undefined&&(typeof input.usage!=='string'||input.usage.length>2000))error('invalid-argument','이 자료로 무엇을 말하려는지 2,000자 이내로 적어 주세요.');const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{const project=(await tx.get(ref)).data();joined(project,uid);if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision!==(project.mapRevision||0))error('failed-precondition','맵이 바뀌었어요. 다시 열어 주세요.');
      const graph=projectGraph(project),node=graph.nodes.find(n=>n.id===input.nodeId&&!n.temporary&&!['memo','question'].includes(n.kind)),source=resourceCatalog(project).find(s=>s.id===input.sourceId);
      if(!node||!source)error('not-found','자료와 대상 노드를 확인해 주세요.');if(input.sourceRevision!==source.revision)error('failed-precondition','자료가 바뀌었어요. 다시 골라 주세요.');
      const now=Date.now(),key=hash(node.id+'>'+source.id).slice(0,24),update={resources:{...project.resources,[source.id]:{material:source.material,revision:source.revision}},resourceUses:{...project.resourceUses,[key]:{nodeId:node.id,sourceId:source.id,state:action==='sources.attach'?'attached':'removed',...(input.usage!==undefined?{usage:input.usage.trim()}:{})}},mapRevision:input.expectedRevision+1,updatedAt:now,...logged(project,uid,now,{type:'material.edit',before:snapshot(node)})};
      meetingSize(project,update);tx.update(ref,update);const next={...project,...update};return {map:mapState(next),resources:resourceCatalog(next)};
    });
  }
  // 발표 예상 질문 the team set aside, shared so one member's choice hides it for everyone. The ids name map questions, not content.
  // 회의 문서: one text every member writes during the active meeting. A save from an older version merges line by line.
  // 회의 작업대 (D227): any member changes one item at a time; each change applies to the latest state, so there is no revision to race.
  if(action==='meetings.workbench'){
    object(input,['projectId','meetingId','nodeId','kind','op']);if(typeof input.nodeId!=='string'||input.nodeId.length>300||!['scope','compare'].includes(input.kind))error('invalid-argument','회의 작업대를 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);const meeting=project.openingMeeting;
      if(meeting?.phase!=='active'||meeting.id!==input.meetingId)error('failed-precondition','진행 중인 회의에서만 쓸 수 있어요.');
      const graph=preparationGraph({schema:'purpose-v1',mappings:meeting.candidates,answers:[],requirements:meeting.requirements},'problem-solving'),node=graph.nodes.find(n=>n.id===input.nodeId&&!n.temporary);
      const candidate=meeting.candidates.find(c=>input.nodeId===`purpose:${c.id}`||input.nodeId.startsWith(`purpose:${c.id}:`));
      if(!node||!candidate||!workbenchKinds(nodeRole(node),{root:true,roles:candidate.preparation.spans.map(s=>s.label)}).includes(input.kind))error('invalid-argument','이 노드에서는 쓸 수 없어요.');
      const current=project.meetingWorkbench?.meetingId===meeting.id?project.meetingWorkbench:{meetingId:meeting.id,revision:0,nodes:{}},entry=current.nodes[input.nodeId]?.[input.kind];
      let next;try{next=input.op?.type==='start'?entry||startEntry(input.kind,node.content):applyOp(input.kind,entry,input.op);}catch{error('invalid-argument','회의 작업대를 확인해 주세요.');}
      const workbench={meetingId:meeting.id,revision:current.revision+1,nodes:{...current.nodes,[input.nodeId]:{...current.nodes[input.nodeId],[input.kind]:next}}},update={meetingWorkbench:workbench,updatedAt:Date.now()};
      meetingSize(project,update);tx.update(ref,update);return {workbench};
    });
  }
  if(action==='meetings.document'){
    object(input,['projectId','meetingId','op','documentId','documentRevision','title','text','base','source','sourceFile']);
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{const p=(await tx.get(ref)).data();joined(p,uid);if(p.openingMeeting?.phase!=='active'||p.openingMeeting.id!==input.meetingId)error('failed-precondition','진행 중인 회의를 확인해 주세요.');
      let notes;try{notes=changeDocument(p.meetingNotes?.meetingId===input.meetingId?p.meetingNotes:{meetingId:input.meetingId,revision:0,text:''},input);}catch(e){error('failed-precondition',e.message);}
      meetingSize(p,{meetingNotes:notes});tx.update(ref,{meetingNotes:notes,updatedAt:Date.now()});return {notes};});
  }
  if(action==='meetings.notes'){
    object(input,['projectId','meetingId','expectedRevision','base','text']);
    if(typeof input.text!=='string'||input.text.length>20000||input.base!==undefined&&(typeof input.base!=='string'||input.base.length>20000)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','회의 문서를 확인해 주세요.');
    const id=projectId(input.projectId),ref=db.doc(`tmgo_projects/${id}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);const meeting=project.openingMeeting;
      if(meeting?.phase!=='active'||meeting.id!==input.meetingId)error('failed-precondition','진행 중인 회의에서만 함께 적을 수 있어요.');
      const current=project.meetingNotes?.meetingId===meeting.id?project.meetingNotes:{meetingId:meeting.id,revision:0,text:''};
      if(current.revision!==input.expectedRevision&&input.base===undefined)error('failed-precondition','다른 팀원이 수정했어요. 다시 열어 주세요.');
      if(current.documents)error('failed-precondition','문서별 편집으로 바뀌었어요. 화면을 새로 열어 주세요.');
      const text=current.revision===input.expectedRevision?input.text:mergeText(input.base,input.text,current.text);if(text.length>20000)error('invalid-argument','회의 문서는 20,000자까지 적을 수 있어요.');
      const notes={meetingId:meeting.id,revision:current.revision+1,text};tx.update(ref,{meetingNotes:notes,updatedAt:Date.now()});return {notes};
    });
  }
  // 반박하기: a member writes the question a node has to answer. It goes straight into the topics to prepare (agendaPlan) as a
  // 반박 대응 card. It does not change the map, so the map revision and current recommendations stay as they are.
  if(action==='map.rebuttal'){
    object(input,['projectId','op','nodeId','rebuttalId','question']);
    if(!['raise','edit','withdraw'].includes(input.op))error('invalid-argument','재논의 동작을 확인해 주세요.');
    if(input.op!=='withdraw'&&(typeof input.question!=='string'||!input.question.trim()||input.question.length>500))error('invalid-argument','재논의 질문을 적어 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);const now=Date.now(),rebuttals={...project.mapRebuttals},plan=project.agendaPlan||{revision:0,choices:{}},choices={...plan.choices};let entry;
      if(input.op==='raise'){
        const node=projectGraph(project).nodes.find(n=>n.id===input.nodeId&&!n.temporary&&!['memo','question'].includes(n.kind));if(!node)error('invalid-argument','재논의할 노드를 골라 주세요.');
        if(openRebuttals(rebuttals).length>=50)error('resource-exhausted','열린 재논의는 50개까지 둘 수 있어요.');
        if(Object.values(choices).filter(c=>c==='queued').length>=20)error('resource-exhausted','준비할 안건은 한 번에 20개까지 담을 수 있습니다.');
        const id='rb'+randomBytes(8).toString('hex');entry={id,nodeId:node.id};rebuttals[id]={nodeId:node.id,question:input.question.trim(),outcome:'discuss',sources:rebuttalIds(node),by:uid,createdAt:now,updatedAt:now};choices[`rebut:${id}`]='queued';
      }else{
        const id=input.rebuttalId,r=typeof id==='string'&&rebuttals[id];if(!r||r.outcome!=='discuss')error('invalid-argument','재논의를 찾지 못했어요.');
        if(r.by!==uid&&project.ownerId!==uid)error('permission-denied','올린 사람이나 소유자만 재논의를 바꿀 수 있어요.');
        if(choices[`rebut:${id}`]==='started')error('failed-precondition','회의에 올라간 재논의는 바꿀 수 없어요.');
        entry={id,nodeId:r.nodeId||id};
        if(input.op==='edit')rebuttals[id]={...r,question:input.question.trim(),updatedAt:now};else{delete rebuttals[id];delete choices[`rebut:${id}`];}
      }
      const agendaPlan={...plan,revision:plan.revision+1,choices},update={mapRebuttals:rebuttals,agendaPlan,updatedAt:now,...logged(project,uid,now,{type:'node.rebuttal',op:input.op,rebuttalId:entry.id,nodeId:entry.nodeId,...(input.op==='withdraw'?{}:{question:input.question.trim()})})};
      meetingSize(project,update);tx.update(ref,update);return {map:mapState({...project,...update}),plan:agendaPlan};
    });
  }
  if(action==='sources.dismissQuestion'){
    object(input,['projectId','id','restore']);if(typeof input.id!=='string'||!/^[\w:.-]{1,300}$/.test(input.id)||input.restore!==undefined&&typeof input.restore!=='boolean')error('invalid-argument','질문을 확인해 주세요.');
    const id=projectId(input.projectId),ref=db.doc(`tmgo_projects/${id}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      // Ignoring is not deleting: an ignored question can be brought back. It changes no map, so recommendations stay current.
      const kept=(project.dismissedQuestions||[]).filter(k=>k!==input.id),update={dismissedQuestions:input.restore?kept:[...kept,input.id].slice(-200),updatedAt:Date.now()};
      tx.update(ref,update);const next={...project,...update};return {map:mapState(next),dismissedQuestions:next.dismissedQuestions};
    });
  }
  if(action==='project-data.save'||action==='sources.save'){
    object(input,['projectId','expectedRevision',...(action==='sources.save'?['sourceId','material']:['kind','value',...(['outline','qa'].includes(input.kind)?['base']:[]),...(input.kind==='outline'?['outlineId']:[])])]);
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','저장 버전을 확인해 주세요.');
    const id=projectId(input.projectId),ref=db.doc(`tmgo_projects/${id}`);let saved=null;
    const result=await db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);let update,updatedSourceId;
      if(action==='sources.save'){
        const previous=input.sourceId&&resourceCatalog(project).find(s=>s.id===input.sourceId);
        if(input.sourceId&&!previous)error('not-found','자료를 찾지 못했어요.');
        if((previous?.revision||0)!==input.expectedRevision)error('failed-precondition','자료가 바뀌었어요. 다시 열어 주세요.');
        object(input.material,['title','text','blocks','category','question']);
        // category:null hands the material back to 자동 분류; leaving it out keeps an earlier manual choice (older clients).
        const handedBack=input.material.category===null;if(handedBack)delete input.material.category;const material=materialsInput([input.material],1)[0];if(!handedBack&&!material.category&&previous?.material.category&&(previous.material.category.manual||isDeepStrictEqual(previous.material.blocks,material.blocks)&&String(previous.material.text||'')===String(material.text||'')))material.category=previous.material.category;
        if(input.material.title===undefined&&previous?.material.title)material.title=previous.material.title;
        for(const block of material.blocks)if(block.file&&!block.file.path.startsWith(`projects/${id}/files/${uid}/`)&&!previous?.material.blocks.some(b=>b.file?.path===block.file.path&&b.file.size===block.file.size&&b.file.type===block.file.type))error('permission-denied','프로젝트에 올린 파일을 골라 주세요.');
        const sourceId=previous?.id||'source:'+randomBytes(12).toString('hex');updatedSourceId=sourceId;
        update={resources:{...project.resources,[sourceId]:{material,revision:input.expectedRevision+1}},mapRevision:(project.mapRevision||0)+1,updatedAt:Date.now()};
      }else{
        if(!['board','outline','qa'].includes(input.kind))error('invalid-argument','화면을 확인해 주세요.');
        // Slides saved from an older version are merged slide by slide with what teammates saved since (base = where this save started).
        const outlineId=input.kind==='outline'?input.outlineId||'':'',outline=input.kind==='outline'?outlineDocument(project.outline,outlineId):null;
        if(outlineId&&!validOutlineId(outlineId))error('invalid-argument','개요를 확인해 주세요.');
        const revision=(input.kind==='outline'?outline:project[input.kind])?.revision||0,stale=revision!==input.expectedRevision;
        if(outlineId&&!outline&&(!input.value?.name||Object.keys(project.outline?.documents||{}).length>=12))error('failed-precondition','개요를 찾을 수 없거나 만들 수 있는 개요가 가득 찼어요.');
        if(stale&&!(['outline','qa'].includes(input.kind)&&Array.isArray(input.base)&&input.base.length<=60&&input.base.every(s=>s&&typeof s==='object'&&typeof s.id==='string')&&Array.isArray(input.kind==='qa'?input.value?.items:input.value?.sections)))error('failed-precondition','다른 팀원이 수정했어요. 다시 열어 주세요.');
        let stored=input.value;
        if(input.kind==='board'){
          stored=scheduleInput(input.value);if(!stored)error('invalid-argument','일정과 조건을 확인해 주세요.');
          // Older schedule clients cannot erase planning data. Only the owner approves or changes goal conditions.
          const old=project.board||{};if(stored.purpose===undefined&&old.purpose!==undefined)stored.purpose=old.purpose;if(stored.purpose!==old.purpose&&project.ownerId!==uid)error('permission-denied','소유자만 프로젝트 목적을 바꿀 수 있어요.');if(old.goals?.some(g=>g.eventId&&!stored.events.some(e=>e.id===g.eventId)&&stored.goals===undefined))error('failed-precondition','이 일정에 연결된 준비 목표의 날짜를 먼저 바꿔 주세요.');if(stored.goals===undefined&&old.goals)Object.assign(stored,{goals:old.goals,focusGoalId:old.focusGoalId||null});
          // The route edits travel with the board; a client that does not send them keeps them, and only the owner changes them.
          if(stored.route===undefined&&old.route)stored.route=old.route;if(!isDeepStrictEqual(stored.route||null,old.route||null)&&project.ownerId!==uid)error('permission-denied','소유자만 논의 경로를 바꿀 수 있어요.');
          if(!isDeepStrictEqual([stored.goals||[],stored.focusGoalId||null],[old.goals||[],old.focusGoalId||null])){
            if(project.ownerId!==uid)error('permission-denied','소유자만 준비 목표를 정하거나 확인할 수 있어요.');
            for(const goal of stored.goals||[])for(const c of goal.checks){const previous=old.goals?.find(g=>g.id===goal.id)?.checks.find(x=>x.type===c.type);
              if(c.confirmation&&!isDeepStrictEqual(c.confirmation,previous?.confirmation)){
                const stamp=goalStamp({map:mapState(project),outline:project.outline,sharedRevision:project.openingSharedRevision||0});if(!isDeepStrictEqual(c.confirmation,stamp))error('failed-precondition','결정이나 슬라이드가 바뀌었어요. 다시 확인해 주세요.');
              }else if(c.confirmation&&(!previous||!isDeepStrictEqual({...c,confirmation:null},{...previous,confirmation:null})))delete c.confirmation;
            }
          }
        }else if(input.kind==='qa'){
          // 예상 질문 문서: questions and answers any member edits; saves from an older version merge question by question.
          object(input.value,['items']);const value=stale?{items:mergeOutline(input.base,input.value.items,project.qa?.items||[])}:input.value;stored=value;
          if(!Array.isArray(value.items)||value.items.length>60)error('invalid-argument','예상 질문은 60개까지 적을 수 있어요.');const ids=new Set();
          for(const item of value.items){object(item,['id','question','answer','from']);if(typeof item.id!=='string'||!/^qa:[a-f\d-]{36}$/.test(item.id)||ids.has(item.id)||typeof item.question!=='string'||item.question.length>500||typeof item.answer!=='string'||item.answer.length>4000||item.from!==undefined&&(typeof item.from!=='string'||!/^[\w:.-]{1,300}$/.test(item.from)))error('invalid-argument','예상 질문을 확인해 주세요.');ids.add(item.id);}
        }else if(input.kind==='outline'&&input.value===null){
          // 보고서 지우기 (2026-11-28, user: "구글 탭처럼 X 도 넣어두고 지울 수 있게"): an added report goes; the first one stays.
          if(!outlineId||!outline)error('failed-precondition','지울 수 있는 보고서를 확인해 주세요.');
          if(stale)error('failed-precondition','다른 팀원이 수정했어요. 다시 열어 주세요.');
          const previous=project.outline||{sections:[],revision:0},documents={...previous.documents};delete documents[outlineId];
          update={outline:{...previous,documents,revision:previous.revision+1},updatedAt:Date.now()};
        }else{
          object(input.value,['sections','name']);
          const value=stale?{...input.value,sections:mergeOutline(input.base,input.value.sections,outline?.sections||[])}:input.value;
          stored={...value,...(value.name===undefined&&outline?.name?{name:outline.name}:{})};
          if(value.name!==undefined){if(typeof value.name!=='string'||!value.name.trim()||value.name.length>100)error('invalid-argument','개요 이름을 확인해 주세요.');stored.name=value.name.trim();}
          if(!Array.isArray(value.sections)||value.sections.length>20)error('invalid-argument','구성은 20개 구역까지 만들 수 있어요.');
          const graph=projectGraph(project),known=new Set([...graph.nodes.map(n=>n.id),...(outline?.sections||[]).flatMap(s=>s.nodeIds)]);
          const sources=new Set(resourceCatalog(project).map(s=>s.id)),ids=new Set();for(const section of value.sections){object(section,['id','title','nodeIds','kind','sourceIds','memo']);if(!validSlideKind(section.kind)||section.memo!==undefined&&(typeof section.memo!=='string'||section.memo.length>4000)||section.sourceIds!==undefined&&(!Array.isArray(section.sourceIds)||section.sourceIds.length>20||new Set(section.sourceIds).size!==section.sourceIds.length||section.sourceIds.some(id=>!sources.has(id))))error('invalid-argument','슬라이드 종류와 자료를 확인해 주세요.');if(typeof section.id!=='string'||!/^section:[a-f\d-]{36}$/.test(section.id)||ids.has(section.id)||section.title!==undefined&&(typeof section.title!=='string'||section.title.length>100)||!Array.isArray(section.nodeIds)||section.nodeIds.length>60||new Set(section.nodeIds).size!==section.nodeIds.length||section.nodeIds.some(id=>!known.has(id)))error('invalid-argument','구성에 넣을 노드를 확인해 주세요.');ids.add(section.id);}
          stored.sections=stored.sections.map(section=>({...section,title:section.title?.trim()?section.title:''}));
        }
        if(input.value!==null){
        const previous=project.outline||{sections:[],revision:0};
        const nextOutline=outlineId?{...previous,defaultRevision:outlineDocument(previous).revision,documents:{...previous.documents,[outlineId]:{...stored,revision:revision+1}},revision:previous.revision+1}:
          {...previous,...stored,revision:previous.revision+1,...(previous.documents?{defaultRevision:revision+1}:{})};
        update={[input.kind]:input.kind==='outline'?nextOutline:{...stored,revision:revision+1},updatedAt:Date.now()};
        }
      }
      meetingSize(project,update);tx.update(ref,update);const next={...project,...update};if(update.outline||update.qa)saved=next;return {...(updatedSourceId?{sourceId:updatedSourceId}:{}),board:next.board||null,outline:next.outline||null,qa:next.qa||null,resources:resourceCatalog(next),map:mapState(next)};
    });
    if(saved)await syncLive(services,id,saved);
    return result;
  }
  if(action==='projects.create') {
    object(input,['name','projectType','requestId','preparationGoal','initialBoard']);
    const name=required(input.name,'프로젝트 이름',100);
    const kind=projectKind(input.projectType);
    if(!kind)error('invalid-argument','게임 또는 문제 해결 중 만들 SW의 종류를 선택해 주세요.');
    if(typeof input.requestId!=='string'||!/^\w{8}-\w{4}-4\w{3}-[89ab]\w{3}-\w{12}$/i.test(input.requestId))error('invalid-argument','생성 요청을 다시 시작해 주세요.');
    const goals=input.preparationGoal===undefined?null:goalsInput([input.preparationGoal],[]);
    if(input.preparationGoal!==undefined&&(!goals||kind.id!=='problem-solving'||goals[0].checks.some(c=>c.confirmation)))error('invalid-argument','준비 목표를 확인해 주세요.');
    let initialBoard=null;
    if(input.initialBoard!==undefined){
      object(input.initialBoard,['events','goals','focusGoalId','purpose']);initialBoard=scheduleInput({...input.initialBoard,conditions:[]});
      if(!initialBoard||!initialBoard.goals||input.preparationGoal!==undefined||kind.id!=='problem-solving'||initialBoard.goals.some(g=>g.checks.some(c=>c.confirmation)))error('invalid-argument','목표와 일정을 확인해 주세요.');
    }
    const creationSetupHash=initialBoard?hash(JSON.stringify([initialBoard.events.map(e=>[e.id,e.title,e.date]),initialBoard.goals.map(g=>[g.id,g.kind,g.title,g.eventId,g.checks.map(c=>[c.type,c.required,c.scope,c.text??null])]),initialBoard.focusGoalId,...(initialBoard.purpose!==undefined?[initialBoard.purpose]:[])])):null;
    const goal=goals?.[0],creationGoalHash=goal?hash(JSON.stringify({id:goal.id,kind:goal.kind,title:goal.title,eventId:goal.eventId,checks:goal.checks.map(c=>({type:c.type,required:c.required,scope:c.scope,text:c.text??null}))})):null;
    const id=hash(`${uid}:${input.requestId}`).slice(0,32),ref=db.doc(`tmgo_projects/${id}`);
    return db.runTransaction(async tx=>{
      const previous=(await tx.get(ref)).data();
      if(previous?.deletedAt)error('failed-precondition','삭제한 프로젝트입니다.');
      if(previous){if(previous.ownerId!==uid||previous.name!==name||previous.projectType!==kind.id||(previous.creationGoalHash||null)!==creationGoalHash||(previous.creationSetupHash||null)!==creationSetupHash)error('already-exists','이미 처리된 생성 요청입니다.');return {project:summary(id,previous)};}
      const now=Date.now(),project={name,projectType:kind.id,ownerId:uid,memberIds:[uid],createdAt:now,updatedAt:now,activeInviteHash:null,...(initialBoard?{creationSetupHash,board:{revision:1,...initialBoard}}:goal?{creationGoalHash,board:{revision:1,events:[],conditions:[],goals:[goal],focusGoalId:goal.id}}:{})};
      tx.create(ref,project);return {project:summary(id,project)};
    });
  }
  if(action==='projects.rename'){
    object(input,['projectId','name','expectedRevision']);const name=required(input.name,'프로젝트 이름',100),ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','프로젝트 버전을 확인해 주세요.');
    return db.runTransaction(async tx=>{const project=(await tx.get(ref)).data();joined(project,uid);
      if(project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 이름을 바꿀 수 있습니다.');
      if((project.accessRevision||0)!==input.expectedRevision)error('failed-precondition','프로젝트가 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
      if(project.name===name)return {project:summary(ref.id,project)};
      const update={name,accessRevision:input.expectedRevision+1,updatedAt:Date.now()};tx.update(ref,update);return {project:summary(ref.id,{...project,...update})};
    });
  }
  if(['projects.leave','projects.remove','projects.delete'].includes(action)){
    object(input,['projectId','expectedRevision',...(action==='projects.delete'?['confirmation']:action==='projects.remove'?['memberUid']:[])]);
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','프로젝트 버전을 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    const result=await db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();
      joined(project,uid);
      if(action==='projects.leave'&&project.ownerId===uid)error('failed-precondition','소유권을 다른 팀원에게 넘긴 뒤 프로젝트에서 나갈 수 있습니다.');
      if(action==='projects.delete'&&project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 삭제할 수 있습니다.');
      if(action==='projects.remove'&&project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 팀원을 내보낼 수 있습니다.');
      if((project.accessRevision||0)!==input.expectedRevision)error('failed-precondition','프로젝트의 참여 상태가 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
      const now=Date.now(),accessRevision=input.expectedRevision+1;
      if(action==='projects.remove'){
        if(typeof input.memberUid!=='string'||input.memberUid===uid||!project.memberIds.includes(input.memberUid))error('invalid-argument','내보낼 팀원을 확인해 주세요.');
        const update={memberIds:project.memberIds.filter(id=>id!==input.memberUid),removedMembers:{...project.removedMembers,[input.memberUid]:now},accessRevision,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {project:summary(ref.id,{...project,...update})};
      }
      if(action==='projects.leave'){tx.update(ref,{memberIds:project.memberIds.filter(id=>id!==uid),accessRevision,updatedAt:now});return {left:true};}
      if(typeof input.confirmation!=='string'||input.confirmation!==project.name)error('invalid-argument','프로젝트 이름을 정확히 입력해 주세요.');
      // Deletion revokes membership immediately, including Storage access. There is no restore path.
      // Soft delete: the document, its log and work records stay unreadable (no members). AI connections are revoked
      // outright so no token or refresh token outlives the project.
      for(const t of Object.values(project.mcpTokens||{}))if(t?.hash)tx.delete(db.doc(`tmgo_mcp_tokens/${t.hash}`));
      tx.update(ref,{deletedAt:now,memberIds:[],activeInviteHash:null,accessRevision,updatedAt:now,mcpTokens:{}});return {deleted:true};
    });
    // Whoever left or was removed loses live access right away.
    await syncLive(services,ref.id,(await ref.get()).data());
    return result;
  }
  if(action==='projects.transfer'){
    object(input,['projectId','newOwnerUid','expectedRevision']);
    const id=projectId(input.projectId),newOwnerUid=required(input.newOwnerUid,'새 소유자',128),ref=db.doc(`tmgo_projects/${id}`);
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','프로젝트 버전을 확인해 주세요.');
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      if(project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 소유권을 넘길 수 있습니다.');
      if((project.accessRevision||0)!==input.expectedRevision)error('failed-precondition','프로젝트의 참여 상태가 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
      if(newOwnerUid===uid||!project.memberIds.includes(newOwnerUid))error('invalid-argument','다른 프로젝트 팀원을 선택해 주세요.');
      const update={ownerId:newOwnerUid,accessRevision:input.expectedRevision+1,updatedAt:Date.now()};
      tx.update(ref,update);return {project:summary(id,{...project,...update})};
    });
  }
  if(action==='projects.get') {
    object(input,['projectId']);
    const id=projectId(input.projectId),project=(await db.doc(`tmgo_projects/${id}`).get()).data();joined(project,uid);
    // Opening a project keeps its live copy in step (this is how a new member, or an older project, gets one).
    await syncLive(services,id,project);
    const people=await db.getAll(...project.memberIds.map(id=>db.doc(`tmgo_profiles/${id}`)));
    const kind=projectKind(project.projectType);
    // AI work (mcp-work.mjs): recent records, conflicts, summary and the caller's own MCP connections.
    // Opening a project is where a person's own AI connection points next (mcp.mjs reads activeProject).
    let own={};try{const ownRef=db.doc(`tmgo_private/${uid}`);own=(await ownRef.get())?.data?.()||{};if(own.activeProject!==id)await ownRef.set({activeProject:id},{merge:true});}catch{}
    const work=await workView(db,id,project,uid,own).catch(()=>null);
    // 발표 조건 (deck-brief.mjs) and what kordoc read from its templates, for the slide tab's preview.
    const templatePaths=[...new Set([project.deckBrief,...Object.values(project.outlineBriefs||{})].flatMap(b=>['ppt','report'].map(k=>b?.[k]?.template?.path)).filter(Boolean))];
    const deckFiles=Object.fromEntries((await Promise.all(templatePaths.map(path=>db.doc(`tmgo_projects/${id}/deckFiles/${fileKey(path)}`).get().then(s=>[path,s.data?.()]).catch(()=>[path,null]))))
      .filter(([,d])=>d?.markdown).map(([path,d])=>[path,{markdown:d.markdown.slice(0,4000),cut:!!d.cut||d.markdown.length>4000,fileType:d.fileType||'',pages:d.pages||null}]));
    return {project:summary(id,project),opening:kind?{prepTopics:project.prepTopics||{},decks:resultFiles(project.decks),deckBrief:project.deckBrief||null,outlineBriefs:project.outlineBriefs||{},deckFiles,work,upkeep:upkeepCards(project,{records:work?.records||[]}),meetingWorkbench:project.meetingWorkbench?.meetingId===project.openingMeeting?.id?project.meetingWorkbench:null,meetingNotes:project.meetingNotes?.meetingId===project.openingMeeting?.id?project.meetingNotes:null,qa:project.qa||null,recommendationWeights:validWeights(project.recommendationWeights)?project.recommendationWeights:DEFAULT_WEIGHTS,dismissedQuestions:project.dismissedQuestions||[],agendaRecommendations:project.agendaRecommendations||null,questionSuggestions:project.questionSuggestions||null,board:project.board||null,outline:project.outline||null,resources:resourceCatalog(project),schema:'purpose-v1',roundId:project.openingRoundId||null,agenda:project.openingAgenda||null,agendas:projectAgendas(project),plan:project.agendaPlan||{revision:0,choices:{}},phase:openingPhase(project),question:currentQuestion(project),requirements:{revision:project.openingRequirements?.revision||0,items:projectScope(project),...(project.openingRequirements?.startedAt?{startedAt:project.openingRequirements.startedAt}:{})},answers:projectAnswers(project).filter(a=>a.uid===uid&&!a.shared),collaborations:projectAnswers(project).filter(a=>a.shared),preparations:project.memberIds.flatMap(author=>{const answers=meetingAnswers(project).filter(a=>a.uid===author);return answers.length?answers.map(a=>({uid:author,...(a.proposalId?{proposalId:a.proposalId}:{}),...(a.agendaId?{agendaId:a.agendaId}:{}),stage:a.preparation?.stage||'write',revision:a.revision,missingRequired:!!missingPreparation(a.preparation,a.content,answerRequirements(project,a)).length})): [{uid:author,stage:'write',revision:0}];}).concat(projectAnswers(project).filter(a=>a.shared).map(a=>({uid:a.uid,shared:true,proposalId:a.proposalId,agendaId:a.agendaId,stage:(!a.ideaId||a.preparation.stage==='ready')&&sharedPreparationReady(a,answerAgenda(project,a),project.openingRequirements)?'ready':'write',revision:a.revision,missingRequired:!!missingPreparation(a.preparation,a.content,answerRequirements(project,a)).length}))),meeting:project.openingMeeting||null,map:mapState(project),history:Object.values(project.openingMeetings||{}).sort((a,b)=>b.completedAt-a.completedAt),sharedRevision:project.openingSharedRevision||0,sharedMappings:Object.values(project.openingSharedMappings||{}),mappings:Object.values(project.openingMappings||{}).filter(m=>m.uid===uid)}:null,members:people.filter(p=>p.exists).map(p=>({uid:p.id,...sharedProfile(p.data()),role:p.id===project.ownerId?'owner':'member'}))};
  }
  if(action==='text.structure'){
    object(input,['projectId','text','role']);if(!structureInput(input.text,input.role))error('invalid-argument','정리할 내용을 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`),p=(await ref.get()).data();joined(p,uid);
    // A published claim has one reading preview for everyone; private draft excerpts remain account-scoped.
    const visible=[...projectGraph(p).nodes,...(p.openingMeeting?.phase==='active'?meetingGraph(p).nodes:[])],shared=visible.some(n=>!n.temporary&&nodeRole(n)===input.role&&(n.material&&n.originalContent===undefined?materialPage(n.material)?.text||'':n.content)===input.text);
    const key=structureKey(shared?'shared':'private:'+uid,input.role,input.text),cached=p.nodePreviewCache?.[key];if(cached?.version===STRUCTURE_VERSION)return {preview:cached,cached:true};
    if(!services.structure)error('failed-precondition','자동 정리 연결을 확인해 주세요.');
    // shortcut: a shared monthly character budget bounds MVP spend; tune from actual usage before expanding it.
    const month=scheduleDate().slice(0,7),budget=db.doc(`tmgo_limits/${hash('structure-month:'+month)}`);
    await db.runTransaction(async tx=>{const current=(await tx.get(budget)).data(),used=current?.characters||0;if(used+input.text.length>500000)error('resource-exhausted','이번 달 자동 정리 사용량에 도달했어요. 원문은 계속 볼 수 있어요.');const [year,m]=month.split('-').map(Number);tx.set(budget,{characters:used+input.text.length,cleanupAt:Timestamp.fromMillis(Date.UTC(year,m+1,1))});});
    let result;try{result=await services.structure(input.text,input.role);result={...structureResult({headline:result.headline,sections:result.sections},input.text),model:String(result.model||'').slice(0,80)};}catch{error('unavailable','자동 정리를 불러오지 못했어요. 원문은 그대로 있어요.');}
    const preview=await db.runTransaction(async tx=>{const current=(await tx.get(ref)).data();joined(current,uid);if(current.nodePreviewCache?.[key]?.version===STRUCTURE_VERSION)return current.nodePreviewCache[key];const entries=Object.entries({...current.nodePreviewCache,[key]:result}).slice(-60);while(entries.length&&Buffer.byteLength(JSON.stringify({...current,nodePreviewCache:Object.fromEntries(entries)}),'utf8')>786432)entries.shift();if(entries.length)tx.update(ref,{nodePreviewCache:Object.fromEntries(entries)});return result;});
    return {preview,cached:preview!==result};
  }
  if(action==='text.translate'){
    object(input,['projectId','texts','language']);if(!translationInput(input.texts,input.language))error('invalid-argument','번역할 내용과 언어를 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);joined((await ref.get()).data(),uid);
    if(!services.translate)error('failed-precondition','번역 연결을 확인해 주세요.');
    // shortcut: shared MVP translation budget; raise only after reviewing actual usage and billing.
    const month=scheduleDate().slice(0,7),budget=db.doc(`tmgo_limits/${hash('translation-month:'+month)}`),characters=input.texts.reduce((n,t)=>n+t.length,0);
    await db.runTransaction(async tx=>{const current=(await tx.get(budget)).data(),used=current?.characters||0;if(used+characters>500000)error('resource-exhausted','이번 달 번역 사용량에 도달했어요. 원문은 계속 볼 수 있어요.');const [year,m]=month.split('-').map(Number);tx.set(budget,{characters:used+characters,cleanupAt:Timestamp.fromMillis(Date.UTC(year,m+1,1))});});
    let texts;try{texts=await services.translate(input.texts,input.language);}catch{error('unavailable','번역을 불러오지 못했어요. 원문을 표시합니다.');}
    joined((await ref.get()).data(),uid);
    if(!Array.isArray(texts)||texts.length!==input.texts.length||texts.some(t=>typeof t!=='string'||t.length>20000))error('internal','번역 결과를 확인하지 못했어요.');
    return {texts,language:input.language};
  }
  // The owner sets how much 목표·마감·필요 count; the last evaluated options are re-ranked without another model call.
  if(action==='agendas.weights'){
    object(input,['projectId','weights']);if(!validWeights(input.weights))error('invalid-argument','세 기준의 비중을 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`),weights=Object.fromEntries(WEIGHT_KEYS.map(k=>[k,input.weights[k]]));
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      const recommendations=reweighAgendas(project.agendaRecommendations,weights),update={recommendationWeights:weights,...(recommendations?{agendaRecommendations:recommendations}:{}),updatedAt:Date.now()};
      tx.update(ref,update);return {weights,recommendations:recommendations||project.agendaRecommendations||null};
    });
  }
  if(action==='agendas.recommend'){
    object(input,['projectId','expectedRevision','boardRevision','meetingRevision','planRevision','force','offset']);const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    const snapshot=p=>({today:scheduleDate(),sharedRevision:p.openingSharedRevision||0,resources:resourceCatalog(p),outline:p.outline||null,schema:'purpose-v1',roundId:p.openingRoundId||null,requirementsRevision:p.openingRequirements?.revision||0,agendas:projectAgendas(p),sharedMappings:Object.values(p.openingSharedMappings||{}),answers:[],map:mapState(p),board:p.board||null,history:Object.values(p.openingMeetings||{}).sort((a,b)=>b.completedAt-a.completedAt).slice(0,3),meeting:p.openingMeeting||null,plan:p.agendaPlan||{revision:0,choices:{}}});
    const check=p=>{joined(p,uid);if(p.openingMeeting?.phase==='active')error('failed-precondition','회의를 마친 뒤 다음 안건을 추천받을 수 있어요.');if([input.expectedRevision,input.boardRevision,input.meetingRevision,input.planRevision].some(v=>!Number.isSafeInteger(v)||v<0)||input.expectedRevision!==(p.mapRevision||0)||input.boardRevision!==(p.board?.revision||0)||input.meetingRevision!==(p.openingMeeting?.revision||0)||input.planRevision!==(p.agendaPlan?.revision||0))error('failed-precondition','맵이나 논의가 바뀌었어요. 다시 요청해 주세요.');};
    if(input.offset!==undefined&&(!Number.isSafeInteger(input.offset)||input.offset<0||input.offset>10000))error('invalid-argument','추천 범위를 확인해 주세요.');
    if(input.force!==undefined&&typeof input.force!=='boolean')error('invalid-argument','추천 요청을 확인해 주세요.');
    const project=(await ref.get()).data();check(project);const state=snapshot(project),fingerprint=hash(JSON.stringify(state));
    const offset=project.agendaRecommendations?.programVersion===DISCUSSION_CATALOG.recommendation.version&&project.agendaRecommendations?.fingerprint===fingerprint?input.offset||0:0;
    if(project.agendaRecommendations?.programVersion===DISCUSSION_CATALOG.recommendation.version&&!input.force&&!project.agendaRecommendations?.fallback&&(project.agendaRecommendations.sharedRevision||0)===state.sharedRevision&&(project.agendaRecommendations?.candidateOffset||0)===offset&&project.agendaRecommendations?.fingerprint===fingerprint)return {recommendations:project.agendaRecommendations,cached:true};
    if(!services.recommendAgendas)error('failed-precondition','안건 추천 함수 설정을 확인해 주세요.');
    const result=await services.recommendAgendas(state,project.projectType,offset,validWeights(project.recommendationWeights)?project.recommendationWeights:DEFAULT_WEIGHTS),allowed=new Set(agendaCandidates(state,project.projectType).map(c=>c.id));
    if(!Array.isArray(result.cards)||result.cards.length>5||new Set(result.cards.map(c=>c.id)).size!==result.cards.length||result.cards.some(c=>!allowed.has(c.id)||typeof c.reason!=='string'||c.reason.length>500||!Number.isFinite(c.score)||c.score<0||c.score>1||!['jev','structure'].includes(c.origin)||c.checks!==undefined&&(!Array.isArray(c.checks)||c.checks.length>12||c.checks.some(k=>!Object.hasOwn(DISCUSSION_CATALOG.recommendation.checks,k)))||c.parts!==undefined&&!validParts(c.parts)))error('internal','추천 결과를 확인하지 못했어요.');
    if(result.solver?.options!==undefined&&(!Array.isArray(result.solver.options)||result.solver.options.length>16||![3,5].includes(result.solver.limit)||result.solver.options.some(o=>!allowed.has(o.id)||typeof o.group!=='string'||o.group.length>300||!Array.isArray(o.blocked)||o.blocked.some(k=>typeof k!=='string'||k.length>40)||!validParts(o.parts)||typeof o.reason!=='string'||o.reason.length>500||!Number.isFinite(o.score)||o.score<0||o.score>1||!['jev','structure'].includes(o.origin)||!Array.isArray(o.checks)||o.checks.length>12||o.checks.some(k=>!Object.hasOwn(DISCUSSION_CATALOG.recommendation.checks,k)))))error('internal','추천 결과를 확인하지 못했어요.');
    if(result.solver&&(!Array.isArray(result.solver.decisions)||result.solver.decisions.length>16||result.solver.decisions.some(d=>!allowed.has(d.id)||typeof d.selected!=='boolean'||!Array.isArray(d.blockedBy)||d.blockedBy.some(k=>typeof k!=='string'||!Object.hasOwn(DISCUSSION_CATALOG.recommendation.checks,k.replace(/-unknown$/,''))))))error('internal','추천 결과를 확인하지 못했어요.');
    return db.runTransaction(async tx=>{const current=(await tx.get(ref)).data();check(current);if(hash(JSON.stringify(snapshot(current)))!==fingerprint)error('failed-precondition','맵이나 논의가 바뀌었어요. 다시 요청해 주세요.');const recommendations={...(result.solver?{solver:result.solver}:{}),today:state.today,sharedRevision:state.sharedRevision,outlineRevision:current.outline?.revision||0,cards:result.cards,model:result.model||null,programId:result.programId,programVersion:result.programVersion,fallback:!!result.fallback,evaluated:result.evaluated,available:result.available,candidateOffset:result.candidateOffset||0,nextOffset:result.nextOffset??null,fingerprint,roundId:current.openingRoundId||null,requirementsRevision:current.openingRequirements?.revision||0,mapRevision:input.expectedRevision,boardRevision:input.boardRevision,meetingRevision:input.meetingRevision,meetingId:current.openingMeeting?.id||null};const update={agendaRecommendations:recommendations,updatedAt:Date.now()};meetingSize(current,update);tx.update(ref,update);return {recommendations};});
  }
  if(action==='questions.recommend'){
    object(input,['projectId','nodeId','expectedRevision','boardRevision']);const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    const check=project=>{joined(project,uid);if(input.expectedRevision!==(project.mapRevision||0)||input.boardRevision!==(project.board?.revision||0))error('failed-precondition','결정이나 제약조건이 바뀌었어요. 다시 요청해 주세요.');};
    const project=(await ref.get()).data();check(project);if(!services.recommendQuestions)error('failed-precondition','질문 추천을 연결하지 못했어요.');
    const graph=projectGraph(project),graphHash=hash(JSON.stringify(graph)),result=await services.recommendQuestions(graph,input.nodeId,project.board);
    return db.runTransaction(async tx=>{const current=(await tx.get(ref)).data();check(current);if(hash(JSON.stringify(projectGraph(current)))!==graphHash)error('failed-precondition','결정이나 제약조건이 바뀌었어요. 다시 요청해 주세요.');const questionSuggestions={model:result.model||null,programId:result.programId||null,programVersion:result.programVersion||null,graphHash,mapRevision:input.expectedRevision,boardRevision:input.boardRevision,cards:result.cards};const update={questionSuggestions};meetingSize(current,update);tx.update(ref,update);return {...result,questionSuggestions};});
  }
  // 정하기 in a meeting (2026-11-20, user: 정했는데 맵에 아무것도 안 생김): the decision becomes a node of the topic's kind under
  // its target right away. The topic is rebuilt here from the map, so the browser names only which topic and what was decided.
  if(action==='map.decide'){
    object(input,['projectId','expectedRevision','topicId','text']);
    if(typeof input.topicId!=='string'||input.topicId.length>300||typeof input.text!=='string'||!input.text.trim()||input.text.length>4000)error('invalid-argument','정한 것을 적어 주세요.');
    const id=projectId(input.projectId),ref=db.doc(`tmgo_projects/${id}`);
    // What was prepared for the topic (research, a teammate's notes or files, an AI's prep) goes with the decision as its
    // 관련 자료 (2026-11-21, user: "맥락이 잘 그게 이어져야 하는건데"), so the map shows why it was decided. At most five.
    const prepared=(await ref.collection('workRecords').where('topic','==',input.topicId).get()).docs.map(d=>({id:d.id,...d.data()})).slice(0,5);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision!==(project.mapRevision||0))error('failed-precondition','맵이 바뀌었어요. 새로고침 뒤 다시 정해 주세요.');
      const card=topics(project).find(c=>c.id===input.topicId);
      if(!card)error('failed-precondition','이 주제가 지금 없어요. 새로고침해 주세요.');
      if(!NODE_TYPES.nodes[card.role])error('invalid-argument','이 주제는 맵에 남기지 않고 회의 문서에만 적어요.');
      const graph=projectGraph(project);if(card.targetId&&!graph.nodes.some(n=>n.id===card.targetId))error('failed-precondition','이 주제의 대상이 맵에 없어요.');
      if(Object.keys(project.mapNodes||{}).length>=300)error('resource-exhausted','맵에 추가한 노드가 너무 많습니다.');
      const now=Date.now(),nodeId='added:'+randomBytes(12).toString('hex'),meetingId=project.openingMeeting?.phase==='active'?project.openingMeeting.id:null;
      const node={role:card.role,content:input.text.trim(),from:card.targetId?[card.targetId]:[],to:[],by:uid,createdAt:now,topic:card.id,...(meetingId?{meetingId}:{})};
      const evidence=Object.fromEntries(prepared.map(r=>{const text=String(r.summary||'').trim().slice(0,2000)||'준비 자료';
        const urls=[...new Set([...(r.artifacts||[]).map(a=>a?.url),...(r.pages||[]).flatMap(p=>p.sources||[])].filter(u=>typeof u==='string'&&/^https?:\/\//.test(u)&&u.length<=2000))].slice(0,10);
        const body=String(r.details||'').trim().slice(0,4000),blocks=[...(body?[{kind:'quote',quote:body,source:r.human?'팀원이 준비한 글':r.research?'자료조사':'AI 준비 자료'}]:[]),...(r.files||[]).map(f=>({kind:'file',file:f})),...urls.map(url=>({kind:'link',url}))];
        return ['added:'+randomBytes(12).toString('hex'),{role:'evidence',content:text,material:{text,blocks},from:[],to:[nodeId],by:uid,createdAt:now,work:r.id,topic:card.id}];}));
      const update={mapNodes:{...project.mapNodes,[nodeId]:node,...evidence},mapRevision:(project.mapRevision||0)+1,updatedAt:now,...logged(project,uid,now,{type:'node.add',mode:'decide',after:[{id:nodeId,label:card.role,content:node.content.slice(0,120)}]})};
      tx.update(ref,update);return {map:mapState({...project,...update}),nodeId};
    });
  }
  if(['map.material','map.image','map.edit','map.remove','map.memo','map.add','map.link','map.plan','map.judgment','map.review','map.alternative','memos.recommend'].includes(action)){
    object(input,['projectId','expectedRevision','expectedMeetingRevision',...(action==='map.material'?['nodeId','material']:action==='map.image'?['nodeId','index','path','file','roundId','meetingId']:action==='map.edit'?['nodeId','text','original']:action==='map.memo'?['memoId','parentId','content']:action==='map.add'?['mode','nodeId','targetId','role','texts']:action==='map.link'?['op','from','to','newId']:action==='map.review'?['nodeId','choice']:action==='map.judgment'?['nodeId','status']:action==='map.plan'?['nodeId','done']:action==='map.alternative'?['meetingId','set','member','choice']:['nodeId'])]);
    const id=projectId(input.projectId),ref=db.doc(`tmgo_projects/${id}`);
    const check=project=>{joined(project,uid);if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision!==(project.mapRevision||0)||!Number.isSafeInteger(input.expectedMeetingRevision)||input.expectedMeetingRevision!==(project.openingMeeting?.revision||0))error('failed-precondition','맵이나 회의가 바뀌었습니다. 새로고침해 주세요.');};
    if(action==='memos.recommend'){
      const project=(await ref.get()).data();check(project);const graph=editGraph(project,input.nodeId),memo=graph.nodes.find(n=>n.id===input.nodeId&&n.kind==='memo'&&n.content.trim());
      if(!memo)error('invalid-argument','내용이 있는 메모를 선택해 주세요.');
      if(!services.recommendMemo)error('failed-precondition','추천 함수 설정을 확인해 주세요. 직접 논의 종류를 고를 수도 있어요.');
      const result=await services.recommendMemo(graph,memo);check((await ref.get()).data());return result;
    }
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();check(project);const pending=activeTarget(project,input.nodeId||input.memoId);const graph=editGraph(project,input.nodeId||input.memoId),now=Date.now(),next=(project.mapRevision||0)+1;
      let update;
      if(action==='map.review'){
        const node=graph.nodes.find(n=>n.id===input.nodeId&&!n.temporary&&!n.removed&&(n.personal||isReviewable(n)&&judgmentStatus(n,project.mapJudgments?.[n.id])==='pending'));
        if(!node||!['confirm','exclude'].includes(input.choice))error('failed-precondition','이미 확인했거나 없는 결정이에요.');
        if(pending)error('failed-precondition','진행 중인 회의의 결정은 회의에서 확인해 주세요.');
        const review={by:uid,at:now,choice:input.choice},status=input.choice==='confirm'?'confirmed':'excluded';
        update={mapEdits:{...project.mapEdits,[node.id]:{...project.mapEdits?.[node.id],personal:false,review}},
          ...(isReviewable(node)?{mapJudgments:{...project.mapJudgments,[node.id]:{status,by:uid,at:now}}}:input.choice==='exclude'?{mapRemovals:{...project.mapRemovals,[node.id]:{label:node.label||'',content:node.content,by:uid,updatedAt:now}}}:{}),
          ...logged(project,uid,now,{type:'node.review',choice:input.choice,before:snapshot(node),author:node.uid})};
      }else if(action==='map.judgment'){

        const node=graph.nodes.find(n=>n.id===input.nodeId&&isReviewable(n));
        if(!node||typeof input.status!=='string'||!Object.hasOwn(JUDGMENT_STATUS,input.status))error('invalid-argument','결정과 상태를 확인해 주세요.');
        if(pending)error('failed-precondition','진행 중인 회의의 결정은 회의에서 정해 주세요.');
        if(['rejected','alternative'].includes(node.decision?.status))error('failed-precondition','회의에서 뺀 결정은 회의에서 다시 정해 주세요.');
        const previous=judgmentStatus(node,project.mapJudgments?.[node.id]);
        if(previous===input.status&&!node.personal)return {map:mapState(project)};
        // A judgment only its author agreed to (D393) is the team's once someone sets it: it leaves 팀이 함께 확인할 판단.
        const team=node.personal?{mapEdits:{...project.mapEdits,[node.id]:{...project.mapEdits?.[node.id],personal:false,review:{by:uid,at:now,choice:input.status}}}}:{};
        update={mapJudgments:{...project.mapJudgments,[node.id]:{status:input.status,by:uid,at:now}},...team,...logged(project,uid,now,{type:'node.judgment',before:snapshot(node),previous,status:input.status})};
      }else if(action==='map.material'){
        const node=graph.nodes.find(n=>n.id===input.nodeId&&!n.temporary&&!['memo','question'].includes(n.kind));
        if(!node)error('invalid-argument','자료를 연결할 노드를 골라 주세요.');
        const value=input.material;object(value,['text','blocks']);
        if(typeof value.text!=='string'||value.text.length>2000||!Array.isArray(value.blocks)||value.blocks.length>10)error('invalid-argument','자료 내용을 확인해 주세요.');
        const material={text:value.text,blocks:value.blocks.map(blockInput)},old=materialPage(node.material);
        const oldFiles=new Map((old?.blocks||[]).filter(b=>b.file).map(b=>[b.file.path,b.file]));
        for(const block of material.blocks)if(block.file){const previous=oldFiles.get(block.file.path);
          if(previous){if(block.file.size!==previous.size||block.file.type!==previous.type)error('invalid-argument','기존 파일 정보는 이름만 바꿀 수 있어요.');}
          else if(!block.file.path.startsWith(`projects/${id}/files/${uid}/`))error('permission-denied','직접 올린 프로젝트 파일을 골라 주세요.');
        }
        if(nodeRole(node)!=='evidence'){
          if(pending)error('failed-precondition','회의 준비에서 이 답변에 관련 자료를 붙여 주세요.');
          if(!material.text.trim()&&!material.blocks.length)error('invalid-argument','자료를 넣어 주세요.');
          const nodeId='added:'+randomBytes(12).toString('hex'),content=material.text||material.blocks.map(b=>b.file?.name||b.url||b.quote||'').join('\n');
          update={mapNodes:{...project.mapNodes,[nodeId]:{role:'evidence',content,material,from:[],to:[node.id],by:uid,createdAt:now}},...logged(project,uid,now,{type:'node.add',after:[{id:nodeId,label:'자료',content}]})};
          if(Object.keys(update.mapNodes).length>300)error('resource-exhausted','맵에 추가한 노드가 너무 많습니다.');
        }else{
          const edit={material,by:uid,updatedAt:now},empty=!material.text.trim()&&!material.blocks.length&&node.originalContent===undefined,removal={label:node.label||'',content:node.content,by:uid,updatedAt:now};
          if(activeTarget(project,node.id)){const previous=project.openingMeeting,meeting={...previous,...(empty?{removals:{...previous.removals,[node.id]:removal}}:{edits:{...previous.edits,[node.id]:{...previous.edits?.[node.id],...edit}}}),revision:previous.revision+1,updatedAt:now};update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};}
          update={...(empty?{mapRemovals:{...project.mapRemovals,[node.id]:removal}}:{mapEdits:{...project.mapEdits,[node.id]:{...project.mapEdits?.[node.id],...edit}}}),...logged(project,uid,now,{type:empty?'node.remove':'material.edit',before:snapshot(node)})};
        }
        if(!pending&&nodeRole(node)==='evidence'&&project.resources?.['node:'+node.id])update.resources={...project.resources,['node:'+node.id]:{material,revision:project.resources['node:'+node.id].revision+1}};
      }else if(action==='map.image'){
        roundInput(project,input);
        const node=graph.nodes.find(n=>n.id===input.nodeId&&!n.temporary),page=materialPage(node?.material);
        if(!page||!Number.isSafeInteger(input.index)||page.blocks?.[input.index]?.kind!=='image'||page.blocks[input.index].file.path!==input.path)error('failed-precondition','사진이 바뀌었습니다. 새로고침해 주세요.');
        const block=blockInput({kind:'image',file:input.file});
        if(!block.file.path.startsWith(`projects/${id}/files/${uid}/`))error('permission-denied','직접 올린 프로젝트 사진을 선택해 주세요.');
        const material={...page,blocks:page.blocks.map((b,i)=>i===input.index?{...b,file:block.file}:b)},edit={material,by:uid,updatedAt:now};
        if(activeTarget(project,node.id)){
          const previous=project.openingMeeting;
          if(input.meetingId!==previous.id)error('failed-precondition','회의가 바뀌었습니다. 새로고침해 주세요.');
          const meeting={...previous,edits:{...previous.edits,[node.id]:{...previous.edits?.[node.id],...edit}},revision:previous.revision+1,updatedAt:now};
          update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
        }
        update={mapEdits:{...project.mapEdits,[node.id]:{...project.mapEdits?.[node.id],...edit}},...logged(project,uid,now,{type:'image.edit',before:snapshot(node),fileBefore:page.blocks[input.index].file.name,fileAfter:block.file.name})};
        if(project.resources?.['node:'+node.id])update.resources={...project.resources,['node:'+node.id]:{material,revision:project.resources['node:'+node.id].revision+1}};
      }else if(action==='map.alternative'){
        // A member of a 대안 set a meeting record left (meeting.nodified.alternatives) is taken or left out on the map, and can
        // be changed back (2026-11-18, user: "묶음마다 고르게 하고, 그냥 맵에서도 고를 수 있게", "제외한 노드들도 볼 수 있으니,
        // 다시 선택을 바꿀 수도"). Taking one that never reached the map adds it under the upper node of a member that did; leaving
        // one out only hides it (and what hangs under it) on the map. Nothing is deleted: mapAlternatives keeps the choice.
        // Several 해결법 on one map are alternatives too (2026-11-18, user: "왜 대안들끼리 뭐 따로 안 물어봄?"): meetingId
        // 'solutions' with the 해결법's node id as member; leaving one out hides its box.
        if(input.meetingId==='solutions'){const node=graph.nodes.find(n=>n.id===input.member&&!n.temporary&&(n.span?.label||n.role)==='solution');
          if(!node||input.set!==0||!['adopt','exclude'].includes(input.choice))error('invalid-argument','해결법을 확인해 주세요.');
          update={mapAlternatives:{...project.mapAlternatives,solutions:{...project.mapAlternatives?.solutions,[node.id]:{status:input.choice,nodeId:node.id,by:uid,updatedAt:now}}},...logged(project,uid,now,{type:input.choice==='adopt'?'alternative.adopt':'alternative.exclude',after:{id:node.id,label:'solution',content:String(node.content||'').slice(0,120)}})};
        }else{
        const set=project.openingMeetings?.[input.meetingId]?.nodified?.alternatives?.[input.set],member=set?.nodes?.[input.member];
        if(typeof input.meetingId!=='string'||!Number.isSafeInteger(input.set)||!Number.isSafeInteger(input.member)||!member||!['adopt','exclude'].includes(input.choice))error('invalid-argument','대안을 확인해 주세요.');
        const key=`${input.meetingId}:${input.set}`,prev=project.mapAlternatives?.[key]?.[input.member],nodes={};
        let nodeId=member.id||prev?.nodeId||null;
        if(input.choice==='adopt'&&(!nodeId||!graph.nodes.some(n=>n.id===nodeId))){
          const on=set.nodes.map(x=>x.id||project.mapAlternatives?.[key]?.[set.nodes.indexOf(x)]?.nodeId).find(id=>id&&graph.nodes.some(n=>n.id===id)),up=on&&graph.edges.find(e=>e.to===on&&!e.extra)?.from;
          if(!member.role||typeof member.content!=='string'||!member.content.trim())error('invalid-argument','대안을 확인해 주세요.');
          nodeId='added:'+randomBytes(12).toString('hex');nodes[nodeId]={role:member.role,content:member.content.slice(0,4000),from:up?[up]:[],to:[],by:uid,createdAt:now};
          if(Object.keys(project.mapNodes||{}).length+1>300)error('resource-exhausted','맵에 추가한 노드가 너무 많습니다.');
        }
        update={mapAlternatives:{...project.mapAlternatives,[key]:{...project.mapAlternatives?.[key],[input.member]:{status:input.choice,...(nodeId?{nodeId}:{}),by:uid,updatedAt:now}}},...(Object.keys(nodes).length?{mapNodes:{...project.mapNodes,...nodes}}:{}),...logged(project,uid,now,{type:input.choice==='adopt'?'alternative.adopt':'alternative.exclude',after:{id:nodeId,label:member.role,content:String(member.content||'').slice(0,120)}})};
        }
      }else if(action==='map.plan'){
        // A 계획 node is marked done (or back to 계획); the text stays (2026-11-16, user: "계획이라는 상태건 있어야 할 듯").
        const node=graph.nodes.find(n=>n.id===input.nodeId&&!n.temporary&&n.kind!=='memo'&&n.kind!=='question');
        if(!node||typeof input.done!=='boolean')error('invalid-argument','계획을 확인해 주세요.');
        update={mapEdits:{...project.mapEdits,[node.id]:{...project.mapEdits?.[node.id],plan:!input.done,by:uid,updatedAt:now}},...logged(project,uid,now,{type:input.done?'plan.done':'plan.open',before:snapshot(node)})};
      }else if(action==='map.edit'||action==='map.remove'){
        // Writing into an empty slot fills it; removing needs a node that is actually there.
        const node=graph.nodes.find(n=>n.id===input.nodeId&&(action==='map.edit'||!n.temporary)&&n.kind!=='question');
        if(!node)error('invalid-argument','수정할 노드와 내용을 확인해 주세요.');

        if(action==='map.edit'&&(typeof input.text!=='string'||!input.text.trim()||input.text.length>(node.kind==='memo'?2000:4000)))error('invalid-argument','수정할 노드와 내용을 확인해 주세요.');
        if(activeTarget(project,node.id)){
          const previous=project.openingMeeting,edit={content:input.text,by:uid,updatedAt:now};
          const changes=action==='map.remove'?{removals:{...previous.removals,[node.id]:{label:node.label||'',content:node.content,by:uid,updatedAt:now}}}:node.kind==='memo'?{memos:{...previous.memos,[node.id]:{...previous.memos[node.id],...edit}}}:{edits:{...previous.edits,[node.id]:{...previous.edits?.[node.id],...edit}}};
          const meeting={...previous,...changes,revision:previous.revision+1,updatedAt:now};update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
        }
        if(action==='map.remove')update={mapRemovals:{...project.mapRemovals,[node.id]:{label:node.label||'',content:node.content,by:uid,updatedAt:now}},...logged(project,uid,now,{type:'node.remove',before:snapshot(node)})};
        else{
          if(typeof input.text!=='string'||!input.text.trim()||input.text.length>4000||node.kind==='memo'&&input.text.length>2000)error('invalid-argument','수정할 노드와 내용을 확인해 주세요.');
          if(input.original!==undefined&&(typeof input.original!=='string'||!input.original.trim()||input.original.length>4000||!node.original))error('invalid-argument','원문을 확인해 주세요.');
          const edit={content:input.text,...(input.original!==undefined?{original:input.original}:{}),by:uid,updatedAt:now};
          update=project.mapMemos?.[node.id]?{mapMemos:{...project.mapMemos,[node.id]:{...project.mapMemos[node.id],...edit}}}:{mapEdits:{...project.mapEdits,[node.id]:{...project.mapEdits?.[node.id],...edit}}};
          // Filling the slot a map removal left brings the node back with the new text; the removal stays in the change log.
          if(node.deleted&&project.mapRemovals?.[node.id]){const removals={...project.mapRemovals};delete removals[node.id];update.mapRemovals=removals;}
          Object.assign(update,logged(project,uid,now,{type:'node.edit',before:snapshot(node),after:snapshot({...node,content:input.text})}));
        }
      }else if(action==='map.link'){
        // Links change without touching nodes: add (next role only), remove, or move one end of a link (retarget).
        const find=id=>graph.nodes.find(n=>n.id===id),edge=graph.edges.find(e=>!e.memo&&e.from===input.from&&e.to===input.to),links={...project.mapLinks},key=(from,to)=>hash(`${from}>${to}`).slice(0,24);
        if([input.from,input.to,input.newId].some(id=>id!==undefined&&typeof id!=='string'))error('invalid-argument','연결할 노드를 확인해 주세요.');
        let entry;
        if(input.op==='add'){const plan=linkPlan(graph,input.from,input.to);if(!plan||plan.roles.length)error('invalid-argument','바로 이어질 수 있는 노드끼리만 연결할 수 있어요.');
          // The map is a tree (asTree): linking a node that already hangs under another moves it to the new one.
          const old=graph.edges.filter(e=>!e.memo&&e.to===plan.end.id&&e.from!==plan.start.id);for(const e of old)links[key(e.from,e.to)]={from:e.from,to:e.to,state:'removed',by:uid,at:now};
          links[key(plan.start.id,plan.end.id)]={from:plan.start.id,to:plan.end.id,state:'added',by:uid,at:now+1};
          entry=old.length?{type:'link.retarget',before:{from:snapshot(find(old[0].from)),to:snapshot(plan.end)},after:{from:snapshot(plan.start),to:snapshot(plan.end)}}:{type:'link.add',after:{from:snapshot(plan.start),to:snapshot(plan.end)}};}
        else if(input.op==='remove'){if(!edge)error('invalid-argument','끊을 연결을 확인해 주세요.');links[key(edge.from,edge.to)]={from:edge.from,to:edge.to,state:'removed',by:uid,at:now};entry={type:'link.remove',before:{from:snapshot(find(edge.from)),to:snapshot(find(edge.to))}};}
        else if(input.op==='retarget'){
          const keep=input.newId!==undefined&&input.from&&input.to&&input.newId!==input.from&&input.newId!==input.to?(retargetable(graph,{from:input.from,to:input.to},'from',input.newId)?'from':retargetable(graph,{from:input.from,to:input.to},'to',input.newId)?'to':null):null;
          if(!edge||!keep)error('invalid-argument','바꿀 연결 대상을 확인해 주세요.');
          const [from,to]=keep==='from'?[edge.from,input.newId]:[input.newId,edge.to];
          if(graph.edges.some(e=>!e.memo&&e.from===from&&e.to===to))error('invalid-argument','이미 이어져 있는 노드예요.');
          links[key(edge.from,edge.to)]={from:edge.from,to:edge.to,state:'removed',by:uid,at:now};links[key(from,to)]={from,to,state:'added',by:uid,at:now+1};
          entry={type:'link.retarget',before:{from:snapshot(find(edge.from)),to:snapshot(find(edge.to))},after:{from:snapshot(find(from)),to:snapshot(find(to))}};
        }else error('invalid-argument','연결을 바꿀 방법을 확인해 주세요.');
        if(Object.keys(links).length>500)error('resource-exhausted','맵의 연결 변경이 너무 많습니다.');
        update={mapLinks:links,...logged(project,uid,now,entry)};
      }else if(action==='map.add'){
        // Three ways in: write the roles between this node and another (link), attach the next role alone (append, leaving its next slot empty for a later agenda), or copy this node's links (sibling).
        const plan=additionPlan(graph,{mode:input.mode,from:input.nodeId,target:input.targetId,role:input.role}),texts=input.texts,stamp={by:uid,createdAt:now,personal:true},nodes={};
        if(!checkPlan(graph,plan))error('invalid-argument','노드를 추가할 위치를 확인해 주세요.');
        if(!Array.isArray(texts)||texts.length!==plan.drafts.length||texts.some(text=>typeof text!=='string'||!text.trim()||text.length>4000))error('invalid-argument','새 노드의 내용을 적어 주세요.');
        // Steps that fall on an existing empty slot fill it (a map edit); the rest become new nodes, and links close the path.
        if(plan.drafts.some(d=>d.gapId&&activeTarget(project,d.gapId)))error('failed-precondition','진행 중 회의의 빈칸은 회의에서 채워 주세요.');
        const ids=plan.drafts.map(d=>d.gapId||'added:'+randomBytes(12).toString('hex')),real=id=>id.startsWith('draft:')?ids[+id.slice(6)]:id,fills={},links={...project.mapLinks};let removals=project.mapRemovals;
        plan.drafts.forEach((draft,i)=>{
          if(draft.gapId){fills[draft.gapId]={...project.mapEdits?.[draft.gapId],content:texts[i],by:uid,uid,personal:true,updatedAt:now};if(removals?.[draft.gapId]){removals={...removals};delete removals[draft.gapId];}return;}
          nodes[ids[i]]={...(graph.nodes.find(n=>n.id===input.nodeId)?.topology?{topology:graph.nodes.find(n=>n.id===input.nodeId).topology,scopeId:graph.nodes.find(n=>n.id===input.nodeId).scopeId||input.nodeId}:{}),role:draft.role,content:texts[i],from:draft.from.map(real),to:draft.to.map(real),...stamp};
        });
        for(const link of plan.links||[])links[hash(`${link.from}>${link.to}`).slice(0,24)]={from:link.from,to:link.to,state:'added',by:uid,at:now};
        if(plan.gap)nodes['added:'+randomBytes(12).toString('hex')]={role:plan.gap.role,gap:true,from:plan.gap.from.map(real),to:[],...stamp};
        if(Object.keys(project.mapNodes||{}).length+Object.keys(nodes).length>300)error('resource-exhausted','맵에 추가한 노드가 너무 많습니다.');
        update={mapNodes:{...project.mapNodes,...nodes},...(Object.keys(fills).length?{mapEdits:{...project.mapEdits,...fills}}:{}),...(removals!==project.mapRemovals?{mapRemovals:removals}:{}),...(plan.links?.length?{mapLinks:links}:{}),...logged(project,uid,now,{type:'node.add',mode:input.mode,from:snapshot(graph.nodes.find(n=>n.id===input.nodeId))||null,after:plan.drafts.map((d,i)=>({id:ids[i],label:d.role,content:texts[i].slice(0,120),...(d.gapId?{filled:true}:{})}))})};
        Object.assign(update,{mapRevision:next,updatedAt:now});meetingSize(project,update);tx.update(ref,update);return {map:mapState({...project,...update}),nodeIds:[...ids,...Object.keys(nodes).filter(id=>!ids.includes(id))]};
      }else{
        const existing=graph.nodes.find(n=>n.id===input.memoId&&n.kind==='memo');
        if(input.memoId!==undefined&&!existing)error('invalid-argument','메모를 확인해 주세요.');

        if(input.parentId!==undefined&&input.parentId!==null&&!memoParents(graph,input.memoId).some(n=>n.id===input.parentId))error('invalid-argument','순환하지 않는 연결할 노드를 선택해 주세요.');
        const content=input.content??existing?.content;
        if(typeof content!=='string'||content.length>2000)error('invalid-argument','메모는 2,000자 이내로 적어 주세요.');
        if(!existing&&graph.nodes.filter(n=>n.kind==='memo').length>=100)error('resource-exhausted','메모는 최대 100개까지 만들 수 있습니다.');
        const memoId=existing?.id||'memo:'+randomBytes(12).toString('hex'),memo={...existing?.memo,parentId:input.parentId===undefined?existing?.memo?.parentId||null:input.parentId,content,createdBy:existing?.uid||uid,by:uid,updatedAt:now};
        if(existing&&activeTarget(project,existing.id)){
          const previous=project.openingMeeting,meeting={...previous,memos:{...previous.memos,[memoId]:{...previous.memos[memoId],...memo}},revision:previous.revision+1,updatedAt:now};update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting,memoId};
        }
        update={mapMemos:{...project.mapMemos,[memoId]:memo}};
        Object.assign(update,{mapRevision:next,updatedAt:now});meetingSize(project,update);tx.update(ref,update);return {map:mapState({...project,...update}),memoId};
      }
      Object.assign(update,{mapRevision:next,updatedAt:now});meetingSize(project,update);tx.update(ref,update);return {map:mapState({...project,...update})};
    });
  }
  if(DISCUSSION_ACTIONS.includes(action))return discussionAction(action,input,{db,uid,suggest:services.suggestDiscussionResults,verdicts:services.judgeDiscussion});
  if(MEETING_ACTIONS.includes(action))return meetingAction(action,input,{db,uid});
  if(OAUTH_ACTIONS.includes(action))return oauthAction(action,input,{db,uid});
  // 정비 카드의 그대로 두기: any member; remembered by the card's fingerprint, so the card returns if the situation changes.
  if(action==='upkeep.keep'){
    object(input,['projectId','key']);const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{const project=(await tx.get(ref)).data();joined(project,uid);
      if(typeof input.key!=='string'||!/^[a-z]+:[\w:.|-]{1,180}$/.test(input.key))error('invalid-argument','정비 카드를 확인해 주세요.');
      const now=Date.now(),kept=Object.fromEntries(Object.entries({...project.upkeepKept,[input.key]:{by:uid,at:now}}).sort((a,b)=>b[1].at-a[1].at).slice(0,300));
      tx.update(ref,{upkeepKept:kept,updatedAt:now});return {ok:true};});
  }
  if(action==='discussions.ai'){object(input,['projectId','meetingId','recipient','model','effort']);projectId(input.projectId);return requestDiscussion(db,uid,input);}
  if(action==='ai.job')return agentRequest(db,uid,input);
  if(WORK_ACTIONS.includes(action))return workAction(action,input,{db,uid,bucket:services.bucket?.()});
  // The owner can take an agenda out of the round being prepared; its card returns to the deck as 보류 and answers are kept.
  if(action==='agendas.drop'){
    object(input,['projectId','roundId','agendaId']);
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);roundInput(project,input);

      const agendas=projectAgendas(project),rest=agendas.filter(a=>a.id!==input.agendaId);
      if(project.openingMeeting?.phase==='active'||openingPhase(project)!=='active')error('failed-precondition','준비 중인 안건만 뺄 수 있습니다.');
      if(rest.length===agendas.length)error('invalid-argument','뺄 안건을 확인해 주세요.');
      if(!rest.length)error('failed-precondition','마지막 안건은 뺄 수 없어요.');
      const now=Date.now(),plan=project.agendaPlan||{revision:0,choices:{}},nextPlan={...plan,revision:plan.revision+1,choices:{...plan.choices,[input.agendaId]:'deferred'}};
      const update={openingAgendas:rest,openingAgenda:rest[0],openingRequirements:{...project.openingRequirements,items:Object.assign({},...rest.map(agendaModes)),revision:(project.openingRequirements?.revision||0)+1},agendaPlan:nextPlan,updatedAt:now};
      meetingSize(project,update);tx.update(ref,update);
      return {agenda:rest[0],agendas:rest,requirements:update.openingRequirements,plan:nextPlan};
    });
  }
  if(action==='agendas.capacity'){
    object(input,['projectId','nodeId','answer','expectedRevision','mapRevision','boardRevision']);
    if(!['yes','no','unknown'].includes(input.answer)||typeof input.nodeId!=='string'||input.nodeId.length>300||[input.expectedRevision,input.mapRevision,input.boardRevision].some(v=>!Number.isSafeInteger(v)||v<0))error('invalid-argument','기간과 인원 확인 내용을 골라 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      const plan=project.agendaPlan||{revision:0,choices:{}};
      if(plan.revision!==input.expectedRevision||(project.mapRevision||0)!==input.mapRevision||(project.board?.revision||0)!==input.boardRevision||project.openingMeeting?.phase==='active')error('failed-precondition','맵이나 일정이 바뀌었어요. 다시 확인해 주세요.');
      const check=capacityChecks({sharedMappings:Object.values(project.openingSharedMappings||{}),map:mapState(project),board:project.board},project.projectType).find(c=>c.id===input.nodeId);
      if(!check)error('invalid-argument','확인할 해결법이나 검증 방법을 골라 주세요.');
      const now=Date.now(),nextPlan={...plan,revision:plan.revision+1,capacity:{...plan.capacity,[check.id]:{basis:check.basis,answer:input.answer,by:uid,updatedAt:now}}},update={agendaPlan:nextPlan,agendaRecommendations:null,updatedAt:now};
      meetingSize(project,update);tx.update(ref,update);return {plan:nextPlan};
    });
  }
  if(action==='agendas.scope'){
    object(input,['projectId','cardId','expectedRevision','modes','method']);if(typeof input.cardId!=='string'||input.cardId.length>300||!Number.isSafeInteger(input.expectedRevision))error('invalid-argument','준비 범위를 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{const project=(await tx.get(ref)).data();joined(project,uid);
      const plan=project.agendaPlan||{revision:0,choices:{}};if(plan.revision!==input.expectedRevision||project.openingMeeting?.phase==='active')error('failed-precondition','논의가 바뀌었어요. 다시 확인해 주세요.');
      const card=preparationCards({schema:'purpose-v1',answers:[],agendas:projectAgendas(project),meeting:project.openingMeeting,sharedMappings:Object.values(project.openingSharedMappings||{}),map:mapState(project)},project.projectType).find(c=>c.id===input.cardId)||projectAgendas(project).find(c=>c.id===input.cardId);
      if(!card||agendaRoles(card).length<2)error('invalid-argument','준비 범위가 있는 논의를 골라 주세요.');const roles=agendaRoles(card);object(input.modes,roles);
      if(roles.some(r=>!['required','optional'].includes(input.modes[r]))||input.modes[roles[0]]!=='required')error('invalid-argument','첫 질문은 필수이며 각 질문의 필수 또는 권장을 골라 주세요.');
      // 준비 방식 (D221): a 문제정의 card can be prepared as a survey (form) or a mind map.
      if(input.method!==undefined&&(!['form','mindmap'].includes(input.method)||!isProblemTopology(card.topology)||card.rebuts))error('invalid-argument','준비 방식을 확인해 주세요.');
      const nextPlan={...plan,revision:plan.revision+1,scopes:{...plan.scopes,[card.id]:input.modes},...(input.method?{methods:{...plan.methods,[card.id]:input.method}}:{})},agendas=projectAgendas(project).map(a=>a.id===card.id?{...a,modes:input.modes,...(input.method?{method:input.method}:{})}:a),update={agendaPlan:nextPlan,updatedAt:Date.now()};
      if(agendas.some(a=>a.id===card.id)){update.openingAgendas=agendas;update.openingAgenda=agendas[0];update.openingRequirements={...project.openingRequirements,items:Object.assign({},...agendas.map(agendaModes)),revision:(project.openingRequirements?.revision||0)+1};}
      meetingSize(project,update);tx.update(ref,update);return {plan:nextPlan,...(update.openingRequirements?{agendas,agenda:agendas[0],requirements:update.openingRequirements}:{})};});
  }
  if(action==='agendas.choose'||action==='agendas.start'){
    const choosing=action==='agendas.choose';
    object(input,['projectId','meetingId','expectedRevision','mapRevision','cardId',...(choosing?['choice']:['cardIds'])]);
    const ids=choosing?[input.cardId]:input.cardIds||[input.cardId];
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||!Array.isArray(ids)||!ids.length||ids.length>20||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length||input.cardId!==undefined&&input.cardIds!==undefined)error('invalid-argument','안건 목록을 확인해 주세요.');
    if(choosing&&!['queued','deferred'].includes(input.choice))error('invalid-argument','안건의 준비 또는 보류를 선택해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      const meeting=project.openingMeeting,plan=project.agendaPlan||{revision:0,choices:{}};
      if(input.mapRevision!==undefined&&(!Number.isSafeInteger(input.mapRevision)||input.mapRevision!==(project.mapRevision||0)))error('failed-precondition','맵이 바뀌었습니다. 안건을 다시 선택해 주세요.');
      if((meeting?.id||null)!==(input.meetingId||null)||!choosing&&meeting?.phase==='active'||plan.revision!==input.expectedRevision)error('failed-precondition','회의나 안건 목록이 바뀌었습니다. 새로고침해 주세요.');
      const available=preparationCards({schema:'purpose-v1',questionSuggestions:project.questionSuggestions,board:project.board,plan,agendas:projectAgendas(project),sharedMappings:Object.values(project.openingSharedMappings||{}),answers:[],map:mapState(project),meeting:project.openingMeeting},project.projectType),cards=ids.map(id=>available.find(card=>card.id===id));
      if(cards.some(card=>!card||card.action==='outline'))error('failed-precondition','연결된 결정이 바뀌었습니다. 안건을 다시 선택해 주세요.');
      const choices={...plan.choices,...Object.fromEntries(ids.map(id=>[id,choosing?input.choice:'started']))},nextPlan={...plan,revision:plan.revision+1,choices};
      if(choosing){if(Object.values(choices).filter(c=>c==='queued').length>20)error('resource-exhausted','준비할 안건은 한 번에 20개까지 담을 수 있습니다.');const update={agendaPlan:nextPlan,updatedAt:Date.now()};meetingSize(project,update);tx.update(ref,update);return {plan:nextPlan};}
      if(ids.some(id=>plan.choices[id]!=='queued'))error('failed-precondition','먼저 준비 목록에 추가해 주세요.');
      if(meeting?.phase==='preparing'){
        for(const agenda of projectAgendas(project))if(!ids.includes(agenda.id))nextPlan.choices[agenda.id]='deferred';
        const agendas=cards.map(card=>({...card,fromMeetingId:card.fromMeetingId||null})),requirements={...project.openingRequirements,items:Object.assign({},...agendas.map(agendaModes)),revision:(project.openingRequirements?.revision||0)+1};
        const update={openingAgenda:agendas[0],openingAgendas:agendas,openingRequirements:requirements,agendaPlan:nextPlan,updatedAt:Date.now()};meetingSize(project,update);tx.update(ref,update);return {roundId:project.openingRoundId||null,agenda:agendas[0],agendas,requirements,plan:nextPlan};
      }
      const now=Date.now(),roundId=randomBytes(12).toString('hex'),agendas=cards.map(card=>({...card,fromMeetingId:meeting?.id||null})),agenda=agendas[0];
      // Preserve private drafts and agenda bindings before starting the whole selected batch.
      const archive={collaborations:project.openingCollaborations||{},answers:project.openingAnswers||{},proposals:project.openingProposals||{},mappings:project.openingMappings||{},requirements:project.openingRequirements||null,agenda:project.openingAgenda||null,agendas:projectAgendas(project),meetingId:meeting?.id||null};
      const update={openingRounds:{...project.openingRounds,[project.openingRoundId||'initial']:archive},openingRoundId:roundId,openingAgenda:agenda,openingAgendas:agendas,openingCollaborations:{},openingAnswers:{},openingProposals:{},openingMappings:{},openingMeeting:null,openingRequirements:{items:Object.assign({},...agendas.map(agendaModes)),revision:(project.openingRequirements?.revision||0)+1,startedAt:now},agendaPlan:nextPlan,updatedAt:now};
      meetingSize(project,update);tx.update(ref,update);
      return {roundId,agenda,agendas,requirements:update.openingRequirements,plan:nextPlan};
    });
  }
  if(action==='projects.requirements'||action==='projects.start'){
    object(input,['projectId','items','expectedRevision','roundId','method']);
    const form=!!input.items?.problem,topology=form&&!Object.hasOwn(input.items,'importance')?FORM_TOPOLOGY:undefined,definition=form?formItems(topology):PREPARATION_ITEMS;
    object(input.items,definition.map(item=>item.id));
    if(definition.some(item=>(item.id!=='evidence'||input.items.evidence!==undefined)&&(!item.since||input.items[item.id]!==undefined)&&!PREPARATION_MODES.some(mode=>mode.id===input.items[item.id])))error('invalid-argument','각 준비 항목의 필수/권장/요청하지 않음을 지정해 주세요.');
    if(definition.some(item=>item.locked&&input.items[item.id]!=='required'))error('invalid-argument','해결/달성하려는 것은 항상 필수입니다.');
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','준비 범위 버전을 확인해 주세요.');
    // 준비 방식 (D221): the first preparation of a problem-solving project can be a survey (form) or a mind map.
    if(input.method!==undefined&&(!form||!['form','mindmap'].includes(input.method)))error('invalid-argument','준비 방식을 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      roundInput(project,input);if(project.openingAgenda||openingPhase(project)==='planning')error('failed-precondition','다음 안건을 선택해 주세요.');

      if(!projectKind(project.projectType))error('failed-precondition','이 프로젝트에는 SW 종류가 지정되지 않았습니다.');
      if((project.openingRequirements?.revision||0)!==input.expectedRevision)error('failed-precondition','다른 화면에서 준비 범위가 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
      if(action==='projects.start'&&openingPhase(project)==='active')error('failed-precondition','이미 시작한 세션입니다. 새로고침해 주세요.');
      const method=input.method??project.openingRequirements?.method,requirements={...(topology?{topology}:{}),...(form&&method?{method}:{}),items:(form?formPreparationItems({items:input.items},topology):preparationItems({items:input.items})),revision:input.expectedRevision+1,...(project.openingRequirements?.startedAt?{startedAt:project.openingRequirements.startedAt}:action==='projects.start'?{startedAt:Date.now()}:{})};
      tx.update(ref,{openingRequirements:requirements,updatedAt:Date.now()});
      return {requirements,phase:action==='projects.start'?'active':openingPhase(project),question:openingQuestion(requirements.items)};
    });
  }
  if(action==='elaborations.save'){
    object(input,['projectId','roundId','agendaId','answer','preparation','expectedRevision']);
    if(input.agendaId!==undefined&&(typeof input.agendaId!=='string'||!input.agendaId||input.agendaId.length>300)||typeof input.answer!=='string'||input.answer.length>4000||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','공동 준비 내용을 확인해 주세요.');
    const preparation=preparationInput(input.preparation,input.answer),ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);roundInput(project,input);
      // 공동 준비 (D167, D222): 해결법 구체화, a 문제정의 card prepared as a mind map, or the first preparation set to a mind map.
      const agenda=input.agendaId?answerAgenda(project,input):null,opening=!input.agendaId;if(project.openingMeeting?.phase==='active')error('failed-precondition','회의가 시작되어 공동 준비를 수정할 수 없어요.');
      if(openingPhase(project)!=='active'||(opening?projectAgendas(project).length||!sharedPreparation(null,project.openingRequirements)||preparation.schema!==FORM_SCHEMA||preparation.topology!==FORM_TOPOLOGY:!agenda||!sharedPreparation(agenda)||preparation.schema!==AGENDA_SCHEMA||preparation.topology!==agenda.topology||preparation.spans.some(span=>span.label!=='evidence'&&!agendaRoles(agenda).includes(span.label))))error('failed-precondition','현재 구체화 안건을 확인해 주세요.');
      const key=opening?'opening':hash(agenda.id).slice(0,24),previous=project.openingCollaborations?.[key];
      if((previous?.revision||0)!==input.expectedRevision)error('failed-precondition','팀원이 공동 준비를 바꿨어요. 최신 내용을 확인해 주세요.');
      const graph=projectGraph(project),catalog=resourceCatalog(project);if(isSolutionTopology(agenda?.topology)&&!graph.nodes.some(n=>n.id===agenda.targetId&&!n.temporary&&nodeRole(n)==='solution'))error('failed-precondition','구체화할 해결법이 바뀌었어요. 안건을 다시 확인해 주세요.');
      const previousPages=[...(previous?.preparation.materials||[]),...(previous?.preparation.ideas||[]).flatMap(i=>i.preparation.materials||[])];
      for(const page of [...(preparation.materials||[]),...(preparation.ideas||[]).flatMap(i=>i.preparation.materials||[])]){
        const source=page.sourceId&&catalog.find(s=>s.id===page.sourceId);
        if(page.id&&!page.sourceId&&catalog.some(s=>s.id===page.id)&&!previousPages.some(m=>m.id===page.id))error('invalid-argument','자료실에서 기존 출처를 골라 주세요.');
        if(page.sourceId&&(!source||!isDeepStrictEqual(source.material.blocks,page.blocks)||String(source.material.text||'').trim()!==String(page.text||'').trim()))error('failed-precondition','자료가 바뀌었어요. 다시 골라 주세요.');
        for(const block of page.blocks)if(block.file&&!block.file.path.startsWith(`projects/${input.projectId}/files/${uid}/`)&&!source?.material.blocks.some(b=>isDeepStrictEqual(b.file,block.file))&&!previousPages.some(m=>m.blocks.some(b=>b.file?.path===block.file.path&&b.file.size===block.file.size&&b.file.type===block.file.type)))error('permission-denied','프로젝트 자료에서 파일을 골라 주세요.');
      }
      for(const span of preparation.spans)if(span.referenceId){const n=graph.nodes.find(n=>n.id===span.referenceId&&!n.temporary&&nodeRole(n)===span.label);if(!n||n.content!==input.answer.slice(span.start,span.end))error('failed-precondition','공유할 노드가 바뀌었어요. 다시 골라 주세요.');}
      if(preparation.links){const allowed=new Set([...linkOptions(graph,preparation.spans[0]?.label).map(n=>n.id),...suggestedLinks(graph,agenda)]);if(preparation.links.some(id=>!allowed.has(id)))error('invalid-argument','연결할 결정을 확인해 주세요.');}
      if(!preparation.ideas&&preparation.stage==='ready'&&missingPreparation(preparation,input.answer,answerRequirements(project,input)).length)error('invalid-argument','필수 항목을 입력해 주세요.');
      // Each idea of a mind map is ready on its own: everything required is there and its summaries are confirmed (the browser says so).
      if(preparation.ideas)for(const idea of preparation.ideas)if(missingPreparation(idea.preparation,idea.content,answerRequirements(project,input)).length)idea.preparation.stage='write';
      preparation.stage=preparation.ideas?(preparation.ideas.some(i=>i.preparation.stage==='ready')?'ready':'write'):input.answer.trim()&&!missingPreparation(preparation,input.answer,answerRequirements(project,input)).length?'ready':'write';
      const answer={proposalId:previous?.proposalId||randomUUID(),...(agenda?{agendaId:agenda.id}:{}),...(project.openingRoundId?{roundId:project.openingRoundId}:{}),content:input.answer,preparation,revision:input.expectedRevision+1,updatedAt:Date.now()};
      const update={openingCollaborations:{...project.openingCollaborations,[key]:answer},updatedAt:answer.updatedAt};
      meetingSize(project,update);tx.update(ref,update);return {answer:{...answer,uid:'team',shared:true,...(agenda?{agenda}:{})}};
    });
  }
  if(action==='projects.answer'||action==='projects.connect'){
    object(input,['projectId','answer','expectedRevision','preparation','proposalId','roundId','agendaId']);
    if(input.agendaId!==undefined&&(typeof input.agendaId!=='string'||!input.agendaId||input.agendaId.length>300))error('invalid-argument','준비할 안건을 확인해 주세요.');
    if(input.proposalId!==undefined&&(typeof input.proposalId!=='string'||!/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(input.proposalId)))error('invalid-argument','준비할 안을 확인해 주세요.');
    if(input.proposalId&&action==='projects.connect')error('invalid-argument','추가한 안은 회의에서 함께 검토해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    if(typeof input.answer!=='string'||input.answer.length>4000||!input.answer.trim()&&input.preparation?.stage!=='paused')error('invalid-argument','첫 답변을 1~4,000자로 입력해 주세요.');
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','답변 버전을 확인해 주세요.');
    const preparation=input.preparation===undefined?undefined:preparationInput(input.preparation,input.answer);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      roundInput(project,input);
      if(openingPhase(project)!=='active')error('failed-precondition','준비 범위를 정하고 세션을 시작해 주세요.');
      const agenda=answerAgenda(project,input);
      if(projectAgendas(project).length?(!agenda||preparation?.schema!==AGENDA_SCHEMA||preparation.spans.some(span=>span.label!=='evidence'&&!agendaRoles(agenda).includes(span.label))):input.agendaId!==undefined||preparation?.schema===AGENDA_SCHEMA)error('invalid-argument','현재 안건에 맞는 준비 내용을 보내 주세요.');
      if(!agenda&&preparation?.topology&&!isProblemTopology(preparation.topology))error('invalid-argument','문제정의 준비 구조를 확인해 주세요.');
      if(agenda?.topology&&preparation?.topology!==agenda.topology)error('invalid-argument','안건의 준비 구조가 바뀌었어요. 다시 열어 주세요.');
      const previous=input.proposalId?project.openingProposals?.[input.proposalId]:project.openingAnswers?.[uid];
      for(const page of preparation?.materials||[]){if(page.id&&!page.sourceId&&resourceCatalog(project).some(s=>s.id===page.id)&&!previous?.preparation?.materials?.some(m=>m.id===page.id))error('invalid-argument','자료에서 기존 출처를 골라 주세요.');const source=page.sourceId&&resourceCatalog(project).find(s=>s.id===page.sourceId);if(page.sourceId&&(!source||!isDeepStrictEqual(source.material.blocks,page.blocks)||String(source.material.text||'').trim()!==String(page.text||'').trim()))error('failed-precondition','자료가 바뀌었어요. 다시 골라 주세요.');if(page.blocks.some(m=>m.file&&!m.file.path.startsWith(`projects/${input.projectId}/files/${uid}/`)&&!source?.material.blocks.some(b=>b.file?.path===m.file.path&&b.file.size===m.file.size&&b.file.type===m.file.type)))error('permission-denied','프로젝트 자료에서 파일을 골라 주세요.');}
      for(const span of preparation?.spans||[])if(span.referenceId){const source=projectGraph(project).nodes.find(n=>n.id===span.referenceId&&!n.temporary&&nodeRole(n)===span.label);if(!source||source.content!==input.answer.slice(span.start,span.end))error('failed-precondition','공유할 노드가 바뀌었어요. 다시 골라 주세요.');}
      if(preparation?.links){const graph=projectGraph(project),role=preparation.spans[0]?.label,allowed=new Set([...linkOptions(graph,role).map(n=>n.id),...suggestedLinks(graph,agenda)]);if(preparation.links.some(id=>!allowed.has(id)))error('invalid-argument','이 결정과 이어질 수 있는 노드를 골라 주세요.');}
      if(preparation&&!isPreparationSchema(preparation.schema)&&project.projectType!=='problem-solving')error('invalid-argument','문제 해결 프로젝트에서만 원문을 정리할 수 있습니다.');
      if(preparation&&(preparation.stage==='ready'||action==='projects.connect')){const missing=missingPreparation(preparation,input.answer,answerRequirements(project,input));if(missing.length)error('invalid-argument','필수 항목을 입력해 주세요: '+missing.map(item=>item.label).join(' / '));}
      if(action==='projects.connect'&&(!preparation||preparation.stage!=='review'||!input.answer.trim()))error('invalid-argument','맵에 연결할 원문과 정리를 확인해 주세요.');
      if(!projectKind(project.projectType))error('failed-precondition','이 프로젝트에는 SW 종류가 지정되지 않았습니다.');

      if(previous&&answerAgenda(project,previous)?.id!==agenda?.id)error('invalid-argument','저장된 안건을 다른 안건으로 바꿀 수 없습니다.');
      if(previous?.uid&&previous.uid!==uid)error('permission-denied','본인이 준비한 안만 수정할 수 있습니다.');
      if(input.proposalId&&!previous&&Object.values(project.openingProposals||{}).filter(a=>a.uid===uid).length>=19)error('resource-exhausted','한 사람당 최대 20개의 안을 준비할 수 있습니다.');
      const mapId=hash(`${uid}:${input.expectedRevision}`).slice(0,24),existing=project.openingMappings?.[mapId];
      if(action==='projects.connect'&&existing){if(existing.content!==input.answer||JSON.stringify(existing.preparation)!==JSON.stringify(preparation))error('already-exists','이미 연결한 내용이 변경되었습니다. 다시 확인해 주세요.');return {answer:previous,mapping:existing};}
      if((previous?.revision||0)!==input.expectedRevision)error('failed-precondition','다른 화면에서 답변이 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
      const last=action==='projects.connect'?Object.values(project.openingMappings||{}).find(m=>m.uid===uid&&m.revision===previous?.revision):null;
      if(last&&last.content===input.answer&&JSON.stringify(last.preparation)===JSON.stringify(preparation))return {answer:previous,mapping:last};
      const now=Date.now(),answer={...(agenda?{agendaId:agenda.id}:{}),content:input.answer,revision:(previous?.revision||0)+1,updatedAt:now,...(preparation?{preparation}: {})};
      const mapping=action==='projects.connect'?{id:mapId,uid,content:input.answer,preparation,revision:answer.revision,updatedAt:now}:null;
      const maps=mapping?{...project.openingMappings,[mapId]:mapping}:null;
      // shortcut: 초안 맵은 프로젝트 문서에 누적한다. 256KB를 넘기기 전에 별도 컬렉션으로 이전해야 한다.
      if(maps&&Buffer.byteLength(JSON.stringify(maps),'utf8')>262144)error('resource-exhausted','이 프로젝트의 연결 기록이 가득 찼습니다.');
      const update={...(input.proposalId?{openingProposals:{...project.openingProposals,[input.proposalId]:{uid,...answer}}}:{openingAnswers:{...project.openingAnswers,[uid]:answer}}),...(maps?{openingMappings:maps}:{}),updatedAt:now};
      if(project.openingMeeting?.phase==='active'){update.openingMeeting={...project.openingMeeting,phase:'preparing',revision:project.openingMeeting.revision+1};update.agendaPlan=queuedPlan(project);}
      meetingSize(project,update);tx.update(ref,update);
      return {answer,...(mapping?{mapping}:{}),...(update.openingMeeting?{meeting:update.openingMeeting,plan:update.agendaPlan}:{})};
    });
  }
  if(['invites.get','invites.create','invites.revoke'].includes(action)) {
    object(input,['projectId',...(action==='invites.get'?['code']:[])]);
    const id=projectId(input.projectId),ref=db.doc(`tmgo_projects/${id}`);
    const suppliedCode=input.code===undefined?null:inviteCode(input.code);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid,true);
      if(action==='invites.revoke'){tx.update(ref,{activeInviteHash:null});return {revoked:true};}
      const inviteRef=project.activeInviteHash?db.doc(`tmgo_invites/${project.activeInviteHash}`):null;
      const invite=inviteRef?(await tx.get(inviteRef)).data():null,status=inviteStatus(invite,project,project.activeInviteHash);
      if(status==='active'){
        if(suppliedCode&&hash(suppliedCode)!==project.activeInviteHash)error('invalid-argument','이 프로젝트의 기존 초대 코드를 입력해 주세요.');
        // Old records contain only a hash; an owner can preserve their original code by supplying it once.
        if(!invite.code&&suppliedCode){tx.update(inviteRef,{code:suppliedCode});return inviteSummary({...invite,code:suppliedCode});}
        if(invite.code)return inviteSummary(invite);
        if(action==='invites.create')error('failed-precondition','기존 초대 코드를 먼저 불러와 주세요.');
        return {status:'recover',expiresAt:invite.expiresAt};
      }
      if(action==='invites.get')return {status};
      const code=randomBytes(16).toString('base64url'),codeHash=hash(code),now=Date.now();
      const created={projectId:id,code,createdBy:uid,createdAt:now,expiresAt:now+7*24*3600000,cleanupAt:Timestamp.fromMillis(now+7*24*3600000),maxUses:20,uses:0};
      tx.create(db.doc(`tmgo_invites/${codeHash}`),created);
      tx.update(ref,{activeInviteHash:codeHash});
      return inviteSummary(created);
    });
  }
  object(input,['code']);
  const codeHash=hash(inviteCode(input.code)),ref=db.doc(`tmgo_invites/${codeHash}`);
  if(action==='invites.preview') {
    const invite=(await ref.get()).data(),project=invite?(await db.doc(`tmgo_projects/${invite.projectId}`).get()).data():null;
    validInvite(invite,project,codeHash);
    return {project:{name:project.name},expiresAt:invite.expiresAt};
  }
  return db.runTransaction(async tx=>{
    const invite=(await tx.get(ref)).data();
    if(!invite)error('not-found','유효하지 않거나 만료된 초대입니다. 새 초대를 요청해 주세요.');
    const projectRef=db.doc(`tmgo_projects/${invite.projectId}`),project=(await tx.get(projectRef)).data();
    if(project&&!project.deletedAt&&project.memberIds.includes(uid))return {project:summary(invite.projectId,project),alreadyJoined:true};
    validInvite(invite,project,codeHash);
    if(project.removedMembers?.[uid]>=invite.createdAt)error('permission-denied','다시 참여하려면 소유자에게 새 초대를 요청해 주세요.');
    if(project.memberIds.length>=50)error('resource-exhausted','프로젝트는 최대 50명까지 참여할 수 있습니다.');
    const update={memberIds:[...project.memberIds,uid],accessRevision:(project.accessRevision||0)+1,updatedAt:Date.now()};
    tx.update(projectRef,update);tx.update(ref,{uses:invite.uses+1});
    return {project:summary(invite.projectId,{...project,...update}),alreadyJoined:false};
  });
}


// Only shared preparation and meeting/map outcomes enter the live copy; personal answers never do.
export async function handleWorkspace(request,db,services={}){
 const result=await executeWorkspace(request,db,services),action=request.data?.action,id=request.data?.input?.projectId;
 if(SIGNAL_ACTIONS.includes(action)&&request.auth?.uid)await services.live?.signal?.(request.auth.uid)?.catch?.(err=>console.warn('runner signal failed',err?.message));
 if(action==='decks.openChat'&&result?.open)await services.live?.signal?.(request.auth.uid,result.open);
 if(action==='mcp.projectFolder'&&result?.folder)await services.live?.signal?.(request.auth.uid,{folder:result.folder});
 if(action==='mcp.runnerUpdate'&&result?.update)await services.live?.signal?.(request.auth.uid,{update:true});
 if(services.live&&id&&(/^(meetings\.|discussions\.|map\.|sources\.)/.test(action)||['elaborations.save','agendas.recommend','agendas.weights','agendas.choose','agendas.start','agendas.drop','projects.answer','projects.connect','projects.requirements','projects.start','agendas.scope','agendas.capacity','work.decide','work.forward','topics.prepare','topics.mark','mcp.teamSetup','mcp.teamCatalog'].includes(action)))await syncLive(services,id,(await db.doc(`tmgo_projects/${id}`).get()).data());
 return result;
}

const validParts=p=>!!p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===3&&WEIGHT_KEYS.every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=1);
