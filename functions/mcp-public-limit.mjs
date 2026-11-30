import {Timestamp} from 'firebase-admin/firestore';
import {isIP} from 'node:net';
import {hash} from './workspace-common.mjs';

// Cloud Run appends a trusted hop; never use a caller-supplied first X-Forwarded-For value.
export function oauthPeer(req){
 const forwarded=String(req.get?.('x-forwarded-for')||'').split(',').at(-1)?.trim();
 return isIP(forwarded||'')?forwarded:isIP(req.ip||'')?req.ip:isIP(req.socket?.remoteAddress||'')?req.socket.remoteAddress:'unknown';
}
export async function limitPublicOAuth(db,req,stage,now=Date.now()){
 const max={register:20,authorize:60,token:120}[stage];if(!max)throw Error('Unknown OAuth route');
 const refs=[db.doc('tmgo_limits/'+hash('oauth:'+stage+':'+oauthPeer(req))),db.doc('tmgo_limits/'+hash('oauth:'+stage+':global'))];
 return db.runTransaction(async tx=>{
  const values=await Promise.all(refs.map(async ref=>{const d=(await tx.get(ref)).data();return d&&now-d.start<60000?d:{start:now,count:0};}));
  if(values[0].count>=max||values[1].count>=max*25)return false;
  refs.forEach((ref,i)=>tx.set(ref,{start:values[i].start,count:values[i].count+1,cleanupAt:Timestamp.fromMillis(now+86400000)}));return true;
 });
}
