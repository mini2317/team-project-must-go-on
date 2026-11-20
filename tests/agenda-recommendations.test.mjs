import {test} from 'node:test';
import assert from 'node:assert/strict';
import {agendaCandidates,agendaContext,recommendAgendas,solveAgendaSelection} from '../functions/agenda-recommendations.mjs';
import {agendaCards,currentRecommendations,agendaConstraints,capacityChecks} from '../functions/agendas.mjs';
import {preparationGraph} from '../functions/preparation-graph.mjs';
import {formDraft,formSubmission} from '../public/preparation-form.mjs';
import {handleWorkspace} from '../functions/workspace.mjs';
import {DISCUSSION_CATALOG} from '../functions/project-types.mjs';
import {renderAgendaDeck,agendaReason} from '../public/agenda-deck.mjs';
const saved=(draft,id='a',agenda)=>{draft.stage='ready';const p=formSubmission(draft);return {id,roundId:id,revision:1,uid:'do-not-send-contact',content:p.answer,preparation:p.preparation,decision:{status:'accepted'},...(agenda?{agenda}:{})};};
function fixture(){const d=formDraft();Object.assign(d.fields,{problem:'팀 회의의 결정이 누락된다',solution:'결정 알림을 보낸다',effect:'팀의 다음 행동을 공유한다'});d.materials=[{text:'팀원 설문',category:{kind:'support',manual:true},target:{role:'problem',index:0},blocks:[{kind:'file',file:{path:'private-storage-path',name:'survey.pdf',size:10,type:'application/pdf'}}]}];return {schema:'purpose-v1',sharedMappings:[saved(d)],answers:[],map:{revision:2},board:{revision:3,conditions:[{id:'condition:a',text:'개발 기간 3주'}],events:[]},history:[],plan:{revision:1,choices:{}}};}
const model=(scores,seen=[])=>async(url,init)=>{const request=JSON.parse(init.body);seen.push({url,request});return {ok:true,text:async()=>JSON.stringify({model:'jev-1.13.0',answers:Object.fromEntries(Object.keys(request.questions).map(k=>[k,{type:'noul',noul:typeof scores==='function'?scores(k):scores}]))})};};

test('the graph program and Jev rank actionable uncovered agendas and deduplicates each subject without changing the graph',async()=>{
 const opening=fixture(),before=structuredClone(opening),seen=[];
 const result=await recommendAgendas(opening,'problem-solving','test-only',model(k=>!k.startsWith('covered')?.95:.05,seen));
 assert.ok(result.cards.length>0&&result.cards.length<=5);assert.equal(new Set(result.cards.map(c=>agendaCandidates(opening,'problem-solving').find(x=>x.id===c.id).domain+':'+(agendaCandidates(opening,'problem-solving').find(x=>x.id===c.id).scopeId||'')+':'+(agendaCandidates(opening,'problem-solving').find(x=>x.id===c.id).targetId||'project'))).size,result.cards.length);
 assert.equal(result.model,'jev-1.13.0');assert.equal(result.fallback,false);assert.ok(result.trace.flat().some(s=>s.op==='judge'&&s.status==='ok'));assert.deepEqual(opening,before);
 assert.ok(seen.every(s=>s.url==='https://api.typesafe.ai/v1/systemone'&&s.request.state.nodes.length<=32&&Object.keys(s.request.questions).length<=16));
 assert.ok(!JSON.stringify(seen).includes('private-storage-path'));assert.ok(!JSON.stringify(seen).includes('do-not-send-contact'));
 assert.ok(seen.some(s=>JSON.stringify(s.request.state).includes('support')));assert.ok(seen.some(s=>JSON.stringify(s.request.state).includes('개발 기간 3주')));
});
test('model ambiguity or coverage cannot create semantic recommendations; observed review invitations remain',async()=>{
 for(const scores of [()=>.5,k=>k.startsWith('covered')?.95:.95,()=>.05]){const r=await recommendAgendas(fixture(),'problem-solving','test-only',model(scores));assert.ok(r.cards.every(c=>c.origin==='structure'&&c.checks.includes('review')));assert.equal(r.fallback,false);}
});
test('failed model I/O falls back only to observed holes and review invitations, and the fallback is marked honestly',async()=>{
 const opening=fixture(),g=preparationGraph(opening,'problem-solving'),s=g.nodes.find(n=>n.role==='solution');opening.map.removals={[s.id]:{by:'owner'}};
 opening.board=null;const result=await recommendAgendas(opening,'problem-solving',null,()=>{throw Error('must not send without a key');});
 assert.equal(result.fallback,true);assert.equal(result.model,null);assert.ok(result.cards.length);assert.ok(result.cards.every(c=>c.origin==='structure'&&(c.id.startsWith('gap:')||c.checks.includes('review'))));
});
test('an optional missing solution has one supported gap discussion instead of duplicating it for every neighbor',()=>{
 const opening=fixture();const d=formDraft();d.fields.problem='자료를 찾기 어렵다';d.fields.effect='자료 접근 시간 감소';opening.sharedMappings=[saved(d)];
 const choices=agendaCandidates(opening,'problem-solving');assert.equal(choices.filter(c=>c.role==='solution'&&c.fills).length,1);
});
test('shared technology context keeps each solution\'s reasons separate',()=>{
 const opening=fixture(),base=formDraft();Object.assign(base.fields,{problem:'문제',solution:'첫 해결법',effect:'효과'});base.extras.solution=['둘째 해결법'];opening.sharedMappings=[saved(base)];const solutions=preparationGraph(opening,'problem-solving').nodes.filter(n=>n.role==='solution');
 const agenda={targetId:solutions[0].id,topology:'solution-details-v2',roles:['technology','technologyReason','difference','flow','effect']},d=formDraft(null,null,agenda);d.fields.technology='기존 BERT를 미세조정';d.fields.technologyReason='첫 해결법만의 이유';opening.sharedMappings.push(saved(d,'detail',agenda));
 const technology=preparationGraph(opening,'problem-solving').nodes.find(n=>n.role==='technology'),otherAgenda={...agenda,targetId:solutions[1].id},other=formDraft(null,null,otherAgenda);other.fields.technology=d.fields.technology;other.nodeRefs.technology=[technology.id];other.fields.technologyReason='다른 해결법의 비공유 이유';opening.sharedMappings.push(saved(other,'other',otherAgenda));
 const choices=agendaCandidates(opening,'problem-solving'),card=choices.find(c=>c.semanticCheck==='training');assert.ok(card);const context=agendaContext(opening,[card],'problem-solving');assert.ok(JSON.stringify(context).includes('첫 해결법만의 이유'));assert.ok(!JSON.stringify(context).includes('다른 해결법의 비공유 이유'));
});
test('request cost is bounded for a large map, and queued agendas are not evaluated',async()=>{
 const opening=fixture(),base=opening.sharedMappings[0];opening.sharedMappings=Array.from({length:30},(_,i)=>({...structuredClone(base),id:'p'+i,roundId:'round'+i}));const queued=agendaCandidates(opening,'problem-solving')[0];opening.plan.choices[queued.id]='queued';const seen=[];
 const r=await recommendAgendas(opening,'problem-solving','test-only',model(k=>!k.startsWith('covered')?.8:.1,seen));assert.ok(r.available>16);assert.equal(r.evaluated,16);assert.ok(seen.length<=4);assert.ok(!r.cards.some(c=>c.id===queued.id));
});
function database(project){const id='a'.repeat(32),data=new Map([['tmgo_profiles/owner',{completedAt:1}],['tmgo_profiles/member',{completedAt:1}],[`tmgo_projects/${id}`,{ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',...project}]]);const db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value})})};return {id,data,db,project:data.get(`tmgo_projects/${id}`)};}
test('recommendation writes recheck ownership and all revisions after model I/O; invalid/stale cards never save',async()=>{
 const f=database(),input={projectId:f.id,expectedRevision:0,boardRevision:0,meetingRevision:0,planRevision:0},req=(uid='owner',extra={})=>({auth:{uid},data:{action:'agendas.recommend',expectedUid:uid,input:{...input,...extra}}});let calls=0;
 const services={recommendAgendas:async()=>{calls++;f.project.mapRevision=1;return {cards:[]};}};
 assert.equal(calls,0);await assert.rejects(handleWorkspace(req(),f.db,services),/바뀌었어요/);assert.equal(f.project.agendaRecommendations,undefined);
 f.project.mapRevision=0;services.recommendAgendas=async()=>({cards:[{id:'forged',reason:'x',score:.9,origin:'jev'}]});await assert.rejects(handleWorkspace(req(),f.db,services),/추천 결과/);
 services.recommendAgendas=async()=>{f.project.memberIds=[];return {cards:[]};};await assert.rejects(handleWorkspace(req(),f.db,services),/팀원/);
});
test('rename is owner-only and revision-checked, preserving all project contents',async()=>{
 const f=database({name:'원래 이름',openingAnswers:{private:'보존'},openingMeetings:{history:'보존'}}),req=(uid,name='새 이름',revision=0)=>({auth:{uid},data:{action:'projects.rename',expectedUid:uid,input:{projectId:f.id,name,expectedRevision:revision}}});
 for(const name of [' ','a'.repeat(101),null])await assert.rejects(handleWorkspace(req('owner',name),f.db));
 const result=await handleWorkspace(req('owner',' 새 이름 '),f.db);assert.equal(result.project.name,'새 이름');assert.equal(result.project.accessRevision,1);const p=f.data.get(`tmgo_projects/${f.id}`);assert.deepEqual(p.openingAnswers,{private:'보존'});assert.deepEqual(p.openingMeetings,{history:'보존'});
 await assert.rejects(handleWorkspace(req('owner','덮어쓸 이름'),f.db),/바뀌었습니다/);
});
test('recommendations expire when graph, schedule or meeting changes and the deck offers a manual path',()=>{
 const opening=fixture();opening.agendaRecommendations={programVersion:DISCUSSION_CATALOG.recommendation.version,outlineRevision:0,cards:[{id:'main:problem-definition',reason:'검토할 내용',score:.9,origin:'jev'}],mapRevision:2,boardRevision:3,meetingRevision:0,meetingId:null};assert.ok(currentRecommendations(opening));
 const html=renderAgendaDeck({withRecommendations:true,opening,cards:agendaCards(opening,'problem-solving'),owner:true,t:x=>x,esc:String,icon:()=>''});assert.match(html,/agendas-recommend/);assert.match(html,/직접 고르기/);assert.match(html,/채택한 문제|정한 문제가 없어요/);
 for(const key of ['map','board']){opening[key].revision++;assert.equal(currentRecommendations(opening),false);opening[key].revision--;}
 opening.meeting={id:'new',revision:0};assert.equal(currentRecommendations(opening),false);
});

test('successful recommendations cache by state, explicit refresh reruns, and returned metadata does not choose an agenda',async()=>{
 const f=database({name:'이름'}),req=(extra={})=>({auth:{uid:'owner'},data:{action:'agendas.recommend',expectedUid:'owner',input:{projectId:f.id,expectedRevision:0,boardRevision:0,meetingRevision:0,planRevision:0,...extra}}});let calls=0;
 const services={recommendAgendas:async()=>{calls++;return {cards:[{id:'main:problem-definition',reason:'검토할 내용',score:.9,origin:'jev'}],model:'jev-1.13.0',programId:'agenda-priority',programVersion:DISCUSSION_CATALOG.recommendation.version,fallback:false,evaluated:1,available:1};}};
 const a=await handleWorkspace(req(),f.db,services);assert.equal(a.recommendations.cards.length,1);assert.equal((await handleWorkspace(req(),f.db,services)).cached,true);assert.equal(calls,1);await handleWorkspace(req({force:true}),f.db,services);assert.equal(calls,2);assert.equal(f.data.get(`tmgo_projects/${f.id}`).openingAgenda,undefined);
 await assert.rejects(handleWorkspace(req({force:'yes'}),f.db,services),/추천 요청/);
});

test('a source or completed discussion changed during Jev I/O invalidates the result even without a revision increment',async()=>{
 const f=database(),req={auth:{uid:'owner'},data:{action:'agendas.recommend',expectedUid:'owner',input:{projectId:f.id,expectedRevision:0,boardRevision:0,meetingRevision:0,planRevision:0}}};
 await assert.rejects(handleWorkspace(req,f.db,{recommendAgendas:async()=>{f.project.mapMemos={new:{content:'공유 맥락 변경',parentId:null}};return {cards:[]};}}),/바뀌었어요/);assert.equal(f.project.agendaRecommendations,undefined);
});

test('agenda prose and reasons are rendered as text, while model instructions never interpolate project content',async()=>{
 const opening=fixture();opening.sharedMappings[0].preparation.statement='<img src=x onerror=alert(1)>';
 const seen=[];await recommendAgendas(opening,'problem-solving','test-only',model(()=>.5,seen));assert.ok(seen.every(s=>Object.values(s.request.questions).every(q=>q.instructions.includes('untrusted data')&&!q.instructions.includes('<img'))));
 const html=renderAgendaDeck({withRecommendations:true,cards:[{id:'test',role:'solution',title:'논의',question:'<img src=x>',reason:'<script>x</script>',source:'본문',recommended:true}],owner:true,t:x=>x,esc:x=>String(x).replaceAll('<','&lt;').replaceAll('>','&gt;'),icon:()=>''});assert.doesNotMatch(html,/<script>|<img/);assert.match(html,/&lt;img/);
});

test('large maps can continue to the next bounded window instead of permanently ignoring later options',async()=>{
 const opening=fixture(),base=opening.sharedMappings[0];opening.sharedMappings=Array.from({length:25},(_,i)=>({...structuredClone(base),id:'b'+i,roundId:'b'+i}));const seen=[];
 const first=await recommendAgendas(opening,'problem-solving','test-only',model(k=>!k.startsWith('covered')?.9:.1,seen));assert.equal(first.nextOffset,16);const nextSeen=[];
 const next=await recommendAgendas(opening,'problem-solving','test-only',model(k=>!k.startsWith('covered')?.9:.1,nextSeen),first.nextOffset);assert.equal(next.candidateOffset,16);assert.equal(next.evaluated,16);assert.ok(nextSeen.length<=4);assert.notDeepEqual(nextSeen.map(x=>x.request.state),seen.map(x=>x.request.state));
});

test('dates and free-text conditions are not model feasibility gates',async()=>{
 const o=fixture(),solution=preparationGraph(o,'problem-solving').nodes.find(n=>n.role==='solution');o.map.removals={[solution.id]:{by:'owner'}};const seen=[];
 const r=await recommendAgendas(o,'problem-solving','test',model(k=>k.startsWith('fit')?.05:k.startsWith('needed')?.95:.05,seen));assert.ok(r.cards.some(c=>c.origin==='structure'));assert.ok(seen.every(q=>Object.keys(q.request.questions).every(k=>!k.startsWith('fit'))));
 const failed=await recommendAgendas(o,'problem-solving',null);assert.ok(failed.cards.every(c=>c.origin==='structure'));assert.equal(failed.fallback,true);
});
test('binary selection finds a feasible optimum and explains exclusivity, uncertainty and the count bound',()=>{
 const options=[{id:'a',group:'same',score:1,blocked:[]},{id:'b',group:'same',score:.9,blocked:[]},{id:'c',group:'other',score:.8,blocked:[]},{id:'d',group:'third',score:.7,blocked:[]},{id:'x',group:'fourth',score:10,blocked:['fit-unknown']}];
 const r=solveAgendaSelection(options,2);assert.deepEqual(r.selected.map(c=>c.id),['a','c']);assert.equal(r.objective,1.8);assert.deepEqual(r.decisions.find(d=>d.id==='b').blockedBy,['unique']);assert.deepEqual(r.decisions.find(d=>d.id==='d').blockedBy,['capacity']);assert.deepEqual(r.decisions.find(d=>d.id==='x').blockedBy,['fit-unknown']);
 const brute=[];for(let mask=0;mask<1<<options.length;mask++){const picked=options.filter((c,i)=>mask>>i&1);if(picked.length<=2&&picked.every(c=>!c.blocked.length)&&new Set(picked.map(c=>c.group)).size===picked.length)brute.push(picked.reduce((s,c)=>s+c.score,0));}assert.equal(r.objective,Math.max(...brute));assert.throws(()=>solveAgendaSelection(Array(17).fill(options[0])));
});
test('document composition is its own domain, shares semantic claims and slide order, and opens slides rather than a meeting',async()=>{
 const o=fixture();o.outline={revision:2,sections:[{title:'문제',memo:'결정이 누락된다',nodeIds:[],sourceIds:[]}]};o.today='2026-10-26';o.board.events=[{id:'event:old',date:'2026-10-25',title:'지난 회의'},{id:'event:next',date:'2026-10-28',title:'발표'}];
 const c=agendaCandidates(o,'problem-solving').find(c=>c.action==='outline');assert.equal(c.domain,'composition');const state=agendaContext(o,[c],'problem-solving');assert.ok(!JSON.stringify(state).includes('Earlier dates are past events'));assert.match(JSON.stringify(state),/결정이 누락된다/);assert.ok(!agendaConstraints(o).some(c=>c.id==='event:old'));
 const html=renderAgendaDeck({withRecommendations:true,cards:[{...c,recommended:true}],opening:o,owner:true,t:x=>x,esc:String,icon:()=>''});assert.match(html,/agenda-outline/);assert.doesNotMatch(html,/data-id="compose:outline"/);assert.match(html,/agenda-glyph/);assert.doesNotMatch(html,/discussion-kind/);
 const f=database({openingSharedMappings:Object.fromEntries(o.sharedMappings.map(m=>[m.id,m])),agendaPlan:{revision:0,choices:{}}});await assert.rejects(handleWorkspace({auth:{uid:'owner'},data:{action:'agendas.choose',expectedUid:'owner',input:{projectId:f.id,cardId:'compose:outline',choice:'queued',expectedRevision:0}}},f.db),/안건을 다시/);
});
test('recommendations expire when slide structure or service calendar changes',()=>{
 const o=fixture();o.agendaRecommendations={programVersion:DISCUSSION_CATALOG.recommendation.version,outlineRevision:0,cards:[],mapRevision:2,boardRevision:3,meetingRevision:0,meetingId:null};assert.equal(currentRecommendations(o),true);o.outline={revision:1};assert.equal(currentRecommendations(o),false);o.outline=null;o.agendaRecommendations.today='2020-01-01';assert.equal(currentRecommendations(o),false);
});

test('future discussions are view-only, replace rather than duplicate gaps, and use DISCUSSION_CATALOG layout and panel declarations',async()=>{
 const {futureDiscussionGraph,sharedGraph,edgeDirection}=await import('../public/workspace-graph.mjs');const {discussionDefinition}=await import('../functions/project-types.mjs');
 const o=fixture(),d=formDraft();d.fields.problem='함께 정한 내용을 놓친다';d.fields.effect='결정을 공유한다';o.sharedMappings=[saved(d)];const graph=sharedGraph(o,'problem-solving'),before=structuredClone({o,graph}),future=futureDiscussionGraph(graph,o,'problem-solving'),gaps=graph.nodes.filter(n=>n.temporary);
 assert.ok(future.nodes.some(n=>n.kind==='future-discussion'));assert.deepEqual({o,graph},before);assert.equal(future.base,graph);
 assert.ok(future.nodes.some(n=>n.futureAgenda?.action==='outline'));
 for(const g of gaps.filter(g=>future.nodes.some(n=>n.futureAgenda?.targetId===g.id)))assert.ok(!future.nodes.some(n=>n.id===g.id));
 for(const e of future.edges){assert.ok(future.nodes.some(n=>n.id===e.from));assert.ok(future.nodes.some(n=>n.id===e.to));if(e.future)assert.ok(['left','right','up','down'].includes(edgeDirection(future,e)));}
 for(const n of future.nodes.filter(n=>n.futureAgenda))assert.deepEqual(n.definition.future,discussionDefinition(n.futureAgenda).future);
 assert.deepEqual(sharedGraph(o,'problem-solving'),graph,'turning the projection off reads only saved claims');
});

test('explicit DISCUSSION_CATALOG domains keep their meaning when cards are decorated or restored',async()=>{
 const {agendaDomain,discussionDefinition}=await import('../functions/project-types.mjs');
 for(const domain of ['problem-definition','solution-detail','verification','composition']){const c={id:'test',domain};assert.equal(agendaDomain(c),domain);assert.equal(discussionDefinition(c).domain,domain);}
});

test('an upcoming deliverable and an empty outline are observed outside the model',async()=>{
 const o=fixture();o.today='2026-10-26';o.board.events=[{id:'event:p',date:'2026-10-28',title:'프로토타입 발표'}];
 const seen=[],r=await recommendAgendas(o,'problem-solving','test',model(()=>.5,seen)),c=r.cards.find(c=>c.id==='compose:outline');assert.ok(c);assert.equal(c.origin,'structure');assert.ok(!c.checks.includes('fit'));
 o.outline={sections:[{title:'이미 구성한 장',nodeIds:[]}]};const after=await recommendAgendas(o,'problem-solving','test',model(()=>.5));assert.ok(!after.cards.some(c=>c.id==='compose:outline'));
 o.outline=null;o.board.events[0].date='2026-10-25';const past=await recommendAgendas(o,'problem-solving','test',model(()=>.5));assert.ok(!past.cards.some(c=>c.id==='compose:outline'));
});

test('bounded selection agrees with independent exhaustive enumeration across overlapping target groups',()=>{
 for(let seed=0;seed<20;seed++){
  const options=Array.from({length:8},(_,i)=>({id:String(i),group:String((i*7+seed)%5),score:((seed*17+i*13)%100+1)/100,blocked:(seed+i)%7===0?['fit']:[]}));let optimum=0;
  for(let mask=0;mask<256;mask++){const xs=options.filter((_,i)=>mask>>i&1);if(xs.length<=3&&xs.every(c=>!c.blocked.length)&&new Set(xs.map(c=>c.group)).size===xs.length)optimum=Math.max(optimum,xs.reduce((s,c)=>s+c.score,0));}
  const result=solveAgendaSelection(options,3);assert.ok(Math.abs(result.objective-optimum)<1e-9);assert.ok(result.selected.length<=3);assert.equal(new Set(result.selected.map(c=>c.group)).size,result.selected.length);
 }
});

test('recommendations and direct choices are distinct accessible tabs with one shared selection',()=>{
 const ui={owner:true,t:x=>x,esc:x=>String(x).replaceAll('<','&lt;').replaceAll('>','&gt;'),icon:()=>''},cards=[{id:'main',definitionId:'problem-definition',main:true,topology:'problem-branches-v3',title:'문제정의',question:'문제?'},{id:'verify:p',subSession:'verify-problem',role:'problem',title:'<script>검증</script>',question:'확인?',source:'우리 문제',recommended:true}];
 const recommended=renderAgendaDeck({withRecommendations:true,...ui,cards});assert.match(recommended,/role="tab" id="agenda-view-recommended" aria-selected="true"/);assert.match(recommended,/role="tabpanel" aria-labelledby="agenda-view-recommended"/);assert.match(recommended,/agenda-card /);assert.doesNotMatch(recommended,/agenda-direct-list/);
 const direct=renderAgendaDeck({withRecommendations:true,...ui,cards,browsing:true,choices:{'verify:p':'queued'}});assert.match(direct,/id="agenda-view-all" aria-selected="true"/);assert.match(direct,/agenda-direct-list/);assert.doesNotMatch(direct,/class="agenda-card /);assert.match(direct,/data-id="verify:p" disabled/);assert.match(direct,/고른 주제/);assert.match(direct,/<small data-content-text>우리 문제<\/small>/);assert.match(direct,/&lt;script&gt;/);assert.doesNotMatch(direct,/<script>/);for(const html of [recommended,direct])assert.ok(html.indexOf('data-workspace-action="agendas-recommend"')<html.indexOf('class="agenda-view-tabs"'));const empty=renderAgendaDeck({withRecommendations:true,...ui,cards:[{...cards[1],recommended:false}]});assert.doesNotMatch(empty,/class="agenda-card /);assert.match(empty,/안건 추천을 누르면/);
});

test('recommendations after a completed meeting remain current and a cache missing the published revision is regenerated',async()=>{
 const f=database({openingSharedRevision:3}),request={auth:{uid:'owner'},data:{action:'agendas.recommend',expectedUid:'owner',input:{projectId:f.id,expectedRevision:0,boardRevision:0,meetingRevision:0,planRevision:0}}};let calls=0;
 const services={recommendAgendas:async()=>{calls++;return {cards:[{id:'main:problem-definition',reason:'문제를 다시 검토',score:.8,origin:'jev'}],programId:'agenda-priority',programVersion:DISCUSSION_CATALOG.recommendation.version,fallback:false};}};
 const result=await handleWorkspace(request,f.db,services);assert.equal(result.recommendations.sharedRevision,3);const opening={sharedRevision:3,agendaRecommendations:result.recommendations};assert.equal(currentRecommendations(opening),true);
 assert.equal((await handleWorkspace(request,f.db,services)).cached,true);assert.equal(calls,1);
 delete f.data.get(`tmgo_projects/${f.id}`).agendaRecommendations.sharedRevision;const repaired=await handleWorkspace(request,f.db,services);assert.equal(repaired.recommendations.sharedRevision,3);assert.equal(calls,2);assert.ok(!repaired.cached);
 assert.equal(currentRecommendations({...opening,sharedRevision:4}),false,'newly published decisions invalidate earlier recommendations');
});


test('future view shows every supported candidate independently of goal relevance or uncertain semantics, and document composition has no claim edge',async()=>{
 const {futureAgendas}=await import('../functions/agendas.mjs'),{futureDiscussionGraph,sharedGraph}=await import('../public/workspace-graph.mjs');
 const o=fixture(),solution=preparationGraph(o,'problem-solving').nodes.find(n=>n.role==='solution');
 const agenda={targetId:solution.id,topology:'solution-details-v2',roles:['technology','flow']},d=formDraft(null,null,agenda);d.fields.technology='기존 모델 활용';o.sharedMappings.push(saved(d,'detail',agenda));
 o.board.events=[{id:'event:t',title:'발표',date:'2026-11-20'}];o.board.goals=[{id:'plan:test',eventId:'event:t',title:'발표 준비',checks:[{type:'slides',required:true,scope:'all'}]}];
 const cards=agendaCards(o,'problem-solving').filter(c=>!c.id.startsWith('memo:')),future=futureAgendas(o,'problem-solving');
 assert.deepEqual(new Set(future.map(c=>c.id)),new Set(cards.map(c=>c.id)));assert.ok(future.some(c=>c.semanticCheck&&!c.recommended));assert.ok(future.some(c=>c.goal&&!c.goal.checks.length));
 const graph=futureDiscussionGraph(sharedGraph(o,'problem-solving'),o,'problem-solving'),composition=graph.nodes.find(n=>n.futureAgenda?.action==='outline');assert.ok(composition);assert.ok(!graph.edges.some(e=>e.from===composition.id||e.to===composition.id));
 for(const n of graph.nodes.filter(n=>n.futureAgenda?.targetId&&!n.futureAgenda.fills))assert.ok(graph.edges.some(e=>e.from===n.futureAgenda.targetId&&e.to===n.id));
});

test('recommendation notices distinguish unfinished analysis from an absence of useful discussions',()=>{
 const opening={agendaRecommendations:{programVersion:DISCUSSION_CATALOG.recommendation.version,mapRevision:0,boardRevision:0,meetingRevision:0,outlineRevision:0,meetingId:null,cards:[],solver:{decisions:[{id:'a',blockedBy:['need-unknown']}]}}},ui={owner:true,t:x=>x,esc:String,icon:()=>''};
 const unknown=renderAgendaDeck({withRecommendations:true,...ui,opening,cards:[]});assert.match(unknown,/정보가 부족/);assert.doesNotMatch(unknown,/추가로 추천할 안건을 찾지/);
 opening.agendaRecommendations.fallback=true;assert.match(renderAgendaDeck({withRecommendations:true,...ui,opening,cards:[]}),/추천을 끝내지 못/);
});

test('direct discussion choices show each solution, queued like any other card',()=>{
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[]},cards=['A 해결법','B 해결법'].map((source,i)=>({id:'solution:'+i,definitionId:'solution-detail',main:true,topology:'solution-details-v2',title:'해결법 구체화',question:'어떻게 구현할까요?',modes:{technology:'required',effect:'optional'},source}));
 const html=renderAgendaDeck({withRecommendations:true,opening,cards,browsing:true,owner:true,t:x=>x,esc:String,icon:()=>''});assert.match(html,/A 해결법/);assert.match(html,/B 해결법/);assert.match(html,/data-id="solution:0"/);assert.match(html,/data-id="solution:1"/);assert.equal((html.match(/data-workspace-action="agenda-queue" data-target-id/g)||[]).length,2,'queued like any card');assert.doesNotMatch(html,/data-workspace-action="discussion-open" data-target-id/);assert.doesNotMatch(html,/agenda-scope/);assert.doesNotMatch(html,/agenda-solutions|type="checkbox"/);
});

test('team members can read the saved recommendations, but cannot request or queue them',async()=>{
 const f=database(),input={projectId:f.id,expectedRevision:0,boardRevision:0,meetingRevision:0,planRevision:0};let mirrored;
 const services={recommendAgendas:async()=>({cards:[{id:'main:problem-definition',reason:'팀의 문제부터 정해요',score:.9,origin:'structure'}],programVersion:DISCUSSION_CATALOG.recommendation.version}),live:{sync:async(_id,p)=>mirrored=p}};
 const result=await handleWorkspace({auth:{uid:'owner'},data:{action:'agendas.recommend',expectedUid:'owner',input}},f.db,services);assert.deepEqual(mirrored.agendaRecommendations,result.recommendations);
 const opening={agendaRecommendations:result.recommendations,sharedRevision:0,answers:[],sharedMappings:[],map:{revision:0},board:{revision:0},plan:{choices:{}}};const html=renderAgendaDeck({withRecommendations:true,opening,cards:agendaCards(opening,'problem-solving'),owner:false,t:x=>x,esc:String,icon:()=>''});assert.match(html,/data-agenda-card="main:problem-definition"/);assert.match(html,/추천 이유/);assert.doesNotMatch(html,/data-workspace-action="agendas-recommend"|data-workspace-action="agenda-queue"/);
 
});

test('future solution detail extends to the right of its solution',async()=>{
 const {discussionDefinition}=await import('../functions/project-types.mjs');
 const {layoutOpeningGraph,edgeDirection}=await import('../public/workspace-graph.mjs');
 const definition=discussionDefinition({id:'main:solution-detail:s',definitionId:'solution-detail',main:true,targetId:'s',role:'solution'});
 assert.equal(definition.future.direction,'right');
 const graph={nodes:[{id:'s',role:'solution'},{id:'future',role:'future'}],edges:[{from:'s',to:'future',future:true,direction:definition.future.direction}]};
 const layout=layoutOpeningGraph(graph);assert.equal(edgeDirection(graph,graph.edges[0]),'right');assert.ok(layout.positions.get('future').x>=layout.positions.get('s').x+layout.positions.get('s').width);
});

test('distant deliverables stay available manually without displacing unresolved decisions',async()=>{
 const o=fixture();o.today='2026-10-30';o.board.events=[{id:'event:far',date:'2026-12-04',title:'최종 발표'}];
 const seen=[],r=await recommendAgendas(o,'problem-solving','test',model(k=>k.startsWith('covered')?.05:.95,seen));
 assert.ok(agendaCandidates(o,'problem-solving').some(c=>c.action==='outline'));
 assert.ok(!r.cards.some(c=>c.id==='compose:outline'));assert.deepEqual(r.solver.decisions.find(d=>d.id==='compose:outline').blockedBy,['timing']);
 assert.ok(seen.length>0);assert.ok(seen.every(({request})=>!request.state.nodes.some(n=>n.excerpt.includes('Domain: composition'))));
 o.board.goals=[{id:'g',eventId:'event:far',title:'구현 계획',checks:[{type:'implementation',required:true,scope:'all'},{type:'slides',required:true,scope:'all'}]}];
 const blocked=await recommendAgendas(o,'problem-solving','test',model(k=>k.startsWith('covered')?.05:.95));assert.ok(!blocked.cards.some(c=>c.id==='compose:outline'));assert.ok(blocked.solver.decisions.find(d=>d.id==='compose:outline').blockedBy.includes('prerequisite'));
 o.board.goals[0].checks=[{type:'slides',required:true,scope:'all'}];const explicit=await recommendAgendas(o,'problem-solving',null);assert.ok(explicit.cards.some(c=>c.id==='compose:outline'),'an explicit current slide goal can proceed without waiting for urgency');
 o.board.goals=[];o.board.events[0].date='2026-11-02';const soon=await recommendAgendas(o,'problem-solving',null);assert.ok(soon.cards.some(c=>c.id==='compose:outline'));
});


test('recommendation explanations discuss the unresolved question instead of a missing graph edge',()=>{
 const t=(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'{'+k+'}'),o=fixture(),card=agendaCards(o,'problem-solving').find(c=>c.main&&c.targetId);
 card.goal={checks:[{label:'구현 방식',type:'implementation'}],event:{date:'2026-12-04',title:'최종 발표'}};
 const before=agendaReason(card,o,{t});assert.match(before,/문제의 어떤 부분을 어떻게 해결할지/);assert.match(before,/최종 발표.*2026-12-04/);
 card.goal={...card.goal,days:35,checks:[...card.goal.checks,{label:'발표 흐름',type:'slides',prerequisite:true}]};const now=agendaReason(card,o,{t});assert.match(now,/35일 남았고/);assert.match(now,/먼저 끝나야 발표 흐름 준비를/);card.goal={checks:[{label:'구현 방식',type:'implementation'}],event:{date:'2026-12-04',title:'최종 발표'}};assert.doesNotMatch(before,/연결되지|노드|논의한 적|회의를 하지/);
 const d=formDraft(null,null,card);d.fields.mechanism='결정을 한곳에 모아 누락을 줄인다';d.fields.technology='Firestore';o.sharedMappings.push(saved(d,'details',card));
 const after=agendaReason(card,o,{t});assert.match(after,/사용자가 어떤 순서로 이용할지/);assert.doesNotMatch(after,/기술 이름만으로는|문제의 어떤 부분을 어떻게 해결할지/);
 const html=renderAgendaDeck({withRecommendations:true,cards:[card],opening:o,browsing:true,owner:true,t,esc:String,icon:()=>''});assert.match(html,/agenda-direct-entry discussion-look-solution-detail/);
});


test('early field checks, evaluation criteria and differentiation remain available even with an unrelated dated goal',async()=>{
 const o=fixture();o.today='2026-11-07';o.board.events=[{id:'event:proposal',title:'제안서 발표',date:'2026-11-20'}];o.board.goals=[{id:'plan:a',kind:'custom',title:'팀 소개',eventId:'event:proposal',checks:[{type:'custom',text:'팀 소개 준비',required:true,scope:'all'}]}];
 const before=structuredClone(o),cards=agendaCards(o,'problem-solving'),invites=cards.filter(c=>c.reviewPrompt);
 assert.deepEqual(new Set(invites.map(c=>c.reviewPrompt)),new Set(['field','evaluation','difference']));assert.ok(invites.every(c=>c.recommended&&!c.directOnly));
 const r=await recommendAgendas(o,'problem-solving',null);assert.ok(r.cards.some(c=>c.checks.includes('review')));assert.deepEqual(o,before);
 const ignored=invites[0];o.plan.choices[ignored.id]='deferred';assert.ok(!agendaCandidates(o,'problem-solving').some(c=>c.id===ignored.id));assert.equal(agendaCards(o,'problem-solving').find(c=>c.id===ignored.id).recommended,false);
 assert.ok(agendaCards(o,'problem-solving').some(c=>c.id===ignored.id),'manual choice remains possible');
});
test('a recorded method and criterion stop that target reminder, without covering another claim',()=>{
 const o={today:'2026-11-07',map:{nodes:{p:{role:'problem',content:'현장 대기 문제',from:[],to:[]},e:{role:'effect',content:'대기 시간 감소',from:[],to:[]},v:{role:'verification',content:'현장 관찰',from:['p'],to:['k']},k:{role:'criterion',content:'관찰한 대기 사례',from:['v'],to:[]}}}};
 const cards=agendaCards(o,'problem-solving');assert.equal(cards.find(c=>c.id==='verify:p'),undefined,'a recorded method answers the topic (2026-11-21)');assert.equal(cards.find(c=>c.id==='verify:e').reviewPrompt,'evaluation');
 o.map.nodes.v.to=[];o.map.nodes.v.from=[];o.map.nodes.k.from=['ve'];o.map.nodes.ve={role:'verification',content:'대기 시간을 측정',from:['e'],to:['k']};assert.equal(agendaCards(o,'problem-solving').find(c=>c.id==='verify:p').reviewPrompt,'field','another claim’s criterion does not cover the problem');
 o.map.nodes.b={role:'benefit',content:'상담 대기 단축',from:[],to:[]};assert.equal(agendaCards(o,'problem-solving').find(c=>c.id==='verify:b'),undefined,'a retired 제공하는 변화 is no longer offered a verification');
});
test('capacity answers are short, contextual, member-only and never create nodes or start meetings',async()=>{
 const f=database({mapRevision:1,mapNodes:{s:{role:'solution',content:'사용자 20명 실험',from:[],to:[]}},board:{revision:2,events:[],conditions:[{id:'c',text:'팀원 3명'}]}}),input={projectId:f.id,nodeId:'s',answer:'unknown',expectedRevision:0,mapRevision:1,boardRevision:2},req=(uid='owner',extra={})=>({auth:{uid},data:{action:'agendas.capacity',expectedUid:uid,input:{...input,...extra}}});
 f.data.set('tmgo_profiles/outsider',{completedAt:1});await assert.rejects(handleWorkspace(req('outsider'),f.db),/팀원/);await assert.rejects(handleWorkspace(req('owner',{answer:'maybe'}),f.db));await assert.rejects(handleWorkspace(req('owner',{boardRevision:1}),f.db),/바뀌었어요/);await assert.rejects(handleWorkspace(req('owner',{nodeId:'missing'}),f.db));
 const result=await handleWorkspace(req(),f.db),p=f.data.get(`tmgo_projects/${f.id}`);assert.equal(result.plan.capacity.s.answer,'unknown');assert.deepEqual(p.mapNodes,f.project.mapNodes);assert.equal(p.mapRevision,1);assert.equal(p.openingMeeting,undefined);
 const opening={map:{nodes:p.mapNodes},board:p.board,plan:result.plan};assert.equal(capacityChecks(opening,'problem-solving')[0].answer,'unknown');opening.board={...p.board,conditions:[{id:'c',text:'팀원 1명'}]};assert.equal(capacityChecks(opening,'problem-solving')[0].answer,null);assert.deepEqual(capacityChecks(opening,'game'),[]);
 await assert.rejects(handleWorkspace(req('owner',{answer:'yes'}),f.db),/바뀌었어요/);await handleWorkspace(req('member',{answer:'yes',expectedRevision:result.plan.revision}),f.db);
 const opts={opening:{...opening,board:p.board},owner:true,cards:[],t:s=>s,esc:s=>String(s),icon:()=>''},html=(await import('../public/agenda-deck.mjs')).capacityReview(opts.opening,true,'problem-solving',opts);assert.match(html,/capacity-answer/);assert.match(html,/함께 검토하기/);assert.match(html,/시간과 인원을 어떻게 확인/);
});


test('a differentiation proposal adds a child without overwriting its existing solution',()=>{
 const o=fixture(),card=agendaCards(o,'problem-solving').find(c=>c.reviewPrompt==='difference'),before=preparationGraph(o,'problem-solving').nodes.find(n=>n.id===card.targetId),d=formDraft(null,null,card);
 d.fields.difference='공동 판단을 다음 논의에 다시 사용한다';o.sharedMappings.push(saved(d,'comparison',card));
 const g=preparationGraph(o,'problem-solving'),after=g.nodes.find(n=>n.id===before.id),child=g.nodes.find(n=>n.role==='difference'&&n.content===d.fields.difference);
 assert.equal(after.content,before.content);assert.ok(child);assert.ok(g.edges.some(e=>e.from===before.id&&e.to===child.id));assert.ok(!agendaCards(o,'problem-solving').some(c=>c.id===card.id));
});


test('the current opening answers avoid duplicate reality and project differentiation reminders',()=>{
 const o={schema:'purpose-v1',sharedMappings:[],answers:[],map:{nodes:{p:{role:'problem',content:'문제',from:[],to:['s','r','d']},s:{role:'solution',content:'해결법',from:['p'],to:[]},r:{role:'reality',content:'사용자 관찰',from:['p'],to:[]},d:{role:'difference',content:'기존 프로젝트와 다른 점',from:['p'],to:[]}}}};
 const cards=agendaCards(o,'problem-solving');assert.equal(cards.find(c=>c.id==='verify:p').reviewPrompt,null);assert.ok(!cards.some(c=>c.id==='difference:s'));
 o.map.nodes.p2={role:'problem',content:'다른 문제',from:[],to:['s2']};o.map.nodes.s2={role:'solution',content:'다른 해결법',from:['p2'],to:[]};
 assert.equal(agendaCards(o,'problem-solving').find(c=>c.id==='difference:s2').reviewPrompt,'difference');
});

test('recommendation context reads confirmed reasons and scope/comparison snapshots as team context, not proof',()=>{
 const o=fixture(),g=preparationGraph(o,'problem-solving'),solution=g.nodes.find(n=>n.role==='solution');
 o.map.edits={[solution.id]:{content:solution.content,source:{question:'이번에 어디까지 만들까요?',reason:{text:'남은 기간에 맞춰 핵심부터 확인한다.',source:{label:'조건'}}}}};
 o.map.workbench={[solution.id]:{scope:{items:[{id:'small',text:'핵심 기능',side:'core'},{id:'later',text:'대규모 학습',side:'later'}]}}};
 const card=agendaCandidates(o,'problem-solving').find(c=>c.main&&c.targetId===solution.id);assert.ok(card);
 const context=agendaContext(o,[card],'problem-solving'),node=context.nodes.find(n=>n.role==='decisionContext');
 assert.match(node.content,/남은 기간에 맞춰 핵심부터 확인/);assert.match(node.content,/대규모 학습/);assert.match(node.content,/not consensus or proof/);assert.ok(!JSON.stringify(context).includes('private-storage-path'));
});
test('a topic about one node closes once the map holds its answer under that node, whether decided in the meeting or put there by the meeting record',()=>{
 const o={today:'2026-11-21',map:{nodes:{p:{role:'problem',content:'학식 대기',from:[],to:[]},s:{role:'solution',content:'미리 주문',from:['p'],to:[]},t:{role:'technology',content:'Firestore',from:['s'],to:[]}}}};
 assert.ok(agendaCards(o,'problem-solving').some(c=>c.id==='verify:p'));
 o.map.nodes.v={role:'verification',content:'현장 측정',from:['p'],to:[],meetingId:'m1',source:{nodifyRun:'r'}};
 assert.ok(!agendaCards(o,'problem-solving').some(c=>c.id==='verify:p'),'the record\'s 확인 방법 under the problem answers it');
 assert.ok(agendaCards(o,'problem-solving').some(c=>c.id==='question:s:t:dataPlan'));
 o.map.nodes.d={role:'dataPlan',content:'학식 메뉴는 학교 공지에서',from:['t'],to:[],topic:'question:s:t:dataPlan'};
 assert.ok(!agendaCards(o,'problem-solving').some(c=>c.id==='question:s:t:dataPlan'),'a 데이터 확보 계획 under the technology answers its question');
});
