import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {Readable} from 'node:stream';
import {contextSync} from '../functions/mcp-sources.mjs';
import {mcpCall} from '../functions/mcp.mjs';
import {hash} from '../functions/workspace-common.mjs';
import {syncContext,serveMcp,statePath,setProjectFolder} from '../public/tmgo-document-runner.mjs';

const PID='c'.repeat(32);
const project=()=>({name:'음성 주문',ownerId:'owner',memberIds:['owner','member'],mapRevision:0,
  mapNodes:{'added:s':{role:'solution',content:'음성으로 주문하는 앱',from:[],to:[],by:'owner',createdAt:1},'added:f':{role:'feature',content:'말로 메뉴를 주문한다',from:['added:s'],to:[],by:'owner',createdAt:1}},
  openingMeetings:{m1:{id:'m1',question:'무엇을 만들까',completedAt:Date.UTC(2026,10,20),document:'음성 주문으로 정했다.'}}});
const db=p=>({doc:path=>({get:async()=>({data:()=>structuredClone(path===`tmgo_projects/${PID}`?p:undefined)}),collection:()=>({orderBy:()=>({limit:()=>({get:async()=>({docs:[]})})})})})});
const sync=async(p,known,own={})=>JSON.parse((await mcpCall({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'sync_context',arguments:{known}}},{db:db(p),token:{uid:'member',projectId:PID},deps:{},own})).content[0].text);

test('the server sends the copy files the runner does not have, and the paths that are gone', async () => {
  const p=project(),first=await sync(p,{});
  assert.deepEqual(Object.keys(first.files).sort(),['decisions/added-f.md','decisions/added-s.md','index.md','log.md','sources.md','sources/meeting-m1.md','wiki/index.md']);
  assert.match(first.files['index.md'],/로컬 사본[\s\S]*\[added:f\] 말로 메뉴를 주문한다/);
  assert.match(first.files['decisions/added-f.md'],/# 결정 \[added:f\]/);
  assert.match(first.files['sources/meeting-m1.md'],/음성 주문으로 정했다/);
  assert.match(first.files['sources.md'],/\[meeting:m1\] \(회의 문서\) 무엇을 만들까.*sources\/meeting-m1\.md/);
  const known=Object.fromEntries(Object.entries(first.files).map(([path,body])=>[path,hash(body)]));
  assert.deepEqual(await sync(p,known),{files:{},removed:[],version:'0'},'nothing changed: nothing comes back but the version it reflects');
  // One decision changes and one goes: its file and the index come back, and the gone file is named.
  p.mapNodes['added:f'].content='말로 메뉴를 고른다';
  const s2=project();s2.mapNodes={'added:s':p.mapNodes['added:s']};
  const changed=await sync(p,known);
  assert.deepEqual(Object.keys(changed.files).sort(),['decisions/added-f.md','index.md'],'the 해결법 file does not hold the 기능 text, so it stays');
  assert.deepEqual((await sync(s2,known)).removed,['decisions/added-f.md']);
  // Someone who turned their AI off for the project, or is not a member, gets nothing.
  await assert.rejects(sync(p,{},{aiDisabledProjects:[PID]}),e=>e.code===-32001);
  await assert.rejects(sync({...p,memberIds:['owner']},{}),e=>e.code===-32001);
  assert.deepEqual(contextSync(p,[],'not an object').removed,[],'a bad known list counts as none');
});

test('the runner writes only what changed into .tmgo/context, refuses paths outside it, and drops the copy when access ends', async () => {
  const repo=await mkdtemp(join(tmpdir(),'tmgo-copy-')),dir=join(repo,'.tmgo','context'),asked=[];
  let reply={files:{'index.md':'# 판단\n','decisions/added-f.md':'기능\n','../escape.md':'x','decisions/../../x.md':'x'},removed:[]};
  const call=async(name,args,project)=>{asked.push({name,args,project});if(reply instanceof Error)throw reply;return JSON.stringify(reply);};
  assert.deepEqual((await syncContext(call,PID,repo,1)).sort(),['decisions/added-f.md','index.md']);
  assert.equal(await readFile(join(dir,'index.md'),'utf8'),'# 판단\n');
  assert.ok(!existsSync(join(repo,'.tmgo','escape.md'))&&!existsSync(join(repo,'x.md')),'paths outside the copy are not written');
  assert.equal(await readFile(join(dir,'.gitignore'),'utf8'),'*\n','the copy is never committed');
  const m=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
  assert.deepEqual({project:m.project,syncedAt:m.syncedAt,paths:Object.keys(m.files).sort()},{project:PID,syncedAt:1,paths:['decisions/added-f.md','index.md']});
  // The next sync sends what it has; a file the person deleted is asked for again.
  await writeFile(join(dir,'manifest.json'),JSON.stringify({...m,files:{...m.files,'sources.md':'deleted'}}));
  reply={files:{},removed:['decisions/added-f.md']};
  assert.deepEqual(await syncContext(call,PID,repo,2),['decisions/added-f.md']);
  assert.deepEqual(Object.keys(asked.at(-1).args.known).sort(),['decisions/added-f.md','index.md']);assert.equal(asked.at(-1).project,PID);
  assert.ok(!existsSync(join(dir,'decisions','added-f.md')));
  // A network failure keeps the copy; losing access to the project removes it.
  reply=Error('offline');await assert.rejects(syncContext(call,PID,repo,3));assert.ok(existsSync(join(dir,'index.md')));
  reply=Object.assign(Error('이 프로젝트의 내 AI 접근이 꺼져 있어요.'),{code:-32001});await assert.rejects(syncContext(call,PID,repo,4));
  assert.ok(!existsSync(dir));
  // The repository bound to another project starts its copy over.
  reply={files:{'index.md':'A\n'},removed:[]};await syncContext(call,PID,repo,5);
  await mkdir(join(dir,'decisions'),{recursive:true});await writeFile(join(dir,'decisions','old.md'),'old');
  reply={files:{'index.md':'B\n'},removed:[]};await syncContext(call,'d'.repeat(32),repo,6);
  assert.deepEqual(asked.at(-1).args.known,{});assert.deepEqual((await readdir(dir)).sort(),['.gitignore','index.md','manifest.json']);
});

test('a chat in the repository is told where the copy is, and which files changed at the end of its next tool reply', async () => {
  const repo=await mkdtemp(join(tmpdir(),'tmgo-chat-')),state=await mkdtemp(join(tmpdir(),'tmgo-state-')),dir=join(repo,'.tmgo','context');
  execFileSync('git',['init','-q'],{cwd:repo});
  await mkdir(dir,{recursive:true});
  const manifest=files=>writeFile(join(dir,'manifest.json'),JSON.stringify({project:PID,files,syncedAt:Date.now()}));
  await manifest({'index.md':'a','decisions/x.md':'b'});
  const origin='https://x.test';
  await setProjectFolder({dir:state,origin,project:PID,path:repo});
  await writeFile(statePath('claude',state),JSON.stringify({origin,clientId:'c',refresh_token:'tmgo_'+'1'.repeat(48),access_token:'tmgo_'+'o'.repeat(48),expires_at:Date.now()+3600000}));
  let calls=0;
  const fetcher=async(url,init)=>{const m=JSON.parse(init.body);
    // The copy changes while the chat is open (the runner synced): the second tool reply says so.
    if(m.method==='tools/call'&&m.params?.name==='get_context'&&++calls===1)await manifest({'index.md':'a2','decisions/y.md':'c'});
    return new Response(JSON.stringify({jsonrpc:'2.0',id:m.id,result:m.method==='initialize'?{instructions:'팀 결정'}:{content:[{type:'text',text:'ok'}]}}));};
  let out='',finishInit,finishFirst;const lines=[];
  const initialized=new Promise(r=>finishInit=r),firstReplied=new Promise(r=>finishFirst=r);
  const input=(async function*(){yield '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}\n';await initialized;
    yield '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_context"}}\n';await firstReplied;
    yield '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_context"}}\n';})();
  await serveMcp('claude',{origin,dir:state,fetcher,env:{},input:Readable.from(input),output:{write:t=>{out+=t;const reply=JSON.parse(t);if(reply.id===1)finishInit();if(reply.id===2)finishFirst();}},log:()=>{},cwd:repo});
  for(const l of out.trim().split('\n'))lines[JSON.parse(l).id]=JSON.parse(l).result;
  assert.match(lines[1].instructions,/^팀 결정\n\n로컬 사본: 이 저장소의 .*\.tmgo\/context에 결정 맵과 LLM Wiki의 사본이 있다/);
  assert.equal(lines[2].content.length,2,'the copy changed during the first call: it says so');
  assert.match(lines[2].content[1].text,/로컬 사본\(.*\)이 바뀌었어요: index\.md, decisions\/y\.md, decisions\/x\.md/);
  assert.equal(lines[3].content.length,1,'told once');
});

test('a chat syncs the copy of its repository when the conversation opens, naming the project as a chat', async () => {
  const repo=await mkdtemp(join(tmpdir(),'tmgo-open-')),state=await mkdtemp(join(tmpdir(),'tmgo-state-'));
  execFileSync('git',['init','-q'],{cwd:repo});const root=execFileSync('git',['rev-parse','--show-toplevel'],{cwd:repo,encoding:'utf8'}).trim();
  const origin='https://x.test';
  await setProjectFolder({dir:state,origin,project:PID,path:repo});
  await writeFile(statePath('codex',state),JSON.stringify({origin,repos:{[PID]:root},clientId:'c',refresh_token:'tmgo_'+'1'.repeat(48),access_token:'tmgo_'+'o'.repeat(48),expires_at:Date.now()+3600000}));
  const seen=[],all=[];
  const fetcher=async(url,init)=>{const m=JSON.parse(init.body);all.push(init.headers);
    if(m.method==='tools/call'&&m.params.name==='sync_context'){seen.push(init.headers);return new Response(JSON.stringify({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text:JSON.stringify({files:{'index.md':'# 판단\n'},removed:[]})}]}}));}
    return new Response(JSON.stringify({jsonrpc:'2.0',id:m.id,result:m.method==='initialize'?{instructions:'팀 결정'}:{content:[{type:'text',text:'ok'}]}}));};
  let out='';
  await serveMcp('codex',{origin,dir:state,fetcher,env:{},input:Readable.from(['{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}\n']),output:{write:t=>{out+=t;}},log:()=>{},cwd:repo});
  assert.equal(seen.length,1,'one sync when the conversation opens');
  assert.equal(seen[0]['x-tmgo-project'],PID);assert.equal(seen[0]['x-tmgo-client'],'chat');
  assert.ok(all.every(h=>h['x-tmgo-project']===PID&&h['x-tmgo-client']==='chat'),'every call of the chat goes to the repository project, not the one open in the browser (QA 2026-11-26)');
  assert.equal(await readFile(join(root,'.tmgo','context','index.md'),'utf8'),'# 판단\n','the copy is written before the AI reads its instructions');
  assert.match(JSON.parse(out.trim()).result.instructions,/로컬 사본: 이 저장소의 .*대화를 열 때/);
});


test('the runner registers itself to start at login and leaves a foreign entry alone', async () => {
  const {startupEntry,registerStartup,unregisterStartup}=await import('../public/tmgo-document-runner.mjs');
  const userHome=await mkdtemp(join(tmpdir(),'tmgo-startup-')),o={platform:'darwin',userHome,file:'/x/tmgo-runner.mjs',node:'/n/node',cwd:'/r & d',path:'/bin'};
  const plan=startupEntry('codex',o);
  assert.match(plan.contents,/<string>--background<\/string>/);assert.match(plan.contents,/<string>\/r &amp; d<\/string>/);
  assert.equal(await registerStartup('codex',o),plan.entry);
  assert.equal(await registerStartup('codex',o),null,'unchanged entry is not rewritten');
  await unregisterStartup('codex',o);assert.equal(existsSync(plan.entry),false);
  await writeFile(plan.entry,'someone else');
  await assert.rejects(registerStartup('codex',o));
  await unregisterStartup('codex',o);assert.equal(await readFile(plan.entry,'utf8'),'someone else');
  assert.equal(startupEntry('codex',{...o,platform:'sunos'}),null);
});

test('a decision record lists its meetings and map changes, newest first', async () => {
  const {decisionHistory}=await import('../public/history.mjs');
  const node={id:'n1',content:'지금 글',source:{meetingId:'m1',resultId:'r1'}};
  const history=[{id:'m1',question:'첫 회의',completedAt:10,results:{r1:{id:'r1',kind:'add',nodeId:'n1',text:'회의 글'}}},{id:'m2',question:'둘째',completedAt:30,results:{r2:{id:'r2',kind:'update',targetId:'n1',text:'바꾼 글'},r3:{id:'r3',kind:'add',nodeId:'x',text:'다른 결정'}}}];
  const log=[{type:'node.edit',at:20,by:'u',before:{id:'n1',content:'회의 글'},after:{id:'n1',content:'고친 글'}},{type:'node.judgment',at:40,before:{id:'n1'},status:'excluded'},{type:'node.edit',at:50,before:{id:'other'},after:{id:'other'}}];
  const rows=decisionHistory(node,{history,log});
  assert.deepEqual(rows.map(r=>[r.type,r.at]),[['status',40],['meeting-change',30],['edit',20],['meeting',10]]);
  assert.equal(rows[2].before,'회의 글');assert.equal(rows[2].text,'고친 글');
});

test('registerInstallDir writes pointer for custom dirs and uninstallRunner cleanly removes providers while sparing unrelated files', async () => {
  const {registerInstallDir,unregisterInstallDir,installPointerPath,registerStartup,uninstallRunner}=await import('../public/tmgo-document-runner.mjs');
  const userHome=await mkdtemp(join(tmpdir(),'tmgo-uninstall-home-'));
  const xdg=join(userHome,'.config'),env={XDG_CONFIG_HOME:xdg};
  const customDir=join(userHome,'custom-tmgo'),defaultDir=join(userHome,'.tmgo');
  await mkdir(join(customDir,'plugins','tmgo-codex'),{recursive:true});
  await mkdir(join(customDir,'runtimes','abc'),{recursive:true});
  await mkdir(join(userHome,'.tmgo-work','job-1'),{recursive:true});

  // Custom install dir creates pointer; default ~/.tmgo clears it.
  const ptr=await registerInstallDir(defaultDir,{platform:'darwin',userHome,env});
  assert.equal(ptr,null);
  const writtenPtr=await registerInstallDir(customDir,{platform:'darwin',userHome,env});
  assert.equal(writtenPtr,installPointerPath({platform:'darwin',userHome,env}));
  assert.equal((await readFile(writtenPtr,'utf8')).trim(),customDir);

  await registerStartup('codex',{platform:'darwin',userHome,file:join(customDir,'tmgo-runner.mjs'),node:'/n/node',cwd:'/tmp',path:'/bin'});
  await registerStartup('claude',{platform:'darwin',userHome,file:join(customDir,'tmgo-runner.mjs'),node:'/n/node',cwd:'/tmp',path:'/bin'});
  await writeFile(join(customDir,'tmgo-runner.mjs'),'// runner');
  await writeFile(join(customDir,'runner-codex.json'),'{}');
  await writeFile(join(customDir,'runner-codex.log'),'log');
  await writeFile(join(customDir,'runner-claude.json'),'{}');
  await writeFile(join(customDir,'runner-project-folder.json'),'{}');
  await writeFile(join(customDir,'plugins','tmgo-codex','manifest.json'),'{}');
  await writeFile(join(customDir,'keep-me.txt'),'user note');

  // Uninstalling codex alone keeps claude, shared runner/pointer, work dir, and user file intact.
  const logs=[];
  const first=await uninstallRunner({providers:['codex'],dir:customDir,userHome,platform:'darwin',env,log:m=>logs.push(m)});
  assert.equal(existsSync(join(customDir,'runner-codex.json')),false);
  assert.equal(existsSync(join(customDir,'runner-codex.log')),false);
  assert.equal(existsSync(join(customDir,'plugins','tmgo-codex')),false);
  assert.equal(existsSync(join(customDir,'runner-claude.json')),true);
  assert.equal(existsSync(join(customDir,'tmgo-runner.mjs')),true);
  assert.equal(existsSync(writtenPtr),true);
  assert.deepEqual(first.remainingProviders,['claude']);
  assert.equal(first.dirRemoved,false);
  assert.equal(first.workDirExists,true);

  // Uninstalling the remaining provider (claude) removes shared TMGO files + pointer, but preserves keep-me.txt and non-empty dir.
  const second=await uninstallRunner({providers:['claude'],dir:customDir,userHome,platform:'darwin',env,log:m=>logs.push(m)});
  assert.equal(existsSync(join(customDir,'runner-claude.json')),false);
  assert.equal(existsSync(join(customDir,'runner-project-folder.json')),false);
  assert.equal(existsSync(join(customDir,'tmgo-runner.mjs')),false);
  assert.equal(existsSync(join(customDir,'runtimes')),false);
  assert.equal(existsSync(writtenPtr),false);
  assert.deepEqual(second.remainingProviders,[]);
  assert.equal(second.dirRemoved,false);
  assert.equal(await readFile(join(customDir,'keep-me.txt'),'utf8'),'user note');

  // Removing keep-me.txt leaves dir empty; full uninstall removes empty dir and --with-work removes .tmgo-work.
  await unregisterInstallDir({platform:'darwin',userHome,env});
  const emptyDir=join(userHome,'empty-tmgo');
  await mkdir(emptyDir,{recursive:true});
  await writeFile(join(emptyDir,'tmgo-runner.mjs'),'// runner');
  const third=await uninstallRunner({dir:emptyDir,userHome,platform:'darwin',env,removeWork:true,log:m=>logs.push(m)});
  assert.equal(third.dirRemoved,true);
  assert.equal(existsSync(emptyDir),false);
  assert.equal(third.workDirExists,false);
  assert.equal(existsSync(join(userHome,'.tmgo-work')),false);
});
