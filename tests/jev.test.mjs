import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildRequest,prepareCases,criteria} from '../scripts/prepare-jev.mjs';
import {createCase,questions} from '../public/differentiation.mjs';

test('Jev receives only the relevant subgraph and verbatim candidate, without the expected label',()=>{
  const state=createCase('mechanism'),before=structuredClone(state),text='  문장\n\n  그대로  ';
  const req=buildRequest(state,'mechanism',text),input=JSON.parse(req.state);
  assert.equal(input.candidate,text);
  assert.deepEqual(input.nodes.map(n=>n.role),['solution','benefit']);
  assert.ok(input.nodes.every(n=>state.nodes.some(x=>x.id===n.id&&x.title===n.text)));
  assert.ok(input.edges.every(e=>state.edges.some(x=>x.from===e.from&&x.to===e.to&&x.relation===e.relation)));
  assert.deepEqual(req.questions.review.criteria,criteria);
  assert.equal(req.model,'jev-1.13.0');assert.ok(!('expected' in req));
  assert.deepEqual(state,before);
});
test('invalid question, missing context and empty/oversized candidates fail without changing the graph',()=>{
  const state=createCase('comparison');
  for(const text of ['', ' ', null, 'a'.repeat(4001)])assert.throws(()=>buildRequest(state,'comparison',text));
  assert.throws(()=>buildRequest(state,'anything','내용'));
  const incomplete=structuredClone(state);incomplete.nodes=incomplete.nodes.filter(n=>n.type!=='solution');incomplete.edges=[];
  assert.throws(()=>buildRequest(incomplete,'comparison','내용'));
});
test('twelve synthetic cases cover three questions, carry frozen graph traces and keep labels out of model inputs',async()=>{
  const data=await prepareCases();assert.equal(data.rows.length,12);
  assert.match(data.source,/합성.*임시/);const ids=new Set();
  for(const row of data.rows){
    assert.ok(!ids.has(row.id));ids.add(row.id);
    assert.deepEqual(row.trace,questions(createCase(row.questionId)).find(q=>q.id===row.questionId).trace);
    assert.deepEqual(Object.keys(JSON.parse(row.request.state)),['nodes','edges','candidate']);
    assert.ok(Object.keys(criteria).includes(row.expected));
  }
  for(const id of ['comparison','mechanism','verification'])assert.deepEqual(new Set(data.rows.filter(r=>r.questionId===id).map(r=>r.expected)),new Set(Object.keys(criteria)));
});
