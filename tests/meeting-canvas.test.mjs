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
