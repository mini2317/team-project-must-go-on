// Emulator walk-through (D293): an AI reads decisions over MCP, submits work with a PR link, and the merged PR's signed
// webhook raises that decision to 병합 확인. Run: firebase emulators:exec --only auth,firestore,functions,database "node --test tests/github-mcp.integration.mjs"
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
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
  const tools=(await rpc(token,'tools/list')).tools.map(t=>t.name);assert.deepEqual(tools.sort(),['explain','find_decisions','get_context','submit_work']);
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
});
