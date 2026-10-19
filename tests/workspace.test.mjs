import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {profileInput,validInvite,handleWorkspace} from '../functions/workspace.mjs';

const code=(await readFile(new URL('../public/workspace.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/m,'').replace(/^export /gm,'');
const fields=runInNewContext(code+'\nprofileFields');
const mount=runInNewContext(code+'\nmountWorkspace',{URLSearchParams,location:{search:''}});
test('contact profile accepts name, contact email, GitHub handle and optional phone only',()=>{
  const valid={name:'팀원',email:'member@example.test',github:'@team-member',phone:''};
  assert.deepEqual(profileInput(valid),{...valid,github:'team-member'});
  for(const input of [{...valid,name:''},{...valid,email:'invalid'},{...valid,github:'https://github.com/member'},{...valid,github:'invalid--handle'},{...valid,phone:'abc'},{...valid,ownerId:'other'},{...valid,bio:'intro'},{...valid,phone:1}])assert.throws(()=>profileInput(input));
  assert.equal(profileInput({...valid,phone:'010-1234-5678'}).phone,'010-1234-5678');
});
test('Google profile fills editable defaults and saved contact values take precedence',()=>{
  assert.deepEqual(JSON.parse(JSON.stringify(fields({}, {displayName:'구글 이름',email:'google@example.test'}))),{name:'구글 이름',email:'google@example.test',github:'',phone:''});
  assert.equal(fields({email:'contact@example.test',name:'팀 이름'},{email:'google@example.test'}).email,'contact@example.test');
});
test('signed-out transition clears rendered project contacts immediately',()=>{
  let observer;
  const app={innerHTML:'비공개 연락처',addEventListener(){}};
  mount({app,icon:()=>'',esc:x=>x,watch:next=>{observer=next;next({ready:true,configured:true,user:null});},call:()=>assert.fail('signed out must not query')});
  assert.ok(!app.innerHTML.includes('비공개 연락처'));assert.match(app.innerHTML,/Google로 시작하기/);
  observer({ready:false,configured:true,user:null});assert.match(app.innerHTML,/계정 확인 중/);
});
test('a late account response cannot display a previous account after signout',async()=>{
  let observer,complete;
  const app={innerHTML:'',addEventListener(){}};
  mount({app,icon:()=>'',esc:x=>x,watch:next=>{observer=next;next({ready:true,user:{uid:'a'}});},call:()=>new Promise(resolve=>{complete=resolve;})});
  observer({ready:true,configured:true,user:null});
  complete({profile:{name:'이전 계정'},projects:[{id:'a',name:'비공개 프로젝트'}]});
  await Promise.resolve();await Promise.resolve();
  assert.ok(!app.innerHTML.includes('비공개 프로젝트'));assert.match(app.innerHTML,/Google로 시작하기/);
});

test('expired, exhausted, revoked and replaced invitations cannot authorize membership',()=>{
  const invite={expiresAt:Date.now()+60000,uses:0,maxUses:20},project={activeInviteHash:'current'};
  assert.doesNotThrow(()=>validInvite(invite,project,'current'));
  for(const [i,p,key] of [[null,project,'current'],[invite,null,'current'],[{...invite,expiresAt:Date.now()-1},project,'current'],[{...invite,uses:20},project,'current'],[{...invite,revoked:true},project,'current'],[invite,project,'old']])assert.throws(()=>validInvite(i,p,key),e=>e.code==='not-found');
});

test('the server rejects an action bound to another account before any database access',async()=>{
  await assert.rejects(handleWorkspace({auth:{uid:'new'},data:{action:'profile.save',input:{},expectedUid:'old'}},{}),e=>e.code==='permission-denied');
});

async function creationFixture(create=async()=>({project:{id:'created'}})) {
  const handlers={},calls=[],destinations=[],status={};let observer;
  const requestId='12345678-1234-4234-8234-123456789abc';
  const app={innerHTML:'',addEventListener:(event,handler)=>{handlers[event]=handler;},querySelector:()=>({focus(){}})};
  const location={search:'',assign:value=>destinations.push(value)};
  const mount=runInNewContext(code+'\nmountWorkspace',{URLSearchParams,location,crypto:{randomUUID:()=>requestId},FormData:class{constructor(form){return Object.entries(form.values);}}});
  mount({app,icon:()=>'',esc:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),watch:next=>{observer=next;next({ready:true,user:{uid:'owner'}});},call:async(action,input)=>{
    calls.push({action,input});
    if(action==='account')return {profile:{name:'팀원'},projects:[]};
    return create(input);
  }});
  await Promise.resolve();await Promise.resolve();
  return {app,calls,destinations,status,observer,requestId,
    click:action=>handlers.click({target:{closest:()=>({dataset:{workspaceAction:action}})}}),
    input:(name,value)=>handlers.input({target:{name,value,closest:()=>true}}),
    submit:values=>handlers.submit({preventDefault(){},target:{closest:()=>({dataset:{workspaceForm:'create',requestId},values,querySelector:()=>status,querySelectorAll:()=>[]})}})
  };
}
test('project creation shows one field per screen and keeps both drafts when moving back',async()=>{
  const f=await creationFixture();await f.click('create');
  assert.match(f.app.innerHTML,/<input name="name"/);assert.doesNotMatch(f.app.innerHTML,/<textarea/);
  await f.submit({name:'  '});assert.match(f.status.textContent,/이름을 입력/);
  await f.submit({name:'우리 팀'});
  assert.match(f.app.innerHTML,/<textarea name="goal"/);assert.doesNotMatch(f.app.innerHTML,/<input name="name"/);
  f.input('goal','첫 줄\n둘째 줄');await f.click('creation-back');
  assert.match(f.app.innerHTML,/value="우리 팀"/);
  await f.submit({name:'변경한 이름'});assert.match(f.app.innerHTML,/첫 줄\n둘째 줄/);
  assert.equal(f.calls.filter(c=>c.action==='projects.create').length,0);
  await f.submit({goal:'첫 줄\n둘째 줄'});
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls.at(-1))),{action:'projects.create',input:{name:'변경한 이름',goal:'첫 줄\n둘째 줄',requestId:f.requestId}});
  assert.deepEqual(f.destinations,['?workspace=created']);
});
test('creation allows an empty goal and retries a failed save with the same request identity',async()=>{
  let attempts=0;const f=await creationFixture(async()=>{if(!attempts++)throw {code:'functions/unavailable'};return {project:{id:'created'}};});
  await f.click('create');await f.submit({name:'재시도'});await f.submit({goal:''});
  assert.match(f.status.textContent,/서버에 연결하지 못/);assert.deepEqual(f.destinations,[]);
  await f.submit({goal:''});
  const writes=f.calls.filter(c=>c.action==='projects.create');
  assert.equal(writes.length,2);assert.deepEqual(writes[0].input,writes[1].input);
  assert.equal(writes[0].input.goal,'');assert.deepEqual(f.destinations,['?workspace=created']);
});
test('closing the creation screen retains the draft, switching accounts discards it',async()=>{
  const f=await creationFixture();await f.click('create');f.input('name','이전 계정의 초안');
  await f.click('creation-close');assert.match(f.app.innerHTML,/내 프로젝트/);
  await f.click('create');assert.match(f.app.innerHTML,/value="이전 계정의 초안"/);
  f.observer({ready:true,user:{uid:'other'}});await Promise.resolve();await Promise.resolve();
  await f.click('create');assert.doesNotMatch(f.app.innerHTML,/이전 계정의 초안/);
});
