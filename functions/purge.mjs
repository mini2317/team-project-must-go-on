// 삭제한 프로젝트의 파기 (개인정보 처리방침 3항, 8항; 2026-11-20, user: "실제로 지우면 30일 내로 지우도록 해라"). projects.delete
// hides a project at once (deletedAt, no members); a day after the 30th day, this removes everything left of it: the project
// document with its subcollections (workRecords, workPages, workLog, log, nodifyRuns, mapEmbeddings), its files, its live mirror, its GitHub
// webhook secret and its invitations. Runs daily, so nothing stays past 31 days.
export const KEEP_DAYS=30;
export async function purgeDeleted(db,{bucket=null,live=null,now=Date.now(),limit=20}={}){
  const cutoff=now-(KEEP_DAYS-1)*86400000;
  const snap=await db.collection('tmgo_projects').where('deletedAt','<=',cutoff).limit(limit).get(),done=[];
  for(const d of snap.docs){
    const id=d.id;
    const invites=await db.collection('tmgo_invites').where('projectId','==',id).get();
    for(const i of invites.docs)await i.ref.delete();
    await db.doc(`tmgo_github/${id}`).delete().catch(()=>{});
    await bucket?.deleteFiles({prefix:`projects/${id}/`}).catch(()=>{});
    await live?.(id).catch(()=>{});
    await db.recursiveDelete(d.ref);
    done.push(id);
  }
  return done;
}
