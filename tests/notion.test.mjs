import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleNotion,handleNotionCallback,pageTitle} from '../functions/notion.mjs';

function fakeDb(){
 const data=new Map();
 const doc=path=>({path,get:async()=>({exists:data.has(path),data:()=>structuredClone(data.get(path))}),set:async(v,o)=>data.set(path,o?.merge?{...data.get(path),...v}:v),delete:async()=>data.delete(path)});
 return {data,doc,runTransaction:async fn=>fn({get:r=>r.get(),set:(r,v)=>data.set(r.path,v)})};
}
const credentials={clientId:'cid',clientSecret:'secret'},redirectUri='https://example.test/notionOAuth';
const json=(body,status=200)=>({ok:status<400,status,json:async()=>body});

test('D208: a person connects Notion, searches, reads a page as markdown, and exports or replaces a page; tokens never leave the server',async()=>{
 const db=fakeDb(),seen=[];let token='old';
 const fetcher=async(url,init)=>{seen.push([init.method,url,init.headers?.authorization,init.body&&JSON.parse(init.body)]);
  if(url.endsWith('/oauth/token')){const body=JSON.parse(init.body);assert.equal(init.headers.authorization,'Basic '+Buffer.from('cid:secret').toString('base64'));if(body.grant_type==='refresh_token'){token='new';return json({access_token:'new',refresh_token:'r2'});}return json({access_token:'old',refresh_token:'r1',bot_id:'b',workspace_id:'w',workspace_name:'우리 팀'});}
  if(init.headers.authorization!=='Bearer '+token)return json({},401);
  assert.equal(init.headers['notion-version'],'2026-03-11');
  if(url.endsWith('/search'))return json({results:[{object:'page',id:'11111111111111111111111111111111',url:'https://notion.so/p',last_edited_time:'2026-11-01T00:00:00Z',properties:{Name:{type:'title',title:[{plain_text:'회의 노트'}]}}}]});
  if(url.includes('/markdown')&&init.method==='GET')return json({object:'page_markdown',markdown:'# 회의 노트\n\n- 결정',truncated:false});
  if(url.includes('/markdown')&&init.method==='PATCH')return json({object:'page_markdown'});
  if(/\/pages\/[0-9a-f]{32}$/.test(url))return json({object:'page',id:'11111111111111111111111111111111',url:'https://notion.so/p',properties:{title:{type:'title',title:[{plain_text:'회의 노트'}]}}});
  if(url.endsWith('/pages')&&init.method==='POST')return json({object:'page',id:'22222222222222222222222222222222',url:'https://notion.so/new'});
  return json({},404);};
 const call=(action,input={},uid='u')=>handleNotion({auth:{uid},data:{action,input}},db,{credentials,redirectUri,fetcher});
 assert.deepEqual(await call('notion.status'),{configured:true,connected:false,workspaces:[],workspaceName:'',exports:{}});
 await assert.rejects(handleNotion({auth:{uid:'u'},data:{action:'notion.start',input:{}}},db,{}),/준비/,'without credentials nothing starts');
 const {url}=await call('notion.start');const state=new URL(url).searchParams.get('state');assert.equal(new URL(url).searchParams.get('owner'),'user');assert.equal(new URL(url).searchParams.get('redirect_uri'),redirectUri);
 assert.equal(await handleNotionCallback({state,code:'c'},db,{credentials,redirectUri,appOrigin:'https://app.test',fetcher}),'https://app.test/?view=settings&notion=connected');
 assert.equal(await handleNotionCallback({state,code:'c'},db,{credentials,redirectUri,appOrigin:'https://app.test',fetcher}),'https://app.test/?view=settings&notion=error','a state works once');
 const status=await call('notion.status');assert.equal(status.connected,true);assert.equal(status.workspaceName,'우리 팀');assert.ok(!JSON.stringify(status).includes('old'),'the token is never returned');
 assert.equal((await call('notion.search',{query:'회의'})).pages[0].title,'회의 노트');
 token='expired-on-notion';token='new-required';
 const page=await call('notion.read',{pageId:'11111111111111111111111111111111'});assert.equal(page.markdown,'# 회의 노트\n\n- 결정');assert.equal(db.data.get('tmgo_private/u').notion.workspaces.w.accessToken,'new','an expired token is refreshed and saved');
 token='new';
 const sent=await call('notion.export',{markdown:'본문',title:'예상 질문',key:'p:qa',parentId:'11111111111111111111111111111111'});assert.equal(sent.url,'https://notion.so/new');
 const created=seen.find(([m,u])=>m==='POST'&&u.endsWith('/pages'))[3];assert.equal(created.markdown,'# 예상 질문\n\n본문');assert.deepEqual(created.parent,{page_id:'11111111111111111111111111111111'});
 await call('notion.export',{markdown:'# 새 내용',title:'예상 질문',key:'p:qa',replace:true});const patch=seen.find(([m])=>m==='PATCH')[3];assert.equal(patch.type,'replace_content');assert.equal(patch.replace_content.new_str,'# 새 내용');
 assert.deepEqual((await call('notion.status')).exports,{'p:qa':{url:'https://notion.so/new'}});
 await assert.rejects(call('notion.read',{pageId:'../etc'}),/확인/);await assert.rejects(call('notion.export',{markdown:'x',title:'t',key:'bad key',parentId:'11111111111111111111111111111111'}),/확인/);
 await assert.rejects(call('notion.search',{},'other'),/먼저 연결/,'another person has no connection');
 const again=await call('notion.start');assert.equal(await handleNotionCallback({state:new URL(again.url).searchParams.get('state'),code:'c'},db,{credentials,redirectUri,appOrigin:'https://app.test',fetcher}),'https://app.test/?view=settings&notion=connected');assert.deepEqual((await call('notion.status')).exports,{'p:qa':{url:'https://notion.so/new'}},'reconnecting the same workspace keeps exports');
 await call('notion.disconnect');assert.equal((await call('notion.status')).connected,false);
 assert.equal(pageTitle({properties:{X:{type:'rich_text'},이름:{type:'title',title:[{plain_text:'a'},{plain_text:'b'}]}}}),'ab');
});

test('D211: several Notion workspaces, a legacy single connection, and Notion tags turned into plain markdown',async()=>{
 const {notionMarkdown}=await import('../functions/notion.mjs'),db=fakeDb();let workspace='w1';
 const fetcher=async(url,init)=>{if(url.endsWith('/oauth/token'))return json({access_token:'t-'+workspace,refresh_token:'r',workspace_id:workspace,workspace_name:workspace==='w1'?'개인':'팀'});
  if(url.endsWith('/search'))return json({results:[{object:'page',id:'11111111111111111111111111111111',url:'u',properties:{t:{type:'title',title:[{plain_text:init.headers.authorization}]}}}]});
  if(url.endsWith('/pages')&&init.method==='POST')return json({id:'22222222222222222222222222222222',url:'https://notion.so/'+init.headers.authorization.slice(-2)});return json({},404);};
 const call=(action,input={})=>handleNotion({auth:{uid:'u'},data:{action,input}},db,{credentials,redirectUri,fetcher});
 db.data.set('tmgo_private/u',{notion:{accessToken:'t-old',refreshToken:'r',workspaceId:'w0',workspaceName:'예전',exports:{'p:qa':{pageId:'22222222222222222222222222222222',url:'old'}}}});
 assert.deepEqual((await call('notion.status')).workspaces,[{id:'w0',name:'예전'}],'a connection saved before still reads');
 for(const w of ['w1','w2']){workspace=w;const {url}=await call('notion.start');await handleNotionCallback({state:new URL(url).searchParams.get('state'),code:'c'},db,{credentials,redirectUri,appOrigin:'https://app.test',fetcher});}
 const status=await call('notion.status');assert.deepEqual(status.workspaces.map(w=>w.id).sort(),['w0','w1','w2']);assert.equal(status.exports['p:qa'].url,'old');
 assert.equal((await call('notion.search',{workspaceId:'w1'})).pages[0].title,'Bearer t-w1');assert.equal((await call('notion.search',{workspaceId:'w2'})).pages[0].title,'Bearer t-w2');
 await assert.rejects(call('notion.search',{workspaceId:'w9'}),/워크스페이스/);
 assert.equal((await call('notion.export',{markdown:'x',title:'t',key:'p:new',parentId:'11111111111111111111111111111111',workspaceId:'w2'})).url,'https://notion.so/w2');
 await call('notion.disconnect',{workspaceId:'w0'});const after=await call('notion.status');assert.deepEqual(after.workspaces.map(w=>w.id).sort(),['w1','w2']);assert.equal(after.exports['p:qa'],undefined,'exports of a removed workspace go with it');assert.ok(after.exports['p:new']);
 assert.equal(notionMarkdown('첫 줄\n둘째 줄\n<p />\n# 제목 {color="blue"}\n<callout icon="💡">메모</callout>\n<table><tr><td>a</td><td>b</td></tr><tr><td>1</td><td>2</td></tr></table>\n\\<b\\>굵게'),'첫 줄  \n둘째 줄\n\n# 제목\n\n> 메모\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n굵게');
});
