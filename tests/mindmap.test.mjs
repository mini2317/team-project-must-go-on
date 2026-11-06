import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mindmapInput} from '../functions/mindmap-method.mjs';
import {detectElements,extractElements,extractResult} from '../functions/mindmap-judgment.mjs';
import {preparationInput} from '../functions/workspace-common.mjs';

const nodes=[{id:'a',parent:null,text:'팀플 회의'},{id:'b',parent:'a',text:'결정이 늦어져 시간이 길어짐'},{id:'c',parent:'a',text:''}];

test('a mind map is a tree of short texts with optional marks; anything else is refused',()=>{
 assert.deepEqual(mindmapInput({kind:'mindmap',nodes,marks:{'a:effect':'manual'}}),{kind:'mindmap',nodes,marks:{'a:effect':'manual'}});
 for(const bad of [{kind:'tree',nodes},{kind:'mindmap',nodes:[{id:'x',parent:'missing',text:''}]},{kind:'mindmap',nodes:[nodes[0],nodes[0]]},{kind:'mindmap',nodes,marks:{'a:goal':'manual'}},{kind:'mindmap',nodes,marks:{'zz:effect':'manual'}},{kind:'mindmap',nodes,summaries:{'a:effect':{text:1,confirmed:true}}},{kind:'mindmap',nodes:[{id:'a',parent:null,text:'x'.repeat(501)}]},{kind:'mindmap',nodes,extra:1}])
  assert.throws(()=>mindmapInput(bad));
});

test('a saved preparation keeps its mind map, and a bad one is refused',()=>{
 const raw='해결하려는 문제\n팀플 회의에서 결정이 늦어진다.';
 const prep={schema:'problem-form-v1',topology:'problem-branches-v3',stage:'ready',statement:'x',reason:'',spans:[{label:'problem',start:9,end:raw.length}],method:{kind:'mindmap',nodes}};
 assert.deepEqual(preparationInput(prep,raw).method,{kind:'mindmap',nodes});
 assert.throws(()=>preparationInput({...prep,method:{kind:'mindmap',nodes:'no'}},raw));
});

test('the system reads an idea with everything connected to it, once per element',async()=>{
 let sent;const fetcher=async(_u,o)=>{sent=JSON.parse(o.body);return {ok:true,text:async()=>JSON.stringify({model:'jev-1.13.0',answers:{problem__a:{type:'noul',noul:.8},effect__a:{type:'noul',noul:.2}}})};};
 const result=await detectElements({question:'무엇을 풀까요?',nodes,roles:['problem','effect'],targets:['a','b']},'key',fetcher);
 assert.deepEqual(result.scores,{a:{problem:.8,effect:.2}},'a branch under an idea is not judged on its own');
 assert.deepEqual(sent.state.nodes.map(n=>n.id),['center','a','b']);assert.deepEqual(sent.state.focusIds,['a']);
 assert.deepEqual(Object.keys(sent.questions),['problem__a','effect__a']);
 assert.deepEqual((await detectElements({question:'',nodes,roles:['problem'],targets:[]},'key',fetcher)).scores,{});
});

test('the writer\'s words stay unless the system finds them in need of a summary',async()=>{
 const {needsSummary}=await import('../functions/mindmap-judgment.mjs');
 const fetcher=async()=>({ok:true,text:async()=>JSON.stringify({model:'jev-1.13.0',answers:{answer0:{type:'noul',noul:.9},answer1:{type:'noul',noul:.2}}})});
 assert.deepEqual((await needsSummary([{key:'problem:0',role:'problem',text:'길고 반복되는 글'},{key:'effect:0',role:'effect',text:'시간이 줄어요.'}],'key',fetcher)).needs,{'problem:0':true,'effect:0':false});
});

test('a shared mind map merges branch by branch: each side keeps what it changed, deletes stick unless the other side edited',async()=>{
 const {mergeMindmap}=await import('../public/method-preparation.mjs');
 const base={nodes:[{id:'a',parent:null,text:'A'},{id:'b',parent:'a',text:'B'},{id:'x',parent:null,text:'X'}],marks:{},tags:{}};
 const mine={nodes:[{id:'a',parent:null,text:'A2'},{id:'b',parent:'a',text:'B'},{id:'m',parent:'a',text:'mine'}],marks:{'a:effect':'manual'},tags:{a:{h:'A2',r:'problem',s:.9}},summaries:{'a:problem':{text:'요약',confirmed:true}}};
 const theirs={nodes:[{id:'a',parent:null,text:'A'},{id:'b',parent:'a',text:'B2'},{id:'x',parent:null,text:'X'},{id:'t',parent:null,text:'theirs'}],marks:{},tags:{}};
 const merged=mergeMindmap(base,mine,theirs);
 assert.deepEqual(merged.nodes,[{id:'a',parent:null,text:'A2'},{id:'b',parent:'a',text:'B2'},{id:'m',parent:'a',text:'mine'},{id:'t',parent:null,text:'theirs'}],'my delete of x holds, both new branches stay');
 assert.deepEqual(merged.marks,{'a:effect':'manual'});assert.deepEqual(merged.summaries,{'a:problem':{text:'요약',confirmed:true}});assert.deepEqual(merged.tags,{a:{h:'A2',r:'problem',s:.9}});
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

test('the owner’s method choice reaches the card the members prepare',async()=>{
 const {preparationCards}=await import('../functions/agendas.mjs');
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[],plan:{revision:1,choices:{},methods:{}}};
 const card=preparationCards(opening,'problem-solving').find(c=>c.main&&c.topology==='problem-branches-v3');
 assert.ok(card&&!card.method);opening.plan.methods[card.id]='mindmap';
 assert.equal(preparationCards(opening,'problem-solving').find(c=>c.id===card.id).method,'mindmap');
});

test('each first branch of a shared mind map is one proposal in the meeting, ready only when confirmed',async()=>{
 const {ideaPreparation,methodPayload}=await import('../public/method-preparation.mjs');
 const {formDraft}=await import('../public/preparation-form.mjs');
 const {preparationInput:check,projectAnswers,meetingAnswers}=await import('../functions/workspace-common.mjs');
 const d=formDraft(null,null);d.method={kind:'mindmap',nodes:[{id:'i1',parent:null,text:'회의가 길다'},{id:'b',parent:'i1',text:'시간이 준다'},{id:'i2',parent:null,text:'다른 안'}],summaries:{'i1:problem':{text:'회의가 길어요.',confirmed:true},'i1:effect':{text:'시간이 줄어요.',confirmed:false}}};
 const roles=['problem','effect'],modes={problem:'required',effect:'required'},make=()=>ideaPreparation(d,d.method.nodes[0],{roles,modes,present:()=>true,originalOf:r=>r==='problem'?'회의가 길다':'시간이 준다'});
 assert.equal(make().preparation.stage,'write','an unconfirmed summary keeps the idea from being ready');
 d.method.summaries['i1:effect'].confirmed=true;const idea=make();
 assert.equal(idea.preparation.stage,'ready');assert.deepEqual(idea.preparation.originals,['회의가 길다','시간이 준다']);
 assert.equal(idea.content.slice(idea.preparation.spans[0].start,idea.preparation.spans[0].end),'회의가 길어요.','the node text is the summary');
 const preparation=check({schema:d.schema,topology:d.topology,stage:'write',statement:'',reason:'',spans:[],method:methodPayload(d),ideas:[idea]},'');
 assert.deepEqual(preparation.ideas[0].preparation.originals,['회의가 길다','시간이 준다']);
 assert.throws(()=>check({schema:d.schema,topology:d.topology,stage:'write',statement:'',reason:'',spans:[],method:methodPayload(d),ideas:[{...idea,id:'b'}]},''),'an idea is a first branch');
 const project={openingRoundId:'r',openingRequirements:{method:'mindmap',items:{}},openingCollaborations:{opening:{proposalId:'p',roundId:'r',content:'',preparation:{...preparation,stage:'ready'},revision:1}}};
 const {readyAnswers}=await import('../functions/workspace-common.mjs'),full={...project,memberIds:['u'],openingRequirements:{method:'mindmap',items:modes}};
 assert.deepEqual(readyAnswers(full).map(a=>a.ideaId),['i1']);
 const unconfirmed=structuredClone(full);unconfirmed.openingCollaborations.opening.preparation.ideas[0].preparation.stage='write';assert.deepEqual(readyAnswers(unconfirmed),[],'an unconfirmed idea does not enter the meeting');
 const answers=meetingAnswers(project);assert.deepEqual(answers.map(a=>[a.proposalId,a.ideaId,a.content]),[['p-i1','i1',idea.content]]);assert.equal(projectAnswers(project)[0].shared,true);
});

test('a survey answer is summarized for confirmation, and its original stays with the node',async()=>{
 const {formDraft,formSubmission}=await import('../public/preparation-form.mjs');
 const {preparationGraph}=await import('../functions/preparation-graph.mjs');
 const d=formDraft(null,null);d.fields.problem='회의가 길어요.';d.fields.effect='시간이 줄어요.';d.originals={'problem:0':'우리 회의는 매번 너무너무 길어요 정말로요'};d.stage='ready';
 const {answer,preparation}=formSubmission(d);assert.deepEqual(preparation.originals,['우리 회의는 매번 너무너무 길어요 정말로요',null]);
 assert.deepEqual(formDraft({content:answer,preparation,revision:1},null).originals,{'problem:0':'우리 회의는 매번 너무너무 길어요 정말로요'},'수정하기 can bring the original back');
 const graph=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[{id:'x',content:answer,preparation,decision:{status:'accepted'}}]},'problem-solving');
 const node=graph.nodes.find(n=>n.role==='problem');assert.equal(node.content,'회의가 길어요.');assert.equal(node.original,'우리 회의는 매번 너무너무 길어요 정말로요');
});

test('the summary service keeps to the items it was given',async()=>{
 const {summaryResult,summarizeAnswers}=await import('../functions/mindmap-judgment.mjs');
 const items=[{key:'problem:0',role:'problem',text:'길게 쓴 답'}];
 assert.deepEqual(summaryResult({summaries:[{key:'problem:0',text:' 짧은 글 '}]},items),{'problem:0':'짧은 글'});
 assert.throws(()=>summaryResult({summaries:[{key:'other',text:'x'}]},items));
 const fetcher=async()=>({ok:true,text:async()=>JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({summaries:[{key:'problem:0',text:'짧은 글'}]})}]}}]})});
 assert.deepEqual((await summarizeAnswers(items,'p','t',fetcher)).summaries,{'problem:0':'짧은 글'});
});

test('workbench changes keep a scope split and a comparison table, and refuse what does not fit',async()=>{
 const {applyOp,startEntry,workbenchKinds,workbenchMarkdown}=await import('../functions/workbench-ops.mjs');
 assert.deepEqual(workbenchKinds('feasibility'),['scope']);assert.deepEqual(workbenchKinds('difference'),['compare']);assert.deepEqual(workbenchKinds('effect'),[]);
 assert.deepEqual(workbenchKinds('problem',{root:true,roles:['problem','feasibility']}),['compare'],'a proposal that wrote its scope uses that node');
 let s=startEntry('scope','- 안건 카드\n회의 문서, 알림');assert.deepEqual(s.items.map(i=>i.text),['안건 카드','회의 문서','알림']);
 s=applyOp('scope',s,{type:'side',id:s.items[2].id,side:'later'});
 let c=startEntry('compare');c=applyOp('compare',c,{type:'row-add',id:'n',name:'노션'});c=applyOp('compare',c,{type:'cell',id:'n',criterion:c.criteria[0].id,text:'누구나'});
 assert.throws(()=>applyOp('compare',c,{type:'row-remove',id:'ours'}),'our own row stays');assert.throws(()=>applyOp('compare',c,{type:'cell',id:'n',criterion:'zz',text:'x'}));assert.throws(()=>applyOp('scope',s,{type:'add',id:'bad id',text:'',side:'core'}));
 const md=workbenchMarkdown({scope:s,compare:c}).join('\n');assert.match(md,/이번 학기에 만들 것: 안건 카드, 회의 문서/);assert.match(md,/뒤로 미룬 것: 알림/);assert.match(md,/\| 노션 \| 누구나 \| - \| - \| - \|/);
 const dropped=applyOp('compare',c,{type:'criterion-remove',id:c.criteria[0].id});assert.equal(dropped.rows[1].cells[c.criteria[0].id],undefined);
});

