// One-time production cleanup explicitly requested on 2026-11-22. No product UI or general-purpose delete API.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {liveMirror} from '../functions/live.mjs';
export const PROJECT='66d9f5aa22e8b52357d0f9b729799238';
export const WORKS=['24b60e688f87b09964f2d970','3e0f372cc9081b66649eb1fa','5a33ceb23c39d9dc88221e4b'];
const NODE='added:e0ab1a4513464e0ae86b3eb9';
export function cleanupPlan(project,works,logs){
  for(const id of WORKS)assert.equal(works[id]?.summary,'맵 점검',`Unexpected or missing work ${id}`);
  const node=project.mapNodes?.[NODE];
  assert.ok(!node||WORKS.includes(node.work)&&project.mapRemovals?.[NODE],'The generated node was restored or repurposed');
  const references=value=>[...WORKS,NODE].some(id=>JSON.stringify(value).includes(id));
  return {update:{
    mapNodes:Object.fromEntries(Object.entries(project.mapNodes||{}).filter(([id])=>id!==NODE)),
    mapRemovals:Object.fromEntries(Object.entries(project.mapRemovals||{}).filter(([id])=>id!==NODE)),
    mapLog:(project.mapLog||[]).filter(row=>!references(row)),
    mapRevision:(project.mapRevision||0)+1,workRevision:(project.workRevision||0)+1,updatedAt:Date.now()
  },logs:Object.keys(logs).filter(id=>references(logs[id])),works:WORKS};
}
async function main(){
  assert.ok(!process.env.FIRESTORE_EMULATOR_HOST&&!process.env.FIREBASE_DATABASE_EMULATOR_HOST,'Use the unit fixture for emulator tests');
  const require=createRequire(new URL('../functions/package.json',import.meta.url));
  const {initializeApp,applicationDefault,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),{getDatabase}=require('firebase-admin/database');
  const config=JSON.parse(await readFile(new URL('../firebase.config.json',import.meta.url),'utf8'));
  assert.equal(config.projectId,'teamprojectmustgoon');assert.ok(config.databaseURL);
  const app=initializeApp({credential:applicationDefault(),projectId:config.projectId,databaseURL:config.databaseURL}),db=getFirestore(app),ref=db.doc('tmgo_projects/'+PROJECT);
  const [initial,workSnap,logSnap]=await Promise.all([ref.get(),ref.collection('workRecords').get(),ref.collection('log').get()]);
  const p=initial.data(),works=Object.fromEntries(workSnap.docs.map(d=>[d.id,d.data()])),logs=Object.fromEntries(logSnap.docs.map(d=>[d.id,d.data()]));
  const plan=cleanupPlan(p,works,logs);
  const report={project:PROJECT,works:plan.works,logs:plan.logs,nodes:p.mapNodes?.[NODE]?1:0,inlineLogsRemoved:(p.mapLog||[]).length-plan.update.mapLog.length};
  console.log(JSON.stringify(report,null,2));
  if(!process.argv.includes('--apply')){await deleteApp(app);return;}
  await getDatabase(app).ref(`live/${PROJECT}/activity/workRevision`).get();
  const dir=await mkdtemp(join(tmpdir(),'tmgo-retired-check-backup-'));
  await writeFile(join(dir,'before.json'),JSON.stringify({project:{mapNodes:p.mapNodes,mapRemovals:p.mapRemovals,mapLog:p.mapLog,mapRevision:p.mapRevision,workRevision:p.workRevision},works:Object.fromEntries(WORKS.map(id=>[id,works[id]])),logs:Object.fromEntries(plan.logs.map(id=>[id,logs[id]]))}),{mode:0o600});
  await db.runTransaction(async tx=>{
    const [current,records,events]=await Promise.all([tx.get(ref),tx.get(ref.collection('workRecords')),tx.get(ref.collection('log'))]);
    assert.equal(current.data().mapRevision,p.mapRevision,'Map changed since review');assert.equal(current.data().workRevision,p.workRevision,'Work changed since review');
    const next=cleanupPlan(current.data(),Object.fromEntries(records.docs.map(d=>[d.id,d.data()])),Object.fromEntries(events.docs.map(d=>[d.id,d.data()])));
    for(const id of next.works)tx.delete(ref.collection('workRecords').doc(id));
    for(const id of next.logs)tx.delete(ref.collection('log').doc(id));
    tx.update(ref,next.update);
  });
  const fresh=(await ref.get()).data();
  await liveMirror(()=>getDatabase(app)).sync(PROJECT,fresh);
  for(const id of WORKS)assert.equal((await ref.collection('workRecords').doc(id).get()).exists,false);
  assert.ok(!fresh.mapNodes[NODE]&&!fresh.mapRemovals[NODE]);
  console.log('Deleted retired checks and synchronized live revision.');
  await deleteApp(app);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
