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

// Connections are kept per Notion workspace (each OAuth grant is one workspace). A record saved before that, with the token
// at the top level, reads as a single workspace.
export function notionState(saved){
  if(!saved)return {workspaces:{},exports:{}};
  if(saved.accessToken){const id=saved.workspaceId||'default';return {workspaces:{[id]:{accessToken:saved.accessToken,refreshToken:saved.refreshToken,botId:saved.botId||'',workspaceName:saved.workspaceName||'',connectedAt:saved.connectedAt||0}},exports:Object.fromEntries(Object.entries(saved.exports||{}).map(([k,v])=>[k,{...v,workspaceId:v.workspaceId||id}]))};}
  return {workspaces:saved.workspaces||{},exports:saved.exports||{}};
}
// The workspace a request uses: the one named, else the most recently connected.
function pickWorkspace(state,id){
  if(id!==undefined&&(typeof id!=='string'||!state.workspaces[id]))error('invalid-argument','노션 워크스페이스를 확인해 주세요.');
  const chosen=id??Object.entries(state.workspaces).sort((a,b)=>(b[1].connectedAt||0)-(a[1].connectedAt||0))[0]?.[0];
  if(!chosen)error('failed-precondition','노션을 먼저 연결해 주세요.');return chosen;
}
// One Notion request with that workspace's token; an expired token is refreshed once and the new pair is saved.
export function notionClient(ref,workspaceId,{credentials,fetcher=fetch}){
  return async function request(method,path,body,retry=true){
    const state=notionState((await ref.get()).data()?.notion),saved=state.workspaces[workspaceId];if(!saved?.accessToken)error('failed-precondition','노션을 먼저 연결해 주세요.');
    const response=await fetcher(API+path,{method,headers:{authorization:`Bearer ${saved.accessToken}`,'notion-version':VERSION,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000),redirect:'error'});
    if(response.status===401&&retry&&saved.refreshToken){
      let next;try{next=await tokenRequest({grant_type:'refresh_token',refresh_token:saved.refreshToken},credentials,fetcher);}catch{error('unauthenticated','노션 연결이 끊겼어요. 설정에서 다시 연결해 주세요.');}
      await ref.set({notion:{workspaces:{...state.workspaces,[workspaceId]:{...saved,accessToken:next.access_token,refreshToken:next.refresh_token,refreshedAt:Date.now()}},exports:state.exports}});return request(method,path,body,false);
    }
    if(response.status===401)error('unauthenticated','노션 연결이 끊겼어요. 설정에서 다시 연결해 주세요.');
    if(response.status===404)error('not-found','노션 페이지를 찾지 못했어요. 연결할 때 이 페이지를 공유했는지 확인해 주세요.');
    if(!response.ok)error('unavailable','노션에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    return response.json();
  };
}

// Notion's markdown carries its own tags (<p />, <callout>, <details>, <page>, colour attributes, tables as HTML). The app shows
// plain markdown through an escaping renderer, so these become plain markdown here; unknown tags keep only their text.
const attr=(tag,name)=>(new RegExp(`${name}="([^"]*)"`).exec(tag)||[])[1]||'';
export function notionMarkdown(input){
  let text=String(input||'').replace(/\r\n?/g,'\n');
  text=text.replace(/\\([<>])/g,'$1');
  text=text.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi,(_,body)=>{const rows=[...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(r=>[...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c=>c[1].replace(/<[^>]+>/g,'').replace(/\|/g,'\\|').replace(/\s+/g,' ').trim()));if(!rows.length)return '';const width=Math.max(...rows.map(r=>r.length)),line=r=>`| ${[...r,...Array(width-r.length).fill('')].join(' | ')} |`;return `\n${line(rows[0])}\n| ${Array(width).fill('---').join(' | ')} |\n${rows.slice(1).map(line).join('\n')}\n`;});
  text=text.replace(/<callout[^>]*>([\s\S]*?)<\/callout>/gi,(_,body)=>'\n'+body.trim().split('\n').map(l=>'> '+l.trim()).join('\n')+'\n');
  text=text.replace(/<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi,(_,summary,body)=>`\n**${summary.trim()}**\n\n${body.trim()}\n`);
  text=text.replace(/<(page|database|mention-page|mention-database)\b([^>]*)>([\s\S]*?)<\/\1>/gi,(_,_t,attrs,label)=>{const url=attr(attrs,'url');const name=label.replace(/<[^>]+>/g,'').trim()||'Notion';return /^https?:\/\//.test(url)?`[${name}](${url})`:name;});
  text=text.replace(/<(image|file|pdf|video|audio)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/gi,(_,_t,attrs,caption)=>{const url=attr(attrs,'source')||attr(attrs,'src');const name=(caption||'').replace(/<[^>]+>/g,'').trim()||'첨부';return /^https?:\/\//.test(url)?`[${name}](${url})`:'';});
  text=text.replace(/<br\s*\/?>/gi,'\n').replace(/<(p|empty-block)\s*\/>/gi,'\n').replace(/<\/?p>/gi,'\n');
  text=text.replace(/\s*\{(?:color|toggle|fit)="[^"]*"\}/g,'');
  text=text.replace(/<\/?[a-z][\w-]*(?:\s[^>]*)?\/?>/gi,'');
  // Lines Notion keeps inside one block stay separate lines (a hard break), not one run-on paragraph.
  const block=/^\s*([#>|`]|[-*+]\s|\d+\.\s)/;const lines=text.split('\n');
  for(let i=0;i<lines.length-1;i++)if(lines[i].trim()&&lines[i+1].trim()&&!block.test(lines[i])&&!block.test(lines[i+1])&&!lines[i].endsWith('  '))lines[i]=lines[i].replace(/\s*$/,'  ');
  return lines.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
const pageId=id=>{if(typeof id!=='string'||!/^[0-9a-f-]{32,36}$/i.test(id))error('invalid-argument','노션 페이지를 확인해 주세요.');return id;};

export async function handleNotion(request,db,{credentials,redirectUri,fetcher=fetch}={}){
  const uid=request.auth?.uid;if(!uid)error('unauthenticated','로그인이 필요합니다.');
  const {action,input={}}=request.data||{};
  if(!['notion.status','notion.start','notion.disconnect','notion.search','notion.read','notion.export'].includes(action))error('invalid-argument','지원하지 않는 요청입니다.');
  await limit(db,uid,action);
  const ref=db.doc(`tmgo_private/${uid}`),configured=!!(credentials?.clientId&&credentials?.clientSecret&&redirectUri),load=async()=>notionState((await ref.get()).data()?.notion);
  if(action==='notion.status'){object(input,[]);const state=await load(),workspaces=Object.entries(state.workspaces).sort((a,b)=>(b[1].connectedAt||0)-(a[1].connectedAt||0)).map(([id,w])=>({id,name:w.workspaceName||'Notion'}));
    return {configured,connected:workspaces.length>0,workspaces,workspaceName:workspaces[0]?.name||'',exports:Object.fromEntries(Object.entries(state.exports).map(([k,v])=>[k,{url:v.url}]))};}
  if(!configured)error('failed-precondition','노션 연결이 아직 준비되지 않았어요.');
  if(action==='notion.start'){
    object(input,[]);const state=randomBytes(24).toString('hex'),now=Date.now();
    await db.doc(`tmgo_oauth/${state}`).set({uid,expiresAt:now+10*60000,cleanupAt:Timestamp.fromMillis(now+24*3600000)});
    return {url:notionAuthorizeUrl({clientId:credentials.clientId,redirectUri,state})};
  }
  if(action==='notion.disconnect'){
    // One workspace, or all of them when none is named. Exports made in a removed workspace are forgotten with it.
    object(input,['workspaceId']);const state=await load();if(input.workspaceId===undefined){await ref.set({notion:null},{merge:true});return {connected:false};}
    pickWorkspace(state,input.workspaceId);const {[input.workspaceId]:_gone,...workspaces}=state.workspaces;
    await ref.set({notion:{workspaces,exports:Object.fromEntries(Object.entries(state.exports).filter(([,v])=>v.workspaceId!==input.workspaceId))}});return {connected:Object.keys(workspaces).length>0};
  }
  if(action==='notion.search'){
    object(input,['query','workspaceId']);if(input.query!==undefined&&(typeof input.query!=='string'||input.query.length>100))error('invalid-argument','검색어를 확인해 주세요.');
    const workspaceId=pickWorkspace(await load(),input.workspaceId),notion=notionClient(ref,workspaceId,{credentials,fetcher});
    const result=await notion('POST','/search',{...(input.query?.trim()?{query:input.query.trim()}:{sort:{timestamp:'last_edited_time',direction:'descending'}}),filter:{property:'object',value:'page'},page_size:20});
    return {workspaceId,pages:(result.results||[]).filter(p=>p.object==='page'&&p.properties).map(pageSummary)};
  }
  if(action==='notion.read'){
    object(input,['pageId','workspaceId']);const id=pageId(input.pageId),workspaceId=pickWorkspace(await load(),input.workspaceId),notion=notionClient(ref,workspaceId,{credentials,fetcher});
    const [page,body]=await Promise.all([notion('GET',`/pages/${id}`),notion('GET',`/pages/${id}/markdown?markdown_version=v2`)]);
    const markdown=notionMarkdown(body.markdown);return {...pageSummary(page),workspaceId,markdown:markdown.slice(0,40000),truncated:!!body.truncated||markdown.length>40000};
  }
  // notion.export: a new page under the chosen parent, or the page this export key made before, replaced in place.
  object(input,['markdown','title','key','parentId','replace','workspaceId']);
  if(typeof input.markdown!=='string'||!input.markdown.trim()||input.markdown.length>100000)error('invalid-argument','보낼 내용을 확인해 주세요.');
  if(typeof input.title!=='string'||!input.title.trim()||input.title.length>200)error('invalid-argument','노션 페이지 제목을 확인해 주세요.');
  if(typeof input.key!=='string'||!/^[\w:.-]{1,200}$/.test(input.key))error('invalid-argument','보낼 문서를 확인해 주세요.');
  const state=await load(),previous=state.exports[input.key];
  const markdown=/^#\s/.test(input.markdown.trimStart())?input.markdown:`# ${input.title.trim()}\n\n${input.markdown}`;
  let target;
  if(input.replace===true){if(!previous?.pageId||!state.workspaces[previous.workspaceId])error('failed-precondition','이전에 보낸 노션 페이지가 없어요.');await notionClient(ref,previous.workspaceId,{credentials,fetcher})('PATCH',`/pages/${previous.pageId}/markdown`,{type:'replace_content',replace_content:{new_str:markdown,allow_deleting_content:true},markdown_version:'v2'});target=previous;}
  else{const workspaceId=pickWorkspace(state,input.workspaceId),page=await notionClient(ref,workspaceId,{credentials,fetcher})('POST','/pages',{parent:{page_id:pageId(input.parentId)},markdown,markdown_version:'v2'});target={pageId:page.id,url:page.url||'',workspaceId};}
  // Only the 50 most recent exports are remembered.
  const latest=await load(),exports=Object.fromEntries(Object.entries({...latest.exports,[input.key]:{...target,at:Date.now()}}).sort((a,b)=>b[1].at-a[1].at).slice(0,50));
  await ref.set({notion:{workspaces:latest.workspaces,exports}});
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
    // Connecting adds this workspace, or refreshes it when connected again (with a new choice of pages).
    const ref=db.doc(`tmgo_private/${saved.uid}`),state=notionState((await ref.get()).data()?.notion),id=token.workspace_id||'default';
    await ref.set({notion:{workspaces:{...state.workspaces,[id]:{accessToken:token.access_token,refreshToken:token.refresh_token,botId:token.bot_id||'',workspaceName:String(token.workspace_name||'').slice(0,100),connectedAt:Date.now()}},exports:state.exports}});
    return back('connected');
  }catch{return back('error');}
}
