import {test} from 'node:test';
import assert from 'node:assert/strict';
import {purgeDeleted} from '../functions/purge.mjs';

test('deleted projects are destroyed with their files, live copy, webhook secret and invitations once 30 days pass',async()=>{
  const day=86400000,now=100*day,docs=new Map([['tmgo_projects/old',{deletedAt:now-30*day}],['tmgo_projects/recent',{deletedAt:now-3*day}],['tmgo_projects/live',{}],
    ['tmgo_invites/a',{projectId:'old'}],['tmgo_invites/b',{projectId:'recent'}],['tmgo_github/old',{secret:'x'}]]),removed=[],files=[],mirrors=[];
  const ref=path=>({path,delete:async()=>{docs.delete(path);}});
  const db={doc:ref,recursiveDelete:async r=>{removed.push(r.path);docs.delete(r.path);},
    collection:name=>({where:(field,op,value)=>({limit:()=>({get:async()=>({docs:[...docs].filter(([p,d])=>p.startsWith(name+'/')&&(op==='<='?d[field]!=null&&d[field]<=value:d[field]===value)).map(([p])=>({id:p.split('/')[1],ref:ref(p)}))})}),
      get:async()=>({docs:[...docs].filter(([p,d])=>p.startsWith(name+'/')&&d[field]===value).map(([p])=>({id:p.split('/')[1],ref:ref(p)}))})})})};
  const done=await purgeDeleted(db,{now,bucket:{deleteFiles:async o=>{files.push(o.prefix);}},live:async id=>{mirrors.push(id);}});
  assert.deepEqual(done,['old']);assert.deepEqual(removed,['tmgo_projects/old']);assert.deepEqual(files,['projects/old/']);assert.deepEqual(mirrors,['old']);
  assert.ok(!docs.has('tmgo_invites/a')&&docs.has('tmgo_invites/b'),'only the destroyed project\'s invitations go');assert.ok(!docs.has('tmgo_github/old'));
  assert.ok(docs.has('tmgo_projects/recent')&&docs.has('tmgo_projects/live'),'a project deleted 3 days ago and a live one stay');
});


test('retired map-check cleanup targets only the reviewed work, generated node and their events',async()=>{
 const {cleanupPlan,WORKS}=await import('../scripts/remove-retired-map-checks.mjs');
 const id='added:e0ab1a4513464e0ae86b3eb9',p={mapNodes:{keep:{content:'실제 구현'},[id]:{work:WORKS[1]}},mapRemovals:{[id]:{content:'잘못된 효과'}},mapLog:[{workId:WORKS[0]},{before:{id}},{type:'keep'}],workRevision:3,mapRevision:4};
 const works=Object.fromEntries(WORKS.map(id=>[id,{summary:'맵 점검'}]));works.real={summary:'실제 구현'};
 const plan=cleanupPlan(p,works,{a:{workId:WORKS[0]},b:{type:'keep'}});
 assert.deepEqual(Object.keys(plan.update.mapNodes),['keep']);assert.deepEqual(plan.update.mapRemovals,{});assert.deepEqual(plan.update.mapLog,[{type:'keep'}]);assert.deepEqual(plan.logs,['a']);assert.ok(!plan.works.includes('real'));assert.equal(plan.update.mapRevision,5);
 assert.throws(()=>cleanupPlan({...p,mapRemovals:{}},works,{}),/restored/);
 assert.throws(()=>cleanupPlan(p,{...works,[WORKS[0]]:{summary:'실제 구현'}},{}),/Unexpected/);
});
