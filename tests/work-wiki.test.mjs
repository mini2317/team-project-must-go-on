// 작업 위키 (functions/work-wiki.mjs): pages rewritten from the revision the writer read, one log line per rewrite, only real
// decision ids, the same request answered once, and the copy and MCP tools that carry them.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {updateWorkPage,readWiki,wikiFiles,workPageMarkdown} from '../functions/work-wiki.mjs';
import {contextSync} from '../functions/mcp-sources.mjs';
import {mcpCall} from '../functions/mcp.mjs';
import {workView} from '../functions/mcp-work.mjs';
import {hash} from '../functions/workspace-common.mjs';

const PID='d'.repeat(32);
function fakeDb(seed){
  const data=new Map(Object.entries(structuredClone(seed)));let writes=0;
  const doc=path=>({path,id:path.split('/').at(-1),get:async()=>({id:path.split('/').at(-1),exists:data.has(path),data:()=>structuredClone(data.get(path))}),
    set:async v=>{writes++;data.set(path,structuredClone(v));},update:async v=>{writes++;data.set(path,{...data.get(path),...structuredClone(v)});},
    collection:name=>({doc:id=>doc(`${path}/${name}/${id}`),orderBy:(field)=>({limit:n=>({get:async()=>({docs:[...data.keys()].filter(k=>k.startsWith(`${path}/${name}/`)&&k.split('/').length===path.split('/').length+2)
      .map(k=>({id:k.split('/').at(-1),data:()=>structuredClone(data.get(k))})).sort((a,b)=>(b.data()[field]||0)-(a.data()[field]||0)).slice(0,n)})})})})});
  return {data,doc,writes:()=>writes,runTransaction:async fn=>fn({get:r=>r.get(),set:(r,v)=>r.set(v),update:(r,v)=>r.update(v)})};
}
const project=()=>({name:'시간표',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapRevision:0,updatedAt:100,
  mapNodes:{'added:s':{role:'solution',content:'시간표 사진을 폰에서 읽는다',from:[],to:[],by:'owner',createdAt:1},'added:f':{role:'feature',content:'에브리타임 캡처를 표로 바꾼다',from:['added:s'],to:[],by:'owner',createdAt:1}}});
const page={page:'timetable-ocr-parser',title:'시간표 OCR 파서',body:'## 지금 상태\n48장 중 46장에서 강의를 찾는다.\n## 확인한 것\nflutter test 47개 통과.\n## 확인하지 못한 것\niOS 실행.',change:'ML Kit 결과로 파서를 고쳤다',base_revision:0};

test('a page is written from the revision it was read at; a stale writer is stopped and nothing is overwritten',async()=>{
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()});
  assert.deepEqual(await updateWorkPage(db,PID,'member',page,{agent:'Claude Code'}),{page:page.page,revision:1,repeated:false});
  const p=db.data.get(`tmgo_projects/${PID}`);assert.equal(p.wikiRevision,1);assert.ok(p.updatedAt>100,'the project version moves, so chats resync');
  // Another AI read r1 and rewrites it; a third that also read r1 is stopped.
  await updateWorkPage(db,PID,'owner',{...page,body:'## 지금 상태\n17:00 끝 강의 시간을 고쳤다. 48장 중 47장.',change:'끝 시간 5분 어긋남 고침',base_revision:1},{agent:'Codex'});
  const writes=db.writes();
  await assert.rejects(updateWorkPage(db,PID,'member',{...page,change:'옛 내용으로 덮기',base_revision:1}),/먼저 이 페이지를 고쳤어요\(지금 revision 2\)/);
  assert.equal(db.writes(),writes,'a stopped write leaves nothing');
  await assert.rejects(updateWorkPage(db,PID,'member',{...page,page:'new-topic',base_revision:3}),/아직 없는 페이지/);
  const {pages,log}=await readWiki(db,PID),saved=pages[0];
  assert.equal(saved.revision,2);assert.match(saved.body,/48장 중 47장/);assert.doesNotMatch(saved.body,/46장/,'the body is replaced, not appended');
  assert.deepEqual(saved.history.map(h=>[h.revision,h.by,h.agent,h.change]),[[1,'member','Claude Code','ML Kit 결과로 파서를 고쳤다'],[2,'owner','Codex','끝 시간 5분 어긋남 고침']]);
  assert.deepEqual(log.map(l=>[l.page,l.revision,l.change]),[[page.page,2,'끝 시간 5분 어긋남 고침'],[page.page,1,'ML Kit 결과로 파서를 고쳤다']],'one log line per rewrite, newest first');
  assert.ok(log.every(l=>!('submission' in l)),'the idempotency hash stays on the server');
});

test('a page needs a topic id, a title, a real body and one changed line; only decisions on the map; members only',async()=>{
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()});
  for(const [input,error] of [[{...page,page:'Timetable OCR'},/page는 영문 소문자/],[{...page,page:'index'},/index는 작업 위키 목록/],[{...page,page:'a'},/page는/],[{...page,title:''},/title/],[{...page,body:'짧다'},/body에/],
    [{...page,change:undefined},/change/],[{...page,change:'x'.repeat(301)},/change/],[{...page,base_revision:-1},/base_revision/],[{...page,base_revision:1.5},/base_revision/],
    [{...page,decisions:['added:zz']},/지금 맵에 없는 결정 id예요: added:zz/],[{...page,decisions:'added:f'},/decisions/],[{...page,request_id:'nothex'},/request_id/]])
    await assert.rejects(updateWorkPage(db,PID,'member',input),error,JSON.stringify(input).slice(0,60));
  await assert.rejects(updateWorkPage(db,PID,'stranger',page),/./,'not a member');
  assert.equal(db.writes(),0,'nothing was written for any of them');
  await updateWorkPage(db,PID,'member',{...page,decisions:['added:f','added:f','added:s']});
  assert.deepEqual((await readWiki(db,PID)).pages[0].decisions,['added:f','added:s'],'known ids, once each');
});

test('the same request_id answers once; a different body under that id is refused',async()=>{
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()}),id='a'.repeat(24);
  await updateWorkPage(db,PID,'member',{...page,request_id:id});
  assert.deepEqual(await updateWorkPage(db,PID,'member',{...page,request_id:id}),{page:page.page,revision:1,repeated:true});
  assert.equal((await readWiki(db,PID)).log.length,1,'a retry adds no second line');
  await assert.rejects(updateWorkPage(db,PID,'member',{...page,body:page.body+'\n다른 내용',request_id:id}),/같은 request_id로 다른 내용/);
  await assert.rejects(updateWorkPage(db,PID,'owner',{...page,request_id:id}),/같은 request_id/,'another person cannot reuse the id');
});

test('the copy carries wiki/index.md, one file per page and log.md; a rewrite sends back only what changed',async()=>{
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()});
  await updateWorkPage(db,PID,'member',{...page,decisions:['added:f']},{agent:'Claude Code'});
  const p=db.data.get(`tmgo_projects/${PID}`),first=contextSync(p,[],{},'',await readWiki(db,PID)).files;
  assert.match(first['wiki/index.md'],/\[timetable-ocr-parser\] 시간표 OCR 파서 \(r1, .*Claude Code\): wiki\/timetable-ocr-parser\.md/);
  assert.match(first['wiki/timetable-ocr-parser.md'],/^# 시간표 OCR 파서\n\n페이지: timetable-ocr-parser · revision 1[\s\S]*관련 결정: \[added:f\][\s\S]*48장 중 46장[\s\S]*## 바뀐 기록\n- .* Claude Code \(r1\): ML Kit 결과로 파서를 고쳤다/);
  assert.match(first['log.md'],/\[timetable-ocr-parser\] r1: ML Kit 결과로 파서를 고쳤다/);
  assert.match(first['index.md'],/wiki\/index\.md, wiki\/<page>\.md: 작업 위키/);
  const known=Object.fromEntries(Object.entries(first).map(([k,v])=>[k,hash(v)]));
  await updateWorkPage(db,PID,'owner',{...page,body:page.body+'\n\n## 남은 한계\n방 이름이 두 줄이면 나뉜다.',change:'한계 추가',base_revision:1});
  const next=contextSync(db.data.get(`tmgo_projects/${PID}`),[],known,'',await readWiki(db,PID));
  assert.deepEqual(Object.keys(next.files).sort(),['log.md','wiki/index.md','wiki/timetable-ocr-parser.md'],'decisions and sources did not change, so only the wiki comes back');
  assert.deepEqual(next.removed,[]);
  assert.deepEqual(Object.keys(wikiFiles({})).sort(),['log.md','wiki/index.md'],'an empty wiki still names itself');
});

test('MCP: write connections get both tools, a read-only one cannot write; read, update, conflict and sync go through the tools',async()=>{
  const db=fakeDb({[`tmgo_projects/${PID}`]:project()}),own={};
  const rpc=async(name,args={},token={uid:'member',projectId:PID,write:true})=>mcpCall({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}},{db,token,deps:{},own});
  const list=async token=>(await mcpCall({jsonrpc:'2.0',id:1,method:'tools/list'},{db,token,deps:{},own})).tools.map(t=>t.name);
  assert.ok((await list({uid:'member',projectId:PID,write:true})).includes('update_work_page'));
  const reader=await list({uid:'member',projectId:PID,write:false});assert.ok(reader.includes('read_work_page'));assert.ok(!reader.includes('update_work_page'));
  assert.match((await rpc('update_work_page',page,{uid:'member',projectId:PID,write:false})).content[0].text,/읽기 전용/);
  assert.match((await rpc('read_work_page')).content[0].text,/# 작업 위키[\s\S]*\(아직 없음\)/);
  assert.match((await rpc('update_work_page',page)).content[0].text,/timetable-ocr-parser를 r1으로 고쳤어요/);
  assert.match((await rpc('read_work_page',{page:page.page})).content[0].text,/revision 1[\s\S]*48장 중 46장/);
  const missing=await rpc('read_work_page',{page:'nope-page'});assert.equal(missing.isError,true);
  const conflict=await rpc('update_work_page',{...page,change:'덮기'}).then(r=>r,e=>({isError:true,content:[{text:e.message}]}));
  assert.equal(conflict.isError,true);assert.match(conflict.content[0].text,/먼저 이 페이지를 고쳤어요/,'the tool surfaces the conflict to the AI');
  const synced=JSON.parse((await rpc('sync_context',{known:{}})).content[0].text);
  assert.ok(synced.files['wiki/timetable-ocr-parser.md']);assert.equal(synced.version,String(db.data.get(`tmgo_projects/${PID}`).updatedAt),'the sync names the version it reflects');
  const view=await workView(db,PID,db.data.get(`tmgo_projects/${PID}`),'member',{});
  assert.equal(view.wikiPages.length,1);assert.equal(view.wikiPages[0].title,'시간표 OCR 파서');assert.ok(view.wikiPages[0].history.length<=5);
});

test('the page text keeps the latest ten changes and names who and which AI',()=>{
  const history=Array.from({length:14},(_,i)=>({revision:i+1,at:Date.UTC(2026,11,3),by:'u',agent:'Codex',change:`변경 ${i+1}`}));
  const md=workPageMarkdown({slug:'x-page',title:'제목',body:'본문 내용입니다.',revision:14,updatedAt:Date.UTC(2026,11,3),agent:'Codex',decisions:[],history});
  assert.match(md,/- 2026-12-03 Codex \(r14\): 변경 14/);assert.doesNotMatch(md,/변경 4\n/);assert.equal((md.match(/^- /gm)||[]).length,10);
});
