import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileProgram,runProgram} from '../functions/graph-programs.mjs';
import TRAINING from '../functions/graph-programs/training-data.json' with {type:'json'};
import {NODE_TYPES,formPreparationItems,missingPreparation,FORM_SCHEMA} from '../functions/project-types.mjs';

const graph={nodes:[{id:'s',role:'solution',content:'모델을 미세 조정한다.'},{id:'e',role:'evidence',content:'데이터 확보 자료'},{id:'unrelated',role:'solution',content:'다른 안건'}],edges:[{from:'e',to:'s',relation:'supports'}]};
const focus=graph.nodes[0];
test('semantic conditions distinguish inference, new training, existing plans, uncertainty and provider failure',async()=>{
 const before=structuredClone(graph);
 for(const [training,dataPlan,count,status] of [[.9,.1,1,'ok'],[.1,.1,0,'ok'],[.9,.9,0,'ok'],[.5,.1,0,'ok'],[.9,.5,0,'ok'],[null,null,0,'failed']]){
  let calls=0;const result=await runProgram(TRAINING,{graph,focus,judge:async input=>{calls++;assert.deepEqual(input.nodes.map(n=>n.id),['e','s']);assert.deepEqual(input.focusIds,['s']);if(training===null)throw Error('timeout');return {scores:{training,dataPlan}};}});
  assert.equal(calls,1);assert.equal(result.outputs.length,count);assert.equal(result.trace.find(s=>s.op==='judge').status,status);
  if(count){assert.equal(result.outputs[0].targetId,'s');assert.deepEqual(result.outputs[0].contextIds,['e','s']);assert.equal(result.outputs[0].role,'evidence');}
  if(training===.5||dataPlan===.5||training===null)assert.equal(result.trace.at(-1).status,'uncertain');
 }
 assert.deepEqual(graph,before);
});
test('compiler rejects arbitrary operators, forward/prototype references, oversized traversals and invalid thresholds',()=>{
 for(const mutate of [p=>p.version=2,p=>p.steps[0].exec='fetch()',p=>p.steps[0].walk.from='$later',p=>p.steps[0].walk.from='$focus.__proto__',p=>p.steps[0].walk.depth=5,p=>p.steps[0].walk.limit=999,p=>p.steps[3].judge.threshold={yes:.3,no:.7},p=>p.steps[4].when={eval:'1'}]){
  const p=structuredClone(TRAINING);mutate(p);assert.throws(()=>compileProgram(p));
 }
 assert.deepEqual(compileProgram(JSON.stringify(TRAINING)),TRAINING);
});
test('walk direction and relation filters are deterministic and count/union conditions work',async()=>{
 const p={version:1,id:'read',why:'한 방향의 근거만 확인한다.',steps:[{let:'near',walk:{from:'$focus',direction:'in',relations:['supports'],depth:1,limit:2}},{let:'evidence',select:{from:'$near',role:'evidence',state:'filled'}},{let:'combined',union:['$focus','$evidence']},{let:'n',count:'$combined'},{when:{all:[{gte:['$n',2]},{exists:'$evidence'},{not:{is:['$n',3]}}]},emit:{recommend:{id:'review',topic:'evidence',role:'evidence',target:'$focus',question:'어떤 자료인가요?',because:['$combined']}}}]};
 const a=await runProgram(p,{graph,focus}),b=await runProgram(p,{graph:{nodes:[...graph.nodes].reverse(),edges:[...graph.edges].reverse()},focus});assert.deepEqual(a,b);assert.equal(a.outputs.length,1);
 p.steps[0].walk.direction='out';assert.equal((await runProgram(p,{graph,focus})).outputs.length,0);
});
test('plan output uses the existing NODE_TYPES constraints and never changes the graph',async()=>{
 const p={version:1,id:'plan',why:'새 판단은 저장하지 않은 계획으로 제안한다.',steps:[{let:'proposal',plan:{mode:'append',from:'$focus',role:'effect'}},{emit:{plan:'$proposal'}}]},before=structuredClone(graph),result=await runProgram(p,{graph,focus});
 assert.equal(result.outputs[0].kind,'plan');assert.deepEqual(result.outputs[0].plan.drafts,[{role:'effect',from:['s'],to:[]}]);assert.deepEqual(graph,before);
 p.steps[0].plan.role='evidence';assert.equal((await runProgram(p,{graph,focus})).outputs.length,0);
});
test('node classification is role only, and first-discussion evidence cannot become a required preparation item',()=>{
 for(const spec of Object.values(NODE_TYPES.nodes)){assert.ok(spec.role);assert.equal(Object.hasOwn(spec,'type'),false);}
 const modes=formPreparationItems({items:{evidence:'required'}});assert.equal(modes.evidence,'optional');
 const text='문제 피해 효과',prep={schema:FORM_SCHEMA,spans:[{label:'problem',start:0,end:2},{label:'importance',start:3,end:5},{label:'effect',start:6,end:8}]};assert.deepEqual(missingPreparation(prep,text,{items:{evidence:'required'}}),[]);
});

test('a node set cannot masquerade as a change plan, and unknown stays unknown under negation',async()=>{
 const plan={version:1,id:'bad-output',why:'계획 형식을 검증한다.',steps:[{emit:{plan:'$focus'}}]};await assert.rejects(runProgram(plan,{graph,focus}),/valid change plan required/);
 const p=structuredClone(TRAINING);p.steps.at(-1).when={not:{is:['$checks.training.value',true]}};const result=await runProgram(p,{graph,focus,judge:async()=>({scores:{training:.5,dataPlan:.1}})});assert.equal(result.outputs.length,0);assert.equal(result.trace.at(-1).status,'uncertain');
});

test('truncated graph context cannot become a confident absence or a recommendation',async()=>{
 const p=structuredClone(TRAINING);p.steps[0].walk.limit=1;let calls=0;
 const result=await runProgram(p,{graph,focus,judge:async()=>{calls++;return {scores:{training:1,dataPlan:0}};}});
 assert.equal(calls,0);assert.equal(result.outputs.length,0);assert.equal(result.trace.find(s=>s.op==='judge').status,'incomplete');assert.equal(result.trace.at(-1).status,'uncertain');
 const missing={version:1,id:'missing',why:'잘린 집합의 빈 검색 결과는 부재의 증거가 아니다.',steps:[p.steps[0],{let:'proof',select:{from:'$context',role:'evidence'}},{when:{not:{exists:'$proof'}},emit:{recommend:{id:'proof',topic:'evidence',role:'evidence',target:'$focus',question:'자료?',because:['$focus']}}}]};
 const absence=await runProgram(missing,{graph,focus});assert.equal(absence.outputs.length,0);assert.equal(absence.trace.at(-1).status,'uncertain');
});
