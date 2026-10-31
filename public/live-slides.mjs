const liveDatabase=()=>import('./account.mjs').then(m=>m.liveDatabase());

import {PROFILE_COLORS as COLORS} from '../functions/project-types.mjs';
export const peerColor=(uid,picked)=>COLORS.includes(picked)?picked:COLORS[[...String(uid)].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7)%COLORS.length];
const STALE=90000;

// Connects a slide composer to the project's live copy: slides teammates saved come in, and everyone sees who is on
// which slide and where their pointer is. Presence is not a record: it disappears when the tab closes.
export function connectLiveSlides(composer,{projectId,uid,name,load=liveDatabase}){
 let stopped=false,offs=[],mine=null,sdk=null,timer=null,beat=null,state={};
 const write=()=>{timer=null;if(stopped||!mine)return;sdk.set(mine,{name:String(name||'').slice(0,60)||'?',color:peerColor(uid),...state,at:sdk.serverTimestamp()}).catch(()=>{});};
 load().then(client=>{
  if(stopped||!client)return;({sdk}=client);const {db}=client,root=`live/${projectId}`;
  offs.push(sdk.onValue(sdk.ref(db,`${root}/outline`),snap=>{const v=snap.val();if(!v)return;try{composer.receive({revision:v.revision,sections:JSON.parse(v.sections)});}catch{}},()=>{}));
  offs.push(sdk.onValue(sdk.ref(db,`${root}/presence`),snap=>{const now=Date.now();composer.peers(Object.entries(snap.val()||{}).filter(([id,p])=>id!==uid&&now-(p.at||0)<STALE).map(([id,p])=>({uid:id,...p})));},()=>{}));
  mine=sdk.ref(db,`${root}/presence/${uid}`);sdk.onDisconnect(mine).remove().catch(()=>{});write();
  // A quiet tab still says it is here; a tab that stopped (sleep, lost network) fades out after STALE.
  beat=setInterval(write,STALE/3);
 }).catch(()=>{});
 composer.onPresence(next=>{state=Object.fromEntries(Object.entries(next).filter(([,v])=>v!==undefined&&v!==null));if(!timer)timer=setTimeout(write,80);});
 return ()=>{stopped=true;offs.forEach(off=>off());clearTimeout(timer);clearInterval(beat);if(mine)sdk.remove(mine).catch(()=>{});};
}
