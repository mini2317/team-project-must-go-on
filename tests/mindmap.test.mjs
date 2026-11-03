import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mindmapInput} from '../functions/mindmap-method.mjs';
import {detectElements,extractElements,extractResult} from '../functions/mindmap-judgment.mjs';
import {preparationInput} from '../functions/workspace-common.mjs';

const nodes=[{id:'a',parent:null,text:'팀플 회의'},{id:'b',parent:'a',text:'결정이 늦어져 시간이 길어짐'},{id:'c',parent:'a',text:''}];

test('a mind map is a tree of short texts with optional marks; anything else is refused',()=>{
 assert.deepEqual(mindmapInput({kind:'mindmap',nodes,marks:{effect:'manual'}}),{kind:'mindmap',nodes,marks:{effect:'manual'}});
 for(const bad of [{kind:'tree',nodes},{kind:'mindmap',nodes:[{id:'x',parent:'missing',text:''}]},{kind:'mindmap',nodes:[nodes[0],nodes[0]]},{kind:'mindmap',nodes,marks:{goal:'manual'}},{kind:'mindmap',nodes:[{id:'a',parent:null,text:'x'.repeat(501)}]},{kind:'mindmap',nodes,extra:1}])
  assert.throws(()=>mindmapInput(bad));
});

test('a saved preparation keeps its mind map, and a bad one is refused',()=>{
 const raw='해결하려는 문제\n팀플 회의에서 결정이 늦어진다.';
 const prep={schema:'problem-form-v1',topology:'problem-branches-v3',stage:'ready',statement:'x',reason:'',spans:[{label:'problem',start:9,end:raw.length}],method:{kind:'mindmap',nodes}};
 assert.deepEqual(preparationInput(prep,raw).method,{kind:'mindmap',nodes});
 assert.throws(()=>preparationInput({...prep,method:{kind:'mindmap',nodes:'no'}},raw));
});

test('the system judges each element over the mind map as a graph; empty branches are left out',async()=>{
 let sent;const fetcher=async(_u,o)=>{sent=JSON.parse(o.body);return {ok:true,text:async()=>JSON.stringify({model:'jev-1.13.0',answers:{problem:{type:'noul',noul:.8},effect:{type:'noul',noul:.2}}})};};
 const result=await detectElements({question:'무엇을 해결하나요?',nodes,roles:['problem','effect']},'key',fetcher);
 assert.deepEqual(result.scores,{problem:.8,effect:.2});
 assert.deepEqual(sent.state.nodes.map(n=>n.id),['question','a','b']);assert.deepEqual(sent.state.edges.map(e=>[e.from,e.to]),[['question','a'],['a','b']]);
 assert.deepEqual(Object.keys(sent.questions),['problem','effect']);
});

test('the AI writes one node text per found element from named branches, and nothing else passes',async()=>{
 assert.deepEqual(extractResult({elements:[{role:'problem',text:' 회의 결정이 늦다 ',sources:['a','b','a']}]},['problem'],nodes),{problem:{text:'회의 결정이 늦다',sources:['a','b']}});
 for(const bad of [{elements:[{role:'effect',text:'x',sources:['a']}]},{elements:[{role:'problem',text:'x',sources:['zz']}]},{elements:[{role:'problem',text:'',sources:['a']}]},{elements:[{role:'problem',text:'a',sources:['a']},{role:'problem',text:'b',sources:['a']}]}])
  assert.throws(()=>extractResult(bad,['problem'],nodes));
 let body;const fetcher=async(_u,o)=>{body=JSON.parse(o.body);return {ok:true,text:async()=>JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({elements:[{role:'problem',text:'회의 결정이 늦다',sources:['b']}]})}]}}]})};};
 const out=await extractElements({question:'Q',nodes,roles:['problem']},'project','token',fetcher);
 assert.deepEqual(out.elements,{problem:{text:'회의 결정이 늦다',sources:['b']}});assert.equal(out.model,'gemini-3.5-flash-lite');
 assert.deepEqual(JSON.parse(body.contents[0].parts[0].text).mind_map.map(n=>n.id),['a','b'],'only filled branches are sent');
 assert.deepEqual(body.generationConfig.responseSchema.properties.elements.items.properties.role.enum,['problem']);
});

test('the center is free text, and the owner’s method choice reaches the card the members prepare',async()=>{
 assert.deepEqual(mindmapInput({kind:'mindmap',center:'팀플 회의',nodes}).center,'팀플 회의');
 assert.throws(()=>mindmapInput({kind:'mindmap',center:'x'.repeat(501),nodes}));
 const {preparationCards}=await import('../functions/agendas.mjs');
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[],plan:{revision:1,choices:{},methods:{}}};
 const card=preparationCards(opening,'problem-solving').find(c=>c.main&&c.topology==='problem-branches-v3');
 assert.ok(card&&!card.method);opening.plan.methods[card.id]='mindmap';
 assert.equal(preparationCards(opening,'problem-solving').find(c=>c.id===card.id).method,'mindmap');
});
