import {test} from 'node:test';
import assert from 'node:assert/strict';
import {agendaCandidates,agendaContext,recommendAgendas,solveAgendaSelection} from '../functions/agenda-recommendations.mjs';
import {agendaCards,currentRecommendations,agendaConstraints} from '../functions/agendas.mjs';
import {preparationGraph} from '../functions/preparation-graph.mjs';
import {formDraft,formSubmission} from '../public/preparation-form.mjs';
import {handleWorkspace} from '../functions/workspace.mjs';
import {renderAgendaDeck} from '../public/agenda-deck.mjs';
const saved=(draft,id='a',agenda)=>{draft.stage='ready';const p=formSubmission(draft);return {id,roundId:id,revision:1,uid:'do-not-send-contact',content:p.answer,preparation:p.preparation,decision:{status:'accepted'},...(agenda?{agenda}:{})};};
function fixture(){const d=formDraft();Object.assign(d.fields,{problem:'팀 회의의 결정이 누락된다',solution:'결정 알림을 보낸다',effect:'팀의 다음 행동을 공유한다'});d.materials=[{text:'팀원 설문',category:{kind:'support',manual:true},target:{role:'problem',index:0},blocks:[{kind:'file',file:{path:'private-storage-path',name:'survey.pdf',size:10,type:'application/pdf'}}]}];return {schema:'purpose-v1',sharedMappings:[saved(d)],answers:[],map:{revision:2},board:{revision:3,conditions:[{id:'condition:a',text:'개발 기간 3주'}],events:[]},history:[],plan:{revision:1,choices:{}}};}
const model=(scores,seen=[])=>async(url,init)=>{const request=JSON.parse(init.body);seen.push({url,request});return {ok:true,text:async()=>JSON.stringify({model:'jev-1.13.0',answers:Object.fromEntries(Object.keys(request.questions).map(k=>[k,{type:'noul',noul:typeof scores==='function'?scores(k):scores}]))})};};

test('CRISPER/Jev ranks actionable uncovered agendas and deduplicates each subject without changing the graph',async()=>{
 const opening=fixture(),before=structuredClone(opening),seen=[];
 const result=await recommendAgendas(opening,'problem-solving','test-only',model(k=>!k.startsWith('covered')?.95:.05,seen));
 assert.ok(result.cards.length>0&&result.cards.length<=5);assert.equal(new Set(result.cards.map(c=>agendaCandidates(opening,'problem-solving').find(x=>x.id===c.id).domain+':'+(agendaCandidates(opening,'problem-solving').find(x=>x.id===c.id).scopeId||'')+':'+(agendaCandidates(opening,'problem-solving').find(x=>x.id===c.id).targetId||'project'))).size,result.cards.length);
 assert.equal(result.model,'jev-1.13.0');assert.equal(result.fallback,false);assert.ok(result.trace.flat().some(s=>s.op==='judge'&&s.status==='ok'));assert.deepEqual(opening,before);
 assert.ok(seen.every(s=>s.url==='https://api.typesafe.ai/v1/systemone'&&s.request.state.nodes.length<=32&&Object.keys(s.request.questions).length<=16));
 assert.ok(!JSON.stringify(seen).includes('private-storage-path'));assert.ok(!JSON.stringify(seen).includes('do-not-send-contact'));
 assert.ok(seen.some(s=>JSON.stringify(s.request.state).includes('support')));assert.ok(seen.some(s=>JSON.stringify(s.request.state).includes('개발 기간 3주')));
});
test('already covered, irrelevant and ambiguous scores never turn into recommendations',async()=>{
 for(const scores of [()=>.5,k=>k.startsWith('covered')?.95:.95,()=>.05]){const r=await recommendAgendas(fixture(),'problem-solving','test-only',model(scores));assert.deepEqual(r.cards,[]);assert.equal(r.fallback,false);}
});
test('failed model I/O falls back only to explicit holes, and the fallback is marked honestly',async()=>{
 const opening=fixture(),g=preparationGraph(opening,'problem-solving'),s=g.nodes.find(n=>n.role==='solution');opening.map.removals={[s.id]:{by:'owner'}};
 opening.board=null;const result=await recommendAgendas(opening,'problem-solving',null,()=>{throw Error('must not send without a key');});
 assert.equal(result.fallback,true);assert.equal(result.model,null);assert.ok(result.cards.length);assert.ok(result.cards.every(c=>c.origin==='structure'&&c.id.startsWith('gap:')));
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
 await assert.rejects(handleWorkspace(req('member'),f.db,services),/소유자/);assert.equal(calls,0);await assert.rejects(handleWorkspace(req(),f.db,services),/바뀌었어요/);assert.equal(f.project.agendaRecommendations,undefined);
 f.project.mapRevision=0;services.recommendAgendas=async()=>({cards:[{id:'forged',reason:'x',score:.9,origin:'jev'}]});await assert.rejects(handleWorkspace(req(),f.db,services),/추천 결과/);
 services.recommendAgendas=async()=>{f.project.memberIds=[];return {cards:[]};};await assert.rejects(handleWorkspace(req(),f.db,services),/팀원/);
});
test('rename is owner-only and revision-checked, preserving all project contents',async()=>{
 const f=database({name:'원래 이름',openingAnswers:{private:'보존'},openingMeetings:{history:'보존'}}),req=(uid,name='새 이름',revision=0)=>({auth:{uid},data:{action:'projects.rename',expectedUid:uid,input:{projectId:f.id,name,expectedRevision:revision}}});
 await assert.rejects(handleWorkspace(req('member'),f.db),/소유자/);for(const name of [' ','a'.repeat(101),null])await assert.rejects(handleWorkspace(req('owner',name),f.db));
 const result=await handleWorkspace(req('owner',' 새 이름 '),f.db);assert.equal(result.project.name,'새 이름');assert.equal(result.project.accessRevision,1);const p=f.data.get(`tmgo_projects/${f.id}`);assert.deepEqual(p.openingAnswers,{private:'보존'});assert.deepEqual(p.openingMeetings,{history:'보존'});
 await assert.rejects(handleWorkspace(req('owner','덮어쓸 이름'),f.db),/바뀌었습니다/);
});
test('recommendations expire when graph, schedule or meeting changes and the deck offers a manual path',()=>{
 const opening=fixture();opening.agendaRecommendations={programVersion:3,outlineRevision:0,cards:[{id:'main:problem-definition',reason:'검토할 내용',score:.9,origin:'jev'}],mapRevision:2,boardRevision:3,meetingRevision:0,meetingId:null};assert.ok(currentRecommendations(opening));
 const html=renderAgendaDeck({opening,cards:agendaCards(opening,'problem-solving'),owner:true,t:x=>x,esc:String,icon:()=>''});assert.match(html,/agendas-recommend/);assert.match(html,/직접 고르기/);assert.match(html,/검토할 내용/);
 for(const key of ['map','board']){opening[key].revision++;assert.equal(currentRecommendations(opening),false);opening[key].revision--;}
 opening.meeting={id:'new',revision:0};assert.equal(currentRecommendations(opening),false);
});

test('successful recommendations cache by state, explicit refresh reruns, and returned metadata does not choose an agenda',async()=>{
 const f=database({name:'이름'}),req=(extra={})=>({auth:{uid:'owner'},data:{action:'agendas.recommend',expectedUid:'owner',input:{projectId:f.id,expectedRevision:0,boardRevision:0,meetingRevision:0,planRevision:0,...extra}}});let calls=0;
 const services={recommendAgendas:async()=>{calls++;return {cards:[{id:'main:problem-definition',reason:'검토할 내용',score:.9,origin:'jev'}],model:'jev-1.13.0',programId:'agenda-priority',programVersion:3,fallback:false,evaluated:1,available:1};}};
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
 const html=renderAgendaDeck({cards:[{id:'test',role:'solution',title:'논의',question:'<img src=x>',reason:'<script>x</script>',source:'본문',recommended:true}],owner:true,t:x=>x,esc:x=>String(x).replaceAll('<','&lt;').replaceAll('>','&gt;'),icon:()=>''});assert.doesNotMatch(html,/<script>|<img/);assert.match(html,/&lt;img/);
});

test('large maps can continue to the next bounded window instead of permanently ignoring later options',async()=>{
 const opening=fixture(),base=opening.sharedMappings[0];opening.sharedMappings=Array.from({length:25},(_,i)=>({...structuredClone(base),id:'b'+i,roundId:'b'+i}));const seen=[];
 const first=await recommendAgendas(opening,'problem-solving','test-only',model(k=>!k.startsWith('covered')?.9:.1,seen));assert.equal(first.nextOffset,16);const nextSeen=[];
 const next=await recommendAgendas(opening,'problem-solving','test-only',model(k=>!k.startsWith('covered')?.9:.1,nextSeen),first.nextOffset);assert.equal(next.candidateOffset,16);assert.equal(next.evaluated,16);assert.ok(nextSeen.length<=4);assert.notDeepEqual(nextSeen.map(x=>x.request.state),seen.map(x=>x.request.state));
});

test('explicit constraints can block a real gap, and an unknown constraint reading never becomes a fact',async()=>{
 const o=fixture(),solution=preparationGraph(o,'problem-solving').nodes.find(n=>n.role==='solution');o.map.removals={[solution.id]:{by:'owner'}};
 for(const fit of [.05,.5]){const r=await recommendAgendas(o,'problem-solving','test',model(k=>k.startsWith('fit')?fit:k.startsWith('needed')?.95:.05));assert.deepEqual(r.cards,[]);assert.ok(r.solver.decisions.some(d=>d.blockedBy.includes(fit===.5?'fit-unknown':'fit')));}
 const failed=await recommendAgendas(o,'problem-solving',null);assert.deepEqual(failed.cards,[]);assert.equal(failed.fallback,true);
});
test('binary selection finds a feasible optimum and explains exclusivity, uncertainty and the count bound',()=>{
 const options=[{id:'a',group:'same',score:1,blocked:[]},{id:'b',group:'same',score:.9,blocked:[]},{id:'c',group:'other',score:.8,blocked:[]},{id:'d',group:'third',score:.7,blocked:[]},{id:'x',group:'fourth',score:10,blocked:['fit-unknown']}];
 const r=solveAgendaSelection(options,2);assert.deepEqual(r.selected.map(c=>c.id),['a','c']);assert.equal(r.objective,1.8);assert.deepEqual(r.decisions.find(d=>d.id==='b').blockedBy,['unique']);assert.deepEqual(r.decisions.find(d=>d.id==='d').blockedBy,['capacity']);assert.deepEqual(r.decisions.find(d=>d.id==='x').blockedBy,['fit-unknown']);
 const brute=[];for(let mask=0;mask<1<<options.length;mask++){const picked=options.filter((c,i)=>mask>>i&1);if(picked.length<=2&&picked.every(c=>!c.blocked.length)&&new Set(picked.map(c=>c.group)).size===picked.length)brute.push(picked.reduce((s,c)=>s+c.score,0));}assert.equal(r.objective,Math.max(...brute));assert.throws(()=>solveAgendaSelection(Array(17).fill(options[0])));
});
test('document composition is its own domain, shares semantic claims and slide order, and opens slides rather than a meeting',async()=>{
 const o=fixture();o.outline={revision:2,sections:[{title:'문제',memo:'결정이 누락된다',nodeIds:[],sourceIds:[]}]};o.today='2026-10-26';o.board.events=[{id:'event:old',date:'2026-10-25',title:'지난 회의'},{id:'event:next',date:'2026-10-28',title:'발표'}];
 const c=agendaCandidates(o,'problem-solving').find(c=>c.action==='outline');assert.equal(c.domain,'composition');const state=agendaContext(o,[c],'problem-solving');assert.match(JSON.stringify(state),/2026-10-26.*Asia\/Seoul/);assert.match(JSON.stringify(state),/결정이 누락된다/);assert.ok(!agendaConstraints(o).some(c=>c.id==='event:old'));
 const html=renderAgendaDeck({cards:[c],opening:o,owner:true,t:x=>x,esc:String,icon:()=>''});assert.match(html,/agenda-outline/);assert.doesNotMatch(html,/data-id="compose:outline"/);assert.match(html,/agenda-glyph/);assert.doesNotMatch(html,/discussion-kind/);
 const f=database({openingSharedMappings:Object.fromEntries(o.sharedMappings.map(m=>[m.id,m])),agendaPlan:{revision:0,choices:{}}});await assert.rejects(handleWorkspace({auth:{uid:'owner'},data:{action:'agendas.choose',expectedUid:'owner',input:{projectId:f.id,cardId:'compose:outline',choice:'queued',expectedRevision:0}}},f.db),/안건을 다시/);
});
test('recommendations expire when slide structure or service calendar changes',()=>{
 const o=fixture();o.agendaRecommendations={programVersion:3,outlineRevision:0,cards:[],mapRevision:2,boardRevision:3,meetingRevision:0,meetingId:null};assert.equal(currentRecommendations(o),true);o.outline={revision:1};assert.equal(currentRecommendations(o),false);o.outline=null;o.agendaRecommendations.today='2020-01-01';assert.equal(currentRecommendations(o),false);
});

test('future discussions are view-only, replace rather than duplicate gaps, and use KINEXIN layout and panel declarations',async()=>{
 const {futureDiscussionGraph,sharedGraph,edgeDirection}=await import('../public/workspace-graph.mjs');const {discussionDefinition}=await import('../functions/project-types.mjs');
 const o=fixture(),d=formDraft();d.fields.problem='함께 정한 내용을 놓친다';d.fields.effect='결정을 공유한다';o.sharedMappings=[saved(d)];const graph=sharedGraph(o,'problem-solving'),before=structuredClone({o,graph}),future=futureDiscussionGraph(graph,o,'problem-solving'),gaps=graph.nodes.filter(n=>n.temporary);
 assert.ok(future.nodes.some(n=>n.kind==='future-discussion'));assert.deepEqual({o,graph},before);assert.equal(future.base,graph);
 assert.ok(future.nodes.some(n=>n.futureAgenda?.action==='outline'));
 for(const g of gaps.filter(g=>future.nodes.some(n=>n.futureAgenda?.targetId===g.id)))assert.ok(!future.nodes.some(n=>n.id===g.id));
 for(const e of future.edges){assert.ok(future.nodes.some(n=>n.id===e.from));assert.ok(future.nodes.some(n=>n.id===e.to));if(e.future)assert.ok(['left','right','up','down'].includes(edgeDirection(future,e)));}
 for(const n of future.nodes.filter(n=>n.futureAgenda))assert.deepEqual(n.definition.future,discussionDefinition(n.futureAgenda).future);
 assert.deepEqual(sharedGraph(o,'problem-solving'),graph,'turning the projection off reads only saved claims');
});

test('explicit KINEXIN domains keep their meaning when cards are decorated or restored',async()=>{
 const {agendaDomain,discussionDefinition}=await import('../functions/project-types.mjs');
 for(const domain of ['problem-definition','solution-detail','verification','composition']){const c={id:'test',domain};assert.equal(agendaDomain(c),domain);assert.equal(discussionDefinition(c).domain,domain);}
});

test('an upcoming deliverable and an empty outline are an observed need; Jev still checks compatibility',async()=>{
 const o=fixture();o.today='2026-10-26';o.board.events=[{id:'event:p',date:'2026-10-28',title:'프로토타입 발표'}];
 const answer=model(k=>k.startsWith('fit')?.95:.5),r=await recommendAgendas(o,'problem-solving','test',answer),c=r.cards.find(c=>c.id==='compose:outline');assert.ok(c);assert.ok(c.checks.includes('deliverable'));assert.ok(!c.checks.includes('need'));assert.ok(c.checks.includes('fit'));
 o.outline={sections:[{title:'이미 구성한 장',nodeIds:[]}]};const after=await recommendAgendas(o,'problem-solving','test',answer);assert.ok(!after.cards.some(c=>c.id==='compose:outline'));
 o.outline=null;o.board.events[0].date='2026-10-25';const past=await recommendAgendas(o,'problem-solving','test',answer);assert.ok(!past.cards.some(c=>c.id==='compose:outline'));
});

test('bounded selection agrees with independent exhaustive enumeration across overlapping target groups',()=>{
 for(let seed=0;seed<20;seed++){
  const options=Array.from({length:8},(_,i)=>({id:String(i),group:String((i*7+seed)%5),score:((seed*17+i*13)%100+1)/100,blocked:(seed+i)%7===0?['fit']:[]}));let optimum=0;
  for(let mask=0;mask<256;mask++){const xs=options.filter((_,i)=>mask>>i&1);if(xs.length<=3&&xs.every(c=>!c.blocked.length)&&new Set(xs.map(c=>c.group)).size===xs.length)optimum=Math.max(optimum,xs.reduce((s,c)=>s+c.score,0));}
  const result=solveAgendaSelection(options,3);assert.ok(Math.abs(result.objective-optimum)<1e-9);assert.ok(result.selected.length<=3);assert.equal(new Set(result.selected.map(c=>c.group)).size,result.selected.length);
 }
});
