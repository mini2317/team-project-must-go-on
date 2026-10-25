import {test} from 'node:test';
import assert from 'node:assert/strict';
import {agendaCandidates,agendaContext,recommendAgendas} from '../functions/agenda-recommendations.mjs';
import {agendaCards,currentRecommendations} from '../functions/agendas.mjs';
import {preparationGraph} from '../functions/preparation-graph.mjs';
import {formDraft,formSubmission} from '../public/preparation-form.mjs';
import {handleWorkspace} from '../functions/workspace.mjs';
import {renderAgendaDeck} from '../public/agenda-deck.mjs';
const saved=(draft,id='a',agenda)=>{draft.stage='ready';const p=formSubmission(draft);return {id,roundId:id,revision:1,uid:'do-not-send-contact',content:p.answer,preparation:p.preparation,decision:{status:'accepted'},...(agenda?{agenda}:{})};};
function fixture(){const d=formDraft();Object.assign(d.fields,{problem:'팀 회의의 결정이 누락된다',solution:'결정 알림을 보낸다',effect:'팀의 다음 행동을 공유한다'});d.materials=[{text:'팀원 설문',category:{kind:'support',manual:true},target:{role:'problem',index:0},blocks:[{kind:'file',file:{path:'private-storage-path',name:'survey.pdf',size:10,type:'application/pdf'}}]}];return {schema:'purpose-v1',sharedMappings:[saved(d)],answers:[],map:{revision:2},board:{revision:3,conditions:[{id:'condition:a',text:'개발 기간 3주'}],events:[]},history:[],plan:{revision:1,choices:{}}};}
const model=(scores,seen=[])=>async(url,init)=>{const request=JSON.parse(init.body);seen.push({url,request});return {ok:true,text:async()=>JSON.stringify({model:'jev-1.13.0',answers:Object.fromEntries(Object.keys(request.questions).map(k=>[k,{type:'noul',noul:typeof scores==='function'?scores(k):scores}]))})};};

test('CRISPER/Jev ranks actionable uncovered agendas and deduplicates each subject without changing the graph',async()=>{
 const opening=fixture(),before=structuredClone(opening),seen=[];
 const result=await recommendAgendas(opening,'problem-solving','test-only',model(k=>k.startsWith('needed')?.95:.05,seen));
 assert.ok(result.cards.length>0&&result.cards.length<=5);assert.equal(new Set(result.cards.map(c=>agendaCandidates(opening,'problem-solving').find(x=>x.id===c.id).targetId||'project')).size,result.cards.length);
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
 const result=await recommendAgendas(opening,'problem-solving',null,()=>{throw Error('must not send without a key');});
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
 const r=await recommendAgendas(opening,'problem-solving','test-only',model(k=>k.startsWith('needed')?.8:.1,seen));assert.ok(r.available>16);assert.equal(r.evaluated,16);assert.equal(seen.length,2);assert.ok(!r.cards.some(c=>c.id===queued.id));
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
 const opening=fixture();opening.agendaRecommendations={cards:[{id:'main:problem-definition',reason:'검토할 내용',score:.9,origin:'jev'}],mapRevision:2,boardRevision:3,meetingRevision:0,meetingId:null};assert.ok(currentRecommendations(opening));
 const html=renderAgendaDeck({opening,cards:agendaCards(opening,'problem-solving'),owner:true,t:x=>x,esc:String,icon:()=>''});assert.match(html,/agendas-recommend/);assert.match(html,/직접 고르기/);assert.match(html,/검토할 내용/);
 for(const key of ['map','board']){opening[key].revision++;assert.equal(currentRecommendations(opening),false);opening[key].revision--;}
 opening.meeting={id:'new',revision:0};assert.equal(currentRecommendations(opening),false);
});

test('successful recommendations cache by state, explicit refresh reruns, and returned metadata does not choose an agenda',async()=>{
 const f=database({name:'이름'}),req=(extra={})=>({auth:{uid:'owner'},data:{action:'agendas.recommend',expectedUid:'owner',input:{projectId:f.id,expectedRevision:0,boardRevision:0,meetingRevision:0,planRevision:0,...extra}}});let calls=0;
 const services={recommendAgendas:async()=>{calls++;return {cards:[{id:'main:problem-definition',reason:'검토할 내용',score:.9,origin:'jev'}],model:'jev-1.13.0',programId:'agenda-priority',programVersion:1,fallback:false,evaluated:1,available:1};}};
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
 const first=await recommendAgendas(opening,'problem-solving','test-only',model(k=>k.startsWith('needed')?.9:.1,seen));assert.equal(first.nextOffset,16);const nextSeen=[];
 const next=await recommendAgendas(opening,'problem-solving','test-only',model(k=>k.startsWith('needed')?.9:.1,nextSeen),first.nextOffset);assert.equal(next.candidateOffset,16);assert.equal(next.evaluated,16);assert.equal(nextSeen.length,2);assert.notDeepEqual(nextSeen.map(x=>x.request.state),seen.map(x=>x.request.state));
});
