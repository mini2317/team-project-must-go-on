import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scheduleOf,scheduleLines,scheduleInput,daysUntil,addEvents} from '../functions/schedule.mjs';
import {mountProjectData} from '../public/project-data.mjs';

const uuid='0b6b6c9e-3f0a-4c55-9d2c-6b8f6f9c1a10';
test('a schedule is dated events and conditions; an older board reads as one event and one condition per line',()=>{
  assert.deepEqual(scheduleOf({deadline:'2026-12-10',conditions:'화요일 오후만\n\n 발표 10분 '}),{events:[{id:'event:deadline',title:'마감',date:'2026-12-10'}],conditions:[{id:'condition:legacy-0',text:'화요일 오후만'},{id:'condition:legacy-1',text:'발표 10분'}]});
  const board={events:[{id:'event:b',title:'최종 발표',date:'2026-12-10'},{id:'event:a',title:'중간 발표',date:'2026-11-02'}],conditions:[{id:'condition:a',text:'GPU 없음'}]};
  assert.deepEqual(scheduleLines(board),['2026-11-02 중간 발표','2026-12-10 최종 발표','GPU 없음'],'events in date order, then conditions');
  assert.deepEqual(scheduleLines(null),[]);
  assert.equal(daysUntil('2026-10-30',new Date(2026,9,24)),6);assert.equal(daysUntil('2026-10-24',new Date(2026,9,24,23,59)),0);assert.equal(daysUntil('2026-10-20',new Date(2026,9,24)),-4);
});
test('the server keeps only well-formed schedules',()=>{
  const ok={events:[{id:`event:${uuid}`,title:' 중간 발표 ',date:'2026-11-02'}],conditions:[{id:`condition:${uuid}`,text:' GPU 없음 '}]};
  assert.deepEqual(scheduleInput(ok),{events:[{id:`event:${uuid}`,title:'중간 발표',date:'2026-11-02'}],conditions:[{id:`condition:${uuid}`,text:'GPU 없음'}]},'trimmed');
  for(const bad of [{deadline:'2026-11-02',conditions:''},{events:[],conditions:[],extra:1},{events:[{...ok.events[0],date:'2026-02-30'}],conditions:[]},{events:[{...ok.events[0],title:' '}],conditions:[]},{events:[ok.events[0],ok.events[0]],conditions:[]},{events:[{...ok.events[0],id:'event:x'}],conditions:[]},{events:[],conditions:[{id:`condition:${uuid}`,text:'x'.repeat(301)}]},{events:Array.from({length:31},(_,i)=>({id:`event:legacy-${i}`,title:'a',date:'2026-11-02'})),conditions:[]}])
    assert.equal(scheduleInput(bad),null,JSON.stringify(bad).slice(0,60));
});
const harness=(kind,extra)=>{const handlers={},root={innerHTML:'',addEventListener:(n,fn)=>(handlers[n]??=[]).push(fn),querySelectorAll:()=>[],querySelector:()=>null};
  const fire=async(name,target)=>{for(const fn of handlers[name]||[])await fn({target,preventDefault(){},stopPropagation(){}});};
  const button=dataset=>{const el={dataset,hasAttribute:n=>Object.hasOwn(dataset,n.slice(5).replace(/-(\w)/g,(_,c)=>c.toUpperCase())),closest:()=>el};return el;};
  mountProjectData(root,{kind,t:(x,v)=>v?x.replace(/\{(\w+)\}/g,(_,k)=>v[k]):x,esc:String,icon:n=>`[${n}]`,graph:{nodes:[{id:'p',role:'problem',label:'해결하려는 문제',content:'문제'}],edges:[]},save:async input=>({[kind]:{...input.value,revision:1}}),...extra});
  return {root,fire,button};};
test('schedule edits are modal and atomic, cancellation does not insert a date, and a failed save keeps the input',async()=>{
 const saved=[];let fail=true;const h=harness('board',{value:{revision:3,deadline:'2099-01-01',conditions:'화요일 오후만'},save:async input=>{saved.push(structuredClone(input));if(fail)throw Error('revision conflict');return {board:{...input.value,revision:input.expectedRevision+1}};}});
 assert.match(h.root.innerHTML,/2099\.01\.01/);assert.doesNotMatch(h.root.innerHTML,/settings-unsaved|data-data-save|data-schedule-field/);
 await h.fire('click',h.button({eventAdd:''}));assert.match(h.root.innerHTML,/<dialog class="schedule-dialog"/);assert.equal((h.root.innerHTML.match(/class="schedule-event /g)||[]).length,1);await h.fire('click',h.button({scheduleCancel:''}));assert.equal(saved.length,0);assert.doesNotMatch(h.root.innerHTML,/<dialog/);
 await h.fire('click',h.button({eventEdit:'event:deadline'}));await h.fire('input',{dataset:{scheduleField:'title'},value:'새 마감',hasAttribute:()=>false});await h.fire('submit',{matches:()=>true});assert.match(h.root.innerHTML,/revision conflict/);assert.match(h.root.innerHTML,/value="새 마감"/);assert.equal(saved[0].expectedRevision,3);
 fail=false;await h.fire('submit',{matches:()=>true});assert.deepEqual(saved[0],saved[1]);assert.doesNotMatch(h.root.innerHTML,/<dialog/);assert.match(h.root.innerHTML,/새 마감/);
 await h.fire('click',h.button({eventEdit:'event:deadline'}));await h.fire('click',h.button({scheduleRemove:''}));assert.equal(saved[2].expectedRevision,4);assert.deepEqual(saved[2].value.events,[]);assert.deepEqual(saved[2].value.conditions,[{id:'condition:legacy-0',text:'화요일 오후만'}]);assert.match(h.root.innerHTML,/아직 일정이 없어요/);
});
test('the library filters source kinds, shows details beside the list and has no unused chip',async()=>{
 const sources=[{id:'a',revision:1,material:{text:'설문',blocks:[{kind:'link',url:'https://forms.example.test/x'}]},uses:[{nodeId:'p',label:'해결하려는 문제',content:'문제'}]},{id:'b',revision:1,material:{text:'',blocks:[{kind:'quote',quote:'평균 3일이 걸렸다',source:'회고록'}]},uses:[]}];
 const h=harness('materials',{sources,saveSource:async()=>({resources:sources}),upload:async()=>({}),imageUrl:async()=>'',locate:()=>{}});
 assert.match(h.root.innerHTML,/library-layout[\s\S]*library-browser[\s\S]*library-detail/);assert.doesNotMatch(h.root.innerHTML,/안 쓰임|data-source-filter="unused"|data-source-filter="file"/);
 assert.match(h.root.innerHTML,/<strong>평균 3일이 걸렸다<\/strong><small>회고록<\/small>/);assert.match(h.root.innerHTML,/data-locate="p"/);
 await h.fire('click',h.button({sourceToggle:'b'}));assert.match(h.root.innerHTML,/library-detail[\s\S]*평균 3일이 걸렸다/);assert.doesNotMatch(h.root.innerHTML,/data-locate/);
 await h.fire('click',h.button({sourceFilter:'quote'}));const rows=[...h.root.innerHTML.matchAll(/<button[^>]*data-source-toggle="[ab]"[^>]*>/g)].map(m=>m[0]);assert.match(rows[0],/hidden/);assert.doesNotMatch(rows[1],/hidden/);
});

test('dates picked from a PDF join the list as new rows without repeating one already there',()=>{
  let n=0;const list=[{id:'event:a',title:'중간 발표',date:'2026-10-20'}];
  assert.deepEqual(addEvents(list,[{title:'중간 발표 ',date:'2026-10-20'},{title:'최종 발표',date:'2026-12-08'}],()=>'event:new'+(n++)),[...list,{id:'event:new0',title:'최종 발표',date:'2026-12-08'}]);
  assert.equal(addEvents(Array.from({length:29},(_,i)=>({id:'event:'+i,title:'x'+i,date:'2026-11-01'})),[{title:'a',date:'2026-11-02'},{title:'b',date:'2026-11-03'}]).length,30,'the list stops at 30');
});
test('the 일정 page offers PDF import beside adding a date',()=>{
  const h=harness('board',{value:{revision:1,events:[],conditions:[]}});assert.match(h.root.innerHTML,/<h2>일정<\/h2>[\s\S]*class="schedule-head-actions"><button type="button" data-event-import[^>]*>\[file\] PDF에서 가져오기<\/button><button type="button" class="primary" data-event-add[^>]*>\[plus\] 일정 추가/,'both ways to add a date sit in the page header');assert.match(h.root.innerHTML,/<div data-schedule-import><\/div>/);
});

test('project purpose is separate from dated goals and only supports the offered outcomes',async()=>{
 const {goalStates,activeGoal}=await import('../functions/goal-planning.mjs');
 const value={events:[],conditions:[],goals:[],focusGoalId:null,purpose:'implementation'},saved=scheduleInput(value);
 assert.equal(saved.purpose,'implementation');assert.deepEqual(saved.goals,[]);assert.equal(scheduleOf(saved).purpose,'implementation');assert.equal(scheduleInput({...value,purpose:'custom'}),null);assert.equal(scheduleInput({...value,purpose:{kind:'proposal'}}),null);
 const opening={board:saved,sharedMappings:[],map:{}};assert.equal(goalStates(opening).length,1);assert.equal(activeGoal(opening),null,'a stored project purpose is kept but no longer steers recommendations (D204)');
});

test('schedule displays each selected goal with its matching icon without changing the editable goal',()=>{
 const value={events:[{id:'event:one',title:'발표',date:'2099-01-01'}],conditions:[],goals:[{id:'g',kind:'purpose',title:'해결할 문제, 발표 흐름, 핵심 기능 시연',eventId:'event:one',checks:[{type:'problem'},{type:'slides'},{type:'custom',text:'핵심 기능 시연'}]}]};
 for(const owner of [true,false]){const h=harness('board',{integrated:true,owner,value});assert.match(h.root.innerHTML,/\[problem\][\s\S]*해결할 문제[\s\S]*\[slides\][\s\S]*발표 흐름[\s\S]*\[edit\][\s\S]*핵심 기능 시연/);assert.equal((h.root.innerHTML.match(/data-goal-edit="g"/g)||[]).length,owner?1:0);}
});

test('D206: schedule review keeps project milestones, reads goals only for kept dates, and validates its input',async()=>{
 const {reviewSchedule}=await import('../functions/schedule-review.mjs'),{handleWorkspace}=await import('../functions/workspace.mjs'),seen=[];
 const fetcher=async(_,init)=>{const q=JSON.parse(init.body);seen.push(q);return {ok:true,text:async()=>JSON.stringify({model:'jev-1.13.0',answers:Object.fromEntries(Object.keys(q.questions).map(k=>[k,{type:'noul',noul:['keep:e1','slides:e1','problem:e1'].includes(k)?.9:.1}]))})};};
 const events=[{id:'e1',title:'최종 발표',line:'15주차 최종 발표 (팀당 10분)'},{id:'e2',title:'TOPCIT 모집',line:'TOPCIT 추가점수 모집'}];
 const r=await reviewSchedule(events,'key',fetcher);
 assert.deepEqual(r.items,[{id:'e1',keep:true,checks:['problem','slides']},{id:'e2',keep:false,checks:[]}]);
 assert.equal(seen.length,2);assert.ok(Object.keys(seen[1].questions).every(k=>k.endsWith(':e1')),'goals are asked only for kept dates');
 const data=new Map([['tmgo_profiles/u',{completedAt:1}]]),db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,v)=>data.set(ref.path,v)})};
 const call=input=>handleWorkspace({auth:{uid:'u'},data:{action:'schedule.review',expectedUid:'u',input}},db,{reviewSchedule:async e=>reviewSchedule(e,'key',fetcher)});
 assert.deepEqual((await call({events})).items[0].checks,['problem','slides']);
 await assert.rejects(call({events:[{id:'bad id!',title:'x'}]}),/확인/);await assert.rejects(call({events:[]}),/확인/);
});
