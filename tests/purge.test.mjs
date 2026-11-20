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
