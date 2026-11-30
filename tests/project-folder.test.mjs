import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {Readable} from 'node:stream';
import {readProjectFolder,setProjectFolder,projectFolderFor,folderManager,serveMcp,statePath,syncContext,runDocumentQueue,submitChat,flushReadyChats,applySetup,repositorySkills,failureReason} from '../public/tmgo-document-runner.mjs';
import {createServer,request as httpRequest} from 'node:http';
const A='a'.repeat(32),B='b'.repeat(32),origin='https://x.test';
async function fixture(t){const dir=await mkdtemp(join(tmpdir(),'tmgo-folder-')),repo=join(dir,'repo');await mkdir(repo);execFileSync('git',['init','-q'],{cwd:repo});t.after(()=>rm(dir,{recursive:true,force:true}));return {dir,repo};}

test('one explicit local folder is shared across AI tools; stale tabs cannot overwrite or disconnect it',async t=>{
 const {dir,repo}=await fixture(t);
 assert.equal(await readProjectFolder({dir,origin}),null);
 const a=await setProjectFolder({dir,origin,project:A,name:'Project A',path:repo});
 assert.equal((await projectFolderFor(repo,{dir,origin})).project,A);
 assert.equal(await projectFolderFor(repo,{dir,origin,project:B}),null);
 assert.equal((await stat(statePath('project-folder',dir))).mode&0o777,0o600);
 await assert.rejects(setProjectFolder({dir,origin,project:B,path:repo}),/다른 창/);
 const b=await setProjectFolder({dir,origin,project:B,name:'Project B',path:repo,revision:a.revision});
 assert.equal((await readProjectFolder({dir,origin})).project,B);
 await assert.rejects(setProjectFolder({dir,origin,project:A,path:null,revision:b.revision}),/연결된 폴더/);
 await setProjectFolder({dir,origin,project:B,path:null,revision:b.revision});
 assert.equal(await projectFolderFor(repo,{dir,origin}),null);
 assert.equal(await readProjectFolder({dir,origin:'https://other.test'}),null);
});

test('disconnect deletes only a requested matching context copy and preserves code and results',async t=>{
 const {dir,repo}=await fixture(t),copy=join(repo,'.tmgo','context');
 const a=await setProjectFolder({dir,origin,project:A,path:repo});
 await mkdir(copy,{recursive:true});await writeFile(join(copy,'manifest.json'),JSON.stringify({project:A}));
 await writeFile(join(repo,'code.mjs'),'keep');await mkdir(join(repo,'.tmgo','work'));await writeFile(join(repo,'.tmgo','work','result.pdf'),'keep');
 await setProjectFolder({dir,origin,project:A,path:null,revision:a.revision,removeCopy:true});
 await assert.rejects(stat(copy),{code:'ENOENT'});
 assert.equal(await readFile(join(repo,'code.mjs'),'utf8'),'keep');assert.equal(await readFile(join(repo,'.tmgo','work','result.pdf'),'utf8'),'keep');
});

test('non repositories and symlinked context directories are refused before reading, writing or deleting',async t=>{
 const {dir,repo}=await fixture(t),outside=join(dir,'outside');await mkdir(outside);
 await assert.rejects(setProjectFolder({dir,origin,project:A,path:outside}),/Git 저장소/);
 await symlink(outside,join(repo,'.tmgo'));
 await assert.rejects(setProjectFolder({dir,origin,project:A,path:repo}),/심볼릭/);
 let calls=0;await assert.rejects(syncContext(async()=>{calls++;},A,repo),/심볼릭/);assert.equal(calls,0);
 assert.deepEqual(await readProjectFolder({dir,origin}),null);
});

test('local manager requires its random URL, exact Host, same Origin and CSRF header; no CORS or external resources',async t=>{
 const {dir,repo}=await fixture(t),page=await folderManager({project:A,name:'<script>bad</script>',dir,origin,openPage:()=>{},pick:async()=>repo,log:()=>{}});t.after(page.close);
 const res=await fetch(page.url),body=await res.text();assert.ok(body.includes('&lt;script&gt;bad&lt;/script&gt;'));
 assert.equal(res.headers.get('access-control-allow-origin'),null);assert.match(res.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.doesNotMatch(body,/access_token|refresh_token|https:\/\//);
 const csrf=body.match(/'x-tmgo-csrf':"([\w-]+)"/)[1],host=new URL(page.url).origin;
 const post=(data,extra={})=>fetch(page.url,{method:'POST',headers:{'content-type':'application/json','x-tmgo-csrf':csrf,origin:host,...extra},body:JSON.stringify(data)});
 assert.equal((await fetch(host+'/')).status,404);
 const badHost=await new Promise((resolve,reject)=>{const r=httpRequest(page.url,{headers:{Host:'evil.test'}},res=>{res.resume();resolve(res.statusCode);});r.on('error',reject);r.end();});assert.equal(badHost,404);
 assert.equal((await post({action:'connect',path:repo,revision:null},{origin:'https://evil.test'})).status,403);
 assert.equal((await post({action:'connect',path:repo,revision:null},{'x-tmgo-csrf':'bad'})).status,403);
 assert.equal((await post({action:'connect',path:repo,revision:null},{'sec-fetch-site':'cross-site'})).status,403);
 assert.equal((await post({action:'connect',path:repo,revision:null})).status,200);
 assert.equal((await readProjectFolder({dir,origin})).project,A);
 assert.equal((await post({action:'connect',path:repo,revision:null})).status,400,'stale tab cannot overwrite');
});

test('a chat without confirmed binding never sends project tool calls, even with a legacy repos map',async t=>{
 const {dir,repo}=await fixture(t);await writeFile(statePath('codex',dir),JSON.stringify({origin,repos:{[A]:repo,[B]:repo},access_token:'test',expires_at:Date.now()+3600000}));
 let sent=0,out='';await serveMcp('codex',{origin,dir,cwd:repo,input:Readable.from(['tools/call','resources/read','prompts/get'].map((method,i)=>JSON.stringify({jsonrpc:'2.0',id:i+1,method,params:{name:'get_context'}})+'\n')),output:{write:s=>out+=s},fetcher:async()=>{sent++;throw Error('must not fetch');},log:()=>{}});
 assert.equal(sent,0);for(const line of out.trim().split('\n'))assert.match(JSON.parse(line).error.message,/프로젝트 폴더/);
});

test('an open chat stays on its confirmed project and stops after folder binding changes',async t=>{
 const {dir,repo}=await fixture(t);await writeFile(statePath('codex',dir),JSON.stringify({origin,access_token:'test',expires_at:Date.now()+3600000}));
 const binding=await setProjectFolder({dir,origin,project:A,path:repo});const sent=[];let out='';
 const input=(async function*(){yield '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_context"}}\n';await new Promise(r=>setTimeout(r,100));await setProjectFolder({dir,origin,project:B,path:repo,revision:binding.revision});yield '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"submit_work"}}\n';})();
 await serveMcp('codex',{origin,dir,cwd:repo,env:{},input:Readable.from(input),output:{write:s=>out+=s},fetcher:async(_u,i)=>{sent.push(i.headers['x-tmgo-project']);return new Response(JSON.stringify({result:{content:[{text:'{}'}]},id:JSON.parse(i.body).id}));},log:()=>{}});
 assert.ok(sent.length>0&&sent.every(id=>id===A));assert.match(out,/새 AI 대화/);
});

test('an unbound request is failed clearly without reading context or executing AI',async t=>{
 const {dir,repo}=await fixture(t),calls=[];const server=createServer((req,res)=>{let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{const {name,arguments:a}=JSON.parse(raw).params;calls.push({name,a});const data=name==='list_deck_requests'?[{project:A,id:'c'.repeat(24),kind:'report'}]:{run:'d'.repeat(24)};res.end(JSON.stringify({result:{content:[{text:JSON.stringify(data)}]}}));});});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close();});
 await assert.rejects(runDocumentQueue({provider:'codex',origin:`http://127.0.0.1:${server.address().port}`,auth:{access_token:'test'},once:true,cwd:repo,stateDir:dir}),/폴더가 연결되지/);
 assert.ok(calls.some(c=>c.name==='fail_deck_request'&&c.a.reason.includes('폴더')));assert.ok(!calls.some(c=>c.name==='get_context'||c.name==='get_setup_update'));
});


test('disconnect blocks both direct and pending uploads from old conversation folders',async t=>{
 const {dir,repo}=await fixture(t),work=join(repo,'.tmgo','work','report');const a=await setProjectFolder({dir,origin,project:A,path:repo});
 await mkdir(work,{recursive:true});const job={request:'c'.repeat(24),run:'d'.repeat(24),project:A,provider:'codex',format:'md',kind:'report'};
 await writeFile(join(work,'.tmgo-job.json'),JSON.stringify(job));await writeFile(join(work,'result.md'),'# Report');await writeFile(join(work,'.tmgo-submit'),'{}');
 await writeFile(join(dir,'work-dirs.json'),JSON.stringify({[job.request+'-'+job.run]:{dir:work,provider:'codex',chatting:true,format:'md'}}));
 await setProjectFolder({dir,origin,project:A,path:null,revision:a.revision});
 await assert.rejects(submitChat({provider:'codex',origin,dir:work,stateDir:dir,auth:{access_token:'test'}}),/폴더 연결/);
 let calls=0;assert.equal(await flushReadyChats({provider:'codex',origin,stateDir:dir,settleMs:0,call:async()=>calls++}),1);assert.equal(calls,0);
});


test('team settings and skills cannot follow repository symlinks into personal files',async t=>{
 const {dir,repo}=await fixture(t),privateFile=join(dir,'private.txt');await writeFile(privateFile,'private');await symlink(privateFile,join(repo,'AGENTS.md'));
 await assert.rejects(applySetup(repo,{version:'test',setup:{}}),/심볼릭/);assert.equal(await readFile(privateFile,'utf8'),'private');
 const outside=join(dir,'outside');await mkdir(outside);await symlink(outside,join(repo,'.agents'));
 await assert.rejects(repositorySkills(repo,[],{targets:['agents'],core:'# instructions'}),/심볼릭/);assert.equal(await readFile(privateFile,'utf8'),'private');
});


test('a context response arriving after disconnect cannot restore the deleted cache',async t=>{
 const {dir,repo}=await fixture(t),binding=await setProjectFolder({dir,origin,project:A,path:repo});let release,started;
 const ready=new Promise(r=>started=r),reply=new Promise(r=>release=r);
 const sync=syncContext(async()=>{started();await reply;return JSON.stringify({files:{'index.md':'old context'},removed:[]});},A,repo,1,{dir,origin,revision:binding.revision});
 await ready;await setProjectFolder({dir,origin,project:A,path:null,revision:binding.revision,removeCopy:true});release();
 await assert.rejects(sync,/맥락 갱신을 중단/);await assert.rejects(stat(join(repo,'.tmgo','context')),{code:'ENOENT'});
});


test('a reply in flight is discarded if the folder changes before it arrives',async t=>{
 const {dir,repo}=await fixture(t),binding=await setProjectFolder({dir,origin,project:A,path:repo});await writeFile(statePath('codex',dir),JSON.stringify({origin,access_token:'test',expires_at:Date.now()+3600000}));let out='';
 await serveMcp('codex',{origin,dir,cwd:repo,env:{},input:Readable.from([JSON.stringify({jsonrpc:'2.0',id:1,method:'resources/read',params:{uri:'team-context'}})+'\n']),output:{write:s=>out+=s},log:()=>{},fetcher:async()=>{await setProjectFolder({dir,origin,project:B,path:repo,revision:binding.revision});return new Response(JSON.stringify({id:1,result:{contents:[{text:'old private context'}]}}));}});
 assert.match(JSON.parse(out).error.message,/새 AI 대화/);assert.ok(!out.includes('old private context'));
});


test('browser status reads require the approved nonce and exact service origin; remote mutation remains blocked',async t=>{
 const {dir,repo}=await fixture(t),nonce='e'.repeat(32);const binding=await setProjectFolder({dir,origin,project:A,path:repo});
 const page=await folderManager({dir,origin,project:A,browserNonce:nonce,openPage:null,log:()=>{}});t.after(page.close);
 const html=await (await fetch(page.url)).text();
 assert.doesNotMatch(html,/id="disconnect"|id="remove"/,'disconnect and context removal live in the web service dialog, not the local picker page');
 const url=page.url+'status';assert.equal((await fetch(url)).status,403);assert.equal((await fetch(url,{headers:{origin:'https://evil.test'}})).status,403);
 const r=await fetch(url,{headers:{origin}});assert.equal(r.headers.get('access-control-allow-origin'),origin);assert.equal((await r.json()).folder,binding.repo);
 assert.equal((await fetch(page.url,{method:'POST',headers:{origin,'content-type':'application/json'},body:'{}'})).status,403);
 const stop=new AbortController(),events=await fetch(page.url+'events',{headers:{origin},signal:stop.signal});const reader=events.body.getReader(),decode=new TextDecoder();let text=decode.decode((await reader.read()).value);assert.match(text,/"connected":true/);
 await setProjectFolder({dir,origin,project:A,path:null,revision:binding.revision});while(!text.includes('"connected":false'))text+=decode.decode((await reader.read()).value);assert.match(text,/"connected":false/);stop.abort();await reader.cancel().catch(()=>{});
});

test('browser loopback disconnect requires origin and CSRF, rejects paths, and deletes context copy only when asked',async t=>{
 const {dir,repo}=await fixture(t),nonce='f'.repeat(32),copy=join(repo,'.tmgo','context');
 const binding=await setProjectFolder({dir,origin,project:A,path:repo});
 await mkdir(copy,{recursive:true});await writeFile(join(copy,'manifest.json'),JSON.stringify({project:A}));
 await writeFile(join(repo,'code.mjs'),'keep');await mkdir(join(repo,'.tmgo','work'));await writeFile(join(repo,'.tmgo','work','result.pdf'),'keep');
 const page=await folderManager({dir,origin,project:A,browserNonce:nonce,openPage:null,log:()=>{}});t.after(page.close);
 const status=await (await fetch(page.url+'status',{headers:{origin}})).json();
 assert.equal(status.revision,binding.revision);assert.ok(status.csrf);
 const pre=await fetch(page.url+'disconnect',{method:'OPTIONS',headers:{origin,'access-control-request-method':'POST','access-control-request-private-network':'true'}});
 assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),origin);assert.equal(pre.headers.get('access-control-allow-private-network'),'true');
 assert.equal((await fetch(page.url+'disconnect',{method:'OPTIONS',headers:{origin:'https://evil.test'}})).status,403);
 assert.equal((await fetch(page.url+'disconnect',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{}'})).status,403,'missing CSRF is rejected');
 assert.equal((await fetch(page.url+'disconnect',{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json','x-tmgo-csrf':status.csrf},body:'{}'})).status,403,'wrong origin is rejected');
 assert.equal((await fetch(page.url+'disconnect',{method:'POST',headers:{origin,'content-type':'application/json','x-tmgo-csrf':status.csrf},body:JSON.stringify({removeCopy:true,path:'/outside'})})).status,400,'paths are rejected on loopback disconnect');
 const ok=await fetch(page.url+'disconnect',{method:'POST',headers:{origin,'content-type':'application/json','x-tmgo-csrf':status.csrf},body:JSON.stringify({removeCopy:true,revision:status.revision})});
 assert.equal(ok.status,200);
 assert.equal(await readProjectFolder({dir,origin}),null);
 await assert.rejects(stat(copy),{code:'ENOENT'});
 assert.equal(await readFile(join(repo,'code.mjs'),'utf8'),'keep');assert.equal(await readFile(join(repo,'.tmgo','work','result.pdf'),'utf8'),'keep');
});


test('job failure messages redact the confirmed repository path before reaching the server',()=>{
 const repo='/Users/example/private/team';const reason=failureReason(Error(`EACCES: open '${repo}/.tmgo/result.md'`),'codex',{repo});assert.ok(!reason.includes(repo));assert.match(reason,/프로젝트 폴더/);
});
