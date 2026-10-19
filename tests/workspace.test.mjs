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
