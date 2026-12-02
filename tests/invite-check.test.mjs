import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {checkInvite} from '../functions/invite-check.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
function fakeDb(docs){
 const store=new Map(Object.entries(docs));
 const ref=path=>({path,get:async()=>({data:()=>store.get(path)})});
 return {doc:ref,runTransaction:async fn=>fn({get:async r=>({data:()=>store.get(r.path)}),set:(r,v)=>store.set(r.path,v)}),store};
}
const code='A'.repeat(22),codeHash=hash(code),now=Date.now();
const call=(db,c=code,ip='1.2.3.4')=>checkInvite({data:{code:c},rawRequest:{ip}},db);

test('signed-out invite check tells only whether the link works',async()=>{
 const invite={projectId:'p1',createdAt:now,expiresAt:now+1e6,uses:0,maxUses:20};
 const db=fakeDb({[`tmgo_invites/${codeHash}`]:invite,'tmgo_projects/p1':{name:'비밀 프로젝트',activeInviteHash:codeHash,memberIds:['u']}});
 const ok=await call(db);assert.deepEqual(ok,{status:'active'},'no project name or owner in the answer');
 db.store.set(`tmgo_invites/${codeHash}`,{...invite,expiresAt:now-1});assert.equal((await call(db)).status,'expired');
 db.store.set(`tmgo_invites/${codeHash}`,{...invite,uses:20});assert.equal((await call(db)).status,'full');
 assert.equal((await call(db,'B'.repeat(22))).status,'missing');
 await assert.rejects(call(db,'short'),/초대 코드/);
});

test('signed-out invite checks are limited per caller address',async()=>{
 const db=fakeDb({});
 for(let i=0;i<20;i++)await call(db,'C'.repeat(22),'9.9.9.9');
 await assert.rejects(call(db,'C'.repeat(22),'9.9.9.9'),/요청이 많습니다/);
 assert.equal((await call(db,'C'.repeat(22),'8.8.8.8')).status,'missing','another address is not blocked');
});

test('changing an untrusted forwarded prefix cannot reset the invite limit',async()=>{
 const db=fakeDb({});
 const forwarded=(prefix,peer='203.0.113.8')=>checkInvite({data:{code},rawRequest:{ip:prefix,get:name=>name==='x-forwarded-for'?`${prefix}, ${peer}`:undefined}},db);
 for(let i=1;i<=20;i++)assert.equal((await forwarded(`198.51.100.${i}`)).status,'missing');
 await assert.rejects(forwarded('198.51.100.21'),/요청이 많습니다/);
 assert.equal((await forwarded('198.51.100.21','203.0.113.9')).status,'missing');
});
