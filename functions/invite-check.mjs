import {hash,inviteCode,inviteStatus,limit} from './workspace-common.mjs';
// 로그인 전 초대 확인 (2026-12-03): anyone holding a link can ask whether it still works, so the answer is only the state of
// the invite, never the project or who made it. Calls are limited per caller address (20 a minute, tmgo_limits).
export async function checkInvite(request,db){
  const address=String(request.rawRequest?.ip||request.rawRequest?.headers?.['x-forwarded-for']||'unknown').split(',')[0].trim();
  await limit(db,`ip:${hash(address)}`,'invites.check');
  const code=inviteCode(request.data?.code),codeHash=hash(code);
  const invite=(await db.doc(`tmgo_invites/${codeHash}`).get()).data();
  const project=invite?(await db.doc(`tmgo_projects/${invite.projectId}`).get()).data():null;
  const status=inviteStatus(invite,project,codeHash);
  return {status:status==='exhausted'?'full':status};
}
