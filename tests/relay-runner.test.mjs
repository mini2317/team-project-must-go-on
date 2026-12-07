import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {Readable} from 'node:stream';
import * as runner from '../public/tmgo-document-runner.mjs';
import {confirmedFolder} from './confirmed-folder-fixture.mjs';
const project='c'.repeat(32),request='a'.repeat(24),run='b'.repeat(24),origin='https://x.test';
async function scratch(t){const dir=await mkdtemp(join(tmpdir(),'relay-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;}

test('AI launch preserves user permissions and installed configuration for all providers',()=>{
 for(const provider of ['codex','claude','antigravity']){
  const [command,args,env]=runner.documentCommand(provider,{model:'chosen-model',effort:'high'},'/tmp/team',{prompt:'request'});
  assert.ok(command);assert.ok(args.includes('chosen-model'));assert.deepEqual(env,{});
  for(const flag of ['--ask-for-approval','--ignore-user-config','--sandbox','--dangerously-skip-permissions','--permission-mode','--setting-sources','--settings','--strict-mcp-config','--allowedTools','--tools','--disable-slash-commands'])assert.ok(!args.includes(flag),`${provider}: ${flag}`);
  assert.ok(!args.join(' ').includes('bearer_token'));
 }
});

test('document, record and setup jobs delegate reads and submissions without collecting output files',async t=>{
 const repo=await scratch(t),stateDir=join(repo,'state');await mkdir(stateDir);
 const secret=join(repo,'outside-dummy');await writeFile(secret,'SYNTHETIC_OUTSIDE_CONTENT');
 await mkdir(join(repo,'.claude'));await writeFile(join(repo,'.claude','settings.json'),'USER_CONFIG');await writeFile(join(repo,'AGENTS.md'),'USER_GUIDE');
 for(const kind of ['ppt','record','fix','setup','research','ingest']){
  const calls=[],live={};let executions=0;
  const call=async(name,args)=>{calls.push({name,args});return JSON.stringify({done:false});};
  await assert.rejects(runner.relayTask('codex',{id:request,project,kind,title:'Task'},run,call,undefined,live,{repo,stateDir,execute:async(_provider,_execution,cwd,prompt,_signal,_live,job)=>{
   executions++;assert.deepEqual(job,{project,request,run});assert.match(prompt,/list_deck_requests/);assert.match(prompt,new RegExp(request));
   const names=await readdir(cwd);assert.ok(!names.includes('request.json'));assert.ok(!names.includes('document-kit'));
   await symlink(secret,join(cwd,'script.md'));await symlink(secret,join(cwd,'meta.json'));await writeFile(join(cwd,'result.pptx'),'fake result');
  }}),/AI가 결과를 제출하지/);
  assert.equal(executions,1);assert.ok(calls.every(c=>['progress_deck_request','finish_deck_request'].includes(c.name)));
  assert.ok(!JSON.stringify(calls).includes('SYNTHETIC_OUTSIDE_CONTENT'));
  const prompt=await readFile(join(live.dir,'chat.md'),'utf8');assert.doesNotMatch(prompt,/--submit|자동으로 감지해 올립/);
 }
 assert.equal(await readFile(join(repo,'.claude','settings.json'),'utf8'),'USER_CONFIG');assert.equal(await readFile(join(repo,'AGENTS.md'),'utf8'),'USER_GUIDE');
});

test('report and continued document handoffs wait for a user AI conversation and keep source files untouched',async t=>{
 const repo=await scratch(t),stateDir=join(repo,'state');await mkdir(stateDir);
 for(const input of [{kind:'report'},{kind:'ppt',from:'d'.repeat(16)}]){
  const live={},calls=[];
  assert.equal(await runner.relayTask('claude',{id:request,project,title:'Report',...input},run,async(n,a)=>calls.push({n,a}),undefined,live,{repo,stateDir,execute:()=>assert.fail('must not launch automatic report generation')}),'chat');
  assert.equal(calls.at(-1).a.stage,'chatting');assert.match(await readFile(join(live.dir,'chat.md'),'utf8'),/사용자가 올리라고 할 때/);
  await writeFile(join(live.dir,'result.md'),'LOCAL_DRAFT');await new Promise(r=>setTimeout(r,30));assert.equal(calls.length,1,'a result file does not trigger upload');
 }
});

test('progress never includes command arguments, file paths, queries or unknown tool names',()=>{
 const marker='FAKE_PRIVATE_VALUE';
 for(const [provider,event] of [
 ['codex',{type:'item.started',item:{type:'command_execution',command:`echo ${marker}`}}],
 ['codex',{type:'item.started',item:{type:'mcp_tool_call',server:marker,tool:marker}}],
 ['claude',{type:'assistant',message:{content:[{type:'tool_use',name:'Read',input:{file_path:`/private/${marker}`}}]}}],
 ['claude',{type:'assistant',message:{content:[{type:'tool_use',name:'WebSearch',input:{query:marker}}]}}]
 ])assert.ok(!JSON.stringify(runner.aiEvent(provider,JSON.stringify(event))).includes(marker));
 assert.ok(!runner.failureReason(Error(marker),'codex').includes(marker));
});

test('a fake AI can explicitly finish after writing a file; connector does not stop it on file creation',async t=>{
 const dir=await scratch(t),cli=join(dir,'codex'),oldPath=process.env.PATH;
 const source=`#!${process.execPath}\nconst fs=require('node:fs');process.stdin.resume();process.stdin.on('end',()=>{fs.writeFileSync('result.md','DRAFT');console.log(JSON.stringify({type:'thread.started',thread_id:'thread-first-123'}));console.log(JSON.stringify({type:'thread.started',thread_id:'thread-second-456'}));for(let i=0;i<10;i++)console.log(JSON.stringify({type:'item.started',item:{type:'command_execution',command:'echo PRIVATE_MARKER'}}));for(let i=0;i<2;i++)console.log(JSON.stringify({type:'item.started',item:{type:'mcp_tool_call',server:'tmgo',tool:'submit_deck'}}));setTimeout(()=>{fs.writeFileSync('checked.txt','CHECKED');process.exit(0)},30)});`;
 await writeFile(cli,source,{mode:0o700});process.env.PATH=dir+':'+oldPath;
 t.after(()=>{process.env.PATH=oldPath;});let reports=0;const live={stage:'writing',report:()=>reports++};
 await runner.invoke('codex',{},dir,'request',undefined,live,{project,request,run});
 assert.equal(await readFile(join(dir,'checked.txt'),'utf8'),'CHECKED');assert.equal(live.session,'thread-first-123');assert.equal(live.stage,'uploading');assert.equal(reports,2,'only the first session and submission stage report, never repeated tool events');
});

test('local MCP relay pins an automatic AI job without giving the AI connection credentials',async t=>{
 const dir=await scratch(t);await confirmedFolder(dir,origin,project);
 await writeFile(runner.statePath('codex',dir),JSON.stringify({origin,access_token:'DUMMY_TOKEN',expires_at:Date.now()+3600000}));
 const messages=[{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'submit_deck',arguments:{data:'DUMMY'}}},{jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'submit_deck',arguments:{request:'d'.repeat(24)}}}];
 const sent=[];let output='';
 await runner.serveMcp('codex',{origin,dir,cwd:dir,env:{TMGO_PROJECT:project,TMGO_REQUEST:request,TMGO_RUN:run},input:Readable.from(messages.map(m=>JSON.stringify(m)+'\n')),output:{write:s=>output+=s},fetcher:async(_url,init)=>{sent.push(JSON.parse(init.body));return new Response(JSON.stringify({jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:'OK'}]}}));}});
 assert.equal(sent.length,1);assert.equal(sent[0].params.arguments.request,request);assert.equal(sent[0].params.arguments.run,run);
 assert.match(output,/이 AI 작업에 연결된 요청이 아니/);assert.ok(!output.includes('DUMMY_TOKEN'));
});

test('retired uploader, file scanner, dependency installer and AI configuration writers are absent',()=>{
 for(const name of ['submitChat','flushReadyChats','watchReadyChats','workActivity','workingContext','documentExtras','prepareDocumentRuntime','applySetup','repositorySkills','writeDocument'])assert.equal(runner[name],undefined,name);
});

test('a Claude work folder gets only the repository plugin lines so its chat sees the tmgo tools',async t=>{
 const repo=await scratch(t),stateDir=join(repo,'state');await mkdir(stateDir);await mkdir(join(repo,'.claude'));
 const settings={enabledPlugins:{'tmgo@tmgo':true},extraKnownMarketplaces:{tmgo:{source:{source:'url',url:'https://x.test/marketplace.json'}}},permissions:{allow:['Bash(rm:*)']}};
 await writeFile(join(repo,'.claude','settings.json'),JSON.stringify(settings));
 const live={};
 assert.equal(await runner.relayTask('claude',{id:request,project,kind:'report',title:'Report'},run,async()=>{},undefined,live,{repo,stateDir}),'chat');
 assert.deepEqual(JSON.parse(await readFile(join(live.dir,'.claude','settings.json'),'utf8')),{enabledPlugins:settings.enabledPlugins,extraKnownMarketplaces:settings.extraKnownMarketplaces});
 assert.deepEqual(JSON.parse(await readFile(join(repo,'.claude','settings.json'),'utf8')),settings,'the repository settings stay as they were');
 const codex={};await runner.relayTask('codex',{id:request,project,kind:'report',title:'Other'},'c'.repeat(24),async()=>{},undefined,codex,{repo,stateDir});
 assert.deepEqual(await readdir(codex.dir).then(n=>n.includes('.claude')),false,'other tools do not get Claude settings');
});
