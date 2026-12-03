import {liveDatabase} from './account.mjs';

export async function watchFolderReplies(uid,onValue,onError){
 const live=await liveDatabase();if(!live)throw Error('알림 연결을 확인해 주세요.');
 return live.sdk.onValue(live.sdk.ref(live.db,`runnerFolderReplies/${uid}`),s=>onValue(s.val()),onError);
}
export function connectLocalFolder({uid,project,call,onState,mode='status',subscribe=watchFolderReplies,get=fetch,events=url=>new EventSource(url),nonce=crypto.randomUUID().replaceAll('-','')}){
 let closed=false,unsubscribe=null,stream=null,answered=false,baseUrl=null,csrf=null,latestRevision=null;
 const close=()=>{closed=true;clearTimeout(timer);unsubscribe?.();stream?.close();baseUrl=null;csrf=null;latestRevision=null;};
 const fail=()=>{if(!closed)onState({state:'unavailable'});close();};
 const timer=setTimeout(fail,20000);
 const snapshot=value=>{
  if(value?.project!==project||typeof value.connected!=='boolean'||value.connected&&(typeof value.folder!=='string'||value.folder.length>4096)||value.otherProject!=null&&(typeof value.otherProject!=='string'||value.otherProject.length>120)||value.revision!=null&&(typeof value.revision!=='string'||value.revision.length>120))throw Error('Invalid local reply');
  latestRevision=value.connected?value.revision||null:null;
  // 저장소 세팅 (tmgo-document-runner.mjs repoSetupMissing): which of the runner's tool plugin, AGENTS.md and .gitignore are missing.
  const setup=value.connected&&Array.isArray(value.setup)&&['claude','codex','antigravity'].includes(value.provider)?value.setup.filter(x=>['plugin','agents','gitignore'].includes(x)):null;
  return {state:value.connected?'connected':value.otherProject?'other':'unbound',folder:value.connected?value.folder:null,otherProject:value.otherProject||null,revision:latestRevision,...(setup?{setup,provider:value.provider}:{})};
 };
 const receive=async value=>{
  if(closed||answered||value?.nonce!==nonce||value.project!==project||!Number.isInteger(value.port)||value.port<1024||value.port>65535||!(Math.abs(Date.now()-value.at)<120000))return;
  answered=true;clearTimeout(timer);unsubscribe?.();
  const url=`http://127.0.0.1:${value.port}/${nonce}/`;
  try{
   const r=await get(url+'status',{credentials:'omit',referrerPolicy:'no-referrer',targetAddressSpace:'loopback',signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error('Local read failed');
   const data=await r.json(),current=snapshot(data);if(closed)return;
   baseUrl=url;csrf=typeof data.csrf==='string'?data.csrf:null;
   clearTimeout(timer);onState(current);
   stream=events(url+'events');stream.onmessage=e=>{try{if(!closed)onState(snapshot(JSON.parse(e.data)));}catch{fail();}};
   stream.onerror=fail;
  }catch{fail();}
 };
 const disconnect=async({removeCopy=false}={})=>{
  if(closed||!baseUrl||!csrf)throw Error('연결 확인을 먼저 눌러 주세요.');
  const r=await get(baseUrl+'disconnect',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',targetAddressSpace:'loopback',headers:{'content-type':'application/json','x-tmgo-csrf':csrf},body:JSON.stringify({removeCopy:!!removeCopy,revision:latestRevision}),signal:AbortSignal.timeout(15000)});
  const body=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(body?.error||'폴더 연결을 해제하지 못했어요.');
  latestRevision=null;
  if(!closed)onState({state:'unbound',folder:null,otherProject:null,revision:null});
 };
 // Applies the missing setup in the connected folder; the runner pushes the new state on the event stream.
 const setup=async()=>{
  if(closed||!baseUrl||!csrf)throw Error('연결 확인을 먼저 눌러 주세요.');
  const r=await get(baseUrl+'setup',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',targetAddressSpace:'loopback',headers:{'content-type':'application/json','x-tmgo-csrf':csrf},body:JSON.stringify({revision:latestRevision}),signal:AbortSignal.timeout(300000)});
  const body=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(body?.error||'세팅하지 못했어요.');
  return Array.isArray(body.changed)?body.changed.filter(x=>typeof x==='string').slice(0,10):[];
 };
 onState({state:'checking'});
 (async()=>{
  try{const stop=await subscribe(uid,receive,fail);if(closed){stop?.();return;}unsubscribe=stop;
   await call('mcp.projectFolder',{projectId:project,nonce,mode});
  }catch{fail();}
 })();
 return {close,disconnect,setup};
}
