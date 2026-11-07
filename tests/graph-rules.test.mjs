import {test} from 'node:test';
import assert from 'node:assert/strict';
import {match,rule,component,checkPlan,additionPlan,nodeState,linkPlan,retargetable,draftPrompt,nextRoles,reaches} from '../functions/graph-rules.mjs';

const node=(id,role,content='')=>({id,kind:content?'element':'gap',role,content,...(content?{}:{temporary:true})});
const model={nodes:[node('p','problem','문제'),node('i','importance','불편'),node('s','solution'),node('e','effect','변화'),node('m','memo','메모')],
  edges:[{from:'i',to:'p'},{from:'p',to:'s'},{from:'s',to:'e'},{from:'e',to:'m',memo:true}]};
model.nodes[4].kind='memo';

test('rules match a hole by the shape around it and bind its neighbors',()=>{
  const found=match(model,rule('bridge'),model.nodes[2]);
  assert.deepEqual(Object.keys(found.bound),['problem','effect']);assert.equal(found.bound.effect.id,'e');
  assert.equal(match(model,rule('bridge-forward'),model.nodes[2]),null,'a filled effect is not a slot to fill');
  assert.equal(match(model,rule('need-check'),model.nodes[2]),null,'the focus role must fit');
  assert.deepEqual([...component(model,'p')].sort(),['e','i','p','s'],'memo links are not part of the judgment chain');
  assert.equal(nodeState(model.nodes[4]),'memo');
});

test('the server check refuses plans that break the type order or fill a slot that is no longer empty',()=>{
  const plan=additionPlan(model,{mode:'link',from:'p',target:'e'});
  assert.equal(plan.drafts[0].gapId,'s');assert.ok(checkPlan(model,plan));
  const filled={...model,nodes:model.nodes.map(n=>n.id==='s'?{...n,temporary:false,content:'해법'}:n)};
  assert.ok(!checkPlan(filled,plan),'the slot was filled meanwhile');
  assert.ok(!checkPlan(model,{drafts:[{role:'effect',from:['p'],to:[]}]}),'문제 → 기대효과 skips two steps');
  assert.ok(checkPlan(model,additionPlan(model,{mode:'append',from:'p',role:'solution'})));
  assert.ok(!checkPlan(model,null));
});

test('a 해결법 can lead to a new 문제 that grows its own chain, without loops',()=>{
  const two={nodes:[node('p','problem','회의 시간이 안 맞는다'),node('i','importance','결정이 늦어진다'),node('s','solution','투표로 정한다'),node('e','effect','결정이 빨라진다'),node('q','problem','투표를 안 하는 사람이 생긴다')],
    edges:[{from:'i',to:'p'},{from:'p',to:'s'},{from:'s',to:'e'}]};
  assert.deepEqual(nextRoles('solution'),['problem','mechanism','technology','difference','effect','benefit']);
  const plan=additionPlan(two,{mode:'append',from:'s',role:'problem'});
  assert.deepEqual(plan,{drafts:[{role:'problem',from:['s'],to:[]}],gap:{role:'solution',from:['draft:0'],to:[]}},'the new problem leaves its solution slot');
  assert.ok(checkPlan(two,plan));
  assert.equal(draftPrompt(two,plan,0).text,'‘{solution}’라는 방법을 쓰면 새로 생기는 문제는 무엇인가요?');assert.equal(draftPrompt(two,plan,0).values.solution,'투표로 정한다');
  const direct=linkPlan(two,'s','q');assert.deepEqual([direct.start.id,direct.end.id,direct.roles],['s','q',[]],'from a 해결법, an unlinked 문제 is linked directly');
  const chain=linkPlan(two,'q','s');assert.deepEqual([chain.start.id,chain.end.id,chain.roles],['q','s',[]],'from a 문제, a 해결법 is still reached through its 불편');
  assert.equal(linkPlan(two,'s','p'),null,'a 해결법 never links back to the 문제 it came from');
  const linked={...two,edges:[...two.edges,{from:'s',to:'q'}]};assert.ok(reaches(linked,'p','q'));
  assert.equal(linkPlan(linked,'q','p')?.roles.length,undefined,'no link from the new 문제 back up its source chain');
  assert.ok(!retargetable(linked,{from:'p',to:'s'},'to','q'),'moving a link must not close a loop');
});

test('agenda recommendation actually evaluates graph rules instead of only exporting their helpers',async()=>{
 const {agendaCards}=await import('../functions/agendas.mjs'),{formDraft,formSubmission}=await import('../public/preparation-form.mjs');
 const d=formDraft();delete d.topology;Object.assign(d.fields,{problem:'문제',importance:'불편',effect:'변화'});d.stage='ready';const prepared=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'a',uid:'u',content:prepared.answer,preparation:prepared.preparation,decision:{status:'accepted'}}]};
 assert.ok(agendaCards(opening,'problem-solving').some(c=>c.subSession==='bridge'));
 const bridge=rule('bridge'),previous=bridge.focus.role;try{bridge.focus.role='memo';assert.ok(!agendaCards(opening,'problem-solving').some(c=>c.subSession==='bridge'));}finally{bridge.focus.role=previous;}
});

test('shape rules ignore unrelated branches and refuse ambiguous matching neighbors',()=>{
 const graph={nodes:[node('proof','evidence','자료'),node('i','importance','피해'),node('p','problem','문제'),node('s','solution'),node('e','effect','효과')],edges:[{from:'proof',to:'s'},{from:'p',to:'s'},{from:'i',to:'p'},{from:'s',to:'e'}]};
 assert.equal(match(graph,rule('bridge'),graph.nodes[3]).bound.problem.id,'p');
 graph.nodes.push(node('p2','problem','다른 문제'));graph.edges.push({from:'p2',to:'s'});assert.equal(match(graph,rule('bridge'),graph.nodes[3]),null);
});
test('새롭게 제공하는 가치 and 차별점 can be linked by hand in either direction, but never grow from each other in forms',async()=>{
 const {linkPlan,nextRoles}=await import('../functions/graph-rules.mjs'),{claimOf,CLAIMS}=await import('../functions/project-types.mjs');
 const model={nodes:[node('c','contribution','a'),node('d','difference','b')],edges:[]};
 assert.ok(linkPlan(model,'c','d'));assert.ok(linkPlan(model,'d','c'));assert.ok(!nextRoles('contribution').includes('difference'));
 assert.deepEqual(CLAIMS.map(c=>c.id),['problem','mechanism','difference','feasibility','evaluation']);assert.equal(claimOf('contribution').id,'difference');assert.equal(claimOf('flow'),null);
});
