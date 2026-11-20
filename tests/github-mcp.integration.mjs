// Emulator walk-through (D293): an AI reads decisions over MCP, submits work with a PR link, and the merged PR's signed
// webhook raises that decision to 병합 확인. Run: firebase emulators:exec --only auth,firestore,functions,database "node --test tests/github-mcp.integration.mjs"
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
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
  const tools=(await rpc(token,'tools/list')).tools.map(t=>t.name);assert.deepEqual(tools.sort(),['explain','find_decisions','get_context','get_handoff','submit_work']);
  const context=(await rpc(token,'tools/call',{name:'get_context',arguments:{}})).content[0].text;console.log(context.slice(0,600));
  const ids=[...context.matchAll(/\[([^\]\s]+)\]/g)].map(m=>m[1]),decision=ids.find(x=>x.includes(":problem:"));assert.ok(decision,'context lists decision ids');
  const found=(await rpc(token,'tools/call',{name:'find_decisions',arguments:{query:'주문'}})).content[0].text;assert.match(found,/주문/);
  const pr='https://github.com/team/app/pull/12';
  await rpc(token,'tools/call',{name:'submit_work',arguments:{summary:'주문 화면',agent:'Copilot',artifacts:[pr],claims:[{decision,relation:'implements'}]}});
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
  const sub={workId:(await rpc(token,'tools/call',{name:'submit_work',arguments:{summary:'규칙 제안',agent:'Copilot',new_judgments:[{kind:'규칙',text:'커밋 메시지는 한국어로 쓴다'}]}})).content[0].text.match(/작업 ([a-f\d]+)/)[1]};
  await call(owner,'work.decide',{projectId:id,workId:sub.workId,index:0,choice:'adopt'});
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
  assert.match(readFileSync(work+'/comment.md','utf8'),/AI 작업 탭에 제안으로 올렸어요 \(다룬 결정 1개\)/);
  const rec=(await call(owner,'projects.get',{projectId:id})).opening.work.records.find(r=>r.agent==='GitHub 이슈');
  assert.equal(rec.summary,'이슈 #31: 음성 인식이 시끄러운 매장에서 안 된다');assert.equal(rec.items[0].relation,'questions');assert.equal(rec.items[0].status,'open');
  // Two separately authenticated agents carry the same topic link through a decision change.
  const second=(await call(owner,'mcp.tokens',{projectId:id,op:'create',label:'Second agent',write:true})).token;
  const readTopic=async(term,topic=decision,project=id)=>rpc(term,'tools/call',{name:'get_handoff',arguments:{project,topic}});
  const read=async(term,topic=decision)=>JSON.parse((await readTopic(term,topic)).content[0].text);
  const start=await read(token),other=await read(second,effect);
  assert.equal((await readTopic(second,decision,'wrong-project')).isError,true);
  const handoff=(snapshot,summary,submission)=>({summary,agent:'Related work',details:'결과 근거',artifacts:[pr],
    handoff:{project:id,topic:snapshot.id,basis:snapshot.basis,submission}});
  const sendResult=(term,args)=>rpc(term,'tools/call',{name:'submit_work',arguments:args});
  const first=handoff(start,'첫 AI의 확인 결과','test-first');
  assert.equal((await sendResult(reader,first)).isError,true);
  const repeated=await Promise.all([sendResult(token,first),sendResult(token,first)]);
  assert.equal(repeated[0].content[0].text,repeated[1].content[0].text);
  assert.equal((await sendResult(token,{...first,summary:'다른 내용'})).isError,true);
  const next=await read(second);
  assert.equal(next.results.length,1);
  assert.equal(next.results[0].summary,'첫 AI의 확인 결과');
  assert.equal(next.results[0].needsReview,false);
  const implemented=await sendResult(second,handoff(next,'다음 AI가 이어받은 결과','test-next'));
  assert.equal(implemented.isError,undefined);
  await sendResult(second,handoff(other,'별도 안건 결과','test-other'));
  view=await call(owner,'projects.get',{projectId:id});
  await call(owner,'map.edit',{projectId:id,nodeId:decision,text:'주문 흐름에서 대기 시간부터 줄인다',expectedRevision:view.opening.map.revision,expectedMeetingRevision:view.opening.meeting?.revision||0});
  const after=await read(second);
  assert.match(after.decision.text,/대기 시간/);
  assert.equal(after.results.length,2);
  assert.ok(after.results.every(r=>r.needsReview));
  assert.equal((await read(second,effect)).results[0].needsReview,false);
  const updates=(await call(owner,'projects.get',{projectId:id})).opening.work.records.filter(r=>r.handoff);
  assert.equal(updates.filter(r=>r.handoff.needsReview).length,2);

});
