import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=(await readFile(new URL('../public/local-project-folder.mjs',import.meta.url),'utf8')).replace("import {liveDatabase} from './account.mjs';",'const liveDatabase=()=>{};');
const {connectLocalFolder}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const project='a'.repeat(32),nonce='b'.repeat(32),folder='/Users/example/private/team';
const tick=()=>new Promise(r=>setTimeout(r,0));

test('folder paths travel only on direct loopback reads and never enter server requests',async()=>{
 const calls=[],states=[],reads=[];let receive,stream,stopped=0;
 const c=connectLocalFolder({uid:'me',project,nonce,call:async(...args)=>calls.push(args),onState:v=>states.push(v),subscribe:async(_uid,next)=>{receive=next;return ()=>stopped++;},get:async(url,init)=>{reads.push({url,init});return new Response(JSON.stringify({project,connected:true,folder}));},events:url=>(stream={url,close(){this.closed=true;}})});
 await tick();await receive({project,nonce,port:45678,at:Date.now()});
 assert.deepEqual(calls,[['mcp.projectFolder',{projectId:project,nonce,mode:'status'}]]);assert.ok(!JSON.stringify(calls).includes(folder));assert.equal(reads[0].url,`http://127.0.0.1:45678/${nonce}/status`);assert.equal(reads[0].init.credentials,'omit');assert.equal(reads[0].init.referrerPolicy,'no-referrer');assert.equal(states.at(-1).folder,folder);
 stream.onmessage({data:JSON.stringify({project,connected:false,folder:null})});assert.equal(states.at(-1).state,'unbound');c.close();assert.equal(stream.closed,true);assert.ok(stopped>0);
});

test('stale, wrong-project or malformed replies cannot initiate local requests',async()=>{
 let receive,reads=0;const c=connectLocalFolder({uid:'me',project,nonce,call:async()=>{},onState:()=>{},subscribe:async(_uid,next)=>{receive=next;return ()=>{};},get:async()=>{reads++;throw Error();}});
 await tick();for(const value of [{project,nonce:'c'.repeat(32),port:45678,at:Date.now()},{project:'c'.repeat(32),nonce,port:45678,at:Date.now()},{project,nonce,port:45678,at:1},{project,nonce,port:'45678/evil',at:Date.now()}])await receive(value);
 assert.equal(reads,0);c.close();
});

test('a denied local permission gives a recoverable state without retry polling',async()=>{
 let receive,reads=0;const states=[];const c=connectLocalFolder({uid:'me',project,nonce,call:async()=>{},onState:v=>states.push(v),subscribe:async(_uid,next)=>{receive=next;return ()=>{};},get:async()=>{reads++;throw Error('denied');}});await tick();await receive({project,nonce,port:45678,at:Date.now()});await tick();assert.equal(reads,1);assert.equal(states.at(-1).state,'unavailable');c.close();
});

test('connectLocalFolder().disconnect sends loopback CSRF POST with removeCopy and switches to unbound',async()=>{
 const calls=[],states=[],requests=[];let receive;
 const c=connectLocalFolder({uid:'me',project,nonce,call:async(...args)=>calls.push(args),onState:v=>states.push(v),subscribe:async(_uid,next)=>{receive=next;return ()=>{};},
  get:async(url,init)=>{requests.push({url,init});return url.endsWith('/status')?new Response(JSON.stringify({project,connected:true,folder,revision:'rev1',csrf:'tok123'})):new Response(JSON.stringify({ok:true}));},
  events:()=>({close(){}})
 });
 await tick();await receive({project,nonce,port:45678,at:Date.now()});
 assert.equal(states.at(-1).state,'connected');
 await c.disconnect({removeCopy:true});
 const post=requests.find(r=>r.url.endsWith('/disconnect'));
 assert.equal(post.url,`http://127.0.0.1:45678/${nonce}/disconnect`);
 assert.equal(post.init.method,'POST');
 assert.equal(post.init.credentials,'omit');
 assert.equal(post.init.referrerPolicy,'no-referrer');
 assert.equal(post.init.headers['x-tmgo-csrf'],'tok123');
 assert.deepEqual(JSON.parse(post.init.body),{removeCopy:true,revision:'rev1'});
 assert.ok(!JSON.stringify(calls).includes(folder));
 assert.equal(states.at(-1).state,'unbound');
 c.close();
});

test('connectLocalFolder passes the folder setup state through and setup() posts with CSRF and the revision it saw',async()=>{
 const states=[],requests=[];let receive;
 const c=connectLocalFolder({uid:'me',project,nonce,call:async()=>{},onState:v=>states.push(v),subscribe:async(_uid,next)=>{receive=next;return ()=>{};},
  get:async(url,init)=>{requests.push({url,init});return url.endsWith('/status')?new Response(JSON.stringify({project,connected:true,folder,revision:'rev1',csrf:'tok123',provider:'claude',setup:['plugin','agents','evil']})):new Response(JSON.stringify({ok:true,changed:['AGENTS.md']}));},
  events:()=>({close(){}})
 });
 await tick();await receive({project,nonce,port:45678,at:Date.now()});
 assert.deepEqual(states.at(-1).setup,['plugin','agents'],'unknown items are dropped');assert.equal(states.at(-1).provider,'claude');
 assert.deepEqual(await c.setup(),['AGENTS.md']);
 const post=requests.find(r=>r.url.endsWith('/setup'));
 assert.equal(post.url,`http://127.0.0.1:45678/${nonce}/setup`);assert.equal(post.init.headers['x-tmgo-csrf'],'tok123');assert.deepEqual(JSON.parse(post.init.body),{revision:'rev1'});
 c.close();
 await assert.rejects(c.setup(),/연결 확인을 먼저/);
});
