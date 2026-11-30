import {confirmedFolder} from './confirmed-folder-fixture.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {releaseMetadata,verifyHostedRunner} from '../scripts/publish-runner-release.mjs';
import {RUNNER_VERSION,runDocumentQueue,replaceRunner,listenSignals,workRoot} from '../public/tmgo-document-runner.mjs';
import {jobSignalRecipients,SIGNAL_ACTIONS,liveMirror} from '../functions/live.mjs';

const old=`export const RUNNER_VERSION='${RUNNER_VERSION}';\nexport async function runDocumentQueue(){return 1;}\n`;
const next=old.replace('return 1','return 2');

test('release metadata identifies exact deployed bytes, not a download address or arbitrary command',async()=>{
 const release=releaseMetadata(next);
 let reads=0,waits=0;await verifyHostedRunner('https://x.test',release,{get:async()=>new Response(++reads===1?old:next),wait:async()=>waits++});assert.equal(reads,2);assert.equal(waits,1);
 await assert.rejects(verifyHostedRunner('https://x.test',release,{get:async()=>new Response(old),wait:async()=>{}}),/업데이트 신호를 보내지/);
 assert.equal(release.version,RUNNER_VERSION);assert.match(release.sha256,/^[a-f\d]{64}$/);
 assert.notEqual(release.sha256,releaseMetadata(old).sha256);
 assert.throws(()=>releaseMetadata('<html>Error</html>'),/버전/);
 const rules=JSON.parse(await readFile(new URL('../firebase/database.rules.json',import.meta.url),'utf8')).rules;
 assert.equal(rules.runnerRelease['.read'],"auth != null && auth.token.runnerOf != null && auth.uid === 'runner-' + auth.token.runnerOf");
 assert.equal(rules.runnerRelease['.write'],undefined,'only deployment/admin writes the release');
 const cfg=JSON.parse(await readFile(new URL('../firebase.json',import.meta.url),'utf8'));
 assert.ok(cfg.hosting.postdeploy.includes('node scripts/publish-runner-release.mjs'));
});

test('a release must match the downloaded digest and version before replacing the file',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tmgo-release-')),file=join(dir,'runner.mjs');
 const get=async()=>({ok:true,text:async()=>next});
 try{
  await writeFile(file,old);
  assert.equal(await replaceRunner('https://x.test',{file,source:old},{get,release:releaseMetadata(old)}),false);
  assert.equal(await replaceRunner('https://x.test',{file,source:old},{get,release:{...releaseMetadata(next),version:'999'}}),false);
  assert.equal(await readFile(file,'utf8'),old);
  assert.equal(await replaceRunner('https://x.test',{file,source:old},{get,release:releaseMetadata(next)}),true);
  assert.equal(await readFile(file,'utf8'),next);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('RTDB delivers the retained release on reconnect and later updates alongside private job signals',async()=>{
 const stop=new AbortController(),jobs=[],releases=[],paths=[];
 const body=(values,signal)=>new ReadableStream({start(c){
  for(const value of values)c.enqueue(new TextEncoder().encode(`event: put\ndata: ${JSON.stringify({path:'/',data:value})}\n\n`));
  const abort=()=>c.error(Error('aborted'));if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
 }});
 const get=async(url,init={})=>{
  if(url.endsWith('/__/firebase/init.json'))return new Response(JSON.stringify({apiKey:'k',databaseURL:'https://db.test'}));
  if(url.includes('signInWithCustomToken'))return new Response(JSON.stringify({idToken:'id'}));
  paths.push(new URL(url).pathname);
  return new Response(body(url.includes('/runnerRelease.json')?[releaseMetadata(old),releaseMetadata(next)]:[17],init.signal));
 };
 await listenSignals({origin:'https://x.test',signal:stop.signal,get,call:async()=>JSON.stringify({token:'custom',path:'runnerSignals/me',releasePath:'runnerRelease'}),onSignal:v=>jobs.push(v),onUpdate:v=>{releases.push(v);if(releases.length===2)stop.abort();}});
 assert.deepEqual(paths.sort(),['/runnerRelease.json','/runnerSignals/me.json']);
 assert.deepEqual(jobs,[17]);assert.deepEqual(releases,[releaseMetadata(old),releaseMetadata(next)]);
});

for(const update of [false,true])test(update?'a release event wakes the runner and fetches code once between rounds':'without a new release, job signals and repeated rounds never download code',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tmgo-update-loop-')),file=join(dir,'runner.mjs'),stop=new AbortController();
 let lists=0,downloads=0,handlers;
 const server=createServer((req,res)=>{
  if(req.method==='GET'){downloads++;res.writeHead(200).end(next);return;}
  let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{
   const name=JSON.parse(raw).params.name;
   if(name==='list_deck_requests'){
    lists++;handlers.onSignal(lists);
    if(lists===1)handlers.onUpdate(releaseMetadata(old));
    if(lists===3&&update)handlers.onUpdate(releaseMetadata(next));
    if(lists===5)stop.abort();
   }
   res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:name==='list_deck_requests'?'[]':'null'}]}}));
  });
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  await writeFile(file,old);
  const result=await runDocumentQueue({provider:'codex',origin:`http://127.0.0.1:${server.address().port}`,auth:{access_token:'test',expires_in:3600},cwd:dir,stateDir:dir,signal:stop.signal,interval:2,self:{file,source:old},listen:async options=>{handlers=options;}});
  assert.equal(downloads,update?1:0);assert.equal(result,update?'restart':undefined);
  assert.equal(await readFile(file,'utf8'),update?next:old);assert.ok(lists>=3);
 }finally{stop.abort();server.closeAllConnections();server.close();await rm(dir,{recursive:true,force:true});}
});

test('queued and continued requests have durable signals; activity updates do not trigger queue reads',async()=>{
 for(const action of ['decks.request','decks.continue','ai.job','topics.research','mcp.setupUpdate'])assert.ok(SIGNAL_ACTIONS.includes(action));
 const request={uid:'me',runner:'codex',recipient:'u:g',run:{until:1}},after={deckRequests:{a:request}};
 assert.deepEqual(jobSignalRecipients({},after),['me']);
 assert.deepEqual(jobSignalRecipients(after,{deckRequests:{a:{...request,run:{until:2,stage:'writing'}}}}),[]);
 assert.deepEqual(jobSignalRecipients(after,{deckRequests:{}}),['me']);
 const writes=[];const live=liveMirror(()=>({ref:()=>({set:async x=>writes.push(x)})}));
 await live.signal('me',null,{cancel:'a'});await live.signal('me',null,{cancel:'a'});
 assert.notEqual(writes[0].nonce,writes[1].nonce,'even two signals in the same millisecond are distinct');
});

test('an idle or disconnected listener never polls; only a signal or reconnect asks once',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tmgo-idle-')),stop=new AbortController();let events,lists=0;
 const server=createServer((req,res)=>{let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{
  const name=JSON.parse(raw).params.name;
  if(name==='list_deck_requests'){
   lists++;
   if(lists===1)setTimeout(()=>{assert.equal(lists,1);events.onState(false);setTimeout(()=>{assert.equal(lists,1);events.onSignal(2);},25);},25);
   if(lists===2)setTimeout(()=>{assert.equal(lists,2);events.onState(true);},25);
   if(lists===3)stop.abort();
  }
  res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:name==='list_deck_requests'?'[]':'null'}]}}));
 });});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  await runDocumentQueue({provider:'codex',origin:`http://127.0.0.1:${server.address().port}`,auth:{access_token:'test',expires_in:3600},cwd:dir,stateDir:dir,signal:stop.signal,interval:2,listen:async opts=>{events=opts;opts.onState(true);}});
  assert.equal(lists,3);
 }finally{stop.abort();server.closeAllConnections();server.close();await rm(dir,{recursive:true,force:true});}
});

test('a request signaled during another request is drained before the runner waits again',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tmgo-busy-')),stop=new AbortController(),project='c'.repeat(32);
 const ids=[randomBytes(12).toString('hex'),randomBytes(12).toString('hex')],runs=ids.map(()=>randomBytes(12).toString('hex'));
 let events,lists=0,available=1;const claimed=new Set(),received=[];
 const server=createServer((req,res)=>{let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{
  const {name,arguments:a}=JSON.parse(raw).params;
  const reply=text=>res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id:1,result:{content:[{type:'text',text}]}}));
  if(name==='list_deck_requests'){
   lists++;const id=ids.slice(0,available).find(id=>!claimed.has(id));
   if(!id)stop.abort();reply(JSON.stringify(id?[{id,project,kind:'report',title:'보고서',brief:{format:'md'},outline:'# 개요'}]:[]));
  }else if(name==='claim_deck_request'){claimed.add(a.request);reply(JSON.stringify({run:runs[ids.indexOf(a.request)]}));}
    else if(name==='get_context'&&available===1){available=2;events.onSignal({at:Date.now()});setTimeout(()=>reply('팀 맥락'),25);}
  else{if(name==='progress_deck_request'&&a.stage==='chatting')received.push(a.request);reply(name==='get_context'?'팀 맥락':'{}');}
 });});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  await confirmedFolder(dir,`http://127.0.0.1:${server.address().port}`,project);
  await runDocumentQueue({provider:'codex',origin:`http://127.0.0.1:${server.address().port}`,auth:{access_token:'test',expires_in:3600},cwd:dir,stateDir:dir,signal:stop.signal,listen:async opts=>{events=opts;}});
  assert.deepEqual(received,ids);assert.equal(lists,3,'two requests followed by one empty response, with no timer');
  for(let i=0;i<2;i++){const reg=JSON.parse(await readFile(join(dir,'work-dirs.json'),'utf8'));assert.equal(JSON.parse(await readFile(join(reg[`${ids[i]}-${runs[i]}`].dir,'request.json'),'utf8')).context,'팀 맥락');}
 }finally{stop.abort();server.closeAllConnections();server.close();try{const reg=JSON.parse(await readFile(join(dir,'work-dirs.json'),'utf8'));for(const e of Object.values(reg))await rm(e.dir,{recursive:true,force:true});}catch{}await rm(dir,{recursive:true,force:true});}
});


test('report completion is detected by local file events without reading the server on a timer',async()=>{
 const {watchReadyChats}=await import('../public/tmgo-document-runner.mjs');
 const {mkdir}=await import('node:fs/promises');
 const dir=await mkdtemp(join(tmpdir(),'tmgo-chat-watch-')),job=join(dir,'job'),stop=new AbortController();
 await mkdir(job);await writeFile(join(dir,'work-dirs.json'),JSON.stringify({job:{provider:'codex',chatting:true,dir:job}}));
 let notifications=0;
 const watched=await watchReadyChats({provider:'codex',stateDir:dir,signal:stop.signal,settleMs:20,onReady:()=>notifications++});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 try{
  await wait(60);const initial=notifications;await wait(50);assert.equal(notifications,initial,'an idle folder causes no work');
  await writeFile(join(job,'draft.md'),'not ready');await wait(50);assert.equal(notifications,initial,'draft writes do not submit');
  await writeFile(join(job,'result.md'),'ready');await wait(80);assert.ok(notifications>initial);const afterResult=notifications;
  await writeFile(join(job,'.tmgo-submit'),'ready');await wait(50);assert.ok(notifications>afterResult);const beforeStop=notifications;
  stop.abort();await writeFile(join(job,'result.md'),'after close');await wait(50);assert.equal(notifications,beforeStop);
 }finally{watched.close();await rm(dir,{recursive:true,force:true});}
});

test('a manual update signal retries a failed release without starting an update timer',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tmgo-update-retry-')),file=join(dir,'runner.mjs'),stop=new AbortController();
 let handlers,downloads=0,lists=0;
 const server=createServer((req,res)=>{
  if(req.method==='GET'){
   downloads++;res.writeHead(200).end(downloads===1?old:next);
   if(downloads===1)setTimeout(()=>handlers.onSignal({update:true}),20);
   return;
  }
  let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{
   const name=JSON.parse(raw).params.name;if(name==='list_deck_requests'){lists++;handlers.onUpdate(releaseMetadata(next));}
   res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:name==='list_deck_requests'?'[]':'null'}]}}));
  });
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  await writeFile(file,old);
  const result=await runDocumentQueue({provider:'codex',origin:`http://127.0.0.1:${server.address().port}`,auth:{access_token:'test',expires_in:3600},cwd:dir,stateDir:dir,signal:stop.signal,self:{file,source:old},listen:async options=>{handlers=options;}});
  assert.equal(result,'restart');assert.equal(downloads,2);assert.equal(lists,1);assert.equal(await readFile(file,'utf8'),next);
 }finally{stop.abort();server.closeAllConnections();server.close();await rm(dir,{recursive:true,force:true});}
});

test('three AI connections can replace their shared runner file concurrently',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tmgo-shared-update-')),file=join(dir,'runner.mjs');
 try{
  await writeFile(file,old);
  const get=async()=>({ok:true,text:async()=>next});
  const results=await Promise.all([1,2,3].map(()=>replaceRunner('https://x.test',{file,source:old},{get,release:releaseMetadata(next)})));
  assert.deepEqual(results,[true,true,true]);assert.equal(await readFile(file,'utf8'),next);
 }finally{await rm(dir,{recursive:true,force:true});}
});
