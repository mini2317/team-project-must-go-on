import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pdfLines,scheduleCandidates,readPdfLines,mountScheduleImport} from '../public/schedule-import.mjs';

const today=new Date(2026,9,24);
const item=(str,x,y,width=str.length*10)=>({str,transform:[10,0,0,10,x,y],width});
test('text pieces at one height become one line, read left to right: touching pieces join, small gaps are spaces, wide gaps are table columns',()=>{
  assert.deepEqual(pdfLines([item('발표',200,700),item('8주차',20,700.5),item('10/20',80,700),item('제',20,650,10),item('목',30,650,10),item('중간',20,600,20),item('발표',45,600,20)]),['8주차\t10/20\t발표','제목','중간 발표']);
});
test('dates in common forms become candidates named by the rest of their line; 3.5점 and bare numbers are not dates',()=>{
  const lines=['개강일: 2026년 9월 1일(화)','1주차 9/1 (화) OT 및 팀 구성','8주차 10.20.(화) 중간 발표 (팀당 10분)','12주차 11/17~11/19 코드 리뷰 주간','15주차 2026.12.08 최종 발표','최종 보고서 제출: 12월 15일 23:59까지','평가: 출석 3.5점, 팀 4명','9주차 팀별 면담','3/5 다음 학기 설명회'];
  const got=scheduleCandidates([lines],{today}).map(c=>[c.date,c.title,c.week||0]);
  assert.deepEqual(got,[['2026-09-01','개강일',0],['2026-09-01','OT 및 팀 구성',0],['2026-10-20','중간 발표 (팀당 10분)',0],['2026-11-17','코드 리뷰 주간 (~11/19)',0],['2026-12-08','최종 발표',0],['2026-12-15','최종 보고서 제출',0],['','팀별 면담',9],['2027-03-05','다음 학기 설명회',0]]);
  assert.equal(scheduleCandidates([lines],{today,termStart:'2026-09-01'}).find(c=>c.week===9).date,'2026-10-27','a week number becomes a date once week 1 is known');
  assert.deepEqual(scheduleCandidates([['2026.02.30 없는 날','13/40 아님']],{today}),[],'impossible dates are dropped');
  assert.equal(scheduleCandidates([['10/20 발표','10/20 발표']],{today}).length,1,'the same date and name is listed once');
});
test('a real PDF is read in the file order of its lines, and nothing is added without a pick',async()=>{
  const buf=await readFile(new URL('./fixtures/class-handout.pdf',import.meta.url)),file={arrayBuffer:async()=>buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)};
  const pages=await readPdfLines(file);
  assert.ok(pages[0].includes('8주차\t10.20.(화)\t중간 발표 (팀당 10분)'),'a table row is one line of cells');
  const candidates=scheduleCandidates(pages,{today});assert.ok(candidates.some(c=>c.date==='2026-12-08'&&c.title==='최종 발표'));
  // The dialog: pick a file, see candidates, tick one, add.
  const handlers={},hostHandlers={},body={innerHTML:'',addEventListener:(n,fn)=>handlers[n]=fn,querySelector:()=>null},dialog={showModal(){},close(){this.closed=true;}};
  const host={innerHTML:'',querySelector:sel=>sel==='dialog'?dialog:body,addEventListener:(n,fn)=>hostHandlers[n]=fn};
  const added=[];mountScheduleImport(host,{t:(x,v)=>v?x.replace(/\{(\w+)\}/g,(_,k)=>v[k]):x,esc:String,icon:n=>`[${n}]`,today,read:readPdfLines,onAdd:events=>added.push(...events)});
  assert.match(body.innerHTML,/data-import-file/);
  await handlers.change({target:{hasAttribute:n=>n==='data-import-file',files:[file],dataset:{}}});
  assert.match(body.innerHTML,/1주차 시작일을 정하면 날짜로 바꿔요\.<\/span><input type="date" data-import-term value="2026-09-01"/,'week 1 is prefilled from the 개강 line');assert.match(body.innerHTML,/schedule-import-month[^>]*>9월<[\s\S]*>12월</,'candidates are grouped by month');assert.equal((body.innerHTML.match(/>9월</g)||[]).length,1,'each month once, in date order');
  assert.match(body.innerHTML,/data-import-add disabled>0개 넣기/,'nothing is picked at first');
  const last=candidates.find(c=>c.title==='최종 발표');
  const add={disabled:true,textContent:''};body.querySelector=sel=>sel==='[data-import-add]'?add:null;
  await handlers.change({target:{hasAttribute:()=>false,dataset:{importPick:last.id},checked:true}});
  assert.deepEqual([add.disabled,add.textContent],[false,'1개 넣기'],'the add button follows the ticks without redrawing the list');
  await hostHandlers.click({target:{closest:()=>({hasAttribute:n=>n==='data-import-add'})}});
  assert.deepEqual(added,[{title:'최종 발표',date:'2026-12-08',checks:[]}]);assert.equal(host.innerHTML,'');
});
test('a PDF without text says it cannot be read',async()=>{
  const handlers={},body={innerHTML:'',addEventListener:(n,fn)=>handlers[n]=fn,querySelector:()=>null},host={innerHTML:'',querySelector:sel=>sel==='dialog'?{showModal(){},close(){}}:body,addEventListener(){}};
  mountScheduleImport(host,{t:x=>x,esc:String,icon:()=>'',today,read:async()=>[[],[]],onAdd(){}});
  await handlers.change({target:{hasAttribute:n=>n==='data-import-file',files:[{}],dataset:{}}});
  assert.match(body.innerHTML,/스캔한 문서는 가져올 수 없어요/);
});
test('a table row is named by the date’s own cell or the next one, not the whole row; list markers are dropped',()=>{
  const got=scheduleCandidates([['3\t10/20\t중간 발표\t공학관 301','10/27 (화)\t중간 점검\t온라인','1. 11/3 (월) 제안서 제출','① 12/1 최종 발표','- 12/8 회고']],{today}).map(c=>c.title);
  assert.deepEqual(got,['중간 발표','중간 점검','제안서 제출','최종 발표','회고']);
  assert.equal(scheduleCandidates([['3\t10/20\t중간 발표']],{today})[0].line,'3 · 10/20 · 중간 발표','the source line shows its cells readably');
});
test('short or label-style names take the bullet they sit under, particles stay with the date, and 3주차 이후 is not week 3',()=>{
  const page=['평가 방법','• TOPCIT 추가점수','○ 모집 : 08월31일~9월 10일','○ 시험 날짜 : 10월 10일','주요 일정','• 6주차 (10월16일) : 제안서 발표','• 팀 선정','○ 자기소개서 기반으로 드래프트 방식','▪ 9월 8일까지 자기소개서 제출','○ 9월 11일 수업시간','○ 3주차 이후 각 조별로 지도교수 선정'];
  const got=scheduleCandidates([page],{today}).map(c=>[c.date,c.title,c.week||0]);
  assert.deepEqual(got,[['2026-08-31','TOPCIT 추가점수 · 모집 (~9/10)',0],['2026-10-10','TOPCIT 추가점수 · 시험 날짜',0],['2026-10-16','제안서 발표',0],['2026-09-08','자기소개서 제출',0],['2026-09-11','팀 선정 · 수업시간',0]]);
});

test('an import rejected by the goal limit keeps the selection open for correction',async()=>{
 const handlers={},clicks={},body={innerHTML:'',addEventListener:(n,fn)=>handlers[n]=fn,querySelector:()=>null},dialog={showModal(){},close(){this.closed=true;}},host={innerHTML:'',querySelector:s=>s==='dialog'?dialog:body,addEventListener:(n,fn)=>clicks[n]=fn};
 mountScheduleImport(host,{t:x=>x,esc:String,icon:()=>'',read:async()=>[['2026-12-08 최종 발표']],onAdd:()=> '목표는 10개까지'});
 await handlers.change({target:{hasAttribute:n=>n==='data-import-file',files:[{}],dataset:{}}});await handlers.change({target:{hasAttribute:()=>false,dataset:{importPick:'candidate:0'},checked:true}});await clicks.click({target:{closest:()=>({hasAttribute:n=>n==='data-import-add'})}});
 assert.match(body.innerHTML,/목표는 10개까지/);assert.match(body.innerHTML,/data-import-pick="candidate:0" checked/);assert.ok(!dialog.closed);
});

test('PDF selection survives an asynchronous save failure and prevents duplicate submission while pending',async()=>{
 const handlers={},clicks={},body={innerHTML:'',addEventListener:(n,fn)=>handlers[n]=fn,querySelector:()=>null},dialog={open:true,showModal(){},close(){this.open=false;}},host={innerHTML:'',querySelector:s=>s==='dialog'?dialog:s==='[data-import-close]'?{}:body,addEventListener:(n,fn)=>clicks[n]=fn};let finish,calls=0;
 mountScheduleImport(host,{t:x=>x,esc:String,icon:()=>'',read:async()=>[['2026-12-08 최종 발표']],onAdd:()=>{calls++;return new Promise(resolve=>finish=resolve);}});
 await handlers.change({target:{hasAttribute:n=>n==='data-import-file',files:[{}],dataset:{}}});await handlers.change({target:{hasAttribute:()=>false,dataset:{importPick:'candidate:0'},checked:true}});
 const click=()=>clicks.click({target:{closest:()=>({hasAttribute:n=>n==='data-import-add'})}}),pending=click();await click();assert.equal(calls,1);finish('다시 연결해 주세요.');await pending;assert.match(body.innerHTML,/다시 연결해 주세요/);assert.match(body.innerHTML,/data-import-pick="candidate:0" checked/);assert.equal(dialog.open,true);
 const retry=click();finish();await retry;assert.equal(calls,2);assert.equal(dialog.open,false);assert.equal(host.innerHTML,'');
});

test('D206: Jev sets aside dates unrelated to the project, pre-picks the rest with goals, and the goals stay editable',async()=>{
  const buf=await readFile(new URL('./fixtures/class-handout.pdf',import.meta.url)),file={arrayBuffer:async()=>buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)};
  const handlers={},hostHandlers={},body={innerHTML:'',addEventListener:(n,fn)=>handlers[n]=fn,querySelector:()=>null},dialog={showModal(){},close(){}};
  const host={innerHTML:'',querySelector:sel=>sel==='dialog'?dialog:body,addEventListener:(n,fn)=>hostHandlers[n]=fn};
  let asked;const added=[];
  mountScheduleImport(host,{t:(x,v)=>v?x.replace(/\{(\w+)\}/g,(_,k)=>v[k]):x,esc:String,icon:n=>`[${n}]`,today,read:readPdfLines,onAdd:events=>added.push(...events),review:async events=>{asked=events;return {items:events.map(e=>({id:e.id,keep:/발표/.test(e.title),checks:/최종 발표/.test(e.title)?['slides','solution']:[]}))};}});
  await handlers.change({target:{hasAttribute:n=>n==='data-import-file',files:[file],dataset:{}}});
  assert.ok(asked.length>0&&asked.every(e=>typeof e.id==='string'&&e.title&&typeof e.line==='string'),'each found date goes to Jev with its source line');
  assert.match(body.innerHTML,/프로젝트와 관련 없어 보이는 일정 \d+개/,'the rest are folded away');
  const final=asked.find(e=>e.title==='최종 발표');assert.match(body.innerHTML,new RegExp(`data-import-pick="${final.id}" checked`),'kept dates are pre-picked');
  assert.match(body.innerHTML,new RegExp(`data-import-check="slides" data-import-id="${final.id}" aria-pressed="true"`));
  const button={dataset:{importCheck:'slides',importId:final.id},setAttribute(){},hasAttribute:()=>false};await hostHandlers.click({target:{closest:()=>button}});
  await hostHandlers.click({target:{closest:()=>({dataset:{},hasAttribute:n=>n==='data-import-add'})}});
  assert.deepEqual(added.find(e=>e.title==='최종 발표').checks,['solution'],'a goal toggled off is not added');
  assert.ok(added.every(e=>/발표/.test(e.title)),'set-aside dates are not added unless picked');
});
