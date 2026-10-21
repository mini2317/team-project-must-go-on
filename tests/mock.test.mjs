import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createMock,sampleAnalysis,DEMO_EXPERIENCE,sourceTraces,recommendations,paintSpan,selectSpan,fieldsFromSpans,normalizeSpans} from '../public/mock.mjs';

function storage(){const data=new Map();return {data,getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};}
async function fixture(){
  const saved=storage(),mock=createMock(saved),created=await mock.request('projects',{}),id=created.room.id;
  const get=()=>mock.request('',undefined,'POST',id);
  const act=(action,input,method)=>mock.request(action,input,method,id);
  async function prepare(raw=DEMO_EXPERIENCE){
    const s=(await get()).sessions.find(s=>s.status==='open');
    await act('answers',{sessionId:s.id,raw});await act('summarize',{sessionId:s.id});
    const a=(await get()).sessions.find(n=>n.id===s.id).answers[0];
    return act('confirm',{sessionId:s.id,fields:a.candidate.fields,title:raw.slice(0,50),detail:raw,sourceRef:'목업 자료',sourceExcerpt:'가상 관찰'});
  }
  async function finishFirst(){
    await prepare();const s=(await get()).sessions[0];await act('publish',{sessionId:s.id});
    await act('review',{sessionId:s.id,answerId:s.answers[0].id,status:'keep',reason:'체험용 예시',problemTitle:'다음 논의할 질문을 정하기 어렵다'});
    await act('finalize',{sessionId:s.id});return act('finish',{sessionId:s.id});
  }
  return {mock,saved,id,get,act,prepare,finishFirst};
}

test('sample stays explicit and unknown text has honest missing fields',()=>{
  const sample=sampleAnalysis(DEMO_EXPERIENCE);assert.equal(sample.method,'sample');assert.deepEqual(sample.missing,[]);
  for(const span of sample.spans)assert.equal(DEMO_EXPERIENCE.slice(span.start,span.end),span.text);
  const manual=sampleAnalysis('아무 문장이나 입력했다.');assert.equal(manual.method,'rules');assert.deepEqual(manual.spans,[]);assert.equal(manual.missing.length,3);
});
test('first session previews without storing nodes and persists when the map is requested',async()=>{
  const f=await fixture();await f.prepare();let r=await f.get();const s=r.sessions[0];
  await assert.rejects(f.act('finish',{sessionId:s.id}));assert.equal((await f.get()).nodes.length,0);
  await f.act('publish',{sessionId:s.id});assert.equal((await f.get()).nodes.length,0);
  await f.act('review',{sessionId:s.id,answerId:s.answers[0].id,status:'keep',reason:'체험 이유',problemTitle:'논의가 반복됨'});
  r=await f.act('finalize',{sessionId:s.id});assert.equal(r.sessions[0].preview.nodes.length,4);assert.equal(r.nodes.length,0);
  const persisted=JSON.parse(f.saved.data.get('teamflow.mock.v1'));assert.equal(persisted.rooms[0].nodes.length,0);assert.ok(!persisted.rooms[0].sessions[0].preview);
  r=await f.act('finish',{sessionId:s.id});assert.equal(r.nodes.length,4);assert.equal(r.edges.length,3);assert.ok(!r.nodes.some(n=>['solution','evidence','decision'].includes(n.type)));
  const restored=await createMock(f.saved).request('',undefined,'POST',f.id);assert.deepEqual(restored,r);
});
test('exclusion makes no problem and does not need a definition',async()=>{
  const f=await fixture();await f.prepare();const s=(await f.get()).sessions[0];
  await f.act('publish',{sessionId:s.id});await f.act('review',{sessionId:s.id,answerId:s.answers[0].id,status:'exclude',reason:'다른 경험을 검토'});
  const r=await f.act('finish',{sessionId:s.id});assert.deepEqual(r.nodes,[]);assert.equal(r.sessions[0].reviews[0].reason,'다른 경험을 검토');
});
test('confirmed inconvenience becomes the default problem; manual changes remain intact',async()=>{
  const f=await fixture();await f.prepare();let s=(await f.get()).sessions[0];
  let r=await f.act('publish',{sessionId:s.id});s=r.sessions[0];
  assert.equal(s.reviews[0].problemTitle,s.answers[0].candidate.fields.what);
  await f.act('review',{sessionId:s.id,answerId:s.answers[0].id,status:'keep',reason:'이 불편을 다루기로 함'});
  await f.act('finalize',{sessionId:s.id});r=await f.act('finish',{sessionId:s.id});
  assert.equal(r.nodes[0].title,r.nodes.find(n=>n.type==='observation').title);
  const p=r.nodes[0];
  await f.act(`nodes/${p.id}`,{title:'직접 다듬은 문제',detail:p.detail,targetIds:[]},'PATCH');
  r=await f.get();assert.equal(r.nodes[0].title,'직접 다듬은 문제');assert.equal(r.nodes[0].reason,'이 불편을 다루기로 함');
});
test('each node keeps its own editable reason without changing the original session review',async()=>{
  const f=await fixture();let r=await f.finishFirst();const p=r.nodes[0],who=r.nodes.find(n=>n.type==='subject');
  r=await f.act(`nodes/${who.id}`,{title:who.title,detail:who.detail,reason:'이용자 범위를 팀원으로 한정함',targetIds:[p.id]},'PATCH');
  assert.equal(r.nodes.find(n=>n.id===who.id).reason,'이용자 범위를 팀원으로 한정함');assert.equal(r.nodes[0].reason,'체험용 예시');
  assert.equal(r.sessions[0].reviews[0].reason,'체험용 예시');
  r=await f.act('nodes',{type:'solution',title:'회의 질문 제시',detail:'빠진 논의를 안내',reason:'다음 행동을 고르기 위해',targetIds:[p.id]});
  assert.equal(r.nodes.at(-1).reason,'다음 행동을 고르기 위해');
  await assert.rejects(f.act(`nodes/${who.id}`,{title:who.title,detail:who.detail,reason:123,targetIds:[p.id]},'PATCH'));
  assert.equal((await f.get()).nodes.find(n=>n.id===who.id).reason,'이용자 범위를 팀원으로 한정함');
});
test('node positions survive reopening; alignment resets only its visible nodes and invalid moves roll back',async()=>{
  const f=await fixture();let r=await f.finishFirst();const [a,b]=r.nodes;
  r=await f.act('positions',{positions:{[a.id]:{x:900,y:140},[b.id]:{x:62,y:320}}});
  assert.deepEqual((await createMock(f.saved).request('',undefined,'POST',f.id)).positions,r.positions);
  for(const positions of [{missing:{x:2,y:3}},{[a.id]:{x:NaN,y:1}},{[a.id]:{x:-1,y:3}},{[a.id]:{x:Infinity,y:3}},{[a.id]:{x:100001,y:2}},{[a.id]:{x:50,y:60},missing:null}]) {
    await assert.rejects(f.act('positions',{positions}));assert.deepEqual((await f.get()).positions,r.positions);
  }
  r=await f.act('positions',{positions:{[a.id]:null}});assert.deepEqual(r.positions,{[b.id]:{x:62,y:320}});
  r=await f.act('positions',{positions:{[b.id]:null}});assert.deepEqual(r.positions,{});
});
test('a followup session carries its confirmed reason into the new node',async()=>{
  const f=await fixture();let r=await f.finishFirst();const p=r.nodes[0];
  r=await f.act('sessions',{type:'solution',targetId:p.id});const s=r.sessions.at(-1);
  await f.act('answers',{sessionId:s.id,raw:'다음 질문을 제시한다.'});await f.act('summarize',{sessionId:s.id});
  await f.act('confirm',{sessionId:s.id,title:'다음 질문 제시',detail:'빠진 논의에서 질문을 고른다.',reason:'다음 행동 선택을 돕기 위해'});
  r=await f.act('publish',{sessionId:s.id});assert.equal(r.nodes.at(-1).reason,'다음 행동 선택을 돕기 위해');
});
test('evidence attaches to the exact observation, then solution branches from the problem',async()=>{
  const f=await fixture();let r=await f.finishFirst();const p=r.nodes[0],o=r.nodes.find(n=>n.type==='observation');
  const rec=r.recommendations[0];assert.equal(rec.targetId,o.id);assert.equal(rec.type,'evidence');
  r=await f.act('sessions',{type:rec.type,targetId:rec.targetId});let s=r.sessions.at(-1);assert.equal(s.question,rec.question);
  await f.prepare('목업용 관찰 기록');r=await f.act('publish',{sessionId:s.id});const e=r.nodes.at(-1);assert.ok(r.edges.some(edge=>edge.from===e.id&&edge.to===o.id&&edge.relation==='supports'));
  assert.equal(r.recommendations[0].type,'solution');r=await f.act('sessions',{type:'solution',targetId:p.id});s=r.sessions.at(-1);
  await f.prepare('비어 있는 다음 질문을 제시한다.');r=await f.act('publish',{sessionId:s.id});assert.ok(r.edges.some(edge=>edge.from===p.id&&edge.to===r.nodes.at(-1).id&&edge.relation==='considers'));
});
test('example map has separate alternatives, exact evidence and a decision',async()=>{
  const mock=createMock(storage());const {room}=await mock.request('projects',{example:true});
  assert.equal(room.nodes.filter(n=>n.type==='solution').length,2);assert.equal(room.nodes.filter(n=>n.type==='decision').length,1);
  assert.ok(room.edges.some(e=>e.relation==='challenges'));assert.ok(room.nodes.filter(n=>n.type==='evidence').every(n=>n.sourceRef==='목업 예시 자료'));
});
test('invalid links and failed storage do not destroy the previous state',async()=>{
  const f=await fixture();const before=await f.get();await assert.rejects(f.act('nodes',{type:'evidence',title:'잘못된 연결',detail:'설명',targetIds:['missing']}));assert.deepEqual(await f.get(),before);
  f.saved.setItem=()=>{throw new Error('storage full');};await assert.rejects(f.act('answers',{sessionId:before.sessions[0].id,raw:'보존할 답변'}));assert.deepEqual(await f.get(),before);
});
test('artifact allowlist excludes private sources and uses relative versioned entries',async()=>{
  await import('../scripts/build.mjs');
  assert.deepEqual((await readdir('dist')).sort(),['.nojekyll','account.mjs','app.js','dagre.LICENSE.txt','dagre.mjs','differentiation-ui.mjs','differentiation.mjs','evidence-file.mjs','firebase-app.js','firebase-auth.js','firebase-config.mjs','firebase-functions.js','first-session.mjs','graph.mjs','index.html','locale.mjs','meeting.mjs','history.mjs','markdown-preview.mjs','marked.mjs','marked.LICENSE.txt','agenda-deck.mjs','preparation-graph.mjs','agendas.mjs','mock.mjs','preparation-form.mjs','project-types.mjs','qrcode.mjs','style.css','workspace-graph.mjs','workspace.mjs'].sort());
  const html=await readFile('dist/index.html','utf8');const version=html.match(/src="\.\/app\.js\?v=([a-f0-9]{12})"/)[1];assert.ok(html.includes(`href="./style.css?v=${version}"`));
  const app=await readFile('dist/app.js','utf8');for(const module of ['mock.mjs','graph.mjs','evidence-file.mjs','differentiation-ui.mjs','workspace.mjs'])assert.ok(app.includes(`from './${module}?v=${version}'`));assert.ok(!/fetch\(|WebSocket\(|\/api\/|supabase\.js|collaboration\.mjs/.test(app));assert.ok(!app.includes('`/?project='));
  const adaptive=await readFile('dist/differentiation-ui.mjs','utf8');assert.ok(adaptive.includes(`from './differentiation.mjs?v=${version}'`));assert.ok(!/fetch\(|WebSocket\(/.test(adaptive));
  assert.ok(html.includes(`src="./account.mjs?v=${version}"`));
  const account=await readFile('dist/account.mjs','utf8');assert.ok(account.includes(`from './firebase-config.mjs?v=${version}'`));assert.ok(account.includes(`from './locale.mjs?v=${version}'`));
  assert.ok(!/supabase|TYPESAFE_API_KEY|private_key|service_role/i.test(account));
  assert.ok(account.includes(`import('./firebase-app.js?v=${version}')`));assert.ok(account.includes(`import('./firebase-auth.js?v=${version}')`));assert.ok(account.includes(`import('./firebase-functions.js?v=${version}')`));
  const functionsSdk=await readFile('dist/firebase-functions.js','utf8');assert.ok(functionsSdk.includes(`from"./firebase-app.js?v=${version}"`));
  const workspace=await readFile('dist/workspace.mjs','utf8');assert.ok(workspace.includes(`from './account.mjs?v=${version}'`));assert.ok(workspace.includes(`from './project-types.mjs?v=${version}'`));assert.ok(!/firebase-firestore|setDoc|updateDoc/.test(workspace));
  const graphModule=await readFile('dist/workspace-graph.mjs','utf8');assert.ok(graphModule.includes(`from './dagre.mjs?v=${version}'`));assert.ok(!(await readFile('dist/dagre.mjs','utf8')).includes('sourceMappingURL'));
  const authSdk=await readFile('dist/firebase-auth.js','utf8');assert.ok(authSdk.includes(`from"./firebase-app.js?v=${version}"`));assert.ok(!authSdk.includes('from"https://'));
});

test('multiple agendas share a meeting and keep their own drafts and confirmation state',async()=>{
  const f=await fixture();let r=await f.get();const first=r.sessions[0],meeting=r.meetings[0];
  await f.act('answers',{sessionId:first.id,raw:'첫 번째 경험'});
  r=await f.act('sessions',{type:'problem'});const second=r.sessions.at(-1);
  assert.equal(first.meetingId,meeting.id);assert.equal(second.meetingId,meeting.id);
  assert.equal(r.sessions.filter(s=>s.status==='open').length,2);
  await f.act('answers',{sessionId:second.id,raw:'두 번째 경험'});
  r=await f.get();assert.equal(r.sessions[0].answers[0].raw,'첫 번째 경험');assert.equal(r.sessions[1].answers[0].raw,'두 번째 경험');
  await assert.rejects(f.act('close-meeting',{meetingId:meeting.id}));
  for(const session of [first,second]){
    await f.act('summarize',{sessionId:session.id});await f.act('confirm',{sessionId:session.id,fields:{who:'학생',when:'회의',what:'정리가 어려웠다'}});
    await f.act('publish',{sessionId:session.id});const answer=(await f.get()).sessions.find(s=>s.id===session.id).answers[0];
    await f.act('review',{sessionId:session.id,answerId:answer.id,status:'exclude',reason:'이번에 다루지 않음'});await f.act('finish',{sessionId:session.id});
  }
  r=await f.get();assert.equal(r.meetings[0].status,'published');assert.equal(r.nodes.length,0);
  r=await f.act('sessions',{type:'problem'});assert.equal(r.meetings.length,2);assert.notEqual(r.sessions.at(-1).meetingId,meeting.id);
});
test('old sessions migrate without changing original IDs, sources, positions or draft keys',async()=>{
  const f=await fixture();const before=await f.finishFirst(),stored=JSON.parse(f.saved.data.get('teamflow.mock.v1'));
  delete stored.rooms[0].meetings;for(const s of stored.rooms[0].sessions)delete s.meetingId;
  for(const n of stored.rooms[0].nodes)delete n.sourceAnswerId;
  f.saved.setItem('teamflow.mock.v1',JSON.stringify(stored));const oldBytes=f.saved.getItem('teamflow.mock.v1');
  const r=await f.get();assert.equal(f.saved.getItem('teamflow.mock.v1'),oldBytes);assert.equal(r.meetings[0].id,before.sessions[0].id);
  assert.deepEqual(r.nodes,before.nodes.map(({sourceAnswerId,...n})=>n));assert.deepEqual(sourceTraces(r)[0].nodeIds,r.nodes.map(n=>n.id));
  assert.equal(r.sessions[0].id,before.sessions[0].id);assert.deepEqual(r.sessions[0].answers,before.sessions[0].answers);
});
test('source identity keeps identical text separate and refuses ambiguous legacy attribution',()=>{
  const room={sessions:[{id:'s',status:'published',answers:[{id:'a',raw:'같은 글'},{id:'b',raw:'같은 글'}]}],nodes:[{id:'n1',sessionId:'s',source:'같은 글',sourceAnswerId:'a'},{id:'n2',sessionId:'s',source:'같은 글',sourceAnswerId:'b'},{id:'legacy',sessionId:'s',source:'같은 글'}]};
  const traces=sourceTraces(room);assert.deepEqual(traces.map(t=>t.nodeIds),[['n1'],['n2']]);
  room.sessions[0].status='open';assert.deepEqual(sourceTraces(room),[]);
});
test('gap recommendations distinguish absent nodes, a missing alternative, and shared comparison',async()=>{
  const f=await fixture();let r=await f.finishFirst();const p=r.nodes[0];
  assert.ok(r.nodes.every(n=>n.sourceAnswerId===r.sessions[0].answers[0].id));
  assert.ok(r.recommendations.some(x=>x.key===`${p.id}:solution`));
  r=await f.act('nodes',{type:'solution',title:'방법 A',detail:'방법 A 설명',targetIds:[p.id]});const a=r.nodes.at(-1);
  const alternative=r.recommendations.find(x=>x.key===`${p.id}:alternative`);assert.ok(alternative);assert.deepEqual(alternative.contextIds,[p.id,a.id]);
  r=await f.act('nodes',{type:'solution',title:'방법 B',detail:'방법 B 설명',targetIds:[p.id]});const b=r.nodes.at(-1);
  const compare=r.recommendations.find(x=>x.key===`${p.id}:comparison`);assert.deepEqual(compare.targetIds,[a.id,b.id]);assert.equal(compare.gap.edges.length,2);
  r=await f.act('sessions',{type:'decision',targetId:compare.targetId,key:compare.key});const agenda=r.sessions.at(-1);
  assert.deepEqual(agenda.targetIds,[a.id,b.id]);await assert.rejects(f.act('sessions',{type:'decision',targetId:compare.targetId,key:compare.key}));
  await f.prepare('같은 기준으로 A와 B를 비교했으며 A부터 시험한다.');r=await f.act('publish',{sessionId:agenda.id});const d=r.nodes.at(-1);
  assert.ok([a,b].every(n=>r.edges.some(e=>e.from===n.id&&e.to===d.id&&e.relation==='selected_by')));
  assert.ok(!r.recommendations.some(x=>x.key===compare.key));
});
test('invalid agenda recommendations and failed meeting creation preserve stored state',async()=>{
  const f=await fixture();const before=await f.get();await assert.rejects(f.act('sessions',{type:'solution',targetId:'missing'}));
  assert.deepEqual(await f.get(),before);await assert.rejects(f.act('close-meeting',{meetingId:'missing'}));assert.deepEqual(await f.get(),before);
});

test('a completed counter-evidence review stays resolved until its source graph changes',async()=>{
  const saved=storage(),mock=createMock(saved),{room}=await mock.request('projects',{example:true});
  const rec=room.recommendations.find(r=>r.type==='evidence');const act=(action,input,method)=>mock.request(action,input,method,room.id);
  let r=await act('sessions',{type:rec.type,targetId:rec.targetId,key:rec.key});const s=r.sessions.at(-1);
  await act('answers',{sessionId:s.id,raw:'지지·반박 자료를 함께 확인한 기록'});await act('summarize',{sessionId:s.id});
  await act('confirm',{sessionId:s.id,title:'자료의 한계 확인',detail:'관찰 범위가 좁다는 한계를 확인함'});r=await act('publish',{sessionId:s.id});
  assert.ok(!r.recommendations.some(x=>x.key===rec.key));const claim=r.nodes.find(n=>n.id===rec.targetId);
  r=await act(`nodes/${claim.id}`,{title:claim.title,detail:claim.detail+' 수정',targetIds:r.edges.filter(e=>e.to===claim.id&&e.relation==='considers').map(e=>e.from)},'PATCH');
  assert.ok(r.recommendations.some(x=>x.key===rec.key));
});

test('long problem and component content is preserved through confirmation and publication',async()=>{
  const f=await fixture(),s=(await f.get()).sessions[0];
  const what='회의에서 무엇을 논의해야 할지 알기 어렵다. '.repeat(25).trim();
  await f.act('answers',{sessionId:s.id,raw:'팀원들이 회의에서 '+what});await f.act('summarize',{sessionId:s.id});
  let r=await f.act('confirm',{sessionId:s.id,fields:{who:'팀원들',when:'회의',what}});assert.equal(r.sessions[0].answers[0].candidate.title,what);
  r=await f.act('publish',{sessionId:s.id});await f.act('review',{sessionId:s.id,answerId:r.sessions[0].answers[0].id,status:'keep',reason:'내용 보존'});
  await f.act('finalize',{sessionId:s.id});r=await f.act('finish',{sessionId:s.id});
  assert.equal(r.nodes.find(n=>n.type==='problem').title,what);assert.equal(r.nodes.find(n=>n.type==='observation').title,what);
  const solution=await f.act('nodes',{type:'solution',title:what,detail:what,targetIds:[r.nodes[0].id]});assert.equal(solution.nodes.at(-1).title,what);
});
test('excluded agendas retain answers, drafts and graph provenance, and restore after a session closes',async()=>{
  const f=await fixture();let r=await f.finishFirst();const completed=r.sessions[0],originalNodes=structuredClone(r.nodes);
  r=await f.act('sessions',{type:'problem'});const pending=r.sessions.at(-1);
  await f.act('answers',{sessionId:pending.id,raw:'작성한 경험'});
  const draftKey=`teamflow.mock.draft.${f.id}.${pending.id}.local`;f.saved.setItem(draftKey,JSON.stringify({raw:'저장 전 초안'}));
  r=await f.act('archive-agenda',{sessionId:pending.id});assert.ok(r.sessions.at(-1).archivedAt);
  await assert.rejects(f.act('answers',{sessionId:pending.id,raw:'덮어쓰기'}));
  r=await f.act('archive-agenda',{sessionId:completed.id});assert.deepEqual(r.nodes,originalNodes);assert.equal(sourceTraces(r)[0].nodeIds.length,4);
  r=await f.act('close-meeting',{meetingId:pending.meetingId});assert.equal(r.meetings.at(-1).status,'published');
  r=await f.act('restore-agenda',{sessionId:pending.id});const restored=r.sessions.find(s=>s.id===pending.id);
  assert.equal(restored.answers[0].raw,'작성한 경험');assert.notEqual(restored.meetingId,pending.meetingId);assert.equal(restored.previousMeetingId,pending.meetingId);assert.equal(restored.archivedAt,undefined);
  assert.equal(JSON.parse(f.saved.getItem(draftKey)).raw,'저장 전 초안');
  r=await f.act('restore-agenda',{sessionId:completed.id});assert.equal(r.sessions[0].meetingId,completed.meetingId);assert.deepEqual(r.nodes,originalNodes);
  assert.deepEqual(await createMock(f.saved).request('',undefined,'POST',f.id),r);
});
test('excluding a planned recommendation reopens it, and duplicate restoration cannot lose the saved agenda',async()=>{
  const f=await fixture();let r=await f.finishFirst();const rec=r.recommendations[0];
  r=await f.act('sessions',{type:rec.type,targetId:rec.targetId,key:rec.key});const s=r.sessions.at(-1);
  assert.equal(r.recommendations.find(r=>r.key===rec.key).plannedAgendaId,s.id);
  r=await f.act('archive-agenda',{sessionId:s.id});assert.equal(r.recommendations.find(r=>r.key===rec.key).plannedAgendaId,null);
  await f.act('sessions',{type:rec.type,targetId:rec.targetId,key:rec.key});const before=f.saved.getItem('teamflow.mock.v1');
  await assert.rejects(f.act('restore-agenda',{sessionId:s.id}),/진행 중인 안건/);assert.equal(f.saved.getItem('teamflow.mock.v1'),before);
});
test('legacy shortened labels display their stored full source without rewriting the original',async()=>{
  const f=await fixture();await f.finishFirst();const store=JSON.parse(f.saved.getItem('teamflow.mock.v1')),room=store.rooms[0],n=room.nodes.find(n=>n.type==='observation');
  n.detail='긴 불편을 설명하는 문장입니다. '.repeat(10);room.sessions[0].answers[0].candidate.fields.what=n.detail;n.title=n.detail.slice(0,79)+'…';f.saved.setItem('teamflow.mock.v1',JSON.stringify(store));
  const before=f.saved.getItem('teamflow.mock.v1'),r=await f.get();assert.equal(r.nodes.find(x=>x.id===n.id).title,n.detail);assert.equal(f.saved.getItem('teamflow.mock.v1'),before);
});

test('pen selection uses exact offsets, toggles off and preserves partial selections',()=>{
  const raw='학생은 학생을 도왔다.';
  let spans=selectSpan(raw,[],'who',4,6);assert.equal(spans[0].text,'학생');assert.equal(spans[0].start,4);
  assert.deepEqual(fieldsFromSpans(raw,spans),{who:'학생',when:'',what:''});
  assert.equal(selectSpan(raw,spans,'when',4,6)[0].label,'when');
  spans=selectSpan(raw,[],'who',0,6);spans=selectSpan(raw,spans,'who',1,5);
  assert.deepEqual(spans.map(s=>[s.start,s.end]),[[0,1],[5,6]]);
  spans=selectSpan(raw,spans,'what',0,6);assert.equal(spans.length,1);assert.equal(spans[0].label,'what');
  assert.equal(raw,'학생은 학생을 도왔다.');
  for(const input of [[{label:'bad',start:0,end:1}],[{label:'who',start:-1,end:2}],[{label:'who',start:0,end:99}],[{label:'who',start:0,end:3},{label:'what',start:2,end:4}]])assert.throws(()=>normalizeSpans(raw,input));
});
test('multiple experiences in one agenda retain individual source ranges and produce separate candidates',async()=>{
  const f=await fixture();await f.prepare();let r=await f.get(),s=r.sessions[0],first=s.answers[0];
  r=await f.act('answers',{sessionId:s.id,append:true,raw:'학생은 회의에서 질문을 정하지 못했다.'});const second=r.sessions[0].answers.at(-1);
  r=await f.act('summarize',{sessionId:s.id,answerId:second.id});
  assert.equal(r.sessions[0].answers[1].candidate.confirmed,false);
  const spans=[{label:'who',start:0,end:2},{label:'when',start:4,end:7},{label:'what',start:9,end:21}];
  r=await f.act('confirm',{sessionId:s.id,answerId:second.id,fields:{who:'학생',when:'회의에서',what:'질문을 정하지 못했다'},spans});
  assert.equal(r.sessions[0].answers.length,2);assert.deepEqual(r.sessions[0].answers[0],first);assert.equal(r.sessions[0].answers[1].candidate.analysis.spans[0].text,'학생');
  await assert.rejects(f.act('answers',{sessionId:s.id,answerId:'missing',raw:'잘못된 수정'}));
  r=await f.act('publish',{sessionId:s.id});assert.equal(r.sessions[0].reviews.length,2);
  for(const a of r.sessions[0].answers)await f.act('review',{sessionId:s.id,answerId:a.id,status:'keep',reason:'독립 경험 유지'});
  await f.act('finalize',{sessionId:s.id});r=await f.act('finish',{sessionId:s.id});assert.equal(r.nodes.length,8);
  const traces=sourceTraces(r);assert.equal(traces.length,2);assert.ok(traces.every(t=>t.nodeIds.length===4));
});
test('a session is planned before progress and unfinished agendas can continue after completion',async()=>{
  const f=await fixture();let r=await f.get(),s=r.sessions[0],m=r.meetings[0];assert.equal(m.phase,'planning');
  r=await f.act('start-session',{meetingId:m.id});assert.equal(r.meetings[0].phase,'active');
  await f.act('answers',{sessionId:s.id,raw:'계속 이어갈 경험'});
  r=await f.act('close-meeting',{meetingId:m.id,carry:true});assert.equal(r.sessions[0].status,'deferred');assert.equal(r.sessions[0].archivedAt,undefined);assert.deepEqual(r.nodes,[]);
  await assert.rejects(f.act('answers',{sessionId:s.id,raw:'보류 중 변경'}));
  r=await f.act('resume-agenda',{sessionId:s.id});assert.equal(r.sessions[0].id,s.id);assert.equal(r.sessions[0].answers[0].raw,'계속 이어갈 경험');assert.notEqual(r.sessions[0].meetingId,m.id);assert.equal(r.meetings.at(-1).phase,'planning');
});
test('one solution agenda can preview and publish several distinct alternatives',async()=>{
  const f=await fixture();let r=await f.finishFirst(),p=r.nodes[0];r=await f.act('sessions',{type:'solution',targetId:p.id});const s=r.sessions.at(-1),before=r.nodes.length;
  for(const title of ['질문을 먼저 고른다','사전 자료를 비교한다']){
    r=await f.act('answers',{sessionId:s.id,append:true,raw:title});const a=r.sessions.at(-1).answers.at(-1);
    await f.act('summarize',{sessionId:s.id,answerId:a.id});await f.act('confirm',{sessionId:s.id,answerId:a.id,title,detail:title});
  }
  r=await f.act('finalize',{sessionId:s.id});assert.equal(r.nodes.length,before);assert.equal(r.sessions.at(-1).preview.nodes.length,2);
  r=await f.act('publish',{sessionId:s.id});assert.equal(r.nodes.length,before+2);assert.equal(r.edges.filter(e=>e.from===p.id&&e.relation==='considers').length,2);
});


test('manual fields do not claim source ranges and invalid annotations cannot change saved data',async()=>{
  const f=await fixture();await f.prepare();let r=await f.get(),s=r.sessions[0],a=s.answers[0];
  const fields={...a.candidate.fields,who:'직접 보완한 대상'};
  r=await f.act('confirm',{sessionId:s.id,answerId:a.id,fields,spans:a.candidate.analysis.spans});
  assert.ok(!r.sessions[0].answers[0].candidate.analysis.spans.some(s=>s.label==='who'));
  const before=f.saved.getItem('teamflow.mock.v1');
  await assert.rejects(f.act('confirm',{sessionId:s.id,answerId:a.id,fields,spans:[{label:'who',start:0,end:99999}]}));
  assert.equal(f.saved.getItem('teamflow.mock.v1'),before);
  await assert.rejects(f.act('close-meeting',{meetingId:s.meetingId,carry:'yes'}));
  assert.equal(f.saved.getItem('teamflow.mock.v1'),before);
});
test('a followup node can keep its original content without an extra description',async()=>{
  const f=await fixture();let r=await f.finishFirst();r=await f.act('sessions',{type:'solution',targetId:r.nodes[0].id});const s=r.sessions.at(-1);
  await f.act('answers',{sessionId:s.id,raw:'질문을 먼저 고른다'});await f.act('summarize',{sessionId:s.id});
  r=await f.act('confirm',{sessionId:s.id,title:'질문을 먼저 고른다',detail:''});
  assert.equal(r.sessions.at(-1).answers[0].candidate.detail,'질문을 먼저 고른다');
  const before=f.saved.getItem('teamflow.mock.v1');await assert.rejects(f.act('confirm',{sessionId:s.id,title:'질문',detail:{}}));assert.equal(f.saved.getItem('teamflow.mock.v1'),before);
});


test('a legacy wrap-up session can finish directly without a wrap-up action',async()=>{
  const f=await fixture();const s=(await f.get()).sessions[0];
  const stored=JSON.parse(f.saved.getItem('teamflow.mock.v1'));stored.rooms[0].meetings[0].phase='wrapup';f.saved.setItem('teamflow.mock.v1',JSON.stringify(stored));
  const r=await f.act('close-meeting',{meetingId:s.meetingId,carry:true});assert.equal(r.meetings[0].status,'published');assert.equal(r.sessions[0].status,'deferred');
});

test('a highlighter stroke paints idempotently and erases only traversed letters',()=>{
  const raw='학생은 회의에서 질문을 정했다.';
  let spans=paintSpan(raw,[],'who',0,2);
  assert.deepEqual(paintSpan(raw,spans,'who',0,2),spans);
  spans=paintSpan(raw,spans,'when',4,8);spans=paintSpan(raw,spans,'who',1,2,true);
  assert.equal(spans.find(s=>s.label==='who').text,'학');assert.equal(spans.find(s=>s.label==='when').text,'회의에서');
  spans=paintSpan(raw,spans,'what',4,8);assert.equal(spans.find(s=>s.start===4).label,'what');
  spans=paintSpan(raw,spans,'what',10,11);assert.equal(spans.length,3);assert.ok(!spans.some(s=>s.start<10&&s.end>8));
  const emoji='가👩‍💻나';assert.equal(paintSpan(emoji,[],'who',1,6)[0].text,'👩‍💻');
});

test('erasing a prefix keeps the remaining source highlight after confirmation',async()=>{
  const f=await fixture();await f.prepare();let r=await f.get(),s=r.sessions[0],a=s.answers[0];
  const spans=paintSpan(a.raw,a.candidate.analysis.spans,'who',0,3,true),fields=fieldsFromSpans(a.raw,spans);
  assert.equal(fields.who,' 팀원들이');
  r=await f.act('confirm',{sessionId:s.id,answerId:a.id,fields,spans});
  assert.ok(r.sessions[0].answers[0].candidate.analysis.spans.some(s=>s.label==='who'&&s.start===3));
});


test('source selection retains separate exact ranges and erases only the selected range',()=>{
  const raw='학생은  온라인 회의에서\n다음 질문을 정하지 못했다. 다른 의견도 있었다.';
  let spans=paintSpan(raw,[],'who',0,3);spans=paintSpan(raw,spans,'what',raw.indexOf('다른'),raw.length);
  const start=raw.indexOf('온라인'),end=raw.indexOf(' 다른');
  spans=selectSpan(raw,spans,'what',start,end);
  assert.equal(fieldsFromSpans(raw,spans).what,raw.slice(start,end)+'\n'+raw.slice(raw.indexOf('다른')));
  assert.equal(spans.filter(s=>s.label==='what').length,2);assert.equal(fieldsFromSpans(raw,spans).who,'학생은');
  spans=selectSpan(raw,spans,'what',start,end);
  assert.equal(fieldsFromSpans(raw,spans).what,'다른 의견도 있었다.');assert.equal(fieldsFromSpans(raw,spans).who,'학생은');
});

test('separate subject selections become independent connected nodes with exact source ranges',async()=>{
  const f=await fixture();let r=await f.get(),s=r.sessions[0];
  const raw='학생은  온라인 회의에서\n질문을 정하지 못했다. 다른 학생은 같은 어려움을 겪었다.';
  r=await f.act('answers',{sessionId:s.id,raw});r=await f.act('summarize',{sessionId:s.id});
  const a=r.sessions[0].answers[0],second=raw.lastIndexOf('학생은');
  const spans=[{label:'who',start:0,end:3},{label:'who',start:second,end:second+3},{label:'when',start:5,end:raw.indexOf('질문')},{label:'what',start:raw.indexOf('질문'),end:raw.indexOf('. 다른')+1}];
  await f.act('confirm',{sessionId:s.id,answerId:a.id,fields:fieldsFromSpans(raw,spans),spans});
  await f.act('publish',{sessionId:s.id});await f.act('review',{sessionId:s.id,answerId:a.id,status:'keep',reason:'서로 다른 대상의 경험',problemTitle:'질문을 정하기 어렵다'});
  r=await f.act('finalize',{sessionId:s.id});assert.equal(r.nodes.length,0);assert.equal(r.sessions[0].preview.nodes.length,5);
  r=await f.act('finish',{sessionId:s.id});assert.equal(r.nodes.length,5);assert.equal(r.edges.length,4);
  const subjects=r.nodes.filter(n=>n.type==='subject');assert.equal(subjects.length,2);assert.notEqual(subjects[0].id,subjects[1].id);
  for(const n of r.nodes.filter(n=>n.type!=='problem')){
    assert.equal(n.title,raw.slice(n.sourceRange.start,n.sourceRange.end));assert.equal(n.sourceAnswerId,a.id);
    assert.ok(r.edges.some(e=>e.to===n.id&&e.from===r.nodes.find(n=>n.type==='problem').id));
  }
  assert.equal(subjects[0].title,subjects[1].title);
  assert.deepEqual((await createMock(f.saved).request('',undefined,'POST',f.id)).nodes,r.nodes);
});


test('selected source whitespace survives input, confirmation, reopening and component nodes',async()=>{
  const f=await fixture();let r=await f.get(),s=r.sessions[0];
  const raw='  학생은  온라인 회의에서\n  질문을 정하지 못했다.  \n';
  r=await f.act('answers',{sessionId:s.id,raw});assert.equal(r.sessions[0].answers[0].raw,raw);await f.act('summarize',{sessionId:s.id});
  const endWho=raw.indexOf('온라인'),endWhen=raw.indexOf('질문');
  const spans=[{label:'who',start:0,end:endWho},{label:'when',start:endWho,end:endWhen},{label:'what',start:endWhen,end:raw.length}];
  const fields=fieldsFromSpans(raw,spans);assert.equal(fields.who,'  학생은  ');assert.equal(fields.when,'온라인 회의에서\n  ');assert.equal(fields.what,'질문을 정하지 못했다.  \n');
  r=await f.act('confirm',{sessionId:s.id,fields,spans});assert.deepEqual(r.sessions[0].answers[0].candidate.fields,fields);assert.equal(r.sessions[0].answers[0].candidate.analysis.spans.length,3);
  const reopened=await f.get();assert.deepEqual(reopened.sessions[0].answers[0].candidate.fields,fields);
  r=await f.act('publish',{sessionId:s.id});const a=r.sessions[0].answers[0];await f.act('review',{sessionId:s.id,answerId:a.id,status:'keep',reason:'원문 보존 확인'});await f.act('finalize',{sessionId:s.id});r=await f.act('finish',{sessionId:s.id});
  for(const [type,key] of [['subject','who'],['context','when'],['observation','what']])assert.equal(r.nodes.find(n=>n.type===type).title,fields[key]);
});


test('unchanged legacy trimmed fields retain their original source highlights',async()=>{
  const f=await fixture();await f.prepare();const store=JSON.parse(f.saved.getItem('teamflow.mock.v1')),a=store.rooms[0].sessions[0].answers[0];
  a.candidate.fields.who='팀원들이';a.candidate.analysis.spans.find(s=>s.label==='who').start=3;f.saved.setItem('teamflow.mock.v1',JSON.stringify(store));
  let r=await f.get(),s=r.sessions[0];r=await f.act('confirm',{sessionId:s.id,fields:s.answers[0].candidate.fields,spans:s.answers[0].candidate.analysis.spans});
  assert.equal(r.sessions[0].answers[0].candidate.fields.who,'팀원들이');assert.ok(r.sessions[0].answers[0].candidate.analysis.spans.some(s=>s.label==='who'&&s.start===3));
});
test('verbatim source length limits still reject invalid input without changing saved data',async()=>{
  const f=await fixture();await f.prepare();const r=await f.get(),s=r.sessions[0],before=f.saved.getItem('teamflow.mock.v1');
  await assert.rejects(f.act('answers',{sessionId:s.id,raw:' '.repeat(4000)+'학생'}));
  await assert.rejects(f.act('confirm',{sessionId:s.id,fields:{...s.answers[0].candidate.fields,who:' '.repeat(500)+'학생'}}));
  assert.equal(f.saved.getItem('teamflow.mock.v1'),before);
});


test('free-text drafts extract exact actor, situation and difficulty before solution intent',()=>{
  const raw='집에서 애기가 라면을 먹으라고 하려는데 좀 위험한 걸 감안해도 애가 안전하게 알아서 먹을 수 있게 하자';
  const a=sampleAnalysis(raw);assert.equal(a.method,'rules');
  assert.deepEqual(a.fields,{who:'애기가',when:'집에서',what:'라면을 먹으라고 하려는데 좀 위험한 걸'});assert.deepEqual(a.missing,[]);
  for(const s of a.spans)assert.equal(raw.slice(s.start,s.end),s.text);
  const b=sampleAnalysis('학생들은 온라인 회의에서 다음 질문을 정하지 못했다.');
  assert.deepEqual(b.fields,{who:'학생들은',when:'온라인 회의에서',what:'다음 질문을 정하지 못했다.'});
  const c=sampleAnalysis('농인들은 수어 교육 서비스가 있지만,\n구체적인 피드백을 받지 못하고 있다.');
  assert.deepEqual(c.missing,['when']);assert.ok(c.fields.what.includes('\n'));assert.equal(c.fields.who,'농인들은');
});

test('partial drafts and unreviewed candidates can reach a map without blank or invented component nodes',async()=>{
  const f=await fixture();let r=await f.get(),s=r.sessions[0];
  const raw='무엇을 이야기해야 할지 모르겠다.';
  await f.act('answers',{sessionId:s.id,raw});r=await f.act('summarize',{sessionId:s.id});
  assert.equal(r.sessions[0].answers[0].candidate.confirmed,false);
  r=await f.act('publish',{sessionId:s.id});assert.equal(r.nodes.length,0);assert.equal(r.sessions[0].reviews[0].status,'pending');
  r=await f.act('finalize',{sessionId:s.id});assert.equal(r.nodes.length,0);
  r=await f.act('finish',{sessionId:s.id});assert.ok(r.nodes.length);assert.ok(r.nodes.every(n=>n.title.trim()));
  assert.ok(!r.nodes.some(n=>['subject','context'].includes(n.type)));assert.equal(r.sessions[0].reviews[0].status,'pending');
  assert.equal(sourceTraces(r)[0].raw,raw);
});

test('empty optional fields retain source and missing information while keeping validation',async()=>{
  const f=await fixture();let r=await f.get(),s=r.sessions[0];
  await f.act('answers',{sessionId:s.id,raw:'나중에 더 구체화할 경험'});await f.act('summarize',{sessionId:s.id});
  r=await f.act('confirm',{sessionId:s.id,fields:{who:'',when:'',what:''},spans:[]});
  assert.deepEqual(r.sessions[0].answers[0].candidate.analysis.missing,['who','when','what']);
  const before=f.saved.getItem('teamflow.mock.v1');await assert.rejects(f.act('confirm',{sessionId:s.id,fields:{who:{},when:'',what:''}}));assert.equal(f.saved.getItem('teamflow.mock.v1'),before);
  await f.act('publish',{sessionId:s.id});const a=r.sessions[0].answers[0];
  await f.act('review',{sessionId:s.id,answerId:a.id,status:'keep',reason:'',problemTitle:''});
  r=await f.act('finish',{sessionId:s.id});assert.equal(r.nodes.length,1);assert.equal(r.nodes[0].title,'나중에 더 구체화할 경험');assert.deepEqual(r.edges,[]);
  assert.equal(r.sessions[0].reviews[0].reason,'');assert.equal(r.recommendations.filter(r=>['subject','context','observation'].includes(r.type)).length,3);
});


test('a whitespace-only selected fragment never becomes an empty component card',async()=>{
  const f=await fixture();let r=await f.get(),s=r.sessions[0];
  const raw='  학생들은 회의에서 질문을 정하지 못했다.';
  await f.act('answers',{sessionId:s.id,raw});await f.act('summarize',{sessionId:s.id});
  const spans=[{label:'who',start:0,end:1},{label:'who',start:2,end:6}];
  await f.act('confirm',{sessionId:s.id,fields:{...fieldsFromSpans(raw,spans),what:'질문을 정하지 못했다.'},spans});
  r=await f.act('publish',{sessionId:s.id});r=await f.act('finish',{sessionId:s.id});
  assert.equal(r.nodes.filter(n=>n.type==='subject').length,1);assert.ok(r.nodes.every(n=>n.title.trim()));
});

test('assigning a graph gap queues an agenda without changing the current session or graph',async()=>{
  const f=await fixture();let r=await f.finishFirst(),current=r.sessions[0];
  r=await f.act('sessions',{type:'problem'});const meeting=r.meetings.at(-1);await f.act('start-session',{meetingId:meeting.id});const inProgress=r.sessions.at(-1);
  await f.act('answers',{sessionId:inProgress.id,raw:'진행 중인 경험'});r=await f.get();
  const rec=r.recommendations[0],graph=structuredClone({nodes:r.nodes,edges:r.edges});
  r=await f.act('sessions',{type:rec.type,targetId:rec.targetId,key:rec.key});const queued=r.sessions.at(-1);
  assert.equal(queued.meetingId,meeting.id);assert.equal(queued.answers.length,0);assert.equal(r.meetings.length,2);assert.equal(r.meetings.at(-1).phase,'active');
  assert.deepEqual({nodes:r.nodes,edges:r.edges},graph);assert.equal(r.sessions.find(s=>s.id===inProgress.id).answers[0].raw,'진행 중인 경험');assert.equal(r.sessions[0].id,current.id);
  const before=f.saved.getItem('teamflow.mock.v1');await assert.rejects(f.act('sessions',{type:rec.type,targetId:rec.targetId,key:rec.key}));assert.equal(f.saved.getItem('teamflow.mock.v1'),before);
  r=await f.act('close-meeting',{meetingId:meeting.id,carry:true});assert.ok(r.sessions.filter(s=>s.status==='deferred').length===2);
  r=await f.act('sessions',{type:rec.type,targetId:rec.targetId,key:rec.key});
  assert.equal(r.sessions.filter(s=>s.planKey===rec.key).length,1);assert.equal(r.sessions.find(s=>s.planKey===rec.key).id,queued.id);assert.equal(r.meetings.at(-1).phase,'planning');
  r=await f.act('start-session',{meetingId:r.meetings.at(-1).id});assert.equal(r.meetings.at(-1).phase,'active');assert.deepEqual({nodes:r.nodes,edges:r.edges},graph);
});
test('reassigning a deferred recommendation preserves its original answer and local draft key',async()=>{
  const f=await fixture();let r=await f.finishFirst();const rec=r.recommendations[0];
  r=await f.act('sessions',{type:rec.type,targetId:rec.targetId,key:rec.key});const s=r.sessions.at(-1);
  r=await f.act('answers',{sessionId:s.id,raw:'원래 의견\n그대로 보관'});const answer=r.sessions.at(-1).answers[0];
  const key=`teamflow.mock.draft.${f.id}.${s.id}.local`;f.saved.setItem(key,JSON.stringify({raw:'작성 중인 초안'}));
  await f.act('defer-agenda',{sessionId:s.id});r=await f.act('sessions',{type:rec.type,targetId:rec.targetId,key:rec.key});
  const restored=r.sessions.find(x=>x.id===s.id);assert.deepEqual(restored.answers[0],answer);assert.equal(restored.status,'open');assert.equal(JSON.parse(f.saved.getItem(key)).raw,'작성 중인 초안');
});

test('file evidence preserves exact citation and supports direct edit and session publication',async()=>{
  const f=await fixture();let r=await f.finishFirst();const target=r.nodes[0];
  const excerpt='  첫 줄\n둘째 줄 ',sourceFile={id:'fixture-file',name:'관찰.txt',kind:'text',page:1,start:2,end:2+excerpt.length};
  r=await f.act('nodes',{type:'evidence',title:'관찰 결과',detail:'인용의 해석',targetIds:[target.id],relation:'challenges',sourceRef:'관찰.txt',sourceExcerpt:excerpt,sourceFile});
  let node=r.nodes.at(-1);assert.deepEqual(node.sourceFile,sourceFile);assert.equal(node.sourceExcerpt,excerpt);assert.ok(r.edges.some(e=>e.from===node.id&&e.relation==='challenges'));
  r=await f.act(`nodes/${node.id}`,{...node,title:'다듬은 해석',targetIds:[target.id],relation:'supports'},'PATCH');
  assert.deepEqual(r.nodes.at(-1).sourceFile,sourceFile);assert.equal(r.nodes.at(-1).sourceExcerpt,excerpt);
  r=await f.act('sessions',{type:'evidence',targetId:target.id});const s=r.sessions.at(-1);
  await f.act('answers',{sessionId:s.id,raw:excerpt});await f.act('summarize',{sessionId:s.id});
  await f.act('confirm',{sessionId:s.id,title:'세션 근거',sourceRef:'관찰.txt',sourceExcerpt:excerpt,sourceFile,relation:'supports'});
  r=await f.act('publish',{sessionId:s.id});node=r.nodes.at(-1);assert.deepEqual(node.sourceFile,sourceFile);assert.equal(node.sourceExcerpt,excerpt);
  const before=await f.get();await assert.rejects(f.act('nodes',{type:'evidence',title:'잘못된 근거',detail:'x',targetIds:[target.id],sourceExcerpt:excerpt,sourceFile:{...sourceFile,end:999}}));assert.deepEqual(await f.get(),before);
});

test('file-only evidence keeps the attachment separate from the note, quote and generated node',async()=>{
  const f=await fixture();let r=await f.finishFirst();const target=r.nodes[0];
  r=await f.act('sessions',{type:'evidence',targetId:target.id});const session=r.sessions.at(-1),file={id:'attached-file',name:'관찰.txt',kind:'text'};
  r=await f.act('answers',{sessionId:session.id,raw:'',attachment:file});assert.equal(r.sessions.at(-1).answers[0].raw,'');assert.deepEqual(r.sessions.at(-1).answers[0].attachment,file);
  r=await f.act('summarize',{sessionId:session.id});assert.equal(r.sessions.at(-1).answers[0].candidate.title,'');assert.equal(r.nodes.length,4);
  const quote='  실제 인용\n다음 줄  ',sourceFile={...file,page:1,start:5,end:5+quote.length};
  r=await f.act('confirm',{sessionId:session.id,title:'인용에서 확인한 관찰',sourceRef:file.name,sourceExcerpt:quote,sourceFile});assert.equal(r.sessions.at(-1).answers[0].raw,'');
  r=await f.act('publish',{sessionId:session.id});const node=r.nodes.at(-1);assert.equal(node.source,'');assert.equal(node.title,'인용에서 확인한 관찰');assert.equal(node.sourceExcerpt,quote);assert.deepEqual(node.attachment,file);
  r=await f.act('sessions',{type:'evidence',targetId:target.id});const second=r.sessions.at(-1);await f.act('answers',{sessionId:second.id,raw:'내가 직접 쓴 설명',attachment:file});
  r=await f.act('answers',{sessionId:second.id,raw:'내가 직접 쓴 설명',attachment:null});assert.equal(r.sessions.at(-1).answers[0].raw,'내가 직접 쓴 설명');assert.equal(r.sessions.at(-1).answers[0].attachment,null);
  const before=await f.get();await assert.rejects(f.act('answers',{sessionId:second.id,raw:'',attachment:null}));assert.deepEqual(await f.get(),before);
});
test('an unselected file-only answer never creates an empty graph node',async()=>{
  const f=await fixture();let r=await f.finishFirst();r=await f.act('sessions',{type:'evidence',targetId:r.nodes[0].id});const s=r.sessions.at(-1);
  await f.act('answers',{sessionId:s.id,raw:'',attachment:{id:'file',name:'자료.pdf',kind:'pdf'}});await f.act('summarize',{sessionId:s.id});const count=(await f.get()).nodes.length;
  r=await f.act('publish',{sessionId:s.id});assert.equal(r.nodes.length,count);assert.ok(r.sessions.at(-1).answers[0].attachment);
});

test('finishing the final problem and followup automatically completes each parent session',async()=>{
  const f=await fixture();let r=await f.finishFirst();const first=r.meetings[0],graph=structuredClone({nodes:r.nodes,edges:r.edges});
  assert.equal(first.status,'published');assert.ok(first.publishedAt);assert.deepEqual((await f.get()).meetings[0],first);
  r=await f.act('sessions',{type:'solution',targetId:r.nodes[0].id});const next=r.meetings.at(-1),agenda=r.sessions.at(-1);
  assert.notEqual(next.id,first.id);assert.equal(next.phase,'planning');assert.equal(next.status,'open');assert.deepEqual({nodes:r.nodes,edges:r.edges},graph);
  await f.act('start-session',{meetingId:next.id});await f.prepare('다음 질문을 고르는 화면');
  r=await f.act('publish',{sessionId:agenda.id});assert.equal(r.meetings.at(-1).status,'published');assert.ok(r.meetings.at(-1).publishedAt);assert.equal(r.sessions.at(-1).answers[0].raw,'다음 질문을 고르는 화면');
});
test('completing one of several agendas keeps the session open until the last one finishes',async()=>{
  const f=await fixture();let r=await f.get();const meeting=r.meetings[0];await f.act('start-session',{meetingId:meeting.id});
  r=await f.act('sessions',{type:'problem'});const second=r.sessions.at(-1);r=await f.finishFirst();
  assert.equal(r.meetings[0].status,'open');assert.equal(r.sessions.find(s=>s.id===second.id).status,'open');
  await f.prepare('팀원들이 회의에서 방향을 정하지 못했다.');await f.act('publish',{sessionId:second.id});
  r=await f.act('finish',{sessionId:second.id});assert.equal(r.meetings[0].status,'published');assert.ok(r.sessions.every(s=>s.status==='published'));
});
test('removing or deferring the final active agenda ends the session and preserves resumable data',async()=>{
  for(const action of ['archive-agenda','defer-agenda']){
    const f=await fixture();let r=await f.get();const agenda=r.sessions[0],meeting=r.meetings[0];await f.act('start-session',{meetingId:meeting.id});
    await f.act('answers',{sessionId:agenda.id,raw:'보관할 원문\n둘째 줄'});f.saved.setItem('draft-sentinel','원래 초안');
    r=await f.act(action,{sessionId:agenda.id});assert.equal(r.meetings[0].status,'published');assert.equal(r.sessions[0].answers[0].raw,'보관할 원문\n둘째 줄');assert.equal(f.saved.getItem('draft-sentinel'),'원래 초안');
    r=await f.act(action==='archive-agenda'?'restore-agenda':'resume-agenda',{sessionId:agenda.id});
    assert.equal(r.sessions[0].id,agenda.id);assert.notEqual(r.sessions[0].meetingId,meeting.id);assert.equal(r.meetings.at(-1).phase,'planning');assert.equal(r.meetings.at(-1).status,'open');
  }
});
test('opening an already finished legacy session repairs only parent completion and persists once',async()=>{
  const f=await fixture();const before=await f.finishFirst(),stored=JSON.parse(f.saved.getItem('teamflow.mock.v1')),legacy=stored.rooms[0];
  legacy.meetings[0].status='open';legacy.meetings[0].phase='active';delete legacy.meetings[0].publishedAt;
  f.saved.setItem('teamflow.mock.v1',JSON.stringify(stored));f.saved.setItem('draft-sentinel','기존 초안');
  const r=await f.get();assert.equal(r.meetings[0].status,'published');assert.ok(Number.isFinite(Date.parse(r.meetings[0].publishedAt))); assert.equal(r.revision,legacy.revision+1);
  assert.deepEqual(r.sessions,before.sessions);assert.deepEqual(r.nodes,before.nodes);assert.deepEqual(r.edges,before.edges);assert.equal(f.saved.getItem('draft-sentinel'),'기존 초안');
  const bytes=f.saved.getItem('teamflow.mock.v1');await f.get();assert.equal(f.saved.getItem('teamflow.mock.v1'),bytes);
});
test('an empty or excluded-only planning session stays ready for preparation',async()=>{
  const f=await fixture();let r=await f.get();const meeting=r.meetings[0];r=await f.act('archive-agenda',{sessionId:r.sessions[0].id});
  assert.equal(r.meetings[0].id,meeting.id);assert.equal(r.meetings[0].status,'open');assert.equal(r.meetings[0].phase,'planning');assert.equal((await f.get()).meetings[0].status,'open');
});

test('evidence drafts are visible and editable on the map without creating a session',async()=>{
  const f=await fixture();let room=await f.finishFirst();const agendas=room.sessions.length,meetings=room.meetings.length,target=room.nodes.find(n=>n.type==='observation');
  room=await f.act('evidence',{description:'',sources:[],targetIds:[target.id]});const id=room.nodes.at(-1).id;
  assert.equal(room.nodes.at(-1).status,'draft');assert.equal(room.sessions.length,agendas);assert.equal(room.meetings.length,meetings);assert.ok(room.edges.some(e=>e.from===id&&e.to===target.id));
  const sources=[{id:'link',type:'url',url:'https://example.com'},{id:'quote',type:'quote',text:'  원문\r\n그대로  ',reference:'관찰 기록'},{id:'file',type:'file',file:{id:'blob',name:'관찰.png',kind:'file',size:3}}];
  room=await f.act(`evidence/${id}`,{description:'직접 적은 근거 설명',sources,targetIds:[target.id]},'PATCH');
  assert.equal(room.nodes.at(-1).id,id);assert.deepEqual(room.nodes.at(-1).sources,sources);assert.equal(room.nodes.length,5);assert.ok(room.recommendations.some(r=>r.type==='evidence'&&r.targetId===target.id));
  const reopened=await createMock(f.saved).request('',undefined,'POST',f.id);assert.deepEqual(reopened,room);
  room=await f.act(`evidence/${id}`,{description:'직접 적은 근거 설명',sources,targetIds:[target.id],status:'complete'},'PATCH');assert.equal(room.nodes.at(-1).status,'complete');assert.ok(!room.recommendations.some(r=>r.type==='evidence'&&r.targetId===target.id));
  room=await f.act(`evidence/${id}`,{description:'아직 수정 중',sources,targetIds:[target.id]},'PATCH');assert.equal(room.nodes.at(-1).status,'draft');assert.ok(room.recommendations.some(r=>r.type==='evidence'&&r.targetId===target.id));
});
test('incomplete evidence and invalid sources stay drafts, and failed writes keep the previous graph',async()=>{
  const f=await fixture();let room=await f.finishFirst();const target=room.nodes[0].id;
  room=await f.act('evidence',{description:'근거 초안',sources:[{id:'u',type:'url',url:'https:/'}],targetIds:[]});const id=room.nodes.at(-1).id,before=await f.get();
  for(const input of [{description:'근거 초안',sources:[{id:'u',type:'url',url:'javascript:alert(1)'}],targetIds:[target],status:'complete'},{description:'',sources:[],targetIds:[target],status:'complete'},{description:'설명',sources:[],targetIds:['missing']},{description:'설명',sources:[],targetIds:[],status:'public'}]){
    await assert.rejects(f.act(`evidence/${id}`,input,'PATCH'));assert.deepEqual(await f.get(),before);
  }
  f.saved.setItem=()=>{throw new Error('full');};await assert.rejects(f.act(`evidence/${id}`,{description:'보존할 수정',sources:[],targetIds:[]},'PATCH'));assert.deepEqual(await f.get(),before);
});
test('legacy evidence editing keeps original citation, source identity and additional explanation',async()=>{
  const f=await fixture();let room=await f.finishFirst();const target=room.nodes[0].id,quote='  원문\n그대로 ',ref={id:'f',name:'자료.txt',kind:'text',page:1,start:2,end:2+quote.length};
  room=await f.act('nodes',{type:'evidence',title:'기존 내용',detail:'별도 추가 설명',reason:'기존 판단',targetIds:[target],sourceFile:ref,sourceRef:'자료.txt',sourceExcerpt:quote});const node=room.nodes.at(-1);
  room=await f.act(`evidence/${node.id}`,{description:'이제 수정 중',targetIds:[target]},'PATCH');const updated=room.nodes.at(-1);
  assert.deepEqual(updated.sourceFile,ref);assert.equal(updated.sourceExcerpt,quote);assert.equal(updated.legacyDetail,'별도 추가 설명');assert.equal(updated.reason,'기존 판단');assert.equal(updated.sources[1].text,quote);
});
test('preparing an old evidence agenda keeps it open and exposes its answers as unfinished nodes',async()=>{
  const f=await fixture();let room=await f.finishFirst();const target=room.nodes.find(n=>n.type==='observation').id;
  room=await f.act('sessions',{type:'evidence',targetId:target});const session=room.sessions.at(-1),file={id:'file',name:'자료.pdf',kind:'pdf'};
  await f.act('answers',{sessionId:session.id,raw:'기존 답변',attachment:file});await f.act('summarize',{sessionId:session.id});room=await f.get();const original=room.sessions.at(-1).answers[0];
  room=await f.act('collect-evidence',{sessionId:session.id,drafts:[{answerId:original.id,description:'작성하던 근거',detail:'수정하던 추가 설명',reason:'수정하던 이유',raw:'수정 중인 답변',sources:[{id:'f',type:'file',file}]},{raw:'다른 미전송 의견',description:'다른 근거 초안',sources:[]}]});
  const nodes=room.nodes.filter(n=>n.sessionId===session.id);assert.equal(nodes.length,2);assert.ok(nodes.every(n=>n.status==='draft'));assert.equal(nodes[0].sourceAnswerId,original.id);assert.equal(nodes[0].source,original.raw);assert.deepEqual(nodes[0].attachment,file);assert.equal(nodes[0].title,'작성하던 근거');assert.equal(nodes[0].legacyDetail,'수정하던 추가 설명');assert.equal(nodes[0].reason,'수정하던 이유');assert.equal(nodes[0].draftSource,'수정 중인 답변');assert.deepEqual(room.sessions.at(-1).answers[0],original);assert.equal(room.sessions.at(-1).answers[1].raw,'다른 미전송 의견');assert.equal(room.sessions.at(-1).status,'open');assert.equal(room.meetings.at(-1).status,'open');
  assert.ok(sourceTraces(room).find(t=>t.id===original.id).nodeIds.includes(nodes[0].id));const before=await f.get();await assert.rejects(f.act('collect-evidence',{sessionId:session.id}));assert.deepEqual(await f.get(),before);
});
test('discarding an evidence draft removes only that node and its connections and positions',async()=>{
  const f=await fixture();let room=await f.finishFirst();const before=room.nodes;
  room=await f.act('evidence',{description:'초안',sources:[],targetIds:[room.nodes[0].id]});const id=room.nodes.at(-1).id;
  await f.act('positions',{positions:{[id]:{x:50,y:100}}});room=await f.act(`evidence/${id}`,{},'DELETE');assert.deepEqual(room.nodes,before);assert.ok(!room.edges.some(e=>e.from===id||e.to===id));assert.equal(room.positions[id],undefined);
});

test('an evidence agenda collects multiple independent drafts visibly before the agenda is finished',async()=>{
  const f=await fixture();let room=await f.finishFirst();const target=room.nodes.find(n=>n.type==='observation').id;
  room=await f.act('sessions',{type:'evidence',targetId:target,key:room.recommendations.find(r=>r.type==='evidence').key});const agenda=room.sessions.at(-1),meeting=room.meetings.at(-1),count=room.nodes.length;
  assert.equal(room.nodes.length,count);assert.equal(room.meetings.at(-1).phase,'planning');
  await f.act('start-session',{meetingId:meeting.id});
  const sources=[{id:'file',type:'file',file:{id:'one-file',name:'관찰.txt',kind:'text'}},{id:'quote',type:'quote',text:'다른 관찰 기록',reference:'인터뷰'}];
  for(const source of sources)room=await f.act('evidence',{sessionId:agenda.id,description:'',sources:[source],targetIds:[target]});
  const nodes=room.nodes.filter(n=>n.sessionId===agenda.id);assert.equal(nodes.length,2);assert.notEqual(nodes[0].id,nodes[1].id);assert.ok(nodes.every(n=>n.status==='draft'&&n.sources.length===1));assert.equal(room.sessions.at(-1).status,'open');assert.ok(nodes.every(n=>room.edges.some(e=>e.from===n.id&&e.to===target)));
  assert.equal(room.recommendations.find(r=>r.type==='evidence'&&r.targetId===target).plannedAgendaId,agenda.id);
  const before=await f.get();await assert.rejects(f.act('evidence',{sessionId:agenda.id,description:'묶지 않는다',sources,targetIds:[target]}));await assert.rejects(f.act(`evidence/${nodes[0].id}`,{description:'묶지 않는다',sources,targetIds:[target]},'PATCH'));await assert.rejects(f.act('sessions',{type:'evidence',targetId:target}));assert.deepEqual(await f.get(),before);
  room=await f.act(`evidence/${nodes[0].id}`,{description:'인터뷰에서 확인한 근거',sources:[sources[0]],targetIds:[target]},'PATCH');assert.equal(room.nodes.find(n=>n.id===nodes[1].id).title,'');
  const reopened=await createMock(f.saved).request('',undefined,'POST',f.id);assert.deepEqual(reopened,room);
  room=await f.act('finish-evidence-agenda',{sessionId:agenda.id});assert.equal(room.sessions.at(-1).status,'published');assert.equal(room.meetings.at(-1).status,'published');assert.equal(room.nodes.length,count+2);assert.ok(room.nodes.filter(n=>n.sessionId===agenda.id).every(n=>n.status==='draft'));
});
test('assigning an evidence agenda adopts unassigned drafts without rewriting them and rejects closed targets',async()=>{
  const f=await fixture();let room=await f.finishFirst();const target=room.nodes.find(n=>n.type==='observation').id;
  room=await f.act('evidence',{description:'앞서 적은 근거',sources:[],targetIds:[target]});const draft=room.nodes.at(-1);
  room=await f.act('sessions',{type:'evidence',targetId:target});const agenda=room.sessions.at(-1);assert.deepEqual(room.nodes.at(-1),{...draft,sessionId:agenda.id});
  await f.act('defer-agenda',{sessionId:agenda.id});const before=await f.get();await assert.rejects(f.act('evidence',{sessionId:agenda.id,description:'',sources:[],targetIds:[target]}));await assert.rejects(f.act('finish-evidence-agenda',{sessionId:agenda.id}));assert.deepEqual(await f.get(),before);
});

test('production build ignores an inherited emulator flag and is the Hosting predeploy command',async()=>{
 const config=JSON.parse(await readFile('firebase.json','utf8'));assert.deepEqual(config.hosting.predeploy,['node scripts/build.mjs --production']);
 execFileSync(process.execPath,['scripts/build.mjs','--production'],{env:{...process.env,FIREBASE_EMULATORS:'1'},stdio:'pipe'});
 assert.match(await readFile('dist/firebase-config.mjs','utf8'),/"emulators":false/);
});

test('a different highlighter replaces only the painted overlap and the same highlighter erases it',()=>{
 const raw='앞 목표\n이유 뒤',labels=['goal','importance','solution','evidence'];
 let spans=selectSpan(raw,[],'goal',0,raw.length,labels);
 spans=selectSpan(raw,spans,'importance',2,7,labels);
 assert.deepEqual(spans.map(({label,start,end})=>({label,start,end})),[{label:'goal',start:0,end:2},{label:'importance',start:2,end:7},{label:'goal',start:7,end:raw.length}]);
 assert.equal(spans[1].text,raw.slice(2,7));assert.equal(spans[1].text,'목표\n이유');
 spans=selectSpan(raw,spans,'solution',1,8,labels);assert.equal(spans[1].label,'solution');assert.equal(spans[1].text,raw.slice(1,8));
 spans=selectSpan(raw,spans,'solution',1,8,labels);assert.deepEqual(spans.map(s=>s.text),[raw.slice(0,1),raw.slice(8)]);
});
