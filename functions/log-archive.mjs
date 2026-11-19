// 영구 기록 (wiki/team-llm-wiki.md ⑥): project.mapLog keeps the latest 300 changes; every new entry is also copied, once,
// to tmgo_projects/{id}/log so "왜 이렇게 바뀌었나" can still be answered later in the term. Append-only: entries are
// written by id and never edited.
export function newLogEntries(before,after){
  const seen=new Set((before?.mapLog||[]).map(e=>e.id));
  return (after?.mapLog||[]).filter(e=>e?.id&&!seen.has(e.id));
}
export async function archiveLog(db,projectId,before,after){
  const fresh=newLogEntries(before,after);if(!fresh.length)return 0;
  const batch=db.batch();for(const e of fresh)batch.set(db.doc(`tmgo_projects/${projectId}/log/${e.id}`),e);
  await batch.commit();return fresh.length;
}
// The archived entries about one node, for explain.
export async function nodeLog(db,projectId,nodeId){
  const col=db.collection(`tmgo_projects/${projectId}/log`),[a,b]=await Promise.all([col.where('nodeId','==',nodeId).get(),col.where('before.id','==',nodeId).get()]);
  return [...a.docs,...b.docs].map(d=>d.data());
}
