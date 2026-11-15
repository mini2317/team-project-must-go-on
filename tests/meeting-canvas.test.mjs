import {test} from 'node:test';
import assert from 'node:assert/strict';
import {meetingAction} from '../functions/meetings.mjs';
import {meetingFocus,renderMeeting} from '../public/meeting.mjs';
import {mountMeetingNotes} from '../public/meeting-notes.mjs';
import {mountQaDocument} from '../public/qa-document.mjs';
import {EditorState,parseDocument,writerPlugins,DecorationSet} from '../public/editor-kit.mjs';
const ui={t:s=>s,esc:s=>String(s??''),icon:()=>''};
test('members can start and finish an empty meeting without changing existing map nodes',async()=>{
 let p={name:'가상 팀',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapNodes:{saved:{role:'problem',content:'기존 판단',from:[],to:[]}},mapRevision:1};
 const ref={get:async()=>({data:()=>structuredClone(p)})},db={doc:()=>ref,runTransaction:fn=>fn({get:r=>r.get(),update:(_r,patch)=>{p={...p,...patch};}})};
 const input={projectId:'a'.repeat(32),roundId:null,expectedRevision:0,scopeRevision:0,accessRevision:0,answerRevisions:{},skipUnprepared:true};
 await assert.rejects(meetingAction('meetings.start',input,{db,uid:'outsider'}),/팀원/);
 const {meeting:m}=await meetingAction('meetings.start',input,{db,uid:'member'});assert.equal(m.phase,'active');assert.deepEqual(m.candidates,[]);assert.equal(m.question,'');
 assert.doesNotThrow(()=>meetingFocus(m,null));
 const html=renderMeeting({...ui,meeting:m,members:[],owner:true,selected:null,drafts:{}});assert.match(html,/meeting-notes-host/);assert.doesNotMatch(html,/meeting-setup|함께 검토하기|새로고침/);
 const before=structuredClone(p.mapNodes);await meetingAction('meetings.finish',{projectId:input.projectId,roundId:null,meetingId:m.id,expectedRevision:m.revision},{db,uid:'member'});assert.equal(p.openingMeeting.phase,'completed');assert.deepEqual(p.mapNodes,before);
 const oldPrep={uid:'member',content:'지난 안',preparation:{schema:'purpose-v1',stage:'ready',statement:'지난 안',reason:'',spans:[{label:'goal',start:0,end:3}]},revision:1};
 p.openingRequirements={items:{},revision:0};p.openingAnswers={member:oldPrep};p.openingAgenda={id:'old',type:'problem',question:'지난 질문',requirements:{items:{}}};
 const again=await meetingAction('meetings.start',{...input,expectedRevision:p.openingMeeting.revision},{db,uid:'member'});assert.deepEqual(again.meeting.candidates,[],'finished preparations are not replayed in a blank meeting');assert.deepEqual(p.openingAnswers.member,oldPrep);
});
test('meeting context preserves edges into and out of gap nodes',()=>{
 const m={id:'m',phase:'active',candidates:[],decisions:{},requirements:{items:{}}},board={nodes:[{id:'p',role:'problem',content:'문제'},{id:'g',role:'solution',temporary:true},{id:'e',role:'effect',content:'효과'}],edges:[{from:'p',to:'g',temporary:true},{from:'g',to:'e',temporary:true}]};
 const focused=meetingFocus(m,null,false,{board});assert.equal(focused.model.nodes.length,3);assert.deepEqual(focused.model.edges.map(e=>[e.from,e.to]),[['p','g'],['g','e']]);
});
test('an empty markdown heading has a heading-sized hint in the block, including the first block',()=>{
 const state=EditorState.create({doc:parseDocument('# '),plugins:writerPlugins('글을 쓰세요','제목')});
 const decorations=state.plugins.flatMap(p=>p.props.decorations?.(state)?.find()||[]);assert.ok(decorations.some(d=>d.type.attrs?.['data-hint']==='제목 1'));
});

test('questions that start discussions follow answerable questions with one divider',()=>{
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};
 const c=mountQaDocument(root,{...ui,suggestions:[{id:'s1',cardId:'card1',question:'논의 질문 1'},{id:'q1',question:'바로 답할 질문'},{id:'s2',cardId:'card2',question:'논의 질문 2'}],startSession:async()=>{},save:async()=>{}});
 assert.ok(root.innerHTML.indexOf('바로 답할 질문')<root.innerHTML.indexOf('qa-session-divider'));assert.ok(root.innerHTML.indexOf('qa-session-divider')<root.innerHTML.indexOf('논의 질문 1'));assert.equal(root.innerHTML.match(/qa-session-divider/g).length,1);c.dispose();
});

test('the meeting proposal list is vertical and finishing stays inside the shared document panel',()=>{
 const meeting={id:'m',phase:'active',candidates:[{id:'a',uid:'member',content:'첫 제안',preparation:{schema:'purpose-v1',statement:'첫 제안',spans:[]}}],decisions:{},requirements:{items:{}}};
 const html=renderMeeting({...ui,meeting,members:[{uid:'member',name:'팀원'}],owner:true,selected:null,drafts:{}});
 assert.match(html,/<nav class="proposal-list meeting-tabs"[^>]*aria-orientation="vertical"/);
 assert.match(html,/<aside class="meeting-document-panel"><div data-meeting-notes-host><\/div><footer[^>]*meeting-document-actions[^>]*>.*meeting-wrap.*<\/footer><\/aside>/);
 assert.doesNotMatch(html,/meeting-fixed-actions/);
});
test('the shared meeting document has a permanent heading instead of a collapse control',()=>{
 const host={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};
 const notes=mountMeetingNotes(host,{...ui,meetingId:'m',value:{meetingId:'m',revision:2,text:'보존할 회의 내용'},save:async()=>{throw Error('not expected');}});
 assert.match(host.innerHTML,/<h3>.*회의 문서<\/h3>/);assert.match(host.innerHTML,/보존할 회의 내용/);assert.doesNotMatch(host.innerHTML,/<details|<summary/);notes.dispose();
});


test('whole-proposal decisions sit under the proposal and card decisions keep their own check and cross',()=>{
 const candidate={id:'p',uid:'u',content:'문제',preparation:{schema:'problem-form-v1',topology:'problem-branches-v3',statement:'문제',spans:[{label:'problem',start:0,end:2}]}};
 const m={id:'m',phase:'active',revision:1,candidates:[candidate],decisions:{},requirements:{items:{}}};
 const html=renderMeeting({...ui,icon:n=>`<svg data-icon="${n}"></svg>`,meeting:m,members:[],owner:true,selected:'purpose:p:problem:0',drafts:{}}),rail=html.slice(0,html.indexOf('meeting-board'));
 assert.match(rail,/<button class="proposal-tab"[\s\S]*?<\/button><form data-workspace-form="meeting-review"/);assert.match(rail,/data-icon="check"/);assert.match(rail,/data-icon="close"/);assert.doesNotMatch(html.slice(html.indexOf('meeting-board')),/proposal-decision/);
 const shared={...candidate,shared:true,agenda:{targetId:'solution'},preparation:{schema:'agenda-form-v1',topology:'solution-details-v2',statement:'기술',spans:[{label:'technology',start:0,end:2}]}},cards=renderMeeting({...ui,meeting:{...m,candidates:[shared],cardDecisions:true},members:[],owner:true,selected:'purpose:p',drafts:{}});
 assert.doesNotMatch(cards.slice(0,cards.indexOf('meeting-board')),/meeting-review/);assert.match(cards.slice(cards.indexOf('meeting-board')),/meeting-selection-tools[\s\S]*card-decision/);
});
test('finishing a meeting saves the judgments picked from a nodification run as map nodes and memos (D234)',async()=>{
 const runId='b'.repeat(24),run={result:{nodes:[{id:'n1',type:'기능',text:'할 일 목록'},{id:'n2',type:'만들다 생긴 문제',text:'녹음이 길면 느림'}],links:[{from:'n1',to:'n2'}],proposals:[{node:'n1',kind:'add'},{node:'n2',kind:'new-type'}]}};
 let p={name:'가상 팀',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapNodes:{},mapRevision:1};
 const runs={[runId]:run},ref={get:async()=>({data:()=>structuredClone(p)}),collection:()=>({doc:id=>({get:async()=>({data:()=>runs[id]})})})};
 const db={doc:()=>ref,runTransaction:fn=>fn({get:r=>r.get(),update:(_r,patch)=>{p={...p,...patch};}})};
 const input={projectId:'a'.repeat(32),roundId:null,expectedRevision:0,scopeRevision:0,accessRevision:0,answerRevisions:{},skipUnprepared:true};
 const {meeting:m}=await meetingAction('meetings.start',input,{db,uid:'member'});
 const finish=nodify=>meetingAction('meetings.finish',{projectId:input.projectId,roundId:null,meetingId:m.id,expectedRevision:m.revision,nodify},{db,uid:'member'});
 await assert.rejects(finish({runId:'c'.repeat(24),picks:['n1']}),/기록이 없어요/);
 await assert.rejects(finish({runId,picks:['x']}),/판단을 확인/);
 await finish({runId,picks:['n1','n2']});
 const [[id,node],[,issue]]=Object.entries(p.mapNodes);
 assert.match(id,/^added:/);assert.equal(node.role,'feature');assert.equal(node.content,'할 일 목록');assert.equal(node.meetingId,m.id);assert.deepEqual(node.source,{nodifyRun:runId});
 assert.equal(issue.role,'issue');assert.deepEqual(issue.from,[id]);assert.equal(p.mapRevision,2);
 // No 해결할 문제 anywhere: a problem gap is on the map and the next discussion asks for it (2026-11-15).
 const gaps=Object.entries(p.mapNodes).filter(([,n])=>n.gap&&n.role==='problem');assert.equal(gaps.length,1);
 assert.match(JSON.stringify(p),new RegExp(`"nodeId":"${gaps[0][0]}","question":"회의 기록에서 이 프로젝트가 풀려는 문제를 찾지 못했어요`));
});
test('a judgment the team corrected before adding is saved with the corrected text; edits only for picked ones (D234)',async()=>{
 const runId='d'.repeat(24),run={result:{nodes:[{id:'n1',type:'기능',text:'할 일 목록'}],links:[],proposals:[{node:'n1',kind:'add'}]}};
 let p={name:'가상 팀',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapNodes:{},mapRevision:1};
 const ref={get:async()=>({data:()=>structuredClone(p)}),collection:()=>({doc:()=>({get:async()=>({data:()=>run})})})};
 const db={doc:()=>ref,runTransaction:fn=>fn({get:r=>r.get(),update:(_r,patch)=>{p={...p,...patch};}})};
 const input={projectId:'a'.repeat(32),roundId:null,expectedRevision:0,scopeRevision:0,accessRevision:0,answerRevisions:{},skipUnprepared:true};
 const {meeting:m}=await meetingAction('meetings.start',input,{db,uid:'member'});
 const finish=nodify=>meetingAction('meetings.finish',{projectId:input.projectId,roundId:null,meetingId:m.id,expectedRevision:m.revision,nodify},{db,uid:'member'});
 await assert.rejects(finish({runId,picks:['n1'],edits:{n2:'다른 것'}}),/고친 글/);
 await finish({runId,picks:['n1'],edits:{n1:'회의록에서 할 일 목록 만들기'}});
 assert.equal(Object.values(p.mapNodes)[0].content,'회의록에서 할 일 목록 만들기');
});
test('다시 이야기할 것 picked at wrap-up opens a follow-up on its new map node and queues it as 후속 논의',async()=>{
 const {agendaCards}=await import('../functions/agendas.mjs'),{mapState}=await import('../functions/workspace-common.mjs');
 const runId='e'.repeat(24),run={result:{nodes:[{id:'n1',type:'기능',text:'할 일 목록'},{id:'n2',type:'기능',text:'알림'}],links:[],proposals:[{node:'n1',kind:'add'},{node:'n2',kind:'add'}]}};
 let p={name:'가상 팀',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapNodes:{},mapRevision:1};
 const ref={get:async()=>({data:()=>structuredClone(p)}),collection:()=>({doc:()=>({get:async()=>({data:()=>run})})})};
 const db={doc:()=>ref,runTransaction:fn=>fn({get:r=>r.get(),update:(_r,patch)=>{p={...p,...patch};}})};
 const input={projectId:'a'.repeat(32),roundId:null,expectedRevision:0,scopeRevision:0,accessRevision:0,answerRevisions:{},skipUnprepared:true};
 const {meeting:m}=await meetingAction('meetings.start',input,{db,uid:'member'});
 const finish=nodify=>meetingAction('meetings.finish',{projectId:input.projectId,roundId:null,meetingId:m.id,expectedRevision:m.revision,nodify},{db,uid:'member'});
 await assert.rejects(finish({runId,picks:['n1'],followUps:['n2']}),/다시 이야기할 것/);
 await finish({runId,picks:['n1','n2'],followUps:['n1']});
 const added=Object.entries(p.mapNodes).find(([,n])=>n.content==='할 일 목록')[0],[[fid,f]]=Object.entries(p.mapRebuttals);
 assert.equal(f.kind,'followup');assert.equal(f.nodeId,added);assert.equal(f.outcome,'discuss');assert.equal(p.agendaPlan.choices[`rebut:${fid}`],'queued');
 const card=agendaCards({map:mapState(p),plan:p.agendaPlan,answers:[],mappings:[],sharedMappings:[]},'problem-solving').find(c=>c.id===`rebut:${fid}`);
 assert.ok(card,'the follow-up is a card to prepare');assert.equal(card.title,'후속 논의');assert.equal(card.followUp,true);assert.equal(card.targetId,added);
});
test('a record fixes nodes already on the map when their cards stay checked, and the record keeps its nodes, links and fixes',async()=>{
 const {historyGraph}=await import('../public/history.mjs');
 const runId='b2'.repeat(12),run={result:{nodes:[{id:'n1',type:'만들 것',text:'새 해결법'},{id:'n2',type:'기능',text:'알림',state:'버림'},{id:'n3',type:'기능',text:'투표'}],links:[{from:'n1',to:'n3'}],
  proposals:[{node:'n1',kind:'update',mapId:'s0',mapText:'기존 해결법'},{node:'n2',kind:'drop',mapId:'f0',mapText:'알림'},{node:'n3',kind:'add'}]}};
 const fresh=()=>({name:'가상 팀',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapNodes:{s0:{role:'solution',content:'기존 해결법',from:[],to:[]},f0:{role:'feature',content:'알림',from:['s0'],to:[]}},mapRevision:1});
 let p=fresh();
 const ref={get:async()=>({data:()=>structuredClone(p)}),collection:()=>({doc:()=>({get:async()=>({data:()=>run})})})};
 const db={doc:()=>ref,runTransaction:fn=>fn({get:r=>r.get(),update:(_r,patch)=>{p={...p,...patch};}})};
 const input={projectId:'a'.repeat(32),roundId:null,expectedRevision:0,scopeRevision:0,accessRevision:0,answerRevisions:{},skipUnprepared:true};
 let {meeting:m}=await meetingAction('meetings.start',input,{db,uid:'member'});
 await meetingAction('meetings.finish',{projectId:input.projectId,roundId:null,meetingId:m.id,expectedRevision:m.revision,nodify:{runId,picks:['n1','n2','n3']}},{db,uid:'member'});
 assert.equal(p.mapEdits.s0.content,'새 해결법');assert.equal(p.mapRemovals.f0.content,'알림');
 const [id,vote]=Object.entries(p.mapNodes).find(([,n])=>n.content==='투표');assert.deepEqual(vote.from,['s0'],'the new card hangs under the node its parent matched');
 const rec=p.openingMeetings[m.id].nodified;assert.equal(rec.runId,runId);assert.deepEqual(rec.parents.map(x=>x.id),['s0']);
 assert.deepEqual(rec.changes.map(c=>[c.kind,c.target,c.before,c.after]),[['edit','s0','기존 해결법','새 해결법'],['remove','f0','알림',undefined]]);
 const g=historyGraph(p.openingMeetings[m.id],[p.openingMeetings[m.id]]);
 assert.ok(g.nodes.some(n=>n.id===id&&n.fromRecord),'the 기록 tab draws the found node');assert.ok(g.edges.some(e=>e.from==='s0'&&e.to===id),'with its link');
 assert.equal(g.nodes.find(n=>n.id==='s0').content,'새 해결법');assert.ok(g.nodes.find(n=>n.id==='f0').removed);
 // Unchecked fixes leave the map as it was.
 p=fresh();({meeting:m}=await meetingAction('meetings.start',input,{db,uid:'member'}));
 await meetingAction('meetings.finish',{projectId:input.projectId,roundId:null,meetingId:m.id,expectedRevision:m.revision,nodify:{runId,picks:['n3']}},{db,uid:'member'});
 assert.equal(p.mapEdits?.s0,undefined);assert.equal(p.mapRemovals?.f0,undefined);
});
test('a record group placed on a map gap fills it: the text goes into the gap, no new node',async()=>{
 // The gap sits above a real 해결법; a gap tied to no real node is not on the map (dropLoneGaps).
 const runId='c3'.repeat(12),run={result:{nodes:[{id:'n1',type:'해결할 문제',text:'전단지 찾기가 번거롭다'}],links:[],proposals:[{node:'n1',kind:'add'}],clusters:[{id:'c1',top:'n1',nodes:['n1'],anchors:[{mapId:'g1',score:.9,fill:true}]}]}};
 let p={name:'가상 팀',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapNodes:{g1:{role:'problem',gap:true,content:'',from:[],to:[]},s1:{role:'solution',content:'메뉴 앱',from:['g1'],to:[]}},mapRevision:1};
 const ref={get:async()=>({data:()=>structuredClone(p)}),collection:()=>({doc:()=>({get:async()=>({data:()=>run})})})};
 const db={doc:()=>ref,runTransaction:fn=>fn({get:r=>r.get(),update:(_r,patch)=>{p={...p,...patch};}})};
 const input={projectId:'a'.repeat(32),roundId:null,expectedRevision:0,scopeRevision:0,accessRevision:0,answerRevisions:{},skipUnprepared:true};
 const {meeting:m}=await meetingAction('meetings.start',input,{db,uid:'member'});
 await meetingAction('meetings.finish',{projectId:input.projectId,roundId:null,meetingId:m.id,expectedRevision:m.revision,nodify:{runId,picks:['n1'],anchors:{c1:'g1'}}},{db,uid:'member'});
 assert.equal(p.mapEdits.g1.content,'전단지 찾기가 번거롭다');
 assert.equal(Object.values(p.mapNodes).filter(n=>n.role==='problem'&&!n.gap).length,0,'no new problem node');
 assert.deepEqual(p.openingMeetings[m.id].nodified.changes.map(c=>c.kind),['fill']);
});
test('직접 고르기: a group may hang under any map node its top can follow, not under one it cannot or one that is gone',async()=>{
 const runId='f'.repeat(24),run={result:{nodes:[{id:'n1',type:'기능',text:'할 일 목록'}],links:[],proposals:[{node:'n1',kind:'add'}],clusters:[{id:'c1',top:'n1',nodes:['n1'],anchors:[]}]}};
 let p={name:'가상 팀',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapNodes:{s1:{role:'solution',content:'일정 앱',from:[],to:[]},r1:{role:'result',content:'측정값',from:[],to:[]}},mapRevision:1};
 const ref={get:async()=>({data:()=>structuredClone(p)}),collection:()=>({doc:()=>({get:async()=>({data:()=>run})})})};
 const db={doc:()=>ref,runTransaction:fn=>fn({get:r=>r.get(),update:(_r,patch)=>{p={...p,...patch};}})};
 const input={projectId:'a'.repeat(32),roundId:null,expectedRevision:0,scopeRevision:0,accessRevision:0,answerRevisions:{},skipUnprepared:true};
 const {meeting:m}=await meetingAction('meetings.start',input,{db,uid:'member'});
 const finish=anchors=>meetingAction('meetings.finish',{projectId:input.projectId,roundId:null,meetingId:m.id,expectedRevision:m.revision,nodify:{runId,picks:['n1'],anchors}},{db,uid:'member'});
 await assert.rejects(finish({c1:'gone'}),/붙일 곳/);await assert.rejects(finish({c1:'r1'}),/붙일 곳/);
 await finish({c1:'s1'});assert.deepEqual(Object.values(p.mapNodes).find(n=>n.content==='할 일 목록').from,['s1']);
});
test('the team can add and take away links before adding a record: types must allow it, removals only take found links, no loops',async()=>{
 const runId='a1'.repeat(12),run={result:{nodes:[{id:'n1',type:'만들 것',text:'일정 앱'},{id:'n2',type:'기능',text:'투표'},{id:'n3',type:'기능',text:'알림'}],links:[{from:'n1',to:'n2'}],proposals:['n1','n2','n3'].map(node=>({node,kind:'add'})),clusters:[{id:'c1',top:'n1',nodes:['n1','n2'],anchors:[]},{id:'c2',top:'n3',nodes:['n3'],anchors:[]}]}};
 let p={name:'가상 팀',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapNodes:{s0:{role:'solution',content:'기존 해결법',from:[],to:[]}},mapRevision:1};
 const ref={get:async()=>({data:()=>structuredClone(p)}),collection:()=>({doc:()=>({get:async()=>({data:()=>run})})})};
 const db={doc:()=>ref,runTransaction:fn=>fn({get:r=>r.get(),update:(_r,patch)=>{p={...p,...patch};}})};
 const input={projectId:'a'.repeat(32),roundId:null,expectedRevision:0,scopeRevision:0,accessRevision:0,answerRevisions:{},skipUnprepared:true};
 const {meeting:m}=await meetingAction('meetings.start',input,{db,uid:'member'});
 const finish=links=>meetingAction('meetings.finish',{projectId:input.projectId,roundId:null,meetingId:m.id,expectedRevision:m.revision,nodify:{runId,picks:['n1','n2','n3'],links}},{db,uid:'member'});
 await assert.rejects(finish({add:[['n2','n1']]}),/이을 수 없는/,'a feature cannot lead to a solution');
 await assert.rejects(finish({remove:[['n1','n3']]}),/지울 연결/);
 await finish({add:[['s0','n3']],remove:[['n1','n2']]});
 const by=t=>Object.values(p.mapNodes).find(n=>n.content===t);
 assert.deepEqual(by('알림').from,['s0'],'a found card hangs under a map node the team chose');assert.deepEqual(by('투표').from,[],'the removed found link is gone');
});
