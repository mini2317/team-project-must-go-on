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

test('the system judges each target branch for each element; other branches are context and empty ones are left out',async()=>{
 let sent;const fetcher=async(_u,o)=>{sent=JSON.parse(o.body);return {ok:true,text:async()=>JSON.stringify({model:'jev-1.13.0',answers:{problem__b:{type:'noul',noul:.8},effect__b:{type:'noul',noul:.2}}})};};
 const result=await detectElements({question:'팀플 회의',nodes,roles:['problem','effect'],targets:['b','c']},'key',fetcher);
 assert.deepEqual(result.scores,{b:{problem:.8,effect:.2}});
 assert.deepEqual(sent.state.nodes.map(n=>n.id),['center','a','b']);assert.deepEqual(sent.state.focusIds,['b'],'the empty branch is not judged');
 assert.deepEqual(Object.keys(sent.questions),['problem__b','effect__b']);
 assert.deepEqual((await detectElements({question:'',nodes,roles:['problem'],targets:[]},'key',fetcher)).scores,{});
});

test('a shared mind map merges branch by branch: each side keeps what it changed, deletes stick unless the other side edited',async()=>{
 const {mergeMindmap}=await import('../public/method-preparation.mjs');
 const base={center:'C',nodes:[{id:'a',parent:null,text:'A'},{id:'b',parent:'a',text:'B'},{id:'x',parent:null,text:'X'}],marks:{},tags:{}};
 const mine={center:'C',nodes:[{id:'a',parent:null,text:'A2'},{id:'b',parent:'a',text:'B'},{id:'m',parent:'a',text:'mine'}],marks:{effect:'manual'},tags:{a:{h:'A2',r:'problem',s:.9}}};
 const theirs={center:'C!',nodes:[{id:'a',parent:null,text:'A'},{id:'b',parent:'a',text:'B2'},{id:'x',parent:null,text:'X'},{id:'t',parent:null,text:'theirs'}],marks:{},tags:{}};
 const merged=mergeMindmap(base,mine,theirs);
 assert.equal(merged.center,'C!');
 assert.deepEqual(merged.nodes,[{id:'a',parent:null,text:'A2'},{id:'b',parent:'a',text:'B2'},{id:'m',parent:'a',text:'mine'},{id:'t',parent:null,text:'theirs'}],'my delete of x holds, both new branches stay');
 assert.deepEqual(merged.marks,{effect:'manual'});assert.deepEqual(merged.tags,{a:{h:'A2',r:'problem',s:.9}});
 const edited=mergeMindmap(base,mine,{...theirs,nodes:[...theirs.nodes.filter(n=>n.id!=='x'),{id:'x',parent:null,text:'X edited'}]});
 assert.ok(edited.nodes.some(n=>n.id==='x'&&n.text==='X edited'),'a branch the other side edited survives my delete');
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
