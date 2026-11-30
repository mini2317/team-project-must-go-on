import {outlineDocument,validOutlineId} from '../functions/outline-merge.mjs';
import {helpGuidePage,helpGuideContent} from '../public/help-guide.mjs';
import {runTimeline} from '../public/slide-composer.mjs';
import * as delegateModule from '../public/delegate-control.mjs';
const delegateApi={...delegateModule};
import {activateWorkspaceTab,tabKey,workspaceTabs} from '../public/workspace-tabs.mjs';
import {kindLabel} from '../public/idea-context.mjs';
import {renderValidityTable,renderImplementationTree,statusMark,judgmentControls} from '../public/idea-context.mjs';
import {isValidityJudgment,isReviewable,judgmentStatus,JUDGMENT_STATUS} from '../functions/project-schema.mjs';
import {withSlots,SLOTS,owners} from '../functions/project-schema.mjs';
import {TEAM_AI_CATALOG,AI_PURPOSES} from '../functions/team-ai-catalog.mjs';
import {REVIEW_THEMES} from '../functions/review-guide.mjs';
import {isDiscussion,DISCUSSION_SCHEMA} from '../functions/discussion-results.mjs';
import {discussionEntry,renderDiscussionWorkspace,openDiscussionStart,mountDiscussionResults} from '../public/discussion-workspace.mjs';
import {nodeProse,mountNodePreviews,nodeTitle} from '../public/node-preview.mjs';
import {mapMarkdown} from '../public/map-markdown.mjs';
import {mountMeetingWorkbench,renderWorkbench,workbenchKinds} from '../public/meeting-workbench.mjs';
import {reviewRelations} from '../functions/relation-reviews.mjs';
import {methodsFor,mountMethodPreparation} from '../public/method-preparation.mjs';
import {isProblemTopology,sharedPreparation,discussionLook,DISCUSSION_LOOKS} from '../functions/project-types.mjs';
import {renderMarkdown} from '../public/markdown-preview.mjs';
import {presentationQuestions,unansweredQuestions} from '../public/presentation-questions.mjs';
import {mountWeightTriangle} from '../public/weight-triangle.mjs';
import {mountQaDocument} from '../public/qa-document.mjs';
import {mountMeetingNotes} from '../public/meeting-notes.mjs';
import {MEETING_FILE_ACCEPT,readMeetingFile} from '../public/meeting-import.mjs';
import {renderNodeDocument} from '../public/preparation-form.mjs';
import {mountSharedPreparation} from '../public/shared-preparation.mjs';
import {newGoal,GOAL_PRESETS} from '../functions/goal-planning.mjs';
import {mountContentTranslation} from '../public/content-translation.mjs';
import {mountDocumentWriters,setWriterTranslation,setWriterImporter} from '../public/document-writer.mjs';
import {notionStatus,connectNotion,disconnectNotion,pickNotionPage,importNotionPage,exportToNotion,setNotionContext} from '../public/notion.mjs';
import {mountEvidenceTypes} from '../public/evidence.mjs';
import {mountProjectData} from '../public/project-data.mjs';
import {graphResources} from '../functions/preparation-graph.mjs';
import {moveItem,orderGrip,mountReordering} from '../public/reorder.mjs';
import {moveCrop,resizeCrop,resizedBox} from '../public/image-editor.mjs';
import {historyGraph,renderHistory,meetingMarkdown,recordQuestions} from '../public/history.mjs';
import {sourceView,sourceRanges} from '../public/nodify-view.mjs';
import {agendaCards,preparationCards,MEMO_TOPICS} from '../functions/agendas.mjs';
import {renderAgendaDeck,renderAgendaContext,deckCards,capacityReview} from '../public/agenda-deck.mjs';
import {openRebuttals,rebuttalIds} from '../functions/evidence-types.mjs';
import {peerColor} from '../public/live-slides.mjs';
import {PROFILE_COLORS} from '../functions/project-types.mjs';
import {formDraft as currentFormDraft,formSubmission,mountPreparationForm,renderMaterial,renderMaterials,nodeDescription,renderNodeAssets,renderNodeContent,materialText,nodeText} from '../public/preparation-form.mjs';
import {meetingMappings,memoParents,addable,linkPlan,nextRoles,previousRoles,nodeRole,additionPlan,draftPrompt,retargetable,suggestedLinks,linkOptions,linkable,applyMapLinks,dedupeGaps} from '../functions/preparation-graph.mjs';
import {meetingGraph,renderMeeting,meetingFocus,decisionMark} from '../public/meeting.mjs';
import {firstSessionDraft,mountFirstSession,purposeAnalysis} from '../public/first-session.mjs';
import {selectSpan} from '../public/spans.mjs';
import qrcode from 'qrcode-generator';
import {openingGraph,sharedGraph,mountOpeningGraph,mapControls,nodeCard,nodeIcon,futureDiscussionGraph,layoutOpeningGraph,edgeDirection,trimGraphSpace,fixedRoute,settleGraph,stretchLimit} from '../public/workspace-graph.mjs';
import {test} from 'node:test';
import {createHash,randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {profileInput,validInvite,inviteStatus,handleWorkspace,preparationInput,openingPhase,ownProfile,sharedProfile} from '../functions/workspace.mjs';
import {scheduleLines} from '../functions/schedule.mjs';
import {isSolutionTopology,PROJECT_TYPES,NODE_TYPES,projectKind,PREPARATION_ITEMS,PREPARATION_MODES,preparationItems,openingQuestion,translateQuestion,questionMarkup,personalQuestion,answerKey,FORM_SCHEMA,FORM_ITEMS,FORM_TOPOLOGY,formItems,formPreparationItems,missingPreparation} from '../functions/project-types.mjs';

const listen=(handlers,name,fn)=>{const previous=['input','change'].includes(name)&&handlers[name];handlers[name]=previous?event=>{const a=previous(event),b=fn(event);return a?.then||b?.then?Promise.all([a,b]):b;}:fn;};
// These fixtures exercise the saved v1 chain; new branching preparations are covered in domain.test.mjs.
const formDraft=(answer,cached,agenda)=>{const draft=currentFormDraft(answer||(!agenda?{preparation:{schema:FORM_SCHEMA,spans:[]}}:null),cached,agenda);delete draft.topology;return draft;};
const setAccountProfile=()=>{};
const code=(await readFile(new URL('../public/workspace.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
const localeDictionaries=Object.fromEntries(await Promise.all(['ko','en','zh','ja'].map(async lang=>[lang,JSON.parse(await readFile(new URL(`../public/locales/${lang}.json`,import.meta.url),'utf8'))])));
const localeCode=(await readFile(new URL('../public/locale.mjs',import.meta.url),'utf8')).replace('__LOCALE_DICTIONARIES__',JSON.stringify(localeDictionaries)).replace(/^export /gm,'');
const localeFixture=()=>({...runInNewContext(localeCode+'\n({t,language,setLanguage,watchLanguage,dateLabel,timeLabel,LANGUAGES})'),...delegateApi,activateWorkspaceTab,tabKey,workspaceTabs,kindLabel});
const fields=runInNewContext(code+'\nprofileFields');
const mount=runInNewContext(code+'\nmountWorkspace',{...localeFixture(),openHelpGuide:()=>{},helpGuidePage,helpGuideContent,outlineDocument,validOutlineId,isDiscussion,discussionLook,DISCUSSION_LOOKS,discussionEntry,renderDiscussionWorkspace,openDiscussionStart,mountDiscussionResults,GOAL_PRESETS,nodeProse,mountMeetingWorkbench,renderWorkbench,workbenchKinds,mapMarkdown,sourceView,sourceRanges,nodifyPicks:()=>null,clearNodifyPicks:()=>{},mountNodify:()=>{},nodifyAdditions:()=>({nodes:{},memos:{}}),reviewRelations,methodsFor,isProblemTopology,sharedPreparation,mountMethodPreparation,renderMarkdown,presentationQuestions,unansweredQuestions,deckCards,capacityReview,openRebuttals,rebuttalIds,peerColor,PROFILE_COLORS,setWriterTranslation,mountDocumentWriters,setWriterImporter,notionStatus,connectNotion,disconnectNotion,pickNotionPage,importNotionPage,exportToNotion,setNotionContext,mountWeightTriangle,mountQaDocument,mountMeetingNotes,MEETING_FILE_ACCEPT,readMeetingFile,mountNodePreviews,renderNodeDocument,clearTimeout,setTimeout,connectLiveProject:()=>({render(){},dispose(){}}),renderProblemChoice:()=>'problem choice',mountSharedPreparation,mountContentTranslation,mountProjectData,moveItem,mountReordering,structuredClone,mountEvidenceTypes,setAccountProfile,isSolutionTopology,PROJECT_TYPES,NODE_TYPES,scheduleLines,projectKind,PREPARATION_ITEMS,PREPARATION_MODES,preparationItems,openingQuestion,translateQuestion,questionMarkup,personalQuestion,answerKey,FORM_ITEMS,FORM_TOPOLOGY,formItems,formPreparationItems,qrcode,openingGraph,sharedGraph,mountOpeningGraph,mapControls,nodeCard,nodeIcon,futureDiscussionGraph,firstSessionDraft,mountFirstSession,meetingGraph,renderMeeting,meetingFocus,decisionMark,memoParents,addable,linkPlan,nextRoles,previousRoles,nodeRole,additionPlan,draftPrompt,retargetable,suggestedLinks,linkOptions,renderMaterial,renderMaterials,nodeDescription,renderNodeAssets,renderNodeContent,nodeText,formSubmission,projectFileUrl:async()=>'',uploadProjectFile:async()=>({}),downloadProjectFile:async()=>{},agendaCards,preparationCards,MEMO_TOPICS,meetingMappings,renderAgendaDeck,renderAgendaContext,historyGraph,renderHistory,meetingMarkdown,URL,URLSearchParams,location:{search:''}});
const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8'),boot=html.match(/<script data-workspace-boot>([\s\S]*?)<\/script>/)[1];
test('a returning guest never flashes the signed-in sidebar while auth is still restoring',()=>{
 const run=runInNewContext(code+'\nmountWorkspace',{...localeFixture(),openHelpGuide:()=>{},helpGuidePage,helpGuideContent,outlineDocument,validOutlineId,isDiscussion,discussionLook,DISCUSSION_LOOKS,discussionEntry,renderDiscussionWorkspace,openDiscussionStart,mountDiscussionResults,GOAL_PRESETS,nodeProse,mountMeetingWorkbench,renderWorkbench,workbenchKinds,mapMarkdown,sourceView,sourceRanges,nodifyPicks:()=>null,clearNodifyPicks:()=>{},mountNodify:()=>{},nodifyAdditions:()=>({nodes:{},memos:{}}),reviewRelations,methodsFor,isProblemTopology,sharedPreparation,mountMethodPreparation,renderMarkdown,presentationQuestions,unansweredQuestions,deckCards,capacityReview,openRebuttals,rebuttalIds,peerColor,PROFILE_COLORS,setWriterTranslation,mountDocumentWriters,setWriterImporter,notionStatus,connectNotion,disconnectNotion,pickNotionPage,importNotionPage,exportToNotion,setNotionContext,mountWeightTriangle,mountQaDocument,mountMeetingNotes,MEETING_FILE_ACCEPT,readMeetingFile,mountNodePreviews,renderNodeDocument,mountContentTranslation,PREPARATION_MODES,mountReordering,location:{search:''},URLSearchParams,localStorage:{getItem:()=>null}}),app={innerHTML:'',addEventListener(){},querySelector:()=>null};
 run({classicDiscussion:true,app,icon:()=>'',esc:String,call:async()=>{},watch:next=>next({ready:false,user:null,configured:null})});assert.match(app.innerHTML,/welcome-page/);assert.doesNotMatch(app.innerHTML,/workspace-sidebar|Firebase 웹 설정 후/);
});
test('before modules load the shell keeps the account inside its sidebar; retired mockup entry points open the workspace',()=>{
 assert.match(html,/<div hidden data-account-staging>\s*<header id="account"/);
 for(const [search,kind,project] of [['','projects',false],['?workspace=one','ideas',true],['?workspace=one&tab=sessions','sessions',true],['?workspace=one&tab=goals','board',true],['?workspace=one&tab=board','board',true],['?view=settings','settings',false],['?workspace=one&tab=settings','project-settings',true]]){
  const account={hidden:true},app={innerHTML:'',querySelector:()=>({append:node=>{assert.equal(node,account);account.parent='sidebar';}})};
  runInNewContext(boot,{URLSearchParams,location:{search},document:{getElementById:id=>id==='account'?account:app}});
  assert.equal(account.hidden,false);assert.equal(account.parent,'sidebar');assert.match(app.innerHTML,new RegExp(`data-loading-view="${kind}"`));assert.match(app.innerHTML,/workspace-page-heading/);
  assert.equal(app.innerHTML.includes('workspace-project'),project);assert.equal(app.innerHTML.includes('home-join'),search==='');
 }
 // The old local mockup (?demo, ?project=, ?flow=differentiation) is retired: those addresses show the workspace shell.
 for(const search of ['?demo=1','?project=legacy','?flow=differentiation']){
  const account={hidden:true},app={innerHTML:'',querySelector:()=>({append:()=>{account.parent='sidebar';}})};
  runInNewContext(boot,{URLSearchParams,location:{search},document:{getElementById:id=>id==='account'?account:app}});
  assert.equal(account.parent,'sidebar');assert.match(app.innerHTML,/workspace-app/);
 }
});

test('the home join action stays in the page heading throughout pending and loaded states',async()=>{
 let complete,observer;
 const app={innerHTML:'',addEventListener(){},querySelector:()=>null};
 mount({classicDiscussion:true,app,icon:()=>'',esc:String,watch:fn=>{observer=fn;fn({ready:false,user:null});},call:()=>new Promise(resolve=>complete=resolve)});
 const heading=()=>app.innerHTML.match(/<header class="workspace-page-heading">([\s\S]*?)<\/header>/)[1];
 assert.match(heading(),/class="home-join" disabled/);assert.match(app.innerHTML,/workspace-skeleton/);
 observer({ready:true,user:{uid:'owner'}});assert.match(heading(),/home-join/);
 complete({profile:{name:'가상'},projects:[]});await new Promise(resolve=>setImmediate(resolve));
 assert.match(heading(),/class="home-join" data-workspace-action="join"/);assert.doesNotMatch(app.innerHTML,/home-toolbar|workspace-skeleton/);
 assert.ok(app.innerHTML.indexOf('data-workspace-action="join"')<app.innerHTML.indexOf('workspace-page-content'));
});
test('contact profile accepts name, contact email, GitHub handle and optional phone only',()=>{
  const valid={name:'팀원',email:'member@example.test',github:'@team-member',phone:''};
  assert.deepEqual(profileInput(valid),{...valid,github:'team-member',studentId:''});
  assert.equal(profileInput({...valid,studentId:' 20231234 '}).studentId,'20231234','student ID is optional and trimmed');assert.throws(()=>profileInput({...valid,studentId:'2023 1234'}));assert.throws(()=>profileInput({...valid,studentId:'1'.repeat(21)}));
  for(const input of [{...valid,name:''},{...valid,email:'invalid'},{...valid,github:'https://github.com/member'},{...valid,github:'invalid--handle'},{...valid,phone:'abc'},{...valid,ownerId:'other'},{...valid,bio:'intro'},{...valid,phone:1}])assert.throws(()=>profileInput(input));
  assert.equal(profileInput({...valid,phone:'010-1234-5678'}).phone,'010-1234-5678');
});
test('Google profile fills editable defaults and saved contact values take precedence',()=>{
  assert.deepEqual(JSON.parse(JSON.stringify(fields({}, {displayName:'구글 이름',email:'google@example.test'}))),{name:'구글 이름',email:'google@example.test',github:'',phone:'',studentId:''});
  assert.equal(fields({email:'contact@example.test',name:'팀 이름'},{email:'google@example.test'}).email,'contact@example.test');
});
test('signed-out transition clears rendered project contacts immediately',()=>{
  let observer;
  const app={innerHTML:'비공개 연락처',addEventListener(){}};
  mount({classicDiscussion:true,app,icon:()=>'',esc:x=>x,watch:next=>{observer=next;next({ready:true,configured:true,user:null});},call:()=>assert.fail('signed out must not query')});
  assert.ok(!app.innerHTML.includes('비공개 연락처'));assert.match(app.innerHTML,/Google 계정으로 로그인/);
  observer({ready:false,configured:true,user:null});assert.match(app.innerHTML,/workspace-skeleton/);
});
test('a late account response cannot display a previous account after signout',async()=>{
  let observer,complete;
  const app={innerHTML:'',addEventListener(){}};
  mount({classicDiscussion:true,app,icon:()=>'',esc:x=>x,watch:next=>{observer=next;next({ready:true,user:{uid:'a'}});},call:()=>new Promise(resolve=>{complete=resolve;})});
  observer({ready:true,configured:true,user:null});
  complete({profile:{name:'이전 계정'},projects:[{id:'a',name:'비공개 프로젝트'}]});
  await Promise.resolve();await Promise.resolve();
  assert.ok(!app.innerHTML.includes('비공개 프로젝트'));assert.match(app.innerHTML,/Google 계정으로 로그인/);
});

test('expired, exhausted, revoked and replaced invitations cannot authorize membership',()=>{
  const invite={expiresAt:Date.now()+60000,uses:0,maxUses:20},project={activeInviteHash:'current'};
  assert.doesNotThrow(()=>validInvite(invite,project,'current'));
  for(const [i,p,key] of [[null,project,'current'],[invite,null,'current'],[{...invite,expiresAt:Date.now()-1},project,'current'],[{...invite,uses:20},project,'current'],[{...invite,revoked:true},project,'current'],[invite,project,'old']])assert.throws(()=>validInvite(i,p,key),e=>e.code==='not-found');
});

test('the server rejects an action bound to another account before any database access',async()=>{
  await assert.rejects(handleWorkspace({auth:{uid:'new'},data:{action:'profile.save',input:{},expectedUid:'old'}},{}),e=>e.code==='permission-denied');
});

async function creationFixture(create=async()=>({project:{id:'created'}}),reducedMotion=false,invite=async()=>({code:'x'.repeat(22),expiresAt:Date.now()+60000,maxUses:20}),projects=[],search='') {
  const handlers={},calls=[],destinations=[],animations=[],status={};let observer,goalOptions;
  const requestId='12345678-1234-4234-8234-123456789abc';
  const app={innerHTML:'',addEventListener:(event,handler)=>{handlers[event]=handler;},querySelector:()=>({focus(){},animate:frames=>animations.push(frames),parentElement:{},classList:{toggle(){}}})};
  const location={search,pathname:'/',origin:'https://app.example.test',assign:value=>destinations.push(value)};
  const locale=localeFixture();
  const mount=runInNewContext(code+'\nmountWorkspace',{...locale,openHelpGuide:()=>{},helpGuidePage,helpGuideContent,...delegateApi,runTimeline,outlineDocument,validOutlineId,open:(...a)=>globalThis.open?.(...a),isDiscussion,discussionLook,DISCUSSION_LOOKS,discussionEntry,renderDiscussionWorkspace,openDiscussionStart,mountDiscussionResults,GOAL_PRESETS,nodeProse,mountMeetingWorkbench,renderWorkbench,workbenchKinds,mapMarkdown,sourceView,sourceRanges,nodifyPicks:()=>null,clearNodifyPicks:()=>{},mountNodify:()=>{},nodifyAdditions:()=>({nodes:{},memos:{}}),reviewRelations,methodsFor,isProblemTopology,sharedPreparation,mountMethodPreparation,renderMarkdown,presentationQuestions,unansweredQuestions,deckCards,capacityReview,openRebuttals,rebuttalIds,peerColor,PROFILE_COLORS,setWriterTranslation,mountDocumentWriters,setWriterImporter,notionStatus,connectNotion,disconnectNotion,pickNotionPage,importNotionPage,exportToNotion,setNotionContext,mountWeightTriangle,mountQaDocument,mountMeetingNotes,MEETING_FILE_ACCEPT,readMeetingFile,nodeTitle,mountNodePreviews,renderNodeDocument,mountGoalPlanner:(_root,options)=>{goalOptions=options;return {dispose(){},dirty:()=>false};},clearTimeout,setTimeout,connectLiveProject:()=>({render(){},dispose(){}}),renderProblemChoice:()=>'problem choice',mountSharedPreparation,mountContentTranslation,moveItem,mountReordering,structuredClone,mountEvidenceTypes,setAccountProfile,isSolutionTopology,PROJECT_TYPES,NODE_TYPES,scheduleLines,projectKind,PREPARATION_ITEMS,PREPARATION_MODES,preparationItems,openingQuestion,translateQuestion,questionMarkup,personalQuestion,answerKey,FORM_ITEMS,FORM_TOPOLOGY,formItems,formPreparationItems,qrcode,openingGraph,sharedGraph,mountOpeningGraph,mapControls,nodeCard,nodeIcon,futureDiscussionGraph,firstSessionDraft,mountFirstSession,meetingGraph,renderMeeting,meetingFocus,decisionMark,memoParents,addable,linkPlan,nextRoles,previousRoles,nodeRole,additionPlan,draftPrompt,retargetable,suggestedLinks,linkOptions,renderMaterial,renderMaterials,nodeDescription,renderNodeAssets,renderNodeContent,nodeText,formSubmission,projectFileUrl:async()=>'',uploadProjectFile:async()=>({}),downloadProjectFile:async()=>{},agendaCards,preparationCards,MEMO_TOPICS,meetingMappings,renderAgendaDeck,renderAgendaContext,historyGraph,renderHistory,meetingMarkdown,URL,URLSearchParams,location,matchMedia:()=>({matches:reducedMotion}),crypto:{randomUUID:()=>requestId},FormData:class{constructor(form){return Object.entries(form.values);}}});
  mount({classicDiscussion:true,app,icon:()=>'',esc:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),watch:next=>{observer=next;next({ready:true,user:{uid:'owner'}});},call:async(action,input)=>{
    calls.push({action,input});
    if(action==='account')return {profile:{name:'팀원'},projects};
    if(action==='invites.create')return invite();
    return create(input);
  }});
  await Promise.resolve();await Promise.resolve();
  return {app,calls,destinations,animations,status,observer,requestId,locale,handlers,
    goalOptions:()=>goalOptions,
    saveGoal:(goal=newGoal('proposal','plan:'+requestId))=>goalOptions.save({value:{events:[],conditions:[],goals:[goal],focusGoalId:goal.id},expectedRevision:0}),
    click:action=>handlers.click({target:{closest:()=>({dataset:{workspaceAction:action}})}}),
    input:(name,value)=>handlers.input({target:{name,value,closest:()=>true}}),
    submit:(values,starting=false)=>handlers.submit({preventDefault(){},target:{closest:()=>({dataset:{workspaceForm:'create',requestId},values,querySelector:()=>status,querySelectorAll:()=>[]})}})
  };
}
test('a title creates the project and goes straight to the invitation (no schedule step)',async()=>{
  const f=await creationFixture();await f.click('create');await f.submit({name:'  '});assert.match(f.status.textContent,/이름을 입력/);
  await f.submit({name:'우리 팀'});await new Promise(r=>setImmediate(r));
  for(const label of ['제목','초대'])assert.ok(f.app.innerHTML.includes(`<strong>${label}</strong>`));assert.ok(!f.app.innerHTML.includes('<strong>일정과 목표</strong>'));assert.doesNotMatch(f.app.innerHTML,/data-creation-goal|name="projectType"/);
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls.find(c=>c.action==='projects.create'))),{action:'projects.create',input:{name:'우리 팀',projectType:'problem-solving',requestId:f.requestId,initialBoard:{events:[],goals:[],focusGoalId:null,purpose:null}}});
  assert.match(f.app.innerHTML,/초대 QR코드/);assert.deepEqual(f.destinations,[]);await f.submit({});assert.deepEqual(f.destinations,['?workspace=created&tab=sessions']);
});
test('a failed creation retries the same request before the optional invite',async()=>{
  let attempts=0;const f=await creationFixture(async()=>{if(!attempts++)throw {code:'functions/unavailable'};return {project:{id:'created'}};});
  await f.click('create');await f.submit({name:'재시도'});await new Promise(r=>setImmediate(r));assert.match(f.status.textContent,/서버에 연결하지 못/);assert.deepEqual(f.destinations,[]);
  await f.submit({name:'재시도'});await new Promise(r=>setImmediate(r));
  const writes=f.calls.filter(c=>c.action==='projects.create');assert.equal(writes.length,2);assert.deepEqual(writes[0].input,writes[1].input);
  assert.equal(writes[0].input.projectType,'problem-solving');await f.submit({});assert.deepEqual(f.destinations,['?workspace=created&tab=sessions']);
});
test('the invitation step issues a real callable request for the just-created project',async()=>{
  const f=await creationFixture();await f.click('create');await f.submit({name:'초대'});await new Promise(r=>setImmediate(r));
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls.at(-1))),{action:'invites.create',input:{projectId:'created'}});
  assert.ok(f.app.innerHTML.includes('https://app.example.test/?invite='+'x'.repeat(22)));
});
test('software kind previews match the problem form while retaining the game question',()=>{
  assert.deepEqual(PROJECT_TYPES.map(type=>type.id),['game','problem-solving']);
  assert.equal(projectKind('problem-solving').question,openingQuestion(formPreparationItems(undefined,'problem-branches-v3')));assert.match(projectKind('game').question,/현재 프로젝트에서 해결하거나 달성하려는 것은 무엇이며, 왜 그것이 중요하다고 생각하나요/);
  for(const value of ['',undefined,'constructor','web',{},[]])assert.equal(projectKind(value),null);
});
test('closing the creation screen retains the draft, switching accounts discards it',async()=>{
  const f=await creationFixture();await f.click('create');assert.doesNotMatch(f.app.innerHTML,/creation-close|취소/);f.input('name','이전 계정의 초안');
  await f.click('home');assert.match(f.app.innerHTML,/<h1>프로젝트<\/h1>/);
  await f.click('create');assert.match(f.app.innerHTML,/value="이전 계정의 초안"/);
  f.observer({ready:true,user:{uid:'other'}});await Promise.resolve();await Promise.resolve();
  await f.click('create');assert.doesNotMatch(f.app.innerHTML,/이전 계정의 초안/);
});

test('the active pill slides from the title to the invitation on a two-step track',async()=>{
  const f=await creationFixture();await f.click('create');await f.submit({name:'pill'});await new Promise(r=>setImmediate(r));
  assert.match(f.app.innerHTML,/class="creation-track is-two" style="--creation-step:1"/);
  assert.equal(f.animations.length,1);assert.equal(f.animations[0][0].transform,'translateX(0%)');assert.equal(f.animations[0][1].transform,'translateX(100%)');
});

test('language changes retain the creation name across the account boundary',async()=>{
  const f=await creationFixture();await f.click('create');f.input('name','한글 제목 / 팀');f.locale.setLanguage('en');assert.match(f.app.innerHTML,/Give your project a title/);assert.match(f.app.innerHTML,/한글 제목/);
  f.locale.setLanguage('ko');assert.match(f.app.innerHTML,/한글 제목/);assert.doesNotMatch(f.app.innerHTML,/name="projectType"/);
  f.observer({ready:true,configured:true,user:null});assert.doesNotMatch(f.app.innerHTML,/한글 제목/);assert.match(f.app.innerHTML,/Sign in with Google|Google 계정으로 로그인/);
});
test('language preference survives reload and unavailable browser storage does not break switching',()=>{
  const storage=new Map();const context={localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}};
  const make=()=>runInNewContext(localeCode+'\n({language,setLanguage,t})',{...context});
  const a=make();a.setLanguage('en');assert.equal(make().t('초대'),'Invite');a.setLanguage('invalid');assert.equal(a.language(),'en');
  const blocked=runInNewContext(localeCode+'\n({language,setLanguage})',{localStorage:{getItem(){throw Error();},setItem(){throw Error();}}});
  blocked.setLanguage('en');assert.equal(blocked.language(),'en');
});
test('changing language keeps unsaved contact fields without querying or saving',async()=>{
  const locale=localeFixture(),handlers={},values={name:'작성 중 이름',email:'unsaved@example.test',github:'draft-handle',phone:''};
  let form,calls=0,lastHtml='';
  const app={addEventListener:(name,fn)=>listen(handlers,name,fn),querySelector:()=>null,querySelectorAll:()=>form?[form]:[]};
  Object.defineProperty(app,'innerHTML',{set(html){
    lastHtml=html;form=html.includes('data-workspace-form="profile"')?{dataset:{workspaceForm:'profile'},elements:Object.keys(values).map(name=>({name,type:'text',value:''}))}:null;
  }});
  const mount=runInNewContext(code+'\nmountWorkspace',{...locale,openHelpGuide:()=>{},helpGuidePage,helpGuideContent,...delegateApi,runTimeline,outlineDocument,validOutlineId,isDiscussion,discussionLook,DISCUSSION_LOOKS,discussionEntry,renderDiscussionWorkspace,openDiscussionStart,mountDiscussionResults,GOAL_PRESETS,nodeProse,mountMeetingWorkbench,renderWorkbench,workbenchKinds,mapMarkdown,sourceView,sourceRanges,nodifyPicks:()=>null,clearNodifyPicks:()=>{},mountNodify:()=>{},nodifyAdditions:()=>({nodes:{},memos:{}}),reviewRelations,methodsFor,isProblemTopology,sharedPreparation,mountMethodPreparation,renderMarkdown,presentationQuestions,unansweredQuestions,deckCards,capacityReview,openRebuttals,rebuttalIds,peerColor,PROFILE_COLORS,setWriterTranslation,mountDocumentWriters,setWriterImporter,notionStatus,connectNotion,disconnectNotion,pickNotionPage,importNotionPage,exportToNotion,setNotionContext,mountWeightTriangle,mountQaDocument,mountMeetingNotes,MEETING_FILE_ACCEPT,readMeetingFile,nodeTitle,mountNodePreviews,renderNodeDocument,clearTimeout,setTimeout,connectLiveProject:()=>({render(){},dispose(){}}),renderProblemChoice:()=>'problem choice',mountSharedPreparation,mountContentTranslation,moveItem,mountReordering,structuredClone,mountEvidenceTypes,setAccountProfile,isSolutionTopology,PROJECT_TYPES,NODE_TYPES,scheduleLines,projectKind,PREPARATION_ITEMS,PREPARATION_MODES,preparationItems,openingQuestion,translateQuestion,questionMarkup,personalQuestion,answerKey,FORM_ITEMS,FORM_TOPOLOGY,formItems,formPreparationItems,qrcode,openingGraph,sharedGraph,mountOpeningGraph,mapControls,nodeCard,nodeIcon,futureDiscussionGraph,firstSessionDraft,mountFirstSession,meetingGraph,renderMeeting,meetingFocus,decisionMark,memoParents,addable,linkPlan,nextRoles,previousRoles,nodeRole,additionPlan,draftPrompt,retargetable,suggestedLinks,linkOptions,renderMaterial,renderMaterials,nodeDescription,renderNodeAssets,renderNodeContent,nodeText,formSubmission,projectFileUrl:async()=>'',uploadProjectFile:async()=>({}),downloadProjectFile:async()=>{},agendaCards,preparationCards,MEMO_TOPICS,meetingMappings,renderAgendaDeck,renderAgendaContext,historyGraph,renderHistory,meetingMarkdown,URL,URLSearchParams,location:{search:''}});
  mount({classicDiscussion:true,app,esc:String,icon:()=>'',watch:next=>next({ready:true,user:{uid:'a'}}),call:async()=>{calls++;return {profile:null,projects:[]};}});
  await new Promise(resolve=>setImmediate(resolve));assert.ok(form,lastHtml);for(const el of form.elements)el.value=values[el.name];
  locale.setLanguage('en');assert.deepEqual(Object.fromEntries(form.elements.map(el=>[el.name,el.value])),values);assert.equal(calls,1);
});

test('reduced motion keeps the current step without running the sliding animation',async()=>{
  const f=await creationFixture(undefined,true);await f.click('create');await f.submit({name:'접근성'});await new Promise(r=>setImmediate(r));
  assert.match(f.app.innerHTML,/--creation-step:1/);assert.equal(f.animations.length,0);
});

async function projectFixture(openingOverride,uid='owner',options={}){
  let liveOptions=null;
  const locale=localeFixture(),handlers={},calls=[],inputs=[],navigations=[],imageEditors=[];let observer,html='';
  const dataHandlers={},dataRoot={innerHTML:'',addEventListener:(name,fn)=>(dataHandlers[name]??=[]).push(fn),querySelectorAll:()=>[],querySelector:()=>null};
  const openingResponse=openingOverride&&new Proxy(openingOverride,{get:(o,key)=>key==='resources'?o.resources||graphResources(sharedGraph(o,'problem-solving')):o[key]});
  const scopeSummary={innerHTML:''},goalRoot={};
  const settings={innerHTML:'',open:false,showModal(){this.open=true;},close(){this.open=false;},addEventListener(){}};
  const aiPanel={set innerHTML(value){html=html.replace(/(data-ai-client-panel>)[\s\S]*?(<\/div><\/div>(?:<div class="settings-ai-mine"|<\/section>))/,(_match,open,close)=>open+value+close);},querySelectorAll:()=>[],querySelector:()=>null,ownerDocument:{createElement:()=>({dataset:{},innerHTML:'',hidden:false})},append(view){this.innerHTML=`<div data-ai-client-view="${view.dataset.aiClientView}">${view.innerHTML}</div>`;}};
  const teamPanel={set innerHTML(value){html=html.replace(/(data-team-setup-panel>)[\s\S]*?(<\/div><\/div>\s*<p class="workspace-status")/,(_match,open,close)=>open+value+close);}};
  const app={querySelectorAll:()=>[],addEventListener:(name,fn)=>listen(handlers,name,fn),querySelector:selector=>selector==='[data-team-setup-panel]'&&html.includes('data-team-setup-panel')?teamPanel:selector==='[data-ai-client-panel]'&&html.includes('data-ai-client-panel')?aiPanel:['#workspace-settings','#workspace-dialog'].includes(selector)?settings:selector==='dialog[open]'&&settings.open?settings:selector==='[data-scope-summary]'?scopeSummary:selector==='[data-project-data]'?dataRoot:selector==='[data-goal-planner]'&&options.onGoals&&html.includes('data-goal-planner')?goalRoot:null};
  Object.defineProperty(app,'innerHTML',{get:()=>html.replace('<div data-project-data></div>',dataRoot.innerHTML),set:value=>{options.onPaint?.(handlers);html=value;dataRoot.innerHTML='';settings.open=false;settings.innerHTML='';}});
  const mount=runInNewContext(code+'\nmountWorkspace',{...locale,openHelpGuide:()=>{},helpGuidePage,helpGuideContent,...delegateApi,runTimeline,outlineDocument,validOutlineId,TEAM_AI_CATALOG,AI_PURPOSES,renderValidityTable,renderImplementationTree,statusMark,judgmentControls,isValidityJudgment,isReviewable,judgmentStatus,JUDGMENT_STATUS,isDiscussion,discussionLook,DISCUSSION_LOOKS,discussionEntry,renderDiscussionWorkspace,openDiscussionStart,mountDiscussionResults,GOAL_PRESETS,nodeProse,mountMeetingWorkbench,renderWorkbench,workbenchKinds,mapMarkdown,withSlots,owners,REVIEW_THEMES,sourceView,sourceRanges,nodifyPicks:()=>null,clearNodifyPicks:()=>{},mountNodify:()=>{},nodifyAdditions:()=>({nodes:{},memos:{}}),reviewRelations,methodsFor,isProblemTopology,sharedPreparation,mountMethodPreparation,renderMarkdown,presentationQuestions,unansweredQuestions,deckCards,capacityReview,openRebuttals,rebuttalIds,peerColor,PROFILE_COLORS,setWriterTranslation,mountDocumentWriters,setWriterImporter,notionStatus,connectNotion,disconnectNotion,pickNotionPage,importNotionPage,exportToNotion,setNotionContext,mountWeightTriangle,mountQaDocument,mountMeetingNotes,MEETING_FILE_ACCEPT,readMeetingFile,nodeTitle,mountNodePreviews,renderNodeDocument,mountRoutePlanner:(_root,props)=>{options.onGoals?.(props);return {dispose(){},dirty:()=>false};},clearTimeout,setTimeout,connectLiveProject:(root,o)=>{liveOptions=o;return {render(){},dispose(){}};},connectLocalFolder:options.connectLocalFolder||(()=>({close(){},disconnect:async()=>{}})),renderProblemChoice:()=>'problem choice',mountSharedPreparation,mountContentTranslation,mountProjectData,moveItem,mountReordering,mountImageEditor:(root,options)=>imageEditors.push(options),structuredClone,mountEvidenceTypes,setAccountProfile,isSolutionTopology,PROJECT_TYPES,NODE_TYPES,scheduleLines,projectKind,PREPARATION_ITEMS,PREPARATION_MODES,preparationItems,openingQuestion,translateQuestion,questionMarkup,personalQuestion,answerKey,FORM_ITEMS,FORM_TOPOLOGY,formItems,formPreparationItems,qrcode,openingGraph,sharedGraph,mountOpeningGraph,mapControls,nodeCard,nodeIcon,futureDiscussionGraph,firstSessionDraft,mountFirstSession,meetingGraph,renderMeeting,meetingFocus,decisionMark,memoParents,addable,linkPlan,nextRoles,previousRoles,nodeRole,additionPlan,draftPrompt,retargetable,suggestedLinks,linkOptions,renderMaterial,renderMaterials,nodeDescription,renderNodeAssets,renderNodeContent,nodeText,formSubmission,projectFileUrl:options.projectFileUrl||(async()=>''),uploadProjectFile:async()=>({}),downloadProjectFile:async()=>{},agendaCards,preparationCards,MEMO_TOPICS,meetingMappings,renderAgendaDeck,renderAgendaContext,historyGraph,renderHistory,meetingMarkdown,setTimeout:options.setTimeout||setTimeout,clearTimeout:options.clearTimeout||clearTimeout,navigator:options.navigator,crypto:{randomUUID},URL,URLSearchParams,fetch:(...a)=>globalThis.fetch(...a),FormData:class{constructor(form){return Object.entries(form.values);}},location:{search:'?workspace=project'+(options.defaultMap||options.search?.includes('&map=')?'':'&map=nodes')+(options.search||''),pathname:'/',origin:'http://localhost:4317',assign:value=>navigations.push(value)}});
  mount({classicDiscussion:!options.lobby,app,icon:()=>'',esc:value=>String(value).replaceAll('<','&lt;'),watch:fn=>{observer=fn;fn({ready:true,configured:true,user:{uid}});},call:async (action,input)=>{
    inputs.push({action,input});if(options.call&&action!=='account'&&action!=='projects.get'){calls.push(action);return options.call(action,input);}if(['projects.requirements','projects.start'].includes(action)){calls.push(action);return {phase:'active',requirements:{revision:3,items:input.items,startedAt:1}};}
    calls.push(action);return action==='account'?{profile:{name:'연락처 이름'},projects:[]}:{project:{id:'project',name:'게임 제목',projectType:options.projectType||'game',ownerId:'owner',accessRevision:6},members:options.members||[{uid:'owner',name:'연락처 이름',email:'owner@example.test',github:'owner',role:'owner'}],opening:openingOverride===undefined?{question:projectKind('game').question,answers:[{uid:'owner',content:'저장된 생각',revision:3}]}:openingResponse};
  }});
  await new Promise(resolve=>setImmediate(resolve));
  // Clicks inside the 일정/자료/슬라이드 pages go to that page's own handler.
  const dataClick=async dataset=>{const el={dataset,hasAttribute:name=>Object.hasOwn(dataset,name.slice(5).replace(/-(\w)/g,(_,c)=>c.toUpperCase())),closest:()=>el};for(const fn of dataHandlers.click||[])await fn({target:el,preventDefault(){},stopPropagation(){}});};
  return {live:()=>liveOptions,dataClick,app,locale,settings,scopeSummary,imageEditors,calls,inputs,observer,navigations,handlers,submitProject:(kind,values)=>handlers.submit({preventDefault(){},target:{closest:()=>({dataset:{workspaceForm:kind,revision:'6'},values,querySelectorAll:()=>[],querySelector:()=>({textContent:'',hidden:true,classList:{toggle(){}}})})}}),submit:(values,starting=false)=>handlers.submit({preventDefault(){},target:{closest:()=>({dataset:{workspaceForm:'requirements',start:String(starting),revision:'2'},values,querySelectorAll:()=>[],querySelector:()=>({textContent:'',hidden:true,classList:{toggle(){}}})})}}),click:(action,tab,id,extra={})=>handlers.click({preventDefault(){},target:{closest:selector=>selector==='[data-map-text]'?null:({dataset:{workspaceAction:action,tab,id,...extra},parentElement:{querySelector:()=>({setAttribute(){html=html.replace(/(data-workspace-action="ai-client" data-id="[^"]+" aria-pressed=)"true"/g,'$1"false"');}})},setAttribute(name,value){if(action==='ai-client'&&name==='aria-pressed')html=html.replace(`data-id="${id}" aria-pressed="false"`,`data-id="${id}" aria-pressed="${value}"`);}})}}),input:value=>handlers.input({target:{name:'answer',value,closest:()=>true}})};
}
test('project navigation opens separate views and preserves an unsaved first answer across them',async()=>{
  const f=await projectFixture();assert.match(f.app.innerHTML,/workspace-project/);assert.match(f.app.innerHTML,/cloud-ideas-empty/);assert.doesNotMatch(f.app.innerHTML,/data-cloud-node="answer:owner"/);assert.doesNotMatch(f.app.innerHTML,/아이디어 맵을 준비/);assert.doesNotMatch(f.app.innerHTML,/<textarea/);
  for(const label of ['논의','아이디어','보고서 / PPT','기록','설정'])assert.ok(f.app.innerHTML.includes(label));
  const nav=f.app.innerHTML.match(/<nav aria-label="탐색">([\s\S]*?)<\/nav>/)[1];assert.match(nav,/nav-primary[\s\S]*class="workspace-help sidebar-help"[\s\S]*nav-secondary/);assert.doesNotMatch(f.app.innerHTML.match(/<header class="workspace-page-heading">([\s\S]*?)<\/header>/)[1],/workspace-help|data-workspace-action="help"/);assert.deepEqual([...nav.matchAll(/data-tab="(\w+)"/g)].map(m=>m[1]),['sessions','ai','ideas','outline','results','questions','materials','versions','settings']);assert.doesNotMatch(nav,/nav-group-name|tab=board/);assert.match(nav,/nav-secondary[\s\S]*tab=versions[\s\S]*tab=settings/);assert.doesNotMatch(nav,/tab=team/);assert.match(nav,/nav-secondary[\s\S]*tab=materials[\s\S]*tab=versions/);
  await f.click('project-tab','sessions');assert.match(f.app.innerHTML,/data-revision="3"/);f.input('  작성 중\n두 줄의 생각');
  await f.click('project-tab','settings');assert.match(f.app.innerHTML,/owner@example.test/);assert.doesNotMatch(f.app.innerHTML,/<textarea/);
  await f.click('project-tab','sessions');assert.match(f.app.innerHTML,/  작성 중\n두 줄의 생각/);assert.match(f.app.innerHTML,/data-revision="3"/);
  await f.click('project-tab','invalid');assert.match(f.app.innerHTML,/<textarea/);assert.deepEqual(f.calls,['account','projects.get']);
});
test('discussions no longer ask for goals; the schedule keeps its goal editor',async()=>{
 const f=await projectFixture();await f.click('project-tab','sessions');assert.doesNotMatch(f.app.innerHTML,/data-workspace-action="goal-setup"|data-goal-planner|discussion-goal-guide/);
 await f.click('project-tab','board');assert.match(f.app.innerHTML,/data-goal-planner/);await f.click('project-tab','ideas');assert.match(f.app.innerHTML,/cloud-ideas-empty/);
 const planned=await projectFixture({question:'질문',answers:[],board:{revision:1,events:[],conditions:[],goals:[newGoal('proposal','plan:'+randomUUID())]}});
 await planned.click('project-tab','sessions');assert.doesNotMatch(planned.app.innerHTML,/data-workspace-action="goal-setup"|data-goal-planner/);
});

test('an empty idea map guides users to sessions without showing an empty canvas or creating nodes',async()=>{
 for(const opening of [null,{schema:'purpose-v1',question:projectKind('game').question,answers:[{uid:'owner',content:'작성 중인 원문',revision:1,preparation:{schema:'purpose-v1',stage:'write',spans:[],statement:'',reason:''}}],mappings:[]},{question:projectKind('game').question,answers:[]}]){
  const before=structuredClone(opening),f=await projectFixture(opening);
  assert.match(f.app.innerHTML,/cloud-ideas-empty/);assert.match(f.app.innerHTML,/논의에서 시작하기/);assert.doesNotMatch(f.app.innerHTML,/data-cloud-map|data-workspace-action="graph-align"/);
  f.locale.setLanguage('en');assert.match(f.app.innerHTML,/Start in Discussions/);
  await f.click('project-tab','sessions');assert.doesNotMatch(f.app.innerHTML,/cloud-ideas-empty/);
  assert.deepEqual(f.calls,['account','projects.get']);assert.deepEqual(opening,before);
 }
});
test('settings is a page with visibility controls and four language options, retaining the session draft on return',async()=>{
  const f=await projectFixture();await f.click('project-tab','sessions');f.input('번역하면 안 되는 초안');
  assert.doesNotMatch(f.app.innerHTML,/data-language/);await f.click('settings');assert.match(f.app.innerHTML,/<h1>설정<\/h1>/);assert.doesNotMatch(f.app.innerHTML,/settings-back/);assert.match(f.app.innerHTML,/data-workspace-form="settings"/);assert.doesNotMatch(f.app.innerHTML,/<dialog|onboarding-layout/);
  for(const lang of ['ko','en','zh','ja'])assert.ok(f.app.innerHTML.includes(`data-language value="${lang}"`));
  assert.doesNotMatch(f.app.innerHTML,/name="public-name"/);assert.doesNotMatch(f.app.innerHTML,/항상 공개/);assert.doesNotMatch(f.app.innerHTML,/이름은 항상 팀원에게 공개됩니다|언어는 변경 저장을 누르면/);assert.match(f.app.innerHTML,/<strong>이름<\/strong>/);
  for(const [key,max] of Object.entries({name:60,email:254,github:39,phone:30,studentId:20}))assert.match(f.app.innerHTML,new RegExp(`name="${key}"[^>]*maxlength="${max}"`));
  assert.ok(f.app.innerHTML.indexOf('language-settings-title')<f.app.innerHTML.indexOf('class="settings-unsaved"'));assert.match(f.app.innerHTML,/data-settings-unsaved[^>]*hidden>/,'no unsaved bar before any change');
  f.locale.setLanguage('ja',{persist:false});assert.doesNotMatch(f.app.innerHTML,/data-settings-unsaved[^>]*hidden>/,'a previewed language shows the unsaved bar');assert.match(f.app.innerHTML,/data-workspace-action="settings-reset"/);
  await f.click('settings-reset');assert.match(f.app.innerHTML,/data-settings-unsaved[^>]*hidden>/,'reset returns to the saved language');assert.match(f.app.innerHTML,/<strong>이름<\/strong>/);
  // Without a saved choice, contacts default to private.
  assert.doesNotMatch(f.app.innerHTML,/name="public-email" checked/);f.locale.setLanguage('en');assert.match(f.app.innerHTML,/Profile information/);
  await f.click('project-tab','sessions');assert.match(f.app.innerHTML,/번역하면 안 되는 초안/);assert.match(f.app.innerHTML,/What are you trying to solve or achieve/);assert.deepEqual(f.calls.filter(c=>c!=='mcp.mine'),['account','projects.get'],'settings also asks for my AI connections (D329)');
});
test('signing out from a project clears the settings contents and private draft',async()=>{
  const f=await projectFixture();await f.click('project-tab','sessions');f.input('비공개 초안');await f.click('settings');
  f.observer({ready:true,configured:true,user:null});assert.doesNotMatch(f.app.innerHTML,/비공개 초안|연락처 이름|owner@example.test/);assert.equal(f.settings.open,false);assert.equal(f.settings.innerHTML,'');
});

test('visibility accepts four booleans and leaves legacy requests without visibility unchanged',()=>{
  const fields={name:'팀원',email:'member@example.test',github:'member',phone:''},visibility={name:false,email:false,github:true,phone:false};
  assert.deepEqual(profileInput({...fields,visibility}),{...fields,studentId:'',visibility:{...visibility,name:true}});assert.equal(profileInput({...fields,studentId:'2023',visibility:{...visibility,studentId:true}}).visibility.studentId,true);assert.throws(()=>profileInput({...fields,visibility:{...visibility,studentId:'yes'}}));
  assert.equal(profileInput({...fields,github:''}).github,'','GitHub is optional');assert.equal(profileInput({...fields,github:' @octo '}).github,'octo');assert.throws(()=>profileInput({...fields,github:'bad handle'}));assert.throws(()=>profileInput({...fields,github:3}));assert.deepEqual(profileInput(fields),{...fields,studentId:''});
  for(const value of [null,[],{}, {...visibility,email:'false'},{...visibility,admin:true}])assert.throws(()=>profileInput({...fields,visibility:value}));
});
test('all four languages persist and Chinese/Japanese cover the English UI keys and placeholders',()=>{
  const dictionaries=runInNewContext(localeCode+'\n({translations:dictionaries.en,chinese:dictionaries.zh,japanese:dictionaries.ja})');
  for(const dictionary of [dictionaries.chinese,dictionaries.japanese])for(const key of Object.keys(dictionaries.translations)){
    assert.equal(typeof dictionary[key],'string',key);assert.ok(dictionary[key]);
    assert.deepEqual((dictionary[key].match(/\{\w+\}/g)||[]).sort(),(dictionaries.translations[key].match(/\{\w+\}/g)||[]).sort());
  }
  const storage=new Map(),context={localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}};
  const make=()=>runInNewContext(localeCode+'\n({language,setLanguage,t})',{...context});
  for(const [lang,label] of [['ko','설정'],['en','Settings'],['zh','设置'],['ja','設定']]){const f=make();f.setLanguage(lang);assert.equal(make().language(),lang);assert.equal(f.t('설정'),label);assert.equal(f.t('사용자가 쓴 원문'),'사용자가 쓴 원문');}
});

test('profile lengths are bounded and names cannot be hidden',()=>{
 const fields={name:'a'.repeat(60),email:'a'.repeat(242)+'@example.com',github:'a'.repeat(39),phone:'1'.repeat(30)};
 assert.equal(profileInput(fields).name.length,60);
 for(const key of Object.keys(fields))assert.throws(()=>profileInput({...fields,[key]:fields[key]+'a'}));
});
test('language previews are not persisted until saved',()=>{
 const storage=new Map(),f=runInNewContext(localeCode+'\n({language,setLanguage})',{localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
 f.setLanguage('ja',{persist:false});assert.equal(f.language(),'ja');assert.equal(storage.size,0);
 f.setLanguage('ja');assert.equal(storage.get('teamflow.language'),'ja');
});

test('an automatic invitation failure preserves the created project and allows starting without inviting',async()=>{
 const f=await creationFixture(undefined,false,async()=>{throw {code:'functions/unavailable'};});
 await f.click('create');await f.submit({name:'초대 실패'});await new Promise(r=>setImmediate(r));
 assert.match(f.app.innerHTML,/초대 다시 시도/);assert.match(f.app.innerHTML,/프로젝트 열기/);
 assert.equal(f.calls.filter(c=>c.action==='projects.create').length,1);
 await f.submit({});assert.deepEqual(f.destinations,['?workspace=created&tab=sessions']);
});
test('opening graph preserves exact source text and revisions as unconfirmed individual proposals',()=>{
 const raw='  원문\n줄바꿈 <script> ';const data={question:'함께 생각할 질문',answers:[{uid:'a',content:raw,revision:3,updatedAt:1},{uid:'b',content:'같은 제안',revision:1},{uid:'c',content:'같은 제안',revision:2},{uid:'blank',content:'  '} ]};
 const graph=openingGraph(data);assert.equal(graph.nodes.length,4);assert.equal(graph.edges.length,3);
 assert.equal(graph.nodes[1].content,raw);assert.equal(graph.nodes[1].revision,3);assert.equal(graph.nodes[1].kind,'proposal');
 assert.notEqual(graph.nodes[2].id,graph.nodes[3].id);assert.deepEqual(openingGraph(null),{nodes:[],edges:[]});assert.equal(data.answers.length,4);
});

test('purpose gaps are empty derived placeholders beside sibling results, not stored answers or evidence',()=>{
 const content='게임을 만들고 싶다',preparation={schema:'purpose-v1',stage:'review',statement:content,reason:'',spans:[{label:'goal',start:0,end:content.length}]};
 const opening={schema:'purpose-v1',answers:[],mappings:[{id:'one',uid:'owner',revision:1,content,preparation}]},before=structuredClone(opening);
 const graph=openingGraph(opening,'game'),gap=graph.nodes.find(n=>n.temporary);
 assert.equal(gap.role,'importance');assert.equal(gap.content,'');assert.equal(gap.kind,'gap');assert.ok(gap.question);assert.ok(gap.reason);
 assert.equal(gap.source,undefined);assert.equal(gap.uid,undefined);assert.equal(gap.span,undefined);assert.equal(gap.anchor,'purpose:one');
 assert.deepEqual(graph.edges.map(e=>e.from),['purpose:one','purpose:one']);assert.equal(graph.edges[1].temporary,true);
 assert.deepEqual(opening,before);assert.equal(openingGraph(opening,'game').nodes.at(-1).id,gap.id);
});

test('only each member’s latest snapshot is drawn; older snapshots stay stored and legacy roles are not interpreted',()=>{
 const content='目標と理由',base={schema:'purpose-v1',stage:'review',statement:'方向',reason:'',spans:[]};
 const old={id:'old',uid:'owner',revision:2,content,preparation:base},latest={id:'new',uid:'owner',revision:4,content,preparation:{...base,spans:[{label:'goal',start:0,end:2},{label:'importance',start:3,end:5}]}};
 const opening={schema:'purpose-v1',answers:[],mappings:[latest,old]};
 assert.equal(openingGraph(opening,'game').nodes.filter(n=>n.temporary).length,0);
 assert.ok(!openingGraph(opening,'game').nodes.some(n=>n.id==='purpose:old'));assert.deepEqual(opening.mappings.map(m=>m.id),['new','old']);
 opening.mappings.push({id:'other',uid:'other',revision:1,content,preparation:base});
 assert.equal(openingGraph(opening,'game').nodes.filter(n=>n.temporary).length,2);
 opening.mappings=[{...old,preparation:{stage:'review',problem:'以前',reason:'',spans:[]}}];
 assert.equal(openingGraph(opening,'problem-solving').nodes.filter(n=>n.temporary).length,0);
});

test('the actual map never substitutes private preparation for a shared map',async()=>{
 const raw='<原文>',preparation={schema:'purpose-v1',stage:'ready',statement:raw,reason:'',spans:[]};
 const opening={schema:'purpose-v1',question:projectKind('game').question,answers:[{uid:'owner',content:raw,revision:1,preparation},{uid:'other',content:'남의 준비',revision:1,preparation}],mappings:[{id:'a',uid:'other',revision:1,content:'남의 연결',preparation}]},original=structuredClone(opening);
 const f=await projectFixture(opening);assert.match(f.app.innerHTML,/아직 아이디어 맵에 반영된 내용이 없어요/);assert.doesNotMatch(f.app.innerHTML,/原文|남의 준비|남의 연결|cloud-preview-note/);
 assert.equal(sharedGraph(opening,'problem-solving').nodes.length,0);assert.deepEqual(opening,original);
 assert.ok(openingGraph(opening,'problem-solving','owner').nodes.length,'private preparation remains available to its own preview');
 const shared={...opening,sharedMappings:[{...opening.mappings[0],decision:{status:'accepted'}}]};assert.ok(sharedGraph(shared,'problem-solving').nodes.some(n=>n.source==='남의 연결'));
 assert.deepEqual(f.calls,['account','projects.get']);
});

test('cloud map routes numeric edge paths and follows keyboard movement',()=>{
  const edges={},handlers={},positions={},model=openingGraph({question:'질문',answers:[{uid:'a',content:'제안',revision:1}]});
  const cards=model.nodes.map(n=>({dataset:{cloudNode:n.id},style:{},offsetHeight:150}));
  const svg={setAttribute(){},querySelector:()=>edges};
  const stage={style:{},querySelectorAll:()=>cards,querySelector:()=>svg};
  const root={querySelectorAll(){},querySelector:()=>stage,addEventListener:(name,fn)=>listen(handlers,name,fn)};
  mountOpeningGraph(root,model,positions);
  assert.match(edges.innerHTML,/d="M \d/);assert.doesNotMatch(edges.innerHTML,/object Object|NaN|undefined/);
  const previous=edges.innerHTML,previousY=parseFloat(cards[1].style.top);
  handlers.keydown({key:'ArrowDown',shiftKey:true,preventDefault(){},target:{closest:()=>cards[1]}});
  assert.notEqual(edges.innerHTML,previous);assert.equal(positions['answer:a'].y,previousY+24);
});

test('drag physics: cards never overlap, strings stretch to a limit before pulling, untouched cards stay',()=>{
  const box=(x,y)=>({x,y,width:300,height:120});
  const start=new Map([['a',box(0,0)],['b',box(420,0)],['c',box(0,400)],['far',box(1200,800)]]),edges=[{from:'a',to:'b'}],rest=[420];
  const overlap=(p,q)=>p.x<q.x+q.width&&q.x<p.x+p.width&&p.y<q.y+q.height&&q.y<p.y+p.height;
  const dropped=settleGraph(start,edges,'c',box(10,20),rest);
  assert.ok(!overlap(dropped.get('c'),dropped.get('a')),'a card dropped onto another pushes it away');const offset=(id,m)=>({x:m.get(id).x-m.get('c').x,y:m.get(id).y-m.get('c').y});
  assert.deepEqual(offset('far',dropped),{x:1200-10,y:800-20},'unrelated cards keep their place relative to the held card');
  const slack=settleGraph(start,edges,'b',box(520,0),rest);assert.deepEqual(slack.get('a'),start.get('a'),'a string stretches before it pulls');
  const taut=settleGraph(start,edges,'b',box(1600,0),rest),pulled=taut.get('a'),gapX=1600-pulled.x;
  assert.ok(pulled.x>0,'past the stretch limit the linked card is pulled');assert.ok(Math.abs(gapX-stretchLimit(420))<2,'and kept at the stretch limit');
  const led=settleGraph(start,edges,'a',box(0,300),rest),[la,lb]=[led.get('a'),led.get('b')];assert.ok(Math.abs(Math.hypot(lb.x-la.x,lb.y-la.y)-420)<2,'an edge leaving the held card never stretches');
});

test('edges always leave the source on its right middle and enter the target on its left middle',()=>{
  const a={x:100,y:100,width:300,height:120},below={x:100,y:500,width:300,height:120},behind={x:0,y:0,width:300,height:100};
  for(const b of [below,behind]){const nums=fixedRoute(a,b).match(/-?[\d.]+/g).map(Number);assert.deepEqual(nums.slice(0,2),[400,160]);assert.deepEqual(nums.slice(-2),[b.x,b.y+b.height/2]);}
});

test('dragging pulls connected nodes like strings, leaves other edges untouched, and arrows move along a single link',()=>{
  const model={nodes:['a','b','c','d'].map(id=>({id})),edges:[{from:'a',to:'b'},{from:'b',to:'c'}]};
  const edges={},handlers={},positions={},clicked=[];
  const cards=model.nodes.map(n=>({dataset:{cloudNode:n.id},style:{},offsetHeight:100,getAttribute:()=>n.id==='a'?'true':'false',click:()=>clicked.push(n.id),setPointerCapture(){}}));
  const svg={setAttribute(){},querySelector:()=>edges},stage={style:{},querySelectorAll:()=>cards,querySelector:()=>svg};
  const root={querySelectorAll(){},querySelector:()=>stage,addEventListener:(name,fn)=>listen(handlers,name,fn)};
  mountOpeningGraph(root,model,positions);
  const at=id=>({x:parseFloat(cards.find(c=>c.dataset.cloudNode===id).style.left),y:parseFloat(cards.find(c=>c.dataset.cloudNode===id).style.top)});
  const before={b:at('b'),c:at('c'),d:at('d')};
  handlers.keydown({key:'ArrowRight',shiftKey:false,preventDefault(){},target:{closest:()=>null}});assert.deepEqual(clicked,['b']);
  handlers.pointerdown({preventDefault(){},button:0,clientX:0,clientY:0,pointerId:1,target:{closest:selector=>selector==='[data-cloud-node]'?cards[0]:null}});
  handlers.pointermove({clientX:0,clientY:3000});
  assert.ok(at('b').y>before.b.y,'b follows a once the string is stretched to its limit');assert.ok(at('c').y>before.c.y,'c follows b in turn');assert.deepEqual(at('d'),before.d,'unconnected node stays');
  const relative={x:at('d').x-at('a').x,y:at('d').y-at('a').y};handlers.pointerup({type:'pointerup'});assert.ok(positions.a&&positions.b&&positions.c);assert.deepEqual({x:positions.d.x-positions.a.x,y:positions.d.y-positions.a.y},relative,'trimming translates all nodes equally');
});

test('a project loads its own skeleton and navigation without flashing the projects list',async()=>{
  let finish;
  const app={innerHTML:'',addEventListener(){},querySelector(){return null;}};
  const run=runInNewContext(code+'\nmountWorkspace',{...localeFixture(),openHelpGuide:()=>{},helpGuidePage,helpGuideContent,outlineDocument,validOutlineId,isDiscussion,discussionLook,DISCUSSION_LOOKS,discussionEntry,renderDiscussionWorkspace,openDiscussionStart,mountDiscussionResults,GOAL_PRESETS,nodeProse,mountMeetingWorkbench,renderWorkbench,workbenchKinds,mapMarkdown,sourceView,sourceRanges,nodifyPicks:()=>null,clearNodifyPicks:()=>{},mountNodify:()=>{},nodifyAdditions:()=>({nodes:{},memos:{}}),reviewRelations,methodsFor,isProblemTopology,sharedPreparation,mountMethodPreparation,renderMarkdown,presentationQuestions,unansweredQuestions,deckCards,capacityReview,openRebuttals,rebuttalIds,peerColor,PROFILE_COLORS,setWriterTranslation,mountDocumentWriters,setWriterImporter,notionStatus,connectNotion,disconnectNotion,pickNotionPage,importNotionPage,exportToNotion,setNotionContext,mountWeightTriangle,mountQaDocument,mountMeetingNotes,mountNodePreviews,renderNodeDocument,clearTimeout,setTimeout,connectLiveProject:()=>({render(){},dispose(){}}),renderProblemChoice:()=>'problem choice',mountSharedPreparation,mountContentTranslation,mountProjectData,moveItem,mountReordering,structuredClone,mountEvidenceTypes,setAccountProfile,isSolutionTopology,PROJECT_TYPES,NODE_TYPES,scheduleLines,projectKind,PREPARATION_ITEMS,PREPARATION_MODES,preparationItems,openingQuestion,translateQuestion,questionMarkup,personalQuestion,answerKey,FORM_ITEMS,FORM_TOPOLOGY,formItems,formPreparationItems,qrcode,openingGraph,sharedGraph,mountOpeningGraph,mapControls,nodeCard,nodeIcon,futureDiscussionGraph,firstSessionDraft,mountFirstSession,meetingGraph,renderMeeting,meetingFocus,decisionMark,memoParents,addable,linkPlan,nextRoles,previousRoles,nodeRole,additionPlan,draftPrompt,retargetable,suggestedLinks,linkOptions,renderMaterial,renderMaterials,nodeDescription,renderNodeAssets,renderNodeContent,nodeText,formSubmission,projectFileUrl:async()=>'',uploadProjectFile:async()=>({}),downloadProjectFile:async()=>{},agendaCards,preparationCards,MEMO_TOPICS,meetingMappings,renderAgendaDeck,renderAgendaContext,historyGraph,renderHistory,meetingMarkdown,URL,URLSearchParams,location:{search:'?workspace=secret&tab=sessions'}});
  run({classicDiscussion:true,app,icon:()=>'',esc:String,watch:fn=>fn({ready:true,user:{uid:'owner'}}),call:()=>new Promise(resolve=>finish=resolve)});
  assert.match(app.innerHTML,/workspace-project workspace-loading/);assert.match(app.innerHTML,/data-loading-view="sessions"/);assert.match(app.innerHTML,/aria-busy="true"/);assert.match(app.innerHTML,/tab=ideas/);assert.doesNotMatch(app.innerHTML,/<h1>프로젝트<\/h1>|계정 확인 중/);
  finish({profile:null,projects:[]});await new Promise(resolve=>setImmediate(resolve));assert.doesNotMatch(app.innerHTML,/workspace-loading/);
});

test('problem graphs stay empty until explicit connection and preserve historical mapped sources',()=>{
  const source='대학생이 팀플에서 불편을 겪는다',preparation={stage:'review',problem:'불편을 겪는다',reason:'경험',spans:[{label:'who',start:0,end:3},{label:'when',start:5,end:8},{label:'what',start:10,end:12}]};
  const opening={question:'질문',answers:[{uid:'one',content:source,revision:3}]};
  assert.deepEqual(openingGraph(opening,'problem-solving'),{nodes:[],edges:[]});
  opening.mappings=[{id:'saved',uid:'one',content:source,revision:2,preparation}];
  const graph=openingGraph(opening,'problem-solving');assert.equal(graph.nodes.length,4);assert.equal(graph.edges.length,3);assert.equal(graph.nodes[0].kind,'problem');assert.equal(graph.nodes[1].content,source.slice(0,3));
  opening.answers[0].content='새로운 원문';assert.equal(openingGraph(opening,'problem-solving').nodes[0].source,source);
});

test('first session stages persist source and spans and finish as ready without touching the map',async()=>{
  const handlers={},calls=[],draft=firstSessionDraft(),root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>({textContent:''}),addEventListener:(event,handler)=>handlers[event]=handler};let mapped=false;
  mountFirstSession(root,draft,{t:x=>x,icon:()=>'',esc:String,save:async input=>{calls.push(['save',input]);return {answer:{revision:draft.revision+1}};},connect:async input=>{calls.push(['connect',input]);return {answer:{revision:draft.revision+1}};},goMap:()=>mapped=true});
  const next=()=>handlers.click({target:{closest:()=>({dataset:{firstAction:'next'}})}});
  draft.raw='대학생이 팀플을 준비한다';await next();assert.equal(draft.stage,'elements');assert.equal(mapped,false);
  draft.spans=[];await next();assert.equal(draft.stage,'elements');assert.match(root.innerHTML,/필수 항목을 입력해야/);
  await next();assert.equal(draft.stage,'elements');draft.spans=[{label:'goal',start:0,end:4},{label:'importance',start:5,end:9}];await next();assert.equal(draft.stage,'review');assert.equal(mapped,false);assert.equal(calls.filter(c=>c[0]==='connect').length,0);
  await next();assert.equal(draft.stage,'ready');assert.equal(mapped,false);assert.equal(calls.filter(c=>c[0]==='connect').length,0);assert.equal(calls.at(-1)[0],'save');assert.equal(calls.at(-1)[1].preparation.stage,'ready');assert.equal(calls.at(-1)[1].answer,'대학생이 팀플을 준비한다');
});

test('preparation validates exact non-overlapping ranges and rejects forged source text',()=>{
 const raw='누가 언제 불편',base={stage:'review',spans:[{label:'who',start:0,end:2}],problem:'문제',reason:''};
 assert.deepEqual(preparationInput(base,raw),base);
 for(const value of [{...base,stage:'final'},{...base,spans:[{label:'who',start:0,end:50}]},{...base,spans:[{label:'who',start:0,end:2,text:'위조'}]},{...base,spans:[{label:'who',start:0,end:2},{label:'what',start:1,end:3}]},{...base,problem:'x'.repeat(4001)},{...base,uid:'other'}])assert.throws(()=>preparationInput(value,raw));
});

test('a browser first-session draft restores only at the same server revision',()=>{
 const cached={schema:'purpose-v1',raw:'대학생은 팀플에서 불편했다',revision:2,stage:'elements',spans:[{label:'goal',start:0,end:3}],statement:'',reason:'',busy:true};
 const answer={content:'저장 원문',revision:2};const draft=firstSessionDraft(answer,cached);assert.equal(draft.raw,cached.raw);assert.equal(draft.busy,false);
 assert.equal(firstSessionDraft({...answer,revision:3},cached).raw,'저장 원문');
 assert.equal(firstSessionDraft(answer,{...cached,spans:[{label:'goal',start:0,end:999}]}).raw,'저장 원문');
});

test('purpose extraction finds goals and importance while preserving exact source ranges',()=>{
 const raw='팀플 자료를 찾는 도구를 만들고 싶다.\n판단의 근거가 중요하기 때문이다.';
 const spans=purposeAnalysis(raw);assert.deepEqual(spans.map(s=>s.label),['goal','importance']);
 assert.equal(raw.slice(spans[0].start,spans[0].end),'팀플 자료를 찾는 도구를 만들고 싶다.');
 assert.equal(raw.slice(spans[1].start,spans[1].end),'판단의 근거가 중요하기 때문이다.');
 assert.deepEqual(purposeAnalysis('안녕하세요'),[]);
 const inline='We want to help teams because evidence matters.';assert.deepEqual(purposeAnalysis(inline).map(s=>s.label),['goal','importance']);
 assert.deepEqual(purposeAnalysis('자료 도구를 만들고 싶다\n중요하다고 생각한다').map(s=>s.label),['goal','importance']);
});
test('informal difficulty, intent and an unverified report reference are separate drafts, not a fabricated solution',()=>{
 const raw='AI시대가 되어 너무 팀플이 힘들더라 근데 팀플 의사결정은 옛날이랑 똑같아서 너무 어려움;;; 이걸 해결해야함.. 앤트로픽 2026년 10월 16일 보고서를 보셈';
 assert.deepEqual(purposeAnalysis(raw).map(s=>[s.label,raw.slice(s.start,s.end)]),[
  ['importance','AI시대가 되어 너무 팀플이 힘들더라'],['importance','근데 팀플 의사결정은 옛날이랑 똑같아서 너무 어려움;;;'],['goal','이걸 해결해야함..'],['evidence','앤트로픽 2026년 10월 16일 보고서를 보셈']
 ]);
 assert.deepEqual(purposeAnalysis('어려운 문제를 해결하고 싶다. 보고서를 만들고 싶다.').map(s=>s.label),['goal','goal']);
 assert.deepEqual(purposeAnalysis('문제 해결이 중요하기 때문이다.').map(s=>s.label),['importance']);
 const because='도구를 만들고 싶다 왜냐하면 회의가 어렵기 때문이다.';
 assert.deepEqual(purposeAnalysis(because).map(s=>[s.label,because.slice(s.start,s.end)]),[['goal','도구를 만들고 싶다'],['importance','왜냐하면 회의가 어렵기 때문이다.']]);
});
test('repainting drops blank remnants, restores old failed drafts and can finish through server validation',async()=>{
 const raw='목표 \n 이유 👩‍💻',roles=['goal','importance','solution','evidence'];
 let spans=selectSpan(raw,[],'goal',0,raw.length,roles);
 spans=selectSpan(raw,spans,'importance',0,2,roles);
 spans=selectSpan(raw,spans,'evidence',5,raw.length,roles);
 assert.deepEqual(spans.map(s=>s.text),['목표','이유 👩‍💻']);
 assert.deepEqual(selectSpan(raw,spans,'solution',2,5,roles),spans);
 const cached={schema:'purpose-v1',raw,revision:1,stage:'elements',spans:[...spans.map(({label,start,end})=>({label,start,end})),{label:'goal',start:2,end:5}],statement:'',reason:''};
 const draft=firstSessionDraft({revision:1},cached);assert.equal(draft.spans.length,2);
 // Reassign the first text to the missing goal, keeping its exact range.
 draft.spans=selectSpan(raw,draft.spans,'goal',0,2,roles);
 const handlers={},saved=[],status={textContent:'',hidden:true},root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>status,addEventListener:(event,fn)=>listen(handlers,event,fn)};
 mountFirstSession(root,draft,{t:x=>x,icon:()=>'',esc:String,requirements:{items:{importance:'optional'}},save:async input=>{preparationInput(input.preparation,input.answer);saved.push(input);return {answer:{revision:draft.revision+1}};}});
 const next=()=>handlers.click({target:{closest:()=>({dataset:{firstAction:'next'}})}});
 await next();assert.equal(draft.stage,'review');await next();assert.equal(draft.stage,'ready');assert.equal(saved.length,2);assert.equal(status.hidden,true);
 assert.equal(saved.at(-1).answer,raw);assert.deepEqual(saved.at(-1).preparation.spans,[{label:'goal',start:0,end:2},{label:'evidence',start:5,end:raw.length}]);
});
test('purpose drafts never reinterpret legacy selections, and purpose preparation rejects legacy role labels',()=>{
 const old={content:'옛 원문',revision:2,preparation:{stage:'review',spans:[{label:'who',start:0,end:1}],problem:'옛 문제',reason:'옛 이유'}};
 const draft=firstSessionDraft(old);assert.equal(draft.raw,'옛 원문');assert.equal(draft.stage,'write');assert.deepEqual(draft.spans,[]);assert.equal(draft.statement,'');
 const prep={schema:'purpose-v1',stage:'review',spans:[{label:'goal',start:0,end:1}],statement:'목표',reason:''};
 assert.deepEqual(preparationInput(prep,'원문'),prep);assert.throws(()=>preparationInput({...prep,spans:[{label:'who',start:0,end:1}]},'원문'));
 const mixed={schema:'purpose-v1',question:'질문',answers:[],mappings:[{id:'old',uid:'one',revision:2,content:old.content,preparation:old.preparation},{id:'new',uid:'one',revision:3,content:'목표 이유',preparation:{...prep,spans:[{label:'goal',start:0,end:2},{label:'importance',start:3,end:5}]}}]};
 const graph=openingGraph(mixed,'problem-solving');assert.ok(graph.nodes.some(n=>n.id==='problem:old'&&n.label==='문제 초안 \/ 미확정'));assert.ok(graph.nodes.some(n=>n.label==='해결이 필요한 이유'));assert.ok(graph.edges.some(e=>e.relation==='has_importance'));
});

test('preparation scope keeps the goal always required and offers required, optional and exclude for the other items',async()=>{
 const opening={phase:'active',schema:'purpose-v1',question:projectKind('game').question,requirements:{revision:2,items:{goal:'required',importance:'required',solution:'optional',evidence:'later'}},answers:[],mappings:[]};
 const f=await projectFixture(opening);await f.click('project-tab','sessions');await f.click('requirements-edit');
 assert.match(f.app.innerHTML,/data-workspace-form="requirements" data-start="false" data-revision="2"/);
 assert.match(f.app.innerHTML,/aria-label="게임을 만들 방법 \/ 권장" checked/);assert.doesNotMatch(f.app.innerHTML,/name="evidence"/);
 assert.equal((f.app.innerHTML.match(/data-preparation-item/g)||[]).length,6);assert.match(f.app.innerHTML,/<input type="hidden" name="goal" value="required">/);assert.doesNotMatch(f.app.innerHTML,/항상 필수|scope-locked-note|is-locked|<span class="scope-item">해결\/달성하려는 것/);
 assert.match(f.app.innerHTML,/변경 저장/);assert.match(f.app.innerHTML,/팀원이 받을 질문/);assert.doesNotMatch(f.app.innerHTML,/data-first-session|data-workspace-form="opening"/);assert.equal(opening.question,projectKind('game').question);
 f.locale.setLanguage('en');assert.match(f.app.innerHTML,/Change the preparation plan/);
});

test('required preparation gaps block repeated attempts; optional items remain available and excluded spans are preserved',async()=>{
 const handlers={},draft=firstSessionDraft(),root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>({textContent:''}),addEventListener:(event,fn)=>listen(handlers,event,fn)};
 draft.raw='목표 이유 해결법 자료';draft.stage='elements';draft.spans=[{label:'goal',start:0,end:2},{label:'evidence',start:10,end:12}];
 const original=structuredClone(draft.spans),saved=[];
 mountFirstSession(root,draft,{t:x=>x,icon:()=>'',esc:String,requirements:{items:{goal:'required',importance:'optional',solution:'required',evidence:'later'}},save:async input=>{saved.push(input);return {answer:{revision:1}};}});
 assert.match(root.innerHTML,/data-field="importance"/);assert.match(root.innerHTML,/data-field="evidence"/);
 const next=()=>handlers.click({target:{closest:()=>({dataset:{firstAction:'next'}})}});
 await next();assert.equal(draft.stage,'elements');assert.equal(draft.warned,'["solution"]');assert.match(root.innerHTML,/field-solution needs-input/);assert.doesNotMatch(root.innerHTML,/field-importance needs-input/);
 await next();assert.equal(draft.stage,'elements');assert.equal(saved.length,0);draft.spans.splice(1,0,{label:'solution',start:6,end:9});original.splice(1,0,{label:'solution',start:6,end:9});await next();assert.equal(draft.stage,'review');assert.deepEqual(saved[0].preparation.spans,original);
 const restored=firstSessionDraft({content:draft.raw,revision:1,preparation:saved[0].preparation});assert.deepEqual(restored.spans,original);
});

test('requested solutions and materials use exact source nodes; excluded items get no placeholder and children follow item order',()=>{
 const content='목표\n해결법: 도구 만들기\n자료: https://example.test/a',spans=purposeAnalysis(content);
 assert.deepEqual(spans.map(s=>s.label),['goal','solution','evidence']);assert.equal(content.slice(spans[2].start,spans[2].end),'자료: https://example.test/a');
 const prep={schema:'purpose-v1',stage:'review',statement:'목표',reason:'',spans};assert.deepEqual(preparationInput(prep,content),prep);
 assert.throws(()=>preparationInput({...prep,spans:[{label:'arbitrary',start:0,end:2}]},content));
 const opening={schema:'purpose-v1',requirements:{items:{goal:'required',importance:'later',solution:'required',evidence:'optional'}},answers:[],mappings:[{id:'one',uid:'owner',revision:1,content,preparation:prep}]},before=structuredClone(opening),graph=openingGraph(opening,'problem-solving');
 assert.deepEqual(graph.nodes.filter(n=>n.kind==='element').map(n=>n.content),spans.map(s=>content.slice(s.start,s.end)));
 assert.equal(graph.nodes.some(n=>n.temporary),false);
 assert.ok(graph.edges.some(e=>e.relation==='has_material'));assert.ok(graph.edges.some(e=>e.relation==='has_solution'));assert.deepEqual(opening,before);
 const empty=openingGraph({...opening,mappings:[{...opening.mappings[0],preparation:{...prep,spans:[]}}]},'problem-solving');
 assert.deepEqual(empty.nodes.filter(n=>n.temporary).map(n=>[n.role,n.mode]),[['goal','required'],['solution','required'],['evidence','optional']]);
 const mixed=openingGraph({...opening,mappings:[{...opening.mappings[0],preparation:{...prep,spans:[spans[2]]}}]},'problem-solving');
 assert.deepEqual(mixed.nodes.slice(1).map(n=>n.role||n.span.label),['goal','solution','evidence']);
});


test('scope saving sends the selected values and revision through Functions; members see a read-only checklist',async()=>{
 const opening={schema:'purpose-v1',question:projectKind('game').question,requirements:{revision:2,items:{goal:'required',importance:'required',solution:'later',evidence:'later'}},answers:[],mappings:[]};
 const f=await projectFixture(structuredClone(opening));await f.click('project-tab','sessions');
 assert.doesNotMatch(f.app.innerHTML,/session-scope-summary|data-preparation-item/);
 await f.click('requirements-edit');assert.doesNotMatch(f.app.innerHTML,/data-first-session/);
 const items={goal:'required',importance:'optional',solution:'required',evidence:'later'};await f.submit(items);
 const sent=f.inputs.find(x=>x.action==='projects.requirements');assert.deepEqual(JSON.parse(JSON.stringify(sent.input)),{projectId:'project',roundId:null,items,expectedRevision:2});
 assert.match(f.app.innerHTML,/data-first-session/);assert.doesNotMatch(f.app.innerHTML,/data-preparation-item|session-scope-summary/);
 const member=await projectFixture(opening,'member');await member.click('project-tab','sessions');assert.match(member.app.innerHTML,/data-first-session/);assert.doesNotMatch(member.app.innerHTML,/session-scope-summary|data-preparation-item|준비 범위 수정/);
});


test('a new round starts with the default scope without asking, and the scope can be changed afterwards',async()=>{
 const opening={phase:'preparing',schema:'purpose-v1',question:projectKind('game').question,requirements:{revision:2,items:preparationItems()},answers:[],mappings:[]};
 const owner=await projectFixture(structuredClone(opening));await owner.click('project-tab','sessions');assert.doesNotMatch(owner.app.innerHTML,/data-preparation-item/,'no scope choices first');
 await new Promise(r=>setImmediate(r));assert.equal(owner.inputs.at(-1).action,'projects.start');assert.equal(owner.inputs.at(-1).input.expectedRevision,2);assert.equal(owner.inputs.at(-1).input.items.goal,'required');
 const member=await projectFixture(structuredClone(opening),'member');await member.click('project-tab','sessions');await new Promise(r=>setImmediate(r));assert.equal(member.inputs.at(-1).action,'projects.start','any member opens it');
 assert.match(owner.app.innerHTML,/data-first-session/);assert.doesNotMatch(owner.app.innerHTML,/data-preparation-item/);
 await owner.click('requirements-edit');assert.match(owner.app.innerHTML,/변경 저장/);assert.doesNotMatch(owner.app.innerHTML,/data-first-session/);
 await owner.click('requirements-cancel');assert.match(owner.app.innerHTML,/data-first-session/);assert.doesNotMatch(owner.app.innerHTML,/data-preparation-item/);
});

test('legacy answers and graph snapshots keep a session active without rewriting any stored data',()=>{
 for(const project of [{openingAnswers:{member:{content:'既存 원문',revision:2}}},{openingMappings:{one:{id:'one',content:'원문'}}},{openingRequirements:{startedAt:123,revision:2}}]){
  const before=structuredClone(project);assert.equal(openingPhase(project),'active');assert.deepEqual(project,before);
 }
 assert.equal(openingPhase({}),'preparing');assert.equal(openingPhase({openingRequirements:{revision:3,items:preparationItems()}}),'preparing');
});


test('project settings are separate from profile settings and expose role-specific departure actions',async()=>{
 const owner=await projectFixture();await owner.click('project-tab','sessions');owner.input('보존할 미저장 원문');await owner.click('project-tab','settings');
 assert.match(owner.app.innerHTML,/프로젝트 설정/);assert.match(owner.app.innerHTML,/프로젝트 삭제/);assert.doesNotMatch(owner.app.innerHTML,/프로필 정보|data-workspace-form="project-leave"|data-first-session/);
 await owner.click('project-danger');assert.match(owner.app.innerHTML,/name="confirmation"/);assert.match(owner.app.innerHTML,/게임 제목/);
 await owner.submitProject('project-delete',{confirmation:'다른 이름'});assert.ok(!owner.calls.includes('projects.delete'));assert.deepEqual(owner.navigations,[]);
 await owner.click('project-danger-cancel');await owner.click('project-tab','sessions');assert.match(owner.app.innerHTML,/보존할 미저장 원문/);
 await owner.click('project-tab','settings');await owner.click('project-danger');await owner.submitProject('project-delete',{confirmation:'게임 제목'});
 assert.deepEqual(JSON.parse(JSON.stringify(owner.inputs.find(x=>x.action==='projects.delete').input)),{projectId:'project',expectedRevision:6,confirmation:'게임 제목'});assert.deepEqual(owner.navigations,['./']);
 const member=await projectFixture(undefined,'member');await member.click('project-tab','settings');assert.match(member.app.innerHTML,/프로젝트 나가기/);assert.doesNotMatch(member.app.innerHTML,/프로젝트 삭제/);
 await member.click('project-danger');assert.match(member.app.innerHTML,/data-workspace-form="project-leave"/);assert.doesNotMatch(member.app.innerHTML,/name="confirmation"/);await member.submitProject('project-leave',{});
 assert.deepEqual(JSON.parse(JSON.stringify(member.inputs.find(x=>x.action==='projects.leave').input)),{projectId:'project',expectedRevision:6});assert.deepEqual(member.navigations,['./']);
});

test('ownership transfer requires member selection and confirmation, then shows member actions while retaining drafts',async()=>{
 const f=await projectFixture(undefined,'owner',{members:[{uid:'owner',name:'나',role:'owner'},{uid:'member',name:'다음 소유자',role:'member'}],call:async(action,input)=>{
  assert.equal(action,'projects.transfer');assert.equal(input.newOwnerUid,'member');return {project:{id:'project',name:'게임 제목',projectType:'game',ownerId:'member',accessRevision:7}};
 }});
 await f.click('project-tab','sessions');f.input('남길 미저장 답변');await f.click('project-tab','settings');await f.click('project-transfer');
 assert.match(f.app.innerHTML,/<select[^>]*name="newOwnerUid"/);assert.doesNotMatch(f.app.innerHTML,/<option[^>]*value="owner"/);
 await f.submitProject('project-transfer',{newOwnerUid:'outsider'});assert.ok(!f.calls.includes('projects.transfer'));
 await f.submitProject('project-transfer',{newOwnerUid:'member'});assert.match(f.app.innerHTML,/다음 소유자 님에게 소유권을 넘길까요/);assert.ok(!f.calls.includes('projects.transfer'));
 f.locale.setLanguage('en');assert.match(f.app.innerHTML,/Transfer ownership to 다음 소유자/);
 await f.submitProject('project-transfer',{newOwnerUid:'member'});assert.equal(f.calls.filter(x=>x==='projects.transfer').length,1);
 assert.match(f.app.innerHTML,/Leave project/);assert.doesNotMatch(f.app.innerHTML,/data-workspace-action="project-transfer"|data-workspace-action="invite"/);
 await f.click('project-tab','sessions');assert.match(f.app.innerHTML,/남길 미저장 답변/);
 const alone=await projectFixture();await alone.click('project-tab','settings');assert.doesNotMatch(alone.app.innerHTML,/project-transfer-zone|먼저 다른 팀원을 초대/);assert.doesNotMatch(alone.app.innerHTML,/data-workspace-action="project-transfer"/);
});

test('invite tools reload the original code and QR, offering renewal only for unusable invitations',async()=>{
 let current={status:'active',code:'x'.repeat(22),expiresAt:Date.now()+60000,maxUses:20,uses:1};
 const f=await projectFixture(undefined,'owner',{call:async()=>current});
 await f.click('project-tab','settings');await f.click('invite');assert.match(f.settings.innerHTML,/초대 QR코드/);assert.match(f.settings.innerHTML,/x{22}/);
 assert.doesNotMatch(f.settings.innerHTML,/issue-invite|revoke|비활성화/);
 await f.click('modal-close');await f.click('invite');assert.equal(f.calls.filter(x=>x==='invites.get').length,2);assert.ok(!f.calls.includes('invites.create'));
 for(const status of ['expired','exhausted','missing']){current={status};await f.click('invite');assert.doesNotMatch(f.settings.innerHTML,/초대 QR코드|revoke/);assert.match(f.settings.innerHTML,status==='missing'?/초대 코드 만들기/:/초대 재발급/);}
 current={status:'recover'};await f.click('invite');assert.match(f.settings.innerHTML,/data-workspace-form="invite-recover"/);assert.doesNotMatch(f.settings.innerHTML,/issue-invite|revoke/);
 current={status:'active',code:'y'.repeat(22),expiresAt:Date.now()+60000,maxUses:20};await f.submitProject('invite-recover',{code:current.code});assert.match(f.settings.innerHTML,/y{22}/);assert.match(f.settings.innerHTML,/초대 QR코드/);
});

test('legacy invite recovery preserves code, expiration and usage; invalid invitations can be renewed',async()=>{
 const uid='owner',id='a'.repeat(32),code='x'.repeat(22),hash=createHash('sha256').update(code).digest('hex'),expiresAt=Date.now()+60000;
 const data=new Map([[`tmgo_profiles/${uid}`,{completedAt:1}],[`tmgo_projects/${id}`,{ownerId:uid,memberIds:[uid],activeInviteHash:hash}],[`tmgo_invites/${hash}`,{projectId:id,createdBy:uid,expiresAt,maxUses:20,uses:4}]]);
 const db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value}),create:(ref,value)=>{assert.ok(!data.has(ref.path));data.set(ref.path,value);}})};
 const call=(action,input={})=>handleWorkspace({auth:{uid},data:{action,expectedUid:uid,input:{projectId:id,...input}}},db);
 assert.deepEqual(await call('invites.get'),{status:'recover',expiresAt});
 await assert.rejects(call('invites.create'),e=>e.code==='failed-precondition');
 await assert.rejects(call('invites.get',{code:'y'.repeat(22)}),e=>e.code==='invalid-argument');
 const restored=await call('invites.get',{code});assert.deepEqual(restored,{status:'active',code,expiresAt,maxUses:20,uses:4});assert.deepEqual(await call('invites.get'),restored);assert.deepEqual(await call('invites.create'),restored);
 data.get(`tmgo_invites/${hash}`).expiresAt=Date.now()-1;assert.deepEqual(await call('invites.get'),{status:'expired'});
 const renewed=await call('invites.create');assert.notEqual(renewed.code,code);assert.equal(renewed.status,'active');assert.equal(renewed.uses,0);assert.ok(renewed.expiresAt>expiresAt);
 const nextHash=data.get(`tmgo_projects/${id}`).activeInviteHash;data.get(`tmgo_invites/${nextHash}`).uses=20;assert.deepEqual(await call('invites.get'),{status:'exhausted'});
 assert.notEqual((await call('invites.create')).code,renewed.code);
 assert.equal(inviteStatus(null,{},null),'missing');
});


test('the discussion rail follows saved preparation and source stages without inventing shared decisions',async()=>{
 for(const [phase,stage,index,steps] of [['active','write',1,4],['active','elements',1,4],['active','review',1,4]]){
  const opening={phase,schema:'purpose-v1',question:projectKind('game').question,requirements:{revision:2,items:preparationItems()},answers:phase==='preparing'?[]:[{uid:'owner',content:'원문 보존',revision:1,preparation:{schema:'purpose-v1',stage,spans:[],statement:'',reason:''}}],mappings:[]},before=structuredClone(opening);
  const f=await projectFixture(opening);await f.click('project-tab','sessions');
  assert.match(f.app.innerHTML,new RegExp(`data-discussion-flow data-stage="${index}"`));assert.match(f.app.innerHTML,/aria-label="논의 흐름"/);
  assert.equal((f.app.innerHTML.match(/class="discussion-flow-node /g)||[]).length,steps);assert.equal((f.app.innerHTML.match(/is-unavailable/g)||[]).length,0);assert.match(f.app.innerHTML,/안건 정하기/);assert.equal(f.app.innerHTML.includes('마무리'),steps===4);assert.doesNotMatch(f.app.innerHTML,/>세션<|공동 결정|확정된 결정/);assert.deepEqual(opening,before);
 }
});

test('the goal is always required, even for older saved scopes, and excluding importance shortens the question',()=>{
 assert.equal(preparationItems({items:{goal:'later',importance:'optional'}}).goal,'required');
 assert.equal(preparationItems({items:{goal:'later',importance:'optional'}}).importance,'optional');
 assert.equal(openingQuestion({importance:'required'}),projectKind('game').question);
 assert.equal(openingQuestion({importance:'later'}),'현재 프로젝트에서 해결하거나 달성하려는 것은 무엇인가요?');
});

test('contacts without an explicit public choice are hidden from teammates; the name is always shared',()=>{
 const saved={name:'팀원',email:'member@example.test',github:'member',phone:'010-1234-5678',studentId:'20231234'};
 assert.deepEqual(sharedProfile(saved),{name:'팀원',email:'',github:'',phone:'',studentId:'',color:''});
 assert.deepEqual(ownProfile(saved).visibility,{name:true,email:false,github:false,phone:false,studentId:false});
 assert.deepEqual(sharedProfile({...saved,visibility:{name:false,email:true,github:false,phone:false,studentId:true}}),{name:'팀원',email:'member@example.test',github:'',phone:'',studentId:'20231234',color:''});
 assert.deepEqual(ownProfile(saved),{...saved,visibility:{name:true,email:false,github:false,phone:false,studentId:false},color:''});
 // A picked color is shared with teammates; only palette colors are accepted, and leaving it out keeps the saved one.
 assert.equal(sharedProfile({...saved,color:'#1971c2'}).color,'#1971c2');
 assert.equal(profileInput({name:'팀원',email:'member@example.test',color:'#1971c2'}).color,'#1971c2');
 assert.equal('color' in profileInput({name:'팀원',email:'member@example.test'}),false);
 assert.throws(()=>profileInput({name:'팀원',email:'member@example.test',color:'red'}));
});

test('the first-session navigator lists the scope with mode colors and only owners get the edit button',()=>{
 const render=canEditScope=>{const root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>({textContent:''}),addEventListener(){}};mountFirstSession(root,firstSessionDraft(),{t:x=>x,icon:()=>'',esc:String,requirements:{items:{goal:'required',importance:'optional',solution:'later',evidence:'later'}},canEditScope});return root.innerHTML;};
 const owner=render(true),member=render(false);
 assert.match(owner,/class="prep-scope"/);assert.doesNotMatch(owner,/<li class="mode-required">|<strong>해결\/달성하려는 것<\/strong>/);assert.match(owner,/<ul class="prep-recommended"><li class="mode-optional">/);assert.doesNotMatch(owner,/해결법|자료/);assert.doesNotMatch(owner,/항상 필수|is-locked/);
 assert.match(owner,/data-workspace-action="requirements-edit"/);assert.doesNotMatch(member,/requirements-edit/);assert.doesNotMatch(owner,/first-preparation-list/);
});

test('the opening question joins the questions of every included item and translates sentence by sentence',()=>{
 const goal='현재 프로젝트에서 해결하거나 달성하려는 것은 무엇인가요?',solution='어떤 방법으로 해결하거나 달성할 수 있나요?',evidence='이 방향이나 해결법을 뒷받침하는 자료가 있나요?';
 assert.equal(openingQuestion({importance:'required',solution:'later',evidence:'later'}),projectKind('game').question);
 assert.equal(openingQuestion({importance:'optional',solution:'required',evidence:'later'}),`${projectKind('game').question} ${solution}`);
 assert.equal(openingQuestion({importance:'later',solution:'optional',evidence:'required'}),`${goal} ${solution}`);
 assert.equal(translateQuestion(`${goal} ${solution}`,x=>`[${x}]`),`[${goal}] [${solution}]`);
});

test('shared meeting results use exact source IDs and node decisions while private preparation stays a separate preview',()=>{
 const content='목표 이유',preparation={schema:'purpose-v1',stage:'ready',spans:[{label:'goal',start:0,end:2},{label:'importance',start:3,end:5}],statement:'팀의 방향',reason:''},candidate={id:'frozen',uid:'member',content,revision:3,preparation};
 const root='purpose:frozen',child=root+':importance:1',decision={status:'accepted',reason:'공통 목표'};
 const meeting={id:'meeting',phase:'active',revision:2,question:'질문',requirements:{items:preparationItems()},candidates:[candidate],decisions:{[root]:decision,[child]:{status:'deferred',reason:'자료 필요'}},notes:{}};
 const graph=meetingGraph(meeting);assert.equal(graph.nodes.find(n=>n.id===child).decision.status,'deferred');assert.equal(graph.nodes.find(n=>n.id===child).source,content);
 const opening={schema:'purpose-v1',answers:[{...candidate,uid:'owner'}],sharedMappings:[{...candidate,meetingId:'meeting',decision,nodeDecisions:meeting.decisions}],mappings:[]},before=structuredClone(opening);
 const shared=openingGraph(opening,'game','owner');assert.equal(shared.nodes[0].label,'팀이 채택한 방향');assert.equal(shared.nodes.find(n=>n.id===child).reason,'자료 필요');assert.equal(shared.nodes[0].source,content);
 const preview=openingGraph(opening,'game','owner',true);assert.equal(preview.nodes[0].label,'내 준비 \/ 미리보기');assert.deepEqual(opening,before);
 const html=renderMeeting({meeting,members:[{uid:'member',name:'작성자'}],uid:'owner',owner:true,selected:child,drafts:{},confirming:false,t:(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:String,icon:()=>''});assert.match(html,/meeting-review/);assert.doesNotMatch(html,/준비한 원문|meeting-node-content|<select/);const wrap=renderMeeting({meeting,members:[{uid:'member',name:'작성자'}],uid:'owner',owner:true,selected:child,drafts:{},confirming:true,wrapStep:2,map:'<div data-cloud-map>실제 맵</div>',t:(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:String,icon:()=>''});
 assert.match(wrap,/<section class="meeting-wrap-step">/);assert.match(wrap,/data-workspace-form="meeting-finish"/);assert.match(wrap,/마치고 다음 안건 고르기/);assert.doesNotMatch(wrap,/meeting-review|data-meeting-map/);
 assert.match(wrap,/data-cloud-map>실제 맵/);assert.match(wrap,/아이디어 맵에 반영돼요/);assert.doesNotMatch(wrap,/wrap-group|맵에 남아요|정리돼요/);
 assert.match(html,/작성자님의 A안/);assert.match(html,/<input type="radio" name="status" value="accepted" checked>/);const bar=html.slice(html.indexOf('meeting-tabs'),html.indexOf('meeting-board'));assert.match(bar,/role="tab" aria-selected="true"/);assert.doesNotMatch(html,/decision-mark decision-deferred/);assert.doesNotMatch(html,/meeting-selection-tools/);assert.match(bar,/작성자님의 A안/);assert.doesNotMatch(bar,new RegExp(candidate.preparation.statement));
 const member=renderMeeting({meeting,members:[],uid:'member',owner:false,drafts:{},t:x=>x,esc:String,icon:()=>''});assert.doesNotMatch(member,/name="status"|name="reason"|name="note"/);assert.doesNotMatch(html,/name="note"|결정·의견 저장|팀원의 의견/);
 const completed=renderMeeting({meeting:{...meeting,phase:'completed',notes:{member:{[child]:{text:'원문 근거를 더 확인하자'}}}},members:[],uid:'member',owner:false,drafts:{},t:x=>x,esc:String,icon:()=>''});assert.match(completed,/원문 근거를 더 확인하자/);assert.match(completed,/남긴 의견/);
});

test('the idea map drops accepted labels and the discussion shortcut, versions list finished meetings, and the team tab hands over ownership',async()=>{
 const content='목표 이유',preparation={schema:'purpose-v1',stage:'ready',spans:[{label:'goal',start:0,end:2},{label:'importance',start:3,end:5}],statement:'팀의 방향',reason:''},candidate={id:'frozen',uid:'member',content,revision:3,preparation};
 const root='purpose:frozen',child=root+':importance:1',decisions={[root]:{status:'accepted',reason:'공통 목표'},[child]:{status:'deferred',reason:'자료 필요'}};
 const meeting={id:'meeting',phase:'completed',revision:3,question:'다음 질문',completedAt:Date.UTC(2026,9,21),completedBy:'owner',requirements:{items:preparationItems()},candidates:[candidate],decisions,notes:{}};
 const opening={schema:'purpose-v1',phase:'planning',answers:[],mappings:[],meeting,history:[meeting],sharedMappings:[{...candidate,meetingId:'meeting',decision:decisions[root],nodeDecisions:decisions}]};
 const members=[{uid:'owner',name:'연락처 이름',role:'owner'},{uid:'member',name:'작성자',role:'member'}],f=await projectFixture(opening,'owner',{members});
 await f.click('project-tab','ideas');const ideas=f.app.innerHTML;
 assert.doesNotMatch(ideas,/ \/ 채택|data-tab="sessions"[^>]*>논의 /);assert.doesNotMatch(ideas,/decision-mark decision-deferred/);assert.doesNotMatch(ideas,/decision-mark decision-accepted/);
 assert.doesNotMatch(ideas,/map-mode|내 준비 미리보기|회의에서 함께 남긴 결정이에요/);
 await f.click('graph-node',undefined,child);const panel=f.app.innerHTML.slice(f.app.innerHTML.indexOf('cloud-map-inspector'));assert.match(panel,/inspector-facts/);assert.doesNotMatch(panel,/결정 이유|inspector-judgment/);assert.doesNotMatch(panel,/graph-close|답변 원문|경험 원문/);
 await f.click('graph-node',undefined,child);assert.doesNotMatch(f.app.innerHTML,/<aside class="cloud-map-inspector/,'clicking the selected node again hides the panel');
 await f.click('project-tab','versions');const versions=f.app.innerHTML;
 assert.match(versions,/1번째 회의/);assert.match(versions,/다음 질문/);assert.match(versions,/class="history-minutes"/);assert.doesNotMatch(versions,/data-history-map/);await f.click('history-view',undefined,'graph');assert.match(f.app.innerHTML,/결정 변경[\s\S]*class="meeting-diff"/);assert.match(f.app.innerHTML,new RegExp(`data-change-id="${child}"`));assert.doesNotMatch(f.app.innerHTML,/data-history-map|inspector-judgment/);
 await f.click('project-tab','settings');assert.match(f.app.innerHTML,/data-workspace-action="member-transfer" data-id="member"/);assert.doesNotMatch(f.app.innerHTML,/name="newOwnerUid"/);
 await f.click('member-transfer',undefined,'member');assert.match(f.app.innerHTML,/project-transfer-zone/);assert.match(f.app.innerHTML,/<input type="hidden" name="newOwnerUid" value="member">/);
 const memberView=await projectFixture(opening,'member',{members});await memberView.click('project-tab','settings');assert.doesNotMatch(memberView.app.innerHTML,/member-transfer/);
});

test('editing a ready preparation withdraws readiness on the server without changing the source or painted ranges',async()=>{
 const draft=firstSessionDraft({content:'목표 이유',revision:4,preparation:{schema:'purpose-v1',stage:'ready',statement:'목표',reason:'',spans:[{label:'goal',start:0,end:2}]} }),handlers={},calls=[];
 const root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>({textContent:''}),addEventListener:(type,fn)=>listen(handlers,type,fn)};
 mountFirstSession(root,draft,{t:x=>x,icon:()=>'',esc:String,requirements:{items:{importance:'optional'}},save:async input=>{calls.push(input);return {answer:{revision:5}};}});
 await handlers.click({target:{closest:()=>({dataset:{firstAction:'back'}})}});assert.equal(calls[0].preparation.stage,'review');assert.equal(draft.revision,5);assert.equal(draft.raw,'목표 이유');assert.deepEqual(draft.spans,[{label:'goal',start:0,end:2}]);assert.equal(draft.busy,false);
});

test('separate proposals from the same author remain separate in preview, meeting and shared maps',()=>{
 const raw='첫 목표 이유',preparation={schema:'purpose-v1',stage:'ready',spans:[{label:'goal',start:0,end:4},{label:'importance',start:5,end:7}],statement:'첫 목표',reason:''};
 const answers=[{uid:'owner',content:raw,revision:2,preparation},{uid:'owner',proposalId:'second',content:'둘째목표 이유',revision:1,preparation:{...preparation,statement:'둘째목표'}}],opening={schema:'purpose-v1',answers,mappings:[]};
 const preview=openingGraph(opening,'problem-solving','owner');assert.equal(preview.nodes.filter(n=>n.kind==='purpose').length,2);
 const meeting={id:'meeting',question:'함께 보기',requirements:null,candidates:answers.map((a,i)=>({...a,id:'c'+i})),decisions:{},notes:{},phase:'active'};
 assert.equal(meetingGraph(meeting).nodes.filter(n=>n.kind==='purpose').length,2);
 const shared=openingGraph({...opening,sharedMappings:meeting.candidates.map(c=>({...c,decision:{status:'accepted'}}))},'problem-solving','owner');assert.equal(shared.nodes.filter(n=>n.kind==='purpose').length,2);
 assert.equal(openingGraph(opening,'problem-solving','other').nodes.length,0);
});
test('Dagre places unequal nodes left to right without overlap and keeps manual positions only until alignment',()=>{
 const nodes=['a','b','c','d','e'].map(id=>({id})),edges=[{from:'a',to:'c'},{from:'b',to:'d'},{from:'c',to:'e'},{from:'d',to:'e'}],model={nodes,edges},before=structuredClone(model);
 const sizes=Object.fromEntries(nodes.map((n,i)=>[n.id,{width:300,height:80+i*70}]));
 const layout=layoutOpeningGraph(model,{},sizes);for(const e of edges)assert.ok(layout.positions.get(e.from).x<layout.positions.get(e.to).x);
 for(const [i,a] of [...layout.positions.values()].entries())for(const b of [...layout.positions.values()].slice(i+1))assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y);
 assert.deepEqual(model,before);assert.equal(layoutOpeningGraph(model,{a:{x:900,y:800}},sizes).positions.get('a').x,900);assert.notEqual(layout.positions.get('a').x,900);
 const cyclic=layoutOpeningGraph({nodes,edges:[...edges,{from:'e',to:'a'}]}, {},sizes);assert.ok([...cyclic.positions.values()].every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
});
test('zoom scales the full canvas and pointer movement, restores 100% and fits without changing model positions',()=>{
 const markup=mapControls(x=>x,name=>`<svg data-icon="${name}"></svg>`);assert.match(markup,/^<div class="cloud-map-controls"[^>]*><button type="button" class="map-align" data-workspace-action="graph-align"><svg data-icon="align"><\/svg> 맵 정렬<\/button>/,'re-layout sits first in the shared map tools');assert.match(markup,/data-cloud-zoom="reset"[^>]*aria-label="배율 100%로 복원"/);assert.match(markup,/data-cloud-zoom="fit"[^>]*aria-label="전체 보기"[^>]*><svg data-icon="fit"><\/svg><\/button>/);
 const model={nodes:[{id:'a'},{id:'b'}],edges:[{from:'a',to:'b'}]},positions={},view={},events={},zoomEvents={},output={},surface={style:{}},edges={};
 const cards=model.nodes.map(n=>({dataset:{cloudNode:n.id},style:{},offsetHeight:150,setPointerCapture(){}})),svg={setAttribute(){},querySelector:()=>edges},stage={style:{},querySelectorAll:()=>cards,querySelector:()=>svg};
 const controls={querySelector:()=>output,addEventListener:(name,fn)=>zoomEvents[name]=fn},root={querySelectorAll(){},clientWidth:800,clientHeight:400,parentElement:{querySelector:()=>controls},querySelector:selector=>selector==='[data-cloud-stage]'?stage:surface,addEventListener:(name,fn)=>events[name]=fn};
 mountOpeningGraph(root,model,positions,view);const startX=parseFloat(cards[0].style.left);
 const zoom=action=>zoomEvents.click({target:{closest:()=>({dataset:{cloudZoom:action}})}});zoom('in');assert.equal(view.zoom,1.2);assert.equal(stage.style.transform,'scale(1.2)');
 events.pointerdown({preventDefault(){},target:{closest:selector=>selector==='[data-cloud-node]'?cards[0]:null},button:0,pointerId:1,clientX:100,clientY:100});events.pointermove({clientX:160,clientY:100});events.pointerup({type:'pointerup'});assert.equal(positions.a.x,94,'a dropped card stays where it was put; left space is not trimmed');assert.doesNotMatch(edges.innerHTML,/NaN|undefined/);
 for(const end of ['lostpointercapture','no-buttons']){
  events.pointerdown({preventDefault(){},target:{closest:s=>s==='[data-cloud-node]'?cards[0]:null},button:0,pointerId:2,clientX:100,clientY:100});events.pointermove({buttons:1,clientX:180,clientY:140});
  if(end==='no-buttons')events.pointermove({buttons:0,clientX:180,clientY:140,type:'pointermove'});else events.lostpointercapture({type:end});
  const released=structuredClone(positions);events.pointermove({buttons:0,clientX:700,clientY:600});assert.deepEqual(positions,released,'a released preview does not follow the cursor');
 }
 const saved=structuredClone(positions);zoom('out');zoom('reset');assert.equal(view.zoom,1);assert.deepEqual(positions,saved);zoom('fit');const boxes=Object.values(saved),z=view.zoom,span=Math.max(...boxes.map(p=>p.x+p.width))-Math.min(...boxes.map(p=>p.x)),tall=Math.max(...boxes.map(p=>p.y+p.height))-Math.min(...boxes.map(p=>p.y));assert.ok(span*z<=800-48+.01&&tall*z<=400-48+.01,'fit frames the cards inside the view');assert.equal(root.scrollLeft,Math.max(0,Math.min(...boxes.map(p=>p.x))*z-24),'and scrolls to the first card, not to empty space');assert.deepEqual(positions,saved);
 const before=view.zoom;let stopped=false;events.wheel({ctrlKey:true,deltaY:-100,clientX:400,clientY:200,preventDefault(){stopped=true;}});assert.ok(view.zoom>before&&stopped,'pinch or Ctrl+wheel zooms the map, not the page');const plain=view.zoom;events.wheel({deltaY:100,preventDefault(){throw new Error('plain wheel must scroll');}});assert.equal(view.zoom,plain);
});
test('an individual question and the extra-proposal action appear without adding multiple empty forms up front',()=>{
 assert.match(personalQuestion({items:{importance:'required'}}),/왜 그 생각을 했나요/);assert.doesNotMatch(personalQuestion({items:{importance:'later'}}),/왜/);
 const handlers={},draft=firstSessionDraft(),root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null,addEventListener:(event,fn)=>listen(handlers,event,fn)};let added=0;
 draft.raw='목표';mountFirstSession(root,draft,{t:x=>x,icon:()=>'',esc:String,addAnother:()=>added++});assert.doesNotMatch(root.innerHTML,/다른 안 준비하기/);
 draft.stage='ready';draft.spans=[{label:'goal',start:0,end:2}];mountFirstSession(root,draft,{t:x=>x,icon:()=>'',esc:String,requirements:{items:{importance:'optional'}},addAnother:()=>added++});assert.match(root.innerHTML,/다른 안 준비하기/);handlers.click({target:{closest:()=>({dataset:{firstAction:'add'}})}});assert.equal(added,1);
});
test('multiple preparations have proposal navigation while meeting start stays in the discussion rail',async()=>{
 const prep={schema:'purpose-v1',stage:'ready',spans:[],statement:'첫 안',reason:''},opening={schema:'purpose-v1',phase:'active',question:'질문',answers:[{uid:'owner',content:'원문1',revision:1,preparation:prep},{uid:'owner',proposalId:'second',content:'원문2',revision:1,preparation:{...prep,statement:'두 번째 안'}}],preparations:[{uid:'owner',stage:'ready',revision:1},{uid:'owner',proposalId:'second',stage:'ready',revision:1}],mappings:[]};
 const f=await projectFixture(opening);await f.click('project-tab','sessions');assert.match(f.app.innerHTML,/data-proposals/);assert.match(f.app.innerHTML,/안 2/);assert.doesNotMatch(f.app.innerHTML,/<h2>논의<\/h2>/);
 assert.ok(f.app.innerHTML.indexOf('data-meeting-entry')<f.app.innerHTML.indexOf('class="discussion-content"'));assert.match(f.app.innerHTML,/2개 안 준비 완료/);
 await f.click('proposal-select',null,'second');assert.match(f.app.innerHTML,/data-id="second" aria-current="page"/);
});
test('goal-only preparation hides the empty scope card and retains scope editing without changing required semantics',()=>{
 const render=canEditScope=>{const root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}};mountFirstSession(root,firstSessionDraft(),{t:x=>x,icon:()=>'',esc:String,requirements:{items:{goal:'required',importance:'later',solution:'later',evidence:'later'}},canEditScope});return root.innerHTML;};
 assert.doesNotMatch(render(true),/class="prep-scope"|<ul><\/ul>|<strong>해결\/달성하려는 것<\/strong>/);assert.match(render(true),/requirements-edit/);assert.doesNotMatch(render(false),/requirements-edit/);
 assert.equal(preparationItems({items:{goal:'later'}}).goal,'required');
});


test('new problem preparations use explicit fields; legacy source selections and stale caches stay isolated',()=>{
 const draft=firstSessionDraft(undefined,undefined,true);assert.equal(draft.schema,FORM_SCHEMA);
 draft.fields={problem:'  결정이 어렵다\n다음 줄 ',audience:'',reality:'',feasibility:'',difference:'',effect:'결정 시간을 줄인다',solution:'',evidence:''};
 const input=formSubmission(draft);assert.deepEqual(preparationInput(input.preparation,input.answer),input.preparation);
 const saved=formDraft({content:input.answer,revision:3,preparation:input.preparation});assert.deepEqual(saved.fields,draft.fields);
 assert.equal(input.answer.slice(input.preparation.spans[0].start,input.preparation.spans[0].end),draft.fields.problem);
 assert.deepEqual(missingPreparation(input.preparation,input.answer),[]);
 assert.equal(formDraft({revision:4},{...draft,revision:3}).fields.problem,'');
 const legacy={content:'목표',revision:3,preparation:{schema:'purpose-v1',stage:'ready',spans:[{label:'goal',start:0,end:2}],statement:'목표',reason:''}},before=structuredClone(legacy);
 assert.equal(firstSessionDraft(legacy,{...draft,revision:3},true).schema,'purpose-v1');assert.deepEqual(legacy,before);
});
test('forms reject repeated incomplete completion, retain drafts, and permit empty optional fields',async()=>{
 const d=formDraft(),handlers={},calls=[],root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>({focus(){}}),addEventListener:(event,fn)=>listen(handlers,event,fn)};
 mountPreparationForm(root,d,{t:x=>x,icon:()=>'',esc:String,requirements:{items:{importance:'required',effect:'optional'}},save:async input=>{calls.push(input);return {answer:{revision:1}};}});
 const finish=()=>handlers.submit({preventDefault(){},target:{matches:()=>true}});
 d.fields.problem='어려운 결정';d.fields.importance='  ';await finish();await finish();assert.equal(d.stage,'write');assert.equal(calls.length,0);assert.match(root.innerHTML,/aria-invalid="true"/);assert.match(root.innerHTML,/이 문제로 어떤 불편이나 피해/);
 d.fields.importance='팀원 사이에 갈등이 생긴다';await finish();assert.equal(d.stage,'ready');assert.equal(calls.length,1);assert.equal(d.fields.effect,'');
 assert.match(root.innerHTML,/준비한 내용/);assert.doesNotMatch(root.innerHTML,/형광펜|BERT|다시 누르면/);
});
test('preparation forms hide excluded saved content and group required questions before recommended ones',()=>{
 for(const stage of ['write','ready']){
  const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과',solution:'보존할 해결법',evidence:'보존할 자료'});d.stage=stage;const before=structuredClone(d),root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}};
  mountPreparationForm(root,d,{t:x=>x,icon:name=>`<svg data-icon="${name}"></svg>`,esc:String,requirements:{items:{importance:'optional',effect:'required',solution:'later',evidence:'later'}},save:async()=>{},preview:()=>{}});
  assert.doesNotMatch(root.innerHTML,/보존할 해결법|보존할 자료|preparation-solution|preparation-evidence/);
  if(stage==='write'){assert.ok(root.innerHTML.indexOf('preparation-effect')<root.innerHTML.indexOf('preparation-importance'));assert.match(root.innerHTML,/preparation-group mode-optional/);assert.match(root.innerHTML,/data-icon="check"/);assert.match(root.innerHTML,/data-icon="triangle"/);
   assert.doesNotMatch(root.innerHTML,/preparation-question-icon/);assert.match(root.innerHTML,/<small class="preparation-requirement"><svg data-icon="check"><\/svg> 필수<\/small>/);}
  else assert.match(root.innerHTML,/data-preparation-preview/,'a ready answer reads as nodes');
  assert.deepEqual(d,before);assert.ok(formSubmission(d).answer.includes('보존할 해결법'));
 }
});
test('form graph starts at the problem (no empty bundle node) and keeps the rationale claim and expected effect',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'결정이 어렵다',importance:'회의가 길어진다',effect:'회의 시간을 줄인다'});d.stage='ready';const input=formSubmission(d),opening={schema:'purpose-v1',requirements:{items:formPreparationItems()},answers:[{uid:'one',revision:1,content:input.answer,preparation:input.preparation}],mappings:[]},before=structuredClone(opening);
 const model=openingGraph(opening,'problem-solving','one');assert.deepEqual(model.nodes.filter(n=>!n.temporary).map(n=>n.role),['problem','importance','effect']);assert.equal(model.nodes[0].content,d.fields.problem);
 assert.deepEqual(model.edges.map(e=>e.relation),['has_solution','expects_effect','motivates']);assert.deepEqual(opening,before);
 d.fields.effect='';const partial=formSubmission(d),gaps=openingGraph({...opening,answers:[{...opening.answers[0],content:partial.answer,preparation:partial.preparation}]},'problem-solving','one');assert.deepEqual(gaps.nodes.filter(n=>n.temporary).map(n=>n.role),['effect','solution']);
});
test('meeting entry is outside the progress list and ignores answers missing the current required scope',async()=>{
 const opening={schema:'purpose-v1',phase:'active',answers:[],mappings:[],preparations:[{uid:'owner',stage:'ready',revision:1,missingRequired:true}]},f=await projectFixture(opening);await f.click('project-tab','sessions');
 assert.match(f.app.innerHTML,/class="meeting-entry"/);assert.match(f.app.innerHTML,/data-workspace-action="meeting-start"/);assert.doesNotMatch(f.app.innerHTML,/aria-label="준비 현황 새로고침"/);assert.doesNotMatch(f.app.innerHTML,/팀원 1명|meeting-entry[^>]*><p>/);
});

test('completed meetings open only the agenda deck and have no completed-meeting shortcut',async()=>{
 const opening={schema:'purpose-v1',phase:'active',answers:[],sharedMappings:[],meeting:{id:'finished',phase:'completed',revision:2,candidates:[],notes:{},decisions:{}}},f=await projectFixture(opening);
 await f.click('project-tab','sessions');assert.match(f.app.innerHTML,/data-agenda-deck/);assert.doesNotMatch(f.app.innerHTML,/data-first-session/);
 assert.doesNotMatch(f.app.innerHTML,/마친 회의 보기|meeting-results/);await f.click('meeting-prepare');assert.match(f.app.innerHTML,/data-agenda-deck/);
});

test('deep problem graph keeps missing intermediate links and fills only the accepted slot',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'결정이 어렵다',effect:'시간을 줄인다'});d.stage='ready';const input=formSubmission(d),base={id:'initial',uid:'one',revision:1,content:input.answer,preparation:input.preparation,decision:{status:'accepted'},requirements:{items:formPreparationItems()}};
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[base]},before=structuredClone(opening),graph=openingGraph(opening,'problem-solving'),role=id=>graph.nodes.find(n=>n.id===id)?.span?.label||graph.nodes.find(n=>n.id===id)?.role;
 assert.ok(graph.edges.some(e=>role(e.from)==='problem'&&role(e.to)==='solution'));assert.ok(graph.edges.some(e=>role(e.from)==='solution'&&role(e.to)==='effect'));assert.deepEqual(opening,before);
 const cards=agendaCards(opening,'problem-solving'),card=cards.find(c=>c.role==='solution'&&c.fills);assert.equal(card.source,d.fields.problem);
 const next=formDraft(null,null,card);next.fields.solution='논의의 빈 부분을 보여 준다';next.stage='ready';const saved=formSubmission(next),followup={id:'followup',roundId:'next',uid:'one',revision:1,agenda:card,content:saved.answer,preparation:saved.preparation,decision:{status:'accepted'}};
 const filled=openingGraph({...opening,sharedMappings:[base,followup]},'problem-solving');assert.ok(filled.nodes.some(n=>n.id.startsWith('purpose:initial:problem')));assert.ok(!filled.nodes.some(n=>n.id==='purpose:initial'));assert.ok(!filled.nodes.some(n=>n.id===card.targetId));assert.ok(filled.edges.some(e=>e.to==='purpose:followup'&&!e.temporary));assert.ok(filled.edges.some(e=>e.from==='purpose:followup'&&e.to.includes(':effect:')));
 const deferred=openingGraph({...opening,sharedMappings:[base,{...followup,decision:{status:'deferred'}}]},'problem-solving');assert.ok(!deferred.nodes.some(n=>n.id===card.targetId));assert.ok(!deferred.edges.some(e=>e.relation==='proposes_fill'&&e.temporary));
 const alternatives=openingGraph({...opening,sharedMappings:[base,followup,{...followup,id:'alternative',proposalId:'another'}]},'problem-solving');assert.ok(alternatives.edges.some(e=>e.to==='purpose:followup'));assert.ok(alternatives.edges.some(e=>e.to==='purpose:alternative'));assert.ok(!alternatives.edges.some(e=>e.from==='purpose:followup'&&e.to==='purpose:alternative'));assert.ok(alternatives.edges.every(e=>alternatives.nodes.some(n=>n.id===e.from)&&alternatives.nodes.some(n=>n.id===e.to)));
});

test('the agenda deck is one list without filter tabs, and a queued agenda comes off with a red X',async()=>{
 const {renderAgendaDeck}=await import('../public/agenda-deck.mjs');
 const cards=[{id:'map',title:'채울 칸',recommended:true,source:'관련 자료',question:'질문',reason:'이유'},{id:'free',title:'직접 고른 안건',source:'s',question:'q',reason:'r'},{id:'held',title:'뺀 안건',recommended:true,source:'s',question:'q',reason:'r'},{id:'q',title:'담은 안건',source:'s',question:'q',reason:'r'}];
 const html=renderAgendaDeck({withRecommendations:true,cards,choices:{held:'deferred',q:'queued'},owner:true,t:x=>x,esc:String,icon:x=>`[${x}]`});
 assert.doesNotMatch(html,/agenda-filters|맵에서 찾은 안건|직접 찾기|보류 \(/);assert.match(html,/1 \/ 2/,'only cards the map asks for');assert.doesNotMatch(html,/직접 고른 안건/);assert.match(html,/<h3>채울 칸<\/h3>/);
 assert.match(html,/class="agenda-remove" data-workspace-action="agenda-defer" data-id="q"[^>]*>\[close\]<\/button>/);
 const last=renderAgendaDeck({withRecommendations:true,cards,choices:{held:'deferred',q:'queued'},index:1,owner:true,t:x=>x,esc:String,icon:()=>''});assert.match(last,/<h3>뺀 안건<\/h3>/,'agendas taken off the list return at the end of the deck');assert.doesNotMatch(renderAgendaDeck({withRecommendations:true,cards:[cards[1]],owner:true,t:x=>x,esc:String,icon:()=>''}),/<h3>직접 고른 안건<\/h3>/,'direct candidates never impersonate a recommendation');
 const noted=renderAgendaDeck({withRecommendations:true,cards,choices:{},owner:true,memos:[{content:'다음에 시간 재보기'}],t:x=>x,esc:String,icon:()=>''});assert.match(noted,/class="agenda-memos"[\s\S]*<li>다음에 시간 재보기<\/li>/,'meeting memos are listed as notes beside the deck');
});

test('history retains dropped connected nodes and complete text, and never edits the frozen meeting',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'긴 문제 '.repeat(45),importance:'반복되는 피해',effect:'예상 변화'});d.stage='ready';const input=formSubmission(d),candidate={id:'past',uid:'one',revision:1,content:input.answer,preparation:input.preparation};
 const meeting={id:'old',phase:'completed',completedAt:100,completedBy:'one',requirements:{items:formPreparationItems()},candidates:[candidate],decisions:{'purpose:past':{status:'rejected',reason:'범위가 너무 크다',by:'one'},'purpose:past:problem:0':{status:'accepted',reason:'이전 이유',by:'one'}},notes:{}},before=structuredClone(meeting),graph=historyGraph(meeting,[meeting]);
 assert.ok(graph.nodes.some(n=>n.content===d.fields.problem));assert.ok(graph.nodes.filter(n=>!n.temporary).every(n=>n.decision.status==='rejected'));assert.ok(graph.edges.some(e=>e.rejected));assert.ok(graph.edges.some(e=>e.relation==='motivated_by'),'old records retain the old relation as well as its direction');assert.ok(graph.edges.every(e=>graph.nodes.some(n=>n.id===e.from)&&graph.nodes.some(n=>n.id===e.to)));
 const html=renderHistory({history:[meeting],selected:'purpose:past:problem:0',members:[{uid:'one',name:'작성자'}],t:(x,args)=>args?x.replace('{name}',args.name||'').replace('{n}',args.n||''):x,icon:()=>'',esc:String,dateLabel:String});
 assert.ok(html.includes(d.fields.problem));assert.match(html,/범위가 너무 크다/);assert.match(html,/class="meeting-diff"/);assert.doesNotMatch(html,/data-workspace-form|meeting-review/);assert.deepEqual(meeting,before);
 assert.match(html,/role="tab" aria-selected="true" data-workspace-action="history-view" data-id="graph"/);assert.match(html,/class="history-index"[^>]*>[\s\S]*data-id="old"/,'the index shows even a single saved meeting');
 const later={...meeting,id:'new',completedAt:200,candidates:[{...candidate,agenda:{title:'보류한 판단 다시 살펴보기',targetId:'purpose:past:effect:2'}}]},two=renderHistory({history:[later,meeting],members:[],t:(x,args)=>args?x.replace('{n}',args.n||''):x,icon:()=>'',esc:String,dateLabel:String});
 const chain=two.slice(two.indexOf('history-index'),two.indexOf('</nav>'));assert.ok(chain.indexOf('data-id="new"')<chain.indexOf('data-id="old"'),'the record list shows the latest first');assert.match(chain,/aria-pressed="true" data-workspace-action="history-meeting" data-id="new"/);assert.match(chain,/<strong>보류한 판단 다시 살펴보기<\/strong>/);
 const kept={...meeting,decisions:{'purpose:past':{status:'accepted',reason:'함께 진행',by:'one'},'purpose:past:effect:2':{status:'deferred',reason:'근거 필요',by:'one'}},memos:{'memo:a':{candidateId:'past',parentId:'purpose:past:effect:2',content:'다음에 재 보기',createdBy:'one'}}};
 const minutes=renderHistory({history:[kept],view:'minutes',members:[{uid:'one',name:'작성자'}],t:(x,args)=>args?x.replace('{name}',args.name||'').replace('{n}',args.n||'').replace('{letter}',args.letter||''):x,icon:()=>'',esc:String,dateLabel:String});
 assert.doesNotMatch(minutes,/data-history-map/);assert.match(minutes,/작성자님의 A안/);assert.match(minutes,/함께 진행/);assert.match(minutes,/minutes-memo">다음에 재 보기/);assert.match(minutes,/minutes-followup/);
 const order=[...minutes.matchAll(/<li class="minutes-[a-z]+"><span>([^<]+?)\s*</g)].map(m=>m[1]);assert.deepEqual(order,['해결할 문제','해결이 필요한 이유','해결법','기대효과'],'minutes follow the link order with empty slots in place');
 const tt=(x,args)=>args?x.replace('{name}',args.name||'').replace('{n}',args.n||'').replace('{letter}',args.letter||''):x;
 const next={...kept,id:'next',completedAt:300,decisions:{'purpose:past':{status:'accepted',reason:'',by:'one'},'purpose:past:effect:2':{status:'accepted',reason:'근거 확인',by:'one'}},memos:{},edits:{'purpose:past:importance:1':{content:'바뀐 피해',by:'one'}}};
 const diff=renderHistory({history:[next,kept],members:[],t:tt,icon:()=>'',esc:String,dateLabel:String});
 assert.match(diff,/<del>반복되는 피해<\/del>[\s\S]*변경 후[\s\S]*바뀐 피해/);
 const current={nodes:[{id:'a',kind:'element',label:'기대효과',content:'예상 변화',decision:{status:'accepted'}},{id:'g',kind:'gap',temporary:true,label:'해결법'}]};
 const md=meetingMarkdown(next,[next,kept],{members:[{uid:'one',name:'작성자'}],t:tt,dateLabel:String,current});
 assert.match(md,/^# 2번째 회의 \/ 300\n/);assert.match(md,/### 작성자님의 A안 — 채택\n/);assert.match(md,/- 기대효과: 예상 변화 → 채택/);assert.match(md,/- 해결법: \(비어 있음\)/);
 assert.match(md,/## 이번 회의에서 바뀐 것\n- 기대효과: 미결정 → 채택\n- 해결이 필요한 이유 문구 수정: "반복되는 피해" → "바뀐 피해"/);
 assert.match(md,/## 현재 아이디어 맵\n- 채택 1 \/ 제외 0\n\n### 채택된 내용\n- 기대효과: 예상 변화\n\n### 비어 있는 칸\n- 해결법\n$/);
 assert.match(meetingMarkdown(kept,[kept],{members:[],t:tt,dateLabel:String}),/## 메모\n- \[기대효과\] 다음에 재 보기/);
 const timed={...next,startedAt:Date.UTC(2026,9,21,5,2),completedAt:Date.UTC(2026,9,21,6,10)},clock=v=>new Date(v).toISOString().slice(11,16);
 assert.match(meetingMarkdown(timed,[timed,kept],{members:[],t:tt,dateLabel:()=>'10월 21일',timeLabel:clock}),/\n- 시간: 10월 21일 \/ 05:02–06:10 \(68분\)\n/,'the report says when the meeting ran');
 assert.doesNotMatch(renderHistory({history:[timed,kept],members:[],t:tt,icon:()=>'',esc:String,dateLabel:()=>'10월 21일',timeLabel:clock}),/05:02–06:10/,'the record no longer shows meeting times (2026-11-28)');
 const tab=renderHistory({history:[kept],view:'markdown',members:[],t:tt,icon:()=>'',esc:String,dateLabel:String});assert.match(tab,/data-workspace-action="history-copy"/);assert.match(tab,/<textarea readonly data-history-markdown[^>]*># 1번째 회의/);
});

test('meeting edits and memos are separate from the frozen source and have a linked add affordance only for the owner',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'원문 문제',importance:'피해',effect:'변화'});d.stage='ready';const saved=formSubmission(d),candidate={id:'c',uid:'owner',content:saved.answer,revision:1,preparation:saved.preparation},id='purpose:c:problem:0';
 const meeting={id:'m',candidates:[candidate],requirements:{items:formPreparationItems()},decisions:{},notes:{},edits:{[id]:{content:'바뀐 문제',by:'owner'}},memos:{'memo:one':{candidateId:'c',parentId:id,content:'나중에 토의',createdBy:'owner'}}},before=structuredClone(meeting),graph=meetingGraph(meeting);
 assert.equal(graph.nodes.find(n=>n.id===id).originalContent,'원문 문제');assert.equal(graph.nodes.find(n=>n.id===id).content,'바뀐 문제');assert.ok(graph.edges.some(e=>e.from===id&&e.to==='memo:one'&&e.memo));assert.equal(graph.nodes.find(n=>n.id==='memo:one').decision,undefined);
 assert.ok(meetingFocus(meeting,id,true).model.nodes.some(n=>n.kind==='memo-add'));assert.ok(!meetingFocus(meeting,id,false).model.nodes.some(n=>n.kind==='memo-add'));assert.deepEqual(meeting,before);
});

test('a first click selects a node and the facilitator edits its selected text while members stay read-only',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'변화'});d.stage='ready';const saved=formSubmission(d),meeting={id:'m',phase:'active',candidates:[{id:'c',uid:'owner',content:saved.answer,revision:1,preparation:saved.preparation}],requirements:{items:formPreparationItems()},decisions:{},notes:{}},opening={schema:'purpose-v1',phase:'active',meeting,answers:[],mappings:[]},f=await projectFixture(opening);
 await f.click('project-tab','sessions');await f.click('meeting-node',undefined,'purpose:c:problem:0');assert.match(f.app.innerHTML,/meeting-memo-add/);assert.doesNotMatch(f.app.innerHTML,/data-meeting-editor/);await f.click('meeting-node',undefined,'purpose:c:problem:0');assert.match(f.app.innerHTML,/class="meeting-inline-editor" data-meeting-editor="purpose:c:problem:0"/);assert.doesNotMatch(f.app.innerHTML,/바깥을 누르면 저장돼요|더블클릭하여 수정/);
 const member=await projectFixture(opening,'member');await member.click('project-tab','sessions');await member.click('meeting-node',undefined,'purpose:c:problem:0');assert.match(member.app.innerHTML,/meeting-memo-add/,'any member runs the meeting');
});

test('node text stays read-only while saving, and a failed save retains the draft for retry',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'원문',importance:'피해',effect:'변화'});d.stage='ready';const saved=formSubmission(d),meeting={id:'m',revision:1,phase:'active',candidates:[{id:'c',uid:'owner',content:saved.answer,revision:1,preparation:saved.preparation}],requirements:{items:formPreparationItems()},decisions:{},notes:{}},opening={schema:'purpose-v1',phase:'active',meeting,answers:[],mappings:[]};let reject;
 const f=await projectFixture(opening,'owner',{call:()=>new Promise((_,r)=>reject=r)});await f.click('project-tab','sessions');
 const editor={dataset:{meetingEditor:'purpose:c:problem:0'},value:'바꾼 글',closest:()=>null};f.handlers.input({target:editor});const saving=f.handlers.focusout({target:editor});assert.equal(editor.readOnly,true);reject(new Error('network'));await saving;
 assert.equal(editor.readOnly,false);assert.match(f.app.innerHTML,/바꾼 글<\/textarea>/);assert.equal(meetingGraph(meeting).nodes.find(n=>n.id===editor.dataset.meetingEditor).content,'원문');
});

test('a follow-up history includes only its earlier connected proposal, and an accepted fill takes the gap\'s place',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.stage='ready';const input=formSubmission(d),base={id:'base',uid:'one',revision:1,content:input.answer,preparation:input.preparation};
 const old={id:'old',completedAt:100,requirements:{items:formPreparationItems()},candidates:[base,{...base,id:'unrelated'}],decisions:{'purpose:base':{status:'accepted'}},notes:{}},card={role:'solution',targetId:'gap:purpose:base:solution',fills:true},next=formDraft(null,null,card);next.fields.solution='방법';next.stage='ready';const saved=formSubmission(next),follow={id:'next',completedAt:200,requirements:{items:{solution:'required'}},candidates:[{id:'new',uid:'one',roundId:'new-round',revision:1,content:saved.answer,preparation:saved.preparation,agenda:card}],decisions:{'purpose:new':{status:'accepted'}},notes:{}};
 const before=structuredClone([follow,old]),graph=historyGraph(follow,[follow,old]);assert.ok(!graph.nodes.some(n=>n.id==='gap:purpose:base:solution'));assert.ok(graph.nodes.some(n=>n.content==='방법'&&!n.context));assert.ok(graph.nodes.some(n=>n.content==='문제'&&n.context));assert.ok(!graph.nodes.some(n=>n.candidateId==='unrelated'));const reason=graph.nodes.find(n=>n.content==='피해'),effect=graph.nodes.find(n=>n.content==='효과');assert.ok(graph.edges.some(e=>e.from===reason.id&&e.to==='purpose:new'&&!e.temporary));assert.ok(graph.edges.some(e=>e.from==='purpose:new'&&e.to===effect.id));assert.ok(!graph.edges.some(e=>e.from===reason.id&&e.to===effect.id));
 // Undecided in the meeting, the answer still waits beside the slot it proposes to fill.
 const open=historyGraph({...follow,decisions:{}},[follow,old]);assert.ok(open.nodes.some(n=>n.id==='gap:purpose:base:solution'));assert.ok(open.edges.some(e=>e.from===card.targetId&&e.to==='purpose:new'&&e.temporary));assert.deepEqual([follow,old],before);
});

test('memos are notes: they never become agenda cards, while earlier memo follow-ups still keep their connections',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.stage='ready';const input=formSubmission(d),base={id:'base',uid:'one',revision:1,content:input.answer,preparation:input.preparation};
 const memos={'memo:child':{parentId:'memo:parent',candidateId:'base',content:'상세 메모'},'memo:parent':{parentId:'gap:purpose:base:solution',candidateId:'base',content:'나중에 볼 메모'}};
 const old={id:'old',completedAt:100,requirements:{items:formPreparationItems()},candidates:[base],decisions:{'purpose:base':{status:'accepted'}},memos},initial={schema:'purpose-v1',answers:[],sharedMappings:[{...base,memos,decision:{status:'accepted'}}]};
 assert.ok(agendaCards(initial,'problem-solving').filter(c=>c.role==='memo').every(c=>c.directOnly),'memo agendas require explicit selection');
 // Follow-ups stored before this rule (agenda role memo) still render and link.
 const card={id:'memo:memo:child',role:'memo',targetId:'memo:child',title:'메모 이어서 이야기하기'};const next=formDraft(null,null,card);next.fields.memo='함께 검토한 내용';next.stage='ready';const saved=formSubmission(next),candidate={id:'new',uid:'one',roundId:'round',revision:1,content:saved.answer,preparation:saved.preparation,agenda:card},follow={id:'follow',completedAt:200,requirements:{items:{memo:'required'}},candidates:[candidate],decisions:{'purpose:new':{status:'accepted'}}};
 const opening={...initial,sharedMappings:[...initial.sharedMappings,{...candidate,decision:{status:'accepted'}}]},graph=openingGraph(opening,'problem-solving'),history=historyGraph(follow,[follow,old]);
 for(const model of [graph,history]){assert.ok(model.edges.some(e=>e.from==='memo:parent'&&e.to==='memo:child'));assert.ok(model.edges.some(e=>e.from==='memo:child'&&e.to==='purpose:new'));assert.ok(model.nodes.some(n=>n.id==='purpose:base:problem:0'));}
 assert.ok(agendaCards(opening,'problem-solving').filter(c=>c.role==='memo').every(c=>c.directOnly));
 const solutionCard={role:'solution',targetId:'gap:purpose:base:solution',fills:true},solution=formDraft(null,null,solutionCard);solution.fields.solution='해결법';solution.stage='ready';const ready=formSubmission(solution),filled=openingGraph({...opening,sharedMappings:[...opening.sharedMappings,{id:'solution',uid:'one',roundId:'solution-round',revision:1,content:ready.answer,preparation:ready.preparation,agenda:solutionCard,decision:{status:'accepted'}}]},'problem-solving');
 assert.ok(!filled.nodes.some(n=>n.id===solutionCard.targetId));assert.ok(filled.edges.some(e=>e.from==='purpose:solution'&&e.to==='memo:parent'));
});

test('an existing source can open a separate form proposal without changing its original spans',async()=>{
 const draft=firstSessionDraft({content:'원래 목표',revision:2,preparation:{schema:'purpose-v1',stage:'write',statement:'',reason:'',spans:[{label:'goal',start:0,end:5}]} }),before=structuredClone(draft),handlers={},root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null,addEventListener:(event,fn)=>listen(handlers,event,fn)};let request;
 mountFirstSession(root,draft,{t:x=>x,esc:String,icon:()=>'',offerForm:true,addAnother:options=>request=options});assert.match(root.innerHTML,/새 폼으로 다른 안 준비하기/);
 await handlers.click({target:{closest:()=>({dataset:{firstAction:'new-form'}})}});assert.deepEqual(request,{fresh:true});assert.deepEqual(draft,before);
});

test('home sorting changes order without mutating project data',async()=>{
 const projects=[{id:'a',name:'가 프로젝트',updatedAt:1,createdAt:3},{id:'b',name:'나 프로젝트',updatedAt:3,createdAt:1},{id:'c',name:'다 프로젝트',updatedAt:2,createdAt:2}],before=structuredClone(projects),f=await creationFixture(undefined,false,undefined,projects);
 const order=()=>[...f.app.innerHTML.matchAll(/class="cloud-project" href="\?workspace=([^"]+)/g)].map(m=>m[1]);assert.deepEqual(order(),['b','c','a']);
 f.handlers.change({target:{matches:()=>true,value:'name'}});assert.deepEqual(order(),['a','b','c']);f.handlers.change({target:{matches:()=>true,value:'created'}});assert.deepEqual(order(),['a','c','b']);assert.deepEqual(projects,before);
});

test('several agendas show one preparation at a time and the owner can start once any agenda is ready',async()=>{
 const agendas=[{id:'one',role:'solution',title:'첫 안건',question:'첫 질문',source:'첫 문제'},{id:'two',role:'solution',title:'둘째 안건',question:'둘째 질문',source:'둘째 문제'}],d=formDraft(null,null,agendas[0]);d.fields.solution='첫 답변';d.stage='ready';const saved=formSubmission(d),id=randomUUID(),answers=[{uid:'owner',agendaId:'one',agenda:agendas[0],content:saved.answer,revision:1,preparation:saved.preparation},{uid:'owner',proposalId:id,agendaId:'two',agenda:agendas[1],content:saved.answer,revision:1,preparation:{...saved.preparation,stage:'write'}}];
 const opening={schema:'purpose-v1',phase:'active',roundId:'a'.repeat(24),agendas,agenda:agendas[0],requirements:{items:{solution:'required'}},answers,mappings:[],preparations:answers.map(a=>({uid:a.uid,proposalId:a.proposalId,agendaId:a.agendaId,stage:a.preparation.stage,revision:1}))};
 const f=await projectFixture(opening);await f.click('project-tab','sessions');
 assert.equal((f.app.innerHTML.match(/class="agenda-form"/g)||[]).length,1);
 assert.match(f.app.innerHTML,/<h3>첫 안건<\/h3>[\s\S]*data-first-session data-proposal=""/);assert.doesNotMatch(f.app.innerHTML,/<h3>둘째 안건<\/h3>/);
 assert.match(f.app.innerHTML,/data-workspace-action="agendas-edit"/,'the ready agenda has an edit action');
 assert.match(f.app.innerHTML,/1\/2개 안건 준비 완료/);assert.doesNotMatch(f.app.innerHTML,/meeting-start" disabled/);
 await f.click('preparation-next');assert.match(f.app.innerHTML,/<h3>둘째 안건<\/h3>/);assert.doesNotMatch(f.app.innerHTML,/<h3>첫 안건<\/h3>/);assert.equal((f.app.innerHTML.match(/class="agenda-form"/g)||[]).length,1);assert.match(f.app.innerHTML,/data-workspace-action="agendas-finish"/);
 await f.click('preparation-prev');assert.match(f.app.innerHTML,/<h3>첫 안건<\/h3>/);assert.match(f.app.innerHTML,/data-workspace-action="agendas-edit"/);assert.doesNotMatch(f.app.innerHTML,/meeting-start" disabled/);
 opening.preparations[1].stage='ready';opening.answers[1].preparation.stage='ready';const ready=await projectFixture(opening);await ready.click('project-tab','sessions');assert.match(ready.app.innerHTML,/2\/2개 안건 준비 완료/);assert.doesNotMatch(ready.app.innerHTML,/meeting-start" disabled/);assert.match(ready.app.innerHTML,/data-workspace-action="agendas-edit"/);
});
test('agenda queue starts all chosen cards with one action and has no finished-meeting entry',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.stage='ready';const saved=formSubmission(d),candidate={id:'c',uid:'owner',revision:1,content:saved.answer,preparation:saved.preparation,decision:{status:'accepted'}},opening={schema:'purpose-v1',phase:'planning',answers:[],sharedMappings:[candidate],meeting:{id:'m',phase:'completed'},plan:{revision:2,choices:{}}},cards=agendaCards(opening,'problem-solving').filter(c=>!c.main&&!c.directOnly).slice(0,2);opening.plan.choices=Object.fromEntries(cards.map(c=>[c.id,'queued']));
 const f=await projectFixture(opening,'owner',{projectType:'problem-solving',call:async()=>({plan:opening.plan})});await f.click('project-tab','sessions');assert.match(f.app.innerHTML,/class="primary agenda-batch-start" data-workspace-action="agendas-meet"[^>]*>지금 모여서 회의하기/);assert.match(f.app.innerHTML,/data-workspace-action="agendas-start"[^>]*>회의 전에 각자 준비하기/);assert.doesNotMatch(f.app.innerHTML,/이 안건 준비하기|마친 회의 보기|meeting-results/);await f.click('agendas-start');const request=f.inputs.find(c=>c.action==='agendas.start');assert.deepEqual(Array.from(request.input.cardIds),cards.map(c=>c.id));
});

test('legacy deferred content is retained in the live map without creating deferred review agendas',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',effect:'효과'});d.stage='ready';const input=formSubmission(d),mapping={id:'base',uid:'owner',content:input.answer,preparation:input.preparation,decision:{status:'deferred'}},before=structuredClone(mapping),opening={schema:'purpose-v1',answers:[],sharedMappings:[mapping]};
 assert.ok(openingGraph(opening,'problem-solving').nodes.some(n=>n.content==='효과'));assert.ok(!agendaCards(opening,'problem-solving').some(c=>c.id.startsWith('review:')));assert.deepEqual(mapping,before);
});

test('the profile menu carries icons, a help submenu with real shortcuts, and a red logout below a divider',async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8'),menu=html.slice(html.indexOf('account-dropdown'),html.indexOf('</details>'));
 assert.ok(menu.indexOf('data-account-help')<menu.indexOf('data-account-divider')&&menu.indexOf('data-account-divider')<menu.indexOf('data-account-logout'),'help, then a divider, then logout');
 assert.match(menu,/data-account-settings[^>]*><svg/);assert.match(menu,/data-account-help-toggle><svg/);assert.match(menu,/class="account-logout" data-account-logout hidden><svg/);
 assert.doesNotMatch(menu,/data-workspace-action="shortcuts"|준비 중/);
 assert.match(menu,/<a href="\.\/privacy\.html"[^>]*>.*?<span data-account-text>개인정보 처리방침<\/span><\/a>/s);
 assert.match(menu,/<a href="\.\/terms\.html"[^>]*>.*?<span data-account-text>이용약관<\/span><\/a>/s);
});

test('the session definition file is consistent: unique items, known modes, and map links that name real items',async()=>{
 const {SESSION_DEFINITION:def,PREPARATION_ITEMS:purpose,FORM_ITEMS:form,AGENDA_ITEMS:agenda}=await import('../functions/project-types.mjs');
 const raw=JSON.parse(await readFile(new URL('../functions/session-definition.json',import.meta.url),'utf8'));assert.deepEqual(def,raw,'the module reads the JSON file as is');
 const modes=def.modes.map(m=>m.id);
 for(const list of [purpose,form,agenda]){const ids=list.map(i=>i.id);assert.equal(new Set(ids).size,ids.length,'item ids are unique per list');for(const item of list){assert.ok(item.label&&item.question&&item.relation,item.id);if(item.defaultMode)assert.ok(modes.includes(item.defaultMode),item.id);}}
 const {NODE_TYPES}=await import('../functions/project-types.mjs'),formIds=form.map(i=>i.id);for(const role of [...NODE_TYPES.order,...def.graph.formAlwaysShown])assert.ok(formIds.includes(role),role);
 // A NODE_TYPES node file owns its name, role and relation; the session item keeps only how it is asked.
 for(const [role,node] of Object.entries(NODE_TYPES.nodes)){const item=agenda.find(i=>i.id===role);assert.deepEqual([item.label,item.relation],[node.label,node.relation],role);for(const id of [...(node.next||[]),...(node.attachesTo||[]).filter(r=>r!=='goal')])assert.ok(NODE_TYPES.nodes[id],`${role} → ${id}`);assert.ok(node.icon&&node.colors&&node.panel.length,role);}
 assert.deepEqual(form.find(i=>i.id==='solution'),{...purpose.find(i=>i.id==='solution'),label:NODE_TYPES.nodes.solution.label,question:'한 줄로 무엇을 만드나요?'},'extends copies the purpose item, then takes the NODE_TYPES node and its own question');assert.deepEqual(agenda.slice(0,form.length),form,'include reuses the whole form list');
 for(const id of def.projectTypes.map(p=>p.id))assert.ok(['game','problem-solving'].includes(id));for(const id of [...def.agendaCards.explore.skipItems,def.agendaCards.review.defaultRole])assert.ok(agenda.some(i=>i.id===id),id);
});
test('the browser build can inline the session definition and the NODE_TYPES node files in place of their JSON imports',async()=>{
 const source=await readFile(new URL('../functions/project-types.mjs',import.meta.url),'utf8'),imports=[...source.matchAll(/^import (\w+) from '\.\/([\w/-]+\.json)' with \{type:'json'\};$/gm)].map(m=>m[2]);
 assert.ok(imports.includes('session-definition.json'));for(const role of ['problem','importance','solution','effect','evidence','empty'])assert.ok(imports.includes(`node-types/${role}.json`),role);
 assert.equal((source.match(/with \{type:'json'\}/g)||[]).length,imports.length,'every JSON import has the one shape the build inlines');
});

test('meetings allow filling but hide deletion, while historical removals still bridge gaps in records',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.stage='ready';const input=formSubmission(d),c={id:'c',uid:'one',revision:1,content:input.answer,preparation:input.preparation};
 const problem='purpose:c:problem:0',importance='purpose:c:importance:1',effect='purpose:c:effect:2',slot='gap:purpose:c:solution';
 const meeting={id:'m',phase:'active',revision:3,startedAt:1,requirements:{items:formPreparationItems()},candidates:[c],decisions:{'purpose:c':{status:'accepted',reason:'진행'}},notes:{},edits:{[slot]:{content:'카드로 다음 안건 고르기',by:'one',filled:true}},removals:{[importance]:{label:'해결이 필요한 이유',content:'피해',by:'one'}}};
 const graph=meetingGraph(meeting),filled=graph.nodes.find(n=>n.id===slot);
 assert.ok(filled&&!filled.temporary&&filled.filled&&filled.content==='카드로 다음 안건 고르기','an edit on an empty slot fills it');
 assert.ok(graph.nodes.find(n=>n.id===importance)?.temporary,'a removed middle node becomes a gap');assert.ok(graph.edges.some(e=>e.from===problem&&e.to===importance));assert.ok(graph.edges.some(e=>e.from===importance&&e.to===slot));
 const kept=meetingGraph(meeting,{keepRemoved:true}).nodes.find(n=>n.id===importance);assert.equal(kept.removed.content,'피해','records keep the removed node, marked');
 const shared={schema:'purpose-v1',answers:[],sharedMappings:[{...c,decision:{status:'accepted'},edits:meeting.edits,removals:meeting.removals,requirements:meeting.requirements}]},map=openingGraph(shared,'problem-solving');
 assert.equal(map.nodes.find(n=>n.id===slot).decision.status,'accepted','a filled slot follows the proposal decision');assert.ok(map.nodes.find(n=>n.id===importance)?.temporary);assert.ok(!agendaCards(shared,'problem-solving').some(card=>card.fills&&card.targetId===slot),'a filled slot is no longer an agenda');
 const t=(x,args)=>args?x.replace('{name}',args.name||'').replace('{n}',args.n||'').replace('{letter}',args.letter||''):x,base={members:[{uid:'one',name:'작성자'}],uid:'one',drafts:{},t,esc:String,icon:x=>x};
 assert.match(renderMeeting({...base,meeting:{...meeting,edits:{},removals:{}},owner:true,selected:slot}),/data-workspace-action="meeting-fill" data-id="gap:purpose:c:solution"/);
 assert.doesNotMatch(renderMeeting({...base,meeting,owner:true,selected:effect}),/meeting-remove/);
 // Agenda selection stays in preparation, not in the active meeting.
 assert.doesNotMatch(renderMeeting({...base,meeting,owner:true,selected:effect}),/data-workspace-action="meeting-setup"/);assert.doesNotMatch(renderMeeting({...base,meeting,owner:false,selected:effect}),/meeting-setup/);
 assert.doesNotMatch(renderMeeting({...base,meeting,owner:false,selected:effect}),/meeting-remove|meeting-fill/,'members cannot remove or fill');
 const done={...meeting,phase:'completed',completedAt:2},md=meetingMarkdown(done,[done],{members:base.members,t,dateLabel:String});
 assert.match(md,/- 해결법 빈 칸 채움: "카드로 다음 안건 고르기"/);assert.match(md,/- 해결이 필요한 이유 지움: "피해"/);
 assert.match(renderHistory({history:[done],view:'minutes',members:base.members,t,icon:()=>'',esc:String,dateLabel:String}),/minutes-removed[\s\S]*<s>피해<\/s>/);
});

test('meeting candidates stay off the live map until finish; wrap is only a preview',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의에서 다음 판단을 찾기 어렵다',importance:'같은 이야기를 반복한다',effect:'회의 준비 시간을 줄인다'});d.stage='ready';const saved=formSubmission(d),candidate={id:'c',uid:'owner',revision:1,content:saved.answer,preparation:saved.preparation};
 const problem='purpose:c:problem:0',importance='purpose:c:importance:1',slot='gap:purpose:c:solution';
 const meeting={id:'live',topology:'supporting-importance-v1',revision:4,phase:'active',question:'질문',candidates:[candidate,{...candidate,id:'dropped',uid:'other'}],requirements:{items:formPreparationItems()},decisions:{[slot]:{status:'accepted',reason:'빈칸에 채운 해결법의 판단 근거'},'purpose:c':{status:'accepted',reason:'팀 목표와 연결'},'purpose:c:effect:2':{status:'deferred',reason:'검증 필요'},'purpose:dropped':{status:'rejected',reason:'이번 방향에서 제외'}},edits:{[slot]:{content:'다음 안건 카드',filled:true},[problem]:{content:'수정한 문제'}},memos:{'memo:note':{candidateId:'c',parentId:problem,content:'학생 팀 인터뷰',createdBy:'owner'}},removals:{[importance]:{content:d.fields.importance}},notes:{}};
 const opening={schema:'purpose-v1',phase:'active',meeting,answers:[],sharedMappings:[]},before=structuredClone(opening),live=openingGraph(opening,'problem-solving','other');
 assert.equal(live.nodes.length,0);assert.deepEqual(opening,before);
 const completed={...opening,meeting:{...meeting,phase:'completed'},sharedMappings:meetingMappings(meeting)},savedMap=sharedGraph(completed,'problem-solving');
 assert.ok(savedMap.nodes.some(n=>n.id===problem&&n.content==='수정한 문제'));assert.ok(savedMap.nodes.some(n=>n.id===slot&&!n.temporary&&n.decision.status==='accepted'));
 assert.ok(savedMap.edges.some(e=>e.from===importance&&e.to===problem));assert.ok(savedMap.edges.some(e=>e.from===problem&&e.to===slot));assert.ok(!savedMap.nodes.some(n=>n.id.includes('dropped')));
 const f=await projectFixture(opening);assert.doesNotMatch(f.app.innerHTML,/data-cloud-node=/);await f.click('project-tab','sessions');await f.click('meeting-wrap');assert.match(f.app.innerHTML,/data-nodify-stage="record"/,'the wrap-up starts with the record');await f.click('meeting-wrap-step',undefined,'2');
 assert.match(f.app.innerHTML,/data-cloud-map data-wrap-map/);assert.match(f.app.innerHTML,/수정한 문제/);assert.match(f.app.innerHTML,/회의를 마치면 아래 내용/);assert.doesNotMatch(f.app.innerHTML,/data-meeting-map|data-meeting-editor/);
 const form=f.app.innerHTML.slice(f.app.innerHTML.indexOf('<form data-workspace-form="meeting-finish"'));assert.doesNotMatch(form,/data-cloud-node/);
 await f.click('meeting-wrap-cancel');assert.match(f.app.innerHTML,/data-meeting-map/);assert.deepEqual(opening,before);
 const privateOnly=openingGraph({...opening,meeting:{...meeting,phase:'completed'},answers:[{...candidate,preparation:{...candidate.preparation,stage:'write'}}]},'problem-solving','other');assert.equal(privateOnly.nodes.length,0,'unshared preparation stays private');
});

test('wrapping waits for the scheduled decision save instead of discarding the detached form',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'변화'});d.stage='ready';const saved=formSubmission(d),meeting={id:'m',revision:1,phase:'active',candidates:[{id:'c',uid:'owner',content:saved.answer,revision:1,preparation:saved.preparation}],requirements:{items:formPreparationItems()},decisions:{},notes:{}};let pending,saves=0;
 const f=await projectFixture({schema:'purpose-v1',phase:'active',meeting,answers:[],mappings:[]},'owner',{setTimeout:fn=>{pending=fn;return 1;},clearTimeout(){}});await f.click('project-tab','sessions');
 const form={dataset:{meetingId:'m',nodeId:'purpose:c'},querySelector:()=>null,querySelectorAll:()=>[],requestSubmit:()=>saves++},target={name:'status',value:'accepted',closest:()=>form,matches:()=>false};
 f.handlers.change({target});await f.click('meeting-wrap');assert.match(f.app.innerHTML,/data-meeting-map/);assert.doesNotMatch(f.app.innerHTML,/meeting-wrap-step/);assert.equal(saves,0);
 pending();assert.equal(saves,1);await f.click('meeting-wrap');assert.doesNotMatch(f.app.innerHTML,/meeting-wrap-step/,'an unsaved decision remains in the meeting');assert.match(f.app.innerHTML,/data-meeting-map/);
});

test('one missing solution yields one card for that slot, never neighbor explore cards for the same missing role',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'변화'});d.stage='ready';const input=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'c',uid:'owner',revision:1,content:input.answer,preparation:input.preparation,decision:{status:'accepted'}}]},cards=agendaCards(opening,'problem-solving');
 assert.equal(cards.filter(c=>c.role==='solution').length,1);assert.equal(cards.find(c=>c.role==='solution').targetId,'gap:purpose:c:solution');
});
test('members edit the shared map with revision checks while history and source stay frozen',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'원문 문제',importance:'피해',effect:'변화'});d.stage='ready';const saved=formSubmission(d),c={id:'c',uid:'owner',revision:1,content:saved.answer,preparation:saved.preparation},meeting={id:'finished',phase:'completed',revision:2,completedAt:1,candidates:[c],requirements:{items:formPreparationItems()},decisions:{'purpose:c':{status:'accepted'}},notes:{}},history=structuredClone(meeting),opening={schema:'purpose-v1',phase:'planning',meeting,history:[meeting],answers:[],map:{revision:3,edits:{},memos:{}},sharedMappings:[{...c,meetingId:'finished',decision:{status:'accepted'}}]},id='purpose:c:problem:0';
 const f=await projectFixture(opening,'owner',{call:async(action,input)=>{assert.equal(action,'map.edit');assert.equal(input.expectedRevision,3);assert.equal(input.expectedMeetingRevision,2);return {map:{revision:4,edits:{[id]:{content:input.text}},memos:{}}};}});
 const button={dataset:{workspaceAction:'graph-node',id}},text={};await f.handlers.click({target:{matches:()=>false,closest:selector=>selector==='[data-map-text]'?text:button}});assert.doesNotMatch(f.app.innerHTML,/data-map-editor=/,'first click selects without editing');await f.click('map-edit',undefined,id);assert.match(f.app.innerHTML,/data-map-editor="purpose:c:problem:0"/);
 const editor={dataset:{mapEditor:id},value:'맵에서 수정한 문제',closest:()=>null};f.handlers.input({target:editor});await f.handlers.focusout({target:editor});assert.match(f.app.innerHTML,/맵에서 수정한 문제/);assert.equal(c.content,saved.answer);assert.deepEqual(meeting,history);
 assert.match(f.app.innerHTML,/node-record/);assert.doesNotMatch(f.app.innerHTML,/inspector-facts[\s\S]*<dt> 출처/);
 const member=await projectFixture(opening,'member');assert.match(member.app.innerHTML,/data-map-text|map-add-memo/);
});
test('Markdown preview is off by default and is a real toggle',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'변화'});d.stage='ready';const input=formSubmission(d),meeting={id:'m',phase:'completed',completedAt:1,candidates:[{id:'c',uid:'owner',revision:1,content:input.answer,preparation:input.preparation}],requirements:{items:formPreparationItems()},decisions:{'purpose:c':{status:'accepted'}},notes:{}},f=await projectFixture({schema:'purpose-v1',phase:'planning',meeting,history:[meeting],sharedMappings:[],answers:[]});
 await f.click('project-tab','versions');await f.click('history-view',undefined,'markdown');assert.match(f.app.innerHTML,/role="switch" aria-checked="false"/);assert.doesNotMatch(f.app.innerHTML,/class="markdown-preview"/);await f.click('history-preview');assert.match(f.app.innerHTML,/class="markdown-preview"/);await f.click('history-preview');assert.doesNotMatch(f.app.innerHTML,/class="markdown-preview"/);
});

test('a failed profile save still reveals its error after removing the saving and success messages',async()=>{
 const f=await projectFixture(undefined,'owner',{call:async()=>{throw Object.assign(new Error('저장 실패'),{code:'functions/invalid-argument'});}});await f.click('settings');
 const status={textContent:'',hidden:true},form={dataset:{workspaceForm:'settings'},values:{name:'가상',email:'owner@example.test'},querySelectorAll:()=>[],querySelector:()=>status};
 await f.handlers.submit({preventDefault(){},target:{closest:()=>form}});assert.equal(status.hidden,false);assert.equal(status.textContent,'저장 실패');
});


test('one deferred solution yields one review, never missing-solution cards from neighboring nodes',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',solution:'해결법',effect:'효과'});d.stage='ready';const saved=formSubmission(d),span=saved.preparation.spans.findIndex(s=>s.label==='solution'),id=`purpose:c:solution:${span}`;
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'c',uid:'owner',revision:1,...saved,content:saved.answer,decision:{status:'accepted'},nodeDecisions:{[id]:{status:'deferred',reason:'검토'}}}]},cards=agendaCards(opening,'problem-solving');
 assert.deepEqual(cards.filter(c=>c.role==='solution').map(c=>[c.id,c.fills]),[]);
});
test('trimming global blank space preserves every relative node position and edge route',()=>{
 const positions=new Map([['a',{x:904,y:444,width:300,height:100}],['b',{x:1324,y:544,width:300,height:150}]]);const before=fixedRoute(positions.get('a'),positions.get('b'));trimGraphSpace(positions);
 assert.equal(positions.get('a').x,44);assert.equal(positions.get('a').y,44);assert.equal(positions.get('b').x-positions.get('a').x,420);assert.equal(positions.get('b').y-positions.get('a').y,100);assert.doesNotMatch(fixedRoute(positions.get('a'),positions.get('b')),/NaN/);assert.notEqual(before,fixedRoute(positions.get('a'),positions.get('b')));
});
test('the meeting exposes memo agenda selection and Jev suggestions, and an erased node asks before removal',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.stage='ready';const input=formSubmission(d),id='purpose:c:problem:0',memo='memo:'+'a'.repeat(24),meeting={id:'m',phase:'active',revision:2,candidates:[{id:'c',uid:'owner',revision:1,content:input.answer,preparation:input.preparation}],requirements:{items:formPreparationItems()},decisions:{'purpose:c':{status:'accepted'}},memos:{[memo]:{parentId:id,candidateId:'c',content:'조사할 자료',createdBy:'owner'}},notes:{}};
 const opening={schema:'purpose-v1',phase:'active',answers:[],meeting,map:{revision:0,memos:{},edits:{}}},f=await projectFixture(opening,'owner',{call:async action=>{assert.equal(action,'memos.recommend');return {suggestions:[{id:'evidence',score:.8}]};}});
 await f.click('project-tab','sessions');await f.click('meeting-node',undefined,memo);assert.match(f.app.innerHTML,/data-workspace-action="memo-plan"/);assert.match(f.app.innerHTML,/data-workspace-action="memo-pick"/);await f.click('memo-plan',undefined,memo);assert.match(f.app.innerHTML,/시스템 추천/);
 opening.sharedMappings=meetingMappings(meeting);opening.meeting={...meeting,phase:'completed'};await f.click('project-tab','ideas');await f.click('graph-node',undefined,id);await f.handlers.focusout({target:{dataset:{mapEditor:id},value:''}});assert.match(f.app.innerHTML,/data-workspace-action="map-remove-confirm"/);assert.ok(!f.calls.includes('map.remove'));await f.click('map-remove-cancel');assert.match(f.app.innerHTML,/문제/);
});
test('a memo connects by picking a canvas node, rejects its descendants and cancels without saving',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',solution:'방법',effect:'효과'});d.stage='ready';const input=formSubmission(d),problem='purpose:c:problem:0',solution='purpose:c:solution:2',memo='memo:one',child='memo:child';
 const opening={schema:'purpose-v1',phase:'active',answers:[],sharedMappings:[{id:'c',uid:'owner',revision:1,content:input.answer,preparation:input.preparation,decision:{status:'accepted'}}],map:{revision:7,memos:{[memo]:{parentId:problem,content:'메모',createdBy:'owner'},[child]:{parentId:memo,content:'하위 메모',createdBy:'owner'}}}};
 const sent=[],f=await projectFixture(opening,'member',{call:async(action,input)=>{sent.push(JSON.parse(JSON.stringify({action,input})));opening.map={...opening.map,revision:8,memos:{...opening.map.memos,[memo]:{...opening.map.memos[memo],parentId:input.parentId}}};return {map:opening.map};}});
 await f.click('project-tab','ideas');await f.click('graph-node',undefined,memo);await f.click('memo-pick',undefined,memo);
 assert.match(f.app.innerHTML,/canvas-pick-notice[\s\S]*맵에서 연결할 노드를 눌러 주세요/);assert.doesNotMatch(f.app.innerHTML,/node-picker|연결 저장|data-map-editor/);
 assert.match(f.app.innerHTML,new RegExp(`add-target[^>]*data-cloud-node="${solution}"[^>]*data-workspace-action="memo-link-target"`));
 await f.click('memo-link-target',undefined,memo);await f.click('memo-link-target',undefined,child);assert.equal(sent.length,0,'a memo cannot be its own ancestor');
 await f.click('memo-link-cancel');assert.doesNotMatch(f.app.innerHTML,/canvas-pick-notice/);assert.equal(sent.length,0);
 await f.click('memo-pick',undefined,memo);await f.click('memo-link-target',undefined,solution);
 assert.deepEqual(sent,[{action:'map.memo',input:{projectId:'project',expectedRevision:7,expectedMeetingRevision:0,memoId:memo,parentId:solution}}]);assert.doesNotMatch(f.app.innerHTML,/canvas-pick-notice/);
 assert.match(f.app.innerHTML,new RegExp(`graph-neighbor" data-id="${solution}"`));
 await f.click('memo-pick',undefined,memo);await f.click('project-tab','sessions');await f.click('project-tab','ideas');assert.doesNotMatch(f.app.innerHTML,/memo-link-target|canvas-pick-notice/);
});
test('meeting memo picking uses the meeting revision and keeps the memo selected after saving',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',solution:'방법',effect:'효과'});d.stage='ready';const input=formSubmission(d),problem='purpose:c:problem:0',solution='purpose:c:solution:2',memo='memo:one';
 const meeting={id:'m',phase:'active',revision:3,question:'질문',candidates:[{id:'c',uid:'owner',revision:1,content:input.answer,preparation:input.preparation}],requirements:{items:formPreparationItems()},decisions:{},notes:{},memos:{[memo]:{parentId:problem,candidateId:'c',content:'다음에 확인할 것',createdBy:'owner'}}};
 const sent=[],opening={schema:'purpose-v1',phase:'active',roundId:'round',answers:[],meeting},f=await projectFixture(opening,'owner',{call:async(action,input)=>{sent.push(JSON.parse(JSON.stringify({action,input})));opening.meeting={...meeting,revision:4,memos:{[memo]:{...meeting.memos[memo],parentId:input.parentId}}};return {meeting:opening.meeting};}});
 await f.click('project-tab','sessions');assert.doesNotMatch(f.app.innerHTML,/내 준비 고치기|내 준비 수정하기|준비를 수정하면 회의/);
 await f.click('meeting-node',undefined,memo);await f.click('memo-pick',undefined,memo);assert.doesNotMatch(f.app.innerHTML,/data-cloud-node="memo-add"/);assert.match(f.app.innerHTML,/memo-link-target/);
 await f.handlers.keydown({key:'Escape',target:{},preventDefault(){}});assert.doesNotMatch(f.app.innerHTML,/canvas-pick-notice/);assert.equal(sent.length,0);
 await f.click('memo-pick',undefined,memo);await f.click('memo-link-target',undefined,solution);
 assert.deepEqual(sent,[{action:'meetings.memo',input:{projectId:'project',roundId:'round',meetingId:'m',expectedRevision:3,memoId:memo,parentId:solution,content:'다음에 확인할 것'}}]);assert.doesNotMatch(f.app.innerHTML,/memo-link-target|canvas-pick-notice/);assert.match(f.app.innerHTML,new RegExp(`data-cloud-node="${memo}"[^>]*aria-pressed="true"`));
});
test('Markdown preview replaces the textarea and long record headers number unique questions compactly',()=>{
 const meeting={id:'m',candidates:[],decisions:{},question:['질문1','질문2','질문1','질문3','질문4'].join('\n\n')},header=recordQuestions(meeting,x=>x,String);
 assert.equal((header.match(/<li>/g)||[]).length,4);assert.match(header,/<ol start="4">/);assert.match(header,/나머지 안건 보기/);const html=renderHistory({history:[{...meeting,completedAt:1}],view:'markdown',preview:true,members:[],t:x=>x,esc:String,icon:()=>'',dateLabel:String});assert.match(html,/data-history-markdown[^>]* hidden /);assert.match(html,/class="markdown-preview"/);
 const two={candidates:[{agenda:{id:'a',title:'해결법',question:'방법은?',source:'같은 얘기를 반복한다'}},{agenda:{id:'b',title:'해결법',question:'방법은?',source:'지난 결정을 다시 묻는다'}}]},agendas=recordQuestions(two,x=>x,String);
 assert.match(agendas,/<strong>해결법<\/strong><small class="record-question-source">같은 얘기를 반복한다<\/small>[\s\S]*<small class="record-question-source">지난 결정을 다시 묻는다<\/small>/,'same-titled agendas are told apart by their source');
});
test('copy buttons keep their label and briefly switch the icon and color after a successful write',async()=>{
 const copied=[],classes=new Set(),symbol={innerHTML:'copy'};let reset;const f=await projectFixture(undefined,'owner',{navigator:{clipboard:{writeText:async text=>copied.push(text)}},setTimeout:fn=>{reset=fn;return 1;},clearTimeout(){}});
 const button={dataset:{workspaceAction:'copy-code',value:'invite-code'},querySelector:()=>symbol,classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)},textContent:'복사'};await f.handlers.click({target:{closest:()=>button}});
 assert.deepEqual(copied,['invite-code']);assert.equal(button.textContent,'복사');assert.ok(classes.has('is-copied'));reset();assert.ok(!classes.has('is-copied'));
});

test('sub-sessions are chosen by the shape of the hole and read their neighbors into the question',()=>{
 const mk=fields=>{const d=formDraft();Object.assign(d.fields,fields);d.stage='ready';const s=formSubmission(d);return {schema:'purpose-v1',answers:[],sharedMappings:[{id:'a',uid:'u',revision:1,content:s.answer,preparation:s.preparation,requirements:{items:{...formPreparationItems(),importance:'optional',effect:'optional'}},decision:{status:'accepted'}}]};};
 const asked=fields=>agendaCards(mk(fields),'problem-solving').filter(c=>c.recommended&&c.fills),fill=c=>c.question.replace(/\{(\w+)\}/g,(_,k)=>c.questionValues[k]);
 const pair=asked({problem:'안건을 정하기 어렵다',importance:'같은 얘기를 반복한다'});assert.equal(pair.length,1,'solution and effect are one sub-session, not two cards');
 assert.equal(pair[0].subSession,'bridge-forward');assert.deepEqual(pair[0].roles,['solution','effect']);assert.deepEqual(pair[0].targetIds,['gap:purpose:a:solution','gap:purpose:a:effect']);assert.deepEqual(pair[0].modes,{solution:'required',effect:'optional'});assert.match(fill(pair[0]),/‘안건을 정하기 어렵다’라는 문제/);
 const effect=asked({problem:'P',importance:'반복',solution:'카드로 고른다'});assert.equal(effect[0].subSession,'effect-check');assert.equal(effect[0].id,'gap:gap:purpose:a:effect','single-slot shapes keep their card id');assert.match(fill(effect[0]),/‘카드로 고른다’라는 방법으로 ‘P’라는 문제/);
 assert.equal(asked({problem:'P',importance:'반복',effect:'시간 절약'})[0].subSession,'bridge');assert.equal(asked({problem:'문제',solution:'S',effect:'E'})[0].subSession,'need-check');
 const deferred=mk({problem:'P',importance:'I',solution:'S',effect:'E'});deferred.sharedMappings[0].nodeDecisions={'purpose:a:effect:2':{status:'deferred',reason:'수치 없음'}};
 const revisit=agendaCards(deferred,'problem-solving').filter(c=>c.recommended&&c.fills);assert.equal(revisit.length,0);
});

test('a pair answer fills both slots as one path; leaving the effect empty hands over to the effect check',()=>{
 const base=(()=>{const d=formDraft();Object.assign(d.fields,{problem:'P',importance:'반복'});d.stage='ready';const s=formSubmission(d);return {id:'a',uid:'u',revision:1,content:s.answer,preparation:s.preparation,requirements:{items:{...formPreparationItems(),effect:'optional'}},decision:{status:'accepted'}};})();
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[base]},card=agendaCards(opening,'problem-solving').find(c=>c.subSession==='bridge-forward');
 const draft=formDraft(null,null,card);assert.deepEqual(Object.keys(draft.fields),['solution','effect']);draft.fields.effect='시간을 줄인다';draft.fields.solution='카드로 고른다';draft.stage='ready';
 const sub=formSubmission(draft);assert.deepEqual(sub.preparation.spans.map(s=>s.label),['solution','effect'],'slots are written in chain order');
 const half=formDraft(null,null,card);half.fields.solution='카드로 고른다';half.stage='ready';const halfSub=formSubmission(half);
 assert.deepEqual(missingPreparation(halfSub.preparation,halfSub.answer,{items:card.modes}),[],'the effect is recommended, not required');
 const answered=(s,decision,id)=>({...opening,sharedMappings:[base,{id,uid:'u',roundId:'r',revision:1,content:s.answer,preparation:s.preparation,agenda:card,decision}]});
 const pending=openingGraph(answered(sub,{status:'deferred'},'f'),'problem-solving');assert.ok(pending.edges.some(e=>e.from==='purpose:f'&&e.to==='purpose:f:effect:1'),'the pair stays one path before it is accepted');
 const done=openingGraph(answered(sub,{status:'accepted'},'f'),'problem-solving');
 assert.ok(!done.nodes.some(n=>n.temporary&&['solution','effect'].includes(n.role)),'both slots are filled');assert.ok(done.edges.some(e=>e.from==='purpose:a:problem:0'&&e.to==='purpose:f'));assert.ok(done.edges.some(e=>e.from==='purpose:f'&&e.to==='purpose:f:effect:1'));
 const next=agendaCards(answered(halfSub,{status:'accepted'},'h'),'problem-solving').filter(c=>c.recommended);assert.equal(next[0].subSession,'effect-check');assert.match(next[0].questionValues.solution,/카드로 고른다/);
});

test('the meeting only offers whole-proposal judgment instead of moving a single node',()=>{
 const card={id:'sub:bridge-forward:x',subSession:'bridge-forward',role:'solution',roles:['solution','effect'],targetIds:['gap:x:solution','gap:x:effect'],targetId:'gap:x:solution',fills:true,modes:{solution:'required',effect:'optional'}};
 const d=formDraft(null,null,card);d.fields.solution='엉뚱한 답';d.stage='ready';const s=formSubmission(d),c={id:'c',uid:'one',revision:1,content:s.answer,preparation:s.preparation,agenda:card};
 const meeting={id:'m',phase:'active',revision:1,requirements:{items:{}},candidates:[c],decisions:{},notes:{}},base={members:[],uid:'one',drafts:{},t:x=>x,esc:String,icon:x=>x};
 assert.doesNotMatch(renderMeeting({...base,meeting,owner:true,selected:'purpose:c'}),/data-workspace-action="meeting-misplaced"/);assert.doesNotMatch(renderMeeting({...base,meeting,owner:false,selected:'purpose:c'}),/meeting-misplaced/);
 const moved={...meeting,decisions:{'purpose:c':{status:'rejected',reason:'자리에 맞지 않음',misplaced:true}}};assert.match(renderMeeting({...base,meeting:moved,owner:true,selected:'purpose:c'}),/value="rejected" checked/);
});

test('removing a node that is linked to anything leaves an empty slot; an unlinked memo disappears',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'P',importance:'I',solution:'S',effect:'E'});d.stage='ready';const s=formSubmission(d);
 const meeting={id:'m',phase:'active',revision:1,requirements:{items:formPreparationItems()},candidates:[{id:'c',uid:'u',revision:1,content:s.answer,preparation:s.preparation}],decisions:{},notes:{},memos:{'memo:x':{parentId:null,candidateId:'c',content:'메모'}}};
 const end=meeting.candidates[0].preparation.spans.find(span=>span.label==='effect'),effect=`purpose:c:effect:${meeting.candidates[0].preparation.spans.indexOf(end)}`;
 const graph=meetingGraph({...meeting,removals:{[effect]:{label:'기대효과',content:'E'},'memo:x':{label:'메모',content:'메모'}}});
 const slot=graph.nodes.find(n=>n.id===effect);assert.ok(slot?.temporary&&slot.deleted,'the end of the chain stays as an empty slot');assert.ok(graph.edges.some(e=>e.to===effect),'still linked from its parent');
 assert.ok(!graph.nodes.some(n=>n.id==='memo:x'),'an unlinked memo is removed');
});
test('adding a node follows the chain: link writes the roles between, append leaves the next slot for an agenda, a sibling copies links',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d),base={id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}},opening={schema:'purpose-v1',answers:[],sharedMappings:[base]};
 const graph=openingGraph(opening,'problem-solving'),at=text=>graph.nodes.find(n=>n.content===text).id,[problem,reason,effect]=['회의가 길다','같은 얘기를 반복한다','결정이 빨라진다'].map(at);
 assert.deepEqual(linkPlan(graph,problem,effect).roles,['solution']);assert.deepEqual(linkPlan(graph,effect,problem).roles,['solution'],'either direction, earliest role first');assert.equal(linkPlan(graph,problem,reason),null,'adjacent roles have nothing to write between');assert.equal(linkPlan(graph,reason,'gap:purpose:b:solution'),null);
 const link=additionPlan(graph,{mode:'link',from:problem,target:effect}),prompt=draftPrompt(graph,link,0);assert.deepEqual(link.drafts,[{role:'solution',gapId:'gap:purpose:b:solution',from:[problem],to:[effect]}],'the empty 해법 slot on the way is filled, not doubled');assert.equal(link.links,undefined);assert.match(prompt.text,/\{problem\}.*\{effect\}/);assert.deepEqual(prompt.values,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',effect:'결정이 빨라진다'});
 assert.deepEqual(additionPlan(graph,{mode:'append',from:problem,role:'solution'}),{drafts:[{role:'solution',from:[problem],to:[]}],gap:{role:'effect',from:['draft:0'],to:[]}});assert.equal(additionPlan(graph,{mode:'append',from:problem,role:'effect'}),null);assert.deepEqual(nextRoles('problem'),['solution','effect']);
 assert.deepEqual(additionPlan(graph,{mode:'sibling',from:effect}).drafts,[{role:'effect',from:['gap:purpose:b:solution'],to:[]}]);
 // Saved additions draw as nodes with their links; the empty slot after an appended solution becomes an effect-check agenda.
 const saved=openingGraph({...opening,map:{nodes:{'added:a':{role:'solution',content:'카드로 고른다',from:[problem],to:[effect],by:'owner'},'added:b':{role:'solution',content:'기록을 남긴다',from:[problem],to:[],by:'owner'},'added:c':{role:'effect',gap:true,from:['added:b'],to:[],by:'owner'},'added:d':{role:'effect',content:'끊긴 연결',from:['missing'],to:[],by:'owner'}}}},'problem-solving');
 assert.ok(saved.edges.some(e=>e.from===problem&&e.to==='added:a'&&!e.temporary));assert.ok(saved.edges.some(e=>e.from==='added:a'&&e.to===effect));assert.ok(saved.nodes.find(n=>n.id==='added:c').temporary);assert.ok(!saved.edges.some(e=>e.from==='missing'));
 const card=agendaCards({...opening,map:{nodes:{'added:b':{role:'solution',content:'기록을 남긴다',from:[problem],to:[],by:'owner'},'added:c':{role:'effect',gap:true,from:['added:b'],to:[],by:'owner'}}}},'problem-solving').find(c=>c.targetId==='added:c');assert.equal(card?.subSession,'effect-check');
});
test('the node add button picks a node to link, shows the drafts between it half-transparent, and saves through map.add',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:4,edits:{},memos:{},removals:{},nodes:{}}};
 const graph=openingGraph(opening,'problem-solving'),[reason,effect]=['회의가 길다','결정이 빨라진다'].map(text=>graph.nodes.find(n=>n.content===text).id);let sent;
 const f=await projectFixture(opening,'owner',{call:async(action,input)=>{sent={action,input};return {map:{...opening.map,revision:5,edits:{'gap:purpose:b:solution':{content:input.texts[0]}}},nodeIds:['gap:purpose:b:solution']};}});
 await f.click('project-tab','ideas');await f.click('graph-node',undefined,reason);assert.match(f.app.innerHTML,/data-workspace-action="node-add"/);assert.match(f.app.innerHTML,/data-workspace-action="node-add-menu"[^>]*aria-expanded="false"/);
 await f.click('node-add-menu');assert.match(f.app.innerHTML,/data-workspace-action="node-add-sibling"/);
 await f.click('node-add',undefined,reason);assert.match(f.app.innerHTML,/다른 노드와 잇기/);assert.match(f.app.innerHTML,new RegExp(`add-target[^"]*" data-cloud-node="${effect}"`));assert.doesNotMatch(f.app.innerHTML,/data-add-draft/);
 await f.click('graph-node',undefined,effect);assert.match(f.app.innerHTML,/class="cloud-map-node draft role-solution"[^>]*data-cloud-node="gap:purpose:b:solution"/,'the existing empty slot becomes the draft');assert.equal((f.app.innerHTML.match(/role-solution/g)||[]).length,1,'no second 해법 next to the slot');assert.match(f.app.innerHTML,/‘회의가 길다’라는 문제를 해결해 ‘결정이 빨라진다’라는 변화/);assert.match(f.app.innerHTML,/data-workspace-action="node-add-save" disabled/);
 f.handlers.input({target:{dataset:{addDraft:'0'},value:'카드로 고른다'}});await f.click('node-add-save');
 assert.deepEqual(JSON.parse(JSON.stringify(sent)),{action:'map.add',input:{projectId:'project',expectedRevision:4,expectedMeetingRevision:0,mode:'link',nodeId:reason,targetId:effect,texts:['카드로 고른다']}});assert.doesNotMatch(f.app.innerHTML,/data-add-draft/);assert.match(f.app.innerHTML,/data-cloud-node="gap:purpose:b:solution"[^>]*aria-pressed="true"/);assert.match(f.app.innerHTML,/카드로 고른다/);
 // Appending attaches the next role and previews the empty slot after it; cancelling leaves nothing behind.
 await f.click('node-add',undefined,reason);await f.handlers.click({preventDefault(){},target:{closest:selector=>selector==='[data-map-text]'?null:{dataset:{workspaceAction:'node-add-append',role:'solution'}}}});assert.match(f.app.innerHTML,/draft role-effect gap-preview/);await f.click('node-add-cancel');assert.doesNotMatch(f.app.innerHTML,/class="cloud-map-node draft/);
});
test('a node new to an arranged map never lands on top of a card that kept its place',()=>{
 const model={nodes:['a','b','c'].map(id=>({id})),edges:[{from:'a',to:'b'},{from:'a',to:'c'}]},first=layoutOpeningGraph({nodes:model.nodes.slice(0,2),edges:model.edges.slice(0,1)});
 const kept=Object.fromEntries([...first.positions].map(([id,p])=>[id,{x:p.x,y:p.y}])),layout=layoutOpeningGraph(model,kept),[b,c]=['b','c'].map(id=>layout.positions.get(id));
 assert.ok(c.y>=b.y+b.height||c.x>=b.x+b.width||b.x>=c.x+c.width,'the new card is moved clear of the kept one');
});
test('links change without touching nodes: any two kinds link (untyped pairs as 관련), moved ends avoid loops, and removed links stay removed',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',solution:'카드로 고른다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{nodes:{'added:x':{role:'solution',content:'기록을 남긴다',from:[],to:[],by:'owner'}}}};
 const graph=openingGraph(opening,'problem-solving'),at=text=>graph.nodes.find(n=>n.content===text).id,[problem,reason,solution,effect]=['회의가 길다','같은 얘기를 반복한다','카드로 고른다','결정이 빨라진다'].map(at);
 assert.ok(linkable('problem','solution'));assert.ok(linkable('evidence','problem'));assert.ok(!linkable('importance','effect'));
 assert.deepEqual(additionPlan(graph,{mode:'link',from:problem,target:'added:x'}),{drafts:[],link:{from:problem,to:'added:x'}},'the earlier role starts the link');assert.equal(linkPlan(graph,problem,solution),null,'an existing link is not added twice');
 assert.ok(retargetable(graph,{from:problem,to:solution},'from','added:x'));assert.ok(retargetable(graph,{from:problem,to:solution},'from',effect),'any kind may take the end (2026-11-16)');assert.ok(!retargetable(graph,{from:problem,to:solution},'from',solution),'not onto its own end');
 assert.deepEqual(linkPlan(graph,reason,effect),{start:graph.nodes.find(n=>n.id===reason),end:graph.nodes.find(n=>n.id===effect),roles:[]},'an untyped pair links directly');
 assert.equal(openingGraph({...opening,map:{...opening.map,links:{r:{from:reason,to:effect,state:'added',at:1}}}},'problem-solving').edges.find(e=>e.from===reason&&e.to===effect).relation,'related');assert.ok(!retargetable(graph,{from:problem,to:solution},'to',problem));
 const moved=openingGraph({...opening,map:{...opening.map,links:{a:{from:problem,to:solution,state:'removed',at:1},b:{from:problem,to:'added:x',state:'added',at:2},c:{from:solution,to:effect,state:'removed',at:3}}}},'problem-solving');
 assert.ok(!moved.edges.some(e=>e.from===problem&&e.to===solution));assert.ok(moved.edges.some(e=>e.from===problem&&e.to==='added:x'));assert.ok(!moved.edges.some(e=>e.from===solution&&e.to===effect));
 assert.deepEqual(moved.nodes.map(n=>n.id).sort(),graph.nodes.map(n=>n.id).sort(),'no node is added or removed');
});
test('an agenda answer attaches where preparation or the meeting points it instead of filling its slot',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d),base={id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}},opening={schema:'purpose-v1',answers:[],sharedMappings:[base]};
 const graph=openingGraph(opening,'problem-solving'),card=agendaCards(opening,'problem-solving').find(c=>c.subSession==='bridge'),reason=graph.nodes.find(n=>n.content==='회의가 길다').id;
 assert.deepEqual(suggestedLinks(graph,card),[reason]);assert.deepEqual(linkOptions(graph,'solution').map(n=>n.id),graph.nodes.filter(n=>!n.temporary&&n.content).map(n=>n.id),'any node with content (2026-11-16)');
 const answer=formDraft(null,null,card);answer.fields.solution='카드로 고른다';answer.stage='ready';answer.links=[reason];const input=formSubmission(answer);assert.deepEqual(input.preparation.links,[reason]);
 const pointed=openingGraph({...opening,sharedMappings:[base,{id:'n',uid:'owner',roundId:'r',revision:1,content:input.answer,preparation:input.preparation,agenda:card,decision:{status:'accepted'}}]},'problem-solving');
 assert.ok(pointed.nodes.some(n=>n.id===card.targetId),'the slot stays empty when the answer is pointed elsewhere');assert.ok(pointed.edges.some(e=>e.from===reason&&e.to==='purpose:n'));
 const meeting={id:'m',candidates:[{id:'n',uid:'owner',revision:1,content:input.answer,preparation:{...input.preparation,links:undefined},agenda:card}],decisions:{},requirements:{items:{solution:'required'}},links:{n:['memo:x']}};
 assert.deepEqual(meetingMappings(meeting)[0].links,['memo:x']);assert.ok(meetingGraph(meeting).nodes.find(n=>n.id==='purpose:n').customLinks);
});
test('after 준비 마치기 the answer reads as nodes, and the node it links to is changed by clicking nodes',async()=>{
 const card={id:'gap:x',role:'solution',targetId:'gap:x',fills:true,modes:{solution:'required'}},d=formDraft(null,null,card),handlers={},calls=[],previews=[];
 const root={innerHTML:'',querySelectorAll:()=>[],querySelector:selector=>selector==='[data-preparation-preview]'?{}:{focus(){}},addEventListener:(event,fn)=>listen(handlers,event,fn)};
 mountPreparationForm(root,d,{t:x=>x,icon:()=>'',esc:String,agenda:card,links:{suggested:[{id:'a',label:'해결이 필요한 이유',content:'반복한다'}],options:[{id:'a',label:'해결이 필요한 이유',content:'반복한다'},{id:'b',label:'해결이 필요한 이유',content:'길어진다'}]},preview:(el,input,choice)=>previews.push({links:input.preparation.links,...choice}),save:async input=>{calls.push(input);return {answer:{revision:calls.length}};}});
 assert.doesNotMatch(root.innerHTML,/이어질 노드|이 결정이 해당 노드와/,'nothing about links while writing');assert.equal(previews.length,0);
 d.fields.solution='카드로 고른다';await handlers.submit({preventDefault(){},target:{matches:()=>true}});
 assert.match(root.innerHTML,/맵에 이렇게 들어가요[\s\S]*이 결정이 해당 노드와 연결되는 것이 맞나요\?/);assert.doesNotMatch(root.innerHTML,/<textarea/);assert.deepEqual(previews.at(-1),{links:undefined,choosing:false,chosen:['a']});
 const click=target=>handlers.click({target:{closest:selector=>selector==='[data-preview-pick]'?(target.pick?{dataset:{previewPick:target.pick}}:null):target.action?{dataset:{preparationAction:target.action}}:null}});
 await click({action:'links-edit'});assert.deepEqual(previews.at(-1),{links:undefined,choosing:true,chosen:['a']},'choosing the suggestion previews as no override');
 await click({pick:'b'});assert.deepEqual(previews.at(-1).chosen,['a','b']);assert.deepEqual(previews.at(-1).links,['a','b'],'the preview follows the choice being made');await click({pick:'a'});await click({action:'links-save'});assert.deepEqual(calls.at(-1).preparation.links,['b']);
 await click({action:'links-edit'});await click({pick:'b'});await click({pick:'a'});await click({action:'links-save'});assert.equal(calls.at(-1).preparation.links,undefined,'going back to the suggestion clears the override');
});
test('the node panel lists links to cut or move, and a moved link saves through map.link',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',solution:'카드로 고른다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:2,edits:{},memos:{},removals:{},nodes:{'added:x':{role:'solution',content:'기록을 남긴다',from:[],to:[],by:'owner'}},links:{},log:[]}};
 const graph=openingGraph(opening,'problem-solving'),[reason,solution]=['회의가 길다','카드로 고른다'].map(text=>graph.nodes.find(n=>n.content===text).id),sent=[];
 const f=await projectFixture(opening,'owner',{call:async(action,input)=>{sent.push(JSON.parse(JSON.stringify({action,input})));return {map:{...opening.map,revision:3}};}});
 await f.click('project-tab','ideas');await f.click('graph-node',undefined,reason);assert.match(f.app.innerHTML,/class="node-links/);assert.match(f.app.innerHTML,new RegExp(`data-workspace-action="link-remove" data-id="${reason}&gt;${solution}"|data-workspace-action="link-remove" data-id="${reason}>${solution}"`));
 await f.click('link-remove',undefined,`${reason}>${solution}`);assert.deepEqual(sent.at(-1),{action:'map.link',input:{projectId:'project',expectedRevision:2,expectedMeetingRevision:0,op:'remove',from:reason,to:solution}});
 await f.click('link-retarget','from',`${reason}>${solution}`);assert.match(f.app.innerHTML,/연결 대상 바꾸기/);assert.match(f.app.innerHTML,/add-target[^"]*" data-cloud-node="added:x"/);
 await f.click('graph-node',undefined,'added:x');assert.deepEqual(sent.at(-1).input,{projectId:'project',expectedRevision:3,expectedMeetingRevision:0,op:'retarget',from:reason,to:solution,newId:'added:x'});
});
test('a click that lands after an editor blur re-rendered the panel is replayed on the new button',async()=>{
 const f=await projectFixture(null);let replayed=0;const twin={dataset:{workspaceAction:'node-add',id:'n'},click(){replayed++;}};f.app.querySelectorAll=()=>[twin];
 f.handlers.pointerdown({target:{closest:selector=>selector==='[data-workspace-action]'?{isConnected:false,dataset:{workspaceAction:'node-add',id:'n'}}:null}});f.handlers.pointerup({});await new Promise(r=>setTimeout(r,10));assert.equal(replayed,1);
 f.handlers.pointerdown({target:{closest:selector=>selector==='[data-workspace-action]'?{isConnected:true,dataset:{workspaceAction:'node-add',id:'n'}}:null}});f.handlers.pointerup({});await new Promise(r=>setTimeout(r,10));assert.equal(replayed,1,'a button still on the page gets its own click');
 const clicked=[],wrong={dataset:{workspaceAction:'material-add',id:'n',kind:'link'},click:()=>clicked.push('link')},right={dataset:{workspaceAction:'material-add',id:'n',kind:'quote'},click:()=>clicked.push('quote')};f.app.querySelectorAll=()=>[wrong,right];
 f.handlers.pointerdown({target:{closest:selector=>selector==='[data-workspace-action]'?{isConnected:false,dataset:right.dataset}:null}});f.handlers.pointerup({});await new Promise(r=>setTimeout(r,10));assert.deepEqual(clicked,['quote'],'a replay keeps the requested material kind');

});
test('the map change log reads who changed what, newest first',()=>{
 const log=[{id:'1',at:1,by:'a',type:'node.add',after:[{id:'added:x',label:'solution',content:'카드로 고른다'}]},{id:'2',at:2,by:'b',type:'link.retarget',before:{from:{label:'해결이 필요한 이유',content:'반복'},to:{label:'해결법',content:'카드'}},after:{from:{label:'해결이 필요한 이유',content:'반복'},to:{label:'해결법',content:'기록'}}}];
 const html=renderHistory({history:[],mapLog:log,members:[{uid:'a',name:'김기획'},{uid:'b',name:'이정민'}],t:(x,v)=>v?x.replace(/\{(\w+)\}/g,(_,k)=>v[k]):x,esc:String,icon:()=>'',dateLabel:String});
 assert.match(html,/맵 변경 기록/);assert.match(html,/해결이 필요한 이유를 다른 해결법에 이었어요[\s\S]*‘카드’[\s\S]*‘기록’[\s\S]*이정민[\s\S]*해결법을 새로 적었어요[\s\S]*‘카드로 고른다’[\s\S]*김기획/,'particles follow the last syllable');
});
test('map changes sit in the record timeline where they happened, with timeline and Markdown tabs',()=>{
 const t=(x,v)=>v?x.replace(/\{(\w+)\}/g,(_,k)=>v[k]):x,base={members:[{uid:'a',name:'김기획'}],t,esc:String,icon:()=>'',dateLabel:at=>'d'+at,timeLabel:at=>'h'+at};
 const meeting=(id,at)=>({id,completedAt:at,startedAt:at-1,question:'질문',candidates:[],decisions:{}}),history=[meeting('m2',30),meeting('m1',10)];
 const log=[{id:'1',at:5,by:'a',type:'node.edit',before:{label:'해결법',content:'카드'},after:{content:'투표'}},{id:'2',at:20,by:'a',type:'node.remove',before:{label:'기대효과',content:'빨라짐'}},{id:'3',at:25,by:'a',type:'node.edit',before:{label:'해결법',content:'투표'},after:{content:'앱'}}];
 const html=renderHistory({...base,history,mapLog:log,meetingId:'m2'}),order=[...html.matchAll(/data-id="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(order.slice(0,4),['m2','map-log:1','m1','map-log:0'],'the record list interleaves meetings and changes from newest to oldest');
 const between=renderHistory({...base,history,mapLog:log,meetingId:'map-log:1'});
 assert.match(between,/aria-selected="true"[^>]*data-id="timeline"/);assert.match(between,/2건/);assert.doesNotMatch(between,/‘카드’/,'each group shows only its own changes');
 const md=renderHistory({...base,history,mapLog:log,meetingId:'map-log:1',view:'markdown'}),text=md.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1];
 assert.match(text,/^# 맵 변경 기록 \/ d20/);assert.match(text,/- 기간: d20 h20 – d25 h25/);assert.match(text,/- d20 h20 김기획: 기대효과를 맵에서 뺐어요 — ‘빨라짐’\n- d25 h25 김기획: 해결법을 고쳐 썼어요 — ‘투표’ → ‘앱’/);
 assert.match(renderHistory({...base,history:[],mapLog:[{id:'r',at:1,by:'a',type:'node.rebuttal',op:'raise',nodeId:'n1',question:'정말인가요?'},{id:'e',at:2,by:'a',type:'node.edit',before:{label:'해결법',content:'모아서 진행시켜요'},after:{content:'모아서 진행'}}],nodes:[{id:'n1',label:'문제',content:'## 시간\n\n> 많이 쓴다'}]}),/해결법을 다듬었어요[\s\S]*문제에 재논의 질문을 올렸어요[\s\S]*‘시간’ \/ “정말인가요\?”/,'rebuttals read as sentences and small edits as touch-ups');
});
test('node icons come from NODE_TYPES, in records as on the map',()=>{
 assert.equal(nodeIcon({kind:'element',role:'effect'}),NODE_TYPES.nodes.effect.icon);assert.equal(nodeIcon({kind:'gap',role:'effect',temporary:true}),NODE_TYPES.empty.icon);
 const fields={...formDraft().fields,problem:'문제',importance:'불편',solution:'방법',effect:'효과'},sub=formSubmission(Object.assign(formDraft(),{stage:'ready',fields}));
 const meeting={id:'m',completedAt:1,question:'q',requirements:{items:FORM_ITEMS.map(i=>({id:i.id,mode:'required'}))},decisions:{'purpose:a':{status:'accepted'}},candidates:[{id:'a',uid:'u',revision:1,content:sub.answer,preparation:sub.preparation}]};
 const html=renderHistory({history:[meeting],meetingId:'m',members:[],t:(x,v)=>v?x.replace(/\{(\w+)\}/g,(_,k)=>v[k]):x,esc:String,icon:x=>`[${x}]`,dateLabel:String});
 assert.match(html,/role-effect" aria-hidden="true">\[check\]<\/span> 기대효과/,'a record shows the 기대효과 mark, not the 불편 one');
});
test('a finished meeting record reads the map as it stood then: map edits and map-added nodes around its inputs',()=>{
 const prior={id:'m1',completedAt:10,question:'q',requirements:{items:FORM_ITEMS.map(i=>({id:i.id,mode:'required'}))},decisions:{},candidates:[(s=>({id:'a',uid:'u',revision:1,content:s.answer,preparation:s.preparation}))(formSubmission(Object.assign(formDraft(),{stage:'ready',fields:{...formDraft().fields,problem:'문제',importance:'불편',solution:'카드',effect:'효과'}})))]};
 const solution=meetingGraph(prior).nodes.find(n=>n.content==='카드').id;
 const later={id:'m2',completedAt:30,question:'q',requirements:prior.requirements,decisions:{},candidates:[],map:{nodes:{'added:x':{role:'problem',content:'투표를 안 한다',from:[solution],to:[],by:'u'}},edits:{[solution]:{content:'투표로 정한다',by:'u'}},removals:{},links:{},context:['a']}};
 const model=historyGraph(later,[later,prior]);
 assert.equal(model.nodes.find(n=>n.id===solution).content,'투표로 정한다','the map edit made before this meeting is in its record');
 assert.ok(model.edges.some(e=>e.from===solution&&e.to==='added:x'),'a node added on the map stays joined to what it came off');
 assert.equal(historyGraph(prior,[later,prior]).nodes.find(n=>n.id===solution).content,'카드','an earlier record keeps what was decided then');
});
test('each page is one node, and an evidence page is an optional description with its links, quotes and files',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과',solution:'카드로 고른다'});d.extras.solution=['기록을 남긴다',' '];
 const file={path:'projects/'+'a'.repeat(32)+'/files/u/x-plan.pdf',name:'plan.pdf',size:2048,type:'application/pdf'};
 d.materials=[{text:'회의 기록을 보면 반복이 많다',blocks:[{kind:'quote',quote:'회의가 길다',source:'팀원 인터뷰'},{kind:'link',url:'https://example.test/report'}]},{text:'',blocks:[{kind:'file',file}]},{text:' ',blocks:[]}];d.stage='ready';
 const s=formSubmission(d),labels=s.preparation.spans.map(span=>span.label);
 assert.equal(labels.filter(l=>l==='solution').length,2,'an empty page is skipped');assert.equal(labels.filter(l=>l==='evidence').length,2,'one node per evidence page');
 assert.deepEqual(JSON.parse(JSON.stringify(s.preparation.materials)),[{text:'회의 기록을 보면 반복이 많다',blocks:[{kind:'quote',quote:'회의가 길다',source:'팀원 인터뷰'},{kind:'link',url:'https://example.test/report'}]},{blocks:[{kind:'file',file}]}]);
 assert.match(s.answer,/회의 기록을 보면 반복이 많다\n“회의가 길다”\n— 팀원 인터뷰\nhttps:\/\/example.test\/report/);
 const graph=openingGraph({schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'u',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}]},'problem-solving');
 const evidence=graph.nodes.filter(n=>n.span?.label==='evidence');assert.deepEqual(evidence.map(n=>[n.material.text||'',n.material.blocks.map(b=>b.kind)]),[['회의 기록을 보면 반복이 많다',['quote','link']],['',['file']]]);assert.equal(graph.nodes.filter(n=>n.span?.label==='solution').length,2);
 const html=evidence.map(n=>renderMaterials(n.material,{t:x=>x,esc:String,icon:()=>''})).join('');assert.match(html,/<div class="material-desc markdown-body"><p>회의 기록을 보면 반복이 많다<\/p>/);assert.match(html,/<a href="https:\/\/example.test\/report" target="_blank" rel="noopener noreferrer" class="material-link-card"/);assert.match(html,/<blockquote><p>회의가 길다<\/p><cite>팀원 인터뷰<\/cite>/);assert.match(html,/data-workspace-action="material-download"/);
 const back=formDraft({content:s.answer,revision:1,preparation:s.preparation});assert.deepEqual(back.extras.solution,['기록을 남긴다']);assert.equal(back.materials.length,2);assert.equal(back.materials[0].text,'회의 기록을 보면 반복이 많다');
 const old=formDraft({content:'자료\n링크',revision:1,preparation:{schema:'problem-form-v1',stage:'ready',spans:[{label:'evidence',start:3,end:5}],materials:[{blocks:[{kind:'text',text:'이전 메모'},{kind:'link',url:'https://a.test'}]}]}});assert.deepEqual(old.materials,[{text:'이전 메모',blocks:[{kind:'link',url:'https://a.test'}]}],'an earlier 글 block becomes the description');
 const single=formDraft({content:'자료\n링크',revision:1,preparation:{schema:'problem-form-v1',stage:'ready',spans:[{label:'evidence',start:3,end:5}],materials:[{kind:'link',url:'https://a.test'}]}});assert.deepEqual(single.materials,[{text:'',blocks:[{kind:'link',url:'https://a.test'}]}],'a material saved before pages is one page');
 assert.equal(renderMaterial({kind:'link',url:'javascript:alert(1)'},{t:x=>x,esc:String,icon:()=>''}).includes('href'),false,'only http(s) links become anchors');
});
test('the pager sits beside the hint with icon buttons, and evidence takes a description plus link, quote and file blocks',async()=>{
 const d=formDraft(),handlers={},calls=[],root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>({focus(){}}),addEventListener:(event,fn)=>listen(handlers,event,fn)};
 mountPreparationForm(root,d,{t:(x,v)=>v?x.replace(/\{(\w+)\}/g,(_,k)=>v[k]):x,icon:name=>`<i data-icon="${name}"></i>`,esc:String,requirements:{items:{importance:'required',effect:'required',solution:'optional',evidence:'optional'}},save:async input=>{calls.push(input);return {answer:{revision:1}};},preview:()=>{},upload:async file=>({path:'projects/'+'b'.repeat(32)+'/files/u/f-'+file.name,name:file.name,size:file.size,type:''})});
 assert.match(root.innerHTML,/<div class="preparation-subhead"><p id="preparation-problem-hint"[^>]*>[^<]*<\/p><div class="answer-pager"/,'pager beside the hint');assert.match(root.innerHTML,/<span aria-live="polite">1 \/ 1<\/span>/);
 assert.match(root.innerHTML,/data-preparation-action="page-add" data-role="problem" aria-label="답 하나 더" title="답 하나 더"><i data-icon="plus"><\/i><\/button>/,'icon only');assert.doesNotMatch(root.innerHTML,/추가하기|이 답 빼기|data-kind="text"|>글</);
 const addEvidence=()=>handlers.click({target:{closest:selector=>selector==='[data-preparation-action]'?{dataset:{preparationAction:'evidence-add',role:'problem',answerIndex:'0'}}:null}});await addEvidence();
 assert.match(root.innerHTML,/data-page-field="text"/);assert.match(root.innerHTML,/<label class="block-add"><i data-icon="plus"><\/i> 파일<input type="file" class="file-input" data-add-file/);
 const click=(action,data={})=>handlers.click({target:{closest:selector=>selector==='[data-preview-pick]'?null:{dataset:{preparationAction:action,...data}}}});
 handlers.input({target:{dataset:{preparationField:'solution',index:'0'},value:'첫 해법'}});await click('page-add',{role:'solution'});assert.match(root.innerHTML,/2 \/ 2/);assert.match(root.innerHTML,/data-preparation-action="page-remove" data-role="solution"[^>]*><i data-icon="trash">/);
 handlers.input({target:{dataset:{preparationField:'solution',index:'1'},value:'둘째 해법'}});await click('page-prev',{role:'solution'});assert.match(root.innerHTML,/>첫 해법<\/textarea>/);
 handlers.input({target:{dataset:{pageField:'text'},value:'조사 자료'}});await click('block-add',{kind:'link'});assert.match(root.innerHTML,/type="url" data-block-field="url" data-index="0"/);handlers.input({target:{dataset:{blockField:'url',index:'0'},value:'ftp://bad'}});
 Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});await handlers.submit({preventDefault(){},target:{matches:()=>true}});assert.equal(calls.length,0);assert.match(root.innerHTML,/http:\/\/ 또는 https:\/\//);
 handlers.input({target:{dataset:{blockField:'url',index:'0'},value:'https://ok.test'}});await click('block-add',{kind:'quote'});assert.match(root.innerHTML,/data-preparation-action="block-remove" data-index="1"[^>]*><i data-icon="trash">/);await click('block-remove',{index:'1'});assert.doesNotMatch(root.innerHTML,/data-block-field="quote"/);
 await addEvidence();await handlers.change({target:{dataset:{addFile:''},files:[{name:'note.txt',size:10}]}});assert.match(root.innerHTML,/note.txt/);
 await handlers.submit({preventDefault(){},target:{matches:()=>true}});assert.equal(calls.length,1,'a file does not require an explanation or category');const p=calls[0].preparation;
 assert.equal(p.spans.filter(s=>s.label==='solution').length,2);assert.deepEqual(JSON.parse(JSON.stringify(p.materials)).map(page=>[page.text||'',page.blocks.map(b=>b.kind)]),[['조사 자료',['link']],['',['file']]]);
 await handlers.change({target:{dataset:{addFile:''},files:[{name:'big.bin',size:11*1024*1024}]}});
});
test('picking a directly connectable node saves once without a confirmation panel',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:1,edits:{},memos:{},removals:{},nodes:{'added:x':{role:'solution',content:'카드로 고른다',from:[],to:[],by:'owner'}},links:{},log:[]}};
 const reason=openingGraph(opening,'problem-solving').nodes.find(n=>n.content==='회의가 길다').id,sent=[];
 const f=await projectFixture(opening,'owner',{call:async(action,input)=>{sent.push(JSON.parse(JSON.stringify({action,input})));return {map:{...opening.map,revision:2,links:{k:{from:reason,to:'added:x',state:'added',at:1}}}};}});
 await f.click('project-tab','ideas');await f.click('graph-node',undefined,reason);await f.click('node-add',undefined,reason);await f.click('graph-node',undefined,'added:x');
 assert.doesNotMatch(f.app.innerHTML,/data-workspace-action="node-link-save"|두 노드를 바로 이어요/);assert.equal(sent.length,1);
 assert.deepEqual(sent.at(-1).input,{projectId:'project',expectedRevision:1,expectedMeetingRevision:0,op:'add',from:reason,to:'added:x'});
 await f.click('graph-node',undefined,'added:x');assert.match(f.app.innerHTML,/class="node-links/,'node clicks select again after linking');
});
test('entries of one agenda slot are siblings, and the next slot follows each of them',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'안건을 정하기 어렵다',importance:'같은 얘기를 반복한다'});d.stage='ready';const s=formSubmission(d),base={id:'a',uid:'u',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}},opening={schema:'purpose-v1',answers:[],sharedMappings:[base]};
 const card=agendaCards(opening,'problem-solving').find(c=>c.subSession==='bridge-forward'),answer=formDraft(null,null,card);answer.fields.solution='카드로 고른다';answer.extras.solution=['기록을 남긴다'];answer.fields.effect='준비가 준다';answer.stage='ready';const input=formSubmission(answer);
 const graph=openingGraph({...opening,sharedMappings:[base,{id:'n',uid:'u',roundId:'r',revision:1,content:input.answer,preparation:input.preparation,agenda:card,decision:{status:'accepted'}}]},'problem-solving');
 const sol=graph.nodes.filter(n=>n.content==='카드로 고른다'||n.content==='기록을 남긴다'),effect=graph.nodes.find(n=>n.content==='준비가 준다'),reason=graph.nodes.find(n=>n.content==='안건을 정하기 어렵다');
 assert.equal(sol.length,2);assert.ok(!graph.edges.some(e=>sol.some(a=>a.id===e.from)&&sol.some(b=>b.id===e.to)),'no link between the two 해법');
 for(const n of sol){assert.ok(graph.edges.some(e=>e.from===reason.id&&e.to===n.id));assert.ok(graph.edges.some(e=>e.from===n.id&&e.to===effect.id));}
});
test('pointing an answer at chosen nodes links every page of its slot, not only the first',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.stage='ready';const s=formSubmission(d),base={id:'b',uid:'u',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}},opening={schema:'purpose-v1',answers:[],sharedMappings:[base]};
 const graph=openingGraph(opening,'problem-solving'),reason=graph.nodes.find(n=>n.content==='피해').id,card=agendaCards(opening,'problem-solving').find(c=>c.subSession==='bridge'),answer=formDraft(null,null,card);
 answer.fields.solution='첫 해법';answer.extras.solution=['둘째 해법'];answer.links=[reason];answer.stage='ready';const input=formSubmission(answer);
 const pointed=openingGraph({...opening,sharedMappings:[base,{id:'n',uid:'u',roundId:'r',revision:1,content:input.answer,preparation:input.preparation,agenda:card,decision:{status:'accepted'}}]},'problem-solving');
 for(const text of ['첫 해법','둘째 해법'])assert.ok(pointed.edges.some(e=>e.from===reason&&e.to===pointed.nodes.find(n=>n.content===text).id),text);
});
test('with two or more answers before it, each page continues one of them: the same number unless picked, and only that link is drawn',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',solution:'투표',effect:'빨라짐'});d.extras.solution=['앱'];d.extras.effect=['기록이 남음'];d.stage='ready';
 const graphOf=draft=>{const s=formSubmission(draft);return {s,g:openingGraph({schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'u',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}]},'problem-solving')};};
 let {s,g}=graphOf(d);const id=text=>g.nodes.find(n=>n.content===text).id,linked=(a,b)=>g.edges.some(e=>e.from===id(a)&&e.to===id(b));
 assert.deepEqual(s.preparation.spans.filter(x=>x.label==='effect').map(x=>x.parent),[0,1],'by default each 기대효과 page continues the 해결법 page with its number');
 assert.ok(linked('투표','빨라짐')&&linked('앱','기록이 남음'));assert.ok(!linked('투표','기록이 남음')&&!linked('앱','빨라짐'),'no 해결법 links to the other page’s 기대효과');
 assert.equal(s.preparation.spans.find(x=>x.label==='solution').parent,undefined,'one 문제: nothing to pick, nothing saved');
 d.parents={effect:[1,1]};({s,g}=graphOf(d));assert.ok(linked('앱','빨라짐')&&linked('앱','기록이 남음')&&!g.edges.some(e=>e.from===id('투표')&&g.nodes.find(n=>n.id===e.to)?.role==='effect'),'a picked page is followed');
 const back=formDraft({content:s.answer,revision:1,preparation:s.preparation});assert.deepEqual(back.parents.effect,[1,1],'picks come back when the answer is opened again');
 // The form shows the pick on a 기대효과 page only while there are two or more 해결법 answers.
 const w=formDraft();Object.assign(w.fields,{problem:'문제',importance:'피해',solution:'투표',effect:'빨라짐'});const handlers={},root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>({focus(){}}),addEventListener:(event,fn)=>listen(handlers,event,fn)};
 mountPreparationForm(root,w,{t:(x,v)=>v?x.replace(/\{(\w+)\}/g,(_,k)=>v[k]):x,icon:()=>'',esc:String,requirements:{items:formPreparationItems()},save:async()=>({answer:{revision:1}})});
 const picker=()=>root.innerHTML.match(/<div class="answer-parent"[\s\S]*?<\/div>/g)||[];assert.equal(picker().length,0,'one 해결법: no pick');
 w.extras.solution=['앱'];handlers.click({target:{closest:()=>({dataset:{preparationAction:'page-next',role:'problem'}})}});
 assert.equal(picker().length,1);assert.match(picker()[0],/aria-label="이어지는 해결법"[\s\S]*aria-checked="true"[^>]*data-parent="0"[\s\S]*<b>2<\/b><span>앱/);
 handlers.click({target:{closest:()=>({dataset:{preparationAction:'page-parent',role:'effect',parent:'1'}})}});assert.deepEqual(w.parents.effect,[1]);assert.match(picker()[0],/aria-checked="true"[^>]*data-parent="1"/);
});
test('an empty slot is drawn once per place, and a deleted node keeps no author',()=>{
 // No 기대효과 yet: both 해법 then share one place (문제 → 해법 → the empty 기대효과 slot); with an effect each would pair with its own page.
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',solution:'첫 해법',effect:''});d.extras.solution=['둘째 해법'];d.stage='ready';const s=formSubmission(d),base={id:'b',uid:'u',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}};
 const graph=openingGraph({schema:'purpose-v1',answers:[],sharedMappings:[base]},'problem-solving'),second=graph.nodes.find(n=>n.content==='둘째 해법').id,first=graph.nodes.find(n=>n.content==='첫 해법').id;
 const one=openingGraph({schema:'purpose-v1',answers:[],sharedMappings:[base],map:{removals:{[second]:{label:'해결법',content:'둘째 해법'}}}},'problem-solving');
 assert.ok(!one.nodes.some(n=>n.id===second),'a deleted sibling of a 해법 still there leaves no slot');assert.equal(one.nodes.filter(n=>n.temporary&&n.role==='solution').length,0);
 const both=openingGraph({schema:'purpose-v1',answers:[],sharedMappings:[base],map:{removals:{[second]:{label:'해결법',content:'둘째 해법'},[first]:{label:'해결법',content:'첫 해법'}}}},'problem-solving');
 const slots=both.nodes.filter(n=>n.temporary&&n.role==='solution');assert.equal(slots.length,1,'two deleted siblings leave one slot');assert.equal(slots[0].uid,undefined,'no author on a deleted slot');
 const model={nodes:[{id:'a',role:'importance',content:'x'},{id:'g1',role:'solution',temporary:true},{id:'g2',role:'solution',temporary:true},{id:'g3',role:'solution',temporary:true},{id:'n',role:'solution',agenda:{targetId:'g3'},fillTarget:'g3',content:'채우는 중'}],edges:[{from:'a',to:'g1'},{from:'a',to:'g2'},{from:'a',to:'g3'},{from:'g3',to:'n'}]};
 dedupeGaps(model);assert.deepEqual(model.nodes.map(n=>n.id),['a','g1','g3','n'],'a slot an answer is filling stays');
});
test('the delete dialog keeps its node card while connections use compact labeled rows',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',solution:'방법',effect:'효과'});d.stage='ready';const s=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:1,edits:{},memos:{},removals:{},nodes:{},links:{},log:[]}};
 const solution=openingGraph(opening,'problem-solving').nodes.find(n=>n.content==='방법').id,f=await projectFixture(opening);
 await f.click('project-tab','ideas');await f.click('graph-node',undefined,solution);
 assert.match(f.app.innerHTML,/<button type="button" class="links-toggle" data-workspace-action="links-toggle" aria-expanded="true">/);assert.match(f.app.innerHTML,/class="link-row"><button type="button" class="linked-node" data-workspace-action="graph-neighbor"[\s\S]*대상 바꾸기[\s\S]*연결 끊기/);assert.doesNotMatch(f.app.innerHTML,/static-node/);
 assert.doesNotMatch(f.app.innerHTML,/danger-divider/);assert.match(f.app.innerHTML,/<button class="node-remove"/);
 await f.click('links-toggle');assert.match(f.app.innerHTML,/aria-expanded="false"/);assert.doesNotMatch(f.app.innerHTML,/class="link-row"/);
 await f.click('map-remove',undefined,solution);assert.match(f.app.innerHTML,/<dialog class="remove-dialog"[\s\S]*<div class="cloud-map-node element role-solution static-node">[\s\S]*<p>방법<\/p>/);assert.doesNotMatch(f.app.innerHTML,/빈칸으로 남아요/);
});
test('preparation rail cards close with a small ×: at once when nothing is written, after one question otherwise',async()=>{
 const agendas=[{id:'one',role:'solution',title:'첫 안건',question:'첫 질문',source:'첫 문제'},{id:'two',role:'solution',title:'둘째 안건',question:'둘째 질문',source:'둘째 문제'}],sent=[];
 const opening={schema:'purpose-v1',phase:'active',roundId:'a'.repeat(24),agendas,agenda:agendas[0],requirements:{items:{solution:'required'}},answers:[],mappings:[],preparations:[{uid:'member',proposalId:'p',agendaId:'one',stage:'write',revision:1}]};
 const f=await projectFixture(opening,'owner',{call:async(action,input)=>{sent.push(JSON.parse(JSON.stringify({action,input})));return {agenda:agendas[0],agendas:[agendas[0]],requirements:{items:{solution:'required'},revision:2},plan:{revision:1,choices:{two:'deferred'}}};}});
 await f.click('project-tab','sessions');assert.match(f.app.innerHTML,/class="preparation-agendas agenda-rail"[\s\S]*첫 안건[\s\S]*data-workspace-action="agenda-drop" data-id="one"[\s\S]*data-workspace-action="agenda-drop" data-id="two"/);
 await f.click('agenda-drop',undefined,'one');assert.match(f.app.innerHTML,/이 안건을 뺄까요\?/);assert.equal(sent.length,0,'someone wrote for it: asks first');await f.click('agenda-drop-cancel');assert.doesNotMatch(f.app.innerHTML,/이 안건을 뺄까요/);
 await f.click('agenda-drop',undefined,'two');assert.deepEqual(sent[0],{action:'agendas.drop',input:{projectId:'project',roundId:'a'.repeat(24),agendaId:'two'}});assert.doesNotMatch(f.app.innerHTML,/class="agenda-strip"/,'one agenda left: no tabs to close');
});
test('images are evidence blocks that show themselves, and the 자료 tab gathers what the map holds',async()=>{
 const img={path:'projects/'+'a'.repeat(32)+'/files/owner/i-photo.png',name:'photo.png',size:2048,type:'image/png'},d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});
 d.materials=[{text:'현장 사진',blocks:[{kind:'image',file:img},{kind:'link',url:'https://example.test'}]}];d.stage='ready';const s=formSubmission(d);
 assert.deepEqual(s.preparation.materials[0].blocks.map(b=>b.kind),['image','link']);assert.match(s.answer,/\[이미지\] photo.png/);
 assert.match(renderMaterial({kind:'image',file:img},{t:(x,v)=>v?x.replace(/\{(\w+)\}/g,(_,k)=>v[k]):x,esc:String,icon:()=>''}),/data-workspace-action="image-open"[^>]*><img data-storage-src="projects\/a{32}\/files\/owner\/i-photo.png" alt="photo.png">/);
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:0,edits:{},memos:{},removals:{},nodes:{},links:{},log:[]}};
 const f=await projectFixture(opening);await f.click('idea-view','materials');
 assert.match(f.app.innerHTML,/source-library[\s\S]*현장 사진[\s\S]*data-storage-src/);assert.match(f.app.innerHTML,/example.test/);
 await f.click('image-open',img.name,img.path);assert.equal(f.imageEditors.length,1);assert.equal(f.imageEditors[0].editable,false);assert.doesNotMatch(f.app.innerHTML,/image-viewer|material-rename|material-remove|material-add/);
 const empty=await projectFixture({schema:'purpose-v1',answers:[],sharedMappings:[]});await empty.click('idea-view','materials');assert.match(empty.app.innerHTML,/함께 쓸 자료를 모아 두세요/);
});


test('legacy selected-node sections keep records, authors and related materials for any member',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',solution:'방법',effect:'효과'});d.materials=[{text:'사진 설명',blocks:[{kind:'image',file:{path:'projects/project/files/owner/photo.png',name:'photo.png',size:2048,type:'image/png'}}]}];d.stage='ready';const s=formSubmission(d),candidate={id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation};
 const meeting={id:'meeting',phase:'completed',question:'질문',revision:1,requirements:{items:formPreparationItems()},candidates:[candidate],decisions:{'purpose:b':{status:'accepted',reason:'채택 이유'}},notes:{}},opening={schema:'purpose-v1',answers:[],history:[meeting],sharedMappings:[{...candidate,meetingId:meeting.id,decision:meeting.decisions['purpose:b']}]};
 const graph=openingGraph(opening,'problem-solving'),evidence=graph.nodes.find(n=>n.material),problem=graph.nodes.find(n=>n.content==='문제');
 opening.map={memos:{'memo:test':{parentId:problem.id,content:'다음에 조사할 자료',createdBy:'owner'}}};
 for(const uid of ['owner','member']){
  const f=await projectFixture(opening,uid);await f.click('idea-view','materials');
  assert.match(f.app.innerHTML,/library-detail/,'a selected source shows its content and exact uses');
  assert.match(f.app.innerHTML,new RegExp(`data-locate="${problem.id}"`));
  await f.click('project-tab','ideas');await f.click('graph-node',undefined,evidence.id);
  assert.match(f.app.innerHTML,new RegExp(`data-cloud-node="${evidence.id}"[^>]*aria-pressed="true"`));
  const panel=f.app.innerHTML.slice(f.app.innerHTML.indexOf('cloud-map-inspector node-inspector'));
  assert.match(panel,/<h4>내용<\/h4>[\s\S]*사진 설명/,'the inspector keeps the full source beside the compact card');assert.match(panel,/<h4>관련 자료<\/h4>[\s\S]*class="node-links is-open"[\s\S]*class="inspector-section inspector-source"><h4>출처<\/h4>[\s\S]*작성자[\s\S]*data-workspace-action="node-record"/);
  assert.doesNotMatch(panel,/static-node|…/);
  if(uid==='member')assert.match(panel,/inspector-actions/);
  // A problem can reuse supporting material without creating a separate reason node.
  await f.click('graph-node',undefined,problem.id);const other=f.app.innerHTML.slice(f.app.innerHTML.indexOf('cloud-map-inspector node-inspector'));
  assert.match(other,/<h4>관련 자료<\/h4>/);assert.match(other,/data-workspace-action="source-attach"/);
  await f.click('graph-neighbor',undefined,problem.id);assert.match(f.app.innerHTML,new RegExp(`data-cloud-node="${problem.id}"[^>]*aria-pressed="true"`));
  const memoRow=f.app.innerHTML.match(/<li class="link-row"><button[^>]*data-id="memo:test"[\s\S]*?<\/li>/)?.[0];assert.ok(memoRow);assert.doesNotMatch(memoRow,/link-remove|link-retarget/,'memo connections keep their existing separate editor');
  await f.click('graph-neighbor',undefined,'memo:test');const memoPanel=f.app.innerHTML.slice(f.app.innerHTML.indexOf('cloud-map-inspector node-inspector'));assert.match(memoPanel,new RegExp(`graph-neighbor" data-id="${problem.id}"`));assert.doesNotMatch(memoPanel,/이어진 노드가 없어요/);
  const before=f.app.innerHTML;await f.click('node-locate',undefined,'missing');assert.equal(f.app.innerHTML,before);assert.deepEqual(f.calls,['account','projects.get'],'viewing sources never writes to the server');
 }
});
test('image thumbnails are shared by canvas, preview cards, meetings and records without nested controls',()=>{
 const img={path:'projects/project/files/owner/a.png',name:'a.png',size:100,type:'image/png'},d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.materials=[{text:'현장 사진',blocks:[{kind:'image',file:img},{kind:'image',file:{...img,name:'둘째 사진',path:img.path+'2'}}]}];d.stage='ready';const s=formSubmission(d),candidate={id:'b',uid:'owner',content:s.answer,preparation:s.preparation},meeting={id:'m',phase:'active',question:'질문',candidates:[candidate],decisions:{},notes:{},requirements:{items:formPreparationItems()},revision:1},options={t:x=>x,esc:x=>String(x).replaceAll('"','&quot;').replaceAll('<','&lt;'),icon:()=>''};
 const node=meetingGraph(meeting).nodes.find(n=>n.material),thumb=renderNodeAssets(node,options);
 assert.match(thumb,/class="node-assets"/);assert.equal((thumb.match(/<img /g)||[]).length,2);assert.doesNotMatch(thumb,/<button/);assert.match(thumb,/data-workspace-action="image-open"/);
 assert.equal(renderNodeAssets({...node,temporary:true},options),'');assert.equal(renderNodeAssets({...node,removed:{}},options),'');
 assert.match(renderNodeAssets({material:{blocks:[{kind:'image',file:{path:'x" onload="bad',name:'<script>'}}]}},options),/data-storage-src="x&quot; onload=&quot;bad" alt="&lt;script>"/);

 const named=renderMaterial({kind:'image',file:{...img,name:'photo" title="changed'}},{...options,t:(x,v)=>x.replace('{name}',v.name)});assert.match(named,/aria-label="photo&quot; title=&quot;changed 크게 보기"/);assert.doesNotMatch(named,/aria-label="photo" title=/);
 assert.match(nodeCard(node,options),/node-assets/);
 const html=renderMeeting({meeting,members:[],uid:'owner',owner:true,selected:node.id,drafts:{},...options});assert.match(html,/<button class="cloud-map-node[\s\S]*<span class="node-assets">/);
 const record=renderHistory({history:[{...meeting,phase:'completed',completedAt:1}],members:[],selected:null,view:'minutes',dateLabel:()=>'',timeLabel:()=>'',...options});assert.match(record,/node-assets/);
});


test('the local preview stays distinct from the same author’s saved answer in the current round',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'같은 작성자의 문제',importance:'피해',effect:'효과'});d.stage='ready';const s=formSubmission(d),saved={id:'saved',uid:'owner',roundId:'round',revision:3,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}};
 const preview={...saved,id:'preview',proposalId:'preview',revision:0};
 const graph=openingGraph({schema:'purpose-v1',sharedMappings:[saved,preview],answers:[]},'problem-solving');
 assert.ok(graph.nodes.some(n=>n.id.startsWith('purpose:preview:')));assert.ok(graph.nodes.some(n=>n.id.startsWith('purpose:saved:')));assert.equal(saved.revision,3);
});


test('the node panel shows attachments only, never the text the card already shows',()=>{
 const options={t:x=>x,esc:x=>String(x).replaceAll('<','&lt;'),icon:()=>''},material={text:'이전 설명',blocks:[{kind:'link',url:'https://example.test/report'}]};
 const original=renderNodeContent({content:'이전 설명\nhttps://example.test/report',material},options);assert.doesNotMatch(original,/이전 설명/);assert.match(original,/href="https:\/\/example.test\/report"/);
 const changed=renderNodeContent({content:'회의에서 고친 설명 <tag>',originalContent:'이전 설명',material},options);assert.doesNotMatch(changed,/고친 설명|이전 설명/);assert.match(changed,/href="https:\/\/example.test\/report"/);assert.equal(material.text,'이전 설명');
 assert.equal(renderNodeContent({content:'글만 있는 노드'},options),'','nothing to add for a node without attachments');
});

test('image crop stays inside the source and resizing preserves aspect ratio within the limit',()=>{
 assert.deepEqual(resizeCrop({x:20,y:20,width:600,height:280},'nw',{x:-5,y:-4},640,320),{x:0,y:0,width:620,height:300});
 assert.deepEqual(resizeCrop({x:20,y:20,width:600,height:280},'nw',{x:999,y:999},640,320),{x:619,y:299,width:1,height:1});
 assert.deepEqual(resizedBox({width:600,height:300},300),{width:300,height:150});
 assert.deepEqual(resizedBox({width:600,height:300},100,'height'),{width:200,height:100});
 for(const n of [0,-1,4097,1.5,'no'])assert.equal(resizedBox({width:600,height:300},n),null);
 assert.equal(resizedBox({width:600,height:300},3000,'height'),null);
});

test('shared-map members see photo editing; preparation and record viewers remain read-only',async()=>{
 const file={path:'projects/project/files/owner/p.png',name:'p.png',type:'image/png',size:10},d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.materials=[{text:'사진',blocks:[{kind:'image',file}]}];d.stage='ready';const s=formSubmission(d),candidate={id:'a',uid:'owner',content:s.answer,preparation:s.preparation,decision:{status:'accepted'}},opening={schema:'purpose-v1',sharedMappings:[candidate],answers:[],history:[{id:'m',candidates:[candidate],question:'질문',decisions:{},notes:{},phase:'completed',completedAt:1,requirements:{items:formPreparationItems()}}]};
 const node=sharedGraph(opening,'problem-solving').nodes.find(n=>n.material);
 for(const uid of ['owner','member']){
  const f=await projectFixture(opening,uid);await f.click('image-open',file.name,file.path,{node:node.id,index:'0'});
  assert.equal(f.imageEditors.at(-1).editable,true);assert.doesNotMatch(f.app.innerHTML,/image-viewer/);
  await f.click('idea-view','materials');await f.click('image-open',file.name,file.path,{node:node.id,index:'0'});assert.equal(f.imageEditors.at(-1).editable,true);await f.click('project-tab','versions');await f.click('image-open',file.name,file.path,{node:node.id,index:'0'});assert.equal(f.imageEditors.at(-1).editable,false);
 }
 const privateView=await projectFixture({...opening,sharedMappings:[],history:[],answers:[{...candidate,revision:1}]});await privateView.click('idea-view','materials');assert.doesNotMatch(privateView.app.innerHTML,/data-storage-src|p.png/);
});

test('photo-only overrides keep source text and export the current attachment without a false text edit',()=>{
 const d=formDraft(),file={path:'projects/p/files/owner/old.png',name:'old.png',size:10,type:'image/png'};Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.materials=[{text:'사진 설명',blocks:[{kind:'image',file}]}];d.stage='ready';const s=formSubmission(d),candidate={id:'a',uid:'owner',content:s.answer,preparation:s.preparation},meeting={id:'m',phase:'completed',completedAt:1,question:'질문',candidates:[candidate],decisions:{'purpose:a':{status:'accepted'}},notes:{},edits:{}};
 const original=meetingGraph(meeting).nodes.find(n=>n.material);meeting.edits[original.id]={material:{...original.material,blocks:[{kind:'image',file:{...file,path:file.path+'new',name:'new.png'}}]}};
 const edited=meetingGraph(meeting).nodes.find(n=>n.id===original.id);assert.equal(edited.content,original.content);assert.equal(edited.originalContent,undefined);assert.match(nodeText(edited),/new.png/);assert.doesNotMatch(nodeText(edited),/old.png/);
 const md=meetingMarkdown(meeting,[meeting],{t:x=>x,dateLabel:()=>''});assert.match(md,/new.png/);assert.match(md,/사진 변경/);assert.doesNotMatch(md,/old.png|문구 수정|undefined/);assert.equal(candidate.preparation.materials[0].blocks[0].file.name,'old.png');
});

test('crop handles preserve the opposite edge, movement stays inside the image and unlocked resize is independent',()=>{
 const crop={x:100,y:80,width:400,height:200};
 assert.deepEqual(moveCrop(crop,999,-999,640,320),{...crop,x:240,y:0});
 assert.deepEqual(resizeCrop(crop,'se',{x:550,y:300},640,320),{...crop,width:450,height:220});
 assert.deepEqual(resizeCrop(crop,'nw',{x:60,y:40},640,320),{x:60,y:40,width:440,height:240});
 assert.deepEqual(resizeCrop(crop,'e',{x:600,y:10},640,320),{...crop,width:500});
 for(const handle of ['n','ne','e','se','s','sw','w','nw'])for(const p of [{x:-999,y:-999},{x:999,y:999}]){
  const r=resizeCrop(crop,handle,p,640,320);assert.ok(r.x>=0&&r.y>=0&&r.width>=1&&r.height>=1&&r.x+r.width<=640&&r.y+r.height<=320);
 }
 assert.deepEqual(resizedBox(crop,300,'width',false,{width:400,height:90}),{width:300,height:90});
 assert.deepEqual(resizedBox(crop,120,'height',false,{width:300,height:90}),{width:300,height:120});
 assert.deepEqual(resizedBox({width:300,height:120},600),{width:600,height:240},'locking again preserves the newly chosen ratio');
});

test('cancelling a replacement picker leaves the editor open; Esc on the editor itself closes it',async()=>{
 const source=(await readFile(new URL('../public/image-editor.mjs',import.meta.url),'utf8')).replace(/^export /gm,'');
 const elements=new Map(),node=()=>({style:{setProperty(){}},value:'',dataset:{},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){},querySelector:find});
 function find(selector){if(!elements.has(selector))elements.set(selector,{...node(),getContext:()=>({drawImage(){}})});return elements.get(selector);}
 const handlers={},dialog={...node(),isConnected:false,querySelectorAll:()=>[],addEventListener:(name,fn)=>listen(handlers,name,fn),showModal(){this.open=true;},close(){this.open=false;},remove(){this.isConnected=false;}};
 const mount=runInNewContext(source+'\nmountImageEditor',{document:{createElement:()=>dialog}});
 mount({append:e=>{e.isConnected=true;}},{file:{name:'photo.png'},load:()=>new Promise(()=>{}),upload:()=>{},apply:()=>{},t:x=>x,esc:String,icon:()=>''});
 handlers.cancel({target:{tagName:'INPUT'},preventDefault(){throw Error('picker cancellation is not a dialog dismissal');}});assert.equal(dialog.open,true);assert.equal(dialog.isConnected,true);
 let prevented=false;handlers.cancel({target:dialog,preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(dialog.open,false);assert.equal(dialog.isConnected,false);
});

test('canvas blank clicks deselect, while a pan, a node click and a control keep the selection',()=>{
 const events={},card={dataset:{cloudNode:'a'},style:{},offsetHeight:100,getAttribute:()=>null,focus(){}},svg={setAttribute(){},querySelector:()=>({})},stage={style:{},querySelectorAll:()=>[card],querySelector:()=>svg};
 const root={querySelectorAll:()=>[],querySelector:()=>stage,addEventListener:(name,fn,opts)=>{(events[name]??=[]).push({fn,capture:!!opts?.capture});},scrollLeft:0,scrollTop:0,classList:{add(){},remove(){}}},view={focusId:'a'};let cleared=0;
 mountOpeningGraph(root,{nodes:[{id:'a'}],edges:[]},{},view,()=>cleared++);
 const fire=(name,e)=>{let stopped=false;for(const {fn} of [...events[name]||[]].sort((a,b)=>Number(b.capture)-Number(a.capture))){if(stopped)break;fn({preventDefault(){},stopPropagation(){stopped=true;},...e});}};
 const tools={closest:s=>s==='[data-meeting-tools]'?{}:null};fire('click',{target:tools});assert.equal(cleared,0,'clicking a floating decision label keeps its form mounted');
 const blank={closest:()=>null};fire('pointerdown',{button:0,clientX:50,clientY:50,target:blank});fire('pointerup',{type:'pointerup'});fire('click',{target:blank});assert.equal(cleared,1);assert.equal(view.focusId,undefined);
 fire('pointerdown',{button:0,clientX:50,clientY:50,target:blank});fire('pointermove',{clientX:80,clientY:50});fire('pointerup',{type:'pointerup'});fire('click',{target:blank});assert.equal(cleared,1,'dragging the background only pans');
 fire('click',{target:{closest:s=>s==='[data-cloud-node]'?card:null}});assert.equal(view.focusId,'a');assert.equal(cleared,1);
 fire('click',{target:{closest:s=>s==='button,a,input,textarea,select'?{}:null}});assert.equal(cleared,1);
 fire('pointerdown',{button:0,clientX:50,clientY:50,target:blank});fire('pointermove',{clientX:80,clientY:50});fire('pointercancel',{type:'pointercancel'});fire('pointerdown',{button:0,clientX:50,clientY:50,target:blank});fire('pointerup',{type:'pointerup'});fire('click',{target:blank});assert.equal(cleared,2,'a cancelled gesture never eats the next tap');
});

test('a blank click waits for an inline save; a failed save keeps the edit and selection',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'피해',effect:'효과'});d.stage='ready';const s=formSubmission(d),base={schema:'purpose-v1',answers:[],sharedMappings:[{id:'a',uid:'owner',content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}]},id=sharedGraph(base,'problem-solving').nodes.find(n=>n.content==='회의가 길다').id;
 for(const fails of [false,true]){
  let complete;const f=await projectFixture(structuredClone(base),'owner',{call:()=>new Promise((resolve,reject)=>complete=()=>fails?reject({code:'functions/failed-precondition'}):resolve({map:{revision:1,edits:{[id]:{content:'고친 문제'}}}}))});
  const text={closest:()=>({dataset:{cloudNode:id}})};f.handlers.pointerdown({target:{closest:selector=>selector==='[data-meeting-text],[data-map-text]'?text:null}});await f.click('graph-node',undefined,id);assert.doesNotMatch(f.app.innerHTML,/data-map-editor/);await f.click('map-edit',undefined,id);assert.match(f.app.innerHTML,/data-map-editor/);
  f.handlers.pointerdown({preventDefault(){},button:0,clientX:100,clientY:100,target:{closest:selector=>selector==='[data-cloud-map],[data-meeting-map]'?{}:null}});
  f.handlers.input({target:{dataset:{mapEditor:id},value:'고친 문제'}});const save=f.handlers.focusout({target:{dataset:{mapEditor:id},value:'고친 문제'}});f.handlers.pointerup({clientX:100,clientY:100});complete();await save;
  assert.equal(f.app.innerHTML.includes('data-map-editor'),fails);
  assert.equal(new RegExp(`data-cloud-node="${id}"[^>]*aria-pressed="true"`).test(f.app.innerHTML),fails);
  if(fails)assert.match(f.app.innerHTML,/고친 문제/);else assert.doesNotMatch(f.app.innerHTML,/<aside class="cloud-map-inspector/);
 }
});

test('evidence follows the exact answer page, including an agenda answer, with top-to-bottom ports',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',solution:'방법 A',effect:'효과'});d.extras.solution=['방법 B'];d.materials=[{target:{role:'solution',index:1},text:'B의 근거',blocks:[]}];d.stage='ready';
 const s=formSubmission(d),prep=preparationInput(s.preparation,s.answer),base={id:'e',uid:'u',revision:1,content:s.answer,preparation:prep,decision:{status:'accepted'}},graph=sharedGraph({schema:'purpose-v1',sharedMappings:[base],answers:[]},'problem-solving');
 const evidence=graph.nodes.find(n=>n.material),target=graph.nodes.find(n=>n.content==='방법 B'),edge=graph.edges.find(e=>e.from===evidence.id);assert.equal(edge.to,target.id);assert.ok(!graph.edges.some(e=>e.to===evidence.id));
 assert.deepEqual(formDraft({content:s.answer,preparation:prep}).materials[0].target,{role:'solution',index:1});
 const layout=layoutOpeningGraph(graph),a=layout.positions.get(evidence.id),b=layout.positions.get(target.id);assert.ok(a.y>b.y+b.height);assert.match(fixedRoute(a,b,'up'),new RegExp(`^M ${a.x+a.width/2} ${a.y} C `));assert.ok(fixedRoute(a,b,'up').endsWith(`${b.x+b.width/2} ${b.y+b.height}`));
 assert.deepEqual(additionPlan(graph,{mode:'prepend',from:target.id,role:'evidence'}).drafts,[{role:'evidence',from:[],to:[target.id]}]);
 const card={role:'solution',targetId:target.id},next=formDraft(null,null,card);next.fields.solution='다른 방법';next.materials=[{target:{role:'solution',index:0},text:'다른 방법의 근거',blocks:[]}];const ns=formSubmission(next),combined=sharedGraph({schema:'purpose-v1',sharedMappings:[base,{id:'new',uid:'u',roundId:'r',revision:1,agenda:card,content:ns.answer,preparation:ns.preparation,decision:{status:'accepted'}}]},'problem-solving');
 const ev=combined.nodes.find(n=>n.content==='다른 방법의 근거'),answer=combined.nodes.find(n=>n.content==='다른 방법');assert.ok(combined.edges.some(e=>e.from===ev.id&&e.to===answer.id));assert.ok(!combined.edges.some(e=>e.from===answer.id&&e.to===ev.id));
 const bad=structuredClone(prep);bad.materials[0].target.index=9;assert.throws(()=>preparationInput(bad,s.answer));
});

test('evidence and attachment order survive a preparation round trip without changing their targets or files',()=>{
 const d=formDraft(),file={path:'projects/'+'a'.repeat(32)+'/files/u/photo.png',name:'photo.png',size:4,type:'image/png'};Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});
 d.materials=[{text:'첫 근거',target:{role:'importance',index:0},blocks:[{kind:'link',url:'https://example.test'},{kind:'image',file},{kind:'quote',quote:'인용'}]},{text:'둘째 근거',target:{role:'importance',index:0},blocks:[{kind:'quote',quote:'다른 인용'}]}];
 assert.equal(moveItem(d.materials[0].blocks,2,0),true);assert.equal(moveItem(d.materials,1,0),true);assert.equal(moveItem(d.materials,-1,0),false);assert.equal(moveItem(d.materials,0,2),false);
 const s=formSubmission(d),back=formDraft({content:s.answer,preparation:preparationInput(s.preparation,s.answer)});
 assert.deepEqual(back.materials,d.materials);assert.deepEqual(back.materials[1].blocks.map(b=>b.kind),['quote','link','image']);assert.equal(back.materials[1].blocks[2].file.path,file.path);
});

test('the meeting board is the whole map with the proposal on it, and a map node is read-only there',()=>{
 const meeting={id:'m',phase:'active',revision:1,question:'q',requirements:{items:{problem:'required'}},decisions:{},notes:{},candidates:[{id:'a',uid:'u',revision:1,content:'새 안',preparation:{schema:'problem-form-v1',spans:[{label:'problem',start:0,end:2}]},agenda:{targetId:'map-1',source:'미국'}},{id:'b',uid:'u',revision:1,content:'다른 안',preparation:{schema:'problem-form-v1',spans:[{label:'problem',start:0,end:2}]}}]};
 const board={nodes:[{id:'map-1',kind:'element',role:'problem',label:'문제',content:'미국'},{id:'map-2',kind:'element',role:'solution',label:'해결법',content:'웹 지도'},{id:'old',kind:'question',content:'x'}],edges:[{from:'map-1',to:'map-2'}]};
 const bare=meetingFocus(meeting,null);assert.ok(bare.model.nodes.every(n=>!n.board),'without a board nothing changes');
 const {model}=meetingFocus(meeting,null,false,{board});const ids=model.nodes.map(n=>n.id);
 assert.ok(ids.includes('map-1')&&ids.includes('map-2')&&!ids.includes('old'));assert.ok(model.nodes.find(n=>n.id==='map-1').agenda);assert.ok(model.nodes.find(n=>n.id==='map-2').context);
 assert.ok(model.edges.some(e=>e.from==='map-1'&&e.to==='map-2'&&e.context));assert.ok(model.edges.some(e=>e.from==='map-1'&&e.temporary),'the proposal hangs from the node it revisits');
 const second=meetingFocus(meeting,'map-2',true,{board,proposal:'purpose:b'});assert.equal(second.candidate.id,'b','reading a map node keeps the proposal in view');assert.ok(!second.model.nodes.some(n=>n.kind==='memo-add'));
 const view=renderMeeting({meeting,members:[],uid:'o',owner:true,selected:'map-2',board,proposal:'purpose:a',editing:'map-2',drafts:{},t:(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:String,icon:()=>''});
 assert.match(view,/is-context/);assert.doesNotMatch(view,/data-meeting-editor="map-2"/);assert.doesNotMatch(view.slice(view.indexOf('meeting-board')),/data-workspace-form="meeting-review"/,'map nodes offer no judgment; proposal decisions stay in the left rail');
});

test('reorder handles follow the pointer, settle on release, use local arrow keys, and cancel without moving data',async()=>{
 const events={},calls=[],classes=()=>({add(){},remove(){}}),list={dataset:{orderList:'blocks:2'},querySelectorAll:()=>rows};
 const rows=[0,1,2].map(i=>({dataset:{orderItem:String(i)},style:{},classList:classes(),closest:()=>list,getBoundingClientRect:()=>({top:i*50,height:40,bottom:i*50+40})}));
 const handle={classList:classes(),closest:s=>s==='[data-order-list]'?list:rows[0],setPointerCapture(){},hasPointerCapture:()=>true,releasePointerCapture(){}};
 const target={closest:()=>handle},root={addEventListener:(name,fn)=>events[name]=fn};mountReordering(root,(...args)=>calls.push(args));
 const e={target,button:0,pointerId:1,clientY:20,preventDefault(){},stopPropagation(){}},settle=()=>new Promise(r=>setTimeout(r,200));
 events.pointerdown(e);events.pointermove({...e,buttons:1,clientY:130});
 assert.equal(rows[0].style.transform,'translateY(110px)','the lifted row follows the pointer');assert.equal(rows[1].style.transform,'translateY(-50px)','passed rows slide aside');assert.equal(rows[2].style.transform,'translateY(-50px)');
 events.pointerup(e);await settle();assert.deepEqual(calls,[['blocks:2',0,2]]);
 events.pointerdown(e);events.pointermove({...e,buttons:1,clientY:70});events.pointercancel(e);events.pointerup(e);await settle();assert.equal(calls.length,1);assert.equal(rows[1].style.transform,'','cancel puts rows back');
 events.pointerdown(e);events.pointermove({...e,buttons:0,clientY:120});events.pointerup(e);await settle();assert.equal(calls.length,1);
 events.keydown({...e,key:'ArrowDown'});assert.deepEqual(calls[1],['blocks:2',0,1]);
 assert.match(orderGrip({t:x=>x,icon:()=>''}),/data-order-handle aria-label="순서 바꾸기"/);
});
test('rich evidence cards keep full export text but separate images and site cards from the description',()=>{
 const esc=s=>String(s).replaceAll('<','&lt;').replaceAll('"','&quot;'),o={t:x=>x,esc,icon:()=>''},url='https://example.test/path?q='+('long'.repeat(100)),node={id:'ev',content:'serialized attachments',material:{text:'설명',blocks:[{kind:'link',name:'조사',url},{kind:'image',file:{path:'projects/p/f.png',name:'사진.png'}},{kind:'quote',quote:'인용'}]}};
 assert.equal(nodeDescription(node),'설명');assert.match(nodeText(node),/https:\/\/example.test\/path\?q=/);const assets=renderNodeAssets(node,o);assert.match(assets,/node-asset-link/);assert.match(assets,/<img[^>]+data-storage-src="projects\/p\/f.png"/);assert.match(assets,/인용/);assert.doesNotMatch(assets,/<a|<button|<strong>serialized/);
 const panel=renderNodeContent(node,{...o,editable:true});for(const action of ['material-edit','material-remove','material-add'])assert.ok(panel.includes(action));assert.ok(!panel.includes('material-description'),'the node text is the description; no separate edit button');assert.match(panel,/data-order-list="map:ev"/);assert.match(panel,/href="https:\/\/example.test\/path/);
 for(const bad of ['http://','https://[broken','javascript:alert(1)'])assert.doesNotMatch(renderMaterial({kind:'link',url:bad},o),/href=/);
});

test('tall evidence is laid out against real occupied cards, without temporary evidence positions stretching edges',()=>{
 const main={nodes:[{id:'problem',role:'problem'},{id:'effect',role:'effect'}],edges:[{from:'problem',to:'effect'}]},baseline=layoutOpeningGraph(main),nodes=[...main.nodes,...['ev1','ev2','ev3'].map(id=>({id,role:'evidence'}))],model={nodes,edges:[...main.edges,...nodes.slice(2).map(n=>({from:n.id,to:'problem'}))]},sizes={ev1:{width:300,height:600},ev2:{width:300,height:200},ev3:{width:300,height:200}};
 const out=layoutOpeningGraph(model,{},sizes);assert.deepEqual(out.positions.get('problem'),baseline.positions.get('problem'));assert.deepEqual(out.positions.get('effect'),baseline.positions.get('effect'));
 const p=out.positions.get('problem'),a=out.positions.get('ev1'),b=out.positions.get('ev2'),c=out.positions.get('ev3');assert.ok(a.y>=p.y+p.height+72);const boxes=[...out.positions.values()];for(const [i,one] of boxes.entries())for(const other of boxes.slice(i+1))assert.ok(one.x+one.width<=other.x||other.x+other.width<=one.x||one.y+one.height<=other.y||other.y+other.height<=one.y,'occupied cards do not overlap');assert.ok(out.height<1600);
 const saved={ev1:{x:900,y:1000}},fixed=layoutOpeningGraph(model,saved,sizes).positions.get('ev1');assert.equal(fixed.x,900);assert.equal(fixed.y,1000);
});

test('materials are read-only, while node files and photos have their own editors and links/quotes have no name field',async()=>{
 const d=formDraft(),file={path:'projects/project/files/owner/p.png',name:'p.png',type:'image/png',size:10};Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.materials=[{text:'관련 자료',blocks:[{kind:'image',file},{kind:'file',file:{...file,name:'report.pdf',type:'application/pdf'}},{kind:'link',name:'기존 이름 보존',url:'https://example.test'},{kind:'quote',name:'이전 인용 이름',quote:'인용'}]}];d.stage='ready';const s=formSubmission(d),opening={schema:'purpose-v1',sharedMappings:[{id:'a',uid:'owner',content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],answers:[],map:{revision:4}},node=sharedGraph(opening,'problem-solving').nodes.find(n=>n.material);
 const f=await projectFixture(opening,'member',{call:async()=>({map:{revision:5}})});await f.click('idea-view','materials');await f.dataClick({sourceToggle:'node:'+node.id});assert.doesNotMatch(f.app.innerHTML,/material-add|material-edit|material-remove|material-rename/);assert.match(f.app.innerHTML,/data-locate/);
 await f.click('project-tab','ideas');await f.click('graph-node',undefined,node.id);assert.match(f.app.innerHTML,/aria-label="사진 편집"/);assert.match(f.app.innerHTML,/aria-label="파일 수정" title="이름 바꾸기"/);
 for(const index of ['2','3']){await f.click('material-edit',undefined,node.id,{index});assert.doesNotMatch(f.app.innerHTML,/name="name"/);await f.click('material-cancel');}
 await f.click('image-open',file.name,file.path,{node:node.id,index:'0'});await f.imageEditors.at(-1).apply({...file,name:'renamed.png'});const request=f.inputs.find(x=>x.action==='map.material');assert.equal(request.input.expectedRevision,4);assert.equal(request.input.material.blocks[0].file.name,'renamed.png');assert.equal(request.input.material.blocks[0].file.path,file.path);assert.equal(request.input.material.blocks[2].name,'기존 이름 보존');assert.equal(s.preparation.materials[0].blocks[0].file.name,'p.png');
});

test('the photo editor applies name-only changes without upload, downloads without saving, and slides the tool pill',async()=>{
 const source=(await readFile(new URL('../public/image-editor.mjs',import.meta.url),'utf8')).replace(/^export /gm,''),make=async(editable=true)=>{
  const elements=new Map(),handlers={},downloads=[],applied=[],uploads=[],node=()=>({value:'',style:{setProperty(k,v){this[k]=v;}},dataset:{},classList:{toggle(){},add(){},remove(){}},setAttribute(k,v){this[k]=v;},setCustomValidity(){},addEventListener(){},querySelector:find,remove(){},click(){downloads.push({href:this.href,name:this.download});}});
  function find(selector){if(!elements.has(selector))elements.set(selector,{...node(),getContext:()=>({drawImage(){}})});return elements.get(selector);}
  const dialog={...node(),isConnected:true,querySelectorAll:()=>[],addEventListener:(name,fn)=>listen(handlers,name,fn),append(){},showModal(){},close(){this.open=false;},remove(){this.isConnected=false;}};
  const run=runInNewContext(source+'\nmountImageEditor',{document:{createElement:tag=>tag==='dialog'?dialog:node()},Image:class{naturalWidth=640;naturalHeight=320;async decode(){}},setTimeout,URL});
  run({append(){}},{file:{path:'old',name:'old.png',size:20,type:'image/png'},load:async()=> 'blob:original',upload:async f=>{uploads.push(f);return f;},apply:async f=>applied.push(f),editable,t:x=>x,esc:String,icon:x=>x});await new Promise(r=>setImmediate(r));
  const click=action=>handlers.click({target:{closest:()=>({dataset:{imageAction:action}})}});
  return {elements,dialog,downloads,applied,uploads,click,handlers};
 };
 const f=await make();f.elements.get('[data-image-name]').value='renamed.png';f.handlers.input({target:f.elements.get('[data-image-name]')});assert.equal(f.elements.get('[data-image-action=apply]').disabled,false);
 await f.click('resize');assert.equal(f.elements.get('.image-editor-tools').style['--image-tool-index'],1);await f.click('crop');assert.equal(f.elements.get('.image-editor-tools').style['--image-tool-index'],0);
 await f.click('download');assert.deepEqual(f.downloads,[{href:'blob:original',name:'renamed.png'}]);assert.equal(f.applied.length,0);assert.equal(f.uploads.length,0);
 await f.click('apply');assert.equal(f.applied[0].name,'renamed.png');assert.equal(f.applied[0].path,'old');assert.equal(f.uploads.length,0);
 const view=await make(false);await view.click('apply');assert.equal(view.applied.length,0);assert.equal(view.elements.get('[data-image-action=apply]').disabled,true);await view.click('download');assert.equal(view.downloads.length,1);
});
test('adding material from a selected node asks no node, and node cards carry no author name',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',importance:'피해',effect:'효과'});d.materials=[{text:'현장 자료',blocks:[{kind:'link',url:'https://example.test'}]}];d.stage='ready';const s=formSubmission(d);
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:0,edits:{},memos:{},removals:{},nodes:{},links:{},log:[]}};
 const evidence=sharedGraph(opening,'problem-solving').nodes.find(n=>n.material),f=await projectFixture(opening);
 await f.click('project-tab','ideas');assert.doesNotMatch(f.app.innerHTML,/<small>연락처 이름<\/small>/,'no author on map cards');
 await f.click('graph-node',undefined,evidence.id);await f.click('material-add',undefined,evidence.id,{kind:'link'});
 assert.match(f.app.innerHTML,/<dialog class="material-editor"[\s\S]*자료 추가/);assert.doesNotMatch(f.app.innerHTML,/연결할 노드|name="nodeId"/,'the selected node is the target');assert.doesNotMatch(f.app.innerHTML,/name="name"/,'links have no name');
});
test('empty slots are filled in place from the panel, and a link through one reuses it and only links what is missing',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d);
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:2,edits:{},memos:{},removals:{},nodes:{'added:x':{role:'problem',content:'따로 적은 문제',from:[],to:[],by:'owner'}},links:{},log:[]}};
 const graph=openingGraph(opening,'problem-solving'),effect=graph.nodes.find(n=>n.content==='결정이 빨라진다').id,gap='gap:purpose:b:solution';
 const plan=additionPlan(graph,{mode:'link',from:'added:x',target:effect});
 assert.deepEqual(plan,{drafts:[{role:'solution',gapId:gap,from:['added:x'],to:[effect]}],links:[{from:'added:x',to:gap}]},'the slot before the target is reused and linked from the new start');
 const sent=[],f=await projectFixture(opening,'owner',{call:async(action,input)=>{sent.push(JSON.parse(JSON.stringify({action,input})));return {map:{...opening.map,revision:3,edits:{[gap]:{content:input.text}}}};}});
 await f.click('project-tab','ideas');await f.click('graph-node',undefined,gap);assert.match(f.app.innerHTML,/data-workspace-action="map-fill" data-id="gap:purpose:b:solution"/);
 await f.click('map-fill',undefined,gap);assert.match(f.app.innerHTML,/data-map-editor="gap:purpose:b:solution"/);
 await f.handlers.focusout({target:{dataset:{mapEditor:gap},value:''}});assert.equal(sent.length,0,'leaving an empty slot empty is not a removal');
 await f.click('map-fill',undefined,gap);await f.handlers.focusout({target:{dataset:{mapEditor:gap},value:'카드로 고른다'}});assert.deepEqual(sent[0],{action:'map.edit',input:{projectId:'project',nodeId:gap,text:'카드로 고른다',expectedRevision:2,expectedMeetingRevision:0}});
});
test('an empty slot leads with the next-meeting agenda, and writing it in is the quiet option without a 내용 heading',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d);
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:0,edits:{},memos:{},removals:{},nodes:{},links:{},log:[]}};
 const f=await projectFixture(opening);await f.click('project-tab','ideas');await f.click('graph-node',undefined,'gap:purpose:b:solution');
 assert.match(f.app.innerHTML,/<section class="inspector-section inspector-gap">[\s\S]*class="primary" data-workspace-action="agenda-queue"[\s\S]*class="gap-fill" data-workspace-action="map-fill"/);assert.doesNotMatch(f.app.innerHTML,/<h4>내용<\/h4>/);
});

test('NODE_TYPES placement supports four sides with matching arrow ports and preserves logical direction and manual positions',()=>{
 const spec=NODE_TYPES.nodes.importance,old=spec.placement.problem,model={nodes:[{id:'p',role:'importance',topology:'problem-branches-v2'},{id:'i',role:'problem'}],edges:[{from:'p',to:'i'}]},original=structuredClone(model);
 try{for(const direction of ['right','left','up','down']){
  spec.placement.problem=direction;assert.equal(edgeDirection(model,model.edges[0]),direction);const layout=layoutOpeningGraph(model),a=layout.positions.get('p'),b=layout.positions.get('i');
  if(direction==='right')assert.ok(b.x>a.x+a.width);if(direction==='left')assert.ok(a.x>b.x+b.width);if(direction==='up')assert.ok(a.y>b.y+b.height);if(direction==='down')assert.ok(b.y>a.y+a.height);
  const ends=fixedRoute(a,b,direction).match(/-?[\d.]+/g).map(Number),ports={right:[[a.x+a.width,a.y+a.height/2],[b.x,b.y+b.height/2]],left:[[a.x,a.y+a.height/2],[b.x+b.width,b.y+b.height/2]],up:[[a.x+a.width/2,a.y],[b.x+b.width/2,b.y+b.height]],down:[[a.x+a.width/2,a.y+a.height],[b.x+b.width/2,b.y]]};assert.deepEqual(ends.slice(0,2),ports[direction][0]);assert.deepEqual(ends.slice(-2),ports[direction][1]);
  const boundary=layoutOpeningGraph(model,{p:{x:44,y:44}});assert.equal(boundary.positions.get('p').x,44);assert.equal(boundary.positions.get('p').y,44);assert.ok([...boundary.positions.values()].every(p=>p.x>=0&&p.y>=0),'new cards remain visible beside a saved anchor near the canvas edge');
  const saved={p:{x:800,y:900},i:{x:50,y:60}},manual=layoutOpeningGraph(model,saved);for(const [id,point] of Object.entries(saved))assert.deepEqual({x:manual.positions.get(id).x,y:manual.positions.get(id).y},point);
 }}finally{spec.placement.problem=old;}assert.deepEqual(model,original);
 for(const spec of Object.values(NODE_TYPES.nodes))for(const [to,direction] of Object.entries(spec.placement)){assert.ok([...(spec.next||[]),...(spec.attachesTo||[]),...(spec.legacyNext||[])].includes(to));assert.ok(['right','left','up','down'].includes(direction));}
});

test('a solution side-problem grows below its source while both horizontal chains stay intact',()=>{
 const model={nodes:[['s','solution'],['e','effect'],['p','problem'],['i','importance'],['ev','evidence']].map(([id,role])=>({id,role})),edges:[{from:'s',to:'e'},{from:'s',to:'p'},{from:'p',to:'i'},{from:'ev',to:'e'}]},layout=layoutOpeningGraph(model),p=id=>layout.positions.get(id);
 assert.ok(p('e').x>p('s').x+p('s').width);assert.ok(p('p').y>p('s').y+p('s').height);assert.ok(p('i').x>p('p').x+p('p').width);assert.ok(p('ev').y>p('e').y+p('e').height);
 const all=[...layout.positions.values()];for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const a=all[i],b=all[j];assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y);}
});

test('preparation choices explain every mode without a disclosure and update the summary without losing focus',async()=>{
 const opening={phase:'active',schema:'purpose-v1',requirements:{revision:2,items:{goal:'required',importance:'required',solution:'optional'}},answers:[],mappings:[]},f=await projectFixture(opening);await f.click('project-tab','sessions');await f.click('requirements-edit');
 const before=f.app.innerHTML;assert.doesNotMatch(before,/scope-help|opening-guide|scope-required|scope-base|<details/,'two game items need no fold');for(const text of ['입력해야 준비를 마칠 수 있어요.','비워 두어도 준비를 마칠 수 있어요.','이번 준비에서는 묻지 않아요.'])assert.ok(before.includes(text));
 assert.ok(before.includes('이 게임을 만들고 싶은 이유'));assert.ok(!before.includes('현재 불편과 피해'));assert.match(before,/aria-describedby="scope-mode-help"/);assert.match(before,/<b>필수<\/b>/);assert.match(before,/<b>권장<\/b>/);assert.match(before,/<b>제외<\/b>/);
 f.handlers.change({target:{name:'solution',value:'required',closest:()=>null,matches:selector=>selector==='[data-preparation-item]'}});assert.equal(f.app.innerHTML,before,'the form is not replaced while choosing');assert.match(f.scopeSummary.innerHTML,/필수 3개 \/ 권장 0개/);assert.match(f.scopeSummary.innerHTML,/mode-required[\s\S]*게임을 만들 방법/);
 await f.submit({goal:'required',importance:'required',solution:'required'},true);assert.equal(f.inputs.at(-1).input.items.solution,'required');assert.equal(f.inputs.at(-1).input.expectedRevision,2);
});

test('page-specific evidence stays on the first filled problem page through preparation edits and meeting publication',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'지울 문제',importance:'불편',solution:'해결법',effect:'효과'});d.stage='ready';const original=formSubmission(d),base={id:'old',uid:'owner',revision:1,content:original.answer,preparation:original.preparation,decision:{status:'accepted'}};
 let opening={schema:'purpose-v1',answers:[],sharedMappings:[base],map:{removals:{'purpose:old:problem:0':{content:'지울 문제'}}}};
 const card=agendaCards(opening,'problem-solving').find(c=>c.role==='problem'&&c.fills);assert.ok(card);
 const draft=formDraft(null,null,card);draft.fields.problem='첫 문제';draft.extras.problem=['둘째 문제'];draft.materials=[{text:'첫 문제만 뒷받침',target:{role:'problem',index:0},blocks:[]}];draft.stage='ready';
 let saved=formSubmission(draft);const first=structuredClone(saved);draft.stage='write';draft.fields.problem='수정한 첫 문제';draft.stage='ready';saved=formSubmission(draft);
 const restored=formDraft({content:saved.answer,revision:2,preparation:saved.preparation},null,card);assert.deepEqual(formSubmission(restored),{...saved,expectedRevision:2});assert.equal(first.answer.includes('수정한'),false);
 const next={id:'fill',uid:'owner',roundId:'r',revision:2,content:saved.answer,preparation:saved.preparation,agenda:card,decision:{status:'accepted'}};
 const graph=openingGraph({...opening,sharedMappings:[base,next]},'problem-solving'),proof=graph.nodes.find(n=>n.material),firstProblem=graph.nodes.find(n=>n.content==='수정한 첫 문제'),secondProblem=graph.nodes.find(n=>n.content==='둘째 문제');
 assert.deepEqual(graph.edges.filter(e=>e.from===proof.id).map(e=>e.to),[firstProblem.id]);assert.ok(!graph.edges.some(e=>e.from===proof.id&&e.to===secondProblem.id));assert.ok(graph.edges.some(e=>e.from===secondProblem.id&&graph.nodes.find(n=>n.id===e.to)?.role==='solution'));
});
test('deleting every node recommends only the first unresolved step, without resurrecting deleted source text',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'P',importance:'I',solution:'S',effect:'E'});d.stage='ready';const input=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'c',uid:'u',revision:1,content:input.answer,preparation:input.preparation,decision:{status:'accepted'}}]};
 const graph=sharedGraph(opening,'problem-solving');opening.map={removals:Object.fromEntries(graph.nodes.filter(n=>!n.temporary).map(n=>[n.id,{content:n.content}]))};
 const cards=agendaCards(opening,'problem-solving').filter(c=>c.recommended);assert.equal(cards.length,1);assert.equal(cards[0].role,'problem');assert.equal(cards[0].source,'');
});
test('a paused meeting exposes its existing agendas and can return to preparation without discarding them',()=>{
 const existing={id:'existing',role:'problem',title:'문제 다시 보기',targetId:'gone'},opening={schema:'purpose-v1',answers:[],sharedMappings:[],agendas:[existing],meeting:{phase:'preparing'}};
 assert.deepEqual(preparationCards(opening,'problem-solving').filter(c=>!c.main),[existing]);
 const html=renderAgendaDeck({cards:[existing],choices:{existing:'queued'},owner:true,editing:true,t:x=>x,esc:String,icon:()=>''});assert.match(html,/함께 준비할 주제를 바꿀까요/);assert.match(html,/선택한 주제 적용/);assert.match(html,/agenda-edit-cancel/);
});

test('a rationale agenda attaches toward its problem even with an explicit chosen target',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',solution:'해결법',effect:'변화'});d.stage='ready';const input=formSubmission(d),base={id:'b',uid:'u',revision:1,content:input.answer,preparation:input.preparation,decision:{status:'accepted'}},opening={schema:'purpose-v1',answers:[],sharedMappings:[base]};
 const graph=sharedGraph(opening,'problem-solving'),problem=graph.nodes.find(n=>n.role==='problem'),card=agendaCards(opening,'problem-solving').find(c=>c.role==='importance');assert.deepEqual(suggestedLinks(graph,card),[problem.id]);assert.equal(card.source,'문제');
 const a=formDraft(null,null,card);a.fields.importance='현재 피해';a.links=[problem.id];a.stage='ready';const prepared=formSubmission(a),next={id:'n',uid:'u',roundId:'r',revision:1,content:prepared.answer,preparation:prepared.preparation,agenda:card,decision:{status:'accepted'}};
 const result=sharedGraph({...opening,sharedMappings:[base,next]},'problem-solving');assert.ok(result.edges.some(e=>e.from==='purpose:n'&&e.to===problem.id&&e.relation==='motivates'));assert.ok(!result.edges.some(e=>e.from===problem.id&&e.to==='purpose:n'));
 const added=sharedGraph({...opening,map:{nodes:{'added:r':{role:'importance',content:'추가 이유',from:[],to:[problem.id]}}}},'problem-solving');assert.ok(added.edges.some(e=>e.from==='added:r'&&e.relation==='motivates'));
});

test('editing excluded preparation items shows them as excluded and keeps the saved values untouched',async()=>{
 const opening={phase:'active',schema:'purpose-v1',requirements:{revision:2,items:{goal:'required',importance:'later',solution:'later'}},answers:[],mappings:[]},before=structuredClone(opening),f=await projectFixture(opening);
 await f.click('project-tab','sessions');await f.click('requirements-edit');assert.match(f.app.innerHTML,/aria-label="게임을 만들 방법 \/ 제외" checked/);
 f.handlers.change({target:{name:'importance',value:'required',closest:()=>null,matches:selector=>selector==='[data-preparation-item]'}});assert.match(f.scopeSummary.innerHTML,/필수 2개 \/ 권장 0개 \/ 제외 1개/);assert.match(f.scopeSummary.innerHTML,/mode-later[\s\S]*게임을 만들 방법/);assert.deepEqual(opening,before);
});
test('solution elaboration keeps old snapshots and offers whole-solution judgment in the meeting',async()=>{
 const agenda={id:'detail:s',targetId:'s',source:'투표로 회의 시간을 정한다',topology:'solution-details-v2',roles:['technology','technologyReason','difference','flow','effect'],modes:{technology:'required',technologyReason:'optional',difference:'optional',flow:'optional',effect:'optional'}};
 const d=currentFormDraft(null,null,agenda),handlers={},root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>({focus(){}}),addEventListener:(event,fn)=>listen(handlers,event,fn)};
 mountPreparationForm(root,d,{t:(x,v)=>v?x.replace(/\{(\w+)\}/g,(_,k)=>v[k]):x,icon:()=>'',esc:String,agenda,save:async()=>({answer:{revision:1}}),preview:()=>{}});
 assert.match(root.innerHTML,/elab-anchor[\s\S]*투표로 회의 시간을 정한다/);assert.match(root.innerHTML,/data-preparation-field="technology"/);assert.doesNotMatch(root.innerHTML,/data-preparation-field="flow"|question-group/,'optional items wait until someone adds them');
 const click=dataset=>handlers.click({target:{closest:selector=>selector==='[data-preview-pick]'?null:{dataset}}});
 await click({preparationAction:'elab-add',role:'flow'});assert.match(root.innerHTML,/data-preparation-field="flow" data-index="0"/);
 await click({preparationAction:'page-remove',role:'flow',answerIndex:'0'});assert.doesNotMatch(root.innerHTML,/data-preparation-field="flow"/);
 d.fields.technology='Firebase';d.extras.technology=['BERT'];await click({preparationAction:'elab-add',role:'technologyReason',parent:'1'});
 assert.deepEqual(d.parents.technologyReason,[1]);const html=root.innerHTML,bert=html.indexOf('>BERT<');assert.ok(html.indexOf('data-preparation-field="technologyReason"')>bert,'the card sits under the technology it came from');
 d.fields.technologyReason='문장 분류';d.fields.difference='판단 맥락';d.stage='ready';const input=formSubmission(d);
 const meeting={id:'m',phase:'active',revision:1,requirements:{items:agenda.modes},candidates:[{id:'e',uid:'member',revision:1,content:input.answer,preparation:input.preparation,agenda}],decisions:{'purpose:e':{status:'accepted',reason:''}},notes:{}};
 const nodes=meetingGraph(meeting).nodes.filter(n=>n.id!=='purpose:e');assert.ok(nodes.length>=3);assert.ok(nodes.every(n=>!n.decision),'the first node does not decide the others');
 const focus=meetingFocus(meeting,'s',true);assert.ok(focus.model.nodes.some(n=>n.id==='s'&&n.context));
 const view=renderMeeting({meeting,members:[{uid:'member',name:'작성자'}],uid:'owner',owner:true,selected:'s',drafts:{},t:(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:String,icon:()=>''});
 assert.match(view,/meeting-document-panel/);assert.match(view,/해결법: 투표로/);assert.doesNotMatch(view,/value="alternative"|meeting-check/);assert.doesNotMatch(view,/A안/);assert.match(view,/value="deferred"[^>]*><span>다음에 정하기/,'a card can be left for a follow-up');
});

test('saving private own contacts never copies them into the team directory',async()=>{
 const self={name:'본인 이름',email:'hidden@example.test',github:'hidden-git',phone:'010-8888-7777',studentId:'20998877',visibility:{name:true,email:false,github:false,phone:false,studentId:false}};
 const f=await projectFixture(undefined,'owner',{call:async(action)=>{assert.equal(action,'profile.save');return {profile:self};}});
 await f.click('settings');await f.submitProject('settings',self);await f.click('project-tab','settings');
 const directory=f.app.innerHTML.slice(f.app.innerHTML.indexOf('class="team-directory"'));
 for(const key of ['email','github','phone','studentId'])assert.ok(!directory.includes(self[key]),key);assert.match(directory,/본인 이름/);
 await f.click('settings');assert.match(f.app.innerHTML,/hidden@example.test/,'own settings retain the private values');
});

test('project settings rename the project through its revision and update the heading',async()=>{
 const f=await projectFixture(undefined,'owner',{call:async(action,input)=>{assert.equal(action,'projects.rename');assert.equal(input.expectedRevision,6);assert.equal(input.name,'새 팀 제목');return {project:{id:'project',name:input.name,ownerId:'owner',projectType:'game',accessRevision:7}};}});
 await f.click('project-tab','settings');assert.match(f.app.innerHTML,/name="projectName" maxlength="100"/);assert.match(f.app.innerHTML,/data-project-name-unsaved/);assert.match(f.app.innerHTML,/form="project-name-form" class="primary">변경 저장/);assert.doesNotMatch(f.app.innerHTML,/>이름 변경<\/button>/);await f.submitProject('project-name',{projectName:'새 팀 제목'});assert.match(f.app.innerHTML,/<h1[^>]*>새 팀 제목<\/h1>/);assert.match(f.app.innerHTML,/data-workspace-form="project-name" data-revision="7"/);
 const member=await projectFixture(undefined,'member');await member.click('project-tab','settings');assert.match(member.app.innerHTML,/name="projectName"[^>]*readonly/);assert.doesNotMatch(member.app.innerHTML,/>이름 변경<\/button>/);
});


test('cancelling a node editor ignores focusout caused by replacing the page',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'Original problem',effect:'Expected change'});d.stage='ready';const saved=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'a',uid:'owner',content:saved.answer,preparation:saved.preparation,decision:{status:'accepted'}}]},id=sharedGraph(opening,'problem-solving').nodes.find(n=>n.content==='Original problem').id;
 let record=false,fire=false,renders=0,blur;const editor={dataset:{mapEditor:id},value:'Original problem'};
 const f=await projectFixture(opening,'owner',{onPaint:handlers=>{if(record)renders++;if(fire){fire=false;blur=handlers.focusout({target:editor});}}});await f.click('map-edit',undefined,id);
 record=true;fire=true;f.handlers.keydown({target:editor,key:'Escape',preventDefault(){}});await blur;
 assert.equal(renders,1);assert.doesNotMatch(f.app.innerHTML,/data-map-editor=/);assert.ok(!f.calls.includes('map.edit'));
});

test('first problem discussions open with the default scope, and the schedule offers no discussion to start',async()=>{
 const items=formPreparationItems(null,FORM_TOPOLOGY),goal=newGoal('proposal','plan:'+randomUUID()),opening={phase:'preparing',schema:'purpose-v1',requirements:{revision:2,topology:FORM_TOPOLOGY,items},answers:[],mappings:[],board:{revision:1,events:[],conditions:[],goals:[goal],focusGoalId:goal.id}};let goals;
 const f=await projectFixture(opening,'owner',{projectType:'problem-solving',onGoals:props=>goals=props});await f.click('project-tab','board');assert.equal(goals.prepare,undefined,'discussions are recommended in 논의, not started from 일정');assert.doesNotMatch(f.app.innerHTML,/다음 할 일|data-route-begin/);await f.click('project-tab','sessions');
 assert.doesNotMatch(f.app.innerHTML,/data-preparation-item|start-first-discussion/);await new Promise(r=>setImmediate(r));
 const sent=f.inputs.at(-1);assert.equal(sent.action,'projects.start');assert.equal(sent.input.expectedRevision,2);assert.equal(sent.input.method,'form');for(const [id,mode] of Object.entries(sent.input.items))assert.equal(mode,items[id],id);assert.ok(!f.calls.some(a=>a==='agendas.start'));assert.match(f.app.innerHTML,/data-first-session/);
});

test('the 향후 논의 보기 switch is out of the idea map (2026-11-21, user: "향후 논의 보기가 지금은 별 의미 없어졌으니 일단 빼놓자")',async()=>{
 const f=await projectFixture({schema:'purpose-v1',answers:[],map:{nodes:{'added:p':{role:'problem',content:'팀원이 결정을 놓친다',from:[],to:[],by:'owner'}}}});await f.click('project-tab','ideas');assert.doesNotMatch(f.app.innerHTML,/data-workspace-action="future-toggle"|향후 논의 보기/);
});

test('PDF import buttons and week/date guidance are localized in every supported interface language',()=>{
 const l=localeFixture(),keys=['PDF에서 가져오기','1주차 시작일','날짜 대신 주차로만 적힌 일정이 {n}개 있어요. 1주차 시작일을 정하면 날짜로 바꿔요.'];
 for(const lang of ['en','zh','ja']){l.setLanguage(lang);for(const key of keys)assert.notEqual(l.t(key,{n:3}),key.replace('{n}','3'));assert.ok(l.t('{m}월',{m:11}).includes('11'));}
});

test('future discussion cards drag independently and retain their position when the projection reopens',()=>{
 const model={nodes:[{id:'a',role:'problem'},{id:'f',kind:'future-discussion',futureAgenda:{}}],edges:[{from:'a',to:'f',future:true,direction:'right'}]},positions={},handlers={};
 const cards=model.nodes.map(n=>({dataset:{cloudNode:n.id},style:{},offsetHeight:100,classList:{contains:k=>k==='future-discussion'&&n.id==='f'},getAttribute:()=>false,setPointerCapture(){}}));
 const stage={style:{},querySelectorAll:()=>cards,querySelector:()=>({setAttribute(){},querySelector:()=>({innerHTML:''})})},root={querySelectorAll(){},querySelector:()=>stage,addEventListener:(name,fn)=>listen(handlers,name,fn)};
 mountOpeningGraph(root,model,positions);const original={...positions.a},future={...positions.f};handlers.pointerdown({preventDefault(){},button:0,clientX:0,clientY:0,pointerId:1,target:{closest:q=>q==='[data-cloud-node]'?cards[1]:null}});handlers.pointermove({buttons:1,clientX:90,clientY:60});handlers.pointerup({type:'pointerup'});
 assert.deepEqual(positions.a,original);assert.equal(positions.f.x,future.x+90);assert.equal(positions.f.y,future.y+60);const translated=mountOpeningGraph(root,model,positions,{shared:true});assert.equal(parseFloat(cards[1].style.left),future.x+90);translated.remeasure(true);handlers.pointerdown({preventDefault(){},button:0,clientX:0,clientY:0,pointerId:2,target:{closest:q=>q==='[data-cloud-node]'?cards[1]:null}});handlers.pointermove({buttons:1,clientX:20,clientY:0});handlers.pointerup({type:'pointerup'});assert.equal(positions.f.x,future.x+110,'translated shared maps publish an explicit manual move too');
});

test('preparation toolbar groups agenda and scope actions, and a member sees a normal start label',async()=>{
 const agenda={id:'detail:s',title:'해결법 구체화',role:'technology',topology:'solution-details-v2',targetId:'s',source:'팀의 공동 작업 공간',modes:{technology:'required',mechanism:'optional'}};
 const opening={schema:'purpose-v1',phase:'active',answers:[],mappings:[],sharedMappings:[],agendas:[agenda],agenda,requirements:{revision:1,items:agenda.modes},preparations:[{uid:'member',stage:'ready',revision:1,agendaId:agenda.id}],meeting:{id:'m',phase:'preparing',revision:2,candidates:[],decisions:{}}};
 const f=await projectFixture(opening,'member',{projectType:'problem-solving'});await f.click('project-tab','sessions');
 const toolbar=f.app.innerHTML.match(/<header class="preparation-toolbar">[\s\S]*?<\/header>/)?.[0];assert.ok(toolbar);assert.match(toolbar,/팀이 함께 준비해요[\s\S]*meeting-agendas[\s\S]*agenda-scope/);assert.match(f.app.innerHTML,/data-workspace-action="meeting-start">회의 시작하기/);assert.doesNotMatch(f.app.innerHTML,/회의 다시 시작|data-meeting-notice/);
});

test('empty difference slots disappear while written difference claims and other slots stay',()=>{
 const model={nodes:[{id:'p',role:'solution',content:'방법'},{id:'empty',role:'difference',temporary:true},{id:'written',role:'difference',content:'기존과 다른 점'},{id:'effect',role:'effect',temporary:true}],edges:[{from:'p',to:'empty'},{from:'p',to:'written'},{from:'p',to:'effect'}]};
 dedupeGaps(model);assert.deepEqual(model.nodes.map(n=>n.id),['p','written','effect']);assert.ok(model.edges.every(e=>e.to!=='empty'));
});

test('preparation topics live in the left flow and no mind-map choice is offered',async()=>{
 const agendas=[{id:'a',title:'문제정의',role:'problem',source:'첫 문제'},{id:'b',title:'효과 검증',role:'verification',source:'기대 변화'}],opening={schema:'purpose-v1',phase:'active',answers:[],mappings:[],agendas,agenda:agendas[0],requirements:{items:{problem:'required'}}};
 const f=await projectFixture(opening,'member',{projectType:'problem-solving'});await f.click('project-tab','sessions');
 assert.match(f.app.innerHTML,/discussion-flow[\s\S]*agenda-rail[\s\S]*<\/aside><div class="discussion-content">/);assert.doesNotMatch(f.app.innerHTML,/class="agenda-strip"/);await f.click('preparation-agenda',undefined,'b');assert.match(f.app.innerHTML,/aria-current="page" data-workspace-action="preparation-agenda" data-id="b"/);
 for(const method of ['form','mindmap']){const initial=await projectFixture({schema:'purpose-v1',phase:'preparing',answers:[],mappings:[],requirements:{items:formPreparationItems(),method}},'member',{projectType:'problem-solving'});await initial.click('project-tab','sessions');assert.doesNotMatch(initial.app.innerHTML,/마인드맵으로 적기|method-option|scope-method/);await new Promise(r=>setImmediate(r));assert.equal(initial.inputs.at(-1).input.method,method,'the saved method is kept');}
});

test('first problem-solving scope lists items by how often READMEs carry them, folds all but three and offers exclude',async()=>{
 const opening={phase:'active',schema:'purpose-v1',requirements:{revision:1,items:{problem:'required',importance:'required',effect:'required',solution:'optional',difference:'later'}},answers:[],mappings:[]};
 const f=await projectFixture(opening,'owner',{projectType:'problem-solving'});await f.click('project-tab','sessions');await f.click('requirements-edit');
 const html=f.app.innerHTML,at=id=>html.indexOf(`id="scope-${id}"`),fold=html.indexOf('<details class="scope-more">');
 assert.ok(['solution','effect','feasibility'].every(id=>at(id)>0&&at(id)<fold),'top three stay open');
 assert.ok(at('solution')<at('effect')&&at('effect')<at('feasibility'));
 assert.ok(['audience','difference'].every(id=>at(id)>fold),'the rest fold');assert.equal(at('reality'),-1,'a retired item is not offered');assert.equal(at('importance'),-1,'locked items are not choices');
 assert.match(html,/다른 항목 2개/);assert.match(html,/name="difference" value="later"[^>]*checked/);
});
test('the 논의 deck lists every candidate without a recommendation view and can start a meeting without an agenda',async()=>{
 const {renderAgendaDeck}=await import('../public/agenda-deck.mjs');
 const cards=[{id:'a',title:'추천된 안건',recommended:true,source:'s',question:'q'},{id:'b',title:'직접 고를 안건',source:'s',question:'q'}];
 const html=renderAgendaDeck({cards,owner:true,opening:{},t:x=>x,esc:String,icon:()=>''});
 assert.doesNotMatch(html,/agendas-recommend|agenda-view-recommended|weight-triangle|추천 이유/);assert.match(html,/직접 고를 안건/);assert.match(html,/추천된 안건/);
 assert.match(html,/data-workspace-action="meeting-start">\s*안건 없이 회의 시작하기/);
 assert.doesNotMatch(renderAgendaDeck({cards,owner:true,editing:true,opening:{},t:x=>x,esc:String,icon:()=>''}),/안건 없이 회의 시작하기/,'not while changing the agendas of a started meeting');
});
test('a new card never lands on a card the team placed, whatever order they come in',async()=>{
 const {layoutOpeningGraph}=await import('../public/workspace-graph.mjs');
 const {positions}=layoutOpeningGraph({nodes:[{id:'new',kind:'future-discussion'},{id:'moved',kind:'element',role:'feature'}],edges:[]},{moved:{x:44,y:44}});
 const a=positions.get('new'),b=positions.get('moved');assert.deepEqual([b.x,b.y],[44,44]);
 assert.ok(!(a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height),'cards overlap');
});

test('the AI tab defaults to connections and leaves context proposals in discussion',async()=>{
 const work={records:[{id:'a'.repeat(24),by:'owner',agent:'Claude Code',summary:'음성 주문 구현',createdAt:1,artifacts:[{url:'https://example.test/pr/1'}],items:[{type:'claim',decision:'x',relation:'implements',text:'',status:'applied'},{type:'claim',decision:'x',relation:'replaces',text:'Google STT로 바꾸자',status:'open'}]}],conflicts:{},summary:{records:1,implemented:1,open:1,conflicts:0},tokens:[{id:'t1',label:'내 Claude',write:true,createdAt:1}],team:[{id:'t2',uid:'member',label:'준호 Codex',write:false,createdAt:2,lastUsedAt:Date.now()-120000},{id:'t1',uid:'owner',label:'내 Claude',write:true,createdAt:1}]};
 const f=await projectFixture({question:'질문',answers:[],work},'owner',{lobby:true,projectType:'problem-solving'});await f.click('project-tab','ai');
 assert.match(f.app.innerHTML,/팀 연결/);assert.doesNotMatch(f.app.innerHTML,/올라온 작업|확인 대기|<span>구현됨|data-id="work"/);
 await f.click('project-tab','sessions');assert.match(f.app.innerHTML,/lobby-start/);assert.doesNotMatch(f.app.innerHTML,/data-workspace-action="work-decide"/);
});

test('a node shows the AI work that implemented it, with its link',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:4,edits:{},memos:{},removals:{},nodes:{}}};
 const id=openingGraph(opening,'problem-solving').nodes.find(n=>n.content==='회의가 길다').id;opening.map.implemented={[id]:[{summary:'회의 타이머 구현',url:'https://example.test/pr/2'},{summary:'나쁜 링크',url:'javascript:alert(1)'}]};
 const f=await projectFixture(opening,'owner');await f.click('project-tab','ideas');await f.click('graph-node',undefined,id);
 const panel=f.app.innerHTML.slice(f.app.innerHTML.indexOf('cloud-map-inspector'));assert.match(panel,/inspector-ai-work/);assert.match(panel,/회의 타이머 구현/);assert.match(panel,/href="https:\/\/example.test\/pr\/2"/);assert.doesNotMatch(panel,/javascript:alert/);
});
test('an MCP sign-in request creates one personal connection without picking a project',async()=>{
 const rid='d'.repeat(32),seen=[];
 const f=await creationFixture(async input=>{seen.push(input);return input.projectId||input.deny?{redirect:'http://localhost:7777/cb?code=x'}:{client:'Claude Code',redirectHost:'localhost:7777',write:true};},false,undefined,[{id:'p'.repeat(32),name:'음성 주문'}],`?mcp_authorize=${rid}`);
 await new Promise(r=>setImmediate(r));
 assert.match(f.app.innerHTML,/Claude Code/);assert.match(f.app.innerHTML,/localhost:7777/);assert.match(f.app.innerHTML,/<input type="hidden" name="projectId" value="follow">/);assert.doesNotMatch(f.app.innerHTML,/<input type="radio" name="projectId"/);assert.match(f.app.innerHTML,/Claude Code를 팀 프로젝트에 연결할까요/);assert.match(f.app.innerHTML,/mcp-pair-mark is-claude/);assert.match(f.app.innerHTML,/작업 결과를 올려요/);
 await f.handlers.submit({preventDefault(){},target:{closest:()=>({dataset:{workspaceForm:'mcp-approve'},values:{projectId:'follow',write:'on'},querySelector:()=>({}),querySelectorAll:()=>[]})}});
 assert.equal(JSON.stringify(seen.at(-1)),JSON.stringify({requestId:rid,projectId:'follow',write:true}));assert.equal(f.destinations.at(-1),'http://localhost:7777/cb?code=x');
});
test('approving in a window that can open another sends the code there and shows the project link here',async()=>{
 const rid='e'.repeat(32),opened=[];globalThis.open=()=>{const w={location:null,close(){w.closed=true;}};opened.push(w);return w;};
 try{
 const f=await creationFixture(async input=>input.projectId?{redirect:'http://localhost:7777/cb?code=x'}:{client:'Claude Code (tmgo)',redirectHost:'localhost:7777',write:true},false,undefined,[{id:'p'.repeat(32),name:'음성 주문'}],`?mcp_authorize=${rid}`);
 await new Promise(r=>setImmediate(r));
 await f.handlers.submit({preventDefault(){},target:{closest:()=>({dataset:{workspaceForm:'mcp-approve'},values:{projectId:'p'.repeat(32),write:'on'},querySelector:()=>({}),querySelectorAll:()=>[]})}});
 assert.equal(opened[0].location,'http://localhost:7777/cb?code=x','the tool gets its code in the other window');assert.equal(f.destinations.length,0,'this page stays');
 assert.match(f.app.innerHTML,/Claude Code 연결을 승인했어요/);assert.match(f.app.innerHTML,/href="\?workspace=p{32}&amp;tab=ai"|href="\?workspace=p{32}&tab=ai"/);assert.match(f.app.innerHTML,/<strong>음성 주문<\/strong>/);
 }finally{delete globalThis.open;}
});
test('empty AI work shows team connections, setup, and commands for the selected tool',async()=>{
 const f=await projectFixture({question:'질문',answers:[],work:{records:[],conflicts:{},summary:{},tokens:[]}});await f.click('project-tab','ai');
 const html=f.app.innerHTML;
 assert.match(html,/class="ai-nav"[\s\S]*data-id="tools" aria-current="page"[\s\S]*data-id="team-setup"/);
 assert.doesNotMatch(html,/data-id="github"/);
 assert.doesNotMatch(html,/data-id="work"|ai-tally|ai-setup-dialog|아직 올라온 작업이 없어요/);
 assert.match(html,/내 AI 연결하기/);assert.doesNotMatch(html,/팀 AI 연결|누가 어떤 AI를 사용하는지/);
 assert.equal((html.match(/data-workspace-action="ai-client"/g)||[]).length,4,'personal setup is available in the project');
 await f.click('ai-client',undefined,'codex');
 assert.match(f.app.innerHTML,/codex mcp login tmgo/);
 await f.click('ai-client',undefined,'claude');
 await f.click('open-ai-settings');{const html=f.app.innerHTML;
 assert.equal((html.match(/data-workspace-action="ai-client"/g)||[]).length,4,'three guided AI tools and the generic MCP connector');
 assert.match(html,/data-workspace-action="ai-client" data-id="claude" aria-pressed="true"/);
 assert.match(html,/연결 프롬프트 복사/);
 assert.doesNotMatch(html,/내가 쓰는 Claude Code나 Codex|아직 연결한 AI가 없어요/);
 assert.match(html,/settings-legal[^]*href="\.\/privacy\.html"/);
 assert.doesNotMatch(html,/설정 최신으로 맞추기|업데이트 프롬프트 복사/);
 assert.match(html,/<details class="ai-client-manual"><summary>직접 설정하기<\/summary>\s*<p/,'manual setup is folded away for a tool that signs in');assert.doesNotMatch(html,/ai-setup-steps/);
 assert.match(html,/data-workspace-action="copy-code" data-value="curl -fsSL https:\/\/team-project-must-go-on.web.app\/setup.sh \| sh"/);
 assert.match(html,/class="ai-prompt"><pre>[^<]*claude plugin marketplace add https:\/\/team-project-must-go-on.web.app\/marketplace.json --scope project\nclaude plugin install tmgo@tmgo --scope project/);
 assert.match(html,/class="ai-prompt"><pre>[^<]*버전이 더 낮을 때만[^<]*\.claude\/settings\.local\.json\n[^<]*팀이 고른 AI 설정을 직접 연결한 폴더에 적용해[^<]*팀 AI 설정은 AI 연결 탭에서 직접 연결한 프로젝트 폴더에만 적용해/,'one prompt sets up the whole repository: the runner applies the team setup itself');assert.doesNotMatch(html,/팀플 설정을 적용해 줘|코드 고치기/,'nothing is left to say to the AI afterwards');
 assert.match(html,/<img class="ai-tool-mark" src="\.\/codex-mark\.png" alt=""/);
 assert.match(html,/<img class="ai-tool-mark" src="\.\/antigravity-mark\.svg" alt=""/);
 assert.match(html,/irm https:\/\/team-project-must-go-on.web.app\/setup.ps1 \| iex/);
 const count=f.inputs.filter(x=>x.action==='mcp.mine').length;
 await f.click('ai-client',undefined,'codex');
 assert.equal(f.inputs.filter(x=>x.action==='mcp.mine').length,count);
 assert.match(f.app.innerHTML,/data-workspace-action="ai-client" data-id="codex" aria-pressed="true"/);
 assert.match(f.app.innerHTML,/<details class="ai-client-manual"[^>]*><summary>MCP만 연결하기<\/summary>\s*<ol/);
 assert.match(f.app.innerHTML,/codex mcp add tmgo --url https:\/\/team-project-must-go-on.web.app\/mcp/);
 assert.match(f.app.innerHTML,/codex mcp login tmgo/);
 assert.match(f.app.innerHTML,/<a class="button-link" href="\.\/plugins\/tmgo-codex\.zip" download>/);
 assert.match(f.app.innerHTML,/data-value="[^"]*codex plugin marketplace add \.\ncodex plugin add tmgo@tmgo-codex[^"]*">[^<]*<span data-copy-icon><\/span>연결 프롬프트 복사/);
 await f.click('ai-client',undefined,'antigravity');
 assert.match(f.app.innerHTML,/<details class="ai-client-manual"[^>]*><summary>MCP만 연결하기<\/summary>\s*<ol/);
 assert.match(f.app.innerHTML,/"serverUrl": "https:\/\/team-project-must-go-on.web.app\/mcp"/);
 assert.match(f.app.innerHTML,/data-value="[^"]*\.agents\/plugins\/tmgo[^"]*tmgo-antigravity\.zip[^"]*get_context[^"]*">[^<]*<span data-copy-icon><\/span>연결 프롬프트 복사/);
 assert.doesNotMatch(f.app.innerHTML,/tmgo_team을 인증|Installed에서 tmgo를 열고 Sign in/,'the chat uses the runner\'s approval: no second sign-in');
 assert.match(f.app.innerHTML,/채팅에서도 같은 연결/);
 assert.match(f.app.innerHTML,/<a class="button-link" href="\.\/plugins\/tmgo-antigravity\.zip" download>/);
 }});
test('other AI tools copy the server address first and receive a one-time authorization value',async()=>{
 const f=await projectFixture({question:'질문',answers:[],work:{records:[],tokens:[]}},'owner',{call:()=>({token:'tmgo_fixture',id:'fixture'})});
 await f.click('project-tab','ai');await f.click('ai-client',undefined,'other');
 assert.match(f.app.innerHTML,/data-value="https:\/\/team-project-must-go-on\.web\.app\/mcp"[^>]*>.*주소 복사/);
 assert.doesNotMatch(f.app.innerHTML,/id="mcp-connection-project"/,'a personal token does not require choosing a project');
 assert.match(f.app.innerHTML,/data-value="[^"]*Streamable HTTP[^"]*">[^<]*<span data-copy-icon><\/span>연결 프롬프트 복사/);
 assert.match(f.app.innerHTML,/<div class="ai-token-options">[\s\S]*data-workspace-form="mcp-token-create"/);
 await f.submitProject('mcp-token-create',{label:'Cursor',where:'personal',projectId:'p'.repeat(32)});
 const request=f.inputs.find(x=>x.action==='mcp.mine'&&x.input.op==='create');
 assert.equal(request.input.label,'Cursor');assert.equal(request.input.write,false);assert.equal(request.input.projectId,undefined);
 assert.match(f.app.innerHTML,/<div class="ai-token-options">[\s\S]*data-value="Bearer tmgo_fixture"/);
 assert.doesNotMatch(f.app.innerHTML,/<summary>GitHub Actions<\/summary>|토큰만 복사/);
 await f.click('ai-client',undefined,'claude');await f.click('ai-client',undefined,'other');
 assert.doesNotMatch(f.app.innerHTML,/tmgo_fixture/,'the one-time value goes away once I look elsewhere');
});
test('team setup shows how to apply the current catalog and distinguishes waiting from confirmed',async()=>{
 const work={records:[],tokens:[],aiAllowed:false,canSend:false,setupUpdate:{selected:[],applied:false}};
 const f=await projectFixture({question:'질문',answers:[],work},'owner',{call:()=>({connections:[],projects:[]})});
 await f.click('project-tab','ai');await f.click('ai-panel',undefined,'team-setup');
 assert.match(f.app.innerHTML,/disabled>적용하기<\/button>/);
 assert.match(f.app.innerHTML,/내 AI 접근을 켜야 적용할 수 있어요/);
 await f.click('team-setup-tab',undefined,'harness');
 assert.match(f.app.innerHTML,/MCP Inspector[\s\S]*#MCP[\s\S]*#호출검사[\s\S]*연결 오류/);
 assert.doesNotMatch(f.app.innerHTML,/PaperOrchestra/,'PaperOrchestra is no longer offered');
 await f.click('team-setup-tab',undefined,'skill');assert.match(f.app.innerHTML,/Visual Explainer[\s\S]*#흐름 그림/);
 work.setupUpdate.selected=['paper-orchestra'];await f.click('team-setup-tab',undefined,'harness');assert.match(f.app.innerHTML,/PaperOrchestra/,'a team that chose it still sees it');work.setupUpdate.selected=[];
 work.aiAllowed=work.canSend=true;
 const open=async()=>{await f.click('ai-panel',undefined,'tools');await f.click('ai-panel',undefined,'team-setup');};
 await open();assert.match(f.app.innerHTML,/data-workspace-action="team-setup-update">적용하기/);
 work.setupUpdate.changes={rules:false,added:['inspector'],removed:[],updated:[]};
 await open();assert.match(f.app.innerHTML,/변경 적용하기/);assert.match(f.app.innerHTML,/추가된 도구 MCP Inspector/);
 work.setupUpdate.pending=true;
 await open();assert.match(f.app.innerHTML,/팀플 설정을 적용해 줘/);assert.doesNotMatch(f.app.innerHTML,/data-workspace-action="team-setup-update"/);
 work.setupUpdate.pending=false;work.setupUpdate.applied=true;
 await open();assert.match(f.app.innerHTML,/이 버전 적용 확인됨/);assert.match(f.app.innerHTML,/다시 적용하기/);
});
test('AI work offers team connections and setup without the retired GitHub integration',async()=>{
 for(const uid of ['owner','teammate']){
  const f=await projectFixture({question:'질문',answers:[],work:{records:[],tokens:[],github:{connectedAt:1}}},uid);
  await f.click('project-tab','ai');
  assert.match(f.app.innerHTML,/data-workspace-action="ai-panel" data-id="tools"/);
  assert.match(f.app.innerHTML,/data-workspace-action="ai-panel" data-id="team-setup"/);
  assert.doesNotMatch(f.app.innerHTML,/data-id="github"|github-hook|PR과 이슈|COPILOT_MCP_TMGO_AUTH|연결 정보 받기/);
  await f.click('ai-panel',undefined,'github');
  assert.match(f.app.innerHTML,/class="ai-personal-setup"/,'an old panel choice falls back to the connection screen');
  assert.doesNotMatch(f.app.innerHTML,/github-hook|Payload URL|웹훅|설정 프롬프트 복사/);
 }
});
test('the meeting room lists AI 작업 proposals under 정할 것; picking one shows the decision now beside the proposal and the choices',async()=>{
 const content='목표 이유',preparation={schema:'purpose-v1',stage:'ready',spans:[{label:'goal',start:0,end:2}],statement:'팀의 방향',reason:''},candidate={id:'frozen',uid:'member',content,revision:3,preparation};
 const meeting={id:'meeting',phase:'active',revision:2,question:'질문',requirements:{items:preparationItems()},candidates:[candidate],decisions:{'purpose:frozen':{status:'accepted'}},notes:{}};
 const tt=(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
 const html=renderMeeting({meeting,members:[],uid:'owner',owner:true,drafts:{},aiList:'<section class="meeting-ai">AI</section>',t:tt,esc:String,icon:()=>''});
 const bar=html.slice(html.indexOf('meeting-tabs'),html.indexOf('meeting-board'));assert.match(bar,/정할 것/);assert.match(bar,/meeting-ai/);
 assert.match(renderMeeting({meeting,members:[],uid:'owner',owner:true,drafts:{},confirming:true,wrapStep:2,map:'',t:tt,esc:String,icon:()=>''}),/채택한 결정 1개는 팀원 AI가 다음 작업부터 따라요/);
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[],mappings:[],meeting,map:{revision:1,edits:{},memos:{},removals:{},nodes:{'added:t':{role:'solution',content:'음성으로 주문한다',from:[],to:[],by:'owner'}}},
  work:{records:[{id:'w'.repeat(24),by:'owner',agent:'Claude Code',summary:'음성 인식 교체',createdAt:1,artifacts:[{url:'https://example.test/pr/3'}],items:[{type:'claim',decision:'added:t',relation:'changes',text:'버튼으로 주문한다',status:'open'},{type:'claim',decision:'added:t',relation:'implements',status:'applied'}]}],conflicts:{},summary:{},tokens:[]}};
 const f=await projectFixture(opening,'owner');await f.click('project-tab','sessions');
 assert.match(f.app.innerHTML,/AI 작업 제안 <span>1<\/span>/);assert.doesNotMatch(f.app.innerHTML,/meeting-ai-compare/);
 await f.click('meeting-ai',undefined,'w'.repeat(24)+'|0');
 const box=f.app.innerHTML.slice(f.app.innerHTML.indexOf('meeting-ai-compare'));assert.match(box,/음성으로 주문한다/);assert.match(box,/버튼으로 주문한다/);assert.match(box,/data-id="w{24}\|0\|adopt"/);assert.match(box,/href="https:\/\/example.test\/pr\/3"/);
});
test('in the meeting room an AI proposal opens in the middle pane, not squeezed into the list: question in full, options as buttons, who sent it',async()=>{
 const meeting={id:'m',phase:'active',revision:1,question:'질문',requirements:{items:preparationItems()},candidates:[],decisions:{},notes:{}};
 const opening={schema:'purpose-v1',phase:'active',answers:[],sharedMappings:[],mappings:[],meeting,map:{revision:1,edits:{},memos:{},removals:{},nodes:{'added:t':{role:'solution',content:'음성으로 주문한다',from:[],to:[],by:'owner'}}},
  work:{records:[{id:'w'.repeat(24),by:'owner',agent:'Claude Code',summary:'주문 화면',createdAt:1,artifacts:[],items:[{type:'choice',text:'받을 시간 범위는 몇 시부터 몇 시까지인가?',reason:'결정에 범위가 없다',options:['11:00~14:00','11:30~13:30'],status:'open'}]}],conflicts:{},summary:{},tokens:[]}};
 const f=await projectFixture(opening,'owner',{projectType:'problem-solving',lobby:true});await f.click('project-tab','sessions');
 await f.click('meeting-ai',undefined,'w'.repeat(24)+'|0');
 const focus=f.app.innerHTML.slice(f.app.innerHTML.indexOf('proposal-focus'));assert.match(focus,/<h3>받을 시간 범위는 몇 시부터 몇 시까지인가\?<\/h3>/);assert.match(focus,/data-id="w{24}\|0\|adopt\|1">11:30~13:30/);assert.match(focus,/결정에 범위가 없다/);assert.match(focus,/Claude Code/);
 assert.doesNotMatch(f.app.innerHTML,/meeting-ai-compare/,'nothing opens inside the narrow list');
});
test('during a meeting, a live activity change re-reads the project (no empty form controller stops the refresh)',async()=>{
 const meeting={id:'m',phase:'active',revision:1,question:'질문',requirements:{items:preparationItems()},candidates:[],decisions:{},notes:{}};
 const opening={schema:'purpose-v1',phase:'active',answers:[],sharedMappings:[],mappings:[],meeting,map:{revision:0,edits:{},memos:{},removals:{},nodes:{}},work:{revision:1,records:[],conflicts:{},summary:{},tokens:[]}};
 const f=await projectFixture(opening,'owner',{projectType:'problem-solving'});await f.click('project-tab','sessions');
 const before=f.calls.length;f.live().activity({roundId:'',meetingId:'m',meetingPhase:'active',meetingRevision:1,scopeRevision:opening.requirements?.revision||0,mapRevision:0,sharedRevision:0,workRevision:2});
 await new Promise(r=>setTimeout(r,400));
 assert.deepEqual([...f.calls.slice(before)],['projects.get'],'new AI work makes the open meeting re-read the project');
});
test('a rewritten node shows its earlier decisions, newest first, with who and when',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:4,edits:{},memos:{},removals:{},nodes:{}}};
 const id=openingGraph(opening,'problem-solving').nodes.find(n=>n.content==='회의가 길다').id;
 opening.map.log=[{id:'a',at:1,by:'owner',type:'node.edit',before:{id,content:'처음 글'},after:{id,content:'둘째 글'}},{id:'b',at:2,by:'owner',type:'node.edit',work:'w',before:{id,content:'둘째 글'},after:{id,content:'회의가 길다'}}];
 const f=await projectFixture(opening,'owner');await f.click('project-tab','ideas');await f.click('graph-node',undefined,id);
 const panel=f.app.innerHTML.slice(f.app.innerHTML.indexOf('inspector-earlier'));assert.match(panel,/이전 결정 <span>2<\/span>/);assert.ok(panel.indexOf('둘째 글')<panel.indexOf('처음 글'),'newest first');assert.match(panel,/AI 작업을 채택/);
});
test('upkeep cards show on the map toolbar and in the node panel, with keep as is',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:4,edits:{},memos:{},removals:{},nodes:{}}};
 const id=openingGraph(opening,'problem-solving').nodes.find(n=>n.content==='회의가 길다').id;opening.upkeep=[{key:`changed:${id}:5`,kind:'changed',nodeId:id}];
 let sent;const f=await projectFixture(opening,'owner',{call:async(action,input)=>{sent={action,input};return {ok:true};}});await f.click('project-tab','ideas');
 assert.match(f.app.innerHTML,/class="map-upkeep" data-workspace-action="node-locate" data-id="[^"]+"/);assert.match(f.app.innerHTML,/정비 <strong>1<\/strong>/);
 await f.click('graph-node',undefined,id);const panel=f.app.innerHTML.slice(f.app.innerHTML.indexOf('inspector-upkeep'));assert.match(panel,/구현 뒤 바뀜/);
 await f.click('upkeep-keep',undefined,`changed:${id}:5`);assert.equal(sent.action,'upkeep.keep');assert.equal(sent.input.key,`changed:${id}:5`);
});
test('an AI audience question shows among the 예상 질문 suggestions, not in the meeting list',async()=>{
 const work={revision:1,records:[{id:'q'.repeat(24),by:'owner',summary:'발표 준비',createdAt:1,artifacts:[],items:[{type:'audience',text:'노인도 음성 주문을 쓸 수 있나요?',status:'open'}]}],conflicts:{},summary:{},tokens:[]};
 const f=await projectFixture({question:'질문',answers:[],work});await f.click('project-tab','questions');
 assert.match(f.app.innerHTML,/노인도 음성 주문을 쓸 수 있나요\?/);assert.match(f.app.innerHTML,/AI 제안/);
 await f.click('project-tab','ai');assert.doesNotMatch(f.app.innerHTML,/노인도 음성 주문을 쓸 수 있나요/);
});
test('자료실 has its own shelves for meeting records and what AI sent back, read-only, linking back to where they came from',async()=>{
 const work={revision:1,records:[{id:'r'.repeat(24),by:'owner',summary:'음성 주문 구현',details:'Whisper로 받아쓰기를 붙였다.',createdAt:2,artifacts:[{url:'https://example.test/pr/9'}],items:[]}],conflicts:{},summary:{},tokens:[]};
 const f=await projectFixture({question:'질문',answers:[],work,history:[]});await f.click('project-tab','materials');
 const html=f.app.innerHTML;assert.match(html,/aria-selected="false"[^>]*data-source-section="work"[^]*?AI가 올린 자료<\/span><small>1<\/small>/);assert.doesNotMatch(html,/data-source-filter="work"/,'AI work is a shelf, not a type filter');
 await f.dataClick({sourceSection:'work'});assert.match(f.app.innerHTML,/음성 주문 구현/);
 await f.dataClick({sourceToggle:'raw:work:'+'r'.repeat(24)});const after=f.app.innerHTML;assert.match(after,/class="markdown-body library-minutes"><p>Whisper로 받아쓰기를 붙였다\./);assert.doesNotMatch(after.slice(after.indexOf('library-detail')),/data-source-edit="|data-source-field=/,'raw material has no edit');assert.doesNotMatch(after,/AI 작업에서 보기/);
});
test('editing the preparation scope keeps a single save as the main button',async()=>{
 const items=formPreparationItems(null,FORM_TOPOLOGY),opening={phase:'preparing',schema:'purpose-v1',requirements:{revision:2,topology:FORM_TOPOLOGY,items},answers:[],sharedMappings:[],mappings:[]};
 const f=await projectFixture(opening,'owner',{projectType:'problem-solving'});await f.click('project-tab','sessions');await f.click('requirements-edit');
 const foot=f.app.innerHTML.slice(f.app.innerHTML.indexOf('scope-submit'));assert.match(foot,/type="submit" class="primary">변경 저장/);assert.doesNotMatch(foot,/meeting-start/);
});
test('discussion reviews already reflected personal context without preparation or work cards',async()=>{
 const opening={schema:'purpose-v1',answers:[],map:{revision:4,nodes:{'added:p':{role:'rule',content:'주문은 11시에 연다',from:[],to:[],personal:true,by:'owner',reason:'식당 준비 시간'}},edits:{}},work:{records:[],tokens:[]}};
 const f=await projectFixture(opening,'owner',{projectType:'problem-solving',lobby:true});await f.click('project-tab','sessions');
 assert.match(f.app.innerHTML,/context-review-card is-person/);assert.match(f.app.innerHTML,/주문은 11시에 연다/);assert.match(f.app.innerHTML,/식당 준비 시간/);assert.match(f.app.innerHTML,/judgment-author project-peer-avatar/);assert.match(f.app.innerHTML,/data-workspace-action="context-review"/);
 assert.doesNotMatch(f.app.innerHTML,/준비할 안건으로|팀에 올리기/);assert.match(f.app.innerHTML,/class="lobby-start" data-workspace-action="meeting-doc"/);
});

test('several 해결법 are a topic to settle in 논의, not a notice on the idea map',async()=>{
 const opening={schema:'purpose-v1',answers:[],sharedMappings:[],mappings:[],map:{revision:1,edits:{},memos:{},removals:{},nodes:{'added:a':{role:'solution',content:'앱으로 주문',from:[],to:[],by:'owner'},'added:b':{role:'solution',content:'전화 대행',from:[],to:[],by:'owner'}}}};
 const f=await projectFixture(opening,'owner',{projectType:'problem-solving',lobby:true});await f.click('project-tab','ideas');assert.doesNotMatch(f.app.innerHTML,/해결법이 2개예요/);
 await f.click('project-tab','sessions');assert.doesNotMatch(f.app.innerHTML,/해결법 고르기|해결법이 2개예요/);assert.match(f.app.innerHTML,/lobby-suggest|함께 확인할 새 결정이 없어요/);
});
test('a topic\'s preparation can go to an AI (the team decides); a decided node starts no work; prepared results show on the topic with a changed basis marked',async()=>{
 const rec=(id,stale)=>({id:id.repeat(24),by:'owner',agent:'Codex',summary:'결과 '+id+' [added:x] [added:none]',createdAt:1,artifacts:[{url:'https://example.test/pr/'+id}],items:[],topic:'main:problem-definition',topicTitle:'문제정의',stale:stale?[{id:'added:x',text:'예전 결정'}]:[]});
 const work={revision:2,records:[rec('a',false),rec('b',true)],conflicts:{},summary:{},tokens:[]};
 const f=await projectFixture({schema:'purpose-v1',answers:[],sharedMappings:[],mappings:[],work,prepTopics:{'main:problem-definition':{by:'owner',at:1}},map:{revision:1,edits:{},memos:{},nodes:{'added:x':{role:'feature',content:'소리로 알린다',from:[],to:[]}}}},'owner',{projectType:'problem-solving',lobby:true});await f.click('project-tab','sessions');
 assert.doesNotMatch(f.app.innerHTML,/회의 준비 자료|class="prep-agenda-list"|data-prep-file|data-handoff/,'the lobby stays limited to file upload, needed decisions, and empty gaps');
 assert.doesNotMatch(f.app.innerHTML,/data-workspace-action="topic-mark" data-id="verify:/,'automatic follow-up questions do not fill the review list');
 await f.click('prep-write',undefined,'main:problem-definition');
 assert.match(f.app.innerHTML,/class="prep-document"[^]*<textarea data-prep-write rows="12"/);
 assert.match(f.app.innerHTML,/data-prep-file="main:problem-definition"/);
 assert.doesNotMatch(f.app.innerHTML,/준비 목록에서 빼기/);
 assert.match(f.app.innerHTML,/prep-topic-nav[^]*기능 확인하기[^]*prep-document-kind[^]*문제정의/);
 await f.click('prep-page-add');
 assert.match(f.app.innerHTML,/data-page="1" aria-pressed="true">페이지 2/);
 assert.doesNotMatch(f.app.innerHTML,/data-handoff="prep"|data-workspace-action="prep-research"/);
 const meeting={id:'m',phase:'active',revision:1,question:'질문',requirements:{items:preparationItems()},candidates:[],decisions:{},notes:{}};
 const g=await projectFixture({schema:'purpose-v1',phase:'active',answers:[],sharedMappings:[],mappings:[],meeting,work},'owner',{projectType:'problem-solving',lobby:true});await g.click('project-tab','sessions');await g.click('meeting-ai',undefined,'topic:main:problem-definition');
 const box=g.app.innerHTML.slice(g.app.innerHTML.indexOf('topic-decide'));assert.match(box,/class="prep-card"[^]*결과 a/,'what an AI prepared shows in the open topic');assert.match(box,/class="prep-card is-stale"[^]*결과 b/);assert.match(box,/바탕이 된 결정이 바뀌었어요/);assert.match(box,/<details class="meeting-focus-manual"><summary>직접 적어서 정하기/,'typing by hand is folded away');
 await g.click('project-tab','ai');assert.doesNotMatch(g.app.innerHTML,/안건 문제정의|이 결과를 만든 뒤 바탕이 된 결정이 바뀌었어요/);
 await f.click('project-tab','ideas');await f.click('graph-node',undefined,'added:x');assert.match(f.app.innerHTML,/소리로 알린다/);assert.doesNotMatch(f.app.innerHTML,/PR에 붙일 문구 복사|data-value="결정: \[added:x\]"|impl-session|내 AI 세션에서 이어가기/,'the context neither starts work nor advertises the removed PR integration');
 await f.click('project-tab','ai');assert.doesNotMatch(f.app.innerHTML,/<h4>결과 a/);
});

test('research goes to my runner at once and shows its timeline; without a runner, the way to connect one',async()=>{
 const topic='main:problem-definition',opening=tokens=>({schema:'purpose-v1',answers:[],sharedMappings:[],mappings:[],prepTopics:{[topic]:{by:'owner'}},work:{records:[],tokens}});
 const plain=await projectFixture(opening([{label:'Codex',write:true,lastUsedAt:1}]),'owner',{projectType:'problem-solving',lobby:true});
 await plain.click('project-tab','sessions');await plain.click('prep-write',undefined,topic);
 assert.match(plain.app.innerHTML,/data-workspace-action="open-ai-settings">[^<]*내 AI 연결하고 자료조사 맡기기/,'no prompt to type: a chat-only connection is asked to add the runner');
 const now=Date.now(),job={id:'j'.repeat(24),kind:'research',target:'research:request',title:'q',automatic:true,running:true,stage:'writing',startedAt:now,activity:'웹 검색: 주문 앱 사례',beatAt:now};
 const f=await projectFixture(opening([{id:'u:g',label:'Codex · 내 AI 연결',runner:'codex',write:true,oauth:true,lastUsedAt:now}]),'owner',{projectType:'problem-solving',lobby:true,call:(action,input)=>{
   assert.equal(action,'topics.research');assert.equal(input.topicId,topic);
   return {research:[{id:'request',topic}],deckJobs:[job]};
 }});
 await f.click('project-tab','sessions');await f.click('prep-write',undefined,topic);
 assert.match(f.app.innerHTML,/내 AI에 자료조사 맡기기/);
 await f.click('prep-research',undefined,topic);
 assert.deepEqual(f.calls.slice(-1),['topics.research']);
 assert.match(f.app.innerHTML,/run-timeline[^]*자료 찾고 비교하기[^]*웹 검색: 주문 앱 사례/,'the same timeline as a PPT, with what the AI is doing');
 assert.doesNotMatch(f.app.innerHTML,/말해 보세요/);
});

test('원문 보기 opens the record a map node came from at its place, reading only',async()=>{
 const runId='a'.repeat(24),text='[PERSON_A]: 알림을 줄이자.\n\n다른 말.',meeting={id:'m1',phase:'completed',revision:2,completedAt:1,candidates:[],requirements:{items:formPreparationItems()},decisions:{},notes:{},nodified:{runId,title:'회의록',nodes:[]}};
 const opening={schema:'purpose-v1',phase:'planning',history:[meeting],answers:[],sharedMappings:[],map:{revision:3,edits:{},memos:{},nodes:{'added:x':{role:'solution',content:'김민수가 알림을 줄인다',from:[],to:[],meetingId:'m1',source:{nodifyRun:runId}},'added:y':{role:'problem',content:'직접 쓴 문제',from:[],to:[]}}}};
 const f=await projectFixture(opening,'member',{projectType:'problem-solving',call:async(action,input)=>{assert.equal(action,'nodify.get');assert.equal(input.runId,runId);return {run:{text,anonymized:{'[PERSON_A]':'김민수'},result:{nodes:[{id:'n1',type:'해결법',text:'[PERSON_A]가 알림을 줄인다',quote:'알림을 줄이자.',start:12,end:20}]}}};}});
 await f.click('project-tab','ideas');await f.click('graph-node',undefined,'added:y');assert.doesNotMatch(f.app.innerHTML,/action="node-source"/,'a node written on the map has no place to show');
 await f.click('graph-node',undefined,'added:x');assert.match(f.app.innerHTML,/data-workspace-action="node-source" data-id="added:x"/);
 await f.click('node-source',undefined,'added:x');assert.deepEqual(f.calls.slice(-1),['nodify.get']);
 assert.match(f.app.innerHTML,/history-views/);assert.match(f.app.innerHTML,/class="is-source-focus"[^>]*><sup>해결법<\/sup>알림을 줄이자\./);assert.match(f.app.innerHTML,/김민수/);assert.doesNotMatch(f.app.innerHTML,/찾지 못했어요/);
});

// Project-schema layout and relations (PR #120, #121): merged but off by default; ?map=schema turns it on (D309).
test('the idea map reads as the project schema: project columns, one box per 해결법 with its own nodes and empty slots, the rest last',async()=>{
 const {schemaColumns,schemaLayout}=await import('../functions/project-schema.mjs');
 const N=(id,role,extra={})=>({id,kind:'element',role,content:id,...extra}),E=(from,to)=>({from,to});
 const graph=withSlots({nodes:[N('p','problem'),N('a','solution'),N('fa','feature'),N('ma','mechanism'),N('b','solution'),N('fb','feature'),N('both','effect'),N('m','memo',{kind:'memo'})],edges:[E('p','a'),E('a','fa'),E('fa','ma'),E('p','b'),E('b','fb'),E('a','both'),E('b','both')]});
 assert.ok(graph.nodes.some(n=>n.id==='slot:audience'));assert.ok(!graph.nodes.some(n=>n.id==='slot:solution'));
 assert.deepEqual(graph.nodes.filter(n=>n.anchor==='a').map(n=>n.role),['screen','difference','feasibility'],'one empty slot per chain: the one after the last filled');assert.deepEqual(graph.nodes.filter(n=>n.anchor==='b').map(n=>n.role),['mechanism','difference','feasibility']);
 assert.ok(!graph.base.nodes.some(n=>n.slot),'linking never sees a slot card');
 const cols=schemaColumns(graph);
 assert.deepEqual(cols.project,[['p'],['slot:audience']]);
 const [A,B,loose,other]=cols.boxes;
 assert.deepEqual(A.columns.slice(0,3),[['a'],['fa'],['ma']],'each 해결법 keeps its own nodes');assert.deepEqual(B.columns.slice(0,2),[['b'],['fb']]);
 assert.ok(A.columns.slice(3).every(c=>c.length===1&&c[0].startsWith('slot:a:')),'its empty slots follow inside its box');
 assert.deepEqual(loose,{solution:null,label:'해결법이 정해지지 않은 노드',columns:[['both']]},'a node under two 해결법 is not given to either');
 assert.deepEqual(other.columns,[['m']]);
 const layout=schemaLayout(graph);
 assert.equal(layout.positions.size,graph.nodes.length,'every card is placed');assert.equal(layout.boxes.length,4);
 assert.ok(layout.positions.get('p').x<layout.positions.get('a').x&&layout.positions.get('a').x<layout.positions.get('fa').x);
 assert.ok(layout.positions.get('b').y>layout.positions.get('a').y+layout.positions.get('a').height,'the next 해결법 box sits below');
});
test('해결법 with the same text share one box; both cards stay and their nodes join it',async()=>{
 const {schemaColumns}=await import('../functions/project-schema.mjs');
 const N=(id,role,content=id)=>({id,kind:'element',role,content}),E=(from,to)=>({from,to});
 const graph=withSlots({nodes:[N('a','solution','메뉴를 앱에 모아 주문'),N('fa','feature'),N('b','solution','메뉴를 앱에 모아  주문.'),N('mb','mechanism'),N('c','solution','다른 것'),N('both','effect')],edges:[E('a','fa'),E('b','mb'),E('a','both'),E('b','both')]});
 const [A,C]=schemaColumns(graph).boxes;
 assert.deepEqual(A.columns.slice(0,4),[[{kind:'+',items:['a','b']}],['fa'],['mb'],['both']],'one box: both 해결법 cards in a + box, then each one\'s nodes; a node under both belongs to the box');
 assert.equal(C.solution,'c');assert.ok(!graph.nodes.some(n=>n.anchor==='b'),'empty slots are the box\'s, once');
});
test('inside a box, same-text cards are + and a record\'s alternatives are −; the rest stand alone (0)',async()=>{
 const {relate,schemaLayout}=await import('../functions/project-schema.mjs');
 const N=(id,content)=>({id,kind:'element',role:'mechanism',content});
 const model={nodes:[N('s1','소리로 알림'),N('s2','소리로  알림.'),N('v','진동으로 알림'),N('x','따로 저장'),{id:'sol',kind:'element',role:'solution',content:'앱'}],edges:['s1','s2','v','x'].map(to=>({from:'sol',to})),alts:[{from:'s1',to:'v',alt:true}]};
 assert.deepEqual(relate(['s1','s2','v','x'],model),[{kind:'-',items:[{kind:'+',items:['s1','s2']},'v']},'x']);
 const layout=schemaLayout(model);
 assert.deepEqual(layout.boxes.map(b=>b.kind||'box'),['box','+'],'the 해결법 box first, then the + box; a − group has no box');
 const [plus]=layout.boxes.slice(1),inside=(b,id)=>{const p=layout.positions.get(id);return p.x>=b.x&&p.x+p.width<=b.x+b.width&&p.y>=b.y&&p.y+p.height<=b.y+b.height;};
 assert.ok(inside(plus,'s1')&&inside(plus,'s2')&&!inside(plus,'v'));assert.equal(plus.text,'','the + box has no label');
 assert.ok(layout.positions.get('v').y>layout.positions.get('s2').y,'the − alternative sits right under the + box, to be joined by a two-way arrow');
});
test('the schema draws only links inside one 해결법 box, between nodes that are not the 해결법',async()=>{
 const {schemaLinks}=await import('../functions/project-schema.mjs');
 const N=(id,role)=>({id,kind:'element',role,content:id});
 const model={nodes:[N('p','problem'),N('a','solution'),N('f','feature'),N('m','mechanism'),N('b','solution')],edges:[{from:'p',to:'a'},{from:'a',to:'f'},{from:'f',to:'m'},{from:'b',to:'m'}]};
 const model2={...model,edges:[...model.edges.slice(0,3),{from:'f',to:'g'}],nodes:[...model.nodes,N('g','mechanism')]};
 assert.deepEqual(schemaLinks(model2).map(e=>e.from+'>'+e.to),['f>m','f>g'],'no 해결할 문제 → 해결법, no 해결법 → 기능; 기능 → 처리 방식 inside the box stays');
 assert.deepEqual(schemaLinks(model).map(e=>e.from+'>'+e.to),[],'a node shared by two 해결법 sits outside the boxes, so its links are not drawn');
});
test('an empty schema slot is filled from the node it hangs on',async()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'회의가 길다',importance:'같은 얘기를 반복한다',effect:'결정이 빨라진다'});d.stage='ready';const s=formSubmission(d),opening={schema:'purpose-v1',answers:[],sharedMappings:[{id:'b',uid:'owner',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}}],map:{revision:4,edits:{},memos:{},removals:{},nodes:{}}};
 const problem=openingGraph(opening,'problem-solving').nodes.find(n=>n.content==='회의가 길다').id;
 const f=await projectFixture(opening,'owner',{search:'&map=schema'});await f.click('project-tab','ideas');
 assert.match(f.app.innerHTML,/data-cloud-node="slot:audience"/);await f.click('graph-node',undefined,'slot:audience');
 assert.match(f.app.innerHTML,/아직 비어 있어요/);assert.doesNotMatch(f.app.innerHTML,/data-workspace-action="map-remove" data-id="slot:/);
 await f.click('slot-fill',undefined,undefined,{role:'audience',anchor:''});assert.match(f.app.innerHTML,/class="cloud-map-node draft role-audience"/);assert.match(f.app.innerHTML,new RegExp(`add-source[^"]*" data-cloud-node="${problem}"`));assert.deepEqual(f.calls.filter(a=>a!=='relations.judge'),['account','projects.get'],'nothing is saved until the draft is written');
});

test('relations.judge: questions first, then texts; only changed cards go to the models, as written, and only the cache is written',async()=>{
 const {handleRelations,candidatePairs,judge}=await import('../functions/relations.mjs'),{projectGraph}=await import('../functions/workspace-common.mjs');
 const {relate,solutionBoxes}=await import('../functions/project-schema.mjs');
 // judge: different questions → 0 (left out); same question, close texts → +; same question, far texts → −.
 const v=(q,t)=>({q,t});
 assert.deepEqual(judge([['a','b'],['a','c'],['a','d']],{a:v([1,0],[1,0]),b:v([1,0],[0.8,0.6]),c:v([1,0],[0,1]),d:v([0,1],[1,0])}),[{a:'a',b:'b',rel:'+'},{a:'a',b:'c',rel:'-'}]);
 const node=(role,content,from=[])=>({role,content,from,to:[],by:'owner',createdAt:1});
 const project={memberIds:['owner'],ownerId:'owner',projectType:'problem-solving',mapNodes:{'added:s':node('solution','앱을 만든다'),'added:t':node('solution','앱을 만든다 김민수'),'added:m1':node('mechanism','소리로 알린다',['added:s']),'added:m2':node('mechanism','진동으로 알린다',['added:s'])}};
 const {pairs}=candidatePairs(projectGraph(project));
 assert.deepEqual(pairs.map(p=>p.join('>')).sort(),['added:m1>added:m2','added:s>added:t'],'해결법 cards with each other, and the two 처리 방식 of one box');
 const docs=new Map(),writes=[];
 const doc=path=>({path,get:async()=>({exists:docs.has(path),data:()=>docs.get(path)})});
 const db={collection:()=>({doc:id=>({get:async()=>({exists:true,data:()=>project}),collection:()=>({doc:d=>doc('cache/'+d)})})}),doc:path=>({path,get:async()=>({data:()=>({name:'김민수'})})}),
   getAll:async(...refs)=>Promise.all(refs.map(r=>r.path.startsWith('tmgo_profiles')?{data:()=>({name:'김민수'})}:r.get())),
   batch:()=>({set:(ref,value)=>writes.push([ref.path,value]),commit:async()=>{for(const [p,v] of writes)docs.set(p,v);}})};
 const sent=[],deps={questions:async input=>{sent.push(input);const judgments=JSON.parse(input.replace(/^Items:\n/,''));return {questions:judgments.map(j=>({id:j.id,q:j.kind==='해결법'?'무엇을 만들까?':'어떻게 알릴까?'}))};},
   embed:async body=>{sent.push(body);return {texts:body.texts.map(t=>t.includes('소리')?[1,0]:t.includes('진동')?[0.6,0.8]:[0,1]),questions:body.questions.map(()=>[1,0])};}};
 const request={auth:{uid:'owner'},data:{action:'relations.judge',input:{projectId:'a'.repeat(32)},expectedUid:'owner'}};
 const first=await handleRelations(request,db,deps);
 assert.deepEqual(first.relations.map(r=>r.rel+':'+[r.a,r.b].sort().join('>')).sort(),['+:added:s>added:t','-:added:m1>added:m2']);
 assert.ok(JSON.stringify(sent).includes('앱을 만든다 김민수'),'card texts go to the models as written (no masking since 2026-11-26)');
 assert.equal(writes.length,4);assert.ok(writes.every(([p])=>p.startsWith('cache/')),'only the cache is written');
 sent.length=0;await handleRelations(request,db,deps);assert.equal(sent.length,0,'unchanged cards are not sent again');
 await assert.rejects(handleRelations({...request,data:{...request.data,expectedUid:'other'}},db,deps),e=>e.code==='permission-denied');
 await assert.rejects(handleRelations({...request,auth:{uid:'stranger'},data:{...request.data,expectedUid:'stranger'}},db,deps),e=>e.code==='permission-denied');
 // On screen: a system + puts two 해결법 in one box and two cards in one + box; a system − box is labeled as the system's.
 const N=(id,role,content=id)=>({id,kind:'element',role,content});
 assert.equal(solutionBoxes({nodes:[N('a','solution'),N('b','solution')],pluses:[{from:'a',to:'b'}]}).get('b'),'a');
 assert.deepEqual(relate(['x','y','z'],{nodes:[N('x','feature'),N('y','feature'),N('z','feature')],pluses:[{from:'x',to:'y'}],alts:[{from:'y',to:'z',system:true}]}),[{kind:'-',items:[{kind:'+',items:['x','y']},'z'],system:true}]);
});

test('the terms and privacy policy ship with the app, are linked from the first screen, and the policy carries the required sections',async()=>{
 const {assets}=await import('../scripts/build.mjs');assert.ok(assets.includes('privacy.html')&&assets.includes('terms.html'));
 const privacy=await readFile(new URL('../public/privacy.html',import.meta.url),'utf8');
 // 개인정보 보호법 제30조 제1항, 시행령 제31조 제1항, 제28조의8 제2항
 for(const part of ['처리하는 개인정보 항목','처리 목적','보유 및 이용 기간','제3자 제공','처리 위탁','국외 이전','파기 절차와 방법','이용자의 권리와 행사 방법','안전성 확보 조치','자동 수집 장치','개인정보 보호책임자','처리방침의 변경','거부 방법과 효과','싱가포르','AI 기능과 학습'])assert.ok(privacy.includes(part),part);
 const run=runInNewContext(code+'\nmountWorkspace',{...localeFixture(),openHelpGuide:()=>{},helpGuidePage,helpGuideContent,outlineDocument,validOutlineId,isDiscussion,discussionLook,DISCUSSION_LOOKS,discussionEntry,renderDiscussionWorkspace,openDiscussionStart,mountDiscussionResults,GOAL_PRESETS,nodeProse,mountMeetingWorkbench,renderWorkbench,workbenchKinds,mapMarkdown,sourceView,sourceRanges,nodifyPicks:()=>null,clearNodifyPicks:()=>{},mountNodify:()=>{},nodifyAdditions:()=>({nodes:{},memos:{}}),reviewRelations,methodsFor,isProblemTopology,sharedPreparation,mountMethodPreparation,renderMarkdown,presentationQuestions,unansweredQuestions,deckCards,capacityReview,openRebuttals,rebuttalIds,peerColor,PROFILE_COLORS,setWriterTranslation,mountDocumentWriters,setWriterImporter,notionStatus,connectNotion,disconnectNotion,pickNotionPage,importNotionPage,exportToNotion,setNotionContext,mountWeightTriangle,mountQaDocument,mountMeetingNotes,mountNodePreviews,renderNodeDocument,mountContentTranslation,PREPARATION_MODES,mountReordering,location:{search:''},URLSearchParams,localStorage:{getItem:()=>null}}),app={innerHTML:'',addEventListener(){},querySelector:()=>null};
 run({classicDiscussion:true,app,icon:()=>'',esc:String,call:async()=>{},watch:next=>next({ready:true,configured:true,user:null})});
 assert.match(app.innerHTML,/class="welcome-legal"><p class="legal-links"><a href="\.\/terms\.html"[^>]*>이용약관<\/a> <a href="\.\/privacy\.html"[^>]*><strong>개인정보 처리방침<\/strong>/);
});

test('minutes unify written notes and judgments, and the library previews them as Markdown',async()=>{
 const meeting={id:'m1',phase:'completed',revision:2,completedAt:1,question:'첫 회의',candidates:[],decisions:{},notes:{},requirements:{items:formPreparationItems()},document:'### 문제정의\n- 정한 것: 학식 줄이 길다'};
 const f=await projectFixture({schema:'purpose-v1',phase:'planning',history:[meeting],answers:[],sharedMappings:[]},'member',{projectType:'problem-solving'});
 await f.click('project-tab','versions');
 assert.doesNotMatch(f.app.innerHTML,/data-id="document"/);assert.match(f.app.innerHTML,/aria-selected="true" data-workspace-action="history-view" data-id="minutes"/);
 assert.match(f.app.innerHTML,/class="history-minutes"[^]*정한 것: 학식 줄이 길다/);
 await f.click('project-tab','materials');await f.dataClick({sourceSection:'meeting'});
 assert.match(f.app.innerHTML,/aria-selected="true"[^>]*data-source-section="meeting"/,'the 회의 기록 shelf is open');assert.match(f.app.innerHTML,/library-minutes[\s\S]*<h3>문제정의<\/h3>/);assert.match(f.app.innerHTML,/data-record-view="graph" aria-label="기록에서 결정 변경 보기"/);assert.doesNotMatch(f.app.innerHTML,/넣은 그대로 남는 원문|기록에서 이 회의 보기/);
});

test('unanswered AI choices stay out of the shared context review list',async()=>{
 const rec={id:'c'.repeat(24),by:'member',summary:'조사 중',items:[{type:'choice',text:'아직 답하지 않은 질문',options:['A','B'],status:'open'}]};
 const f=await projectFixture({schema:'purpose-v1',answers:[],map:{nodes:{},revision:0},work:{records:[rec],tokens:[]}},'owner',{projectType:'problem-solving',lobby:true});await f.click('project-tab','sessions');
 assert.doesNotMatch(f.app.innerHTML,/아직 답하지 않은 질문|work-decide|팀에 올리기/);assert.match(f.app.innerHTML,/lobby-suggest|함께 확인할 새 결정이 없어요/);
});

test('in the meeting, a prepared proposal is taken as is, reworded first, or dropped; a choice shows its options',async()=>{
 const rec={id:'p'.repeat(24),by:'member',agent:'Claude Code',summary:'문제정의 준비',details:'## 조사\n학생 30명 설문',createdAt:1,artifacts:[],topic:'main:problem-definition',stale:[],
  items:[{type:'new',kind:'problem',solution:null,text:'점심시간 학식 줄이 길다',status:'open',reason:'설문 30명 중 22명'},{type:'choice',kind:'audience',solution:null,text:'누구의 문제로 볼까요?',options:['재학생','교직원'],status:'open'}]};
 const meeting={id:'m',phase:'active',revision:1,question:'질문',requirements:{items:preparationItems()},candidates:[],decisions:{},notes:{}};
 const f=await projectFixture({schema:'purpose-v1',phase:'active',answers:[],sharedMappings:[],mappings:[],meeting,work:{revision:1,records:[rec],conflicts:{},summary:{},tokens:[]}},'owner',{projectType:'problem-solving',lobby:true});
 await f.click('project-tab','sessions');await f.click('meeting-ai',undefined,'topic:main:problem-definition');
 const box=f.app.innerHTML.slice(f.app.innerHTML.indexOf('topic-decide'));
 assert.match(box,/<summary>준비한 글 보기<\/summary>[^]*<h2>조사<\/h2>/);assert.match(box,/점심시간 학식 줄이 길다[^]*설문 30명 중 22명/);
 assert.match(box,new RegExp(`data-id="${'p'.repeat(24)}\\|0\\|adopt">이대로 채택`));assert.match(box,new RegExp(`data-workspace-action="prep-edit" data-id="${'p'.repeat(24)}\\|0">고쳐서 채택`));
 assert.match(box,new RegExp(`data-id="${'p'.repeat(24)}\\|1\\|adopt\\|0">재학생`));assert.match(box,/직접 답 적기/);
 await f.click('prep-edit',undefined,`${'p'.repeat(24)}|0`);assert.match(f.app.innerHTML,/<textarea data-prep-text[^>]*>점심시간 학식 줄이 길다<\/textarea>[^]*data-workspace-action="prep-adopt"/,'rewording starts from the prepared text');
});

test('예상 질문 shows only questions that arrived with AI work, labeled by theme; no rule-made list and no hand-off line (2026-11-21)',async()=>{
 const rec={id:'q'.repeat(24),by:'member',agent:'Codex',summary:'질문',createdAt:1,artifacts:[],items:[{type:'audience',text:'비슷한 서비스와 같은 항목으로 비교하면 무엇이 다른가요?',theme:'difference',status:'open'}]};
 const f=await projectFixture({question:'질문',answers:[],work:{revision:1,records:[rec],conflicts:{},summary:{},tokens:[]}});await f.click('project-tab','questions');
 assert.doesNotMatch(f.app.innerHTML,/data-handoff="questions"|교수 피드백 관점으로 AI에게 질문 맡기기|세션 진행하기/);
 assert.match(f.app.innerHTML,/AI 제안: 기존 서비스와 차별점/);
});

test('a record\'s original hands its organizing to my AI and shows why a stopped run stopped; AI 작업 has no map check',async()=>{
 const meeting={id:'m1',phase:'completed',revision:2,completedAt:1,question:'첫 회의',candidates:[],decisions:{},notes:{},requirements:{items:formPreparationItems()},document:'정한 것'};
 const f=await projectFixture({schema:'purpose-v1',phase:'planning',history:[meeting],answers:[],sharedMappings:[]},'member',{projectType:'problem-solving'});
 await f.click('project-tab','versions');assert.doesNotMatch(f.app.innerHTML,/minutes-ai|data-kind="ingest"/);
 const runner=[{id:'u:g',label:'Claude Code · 내 AI 연결',runner:'claude',write:true,oauth:true,lastUsedAt:Date.now()}];
 const h=await projectFixture({schema:'purpose-v1',phase:'planning',history:[meeting],answers:[],sharedMappings:[],work:{records:[],tokens:runner}},'member',{projectType:'problem-solving'});
 await h.click('project-tab','versions');assert.doesNotMatch(h.app.innerHTML,/minutes-ai|data-kind="ingest"/);
 const failed={id:'k'.repeat(24),kind:'ingest',target:'meeting:m1',title:'회의 기록 정리',automatic:true,running:false,failure:'no-result',failureReason:'AI가 결과를 올리지 않고 끝났어요. 다시 맡겨 주세요.',seen:true};
 const k=await projectFixture({schema:'purpose-v1',phase:'planning',history:[meeting],answers:[],sharedMappings:[],work:{records:[],tokens:runner,deckJobs:[failed]}},'member',{projectType:'problem-solving'});
 await k.click('project-tab','versions');assert.doesNotMatch(k.app.innerHTML,/minutes-ai|data-kind="ingest"/);
 assert.doesNotMatch(k.app.innerHTML,/minutes-ai|data-kind="ingest"/);
 // 맵 점검 is out of the service (2026-11-22), and 올라온 작업 shows only once there is work.
 const rec={id:'r'.repeat(24),by:'owner',summary:'x',createdAt:1,artifacts:[],items:[{type:'new',kind:'rule',text:'t',status:'open'}]};
 const g=await projectFixture({question:'질문',answers:[],work:{revision:1,records:[rec],conflicts:{},summary:{open:1},tokens:runner}});await g.click('project-tab','ai');await g.click('ai-panel',undefined,'work');
 assert.doesNotMatch(g.app.innerHTML,/맵 점검|data-kind="check"/);
 const e=await projectFixture({question:'질문',answers:[],work:{records:[],conflicts:{},summary:{},tokens:runner}});await e.click('project-tab','ai');
 assert.doesNotMatch(e.app.innerHTML,/data-id="work"/,'no 올라온 작업 tab before any work, runner or not');
});

test('material links reveal the supported judgment in its editable context view',async()=>{
 const opening={schema:'purpose-v1',answers:[],map:{nodes:{'added:p':{role:'problem',content:'주문 대기',from:[],to:[],by:'owner'},'added:e':{role:'evidence',content:'설문',material:{text:'설문 결과',blocks:[]},from:[],to:['added:p'],by:'owner'},'added:t':{role:'technology',content:'OCR',from:[],to:[],by:'owner'}}}};
 const f=await projectFixture(opening,'member',{defaultMap:true,projectType:'problem-solving'});
 await f.click('node-locate',undefined,'added:e');assert.match(f.app.innerHTML,/data-judgment-row="added:p"/);assert.match(f.app.innerHTML,/data-inline-judgment="added:p"/);assert.doesNotMatch(f.app.innerHTML,/cloud-map-inspector/);
 await f.click('node-locate',undefined,'added:t');assert.match(f.app.innerHTML,/idea-implementation/);assert.match(f.app.innerHTML,/data-inline-judgment="added:t"/);
 assert.deepEqual(f.calls,['account','projects.get']);
});
test('the idea workspace opens on validity, saves the selected row status and opens the implementation tree',async()=>{
 const id='added:problem',map={revision:2,nodes:{[id]:{role:'problem',content:'주문 대기 시간이 길다',from:[],to:[],by:'owner'}}};
 const f=await projectFixture({schema:'purpose-v1',answers:[],map,work:{records:[{id:'w',summary:'PR 자료',artifacts:[{url:'https://github.com/team/app/issues/21'}],items:[]}]}},'owner',{defaultMap:true,projectType:'problem-solving',call:(action,input)=>action==='map.judgment'?{map:{...map,revision:3,judgments:{[id]:{status:input.status}}}}:undefined});
 assert.match(f.app.innerHTML,/aria-selected="true"[^>]*data-idea-tab="validity"/);
 assert.match(f.app.innerHTML,/<table[^>]*프로젝트 결정/);
 assert.match(f.app.innerHTML,/data-judgment-row="added:problem"[^]*주문 대기 시간이 길다/);
 assert.match(f.app.innerHTML,/class="is-confirmed" aria-pressed="true" data-workspace-action="map-judgment" data-id="added:problem" data-status="confirmed"/,'a judgment nobody set is 채택');
 await f.click('map-judgment',undefined,id,{status:'excluded'});
 const sent=f.inputs.find(c=>c.action==='map.judgment').input;
 assert.equal(sent.expectedRevision,2);assert.equal(sent.nodeId,id);assert.equal(sent.status,'excluded');
 assert.match(f.app.innerHTML,/class="is-excluded" aria-pressed="true" data-workspace-action="map-judgment" data-id="added:problem"/,'an excluded judgment keeps the same toggle to bring it back');
 const tabs={querySelectorAll:()=>[{getAttribute:()=> 'true'}]};
 await f.handlers.click({target:{closest:selector=>selector==='[data-idea-tab]'?{dataset:{ideaTab:'implementation'},parentElement:tabs}:null}});
 assert.match(f.app.innerHTML,/idea-implementation/);assert.doesNotMatch(f.app.innerHTML,/PR 자료|work-done|work-assign/,'unadopted work is not context');
});


test('a decision opens in my own AI session; a fix sent before stays until cleared, without reloading',async()=>{
 const runner={id:'u:g',runner:'codex',write:true,oauth:true,lastUsedAt:Date.now()},opening={schema:'purpose-v1',answers:[],map:{revision:1,nodes:{'added:f':{role:'feature',content:'주문 버튼',from:[],to:[]}}},work:{revision:1,records:[],tokens:[runner],deckJobs:[{id:'r'.repeat(24),kind:'fix',target:'node:added:f',automatic:true,running:false}]}};
 let paints=0;
 const f=await projectFixture(opening,'member',{projectType:'problem-solving',onPaint:()=>paints++,call:(action,input)=>{
  if(action==='decks.cancel'){opening.work={...opening.work,revision:opening.work.revision+1,deckJobs:[]};return {cancelled:true};}
 }});
 const originalPaints=paints;
 await f.click('ai-job-cancel',undefined,'r'.repeat(24));
 assert.equal(paints,originalPaints,'cancel keeps the current workspace DOM');
 assert.deepEqual(f.inputs.filter(c=>c.action==='decks.cancel').map(c=>c.input.request),['r'.repeat(24)]);
 assert.ok(!f.inputs.some(c=>c.action==='ai.fix'),'code is not handed to the runner any more');
});
test('personal judgment review uses the existing author avatar, while old private proposals remain preserved off the list',async()=>{
 const rec={id:'a'.repeat(24),by:'owner',summary:'예전 제안',items:[{type:'new',kind:'rule',text:'예전 대기 항목',status:'open',forwarded:false}]};
 const map={revision:2,nodes:{'added:r':{role:'rule',content:'잘린 그림은 다시 촬영한다',by:'owner',from:[],to:[],personal:true}}};
 const f=await projectFixture({schema:'purpose-v1',answers:[],map,work:{records:[rec],tokens:[]}},'owner',{projectType:'problem-solving',lobby:true});await f.click('project-tab','sessions');
 assert.match(f.app.innerHTML,/잘린 그림은 다시 촬영한다/);assert.match(f.app.innerHTML,/judgment-author project-peer-avatar/);assert.doesNotMatch(f.app.innerHTML,/한 사람이 처리함|팀 확인 전|예전 대기 항목|work-forward/);assert.equal(rec.items[0].text,'예전 대기 항목');
});

test('usage guide opens inline inside main on the home screen and switches back to projects',async()=>{
 const handlers={},app={innerHTML:'',addEventListener:(name,fn)=>listen(handlers,name,fn),querySelector:()=>null,querySelectorAll:()=>[]};
 mount({classicDiscussion:true,app,icon:()=>'',esc:String,watch:fn=>fn({ready:true,configured:true,user:{uid:'u1'}}),call:async action=>action==='account'?{profile:{name:'팀원'},projects:[{id:'p1',name:'프로젝트 1',updatedAt:1}]}:{}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(app.innerHTML,/home-projects[\s\S]*프로젝트 1/);
 await handlers.click({preventDefault(){},target:{closest:sel=>sel==='[data-workspace-action]'?{dataset:{workspaceAction:'help',topic:'start'}}:null}});
 assert.match(app.innerHTML,/data-help-inline[\s\S]*처음 시작하기/);
 assert.match(app.innerHTML,/data-workspace-action="help"[^>]*aria-current="page"/);
 await handlers.click({preventDefault(){},target:{closest:sel=>sel==='[data-help-inline] [data-help-topic]'?{dataset:{helpTopic:'documents'}}:null}});
 assert.match(app.innerHTML,/data-help-inline[\s\S]*개요와 근거를 정하고 파일로 받아요/);
 await handlers.click({preventDefault(){},target:{closest:sel=>sel==='[data-workspace-action]'?{dataset:{workspaceAction:'home'}}:null}});
 assert.match(app.innerHTML,/home-projects[\s\S]*프로젝트 1/);
});

test('team setup apply button opens a single-screen dialog with connections, new items on top, collapsed existing items, and submits selective choices',async()=>{
 const tokens=[
  {id:'c-claude',label:'Claude Code',runner:'claude',write:true,oauth:true,lastUsedAt:Date.now()},
  {id:'c-agy',label:'Antigravity IDE',runner:'antigravity',write:true,oauth:true,lastUsedAt:Date.now()}
 ];
 const work={records:[],tokens,aiAllowed:true,canSend:true,teamSetup:{rules:{enabled:true,text:'테스트 먼저'}},setupUpdate:{version:'v2',selected:['pptx','docx','inspector'],applied:false,appliedPackages:['docx'],appliedConnections:['c-agy'],changes:{rules:true,added:['inspector'],updated:['pptx'],removed:[]}}};
 const f=await projectFixture({question:'질문',answers:[],work},'owner',{call:(action,input)=>{
  if(action==='mcp.setupUpdate')return {setupUpdate:{...work.setupUpdate,pending:true,appliedPackages:input.packages,appliedConnections:input.connections}};
  return {connections:[],projects:[]};
 }});
 await f.click('project-tab','ai');await f.click('ai-panel',undefined,'team-setup');
 await f.click('team-setup-update');
 assert.equal(f.settings.open,true);
 assert.match(f.settings.innerHTML,/data-workspace-form="setup-apply"/);
 assert.match(f.settings.innerHTML,/적용할 내 AI 연결[\s\S]*Claude Code[\s\S]*\.claude\/skills[\s\S]*Antigravity[\s\S]*\.agents\/skills/);
 assert.match(f.settings.innerHTML,/새로 바뀐 항목[\s\S]*AGENTS\.md 팀 지침[\s\S]*PPTX[\s\S]*MCP Inspector/);
 assert.match(f.settings.innerHTML,/<details class="setup-apply-existing"><summary>기존 항목 1개<\/summary>[\s\S]*DOCX/);
 await f.submitProject('setup-apply',{connection:'c-agy',pkg:'pptx',includeRules:'1'});
 const req=f.inputs.find(x=>x.action==='mcp.setupUpdate');
 assert.deepEqual(structuredClone(req.input),{projectId:'project',connections:['c-agy'],targets:['agents'],packages:['pptx'],includeRules:true});
 assert.equal(f.settings.open,false);
});

test('results keep 요청 취소 while running, offer Git-style branching from older versions and context modal, and allow X deletion',async()=>{
 const baseTime=Date.UTC(2026,10,30);
 const tokens=[{id:'r-agy',label:'Antigravity',runner:'antigravity',write:true,oauth:true,lastUsedAt:Date.now()}];
 const decks={
  d1:{title:'최종 발표',by:'owner',createdAt:baseTime,file:{path:'projects/project/files/ai-owner/d1.pptx',name:'최종.pptx',type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'},bundle:{changes:'projects/project/files/ai-owner/d1-changes.md',plan:'projects/project/files/ai-owner/d1-plan.md',request:'projects/project/files/ai-owner/d1-req.json'}},
  d2:{root:'d1',version:2,parent:'d1',title:'최종 발표',by:'owner',createdAt:baseTime+1000,file:{path:'projects/project/files/ai-owner/d2.pptx',name:'최종v2.pptx',type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'},bundle:{changes:'projects/project/files/ai-owner/d2-changes.md',plan:'projects/project/files/ai-owner/d2-plan.md'}},
  d3:{title:'별도 분기본',by:'member',branchedFrom:{id:'d1',title:'최종 발표',version:1},createdAt:baseTime+2000,file:{path:'projects/project/files/ai-member/d3.pptx',name:'분기.pptx',type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}}
 };
 const runningJob={id:'j'.repeat(24),kind:'ppt',target:'result:d2',automatic:true,running:true,stage:'chatting',chat:'c1',provider:'antigravity',chatDir:'~/.tmgo-work/report-x'};
 const work={revision:1,records:[],tokens,deckJobs:[runningJob],canSend:true,aiAllowed:true};
 const f=await projectFixture({question:'질문',answers:[],decks,work},'member',{
  projectFileUrl:async p=>`https://example.test/${p}`,
  call:action=>{
   if(action==='decks.continue')return {id:'k'.repeat(24)};
   if(action==='decks.delete')return {deleted:true};
   if(action==='decks.list')return {items:decks,next:null};
   return {};
  }
 });
 await f.click('project-tab','results');
 assert.match(f.app.innerHTML,/data-workspace-action="ai-job-cancel" data-id="j{24}">요청 취소/);
 assert.match(f.app.innerHTML,/최종 발표 버전 1에서 분기/);
 assert.match(f.app.innerHTML,/data-workspace-action="deck-branch" data-id="result:d1"[^>]*>새 결과물로 분기/);
 assert.match(f.app.innerHTML,/data-workspace-action="deck-delete" data-id="d3"/,'uploader sees delete X on own deliverable');
 assert.doesNotMatch(f.app.innerHTML,/data-workspace-action="deck-delete" data-id="d2"/,'non-owner member cannot delete another member deliverable');

 // Context modal offers "이 맥락에서 새 결과물로 분기" and sends { branch: true } to decks.continue.
 const realFetch=globalThis.fetch;
 globalThis.fetch=async()=>({ok:true,text:async()=>'- v1 작업 내용'});
 try{
  await f.click('deck-context',undefined,'d1',{name:'최종 발표',continuable:'true',changes:'projects/project/files/ai-owner/d1-changes.md',plan:'projects/project/files/ai-owner/d1-plan.md'});
 }finally{globalThis.fetch=realFetch;}
 assert.equal(f.settings.open,true);
 assert.match(f.settings.innerHTML,/data-workspace-action="deck-branch" data-id="result:d1"[^>]*>.*이 맥락에서 새 결과물로 분기/);
 await f.click('deck-branch',undefined,'result:d1');
 const contReq=f.inputs.find(x=>x.action==='decks.continue');
 assert.equal(contReq.input.deckId,'d1');
 assert.equal(contReq.input.branch,true);
 assert.equal(f.settings.open,false);

 await f.click('deck-delete',undefined,'d3',{name:'별도 분기본'});
 const delReq=f.inputs.find(x=>x.action==='decks.delete');
 assert.equal(delReq.input.deckId,'d3');
 assert.equal(decks.d3,undefined);
});

test('connected project folder shows X disconnect button and confirms whether to remove local context copy',async()=>{
 const tokens=[{id:'r-agy',label:'Antigravity',runner:'antigravity',write:true,oauth:true,lastUsedAt:Date.now()}];
 const disconnects=[];let onState,openedDialog=null;
 const f=await projectFixture({question:'질문',answers:[],work:{revision:1,records:[],tokens,deckJobs:[],canSend:true,aiAllowed:true}},'owner',{
  connectLocalFolder:opts=>{onState=opts.onState;return {close(){},disconnect:async arg=>{disconnects.push(arg);onState({state:'unbound',folder:null,otherProject:null,revision:null});}};}
 });
 const folderStatusEl={replaceChildren(){},append(){}};
 const disconnectBtn={hidden:true,disabled:false,isConnected:true,dataset:{workspaceAction:'project-folder-disconnect'},focus(){}};
 const statusEl={textContent:'',hidden:true,classList:{toggle(){}}};
 const realQS=f.app.querySelector;
 f.app.querySelector=sel=>sel==='[data-workspace-action="project-folder-disconnect"]'?disconnectBtn:sel==='[data-local-folder-status]'?folderStatusEl:sel==='[data-workspace-status]'?statusEl:realQS.call(f.app,sel);
 f.app.ownerDocument={createElement:tag=>{
  const listeners={},codeEl={textContent:''},chkEl={checked:true};
  const d={tag,className:'',innerHTML:'',returnValue:'disconnect',setAttribute(){},addEventListener:(n,fn)=>{listeners[n]=fn;},remove(){},showModal(){openedDialog=d;setTimeout(()=>listeners.close?.(),0);},querySelector:s=>s==='.folder-disconnect-path'?codeEl:s==='input[name="removeCopy"]'?chkEl:null,codeEl,chkEl};
  return d;
 }};
 f.app.append=()=>{};
 await f.click('project-tab','ai');
 assert.match(f.app.innerHTML,/data-workspace-action="project-folder-disconnect"[^>]*hidden/);
 await f.click('project-folder-status');
 onState({state:'connected',folder:'/Users/example/team-repo',otherProject:null,revision:'rev1'});
 assert.equal(disconnectBtn.hidden,false,'X disconnect button appears once folder is connected');
 await f.handlers.click({preventDefault(){},target:{closest:()=>disconnectBtn}});
 await new Promise(r=>setTimeout(r,20));
 assert.equal(openedDialog.codeEl.textContent,'/Users/example/team-repo');
 assert.match(openedDialog.innerHTML,/로컬 맥락 사본\(\.tmgo\/context\)도 함께 지우기/);
 assert.deepEqual(structuredClone(disconnects),[{removeCopy:true}]);
 assert.equal(disconnectBtn.hidden,true,'X disconnect button hides after disconnect');
 assert.match(statusEl.textContent,/로컬 맥락 사본을 지웠어요/);
});

test('discussion lobby shows upload dropzone, pending decisions and open questions, and empty gaps with 대상 사용자 label',async()=>{
 const opening={schema:'purpose-v1',answers:[],map:{revision:2,nodes:{'added:p':{role:'problem',content:'문제 정하기',from:[],to:[],by:'owner'}},judgments:{'added:p':{status:'pending'}},questions:{'q1':{id:'q1',question:'API 비용을 어떻게 줄일까요?',status:'open',targetId:'added:p'}}},work:{records:[],tokens:[]}};
 const f=await projectFixture(opening,'owner',{projectType:'problem-solving',lobby:true});await f.click('project-tab','sessions');
 assert.match(f.app.innerHTML,/data-lobby-meeting-file/);assert.match(f.app.innerHTML,/회의록 파일 올리기/);assert.match(f.app.innerHTML,/빈 회의 문서 쓰기/);
 assert.match(f.app.innerHTML,/지금 논의가 필요한 결정/);assert.match(f.app.innerHTML,/data-judgment-row="added:p"/);assert.match(f.app.innerHTML,/API 비용을 어떻게 줄일까요\?/);assert.match(f.app.innerHTML,/회의에서 다루기/);
 assert.match(f.app.innerHTML,/지금 비어 있는 곳/);assert.match(f.app.innerHTML,/<strong>대상 사용자<\/strong>/);assert.doesNotMatch(f.app.innerHTML,/<strong>누구<\/strong>/);
});

test('active discussion shows 논의로 돌아가기 and cancels empty meeting without confirm prompt',async()=>{
 const html=renderDiscussionWorkspace({id:'m1',question:'빈 회의'},{owner:true,t:x=>x,esc:String,icon:n=>`[${n}]`});
 assert.match(html,/data-workspace-action="discussion-cancel" data-id="m1">/);assert.match(html,/논의로 돌아가기/);
 assert.doesNotMatch(renderDiscussionWorkspace({id:'m1',question:'빈 회의'},{owner:false,t:x=>x,esc:String,icon:()=>''}),/discussion-cancel/);
 const meeting={schema:DISCUSSION_SCHEMA,id:'m1',phase:'active',revision:2,question:'빈 회의',method:'explore',candidates:[],decisions:{},results:{}};
 let confirmCount=0;const realConfirm=globalThis.confirm;globalThis.confirm=()=>{confirmCount++;return true;};
 try{
  const f=await projectFixture({schema:'purpose-v1',phase:'active',answers:[],sharedMappings:[],mappings:[],meeting,meetingNotes:{meetingId:'m1',revision:0,text:''},work:{records:[],tokens:[]}},'owner',{projectType:'problem-solving',lobby:true,call:(action,input)=>{if(action==='discussions.cancel'){meeting.phase='cancelled';return {meeting};}return {};}});
  await f.click('project-tab','sessions');
  assert.match(f.app.innerHTML,/data-workspace-action="discussion-cancel" data-id="m1"/);
  await f.click('discussion-cancel',undefined,'m1');
  const cancelCall=f.inputs.find(x=>x.action==='discussions.cancel');
  assert.deepEqual(structuredClone(cancelCall.input),{projectId:'project',meetingId:'m1',expectedRevision:2});
  assert.equal(confirmCount,0,'empty meeting exits immediately without confirm');
 }finally{globalThis.confirm=realConfirm;}
});

test('service brand uses horizontal tmgo-logo-wide.png on welcome and wide sidebar while keeping tmgo-logo.png for compact rail',async()=>{
 const welcome={innerHTML:'',addEventListener(){},querySelector:()=>null};
 mount({app:welcome,icon:()=>'',esc:String,call:async()=>({}),watch:next=>next({ready:true,user:null,configured:true})});
 assert.match(welcome.innerHTML,/src="\.\/tmgo-logo-wide\.png" alt="팀고"/);
 assert.doesNotMatch(welcome.innerHTML,/팀플은 계속되어야 한다|<span>팀고<\/span>/);
 const f=await projectFixture({schema:'purpose-v1',answers:[],map:{revision:0,nodes:{}},work:{records:[],tokens:[]}},'owner');
 assert.match(f.app.innerHTML,/class="workspace-brand"[^>]*><img class="brand-wordmark" src="\.\/tmgo-logo-wide\.png"[^>]*><span class="brand-symbol"[^>]*><img class="brand-logo" src="\.\/tmgo-logo\.png"/);
});

test('AI setup prompts require pre-install confirmation and manual panel exposes --uninstall commands',async()=>{
 const f=await projectFixture({question:'질문',answers:[],work:{records:[],tokens:[]}});
 await f.click('project-tab','ai');
 for(const [id,provider] of [['claude','claude'],['codex','codex'],['antigravity','antigravity']]){
  if(id!=='claude')await f.click('ai-client',undefined,id);
  const html=f.app.innerHTML;
  assert.match(html,/data-ai-install-dir[^>]*value="~\/\.tmgo"/,id);
  assert.match(html,/설치할 위치 안내와 사용자 확인:/,id);
  assert.match(html,/확인하기 전에는 어떤 파일도 만들거나 수정하지 마/,id);
  assert.match(html,new RegExp(`node ~\\/\\.tmgo\\/tmgo-runner\\.mjs ${provider} --uninstall`),id);
  assert.match(html,/node ~\/\.tmgo\/tmgo-runner\.mjs --uninstall/,id);
  if(id==='codex')assert.match(html,/~\/\.tmgo\/plugins\/tmgo-codex/,id);
 }
});

test('editing 전역 설치 폴더 updates prompts and commands locally without server calls and resets cleanly',async()=>{
 const locale=localeFixture(),handlers={},storage=new Map(),serverCalls=[];
 let html='',focused=false;
 const makeBtn=(val='')=>({dataset:{workspaceAction:'copy-code',value:val}});
 const stateDom={
  reset:{hidden:true},
  err:{textContent:'',hidden:true},
  summary:{innerHTML:''},
  promptCopy:makeBtn(''),
  promptPre:{textContent:''},
  cmds:{unix:{code:{textContent:''},btn:makeBtn('')},windows:{code:{textContent:''},btn:makeBtn('')},stop:{code:{textContent:''},btn:makeBtn('')},uninstall:{code:{textContent:''},btn:makeBtn('')},'uninstall-all':{code:{textContent:''},btn:makeBtn('')},'setup-sh':{code:{textContent:''},btn:makeBtn('')},'setup-ps1':{code:{textContent:''},btn:makeBtn('')}},
  input:{value:'~/.tmgo',matches:s=>s==='[data-ai-install-dir]',closest:s=>s==='[data-ai-client-view]'?activeView:null,focus(){focused=true;}}
 };
 for(const box of Object.values(stateDom.cmds))box.querySelector=s=>s==='code'?box.code:s==='[data-workspace-action="copy-code"]'?box.btn:null;
 const activeView={
  dataset:{aiClientView:'codex'},
  hidden:false,
  querySelector(s){
   if(s==='[data-workspace-action="ai-install-dir-reset"]')return stateDom.reset;
   if(s==='[data-ai-install-error]')return stateDom.err;
   if(s==='[data-ai-install-summary]')return stateDom.summary;
   if(s==='[data-ai-prompt-copy]')return stateDom.promptCopy;
   if(s==='[data-ai-prompt-box] pre')return stateDom.promptPre;
   if(s==='[data-ai-install-dir]')return stateDom.input;
   const m=s.match(/^\[data-ai-cmd="([^"]+)"\]$/);
   return m?stateDom.cmds[m[1]]||null:null;
  }
 };
 const panel={
  innerHTML:'',
  querySelectorAll:s=>s==='[data-ai-client-view]'?[activeView]:[],
  querySelector:s=>s==='[data-ai-client-view="codex"]'?activeView:null,
  ownerDocument:{createElement:()=>({dataset:{},hidden:false,set innerHTML(v){html=v;}})},
  append(){html=panel.innerHTML;}
 };
 const app={
  addEventListener:(name,fn)=>listen(handlers,name,fn),
  querySelectorAll:()=>[],
  querySelector:s=>s==='[data-ai-client-panel]'&&html.includes('data-ai-client-panel')?panel:null
 };
 Object.defineProperty(app,'innerHTML',{get:()=>html,set:v=>{html=v;}});
 const localStorage={getItem:k=>storage.has(k)?storage.get(k):null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const runMount=runInNewContext(code+'\nmountWorkspace',{...locale,localStorage,openHelpGuide:()=>{},helpGuidePage,helpGuideContent,...delegateApi,runTimeline,outlineDocument,validOutlineId,TEAM_AI_CATALOG,AI_PURPOSES,renderValidityTable,renderImplementationTree,statusMark,judgmentControls,isValidityJudgment,isReviewable,judgmentStatus,JUDGMENT_STATUS,isDiscussion,discussionLook,DISCUSSION_LOOKS,discussionEntry,renderDiscussionWorkspace,openDiscussionStart,mountDiscussionResults,GOAL_PRESETS,nodeProse,mountMeetingWorkbench,renderWorkbench,workbenchKinds,mapMarkdown,withSlots,owners,REVIEW_THEMES,sourceView,sourceRanges,nodifyPicks:()=>null,clearNodifyPicks:()=>{},mountNodify:()=>{},nodifyAdditions:()=>({nodes:{},memos:{}}),reviewRelations,methodsFor,isProblemTopology,sharedPreparation,mountMethodPreparation,renderMarkdown,presentationQuestions,unansweredQuestions,deckCards,capacityReview,openRebuttals,rebuttalIds,peerColor,PROFILE_COLORS,setWriterTranslation,mountDocumentWriters,setWriterImporter,notionStatus,connectNotion,disconnectNotion,pickNotionPage,importNotionPage,exportToNotion,setNotionContext,mountWeightTriangle,mountQaDocument,mountMeetingNotes,MEETING_FILE_ACCEPT,readMeetingFile,nodeTitle,mountNodePreviews,renderNodeDocument,clearTimeout,setTimeout,connectLiveProject:()=>({render(){},dispose(){}}),connectLocalFolder:()=>({close(){},disconnect:async()=>{}}),renderProblemChoice:()=>'problem choice',mountSharedPreparation,mountContentTranslation,mountProjectData,moveItem,mountReordering,structuredClone,mountEvidenceTypes,setAccountProfile,isSolutionTopology,PROJECT_TYPES,NODE_TYPES,scheduleLines,projectKind,PREPARATION_ITEMS,PREPARATION_MODES,preparationItems,openingQuestion,translateQuestion,questionMarkup,personalQuestion,answerKey,FORM_ITEMS,FORM_TOPOLOGY,formItems,formPreparationItems,qrcode,openingGraph,sharedGraph,mountOpeningGraph,mapControls,nodeCard,nodeIcon,futureDiscussionGraph,firstSessionDraft,mountFirstSession,meetingGraph,renderMeeting,meetingFocus,decisionMark,memoParents,addable,linkPlan,nextRoles,previousRoles,nodeRole,additionPlan,draftPrompt,retargetable,suggestedLinks,linkOptions,renderMaterial,renderMaterials,nodeDescription,renderNodeAssets,renderNodeContent,nodeText,formSubmission,projectFileUrl:async()=>'',uploadProjectFile:async()=>({}),downloadProjectFile:async()=>{},agendaCards,preparationCards,MEMO_TOPICS,meetingMappings,renderAgendaDeck,renderAgendaContext,historyGraph,renderHistory,meetingMarkdown,URL,URLSearchParams,location:{search:'?workspace=project&tab=ai'}});
 runMount({classicDiscussion:true,app,icon:()=>'',esc:v=>String(v).replaceAll('<','&lt;'),watch:fn=>fn({ready:true,configured:true,user:{uid:'owner'}}),call:async action=>{serverCalls.push(action);if(action==='account')return {profile:{name:'이름'},projects:[]};if(action==='projects.get')return {project:{id:'project',name:'팀고',projectType:'problem-solving',ownerId:'owner',accessRevision:1},members:[{uid:'owner',name:'이름',role:'owner'}],opening:{answers:[],map:{revision:0,nodes:{}},work:{records:[],tokens:[]}}};return {};}});
 await new Promise(r=>setImmediate(r));
 const beforeInputCalls=serverCalls.length;

 stateDom.input.value='~/tools/tmgo';
 await handlers.input({target:stateDom.input});
 assert.equal(serverCalls.length,beforeInputCalls,'custom install dir stays local only');
 assert.equal(storage.get('tmgo.installDir'),'~/tools/tmgo');
 assert.equal(stateDom.reset.hidden,false);
 assert.equal(stateDom.err.hidden,true);
 assert.match(stateDom.promptCopy.dataset.value,/D=~\/tools\/tmgo; mkdir -p "\$D" && curl/);
 assert.match(stateDom.promptCopy.dataset.value,/~\/tools\/tmgo\/plugins\/tmgo-codex/);
 assert.equal(stateDom.promptPre.textContent,stateDom.promptCopy.dataset.value);
 assert.equal(stateDom.cmds.stop.btn.dataset.value,'node ~/tools/tmgo/tmgo-runner.mjs codex --stop');
 assert.equal(stateDom.cmds.uninstall.code.textContent,'node ~/tools/tmgo/tmgo-runner.mjs codex --uninstall');
 assert.equal(stateDom.cmds['uninstall-all'].btn.dataset.value,'node ~/tools/tmgo/tmgo-runner.mjs --uninstall');

 stateDom.input.value='../bad';
 await handlers.input({target:stateDom.input});
 assert.equal(stateDom.err.hidden,false);
 assert.match(stateDom.err.textContent,/\.\.이나 최상위 폴더만 쓸 수 없어요/);
 assert.equal(storage.get('tmgo.installDir'),'~/tools/tmgo','invalid path never overwrites stored valid path');
 assert.equal(stateDom.cmds.uninstall.code.textContent,'node ~/.tmgo/tmgo-runner.mjs codex --uninstall','invalid path falls back safely to ~/.tmgo');

 const resetTarget={dataset:{workspaceAction:'ai-install-dir-reset'},closest:s=>s==='[data-ai-client-view]'?activeView:null};
 await handlers.click({preventDefault(){},target:{closest:s=>s==='[data-workspace-action]'?resetTarget:null}});
 assert.equal(stateDom.input.value,'~/.tmgo');
 assert.equal(storage.has('tmgo.installDir'),false);
 assert.equal(stateDom.reset.hidden,true);
 assert.equal(stateDom.err.hidden,true);
 assert.equal(focused,true);
 assert.equal(stateDom.cmds.uninstall.btn.dataset.value,'node ~/.tmgo/tmgo-runner.mjs codex --uninstall');
 assert.equal(serverCalls.length,beforeInputCalls,'reset triggers no server call');
});
