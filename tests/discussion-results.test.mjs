import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discussionAction} from '../functions/discussions.mjs';
import {projectGraph,mapState} from '../functions/workspace-common.mjs';
import {checkedSuggestions} from '../functions/discussion-extraction.mjs';
import {historyGraph,meetingMarkdown,renderHistory,mapLogGroups,decisionSnapshot} from '../public/history.mjs';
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
 const html=renderHistory({history:[result.meeting],members:[],t:x=>x,esc:String,icon:()=>'',dateLabel:()=>'',timeLabel:()=>''});assert.doesNotMatch(html,/아직 결정하지 않음/);assert.deepEqual(mapLogGroups([{type:'discussion.finish',meetingId:result.meeting.id,at:result.meeting.completedAt}], [result.meeting]),[]);
 const g=projectGraph(f.read());assert.ok(g.edges.some(e=>e.from==='node:s'&&e.to===nodeId));assert.ok(!g.edges.some(e=>e.from==='node:p'&&e.to===nodeId));assert.ok(g.nodes.some(n=>n.kind==='memo'&&n.content.includes('성능')));
 assert.equal(Object.values(result.map.questions)[0].status,'open');const frozen=historyGraph(result.meeting);f.edit('나중에 고친 API');assert.deepEqual(historyGraph(result.meeting),frozen);assert.match(meetingMarkdown(result.meeting,[result.meeting],{t:x=>x}),/다음에 확인할 질문/);
 const retry=await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:1});assert.equal(retry.meeting.id,m.id);assert.equal(Object.keys(f.read().openingMeetings).length,1);
});
test('no conclusion can finish, a scope change can replace an existing judgment, and stale targets never overwrite the map',async()=>{
 const f=fixture();let {meeting:m}=await start(f);const finished=await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:0});assert.equal(finished.map.revision,1);assert.equal(projectGraph(f.read()).nodes.length,2);
 m=(await f.call('discussions.start',{expectedRevision:finished.meeting.revision,mapRevision:1,question:'범위를 줄일까요?',targetId:'node:s',method:'revisit'})).meeting;
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('edit','update','이번에는 파일 하나만 처리한다','node:s')})).meeting;f.edit('다른 팀원이 바꾼 내용');
 await assert.rejects(f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:2,notesRevision:0}),/결정이 바뀌었어요/);assert.equal(projectGraph(f.read()).nodes.find(n=>n.id==='node:s').content,'다른 팀원이 바꾼 내용');
});
test('results enforce membership, versions, quotes and distinct updates to the same node',async()=>{
 const f=fixture();await assert.rejects(start({...f,call:(a,x)=>f.call(a,x,'outsider')}),/팀원/);let {meeting:m}=await start(f);
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('__proto__','add','x')}),/결과를 확인/);
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:0,removeId:'bad'}),/먼저 고쳤어요/);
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
test('the system picks the idea map states from the document and leaves untouched AI judgments alone',()=>{
 const candidates=[{kind:'add',role:'technology',text:'A'},{kind:'add',role:'feature',targetId:'node:s',text:'B'},{kind:'add',role:'feature',text:'C'},{kind:'add',role:'feature',text:'D'}];
 const personal=[{id:'node:x',role:'feature',content:'X'},{id:'node:y',role:'feature',content:'Y'}];
 const task=verdictTask({notes:'회의 문서',candidates,personal,nodes:[{id:'node:s',role:'solution',content:'기존 API'}]});
 assert.ok(task.questions['c1:replace']&&!task.questions['c0:replace']);assert.ok(task.nodes.every(n=>n.content.length<=800));
 const picked=pickVerdicts({'c0:adopt':0.9,'c1:replace':0.8,'c1:adopt':0.3,'c2:drop':0.9,'c2:adopt':0.2,'p0:seen':0.9,'p0:drop':0.8,'p1:seen':0.1,'p1:adopt':0.9},{candidates,personal});
 assert.deepEqual(picked.candidates,[{status:'confirmed',kind:'add'},{status:'confirmed',kind:'update'},{status:'excluded',kind:'add'},{status:'pending',kind:'add'}]);
 assert.deepEqual(picked.personal,{'node:x':'excluded','node:y':null});
});
function aiFixture(deps){let p={ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapRevision:1,mapNodes:{'node:p':{role:'problem',content:'잠을 잘 잤는지 모른다',from:[],to:[]},'node:s':{role:'solution',content:'소음을 재서 수면을 판별한다',from:['node:p'],to:[]},'node:ai':{role:'feature',content:'아침마다 기분을 적는다',from:['node:s'],to:[],personal:true}}};const ref={get:async()=>({data:()=>structuredClone(p)})},db={doc:()=>ref,runTransaction:async fn=>fn({get:ref=>ref.get(),update:(_ref,value)=>{p={...p,...structuredClone(value)};}})};
 return {read:()=>structuredClone(p),call:(action,input,uid='owner')=>discussionAction(action,{projectId:id,...input},{db,uid,...deps}),notes:text=>{p.meetingNotes={meetingId:p.openingMeeting.id,revision:(p.meetingNotes?.revision||0)+1,text};}};}
test('reading the document writes shared blocks with their states once per revision, and the meeting settles AI judgments',async()=>{
 let calls=0;const f=aiFixture({suggest:async()=>{calls++;return [{kind:'add',role:'technology',targetId:null,text:'마이크로 소음을 잰다',quote:'마이크로 소음을 잰다',reason:'워치가 없기 때문이다'},{kind:'add',role:'feature',targetId:null,text:'워치 연동',quote:'워치 연동',reason:null},{kind:'add',role:'feature',targetId:null,text:'알람',quote:'알람',reason:null}];},verdicts:async()=>({candidates:[{status:'confirmed',kind:'add'},{status:'excluded',kind:'add'},{status:'pending',kind:'add'}],personal:{'node:ai':'confirmed'}})});
 let {meeting:m}=await f.call('discussions.start',{expectedRevision:0,mapRevision:1,question:'무엇을 만들까?',method:'explore'});f.notes('마이크로 소음을 잰다. 워치가 없기 때문이다. 워치 연동은 안 한다. 알람');
 m=(await f.call('discussions.suggest',{meetingId:m.id})).meeting;const rs=Object.values(m.results);
 assert.deepEqual(rs.map(r=>r.status),['confirmed','excluded','pending']);assert.equal(rs[0].reason.text,'워치가 없기 때문이다');
 assert.ok(rs.every(r=>r.targetId==='node:s'),'a single 해결법 is taken for implementation judgments');assert.equal(m.judgments['node:ai'].status,'confirmed');
 const again=(await f.call('discussions.suggest',{meetingId:m.id},'member')).meeting;assert.equal(calls,1);assert.equal(again.revision,m.revision);
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{id:rs[2].id,kind:rs[2].kind,role:rs[2].role,text:rs[2].text,targetId:rs[2].targetId,quote:rs[2].quote,status:'pending',reason:null}},'member')).meeting;
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,judgment:{nodeId:'node:p',status:'excluded'}}),/팀원 AI 결정이 바뀌었어요/);
 const done=await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:1});
 const p=f.read(),g=projectGraph(p);assert.equal(done.map.revision,2);
 assert.ok(g.nodes.some(n=>n.content==='마이크로 소음을 잰다'));assert.ok(!g.nodes.some(n=>n.content==='워치 연동'),'제외 never reaches the map');
 const pending=g.nodes.find(n=>n.content==='알람');assert.equal(p.mapJudgments[pending.id].status,'pending');
 assert.equal(p.mapJudgments['node:ai'].status,'confirmed');assert.equal(g.nodes.find(n=>n.id==='node:ai').personal,false);
});
test('an implementation judgment needs its 해결법 before the meeting ends, and the system can be down',async()=>{
 const f=aiFixture({suggest:async()=>[{kind:'add',role:'technology',targetId:null,text:'마이크',quote:'마이크',reason:null}],verdicts:async()=>{throw Error('down');}});
 f.read();let {meeting:m}=await f.call('discussions.start',{expectedRevision:0,mapRevision:1,question:'무엇을 만들까?',method:'explore'});f.notes('마이크');
 m=(await f.call('discussions.suggest',{meetingId:m.id})).meeting;assert.equal(Object.values(m.results)[0].status,'pending');
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{id:'mine',kind:'add',role:'feature',text:'기록 화면',targetId:null,quote:''}})).meeting;
 await assert.rejects(f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:1}),/연결할 결정/);
});
test('a 기능 can hang under the 해결법 decided in the same meeting, and not under an excluded one',async()=>{
 const f=aiFixture({});let {meeting:m}=await f.call('discussions.start',{expectedRevision:0,mapRevision:1,question:'무엇을 만들까?',method:'explore'});f.notes('x');
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{id:'sol',kind:'add',role:'solution',text:'마이크로 잰다',targetId:'node:p',quote:''}})).meeting;
 const sol=m.results.sol.nodeId;
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{id:'feat',kind:'add',role:'feature',text:'기록 화면',targetId:sol,quote:''}})).meeting;
 assert.equal(m.results.feat.targetId,sol);
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{id:'sol',kind:'add',role:'solution',text:'마이크로 잰다',targetId:'node:p',quote:'',status:'excluded'}})).meeting;
 await assert.rejects(f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:1}),/제외했어요/);
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{id:'sol',kind:'add',role:'solution',text:'마이크로 잰다',targetId:'node:p',quote:'',status:'confirmed'}})).meeting;
 await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:1});
 const g=projectGraph(f.read()),feat=g.nodes.find(n=>n.content==='기록 화면');assert.ok(g.edges.some(e=>e.from===sol&&e.to===feat.id));
});

test('decision source shows the matching historical result and never borrows a different result without IDs',()=>{
 const node={id:'node:b',content:'지금 결정',source:{}};
 const meeting={results:{first:{text:'관계없는 첫 결과'},second:{nodeId:'node:b',text:'그때 결정'}}};
 assert.deepEqual(decisionSnapshot(node,meeting),{then:'그때 결정',now:'지금 결정'});
 assert.deepEqual(decisionSnapshot(node,{results:{first:{text:'관계없는 첫 결과'}}}),{then:'',now:'지금 결정'});
 assert.equal(decisionSnapshot({...node,source:{resultId:'first'}},meeting).then,'관계없는 첫 결과');
 assert.equal(decisionSnapshot(node,{resultGraph:{nodes:[{id:'node:b',content:'완료 당시 사본'}]}}).then,'완료 당시 사본');
});

test('the discussion runs the verified steps: solutions first, implementation under its solution, reasons only as written', async () => {
  const {pipelineSuggestions}=await import('../functions/discussion-pipeline.mjs');
  const text='발이 아파서 발 분석으로 러닝화를 추천하기로 했다. 사진을 올리면 발 모양을 본다.';
  const deps={
    v8d:async()=>async()=>({nodes:[{nid:'b',type:'기능',summary:'사진으로 발 모양 보기',text:'사진을 올리면 발 모양을 본다.'},{nid:'a',type:'해결법',summary:'발 분석 러닝화 추천',text:'발 분석으로 러닝화를 추천하기로 했다.'}],links:[],materials:[]}),
    solutions:async()=>async()=>({nodes:[{id:'n1',solution:'n2'}]}),
    reasons:async()=>async()=>({reasons:[{id:'n2',reason:'발이 아파서'},{id:'n1',reason:'지어낸 이유'}]}),
  };
  const out=await pipelineSuggestions(text,{},deps);
  assert.deepEqual(out.map(c=>[c.role,c.kind]),[['solution','add'],['feature','add']]);
  assert.equal(out[1].targetIndex,0,'the feature hangs under the solution found in the same document');
  assert.equal(out[0].reason,'발이 아파서');assert.equal(out[1].reason,null,'a reason not in the document is dropped');
  assert.equal(out[0].quote,'발 분석으로 러닝화를 추천하기로 했다.');
});

test('links written next to a decision go with it, one paragraph at a time', async () => {
  const {documentLinks}=await import('../functions/discussion-pipeline.mjs');
  const text='해결법은 발 분석 추천으로 했다. 참고 https://github.com/foo/bar.\n\n기능은 사진 올리기, 예시 http://example.org/x)';
  const out=documentLinks(text,[{id:'a',start:0,end:17},{id:'b',start:text.indexOf('기능'),end:text.indexOf('기능')+10}]);
  assert.deepEqual(out,{a:['https://github.com/foo/bar'],b:['http://example.org/x']});
  assert.deepEqual(documentLinks('링크만 https://x.org',[]),{},'a link with no decision near it is left out');
});

test('links on a result become 관련 자료 on its decision when the meeting finishes; bad links are refused',async()=>{
 const f=fixture();let {meeting:m}=await start(f);f.notes('B API를 쓰기로 했다.');
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{...add('a','add','B API','node:s'),links:[{url:'javascript:alert(1)'}]}}),/http/);
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{...add('a','add','B API','node:s'),links:[{url:'https://b.example/docs',text:'B 문서'}]}})).meeting;
 assert.deepEqual(m.results.a.links,[{url:'https://b.example/docs',text:'B 문서'}]);
 await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:1});
 const g=projectGraph(f.read()),ev=g.nodes.find(n=>(n.role||n.span?.label)==='evidence');
 assert.ok(ev,'the link is a 관련 자료 node');assert.equal(ev.material.blocks[0].url,'https://b.example/docs');assert.ok(g.edges.some(e=>e.from===ev.id&&e.to===m.results.a.nodeId));
});

test('meeting documents preserve legacy text, merge independent edits and retain removed source snapshots',async()=>{
 const {changeDocument,meetingDocuments,documentSources}=await import('../functions/meeting-documents.mjs');
 let n={meetingId:'m',revision:2,text:'기존 원문'};
 assert.equal(meetingDocuments(n)[0].text,'기존 원문');
 n=changeDocument(n,{op:'add',documentId:'file1',title:'가져온 회의록',text:'파일의 근거 발언',source:'file'});
 assert.equal(n.documents[0].id,'main');assert.equal(n.documents[1].revision,1);assert.match(n.text,/기존 원문[^]*파일의 근거 발언/);
 const other=changeDocument(n,{op:'edit',documentId:'main',documentRevision:2,base:'기존 원문',text:'수정한 원문'});
 const both=changeDocument(other,{op:'edit',documentId:'file1',documentRevision:1,base:'파일의 근거 발언',text:'파일의 근거 발언\n추가'});
 assert.match(both.text,/수정한 원문[^]*추가/);
 assert.throws(()=>changeDocument(both,{op:'remove',documentId:'file1',documentRevision:1}),/수정/);
 assert.equal(documentSources(both,'근거 발언')[0].id,'file1');
 const removed=changeDocument(both,{op:'remove',documentId:'file1',documentRevision:2});assert.equal(removed.documents.length,1);const empty=changeDocument(removed,{op:'remove',documentId:'main',documentRevision:removed.documents[0].revision});assert.deepEqual(meetingDocuments({...empty,documents:undefined}),[],'RTDB removes an empty array, but no phantom legacy document may reappear');assert.equal(removed.removedDocuments[0].text,'파일의 근거 발언\n추가');
 assert.throws(()=>changeDocument(n,{op:'add',documentId:'__proto__',title:'x',text:'x',source:'file'}),/문서|동작/);
});

test('runner meeting results are drafts until team finish and stale documents reject a late result',async()=>{
 const {submitRecord}=await import('../functions/ai-jobs.mjs'),{DISCUSSION_SCHEMA}=await import('../functions/discussion-results.mjs');
 const make=()=>{
  let p={memberIds:['owner'],ownerId:'owner',projectType:'problem-solving',mapRevision:1,mapNodes:{s:{role:'solution',content:'문서를 모아 본다',from:[],to:[]}},openingMeeting:{schema:DISCUSSION_SCHEMA,id:'meeting',phase:'active',revision:1,results:{},judgments:{}},meetingNotes:{meetingId:'meeting',revision:2,text:'제목으로 검색한다. 찾는 시간을 줄이기 위해서다.',documents:[{id:'doc',title:'회의록',revision:1,text:'제목으로 검색한다. 찾는 시간을 줄이기 위해서다.'}]},deckRequests:{job:{uid:'owner',kind:'record',runner:'codex',recipient:'key',runId:'run',discussion:{meetingId:'meeting',notesRevision:2,mapRevision:1},run:{id:'lease',until:Date.now()+100000}}}};
  let run={status:'running',at:Date.now()};
  const ref=path=>({path,get:async()=>({data:()=>path.includes('tmgo_private')?{}:path.includes('nodifyRuns')?run:structuredClone(p)}),collection:c=>({doc:id=>ref(path+'/'+c+'/'+id)})});
  const db={doc:ref,runTransaction:fn=>fn({get:r=>r.get(),set:(r,v)=>{if(r.path.includes('nodifyRuns'))run=v;},update:(_,v)=>{p={...p,...structuredClone(v)};}})};
  const token={uid:'owner',projectId:'p',grant:'key',runner:'codex',write:true};
  return {read:()=>p,edit:()=>p.meetingNotes.revision++,call:j=>submitRecord(db,token,{request:'job',run:'lease',judgments:j})};
 };
 const answer=[{id:'f',type:'기능',text:'제목으로 검색한다',quote:'제목으로 검색한다.',reason:'찾는 시간을 줄이기 위해서다.',parent:'s'}];
 const a=make();await a.call(answer);assert.equal(a.read().mapRevision,1);assert.equal(Object.keys(a.read().mapNodes).length,1);
 const result=Object.values(a.read().openingMeeting.results)[0];assert.equal(result.sources[0].id,'doc');assert.equal(result.status,'pending');assert.equal(a.read().openingMeeting.extracted.request,'job');
 const b=make();b.edit();await assert.rejects(b.call(answer),/바뀌었어요/);assert.equal(Object.keys(b.read().openingMeeting.results).length,0);
 const empty=make();await empty.call([]);assert.equal(Object.keys(empty.read().openingMeeting.results).length,0);assert.equal(empty.read().openingMeeting.extracted.request,'job');
 const c=make();await assert.rejects(c.call([{...answer[0],quote:'원문에 없는 발언'}]),/인용문/);
});


test('new meeting decisions offer exactly the current fifteen labeling kinds',async()=>{
 const {CURRENT_OUTCOME_ROLES}=await import('../functions/discussion-results.mjs');
 assert.equal(CURRENT_OUTCOME_ROLES.length,15);assert.deepEqual(new Set(CURRENT_OUTCOME_ROLES.map(r=>r.id)),new Set(['problem','audience','solution','difference','effect','feasibility','verification','result','feature','mechanism','screen','data','technology','rule','issue']));
});

test('reconnecting a review result changes only its draft edge and keeps the existing map until final apply',async()=>{
 const f=fixture();let {meeting:m}=await start(f);
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('s2','add','문서에서 직접 기분을 기록한다','node:p','solution')})).meeting;
 const solution=m.results.s2.nodeId;
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('feature','add','아침 기분을 기록한다','node:s')})).meeting;
 const feature=m.results.feature.nodeId,before=projectGraph(f.read());
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{...add('feature','add','아침 기분을 기록한다',solution),status:'confirmed'}})).meeting;
 assert.equal(m.results.feature.targetId,solution);assert.deepEqual(projectGraph(f.read()),before);
 const done=await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:0});
 const g=projectGraph(f.read());assert.equal(done.map.revision,2);assert.ok(g.edges.some(e=>e.from===solution&&e.to===feature));assert.ok(!g.edges.some(e=>e.from==='node:s'&&e.to===feature));assert.ok(g.nodes.some(n=>n.id==='node:s'));
});

test('connection targets exclude the result itself and a child that would create a cycle',async()=>{
 const {discussionGraph,resultConnection}=await import('../functions/discussion-results.mjs');const f=fixture();let {meeting:m}=await start(f);
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('parent','add','기분을 기록한다','node:s')})).meeting;
 const parent=m.results.parent;
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('child','add','기분을 날짜로 찾는다',parent.nodeId)})).meeting;
 const child=m.results.child,scope=discussionGraph({...m,results:{child}},projectGraph(f.read()));
 assert.equal(resultConnection(scope,parent.role,child.nodeId,parent.nodeId),null);
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:{...add('parent','add','기분을 기록한다',child.nodeId)}}),/이어질|이어질 수|직접 이어질|직접 이어/);
 assert.equal(f.read().openingMeeting.results.parent.targetId,'node:s');
});

test('editing a draft parent keeps its children attached, without accepting changed published context',async()=>{
 const f=fixture();let {meeting:m}=await start(f);
 for(const result of [add('parent','add','기분을 기록한다','node:s'),add('child','add','하루에 한 번만 기록한다',null,'rule')]){
  if(result.id==='child')result.targetId=m.results.parent.nodeId;
  m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result})).meeting;
 }
 const child=structuredClone(m.results.child),before=projectGraph(f.read());
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('parent','add','아침 기분을 기록한다','node:s')})).meeting;
 assert.deepEqual(m.results.child,{...child,baseContent:'아침 기분을 기록한다'});assert.deepEqual(projectGraph(f.read()),before);
 const stale=m.revision;await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:stale-1,result:add('parent','add','오래된 수정','node:s')}),/먼저 고쳤어요/);
 const done=await f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:0});
 assert.deepEqual(done.map.nodes[m.results.child.nodeId].from,[m.results.parent.nodeId]);
 const g=fixture();let {meeting:n}=await start(g);n=(await g.call('discussions.result',{meetingId:n.id,expectedRevision:n.revision,result:add('parent','add','기분 기록','node:s')})).meeting;g.edit('다른 팀원이 바꾼 해결법');
 await assert.rejects(g.call('discussions.finish',{meetingId:n.id,expectedRevision:n.revision,mapRevision:2,notesRevision:0}),/결정이 바뀌었어요/);
});

test('two people editing different blocks both land; the same block written meanwhile is refused',async()=>{
 const f=fixture();let {meeting:m}=await start(f);f.notes('A를 하자. B도 하자.');const base=m.revision;
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('a','add','A를 한다','node:s')})).meeting;
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('b','add','B를 한다','node:s')})).meeting;const seen=m.revision;
 const one=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:seen,result:add('a','add','A를 꼭 한다','node:s')})).meeting;
 const two=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:seen,result:add('b','add','B를 꼭 한다','node:s')},'member')).meeting;
 assert.equal(two.results.a.text,'A를 꼭 한다');assert.equal(two.results.b.text,'B를 꼭 한다','a different block written meanwhile does not block it');
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:seen,result:add('a','add','A를 다르게','node:s')},'member'),/먼저 고쳤어요/);
 assert.ok(base<one.revision);
});

test('an edit made before its parent block was written is refused',async()=>{
 const f=fixture();let {meeting:m}=await start(f);f.notes('A를 하자.');const seen=m.revision;
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('a','add','A를 한다','node:s')})).meeting;
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:seen,result:{id:'q',kind:'question',targetId:m.results.a.nodeId,text:'A를 확인하자',quote:''}},'member'),/먼저 고쳤어요/);
});

test('discussions.start replaces preparing meetings cleanly and only blocks while another meeting is active',async()=>{
 const p={ownerId:'owner',memberIds:['owner'],projectType:'problem-solving',mapRevision:1,mapNodes:{},openingMeeting:{id:'prep1',phase:'preparing',revision:2}};
 const ref={get:async()=>({data:()=>structuredClone(p)})},db={doc:()=>ref,runTransaction:async fn=>fn({get:ref=>ref.get(),update:(_ref,value)=>{Object.assign(p,structuredClone(value));}})};
 const started=await discussionAction('discussions.start',{projectId:id,expectedRevision:2,mapRevision:1,question:'오늘 회의',method:'explore'},{db,uid:'owner'});
 assert.equal(started.meeting.phase,'active');assert.equal(started.meeting.revision,3);
 await assert.rejects(discussionAction('discussions.start',{projectId:id,expectedRevision:3,mapRevision:1,question:'새 회의',method:'explore'},{db,uid:'owner'}),/진행하던 회의를 먼저 마쳐 주세요/);
});

test('discussions.cancel leaves active meeting cleanly, is idempotent, and permits starting a fresh meeting',async()=>{
 const f=fixture();let {meeting:m}=await start(f);f.notes('아무 글이나 작성');
 const first=await f.call('discussions.cancel',{meetingId:m.id,expectedRevision:m.revision});
 assert.equal(first.meeting.phase,'cancelled');assert.equal(first.meeting.revision,m.revision+1);
 assert.equal(f.read().meetingNotes,null);assert.equal(f.read().openingMeetings,undefined);
 const idem=await f.call('discussions.cancel',{meetingId:m.id,expectedRevision:m.revision});
 assert.equal(idem.meeting.phase,'cancelled');assert.equal(idem.meeting.revision,m.revision+1);
 const next=await f.call('discussions.start',{expectedRevision:first.meeting.revision,mapRevision:1,question:'다시 시작',method:'explore'});
 assert.equal(next.meeting.phase,'active');assert.equal(next.meeting.revision,first.meeting.revision+1);
});
