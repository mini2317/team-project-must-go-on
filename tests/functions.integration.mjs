import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';

const project='demo-teamflow';
const callable=`http://127.0.0.1:5001/${project}/asia-northeast3/workspace`;
async function user(label) {
  const email=`${label}-${randomUUID()}@example.test`,password=randomUUID();
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  const result=await response.json();assert.equal(response.status,200);return {token:result.idToken,uid:result.localId,email,password};
}
async function call(who,action,input={}) {
  const response=await fetch(callable,{method:'POST',headers:{'content-type':'application/json',...(who?{authorization:`Bearer ${who.token}`}:{})},body:JSON.stringify({data:{action,input,expectedUid:who?.uid||null}})});
  const result=await response.json();
  if(result.error)throw Object.assign(new Error(result.error.message),{status:result.error.status});
  assert.equal(response.status,200);return result.result;
}
async function savedUser(label) {const who=await user(label);await call(who,'profile.save',{name:label,email:`${label}@example.test`,github:`team-${label}`,phone:'',visibility:{name:true,email:true,github:true,phone:true}});return who;}
const rejects=(promise,status)=>assert.rejects(promise,error=>error.status===status);

test('callable authentication, onboarding, project ownership, invitation and contacts end to end',async t=>{
  const owner=await savedUser('owner'),member=await savedUser('member'),outsider=await savedUser('outsider'),newcomer=await user('new');
  let id,code,creationInput;
  await t.test('authentication and onboarding are required; spoofed owner fields rejected',async()=>{
    await rejects(call(null,'account'),'UNAUTHENTICATED');
    assert.equal((await call(newcomer,'account')).profile,null);
    await rejects(call(newcomer,'projects.create',{name:'금지',requestId:randomUUID()}),'FAILED_PRECONDITION');
    await rejects(call(owner,'projects.create',{name:'금지',ownerId:outsider.uid,requestId:randomUUID()}),'INVALID_ARGUMENT');
    await rejects(call(owner,'profile.save',{name:'팀원',email:'x',github:'bad handle!'}),'INVALID_ARGUMENT');
  });
  await t.test('creating a blank project is idempotent and isolated to its owner',async()=>{
    const input={name:'새 팀 프로젝트',projectType:'game',requestId:randomUUID()};
    const [a,b]=await Promise.all([call(owner,'projects.create',input),call(owner,'projects.create',input)]);
    creationInput=input;id=a.project.id;assert.equal(id,b.project.id);
    assert.equal((await call(owner,'account')).projects.length,1);
    assert.equal((await call(outsider,'account')).projects.length,0);
    await rejects(call(outsider,'projects.get',{projectId:id}),'PERMISSION_DENIED');
  });
  await t.test('only the owner can issue invitations and preview exposes no contact information',async()=>{
    await rejects(call(outsider,'invites.create',{projectId:id}),'PERMISSION_DENIED');
    code=(await call(owner,'invites.create',{projectId:id})).code;
    const preview=await call(member,'invites.preview',{code});assert.equal(preview.project.name,'새 팀 프로젝트');
    assert.ok(!JSON.stringify(preview).includes('@example.test'));assert.ok(!JSON.stringify(preview).includes(owner.uid));
    await rejects(call(newcomer,'invites.accept',{code}),'FAILED_PRECONDITION');
  });
  await t.test('concurrent accept and repeated accept do not duplicate memberships',async()=>{
    const results=await Promise.all([call(member,'invites.accept',{code}),call(member,'invites.accept',{code})]);
    assert.equal(results.filter(r=>r.alreadyJoined===false).length,1);
    const data=await call(member,'projects.get',{projectId:id});assert.equal(data.members.length,2);assert.ok(results.every(result=>result.project.accessRevision===data.project.accessRevision));
    assert.ok(data.members.some(p=>p.email===owner.email));assert.equal((await call(member,'account')).projects.length,1);
    await rejects(call(member,'invites.revoke',{projectId:id}),'PERMISSION_DENIED');
  });
  await t.test('shared preparation scope is owner-only, validates all modes and rejects stale revisions without touching answers',async()=>{
    const initial=(await call(member,'projects.get',{projectId:id})).opening;
    assert.deepEqual(initial.requirements,{revision:0,items:{goal:'required',importance:'required',solution:'later',evidence:'later'}});
    const items={goal:'required',importance:'optional',solution:'required',evidence:'later'},input={projectId:id,expectedRevision:0,items};
    await rejects(call(member,'projects.requirements',input),'PERMISSION_DENIED');
    await rejects(call(outsider,'projects.requirements',input),'PERMISSION_DENIED');
    for(const bad of [{...input,ownerId:member.uid},{...input,items:{...items,evidence:'arbitrary'}},{...input,items:{goal:'required'}},{...input,items:{...items,unknown:'later'}},{...input,expectedRevision:-1}])await rejects(call(owner,'projects.requirements',bad),'INVALID_ARGUMENT');
    const result=await call(owner,'projects.requirements',input);assert.deepEqual(result.requirements,{revision:1,items});
    await rejects(call(owner,'projects.requirements',{...input,items:{...items,solution:'later'}}),'FAILED_PRECONDITION');
    const shared=(await call(member,'projects.get',{projectId:id})).opening;assert.deepEqual(shared.requirements,result.requirements);assert.deepEqual(shared.answers,initial.answers);assert.deepEqual(shared.mappings,initial.mappings);
    const answer='해결법: 도구 만들기\n자료: 참고 링크',preparation={schema:'purpose-v1',stage:'review',statement:'도구 만들기',reason:'',spans:[{label:'solution',start:0,end:11},{label:'evidence',start:12,end:21}]};
    const own=(await call(outsider,'projects.create',{name:'준비 범위 보존',projectType:'problem-solving',requestId:randomUUID()})).project.id;
    await call(outsider,'projects.start',{projectId:own,expectedRevision:0,items});
    const connected=await call(outsider,'projects.connect',{projectId:own,expectedRevision:0,answer,preparation});
    await rejects(call(outsider,'projects.requirements',{projectId:own,expectedRevision:1,items:{goal:'later',importance:'later',solution:'later',evidence:'later'}}),'INVALID_ARGUMENT');
    const shortened=await call(outsider,'projects.requirements',{projectId:own,expectedRevision:1,items:{goal:'required',importance:'later',solution:'later',evidence:'later'}});assert.equal(shortened.question,'현재 프로젝트에서 해결하거나 달성하려는 것은 무엇인가요?');
    const preserved=(await call(outsider,'projects.get',{projectId:own})).opening;assert.deepEqual(preserved.mappings[0],connected.mapping);assert.equal(preserved.answers[0].content,answer);
  });
  await t.test('only the owner can start; saved preparation never opens answers until the session starts',async()=>{
    const items={goal:'required',importance:'optional',solution:'required',evidence:'later'},input={projectId:id,expectedRevision:1,items};
    assert.equal((await call(member,'projects.get',{projectId:id})).opening.phase,'preparing');
    await rejects(call(member,'projects.answer',{projectId:id,answer:'시작 전 답변',expectedRevision:0}),'FAILED_PRECONDITION');
    await rejects(call(owner,'projects.connect',{projectId:id,answer:'시작 전 연결',expectedRevision:0,preparation:{schema:'purpose-v1',stage:'review',spans:[],statement:'초안',reason:''}}),'FAILED_PRECONDITION');
    await rejects(call(member,'projects.start',input),'PERMISSION_DENIED');await rejects(call(outsider,'projects.start',input),'PERMISSION_DENIED');
    await rejects(call(owner,'projects.start',{...input,expectedRevision:0}),'FAILED_PRECONDITION');
    await rejects(call(owner,'projects.start',{...input,items:{...items,solution:'invalid'}}),'INVALID_ARGUMENT');
    const started=await call(owner,'projects.start',input);assert.equal(started.phase,'active');assert.equal(started.requirements.revision,2);assert.equal(typeof started.requirements.startedAt,'number');
    const shared=(await call(member,'projects.get',{projectId:id})).opening;assert.equal(shared.phase,'active');assert.deepEqual(shared.requirements,started.requirements);assert.deepEqual(shared.answers,[]);assert.deepEqual(shared.mappings,[]);
    await rejects(call(owner,'projects.start',{...input,expectedRevision:2}),'FAILED_PRECONDITION');
    const changed=await call(owner,'projects.requirements',{...input,expectedRevision:2,items:{...items,solution:'optional'}});assert.equal(changed.phase,'active');assert.equal(changed.requirements.startedAt,started.requirements.startedAt);
    assert.equal((await call(member,'projects.get',{projectId:id})).opening.phase,'active');
  });
  await t.test('profile changes reach teammates and phone remains optional',async()=>{
    await call(member,'profile.save',{name:'변경한 이름',email:'contact@example.test',github:'member-changed',phone:'010-1234-5678',visibility:{name:true,email:true,github:true,phone:true}});
    // A different contact email in the request is ignored: the account email is kept.
    assert.equal((await call(member,'account')).profile.email,member.email);
    const data=await call(owner,'projects.get',{projectId:id});assert.equal(data.members.find(m=>m.uid===member.uid).phone,'010-1234-5678');
    await rejects(call(outsider,'projects.get',{projectId:id}),'PERMISSION_DENIED');
  });
  await t.test('contacts stay private unless marked public, while owners keep their own values',async()=>{
    const fields={name:'변경한 이름',email:member.email,github:'member-changed',phone:'010-1234-5678'},hidden={name:false,email:false,github:false,phone:false};
    assert.deepEqual((await call(member,'account')).profile.visibility,{name:true,email:true,github:true,phone:true});
    await call(member,'profile.save',{...fields,visibility:hidden});
    const team=(await call(owner,'projects.get',{projectId:id})).members.find(m=>m.uid===member.uid);
    for(const key of Object.keys(fields))assert.equal(team[key],key==='name'?fields.name:'');
    const self=(await call(member,'projects.get',{projectId:id})).members.find(m=>m.uid===member.uid);for(const [key,value] of Object.entries(fields))assert.equal(self[key],value);
    await call(member,'profile.save',fields);assert.deepEqual((await call(member,'account')).profile.visibility,{...hidden,name:true});
    await call(member,'profile.save',{...fields,visibility:{...hidden,name:true,github:true}});
    const partial=(await call(owner,'projects.get',{projectId:id})).members.find(m=>m.uid===member.uid);assert.equal(partial.name,fields.name);assert.equal(partial.github,fields.github);assert.equal(partial.email,'');assert.equal(partial.phone,'');
    await rejects(call(member,'profile.save',{...fields,visibility:{...hidden,email:'true'}}),'INVALID_ARGUMENT');
    await rejects(call(member,'profile.save',{...fields,visibility:{...hidden,ownerId:true}}),'INVALID_ARGUMENT');
    await call(member,'profile.save',{...fields,visibility:{name:true,email:true,github:true,phone:true}});
  });
  await t.test('owners retrieve and reuse their original invitation; the legacy revoke API remains compatible',async()=>{
    const original=await call(owner,'invites.get',{projectId:id});assert.equal(original.code,code);assert.equal(original.uses,1);
    await rejects(call(member,'invites.get',{projectId:id}),'PERMISSION_DENIED');await rejects(call(outsider,'invites.get',{projectId:id}),'PERMISSION_DENIED');
    const next=await call(owner,'invites.create',{projectId:id});assert.deepEqual(next,original);assert.equal((await call(owner,'invites.get',{projectId:id})).code,code);
    await call(outsider,'invites.preview',{code});
    await call(owner,'invites.revoke',{projectId:id});assert.deepEqual(await call(owner,'invites.get',{projectId:id}),{status:'missing'});
    await rejects(call(outsider,'invites.accept',{code}),'NOT_FOUND');
    assert.equal((await call(owner,'projects.get',{projectId:id})).members.length,2);
  });
  await t.test('software kinds drive the opening question and preserve separate member answers',async()=>{
    for(const projectType of [undefined,'constructor','website'])await rejects(call(owner,'projects.create',{name:'금지',projectType,requestId:randomUUID()}),'INVALID_ARGUMENT');
    await rejects(call(owner,'projects.create',{name:'금지',goal:'자연어 목표',projectType:'game',requestId:randomUUID()}),'INVALID_ARGUMENT');
    const game=await call(member,'projects.get',{projectId:id});
    assert.equal(game.project.projectType,'game');assert.match(game.opening.question,/해결하거나 달성/);
    await rejects(call(outsider,'projects.answer',{projectId:id,answer:'접근 금지',expectedRevision:0}),'PERMISSION_DENIED');
    const text='  첫 생각\n두 번째 생각  ';
    await call(member,'projects.answer',{projectId:id,answer:text,expectedRevision:0});
    await call(owner,'projects.answer',{projectId:id,answer:'소유자의 답변',expectedRevision:0});
    await rejects(call(member,'projects.answer',{projectId:id,answer:'오래된 화면',expectedRevision:0}),'FAILED_PRECONDITION');
    await rejects(call(owner,'projects.answer',{projectId:id,answer:'위조',expectedRevision:1,uid:member.uid}),'INVALID_ARGUMENT');
    for(const answer of ['', ' '.repeat(5), 'x'.repeat(4001)])await rejects(call(owner,'projects.answer',{projectId:id,answer,expectedRevision:1}),'INVALID_ARGUMENT');
    const saved=await call(owner,'projects.get',{projectId:id});
    assert.equal(saved.opening.answers.length,2);assert.equal(saved.opening.answers.find(a=>a.uid===member.uid).content,text);
    await call(owner,'projects.answer',{projectId:id,answer:'수정한 내 답변',expectedRevision:1});
    assert.equal((await call(member,'projects.get',{projectId:id})).opening.answers.find(a=>a.uid===owner.uid).revision,2);
    const ownerList=await call(owner,'account'),memberList=await call(member,'account');
    assert.deepEqual(Object.keys(ownerList.projects[0].ownAnswer).sort(),['revision','updatedAt']);
    assert.equal(ownerList.projects[0].ownAnswer.revision,2);assert.equal(memberList.projects[0].ownAnswer.revision,1);
    assert.equal(typeof memberList.projects[0].ownAnswer.updatedAt,'number');
    assert.ok(!JSON.stringify(ownerList).includes(text));assert.ok(!JSON.stringify(memberList).includes('수정한 내 답변'));
    const problem=(await call(owner,'projects.create',{name:'문제 해결',projectType:'problem-solving',requestId:randomUUID()})).project;
    assert.equal((await call(owner,'account')).projects.find(p=>p.id===problem.id).ownAnswer,null);
    const start=await call(owner,'projects.get',{projectId:problem.id});
    assert.match(start.opening.question,/해결하거나 달성/);// Same base question; the game project's scope also includes the solution item, so its question adds that sentence.
    assert.ok(game.opening.question.startsWith(start.opening.question));assert.match(game.opening.question,/어떤 방법으로 해결하거나 달성할 수 있나요\?$/);
    await call(owner,'projects.start',{projectId:problem.id,expectedRevision:0,items:{goal:'required',importance:'required',solution:'later',evidence:'later'}});
    const raw='대학생이 팀플에서 어려움을 겪는다',prep={stage:'elements',spans:[{label:'who',start:0,end:3}],problem:'',reason:''};
    await call(owner,'projects.answer',{projectId:problem.id,answer:raw,preparation:prep,expectedRevision:0});
    assert.deepEqual((await call(owner,'projects.get',{projectId:problem.id})).opening.mappings,[]);
    const connection={projectId:problem.id,answer:raw,preparation:{...prep,stage:'review',problem:'팀플의 어려움'},expectedRevision:1};
    const connected=await call(owner,'projects.connect',connection);assert.equal(connected.mapping.content,raw);assert.equal(connected.answer.revision,2);
    assert.equal((await call(owner,'projects.connect',connection)).mapping.id,connected.mapping.id);
    assert.equal((await call(owner,'projects.connect',{...connection,expectedRevision:2})).mapping.id,connected.mapping.id);
    assert.equal((await call(owner,'projects.get',{projectId:problem.id})).opening.mappings.length,1);
    await rejects(call(member,'projects.connect',connection),'PERMISSION_DENIED');
    await rejects(call(owner,'projects.connect',{...connection,preparation:{...connection.preparation,spans:[{label:'who',start:0,end:999}]}}),'INVALID_ARGUMENT');
    await call(owner,'projects.answer',{projectId:problem.id,answer:'새 원문',expectedRevision:2});
    assert.equal((await call(owner,'projects.get',{projectId:problem.id})).opening.mappings[0].content,raw);
    const purposeRaw='목표를 달성하고 싶다. 중요한 이유다.',purposePrep={schema:'purpose-v1',stage:'elements',spans:[{label:'goal',start:0,end:12},{label:'importance',start:13,end:purposeRaw.length}],statement:'',reason:''};
    await call(owner,'projects.answer',{projectId:problem.id,answer:purposeRaw,preparation:purposePrep,expectedRevision:3});
    await call(owner,'projects.connect',{projectId:problem.id,answer:purposeRaw,preparation:{...purposePrep,stage:'review',statement:'목표 달성'},expectedRevision:4});
    const mixed=(await call(owner,'projects.get',{projectId:problem.id})).opening;assert.equal(mixed.schema,'purpose-v1');assert.equal(mixed.mappings.length,2);assert.ok(mixed.mappings.some(m=>m.preparation.problem==='팀플의 어려움'));
    await call(owner,'projects.answer',{projectId:id,answer:purposeRaw,preparation:purposePrep,expectedRevision:2});
    await call(owner,'projects.connect',{projectId:id,answer:purposeRaw,preparation:{...purposePrep,stage:'review',statement:'게임 목표'},expectedRevision:3});
    assert.equal((await call(owner,'projects.get',{projectId:id})).opening.mappings.length,1);
    await rejects(call(owner,'projects.answer',{projectId:id,answer:purposeRaw,preparation:{...purposePrep,spans:[{label:'who',start:0,end:2}]},expectedRevision:4}),'INVALID_ARGUMENT');


  });
  await t.test('Firestore rejects authenticated direct reads and writes',async()=>{
    const url=`http://127.0.0.1:8080/v1/projects/${project}/databases/(default)/documents/tmgo_profiles/${owner.uid}`;
    const headers={'content-type':'application/json',authorization:`Bearer ${owner.token}`};
    assert.equal((await fetch(url,{headers})).status,403);
    const inviteUrl=`http://127.0.0.1:8080/v1/projects/${project}/databases/(default)/documents/tmgo_invites/${createHash('sha256').update(code).digest('hex')}`;
    assert.equal((await fetch(inviteUrl,{headers})).status,403);
    assert.equal((await fetch(url,{method:'PATCH',headers,body:JSON.stringify({fields:{name:{stringValue:'공격'}}})})).status,403);
    assert.equal((await call(owner,'account')).profile.name,'owner');
  });
  await t.test('Storage permits only member uploads under their own path and prevents overwrites',async s=>{
    const {initializeApp,deleteApp}=await import('firebase/app');
    const {getAuth,connectAuthEmulator,signInWithEmailAndPassword}=await import('firebase/auth');
    const {getStorage,connectStorageEmulator,ref,uploadBytes,getBytes,deleteObject}=await import('firebase/storage');
    const instances=[];
    async function storage(who) {
      const app=initializeApp({apiKey:'demo-key',projectId:project,appId:'1:123:web:demo',storageBucket:'demo-teamflow.appspot.com'},who.uid);instances.push(app);
      const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
      await signInWithEmailAndPassword(auth,who.email,who.password);
      const bucket=getStorage(app);connectStorageEmulator(bucket,'127.0.0.1',9199);return bucket;
    }
    try {
      const a=await storage(owner),b=await storage(member),c=await storage(outsider);
      const path=`projects/${id}/files/${owner.uid}/check.txt`,data=new TextEncoder().encode('test attachment');
      await uploadBytes(ref(a,path),data,{contentType:'text/plain'});
      assert.deepEqual(new Uint8Array(await getBytes(ref(b,path))),data);
      await Promise.all([uploadBytes(ref(c,`projects/${id}/files/${outsider.uid}/bad.txt`),data),uploadBytes(ref(b,path),data),uploadBytes(ref(a,path),data),getBytes(ref(c,path)),deleteObject(ref(a,path)),uploadBytes(ref(a,`projects/${id}/files/${owner.uid}/large.bin`),new Uint8Array(10*1024*1024+1))].map(promise=>assert.rejects(promise,e=>e.code==='storage/unauthorized')));
      await s.test('leaving and deletion revoke access, and deletion has no restore path',async()=>{
        const before=await call(owner,'projects.get',{projectId:id}),revision=before.project.accessRevision;
        const input={projectId:id,expectedRevision:revision};
        await rejects(call(owner,'projects.leave',input),'FAILED_PRECONDITION');await rejects(call(outsider,'projects.leave',input),'PERMISSION_DENIED');
        await rejects(call(member,'projects.delete',{...input,confirmation:before.project.name}),'PERMISSION_DENIED');
        await rejects(call(member,'projects.leave',{...input,expectedRevision:revision-1}),'FAILED_PRECONDITION');
        await call(member,'projects.leave',input);
        await rejects(call(member,'projects.get',{projectId:id}),'PERMISSION_DENIED');
        await rejects(call(member,'projects.answer',{projectId:id,expectedRevision:1,answer:'탈퇴 뒤 쓰기'}),'PERMISSION_DENIED');
        await assert.rejects(getBytes(ref(b,path)),e=>e.code==='storage/unauthorized');
        assert.ok(!(await call(member,'account')).projects.some(p=>p.id===id));
        const afterLeave=await call(owner,'projects.get',{projectId:id});assert.equal(afterLeave.members.length,before.members.length-1);assert.deepEqual(afterLeave.opening,before.opening);
        const invite=await call(owner,'invites.create',{projectId:id});await call(member,'invites.accept',{code:invite.code});
        const rejoined=await call(owner,'projects.get',{projectId:id});assert.deepEqual(rejoined.opening,before.opening);assert.deepEqual(new Uint8Array(await getBytes(ref(b,path))),data);
        const deletion={projectId:id,expectedRevision:rejoined.project.accessRevision,confirmation:rejoined.project.name};
        await rejects(call(owner,'projects.delete',{...deletion,expectedRevision:revision}),'FAILED_PRECONDITION');
        await rejects(call(owner,'projects.delete',{...deletion,confirmation:'다른 프로젝트'}),'INVALID_ARGUMENT');
        await rejects(call(owner,'projects.delete',{...deletion,memberIds:[]}),'INVALID_ARGUMENT');
        await call(owner,'projects.delete',deletion);
        for(const who of [owner,member,outsider])await rejects(call(who,'projects.get',{projectId:id}),'PERMISSION_DENIED');
        await rejects(call(owner,'projects.create',creationInput),'FAILED_PRECONDITION');
        await rejects(call(member,'invites.preview',{code:invite.code}),'NOT_FOUND');await rejects(call(member,'invites.accept',{code:invite.code}),'NOT_FOUND');
        await assert.rejects(getBytes(ref(a,path)),e=>e.code==='storage/unauthorized');await assert.rejects(getBytes(ref(b,path)),e=>e.code==='storage/unauthorized');
        await assert.rejects(uploadBytes(ref(a,`projects/${id}/files/${owner.uid}/deleted.txt`),data),e=>e.code==='storage/unauthorized');
        const ownerAccount=await call(owner,'account');assert.ok(!ownerAccount.projects.some(p=>p.id===id));assert.equal(ownerAccount.deletedProjects,undefined);
        assert.ok(!(await call(member,'account')).projects.some(p=>p.id===id));
        await rejects(call(owner,'projects.restore',{projectId:id,expectedRevision:deletion.expectedRevision+1}),'INVALID_ARGUMENT');
        await rejects(call(outsider,'invites.accept',{code:invite.code}),'NOT_FOUND');
      });
    } finally {await Promise.all(instances.map(app=>deleteApp(app)));}
  });
  await t.test('ownership transfers atomically to an existing member, preserving the original invite and session data',async()=>{
    const created=(await call(owner,'projects.create',{name:'소유권 보존 검사',projectType:'game',requestId:randomUUID()})).project;
    const projectId=created.id,[invite,repeated]=await Promise.all([call(owner,'invites.create',{projectId}),call(owner,'invites.create',{projectId})]);assert.deepEqual(repeated,invite);await call(member,'invites.accept',{code:invite.code});
    await call(owner,'projects.start',{projectId,expectedRevision:0,items:{goal:'required',importance:'required',solution:'later',evidence:'later'}});
    await call(owner,'projects.connect',{projectId,answer:'  보존할 원문\n두 번째 줄',expectedRevision:0,preparation:{schema:'purpose-v1',stage:'review',spans:[{label:'goal',start:2,end:8}],statement:'보존할 목표',reason:''}});
    const before=await call(owner,'projects.get',{projectId}),input={projectId,newOwnerUid:member.uid,expectedRevision:before.project.accessRevision};
    await rejects(call(member,'projects.transfer',input),'PERMISSION_DENIED');await rejects(call(outsider,'projects.transfer',input),'PERMISSION_DENIED');
    for(const invalid of [{...input,newOwnerUid:owner.uid},{...input,newOwnerUid:outsider.uid},{...input,newOwnerUid:''},{...input,ownerId:member.uid}])await rejects(call(owner,'projects.transfer',invalid),'INVALID_ARGUMENT');
    await rejects(call(owner,'projects.transfer',{...input,expectedRevision:0}),'FAILED_PRECONDITION');
    const attempts=await Promise.allSettled([call(owner,'projects.transfer',input),call(owner,'projects.transfer',input)]);assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);assert.equal(attempts.find(x=>x.status==='rejected').reason.status,'PERMISSION_DENIED');
    const transferred=attempts.find(x=>x.status==='fulfilled').value.project;assert.equal(transferred.ownerId,member.uid);assert.equal(transferred.accessRevision,input.expectedRevision+1);
    // Map connections are private to their author, so compare the owner's own view; the member sees none of them.
    const after=await call(member,'projects.get',{projectId});assert.deepEqual((await call(owner,'projects.get',{projectId})).opening,before.opening);assert.deepEqual(after.opening.mappings,[]);assert.deepEqual(after.opening.answers,before.opening.answers);assert.deepEqual(after.members.map(m=>m.uid).sort(),before.members.map(m=>m.uid).sort());assert.equal(after.members.find(m=>m.uid===owner.uid).role,'member');
    assert.equal((await call(member,'invites.get',{projectId})).code,invite.code);assert.equal((await call(member,'invites.create',{projectId})).expiresAt,invite.expiresAt);
    await rejects(call(owner,'invites.get',{projectId}),'PERMISSION_DENIED');await rejects(call(owner,'invites.create',{projectId}),'PERMISSION_DENIED');await rejects(call(owner,'invites.revoke',{projectId}),'PERMISSION_DENIED');
    await rejects(call(owner,'projects.delete',{projectId,expectedRevision:transferred.accessRevision,confirmation:created.name}),'PERMISSION_DENIED');
    await rejects(call(owner,'projects.requirements',{projectId,expectedRevision:1,items:after.opening.requirements.items}),'PERMISSION_DENIED');
    await rejects(call(owner,'projects.transfer',{...input,expectedRevision:transferred.accessRevision}),'PERMISSION_DENIED');
    await rejects(call(member,'projects.leave',{projectId,expectedRevision:transferred.accessRevision}),'FAILED_PRECONDITION');
    await call(owner,'projects.leave',{projectId,expectedRevision:transferred.accessRevision});await rejects(call(owner,'projects.get',{projectId}),'PERMISSION_DENIED');
    assert.deepEqual((await call(member,'projects.get',{projectId})).opening,{...before.opening,mappings:[]});
  });
  await t.test('invite guessing is rate limited on the server' ,async()=>{
    const spammer=await savedUser('spammer');
    for(let i=0;i<20;i++)await rejects(call(spammer,'invites.preview',{code:'x'.repeat(22)}),'NOT_FOUND');
    await rejects(call(spammer,'invites.preview',{code:'x'.repeat(22)}),'RESOURCE_EXHAUSTED');
  });
});
