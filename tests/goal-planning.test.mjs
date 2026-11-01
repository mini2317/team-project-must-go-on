import test from 'node:test';
import assert from 'node:assert/strict';
import {newGoal,goalsInput,goalStates,activeGoal,goalRelevance,goalStamp} from '../functions/goal-planning.mjs';
import {scheduleInput,scheduleOf} from '../functions/schedule.mjs';
import {agendaCandidates,recommendAgendas,agendaProgram} from '../functions/agenda-recommendations.mjs';
import {formDraft,formSubmission} from '../public/preparation-form.mjs';
import {preparationGraph} from '../functions/preparation-graph.mjs';
import {handleWorkspace} from '../functions/workspace.mjs';
import {suggestGoalChecks} from '../functions/goal-suggestions.mjs';
const id='plan:11111111-1111-4111-8111-111111111111',event='event:11111111-1111-4111-8111-111111111111';
function fixture(){const d=formDraft();Object.assign(d.fields,{problem:'팀의 결정을 놓친다',solution:'공유 도구',effect:'결정 누락 감소'});const p={id:'p',uid:'owner',roundId:'r',content:formSubmission(d).answer,preparation:formSubmission(d).preparation,decision:{status:'accepted'}};return {schema:'purpose-v1',sharedMappings:[p],answers:[],map:{revision:2},board:{revision:3,events:[{id:event,title:'발표',date:'2026-11-01'}],conditions:[],goals:[{...newGoal('implementation',id),eventId:event}],focusGoalId:id},today:'2026-10-26',outline:null};}
const model=(seen=[])=>async(_,init)=>{const q=JSON.parse(init.body);seen.push(q);return {ok:true,text:async()=>JSON.stringify({model:'jev-1.13.0',answers:Object.fromEntries(Object.keys(q.questions).map(k=>[k,{type:'noul',noul:k.startsWith('covered')?.05:.95}]))})};};
test('goal input is bounded and rejects forged state, unknown checks and dangling dates',()=>{
 const o=fixture(),g=o.board.goals;assert.deepEqual(goalsInput(g,o.board.events),g);assert.deepEqual(scheduleOf(o.board).goals,g);const {revision,...board}=o.board;assert.ok(scheduleInput(board));
 for(const change of [g=>g[0].checks[0].status='met',g=>g[0].checks[0].type='arbitrary',g=>g[0].eventId='event:missing',g=>g.push(g[0]),g=>g[0].checks[0].confirmation={mapRevision:-1,outlineRevision:0}]){const copy=structuredClone(g);change(copy);assert.equal(goalsInput(copy,o.board.events),null);}
});
test('published decisions, ready content and team confirmation have different goal states',()=>{
 const o=fixture(),before=structuredClone(o),states=goalStates(o)[0];assert.equal(states.checks.find(c=>c.type==='solution').status,'met');assert.equal(states.checks.find(c=>c.type==='implementation').status,'unmet');assert.deepEqual(o,before);
 const custom={...newGoal('custom',id),eventId:event};custom.title='데모';custom.checks[0].text='실제 기기에서 작동을 확인';o.board.goals=[custom];assert.equal(activeGoal(o).checks[0].status,'unknown');custom.checks[0].confirmation=goalStamp(o);assert.equal(activeGoal(o).complete,true);o.map.revision++;assert.equal(activeGoal(o).checks[0].status,'unknown');assert.equal(activeGoal(o).checks[0].stale,true);
 const privateOnly=fixture();privateOnly.mappings=privateOnly.sharedMappings;privateOnly.sharedMappings=[];assert.equal(goalStates(privateOnly)[0].checks.find(c=>c.type==='solution').status,'unmet','draft mappings never fulfill shared goals');
});
test('multiple chosen solutions use the requested all/any scope and content changes invalidate confirmation',()=>{
 const o=fixture(),base=o.sharedMappings[0];const second={...structuredClone(base),id:'p2',uid:'member',roundId:'r2'};second.content=second.content.replace('공유 도구','다른 도구');o.sharedMappings.push(second);const solutions=preparationGraph(o,'problem-solving').nodes.filter(n=>n.role==='solution');
 const agenda={id:'detail',targetId:solutions[0].id,topology:'solution-details-v2',roles:['technology','flow']},d=formDraft(null,null,agenda);Object.assign(d.fields,{technology:'Firebase',flow:'의견 작성 후 비교'});o.sharedMappings.push({id:'detail',uid:'owner',roundId:'detail',agenda,content:formSubmission(d).answer,preparation:formSubmission(d).preparation,decision:{status:'accepted'}});
 const c=o.board.goals[0].checks.find(c=>c.type==='implementation');c.confirmation=goalStamp(o);assert.equal(goalStates(o)[0].checks.find(c=>c.type==='implementation').status,'unmet');c.scope='any';assert.equal(goalStates(o)[0].checks.find(c=>c.type==='implementation').status,'met');
});
test('goal choice changes candidate relevance and dates are calculated outside Jev',async()=>{
 const o=fixture(),seen=[],a=agendaCandidates(o,'problem-solving'),detail=a.find(c=>c.main&&c.targetId);assert.ok(detail.goal.required);assert.equal(detail.goal.days,6);
 const r=await recommendAgendas(o,'problem-solving','test',model(seen));assert.ok(r.cards.length>0&&r.cards.length<=3);assert.ok(seen.every(q=>Object.keys(q.questions).every(k=>!k.startsWith('fit'))));
 const p=agendaProgram(a.slice(0,2));assert.ok(Object.keys(p.steps[1].judge.questions).every(k=>!k.startsWith('fit')));
 o.board.goals[0].checks=[{type:'slides',scope:'all',required:true}];assert.equal(goalRelevance(detail,o).rank,0);assert.ok(agendaCandidates(o,'problem-solving').find(c=>c.action==='outline').goal.rank>0);
 const late=structuredClone(o);late.today='2026-11-03';assert.equal(activeGoal(late).event.date,'2026-11-01');assert.equal(agendaCandidates(late,'problem-solving').find(c=>c.action==='outline').goal.days,-2,'an overdue goal remains visible');
});
test('slide completion requires claims, live content and an explicit team check, not just slide titles',()=>{
 const o=fixture(),check=o.board.goals[0].checks.find(c=>c.type==='slides');o.outline={revision:1,sections:[{title:'문제',nodeIds:[]}]};check.confirmation=goalStamp(o);assert.equal(goalStates(o)[0].checks.find(c=>c.type==='slides').status,'unmet');
 o.outline.sections[0].memo='결정이 누락되므로 공유가 필요하다';o.outline.sections[0].nodeIds=[preparationGraph(o,'problem-solving').nodes.find(n=>n.role==='problem').id];delete check.confirmation;assert.equal(goalStates(o)[0].checks.find(c=>c.type==='slides').status,'unknown');check.confirmation=goalStamp(o);assert.equal(goalStates(o)[0].checks.find(c=>c.type==='slides').status,'met');o.outline.revision++;assert.equal(goalStates(o)[0].checks.find(c=>c.type==='slides').status,'unknown');
});
function database(){const projectId='a'.repeat(32),o=fixture(),project={ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',board:o.board,mapRevision:2};const rows=new Map([['tmgo_profiles/owner',{completedAt:1}],['tmgo_profiles/member',{completedAt:1}],[`tmgo_projects/${projectId}`,project]]),db={doc:path=>({path,get:async()=>({data:()=>structuredClone(rows.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,v)=>rows.set(ref.path,v),update:(ref,v)=>rows.set(ref.path,{...rows.get(ref.path),...v}),create:(ref,v)=>{assert.ok(!rows.has(ref.path));rows.set(ref.path,structuredClone(v));}})};return {projectId,db,rows,read:()=>rows.get(`tmgo_projects/${projectId}`)};}
test('goal writes require owner approval and current revisions; old clients preserve goals',async()=>{
 const f=database(),call=(uid,value,revision=3)=>handleWorkspace({auth:{uid},data:{action:'project-data.save',expectedUid:uid,input:{projectId:f.projectId,kind:'board',value,expectedRevision:revision}}},f.db),board=structuredClone(f.read().board);delete board.revision;board.goals[0].title='다른 목표';
 await assert.rejects(call('member',board),/소유자/);await assert.rejects(call('owner',board,2),/수정/);const c=board.goals[0].checks[0];c.confirmation={mapRevision:1,outlineRevision:0,sharedRevision:0};await assert.rejects(call('owner',board),/바뀌었어요/);delete c.confirmation;
 await call('owner',board);assert.equal(f.read().board.goals[0].title,'다른 목표');await call('member',{events:board.events,conditions:[]},4);assert.equal(f.read().board.goals[0].title,'다른 목표');
});
test('Jev can suggest condition types, but does not save or fulfill them',async()=>{
 const seen=[],r=await suggestGoalChecks('구현 계획 발표','test',model(seen));assert.ok(r.checks.includes('implementation'));assert.ok(seen[0].state.nodes[0].excerpt.includes('구현 계획 발표'));
 const f=database();let called=false;const req=uid=>({auth:{uid},data:{action:'goals.suggest',expectedUid:uid,input:{projectId:f.projectId,title:'발표'}}});await assert.rejects(handleWorkspace(req('member'),f.db,{suggestGoalChecks:async()=>{called=true;return {checks:[]};}}),/소유자/);assert.equal(called,false);
 const before=structuredClone(f.read());assert.deepEqual(await handleWorkspace(req('owner'),f.db,{suggestGoalChecks:async()=>({checks:['slides']})}),{checks:['slides']});assert.deepEqual(f.read(),before);
});
test('a missing prerequisite is recommended before a later goal, without inventing a duration',async()=>{
 const o=fixture();o.sharedMappings=[];o.board.goals[0].checks=[{type:'implementation',scope:'all',required:true}];
 const candidates=agendaCandidates(o,'problem-solving'),first=candidates.find(c=>c.id==='main:problem-definition');assert.ok(first.goal.checks[0].prerequisite);const r=await recommendAgendas(o,'problem-solving',null);assert.ok(r.cards.some(c=>c.id===first.id&&c.origin==='structure'));assert.ok(!JSON.stringify(r).includes('estimatedMinutes'));
});
test('publishing a new meeting invalidates a previous manual check independently of map edits',()=>{
 const o=fixture(),goal={...newGoal('custom',id),eventId:event};goal.title='공통 목표';goal.checks[0].text='결과 확인';goal.checks[0].confirmation=goalStamp(o);o.board.goals=[goal];assert.equal(activeGoal(o).complete,true);o.sharedRevision=1;assert.equal(activeGoal(o).complete,false);
});
test('the team weights decide between goal fit and semantic need, while blocked choices remain excluded',async()=>{
 const {solveAgendaSelection,recommendationParts,reweighAgendas}=await import('../functions/agenda-recommendations.mjs');
 const options=[{id:'goal',score:.5,parts:{goal:1,deadline:.5,need:.5},group:'same',blocked:[],checks:[]},{id:'need',score:1,parts:{goal:0,deadline:0,need:1},group:'same',blocked:[],checks:[]},{id:'blocked',score:1,parts:{goal:1,deadline:1,need:1},group:'other',blocked:['target']}];
 assert.deepEqual(solveAgendaSelection(options,3,{goal:60,deadline:20,need:20}).selected.map(c=>c.id),['goal']);
 assert.deepEqual(solveAgendaSelection(options,3,{goal:10,deadline:10,need:80}).selected.map(c=>c.id),['need']);
 assert.deepEqual(recommendationParts({goal:{checks:[{},{}],open:4,days:7}},.9),{goal:.5,deadline:.75,need:.9});assert.deepEqual(recommendationParts({},.4),{goal:0,deadline:0,need:.4});
 const stored={cards:[],solver:{version:2,limit:3,options}};assert.deepEqual(reweighAgendas(stored,{goal:0,deadline:0,need:100}).cards.map(c=>c.id),['need']);assert.equal(reweighAgendas({solver:{version:1}},{goal:0,deadline:0,need:100}),null);
});
test('a technical review goal does not ask for an unrelated problem or effect verification',()=>{
 const o=fixture();o.board.goals[0].checks=[{type:'feasibility',scope:'all',required:true}];const cards=agendaCandidates(o,'problem-solving');assert.ok(cards.filter(c=>c.id.startsWith('verify:')).every(c=>!c.goal.checks.length));
 const solution=preparationGraph(o,'problem-solving').nodes.find(n=>n.role==='solution'),agenda={id:'detail',targetId:solution.id,topology:'solution-details-v2',roles:['technology','flow']},d=formDraft(null,null,agenda);d.fields.technology='Firebase';d.fields.flow='의견 작성 후 비교';o.sharedMappings.push({id:'detail',uid:'owner',roundId:'detail',agenda,content:formSubmission(d).answer,preparation:formSubmission(d).preparation,decision:{status:'accepted'}});
 const tech=preparationGraph(o,'problem-solving').nodes.find(n=>n.role==='technology'),verify={id:'verify',targetId:tech.id,topology:'verification-v1',roles:['verification','criterion','result']},v=formDraft(null,null,verify);v.fields.verification='작은 프로토타입으로 확인';v.fields.criterion='처리 성공';o.sharedMappings.push({id:'verify',uid:'owner',roundId:'verify',agenda:verify,content:formSubmission(v).answer,preparation:formSubmission(v).preparation,decision:{status:'accepted'}});
 const criterion=preparationGraph(o,'problem-solving').nodes.find(n=>n.role==='criterion');o.map.nodes={'node:result-gap':{role:'result',gap:true,from:[criterion.id],to:[]}};
 const after=agendaCandidates(o,'problem-solving'),gap=after.find(c=>c.role==='result'&&c.fills);assert.ok(gap);assert.equal(gap.reviewRole,'technology');assert.ok(gap.goal.checks.some(c=>c.type==='feasibility'));const c=o.board.goals[0].checks[0];assert.equal(goalStates(o)[0].checks[0].ready,false);o.map.nodes['node:result-gap']={role:'result',content:'이 조건에서는 기술 사용이 불가능함',from:[criterion.id],to:[]};c.confirmation=goalStamp(o);assert.equal(goalStates(o)[0].checks[0].status,'met','review completed does not mean feasibility succeeded');
});

test('project creation stores the selected goal atomically and retries never overwrite later goal changes',async()=>{
 const f=database(),goal=newGoal('proposal',id),input={name:'첫 목표',projectType:'problem-solving',requestId:'11111111-1111-4111-8111-111111111111',preparationGoal:goal};
 const create=value=>handleWorkspace({auth:{uid:'owner'},data:{action:'projects.create',expectedUid:'owner',input:value}},f.db);
 const out=await create(input),path='tmgo_projects/'+out.project.id,created=f.rows.get(path);assert.deepEqual(created.board,{revision:1,events:[],conditions:[],goals:[goal],focusGoalId:goal.id});
 const edited=structuredClone(created.board);edited.goals[0].title='팀이 수정한 목표';delete edited.revision;
 await handleWorkspace({auth:{uid:'owner'},data:{action:'project-data.save',expectedUid:'owner',input:{projectId:out.project.id,kind:'board',expectedRevision:1,value:edited}}},f.db);
 assert.equal((await create(input)).project.id,out.project.id);assert.equal(f.rows.get(path).board.goals[0].title,'팀이 수정한 목표');
 await assert.rejects(create({...input,preparationGoal:{...goal,title:'다른 목표'}}),e=>e.code==='already-exists');
 for(const bad of [{...goal,eventId:'event:missing'},{...goal,checks:[{type:'problem',scope:'all',required:true,confirmation:{mapRevision:0,outlineRevision:0,sharedRevision:0}}]}])await assert.rejects(create({...input,preparationGoal:bad}),e=>e.code==='invalid-argument');
});

test('deliverable names supply a starting plan without completion claims or exposed level settings',async()=>{
 const {deliverableGoal}=await import('../functions/goal-planning.mjs');
 for(const [title,kind] of [['중간 발표','proposal'],['구현 계획 보고서','implementation'],['Prototype presentation','mvp'],['実装計画','implementation']]){
  const g=deliverableGoal(title,id);assert.equal(g.kind,kind);assert.equal(g.title,title);assert.ok(g.checks.every(c=>!c.confirmation));assert.ok(goalsInput([g],[]));
 }
 assert.ok(deliverableGoal('프로토타입 발표',id).checks.some(c=>c.type==='slides'));
});

test('project creation stores connected deliverables and dates atomically and retries cannot replace later edits',async()=>{
 const {deliverableGoal}=await import('../functions/goal-planning.mjs'),f=database(),goal={...deliverableGoal('구현 계획 보고서',id),eventId:event},setup={events:[{id:event,title:goal.title,date:'2026-11-01'}],goals:[goal],focusGoalId:id},input={name:'제출 일정',projectType:'problem-solving',requestId:'22222222-2222-4222-8222-222222222222',initialBoard:setup};
 const create=v=>handleWorkspace({auth:{uid:'owner'},data:{action:'projects.create',expectedUid:'owner',input:v}},f.db);
 const out=await create(input),path='tmgo_projects/'+out.project.id,created=f.rows.get(path);assert.equal(created.board.revision,1);assert.equal(created.board.goals[0].eventId,created.board.events[0].id);
 await create({...input,initialBoard:{...setup,goals:setup.goals.map(g=>Object.fromEntries(Object.entries(g).reverse()))}});
 created.board.events[0].date='2026-11-03';await create(input);assert.equal(f.rows.get(path).board.events[0].date,'2026-11-03');
 const changed=structuredClone(input);changed.initialBoard.events[0].date='2026-11-02';await assert.rejects(create(changed),e=>e.code==='already-exists');
 for(const change of [b=>b.goals[0].eventId='event:missing',b=>b.goals[0].checks[0].confirmation={mapRevision:0,outlineRevision:0,sharedRevision:0},b=>b.route={skipped:['main:x']},b=>b.events[0].date='2026-02-30',b=>b.conditions=[]]){const v=structuredClone(input);change(v.initialBoard);await assert.rejects(create(v),e=>e.code==='invalid-argument');}
 const empty=await create({...input,requestId:'33333333-3333-4333-8333-333333333333',initialBoard:{events:[],goals:[],focusGoalId:null}});assert.deepEqual(f.rows.get('tmgo_projects/'+empty.project.id).board.goals,[]);
});

test('a purpose with no interpretation stays pending rather than inheriting a preset or appearing fulfilled',async()=>{
 const goal={...newGoal('purpose',id),title:'회의에서 결정을 놓치는 일을 줄이고 싶어요'};
 assert.deepEqual(goalsInput([goal],[]),[goal]);assert.deepEqual(goal.checks,[]);const o=fixture();o.board.goals=[{...goal,eventId:event}];assert.equal(goalStates(o)[0].complete,false);assert.equal(goalRelevance({id:'main:problem-definition'},o).rank,0);
 const bad=structuredClone(goal);bad.kind='proposal';assert.equal(goalsInput([bad],[]),null);
 const f=database(),before=structuredClone(f.read()),request={auth:{uid:'owner'},data:{action:'goals.suggest',expectedUid:'owner',input:{title:goal.title}}};
 assert.deepEqual(await handleWorkspace(request,f.db,{suggestGoalChecks:async()=>({checks:['problem','solution']})}),{checks:['problem','solution']});assert.deepEqual(f.read(),before);
 await assert.rejects(handleWorkspace({...request,auth:null},f.db),/로그인/);await assert.rejects(handleWorkspace({...request,data:{...request.data,input:{title:goal.title,projectId:'bad'}}},f.db));
 const seen=[];await suggestGoalChecks(goal.title,'test',model(seen));assert.ok(Object.values(seen[0].questions).every(q=>q.instructions.includes('outcome the team describes')));
});


test('observable unmet goal steps remain available before Jev runs and on a failed semantic request',async()=>{
 const {agendaCards}=await import('../functions/agendas.mjs');const o=fixture();o.board.goals[0].checks=[{type:'implementation',required:true,scope:'all'}];
 const first=agendaCards(o,'problem-solving').find(c=>c.main&&c.targetId);assert.equal(first.recommended,true);
 const result=await recommendAgendas(o,'problem-solving',null);assert.ok(result.cards.some(c=>c.id===first.id&&c.origin==='structure'));assert.deepEqual(o.board.goals[0].checks,[{type:'implementation',required:true,scope:'all'}]);
 o.board.goals[0].checks=[{type:'slides',required:true,scope:'all'}];const slides=await recommendAgendas(o,'problem-solving',null);assert.ok(slides.cards.some(c=>c.id==='compose:outline'&&c.origin==='structure'));
 o.board.goals[0].checks=[];o.sharedMappings=[];const pending=await recommendAgendas(o,'problem-solving',null);assert.ok(pending.cards.some(c=>c.id==='main:problem-definition'));
});

test('the nearest unfinished dated goal takes precedence over a later saved focus, and a project-wide goal no longer steers (D204)',()=>{
 const o=fixture(),global={...newGoal('implementation','global'),eventId:null},late={...newGoal('implementation','late'),eventId:'event:late'},near={...newGoal('proposal','near'),eventId:'event:near'};
 o.board.events=[{id:'event:late',title:'최종 발표',date:'2026-12-04'},{id:'event:near',title:'중간 발표',date:'2026-10-29'}];o.board.goals=[global,late,near];o.board.focusGoalId=late.id;assert.equal(activeGoal(o).id,near.id);
 o.today='2026-11-01';assert.equal(activeGoal(o).id,late.id);o.today='2026-12-05';o.board.focusGoalId=global.id;assert.equal(activeGoal(o).id,late.id);
});


test('an explicit technology review goal recommends the missing review without a semantic model',async()=>{
 const o=fixture(),solution=preparationGraph(o,'problem-solving').nodes.find(n=>n.role==='solution'),agenda={id:'detail',targetId:solution.id,topology:'solution-details-v2',roles:['technology','flow']},d=formDraft(null,null,agenda);d.fields.technology='Firestore';d.fields.flow='의견을 작성하고 비교한다';const input=formSubmission(d);o.sharedMappings.push({id:'detail',uid:'owner',roundId:'detail',agenda,content:input.answer,preparation:input.preparation,decision:{status:'accepted'}});o.board.goals[0].checks=[{type:'feasibility',required:true,scope:'all'}];
 const technology=preparationGraph(o,'problem-solving').nodes.find(n=>n.role==='technology'),r=await recommendAgendas(o,'problem-solving',null);assert.ok(r.cards.some(c=>c.id==='verify:'+technology.id&&c.origin==='structure'));
});


test('a custom goal supplies semantic context without excluding every supported discussion by type',async()=>{
 const o=fixture();o.board.goals[0].checks=[{type:'custom',required:true,scope:'all',text:'팀원이 실제로 사용할 수 있는 시제품'}];const seen=[],r=await recommendAgendas(o,'problem-solving','test',model(seen));assert.ok(r.cards.length);assert.ok(r.solver.decisions.every(d=>!d.blockedBy.includes('goal')));assert.ok(JSON.stringify(seen).includes('팀원이 실제로 사용할 수 있는 시제품'));
});

test('only the owner sets the three recommendation weights, and the stored options are re-ranked without the model',async()=>{
 const {handleWorkspace}=await import('../functions/workspace.mjs'),id='d'.repeat(32);
 const options=[{id:'a',reason:'',score:.2,parts:{goal:1,deadline:0,need:.2},origin:'structure',group:'x',blocked:[],checks:[]},{id:'b',reason:'',score:1,parts:{goal:0,deadline:0,need:1},origin:'jev',group:'x',blocked:[],checks:[]}];
 const data=new Map([['tmgo_profiles/owner',{completedAt:1}],['tmgo_profiles/member',{completedAt:1}],[`tmgo_projects/${id}`,{ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',agendaRecommendations:{cards:[{id:'a'}],solver:{version:2,limit:3,options}}}]]);
 const db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value})})};
 const call=(uid,weights)=>handleWorkspace({auth:{uid},data:{expectedUid:uid,action:'agendas.weights',input:{projectId:id,weights}}},db,{});
 await assert.rejects(call('member',{goal:0,deadline:0,need:100}),/소유자/);await assert.rejects(call('owner',{goal:50,deadline:0,need:40}),/비중/);
 const r=await call('owner',{goal:0,deadline:0,need:100});assert.deepEqual(r.recommendations.cards.map(c=>c.id),['b']);assert.deepEqual(data.get(`tmgo_projects/${id}`).recommendationWeights,{goal:0,deadline:0,need:100});
 const {weightsAt,toPercents}=await import('../public/weight-triangle.mjs');assert.deepEqual(weightsAt(110,16),{goal:100,deadline:0,need:0});assert.deepEqual(weightsAt(204,178),{goal:0,deadline:0,need:100});
 for(const w of [toPercents({goal:1,deadline:1,need:1}),weightsAt(90,120),weightsAt(-50,300)])assert.equal(w.goal+w.deadline+w.need,100);
});
