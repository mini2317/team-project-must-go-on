import {confirmedFolder} from './confirmed-folder-fixture.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decisions,contextMarkdown,findDecisions,explainDecision} from '../functions/mcp-context.mjs';
import {isValidityJudgment} from '../functions/project-schema.mjs';
import {workItems,conflicts,workAction} from '../functions/mcp-work.mjs';
import {handleMcp as handleMcpRaw,mcpCall} from '../functions/mcp.mjs';
const handleMcp=(req,res,db,deps={})=>handleMcpRaw(req,res,db,{inspectWork:async()=>({verdict:'continue',summary:'Unit transport fixture',questions:[]}),workReviewModel:'test-fixture',...deps});
import {hash} from '../functions/workspace-common.mjs';

const documentKitFixture=await (await import('node:fs/promises')).readFile(new URL('../public/tmgo-document-kit-v1.json',import.meta.url));
const kitResponse=(req,res)=>{if(req.url!=='/tmgo-document-kit-v1.json')return false;res.writeHead(200,{'content-type':'application/json'}).end(documentKitFixture);return true;};
const PID='c'.repeat(32);
const project=()=>({name:'음성 주문',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapRevision:0,
  mapNodes:{'added:s':{role:'solution',content:'음성으로 주문하는 앱',from:[],to:[],by:'owner',createdAt:1},'added:f':{role:'feature',content:'말로 메뉴를 주문한다',from:['added:s'],to:[],by:'owner',createdAt:1},
    'added:t':{role:'technology',content:'Whisper로 받아쓴다',from:['added:f'],to:[],by:'owner',createdAt:1},'added:x':{role:'feature',content:'진동 알림',from:['added:s'],to:[],by:'owner',createdAt:1}},
  mapAlternatives:{'m:0':{1:{status:'exclude',nodeId:'added:x'}}}});
// A small Firestore stand-in: documents, one subcollection, transactions.
function fakeDb(seed){
  const data=new Map(Object.entries(seed));
  const doc=path=>({path,id:path.split('/').at(-1),get:async()=>({id:path.split('/').at(-1),exists:data.has(path),data:()=>structuredClone(data.get(path))}),
    set:async (v,o)=>{const merge=(a,b)=>{const out={...a};for(const [k,x] of Object.entries(b))out[k]=x&&typeof x==='object'&&!Array.isArray(x)&&a?.[k]&&typeof a[k]==='object'?merge(a[k],x):x;return out;};data.set(path,o?.merge?merge(data.get(path)||{},structuredClone(v)):structuredClone(v));},update:async v=>{const cur={...data.get(path)};for(const [k,x] of Object.entries(v)){if(k.includes('.')){const ks=k.split('.');let o=cur;for(const key of ks.slice(0,-1)){o[key]={...o[key]};o=o[key];}o[ks.at(-1)]=x;}else cur[k]=x;}data.set(path,cur);},delete:async()=>{data.delete(path);},
    collection:name=>({doc:id=>doc(`${path}/${name}/${id}`),orderBy:()=>({limit:()=>({get:async()=>({docs:[...data.keys()].filter(k=>k.startsWith(`${path}/${name}/`)).map(k=>({id:k.split('/').at(-1),data:()=>structuredClone(data.get(k))})).sort((a,b)=>b.data().createdAt-a.data().createdAt)})})})})});
  // Top-level queries by membership (a runner looks for its next job across the person's projects).
  const collection=name=>({where:(field,_op,value)=>({get:async()=>({docs:[...data.keys()].filter(k=>k.split('/').length===2&&k.startsWith(name+'/')&&(data.get(k)[field]||[]).includes(value)).map(k=>({id:k.split('/')[1],data:()=>structuredClone(data.get(k)),ref:doc(k)}))})})});
  return {data,doc,collection,runTransaction:async fn=>fn({get:r=>r.get(),set:(r,v,o)=>r.set(v,o),update:(r,v)=>r.update(v),delete:r=>r.delete()})};
}

test('the context an AI reads holds only decisions that stand, by 해결법 and kind, with ids', () => {
  const p=project(),ds=decisions(p);
  assert.deepEqual(ds.map(d=>[d.id,d.kind,d.solution]).sort(),[['added:f','feature','added:s'],['added:s','solution','added:s'],['added:t','technology','added:s']]);
  const md=contextMarkdown(p);
  assert.match(md,/## 해결법 \[added:s\] 음성으로 주문하는 앱/);assert.match(md,/- \[added:t\] Whisper로 받아쓴다/);assert.doesNotMatch(md.split('## 버리거나')[0],/진동 알림/,'a left-out alternative is not a decision');
  assert.doesNotMatch(contextMarkdown(p,{kinds:['기능']}),/Whisper/);
  assert.equal(findDecisions(p,'받아쓰기 Whisper')[0].id,'added:t');
  assert.equal(explainDecision(p,'added:t').solution,'added:s');assert.equal(explainDecision(p,'nope'),null);
});

test('a submission keeps known decisions and kinds only; conflicts group different answers for one place', () => {
  const ds=decisions(project());
  assert.throws(()=>workItems({claims:[{decision:'added:x',relation:'implements'}]},ds),/decision/);
  assert.throws(()=>workItems({claims:[{decision:'added:t',relation:'changes'}]},ds),/text/);
  const items=workItems({claims:[{decision:'added:f',relation:'implements'},{decision:'added:t',relation:'replaces',text:'Google STT로 바꾸자'},{decision:'added:t',relation:'refines',text:'Whisper small을 쓴다'},{decision:'added:s',relation:'refines',text:'노인도 쓰는 음성 주문 앱'}],
    new_judgments:[{kind:'데이터',solution:'added:s',text:'주문 기록을 남긴다'},{kind:'기대효과',solution:'added:s',text:'주문 시간이 준다'}],choices:[{question:'인식 엔진은?',kind:'기술',options:['Whisper','Clova']}]},ds);
  assert.deepEqual(items.map(i=>[i.type,i.status]),[['claim','applied'],['claim','open'],['claim','recorded'],['claim','open'],['new','recorded'],['new','open'],['choice','open']],
    'how it is built stays the worker\'s record; a replacement, a validity judgment and a choice go to the team');
  const c=conflicts([{id:'a',items:[{type:'claim',decision:'added:t',relation:'replaces',text:'Google STT',status:'open'}]},{id:'b',items:[{type:'claim',decision:'added:t',relation:'changes',text:'Naver Clova',status:'open'}]}]);
  assert.deepEqual(Object.keys(c),['d:added:t']);
  assert.deepEqual(conflicts([{id:'a',items:[{type:'new',kind:'feature',solution:'added:s',text:'진동 알림',status:'open'},{type:'new',kind:'feature',solution:'added:s',text:'음성 안내',status:'open'}]}]),{},'two new 기능 under one 해결법 are not a conflict');
});

test('MCP requires a real answer, reflects confirmed judgments immediately, and retries only once',async()=>{
 const token='tmgo_'+'a'.repeat(48),ro='tmgo_'+'b'.repeat(48),key=`tmgo_projects/${PID}`;
 const db=fakeDb({[key]:project(),[`tmgo_mcp_tokens/${hash(token)}`]:{uid:'member',projectId:PID,write:true},[`tmgo_mcp_tokens/${hash(ro)}`]:{uid:'member',projectId:PID,write:false}}),synced=[];
 const send=async(name,args={},tok=token)=>{let out;const res={set(){return res;},status(){return res;},json(v){out=v;return res;},send(){return res;}};await handleMcp({method:'POST',get:()=>`Bearer ${tok}`,body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}},res,db,{live:{sync:async()=>synced.push(1)}});return out.result;};
 const input={request_id:'1'.repeat(24),summary:'주문 규칙',confirmation:'네, 주문은 11시에 열어요.',new_judgments:[{kind:'규칙',solution:'added:s',text:'주문은 11시에 연다',reason:'식당 준비 시간에 맞춘다'}]};
 assert.equal((await send('submit_work',{...input,confirmation:undefined})).isError,true);
 assert.equal((await send('submit_work',input,ro)).isError,true);
 assert.equal([...db.data.keys()].some(k=>k.includes('/workRecords/')),false);
 assert.equal((await send('submit_work',input)).isError,undefined);
 const node=Object.values(db.data.get(key).mapNodes).find(n=>n.content==='주문은 11시에 연다');assert.ok(node.personal);assert.equal(node.by,'member');assert.equal(node.reason,'식당 준비 시간에 맞춘다');
 assert.match((await send('get_context')).content[0].text,/주문은 11시에 연다/);
 await send('submit_work',input);assert.equal([...db.data.keys()].filter(k=>k.includes('/workRecords/')).length,1);
 assert.equal((await send('submit_work',{...input,confirmation:'다른 답'})).isError,true);assert.ok(synced.length);
 const read=await workAction('mcp.tokens',{projectId:PID,op:'create',label:'읽기',write:false},{db,uid:'member'});assert.match(read.token,/^tmgo_/);
 await assert.rejects(workAction('mcp.tokens',{projectId:PID,op:'revoke',id:read.id},{db,uid:'owner'}),/다른 팀원의 연결/,'not even the owner disconnects a teammate');
 await workAction('mcp.tokens',{projectId:PID,op:'revoke',id:read.id},{db,uid:'member'});assert.ok(!db.data.has(`tmgo_mcp_tokens/${hash(read.token)}`));
});

test('an AI declares the decisions it works on before coding; the work hangs under them, and only what differs goes to the team', async () => {
  const token='tmgo_'+'d'.repeat(48),other='tmgo_'+'e'.repeat(48);
  const db=fakeDb({[`tmgo_projects/${PID}`]:project(),[`tmgo_mcp_tokens/${hash(token)}`]:{uid:'member',projectId:PID,write:true},[`tmgo_mcp_tokens/${hash(other)}`]:{uid:'owner',projectId:PID,write:true}});
  const call=async(name,args,tok=token)=>{let out;const res={set(){return res;},status(){return res;},json(b){out=b;return res;},send(){return res;}};
    await handleMcp({method:'POST',get:()=>`Bearer ${tok}`,body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}},res,db,{});return out.result;};
  assert.match((await call('start_work',{decisions:['added:nope'],plan:'x'})).content[0].text,/지금 유효한 결정이 아니에요/);
  assert.match((await call('start_work',{decisions:['added:x'],plan:'x'})).content[0].text,/지금 유효한 결정이 아니에요/,'a set-aside option is not a decision to work on');
  const started=await call('start_work',{decisions:['added:f','added:t'],plan:'말로 메뉴를 주문하는 화면과 받아쓰기를 붙인다',agent:'Codex'});
  assert.ok(!started.isError,started.content[0].text);
  const workId=JSON.parse(started.content[0].text).work_id,path=`tmgo_projects/${PID}/workRecords/${workId}`;
  assert.match((await call('finish_work',{work_id:workId})).content[0].text,/결과를 올린 뒤/,'not 구현 끝 before the results are in');
  assert.deepEqual(db.data.get(path).items.map(i=>[i.decision,i.relation,i.declared]),[['added:f','implements',true],['added:t','implements',true]]);
  assert.equal(db.data.get(`tmgo_projects/${PID}`).mapImplemented,undefined,'declaring is not having done it');
  // Legacy records remain readable, but no longer form a work board in the shared context.
  const {implementationTree}=await import('../public/idea-context.mjs'),{projectGraph}=await import('../functions/workspace-common.mjs');
  const proj=db.data.get(`tmgo_projects/${PID}`),graph=projectGraph(proj);
  assert.deepEqual(implementationTree(graph,{work:{records:[{id:workId,...db.data.get(path)}]}}),implementationTree(graph));
  // Closing it: every declared decision needs an outcome; a difference needs its text; only the starter closes it.
  assert.match((await call('submit_work',{work_id:workId,summary:'붙였다',outcomes:[{decision:'added:f',result:'as_decided'}]})).content[0].text,/결정\(added:f, added:t\)마다/);
  assert.match((await call('submit_work',{work_id:workId,summary:'붙였다',outcomes:[{decision:'added:f',result:'as_decided'},{decision:'added:t',result:'differs'}]})).content[0].text,/어떻게 달라졌는지/);
  assert.match((await call('submit_work',{work_id:workId,summary:'남의 것',outcomes:[]},other)).content[0].text,/찾지 못했어요/);
  assert.match((await call('submit_work',{confirmation:'확인',summary:'선언 없이',outcomes:[{decision:'added:f',result:'as_decided'}],claims:[{decision:'added:f',relation:'implements'}]})).content[0].text,/work_id/);
  const done=await call('submit_work',{work_id:workId,summary:'음성 주문 화면과 받아쓰기',artifacts:['https://github.com/x/y/pull/2'],
    outcomes:[{decision:'added:f',result:'as_decided',text:'메뉴 화면에 마이크 버튼'},{decision:'added:t',result:'differs',text:'Whisper 대신 브라우저 음성 인식을 썼다(오프라인이 안 돼서)'}]});
  assert.ok(!done.isError,done.content[0].text);
  const rec=db.data.get(path);
  assert.equal(rec.plan,'말로 메뉴를 주문하는 화면과 받아쓰기를 붙인다');assert.ok(rec.submittedAt);assert.equal(rec.agent,'Codex','the name given at the start stays');
  assert.deepEqual(rec.items.map(i=>[i.decision,i.relation,i.status]),[['added:f','implements','applied'],['added:t','implements','recorded'],['added:t','changes','open']]);
  assert.deepEqual(Object.keys(db.data.get(`tmgo_projects/${PID}`).mapImplemented).sort(),['added:f'],'what it built is marked when it is sent');
  assert.match((await call('submit_work',{work_id:workId,summary:'다시',outcomes:[]})).content[0].text,/이미 올린 작업/);
  // 구현 끝 from the AI session when the person says so (finish_work): only the 담당자's own connection, and it shows at once.
  const fin=await call('finish_work',{work_id:workId});
  assert.ok(!fin.isError,fin.content[0].text);assert.equal(JSON.parse(fin.content[0].text).done,true);
  assert.ok(db.data.get(path).done?.at,'the work is marked 구현 끝');
});

test('declarations preserve the original basis, reject premature completion, and keep retries on the same work', async () => {
  const {startWork,submitWork,workView,workSummary}=await import('../functions/mcp-work.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()}),request_id='9'.repeat(24),input={request_id,decisions:['added:f'],plan:'음성 주문을 구현한다'};
  const started=await startWork(db,PID,'member',input),path=`tmgo_projects/${PID}/workRecords/${started.workId}`;
  assert.deepEqual(await startWork(db,PID,'member',input),started);
  assert.equal(workSummary([db.data.get(path)]).implemented,0);
  await assert.rejects(startWork(db,PID,'owner',input),/다른 작업/);
  await assert.rejects(startWork(db,PID,'member',{...input,plan:'다른 계획'}),/다른 작업/);
  await assert.rejects(startWork(db,PID,'member',{decisions:['added:f','added:f'],plan:'x'}),/1~10/);
  await assert.rejects(workAction('work.done',{projectId:PID,workId:started.workId,done:true},{db,uid:'member'}),/결과를 올린 뒤/);
  await workAction('work.assign',{projectId:PID,workId:started.workId,uid:'owner'},{db,uid:'member'});
  const inputDone={work_id:started.workId,summary:'음성 주문 화면',outcomes:[{decision:'added:f',result:'as_decided',text:'처음 결정대로 구현'}]};
  await assert.rejects(submitWork(db,PID,'member',{...inputDone,claims:[{decision:'added:f',relation:'implements'}]}),/outcomes에만/);
  db.data.get(`tmgo_projects/${PID}`).mapNodes['added:f'].content='버튼으로 주문한다';
  await submitWork(db,PID,'member',inputDone);
  const p=db.data.get(`tmgo_projects/${PID}`),view=await workView(db,PID,p,'member');
  assert.deepEqual(view.records[0].stale.map(d=>d.id),['added:f']);
  assert.equal(view.records[0].items[0].decisionText,'말로 메뉴를 주문한다','the original decision remains readable after the team edits it');
  const {sourceMarkdown}=await import('../functions/mcp-sources.mjs');
  assert.match(sourceMarkdown(p,view.records,'work:'+started.workId),/시작할 때 읽은 결정: 말로 메뉴를 주문한다/);
  assert.deepEqual(p.mapImplemented,{},'reporting the old decision does not mark the new one implemented');
  assert.equal(db.data.get(path).assignee,'owner','a handoff made while the AI worked is preserved');
  assert.deepEqual(await startWork(db,PID,'member',input),{workId:started.workId,submitted:true});
  db.data.set('tmgo_private/member',{aiDisabledProjects:[PID]});
  await assert.rejects(startWork(db,PID,'member',{decisions:['added:f'],plan:'x'}),/접근이 꺼져/);
});

test('the runner completes the declaration it started and can recover after submitting before clearing the request', async () => {
  const {startWork}=await import('../functions/mcp-work.mjs'),{submitFix}=await import('../functions/ai-jobs.mjs');
  const request='8'.repeat(24),run='7'.repeat(24),grant='a'.repeat(12),token={uid:'member',projectId:PID,grant,runner:'codex',write:true};
  const p=project();p.deckRequests={[request]:{id:request,kind:'fix',runner:'codex',recipient:grant,uid:'member',issue:{nodeId:'added:f',implement:true,text:'말로 주문한다'},run:{id:run,until:Date.now()+60000}}};
  const db=fakeDb({[`tmgo_projects/${PID}`]:p});
  await startWork(db,PID,'member',{request_id:request,decisions:['added:f'],plan:'음성 주문 구현'});
  const report={request,run,work_id:request,summary:'주문 화면 구현',branch:'tmgo/fix-testing',commits:['abcd 주문 구현'],outcomes:[{decision:'added:f',result:'as_decided'}]};
  await assert.rejects(submitFix(db,token,{...report,work_id:'6'.repeat(24)}),/work_id/);
  const result=await submitFix(db,token,report);
  assert.equal(result.workId,request);assert.equal(db.data.get(`tmgo_projects/${PID}/workRecords/${request}`).items[0].outcome,'as_decided');
  assert.deepEqual(db.data.get(`tmgo_projects/${PID}`).deckRequests,{});
  db.data.get(`tmgo_projects/${PID}`).deckRequests=p.deckRequests;
  assert.equal((await submitFix(db,token,{request,run,work_id:request})).workId,request);
  assert.equal([...db.data.keys()].filter(k=>k.includes('/workRecords/')).length,1);
});

test('general work logs do not manufacture context or call autoClaims',async()=>{
 const {submitWork}=await import('../functions/mcp-work.mjs');const db=fakeDb({[`tmgo_projects/${PID}`]:project()});let calls=0;
 for(const input of [{summary:'정리'},{summary:'작업',details:'테스트가 실패했다. 다른 OCR로 측정했다.'}])
  await assert.rejects(submitWork(db,PID,'member',input,{autoClaims:async()=>{calls++;return {};}}),/결정을 자동 생성하지/);
 assert.equal(calls,0);assert.equal([...db.data.keys()].some(k=>k.includes('/workRecords/')),false);
});

test('MCP: a connection can submit 30 times an hour', async () => {
  const token='tmgo_'+'c'.repeat(48),now=Date.now();
  const db=fakeDb({[`tmgo_projects/${PID}`]:project(),[`tmgo_mcp_tokens/${hash(token)}`]:{uid:'member',projectId:PID,write:true,submits:Array(30).fill(now-1000)}});
  let out;const res={set(){return res;},status(){return res;},json(b){out=b;return res;},send(){return res;}};
  await handleMcp({method:'POST',get:()=>`Bearer ${token}`,body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'submit_work',arguments:{summary:'x',claims:[{decision:'added:f',relation:'implements'}]}}}},res,db,{});
  assert.ok(out.result.isError);assert.match(out.result.content[0].text,/30번/);
});

test('MCP OAuth: a client registers, the person approves one project, and the tokens rotate and stop when the connection is cut', async () => {
  const {createHash}=await import('node:crypto'),{oauthAction}=await import('../functions/mcp-oauth.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()});
  const http=async(method,path,{body,query,auth}={})=>{const out={status:0,body:null,headers:{}};const res={set(k,v){out.headers[k]=v;return res;},type(){return res;},status(c){out.status=c;return res;},json(b){out.body=b;return res;},send(b){out.body=b;return res;},redirect(c,u){out.status=c;out.location=u;return res;}};
    await handleMcp({method,path,body,query,get:()=>auth?`Bearer ${auth}`:''},res,db,{});return out;};
  const meta=await http('GET','/.well-known/oauth-protected-resource/mcp');assert.equal(meta.body.authorization_servers[0],'https://team-project-must-go-on.web.app');
  assert.match((await http('POST','/mcp',{body:{jsonrpc:'2.0',id:1,method:'ping'}})).headers['WWW-Authenticate'],/resource_metadata="https:\/\/team-project-must-go-on.web.app\/.well-known\/oauth-protected-resource\/mcp"/);
  assert.equal((await http('POST','/mcp/register',{body:{redirect_uris:['javascript:alert(1)']}})).status,400);
  const redirect='http://localhost:7777/callback',reg=await http('POST','/mcp/register',{body:{client_name:'Claude Code',redirect_uris:[redirect]}});assert.equal(reg.status,201);
  const client=reg.body.client_id,verifier='v'.repeat(50),challenge=createHash('sha256').update(verifier).digest('base64url');
  assert.equal((await http('GET','/mcp/authorize',{query:{client_id:client,redirect_uri:'https://evil.test/cb',response_type:'code',code_challenge:challenge,code_challenge_method:'S256'}})).status,400,'an unregistered redirect is never followed');
  const auth=await http('GET','/mcp/authorize',{query:{client_id:client,redirect_uri:redirect,response_type:'code',code_challenge:challenge,code_challenge_method:'S256',state:'xyz',scope:'read write'}});
  const requestId=new URL(auth.location).searchParams.get('mcp_authorize');
  assert.equal((await oauthAction('mcp.request',{requestId},{db,uid:'member'})).client,'Claude Code');
  await assert.rejects(oauthAction('mcp.approve',{requestId,projectId:PID,write:true},{db,uid:'stranger'}),/팀원/);
  const auth2=await http('GET','/mcp/authorize',{query:{client_id:client,redirect_uri:redirect,response_type:'code',code_challenge:challenge,code_challenge_method:'S256',state:'xyz'}});
  const back=new URL((await oauthAction('mcp.approve',{requestId:new URL(auth2.location).searchParams.get('mcp_authorize'),projectId:PID,write:true},{db,uid:'member'})).redirect);
  assert.equal(back.searchParams.get('state'),'xyz');const code=back.searchParams.get('code');
  assert.equal((await http('POST','/mcp/token',{body:{grant_type:'authorization_code',code,code_verifier:'w'.repeat(50),client_id:client,redirect_uri:redirect}})).body.error,'invalid_grant','a wrong verifier fails and uses the code up');
  const auth3=await http('GET','/mcp/authorize',{query:{client_id:client,redirect_uri:redirect,response_type:'code',code_challenge:challenge,code_challenge_method:'S256'}});
  const code3=new URL((await oauthAction('mcp.approve',{requestId:new URL(auth3.location).searchParams.get('mcp_authorize'),projectId:PID,write:true},{db,uid:'member'})).redirect).searchParams.get('code');
  const tok=(await http('POST','/mcp/token',{body:{grant_type:'authorization_code',code:code3,code_verifier:verifier,client_id:client,redirect_uri:redirect}})).body;
  assert.equal(tok.token_type,'Bearer');assert.match((await http('POST','/mcp',{auth:tok.access_token,body:{jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'get_context',arguments:{}}}})).body.result.content[0].text,/Whisper/);
  assert.equal((await http('POST','/mcp',{auth:tok.refresh_token,body:{jsonrpc:'2.0',id:3,method:'ping'}})).status,401,'a refresh token is not an access token');
  const next=(await http('POST','/mcp/token',{body:{grant_type:'refresh_token',refresh_token:tok.refresh_token,client_id:client}})).body;assert.ok(next.access_token);
  assert.equal((await http('POST','/mcp',{auth:tok.access_token,body:{jsonrpc:'2.0',id:4,method:'ping'}})).status,401,'the replaced access token stops');
  assert.equal((await http('POST','/mcp/token',{body:{grant_type:'refresh_token',refresh_token:tok.refresh_token,client_id:client}})).body.error,'invalid_grant','a used refresh token cannot be used again');
  const grant=Object.entries(db.data.get(`tmgo_projects/${PID}`).mcpTokens).find(([,t])=>t.oauth);assert.equal(grant[1].label,'Claude Code');
  await workAction('mcp.tokens',{projectId:PID,op:'revoke',id:grant[0]},{db,uid:'member'});
  assert.equal((await http('POST','/mcp',{auth:next.access_token,body:{jsonrpc:'2.0',id:5,method:'tools/call',params:{name:'get_context',arguments:{}}}})).body.error.code,-32001,'cutting the connection stops its access token');
  // The same tool set up again registers a new client id; its approval replaces the person's grant instead of adding one.
  const connect=async()=>{const c=(await http('POST','/mcp/register',{body:{client_name:'Claude Code',redirect_uris:[redirect]}})).body.client_id;
    const a=await http('GET','/mcp/authorize',{query:{client_id:c,redirect_uri:redirect,response_type:'code',code_challenge:challenge,code_challenge_method:'S256'}});
    const code=new URL((await oauthAction('mcp.approve',{requestId:new URL(a.location).searchParams.get('mcp_authorize'),projectId:PID,write:true},{db,uid:'member'})).redirect).searchParams.get('code');
    return (await http('POST','/mcp/token',{body:{grant_type:'authorization_code',code,code_verifier:verifier,client_id:c,redirect_uri:redirect}})).body;};
  const first=await connect(),second=await connect();assert.ok(first.access_token&&second.access_token);
  assert.equal(Object.values(db.data.get(`tmgo_projects/${PID}`).mcpTokens).filter(t=>t.oauth&&t.uid==='member'&&t.label==='Claude Code').length,1,'one Claude Code connection per person');
  assert.equal((await http('POST','/mcp',{auth:first.access_token,body:{jsonrpc:'2.0',id:6,method:'ping'}})).status,401,'the replaced connection stops');
});

test('team rules come first in the context an AI reads, once, whatever it narrows to', () => {
  const p=project();p.mapNodes['added:r']={role:'rule',content:'개인정보는 서버에 저장하지 않는다',from:['added:s'],to:[],by:'owner',createdAt:1};
  const md=contextMarkdown(p);assert.ok(md.indexOf('## 팀 규칙')<md.indexOf('## 해결법'));assert.equal(md.match(/개인정보는/g).length,1);
  assert.match(contextMarkdown(p,{solution:'added:s',kinds:['기술']}),/## 팀 규칙[\s\S]*개인정보는/);
});

test('upkeep cards come from facts only, and a kept card stays away until the situation changes', async () => {
  const {upkeepCards}=await import('../functions/upkeep.mjs');const DAY=86400000,now=100*DAY;
  const p=project();p.mapNodes['added:o']={role:'feature',content:'떠 있는 기능',from:[],to:[],by:'owner',createdAt:now};
  p.mapNodes['added:s'].createdAt=now-20*DAY;p.mapImplemented={'added:f':[{at:now-5*DAY}]};
  p.mapLog=[{type:'node.edit',at:now-2*DAY,before:{id:'added:f',content:'예전'},after:{id:'added:f',content:'말로 메뉴를 주문한다'}}];
  p.mapRebuttals={rb1:{nodeId:'added:t',question:'느리지 않나?',outcome:'discuss',createdAt:now-8*DAY}};
  const records=[{id:'w',createdAt:now-4*DAY,items:[{type:'claim',decision:'added:t',relation:'changes',text:'x',status:'open'}]}];
  p.mapNodes['added:v']={role:'verification',content:'실증으로 확인한다',from:[],to:[],by:'owner',createdAt:now};
  for(const id of ['added:s','added:f','added:t','added:x'])p.mapNodes[id].meetingId='m';p.mapNodes['added:v'].meetingId='m';
  const cards=upkeepCards(p,{records,now});
  assert.deepEqual(cards.map(c=>c.kind+'>'+c.nodeId).sort(),['changed>added:f','orphan>added:o','proposal>added:t','rebuttal>added:t','stale>added:s','unsourced>added:o']);
  p.resourceUses={u:{nodeId:'added:o',sourceId:'s1',state:'attached'}};assert.ok(!upkeepCards(p,{records,now}).some(c=>c.kind==='unsourced'),'a material attached is a source');delete p.resourceUses;
  p.upkeepKept={[cards.find(c=>c.kind==='orphan').key]:{at:now}};assert.ok(!upkeepCards(p,{records,now}).some(c=>c.kind==='orphan'),'kept');
  p.mapLog.push({type:'node.edit',at:now-DAY,before:{id:'added:f',content:'말로 메뉴를 주문한다'},after:{id:'added:f',content:'또 바뀜'}});
  p.upkeepKept[cards.find(c=>c.kind==='changed').key]={at:now};assert.ok(upkeepCards(p,{records,now}).some(c=>c.kind==='changed'),'a newer change brings the card back');
});

test('the permanent log keeps map-log entries past the 300 kept on the project, and explain reads them', async () => {
  const {newLogEntries}=await import('../functions/log-archive.mjs');
  assert.deepEqual(newLogEntries({mapLog:[{id:'a'}]},{mapLog:[{id:'a'},{id:'b'}]}).map(e=>e.id),['b']);
  assert.deepEqual(newLogEntries({mapLog:Array.from({length:300},(_,i)=>({id:'o'+i}))},{mapLog:[...Array.from({length:299},(_,i)=>({id:'o'+(i+1)})),{id:'n'}]}).map(e=>e.id),['n'],'the entry pushed out is not new');
  const p=project(),old={id:'old',at:1,type:'node.edit',before:{id:'added:t',content:'예전 기술'},after:{id:'added:t',content:'Whisper로 받아쓴다'}};
  assert.equal(explainDecision(p,'added:t',{archived:[old]}).changes[0].before,'예전 기술');
});

test('retired GitHub endpoints cannot create connections or change existing context',async()=>{
 const {handleWorkspace}=await import('../functions/workspace.mjs');
 const key=`tmgo_projects/${PID}`,pr={...project(),github:{connectedAt:1},mapImplemented:{'added:t':[{summary:'기존 기록',merged:true,url:'https://github.com/o/r/pull/7'}]}};
 const db=fakeDb({[key]:pr,[`tmgo_github/${PID}`]:{secret:'old-secret'}}),before=structuredClone([...db.data]);
 for(const uid of ['owner','member'])await assert.rejects(handleWorkspace({auth:{uid},data:{expectedUid:uid,action:'github.hook',input:{projectId:PID,op:'create'}}},db),/지원하지 않는 요청/);
 for(const method of ['GET','POST']){
  const out={},res={set(){return res;},status(c){out.status=c;return res;},json(v){out.body=v;return res;},send(){return res;}};
  await handleMcp({method,path:'/mcp/github',query:{p:PID},body:{action:'closed',pull_request:{merged:true,body:'결정: [added:f]'}}},res,db);
  assert.equal(out.status,410);assert.match(out.body.error,/종료/);
 }
 assert.deepEqual([...db.data],before,'old deliveries cannot alter judgments, history or credentials');
 const {workView}=await import('../functions/mcp-work.mjs');assert.equal(Object.hasOwn(await workView(db,PID,pr,'owner'),'github'),false);
});

test('a topic is handed from one AI to the next, and only a result whose basis changed is flagged again', async () => {
  const {topicList,topicMarkdown,version,staleBasis}=await import('../functions/mcp-topic.mjs');
  const {submitWork,workView}=await import('../functions/mcp-work.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()});let p=db.data.get(`tmgo_projects/${PID}`);
  const topic=topicList(p).find(c=>c.target==='added:s');assert.ok(topic,'the 해결법 has a topic of its own');
  const md=topicMarkdown(p,topic.id,[]);assert.match(md,new RegExp(`\\[added:t\\] \\(v:${version('Whisper로 받아쓴다')}\\)`));assert.match(md,/submit_work에 topic/);
  // First AI: checks something on the topic and says which decision it worked from.
  await submitWork(db,PID,'member',{summary:'받아쓰기 속도 확인',agent:'Claude Code',details:'Whisper small로 3초 안에 받아쓴다.',topic:topic.id,based_on:[{decision:'added:t',version:version('Whisper로 받아쓴다')}],claims:[{decision:'added:t',relation:'implements'}]});
  await assert.rejects(submitWork(db,PID,'member',{summary:'x',topic:'no-such-topic',claims:[{decision:'added:t',relation:'implements'}]}),/topic/);
  await assert.rejects(submitWork(db,PID,'member',{summary:'x',based_on:[{decision:'added:t',version:'zz'}],claims:[{decision:'added:t',relation:'implements'}]}),/based_on/);
  // Second AI: reads the same topic and sees the first result, still current.
  let records=(await workView(db,PID,db.data.get(`tmgo_projects/${PID}`),'member')).records;
  assert.match(topicMarkdown(db.data.get(`tmgo_projects/${PID}`),topic.id,records),/받아쓰기 속도 확인/);assert.equal(records[0].stale.length,0);assert.equal(records[0].topicTitle,topic.title);
  // An unrelated decision changes: nothing is flagged.
  p=db.data.get(`tmgo_projects/${PID}`);p.mapEdits={'added:f':{content:'말로 메뉴와 수량을 주문한다'}};
  assert.equal(staleBasis(records[0],p).length,0);
  // The decision it was based on changes: that result is flagged, and the next AI is told.
  p.mapEdits['added:t']={content:'Google STT로 받아쓴다'};
  records=(await workView(db,PID,p,'member')).records;assert.deepEqual(records[0].stale.map(s=>s.id),['added:t']);
  assert.match(topicMarkdown(p,topic.id,records),/⚠ 기준이 바뀜: \[added:t\] 지금 "Google STT로 받아쓴다"/);
  const {upkeepCards}=await import('../functions/upkeep.mjs');assert.ok(upkeepCards(p,{records}).some(c=>c.kind==='basis'&&c.nodeId==='added:t'));
});

test('MCP: list_topics and get_topic answer through the endpoint, and submit_work keeps topic and based_on', async () => {
  const {version}=await import('../functions/mcp-topic.mjs');
  const token='tmgo_'+'d'.repeat(48),db=fakeDb({[`tmgo_projects/${PID}`]:project(),[`tmgo_mcp_tokens/${hash(token)}`]:{uid:'member',projectId:PID,write:true}});
  const call=async(name,args={})=>{let out;const res={set(){return res;},status(){return res;},json(b){out=b;return res;},send(){return res;}};await handleMcp({method:'POST',get:()=>`Bearer ${token}`,body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}},res,db,{});return out.result;};
  const list=JSON.parse((await call('list_topics')).content[0].text),topic=list.find(c=>c.target==='added:s');assert.ok(topic);
  assert.match((await call('get_topic',{topic:topic.id})).content[0].text,/## 이 안건의 결정/);assert.ok((await call('get_topic',{topic:'nope'})).isError);
  const sub=await call('submit_work',{confirmation:'이 기준대로 확인했습니다',summary:'확인',topic:topic.id,based_on:[{decision:'added:t',version:version('Whisper로 받아쓴다')}],claims:[{decision:'added:t',relation:'implements'}]});assert.ok(!sub.isError,sub.content[0].text);
  const rec=[...db.data.entries()].find(([k])=>k.includes('/workRecords/'))[1];assert.equal(rec.topic,topic.id);assert.deepEqual(rec.basis,{'added:t':version('Whisper로 받아쓴다')});
  assert.match((await call('get_topic',{topic:topic.id})).content[0].text,/## 이 안건에서 돌아온 결과[\s\S]*확인/);
});

test('a connection records its last use at most hourly, and the whole team sees every connection without its secret',async()=>{
  const {workView}=await import('../functions/mcp-work.mjs');
  const token='tmgo_'+'d'.repeat(48),p={...project(),mcpTokens:{k1:{uid:'member',label:'준호 Codex',write:true,createdAt:1,hash:hash(token)},k2:{uid:'owner',label:'민지 Claude',write:false,createdAt:2,hash:'x'}}};
  const db=fakeDb({[`tmgo_projects/${PID}`]:p,[`tmgo_mcp_tokens/${hash(token)}`]:{uid:'member',projectId:PID,write:true}});
  const send=async()=>{const res={set(){return res;},status(){return res;},json(){return res;},send(){return res;}};await handleMcp({method:'POST',get:()=>`Bearer ${token}`,body:{jsonrpc:'2.0',id:1,method:'ping'}},res,db,{});await new Promise(r=>setTimeout(r,5));};
  await send();const used=db.data.get(`tmgo_projects/${PID}`).mcpTokens.k1.lastUsedAt;assert.ok(used,'the first call records the last use');
  await send();assert.equal(db.data.get(`tmgo_projects/${PID}`).mcpTokens.k1.lastUsedAt,used,'a second call within the hour writes nothing');
  const view=await workView(db,PID,db.data.get(`tmgo_projects/${PID}`),'owner');
  assert.deepEqual(view.tokens.map(t=>t.id),['k2'],'own connections stay as they were');
  assert.deepEqual(view.team.map(t=>[t.id,t.uid,!!t.lastUsedAt]),[['k1','member',true],['k2','owner',false]],'recently used first');
  assert.ok(view.team.every(t=>!('hash' in t)),'no secret leaves the server');
});

test('a person\'s own AI connection reads whichever project they opened last, and shows in that project once used', async () => {
  const {createHash}=await import('node:crypto'),{oauthAction}=await import('../functions/mcp-oauth.mjs'),{workView}=await import('../functions/mcp-work.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()});
  const http=async(method,path,{body,query,auth}={})=>{const out={status:0,body:null,headers:{}};const res={set(k,v){out.headers[k]=v;return res;},type(){return res;},status(c){out.status=c;return res;},json(b){out.body=b;return res;},send(b){out.body=b;return res;},redirect(c,u){out.status=c;out.location=u;return res;}};
    await handleMcp({method,path,body,query,get:()=>auth?`Bearer ${auth}`:''},res,db,{});return out;};
  const redirect='https://antigravity.google/oauth-callback',client=(await http('POST','/mcp/register',{body:{client_name:'Antigravity',redirect_uris:[redirect]}})).body.client_id;
  const verifier='v'.repeat(50),challenge=createHash('sha256').update(verifier).digest('base64url');
  const auth=await http('GET','/mcp/authorize',{query:{client_id:client,redirect_uri:redirect,response_type:'code',code_challenge:challenge,code_challenge_method:'S256'}});
  assert.equal((await oauthAction('mcp.request',{requestId:new URL(auth.location).searchParams.get('mcp_authorize')},{db,uid:'member'})).client,'Antigravity');
  const code=new URL((await oauthAction('mcp.approve',{requestId:new URL(auth.location).searchParams.get('mcp_authorize'),projectId:'follow',write:true},{db,uid:'member'})).redirect).searchParams.get('code');
  const tok=(await http('POST','/mcp/token',{body:{grant_type:'authorization_code',code,code_verifier:verifier,client_id:client,redirect_uri:redirect}})).body;
  assert.equal(tok.token_type,'Bearer');assert.ok(db.data.get('tmgo_private/member').mcpTokens,'the connection is the person\'s own');assert.ok(!Object.keys(db.data.get(`tmgo_projects/${PID}`).mcpTokens||{}).length,'no project holds it yet');
  const ask=()=>http('POST','/mcp',{auth:tok.access_token,body:{jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'get_context',arguments:{}}}});
  assert.match((await ask()).body.error.message,/프로젝트를 하나 열면/,'before any project is opened it says what to do');
  await db.doc('tmgo_private/member').set({activeProject:PID},{merge:true});
  assert.match((await ask()).body.result.content[0].text,/Whisper/,'after opening a project it reads that project');
  await new Promise(r=>setTimeout(r,5));
  const entry=Object.entries(db.data.get(`tmgo_projects/${PID}`).mcpTokens||{}).find(([k])=>k.startsWith('u:'));assert.ok(entry&&entry[1].follow&&entry[1].uid==='member'&&entry[1].lastUsedAt,'once used it shows in that project');
  const view=await workView(db,PID,db.data.get(`tmgo_projects/${PID}`),'member',db.data.get('tmgo_private/member'));assert.equal(view.me,true);assert.equal(view.team.filter(t=>t.follow).length,1,'listed once');
  const next=(await http('POST','/mcp/token',{body:{grant_type:'refresh_token',refresh_token:tok.refresh_token,client_id:client}})).body;assert.ok(next.access_token,'it refreshes without a project');
});

test('an AI can attach an image and a table and ask the team to pick an option; picking makes the node and attaches the material',async()=>{
  const {submitWork,workAction}=await import('../functions/mcp-work.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()}),saved=[];
  const bucket={file:path=>({save:async(buf,o)=>{saved.push([path,buf.length,o.contentType]);}})};
  const png=Buffer.from('89504e470d0a1a0a','hex').toString('base64');
  await assert.rejects(submitWork(db,PID,'member',{summary:'x',choices:[{question:'고를 것',kind:'규칙',options:['하나']}]},{bucket}),/options/,'a choice needs two options or more');
  await assert.rejects(submitWork(db,PID,'member',{summary:'x',new_judgments:[{kind:'규칙',text:'t',attachments:[{kind:'table',markdown:'no table'}]}]},{bucket}),/Markdown 표/);
  const r=await submitWork(db,PID,'member',{summary:'운영 시간 조사',choices:[{question:'주문 받는 시간을 언제로 할까요?',kind:'규칙',solution:'added:s',options:['11:30~13:30','11:00~14:00'],reason:'학생식당 운영 시간과 겹치는 범위',
    attachments:[{kind:'image',title:'시간대별 주문 수',type:'image/png',data:png},{kind:'table',title:'요약',markdown:'| 시간 | 주문 |\n|---|---|\n| 12시 | 40 |'}]}]},{bucket});
  assert.equal(saved.length,1);assert.match(saved[0][0],new RegExp(`^projects/${PID}/files/ai-member/${r.workId}-[a-f0-9]{12}-c0-0\\.png$`));assert.equal(saved[0][2],'image/png');
  const it=r.items[0];assert.equal(it.type,'choice');assert.deepEqual(it.options,['11:30~13:30','11:00~14:00']);assert.equal(it.reason,'학생식당 운영 시간과 겹치는 범위');assert.deepEqual(it.material.blocks.map(b=>b.kind),['image','text']);
  for(const [i,it] of db.data.get(`tmgo_projects/${PID}/workRecords/${r.workId}`).items.entries())if(it.forwarded===false)await workAction('work.forward',{projectId:PID,workId:r.workId,index:i},{db,uid:'member'});
  await assert.rejects(workAction('work.decide',{projectId:PID,workId:r.workId,index:0,choice:'adopt'},{db,uid:'owner'}),/답을 하나/,'adopting a choice needs a picked option');
  await workAction('work.decide',{projectId:PID,workId:r.workId,index:0,choice:'adopt',option:1},{db,uid:'owner'});
  const p=db.data.get(`tmgo_projects/${PID}`),rule=Object.entries(p.mapNodes).find(([,n])=>/^11:00~14:00\n\n주문 받는 시간을 언제로 할까요\?$/.test(n.content));
  assert.ok(rule&&rule[1].role==='rule'&&rule[1].from[0]==='added:s','the picked answer leads the team\'s rule under the 해결법, with the question it answers below');
  const ev=Object.values(p.mapNodes).find(n=>n.role==='evidence'&&n.to[0]===rule[0]);assert.ok(ev,'the attachments hang on it as 관련 자료');assert.equal(ev.material.blocks[0].file.path,saved[0][0]);
});

test('the setup files carry the version the server announces, so connected AIs know when to update them',async()=>{
  const {SETUP_VERSION}=await import('../functions/mcp.mjs'),{readFile}=await import('node:fs/promises');
  const skill=await readFile(new URL('../public/tmgo-skill.md',import.meta.url),'utf8'),agents=await readFile(new URL('../public/tmgo-agents.md',import.meta.url),'utf8');
  assert.match(skill,new RegExp(`<!-- tmgo-setup ${SETUP_VERSION} -->`));assert.match(agents,new RegExp(`<!-- tmgo:start ${SETUP_VERSION} -->`));
  assert.match(skill,/choices/);assert.match(skill,/attachments/);
  const db=fakeDb({[`tmgo_projects/${PID}`]:project(),[`tmgo_mcp_tokens/${hash('tmgo_'+'e'.repeat(48))}`]:{uid:'member',projectId:PID,write:true}});
  let out;const res={set(){return res;},status(){return res;},json(b){out=b;return res;},send(){return res;}};
  await handleMcp({method:'POST',get:()=>'Bearer tmgo_'+'e'.repeat(48),body:{jsonrpc:'2.0',id:1,method:'initialize',params:{}}},res,db,{});
  assert.match(out.result.instructions,new RegExp(`설정 버전: ${SETUP_VERSION}`));
});

test('the team can adopt a proposal after rewording it, and the record keeps the AI text beside the adopted one',async()=>{
  const {submitWork,workAction}=await import('../functions/mcp-work.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()});
  const r=await submitWork(db,PID,'member',{summary:'준비',new_judgments:[{kind:'규칙',solution:'added:s',text:'주문은 11시에 연다'}],choices:[{question:'몇 분 단위?',kind:'규칙',options:['5분','10분']}]});
  for(const [i,it] of db.data.get(`tmgo_projects/${PID}/workRecords/${r.workId}`).items.entries())if(it.forwarded===false)await workAction('work.forward',{projectId:PID,workId:r.workId,index:i},{db,uid:'member'});
  await assert.rejects(workAction('work.decide',{projectId:PID,workId:r.workId,index:0,choice:'adopt',text:' '},{db,uid:'owner'}),/고친 내용/);
  await workAction('work.decide',{projectId:PID,workId:r.workId,index:0,choice:'adopt',text:'주문은 11시 30분에 연다'},{db,uid:'owner'});
  await workAction('work.decide',{projectId:PID,workId:r.workId,index:1,choice:'adopt',text:'15분 단위'},{db,uid:'owner'});
  const nodes=Object.values(db.data.get(`tmgo_projects/${PID}`).mapNodes).map(n=>n.content);
  assert.ok(nodes.includes('주문은 11시 30분에 연다')&&!nodes.includes('주문은 11시에 연다'),'the team\'s wording goes on the map');assert.ok(nodes.includes('15분 단위\n\n몇 분 단위?'),'a choice can be answered in the team\'s own words, the question kept below');
  const rec=db.data.get(`tmgo_projects/${PID}/workRecords/${r.workId}`)||[...db.data].find(([k])=>k.endsWith(r.workId))?.[1];
  assert.equal(rec.items[0].text,'주문은 11시에 연다');assert.equal(rec.items[0].adoptedText,'주문은 11시 30분에 연다');
});

test('the review guide gives an AI the professor-feedback themes, and audience questions may name one',async()=>{
  const {reviewGuideMarkdown,REVIEW_THEMES}=await import('../functions/review-guide.mjs'),{workItems}=await import('../functions/mcp-work.mjs');
  const md=reviewGuideMarkdown();assert.equal(REVIEW_THEMES.length,10);for(const t of REVIEW_THEMES)assert.ok(md.includes(`\`${t.id}\``));assert.match(md,/공식 평가 기준이 아니다/);
  assert.equal(workItems({audience_questions:[{question:'무엇이 다른가?',theme:'difference'}]},[])[0].theme,'difference');
  assert.throws(()=>workItems({audience_questions:[{question:'q',theme:'nope'}]},[]),/theme/);
});

test('an AI sends the deck it made: the file and slide previews go to project storage and the project keeps the 10 latest',async()=>{
  const {submitDeck}=await import('../functions/decks.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()}),saved=[],bucket={file:path=>({save:async(b,o)=>{saved.push([path,o.contentType]);}})};
  const pptx='application/vnd.openxmlformats-officedocument.presentationml.presentation',data=Buffer.from('PK fake').toString('base64'),png=Buffer.from('89504e47','hex').toString('base64');
  await assert.rejects(submitDeck(db,PID,'member',{title:'중간발표',type:'text/plain',data},{bucket}),/파일/);
  await assert.rejects(submitDeck(db,PID,'stranger',{title:'중간발표',type:pptx,data},{bucket}));
  const r=await submitDeck(db,PID,'member',{title:'중간발표',type:pptx,data,slides:[png,png],agent:'Claude Code'},{bucket});
  assert.equal(r.previews,2);assert.deepEqual(saved.map(s=>s[1]),[pptx,'image/png','image/png']);assert.match(saved[0][0],new RegExp(`^projects/${PID}/files/ai-member/deck-${r.deckId}\\.pptx$`));
  const deck=db.data.get(`tmgo_projects/${PID}`).decks[r.deckId];assert.equal(deck.title,'중간발표');assert.equal(deck.file.type,pptx);assert.equal(deck.previews.length,2);
});

test('Canva: each person connects with PKCE, and an archived deck is imported and its edit link belongs to the importing account',async()=>{
  const {handleCanva,handleCanvaCallback}=await import('../functions/canva.mjs'),{createHash}=await import('node:crypto');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project(),[`tmgo_projects/${PID}/deckResults/1111111111111111`]:{title:'중간발표',file:{path:'p.pptx',type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}}});
  const credentials={clientId:'cid',clientSecret:'sec'},redirectUri='https://example.test/canvaOAuth',calls=[];
  const fetcher=async(url,o={})=>{calls.push([url,o]);
    if(url.endsWith('/oauth/token'))return {ok:true,json:async()=>({access_token:'at',refresh_token:'rt',expires_in:3600})};
    if(url.endsWith('/imports')&&o.method==='POST')return {ok:true,status:200,json:async()=>({job:{id:'j1',status:'in_progress'}})};
    if(url.endsWith('/imports/j1'))return {ok:true,status:200,json:async()=>({job:{id:'j1',status:'success',result:{designs:[{id:'D1',urls:{edit_url:'https://www.canva.com/design/D1/edit'}}]}}})};
    return {ok:false,status:500};};
  const call=(uid,action,input={})=>handleCanva({auth:{uid},data:{action,input}},db,{credentials,redirectUri,bucket:{file:()=>({download:async()=>[Buffer.from('PK')]})},fetcher,wait:async()=>{}});
  assert.deepEqual(await handleCanva({auth:{uid:'member'},data:{action:'canva.status',input:{}}},db,{}),{configured:false,connected:false});
  const {url}=await call('member','canva.start',{back:`?workspace=${PID}&tab=materials`}),u=new URL(url),state=u.searchParams.get('state');
  assert.equal(u.origin+u.pathname,'https://www.canva.com/api/oauth/authorize');assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.match(u.searchParams.get('scope'),/design:content:write/);
  const saved=db.data.get(`tmgo_oauth/${state}`);assert.equal(u.searchParams.get('code_challenge'),createHash('sha256').update(saved.verifier).digest('base64url'));
  const back=await handleCanvaCallback({state,code:'c1'},db,{credentials,redirectUri,appOrigin:'https://app.test',fetcher});
  assert.equal(back,`https://app.test/?workspace=${PID}&tab=materials&canva=connected`);assert.match(calls.at(-1)[1].body,/code_verifier=/);assert.match(calls.at(-1)[1].headers.authorization,/^Basic /);
  assert.equal(db.data.get('tmgo_private/member').canva.accessToken,'at');
  await assert.rejects(call('stranger','canva.import',{projectId:PID,deckId:'1111111111111111'}));
  const out=await call('member','canva.import',{projectId:PID,deckId:'1111111111111111'});assert.equal(out.url,'https://www.canva.com/design/D1/edit');
  const meta=JSON.parse(calls.find(c=>c[0].endsWith('/imports')&&c[1].method==='POST')[1].headers['import-metadata']);assert.equal(Buffer.from(meta.title_base64,'base64').toString(),'중간발표');
  assert.equal(db.data.get('tmgo_private/member/canvaImports/1111111111111111').url,'https://www.canva.com/design/D1/edit');
  const count=calls.length;assert.deepEqual(await call('member','canva.import',{projectId:PID,deckId:'1111111111111111'}),out);assert.equal(calls.length,count);
  assert.equal(db.data.get('tmgo_private/owner/canvaImports/1111111111111111'),undefined);
});

test('an AI lists and reads the raw sources (meeting documents, AI work, materials) without the retired map check',async()=>{
  const {sourceList,sourceMarkdown}=await import('../functions/mcp-sources.mjs');
  const p={...project(),openingMeetings:{m1:{id:'m1',question:'문제정의 회의',completedAt:Date.UTC(2026,10,20),document:'### 문제정의\n- 정한 것: 학식 줄'},m2:{id:'m2',completedAt:1}}};
  const records=[{id:'w'.repeat(24),summary:'구현',details:'음성 주문을 붙였다',createdAt:2,agent:'Codex',items:[{type:'new',kind:'feature',text:'말로 주문',status:'adopted',adoptedText:'말로 메뉴 주문'}],artifacts:[{url:'https://example.test/pr/1'}]}];
  const list=sourceList(p,records);assert.deepEqual(list.filter(x=>x.kind!=='팀 자료').map(x=>x.id),['meeting:m1','work:'+'w'.repeat(24)],'a meeting without a document is not a source');
  assert.match(sourceMarkdown(p,records,'meeting:m1'),/# 회의 문서: 문제정의 회의[^]*2026-11-20[^]*정한 것: 학식 줄/);
  assert.match(sourceMarkdown(p,records,'work:'+'w'.repeat(24)),/음성 주문을 붙였다[^]*새 feature: 말로 주문 → adopted \(채택한 글: 말로 메뉴 주문\)[^]*pr\/1/);
  assert.equal(sourceMarkdown(p,records,'meeting:nope'),null);
  const {submitWork}=await import('../functions/mcp-work.mjs');
  await assert.rejects(submitWork(fakeDb({[`tmgo_projects/${PID}`]:p}),PID,'member',{summary:'맵 점검',details:'old cached skill'}),/지원이 종료/);
  const token='tmgo_'+'f'.repeat(48),db=fakeDb({[`tmgo_projects/${PID}`]:p,[`tmgo_mcp_tokens/${hash(token)}`]:{uid:'member',projectId:PID,write:false}});
  let out;const res={set(){return res;},status(){return res;},json(b){out=b;return res;},send(){return res;}};
  const tool=async(name,args={})=>{await handleMcp({method:'POST',get:()=>`Bearer ${token}`,body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}},res,db,{});return out;};
  assert.match((await tool('list_sources',{kind:'회의 문서'})).result.content[0].text,/meeting:m1/);
  assert.match((await tool('read_source',{id:'meeting:m1'})).result.content[0].text,/학식 줄/,'a read-only connection can read sources');
  {const r=(await tool('read_source',{id:'meeting:x'})).result;assert.equal(r.isError,true);assert.match(r.content[0].text,/list_sources/);}
  assert.equal((await tool('check_map')).error.code,-32602);
  await handleMcp({method:'POST',get:()=>`Bearer ${token}`,body:{jsonrpc:'2.0',id:2,method:'tools/list',params:{}}},res,db,{});
  assert.ok(!out.result.tools.some(t=>t.name==='check_map'));
});

test('준비할 안건: a member marks a topic and prepares it by hand (text or an own file); the meeting reads it as a work record on the topic', async () => {
  const {topics}=await import('../functions/mcp-topic.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()}),topicId=topics(project())[0].id,act=(a,input,uid='member')=>workAction(a,{projectId:PID,topicId,...input},{db,uid});
  assert.deepEqual(Object.keys((await act('topics.mark',{on:true})).prepTopics),[topicId]);
  await assert.rejects(act('topics.mark',{topicId:'nope',on:true}),/안건/);await assert.rejects(act('topics.mark',{on:true},'stranger'),/팀원/);
  await assert.rejects(act('topics.prepare',{text:'  '}),/적거나/);
  await assert.rejects(act('topics.prepare',{file:{path:`projects/${PID}/files/owner/a.pdf`,name:'a.pdf',size:10,type:'application/pdf'}}),/파일/,'only one\'s own upload');
  await act('topics.prepare',{text:'# 비교표\n| A | B |',file:{path:`projects/${PID}/files/member/x-a.pdf`,name:'a.pdf',size:10,type:'application/pdf'}});
  const rec=[...db.data.entries()].find(([k])=>k.includes('/workRecords/'))[1];
  assert.equal(rec.human,true);assert.equal(rec.topic,topicId);assert.equal(rec.summary,'비교표');assert.equal(rec.files[0].name,'a.pdf');assert.deepEqual(rec.items,[]);
  assert.deepEqual((await act('topics.mark',{on:false})).prepTopics,{});
});

test('a chosen answer the AI did not tie to a 해결법 goes under the 해결법 of the decision its work dealt with, question kept', async () => {
  const {submitWork}=await import('../functions/mcp-work.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()});
  const r=await submitWork(db,PID,'member',{summary:'주문 화면',claims:[{decision:'added:f',relation:'implements'}],choices:[{question:'받을 시간 범위는?',kind:'규칙',solution:null,options:['11:30~13:30','12:00~13:00']}]});
  const items=db.data.get(`tmgo_projects/${PID}/workRecords/${r.workId}`).items,index=items.findIndex(x=>x.type==='choice');
  for(const [i,it] of db.data.get(`tmgo_projects/${PID}/workRecords/${r.workId}`).items.entries())if(it.forwarded===false)await workAction('work.forward',{projectId:PID,workId:r.workId,index:i},{db,uid:'member'});
  await workAction('work.decide',{projectId:PID,workId:r.workId,index,choice:'adopt',option:0},{db,uid:'owner'});
  const node=Object.values(db.data.get(`tmgo_projects/${PID}`).mapNodes).find(n=>n.content==='11:30~13:30\n\n받을 시간 범위는?');
  assert.ok(node,'the node keeps the question');assert.deepEqual(node.from,['added:s'],'and hangs under the 해결법 of [added:f]');
});

test('자료실: a 관련 자료 added on the map is listed as used by the node it supports, not by its own card', async () => {
  const {graphResources}=await import('../functions/preparation-graph.mjs');
  const material={text:'직접 재 본 줄',blocks:[]};
  const graph={nodes:[{id:'added:v',role:'verification',label:'확인 방법',content:'현장 측정'},{id:'added:e',role:'evidence',label:'자료',content:'직접 재 본 줄',material}],edges:[{from:'added:e',to:'added:v'}]};
  assert.deepEqual(graphResources(graph)[0].uses.map(u=>u.nodeId),['added:v']);
});

test('the context carries why: reason nodes, the reason a meeting wrote, and attached materials sit under their decision',()=>{
  const p={...project(),mapNodes:{...project().mapNodes,'added:i':{role:'importance',content:'줄이 길어 손님이 떠난다',from:[],to:[],by:'owner',createdAt:1},'added:p':{role:'problem',content:'키오스크 주문이 오래 걸린다',from:['added:i'],to:[],by:'owner',createdAt:1}},
    resources:{s1:{revision:1,material:{text:'대기 시간 조사',blocks:[{url:'https://example.com/r',name:'보고서'}]}},s2:{revision:1,material:{text:'소음 매장 인식률 낮음',blocks:[],category:{kind:'limitation'}}}},
    resourceUses:{u:{nodeId:'added:p',sourceId:'s1',state:'attached',usage:'평균 대기 4분'},v:{nodeId:'added:t',sourceId:'s2',state:'attached'}}};
  const md=contextMarkdown(p);
  assert.match(md,/- \[added:p\] 키오스크 주문이 오래 걸린다\n  - 해결이 필요한 이유 \[added:i\]: 줄이 길어 손님이 떠난다\n  - 근거: 평균 대기 4분 \(https:\/\/example.com\/r\)/);
  assert.match(md,/- \[added:t\] Whisper로 받아쓴다\n  - 반박 자료: 소음 매장 인식률 낮음/);
  assert.equal(md.match(/\[added:i\]/g).length,1,'a reason is shown once, under what it backs');
  assert.deepEqual(decisions(p).find(d=>d.id==='added:p').reasons,['added:i']);
});

test('the context lists what the team dropped or kept as an alternative, apart from the decisions',()=>{
  const md=contextMarkdown(project());
  assert.match(md,/## 버리거나 대안으로 둔 것[^\n]*\n- \[added:x\] \(기능, 뺌\) 진동 알림/);
  assert.doesNotMatch(md.split('## 버리거나')[0],/진동 알림/,'a dropped option is not shown as a decision');
  assert.equal(contextMarkdown(project(),{solution:'added:s'}).includes('버리거나'),false,'narrowed to one 해결법, the list stays out');
});

test('validity review moves only the selected judgment between confirmed, pending and excluded context',()=>{
 const p=project(),id='added:problem';
 p.mapNodes[id]={role:'problem',content:'주문 대기 시간이 길다',from:[],to:[],by:'owner'};
 assert.ok(decisions(p).some(d=>d.id===id));
 p.mapJudgments={[id]:{status:'pending'}};
 assert.ok(!decisions(p).some(d=>d.id===id));
 assert.match(contextMarkdown(p),/## 검토할 결정[^\n]*\n- \[added:problem\][^\n]*주문 대기 시간이 길다/);
 p.mapJudgments[id].status='excluded';
 assert.ok(!decisions(p).some(d=>d.id===id));
 assert.match(contextMarkdown(p),/## 버리거나[^\n]*\n[^]*\[added:problem\][^\n]*주문 대기 시간이 길다/);
 assert.ok(decisions(p).some(d=>d.id==='added:f'));
 p.mapJudgments[id].status='confirmed';
 assert.ok(decisions(p).some(d=>d.id===id));
});

test('a team rule is not a validity judgment, so a review status never takes it out of 팀 규칙',()=>{
 const p=project(),id='added:rule';
 p.mapNodes[id]={role:'rule',content:'PR마다 결정 id를 적는다',from:[],to:[],by:'owner'};
 p.mapJudgments={[id]:{status:'excluded'}};
 assert.equal(isValidityJudgment({role:'rule',content:'x'}),false);
 assert.match(contextMarkdown(p),/## 팀 규칙[^\n]*\n[^#]*PR마다 결정 id를 적는다/);
});

test('구현 끝: only the worker (or the owner) marks a work finished; a discussion opens only for 개발 중 이슈; a recorded item is theirs to place', async () => {
  const {submitWork}=await import('../functions/mcp-work.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()});
  const r=await submitWork(db,PID,'member',{confirmation:'음성 주문 화면은 이렇게 합니다',summary:'음성 주문 화면',claims:[{decision:'added:f',relation:'implements'}],new_judgments:[{kind:'기능',solution:'added:s',text:'주문을 다시 말하면 고친다'}]});
  // 한 사람 동의 (2026-11-25): the new 기능 the person's AI sent is on the map at once, under what the work implemented, marked
  // as this person's only.
  assert.deepEqual(r.items.map(i=>i.status),['applied','adopted']);assert.ok(r.items[1].personal);
  let p=db.data.get(`tmgo_projects/${PID}`);const placed=p.mapNodes[r.items[1].adoptedNode];
  assert.ok(placed.content==='주문을 다시 말하면 고친다'&&placed.role==='feature'&&placed.from[0]==='added:f'&&placed.personal&&placed.by==='member','a record goes under what its work implemented');
  assert.match(contextMarkdown(p),/주문을 다시 말하면 고친다 \(한 사람만 동의, 팀 동의 전\)/,'an agent reads it as one person\'s');
  // A record from before stays the worker's to place.
  const legacy='a'.repeat(24);db.data.set(`tmgo_projects/${PID}/workRecords/${legacy}`,{by:'member',summary:'예전 기록',createdAt:1,items:[{type:'claim',decision:'added:f',relation:'implements',status:'applied'},{type:'new',kind:'feature',solution:'added:s',text:'예전에 정한 기능',status:'recorded'}]});
  await assert.rejects(workAction('work.decide',{projectId:PID,workId:legacy,index:1,choice:'adopt'},{db,uid:'other'}),/팀원/);
  db.data.set(`tmgo_projects/${PID}`,{...db.data.get(`tmgo_projects/${PID}`),memberIds:['owner','member','other']});
  await assert.rejects(workAction('work.decide',{projectId:PID,workId:legacy,index:1,choice:'adopt'},{db,uid:'other'}),/담당자/,'another member does not place someone else\'s record');
  await assert.rejects(workAction('work.decide',{projectId:PID,workId:legacy,index:1,choice:'discuss'},{db,uid:'member'}),/담당자/,'a record is not sent to the team');
  await workAction('work.decide',{projectId:PID,workId:legacy,index:1,choice:'adopt'},{db,uid:'member'});
  p=db.data.get(`tmgo_projects/${PID}`);assert.ok(Object.values(p.mapNodes).some(n=>n.content==='예전에 정한 기능'&&!n.personal),'placing it by hand is not marked');
  const done=on=>workAction('work.done',{projectId:PID,workId:r.workId,done:on},{db,uid:'member'});
  await assert.rejects(workAction('work.done',{projectId:PID,workId:r.workId,done:true},{db,uid:'other'}),/담당자/);
  const out=await done(true);p=db.data.get(`tmgo_projects/${PID}`);
  assert.equal(db.data.get(`tmgo_projects/${PID}/workRecords/${r.workId}`).done.by,'member');assert.ok(p.mapLog.some(e=>e.type==='work.done'));
  assert.equal(out.issue,null,'no 개발 중 이슈, no follow-up: the mark alone');assert.equal(p.mapRebuttals,undefined);
  await done(false);assert.equal(db.data.get(`tmgo_projects/${PID}/workRecords/${r.workId}`).done,null);
  // A work that left 개발 중 이슈: they stay the worker's record until 구현 끝, which opens one 구현 이슈 discussion.
  const hard=await submitWork(db,PID,'member',{summary:'메뉴 맞추기',claims:[{decision:'added:t',relation:'implements'}],new_judgments:[{kind:'개발 중 이슈',solution:'added:s',text:'사투리 메뉴 이름을 못 알아듣는다'}]});
  assert.deepEqual(hard.items.map(i=>i.status),['applied','recorded'],'an issue is the worker\'s record while they work');
  const finish=on=>workAction('work.done',{projectId:PID,workId:hard.workId,done:on},{db,uid:'member'});
  const opened=await finish(true);p=db.data.get(`tmgo_projects/${PID}`);
  const rb=p.mapRebuttals[opened.issue];assert.equal(rb.kind,'issue');assert.equal(rb.nodeId,'added:t');assert.match(rb.question,/사투리 메뉴 이름/);assert.equal(p.agendaPlan.choices[`rebut:${opened.issue}`],'queued');
  assert.equal((await finish(true)).issue,opened.issue,'marking twice keeps one discussion');
  await finish(false);p=db.data.get(`tmgo_projects/${PID}`);assert.equal(p.mapRebuttals[opened.issue],undefined);assert.equal(p.agendaPlan.choices[`rebut:${opened.issue}`],undefined);
  await finish(true);db.data.set(`tmgo_projects/${PID}`,{...db.data.get(`tmgo_projects/${PID}`),agendaPlan:{revision:9,choices:{[`rebut:${opened.issue}`]:'chosen'}}});
  await assert.rejects(finish(false),/이미 시작/,'once the team took the discussion up, the mark stays');
  const refined=await submitWork(db,PID,'member',{summary:'메뉴 맞추기 다듬기',claims:[{decision:'added:t',relation:'refines',text:'Whisper small로 받아쓴다'}],new_judgments:[{kind:'개발 중 이슈',solution:'added:s',text:'small은 느리다'}]});
  const c=await workAction('work.done',{projectId:PID,workId:refined.workId,done:true},{db,uid:'member'});
  assert.equal(db.data.get(`tmgo_projects/${PID}`).mapRebuttals[c.issue].nodeId,'added:t','a work that only refined a decision raises its issue on that decision');
});

test('only the requester’s writable connection marks research and generated document requests as read',async()=>{
  const ref=`tmgo_projects/${PID}`;
  const db=fakeDb({[ref]:{...project(),prepResearch:{
    r1:{uid:'owner',topic:'pick-solution',question:'우리 해결법은?'},
    r2:{uid:'member',topic:'pick-solution',question:'다른 사람 요청'}
  },deckRequests:{
    d1:{id:'d1',uid:'owner',title:'보고서',outline:'본문',kind:'report'},
    d2:{id:'d2',uid:'member',title:'다른 사람 발표',outline:'내용'}
  }}});
  const call=(name,write=true)=>mcpCall({method:'tools/call',params:{name}},{db,token:{uid:'owner',projectId:PID,write},deps:{}});
  assert.equal((await call('list_deck_requests',false)).isError,true);
  assert.equal(db.data.get(ref).deckRequests.d1.seenAt,undefined);
  for(const [tool,field,id,other] of [['list_research','prepResearch','r1','r2'],['list_deck_requests','deckRequests','d1','d2']]){
    const response=JSON.parse((await call(tool)).content[0].text);
    assert.deepEqual(response.map(r=>r.id),[id]);
    const saved=db.data.get(ref);
    assert.ok(saved[field][id].seenAt);
    assert.equal(saved[field][other].seenAt,undefined);
    await call(tool);
    assert.equal(db.data.get(ref).workRevision,saved.workRevision);
  }
});

test('담당 바꾸기: the 담당자, the sender or the owner hands a work to another member, who then finishes it',async()=>{
  const {submitWork}=await import('../functions/mcp-work.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:{...project(),memberIds:['owner','member','other']}});
  const r=await submitWork(db,PID,'member',{confirmation:'알리고 API를 씁시다',summary:'문자 확인',claims:[{decision:'added:f',relation:'implements'}],new_judgments:[{kind:'기술',solution:'added:s',text:'알리고 API'}]});
  const assign=(to,uid)=>workAction('work.assign',{projectId:PID,workId:r.workId,uid:to},{db,uid});
  await assert.rejects(assign('other','other'),/담당자, 작업을 올린 사람, 소유자/,'someone the work is not with cannot take it');
  await assert.rejects(assign('stranger','member'),/팀원에게만/);
  await assign('other','member');
  assert.equal(db.data.get(`tmgo_projects/${PID}/workRecords/${r.workId}`).assignee,'other');
  assert.ok(db.data.get(`tmgo_projects/${PID}`).mapLog.some(e=>e.type==='work.assign'&&e.to==='other'));
  await assert.rejects(workAction('work.done',{projectId:PID,workId:r.workId,done:true},{db,uid:'member'}),/담당자가 표시/,'the sender handed it on');
  assert.ok(db.data.get(`tmgo_projects/${PID}`).mapNodes[r.items[1].adoptedNode].personal,'the 기술 was on the map from the submission');
  const out=await workAction('work.done',{projectId:PID,workId:r.workId,done:true},{db,uid:'other'});assert.ok(out.done);
  await assign('member','member');assert.equal(db.data.get(`tmgo_projects/${PID}/workRecords/${r.workId}`).assignee,'member','the sender can take it back');
});

test('document runs report their stage and start, and the screen says where a run is', async () => {
  const {runningStatus}=await import('../public/slide-composer.mjs');const t=(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
  assert.equal(runningStatus({stage:'reading',startedAt:1},t,30000),'요청과 팀 결정을 읽고 있어요, 방금 시작');
  assert.equal(runningStatus({stage:'writing',startedAt:1},t,3*60000+1),'AI가 문서를 만들고 있어요, 3분째');
  assert.match(runningStatus({stage:'writing',startedAt:1},t,9*60000+1),/오래 걸리고 있어요/);
  const {settledFile}=await import('../public/tmgo-document-runner.mjs');const {mkdtemp,writeFile}=await import('node:fs/promises');const {join}=await import('node:path');const {tmpdir}=await import('node:os');
  const dir=await mkdtemp(join(tmpdir(),'settle-'));await writeFile(join(dir,'r.pptx'),'abc');
  assert.equal(await settledFile(join(dir,'r.pptx'),{every:5,stable:2}),3,'a file that stopped growing counts as done');
});

test('a run shows what the AI wrote at its last stage report, and says why it stopped', async () => {
  const {runTimeline}=await import('../public/slide-composer.mjs');const t=(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
  const {workActivity,failureReason,aiEvent}=await import('../public/tmgo-document-runner.mjs');const {mkdtemp,writeFile}=await import('node:fs/promises');const {join}=await import('node:path');const {tmpdir}=await import('node:os');
  const dir=await mkdtemp(join(tmpdir(),'beat-'));await writeFile(join(dir,'request.json'),'{}');
  assert.equal(await workActivity(dir),'아직 쓴 파일 없음','the request the runner put there is not the AI\'s work');
  await writeFile(join(dir,'make.py'),'x'.repeat(3000));
  assert.equal(await workActivity(dir),'make.py 3KB');
  const live=runTimeline({automatic:true,seen:true,running:true,stage:'writing',startedAt:1,activity:'make.py 3KB',beatAt:1000},t,101000);
  assert.match(live,/<p class="run-now">make\.py 3KB<\/p>/);assert.doesNotMatch(live,/is-stale|신호/,'no beat to age (2026-12-03)');
  const failed=runTimeline({automatic:true,seen:true,failure:'run-failed',stage:'writing',failureReason:'11분 안에 끝나지 않아 멈췄어요.'},t);
  assert.match(failed,/is-failed[^]*11분 안에 끝나지 않아 멈췄어요/);
  assert.match(runTimeline({automatic:true,seen:false},t),/is-active[^]*켜 둔 내 AI가 가져가기를 기다리고 있어요/);
  assert.deepEqual(aiEvent('claude',JSON.stringify({type:'assistant',message:{content:[{type:'text',text:'x'},{type:'tool_use',name:'Write',input:{file_path:'/tmp/d/make.py'}}]}})),{action:'파일 쓰기: make.py'});
  assert.deepEqual(aiEvent('claude',JSON.stringify({type:'result',result:'고쳤어요'})),{said:'고쳤어요'});
  assert.deepEqual(aiEvent('codex',JSON.stringify({type:'item.started',item:{type:'command_execution',command:'/bin/zsh -lc ls'}})),{action:'명령 실행: ls'});
  assert.equal(aiEvent('codex','not json'),null);
  assert.deepEqual(aiEvent('claude',JSON.stringify({type:'assistant',message:{content:[{type:'tool_use',name:'Bash',input:{command:'ls -la /Users/me/tmp/pptx_build/out'}}]}})),{action:'명령 실행: ls -la out'});
  assert.equal(failureReason(null,'claude',{timedOut:true,limit:11}),'11분 안에 끝나지 않아 멈췄어요.');
  assert.match(failureReason(Object.assign(Error('spawn claude ENOENT'),{code:'ENOENT'}),'claude'),/Claude Code 명령을 찾지 못했어요/);
});

test('a PPTX result with a PDF of itself gets an in-service preview', async () => {
  const {deckResultCards}=await import('../public/slide-composer.mjs');const t=(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
  const html=deckResultCards({a:{title:'중간',by:'u',createdAt:1,file:{path:'p/deck.pptx',name:'중간.pptx',type:'pptx'},previewPdf:'p/deck-preview.pdf',previews:[]},b:{title:'옛',by:'u',createdAt:0,file:{path:'p/old.pptx',name:'옛.pptx',type:'pptx'},previews:[]}},{t,esc:String,icon:()=>''});
  assert.match(html,/data-workspace-action="deck-preview" data-file="p\/deck-preview\.pdf"/);assert.equal(html.match(/data-workspace-action="deck-preview"/g).length,1,'a PPTX without a PDF has no preview button');
});

test('a runner gets record and fix jobs only when it names them; an older runner still gets documents only', async () => {
  const {deckRequests} = await import('../functions/mcp-work.mjs');
  const job = (id, kind) => ({id, uid: 'u1', runner: 'claude', recipient: 'g1', outline: '', ...(kind ? {kind} : {})});
  const project = {deckRequests: {a: job('a'), b: job('b', 'record'), c: job('c', 'fix')}};
  assert.deepEqual(deckRequests(project, 'u1', 'g1', true).map(r => r.id), ['a']);
  assert.deepEqual(deckRequests(project, 'u1', 'g1', true, ['ppt', 'report', 'record']).map(r => r.id), ['a', 'b']);
  assert.deepEqual(deckRequests(project, 'u1', 'g1', true, ['record', 'fix']).map(r => r.kind), ['record', 'fix']);
  // A connection that is not a runner never sees them.
  assert.deepEqual(deckRequests(project, 'u1', 'g1', false), []);
});

test('one runner connection takes what I ask in any of my projects; what its AI submits finishes the job', async () => {
  const {agentRequest}=await import('../functions/ai-jobs.mjs'),{createHash}=await import('node:crypto'),{oauthAction}=await import('../functions/mcp-oauth.mjs');
  const P2='b'.repeat(32),db=fakeDb({[`tmgo_projects/${PID}`]:project(),[`tmgo_projects/${P2}`]:{...project(),name:'두 번째',openingMeetings:{m1:{id:'m1',completedAt:1,question:'첫 회의',document:'## 첫 회의\n- 결제는 카드만 받는다.'}}},'tmgo_private/member':{activeProject:PID}});
  const http=async(method,path,{body,query,auth,pin}={})=>{const out={status:0,body:null};const res={set(){return res;},type(){return res;},status(c){out.status=c;return res;},json(b){out.body=b;return res;},send(b){out.body=b;return res;},redirect(c,u){out.status=c;out.location=u;return res;}};
    await handleMcp({method,path,body,query,get:h=>h==='authorization'?(auth?`Bearer ${auth}`:''):h==='x-tmgo-project'?pin||'':''},res,db,{});return out;};
  const redirect='http://127.0.0.1:5555/tmgo',client=(await http('POST','/mcp/register',{body:{client_name:'Claude Code · 내 AI 연결',redirect_uris:[redirect]}})).body.client_id;
  const verifier='v'.repeat(50),challenge=createHash('sha256').update(verifier).digest('base64url');
  const ask=async()=>new URL((await http('GET','/mcp/authorize',{query:{client_id:client,redirect_uri:redirect,response_type:'code',code_challenge:challenge,code_challenge_method:'S256',scope:'read write',document_runner:'claude'}})).location).searchParams.get('mcp_authorize');
  const first=await ask(),preview=await oauthAction('mcp.request',{requestId:first},{db,uid:'member'});
  assert.equal(preview.runner,'claude');assert.equal(preview.activeProject,undefined,'no project to pick');
  await assert.rejects(oauthAction('mcp.approve',{requestId:first,projectId:PID,write:true},{db,uid:'member'}),/결과 제출/,'a runner is not tied to one project');
  const code=new URL((await oauthAction('mcp.approve',{requestId:await ask(),projectId:'follow',write:true},{db,uid:'member'})).redirect).searchParams.get('code');
  const tok=(await http('POST','/mcp/token',{body:{grant_type:'authorization_code',code,code_verifier:verifier,client_id:client,redirect_uri:redirect}})).body;
  const [grant,entry]=Object.entries(db.data.get('tmgo_private/member').mcpTokens)[0];assert.equal(entry.runner,'claude');assert.equal(entry.follow,true);
  const tool=async(name,args={},pin)=>{const r=(await http('POST','/mcp',{auth:tok.access_token,pin,body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}})).body;if(r.error||r.result.isError)throw Error(r.error?.message||r.result.content[0].text);return r.result.content[0].text;};
  assert.ok((await http('POST','/mcp',{auth:tok.access_token,body:{jsonrpc:'2.0',id:1,method:'tools/list'}})).body.result.tools.length>10,'the runner (and the AI it starts) has the plugin\'s tools');
  assert.deepEqual(JSON.parse(await tool('list_deck_requests',{kinds:['ingest']})),[]);
  // A request in the second project (not the one open) still reaches the runner, with the AI's instructions.
  await assert.rejects(agentRequest(db,'member',{projectId:P2,kind:'check'}),/맡길 일/,'맵 점검 is out of the service');
  const {id}=await agentRequest(db,'member',{projectId:P2,kind:'ingest',meetingId:'m1'});
  assert.equal((await agentRequest(db,'member',{projectId:P2,kind:'ingest',meetingId:'m1'})).id,id,'one waiting record cleanup per meeting per person');
  const [job]=JSON.parse(await tool('list_deck_requests',{kinds:['ppt','ingest']}));
  assert.equal(job.id,id);assert.equal(job.project,P2);assert.match(job.prompt,/read_source로 meeting:m1를 읽고/);
  const {run}=JSON.parse(await tool('claim_deck_request',{request:id},P2));assert.ok(run);
  await tool('progress_deck_request',{request:id,run,stage:'writing',activity:'팀 결정 읽기'},P2);
  await tool('submit_work',{confirmation:'주문 기록을 남깁시다',summary:'회의 기록 정리',new_judgments:[{kind:'데이터',solution:'added:s',text:'주문 기록을 남긴다'}]},P2);
  assert.equal(db.data.get(`tmgo_projects/${P2}`).deckRequests[id].run.results.length,1,'what the AI sent is counted on its job');
  assert.equal(db.data.get(`tmgo_projects/${P2}`).deckRequests[id].run.stage,'uploading');
  assert.deepEqual(JSON.parse(await tool('finish_deck_request',{request:id,run},P2)).done,true);
  assert.equal(db.data.get(`tmgo_projects/${P2}`).deckRequests[id],undefined,'a finished job leaves the queue');
  // The AI stopped without sending anything: the requester sees why.
  const again=(await agentRequest(db,'member',{projectId:P2,kind:'ingest',meetingId:'m1'})).id,second=JSON.parse(await tool('claim_deck_request',{request:again},P2)).run;
  assert.equal(JSON.parse(await tool('finish_deck_request',{request:again,run:second},P2)).done,false);
  const failed=db.data.get(`tmgo_projects/${P2}`).deckRequests[again];assert.equal(failed.failure,'no-result');assert.match(failed.failureReason,/결과를 올리지 않고/);
  // Code fixes only where the runner was started in the project's repository.
  db.data.set(`tmgo_projects/${PID}`,{...db.data.get(`tmgo_projects/${PID}`),deckRequests:{f:{id:'f',uid:'member',kind:'fix',runner:'claude',recipient:'u:'+grant,outline:'',createdAt:1}}});
  assert.deepEqual(JSON.parse(await tool('list_deck_requests',{kinds:['fix']})),[]);
  assert.equal(JSON.parse(await tool('list_deck_requests',{kinds:['fix'],fix_projects:[PID]}))[0].id,'f');
  assert.equal(JSON.parse(await tool('runner_project')).id,PID,'the project open now, for binding a repository');
  // 적용하기 puts a setup job on the runner; only a runner started in the repository takes it, and complete_setup_update finishes it.
  db.data.set(`tmgo_projects/${PID}`,{...db.data.get(`tmgo_projects/${PID}`),deckRequests:{},aiTeamPackages:['unslop']});
  const {workAction}=await import('../functions/mcp-work.mjs');
  await workAction('mcp.setupUpdate',{projectId:PID},{db,uid:'member'});
  const setupJob=Object.values(db.data.get(`tmgo_projects/${PID}`).deckRequests).find(r=>r.kind==='setup');
  assert.ok(setupJob,'pressing 적용하기 queues the setup for my runner');
  assert.deepEqual(JSON.parse(await tool('list_deck_requests',{kinds:['setup']})),[],'not without the team repository');
  const [setupReq]=JSON.parse(await tool('list_deck_requests',{kinds:['setup'],fix_projects:[PID]}));
  assert.equal(setupReq.id,setupJob.id);assert.equal(setupReq.project,PID);assert.equal(setupReq.skills,undefined,'setup brings no skills of its own');
  const setupRun=JSON.parse(await tool('claim_deck_request',{request:setupJob.id},PID)).run;
  const manifest=JSON.parse(await tool('get_setup_update',{},PID));
  await assert.rejects(tool('complete_setup_update',{version:manifest.version},PID),/스킬 파일과 하네스/);
  await tool('complete_setup_update',{version:manifest.version,prepared_tools:['team-decisions',...manifest.packages.map(p=>p.id)]},PID);
  assert.equal(JSON.parse(await tool('finish_deck_request',{request:setupJob.id,run:setupRun},PID)).done,true,'applying the setup is the job\'s result');
  assert.equal(db.data.get(`tmgo_private/member`).aiSetupApplied[PID].version,manifest.version);
  // The runner says its version on every call; the service keeps it on the connection to tell an old runner apart.
  const versioned=async v=>{const res={set(){return res;},status(){return res;},json(){return res;},send(){return res;}};
    await handleMcp({method:'POST',path:'/mcp',body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'runner_project',arguments:{}}},get:h=>h==='authorization'?`Bearer ${tok.access_token}`:h==='x-tmgo-runner-version'?v:''},res,db,{});};
  await versioned('5');await new Promise(r=>setTimeout(r,30));
  assert.equal(db.data.get('tmgo_private/member').mcpTokens[grant].runnerVersion,'5');
  const accessDoc=[...db.data.entries()].find(([k,v])=>k.startsWith('tmgo_mcp_tokens/')&&!v.refresh&&v.grant===grant);assert.equal(accessDoc[1].runnerVersion,'5');const markedAt=accessDoc[1].usedAt;await versioned('5');await new Promise(r=>setTimeout(r,20));assert.equal(db.data.get(accessDoc[0]).usedAt,markedAt,'an unchanged runner version does not write again on every call');
  // A runner started in the team repository asks for the team setup once: not when it is applied or already waiting.
  assert.equal(JSON.parse(await tool('request_setup',{},PID)).queued,false,'already applied');
  db.data.set(`tmgo_projects/${PID}`,{...db.data.get(`tmgo_projects/${PID}`),aiTeamPackages:['unslop','ponytail']});
  assert.equal(JSON.parse(await tool('request_setup',{},PID)).queued,true,'the team changed its setup');
  assert.ok(Object.values(db.data.get(`tmgo_projects/${PID}`).deckRequests).some(r=>r.kind==='setup'&&r.uid==='member'));
  assert.equal(JSON.parse(await tool('request_setup',{},PID)).queued,false,'already waiting');
  assert.ok([...db.data.keys()].filter(k=>k.startsWith(`tmgo_projects/${P2}/workRecords/`)).map(k=>db.data.get(k).agent).includes('Claude Code'),'what the runner\'s AI sends carries its name');
  // A runner that is on gets the job over a newer one that is off.
  const {runnerConnection}=await import('../functions/ai-jobs.mjs'),now=Date.now();
  assert.equal(runnerConnection({},PID,'member',{mcpTokens:{a:{runner:'codex',write:true,oauth:true,createdAt:now,lastUsedAt:now-3600000},b:{runner:'claude',write:true,oauth:true,createdAt:now-86400000,lastUsedAt:now-30000}}}).runner,'claude');
});

test('the chat and the runner share one approval: one refresh under the lock, a 401 retried, chat named as chat', async () => {
  const {credentialStore,serveMcp,statePath}=await import('../public/tmgo-document-runner.mjs');
  const {mkdtemp,writeFile,readFile}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os'),{Readable}=await import('node:stream');
  const dir=await mkdtemp(join(tmpdir(),'tmgo-cred-')),origin='https://x.test';
  await writeFile(statePath('claude',dir),JSON.stringify({origin,repos:{p:'/r'},clientId:'c1',refresh_token:'tmgo_'+'1'.repeat(48)}));
  // Two processes asking at once refresh once: the second finds the file already refreshed and takes that token.
  let refreshes=0;const real=globalThis.fetch;
  globalThis.fetch=async(url,init)=>{const b=JSON.parse(init.body);assert.equal(b.grant_type,'refresh_token');refreshes++;await new Promise(r=>setTimeout(r,30));
    return new Response(JSON.stringify({access_token:'tmgo_'+'a'.repeat(48),refresh_token:'tmgo_'+'2'.repeat(48),expires_in:3600}),{status:200});};
  try{
    const [a,b]=await Promise.all([credentialStore({provider:'claude',origin,dir}).token(),credentialStore({provider:'claude',origin,dir}).token()]);
    assert.equal(refreshes,1);assert.equal(a,b);
    const saved=JSON.parse(await readFile(statePath('claude',dir),'utf8'));
    assert.equal(saved.refresh_token,'tmgo_'+'2'.repeat(48));assert.deepEqual(saved.repos,{p:'/r'},'what the runner remembered stays');
    // A refused refresh asks for the browser approval again instead of looping.
    globalThis.fetch=async()=>new Response(JSON.stringify({error:'invalid_grant'}),{status:400});
    await assert.rejects(credentialStore({provider:'claude',origin,dir}).token({force:true}),e=>e.approval===true);
  }finally{globalThis.fetch=real;}
  // The connector: each line goes to the service with the shared token; a 401 gets one fresh token; replies come back as lines.
  await writeFile(statePath('codex',dir),JSON.stringify({origin,clientId:'c2',refresh_token:'tmgo_'+'3'.repeat(48),access_token:'tmgo_'+'o'.repeat(48),expires_at:Date.now()+3600000}));
  const seen=[];let first=true;
  const fetcher=async(url,init)=>{
    if(url.endsWith('/mcp/token'))return new Response(JSON.stringify({access_token:'tmgo_'+'n'.repeat(48),refresh_token:'tmgo_'+'4'.repeat(48),expires_in:3600}),{status:200});
    seen.push({auth:init.headers.authorization,client:init.headers['x-tmgo-client'],pin:init.headers['x-tmgo-project']});
    if(first){first=false;return new Response('',{status:401});}
    const m=JSON.parse(init.body);return new Response(m.id===undefined?'':JSON.stringify({jsonrpc:'2.0',id:m.id,result:{ok:true}}),{status:m.id===undefined?202:200});};
  globalThis.fetch=fetcher;let out='';
  try{
    await serveMcp('codex',{origin,dir,fetcher,env:{},input:Readable.from(['{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n{"jsonrpc":"2.0","method":"notifications/initialized"}\n']),output:{write:t=>{out+=t;}},log:()=>{}});
  }finally{globalThis.fetch=real;}
  assert.deepEqual(out.trim().split('\n').map(l=>JSON.parse(l).id),[1],'a notification gets no reply');
  assert.equal(seen[0].auth,'Bearer tmgo_'+'o'.repeat(48));assert.equal(seen.at(-1).auth,'Bearer tmgo_'+'n'.repeat(48),'after the 401 the fresh token');
  assert.ok(seen.every(r=>r.client==='chat'&&!r.pin));
  // Inside a job the runner started, the connector names the job's project instead.
  const pinned=[];await serveMcp('codex',{origin,dir,env:{TMGO_PROJECT:'a'.repeat(32)},fetcher:async(u,i)=>{pinned.push(i.headers);return new Response(JSON.stringify({jsonrpc:'2.0',id:2,result:{}}));},input:Readable.from(['{"jsonrpc":"2.0","id":2,"method":"ping"}\n']),output:{write(){}},log:()=>{}});
  assert.equal(pinned[0]['x-tmgo-project'],'a'.repeat(32));assert.equal(pinned[0]['x-tmgo-client'],undefined);
});

test('a chat on the runner\'s approval follows the open project, without the runner\'s job tools or its on light', async () => {
  const {createHash}=await import('node:crypto'),{oauthAction}=await import('../functions/mcp-oauth.mjs'),{mineConnections}=await import('../functions/mcp-work.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project(),'tmgo_private/member':{activeProject:PID}});
  const http=async(method,path,{body,query,auth,chat,pin}={})=>{const out={status:0,body:null};const res={set(){return res;},type(){return res;},status(c){out.status=c;return res;},json(b){out.body=b;return res;},send(b){out.body=b;return res;},redirect(c,u){out.status=c;out.location=u;return res;}};
    await handleMcp({method,path,body,query,get:h=>h==='authorization'?(auth?`Bearer ${auth}`:''):h==='x-tmgo-client'?(chat?'chat':''):h==='x-tmgo-project'?(pin||''):''},res,db,{});return out;};
  const redirect='http://127.0.0.1:5555/tmgo',client=(await http('POST','/mcp/register',{body:{client_name:'Codex',redirect_uris:[redirect]}})).body.client_id;
  const verifier='v'.repeat(50),challenge=createHash('sha256').update(verifier).digest('base64url');
  const id=new URL((await http('GET','/mcp/authorize',{query:{client_id:client,redirect_uri:redirect,response_type:'code',code_challenge:challenge,code_challenge_method:'S256',scope:'read write',document_runner:'codex'}})).location).searchParams.get('mcp_authorize');
  const code=new URL((await oauthAction('mcp.approve',{requestId:id,projectId:'follow',write:true},{db,uid:'member'})).redirect).searchParams.get('code');
  const tok=(await http('POST','/mcp/token',{body:{grant_type:'authorization_code',code,code_verifier:verifier,client_id:client,redirect_uri:redirect}})).body;
  const call=async(name,chat=true)=>(await http('POST','/mcp',{auth:tok.access_token,chat,body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:{}}}})).body;
  assert.match((await call('get_context')).result.content[0].text,/./,'the chat reads the open project');
  const job=await call('runner_project');assert.ok(job.error||job.result?.isError,'job tools stay the runner\'s');
  await new Promise(r=>setTimeout(r,20));
  const [grant,entry]=Object.entries(db.data.get('tmgo_private/member').mcpTokens)[0];
  assert.ok(entry.chatUsedAt);assert.equal(entry.lastUsedAt,undefined,'a chat does not light the runner');
  assert.ok(db.data.get(`tmgo_projects/${PID}`).mcpTokens['u:'+grant].chatUsedAt);
  const mine=mineConnections(db.data.get(`tmgo_projects/${PID}`),'member',db.data.get('tmgo_private/member'));
  assert.equal(mine.length,1,'one connection');assert.equal(mine[0].runner,'codex');assert.equal(mine[0].label,'Codex');
  // A chat that names its repository's project syncs the local copy, still as chat use (2026-11-26).
  const copy=(await http('POST','/mcp',{auth:tok.access_token,chat:true,pin:PID,body:{jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'sync_context',arguments:{known:{}}}}})).body;
  assert.ok(JSON.parse(copy.result.content[0].text).files['index.md'],'the copy comes back');
  // 시간 대신 변경으로 (2026-12-03): a chat's tool reply names the project's version; the sync says the version it reflects.
  const now=String(db.data.get(`tmgo_projects/${PID}`).updatedAt||0);
  assert.equal(copy.result._meta['tmgo/context'],now);assert.equal(JSON.parse(copy.result.content[0].text).version,now);
  const named=(await http('POST','/mcp',{auth:tok.access_token,chat:true,pin:PID,body:{jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'runner_project',arguments:{}}}})).body;
  assert.ok(named.error||named.result?.isError,'naming a project does not give a chat the runner\'s job tools');
  await new Promise(r=>setTimeout(r,20));assert.equal(db.data.get('tmgo_private/member').mcpTokens[grant].lastUsedAt,undefined,'still not the runner\'s light');
  // The runner's own check-in still lights it.
  assert.equal((await call('runner_project',false)).result?._meta,undefined,'the runner itself gets no version stamp');await new Promise(r=>setTimeout(r,20));
  assert.ok(db.data.get('tmgo_private/member').mcpTokens[grant].lastUsedAt);assert.ok(db.data.get('tmgo_private/member').mcpTokens[grant].chatUsedAt,'chat use kept');
});

test('the runner starts each AI with the job\'s tmgo connection, finds the Antigravity CLI off PATH, and reads tool calls as steps', async () => {
  const {documentCommand,agyCommand,aiEvent}=await import('../public/tmgo-document-runner.mjs');
  const tmgo={url:'https://x.test/mcp',token:'tmgo_secret',project:'p'.repeat(32),config:'/tmp/conn/mcp.json',dir:'/tmp/conn'};
  const [claude,args]=documentCommand('claude',{},'/tmp/w',{tmgo,web:true});
  assert.equal(claude,'claude');assert.equal(args[args.indexOf('--mcp-config')+1],tmgo.config,'the token is in a file, not on the command line');
  assert.match(args[args.indexOf('--tools')+1],/WebSearch,WebFetch/);assert.match(args[args.indexOf('--allowedTools')+1],/mcp__tmgo/);
  assert.ok(!args.join(' ').includes('tmgo_secret'));assert.ok(JSON.parse(args[args.indexOf('--settings')+1]).sandbox.filesystem.denyRead.includes('/tmp/conn'),'the AI\'s shell may not read the connection file');
  const [codex,cargs,env]=documentCommand('codex',{},'/tmp/w',{tmgo,web:false});
  assert.equal(codex,'codex');assert.equal(env.TMGO_RUNNER_TOKEN,'tmgo_secret');assert.ok(!cargs.join(' ').includes('tmgo_secret'));assert.ok(cargs.includes('mcp_servers.tmgo.bearer_token_env_var="TMGO_RUNNER_TOKEN"'));assert.ok(cargs.includes('mcp_servers.tmgo.default_tools_approval_mode="approve"'),'codex exec rejects MCP calls that wait for approval');assert.ok(!cargs.includes('--search'));
  assert.deepEqual(documentCommand('claude',{},'/tmp/w')[1].slice(-0).includes('--allowedTools'),false,'a document run has no tmgo or web');
  const [,aargs]=documentCommand('antigravity',{},'/tmp/w',{tmgo,prompt:'회의 기록 정리 지시'});
  assert.equal(aargs[aargs.indexOf('-p')+1],'회의 기록 정리 지시','agy gets its instructions in -p, not stdin');assert.ok(!aargs.includes('--mode'),'--mode auto is not offered to every account');
  assert.equal(agyCommand('/home/me',path=>path==='/home/me/.gemini/bin/agy'),'/home/me/.gemini/bin/agy');assert.equal(agyCommand('/home/me',()=>false),'agy');
  assert.deepEqual(aiEvent('claude',JSON.stringify({type:'assistant',message:{content:[{type:'tool_use',name:'mcp__tmgo__submit_research',input:{}}]}})),{action:'조사 결과 올리기',submit:true});
  assert.deepEqual(aiEvent('claude',JSON.stringify({type:'assistant',message:{content:[{type:'tool_use',name:'WebSearch',input:{query:'음성 주문 앱'}}]}})),{action:'웹 검색: 음성 주문 앱'});
  assert.deepEqual(aiEvent('codex',JSON.stringify({type:'item.started',item:{type:'mcp_tool_call',server:'tmgo',tool:'get_context'}})),{action:'팀 결정 읽기'});
});

test('the runner keeps its sign-in in ~/.tmgo (this account only) and starts again without asking', async () => {
  const {runDocumentQueue,statePath}=await import('../public/tmgo-document-runner.mjs');
  const {createServer}=await import('node:http'),{mkdtemp,readFile,writeFile,stat}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
  const seen=[],server=createServer((req,res)=>{let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{const body=JSON.parse(raw||'{}');seen.push([req.url,body.grant_type||body.params?.name,req.headers.authorization||'']);
    res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(req.url==='/mcp/token'?{access_token:'tmgo_new',refresh_token:'tmgo_r2',expires_in:3600}:{jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:'[]'}]}}));});});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{
    const origin=`http://127.0.0.1:${server.address().port}`,dir=await mkdtemp(join(tmpdir(),'tmgo-state-')),cwd=await mkdtemp(join(tmpdir(),'tmgo-cwd-'));
    await writeFile(statePath('claude',dir),JSON.stringify({origin,clientId:'c1',refresh_token:'tmgo_r1',repos:{}}));
    await runDocumentQueue({provider:'claude',origin,once:true,cwd,stateDir:dir});
    assert.deepEqual(seen[0].slice(0,2),['/mcp/token','refresh_token'],'a saved sign-in is refreshed, no browser');
    assert.equal(seen[1][2],'Bearer tmgo_new');
    const saved=JSON.parse(await readFile(statePath('claude',dir),'utf8'));assert.equal(saved.refresh_token,'tmgo_r2','the rotated refresh token replaces the used one');assert.equal(saved.access_token,'tmgo_new','the access token is shared with the chat connector (same file, 0600)');
    assert.equal((await stat(statePath('claude',dir))).mode&0o777,0o600);
  }finally{server.close();}
});

test('a hand-off carries the chosen model and effort, and the AI session can be continued', async () => {
  const {executionInput}=await import('../functions/ai-jobs.mjs');
  assert.deepEqual(executionInput({model:'haiku',effort:'low'},'claude'),{model:'haiku',effort:'low'});
  assert.equal(executionInput({},'codex'),null);
  assert.throws(()=>executionInput({model:'haiku'},'codex'),/쓸 수 있는 모델/);
  assert.throws(()=>executionInput({effort:'turbo'},'claude'),/추론 강도/);assert.deepEqual(executionInput({effort:'xhigh'},'codex'),{effort:'xhigh'});
  const {keepSession,sessionKey}=await import('../functions/mcp-work.mjs');
  assert.equal(sessionKey({kind:'fix',target:'node:n1'}),'fix:node:n1');
  assert.equal(sessionKey({outlineId:'o1'}),'ppt:o1');
  let kept={};for(let i=0;i<25;i++)kept=keepSession(kept,{id:'r'+i,kind:'research',target:'research:'+i,title:'조사'},'claude','s'+i,i);
  assert.equal(Object.keys(kept).length,20,'only the newest 20 stay');
  assert.deepEqual(kept['research:research:24'],{provider:'claude',id:'s24',dir:'~/.tmgo-work/r24',title:'조사',at:24});
  const {resumeCommand,delegateInput}=await import('../public/delegate-control.mjs');
  assert.equal(resumeCommand({provider:'claude',id:'abc-123',dir:'~/.tmgo-work/r1'}),'cd ~/.tmgo-work/r1 && claude --resume abc-123');
  assert.equal(resumeCommand({provider:'codex',id:'019a',dir:'~/.tmgo-work/r1'}),'cd ~/.tmgo-work/r1 && codex resume 019a');
  assert.equal(resumeCommand({provider:'claude',id:'x; rm -rf ~',dir:'~/.tmgo-work/r1'}),'','a session id is never pasted into a command as is');
  assert.equal(resumeCommand({provider:'antigravity',id:'abc',dir:'~/.tmgo-work/r1'}),'cd ~/.tmgo-work/r1 && agy --conversation abc');
  const store=new Map();globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  store.set('tmgo.delegate.claude',JSON.stringify({model:'opus',effort:'high'}));store.set('tmgo.delegate.codex',JSON.stringify({model:'opus',effort:'turbo'}));
  assert.deepEqual(delegateInput('claude'),{model:'opus',effort:'high'});
  assert.deepEqual(delegateInput('codex'),{model:'gpt-6.2-sol',effort:'high'},'a model or effort the AI does not have falls back to a named one, never an unnamed default');
  const {setReceivers,chosenReceiver,chosenInput,offReason,offFix,CLAIM_TIMEOUT_MS,RUNNER_CURRENT}=await import('../public/delegate-control.mjs'),now=Date.now();
  const {jobView}=await import('../functions/mcp-work.mjs');
  const {runTimeline}=await import('../public/slide-composer.mjs');
  setReceivers([{id:'a1',runner:'antigravity',lastUsedAt:now-86400000},{id:'a2',runner:'antigravity',lastUsedAt:now-1000},{id:'c1',runner:'claude',lastUsedAt:now-7200000}]);
  store.set('tmgo.delegate.recipient','a1');
  assert.equal(chosenReceiver().id,'a2','the same AI twice shows once, as the connection that checked in last');
  store.set('tmgo.delegate.recipient','c1');assert.deepEqual(chosenInput(),{recipient:'c1',model:'opus',effort:'high'});
  const t=(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]);
  assert.equal(offReason({recipient:'c1'},t,now),'','an old last-response time does not prove the local process is off');
  assert.equal(offReason({recipient:'a2'},t,now),'','an AI that is on is not blamed');
  assert.equal(offReason({recipient:'a2',createdAt:now-CLAIM_TIMEOUT_MS+1000},t,now),'','a freshly queued request waits before reporting unclaimed failure');
  assert.match(offReason({recipient:'a2',createdAt:now-CLAIM_TIMEOUT_MS},t,now),/Antigravity 연결이 요청을 받지 못했어요/,'an unclaimed request reports offline/network cause after claim timeout');
  assert.match(offFix({recipient:'a2'},{t,esc:String,icon:()=>''}),/켜는 명령 복사/);
  assert.equal(jobView({id:'j1',kind:'ppt',runner:'antigravity',recipient:'a2',createdAt:12345}).createdAt,12345);
  assert.match(runTimeline({automatic:true,seen:false,createdAt:12345},t,12345),/data-claim-at="12345"/);
  assert.equal(offReason({recipient:'c1',running:true},t,now),'');
  setReceivers([{id:'o1',runner:'codex',lastUsedAt:now-1000},{id:'n1',runner:'claude',lastUsedAt:now-1000,runnerVersion:RUNNER_CURRENT}]);
  assert.match(offReason({recipient:'o1',kind:'setup'},t,now),/Codex 연결이 예전 버전이라 팀 설정 적용을 받지 못해요/,'an old runner that is on cannot take the setup');
  assert.equal(offReason({recipient:'o1',kind:'ppt'},t,now),'','an old runner still makes documents');
  assert.equal(offReason({recipient:'n1',kind:'setup'},t,now),'');
  delete globalThis.localStorage;
  const {aiEvent}=await import('../public/tmgo-document-runner.mjs');
  assert.deepEqual(aiEvent('claude',JSON.stringify({type:'system',subtype:'init',session_id:'5f1c-aa'})),{session:'5f1c-aa'});
  assert.deepEqual(aiEvent('codex',JSON.stringify({type:'thread.started',thread_id:'019a-bb'})),{session:'019a-bb'});
});


test('continuing a task preserves older folders and uses a separate folder for each run',async()=>{
 const {workDir}=await import('../public/tmgo-document-runner.mjs');
 const {mkdtemp,mkdir,writeFile,readFile,readdir,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const root=await mkdtemp(join(tmpdir(),'tmgo-work-test-')),id='a'.repeat(24),one='b'.repeat(24),two='c'.repeat(24);
 try{
  const first=await workDir(id,{root,run:one});await mkdir(first);await writeFile(join(first,'my-edit.txt'),'keep my edit');
  const second=await workDir(id,{root,run:two});assert.notEqual(second,first);
  for(let i=0;i<32;i++)await mkdir(join(root,'older-'+i));
  await workDir(id,{root,run:two});assert.equal(await readFile(join(first,'my-edit.txt'),'utf8'),'keep my edit');assert.equal((await readdir(root)).length,33);
  await assert.rejects(workDir('../outside',{root,run:one}),/ID/);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('model routing stays with the selected connection even when another AI checked in more recently',async()=>{
 const {runnerConnection}=await import('../functions/ai-jobs.mjs');
 const p=project(),own={mcpTokens:{c1:{uid:'member',runner:'codex',write:true,oauth:true,createdAt:1,lastUsedAt:10},c2:{uid:'member',runner:'claude',write:true,oauth:true,createdAt:2,lastUsedAt:20}}};
 const all=runnerConnection(p,PID,'member',own);assert.equal(all.runner,'claude');
 assert.equal(runnerConnection(p,PID,'member',own,'u:c1').runner,'codex');assert.equal(runnerConnection(p,PID,'member',own,'u:other'),null);
 const {aiEvent}=await import('../public/tmgo-document-runner.mjs');
 assert.deepEqual(aiEvent('antigravity',JSON.stringify({event:'init',conversation_id:'conversation-123'})),{session:'conversation-123'});
 assert.deepEqual(aiEvent('antigravity',JSON.stringify({event:'result',result:{response:'done'}})),{said:'done'});
});

test('a session belongs to its requester and keeps the exact run folder after the request is gone',async()=>{
 const {documentRun,workView}=await import('../functions/mcp-work.mjs');
 const request='a'.repeat(24),run='b'.repeat(24),token={uid:'member',projectId:PID,write:true,runner:'codex',grant:'g'},p=project();
 p.mcpTokens={g:{uid:'member',runner:'codex',write:true,oauth:true}};p.deckRequests={[request]:{id:request,uid:'member',kind:'fix',runner:'codex',recipient:'g',target:'node:added:f',run:{id:run,until:Date.now()+60000}}};
 const db=fakeDb({[`tmgo_projects/${PID}`]:p});
 await documentRun(db,token,{request,run,stage:'writing',session:'conversation-123'},'progress');
 const fresh=db.data.get(`tmgo_projects/${PID}`),mine=await workView(db,PID,fresh,'member'),other=await workView(db,PID,fresh,'owner');
 assert.equal(mine.sessions['fix:node:added:f'].dir,`~/.tmgo-work/${request}-${run}`);assert.deepEqual(other.sessions,{});
 await workAction('decks.cancel',{projectId:PID,request},{db,uid:'member'});
 assert.equal((await workView(db,PID,db.data.get(`tmgo_projects/${PID}`),'member')).sessions['fix:node:added:f'].id,'conversation-123');
});


test('a quick AI job saves its session before its result clears the request',async()=>{
 const {runDocumentQueue,workRoot,workFolderName}=await import('../public/tmgo-document-runner.mjs'),{createServer}=await import('node:http'),{randomBytes}=await import('node:crypto');
 const {mkdtemp,writeFile,readFile,rm}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
 const temp=await mkdtemp(join(tmpdir(),'tmgo-quick-ai-')),id=randomBytes(12).toString('hex'),run=randomBytes(12).toString('hex'),session='conversation-fast-123';
 const folder=join(temp,'.tmgo','work',workFolderName({id,project:PID,kind:'ppt',title:'Quick'},run));
 let reported=false,submitted=false;const priorPath=process.env.PATH;
 const cli=`#!/usr/bin/env node\nlet input='';process.stdin.on('data',d=>input+=d);process.stdin.on('end',async()=>{await import('node:fs/promises').then(fs=>fs.writeFile('result.md','# Done'));console.log(JSON.stringify({type:'thread.started',thread_id:'${session}'}));console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'done'}}));});`;
 await writeFile(join(temp,'codex'),cli,{mode:0o700});
 const server=createServer((req,res)=>{if(kitResponse(req,res))return;let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{const body=JSON.parse(raw),name=body.params.name,args=body.params.arguments;let answer;
  if(name==='list_deck_requests')answer=JSON.stringify([{id,project:PID,kind:'ppt',title:'Quick',outline:'# brief',brief:{format:'md'}}]);
  else if(name==='claim_deck_request')answer=JSON.stringify({run});
  else if(name==='get_context')answer='Team context';
  else if(name==='progress_deck_request'&&!args.activity)throw Error('every stage report carries what the AI has done (2026-12-03)');
  else if(name==='progress_deck_request'&&args.session){setTimeout(()=>{reported=true;res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:JSON.stringify({run})}]}}));},120);return;}
  else if(name==='submit_deck'){submitted=reported;answer='saved';}
  else answer=JSON.stringify({run});
  res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:answer}]}}));
 });});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{await confirmedFolder(temp,'http://127.0.0.1:'+server.address().port,PID);process.env.PATH=temp+':'+priorPath;await runDocumentQueue({provider:'codex',origin:'http://127.0.0.1:'+server.address().port,auth:{access_token:'test',expires_in:3600},cwd:temp,stateDir:temp,once:true});
  assert.equal(submitted,true,'the result waits for the session report');assert.equal(await readFile(join(folder,'result.md'),'utf8'),'# Done');
 }finally{process.env.PATH=priorPath;server.closeAllConnections();server.close();await rm(folder,{recursive:true,force:true});await rm(temp,{recursive:true,force:true});}
});

test('a report is made in a conversation: the runner readies the folder and stops, the run holds, and --submit sends the file',async()=>{
 // The service: a conversation holds the run for a week, and the requester gets the command that opens it.
 const {documentRun,jobView,CHAT_HOLD}=await import('../functions/mcp-work.mjs'),{chatCommand}=await import('../public/delegate-control.mjs');
 const request='c'.repeat(24),run='d'.repeat(24),token={uid:'member',projectId:PID,write:true,runner:'claude',grant:'g'},p=project();
 p.mcpTokens={g:{uid:'member',runner:'claude',write:true,oauth:true}};p.deckRequests={[request]:{id:request,uid:'member',kind:'report',runner:'claude',recipient:'g',title:'보고서',run:{id:run,until:Date.now()+60000,stage:'reading'}}};
 const db=fakeDb({[`tmgo_projects/${PID}`]:p});
 await documentRun(db,token,{request,run,stage:'chatting',workDir:'.tmgo/work/보고서-1130-cccc'},'progress');
 const held=db.data.get(`tmgo_projects/${PID}`).deckRequests[request],view=jobView(held);
 assert.ok(held.run.until>=Date.now()+CHAT_HOLD-5000,'it does not lapse back to the queue');assert.equal(view.chat,run);assert.equal(view.running,true);
 assert.equal(view.chatDir,'.tmgo/work/보고서-1130-cccc');
 assert.equal(chatCommand(view),`cd .tmgo/work/보고서-1130-cccc && claude "[보고서] 보고서 - chat.md를 읽고 시작해 줘"`);
 assert.equal(chatCommand({...view,chatWith:{provider:'antigravity',model:'gemini-4-neon-high',effort:'max'}}),`cd .tmgo/work/보고서-1130-cccc && agy --model gemini-4-neon-high -i "[보고서] 보고서 - chat.md를 읽고 시작해 줘"`,'agy omits conflicting --effort when --model is passed');
 assert.equal(chatCommand({...view,chatWith:{provider:'antigravity',effort:'high'}}),`cd .tmgo/work/보고서-1130-cccc && agy --effort high -i "[보고서] 보고서 - chat.md를 읽고 시작해 줘"`,'agy keeps --effort when no model is passed');
 // A request saved before the AI's name was kept (runner: true) still gets the command: the run names the AI that took it (QA 2026-11-26).
 const legacy='e'.repeat(24);p.deckRequests[legacy]={id:legacy,uid:'member',kind:'report',runner:true,recipient:'g',title:'예전 요청',execution:{model:'gpt-6.2-sol',effort:'xhigh'},run:{id:run,until:Date.now()+60000,stage:'reading'}};
 const t2={...token,runner:'codex'};p.mcpTokens.g.runner='codex';
 const db2=fakeDb({[`tmgo_projects/${PID}`]:p});await documentRun(db2,t2,{request:legacy,run,stage:'chatting'},'progress');
 assert.equal(chatCommand(jobView(db2.data.get(`tmgo_projects/${PID}`).deckRequests[legacy])),`cd ~/.tmgo-work/${legacy}-${run} && codex -m gpt-6.2-sol -c model_reasoning_effort=xhigh "[보고서] 예전 요청 - chat.md를 읽고 시작해 줘"`,'the AI, model and effort the person picked');
 assert.equal(chatCommand({id:legacy,chat:run,chatWith:{provider:'claude',model:'x; rm -rf ~'}}),`cd ~/.tmgo-work/${legacy}-${run} && claude "chat.md를 읽고 시작해 줘"`,'an odd model name is left out of the command');
 assert.equal(chatCommand({...view,chat:'../../x'}),'','only a run id makes a command');
 assert.equal(jobView({...held,run:{...held.run,stage:'writing'}}).chat,undefined,'a document the AI writes alone has no conversation');
 // The runner: the folder gets chat.md and the job file, the AI is not started, and --submit sends what the person approved.
 const {runDocumentQueue,submitChat,workRoot,workFolderName}=await import('../public/tmgo-document-runner.mjs'),{createServer}=await import('node:http'),{randomBytes}=await import('node:crypto');
 const {mkdtemp,writeFile,readFile,rm,access}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
 const temp=await mkdtemp(join(tmpdir(),'tmgo-chat-')),id=randomBytes(12).toString('hex'),claimed=randomBytes(12).toString('hex'),priorPath=process.env.PATH,calls=[];
 const dir=join(temp,'.tmgo','work',workFolderName({id,kind:'report',title:'최종 보고서'},claimed));
 await writeFile(join(temp,'codex'),`#!/usr/bin/env node\nrequire('fs').writeFileSync(${JSON.stringify(join(temp,'started'))},'1');`,{mode:0o700});
 const server=createServer((req,res)=>{if(kitResponse(req,res))return;let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{const body=JSON.parse(raw),name=body.params.name,args=body.params.arguments;calls.push({name,args,project:req.headers['x-tmgo-project']});
  const answer=name==='list_deck_requests'?JSON.stringify([{id,kind:'report',title:'최종 보고서',outline:'# 개요',brief:{format:'md'},project:PID}]):name==='get_context'?'Team context':name==='submit_deck'?'saved':JSON.stringify({run:claimed});
  res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:answer}]}}));});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port,auth={access_token:'test',expires_in:3600};
 try{
  await confirmedFolder(temp,origin,PID);process.env.PATH=temp+':'+priorPath;
  await runDocumentQueue({provider:'codex',origin,auth,cwd:temp,stateDir:temp,once:true});
  await assert.rejects(access(join(temp,'started')),'the AI is not run on its own');
  assert.ok(calls.some(c=>c.name==='progress_deck_request'&&c.args.stage==='chatting'&&/^\.tmgo\/work\//.test(c.args.workDir)),'the run says it waits for the conversation and reports its folder');
  assert.ok(!calls.some(c=>c.name==='submit_deck'),'nothing goes up before the person says so');
  const chat=await readFile(join(dir,'chat.md'),'utf8');
  assert.match(chat,/## 5\. 마치기[^\n]*올리라고 말했을 때만[\s\S]*node ~\/\.tmgo\/tmgo-runner\.mjs codex --submit[\s\S]*## 이 문서는/);assert.match(chat,/request\.json/);
  await assert.rejects(submitChat({provider:'codex',origin,auth,dir,stateDir:temp}),/AI가 요청한 형식의 결과 파일을 만들지 못했어요/,'no file yet: nothing is sent');
  await writeFile(join(dir,'result.md'),'# 최종 보고서\n\n본문');await writeFile(join(dir,'meta.json'),'{"title":"대화로 고친 보고서"}');
  await submitChat({provider:'codex',origin,auth,dir,stateDir:temp});
  const sent=calls.find(c=>c.name==='submit_deck');
  assert.deepEqual({request:sent.args.request,run:sent.args.run,type:sent.args.type,title:sent.args.title,project:sent.project},{request:id,run:claimed,type:'text/markdown',title:'대화로 고친 보고서',project:PID});
  assert.equal(Buffer.from(sent.args.data,'base64').toString(),'# 최종 보고서\n\n본문');
  await assert.rejects(submitChat({provider:'codex',origin,auth,dir:temp,stateDir:temp}),/대화하며 만드는 작업 폴더/,'only from a conversation folder');
 }finally{process.env.PATH=priorPath;server.closeAllConnections();server.close();await rm(dir,{recursive:true,force:true});await rm(temp,{recursive:true,force:true});}
});

test('the runner listens for a new job: a sign-in for its own signal, a look at once on each change, and back to looking by itself when the stream ends', async () => {
 const {listenSignals}=await import('../public/tmgo-document-runner.mjs');
 const asked=[],seen=[],states=[],stop=new AbortController();let signals=0;
 const stream=new ReadableStream({start(c){const e=new TextEncoder();c.enqueue(e.encode('event: put\ndata: {"path":"/","data":1}\n\nevent: keep-alive\ndata: null\n\n'));c.enqueue(e.encode('event: put\ndata: {"path":"/","data":2}\n\n'));c.close();}});
 const get=async(url,init={})=>{seen.push(String(url).split('?')[0]);
  if(url.endsWith('/__/firebase/init.json'))return new Response(JSON.stringify({apiKey:'k',databaseURL:'https://db.test'}));
  if(url.includes('signInWithCustomToken')){assert.equal(JSON.parse(init.body).token,'custom-token');return new Response(JSON.stringify({idToken:'id-token'}));}
  if(url.startsWith('https://db.test/runnerSignals/u1.json')){assert.match(url,/auth=id-token/);assert.equal(init.headers.accept,'text/event-stream');return new Response(stream);}
  throw Error('unexpected '+url);};
 const call=async name=>{asked.push(name);return JSON.stringify({token:'custom-token',path:'runnerSignals/u1'});};
 await listenSignals({origin:'https://x.test',call,signal:stop.signal,get,onSignal:()=>{if(++signals===2)setTimeout(()=>stop.abort(),10);},onState:on=>states.push(on)});
 assert.equal(signals,2,'each change wakes the runner; keep-alive does not');
 assert.deepEqual(asked,['runner_signal']);assert.deepEqual(states.slice(0,2),[true,false],'connected, then the stream ended');
 assert.deepEqual(seen.slice(0,3),['https://x.test/__/firebase/init.json','https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken','https://db.test/runnerSignals/u1.json']);
 // No signal from the service (an older service, or no permission): nothing is opened and the runner keeps looking by itself.
 const quiet=new AbortController();setTimeout(()=>quiet.abort(),30);const states2=[];
 await listenSignals({origin:'https://x.test',call:async()=>'null',signal:quiet.signal,get,onSignal:()=>assert.fail('no signal'),onState:on=>states2.push(on)});
 assert.ok(!states2.includes(true));
});

test('앱/터미널에서 열기: the requester asks, the runner opens its own folder for Claude/Codex/Antigravity, and no absolute path goes to the service', async () => {
 const request='c'.repeat(24),run='d'.repeat(24),p=project();
 p.deckRequests={[request]:{id:request,uid:'member',kind:'report',runner:'claude',recipient:'g',title:'최종 보고서',run:{id:run,until:Date.now()+60000,stage:'chatting',provider:'claude'}}};
 const db=fakeDb({[`tmgo_projects/${PID}`]:p});
 assert.deepEqual(await workAction('decks.openChat',{projectId:PID,request},{db,uid:'member'}),{open:{request,run,provider:'claude'}});
 await assert.rejects(workAction('decks.openChat',{projectId:PID,request},{db,uid:'owner'}),/찾지 못했어요/,'only the requester');
 p.deckRequests[request].run.provider='codex';
 assert.deepEqual(await workAction('decks.openChat',{projectId:PID,request},{db:fakeDb({[`tmgo_projects/${PID}`]:p}),uid:'member'}),{open:{request,run,provider:'codex'}});
 p.deckRequests[request].run.provider='antigravity';
 assert.deepEqual(await workAction('decks.openChat',{projectId:PID,request},{db:fakeDb({[`tmgo_projects/${PID}`]:p}),uid:'member'}),{open:{request,run,provider:'antigravity'}});
 assert.deepEqual(await workAction('decks.openChat',{projectId:PID,request,mode:'app'},{db:fakeDb({[`tmgo_projects/${PID}`]:p}),uid:'member'}),{open:{request,run,provider:'antigravity',mode:'app'}});
 assert.deepEqual(await workAction('decks.openChat',{projectId:PID,request,mode:'ide'},{db:fakeDb({[`tmgo_projects/${PID}`]:p}),uid:'member'}),{open:{request,run,provider:'antigravity',mode:'ide'}});
 p.deckRequests[request].run={...p.deckRequests[request].run,provider:'claude',stage:'writing'};await assert.rejects(workAction('decks.openChat',{projectId:PID,request},{db:fakeDb({[`tmgo_projects/${PID}`]:p}),uid:'member'}),/찾지 못했어요/,'only while it waits for the conversation');
 const {liveMirror}=await import('../functions/live.mjs'),writes=[];await liveMirror(()=>({ref:path=>({set:async v=>writes.push([path,v])})})).signal('member',{request,run,provider:'codex'});
 assert.equal(writes[0][0],'runnerSignals/member');assert.deepEqual(writes[0][1].open,{request,run,provider:'codex'});assert.ok(Math.abs(writes[0][1].at-Date.now())<5000);
 // The runner: resolves custom folders from work-dirs.json, checks against .tmgo-job.json, opens Claude URI or launches Codex/Antigravity terminal.
 const {openChatApp,openInGui,chatAppLink}=await import('../public/tmgo-document-runner.mjs'),{chatButton}=await import('../public/delegate-control.mjs');
 const {mkdtemp,mkdir,writeFile,rm}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
 const root=await mkdtemp(join(tmpdir(),'tmgo-open-')),dir=join(root,`${request}-${run}`),opened=[],launched=[],seen=new Set(),now=Date.now(),open=url=>opened.push(url),launchTerminal=async(d,prov,job)=>{launched.push({dir:d,prov,title:job.title});return true;};
 try{
  await mkdir(dir);await writeFile(join(dir,'.tmgo-job.json'),JSON.stringify({request,run,kind:'report',title:'최종 보고서',provider:'claude'}));
  assert.equal(await openChatApp({at:now,open:{request,run,provider:'claude'}},{root,stateDir:root,open,launchTerminal,seen,now}),true);
  assert.deepEqual(opened,[chatAppLink(dir,'[보고서] 최종 보고서 - chat.md를 읽고 시작해 줘')]);assert.match(opened[0],/^claude:\/\/code\/new\?q=[^&]+&folder=/);assert.equal(new URL(opened[0]).searchParams.get('folder'),dir);
  assert.equal(await openChatApp({at:now,open:{request,run,provider:'claude'}},{root,stateDir:root,open,launchTerminal,seen,now}),false,'the same press opens once');
  assert.equal(await openChatApp({at:now-600000,open:{request,run}},{root,stateDir:root,open,launchTerminal,now}),false,'an old press is not opened again');
  assert.equal(await openChatApp({at:now,open:{request:'e'.repeat(24),run}},{root,stateDir:root,open,launchTerminal,now}),false,'no such folder');
  assert.equal(await openChatApp({at:now,open:{request:'../x',run}},{root,stateDir:root,open,launchTerminal,now}),false,'ids only');
  // Repo-local folder stored in work-dirs.json opens Codex and Antigravity in terminal, or GUI when available/requested.
  const repoWork=join(root,'repo','.tmgo','work','보고서-최종-1130-cccc');
  await mkdir(repoWork,{recursive:true});
  await writeFile(join(root,'work-dirs.json'),JSON.stringify({[`${request}-${run}`]:{request,run,dir:repoWork,provider:'codex',chatting:true,at:now}}));
  await writeFile(join(repoWork,'.tmgo-job.json'),JSON.stringify({request,run,kind:'report',title:'최종 보고서',provider:'codex'}));
  const guiOpened=[],launchGui=async(d,prov,_job,opts)=>{if(prov==='codex'&&opts?.hasCodexApp===false)return false;guiOpened.push({dir:d,prov,mode:opts?.mode||''});return true;};
  assert.equal(await openChatApp({at:now+1,open:{request,run,provider:'codex'}},{root,stateDir:root,open,launchTerminal,launchGui,hasCodexApp:false,seen,now}),true);
  assert.equal(await openChatApp({at:now+2,open:{request,run,provider:'antigravity'}},{root,stateDir:root,open,launchTerminal,launchGui,seen,now}),true);
  assert.deepEqual(launched,[{dir:repoWork,prov:'codex',title:'최종 보고서'},{dir:repoWork,prov:'antigravity',title:'최종 보고서'}]);
  assert.equal(await openChatApp({at:now+3,open:{request,run,provider:'codex'}},{root,stateDir:root,open,launchTerminal,launchGui,hasCodexApp:true,seen,now}),true);
  assert.equal(await openChatApp({at:now+4,open:{request,run,provider:'antigravity',mode:'app'}},{root,stateDir:root,open,launchTerminal,launchGui,seen,now}),true);
  assert.deepEqual(guiOpened,[{dir:repoWork,prov:'codex',mode:''},{dir:repoWork,prov:'antigravity',mode:'app'}]);
  assert.equal(opened.length,1);
  // openInGui uses Antigravity IDE (since Antigravity.app ignores folder arguments), copies the starter prompt, and returns false if Antigravity IDE is absent.
  const spawned=[],copied=[];
  assert.equal(await openInGui(repoWork,'antigravity',{kind:'report',title:'최종 보고서'},{mode:'ide',platform:'darwin',hasAntigravityApp:true,hasAgyIde:true,copy:async t=>{copied.push(t);return true;},spawnImpl:(cmd,args)=>{spawned.push([cmd,args]);return {once(){},unref(){}};}}),true);
  assert.deepEqual(spawned,[['open',['-a','Antigravity IDE',repoWork]]]);
  assert.deepEqual(copied,['[보고서] 최종 보고서 - chat.md를 읽고 시작해 줘']);
  assert.equal(await openInGui(repoWork,'antigravity',{kind:'report',title:'최종 보고서'},{mode:'ide',platform:'darwin',hasAntigravityApp:true,hasAgyIde:false,copy:async()=>true,spawnImpl:()=>({once(){},unref(){}})}),false);
 }finally{await rm(root,{recursive:true,force:true});}
 const ui={t:x=>x,esc:String,icon:()=>''};
 assert.match(chatButton({id:request,chat:run,chatWith:{provider:'claude'}},ui),/data-workspace-action="open-chat-app" data-id="c{24}".*Claude 앱에서 열기/);
 assert.match(chatButton({id:request,chat:run,chatWith:{provider:'codex'}},ui),/data-workspace-action="open-chat-app" data-id="c{24}".*Codex에서 열기/);
 assert.match(chatButton({id:request,chat:run,chatWith:{provider:'antigravity'}},ui),/data-workspace-action="open-chat-app" data-id="c{24}".*Antigravity에서 열기[\s\S]*data-mode="ide".*Antigravity IDE 열기/);
});

test('a dropped request waits for reconnection before checking again', async () => {
 const {runDocumentQueue}=await import('../public/tmgo-document-runner.mjs'),{createServer}=await import('node:http'),{mkdtemp,rm}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
 const temp=await mkdtemp(join(tmpdir(),'tmgo-drop-')),stop=new AbortController();let lists=0,events;
 const server=createServer((req,res)=>{if(kitResponse(req,res))return;let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{const name=JSON.parse(raw).params.name;
  if(name==='list_deck_requests'&&++lists===1){setTimeout(()=>{events.onState(false);events.onState(true);},25);return req.socket.destroy();}
  if(name==='list_deck_requests'&&lists>=2)stop.abort();
  res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:name==='list_deck_requests'?'[]':'null'}]}}));});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const errors=[],prior=console.error;console.error=m=>errors.push(String(m));
 try{await runDocumentQueue({provider:'codex',origin:'http://127.0.0.1:'+server.address().port,auth:{access_token:'test',expires_in:3600},cwd:temp,signal:stop.signal,listen:async options=>{events=options;}});}
 finally{console.error=prior;server.closeAllConnections();server.close();await rm(temp,{recursive:true,force:true});}
 assert.equal(lists,2,'it checked once after reconnecting');assert.equal(errors.filter(m=>/팀플 요청을 확인하지 못했어요/.test(m)).length,1);
});

test('a job the person asks for signals their runner, and the signal sign-in can read only that person', async () => {
 const {SIGNAL_ACTIONS,signalUid,liveMirror}=await import('../functions/live.mjs');
 for(const a of ['discussions.ai','decks.request','decks.continue','ai.job','topics.research','mcp.setupUpdate'])assert.ok(SIGNAL_ACTIONS.includes(a),a);
 assert.equal(signalUid('abc'),'runner-abc');
 const writes=[];const live=liveMirror(()=>({ref:path=>({set:async v=>writes.push([path,typeof v])})}));await live.signal('abc');
 assert.deepEqual(writes,[['runnerSignals/abc','object']]);
 const {readFile}=await import('node:fs/promises');const rules=JSON.parse(await readFile(new URL('../firebase/database.rules.json',import.meta.url),'utf8')).rules;
 assert.equal(rules.runnerSignals.$uid['.read'],"auth != null && auth.uid === 'runner-' + $uid");assert.equal(rules.runnerSignals.$uid['.write'],undefined,'only the service writes');
 const {mcpCall}=await import('../functions/mcp.mjs');
 const p=project();p.mcpTokens={};const db=fakeDb({[`tmgo_projects/${PID}`]:p});
 const answer=await mcpCall({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'runner_signal',arguments:{}}},{db,token:{uid:'member',projectId:PID,runner:'claude',follow:true,write:true,grant:'g'},deps:{signalToken:async uid=>'token-for-'+uid},own:{}});
 assert.deepEqual(JSON.parse(answer.content[0].text),{token:'token-for-member',path:'runnerSignals/member',releasePath:'runnerRelease'});
});

test('team tools from a GitHub address, a chosen AI, the note and the script reach the job and the file', async () => {
  const {parseGithubUrl}=await import('../functions/team-ai-catalog.mjs');
  assert.deepEqual(parseGithubUrl('https://github.com/anthropics/skills/tree/main/skills/xlsx'),{repo:'anthropics/skills',ref:'main',path:'skills/xlsx'});
  assert.deepEqual(parseGithubUrl('https://github.com/heydamir/unslop.git'),{repo:'heydamir/unslop',ref:'',path:''});
  for(const bad of ['http://github.com/a/b','https://gitlab.com/a/b','https://github.com/a','https://github.com/a/b/tree','javascript:alert(1)'])assert.equal(parseGithubUrl(bad),null,bad);
  const {resolveGithub}=await import('../functions/mcp-work.mjs');
  const fake=async url=>({status:200,ok:true,json:async()=>/commits/.test(url)?{sha:'a'.repeat(40)}:{full_name:'anthropics/skills',default_branch:'main',description:'Agent Skills'}});
  assert.deepEqual(await resolveGithub('https://github.com/anthropics/skills/tree/main/skills/xlsx',fake),{repo:'anthropics/skills',ref:'a'.repeat(40),path:'skills/xlsx',description:'Agent Skills'},'pinned to the commit it points to now');
  await assert.rejects(resolveGithub('https://github.com/x/y',async()=>({status:404,ok:false})),/찾지 못했어요/);
  const {runnerConnection}=await import('../functions/ai-jobs.mjs');
  const now=Date.now(),project={},own={mcpTokens:{a:{uid:'u',runner:'claude',write:true,oauth:true,lastUsedAt:now},b:{uid:'u',runner:'codex',write:true,oauth:true,lastUsedAt:now-600000}}};
  assert.equal(runnerConnection(project,'p','u',own)?.runner,'claude','without a choice, the one that checked in last');
  assert.equal(runnerConnection(project,'p','u',own,'u:b')?.runner,'codex','the AI the person picked takes the job even if another checked in later');
  assert.equal(runnerConnection(project,'p','u',own,'u:zz'),null,'an AI that is not the person\'s is refused');
  const {documentPrompt,documentExtras}=await import('../public/tmgo-document-runner.mjs');
  const prompt=documentPrompt({kind:'ppt',title:'중간 발표',named:true,brief:{note:'문제의 실재성을 먼저',script:true,minutes:5,template:{name:'양식.pptx'}}},'pptx','result.pptx');
  assert.match(prompt,/brief\.note/);assert.match(prompt,/script\.md/);assert.match(prompt,/5분/);assert.match(prompt,/내용만 채웁니다/,'a template is filled, not rebuilt');
  assert.match(prompt,/draft\.pptx를 result\.pptx으로 복사/,'the file appears only as the last step');
  const {mkdtemp,writeFile}=await import('node:fs/promises');const {join}=await import('node:path');const {tmpdir}=await import('node:os');
  const dir=await mkdtemp(join(tmpdir(),'extras-'));await writeFile(join(dir,'meta.json'),'{"title":"AI가 지은 제목"}');await writeFile(join(dir,'script.md'),'## 1. 문제\n안녕하세요');
  assert.deepEqual(await documentExtras(dir,{title:'중간 발표',named:true,brief:{script:true}}),{title:'중간 발표',script:'## 1. 문제\n안녕하세요'},'the outline name the team gave stays');
  assert.deepEqual(await documentExtras(dir,{title:'프로젝트',brief:{}}),{title:'AI가 지은 제목',script:null},'no name given: the AI names it; no script asked: none sent');
});

test('the preview and the AI find the Korean fonts on a Mac (LibreOffice drew Linux Libertine without them)', async () => {
  const {fontConfig}=await import('../public/tmgo-document-runner.mjs');
  const xml=fontConfig('/Users/me','/tmp/c');
  for(const dir of ['/System/Library/Fonts','/Library/Fonts','/Users/me/Library/Fonts'])assert.match(xml,new RegExp(`<dir>${dir}</dir>`));
  assert.match(xml,/<cachedir>\/tmp\/c<\/cachedir>/);
  assert.equal(fontConfig('/Users/a&b','/tmp/c').includes('/Users/a&amp;b/Library/Fonts'),true,'paths are escaped');
});

test('context for one decision: the 처리 방식 under a 기능 is part of the work, what it must keep comes along, another work stops the walk',async()=>{
 const {contextBundle}=await import('../functions/mcp-context.mjs');
 const n=(role,content,from=[])=>({role,content,from,to:[],by:'u',createdAt:1});
 const p={name:'시연',mapRevision:1,mapNodes:{'added:s':n('solution','미리 주문하는 웹 앱'),'added:r':n('rule','개인정보는 저장하지 않는다',['added:s']),'added:f':n('feature','받을 시간을 정한다',['added:s']),
  'added:m':n('mechanism','정원을 넘으면 그 시간은 닫는다',['added:f']),'added:t':n('technology','Firestore 트랜잭션',['added:m']),'added:sc':n('screen','세 화면',['added:f']),'added:d':n('data','주문: 메뉴, 시간',['added:f']),
  'added:i':n('issue','피크에 정원을 넘는다',['added:m']),'added:f2':n('feature','준비되면 알린다',['added:f'])}};
 const md=contextBundle(p,'added:f');
 assert.match(md,/## 이 일에 포함\n- \[added:m\]/);
 for(const id of ['added:t','added:sc','added:d'])assert.match(md.split('## 지킬 것')[1],new RegExp(`\\[${id}\\]`),id);
 assert.match(md,/\[added:r\][^\n]*위 \[added:s\]에서/,'a rule on the 해결법 comes down');
 assert.doesNotMatch(md,/added:i|added:f2/,'an issue and another 기능 are their own work');
 assert.match(md,/결정 \[id\]로만 가리킨다/,'the context reminds not to copy discussion into the repository');
 assert.equal(contextBundle(p,'added:none'),null);
});

test('decision-scoped context keeps accepted scope on the work and its ancestors, without taking another feature scope',async()=>{
 const {contextBundle}=await import('../functions/mcp-context.mjs');
 const p=project(),n=(role,content,from)=>({role,content,from:[from],to:[],by:'owner',createdAt:1});
 p.mapNodes['added:scope']=n('feasibility','검색 범위는 제목으로 제한한다','added:f');
 p.mapNodes['added:upperScope']=n('feasibility','현재 프로젝트의 자료만 검색한다','added:s');
 p.mapNodes['added:other']=n('feature','첨부 파일 검색','added:s');
 p.mapNodes['added:otherScope']=n('feasibility','PDF 내용까지 검색한다','added:other');
 p.mapJudgments=Object.fromEntries(['added:scope','added:upperScope','added:otherScope'].map(id=>[id,{status:'confirmed'}]));
 const md=contextBundle(p,'added:f').split('## 지킬 것')[1];
 assert.match(md,/\[added:scope\][^\n]*검색 범위는 제목으로 제한한다/);
 assert.match(md,/\[added:upperScope\][^\n]*위 \[added:s\]에서/);
 assert.doesNotMatch(md,/added:otherScope|PDF 내용/);
});

test('the team\'s skills go into a job\'s folder, pinned to their commit, and the AI is told to read them',async()=>{
 const {placeSkills,skillsPrompt,prepareDocumentRuntime}=await import('../public/tmgo-document-runner.mjs');
 const {teamSkills}=await import('../functions/mcp-work.mjs');
 assert.deepEqual(teamSkills({aiTeamPackages:['unslop','inspector','ponytail']}).map(p=>p.id),['ponytail','unslop'],'skills and plugins, not harnesses');
 assert.deepEqual(teamSkills({aiTeamPackages:['docx','pptx','visual-explainer','ponytail','unslop']},{kind:'report'}).map(p=>p.id),['docx','visual-explainer'],'report jobs exclude coding plugins and pptx');
 assert.deepEqual(teamSkills({aiTeamPackages:['docx','pptx','visual-explainer','ponytail','unslop']},{kind:'ppt'}).map(p=>p.id),['pptx','visual-explainer'],'ppt jobs exclude coding plugins and docx');
 assert.match(teamSkills({aiTeamPackages:['unslop']})[0].ref,/^[0-9a-f]{40}$/);
 const {mkdtemp,mkdir,writeFile,readFile,rm,lstat}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),{execFileSync}=await import('node:child_process');
 const root=await mkdtemp(join(tmpdir(),'tmgo-skills-test-')),ref='a'.repeat(40);
 try{
  const src=join(root,'src','skills-'+ref);await mkdir(join(src,'skills','unslop'),{recursive:true});
  await writeFile(join(src,'skills','unslop','SKILL.md'),'# Unslop');await writeFile(join(src,'README.md'),'x');
  execFileSync('tar',['-czf',join(root,'a.tgz'),'-C',join(root,'src'),'skills-'+ref]);
  let asked=[];const get=async url=>{asked.push(url);return {ok:true,arrayBuffer:async()=>(await readFile(join(root,'a.tgz'))).buffer};};
  const dir=join(root,'job');await mkdir(dir);
  const skills=[{id:'unslop',name:'Unslop',repo:'heydamir/unslop',ref,path:'skills/unslop'},{id:'bad',name:'Bad',repo:'x/y',ref:'main'},{id:'up',name:'Up',repo:'x/y',ref,path:'../etc'}];
  const placed=await placeSkills(dir,skills.slice(0,1),{cache:join(root,'cache'),get});
  for(const invalid of skills.slice(1))await assert.rejects(placeSkills(dir,[invalid],{cache:join(root,'cache'),get}),/고정 원본/);
  assert.deepEqual(placed,[{id:'unslop',ref,name:'Unslop',path:join('team-skills','unslop','SKILL.md')}],'only a pinned commit and a path inside the repository');
  assert.equal(await readFile(join(dir,'team-skills','unslop','SKILL.md'),'utf8'),'# Unslop');
  assert.deepEqual(asked,['https://codeload.github.com/heydamir/unslop/tar.gz/'+ref]);
  await placeSkills(join(root,'job2'),skills.slice(0,1),{cache:join(root,'cache'),get});assert.equal(asked.length,1,'a downloaded commit is kept');
  assert.match(skillsPrompt(placed),/팀이 고른 스킬[^]*Unslop: team-skills\/unslop\/SKILL\.md/);
  assert.equal(skillsPrompt([]),'');
  // Shared document runtime installs once into cacheDir and symlinks into subsequent job directories.
  const cacheDir=join(root,'runtimes'),jobA=join(root,'jobA'),jobB=join(root,'jobB'),binDir=process.platform==='win32'?'Scripts':'bin',pyName=process.platform==='win32'?'python.exe':'python';
  let runs=0;
  const run=async(cmd,args)=>{runs++;if(cmd==='npm'||cmd==='npm.cmd'){const prefix=args[args.indexOf('--prefix')+1];await mkdir(join(prefix,'node_modules','docx'),{recursive:true});await writeFile(join(prefix,'node_modules','docx','package.json'),'{}');}else if(args.includes('venv')){const v=args.at(-1);await mkdir(join(v,binDir),{recursive:true});await writeFile(join(v,binDir,pyName),'');}};
  const envA=await prepareDocumentRuntime(jobA,[{id:'docx'}],{run,cacheDir}),firstRuns=runs;
  const envB=await prepareDocumentRuntime(jobB,[{id:'docx'}],{run,cacheDir});
  assert.equal(firstRuns,4);
  assert.equal(runs,firstRuns,'second job reuses the shared cached runtime without reinstalling');
  assert.equal((await lstat(join(jobA,'.venv'))).isSymbolicLink(),true);
  assert.equal((await lstat(join(jobB,'node_modules'))).isSymbolicLink(),true);
  assert.equal(envA.NODE_PATH,envB.NODE_PATH);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('the runner applies the team setup by itself: AGENTS.md team block and Claude Code settings, the rest kept',async()=>{
 const {applySetup,teamBlock}=await import('../public/tmgo-document-runner.mjs');
 const {mkdtemp,mkdir,writeFile,readFile,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const repo=await mkdtemp(join(tmpdir(),'tmgo-setup-test-'));
 try{
  await writeFile(join(repo,'AGENTS.md'),'# 우리 규칙\n\n기존 지침.\n');
  await mkdir(join(repo,'.claude'));await writeFile(join(repo,'.claude','settings.json'),JSON.stringify({permissions:{allow:['Bash(npm test)']},enabledPlugins:{'old@tmgo':true,'mine@else':true}}));
  const update={version:'v1',setup:{rules:{enabled:true,text:'커밋은 한국어로'},plugins:{enabled:false,text:'x'}},previous:['old'],
   packages:[{id:'unslop',name:'Unslop',repo:'heydamir/unslop',ref:'620163eedb3529d9cd23a3994ed8d287d06f760d',path:'skills/unslop'}],
   claude:{settings:{extraKnownMarketplaces:{tmgo:{source:{source:'url',url:'https://x/marketplace.json'}}},enabledPlugins:{'tmgo@tmgo':true,'unslop@tmgo':true}}}};
  await applySetup(repo,update);
  const agents=await readFile(join(repo,'AGENTS.md'),'utf8');
  assert.match(agents,/^# 우리 규칙\n\n기존 지침\.\n\n<!-- tmgo:team:start v1 -->/,'what was there stays, the block goes after it');
  assert.match(agents,/- 규칙: 커밋은 한국어로\n- 팀이 고른 도구\(고정 ref\): Unslop \(heydamir\/unslop@620163e\/skills\/unslop\)/);assert.doesNotMatch(agents,/플러그인 안내/,'what the team turned off is not written');
  const settings=JSON.parse(await readFile(join(repo,'.claude','settings.json'),'utf8'));
  assert.deepEqual(settings.permissions,{allow:['Bash(npm test)']});
  assert.deepEqual(settings.enabledPlugins,{'mine@else':true,'tmgo@tmgo':true,'unslop@tmgo':true},'a dropped team plugin is turned off; the person\'s own stay');
  assert.ok(settings.extraKnownMarketplaces.tmgo);
  await applySetup(repo,{...update,version:'v2',setup:{}});
  const again=await readFile(join(repo,'AGENTS.md'),'utf8');assert.equal(again.match(/tmgo:team:start/g).length,1,'the block is replaced, not added again');assert.match(again,/tmgo:team:start v2/);
  await writeFile(join(repo,'.claude','settings.json'),'{broken');
  await assert.rejects(applySetup(repo,update),/settings\.json을 읽지 못해/);assert.equal(await readFile(join(repo,'.claude','settings.json'),'utf8'),'{broken','a file it cannot read is left alone');
  assert.match(teamBlock({version:'v3'}),/팀이 정한 설정이 없어요/);
 }finally{await rm(repo,{recursive:true,force:true});}
});


test('opening a service project never implicitly binds the runner repository',async()=>{
 const {runDocumentQueue,readProjectFolder}=await import('../public/tmgo-document-runner.mjs');
 const {createServer}=await import('node:http'),{mkdtemp,rm}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
 const temp=await mkdtemp(join(tmpdir(),'tmgo-no-auto-bind-')),calls=[];
 const server=createServer((req,res)=>{let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{const name=JSON.parse(raw).params.name;calls.push(name);res.end(JSON.stringify({result:{content:[{text:name==='runner_project'?JSON.stringify({id:PID}):'[]'}]}}));});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 try{await runDocumentQueue({provider:'codex',origin,auth:{access_token:'test',expires_in:3600},cwd:temp,stateDir:temp,once:true});assert.equal(await readProjectFolder({dir:temp,origin}),null);assert.ok(!calls.includes('runner_project'));assert.ok(!calls.includes('request_setup'));}
 finally{server.closeAllConnections();server.close();await rm(temp,{recursive:true,force:true});}
});

test('a Python harness is not marked applied until its AI confirms runtime readiness',async()=>{
 const {runDocumentQueue}=await import('../public/tmgo-document-runner.mjs'),{TEAM_AI_CATALOG}=await import('../functions/team-ai-catalog.mjs');
 const {createServer}=await import('node:http'),{randomBytes}=await import('node:crypto'),{execFileSync}=await import('node:child_process');
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
 const temp=await mkdtemp(join(tmpdir(),'tmgo-harness-ready-')),id=randomBytes(12).toString('hex'),run=randomBytes(12).toString('hex'),calls=[];
 const priorPath=process.env.PATH,priorReport=process.env.TMGO_TEST_HARNESS_REPORT;
 execFileSync('git',['init'],{cwd:temp,stdio:'ignore'});
 await writeFile(join(temp,'codex'),`#!/usr/bin/env node\nprocess.stdin.resume();process.stdin.on('end',async()=>{await import('node:fs/promises').then(fs=>fs.writeFile('.tmgo-setup-${id}-${run}.json',process.env.TMGO_TEST_HARNESS_REPORT));console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'checked'}}));});`,{mode:0o700});
 const server=createServer((req,res)=>{if(kitResponse(req,res))return;let raw='';req.on('data',d=>raw+=d);req.on('end',()=>{
  if(req.url==='/tmgo-skill.md'){res.end('<!-- tmgo-setup v24 -->\n# 팀 결정');return;}
  if(req.url==='/tmgo-agents.md'){res.end('<!-- tmgo:start v24 -->\n## 팀 결정\n<!-- tmgo:end -->\n');return;}
  const {name,arguments:args}=JSON.parse(raw).params;calls.push({name,args});
  const answer=name==='runner_project'?{id:PID,name:'Harness trial'}:name==='list_deck_requests'?[{id,project:PID,kind:'setup',title:'Setup'}]:name==='get_setup_update'?{version:'v',setupVersion:'v24',setup:{},packages:[TEAM_AI_CATALOG['paper-orchestra']]}:name==='finish_deck_request'?{done:true}:{run};
  res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:JSON.stringify(answer)}]}}));
 });});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const runOnce=()=>runDocumentQueue({provider:'codex',origin:'http://127.0.0.1:'+server.address().port,auth:{access_token:'test',expires_in:3600},cwd:temp,stateDir:temp,once:true});
 try{
  await confirmedFolder(temp,'http://127.0.0.1:'+server.address().port,PID);
  process.env.PATH=temp+':'+priorPath;process.env.TMGO_TEST_HARNESS_REPORT=JSON.stringify({ready:false,reason:'GEMINI_API_KEY 준비가 필요해요.'});
  await assert.rejects(runOnce(),/GEMINI_API_KEY/);
  assert.ok(!calls.some(c=>c.name==='complete_setup_update'));assert.ok(calls.some(c=>c.name==='fail_deck_request'));
  process.env.TMGO_TEST_HARNESS_REPORT=JSON.stringify({ready:true,checks:{source:true}});
  await assert.rejects(runOnce(),/하네스/);assert.ok(!calls.some(c=>c.name==='complete_setup_update'));
  calls.length=0;process.env.TMGO_TEST_HARNESS_REPORT=JSON.stringify({ready:true,prepared_tools:['paper-orchestra'],checks:[{id:'paper-orchestra',source:TEAM_AI_CATALOG['paper-orchestra'].repo+'@'+TEAM_AI_CATALOG['paper-orchestra'].ref,commands:['paper_writing_cli.py --help'],requirements:Object.fromEntries(TEAM_AI_CATALOG['paper-orchestra'].setup.requirements.map(r=>[r,true]))}]});
  await runOnce();assert.deepEqual(calls.find(c=>c.name==='complete_setup_update').args,{version:'v',prepared_tools:['team-decisions','paper-orchestra']});
  assert.ok(calls.some(c=>c.name==='finish_deck_request'));
 }finally{process.env.PATH=priorPath;if(priorReport===undefined)delete process.env.TMGO_TEST_HARNESS_REPORT;else process.env.TMGO_TEST_HARNESS_REPORT=priorReport;server.closeAllConnections();server.close();await rm(temp,{recursive:true,force:true});}
});
test('the runner takes the version the service serves: a different one that passes node --check replaces its file',async()=>{
 const {replaceRunner,RUNNER_VERSION}=await import('../public/tmgo-document-runner.mjs'),{RUNNER_CURRENT,receiverOld,runnerCommand}=await import('../public/delegate-control.mjs');
 assert.equal(RUNNER_CURRENT,RUNNER_VERSION,'the service and the runner agree on the current version');
 assert.equal(receiverOld({runner:'claude',runnerVersion:'3'}),true);assert.equal(receiverOld({runner:'claude'}),true,'a runner from before versions');assert.equal(receiverOld({runner:'claude',runnerVersion:RUNNER_VERSION}),false);assert.equal(receiverOld({label:'chat'}),false);
 assert.equal(runnerCommand('codex'),'mkdir -p ~/.tmgo && curl -fsSL https://team-project-must-go-on.web.app/tmgo-document-runner.mjs -o ~/.tmgo/tmgo-runner.mjs && node ~/.tmgo/tmgo-runner.mjs codex --background','one command downloads the latest and starts it');
 const {mkdtemp,writeFile,readFile,rm,readdir}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'tmgo-self-test-')),file=join(dir,'tmgo-runner.mjs');
 const old="export async function runDocumentQueue(){return 1;}\n",next="export async function runDocumentQueue(){return 2;}\n";
 const serve=text=>async url=>({ok:url==='https://x.test/tmgo-document-runner.mjs',text:async()=>text});
 try{
  await writeFile(file,old);
  assert.equal(await replaceRunner('https://x.test',{file,source:old},{get:serve(old)}),false,'the same version: nothing to do');
  assert.equal(await replaceRunner('https://x.test',{file,source:old},{get:serve('export async function runDocumentQueue({){')}),false,'a broken file is not taken');
  assert.equal(await replaceRunner('https://x.test',{file,source:old},{get:serve('<html>오류</html>')}),false,'not a runner');
  assert.equal(await readFile(file,'utf8'),old);
  assert.equal(await replaceRunner('https://x.test',{file,source:old},{get:serve(next)}),true);
  assert.equal(await readFile(file,'utf8'),next);assert.deepEqual(await readdir(dir),['tmgo-runner.mjs'],'no leftover');
  assert.equal(await replaceRunner('https://x.test',{file,source:old},{get:serve(next)}),true,'another runner already replaced the file: this one only restarts');
  assert.equal(await replaceRunner('https://x.test',{file,source:old},{get:async()=>{throw Error('offline');}}),false);
 }finally{await rm(dir,{recursive:true,force:true});}
});


// Service callbacks are tested separately from the transport fixtures above.
test('service context review grounds questions, caches identical input, and retains the assignee answer',async()=>{
 const {checkWork}=await import('../functions/work-review.mjs');
 const wid='8'.repeat(24),path=`tmgo_projects/${PID}/workRecords/${wid}`,p=project();
 const db=fakeDb({[`tmgo_projects/${PID}`]:p,[path]:{by:'member',startedAt:1,summary:'주문 구현',items:[]}});
 let calls=0,seen;
 const inspect=async input=>{calls++;seen=input;return input.user_answer?{verdict:'continue',summary:'기존 기준대로 수정함',questions:[]}:{verdict:'ask',summary:'기술 변경 확인',questions:[{question:'팀이 정한 받아쓰기 기술을 바꿀까요?',reason:'현재 기술과 다릅니다.',quote:'Clova로 바꾼다',decision_ids:['added:t'],audience:'team'}]};};
 const a=await checkWork(db,PID,'member',{work_id:wid,content:'Clova로 바꾼다'},{inspect,model:'fixture'});
 assert.equal(a.status,'ask');assert.match(seen.team_context,/Whisper/);assert.equal(calls,1);
 assert.equal((await checkWork(db,PID,'member',{work_id:wid,content:'Clova로 바꾼다'},{inspect})).cached,true);assert.equal(calls,1);
 const b=await checkWork(db,PID,'member',{work_id:wid,content:'Whisper를 유지한다',previous_check:a.check_id,answer:'팀 기준을 유지해 주세요.'},{inspect});
 assert.equal(b.status,'continue');assert.equal(seen.user_answer,'팀 기준을 유지해 주세요.');assert.equal(db.data.get(path).inspectionAnswer.checkId,a.check_id);
 const {sourceMarkdown}=await import('../functions/mcp-sources.mjs');assert.match(sourceMarkdown(p,[{id:wid,...db.data.get(path)}],'work:'+wid),/팀 기준을 유지해 주세요/);
 await assert.rejects(checkWork(db,PID,'stranger',{work_id:wid,content:'x'},{inspect}),/팀원/);
 db.data.set('tmgo_private/member',{aiDisabledProjects:[PID]});await assert.rejects(checkWork(db,PID,'member',{work_id:wid,content:'x'},{inspect}),/꺼져/);
});

test('a failed or ungrounded review never becomes a pass, and can be retried',async()=>{
 const {checkWork,reviewResult}=await import('../functions/work-review.mjs'),wid='7'.repeat(24),p=project();
 const db=fakeDb({[`tmgo_projects/${PID}`]:p,[`tmgo_projects/${PID}/workRecords/${wid}`]:{by:'member',startedAt:1,items:[]}});
 const args={work_id:wid,content:'실제 작업'};
 assert.equal((await checkWork(db,PID,'member',args,{inspect:async()=>{throw Error('offline');}})).status,'unavailable');
 assert.equal((await checkWork(db,PID,'member',args,{})).status,'unavailable');
 assert.equal((await checkWork(db,PID,'member',args,{inspect:async()=>({verdict:'continue',summary:'현재 기준 안',questions:[]})})).status,'continue');
 for(const q of [
  {quote:'없는 내용',decision_ids:['added:f']},
  {quote:'실제 작업',decision_ids:['added:missing']},
 ])assert.throws(()=>reviewResult({verdict:'ask',summary:'확인',questions:[{question:'확인?',reason:'이유',audience:'team',...q}]},p,args.content),/Ungrounded/);
 assert.throws(()=>reviewResult({verdict:'ask',summary:'확인',questions:[]},p,args.content),/Invalid/);
 await assert.rejects(checkWork(db,PID,'member',{work_id:wid,content:'x'.repeat(60001)},{}),/60,000/);
 await assert.rejects(checkWork(db,PID,'member',{work_id:wid,content:'x',answer:'답만 있음'},{}),/함께/);
});

test('a context change or access revocation during the model call cannot yield a valid pass',async()=>{
 const {checkWork}=await import('../functions/work-review.mjs'),wid='6'.repeat(24),key=`tmgo_projects/${PID}`;
 const make=()=>fakeDb({[key]:project(),[`${key}/workRecords/${wid}`]:{by:'member',startedAt:1,items:[]}});
 const db=make(),args={work_id:wid,content:'작업'};
 const r=await checkWork(db,PID,'member',args,{inspect:async()=>{db.data.get(key).mapNodes['added:t'].content='Clova';return {verdict:'continue',summary:'통과',questions:[]};}});
 assert.equal(r.status,'context_changed');assert.equal([...db.data.keys()].filter(k=>k.includes('/workChecks/')).length,0);
 const revoked=make();await assert.rejects(checkWork(revoked,PID,'member',args,{inspect:async()=>{revoked.data.set('tmgo_private/member',{aiDisabledProjects:[PID]});return {verdict:'continue',summary:'통과',questions:[]};}}),/꺼져/);
});

test('confirmed context updates need no service model and retain the prior wording',async()=>{
 const tok='tmgo_'+'9'.repeat(48),key=`tmgo_projects/${PID}`,db=fakeDb({[key]:project(),[`tmgo_mcp_tokens/${hash(tok)}`]:{uid:'member',projectId:PID,write:true}});
 let called=0,out;const res={set(){return res;},status(){return res;},json(b){out=b;return res;},send(){return res;}};
 await handleMcpRaw({method:'POST',get:()=>`Bearer ${tok}`,body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'submit_work',arguments:{confirmation:'Clova로 바꿉시다',summary:'기술 변경 제안',claims:[{decision:'added:t',relation:'changes',text:'Clova로 바꾸자'}]}}}},res,db,{inspectWork:async()=>{called++;throw Error('must not call');}});
 assert.equal(out.result.isError,undefined);assert.equal(called,0);
 assert.equal(db.data.get(key).mapNodes['added:t'].content,'Whisper로 받아쓴다');
 const work=[...db.data.entries()].find(([k])=>k.includes('/workRecords/'))[1];assert.equal(work.items[0].status,'adopted');assert.equal(db.data.get(key).mapEdits['added:t'].personal,true);assert.equal(db.data.get(key).mapEdits['added:t'].content,'Clova로 바꾸자');assert.equal(work.contextChecked,undefined);
 assert.equal([...db.data.keys()].some(k=>k.includes('/workChecks/')),false);
});

test('an MCP review outage blocks submission, while a stale review cannot authorize changed work',async()=>{
 const {checkWork}=await import('../functions/work-review.mjs'),{submitWork,startWork}=await import('../functions/mcp-work.mjs'),wid='4'.repeat(24),key=`tmgo_projects/${PID}`;
 const db=fakeDb({[key]:project()});await startWork(db,PID,'member',{request_id:wid,decisions:['added:f'],plan:'구현'});
 const input={work_id:wid,summary:'결과',outcomes:[{decision:'added:f',result:'as_decided'}]}, {submissionContent}=await import('../functions/work-review.mjs');
 const review=await checkWork(db,PID,'member',{work_id:wid,content:submissionContent(input)},{inspect:async()=>({verdict:'continue',summary:'현재 기준',questions:[]})});
 await assert.rejects(submitWork(db,PID,'member',{...input,details:'추가 변경'},{inspection:review}),/바뀌었어요/);
 db.data.get(key).mapNodes['added:f'].content='버튼으로 주문한다';await assert.rejects(submitWork(db,PID,'member',input,{inspection:review}),/바뀌었어요/);
 assert.equal(db.data.get(`${key}/workRecords/${wid}`).submittedAt,undefined);
});

test('callbacks also review work without a declaration; one person cannot answer another standalone callback',async()=>{
 const {checkWork}=await import('../functions/work-review.mjs'),db=fakeDb({[`tmgo_projects/${PID}`]:project()});
 const first=await checkWork(db,PID,'member',{content:'Clova로 바꾼다'},{inspect:async()=>({verdict:'ask',summary:'기술 선택 확인',questions:[{question:'기술을 바꿀까요?',reason:'팀 결정과 달라요.',quote:'Clova로 바꾼다',decision_ids:['added:t'],audience:'team'}]})});
 assert.equal(first.status,'ask');assert.equal([...db.data.keys()].filter(k=>k.includes('/workRecords/')).length,0);
 await assert.rejects(checkWork(db,PID,'owner',{content:'기존 유지',previous_check:first.check_id,answer:'유지'},{inspect:async()=>({verdict:'continue',summary:'유지',questions:[]})}),/질문을 찾지/);
});

test('old check_work callers get explicit skill guidance without a model or inspection write',async()=>{
 const tok='tmgo_'+'a'.repeat(48),db=fakeDb({[`tmgo_projects/${PID}`]:project(),[`tmgo_mcp_tokens/${hash(tok)}`]:{uid:'member',projectId:PID,write:true}});
 let out;const res={set(){return res;},status(){return res;},json(b){out=b;return res;},send(){return res;}};
 await handleMcpRaw({method:'POST',get:()=>`Bearer ${tok}`,body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'check_work',arguments:{content:'기준에 맞는지 확인'}}}},res,db,{});
 const result=JSON.parse(out.result.content[0].text);assert.equal(result.reviewed,false);assert.equal(result.mode,'skill');
 assert.equal([...db.data.keys()].some(k=>k.includes('/workChecks/')),false);
});

test('담당자 먼저: team items wait with the assignee, a declared result that differs goes to the team at once, and a reworded hand-on keeps the AI text', async () => {
  const {startWork,submitWork,workAction}=await import('../functions/mcp-work.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project(),[`tmgo_private/member`]:{}});
  const started=await startWork(db,PID,'member',{decisions:['added:t'],plan:'받아쓰기를 붙인다'});
  const r=await submitWork(db,PID,'member',{work_id:started.workId,summary:'받아쓰기',outcomes:[{decision:'added:t',result:'differs',text:'Whisper 대신 Web Speech API를 썼다'}],new_judgments:[{kind:'규칙',solution:'added:s',text:'녹음은 30초까지'}]});
  const items=db.data.get(`tmgo_projects/${PID}/workRecords/${r.workId}`).items;
  const differs=items.find(i=>i.relation==='changes'),rule=items.findIndex(i=>i.type==='new');
  assert.equal(differs.forwarded,undefined,'a result that differs from a declared decision is not held');
  assert.equal(items[rule].forwarded,false,'a new team judgment waits with the assignee');
  await assert.rejects(workAction('work.forward',{projectId:PID,workId:r.workId,index:rule,text:'녹음은 1분까지'},{db,uid:'owner'}),/담당자가 팀에 올려요/);
  await workAction('work.forward',{projectId:PID,workId:r.workId,index:rule,text:'녹음은 1분까지'},{db,uid:'member'});
  const after=db.data.get(`tmgo_projects/${PID}/workRecords/${r.workId}`).items[rule];
  assert.equal(after.forwarded,true);assert.equal(after.text,'녹음은 1분까지');assert.equal(after.aiText,'녹음은 30초까지','the AI wording stays beside the assignee\'s');
  await assert.rejects(workAction('work.forward',{projectId:PID,workId:r.workId,index:rule},{db,uid:'member'}),/이미 올렸거나/);
});

test('a 관련 자료 node is evidence of the decision it hangs on, not a decision of its own', async () => {
  const p=project();p.mapNodes['added:ev']={role:'evidence',content:'| 시간 | 주문 |\n|---|---|\n| 12시 | 40 |',material:{text:'',blocks:[]},from:[],to:['added:f'],by:'owner',createdAt:2};
  assert.ok(!decisions(p).some(d=>d.id==='added:ev'));assert.ok(decisions(p).some(d=>d.id==='added:f'));
});


test('service reviews restore a unique shortened decision ID but reject invented and ambiguous suffixes',async()=>{
 const {reviewResult}=await import('../functions/work-review.mjs');const p=project(),short='a'.repeat(24);p.mapNodes['added:'+short]={role:'rule',content:'현재 규칙',from:[],to:[]};
 const raw={verdict:'ask',summary:'확인',questions:[{question:'유지할까요?',reason:'규칙과 다름',quote:'변경',decision_ids:[short],audience:'team'}]};
 assert.deepEqual(reviewResult(raw,p,'변경').questions[0].decision_ids,['added:'+short]);
 p.mapNodes['other:'+short]={role:'rule',content:'다른 규칙',from:[],to:[]};assert.throws(()=>reviewResult(raw,p,'변경'),/Ungrounded/);
 raw.questions[0].decision_ids=['b'.repeat(24)];assert.throws(()=>reviewResult(raw,p,'변경'),/Ungrounded/);
});


test('the advertised MCP flow is context reading and review, with no start or finish registration',async()=>{
 const tok='tmgo_'+'3'.repeat(48),p=project(),key=`tmgo_projects/${PID}`,db=fakeDb({[key]:p,[`tmgo_mcp_tokens/${hash(tok)}`]:{uid:'member',projectId:PID,write:true}});
 const send=async(method)=>{let out;const res={set(){return res;},status(){return res;},json(b){out=b;return res;},send(){return res;}};await handleMcp({method:'POST',get:()=>`Bearer ${tok}`,body:{jsonrpc:'2.0',id:1,method,params:{}}},res,db,{});return out.result;};
 const listing=(await send('tools/list')).tools.map(t=>t.name);assert.ok(listing.includes('get_context')&&listing.includes('submit_work')&&!listing.includes('check_work'));assert.ok(!listing.includes('start_work')&&!listing.includes('finish_work'));
 assert.match((await send('initialize')).instructions,/작업 시작 선언·진행률·완료 등록은 요구하지 않는다/);
 const {reviewContext}=await import('../functions/work-review.mjs'),{contextMarkdown,contextBundle}=await import('../functions/mcp-context.mjs');const before=reviewContext(p);
 p.mapImplemented={'added:f':[{workId:'trial',summary:'미적용 패치',by:'member',at:1}]};p.workRevision=10;
 assert.equal(reviewContext(p),before,"logging work must not change or invalidate semantic context");
 assert.doesNotMatch(contextMarkdown(p),/구현됨/);assert.doesNotMatch(contextBundle(p,'added:f'),/구현됨/);
});

test('all confirmed judgment kinds and changes reflect immediately, with source reasoning retained',async()=>{
 const {submitWork}=await import('../functions/mcp-work.mjs'),{contextSync}=await import('../functions/mcp-sources.mjs');const key=`tmgo_projects/${PID}`,db=fakeDb({[key]:project()});
 const input={request_id:'7'.repeat(24),confirmation:'문제와 기준은 이렇게 하고 기술은 Clova로 바꿉시다',summary:'판단 갱신',claims:[{decision:'added:t',relation:'changes',text:'Clova로 받아쓴다',reason:'한국어 메뉴 인식'}],new_judgments:[{kind:'problem',text:'주문 누락이 생긴다',solution:null},{kind:'확인 방법',text:'실제 주문 30개로 누락을 잰다',solution:'added:s'}]};
 const result=await submitWork(db,PID,'member',input,{requireConfirmation:true});assert.ok(result.items.every(it=>it.status==='adopted'&&it.personal));
 const p=db.data.get(key);assert.equal(p.mapEdits['added:t'].uid,'member');assert.equal(p.mapEdits['added:t'].reason,'한국어 메뉴 인식');assert.equal(p.mapNodes['added:t'].content,'Whisper로 받아쓴다');
 const ds=decisions(p);assert.ok(ds.some(d=>d.text==='주문 누락이 생긴다'&&d.personal));assert.ok(ds.some(d=>d.text==='실제 주문 30개로 누락을 잰다'&&d.personal));assert.ok(ds.some(d=>d.id==='added:t'&&d.text==='Clova로 받아쓴다'&&d.personal));
 const files=contextSync(p,[],{}).files;assert.match(Object.values(files).join('\n'),/Clova로 받아쓴다/);
 await assert.rejects(submitWork(db,PID,'member',{summary:'대기 질문',confirmation:'아직 정하지 않았어요',claims:[{decision:'added:t',relation:'questions',text:'바꿀까요?'}]},{requireConfirmation:true}),/답을 기다리는 질문/);
 await assert.rejects(submitWork(db,PID,'stranger',input,{requireConfirmation:true}),/팀원/);
});

test('a confirmed change from an older decision version is rejected before changing context',async()=>{
 const {submitWork}=await import('../functions/mcp-work.mjs'),{version}=await import('../functions/mcp-topic.mjs'),p=project(),key=`tmgo_projects/${PID}`,db=fakeDb({[key]:p});
 const input={confirmation:'Clova로 바꿉시다',summary:'변경',based_on:[{decision:'added:t',version:version('지금은 없는 이전 결정')}],claims:[{decision:'added:t',relation:'changes',text:'Clova로 받아쓴다'}]};
 await assert.rejects(submitWork(db,PID,'member',input,{requireConfirmation:true}),/근거 결정이 바뀌었어요/);assert.equal(db.data.get(key).mapEdits,undefined);assert.equal([...db.data.keys()].some(k=>k.includes('/workRecords/')),false);
});

test('a teammate continues a result: the runner gets that version and its working context, and what comes back is the next version',async()=>{
  const {createHash}=await import('node:crypto'),{oauthAction}=await import('../functions/mcp-oauth.mjs'),{submitDeck}=await import('../functions/decks.mjs');
  const {deckRequests}=await import('../functions/mcp-work.mjs');
  const db=fakeDb({[`tmgo_projects/${PID}`]:project(),'tmgo_private/member':{activeProject:PID}}),files=new Map();
  const bucket={file:path=>({save:async b=>{files.set(path,Buffer.from(b));},getMetadata:async()=>files.has(path)?[{size:files.get(path).length}]:[null],download:async()=>[files.get(path)],delete:async()=>{files.delete(path);}})};
  const http=async(method,path,{body,query,auth,pin}={})=>{const out={status:0,body:null};const res={set(){return res;},type(){return res;},status(c){out.status=c;return res;},json(b){out.body=b;return res;},send(b){out.body=b;return res;},redirect(c,u){out.status=c;out.location=u;return res;}};
    await handleMcp({method,path,body,query,get:h=>h==='authorization'?(auth?`Bearer ${auth}`:''):h==='x-tmgo-project'?pin||'':''},res,db,{bucket:()=>bucket});return out;};
  const redirect='http://127.0.0.1:5555/tmgo',client=(await http('POST','/mcp/register',{body:{client_name:'Claude Code · 내 AI 연결',redirect_uris:[redirect]}})).body.client_id;
  const verifier='v'.repeat(50),challenge=createHash('sha256').update(verifier).digest('base64url');
  const ask=async()=>new URL((await http('GET','/mcp/authorize',{query:{client_id:client,redirect_uri:redirect,response_type:'code',code_challenge:challenge,code_challenge_method:'S256',scope:'read write',document_runner:'claude'}})).location).searchParams.get('mcp_authorize');
  const code=new URL((await oauthAction('mcp.approve',{requestId:await ask(),projectId:'follow',write:true},{db,uid:'member'})).redirect).searchParams.get('code');
  const tok=(await http('POST','/mcp/token',{body:{grant_type:'authorization_code',code,code_verifier:verifier,client_id:client,redirect_uri:redirect}})).body;
  const tool=async(name,args={})=>{const r=(await http('POST','/mcp',{auth:tok.access_token,pin:PID,body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}})).body;if(r.error||r.result.isError)throw Error(r.error?.message||r.result.content[0].text);return r.result.content[0].text;};
  const pptx='application/vnd.openxmlformats-officedocument.presentationml.presentation',data=Buffer.from('PK v1').toString('base64');
  // A continued request names its format, so what comes back is checked as a real deck.
  const {default:JSZip}=await import('../functions/node_modules/jszip/lib/index.js');
  const deck=async n=>{const z=new JSZip();z.file('ppt/presentation.xml','<p/>');z.file('ppt/slides/slide1.xml',`<s>${n}</s>`);return (await z.generateAsync({type:'nodebuffer'})).toString('base64');};
  // The owner's AI made version 1, with the request it read, its plan and what changed.
  await assert.rejects(submitDeck(db,PID,'owner',{title:'중간발표',type:pptx,data,bundle:{secrets:'x'}},{bucket}),/request, plan, changes/);
  const v1=(await submitDeck(db,PID,'owner',{title:'중간발표',type:pptx,data,bundle:{request:JSON.stringify({outline:'# 중간발표\n## 1. 문제'}),plan:'# 계획\n- 기억할 한 문장',changes:'- 표지를 넣었다'}},{bucket})).deckId;
  const first=db.data.get(`tmgo_projects/${PID}`).decks[v1];
  assert.deepEqual(Object.keys(first.bundle),['request','plan','changes']);assert.equal(files.get(first.bundle.changes).toString(),'- 표지를 넣었다');assert.equal(first.version,undefined,'a first result needs no number');
  // Another teammate continues from it on their own runner; a runner older than 11 does not take it.
  await assert.rejects(workAction('decks.continue',{projectId:PID,deckId:'0'.repeat(16)},{db,uid:'member'}),/찾지 못했/);
  const {id}=await workAction('decks.continue',{projectId:PID,deckId:v1},{db,uid:'member'});
  assert.equal((await workAction('decks.continue',{projectId:PID,deckId:v1},{db,uid:'member'})).id,id,'one waiting request per version per person');
  const job=db.data.get(`tmgo_projects/${PID}`).deckRequests[id];
  assert.deepEqual([job.from,job.target,job.kind,job.brief.format,job.named,job.outlineId],[v1,'result:'+v1,'ppt','pptx',true,undefined],'not the slide tab\'s own request');
  assert.deepEqual(JSON.parse(await tool('list_deck_requests',{kinds:['ppt','report']})),[]);
  const [listed]=JSON.parse(await tool('list_deck_requests',{kinds:['ppt','report'],continues:true}));
  assert.deepEqual(listed.previous,{id:v1,version:1,title:'중간발표'});
  assert.deepEqual(listed.files.map(f=>[f.role,f.name]),[['previous','draft.pptx'],['request','request.json'],['plan','plan.md'],['changes','changes.md']]);
  const got=await http('GET',new URL(listed.files[0].url).pathname);assert.equal(got.status,200);assert.equal(got.body.toString(),'PK v1','the link serves that version\'s file');
  assert.equal(deckRequests(db.data.get(`tmgo_projects/${PID}`),'member','',false).some(r=>r.id===id),false,'a plugin AI does not get a runner\'s job');
  const {run}=JSON.parse(await tool('claim_deck_request',{request:id}));
  const out=await tool('submit_deck',{request:id,run,title:'중간발표',type:pptx,data:await deck(2),bundle:{changes:'- 표지를 넣었다\n## 버전 1에서 이어서\n- 제목을 줄였다'}});
  assert.match(out,/올렸어요/);
  const p=db.data.get(`tmgo_projects/${PID}`),v2=Object.entries(p.decks).find(([k])=>k!==v1);
  assert.deepEqual([v2[1].root,v2[1].version,v2[1].parent,v2[1].by],[v1,2,v1,'member']);assert.equal(p.deckLines[v1],2);assert.equal(p.deckRequests[id],undefined);
  // A second line from version 1 again is version 3 of the same line, not a second version 2.
  const again=(await workAction('decks.continue',{projectId:PID,deckId:v1},{db,uid:'member'})).id,second=JSON.parse(await tool('claim_deck_request',{request:again})).run;
  await tool('submit_deck',{request:again,run:second,title:'중간발표',type:pptx,data:await deck(3)});
  const v3=Object.values(db.data.get(`tmgo_projects/${PID}`).decks).find(d=>d.version===3);assert.ok(v3&&v3.parent===v1&&v3.root===v1);
  await assert.rejects(submitDeck(db,PID,'owner',{title:'요약',type:'application/pdf',data:Buffer.from('%PDF-1').toString('base64')},{bucket}).then(r=>workAction('decks.continue',{projectId:PID,deckId:r.deckId},{db,uid:'member'})),/이어서 작업할 수 있어요/,'a PDF is not continued');
});

test('the runner readies a conversation on the version it continues and sends the working context up with the file',async()=>{
  const {writeDocument,workingContext}=await import('../public/tmgo-document-runner.mjs'),{mkdtemp,readFile,writeFile,readdir}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
  const home=await mkdtemp(join(tmpdir(),'tmgo-continue-')),before={HOME:process.env.HOME,fetch:globalThis.fetch},origin='https://example.test';
  const served={['1'.repeat(48)]:'PK v2',['2'.repeat(48)]:JSON.stringify({outline:'# 중간발표\n## 1. 문제',context:'옛 결정'}),['3'.repeat(48)]:'# 계획',['4'.repeat(48)]:'- 표지를 넣었다'};
  process.env.HOME=home;globalThis.fetch=async url=>{if(new URL(url).pathname==='/tmgo-document-kit-v1.json')return new Response(documentKitFixture);const b=served[new URL(url).pathname.split('/').at(-1)];return {ok:b!=null,arrayBuffer:async()=>new TextEncoder().encode(b).buffer};};
  try{
    const link=(role,name,k)=>({role,name,url:`${origin}/mcp/file/${k.repeat(48)}`});
    const request={id:'a'.repeat(24),kind:'ppt',title:'중간발표',named:true,outline:'',brief:{format:'pptx'},previous:{id:'b'.repeat(16),version:2,title:'중간발표'},files:[link('previous','draft.pptx','1'),link('request','request.json','2'),link('plan','plan.md','3'),link('changes','changes.md','4')]};
    const calls=[],live={};
    assert.equal(await writeDocument(origin,'claude',request,'# 지금 팀 결정','c'.repeat(24),async(n,a)=>{calls.push([n,a]);return '{}';},undefined,live,{prepareRuntime:async()=>({})}),'chat','a continued PPT is made in conversation too');
    const dir=live.dir,names=await readdir(dir);
    assert.deepEqual(names.filter(n=>!n.startsWith('.')).sort(),['changes.md','chat.md','document-kit','draft.pptx','plan.md','request.json'],'the version to edit, its plan and changes; no second request file');
    assert.equal(await readFile(join(dir,'draft.pptx'),'utf8'),'PK v2');
    const read=JSON.parse(await readFile(join(dir,'request.json'),'utf8'));
    assert.deepEqual([read.outline,read.context,read.previous.version],['# 중간발표\n## 1. 문제','# 지금 팀 결정',2],'the outline it was made from, the decisions as they are now');
    const chat=await readFile(join(dir,'chat.md'),'utf8');assert.match(chat,/버전 2 파일입니다\. 처음부터 다시 만들지 말고/);assert.match(chat,/## 버전 2에서 이어서/);assert.match(chat,/changes\.md 맨 아래에/);
    assert.deepEqual(calls.map(c=>c[1].stage),['chatting']);
    await writeFile(join(dir,'changes.md'),'- 표지를 넣었다\n## 버전 2에서 이어서\n- 제목을 줄였다');await writeFile(join(dir,'secret.txt'),'x');
    const bundle=await workingContext(dir);assert.deepEqual(Object.keys(bundle),['request','plan','changes'],'only these three files go up');assert.match(bundle.changes,/제목을 줄였다/);
  }finally{process.env.HOME=before.HOME;globalThis.fetch=before.fetch;}
});

test('results of one line are one card: the newest version on top, the older ones folded, each with its working context',async()=>{
  const {deckResultCards,CONTINUABLE}=await import('../public/slide-composer.mjs'),{CONTINUABLE:server}=await import('../functions/decks.mjs');
  assert.deepEqual(CONTINUABLE,server,'the screen and the server continue the same formats');
  const t=(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc=String,icon=n=>`<i>${n}</i>`,file=n=>({path:`p/${n}.pptx`,name:'중간.pptx',type:'pptx'});
  const decks={a:{title:'중간',by:'u',createdAt:1,file:file('a'),bundle:{changes:'p/a-changes.md'}},b:{title:'중간',by:'v',createdAt:3,root:'a',version:2,parent:'a',file:file('b')},c:{title:'중간',by:'v',createdAt:4,root:'a',version:3,parent:'a',file:file('c')},d:{title:'기말',by:'u',createdAt:2,file:{path:'p/d.pdf',name:'기말.pdf',type:'application/pdf'}}};
  const slots=[],html=deckResultCards(decks,{members:[{uid:'u',name:'민지'},{uid:'v',name:'도윤'}],t,esc,icon,slot:(kind,id,latest)=>{slots.push([kind,id,latest]);return `[slot ${id}]`;}});
  assert.equal((html.match(/<article/g)||[]).length,2,'one card per line');
  assert.ok(html.indexOf('data-deck-line="a"')<html.indexOf('data-deck-line="d"'),'the line with the newest version first');
  assert.match(html,/버전 3[^]*버전 1에서 이어서[^]*\[slot c\][^]*이전 버전 2개[^]*버전 2[^]*버전 1/,'v3 on top says it came from v1; v2 and v1 folded below');
  assert.match(html,/data-workspace-action="deck-context"[^>]*data-changes="p\/a-changes\.md"/);
  assert.deepEqual(slots,[['ppt','b',false],['ppt','a',false],['ppt','c',true]],'a PDF is not continued');
  assert.doesNotMatch(deckResultCards(decks,{members:[],t,esc,icon}),/slot/,'no hand-off where the host gives none');
});


test('runners discover live local CLI models, report them via runner_models, and the picker and validator honor them',async()=>{
  const {parseAgyModels,parseCodexModels,resolveAgyModel,discoverModels,documentCommand}=await import('../public/tmgo-document-runner.mjs');
  const {executionInput}=await import('../functions/ai-jobs.mjs');
  const {mineConnections}=await import('../functions/mcp-work.mjs');
  const {setReceivers,delegateOptions,chosenInput}=await import('../public/delegate-control.mjs');
  const agyOut='\r⠋ Fetching available models...\rgemini-4-neon-high\tGemini 4 Neon (High)\ngemini-4-neon-xhigh\tGemini 4 Neon (XHigh)\ngemini-4-neon-low              Gemini 4 Neon (Low)\ngemini-pro-orchestrator-neon\tOrchestrator (Neon)\nclaude-opus-5-5-high\tClaude Opus 5.5 (High)\nclaude-opus-5-5-medium         Claude Opus 5.5 (Medium)\n';
  const parsed=parseAgyModels(agyOut);
  assert.deepEqual(parsed.models,[{id:'gemini-4-neon-high',label:'Gemini 4 Neon'},{id:'gemini-pro-orchestrator-neon',label:'Orchestrator (Neon)'},{id:'claude-opus-5-5-high',label:'Claude Opus 5.5'}]);
  assert.equal(resolveAgyModel('gemini-4-neon-high','xhigh',new Set(parsed.raw)),'gemini-4-neon-xhigh');
  assert.equal(resolveAgyModel('gemini-4-neon-high','max',new Set(parsed.raw)),'gemini-4-neon-xhigh');
  assert.equal(resolveAgyModel('gemini-pro-orchestrator-neon','high',new Set(parsed.raw)),'gemini-pro-orchestrator-neon');
  const liveAgy=await discoverModels('antigravity',{exec:async()=>agyOut});
  assert.deepEqual(liveAgy,parsed.models);
  const [,agyArgs]=documentCommand('antigravity',{model:'gemini-4-neon-high',effort:'max'},'/tmp/w',{prompt:'hi'});
  assert.ok(agyArgs.includes('gemini-4-neon-xhigh')&&!agyArgs.includes('--effort'),'agy resolves nearest effort into model id and omits conflicting --effort');
  const [,orchArgs]=documentCommand('antigravity',{model:'gemini-pro-orchestrator-neon',effort:'high'},'/tmp/w',{prompt:'hi'});
  assert.ok(orchArgs.includes('gemini-pro-orchestrator-neon')&&!orchArgs.includes('--effort'),'agy omits unsupported --effort on orchestrator models');
  const codexParsed=parseCodexModels({models:[{slug:'gpt-6.2-sol',display_name:'GPT-6.2-Sol',visibility:'list',supported_in_api:true},{slug:'gpt-reserve',display_name:'GPT-Reserve',visibility:'hide',supported_in_api:true},{slug:'gpt-6.1-terra',display_name:'GPT-6.1 Terra',visibility:'list'}]});
  assert.deepEqual(codexParsed,[{id:'gpt-6.2-sol',label:'GPT-6.2-Sol'},{id:'gpt-6.1-terra',label:'GPT-6.1 Terra'}]);

  const tok='tmgo_'+'d'.repeat(48),grant='grant-agy',db=fakeDb({[`tmgo_projects/${PID}`]:project(),[`tmgo_private/owner`]:{activeProject:PID,mcpTokens:{[grant]:{label:'Antigravity',write:true,createdAt:1,oauth:true,follow:true,runner:'antigravity'}}},[`tmgo_mcp_tokens/${hash(tok)}`]:{uid:'owner',grant,follow:true,write:true,runner:'antigravity'}});
  let out;const res={set(){return res;},status(){return res;},json(b){out=b;return res;},send(){return res;}};
  await handleMcpRaw({method:'POST',get:()=>`Bearer ${tok}`,body:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'runner_models',arguments:{models:liveAgy}}}},res,db,{});
  assert.deepEqual(JSON.parse(out.result.content[0].text),{count:3});
  const own=db.data.get('tmgo_private/owner');
  const mine=mineConnections(db.data.get(`tmgo_projects/${PID}`),'owner',own);
  assert.deepEqual(mine[0].models,liveAgy);
  assert.deepEqual(executionInput({model:'claude-opus-5-5-high',effort:'high'},'antigravity',mine[0].models),{model:'claude-opus-5-5-high',effort:'high'});
  assert.throws(()=>executionInput({model:'not-offered'},'antigravity',mine[0].models),/쓸 수 있는 모델/);

  setReceivers([{...mine[0],lastUsedAt:Date.now()}]);
  const html=delegateOptions(null,{t:s=>s,esc:String,icon:()=>''});
  assert.match(html,/Gemini 4 Neon[\s\S]*Orchestrator \(Neon\)[\s\S]*Claude Opus 5\.5/);
  assert.equal(chosenInput().model,'gemini-4-neon-high');
});


test('mcp.runnerUpdate sends a direct update signal for the caller own connected runner',async()=>{
  const {handleWorkspace}=await import('../functions/workspace.mjs');
  const db=fakeDb({
    'tmgo_profiles/owner':{name:'Owner',completedAt:1},
    'tmgo_profiles/stranger':{name:'Stranger',completedAt:1},
    'tmgo_private/owner':{mcpTokens:{g1:{label:'Antigravity',runner:'antigravity',write:true}}},
  });
  const signals=[];
  const res=await handleWorkspace({auth:{uid:'owner'},data:{action:'mcp.runnerUpdate',input:{},expectedUid:'owner'}},db,{live:{signal:async(uid,payload)=>signals.push([uid,payload])}});
  assert.deepEqual(res,{update:true});
  assert.deepEqual(signals,[['owner',{update:true}]]);
  await assert.rejects(handleWorkspace({auth:{uid:'stranger'},data:{action:'mcp.runnerUpdate',input:{},expectedUid:'stranger'}},db,{}),/실행기가 없어요/);
});

test('workLocation uses bound repo .tmgo/work with readable name and flushReadyChats uploads sandboxed results',async()=>{
  const {workLocation,submitChat,flushReadyChats}=await import('../public/tmgo-document-runner.mjs');
  const {mkdtemp,mkdir,writeFile,readFile,rm}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
  const temp=await mkdtemp(join(tmpdir(),'tmgo-flush-')),repo=join(temp,'team-repo'),stateDir=join(temp,'state'),fallback=join(temp,'home-work');
  const id='a1'.repeat(12),run='b2'.repeat(12);
  try{
    await mkdir(repo,{recursive:true});
    const {setProjectFolder}=await import('../public/tmgo-document-runner.mjs');const {execFileSync}=await import('node:child_process');execFileSync('git',['init','-q'],{cwd:repo});await setProjectFolder({dir:stateDir,origin:'https://example.invalid',project:PID,path:repo});
    const inRepo=await workLocation(id,{run,repo,kind:'report',title:'최종 보고서',now:new Date(2026,10,30)});
    assert.equal(inRepo.display,'.tmgo/work/보고서-최종-보고서-1130-a1a1');
    assert.equal(inRepo.dir,join(repo,'.tmgo','work','보고서-최종-보고서-1130-a1a1'));
    assert.equal(await readFile(join(repo,'.tmgo','.gitignore'),'utf8'),'*\n');

    const offRepo=await workLocation(id,{run,root:fallback,kind:'ppt',title:'중간발표',now:new Date(2026,10,30)});
    assert.equal(offRepo.display,'~/.tmgo-work/발표-중간발표-1130-a1a1');

    await mkdir(inRepo.dir,{recursive:true});
    await writeFile(join(inRepo.dir,'.tmgo-job.json'),JSON.stringify({request:id,run,project:PID,format:'md',kind:'report',title:'최종 보고서',provider:'codex'}));
    await writeFile(join(inRepo.dir,'result.md'),'# 완성본');
    await writeFile(join(inRepo.dir,'meta.json'),'{"title":"팀 보고서"}');

    const realFetch=globalThis.fetch;
    globalThis.fetch=async()=>{throw Object.assign(TypeError('fetch failed'),{cause:{code:'ENOTFOUND'}});};
    try{
      const queued=await submitChat({provider:'codex',origin:'https://example.invalid',dir:inRepo.dir,stateDir,auth:{access_token:'t',expires_in:3600}});
      assert.deepEqual(queued,{queued:true});
    }finally{globalThis.fetch=realFetch;}

    await mkdir(stateDir,{recursive:true});
    await writeFile(join(stateDir,'work-dirs.json'),JSON.stringify({[`${id}-${run}`]:{request:id,run,project:PID,provider:'codex',format:'md',dir:inRepo.dir,chatting:true,at:Date.now()}}));
    const uploaded=[];
    const remaining=await flushReadyChats({provider:'codex',origin:'https://example.invalid',stateDir,settleMs:60000,call:async(name,args,project)=>{uploaded.push({name,stage:args.stage,title:args.title,project});return 'ok';}});
    assert.equal(remaining,0);
    assert.deepEqual(uploaded,[{name:'progress_deck_request',stage:'uploading',title:undefined,project:PID},{name:'submit_deck',stage:undefined,title:'팀 보고서',project:PID}]);
    // Second pass skips already-submitted job without re-uploading.
    const second=await flushReadyChats({provider:'codex',origin:'https://example.invalid',stateDir,call:async()=>{throw Error('should not re-upload');}});
    assert.equal(second,0);
  }finally{await rm(temp,{recursive:true,force:true});}
});

test('selective setupUpdate filters connections, targets, packages, and rules and stops re-prompting intentionally skipped skills',async()=>{
  const {handleWorkspace}=await import('../functions/workspace.mjs');
  const {setupUpdate}=await import('../functions/mcp-work.mjs');
  const project={id:PID,ownerId:'owner',memberIds:['owner'],name:'팀플',aiTeamPackages:['pptx','docx'],aiTeamSetup:{rules:{enabled:true,text:'테스트 먼저'}},workRevision:1,mcpTokens:{t1:{uid:'owner',label:'Claude Code',runner:'claude',write:true,lastUsedAt:100},t2:{uid:'owner',label:'Antigravity IDE',runner:'antigravity',write:true,lastUsedAt:200}}};
  const own={mcpTokens:{},aiSetupApplied:{}};
  const d=fakeDb({[`tmgo_projects/${PID}`]:project,'tmgo_profiles/owner':{name:'Owner',completedAt:1},'tmgo_private/owner':own});
  const updated=await handleWorkspace({auth:{uid:'owner'},data:{action:'mcp.setupUpdate',expectedUid:'owner',input:{projectId:PID,connections:['t2'],packages:['pptx'],includeRules:false}}},d);
  assert.deepEqual(updated.setupUpdate.appliedPackages,[]);
  const updatedOwn=(await d.doc('tmgo_private/owner').get()).data();
  const fetched=JSON.parse((await mcpCall({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'get_setup_update',arguments:{version:updated.setupUpdate.version}}},{db:d,token:{uid:'owner',projectId:PID,write:true},own:updatedOwn})).content[0].text);
  assert.deepEqual(fetched.packages.map(p=>p.id),['pptx']);
  assert.deepEqual(fetched.targets,['agents']);
  assert.equal(fetched.includeRules,false);
  assert.equal(fetched.claude,undefined);
  await mcpCall({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'complete_setup_update',arguments:{version:updated.setupUpdate.version,prepared_tools:['team-decisions','pptx']}}},{db:d,token:{uid:'owner',projectId:PID,write:true},own:updatedOwn});
  const after=setupUpdate((await d.doc(`tmgo_projects/${PID}`).get()).data(),(await d.doc('tmgo_private/owner').get()).data(),PID);
  assert.equal(after.applied,true);
  assert.deepEqual(after.appliedPackages,['pptx']);
  assert.deepEqual(after.appliedTargets,['agents']);
  assert.deepEqual(after.changes.added,[]);
  assert.equal(after.changes.rules,true);

  const {repositorySkills}=await import('../public/tmgo-document-runner.mjs');
  const {mkdtemp,rm}=await import('node:fs/promises'),{existsSync}=await import('node:fs'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
  const repo=await mkdtemp(join(tmpdir(),'tmgo-targets-'));
  try{
    await repositorySkills(repo,[],{targets:['agents'],core:'# Team',setupVersion:'v1'});
    assert.equal(existsSync(join(repo,'.agents','skills','tmgo-team-decisions','SKILL.md')),true);
    assert.equal(existsSync(join(repo,'.claude','skills','tmgo-team-decisions','SKILL.md')),false);
  }finally{await rm(repo,{recursive:true,force:true});}

  const {runTimeline}=await import('../public/slide-composer.mjs');
  const waiting=runTimeline({kind:'report',running:true,detail:'Antigravity'},s=>s);
  assert.match(waiting,/<li class="is-waiting">[\s\S]*결과물에 올라옴/);
  assert.doesNotMatch(waiting,/<li class="is-active">/);
  const uploading=runTimeline({kind:'report',running:true,stage:'uploading',detail:'Antigravity'},s=>s);
  assert.match(uploading,/<li class="is-active">[\s\S]*결과물에 올리는 중이에요/);
});

test('decks.continue with branch:true starts a separate deliverable line and decks.delete enforces permissions and removes storage files',async()=>{
  const {submitDeck}=await import('../functions/decks.mjs');
  const {documentRun}=await import('../functions/mcp-work.mjs');
  const {handleWorkspace}=await import('../functions/workspace.mjs');
  const {default:JSZip}=await import('../functions/node_modules/jszip/lib/index.js');
  const z=new JSZip();z.file('ppt/presentation.xml','<p/>');z.file('ppt/slides/slide1.xml','<s>1</s>');
  const data=(await z.generateAsync({type:'nodebuffer'})).toString('base64');
  const files=new Map(),bucket={file:path=>({save:async b=>{files.set(path,Buffer.from(b));},delete:async()=>{files.delete(path);}})};
  const proj={...project(),memberIds:['owner','member','other'],mcpTokens:{m1:{uid:'member',label:'Claude Code',runner:'claude',write:true,lastUsedAt:100}}};
  const d=fakeDb({[`tmgo_projects/${PID}`]:proj,'tmgo_profiles/owner':{name:'Owner',completedAt:1},'tmgo_profiles/member':{name:'Member',completedAt:1},'tmgo_profiles/other':{name:'Other',completedAt:1},'tmgo_private/member':{mcpTokens:{}}});
  const pptx='application/vnd.openxmlformats-officedocument.presentationml.presentation';
  const v1=(await submitDeck(d,PID,'member',{title:'원본 발표',type:pptx,data,bundle:{changes:'- 초안'},slides:[Buffer.from('PNG').toString('base64')]},{bucket})).deckId;
  const branched=await workAction('decks.continue',{projectId:PID,deckId:v1,branch:true},{db:d,uid:'member'});
  const job=d.data.get(`tmgo_projects/${PID}`).deckRequests[branched.id];
  assert.equal(job.branch,true);assert.equal(job.from,v1);
  // Queue a second branched run is deduplicated, distinct from a normal continuation on the same version.
  const cont=await workAction('decks.continue',{projectId:PID,deckId:v1},{db:d,uid:'member'});
  assert.notEqual(cont.id,branched.id);
  const run=await documentRun(d,{uid:'member',projectId:PID,grant:'m1',runner:'claude',write:true},{request:branched.id},'claim');
  const bDeck=(await submitDeck(d,PID,'member',{request:branched.id,run,title:'분기 발표',type:pptx,data},{bucket,recipient:'m1',runner:true})).deckId;
  const pAfter=d.data.get(`tmgo_projects/${PID}`);
  assert.equal(pAfter.decks[bDeck].root,undefined);
  assert.equal(pAfter.decks[bDeck].version,undefined);
  assert.deepEqual(pAfter.decks[bDeck].branchedFrom,{id:v1,title:'원본 발표',version:1});
  assert.equal(pAfter.deckLines?.[v1],undefined);

  // Another member cannot delete someone else's deliverable, but author and project owner can.
  await assert.rejects(handleWorkspace({auth:{uid:'other'},data:{action:'decks.delete',expectedUid:'other',input:{projectId:PID,deckId:bDeck}}},d,{bucket:()=>bucket}),/올린 사람이나 프로젝트 소유자/);
  assert.ok(files.has(pAfter.decks[bDeck].file.path));
  await handleWorkspace({auth:{uid:'owner'},data:{action:'decks.delete',expectedUid:'owner',input:{projectId:PID,deckId:bDeck}}},d,{bucket:()=>bucket});
  const pDeleted=d.data.get(`tmgo_projects/${PID}`);
  assert.equal(pDeleted.decks[bDeck],undefined);
  assert.equal(d.data.get(`tmgo_projects/${PID}/deckResults/${bDeck}`),undefined);
  assert.equal([...files.keys()].some(k=>k.includes(bDeck)),false);
});

test('project folder management sends only a project identity to the caller own approved runner',async()=>{
 const {handleWorkspace}=await import('../functions/workspace.mjs');
 const db=fakeDb({[`tmgo_projects/${PID}`]:project(),'tmgo_profiles/stranger':{name:'Stranger',completedAt:1},'tmgo_profiles/member':{name:'Member',completedAt:1},'tmgo_private/member':{mcpTokens:{g:{runner:'codex',runnerVersion:'26',write:true,oauth:true}}}}),signals=[];
 const nonce='b'.repeat(32);const request=(uid,input)=>({auth:{uid},data:{action:'mcp.projectFolder',input,expectedUid:uid}});
 const result=await handleWorkspace(request('member',{projectId:PID,nonce}),db,{live:{signal:async(uid,payload)=>signals.push({uid,payload})}});
 assert.deepEqual(result,{folder:{project:PID,name:'음성 주문',provider:'codex',nonce,mode:'manage'}});assert.deepEqual(signals,[{uid:'member',payload:result}]);
 await assert.rejects(handleWorkspace(request('member',{projectId:PID,path:'/private/folder'}),db),/폴더 경로/);
 await assert.rejects(handleWorkspace(request('stranger',{projectId:PID}),db),/팀원|참여|프로젝트/);
 await db.doc('tmgo_private/member').update({aiDisabledProjects:[PID]});
 assert.equal((await handleWorkspace(request('member',{projectId:PID}),db)).folder.project,PID,'folder management remains available for disconnect while AI access is off');
});


test('public OAuth limits use the last trusted hop and a shared ceiling before creating clients',async()=>{
 const {limitPublicOAuth,oauthPeer}=await import('../functions/mcp-public-limit.mjs');const {hash}=await import('../functions/workspace-common.mjs');const db=fakeDb({}),now=Date.now();
 const req={get:k=>k==='x-forwarded-for'?'198.51.100.77, 203.0.113.8':null};assert.equal(oauthPeer(req),'203.0.113.8');
 for(let i=0;i<20;i++)assert.equal(await limitPublicOAuth(db,req,'register',now),true);assert.equal(await limitPublicOAuth(db,req,'register',now),false);assert.equal(await limitPublicOAuth(db,req,'register',now+60001),true);
 await db.doc('tmgo_limits/'+hash('oauth:register:global')).set({count:500,start:now});assert.equal(await limitPublicOAuth(db,{ip:'203.0.113.9'},'register',now),false);
 assert.ok([...db.data.values()].every(d=>d.cleanupAt||d.count===500));
});

test('new OAuth clients expire when unused, while legacy clients are preserved',async()=>{
 const {register,authorize}=await import('../functions/mcp-oauth.mjs');const db=fakeDb({}),r=await register(db,{redirect_uris:['http://127.0.0.1:1234/tmgo']});const path='tmgo_mcp_clients/'+r.body.client_id,c=db.data.get(path);assert.ok(c.expiresAt>Date.now());assert.ok(c.cleanupAt);
 await db.doc(path).update({expiresAt:1});const result=await authorize(db,{client_id:r.body.client_id,redirect_uri:c.redirectUris[0]});assert.equal(result.status,400);
});

test('folder readiness replies reject paths and require the exact requester, project and nonce',async()=>{
 const nonce='f'.repeat(32),key=`tmgo_projects/${PID}`,db=fakeDb({[key]:project(),'tmgo_private/member':{folderRequest:{project:PID,nonce,provider:'codex',at:Date.now()}}}),sent=[];
 const token={uid:'member',runner:'codex',follow:true,grant:'g'},args={nonce,project:PID,port:45678},invoke=a=>mcpCall({method:'tools/call',params:{name:'runner_folder_reply',arguments:a}},{db,token,deps:{live:{folderReply:async(...a)=>sent.push(a)}}});
 await invoke(args);assert.equal(sent.length,1);assert.deepEqual(Object.keys(sent[0][1]).sort(),['at','nonce','port','project']);await assert.rejects(invoke({...args,path:'/private'}));await assert.rejects(invoke({...args,nonce:'e'.repeat(32)}));
});

test('AI conditions require a solution when several solutions exist, and retain single-solution inference',async()=>{
 const {submitWork}=await import('../functions/mcp-work.mjs'),key=`tmgo_projects/${PID}`,p=project();
 p.mapNodes['added:s2']={role:'solution',content:'두 번째 해결법',from:[],to:[],by:'owner',createdAt:1};
 const input={request_id:'e'.repeat(24),summary:'지킬 조건',confirmation:'이 조건을 적용해 주세요.',new_judgments:[{kind:'rule',text:'개인 정보는 기록하지 않는다'}]};
 const db=fakeDb({[key]:p});await assert.rejects(submitWork(db,PID,'member',input),/지킬 조건을 적용할 해결법/);
 const single=fakeDb({[key]:project()});await submitWork(single,PID,'member',input);
 const added=Object.values(single.data.get(key).mapNodes).find(n=>n.content==='개인 정보는 기록하지 않는다');assert.deepEqual(added.from,['added:s']);
});
