// Emulator walk-through (D293): an AI reads decisions over MCP, submits work with a PR link, and the merged PR's signed
// webhook raises that decision to 병합 확인. Run: firebase emulators:exec --only auth,firestore,functions,database "node --test tests/github-mcp.integration.mjs"
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {formDraft as currentFormDraft,formSubmission} from '../public/preparation-form.mjs';
import {FORM_SCHEMA,formPreparationItems} from '../functions/project-types.mjs';
const project='demo-teamflow',base=`http://127.0.0.1:5001/${project}/asia-northeast3`;
async function user(label){const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:`${label}-${randomUUID()}@example.test`,password:randomUUID(),returnSecureToken:true})});const j=await r.json();return {token:j.idToken,uid:j.localId};}
async function call(who,action,input={}){const r=await fetch(`${base}/workspace`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${who.token}`},body:JSON.stringify({data:{action,input,expectedUid:who.uid}})});const j=await r.json();if(j.error)throw Object.assign(Error(j.error.message),{status:j.error.status});return j.result;}
const rpc=async(token,method,params={})=>{const r=await fetch(`${base}/mcp`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});const j=await r.json();assert.ok(!j.error,j.error?.message);return j.result;};
test('MCP to merged PR: an AI reads, submits a PR, and the signed merge confirms the decision',async()=>{
  const owner=await user('owner'),member=await user('member');
  for(const who of [owner,member])await call(who,'profile.save',{name:'팀원',email:'t@example.test',github:'team-x',phone:'',visibility:{name:true,email:true,github:true,phone:true}});
  const id=(await call(owner,'projects.create',{name:'병합 확인',projectType:'problem-solving',requestId:randomUUID()})).project.id;
  await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId:id})).code});
  await call(owner,'projects.start',{projectId:id,items:formPreparationItems(),expectedRevision:0});
  const d=currentFormDraft({preparation:{schema:FORM_SCHEMA,spans:[]}});delete d.topology;Object.assign(d.fields,{problem:'주문이 오래 걸린다',importance:'손님이 떠난다',effect:'주문 시간이 준다'});d.stage='ready';
  await call(owner,'projects.answer',{projectId:id,...formSubmission(d)});let view=await call(owner,'projects.get',{projectId:id});
  let meeting=(await call(owner,'meetings.start',{projectId:id,expectedRevision:0,scopeRevision:view.opening.requirements.revision,accessRevision:view.project.accessRevision,answerRevisions:{[owner.uid]:1}})).meeting;
  meeting=(await call(owner,'meetings.review',{projectId:id,meetingId:meeting.id,expectedRevision:meeting.revision,nodeId:'purpose:'+meeting.candidates[0].id,status:'accepted',reason:'검토'})).meeting;
  await call(owner,'meetings.finish',{projectId:id,meetingId:meeting.id,expectedRevision:meeting.revision});
  // The member's AI connects with a token and works the MCP tools.
  const {token}=await call(member,'mcp.tokens',{projectId:id,op:'create',label:'Copilot',write:true});
  const tools=(await rpc(token,'tools/list')).tools.map(t=>t.name);for(const name of ['explain','find_decisions','get_context','get_topic','list_topics','submit_work'])assert.ok(tools.includes(name),name);
  const context=(await rpc(token,'tools/call',{name:'get_context',arguments:{}})).content[0].text;console.log(context.slice(0,600));
  const ids=[...context.matchAll(/\[([^\]\s]+)\]/g)].map(m=>m[1]),decision=ids.find(x=>x.includes(":problem:"));assert.ok(decision,'context lists decision ids');
  const found=(await rpc(token,'tools/call',{name:'find_decisions',arguments:{query:'주문'}})).content[0].text;assert.match(found,/주문/);
  const pr='https://github.com/team/app/pull/12';
  await rpc(token,'tools/call',{name:'submit_work',arguments:{confirmation:'주문 화면을 이 기준으로 구현합니다',summary:'주문 화면',agent:'Copilot',artifacts:[pr],claims:[{decision,relation:'implements'}]}});
  // Only the owner connects the webhook; a merged PR signed with that secret confirms the decision.
  await assert.rejects(call(member,'github.hook',{projectId:id,op:'create'}),e=>e.status==='PERMISSION_DENIED');
  const hook=await call(owner,'github.hook',{projectId:id,op:'create'});
  const send=async(body,event='pull_request',key=hook.secret)=>{const raw=JSON.stringify(body);return fetch(`${base}/mcp/github?p=${id}`,{method:'POST',headers:{'content-type':'application/json','x-github-event':event,'x-hub-signature-256':'sha256='+createHmac('sha256',key).update(raw).digest('hex')},body:raw});};
  assert.equal((await send({zen:'x'},'ping')).status,200);
  assert.equal((await send({action:'closed',pull_request:{merged:true,html_url:pr}},'pull_request','wrong')).status,401);
  const res=await send({action:'closed',pull_request:{number:12,merged:true,merge_commit_sha:'abc123',html_url:pr,title:'주문 화면',body:`결정: [${decision}]`}});
  assert.equal(res.status,200);assert.deepEqual((await res.json()).decisions,[decision]);
  view=await call(member,'projects.get',{projectId:id});
  const mark=view.opening.map.implemented[decision].at(-1);assert.equal(mark.merged,true);assert.equal(mark.sha,'abc123');assert.equal(view.opening.work.github.connectedAt>0,true);
  const explained=(await rpc(token,'tools/call',{name:'explain',arguments:{decision}})).content[0].text;console.log(explained.slice(0,400));
  // PR 결정 확인 (D294): run the workflow's own script as GitHub Actions would, against this MCP with a read-only token.
  const effect=[...context.matchAll(/\[([^\]\s]+:effect:[^\]\s]+)\]/g)][0][1];
  await call(member,'map.rebuttal',{projectId:id,op:'raise',nodeId:effect,question:'절반이 맞는 목표인가?'});
  const reader=(await call(member,'mcp.tokens',{projectId:id,op:'create',label:'Actions',write:false})).token;
  const yml=readFileSync(new URL('../public/tmgo-pr-check.yml',import.meta.url),'utf8'),script=yml.split("<<'SCRIPT'\n")[1].split('\n          SCRIPT')[0].replace(/^ {10}/gm,'');
  const dir=mkdtempSync(tmpdir()+'/tmgo-'),event=dir+'/event.json',summary=dir+'/summary.md';
  writeFileSync(event,JSON.stringify({pull_request:{body:`고친 것\n결정: [${decision}] [${effect}] [사라진:id]`}}));writeFileSync(summary,'');
  const log=execFileSync('node',['--input-type=module'],{input:script,env:{...process.env,GITHUB_EVENT_PATH:event,GITHUB_STEP_SUMMARY:summary,TMGO_TOKEN:reader,TMGO_MCP:`${base}/mcp`},encoding:'utf8'});
  const table=readFileSync(summary,'utf8');console.log(table,log);
  assert.match(table,/주문이 오래 걸린다 \| 병합 확인/);assert.match(table,/아직 논의 중: 절반이 맞는 목표인가\?/);assert.match(table,/사라진:id.*지금 맵에 없는 결정/);
  assert.match(log,/::warning title=팀 결정::.*아직 논의 중/);assert.match(log,/::warning title=팀 결정::사라진:id/);
  // 팀 규칙 동기화 (D295): an adopted 규칙 lands in AGENTS.md's tmgo:rules block; a second run changes nothing.
  const sub={workId:(await rpc(token,'tools/call',{name:'submit_work',arguments:{confirmation:'커밋 메시지는 한국어로 씁시다',summary:'규칙 제안',agent:'Copilot',new_judgments:[{kind:'규칙',text:'커밋 메시지는 한국어로 쓴다'}]}})).content[0].text.match(/맥락 기록을 받았어요\(([a-f\d]+)\)/)[1]};
  view=await call(owner,'projects.get',{projectId:id});
  const ruleNode=Object.entries(view.opening.map.nodes).find(([,n])=>n.content==='커밋 메시지는 한국어로 쓴다')[0];
  await call(owner,'map.review',{projectId:id,nodeId:ruleNode,choice:'confirm',expectedRevision:view.opening.map.revision,expectedMeetingRevision:view.opening.meeting?.revision||0});
  const sync=readFileSync(new URL('../public/tmgo-rules-sync.yml',import.meta.url),'utf8').split("<<'SCRIPT'\n")[1].split('\n          SCRIPT')[0].replace(/^ {10}/gm,'');
  const repo=mkdtempSync(tmpdir()+'/tmgo-repo-'),out=repo+'.out';writeFileSync(repo+'/AGENTS.md','# 우리 규칙\n\n- 테스트를 먼저 쓴다\n');
  const runSync=()=>{writeFileSync(out,'');execFileSync('node',['--input-type=module'],{cwd:repo,input:sync,env:{...process.env,GITHUB_OUTPUT:out,TMGO_TOKEN:reader,TMGO_MCP:`${base}/mcp`},encoding:'utf8'});return readFileSync(out,'utf8').trim();};
  assert.equal(runSync(),'changed=true');const agents=readFileSync(repo+'/AGENTS.md','utf8');console.log(agents);
  assert.match(agents,/^# 우리 규칙\n\n- 테스트를 먼저 쓴다\n/,'outside the block stays');assert.match(agents,/<!-- tmgo:rules:start -->[\s\S]*커밋 메시지는 한국어로 쓴다[\s\S]*<!-- tmgo:rules:end -->/);
  assert.equal(runSync(),'changed=false','unchanged rules open no PR');
  // 결정 필요 이슈 (D296): the labeled issue goes up as a proposal on the decision it names, and a comment is prepared.
  const issueYml=readFileSync(new URL('../public/tmgo-issue-topic.yml',import.meta.url),'utf8').split("<<'SCRIPT'\n")[1].split('\n          SCRIPT')[0].replace(/^ {10}/gm,'');
  const work=mkdtempSync(tmpdir()+'/tmgo-issue-');writeFileSync(work+'/event.json',JSON.stringify({issue:{number:31,title:'음성 인식이 시끄러운 매장에서 안 된다',html_url:'https://github.com/team/app/issues/31',body:`결정: [${decision}]`}}));
  execFileSync('node',['--input-type=module'],{cwd:work,input:issueYml,env:{...process.env,GITHUB_EVENT_PATH:work+'/event.json',TMGO_TOKEN:token,TMGO_MCP:`${base}/mcp`},encoding:'utf8'});
  assert.match(readFileSync(work+'/comment.md','utf8'),/공동 맥락에 자동으로 올리지 않아요/);
  assert.equal((await call(owner,'projects.get',{projectId:id})).opening.work.records.some(r=>r.agent==='GitHub 이슈'),false);
  // Validate the existing topic handoff against Firebase using two independently authenticated connections.
  const second=(await call(owner,'mcp.tokens',{projectId:id,op:'create',label:'Second agent',write:true})).token;
  const tool=(term,name,args)=>rpc(term,'tools/call',{name,arguments:args});
  const topic=JSON.parse((await tool(token,'list_topics',{})).content[0].text).find(c=>!c.target)?.id;
  assert.ok(topic);
  const {version}=await import('../functions/mcp-topic.mjs');
  const evidence=(summary,basis)=>({topic,summary,details:'확인 로그',evidence_only:true,artifacts:[pr],based_on:[basis]});
  const basis={decision,version:version('주문이 오래 걸린다')};
  const result=await tool(token,'submit_work',evidence('첫 AI의 확인 결과',basis));
  assert.equal(result.isError,undefined);
  assert.equal((await tool(reader,'submit_work',evidence('읽기 전용 제출',basis))).isError,true);
  assert.equal((await tool(token,'submit_work',{...evidence('섞인 요청',basis),claims:[{decision,relation:'implements'}]})).isError,true);
  const handoff=(await tool(second,'get_topic',{topic})).content[0].text;
  assert.match(handoff,/첫 AI의 확인 결과/);assert.doesNotMatch(handoff,/기준이 바뀜/);
  await tool(second,'submit_work',evidence('다음 AI가 이어받은 결과',basis));
  await tool(second,'submit_work',evidence('별도 결정 확인 결과',{decision:effect,version:version('주문 시간이 준다')}));
  view=await call(owner,'projects.get',{projectId:id});
  assert.equal(view.opening.work.records.find(r=>r.summary==='첫 AI의 확인 결과').items.length,0);
  await call(owner,'map.edit',{projectId:id,nodeId:decision,text:'주문 흐름에서 대기 시간부터 줄인다',expectedRevision:view.opening.map.revision,expectedMeetingRevision:view.opening.meeting?.revision||0});
  const updated=(await call(owner,'projects.get',{projectId:id})).opening.work.records.filter(r=>r.topic===topic);
  assert.deepEqual(updated.filter(r=>r.stale.length).map(r=>r.summary).sort(),['다음 AI가 이어받은 결과','첫 AI의 확인 결과'].sort());
  assert.match((await tool(second,'get_topic',{topic})).content[0].text,/기준이 바뀜/);

  // Predeclare through the public MCP endpoint. Concurrent retries must create just one record.
  const request_id=randomUUID().replaceAll('-','').slice(0,24),start={request_id,decisions:[decision,effect],plan:'주문 대기를 줄이고 효과를 확인한다',agent:'Codex'};
  assert.equal((await tool(reader,'start_work',start)).isError,true);
  const starts=await Promise.all([tool(token,'start_work',start),tool(token,'start_work',start)]);
  for(const r of starts)assert.equal(JSON.parse(r.content[0].text).work_id,request_id);
  view=await call(owner,'projects.get',{projectId:id});
  const declared=view.opening.work.records.filter(r=>r.id===request_id);
  assert.equal(declared.length,1);assert.ok(declared[0].items.every(i=>i.status==='working'));
  await assert.rejects(call(member,'work.done',{projectId:id,workId:request_id,done:true}),/결과를 올린 뒤/);
  // A team edit during coding leaves the original basis intact and does not mark the new wording implemented.
  await call(owner,'map.edit',{projectId:id,nodeId:decision,text:'주문 대기 시간을 화면에 보여 준다',expectedRevision:view.opening.map.revision,expectedMeetingRevision:view.opening.meeting?.revision||0});
  const completion={work_id:request_id,summary:'주문 화면 구현',outcomes:[{decision,result:'as_decided',text:'시작할 때 읽은 기준대로 구현'},{decision:effect,result:'differs',text:'속도 개선은 아직 확인하지 못해 측정이 필요하다'}]};
  const finishes=await Promise.all([tool(token,'submit_work',completion),tool(token,'submit_work',completion)]);
  assert.equal(finishes.filter(r=>!r.isError).length,1,'only one concurrent submission finishes the record');
  view=await call(owner,'projects.get',{projectId:id});
  const finished=view.opening.work.records.find(r=>r.id===request_id);
  assert.ok(finished.submittedAt);assert.equal(finished.plan,start.plan);
  assert.deepEqual(finished.stale.map(d=>d.id),[decision]);
  assert.equal(finished.items.filter(i=>i.status==='open').length,1);
  assert.equal((view.opening.map.implemented?.[decision]||[]).filter(m=>m.workId===request_id).length,0);
  assert.equal((view.opening.map.implemented?.[effect]||[]).filter(m=>m.workId===request_id).length,0);
  await call(member,'work.done',{projectId:id,workId:request_id,done:true});
  assert.ok((await call(owner,'projects.get',{projectId:id})).opening.work.records.find(r=>r.id===request_id).done);

});

test('confirmed context travels from MCP to direct team review and incremental local files without a preparation round',async()=>{
 const owner=await user('review-owner'),member=await user('review-member'),outsider=await user('review-outsider');
 for(const who of [owner,member,outsider])await call(who,'profile.save',{name:who===owner?'민지':'지훈',email:'t@example.test',github:'team-x',phone:'',visibility:{name:true,email:false,github:false,phone:false}});
 const id=(await call(owner,'projects.create',{name:'즉시 반영 검증',projectType:'problem-solving',requestId:randomUUID()})).project.id;
 await call(member,'invites.accept',{code:(await call(owner,'invites.create',{projectId:id})).code});
 const {token}=await call(member,'mcp.tokens',{projectId:id,op:'create',label:'Codex',write:true}),tool=(name,args)=>rpc(token,'tools/call',{name,arguments:args});
 const input={request_id:randomUUID().replaceAll('-','').slice(0,24),summary:'검색 범위',confirmation:'제목으로만 검색합시다',new_judgments:[{kind:'기능',text:'자료 제목에서 검색한다',reason:'찾을 범위를 팀이 이해하기 쉽게 한다'}]};
 assert.equal((await tool('submit_work',{summary:'테스트 로그',details:'실패해서 다른 방법을 찾는 중'})).isError,true);
 let view=await call(owner,'projects.get',{projectId:id});assert.equal(view.opening.work.records.length,0);
 const sent=await Promise.all([tool('submit_work',input),tool('submit_work',input)]);assert.ok(sent.every(r=>!r.isError));
 view=await call(owner,'projects.get',{projectId:id});assert.equal(view.opening.work.records.length,1);assert.equal(view.opening.meeting?.phase==='active',false);
 const [nodeId,node]=Object.entries(view.opening.map.nodes).find(([,n])=>n.content==='자료 제목에서 검색한다');assert.equal(node.by,member.uid);assert.equal(node.personal,true);
 assert.match((await tool('get_context',{})).content[0].text,/자료 제목에서 검색한다/);
 const sync1=JSON.parse((await tool('sync_context',{known:{}})).content[0].text),known=Object.fromEntries(Object.entries(sync1.files).map(([path,text])=>[path,(awaitHash(text))]));
 const rev=()=>({expectedRevision:view.opening.map.revision,expectedMeetingRevision:view.opening.meeting?.revision||0});
 await assert.rejects(call(outsider,'map.review',{projectId:id,nodeId,choice:'confirm',...rev()}),e=>e.status==='PERMISSION_DENIED');
 await assert.rejects(call(owner,'map.review',{projectId:id,nodeId,choice:'confirm',...rev(),expectedRevision:0}),e=>e.status==='FAILED_PRECONDITION');
 await call(owner,'map.edit',{projectId:id,nodeId,text:'현재 프로젝트의 자료 제목에서 검색한다',...rev()});view=await call(owner,'projects.get',{projectId:id});
 await call(owner,'map.review',{projectId:id,nodeId,choice:'confirm',...rev()});view=await call(owner,'projects.get',{projectId:id});
 assert.equal(view.opening.map.edits[nodeId].personal,false);assert.equal(view.opening.map.edits[nodeId].review.by,owner.uid);assert.equal(view.opening.map.nodes[nodeId].by,member.uid);
 await assert.rejects(call(member,'map.review',{projectId:id,nodeId,choice:'confirm',...rev()}),e=>e.status==='FAILED_PRECONDITION');
 const sync2=JSON.parse((await tool('sync_context',{known})).content[0].text);assert.ok(Object.values(sync2.files).some(t=>t.includes('현재 프로젝트의 자료 제목에서 검색한다')));assert.ok(Object.keys(sync2.files).length<Object.keys(sync1.files).length,'only changed files return');
 const second={...input,request_id:randomUUID().replaceAll('-','').slice(0,24),confirmation:'태그도 검색합시다',new_judgments:[{kind:'기능',text:'태그에서도 검색한다'}]};await tool('submit_work',second);view=await call(owner,'projects.get',{projectId:id});
 const excluded=Object.entries(view.opening.map.nodes).find(([,n])=>n.content==='태그에서도 검색한다')[0];await call(owner,'map.review',{projectId:id,nodeId:excluded,choice:'exclude',...rev()});
 view=await call(owner,'projects.get',{projectId:id});assert.ok(view.opening.map.removals[excluded]);assert.equal(view.opening.map.nodes[excluded].content,'태그에서도 검색한다');assert.doesNotMatch((await tool('get_context',{})).content[0].text.split('## 버리거나')[0],/태그에서도 검색한다/);
});
function awaitHash(text){return createHash('sha256').update(text).digest('hex');}
