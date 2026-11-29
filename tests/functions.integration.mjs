import {newGoal,goalStates} from '../functions/goal-planning.mjs';
import {preparationInput} from '../functions/workspace.mjs';
import {meetingGraph} from '../public/meeting.mjs';
import {agendaCards} from '../functions/agendas.mjs';
import {historyGraph} from '../public/history.mjs';
import {preparationGraph,cardTargets} from '../functions/preparation-graph.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {purposeAnalysis} from '../public/first-session.mjs';
import {formDraft as currentFormDraft,formSubmission} from '../public/preparation-form.mjs';
import {ideaPreparation,methodPayload} from '../public/method-preparation.mjs';
import {FORM_SCHEMA,FORM_TOPOLOGY,formPreparationItems,isSolutionTopology,answerKey} from '../functions/project-types.mjs';
import {selectSpan} from '../public/spans.mjs';

// Keep the existing scenarios on their saved chain; the domain cases below use currentFormDraft.
const formDraft=(answer,cached,agenda)=>{const d=currentFormDraft(answer||(!agenda?{preparation:{schema:FORM_SCHEMA,spans:[]}}:null),cached,agenda);delete d.topology;return d;};
const project='demo-teamflow';
const callable=`http://127.0.0.1:5001/${project}/asia-northeast3/workspace`;
async function user(label) {
  const email=`${label}-${randomUUID()}@example.test`,password=randomUUID();
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  const result=await response.json();assert.equal(response.status,200);return {token:result.idToken,uid:result.localId,email,password};
}
async function call(who,action,input={}) {
  const response=await fetch(callable,{method:'POST',headers:{'content-type':'application/json',...(who?{authorization:`Bearer ${who.token}`}:{})},body:JSON.stringify({data:{action,input,expectedUid:who?.uid||null}})});
  const result=await response.json();
  if(result.error)throw Object.assign(new Error(result.error.message),{status:result.error.status});
  assert.equal(response.status,200);return result.result;
}
async function savedUser(label) {const who=await user(label);await call(who,'profile.save',{name:label,email:`${label}@example.test`,github:`team-${label}`,phone:'',visibility:{name:true,email:true,github:true,phone:true}});return who;}
const rejects=(promise,status)=>assert.rejects(promise,error=>error.status===status);

test('a member starts an empty meeting and saves the shared document without publishing nodes',async()=>{
 const owner=await savedUser('emptyowner'),member=await savedUser('emptymember'),outsider=await savedUser('emptyoutsider');
 const projectId=(await call(owner,'projects.create',{name:'안건 없는 회의',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 const invite=await call(owner,'invites.create',{projectId});await call(member,'invites.accept',{code:invite.code});
 let v=await call(member,'projects.get',{projectId});const input={projectId,roundId:v.opening.roundId||null,expectedRevision:0,scopeRevision:v.opening.requirements?.revision||0,accessRevision:v.project.accessRevision,answerRevisions:{}};
 await rejects(call(outsider,'meetings.start',input),'PERMISSION_DENIED');
 await rejects(call(member,'meetings.start',{...input,accessRevision:99}),'FAILED_PRECONDITION');
 const m=(await call(member,'meetings.start',input)).meeting;assert.deepEqual(m.candidates,[]);assert.equal(m.phase,'active');
 await call(member,'meetings.notes',{projectId,meetingId:m.id,expectedRevision:0,base:'',text:'자유 회의에서 정리한 내용'});
 await call(member,'meetings.finish',{projectId,roundId:input.roundId,meetingId:m.id,expectedRevision:m.revision});
 v=await call(owner,'projects.get',{projectId});assert.equal(v.opening.meeting.phase,'completed');assert.equal(v.opening.history[0].document,'자유 회의에서 정리한 내용');assert.equal(v.opening.sharedMappings.length,0);
});

test('creation saves the chosen preparation goal with the project and protects its retry',async()=>{
 const owner=await savedUser('creationgoal'),other=await savedUser('creationgoalother'),goal=newGoal('proposal','plan:'+randomUUID()),input={name:'생성 목표',projectType:'problem-solving',requestId:randomUUID(),preparationGoal:goal};
 const [a,b]=await Promise.all([call(owner,'projects.create',input),call(owner,'projects.create',input)]);assert.equal(a.project.id,b.project.id);
 const view=await call(owner,'projects.get',{projectId:a.project.id});assert.deepEqual(view.opening.board,{revision:1,events:[],conditions:[],goals:[goal],focusGoalId:goal.id});assert.equal(view.opening.phase,'preparing');assert.deepEqual(view.opening.answers,[]);
 await rejects(call(other,'projects.get',{projectId:a.project.id}),'PERMISSION_DENIED');
 await rejects(call(owner,'projects.create',{...input,preparationGoal:{...goal,title:'다른 목표'}}),'ALREADY_EXISTS');
 await rejects(call(owner,'projects.create',{...input,requestId:randomUUID(),preparationGoal:{...goal,checks:[{type:'problem',required:true,scope:'all',confirmation:{mapRevision:0,outlineRevision:0,sharedRevision:0}}]}}),'INVALID_ARGUMENT');
});

test('creation connects selected PDF-style dates to goals and opens the suggested first discussion with server checks',async()=>{
 const owner=await savedUser('deliverable'),other=await savedUser('deliverableother'),goal=newGoal('proposal','plan:'+randomUUID()),event={id:'event:'+randomUUID(),title:'중간 발표',date:'2026-11-20'};goal.title=event.title;goal.eventId=event.id;
 const input={name:'일정 연결',projectType:'problem-solving',requestId:randomUUID(),initialBoard:{events:[event],goals:[goal],focusGoalId:goal.id}};
 const [a,b]=await Promise.all([call(owner,'projects.create',input),call(owner,'projects.create',input)]);assert.equal(a.project.id,b.project.id);const projectId=a.project.id;
 let v=await call(owner,'projects.get',{projectId});assert.equal(v.opening.board.events[0].date,event.date);assert.equal(v.opening.board.goals[0].eventId,event.id);
 await rejects(call(owner,'projects.create',{...input,initialBoard:{...input.initialBoard,events:[{...event,date:'2026-11-21'}]}}),'ALREADY_EXISTS');
 await rejects(call(other,'agendas.choose',{projectId,meetingId:null,expectedRevision:0,mapRevision:0,cardId:'main:problem-definition',choice:'queued'}),'PERMISSION_DENIED');
 const chosen=await call(owner,'agendas.choose',{projectId,meetingId:null,expectedRevision:0,mapRevision:0,cardId:'main:problem-definition',choice:'queued'});
 await call(owner,'agendas.start',{projectId,meetingId:null,expectedRevision:chosen.plan.revision,mapRevision:0,cardIds:['main:problem-definition']});
 v=await call(owner,'projects.get',{projectId});assert.equal(v.opening.phase,'active');assert.equal(v.opening.agendas[0].id,'main:problem-definition');assert.equal(v.opening.requirements.items.problem,'required');assert.equal(v.opening.board.goals[0].eventId,event.id);
});

test('preparation goals are owner-approved, preserve prior data and reject stale confirmation',async()=>{
 const owner=await savedUser('goalowner'),member=await savedUser('goalmember'),other=await savedUser('goalother'),projectId=(await call(owner,'projects.create',{name:'목표 권한 검증',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 const invite=await call(owner,'invites.create',{projectId});await call(member,'invites.accept',{code:invite.code});
 const goal={id:'plan:'+randomUUID(),kind:'custom',title:'데모 준비',eventId:null,checks:[{type:'custom',text:'실제 기기에서 핵심 흐름 확인',scope:'all',required:true}]},value={events:[],conditions:[],goals:[goal],focusGoalId:goal.id};
 const save=(who,value,expectedRevision)=>call(who,'project-data.save',{projectId,kind:'board',value,expectedRevision});
 await rejects(save(member,value,0),'PERMISSION_DENIED');await rejects(save(other,value,0),'PERMISSION_DENIED');await save(owner,value,0);
 await rejects(save(owner,value,0),'FAILED_PRECONDITION');await rejects(save(owner,{...value,goals:[{...goal,checks:[{...goal.checks[0],status:'met'}]}]},1),'INVALID_ARGUMENT');
 const changed=structuredClone(value);changed.goals[0].checks[0].confirmation={mapRevision:99,outlineRevision:0,sharedRevision:0};await rejects(save(owner,changed,1),'FAILED_PRECONDITION');
 changed.goals[0].checks[0].confirmation={mapRevision:0,outlineRevision:0,sharedRevision:0};await save(owner,changed,1);
 await save(member,{events:[],conditions:[{id:'condition:'+randomUUID(),text:'외부 조건 보존'}]},2);
 const route={skipped:['compose:outline'],added:[{id:'route:'+randomUUID(),title:'경쟁 서비스 살펴보기',note:'비교 요청'}]},kept={events:[],conditions:[{id:'condition:'+randomUUID(),text:'외부 조건 보존'}]};
 await rejects(save(member,{...kept,route},3),'PERMISSION_DENIED');await rejects(save(owner,{...kept,route:{skipped:'x'}},3),'INVALID_ARGUMENT');await save(owner,{...kept,route},3);
 await save(member,kept,4);assert.deepEqual((await call(member,'projects.get',{projectId})).opening.board.route,route,'a member save without route keeps the owner route');
 const view=await call(member,'projects.get',{projectId});assert.deepEqual(view.opening.board.goals,changed.goals);assert.equal(view.opening.sharedMappings.length,0);assert.equal(view.opening.history.length,0);
 for(const who of [member,other])await rejects(call(who,'goals.suggest',{projectId,title:'발표'}),'PERMISSION_DENIED');
 await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});const d=currentFormDraft();Object.assign(d.fields,{problem:'중요한 결정을 놓친다',effect:'모두 결정을 확인한다',solution:'공유 도구'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});await call(member,'projects.answer',{projectId,...formSubmission(d)});
 const prepared=await call(owner,'projects.get',{projectId});let meeting=(await call(owner,'meetings.start',{projectId,roundId:prepared.opening.roundId,expectedRevision:0,scopeRevision:prepared.opening.requirements.revision,accessRevision:prepared.project.accessRevision,answerRevisions:Object.fromEntries(prepared.opening.preparations.map(p=>[p.uid,p.revision]))})).meeting;
 for(const c of meeting.candidates)meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:`purpose:${c.id}`,status:'accepted',reason:''})).meeting;
 const finished=await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});assert.equal(finished.sharedRevision,1);const published=await call(owner,'projects.get',{projectId});assert.equal(published.opening.sharedRevision,1);assert.equal(goalStates(published.opening)[0].checks[0].status,'unknown');
});

test('text translation authenticates project access before provider I/O and rejects unsupported payloads',async()=>{
 const member=await savedUser('translationmember'),other=await savedUser('translationoutsider'),projectId=(await call(member,'projects.create',{name:'번역 권한',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 const input={projectId,texts:['Synthetic claim'],language:'ko'};
 await rejects(call(null,'text.translate',input),'UNAUTHENTICATED');await rejects(call(other,'text.translate',input),'PERMISSION_DENIED');
 for(const bad of [{language:'fr'},{texts:['x'.repeat(5001)]},{texts:['']},{endpoint:'https://elsewhere.test'}])await rejects(call(member,'text.translate',{...input,...bad}),'INVALID_ARGUMENT');
});

test('first preparation accepts scope without evidence and does not let stale evidence requirements block the meeting',async()=>{
 const owner=await savedUser('scopewithoutproof'),projectId=(await call(owner,'projects.create',{name:'친절한 첫 준비',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 const items={problem:'required',importance:'required',effect:'required',solution:'later'};
 const start=await call(owner,'projects.start',{projectId,items,expectedRevision:0});assert.equal(start.requirements.items.evidence,'optional');
 const update=await call(owner,'projects.requirements',{projectId,items:{...items,evidence:'required'},expectedRevision:start.requirements.revision});assert.equal(update.requirements.items.evidence,'optional');
 const d=formDraft();Object.assign(d.fields,{problem:'누구의 문제',importance:'현재 피해',effect:'기대 변화'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});
 const view=await call(owner,'projects.get',{projectId}),meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;assert.equal(meeting.phase,'active');
});

test('facilitator edits and linked memos preserve prepared sources, history and revision permissions',async()=>{
 const owner=await savedUser('editowner'),member=await savedUser('editmember'),projectId=(await call(owner,'projects.create',{name:'회의 문구 편집',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'원래 문제',importance:'원래 피해',effect:'원래 기대효과'});d.stage='ready';const prepared=formSubmission(d);await call(owner,'projects.answer',{projectId,...prepared});
 const view=await call(owner,'projects.get',{projectId});let meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
 const frozen=structuredClone(meeting.candidates),nodeId=`purpose:${meeting.candidates[0].id}:problem:0`,input=()=>({projectId,meetingId:meeting.id,expectedRevision:meeting.revision});
 await rejects(call(owner,'meetings.review',{...input(),nodeId,text:'  '}),'INVALID_ARGUMENT');
 const stale=input();meeting=(await call(owner,'meetings.review',{...input(),nodeId,text:'회의에서 수정한 문제\n줄바꿈'})).meeting;assert.deepEqual(meeting.candidates,frozen);await rejects(call(owner,'meetings.review',{...stale,nodeId,text:'낡은 수정'}),'FAILED_PRECONDITION');
 await rejects(call(owner,'meetings.memo',{...input(),parentId:'forged',content:''}),'INVALID_ARGUMENT');
 const added=await call(owner,'meetings.memo',{...input(),parentId:nodeId,content:''});meeting=added.meeting;const memoId=added.memoId;
 await rejects(call(owner,'meetings.memo',{...input(),memoId:'__proto__',content:'오염'}),'INVALID_ARGUMENT');
 meeting=(await call(owner,'meetings.memo',{...input(),memoId,content:'나중에 원인 조사\n담당자 정하기'})).meeting;assert.equal(meeting.memos[memoId].parentId,nodeId);assert.deepEqual(meeting.candidates,frozen);
 meeting=(await call(owner,'meetings.review',{...input(),nodeId:`purpose:${meeting.candidates[0].id}`,status:'accepted',reason:'진행'})).meeting;
 const finished=await call(owner,'meetings.finish',input()),shared=finished.sharedMappings[0],model=preparationGraph({schema:'purpose-v1',sharedMappings:finished.sharedMappings,answers:[]},'problem-solving');
 assert.equal(shared.content,prepared.answer);assert.equal(shared.edits[nodeId].content,'회의에서 수정한 문제\n줄바꿈');assert.ok(model.nodes.some(n=>n.id===nodeId&&n.content===shared.edits[nodeId].content&&n.originalContent===d.fields.problem));assert.ok(model.edges.some(e=>e.from===nodeId&&e.to===memoId&&e.memo));assert.equal(model.nodes.find(n=>n.id===memoId).content,'나중에 원인 조사\n담당자 정하기');
 const history=(await call(member,'projects.get',{projectId})).opening.history[0];assert.deepEqual(history.candidates,frozen);assert.equal(history.memos[memoId].content,shared.memos[memoId].content);
 assert.ok(agendaCards({schema:'purpose-v1',sharedMappings:finished.sharedMappings,answers:[]},'problem-solving').filter(card=>card.role==='memo').every(card=>card.directOnly),'memo discussions require explicit selection');
 meeting=finished.meeting;await rejects(call(owner,'meetings.memo',{...input(),memoId,content:'완료 뒤 수정'}),'FAILED_PRECONDITION');
});

test('next agendas preserve meeting history, isolate drafts and reject stale rounds and non-owner changes',async()=>{
 const owner=await savedUser('deckowner'),member=await savedUser('deckmember'),projectId=(await call(owner,'projects.create',{name:'안건 순환',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'결정이 어렵다',importance:'회의가 길어진다',effect:'시간을 줄인다'});d.stage='ready';const initial=formSubmission(d);await call(owner,'projects.answer',{projectId,...initial});
 const begin=async()=>{const view=await call(owner,'projects.get',{projectId});return call(owner,'meetings.start',{projectId,roundId:view.opening.roundId,expectedRevision:view.opening.meeting?.revision||0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:Object.fromEntries(view.opening.preparations.filter(p=>p.stage==='ready').map(p=>[p.uid,p.revision]))});};
 let {meeting}=await begin();meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:`purpose:${meeting.candidates[0].id}`,status:'accepted',reason:'다음 단계 진행'})).meeting;
 await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});
 const view=await call(owner,'projects.get',{projectId}),snapshot=structuredClone(view.opening.sharedMappings),card=agendaCards(view.opening,'problem-solving').find(c=>c.fills&&c.role==='solution'),choose={projectId,meetingId:meeting.id,expectedRevision:0,cardId:card.id};
 await rejects(call(owner,'agendas.start',choose),'FAILED_PRECONDITION');
 const plan=(await call(owner,'agendas.choose',{...choose,choice:'queued'})).plan;await rejects(call(owner,'agendas.choose',{...choose,choice:'deferred'}),'FAILED_PRECONDITION');
 const started=await call(owner,'agendas.start',{...choose,expectedRevision:plan.revision}),roundId=started.roundId;assert.equal(started.agenda.targetId,card.targetId);
 const next=await call(member,'projects.get',{projectId});assert.equal(next.opening.phase,'active');assert.equal(next.opening.meeting,null);assert.deepEqual(next.opening.answers,[]);assert.deepEqual(next.opening.sharedMappings,snapshot);
 await rejects(call(owner,'projects.answer',{projectId,...initial}),'FAILED_PRECONDITION');await rejects(call(owner,'projects.answer',{projectId,roundId,...initial}),'INVALID_ARGUMENT');
 const fresh=formDraft(null,null,card);fresh.fields.solution='判断の抜けを可視化する';fresh.stage='ready';await call(owner,'projects.answer',{projectId,roundId,...formSubmission(fresh)});
 assert.deepEqual((await call(member,'projects.get',{projectId})).opening.answers,[]);let follow=(await begin()).meeting;
 assert.equal(follow.candidates[0].roundId,roundId);assert.equal(follow.candidates[0].agenda.targetId,card.targetId);
 await rejects(call(owner,'meetings.finish',{projectId,meetingId:follow.id,expectedRevision:follow.revision}),'FAILED_PRECONDITION');
 follow=(await call(owner,'meetings.review',{projectId,roundId,meetingId:follow.id,expectedRevision:follow.revision,nodeId:`purpose:${follow.candidates[0].id}`,status:'accepted',reason:'채택'})).meeting;
 const result=await call(owner,'meetings.finish',{projectId,roundId,meetingId:follow.id,expectedRevision:follow.revision});assert.equal(result.sharedMappings.length,2);assert.deepEqual(result.sharedMappings.find(m=>m.id===snapshot[0].id),snapshot[0]);
 const graph=preparationGraph({schema:'purpose-v1',sharedMappings:result.sharedMappings,answers:[]},'problem-solving');assert.ok(!graph.nodes.some(n=>n.id===card.targetId));assert.ok(graph.nodes.some(n=>n.content===fresh.fields.solution));
 const history=(await call(member,'projects.get',{projectId})).opening.history;assert.deepEqual(history.map(m=>m.id),[follow.id,meeting.id],'members see finished meetings newest first');assert.equal(history[1].decisions[`purpose:${meeting.candidates[0].id}`].reason,'다음 단계 진행');
});

test('callable authentication, onboarding, project ownership, invitation and contacts end to end',async t=>{
  const owner=await savedUser('owner'),member=await savedUser('member'),outsider=await savedUser('outsider'),newcomer=await user('new');
  let id,code,creationInput;
  await t.test('authentication and onboarding are required; spoofed owner fields rejected',async()=>{
    await rejects(call(null,'account'),'UNAUTHENTICATED');
    assert.equal((await call(newcomer,'account')).profile,null);
    await rejects(call(newcomer,'projects.create',{name:'금지',requestId:randomUUID()}),'FAILED_PRECONDITION');
    await rejects(call(owner,'projects.create',{name:'금지',ownerId:outsider.uid,requestId:randomUUID()}),'INVALID_ARGUMENT');
    await rejects(call(owner,'profile.save',{name:'팀원',email:'x',github:'bad handle!'}),'INVALID_ARGUMENT');
  });
  await t.test('creating a blank project is idempotent and isolated to its owner',async()=>{
    const input={name:'새 팀 프로젝트',projectType:'game',requestId:randomUUID()};
    const [a,b]=await Promise.all([call(owner,'projects.create',input),call(owner,'projects.create',input)]);
    creationInput=input;id=a.project.id;assert.equal(id,b.project.id);
    assert.equal((await call(owner,'account')).projects.length,1);
    assert.equal((await call(outsider,'account')).projects.length,0);
    await rejects(call(outsider,'projects.get',{projectId:id}),'PERMISSION_DENIED');
  });
  await t.test('only the owner can issue invitations and preview exposes no contact information',async()=>{
    await rejects(call(outsider,'invites.create',{projectId:id}),'PERMISSION_DENIED');
    code=(await call(owner,'invites.create',{projectId:id})).code;
    const preview=await call(member,'invites.preview',{code});assert.equal(preview.project.name,'새 팀 프로젝트');
    assert.ok(!JSON.stringify(preview).includes('@example.test'));assert.ok(!JSON.stringify(preview).includes(owner.uid));
    await rejects(call(newcomer,'invites.accept',{code}),'FAILED_PRECONDITION');
  });
  await t.test('concurrent accept and repeated accept do not duplicate memberships',async()=>{
    const results=await Promise.all([call(member,'invites.accept',{code}),call(member,'invites.accept',{code})]);
    assert.equal(results.filter(r=>r.alreadyJoined===false).length,1);
    const data=await call(member,'projects.get',{projectId:id});assert.equal(data.members.length,2);assert.ok(results.every(result=>result.project.accessRevision===data.project.accessRevision));
    assert.ok(data.members.some(p=>p.email===owner.email));assert.equal((await call(member,'account')).projects.length,1);
    await rejects(call(member,'invites.revoke',{projectId:id}),'PERMISSION_DENIED');
  });
  await t.test('shared preparation scope is owner-only, validates all modes and rejects stale revisions without touching answers',async()=>{
    const initial=(await call(member,'projects.get',{projectId:id})).opening;
    assert.deepEqual(initial.requirements,{revision:0,items:{goal:'required',importance:'required',solution:'later',evidence:'optional'}});
    const items={goal:'required',importance:'optional',solution:'required',evidence:'later'},input={projectId:id,expectedRevision:0,items};
    
    await rejects(call(outsider,'projects.requirements',input),'PERMISSION_DENIED');
    for(const bad of [{...input,ownerId:member.uid},{...input,items:{...items,evidence:'arbitrary'}},{...input,items:{goal:'required'}},{...input,items:{...items,unknown:'later'}},{...input,expectedRevision:-1}])await rejects(call(owner,'projects.requirements',bad),'INVALID_ARGUMENT');
    const result=await call(owner,'projects.requirements',input);assert.deepEqual(result.requirements,{revision:1,items:{...items,evidence:'optional'}});
    await rejects(call(owner,'projects.requirements',{...input,items:{...items,solution:'later'}}),'FAILED_PRECONDITION');
    const shared=(await call(member,'projects.get',{projectId:id})).opening;assert.deepEqual(shared.requirements,result.requirements);assert.deepEqual(shared.answers,initial.answers);assert.deepEqual(shared.mappings,initial.mappings);
    const answer='목표\n해결법: 도구 만들기\n자료: 참고 링크',preparation={schema:'purpose-v1',stage:'review',statement:'도구 만들기',reason:'',spans:[{label:'goal',start:0,end:2},{label:'solution',start:3,end:14},{label:'evidence',start:15,end:24}]};
    const own=(await call(outsider,'projects.create',{name:'준비 범위 보존',projectType:'problem-solving',requestId:randomUUID()})).project.id;
    await call(outsider,'projects.start',{projectId:own,expectedRevision:0,items});
    const connected=await call(outsider,'projects.connect',{projectId:own,expectedRevision:0,answer,preparation});
    await rejects(call(outsider,'projects.requirements',{projectId:own,expectedRevision:1,items:{goal:'later',importance:'later',solution:'later',evidence:'later'}}),'INVALID_ARGUMENT');
    const shortened=await call(outsider,'projects.requirements',{projectId:own,expectedRevision:1,items:{goal:'required',importance:'later',solution:'later',evidence:'later'}});assert.equal(shortened.question,'현재 프로젝트에서 해결하거나 달성하려는 것은 무엇인가요?');
    const preserved=(await call(outsider,'projects.get',{projectId:own})).opening;assert.deepEqual(preserved.mappings[0],connected.mapping);assert.equal(preserved.answers[0].content,answer);
  });
  await t.test('only the owner can start; saved preparation never opens answers until the session starts',async()=>{
    const items={goal:'required',importance:'optional',solution:'required',evidence:'later'},input={projectId:id,expectedRevision:1,items};
    assert.equal((await call(member,'projects.get',{projectId:id})).opening.phase,'preparing');
    await rejects(call(member,'projects.answer',{projectId:id,answer:'시작 전 답변',expectedRevision:0}),'FAILED_PRECONDITION');
    await rejects(call(owner,'projects.connect',{projectId:id,answer:'시작 전 연결',expectedRevision:0,preparation:{schema:'purpose-v1',stage:'review',spans:[],statement:'초안',reason:''}}),'FAILED_PRECONDITION');
    await rejects(call(outsider,'projects.start',input),'PERMISSION_DENIED');
    await rejects(call(owner,'projects.start',{...input,expectedRevision:0}),'FAILED_PRECONDITION');
    await rejects(call(owner,'projects.start',{...input,items:{...items,solution:'invalid'}}),'INVALID_ARGUMENT');
    const started=await call(owner,'projects.start',input);assert.equal(started.phase,'active');assert.equal(started.requirements.revision,2);assert.equal(typeof started.requirements.startedAt,'number');
    const shared=(await call(member,'projects.get',{projectId:id})).opening;assert.equal(shared.phase,'active');assert.deepEqual(shared.requirements,started.requirements);assert.deepEqual(shared.answers,[]);assert.deepEqual(shared.mappings,[]);
    await rejects(call(owner,'projects.start',{...input,expectedRevision:2}),'FAILED_PRECONDITION');
    const changed=await call(owner,'projects.requirements',{...input,expectedRevision:2,items:{...items,solution:'optional'}});assert.equal(changed.phase,'active');assert.equal(changed.requirements.startedAt,started.requirements.startedAt);
    assert.equal((await call(member,'projects.get',{projectId:id})).opening.phase,'active');
  });
  await t.test('profile changes reach teammates and phone remains optional',async()=>{
    await call(member,'profile.save',{name:'변경한 이름',email:'contact@example.test',github:'member-changed',phone:'010-1234-5678',visibility:{name:true,email:true,github:true,phone:true}});
    // A different contact email in the request is ignored: the account email is kept.
    assert.equal((await call(member,'account')).profile.email,member.email);
    const data=await call(owner,'projects.get',{projectId:id});assert.equal(data.members.find(m=>m.uid===member.uid).phone,'010-1234-5678');
    await rejects(call(outsider,'projects.get',{projectId:id}),'PERMISSION_DENIED');
  });
  await t.test('contacts stay private unless marked public, while owners keep their own values',async()=>{
    const fields={name:'변경한 이름',email:member.email,github:'member-changed',phone:'010-1234-5678'},hidden={name:false,email:false,github:false,phone:false,studentId:false};
    assert.deepEqual((await call(member,'account')).profile.visibility,{name:true,email:true,github:true,phone:true,studentId:false});
    await call(member,'profile.save',{...fields,visibility:hidden});
    const team=(await call(owner,'projects.get',{projectId:id})).members.find(m=>m.uid===member.uid);
    for(const key of Object.keys(fields))assert.equal(team[key],key==='name'?fields.name:'');
    const self=(await call(member,'projects.get',{projectId:id})).members.find(m=>m.uid===member.uid);for(const [key,value] of Object.entries(fields))assert.equal(self[key],key==='name'?value:'');const own=(await call(member,'account')).profile;for(const [key,value] of Object.entries(fields))assert.equal(own[key],value);
    await call(member,'profile.save',fields);assert.deepEqual((await call(member,'account')).profile.visibility,{...hidden,name:true});
    await call(member,'profile.save',{...fields,visibility:{...hidden,name:true,github:true}});
    const partial=(await call(owner,'projects.get',{projectId:id})).members.find(m=>m.uid===member.uid);assert.equal(partial.name,fields.name);assert.equal(partial.github,fields.github);assert.equal(partial.email,'');assert.equal(partial.phone,'');
    await rejects(call(member,'profile.save',{...fields,visibility:{...hidden,email:'true'}}),'INVALID_ARGUMENT');
    await rejects(call(member,'profile.save',{...fields,visibility:{...hidden,ownerId:true}}),'INVALID_ARGUMENT');
    await call(member,'profile.save',{...fields,visibility:{name:true,email:true,github:true,phone:true}});
  });
  await t.test('owners retrieve and reuse their original invitation; the legacy revoke API remains compatible',async()=>{
    const original=await call(owner,'invites.get',{projectId:id});assert.equal(original.code,code);assert.equal(original.uses,1);
    await rejects(call(member,'invites.get',{projectId:id}),'PERMISSION_DENIED');await rejects(call(outsider,'invites.get',{projectId:id}),'PERMISSION_DENIED');
    const next=await call(owner,'invites.create',{projectId:id});assert.deepEqual(next,original);assert.equal((await call(owner,'invites.get',{projectId:id})).code,code);
    await call(outsider,'invites.preview',{code});
    await call(owner,'invites.revoke',{projectId:id});assert.deepEqual(await call(owner,'invites.get',{projectId:id}),{status:'missing'});
    await rejects(call(outsider,'invites.accept',{code}),'NOT_FOUND');
    assert.equal((await call(owner,'projects.get',{projectId:id})).members.length,2);
  });
  await t.test('software kinds drive the opening question and preserve separate member answers',async()=>{
    for(const projectType of [undefined,'constructor','website'])await rejects(call(owner,'projects.create',{name:'금지',projectType,requestId:randomUUID()}),'INVALID_ARGUMENT');
    await rejects(call(owner,'projects.create',{name:'금지',goal:'자연어 목표',projectType:'game',requestId:randomUUID()}),'INVALID_ARGUMENT');
    const game=await call(member,'projects.get',{projectId:id});
    assert.equal(game.project.projectType,'game');assert.match(game.opening.question,/해결하거나 달성/);
    await rejects(call(outsider,'projects.answer',{projectId:id,answer:'접근 금지',expectedRevision:0}),'PERMISSION_DENIED');
    const text='  첫 생각\n두 번째 생각  ';
    await call(member,'projects.answer',{projectId:id,answer:text,expectedRevision:0});
    await call(owner,'projects.answer',{projectId:id,answer:'소유자의 답변',expectedRevision:0});
    await rejects(call(member,'projects.answer',{projectId:id,answer:'오래된 화면',expectedRevision:0}),'FAILED_PRECONDITION');
    await rejects(call(owner,'projects.answer',{projectId:id,answer:'위조',expectedRevision:1,uid:member.uid}),'INVALID_ARGUMENT');
    for(const answer of ['', ' '.repeat(5), 'x'.repeat(4001)])await rejects(call(owner,'projects.answer',{projectId:id,answer,expectedRevision:1}),'INVALID_ARGUMENT');
    const saved=await call(owner,'projects.get',{projectId:id});
    assert.equal(saved.opening.answers.length,1);assert.equal(saved.opening.answers[0].uid,owner.uid);assert.equal((await call(member,'projects.get',{projectId:id})).opening.answers[0].content,text);
    await call(owner,'projects.answer',{projectId:id,answer:'수정한 내 답변',expectedRevision:1});
    assert.equal((await call(owner,'projects.get',{projectId:id})).opening.answers[0].revision,2);assert.ok(!(await call(member,'projects.get',{projectId:id})).opening.answers.some(a=>a.uid===owner.uid));
    const ownerList=await call(owner,'account'),memberList=await call(member,'account');
    assert.deepEqual(Object.keys(ownerList.projects[0].ownAnswer).sort(),['revision','updatedAt']);
    assert.equal(ownerList.projects[0].ownAnswer.revision,2);assert.equal(memberList.projects[0].ownAnswer.revision,1);
    assert.equal(typeof memberList.projects[0].ownAnswer.updatedAt,'number');
    assert.ok(!JSON.stringify(ownerList).includes(text));assert.ok(!JSON.stringify(memberList).includes('수정한 내 답변'));
    const problem=(await call(owner,'projects.create',{name:'문제 해결',projectType:'problem-solving',requestId:randomUUID()})).project;
    assert.equal((await call(owner,'account')).projects.find(p=>p.id===problem.id).ownAnswer,null);
    const start=await call(owner,'projects.get',{projectId:problem.id});
    assert.match(start.opening.question,/어떤 문제를 해결/);assert.doesNotMatch(start.opening.question,/불편이나 피해/);assert.match(start.opening.question,/누구에게 무엇이 좋아지나요/);
    assert.match(game.opening.question,/해결하거나 달성/);assert.match(game.opening.question,/어떤 방법으로 해결하거나 달성할 수 있나요\?$/);
    await call(owner,'projects.start',{projectId:problem.id,expectedRevision:0,items:{goal:'required',importance:'required',solution:'later',evidence:'later'}});
    const raw='대학생이 팀플에서 어려움을 겪는다',prep={stage:'elements',spans:[{label:'who',start:0,end:3}],problem:'',reason:''};
    await call(owner,'projects.answer',{projectId:problem.id,answer:raw,preparation:prep,expectedRevision:0});
    assert.deepEqual((await call(owner,'projects.get',{projectId:problem.id})).opening.mappings,[]);
    const connection={projectId:problem.id,answer:raw,preparation:{...prep,stage:'review',problem:'팀플의 어려움'},expectedRevision:1};
    const connected=await call(owner,'projects.connect',connection);assert.equal(connected.mapping.content,raw);assert.equal(connected.answer.revision,2);
    assert.equal((await call(owner,'projects.connect',connection)).mapping.id,connected.mapping.id);
    assert.equal((await call(owner,'projects.connect',{...connection,expectedRevision:2})).mapping.id,connected.mapping.id);
    assert.equal((await call(owner,'projects.get',{projectId:problem.id})).opening.mappings.length,1);
    await rejects(call(member,'projects.connect',connection),'PERMISSION_DENIED');
    await rejects(call(owner,'projects.connect',{...connection,preparation:{...connection.preparation,spans:[{label:'who',start:0,end:999}]}}),'INVALID_ARGUMENT');
    await call(owner,'projects.answer',{projectId:problem.id,answer:'새 원문',expectedRevision:2});
    assert.equal((await call(owner,'projects.get',{projectId:problem.id})).opening.mappings[0].content,raw);
    const purposeRaw='목표를 달성하고 싶다. 중요한 이유다.',purposePrep={schema:'purpose-v1',stage:'elements',spans:[{label:'goal',start:0,end:12},{label:'importance',start:13,end:purposeRaw.length}],statement:'',reason:''};
    await call(owner,'projects.answer',{projectId:problem.id,answer:purposeRaw,preparation:purposePrep,expectedRevision:3});
    await call(owner,'projects.connect',{projectId:problem.id,answer:purposeRaw,preparation:{...purposePrep,stage:'review',statement:'목표 달성'},expectedRevision:4});
    const mixed=(await call(owner,'projects.get',{projectId:problem.id})).opening;assert.equal(mixed.schema,'purpose-v1');assert.equal(mixed.mappings.length,2);assert.ok(mixed.mappings.some(m=>m.preparation.problem==='팀플의 어려움'));
    await call(owner,'projects.answer',{projectId:id,answer:purposeRaw,preparation:purposePrep,expectedRevision:2});
    await call(owner,'projects.connect',{projectId:id,answer:purposeRaw,preparation:{...purposePrep,stage:'review',statement:'게임 목표'},expectedRevision:3});
    assert.equal((await call(owner,'projects.get',{projectId:id})).opening.mappings.length,1);
    await rejects(call(owner,'projects.answer',{projectId:id,answer:purposeRaw,preparation:{...purposePrep,spans:[{label:'who',start:0,end:2}]},expectedRevision:4}),'INVALID_ARGUMENT');


  });
  await t.test('Firestore rejects authenticated direct reads and writes',async()=>{
    const url=`http://127.0.0.1:8080/v1/projects/${project}/databases/(default)/documents/tmgo_profiles/${owner.uid}`;
    const headers={'content-type':'application/json',authorization:`Bearer ${owner.token}`};
    assert.equal((await fetch(url,{headers})).status,403);
    const inviteUrl=`http://127.0.0.1:8080/v1/projects/${project}/databases/(default)/documents/tmgo_invites/${createHash('sha256').update(code).digest('hex')}`;
    assert.equal((await fetch(inviteUrl,{headers})).status,403);
    assert.equal((await fetch(url,{method:'PATCH',headers,body:JSON.stringify({fields:{name:{stringValue:'공격'}}})})).status,403);
    assert.equal((await call(owner,'account')).profile.name,'owner');
  });
  await t.test('Storage permits only member uploads under their own path and prevents overwrites',async s=>{
    const {initializeApp,deleteApp}=await import('firebase/app');
    const {getAuth,connectAuthEmulator,signInWithEmailAndPassword}=await import('firebase/auth');
    const {getStorage,connectStorageEmulator,ref,uploadBytes,getBytes,deleteObject}=await import('firebase/storage');
    const instances=[];
    async function storage(who) {
      const app=initializeApp({apiKey:'demo-key',projectId:project,appId:'1:123:web:demo',storageBucket:'demo-teamflow.appspot.com'},who.uid);instances.push(app);
      const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
      await signInWithEmailAndPassword(auth,who.email,who.password);
      const bucket=getStorage(app);connectStorageEmulator(bucket,'127.0.0.1',9199);return bucket;
    }
    try {
      const a=await storage(owner),b=await storage(member),c=await storage(outsider);
      const path=`projects/${id}/files/${owner.uid}/check.txt`,data=new TextEncoder().encode('test attachment');
      await uploadBytes(ref(a,path),data,{contentType:'text/plain'});
      assert.deepEqual(new Uint8Array(await getBytes(ref(b,path))),data);
      // Isolate denied requests so transport retries cannot obscure which permission check failed.
      const denied=[()=>uploadBytes(ref(c,`projects/${id}/files/${outsider.uid}/bad.txt`),data),()=>uploadBytes(ref(b,path),data),()=>uploadBytes(ref(a,path),data),()=>getBytes(ref(c,path)),()=>deleteObject(ref(a,path)),()=>uploadBytes(ref(a,`projects/${id}/files/${owner.uid}/large.bin`),new Uint8Array(10*1024*1024+1))];
      for(const request of denied)await assert.rejects(request(),e=>e.code==='storage/unauthorized');
      await s.test('leaving and deletion revoke access, and deletion has no restore path',async()=>{
        const before=await call(owner,'projects.get',{projectId:id}),revision=before.project.accessRevision;
        const input={projectId:id,expectedRevision:revision};
        await rejects(call(owner,'projects.leave',input),'FAILED_PRECONDITION');await rejects(call(outsider,'projects.leave',input),'PERMISSION_DENIED');
        await rejects(call(member,'projects.delete',{...input,confirmation:before.project.name}),'PERMISSION_DENIED');
        await rejects(call(member,'projects.leave',{...input,expectedRevision:revision-1}),'FAILED_PRECONDITION');
        await call(member,'projects.leave',input);
        await rejects(call(member,'projects.get',{projectId:id}),'PERMISSION_DENIED');
        await rejects(call(member,'projects.answer',{projectId:id,expectedRevision:1,answer:'탈퇴 뒤 쓰기'}),'PERMISSION_DENIED');
        await assert.rejects(getBytes(ref(b,path)),e=>e.code==='storage/unauthorized');
        assert.ok(!(await call(member,'account')).projects.some(p=>p.id===id));
        const afterLeave=await call(owner,'projects.get',{projectId:id});assert.equal(afterLeave.members.length,before.members.length-1);assert.deepEqual(afterLeave.opening,{...before.opening,preparations:before.opening.preparations.filter(p=>p.uid!==member.uid)});
        const invite=await call(owner,'invites.create',{projectId:id});await call(member,'invites.accept',{code:invite.code});
        const rejoined=await call(owner,'projects.get',{projectId:id});assert.deepEqual(rejoined.opening,before.opening);assert.deepEqual(new Uint8Array(await getBytes(ref(b,path))),data);
        const deletion={projectId:id,expectedRevision:rejoined.project.accessRevision,confirmation:rejoined.project.name};
        await rejects(call(owner,'projects.delete',{...deletion,expectedRevision:revision}),'FAILED_PRECONDITION');
        await rejects(call(owner,'projects.delete',{...deletion,confirmation:'다른 프로젝트'}),'INVALID_ARGUMENT');
        await rejects(call(owner,'projects.delete',{...deletion,memberIds:[]}),'INVALID_ARGUMENT');
        await call(owner,'projects.delete',deletion);
        for(const who of [owner,member,outsider])await rejects(call(who,'projects.get',{projectId:id}),'PERMISSION_DENIED');
        await rejects(call(owner,'projects.create',creationInput),'FAILED_PRECONDITION');
        await rejects(call(member,'invites.preview',{code:invite.code}),'NOT_FOUND');await rejects(call(member,'invites.accept',{code:invite.code}),'NOT_FOUND');
        await assert.rejects(getBytes(ref(a,path)),e=>e.code==='storage/unauthorized');await assert.rejects(getBytes(ref(b,path)),e=>e.code==='storage/unauthorized');
        await assert.rejects(uploadBytes(ref(a,`projects/${id}/files/${owner.uid}/deleted.txt`),data),e=>e.code==='storage/unauthorized');
        const ownerAccount=await call(owner,'account');assert.ok(!ownerAccount.projects.some(p=>p.id===id));assert.equal(ownerAccount.deletedProjects,undefined);
        assert.ok(!(await call(member,'account')).projects.some(p=>p.id===id));
        await rejects(call(owner,'projects.restore',{projectId:id,expectedRevision:deletion.expectedRevision+1}),'INVALID_ARGUMENT');
        await rejects(call(outsider,'invites.accept',{code:invite.code}),'NOT_FOUND');
      });
    } finally {await Promise.all(instances.map(app=>deleteApp(app)));}
  });
  await t.test('ownership transfers atomically to an existing member, preserving the original invite and session data',async()=>{
    const created=(await call(owner,'projects.create',{name:'소유권 보존 검사',projectType:'game',requestId:randomUUID()})).project;
    const projectId=created.id,[invite,repeated]=await Promise.all([call(owner,'invites.create',{projectId}),call(owner,'invites.create',{projectId})]);assert.deepEqual(repeated,invite);await call(member,'invites.accept',{code:invite.code});
    await call(owner,'projects.start',{projectId,expectedRevision:0,items:{goal:'required',importance:'required',solution:'later',evidence:'later'}});
    await call(owner,'projects.connect',{projectId,answer:'  보존할 원문\n두 번째 줄',expectedRevision:0,preparation:{schema:'purpose-v1',stage:'review',spans:[{label:'goal',start:2,end:8},{label:'importance',start:9,end:15}],statement:'보존할 목표',reason:''}});
    const before=await call(owner,'projects.get',{projectId}),input={projectId,newOwnerUid:member.uid,expectedRevision:before.project.accessRevision};
    await rejects(call(member,'projects.transfer',input),'PERMISSION_DENIED');await rejects(call(outsider,'projects.transfer',input),'PERMISSION_DENIED');
    for(const invalid of [{...input,newOwnerUid:owner.uid},{...input,newOwnerUid:outsider.uid},{...input,newOwnerUid:''},{...input,ownerId:member.uid}])await rejects(call(owner,'projects.transfer',invalid),'INVALID_ARGUMENT');
    await rejects(call(owner,'projects.transfer',{...input,expectedRevision:0}),'FAILED_PRECONDITION');
    const attempts=await Promise.allSettled([call(owner,'projects.transfer',input),call(owner,'projects.transfer',input)]);assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);assert.equal(attempts.find(x=>x.status==='rejected').reason.status,'PERMISSION_DENIED');
    const transferred=attempts.find(x=>x.status==='fulfilled').value.project;assert.equal(transferred.ownerId,member.uid);assert.equal(transferred.accessRevision,input.expectedRevision+1);
    // Map connections are private to their author, so compare the owner's own view; the member sees none of them.
    const after=await call(member,'projects.get',{projectId});assert.deepEqual((await call(owner,'projects.get',{projectId})).opening,before.opening);assert.deepEqual(after.opening.mappings,[]);assert.deepEqual(after.opening.answers,[]);assert.deepEqual(after.members.map(m=>m.uid).sort(),before.members.map(m=>m.uid).sort());assert.equal(after.members.find(m=>m.uid===owner.uid).role,'member');
    assert.equal((await call(member,'invites.get',{projectId})).code,invite.code);assert.equal((await call(member,'invites.create',{projectId})).expiresAt,invite.expiresAt);
    await rejects(call(owner,'invites.get',{projectId}),'PERMISSION_DENIED');await rejects(call(owner,'invites.create',{projectId}),'PERMISSION_DENIED');await rejects(call(owner,'invites.revoke',{projectId}),'PERMISSION_DENIED');
    await rejects(call(owner,'projects.delete',{projectId,expectedRevision:transferred.accessRevision,confirmation:created.name}),'PERMISSION_DENIED');
    await rejects(call(owner,'projects.transfer',{...input,expectedRevision:transferred.accessRevision}),'PERMISSION_DENIED');
    await rejects(call(member,'projects.leave',{projectId,expectedRevision:transferred.accessRevision}),'FAILED_PRECONDITION');
    await call(owner,'projects.leave',{projectId,expectedRevision:transferred.accessRevision});await rejects(call(owner,'projects.get',{projectId}),'PERMISSION_DENIED');
    assert.deepEqual((await call(member,'projects.get',{projectId})).opening,{...before.opening,mappings:[],answers:[],preparations:before.opening.preparations.filter(p=>p.uid===member.uid)});
  });
  await t.test('meeting snapshots, whole-proposal discussion and publishing preserve sources and enforce roles and revisions',async()=>{
    const facilitator=await savedUser('facilitator'),guest=await savedUser('meetingguest');
    const projectId=(await call(facilitator,'projects.create',{name:'실제 회의 검사',projectType:'problem-solving',requestId:randomUUID()})).project.id;
    const invite=await call(facilitator,'invites.create',{projectId});await call(guest,'invites.accept',{code:invite.code});
    const items={goal:'required',importance:'required',solution:'optional',evidence:'later'};
    await call(facilitator,'projects.start',{projectId,expectedRevision:0,items});
    const startInput=async()=>{const view=await call(facilitator,'projects.get',{projectId});return {projectId,expectedRevision:view.opening.meeting?.revision||0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:Object.fromEntries(view.opening.preparations.filter(p=>p.stage==='ready').map(p=>[p.uid,p.revision]))};};
    await rejects(call(facilitator,'meetings.start',{...await startInput(),accessRevision:99}),'FAILED_PRECONDITION');
    const raw='  팀 회의를 돕고 싶다.\n진행 부담이 크기 때문이다.',prep={schema:'purpose-v1',stage:'ready',statement:'팀 회의 돕기',reason:'각자의 준비',spans:[{label:'goal',start:2,end:14},{label:'importance',start:15,end:raw.length}]};
    await call(facilitator,'projects.answer',{projectId,answer:raw,preparation:prep,expectedRevision:0});await call(guest,'projects.answer',{projectId,answer:raw+' 다른 의견',preparation:prep,expectedRevision:0});
    const privateView=await call(guest,'projects.get',{projectId});assert.equal(privateView.opening.answers.length,1);assert.equal(privateView.opening.answers[0].uid,guest.uid);assert.equal(privateView.opening.meeting,null);assert.equal(privateView.opening.preparations.filter(p=>p.stage==='ready').length,2);
    const stale=await startInput();await call(guest,'projects.answer',{projectId,answer:raw+' 수정',preparation:prep,expectedRevision:1});
    await rejects(call(facilitator,'meetings.start',stale),'FAILED_PRECONDITION');await rejects(call(outsider,'meetings.start',await startInput()),'PERMISSION_DENIED');
    const input=await startInput(),attempts=await Promise.allSettled([call(facilitator,'meetings.start',input),call(facilitator,'meetings.start',input)]);assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
    let meeting=(await call(guest,'projects.get',{projectId})).opening.meeting;assert.equal(meeting.candidates.length,2);assert.equal(meeting.schema,'opening-meeting-v1');
    const frozen=structuredClone(meeting.candidates),candidate=meeting.candidates.find(c=>c.uid===facilitator.uid),nodeId=`purpose:${candidate.id}`,childId=`${nodeId}:importance:1`;
    assert.deepEqual((await call(guest,'projects.get',{projectId})).opening.meeting.candidates,frozen);
    const review={projectId,meetingId:meeting.id,nodeId,expectedRevision:meeting.revision,status:'accepted',reason:'목표에 맞음'};
    await rejects(call(outsider,'meetings.review',review),'PERMISSION_DENIED');await rejects(call(facilitator,'meetings.review',{...review,nodeId:'forged-node'}),'INVALID_ARGUMENT');await rejects(call(facilitator,'meetings.review',{...review,status:'automatic'}),'INVALID_ARGUMENT');
    meeting=(await call(guest,'meetings.review',{projectId,meetingId:meeting.id,nodeId,expectedRevision:meeting.revision,note:'찬성하나 근거가 더 필요함'})).meeting;
    await rejects(call(facilitator,'meetings.review',review),'FAILED_PRECONDITION');meeting=(await call(facilitator,'meetings.review',{...review,expectedRevision:meeting.revision})).meeting;assert.equal(meeting.decisions[childId].status,'accepted','the whole-proposal decision reaches its nodes');
    // Since D167 every node is judged on its own (cardDecisions), so judging a child node is allowed.
    // '다음에 정하기' (deferred) is a choice, and unjudged nodes stay deferred, so a meeting may finish before every proposal is judged (D167).
    meeting=(await call(facilitator,'meetings.review',{...review,nodeId:`purpose:${meeting.candidates[1].id}`,status:'rejected',reason:'다른 방향',expectedRevision:meeting.revision})).meeting;
    const finish={projectId,meetingId:meeting.id,expectedRevision:meeting.revision};await rejects(call(facilitator,'meetings.finish',{...finish,expectedRevision:1}),'FAILED_PRECONDITION');
    const result=await call(facilitator,'meetings.finish',finish);assert.equal(result.meeting.phase,'completed');assert.equal(result.sharedMappings.length,2);
    const shared=await call(guest,'projects.get',{projectId});assert.deepEqual(shared.opening.sharedMappings,result.sharedMappings);assert.deepEqual(shared.opening.meeting.candidates,frozen);assert.equal(shared.opening.sharedMappings.find(m=>m.uid===facilitator.uid).content,raw);assert.equal(shared.opening.sharedMappings.find(m=>m.uid===facilitator.uid).nodeDecisions[childId].reason,'목표에 맞음');assert.equal(shared.opening.sharedMappings.find(m=>m.uid===guest.uid).decision.status,'rejected');
    await rejects(call(facilitator,'meetings.review',{...review,expectedRevision:result.meeting.revision}),'FAILED_PRECONDITION');
    assert.equal(shared.opening.phase,'planning');await rejects(call(facilitator,'meetings.start',{...await startInput(),accessRevision:99}),'FAILED_PRECONDITION');
  });
  await t.test('repainted source ranges save and finish without blank fragments or changed source text',async()=>{
    const painter=await savedUser('painter');
    const {project:created}=await call(painter,'projects.create',{name:'Repaint regression',projectType:'problem-solving',requestId:randomUUID()});
    const projectId=created.id,items={goal:'required',importance:'required',solution:'optional',evidence:'optional'};
    await call(painter,'projects.start',{projectId,items,expectedRevision:0});
    const raw='AI시대가 되어 너무 팀플이 힘들더라 근데 팀플 의사결정은 옛날이랑 똑같아서 너무 어려움;;; 이걸 해결해야함.. 앤트로픽 2026년 10월 16일 보고서를 보셈';
    const roles=Object.keys(items);let spans=purposeAnalysis(raw);
    spans=selectSpan(raw,spans,'solution',0,raw.length,roles);
    for(const s of purposeAnalysis(raw))spans=selectSpan(raw,spans,s.label,s.start,s.end,roles);
    assert.ok(spans.every(s=>raw.slice(s.start,s.end).trim()));assert.ok(!spans.some(s=>s.label==='solution'));
    const prep={schema:'purpose-v1',stage:'elements',spans:spans.map(({label,start,end})=>({label,start,end})),statement:'이걸 해결해야함..',reason:''};
    for(const [revision,stage] of ['elements','review','ready'].entries())await call(painter,'projects.answer',{projectId,answer:raw,preparation:{...prep,stage},expectedRevision:revision});
    const answer=(await call(painter,'projects.get',{projectId})).opening.answers[0];assert.equal(answer.content,raw);assert.equal(answer.preparation.stage,'ready');assert.deepEqual(answer.preparation.spans,prep.spans);
    await rejects(call(painter,'projects.answer',{projectId,answer:raw,preparation:{...prep,spans:[{label:'goal',start:raw.indexOf(' '),end:raw.indexOf(' ')+1}]},expectedRevision:3}),'INVALID_ARGUMENT');
  });
  await t.test('multiple proposals enforce independent ownership, revisions, privacy and meeting decisions',async()=>{
    const writer=await savedUser('multiwriter'),peer=await savedUser('multipeer');
    const projectId=(await call(writer,'projects.create',{name:'여러 안',projectType:'problem-solving',requestId:randomUUID()})).project.id;
    const invite=await call(writer,'invites.create',{projectId});await call(peer,'invites.accept',{code:invite.code});
    await call(writer,'projects.start',{projectId,items:{goal:'required',importance:'optional',solution:'later',evidence:'later'},expectedRevision:0});
    const raw='첫 방향',preparation={schema:'purpose-v1',stage:'ready',spans:[{label:'goal',start:0,end:4}],statement:raw,reason:''},proposalId=randomUUID();
    await call(writer,'projects.answer',{projectId,answer:raw,preparation,expectedRevision:0});
    await call(writer,'projects.answer',{projectId,proposalId,answer:'다른 방향',preparation:{...preparation,statement:'다른 방향'},expectedRevision:0});
    const before=(await call(writer,'projects.get',{projectId})).opening;assert.equal(before.answers.length,2);assert.equal(before.preparations.filter(p=>p.stage==='ready').length,2);
    assert.equal((await call(peer,'projects.get',{projectId})).opening.answers.length,0);
    await rejects(call(peer,'projects.answer',{projectId,proposalId,answer:raw,preparation,expectedRevision:1}),'PERMISSION_DENIED');
    await rejects(call(writer,'projects.answer',{projectId,proposalId:'__proto__',answer:raw,preparation,expectedRevision:0}),'INVALID_ARGUMENT');
    await rejects(call(writer,'projects.answer',{projectId,proposalId,answer:raw,preparation,expectedRevision:0}),'FAILED_PRECONDITION');
    const revisions=Object.fromEntries(before.preparations.filter(p=>p.stage==='ready').map(p=>[p.uid+(p.proposalId?'/'+p.proposalId:''),p.revision]));
    await call(writer,'projects.answer',{projectId,proposalId,answer:'다른 방향',preparation:{...preparation,stage:'review'},expectedRevision:1});
    const start={projectId,expectedRevision:0,scopeRevision:1,accessRevision:1,answerRevisions:revisions};await rejects(call(writer,'meetings.start',start),'FAILED_PRECONDITION');
    await call(writer,'projects.answer',{projectId,proposalId,answer:'다른 방향',preparation,expectedRevision:2});
    start.answerRevisions[writer.uid+'/'+proposalId]=3;
    for(let i=0;i<18;i++)await call(writer,'projects.answer',{projectId,proposalId:randomUUID(),answer:raw,preparation:{...preparation,stage:'write'},expectedRevision:0});
    await rejects(call(writer,'projects.answer',{projectId,proposalId:randomUUID(),answer:raw,preparation,expectedRevision:0}),'RESOURCE_EXHAUSTED');
    const meeting=(await call(writer,'meetings.start',start)).meeting;assert.equal(meeting.candidates.length,2);assert.notEqual(meeting.candidates[0].id,meeting.candidates[1].id);assert.equal(new Set(meeting.candidates.map(c=>c.uid)).size,1);
    const review=await call(writer,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:1,nodeId:'purpose:'+meeting.candidates[0].id,status:'accepted',reason:'첫 번째 검토'});
    const second=await call(writer,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:review.meeting.revision,nodeId:'purpose:'+meeting.candidates[1].id,status:'rejected',reason:'다른 안 선택'});const finished=await call(writer,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:second.meeting.revision});assert.equal(finished.sharedMappings.length,2);assert.deepEqual(new Set(finished.sharedMappings.map(m=>m.decision.status)),new Set(['accepted','rejected']));
    const after=(await call(writer,'projects.get',{projectId})).opening;assert.equal(after.answers.find(a=>!a.proposalId).content,raw);assert.equal(after.answers.find(a=>a.proposalId===proposalId).revision,3);
  });
  await t.test('invite guessing is rate limited on the server' ,async()=>{
    const spammer=await savedUser('spammer');
    for(let i=0;i<20;i++)await rejects(call(spammer,'invites.preview',{code:'x'.repeat(22)}),'NOT_FOUND');
    await rejects(call(spammer,'invites.preview',{code:'x'.repeat(22)}),'RESOURCE_EXHAUSTED');
  });
});

test('required form fields are enforced by Functions, incomplete drafts survive and scope changes invalidate readiness',async()=>{
 const who=await savedUser('required-form'),projectId=(await call(who,'projects.create',{name:'필수 폼 검증',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 const items=formPreparationItems();const initial=await call(who,'projects.get',{projectId});assert.deepEqual(initial.opening.requirements.items,formPreparationItems(null,FORM_TOPOLOGY));
 await call(who,'projects.start',{projectId,items,expectedRevision:0});
 const draft=formDraft();draft.fields.problem='의사결정이 어렵다';draft.stage='ready';const partial=formSubmission(draft);
 await rejects(call(who,'projects.answer',{projectId,...partial}),'INVALID_ARGUMENT');await rejects(call(who,'projects.answer',{projectId,...partial}),'INVALID_ARGUMENT');
 draft.stage='write';await call(who,'projects.answer',{projectId,...formSubmission(draft)});draft.revision=1;
 assert.equal((await call(who,'projects.get',{projectId})).opening.answers[0].preparation.stage,'write');
 Object.assign(draft.fields,{importance:'팀원들이 반복 회의로 시간을 쓴다',effect:'회의 시간을 줄일 수 있다'});draft.stage='ready';
 await call(who,'projects.answer',{projectId,...formSubmission(draft)});draft.revision=2;
 const ready=(await call(who,'projects.get',{projectId})).opening;assert.equal(ready.preparations[0].missingRequired,false);assert.equal(ready.answers[0].preparation.schema,FORM_SCHEMA);
 await call(who,'projects.requirements',{projectId,items:{...items,solution:'required'},expectedRevision:1});
 const changed=(await call(who,'projects.get',{projectId}));assert.equal(changed.opening.preparations[0].missingRequired,true);assert.equal(changed.opening.answers[0].revision,2);
 await rejects(call(who,'meetings.start',{projectId,expectedRevision:0,scopeRevision:2,accessRevision:changed.project.accessRevision,answerRevisions:{[who.uid]:2}}),'FAILED_PRECONDITION');
 draft.fields.solution='논의 흐름을 보여 주는 도구를 만든다';await call(who,'projects.answer',{projectId,...formSubmission(draft)});
 const meeting=await call(who,'meetings.start',{projectId,expectedRevision:0,scopeRevision:2,accessRevision:changed.project.accessRevision,answerRevisions:{[who.uid]:3}});assert.equal(meeting.meeting.candidates.length,1);
 const legacy={...formSubmission(draft),expectedRevision:3};legacy.preparation.schema='purpose-v1';legacy.preparation.spans=legacy.preparation.spans.filter(s=>s.label!=='effect').map(s=>({...s,label:s.label==='problem'?'goal':s.label}));await rejects(call(who,'projects.answer',{projectId,...legacy}),'INVALID_ARGUMENT');
 const bad={...formSubmission(draft),expectedRevision:3};bad.preparation.spans[0].label='goal';await rejects(call(who,'projects.answer',{projectId,...bad}),'INVALID_ARGUMENT');
});

test('a batch prepares same-role agendas separately and carries every target into one meeting',async()=>{
 const owner=await savedUser('batchowner'),member=await savedUser('batchmember'),projectId=(await call(owner,'projects.create',{name:'여러 안건 함께',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'첫 문제',importance:'첫 피해',effect:'첫 변화'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});
 const initialProposal=randomUUID();d.fields.problem='다른 문제';await call(owner,'projects.answer',{projectId,proposalId:initialProposal,...formSubmission(d)});
 const begin=async()=>{const v=await call(owner,'projects.get',{projectId});return call(owner,'meetings.start',{projectId,roundId:v.opening.roundId,expectedRevision:v.opening.meeting?.revision||0,scopeRevision:v.opening.requirements.revision,accessRevision:v.project.accessRevision,answerRevisions:Object.fromEntries(v.opening.preparations.filter(p=>p.stage==='ready'&&!p.missingRequired).map(p=>[p.uid+(p.proposalId?'/'+p.proposalId:''),p.revision]))});};
 let {meeting}=await begin();for(const c of meeting.candidates)meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+c.id,status:'accepted',reason:''})).meeting;
 await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});
 const view=await call(owner,'projects.get',{projectId}),cards=agendaCards(view.opening,'problem-solving').filter(c=>c.fills&&c.role==='solution');assert.equal(cards.length,2);let revision=0;
 for(const card of cards)revision=(await call(owner,'agendas.choose',{projectId,meetingId:meeting.id,expectedRevision:revision,cardId:card.id,choice:'queued'})).plan.revision;
 const request={projectId,meetingId:meeting.id,expectedRevision:revision,cardIds:cards.map(c=>c.id)};
 await rejects(call(owner,'agendas.start',{...request,cardIds:[cards[0].id,cards[0].id]}),'INVALID_ARGUMENT');
 const batch=await call(owner,'agendas.start',request),roundId=batch.roundId;assert.equal(batch.agendas.length,2);await rejects(call(owner,'agendas.start',request),'FAILED_PRECONDITION');
 const answer=formDraft(null,null,cards[0]);answer.fields.solution='첫 안건의 해결법';answer.stage='ready';
 await rejects(call(owner,'projects.answer',{projectId,roundId,...formSubmission(answer)}),'INVALID_ARGUMENT');
 await call(owner,'projects.answer',{projectId,roundId,agendaId:cards[0].id,...formSubmission(answer)});await rejects(begin(),'FAILED_PRECONDITION');
 await rejects(call(owner,'projects.answer',{projectId,roundId,agendaId:cards[1].id,...formSubmission({...answer,revision:1})}),'INVALID_ARGUMENT');
 const second=randomUUID();answer.fields.solution='다른 안건의 해결법';await call(owner,'projects.answer',{projectId,roundId,agendaId:cards[1].id,proposalId:second,...formSubmission(answer)});
 const privateView=await call(member,'projects.get',{projectId});assert.deepEqual(privateView.opening.answers,[]);assert.equal(privateView.opening.preparations.filter(p=>p.stage==='ready'&&!p.missingRequired).length,2);
 let follow=(await begin()).meeting;assert.deepEqual(follow.candidates.map(c=>c.agenda.id).sort(),cards.map(c=>c.id).sort());
 for(const c of follow.candidates)follow=(await call(owner,'meetings.review',{projectId,roundId,meetingId:follow.id,expectedRevision:follow.revision,nodeId:'purpose:'+c.id,status:'accepted',reason:''})).meeting;
 const result=await call(owner,'meetings.finish',{projectId,roundId,meetingId:follow.id,expectedRevision:follow.revision}),graph=preparationGraph({schema:'purpose-v1',sharedMappings:result.sharedMappings,answers:[]},'problem-solving');
 for(const card of cards){assert.ok(!graph.nodes.some(n=>n.id===card.targetId));const node=graph.nodes.find(n=>n.agenda?.id===card.id);assert.ok(node);assert.equal(node.content,card.id===cards[0].id?'첫 안건의 해결법':'다른 안건의 해결법');}
 const history=(await call(owner,'projects.get',{projectId})).opening.history;assert.equal(history.length,2);assert.equal(history[0].candidates.length,2);
});

test('the team starts a meeting right away on chosen agendas before anyone prepares (D232)',async()=>{
 const owner=await savedUser('batchowner'),member=await savedUser('batchmember'),projectId=(await call(owner,'projects.create',{name:'여러 안건 함께',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'첫 문제',importance:'첫 피해',effect:'첫 변화'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});
 const initialProposal=randomUUID();d.fields.problem='다른 문제';await call(owner,'projects.answer',{projectId,proposalId:initialProposal,...formSubmission(d)});
 const begin=async()=>{const v=await call(owner,'projects.get',{projectId});return call(owner,'meetings.start',{projectId,roundId:v.opening.roundId,expectedRevision:v.opening.meeting?.revision||0,scopeRevision:v.opening.requirements.revision,accessRevision:v.project.accessRevision,answerRevisions:Object.fromEntries(v.opening.preparations.filter(p=>p.stage==='ready'&&!p.missingRequired).map(p=>[p.uid+(p.proposalId?'/'+p.proposalId:''),p.revision]))});};
 let {meeting}=await begin();for(const c of meeting.candidates)meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+c.id,status:'accepted',reason:''})).meeting;
 await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});
 const view=await call(owner,'projects.get',{projectId}),cards=agendaCards(view.opening,'problem-solving').filter(c=>c.fills&&c.role==='solution');assert.equal(cards.length,2);let revision=0;
 for(const card of cards)revision=(await call(owner,'agendas.choose',{projectId,meetingId:meeting.id,expectedRevision:revision,cardId:card.id,choice:'queued'})).plan.revision;
 await call(owner,'agendas.start',{projectId,meetingId:meeting.id,expectedRevision:revision,cardIds:cards.map(c=>c.id)});
 const v=await call(member,'projects.get',{projectId}),input={projectId,roundId:v.opening.roundId,expectedRevision:v.opening.meeting?.revision||0,scopeRevision:v.opening.requirements?.revision||0,accessRevision:v.project.accessRevision,answerRevisions:{}};
 await rejects(call(member,'meetings.start',input),'FAILED_PRECONDITION');
 const direct=(await call(member,'meetings.start',{...input,skipUnprepared:true})).meeting;assert.equal(direct.phase,'active');assert.deepEqual(direct.candidates,[]);
 await call(member,'meetings.finish',{projectId,roundId:input.roundId,meetingId:direct.id,expectedRevision:direct.revision});
 assert.equal((await call(owner,'projects.get',{projectId})).opening.meeting.phase,'completed');
});


test('the facilitator fills a slot while meeting deletion is rejected and original nodes remain in the map and record',async()=>{
 const owner=await savedUser('fillowner'),member=await savedUser('fillmember'),projectId=(await call(owner,'projects.create',{name:'채우기와 지우기',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'결정이 어렵다',importance:'회의가 길어진다',effect:'시간을 줄인다'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});
 const view=await call(owner,'projects.get',{projectId});let meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
 const cid=meeting.candidates[0].id,slot=`gap:purpose:${cid}:solution`,importance=`purpose:${cid}:importance:1`,input=()=>({projectId,meetingId:meeting.id,expectedRevision:meeting.revision});
 
 await rejects(call(owner,'meetings.review',{...input(),nodeId:slot,status:'accepted',reason:''}),'INVALID_ARGUMENT');await rejects(call(owner,'meetings.review',{...input(),nodeId:slot,remove:true}),'FAILED_PRECONDITION');
 await rejects(call(owner,'meetings.review',{...input(),nodeId:`purpose:${cid}`,remove:true}),'FAILED_PRECONDITION');
 meeting=(await call(owner,'meetings.review',{...input(),nodeId:slot,text:'카드로 다음 안건을 고른다'})).meeting;assert.equal(meeting.edits[slot].filled,true);
 await rejects(call(owner,'meetings.review',{...input(),nodeId:importance,remove:true}),'FAILED_PRECONDITION');
 meeting=(await call(owner,'meetings.review',{...input(),nodeId:importance,text:'회의가 길어진다'})).meeting;
 meeting=(await call(owner,'meetings.review',{...input(),nodeId:`purpose:${cid}`,status:'accepted',reason:'진행'})).meeting;
 const live=await call(member,'projects.get',{projectId}),liveMap=preparationGraph(live.opening,'problem-solving',member.uid);
 assert.equal(live.opening.history.length,0);assert.equal(liveMap.nodes.length,0,'nothing is published before finish');const preview=meetingGraph(meeting);
 assert.ok(preview.nodes.some(n=>n.id===slot&&!n.temporary&&n.content==='카드로 다음 안건을 고른다'));
 assert.equal(preview.nodes.find(n=>n.id===importance)?.content,'회의가 길어진다');assert.equal(preview.nodes.find(n=>n.id===slot).decision.reason,'진행');
 await call(owner,'meetings.finish',input());
 const after=await call(member,'projects.get',{projectId}),map=preparationGraph({schema:'purpose-v1',sharedMappings:after.opening.sharedMappings,answers:[]},'problem-solving');
 const filled=map.nodes.find(n=>n.id===slot);assert.ok(filled&&!filled.temporary&&filled.content==='카드로 다음 안건을 고른다');assert.equal(filled.decision.status,'accepted');
 assert.equal(map.nodes.find(n=>n.id===importance)?.content,'회의가 길어진다');assert.ok(map.edges.some(e=>e.from===importance&&e.to===`purpose:${cid}:problem:0`));assert.ok(map.edges.some(e=>e.from===`purpose:${cid}:problem:0`&&e.to===slot));
 assert.equal(liveMap.nodes.length,0);assert.equal(map.nodes.length,preview.nodes.length);assert.deepEqual(map.edges,preview.edges,'finish publishes the preview connections');
 assert.ok(!after.opening.history[0].removals?.[importance]);assert.ok(after.opening.history[0].startedAt<=after.opening.history[0].completedAt);
});

test('map edits enforce membership and revisions while agenda management stays with the owner',async()=>{
 const owner=await savedUser('mapowner'),member=await savedUser('mapmember'),projectId=(await call(owner,'projects.create',{name:'독립 메모 검토',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});
 let view=await call(owner,'projects.get',{projectId}),mapInput=()=>({projectId,expectedRevision:view.opening.map.revision,expectedMeetingRevision:view.opening.meeting?.revision||0});
 await rejects(call(await savedUser('outsider'),'map.memo',{...mapInput(),content:'불가'}),'PERMISSION_DENIED');await rejects(call(owner,'map.memo',{...mapInput(),parentId:'forged',content:'불가'}),'INVALID_ARGUMENT');
 const added=await call(owner,'map.memo',{...mapInput(),content:'알고리즘 비교/근거 조사'}),memoId=added.memoId;
 await rejects(call(owner,'map.edit',{...mapInput(),nodeId:memoId,text:'낡은 수정'}),'FAILED_PRECONDITION');view=await call(owner,'projects.get',{projectId});
 await call(owner,'map.edit',{...mapInput(),nodeId:memoId,text:'자유·메모 / 알고리즘 비교'});view=await call(member,'projects.get',{projectId});let graph=preparationGraph(view.opening,'problem-solving',member.uid);assert.equal(graph.nodes.find(n=>n.id===memoId).content,'자유·메모 / 알고리즘 비교');assert.equal(graph.edges.length,0);
 await rejects(call(await savedUser('outsider'),'map.edit',{...mapInput(),nodeId:memoId,text:'변경'}),'PERMISSION_DENIED');await rejects(call(owner,'memos.recommend',{...mapInput(),nodeId:'forged'}),'INVALID_ARGUMENT');await rejects(call(owner,'memos.recommend',{...mapInput(),nodeId:memoId}),'FAILED_PRECONDITION');
 const card=agendaCards(view.opening,'problem-solving').find(c=>c.targetId===memoId&&c.role==='solution');assert.ok(card.directOnly);
 const plan=await call(owner,'agendas.choose',{projectId,meetingId:null,mapRevision:view.opening.map.revision,expectedRevision:0,cardId:card.id,choice:'queued'});
 const started=await call(owner,'agendas.start',{projectId,meetingId:null,mapRevision:view.opening.map.revision,expectedRevision:plan.plan.revision,cardIds:[card.id]}),roundId=started.roundId;
 assert.equal(started.agenda.targetId,memoId);assert.equal(started.agenda.role,'solution');const d=formDraft(null,null,started.agenda);d.fields.solution='그래프의 빈 연결을 찾아 질문을 추천한다';d.stage='ready';await call(owner,'projects.answer',{projectId,roundId,...formSubmission(d)});
 view=await call(owner,'projects.get',{projectId});let meeting=(await call(owner,'meetings.start',{projectId,roundId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
 assert.equal(meeting.contextMemos[memoId].content,'자유·메모 / 알고리즘 비교');const nodeId='purpose:'+meeting.candidates[0].id;
 meeting=(await call(owner,'map.edit',{projectId,expectedRevision:view.opening.map.revision,expectedMeetingRevision:meeting.revision,nodeId,text:'팀원이 맵에서 수정'})).meeting;
 meeting=(await call(owner,'meetings.review',{projectId,roundId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId,status:'accepted',reason:'원리에 부합'})).meeting;await call(owner,'meetings.finish',{projectId,roundId,meetingId:meeting.id,expectedRevision:meeting.revision});
 view=await call(owner,'projects.get',{projectId});const frozen=structuredClone(view.opening.history);await call(owner,'map.edit',{...mapInput(),nodeId,text:'회의 뒤 맵에서 다듬은 해결법'});view=await call(member,'projects.get',{projectId});graph=preparationGraph(view.opening,'problem-solving',member.uid);assert.ok(graph.edges.some(e=>e.from===memoId&&e.to===nodeId));assert.equal(graph.nodes.find(n=>n.id===nodeId).content,'회의 뒤 맵에서 다듬은 해결법');assert.deepEqual(view.opening.history,frozen);
});

test('only owners remove members; revoked access and old invitation codes cannot restore membership',async()=>{
 const owner=await savedUser('kickowner'),member=await savedUser('kickmember'),other=await savedUser('kickother'),projectId=(await call(owner,'projects.create',{name:'팀원 내보내기',projectType:'game',requestId:randomUUID()})).project.id,invite=await call(owner,'invites.create',{projectId});await call(member,'invites.accept',{code:invite.code});
 const view=await call(owner,'projects.get',{projectId}),input={projectId,expectedRevision:view.project.accessRevision,memberUid:member.uid};
 await rejects(call(other,'projects.remove',input),'PERMISSION_DENIED');await rejects(call(member,'projects.remove',input),'PERMISSION_DENIED');await rejects(call(owner,'projects.remove',{...input,memberUid:owner.uid}),'INVALID_ARGUMENT');
 await call(owner,'projects.remove',input);await rejects(call(member,'projects.get',{projectId}),'PERMISSION_DENIED');await rejects(call(member,'invites.accept',{code:invite.code}),'PERMISSION_DENIED');await rejects(call(owner,'projects.remove',input),'FAILED_PRECONDITION');assert.equal((await call(owner,'projects.get',{projectId})).members.length,1);
});

test('new invitations and rate limit writes carry Firestore timestamps for TTL without changing logical expiry',async()=>{
 const owner=await savedUser('ttlowner'),projectId=(await call(owner,'projects.create',{name:'TTL 확인',projectType:'game',requestId:randomUUID()})).project.id,invite=await call(owner,'invites.create',{projectId});
 const read=async path=>{const r=await fetch(`http://127.0.0.1:8080/v1/projects/${project}/databases/(default)/documents/${path}`,{headers:{authorization:'Bearer owner'}});assert.equal(r.status,200);return (await r.json()).fields;};
 const stored=await read('tmgo_invites/'+createHash('sha256').update(invite.code).digest('hex'));assert.equal(Date.parse(stored.cleanupAt.timestampValue),invite.expiresAt);
 const limited=await read('tmgo_limits/'+createHash('sha256').update(owner.uid+':invites.create').digest('hex'));assert.ok(Date.parse(limited.cleanupAt.timestampValue)>Date.now()+23*3600000);
});

test('map removals preserve middle gaps and history; memo reattachment rejects cycles and keeps revisions',async()=>{
 const owner=await savedUser('mapowner'),member=await savedUser('mapmember'),projectId=(await call(owner,'projects.create',{name:'맵 삭제와 메모 연결',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',solution:'방법',effect:'효과'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});let view=await call(owner,'projects.get',{projectId});
 let meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
 meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+meeting.candidates[0].id,status:'accepted',reason:'검토'})).meeting;
 let graph=meetingGraph(meeting),problem=graph.nodes.find(n=>n.span?.label==='problem').id,solution=graph.nodes.find(n=>n.span?.label==='solution').id,effect=graph.nodes.find(n=>n.span?.label==='effect').id;
 let map={revision:0},input=()=>({projectId,expectedRevision:map.revision,expectedMeetingRevision:meeting.revision});
 const note=await call(owner,'map.memo',{...input(),parentId:null,content:'독립된 맵 메모'});map=note.map;
 map=(await call(owner,'map.edit',{...input(),nodeId:note.memoId,text:'진행 회의 노드에 붙인 맵 메모도 수정 가능'})).map;
 let linked=await call(owner,'meetings.memo',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,parentId:problem,content:'회의 메모'});meeting=linked.meeting;
 meeting=(await call(owner,'meetings.memo',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,memoId:linked.memoId,parentId:effect,content:'회의 메모'})).meeting;assert.equal(meeting.memos[linked.memoId].parentId,effect);
 await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});view=await call(owner,'projects.get',{projectId});meeting=view.opening.meeting;const history=structuredClone(view.opening.history);
 await rejects(call(await savedUser('outsider'),'map.remove',{...input(),nodeId:solution}),'PERMISSION_DENIED');await rejects(call(owner,'map.remove',{...input(),expectedRevision:0,nodeId:solution}),'FAILED_PRECONDITION');
 map=(await call(owner,'map.memo',{...input(),memoId:note.memoId,parentId:null})).map;graph=preparationGraph((await call(owner,'projects.get',{projectId})).opening,'problem-solving');assert.ok(!graph.edges.some(e=>e.to===note.memoId));
 map=(await call(owner,'map.memo',{...input(),memoId:note.memoId,parentId:problem})).map;
 const child=await call(owner,'map.memo',{...input(),parentId:note.memoId,content:'자식 메모'});map=child.map;
 await rejects(call(owner,'map.memo',{...input(),memoId:note.memoId,parentId:child.memoId}),'INVALID_ARGUMENT');
 map=(await call(owner,'map.memo',{...input(),memoId:linked.memoId,parentId:problem})).map;
 map=(await call(owner,'map.remove',{...input(),nodeId:solution})).map;view=await call(owner,'projects.get',{projectId});graph=preparationGraph(view.opening,'problem-solving');
 const gap=graph.nodes.find(n=>n.id===solution);assert.ok(gap.temporary&&gap.deleted);assert.equal(gap.content,'');assert.ok(graph.edges.some(e=>e.to===solution));assert.ok(graph.edges.some(e=>e.from===solution&&e.to===effect));assert.equal(agendaCards(view.opening,'problem-solving').filter(c=>c.targetId===solution).length,1);
 assert.ok(graph.edges.some(e=>e.from===problem&&e.to===linked.memoId));assert.deepEqual(view.opening.history,history,'map edits and reattachment never rewrite a finished meeting');
 map=(await call(owner,'map.remove',{...input(),nodeId:note.memoId})).map;graph=preparationGraph((await call(owner,'projects.get',{projectId})).opening,'problem-solving');assert.ok(!graph.nodes.some(n=>n.id===note.memoId));assert.ok(graph.nodes.some(n=>n.id===child.memoId),'child note survives removal of its parent');
});

test('a solution-and-effect sub-session runs as one agenda; judgment stays at proposal level and the pair fills the map',async()=>{
 const owner=await savedUser('subowner'),member=await savedUser('submember'),projectId=(await call(owner,'projects.create',{name:'서브 세션',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});
 await call(owner,'projects.start',{projectId,items:{...formPreparationItems(),effect:'optional'},expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'안건을 정하기 어렵다',importance:'같은 얘기를 반복한다'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});
 const begin=async()=>{const v=await call(owner,'projects.get',{projectId});return (await call(owner,'meetings.start',{projectId,roundId:v.opening.roundId,expectedRevision:v.opening.meeting?.revision||0,scopeRevision:v.opening.requirements.revision,accessRevision:v.project.accessRevision,answerRevisions:Object.fromEntries(v.opening.preparations.filter(p=>p.stage==='ready'&&!p.missingRequired).map(p=>[p.uid+(p.proposalId?'/'+p.proposalId:''),p.revision]))})).meeting;};
 let meeting=await begin();meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+meeting.candidates[0].id,status:'accepted',reason:''})).meeting;
 await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});
 const view=await call(owner,'projects.get',{projectId}),cards=agendaCards(view.opening,'problem-solving').filter(c=>c.recommended&&c.fills);assert.equal(cards.length,1);const card=cards[0];assert.equal(card.subSession,'bridge-forward');
 const plan=(await call(owner,'agendas.choose',{projectId,meetingId:meeting.id,expectedRevision:view.opening.plan.revision,cardId:card.id,choice:'queued'})).plan;
 const {roundId}=await call(owner,'agendas.start',{projectId,meetingId:meeting.id,expectedRevision:plan.revision,cardIds:[card.id]});
 const pair=formDraft(null,null,card);Object.assign(pair.fields,{solution:'회의 끝에 카드로 고른다',effect:'다음 회의 준비 시간이 준다'});pair.stage='ready';
 const wrong=formDraft(null,null,{...card,roles:['solution','evidence']});wrong.fields.problem='다른 항목';wrong.roles=['solution','problem'];wrong.fields.solution='x';wrong.stage='ready';
 await rejects(call(owner,'projects.answer',{projectId,roundId,agendaId:card.id,...formSubmission(wrong)}),'INVALID_ARGUMENT');
 await call(owner,'projects.answer',{projectId,roundId,agendaId:card.id,...formSubmission(pair)});
 const half=formDraft(null,null,card);half.fields.solution='다른 프로젝트 이야기';half.stage='ready';await call(member,'projects.answer',{projectId,roundId,agendaId:card.id,...formSubmission(half)});
 meeting=await begin();assert.equal(meeting.candidates.length,2);const mine=meeting.candidates.find(c=>c.uid===owner.uid),theirs=meeting.candidates.find(c=>c.uid===member.uid),input=()=>({projectId,roundId,meetingId:meeting.id,expectedRevision:meeting.revision});
 
 await rejects(call(owner,'meetings.review',{...input(),nodeId:'purpose:'+theirs.id,misplaced:true}),'FAILED_PRECONDITION');meeting=(await call(owner,'meetings.review',{...input(),nodeId:'purpose:'+theirs.id,status:'rejected',reason:'다른 안을 선택'})).meeting;
 meeting=(await call(owner,'meetings.review',{...input(),nodeId:'purpose:'+mine.id,status:'accepted',reason:'진행'})).meeting;assert.equal(meeting.decisions[`purpose:${mine.id}:effect:1`].status,'accepted','the whole-pair decision reaches its effect slot');
 await call(owner,'meetings.finish',input());
 const after=await call(member,'projects.get',{projectId}),graph=preparationGraph({schema:'purpose-v1',sharedMappings:after.opening.sharedMappings,answers:[]},'problem-solving');
 assert.ok(!graph.nodes.some(n=>n.temporary&&['solution','effect'].includes(n.role)),'both slots are filled');assert.ok(graph.edges.some(e=>e.from==='purpose:'+mine.id&&e.to===`purpose:${mine.id}:effect:1`));
 assert.ok(after.opening.history[0].candidates.some(c=>c.id===theirs.id),'the excluded proposal stays in the record');assert.ok(!graph.nodes.some(n=>n.kind==='memo'&&n.content==='다른 프로젝트 이야기'));
});

test('map.add saves only planned nodes for project members: links write the roles between, appends leave an agenda slot, siblings copy links',async()=>{
 const owner=await savedUser('addowner'),member=await savedUser('addmember'),projectId=(await call(owner,'projects.create',{name:'노드 추가',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});let view=await call(owner,'projects.get',{projectId});
 let meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
 meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+meeting.candidates[0].id,status:'accepted',reason:'검토'})).meeting;
 await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});view=await call(owner,'projects.get',{projectId});meeting=view.opening.meeting;
 let graph=preparationGraph(view.opening,'problem-solving');const role=r=>graph.nodes.find(n=>n.span?.label===r&&!n.temporary).id,[problem,reason,effect]=['problem','importance','effect'].map(role);
 let map={revision:view.opening.map?.revision||0};const input=()=>({projectId,expectedRevision:map.revision,expectedMeetingRevision:meeting?.revision||0});
 await rejects(call(await savedUser('outsider'),'map.add',{...input(),mode:'link',nodeId:problem,targetId:effect,texts:['방법']}),'PERMISSION_DENIED');
 await rejects(call(owner,'map.add',{...input(),expectedRevision:map.revision+1,mode:'link',nodeId:problem,targetId:effect,texts:['방법']}),'FAILED_PRECONDITION');
 for(const bad of [{mode:'link',nodeId:problem,targetId:reason,texts:['x']},{mode:'link',nodeId:problem,targetId:effect,texts:['a','b']},{mode:'link',nodeId:problem,targetId:effect,texts:['  ']},{mode:'append',nodeId:problem,role:'effect',texts:['x']},{mode:'sibling',nodeId:'forged',texts:['x']},{mode:'other',nodeId:problem,texts:['x']}])await rejects(call(owner,'map.add',{...input(),...bad}),'INVALID_ARGUMENT');
 let result=await call(owner,'map.add',{...input(),mode:'link',nodeId:effect,targetId:problem,texts:['방법']});map=result.map;assert.equal(result.nodeIds.length,1);
 view=await call(member,'projects.get',{projectId});graph=preparationGraph(view.opening,'problem-solving');const [a,b]=[problem,result.nodeIds[0]];
 assert.equal(a,problem);assert.ok(graph.edges.some(e=>e.from===a&&e.to===b));assert.ok(graph.edges.some(e=>e.from===b&&e.to===effect));assert.equal(graph.nodes.find(n=>n.id===a).role,'problem');
 result=await call(owner,'map.add',{...input(),mode:'append',nodeId:problem,role:'solution',texts:['붙인 방법']});map=result.map;assert.equal(result.nodeIds.length,2);
 view=await call(owner,'projects.get',{projectId});assert.equal(agendaCards(view.opening,'problem-solving').find(c=>c.targetId===result.nodeIds[1])?.subSession,'effect-check');
 result=await call(owner,'map.add',{...input(),mode:'sibling',nodeId:b,texts:['다른 방법']});map=result.map;graph=preparationGraph((await call(owner,'projects.get',{projectId})).opening,'problem-solving');
 assert.ok(graph.edges.some(e=>e.from===a&&e.to===result.nodeIds[0]));assert.ok(graph.edges.some(e=>e.from===result.nodeIds[0]&&e.to===effect));
 map=(await call(owner,'map.edit',{...input(),nodeId:result.nodeIds[0],text:'고친 방법'})).map;graph=preparationGraph((await call(owner,'projects.get',{projectId})).opening,'problem-solving');assert.equal(graph.nodes.find(n=>n.id===result.nodeIds[0]).content,'고친 방법');
 // A 해결법 can lead to a new 문제: it starts its own chain with an empty 불편 slot, and never links back up to the 문제 it came from.
 result=await call(member,'map.add',{...input(),mode:'append',nodeId:b,role:'problem',texts:['투표를 안 하는 사람이 생긴다']});map=result.map;const [side,sideGap]=result.nodeIds;
 view=await call(owner,'projects.get',{projectId});graph=preparationGraph(view.opening,'problem-solving');
 assert.ok(graph.edges.some(e=>e.from===b&&e.to===side));assert.equal(graph.nodes.find(n=>n.id===side).role,'problem');assert.ok(graph.edges.some(e=>e.from===side&&e.to===sideGap));assert.equal(graph.nodes.find(n=>n.id===sideGap).role,'solution');
 assert.ok(agendaCards(view.opening,'problem-solving').some(c=>c.targetId===sideGap),'the new 문제 gets its own 불편 agenda');
 await rejects(call(owner,'map.link',{...input(),op:'add',from:b,to:problem}),'INVALID_ARGUMENT');
 // A meeting on the new 문제's empty slot keeps those map changes in its record, joined to the earlier proposal they came off.
 const card=agendaCards(view.opening,'problem-solving').find(c=>c.targetId===sideGap),plan=await call(owner,'agendas.choose',{projectId,meetingId:meeting.id,mapRevision:map.revision,expectedRevision:view.opening.plan.revision,cardId:card.id,choice:'queued'});
 const started=await call(owner,'agendas.start',{projectId,meetingId:meeting.id,mapRevision:map.revision,expectedRevision:plan.plan.revision,cardIds:[card.id]}),roundId=started.roundId,draft=formDraft(null,null,started.agenda);draft.fields.solution='미참여자에게 알림을 준다';draft.stage='ready';await call(owner,'projects.answer',{projectId,roundId,...formSubmission(draft)});
 view=await call(owner,'projects.get',{projectId});let second=(await call(owner,'meetings.start',{projectId,roundId,expectedRevision:view.opening.meeting?.revision||0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:view.opening.answers.find(a=>a.uid===owner.uid&&a.roundId===roundId)?.revision||1}})).meeting;
 second=(await call(owner,'meetings.review',{projectId,roundId,meetingId:second.id,expectedRevision:second.revision,nodeId:'purpose:'+second.candidates[0].id,status:'accepted',reason:''})).meeting;await call(owner,'meetings.finish',{projectId,roundId,meetingId:second.id,expectedRevision:second.revision});
 view=await call(owner,'projects.get',{projectId});const record=view.opening.history[0];
 assert.ok(record.map.nodes[side]&&record.map.nodes[sideGap],'the record keeps the map nodes its agenda came from');assert.deepEqual(record.map.context,[meeting.candidates[0].id]);
 const drawn=historyGraph(record,view.opening.history);assert.ok(drawn.edges.some(e=>e.from===b&&e.to===side),'the record shows the new 문제 off its 해결법');assert.equal(drawn.nodes.find(n=>n.id===b).content,'방법');
 const before=structuredClone(view.opening.history);map=(await call(owner,'map.edit',{...input(),nodeId:b,text:'나중에 바꾼 방법'})).map;
 view=await call(owner,'projects.get',{projectId});assert.deepEqual(view.opening.history,before);assert.equal(historyGraph(view.opening.history[0],view.opening.history).nodes.find(n=>n.id===b).content,'방법','later map edits do not rewrite the record');
});

test('a preparation page may name which earlier answer it continues, only among two or more answers',async()=>{
 const owner=await savedUser('pairowner'),projectId=(await call(owner,'projects.create',{name:'답 짝짓기',projectType:'problem-solving',requestId:randomUUID()})).project.id;await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',solution:'투표',effect:'빨라짐'});d.extras.solution=['앱'];d.extras.effect=['기록'];d.parents={effect:[1,0]};d.stage='ready';const ok=formSubmission(d);
 const bad=(change)=>{const input=structuredClone(ok);change(input.preparation.spans);return call(owner,'projects.answer',{projectId,...input});};
 await rejects(bad(spans=>{spans.find(x=>x.label==='effect').parent=2;}),'INVALID_ARGUMENT');await rejects(bad(spans=>{spans.find(x=>x.label==='solution').parent=0;}),'INVALID_ARGUMENT');await rejects(bad(spans=>{spans.find(x=>x.label==='effect').parent='0';}),'INVALID_ARGUMENT');
 await call(owner,'projects.answer',{projectId,...ok});const saved=(await call(owner,'projects.get',{projectId})).opening.answers.find(a=>a.uid===owner.uid);
 assert.deepEqual(saved.preparation.spans.filter(x=>x.label==='effect').map(x=>x.parent),[1,0]);
});

test('map.link moves, cuts and adds links for project members without touching nodes, and every map change is logged',async()=>{
 const owner=await savedUser('linkowner'),member=await savedUser('linkmember'),projectId=(await call(owner,'projects.create',{name:'연결 편집',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',solution:'방법',effect:'효과'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});let view=await call(owner,'projects.get',{projectId});
 let meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
 meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+meeting.candidates[0].id,status:'accepted',reason:''})).meeting;
 await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});view=await call(owner,'projects.get',{projectId});meeting=view.opening.meeting;
 let graph=preparationGraph(view.opening,'problem-solving');const role=r=>graph.nodes.find(n=>n.span?.label===r).id,[reason,solution,effect]=['problem','solution','effect'].map(role);
 let map={revision:0};const input=()=>({projectId,expectedRevision:map.revision,expectedMeetingRevision:meeting.revision});
 map=(await call(owner,'map.add',{...input(),mode:'sibling',nodeId:solution,texts:['다른 방법']})).map;const sibling=Object.keys(map.nodes)[0];
 await rejects(call(await savedUser('outsider'),'map.link',{...input(),op:'remove',from:reason,to:solution}),'PERMISSION_DENIED');
 for(const bad of [{op:'remove',from:reason,to:effect},{op:'add',from:reason,to:effect},{op:'add',from:reason,to:solution},{op:'swap',from:reason,to:solution}])await rejects(call(owner,'map.link',{...input(),...bad}),'INVALID_ARGUMENT'); /* retarget 문제→해결법 to 기대효과 is valid since problem-branches-v3 (D162) */
 map=(await call(owner,'map.link',{...input(),op:'remove',from:reason,to:sibling})).map;
 map=(await call(owner,'map.link',{...input(),op:'retarget',from:reason,to:solution,newId:sibling})).map;
 map=(await call(owner,'map.link',{...input(),op:'remove',from:sibling,to:effect})).map;
 map=(await call(owner,'map.link',{...input(),op:'add',from:sibling,to:effect})).map;map=(await call(owner,'map.link',{...input(),op:'remove',from:sibling,to:effect})).map;
 view=await call(member,'projects.get',{projectId});graph=preparationGraph(view.opening,'problem-solving');
 assert.ok(!graph.edges.some(e=>e.from===reason&&e.to===solution));assert.ok(graph.edges.some(e=>e.from===reason&&e.to===sibling));assert.ok(!graph.edges.some(e=>e.from===sibling&&e.to===effect));
 assert.ok(graph.nodes.some(n=>n.id===solution),'a node that lost its link is kept');
 const log=view.opening.map.log;assert.deepEqual(log.map(e=>e.type),['node.add','link.remove','link.retarget','link.remove','link.retarget','link.remove']); /* adding 다른 방법→기대효과 moves 기대효과 (the map is a tree), logged as a retarget */
 assert.ok(true);assert.ok(log.every(e=>e.by===owner.uid&&Number.isFinite(e.at)));
 assert.equal(log[2].before.to.content,'방법');assert.equal(log[2].after.to.content,'다른 방법');
});

test('agenda answers carry a chosen link target that the server checks, and the meeting can point them at several nodes',async()=>{
 const owner=await savedUser('plinkowner'),projectId=(await call(owner,'projects.create',{name:'준비 연결',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 for(const [problem,importance] of [['문제','피해'],['문제2','피해2']]){const d=formDraft();Object.assign(d.fields,{problem,importance,effect:'효과'});d.stage='ready';const prop=randomUUID();await call(owner,'projects.answer',{projectId,proposalId:prop,...formSubmission(d)});}
 const begin=async()=>{const v=await call(owner,'projects.get',{projectId});return (await call(owner,'meetings.start',{projectId,roundId:v.opening.roundId,expectedRevision:v.opening.meeting?.revision||0,scopeRevision:v.opening.requirements.revision,accessRevision:v.project.accessRevision,answerRevisions:Object.fromEntries(v.opening.preparations.filter(p=>p.stage==='ready'&&!p.missingRequired).map(p=>[p.uid+(p.proposalId?'/'+p.proposalId:''),p.revision]))})).meeting;};
 let meeting=await begin();for(const c of meeting.candidates)meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+c.id,status:'accepted',reason:''})).meeting;
 await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});
 let view=await call(owner,'projects.get',{projectId});const graph=preparationGraph(view.opening,'problem-solving'),reasons=graph.nodes.filter(n=>n.span?.label==='problem').map(n=>n.id),card=agendaCards(view.opening,'problem-solving').find(c=>c.subSession==='bridge');
 const plan=(await call(owner,'agendas.choose',{projectId,meetingId:meeting.id,expectedRevision:view.opening.plan.revision,cardId:card.id,choice:'queued'})).plan;
 const {roundId}=await call(owner,'agendas.start',{projectId,meetingId:meeting.id,expectedRevision:plan.revision,cardIds:[card.id]});
 const s=formDraft(null,null,card);s.fields.solution='함께 쓰는 방법';s.stage='ready';s.links=['purpose:forged'];
 await rejects(call(owner,'projects.answer',{projectId,roundId,agendaId:card.id,...formSubmission(s)}),'INVALID_ARGUMENT');
 s.links=[reasons.find(id=>!card.targetId.includes(id.split(':')[1]))];await call(owner,'projects.answer',{projectId,roundId,agendaId:card.id,...formSubmission(s)});
 meeting=await begin();const candidate=meeting.candidates[0];assert.deepEqual(candidate.preparation.links,s.links);
 await rejects(call(owner,'meetings.review',{projectId,roundId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+candidate.id,links:['purpose:'+candidate.id]}),'INVALID_ARGUMENT');
 meeting=(await call(owner,'meetings.review',{projectId,roundId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+candidate.id,links:reasons})).meeting;assert.deepEqual(meeting.links[candidate.id],reasons);
 meeting=(await call(owner,'meetings.review',{projectId,roundId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+candidate.id,status:'accepted',reason:''})).meeting;
 await call(owner,'meetings.finish',{projectId,roundId,meetingId:meeting.id,expectedRevision:meeting.revision});
 const after=preparationGraph((await call(owner,'projects.get',{projectId})).opening,'problem-solving');for(const id of reasons)assert.ok(after.edges.some(e=>e.from===id&&e.to==='purpose:'+candidate.id));
 assert.ok(after.nodes.some(n=>n.id===card.targetId),'pointing elsewhere leaves the original slot empty');
});

test('typed materials and repeated 해법 are accepted only in shape, and files must be the uploader\'s own under the project',async()=>{
 const owner=await savedUser('matowner'),other=await savedUser('matother'),projectId=(await call(owner,'projects.create',{name:'자료 종류',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(other,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});
 await call(owner,'projects.start',{projectId,items:{...formPreparationItems(),solution:'optional',evidence:'optional'},expectedRevision:0});
 const base=()=>{const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과',solution:'방법 하나'});d.extras.solution=['방법 둘'];d.stage='ready';return d;};
 const file=uid=>({kind:'file',file:{path:`projects/${projectId}/files/${uid}/f-plan.pdf`,name:'plan.pdf',size:100,type:'application/pdf'}});
 // Sent as raw payloads (the form itself drops some of these), so the server's own checks are what is tested.
 for(const material of [{kind:'link',url:'javascript:alert(1)'},{kind:'quote',quote:' '},{kind:'text',text:'x',url:'https://a.test'},{kind:'video',text:'x'},{kind:'file',file:{path:'elsewhere/x',name:'x',size:1,type:''}},{kind:'text',text:'x',extra:1}]){const d=base();d.materials=[{blocks:[{kind:'text',text:'자료'}]}];const input=formSubmission(d);input.preparation.materials=[{blocks:[material]}];
  await rejects(call(owner,'projects.answer',{projectId,...input}),'INVALID_ARGUMENT');}
 {const d=base();d.materials=[{blocks:[{kind:'text',text:'자료'}]}];const input=formSubmission(d);for(const bad of [[{blocks:[{kind:'text',text:'a'}]},{blocks:[{kind:'text',text:'b'}]}],[{blocks:[]}],[{text:' ',blocks:[]}],[{text:'x'.repeat(2001),blocks:[]}],[{kind:'text',text:'old shape'}]]){input.preparation.materials=bad;await rejects(call(owner,'projects.answer',{projectId,...input}),'INVALID_ARGUMENT');}}
 {const d=base();d.materials=[{blocks:[{kind:'text',text:'자료'}]}];const input=formSubmission(d);input.preparation.materials=[{kind:'text',text:'a'},{kind:'text',text:'b'}];await rejects(call(owner,'projects.answer',{projectId,...input}),'INVALID_ARGUMENT');}
 const d=base();d.materials=[{blocks:[file(other.uid)]}];await rejects(call(owner,'projects.answer',{projectId,...formSubmission(d)}),'PERMISSION_DENIED');
 d.materials=[{text:'보고서 설명',blocks:[{kind:'link',url:'https://example.test'},{kind:'quote',quote:'인용',source:'출처'}]},{blocks:[file(owner.uid)]}];const saved=await call(owner,'projects.answer',{projectId,...formSubmission(d)});
 assert.deepEqual(saved.answer.preparation.materials.map(page=>[page.text||'',page.blocks.map(m=>m.kind)]),[['보고서 설명',['link','quote']],['',['file']]]);
 {const d=base();d.materials=[{text:'설명만 있는 자료',blocks:[]}];const ok=await call(owner,'projects.answer',{projectId,expectedRevision:saved.answer.revision,...formSubmission({...d,revision:saved.answer.revision})});assert.equal(ok.answer.preparation.materials[0].text,'설명만 있는 자료');}assert.equal(saved.answer.preparation.spans.filter(s=>s.label==='solution').length,2);
});

test('the owner takes an agenda out of the round: its answers stay stored but leave the meeting, and the last one cannot go',async()=>{
 const owner=await savedUser('dropowner'),member=await savedUser('dropmember'),projectId=(await call(owner,'projects.create',{name:'안건 빼기',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});let view=await call(owner,'projects.get',{projectId});
 let meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
 meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+meeting.candidates[0].id,status:'accepted',reason:''})).meeting;
 await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});view=await call(owner,'projects.get',{projectId});
 const cards=agendaCards(view.opening,'problem-solving'),picks=[cards.find(c=>c.subSession==='bridge'),cards.find(c=>c.role==='evidence')];let plan=view.opening.plan;
 for(const c of picks)plan=(await call(owner,'agendas.choose',{projectId,meetingId:meeting.id,expectedRevision:plan.revision,cardId:c.id,choice:'queued'})).plan;
 const {roundId}=await call(owner,'agendas.start',{projectId,meetingId:meeting.id,expectedRevision:plan.revision,cardIds:picks.map(c=>c.id)});
 const ev=formDraft(null,null,picks[1]);ev.materials=[{text:'사진',blocks:[{kind:'image',file:{path:`projects/${projectId}/files/${member.uid}/x.txt`,name:'x.txt',size:5,type:'text/plain'}}]}];ev.stage='ready';
 await rejects(call(member,'projects.answer',{projectId,roundId,agendaId:picks[1].id,proposalId:randomUUID(),...formSubmission(ev)}),'INVALID_ARGUMENT');
 ev.materials[0].blocks[0].file.type='image/png';await call(member,'projects.answer',{projectId,roundId,agendaId:picks[1].id,proposalId:randomUUID(),...formSubmission(ev)});
 const sol=formDraft(null,null,picks[0]);sol.fields.solution='방법';sol.stage='ready';await call(owner,'projects.answer',{projectId,roundId,agendaId:picks[0].id,...formSubmission(sol)});
 
 const dropped=await call(owner,'agendas.drop',{projectId,roundId,agendaId:picks[1].id});assert.deepEqual(dropped.agendas.map(a=>a.id),[picks[0].id]);assert.equal(dropped.plan.choices[picks[1].id],'deferred');
 await rejects(call(owner,'agendas.drop',{projectId,roundId,agendaId:picks[0].id}),'FAILED_PRECONDITION');
 view=await call(owner,'projects.get',{projectId});assert.ok(view.opening.preparations.some(p=>p.uid===member.uid),'the answer is kept');
 meeting=(await call(owner,'meetings.start',{projectId,roundId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
 assert.deepEqual(meeting.candidates.map(c=>c.uid),[owner.uid],'only the kept agenda joins the meeting');
});

test('photo edits require membership and current versions, preserve preparation and freeze completed photos',async()=>{
 const owner=await savedUser('photoowner'),member=await savedUser('photomember'),projectId=(await call(owner,'projects.create',{name:'사진 편집',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});
 await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const file=(who,name)=>({path:`projects/${projectId}/files/${who.uid}/${name}`,name,size:100,type:'image/png'}),original=file(owner,'original.png');
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.materials=[{text:'사진 설명',blocks:[{kind:'image',file:original},{kind:'link',url:'https://example.test'}]}];d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});
 let view=await call(owner,'projects.get',{projectId}),meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
 view=await call(owner,'projects.get',{projectId});const prepared=structuredClone(view.opening.answers),candidates=structuredClone(meeting.candidates),nodeId=meetingGraph(meeting).nodes.find(n=>n.material).id;
 const input=(path=original.path)=>({projectId,nodeId,index:0,path,file:file(owner,'crop.png'),expectedRevision:view.opening.map.revision,expectedMeetingRevision:meeting.revision,roundId:view.opening.roundId||null,meetingId:meeting.id});
 await rejects(call(await savedUser('imageoutsider'),'map.image',input()),'PERMISSION_DENIED');
 await rejects(call(owner,'map.image',{...input(),index:1}),'FAILED_PRECONDITION');
 await rejects(call(owner,'map.image',{...input(),file:file(member,'fake.png')}),'PERMISSION_DENIED');
 await rejects(call(owner,'map.image',{...input(),file:{...file(owner,'bad.png'),type:'text/html'}}),'INVALID_ARGUMENT');
 await rejects(call(owner,'map.image',{...input(),meetingId:'old'}),'FAILED_PRECONDITION');
 await rejects(call(owner,'map.image',{...input(),roundId:'a'.repeat(24)}),'FAILED_PRECONDITION');
 const stale=input();meeting=(await call(owner,'map.image',input())).meeting;assert.deepEqual(meeting.candidates,candidates);
 await rejects(call(owner,'map.image',stale),'FAILED_PRECONDITION');
 meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId,text:'회의에서 수정한 설명'})).meeting;
 assert.equal(meeting.edits[nodeId].material.blocks.find(b=>b.kind==='image').file.name,'crop.png','text changes keep photo edits');
 meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+meeting.candidates[0].id,status:'accepted',reason:''})).meeting;
 await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});view=await call(owner,'projects.get',{projectId});
 const history=structuredClone(view.opening.history);assert.equal(history[0].edits[nodeId].material.blocks.find(b=>b.kind==='image').file.name,'crop.png');
 const current={...input(file(owner,'crop.png').path),expectedMeetingRevision:view.opening.meeting.revision,file:file(owner,'replacement.png')};
 const map=(await call(owner,'map.image',current)).map;
 await rejects(call(owner,'map.image',current),'FAILED_PRECONDITION');
 await rejects(call(owner,'map.image',{...current,expectedRevision:map.revision,path:original.path}),'FAILED_PRECONDITION');
 await call(owner,'map.edit',{projectId,nodeId,text:'현재 맵의 설명',expectedRevision:map.revision,expectedMeetingRevision:view.opening.meeting.revision});view=await call(member,'projects.get',{projectId});
 const node=preparationGraph(view.opening,'problem-solving').nodes.find(n=>n.id===nodeId);assert.equal(node.material.blocks.find(b=>b.kind==='image').file.name,'replacement.png');assert.equal(node.content,'현재 맵의 설명');assert.equal(node.material.blocks.find(b=>b.kind==='link').url,'https://example.test');assert.deepEqual(view.opening.history,history);
 assert.deepEqual((await call(owner,'projects.get',{projectId})).opening.answers,prepared,'source preparation remains unchanged');
});

test('members edit map content and materials, create incoming nodes and links, but cannot judge or manage the project',async()=>{
 const owner=await savedUser('sharedowner'),member=await savedUser('sharedmember'),outsider=await savedUser('sharedoutsider'),projectId=(await call(owner,'projects.create',{name:'공동 편집 권한',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',solution:'방법',effect:'효과'});d.materials=[{target:{role:'solution',index:0},text:'해결법 근거',blocks:[{kind:'link',url:'https://example.test/source'}]}];d.stage='ready';const prepared=formSubmission(d);await call(owner,'projects.answer',{projectId,...prepared});let view=await call(member,'projects.get',{projectId});
 let meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
 const graph=meetingGraph(meeting),problem=graph.nodes.find(n=>n.content==='문제').id,effect=graph.nodes.find(n=>n.content==='효과').id;
 let map={revision:0},input=()=>({projectId,expectedRevision:map.revision,expectedMeetingRevision:meeting.revision});
 
 await rejects(call(member,'projects.delete',{projectId,expectedRevision:0,confirmation:'공동 편집 권한'}),'PERMISSION_DENIED');
 meeting=(await call(owner,'map.edit',{...input(),nodeId:problem,text:'팀원이 고친 문제'})).meeting;assert.equal(meeting.edits[problem].content,'팀원이 고친 문제');assert.deepEqual(meeting.candidates[0].preparation,prepared.preparation);assert.equal(Object.keys(meeting.decisions).length,0);
 meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+meeting.candidates[0].id,status:'accepted',reason:''})).meeting;await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});view=await call(member,'projects.get',{projectId});meeting=view.opening.meeting;
 const add=await call(member,'map.add',{...input(),mode:'prepend',nodeId:effect,role:'evidence',texts:['효과 근거']});map=add.map;const evidenceId=add.nodeIds[0],file={path:`projects/${projectId}/files/${member.uid}/e.png`,name:'e.png',size:10,type:'image/png'};
 map=(await call(member,'map.material',{...input(),nodeId:evidenceId,material:{text:'효과 근거',blocks:[{kind:'image',file},{kind:'link',name:'조사',url:'https://example.test'}]}})).map;
 const ordered={text:'효과 근거',blocks:[{kind:'link',name:'수정한 조사',url:'https://example.test/changed'},{kind:'quote',quote:'추가 인용',source:'인터뷰'},{kind:'image',file}]};
 map=(await call(member,'map.material',{...input(),nodeId:evidenceId,material:ordered})).map;assert.deepEqual(map.edits[evidenceId].material,ordered);
 await rejects(call(member,'map.material',{...input(),nodeId:evidenceId,material:{text:'잘못된 링크',blocks:[{kind:'link',url:'https://'}]}}),'INVALID_ARGUMENT');
 const before=structuredClone(map),stale=input();map=(await call(owner,'map.material',{...input(),nodeId:evidenceId,material:{text:'효과 근거',blocks:[{kind:'image',file:{...file,name:'바뀐 이름.png'}},{kind:'quote',name:'인용',quote:'인용 글'}]}})).map;assert.equal(map.edits[evidenceId].material.blocks[0].file.name,'바뀐 이름.png');
 await rejects(call(member,'map.material',{...stale,nodeId:evidenceId,material:{text:'낡은 수정',blocks:[]}}),'FAILED_PRECONDITION');
 await rejects(call(outsider,'map.material',{...input(),nodeId:evidenceId,material:{text:'침입',blocks:[]}}),'PERMISSION_DENIED');
 await rejects(call(member,'map.material',{...input(),nodeId:evidenceId,material:{text:'잘못된 링크',blocks:[{kind:'link',url:'javascript:alert(1)'}]}}),'INVALID_ARGUMENT');
 await rejects(call(member,'map.material',{...input(),nodeId:evidenceId,material:{text:'다른 파일',blocks:[{kind:'image',file:{...file,path:`projects/${'a'.repeat(32)}/files/${member.uid}/x.png`}}]}}),'PERMISSION_DENIED');
 map=(await call(member,'map.link',{...input(),op:'add',from:evidenceId,to:problem})).map;map=(await call(member,'map.link',{...input(),op:'remove',from:evidenceId,to:effect})).map;
 const note=await call(member,'map.memo',{...input(),content:'팀원 메모'});map=note.map;map=(await call(member,'map.remove',{...input(),nodeId:note.memoId})).map;
 const history=structuredClone(view.opening.history);
 map=(await call(member,'map.material',{...input(),nodeId:evidenceId,material:{text:'효과 근거',blocks:[]}})).map;view=await call(owner,'projects.get',{projectId});assert.equal(view.opening.map.edits[evidenceId].material.blocks.length,0);assert.deepEqual(view.opening.history,history);assert.deepEqual(view.opening.answers[0].preparation,prepared.preparation);assert.equal(before.edits[evidenceId].material.blocks[2].file.path,file.path);
 const extra=await call(member,'map.material',{...input(),nodeId:effect,material:{text:'',blocks:[{kind:'link',url:'https://example.test/only'}]}});const oldIds=new Set(Object.keys(map.nodes));map=extra.map;const onlyId=Object.keys(map.nodes).find(id=>!oldIds.has(id));map=(await call(member,'map.material',{...input(),nodeId:onlyId,material:{text:'',blocks:[]}})).map;const after=await call(member,'projects.get',{projectId});assert.ok(preparationGraph(after.opening,'problem-solving').nodes.find(n=>n.id===onlyId)?.temporary);assert.deepEqual(after.opening.history,history);
});

test('members fill empty slots in place: by editing them, by linking through them, and by writing into a removed node\'s slot',async()=>{
 const owner=await savedUser('fillowner'),member=await savedUser('fillmember'),projectId=(await call(owner,'projects.create',{name:'빈칸 채우기',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});let view=await call(owner,'projects.get',{projectId});
 let meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
 meeting=(await call(owner,'meetings.review',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+meeting.candidates[0].id,status:'accepted',reason:''})).meeting;
 await call(owner,'meetings.finish',{projectId,meetingId:meeting.id,expectedRevision:meeting.revision});view=await call(owner,'projects.get',{projectId});meeting=view.opening.meeting;
 let graph=preparationGraph(view.opening,'problem-solving');const gap=graph.nodes.find(n=>n.temporary&&n.role==='solution').id,reason=graph.nodes.find(n=>n.span?.label==='problem').id,effect=graph.nodes.find(n=>n.span?.label==='effect').id;
 let map={revision:view.opening.map?.revision||0};const input=()=>({projectId,expectedRevision:map.revision,expectedMeetingRevision:meeting.revision});
 const linked=await call(member,'map.add',{...input(),mode:'link',nodeId:reason,targetId:effect,texts:['링크로 채운 방법']});map=linked.map;assert.equal(linked.nodeIds[0],gap);
 graph=preparationGraph((await call(owner,'projects.get',{projectId})).opening,'problem-solving');const filled=graph.nodes.find(n=>n.id===gap);
 assert.ok(!filled.temporary&&filled.content==='링크로 채운 방법');assert.equal(graph.nodes.filter(n=>(n.span?.label||n.role)==='solution').length,1,'no second 해법 beside the slot');assert.ok(graph.edges.some(e=>e.from===reason&&e.to===gap)&&graph.edges.some(e=>e.from===gap&&e.to===effect));
 map=(await call(owner,'map.remove',{...input(),nodeId:gap})).map;graph=preparationGraph((await call(owner,'projects.get',{projectId})).opening,'problem-solving');assert.ok(graph.nodes.find(n=>n.id===gap).temporary);
 map=(await call(member,'map.edit',{...input(),nodeId:gap,text:'다시 채운 방법'})).map;graph=preparationGraph((await call(owner,'projects.get',{projectId})).opening,'problem-solving');
 assert.equal(graph.nodes.find(n=>n.id===gap).content,'다시 채운 방법');assert.ok(!graph.nodes.find(n=>n.id===gap).temporary);
 await rejects(call(member,'map.remove',{...input(),nodeId:'gap:forged'}),'INVALID_ARGUMENT');
});

test('editing a prepared answer pauses the meeting; restart refreshes only changed candidates and finish alone publishes the map',async()=>{
 const owner=await savedUser('resumeowner'),member=await savedUser('resumemember'),projectId=(await call(owner,'projects.create',{name:'회의 수정 검증',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const draft=who=>{const d=formDraft();Object.assign(d.fields,{problem:who+' 문제',importance:'피해',solution:'해결',effect:'변화'});d.stage='ready';return d;},mine=draft('내'),theirs=draft('다른');
 await call(owner,'projects.answer',{projectId,...formSubmission(mine)});await call(member,'projects.answer',{projectId,...formSubmission(theirs)});
 let view=await call(owner,'projects.get',{projectId}),meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1,[member.uid]:1}})).meeting;
 const ownId=meeting.candidates.find(c=>c.uid===owner.uid).id,otherId=meeting.candidates.find(c=>c.uid===member.uid).id,review=()=>({projectId,meetingId:meeting.id,expectedRevision:meeting.revision});
 for(const id of [ownId,otherId])meeting=(await call(owner,'meetings.review',{...review(),nodeId:'purpose:'+id,status:'accepted',reason:''})).meeting;
 const memoResult=await call(owner,'meetings.memo',{...review(),parentId:'purpose:'+ownId+':problem:0',content:'이전 문제에 대한 메모'});meeting=memoResult.meeting;
 assert.equal(preparationGraph((await call(owner,'projects.get',{projectId})).opening,'problem-solving').nodes.length,0);
 mine.revision=1;mine.stage='write';let saved=await call(owner,'projects.answer',{projectId,...formSubmission(mine)});meeting=saved.meeting;assert.equal(meeting.phase,'preparing');assert.ok(meeting.decisions['purpose:'+ownId]);
 await rejects(call(owner,'meetings.finish',review()),'FAILED_PRECONDITION');
 mine.revision=2;mine.fields.problem='고친 첫 문제';mine.extras.problem=['둘째 문제'];mine.materials=[{text:'첫 문제의 근거',target:{role:'problem',index:0},blocks:[]}];mine.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(mine)});
 view=await call(owner,'projects.get',{projectId});meeting=(await call(owner,'meetings.start',{projectId,expectedRevision:meeting.revision,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:3,[member.uid]:1}})).meeting;
 assert.equal(meeting.candidates.find(c=>c.uid===owner.uid).id,ownId);assert.match(meeting.candidates.find(c=>c.uid===owner.uid).content,/고친 첫 문제/);assert.equal(meeting.decisions['purpose:'+ownId],undefined);assert.equal(meeting.decisions['purpose:'+otherId].status,'accepted');assert.equal(meeting.superseded.length,1);assert.equal(meeting.memos[memoResult.memoId].parentId,null);assert.equal(meeting.memos[memoResult.memoId].content,'이전 문제에 대한 메모');
 meeting=(await call(owner,'meetings.review',{...review(),nodeId:'purpose:'+ownId,status:'accepted',reason:'자료를 참고해 진행'})).meeting;
 view=await call(owner,'projects.get',{projectId});assert.equal(preparationGraph(view.opening,'problem-solving').nodes.length,0);
 meeting=(await call(owner,'meetings.finish',review())).meeting;view=await call(owner,'projects.get',{projectId});const graph=preparationGraph(view.opening,'problem-solving'),proof=graph.nodes.find(n=>n.material),first=graph.nodes.find(n=>n.content==='고친 첫 문제');assert.ok(first);assert.deepEqual(graph.edges.filter(e=>e.from===proof.id).map(e=>e.to),[first.id]);assert.equal(first.decision.status,'accepted');
 // A later meeting can change its agenda batch in place, preserving the first agenda's stored preparation.
 const cards=agendaCards(view.opening,'problem-solving').filter(c=>c.recommended||c.main);assert.ok(cards.length>=2);let plan=view.opening.plan;
 for(const card of cards.slice(0,2))plan=(await call(owner,'agendas.choose',{projectId,meetingId:meeting.id,mapRevision:view.opening.map.revision,expectedRevision:plan.revision,cardId:card.id,choice:'queued'})).plan;
 const round=await call(owner,'agendas.start',{projectId,meetingId:meeting.id,mapRevision:view.opening.map.revision,expectedRevision:plan.revision,cardIds:cards.slice(0,2).map(c=>c.id)});
 for(const [i,agenda] of round.agendas.entries()){const d=agenda.main?currentFormDraft(null,null,agenda):formDraft(null,null,agenda);for(const role of agenda.roles||[agenda.role])d.fields[role]='보완 '+role;d.stage='ready';await call(owner,'projects.answer',{projectId,roundId:round.roundId,agendaId:agenda.id,...(i?{proposalId:randomUUID()}:{}),...formSubmission(d)});}
 view=await call(owner,'projects.get',{projectId});meeting=(await call(owner,'meetings.start',{projectId,roundId:round.roundId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:Object.fromEntries(view.opening.preparations.filter(p=>p.stage==='ready').map(p=>[p.uid+(p.proposalId?'/'+p.proposalId:''),p.revision]))})).meeting;
 const paused=await call(owner,'meetings.prepare',{projectId,roundId:round.roundId,meetingId:meeting.id,expectedRevision:meeting.revision});meeting=paused.meeting;
 const updated=await call(owner,'agendas.start',{projectId,meetingId:meeting.id,mapRevision:view.opening.map.revision,expectedRevision:paused.plan.revision,cardIds:[round.agendas[0].id]});assert.equal(updated.roundId,round.roundId);
 view=await call(owner,'projects.get',{projectId});assert.equal(view.opening.agendas.length,1);assert.equal(view.opening.answers.length,2,'taken-out agenda answers stay stored');assert.equal(view.opening.meeting.phase,'preparing');
});

test('domain discussions publish multiple branches, reuse teammate sources, share technology and run targeted verification',async()=>{
 const owner=await savedUser('domainowner'),member=await savedUser('domainmember'),outsider=await savedUser('domainoutsider'),projectId=(await call(owner,'projects.create',{name:'판단 구조 검증',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});
 await rejects(call(outsider,'sources.save',{projectId,expectedRevision:0,material:{text:'침입',blocks:[]}}),'PERMISSION_DENIED');
 const original={text:'팀원 설문',blocks:[{kind:'file',file:{path:`projects/${projectId}/files/${member.uid}/survey.pdf`,name:'survey.pdf',type:'application/pdf',size:100}}]};
 let sources=(await call(member,'sources.save',{projectId,expectedRevision:0,material:original})).resources;const source=sources[0];
 await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=currentFormDraft();Object.assign(d.fields,{problem:'의견을 비교하기 어렵다',importance:'결정이 늦다',solution:'기준을 제공한다',effect:'결정을 빠르게 한다'});d.extras.solution=['시각화한다'];d.extras.effect=['참여가 늘어난다'];d.materials=[{...original,sourceId:source.id,usage:'이 문제를 겪는다는 응답',target:{role:'problem',index:0}},{...original,sourceId:source.id,usage:'개선에 대한 기대를 설명한다',target:{role:'effect',index:0}}];d.stage='ready';
 const forged=structuredClone(d);forged.materials[0].sourceId='source:other-project';await rejects(call(owner,'projects.answer',{projectId,...formSubmission(forged)}),'FAILED_PRECONDITION');
 const blankUsage=structuredClone(d);blankUsage.materials[0].usage=' ';assert.doesNotThrow(()=>preparationInput(formSubmission(blankUsage).preparation,formSubmission(blankUsage).answer));await call(owner,'projects.answer',{projectId,...formSubmission(d)});
 const read=()=>call(owner,'projects.get',{projectId});
 const start=async()=>{const v=await read();return (await call(owner,'meetings.start',{projectId,roundId:v.opening.roundId,expectedRevision:v.opening.meeting?.revision||0,scopeRevision:v.opening.requirements.revision,accessRevision:v.project.accessRevision,answerRevisions:Object.fromEntries(v.opening.preparations.filter(p=>p.stage==='ready').map(p=>[p.uid+(p.proposalId?'/'+p.proposalId:''),p.revision]))})).meeting;};
 const finish=async()=>{let m=await start(),v=await read();for(const c of m.candidates)for(const target of m.cardDecisions&&isSolutionTopology(c.preparation.topology)?cardTargets(c):[{id:`purpose:${c.id}`}])m=(await call(owner,'meetings.review',{projectId,roundId:v.opening.roundId,meetingId:m.id,expectedRevision:m.revision,nodeId:target.id,status:'accepted',reason:''})).meeting;return call(owner,'meetings.finish',{projectId,roundId:v.opening.roundId,meetingId:m.id,expectedRevision:m.revision});};
 assert.equal(preparationGraph((await read()).opening,'problem-solving').nodes.length,0,'preparation is still private');
 await finish();let v=await read(),graph=preparationGraph(v.opening,'problem-solving');
 assert.equal(graph.nodes.filter(n=>n.role==='solution'&&!n.temporary).length,2);assert.equal(graph.nodes.filter(n=>n.role==='effect'&&!n.temporary).length,2);assert.equal(graph.nodes.filter(n=>n.role==='evidence').length,0);assert.equal(v.opening.resources.find(s=>s.id===source.id).uses.length,2);
 const root=graph.nodes.find(n=>n.role==='problem');assert.ok(graph.nodes.filter(n=>n.role==='effect').every(n=>graph.edges.some(e=>e.from===root.id&&e.to===n.id)));

 const direct=await call(member,'sources.save',{projectId,expectedRevision:0,material:{text:'팀이 이 해결법을 선택한 이유',blocks:[]}});assert.ok(direct.sourceId);const solutionNode=graph.nodes.find(n=>n.role==='solution');await call(member,'sources.attach',{projectId,nodeId:solutionNode.id,sourceId:direct.sourceId,sourceRevision:1,expectedRevision:direct.map.revision});v=await read();assert.equal(preparationGraph(v.opening,'problem-solving').nodes.find(n=>n.id===solutionNode.id).evidence[0].material.text,'팀이 이 해결법을 선택한 이유');
 const originalHistory=structuredClone(v.opening.history);
 const attachTarget=graph.nodes.find(n=>n.role==='effect'&&!n.evidence),attach={projectId,nodeId:attachTarget.id,sourceId:source.id,sourceRevision:source.revision,usage:'이 효과에 관한 설문 응답을 참고한다',expectedRevision:v.opening.map.revision};
 await rejects(call(outsider,'sources.attach',attach),'PERMISSION_DENIED');await rejects(call(member,'sources.attach',{...attach,sourceRevision:99}),'FAILED_PRECONDITION');
 await call(member,'sources.attach',attach);await rejects(call(owner,'sources.detach',attach),'FAILED_PRECONDITION');
 v=await read();assert.equal(preparationGraph(v.opening,'problem-solving').nodes.find(n=>n.id===attachTarget.id).evidence.length,1);assert.equal(v.opening.resources.find(s=>s.id===source.id).uses.length,3);assert.equal(preparationGraph(v.opening,'problem-solving').nodes.find(n=>n.id===attachTarget.id).evidence[0].usage,attach.usage);assert.deepEqual(v.opening.resources.find(s=>s.id===source.id).material,original);await rejects(call(member,'sources.attach',{...attach,usage:'x'.repeat(2001),expectedRevision:v.opening.map.revision}),'INVALID_ARGUMENT');
 await call(member,'sources.detach',{...attach,expectedRevision:v.opening.map.revision});v=await read();assert.equal(preparationGraph(v.opening,'problem-solving').nodes.find(n=>n.id===attachTarget.id).evidence,undefined);assert.equal(v.opening.resources.find(s=>s.id===source.id).uses.length,2);assert.deepEqual(v.opening.history,originalHistory);

 await rejects(call(member,'project-data.save',{projectId,kind:'board',expectedRevision:0,value:{deadline:'2026-11-30',conditions:'GPU 없음'}}),'INVALID_ARGUMENT');
 for(const bad of [{events:[{id:'event:x',title:'발표',date:'2026-11-30'}],conditions:[]},{events:[{id:'event:'+randomUUID(),title:' ',date:'2026-11-30'}],conditions:[]},{events:[{id:'event:'+randomUUID(),title:'발표',date:'2026-02-30'}],conditions:[]},{events:[],conditions:[{id:'condition:'+randomUUID(),text:'x'.repeat(301)}]}])await rejects(call(member,'project-data.save',{projectId,kind:'board',expectedRevision:0,value:bad}),'INVALID_ARGUMENT');
 const saved=(await call(member,'project-data.save',{projectId,kind:'board',expectedRevision:0,value:{events:[{id:'event:'+randomUUID(),title:' 최종 발표 ',date:'2026-11-30'}],conditions:[{id:'condition:'+randomUUID(),text:'GPU 없음'}]}})).board;
 assert.equal(saved.events[0].title,'최종 발표');assert.equal(saved.revision,1);
 await rejects(call(owner,'project-data.save',{projectId,kind:'board',expectedRevision:0,value:{events:[],conditions:[]}}),'FAILED_PRECONDITION');
 const prepare=async card=>{const view=await read(),plan=(await call(owner,'agendas.choose',{projectId,meetingId:view.opening.meeting.id,expectedRevision:view.opening.plan.revision,cardId:card.id,choice:'queued'})).plan;return call(owner,'agendas.start',{projectId,meetingId:view.opening.meeting.id,expectedRevision:plan.revision,cardIds:[card.id],mapRevision:view.opening.map.revision});};
 const solutions=graph.nodes.filter(n=>n.role==='solution');let technology;
 for(const [i,solution] of solutions.entries()){
  v=await read();const card=agendaCards(v.opening,'problem-solving').find(c=>c.main&&c.targetId===solution.id),round=await prepare(card),detail=currentFormDraft(null,null,card);Object.assign(detail.fields,{feature:'판단 기록 화면',technology:'既存 BERT 미세조정',technologyReason:i?'비용 절감':'작은 데이터에 적합',difference:'판단 맥락 제공',flow:'작성 → 비교 → 결정'});if(technology)detail.nodeRefs.technology=[technology.id];detail.fields.benefit=`해결법 ${i+1}의 사용자 변화`;detail.stage='ready';const benefitCount=graph.nodes.filter(n=>n.role==='benefit').length;await call(owner,'projects.answer',{projectId,roundId:round.roundId,...formSubmission(detail)});assert.equal(preparationGraph((await read()).opening,'problem-solving').nodes.filter(n=>n.role==='benefit').length,benefitCount,'preparation changes are not published');if(i===0){const shared=currentFormDraft(null,null,card);shared.fields.feature='팀원 알림';shared.fields.technology='Firebase';shared.stage='ready';await call(member,'projects.answer',{projectId,roundId:round.roundId,...formSubmission(shared)});}const ended=(await finish()).meeting,others=Object.keys(ended.decisions).filter(id=>id.startsWith(`purpose:${ended.candidates[0].id}:`));assert.ok(others.length>=2); /* the card's own roles (기능, 처리 방식, 기술, 규칙, 다른 점) decide which cards exist */assert.ok(others.every(id=>ended.decisions[id].status==='accepted'),'the elaboration proposal decides all its contents');v=await read();graph=preparationGraph(v.opening,'problem-solving');/* 제공하는 변화 is no longer one of this card's roles, so no benefit node is published. */technology=graph.nodes.find(n=>n.role==='technology'&&n.content==='既存 BERT 미세조정');
 }
 assert.equal(graph.nodes.filter(n=>n.role==='technology'&&n.content==='既存 BERT 미세조정').length,1);assert.ok(graph.nodes.some(n=>n.role==='technology'&&n.content==='Firebase'));for(const s of solutions)assert.ok(graph.edges.some(e=>e.from===s.id&&e.to===technology.id));
 v=await read();const effect=graph.nodes.find(n=>n.role==='effect'),verify=agendaCards(v.opening,'problem-solving').find(c=>c.id==='verify:'+effect.id);assert.equal(verify.constraints.conditions[0].text,'GPU 없음');assert.equal(verify.constraints.events[0].title,'최종 발표');
 const round=await prepare(verify),check=currentFormDraft(null,null,verify);Object.assign(check.fields,{verification:'같은 과제로 비교 실험',criterion:'판단 소요 시간 비교'});check.stage='ready';await call(owner,'projects.answer',{projectId,roundId:round.roundId,...formSubmission(check)});await finish();v=await read();graph=preparationGraph(v.opening,'problem-solving');assert.ok(graph.nodes.some(n=>n.role==='verification'&&n.content==='같은 과제로 비교 실험'));
 await rejects(call(member,'project-data.save',{projectId,kind:'outline',expectedRevision:0,value:{sections:[{id:'section:'+randomUUID(),title:'서론',nodeIds:['foreign-node']}]}}),'INVALID_ARGUMENT');
 for(const extra of [{kind:{id:'nope',manual:true}},{kind:{id:'problem'}},{sourceIds:['source:foreign']},{sourceIds:'x'}])await rejects(call(member,'project-data.save',{projectId,kind:'outline',expectedRevision:0,value:{sections:[{id:'section:'+randomUUID(),title:'서론',nodeIds:[],...extra}]}}),'INVALID_ARGUMENT');
 await rejects(call(outsider,'slides.classify',{projectId,slide:{title:'x',index:0,count:1,nodes:[]}}),'PERMISSION_DENIED');await rejects(call(member,'slides.classify',{projectId,slide:{title:'x',index:3,count:1,nodes:[]}}),'INVALID_ARGUMENT');await rejects(call(member,'slides.classify',{projectId,slide:{title:'x',index:0,count:1,nodes:[]}}),'FAILED_PRECONDITION');
 const outline=(await call(member,'project-data.save',{projectId,kind:'outline',expectedRevision:0,value:{sections:[{id:'section:'+randomUUID(),title:'문제와 기대효과',nodeIds:[root.id,effect.id],kind:{id:'problem',manual:true}}]}})).outline;assert.deepEqual(outline.sections[0].kind,{id:'problem',manual:true});assert.equal(outline.sections[0].nodeIds.length,2);
 const last=(await read()).opening.history.find(h=>h.id===originalHistory[0].id);assert.deepEqual(last,originalHistory[0],'repeating discussions did not rewrite the previous record');
});

test('evidence types are optional metadata with member/revision checks and classification requires the secret-enabled endpoint',async()=>{
 const owner=await savedUser('evidencetypes'),outsider=await savedUser('evidenceoutsider'),projectId=(await call(owner,'projects.create',{name:'분류 검증',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 const material={text:'공식 API 사용법',blocks:[{kind:'link',url:'https://example.test/docs'}],category:{kind:'technical',manual:true}};
 await rejects(call(null,'links.preview',{projectId,url:'https://example.com/'}),'UNAUTHENTICATED');await rejects(call(outsider,'links.preview',{projectId,url:'https://example.com/'}),'PERMISSION_DENIED');
 for(const url of ['http://127.0.0.1:5301/','http://169.254.169.254/latest/meta-data','http://localhost/','https://u:p@example.com/'])await rejects(call(owner,'links.preview',{projectId,url}),'INVALID_ARGUMENT');await rejects(call(owner,'links.preview',{projectId,url:'ftp://example.com/'}),'INVALID_ARGUMENT');
 await rejects(call(null,'evidence.classify',{projectId,material}),'UNAUTHENTICATED');await rejects(call(outsider,'evidence.classify',{projectId,material}),'PERMISSION_DENIED');
 for(const category of [null,{kind:'forged',manual:true}])await rejects(call(owner,'evidence.classify',{projectId,material:{...material,category}}),'FAILED_PRECONDITION','a handed-back or stale character never blocks classification');
 for(const targets of [[{label:'문제',content:'x'.repeat(2001)}],[{label:'문제',content:'a',role:'problem'}],Array(4).fill({label:'',content:'a'}),'문제'])await rejects(call(owner,'evidence.classify',{projectId,material,targets}),'INVALID_ARGUMENT');
 await rejects(call(owner,'evidence.classify',{projectId,material}),'FAILED_PRECONDITION');
 const saved=await call(owner,'sources.save',{projectId,expectedRevision:0,material}),source=saved.resources.find(s=>s.id===saved.sourceId);assert.deepEqual(source.material.category,material.category);
 await rejects(call(outsider,'sources.save',{projectId,sourceId:source.id,expectedRevision:1,material}),'PERMISSION_DENIED');
 await rejects(call(owner,'sources.save',{projectId,sourceId:source.id,expectedRevision:0,material}),'FAILED_PRECONDITION');
 const changed=await call(owner,'sources.save',{projectId,sourceId:source.id,expectedRevision:1,material:{text:'설명만 고침',blocks:material.blocks}});assert.deepEqual(changed.resources.find(s=>s.id===source.id).material.category,material.category,'manual categories survive legacy edits');
 const handed=await call(owner,'sources.save',{projectId,sourceId:source.id,expectedRevision:2,material:{text:'설명만 고침',blocks:material.blocks,category:null}});assert.equal(handed.resources.find(s=>s.id===source.id).material.category,undefined,'자동 분류 hands a manual choice back');
 const auto=await call(owner,'sources.save',{projectId,expectedRevision:0,material:{text:'자동 분류',blocks:[],category:{kind:'research',manual:false}}});
 const edited=await call(owner,'sources.save',{projectId,sourceId:auto.sourceId,expectedRevision:1,material:{text:'다른 내용',blocks:[]}});assert.equal(edited.resources.find(s=>s.id===auto.sourceId).material.category,undefined,'automatic categories are cleared when the material changes');
 await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=currentFormDraft();Object.assign(d.fields,{problem:'문제',solution:'방법',effect:'효과'});d.materials=[{text:'',usage:'',blocks:[{kind:'link',url:'https://example.test'}],target:{role:'problem',index:0}}];d.stage='ready';const answer=await call(owner,'projects.answer',{projectId,...formSubmission(d)});assert.equal(answer.answer.preparation.stage,'ready','no explanation or category is required');
});

test('project names change only through owner revision checks, and agenda recommendation has a separate secret-enabled endpoint',async()=>{
 const owner=await savedUser('rename-owner'),member=await savedUser('rename-member'),outsider=await savedUser('rename-outsider');let project=(await call(owner,'projects.create',{name:'원래 프로젝트',projectType:'problem-solving',requestId:randomUUID()})).project;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId:project.id})).code});project=(await call(owner,'projects.get',{projectId:project.id})).project;
 const before=(await call(owner,'projects.get',{projectId:project.id})).opening,rename={projectId:project.id,name:'새 프로젝트 이름',expectedRevision:project.accessRevision};
 await rejects(call(member,'projects.rename',rename),'PERMISSION_DENIED');await rejects(call(outsider,'projects.rename',rename),'PERMISSION_DENIED');await rejects(call(owner,'projects.rename',{...rename,name:' '}),'INVALID_ARGUMENT');await rejects(call(owner,'projects.rename',{...rename,name:'가'.repeat(101)}),'INVALID_ARGUMENT');
 const result=await call(owner,'projects.rename',rename);assert.equal(result.project.name,rename.name);assert.equal(result.project.accessRevision,project.accessRevision+1);await rejects(call(owner,'projects.rename',rename),'FAILED_PRECONDITION');assert.equal((await call(member,'projects.get',{projectId:project.id})).project.name,rename.name);assert.deepEqual((await call(owner,'projects.get',{projectId:project.id})).opening,before);
 const recommendation={projectId:project.id,expectedRevision:0,boardRevision:0,meetingRevision:0,planRevision:0,force:true,offset:0};await rejects(call(outsider,'agendas.recommend',recommendation),'PERMISSION_DENIED');await rejects(call(owner,'agendas.recommend',recommendation),'FAILED_PRECONDITION');
});

test('purpose outcomes remain separate from dates, allow pending interpretation, and keep owner/revision boundaries',async()=>{
 const owner=await savedUser('purposeowner'),member=await savedUser('purposemember'),event={id:'event:'+randomUUID(),title:'중간 발표',date:'2026-11-06'},goal={id:'plan:'+randomUUID(),kind:'purpose',title:'우리 해결법의 구현 가능성을 설득하고 싶어요',eventId:event.id,checks:[]};
 const created=await call(owner,'projects.create',{name:'목적과 일정',projectType:'problem-solving',requestId:randomUUID(),initialBoard:{events:[event],goals:[goal],focusGoalId:goal.id}}),projectId=created.project.id;
 const initial=await call(owner,'projects.get',{projectId});assert.deepEqual(initial.opening.board.goals,[goal]);assert.deepEqual(initial.opening.board.events,[event]);assert.equal(initial.opening.phase,'preparing');
 const invite=await call(owner,'invites.create',{projectId});await call(member,'invites.accept',{code:invite.code});
 const value={events:[event],conditions:[],goals:[{...goal,checks:[{type:'feasibility',required:true,scope:'all'}]}],focusGoalId:goal.id};
 await rejects(call(member,'project-data.save',{projectId,kind:'board',expectedRevision:1,value}),'PERMISSION_DENIED');await call(owner,'project-data.save',{projectId,kind:'board',expectedRevision:1,value});await rejects(call(owner,'project-data.save',{projectId,kind:'board',expectedRevision:1,value}),'FAILED_PRECONDITION');
 const bad={...value,goals:[{...goal,kind:'proposal'}]};await rejects(call(owner,'project-data.save',{projectId,kind:'board',expectedRevision:2,value:bad}),'INVALID_ARGUMENT');await rejects(call(null,'goals.suggest',{title:goal.title}),'UNAUTHENTICATED');await rejects(call(owner,'goals.suggest',{title:goal.title}),'FAILED_PRECONDITION');
 const after=await call(owner,'projects.get',{projectId});assert.equal(after.opening.phase,'preparing');assert.equal(after.opening.history.length,0);assert.deepEqual(after.opening.board.events,[event]);
});

test('shared elaboration survives two members, strict revisions, meeting resume and publication while personal drafts stay private',async()=>{
 const owner=await savedUser('collabowner'),member=await savedUser('collabmember'),outsider=await savedUser('collaboutsider'),projectId=(await call(owner,'projects.create',{name:'공동 구체화',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const read=()=>call(owner,'projects.get',{projectId}),start=async()=>{const v=await read();return call(owner,'meetings.start',{projectId,roundId:v.opening.roundId,expectedRevision:v.opening.meeting?.revision||0,scopeRevision:v.opening.requirements.revision,accessRevision:v.project.accessRevision,answerRevisions:Object.fromEntries(v.opening.preparations.filter(p=>p.stage==='ready'&&!p.missingRequired).map(p=>[answerKey(p),p.revision]))});};
 const finish=async()=>{let m=(await start()).meeting;for(const c of m.candidates)for(const target of m.cardDecisions&&isSolutionTopology(c.preparation.topology)?cardTargets(c):[{id:`purpose:${c.id}`}])m=(await call(owner,'meetings.review',{projectId,roundId:(await read()).opening.roundId,meetingId:m.id,expectedRevision:m.revision,nodeId:target.id,status:'accepted',reason:''})).meeting;return call(owner,'meetings.finish',{projectId,roundId:(await read()).opening.roundId,meetingId:m.id,expectedRevision:m.revision});};
 const base=currentFormDraft();Object.assign(base.fields,{problem:'회의 결정을 놓친다',solution:'결정을 공유한다',effect:'다음 일을 확인한다'});base.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(base)});await finish();
 let v=await read();const card=agendaCards(v.opening,'problem-solving').find(c=>isSolutionTopology(c.topology)),choice=await call(owner,'agendas.choose',{projectId,meetingId:v.opening.meeting.id,expectedRevision:v.opening.plan.revision,cardId:card.id,choice:'queued'}),round=await call(owner,'agendas.start',{projectId,meetingId:v.opening.meeting.id,expectedRevision:choice.plan.revision,cardIds:[card.id]});
 const legacy=currentFormDraft(null,null,card);legacy.fields.technology='아직 공개하지 않은 개인 초안';await call(owner,'projects.answer',{projectId,roundId:round.roundId,agendaId:card.id,...formSubmission(legacy)});
 const d=currentFormDraft(null,null,card);d.fields.feature='결정 공유 화면';d.fields.technology='공동 Firebase 동기화';let shared=(await call(owner,'elaborations.save',{projectId,roundId:round.roundId,agendaId:card.id,...formSubmission(d)})).answer;
 const memberView=await call(member,'projects.get',{projectId});assert.equal(memberView.opening.answers.length,0);assert.ok(!JSON.stringify(memberView).includes('아직 공개하지 않은 개인 초안'));assert.equal(memberView.opening.collaborations[0].content,shared.content);
 const next=currentFormDraft(shared,null,card);next.fields.mechanism='결정을 한 곳에 모아 빠진 팀원도 같은 내용을 찾게 한다';next.fields.benefit='모든 팀원이 같은 결정을 확인한다';next.stage='ready';const input={projectId,roundId:round.roundId,agendaId:card.id,...formSubmission(next)};
 await rejects(call(outsider,'elaborations.save',input),'PERMISSION_DENIED');await rejects(call(member,'elaborations.save',{...input,roundId:'f'.repeat(24)}),'FAILED_PRECONDITION');shared=(await call(member,'elaborations.save',input)).answer;await rejects(call(owner,'elaborations.save',input),'FAILED_PRECONDITION');
 let meeting=(await start()).meeting;assert.equal(meeting.candidates.length,1);assert.equal(meeting.candidates[0].shared,true);assert.match(meeting.candidates[0].content,/공동 Firebase/);
 const edit=currentFormDraft(shared,null,card);edit.stage='write';edit.fields.technology='공동 Firebase와 알림';await rejects(call(member,'elaborations.save',{projectId,roundId:round.roundId,agendaId:card.id,...formSubmission(edit)}),'FAILED_PRECONDITION');
 for(const candidate of meeting.candidates)for(const target of cardTargets(candidate))meeting=(await call(owner,'meetings.review',{projectId,roundId:round.roundId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:target.id,status:'accepted',reason:''})).meeting;const completed=await call(owner,'meetings.finish',{projectId,roundId:round.roundId,meetingId:meeting.id,expectedRevision:meeting.revision});assert.equal(completed.meeting.candidates[0].shared,true);const published=await read(),graph=preparationGraph(published.opening,'problem-solving');assert.ok(graph.nodes.some(n=>n.content==='공동 Firebase 동기화'));const mechanism=graph.nodes.find(n=>n.role==='mechanism');assert.equal(mechanism.content,'결정을 한 곳에 모아 빠진 팀원도 같은 내용을 찾게 한다');assert.ok(graph.edges.some(e=>e.to===mechanism.id&&e.relation==='explained_by'&&graph.nodes.find(n=>n.id===e.from)?.role==='solution'));assert.ok(published.opening.answers.some(a=>a.content.includes('아직 공개하지 않은 개인 초안')));
 await rejects(call(member,'elaborations.save',{projectId,roundId:round.roundId,agendaId:card.id,...formSubmission(edit)}),'FAILED_PRECONDITION');
});
const rtdb='http://127.0.0.1:9000',ns=`ns=${project}-default-rtdb`;
const live=(who,path,init)=>fetch(`${rtdb}/live/${path}.json?${ns}${who?`&auth=${who.token}`:''}`,init);
test('slides saved from an older version merge slide by slide; only members read the live copy and each writes only their own presence',async()=>{
 const owner=await savedUser('liveowner'),member=await savedUser('livemember'),other=await savedUser('liveother');
 const projectId=(await call(owner,'projects.create',{name:'실시간 슬라이드',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 const invite=await call(owner,'invites.create',{projectId});await call(member,'invites.accept',{code:invite.code});await call(member,'projects.get',{projectId});
 const a={id:'section:'+randomUUID(),title:'A',nodeIds:[]},b={id:'section:'+randomUUID(),title:'B',nodeIds:[]};
 const save=(who,sections,expectedRevision,base)=>call(who,'project-data.save',{projectId,kind:'outline',value:{sections},expectedRevision,...(base?{base}:{})});
 await save(owner,[a,b],0);await save(member,[{...a,title:'A 팀원'},b],1,[a,b]);
 const merged=await save(owner,[a,{...b,title:'B 소유자'}],1,[a,b]);
 assert.deepEqual(merged.outline.sections.map(s=>s.title),['A 팀원','B 소유자'],'each person keeps the slide they changed');assert.equal(merged.outline.revision,3);
 await assert.rejects(save(owner,[a],1),/다른 팀원/,'an older save that does not say where it started is still refused');
 const copy=await (await live(member,`${projectId}/outline`)).json();assert.equal(copy.revision,3);assert.deepEqual(JSON.parse(copy.sections).map(s=>s.title),['A 팀원','B 소유자']);
 for(const who of [other,null])assert.equal((await live(who,`${projectId}/outline`)).status,401,'only members read the live slides');
 const presence=(who,uid,value)=>live(who,`${projectId}/presence/${uid}`,{method:'PUT',body:JSON.stringify(value)});
 const here={name:'팀원',color:'#1971c2',slide:a.id,x:0.5,y:0.2,at:{'.sv':'timestamp'}};
 assert.equal((await presence(member,member.uid,here)).status,200);
 assert.equal((await presence(member,owner.uid,here)).status,401,'no one writes another person’s presence');
 assert.equal((await presence(other,other.uid,here)).status,401,'a non-member cannot appear');
 assert.equal((await presence(member,member.uid,{...here,color:'red;background:url(x)'})).status,401,'presence values are checked');
 const seen=await (await live(owner,`${projectId}/presence`)).json();assert.equal(seen[member.uid].slide,a.id);
 const {project:p}=await call(owner,'projects.get',{projectId});await call(owner,'projects.remove',{projectId,memberUid:member.uid,expectedRevision:p.accessRevision});
 assert.equal((await live(member,`${projectId}/outline`)).status,401,'a removed member loses the live copy at once');
});

test('verification scopes, live collaboration/privacy, per-account presence and meeting canvas access follow membership and revisions',async()=>{
 const owner=await savedUser('cohost'),member=await savedUser('coparticipant'),outsider=await savedUser('conobody'),projectId=(await call(owner,'projects.create',{name:'함께 검토',projectType:'problem-solving',requestId:randomUUID()})).project.id;await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=currentFormDraft();Object.assign(d.fields,{problem:'결정이 흩어진다',solution:'공동 기록을 만든다',effect:'결정을 확인한다'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});let view=await call(owner,'projects.get',{projectId}),m=(await call(owner,'meetings.start',{projectId,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;m=(await call(owner,'meetings.review',{projectId,meetingId:m.id,expectedRevision:m.revision,nodeId:'purpose:'+m.candidates[0].id,status:'accepted',reason:''})).meeting;await call(owner,'meetings.finish',{projectId,meetingId:m.id,expectedRevision:m.revision});view=await call(owner,'projects.get',{projectId});
 const verification=agendaCards(view.opening,'problem-solving').find(c=>c.definitionId==='verification'),modes={verification:'required',result:'required'};const scope=await call(owner,'agendas.scope',{projectId,cardId:verification.id,expectedRevision:0,modes});assert.deepEqual(scope.plan.scopes[verification.id],modes);
 const detail=agendaCards(view.opening,'problem-solving').find(c=>c.definitionId==='solution-detail');let plan=(await call(owner,'agendas.choose',{projectId,meetingId:m.id,cardId:detail.id,choice:'queued',expectedRevision:1})).plan;const round=await call(owner,'agendas.start',{projectId,meetingId:m.id,cardIds:[detail.id],expectedRevision:plan.revision,mapRevision:view.opening.map.revision}),shared=currentFormDraft(null,null,detail);shared.fields.feature='함께 보는 기록';shared.fields.technology='Firestore';shared.fields.effect='다 같이 본다';shared.stage='ready';const saved=await call(member,'elaborations.save',{projectId,roundId:round.roundId,agendaId:detail.id,...formSubmission(shared)});
 const liveCopy=await (await live(owner,`${projectId}/collaborations`)).json();assert.match(liveCopy,/Firestore/);assert.equal((await live(outsider,`${projectId}/collaborations`)).status,401);const earlyCanvas={meetingId:'',positions:'{}',view:'{}',by:randomUUID(),at:{'.sv':'timestamp'}},earlyPut=(who,room,data)=>live(who,`${projectId}/canvases/${room}`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(data)});assert.equal((await earlyPut(member,'ideas',earlyCanvas)).status,200,'members share positions outside meetings');assert.equal((await earlyPut(outsider,'ideas',earlyCanvas)).status,401);assert.equal((await earlyPut(member,'meeting',earlyCanvas)).status,401);const started=(await call(owner,'meetings.start',{projectId,roundId:round.roundId,expectedRevision:0,scopeRevision:round.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[answerKey(saved.answer)]:1}})).meeting;
 const connection=randomUUID(),presence={name:'가상 팀원',color:'#1971c2',tab:'ideas',meetingId:started.id,joinedAt:{'.sv':'timestamp'},at:{'.sv':'timestamp'},anchor:'graph',key:'ideas',index:0,x:120,y:200,slide:'',field:''},put=(who,path,data)=>live(who,`${projectId}/${path}`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
 assert.equal((await put(member,`participants/${member.uid}/${connection}`,presence)).status,200);assert.equal((await put(member,`participants/${member.uid}/${connection}`,{...presence,anchor:'section',key:'agendaCard',x:.5,y:.5})).status,200);assert.equal((await put(member,`participants/${member.uid}/${connection}`,{...presence,anchor:'action',key:'agenda-scope',x:.5,y:.5})).status,200);assert.equal((await live(member,`${projectId}/recommendations`)).status,200);assert.equal((await live(outsider,`${projectId}/recommendations`)).status,401);assert.equal((await put(member,`participants/${owner.uid}/${connection}`,presence)).status,401);assert.equal((await put(member,`participants/${member.uid}/${connection}`,{...presence,privateAnswer:'forged'})).status,401);
 const follow={...presence,following:owner.uid,screenY:.5,camera:{room:'ideas',zoom:1.2,x:500,y:300}};assert.equal((await put(member,`participants/${member.uid}/${connection}`,follow)).status,200);for(const camera of [{...follow.camera,zoom:10},{...follow.camera,x:-1},{...follow.camera,privateAnswer:'forged'}])assert.equal((await put(member,`participants/${member.uid}/${connection}`,{...follow,camera})).status,401);
 const canvas={meetingId:'',positions:JSON.stringify({node:{x:100,y:200}}),view:JSON.stringify({zoom:1,left:0,top:0}),by:connection,at:{'.sv':'timestamp'}};assert.equal((await put(member,'canvases/ideas',canvas)).status,200);assert.equal((await put(member,'canvases/ideas',{...canvas,meetingId:started.id})).status,401);assert.equal((await put(outsider,'canvases/ideas',canvas)).status,401);assert.equal((await put(member,'canvases/meeting',{...canvas,meetingId:started.id})).status,200);assert.equal((await put(member,'canvases/meeting',{...canvas,meetingId:'x'.repeat(24)})).status,401);
 const current=await call(owner,'projects.get',{projectId});await call(owner,'projects.remove',{projectId,memberUid:member.uid,expectedRevision:current.project.accessRevision});assert.equal((await live(member,`${projectId}/participants`)).status,401);assert.equal((await put(member,'canvases/ideas',canvas)).status,401);
});

test('project purpose is selected separately from dated goals, is owner controlled, and survives older schedule clients',async()=>{
 const owner=await savedUser('purpose-owner'),member=await savedUser('purpose-member'),requestId=randomUUID(),setup={events:[],goals:[],focusGoalId:null,purpose:'implementation'},input={name:'목적과 일정',projectType:'problem-solving',requestId,initialBoard:setup},projectId=(await call(owner,'projects.create',input)).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await rejects(call(owner,'projects.create',{...input,initialBoard:{...setup,purpose:'mvp'}}),'ALREADY_EXISTS');
 assert.equal((await call(owner,'projects.create',input)).project.id,projectId);let v=await call(owner,'projects.get',{projectId});assert.equal(v.opening.board.purpose,'implementation');assert.deepEqual(v.opening.board.goals,[]);assert.equal(v.opening.board.events.length,0);
 const board={events:[],conditions:[],goals:[],focusGoalId:null};await rejects(call(member,'project-data.save',{projectId,kind:'board',value:{...board,purpose:'mvp'},expectedRevision:v.opening.board.revision}),'PERMISSION_DENIED');
 const saved=await call(member,'project-data.save',{projectId,kind:'board',value:board,expectedRevision:v.opening.board.revision});assert.equal(saved.board.purpose,'implementation');
 await rejects(call(owner,'project-data.save',{projectId,kind:'board',value:{...board,purpose:'unknown'},expectedRevision:saved.board.revision}),'INVALID_ARGUMENT');
 const changed=await call(owner,'project-data.save',{projectId,kind:'board',value:{...board,purpose:'mvp'},expectedRevision:saved.board.revision});assert.equal(changed.board.purpose,'mvp');
});

test('multiple explicit readiness goals survive creation and shared schedule reload, without rewriting the legacy project purpose',async()=>{
 const owner=await savedUser('readiness-owner'),member=await savedUser('readiness-member'),event={id:'event:'+randomUUID(),title:'중간 발표',date:'2026-11-20'},whole={id:'plan:'+randomUUID(),kind:'purpose',title:'구현 방식, 발표 흐름',eventId:null,checks:[{type:'implementation',required:true,scope:'all'},{type:'slides',required:true,scope:'all'}]},dated={id:'plan:'+randomUUID(),kind:'purpose',title:'해결할 문제, 해결 방향',eventId:event.id,checks:[{type:'problem',required:true,scope:'all'},{type:'solution',required:true,scope:'all'}]},setup={events:[event],goals:[whole,dated],focusGoalId:dated.id,purpose:null},request={name:'도달할 상태',projectType:'problem-solving',requestId:randomUUID(),initialBoard:setup};
 const projectId=(await call(owner,'projects.create',request)).project.id;await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});const view=await call(member,'projects.get',{projectId});assert.deepEqual(view.opening.board.goals,setup.goals);assert.equal(view.opening.board.focusGoalId,dated.id);
 const value={events:[event],conditions:[],goals:[whole,{...dated,checks:[dated.checks[0]]}],focusGoalId:dated.id,purpose:null};await rejects(call(member,'project-data.save',{projectId,kind:'board',expectedRevision:1,value}),'PERMISSION_DENIED');const result=await call(owner,'project-data.save',{projectId,kind:'board',expectedRevision:1,value});assert.equal(result.board.revision,2);await rejects(call(owner,'project-data.save',{projectId,kind:'board',expectedRevision:1,value}),'FAILED_PRECONDITION');assert.deepEqual((await call(member,'projects.get',{projectId})).opening.board.goals,value.goals);
});


test('private text previews reject anonymous, nonmember and malformed requests before provider I/O',async()=>{
 const owner=await savedUser('previewowner'),other=await savedUser('previewother'),projectId=(await call(owner,'projects.create',{name:'읽기 미리보기 권한',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 const input={projectId,text:'확인한 적 없는 효과를 확정하지 않는다.',role:'effect'};await rejects(call(null,'text.structure',input),'UNAUTHENTICATED');await rejects(call(other,'text.structure',input),'PERMISSION_DENIED');await rejects(call(owner,'text.structure',{...input,text:'a'.repeat(4001)}),'INVALID_ARGUMENT');await rejects(call(owner,'text.structure',{...input,endpoint:'https://outside.test'}),'INVALID_ARGUMENT');
 const view=await call(owner,'projects.get',{projectId});assert.equal(view.opening.map.revision,0);assert.equal(view.opening.sharedMappings.length,0);assert.doesNotMatch(JSON.stringify(view),/nodePreviewCache/);
});

test('free collaboration shares outcomes, protects old map decisions and publishes a follow-up without fixed output slots',async()=>{
 const owner=await savedUser('outcomeowner'),member=await savedUser('outcomemember'),outsider=await savedUser('outcomeoutsider'),projectId=(await call(owner,'projects.create',{name:'공동 논의',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});
 
 let m=(await call(owner,'discussions.start',{projectId,expectedRevision:0,mapRevision:0,question:'어떤 방식을 검토할까요?',method:'compare'})).meeting;
 await call(member,'meetings.notes',{projectId,meetingId:m.id,expectedRevision:0,base:'',text:'먼저 작은 범위로 만들어 본다. 성능을 확인하자.\n\n개발 기간이 3일이라서.'});
 const one={id:'outcome:a',kind:'add',role:'solution',targetId:null,text:'먼저 작은 범위로 만들어 본다.',quote:'먼저 작은 범위로 만들어 본다.',reason:{key:'notes:1',text:'개발 기간이 3일이라서.'}};
 await rejects(call(outsider,'discussions.result',{projectId,meetingId:m.id,expectedRevision:m.revision,result:one}),'PERMISSION_DENIED');
 m=(await call(member,'discussions.result',{projectId,meetingId:m.id,expectedRevision:m.revision,result:one})).meeting;
 const question={id:'outcome:b',kind:'question',targetId:m.results[one.id].nodeId,text:'성능을 확인하자.',quote:'성능을 확인하자.'};
 await rejects(call(owner,'discussions.result',{projectId,meetingId:m.id,expectedRevision:m.revision-1,result:question}),'FAILED_PRECONDITION');
 m=(await call(owner,'discussions.result',{projectId,meetingId:m.id,expectedRevision:m.revision,result:question})).meeting;
 const shared=JSON.parse(await (await live(member,`${projectId}/meeting`)).json()).results[one.id];assert.equal(shared.text,one.text,'result drafts arrive on the live mirror');assert.equal(shared.reason.text,one.reason.text);
 let v=await call(member,'projects.get',{projectId});assert.equal(Object.keys(v.opening.meeting.results).length,2);assert.equal(preparationGraph(v.opening,'problem-solving').nodes.length,0);
 
 const done=await call(owner,'discussions.finish',{projectId,meetingId:m.id,expectedRevision:m.revision,mapRevision:0,notesRevision:1});
 v=await call(member,'projects.get',{projectId});const g=preparationGraph(v.opening,'problem-solving'),q=Object.values(v.opening.map.questions)[0];assert.ok(g.nodes.some(n=>n.id===m.results[one.id].nodeId));assert.ok(g.nodes.some(n=>n.questionId===q.id));assert.equal(q.status,'open');assert.equal(v.opening.history[0].document,'먼저 작은 범위로 만들어 본다. 성능을 확인하자.\n\n개발 기간이 3일이라서.');assert.equal(g.nodes.find(n=>n.id===m.results[one.id].nodeId).source.reason.text,one.reason.text);
 m=(await call(owner,'discussions.start',{projectId,expectedRevision:done.meeting.revision,mapRevision:1,question:q.question,questionId:q.id,targetId:q.targetId,method:'revisit'})).meeting;
 const closed=await call(owner,'discussions.finish',{projectId,meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:0,closeQuestion:true});assert.equal(closed.map.questions[q.id].status,'resolved');assert.equal(closed.map.revision,2);
 v=await call(member,'projects.get',{projectId});assert.equal(v.opening.history.length,2);assert.equal(v.opening.history[1].results[one.id].text,one.text);
});

test('a shared mind map: two members write it, each confirmed idea enters the meeting as its own proposal, originals reach the map',async()=>{
 const owner=await savedUser('mapowner'),member=await savedUser('mapmember'),outsider=await savedUser('mapoutsider'),projectId=(await call(owner,'projects.create',{name:'공동 마인드맵',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});
 const items=formPreparationItems(),started=await call(owner,'projects.start',{projectId,items,method:'mindmap',expectedRevision:0});assert.equal(started.requirements.method,'mindmap');
 const d=currentFormDraft();d.method={kind:'mindmap',nodes:[{id:'i1',parent:null,text:'회의가 길다'},{id:'b1',parent:'i1',text:'결정 시간이 줄면 좋겠다'},{id:'i2',parent:null,text:'기록이 흩어진다'}],summaries:{'i1:problem':{text:'회의 시간이 길어요.',confirmed:true},'i1:effect':{text:'결정 시간이 줄어요.',confirmed:true},'i2:problem':{text:'기록이 흩어져요.',confirmed:false}}};
 const roles=['problem','effect'],modes={problem:'required',effect:'required'},idea=node=>ideaPreparation(d,node,{roles,modes,present:r=>!!d.method.summaries[`${node.id}:${r}`],originalOf:()=>node.text});
 const input=revision=>{const top=formSubmission({...d,fields:{},extras:{},parents:{},nodeRefs:{},materials:[],originals:{},stage:'write'});top.preparation.method=methodPayload(d);top.preparation.ideas=[idea(d.method.nodes[0]),idea(d.method.nodes[2])];return {...top,expectedRevision:revision};};
 await rejects(call(outsider,'elaborations.save',{projectId,...input(0)}),'PERMISSION_DENIED');
 const saved=(await call(member,'elaborations.save',{projectId,...input(0)})).answer;assert.equal(saved.preparation.stage,'ready');
 assert.deepEqual(saved.preparation.ideas.map(i=>i.preparation.stage),['ready','write'],'an idea with an unconfirmed text or a missing element waits');
 await rejects(call(owner,'elaborations.save',{projectId,...input(0)}),'FAILED_PRECONDITION');
 const v=await call(owner,'projects.get',{projectId}),teamEntries=v.opening.preparations.filter(p=>p.shared);assert.deepEqual(teamEntries.map(p=>p.stage),['ready','write']);
 const meeting=(await call(owner,'meetings.start',{projectId,roundId:v.opening.roundId,expectedRevision:0,scopeRevision:v.opening.requirements.revision,accessRevision:v.project.accessRevision,skipUnprepared:true,answerRevisions:Object.fromEntries(teamEntries.filter(p=>p.stage==='ready').map(p=>[answerKey(p),p.revision]))})).meeting;
 assert.equal(meeting.candidates.length,1);assert.equal(meeting.candidates[0].preparation.originals[0],'회의가 길다');assert.equal(meeting.candidates[0].preparation.method,undefined,'the map itself stays out of the proposal');
 let m=(await call(owner,'meetings.review',{projectId,roundId:v.opening.roundId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:`purpose:${meeting.candidates[0].id}`,status:'accepted',reason:''})).meeting;
 await call(owner,'meetings.finish',{projectId,roundId:v.opening.roundId,meetingId:m.id,expectedRevision:m.revision});
 const after=await call(owner,'projects.get',{projectId}),node=preparationGraph({...after.opening,answers:[],mappings:[]},'problem-solving').nodes.find(n=>n.role==='problem');
 assert.equal(node.content,'회의 시간이 길어요.');assert.equal(node.original,'회의가 길다');
});

test('the meeting workbench: members split scope and compare, a rejected proposal leaves no trace on the map, and the rest reach the node',async()=>{
 const owner=await savedUser('workowner'),member=await savedUser('workmember'),outsider=await savedUser('workoutsider'),projectId=(await call(owner,'projects.create',{name:'회의 작업대',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});await call(owner,'projects.start',{projectId,items:formPreparationItems(),expectedRevision:0});
 const d=currentFormDraft();Object.assign(d.fields,{problem:'회의가 길다',feasibility:'안건 카드\n회의 문서, 알림',effect:'시간이 준다'});d.stage='ready';await call(owner,'projects.answer',{projectId,...formSubmission(d)});
 const v=await call(owner,'projects.get',{projectId}),p=v.opening.preparations.find(x=>x.uid===owner.uid);
 const meeting=(await call(member,'meetings.start',{projectId,roundId:v.opening.roundId,expectedRevision:0,scopeRevision:v.opening.requirements.revision,accessRevision:v.project.accessRevision,skipUnprepared:true,answerRevisions:{[answerKey(p)]:p.revision}})).meeting,whole=`purpose:${meeting.candidates[0].id}`,graph=meetingGraph(meeting),scopeNode=graph.nodes.find(n=>n.role==='feasibility').id,root=graph.nodes.find(n=>n.role==='problem').id;
 const send=(who,nodeId,kind,op)=>call(who,'meetings.workbench',{projectId,meetingId:meeting.id,nodeId,kind,op});
 let w=(await send(member,scopeNode,'scope',{type:'start'})).workbench;assert.deepEqual(w.nodes[scopeNode].scope.items.map(i=>i.text),['안건 카드','회의 문서','알림'],'the written items are the starting list');
 await rejects(send(outsider,scopeNode,'scope',{type:'start'}),'PERMISSION_DENIED');await rejects(send(member,scopeNode,'compare',{type:'start'}),'INVALID_ARGUMENT');
 w=(await send(owner,scopeNode,'scope',{type:'side',id:w.nodes[scopeNode].scope.items[2].id,side:'later'})).workbench;
 w=(await send(member,root,'compare',{type:'start'})).workbench;const c=w.nodes[root].compare;assert.deepEqual(c.criteria.map(x=>x.text),['대상 사용자','핵심 기능','한계','오픈소스 활용']);
 await send(member,root,'compare',{type:'row-add',id:'notion',name:'노션'});await send(owner,root,'compare',{type:'cell',id:'notion',criterion:c.criteria[0].id,text:'누구나'});
 const m=(await call(owner,'meetings.review',{projectId,roundId:v.opening.roundId,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:whole,status:'accepted',reason:''})).meeting;
 await call(member,'meetings.finish',{projectId,roundId:v.opening.roundId,meetingId:m.id,expectedRevision:m.revision});
 const after=await call(owner,'projects.get',{projectId}),nodes=preparationGraph({...after.opening,answers:[],mappings:[]},'problem-solving').nodes;
 assert.deepEqual(nodes.find(n=>n.id===scopeNode).workbench.scope.items.filter(i=>i.side==='later').map(i=>i.text),['알림']);
 assert.equal(nodes.find(n=>n.id===root).workbench.compare.rows[1].cells[c.criteria[0].id],'누구나');
 assert.ok(after.opening.history[0].workbench[root],'the record keeps it too');
 await rejects(send(member,scopeNode,'scope',{type:'start'}),'FAILED_PRECONDITION');
});



test('capacity checks share a short answer without changing the map or forcing a meeting',async()=>{
 const owner=await savedUser('capacityowner'),member=await savedUser('capacitymember'),outside=await savedUser('capacityoutside'),projectId=(await call(owner,'projects.create',{name:'기간 인원 확인',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});
 let m=(await call(owner,'discussions.start',{projectId,expectedRevision:0,mapRevision:0,question:'해결 방향 정하기',method:'compare'})).meeting;
 m=(await call(owner,'discussions.result',{projectId,meetingId:m.id,expectedRevision:m.revision,result:{id:'plan',kind:'add',role:'solution',text:'참여자 20명 실험',quote:'',targetId:null}})).meeting;
 await call(owner,'discussions.finish',{projectId,meetingId:m.id,expectedRevision:m.revision,mapRevision:0,notesRevision:0});
 const before=await call(owner,'projects.get',{projectId}),nodeId=m.results.plan.nodeId,input={projectId,nodeId,answer:'unknown',expectedRevision:before.opening.plan.revision,mapRevision:before.opening.map.revision,boardRevision:0};
 await rejects(call(null,'agendas.capacity',input),'UNAUTHENTICATED');await rejects(call(outside,'agendas.capacity',input),'PERMISSION_DENIED');await rejects(call(owner,'agendas.capacity',{...input,answer:'maybe'}),'INVALID_ARGUMENT');await rejects(call(owner,'agendas.capacity',{...input,mapRevision:0}),'FAILED_PRECONDITION');
 const result=await call(owner,'agendas.capacity',input),after=await call(member,'projects.get',{projectId});
 assert.equal(after.opening.plan.capacity[nodeId].answer,'unknown');assert.deepEqual(after.opening.map,before.opening.map);assert.deepEqual(after.opening.history,before.opening.history);assert.equal(after.opening.meeting.phase,'completed');
 assert.equal((await (await live(member,`${projectId}/activity`)).json()).planRevision,result.plan.revision);
 await rejects(call(owner,'agendas.capacity',{...input,answer:'yes'}),'FAILED_PRECONDITION');
 await call(member,'agendas.capacity',{...input,answer:'yes',expectedRevision:result.plan.revision});
 assert.equal((await call(member,'projects.get',{projectId})).opening.plan.capacity[nodeId].answer,'yes');
});

test('a verified MCP connection picks up its user’s topic research and returns sources to that agenda',async()=>{
 const owner=await savedUser('researchowner'),other=await savedUser('researchmember');
 const projectId=(await call(owner,'projects.create',{name:'조사를 맡길 프로젝트',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 const topicId='main:problem-definition',input={projectId,topicId};
 const {code}=await call(owner,'invites.create',{projectId});await call(other,'invites.accept',{code});
 await call(owner,'topics.mark',{...input,on:true});
 await rejects(call(owner,'topics.research',input),'FAILED_PRECONDITION');
 const writer=(await call(owner,'mcp.tokens',{projectId,op:'create',label:'Codex',write:true})).token;
 const reader=(await call(owner,'mcp.tokens',{projectId,op:'create',label:'GitHub Copilot',write:false})).token;
 const teammate=(await call(other,'mcp.tokens',{projectId,op:'create',label:'Other AI',write:true})).token;
 const mcp=async(token,name,args={})=>{
  const response=await fetch(`http://127.0.0.1:5001/${project}/asia-northeast3/mcp`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
  assert.equal(response.status,200);
  const body=await response.json();assert.ok(body.result,JSON.stringify(body.error));return body.result;
 };
 assert.ok((await mcp(reader,'list_research')).isError);
 await rejects(call(owner,'topics.research',input),'FAILED_PRECONDITION');
 await mcp(writer,'get_context');
 const seen=async()=> (await call(owner,'projects.get',{projectId})).opening.work.tokens.some(t=>t.label==='Codex'&&t.lastUsedAt);
 for(let i=0;i<15&&!(await seen());i++)await new Promise(r=>setTimeout(r,25));
 assert.ok(await seen());
 const {research:[request]}=await call(owner,'topics.research',input);
 assert.equal(request.topic,topicId);
 assert.deepEqual((await call(owner,'topics.research',input)).research,[request]);
 const written=[{title:'팀이 본 사례',text:'회의 전 읽기로 한 참고 사례입니다.'},{title:'우리 범위',text:'대학생 팀 프로젝트로 범위를 좁힙니다.'}];
 const human=await call(owner,'topics.prepare',{...input,pages:written});
 const [queued]=JSON.parse((await mcp(writer,'list_research')).content[0].text);
 assert.equal(queued.id,request.id);assert.equal(queued.topic,topicId);
 assert.match(queued.context,/문제정의/);assert.match(queued.context,/조사를 맡길 프로젝트/);assert.match(queued.context,/우리 범위/);
 assert.match(queued.instructions,/공식 문서/);assert.match(queued.instructions,/120자/);assert.doesNotMatch(queued.context,/submit_work/);
 assert.deepEqual(queued.preparation,[{title:written[0].title,source:'work:'+human.workId}]);
 assert.deepEqual(JSON.parse((await mcp(teammate,'list_research')).content[0].text),[]);
 const result={request:request.id,summary:'참고 사례',pages:[{title:'비교 요약',text:'공식 문서에서 찾아 비교했습니다.',sources:['https://example.org/example']},{title:'한계',text:'대학생 팀에서 확인이 필요합니다.',sources:[]}]};
 assert.ok((await mcp(teammate,'submit_research',result)).isError);
 const excessive=await mcp(writer,'submit_research',{...result,summary:'가'.repeat(121)});
 assert.ok(excessive.isError);assert.match(excessive.content[0].text,/120자/);
 assert.ok((await mcp(writer,'submit_research',{...result,pages:[{...result.pages[0],sources:['file:///private']}]})).isError);
 assert.ok(!(await mcp(writer,'submit_research',result)).isError);
 assert.ok((await mcp(writer,'submit_research',result)).isError);
 const {opening:{work}}=await call(owner,'projects.get',{projectId});
 assert.deepEqual(work.research,[]);
 const record=work.records.find(r=>r.topic===topicId&&r.research);
 assert.deepEqual(record.items,[]);assert.deepEqual(record.pages,result.pages);
 assert.deepEqual(work.records.find(r=>r.id===human.workId).pages,written);
 const source=(await mcp(writer,'read_source',{id:'work:'+record.id})).content[0].text;
 assert.match(source,/비교 요약/);assert.match(source,/https:\/\/example.org\/example/);assert.match(source,/대학생 팀/);
});

test('a personal AI observes per-project access and sends one requested presentation back',async()=>{
 const owner=await savedUser('deckowner'),member=await savedUser('deckmember');
 const {project:{id:projectId}}=await call(owner,'projects.create',{name:'AI 발표 검증',projectType:'problem-solving',requestId:randomUUID()});
 const {project:{id:otherId}}=await call(owner,'projects.create',{name:'다른 프로젝트',projectType:'problem-solving',requestId:randomUUID()});
 const invite=await call(owner,'invites.create',{projectId});await call(member,'invites.accept',{code:invite.code});
 const {token}=await call(owner,'mcp.mine',{op:'create',label:'Codex',write:true});
 const request=async(name,args={},bearer=token)=>{
  const res=await fetch(callable.replace(/workspace$/,'mcp'),{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${bearer}`},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
  assert.equal(res.status,200);return res.json();
 };
 await call(owner,'projects.get',{projectId});
 assert.equal((await request('get_context')).result.isError,undefined);
 await call(owner,'mcp.access',{projectId,enabled:false});
 assert.match((await request('get_context')).error.message,/접근이 꺼져/);
 const settings=await call(owner,'mcp.mine');
 assert.equal(settings.projects.find(p=>p.id===projectId).aiAllowed,false);
 assert.equal(settings.projects.find(p=>p.id===otherId).aiAllowed,true);
 await call(owner,'projects.get',{projectId:otherId});
 assert.equal((await request('get_context')).result.isError,undefined);
 await call(owner,'mcp.access',{projectId,enabled:true});
 await call(owner,'projects.get',{projectId});
 const setup={skill:{enabled:true,text:'작업 전 팀 결정 확인'},rules:{enabled:true,text:'회의에서 제안 확인'},harness:{enabled:true,text:'단위 검사 실행'},plugins:{enabled:false,text:'공식 자료 읽기'}};
 await rejects(call(member,'mcp.teamSetup',{projectId,setup}),'PERMISSION_DENIED');
 await call(owner,'mcp.teamSetup',{projectId,setup});
 assert.deepEqual(JSON.parse((await request('get_team_setup')).result.content[0].text),setup);
 assert.match((await request('get_context')).result.content[0].text,/단위 검사 실행/);
 await rejects(call(member,'mcp.teamCatalog',{projectId,id:'inspector',enabled:true}),'PERMISSION_DENIED');
 await rejects(call(owner,'mcp.teamCatalog',{projectId,id:'unlisted',enabled:true}),'INVALID_ARGUMENT');
 const first=(await call(owner,'mcp.teamCatalog',{projectId,id:'inspector',enabled:true})).setupUpdate;
 assert.deepEqual(first.selected,['inspector']);
 await call(owner,'mcp.setupUpdate',{projectId});
 const manifest=JSON.parse((await request('get_setup_update')).result.content[0].text);
 assert.equal(manifest.version,first.version);assert.match(manifest.packages[0].url,/github.com\/modelcontextprotocol\/inspector\/tree\/[a-f0-9]{40}$/);
 assert.match(manifest.instructions.join(' '),/tmgo:team:start/);
 assert.equal((await request('complete_setup_update',{version:manifest.version,prepared_tools:['team-decisions',...manifest.packages.map(p=>p.id)]})).result.isError,undefined);
 assert.equal((await call(owner,'projects.get',{projectId})).opening.work.setupUpdate.applied,true);
 const changed=(await call(owner,'mcp.teamCatalog',{projectId,id:'pptx',enabled:true})).setupUpdate;
 assert.equal(changed.applied,false);assert.deepEqual(changed.changes.added,['pptx']);
 assert.ok((await request('complete_setup_update',{version:manifest.version})).result.isError);

 await rejects(call(member,'mcp.teamCatalog',{projectId,id:'paper-orchestra',enabled:true}),'PERMISSION_DENIED');
 await call(owner,'mcp.teamCatalog',{projectId,id:'paper-orchestra',enabled:true});
 await call(owner,'mcp.setupUpdate',{projectId});
 const paperSetup=JSON.parse((await request('get_setup_update')).result.content[0].text);
 const paper=paperSetup.packages.find(p=>p.id==='paper-orchestra');
 assert.match(paper.url,/google-research\/paper-orchestra\/tree\/[a-f0-9]{40}$/);
 assert.match(paper.setup.requirements.join(' '),/Python 3\.11.*Gemini.*pdflatex/);
 assert.ok(paperSetup.claude.other.includes('paper-orchestra'));
 assert.equal(paperSetup.claude.settings.enabledPlugins['paper-orchestra@tmgo'],undefined);
 assert.ok((await request('complete_setup_update',{version:paperSetup.version})).result.isError,'an older connector cannot mark a Python harness ready just by writing settings');
 assert.equal((await request('complete_setup_update',{version:paperSetup.version,prepared_tools:['team-decisions',...paperSetup.packages.map(p=>p.id)]})).result.isError,undefined);
 await call(owner,'mcp.teamCatalog',{projectId,id:'paper-orchestra',enabled:false});

 const {outline}=await call(owner,'project-data.save',{projectId,kind:'outline',expectedRevision:0,value:{sections:[{id:'section:'+randomUUID(),title:'첫 장',nodeIds:[]}]}});
 const draft={projectId,outline:'# 첫 장',revision:outline.revision};
 const connected=async()=> (await call(owner,'projects.get',{projectId})).opening.work.canSend;
 for(let i=0;i<20&&!(await connected());i++)await new Promise(r=>setTimeout(r,25));
 assert.ok(await connected());
 await rejects(call(owner,'decks.request',{...draft,revision:0}),'FAILED_PRECONDITION');
 const {token:chosenToken}=await call(owner,'mcp.mine',{op:'create',label:'Claude Code',write:true});
 assert.equal((await request('get_context',{},chosenToken)).result.isError,undefined);
 const recipientOf=async()=> (await call(owner,'projects.get',{projectId})).opening.work.tokens.find(t=>t.label==='Claude Code'&&t.lastUsedAt)?.id;
 for(let i=0;i<20&&!(await recipientOf());i++)await new Promise(r=>setTimeout(r,25));
 const recipient=await recipientOf();
 assert.ok(recipient);
 const chosen={...draft,recipient,model:'team-model',effort:'high'};
 const {id}=await call(owner,'decks.request',chosen);
 assert.equal((await call(owner,'decks.request',chosen)).id,id);
 const report=(await call(owner,'decks.request',{...draft,kind:'report'})).id;
 assert.notEqual(report,id);
 const waiting=JSON.parse((await request('list_deck_requests')).result.content[0].text);
 assert.equal(waiting.find(r=>r.id===id),undefined);
 const selectedRequests=JSON.parse((await request('list_deck_requests',{},chosenToken)).result.content[0].text);
 const {DOCUMENT_KIT}=await import('../functions/document-styles.mjs');
 assert.deepEqual(selectedRequests.find(r=>r.id===id),{id,title:'AI 발표 검증',outline:'# 첫 장',brief:{style:'project-presentation'},documentKit:DOCUMENT_KIT,execution:{model:'team-model',effort:'high'}});
 assert.equal(waiting.find(r=>r.id===report).kind,'report');
 const markdown=Buffer.from('# 발표 보고서').toString('base64');
 assert.ok((await request('submit_deck',{request:id,title:'잘못된 파일',type:'text/markdown',data:markdown},chosenToken)).result.isError);
 assert.equal((await request('submit_deck',{request:report,title:'시험 보고서',type:'text/markdown',data:markdown})).result.isError,undefined);
 const pdf=Buffer.from('%PDF-1.4\n%%EOF').toString('base64');
 const file={request:id,title:'시험 발표',type:'application/pdf',data:pdf};
 const {token:otherToken}=await call(member,'mcp.tokens',{projectId,op:'create',label:'다른 AI',write:true});
 assert.ok((await request('submit_deck',file,otherToken)).result.isError);
 assert.ok((await request('submit_deck',file)).result.isError);
 assert.equal((await request('submit_deck',file,chosenToken)).result.isError,undefined);
 assert.ok((await request('submit_deck',file,chosenToken)).result.isError);
 const read=(await call(owner,'projects.get',{projectId})).opening;
 assert.equal(read.work.deckRequest,null);assert.equal(read.work.reportRequest,null);assert.ok(Object.values(read.decks).some(d=>d.kind==='report'&&d.title==='시험 보고서'));assert.ok(Object.values(read.decks).some(d=>d.title==='시험 발표'));

 const archived=await call(member,'decks.list',{projectId});
 assert.deepEqual(Object.keys(archived.items).sort(),Object.keys(read.decks).sort());
 assert.equal(archived.next,null);
 const cancel=await call(owner,'decks.request',draft);
 await rejects(call(member,'decks.cancel',{projectId,request:cancel.id}),'NOT_FOUND');
 await call(owner,'decks.cancel',{projectId,request:cancel.id});
 assert.deepEqual(JSON.parse((await request('list_deck_requests',{},chosenToken)).result.content[0].text),[]);

 const require=createRequire(new URL('../functions/package.json',import.meta.url));
 const {markdownToHwpx}=await import(require.resolve('kordoc'));
 const template=Buffer.from(await markdownToHwpx('# 한글 제출 양식\n\n팀 프로젝트 개요와 검증 결과'));
 const admin=require('firebase-admin/app'),{getStorage}=require('firebase-admin/storage');
 const storage=admin.initializeApp({projectId:project,storageBucket:project+'.appspot.com'},'deck-brief-tests');
 try{
  const templatePath=`projects/${projectId}/files/${owner.uid}/양식.hwpx`;
  await getStorage(storage).bucket().file(templatePath).save(template,{contentType:'application/hwp+zip'});
  const scan=async who=>{
   const res=await fetch(callable.replace(/workspace$/,'templates'),{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${who.token}`},
    body:JSON.stringify({data:{action:'templates.read',input:{projectId,path:templatePath},expectedUid:who.uid}})});
   return res.json();
  };
  const parsed=(await scan(owner)).result;assert.match(parsed?.markdown||'',/팀 프로젝트 개요와 검증 결과/);
  assert.equal((await scan(await savedUser('deckoutsider'))).error.status,'PERMISSION_DENIED');
  const {deckBrief}=await call(owner,'decks.brief',{projectId,kind:'report',revision:0,brief:{format:'hwpx',audience:'팀원',
    template:{path:templatePath,name:'양식.hwpx',size:template.length}}});
  await rejects(call(member,'decks.brief',{projectId,kind:'ppt',revision:0,brief:{format:'pptx'}}),'FAILED_PRECONDITION');
  const brief=(await call(member,'decks.brief',{projectId,kind:'ppt',revision:deckBrief.revision,brief:{
    format:'pptx',minutes:12,slides:{min:3,max:5},notes:true,references:[{url:'https://example.org/design'}]
  }})).deckBrief;
  await rejects(call(owner,'decks.request',{...draft,kind:'report',briefRevision:0}),'FAILED_PRECONDITION');
  const nextReport=(await call(owner,'decks.request',{...draft,kind:'report',briefRevision:brief.revision})).id;
  const nextPpt=(await call(owner,'decks.request',{...draft,kind:'ppt',briefRevision:brief.revision})).id;
  await call(member,'decks.brief',{projectId,kind:'report',revision:brief.revision,brief:{format:'docx'}});
  const pending=JSON.parse((await request('list_deck_requests')).result.content[0].text),h=pending.find(r=>r.id===nextReport),ppt=pending.find(r=>r.id===nextPpt);
  assert.equal(h.brief.format,'hwpx','the pending request retains its selected format');
  assert.match(h.brief.template.markdown,/개요와 검증 결과/);
  assert.equal(ppt.brief.minutes,12);assert.equal(ppt.brief.notes,true);assert.equal(ppt.brief.references[0].url,'https://example.org/design');
  const link=new URL(h.files[0].url);
  const download=()=>fetch(callable.replace(/workspace$/,'mcp')+link.pathname.slice('/mcp'.length));
  const response=await download();assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),template);
  await call(owner,'mcp.access',{projectId,enabled:false});assert.equal((await download()).status,404);
  await call(owner,'mcp.access',{projectId,enabled:true});await call(owner,'projects.get',{projectId});
  assert.match((await request('submit_deck',{request:nextReport,title:'다른 형식',type:'text/markdown',data:markdown})).result.content[0].text,/HWPX/);
  assert.ok((await request('submit_deck',{request:nextReport,title:'깨진 한글 파일',type:'application/hwp+zip',data:markdown})).result.isError);
  assert.equal((await request('submit_deck',{request:nextReport,title:'한글 최종 보고서',type:'application/hwp+zip',data:template.toString('base64')})).result.isError,undefined);
  const JSZip=require('jszip'),zip=new JSZip();
  zip.file('ppt/presentation.xml','<p:presentation/>').file('ppt/slides/slide1.xml','<p:sld/>').file('ppt/slides/slide2.xml','<p:sld/>');
  const type='application/vnd.openxmlformats-officedocument.presentationml.presentation',data=await zip.generateAsync({type:'base64'});
  assert.match((await request('submit_deck',{request:nextPpt,title:'PPT 장 수 검증',type,data})).result.content[0].text,/3~5장.*2장/);
  const final=(await call(owner,'projects.get',{projectId})).opening;
  assert.equal(final.work.deckRequest,null);assert.equal(final.work.reportRequest,null);
  assert.match(final.deckFiles[templatePath].markdown,/검증 결과/);
  assert.equal(Object.values(final.decks).find(d=>d.title==='한글 최종 보고서').file.type,'application/hwp+zip');
  const returned=Object.values(final.decks).find(d=>d.title==='PPT 장 수 검증');assert.equal(returned.slideCount,2);assert.deepEqual(returned.asked,{min:3,max:5});
 }finally{await admin.deleteApp(storage);}

});

test('project members review shared validity judgments with revisions and MCP reads the resulting status',async()=>{
 const owner=await savedUser('validityowner'),member=await savedUser('validitymember'),other=await savedUser('validityoutsider');
 const {project:{id:projectId}}=await call(owner,'projects.create',{name:'타당성 표',projectType:'problem-solving',requestId:randomUUID()});
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});
 const first=await call(owner,'map.decide',{projectId,expectedRevision:0,topicId:'main:problem-definition',text:'점심 주문을 기다리는 시간이 길다'});
 const input={projectId,nodeId:first.nodeId,expectedRevision:first.map.revision,expectedMeetingRevision:0,status:'pending'};
 await rejects(call(other,'map.judgment',input),'PERMISSION_DENIED');
 await rejects(call(member,'map.judgment',{...input,status:['confirmed']}),'INVALID_ARGUMENT');
 const {token}=await call(member,'mcp.tokens',{projectId,op:'create',label:'판단 확인',write:false});
 const rpc=async(name,args={})=>{
   const url=`http://127.0.0.1:5001/${project}/asia-northeast3/mcp`;
   const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
   return (await response.json()).result.content[0].text;
 };
 assert.match(await rpc('get_context'),/현재|지금 유효한 결정/);
 let {map}=await call(member,'map.judgment',input);
 assert.equal(map.judgments[first.nodeId].by,member.uid);
 assert.match(await rpc('get_context'),/검토할 결정[^]*점심 주문을 기다리는 시간이 길다/);
 await rejects(call(owner,'map.judgment',{...input,status:'excluded'}),'FAILED_PRECONDITION');
 ({map}=await call(member,'map.judgment',{...input,expectedRevision:map.revision,status:'excluded'}));
 const read=(await call(owner,'projects.get',{projectId})).opening;
 assert.equal(read.map.nodes[first.nodeId].content,'점심 주문을 기다리는 시간이 길다');
 assert.equal(read.map.log.at(-1).type,'node.judgment');
 assert.match(await rpc('get_context'),/버리거나 대안으로 둔 것[^]*점심 주문을 기다리는 시간이 길다/);
 ({map}=await call(member,'map.judgment',{...input,expectedRevision:map.revision,status:'confirmed'}));
 assert.equal(map.judgments[first.nodeId].status,'confirmed');
 assert.doesNotMatch(await rpc('get_context'),/검토할 결정|버리거나 대안으로 둔 것/);
});

test('members directly add judgments, edit titled table materials and link them with revision and access checks',async()=>{
 const owner=await savedUser('inlineowner'),member=await savedUser('inlinemember'),outsider=await savedUser('inlineoutsider');
 const projectId=(await call(owner,'projects.create',{name:'직접 편집 검증',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 const invite=await call(owner,'invites.create',{projectId});await call(member,'invites.accept',{code:invite.code});
 let v=await call(member,'projects.get',{projectId});
 const input={projectId,expectedRevision:v.opening.map.revision,expectedMeetingRevision:0,mode:'root',role:'verification',texts:['실제 표본으로 결과를 비교한다']};
 await rejects(call(outsider,'map.add',input),'PERMISSION_DENIED');
 const added=await call(member,'map.add',input),nodeId=Object.keys(added.map.nodes)[0];assert(nodeId);
 await rejects(call(member,'map.add',{...input,expectedRevision:added.map.revision,role:'unknown'}),'INVALID_ARGUMENT');
 const material={title:'성능 비교',text:'| 항목 | 값 |\n| --- | --- |\n| F1 | **95%** |',blocks:[]};
 const saved=await call(member,'sources.save',{projectId,expectedRevision:0,material}),source=saved.resources.find(s=>s.id===saved.sourceId);assert.equal(source.material.title,material.title);assert.equal(source.material.text,material.text);
 await rejects(call(member,'sources.save',{projectId,sourceId:source.id,expectedRevision:0,material}),'FAILED_PRECONDITION');
 await rejects(call(outsider,'sources.save',{projectId,sourceId:source.id,expectedRevision:1,material}),'PERMISSION_DENIED');
 await rejects(call(member,'sources.save',{projectId,sourceId:source.id,expectedRevision:1,material:{...material,title:'x'.repeat(161)}}),'INVALID_ARGUMENT');
 const legacy=await call(member,'sources.save',{projectId,sourceId:source.id,expectedRevision:1,material:{text:material.text,blocks:[]}});assert.equal(legacy.resources.find(s=>s.id===source.id).material.title,'성능 비교');
 v=await call(member,'projects.get',{projectId});const attached=await call(member,'sources.attach',{projectId,nodeId,sourceId:source.id,sourceRevision:2,expectedRevision:v.opening.map.revision});
 assert(attached.resources.find(s=>s.id===source.id).uses.some(u=>u.nodeId===nodeId));
});

test('meeting documents are member-only, merge separate edits, protect removal and keep source snapshots',async()=>{
 const owner=await savedUser('docowner'),member=await savedUser('docmember'),outsider=await savedUser('docoutsider');
 const projectId=(await call(owner,'projects.create',{name:'문서별 회의',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId})).code});
 const m=(await call(owner,'discussions.start',{projectId,expectedRevision:0,mapRevision:0,question:'함께 문서를 고칩니다',method:'explore'})).meeting;
 const add={projectId,meetingId:m.id,op:'add',documentId:'second',title:'두 번째 문서',text:'두 번째 원문',source:'file'};
 await rejects(call(outsider,'meetings.document',add),'PERMISSION_DENIED');await rejects(call(null,'meetings.document',add),'UNAUTHENTICATED');
 await call(owner,'meetings.document',add);
 await Promise.all([call(owner,'meetings.document',{projectId,meetingId:m.id,op:'edit',documentId:'main',documentRevision:0,base:'',text:'첫 번째 원문'}),call(member,'meetings.document',{projectId,meetingId:m.id,op:'edit',documentId:'second',documentRevision:1,base:'두 번째 원문',text:'두 번째 원문 수정'})]);
 let n=(await call(owner,'projects.get',{projectId})).opening.meetingNotes;assert.equal(n.documents[0].text,'첫 번째 원문');assert.equal(n.documents[1].text,'두 번째 원문 수정');
 await rejects(call(owner,'meetings.document',{projectId,meetingId:m.id,op:'remove',documentId:'second',documentRevision:1}),'FAILED_PRECONDITION');
 await call(member,'meetings.document',{projectId,meetingId:m.id,op:'remove',documentId:'second',documentRevision:2});
 n=(await call(owner,'projects.get',{projectId})).opening.meetingNotes;assert.equal(n.documents.length,1);assert.equal(n.removedDocuments[0].text,'두 번째 원문 수정');
 await rejects(call(owner,'meetings.notes',{projectId,meetingId:m.id,expectedRevision:n.revision,base:n.text,text:'이전 클라이언트의 덮어쓰기'}),'FAILED_PRECONDITION');
 await rejects(call(outsider,'discussions.ai',{projectId,meetingId:m.id}),'PERMISSION_DENIED');await rejects(call(owner,'discussions.ai',{projectId,meetingId:m.id}),'FAILED_PRECONDITION');
 const done=await call(owner,'discussions.finish',{projectId,meetingId:m.id,expectedRevision:m.revision,mapRevision:0,notesRevision:n.revision});assert.equal(done.meeting.documents[0].text,'첫 번째 원문');assert.equal(done.meeting.removedDocuments[0].text,'두 번째 원문 수정');
});

test('PDF and DOCX meeting imports preserve full text and originals behind membership and meeting checks',async()=>{
 const owner=await savedUser('binarynotes'),outsider=await savedUser('binaryoutsider');
 const projectId=(await call(owner,'projects.create',{name:'회의록 파일 가져오기',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 const m=(await call(owner,'discussions.start',{projectId,expectedRevision:0,mapRevision:0,question:'파일로 회의록 가져오기',method:'explore'})).meeting;
 const require=createRequire(new URL('../functions/package.json',import.meta.url)),admin=require('firebase-admin/app'),{getStorage}=require('firebase-admin/storage');
 const app=admin.initializeApp({projectId:project,storageBucket:project+'.appspot.com'},'meeting-file-'+randomUUID());
 const {readFile}=await import('node:fs/promises');
 const read=async(who,input)=>{const res=await fetch(callable.replace(/workspace$/,'templates'),{method:'POST',headers:{'content-type':'application/json',...(who?{authorization:`Bearer ${who.token}`}:{})},body:JSON.stringify({data:{action:'templates.meeting',input,expectedUid:who?.uid}})});return res.json();};
 try{
  for(const ext of ['pdf','docx']){
   const path=`projects/${projectId}/files/${owner.uid}/meeting.${ext}`;
   await getStorage(app).bucket().file(path).save(await readFile(new URL(`./fixtures/meeting-import.${ext}`,import.meta.url)));
   const input={projectId,meetingId:m.id,path,name:`회의록.${ext}`};
   assert.equal((await read(null,input)).error.status,'UNAUTHENTICATED');assert.equal((await read(outsider,input)).error.status,'PERMISSION_DENIED');
   const response=await read(owner,input);assert.equal(response.error,undefined,JSON.stringify(response));const parsed=response.result;
   assert.match(parsed.markdown,/일정표는 주간 보기로 표시한다/);if(ext==='docx')assert.match(parsed.markdown,/\| 항목 \| 결정 \|/);
   assert.equal(parsed.sourceFile.path,path);
   await call(owner,'meetings.document',{projectId,meetingId:m.id,op:'add',documentId:ext,title:`회의록 ${ext}`,text:parsed.markdown,source:'file',sourceFile:parsed.sourceFile});
   assert.deepEqual((await read(owner,input)).result,parsed,'repeated imports use the checked result');
  }
  const notes=(await call(owner,'projects.get',{projectId})).opening.meetingNotes;
  const done=(await call(owner,'discussions.finish',{projectId,meetingId:m.id,expectedRevision:m.revision,mapRevision:0,notesRevision:notes.revision})).meeting;
  assert.equal(done.documents.filter(d=>d.sourceFile).length,2);assert.match(done.document,/주간 보기/);
  const stale=await read(owner,{projectId,meetingId:m.id,path:`projects/${projectId}/files/${owner.uid}/meeting.pdf`});assert.equal(stale.error.status,'FAILED_PRECONDITION');
 }finally{await admin.deleteApp(app);}
});
