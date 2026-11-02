// Notion connection (D208): each person connects their own Notion through Notion's public OAuth. Tokens live only in the
// server-only document tmgo_private/{uid} (Firestore rules deny every client). Imports are snapshots the person then saves
// through the usual Functions; exports create or replace a Notion page from markdown the person sees on screen.
import {randomBytes} from 'node:crypto';
import {Timestamp} from 'firebase-admin/firestore';
import {error,object,limit} from './workspace-common.mjs';

const API='https://api.notion.com/v1',VERSION='2026-03-11';

export function notionAuthorizeUrl({clientId,redirectUri,state}){
  const url=new URL(`${API}/oauth/authorize`);
  for(const [k,v] of Object.entries({client_id:clientId,redirect_uri:redirectUri,response_type:'code',owner:'user',state}))url.searchParams.set(k,v);
  return url.toString();
}
async function tokenRequest(body,{clientId,clientSecret},fetcher){
  const response=await fetcher(`${API}/oauth/token`,{method:'POST',headers:{authorization:'Basic '+Buffer.from(`${clientId}:${clientSecret}`).toString('base64'),'content-type':'application/json',accept:'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!response.ok)throw Error('Notion token request failed');
  const value=await response.json();if(typeof value?.access_token!=='string'||typeof value.refresh_token!=='string')throw Error('Invalid Notion token');return value;
}
export const exchangeNotionCode=(code,redirectUri,credentials,fetcher=fetch)=>tokenRequest({grant_type:'authorization_code',code,redirect_uri:redirectUri},credentials,fetcher);

// A page title is the property whose type is title, whatever the workspace named it.
export const pageTitle=page=>Object.values(page?.properties||{}).find(p=>p?.type==='title')?.title?.map(t=>t.plain_text||'').join('').trim()||'';
export const pageSummary=page=>({id:page.id,title:pageTitle(page)||'제목 없음',url:typeof page.url==='string'?page.url:'',edited:page.last_edited_time||''});

// One Notion request with the stored token; an expired token is refreshed once and the new pair is saved.
export function notionClient(ref,{credentials,fetcher=fetch}){
  return async function request(method,path,body,retry=true){
    const saved=(await ref.get()).data()?.notion;if(!saved?.accessToken)error('failed-precondition','노션을 먼저 연결해 주세요.');
    const response=await fetcher(API+path,{method,headers:{authorization:`Bearer ${saved.accessToken}`,'notion-version':VERSION,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000),redirect:'error'});
    if(response.status===401&&retry&&saved.refreshToken){
      let next;try{next=await tokenRequest({grant_type:'refresh_token',refresh_token:saved.refreshToken},credentials,fetcher);}catch{error('unauthenticated','노션 연결이 끊겼어요. 설정에서 다시 연결해 주세요.');}
      await ref.set({notion:{...saved,accessToken:next.access_token,refreshToken:next.refresh_token,refreshedAt:Date.now()}},{merge:true});return request(method,path,body,false);
    }
    if(response.status===401)error('unauthenticated','노션 연결이 끊겼어요. 설정에서 다시 연결해 주세요.');
    if(response.status===404)error('not-found','노션 페이지를 찾지 못했어요. 연결할 때 이 페이지를 공유했는지 확인해 주세요.');
    if(!response.ok)error('unavailable','노션에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    return response.json();
  };
}

const pageId=id=>{if(typeof id!=='string'||!/^[0-9a-f-]{32,36}$/i.test(id))error('invalid-argument','노션 페이지를 확인해 주세요.');return id;};

export async function handleNotion(request,db,{credentials,redirectUri,fetcher=fetch}={}){
  const uid=request.auth?.uid;if(!uid)error('unauthenticated','로그인이 필요합니다.');
  const {action,input={}}=request.data||{};
  if(!['notion.status','notion.start','notion.disconnect','notion.search','notion.read','notion.export'].includes(action))error('invalid-argument','지원하지 않는 요청입니다.');
  await limit(db,uid,action);
  const ref=db.doc(`tmgo_private/${uid}`),configured=!!(credentials?.clientId&&credentials?.clientSecret&&redirectUri);
  if(action==='notion.status'){object(input,[]);const saved=(await ref.get()).data()?.notion;return {configured,connected:!!saved?.accessToken,workspaceName:saved?.workspaceName||'',exports:Object.fromEntries(Object.entries(saved?.exports||{}).map(([k,v])=>[k,{url:v.url}]))};}
  if(!configured)error('failed-precondition','노션 연결이 아직 준비되지 않았어요.');
  if(action==='notion.start'){
    object(input,[]);const state=randomBytes(24).toString('hex'),now=Date.now();
    await db.doc(`tmgo_oauth/${state}`).set({uid,expiresAt:now+10*60000,cleanupAt:Timestamp.fromMillis(now+24*3600000)});
    return {url:notionAuthorizeUrl({clientId:credentials.clientId,redirectUri,state})};
  }
  if(action==='notion.disconnect'){object(input,[]);await ref.set({notion:null},{merge:true});return {connected:false};}
  const notion=notionClient(ref,{credentials,fetcher});
  if(action==='notion.search'){
    object(input,['query']);if(input.query!==undefined&&(typeof input.query!=='string'||input.query.length>100))error('invalid-argument','검색어를 확인해 주세요.');
    const result=await notion('POST','/search',{...(input.query?.trim()?{query:input.query.trim()}:{sort:{timestamp:'last_edited_time',direction:'descending'}}),filter:{property:'object',value:'page'},page_size:20});
    return {pages:(result.results||[]).filter(p=>p.object==='page'&&p.properties).map(pageSummary)};
  }
  if(action==='notion.read'){
    object(input,['pageId']);const id=pageId(input.pageId);
    const [page,body]=await Promise.all([notion('GET',`/pages/${id}`),notion('GET',`/pages/${id}/markdown?markdown_version=v2`)]);
    const markdown=String(body.markdown||'');return {...pageSummary(page),markdown:markdown.slice(0,40000),truncated:!!body.truncated||markdown.length>40000};
  }
  // notion.export: a new page under the chosen parent, or the page this export key made before, replaced in place.
  object(input,['markdown','title','key','parentId','replace']);
  if(typeof input.markdown!=='string'||!input.markdown.trim()||input.markdown.length>100000)error('invalid-argument','보낼 내용을 확인해 주세요.');
  if(typeof input.title!=='string'||!input.title.trim()||input.title.length>200)error('invalid-argument','노션 페이지 제목을 확인해 주세요.');
  if(typeof input.key!=='string'||!/^[\w:.-]{1,200}$/.test(input.key))error('invalid-argument','보낼 문서를 확인해 주세요.');
  const saved=(await ref.get()).data()?.notion||{},previous=saved.exports?.[input.key];
  const markdown=/^#\s/.test(input.markdown.trimStart())?input.markdown:`# ${input.title.trim()}\n\n${input.markdown}`;
  let target;
  if(input.replace===true){if(!previous?.pageId)error('failed-precondition','이전에 보낸 노션 페이지가 없어요.');await notion('PATCH',`/pages/${previous.pageId}/markdown`,{type:'replace_content',replace_content:{new_str:markdown,allow_deleting_content:true},markdown_version:'v2'});target=previous;}
  else{const page=await notion('POST','/pages',{parent:{page_id:pageId(input.parentId)},markdown,markdown_version:'v2'});target={pageId:page.id,url:page.url||''};}
  const exports={...saved.exports,[input.key]:{...target,at:Date.now()}};
  // Only the 50 most recent exports are remembered.
  const kept=Object.fromEntries(Object.entries(exports).sort((a,b)=>b[1].at-a[1].at).slice(0,50));
  await ref.set({notion:{...((await ref.get()).data()?.notion||{}),exports:kept}},{merge:true});
  return {url:target.url};
}

// The OAuth redirect: trade the code for tokens, store them for the person who started, and go back to settings.
export async function handleNotionCallback(query,db,{credentials,redirectUri,appOrigin,fetcher=fetch}){
  const back=status=>`${appOrigin}/?view=settings&notion=${status}`;
  const state=typeof query.state==='string'&&/^[0-9a-f]{48}$/.test(query.state)?query.state:null;if(!state)return back('error');
  const stateRef=db.doc(`tmgo_oauth/${state}`),saved=(await stateRef.get()).data();await stateRef.delete();
  if(!saved||saved.expiresAt<Date.now()||query.error||typeof query.code!=='string')return back(query.error==='access_denied'?'cancelled':'error');
  try{
    const token=await exchangeNotionCode(query.code,redirectUri,credentials,fetcher);
    const ref=db.doc(`tmgo_private/${saved.uid}`),previous=(await ref.get()).data()?.notion;
    await ref.set({notion:{accessToken:token.access_token,refreshToken:token.refresh_token,botId:token.bot_id||'',workspaceId:token.workspace_id||'',workspaceName:String(token.workspace_name||'').slice(0,100),connectedAt:Date.now(),exports:previous?.workspaceId===token.workspace_id?previous.exports||{}:{}}},{merge:true});
    return back('connected');
  }catch{return back('error');}
}
