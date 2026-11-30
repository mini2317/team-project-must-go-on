import {liveDatabase} from './account.mjs';

export async function watchFolderReplies(uid,onValue,onError){
 const live=await liveDatabase();if(!live)throw Error('알림 연결을 확인해 주세요.');
 return live.sdk.onValue(live.sdk.ref(live.db,`runnerFolderReplies/${uid}`),s=>onValue(s.val()),onError);
}
export function connectLocalFolder({uid,project,call,onState,mode='status',subscribe=watchFolderReplies,get=fetch,events=url=>new EventSource(url),nonce=crypto.randomUUID().replaceAll('-','')}){
 let closed=false,unsubscribe=null,stream=null,answered=false;
 const close=()=>{closed=true;clearTimeout(timer);unsubscribe?.();stream?.close();};
 const fail=()=>{if(!closed)onState({state:'unavailable'});close();};
 const timer=setTimeout(fail,20000);
 const snapshot=value=>{
  if(value?.project!==project||typeof value.connected!=='boolean'||value.connected&&(typeof value.folder!=='string'||value.folder.length>4096)||value.otherProject!=null&&(typeof value.otherProject!=='string'||value.otherProject.length>120))throw Error('Invalid local reply');
  return {state:value.connected?'connected':value.otherProject?'other':'unbound',folder:value.connected?value.folder:null,otherProject:value.otherProject||null};
 };
 const receive=async value=>{
  if(closed||answered||value?.nonce!==nonce||value.project!==project||!Number.isInteger(value.port)||value.port<1024||value.port>65535||!(Math.abs(Date.now()-value.at)<120000))return;
  answered=true;clearTimeout(timer);unsubscribe?.();
  const url=`http://127.0.0.1:${value.port}/${nonce}/`;
  try{
   const r=await get(url+'status',{credentials:'omit',referrerPolicy:'no-referrer',targetAddressSpace:'loopback',signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error('Local read failed');
   const current=snapshot(await r.json());if(closed)return;clearTimeout(timer);onState(current);
   stream=events(url+'events');stream.onmessage=e=>{try{if(!closed)onState(snapshot(JSON.parse(e.data)));}catch{fail();}};
   stream.onerror=fail;
  }catch{fail();}
 };
 onState({state:'checking'});
 (async()=>{
  try{const stop=await subscribe(uid,receive,fail);if(closed){stop?.();return;}unsubscribe=stop;
   await call('mcp.projectFolder',{projectId:project,nonce,mode});
  }catch{fail();}
 })();
 return {close};
}
