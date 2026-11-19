// Emulator check (run with firebase emulators:exec): deleting a project revokes its AI connections.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const project='demo-teamflow',base=`http://127.0.0.1:5001/${project}/asia-northeast3`;
async function user(label){const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:`${label}-${randomUUID()}@example.test`,password:randomUUID(),returnSecureToken:true})});const j=await r.json();return {token:j.idToken,uid:j.localId};}
async function call(who,action,input={}){const r=await fetch(`${base}/workspace`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${who.token}`},body:JSON.stringify({data:{action,input,expectedUid:who.uid}})});const j=await r.json();if(j.error)throw new Error(j.error.message);return j.result;}
test('deleting a project revokes its AI connections',async()=>{
  const owner=await user('owner');await call(owner,'profile.save',{name:'owner',email:'owner@example.test',github:'team-owner',phone:'',visibility:{name:true,email:true,github:true,phone:true}});
  const created=await call(owner,'projects.create',{name:'삭제 확인',projectType:'problem-solving',requestId:randomUUID()}),id=created.project.id;
  const {token}=await call(owner,'mcp.tokens',{projectId:id,op:'create',label:'삭제 확인',write:false});
  const ping=()=>fetch(`${base}/mcp`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'ping'})});
  assert.equal((await ping()).status,200);
  const got=await call(owner,'projects.get',{projectId:id});
  await call(owner,'projects.delete',{projectId:id,expectedRevision:got.project.accessRevision,confirmation:got.project.name});
  assert.equal((await ping()).status,401);
});
