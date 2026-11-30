import {Timestamp} from 'firebase-admin/firestore';
import {validDocumentProvider} from './document-models.mjs';
// MCP v3 (wiki/mcp-design.md §4): OAuth 2.1 so a standard MCP client connects with a browser sign-in instead of a pasted token.
// The app's Hosting origin is the issuer and the resource (Hosting rewrites /mcp and /.well-known to the mcp function).
// - Discovery: protected resource metadata (RFC 9728) and authorization server metadata (RFC 8414).
// - Clients register themselves (RFC 7591, public clients, no secret); PKCE S256 is required.
// - /mcp/authorize keeps the request and sends the person to the app, where they sign in with Firebase, pick a project and
//   approve (mcp.request, mcp.approve: Functions with the person's login). The code goes back to the client's redirect.
// - /mcp/token trades the code for a one-hour access token and a refresh token that rotates on each use.
// A grant is one entry in project.mcpTokens (oauth:true), so the AI 작업 tab lists and revokes it like a personal token;
// access tokens name their grant and stop working as soon as it is gone.
import {createHash,randomBytes} from 'node:crypto';
import {error,hash,joined} from './workspace-common.mjs';

export const ORIGIN='https://team-project-must-go-on.web.app';
export const RESOURCE=`${ORIGIN}/mcp`;
export const RESOURCE_METADATA_URL=`${ORIGIN}/.well-known/oauth-protected-resource/mcp`;
export const resourceMetadata={resource:RESOURCE,authorization_servers:[ORIGIN],bearer_methods_supported:['header'],scopes_supported:['read','write'],resource_name:'팀플은 계속되어야 한다'};
export const serverMetadata={issuer:ORIGIN,authorization_endpoint:`${ORIGIN}/mcp/authorize`,token_endpoint:`${ORIGIN}/mcp/token`,registration_endpoint:`${ORIGIN}/mcp/register`,
  response_types_supported:['code'],grant_types_supported:['authorization_code','refresh_token'],code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['none'],scopes_supported:['read','write']};

const TEN_MINUTES=600000,HOUR=3600000;
const id=()=>randomBytes(16).toString('hex'),secret=()=>'tmgo_'+randomBytes(24).toString('hex');
const s256=v=>createHash('sha256').update(v).digest('base64url');
// https anywhere, http only on this machine (RFC 8252 loopback), or an app's own scheme; never script or data URLs.
const okRedirect=u=>{try{const x=new URL(u);if(x.hash)return false;if(x.protocol==='https:')return true;if(x.protocol==='http:')return ['localhost','127.0.0.1','[::1]'].includes(x.hostname);return /^[a-z][a-z\d+.-]*:$/.test(x.protocol)&&!['javascript:','data:','file:','vbscript:','blob:'].includes(x.protocol);}catch{return false;}};
const back=(redirect,params)=>{const u=new URL(redirect);for(const [k,v] of Object.entries(params))if(v)u.searchParams.set(k,v);return u.toString();};
const fail=(status,code,description)=>({status,body:{error:code,error_description:description}});

// New dynamic clients expire after 30 days without use; existing grants can still refresh.
export async function register(db,body){
  const uris=body?.redirect_uris,name=typeof body?.client_name==='string'?body.client_name.trim().slice(0,80):'';
  if(!Array.isArray(uris)||!uris.length||uris.length>5||!uris.every(u=>typeof u==='string'&&u.length<=500&&okRedirect(u)))return fail(400,'invalid_redirect_uri','redirect_uris는 https, 이 컴퓨터의 http, 또는 앱 주소여야 해요.');
  const clientId=id(),now=Date.now();
  await db.doc(`tmgo_mcp_clients/${clientId}`).set({name:name||'MCP 클라이언트',redirectUris:uris,createdAt:now,expiresAt:now+30*86400000,cleanupAt:Timestamp.fromMillis(now+30*86400000)});
  return {status:201,body:{client_id:clientId,client_id_issued_at:Math.floor(now/1000),client_name:name||'MCP 클라이언트',redirect_uris:uris,token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token'],response_types:['code']}};
}

// GET /mcp/authorize: a bad client or redirect is answered here (never redirected); the rest goes back to the client.
export async function authorize(db,q){
  const client=typeof q.client_id==='string'&&/^[a-f\d]{32}$/.test(q.client_id)?(await db.doc(`tmgo_mcp_clients/${q.client_id}`).get()).data():null;
  if(!client||client.expiresAt&&client.expiresAt<=Date.now()||!client.redirectUris.includes(q.redirect_uri))return {status:400,text:'등록되지 않은 클라이언트거나 돌아갈 주소가 달라요.'};
  const state=typeof q.state==='string'?q.state.slice(0,500):'';
  if(q.response_type!=='code')return {redirect:back(q.redirect_uri,{error:'unsupported_response_type',state})};
  if(q.code_challenge_method!=='S256'||!/^[A-Za-z\d._~-]{43,128}$/.test(q.code_challenge||''))return {redirect:back(q.redirect_uri,{error:'invalid_request',error_description:'PKCE S256이 필요해요.',state})};
  const requestId=id(),scope=typeof q.scope==='string'?q.scope.split(/\s+/):[];
  const runner=validDocumentProvider(q.document_runner)&&/^127\.0\.0\.1:\d+$/.test(new URL(q.redirect_uri).host)?q.document_runner:null;
  await db.doc(`tmgo_mcp_requests/${requestId}`).set({clientId:q.client_id,name:client.name,redirectUri:q.redirect_uri,challenge:q.code_challenge,state,...(runner?{runner}:{}),write:!scope.length||scope.includes('write'),createdAt:Date.now(),cleanupAt:Timestamp.fromMillis(Date.now()+TEN_MINUTES)});
  return {redirect:`${ORIGIN}/?mcp_authorize=${requestId}`};
}

// The consent screen in the app (Functions with the person's Firebase login).
export const OAUTH_ACTIONS=['mcp.request','mcp.approve'];
export async function oauthAction(action,input,{db,uid}){
  const rid=typeof input?.requestId==='string'&&/^[a-f\d]{32}$/.test(input.requestId)?input.requestId:error('invalid-argument','연결 요청을 확인해 주세요.');
  const reqRef=db.doc(`tmgo_mcp_requests/${rid}`),req=(await reqRef.get()).data();
  if(!req||Date.now()-req.createdAt>TEN_MINUTES)error('not-found','연결 요청이 없거나 시간이 지났어요. AI 쪽에서 다시 연결해 주세요.');
  // A runner is the person's own connection for all their projects (2026-11-22, user: "연결할 때 프로젝트 선택하는 게 왜 필요함?",
  // "통합해서 굴리는 걸 생각했다고"): it takes what they ask of their AI in any project and sends the results.
  if(action==='mcp.request')return {client:req.name,redirectHost:new URL(req.redirectUri).host||new URL(req.redirectUri).protocol,write:req.write,...(req.runner?{runner:req.runner}:{})};
  if(req.runner&&!input.deny&&(input.projectId!=='follow'||!input.write))error('invalid-argument','자동 실행에는 결과 제출 권한이 필요해요.');
  await reqRef.delete();
  if(input.deny)return {redirect:back(req.redirectUri,{error:'access_denied',state:req.state,iss:ORIGIN})};
  // 'follow' (2026-11-20, user: "노션처럼 MCP도 그냥 일단 사용자가 각자 연결해두면 프로젝트 들어갔을 때 연결되게"): the connection is the
  // person's own and reads whichever project they last opened in the service; otherwise it is fixed to one project.
  const follow=input.projectId==='follow';
  const pid=follow?null:typeof input.projectId==='string'&&/^[a-f\d]{32}$/.test(input.projectId)?input.projectId:error('invalid-argument','프로젝트를 골라 주세요.');
  if(!follow)joined((await db.doc(`tmgo_projects/${pid}`).get()).data(),uid);
  const code=secret();
  await db.doc(`tmgo_mcp_codes/${hash(code)}`).set({uid,projectId:pid,...(follow?{follow:true}:{}),write:!!input.write&&req.write,...(req.runner?{runner:req.runner}:{}),clientId:req.clientId,label:req.name,redirectUri:req.redirectUri,challenge:req.challenge,createdAt:Date.now()});
  return {redirect:back(req.redirectUri,{code,state:req.state,iss:ORIGIN})};
}

// A new access token for a grant; the one it replaces is deleted.
async function issue(db,grant,{uid,projectId,write,clientId,follow=false,runner},old){
  const access=secret(),refresh=secret(),now=Date.now(),ah=hash(access),rh=hash(refresh);
  const clientRef=db.doc(`tmgo_mcp_clients/${clientId}`),client=(await clientRef.get()).data();
  if(client?.expiresAt&&client.expiresAt-now<29*86400000)await clientRef.update({expiresAt:now+30*86400000,cleanupAt:Timestamp.fromMillis(now+30*86400000)});
  if(old){await db.doc(`tmgo_mcp_tokens/${old.hash}`).delete();if(old.access)await db.doc(`tmgo_mcp_tokens/${old.access}`).delete();}
  await db.doc(`tmgo_mcp_tokens/${ah}`).set({uid,projectId,write,grant,expiresAt:now+HOUR,createdAt:now,...(follow?{follow:true}:{}),...(runner?{runner}:{})});
  await db.doc(`tmgo_mcp_tokens/${rh}`).set({uid,projectId,write,grant,clientId,refresh:true,access:ah,createdAt:now,...(follow?{follow:true}:{}),...(runner?{runner}:{})});
  return {hash:rh,body:{access_token:access,token_type:'Bearer',expires_in:HOUR/1000,refresh_token:refresh,scope:write?'read write':'read'}};
}

// POST /mcp/token
export async function token(db,b){
  if(b?.grant_type==='authorization_code'){
    if(typeof b.code!=='string'||typeof b.code_verifier!=='string')return fail(400,'invalid_request','code와 code_verifier가 필요해요.');
    const ref=db.doc(`tmgo_mcp_codes/${hash(b.code)}`),c=(await ref.get()).data();if(c)await ref.delete();   // single use
    if(!c||Date.now()-c.createdAt>TEN_MINUTES||c.clientId!==b.client_id||c.redirectUri!==b.redirect_uri||s256(b.code_verifier)!==c.challenge)return fail(400,'invalid_grant','코드가 맞지 않거나 시간이 지났어요.');
    const pref=c.follow?db.doc(`tmgo_private/${c.uid}`):db.doc(`tmgo_projects/${c.projectId}`),project=(await pref.get()).data()||(c.follow?{}:null);
    if(!c.follow&&(!project||!(project.memberIds||[]).includes(c.uid)))return fail(400,'invalid_grant','이 프로젝트의 팀원이 아니에요.');
    // One grant per person and client: connecting again replaces it. Five connections per person, as with personal tokens.
    // 중복 막기 (2026-11-28, user: "중복을 막아야 하는 거 아니야?"): a chat client registers a new client id each time it is set up
    // again, so for a chat the same person's grant under the same tool name is the same connection too. It is replaced, and older
    // duplicates of it left from before are removed. The runner already keeps one grant per AI tool.
    const tokens={...project.mcpTokens},match=t=>t.oauth&&t.uid===c.uid&&(c.runner?t.runner===c.runner:!t.runner&&(t.clientId===c.clientId||t.label===c.label));
    const matches=Object.entries(tokens).filter(([,t])=>match(t)).sort(([,a],[,b])=>(b.createdAt||0)-(a.createdAt||0)),same=matches[0];
    for(const [key,t] of matches.slice(1)){const r=(await db.doc(`tmgo_mcp_tokens/${t.hash}`).get()).data();await db.doc(`tmgo_mcp_tokens/${t.hash}`).delete();if(r?.access)await db.doc(`tmgo_mcp_tokens/${r.access}`).delete();delete tokens[key];
      const {FieldValue}=await import('firebase-admin/firestore');await pref.set({mcpTokens:{[key]:FieldValue.delete()}},{merge:true});}
    if(!same&&Object.values(tokens).filter(t=>t.uid===c.uid).length>=5)return fail(400,'invalid_grant','연결은 한 사람당 5개까지예요. AI 작업 탭에서 쓰지 않는 연결을 끊어 주세요.');
    const grant=same?.[0]||hash(id()).slice(0,12),old=same&&(await db.doc(`tmgo_mcp_tokens/${same[1].hash}`).get()).data();
    const out=await issue(db,grant,c,old&&{hash:same[1].hash,access:old.access});
    const entry={uid:c.uid,label:c.label,write:c.write,createdAt:Date.now(),hash:out.hash,oauth:true,clientId:c.clientId,...(c.follow?{follow:true}:{}),...(c.runner?{runner:c.runner}:{})};
    if(c.follow)await pref.set({mcpTokens:{[grant]:entry}},{merge:true});else await pref.update({[`mcpTokens.${grant}`]:entry});
    return {status:200,body:out.body};
  }
  if(b?.grant_type==='refresh_token'){
    if(typeof b.refresh_token!=='string'||!/^tmgo_[a-f\d]{48}$/.test(b.refresh_token))return fail(400,'invalid_request','refresh_token이 필요해요.');
    const rh=hash(b.refresh_token),r=(await db.doc(`tmgo_mcp_tokens/${rh}`).get()).data();
    if(!r?.refresh||r.clientId!==b.client_id)return fail(400,'invalid_grant','다시 연결해 주세요.');
    const pref=r.follow?db.doc(`tmgo_private/${r.uid}`):db.doc(`tmgo_projects/${r.projectId}`),project=(await pref.get()).data(),g=project?.mcpTokens?.[r.grant];
    if(!g||g.hash!==rh||!r.follow&&!(project.memberIds||[]).includes(r.uid))return fail(400,'invalid_grant','연결이 끊겼어요. 다시 연결해 주세요.');
    const out=await issue(db,r.grant,r,{hash:rh,access:r.access});
    await pref.update({[`mcpTokens.${r.grant}`]:{...g,hash:out.hash}});
    return {status:200,body:out.body};
  }
  return fail(400,'unsupported_grant_type','authorization_code나 refresh_token만 돼요.');
}
