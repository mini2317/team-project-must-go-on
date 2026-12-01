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

test('v6 links: 만들 것 grows 기능 and 작동 방식, a problem found while building is 만들다 생긴 문제, never a loop',()=>{
  const two={nodes:[node('p','problem','회의 시간이 안 맞는다'),node('s','solution','투표 앱'),node('f','feature','투표를 연다'),node('m','mechanism','마감 시간에 자동으로 닫는다'),node('x','issue','알림이 늦게 간다')],
    edges:[{from:'p',to:'s'},{from:'s',to:'f'},{from:'f',to:'m'}]};
  assert.deepEqual(nextRoles('solution'),['feature','difference','effect','feasibility','mechanism','screen','data','rule']);
  assert.ok(!nextRoles('solution').includes('problem'),'a 만들 것 no longer leads to a new 불편 (v6 uses 만들다 생긴 문제)');
  const plan=additionPlan(two,{mode:'append',from:'m',role:'issue'});
  assert.ok(checkPlan(two,plan));assert.equal(plan.drafts[0].role,'issue');assert.deepEqual(plan.drafts[0].from,['m']);
  const direct=linkPlan(two,'m','x');assert.deepEqual([direct.start.id,direct.end.id,direct.roles],['m','x',[]],'작동 방식 → 만들다 생긴 문제 links directly');
  assert.equal(linkPlan(two,'f','s'),null,'a 기능 never links back to the 만들 것 it came from');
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
test('retired roles stay readable but are never offered to grow; every v6 type belongs to a claim',async()=>{
 const {NODE_TYPES,claimOf}=await import('../functions/project-types.mjs');
 for(const r of ['importance','reality','benefit','technologyReason','flow','dataPlan','contribution','criterion']){assert.ok(NODE_TYPES.nodes[r]?.retired,r);assert.deepEqual(NODE_TYPES.nodes[r].next,[]);}
 for(const n of Object.values(NODE_TYPES.nodes))for(const r of n.next||[])assert.ok(!NODE_TYPES.nodes[r].retired,`${n.role} → ${r}`);
 assert.deepEqual(['feature','rule','issue'].map(r=>NODE_TYPES.nodes[r].label),['기능','지킬 조건','개발 중 이슈']);
 for(const r of ['audience','problem','difference','solution','feature','mechanism','technology','rule','effect','feasibility','verification','result','issue'])assert.ok(claimOf(r),r);
});


test('manual judgments can start a new root while invalid and retired kinds remain refused',()=>{
 const empty={nodes:[],edges:[]},plan=additionPlan(empty,{mode:'root',role:'problem'});assert(checkPlan(empty,plan));assert.deepEqual(plan.drafts,[{role:'problem',from:[],to:[]}]);
 for(const role of ['missing','empty','evidence','importance'])assert.equal(additionPlan(empty,{mode:'root',role}),null);
 assert.equal(additionPlan(model,{mode:'root',role:'problem',from:'p'}),null);
});

test('a new condition belongs under a solution, directly or through its verification method',()=>{
 const model={nodes:[{id:'s',role:'solution',content:'앱'},{id:'v',role:'verification',content:'실험'},{id:'free',role:'verification',content:'프로젝트 검증'}],edges:[{from:'s',to:'v'}]};
 assert.deepEqual(additionPlan(model,{mode:'append',from:'s',role:'rule'}).drafts,[{role:'rule',from:['s'],to:[]}]);
 assert.ok(additionPlan(model,{mode:'append',from:'v',role:'rule'}));
 assert.equal(additionPlan(model,{mode:'root',role:'rule'}),null);
 assert.equal(additionPlan(model,{mode:'append',from:'free',role:'rule'}),null);
 assert.ok(linkPlan({...model,nodes:[...model.nodes,{id:'old',role:'rule',content:'기존 조건'}]},'s','old'),'an existing unlinked condition can be attached without rewriting it');
});
