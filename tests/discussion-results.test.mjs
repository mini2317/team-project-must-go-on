import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discussionAction} from '../functions/discussions.mjs';
import {projectGraph,mapState} from '../functions/workspace-common.mjs';
import {checkedSuggestions} from '../functions/discussion-extraction.mjs';
import {historyGraph,meetingMarkdown,renderHistory,mapLogGroups} from '../public/history.mjs';
const id='c'.repeat(32);
function fixture(){let p={ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapRevision:1,mapNodes:{'node:p':{role:'problem',content:'비용이 많이 든다',from:[],to:[]},'node:s':{role:'solution',content:'기존 API를 사용한다',from:['node:p'],to:[]}}};const ref={get:async()=>({data:()=>structuredClone(p)})},db={doc:()=>ref,runTransaction:async fn=>fn({get:ref=>ref.get(),update:(_ref,value)=>{p={...p,...structuredClone(value)};}})};return {read:()=>structuredClone(p),call:(action,input,uid='owner')=>discussionAction(action,{projectId:id,...input},{db,uid}),notes:text=>{p.meetingNotes={meetingId:p.openingMeeting.id,revision:(p.meetingNotes?.revision||0)+1,text};},edit:text=>{p.mapRevision++;p.mapEdits={'node:s':{content:text}};}};}
const start=f=>f.call('discussions.start',{expectedRevision:0,mapRevision:1,question:'어떤 방식으로 구현할까요?',targetId:'node:s',method:'compare'});
const add=(id,kind,text,targetId=null,role='feature',quote='')=>({id,kind,text,targetId,role,quote});
test('a free collaboration needs no fixed output, keeps drafts off the map, and commits only its explicit relationships',async()=>{
 const f=fixture();let {meeting:m}=await start(f);f.notes('B를 비교하고 성능을 확인하자.');
 assert.equal(Object.keys(m.results).length,0);assert.equal(projectGraph(f.read()).nodes.length,2);
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('a','add','B API','node:s')} ,'member')).meeting;
 const nodeId=m.results.a.nodeId;assert.equal(projectGraph(f.read()).nodes.length,2);
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('q','question','B의 성능을 확인하자',nodeId)})).meeting;
 const before=structuredClone(f.read());assert.deepEqual(f.read(),before);
 const result=await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:1});assert.equal(result.meeting.phase,'completed');assert.equal(result.map.revision,2);
 const html=renderHistory({history:[result.meeting],members:[],t:x=>x,esc:String,icon:()=>'',dateLabel:()=>'',timeLabel:()=>''});assert.doesNotMatch(html,/아직 판단하지 않음/);assert.deepEqual(mapLogGroups([{type:'discussion.finish',meetingId:result.meeting.id,at:result.meeting.completedAt}], [result.meeting]),[]);
 const g=projectGraph(f.read());assert.ok(g.edges.some(e=>e.from==='node:s'&&e.to===nodeId));assert.ok(!g.edges.some(e=>e.from==='node:p'&&e.to===nodeId));assert.ok(g.nodes.some(n=>n.kind==='memo'&&n.content.includes('성능')));
 assert.equal(Object.values(result.map.questions)[0].status,'open');const frozen=historyGraph(result.meeting);f.edit('나중에 고친 API');assert.deepEqual(historyGraph(result.meeting),frozen);assert.match(meetingMarkdown(result.meeting,[result.meeting],{t:x=>x}),/다음에 확인할 질문/);
 const retry=await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:1});assert.equal(retry.meeting.id,m.id);assert.equal(Object.keys(f.read().openingMeetings).length,1);
});
test('no conclusion can finish, a scope change can replace an existing judgment, and stale targets never overwrite the map',async()=>{
 const f=fixture();let {meeting:m}=await start(f);const finished=await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:0});assert.equal(finished.map.revision,1);assert.equal(projectGraph(f.read()).nodes.length,2);
 m=(await f.call('discussions.start',{expectedRevision:finished.meeting.revision,mapRevision:1,question:'범위를 줄일까요?',targetId:'node:s',method:'revisit'})).meeting;
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('edit','update','이번에는 파일 하나만 처리한다','node:s')})).meeting;f.edit('다른 팀원이 바꾼 내용');
 await assert.rejects(f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:2,notesRevision:0}),/판단이 바뀌었어요/);assert.equal(projectGraph(f.read()).nodes.find(n=>n.id==='node:s').content,'다른 팀원이 바꾼 내용');
});
test('results enforce membership, versions, quotes and distinct updates to the same node',async()=>{
 const f=fixture();await assert.rejects(start({...f,call:(a,x)=>f.call(a,x,'outsider')}),/팀원/);let {meeting:m}=await start(f);
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('__proto__','add','x')}),/결과를 확인/);
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:0,result:add('bad','add','x')}),/바뀌었어요/);
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('bad','add','x',null,'technology','없는 출처')}),/출처 문서/);
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('e1','update','작게 만든다','node:s')})).meeting;
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('e2','update','다르게 만든다','node:s')})).meeting;
 await assert.rejects(f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:0}),/수정안은 하나/);
});
test('model suggestions are only grounded excerpts with valid references and may contain no results',()=>{
 const context={text:'A는 유지하고 B 성능을 확인하자',nodes:[{id:'node:a',role:'solution'}]};assert.deepEqual(checkedSuggestions([],context),[]);
 assert.equal(checkedSuggestions([{kind:'question',role:null,targetId:'node:a',text:'B 성능을 확인하자'}],context)[0].quote,'B 성능을 확인하자');
 for(const r of [{kind:'add',role:'technology',targetId:null,text:'B를 확정했다'},{kind:'question',role:null,targetId:'outsider',text:'B 성능을 확인하자'}])assert.deepEqual(checkedSuggestions([r],context),[]);
});

test('a member selects an existing reason, keeps its snapshot through later source edits, and may remove it without making reasons required',async()=>{
 const f=fixture();let {meeting:m}=await start(f);f.notes('남은 시간이 짧다.\n\n다음에는 성능을 확인한다.');
 const result={...add('r','update','기본 API만 연결한다','node:s'),reason:{key:'notes:0',text:'남은 시간이 짧다.'}};
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result},'member')).meeting;
 const reason=structuredClone(m.results.r.reason);assert.equal(reason.source.kind,'notes');assert.equal(reason.source.revision,1);assert.equal(projectGraph(f.read()).nodes.find(n=>n.id==='node:s').content,'기존 API를 사용한다');
 f.notes('공동 문서를 나중에 고쳤다.');
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{...result,text:'기본 API 하나만 연결한다'}},'member')).meeting;assert.deepEqual(m.results.r.reason,reason,'the confirmed snapshot is not silently replaced by current text');
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('r','update','기본 API 하나만 연결한다','node:s')},'member')).meeting;assert.deepEqual(m.results.r.reason,reason,'older clients do not erase the reason');
 const done=await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:2});
 assert.deepEqual(projectGraph(f.read()).nodes.find(n=>n.id==='node:s').source.reason,reason);assert.match(meetingMarkdown(done.meeting,[],{t:x=>x}),/남은 시간이 짧다/);
 const old=structuredClone(done.meeting);m=(await f.call('discussions.start',{expectedRevision:done.meeting.revision,mapRevision:2,question:'다시 확인할까요?',method:'revisit'})).meeting;
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{...add('new','question','다른 방법도 가능한가?','node:s'),reason:{key:null,text:'성능은 아직 비교하지 않았다.'}}})).meeting;
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{...add('new','question','다른 방법도 가능한가?','node:s'),reason:null}})).meeting;assert.equal(m.results.new.reason,undefined);assert.deepEqual(f.read().openingMeetings[old.id],old);
});

test('reason sources are resolved in the member’s current project, reject forged/stale text and retain explicit unknowns',async()=>{
 const f=fixture();let {meeting:m}=await start(f);f.notes('이번 주에는 작은 범위로 만든다.');
 const send=reason=>f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{...add('r','add','API 하나를 쓴다','node:s'),reason}});
 for(const reason of [{key:'notes:0',text:'조작한 이유'},{key:'node:other-project-node',text:'비공개 정보'},{key:'notes:100',text:'없는 문서'},{key:null,text:' '},{key:null,text:'a'.repeat(4001)},{key:{},text:'x'},{key:null,text:'x',source:{kind:'notes'}}])await assert.rejects(send(reason));
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{...add('r','add','x','node:s'),reason:{key:'notes:0',text:'이번 주에는 작은 범위로 만든다.'}}},'outsider'),/팀원/);
 m=(await send({key:'notes:0',text:'이번 주에는 작은 범위로 만든다.'})).meeting;
 assert.equal(m.results.r.reason.text,'이번 주에는 작은 범위로 만든다.');assert.equal(m.results.r.quote,'','a reason is not automatically the source of the result text');
});

// 회의 마무리 판단 카드 (2026-11-28): 이유 추출, 시스템의 처음 판정, 팀원 AI 판단을 회의에서 정하기.
import {verdictTask,pickVerdicts} from '../functions/discussion-verdicts.mjs';
test('an extracted reason is kept only when copied from the document',()=>{
 const context={text:'API를 쓰자. 비용이 적게 들기 때문이다.',nodes:[]};
 const [kept]=checkedSuggestions([{kind:'add',role:'technology',targetId:null,text:'API를 쓰자',reason:'비용이 적게 들기 때문이다'}],context);assert.equal(kept.reason,'비용이 적게 들기 때문이다');
 const [made]=checkedSuggestions([{kind:'add',role:'technology',targetId:null,text:'API를 쓰자',reason:'더 싸다'}],context);assert.equal(made.reason,null);
});
test('the system picks 채택, 수정 or 제외 from the document and leaves untouched AI judgments alone',()=>{
 const candidates=[{kind:'add',role:'technology',text:'A'},{kind:'add',role:'feature',targetId:'node:s',text:'B'},{kind:'add',role:'feature',text:'C'},{kind:'update',targetId:'node:s',text:'D'}];
 const personal=[{id:'node:x',role:'feature',content:'X'},{id:'node:y',role:'feature',content:'Y'}];
 const task=verdictTask({notes:'회의 문서',candidates,personal,nodes:[{id:'node:s',role:'solution',content:'기존 API'}]});
 assert.ok(task.questions['c1:replace']&&!task.questions['c0:replace']);assert.ok(task.nodes.every(n=>n.content.length<=800));
 const picked=pickVerdicts({'c0:adopt':0.9,'c1:replace':0.8,'c1:adopt':0.3,'c2:drop':0.9,'c2:adopt':0.2,'p0:seen':0.9,'p0:drop':0.8,'p1:seen':0.1,'p1:adopt':0.9},{candidates,personal});
 assert.deepEqual(picked.candidates,['add','update','drop','update']);assert.deepEqual(picked.personal,{'node:x':'excluded','node:y':null});
});
function aiFixture(deps){let p={ownerId:'owner',memberIds:['owner'],projectType:'problem-solving',mapRevision:1,mapNodes:{'node:p':{role:'problem',content:'잠을 잘 잤는지 모른다',from:[],to:[]},'node:ai':{role:'feature',content:'아침마다 기분을 적는다',from:['node:p'],to:[],personal:true}}};const ref={get:async()=>({data:()=>structuredClone(p)})},db={doc:()=>ref,runTransaction:async fn=>fn({get:ref=>ref.get(),update:(_ref,value)=>{p={...p,...structuredClone(value)};}})};
 return {read:()=>structuredClone(p),call:(action,input)=>discussionAction(action,{projectId:id,...input},{db,uid:'owner',...deps}),notes:text=>{p.meetingNotes={meetingId:p.openingMeeting.id,revision:(p.meetingNotes?.revision||0)+1,text};}};}
test('finding judgments returns the system default and AI judgments; finishing applies what the meeting chose',async()=>{
 let seen=null;const f=aiFixture({suggest:async()=>[{kind:'add',role:'technology',targetId:null,text:'마이크로 소음을 잰다',quote:'마이크로 소음을 잰다',reason:null}],verdicts:async task=>{seen=task;return {candidates:['drop'],personal:{'node:ai':'confirmed'}};}});
 let {meeting:m}=await f.call('discussions.start',{expectedRevision:0,mapRevision:1,question:'무엇을 만들까?',method:'explore'});f.notes('마이크로 소음을 잰다. 아침 기분 체크는 하기로 했다.');
 const v=await f.call('discussions.suggest',{meetingId:m.id});assert.equal(v.suggestions[0].verdict,'drop');assert.deepEqual(v.personal,{'node:ai':'confirmed'});assert.equal(v.judged,true);assert.equal(seen.personal[0].id,'node:ai');
 await assert.rejects(f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:1,judgments:{'node:p':'excluded'}}),/팀원 AI 판단이 바뀌었어요/);
 const done=await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:1,judgments:{'node:ai':'confirmed'}});
 assert.equal(done.map.revision,2);const p=f.read();assert.equal(p.mapJudgments['node:ai'].status,'confirmed');assert.equal(projectGraph(p).nodes.find(n=>n.id==='node:ai').personal,false);
});
test('without the system, finding judgments still works with the extraction default',async()=>{
 const f=aiFixture({suggest:async()=>[{kind:'add',role:'technology',targetId:null,text:'마이크',quote:'마이크',reason:null}],verdicts:async()=>{throw Error('down');}});
 const {meeting:m}=await f.call('discussions.start',{expectedRevision:0,mapRevision:1,question:'무엇을 만들까?',method:'explore'});f.notes('마이크');
 const v=await f.call('discussions.suggest',{meetingId:m.id});assert.equal(v.suggestions[0].verdict,'add');assert.equal(v.judged,false);assert.deepEqual(v.personal,{'node:ai':null});
});
