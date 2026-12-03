// 시간 대신 변경으로 (2026-12-03, user: "왜 자꾸 시간 단위로 뭐 하는게 남아있는거야?"): the runner reports on stage changes, the chat's
// copy syncs when the project changed, the signal stream signs in again when the database says the token ended, and a job
// claim lasts the runner's own limit. Nothing runs on a clock.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {Readable} from 'node:stream';
import {listenSignals,serveMcp,syncContext,statePath,setProjectFolder} from '../public/tmgo-document-runner.mjs';
import {documentRun,RUN_MINUTES} from '../functions/mcp-work.mjs';
import {runTimeline} from '../public/slide-composer.mjs';

const PID='e'.repeat(32);

test('the runner has no interval timer, no elapsed-time sync and no fixed renewal',async()=>{
  const src=await readFile(new URL('../public/tmgo-document-runner.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(src,/setInterval\(/,'no beat');
  assert.doesNotMatch(src,/lastSync|Date\.now\(\)-\w+>60000/,'no once-a-minute copy sync');
  assert.doesNotMatch(src,/renewAfter/,'no 50-minute renewal');
  const screen=await readFile(new URL('../public/slide-composer.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(screen,/beatAt|초 전 신호/,'the screen no longer ages a beat');
});

test('the signal stream signs in again as soon as the database says the sign-in ended (auth_revoked)',async()=>{
  const stop=new AbortController(),states=[];let signIns=0,streams=0,signals=0;
  // Like fetch: the body stays open until the request is aborted.
  const body=(text,signal)=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(text));signal?.addEventListener('abort',()=>{try{c.close();}catch{}},{once:true});}}));
  const get=async(url,init={})=>{
    if(url.endsWith('/__/firebase/init.json'))return new Response(JSON.stringify({apiKey:'k',databaseURL:'https://db.test'}));
    if(url.includes('signInWithCustomToken')){signIns++;return new Response(JSON.stringify({idToken:'id-'+signIns}));}
    if(url.startsWith('https://db.test/runnerSignals/u1.json')){streams++;
      // The first stream ends with auth_revoked (an expired token); the second carries a job signal.
      return streams===1?body('event: put\ndata: {"path":"/","data":null}\n\nevent: auth_revoked\ndata: "credential is no longer valid"\n\n',init.signal):body('event: put\ndata: {"path":"/","data":7}\n\n',init.signal);}
    throw Error('unexpected '+url);};
  const started=Date.now();
  await listenSignals({origin:'https://x.test',signal:stop.signal,get,call:async()=>JSON.stringify({token:'custom',path:'runnerSignals/u1'}),
    onSignal:v=>{if(v===7){signals++;stop.abort();}},onState:on=>states.push(on)});
  assert.equal(signIns,2,'signed in again after auth_revoked');assert.equal(signals,1,'and the next job signal arrives');
  assert.deepEqual(states.slice(0,3),[true,false,true],'off for the moment of the new sign-in, then on (a reconnect looks for waiting jobs)');
  assert.ok(Date.now()-started<5000,'no fixed wait for a renewal');
});

test('a chat syncs its copy when it opens and then only when a tool reply carries a newer project version',async()=>{
  const repo=await mkdtemp(join(tmpdir(),'tmgo-ver-')),state=await mkdtemp(join(tmpdir(),'tmgo-ver-state-'));
  execFileSync('git',['init','-q'],{cwd:repo});const root=execFileSync('git',['rev-parse','--show-toplevel'],{cwd:repo,encoding:'utf8'}).trim();
  const origin='https://x.test';await setProjectFolder({dir:state,origin,project:PID,path:repo});
  await writeFile(statePath('claude',state),JSON.stringify({origin,clientId:'c',refresh_token:'tmgo_'+'1'.repeat(48),access_token:'tmgo_'+'o'.repeat(48),expires_at:Date.now()+3600000}));
  let version='v1';const syncs=[];
  // Tool replies say these versions in turn; undefined = an older service that sends none.
  const replies=['v1','v2','v2',undefined,'v3'];let call=0;
  const fetcher=async(_url,init)=>{const m=JSON.parse(init.body);
    if(m.method==='tools/call'&&m.params.name==='sync_context'){syncs.push(version);return new Response(JSON.stringify({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text:JSON.stringify({files:{'index.md':`# ${version}\n`,'wiki/index.md':'# 작업 위키\n','log.md':'# 작업 로그\n'},removed:[],version})}]}}));}
    if(m.method==='tools/call'){const v=replies[call++];if(v)version=v;return new Response(JSON.stringify({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text:'ok'}],...(v?{_meta:{'tmgo/context':v}}:{})}}));}
    return new Response(JSON.stringify({jsonrpc:'2.0',id:m.id,result:{instructions:'팀 결정'}}));};
  const lines=['{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}\n',...replies.map((_,i)=>`{"jsonrpc":"2.0","id":${i+2},"method":"tools/call","params":{"name":"get_context"}}\n`)];
  // One message at a time, as a chat sends them.
  let next;const input=(async function*(){for(const l of lines){yield l;await new Promise(r=>next=r);}})();
  await serveMcp('claude',{origin,dir:state,fetcher,env:{},input:Readable.from(input),output:{write:()=>next?.()},log:()=>{},cwd:repo});
  assert.deepEqual(syncs,['v1','v2','v3'],'opened, then v2, then v3: not for the same v2 again, not for a reply without a version');
  const manifest=JSON.parse(await readFile(join(root,'.tmgo','context','manifest.json'),'utf8'));
  assert.equal(manifest.version,'v3');assert.ok(manifest.files['wiki/index.md']&&manifest.files['log.md'],'the wiki and the log are in the copy');
});

test('the copy accepts wiki/ and log.md and nothing outside them',async()=>{
  const repo=await mkdtemp(join(tmpdir(),'tmgo-wiki-copy-'));
  const call=async()=>JSON.stringify({files:{'wiki/timetable-ocr.md':'# 페이지\n','log.md':'# 로그\n','wiki/../escape.md':'x','wiki/a/b.md':'x','notes.md':'x'},removed:[],version:'9'});
  const changed=await syncContext(call,PID,repo);
  assert.deepEqual(changed.sort(),['log.md','wiki/timetable-ocr.md']);
  assert.equal(await readFile(join(repo,'.tmgo','context','wiki','timetable-ocr.md'),'utf8'),'# 페이지\n');
  assert.equal(JSON.parse(await readFile(join(repo,'.tmgo','context','manifest.json'),'utf8')).version,'9');
});

test('a job claim lasts the runner limit for its kind plus five minutes; a stage report keeps it at least five minutes ahead',async()=>{
  const data=new Map();const doc=path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))}),update:async v=>{const cur=structuredClone(data.get(path));for(const [k,x] of Object.entries(v)){const parts=k.split('.');let o=cur;while(parts.length>1){const p=parts.shift();o=o[p]??={};}o[parts[0]]=x;}data.set(path,cur);}});
  const db={doc,runTransaction:async fn=>fn({get:r=>r.get(),update:(r,v)=>r.update(v)})};
  const req=kind=>'f'.repeat(23)+({fix:'1',research:'2',ppt:'3'})[kind];
  data.set(`tmgo_projects/${PID}`,{memberIds:['u'],mcpTokens:{g:{runner:'codex'}},deckRequests:Object.fromEntries(['fix','research','ppt'].map(k=>[req(k),{id:req(k),kind:k,runner:'codex',recipient:'g',uid:'u'}]))});
  data.set('tmgo_private/u',{});
  const token={write:true,runner:'codex',uid:'u',projectId:PID,grant:'g'};
  for(const kind of ['fix','research','ppt']){
    const before=Date.now(),run=await documentRun(db,token,{request:req(kind)},'claim'),until=data.get(`tmgo_projects/${PID}`).deckRequests[req(kind)].run.until;
    const minutes=(RUN_MINUTES[kind]||11)+5;assert.ok(until>=before+minutes*60000&&until<=Date.now()+minutes*60000,`${kind}: ${minutes} minutes`);
    await documentRun(db,token,{request:req(kind),run,stage:'writing',activity:'result.md 2KB'},'progress');
    const after=data.get(`tmgo_projects/${PID}`).deckRequests[req(kind)].run;
    assert.equal(after.until,until,'a report early in the job does not shorten the claim');assert.equal(after.activity,'result.md 2KB');
  }
  assert.deepEqual(RUN_MINUTES,{fix:25,research:20},'the same limits as the runner');
  const runner=await readFile(new URL('../public/tmgo-document-runner.mjs',import.meta.url),'utf8');
  assert.match(runner,/const minutes=request\.kind==='fix'\?25:request\.kind==='research'\?20:11/,'the runner still stops at those limits');
});

test('the timeline shows what the AI had written at its last stage report, without a seconds-ago line',()=>{
  const t=(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
  const html=runTimeline({automatic:true,seen:true,running:true,stage:'writing',startedAt:1,activity:'make.py 3KB',beatAt:1000},t,10*60000);
  assert.match(html,/<p class="run-now">make\.py 3KB<\/p>/);assert.doesNotMatch(html,/신호|is-stale|data-run-beat/);
});
