import {test} from 'node:test';
import assert from 'node:assert/strict';
import {formDraft,formSubmission} from '../public/preparation-form.mjs';
import {preparationGraph,graphResources} from '../functions/preparation-graph.mjs';
import {preparationInput,handleWorkspace} from '../functions/workspace.mjs';
import {agendaCards} from '../functions/agendas.mjs';
import {discussionContext,recommendQuestions} from '../functions/discussion-suggestions.mjs';
import {missingPreparation,DISCUSSION_LOOKS,discussionLook,AGENDA_SCHEMA} from '../functions/project-types.mjs';
import {nodeTitle} from '../public/node-preview.mjs';
import {renderAgendaDeck} from '../public/agenda-deck.mjs';
import {readFileSync} from 'node:fs';
import {additionPlan} from '../functions/graph-rules.mjs';
import {layoutOpeningGraph} from '../public/workspace-graph.mjs';
import {JEV_MODEL} from '../functions/jev.mjs';

function prepared(legacy=false){
  const d=formDraft(legacy?{preparation:{schema:'problem-form-v1',topology:'problem-branches-v2',spans:[]}}:null);Object.assign(d.fields,{problem:'준비한 의견을 비교하기 어렵다',importance:'결정이 늦어진다',solution:'의견을 모아서 비교한다',effect:'결정 시간을 줄인다'});
  d.extras.importance=['팀장이 부담을 떠안는다'];d.extras.solution=['기준을 함께 정한다'];d.extras.effect=['팀원 참여가 늘어난다','다음 논의를 찾는다'];d.stage='ready';return d;
}
function mapping(d,id='a'){const s=formSubmission(d);return {id,roundId:id,uid:'one',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}};}
const graph=d=>preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[mapping(d)]},'problem-solving');
test('a problem owns all accepted reasons, solutions and effects without pairing siblings',()=>{
  const d=prepared(true),m=graph(d),p=m.nodes.find(n=>n.role==='problem');
  assert.equal(m.nodes.filter(n=>n.role==='solution'&&!n.temporary).length,2);
  assert.equal(m.nodes.filter(n=>n.role==='effect'&&!n.temporary).length,3);
  assert.equal(m.edges.length,7);
  for(const e of m.edges){const a=m.nodes.find(n=>n.id===e.from),b=m.nodes.find(n=>n.id===e.to);assert.ok(a.role==='importance'?b.id===p.id:a.id===p.id);}
  assert.equal(preparationInput(formSubmission(d).preparation,formSubmission(d).answer).topology,'problem-branches-v2');
});
test('an effect stays directly on the problem when no solution has been prepared',()=>{
  const d=prepared();d.fields.solution='';d.extras.solution=[];const m=graph(d),p=m.nodes.find(n=>n.role==='problem');
  for(const n of m.nodes.filter(n=>n.role==='effect'))assert.ok(m.edges.some(e=>e.from===p.id&&e.to===n.id));
  const old=mapping(d);delete old.preparation.topology;const legacy=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[old]},'problem-solving');
  assert.ok(legacy.edges.some(e=>legacy.nodes.find(n=>n.id===e.from)?.role==='solution'&&legacy.nodes.find(n=>n.id===e.to)?.role==='effect'));
});
test('one reused source has two exact uses without evidence nodes or crossed page links',()=>{
  const d=prepared(true),material={text:'학생 설문',blocks:[{kind:'link',url:'https://example.org/survey'}]};
  d.materials=[{...material,sourceId:'survey',target:{role:'importance',index:1}},{...material,sourceId:'survey',target:{role:'effect',index:2}}];
  const m=graph(d),sources=graphResources(m);
  assert.equal(m.nodes.filter(n=>n.role==='evidence').length,0);assert.equal(sources.length,1);assert.equal(sources[0].uses.length,2);
  assert.equal(m.nodes.find(n=>n.content==='팀장이 부담을 떠안는다').evidence.length,1);
  assert.equal(m.nodes.find(n=>n.content==='다음 논의를 찾는다').evidence.length,1);
  assert.equal(m.nodes.find(n=>n.content==='결정이 늦어진다').evidence,undefined);
});
test('a different problem is a separate proposal; a current form cannot smuggle another problem page',()=>{
  const d=prepared();d.extras.problem=['다른 문제'];const s=formSubmission(d);
  assert.throws(()=>preparationInput(s.preparation,s.answer),/새 안/);
});
test('main discussions can be repeated and verification reads the chosen target and constraints',()=>{
  const opening={schema:'purpose-v1',answers:[],sharedMappings:[mapping(prepared())],board:{deadline:'2026-11-30',conditions:'팀원 4명'}};
  const cards=agendaCards(opening,'problem-solving');assert.ok(cards.some(c=>c.main&&c.topology==='problem-branches-v3'));
  assert.equal(cards.filter(c=>c.main&&c.topology==='solution-details-v2').length,2);
  const effect=preparationGraph(opening,'problem-solving').nodes.find(n=>n.role==='effect'),verify=cards.find(c=>c.id==='verify:'+effect.id);
  // An older board (one deadline, free text) reads as one dated event and one condition per line.
  assert.deepEqual(verify.constraints,{events:[{id:'event:deadline',title:'마감',date:'2026-11-30'}],conditions:[{id:'condition:legacy-0',text:'팀원 4명'}]});assert.deepEqual(verify.roles,['verification','result']);
});
test('a shared technology remains one node and each solution keeps its own selection reasons',async()=>{
  const base=mapping(prepared()),initial=graph(prepared()),solutions=initial.nodes.filter(n=>n.role==='solution');
  const detail=(target,reason,ref)=>{const a={targetId:target,topology:'solution-details-v1',roles:['technology','technologyReason','difference','flow']},d=formDraft(null,null,a);Object.assign(d.fields,{technology:'기존 분류 모델 미세조정',technologyReason:reason,difference:'프로젝트 맥락 제공',flow:'입력 → 비교 → 결정'});if(ref)d.nodeRefs.technology=[ref];const m=mapping(d,reason);return {...m,agenda:a};};
  const first=detail(solutions[0].id,'작은 데이터로 조정'),one=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[base,first]},'problem-solving'),technology=one.nodes.find(n=>n.role==='technology');
  const second=detail(solutions[1].id,'서버 비용 절감',technology.id),combined=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[base,first,second]},'problem-solving');
  assert.equal(combined.nodes.filter(n=>n.role==='technology').length,1);
  const removed=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[base,first,second],map:{removals:{[technology.id]:{by:'owner'}}}},'problem-solving');assert.equal(removed.nodes.filter(n=>n.role==='technology').length,1);assert.ok(removed.nodes.find(n=>n.id===technology.id).temporary);assert.ok(solutions.every(s=>removed.edges.some(e=>e.from===s.id&&e.to===technology.id)));
  for(const s of solutions)assert.ok(combined.edges.some(e=>e.from===s.id&&e.to===technology.id));
  const context=discussionContext(combined,solutions[0].id,{deadline:'2026-11-30',conditions:'GPU 없음'});
  assert.ok(context.nodes.some(n=>n.content==='작은 데이터로 조정'));assert.ok(!context.nodes.some(n=>n.content==='서버 비용 절감'));assert.ok(context.nodes.some(n=>n.role==='constraint'));
  let state;await recommendQuestions(combined,solutions[0].id,{conditions:'GPU 없음'},'test-only',async(_,init)=>{state=JSON.parse(init.body).state;return {ok:true,text:async()=>JSON.stringify({model:JEV_MODEL,answers:Object.fromEntries(['training','dataReady','reuse','valueReady'].map(id=>[id,{type:'noul',noul:.5}]))})};});assert.ok(state.nodes.some(n=>n.excerpt==='준비한 의견을 비교하기 어렵다'));assert.ok(state.nodes.some(n=>n.excerpt==='작은 데이터로 조정'));assert.ok(!state.nodes.some(n=>n.excerpt==='서버 비용 절감'));
});
test('technical questions use bounded graph-program and Jev checks; uncertainty does not become an agenda',async()=>{
  const model={nodes:[{id:'s',role:'solution',content:'의견 비교'},{id:'t',role:'technology',content:'기존 BERT를 미세조정',scopeId:'s'}],edges:[{from:'s',to:'t',relation:'uses_technology'}]};let request;
  const fetcher=async(_,init)=>{request=JSON.parse(init.body);return {ok:true,text:async()=>JSON.stringify({model:JEV_MODEL,answers:{training:{type:'noul',noul:.95},dataReady:{type:'noul',noul:.05},reuse:{type:'noul',noul:.5},valueReady:{type:'noul',noul:.1}}})};};
  const result=await recommendQuestions(model,'s',{deadline:'2026-11-30',conditions:'GPU 없음'},'test-only',fetcher);
  assert.deepEqual(result.cards.map(c=>c.role),['dataPlan']);assert.ok(request.state.nodes.some(n=>n.role==='constraint'));assert.match(request.questions.training.instructions,/explicitly require/);
  const long=structuredClone(model);long.nodes[1].content='긴 글'.repeat(401);await assert.rejects(recommendQuestions(long,'s',null,'test-only',()=>{throw Error('must not call');}),/읽을 내용/);
});
test('source edits affect the current map while the saved meeting attachment snapshot is unchanged',()=>{
  const d=prepared(),source={text:'설문 결과',blocks:[{kind:'link',url:'https://example.org/old'}]};d.materials=[{...source,sourceId:'survey',target:{role:'effect',index:0}}];const m=mapping(d);
  const stored={survey:{revision:2,material:{...source,blocks:[{kind:'link',url:'https://example.org/new'}]}}};
  const current=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[m],map:{resources:stored}},'problem-solving'),historical=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[m]},'problem-solving');
  assert.equal(current.references[0].material.blocks[0].url,'https://example.org/new');assert.equal(historical.references[0].material.blocks[0].url,'https://example.org/old');
});
test('question recommendations recheck permission and constraints after model I/O before storing cards',async()=>{
 const id='a'.repeat(32),data=new Map([['tmgo_profiles/owner',{completedAt:1}],['tmgo_profiles/member',{completedAt:1}],[`tmgo_projects/${id}`,{ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving'}]]);
 const db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value})})};let calls=0;
 const request=uid=>({auth:{uid},data:{expectedUid:uid,action:'questions.recommend',input:{projectId:id,nodeId:'solution',expectedRevision:0,boardRevision:0}}});
 const services={recommendQuestions:async()=>{calls++;data.get(`tmgo_projects/${id}`).board={revision:1};return {cards:[]};}};
 assert.equal(calls,0);
 await assert.rejects(handleWorkspace(request('owner'),db,services),/제약조건이 바뀌었어요/);assert.equal(calls,1);assert.equal(data.get(`tmgo_projects/${id}`).questionSuggestions,undefined);
 delete data.get(`tmgo_projects/${id}`).board;services.recommendQuestions=async()=>{data.get(`tmgo_projects/${id}`).mapMemos={note:{id:'note',content:'회의에서 달라진 맥락',parentId:null,by:'owner'}};return {cards:[]};};await assert.rejects(handleWorkspace(request('owner'),db,services),/판단이나 제약조건/);
});

test('published evidence can be attached and detached without changing the saved mapping',()=>{
 const d=prepared(),m=mapping(d),base=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[m]},'problem-solving'),target=base.nodes.find(n=>n.role==='effect'),resources={survey:{revision:1,material:{text:'검증 설문',blocks:[]}}},opening={schema:'purpose-v1',answers:[],sharedMappings:[m],map:{resources,resourceUses:{one:{nodeId:target.id,sourceId:'survey',state:'attached'}}}};
 assert.equal(preparationGraph(opening,'problem-solving').nodes.find(n=>n.id===target.id).evidence.length,1);opening.map.resourceUses.one.state='removed';assert.equal(preparationGraph(opening,'problem-solving').nodes.find(n=>n.id===target.id).evidence,undefined);assert.equal(m.preparation.materials,undefined);
});

test('new problem definitions keep rationale as exact text-only evidence, without a reason node or gap',()=>{
 const d=prepared(),note='자료는 아직 없지만 반복되는 회의 부담 때문에 이 문제를 골랐다';
 d.materials=[{text:note,blocks:[],target:{role:'problem',index:0}}];
 const submitted=formSubmission(d),input=preparationInput(submitted.preparation,submitted.answer),m=graph(d),problem=m.nodes.find(n=>n.role==='problem');
 assert.equal(input.topology,'problem-branches-v3');assert.ok(!input.spans.some(s=>s.label==='importance'));
 assert.ok(!m.nodes.some(n=>n.role==='importance'));assert.equal(problem.evidence[0].material.text,note);assert.deepEqual(problem.evidence[0].material.blocks,[]);
 assert.equal(m.edges.length,5);assert.ok(m.edges.every(e=>e.from===problem.id));assert.equal(additionPlan(m,{mode:'prepend',from:problem.id,role:'importance'}),null);assert.deepEqual(missingPreparation(input,submitted.answer,{items:{problem:'required',importance:'required',effect:'required'}}),[]);
 const before=structuredClone(d),restored=formDraft({content:submitted.answer,revision:1,preparation:input});assert.deepEqual(restored.materials[0].target,{role:'problem',index:0});assert.deepEqual(d,before);
 const forged=structuredClone(input);forged.spans[0].label='importance';assert.throws(()=>preparationInput(forged,submitted.answer));
});
test('new forms ignore obsolete reason requirements while old forms and unsaved rationale remain editable',()=>{
 const old=prepared(true),saved=mapping(old),before=structuredClone(saved),restored=formDraft({content:saved.content,revision:1,preparation:saved.preparation});
 assert.equal(restored.fields.importance,old.fields.importance);assert.equal(graph(restored).nodes.filter(n=>n.role==='importance').length,2);assert.deepEqual(saved,before);
 const cached=structuredClone(restored);delete cached.topology;cached.revision=0;const legacy=formDraft(null,cached);
 assert.equal(legacy.topology,undefined);assert.ok(formSubmission(legacy).preparation.spans.some(s=>s.label==='importance'));
});

test('multiple solutions under a problem stay within a fresh canvas without changing saved positions',()=>{
 const model=graph(prepared()),layout=layoutOpeningGraph(model);assert.ok([...layout.positions.values()].every(p=>p.x>=0&&p.y>=0));
 const problem=model.nodes.find(n=>n.role==='problem'),saved={[problem.id]:{x:600,y:120}},again=layoutOpeningGraph(model,saved);assert.equal(again.positions.get(problem.id).x,600);assert.equal(again.positions.get(problem.id).y,120);
});

// Elaboration agendas stored before the v6 node types (2026-11-10) keep their roles; new cards ask the v6 roles.
const LEGACY_ELABORATION={roles:['mechanism','technology','technologyReason','difference','benefit'],modes:{mechanism:'optional',technology:'required',technologyReason:'optional',difference:'optional',benefit:'optional'}};
const legacy=card=>({...card,...structuredClone(LEGACY_ELABORATION)});
test('new elaboration asks the v6 roles; a stored elaboration keeps what a technology brings hanging off that technology',()=>{
 const base=mapping(prepared()),solution=graph(prepared()).nodes.find(n=>n.role==='solution');
 const fresh=agendaCards({schema:'purpose-v1',answers:[],sharedMappings:[base]},'problem-solving').find(c=>c.main&&c.targetId===solution.id);
 assert.deepEqual(fresh.modes,{feature:'required',mechanism:'optional',technology:'optional',rule:'optional',difference:'optional'});
 const agenda=legacy(fresh);
 const d=formDraft(null,null,agenda);d.fields.technology='Firebase';d.extras.technology=['BERT'];d.fields.technologyReason='빠른 배포';d.extras.technologyReason=['문장 분류'];d.parents={technologyReason:[0,1]};d.stage='ready';
 const input=formSubmission(d);assert.deepEqual(missingPreparation(input.preparation,input.answer,{items:agenda.modes}),[]);
 const model=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[base,{...mapping(d,'detail'),agenda}]},'problem-solving'),id=content=>model.nodes.find(n=>n.content===content).id;
 assert.ok(model.edges.some(e=>e.from===id('Firebase')&&e.to===id('빠른 배포')));assert.ok(model.edges.some(e=>e.from===id('BERT')&&e.to===id('문장 분류')));
 assert.ok(!model.edges.some(e=>e.to===id('Firebase')&&e.from===id('빠른 배포')),'it comes out of the technology, not into it');
 const only=formDraft(null,null,agenda);only.fields.difference='판단별 알림';only.stage='ready';const missing=formSubmission(only);assert.deepEqual(missingPreparation(missing.preparation,missing.answer,{items:agenda.modes}).map(i=>i.id),['technology']);
});
test('solution effects are optional, scoped to the selected method, and can explicitly reuse a problem effect',()=>{
 const base=mapping(prepared()),initial=graph(prepared()),solution=initial.nodes.find(n=>n.role==='solution'),goal=initial.nodes.find(n=>n.role==='effect');
 // Elaborations saved before D186 asked an effect; their stored agenda keeps doing so.
 const fresh=legacy(agendaCards({schema:'purpose-v1',answers:[],sharedMappings:[base]},'problem-solving').find(c=>c.main&&c.targetId===solution.id));
 assert.ok(!fresh.roles.includes('effect'));assert.equal(fresh.modes.benefit,'optional');
 const agenda={...fresh,roles:fresh.roles.map(r=>r==='benefit'?'effect':r),modes:Object.fromEntries(Object.entries(fresh.modes).map(([r,v])=>[r==='benefit'?'effect':r,v])),prompts:{...fresh.prompts,effect:{text:'이 해결법으로 누구에게 어떤 변화가 생기나요?',values:{}}}};
 assert.equal(agenda.topology,'solution-details-v2');assert.equal(agenda.modes.effect,'optional');assert.match(agenda.prompts.effect.text,/이 해결법/);
 const d=formDraft(null,null,agenda);Object.assign(d.fields,{technology:'알림',technologyReason:'누락 방지',difference:'판단별 알림',flow:'입력 → 확인'});d.stage='ready';
 let input=formSubmission(d);assert.deepEqual(missingPreparation(input.preparation,input.answer,{items:agenda.modes}),[]);
 let m={...mapping(d,'detail'),agenda},model=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[base,m]},'problem-solving');
 assert.ok(!model.nodes.some(n=>n.topology==='solution-details-v2'&&n.role==='effect'));
 d.fields.effect=goal.content;d.nodeRefs.effect=[goal.id];d.extras.effect=['누락 알림을 더 빨리 확인한다'];input=formSubmission(d);assert.doesNotThrow(()=>preparationInput(input.preparation,input.answer));
 m={...mapping(d,'detail'),agenda};model=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[base,m]},'problem-solving');
 assert.equal(model.nodes.filter(n=>n.id===goal.id).length,1);assert.equal(model.nodes.filter(n=>n.content===goal.content).length,1);
 assert.ok(model.edges.some(e=>e.from===solution.id&&e.to===goal.id));
 const extra=model.nodes.find(n=>n.content===d.extras.effect[0]);assert.ok(model.edges.some(e=>e.from===solution.id&&e.to===extra.id));
 assert.ok(!model.edges.some(e=>e.from===initial.nodes.find(n=>n.role==='problem').id&&e.to===extra.id));
 assert.ok(agendaCards({schema:'purpose-v1',answers:[],sharedMappings:[base,m]},'problem-solving').some(c=>c.id==='verify:'+extra.id));
 assert.throws(()=>preparationInput({...input.preparation,topology:'solution-details-v1'},input.answer),/공유할 노드/);
 assert.throws(()=>preparationInput({...input.preparation,topology:'problem-branches-v3'},input.answer));
 const noRef=structuredClone(input.preparation);delete noRef.spans.find(s=>s.referenceId).referenceId;
 const old=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[base,{...m,preparation:{...noRef,topology:'solution-details-v1'}}]},'problem-solving');assert.ok(old.nodes.some(n=>n.content===d.extras.effect[0]));
 const reuseIndex=m.preparation.spans.findIndex(s=>s.referenceId),reuseId=reuseIndex?`purpose:detail:effect:${reuseIndex}`:'purpose:detail';
 const rejected=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[base,{...m,nodeDecisions:{[reuseId]:{status:'rejected'}}}]},'problem-solving');assert.ok(rejected.nodes.some(n=>n.id===goal.id));assert.ok(!rejected.edges.some(e=>e.from===solution.id&&e.to===goal.id),'rejecting a reuse must not add a link or remove the original goal');
 assert.deepEqual(base,mapping(prepared()),'the completed opening mapping is unchanged');
});


test('a reused effect behind its solution keeps a short return curve inside the canvas',async()=>{
 const {fixedRoute}=await import('../public/workspace-graph.mjs');
 const a={x:450,y:44,width:300,height:112},b={x:44,y:230,width:300,height:112};
 const points=fixedRoute(a,b,'right').match(/-?[\d.]+/g).map(Number);
 assert.deepEqual(points,[750,100,774,100,20,286,44,286]);
});


test('a reused source has an independent statement at each use and preserves legacy descriptions',async()=>{
 const d=prepared(),source={text:'설문 원본',blocks:[{kind:'link',url:'https://example.test/survey'}]};
 d.materials=[{...source,sourceId:'survey',usage:'응답에서 비교의 어려움을 확인했다',target:{role:'problem',index:0}},{...source,sourceId:'survey',usage:'비교 도구에 대한 기대를 확인했다',target:{role:'effect',index:0}}];
 const input=formSubmission(d),saved=preparationInput(input.preparation,input.answer);assert.equal(saved.materials[0].usage,d.materials[0].usage);
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[mapping(d)],map:{resources:{survey:{revision:1,material:source}}}},model=preparationGraph(opening,'problem-solving');
 const p=model.nodes.find(n=>n.role==='problem'),effect=model.nodes.find(n=>n.role==='effect');assert.equal(p.evidence[0].usage,d.materials[0].usage);assert.equal(effect.evidence[0].usage,d.materials[1].usage);assert.deepEqual(p.evidence[0].material,source);
 const catalog=graphResources(model,opening.map.resources);assert.equal(catalog.length,1);assert.equal(catalog[0].uses.length,2);assert.equal(catalog[0].uses[1].usage,d.materials[1].usage);assert.equal(catalog[0].material.usage,undefined);
 const {documentPrompt}=await import('../public/document-prompt.mjs'),{outlineMarkdown}=await import('../public/outline-markdown.mjs');const prompt=documentPrompt({markdown:outlineMarkdown({sections:[{title:'문제',nodeIds:[p.id]}]},model)});assert.ok(prompt.includes(d.materials[0].usage));
 const bad=structuredClone(saved);bad.materials[0].usage='';assert.doesNotThrow(()=>preparationInput(bad,input.answer));bad.stage='write';assert.doesNotThrow(()=>preparationInput(bad,input.answer));bad.materials[0].usage='x'.repeat(2001);assert.throws(()=>preparationInput(bad,input.answer));
 const legacy=structuredClone(saved);legacy.materials.forEach(m=>delete m.usage);assert.doesNotThrow(()=>preparationInput(legacy,input.answer));
 d.materials.push({...source,sourceId:'second',usage:'다른 근거',target:{role:'problem',index:0}});const ordered=preparationGraph({...opening,sharedMappings:[mapping(d)],map:{resources:{...opening.map.resources,second:{material:source,revision:1}},resourceUses:{edit:{sourceId:'survey',nodeId:p.id,state:'attached',usage:'수정한 쓰임'}}}},'problem-solving');assert.deepEqual(ordered.nodes.find(n=>n.id===p.id).evidence.map(e=>e.id),['survey','second'],'editing a use keeps its place');
});

test('every discussion card takes a DISCUSSION_CATALOG look with its own icon and color, and the deck draws it',()=>{
 const looks=Object.values(DISCUSSION_LOOKS),icons=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.ok(looks.every(l=>l.label&&l.colors?.bg&&l.colors?.ink&&new RegExp(`[\\s,{]${l.icon}:`).test(icons)));assert.equal(new Set(looks.map(l=>l.colors.bg)).size,looks.length);
 const cards=agendaCards({schema:'purpose-v1',answers:[],sharedMappings:[mapping(prepared())]},'problem-solving'),kinds=new Set(cards.map(discussionLook));
 for(const id of ['problem-definition','solution-detail','verification'])assert.ok(kinds.has(id),id);for(const c of cards)assert.ok(DISCUSSION_LOOKS[discussionLook(c)],c.id);
 assert.equal(discussionLook({id:'memo:x:problem'}),'memo');assert.equal(discussionLook({id:'question:a:b:c'}),'suggestion');assert.equal(discussionLook({id:'review:x',subSession:'revisit'}),'revisit');assert.equal(discussionLook({id:'gap:x',fills:true}),'fill');assert.equal(discussionLook({id:'explore:x'}),'explore');
 const html=renderAgendaDeck({cards:[...cards,{id:'review:x',subSession:'revisit',title:'다시 보기',question:'다시 볼까요?',source:'보류한 판단'},{id:'review:y',subSession:'revisit',title:'보류한 판단 다시 보기',question:'다시 볼까요?',source:'보류한 판단'}],owner:true,browsing:true,t:x=>x,esc:String,icon:n=>`<i data-icon="${n}"></i>`});
 assert.match(html,/class="discussion-look-problem-definition"[^>]*><i data-icon="problem">/);const one=renderAgendaDeck({cards:[{id:'review:x',subSession:'revisit',title:'다시 보기',question:'다시 볼까요?',source:'보류한 판단'}],owner:true,browsing:true,t:x=>x,esc:String,icon:n=>`<i data-icon="${n}"></i>`});assert.match(one,/class="discussion-look-revisit"[^>]*><i data-icon="history"/);assert.doesNotMatch(one,/discussion-kind/);
});

test('the outline reads as connected prose: details stay with their solution, only 보류 is marked, prompts carry the draft',async()=>{
 const {outlineMarkdown}=await import('../public/outline-markdown.mjs'),{documentPrompt}=await import('../public/document-prompt.mjs');
 const t=(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
 const g={nodes:[{id:'p',role:'problem',content:'팀 회의 시간이 매번 안 맞는다',decision:{status:'accepted'},evidence:[{id:'src',usage:'설문에서 15명이 일정 조율이 힘들다고 답했다',material:{category:{kind:'support'},blocks:[{kind:'link',url:'https://forms.example.test/s'}]}}]},{id:'s',role:'solution',content:'투표로 회의 시간을 정한다'},{id:'s2',role:'solution',content:'고정 회의 시간',decision:{status:'deferred',reason:'동의 필요'}},{id:'e',role:'effect',content:'결정이 빨라진다'},{id:'tc',role:'technology',content:'Firebase Functions'},{id:'x',role:'effect',content:'임시',temporary:true}],
  edges:[{from:'p',to:'s'},{from:'p',to:'s2'},{from:'s',to:'e'},{from:'s',to:'tc'}]};
 const outline={sections:[{title:'문제',nodeIds:['p']},{title:'해결',nodeIds:['s','s2','tc','e','x']},{title:'빈 장',nodeIds:[]}]},md=outlineMarkdown(outline,g,{title:'회의 시간',t});
 assert.match(md,/팀 회의 시간이 매번 안 맞는다\.\n\n- \*\*뒷받침\*\*: 설문에서 15명이 일정 조율이 힘들다고 답했다 \[1\]/);assert.match(md,/## 참고 자료[\s\S]*https:\/\/forms\.example\.test\/s/);
 assert.match(md,/그래서 투표로 회의 시간을 정한다\. 사용 기술: Firebase Functions\. 이렇게 하면 결정이 빨라진다\.\n\n다른 방법으로 ‘고정 회의 시간’도 검토했다\./);
 assert.doesNotMatch(md,/임시|아직 정하지/);assert.match(md,/## 3\. 빈 장\n\n_이 장에 담은 내용이 없어요\._/);
 const alone=outlineMarkdown({sections:[{title:'해결',nodeIds:['s']}]},g,{t});assert.match(alone,/‘팀 회의 시간이 매번 안 맞는다’ 문제를 풀기 위해 투표로 회의 시간을 정한다\./,'a solution without its problem names it');
 for(const format of ['report','ppt']){const p=documentPrompt({format,markdown:md,t});assert.match(p,/<draft>[\s\S]*그래서 투표로[\s\S]*<\/draft>/);assert.match(p,format==='report'?/보고서를 작성하세요/:/발표 슬라이드를 구성하세요/);assert.doesNotMatch(p,/<project-data>/);}
});

test('solution mechanisms explain their own method, remain optional, and preserve earlier elaborations',async()=>{
 const {outlineMarkdown}=await import('../public/outline-markdown.mjs');
 const base=mapping(prepared()),opening={schema:'purpose-v1',answers:[],sharedMappings:[base]},initial=preparationGraph(opening,'problem-solving'),solutions=initial.nodes.filter(n=>n.role==='solution'),agenda=legacy(agendaCards(opening,'problem-solving').find(c=>c.main&&c.targetId===solutions[0].id));
 assert.equal(agenda.roles[0],'mechanism');assert.equal(agenda.modes.mechanism,'optional');
 const d=formDraft(null,null,agenda);d.fields.mechanism='意見を一か所に並べて、同じ基準で比較する';d.fields.technology='Firestore';d.fields.benefit='팀원의 중복 질문이 줄어든다';d.materials=[{text:'비교 화면 설계',target:{role:'mechanism',index:0},blocks:[]}];
 const input=formSubmission(d);assert.doesNotThrow(()=>preparationInput(input.preparation,input.answer));assert.deepEqual(missingPreparation(input.preparation,input.answer,{items:agenda.modes}),[]);
 const model=preparationGraph({...opening,sharedMappings:[base,{...mapping(d,'mechanism'),agenda}]},'problem-solving'),principle=model.nodes.find(n=>n.role==='mechanism');
 assert.ok(model.edges.some(e=>e.from===solutions[0].id&&e.to===principle.id&&e.relation==='explained_by'));assert.ok(!model.edges.some(e=>e.from===solutions[1].id&&e.to===principle.id));assert.equal(principle.evidence[0].material.text,'비교 화면 설계');
 assert.ok(model.edges.some(e=>e.from===solutions[0].id&&model.nodes.find(n=>n.id===e.to)?.role==='benefit'),'benefit and mechanism are separate children');
 assert.match(outlineMarkdown({sections:[{title:'변화',nodeIds:[model.nodes.find(n=>n.role==='benefit').id],sourceIds:[]}]},model),/이 방법으로 사용자는/);
 const md=outlineMarkdown({sections:[{title:'해결 과정',nodeIds:[solutions[0].id,principle.id],sourceIds:[]}]},model);assert.match(md,/해결 원리: 意見を/);assert.doesNotMatch(md,/검증된|입증된/);
 const oldAgenda={...agenda,roles:agenda.roles.filter(r=>r!=='mechanism')},old=formDraft(null,null,oldAgenda);old.fields.technology='기존 입력';const saved=mapping(old,'old');saved.agenda=oldAgenda;
 const before=JSON.stringify(saved),restored=formDraft({content:saved.content,preparation:saved.preparation},null,oldAgenda);assert.ok(!Object.hasOwn(restored.fields,'mechanism'));assert.equal(formSubmission(restored).answer,saved.content);preparationGraph({...opening,sharedMappings:[base,saved]},'problem-solving');assert.equal(JSON.stringify(saved),before);
});

test('a required child is needed under every answered parent, and mentions use the node title',()=>{
 const items={technology:'required',technologyReason:'required'},raw='A\nB\n얻는 것',span=(label,start,end,parent)=>({label,start,end,...(parent===undefined?{}:{parent})});
 const prep=spans=>({schema:AGENDA_SCHEMA,spans});
 assert.deepEqual(missingPreparation(prep([span('technology',0,1),span('technology',2,3),span('technologyReason',4,9,0)]),raw,{items}).map(i=>i.id),['technologyReason']);
 assert.deepEqual(missingPreparation(prep([span('technology',0,1),span('technology',2,3),span('technologyReason',4,9,0),span('technologyReason',4,9,1)]),raw,{items}),[]);
 assert.deepEqual(missingPreparation(prep([span('technology',0,1),span('technologyReason',4,9)]),raw,{items}),[]);
 assert.equal(nodeTitle('## 결정 모으기\n\n긴 본문'),'결정 모으기');assert.equal(nodeTitle('회의 뒤 **결정**을 잃는다. 그래서 모은다.'),'회의 뒤 결정을 잃는다.');
});

test('expected questions are asked as an audience would, and the team document merges question by question',async()=>{
 const {presentationQuestions}=await import('../public/presentation-questions.mjs'),t=(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[mapping(prepared())]},list=presentationQuestions(opening,'problem-solving',{t});
 assert.ok(list.some(q=>/‘결정 시간을 줄인다’라는 변화가 생겼는지 어떻게 측정하나요/.test(q.question)));
 assert.deepEqual(list[0],{id:'extra:summary',question:'이 서비스를 한 문장으로 요약해 주세요.',nodeId:null,claim:null,label:'서비스 요약'},'the one-sentence summary comes first');
 assert.equal(list.filter(q=>q.id.startsWith('extra:burden:')).length,2);assert.equal(list.filter(q=>q.id.startsWith('extra:difference:')).length,2);
 assert.ok(!list.some(q=>q.id.startsWith('question:')),'technology questions only after Jev judged them needed');assert.deepEqual(presentationQuestions(opening,'game',{t}),[]);
 // A session's question opens that session; a template question goes into the document. Unanswered ones are counted.
 const {unansweredQuestions}=await import('../public/presentation-questions.mjs'),{mountQaDocument}=await import('../public/qa-document.mjs');
 assert.ok(list.filter(q=>q.id.startsWith('verify:')).every(q=>q.cardId===q.id));assert.ok(list.filter(q=>q.id.startsWith('extra:')).every(q=>!q.cardId));
 assert.equal(unansweredQuestions(opening,list),list.length,'the badge counts the suggestions it is given (only AI ones in the app since 2026-11-21)');assert.equal(unansweredQuestions(opening),0);
 assert.equal(unansweredQuestions({...opening,dismissedQuestions:[list[0].id],qa:{revision:1,items:[{id:'qa:1',question:'남은 질문',answer:'',from:list[1].id}]}},list),list.length-2+1);
 const qaRoot={innerHTML:'',ownerDocument:null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};
 mountQaDocument(qaRoot,{value:{revision:0,items:[]},suggestions:list,startSession(){},t,esc:String,icon:x=>x});
 assert.match(qaRoot.innerHTML,new RegExp(`data-qa-session="${list.find(q=>q.cardId).id}"`));assert.match(qaRoot.innerHTML,/data-qa-suggestion="extra:[^"]*">[\s\S]*?data-qa-answer/,'template questions are answered in place');assert.match(qaRoot.innerHTML,/무시하기/);
 assert.ok(list.every(q=>q.claim||q.label),'every found question carries a claim look, or its own name (the summary spans every claim)');
 const ignored={innerHTML:'',ownerDocument:null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};mountQaDocument(ignored,{value:{revision:0,items:[]},suggestions:list,dismissed:[list[0].id],startSession(){},t,esc:String,icon:x=>x});assert.match(ignored.innerHTML,new RegExp(`무시한 질문 1개[\\s\\S]*data-qa-restore="${list[0].id}"`));
 const id='c'.repeat(32),data=new Map([['tmgo_profiles/member',{completedAt:1}],['tmgo_profiles/owner',{completedAt:1}],[`tmgo_projects/${id}`,{ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving'}]]);
 const db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value})})};
 const call=(uid,action,input)=>handleWorkspace({auth:{uid},data:{expectedUid:uid,action,input:{projectId:id,...input}}},db,{});
 const a={id:'qa:'+'1'.repeat(8)+'-1111-1111-1111-'+'1'.repeat(12),question:'근거가 있나요?',answer:'',from:list[0].id},b={id:'qa:'+'2'.repeat(8)+'-2222-2222-2222-'+'2'.repeat(12),question:'부담은?',answer:''};
 const first=await call('member','project-data.save',{kind:'qa',expectedRevision:0,value:{items:[a]}});assert.equal(first.qa.revision,1);
 await call('owner','project-data.save',{kind:'qa',expectedRevision:1,value:{items:[{...a,answer:'설문 30명'}]}});
 const merged=await call('member','project-data.save',{kind:'qa',expectedRevision:1,base:[a],value:{items:[a,b]}});assert.deepEqual(merged.qa.items.map(i=>[i.id,i.answer]),[[a.id,'설문 30명'],[b.id,'']]);
 await assert.rejects(call('member','project-data.save',{kind:'qa',expectedRevision:3,value:{items:[{...b,id:'qa:x'}]}}),/예상 질문/);
 assert.deepEqual((await call('member','sources.dismissQuestion',{id:list[1].id})).dismissedQuestions,[list[1].id]);
});


test('the meeting document merges line edits, accepts any member only during the active meeting, and stays in the record',async()=>{
 const {mergeText}=await import('../functions/text-merge.mjs');
 assert.equal(mergeText('a\nb\nc','a\nB\nc','a\nb\nC'),'a\nB\nC');assert.equal(mergeText('a','a\nX','a\nY'),'a\nX\nY');assert.equal(mergeText('a\nb','a\nX','a\nY'),'a\nX\nY');assert.equal(mergeText('a','a','a\nb'),'a\nb');
 const id='e'.repeat(32),data=new Map([['tmgo_profiles/member',{completedAt:1}],['tmgo_profiles/outsider',{completedAt:1}],[`tmgo_projects/${id}`,{ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',openingMeeting:{id:'m1',phase:'active'}}]]);
 const db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value})})};
 const call=(uid,input)=>handleWorkspace({auth:{uid},data:{expectedUid:uid,action:'meetings.notes',input:{projectId:id,meetingId:'m1',...input}}},db,{});
 assert.equal((await call('member',{expectedRevision:0,text:'결정: A안'})).notes.revision,1);
 await call('member',{expectedRevision:1,text:'결정: A안\n남은 질문: 데이터'});
 const merged=await call('member',{expectedRevision:1,base:'결정: A안',text:'참석: 4명\n결정: A안'});assert.equal(merged.notes.text,'참석: 4명\n결정: A안\n남은 질문: 데이터');
 await assert.rejects(call('member',{expectedRevision:0,text:'x'}),/다른 팀원/);await assert.rejects(call('outsider',{expectedRevision:3,text:'x'}),/permission|팀원|참여/);
 await assert.rejects(handleWorkspace({auth:{uid:'member'},data:{expectedUid:'member',action:'meetings.notes',input:{projectId:id,meetingId:'old',expectedRevision:3,text:'x'}}},db,{}),/진행 중인 회의/);
});
test('rebuttals are questions raised on a node, several per node; each is its own 반박 대응 card and its rewrite stays off the shared map',async()=>{
 const {openRebuttals,rebuttalIds}=await import('../functions/evidence-types.mjs');
 const m=mapping(prepared()),target=graph(prepared()).nodes.find(n=>n.role==='effect'),resources={limit:{revision:1,material:{text:'파일럿에서 시간이 줄지 않았다',blocks:[],category:{kind:'limitation',manual:true}}}};
 const opening=rebuttals=>({schema:'purpose-v1',answers:[],sharedMappings:[m],map:{resources,rebuttals,resourceUses:{a:{nodeId:target.id,sourceId:'limit',state:'attached'}}}});
 assert.deepEqual(rebuttalIds(preparationGraph(opening({}),'problem-solving').nodes.find(n=>n.id===target.id)),['limit'],'a 반박과 한계 material is only a hint');
 assert.ok(!agendaCards(opening({}),'problem-solving').some(c=>c.rebuts&&!c.reviewId),'no rebuttal card until someone raises a question (관계 검토 cards are separate, D214)');
 const raised=opening({rb1:{nodeId:target.id,question:'정말 결정 시간이 줄어드나요?',outcome:'discuss'},rb2:{nodeId:target.id,question:'누구의 시간인가요?',outcome:'discuss'},rb3:{nodeId:target.id,question:'q',outcome:'keep'},[target.id]:{question:'예전 반박',outcome:'discuss'}});
 assert.deepEqual(openRebuttals(raised.map.rebuttals,target.id).map(r=>r.id),['rb1','rb2',target.id],'older entries keyed by the node still count');
 const cards=agendaCards(raised,'problem-solving').filter(c=>c.rebuts&&!c.reviewId);assert.deepEqual(cards.map(c=>c.question),['정말 결정 시간이 줄어드나요?','누구의 시간인가요?','예전 반박']);
 const card=cards[0];assert.equal(card.id,'rebut:rb1');assert.equal(card.rebuttalId,'rb1');assert.equal(card.targetId,target.id);assert.equal(card.modes.effect,'required');
 {const {nodeTitle}=await import('../functions/project-types.mjs');assert.equal(nodeTitle('## 우웅ㅇ\n\n> "우웅"'),'우웅ㅇ');assert.equal(card.prompts.effect.values.node,nodeTitle(target.content),'the prompt names the node by its title, not raw Markdown');}
 assert.ok(agendaCards(raised,'problem-solving').some(c=>c.id===`verify:${target.id}`),'other discussions on the node stay');
 const d=formDraft(null,null,card);d.fields.effect='결정 시간을 20% 줄인다';d.stage='ready';const rewrite={...mapping(d,'r'),agenda:card};
 assert.ok(!preparationGraph({...raised,sharedMappings:[m,rewrite]},'problem-solving').nodes.some(n=>n.content==='결정 시간을 20% 줄인다'),'not a node of its own on the shared map');
});
test('raising a rebuttal queues its card without touching the map revision; the author edits or withdraws it',async()=>{
 const m=mapping(prepared()),target=graph(prepared()).nodes.find(n=>n.role==='effect'),id='d'.repeat(32);
 const data=new Map([['tmgo_profiles/member',{completedAt:1}],['tmgo_profiles/owner',{completedAt:1}],['tmgo_profiles/other',{completedAt:1}],[`tmgo_projects/${id}`,{ownerId:'owner',memberIds:['owner','member','other'],projectType:'problem-solving',mapRevision:7,openingSharedMappings:{[m.id]:m}}]]);
 const db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value})})};
 const call=(uid,input)=>handleWorkspace({auth:{uid},data:{expectedUid:uid,action:'map.rebuttal',input:{projectId:id,...input}}},db,{});
 const raised=await call('member',{op:'raise',nodeId:target.id,question:'정말 줄어드나요?'}),rid=Object.keys(raised.map.rebuttals)[0];
 assert.equal(raised.map.revision,7,'the map is unchanged');assert.equal(raised.plan.choices[`rebut:${rid}`],'queued');
 await call('member',{op:'raise',nodeId:target.id,question:'누구에게요?'});assert.equal(Object.keys(data.get(`tmgo_projects/${id}`).mapRebuttals).length,2,'several per node');
 await assert.rejects(call('other',{op:'edit',rebuttalId:rid,question:'x'}),/올린 사람/);
 await call('member',{op:'edit',rebuttalId:rid,question:'정말 시간이 줄어드나요?'});assert.equal(data.get(`tmgo_projects/${id}`).mapRebuttals[rid].question,'정말 시간이 줄어드나요?');
 const gone=await call('owner',{op:'withdraw',rebuttalId:rid});assert.equal(gone.map.rebuttals[rid],undefined);assert.equal(gone.plan.choices[`rebut:${rid}`],undefined);
 await assert.rejects(call('member',{op:'raise',nodeId:target.id,question:'  '}),/재논의 질문/);
});
