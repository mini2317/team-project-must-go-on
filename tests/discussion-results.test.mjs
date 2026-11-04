import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discussionAction} from '../functions/discussions.mjs';
import {projectGraph,mapState} from '../functions/workspace-common.mjs';
import {checkedSuggestions} from '../functions/discussion-extraction.mjs';
import {historyGraph,meetingMarkdown,renderHistory,mapLogGroups} from '../public/history.mjs';
const id='c'.repeat(32);
function fixture(){let p={ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapRevision:1,mapNodes:{'node:p':{role:'problem',content:'비용이 많이 든다',from:[],to:[]},'node:s':{role:'solution',content:'기존 API를 사용한다',from:['node:p'],to:[]}}};const ref={get:async()=>({data:()=>structuredClone(p)})},db={doc:()=>ref,runTransaction:async fn=>fn({get:ref=>ref.get(),update:(_ref,value)=>{p={...p,...structuredClone(value)};}})};return {read:()=>structuredClone(p),call:(action,input,uid='owner')=>discussionAction(action,{projectId:id,...input},{db,uid}),notes:text=>{p.meetingNotes={meetingId:p.openingMeeting.id,revision:(p.meetingNotes?.revision||0)+1,text};},edit:text=>{p.mapRevision++;p.mapEdits={'node:s':{content:text}};}};}
const start=f=>f.call('discussions.start',{expectedRevision:0,mapRevision:1,question:'어떤 방식으로 구현할까요?',targetId:'node:s',method:'compare'});
const add=(id,kind,text,targetId=null,role='technology',quote='')=>({id,kind,text,targetId,role,quote});
test('a free collaboration needs no fixed output, keeps drafts off the map, and commits only its explicit relationships',async()=>{
 const f=fixture();let {meeting:m}=await start(f);f.notes('B를 비교하고 성능을 확인하자.');
 assert.equal(Object.keys(m.results).length,0);assert.equal(projectGraph(f.read()).nodes.length,2);
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('a','add','B API','node:s')} ,'member')).meeting;
 const nodeId=m.results.a.nodeId;assert.equal(projectGraph(f.read()).nodes.length,2);
 m=(await f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('q','question','B의 성능을 확인하자',nodeId)})).meeting;
 const before=structuredClone(f.read());await assert.rejects(f.call('discussions.finish',{meetingId:m.id,expectedRevision:m.revision,mapRevision:1,notesRevision:1},'member'),/소유자/);assert.deepEqual(f.read(),before);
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
test('results enforce membership, versions, quotes, meaningful links and distinct updates to the same node',async()=>{
 const f=fixture();await assert.rejects(start({...f,call:(a,x)=>f.call(a,x,'outsider')}),/팀원/);let {meeting:m}=await start(f);
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('__proto__','add','x')}),/결과를 확인/);
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:0,result:add('bad','add','x')}),/바뀌었어요/);
 await assert.rejects(f.call('discussions.result',{meetingId:m.id,expectedRevision:m.revision,result:add('bad','add','x','node:p','technology')}),/직접 이어질/);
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
