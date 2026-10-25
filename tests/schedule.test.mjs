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
test('the 일정 page lists dates in order with D-days, adds and removes rows, and drops empty ones on save',async()=>{
  const saved=[],h=harness('board',{value:{revision:3,deadline:'2099-01-01',conditions:'화요일 오후만'},save:async input=>{saved.push(input);return {board:{...input.value,revision:4}};}});
  assert.match(h.root.innerHTML,/class="schedule-event is-next"><button type="button" class="schedule-event-view" data-event-edit="event:deadline"[^>]*><span class="schedule-day"><strong>2099\.01\.01<\/strong><small>목<\/small><\/span><span class="schedule-title">마감<\/span><span class="schedule-when">D-\d+<\/span>/,'a date reads as day, weekday, name and D-day');
  assert.doesNotMatch(h.root.innerHTML,/data-event-field/,'nothing is in edit mode until a row is tapped');
  await h.fire('click',h.button({eventEdit:'event:deadline'}));assert.match(h.root.innerHTML,/is-editing[^>]*><input type="date" data-event-field="date" data-id="event:deadline" value="2099-01-01"/);
  await h.fire('click',h.button({eventDone:''}));assert.doesNotMatch(h.root.innerHTML,/is-editing/);assert.match(h.root.innerHTML,/value="화요일 오후만"/);assert.match(h.root.innerHTML,/class="settings-unsaved"[^>]*hidden/,'nothing to save yet');
  await h.fire('click',h.button({eventAdd:''}));await h.fire('click',h.button({conditionAdd:''}));
  assert.equal((h.root.innerHTML.match(/<li class="schedule-event/g)||[]).length,2);assert.match(h.root.innerHTML,/class="settings-unsaved"[^>]*aria-label="[^"]*" >[\s\S]*data-data-save/,'unsaved changes show the bar');assert.match(h.root.innerHTML,/<li class="schedule-month"[^>]*>\d{4}년 \d{1,2}월<\/li>/,'events are grouped by month');assert.match(h.root.innerHTML,/is-editing[^>]*><input type="date" data-event-field="date"/,'a new date opens ready to name');
  await h.fire('click',h.button({dataSave:''}));
  assert.equal(saved.length,1);assert.equal(saved[0].expectedRevision,3);assert.deepEqual(saved[0].value,{events:[{id:'event:deadline',title:'마감',date:'2099-01-01'}],conditions:[{id:'condition:legacy-0',text:'화요일 오후만'}]},'rows left empty are not sent');
  await h.fire('click',h.button({eventRemove:'event:deadline'}));assert.match(h.root.innerHTML,/발표나 제출처럼 정해진 날짜를 적어 두세요/);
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
