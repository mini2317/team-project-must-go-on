// Canva (2026-11-20): each person connects their own Canva (OAuth with PKCE); tokens stay in tmgo_private/{uid}, server only.
// "Canva로 열기" imports a deck the team's AI made (.pptx or .pdf in project storage) as a new Canva design and opens it
// (Connect API design imports: POST /v1/imports, then GET /v1/imports/{jobId} until done).
import {createHash,randomBytes} from 'node:crypto';
import {Timestamp} from 'firebase-admin/firestore';
import {error,object,limit,joined} from './workspace-common.mjs';

const API='https://api.canva.com/rest/v1',AUTHORIZE='https://www.canva.com/api/oauth/authorize',SCOPES='design:content:write design:meta:read';
const b64url=buf=>buf.toString('base64url');
export function canvaAuthorizeUrl({clientId,redirectUri,state,challenge}){
  const url=new URL(AUTHORIZE);
  for(const [k,v] of Object.entries({response_type:'code',client_id:clientId,redirect_uri:redirectUri,scope:SCOPES,state,code_challenge:challenge,code_challenge_method:'S256'}))url.searchParams.set(k,v);
  return url.toString();
}
async function tokenRequest(body,{clientId,clientSecret},fetcher){
  const response=await fetcher(`${API}/oauth/token`,{method:'POST',headers:{authorization:'Basic '+Buffer.from(`${clientId}:${clientSecret}`).toString('base64'),'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(body).toString(),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Canva token request failed');
  const v=await response.json();if(typeof v?.access_token!=='string')throw Error('Invalid Canva token');return v;
}
const saveTokens=(ref,v)=>ref.set({canva:{accessToken:v.access_token,refreshToken:v.refresh_token||null,expiresAt:Date.now()+(Number(v.expires_in)||3600)*1000-60000,connectedAt:Date.now()}},{merge:true});

// One Canva request with the person's token, refreshed first when it is about to expire (each refresh token is single use).
export function canvaClient(ref,{credentials,fetcher=fetch}){
  return async function request(method,path,{body,headers={}}={}){
    let saved=(await ref.get()).data()?.canva;if(!saved?.accessToken)error('failed-precondition','Canva를 먼저 연결해 주세요.');
    if(saved.expiresAt<Date.now()&&saved.refreshToken){try{const next=await tokenRequest({grant_type:'refresh_token',refresh_token:saved.refreshToken},credentials,fetcher);await saveTokens(ref,next);saved=(await ref.get()).data().canva;}catch{error('unauthenticated','Canva 연결이 끊겼어요. 다시 연결해 주세요.');}}
    const response=await fetcher(API+path,{method,headers:{authorization:`Bearer ${saved.accessToken}`,...headers},...(body?{body}:{}),signal:AbortSignal.timeout(30000)});
    if(response.status===401)error('unauthenticated','Canva 연결이 끊겼어요. 다시 연결해 주세요.');
    if(response.status===429)error('resource-exhausted','Canva가 잠시 쉬어 가래요. 1분 뒤에 다시 해 주세요.');
    if(!response.ok)error('unavailable','Canva에 보내지 못했어요. 잠시 후 다시 해 주세요.');
    return response.json();
  };
}

export async function handleCanva(request,db,{credentials,redirectUri,bucket,fetcher=fetch,wait=ms=>new Promise(r=>setTimeout(r,ms))}={}){
  const uid=request.auth?.uid;if(!uid)error('unauthenticated','로그인이 필요합니다.');
  const {action,input={}}=request.data||{};
  if(!['canva.status','canva.start','canva.disconnect','canva.import'].includes(action))error('invalid-argument','지원하지 않는 요청입니다.');
  await limit(db,uid,action);
  const ref=db.doc(`tmgo_private/${uid}`),configured=!!(credentials?.clientId&&credentials?.clientSecret&&redirectUri);
  if(action==='canva.status'){object(input,[]);return {configured,connected:!!(await ref.get()).data()?.canva?.accessToken};}
  if(!configured)error('failed-precondition','Canva 연결이 아직 준비되지 않았어요.');
  if(action==='canva.start'){
    object(input,['back']);const state=randomBytes(24).toString('hex'),verifier=b64url(randomBytes(48)),now=Date.now();
    const back=typeof input.back==='string'&&/^\?workspace=[a-f\d]{32}&tab=(outline(?:&outline=[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})?|materials)$/.test(input.back)?input.back:'';
    await db.doc(`tmgo_oauth/${state}`).set({uid,verifier,back,provider:'canva',expiresAt:now+10*60000,cleanupAt:Timestamp.fromMillis(now+24*3600000)});
    return {url:canvaAuthorizeUrl({clientId:credentials.clientId,redirectUri,state,challenge:b64url(createHash('sha256').update(verifier).digest())})};
  }
  if(action==='canva.disconnect'){object(input,[]);await ref.set({canva:null},{merge:true});return {connected:false};}
  // canva.import: the deck file goes to Canva as a new design; the edit link is kept on the deck for the team.
  object(input,['projectId','deckId']);
  if(typeof input.projectId!=='string'||!/^[a-f\d]{32}$/.test(input.projectId)||typeof input.deckId!=='string'||!/^[a-f\d]{16}$/.test(input.deckId))error('invalid-argument','발표 자료를 확인해 주세요.');
  const pref=db.doc(`tmgo_projects/${input.projectId}`),project=(await pref.get()).data();joined(project,uid);
  const archive=pref.collection('deckResults').doc(input.deckId),personal=ref.collection('canvaImports').doc(input.deckId);
  const deck=project.decks?.[input.deckId]||(await archive.get()).data();
  if(!deck)error('not-found','결과물을 찾지 못했어요.');
  if(!['application/pdf','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(deck.file?.type))error('invalid-argument','Canva에서 지원하는 결과물을 선택해 주세요.');
  const prior=(await personal.get()).data()||(deck.canva?.by===uid?deck.canva:null);
  if(prior?.url&&Date.now()-prior.at<29*86400000)return {url:prior.url};
  const canva=canvaClient(ref,{credentials,fetcher});
  if(prior?.designId){
    const {design}=await canva('GET',`/designs/${encodeURIComponent(prior.designId)}`);
    const url=design?.urls?.edit_url;
    if(!url)error('unavailable','Canva 디자인 주소를 받지 못했어요.');
    await personal.set({url,designId:prior.designId,projectId:input.projectId,at:Date.now()});
    return {url};
  }
  if(!bucket)error('failed-precondition','지금은 파일을 읽을 수 없어요.');
  const [file]=await bucket.file(deck.file.path).download();
  const meta={title_base64:Buffer.from(deck.title.slice(0,50)).toString('base64'),mime_type:deck.file.type};
  let {job}=await canva('POST','/imports',{body:file,headers:{'content-type':'application/octet-stream','import-metadata':JSON.stringify(meta)}});
  for(let i=0;i<20&&job?.status==='in_progress';i++){await wait(1500);({job}=await canva('GET',`/imports/${job.id}`));}
  if(job?.status!=='success')error('unavailable',job?.status==='failed'?'Canva가 이 파일을 열지 못했어요.':'Canva가 아직 만들고 있어요. 잠시 뒤 다시 눌러 주세요.');
  const design=job.result?.designs?.[0],url=design?.urls?.edit_url;if(!url)error('unavailable','Canva 디자인 주소를 받지 못했어요.');
  await personal.set({url,designId:design.id||'',projectId:input.projectId,at:Date.now()});
  return {url};
}

// The OAuth redirect: trade the code (with the PKCE verifier) for tokens and go back where the person started.
export async function handleCanvaCallback(query,db,{credentials,redirectUri,appOrigin,fetcher=fetch}){
  const state=typeof query.state==='string'&&/^[0-9a-f]{48}$/.test(query.state)?query.state:null;
  const stateRef=state&&db.doc(`tmgo_oauth/${state}`),saved=stateRef&&(await stateRef.get()).data();if(stateRef)await stateRef.delete();
  const back=status=>`${appOrigin}/${saved?.back||'?view=settings'}${saved?.back?'&':'&'}canva=${status}`;
  if(!saved||saved.provider!=='canva'||saved.expiresAt<Date.now()||query.error||typeof query.code!=='string')return back(query.error==='access_denied'?'cancelled':'error');
  try{await saveTokens(db.doc(`tmgo_private/${saved.uid}`),await tokenRequest({grant_type:'authorization_code',code:query.code,code_verifier:saved.verifier,redirect_uri:redirectUri},credentials,fetcher));return back('connected');}
  catch{return back('error');}
}
