import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CASES,QUESTIONS,createCase,questions,recommendedQuestion,answerQuestion,deferQuestion,reviseNode,validateState,createStore} from '../public/differentiation.mjs';

const reply=(s,id,text=`${id}에 대한 사용자의 답변`,reason='')=>answerQuestion(s,id,text,reason);
function storage(){const data=new Map();return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};}

test('three graph states produce different recommended questions and real provenance',()=>{
  for(const c of CASES){
    const s=createCase(c.id),q=recommendedQuestion(s);
    assert.equal(q.id,c.id);assert.equal(q.trace.ruleId,QUESTIONS.find(x=>x.id===c.id).ruleId);
    assert.ok(q.trace.nodeIds.every(id=>s.nodes.some(n=>n.id===id)));
    assert.ok(q.trace.edges.every(e=>s.edges.some(x=>x.id===e.id)));
    assert.ok(q.gap.temporary);assert.ok(!s.nodes.some(n=>n.id===q.gap.id));
    assert.deepEqual(validateState(JSON.parse(JSON.stringify(s))),s);
  }
});
test('answers update the graph and advance questions without proving a benefit',()=>{
  let s=createCase('comparison');const initial=structuredClone(s);
  s=reply(s,'comparison');assert.equal(recommendedQuestion(s).id,'mechanism');
  s=reply(s,'mechanism');assert.equal(recommendedQuestion(s).id,'verification');
  s=reply(s,'verification');assert.equal(recommendedQuestion(s),null);
  assert.ok(questions(s).every(q=>q.status==='answered'));
  assert.equal(s.nodes.length,7);assert.equal(s.nodes.find(n=>n.type==='benefit').status,'hypothesis');
  assert.equal(s.nodes.find(n=>n.type==='verification').status,'planned');
  assert.deepEqual(createCase('comparison'),initial);
});
test('verbatim answers, whitespace, source and decision reasons remain intact',()=>{
  const raw='  기존 방식은\n기록을 다시 읽는다.\n\n우리 방식은 후보를 검토한다.  ';
  const s=reply(createCase('comparison'),'comparison',raw,'  아직 관찰 전\n  '),n=s.nodes.at(-1),r=s.records.at(-1);
  assert.equal(n.title,raw);assert.equal(n.source.text,raw);assert.equal(r.text,raw);assert.equal(n.reason,'  아직 관찰 전\n  ');
  assert.equal(r.trace.nodes.find(n=>n.type==='solution').title,s.nodes.find(n=>n.type==='solution').title);
});
test('changing a premise reopens dependent questions while preserving earlier answers and trace snapshots',()=>{
  let s=reply(createCase('verification'),'verification','준비 시간을 비교한다.');
  const old=structuredClone(s),n=s.nodes.find(n=>n.type==='solution');
  s=reviseNode(s,n.id,'질문을 추천하지 않고 과거 결정만 찾아 보여준다.','구현 범위 변경');
  assert.ok(questions(s).every(q=>q.status==='review'));
  assert.equal(recommendedQuestion(s).id,'comparison');
  assert.equal(s.nodes.find(n=>n.type==='verification').title,'준비 시간을 비교한다.');
  assert.deepEqual(s.records.slice(0,old.records.length),old.records);
  assert.equal(old.records[0].trace.nodes.find(x=>x.id===n.id).title,n.title);
  assert.equal(s.records.at(-1).before,n.title);
});
test('reviewing the same answer keeps its node ID and does not duplicate relationships',()=>{
  let s=reply(createCase('comparison'),'comparison','첫 답변');const id=s.nodes.at(-1).id,count=s.edges.length;
  s=reply(s,'comparison','고친 답변');
  assert.equal(s.nodes.at(-1).id,id);assert.equal(s.nodes.at(-1).version,2);assert.equal(s.edges.length,count);
  assert.equal(s.records[0].text,'첫 답변');assert.equal(s.records.at(-1).text,'고친 답변');
});
test('editing an answer invalidates downstream questions, not the review of its own text',()=>{
  const s=createCase('verification'),n=s.nodes.find(n=>n.type==='comparison');
  const next=reviseNode(s,n.id,'달라진 사용자 작업 비교');
  assert.equal(questions(next)[0].status,'answered');
  assert.equal(questions(next)[1].status,'review');
  assert.equal(questions(next)[2].status,'pending');
  assert.equal(next.nodes.find(x=>x.id===n.id).source.kind,'user');
  assert.equal(next.records.length,s.records.length+1);assert.equal(next.records.at(-1).action,'revise');
});
test('deferring does not delete drafts or nodes and a relevant edit makes the question visible again',()=>{
  let s=createCase('comparison');s.drafts.comparison={text:'작성 중인 비교',reason:'자료 대기'};
  const count=s.nodes.length;s=deferQuestion(s,'comparison','추가 조사 필요');
  assert.equal(recommendedQuestion(s).id,'mechanism');assert.equal(questions(s)[0].status,'deferred');
  assert.equal(s.nodes.length,count);assert.equal(s.drafts.comparison.text,'작성 중인 비교');
  const n=s.nodes.find(n=>n.type==='alternative');s=reviseNode(s,n.id,'바뀐 기존 방식');
  assert.equal(recommendedQuestion(s).id,'comparison');assert.equal(questions(s)[0].status,'review');
});
test('users can answer in their chosen order; new upstream judgments trigger re-evaluation',()=>{
  let s=reply(createCase('comparison'),'verification','나중에 준비 시간을 측정');
  assert.equal(recommendedQuestion(s).id,'comparison');
  s=reply(s,'comparison');assert.equal(questions(s)[2].status,'review');
});
test('a record with missing required graph links does not suppress the question',()=>{
  const s=createCase('mechanism');s.edges=s.edges.filter(e=>e.relation!=='compared_in');
  const q=questions(s)[0];assert.equal(q.status,'pending');assert.ok(q.gap);assert.match(q.reason,/연결/);
});
test('unrelated graph content does not invalidate reviewed answers',()=>{
  const s=createCase('mechanism');
  s.nodes.push({id:'unrelated',type:'problem',title:'동아리 행사 일정',version:1,status:'hypothesis',source:{kind:'fixture',text:'동아리 행사 일정'}});
  const next=reviseNode(s,'unrelated','동아리 홍보 일정');
  assert.equal(questions(next)[0].status,'answered');assert.equal(recommendedQuestion(next).id,'mechanism');
  assert.ok(!recommendedQuestion(next).trace.nodeIds.includes('unrelated'));
});
test('invalid input is rejected without mutating the prior graph',()=>{
  const s=createCase('comparison'),before=structuredClone(s);
  for(const raw of ['', ' \n ',42,'가'.repeat(4001)])assert.throws(()=>reply(s,'comparison',raw));
  assert.throws(()=>reply(s,'unknown','답변'));assert.throws(()=>reply(s,'comparison','답변',42));
  assert.throws(()=>reviseNode(s,'missing','내용'));assert.deepEqual(s,before);
});
test('cases persist independently and the existing mock namespace is untouched',()=>{
  const saved=storage();saved.setItem('teamflow.mock.v1','기존 데이터');
  const store=createStore(saved),s=store.load('comparison');
  const next=reply(s,'comparison','저장할 답변');next.drafts.mechanism={text:'원리 초안',reason:''};store.save(next);
  assert.deepEqual(createStore(saved).load('comparison'),next);
  assert.equal(createStore(saved).load('verification').caseId,'verification');
  assert.equal(saved.getItem('teamflow.mock.v1'),'기존 데이터');
});
test('corrupt storage is preserved rather than reset or overwritten',()=>{
  const saved=storage(),key='teamflow.adaptive.v02.comparison';saved.setItem(key,'{ broken');
  const store=createStore(saved);assert.throws(()=>store.load('comparison'),/유지/);
  assert.equal(saved.getItem(key),'{ broken');
  const malformed=createCase('comparison');malformed.nodes[0].type='constructor';saved.setItem(key,JSON.stringify(malformed));
  assert.throws(()=>store.load('comparison'));assert.equal(saved.getItem(key),JSON.stringify(malformed));
});
test('a storage failure leaves the previous saved version and can be retried',()=>{
  const saved=storage(),store=createStore(saved);let s=store.load('comparison');store.save(s);const raw=saved.getItem('teamflow.adaptive.v02.comparison');
  const set=saved.setItem;saved.setItem=()=>{throw new Error('quota');};s=reply(s,'comparison');
  assert.throws(()=>store.save(s),/quota/);assert.equal(saved.getItem('teamflow.adaptive.v02.comparison'),raw);
  saved.setItem=set;store.save(s);assert.deepEqual(createStore(saved).load('comparison'),s);
});
test('another tab cannot silently overwrite a newer saved graph or draft',()=>{
  const saved=storage(),a=createStore(saved),b=createStore(saved);let s=a.load('comparison');b.load('comparison');
  s=reply(s,'comparison');a.save(s);
  assert.throws(()=>b.save(reply(createCase('comparison'),'mechanism')),/다른 탭/);
  assert.deepEqual(createStore(saved).load('comparison'),s);
});
test('saved node positions do not change question meaning or review status',()=>{
  const s=createCase('verification'),saved=storage(),store=createStore(saved);store.load('verification');
  s.positions[s.nodes[0].id]={x:800,y:240};store.save(s);
  const restored=createStore(saved).load('verification');
  assert.deepEqual(restored.positions,s.positions);assert.equal(recommendedQuestion(restored).id,'verification');
  assert.deepEqual(questions(restored).map(q=>q.status),['answered','answered','pending']);
  for(const positions of [{missing:{x:1,y:2}},{[s.nodes[0].id]:{x:Infinity,y:1}},{[s.nodes[0].id]:{x:1,y:-1}}])assert.throws(()=>validateState({...s,positions}));
});
test('reopening a recorded question explains review rather than claiming the answer is absent',()=>{
  const s=createCase('mechanism'),q=questions(s)[0];
  assert.equal(q.status,'answered');assert.equal(q.trace.missing,null);assert.match(q.reason,/이전에 남긴 답변/);
  const deferred=deferQuestion(s,'mechanism');assert.match(questions(deferred)[1].reason,/보류한 논의/);
});
test('a premise can be edited before any answer and reason-only edits preserve its original source',()=>{
  const s=createCase('comparison'),n=s.nodes[0];
  const next=reviseNode(s,n.id,'처음부터 고친 문제','수정 이유');
  assert.equal(next.records.length,1);assert.equal(next.nodes[0].source.recordId,next.records[0].id);
  const noted=reviseNode(s,n.id,n.title,'이유만 추가');
  assert.equal(noted.nodes[0].reason,'이유만 추가');assert.deepEqual(noted.nodes[0].source,n.source);
  assert.equal(noted.records[0].beforeReason,'');assert.equal(noted.nodes[0].id,n.id);
});
