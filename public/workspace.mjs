import {connectLocalFolder} from './local-project-folder.mjs';
import {setCanvaReady,runTimeline} from './slide-composer.mjs';
import {CLAIM_TIMEOUT_MS,delegateButton,delegateOptions,resumeButton,chatButton,delegateEvent,setReceivers,chosenReceiver,chosenInput,aiMark,receiverName,offReason,offFix,receiverOld,runnerCommand} from './delegate-control.mjs';
import {outlineDocument,validOutlineId} from '../functions/outline-merge.mjs';
import {TEAM_AI_CATALOG,AI_PURPOSES} from '../functions/team-ai-catalog.mjs';
import {renderValidityTable,renderImplementationTree,statusMark,kindLabel,judgmentControls,rememberFold} from './idea-context.mjs';
import {activateWorkspaceTab,tabKey,workspaceTabs} from './workspace-tabs.mjs';
import {isDiscussion} from '../functions/discussion-results.mjs';
import {renderDiscussionWorkspace,openDiscussionStart,mountDiscussionResults} from './discussion-workspace.mjs';
import {nodeProse,nodeTitle} from './node-preview.mjs';
import {mapMarkdown} from './map-markdown.mjs';
import {mountNodify,nodifyPicks,clearNodifyPicks,sourceView,sourceRanges} from './nodify-view.mjs';
import {coachTour} from './coach-marks.mjs';
import {openHelpGuide,helpGuidePage,helpGuideContent,setHelpScene,playHelpScene} from './help-guide.mjs';
import {playWelcomeScene,cycleSegments,WELCOME_SEGMENTS} from './welcome-scene.mjs';
import {nodifyAdditions,resolutions,applyResolutions} from '../functions/nodify-map.mjs';
import {methodsFor,mountMethodPreparation} from './method-preparation.mjs';
import {renderMarkdown} from './markdown-preview.mjs';
import {unansweredQuestions} from './presentation-questions.mjs';
import {mountWeightTriangle} from './weight-triangle.mjs';
import {mountQaDocument} from './qa-document.mjs';
import {mountMeetingNotes} from './meeting-notes.mjs';
import {MEETING_FILE_ACCEPT,readMeetingFile} from './meeting-import.mjs';
import {demoMode,DEMO_PROJECT_NAME,DEMO_MEETING_TITLE,DEMO_MEETING_TEXT} from './demo-mode.mjs';
// 테스트는 import 줄을 빼고 이 파일을 실행하므로, 시연 모드가 없는 곳에서는 꺼진 것으로 본다.
const demoOn=()=>typeof demoMode==='function'&&demoMode();
import {mountMeetingWorkbench,renderWorkbench,workbenchKinds} from './meeting-workbench.mjs';
import {mountSharedPreparation} from './shared-preparation.mjs';
import {mountGoalPlanner} from './goal-planner.mjs';
import {mountRoutePlanner} from './route-planner.mjs';
import {mountContentTranslation} from './content-translation.mjs';
import {mountEvidenceTypes} from './evidence.mjs';
import {openRebuttals,rebuttalIds} from '../functions/evidence-types.mjs';
import {mountProjectData} from './project-data.mjs';
import {connectLiveProject} from './live-project.mjs';
import {peerColor} from './live-slides.mjs';
import {moveItem,mountReordering} from './reorder.mjs';
import {mountImageEditor} from './image-editor.mjs';
import {historyGraph,renderHistory,meetingMarkdown,decisionHistory} from './history.mjs';
import {meetingGraph,renderMeeting,meetingFocus,decisionMark} from './meeting.mjs';
import {agendaCards,preparationCards,MEMO_TOPICS} from '../functions/agendas.mjs';
import {scheduleLines} from '../functions/schedule.mjs';
import {meetingMappings,memoParents,cardTargets,addable,linkPlan,nextRoles,previousRoles,nodeRole,additionPlan,draftPrompt,retargetable,suggestedLinks,linkOptions} from '../functions/preparation-graph.mjs';
import {renderAgendaDeck,renderAgendaContext,agendaDetails,deckCards} from './agenda-deck.mjs';
import {firstSessionDraft,mountFirstSession} from './first-session.mjs';
import qrcode from './qrcode.mjs';
import {withSlots,owners,isValidityJudgment,isReviewable,judgmentStatus,JUDGMENT_STATUS} from '../functions/project-schema.mjs';
import {openingGraph,sharedGraph,mountOpeningGraph,mapControls,nodeCard,nodeIcon,futureDiscussionGraph} from './workspace-graph.mjs';
import {watchAccount,callWorkspace,setAccountProfile,uploadProjectFile,downloadProjectFile,projectFileUrl} from './account.mjs';
import {cachedProjectFileUrl,collectProjectImagePaths,preloadProjectFiles,preloadStaticImages} from './image-cache.mjs';
const STATIC_IMAGES=['./tmgo-logo.png','./tmgo-logo-wide.png','./help-review.webp','./help-meeting.webp','./help-decisions.webp','./help-ai.webp','./help-documents.webp','./setup-run-claude.png','./setup-run-codex.png','./setup-run-antigravity.png','./setup-consent-claude.png','./setup-consent-codex.png','./setup-consent-antigravity.png','./setup-runner-on.png','./setup-timeline.png','./codex-mark.png','./antigravity-mark.svg','./inspector-mark.svg','./promptfoo-mark.svg','./spec-kit-mark.webp','./ponytail-mark.png'];
import {mountDocumentWriters,setWriterTranslation,setWriterImporter} from './document-writer.mjs';
import {notionStatus,connectNotion,disconnectNotion,pickNotionPage,importNotionPage,exportToNotion,setNotionContext} from './notion.mjs';
import {nodeText,nodeDescription,renderNodeAssets,renderMaterial,renderMaterials,renderNodeContent,renderNodeDocument,formDraft,mountPreparationForm,formSubmission,pickSource} from './preparation-form.mjs';
import {REVIEW_THEMES} from '../functions/review-guide.mjs';
import {discussionLook,DISCUSSION_LOOKS,isSolutionTopology,isProblemTopology,sharedPreparation,PROJECT_TYPES,NODE_TYPES,projectKind,PREPARATION_ITEMS,PREPARATION_MODES,preparationItems,openingQuestion,translateQuestion,questionMarkup,personalQuestion,answerKey,FORM_ITEMS,FORM_TOPOLOGY,formItems,formPreparationItems,PROFILE_COLORS} from './project-types.mjs';
import {t,language,setLanguage,watchLanguage,dateLabel,timeLabel,LANGUAGES} from './locale.mjs';

const TEAM_AI_DETAILS={
  'paper-orchestra':[['논문','문헌검토','LaTeX','API키'],'아이디어와 실험 기록을 바탕으로 개요, 문헌 검토, 본문과 도표를 차례로 만드는 학술 글쓰기 하네스입니다. LaTeX 원고와 PDF 논문을 만들 때 쓸 수 있어요. Python 3.11, 별도 모델 API 인증과 LaTeX 환경이 필요하며, Claude, Codex 로그인만으로 실행되지는 않아요. 팀에서 켠 뒤 적용하기를 요청하면 내 AI가 설치와 준비 상태를 확인합니다.'],
  'visual-explainer':[['흐름 그림','HTML'],'개념, 구조, 흐름을 한 장의 HTML 그림으로 그려 설명합니다. 보고서와 발표에 넣을 전체 흐름 그림을 만들 때 쓸 수 있어요.'],
  inspector:[['MCP','호출검사'],'MCP 서버에 연결해 어떤 도구가 보이는지 확인하고, 예시 입력으로 직접 호출해 응답을 봅니다. 팀의 AI에서 연결 오류가 났을 때 어디까지 동작하는지 확인할 수 있어요.'],
  promptfoo:[['프롬프트','회귀검사'],'같은 입력과 기대 조건으로 프롬프트나 모델을 여러 번 비교합니다. 팀의 요약 방식이나 출력 형식을 바꿀 때 기존 예시가 여전히 통과하는지 볼 수 있어요.'],
  'spec-kit':[['기능명세','작업계획'],'기능 명세, 구현 계획, 작업 목록을 순서대로 정리하는 템플릿과 명령을 제공합니다. 합의한 기능을 구현 전에 확인하고 여러 작업으로 나눌 때 쓸 수 있어요.'],
  pptx:[['발표','슬라이드'],'PPTX를 만들거나 기존 슬라이드를 편집하는 작업 지침입니다. 발표 자료의 글과 그림을 배치하고, 생성한 장에서 잘림이나 겹침을 확인할 때 쓸 수 있어요.'],
  docx:[['보고서','Word'],'Word 문서를 만들거나 편집하는 작업 지침입니다. 제목, 표, 목록이 있는 보고서를 작성하고 페이지에 어떻게 보이는지 확인할 때 쓸 수 있어요.'],
  'frontend-design':[['UI','레이아웃'],'새 화면을 만들거나 기존 화면을 개편할 때 시각 방향을 잡는 디자인 지침입니다. 글자 크기, 색, 간격을 정하기 전에 누가 어느 상황에서 화면을 쓰는지 먼저 살펴요.'],
  unslop:[['UI점검','화면개선'],'이미 만들어진 화면에서 정보가 묻히는 곳과 불필요한 장식을 찾아 고치는 디자인 스킬입니다. 시선이 가야 할 내용과 버튼이 잘 드러나는지 점검할 때 쓸 수 있어요.'],
  ponytail:[['변경범위','검증'],'기존 코드를 먼저 활용하고 필요한 변경에 집중하도록 안내하는 개발 플러그인입니다. 작은 기능 수정이나 버그를 고칠 때 변경 범위와 확인할 동작을 정하는 데 쓸 수 있어요.']
};

// A shared elaboration card in the meeting: every member may rewrite or merge it (D201).
const meetingCard=(meeting,id)=>!!meeting?.cardDecisions&&meeting.candidates.some(c=>isSolutionTopology(c.preparation?.topology)&&cardTargets(c).some(n=>n.id===id));
// Checks a meeting left on adopted cards that a verification has not answered yet (D201).
const openChecks=(checks={},nodeId)=>Object.entries(checks||{}).map(([id,c])=>({...c,id})).filter(c=>c.outcome==='open'&&(nodeId===undefined||c.nodeId===nodeId));
// An inline node editor is a block writer over a hidden textarea; the text lives in that textarea.
const editorText=el=>el.value??el.closest?.('.document-writer')?.querySelector('textarea')?.value??'';
const errorText=error=>{
  const code=String(error?.code||'');
  const fallback={'functions/invalid-argument':'입력 내용을 확인해 주세요.','functions/failed-precondition':'현재 상태에서 요청을 완료할 수 없습니다. 새로고침 후 다시 시도해 주세요.','functions/permission-denied':'이 작업을 수행할 권한이 없습니다.','functions/not-found':'요청한 항목을 찾지 못했습니다.','functions/resource-exhausted':'요청이 많습니다. 잠시 후 다시 시도해 주세요.','functions/already-exists':'같은 요청이 이미 처리되었습니다. 새로고침해 주세요.'};
  const message=String(error?.message||'').replace(/\s*\[\d{3}\]$/,'');
  if(fallback[code])return language()==='ko'||t(message)!==message?t(message):t(fallback[code]);
  if(code==='functions/unauthenticated')return t('로그인이 만료되었습니다. 다시 로그인해 주세요.');
  return t('서버에 연결하지 못했습니다. Functions 연결 상태를 확인하고 다시 시도해 주세요.');
};
// 대안 sets meeting records left (meeting.nodified.alternatives), each member with the team's choice on the map
// (map.alternatives): a member that reached the map is taken unless left out; one that did not is left out unless taken.
const altSets=opening=>(opening?.history||[]).flatMap(meeting=>(meeting.nodified?.alternatives||[]).map((set,k)=>({meetingId:meeting.id,k,topic:set.topic||'',members:set.nodes.map((x,i)=>{const c=opening?.map?.alternatives?.[`${meeting.id}:${k}`]?.[i];return {i,role:x.role,content:x.content||'',nodeId:c?.nodeId||x.id||null,status:c?.status||(x.id?'adopt':'exclude')};})})));
export function profileFields(profile={},user={}) {
  return {name:profile.name||user.displayName||'',email:profile.email||user.email||'',github:profile.github||'',phone:profile.phone||'',studentId:profile.studentId||''};
}
// A malformed code and an expired or unknown one look the same to the person joining.
const INVALID_INVITE=['functions/not-found','functions/invalid-argument'];
// A wrong address, a deleted project and a project you left all look the same: the project cannot be opened.
const UNAVAILABLE_PROJECT=['functions/invalid-argument','functions/permission-denied','functions/not-found'];
// Google "G" logo for the sign-in button (Google sign-in branding guidelines).
const GOOGLE_G='<svg class="google-g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
// GitHub mark (octicon mark-github), shown in place of the word "GitHub".
const GITHUB_MARK='<svg class="github-mark" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" role="img" aria-label="GitHub"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';
export function mountWorkspace({app,icon,esc,watch=watchAccount,call=callWorkspace,classicDiscussion=false}) {
  const params=new URLSearchParams(location.search),invitation=params.get('invite'),mcpRequest=params.get('mcp_authorize');
  const workspaceId=params.get('workspace');
  // What each first-visit tour points at: [target, title, what to know there]. Missing targets are skipped.
  const COACH_TOURS=Object.fromEntries(Object.entries({
    project:[['.workspace-help','처음이라면 사용 안내','참여부터 회의 정리, 결정 반영과 AI 활용까지 전체 흐름을 볼 수 있어요. 언제든 다시 열 수 있어요.'],['nav:has(> .nav-primary)','왼쪽 탭','각자의 AI와 확인한 결정이 공동 맥락에 쌓여요. 팀은 논의에서 다시 확인해요.',[['논의','이미 반영된 결정을 함께 확인하고 고쳐요.'],['AI 작업','내 AI 연결과 팀이 고른 설정을 관리해요.'],['아이디어','결정과 이유, 근거를 읽고 바로 고쳐요.'],['그 밖','개요, 예상 질문, 자료실, 기록은 필요할 때 열어요.']]]],
    // The choices the first field feedback found unclear (2026-11-11): what 필수/권장/제외 do, whether 권장 is enough, and
    // which start button fits.
    collaboration:[['[data-meeting-notes-host]','회의 내용을 모아요','직접 적거나 PDF, DOCX, 텍스트 파일과 노션 문서를 가져오세요.'],['[data-discussion-results]','정리한 뒤 확인하고 반영해요','문구와 인용한 원문, 기존 결정과의 연결을 확인하세요. 마지막으로 맵에 넣고 마치기를 눌러요.']],
    scope:[['.scope-mode-guide','필수, 권장, 제외','',[['필수','팀원이 꼭 써야 준비를 마칠 수 있어요. 회의에서 꼭 비교할 것만 두세요.'],['권장','비워 둬도 준비를 마칠 수 있어요. 처음이라면 대부분 권장으로 둬도 괜찮아요.'],['제외','이번에는 묻지 않아요.']]]],
    prepare:[['.preparation-field','질문에 답하기','질문마다 생각을 적어요. 초록은 필수, 노랑은 권장이에요.'],['form footer button.primary[type="submit"]','준비 마치기','다 쓰면 눌러요. 회의에서 함께 볼 안이 돼요.'],['[data-workspace-action="meeting-start"]','회의 시작하기','팀이 모이면 눌러요.']],
    meeting:[['.meeting-tabs','정할 것','이번 회의에서 정할 주제와 AI 제안이에요. 하나를 골라요.'],['.meeting-focus','정하기','준비된 자료를 함께 보고, 정한 것을 적어 정하기를 누르면 아이디어 맵에 들어가요.'],['.decision-toggle','결정','채택, 다음에 정하기, 제외 중에 골라요.'],['.meeting-document-panel','회의 문서','나눈 이야기를 자유롭게 적어요.'],['[data-workspace-action="meeting-wrap"]','회의 마무리','다 정했으면 눌러 회의를 끝내요.']],
  }).map(([id,steps])=>[id,steps.map(([target,title,body,items])=>({target,title,body,items}))]));
  // Tabs in the four layers of the team wiki (wiki/team-llm-wiki.md ①): what people decide, what the team has settled (read by
  // AI), what was put in as it is, and the rules.
  const projectTabs=[['sessions','논의','session'],['ai','AI 작업','spark'],['ideas','아이디어','solution'],['board','일정','calendar'],['outline','보고서 / PPT','document-outline'],['questions','예상 질문','question'],['results','결과물','download'],['materials','자료실','file'],['versions','기록','history'],['settings','설정','settings']];
  // The sidebar (2026-11-19, user: "좌측 탭이 상당히 더러워진 것 같은데", "일정쪽은 ... 빼버릴까"): two plain blocks, no group
  // names. 일정 is out of the sidebar for now; its data and page stay (recommendations still read deadlines).
  const NAV_TABS=[['sessions','ai','ideas','outline','results','questions'],['materials','versions','settings']];
  const scopeModes=PREPARATION_MODES.filter(m=>m.id!=='later');
  const scopeItems=items=>({...items});
  // Open rebuttals and follow-ups share one record (map.rebuttals); follow-ups are opened by a meeting (kind 'followup').
  // A 구현 이슈 (kind 'issue', opened by a 담당자's 구현 끝) is a follow-up too.
  const followUp=r=>['followup','issue'].includes(r.kind),rebutsOf=id=>openRebuttals(opening?.map?.rebuttals,id).filter(r=>!followUp(r)),followUpsOf=id=>openRebuttals(opening?.map?.rebuttals,id).filter(followUp);
  // First preparation scope: 필수/권장/제외, ordered by how often each element appears in final READMEs (59 projects,
  // output/p-readme-given-meeting.xlsx: 만들 것 92%, 좋아지는 것 44%, 범위 39%, 불편 31%, 누구 29%, 기존과 다른 점 19%;
  // reality has no node type there). The first SCOPE_SHOWN stay open, the rest fold.
  const firstModes=PREPARATION_MODES.map(mode=>mode.id==='later'?{...mode,label:'제외'}:mode),SCOPE_ORDER=['solution','effect','feasibility','importance','audience','difference','reality'],SCOPE_SHOWN=3;
  const scopeRank=id=>{const i=SCOPE_ORDER.indexOf(id);return i<0?SCOPE_ORDER.length:i;};
  // Keep existing links to team and sources working inside their new homes.
  let projectTab=params.get('tab')==='goals'?'board':['reports','materials'].includes(params.get('tab'))||params.get('panel')==='materials'?'materials':params.get('tab')==='team'?'settings':projectTabs.some(([id])=>id===params.get('tab'))?params.get('tab'):'ideas',answerDraft=null;
  let inviteLanding=false,state=null,profile=null,accountLoaded=false,projects=[],project=null,members=[],opening=null,epoch=0,busy=false,editing=false,inviteResult=null,creation=null;
  let localFolder={state:'idle'},folderConnection=null,lobbyImportStatus='';
  let aiPanel=null,aiClient='claude',aiMine=null,teamSetupTab='rules',catalogPurpose='all',outlineMode='nodes',aiIntro=false,meetingAi=null;
  const aiClients={claude:'Claude Code',codex:'Codex',antigravity:'Antigravity',other:'다른 AI 도구'};
  // Codex mark from the official desktop app. Antigravity mark from https://antigravity.google/press.
  const clientIcon=id=>id==='codex'||id==='antigravity'?`<img class="ai-tool-mark" src="./${id}-mark.${id==='codex'?'png':'svg'}" alt="" width="20" height="20">`:icon(id==='other'?'link':id);
  let selectedAgenda='',selectedProposal='',proposalDrafts={},proposalsLoaded=false,graphView={},meetingView={};
  let prepWriter=null,inlineWriters=null,meetingEditing=null,editCaret=null,textPress=null,pressCaret=null,meetingSaveTimer=null,blankPress=null,afterInlineSave=null;
  let meetingSelection=null,meetingProposal=null,meetingCentered=null,meetingPositions={},meetingDrafts={},meetingPreparing=false,meetingConfirming=false,wrapStep=0,mapPreview=false,memoLinking=null;
  let outlineId=validOutlineId(params.get('outline'))?params.get('outline'):'',outlineNaming=null;
  let materialSection=params.get('canva')&&params.get('tab')==='materials'?'results':null,materialPick=params.get('source'),prepEditing=null,prepWriting=null,prepDrafts=Object.create(null),prepReading=new Map();
  let recordMeeting=params.get('meeting'),recordSelection=params.get('node'),recordPreview=false,recordView=recordSelection?'graph':'minutes',recordSource=null;
  let rebutting=null,agendaIndex=0,agendaBrowseAll=false,weightsOpen=false,meetingNotes=null,meetingWorkbench=null,discussionResults=null,agendaRecommending=null,agendaDropping=null,materialEditing=null,adding=null,addMenu=false,pressed=null,clicked=false,mapEditing=null,mapDrafts={},dataDrafts={},mapRemoving=null,memoPlanning=null,planningAgenda=false,removeMember='';
  let projectSort='updated';try{const saved=globalThis.localStorage?.getItem('tmgo.projectSort');if(['updated','name','created'].includes(saved))projectSort=saved;}catch{}
  let inlineSaveQueue=Promise.resolve(),inlineSavePending=0;
  let canvaChecked=false,inlineJudgment=null,judgmentWriters=null,futureVisible=false,rejectedVisible=false,navOpen=false,mapView=['nodes','schema'].includes(params.get('map'))?'nodes':'validity',validityFilter='all',validityKind='all',ideaEditor=null,originalsVisible=false,originalEditing=null;
  const navMedia=globalThis.matchMedia?.('(max-width:700px)');
  let graphPositions={},graphSelection=null,loading=false,firstDraft=null,requirementsDraft=null,editingRequirements=false,projectDanger=null,transferTarget='';
  let liveProject=null,liveProjectKey='',liveRefresh=null,goalController=null,projectDataController=null,evidenceController=null,graphControllers=[],translationFragments=[],painting=false,translationEnabled=false,translationDraft=null;
  let currentRender=null,settingsDraft=null,projectNameDraft=null,lastLanguage=language(),helpTopic='start',view=params.get('view')==='settings'?'settings':params.get('view')==='help'?'help':'projects';
  const accountRoot=globalThis.document?.querySelector('#account');
  const translationContext=()=>({projectId:project?.id,language:language(),fragments:translationFragments,enabled:translationEnabled&&view==='projects'&&!!app.querySelector('.workspace-project')});
  setWriterTranslation({context:translationContext,translate:input=>call('text.translate',input)});
  const contentTranslations=mountContentTranslation(app,{context:translationContext,translate:input=>call('text.translate',input),changed:value=>graphControllers.forEach(c=>c?.remeasure?.(value)),failed:error=>{translationEnabled=false;message(errorText(error));}});
  const savedTranslation=()=>{try{return !!state?.user&&localStorage.getItem('tmgo.contentTranslation.'+state.user.uid)==='1';}catch{return false;}};
  function savePreferences(){setLanguage(language());translationEnabled=translationDraft??savedTranslation();if(state?.user)try{localStorage.setItem('tmgo.contentTranslation.'+state.user.uid,translationEnabled?'1':'0');}catch{}translationDraft=null;}

  function paint(render,title,body,active='projects',actions='') {
    currentRender=render;
    if(active!=='project'||render===renderSettings){liveProject?.dispose();liveProject=null;liveProjectKey='';clearTimeout(liveRefresh);}
    const projectScreen=active==='project',activeProjectId=project?.id||workspaceId;
    if(!projectScreen||projectTab!=='ai'||view==='settings'){aiPanel=null;}
    // 예상 질문 shows how many questions still wait for an answer, like an unread count.
    const waiting=projectScreen&&project&&opening?unansweredQuestions(opening,aiQuestions()):0;
    // 결과물 shows how many results arrived since this person last opened the tab (2026-11-22, user: "결과물 탭을 따로 만들어서 …
    // 새로운 거 있으면 빨간 색으로"). Seen time is kept in this browser.
    const seenKey=project?`teamflow.results.seen.${project.id}`:'',seenAt=Number(globalThis.localStorage?.getItem?.(seenKey)||0);
    if(projectScreen&&project&&projectTab==='results')try{globalThis.localStorage?.setItem(seenKey,String(Date.now()));}catch{}
    const freshResults=projectScreen&&project&&opening&&projectTab!=='results'?Object.values(opening.decks||{}).filter(d=>(d.createdAt||0)>seenAt).length:0;
    const navLink=([id,label,symbol])=>`<a href="?workspace=${esc(activeProjectId)}&amp;tab=${id}" data-workspace-action="project-tab" data-tab="${id}" ${id==='settings'?`aria-label="${t('프로젝트 설정')}"`:''} ${projectTab===id&&view!=='settings'?'aria-current="page"':''}>${icon(symbol,projectTab===id&&view!=='settings')}<span>${t(label)}</span>${id==='questions'&&waiting?`<span class="nav-badge" aria-label="${t('답하지 않은 질문 {n}개',{n:waiting})}">${waiting>99?'99+':waiting}</span>`:''}${id==='results'&&freshResults?`<span class="nav-badge" aria-label="${t('새 결과물 {n}개',{n:freshResults})}">${freshResults>99?'99+':freshResults}</span>`:''}</a>`;
    const helpNavigation=`<button type="button" class="workspace-help sidebar-help" data-workspace-action="help" data-topic="${!projectScreen&&active==='help'?esc(helpTopic):'start'}"${!projectScreen&&active==='help'?' aria-current="page"':''}>${icon('info')}<span>${t('사용 안내')}</span></button>`;
    const navigation=projectScreen?`<div class="nav-primary">${projectTabs.filter(([id])=>NAV_TABS[0].includes(id)).sort((a,b)=>NAV_TABS[0].indexOf(a[0])-NAV_TABS[0].indexOf(b[0])).map(navLink).join('')}${helpNavigation}</div><div class="nav-secondary">${projectTabs.filter(([id])=>NAV_TABS[1].includes(id)).map(navLink).join('')}</div>`:`<a href="./" data-workspace-action="home" ${active==='projects'?'aria-current="page"':''}>${icon('projects',active==='projects')}${t('프로젝트')}</a>${helpNavigation}`;
    // Account listeners stay attached while only the workspace content is replaced.
    accountRoot?.remove();
    painting=true;try{app.innerHTML=`<div class="workspace-app${navOpen?' nav-open':''}${projectScreen?' workspace-project':''}${loading?' workspace-loading':''}"><button type="button" class="nav-backdrop" data-workspace-action="nav-close" aria-label="${t('탐색 닫기')}" ${navOpen?'':'hidden'}></button><aside class="workspace-sidebar" id="workspace-navigation" ${navMedia?.matches&&!navOpen?'inert':''}><button type="button" class="mobile-nav-close" data-workspace-action="nav-close" aria-label="${t('탐색 닫기')}">${icon('close')}</button><a class="workspace-brand" href="./" aria-label="${t(projectScreen?'내 프로젝트':'팀고')}" title="${t('내 프로젝트')}"><img class="brand-wordmark" src="./tmgo-logo-wide.png" alt="" height="28"><span class="brand-symbol" aria-hidden="true"><img class="brand-logo" src="./tmgo-logo.png" alt="" width="28" height="28"></span></a><nav aria-label="${t('탐색')}">${navigation}</nav><div class="sidebar-account"></div></aside><main class="project-home" ${navMedia?.matches&&navOpen?'inert':''}><header class="workspace-page-heading"><button type="button" class="mobile-nav-toggle" data-workspace-action="nav-toggle" aria-label="${t('탐색 열기')}" aria-controls="workspace-navigation" aria-expanded="${navOpen}">${icon('menu')}</button><h1${projectScreen&&render===renderProject?` data-translate-aside="${esc(title)}"`:''}>${esc(title)}</h1>${projectScreen?'<div class="project-peers" data-project-peers></div>':''}${actions}</header><div class="workspace-page-content" aria-busy="${loading}">${body}</div></main></div>`;}finally{painting=false;}
    if(accountRoot)app.querySelector('.sidebar-account').append(accountRoot);
    if(globalThis.document){document.documentElement.lang=language();document.title=t('팀고');}
    // Notion (D208): settings show the connection once known; a project screen offers Notion where it is connected.
    if(projectTab==='ai'&&project)paintLocalFolder();
    if(render===renderSettings&&state?.user&&accountLoaded&&!aiMine)void paintAiMine();
    if(render===renderSettings&&state?.user)void paintNotionSettings().then(()=>{const done=params.get('notion');if(done){if(globalThis.name==='tmgo-notion-import'&&globalThis.opener){globalThis.opener.postMessage({type:done==='connected'?'tmgo-notion-connected':'tmgo-notion-cancelled'},globalThis.location.origin);globalThis.close();return;}message(t({connected:'노션을 연결했어요.',cancelled:'노션 연결을 취소했어요.',error:'노션을 연결하지 못했어요. 다시 시도해 주세요.'}[done]||''),done==='connected');params.delete('notion');globalThis.history?.replaceState(null,'','?'+params.toString());}});
    if(projectScreen&&state?.user)void refreshNotion();
  }
  function setNavigation(open,focus=true){
    navOpen=!!open;app.querySelector('.workspace-app')?.classList.toggle('nav-open',navOpen);
    const side=app.querySelector('.workspace-sidebar'),main=app.querySelector('main.project-home'),backdrop=app.querySelector('.nav-backdrop'),toggle=app.querySelector('.mobile-nav-toggle');
    if(side)side.inert=!!navMedia?.matches&&!navOpen;if(main)main.inert=!!navMedia?.matches&&navOpen;
    if(backdrop)backdrop.hidden=!navOpen;toggle?.setAttribute('aria-expanded',String(navOpen));
    if(focus){const target=navOpen?app.querySelector('.mobile-nav-close'):toggle;if(navOpen&&globalThis.requestAnimationFrame)requestAnimationFrame(()=>{if(navOpen)target?.focus();});else target?.focus();}
  }
  const navigationResize=()=>setNavigation(false,false);navMedia?.addEventListener?.('change',navigationResize);
  const navigationKey=event=>{if(event.key==='Escape'&&navOpen&&!globalThis.document?.querySelector?.('dialog[open]')){event.preventDefault();setNavigation(false);}};globalThis.document?.addEventListener?.('keydown',navigationKey);
  function captureForms(){return [...(app.querySelectorAll?.('form[data-workspace-form]')||[])].map(form=>({kind:form.dataset.workspaceForm,fields:[...form.elements].filter(el=>el.name).map(el=>({name:el.name,value:el.value,checked:el.checked,type:el.type}))}));}
  function restoreForms(snapshots,focused){
    for(const snapshot of snapshots){
      const form=[...(app.querySelectorAll?.('form[data-workspace-form]')||[])].find(form=>form.dataset.workspaceForm===snapshot.kind);
      if(!form)continue;
      for(const field of snapshot.fields)for(const el of form.elements)if(el.name===field.name&&(el.type!=='radio'||el.value===field.value)){el.value=field.value;if(['radio','checkbox'].includes(el.type))el.checked=field.checked;}
      if(focused)form.elements.namedItem(focused)?.focus?.();
    }
  }
  async function localize() {
    if(formControllers[0]?.flush&&formControllers[0].dirty())try{await formControllers[0].flush();}catch{return;}
    if(projectDataController?.flush&&projectDataController.dirty())try{await projectDataController.flush();}catch{return;}
    const snapshots=captureForms(),focused=globalThis.document?.activeElement?.name,languageFocused=!!globalThis.document?.activeElement?.matches('[data-language]');
    const dialogOpen=app.querySelector('dialog[open]')?activeDialog:null;
    currentRender?.();
    if(dialogOpen==='join')modal();
    if(dialogOpen==='invite')renderInviteTools();
    restoreForms(snapshots,focused);
    if(languageFocused)app.querySelector('[data-language]:checked')?.focus();
  }
  let activeDialog=null;
  const info=text=>`<p class="workspace-info">${icon('info')}<span>${text}</span></p>`;
  function confirmStart(lines){
    const dialog=document.createElement('dialog');dialog.className='scope-dialog confirm-dialog';dialog.setAttribute('aria-labelledby','confirm-start-title');
    dialog.innerHTML=`<form method="dialog"><header><h3 id="confirm-start-title">${t('회의를 바로 시작할까요?')}</h3></header>${lines.map(line=>`<p>${esc(line)}</p>`).join('')}<footer><button type="submit" value="cancel">${t('취소')}</button><button type="submit" value="start" class="primary">${t('바로 시작')}</button></footer></form>`;
    app.append(dialog);dialog.showModal();
    return new Promise(resolve=>dialog.addEventListener('close',()=>{resolve(dialog.returnValue==='start');dialog.remove();}));
  }
  function confirmAiDisconnect(button){
    const dialog=app.ownerDocument?.createElement('dialog');
    if(!dialog)return Promise.resolve(false);
    dialog.className='scope-dialog ai-disconnect-dialog';
    dialog.setAttribute('aria-labelledby','ai-disconnect-title');
    dialog.setAttribute('aria-describedby','ai-disconnect-note');
    const label=button.dataset.label;
    dialog.innerHTML=`<form method="dialog"><span class="ai-disconnect-mark" aria-hidden="true">${icon('unlink')}</span>
      <h3 id="ai-disconnect-title">${t('AI 연결을 해제할까요?')}</h3>
      <p id="ai-disconnect-note"><strong>${esc(label)}</strong><span>${t('다시 쓰려면 이 도구를 연결해야 해요.')}</span></p>
      <footer><button type="submit" value="cancel" autofocus>${t('취소')}</button><button type="submit" class="danger" value="disconnect">${t('연결 해제')}</button></footer></form>`;
    app.append(dialog);dialog.showModal();
    return new Promise(resolve=>dialog.addEventListener('close',()=>{const confirmed=dialog.returnValue==='disconnect';dialog.remove();if(!confirmed)button.focus();resolve(confirmed);},{once:true}));
  }
  function confirmFolderDisconnect(button,folderPath){
    const dialog=app.ownerDocument?.createElement('dialog');
    if(!dialog)return Promise.resolve({confirmed:false,removeCopy:false});
    dialog.className='scope-dialog ai-disconnect-dialog folder-disconnect-dialog';
    dialog.setAttribute('aria-labelledby','folder-disconnect-title');
    dialog.setAttribute('aria-describedby','folder-disconnect-note');
    dialog.innerHTML=`<form method="dialog"><span class="ai-disconnect-mark" aria-hidden="true">${icon('unlink')}</span>
      <h3 id="folder-disconnect-title">${t('프로젝트 폴더 연결을 해제할까요?')}</h3>
      <p id="folder-disconnect-note"><code class="folder-disconnect-path"></code></p>
      <label class="folder-disconnect-option"><input type="checkbox" name="removeCopy"><span>${t('로컬 맥락 사본(.tmgo/context)도 함께 지우기')}</span></label>
      <small class="folder-disconnect-note">${t('프로젝트 파일과 결과물은 지우지 않아요.')}</small>
      <footer><button type="submit" value="cancel" autofocus>${t('취소')}</button><button type="submit" class="danger" value="disconnect">${t('연결 해제')}</button></footer></form>`;
    const code=dialog.querySelector('.folder-disconnect-path');
    if(code)code.textContent=folderPath||'';
    app.append(dialog);dialog.showModal();
    return new Promise(resolve=>dialog.addEventListener('close',()=>{
      const confirmed=dialog.returnValue==='disconnect',removeCopy=!!dialog.querySelector('input[name="removeCopy"]')?.checked;
      dialog.remove();if(!confirmed)button.focus();resolve({confirmed,removeCopy});
    },{once:true}));
  }
  // 작업 폴더를 한 번 묻기 (2026-12-07, user: "AI도구는 연결 되어 있는데 작업 폴더는 연결 안 되어 있으면 한 번 물어보겠니"): before a
  // request goes to my AI, ask this computer's runner whether the project has a folder. Without one the runner takes the request and
  // fails it, so the person chooses first. A runner that does not answer (off, old) gets the request as before.
  const folderSkipped=new Set();
  async function folderReady(){
    const id=project?.id,uid=state.user?.uid;
    if(!id||!uid||folderSkipped.has(id)||!myRunner())return true;
    if(localFolder.state==='connected')return true;
    const value=await Promise.race([new Promise(resolve=>{let conn=null,done=false;conn=connectLocalFolder({uid,project:id,call,mode:'status',onState:v=>{if(v.state==='checking'||done)return;done=true;resolve(v);queueMicrotask(()=>conn?.close());}});}),new Promise(resolve=>setTimeout(()=>resolve({state:'unavailable'}),8000))]);
    if(!['unbound','other'].includes(value.state)||project?.id!==id)return true;
    const dialog=app.ownerDocument?.createElement('dialog');if(!dialog)return true;
    dialog.className='scope-dialog ai-disconnect-dialog folder-ask-dialog';
    dialog.setAttribute('aria-labelledby','folder-ask-title');dialog.setAttribute('aria-describedby','folder-ask-note');
    dialog.innerHTML=`<form method="dialog"><span class="ai-disconnect-mark" aria-hidden="true">${icon('link')}</span>
      <h3 id="folder-ask-title">${t('이 프로젝트의 작업 폴더가 연결되지 않았어요')}</h3>
      <p id="folder-ask-note"></p>
      <footer><button type="submit" value="skip">${t('그대로 요청하기')}</button><button type="submit" class="primary" value="connect" autofocus>${t('폴더 연결하기')}</button></footer></form>`;
    dialog.querySelector('#folder-ask-note').textContent=value.state==='other'?t('이 컴퓨터는 지금 다른 프로젝트({name})의 폴더에 연결되어 있어요. 내 AI가 이 요청을 받아도 작업할 폴더가 없어 실패해요.',{name:value.otherProject||''}):t('내 AI가 이 요청을 받아도 작업할 폴더가 없어 실패해요.');
    app.append(dialog);dialog.showModal();
    const choice=await new Promise(resolve=>dialog.addEventListener('close',()=>{const v=dialog.returnValue;dialog.remove();resolve(v);},{once:true}));
    if(choice==='skip'){folderSkipped.add(id);return true;}
    if(choice==='connect'&&project?.id===id){
      const version=epoch;folderConnection?.close();
      folderConnection=connectLocalFolder({uid,project:id,call,mode:'manage',onState:v=>{if(version!==epoch||project?.id!==id||state.user?.uid!==uid)return;localFolder=v;paintLocalFolder();}});
      message(t('열린 창에서 폴더를 연결한 뒤 다시 요청해 주세요.'));
    }
    return false;
  }
  function message(text,success=false) {const target=app.querySelector('dialog[open] [data-workspace-status]')||app.ownerDocument?.activeElement?.closest('.settings-ai')?.querySelector('[data-workspace-status]')||app.querySelector('[data-workspace-status]');if(target){target.textContent=text;target.hidden=false;target.classList.toggle('is-success',success);}}
  // 연결된 서비스 (D208): Notion's state is asked after the page paints, so settings never wait on it.
  const aiSwitch=(action,id,enabled,label,disabled=false)=>`<button type="button" class="ai-switch" role="switch" aria-checked="${enabled}" aria-label="${esc(label)}" data-workspace-action="${action}" data-id="${esc(id)}" ${disabled?'disabled':''}></button>`;
  const aiStatus=connected=>`<span class="ai-client-status" role="img" aria-label="${t(connected?'연결 확인됨':'연결 전')}" title="${t(connected?'연결 확인됨':'연결 전')}">${connected?`<span class="decision-mark decision-accepted" aria-hidden="true">${icon('check')}</span>`:`<span class="ai-client-unlinked" aria-hidden="true"></span>`}</span>`;
  // Idle connections do not send heartbeat reads; request progress shows whether a job was received.
  // Update controls appear only on the person's own connection: an online runner updates directly via signal, an offline one keeps the copy command.
  const runnerState=(k,mine=true)=>{
    const on=!!k.runner;
    const old=mine&&k.lastUsedAt&&receiverOld(k);
    return `${t('채팅과 내 AI 연결')}, ${on?`<span class="runner-on">${t('연결 확인됨')}</span>`:t('연결 전')}${old?`, <span class="runner-old">${t('예전 버전')}</span>`:''}`;
  };
  const runnerUpdateButton=(k,mine=true)=>{
    if(!mine||!k?.runner||!k.lastUsedAt||!receiverOld(k))return '';
    const on=!!k.runner;
    return on
      ?`<button type="button" class="runner-update" data-workspace-action="runner-update" title="${esc(t('켜져 있는 내 AI 연결에 업데이트를 바로 보내요.'))}">${icon('refresh')}${t('바로 업데이트')}</button>`
      :`<button type="button" class="runner-update" data-workspace-action="copy-code" data-value="${esc(runnerCommand(k.runner))}" title="${esc(t('팀 저장소를 연 터미널이나 AI 채팅에 붙여 넣으면 최신으로 바뀌어요. 그 뒤로는 저절로 바뀌어요.'))}">${icon('copy')}${t('업데이트 명령 복사')}</button>`;
  };
  // One connection serves the chat (the plugin's connector) and the runner; the last use is whichever came last.
  const lastUse=k=>Math.max(k.lastUsedAt||0,k.chatUsedAt||0)||null;
  const accountClients=()=>new Set((aiMine?.connections||opening?.work?.tokens||[]).filter(k=>k.oauth||k.lastUsedAt).map(k=>connectedTool(k.label)));
  const disconnectAiButton=(k,account=false)=>`<button type="button" class="icon-button ai-disconnect" aria-label="${t('연결 해제')}" title="${t('연결 해제')}" data-workspace-action="${account?'mcp-mine-revoke':'mcp-token-revoke'}" data-id="${esc(k.id)}" data-label="${esc(k.label)}" data-project="${esc(k.projectId||'')}">${icon('close')}</button>`;
  function aiMineConnections(){
    const list=aiMine?.connections||[];
    if(!list.length)return '';
    return `<h3>${t('내 연결')}</h3><ul class="int-tokens">${list.map(k=>`<li class="${lastUse(k)?'':'is-idle'}"><span class="int-tile is-${connectedTool(k.label)}" aria-hidden="true">${clientIcon(connectedTool(k.label))}</span><div><strong>${esc(k.label)}</strong><small>${k.runner?runnerState(k):esc(k.follow?t('여는 프로젝트를 따라가요'):k.projectName||t('프로젝트'))}, ${t(k.write?'작업 올리기 허용':'읽기만')}, ${lastUse(k)?t('마지막 사용 {when}',{when:ago(lastUse(k))}):t('아직 쓰지 않음')}</small></div><span class="int-token-actions">${runnerUpdateButton(k,true)}${disconnectAiButton(k,true)}</span></li>`).join('')}</ul>`;
  }
  function aiMineProjects(){
    const projects=aiMine?.projects||[];
    return projects.length?`<details class="ai-project-access"><summary>${icon('settings')}<span>${t('프로젝트별 접근')}</span></summary><div class="ai-access-projects">${projects.map(p=>`<div><span>${esc(p.name)}</span>${aiSwitch('ai-access',p.id,p.aiAllowed!==false,p.name)}</div>`).join('')}</div></details>`:'';
  }
  async function paintAiMine(){
    const uid=state.user?.uid,previous=aiMine;
    let result;
    try{result=await call('mcp.mine',{});}catch(error){if(state.user?.uid===uid&&view==='settings')message(errorText(error));return;}
    if(state.user?.uid!==uid)return;
    aiMine=result;
    const connections=app.querySelector('[data-ai-connections]');
    if(connections)connections.innerHTML=aiMineConnections();
    const projects=app.querySelector('[data-ai-projects]');
    if(projects&&JSON.stringify(previous?.projects)!==JSON.stringify(result.projects)){
      const wasOpen=projects.querySelector('details')?.open;
      projects.innerHTML=aiMineProjects();
      if(wasOpen&&projects.firstElementChild)projects.firstElementChild.open=true;
    }
    const active=accountClients();
    if(app.querySelector('[data-team-setup-status]')&&opening?.work){
      opening.work.canSend=opening.work.aiAllowed!==false&&(result?.connections||[]).some(k=>(k.follow||k.projectId===project.id)&&k.write&&(k.oauth||k.lastUsedAt));
      paintTeamAiStatus(opening.work);
    }
    for(const cell of app.querySelectorAll?.('[data-ai-client-state]')||[])cell.innerHTML=aiStatus(active.has(cell.dataset.aiClientState));
  }
  async function paintNotionSettings(fresh=false){
    const row=app.querySelector('[data-notion-settings]');if(!row)return;const s=await notionStatus(fresh);if(!row.isConnected)return;
    // One row for Notion, then one line per connected workspace. 연결 추가 reopens Notion's screen to add a workspace or re-pick pages.
    const list=s.workspaces||[];
    row.innerHTML=`<div class="settings-connection-head"><span class="settings-connection-icon" aria-hidden="true">${icon('notion')}</span><div><strong>Notion</strong><span>${esc(!s.configured?t('아직 연결할 수 없어요. 준비 중이에요.'):s.connected?t('워크스페이스 {n}개에 연결됨',{n:list.length}):t('연결하면 노션 페이지를 논의와 자료로 가져오고, 기록과 예상 질문, 슬라이드를 노션으로 보낼 수 있어요.'))}</span></div>${!s.configured?'':`<button type="button" class="${s.connected?'':'primary'}" data-workspace-action="notion-connect" title="${t('노션 화면에서 워크스페이스를 고르고 공유할 페이지를 정해요. 이미 연결한 워크스페이스를 고르면 페이지만 바뀌어요.')}">${t(s.connected?'연결 추가':'노션 연결')}</button>`}</div>${list.length?`<ul class="settings-workspaces">${list.map(w=>`<li><span>${esc(w.name)}</span><button type="button" class="text" data-workspace-action="notion-disconnect" data-id="${esc(w.id)}">${t('연결 해제')}</button></li>`).join('')}</ul>`:''}`;
  }
  // Writers and screens offer Notion only when it is set up and connected.
  async function refreshNotion(){const s=await notionStatus();const available=!!(s.configured&&s.connected);setNotionContext({projectId:project?.id||'',available});
    setWriterImporter(available?{label:'노션에서 불러오기',symbol:icon('notion'),pick:async()=>(await pickNotionPage({t,esc,icon}))?.markdown||null}:null);}
  function renderSettings(){
    accountRoot?.querySelector('[data-account-menu]')?.removeAttribute('open');
    const index=LANGUAGES.findIndex(item=>item.id===language()),previous=LANGUAGES.findIndex(item=>item.id===lastLanguage);lastLanguage=language();
    if(state.user&&accountLoaded&&!settingsDraft)settingsDraft=settingsBaseline();
    const labels={name:'이름',email:'Gmail',github:'GitHub 핸들',phone:'전화번호',studentId:'학번'},logos={email:GOOGLE_G,github:GITHUB_MARK};
    const fields=settingsDraft?Object.entries(labels).map(([key,label])=>`<div class="settings-row"><label class="settings-field" for="settings-${key}"><strong>${logos[key]||''}${t(label)}</strong>${['phone','github','studentId'].includes(key)?` <span class="optional">${t('선택')}</span>`:''}<input id="settings-${key}" name="${key}" type="${key==='email'?'email':key==='phone'?'tel':'text'}" autocomplete="${{name:'name',email:'email',github:'off',phone:'tel',studentId:'off'}[key]}" maxlength="${{name:60,email:254,github:39,phone:30,studentId:20}[key]}" value="${esc(key==='email'?state.user.email||settingsDraft.email:settingsDraft[key])}" ${key==='email'?'readonly aria-readonly="true"':key==='name'?'required':''}>${key==='email'?``:''}</label>${key==='name'?'<span aria-hidden="true"></span>':`<label class="profile-visibility"><input type="checkbox" name="public-${key}" ${settingsDraft.visibility[key]?'checked':''}><span>${t('공개')}</span><span class="sr-only">${t(label)}</span></label>`}</div>`).join(''):'';
    paint(renderSettings,t('설정'),`<div class="settings-page"><section aria-labelledby="profile-settings-title"><h2 id="profile-settings-title">${t('프로필 정보')}</h2>${state.user&&accountLoaded?`<form id="settings-form" data-workspace-form="settings">${settingsDraft?`<fieldset class="settings-color"><legend>${t('내 색')}</legend><div>${PROFILE_COLORS.map(c=>`<label style="--avatar:${c}"><input type="radio" name="color" value="${c}" ${peerColor(state.user.uid,settingsDraft.color)===c?'checked':''}><span aria-hidden="true">${esc([...(settingsDraft.name||'?').trim()][0]||'?')}</span><span class="sr-only">${c}</span></label>`).join('')}</div></fieldset>`:''}${fields}<p class="workspace-status" data-workspace-status role="status" hidden></p></form>`:state.user?`<p class="sr-only" role="status">${t('계정 확인 중…')}</p>`:`<p class="settings-description">${t('로그인하면 프로필 정보를 관리할 수 있어요.')}</p><button class="settings-login" data-workspace-action="login">${t('Google로 로그인')}</button>`}</section>${state.user&&accountLoaded?`<section class="settings-connections" aria-labelledby="connections-title"><h2 id="connections-title">${t('연결된 서비스')}</h2><div class="settings-connection" data-notion-settings><strong>Notion</strong><span>${t('확인 중…')}</span></div></section><section class="settings-ai" aria-labelledby="ai-settings-title"><h2 id="ai-settings-title" tabindex="-1">${t('AI 연결')}</h2>${renderAiConnection()}<div class="settings-ai-mine" data-ai-connections>${aiMineConnections()}</div><div data-ai-projects>${aiMineProjects()}</div><p class="workspace-status" data-workspace-status role="status" hidden></p></section>`:''}<section class="settings-language-section" aria-labelledby="language-settings-title"><h2 id="language-settings-title">${t('언어')}</h2><fieldset class="language-track" aria-labelledby="language-settings-title" style="--language-index:${index}"><span class="language-pill" aria-hidden="true"></span>${LANGUAGES.map(item=>`<label><input type="radio" name="language" data-language value="${item.id}" ${item.id===language()?'checked':''}><span>${item.label}</span></label>`).join('')}</fieldset>${state.user?`<div class="settings-translation"><label for="settings-translation"><strong>${t('팀원 내용 번역')}</strong><span>${t('팀원이 쓴 내용과 추천 설명을 선택한 언어로 표시해요.')}</span></label><button type="button" id="settings-translation" class="markdown-toggle" role="switch" aria-checked="${translationDraft??savedTranslation()}" data-workspace-action="translation-setting"><span aria-hidden="true"></span></button></div>`:''}</section>${!state.user?'<p class="workspace-status" data-workspace-status role="status" hidden></p>':''}<div class="settings-unsaved" data-settings-unsaved role="region" aria-label="${t('저장하지 않은 변경 사항')}" ${settingsDirty()?'':'hidden'}><p>${t('저장하지 않은 변경 사항이 있어요!')}</p><div><button type="button" class="text" data-workspace-action="settings-reset">${t('재설정')}</button><button type="${state.user?'submit':'button'}" ${state.user?'form="settings-form"':'data-workspace-action="save-language"'} class="primary">${t('변경 저장')}</button></div></div><footer class="settings-legal">${legalLinks()}</footer></div>`,workspaceId&&project?'project':'settings',invitation?`<button class="home-join" data-workspace-action="back-to-invite">← ${t('초대로 돌아가기')}</button>`:'');
    if(previous!==index&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)app.querySelector('.language-pill')?.animate?.([{transform:`translateX(${previous*100}%)`},{transform:`translateX(${index*100}%)`}],{duration:360,easing:'cubic-bezier(.22,.68,0,1)'});
  }
  // Character offset under the pointer inside the clicked text, so the in-place editor opens with the caret there.
  function caretOffset(text,event){
    const doc=globalThis.document;if(!text?.contains||!doc)return null;
    const point=doc.caretPositionFromPoint?.(event.clientX,event.clientY),range=point?null:doc.caretRangeFromPoint?.(event.clientX,event.clientY),node=point?.offsetNode||range?.startContainer;
    if(!node||!text.contains(node))return null;const before=doc.createRange();before.setStart(text,0);before.setEnd(node,point?point.offset:range.startOffset);return (+text.dataset.previewStart||0)+before.toString().length;
  }
  function fitEditor(editor){if(!editor.style)return;editor.style.height='auto';editor.style.height=`${editor.scrollHeight}px`;}
  // Unsaved settings (Discord-style): a bar offers reset or save, and leaving is blocked until one is chosen.
  function settingsBaseline(){return {...profileFields(profile||{},state.user),color:peerColor(state.user.uid,profile?.color),visibility:Object.fromEntries(['name','email','github','phone','studentId'].map(key=>[key,key==='name'||profile?.visibility?.[key]===true]))};}
  function savedLanguage(){try{return globalThis.localStorage?.getItem('teamflow.language')||'ko';}catch{return 'ko';}}
  function settingsDirty(){
    if(project&&projectTab==='settings'&&view!=='settings')return projectNameDraft!==null&&projectNameDraft.trim()!==project.name;
    if(view!=='settings')return false;if(language()!==savedLanguage()||(translationDraft??savedTranslation())!==savedTranslation())return true;if(!settingsDraft||!state.user)return false;
    const base=settingsBaseline(),keys=['name','github','phone','studentId'];
    return settingsDraft.color!==base.color||keys.some(key=>(settingsDraft[key]||'')!==(base[key]||''))||['email','github','phone','studentId'].some(key=>!!settingsDraft.visibility[key]!==!!base.visibility[key]);
  }
  function syncSettingsBar(){const bar=app.querySelector('[data-settings-unsaved]');if(bar)bar.hidden=!settingsDirty();}
  function warnUnsaved(){const bar=app.querySelector('[data-settings-unsaved]');if(!bar)return;bar.hidden=false;bar.classList.remove('is-warning');void bar.offsetWidth;bar.classList.add('is-warning');}
  app.addEventListener('click',event=>{
    const target=event.target.closest?.('a[href],[data-workspace-action],[data-account-menu] summary,[data-account-menu] button');
    if(!target||target.closest('.settings-page,.project-name-form,[data-project-name-unsaved],.account-submenu a')||!settingsDirty())return;
    event.preventDefault();event.stopPropagation();warnUnsaved();
  },true);
  globalThis.addEventListener?.('beforeunload',event=>{if(meetingWorkbench?.dirty()||discussionResults?.dirty()||meetingNotes?.dirty()||settingsDirty()||goalController?.dirty()||formControllers[0]?.dirty?.()||projectDataController?.flush&&projectDataController.dirty()){event.preventDefault();event.returnValue='';}});
  // Profile edits opened from an invitation return to the same invitation.
  function backToInvite(){
    view='projects';settingsDraft=null;const query=new URLSearchParams(location.search);query.delete('view');globalThis.history?.replaceState(null,'',`?${query}`);void refresh();
  }
  async function openSettings(){
    if(formControllers[0]?.flush&&formControllers[0].dirty())try{await formControllers[0].flush();}catch{return;}
    if(projectDataController?.flush&&projectDataController.dirty())try{await projectDataController.flush();}catch{return;}
    view='settings';const query=new URLSearchParams(location.search);query.set('view','settings');globalThis.history?.replaceState(null,'',`?${query}`);renderSettings();if(aiMine)void paintAiMine();
  }
  function formFields() {
    const p=profileFields(profile||{},state.user);
    const share=(key,label)=>`<label class="profile-visibility"><input type="checkbox" name="public-${key}" ${profile?.visibility?.[key]===true?'checked':''}><span>${t('팀원에게 공개')}</span><span class="sr-only">${label}</span></label>`;
    return `<label>${t('이름')}<input name="name" autocomplete="name" maxlength="60" value="${esc(p.name)}" required></label><label><span class="field-label">${GOOGLE_G}${t('Gmail')}</span><input name="email" type="email" autocomplete="email" maxlength="254" value="${esc(state.user?.email||p.email)}" readonly aria-readonly="true"></label>${share('email',t('Gmail'))}<label><span class="field-label">${GITHUB_MARK}${t('GitHub 핸들')} <span class="optional">${t('선택')}</span></span><div class="handle-input"><span aria-hidden="true">@</span><input name="github" autocomplete="off" maxlength="39" placeholder="octocat" value="${esc(p.github)}"></div></label>${share('github',t('GitHub 핸들'))}<label>${t('전화번호')} <span class="optional">${t('선택')}</span><input name="phone" type="tel" autocomplete="tel" maxlength="30" placeholder="010-0000-0000" value="${esc(p.phone)}"></label>${share('phone',t('전화번호'))}<label>${t('학번')} <span class="optional">${t('선택')}</span><input name="studentId" autocomplete="off" maxlength="20" value="${esc(p.studentId)}"></label>${share('studentId',t('학번'))}`;
  }
  // 이용약관과 개인정보 처리방침 (2026-11-20): on the first screen and where a new account first saves its profile. The privacy
  // policy link is bold, as the PIPC guide asks.
  const legalLinks=(note='')=>`<p class="legal-links">${note?`<span>${esc(note)}</span> `:''}<a href="./terms.html" target="_blank" rel="noopener">${t('이용약관')}</a> <a href="./privacy.html" target="_blank" rel="noopener"><strong>${t('개인정보 처리방침')}</strong></a></p>`;
  function renderProfile() {
    paint(renderProfile,t(profile?'설정':'내 프로필'),`<div class="onboarding-layout"><section><span class="home-eyebrow">${t(profile?'내 프로필':'처음 오셨네요')}</span><h2>${t('팀원에게 알려줄 연락처를 확인해 주세요.')}</h2><p class="home-description">${t('함께 프로젝트를 진행할 때 사용할 정보예요.')}</p><div class="profile-sharing"><h3>${icon('subject')} ${t('팀원에게 공유되는 정보')}</h3><p>${t('이름은 같은 프로젝트 팀원에게 항상 보여요. 다른 연락처는 공개를 체크한 항목만 보여요.')}</p></div></section><form data-workspace-form="profile" class="workspace-form">${formFields()}<p class="workspace-status" data-workspace-status role="status" hidden></p><div class="workspace-form-actions">${profile?`<button type="button" data-workspace-action="profile-cancel">${t('취소')}</button>`:''}<button class="primary" type="submit">${t(profile?'변경 저장':'저장하고 계속')} ${icon('next')}</button></div>${legalLinks(profile?'':t('시작하면 이용약관에 동의하고, 개인정보 처리방침에 적힌 대로 정보를 처리하는 것에 동의하게 돼요. 선택 항목은 입력할 때만 저장해요.'))}</form></div>`,'settings');
  }
  // 첫 가입 (D329): after the first profile save, one screen says the team's AIs can work from the same decisions, and where
  // to connect one. It shows once; 나중에 goes to the projects.
  function renderAiIntro(){
    const step=(symbol,title,body)=>`<li><span class="int-tile">${icon(symbol)}</span><div><strong>${t(title)}</strong><p>${t(body)}</p></div></li>`;
    paint(renderAiIntro,t('AI 연결'),`<div class="onboarding-layout ai-intro"><section><span class="home-eyebrow">${t('한 가지 더')}</span><h2>${t('내 AI도 팀 결정을 읽고 일할 수 있어요.')}</h2><p class="home-description">${t('연결한 AI가 프로젝트의 관련 결정과 자료를 읽고 작업할 수 있어요.')}</p></section>
      <div class="ai-intro-card"><ol class="ai-intro-steps">${step('decision','팀이 정한 것을 읽어요','회의에서 정한 결정과 규칙을 AI가 먼저 읽고 따라요.')}${step('spark','먼저 물어봐요','새 선택이나 기존 결정의 변경이 필요하면 원래 AI 대화에서 내 확인을 받아요.')}${step('check','팀이 함께 확인해요','내가 확인한 결정은 이름과 함께 공동 맥락에 반영돼요. 팀도 논의에서 확인하거나 고칠 수 있어요.')}</ol>
      <div class="workspace-form-actions"><button type="button" data-workspace-action="ai-intro-later">${t('나중에 할게요')}</button><button type="button" class="primary" data-workspace-action="ai-intro-connect">${t('AI 연결하기')} ${icon('next')}</button></div>
      <p class="settings-description">${t('언제든 계정 설정의 AI 연결에서 할 수 있어요.')}</p></div></div>`,'projects');
  }
  function renderHome() {
    const ordered=[...projects].sort((a,b)=>projectSort==='name'?a.name.localeCompare(b.name,language()):(Number(b[projectSort==='created'?'createdAt':'updatedAt'])||0)-(Number(a[projectSort==='created'?'createdAt':'updatedAt'])||0));
    paint(renderHome,t('프로젝트'),`<section class="home-projects">${ordered.length>1?`<div class="project-list-tools"><label for="project-sort">${t('정렬')}</label><select id="project-sort" data-project-sort>${[['updated','최근 업데이트순'],['name','이름순'],['created','프로젝트 생성일순']].map(([value,label])=>`<option value="${value}" ${projectSort===value?'selected':''}>${t(label)}</option>`).join('')}</select></div>`:''}<div class="cloud-project-list">${ordered.map(p=>`<a class="cloud-project" href="?workspace=${esc(p.id)}"><div class="project-file-icon">${icon('session')}</div><div><h2>${esc(p.name)}</h2><span>${t('수정 {date}',{date:dateLabel(p.updatedAt)})}</span></div>${icon('next')}</a>`).join('')}<button class="new-project-row" data-workspace-action="create">${icon('plus')}<span>${t('새 프로젝트')}</span></button></div><p class="workspace-status" data-workspace-status role="status" hidden></p></section><dialog id="workspace-dialog"></dialog>`,'projects',`<button class="home-join" data-workspace-action="join">${icon('subject')} ${t('초대 코드로 참여')}</button>`);
  }
  // The first-screen scene (welcome-scene.mjs plays it); the landing and the 사용 안내 start page both show it.
  const pdf=size=>`<svg class="ws-pdf" viewBox="0 0 32 40" width="${size*.8}" height="${size}" aria-hidden="true"><path d="M4 1h17l10 10v26a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2Z" fill="#fff" stroke="#c4c8cf" stroke-width="1.5"/><path d="M21 1v10h10" fill="none" stroke="#c4c8cf" stroke-width="1.5"/><rect x="0" y="19" width="24" height="12" rx="2" fill="#e5484d"/><text x="12" y="28" text-anchor="middle" font-size="8" font-weight="700" fill="#fff" font-family="Arial,sans-serif">PDF</text></svg>`;
  function welcomeScene(){
    const kinds=typeof NODE_TYPES==='undefined'?{}:NODE_TYPES.nodes,mark=typeof statusMark==='function'?statusMark:()=>'';
    const row=(role,text,result='confirmed')=>{const node=kinds[role]||{},c=node.colors||{};return `<div class="ws-row is-${result}"><span class="ws-kind-icon" style="--head:${c.head||'#eef0f3'};--ink:${c.ink||'#3d475b'}">${icon(node.icon||'info')}</span><span class="ws-kind">${t(node.label||role)}</span><span class="ws-text">${t(text)}</span><span class="ws-state"><span class="ws-before">${mark('pending')}${t('검토 필요')}</span><span class="ws-after">${mark(result)}${t(result==='excluded'?'제외':'채택')}</span></span></div>`;};
    const agent=(file,role,toolName)=>`<div class="ws-agent"><img src="./${file}" alt="" width="22" height="22"><span><b>${t(role)}</b><small>${toolName}</small></span><i class="ws-read"></i></div>`;
    const stage=`<div class="welcome-stage" data-welcome-stage aria-hidden="true"><div class="ws-agents">${agent('claude-mark.svg','QA 담당','Claude Code')}${agent('codex-mark.png','풀스택 담당','Codex')}${agent('antigravity-mark.svg','AI 담당','Antigravity')}</div><svg class="ws-wires" viewBox="0 0 520 56" preserveAspectRatio="none"><path d="M83 0 C 83 32, 200 24, 220 56"/><path d="M260 0 L 260 56"/><path d="M437 0 C 437 32, 320 24, 300 56"/></svg><div class="ws-board"><div class="ws-head"><img src="./tmgo-logo.png" alt="" width="26" height="26"><strong>${t('팀 결정')}</strong><span class="ws-file">${pdf(16)}${t('3차 회의록.pdf에서 찾는 중')}</span></div>${row('audience','SW 팀 프로젝트를 하는 대학생 팀')}${row('problem','AI마다 맥락을 다시 설명해야 한다')}${row('feature','회의록에서 결정 후보를 뽑는다')}${row('feature','회의록 전체를 AI가 요약해 보여 준다','excluded')}${row('rule','회의록 파일은 10MB까지 받는다')}<div class="ws-ask"><span class="ws-who"><img src="./codex-mark.png" alt="" width="14" height="14">${t('{name}의 Codex',{name:t('풀스택 담당')})}</span><div class="ws-q">${t('이 작업은 {decision} 결정과 달라요. 30MB로 바꿀까요?',{decision:`<b>${t('회의록 파일은 10MB까지')}</b>`})}<div class="ws-opts"><span>${t('결정대로 하기')}</span><span>${t('결정 바꾸기')}</span></div></div><div class="ws-done">${t('팀 결정대로 10MB 제한을 지켜서 작업할게요.')}</div></div></div></div>`;
    const segments=`<div class="ws-segments" data-scene-bar aria-label="${t('장면 구간')}">${(typeof WELCOME_SEGMENTS==='undefined'?[]:WELCOME_SEGMENTS).map((seg,i)=>`<button type="button" data-scene-segment="${i}"><i><b></b></i><span>${t(seg.label)}</span></button>`).join('')}</div>`;
    return stage+segments;
  }
  if(typeof setHelpScene==='function')setHelpScene(welcomeScene);
  function renderHelp(){
    paint(renderHelp,t('사용 안내'),typeof helpGuidePage==='function'?helpGuidePage({topic:helpTopic,t}):'','help');if(typeof playHelpScene==='function')playHelpScene(app);
  }
  function renderWelcome(){
    // Signed out: no workspace navigation, just the product intro and sign-in.
    currentRender=renderWelcome;accountRoot?.remove();
    const start=state.emulators?`<button class="primary welcome-test-login" data-workspace-action="login" ${state.configured?'':'disabled'}>${t('테스트 계정으로 시작하기')} ${icon('next')}</button>`:`<button class="google-signin" data-workspace-action="login" ${state.configured?'':'disabled'}>${GOOGLE_G}<span>${t('Google 계정으로 로그인')}</span></button>`;
    if(view==='help'){
      app.innerHTML=`<div class="welcome-page is-help"><header class="welcome-brand"><img class="brand-wordmark" src="./tmgo-logo-wide.png" alt="${esc(t('팀고'))}" height="30"></header><main class="welcome-help-shell"><div class="welcome-help-bar"><button type="button" class="text" data-workspace-action="welcome-back">${icon('back')} ${t('돌아가기')}</button><h2>${t('사용 안내')}</h2></div>${typeof helpGuidePage==='function'?helpGuidePage({topic:helpTopic,t}):''}</main><footer class="welcome-legal">${legalLinks()}</footer><div class="welcome-account"></div></div>`;
      if(accountRoot)app.querySelector('.welcome-account').append(accountRoot);
      if(typeof playHelpScene==='function')playHelpScene(app);
      if(globalThis.document){document.documentElement.lang=language();document.title=t('팀고');}
      return;
    }
    if(invitation&&!inviteLanding){
      app.innerHTML=`<div class="welcome-page welcome-invite"><header class="welcome-brand"><img class="brand-wordmark" src="./tmgo-logo-wide.png" alt="${esc(t('팀고'))}" height="30"></header><main class="welcome-invite-card"><span class="welcome-invite-icon" aria-hidden="true">${icon('subject')}</span><h1>${t('프로젝트 초대')}</h1><p>${t('프로젝트 초대를 열려면 로그인해 주세요.')}</p>${start}${state.configured===false?`<p class="welcome-note">${t('Firebase 웹 설정 후 로그인할 수 있습니다.')}</p>`:''}<button type="button" class="text" data-workspace-action="invite-landing">${t('팀고가 어떤 서비스인지 보기')}</button></main><footer class="welcome-legal">${legalLinks()}</footer><div class="welcome-account"></div></div>`;
      if(accountRoot)app.querySelector('.welcome-account').append(accountRoot);
      if(globalThis.document){document.documentElement.lang=language();document.title=t('팀고');}
      return;
    }
    // 첫 화면 (2026-12-03): fixed top bar, a split first screen (the scene on the left in four clickable segments,
    // welcome-scene.mjs, and the message on the right) that stays put while the rest slides over it as a sheet: what
    // changes (two drawings), how to start, and how it works (the real connection screens). Words come from the final
    // presentation. The people in the scene are roles, not names. Kinds and marks are the service's own.
    const tool=(file,name)=>`<span><img src="./${file}" alt="" width="20" height="20">${name}</span>`;
    // What changes: three scenes, the old way and TMGO side by side, cycling with a bar (cycleSegments).
    const person=(x,y)=>`<g class="wc-person"><circle cx="${x}" cy="${y-7}" r="7"/><path d="M${x-12} ${y+14}a12 12 0 0 1 24 0z"/></g>`;
    const doc=(x,y,on='')=>`<g class="wc-doc ${on}"><path d="M${x} ${y}h20l8 8v28h-28z"/><path d="M${x+6} ${y+15}h16M${x+6} ${y+21}h16M${x+6} ${y+27}h10"/></g>`;
    const hubAt=(cx,cy)=>`<rect class="wc-hub" x="${cx-26}" y="${cy-26}" width="52" height="52" rx="14"/><image href="./tmgo-logo.png" x="${cx-18}" y="${cy-18}" width="36" height="36"/>`;
    const ais=['claude-mark.svg','codex-mark.png','antigravity-mark.svg'],rows=[46,116,186];
    const aiAt=(file,y)=>`<rect class="wc-ai" x="290" y="${y-17}" width="34" height="34" rx="9"/><image href="./${file}" x="297" y="${y-10}" width="20" height="20"/>`;
    // The people are drawn once and move between scenes (CSS transforms per data-seg); only what changes fades in.
    const mover=cls=>`<g class="wc-mv ${cls}">${person(0,0)}</g>`;
    // Scene 1, no words: each person only reaches their own AI, and each AI holds a different piece of context (≠).
    const ctx=(x,lines)=>`<g class="wc-ctx"><rect x="${x-26}" y="40" width="52" height="40" rx="8"/>${lines.map((w,i)=>`<path d="M${x-16} ${52+i*9}h${w}"/>`).join('')}</g>`;
    const beforeArt=`<svg class="wc-art" viewBox="0 0 340 232" aria-hidden="true"><g class="sc sc0">${[70,170,270].map(x=>`<path class="wc-line" d="M${x} 176V150M${x} 112V84"/>`).join('')}${ctx(70,[32,20,26])}${ctx(170,[14])}${ctx(270,[28,10])}<text class="wc-neq" x="120" y="66" text-anchor="middle">≠</text><text class="wc-neq" x="220" y="66" text-anchor="middle">≠</text>${[[70,0],[170,1],[270,2]].map(([x,i])=>`<rect class="wc-ai" x="${x-17}" y="114" width="34" height="34" rx="9"/><image href="./${ais[i]}" x="${x-10}" y="121" width="20" height="20"/>`).join('')}</g><g class="sc sc1">${rows.map((y,i)=>`<path class="wc-line" d="M62 ${y} H236"/>${doc(246,y-18,'dim')}${aiAt(ais[i],y)}`).join('')}</g><g class="sc sc2">${[[150,60],[200,60],[250,60],[150,130],[200,130],[250,130]].map(([x,y])=>doc(x,y)).join('')}</g>${mover('bp0')}${mover('bp1')}${mover('bp2')}</svg>`;
    // Scene 1 on the TMGO side: people around the hub (1, 8 and 5 o'clock), then they line up for the next scenes.
    const spread=[[217,34],[88,163],[217,198]];
    const afterArt=`<svg class="wc-art" viewBox="0 0 340 232" aria-hidden="true"><defs><marker id="wc-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="#171717"/></marker></defs><g class="sc sc0">${spread.map(([x,y])=>`<path class="wc-flow" d="M${x} ${y} L170 116"/>`).join('')}</g><g class="sc sc1">${rows.map((y,i)=>`<path class="wc-flow wc-sync" d="M66 ${y} C 110 ${y}, 120 116, 140 116"/><path class="wc-flow wc-sync" d="M200 116 C 220 116, 240 ${y}, 284 ${y}"/>${aiAt(ais[i],y)}`).join('')}</g><g class="sc sc2">${rows.map((y,i)=>`<path class="wc-flow" d="M62 ${y} C 110 ${y}, 120 116, 144 116"/><path class="wc-flow" d="M196 116 C 220 116, 236 ${y}, 266 ${y}"/>${doc(272,y-18,i===1?'on':'dim')}`).join('')}</g>${hubAt(170,116)}${mover('ap0')}${mover('ap1')}${mover('ap2')}</svg>`;
    const segBar=labels=>`<div class="ws-segments" data-seg-bar>${labels.map((label,i)=>`<button type="button" data-seg-button="${i}"><i><b></b></i><span>${t(label)}</span></button>`).join('')}</div>`;
    const caps=list=>`<div class="how-caps">${list.map((line,i)=>`<p class="cap cap${i}">${t(line)}</p>`).join('')}</div>`;
    const pairs=[['각자 자기 AI와 일하다 보니, 누가 무엇을 정했는지 서로 몰라요','정한 내용이 팀고 한곳에 모여, 팀원 모두가 같은 결정을 봐요'],['AI에게 매번 프로젝트 사정을 다시 알려 주고, 작업하다 정한 내용은 그 대화에만 남아요','모두의 AI가 팀고의 결정을 읽고 일하고, 다르면 먼저 물어봐요. 작업하다 정한 내용도 확인하면 팀고에 반영돼요'],['필요한 내용을 찾으려면 회의록과 문서를 전부 뒤져야 해요','결정마다 관련 문서가 붙어 있어서, 결정에서 바로 문서를 찾아요']];
    // Why a team at all (2026-12-04): a scale that tips to the team before AI, to one person and AI now, and back to the team with TMGO.
    const scaleArt=(()=>{const people=[65,95,125,155].map(x=>person(x,162)).join(''),strings=x=>`<path class="sk-string" d="M${x} 92 L${x-58} 178 M${x} 92 L${x+58} 178"/>`,pick=x=>`<g class="sk-pick"><circle cx="${x}" cy="202" r="11"/><path d="M${x-5} 202l3.5 3.5 6.5-7"/></g>`;
      return `<svg class="sk-art" viewBox="0 0 560 300" role="img" aria-label="${esc(t('저울이 AI 이전에는 넷이서 하는 쪽, 지금은 혼자 AI와 하는 쪽, 팀고와 함께면 다시 넷이서 하는 쪽으로 기울어요'))}"><ellipse class="sk-floor" cx="280" cy="278" rx="130" ry="5"/><path class="sk-post" d="M280 96V262"/><path class="sk-base" d="M232 276h96l-14-14h-68z"/><g class="sk-pan sk-left">${strings(110)}<path class="sk-plate" d="M44 178H176"/>${people}<g class="sk-tmgo">${[65,95,125,155].map(x=>`<path class="sk-link" d="M110 138 L${x} 147"/>`).join('')}<rect x="91" y="102" width="38" height="38" rx="11"/><image href="./tmgo-logo.png" x="97" y="108" width="26" height="26"/></g>${pick(110)}<text class="sk-label" x="110" y="238" text-anchor="middle">${esc(t('넷이서'))}</text></g><g class="sk-pan sk-right">${strings(450)}<path class="sk-plate" d="M384 178H516"/><g class="sk-solo">${person(428,162)}</g><rect class="sk-ai" x="448" y="148" width="28" height="28" rx="8"/><text class="sk-ai-text" x="462" y="166" text-anchor="middle">AI</text>${pick(450)}<text class="sk-label sk-with-ai" x="450" y="238" text-anchor="middle">${esc(t('혼자 + AI'))}</text><text class="sk-label sk-no-ai" x="450" y="238" text-anchor="middle">${esc(t('혼자'))}</text></g><rect class="sk-beam" x="102" y="88" width="356" height="8" rx="4"/><circle class="sk-pivot" cx="280" cy="92" r="7"/></svg>`;})();
    // LLM Wiki vs TMGO (2026-12-07): no words in the drawing. LLM Wiki is people → AI → work → index.md;
    // TMGO is people → idea map → AI → work. The same pieces slide to their new column (CSS per data-seg).
    const indexArt=(()=>{const rows=[40,95,150],ais=['claude-mark.svg','codex-mark.png','antigravity-mark.svg'],arrow=d=>`<path class="ix-flow" d="${d}" marker-end="url(#ix-arrow)"/>`;
      return `<svg class="ix-art" viewBox="0 0 300 190" aria-hidden="true"><defs><marker id="ix-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="#171717"/></marker></defs>
<g class="ix-arrows ix-a0">${rows.map(y=>arrow(`M40 ${y}H88`)+arrow(`M124 ${y}H168`)+arrow(`M200 ${y}L246 95`)).join('')}</g>
<g class="ix-arrows ix-a1">${rows.map(y=>arrow(`M40 ${y}L80 95`)+arrow(`M126 95L170 ${y}`)+arrow(`M206 ${y}H248`)).join('')}</g>
<g class="ix-people">${rows.map(y=>person(24,y)).join('')}</g>
<g class="ix-col ix-ais">${rows.map((y,i)=>`<rect class="ix-ai" x="91" y="${y-15}" width="30" height="30" rx="8"/><image href="./${ais[i]}" x="97" y="${y-9}" width="18" height="18"/>`).join('')}</g>
<g class="ix-col ix-work">${rows.map(y=>`<rect class="ix-task" x="171" y="${y-14}" width="26" height="28" rx="5"/><path class="ix-code" d="M181 ${y-5}l-4 5 4 5M187 ${y-5}l4 5-4 5"/>`).join('')}</g>
<g class="ix-col ix-index"><g class="ix-map"><rect class="ix-frame" x="248" y="69" width="44" height="52" rx="9"/><path class="ix-edge" d="M259 84L280 90M259 84L263 108M280 90L263 108"/><circle class="ix-node ix-k0" cx="259" cy="84" r="5"/><circle class="ix-node ix-k1" cx="280" cy="90" r="5"/><circle class="ix-node ix-k2" cx="263" cy="108" r="5"/></g><g class="ix-doc"><path class="ix-page" d="M250 67h30l10 10v46h-40z"/>${[82,95,108].map((y,i)=>`<circle class="ix-kind ix-k${i}" cx="258" cy="${y}" r="3"/><path class="ix-line" d="M265 ${y}h${[18,14,16][i]}"/>`).join('')}</g></g></svg>`;})();
    const step=(n,title,body,mini)=>`<article class="welcome-step"><div class="welcome-step-mini">${mini}</div><div class="welcome-step-copy"><small>${n}</small><h3>${t(title)}</h3><p>${t(body)}</p></div></article>`;
    app.innerHTML=`<div class="welcome-page welcome-landing"><header class="welcome-top"><img class="brand-wordmark" src="./tmgo-logo-wide.png" alt="${esc(t('팀고'))}" height="24"><nav><a href="#welcome-why">${t('무엇이 달라지나요')}</a><a href="#welcome-how">${t('작동 방식')}</a><button type="button" class="text" data-workspace-action="help" data-topic="start">${t('사용 안내')}</button></nav><div class="welcome-account"></div><button type="button" class="welcome-top-login" data-workspace-action="login" ${state.configured?'':'disabled'}>${t('로그인')}</button></header>
      <main><div class="welcome-stack"><section class="welcome-hero" data-welcome-hero><div class="welcome-stage-side"><div class="welcome-stage-wrap">${welcomeScene()}</div></div><div class="welcome-copy"><h1>${t('AI는 각자,')}<br>${t('결정은 함께')}</h1><p class="welcome-lede">${t('회의에서 정한 결정을 팀고에 모으면 팀원 각자의 AI가 같은 결정을 근거로 작업해요. 결정과 다른 작업이면 먼저 물어봐요.')}</p><div class="welcome-actions">${start}<a class="welcome-more-link" href="#welcome-steps">${t('어떻게 쓰는지 보기')}</a></div>${state.configured===false?`<p class="welcome-note">${t('Firebase 웹 설정 후 로그인할 수 있습니다.')}</p>`:''}<div class="welcome-tools"><p>${t('이미 쓰는 도구와 이어져요')}</p><div>${tool('claude-mark.svg','Claude Code')}${tool('codex-mark.png','Codex')}${tool('antigravity-mark.svg','Antigravity')}${tool('notion-mark.svg','Notion')}</div></div></div><a class="welcome-scroll-cue" href="#welcome-why"><span>${t('무엇이 달라지는지 보기')}</span><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 6 6 6 6-6M6 13l6 6 6-6"/></svg></a></section>
      <div class="welcome-sheet"><div class="welcome-sections"><section id="welcome-scale" class="welcome-scale"><h2>${t('나눠 맡으면 설명하고 확인할 일이 늘어서')}<br>${t('혼자 AI와 하는 쪽을 고르게 돼요')}</h2><div class="scale-stage" data-scale>${scaleArt}</div>${segBar(['AI 이전','지금','팀고와 함께'])}<p class="scale-note">${t('그런데 혼자 하면, 그 사람이 멈추는 순간 프로젝트도 멈춰요.')}<strong>${t('팀고는 팀이 정한 것을 팀원마다 AI에 넣어 두어, 일을 넘길 때 다시 설명하고 확인할 일을 줄여요.')}</strong></p></section><section id="welcome-why"><h2>${t('팀고를 쓰면 달라지는 것')}</h2><p class="welcome-sub">${t('AI로 구현은 쉬워졌지만, 무엇을 정했는지 맞추는 일은 그대로예요.')}</p><div class="welcome-contrast" data-contrast><figure class="wc-panel is-before"><figcaption><strong>${t('지금까지')}</strong><div class="wc-caps">${pairs.map(([before],i)=>`<p class="cap cap${i}">${t(before)}</p>`).join('')}</div></figcaption>${beforeArt}</figure><figure class="wc-panel is-after"><figcaption><strong>${t('팀고와 함께')}</strong><div class="wc-caps">${pairs.map(([,after],i)=>`<p class="cap cap${i}">${icon('check')}${t(after)}</p>`).join('')}</div></figcaption>${afterArt}</figure></div>${segBar(['정한 내용 공유','AI와 주고받기','문서 찾기'])}</section>
      <section id="welcome-index"><h2>${t('LLM Wiki 기반 공동 맥락 서비스와 다른 점')}</h2><p class="welcome-sub">${t('팀고에서는 index.md 자리에 아이디어 맵이 있어요. 팀플에서 정해야 하는 결정을 종류별로 나누고, 결정 하나하나를 추적해요. 결정마다 지금 채택됐는지, 아직 검토가 필요한지, 언제 어떻게 바뀌었는지가 남아서, 팀원은 무엇이 정해졌고 무엇이 비어 있는지 보고, 각자의 AI는 그 결정의 이유와 원자료를 찾아가요. 팀고의 화면은 사실상 이 맵을 관리해요.')}</p><div class="ix-split"><div class="ix-left"><div class="ix-stage" data-index>${indexArt}</div>${segBar(['LLM Wiki 기반','팀고와 함께'])}</div><div class="ix-caps"><div class="cap cap0"><strong>${t('LLM Wiki 기반 공동 맥락')}</strong><p class="ix-chain">${t('사람 → AI → 작업 → index.md')}</p><p>${t('사람이 AI와 작업하면, AI가 작업에서 나온 내용을 index.md로 정리해요.')}</p></div><div class="cap cap1"><strong>${t('팀고와 함께')}</strong><p class="ix-chain">${t('사람 → 아이디어 맵 → AI → 작업')}</p><p>${t('사람이 회의와 작업에서 정한 주요 결정을 아이디어 맵에서 직접 관리하고, 각자의 AI가 그 맵을 읽고 작업해요.')}</p></div></div></div></section>
      <section id="welcome-steps"><h2>${t('처음 쓸 때 하는 일')}</h2><p class="welcome-sub">${t('프로젝트를 만들거나, 팀원에게 받은 초대 코드로 들어온 다음에 해요.')}</p><div class="welcome-steps">${step(1,'팀 문서를 올려요','회의록, 기획서처럼 팀이 쓴 문서를 PDF, DOCX, 노션에서 가져와요.',`<div class="ws-drop">${pdf(34)}<span><b>${t('팀 문서 올리기')}</b><span>${t('PDF, DOCX, TXT, MD 파일 (10MB 이하)')}</span></span></div><div class="ws-mfile">${pdf(20)}<span>${t('3차 회의록.pdf')}</span>${icon('check')}</div>`)}${step(2,'내 AI를 연결해요','쓰던 AI에 연결 프롬프트를 한 번 붙여 넣어요.',`<div class="ws-tools"><span class="on"><img src="./claude-mark.svg" alt="" width="14" height="14">Claude Code</span><span><img src="./codex-mark.png" alt="" width="14" height="14">Codex</span><span><img src="./antigravity-mark.svg" alt="" width="14" height="14">Antigravity</span></div><div class="ws-prompt"><em>●</em> ${t('tmgo 연결됨')}<br>${t('팀 결정 14개를 읽었어요')}</div>`)}${step(3,'내 AI와 평소처럼 작업해요','AI가 작업 전에 팀 결정을 읽고, 결정과 다르면 먼저 나에게 물어봐요.',`<div class="ws-chat"><p class="me">${t('로그인 화면 만들어 줘')}</p><p class="ai"><img src="./claude-mark.svg" alt="" width="14" height="14">${t('관련 팀 결정 3개를 읽었어요. 대상 사용자에 맞춰 만들게요.')}</p></div>`)}</div></section>
      <section id="welcome-how"><h2>${t('작동 방식')}</h2>
      <div class="how-track"><div class="how-part"><span class="how-dot" aria-hidden="true">1</span><div class="how-body"><div class="how-copy"><h3>${t('AI도 팀원이 보는 결정 목록을 기준으로 일해요')}</h3><p>${t('팀이 결정을 종류별로 정리하고 관련 문서를 붙여 두면, 내 AI는 문서 대신 이 목록을 읽어요.')}</p></div>
       <div class="how-visual"><div class="flow flow-index" data-flow="index"><div class="fl-box fl-user" data-at="0 3">${icon('subject')}<b>${t('사용자')}</b></div><div class="fl-arrow" data-at="0"></div><div class="fl-box fl-map" data-at="0 1 2">${icon('checklist')}<b>${t('아이디어 맵')}</b></div><div class="fl-arrow" data-at="2"></div><div class="fl-box fl-ai" data-at="2 3">${icon('spark')}<b>${t('AI 작업')}</b><em class="fl-ask" data-at="3">?</em></div><div class="fl-docs" data-at="1"><span class="fl-up"></span><div class="fl-box">${pdf(22)}${pdf(22)}${pdf(22)}<b>${t('관련 문서')}</b></div></div><div class="fl-return" data-at="3"></div></div>${segBar(['정리','문서 연결','AI가 읽기','다르면 질문'])}${caps(['팀이 결정을 종류별로 정리해요','관련 문서는 결정에 붙어요','내 AI는 문서 대신 이 목록을 읽어요','기준과 다르면 AI가 나에게 물어요'])}</div></div></div>
      <div class="how-part"><span class="how-dot" aria-hidden="true">2</span><div class="how-body"><div class="how-copy"><h3>${t('서버와 내 컴퓨터의 일을 일부러 나눴어요')}</h3><p>${t('서버는 요청만 보내고, 실제 작업은 내 컴퓨터의 내 AI가 해요.')}</p></div>
       <div class="how-visual"><div class="flow flow-sec" data-flow="sec"><div class="fl-frame"><span>${t('내 컴퓨터')}</span></div><div class="fl-box fl-server" data-at="0 3"><img src="./tmgo-logo.png" alt="" width="22" height="22"><b>${t('팀고 서버')}</b></div><div class="fl-pair"><div class="fl-arrow" data-at="0"></div><div class="fl-arrow is-back" data-at="3"></div></div><div class="fl-box fl-runner" data-at="1 2">${icon('link')}<b>${t('연결 프로그램')}</b></div><div class="fl-arrow" data-at="2"></div><div class="fl-box fl-ai" data-at="2 3"><img src="./claude-mark.svg" alt="" width="20" height="20"><b>${t('내 AI 도구')}</b></div><div class="fl-under fl-under-runner" data-at="1"><span class="fl-up"></span><div class="fl-box">${icon('lock')}${t('확인한 폴더')}</div></div><div class="fl-under fl-under-ai" data-at="2"><span class="fl-up is-both"></span><div class="fl-box">${icon('file')}${t('프로젝트 폴더')}</div></div></div>${segBar(['요청','연결 확인','내 AI와 작업','내가 확인'])}${caps(['서버는 요청만 보내요','연결 프로그램이 내가 확인한 폴더를 찾아요','내 AI가 내 폴더 안에서 나와 함께 일해요','내가 확인한 것만 팀고로 돌아가요'])}</div></div></div></div></section>
      </div></div></div><section class="welcome-finale" data-welcome-finale><div class="welcome-closing"><img src="./tmgo-logo.png" alt="" width="88" height="88"><h2>${t('프로젝트의 주도권이 팀에게 남도록')}</h2>${start}</div><footer class="welcome-legal">${legalLinks()}</footer></section></main><button type="button" class="welcome-up" data-welcome-up aria-label="${t('맨 위로')}" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button></div>`;
    const sceneRoot=app.querySelector?.('[data-welcome-stage]');if(sceneRoot&&typeof playWelcomeScene==='function')playWelcomeScene(sceneRoot,{bar:app.querySelector('[data-scene-bar]')});if(typeof cycleSegments==='function'){const near=el=>el?.parentElement?.querySelector('[data-seg-bar]');for(const [sel,count] of [['[data-scale]',3],['[data-index]',2],['[data-contrast]',3],['[data-flow="index"]',4],['[data-flow="sec"]',4]]){const el=app.querySelector(sel);if(el)cycleSegments(el,{bar:sel==='[data-contrast]'?el.parentElement.querySelector('[data-seg-bar]'):near(el),count});}}
    // One listener for the welcome page: the header hairline, the hero easing back as the sheet covers it, and the up button.
    if(app.querySelector?.('.welcome-top')&&globalThis.addEventListener&&!globalThis.__welcomeScroll){globalThis.__welcomeScroll=true;addEventListener('scroll',()=>{{const y=scrollY,h=innerHeight;document.querySelector('.welcome-top')?.classList.toggle('scrolled',y>4);const cover=y<8?0:Math.min(1,y/h),hero=document.querySelector('[data-welcome-hero]');if(hero){if(cover)hero.style.setProperty('--cover',cover.toFixed(3));else hero.style.removeProperty('--cover');}const fin=document.querySelector('[data-welcome-finale]'),sheet=document.querySelector('.welcome-sheet');if(fin&&sheet)fin.style.setProperty('--reveal',Math.max(0,Math.min(1,1-sheet.getBoundingClientRect().bottom/h)).toFixed(3));const up=document.querySelector('[data-welcome-up]');if(up)up.hidden=y<h*.9;}},{passive:true});addEventListener('click',e=>{if(e.target.closest?.('[data-welcome-up]'))scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});});}
    if(accountRoot)app.querySelector('.welcome-account').append(accountRoot);
    if(globalThis.document){document.documentElement.lang=language();document.title=t('팀고');}
  }
  function renderProjectSettings(){
    const owner=project.ownerId===state.user.uid,mode=owner?'delete':'leave',title=owner?'프로젝트 삭제':'프로젝트 나가기';
    const description=owner?'삭제하면 모든 팀원이 바로 접근할 수 없고, 올린 파일까지 모든 내용이 30일이 되는 날 완전히 지워집니다. 되돌릴 수 없습니다.':'나가면 이 프로젝트에 접근할 수 없습니다. 작성한 답변과 노드는 팀에 남으며 다시 참여하려면 초대가 필요합니다.';
    // The tab is already named 설정; the page starts with the team, its title row carrying invite and refresh.
    return `<section class="project-settings-page"><form id="project-name-form" class="project-name-form" data-workspace-form="project-name" data-revision="${project.accessRevision||0}"><label for="project-name">${t('프로젝트 이름')}</label><div data-translate-aside="${esc(project.name)}"><input id="project-name" name="projectName" maxlength="100" required value="${esc(projectNameDraft??project.name)}" ${owner?'':'readonly'}></div><p class="workspace-status" data-workspace-status role="status" hidden></p></form>${owner?`<div class="settings-unsaved" data-settings-unsaved data-project-name-unsaved role="region" aria-label="${t('저장하지 않은 변경 사항')}" ${settingsDirty()?'':'hidden'}><p>${t('저장하지 않은 변경 사항이 있어요!')}</p><div><button type="button" class="text" data-workspace-action="project-name-reset">${t('재설정')}</button><button type="submit" form="project-name-form" class="primary">${t('변경 저장')}</button></div></div>`:''}<section class="project-team-settings">${renderTeam()}</section>${owner&&projectDanger==='transfer'?renderOwnershipTransfer():''}<section class="project-danger-zone${projectDanger===mode?' is-confirming':''}" ${projectDanger==='transfer'?'hidden':''}><div class="danger-copy"><h3>${t(title)}</h3><p>${t(description)}</p>${owner?`<p class="project-owner-note">${t('소유권을 다른 팀원에게 넘긴 뒤 프로젝트에서 나갈 수 있습니다.')}</p>`:''}</div>${projectDanger===mode?`<form data-workspace-form="project-${mode}" data-revision="${project.accessRevision||0}">${owner?`<label for="project-delete-name">${t('확인을 위해 프로젝트 이름을 입력하세요.')}<strong class="confirm-project-name">${esc(project.name)}</strong></label><input id="project-delete-name" name="confirmation" maxlength="100" autocomplete="off" required>`:''}<p class="workspace-status" data-workspace-status role="status" hidden></p><footer><button type="button" data-workspace-action="project-danger-cancel">${t('취소')}</button><button type="submit" class="project-destructive">${icon(owner?'trash':'close')} ${t(title)}</button></footer></form>`:`<button class="project-destructive" data-workspace-action="project-danger">${icon(owner?'trash':'close')} ${t(title)}</button>`}</section></section>`;
  }
  function renderOwnershipTransfer(){
    const candidates=members.filter(m=>m.uid!==state.user.uid),target=candidates.find(m=>m.uid===transferTarget);
    return `<section class="project-transfer-zone"><h3>${t('소유권 넘기기')}</h3><p>${t('새 소유자가 초대/논의 준비/프로젝트 삭제를 관리합니다. 나는 팀원으로 남습니다.')}</p>${!candidates.length?`<p>${t('소유권을 넘기려면 먼저 다른 팀원을 초대하세요.')}</p><button data-workspace-action="invite">${t('팀원 초대')}</button>`:projectDanger==='transfer'?`<form data-workspace-form="project-transfer" data-revision="${project.accessRevision||0}">${target?`<input type="hidden" name="newOwnerUid" value="${esc(target.uid)}"><p class="transfer-confirm">${t('{name} 님에게 소유권을 넘길까요?',{name:esc(target.name)})}</p>`:`<label for="project-new-owner">${t('새 소유자')}</label><select id="project-new-owner" name="newOwnerUid" required><option value="">${t('팀원을 선택하세요')}</option>${candidates.map(m=>`<option value="${esc(m.uid)}">${esc(m.name)}</option>`).join('')}</select>`}<p class="workspace-status" data-workspace-status role="status" hidden></p><footer><button type="button" data-workspace-action="project-danger-cancel">${t('취소')}</button><button type="submit" class="primary">${t(target?'소유권 넘기기':'다음')}</button></footer></form>`:`<button data-workspace-action="project-transfer">${t('소유권 넘기기')}</button>`}</section>`;
  }
  function renderProjectUnavailable(){
    paint(renderProjectUnavailable,t('프로젝트'),`<section class="invite-invalid"><span class="invite-invalid-icon" aria-hidden="true">${icon('projects')}</span><h2>${t('프로젝트를 열 수 없어요')}</h2><p>${t('주소가 잘못됐거나, 삭제된 프로젝트이거나, 더 이상 팀원이 아닐 수 있어요.')}</p><p>${t('다시 참여하려면 팀원에게 초대를 요청해 주세요.')}</p><div class="invite-invalid-actions"><a class="primary-link" href="./">${t('내 프로젝트로')}</a></div></section>`);
  }
  function renderInvalidInvite(){
    paint(renderInvalidInvite,t('프로젝트 초대'),`<section class="invite-invalid"><span class="invite-invalid-icon" aria-hidden="true">${icon('subject')}</span><h2>${t('초대를 열 수 없어요')}</h2><p>${t('초대 코드가 틀렸거나, 기간이 지났거나, 참여 인원이 다 찼을 수 있어요.')}</p><p>${t('초대한 팀원에게 새 초대 링크나 코드를 요청해 주세요.')}</p><div class="invite-invalid-actions"><button class="primary" data-workspace-action="join">${t('다른 코드 입력')}</button><a href="./">${t('내 프로젝트로')}</a></div></section><dialog id="workspace-dialog"></dialog>`);
  }
  function renderInvite(preview) {
    const fields=[['name','이름'],['email','Gmail'],['github','GitHub 핸들'],['phone','전화번호'],['studentId','학번']].filter(([key])=>(key==='name'||profile.visibility?.[key]===true)&&profile[key]);
    paint(()=>renderInvite(preview),t('프로젝트 초대'),`<section class="invite-preview"><h2>${esc(preview.project.name)}</h2><p>${t('공개한 항목만 같은 프로젝트 팀원에게 보여요.')}</p>${fields.length?`<dl class="shared-profile">${fields.map(([key,label])=>`<div><dt>${t(label)}</dt><dd>${key==='github'?'@':''}${esc(profile[key])}</dd></div>`).join('')}</dl>`:`<p>${t('공개할 프로필 정보가 없어요.')}</p>`}<form data-workspace-form="accept"><button type="submit" class="primary full">${t('프로젝트 참여하기')} ${icon('next')}</button><p class="workspace-status" data-workspace-status role="status" hidden></p></form><div class="invite-secondary"><button class="text" data-workspace-action="profile">${t('프로필 수정')}</button><a href="./">${t('취소하고 메인으로')}</a></div></section>`);
  }
  // MCP 로그인 연결 (mcp-oauth.mjs): an MCP client asked to connect; the person picks one project and approves or declines.
  let mcpPreview=null;
  // After 연결하기: what happened, and the project one click away (2026-11-20, user: "고르고 나면 닫거나 해당 프로젝트로 가보자").
  function renderMcpDone(projectId){
    const following=projectId==='follow',p=projects.find(x=>x.id===projectId),preview=mcpPreview||{},tool=String(preview.client||'').replace(/\s*\(tmgo\)\s*$/,'')||t('AI 도구');
    const kind=/codex/i.test(tool)?'codex':/antigravity/i.test(tool)?'antigravity':/claude/i.test(tool)?'claude':'other';
    paint(()=>renderMcpDone(projectId),t('AI 연결'),`<section class="invite-preview mcp-consent mcp-done">
      <div class="mcp-pair" aria-hidden="true"><span class="mcp-pair-mark is-${kind}">${clientIcon(kind)}</span><span class="mcp-pair-line is-done">${icon('check')}</span><span class="mcp-pair-mark is-us">${icon('map')}</span></div>
      <h2>${t('{client} 연결을 승인했어요',{client:esc(tool)})}</h2>
      <p class="mcp-done-lead">${preview.runner?t('이제 팀플에서 내 AI에 맡기면 이 컴퓨터의 AI가 바로 처리하고, 진행 상황이 요청한 자리에 보여요. 이 창은 닫아도 돼요.'):following?t('서비스에서 프로젝트를 열면 {client}가 그 프로젝트의 결정을 읽어요. 돌아가 "팀 결정을 읽고 시작해 줘"처럼 말해 보세요.',{client:esc(tool)}):t('{client}로 돌아가 "팀 결정을 읽고 시작해 줘"처럼 말하면 {project}의 결정을 따라 일해요.',{client:esc(tool),project:`<strong>${esc(p?.name||'')}</strong>`})}</p>
      <div class="mcp-actions is-center"><a class="button primary" href="${following?'./':`?workspace=${esc(projectId)}&tab=ai`}">${t(following?'프로젝트 고르기':'프로젝트 열기')}</a></div>
      <p class="mcp-return">${t('AI 도구에서 인증을 마치고 연결을 확인하세요.')}</p></section>`);
  }
  function renderMcpConsent(preview){
    mcpPreview=preview;
    // Who is asking (the tool's mark beside ours), what it may do, then one project card per project (2026-11-20, user: "조금 더 괜찮게").
    const kind=/codex/i.test(preview.client)?'codex':/antigravity/i.test(preview.client)?'antigravity':/claude/i.test(preview.client)?'claude':'other';
    const tool=String(preview.client||'').replace(/\s*\(tmgo\)\s*$/,'')||t('AI 도구');
    const cans=preview.runner?[['check',t('팀 결정과 내가 맡긴 요청(문서, 자료조사, 회의 기록 정리, 팀 AI 설정 적용)을 읽어요')],['share',t('맡긴 일의 결과를 올려요. 팀이 확인하기 전까지는 제안이에요')],['close',t('맵의 결정을 직접 바꾸지는 못해요')]]:[['check',t('팀이 정한 결정과 규칙을 읽어요')],...(preview.write?[['share',t('작업 결과를 올려요. 팀이 확인하기 전까지는 제안이에요')]]:[]),['close',t('맵의 결정을 직접 바꾸지는 못해요')]];
    paint(()=>renderMcpConsent(preview),t('AI 연결'),`<section class="invite-preview mcp-consent">
      <div class="mcp-pair" aria-hidden="true"><span class="mcp-pair-mark is-${kind}">${clientIcon(kind)}</span><span class="mcp-pair-line"></span><span class="mcp-pair-mark is-us">${icon('map')}</span></div>
      <h2>${t('{client}를 팀 프로젝트에 연결할까요?',{client:esc(tool)})}</h2>
      <ul class="mcp-cans">${cans.map(([ic,text])=>`<li class="is-${ic}">${icon(ic)}<span>${text}</span></li>`).join('')}</ul>
      ${preview.runner?'':`<p class="mcp-return">${t('한 번 연결하면 여는 프로젝트를 따라가요. 프로젝트마다 내 AI 접근을 끌 수 있어요.')}</p>`}
      <form data-workspace-form="mcp-approve">${preview.runner?`<p class="mcp-runner-project">${t('내 모든 프로젝트에서 내 AI에 맡긴 일을 이 컴퓨터의 AI가 처리해요.')}</p><input type="hidden" name="projectId" value="follow"><input type="hidden" name="write" value="on">`:`<input type="hidden" name="projectId" value="follow">${preview.write?`<label class="mcp-write"><input type="checkbox" name="write" checked><span>${t('작업 올리기 허용')}</span></label>`:''}`}
        <div class="mcp-actions"><button type="button" class="text" data-workspace-action="mcp-deny">${t('거절')}</button><button type="submit" class="primary">${t('연결하기')}</button></div><p class="workspace-status" data-workspace-status role="status" hidden></p>
      </form>
      <p class="mcp-return">${t('연결하면 {host}(으)로 돌아가요. 계정 설정에서 연결을 관리해요.',{host:esc(preview.redirectHost)})}</p></section>`);
  }

  // AI 작업 (mcp-work.mjs, wiki/mcp-design.md): what teammates' AI agents did with the team's decisions, the proposals that wait
  // for the team, and the person's own MCP connections. Every choice here goes through Functions (work.decide, mcp.tokens).
  const MCP_URL='https://team-project-must-go-on.web.app/mcp';
  // Personal settings and secrets a team repository should not commit (also in public/setup.sh and setup.ps1).
  const GITIGNORE=['.claude/settings.local.json','CLAUDE.local.md','.env','.env.*','!.env.example'].join('\n');
  const REL={implements:'구현함',refines:'더 구체화',changes:'바꾸자',replaces:'다른 것으로 대신',questions:'질문'};
  // 회의실의 정할 것 (D279): AI 작업 제안 that wait for the team sit in the meeting's list beside the agendas. Picking one
  // points the map at the decision it touches and shows the decision now beside the proposal; the choice is work.decide.
  // 정비 카드 (functions/upkeep.mjs): what the team keeps the wiki tidy with. Same words wherever a card shows.
  const UPKEEP={basis:['기준 바뀐 결과','이 자료를 만든 뒤 바탕이 된 결정이 바뀌었어요. 자료실에서 근거를 다시 확인해요.'],orphan:['해결법 없음','어느 해결법에 속하는지 정해지지 않았어요. 해결법 아래로 옮기거나 빼요.'],changed:['구현 뒤 바뀜','구현한 뒤 결정이 바뀌었어요. 구현이 지금 결정을 따르는지 확인해요.'],stale:['오래 손대지 않음','{days}일 동안 아무도 다루지 않은 해결법이에요. 아직 유효한가요?'],rebuttal:['오래 열린 재논의','재논의 질문이 {days}일째 열려 있어요.'],proposal:['오래 기다린 AI 제안','AI 제안이 {days}일째 확인을 기다려요. 논의 탭에서 확인해요.'],unsourced:['출처 없음','어디서 나온 결정인지 남아 있지 않아요. 관련 자료를 붙이거나 그대로 둬요.']};
  const upkeepCards=()=>(opening?.upkeep||[]).filter(c=>c.nodeId);
  // 이번 주 정비 (wiki/team-llm-wiki.md ⑦): one member a week looks after the cards, in turn by joining order, so the
  // upkeep does not fall to one person. Display only; anyone can still answer a card.
  const upkeepPerson=()=>{const list=members||[];if(list.length<2)return '';const week=Math.floor(Date.now()/(7*86400000));return list[week%list.length]?.name||'';};
  const upkeepHead=n=>`${t('정비')} <span>${n}</span>${upkeepPerson()?`<small class="upkeep-person">${t('이번 주 {name}',{name:esc(upkeepPerson())})}</small>`:''}`;
  const upkeepNote=c=>`<div class="upkeep-card"><p><strong>${t(UPKEEP[c.kind][0])}</strong>${esc(t(UPKEEP[c.kind][1],{days:c.days||0}))}</p>${c.question?`<p class="upkeep-question">${esc(c.question)}</p>`:''}<div class="upkeep-actions">${c.kind==='proposal'?`<button type="button" class="text" data-workspace-action="project-tab" data-tab="ai">${t('AI 작업 열기')}</button>`:''}<button type="button" class="text" data-workspace-action="upkeep-keep" data-id="${esc(c.key)}">${t('그대로 두기')}</button></div></div>`;
  // 원자료 for 자료실: each finished meeting's document and each AI work record, as they were put in.
  const rawSources=()=>[...(opening?.history||[]).map(m=>({id:`raw:meeting:${m.id}`,raw:'meeting',title:nodeTitle(m.question||'')||t('회의'),
    text:meetingMarkdown(m,opening.history,{members,t,dateLabel,timeLabel}),at:m.completedAt})),
    // 작업 위키 (functions/work-wiki.mjs): each topic's current state as the AIs last wrote it. It sits on the AI shelf first;
    // the records after it are what the AIs sent, kept as they came (2026-12-03, user: "AI가 올린 자료쪽이 LLM WIKI … 그냥 자료들은 RAW").
    ...(opening?.work?.wikiPages||[]).map(p=>{const who=uid=>members.find(m=>m.uid===uid)?.name||t('팀원');
      return {id:`raw:wiki:${p.slug}`,raw:'wiki',title:p.title,text:p.body,at:p.updatedAt,wiki:{revision:p.revision,who:who(p.updatedBy),agent:p.agent||'',decisions:p.decisions||[],
        changes:[...(p.history||[])].reverse().map(h=>({at:h.at,who:who(h.by),agent:h.agent||'',change:h.change,revision:h.revision}))}};}),
    ...(opening?.work?.records||[]).map(r=>({id:`raw:work:${r.id}`,raw:'work',title:r.summary,text:r.details||'',links:r.artifacts||[],at:r.createdAt}))];
  // 담당자 먼저 (functions/mcp-work.mjs submitWork): the team sees what the assignee passed on; held items wait with the assignee.
  const openWork=()=>(opening?.work?.records||[]).flatMap(rec=>(rec.items||[]).map((it,i)=>({rec,it,i})).filter(x=>x.it.status==='open'&&x.it.type!=='audience'&&x.it.forwarded!==false));
  const heldWork=()=>(opening?.work?.records||[]).filter(rec=>(rec.assignee||rec.by)===state.user?.uid).flatMap(rec=>(rec.items||[]).map((it,i)=>({rec,it,i})).filter(x=>x.it.status==='open'&&x.it.forwarded===false));
  // AI audience questions join the 예상 질문 tab's suggestions; adding or dismissing one there settles it.
  const aiQuestions=()=>(opening?.work?.records||[]).flatMap(rec=>(rec.items||[]).map((it,i)=>it.type==='audience'&&it.status==='open'?{id:`ai:${rec.id}.${i}`,question:it.text,nodeId:it.decision||null,claim:null,label:it.theme&&REVIEW_THEMES.find(x=>x.id===it.theme)?`${t('AI 제안')}: ${t(REVIEW_THEMES.find(x=>x.id===it.theme).title)}`:'AI 제안'}:null).filter(Boolean));
  // Topics the team came to talk about, read in the meeting: what each asks and, when it has one, the node it is about.
  // 정하기 (2026-11-19, user: "회의 중엔 그냥 쿡쿡 노드 누르기만 있는거임...?"): a topic is settled by writing what was decided
  // and why; it goes into the meeting document under the topic's heading (and into the map at wrap-up), and the topic shows 정함.
  const topicLabel=c=>t(c.title)+(c.source?`: ${nodeTitle(c.source)}`:'');
  const topicSettled=c=>(meetingNotes?.text?.()??opening?.meetingNotes?.text??'').includes(`### ${topicLabel(c)}`);
  // 안건을 AI에게 넘기기 (mcp-topic.mjs, wiki/team-discussion-to-work.md): one line a teammate gives their AI; the AI reads
  // the topic with get_topic and answers with topic and based_on. Results on a topic come back here, current or with a
  // changed basis (the decision they were built on has since changed).
  // 결정대로 내 AI에게 맡기기 (2026-11-20, user: "판단을 AI가 하게 하는 게 아니라 판단을 팀이 내리면 AI들이 작업을 한다는건데"):
  // a topic is the team's judgment and is not handed to an AI; a decision the team made is. The line names the decision and
  // asks the AI to read the team's decisions first and to report back with implements, proposing (not making) any change.
  // 내 AI에게 바로 맡기기 (2026-11-22, user: "설마 그냥 다시 사용자가 프롬프트를 치라고 하는 거 아니지?", "타임라인같은 UI도 없으니까"):
  // every request goes to the person's runner (functions/ai-jobs.mjs) and shows the same timeline as a PPT while it runs, with
  // what the AI is doing every 20 seconds, the last signal and, when it stops, why. Without a runner: the way to connect one.
  const JOB_STEPS={research:{reading:'안건과 조사 지침 읽기',writing:'자료 찾고 비교하기',uploading:'조사 결과 올리기'},
    ingest:{reading:'요청 읽기',writing:'회의 기록과 결정 비교하기',uploading:'찾은 것 올리기'},fix:{reading:'요청과 팀 결정 읽기',writing:'새 브랜치에서 작업하기',uploading:'커밋하고 결과 보고'}};
  // The runner jobs go to (functions/ai-jobs.mjs runnerConnection): the one that checked in last, then the newest.
  // The AI that takes a hand-off is the one picked on the card (public/delegate-control.mjs), not whichever checked in last.
  const myRunner=()=>{setReceivers((opening?.work?.tokens||[]).filter(k=>k.runner&&k.write));return chosenReceiver();};
  const jobFor=(kind,target)=>(opening?.work?.deckJobs||[]).find(j=>j.kind===kind&&j.target===target);
  // The AI conversation that last did this hand-off (functions/mcp-work.mjs keepSession), for 이어서 대화하기.
  const sessionFor=(kind,target)=>opening?.work?.sessions?.[`${kind}:${target}`]||null;
  // 맡기기는 모두 같은 모양 (public/delegate-control.mjs): the button, the model and reasoning effort, and the session to continue.
  const delegate=(label,action,attrs,kind,target)=>(myRunner(),delegateButton({label,action,attrs,session:kind?sessionFor(kind,target):null,t,esc,icon}));
  // 맵은 맥락이다 (2026-11-23, user: "'내 AI 세션에서 이어가기'도 이상한 거 아니야? 아이디어 맵은 컨텍스트라매"): 결정에서 일을 시작하는
  // 버튼을 두지 않는다. 일은 각자의 AI 세션에서 하고, 그 AI가 get_context로 맥락을 읽는다. 예전에 맡긴 고치기만 끝나거나 지울
  // 때까지 보인다.
  const chosen=()=>(myRunner(),chosenInput());
  function aiJob(kind,target,options){
    if(!state.user)return '';
    return `<div class="ai-job-slot" data-ai-job="${esc(JSON.stringify([kind,target,options]))}" tabindex="-1">${aiJobContent(kind,target,options)}</div>`;
  }
  function paintAiJobs(){
    for(const slot of app.querySelectorAll('[data-ai-job]')){
      // A card being filled in (a note typed, a field focused) is not repainted under the person.
      if(slot.querySelector('.delegate')?.contains(app.ownerDocument?.activeElement))continue;
      const focused=slot.contains?.(app.ownerDocument?.activeElement);
      slot.innerHTML=aiJobContent(...JSON.parse(slot.dataset.aiJob));
      if(focused)slot.focus?.({preventScroll:true});
    }
  }
  async function refreshAiWork(id,version){
    if(version!==epoch||project?.id!==id)return;
    const result=await call('projects.get',{projectId:id});
    if(version!==epoch||project?.id!==id)return;
    if((result.opening.work?.revision||0)<(opening.work?.revision||0))return;
    const recordsChanged=JSON.stringify(opening.work?.records||[])!==JSON.stringify(result.opening.work?.records||[]);
    if(recordsChanged){
      if(formControllers[0]?.flush&&formControllers[0].dirty())await formControllers[0].flush();
      if(projectDataController?.flush&&projectDataController.dirty())await projectDataController.flush();
      if(version!==epoch||project?.id!==id)return;
    }
    opening.work=result.opening.work;
    if(recordsChanged)renderProject();else{paintAiJobs();paintTeamAiStatus(opening.work);}
  }
  function aiJobContent(kind,target,{ask,action,data=''}){
    if(!state.user)return '';
    const job=jobFor(kind,target),button=label=>delegate(label,action,` data-id="${esc(target)}"${data}`,kind,target);
    if(!job&&kind==='fix')return '';
    if(!job)return myRunner()?button(ask):`<button type="button" class="text impl-fix" data-workspace-action="open-ai-settings">${icon('spark')}${t('내 AI 연결하고 맡기기')}</button>`;
    myRunner();const blocked=offReason(job,t);
    const owner=job.provider?`<p class="ai-job-owner">${aiMark(job.provider,icon)}<span>${esc(t(job.running||job.failure?'{ai}가 맡았어요':'{ai}에 보냈어요',{ai:receiverName({runner:job.provider})}))}</span></p>`:'';
    return `<div class="impl-fix-job ai-job">${owner}${runTimeline(job,t,Date.now(),{...JOB_STEPS[kind],...(blocked?{blocked,blockedFix:offFix(job,{t,esc,icon})}:{})})}${job.chat?chatButton(job,{t,esc,icon}):''}<div class="ai-job-actions">${job.failure&&kind!=='fix'?button('다시 맡기기'):resumeButton(sessionFor(kind,target),{t,esc,icon})}<button type="button" class="text" data-workspace-action="ai-job-cancel" data-id="${esc(job.id)}">${t(job.failure?'요청 지우기':'요청 취소')}</button></div></div>`;
  }
  const workButton=n=>aiJob('fix','node:'+n.id,{});
  // 결과물 이어서 작업 (functions/decks.mjs, slide-composer.mjs deckResultCards): the latest version of a line has the hand-off card;
  // an older one a short button, and the request in flight wherever it was asked from.
  const resultSlot=(kind,id,latest)=>latest||jobFor(kind,'result:'+id)?aiJob(kind,'result:'+id,{ask:'이어서 작업',action:'deck-continue'})
    :myRunner()?`<span class="deck-version-branch-actions"><button type="button" class="text" data-workspace-action="deck-continue" data-id="result:${esc(id)}">${icon('spark')}${t('이 버전에서 이어서 작업')}</button><button type="button" class="text" data-workspace-action="deck-branch" data-id="result:${esc(id)}">${icon('branch')}${t('새 결과물로 분기')}</button></span>`:'';
  // AI text cites decisions as [id] for other AIs; people read the node's title instead (the stored text stays as written).
  const idRefs=text=>{const ns=new Map(sharedGraph(opening,project.projectType).nodes.map(n=>[n.id,n]));return String(text||'').replace(/\[([\w:.-]+)\]/g,(m,id)=>ns.has(id)?`「${nodeTitle(ns.get(id).content||'')}」`:m);};
  const topicResults=c=>(opening?.work?.records||[]).filter(r=>r.topic===c.id);
  const topicResultList=c=>{const rs=topicResults(c);if(!rs.length)return '';const nodes=new Map(sharedGraph(opening,project.projectType).nodes.map(n=>[n.id,n]));
    return `<div class="topic-results"><small>${t('돌아온 결과')}</small><ul>${rs.map(r=>`<li class="${r.stale?.length?'is-stale':''}"><p>${esc(idRefs(r.summary))}${r.agent?` <span class="topic-agent">${esc(r.agent)}</span>`:''}</p>${(r.artifacts||[]).filter(a=>/^https?:\/\//.test(a.url||'')).map(a=>`<a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.title||a.url)}</a>`).join('')}${r.stale?.length?`<p class="topic-stale">${icon('warning')} ${t('바탕이 된 결정이 바뀌었어요: {list}',{list:r.stale.map(x=>esc(nodeTitle(nodes.get(x.id)?.content||x.text||'')||x.id)).join(', ')})}</p>`:''}</li>`).join('')}</ul></div>`;};
  // AI proposals are topics like any other (2026-11-21, user: "AI제안 합치고"): one list, the AI's questions first.
  function meetingTopicsList(){
    const topics=lobbyTopics(),ai=meetingAiList(true),count=topics.length+openWork().length;if(!count)return '';
    return `<section class="meeting-ai meeting-topics"><h4>${t('이야기할 주제')} <span>${count}</span></h4>${ai}${topics.map(c=>{const key='topic:'+c.id,active=meetingAi===key;
      return `<div class="meeting-proposal"><button class="proposal-tab meeting-ai-item" role="tab" aria-selected="${active}" data-workspace-action="meeting-ai" data-id="${esc(key)}" title="${esc(t(c.title))}"${c.targetId?` data-node="${esc(c.targetId)}"`:''}>${topicMark(c)}<span><strong>${esc(t(c.title))}</strong>${c.source?`<small>${esc(nodeTitle(c.source))}</small>`:''}</span>${topicSettled(c)?`<em class="topic-settled">${t('정함')}</em>`:''}</button></div>`;}).join('')}</section>`;
  }
  // The open topic sits in the middle of the meeting room, above the map where its target is lit (2026-11-20): one place to
  // write what was decided, the reason folded away, and what AIs brought back. Nothing open: one line on what to do.
  // The open topic shows what was prepared for it (2026-11-20, user: "아무도 회의하면서 저걸 타이핑하며 적고 앉아있진 않아.. 아예 준비
  // 자료를 준비해오면 저기에 나오게 하자.. 형식을 정해두기보다도 그냥 자료만 담백하게 살펴보고 수정하거나 할 수 있게"). Each prepared
  // piece is what a teammate's AI sent back for this topic: its text, attachments, and the proposals in it, each taken as it
  // is, reworded then taken, or dropped. Typing a decision by hand stays possible, folded away.
  const agentMark=a=>/claude/i.test(a||'')?icon('claude'):/copilot/i.test(a||'')?icon('copilot'):/github/i.test(a||'')?icon('github'):icon('spark');
  function prepItem(rec,it,i,nodes){
    const id=`${rec.id}|${i}`,choice=it.type==='choice',node=it.type==='claim'?nodes.get(it.decision):null;
    const kind=it.type==='claim'?`${t(REL[it.relation]||it.relation)}: ${esc(nodeTitle(node?.content||'')||t('지금 맵에 없는 결정'))}`:choice?t('팀이 고를 것'):`${t('새 결정')}: ${esc(t(NODE_TYPES.nodes[it.kind]?.label||it.kind))}`;
    if(it.status!=='open'){const done={adopted:'채택',excluded:'뺌',discussing:'다음 회의로',applied:'구현됨',recorded:'구현 기록'}[it.status]||it.status;
      return `<li class="prep-item is-done"><p class="prep-kind">${kind}</p><p class="prep-text">${esc(idRefs(it.adoptedText||(choice&&Number.isInteger(it.option)?it.options[it.option]:it.text)))}</p><small class="prep-state">${t(done)}</small></li>`;}
    const editing=prepEditing===id,questions=it.relation==='questions';
    return `<li class="prep-item"><p class="prep-kind">${kind}</p><p class="prep-text">${esc(idRefs(it.text))}</p>${proposalExtras(it)}${choice?choiceButtons(id,it):''}
      ${editing?`<div class="prep-edit"><textarea data-prep-text rows="3" maxlength="2000" aria-label="${t('고칠 내용')}">${esc(choice?'':idRefs(it.text))}</textarea><div class="work-actions"><button type="button" class="primary" data-workspace-action="prep-adopt" data-id="${esc(id)}">${t('고친 대로 채택')}</button><button type="button" class="text" data-workspace-action="prep-edit" data-id="">${t('취소')}</button></div></div>`:
      `<div class="work-actions">${choice||questions?'':`<button type="button" class="primary" data-workspace-action="work-decide" data-id="${esc(id)}|adopt">${t('이대로 채택')}</button>`}${questions?'':`<button type="button" data-workspace-action="prep-edit" data-id="${esc(id)}">${t(choice?'직접 답 적기':'고쳐서 채택')}</button>`}<button type="button" data-workspace-action="work-decide" data-id="${esc(id)}|discuss">${t('다음 회의로')}</button><button type="button" class="text" data-workspace-action="work-decide" data-id="${esc(id)}|exclude">${t('빼기')}</button></div>`}</li>`;
  }
  function prepCard(rec,nodes){
    const pages=rec.pages||[],pageIndex=Math.min(prepReading.get(rec.id)||0,Math.max(pages.length-1,0)),page=pages[pageIndex];
    const items=(rec.items||[]).map((it,i)=>[it,i]).filter(([it])=>it.type!=='audience'&&!(it.type==='claim'&&it.relation==='implements'));
    const name=members.find(m=>m.uid===rec.by)?.name||t('팀원'),links=(rec.artifacts||[]).filter(a=>/^https?:\/\//.test(a.url||''));
    return `<article class="prep-card${rec.stale?.length?' is-stale':''}"><header><span class="prep-agent" aria-hidden="true">${rec.human?icon('edit'):agentMark(rec.agent)}</span><div><strong>${esc(idRefs(rec.summary))}</strong><small>${esc(name)}${rec.agent?`, ${esc(rec.agent)}`:''}, ${esc(ago(rec.createdAt))}</small></div></header>
      ${rec.stale?.length?`<p class="topic-stale">${icon('warning')} ${t('준비한 뒤 바탕이 된 결정이 바뀌었어요. 다시 확인해 주세요.')}</p>`:''}
      ${page?`<div class="prep-record-pages">
        ${pages.length>1?`<div class="prep-page-tabs" role="group" aria-label="${t('준비 자료 페이지')}">${pages.map((p,i)=>`<button type="button" data-workspace-action="prep-read-page" data-id="${esc(rec.id)}" data-page="${i}" aria-pressed="${i===pageIndex}">${esc(p.title||t('페이지 {n}',{n:i+1}))}</button>`).join('')}</div>`:''}
        <div class="markdown-preview">${page.title&&pages.length===1?`<h4>${esc(page.title)}</h4>`:''}${renderMarkdown(idRefs(page.text))}</div>
        ${page.sources?.length?`<ul class="prep-page-sources" aria-label="${t('출처')}">${page.sources.map(url=>`<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a></li>`).join('')}</ul>`:''}
      </div>`:''}
      ${!page&&rec.details?`<details class="prep-details"${rec.human||rec.research?' open':''}><summary>${t('준비한 글 보기')}</summary><div class="markdown-preview">${renderMarkdown(idRefs(rec.details))}</div></details>`:''}
      ${(rec.files||[]).length?`<p class="prep-links">${rec.files.map(f=>`<button type="button" class="text" data-workspace-action="material-download" data-id="${esc(f.path)}">${icon('file')} ${esc(f.name)}</button>`).join('')}</p>`:''}
      ${links.length?`<p class="prep-links">${links.map(a=>`<a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${icon('link')} ${esc(a.title||a.url)}</a>`).join('')}</p>`:''}
      ${items.length?`<ul class="prep-items">${items.map(([it,i])=>prepItem(rec,it,i,nodes)).join('')}</ul>`:''}</article>`;
  }
  function meetingTopicFocus(){
    const c=lobbyTopics().find(x=>'topic:'+x.id===meetingAi);
    if(!c&&meetingAi)return meetingProposalFocus(meetingAi);
    if(!c)return `<div class="meeting-focus is-empty"><p>${t('왼쪽 정할 것에서 주제를 고르면 회의 전에 준비된 자료를 여기서 함께 봐요.')}</p></div>`;
    const key='topic:'+c.id,map=NODE_TYPES.nodes[c.role]&&c.id!=='pick-solution',recs=topicResults(c),nodes=new Map(sharedGraph(opening,project.projectType).nodes.map(n=>[n.id,n]));
    const prepared=recs.length?recs.map(r=>prepCard(r,nodes)).join(''):`<div class="prep-empty"><p>${t('아직 준비된 자료가 없어요. 회의 안건 화면의 준비할 안건에서 직접 쓰거나, 파일을 올리거나, 자료조사를 맡기면 여기에 와요.')}</p></div>`;
    return `<div class="meeting-focus topic-decide"><small class="meeting-focus-kind">${topicMark(c)}${esc(t(c.title))}${c.source?` <span>${esc(nodeTitle(c.source))}</span>`:''}</small><h3>${esc(t(c.question||''))}</h3>
      <section class="prep-list" aria-label="${t('준비된 자료')}">${prepared}</section>
      <details class="meeting-focus-manual"><summary>${t('직접 적어서 정하기')}</summary><label class="meeting-focus-field">${t('정한 것')}<textarea data-topic-decision rows="2" maxlength="1000"></textarea></label>
      <details class="meeting-focus-reason"><summary>${t('이유 더하기')}</summary><textarea data-topic-reason rows="2" maxlength="1000" aria-label="${t('이유')}"></textarea></details>
      <div class="work-actions"><button type="button" class="primary" data-workspace-action="topic-decide" data-id="${esc(key)}">${t('정하기')}</button></div>
      <p class="meeting-ai-from">${t(map?'정하면 아래 맵에 바로 생기고, 회의 문서에도 한 줄 남아요.':'이 주제는 회의 문서에만 남아요.')}</p></details></div>`;
  }
  // An AI proposal or an upkeep card opens in the middle of the meeting room like a topic (2026-11-20, user: "이 화면이
  // 최선이야...?" on a proposal squeezed into the narrow list): what the AI asks in full, the decision it touches beside it,
  // why, what it attached, the options as large buttons, and who sent it.
  function meetingProposalFocus(key){
    const card=upkeepCards().find(c=>c.key===key);const nodes=new Map(sharedGraph(opening,project.projectType).nodes.map(n=>[n.id,n]));
    if(card)return `<div class="meeting-focus proposal-focus"><small class="meeting-focus-kind">${upkeepMark}${t('정비')}</small><h3>${esc(nodeTitle(nodes.get(card.nodeId)?.content||'')||t('노드'))}</h3>${upkeepNote(card)}</div>`;
    const found=openWork().find(({rec,i})=>`${rec.id}|${i}`===key);if(!found)return '';
    const {rec,it,i}=found,id=`${rec.id}|${i}`,node=it.type==='claim'?nodes.get(it.decision):null,choice=it.type==='choice';
    const kind=t(it.type==='claim'?REL[it.relation]:choice?'팀이 고를 것':'새 결정'),name=members.find(m=>m.uid===rec.by)?.name||t('팀원');
    const links=(rec.artifacts||[]).filter(a=>/^https?:\/\//.test(a.url||''));
    const head=choice?idRefs(it.text):it.type==='claim'?(nodeTitle(node?.content||'')||t('지금 맵에 없는 결정')):t(NODE_TYPES.nodes[it.kind]?.label||it.kind);
    return `<div class="meeting-focus proposal-focus"><small class="meeting-focus-kind">${workMark}${t('AI 작업 제안')} <span>${esc(kind)}</span></small><h3>${esc(head)}</h3>
      ${!choice&&(node||it.text)?`<div class="proposal-compare">${node?`<div><small>${t('지금 결정')}</small><p>${esc(node.content)}</p></div>`:''}${it.text?`<div class="is-proposed"><small>${esc(kind)}</small><p>${esc(idRefs(it.text))}</p></div>`:''}</div>`:''}
      ${proposalExtras(it)}${choice?choiceButtons(id,it):''}
      <div class="work-actions">${it.relation==='questions'||choice?'':`<button type="button" class="primary" data-workspace-action="work-decide" data-id="${esc(id)}|adopt">${t('채택')}</button>`}<button type="button" data-workspace-action="work-decide" data-id="${esc(id)}|discuss">${t('다음 회의로')}</button><button type="button" class="text" data-workspace-action="work-decide" data-id="${esc(id)}|exclude">${t('빼기')}</button></div>
      <p class="proposal-from">${icon('file')}<span>${esc(idRefs(rec.summary))}</span><small>${esc(name)}${rec.agent?`, ${esc(rec.agent)}`:''}</small>${links.map(a=>`<a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.title||a.url)}</a>`).join('')}</p></div>`;
  }
  function meetingUpkeepList(){
    const cards=upkeepCards();if(!cards.length)return '';
    const nodes=new Map(sharedGraph(opening,project.projectType).nodes.map(n=>[n.id,n]));
    return `<section class="meeting-ai meeting-upkeep"><h4>${upkeepHead(cards.length)}</h4>${cards.map(c=>{const active=meetingAi===c.key;
      return `<div class="meeting-proposal"><button class="proposal-tab meeting-ai-item" role="tab" aria-selected="${active}" data-workspace-action="meeting-ai" data-id="${esc(c.key)}" data-node="${esc(c.nodeId)}">${upkeepMark}<span><strong>${esc(nodeTitle(nodes.get(c.nodeId)?.content||'')||t('노드'))}</strong><small>${t(UPKEEP[c.kind][0])}</small></span></button>${active&&!lobbyFlow()?`<div class="meeting-ai-compare">${upkeepNote(c)}</div>`:''}</div>`;}).join('')}</section>`;
  }
  // What an AI proposal carries besides its text (2026-11-20): why, and the images, tables and links it attached.
  const proposalExtras=it=>`${it.reason?`<p class="work-reason"><small>${t('이유')}</small>${esc(idRefs(it.reason))}</p>`:''}${it.material?.blocks?.length?`<div class="work-attachments">${renderMaterials(it.material,{t,esc,icon})}</div>`:''}`;
  // A decision the AI asks the team to make: the options are the buttons (2026-11-20, user: "AI가 뭐 결정하라고 하는 거는 UI를 잘 깎아서").
  // 직접 쓰기 (2026-11-24, user: "사용자가 직접 입력하도록 하는 경우도 있어야 할 듯"): besides the AI's options, the team can write its own answer.
  const choiceButtons=(id,it)=>`<div class="work-options" role="group" aria-label="${t('답 고르기')}">${it.options.map((o,k)=>`<button type="button" data-workspace-action="work-decide" data-id="${esc(id)}|adopt|${k}">${esc(o)}</button>`).join('')}<details class="work-own-answer"><summary>${t('직접 쓰기')}</summary><textarea data-work-text="${esc(id)}" rows="2" maxlength="2000" aria-label="${t('직접 쓴 답')}"></textarea><button type="button" data-workspace-action="work-decide-text" data-id="${esc(id)}">${t('이 답으로 정하기')}</button></details></div>`;
  function meetingAiList(inner=false){
    const open=openWork();if(!open.length)return '';
    const nodes=new Map(sharedGraph(opening,project.projectType).nodes.map(n=>[n.id,n])),clash=new Set(Object.values(opening.work.conflicts||{}).flat().map(x=>`${x.workId}|${x.index}`));
    const nameOf=uid=>members.find(m=>m.uid===uid)?.name||t('팀원');
    const items=open.map(({rec,it,i})=>{
      const id=`${rec.id}|${i}`,node=it.type==='claim'?nodes.get(it.decision):null,active=meetingAi===id;
      const title=it.type==='claim'?nodeTitle(node?.content||'')||t('지금 맵에 없는 결정'):it.type==='choice'?nodeTitle(it.text):t(NODE_TYPES.nodes[it.kind]?.label||it.kind);
      const link=(rec.artifacts||[]).find(a=>/^https?:\/\//.test(a.url||''));
      const compare=active&&!lobbyFlow()?`<div class="meeting-ai-compare">${node?`<div><small>${t('지금 결정')}</small><p>${esc(node.content)}</p></div>`:''}${it.text?`<div class="is-proposed"><small>${t(it.type==='claim'?REL[it.relation]:it.type==='choice'?'팀이 고를 것':'새 결정')}</small><p>${esc(idRefs(it.text))}</p></div>`:''}${proposalExtras(it)}${it.type==='choice'?choiceButtons(id,it):''}<p class="meeting-ai-from">${esc(rec.summary)}<small>${esc(nameOf(rec.by))}${rec.agent?`, ${esc(rec.agent)}`:''}</small>${link?`<a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.title||link.url)}</a>`:''}</p><div class="work-actions">${it.relation==='questions'||it.type==='choice'?'':`<button type="button" class="primary" data-workspace-action="work-decide" data-id="${esc(id)}|adopt">${t('채택')}</button>`}<button type="button" data-workspace-action="work-decide" data-id="${esc(id)}|discuss">${t('다음 회의로')}</button><button type="button" class="text" data-workspace-action="work-decide" data-id="${esc(id)}|exclude">${t('빼기')}</button></div></div>`:'';
      return `<div class="meeting-proposal"><button class="proposal-tab meeting-ai-item${clash.has(id)?' is-clash':''}" role="tab" aria-selected="${active}" data-workspace-action="meeting-ai" data-id="${esc(id)}">${workMark}<span><strong>${esc(title)}</strong><small>${t(it.type==='claim'?REL[it.relation]:it.type==='choice'?'팀이 고를 것':'새 결정')}${clash.has(id)?`, ${t('충돌')}`:''}</small></span></button>${compare}</div>`;}).join('');
    return inner?items:`<section class="meeting-ai"><h4>${t('AI 작업 제안')} <span>${open.length}</span></h4>${items}</section>`;
  }
  const ago=at=>{const m=Math.round((Date.now()-at)/60000),rt=new Intl.RelativeTimeFormat(undefined,{numeric:'auto'});return m<1?t('방금'):m<60?rt.format(-m,'minute'):m<1440?rt.format(-Math.round(m/60),'hour'):m<10080?rt.format(-Math.round(m/1440),'day'):new Date(at).toLocaleDateString();};
  function renderAiWork(){
    const w=opening?.work||{records:[],tokens:[]};
    if(!['tools','team-setup'].includes(aiPanel))aiPanel='tools';
    const tab=(id,name,symbol)=>`<button type="button" data-workspace-action="ai-panel" data-id="${id}" aria-current="${aiPanel===id?'page':'false'}">${icon(symbol)}<span>${t(name)}</span></button>`;
    return `<div class="ai-work-frame"><section class="ai-work"><nav class="ai-nav" aria-label="${t('AI 작업 메뉴')}">${tab('tools','팀 연결','link')}${tab('team-setup','팀 AI 설정','settings')}</nav>
      <div class="ai-panel">${aiPanel==='team-setup'?renderTeamAiSetup(w):renderTeamAiConnections(w)}</div></section></div>`;
  }
  const verifiedConnections=()=> (opening?.work?.tokens||[]).filter(k=>k.lastUsedAt);
  function connectedTool(label){
    if(/claude/i.test(label))return 'claude';
    if(/codex/i.test(label))return 'codex';
    if(/antigravity/i.test(label))return 'antigravity';
    if(/copilot/i.test(label))return 'copilot';
    return 'other';
  }
  // where: 'project' for the AI 작업 tab (team connections), 'settings' for the account page (my own tools, D329).
  function renderTeamAiStatus(w){
    const update=w.setupUpdate||{};
    const ready=!!w.canSend,applied=!!update.applied&&!update.pending;
    // 누르기만 하면 적용 (2026-11-23, user: "한 마디도 안 해도 적용되게 해라"): 적용하기 puts a setup job on my runner
    // (functions/mcp-work.mjs mcp.setupUpdate); its state shows here. Without a runner, the person asks their AI as before.
    myRunner();const job=(w.deckJobs||[]).find(j=>j.kind==='setup'),blocked=job?offReason(job,t):'';
    const title=job?.failure?'적용하지 못했어요':job?.running?'내 AI 연결이 저장소에 적용하는 중':blocked?'적용을 시작하지 못했어요':job?'내 AI 연결이 적용하기를 기다리는 중':update.pending?'내 AI의 적용을 기다리는 중':applied?'이 버전 적용 확인됨':update.changes?'팀 설정이 바뀌었어요':'아직 내 AI에 적용하지 않았어요';
    const guidance=job?.failure?job.failureReason||'내 AI 연결 창에서 오류를 확인해 주세요.':job?.running?job.activity||'팀 저장소에서 설정을 적용하고 있어요.':blocked?blocked:
      job?'AI 연결 탭에서 직접 연결한 프로젝트 폴더에 적용해요. 폴더를 먼저 연결해 주세요.':
      update.pending?'팀 저장소를 연 AI에게 “팀플 설정을 적용해 줘”라고 말하세요. AI가 적용 완료를 보내면 여기에 표시돼요.':
      applied&&ready?'다른 작업 환경에 같은 설정을 적용하려면 다시 요청할 수 있어요.':
      ready?'팀 설정을 보내고, 저장소를 연 AI에서 적용을 이어가세요.':
      w.aiAllowed===false?'이 프로젝트에서 내 AI 접근을 켜야 적용할 수 있어요.':'작업 올리기가 허용된 AI 연결이 필요해요.';
    const action=job?.failure&&ready?`<button type="button" class="primary" data-workspace-action="team-setup-update">${icon('refresh')}${t('다시 적용하기')}</button>`:blocked?offFix(job,{t,esc,icon}):update.pending?`<button type="button" data-workspace-action="request-refresh">${icon('refresh')} ${t('결과 확인')}</button>`:ready?`<button type="button" class="${applied?'':'primary'}" data-workspace-action="team-setup-update">${icon(applied||update.changes?'refresh':'next')}${t(applied?'다시 적용하기':update.changes?'변경 적용하기':'적용하기')}</button>`:
      `${applied?'':`<button type="button" class="primary" disabled>${t(update.changes?'변경 적용하기':'적용하기')}</button>`}<button type="button" class="text" data-workspace-action="ai-panel" data-id="tools">${t('팀 연결 열기')}</button>`;
    const status=`<div class="team-ai-apply-copy"${job&&!job.running&&!job.failure&&!blocked&&job.createdAt?` data-claim-at="${Number(job.createdAt)}"`:''}><strong>${t(title)}</strong><p>${t(guidance)}</p></div>${action?`<div class="team-ai-apply-actions">${action}</div>`:''}`;
    const names=ids=>ids.map(id=>TEAM_AI_CATALOG[id]?.name||id).join(', '),change=update.changes;
    const changes=change&&!update.applied?[
      change.rules?t('팀 지침 변경'):'',change.added.length?t('추가된 도구 {names}',{names:names(change.added)}):'',
      change.updated.length?t('새 버전 {names}',{names:names(change.updated)}):'',
      change.removed.length?t('제외된 도구 {names}',{names:names(change.removed)}):''
    ].filter(Boolean).join(', '):'';
    return {status,changes:changes?`<p class="team-ai-changes">${esc(changes)}</p>`:''};
  }
  function renderTeamAiCategory(w){
    const owner=project.ownerId===state.user.uid,setup=w.teamSetup||{},selected=new Set(w.setupUpdate?.selected||[]);
    const keywords=words=>`<span class="team-ai-keywords">${words.map(word=>`<span>#${t(word)}</span>`).join('')}</span>`;
    if(teamSetupTab==='rules')return `<form class="team-agents-file" data-workspace-form="ai-team-setup"><label for="team-agents-rules">${icon('file')}<strong>AGENTS.md</strong></label>
      ${keywords(['팀규칙','저장소'])}<p>${t('이 저장소에서 일하는 AI가 공통으로 읽는 지침입니다. 코드 작성 방식, 실행할 테스트, 팀 결정이 바뀌었을 때 확인할 절차를 적어 두세요.')}</p>
      <textarea id="team-agents-rules" name="rules" rows="6" maxlength="2000" ${owner?'':'readonly'}>${esc(setup.rules?.text||'')}</textarea>
      ${owner?`<button type="submit">${t('저장')}</button>`:''}<p class="workspace-status" data-workspace-status role="status" hidden></p></form>`;
    const marks={inspector:'inspector-mark.svg',promptfoo:'promptfoo-mark.svg','spec-kit':'spec-kit-mark.webp',ponytail:'ponytail-mark.png'};
    // 어디에 쓰나와 팀이 넣은 도구 (2026-11-23, user: "필터별로 뭐 어디에 쓰는 애들인지 볼 수 있게", "Github 주소같은 거 넣으면 그것도
    // 목록에 추가되는 걸로", "사용자가 추가한 건 구분선으로"): a purpose filter over the tab, the catalog first, then below a line what
    // the team added by its GitHub address (pinned to the commit it pointed to when added).
    const PURPOSE_ICONS={발표:'slides',보고서:'report',디자인:'solution',개발:'branch',검사:'check',조사:'book',기타:'spark'};
    const builtIn=Object.values(TEAM_AI_CATALOG).filter(item=>item.category===teamSetupTab&&(!item.hidden||selected.has(item.id))),custom=(w.customTools||[]).filter(item=>item.category===teamSetupTab);
    const present=AI_PURPOSES.filter(p=>[...builtIn,...custom].some(item=>item.purpose===p));if(catalogPurpose!=='all'&&!present.includes(catalogPurpose))catalogPurpose='all';
    const shown=item=>catalogPurpose==='all'||item.purpose===catalogPurpose;
    const purpose=item=>`<span class="team-ai-purpose">${icon(PURPOSE_ICONS[item.purpose]||'spark')}${esc(t(item.purpose||'기타'))}</span>`;
    const row=item=>{const [words,description]=TEAM_AI_DETAILS[item.id]||[[],item.description||''];
      return `<li><span class="int-tile" aria-hidden="true">${marks[item.id]?`<img src="./${marks[item.id]}" alt="" width="22" height="22">`:icon(item.icon||'link')}</span>
        <div><header><strong>${esc(item.name)}</strong>${purpose(item)}${words.length?keywords(words):''}</header>
        ${description?`<p>${item.custom?esc(description):t(description)}</p>`:''}<a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${icon('github')}${item.custom?esc(item.repo+(item.path?'/'+item.path:'')):t('GitHub 원본')}</a>${item.custom&&owner?`<button type="button" class="text team-ai-remove" data-workspace-action="team-catalog-remove" data-id="${esc(item.id)}">${t('목록에서 빼기')}</button>`:''}</div>
        ${aiSwitch('team-catalog',item.id,selected.has(item.id),item.name,!owner)}</li>`;};
    const filters=present.length>1?`<div class="team-ai-purposes" role="group" aria-label="${t('용도')}"><button type="button" data-workspace-action="team-catalog-purpose" data-id="all" aria-pressed="${catalogPurpose==='all'}">${t('전체')}</button>${present.map(p=>`<button type="button" data-workspace-action="team-catalog-purpose" data-id="${esc(p)}" aria-pressed="${catalogPurpose===p}">${icon(PURPOSE_ICONS[p])}${esc(t(p))}</button>`).join('')}</div>`:'';
    const mine=custom.filter(shown);
    const addTitle={harness:'외부 하네스 추가',skill:'외부 스킬 추가',plugins:'외부 플러그인 추가'}[teamSetupTab]||'외부 도구 추가';
    const add=owner?`<form class="team-ai-add" data-workspace-form="team-catalog-add"><div class="team-ai-add-head"><strong>${t(addTitle)}</strong><span>${t('GitHub 저장소나 폴더 주소를 넣으면 팀 목록에 추가해요.')}</span></div><div class="team-ai-add-row"><div class="team-ai-url-wrap"><span class="team-ai-url-icon" aria-hidden="true">${icon('github')}</span><label class="sr-only" for="team-ai-url">${t('GitHub 주소')}</label><input id="team-ai-url" name="url" type="url" required maxlength="300" placeholder="https://github.com/${t('소유자')}/${t('저장소')}"></div><div class="team-ai-add-controls"><label class="team-ai-purpose-field"><span class="sr-only">${t('용도')}</span><select name="purpose" aria-label="${t('용도')}">${AI_PURPOSES.map(p=>`<option value="${esc(p)}">${esc(t(p))}</option>`).join('')}</select></label><button type="submit" class="team-ai-add-submit">${icon('plus')}${t('목록에 추가')}</button></div></div><p class="workspace-status" data-workspace-status role="status" hidden></p></form>`:'';
    return `${filters}<ul class="team-ai-catalog">${builtIn.filter(shown).map(row).join('')}${mine.length?`<li class="team-ai-divider" role="separator"><span>${t('팀이 추가한 도구')}</span></li>${mine.map(row).join('')}`:''}</ul>${add}`;
  }
  function openSetupApplyDialog(w){
    const dialog=app.querySelector('#workspace-dialog');
    if(!dialog||dialog.open)return;
    const update=w.setupUpdate||{},selectedIds=update.selected||[],customById=Object.fromEntries((w.customTools||[]).map(c=>[c.id,c]));
    const pkgInfo=id=>TEAM_AI_CATALOG[id]||customById[id]||{id,name:id,category:'skill'};
    const pkgDesc=id=>(TEAM_AI_DETAILS[id]?.[1])||(customById[id]?.description)||'';
    const writable=(w.tokens||[]).filter(k=>k.write&&(k.oauth||k.lastUsedAt));
    const groups=[...writable.reduce((m,k)=>{const key=connectedTool(k.label)||'other';(m.get(key)||m.set(key,[]).get(key)).push(k);return m;},new Map()).entries()];
    const appliedConns=new Set(update.appliedConnections||[]);
    const hasMatch=appliedConns.size&&groups.some(([,list])=>list.some(k=>appliedConns.has(k.id)));
    const connRows=groups.map(([tool,list])=>{
      const ids=list.map(x=>x.id),runner=list.filter(x=>x.runner).sort((a,b)=>(lastUse(b)||0)-(lastUse(a)||0))[0];
      const folder=tool==='claude'?'.claude/skills':['codex','antigravity'].includes(tool)?'.agents/skills':'.claude/skills, .agents/skills';
      const stateText=runner?t('연결 확인됨'):t('채팅 연결');
      const checked=!hasMatch||ids.some(id=>appliedConns.has(id));
      return `<li><label class="setup-apply-conn"><input type="checkbox" name="connection" value="${esc(ids.join(','))}" data-tool="${esc(tool)}"${checked?' checked':''}><span class="int-tile is-${esc(tool)}" aria-hidden="true">${clientIcon(tool)}</span><span class="setup-apply-conn-copy"><strong>${esc(t(aiClients[tool]||list[0]?.label||tool))}</strong><code>${esc(folder)}</code></span><span class="setup-apply-conn-state${runner?' is-on':''}">${esc(stateText)}</span></label></li>`;
    }).join('');
    const isFirst=!update.changes;
    const addedSet=new Set(isFirst?selectedIds:(update.changes.added||[]));
    const updatedSet=new Set(isFirst?[]:(update.changes.updated||[]));
    const appliedSet=new Set(update.appliedPackages||[]);
    const rulesText=(w.teamSetup?.rules?.text||'').trim();
    const rulesChanged=isFirst?!!rulesText:!!update.changes.rules;
    const hasRules=!!rulesText||rulesChanged;
    const itemRow=({name,value,title,desc,badge,tone,checked})=>`<li class="setup-apply-item"><label><span class="setup-apply-item-copy"><span class="setup-apply-item-head"><strong>${esc(title)}</strong><span class="setup-apply-badge is-${tone}">${esc(badge)}</span></span>${desc?`<small>${esc(desc)}</small>`:''}</span><input type="checkbox" class="setup-apply-switch" name="${name}" value="${esc(value)}"${checked?' checked':''}></label></li>`;
    const newRows=[],existingRows=[];
    if(hasRules){
      const row={name:'includeRules',value:'1',title:`AGENTS.md ${t('팀 지침')}`,desc:t('저장소에서 일하는 AI가 공통으로 읽는 팀 규칙을 반영해요.'),checked:true};
      if(rulesChanged)newRows.push(itemRow({...row,badge:t(isFirst?'신규':'지침 변경'),tone:isFirst?'new':'updated'}));
      else existingRows.push(itemRow({...row,badge:t('기존'),tone:'existing'}));
    }
    for(const id of selectedIds){
      const info=pkgInfo(id),rawDesc=pkgDesc(id),desc=TEAM_AI_DETAILS[id]?t(rawDesc):rawDesc;
      if(addedSet.has(id)||updatedSet.has(id)){
        const isAdded=addedSet.has(id);
        newRows.push(itemRow({name:'pkg',value:id,title:info.name,desc,badge:t(isAdded?'신규':'업데이트'),tone:isAdded?'new':'updated',checked:true}));
      }else{
        const isApplied=appliedSet.has(id);
        existingRows.push(itemRow({name:'pkg',value:id,title:info.name,desc,badge:t(isApplied?'적용됨':'제외됨'),tone:isApplied?'applied':'skipped',checked:isApplied}));
      }
    }
    const removed=update.changes?.removed||[];
    const removedNote=removed.length?`<p class="setup-apply-removed">${esc(t('팀 목록에서 빠진 항목은 함께 정리돼요: {names}',{names:removed.map(id=>pkgInfo(id).name).join(', ')}))}</p>`:'';
    dialog.classList?.add?.('setup-apply-dialog');
    dialog.setAttribute?.('aria-labelledby','setup-apply-title');
    dialog.innerHTML=`<form class="setup-apply-form" data-workspace-form="setup-apply">
      <header class="setup-apply-head"><div><h2 id="setup-apply-title">${t('팀 AI 설정 적용')}</h2><p>${t('적용할 내 AI 연결과 반영할 항목을 고른 뒤 적용하세요.')}</p></div><button type="button" class="icon-button" data-workspace-action="modal-close" aria-label="${t('닫기')}">${icon('close')}</button></header>
      <div class="setup-apply-body">
        <section class="setup-apply-section"><h3>${t('적용할 내 AI 연결')}</h3>${connRows?`<ul class="setup-apply-conns">${connRows}</ul>`:`<p class="setup-apply-empty">${t('적용할 수 있는 AI 연결이 없어요.')}</p>`}</section>
        <section class="setup-apply-section"><h3>${t('새로 바뀐 항목')}</h3>${newRows.length?`<ul class="setup-apply-items">${newRows.join('')}</ul>`:`<p class="setup-apply-empty">${t('새로 바뀐 항목이 없어요.')}</p>`}</section>
        ${existingRows.length?`<details class="setup-apply-existing"${newRows.length?'':' open'}><summary>${esc(t('기존 항목 {n}개',{n:existingRows.length}))}</summary><ul class="setup-apply-items">${existingRows.join('')}</ul></details>`:''}
        ${removedNote}
        <p class="workspace-status" data-workspace-status role="status" hidden></p>
      </div>
      <footer class="setup-apply-foot"><button type="button" data-workspace-action="modal-close">${t('취소')}</button><button type="submit" class="primary"${groups.length?'':' disabled'}>${t('선택한 내용 적용하기')}</button></footer>
    </form>`;
    const onBackdrop=e=>{if(e.target===dialog&&!busy)dialog.close();};
    dialog.addEventListener?.('click',onBackdrop);
    dialog.addEventListener?.('close',()=>{dialog.classList?.remove?.('setup-apply-dialog');dialog.removeEventListener?.('click',onBackdrop);},{once:true});
    dialog.showModal();
  }
  function paintTeamAiStatus(w){
    const target=app.querySelector('[data-team-setup-status]');
    if(!target)return;
    const {status,changes}=renderTeamAiStatus(w);
    target.innerHTML=status;
    const summary=app.querySelector('[data-team-setup-changes]');
    if(summary)summary.innerHTML=changes;
  }
  function renderTeamAiSetup(w){
    const tabs=[['rules','AGENTS.md','file'],['harness','하네스','settings'],['skill','스킬','spark'],['plugins','플러그인','link']];
    const nav=`<div class="ai-segments" role="group" aria-label="${t('팀 AI 설정 분류')}">${tabs.map(([id,label,mark])=>`<button type="button" data-workspace-action="team-setup-tab" data-id="${id}" aria-pressed="${id===teamSetupTab}">${icon(mark)}${t(label)}</button>`).join('')}</div>`;
    const {status,changes}=renderTeamAiStatus(w);
    return `<header class="ai-setup-title"><h2>${t('팀 AI 설정')}</h2><p>${t('팀이 고른 설정을 저장소에서 쓰는 AI에 적용해요.')}</p></header>
      <div class="team-ai-apply" data-team-setup-status role="status" tabindex="-1">${status}</div><div data-team-setup-changes>${changes}</div><div class="ai-tab-frame">${nav}<div class="ai-tab-panel" data-team-setup-panel>${renderTeamAiCategory(w)}</div></div>
      <p class="workspace-status" data-workspace-status role="status" hidden></p>`;
  }
  const copyButton=(action,value,primary=false)=>`<button type="button"${primary?' class="primary"':''} data-workspace-action="copy-code" data-value="${esc(value)}"><span data-copy-icon>${icon('copy')}</span>${t(action)}</button>`;
  const copy=(label,value,action='복사',privateValue=false)=>`<div class="copy-field"><input ${privateValue?'type="password" ':''}readonly value="${esc(value)}" aria-label="${t(label)}">${copyButton(action,value)}</div>`;
  const copyCommand=(value,action='명령 복사')=>`<div class="copy-field ai-manual-value"><code>${esc(value)}</code>${copyButton(action,value)}</div>`;
  const aiTokenValue=token=>token?`<div class="mcp-new-token"><p>${t('아래 값을 도구의 Authorization 헤더에 붙여 넣으세요. 이 값은 한 번만 표시됩니다.')}</p>${copy('Authorization 값',`Bearer ${token}`,'값 복사',true)}</div>`:'';
  function renderTeamAiConnections(w){
    const nameOf=uid=>members.find(m=>m.uid===uid)?.name||t('팀원');
    // Every teammate's connections, so the team sees who connected which AI and when it was last used (2026-11-20).
    const tokens=w.tokens||[],me=state.user?.uid,team=w.team||tokens.map(k=>({...k,uid:me})),idle=k=>!lastUse(k)||Date.now()-lastUse(k)>7*86400000;
    // 사람과 도구마다 한 줄 (2026-11-28, user: "연결이 이렇게 중복으로 많은 건 이상한 일 아니야?"): every approval is its own grant, so one
    // person's Claude Code shows up as the chat, the runner and older plugin approvals. They are one row here, with the newest use
    // and the runner's state if one of them is a runner. Only one's own rows can be disconnected (2026-11-28, user: "다른 사람
    // 연결을 끊는 건 못 하게 막아"); the server checks the same.
    const groups=[...team.reduce((m,k)=>{const key=k.uid+'|'+(connectedTool(k.label)||'other');(m.get(key)||m.set(key,[]).get(key)).push(k);return m;},new Map()).values()];
    const teamRow=list=>{const k=[...list].sort((a,b)=>(lastUse(b)||0)-(lastUse(a)||0))[0],runner=list.filter(x=>x.runner).sort((a,b)=>(lastUse(b)||0)-(lastUse(a)||0))[0],tool=connectedTool(k.label)||'other',use=Math.max(...list.map(x=>lastUse(x)||0))||null,mine=k.uid===me,ids=list.map(x=>x.id);
      return `<li class="${!use||Date.now()-use>7*86400000?'is-idle':''}"><span class="int-tile is-${tool}" aria-hidden="true">${clientIcon(tool)}</span><div><strong>${esc(nameOf(k.uid))} <span class="ai-connection-label">${esc(t(aiClients[tool]||k.label))}</span></strong><small>${runner?runnerState(runner,mine):t(k.follow?'연 프로젝트를 따라감':k.oauth?'로그인 연결':'토큰')}, ${t(list.some(x=>x.write)?'작업 올리기 허용':'읽기만')}, ${use?t('마지막 사용 {when}',{when:ago(use)}):t('아직 쓰지 않음')}${list.length>1?`, ${t('승인 {n}개',{n:list.length})}`:''}</small></div>${mine?`<span class="int-token-actions">${runnerUpdateButton(runner,true)}${ids.length?`<button type="button" class="icon-button ai-disconnect" aria-label="${t('연결 해제')}" title="${t('연결 해제')}" data-workspace-action="mcp-token-revoke" data-id="${esc(ids.join(','))}" data-label="${esc(t(aiClients[tool]||k.label))}">${icon('close')}</button>`:''}</span>`:''}</li>`;};
    const ownRunners=tokens.filter(k=>k.runner&&k.write);
    const folderPanel=ownRunners.length?`<section class="ai-project-folder" aria-label="${t('프로젝트 폴더')}"><span class="int-tile" aria-hidden="true">${icon('file')}</span><div class="ai-folder-copy"><h3>${t('프로젝트 폴더')}</h3><div data-local-folder-status data-local-only role="status" aria-live="polite"></div></div><div class="ai-folder-actions"><button type="button" data-workspace-action="project-folder-status">${t('연결 확인')}</button><button type="button" data-workspace-action="project-folder">${icon('link')}${t('폴더 연결 관리')}</button><button type="button" class="icon-button ai-disconnect ai-folder-disconnect" data-workspace-action="project-folder-disconnect" aria-label="${t('폴더 연결 해제')}" title="${t('폴더 연결 해제')}"${localFolder.state==='connected'?'':' hidden'}>${icon('close')}</button></div></section>`:'';
    const tokenList=groups.length?`<details class="ai-team-connections" open><summary>${t('팀원 연결')} <span>${groups.length}</span></summary><ul class="int-tokens">${groups.map(teamRow).join('')}</ul></details>`:'';
    return `<div class="ai-mine-group"><div class="ai-mine-card"><span class="int-tile">${icon('settings')}</span><div><strong>${t('내 AI 접근')}</strong><small>${t('계정에서 연결한 AI가 이 프로젝트의 맥락을 읽고 작업할 수 있어요.')}</small></div>
        <div class="ai-mine-actions">${aiSwitch('ai-access',project.id,w.aiAllowed!==false,t('내 AI 접근'))}</div></div>
      ${folderPanel}</div>${tokenList}
      ${ownRunners.length?`<details class="ai-personal-setup ai-add-connection"><summary>${t('AI 추가 연결')}</summary>${renderAiConnection()}</details>`:`<section class="ai-personal-setup" aria-labelledby="project-ai-connect-title"><h3 id="project-ai-connect-title" tabindex="-1">${t('내 AI 연결하기')}</h3>${renderAiConnection()}</section>`}<p class="workspace-status" data-workspace-status role="status" hidden></p>`;
  }
  function paintLocalFolder(){
    const disconnect=app.querySelector('[data-workspace-action="project-folder-disconnect"]');
    if(disconnect)disconnect.hidden=localFolder.state!=='connected';
    const target=app.querySelector('[data-local-folder-status]');if(!target?.replaceChildren||!globalThis.document?.createElement)return;
    target.replaceChildren();
    const value=document.createElement(localFolder.state==='connected'?'code':'span');value.className='ai-folder-value';
    const text={idle:'이 컴퓨터에 연결된 폴더를 확인하세요.',checking:'이 컴퓨터의 연결을 확인하고 있어요.',unbound:'이 프로젝트에 연결된 폴더가 없어요.',other:'다른 프로젝트의 폴더가 연결되어 있어요.',unavailable:'로컬 연결을 허용한 뒤 다시 확인하세요. 관리 창에서도 확인할 수 있어요.'};
    value.textContent=localFolder.state==='connected'?localFolder.folder:t(text[localFolder.state]||text.idle);
    if(localFolder.state==='connected'){value.classList.add('is-connected');value.title=localFolder.folder;}
    target.append(value);
    // 저장소 세팅 (tmgo-document-runner.mjs repoSetupMissing): what this folder still lacks, and one button that adds it.
    if(localFolder.state==='connected'&&localFolder.setup){
      const names={plugin:t('{tool} 플러그인',{tool:aiClients[localFolder.provider]||'AI'}),agents:t('AGENTS.md 안내'),gitignore:t('.gitignore 보호 줄')};
      const row=document.createElement('div');row.className='ai-folder-setup'+(localFolder.setup.length?'':' is-done');
      const text=document.createElement('span');text.textContent=localFolder.setup.length?t('이 폴더에 아직 없는 팀고 세팅: {items}',{items:localFolder.setup.map(x=>names[x]).join(', ')}):t('이 폴더는 팀고 세팅이 되어 있어요.');row.append(text);
      if(localFolder.setup.length){const setup=document.createElement('button');setup.type='button';setup.dataset.workspaceAction='project-folder-setup';setup.textContent=t('세팅하기');row.append(setup);}
      target.append(row);
    }
    const note=document.createElement('small');note.textContent=t('폴더 경로는 이 컴퓨터에만 저장되고 맥락(.tmgo/context)이 동기화돼요. 해제해도 사본을 남기면 다시 연결할 때 이어 쓸 수 있어요.');target.append(note);
  }
  function renderAiConnection(panelOnly=false,token){
    const fresh=aiTokenValue(token),SETUP=MCP_URL.replace(/\/mcp$/,'');
    const toolToken=`<div class="ai-token-options">
      <h4>${t('토큰으로 연결')}</h4>
      <p class="ai-setup-lead">${t('다른 도구가 브라우저 로그인을 지원하지 않을 때 사용하세요.')}</p>
      ${fresh||`<form class="ai-connect-form" data-workspace-form="mcp-token-create"><input type="hidden" name="where" value="personal">
        <label for="mcp-connection-name">${t('연결 이름')}</label>
        <input id="mcp-connection-name" name="label" maxlength="40" placeholder="Cursor" required>
        <label class="ai-connect-permission"><input type="checkbox" name="write" checked> <span>${t('작업 올리기 허용')}</span></label>
        <button type="submit">${t('토큰 만들기')}</button>
        <p class="workspace-status" data-workspace-status role="status" hidden></p>
      </form>`}
    </div>`;
    const serverAddress=copyCommand(MCP_URL,'주소 복사');
    // Claude Code connects through the tmgo plugin from our marketplace (functions/tmgo-plugin.mjs): the server and the team skill in one.
    const addClaude=[`claude plugin marketplace add ${SETUP}/marketplace.json --scope project`,'claude plugin install tmgo@tmgo --scope project'].join('\n');
    const codexZip=`${SETUP}/plugins/tmgo-codex.zip`;
    const installCodex='codex plugin marketplace add .\ncodex plugin add tmgo@tmgo-codex';
    const addCodex=`codex mcp add tmgo --url ${MCP_URL}`;
    const antigravityZip=`${SETUP}/plugins/tmgo-antigravity.zip`;
    const antigravityJson=JSON.stringify({mcpServers:{tmgo:{serverUrl:MCP_URL}}},null,2);
    const promptIntro=t('이 프로젝트의 팀 결정과 규칙을 읽을 수 있도록 MCP 서버 tmgo를 연결해 줘.');
    const repoIntro=t('이 팀 저장소를 팀고(TMGO)에 맞게 세팅해 줘. tmgo 연결, 팀 안내 파일, .gitignore 보호, 팀이 고른 AI 설정까지야.');
    const repoCheck=t('시작하기 전에 git rev-parse --show-toplevel로 이 폴더가 Git 저장소인지 확인해 줘. 저장소가 아니면 더 진행하지 말고, 팀 저장소가 있으면 받을 주소를, 없으면 이 폴더에서 git init으로 새로 시작할지 나에게 물어 줘. 인증이 끝나면 팀플에서 작업할 프로젝트의 AI 연결 탭을 열고 폴더 연결 관리에서 이 저장소를 직접 선택하라고 알려 줘. 폴더를 확인하기 전에는 프로젝트 맥락이나 팀 AI 설정이 적용되지 않아. 경로는 이 컴퓨터에만 저장돼.');
    const agentsStep=t('AGENTS.md에 아래 안내를 넣어 줘. tmgo:start 표시가 없으면 끝에 추가하고, 있으면 버전이 더 낮을 때만 tmgo:start~tmgo:end 블록 안을 바꿔 줘. 블록 밖은 그대로 둬.');
    const gitignoreStep=t('.gitignore에 아래 줄 중 없는 것만 추가해 줘. 개인 설정과 비밀값이 커밋되지 않게 하려는 거야. .gitignore가 AGENTS.md나 .claude/settings.json을 막고 있으면 바꾸지 말고 팀원에게 공유되지 않는다고 알려 줘.');
    const teamStep=t('팀 지침과 선택한 도구는 AI 연결 탭에서 직접 연결한 프로젝트 폴더에만 적용해. ‘적용하기’ 요청은 AI 도구가 받아 처리하며, AI 권한과 개인 설정은 사용자가 관리해. 연결 프로그램은 이 설정을 직접 바꾸지 않아.');
    const commitStep=t('바꾼 파일을 알려 주고 커밋은 내가 결정할게.');
    const browserStep=t('채팅 연결의 브라우저 로그인과 승인은 내가 직접 할게. 그 승인 화면에서는 작업 올리기 허용을 선택하고, 승인한 뒤 팀플에서 작업할 프로젝트를 열라고 알려 줘. 토큰이나 승인 코드는 채팅이나 저장소에 넣지 마.');
    const verifyStep=t('인증한 뒤 내가 연결을 확인해 달라고 하면 tmgo의 get_context를 실제로 호출해 연결한 프로젝트 이름을 확인해 줘. 설치와 인증 성공은 구분해서 알려 줘. 도구 호출이 안 되면 연결됐다고 말하지 마.');
    const claudeAuth=t('Claude Code를 다시 열면 처음 한 번 브라우저에 팀플 연결 승인 화면이 열려요. 연결하기를 누르세요.');
    const provider=client=>({codex:'codex',antigravity:'antigravity'})[client]||'claude';
    const runnerUnix=p=>`mkdir -p ~/.tmgo && curl -fsSL ${SETUP}/tmgo-document-runner.mjs -o ~/.tmgo/tmgo-runner.mjs && node ~/.tmgo/tmgo-runner.mjs ${p} --background`;
    const runnerWindows=p=>`$d=Join-Path $HOME .tmgo; New-Item -ItemType Directory -Force $d | Out-Null; irm ${SETUP}/tmgo-document-runner.mjs -OutFile $d/tmgo-runner.mjs; node $d/tmgo-runner.mjs ${p} --background`;
    const confirmInstallStep=c=>{
      const p=provider(c);
      const repo=c==='claude'?'.claude/settings.json, AGENTS.md, .gitignore':c==='antigravity'?'.agents/plugins/tmgo, AGENTS.md, .gitignore':'AGENTS.md, .gitignore';
      return [
        t('설치할 위치 안내와 사용자 확인:'),
        `- ${t('컴퓨터 전역: {dir}/ (tmgo-runner.mjs, runner-{p}.json, runner-{p}.log)',{dir:'~/.tmgo',p})}`,
        `- ${t('다른 폴더로 바꾸면 ~/.config/tmgo/install-dir(Windows는 %APPDATA%\\tmgo\\install-dir)에 위치 기록 1줄이 생겨요.')}`,
        `- ${t('로그인 시 자동 실행 항목: ~/Library/LaunchAgents/app.tmgo.runner.{p}.plist (Linux는 ~/.config/autostart, Windows는 시작 프로그램)',{p})}`,
        ...(c==='codex'?[`- ${t('Codex 플러그인: {dir}/plugins/tmgo-codex (전역 마켓플레이스 tmgo-codex 등록)',{dir:'~/.tmgo'})}`]:[]),
        ...(c==='antigravity'?[`- ${t('Antigravity CLI(agy): 없을 때만 사용자 공식 설치 경로(~/.local/bin 등)')}`]:[]),
        `- ${t('현재 팀 저장소: {repo}',{repo})}`,
        t('실제로 파일을 만들거나 명령을 실행하기 전에, 위 설치 위치를 나에게 먼저 보여 주고 이대로 진행할지(또는 전역 설치 폴더를 다른 곳으로 바꿀지) 확인을 받아 줘. 내가 확인하기 전에는 어떤 파일도 만들거나 수정하지 마. 내가 다른 전역 설치 폴더를 말하면 {dir} 대신 그 폴더에 설치하고 실행해 줘.',{dir:'~/.tmgo'})
      ].join('\n');
    };
    const runnerStep=p=>[t('이 컴퓨터에서 내 AI 연결을 켜 줘. 연결 프로그램은 팀플의 요청을 확인한 프로젝트 폴더의 AI 도구로 전달해. 파일 읽기와 제작, 결과 제출은 AI 도구가 사용자 설정대로 처리해. 새 버전은 스스로 받고 로그인하면 자동으로 켜져. 아래 명령은 팀 저장소에서 실행하고, 다른 설치 폴더를 골랐으면 그 위치로 바꿔 줘. Windows는 두 번째 명령이며 Node.js 24 이상이 필요해.'),runnerUnix(p),runnerWindows(p),
      t('브라우저에 팀플 승인 화면이 열리면 내가 연결하기를 누를게. {dir}/runner-{p}.log에서 ‘내 AI 연결이 켜졌어요’를 확인하고, 브라우저가 열리지 않으면 기록의 승인 주소를 보여 줘. 연결 성공과 팀 지침 적용은 구분하고, 지침 적용 여부는 도구 응답으로 확인해. 예전 버전은 새 연결 프로그램이 교체해.',{dir:'~/.tmgo',p})];
    const chatStep=p=>t('여기까지가 연결이야. 이 채팅의 tmgo 도구도 내 AI 연결과 같은 승인을 쓰니까 따로 로그인할 필요 없어. 결과를 알려 줄 때는 내 AI 연결이 켜졌는지, 팀 AI 설정이 적용됐는지, 바꾼 파일을 컴퓨터 전역과 팀 저장소로 나누어 전체 경로로 먼저 말하고, 지우는 명령(이 도구만: `node {runner} {p} --uninstall`, 전체 삭제: `node {runner} --uninstall`)도 함께 알려 줘. 이 앱을 다시 열면 채팅에서도 tmgo 도구가 보인다고 알려 줘.',{runner:'~/.tmgo/tmgo-runner.mjs',p});
    const AGY_UNIX='curl -fsSL https://antigravity.google/cli/install.sh | bash',AGY_WINDOWS='irm https://antigravity.google/cli/install.ps1 | iex';
    const agyStep=[t('먼저 Antigravity CLI(agy)가 있는지 agy --version으로 확인해 줘. 명령이 없으면 ~/.local/bin/agy나 ~/.gemini/bin/agy가 있는지 보고, 둘 다 없으면 아래 공식 설치 명령(macOS, Linux, Windows PowerShell 순서)으로 설치해 줘. 내 AI 연결이 이 CLI로 일을 처리해. 설치한 뒤 agy를 처음 실행할 때 브라우저의 Google 로그인은 내가 할게.'),AGY_UNIX,AGY_WINDOWS];
    const prompts={
      claude:[repoIntro,repoCheck,confirmInstallStep('claude'),t('팀 저장소에서 다음 명령으로 tmgo 플러그인을 프로젝트 범위로 설치해 줘. MCP 서버와 팀 결정 스킬이 함께 들어오고 .claude/settings.json에 기록돼. 기존 설정은 보존해 줘.'),addClaude,
        t('claude plugin list로 tmgo 설치를 확인해 줘. 기존 MCP 연결과 팀 파일은 보존해 줘.'),
        agentsStep,`${SETUP}/tmgo-agents.md`,gitignoreStep,GITIGNORE,commitStep,...runnerStep('claude'),chatStep('claude'),verifyStep,teamStep],
      codex:[repoIntro,repoCheck,confirmInstallStep('codex'),t('이 컴퓨터에서 Codex CLI를 실행할 수 있으면 아래 ZIP을 내려받아 {dir}/plugins/tmgo-codex 폴더에 풀어 줘(내가 다른 전역 설치 폴더를 골랐으면 그 폴더 아래 plugins/tmgo-codex). 그 폴더에서 다음 명령으로 플러그인을 설치해 줘. 기존 tmgo MCP 설정은 보존해 줘.',{dir:'~/.tmgo'}),codexZip,installCodex,
        t('tmgo-codex 마켓플레이스가 이미 다른 위치로 등록돼 있으면 지우지 말고 그 마켓플레이스로 설치만 확인해 줘. codex plugin list --marketplace tmgo-codex로 설치를 확인해 줘. CLI로 설치할 수 없으면 Settings → MCP servers에서 tmgo를 Streamable HTTP로 직접 추가하는 방법을 알려 줘.'),MCP_URL,
        agentsStep,`${SETUP}/tmgo-agents.md`,gitignoreStep,GITIGNORE,commitStep,
        ...runnerStep('codex'),chatStep('codex'),verifyStep,teamStep],
      antigravity:[repoIntro,repoCheck,confirmInstallStep('antigravity'),...agyStep,t('아래 ZIP을 내려받아 팀 저장소의 .agents/plugins/tmgo에 풀어 줘. 그 폴더에 plugin.json, mcp_config.json과 skills/team-decisions/SKILL.md가 있어야 해. 같은 경로에 출처를 모르는 파일이 있으면 덮어쓰지 마. 기존 MCP 설정도 보존해 줘.'),antigravityZip,
        agentsStep,`${SETUP}/tmgo-agents.md`,gitignoreStep,GITIGNORE,commitStep,...runnerStep('antigravity'),chatStep('antigravity'),
        t('Antigravity CLI에서 저장소 플러그인이 보이지 않으면 agy plugin install .agents/plugins/tmgo를 안내해 줘. 이 명령은 사용자 전역에 설치하니 실행할지는 먼저 나에게 확인해 줘.'),
        t('프로젝트를 다시 열었을 때 tmgo 플러그인과 팀 결정 스킬이 보이는지 확인해 줘. 현재 버전에서 플러그인을 읽을 수 없으면 직접 MCP 연결을 안내해 줘.'),verifyStep,teamStep],
      other:[promptIntro,t('이 도구의 공식 설정 방법으로 서버를 추가해 줘. 연결 방식은 Streamable HTTP야. 기존 서버 설정은 보존하고 직접 설정해야 하는 단계가 있으면 알려 줘.'),MCP_URL,browserStep,t('브라우저 로그인을 지원하지 않으면 팀플에서 발급한 토큰을 입력할 위치만 알려 줘. 값은 내가 직접 넣을게.'),verifyStep]
    };
    const manual={
      claude:`<p class="ai-guide-text">${t('tmgo 플러그인(서버와 팀 결정 스킬), AGENTS.md 안내를 설치하고 개인 설정과 비밀값을 .gitignore에 넣습니다. 사용 중인 터미널에 맞는 명령을 복사하세요.')}</p><p class="ai-setup-os">macOS, Linux</p>${copyCommand(`curl -fsSL ${SETUP}/setup.sh | sh`)}<p class="ai-setup-os">Windows PowerShell</p>${copyCommand(`irm ${SETUP}/setup.ps1 | iex`)}<p class="ai-setup-os">${t('Claude Code 플러그인만')}</p>${copyCommand(addClaude)}<p class="ai-guide-text">${claudeAuth}</p>`,
      codex:`<ol class="ai-github-steps"><li>${t('Codex의 Settings → MCP servers → Add server에서 이름을 tmgo로 적고 Streamable HTTP를 선택하세요.')}</li><li>${t('아래 주소를 넣어 저장하고 Codex를 다시 시작한 뒤 Authenticate를 누르세요.')}</li></ol>${serverAddress}<p class="ai-setup-os">Codex CLI</p>${copyCommand(addCodex)}${copyCommand('codex mcp login tmgo')}`,
      antigravity:`<ol class="ai-github-steps"><li>${t('Antigravity IDE의 에이전트 패널에서 MCP Servers → Manage MCP Servers → View raw config를 여세요.')}</li><li>${t('아래 설정을 추가하세요. 이미 서버가 있으면 mcpServers 안에 tmgo 항목만 추가하세요.')}</li><li>${t('저장한 뒤 MCP 서버 목록에서 tmgo를 인증하고 팀플에서 작업할 프로젝트를 여세요.')}</li></ol><div class="ai-prompt"><pre>${esc(antigravityJson)}</pre>${copyButton('설정 JSON 복사',antigravityJson)}</div>`,
      other:`<p class="ai-guide-text">${t('아래 주소를 도구의 MCP 설정에 추가한 뒤 로그인하세요.')}</p>${serverAddress}`
    };
    const client=aiClient;
    const figure=(file,alt,vars={})=>`<figure class="ai-step-shot"><a href="./${file}" target="_blank" rel="noopener"><img src="./${file}" alt="${esc(t(alt,vars))}" loading="lazy"></a><figcaption>${t(alt,vars)}</figcaption></figure>`;
    const step=(title,body)=>`<li><strong>${title}</strong>${body}</li>`;
    const tool=aiClients[client]||'AI';
    const repoPaths=client==='claude'?'<code>.claude/settings.json</code>, <code>AGENTS.md</code>, <code>.gitignore</code>':client==='antigravity'?'<code>.agents/plugins/tmgo</code>, <code>AGENTS.md</code>, <code>.gitignore</code>':'<code>AGENTS.md</code>, <code>.gitignore</code>';
    const installDetails=`<details class="ai-install-details"><summary>${t('어디에 설치되나요?')}</summary><div class="ai-install-body"><p><strong>${t('이 컴퓨터')}:</strong> <code>~/.tmgo/</code> (${t('연결 프로그램, 인증 정보, 기록')}${client==='codex'?`, ${t('Codex 플러그인')} <code>~/.tmgo/plugins/tmgo-codex</code>`:''}), ${t('로그인 자동 실행 항목')}</p><p><strong>${t('이 저장소')}:</strong> ${repoPaths}</p><p class="ai-install-note">${t('프롬프트를 붙여 넣으면 AI가 설치 위치를 먼저 보여 주고 확인을 받아요. 다른 폴더를 원하면 그때 채팅에서 말씀하시면 돼요.')}</p></div></details>`;
    const guided=['claude','codex','antigravity'].includes(client)?`<ol class="ai-connect-steps">
        ${step(t('팀 저장소를 연 AI 채팅에 연결 프롬프트 붙여 넣기'),`<p class="ai-guide-text">${t('{tool}가 플러그인(팀 결정 도구와 스킬)을 설치하고 이 컴퓨터의 ~/.tmgo/에 내 AI 연결을 켜요. Claude Code는 저장소의 .claude, Antigravity는 .agents, Codex는 전역 플러그인에 설치돼요. 새 버전은 스스로 받고, 컴퓨터를 다시 켜도 로그인하면 스스로 켜져요.',{tool:esc(tool)})}</p>${figure(`setup-run-${client}.png`,'{tool}에 프롬프트를 넣었을 때의 실제 실행 기록(줄여 옮김)',{tool:esc(tool)})}<div class="ai-setup-actions">${copyButton('연결 프롬프트 복사',prompts[client].join('\n\n'),true)}${client==='codex'?`<a class="button-link" href="./plugins/tmgo-codex.zip" download>${icon('download')} ${t('Codex 플러그인 받기')}</a>`:''}${client==='antigravity'?`<a class="button-link" href="./plugins/tmgo-antigravity.zip" download>${icon('download')} ${t('Antigravity 플러그인 받기')}</a>`:''}</div>${installDetails}`)}
        ${step(t('브라우저에서 팀플 연결 승인'),`<p class="ai-guide-text">${t('내 AI 연결이 브라우저에 아래 화면을 열어요. 연결하기를 한 번 누르면 끝이에요. 승인은 이 컴퓨터에 저장돼 다음에 켤 때는 다시 묻지 않아요.')}</p>${figure(`setup-consent-${client}.png`,'팀플 승인 화면: 연결하기를 누르세요')}`)}
        ${step(t('연결 확인'),`<p class="ai-guide-text">${t('인증을 마치면 위의 폴더 연결 관리에서 프로젝트 폴더를 연결하세요. 폴더를 연결할 때 맥락 파일(.tmgo/context)이 생성되고 이후 바뀐 부분만 동기화돼요.')}</p>${figure('setup-runner-on.png','팀원 연결 목록: 내 AI 연결 켜짐')}`)}
        ${step(t('맡기면 이렇게 보여요'),`<p class="ai-guide-text">${t('보고서 / PPT 탭에서 발표 자료나 보고서를, 기록 탭에서 회의 기록 정리를 맡기면 따로 입력할 것 없이 내 AI가 가져가고, 맡긴 자리에 진행 과정이 바로 보여요.')}</p>`)}
        ${step(t('{tool} 채팅에서도 같은 연결',{tool:esc(tool)}),`<p class="ai-guide-text">${t('{tool}를 다시 열면 채팅에서도 tmgo 도구로 팀 결정을 읽고 작업을 올려요. 내 AI 연결과 같은 승인을 쓰니 따로 로그인하지 않아요. 팀원 연결 목록에도 한 줄로 보여요.',{tool:esc(tool)})}</p><p class="ai-guide-text">${t('{tool}는 AI 연결 탭에서 확인한 프로젝트 폴더의 결정을 읽어요. 다른 프로젝트로 바꾸려면 폴더 연결 관리에서 변경하세요.',{tool:esc(tool)})}</p>`)}
      </ol>
      <details class="ai-client-manual"><summary>${t('내 AI 연결 직접 켜고 끄기')}</summary>${client==='antigravity'?`<p class="ai-setup-os">${t('Antigravity CLI(agy) 설치')}</p>${copyCommand(AGY_UNIX)}${copyCommand(AGY_WINDOWS)}`:''}<p class="ai-guide-text">${t('내 AI 연결은 컴퓨터에 로그인할 때 스스로 켜져요. 꺼져 있으면 아래 명령으로 켜세요. AI 연결 탭에서 프로젝트 폴더를 직접 연결하면 팀 설정을 적용할 수 있어요.')}</p><p class="ai-setup-os">macOS, Linux</p>${copyCommand(runnerUnix(provider(client)))}<p class="ai-setup-os">Windows PowerShell</p>${copyCommand(runnerWindows(provider(client)))}<p class="ai-setup-os">${t('끄기')}</p>${copyCommand(`node ~/.tmgo/tmgo-runner.mjs ${provider(client)} --stop`)}<p class="ai-setup-os">${t('완전히 지우기 (이 도구)')}</p><p class="ai-guide-text">${t('실행기, 자동 실행 항목, 인증 정보와 기록을 지우고 남은 도구가 없으면 설치 폴더도 정리해요.')}</p>${copyCommand(`node ~/.tmgo/tmgo-runner.mjs ${provider(client)} --uninstall`)}<p class="ai-setup-os">${t('완전히 지우기 (전체)')}</p>${copyCommand('node ~/.tmgo/tmgo-runner.mjs --uninstall')}<p class="ai-guide-note">${t('작업 기록 폴더(~/.tmgo-work)까지 지우려면 --with-work를 붙이세요. 저장소 안 파일(.tmgo/context, AGENTS.md 안내 블록)은 필요할 때 저장소에서 직접 정리할 수 있어요.')}</p></details>`:'';
    const panel=`${guided||`<p class="ai-connect-hint">${icon('info')}<span>${t('팀 저장소를 연 AI 채팅에 붙여 넣어 연결을 맡기세요.')}</span></p><div class="ai-setup-actions">${copyButton('연결 프롬프트 복사',prompts[client].join('\n\n'),true)}</div>`}
        <details class="ai-shell"><summary>${t('연결 프롬프트 보기')}</summary><div class="ai-prompt"><pre>${esc(prompts[client].join('\n\n'))}</pre></div></details>
        <details class="ai-client-manual"${client==='other'?' open':''}><summary>${t(['codex','antigravity'].includes(client)?'MCP만 연결하기':'직접 설정하기')}</summary>${manual[client]}${client==='other'?toolToken:''}</details>
    `;
    if(panelOnly)return panel;
    const connected=accountClients();
    const tools=Object.entries(aiClients).map(([id,name])=>`<button type="button" data-workspace-action="ai-client" data-id="${id}" aria-pressed="${client===id}">${clientIcon(id)}<span>${t(name)}</span><span data-ai-client-state="${id}">${aiStatus(connected.has(id))}</span></button>`).join('');
    return `<div class="ai-tab-frame"><div class="ai-clients ai-segments" role="group" aria-label="${t('연결할 도구')}">${tools}</div>
      <div class="ai-tab-panel ai-client-settings is-single" data-ai-client-panel><div data-ai-client-view="${client}">${panel}</div></div></div>`;
  }
  function renderTeam(){
    const owner=project.ownerId===state.user.uid;
    return `<section class="team-directory"><header><h3>${t('팀')} <small>${members.length}</small></h3><div class="team-actions"><button type="button" class="icon-button team-refresh" data-workspace-action="refresh" aria-label="${t('팀원 목록 새로고침')}" title="${t('팀원 목록 새로고침')}">${icon('refresh')}</button>${owner?`<button class="primary" data-workspace-action="invite">${icon('plus')} ${t('팀원 초대')}</button>`:''}</div></header><div class="team-grid">${members.map(m=>`<article class="team-member"><div class="team-member-heading"><div class="member-initial" aria-hidden="true" style="--avatar:${peerColor(m.uid,m.color)}">${esc(m.name?.slice(0,1)||'/')}</div><h3><span class="member-name" ${m.name?`data-translate-aside="${esc(m.name)}"`:''}>${esc(m.name||t('비공개 팀원'))}</span>${m.uid===state.user.uid?`<span>${t('나')}</span>`:''}</h3>${m.role==='owner'?`<span class="member-role">${t('소유자')}</span>`:''}</div>${m.email?`<a href="mailto:${esc(m.email)}" class="gmail-link">${GOOGLE_G}${esc(m.email)}</a>`:''}${m.github?`<a href="https://github.com/${encodeURIComponent(m.github)}" target="_blank" rel="noopener noreferrer" class="github-link">${GITHUB_MARK} @${esc(m.github)}</a>`:''}${m.phone?`<a href="tel:${esc(m.phone)}">${esc(m.phone)}</a>`:''}${m.studentId?`<p class="member-student"><span>${t('학번')}</span><span>${esc(m.studentId)}</span></p>`:''}${owner&&m.uid!==state.user.uid?`<div class="member-actions"><button class="text member-transfer" data-workspace-action="member-transfer" data-id="${esc(m.uid)}">${t('소유자로 지정')}</button><button class="danger" data-workspace-action="member-remove" data-id="${esc(m.uid)}">${t('내보내기')}</button></div>${removeMember===m.uid?`<dialog class="remove-dialog" data-remove-dialog data-cancel="member-remove-cancel" aria-labelledby="member-remove-title"><h3 id="member-remove-title">${t('이 팀원을 프로젝트에서 내보낼까요?')}</h3><footer><button type="button" autofocus data-workspace-action="member-remove-cancel">${t('취소')}</button><button type="button" class="danger" data-workspace-action="member-remove-confirm" data-id="${esc(m.uid)}">${t('확인')}</button></footer></dialog>`:''}`:''}</article>`).join('')}</div></section>`;
  }
  const inMeeting=id=>opening.meeting?.phase==='active'&&(Object.hasOwn(opening.meeting.memos||{},id)||opening.meeting.candidates.some(c=>id===`purpose:${c.id}`||id.startsWith(`purpose:${c.id}:`)||id.startsWith(`gap:purpose:${c.id}:`)));
  function memoActions(node,withConnection=false){
    if(!node||node.kind!=='memo')return '';
    if(node.questionId)return `<button type="button" class="primary" data-workspace-action="discussion-open" data-question-id="${esc(node.questionId)}">${t('함께 논의하기')} ${icon('next')}</button>`;
    const queued=agendaCards(opening,project.projectType).some(c=>c.targetId===node.id&&opening.plan?.choices[c.id]==='queued');
    return `${node.content.trim()&&!!state.user?`<button type="button" class="primary" data-workspace-action="memo-plan" data-id="${esc(node.id)}" ${queued?'disabled':''}>${icon(queued?'check':'plus')} ${t(queued?'준비 목록에 추가됨':'논의 안건으로 넣기')}</button>${memoPlanning?.id===node.id?renderMemoPlan(node):''}`:''}${withConnection?memoConnection(node):''}`;
  }
  const nodeReference=n=>`<span class="node-reference"><small><i class="neighbor-symbol role-${esc(nodeRole(n)||'memo')}">${n.kind==='memo'?'':icon(nodeIcon(n))}</i>${t(n.label||'메모')}</small><span>${esc(nodeTitle(nodeDescription(n)||'')||t('아직 비어 있어요'))}</span></span>`;
  function memoConnection(node){
    const active=projectTab==='sessions'&&inMeeting(node.id),graph=active?meetingGraph(opening.meeting):sharedGraph(opening,project.projectType),parent=graph.nodes.find(n=>n.id===node.memo?.parentId),canLink=memoParents(graph,node.id).length>0;
    return `<section class="node-links inspector-section"><h4>${t('연결')}</h4>${parent?`<div class="link-row"><button type="button" class="linked-node" data-workspace-action="${active?'meeting-node':'graph-neighbor'}" data-id="${esc(parent.id)}">${nodeReference(parent)}</button><div class="link-tools"><button type="button" data-workspace-action="memo-pick" data-id="${esc(node.id)}">${icon('swap')} ${t('연결 바꾸기')}</button><button type="button" data-workspace-action="memo-detach" data-id="${esc(node.id)}">${icon('close')} ${t('연결 끊기')}</button></div></div>`:`<button type="button" class="text" data-workspace-action="memo-pick" data-id="${esc(node.id)}" ${canLink?'':`disabled title="${t('연결할 노드가 없어요.')}"`}>${icon('plus')} ${t('노드에 연결')}</button>`}</section>`;
  }
  function pickMemoParent(id){
    const active=projectTab==='sessions'&&inMeeting(id),graph=active?meetingGraph(opening.meeting):sharedGraph(opening,project.projectType);
    if(!graph.nodes.some(n=>n.id===id&&n.kind==='memo')||!memoParents(graph,id).length)return;
    endAdding();memoLinking=id;mapEditing=null;meetingEditing=null;
    if(active)meetingSelection=id;else graphSelection=id;renderProject();app.querySelector('.canvas-pick-notice')?.scrollIntoView?.({block:'nearest',behavior:'smooth'});
  }
  // Several 해결법 and no choice yet: the map asks once (2026-11-18, user: "왜 대안들끼리 뭐 따로 안 물어봄?").
  const memoPickNotice=()=>memoLinking?`<div class="canvas-pick-notice" role="status"><span>${t('맵에서 연결할 노드를 눌러 주세요.')}</span><button type="button" class="text" data-workspace-action="memo-link-cancel">${t('취소')}</button></div>`:'';
  function gapAction(node){
    const card=node?.temporary&&agendaCards(opening,project.projectType).find(c=>c.targetId===node.id&&c.fills);if(!card||project.ownerId!==state.user.uid)return '';
    const queued=opening.plan?.choices[card.id]==='queued';return `<button type="button" class="primary" data-workspace-action="agenda-queue" data-id="${esc(card.id)}" ${queued?'disabled':''}>${icon(queued?'check':'plus')} ${t(queued?'준비 목록에 추가됨':'다음 회의 안건에 넣기')}</button>`;
  }
  const meetingBoard=()=>({board:sharedGraph(opening,project.projectType),proposal:meetingProposal});
  const roleLabel=role=>FORM_ITEMS.find(item=>item.id===role)?.label||NODE_TYPES.nodes[role]?.label||role;
  // While adding, the nodes to be written sit on the map half-transparent with their links; nothing is saved until 추가하기.
  function ideasGraph(showExcluded=rejectedVisible){
    // Judgments picked from a record (D234) show on the wrap-up map as dashed previews, built the way meetings.finish saves them.
    const picks=meetingConfirming&&nodifyPicks(nodifyScope()),gapSet=new Set(picks?(picks.result.clusters||[]).flatMap(c=>(c.anchors||[]).filter(a=>a.fill&&picks.anchors[c.id]===a.mapId).map(a=>a.mapId)):[]),added=picks&&nodifyAdditions(picks.result,picks.picks,(kind,id)=>(kind==='memo'?'memo:nodify-':'nodify:')+id,picks.anchors,picks.links,gapSet);
    let graph=meetingConfirming?sharedGraph({...opening,...(added?{map:{...opening.map,nodes:{...opening.map?.nodes,...added.nodes},memos:{...opening.map?.memos,...added.memos}}}:{}),sharedMappings:[...(opening.sharedMappings||[]),...meetingMappings(opening.meeting)]},project.projectType):sharedGraph(opening,project.projectType);
    if(picks)graph=applyResolutions(graph,[...resolutions(picks.result,picks.picks),...Object.entries(added?.fills||{}).map(([target,f])=>({kind:'edit',target,text:f.content}))]);
    // 대안 the team left out on the map (map.alternative): hidden with what hangs under it, shown dimmed with 제외와 대안 보기
    // (2026-11-18, user: "제외한 노드들도 볼 수 있으니, 다시 선택을 바꿀 수도 있겠지").
    if(projectTab==='ideas'&&!meetingConfirming){const out=new Set([...altSets(opening).flatMap(st=>st.members.filter(m=>m.status==='exclude'&&m.nodeId).map(m=>m.nodeId)),...Object.values(opening?.map?.alternatives?.solutions||{}).filter(c=>c.status==='exclude').map(c=>c.nodeId)]);
      for(const id of [...out])for(const e of graph.edges)if(out.has(e.from)&&!e.extra&&!e.memo)out.add(e.to);
      if(out.size)graph=showExcluded?{...graph,nodes:graph.nodes.map(n=>out.has(n.id)?{...n,rejectedPreview:true,decision:{status:'alternative'},record:{decision:{status:'alternative'},whole:false}}:n)}:{...graph,nodes:graph.nodes.filter(n=>!out.has(n.id)),edges:graph.edges.filter(e=>!out.has(e.from)&&!out.has(e.to))};}
    if(showExcluded&&projectTab==='ideas'&&!meetingConfirming){const nodes=[...graph.nodes],edges=[...graph.edges],ids=new Set(nodes.map(n=>n.id));for(const meeting of opening.history||[]){const past=historyGraph(meeting,opening.history||[]);for(const n of past.nodes)if(['rejected','alternative'].includes(n.decision?.status)&&!n.context&&!n.temporary&&!ids.has(n.id)){nodes.push({...n,rejectedPreview:true,meetingId:meeting.id});ids.add(n.id);}for(const e of past.edges)if(ids.has(e.from)&&ids.has(e.to)&&nodes.some(n=>n.rejectedPreview&&(n.id===e.from||n.id===e.to))&&!edges.some(x=>x.from===e.from&&x.to===e.to))edges.push({...e,rejected:true});}
      // 대안 sets from meeting records: members not on the map show as 대안 cards under the same upper node as a member that is,
      // and neighbours in a set are joined by a two-way line (graph.alts, not part of the tree) (2026-11-16).
      const alts=[];for(const set of altSets(opening)){const on=set.members.find(m=>m.nodeId&&ids.has(m.nodeId)),up=on&&edges.find(e=>e.to===on.nodeId&&!e.extra)?.from;
        const members=set.members.map(m=>{if(m.nodeId&&ids.has(m.nodeId))return m.nodeId;if(m.nodeId)return null;const id=`alt:${set.meetingId}:${set.k}:${m.i}`;if(!ids.has(id)){const decision={status:'alternative'};nodes.push({id,kind:'element',role:m.role,label:NODE_TYPES.nodes[m.role]?.label||m.role,content:m.content,rejectedPreview:true,meetingId:set.meetingId,decision,record:{decision,whole:false}});ids.add(id);if(up)edges.push({from:up,to:id,rejected:true});}return id;}).filter(Boolean);
        for(let i=1;i<members.length;i++)alts.push({from:members[i-1],to:members[i],alt:true});}
      graph={...graph,nodes,edges,alts};}
    const plan=adding&&!['pick','retarget'].includes(adding.mode)&&additionPlan(graph,adding);if(!plan)return futureVisible&&projectTab==='ideas'&&!adding&&!memoLinking&&!mapEditing?futureDiscussionGraph(graph,opening,project.projectType):graph;
    // Plans are always worked out on the map as saved (base), never on these previews.
    if(plan.link)return {...graph,base:graph,edges:[...graph.edges,{...plan.link,temporary:true}]};
    // A step that lands on an existing empty slot is written in that slot's own card, where it already sits.
    const at=i=>plan.drafts[i].gapId||`draft:${i}`,ref=id=>id.startsWith('draft:')&&id!=='draft:gap'?at(+id.slice(6)):id;
    const draft=(d,i)=>({id:at(i),kind:'draft',role:d.role,label:roleLabel(d.role),draft:i,prompt:draftPrompt(graph,plan,i),...(d.gapId?{fillsGap:true}:{})});
    const drafts=plan.drafts.map((d,i)=>d.gapId?null:draft(d,i)).filter(Boolean);
    if(plan.gap)drafts.push({id:'draft:gap',kind:'draft',role:plan.gap.role,label:roleLabel(plan.gap.role),gapPreview:true});
    const links=[...plan.drafts.map((d,i)=>[d,at(i)]).filter(([d])=>!d.gapId),...(plan.gap?[[plan.gap,'draft:gap']]:[])].flatMap(([d,id])=>[...d.from.map(from=>({from:ref(from),to:id})),...d.to.map(to=>({from:id,to:ref(to)}))]).concat(plan.links||[]);
    const nodes=graph.nodes.map(n=>{const i=plan.drafts.findIndex(d=>d.gapId===n.id);return i<0?n:{...n,...draft(plan.drafts[i],i)};});
    return {base:graph,nodes:[...nodes,...drafts],edges:[...graph.edges,...links.map(e=>({...e,temporary:true}))]};
  }
  // Connections use compact rows; viewing neighbors does not require editing rights.
  let linksOpen=true;
  function linkSection(graph,node,editable){
    if(node.kind==='memo'&&!node.questionId)return memoConnection(node);
    const links=graph.edges.filter(e=>e.from===node.id||e.to===node.id).map(e=>({e,out:e.from===node.id,other:graph.nodes.find(n=>n.id===(e.from===node.id?e.to:e.from))})).filter(l=>l.other&&l.other.kind!=='memo-add');
    const rows=links.map(({e,out,other})=>{const key=esc(e.from+'>'+e.to);
      return `<li class="link-row"><button type="button" class="linked-node" data-workspace-action="graph-neighbor" data-id="${esc(other.id)}"><small><i class="neighbor-symbol role-${esc(nodeRole(other)||'default')}">${icon(nodeIcon(other))}</i> ${t(other.label||'제안')}</small><span>${esc(nodeTitle((other.originalContent!==undefined?other.content:other.material?.text||other.content)||'')||t('아직 비어 있어요'))}</span></button>${editable&&!e.memo?`<div class="link-tools"><button type="button" data-workspace-action="link-retarget" data-id="${key}" data-tab="${out?'from':'to'}">${icon('swap')} ${t('대상 바꾸기')}</button><button type="button" data-workspace-action="link-remove" data-id="${key}">${icon('close')} ${t('연결 끊기')}</button></div>`:''}</li>`;}).join('');
    return `<section class="node-links${linksOpen?' is-open':''}"><button type="button" class="links-toggle" data-workspace-action="links-toggle" aria-expanded="${linksOpen}"><span>${t('연결')}</span><small>${links.length}</small>${icon('down')}</button>${linksOpen?`${rows?`<ul>${rows}</ul>`:`<p>${t('이어진 노드가 없어요.')}</p>`}${editable?`<button type="button" class="links-add" data-workspace-action="node-add" data-id="${esc(node.id)}">${icon('plus')} ${t('연결 추가')}</button>`:''}`:''}</section>`;
  }
  async function mapLink(input){
    if(busy)return;const version=epoch;busy=true;
    try{const result=await call('map.link',{projectId:project.id,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0,...input});if(version===epoch){opening.map=result.map;endAdding();renderProject();}}
    catch(error){if(version===epoch)message(errorText(error));}finally{busy=false;}
  }
  // An agenda answer shows the map node it will attach to and can be pointed at others (several allowed) before the meeting.
  function preparationLinks(agenda){
    if(!agenda)return null;const graph=sharedGraph(opening,project.projectType),options=linkOptions(graph,agenda.role);
    const info=id=>{const n=graph.nodes.find(n=>n.id===id);return n&&{id,label:t(n.label||'제안'),content:nodeText(n)||t('메모')};};
    return {suggested:suggestedLinks(graph,agenda).map(info).filter(Boolean),options:options.map(n=>info(n.id))};
  }
  // A preview of the answer on the map as if it were adopted: the shared map runs the same rules, and only the answer's nodes and their neighbors are shown, the answer's with a dashed edge (never faded: it must stay readable).
 function mountPreparationPreview(el,input,agenda,{choosing=false,chosen=[]}={}){
    if(!el?.isConnected)return;
    const draft={id:'preview',proposalId:'preview',uid:state.user.uid,roundId:opening.roundId,revision:0,content:input.answer,preparation:input.preparation,...(agenda?{agenda}:{}),decision:{status:'accepted'}};
    const graph=openingGraph({...opening,meeting:null,schema:'purpose-v1',answers:[],sharedMappings:[...(opening.sharedMappings||[]),draft]},project.projectType),mine=id=>id==='purpose:preview'||id.startsWith('purpose:preview:')||id.startsWith('gap:purpose:preview:');
    // While choosing, every node this answer may attach to is shown and can be clicked; the chosen ones are marked.
    const options=choosing&&agenda?linkOptions(graph,agenda.role).filter(n=>!mine(n.id)).map(n=>n.id):[];
    const keep=new Set([...graph.nodes.filter(n=>mine(n.id)).map(n=>n.id),...input.preparation.spans.map(s=>s.referenceId).filter(Boolean),...options]);for(const e of graph.edges)if(!e.memo&&(mine(e.from)||mine(e.to))){keep.add(e.from);keep.add(e.to);}
    const model={nodes:graph.nodes.filter(n=>keep.has(n.id)),edges:graph.edges.filter(e=>keep.has(e.from)&&keep.has(e.to))};
    const card=n=>{const pick=options.includes(n.id);return `<div class="cloud-map-node ${n.kind}${mine(n.id)?' preview-new':''}${pick?' preview-pick':''}${pick&&chosen.includes(n.id)?' is-picked':''}${n.span?' role-'+n.span.label:n.role?' role-'+n.role:''}" data-cloud-node="${esc(n.id)}" ${pick?`data-preview-pick="${esc(n.id)}" role="checkbox" tabindex="0" aria-checked="${chosen.includes(n.id)}"`:''}><span>${icon(pick&&chosen.includes(n.id)?'check':nodeIcon(n))} ${t(n.label||'제안')}</span>${n.temporary?'':`${nodeProse(nodeDescription(n)||'',nodeRole(n),{esc})}${renderNodeAssets(n,{t,esc,icon,compact:true})}`}</div>`;};
    el.innerHTML=`${model.nodes.some(n=>!mine(n.id))?`<p class="preview-key">${t('점선 노드가 이번에 준비한 내용이에요. 회의에서 채택하면 이렇게 이어져요.')}</p>`:''}<div class="cloud-map preview-map" data-preview-map data-wrap-map tabindex="0" aria-label="${t('맵 미리보기')}"><div class="cloud-map-surface" data-cloud-surface><div class="cloud-map-stage" data-cloud-stage><svg aria-hidden="true"><defs><marker id="cloud-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker></defs><g></g></svg>${model.nodes.map(card).join('')}</div></div></div>`;
    mountOpeningGraph(el.querySelector('[data-preview-map]'),model,{},{});
  }
  // The project-schema layout (PR #120, #121) is merged but off: ?map=schema turns it on until the team decides (D309).
  // Tried as the default on 2026-11-21 and kept off: its boxes drop the arrows and set 관련 자료 and a problem's 확인 방법 apart
  // in '그 밖' boxes, while the arrow tree shows each one joined to what it is about.
  const schemaMap=params.get('map')==='schema',judgeMap=schemaMap;
  // The idea tab's map with an empty card for each slot nothing fills (project-schema.mjs); the wrap-up preview shows only what is there.
  // Alternatives a meeting record kept among nodes now on the map always reach the schema, whether or not 제외와 대안 보기 is on.
  function schemaGraph(){const g=ideasGraph();if(projectTab!=='ideas'||meetingConfirming)return g;const ids=new Set(g.nodes.map(n=>n.id)),alts=[...(g.alts||[])];
    for(const m of opening?.history||[])for(const set of m.nodified?.alternatives||[]){const on=set.nodes.map(x=>x.id).filter(id=>id&&ids.has(id));for(let i=1;i<on.length;i++)alts.push({from:on[i-1],to:on[i],alt:true});}
    // The system's +/− (relations.judge, D261) for the cards as they are now.
    const mine=judged.project===project.id?judged.relations.filter(r=>ids.has(r.a)&&ids.has(r.b)):[];
    return withSlots({...g,alts:[...alts,...mine.filter(r=>r.rel==='-').map(r=>({from:r.a,to:r.b,alt:true,system:true}))],pluses:mine.filter(r=>r.rel==='+').map(r=>({from:r.a,to:r.b}))});}
  // Asks the server to judge +/−/0 when the idea tab shows cards it has not judged in their present wording.
  let judged={project:null,key:'',relations:[]};
  function judgeRelations(){
    const g=ideasGraph(),id=project.id,key=id+'|'+g.nodes.filter(n=>!n.temporary&&typeof n.content==='string').map(n=>n.id+'='+n.content).join('\n');
    if(judged.key===key||judged.pending===key)return;judged.pending=key;
    call('relations.judge',{projectId:id}).then(r=>{if(project?.id!==id)return;judged={project:id,key,relations:r.relations||[]};renderProject();}).catch(err=>{console.warn('relations',err?.message);if(project?.id===id)judged={project:id,key,relations:judged.project===id?judged.relations:[]};});
  }
  // Where an empty slot is filled from: its own 해결법 first, then a node of that 해결법 the slot follows (append) or leads to
  // (prepend). A slot outside any 해결법 (해결할 문제, 누구, 해결법) looks at the whole map, latest 해결법 first.
  function slotAnchor(graph,role,anchor=null){
    const own=anchor&&owners(graph),nodes=graph.nodes.filter(n=>addable(n)&&(!anchor||own.get(n.id)===anchor)),list=[...nodes.filter(n=>nodeRole(n)==='solution').reverse(),...nodes.filter(n=>nodeRole(n)!=='solution')];
    for(const n of list){if(nextRoles(nodeRole(n)).includes(role))return {from:n.id,mode:'append'};if(previousRoles(nodeRole(n)).includes(role))return {from:n.id,mode:'prepend'};}
    return null;
  }
  function endAdding(){adding=null;memoLinking=null;addMenu=false;for(const id of Object.keys(graphPositions))if(id.startsWith('draft:'))delete graphPositions[id];}
  function addPanel(graph){
    const from=graph.nodes.find(n=>n.id===adding.from);if(!from){endAdding();return '';}
    const text=from.content.replace(/\s+/g,' '),head=`<h3>${t('노드 추가')}</h3><p class="add-source"><span>${t(from.label||'제안')}</span>${esc(text.length>60?text.slice(0,60)+'…':text)}</p>`;
    if(adding.mode==='retarget'){
      const [a,b]=[adding.edge.from,adding.edge.to].map(id=>graph.nodes.find(n=>n.id===id)),any=graph.nodes.some(n=>retargetable(graph,adding.edge,adding.keep,n.id)),line=n=>esc(t(n?.label||'제안'));
      return `<aside class="cloud-map-inspector add-panel"><h3>${t('연결 대상 바꾸기')}</h3><p class="add-source"><span>${t('지금 연결')}</span>${line(a)} → ${line(b)}</p><p>${t(any?'맵에서 새로 이을 노드를 고르세요. 노드는 지우지 않아요.':'바꿀 수 있는 노드가 없어요.')}</p><footer class="add-actions"><button type="button" data-workspace-action="node-add-cancel">${t('취소')}</button></footer></aside>`;
    }
    if(adding.mode==='pick'){
      const targets=graph.nodes.some(n=>linkPlan(graph,from.id,n.id)),next=nextRoles(nodeRole(from)),previous=previousRoles(nodeRole(from)).filter(role=>role!=='importance');
      return `<aside class="cloud-map-inspector add-panel">${head}<section><h4>${t('다른 노드와 잇기')}</h4><p>${t(targets?'맵에서 이을 노드를 고르세요. 바로 이어지면 연결하고, 사이에 들어갈 노드가 필요하면 그 자리에서 적어요.':'이을 수 있는 노드가 없어요.')}</p></section>${next.length?`<section><h4>${t('다음 노드만 붙이기')}</h4>${next.map(role=>`<button type="button" data-workspace-action="node-add-append" data-role="${role}">${icon('plus')} ${t(roleLabel(role))}</button>`).join('')}<p>${t('붙인 노드 다음 칸은 비워 두고, 채우는 회의를 추천해요.')}</p></section>`:''}${previous.length?`<section><h4>${t('이 노드를 가리키는 노드')}</h4>${previous.map(role=>`<button type="button" data-workspace-action="node-add-prepend" data-role="${role}">${icon('plus')} ${t(roleLabel(role))}</button>`).join('')}</section>`:''}<footer class="add-actions"><button type="button" data-workspace-action="node-add-cancel">${t('취소')}</button></footer></aside>`;
    }
    // A plan that no longer holds (the map changed) still leaves a way out instead of an empty panel that keeps intercepting clicks.
    const plan=additionPlan(graph,adding);if(!plan)return `<aside class="cloud-map-inspector add-panel">${head}<p>${t('이을 수 있는 노드가 없어요.')}</p><footer class="add-actions"><button type="button" data-workspace-action="node-add-cancel">${t('취소')}</button></footer></aside>`;adding.count=plan.drafts.length;
    const ready=plan.drafts.every((d,i)=>adding.texts[i]?.trim());
    return `<aside class="cloud-map-inspector add-panel">${head}<p>${t(adding.mode==='link'?'맵의 반투명 노드에 사이에 들어갈 내용을 적어 주세요.':adding.mode==='sibling'?'같은 연결로 하나 더 만들어요. 반투명 노드에 내용을 적어 주세요.':'반투명 노드에 내용을 적어 주세요.')}</p><footer class="add-actions"><button type="button" data-workspace-action="node-add-cancel">${t('취소')}</button><button type="button" class="primary" data-workspace-action="node-add-save" ${ready?'':'disabled'}>${t('추가하기')}</button></footer></aside>`;
  }
  // The idea map written out as Markdown (read only), for reading the team's state or pasting it into a prompt.
  function mapDocument(){
    const shared=!!(opening?.sharedMappings?.length||Object.keys(opening?.map?.memos||{}).length||Object.keys(opening?.map?.nodes||{}).length||Object.values(opening?.map?.questions||{}).some(q=>q.status==='open')),graph=sharedGraph(opening,project.projectType),relations=shared?agendaCards(opening,project.projectType).filter(c=>c.reviewId):[];
    return mapMarkdown(graph,{title:project.name,rebuttalsOf:id=>shared?openRebuttals(opening?.map?.rebuttals,id):[],checksOf:id=>shared?openChecks(opening?.map?.checks,id):[],relationsOf:id=>relations.filter(c=>c.targetId===id),mergesOf:id=>shared?(opening?.map?.implemented?.[id]||[]).filter(m=>m.merged&&m.url):[],statusOf:n=>isReviewable(n)?JUDGMENT_STATUS[judgmentStatus(n,opening?.map?.judgments?.[n.id])]:null,t});
  }
  // Removing asks once (map-remove, map-remove-confirm): the node leaves the map and stays in the change log.
  function removeDialog(n){
    return n&&mapRemoving===n.id?`<dialog class="remove-dialog" data-remove-dialog data-cancel="map-remove-cancel" aria-labelledby="remove-dialog-title"><h3 id="remove-dialog-title">${t(n.kind==='memo'?'이 메모를 지울까요?':'이 노드를 지울까요?')}</h3>${nodeCard(n,{t,esc,icon})}<footer><button autofocus data-workspace-action="map-remove-cancel">${t('취소')}</button><button class="danger" data-workspace-action="map-remove-confirm" data-id="${esc(n.id)}">${t('지우기')}</button></footer></dialog>`:'';
  }
  function renderIdeas(){
    if(projectTab==='ideas'&&mapView!=='nodes'&&!meetingConfirming&&!mapPreview){
      // Markdown 보기는 숨긴다 (2026-11-28, user: "markdown은 그냥 안 보여주는 게 나을 듯"); map-markdown.mjs는 남긴다.
      if(mapView==='markdown')mapView='validity';
      const items=[['validity','checklist','프로젝트'],['implementation','branch','구현']].map(([id,symbol,label])=>({id,symbol,title:t(label)}));
      const tabs=workspaceTabs(items,mapView,{label:t('아이디어 보기'),esc,icon,attribute:'data-idea-tab',panel:'idea-panel'});
      const ui={t,esc,icon,markdown:renderMarkdown,nodeText:n=>state.user&&!n.temporary&&!n.removed?`<textarea data-inline-judgment="${esc(n.id)}" maxlength="4000" aria-label="${t('결정 내용')}" hidden>${esc(mapDrafts[n.id]??n.content??'')}</textarea>`:`<article class="markdown-body">${renderMarkdown(n.content||'')}</article>`,kindFilter:validityKind,canReview:()=>!!state.user,memberName:uid=>members.find(m=>m.uid===uid)?.name,personMark:judgmentAuthor,
        nodeButton:(n,label)=>`<button type="button" class="idea-node-link" data-workspace-action="${n.rejectedPreview?'rejected-node':'node-locate'}" data-id="${esc(n.id)}">${esc(label)}</button>`,
        // 코드는 내 AI 세션에서 (workButton 위): a fix sent before stays visible until it ends or is cleared.
        fix:target=>aiJob('fix',target,{})};
      const markdown=()=>`<section class="idea-markdown idea-panel"><div class="map-markdown-actions"><button type="button" data-workspace-action="map-markdown-copy"><span data-copy-icon>${icon('copy')}</span>${t('복사')}</button><button type="button" class="notion-action" data-workspace-action="map-markdown-notion">${icon('notion')} ${t('노션으로 보내기')}</button></div><article class="markdown-preview">${renderMarkdown(mapDocument())}</article></section>`;
      const body=mapView==='validity'?renderValidityTable(ideasGraph(false),opening||{},validityFilter,ui):mapView==='implementation'?renderImplementationTree(sharedGraph(opening,project.projectType),opening||{},ui,validityFilter):markdown();
      const removing=mapRemoving?sharedGraph(opening,project.projectType).nodes.find(n=>n.id===mapRemoving):null;
      return `<div class="idea-context"><div class="idea-context-toolbar">${tabs}${state.user?`<button type="button" class="primary" data-workspace-action="judgment-add">${icon('plus')} ${t('결정 추가')}</button>`:''}</div><div id="idea-panel" role="tabpanel" aria-labelledby="idea-panel-${mapView}">${body}</div>${removeDialog(removing)}</div>`;
    }
        // Judgments checked as 다시 이야기할 것 in the wrap-up show the 후속 논의 badge on the map preview before the meeting ends.
    const followSoon=new Set(meetingConfirming?(nodifyPicks(nodifyScope())?.followUps||[]).map(id=>'nodify:'+id):[]);
    const shared=!!(opening?.sharedMappings?.length||Object.keys(opening?.map?.memos||{}).length||Object.keys(opening?.map?.nodes||{}).length||Object.values(opening?.map?.questions||{}).some(q=>q.status==='open'))&&!mapPreview,drawn=schemaMap?schemaGraph():ideasGraph(),graph=originalsVisible?{...drawn,nodes:drawn.nodes.map(n=>n.original?{...n,summary:n.content,content:n.original}:n)}:drawn,selected=graph.nodes.find(n=>n.id===graphSelection),owner=!!state.user&&!meetingConfirming;
    const addMemo=owner?`<button type="button" class="map-add-memo" data-workspace-action="map-memo-add">${icon('plus')} ${t('메모 추가')}</button>`:'';
    if(!graph.nodes.some(n=>n.kind!=='question'&&!n.temporary))return `<section class="project-empty-view cloud-ideas-empty"><div class="project-empty-content">${icon('map')}<h3>${t(shared?'이번 회의에서 채택하거나 보류한 방향이 없어요.':'아직 아이디어 맵에 반영된 내용이 없어요.')}</h3>${meetingConfirming?'':`<p>${t('회의에서 주제를 정하면 정한 것이 여기 쌓여요.')}</p><div class="empty-map-actions"><button class="primary" data-workspace-action="project-tab" data-tab="sessions">${t('논의에서 시작하기')} ${icon('next')}</button>${addMemo}${(opening?.history||[]).length?`<button type="button" class="text" data-workspace-action="rejected-toggle">${t('제외와 대안 보기')}</button>`:''}</div>`}</div></section>`;
    // Relations between past decisions that need another look (D214), computed once per map render.
    const relationCards=shared?agendaCards(opening,project.projectType).filter(c=>c.reviewId):[],relationsOf=id=>relationCards.filter(c=>c.targetId===id);
    const plain=graph.base||graph,pickable=memoLinking?new Set(memoParents(plain,memoLinking).map(n=>n.id)):adding?.mode==='retarget'?new Set(plain.nodes.filter(n=>retargetable(plain,adding.edge,adding.keep,n.id)).map(n=>n.id)):adding?.mode==='pick'||adding?.mode==='link'?new Set(plain.nodes.filter(n=>linkPlan(plain,adding.from,n.id)).map(n=>n.id)):null;
    const cards=graph.nodes.map(n=>{
      if(n.rejectedPreview)return `<button type="button" class="cloud-map-node rejected-preview role-${esc(n.role||'')}" data-cloud-node="${esc(n.id)}" data-workspace-action="rejected-node" data-id="${esc(n.id)}" aria-pressed="${n.id===graphSelection}"><span>${icon(nodeIcon(n))} ${t(n.label||'제안')} / ${t('제외')}</span><strong>${esc(nodeDescription(n))}</strong></button>`;
      if(n.kind==='future-discussion'){const card=n.futureAgenda,look=DISCUSSION_LOOKS[discussionLook(card)];return `<button type="button" class="cloud-map-node future-discussion discussion-look-${discussionLook(card)}" data-cloud-node="${esc(n.id)}" data-workspace-action="future-node" data-id="${esc(n.id)}" aria-pressed="${n.id===graphSelection}"><span>${icon(look.icon)} ${t('향후 논의')}</span><strong>${esc(t(n.label))}</strong><p>${esc(t(card.question,card.questionValues||{}))}</p></button>`;}
      if(n.kind==='draft')return `<div class="cloud-map-node draft role-${esc(n.role)}${n.gapPreview?' gap-preview':''}" data-cloud-node="${esc(n.id)}"><span>${icon(n.gapPreview?'info':n.role==='solution'?'solution':'problem')} ${t(n.label)}</span>${n.gapPreview?`<small>${t('비워 두면 다음 회의 안건으로 추천돼요.')}</small>`:`<p class="draft-prompt">${esc(t(n.prompt.text,n.prompt.values))}</p><textarea class="draft-input" data-add-draft="${n.draft}" rows="2" maxlength="4000" aria-label="${t('{label} 내용',{label:t(n.label)})}" ${n.prompt.hint?`placeholder="${esc(t(n.prompt.hint))}"`:''}>${esc(adding.texts[n.draft]||'')}</textarea>`}</div>`;
      const edit=owner&&mapEditing===n.id,tag=edit?'div':'button',pick=memoLinking?n.id===memoLinking?' add-source':pickable.has(n.id)?' add-target':' add-dimmed':!adding?'':n.id===adding.from||n.id===adding.target?' add-source':pickable?.has(n.id)?' add-target':['pick','retarget'].includes(adding.mode)?' add-dimmed':'';
      return `<${tag} class="cloud-map-node ${n.kind}${n.personal?' is-person':''}${pick}${String(n.id).includes('nodify')?' preview-new':''}${n.decision?' meeting-'+n.decision.status:''}${n.span?' role-'+n.span.label:n.role?' role-'+n.role:''}" data-cloud-node="${esc(n.id)}" ${edit?'':`data-workspace-action="${memoLinking?'memo-link-target':'graph-node'}" data-id="${esc(n.id)}"`} aria-pressed="${n.id===graphSelection}"><span>${n.kind==='memo'?'':icon(nodeIcon(n))} ${t(n.label||(n.kind==='question'?'함께 생각할 질문':'제안'))}${n.plan?`<b class="node-plan">${icon('calendar')}${t('계획')}</b>`:''}${n.personal?judgmentAuthor(n):''}${shared&&rebutsOf(n.id).length?`<b class="node-rebuttal">${icon('warning')}${t('재논의')} ${rebutsOf(n.id).length}</b>`:''}${shared&&followUpsOf(n.id).length||followSoon.has(n.id)?`<b class="node-followup">${icon('history')}${t('후속 논의')}</b>`:''}${shared&&relationsOf(n.id).length?`<b class="node-relation" title="${esc(t('다시 볼 관계가 있어요'))}">${icon('branch')}${t('다시 보기')}</b>`:''}${shared&&openChecks(opening?.map?.checks,n.id).length?`<b class="node-check" title="${esc(openChecks(opening.map.checks,n.id).map(c=>c.question).join('\n'))}">${icon('question')}${t('확인 중')}</b>`:''}</span>${edit?`<textarea class="meeting-inline-editor" data-map-editor="${esc(n.id)}" aria-label="${t(n.kind==='memo'?'메모 내용':'노드 내용')}" rows="1" maxlength="${n.kind==='memo'?2000:4000}">${esc(mapDrafts[n.id]??nodeDescription(n))}</textarea>`:n.temporary?'':`${nodeProse(n.kind==='question'?translateQuestion(n.content,t):nodeDescription(n)||(n.kind==='memo'?t('메모를 적어 주세요.'):''),nodeRole(n),{esc,attribute:owner&&shared&&!n.questionId?'data-map-text':'',editable:owner&&shared&&!n.questionId})}${renderNodeAssets(n,{t,esc,icon,compact:true})}`}</${tag}>`;
    }).join('');
    let inspector='';
    if(selected?.rejectedPreview)inspector=`<aside class="cloud-map-inspector node-inspector"><header><h3>${t(selected.label||'제안')}</h3></header><section class="inspector-section"><p class="rebut-hint">${t(selected.decision?.status==='alternative'?'회의에서 대안으로 남긴 카드예요.':'회의에서 제외한 내용이에요.')}</p><p class="history-content">${esc(nodeDescription(selected))}</p></section><section class="inspector-section"><button type="button" class="node-record-link" data-workspace-action="node-record" data-id="${esc(selected.meetingId)}" data-node-id="${esc(selected.id)}">${icon('history')} ${t('회의 기록 보기')} ${icon('next')}</button></section></aside>`;
    else if(adding&&owner&&shared)inspector=addPanel(graph.base||graph);
    else if(selected?.slot){const at=owner&&shared&&slotAnchor(graph.base||graph,selected.role,selected.anchor);
      inspector=`<aside class="cloud-map-inspector node-inspector"><header><h3><i class="neighbor-symbol role-${esc(selected.role)}"></i>${t(selected.label)}</h3></header><section class="inspector-section inspector-gap"><p class="cloud-gap-status">${icon('info')} ${t('아직 비어 있어요')}</p>${selected.question?`<p>${esc(t(selected.question))}</p>`:''}${at?`<button type="button" class="gap-fill" data-workspace-action="slot-fill" data-role="${esc(selected.role)}" data-anchor="${esc(selected.anchor||'')}">${icon('edit')} ${t('이 칸 채우기')}</button>`:owner&&shared?`<p class="muted">${t('이 칸이 이어질 노드를 먼저 채워 주세요.')}</p>`:''}</section></aside>`;}
    else if(selected?.kind==='future-discussion'){
      const card=selected.futureAgenda,queued=opening.plan?.choices?.[card.id]==='queued',look=DISCUSSION_LOOKS[discussionLook(card)];
      inspector=`<aside class="cloud-map-inspector future-inspector discussion-look-${discussionLook(card)}"><header><span class="agenda-glyph">${icon(look.icon)}</span><h3>${esc(t(card.title))}</h3></header><div class="future-details">${agendaDetails(card,opening,{t,esc,icon})}</div><footer>${card.action==='outline'?`<button class="primary" data-workspace-action="agenda-outline">${t('슬라이드에서 구성하기')} ${icon('next')}</button>`:!!state.user?`<button class="primary" data-workspace-action="agenda-queue" data-id="${esc(card.id)}" ${queued?'disabled':''}>${icon(queued?'check':'plus')} ${t(queued?'준비 목록에 추가됨':'준비 목록에 추가')}</button>`:''}</footer></aside>`;
    }
    else if(selected){
      const row=(symbol,label,value)=>`<div><dt>${icon(symbol)} ${t(label)}</dt><dd>${value}</dd></div>`,verdict=selected.decision?.status,card=selected.temporary?agendaCards(opening,project.projectType).find(c=>c.targetId===selected.id&&c.fills):null,queued=card&&opening.plan?.choices[card.id]==='queued';
      // An empty slot can be written into right here, or handed to a later meeting as an agenda.
      // An empty slot is mainly handed to the next meeting; writing into it directly is the quieter option.
      const detail=selected.temporary?`<p class="cloud-gap-status">${icon('info')} ${t('아직 비어 있어요')}</p><p>${esc(t(selected.question))}</p>${shared&&!!state.user&&card?`<button type="button" class="primary" data-workspace-action="agenda-queue" data-id="${esc(card.id)}" ${queued?'disabled':''}>${icon(queued?'check':'plus')} ${t(queued?'준비 목록에 추가됨':'다음 회의 안건에 넣기')}</button>`:''}${owner&&shared?`<button type="button" class="gap-fill" data-workspace-action="map-fill" data-id="${esc(selected.id)}">${icon('edit')} ${t('이 칸 채우기')}</button>`:''}${!shared&&selected.ownerUid===state.user.uid?`<button class="primary" data-workspace-action="graph-fill-gap" data-id="${esc(selected.id)}">${t('답변 보완하기')} ${icon('next')}</button>`:''}`:renderNodeContent(selected,{t,esc,icon,editable:owner&&shared&&!!selected.material,editableEvidence:owner&&shared});
      const judgment=isReviewable(selected)?`<section class="inspector-section"><h4>${t(isValidityJudgment(selected)?'타당성 결정':'구현 결정')}</h4><p>${t(JUDGMENT_STATUS[judgmentStatus(selected,opening.map?.judgments?.[selected.id])])}</p></section>`:'';
      const recorded=(opening.history||[]).some(m=>m.id===selected.meetingId),recordLink=selected.meetingId?`<button type="button" class="node-record-link" data-workspace-action="node-record" data-id="${esc(selected.meetingId)}" data-node-id="${esc(selected.id)}" ${recorded?'':`disabled title="${t('회의를 마치면 기록을 볼 수 있어요.')}"`}>${icon('history')} ${t(recorded?'회의 기록 보기':'진행 중 회의')} ${icon('next')}</button>`:'';
      // 원문 보기 (2026-11-18): a node added from a meeting record opens that record on the 기록 tab at the place it came from.
      const sourceMeeting=selected.source?.nodifyRun&&(opening.history||[]).find(m=>m.nodified?.runId===selected.source.nodifyRun),sourceLink=sourceMeeting?`<button type="button" class="node-record-link" data-workspace-action="node-source" data-id="${esc(selected.id)}">${icon('file')} ${t('회의록 원문 보기')} ${icon('next')}</button>`:'';
      const source=selected.uid||recordLink||sourceLink?`<section class="inspector-section inspector-source"><h4>${t('출처')}</h4>${selected.uid?`<dl class="inspector-facts">${row('subject','작성자',esc(members.find(m=>m.uid===selected.uid)?.name||t('팀원')))}${selected.personal?row('check','동의',esc(t('{name}만 동의했어요. 팀은 아직 동의하지 않았어요.',{name:members.find(m=>m.uid===selected.uid)?.name||t('팀원')}))):''}</dl>`:''}${selected.source?.reason?.text?`<div class="outcome-reason"><h4>${t('회의에서 남긴 이유')}</h4><article class="markdown-body" data-content-text>${renderMarkdown(selected.source.reason.text)}</article>${selected.source.reason.source?`<small>${t('선택 당시 내용')}</small>`:''}</div>`:''}${recordLink}${sourceLink}</section>`:'';
      const removal=owner&&shared&&!selected.questionId&&!selected.temporary&&selected.kind!=='question'?`<button class="node-remove" data-workspace-action="map-remove" data-id="${esc(selected.id)}">${icon('trash')} ${t(selected.kind==='memo'?'메모 지우기':'노드 지우기')}</button>${removeDialog(selected)}`:'';
      const addition=owner&&shared&&addable(selected)?`<div class="node-add-split"><button type="button" class="node-add" data-workspace-action="node-add" data-id="${esc(selected.id)}">${icon('plus')} ${t('노드 추가')}</button><button type="button" class="node-add-more" data-workspace-action="node-add-menu" aria-label="${t('다른 추가 방법')}" aria-haspopup="menu" aria-expanded="${addMenu}">${icon('up')}</button>${addMenu?`<div class="node-add-menu" role="menu"><button type="button" role="menuitem" data-workspace-action="node-add-sibling" data-id="${esc(selected.id)}">${icon('plus')} ${t('같은 연결로 {label} 하나 더',{label:t(selected.label||'제안')})}</button></div>`:''}</div>`:'';
      const links=linkSection(graph.base||graph,selected,!!addition);
      const actions=addition+(owner&&shared&&!selected.questionId?`<button type="button" data-workspace-action="map-memo-add" data-id="${esc(selected.id)}">${icon('plus')} ${t('메모 붙이기')}</button>`:'')+removal;
      const followups=shared&&!!state.user&&!selected.temporary?agendaCards(opening,project.projectType).filter(c=>c.targetId===selected.id&&(c.id.startsWith('verify:')||c.main)):[];
      const discussion=selected.kind==='memo'&&owner&&shared?`<section class="inspector-section inspector-discussion"><h4>${t('이어서 논의')}</h4>${memoActions(selected)}</section>`:followups.length?`<section class="inspector-section inspector-discussion"><h4>${t('이어서 논의')}</h4>${followups.map(c=>`<button type="button" class="text" data-workspace-action="${isSolutionTopology(c.topology)?'discussion-open':'agenda-queue'}" data-target-id="${esc(c.targetId||'')}" data-id="${esc(c.id)}" ${opening.plan?.choices?.[c.id]==='queued'?'disabled':''}>${icon('plus')} ${t(c.main?'구체화하기':c.title)}</button>`).join('')}${nodeRole(selected)==='solution'&&graph.edges.some(e=>e.from===selected.id&&graph.nodes.find(n=>n.id===e.to)?.role==='technology')?`<button type="button" class="text" data-workspace-action="questions-recommend" data-id="${esc(selected.id)}">${icon('session')} ${t('다음 질문 찾기')}</button>`:''}</section>`:'';
      // Each NODE_TYPES node file lists its panel sections (only 자료 shows attachments; an empty slot has its own); a section with nothing to show is left out.
      // Nodes NODE_TYPES does not declare (memos, older records) show every section.
      // 반박: the questions members raised against this node, each in the topics to prepare; more can be added, and the author or
      // owner can edit or withdraw one until its meeting starts.
      const rebuttals=shared&&!selected.temporary?rebutsOf(selected.id):[],followUps=shared&&!selected.temporary?followUpsOf(selected.id):[],canRebut=owner&&shared&&!selected.temporary&&!['memo','question','memo-add'].includes(selected.kind);
      const rebutEditor=r=>`<div class="rebuttal-editor"><textarea data-rebuttal-question rows="2" maxlength="500" placeholder="${t('이 내용의 어떤 점이 의심스러운지 질문으로 적어 주세요.')}" aria-label="${t('재논의 질문')}">${esc(r?.question||'')}</textarea><div class="rebuttal-actions"><button type="button" class="text" data-workspace-action="rebuttal-cancel">${t('취소')}</button><button type="button" class="primary" data-workspace-action="rebuttal-save" data-node="${esc(selected.id)}" data-id="${esc(r?.id||'')}">${t(r?'저장':'논의 주제로 올리기')}</button></div></div>`;
      const rebutItem=r=>{const started=opening.plan?.choices?.[`rebut:${r.id}`]==='started',mine=r.by===state.user.uid||project.ownerId===state.user.uid;return rebutting?.id===r.id?rebutEditor(r):`<li class="rebuttal-item"><span class="rebuttal-status${started?' is-started':''}" aria-hidden="true"></span><div><p>${esc(r.question)}</p><small class="rebuttal-state">${t(started?'회의에서 다루는 중':'논의 주제에 담김')}</small></div>${mine&&!started?`<span class="rebuttal-tools"><button type="button" class="icon-button" data-workspace-action="rebuttal-edit" data-node="${esc(selected.id)}" data-id="${esc(r.id)}" aria-label="${t('재논의 수정')}" title="${t('재논의 수정')}">${icon('edit')}</button><button type="button" class="icon-button" data-workspace-action="rebuttal-withdraw" data-id="${esc(r.id)}" aria-label="${t('재논의 취소')}" title="${t('재논의 취소')}">${icon('trash')}</button></span>`:''}</li>`;};
      const rebutSection=!rebuttals.length&&!canRebut?'':`<section class="inspector-section inspector-rebuttals${rebuttals.length?' has-rebuttals':''}"><header><h4 title="${t('회의에서 고친 안을 채택하면 노드 글이 바뀌어요.')}">${icon('warning')} ${t('재논의')}${rebuttals.length?` <span>${rebuttals.length}</span>`:''}</h4>${canRebut&&!(rebutting?.nodeId===selected.id&&!rebutting.id)?`<button type="button" class="text" data-workspace-action="rebuttal-start" data-id="${esc(selected.id)}">${icon('plus')} ${t(rebuttals.length?'재논의 추가':'재논의 올리기')}</button>`:''}</header>${!rebuttals.length&&rebuttalIds(selected).length&&!rebutting?`<p class="rebut-hint">${t('반박이나 한계 자료가 붙어 있어요.')}</p>`:''}${rebuttals.length?`<ul class="rebuttal-list">${rebuttals.map(rebutItem).join('')}</ul>`:''}${rebutting?.nodeId===selected.id&&!rebutting.id?rebutEditor(null):''}</section>`;
      // 후속 논의: what a meeting left for later on this node (다음에 정하기, 다시 이야기할 것); it closes when a meeting decides it.
      const followSection=followUps.length?`<section class="inspector-section inspector-followups"><h4>${icon('history')} ${t('후속 논의')}</h4><ul class="rebuttal-list">${followUps.map(r=>{const started=opening.plan?.choices?.[`rebut:${r.id}`]==='started';return `<li class="rebuttal-item"><span class="rebuttal-status${started?' is-started':''}" aria-hidden="true"></span><div><p>${esc(t(r.question))}</p><small class="rebuttal-state">${t(started?'회의에서 다루는 중':'논의 주제에 담김')}</small></div></li>`;}).join('')}</ul></section>`:'';
      // 관계 검토 (D214): why this node's relation needs another look, and (for the owner) a way to queue it as a topic.
      const relations=shared?relationsOf(selected.id):[],ownerHere=!!state.user;
      // What the relation is, said from this node: the node above it (to open) and one question; the system note marks a Jev reading.
      const relationText=r=>{const v=r.reviewValues||{},upper=r.upperId&&(graph.base||graph).nodes.find(n=>n.id===r.upperId),here=t(selected.label||'제안');
        const lead=upper?`<button type="button" class="relation-upper" data-workspace-action="graph-neighbor" data-id="${esc(upper.id)}">${nodeReference(upper)}</button>`:'';
        const ask=r.reviewKind==='changed'?t('이 노드가 기대는 위 노드가 {date}에 바뀌었어요. 그 전에 정한 이 {label}이(가) 바뀐 내용에도 맞나요?',{date:v.changed,label:here}):r.reviewKind==='parallel'?t('이 문제에 해결법이 {n}개 있어요. 서로 대신하는 안이라면 하나를 고르거나 함께 두는 이유를 정해요.',{n:v.n}):t('이어져 있던 노드가 빠져 혼자 남았어요. 어디에 이을지, 그대로 둘지 정해요.');
        return `${lead}<p>${esc(ask)}</p>${['changed','parallel'].includes(r.reviewKind)?`<small class="relation-note">${t('시스템이 두 글을 읽고 다시 확인할 내용으로 골랐어요.')}</small>`:''}`;};
      const relationSection=relations.length?`<section class="inspector-section inspector-relations"><h4>${icon('branch')} ${t('다시 볼 관계')}</h4><ul class="relation-list">${relations.map(r=>{const choice=opening?.plan?.choices?.[r.id],on=choice==='queued'||choice==='started';return `<li>${relationText(r)}${on?`<small>${t(choice==='started'?'회의에서 다루는 중':'논의 주제에 담김')}</small>`:ownerHere?`<button type="button" class="text" data-workspace-action="agenda-queue" data-id="${esc(r.id)}">${icon('plus')} ${t('논의 주제로 담기')}</button>`:''}</li>`;}).join('')}</ul></section>`:'';
      const checks=shared?openChecks(opening?.map?.checks,selected.id):[],checkSection=checks.length?`<section class="inspector-section inspector-checks"><h4>${icon('question')} ${t('확인 중')}</h4><ul>${checks.map(c=>`<li>${esc(c.question)}</li>`).join('')}</ul><p class="rebut-hint">${t('검증 주제에서 확인 방법과 기준을 채택하면 사라져요.')}</p></section>`:'';
      const originalSection=selected.original?`<section class="inspector-section node-original"><h4>${t('작성한 원문')}</h4>${owner&&shared&&originalEditing===selected.id?`<textarea data-original-text rows="4" maxlength="4000" aria-label="${t('작성한 원문')}">${esc(selected.original)}</textarea><div class="node-original-actions"><button type="button" class="text" data-workspace-action="original-cancel">${t('취소')}</button><button type="button" class="primary" data-workspace-action="original-save" data-id="${esc(selected.id)}">${t('저장')}</button></div>`:`<p class="history-content" data-content-text>${esc(selected.original)}</p>${owner&&shared?`<button type="button" class="text" data-workspace-action="original-edit" data-id="${esc(selected.id)}">${icon('edit')} ${t('원문 고치기')}</button>`:''}`}</section>`:'';
      // Links the tree does not draw (asTree): the node's other upper or lower nodes, listed so nothing is lost from view.
      const alsoIds=[...new Set(graph.edges.filter(e=>e.extra&&(e.to===selected.id||e.from===selected.id)).map(e=>e.to===selected.id?e.from:e.to))],alsoNodes=alsoIds.map(id=>graph.nodes.find(n=>n.id===id)).filter(Boolean);
      const alsoSection=alsoNodes.length?`<section class="inspector-section inspector-also"><h4>${t('함께 이어진 노드')}</h4><ul>${alsoNodes.map(n=>`<li><button type="button" class="text" data-workspace-action="node-locate" data-id="${esc(n.id)}">${esc(t(n.label||''))}: ${esc(nodeTitle(n.content||''))}</button></li>`).join('')}</ul></section>`:'';
      // 대안 (map.alternative): the set this node belongs to, each member taken or left out, and changeable (2026-11-18, user:
      // "그냥 맵에서도 고를 수 있게"). 계획 is gone from the map (2026-11-18, user: "계획 없애"); stored plan flags stay.
      const solutions=(graph.base||graph).nodes.filter(n=>!n.temporary&&nodeRole(n)==='solution'&&n.kind!=='memo'),choiceOf=id=>opening?.map?.alternatives?.solutions?.[id]?.status||'adopt';
      const solutionSet=shared&&!meetingConfirming&&nodeRole(selected)==='solution'&&solutions.length>1&&{meetingId:'solutions',k:0,topic:t('어떤 해결법으로 갈까요? 여러 개를 함께 가져갈 수도 있어요.'),members:solutions.map(n=>({i:n.id,content:n.content||'',status:choiceOf(n.id),nodeId:n.id}))};
      const altSet=solutionSet||shared&&!meetingConfirming&&altSets(opening).find(st=>st.members.some(m=>m.nodeId===selected.id||`alt:${st.meetingId}:${st.k}:${m.i}`===selected.id));
      const planSection=altSet?`<section class="inspector-section inspector-alternatives"><h4>${icon('branch')} ${t('대안')}</h4>${altSet.topic?`<p>${esc(altSet.topic)}</p>`:''}<ul>${altSet.members.map(m=>`<li class="${m.status==='adopt'?'is-adopted':'is-excluded'}"><span>${icon(m.status==='adopt'?'check':'close')}${esc(nodeTitle(m.content)||t('비어 있음'))}</span><button type="button" data-workspace-action="alternative-choose" data-id="${esc(`${altSet.meetingId}|${altSet.k}|${m.i}|${m.status==='adopt'?'exclude':'adopt'}`)}">${t(m.status==='adopt'?'제외':'채택')}</button></li>`).join('')}</ul></section>`:'';
      // AI 작업 (D275): the teammates' AI work that says it implemented this decision, newest first, with its link.
      const aiWork=shared&&!selected.temporary?[...(opening?.map?.implemented?.[selected.id]||[])].reverse():[];
      const decision=shared&&!selected.temporary&&!['memo','question','gap'].includes(selected.kind)&&typeof selected.content==='string'&&selected.content.trim();
      const handoff=decision?workButton(selected):'';
      const aiSection=handoff||aiWork.length?`<section class="inspector-section inspector-ai-work"><h4>${icon('spark')} ${t('관련 변경')} ${aiWork.length?`<span>${aiWork.length}</span>`:''}</h4>${handoff?`<div class="inspector-handoff">${handoff}</div>`:''}${aiWork.length?`<ul class="ai-work-marks">${aiWork.map(w=>`<li><p>${w.merged?`<strong class="ai-merged">${icon('git-merge')}${t('병합 확인')}</strong> `:''}${esc(w.summary||'')}</p>${/^https?:\/\//.test(w.url||'')?`<a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.url)}</a>`:''}</li>`).join('')}</ul>`:''}</section>`:'';
      // 이전 결정 (wiki/team-llm-wiki.md ②): what this node said before each rewrite, newest first, from the map log. The node
      // holds the decision that stands; the earlier ones stay readable here (and for AI through explain).
      const earlier=shared&&!selected.temporary?(opening?.map?.log||[]).filter(e=>e.type==='node.edit'&&e.before?.id===selected.id&&e.before.content!==e.after?.content).reverse():[];
      const nameOfMember=uid=>members.find(m=>m.uid===uid)?.name||t('팀원');
      const earlierSection=earlier.length?`<section class="inspector-section inspector-earlier"><h4>${icon('history')} ${t('이전 결정')} <span>${earlier.length}</span></h4><ol class="earlier-list">${earlier.map(e=>`<li><p>${esc(e.before.content)}</p><small>${esc(dateLabel(e.at))}, ${esc(nameOfMember(e.by))}${e.work?`, ${t('AI 작업을 채택')}`:''}</small></li>`).join('')}</ol></section>`:'';
      const upkeepHere=shared&&!selected.temporary?upkeepCards().filter(c=>c.nodeId===selected.id):[];
      const upkeepSection=upkeepHere.length?`<section class="inspector-section inspector-upkeep"><h4>${upkeepHead(upkeepHere.length)}</h4>${upkeepHere.map(upkeepNote).join('')}</section>`:'';
      const sections={upkeep:upkeepSection,earlier:earlierSection,ai:aiSection,plan:planSection,also:alsoSection,original:originalSection,workbench:renderWorkbench(selected.workbench,{t,esc}),relation:relationSection,check:checkSection,rebut:rebutSection,followup:followSection,text:!selected.temporary?renderNodeDocument(selected,{t,esc}):'',discussion,gap:selected.temporary?`<section class="inspector-section inspector-gap">${detail}</section>`:'',content:!selected.temporary&&(detail||owner&&shared&&!['memo','question','memo-add'].includes(selected.kind))?`<section class="inspector-section"><div class="inspector-evidence-heading"><h4>${t('관련 자료')}</h4></div>${detail}${owner&&shared&&!['memo','question','memo-add'].includes(selected.kind)?`<div class="node-evidence-actions"><button type="button" class="text" data-workspace-action="source-create" data-id="${esc(selected.id)}">${icon('plus')} ${t('관련 자료 추가')}</button><button type="button" class="text" data-workspace-action="source-attach" data-id="${esc(selected.id)}">${icon('plus')} ${t('자료실에서 가져오기')}</button></div>`:''}</section>`:'',status:judgment,links,source,edit:actions?`<section class="inspector-section inspector-actions"><h4>${t('편집')}</h4>${actions}</section>`:''};
      const allowed=selected.temporary?NODE_TYPES.empty.panel:NODE_TYPES.nodes[nodeRole(selected)]?.panel||['content','status','links','discussion','source','edit'];
      const panel=['upkeep','plan','text','workbench','original','relation','also','check','followup','rebut','ai','earlier','gap','status','content','links','discussion','source','edit'].filter(id=>['upkeep','plan','text','workbench','original','relation','also','check','followup','rebut','ai','earlier'].includes(id)||allowed.includes(id));
      inspector=`<aside class="cloud-map-inspector node-inspector"><header><h3><i class="neighbor-symbol role-${esc(nodeRole(selected)||'memo')}">${selected.kind==='memo'?'':icon(nodeIcon(selected))}</i>${t(selected.label||'제안')}</h3>${owner&&shared&&!selected.questionId&&!selected.temporary?`<button type="button" class="icon-button" data-workspace-action="map-edit" data-id="${esc(selected.id)}" aria-label="${t('내용 수정')}">${icon('edit')}</button>`:''}</header>${panel.map(id=>sections[id]).join('')}</aside>`;
    }
    // The idea map tab follows Figma: a full canvas with a floating toolbar and a properties panel that stays on the right.
    const canvas=projectTab==='ideas';
    return `<section class="cloud-ideas${canvas?' figma-canvas':''}"><div class="cloud-map-layout"><section class="cloud-map-frame">${memoPickNotice()}${canvas?`<div class="map-view-toggles">${(()=>{const ids=[...new Set(upkeepCards().map(c=>c.nodeId))].filter(id=>graph.nodes.some(n=>n.id===id));if(!ids.length)return '';const next=ids[(ids.indexOf(graphSelection)+1)%ids.length];return `<button type="button" class="map-upkeep" data-workspace-action="node-locate" data-id="${esc(next)}" title="${upkeepPerson()?t('정비할 노드로 차례로 이동해요. 이번 주 정비: {name}',{name:esc(upkeepPerson())}):t('정비할 노드로 차례로 이동해요')}"><i class="ai-status" aria-hidden="true"></i>${t('정비')} <strong>${ids.length}</strong></button>`;})()}<button type="button" class="map-future-toggle map-rejected-toggle" role="switch" aria-checked="${rejectedVisible}" data-workspace-action="rejected-toggle">${icon('close')} ${t('제외와 대안 보기')}<span aria-hidden="true"></span></button><button type="button" class="map-future-toggle" role="switch" aria-checked="${originalsVisible}" data-workspace-action="originals-toggle">${icon('file')} ${t('원문 보기')}<span aria-hidden="true"></span></button></div>`:''}${mapControls(t,icon,addMemo)}<div class="cloud-map" data-cloud-map ${meetingConfirming?'data-wrap-map':''} tabindex="0" aria-label="${t('아이디어 맵')}"><div class="cloud-map-surface" data-cloud-surface><div class="cloud-map-stage" data-cloud-stage><svg aria-hidden="true"><defs><marker id="cloud-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker></defs><g></g></svg>${cards}</div></div></div></section>${inspector}</div></section>`;
  }
  function renderMemoPlan(memo){
    const state=memoPlanning,topics=[...MEMO_TOPICS].sort((a,b)=>state.suggestions.findIndex(s=>s.id===a.id)-state.suggestions.findIndex(s=>s.id===b.id)),recommended=new Set(state.suggestions.map(s=>s.id));
    topics.sort((a,b)=>Number(recommended.has(b.id))-Number(recommended.has(a.id)));
    return `<section class="memo-plan"><h4>${t('어떤 논의로 이어갈까요?')}</h4>${state.busy?`<p role="status">${t('시스템이 메모와 연결을 살펴보고 있어요.')}</p>`:state.error?`<p role="status">${esc(state.error)}</p><button type="button" data-workspace-action="memo-plan" data-id="${esc(memo.id)}">${t('추천 다시 받기')}</button>`:!state.suggestions.length?`<p>${t('추천을 좁히지 못했어요. 직접 골라 주세요.')}</p>`:''}<div class="memo-topic-list">${topics.map(topic=>`<label><input type="radio" name="memo-topic" value="${topic.id}" ${state.topic===topic.id?'checked':''}><span><strong>${t(topic.title)}</strong>${recommended.has(topic.id)?`<small>${t('시스템 추천')}</small>`:''}<p>${t(topic.description)}</p></span></label>`).join('')}</div><button type="button" class="primary" data-workspace-action="memo-queue" ${state.topic?'':'disabled'}>${t('준비 목록에 추가')}</button></section>`;
  }
  // 자료: everything attached as evidence on the shared map, images first, then files, links and quotes, each with the evidence it belongs to.
  function renderMaterialsTab(){
    const graph=opening?sharedGraph(opening,project.projectType):{nodes:[],edges:[]},items=[];
    for(const node of graph.nodes.filter(n=>n.material))node.material.blocks.forEach((block,index)=>items.push({block,node,index}));
    const source=({node})=>`<button type="button" class="material-source" data-workspace-action="node-locate" data-id="${esc(node.id)}"><small>${t('출처 노드')}</small><span>${icon(nodeIcon(node))}<strong>${esc((node.originalContent!==undefined?node.content:node.material.text||node.content)||t(node.label||'관련 자료'))}</strong>${icon('next')}</span></button>`;
    const groups=[['image','이미지'],['file','파일'],['link','링크'],['quote','인용문']].map(([kind,label])=>{const list=items.filter(i=>i.block.kind===kind);return `<section class="materials-group kind-${kind}"><header><h3>${t(label)} <small>${list.length}</small></h3></header><div class="materials-list">${list.map(item=>`<article class="materials-item">${renderMaterial(item.block,{t,esc,icon,nodeId:item.node.id,index:item.index})}${source(item)}</article>`).join('')||`<p class="materials-empty">${t('아직 자료가 없어요.')}</p>`}</div></section>`;}).join('');
    return `<section class="materials-view">${groups}</section>`;
  }

  function materialDialog(){
    if(!materialEditing)return '';const d=materialEditing,graph=sharedGraph(opening,project.projectType),file=['image','file'].includes(d.kind),name=file?d.block.file?.name:d.block.name;
    const removingNode=graph.nodes.find(n=>n.id===d.nodeId),empties=removingNode?.originalContent===undefined&&!removingNode?.material?.text?.trim()&&removingNode?.material?.blocks.length===1;
    const title=d.mode==='add'?'자료 추가':d.mode==='remove'?'이 자료를 뺄까요?':'자료 수정';
    return `<dialog class="material-editor" data-remove-dialog data-cancel="material-cancel"><form data-workspace-form="material-edit"><header><h3>${t(title)}</h3></header>${d.mode==='add'&&!d.nodeId?`<label>${t('연결할 노드')}<select name="nodeId" required><option value="">${t('노드 선택')}</option>${graph.nodes.filter(n=>!n.temporary&&!['memo','question'].includes(n.kind)).map(n=>`<option value="${esc(n.id)}" ${d.nodeId===n.id?'selected':''}>${esc(t(n.label||'관련 자료')+': '+(n.material?.text||n.content||''))}</option>`).join('')}</select></label>`:''}${d.mode==='remove'?`<p>${esc(name||d.block.url||d.block.quote||'')}</p>${empties?`<p>${t('마지막 자료를 빼면 관련 자료 노드도 비워져요.')}</p>`:''}`:`${file?`<label>${t('파일 이름')}<input name="name" maxlength="200" value="${esc(name||'')}"></label>`:''}${['add','edit'].includes(d.mode)?file?`<label class="material-file-pick">${icon(file&&d.kind==='image'?'image':'file')} ${esc(d.block.file?.name||t('파일 선택'))}<input type="file" data-material-file ${d.mode==='add'?'required':''} ${d.kind==='image'?'accept="image/*"':''}></label>`:d.kind==='link'?`<label>${t('링크 주소')}<input type="url" name="url" required maxlength="2000" placeholder="https://" value="${esc(d.block.url||'')}"></label>`:`<label>${t('인용문')}<textarea name="quote" required maxlength="4000">${esc(d.block.quote||'')}</textarea></label><label>${t('출처 (선택)')}<input name="source" maxlength="500" value="${esc(d.block.source||'')}"></label>`:''}`}
      <p class="workspace-status" data-workspace-status role="alert" hidden></p><footer><button type="button" data-workspace-action="material-cancel">${t('취소')}</button><button type="submit" class="${d.mode==='remove'?'danger':'primary'}">${t(d.mode==='remove'?'빼기':'저장')}</button></footer></form></dialog>`;
  }
  // Images are loaded through the storage rules after each render; one that cannot be read shows its name instead.
  function loadImages(root=app){for(const img of root.querySelectorAll?.('img[data-storage-src]:not([src])')||[]){const cached=typeof cachedProjectFileUrl==='function'?cachedProjectFileUrl(img.dataset.storageSrc):'';if(cached){img.src=cached;continue;}projectFileUrl(img.dataset.storageSrc).then(url=>{if(img.isConnected)img.src=url;},()=>{img.replaceWith(Object.assign(document.createElement('span'),{className:'image-missing',textContent:img.alt}));});}}
  let preloadedStatic=false;
  function warmImagesForProject(){
    try{
      if(!preloadedStatic&&typeof preloadStaticImages==='function'&&typeof Image!=='undefined'){
        preloadedStatic=true;
        const run=()=>preloadStaticImages(STATIC_IMAGES);
        if(typeof globalThis.requestIdleCallback==='function')globalThis.requestIdleCallback(run,{timeout:1500});
        else setTimeout(run,300);
      }
      if(opening&&typeof preloadProjectFiles==='function')void preloadProjectFiles(collectProjectImagePaths(opening),{load:projectFileUrl});
    }catch{}
  }
  const linkPreview=url=>call('links.preview',{projectId:project.id,url}).then(result=>result.preview);
  const classifyEvidence=(material,targets=[])=>call('evidence.classify',{projectId:project.id,material:{...material,category:undefined},...(targets.length?{targets:targets.map(c=>({label:String(c.label||'').slice(0,60),content:String(c.content||'').slice(0,2000)}))}:{})});
  const saveEvidenceCategory=async material=>{if(!material.sourceId)return;const source=opening?.resources?.find(s=>s.id===material.sourceId);if(!source)throw Error(t('자료를 찾지 못했어요.'));await saveProjectData('sources.save',{sourceId:source.id,expectedRevision:source.revision,material:{...source.material,category:material.category}});};
  async function saveProjectData(action,input){const version=epoch,id=project.id;let result;try{result=await call(action,{projectId:id,...input});}catch(error){throw Error(errorText(error));}if(version!==epoch||project?.id!==id)throw Error(t('계정이 변경되었습니다. 다시 열어 주세요.'));for(const key of ['board','outline','resources','map','dismissedQuestions','qa'])if(result[key]!==undefined)opening[key]=result[key];return result;}
  // The record a meeting's judgments came from (nodify.get). With a node's text, the places it came from are marked and the
  // first is scrolled to the middle of the screen; a node whose place is not found gets the whole record and a note.
  async function openRecordSource(runId,content=null){
    recordSource={runId,loading:true};renderProject();
    try{const run=(await call('nodify.get',{projectId:project.id,runId})).run;if(recordSource?.runId!==runId)return;const focus=content===null?null:sourceRanges(run,content);
      recordSource={runId,html:(focus&&!focus.length?`<p class="muted" role="status">${t('이 노드가 나온 곳을 원문에서 찾지 못했어요.')}</p>`:'')+sourceView(run,{t,esc,focus})};}
    catch(error){if(recordSource?.runId===runId)recordSource={runId,error:error?.message||t('불러오지 못했어요.')};}
    renderProject();if(content!==null)app.querySelector('.is-source-focus')?.scrollIntoView?.({block:'center',behavior:'smooth'});
  }
  function renderRecords(){return renderHistory({mapLog:opening?.map?.log||[],nodes:opening?sharedGraph(opening,project.projectType).nodes:[],history:opening?.history||[],meetingId:recordMeeting,selected:recordSelection,view:recordView,preview:recordPreview,members,t,esc,icon,dateLabel,timeLabel,current:recordView==='markdown'&&opening?.sharedMappings?.length?sharedGraph(opening,project.projectType):null,recordSource,aiJob:id=>aiJob('ingest','meeting:'+id,{ask:'회의 기록 정리를 내 AI에게 맡기기',action:'ai-job',data:' data-kind="ingest"'})});}
  function syncLiveProject(){
    if(!project||!state.user||!opening)return;const key=project.id+':'+state.user.uid;
    if(liveProjectKey!==key){liveProject?.dispose();liveProjectKey=key;const id=project.id,uid=state.user.uid,valid=()=>project?.id===id&&state.user?.uid===uid;let seenPrepared;
      liveProject=connectLiveProject(app,{projectId:id,uid,name:profile?.name||state.user.displayName||'',color:profile?.color,t,esc,
        navigate:async peer=>{if(!valid()||view==='settings'||settingsDirty()||busy||prepWriting||mapEditing||meetingEditing||meetingSaveTimer!==null)return false;if(peer.tab===projectTab)return true;try{if(formControllers[0]?.dirty?.())await formControllers[0].flush();if(projectDataController?.dirty?.())await projectDataController.flush();}catch{return false;}if(!valid())return false;endAdding();projectDanger=null;projectTab=peer.tab;setNavigation(false,false);globalThis.history?.replaceState(null,'',`?workspace=${id}&tab=${projectTab}`);renderProject();return true;},
        notes:value=>{if(!valid())return;opening.meetingNotes=value;meetingNotes?.receive(value);},
        workbench:value=>{if(!valid())return;opening.meetingWorkbench=value;meetingWorkbench?.receive(value);},
        qa:value=>{if(!valid())return;if(value.revision>(opening.qa?.revision||0))opening.qa=value;if(projectTab==='questions')projectDataController?.receive?.(value);},
        outline:value=>{
          if(!valid()||value.revision<=(opening.outline?.revision||0))return;
          const names=o=>JSON.stringify([o?.name,...Object.entries(o?.documents||{}).map(([id,d])=>[id,d.name])]);
          const changed=names(opening.outline)!==names(value);opening.outline=value;
          if(projectTab==='outline'){
            if(changed){const bar=app.querySelector('.document-outline-bar');if(bar)bar.outerHTML=documentOutlineBar();}
            const doc=outlineDocument(value,outlineId);if(doc)projectDataController?.receive?.(doc);
          }
        },
        recommendations:value=>{if(!valid())return;opening.agendaRecommendations=value;if(projectTab==='sessions'&&planning()&&!busy)renderProject();},
        preparation:values=>{if(!valid())return;opening.collaborations=values;for(const answer of values){const previous=opening.preparations?.find(p=>p.shared&&p.agendaId===answer.agendaId);if(!previous||answer.revision>previous.revision){opening.preparations=[...(opening.preparations||[]).filter(p=>!p.shared||p.agendaId!==answer.agendaId),...sharedEntries(answer)];}if((activeAgenda()?.id||'')===(answer.agendaId||''))formControllers[0]?.receive?.(answer);}const entry=app.querySelector('[data-meeting-entry]');if(entry)entry.outerHTML=renderMeetingEntry();},
        meeting:value=>{if(!valid()||opening.meeting?.id===value.id&&opening.meeting.revision>=value.revision)return;opening.meeting=value;discussionResults?.receive(value);if(value.phase==='active'){opening.phase='active';meetingPreparing=false;}if(projectTab==='sessions'&&!busy&&!meetingSaveTimer&&!meetingEditing&&!formControllers.some(c=>c.dirty?.()||c.composing?.()))renderProject();},
        activity:value=>{if(!valid())return;clearTimeout(liveRefresh);const otherChanged=()=>value.mapRevision!==(opening.map?.revision||0)||value.sharedRevision!==(opening.sharedRevision||0)||value.planRevision!==undefined&&value.planRevision!==(opening.plan?.revision||0)||value.prepared!==undefined&&seenPrepared!==undefined&&value.prepared!==seenPrepared||value.scopeRevision!==(opening.requirements?.revision||0)||value.roundId!==(opening.roundId||'')||value.meetingPhase==='completed'&&(opening.meeting?.phase!=='completed'||opening.phase==='active');
          const changed=()=>otherChanged()||value.workRevision!==undefined&&value.workRevision!==(opening.work?.revision||0);
          const update=async()=>{if(!valid()||!changed()){seenPrepared=value.prepared;return;}if(busy||ideaEditor||inlineJudgment||inlineSavePending||projectDataController?.dirty?.()||app.querySelector('[data-manual-judgment]')||mapEditing||meetingEditing||app.querySelector('.meeting-records')?.contains(document.activeElement)||value.roundId===(opening.roundId||'')&&formControllers.some(c=>c.dirty?.()||c.composing?.())||graphControllers.some(c=>c?.dragging?.())){liveRefresh=setTimeout(update,1000);return;}try{const result=await call('projects.get',{projectId:id});if(!valid()||(result.opening.map?.revision||0)<(opening.map?.revision||0))return;const jobsOnly=!otherChanged()&&JSON.stringify(opening.work?.records||[])===JSON.stringify(result.opening.work?.records||[])&&app.querySelector('[data-ai-job]')&&result.opening.map?.revision===opening.map?.revision&&Object.keys(opening.decks||{}).join()===Object.keys(result.opening.decks||{}).join();if((opening.roundId||null)!==(result.opening.roundId||null)){selectedAgenda='';selectedProposal='';proposalDrafts={};proposalsLoaded=false;firstDraft=null;meetingSelection=null;meetingEditing=null;meetingDrafts={};opening=result.opening;}else for(const k of ['phase','meeting','map','resources','history','sharedMappings','sharedRevision','agendas','agenda','requirements','plan','collaborations','preparations','work','upkeep','decks','prepTopics'])opening[k]=result.opening[k];seenPrepared=value.prepared;if(jobsOnly)paintAiJobs();else renderProject();}catch{}};liveRefresh=setTimeout(update,200);
        }});
    }
    liveProject.render({tab:projectTab,meeting:opening.meeting,graphs:graphControllers,preparation:sharedHere()?formControllers[0]:null,outline:projectTab==='outline'?projectDataController:null});
  }
  function selectMeetingNode(id){
    meetingSelection=id;
    const frame=app.querySelector('.meeting-board > .cloud-map-frame');
    if(!frame){renderProject();return;}
    const template=document.createElement('template');template.innerHTML=renderSession();
    const next=template.content.querySelector('.meeting-board > .cloud-map-frame');
    if(!next){renderProject();return;}
    graphControllers=graphControllers.filter(c=>c?.root!==frame.querySelector('[data-meeting-map]'));
    app.querySelector('.meeting-tabs')?.replaceWith(template.content.querySelector('.meeting-tabs'));
    frame.replaceWith(next);mountMeetingCanvas();mountMeetingTools();loadImages(next);syncLiveProject();
  }
  function mountMeetingCanvas(){
    const root=app.querySelector('[data-meeting-map]');if(!root)return;
    const focus=meetingFocus(opening.meeting,meetingSelection,!!state.user&&!memoLinking,meetingBoard());
    if(focus.candidate?.id!==meetingCentered){meetingCentered=focus.candidate?.id;meetingView.center=focus.model.nodes.find(n=>!n.context)?.id;}
    graphControllers.push(mountOpeningGraph(root,focus.model,meetingPositions,meetingView,()=>{if(!busy&&meetingSaveTimer===null&&meetingSelection&&!meetingEditing){memoLinking=null;selectMeetingNode(null);}}));
  }
  function mountMeetingTools(){
    const meetingId=opening?.meeting?.phase==='active'?opening.meeting.id:null;
    const workHost=app.querySelector('[data-meeting-workbench-host]'),workNode=workHost&&meetingId&&meetingSelection?meetingGraph(opening.meeting).nodes.find(n=>!n.temporary&&(n.id===meetingSelection||nodeRole(n)==='problem'&&n.id.startsWith(`${meetingSelection}:`))):null,workCandidate=workNode&&opening.meeting.candidates.find(c=>workNode.id===`purpose:${c.id}`||workNode.id.startsWith(`purpose:${c.id}:`)),workKinds=workCandidate?workbenchKinds(nodeRole(workNode),{root:true,roles:workCandidate.preparation.spans.map(s=>s.label)}):[],workKey=workKinds.length?`${meetingId}:${workNode.id}`:null;
    if(meetingWorkbench&&meetingWorkbench.key!==workKey){meetingWorkbench.dispose();meetingWorkbench=null;}
    if(workHost&&workKey){if(meetingWorkbench)workHost.replaceWith(meetingWorkbench.host);else meetingWorkbench=mountMeetingWorkbench(workHost,{value:opening.meetingWorkbench,meetingId,nodeId:workNode.id,kinds:workKinds,send:input=>call('meetings.workbench',{projectId:project.id,...input}),t,esc,icon});}
  }
  // Coach marks (first visit per browser): the tour of the screen now showing, after the page settles.
  let coachTimer=null;
  // Not reset by later renders: live updates re-render the 논의 tab often, and a debounce never fired there.
  function coachLater(){if(coachTimer)return;coachTimer=setTimeout(()=>{coachTimer=null;if(!state?.user||!app.isConnected||app.ownerDocument?.querySelector('.help-dialog[open]'))return;
    // The tabs come first, then the screen's own tour, one at a time.
    const screen=app.querySelector('.collaboration-workspace')?'collaboration':app.querySelector('.meeting-workspace')?'meeting':app.querySelector('.scope-planner')?'scope':app.querySelector('.preparation-field')?'prepare':null;
    for(const tour of ['project',screen].filter(Boolean))if(coachTour(tour,COACH_TOURS[tour],{root:app,t,esc}))break;},600);}
  function documentOutlineBar(){
    const documents=[['',outlineDocument(opening?.outline)||{}],...Object.entries(opening?.outline?.documents||{})];
    const name=outlineDocument(opening?.outline,outlineId)?.name||t('보고서 1');
    // What this outline has made: one quiet link on the same row instead of a card above the editor (2026-11-22, user: "너무 너저분").
    const results=Object.values(opening?.decks||{}).filter(d=>(d.outlineId||'')===(outlineId||'')).length;
    if(outlineNaming)return `<form class="document-outline-name" data-workspace-form="outline-name"><label><span>${t('개요 이름')}</span><input name="name" maxlength="100" value="${outlineNaming==='rename'?esc(name):''}" placeholder="${t('예: 중간 발표, 최종 발표')}" required></label><button type="submit" class="primary">${t(outlineNaming==='new'?'개요 만들기':'이름 저장')}</button><button type="button" class="text" data-workspace-action="outline-name-cancel">${t('취소')}</button></form>`;
    return `<nav class="document-outline-bar" aria-label="${t('개요 목록')}"><div class="document-outline-tabs">${documents.map(([id,doc])=>`<span class="document-outline-tab${id===outlineId?' is-current':''}"><button type="button" class="document-outline-select" aria-pressed="${id===outlineId}" data-workspace-action="outline-select" data-id="${esc(id)}" title="${esc(t('더블클릭해 이름 바꾸기'))}">${icon('document-outline')}<span>${esc(doc.name||t('보고서 1'))}</span></button>${id===outlineId&&state.user?`<button type="button" class="document-outline-action" data-workspace-action="outline-rename" data-id="${esc(id)}" aria-label="${esc(t('{name} 이름 바꾸기',{name:doc.name||t('보고서 1')}))}" title="${t('이름 바꾸기')}">${icon('edit')}</button>`:''}${id&&state.user?`<button type="button" class="document-outline-close" data-workspace-action="outline-remove" data-id="${esc(id)}" aria-label="${esc(t('{name} 지우기',{name:doc.name||''}))}" title="${t('지우기')}">${icon('close')}</button>`:''}</span>`).join('')}<button type="button" class="document-outline-add" data-workspace-action="outline-add" aria-label="${t('보고서 추가')}" title="${t('보고서 추가')}">${icon('plus')}</button></div>${results?`<button type="button" class="text document-outline-results" data-workspace-action="project-tab" data-tab="results">${t('결과물 {n}개',{n:results})}${icon('next')}</button>`:''}</nav>`;
  }
  function selectOutline(id){
    outlineId=id;outlineNaming=null;
    globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=outline${id?'&outline='+encodeURIComponent(id):''}`);
    renderProject();
  }

  function renderProject() {
    if(ideaEditor?.open)return;
    graphControllers=[];goalController?.dispose();goalController=null;projectDataController?.dispose?.();projectDataController=null;evidenceController?.dispose();evidenceController=null;for(const form of formControllers)form?.dispose?.();formControllers=[];
    const [,label,symbol]=projectTabs.find(([id])=>id===projectTab);
    if(projectTab==='outline'&&outlineId&&!outlineDocument(opening?.outline,outlineId))outlineId='';
    const content=['materials','board','outline','questions','results'].includes(projectTab)?`${projectTab==='board'?'<div data-goal-planner></div>':projectTab==='outline'?documentOutlineBar():''}<div data-project-data></div>`:projectTab==='ideas'?renderIdeas():projectTab==='versions'?renderRecords():projectTab==='ai'?renderAiWork():projectTab==='settings'?renderProjectSettings():projectTab==='sessions'?renderDiscussion():`<section class="project-empty-view"><h2>${t(label)}</h2><div class="project-empty-content">${icon(symbol)}<h3>${t(emptyText[projectTab])}</h3></div></section>`;
    const notesAt=meetingNotes?.focused();
    const prepHost=app.querySelector('.prep-document .document-writer'),prepFocus=prepHost?.contains(globalThis.document?.activeElement);
    const prepTitle=app.querySelector('[data-prep-title]'),prepTitleSelection=prepTitle&&prepTitle===globalThis.document?.activeElement?[prepTitle.selectionStart,prepTitle.selectionEnd]:null;
    paint(renderProject,project.name,`${content}${materialDialog()}<p class="workspace-status" data-workspace-status role="status" hidden></p><dialog id="workspace-dialog"></dialog>`,'project');
    if(projectTab==='sessions'&&!isDiscussion(opening?.meeting)&&opening?.meeting?.schema!=='problem-selection-v1'&&!planning()&&opening?.phase!=='preparing'&&!editingRequirements&&(project.projectType==='problem-solving'||opening?.schema==='purpose-v1'))bindFirstSessionForms();
    if(projectTab==='sessions'&&!isDiscussion(opening?.meeting)&&opening?.meeting?.phase==='active'&&!meetingPreparing&&!meetingConfirming&&!editingRequirements)mountMeetingCanvas();
    const prepArea=app.querySelector('textarea[data-prep-write]');
    if(prepArea&&prepHost&&prepHost.dataset.topic===prepWriting&&Number(prepHost.dataset.page)===prepDraft(prepWriting).index){
      prepArea.replaceWith(prepHost);
      if(prepFocus)prepHost.querySelector('textarea')?.documentWriter?.focus();
      if(prepTitleSelection){const title=app.querySelector('[data-prep-title]');title?.focus({preventScroll:true});title?.setSelectionRange(...prepTitleSelection);}
    }else{
      prepWriter?.dispose();prepWriter=null;
      if(prepArea){
        prepWriter=mountDocumentWriters(prepArea.parentElement,{t,esc,icon,selector:'textarea[data-prep-write]'});
        if(prepArea.documentWriter){const host=prepArea.closest('.document-writer');host.dataset.topic=prepWriting;host.dataset.page=prepDraft(prepWriting).index;}
      }
    }
    const notesHost=app.querySelector('[data-meeting-notes-host]'),meetingId=opening?.meeting?.phase==='active'?opening.meeting.id:null;
    if(meetingNotes&&(!notesHost||meetingNotes.meetingId!==meetingId)){meetingNotes.dispose();meetingNotes=null;}
    if(notesHost&&meetingId){if(meetingNotes){notesHost.replaceWith(meetingNotes.host);meetingNotes.refocus(notesAt);}else meetingNotes=mountMeetingNotes(notesHost,{value:opening.meetingNotes,meetingId,saveDocument:input=>call('meetings.document',{projectId:project.id,...input}),readDocument:async file=>{const id=project.id,meeting=meetingId,source=await uploadProjectFile(id,file);return call('templates.meeting',{projectId:id,meetingId:meeting,path:source.path,name:source.name});},importNotion:()=>importNotionPage({t,esc,icon}),t,esc,icon});}
    mountMeetingTools();
    const nodifyHost=app.querySelector('[data-nodify-host]');if(nodifyHost)mountNodify(nodifyHost,{call,projectId:project.id,scope:nodifyScope(),delegate:{options:()=>(myRunner(),delegateOptions(null,{t,esc,icon})),input:chosen,resume:runId=>resumeButton(sessionFor('record',runId),{t,esc,icon})},mine:(opening?.work?.tokens||[]).length>0||!!opening?.work?.me,t,esc,icon,pick:meetingConfirming,stage:nodifyHost.dataset.nodifyStage||'record',baseMap:()=>{const g=sharedGraph({...opening,sharedMappings:[...(opening.sharedMappings||[]),...(opening.meeting?meetingMappings(opening.meeting):[])]},project.projectType);const keep=g.nodes.filter(n=>!['memo','memo-add','question'].includes(n.kind)),ids=new Set(keep.map(n=>n.id));return {nodes:keep,edges:g.edges.filter(e=>ids.has(e.from)&&ids.has(e.to))};},notes:()=>opening?.meetingNotes?.meetingId===opening?.meeting?.id?opening.meetingNotes.text:''});
    const resultsHost=app.querySelector('[data-discussion-results]');
    if(discussionResults&&(!isDiscussion(opening?.meeting)||discussionResults.meetingId!==opening.meeting.id||opening.meeting.phase!=='active')){discussionResults.dispose();discussionResults=null;}
    if(resultsHost){
      if(discussionResults){resultsHost.replaceWith(discussionResults.host);discussionResults.receive(opening.meeting,sharedGraph(opening,project.projectType),opening.map?.revision||0,{notes:opening.meetingNotes?.text||'',notesRevision:opening.meetingNotes?.revision||0,board:opening.board,documents:opening.meetingNotes?.documents,jobs:opening.work?.deckJobs});}
      else discussionResults=mountDiscussionResults(resultsHost,{meeting:opening.meeting,notes:opening.meetingNotes,board:opening.board,initialJobs:opening.work?.deckJobs||[],graph:sharedGraph(opening,project.projectType),mapRevision:opening.map?.revision||0,positions:graphPositions,owner:!!state.user,t,esc,icon,
        save:input=>call('discussions.result',{projectId:project.id,...input}),suggest:input=>call('nodify.discussion',{projectId:project.id,...input}),requestAi:async input=>{if(!await folderReady())throw Error(t('폴더를 연결한 뒤 다시 요청해 주세요.'));return call('discussions.ai',{projectId:project.id,...input});},cancelAi:id=>call('decks.cancel',{projectId:project.id,request:id}),aiOptions:()=>(myRunner(),delegateOptions(null,{t,esc,icon})),aiInput:chosen,aiReady:()=>{myRunner();const r=chosenReceiver();return !!r&&r.on!==false&&(r.oauth||!!r.lastUsedAt);},showSource:source=>meetingNotes?.showSource(source),pickMaterial:target=>pickMaterial(target),runStage:runId=>call('nodify.get',{projectId:project.id,runId}).then(r=>r.run),loadImages:root=>loadImages(root),changed:m=>{opening.meeting=m;},
        flushNotes:async()=>{if(meetingNotes?.importing?.())throw Error(t('회의록 파일을 읽고 있어요. 완료된 뒤 정리해 주세요.'));await meetingNotes?.flush();if(meetingNotes?.dirty())throw Error(t('회의 문서 저장을 먼저 마쳐 주세요.'));},
        pull:async()=>{const v=await call('projects.get',{projectId:project.id});return {meeting:v.opening.meeting,graph:sharedGraph(v.opening,project.projectType),mapRevision:v.opening.map?.revision||0,notesRevision:v.opening.meetingNotes?.revision||0,notes:v.opening.meetingNotes,board:v.opening.board,jobs:v.opening.work?.deckJobs};},
        attach:async({nodeId,url,text})=>{const r=await call('map.material',{projectId:project.id,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0,nodeId,material:{text,blocks:[{kind:'link',url}]}});if(r?.map)opening.map=r.map;},
        finish:async input=>{await call('discussions.finish',{projectId:project.id,...input});projectTab='ideas';mapView='validity';globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=ideas`);await refresh();}});
    }
    const dataTab=projectTab==='results'?'materials':projectTab,docId=projectTab==='outline'?outlineId:'',draftKey=dataTab==='outline'?'outline:'+docId:dataTab;
    const currentBrief=()=>docId?opening?.outlineBriefs?.[docId]||{}:opening?.deckBrief||{};
    const deckJobs=opening?.work?.deckJobs||[];
    const queueFor=kind=>deckJobs.find(r=>!r.target&&r.outlineId===docId&&r.kind===kind);
    const deckJob=queueFor('ppt'),reportJob=queueFor('report');
    if(projectTab==='questions')projectDataController=mountQaDocument(app.querySelector('[data-project-data]'),{value:opening?.qa,suggestions:aiQuestions(),dismissed:[...(opening?.dismissedQuestions||[])],save:input=>saveProjectData('project-data.save',input),dismiss:id=>saveProjectData('sources.dismissQuestion',{id}),restore:id=>saveProjectData('sources.dismissQuestion',{id,restore:true}),locate:showIdeaNode,owner:!!state.user,startSession:async id=>{
      // The owner's press puts the topic in 고른 주제 (the next step is 팀원들과 준비하기); a member sees where the card is.
      const owner=project.ownerId===state.user.uid;
      if(owner&&opening.plan?.choices?.[id]!=='queued'){const result=await call('agendas.choose',{projectId:project.id,meetingId:opening.meeting?.id||null,mapRevision:opening.map?.revision||0,expectedRevision:opening.plan?.revision||0,cardId:id,choice:'queued'}).catch(error=>{throw Error(errorText(error));});opening.plan=result.plan;}
      agendaBrowseAll=!owner;agendaIndex=owner?0:Math.max(0,deckCards({cards:preparationCards(opening,project.projectType),choices:opening.plan?.choices,browsing:true}).findIndex(c=>c.id===id));projectTab='sessions';globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=sessions`);renderProject();if(owner)app.querySelector('.agenda-queue')?.scrollIntoView?.({block:'start'});},t,esc,icon});
    // 판단 글은 표에서 바로 고친다 (2026-11-22, user: "판단 편집 같은 거 넣지 말고 그냥 그대로 수정할 수 있게 해라"): each row is a
    // block editor; leaving it saves through map.edit like the old dialog did.
    judgmentWriters?.dispose?.();judgmentWriters=null;
    if(['ideas','sessions'].includes(projectTab)&&app.querySelector('textarea[data-inline-judgment]')){
      judgmentWriters=mountDocumentWriters(app,{t,esc,icon,selector:'textarea[data-inline-judgment]'});
      for(const area of app.querySelectorAll('textarea[data-inline-judgment]')){
        const row=area.closest('[data-judgment-row]'),id=area.dataset.inlineJudgment;let before=area.value;if(mapDrafts[id]!==undefined)area.documentWriter?.setText(mapDrafts[id]);area.addEventListener('input',()=>{mapDrafts[id]=area.value;});
        row?.addEventListener('focusin',()=>{inlineJudgment=id;});
        row?.addEventListener('focusout',async event=>{if(row.contains(event.relatedTarget))return;inlineJudgment=null;
          if(area.value===before)return;if(!area.value.trim()||area.value.length>4000){message(t('결정 내용을 4,000자 이내로 적어 주세요.'));return;}
          const value=area.value;if(await saveInlineJudgment(id,value)){before=value;if(mapDrafts[id]===value)delete mapDrafts[id];}});
      }
    }
    if(!canvaChecked&&['outline','results'].includes(projectTab)&&state.user){canvaChecked=true;call('canva.status',{}).then(x=>{if(x?.configured){setCanvaReady(true);renderProject();}}).catch(()=>{});}
    if(['materials','board','outline','results'].includes(projectTab))projectDataController=mountProjectData(app.querySelector('[data-project-data]'),{resultSlot:projectTab==='results'?resultSlot:null,canDeleteDeck:d=>!!state.user&&(d.by===state.user.uid||project.ownerId===state.user.uid),decks:dataTab==='outline'?Object.fromEntries(Object.entries(opening?.decks||{}).filter(([,deck])=>(deck.outlineId||'')===docId)):opening?.decks||{},deckBrief:currentBrief(),deckFiles:opening?.deckFiles||{},
      saveBrief:async input=>{const id=project.id,result=await call('decks.brief',{projectId:id,...(docId?{outlineId:docId}:{}),...input});if(project?.id===id){if(docId)(opening.outlineBriefs||={})[docId]=result.deckBrief;else opening.deckBrief=result.deckBrief;}return result.deckBrief;},
      readTemplate:async path=>{const id=project.id,result=await call('templates.read',{projectId:id,path});if(project?.id===id)(opening.deckFiles||={})[path]=result;return result;},loadDecks:after=>call('decks.list',{projectId:project.id,...(after?{after}:{})}),
      automaticRun:true,pptJob:deckJob,reportJob,aiConnections:(opening?.work?.tokens||[]).filter(ai=>ai.write&&(ai.oauth||ai.lastUsedAt)),
      cancelDeck:async request=>{await call('decks.cancel',{projectId:project.id,request});opening.work.deckJobs=(opening.work.deckJobs||[]).filter(r=>r.id!==request);},
      sessionFor:kind=>sessionFor(kind,docId||''),aiCanSend:!!opening?.work?.canSend,deckPending:deckJob?.id,reportPending:reportJob?.id,deckSeen:!!deckJob?.seen,reportSeen:!!reportJob?.seen,outlineMode,rememberOutlineMode:mode=>{outlineMode=mode;},materialSection:projectTab==='results'?'results':materialSection,resultsOnly:projectTab==='results',rememberMaterialSection:value=>{materialSection=value;},requestDeck:async(input)=>{if(!await folderReady())throw Error(t('폴더를 연결한 뒤 다시 요청해 주세요.'));const result=await call('decks.request',{projectId:project.id,...(docId?{outlineId:docId}:{}),...input});(opening.work.deckJobs||=[]).push({id:result.id,outlineId:docId,kind:input.kind,seen:false,automatic:true,recipient:chosenInput()?.recipient||'',createdAt:Date.now()});return result.id;},members,raw:projectTab==='materials'?rawSources():[],select:projectTab==='materials'?materialPick:null,projectName:(dataTab==='outline'?outlineDocument(opening?.outline,docId)?.name:null)||project.name,kind:dataTab,integrated:projectTab==='board',owner:!!state.user&&opening?.meeting?.phase!=='active',editGoal:(id,eventId)=>goalController?.openGoal?.(id,eventId),editPurpose:()=>goalController?.openPurpose?.(),copy:copyValue,constraints:opening?.board,value:dataTab==='outline'?outlineDocument(opening?.outline,docId):opening?.[dataTab],cached:dataDrafts[draftKey],remember:d=>{dataDrafts[draftKey]=d;},sources:opening?.resources||[],graph:sharedGraph(opening,project.projectType),t,esc,icon,upload:file=>uploadProjectFile(project.id,file),imageUrl:projectFileUrl,locate:showIdeaNode,save:async input=>{const result=await saveProjectData('project-data.save',docId?{...input,outlineId:docId}:input);if(dataTab==='board'){dataDrafts.board=null;renderProject();}return dataTab==='outline'?{...result,outline:outlineDocument(result.outline,docId)}:result;},reload:async()=>{const id=project.id,uid=state.user.uid,version=epoch,result=await call('projects.get',{projectId:id});if(version!==epoch||project?.id!==id||state.user?.uid!==uid)throw Error(t('계정이 변경되었습니다. 다시 열어 주세요.'));const fresh=result.opening;for(const key of ['outline','board','resources','map','sharedMappings','sharedRevision','deckBrief','outlineBriefs','deckFiles'])opening[key]=fresh[key];return {outline:outlineDocument(fresh.outline,docId),graph:sharedGraph(fresh,project.projectType),sources:fresh.resources||[],constraints:fresh.board,deckBrief:currentBrief(),deckFiles:fresh.deckFiles||{},stamp:[fresh.outline?.revision||0,fresh.map?.revision||0,fresh.sharedRevision||0,fresh.board?.revision||0].join(':')};},saveSource:input=>saveProjectData('sources.save',input),attachSource:input=>saveProjectData('sources.attach',{...input,expectedRevision:opening.map?.revision||0}),questions:opening?.qa?.items||[],classify:classifyEvidence,classifySlide:slide=>call('slides.classify',{projectId:project.id,slide}),linkPreview});
    const goalHost=app.querySelector('[data-goal-planner]');
    if(goalHost)goalController=mountRoutePlanner(goalHost,{opening,projectType:project.projectType,owner:project.ownerId===state.user.uid&&opening.meeting?.phase!=='active',t,esc,icon,
      save:async input=>{if(projectDataController?.dirty())throw Error(t('일정의 변경 사항을 먼저 저장해 주세요.'));const result=await saveProjectData('project-data.save',input);renderProject();return result;}});

    if(projectTab==='ideas'&&!meetingConfirming){evidenceController=mountEvidenceTypes(app,{icon,t,entries:()=>{const node=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===graphSelection),ids=new Set(node?.evidence?.map(e=>e.id));return (opening?.resources||[]).filter(s=>ids.has(s.id)).map(source=>({key:source.id,material:source.material,source,targets:[{label:node.label||'',content:node.content||''}]}));},classify:classifyEvidence,change:async entry=>{await saveProjectData('sources.save',{sourceId:entry.source.id,expectedRevision:entry.source.revision,material:entry.material});renderProject();},failed:error=>message(error.message)});}
    // Remove confirmations are modal: they open over the page, and Esc means cancel.
    loadImages();const removeDialog=app.querySelector('[data-remove-dialog]');if(removeDialog&&!removeDialog.open){removeDialog.showModal?.();removeDialog.addEventListener?.('cancel',e=>{if(e.target!==removeDialog)return;e.preventDefault();removeDialog.querySelector(`[data-workspace-action="${removeDialog.dataset.cancel}"]`)?.click();});}
    // Node text is edited block by block like every other writer; the caret lands where the text was pressed.
    inlineWriters?.dispose();inlineWriters=null;const editor=app.querySelector('textarea[data-meeting-editor],textarea[data-map-editor]');if(editor){const at=Math.min(editCaret??editor.value.length,editor.value.length);editCaret=null;inlineWriters=mountDocumentWriters(editor.parentElement,{t,esc,icon,selector:'textarea.meeting-inline-editor'});if(editor.documentWriter)editor.documentWriter.focusText(at);else{fitEditor(editor);editor.focus();editor.setSelectionRange?.(at,at);}}
    const palette=app.querySelector('.weight-palette');if(palette){palette.addEventListener('toggle',()=>{weightsOpen=palette.open;});mountWeightTriangle(palette,{weights:opening.recommendationWeights,t,change:async weights=>{const id=project.id,version=epoch;try{const result=await call('agendas.weights',{projectId:id,weights});if(version!==epoch||project?.id!==id)return;opening.recommendationWeights=result.weights;opening.agendaRecommendations=result.recommendations;renderProject();}catch(error){message(errorText(error));}}});}
    const deck=app.querySelector('[data-agenda-card]');if(deck){let start;deck.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&!e.target.closest('button'))start={x:e.clientX,y:e.clientY};});deck.addEventListener('pointerup',e=>{if(!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*2)app.querySelector(`[data-workspace-action="agenda-${dx<0?'next':'prev'}"]:not(:disabled)`)?.click();});deck.addEventListener('pointercancel',()=>start=null);}
    if(projectTab==='versions'){const index=app.querySelector('.history-index ol'),active=index?.querySelector('[aria-pressed=true]');
      if(active&&index.scrollHeight>index.clientHeight)index.scrollTop=Math.max(0,active.offsetTop-index.clientHeight/3);
      app.querySelector('.meeting-diff [aria-current=true]')?.scrollIntoView?.({block:'nearest'});}
    if(judgeMap&&projectTab==='ideas'&&!meetingConfirming&&state.user&&opening)judgeRelations();
    if(app.querySelector('[data-cloud-map]'))graphControllers.push(mountOpeningGraph(app.querySelector('[data-cloud-map]'),schemaMap&&projectTab==='ideas'&&!meetingConfirming?{...schemaGraph(),schema:true}:ideasGraph(),graphPositions,graphView,()=>{if(!busy&&graphSelection&&!mapEditing){if(memoLinking)memoLinking=null;else graphSelection=null;memoPlanning=null;addMenu=false;renderProject();}}));
    const readableModels=[sharedGraph(opening,project.projectType),...(opening?.meeting?.phase==='active'?[meetingGraph(opening.meeting)]:[]),...(projectTab==='versions'&&opening?.history?.length?[historyGraph(opening.history.find(m=>m.id===recordMeeting)||opening.history[0],opening.history)]:[])];
    translationFragments=[...new Set([...readableModels.flatMap(g=>g.nodes.flatMap(n=>[nodeDescription(n),...(n.evidence||[]).flatMap(e=>[e.usage,e.material?.text])])),...(opening?.resources||[]).map(s=>s.material?.text),...(opening?.board?.events||[]).map(e=>e.title),...(opening?.board?.conditions||[]).map(c=>c.text),...(opening?.board?.goals||[]).flatMap(g=>[g.title,...g.checks.map(c=>c.text)])].filter(Boolean).flatMap(text=>[text,String(text).replace(/\s+/g,' ').trim()]))];
    contentTranslations.refresh();
    syncLiveProject();
    warmImagesForProject();
    coachLater();
  }
  async function createWithGoal(input){
    const draft=creation,version=epoch,uid=state.user?.uid;
    if(!draft||busy)throw Error(t('목표와 일정을 확인해 주세요.'));
    const {events,goals=[],focusGoalId=null,purpose=null}=input.value;draft.goal=goals[0]||null;busy=true;
    try{
      const result=await call('projects.create',{name:draft.name,projectType:'problem-solving',requestId:draft.requestId,initialBoard:{events,goals,focusGoalId,purpose}});
      if(version!==epoch||creation!==draft||state.user?.uid!==uid)throw Error(t('계정이 변경되었습니다. 다시 열어 주세요.'));
      draft.project=result.project;draft.step=2;
      try{draft.invite=await call('invites.create',{projectId:draft.project.id});}catch(error){draft.inviteError=errorText(error);}
      if(version!==epoch||creation!==draft||state.user?.uid!==uid)throw Error(t('계정이 변경되었습니다. 다시 열어 주세요.'));
      renderCreation();if(draft.inviteError)message(draft.inviteError);return {board:{...input.value,revision:1}};
    }catch(error){throw Error(errorText(error));}finally{busy=false;}
  }
  function renderCreation() {
    goalController?.dispose();goalController=null;
    const step=creation.step,previousStep=creation.renderedStep??step;creation.renderedStep=step;
    const at=v=>v===2?1:0,shown=at(step);
    const progress=['제목','초대'].map((label,index)=>`<li class="${index<shown?'passed':''}" ${index===shown?'aria-current="step"':''}><span class="creation-step-index">0${index+1}</span><strong>${t(label)}</strong>${index<shown?`<small>${esc(creation.name)}</small>`:''}</li>`).join('');
    const panel=step===1?'<section class="creation-panel creation-goals"><div data-creation-goal></div></section>':`<form data-workspace-form="create" data-request-id="${creation.requestId}" class="creation-panel"><h2 id="creation-question">${t(step===0?'프로젝트 제목을 정해 주세요.':'함께할 팀원을 초대하세요.')}</h2>${step===0?`<input name="name" aria-labelledby="creation-question" maxlength="100" placeholder="${t('예: 공개SW 4조')}" autocomplete="off" value="${esc(creation.name)}" required>`:`<p class="creation-hint">${t('초대 코드나 링크를 팀원에게 전달하세요. 나중에 초대해도 괜찮아요.')}</p>${creation.invite?inviteFields(creation.invite):`<button type="button" data-workspace-action="creation-invite">${t('초대 다시 시도')}</button>`}` }<p class="workspace-status" data-workspace-status role="status" hidden></p><footer class="creation-actions"><button type="submit" class="primary">${t(step===0?'다음':'프로젝트 열기')} ${icon('next')}</button></footer></form>`;
    paint(renderCreation,t('새 프로젝트'),`<section class="project-creation"><header class="creation-header"><div class="creation-track is-two" style="--creation-step:${shown}"><span class="creation-pill" aria-hidden="true"></span><ol class="creation-progress" aria-label="${t('프로젝트 만들기 진행')}">${progress}</ol></div></header>${panel}</section>`);
    if(step===1){const draft=creation;goalController=mountGoalPlanner(app.querySelector('[data-creation-goal]'),{opening:{board:{revision:0,events:[],conditions:[],goals:[]}},projectType:'problem-solving',owner:true,creation:true,cached:draft.goalDraft,remember:value=>{if(creation===draft)draft.goalDraft=value;},onBack:()=>{if(creation===draft){draft.step=0;renderCreation();}},save:createWithGoal,t,esc,icon});}
    if(previousStep!==step&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)app.querySelector('.creation-pill').animate?.([{transform:`translateX(${at(previousStep)*100}%)`},{transform:`translateX(${shown*100}%)`}],{duration:360,easing:'cubic-bezier(.22,.68,0,1)'});
    if(step!==1)app.querySelector(step===0?'[name="name"]':'button[type="submit"]').focus();
  }

  const activeAgendas=()=>opening?.meeting?.phase==='completed'?[]:opening?.agendas?.length?opening.agendas:opening?.agenda?[opening.agenda]:[];
  const activeAgenda=()=>activeAgendas().find(a=>a.id===selectedAgenda)||activeAgendas()[0];
  const agendaIdFor=answer=>answer?.agendaId||answer?.agenda?.id||(activeAgendas().length===1?activeAgendas()[0].id:null);
  const inAgenda=answer=>!activeAgenda()||agendaIdFor(answer)===activeAgenda().id;
  const ownAnswers=()=>opening.answers.filter(a=>a.uid===state.user.uid&&inAgenda(a));
  function chooseAgenda(id){
    if(!activeAgendas().some(a=>a.id===id))return;
    selectedAgenda=id;firstDraft=null;
    selectedProposal=ownAnswers().length?(ownAnswers()[0].proposalId||''):Object.keys(proposalDrafts).find(key=>inAgenda(proposalDrafts[key]))??(!opening.answers.some(a=>a.uid===state.user.uid&&!a.proposalId)&&!proposalDrafts['']?'':crypto.randomUUID());
  }
  function renderAgendaTabs(){
    const agendas=activeAgendas();if(!agendas.length)return '';
    return `<nav class="preparation-agendas agenda-rail" aria-label="${t('함께 준비할 안건')}"><h4>${t('이번에 준비할 안건')}</h4>${agendas.map(a=>{
      // My preparations for this agenda (shared ones count for everyone): a Linear-style status circle and how many I wrote.
      const mine=opening.preparations?(opening.preparations).filter(p=>p.agendaId===a.id&&(p.shared||p.uid===state.user.uid)).map(p=>p.stage==='ready'&&!p.missingRequired):opening.answers.filter(x=>x.uid===state.user.uid&&agendaIdFor(x)===a.id).map(x=>x.preparation?.stage==='ready');
      const ready=mine.filter(Boolean).length,status=ready?'is-ready':mine.length?'is-started':'is-empty',look=DISCUSSION_LOOKS[discussionLook(a)]||DISCUSSION_LOOKS['problem-definition'];
      const label=mine.length?t('준비 완료 {ready}개, 작성 {count}개',{ready,count:mine.length}):t('아직 작성하지 않았어요');
      return `<div class="agenda-rail-row"><button type="button" class="agenda-rail-item discussion-look-${esc(discussionLook(a))}" aria-current="${activeAgenda()?.id===a.id?'page':'false'}" data-workspace-action="preparation-agenda" data-id="${esc(a.id)}"><span class="agenda-rail-glyph" aria-hidden="true">${icon(look.icon)}</span><span class="agenda-rail-body"><strong>${esc(t(a.title))}</strong>${a.source?`<span>${esc(nodeTitle(a.source))}</span>`:''}</span><span class="agenda-rail-status ${status}" role="img" aria-label="${esc(label)}" title="${esc(label)}">${icon('check')}${mine.length?`<b>${mine.length}</b>`:''}</span></button>${agendas.length>1?`<button type="button" class="agenda-rail-remove" data-workspace-action="agenda-drop" data-id="${esc(a.id)}" aria-label="${t('{title} 안건 빼기',{title:t(a.title)})}">${icon('close')}</button>`:''}</div>`;}).join('')}</nav>${agendaDropDialog()}`;
  }
  function ensureFirstDraft(){
    const prefix=`teamflow.first-purpose.${state.user.uid}.${project.id}${opening?.roundId?'.'+opening.roundId:''}`;
    if(!proposalsLoaded){
      proposalsLoaded=true;try{const index=JSON.parse(globalThis.localStorage?.getItem(`teamflow.first-proposals.${state.user.uid}.${project.id}${opening?.roundId?'.'+opening.roundId:''}`)||'null');for(const id of index?.ids||[]){if(id!==''&&!/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(id))continue;const saved=opening.answers.find(a=>a.uid===state.user.uid&&(a.proposalId||'')===id),cached=JSON.parse(globalThis.localStorage?.getItem(prefix+(id?'.'+id:''))||'null'),agenda=activeAgendas().find(a=>a.id===(saved?.agendaId||cached?.agendaId))||activeAgenda();proposalDrafts[id]=firstSessionDraft(saved,cached,project.projectType==='problem-solving',agenda);if(agenda)proposalDrafts[id].agendaId=agenda.id;}if(activeAgendas().some(a=>a.id===index?.agenda))selectedAgenda=index.agenda;if(Object.hasOwn(proposalDrafts,index?.active))selectedProposal=index.active;}catch{}
    }
    let own=opening.answers.find(a=>a.uid===state.user.uid&&(a.proposalId||'')===selectedProposal);
    if(activeAgenda()&&(own&&!inAgenda(own)||proposalDrafts[selectedProposal]&&!inAgenda(proposalDrafts[selectedProposal]))){chooseAgenda(activeAgenda().id);own=opening.answers.find(a=>a.uid===state.user.uid&&(a.proposalId||'')===selectedProposal);}
    const draftKey=prefix+(selectedProposal?'.'+selectedProposal:'');
    if(!firstDraft&&proposalDrafts[selectedProposal])firstDraft=proposalDrafts[selectedProposal];
    if(!firstDraft){let cached;try{cached=JSON.parse(globalThis.localStorage?.getItem(draftKey)||(!selectedProposal&&globalThis.localStorage?.getItem(`teamflow.first.${state.user.uid}.${project.id}${opening?.roundId?'.'+opening.roundId:''}`))||'null');}catch{}firstDraft=firstSessionDraft(own,cached,project.projectType==='problem-solving',activeAgenda());}
    if(activeAgenda())firstDraft.agendaId=activeAgenda().id;
    return firstDraft;
  }
  // Each agenda's own answer: the one already saved, else its draft, else a new slot ('' first, as the single form uses).
  function agendaSlots(){
    const prefix=`teamflow.first-purpose.${state.user.uid}.${project.id}${opening?.roundId?'.'+opening.roundId:''}`,mine=opening.answers.filter(a=>a.uid===state.user.uid);
    return activeAgendas().map(agenda=>{
      if(sharedPreparation(agenda))return {id:'shared:'+agenda.id,agenda,shared:true,draft:{stage:opening.collaborations?.find(a=>a.agendaId===agenda.id)?.preparation.stage||'write'}};
      const own=mine.find(a=>agendaIdFor(a)===agenda.id);let id=own?own.proposalId||'':Object.keys(proposalDrafts).find(key=>proposalDrafts[key]?.agendaId===agenda.id);
      if(id===undefined)id=mine.some(a=>!a.proposalId)||Object.hasOwn(proposalDrafts,'')?crypto.randomUUID():'';
      if(!proposalDrafts[id]){let cached;try{cached=JSON.parse(globalThis.localStorage?.getItem(prefix+(id?'.'+id:''))||'null');}catch{}proposalDrafts[id]=firstSessionDraft(own,cached,project.projectType==='problem-solving',agenda);}
      proposalDrafts[id].agendaId=agenda.id;return {id,agenda,draft:proposalDrafts[id]};
    });
  }
  function agendaFormsActions(){
    const slots=agendaSlots(),at=slots.findIndex(s=>s.agenda.id===activeAgenda()?.id),ready=slots[at]?.draft.stage==='ready';
    return `<footer class="agenda-forms-actions" data-agenda-forms-actions>${slots.length>1?`<button type="button" class="text" data-workspace-action="preparation-prev" ${at>0?'':'disabled'}>${icon('back')} ${t('이전 안건')}</button>`:''}${slots[at]?.shared?'':ready?`<button type="button" data-workspace-action="agendas-edit">${t('수정하기')}</button>`:`<button type="button" class="primary" data-workspace-action="agendas-finish">${t('이 안건 준비 마치기')} ${icon('check')}</button>`}${slots.length>1?`<button type="button" class="text" data-workspace-action="preparation-next" ${at<slots.length-1?'':'disabled'}>${t('다음 안건')} ${icon('next')}</button>`:''}</footer>`;
  }
  // The round's agendas as tabs along the top, like browser tabs: a tab jumps to its questions, and the owner closes one with the small ×.
  function renderAgendaStrip(){
    const agendas=activeAgendas(),owner=!!state.user;
    return `<nav class="agenda-strip" aria-label="${t('이번에 준비할 안건')}"><ol>${agendas.map((a,i)=>`<li class="agenda-tab"><button type="button" class="agenda-tab-title" aria-current="${activeAgenda()?.id===a.id}" data-workspace-action="agenda-jump" data-id="${i}"><span>${i+1}</span>${esc(isSolutionTopology(a.topology)?nodeTitle(a.source):t(a.title))}</button>${owner&&agendas.length>1?`<button type="button" class="agenda-tab-close" data-workspace-action="agenda-drop" data-id="${esc(a.id)}" aria-label="${t('{title} 안건 빼기',{title:t(a.title)})}" title="${t('안건 빼기')}">${icon('close')}</button>`:''}</li>`).join('')}</ol></nav>${agendaDropDialog()}`;
  }
  function agendaDropDialog(){const dropping=activeAgendas().find(a=>a.id===agendaDropping);return dropping?`<dialog class="remove-dialog" data-remove-dialog data-cancel="agenda-drop-cancel" aria-labelledby="agenda-drop-title"><h3 id="agenda-drop-title">${t('이 안건을 뺄까요?')}</h3><div class="cloud-map-node static-node agenda-card-preview"><span>${icon('session')} ${esc(t(dropping.title))}</span>${dropping.source?`<strong>${esc(nodeTitle(dropping.source))}</strong>`:''}</div><footer><button type="button" autofocus data-workspace-action="agenda-drop-cancel">${t('취소')}</button><button type="button" class="danger" data-workspace-action="agenda-drop-confirm" data-id="${esc(dropping.id)}">${t('빼기')}</button></footer></dialog>`:'';}
  // A verification agenda carries the schedule as it was when picked (older agendas kept one deadline and free text).
  const constraintContext=a=>a?.constraints&&scheduleLines(a.constraints).length?`<aside class="discussion-constraints"><strong>${t('제약조건')}</strong>${scheduleLines(a.constraints).map(line=>`<p>${esc(line)}</p>`).join('')}</aside>`:'';
  function renderAgendaForms(){
    const slots=agendaSlots(),slot=slots.find(s=>s.agenda.id===activeAgenda()?.id)||slots[0],i=slots.indexOf(slot);
    return `<div class="agenda-forms"><section class="agenda-form">${isSolutionTopology(slot.agenda.topology)?'':renderAgendaContext(slot.agenda,{t,esc,icon},i+1)}${constraintContext(slot.agenda)}${agendaScopeButton(slot.agenda)}${slot.shared?'<div data-shared-preparation></div>':`<div data-first-session data-proposal="${esc(slot.id)}"></div>`}</section>${agendaFormsActions()}</div>`;
  }
  // Each agenda has its own cached draft and form; changing tabs never reuses another agenda's fields.
  let formControllers=[];
  const agendaScopeButton=card=>card?`<header class="preparation-toolbar"><strong>${t('팀이 함께 준비해요')}</strong><div>${!!state.user?`<button type="button" class="text" data-workspace-action="meeting-agendas">${t('안건 바꾸기')}</button>`:''}${!!state.user&&Object.keys(card.modes||{}).length>1?`<button type="button" class="text agenda-scope-edit" data-workspace-action="agenda-scope" data-id="${esc(card.id)}">${icon('settings')} ${t('준비 범위')}</button>`:''}</div></header>`:'';
  // 준비 방식 (D221): the owner picks, before the meeting, whether members answer the 문제정의 questions like a survey or write a mind map.
  // Existing mind-map drafts retain their saved method; new preparations offer only the survey.
  const methodChoice=card=>isProblemTopology(card.topology)&&!card.rebuts?`<input type="hidden" name="prep-method" value="${esc(card.method||'form')}">`:'';
  function openAgendaScope(card){
    const roles=Object.keys(card.modes),dialog=document.createElement('dialog');dialog.className='scope-dialog';dialog.innerHTML=`<form><header><h3>${t('준비 범위')}</h3><button type="button" class="icon-button" data-close aria-label="${t('닫기')}">${icon('close')}</button></header><div class="scope-mode-guide">${scopeModes.map(mode=>`<div><strong>${icon(mode.icon)} ${t(mode.label)}</strong><p>${t(mode.id==='required'?'입력해야 준비를 마칠 수 있어요.':'적으면 좋지만 비워도 괜찮아요.')}</p></div>`).join('')}</div>${methodChoice(card)}<ul class="scope-dialog-list">${roles.map((role,i)=>`<li><strong id="agenda-scope-${esc(role)}">${t(NODE_TYPES.nodes[role]?.label||role)}</strong>${i===0?`<span class="scope-required">${icon('check')} ${t('필수')}</span><input type="hidden" name="${esc(role)}" value="required">`:`<div class="requirement-segment" role="radiogroup" aria-labelledby="agenda-scope-${esc(role)}"><span class="requirement-pill" aria-hidden="true"></span>${scopeModes.map(mode=>`<label class="requirement-choice mode-${mode.id}"><input type="radio" name="${esc(role)}" value="${mode.id}" ${card.modes[role]===mode.id?'checked':''}><span>${icon(mode.icon)}<b>${t(mode.label)}</b></span></label>`).join('')}</div>`}</li>`).join('')}</ul><p role="alert" data-error></p><footer><button type="button" data-close>${t('취소')}</button><button class="primary" type="submit">${t('적용')}</button></footer></form>`;app.append(dialog);dialog.showModal();dialog.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click',()=>dialog.close()));dialog.addEventListener('close',()=>dialog.remove());
    dialog.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const modes=Object.fromEntries(roles.map((r,i)=>[r,i===0?'required':dialog.querySelector(`input[name="${r}"]:checked`).value])),method=dialog.querySelector('input[name="prep-method"]:checked')?.value;dialog.querySelector('[type=submit]').disabled=true;try{await formControllers[0]?.flush?.();const result=await call('agendas.scope',{projectId:project.id,cardId:card.id,modes,...(method?{method}:{}),expectedRevision:opening.plan?.revision||0});for(const key of ['plan','agenda','agendas','requirements'])if(result[key])opening[key]=result[key];dialog.close();renderProject();}catch(error){dialog.querySelector('[data-error]').textContent=errorText(error);dialog.querySelector('[type=submit]').disabled=false;}});
  }
  // The current preparation is one document the team writes together (해결법 구체화, or a mind map, D222).
  const sharedHere=()=>{const a=activeAgenda();return a?sharedPreparation(a):project.projectType==='problem-solving'&&!activeAgendas().length&&sharedPreparation(null,opening?.requirements);};
  function bindFirstSession(){
    formControllers=[];
    if(sharedHere()){firstDraft=null;formControllers.push(bindCollaboration(app.querySelector(activeAgenda()?'[data-shared-preparation]':'[data-first-session]'),activeAgenda()||null));return;}
    if(activeAgendas().length>1){const slots=agendaSlots(),slot=slots.find(s=>s.agenda.id===activeAgenda()?.id)||slots[0];firstDraft=slot.draft;selectedProposal=slot.id;formControllers.push(bindForm(app.querySelector(`[data-first-session][data-proposal="${slot.id}"]`),slot.id,slot.agenda,slot.draft,false));return;}
    ensureFirstDraft();formControllers.push(bindForm(app.querySelector('[data-first-session]'),selectedProposal,activeAgenda(),firstDraft,true));
  }
  // No form on screen (a meeting is running in the 논의 tab) binds nothing; keep only real controllers so checks like
  // the live refresh's dirty() never meet an empty slot.
  const bindFirstSessionForms=()=>{bindFirstSession();formControllers=formControllers.filter(Boolean);};
  // A shared preparation counts as one answer, a mind map as one per idea (the same keys the server starts a meeting with).
  const sharedEntries=answer=>(answer.preparation.ideas?answer.preparation.ideas.map(i=>({proposalId:`${answer.proposalId}-${i.id}`,stage:i.preparation.stage})):[{proposalId:answer.proposalId,stage:answer.preparation.stage}]).map(p=>({uid:'team',shared:true,...p,...(answer.agendaId?{agendaId:answer.agendaId}:{}),revision:answer.revision}));
  // Adds a related material to an idea of the shared mind map; it is saved with the idea (D225).
  const pickMaterial=target=>new Promise(resolve=>{
    const dialog=document.createElement('dialog');let picked=null;dialog.className='source-editor';dialog.setAttribute('aria-label',t('관련 자료 추가'));dialog.innerHTML=`<header><h3>${t('관련 자료 추가')}</h3><button type="button" class="icon-button" data-evidence-close aria-label="${t('닫기')}">${icon('close')}</button></header><p class="evidence-target">${esc(target.content)}</p><div data-evidence-form></div>`;app.append(dialog);dialog.showModal();dialog.querySelector('[data-evidence-close]').addEventListener('click',()=>dialog.close());
    const d=formDraft(null,null,{role:'evidence'});d.materials=[{text:'',blocks:[]}];
    const editor=mountPreparationForm(dialog.querySelector('[data-evidence-form]'),d,{t,esc,icon,sourceMode:true,agenda:{role:'evidence'},classify:classifyEvidence,linkPreview,targets:[target],upload:file=>uploadProjectFile(project.id,file),imageUrl:projectFileUrl,rendered:loadImages,save:async input=>{picked=input.preparation.materials?.[0]||null;if(!picked)throw Error(t('자료를 넣어 주세요.'));dialog.close();return {answer:{revision:1}};}});
    dialog.addEventListener('close',()=>{editor?.dispose?.();dialog.remove();resolve(picked);});
  });
  function bindCollaboration(root,agenda){
    const id=project.id,version=epoch,uid=state.user.uid,roundId=opening.roundId,key=agenda?.id||'',answer=opening.collaborations?.find(a=>(a.agendaId||'')===key);
    const update=(answer,result={})=>{if(version!==epoch||project?.id!==id)return;opening.collaborations=[...(opening.collaborations||[]).filter(a=>(a.agendaId||'')!==key),answer];opening.preparations=[...(opening.preparations||[]).filter(a=>!a.shared||(a.agendaId||'')!==key),...sharedEntries(answer)];if(result.meeting)opening.meeting=result.meeting;if(result.plan)opening.plan=result.plan;const entry=app.querySelector('[data-meeting-entry]');if(entry)entry.outerHTML=renderMeetingEntry();const actions=app.querySelector('[data-agenda-forms-actions]');if(actions)actions.outerHTML=agendaFormsActions();};
    const guard=()=>{if(version!==epoch||project?.id!==id||state.user?.uid!==uid)throw Error(t('계정이 변경되었습니다. 다시 열어 주세요.'));};
    const save=async input=>{guard();const result=await call('elaborations.save',{projectId:id,roundId,...(agenda?{agendaId:agenda.id}:{}),...input});guard();return result;};
    const pull=async()=>{guard();const result=await call('projects.get',{projectId:id});guard();return result.opening.collaborations?.find(a=>(a.agendaId||'')===key);};
    // A mind map is written by the whole team in one map (D222).
    if(!agenda||agenda.method==='mindmap')return mountMethodPreparation(root,formDraft(answer,null,agenda||undefined),{t,esc,icon,agenda:agenda||undefined,requirements:opening.requirements,detect:input=>call('preparation.detect',{projectId:id,...input}),extract:input=>call('preparation.extract',{projectId:id,...input}),needsSummary:items=>call('preparation.needsSummary',{projectId:id,items}),addMaterial:pickMaterial,save,shared:{answer,pull,changed:update}});
    return mountSharedPreparation(root,{agenda,answer,legacy:ownAnswers().filter(a=>a.agendaId===agenda.id),cacheKey:`teamflow.shared.${uid}.${id}.${roundId}.${agenda.id}`,t,esc,icon,classify:classifyEvidence,linkPreview,resources:opening.resources||[],reusableNodes:sharedGraph(opening,project.projectType).nodes,links:preparationLinks(agenda),preview:(el,input,choice)=>mountPreparationPreview(el,input,agenda,choice),rendered:loadImages,upload:file=>uploadProjectFile(id,file),imageUrl:projectFileUrl,
      save,pull,changed:update});
  }
  function bindForm(root,editorProposal,editorAgenda,draft,single){
    const draftKey=`teamflow.first-purpose.${state.user.uid}.${project.id}${opening?.roundId?'.'+opening.roundId:''}${editorProposal?'.'+editorProposal:''}`;
    const editorEpoch=epoch,editorUid=state.user.uid,editorRound=opening.roundId||null;
    const send=async(action,input)=>{
      const result=await call(action,{projectId:project.id,roundId:editorRound,...(editorAgenda?{agendaId:editorAgenda.id}:{}),...(editorProposal?{proposalId:editorProposal}:{}),...input});
      if(editorEpoch!==epoch||state.user?.uid!==editorUid)throw new Error(t('계정이 변경되었습니다. 다시 열어 주세요.'));
      opening.answers=opening.answers.filter(a=>a.uid!==editorUid||(a.proposalId||'')!==editorProposal).concat({uid:editorUid,...(editorAgenda?{agendaId:editorAgenda.id,agenda:editorAgenda}:{}),...(editorProposal?{proposalId:editorProposal}:{}),...result.answer});
      opening.preparations=(opening.preparations||[]).filter(p=>p.uid!==editorUid||(p.proposalId||'')!==editorProposal).concat({uid:editorUid,...(editorAgenda?{agendaId:editorAgenda.id,agenda:editorAgenda}:{}),...(editorProposal?{proposalId:editorProposal}:{}),stage:result.answer.preparation?.stage||'write',revision:result.answer.revision});
      if(result.meeting)opening.meeting=result.meeting;if(result.plan)opening.plan=result.plan;
      if(result.mapping)opening.mappings=[...(opening.mappings||[]).filter(m=>m.id!==result.mapping.id),result.mapping];
      const entry=app.querySelector('[data-meeting-entry]');if(entry)entry.outerHTML=renderMeetingEntry();
      return result;
    };
    return mountFirstSession(root,draft,{summarize:items=>call('preparation.summarize',{projectId:project.id,items}),needsSummary:items=>call('preparation.needsSummary',{projectId:project.id,items}),classify:classifyEvidence,linkPreview,categoryChange:saveEvidenceCategory,t,icon,esc,question:personalQuestion(opening.requirements),offerForm:project.projectType==='problem-solving',requirements:editorAgenda?{items:{[editorAgenda.role]:'required'}}:opening.requirements,canEditScope:!!state.user&&!editorAgenda,agenda:editorAgenda,links:preparationLinks(editorAgenda),resources:opening.resources||[],reusableNodes:sharedGraph(opening,project.projectType).nodes,rendered:loadImages,preview:(el,input,choice)=>mountPreparationPreview(el,input,editorAgenda,choice),upload:file=>uploadProjectFile(project.id,file),imageUrl:projectFileUrl,footer:single,
      remember:draft=>{proposalDrafts[editorProposal]=draft;const actions=app.querySelector('[data-agenda-forms-actions]');if(actions&&!draft.busy)actions.outerHTML=agendaFormsActions();const list=app.querySelector('[data-proposals]');if(list)list.outerHTML=renderProposals();const tabs=app.querySelector('.preparation-agendas');if(tabs)tabs.outerHTML=renderAgendaTabs();const flow=app.querySelector('[data-discussion-flow]');if(flow&&flow.dataset.stage!==String(discussionStage())){flow.dataset.stage=String(discussionStage());flow.innerHTML=discussionFlow();}const entry=app.querySelector('[data-meeting-entry]');if(entry&&!draft.busy)entry.outerHTML=renderMeetingEntry();try{globalThis.localStorage?.setItem(draftKey,JSON.stringify({...draft,busy:false,pen:null}));globalThis.localStorage?.setItem(`teamflow.first-proposals.${state.user.uid}.${project.id}${opening?.roundId?'.'+opening.roundId:''}`,JSON.stringify({ids:Object.keys(proposalDrafts),active:single?editorProposal:selectedProposal,agenda:activeAgenda()?.id||null}));}catch{const status=app.querySelector('[data-first-status]');if(status)status.textContent=t('작성 중인 내용을 이 브라우저에 저장할 수 없습니다.');}},
      addAnother:(options={})=>{const pending=options.fresh?undefined:Object.entries(proposalDrafts).find(([id,d])=>id!==selectedProposal&&inAgenda(d)&&d.stage!=='ready')?.[0]??ownAnswers().find(a=>(a.proposalId||'')!==selectedProposal&&a.preparation?.stage!=='ready')?.proposalId;selectedProposal=pending??crypto.randomUUID();firstDraft=null;renderProject();},
      save:input=>send('projects.answer',input).catch(error=>{throw new Error(errorText(error));}),
      goMap:()=>{projectTab='ideas';globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=ideas`);renderProject();}
    });
  }
  const planning=()=>opening?.meeting?.phase!=='active'&&(planningAgenda||opening?.phase==='planning'||opening?.meeting?.phase==='completed');
  function discussionStage(){
    // Writing and highlighting one's own answer are "준비하기"; a finished preparation waits for the meeting.
    return planning()||opening?.phase==='preparing'||editingRequirements?0:opening?.meeting?.phase==='active'&&!meetingPreparing?(opening.meeting.phase==='completed'||meetingConfirming?3:2):1;
  }
  function discussionFlow(){
    const current=discussionStage(),steps=[['session','안건 정하기'],['edit','준비하기'],['subject','회의하기'],['map','마무리']].filter((_,i)=>i<3||opening?.phase!=='preparing');
    return `<ol aria-label="${t('논의 흐름')}">${steps.map(([symbol,label],i)=>`<li class="discussion-flow-node ${i<current?'is-past':''}" ${i===current?'aria-current="step"':''}><span class="discussion-flow-icon">${icon(i<current?'check':symbol)}</span><span class="discussion-flow-text"><strong>${t(label)}</strong>${i===2&&current===1&&!editingRequirements?renderMeetingEntry():''}</span></li>`).join('')}</ol>${current===1&&!editingRequirements?renderAgendaTabs():''}`;
  }
  // 논의 without 안건 정하기 and 준비하기 (2026-11-19, user: "안건 정하기와 준비하기도 ... 잠깐 빼둘까", "지금 처리해야 할 이슈들
  // 한 번에 쭉 보면서 회의하고 ... 딱딱 결정을 내고 이어나가게"): outside a meeting the tab lists everything to handle now and
  // starts the meeting in one press. The deck and preparation screens are only hidden (their code and data stay).
  // 회의록 정리 is remembered per meeting (nodify-view.mjs store key), so its picks are read with the same key.
  const nodifyScope=()=>`${project.id}:${opening?.meeting?.id||''}`;
  const lobbyFlow=()=>!classicDiscussion&&!!opening&&(project.projectType==='problem-solving'||opening.schema==='purpose-v1');
  // What this meeting put on the map with 정하기 (map.decide stamps the meeting), for the wrap-up.
  const decidedHere=meeting=>Object.values(opening?.map?.nodes||{}).filter(n=>n.meetingId===meeting?.id&&n.topic&&!opening.map?.removals?.[n.id]).map(n=>({label:t(NODE_TYPES.nodes[n.role]?.label||n.role),content:opening.map?.edits?.[n.id]?.content??n.content}));
  const lobbyMode=()=>!classicDiscussion&&!!opening&&(project.projectType==='problem-solving'||opening.schema==='purpose-v1')&&opening.meeting?.phase!=='active';
  // 해결법 고르기 (2026-11-19, user: "해결법 2개다 어쩌구를 왜 아이디어 맵에서 이야기하고 있냐?"): choosing among several
  // 해결법 is a decision, so it is a topic here, not a notice on the map.
  const solutionPick=()=>{const n=sharedGraph(opening,project.projectType).nodes.filter(x=>!x.temporary&&!x.rejectedPreview&&(x.span?.label||x.role)==='solution'&&x.kind!=='memo').length;return n>1&&!Object.keys(opening?.map?.alternatives?.solutions||{}).length?{id:'pick-solution',title:'해결법 고르기',question:t('해결법이 {n}개예요. 어떤 해결법으로 갈지 정해요. 아이디어 맵에서 해결법 카드를 눌러 고를 수 있어요.',{n})}:null;};
  // One row per topic: cards with the same title about the same text (two identical 해결법 on the map) show once.
  const lobbyTopics=(showAll=false)=>{const cards=agendaCards(opening,project.projectType),pick=solutionPick(),seen=new Set();
    // 발표와 보고서 논리 구성 is not a meeting topic (2026-11-20, user: "발표와 보고서 논리 구성은 논의 탭에서 빼라"); it stays in the
    // 슬라이드 tab. Topics marked 준비할 안건 come first and are never cut off.
    const all=[...(pick?[pick]:[]),...cards.filter(c=>c.recommended),...cards.filter(c=>!c.recommended)].filter(c=>c.action!=='outline').filter(c=>{const k=c.title+'|'+nodeTitle(c.source||'');if(seen.has(k))return false;seen.add(k);return true;});
    // Follow-ups someone asked for (재논의, 확인 필요, 구현 확인 after a 담당자's 구현 끝) wait in the queue; they come next and are
    // never cut off either (2026-11-21).
    const marks=opening?.prepTopics||{},queued=c=>opening?.plan?.choices?.[c.id]==='queued',marked=all.filter(c=>marks[c.id]),follow=all.filter(c=>!marks[c.id]&&queued(c));
    return [...marked,...follow,...all.filter(c=>!marks[c.id]&&!queued(c)).slice(0,showAll?undefined:8)];};
  // Each line in 정할 것 carries what it is: a topic in its discussion's own icon and color (the agenda cards' look),
  // an AI proposal with ✦, an upkeep card with ⚠ (2026-11-19, user: "아이콘이나 색이나 ... 잘 할 줄 알았는데").
  const topicMark=c=>{const look=c.id==='pick-solution'?null:discussionLook(c),glyph=c.id==='pick-solution'?'solution':DISCUSSION_LOOKS[look]?.icon||'session';return `<span class="discussion-mark lobby-mark${look?` discussion-look-${esc(look)}`:' mark-solution'}" aria-hidden="true">${icon(glyph)}</span>`;};
  const workMark=`<span class="discussion-mark lobby-mark mark-ai" aria-hidden="true">${icon('spark')}</span>`,upkeepMark=`<span class="discussion-mark lobby-mark mark-upkeep" aria-hidden="true">${icon('warning')}</span>`;
  function renderPrepTopics(rows){
    if(!rows.length)return '';
    return `<section class="lobby-group prep-agenda-group"><h3>${t('준비할 안건')}</h3>
      <p class="prep-agenda-lead">${t('팀이 미리 살펴보기로 한 질문이에요. 생각이나 자료를 올리면 회의에서 이 안건과 함께 봐요.')}</p>
      <ul class="prep-agenda-list">${rows.map(c=>{
        const rs=topicResults(c),who=[...new Set(rs.map(r=>r.human?members.find(m=>m.uid===r.by)?.name||t('팀원'):r.agent||'AI'))];
        return `<li class="prep-agenda"><div class="prep-agenda-head">${topicMark(c)}<div class="prep-agenda-question">
            <span class="prep-topic-kind">${esc(t(c.title))}</span><strong>${esc(t(c.question||c.title))}</strong>
            ${c.source?`<p>${esc(nodeTitle(c.source))}</p>`:''}
            ${rs.length?`<p class="prep-agenda-status">${t('준비 자료 {n}개',{n:rs.length})} <span>${esc(who.join(', '))}</span></p>`:''}
            ${(opening.work?.research||[]).filter(r=>r.topic===c.id).map(r=>`<p class="prep-research-status">${t(r.seenAt?'AI가 요청을 확인했어요.':'조사 요청을 보냈어요.')}</p>`).join('')}
          </div>
          ${state.user?`<button type="button" class="primary prep-agenda-add" data-workspace-action="prep-write" data-id="${esc(c.id)}">${icon('plus')}${t('준비 추가하기')}</button><button type="button" class="icon-button prep-list-remove" data-workspace-action="topic-mark" data-id="${esc(c.id)}" aria-label="${t('준비 목록에서 빼기')}" title="${t('준비 목록에서 빼기')}">${icon('close')}</button>`:''}</div></li>`;
      }).join('')}</ul>
    </section>`;
  }
  // Pages have no title field (2026-11-20, user: "페이지 제목까진 필요없었는데"); a page is named 페이지 n, AI pages keep theirs.
  const focusPrepWriter=()=>{const area=app.querySelector('textarea[data-prep-write]');(area?.documentWriter||area)?.focus?.();};
  const prepDraft=id=>prepDrafts[id]||={index:0,pages:[{title:'',text:''}]};
  function renderPrepDocument(c,topics){
    const id=esc(c.id),question=t(c.question||c.title),draft=prepDraft(c.id),page=draft.pages[draft.index];
    const queued=(opening.work?.research||[]).find(r=>r.topic===c.id);
    const results=topicResults(c),marks=opening.prepTopics||{},mobile=globalThis.matchMedia?.('(max-width: 800px)').matches;
    const topicEntries=cards=>cards.map(entry=>`<li><button type="button" data-workspace-action="prep-select" data-id="${esc(entry.id)}" ${entry.id===c.id?'aria-current="true"':''}>
      ${topicMark(entry)}<span class="prep-topic-name"><strong>${esc(t(entry.title))}</strong><small>${esc(t(entry.question||entry.source||entry.title))}</small></span>${marks[entry.id]?'':`<span class="prep-topic-add" aria-label="${t('준비할 안건으로')}" title="${t('준비할 안건으로')}">${icon('plus')}</span>`}</button></li>`).join('');
    const others=topics.filter(entry=>!marks[entry.id]);
    return `<section class="prep-workspace" aria-labelledby="prep-document-title">
      <aside class="prep-topic-nav"><details ${mobile?'':'open'}><summary>${t('회의 안건')}</summary>
        <ul aria-label="${t('준비할 안건')}">${topicEntries(topics.filter(entry=>marks[entry.id]))}</ul>
        ${others.length?`<p>${t('이야기할 주제')}</p><ul aria-label="${t('이야기할 주제')}">${topicEntries(others)}</ul>`:''}
      </details></aside>
      <div class="prep-document">
      <header class="prep-document-bar"><button type="button" class="text" data-workspace-action="prep-write" data-id="">${t('안건 목록으로')}</button>
        <button type="button" class="primary" data-workspace-action="prep-save" data-id="${id}">${t('회의 자료로 올리기')}</button></header>
      <div class="prep-document-body">
        <div class="prep-document-kind">${topicMark(c)}<span>${esc(t(c.title))}</span></div>
        <h2 id="prep-document-title">${esc(question)}</h2>
        ${c.source?`<p class="prep-document-context">${esc(nodeTitle(c.source))}</p>`:''}
        <p class="prep-document-status workspace-status" data-workspace-status role="status" hidden></p>
        ${queued?`<div class="ai-request-status">${jobFor('research','research:'+queued.id)?aiJob('research','research:'+queued.id,{ask:'다시 맡기기',action:'prep-research',data:` data-topic="${id}"`}):myRunner()?`<p role="status"><strong>${t('조사 요청이 내 AI를 기다리고 있어요.')}</strong></p>${delegate('내 AI에 맡기기','prep-research',` data-id="${id}"`,'research','research:'+queued.id)}`:`<p role="status"><strong>${t('조사 요청을 보냈어요.')}</strong> ${t('내 AI를 연결하면 바로 조사해요.')}</p><button type="button" data-workspace-action="open-ai-settings">${t('AI 연결 설정')}</button>`}</div>`:''}
<div class="prep-document-row">
        <div class="prep-page-tabs" role="group" aria-label="${t('작성 중인 페이지')}">${draft.pages.map((p,i)=>`<button type="button" data-workspace-action="prep-page" data-page="${i}" aria-pressed="${i===draft.index}">${esc(p.title||t('페이지 {n}',{n:i+1}))}</button>`).join('')}
          <button type="button" class="text prep-page-add" data-workspace-action="prep-page-add" ${draft.pages.length>=12?'disabled':''}>${icon('plus')}${t('페이지 추가')}</button>
        </div>
        <div class="prep-document-tools">
          <label class="button">${icon('file')}${t('파일 올리기')}<input type="file" class="sr-only" data-prep-file="${id}"></label>
          ${!queued?myRunner()?delegate('내 AI에 자료조사 맡기기','prep-research',` data-id="${id}"`):`<button type="button" data-workspace-action="open-ai-settings">${icon('spark')}${t('내 AI 연결하고 자료조사 맡기기')}</button>`:''}
          ${results.some(r=>r.research)?`<a href="#prep-research-results">${t('조사 결과 보기')}</a>`:''}
        </div>
        </div>
        <textarea data-prep-write rows="12" maxlength="20000" aria-label="${t('회의에서 함께 볼 내용')}" placeholder="${t('글을 쓰거나 /로 블록을 골라요.')}">${esc(page.text)}</textarea>
        ${results.length?`<section class="prep-research-results" id="prep-research-results" tabindex="-1"><h3>${t('올라온 자료')}</h3>${results.map(rec=>prepCard(rec)).join('')}</section>`:''}
      </div></div></section>`;
  }
  function judgmentAuthor(n){
    const person=members.find(m=>m.uid===n.uid),name=person?.name||t('팀원');
    return `<span class="judgment-author project-peer-avatar" style="--peer:${esc(peerColor(n.uid,person?.color))}" title="${esc(name)}" aria-label="${esc(name)}">${esc([...name.replace(/\s/g,'')].slice(0,3).join(''))}</span>`;
  }
  function renderLobby(){
    const savedTopics=lobbyTopics(),writing=savedTopics.find(c=>c.id===prepWriting&&opening.prepTopics?.[c.id]);
    if(writing)return renderPrepDocument(writing,lobbyTopics(true));
    const graph=sharedGraph(opening,project.projectType);
    const statusOfNode=n=>isReviewable(n)?judgmentStatus(n,opening.map?.judgments?.[n.id]):'accepted';
    const pending=graph.nodes.filter(n=>!n.temporary&&!n.removed&&nodeRole(n)!=='evidence'&&(n.personal||statusOfNode(n)==='pending'));
    const openQuestions=Object.values(opening.map?.questions||{}).filter(q=>q.status==='open');
    // 비어 있는 타당성 (2026-11-28, user: "비어있는 타당성은 안건 주제 추천으로 그냥 띄워놓자"): a topic for each validity kind the map has none of.
    const have=new Set(graph.nodes.filter(n=>!n.temporary&&!n.removed&&n.content?.trim()).map(nodeRole));
    const missing=[['audience','누가 쓰나요?'],['problem','무엇이 불편한가요?'],['difference','이미 있는 것과 무엇이 다른가요?'],['effect','무엇이 좋아지나요?'],['feasibility','이번에 어디까지 하나요?'],['verification','무엇을 어떻게 확인하나요?']].filter(([r])=>!have.has(r));
    const questionCard=q=>{const target=q.nodeId||q.targetId?graph.nodes.find(n=>n.id===(q.nodeId||q.targetId)):null;
      return `<li class="context-review-card is-question"><header><span class="neighbor-symbol role-${esc(nodeRole(target)||'problem')}" aria-hidden="true">${icon('question')}</span><small>${esc(t(target?NODE_TYPES.nodes[nodeRole(target)]?.label||'열린 질문':'열린 질문'))}</small><div class="review-actions"><button type="button" class="text" data-workspace-action="discussion-open" data-question-id="${esc(q.id)}">${t('회의에서 다루기')}</button></div></header><p class="lobby-question-text">${esc(q.question||q.text||'')}</p>${target?.content?`<p class="lobby-question-target">${esc(nodeTitle(target.content))}</p>`:''}</li>`;};
    const uploadSection=state.user?`<section class="lobby-entry" aria-label="${t('회의록 파일 올리기')}"><label class="lobby-upload-drop" data-lobby-drop><span class="lobby-upload-icon" aria-hidden="true">${icon('file')}</span><span class="lobby-upload-copy"><strong>${t('회의록 파일 올리기')}</strong><small>${t('PDF, DOCX, TXT, MD 파일 (10MB 이하)')}</small></span><input type="file" class="sr-only" data-lobby-meeting-file multiple accept="${MEETING_FILE_ACCEPT}" ${busy?'disabled':''}></label>${demoOn()?`<button type="button" class="demo-shortcut" data-workspace-action="demo-meeting" ${busy?'disabled':''}>${icon('file')} 시연 회의록 넣기</button>`:''}<p class="lobby-import-status" data-lobby-import-status role="status" aria-live="polite" ${lobbyImportStatus?'':'hidden'}>${esc(lobbyImportStatus)}</p><button type="button" class="lobby-start" data-workspace-action="meeting-doc"><span class="lobby-start-icon" aria-hidden="true">${icon('edit')}</span><span><strong>${t('빈 회의 문서 쓰기')}</strong><small>${t('파일 없이 팀이 함께 회의 문서를 적고, 마치면 정한 것을 아이디어 맵에 담아요.')}</small></span>${icon('next')}</button></section>`:'';
    const pendingList=`<section class="lobby-section"><h2>${t('지금 논의가 필요한 결정')}</h2>${demoOn()&&state.user&&pending.length?`<button type="button" class="demo-shortcut" data-workspace-action="demo-confirm-all">${icon('check')} 모두 채택 (시연)</button>`:''}${pending.length||openQuestions.length?`<ul class="context-review-list">${pending.map(n=>`<li class="context-review-card${n.personal?' is-person':''}" data-judgment-row="${esc(n.id)}"><header>${n.personal?judgmentAuthor(n):''}<span class="neighbor-symbol role-${esc(nodeRole(n))}">${icon(NODE_TYPES.nodes[nodeRole(n)]?.icon||'problem')}</span><small>${esc(t(NODE_TYPES.nodes[nodeRole(n)]?.label||'결정'))}</small><div class="review-actions">${judgmentControls(n,statusOfNode(n),{t,esc,editable:!!state.user,review:true})}</div></header>
        <textarea data-inline-judgment="${esc(n.id)}" maxlength="4000" aria-label="${t('결정 내용')}" hidden>${esc(mapDrafts[n.id]??n.content??'')}</textarea>
        ${n.reason?`<div class="review-reason"><small>${t('정한 이유')}</small><article class="markdown-body">${renderMarkdown(n.reason)}</article></div>`:''}
        ${(()=>{const related=[...(n.evidence||[]).map(e=>e.material).filter(Boolean),...graph.nodes.filter(e=>nodeRole(e)==='evidence'&&graph.edges.some(x=>x.from===e.id&&x.to===n.id)).map(e=>e.material).filter(Boolean)];return related.length?`<div class="review-evidence">${related.map(material=>renderMaterials(material,{t,esc,icon})).join('')}</div>`:'';})()}
        <button type="button" class="text review-locate" data-workspace-action="node-locate" data-id="${esc(n.id)}">${icon('link')}${t('연결된 맥락 보기')}</button></li>`).join('')}${openQuestions.map(questionCard).join('')}</ul>`:`<p class="context-review-empty">${t('함께 확인할 새 결정이 없어요.')}</p>`}</section>`;
    const emptySection=missing.length?`<section class="lobby-suggest"><h2>${t('지금 비어 있는 곳')}</h2><div class="lobby-suggest-list">${missing.map(([r,q])=>`<div class="lobby-suggest-card"><span class="neighbor-symbol idea-kind role-${r}" aria-hidden="true">${icon(NODE_TYPES.nodes[r]?.icon||'problem')}</span><span><strong>${esc(t(NODE_TYPES.nodes[r]?.label||r))}</strong><small>${esc(t(q))}</small></span></div>`).join('')}</div></section>`:'';
    return `<section class="context-review">${uploadSection}${pendingList}${emptySection}
    ${removeDialog(pending.find(n=>n.id===mapRemoving))}</section>`;
  }
  function renderDiscussion(){
    // A finished 함께 논의하기 returns to the lobby too (2026-11-28, user: "논의가 끝나고 이게 왜 나오지? 예전 버전의 논의 탭 아님?").
    if(lobbyMode())return renderLobby();
    // In the lobby flow a meeting has no 안건 정하기/준비하기 steps, so the old step rail stays hidden there too (2026-11-20).
    if(lobbyFlow()&&opening?.meeting?.phase==='active'&&!isDiscussion(opening.meeting))return `<section class="project-session-view"><div class="discussion-content">${renderSession()}</div></section>`;
    if(isDiscussion(opening?.meeting)&&opening.meeting.phase==='active')return renderDiscussionWorkspace(opening.meeting,{owner:!!state.user,t,esc,icon});
    if(opening&&opening.meeting?.schema!=='problem-selection-v1'&&!planning()&&opening.phase!=='preparing'&&(project.projectType==='problem-solving'||opening.schema==='purpose-v1')&&!isSolutionTopology(activeAgenda()?.topology))ensureFirstDraft();
    return `<section class="project-session-view"><div class="discussion-layout"><aside class="discussion-flow" data-discussion-flow data-stage="${discussionStage()}">${discussionFlow()}</aside><div class="discussion-content">${renderSession()}</div></div></section>`;
  }

  function renderSession(){
    if(!opening)return info(t('이 프로젝트에는 아직 첫 질문이 없어요.'));
    // While a started meeting is paused to change agendas, the agendas of this round can be dropped here (a written one asks first).
    if(planning())return (opening.meeting?.phase==='preparing'&&!!state.user&&activeAgendas().length?`<section class="agenda-current"><h3>${t('지금 회의 안건')}</h3>${renderAgendaStrip()}</section>`:'')+renderAgendaDeck({projectType:project.projectType,opening,browsing:agendaBrowseAll,recommending:agendaRecommending===project.id,cards:preparationCards(opening,project.projectType),weightsOpen,editing:opening.meeting?.phase==='preparing',choices:opening.plan?.choices,index:agendaIndex,owner:!!state.user,t,esc,icon});
    // A new round starts with the default scope (2026-11-11): members are asked to prepare at once, and the scope can be
    // changed later from the preparation (준비할 내용 바꾸기).
    if(opening.phase==='preparing')return (!!state.user?(Promise.resolve().then(startWithDefaults),`<section class="session-waiting"><h3>${t('준비할 질문을 여는 중이에요')}</h3></section>`):`<section class="session-waiting"><h3>${t('함께 다룰 내용을 정하고 있어요')}</h3><p>${t('함께 생각해 볼 내용이 정해지면 의견을 적을 수 있어요.')}</p><button data-workspace-action="refresh">${t('새로고침')}</button></section>`);
    if(editingRequirements)return renderRequirements();
    if(opening.meeting?.phase==='active'&&!meetingPreparing){const node=meetingGraph(opening.meeting).nodes.find(n=>n.id===meetingSelection);return renderMeeting({meeting:opening.meeting,members,uid:state.user.uid,owner:!!state.user,selected:meetingSelection,...meetingBoard(),memoLinking,memoPickNotice:memoPickNotice(),drafts:meetingDrafts,confirming:meetingConfirming,wrapStep,lobby:lobbyFlow(),decided:decidedHere(opening.meeting),focus:lobbyFlow()?meetingTopicFocus():'',editing:meetingEditing,memoActions:memoActions(node,true),gapAction:gapAction(node),aiList:meetingTopicsList()+(lobbyFlow()?'':meetingAiList())+meetingUpkeepList(),map:meetingConfirming&&wrapStep===2?renderIdeas():'',t,esc,icon});}
    // The first-session navigator already lists the scope and holds the edit button.
    if((project.projectType==='problem-solving'||opening.schema==='purpose-v1')&&(activeAgendas().length>1||sharedPreparation(activeAgenda())))return renderAgendaForms();
    if(project.projectType==='problem-solving'||opening.schema==='purpose-v1')return renderAgendaContext(activeAgenda(),{t,esc,icon})+constraintContext(activeAgenda())+agendaScopeButton(activeAgenda())+renderProposals()+renderOpening();
    const items=preparationItems(opening.requirements);
    return `<section class="session-scope-summary"><header><h3>${t('이번에 준비할 내용')}</h3>${!!state.user?`<button class="text" data-workspace-action="requirements-edit">${icon('edit')} ${t('준비 범위 수정')}</button>`:''}</header><dl>${PREPARATION_MODES.map(mode=>{const labels=PREPARATION_ITEMS.filter(item=>items[item.id]===mode.id).map(item=>t(item.label));return labels.length?`<div><dt><span class="mode-symbol mode-${mode.id}">${mode.symbol}</span> ${t(mode.label)}</dt><dd>${labels.join(' / ')}</dd></div>`:'';}).join('')}</dl></section>${renderOpening()}`;
  }
  function renderProposals(){
    const ids=[...new Set([...(activeAgenda()?[]:['']),...ownAnswers().map(a=>a.proposalId||''),...Object.keys(proposalDrafts).filter(id=>inAgenda(proposalDrafts[id])),selectedProposal])];
    if(ids.length<2)return '';
    return `<nav class="proposal-list" data-proposals role="tablist" aria-label="${t('내가 준비한 안')}">${ids.map((id,i)=>{const saved=opening.answers.find(a=>a.uid===state.user.uid&&(a.proposalId||'')===id),stage=proposalDrafts[id]?.stage||saved?.preparation?.stage;return `<button class="proposal-tab" role="tab" aria-selected="${id===selectedProposal}" data-workspace-action="proposal-select" data-id="${esc(id)}" ${id===selectedProposal?'aria-current="page"':''} title="${t(stage==='ready'?'준비 완료':'작성 중')}"><span>${t('안 {number}',{number:i+1})}</span><i class="proposal-dot ${stage==='ready'?'is-ready':''}" aria-hidden="true"></i><span class="sr-only">${t(stage==='ready'?'준비 완료':'작성 중')}</span></button>`;}).join('')}</nav>`;
  }
  function renderMeetingEntry(){
    if(!opening)return "";
    const people=(opening.meeting?.phase==='completed'?[]:opening.preparations||opening.answers.map(a=>({uid:a.uid,...(a.proposalId?{proposalId:a.proposalId}:{}),stage:a.preparation?.stage||'write',revision:a.revision}))).map(p=>({...p}));
    for(const [id,draft] of Object.entries(proposalDrafts)){const own=people.find(p=>p.uid===state.user.uid&&(p.proposalId||'')===id);if(own&&draft.stage!=='ready')own.stage=draft.stage;}
    for(const id of Object.keys(proposalDrafts))if(!people.some(p=>p.uid===state.user.uid&&(p.proposalId||'')===id))people.push({uid:state.user.uid,...(id?{proposalId:id}:{}),stage:'write',revision:0});
    const ready=people.filter(p=>p.stage==='ready'&&!p.missingRequired),agendas=activeAgendas(),covered=agendas.filter(a=>ready.some(p=>(p.agendaId|| (agendas.length===1?a.id:null))===a.id)).length;
    // Shown under the 회의하기 step of the flow: how many are ready, and starting the meeting as a quiet text button.
    return `<span class="meeting-entry" data-meeting-entry><span class="meeting-ready-count">${agendas.length===0&&!ready.length?'':agendas.length>1?t('{ready}/{total}개 안건 준비 완료',{ready:covered,total:agendas.length}):t('{ready}개 안 준비 완료',{ready:ready.length})}</span>${opening.meeting?.phase==='active'?`<button type="button" class="text" data-workspace-action="meeting-open">${t('회의 계속하기')} ${icon('next')}</button>`:!!state.user?`<button type="button" class="text" data-workspace-action="meeting-start">${t('회의 시작하기')} ${icon('next')}</button>`:''}</span>`;
  }
  const scopeItem=item=>{
    const copy={problem:['해결할 문제','누가 어떤 상황에서 겪는 문제인지 적어요.'],goal:['만들고 싶은 것','만들고 싶은 게임과 핵심 재미를 적어요.'],importance:['현재 불편과 피해','그 문제로 어떤 어려움이 생기는지 살펴봐요.'],effect:['기대하는 변화','해결된 뒤 달라질 모습을 생각해요.'],solution:['해결 아이디어','문제를 풀 방법이나 만들고 싶은 기능을 적어요.']};
    if(project.projectType==='game'&&item.id==='importance')return ['이 게임을 만들고 싶은 이유','팀원들과 이 방향을 선택할 이유를 생각해요.'];
    if(project.projectType==='game'&&item.id==='solution')return ['게임을 만들 방법','아이디어를 게임으로 구현할 방법을 적어요.'];
    return copy[item.id]||[item.label,item.hint||item.reason];
  };
  // What members will see: each asked item as a card with its question (필수 green, 권장 yellow), then what is left out.
  function renderScopePreview(definition,items){
    const shown=definition.filter(item=>item.id!=='evidence'&&!item.retired),by=mode=>shown.filter(item=>items[item.id]===mode),counts=firstModes.map(mode=>by(mode.id).length);
    const card=item=>{const [label]=scopeItem(item),required=items[item.id]==='required';return `<article class="scope-preview-card mode-${items[item.id]}"><header><b>${esc(t(label))}</b><span>${t(required?'필수':'권장')}</span></header>${item.question?`<p>${esc(translateQuestion(item.question,t))}</p>`:''}</article>`;};
    const later=by('later');
    return `<h4>${t('팀원이 받을 질문')}</h4><p class="scope-count" role="status">${t('필수 {required}개 / 권장 {optional}개',{required:counts[0],optional:counts[1]})}${counts[2]?` / ${t('제외 {count}개',{count:counts[2]})}`:''}</p><div class="scope-preview">${[...by('required'),...by('optional')].map(card).join('')}</div>${later.length?`<p class="scope-preview-later mode-later">${t('제외')}: ${later.map(item=>esc(t(scopeItem(item)[0]))).join(', ')}</p>`:''}`;
  }

  let autoStarting=null;
  function startWithDefaults(){
    if(!opening||opening.phase!=='preparing')return;const key=`${project.id}:${opening.roundId||''}:${opening.requirements?.revision||0}`;if(autoStarting===key)return;autoStarting=key;
    const game=project.projectType==='game',definition=game?PREPARATION_ITEMS:formItems(FORM_TOPOLOGY),items=game?preparationItems(opening.requirements):formPreparationItems(opening.requirements,FORM_TOPOLOGY);
    const payload=Object.fromEntries([[definition[0].id,'required'],...definition.filter(item=>!item.locked&&!item.retired&&item.id!=='evidence').map(item=>[item.id,items[item.id]])]);
    const id=project.id,version=epoch;
    call('projects.start',{projectId:id,roundId:opening.roundId||null,items:payload,...(game?{}:{method:opening.requirements?.method||'form'}),expectedRevision:opening.requirements?.revision||0})
      .then(result=>{if(version!==epoch||project?.id!==id)return;opening.requirements=result.requirements;opening.phase=result.phase;opening.question=result.question||openingQuestion(result.requirements.items);renderProject();})
      .catch(()=>{if(version===epoch&&project?.id===id)refresh();});
  }
  function renderRequirements(){
    const definition=project.projectType==='game'?PREPARATION_ITEMS:formItems(FORM_TOPOLOGY),items=scopeItems(requirementsDraft||(project.projectType==='game'?preparationItems(opening.requirements):formPreparationItems(opening.requirements,FORM_TOPOLOGY))),starting=opening.phase==='preparing';
    const modeHints={required:'입력해야 준비를 마칠 수 있어요.',optional:'비워 두어도 준비를 마칠 수 있어요.',later:'이번 준비에서는 묻지 않아요.'},base=definition[0];
    const rows=definition.filter(item=>!item.locked&&!item.retired&&item.id!=='evidence').sort((a,b)=>scopeRank(a.id)-scopeRank(b.id)).map(item=>{const [label,description]=scopeItem(item);return `<li class="scope-row"><div class="scope-item"><strong id="scope-${item.id}">${t(label)}</strong><p>${t(description)}</p></div><div class="requirement-segment" role="radiogroup" aria-labelledby="scope-${item.id}" aria-describedby="scope-mode-help"><span class="requirement-pill" aria-hidden="true"></span>${firstModes.map(mode=>`<label class="requirement-choice mode-${mode.id}"><input type="radio" name="${item.id}" value="${mode.id}" data-preparation-item aria-label="${t(label)} / ${t(mode.label)}" ${items[item.id]===mode.id?'checked':''}><span>${icon(mode.icon)}<b>${t(mode.label)}</b></span></label>`).join('')}</div></li>`;});
    const choices=`<ul class="scope-list">${rows.slice(0,SCOPE_SHOWN).join('')}</ul>`+(rows.length>SCOPE_SHOWN?`<details class="scope-more"><summary>${t('다른 항목 {count}개',{count:rows.length-SCOPE_SHOWN})}</summary><ul class="scope-list">${rows.slice(SCOPE_SHOWN).join('')}</ul></details>`:'');
    return `<form class="session-requirements scope-planner" data-workspace-form="requirements" data-start="${starting}" data-revision="${opening.requirements?.revision||0}"><header class="scope-heading"><h3>${t(starting?'회의 전에, 무엇을 준비할까요?':'준비할 내용 바꾸기')}</h3><p>${t(starting?'팀원들이 각자 제안을 작성하고, 회의에서 함께 비교해요. 먼저 준비할 내용을 정해 주세요.':'팀원들에게 필요한 질문만 남겨 보세요. 오른쪽에서 팀원이 받을 질문을 바로 볼 수 있어요. 작성 중인 내용은 그대로 보관돼요.')}</p></header><div class="scope-layout"><section class="scope-options"><input type="hidden" name="${base.id}" value="required"><h4 class="scope-options-title">${t('함께 준비할 항목')}</h4><div class="scope-mode-guide" id="scope-mode-help">${firstModes.map(mode=>`<div><strong>${icon(mode.icon)} ${t(mode.label)}</strong><p>${t(modeHints[mode.id])}</p></div>`).join('')}</div>${choices}${project.projectType==='problem-solving'?methodChoice({topology:FORM_TOPOLOGY,method:opening.requirements?.method}):''}</section><aside class="scope-overview"><div data-scope-summary>${renderScopePreview(definition,items)}</div><p class="workspace-status" data-workspace-status role="status" hidden></p><footer class="scope-submit">${!starting?`<button type="button" data-workspace-action="requirements-cancel">${t('취소')}</button>`:''}${starting?`<button type="button" class="primary" data-workspace-action="meeting-start">${t('지금 모여서 회의하기')} ${icon('next')}</button><p class="scope-choice-note">${t('바로 정할 것을 함께 봐요. 이야기는 회의 문서에 적어요.')}</p><button type="submit">${t('회의 전에 각자 준비하기')}</button><p class="scope-choice-note">${t('각자 생각을 먼저 모아야 할 때 써요. 답이 모이면 회의에서 함께 비교해요.')}</p>`:`<button type="submit" class="primary">${t('변경 저장')} ${icon('next')}</button><p>${t('새 준비 기준이 팀원들에게 적용돼요.')}</p>`}</footer></aside></div></form>`;
  }
  function renderOpening(){
    if(!opening)return '';
    if(project.projectType==='problem-solving'||opening.schema==='purpose-v1')return '<div data-first-session></div>';
    const own=opening.answers.find(answer=>answer.uid===state.user.uid);
    return `<section class="opening-panel"><span class="home-eyebrow">${t('{type} 프로젝트의 첫 질문',{type:t(projectKind(project.projectType).label)})}</span><h2 id="opening-question">${esc(t(projectKind(project.projectType).question))}</h2><form data-workspace-form="opening" data-revision="${own?.revision||0}"><textarea name="answer" aria-labelledby="opening-question" maxlength="4000" placeholder="${t('처음 떠오른 생각부터 적어 주세요.')}" required>${esc(answerDraft??own?.content??'')}</textarea><p class="workspace-status" data-workspace-status role="status" hidden></p><div class="workspace-form-actions"><button type="submit" class="primary">${t(own?'수정 저장':'첫 생각 남기기')}</button></div></form>${opening.answers.filter(answer=>answer.uid!==state.user.uid).map(answer=>`<article class="opening-answer"><h3>${esc(members.find(member=>member.uid===answer.uid)?.name||t('팀원'))}</h3><p>${esc(answer.content)}</p></article>`).join('')}</section>`;
  }
  function renderPending(){
    // The skeleton shapes come from the boot script in index.html, so a reload and a later load look the same.
    const kind=view==='settings'?'settings':workspaceId?projectTab==='settings'?'project-settings':projectTab:'projects',blocks=globalThis.workspaceSkeleton?.(kind)||'';
    paint(renderPending,view==='settings'?t('설정'):project?.name||t(workspaceId?'':'프로젝트'),`<div class="workspace-skeleton" data-loading-view="${kind}"><span class="sr-only" role="status">${t('불러오는 중…')}</span><div aria-hidden="true">${blocks}</div></div>`,workspaceId?'project':view==='settings'?'settings':'projects',kind==='projects'&&view==='projects'&&!invitation&&!creation?`<button class="home-join" disabled>${icon('subject')} ${t('초대 코드로 참여')}</button>`:'');
  }
  async function refresh() {
    if(formControllers[0]?.flush&&formControllers[0].dirty())try{await formControllers[0].flush();}catch{return;}
    if(projectDataController?.flush&&projectDataController.dirty())try{await projectDataController.flush();}catch{return;}
    const version=++epoch;
    folderConnection?.close();folderConnection=null;localFolder={state:'idle'};lobbyImportStatus='';
    loading=true;
    if(state.error){loading=false;paint(refresh,t('계정'),`<h2>${t('계정을 확인하지 못했습니다.')}</h2><p>${esc(t(state.error))}</p>`);return;}
    if(!state.ready){let signedIn=true;try{if(globalThis.localStorage)signedIn=globalThis.localStorage.getItem('tmgo.signedIn')==='1';}catch{}if(!signedIn&&!workspaceId&&!invitation&&!mcpRequest&&view!=='settings'){loading=false;renderWelcome();}else renderPending();return;}
    if(!state.user)loading=false;
    if(!state.user&&view==='settings'){renderSettings();return;}
    if(!state.user){renderWelcome();return;}
    renderPending();
    try {
      const account=await call('account');if(version!==epoch)return;
      profile=account.profile;setAccountProfile(state.user.uid,profile&&{...profile,color:peerColor(state.user.uid,profile.color)});accountLoaded=true;projects=account.projects;
      if(view==='settings'){if(workspaceId&&profile){const result=await call('projects.get',{projectId:workspaceId});if(version!==epoch)return;if((opening?.roundId||null)!==(result.opening?.roundId||null)){selectedAgenda='';selectedProposal='';proposalDrafts={};proposalsLoaded=false;firstDraft=null;meetingPreparing=false;meetingSelection=null;meetingEditing=null;meetingDrafts={};}project=result.project;members=result.members;opening=result.opening||null;requirementsDraft=null;editingRequirements=false;}loading=false;renderSettings();return;}
      if(!profile||editing){loading=false;renderProfile();return;}
      if(mcpRequest){let preview;try{preview=await call('mcp.request',{requestId:mcpRequest});}catch(error){if(version===epoch){loading=false;paint(renderHome,t('AI 연결'),`<section class="invite-preview"><h2>${t('AI 연결')}</h2><p>${esc(error?.message||t('연결 요청을 찾지 못했어요.'))}</p><a href="./">${t('메인으로')}</a></section>`);}return;}if(version===epoch){loading=false;renderMcpConsent(preview);}return;}
      if(invitation){let preview;try{preview=await call('invites.preview',{code:invitation});}catch(error){if(!INVALID_INVITE.includes(error?.code))throw error;if(version===epoch){loading=false;renderInvalidInvite();}return;}if(version===epoch){loading=false;renderInvite(preview);}return;}
      if(workspaceId){let result;try{result=await call('projects.get',{projectId:workspaceId});}catch(error){if(!UNAVAILABLE_PROJECT.includes(error?.code))throw error;if(version===epoch){loading=false;renderProjectUnavailable();}return;}if(version!==epoch)return;if((opening?.roundId||null)!==(result.opening?.roundId||null)){selectedAgenda='';selectedProposal='';proposalDrafts={};proposalsLoaded=false;firstDraft=null;meetingPreparing=false;meetingSelection=null;meetingEditing=null;meetingDrafts={};}project=result.project;members=result.members;opening=result.opening||null;requirementsDraft=null;editingRequirements=false;loading=false;renderProject();return;}
      loading=false;
      if(creation){renderCreation();return;}
      if(aiIntro){renderAiIntro();return;}
      if(view==='help'){renderHelp();return;}
      renderHome();
    } catch(error) {
      if(version!==epoch)return;loading=false;
      paint(refresh,t('프로젝트'),`<section class="workspace-load-error"><h2>${t('화면을 불러오지 못했습니다.')}</h2><p>${esc(errorText(error))}</p><button data-workspace-action="refresh">${t('다시 시도')}</button><a href="./">${t('내 프로젝트')}</a></section>`);
    }
  }
  function modal() {
    activeDialog='join';
    const d=app.querySelector('#workspace-dialog');
    d.innerHTML=`<form data-workspace-form="join" class="join-form"><div class="workspace-modal-heading"><h2>${t('초대 코드로 참여')}</h2><button type="button" class="icon-button" data-workspace-action="modal-close" aria-label="${t('닫기')}">${icon('close')}</button></div><p class="join-help">${t('팀원에게 받은 초대 코드를 입력하세요.')}</p><label class="sr-only" for="join-code">${t('초대 코드')}</label><input id="join-code" class="join-code" name="code" autocomplete="off" autocapitalize="off" spellcheck="false" required placeholder="${t('초대 코드')}"><p class="workspace-status" data-workspace-status role="status" hidden></p><button type="submit" class="primary join-submit">${t('초대 확인')}</button></form>`;
    d.showModal();
  }
  function renderInviteTools() {
    activeDialog='invite';
    const d=app.querySelector('#workspace-dialog');
    const status=inviteResult?.status||'active',active=status==='active',recover=status==='recover';
    const description={expired:'초대 기간이 지났습니다. 새 코드를 발급해 주세요.',exhausted:'초대 참여 횟수를 모두 사용했습니다. 새 코드를 발급해 주세요.',missing:'아직 사용할 수 있는 초대가 없습니다.',recover:'처음 만든 초대 코드를 입력해 주세요.'};
    d.innerHTML=`<div class="workspace-modal-heading"><h2>${t('팀원 초대')}</h2><button class="icon-button" data-workspace-action="modal-close" aria-label="${t('닫기')}">${icon('close')}</button></div><p class="home-description">${t(active?'코드나 링크를 팀원에게 전달하세요.':description[status])}</p>${active?inviteFields(inviteResult)+'<p class="workspace-status" data-workspace-status role="status" hidden></p>':recover?`<form data-workspace-form="invite-recover"><label>${t('기존 초대 코드')}<input name="code" autocomplete="off" spellcheck="false" minlength="22" maxlength="22" required></label><p class="workspace-status" data-workspace-status role="status" hidden></p><div class="workspace-form-actions"><button class="primary" type="submit">${t('기존 코드 불러오기')}</button></div></form>`:`<p class="workspace-status" data-workspace-status role="status" hidden></p><div class="workspace-form-actions"><button class="primary" data-workspace-action="issue-invite">${t(status==='missing'?'초대 코드 만들기':'초대 재발급')}</button></div>`}`;
    if(!d.open)d.showModal();
  }
  function inviteFields(result){
    const link=new URL(location.pathname,location.origin);link.searchParams.set('invite',result.code);
    const qr=qrcode(0,'M');qr.addData(link.href);qr.make();
    return `<div class="invite-fields"><div class="invite-qr" role="img" aria-label="${t('초대 QR코드')}">${qr.createSvgTag({cellSize:4,margin:16,scalable:true})}</div><label>${t('초대 코드')}<div class="copy-field"><input readonly value="${esc(result.code)}" aria-label="${t('초대 코드')}"><button type="button" data-workspace-action="copy-code" data-value="${esc(result.code)}"><span data-copy-icon>${icon('copy')}</span>${t('복사')}</button></div></label><label>${t('초대 링크')}<div class="copy-field"><input readonly value="${esc(link.href)}" aria-label="${t('초대 링크')}"><button type="button" data-workspace-action="copy-link" data-value="${esc(link.href)}"><span data-copy-icon>${icon('copy')}</span>${t('복사')}</button></div></label><p class="workspace-info">${t('{date}까지 / 최대 {count}명',{date:dateLabel(result.expiresAt),count:result.maxUses})}</p></div>`;
  }
  async function copyValue(button,value){
    try{
      try{await navigator.clipboard.writeText(value);}catch{const area=document.createElement('textarea');area.value=value;area.style.cssText='position:fixed;opacity:0';document.body.append(area);try{area.select();if(!document.execCommand('copy'))throw new Error('Copy failed');}finally{area.remove();}}
      const failed=app.querySelector('[data-workspace-status]');if(failed?.textContent===t('복사하지 못했어요.'))failed.hidden=true;
      const symbol=button.querySelector('[data-copy-icon]');if(!symbol)return;symbol.innerHTML=icon('check');button.classList.add('is-copied');clearTimeout(button.copyTimer);button.copyTimer=setTimeout(()=>{symbol.innerHTML=icon('copy');button.classList.remove('is-copied');},1200);
    }catch{message(t('복사하지 못했어요.'));}
  }
  function showIdeaNode(id){
    const graph=sharedGraph(opening,project.projectType);let node=graph.nodes.find(n=>n.id===id);if(!node)return;
    if(nodeRole(node)==='evidence'){const use=graph.edges.find(e=>e.from===id&&!e.memo&&!e.alt);node=graph.nodes.find(n=>n.id===use?.to);if(!node)return;id=node.id;}
    endAdding();mapEditing=null;mapPreview=false;meetingConfirming=false;graphSelection=id;projectTab='ideas';mapView=isValidityJudgment(node)?'validity':'implementation';validityFilter='all';validityKind='all';
    globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=ideas`);renderProject();
    const target=[...app.querySelectorAll('[data-judgment-row]')].find(el=>el.dataset.judgmentRow===id);target?.scrollIntoView?.({block:'center',behavior:'smooth'});
  }
  function saveInlineJudgment(id,text){
    inlineSavePending++;const version=epoch;
    const save=inlineSaveQueue.catch(()=>{}).then(async()=>{
      if(version!==epoch)return false;
      try{if(sharedGraph(opening,project.projectType).nodes.find(n=>n.id===id)?.content===text)return true;const result=await call('map.edit',{projectId:project.id,nodeId:id,text,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0});
        if(version!==epoch)return false;if(result.map)opening.map=result.map;if(result.meeting)opening.meeting=result.meeting;message(t('결정을 저장했어요.'),true);return true;
      }catch(error){if(version===epoch)message(errorText(error));return false;}
    }).finally(()=>{inlineSavePending--;});inlineSaveQueue=save;return save;
  }
  // 판단 추가 (2026-11-28, user: "팝업처럼 나와야지 … 종류도 아이콘이나 색도 없고 … 모든 종류가 다 해결법에 연결되는 것도 아닌데"):
  // a dialog with the 15 kinds as icon buttons in their colors, and as 위 판단 only the judgments this kind can hang under.
  const ADD_KINDS=[['프로젝트',['audience','problem','solution','difference','effect','feasibility','verification','result']],['구현',['feature','screen','data','mechanism','technology','rule','issue']]];
  function showManualJudgment(role=null){
    if(app.querySelector('dialog.manual-judgment-dialog'))return;
    const graph=sharedGraph(opening,project.projectType),draft=dataDrafts.manualJudgment||={role:'problem',parent:'',text:''};if(role)draft.role=role;
    const dialog=document.createElement('dialog');dialog.className='manual-judgment-dialog';dialog.setAttribute('aria-label',t('결정 추가'));
    const kindButtons=ADD_KINDS.map(([group,roles])=>`<fieldset class="manual-kind-group"><legend>${esc(t(group))}</legend>${roles.map(r=>`<button type="button" class="manual-kind" data-kind="${r}" aria-pressed="${draft.role===r}"><span class="neighbor-symbol idea-kind role-${r}" aria-hidden="true">${icon(NODE_TYPES.nodes[r]?.icon||'problem')}</span>${esc(t(NODE_TYPES.nodes[r]?.label||r))}</button>`).join('')}</fieldset>`).join('');
    dialog.innerHTML=`<form class="manual-judgment"><header><h3>${t('결정 추가')}</h3><button type="button" class="icon-button" data-cancel-judgment aria-label="${t('닫기')}">${icon('close')}</button></header><div class="manual-kinds">${kindButtons}</div><label class="manual-parent" data-parent-field>${t('위 결정')}<select name="parent"></select></label><textarea data-manual-judgment-text name="text" maxlength="4000" aria-label="${t('새 결정 내용')}" placeholder="${t('팀 맥락에 남길 결정을 적으세요.')}">${esc(draft.text)}</textarea><p role="alert" data-manual-error></p><footer><button type="button" data-cancel-judgment>${t('취소')}</button><button class="primary" type="submit">${icon('plus')} ${t('추가')}</button></footer></form>`;
    app.append(dialog);const form=dialog.querySelector('form'),writer=mountDocumentWriters(form,{t,esc,icon,selector:'textarea[data-manual-judgment-text]'});
    const parents=()=>{const select=form.elements.parent,options=graph.nodes.filter(n=>!n.temporary&&!n.removed&&n.content?.trim()&&additionPlan(graph,{mode:'append',from:n.id,role:draft.role}));
      const scoped=draft.role==='rule';select.required=scoped;
      select.innerHTML=`<option value="">${t(scoped?'연결할 결정을 선택하세요':'잇지 않고 추가')}</option>`+options.map(n=>`<option value="${esc(n.id)}"${n.id===draft.parent?' selected':''}>${esc(t(n.label||NODE_TYPES.nodes[nodeRole(n)]?.label||'결정'))} / ${esc(nodeTitle(n.content))}</option>`).join('');
      if(!options.some(n=>n.id===draft.parent))draft.parent=scoped&&options.length===1?options[0].id:'';select.value=draft.parent;form.querySelector('[data-parent-field]').hidden=!scoped&&!options.length;};parents();
    form.addEventListener('click',e=>{const k=e.target.closest('[data-kind]');if(!k)return;draft.role=k.dataset.kind;for(const b of form.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b===k));parents();});
    form.addEventListener('input',e=>{if(e.target.name)draft[e.target.name]=e.target.value;});form.elements.parent.addEventListener('change',e=>{draft.parent=e.target.value;});
    const close=()=>{writer.dispose();dialog.close();dialog.remove();dataDrafts.manualJudgment=null;};
    const leave=()=>{if(!draft.text.trim()||globalThis.confirm(t('저장하지 않은 변경을 버릴까요?')))close();};
    for(const c of form.querySelectorAll('[data-cancel-judgment]'))c.addEventListener('click',leave);
    dialog.addEventListener('click',e=>{if(e.target===dialog)leave();});
    dialog.addEventListener('cancel',e=>{if(draft.text.trim()&&!globalThis.confirm(t('저장하지 않은 변경을 버릴까요?')))e.preventDefault();else{writer.dispose();dataDrafts.manualJudgment=null;setTimeout(()=>dialog.remove());}});
    form.addEventListener('submit',async e=>{e.preventDefault();e.stopPropagation();if(!draft.text.trim())return;const button=form.querySelector('[type="submit"]');button.disabled=true;
      try{const result=await call('map.add',{projectId:project.id,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0,mode:draft.parent?'append':'root',...(draft.parent?{nodeId:draft.parent}:{}),role:draft.role,texts:[draft.text]});opening.map=result.map;close();renderProject();}
      catch(error){form.querySelector('[data-manual-error]').textContent=errorText(error);button.disabled=false;}
    });formControllers.push({dispose:()=>{writer.dispose();dialog.remove();},dirty:()=>!!draft.text.trim()});dialog.showModal();form.querySelector('textarea').documentWriter?.focus();
  }
  // 출처 (2026-11-28, user: "그냥 그 당시에 뭐였는지, 지금 뭔지만 담백하게 보여줘야지", "X 안 눌러도 배경 누르면 나가게"): the 회의록 tab says
  // what the meeting decided then and what the map says now, nothing to edit; the AI 자료 tab lists the work records naming it.
  function openJudgmentSource(id,tab='meeting'){
    const graph=sharedGraph(opening,project.projectType),node=graph.nodes.find(n=>n.id===id);if(!node)return;
    const meetingId=node.meetingId||node.source?.meetingId,meeting=(opening?.history||[]).find(m=>m.id===meetingId)||(opening?.meeting?.id===meetingId?opening.meeting:null);
    // The decision's record, newest first (history.mjs decisionHistory): meetings that set or changed it, then edits and states.
    const now=String(node.content||'').trim(),entries=decisionHistory(node,{history:opening?.history||[],log:opening?.map?.log||[],meeting});
    const who=uid=>members.find(m=>m.uid===uid)?.name||'';
    const STATE={confirmed:'채택함',pending:'검토 필요로 바꿈',excluded:'제외함',confirm:'채택함',exclude:'제외함'};
    const what=e=>e.type==='meeting'?t('회의에서 정함'):e.type==='meeting-change'?t('회의에서 바꿈'):e.type==='edit'?t('글을 고침'):e.type==='add'?t(e.mode==='work'?'팀원 AI가 올림':'맵에 추가함'):e.type==='remove'?t('맵에서 뺌'):t(STATE[e.status]||'상태를 바꿈');
    const item=e=>`<li class="decision-log-${e.type}"><header><strong>${['status','review'].includes(e.type)&&['confirmed','confirm'].includes(e.status)?statusMark('confirmed'):''}${esc(what(e))}</strong><small>${esc([e.at?`${dateLabel(e.at)} ${timeLabel(e.at)}`.trim():'',who(e.by)].filter(Boolean).join(', '))}</small></header>
      ${e.title?`<p class="decision-log-meeting">${icon('history')} ${esc(nodeTitle(e.title))}</p>`:''}${e.text&&e.type!=='status'&&e.type!=='review'?`<p class="decision-log-text">${esc(e.text)}</p>`:''}${e.before&&e.type==='edit'?`<p class="decision-log-before"><small>${t('고치기 전')}</small> ${esc(e.before)}</p>`:''}${e.reason?`<p class="judgment-source-reason"><small>${t('정한 이유')}</small> ${esc(e.reason)}</p>`:''}${e.done?`<button type="button" class="text" data-source-record="${esc(e.meetingId)}">${t('회의 기록 보기')} ${icon('next')}</button>`:''}</li>`;
    const records=(opening?.work?.records||[]).filter(r=>JSON.stringify([r.items||[],r.basis||{},r.claims||[]]).includes(id));
    const role=nodeRole(node),kind=`<span class="neighbor-symbol idea-kind role-${esc(role)}" aria-hidden="true">${icon(NODE_TYPES.nodes[role]?.icon||'problem')}</span><strong>${esc(t(node.label||NODE_TYPES.nodes[role]?.label||'결정'))}</strong>`;
    const dialog=document.createElement('dialog');dialog.className='judgment-source-dialog';dialog.setAttribute('aria-label',t('출처'));
    const draw=()=>{dialog.innerHTML=`<header><div class="ai-segments" role="tablist">${[['meeting','기록'],['ai','관련 자료']].map(([k,l])=>`<button type="button" role="tab" aria-selected="${tab===k}" data-source-tab="${k}">${esc(t(l))}${k==='ai'&&records.length?` <small>${records.length}</small>`:''}</button>`).join('')}</div><button type="button" class="icon-button" data-close aria-label="${t('닫기')}">${icon('close')}</button></header>
      <div class="judgment-source-body">${tab==='meeting'?`<p class="judgment-source-kind">${kind}</p><section class="judgment-source-now"><h4>${t('지금')}</h4><p>${esc(now)}</p></section>
        ${entries.length?`<ol class="decision-log">${entries.map(item).join('')}</ol>`:`<p class="muted">${t('이 결정의 기록이 아직 없어요.')}</p>`}`
      :records.length||node.evidence?.length?`${(node.evidence||[]).map(e=>renderMaterials(e.material||e,{t,esc,icon})).join('')}<ul class="judgment-source-records">${records.map(r=>`<li><header><strong>${esc(r.summary||t('AI 작업'))}</strong><small>${esc([r.agent,r.createdAt?dateLabel(r.createdAt):''].filter(Boolean).join(', '))}</small></header>${r.details?`<details><summary>${t('내용 보기')}</summary><article class="markdown-body">${renderMarkdown(r.details)}</article></details>`:''}${(r.artifacts||[]).map(a=>a.url?`<a href="${esc(a.url)}" target="_blank" rel="noopener">${icon('link')} ${esc(a.title||a.url)}</a>`:'').join('')}</li>`).join('')}</ul>`:`<p class="muted">${t('이 결정에 연결된 관련 자료가 아직 없어요.')}</p>`}</div>`;};
    draw();app.append(dialog);dialog.showModal();
    dialog.addEventListener('click',e=>{
      if(e.target===dialog||e.target.closest('[data-close]')){dialog.close();return;}
      const tb=e.target.closest('[data-source-tab]');if(tb){tab=tb.dataset.sourceTab;draw();return;}
      const rec=e.target.closest('[data-source-record]');if(rec){dialog.close();recordMeeting=rec.dataset.sourceRecord;recordSelection=null;recordView='minutes';projectTab='versions';globalThis.history?.replaceState?.(null,'',`?workspace=${project.id}&tab=versions&meeting=${encodeURIComponent(recordMeeting)}`);renderProject();}
    });
    dialog.addEventListener('close',()=>dialog.remove());
  }
  function openIdeaEditor(id,allowEdit=true){
    const node=(allowEdit?sharedGraph(opening,project.projectType):ideasGraph(true)).nodes.find(n=>n.id===id);
    const dialog=app.querySelector('#workspace-dialog');
    if(!node||!dialog||dialog.open)return;
    const editable=allowEdit&&!!state.user&&!node.temporary&&!node.removed&&!node.questionId;
    const label=t(node.label||kindLabel(node.span?.label||node.role));
    dialog.classList.add('idea-editor');
    dialog.innerHTML=`<form data-idea-edit><header><h2 id="idea-editor-title">${esc(label)}</h2><button type="button" class="icon-button" data-close-idea aria-label="${t('닫기')}">${icon('close')}</button></header>
      ${editable?`<textarea data-idea-text aria-label="${t('결정 내용')}" maxlength="4000" rows="9">${esc(node.content||'')}</textarea>`:`<article class="markdown-body">${renderMarkdown(node.content||node.question||'')}</article>`}
      ${node.evidence?.length?`<details class="idea-editor-sources"><summary>${t('관련 자료')}</summary>${renderNodeContent(node,{t,esc,icon})}</details>`:''}
      <p data-workspace-status role="status" hidden></p>
      <footer><button type="button" data-close-idea>${t(editable?'취소':'닫기')}</button>${editable?`<button type="submit" class="primary">${t('저장')}</button>`:''}</footer></form>`;
    const form=dialog.querySelector('form'),area=form.querySelector('[data-idea-text]'),submit=form.querySelector('[type="submit"]'),source=app.ownerDocument.activeElement;
    const touched=()=>!!area&&area.value!==(node.content||'');
    const close=()=>{if(!busy&&(!touched()||globalThis.confirm(t('저장하지 않은 변경을 버릴까요?'))))dialog.close();};
    const revisions={expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0};
    ideaEditor=dialog;
    dialog.setAttribute('aria-labelledby','idea-editor-title');dialog.showModal();
    const writer=area&&mountDocumentWriters(form,{t,esc,icon,selector:'textarea[data-idea-text]'});
    area?.documentWriter?.focus();
    for(const button of form.querySelectorAll('[data-close-idea]'))button.addEventListener('click',close);
    const cancel=e=>{e.preventDefault();close();};
    dialog.addEventListener('cancel',cancel);
    dialog.addEventListener('close',()=>{ideaEditor=null;writer?.dispose();dialog.removeEventListener('cancel',cancel);source?.focus?.({preventScroll:true});},{once:true});
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!area||busy)return;
      if(!touched()){dialog.close();return;}
      if(!area.value.trim()||area.value.length>4000){message(t('결정 내용을 4,000자 이내로 적어 주세요.'));return;}
      submit.disabled=true;busy=true;
      const projectId=project.id,version=epoch,text=area.value;
      try{
        const result=await call('map.edit',{projectId,nodeId:id,text,...revisions});
        if(epoch!==version)return;
        if(result.map)opening.map=result.map;if(result.meeting)opening.meeting=result.meeting;
        dialog.close();renderProject();focusIdeaRow(id);message(t('결정을 저장했어요.'),true);
      }catch(error){
        if(epoch!==version)return;
        message(errorText(error));
        // A different row may have been edited. Retry only if this node still has the same text.
        try{
          const latest=await call('projects.get',{projectId});
          const saved=sharedGraph(latest.opening,project.projectType).nodes.find(n=>n.id===id);
          if(saved?.content===node.content){
            revisions.expectedRevision=latest.opening.map?.revision||0;
            revisions.expectedMeetingRevision=latest.opening.meeting?.revision||0;
          }else message(t('다른 팀원이 이 결정을 바꿨어요. 작성한 내용을 복사한 뒤 다시 열어 비교해 주세요.'));
        }catch{}
      }finally{busy=false;submit.disabled=false;}
    });
    loadImages();
  }
  const ideaRow=id=>[...app.querySelectorAll('[data-judgment-row]')].find(row=>row.dataset.judgmentRow===id);
  const focusIdeaRow=id=>(ideaRow(id)?.querySelector('[data-workspace-action="node-locate"]')||app.querySelector('[data-validity-kind]'))?.focus({preventScroll:true});
  app.addEventListener('keydown',tabKey);
  // 보고서 이름 바꾸기: 연필 버튼이나 탭 더블클릭으로 제자리에서 이름을 고친다. Enter나 포커스 이탈로 저장, Esc로 취소.
  function startOutlineRename(tab){
    if(!tab||!state.user||busy)return;
    const id=tab.dataset.id||null,doc=outlineDocument(opening.outline,id),old=doc?.name||t('보고서 1');
    const wrap=tab.closest('.document-outline-tab');
    const input=document.createElement('input');input.className='document-outline-rename';input.value=old;input.maxLength=100;input.setAttribute('aria-label',t('보고서 이름'));
    (wrap||tab).replaceWith(input);input.focus();input.select();let done=false;
    const finish=async save=>{if(done)return;done=true;const name=input.value.trim();
      if(save&&name&&name!==old){busy=true;try{await projectDataController?.flush?.();await saveProjectData('project-data.save',{kind:'outline',...(id?{outlineId:id}:{}),expectedRevision:doc?.revision||0,value:{name,sections:doc?.sections||[]}});}catch(error){message(errorText(error));}finally{busy=false;}}
      renderProject();};
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void finish(true);}else if(e.key==='Escape'){e.preventDefault();void finish(false);}});
    input.addEventListener('blur',()=>void finish(true));
  }
  app.addEventListener('dblclick',event=>{
    const tab=event.target.closest?.('.document-outline-tab [data-workspace-action="outline-select"]');if(tab)startOutlineRename(tab);
  });
  mountReordering(app,async(key,from,to)=>{
    if(!key.startsWith('map:')||busy||loading)return;
    const nodeId=key.slice(4),node=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===nodeId);if(!node?.material)return;
    const material=structuredClone(node.material);delete material.target;material.text??='';if(!moveItem(material.blocks,from,to))return;
    const version=epoch;busy=true;
    try{const result=await call('map.material',{projectId:project.id,nodeId,material,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0});if(version===epoch){if(result.map)opening.map=result.map;if(result.meeting)opening.meeting=result.meeting;renderProject();}}
    catch(error){if(version===epoch)message(errorText(error));}finally{busy=false;}
  });
  async function startLobbyMeeting(question){
    try{
      return await call('discussions.start',{projectId:project.id,expectedRevision:opening.meeting?.revision||0,mapRevision:opening.map?.revision||0,question:question||t('{date} 회의',{date:new Date().toLocaleDateString(language(),{month:'long',day:'numeric'})}),targetId:null,questionId:null,method:'explore'});
    }catch(error){
      if(/진행하던 회의를 먼저 마쳐 주세요/.test(error?.message||'')){await refresh();if(opening?.meeting?.phase==='active')return {meeting:opening.meeting,notes:opening.meetingNotes};}
      throw error;
    }
  }
  async function uploadLobbyMeetingFiles(files){
    const picked=[...(files||[])].filter(Boolean);if(!picked.length||busy||!state.user)return;
    const exts=MEETING_FILE_ACCEPT.split(',');
    for(const file of picked){
      if(!Number.isSafeInteger(file?.size)||file.size<1||file.size>10*1024*1024)return message(t('회의록 파일은 10MB까지 가져올 수 있어요.'));
      if(!exts.includes('.'+String(file.name||'').split('.').at(-1).toLowerCase()))return message(t('PDF, DOCX 또는 텍스트 회의록 파일을 선택해 주세요.'));
    }
    busy=true;const version=epoch,projectId=project.id;
    lobbyImportStatus=t('{title} 읽는 중…',{title:picked[0].name});renderProject();
    try{
      const started=await startLobbyMeeting();if(version!==epoch||project?.id!==projectId)return;
      const meetingId=started.meeting.id;
      for(const file of picked){
        lobbyImportStatus=t('{title} 읽는 중…',{title:file.name});
        const note=app.querySelector('[data-lobby-import-status]');if(note){note.hidden=false;note.textContent=lobbyImportStatus;}
        const imported=await readMeetingFile(file,{readDocument:async f=>{const source=await uploadProjectFile(projectId,f);return call('templates.meeting',{projectId,meetingId,path:source.path,name:source.name});},t});
        if(version!==epoch||project?.id!==projectId)return;
        await call('meetings.document',{projectId,meetingId,op:'add',documentId:crypto.randomUUID(),title:imported.title,text:imported.text,source:'file',...(imported.sourceFile?{sourceFile:imported.sourceFile}:{})});
      }
      planningAgenda=false;meetingPreparing=false;lobbyImportStatus='';busy=false;await refresh();
    }catch(error){lobbyImportStatus='';busy=false;if(version===epoch){renderProject();message(errorText(error));}}
  }
  app.addEventListener('dragover',event=>{const drop=event.target.closest?.('[data-lobby-drop]');if(!drop)return;event.preventDefault();drop.classList.add('is-dragover');});
  app.addEventListener('dragleave',event=>{const drop=event.target.closest?.('[data-lobby-drop]');if(drop&&!drop.contains(event.relatedTarget))drop.classList.remove('is-dragover');});
  app.addEventListener('drop',event=>{const drop=event.target.closest?.('[data-lobby-drop]');if(!drop)return;event.preventDefault();drop.classList.remove('is-dragover');void uploadLobbyMeetingFiles(event.dataTransfer?.files);});
  app.addEventListener('change',async event=>{
    if(event.target.dataset?.ruleSolution!==undefined){
      const select=event.target;if(busy||!select.value)return;busy=true;select.disabled=true;const version=epoch;
      try{while(inlineSavePending)await inlineSaveQueue;const result=await call('map.link',{projectId:project.id,op:'add',from:select.value,to:select.dataset.ruleSolution,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0});
        if(version===epoch){opening.map=result.map;renderProject();}}
      catch(error){if(version===epoch){select.value='';message(errorText(error));}}finally{busy=false;select.disabled=false;}return;
    }
    if(delegateEvent(event,app,t,{esc,icon}))return;
    if(event.target.dataset?.lobbyMeetingFile!==undefined){const files=[...(event.target.files||[])];event.target.value='';void uploadLobbyMeetingFiles(files);return;}
    if(event.target.dataset?.validityKind!==undefined){
      validityKind=event.target.value;renderProject();app.querySelector('[data-validity-kind]')?.focus({preventScroll:true});return;
    }
    if(event.target.dataset?.prepFile){const box=event.target,file=box.files?.[0],topicId=box.dataset.prepFile;if(!file||busy)return;if(file.size>20*1024*1024){message(t('파일은 20MB까지 올릴 수 있어요.'));box.value='';return;}busy=true;box.disabled=true;
      const projectId=project.id,version=epoch;
      void uploadProjectFile(projectId,file).then(saved=>call('topics.prepare',{projectId,topicId,file:saved})).then(()=>{if(version===epoch)message(t('파일을 올렸어요.'),true);}).catch(error=>{if(version===epoch)message(errorText(error));}).finally(()=>{busy=false;box.disabled=false;box.value='';});return;}
    // 관계 검토 (D214): the owner marks (or unmarks) that the reviewed node leaves the map when the meeting ends.
    if(event.target.dataset?.reviewDrop!==undefined&&opening?.meeting){const snapshot=opening.meeting,version=epoch,box=event.target;box.disabled=true;
      void call('meetings.review',{projectId:project.id,roundId:opening.roundId||null,meetingId:snapshot.id,expectedRevision:snapshot.revision,nodeId:box.dataset.reviewDrop,drop:box.checked}).then(result=>{if(version===epoch){opening.meeting=result.meeting;renderProject();}}).catch(error=>{if(version===epoch){box.checked=!box.checked;box.disabled=false;message(errorText(error));}});return;}
    if(event.target.name==='memo-topic'&&memoPlanning){memoPlanning.topic=event.target.value;const selected=event.target.value;renderProject();app.querySelector(`[name="memo-topic"][value="${selected}"]`)?.focus();return;}if(event.target.matches?.('[data-project-sort]')){if(['updated','name','created'].includes(event.target.value)){projectSort=event.target.value;try{globalThis.localStorage?.setItem('tmgo.projectSort',projectSort);}catch{}renderHome();}return;}const form=event.target.closest('[data-workspace-form="meeting-review"]');if(form&&event.target.name==='status'){const key=`${form.dataset.meetingId}:${form.dataset.nodeId}`;meetingDrafts[key]={...meetingDrafts[key],status:event.target.value};}
    // Meeting results are recorded as they are chosen: a decision (or a reason after one) saves right away.
    // The toggle is locked (no "saving" text) and the save waits for the pill to finish sliding.
    // The decision pill slides from the previous choice like the project-creation progress pill.
    if(form&&event.target.name==='status'){const track=form.querySelector('[data-decision-index]'),pill=track?.querySelector('.decision-pill'),from=Number(track?.dataset.decisionIndex),to=[...form.querySelectorAll('[name=status]')].indexOf(event.target);if(track)track.dataset.decisionIndex=String(to);if(pill&&from>=0&&from!==to&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)pill.animate?.([{transform:`translateX(calc(${from} * (100% + 4px)))`},{transform:`translateX(calc(${to} * (100% + 4px)))`}],{duration:360,easing:'cubic-bezier(.22,.68,0,1)'});}
    if(form&&(event.target.name==='status'||['reason','check'].includes(event.target.name)&&form.querySelector('[name=status]:checked'))){form.querySelectorAll('input,textarea').forEach(el=>el.disabled=el.name==='status');clearTimeout(meetingSaveTimer);meetingSaveTimer=setTimeout(()=>{meetingSaveTimer=null;form.querySelectorAll('input').forEach(el=>el.disabled=false);form.requestSubmit();},event.target.name==='status'?380:0);}if(event.target.matches('[data-preparation-item]')&&!busy){requirementsDraft={...scopeItems(requirementsDraft||(project.projectType==='game'?preparationItems(opening.requirements):formPreparationItems(opening.requirements,FORM_TOPOLOGY))),[event.target.name]:event.target.value};const summary=app.querySelector('[data-scope-summary]');if(summary)summary.innerHTML=renderScopePreview(project.projectType==='game'?PREPARATION_ITEMS:formItems(FORM_TOPOLOGY),requirementsDraft);}if(event.target.matches('[data-language]')){if(busy||firstDraft?.busy){app.querySelectorAll('[data-language]').forEach(input=>input.checked=input.value===language());return;}setLanguage(event.target.value,{persist:false});}});
  // The caret spot is read on press: the map captures the pointer, so the later click no longer lands on the text.
  // Pressing a button while an editor is open blurs it, and that re-render replaces the button before the click lands: replay it on the new one.
  app.addEventListener('pointerup',event=>{
    const blank=blankPress;blankPress=null;
    if(blank&&Math.hypot(event.clientX-blank.x,event.clientY-blank.y)<4){
      const clear=()=>{
        if(blank.version!==epoch||blank.tab!==projectTab||mapEditing||meetingEditing||mapRemoving)return;
        if(blank.tab==='ideas'&&graphSelection===blank.id){graphSelection=null;memoPlanning=null;addMenu=false;delete graphView.focusId;renderProject();}
        else if(blank.tab==='sessions'&&meetingSelection===blank.id){meetingSelection=null;delete meetingView.focusId;renderProject();}
      };
      if(busy)afterInlineSave=clear;else clear();
    }
    const button=pressed;pressed=null;if(!button)return;const replay=(tries=0)=>{if(clicked||button.isConnected)return;if(busy&&tries<60){setTimeout(()=>replay(tries+1),50);return;}[...(app.querySelectorAll?.(`[data-workspace-action="${button.dataset.workspaceAction}"]`)||[])].find(b=>['id','tab','role','kind','index','node'].every(k=>b.dataset[k]===button.dataset[k]))?.click();};setTimeout(replay,0);});
  app.addEventListener('pointerdown',event=>{
    // A blur can repaint the canvas before pointerup; the app keeps this blank click until the edit has saved.
    blankPress=(mapEditing||meetingEditing)&&event.button===0&&event.target.closest?.('[data-cloud-map],[data-meeting-map]')&&!event.target.closest('[data-cloud-node],button,a,input,textarea,select')?{x:event.clientX,y:event.clientY,tab:projectTab,id:mapEditing||meetingEditing,version:epoch}:null;
    pressed=event.target.closest?.('[data-workspace-action]')||null;clicked=false;const text=event.target.closest?.('[data-meeting-text],[data-map-text]');textPress=text?.closest('[data-cloud-node]')?.dataset.cloudNode||null;pressCaret=text?caretOffset(text,event):null;});
  // A fold someone opened or closed stays that way through re-renders (toggle does not bubble, so listen while capturing).
  app.addEventListener('toggle',event=>{const fold=event.target?.dataset?.fold;if(fold)rememberFold(fold,event.target.open);},true);
  app.addEventListener('click',async event=>{
    if(delegateEvent(event,app,t,{esc,icon}))return;
    const tab=event.target.closest?.('[data-idea-tab]');
    if(tab?.dataset?.ideaTab){
      const next=tab.dataset.ideaTab;if(next===mapView)return;
      const before=[...tab.parentElement.querySelectorAll('[role="tab"]')].findIndex(el=>el.getAttribute('aria-selected')==='true');
      endAdding();mapView=next;graphSelection=null;renderProject();
      activateWorkspaceTab(app.querySelector('[data-workspace-tabs]'),before);return;
    }
    const brand=event.target.closest?.('.workspace-brand');if(brand&&formControllers[0]?.flush&&formControllers[0].dirty()){event.preventDefault();try{await formControllers[0].flush();location.assign(brand.href);}catch{}return;}if(brand&&projectDataController?.flush&&projectDataController.dirty()){event.preventDefault();try{await projectDataController.flush();location.assign(brand.href);}catch{}return;}
    if(!event.target.closest('[data-account-menu]'))accountRoot?.querySelector('[data-account-menu]')?.removeAttribute('open');
    const helpTopicButton=event.target.closest?.('[data-help-inline] [data-help-topic]');
    if(helpTopicButton?.dataset?.helpTopic!==undefined&&!helpTopicButton.dataset.workspaceAction){
      helpTopic=helpTopicButton.dataset.helpTopic||'start';
      const inline=app.querySelector('[data-help-inline]');
      if(inline?.querySelector?.('.help-content')){
        for(const btn of inline.querySelectorAll('[data-help-topic]'))btn.setAttribute('aria-current',btn.dataset.helpTopic===helpTopic?'page':'false');
        const content=inline.querySelector('.help-content');
        content.innerHTML=typeof helpGuideContent==='function'?helpGuideContent(helpTopic,{t}):'';
        content.scrollTop=0;if(typeof playHelpScene==='function')playHelpScene(app);
      }else if(state?.user&&profile)renderHelp();else renderWelcome();
      return;
    }
    if(event.target.matches?.('[data-meeting-editor],[data-map-editor]'))return;const card=memoLinking&&event.target.closest('[data-cloud-node]'),button=card?.dataset.workspaceAction==='memo-link-target'?card:event.target.closest('[data-workspace-action]');if(!button)return;
    const action=button.dataset.workspaceAction;
    if(action==='help'){event.preventDefault?.();const topic=button.dataset.topic||'start';if(workspaceId&&project){openHelpGuide({topic,t});return;}helpTopic=topic;view='help';setNavigation(false,false);if(state?.user&&profile){globalThis.history?.replaceState?.(null,'',`${location.pathname}?view=help`);renderHelp();}else renderWelcome();return;}
    if(action==='invite-landing'){inviteLanding=true;renderWelcome();globalThis.scrollTo?.(0,0);return;}
    if(action==='welcome-back'){view='projects';globalThis.history?.replaceState?.(null,'',location.pathname);renderWelcome();return;}
    clicked=true;if(busy||meetingSaveTimer!==null||loading||firstDraft?.busy){event.preventDefault?.();return;}
    if(formControllers[0]?.flush&&formControllers[0].dirty()){event.preventDefault?.();try{await formControllers[0].flush();}catch{return;}}
    if(projectDataController?.flush&&projectDataController.dirty()){event.preventDefault?.();try{await projectDataController.flush();}catch{return;}}
    // 회의 문서 (2026-11-28, user: "회의 문서 누르면 … 그냥 문서 올리는게 나와야지"): opens the shared meeting document at once.
    if(action==='meeting-doc'){
      if(busy)return;busy=true;button.disabled=true;
      try{await startLobbyMeeting(button.dataset.question);planningAgenda=false;meetingPreparing=false;}
      catch(error){busy=false;button.disabled=false;message(errorText(error));return;}
      busy=false;await refresh();return;
    }
    if(action==='discussion-cancel'){
      if(busy||!opening?.meeting||opening.meeting.phase!=='active')return;
      const hasContent=!!(meetingNotes?.dirty?.()||meetingNotes?.text?.().trim()||meetingNotes?.documents?.().some(d=>d.text?.trim()||d.sourceFile)||Object.keys(opening.meeting.results||{}).length);
      if(hasContent&&!globalThis.confirm(t('작성 중인 회의 내용을 저장하지 않고 나갈까요?')))return;
      busy=true;button.disabled=true;
      try{await call('discussions.cancel',{projectId:project.id,meetingId:opening.meeting.id,expectedRevision:opening.meeting.revision});meetingNotes?.dispose();meetingNotes=null;discussionResults?.dispose();discussionResults=null;}
      catch(error){busy=false;button.disabled=false;message(errorText(error));return;}
      busy=false;await refresh();return;
    }
    if(action==='discussion-open'){
      const q=opening.map?.questions?.[button.dataset.questionId],targetId=button.dataset.targetId||q?.targetId||'',target=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===targetId);
      openDiscussionStart(app,{graph:sharedGraph(opening,project.projectType),questionId:q?.id||null,question:q?.question||button.dataset.question||(target?t('이 해결법을 어떻게 구현할지 함께 검토해 볼까요?'):''),targetId,t,esc,icon,start:async input=>{
        await call('discussions.start',{projectId:project.id,expectedRevision:opening.meeting?.revision||0,mapRevision:opening.map?.revision||0,...input});planningAgenda=false;meetingPreparing=false;await refresh();}});return;
    }
    if(action==='project-name-reset'){projectNameDraft=null;renderProject();return;}
    if(action==='home'){if(!profile||workspaceId||invitation)return;event.preventDefault?.();globalThis.history?.replaceState(null,'',location.pathname);view='projects';editing=false;if(creation?.project){creation=null;await refresh();}else renderHome();return;}
    if(action==='login'){accountRoot?.querySelector('[data-account-login]')?.click();return;}
    if(action==='settings-reset'){translationDraft=null;settingsDraft=null;if(language()!==savedLanguage())setLanguage(savedLanguage(),{persist:false});else renderSettings();return;}
    if(action==='save-language'){savePreferences();renderSettings();return;}
    if(action==='history-meeting'){
      const id=button.dataset.id;
      if(!id.startsWith('map-log')&&!(opening?.history||[]).some(m=>m.id===id))return;
      recordMeeting=id;recordSelection=null;
      if(recordView!=='markdown'&&id.startsWith('map-log'))recordView='timeline';
      else if(recordView==='timeline')recordView='minutes';
      globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=versions&meeting=${encodeURIComponent(id)}`);
      renderProject();app.querySelector('.history-index [aria-pressed=true]')?.focus({preventScroll:true});return;
    }
    if(action==='history-preview'){recordPreview=!recordPreview;renderProject();return;}
    // The meeting record a meeting's judgments came from, read when someone opens it (empty id closes it).
    if(action==='history-source'){const runId=button.dataset.id;if(!runId){recordSource=null;renderProject();return;}if(!/^[a-f\d]{24}$/.test(runId))return;
      await openRecordSource(runId);return;}
    // From a record (or anywhere) to the same text on the 자료실 shelf.
    if(action==='judgment-add'){showManualJudgment();return;}
    if(action==='judgment-source'){openJudgmentSource(button.dataset.id);return;}
    if(action==='open-material'){materialPick=button.dataset.id;materialSection=null;projectTab='materials';globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=materials&source=${encodeURIComponent(materialPick)}`);renderProject();globalThis.scrollTo?.({top:0,left:0});return;}
    // 원문에서 보기 (기록): opens the meeting document with the decision's sentence marked and brings it into view.
    if(action==='history-source-quote'){recordView='minutes';recordSelection=null;renderProject();const mark=app.querySelector(`#src-${CSS.escape(button.dataset.id)}`);if(mark){mark.scrollIntoView({behavior:'smooth',block:'center'});mark.classList.add('is-flash');setTimeout(()=>mark.classList.remove('is-flash'),1600);}return;}
    if(action==='history-view'){if(!['graph','minutes','markdown','timeline'].includes(button.dataset.id))return;recordView=button.dataset.id;recordSelection=null;renderProject();return;}
    if(action==='history-notion'){const area=app.querySelector('[data-history-markdown]');if(area)await exportToNotion({kind:'record:'+(recordMeeting||'latest'),markdown:area.value,title:t('회의 기록'),t,esc,icon});return;}
    if(action==='notion-connect'){button.disabled=true;try{await connectNotion();}catch(error){button.disabled=false;message(errorText(error));}return;}
    if(action==='notion-disconnect'){button.disabled=true;try{await disconnectNotion(button.dataset.id);}catch(error){message(errorText(error));}paintNotionSettings(true);refreshNotion();return;}
    if(action==='history-copy'){const area=app.querySelector('[data-history-markdown]');if(area)await copyValue(button,area.value);return;}
    // The facilitator edits a node's text in place with one click; the caret lands where they clicked.
    if(action==='meeting-node'){const id=button.dataset.id,text=event.target.closest?.('[data-meeting-text],[data-map-text]'),node=meetingGraph(opening.meeting).nodes.find(n=>n.id===id);if(button.classList?.contains('is-context')){selectMeetingNode(id);return;}meetingProposal=id;if(!!state.user&&button.classList?.contains('gap')&&!node?.deleted){editCaret=0;meetingEditing=id;meetingSelection=id;renderProject();return;}if((!!state.user||meetingCard(opening.meeting,id))&&!node?.deleted&&(meetingSelection===id||event.detail>=2)&&(textPress===id||text)){editCaret=text?caretOffset(text,event)??pressCaret:pressCaret;meetingEditing=id;meetingSelection=id;renderProject();return;}if(meetingSelection===id)return;selectMeetingNode(id);return;}
    if(action==='meeting-agendas'){planningAgenda=true;renderProject();return;}
    if(action==='agenda-edit-cancel'){planningAgenda=false;renderProject();return;}
    if(action==='meeting-prepare'){if(planning()){renderProject();return;}meetingPreparing=true;meetingConfirming=false;renderProject();return;}
    if(action==='outline-rename'){
      const tab=button.closest('.document-outline-tab')?.querySelector('[data-workspace-action="outline-select"]');
      if(tab)startOutlineRename(tab);return;
    }
    if(action==='outline-select'){
      if(busy||projectTab!=='outline')return;
      try{await projectDataController?.flush?.();selectOutline(button.dataset.id||'');}
      catch(error){message(errorText(error));}return;
    }
    // 보고서 탭 (2026-11-28, user: "+ 눌렀을 때 나오는 UI가 너무 폭력적임.. 그냥 보고서 1같은 평범한 이름으로 … 구글 탭처럼 X"):
    // + makes 보고서 N at once (renamed with the pencil), and X removes an added one after asking.
    if(action==='outline-add'||action==='outline-remove'){
      if(busy||projectTab!=='outline'||!state.user)return;
      const docs=opening?.outline?.documents||{},id=button.dataset.id;
      if(action==='outline-remove'&&!globalThis.confirm(t('‘{name}’ 보고서를 지울까요? 되돌릴 수 없어요.',{name:docs[id]?.name||''})))return;
      busy=true;
      try{
        await projectDataController?.flush?.();
        if(action==='outline-add'){
          const names=new Set([outlineDocument(opening?.outline)?.name||t('보고서 1'),...Object.values(docs).map(d=>d.name)]);let n=2;while(names.has(t('보고서 {n}',{n})))n++;
          const newId=crypto.randomUUID();await saveProjectData('project-data.save',{kind:'outline',outlineId:newId,expectedRevision:0,value:{name:t('보고서 {n}',{n}),sections:[]}});selectOutline(newId);
        }else{await saveProjectData('project-data.save',{kind:'outline',outlineId:id,expectedRevision:docs[id]?.revision||0,value:null});if(outlineId===id)selectOutline('');else renderProject();}
      }catch(error){message(errorText(error));}
      finally{busy=false;}
      return;
    }
    if(action==='outline-name'||action==='outline-name-cancel'){
      if(busy||projectTab!=='outline')return;
      outlineNaming=action==='outline-name'?button.dataset.id:null;renderProject();
      app.querySelector('.document-outline-name input')?.focus();return;
    }
    if(action==='validity-filter'){validityFilter=button.dataset.id;renderProject();app.querySelector('.idea-segments [aria-pressed=true]')?.focus?.({preventScroll:true});return;}
    // 채택, 제외, 검토 필요 (idea-context.mjs judgmentControls) all go through map.judgment; the X beside them is map-remove.
    // Discussion review always asks for a fresh adopt/exclude choice, even when a personal decision is already active.
    // 시연 모드 (demo-mode.mjs): 파일 고르기 없이 시연 회의록을 올리고, 논의가 필요한 결정을 한 번에 채택한다.
    if(action==='demo-meeting'){void uploadLobbyMeetingFiles([new File([DEMO_MEETING_TEXT],DEMO_MEETING_TITLE+'.md',{type:'text/markdown'})]);return;}
    if(action==='demo-confirm-all'){
      if(busy)return;busy=true;button.disabled=true;const version=epoch,graph=sharedGraph(opening,project.projectType);
      const ids=graph.nodes.filter(n=>!n.temporary&&!n.removed&&nodeRole(n)!=='evidence'&&(n.personal||(isReviewable(n)?judgmentStatus(n,opening.map?.judgments?.[n.id]):'accepted')==='pending')).map(n=>n.id);
      try{while(inlineSavePending)await inlineSaveQueue;for(const nodeId of ids){const result=await call('map.review',{projectId:project.id,nodeId,choice:'confirm',expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0});if(version!==epoch)return;opening.map=result.map;}renderProject();}
      catch(error){if(version===epoch){renderProject();message(errorText(error));}}finally{busy=false;}return;
    }
    if(action==='context-review'){
      if(busy)return;busy=true;button.disabled=true;const version=epoch;
      try{while(inlineSavePending)await inlineSaveQueue;const area=[...app.querySelectorAll('textarea[data-inline-judgment]')].find(a=>a.dataset.inlineJudgment===button.dataset.id);
        if(area&&mapDrafts[button.dataset.id]!==undefined){if(!await saveInlineJudgment(button.dataset.id,area.value))return;delete mapDrafts[button.dataset.id];}
        const result=await call('map.review',{projectId:project.id,nodeId:button.dataset.id,choice:button.dataset.choice,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0});
        if(version===epoch){opening.map=result.map;renderProject();}
      }catch(error){if(version===epoch)message(errorText(error));}finally{busy=false;button.disabled=false;}return;
    }
    if(action==='map-judgment'){
if(busy||button.getAttribute?.('aria-pressed')==='true')return;const id=button.dataset.id,status=button.dataset.status,version=epoch;busy=true;button.disabled=true;
      try{while(inlineSavePending)await inlineSaveQueue;const area=[...app.querySelectorAll('textarea[data-inline-judgment]')].find(a=>a.dataset.inlineJudgment===id);
        if(area&&mapDrafts[id]!==undefined){if(!await saveInlineJudgment(id,area.value))return;delete mapDrafts[id];}
        const result=await call('map.judgment',{projectId:project.id,nodeId:id,status,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0});
        if(version===epoch){opening.map=result.map;renderProject();(ideaRow(id)?.querySelector('.judgment-toggle [aria-pressed=true]')||app.querySelector('.idea-segments [aria-pressed=true]'))?.focus({preventScroll:true});}}
      catch(error){if(version===epoch)message(errorText(error));}finally{busy=false;button.disabled=false;}return;}
    if(action==='map-markdown-copy'){await copyValue(button,mapDocument());return;}
    if(action==='map-markdown-notion'){await exportToNotion({kind:'map',markdown:mapDocument(),title:t('아이디어 맵'),t,esc,icon});return;}
    if(action==='original-edit'){originalEditing=button.dataset.id;renderProject();return;}
    if(action==='original-cancel'){originalEditing=null;renderProject();return;}
    if(action==='original-save'){const id=button.dataset.id,node=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===id),original=app.querySelector('[data-original-text]')?.value||'';if(!node||!original.trim())return;button.disabled=true;try{const result=await call('map.edit',{projectId:project.id,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0,nodeId:id,text:node.content,original});opening.map=result.map;originalEditing=null;renderProject();}catch(error){message(errorText(error));button.disabled=false;}return;}
    if(action==='originals-toggle'){originalsVisible=!originalsVisible;renderProject();return;}
    if(action==='future-toggle'){futureVisible=!futureVisible;graphSelection=null;renderProject();return;}
    if(action==='rejected-toggle'){rejectedVisible=!rejectedVisible;graphSelection=null;renderProject();return;}
    if(action==='rejected-node'&&projectTab==='ideas'&&!mapPreview){openIdeaEditor(button.dataset.id,false);return;}
    if(action==='rejected-node'){rejectedVisible=true;graphSelection=button.dataset.id;renderProject();return;}
    if(action==='future-node'){graphSelection=button.dataset.id;renderProject();return;}
    if(action==='translation-setting'){translationDraft=!(translationDraft??savedTranslation());button.setAttribute('aria-checked',String(translationDraft));syncSettingsBar();return;}
    if(action==='nav-toggle'||action==='nav-close'){setNavigation(action==='nav-toggle'&&!navOpen);return;}
    if(['project-tab','home','settings'].includes(action)){try{await meetingNotes?.flush();await discussionResults?.flush();}catch(error){message(errorText(error));return;}setNavigation(false,false);}
        if(action==='agenda-outline'){projectTab='outline';graphSelection=null;globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=outline`);renderProject();globalThis.scrollTo?.({top:0,left:0});return;}
    if(action==='agenda-prev'||action==='agenda-next'){agendaIndex=Math.max(0,agendaIndex+(action==='agenda-next'?1:-1));renderProject();return;}
        if(action==='meeting-open'){meetingPreparing=false;renderProject();return;}
    if(action==='meeting-wrap-step'){wrapStep=Number(button.dataset.id)||0;renderProject();app.querySelector('.meeting-wrap-step')?.scrollIntoView({block:'start'});return;}
    if(action==='meeting-wrap'||action==='meeting-wrap-cancel'){
      memoLinking=null;
      if(action==='meeting-wrap'){
        const meeting=opening.meeting,candidate=meeting.candidates.find(c=>meeting.cardDecisions&&isSolutionTopology(c.preparation?.topology)?cardTargets(c).some(n=>!['accepted','rejected','alternative','merged','deferred'].includes(meeting.decisions[n.id]?.status)):!['accepted','rejected','deferred'].includes(meeting.decisions[`purpose:${c.id}`]?.status));
        if(candidate){const card=meeting.cardDecisions&&isSolutionTopology(candidate.preparation?.topology)?cardTargets(candidate).find(n=>!['accepted','rejected','alternative','merged','deferred'].includes(meeting.decisions[n.id]?.status)):null;const model=meetingGraph(meeting),node=card&&model.nodes.find(n=>n.id===card.id)||model.nodes.find(n=>n.candidateId===candidate.id&&!n.temporary);meetingSelection=node?.id||`purpose:${candidate.id}`;meetingView.revealId=meetingSelection;meetingView.revealZoom=true;renderProject();const target=[...(app.querySelectorAll?.('[data-meeting-map] [data-cloud-node]')||[])].find(n=>n.dataset.cloudNode===meetingSelection);target?.classList.add('needs-review');target?.focus({preventScroll:true});message(t('이 내용을 먼저 채택하거나 제외해 주세요.'));return;}
      }
      meetingConfirming=action==='meeting-wrap';if(meetingConfirming){mapPreview=false;graphSelection=null;wrapStep=0;}renderProject();if(meetingConfirming)app.querySelector('.meeting-wrap-step')?.scrollIntoView({block:'center'});return;
    }
    if(action==='agenda-view'||action==='agenda-browse-all'){
      const before=agendaBrowseAll;agendaBrowseAll=action==='agenda-view'?button.dataset.view==='all':!agendaBrowseAll;agendaIndex=0;renderProject();
      const pill=app.querySelector('.agenda-view-pill');if(before!==agendaBrowseAll&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)pill?.animate?.([{transform:`translateX(${before?100:0}%)`},{transform:`translateX(${agendaBrowseAll?100:0}%)`}],{duration:220,easing:'ease-out'});
      app.querySelector(`[data-workspace-action="agenda-view"][data-view="${agendaBrowseAll?'all':'recommended'}"]`)?.focus();return;
    }
    if(action==='capacity-answer'){
      const version=epoch;button.disabled=true;
      try{const result=await call('agendas.capacity',{projectId:project.id,nodeId:button.dataset.id,answer:button.dataset.answer,expectedRevision:opening.plan?.revision||0,mapRevision:opening.map?.revision||0,boardRevision:opening.board?.revision||0});if(version===epoch){opening.plan=result.plan;opening.agendaRecommendations=null;renderProject();}}
      catch(error){if(version===epoch){button.disabled=false;message(errorText(error));}}return;
    }
    if(action==='agendas-recommend'){
      if(agendaRecommending)return;const version=epoch,id=project.id;let failure='';agendaRecommending=id;renderProject();
      try{const result=await call('agendas.recommend',{projectId:id,expectedRevision:opening.map?.revision||0,boardRevision:opening.board?.revision||0,meetingRevision:opening.meeting?.revision||0,planRevision:opening.plan?.revision||0,force:!!opening.agendaRecommendations,offset:button.dataset.next===undefined?0:Number(button.dataset.next)});if(version===epoch&&project?.id===id){opening.agendaRecommendations=result.recommendations;agendaIndex=0;agendaBrowseAll=false;}}
      catch(error){failure=errorText(error);}
      finally{agendaRecommending=null;if(version===epoch&&project?.id===id&&projectTab==='sessions'){renderProject();if(failure)message(failure);}}return;
    }
    if(action==='questions-recommend'){
      const version=epoch;button.disabled=true;
      try{const result=await call('questions.recommend',{projectId:project.id,nodeId:button.dataset.id,expectedRevision:opening.map?.revision||0,boardRevision:opening.board?.revision||0});if(version!==epoch)return;opening.questionSuggestions=result.questionSuggestions;planningAgenda=true;projectTab='sessions';renderProject();if(!result.cards.length)message(t('추가로 추천할 질문이 없어요.'));}catch(error){if(version===epoch){button.disabled=false;message(errorText(error));}}return;
    }
    if(action==='memo-plan'){
      const id=button.dataset.id,snapshot={id,topic:null,suggestions:[],busy:true,error:''};memoPlanning=snapshot;renderProject();
      try{const result=await call('memos.recommend',{projectId:project.id,nodeId:id,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0});if(memoPlanning===snapshot){snapshot.suggestions=result.suggestions;snapshot.busy=false;renderProject();}}
      catch(error){if(memoPlanning===snapshot){snapshot.busy=false;snapshot.error=t(error.message||'추천을 가져오지 못했어요. 직접 골라 주세요.');renderProject();}}return;
    }
    if(action==='project-danger'){projectDanger=project.ownerId===state.user.uid?'delete':'leave';renderProject();app.querySelector('[name=confirmation]')?.focus();return;}
    if(action==='member-remove'){removeMember=button.dataset.id;renderProject();return;}
    if(action==='member-remove-cancel'){removeMember='';renderProject();return;}
    if(action==='member-transfer'){projectDanger='transfer';transferTarget=button.dataset.id;renderProject();app.querySelector('.project-transfer-zone')?.scrollIntoView?.({block:'start'});return;}
    if(action==='project-transfer'){projectDanger='transfer';transferTarget='';renderProject();app.querySelector('[name=newOwnerUid]')?.focus();return;}
    if(action==='project-danger-cancel'){projectDanger=null;transferTarget='';renderProject();return;}
    if(action==='requirements-edit'){if(!opening||opening.phase==='preparing'||project.ownerId!==state.user.uid)return;editingRequirements=true;renderProject();return;}
    if(action==='requirements-cancel'){editingRequirements=false;requirementsDraft=null;renderProject();return;}
    if(action==='preparation-agenda'){chooseAgenda(button.dataset.id);renderProject();return;}
    if(action==='proposal-select'){if(!Object.hasOwn(proposalDrafts,button.dataset.id)&&!opening.answers.some(a=>a.uid===state.user.uid&&(a.proposalId||'')===button.dataset.id))return;selectedProposal=button.dataset.id;firstDraft=null;renderProject();return;}
    if(action==='graph-align'){if(projectTab==='sessions'&&!meetingConfirming)meetingPositions={};else graphPositions={};const room=projectTab==='sessions'&&!meetingConfirming?'meeting':'ideas';liveProject?.forgetCanvas?.(room);renderProject();liveProject?.publishCanvas?.(room);return;}
    // Adding: pick the node to link (then write what sits between), attach the next role alone, or copy this node's links.
    if(action==='node-add'||action==='node-add-sibling'){endAdding();adding={mode:action==='node-add'?'pick':'sibling',from:button.dataset.id,texts:[]};mapEditing=null;renderProject();app.querySelector('[data-add-draft]')?.focus();return;}
    if(action==='slot-fill'){const at=slotAnchor(sharedGraph(opening,project.projectType),button.dataset.role,button.dataset.anchor||null);if(!at)return;endAdding();adding={mode:at.mode,from:at.from,role:button.dataset.role,texts:[]};graphSelection=at.from;mapEditing=null;renderProject();app.querySelector('[data-add-draft]')?.focus();return;}
    if(action==='node-add-menu'){addMenu=!addMenu;renderProject();return;}
    if(action==='node-add-append'||action==='node-add-prepend'){adding={...adding,mode:action==='node-add-prepend'?'prepend':'append',role:button.dataset.role,texts:[]};renderProject();app.querySelector('[data-add-draft]')?.focus();return;}
    if(action==='node-add-cancel'){endAdding();renderProject();return;}
    if(action==='material-download'){try{await downloadProjectFile(button.dataset.id,button.dataset.tab);}catch(error){message(errorText(error));}return;}
    // Each agenda validates and saves independently; moving between them keeps its draft.
    if(action==='agendas-finish'||action==='agendas-edit'){
      const form=formControllers[0];if(!form)return;if(action==='agendas-edit'){if(form.ready())await form.edit();}else if(!form.ready())await form.finish();
      const actions=app.querySelector('[data-agenda-forms-actions]');if(actions)actions.outerHTML=agendaFormsActions();return;
    }
    if(action==='source-create'||action==='source-edit'){
      evidenceController?.dispose();evidenceController=null;
      const node=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===button.dataset.id&&!n.temporary),source=action==='source-edit'&&opening.resources?.find(s=>s.id===button.dataset.source);if(!node||action==='source-edit'&&!source)return;
      const used=new Set(node.evidence?.map(e=>e.id)),reusable=!source?(opening.resources||[]).filter(s=>!used.has(s.id)):[];
      const dialog=document.createElement('dialog');dialog.className='source-editor';dialog.setAttribute('aria-label',t(source?'자료 수정':'관련 자료 추가'));dialog.innerHTML=`<header><h3>${t(source?'자료 수정':'관련 자료 추가')}</h3>${reusable.length?`<button type="button" class="text source-editor-pick" data-evidence-pick>${icon('link')} ${t('자료실에서 가져오기')}</button>`:''}<button type="button" class="icon-button" data-evidence-close aria-label="${t('닫기')}">${icon('close')}</button></header><p class="evidence-target">${esc(node.content)}</p><div data-evidence-form></div>`;app.append(dialog);dialog.showModal();dialog.querySelector('[data-evidence-close]').addEventListener('click',()=>dialog.close());dialog.querySelector('[data-evidence-pick]')?.addEventListener('click',()=>{dialog.close();pickSource(app,reusable,{t,esc,icon,rendered:loadImages},async picked=>{await saveProjectData('sources.attach',{nodeId:node.id,sourceId:picked.id,sourceRevision:picked.revision,expectedRevision:opening.map?.revision||0});renderProject();});});dialog.addEventListener('close',()=>dialog.remove());
      const d=formDraft(null,null,{role:'evidence'});d.materials=[source?structuredClone(source.material):{text:'',blocks:[]}];let savedSource=source||null;
      const editor=mountPreparationForm(dialog.querySelector('[data-evidence-form]'),d,{t,esc,icon,sourceMode:true,agenda:{role:'evidence'},classify:classifyEvidence,linkPreview,targets:[{label:node.label||'',content:node.content||''}],upload:file=>uploadProjectFile(project.id,file),imageUrl:projectFileUrl,rendered:loadImages,save:async input=>{
        const material=input.preparation.materials?.[0];if(!material)throw Error(t('자료를 넣어 주세요.'));
        const result=await saveProjectData('sources.save',{...(savedSource?{sourceId:savedSource.id}:{}),expectedRevision:savedSource?.revision||0,material:{text:material.text||material.usage||'',blocks:material.blocks,...(material.category?{category:material.category}:{})}});savedSource=result.resources.find(s=>s.id===result.sourceId);
        if(!savedSource)throw Error(t('자료를 찾지 못했어요.'));
        if(!source)await saveProjectData('sources.attach',{nodeId:node.id,sourceId:savedSource.id,sourceRevision:savedSource.revision,expectedRevision:opening.map?.revision||0});
        if(dialog.isConnected){dialog.close();renderProject();}return {answer:{revision:1}};
      }});dialog.addEventListener('close',()=>editor.dispose());return;
    }
    if(action==='agenda-scope'){const card=activeAgendas().find(c=>c.id===button.dataset.id)||preparationCards(opening,project.projectType).find(c=>c.id===button.dataset.id);if(card)openAgendaScope(card);return;}
    if(action==='source-attach'){
      const nodeId=button.dataset.id,used=new Set(sharedGraph(opening,project.projectType).nodes.find(n=>n.id===nodeId)?.evidence?.map(e=>e.id));
      pickSource(app,(opening.resources||[]).filter(s=>!used.has(s.id)),{t,esc,icon,rendered:loadImages,},async source=>{await saveProjectData('sources.attach',{nodeId,sourceId:source.id,sourceRevision:source.revision,expectedRevision:opening.map?.revision||0});renderProject();});return;
    }
    if(action==='source-detach'){const source=opening.resources?.find(s=>s.id===button.dataset.source);if(!source)return;button.disabled=true;try{await saveProjectData('sources.detach',{nodeId:button.dataset.id,sourceId:source.id,sourceRevision:source.revision,expectedRevision:opening.map?.revision||0});renderProject();}catch(error){button.disabled=false;message(error.message);}return;}
    if(action==='material-cancel'){materialEditing=null;renderProject();return;}
    if(['material-add','material-edit','material-remove'].includes(action)){
      const node=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===button.dataset.id),index=Number(button.dataset.index),block=node?.material?.blocks[index];
      if(action!=='material-add'&&!block)return;
      materialEditing={mode:action.slice(9),kind:block?.kind||button.dataset.kind,nodeId:node?.id||'',index,block:block?structuredClone(block):{kind:button.dataset.kind},revision:opening.map?.revision||0,meetingRevision:opening.meeting?.revision||0};renderProject();return;
    }
    if(action==='image-open'){
      const reused=opening.resources?.find(s=>s.material.blocks.some(b=>b.kind==='image'&&b.file.path===button.dataset.id));
      if(reused&&projectTab==='ideas'&&sharedGraph(opening,project.projectType).nodes.find(n=>n.id===button.dataset.node)?.evidence?.length){const block=reused.material.blocks.find(b=>b.file?.path===button.dataset.id);mountImageEditor(app,{file:block.file,editable:true,load:()=>projectFileUrl(block.file.path),upload:file=>uploadProjectFile(project.id,file),t,esc,icon,apply:async file=>{const material=structuredClone(reused.material);material.blocks.find(b=>b.file?.path===block.file.path).file=file;await saveProjectData('sources.save',{sourceId:reused.id,expectedRevision:reused.revision,material:{text:material.text||'',blocks:material.blocks}});renderProject();}});return;}
      const selected={path:button.dataset.id,name:button.dataset.tab,nodeId:button.dataset.node,index:Number(button.dataset.index)},version=epoch,projectId=project.id;
      const node=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===selected.nodeId),block=node?.material?.blocks?.[selected.index];
      const editable=!!(block?.kind==='image'&&block.file.path===selected.path&&!meetingConfirming&&(['ideas','materials'].includes(projectTab)||projectTab==='sessions'&&!!state.user&&opening.meeting?.phase==='active'));
      const expectedRevision=opening.map?.revision||0,expectedMeetingRevision=opening.meeting?.revision||0,roundId=opening.roundId||null,meetingId=opening.meeting?.id;
      mountImageEditor(app,{file:editable?block.file:{path:selected.path,name:selected.name},editable,load:()=>projectFileUrl(selected.path),upload:file=>uploadProjectFile(projectId,file),t,esc,icon,apply:async file=>{
        if(version!==epoch)throw Error(t('프로젝트가 바뀌었습니다. 다시 열어 주세요.'));
        try{let result;
          if(file.path===selected.path){const material=structuredClone(node.material);delete material.target;material.text??='';material.blocks[selected.index].file=file;result=await call('map.material',{projectId,nodeId:selected.nodeId,material,expectedRevision,expectedMeetingRevision});}
          else result=await call('map.image',{projectId,nodeId:selected.nodeId,index:selected.index,path:selected.path,file,expectedRevision,expectedMeetingRevision,roundId,...(meetingId?{meetingId}:{})});
          if(version!==epoch)return;if(result.map)opening.map=result.map;if(result.meeting)opening.meeting=result.meeting;renderProject();
        }catch(error){throw Error(errorText(error));}
      }});return;
    }
    if(['agenda-jump','preparation-prev','preparation-next'].includes(action)){const agendas=activeAgendas(),at=agendas.findIndex(a=>a.id===activeAgenda()?.id),next=action==='agenda-jump'?+button.dataset.id:at+(action==='preparation-next'?1:-1);if(agendas[next]){chooseAgenda(agendas[next].id);renderProject();}return;}
    if(action==='agenda-drop-cancel'){agendaDropping=null;renderProject();return;}
    // Closing a tab is instant unless someone already wrote for that agenda; then it asks once.
    if(action==='agenda-drop'||action==='agenda-drop-confirm'){
      const id=button.dataset.id,written=(opening.preparations||[]).some(p=>p.agendaId===id)||opening.answers.some(a=>agendaIdFor(a)===id&&a.content?.trim())||Object.values(proposalDrafts).some(d=>d?.agendaId===id&&formSubmission(d).answer.trim());
      if(action==='agenda-drop'&&written){agendaDropping=id;renderProject();return;}
      if(busy)return;busy=true;const version=epoch;
      try{const result=await call('agendas.drop',{projectId:project.id,roundId:opening.roundId||null,agendaId:id});if(version===epoch){Object.assign(opening,{agenda:result.agenda,agendas:result.agendas,requirements:result.requirements,plan:result.plan});agendaDropping=null;renderProject();}}
      catch(error){if(version===epoch)message(errorText(error));}finally{busy=false;}return;
    }
    if(action==='links-toggle'){linksOpen=!linksOpen;renderProject();return;}
    if(action==='memo-pick'){pickMemoParent(button.dataset.id);return;}
    if(action==='memo-link-cancel'){memoLinking=null;renderProject();return;}
    if(action==='memo-link-target'){const graph=projectTab==='sessions'?meetingGraph(opening.meeting):sharedGraph(opening,project.projectType);if(!memoLinking||!memoParents(graph,memoLinking).some(n=>n.id===button.dataset.id))return;}
    if(['rebuttal-start','rebuttal-edit','rebuttal-cancel'].includes(action)){rebutting=action==='rebuttal-cancel'?null:{nodeId:button.dataset.node||button.dataset.id,id:action==='rebuttal-edit'?button.dataset.id:null};renderProject();app.querySelector('[data-rebuttal-question]')?.focus();return;}
    if(action==='ai-open-node'){showIdeaNode(button.dataset.id);return;}
    if(action==='ai-panel'){
      const id=button.dataset.id;
      if(aiPanel===id)return;
      aiPanel=id;
      renderProject();
      if(id==='tools'||(id==='team-setup'&&!opening?.work?.canSend))void paintAiMine();
      app.querySelector('.ai-nav [aria-current="page"]')?.focus();
      globalThis.scrollTo?.({top:0,left:0});
      return;
    }
    if(action==='open-ai-settings'){await openSettings();app.querySelector('#ai-settings-title')?.focus();app.querySelector('#ai-settings-title')?.scrollIntoView?.({block:'start'});return;}
    if(action==='ai-intro-later'){aiIntro=false;renderHome();return;}
    if(action==='ai-intro-connect'){aiIntro=false;await openSettings();app.querySelector('#ai-settings-title')?.focus();app.querySelector('#ai-settings-title')?.scrollIntoView?.({block:'start'});return;}
    if(action==='team-setup-tab'){
      const panel=app.querySelector('[data-team-setup-panel]');
      if(!panel||teamSetupTab===button.dataset.id)return;
      teamSetupTab=button.dataset.id;
      button.parentElement.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
      button.setAttribute('aria-pressed','true');
      panel.innerHTML=renderTeamAiCategory(opening.work);
      return;
    }
    if(action==='team-catalog-purpose'){const panel=app.querySelector('[data-team-setup-panel]');catalogPurpose=button.dataset.id;if(panel){panel.innerHTML=renderTeamAiCategory(opening.work);panel.querySelector(`[data-workspace-action="team-catalog-purpose"][data-id="${catalogPurpose}"]`)?.focus();}return;}
    if(action==='team-catalog-remove'){
      if(busy)return;busy=true;button.disabled=true;const version=epoch;
      try{const result=await call('mcp.teamCatalog',{projectId:project.id,op:'remove',id:button.dataset.id});if(version===epoch){opening.work.customTools=result.customTools;opening.work.setupUpdate=result.setupUpdate;const panel=app.querySelector('[data-team-setup-panel]');if(panel)panel.innerHTML=renderTeamAiCategory(opening.work);paintTeamAiStatus(opening.work);}}
      catch(error){if(version===epoch)message(errorText(error));}finally{busy=false;button.disabled=false;}
      return;
    }
    if(action==='team-setup-update'){
      if(busy||!opening?.work)return;
      openSetupApplyDialog(opening.work);
      return;
    }
    if(action==='team-catalog'){
      if(busy)return;busy=true;button.disabled=true;
      const version=epoch;
      try{
        const input={projectId:project.id,id:button.dataset.id,enabled:button.getAttribute('aria-checked')!=='true'};
        const result=await call('mcp.teamCatalog',input);
        if(version===epoch){
          opening.work.setupUpdate=result.setupUpdate;
          for(const control of app.querySelectorAll('[data-workspace-action="team-catalog"]')){
            control.setAttribute('aria-checked',String(result.setupUpdate.selected.includes(control.dataset.id)));
          }
          paintTeamAiStatus(opening.work);
        }
      }catch(error){if(version===epoch)message(errorText(error));}finally{busy=false;button.disabled=false;}
      return;
    }
    if(action==='ai-access'){
      if(busy)return;
      busy=true;const id=button.dataset.id,uid=state.user.uid,enabled=button.getAttribute('aria-checked')!=='true';
      try{
        await call('mcp.access',{projectId:id,enabled});
        if(state.user?.uid!==uid)return;
        const cached=aiMine?.projects?.find(p=>p.id===id);
        if(cached)cached.aiAllowed=enabled;
        if(project?.id===id&&opening?.work){
          opening.work.aiAllowed=enabled;
          opening.work.canSend=enabled&&!!opening.work.tokens?.some(k=>k.write&&(k.oauth||k.lastUsedAt));
        }
        for(const control of app.querySelectorAll('[data-workspace-action="ai-access"]')){
          if(control.dataset.id===id)control.setAttribute('aria-checked',String(enabled));
        }
      }catch(error){if(button.isConnected)message(errorText(error));}finally{busy=false;}
      return;
    }
    if(action==='mcp-mine-revoke'){
      if(busy||!await confirmAiDisconnect(button)||busy||!button.isConnected)return;
      busy=true;
      try{
        await call('mcp.mine',{op:'revoke',id:button.dataset.id,projectId:button.dataset.project||undefined});
        await paintAiMine();
        (app.querySelector('[data-ai-connections] .ai-disconnect')||app.querySelector('.ai-clients [aria-pressed=true]'))?.focus();
      }catch(error){message(errorText(error));}
      finally{busy=false;}
      return;
    }
    if(action==='ai-client'){
      const id=button.dataset.id,panel=app.querySelector('[data-ai-client-panel]');
      if(!panel||aiClient===id||!Object.hasOwn(aiClients,id))return;
      aiClient=id;
      button.parentElement.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
      button.setAttribute('aria-pressed','true');
      // A tool's panel opened once stays in the page while another is shown, so switching back does not fetch and lay out its
      // pictures again (2026-11-23, user: "도구마다 전환할 때, 이미지들이 다시 다 새로 불러와지는 거 같은데"). A panel that showed a
      // one-time token is dropped, since the token is cleared on switching.
      for(const view of panel.querySelectorAll('[data-ai-client-view]')){if(view.querySelector('.mcp-new-token'))view.remove();else view.hidden=true;}
      let view=panel.querySelector(`[data-ai-client-view="${id}"]`);
      if(!view){view=panel.ownerDocument.createElement('div');view.dataset.aiClientView=id;view.innerHTML=renderAiConnection(true);panel.append(view);}
      view.hidden=false;
      return;
    }
    if(action==='mcp-deny'){try{const result=await call('mcp.approve',{requestId:mcpRequest,deny:true});location.assign(result.redirect);}catch(error){message(errorText(error));}return;}
    if(action==='mcp-token-revoke'){if(busy||!await confirmAiDisconnect(button)||busy||!button.isConnected)return;busy=true;try{for(const id of button.dataset.id.split(',').filter(Boolean))await call('mcp.tokens',{projectId:project.id,op:'revoke',id});}catch(error){message(errorText(error));}finally{busy=false;}await refresh();if(state.user)void paintAiMine();return;}
    if(action==='topic-decide'){const c=lobbyTopics().find(x=>'topic:'+x.id===button.dataset.id),decision=app.querySelector('[data-topic-decision]')?.value.trim(),reason=app.querySelector('[data-topic-reason]')?.value.trim();
      if(!c||!meetingNotes)return;if(!decision){message(t('정한 것을 적어 주세요.'));return;}
      // The decision goes on the map at once as a node of the topic's kind (map.decide); topics that are not map kinds
      // (발표 구성, 해결법 고르기) stay in the meeting document only.
      if(busy)return;busy=true;
      try{if(NODE_TYPES.nodes[c.role]&&c.id!=='pick-solution'){const result=await call('map.decide',{projectId:project.id,expectedRevision:opening.map?.revision||0,topicId:c.id,text:decision});opening.map=result.map;meetingSelection=result.nodeId;}
        await meetingNotes.append(`### ${topicLabel(c)}\n- ${t('정한 것')}: ${decision}${reason?`\n- ${t('이유')}: ${reason}`:''}`);
        // A decided topic leaves 준비할 안건 (2026-11-20, user: "고쳐봐"); what was prepared stays on its work records.
        if(opening.prepTopics?.[c.id]){const marked=await call('topics.mark',{projectId:project.id,topicId:c.id,on:false});opening.prepTopics=marked.prepTopics;}}catch(error){message(errorText(error));return;}finally{busy=false;}
      meetingAi=null;renderProject();return;}
    if(action==='meeting-ai'){const id=button.dataset.id;meetingAi=meetingAi===id?null:id;const [workId,index]=id.split('|'),it=opening?.work?.records?.find(r=>r.id===workId)?.items?.[Number(index)];if(meetingAi&&(button.dataset.node||it?.decision))meetingSelection=button.dataset.node||it.decision;renderProject();return;}
    if(action==='upkeep-keep'){if(busy)return;busy=true;try{await call('upkeep.keep',{projectId:project.id,key:button.dataset.id});}catch(error){message(errorText(error));}finally{busy=false;}await refresh();return;}
    if(action==='topic-mark'){if(busy)return;busy=true;try{const result=await call('topics.mark',{projectId:project.id,topicId:button.dataset.id,on:button.dataset.on==='1'});opening.prepTopics=result.prepTopics;if(!opening.prepTopics?.[prepWriting])prepWriting=null;}catch(error){message(errorText(error));}finally{busy=false;}renderProject();return;}
    if(action==='prep-write'){
      if(busy)return;const previous=prepWriting;prepWriting=button.dataset.id||null;renderProject();
      if(prepWriting){const area=app.querySelector('textarea[data-prep-write]');if(area?.documentWriter)area.documentWriter.focusText(area.value.length);else area?.focus();}
      else [...(app.querySelectorAll?.('.prep-agenda-add')||[])].find(entry=>entry.dataset.id===previous)?.focus();
      return;
    }
    if(action==='prep-select'){
      if(busy||prepWriting===button.dataset.id)return;
      const id=button.dataset.id,version=epoch;
      if(!opening.prepTopics?.[id]){
        busy=true;
        try{
          const result=await call('topics.mark',{projectId:project.id,topicId:id,on:true});
          if(version!==epoch)return;
          opening.prepTopics=result.prepTopics;
        }catch(error){if(version===epoch)message(errorText(error));return;}finally{busy=false;}
      }
      prepWriting=id;renderProject();app.querySelector('#prep-document-title')?.scrollIntoView?.({block:'nearest'});focusPrepWriter();return;
    }
    if(action==='prep-page'||action==='prep-page-add'){
      if(busy||!prepWriting)return;
      const draft=prepDraft(prepWriting);
      if(action==='prep-page-add'){
        if(draft.pages.length>=12)return;
        draft.pages.push({title:'',text:''});draft.index=draft.pages.length-1;
      }else if(draft.pages[Number(button.dataset.page)])draft.index=Number(button.dataset.page);
      renderProject();focusPrepWriter();return;
    }
    if(action==='prep-read-page'){
      const id=button.dataset.id,index=Number(button.dataset.page);
      prepReading.set(id,index);renderProject();
      [...(app.querySelectorAll?.('[data-workspace-action="prep-read-page"]')||[])].find(el=>el.dataset.id===id&&Number(el.dataset.page)===index)?.focus();
      return;
    }
    if(action==='request-refresh'){
      if(busy)return;
      const version=epoch,projectId=project.id;busy=true;button.disabled=true;
      try{
        const result=await call('projects.get',{projectId});
        if(version!==epoch)return;
        opening.work=result.opening.work;opening.decks=result.opening.decks;
        renderProject();
        app.querySelector('[data-workspace-action="request-refresh"]')?.focus({preventScroll:true});
        message(t('최신 요청 상태를 확인했어요.'),true);
      }catch(error){if(version===epoch)message(errorText(error));}
      finally{busy=false;button.disabled=false;}
      return;
    }
    if(action==='prep-research'){
      if(busy)return;const version=epoch,id=button.dataset.topic||button.dataset.id;busy=true;button.disabled=true;
      try{
        if(!await folderReady()){button.disabled=false;return;}
        const result=await call('topics.research',{projectId:project.id,topicId:id,...chosen()});
        if(version===epoch){opening.work.research=result.research;if(result.deckJobs)opening.work.deckJobs=result.deckJobs;renderProject();}
      }catch(error){if(version===epoch){button.disabled=false;message(errorText(error));}}finally{busy=false;}
      return;
    }
    if(action==='project-folder'||action==='project-folder-status'){
      if(busy)return;
      const version=epoch,id=project.id,uid=state.user?.uid;
      folderConnection?.close();
      folderConnection=connectLocalFolder({uid,project:id,call,mode:action==='project-folder'?'manage':'status',onState:value=>{
        if(version!==epoch||project?.id!==id||state.user?.uid!==uid)return;
        localFolder=value;paintLocalFolder();
      }});
      return;
    }
    if(action==='project-folder-setup'){
      if(busy||localFolder.state!=='connected'||!folderConnection?.setup)return;
      busy=true;button.disabled=true;button.textContent=t('세팅하고 있어요');
      try{
        const changed=await folderConnection.setup();
        message(t('세팅했어요: {files}. 커밋은 확인한 뒤 직접 하세요. {tool}를 다시 열면 tmgo 도구가 보여요.',{files:changed.join(', ')||'-',tool:aiClients[localFolder.provider]||'AI'}),true);
      }catch(error){if(button.isConnected){button.disabled=false;button.textContent=t('세팅하기');}message(errorText(error));}
      finally{busy=false;}
      return;
    }
    if(action==='project-folder-disconnect'){
      if(busy||localFolder.state!=='connected'||!folderConnection?.disconnect)return;
      const choice=await confirmFolderDisconnect(button,localFolder.folder);
      if(!choice.confirmed||busy||!button.isConnected)return;
      busy=true;button.disabled=true;
      try{
        await folderConnection.disconnect({removeCopy:choice.removeCopy});
        message(t(choice.removeCopy?'프로젝트 폴더 연결을 해제하고 로컬 맥락 사본을 지웠어요.':'프로젝트 폴더 연결을 해제했어요.'),true);
      }catch(error){if(button.isConnected)message(errorText(error));}
      finally{busy=false;if(button.isConnected)button.disabled=false;}
      return;
    }
    if(action==='runner-update'){
      if(busy)return;busy=true;button.disabled=true;
      try{await call('mcp.runnerUpdate',{});message(t('내 AI 연결에 업데이트를 보냈어요. 잠시 뒤 최신 버전으로 다시 켜져요.'),true);}
      catch(error){message(errorText(error));}finally{busy=false;button.disabled=false;}
      return;
    }
    // 앱/터미널에서 열기 (delegate-control.mjs chatButton): the runner on the person's computer opens it (decks.openChat).
    if(action==='open-chat-app'){
      if(busy)return;busy=true;button.disabled=true;
      const mode=button.dataset.mode;
      try{await call('decks.openChat',{projectId:project.id,request:button.dataset.id,...(mode?{mode}:{})});message(t(['app','ide'].includes(mode)?'Antigravity IDE에서 작업 폴더를 열어요. 새 대화에 붙여넣기(⌘V)하면 시작 문장이 바로 들어가요.':'내 AI 연결에 알렸어요. 잠시 뒤 대화가 열려요. 열리지 않으면 아래 명령을 터미널에 붙여 넣으세요.'),true);}
      catch(error){message(errorText(error));}finally{busy=false;button.disabled=false;}
      return;
    }
    // 이어서 작업 (functions/mcp-work.mjs decks.continue): the request goes to my runner with the AI, model and effort picked.
    if(action==='deck-continue'||action==='deck-branch'){
      if(busy)return;const version=epoch;busy=true;button.disabled=true;
      try{
        await call('decks.continue',{projectId:project.id,deckId:String(button.dataset.id||'').replace(/^result:/,''),...(action==='deck-branch'?{branch:true}:{}),...chosen()});
        if(version===epoch){
          const dlg=app.querySelector('#workspace-dialog');if(dlg?.open)dlg.close();
          await refreshAiWork(project.id,version);renderProject();
        }
      }
      catch(error){if(version===epoch){button.disabled=false;message(errorText(error));}}finally{busy=false;}
      return;
    }
    if(action==='deck-delete'){
      if(busy)return;
      if(globalThis.confirm&&!globalThis.confirm(t('「{name}」 결과물을 지울까요?',{name:button.dataset.name||''})))return;
      const version=epoch,deckId=button.dataset.id;busy=true;button.disabled=true;
      try{
        await call('decks.delete',{projectId:project.id,deckId});
        if(version===epoch){if(opening?.decks)delete opening.decks[deckId];renderProject();}
      }catch(error){if(version===epoch){button.disabled=false;message(errorText(error));}}finally{busy=false;}
      return;
    }
    if(action==='ai-job'||action==='ai-job-cancel'){
      if(busy)return;const version=epoch;busy=true;button.disabled=true;
      try{
        if(action==='ai-job-cancel')await call('decks.cancel',{projectId:project.id,request:button.dataset.id});
        else{const kind=button.dataset.kind,target=button.dataset.id,old=jobFor(kind,target);
          if(!await folderReady()){button.disabled=false;return;}
          if(old?.failure)await call('decks.cancel',{projectId:project.id,request:old.id});
          await call('ai.job',{projectId:project.id,kind,...chosen(),...(kind==='ingest'?{meetingId:target.slice(8)}:{})});}
        if(version===epoch)await refreshAiWork(project.id,version);
      }catch(error){if(version===epoch){button.disabled=false;message(errorText(error));}}finally{busy=false;}
      return;
    }
    if(action==='prep-save'){
      if(busy)return;
      const area=app.querySelector('textarea[data-prep-write]'),id=button.dataset.id;
      const pages=prepDraft(id).pages.filter(p=>p.title.trim()||p.text.trim());
      if(!pages.length){message(t('준비한 글을 적거나 파일을 올려 주세요.'));area?.documentWriter?.focus();return;}
      if(pages.some(p=>p.text.length>20000)||pages.reduce((n,p)=>n+p.text.length,0)>40000){message(t('한 페이지는 20,000자, 전체 본문은 40,000자까지예요.'));return;}
      const version=epoch;busy=true;button.disabled=true;area.readOnly=true;
      try{await call('topics.prepare',{projectId:project.id,topicId:id,pages});}
      catch(error){if(version===epoch)message(errorText(error));return;}
      finally{busy=false;button.disabled=false;area.readOnly=false;}
      if(version===epoch){delete prepDrafts[id];prepWriting=null;await refresh();}
      return;
    }
    if(action==='prep-edit'){prepEditing=button.dataset.id||null;renderProject();app.querySelector('[data-prep-text]')?.focus();return;}
    if(action==='prep-adopt'){if(busy)return;const [workId,index]=button.dataset.id.split('|'),text=app.querySelector('[data-prep-text]')?.value.trim();if(!text){message(t('고친 내용을 적어 주세요.'));return;}busy=true;
      try{await call('work.decide',{projectId:project.id,workId,index:Number(index),choice:'adopt',text});prepEditing=null;}catch(error){message(errorText(error));}finally{busy=false;}await refresh();return;}
    // Canva로 보내기 (canva.mjs): connect first if needed, then import the deck and open the new design.
    // A PDF result opens inside the service (2026-11-22, user: "되도록 서비스에서 바로 볼 수 있으면").
    // 발표 대본 (deck-brief.mjs script): the Markdown the AI wrote beside the PPT, read in the page and saved as a file.
    if(action==='deck-script'){const dialog=app.querySelector('#workspace-dialog');if(!dialog||dialog.open)return;
      try{const response=await fetch(await projectFileUrl(button.dataset.file));if(!response.ok)throw Error(t('대본을 불러오지 못했어요.'));const text=await response.text(),name=`${button.dataset.name||t('발표')} ${t('대본')}.md`;
        dialog.className='deck-preview deck-script';dialog.addEventListener('close',()=>{dialog.className='';},{once:true});
        dialog.innerHTML=`<form method="dialog" class="deck-preview-dialog"><header><h2>${esc(t('{name} 대본',{name:button.dataset.name||''}))}</h2><button type="button" data-workspace-action="material-download" data-id="${esc(button.dataset.file)}" data-tab="${esc(name)}">${icon('download')} ${t('내려받기')}</button><button class="icon-button" aria-label="${t('닫기')}">${icon('close')}</button></header><article class="markdown-body deck-script-body">${renderMarkdown(text)}</article></form>`;dialog.showModal();}
      catch(error){message(errorText(error));}return;}
    // 작업 맥락 (functions/decks.mjs BUNDLE_FILES): what changed and why, the plan, and the request the AI read, kept with a result.
    if(action==='deck-context'){const dialog=app.querySelector('#workspace-dialog');if(!dialog||dialog.open)return;
      try{const read=async path=>{if(!path)return '';const response=await fetch(await projectFileUrl(path));if(!response.ok)throw Error(t('작업 맥락을 불러오지 못했어요.'));return response.text();};
        const [changes,plan]=await Promise.all([read(button.dataset.changes),read(button.dataset.plan)]),name=button.dataset.name||'';
        const part=(title,text)=>text.trim()?`<section><h3>${esc(t(title))}</h3>${renderMarkdown(text)}</section>`:'';
        const branchButton=button.dataset.continuable==='true'&&myRunner()&&button.dataset.id?`<button type="button" class="primary" data-workspace-action="deck-branch" data-id="result:${esc(button.dataset.id)}">${icon('branch')} ${t('이 맥락에서 새 결과물로 분기')}</button>`:'';
        dialog.className='deck-preview deck-script deck-context';dialog.addEventListener('close',()=>{dialog.className='';},{once:true});
        dialog.innerHTML=`<form method="dialog" class="deck-preview-dialog"><header><h2>${esc(t('{name} 작업 맥락',{name}))}</h2>${branchButton}${button.dataset.request?`<button type="button" data-workspace-action="material-download" data-id="${esc(button.dataset.request)}" data-tab="${esc(`${name} request.json`)}">${icon('download')} ${t('받은 요청')}</button>`:''}<button class="icon-button" aria-label="${t('닫기')}">${icon('close')}</button></header><article class="markdown-body deck-script-body">${part('바뀐 것',changes)+part('계획',plan)||`<p>${esc(t('이 결과물에는 바뀐 것과 계획 기록이 없어요. 받은 요청만 있어요.'))}</p>`}</article></form>`;dialog.showModal();}
      catch(error){message(errorText(error));}return;}
    if(action==='deck-preview'){const dialog=app.querySelector('#workspace-dialog');if(!dialog||dialog.open)return;
      try{const url=await projectFileUrl(button.dataset.file);dialog.className='deck-preview';dialog.addEventListener('close',()=>{dialog.className='';},{once:true});dialog.innerHTML=`<form method="dialog" class="deck-preview-dialog"><header><h2>${esc(button.dataset.name||'')}</h2><button class="icon-button" aria-label="${t('닫기')}">${icon('close')}</button></header><iframe src="${esc(url)}#view=Fit&amp;toolbar=1" title="${esc(button.dataset.name||t('미리보기'))}"></iframe></form>`;dialog.showModal();}
      catch(error){message(errorText(error));}return;}
    if(action==='deck-canva'){
      if(busy)return;busy=true;button.disabled=true;
      const id=button.dataset.id,win=globalThis.open?.('','_blank'),statusLine=app.querySelector('[data-deck-canva-status]');
      const progress=text=>{if(statusLine){statusLine.hidden=false;statusLine.textContent=text;}};
      try{
        const status=await call('canva.status',{}).catch(()=>({configured:false}));
        if(!status.configured){
          await downloadProjectFile(button.dataset.file,button.dataset.name);
          const url='https://www.canva.com/';
          if(win){win.opener=null;win.location=url;}else location.assign(url);
          progress(t('파일을 내려받았어요. Canva에서 가져오기를 선택하세요.'));
          return;
        }
        if(!status.connected){
          const {url}=await call('canva.start',{back:`?workspace=${project.id}&tab=${projectTab}`});
          if(win){win.opener=null;win.location=url;}else location.assign(url);
          progress(t('Canva에 로그인한 뒤 다시 편집을 누르세요.'));
          return;
        }
        progress(t('Canva로 보내는 중이에요…'));
        const {url}=await call('canva.import',{projectId:project.id,deckId:id});
        if(win){win.opener=null;win.location=url;}else location.assign(url);
        progress(t('Canva 디자인을 열었어요.'));
      }catch(error){win?.close();progress(errorText(error));}
      finally{busy=false;button.disabled=false;}
      return;
    }
    if(action==='work-forward'||action==='work-forward-text'||action==='work-decide-text'){if(busy)return;const [workId,index]=button.dataset.id.split('|'),text=action==='work-forward'?null:button.closest('details')?.querySelector('textarea')?.value?.trim();
      if(action!=='work-forward'&&!text){message(t('내용을 적어 주세요.'));return;}busy=true;
      try{await call(action==='work-decide-text'?'work.decide':'work.forward',{projectId:project.id,workId,index:Number(index),...(action==='work-decide-text'?{choice:'adopt'}:{}),...(text?{text}:{})});}catch(error){message(errorText(error));}finally{busy=false;}await refresh();return;}
    if(action==='work-decide'){if(busy)return;const [workId,index,choice,option]=button.dataset.id.split('|');busy=true;
      try{await call('work.decide',{projectId:project.id,workId,index:Number(index),choice,...(option!==undefined?{option:Number(option)}:{})});}catch(error){message(errorText(error));}finally{busy=false;}await refresh();return;}
    if(action==='alternative-choose'){if(busy)return;const [meetingId,set,raw,choice]=button.dataset.id.split('|'),member=meetingId==='solutions'?raw:Number(raw);busy=true;const version=epoch;
      try{const result=await call('map.alternative',{projectId:project.id,meetingId,set:Number(set),member,choice,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0});if(version===epoch&&result.map){opening.map=result.map;renderProject();}}
      catch(error){message(errorText(error));}finally{busy=false;}return;}
    if(action==='plan-done'||action==='plan-open'){if(busy)return;busy=true;const version=epoch;
      try{const result=await call('map.plan',{projectId:project.id,nodeId:button.dataset.id,done:action==='plan-done',expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0});if(version===epoch&&result.map){opening.map=result.map;renderProject();}}
      catch(error){message(errorText(error));}finally{busy=false;}return;}
    if(action==='map-fill'||action==='map-edit'){endAdding();mapEditing=button.dataset.id;graphSelection=button.dataset.id;editCaret=0;renderProject();return;}
    if(action==='link-remove'){const [from,to]=button.dataset.id.split('>');await mapLink({op:'remove',from,to});return;}
    if(action==='link-retarget'){const [from,to]=button.dataset.id.split('>');endAdding();adding={mode:'retarget',from:button.dataset.tab==='from'?from:to,edge:{from,to},keep:button.dataset.tab,texts:[]};mapEditing=null;renderProject();return;}
    if(action==='node-locate'){showIdeaNode(button.dataset.id);return;}
    if(action==='graph-neighbor'){
      const id=button.dataset.id;if(!sharedGraph(opening,project.projectType).nodes.some(n=>n.id===id))return;
      endAdding();mapEditing=null;const shown=ideasGraph().nodes.find(n=>n.futureAgenda?.fills&&(n.futureAgenda.targetIds||[n.futureAgenda.targetId]).includes(id))?.id||id;graphSelection=shown;memoPlanning=null;addMenu=false;graphView.revealId=shown;graphView.focusId=shown;
      renderProject();return;
    }
    if(action==='graph-node'&&adding?.mode==='retarget'){const id=button.dataset.id;if(retargetable(sharedGraph(opening,project.projectType),adding.edge,adding.keep,id))await mapLink({op:'retarget',...adding.edge,newId:id});return;}
    if(action==='graph-node'&&adding){const id=button.dataset.id,plan=['pick','link'].includes(adding.mode)&&linkPlan(sharedGraph(opening,project.projectType),adding.from,id);if(id!==adding.target&&plan){if(!plan.roles.length){await mapLink({op:'add',from:plan.start.id,to:plan.end.id});return;}adding={...adding,mode:'link',target:id,texts:[]};renderProject();app.querySelector('[data-add-draft]')?.focus();}return;}
    if(action==='graph-node'){
      const id=button.dataset.id,node=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===id),text=event.target.closest?.('[data-map-text]');
      if(!meetingConfirming&&state.user&&node&&!node.questionId&&!node.temporary&&(graphSelection===id||event.detail>=2)&&(textPress===id||text)){mapEditing=id;graphSelection=id;editCaret=text?caretOffset(text,event)??pressCaret:pressCaret;renderProject();return;}
      graphSelection=graphSelection===id?null:id;memoPlanning=null;addMenu=false;renderProject();return;
    }
    // Reading only: the record's 회의록 view with the node's place marked and scrolled to (nothing is saved).
    if(action==='node-source'){endAdding();const node=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===button.dataset.id),runId=node?.source?.nodifyRun,meeting=runId&&(opening.history||[]).find(m=>m.nodified?.runId===runId);if(!meeting)return;
      recordMeeting=meeting.id;recordSelection=null;recordView='minutes';projectTab='versions';globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=versions&meeting=${encodeURIComponent(recordMeeting)}`);
      await openRecordSource(runId,opening.map?.nodes?.[node.id]?.content??node.originalContent??node.content);return;}
    if(action==='node-record'){
      endAdding();if(!(opening.history||[]).some(m=>m.id===button.dataset.id))return;
      recordMeeting=button.dataset.id;recordSelection=button.dataset.nodeId||null;recordView=button.dataset.recordView||(recordSelection?'graph':'minutes');projectTab='versions';
      globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=versions&meeting=${encodeURIComponent(recordMeeting)}${recordSelection?`&node=${encodeURIComponent(recordSelection)}`:''}`);
      renderProject();globalThis.scrollTo?.({top:0,left:0});return;
    }
    if(action==='next-agendas'){projectTab='sessions';globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=sessions`);meetingPreparing=false;meetingConfirming=false;if(opening.meeting?.phase!=='active')planningAgenda=true;renderProject();return;}
    if(action==='memo-queue'){const card=agendaCards(opening,project.projectType).find(c=>c.targetId===memoPlanning?.id&&c.role===MEMO_TOPICS.find(t=>t.id===memoPlanning.topic)?.role);if(!card)return;button.dataset.id=card.id;}
    if(action==='graph-fill-gap'){const node=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===button.dataset.id);selectedProposal=node?.proposalId||'';firstDraft=null;
      const gap=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===button.dataset.id&&n.temporary&&n.ownerUid===state.user.uid);if(!gap)return;
      const draft=ensureFirstDraft();draft.stage=draft.fields?'write':draft.raw.trim()?'elements':'write';draft.pen=draft.raw.trim()?gap.role:null;draft.warned='';
      editingRequirements=false;projectTab='sessions';view='projects';globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=sessions`);renderProject();return;
    }
    if(action==='graph-close'){graphSelection=null;renderProject();return;}
    if(action==='idea-view'){projectTab=button.dataset.tab==='materials'?'materials':'ideas';endAdding();globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=ideas${projectTab==='materials'?'&panel=materials':''}`);renderProject();globalThis.scrollTo?.({top:0,left:0});return;}
    if(action==='project-tab'){event.preventDefault?.();if(projectDataController?.dirty?.()&&projectDataController.flush&&await projectDataController.flush()===false)return;await inlineSaveQueue;const next=button.dataset.tab;if(!project||!projectTabs.some(([id])=>id===next))return;view='projects';projectDanger=null;transferTarget='';endAdding();projectTab=next;globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=${projectTab}`);renderProject();globalThis.scrollTo?.({top:0,left:0});return;}
    if(action==='settings'){openSettings();return;}
    if(action==='profile'){openSettings();return;}
    if(action==='back-to-invite'){backToInvite();return;}
    if(action==='profile-cancel'){editing=false;await refresh();return;}
    if(action==='goal-setup'){projectTab='board';globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=board`);renderProject();return;}
    if(action==='create'){creation??={name:demoOn()?DEMO_PROJECT_NAME:'',step:0,requestId:crypto.randomUUID(),goalDraft:null};renderCreation();return;}
    if(action==='creation-back'){creation.step=0;renderCreation();return;}
    if(action==='join'){modal();return;}
    if(action==='modal-close'){app.querySelector('#workspace-dialog').close();return;}
    if(action==='refresh'){await refresh();return;}
    // Empty slots are filled in place; removing asks once, then is kept in the meeting record.
    if(action==='meeting-fill'){meetingEditing=button.dataset.id;meetingSelection=button.dataset.id;editCaret=0;renderProject();return;}

    if(action==='map-remove'){mapRemoving=button.dataset.id;renderProject();return;}
    if(action==='map-remove-cancel'){delete mapDrafts[mapRemoving];mapRemoving=null;mapEditing=null;renderProject();return;}
    if(action==='rebuttal-save'&&!app.querySelector('[data-rebuttal-question]')?.value.trim()){message(t('재논의 질문을 적어 주세요.'));return;}
    const version=epoch;busy=true;button.disabled=true;
    try {
      if(action==='rebuttal-save'||action==='rebuttal-withdraw'){const id=button.dataset.id||undefined,result=await call('map.rebuttal',{projectId:project.id,op:action==='rebuttal-withdraw'?'withdraw':id?'edit':'raise',...(action==='rebuttal-save'?{question:app.querySelector('[data-rebuttal-question]').value,...(id?{}:{nodeId:button.dataset.node})}:{}),...(id?{rebuttalId:id}:{})});if(version===epoch){opening.map=result.map;opening.plan=result.plan;rebutting=null;renderProject();}}
      if(action==='member-remove-confirm'){const result=await call('projects.remove',{projectId:project.id,memberUid:button.dataset.id,expectedRevision:project.accessRevision||0});if(version===epoch){project=result.project;removeMember='';await refresh();}}
      if(action==='map-memo-add'){endAdding();const result=await call('map.memo',{projectId:project.id,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0,parentId:button.dataset.id||null,content:''});if(version===epoch){opening.map=result.map;mapPreview=false;graphSelection=result.memoId;mapEditing=result.memoId;renderProject();}}
      // Detaching is linking to nothing: the memo stays on the map on its own.
      if(action==='memo-link-target'||action==='memo-detach'){
        const id=action==='memo-link-target'?memoLinking:button.dataset.id,parentId=action==='memo-detach'?null:button.dataset.id,active=projectTab==='sessions'&&inMeeting(id),node=(active?meetingGraph(opening.meeting):sharedGraph(opening,project.projectType)).nodes.find(n=>n.id===id);
        const result=await call(active?'meetings.memo':'map.memo',active?{projectId:project.id,roundId:opening.roundId||null,meetingId:opening.meeting.id,expectedRevision:opening.meeting.revision,memoId:id,parentId,content:node.content}:{projectId:project.id,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0,memoId:id,parentId});
        if(version===epoch){if(result.map)opening.map=result.map;if(result.meeting)opening.meeting=result.meeting;memoLinking=null;if(active)meetingSelection=id;else graphSelection=id;renderProject();}
      }
      if(action==='node-add-save'&&adding){
        const plan=additionPlan(sharedGraph(opening,project.projectType),adding);
        if(plan){const result=await call('map.add',{projectId:project.id,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0,mode:adding.mode,nodeId:adding.from,...(adding.mode==='link'?{targetId:adding.target}:{}),...(['append','prepend'].includes(adding.mode)?{role:adding.role}:{}),texts:plan.drafts.map((d,i)=>adding.texts[i]||'')});
          if(version===epoch){opening.map=result.map;endAdding();graphSelection=result.nodeIds[0];renderProject();}}
      }
      if(action==='map-remove-confirm'){
        const id=button.dataset.id,result=await call('map.remove',{projectId:project.id,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0,nodeId:id});
        if(version===epoch){if(result.map)opening.map=result.map;if(result.meeting)opening.meeting=result.meeting;mapRemoving=null;mapEditing=null;delete mapDrafts[id];renderProject();}
      }

      // 합치기 (D201): any member merges the picked same-kind cards into this one, or undoes it.
      if(action==='meeting-merge'||action==='meeting-unmerge'){const snapshot=opening.meeting,ids=[...app.querySelectorAll('[data-merge-pick]:checked')].map(el=>el.value);if(action==='meeting-merge'&&!ids.length){message(t('합칠 카드를 골라 주세요.'));return;}const result=await call('meetings.review',{projectId:project.id,roundId:opening.roundId||null,meetingId:snapshot.id,expectedRevision:snapshot.revision,nodeId:button.dataset.id,...(action==='meeting-merge'?{mergeIds:ids}:{unmerge:true})});if(version===epoch){opening.meeting=result.meeting;meetingSelection=button.dataset.id;renderProject();}}
      if(action==='meeting-misplaced'){const snapshot=opening.meeting;const result=await call('meetings.review',{projectId:project.id,roundId:opening.roundId||null,meetingId:snapshot.id,expectedRevision:snapshot.revision,nodeId:button.dataset.id,misplaced:true});if(version===epoch){opening.meeting=result.meeting;meetingSelection=result.memoId;renderProject();}}
      if(action==='meeting-memo-add'){const snapshot=opening.meeting;const result=await call('meetings.memo',{projectId:project.id,roundId:opening.roundId||null,meetingId:snapshot.id,expectedRevision:snapshot.revision,parentId:button.dataset.id,content:''});if(version===epoch){opening.meeting=result.meeting;meetingPositions[result.memoId]=meetingPositions['memo-add'];meetingSelection=result.memoId;meetingView.revealId=result.memoId;meetingEditing=result.memoId;renderProject();}}
      if(action==='meeting-setup'){
        const snapshot=opening.meeting,result=await call('meetings.prepare',{projectId:project.id,roundId:opening.roundId||null,meetingId:snapshot.id,expectedRevision:snapshot.revision});
        if(version===epoch){opening.meeting=result.meeting;opening.plan=result.plan;meetingPreparing=true;meetingConfirming=false;meetingSelection=null;planningAgenda=activeAgendas().length>0;renderProject();}
      }
      if(action==='meeting-start'){
        if(sharedHere())await formControllers[0]?.flush?.();
        // Agendas nobody finished stay out of this meeting (their drafts stay stored); the owner is told and starts anyway.
        const send=()=>{const people=opening.meeting?.phase==='completed'?[]:opening.preparations||opening.answers.map(a=>({uid:a.uid,stage:a.preparation?.stage||'write',revision:a.revision})),ready=people.filter(p=>p.stage==='ready'&&!p.missingRequired),agendas=activeAgendas(),label=a=>isSolutionTopology(a.topology)?nodeTitle(a.source):t(a.title);
          return {ready,writing:people.filter(p=>p.stage!=='ready'||p.missingRequired).filter(p=>p.revision).length,missing:agendas.filter(a=>!ready.some(p=>(p.agendaId||(agendas.length===1?a.id:null))===a.id)).map(label)};};
        const start=({ready})=>call('meetings.start',{projectId:project.id,roundId:opening.roundId||null,expectedRevision:opening.meeting?.revision||0,answerRevisions:Object.fromEntries(ready.map(p=>[answerKey(p),p.revision])),scopeRevision:opening.requirements?.revision||0,accessRevision:project.accessRevision||0,skipUnprepared:true});
        const situation=({ready,missing,writing})=>!ready.length&&activeAgendas().length?[t('준비를 마친 자료가 없어도 바로 회의를 시작해요. 이야기는 회의 문서에 적고, 작성 중인 준비와 안건은 그대로 남아요.')]:[missing.length?t('아직 준비를 마치지 않은 안건이 있어요: {agendas}. 이 안건은 이번 회의에서 빠지고, 다음에 안건을 고를 때 다시 고를 수 있어요.',{agendas:missing.join(', ')}):'',writing?t('준비를 쓰고 있는 안이 {n}개 있어요. 마치지 않은 안은 이번 회의에 들어가지 않아요.',{n:writing}):''].filter(Boolean);
        let plan=send(),lines=situation(plan);
        if(lines.length&&!await confirmStart(lines))return;
        let result;
        try{result=await start(plan);}
        catch(error){
          // Someone joined, left or changed a preparation since this page loaded: reload, say what that means, and start on the latest state.
          if(!/준비 내용이나 참여자가 바뀌었습니다/.test(error?.message||''))throw error;
          await refresh();if(version!==epoch)return;plan=send();
          if(!await confirmStart([t('그사이 팀원이 들어오거나 준비 내용이 바뀌었어요. 지금 준비를 마친 안 {n}개로 회의를 시작해요.',{n:plan.ready.length}),...situation(plan)]))return;
          result=await start(plan);
        }
        if(version===epoch){opening.meeting=result.meeting;opening.phase='active';planningAgenda=false;meetingPreparing=false;meetingSelection=null;meetingEditing=null;meetingPositions={};meetingConfirming=false;renderProject();}
      }
      if(['agenda-queue','agenda-defer','agendas-start','agendas-meet','memo-queue'].includes(action)){
        const result=await call(['agendas-start','agendas-meet'].includes(action)?'agendas.start':'agendas.choose',{projectId:project.id,meetingId:opening.meeting?.id||null,mapRevision:opening.map?.revision||0,expectedRevision:opening.plan?.revision||0,...(['agendas-start','agendas-meet'].includes(action)?{cardIds:preparationCards(opening,project.projectType).filter(c=>opening.plan?.choices[c.id]==='queued').map(c=>c.id)}:{cardId:button.dataset.id,choice:['agenda-queue','memo-queue'].includes(action)?'queued':'deferred'})});
        if(version===epoch){opening.plan=result.plan;if(['agendas-start','agendas-meet'].includes(action)){planningAgenda=false;selectedAgenda='';selectedProposal='';proposalDrafts={};proposalsLoaded=false;firstDraft=null;meetingPreparing=false;meetingSelection=null;meetingEditing=null;meetingDrafts={};meetingPositions={};requirementsDraft=null;editingRequirements=false;mapPreview=false;await refresh();app.querySelector('.discussion-content')?.scrollIntoView?.({block:'start'});
          // 지금 모여서 회의하기 (D284): the topics start as usual, then the meeting starts at once through the same start
          // (its confirmation says nothing is prepared yet; drafts stay stored). Preparing first is the second button.
          if(action==='agendas-meet')setTimeout(()=>app.querySelector('[data-meeting-entry] [data-workspace-action="meeting-start"]')?.click(),0);}else{agendaIndex=0;memoPlanning=null;renderProject();}}
      }
      if(action==='creation-invite'){const draft=creation;const result=await call('invites.create',{projectId:draft.project.id});if(creation===draft){draft.invite=result;renderCreation();}}
      if(action==='invite'){const result=await call('invites.get',{projectId:project.id});if(version===epoch){inviteResult=result;renderInviteTools();}}
      if(action==='issue-invite'){const result=await call('invites.create',{projectId:project.id});if(version===epoch){inviteResult=result;renderInviteTools();}}
      if(action==='copy-code'||action==='copy-link'){await copyValue(button,button.dataset.value);if(button.dataset.handoff!==undefined){const host=button.closest?.('li, .meeting-focus, .inspector-handoff, .nodify-form-actions, .qa-ai, .record-original header'),doc=globalThis.document;if(host&&doc){host.querySelector('.handoff-note')?.remove();const note=doc.createElement('p');note.className='handoff-note';note.setAttribute('role','status');note.textContent=t(button.dataset.handoff==='ingest'?'복사했어요. 연결한 AI 채팅에 붙여 넣으면 AI가 이 회의 문서를 읽고 맵에 없는 결정을 제안으로 올려요.':button.dataset.handoff==='questions'?'복사했어요. Claude Code나 Codex 채팅에 붙여 넣으면 AI가 교수 피드백 관점으로 질문을 골라 이 탭에 올려요. 넣거나 무시하는 건 팀이 해요.':button.dataset.handoff==='record'?'복사했어요. 연결한 AI 채팅에 붙여 넣으면 AI가 기록에서 찾은 결정을 제안으로 올려요. AI 작업 탭이나 다음 회의에서 채택하거나 빼요.':'복사했어요. Claude Code나 Codex 채팅에 붙여 넣으면 AI가 이 결정대로 작업해요. 결과는 AI 작업 탭과 다음 회의의 정할 것으로 와요.');host.append(note);}}}
    } catch(error){if(version===epoch)message(errorText(error));}finally{busy=false;button.disabled=false;}
  });
  app.addEventListener('input',event=>{if(delegateEvent(event,app,t,{esc,icon}))return;if(prepWriting&&event.target.matches?.('textarea[data-prep-write], [data-prep-title]')){
      const draft=prepDraft(prepWriting),page=draft.pages[draft.index];
      if(event.target.matches('textarea'))page.text=event.target.value;
      else{page.title=event.target.value;const tab=app.querySelector('.prep-document [data-workspace-action="prep-page"][aria-pressed="true"]');if(tab)tab.textContent=page.title||t('페이지 {n}',{n:draft.index+1});}
      return;
    }if(event.target.name==='projectName'&&event.target.closest('[data-workspace-form="project-name"]')){projectNameDraft=event.target.value;syncSettingsBar();return;}if(adding&&event.target.dataset?.addDraft!==undefined){adding.texts[+event.target.dataset.addDraft]=event.target.value;const save=app.querySelector('[data-workspace-action="node-add-save"]');if(save)save.disabled=!Array.from({length:adding.count||0},(_,i)=>adding.texts[i]?.trim()).every(Boolean);return;}const editorId=event.target.dataset?.meetingEditor;if(editorId&&opening?.meeting){const key=`${opening.meeting.id}:${editorId}`;meetingDrafts[key]={...meetingDrafts[key],text:event.target.value};}

    if(event.target.dataset?.mapEditor){mapDrafts[event.target.dataset.mapEditor]=event.target.value;fitEditor(event.target);return;}
    const meetingForm=event.target.closest('[data-workspace-form="meeting-review"]');
    if(meetingForm&&['note','reason','status','check'].includes(event.target.name)){const key=`${meetingForm.dataset.meetingId}:${meetingForm.dataset.nodeId}`;meetingDrafts[key]={...meetingDrafts[key],[event.target.name]:event.target.value};}
    if(settingsDraft&&event.target.closest('[data-workspace-form="settings"]')){const key=event.target.name;if(key.startsWith('public-'))settingsDraft.visibility[key.slice(7)]=event.target.checked;else if(['name','email','github','phone','studentId','color'].includes(key))settingsDraft[key]=event.target.value;syncSettingsBar();}
    if(event.target.dataset?.meetingEditor)fitEditor(event.target);
    if(event.target.name==='answer'&&event.target.closest('[data-workspace-form="opening"]'))answerDraft=event.target.value;
    if(creation&&event.target.closest('[data-workspace-form="create"]')&&event.target.name==='name'){
      creation[event.target.name]=event.target.value;
    }
  });
  app.addEventListener('focusout',async event=>{
    if(painting)return;
    const mapId=event.target.dataset?.mapEditor;
    if(mapId){
      if(busy)return;const version=epoch,text=editorText(event.target),node=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===mapId);if(!node)return;
      if(text===nodeDescription(node)||node.temporary&&!text.trim()){mapEditing=null;renderProject();return;}if(!text.trim()){mapEditing=null;mapRemoving=mapId;graphSelection=mapId;renderProject();return;}
      busy=true;event.target.readOnly=true;
      try{
        const result=await call('map.edit',{projectId:project.id,nodeId:mapId,text,expectedRevision:opening.map?.revision||0,expectedMeetingRevision:opening.meeting?.revision||0});
        if(version===epoch){if(result.map)opening.map=result.map;if(result.meeting)opening.meeting=result.meeting;mapEditing=null;delete mapDrafts[mapId];renderProject();}
      }catch(error){if(version===epoch){mapEditing=mapId;renderProject();message(errorText(error));}}finally{busy=false;event.target.readOnly=false;const clear=afterInlineSave;afterInlineSave=null;clear?.();}return;
    }
    const id=event.target.dataset?.meetingEditor;if(!id||busy||!opening?.meeting||project.ownerId!==state.user.uid&&!meetingCard(opening.meeting,id))return;
    const snapshot=opening.meeting,version=epoch,text=editorText(event.target),memo=snapshot.memos?.[id],node=meetingGraph(snapshot).nodes.find(n=>n.id===id);
    if(!node)return;if(text===nodeDescription(node)||node.temporary&&!text.trim()){meetingEditing=null;renderProject();return;}if(!text.trim()&&!node.temporary){meetingEditing=null;delete meetingDrafts[`${snapshot.id}:${id}`];renderProject();return;}
    busy=true;event.target.readOnly=true;
    try{const result=await call(memo?'meetings.memo':'meetings.review',{projectId:project.id,roundId:opening.roundId||null,meetingId:snapshot.id,expectedRevision:snapshot.revision,...(memo?{memoId:id,content:text}:{nodeId:id,text})});if(version===epoch){opening.meeting=result.meeting;meetingEditing=null;delete meetingDrafts[`${snapshot.id}:${id}`];renderProject();}}
    catch(error){if(version===epoch){meetingEditing=id;renderProject();message(errorText(error));}}finally{busy=false;event.target.readOnly=false;const clear=afterInlineSave;afterInlineSave=null;clear?.();}
  });
  app.addEventListener('keydown',event=>{
    if(delegateEvent(event,app,t,{esc,icon}))return;
    const tab=event.target.closest?.('[data-workspace-action="agenda-view"]');if(tab&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const view=event.key==='Home'?'recommended':event.key==='End'?'all':tab.dataset.view==='all'?'recommended':'all';app.querySelector(`[data-workspace-action="agenda-view"][data-view="${view}"]`)?.click();return;}
    if(busy||loading)return;
    if(event.key==='Escape'&&memoLinking){event.preventDefault();memoLinking=null;renderProject();return;}
    if(event.target.dataset?.mapEditor){if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();event.target.blur();}if(event.key==='Escape'){event.preventDefault();delete mapDrafts[event.target.dataset.mapEditor];mapEditing=null;renderProject();}return;}
    if(event.target.dataset?.meetingEditor){if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();event.target.blur();}if(event.key==='Escape'){event.preventDefault();meetingEditing=null;delete meetingDrafts[`${opening.meeting.id}:${event.target.dataset?.meetingEditor}`];renderProject();}return;}
    if(event.key==='F2'&&!memoLinking&&!!state.user&&opening?.meeting?.phase==='active'){const id=event.target.closest('[data-cloud-node]')?.dataset.cloudNode;if(meetingGraph(opening.meeting).nodes.some(n=>n.id===id&&!n.temporary)){event.preventDefault();meetingSelection=id;meetingEditing=id;renderProject();}}
  });
  app.addEventListener('submit',async event=>{
    const form=event.target.closest('[data-workspace-form]');if(!form)return;event.preventDefault();if(busy||firstDraft?.busy)return;
    const kind=form.dataset.workspaceForm,data=Object.fromEntries(new FormData(form));
    // The AI tool's sign-in page opens in its own window while the click still allows it, so this page can stay and say what happened.
    const handoff=kind==='mcp-approve'?globalThis.open?.('','_blank'):null;
    if(kind==='setup-apply'){
      if(!opening?.work)return;
      const checkedConns=[...(form.querySelectorAll?.('input[name="connection"]:checked')||[])];
      const connections=checkedConns.length?checkedConns.flatMap(el=>String(el.value||'').split(',').filter(Boolean)):(data.connection?String(data.connection).split(',').filter(Boolean):[]);
      if(!connections.length){const s=form.querySelector?.('[data-workspace-status]');if(s){s.hidden=false;s.textContent=t('적용할 연결을 하나 이상 골라 주세요.');}return;}
      const targetSet=new Set();
      if(checkedConns.length){
        for(const el of checkedConns){
          const tool=el.dataset?.tool||'other';
          if(tool==='claude')targetSet.add('claude');
          else if(['codex','antigravity'].includes(tool))targetSet.add('agents');
          else{targetSet.add('claude');targetSet.add('agents');}
        }
      }else{
        for(const id of connections){
          const tok=(opening.work.tokens||[]).find(k=>k.id===id),tool=tok?connectedTool(tok.label):'other';
          if(tool==='claude')targetSet.add('claude');
          else if(['codex','antigravity'].includes(tool))targetSet.add('agents');
          else{targetSet.add('claude');targetSet.add('agents');}
        }
      }
      const targets=targetSet.size?[...targetSet]:['claude','agents'];
      const checkedPkgs=[...(form.querySelectorAll?.('input[name="pkg"]:checked')||[])];
      const packages=checkedPkgs.length||form.querySelectorAll?.('input[name="pkg"]')?.length?checkedPkgs.map(el=>el.value).filter(Boolean):(Array.isArray(data.pkg)?data.pkg:data.pkg?[data.pkg]:[]);
      const rulesBox=form.querySelector?.('input[name="includeRules"]');
      const includeRules=rulesBox&&'checked' in rulesBox?!!rulesBox.checked:data.includeRules!==false&&data.includeRules!=='0';
      const version=epoch,status=form.querySelector?.('[data-workspace-status]');
      busy=true;form.querySelectorAll?.('button,input')?.forEach?.(b=>b.disabled=true);
      try{
        const result=await call('mcp.setupUpdate',{projectId:project.id,connections,targets,packages,includeRules});
        if(version===epoch){
          opening.work.setupUpdate=result.setupUpdate;
          app.querySelector('#workspace-dialog')?.close?.();
          paintTeamAiStatus(opening.work);
          app.querySelector('[data-team-setup-status]')?.focus?.();
        }
      }catch(error){if(version===epoch){const text=errorText(error);if(status){status.hidden=false;status.textContent=text;}else message(text);}}
      finally{busy=false;form.querySelectorAll?.('button,input')?.forEach?.(b=>b.disabled=false);}
      return;
    }
    if(kind==='outline-name'){
      const mode=outlineNaming;if(!mode||!data.name?.trim())return;
      busy=true;
      try{
        await projectDataController?.flush?.();
        const id=mode==='new'?crypto.randomUUID():outlineId,doc=mode==='new'?null:outlineDocument(opening.outline,id);
        await saveProjectData('project-data.save',{kind:'outline',...(id?{outlineId:id}:{}),expectedRevision:doc?.revision||0,value:{name:data.name,sections:doc?.sections||[]}});
        selectOutline(id);
      }catch(error){message(errorText(error));}
      finally{busy=false;}
      return;
    }
    if(kind==='create'){
      if(!creation||form.dataset.requestId!==creation.requestId)return;
      if(creation.step===2){location.assign(`?workspace=${creation.project.id}&tab=sessions`);return;}
      if(creation.step!==0)return;creation.name=data.name||'';
      if(!creation.name.trim()){const status=form.querySelector('[data-workspace-status]');status.hidden=false;status.textContent=t('프로젝트 이름을 입력해 주세요.');return;}
      // No 일정과 목표 step (2026-11-20): the schedule tab is hidden, so nothing would show what was entered there. A title creates
      // the project and goes straight to the invitation.
      if(creation.step===0){const status=form.querySelector('[data-workspace-status]'),submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
        createWithGoal({value:{events:[],goals:[]}}).catch(error=>{if(submit)submit.disabled=false;if(status){status.hidden=false;status.textContent=error.message;}});return;}
    }
    if(kind==='project-transfer'){
      if(project.ownerId!==state.user.uid||!members.some(m=>m.uid===data.newOwnerUid&&m.uid!==state.user.uid))return;
      if(transferTarget!==data.newOwnerUid){transferTarget=data.newOwnerUid;renderProject();return;}
    }
    if(kind==='project-delete'&&data.confirmation!==project.name){const status=form.querySelector('[data-workspace-status]');status.hidden=false;status.textContent=t('프로젝트 이름을 정확히 입력해 주세요.');return;}
    const version=epoch,uid=state.user?.uid;
    busy=true;form.querySelectorAll('button,input,textarea,select').forEach(b=>b.disabled=true);
    if(kind==='requirements')app.querySelectorAll?.('[data-first-session] button,[data-first-session] textarea').forEach(el=>el.disabled=true);
    const status=form.querySelector('[data-workspace-status]');
    try {
      if(kind==='material-edit'&&materialEditing){
        const d=materialEditing,materialProjectId=project.id,nodeId=d.mode==='add'&&!d.nodeId?data.nodeId:d.nodeId,node=sharedGraph(opening,project.projectType).nodes.find(n=>n.id===nodeId);
        if(!node)throw Error(t('자료를 연결할 노드를 골라 주세요.'));
        const material={text:node.material?.text||'',blocks:structuredClone(node.material?.blocks||[])};
        if(d.mode==='remove')material.blocks.splice(d.index,1);
        else{let block={...d.block};const chosen=form.querySelector('[data-material-file]')?.files?.[0];
          if(['image','file'].includes(d.kind)){if(!chosen&&!block.file)throw Error(t('파일을 골라 주세요.'));if(chosen&&d.kind==='image'&&!chosen.type.startsWith('image/'))throw Error(t('이미지 파일을 골라 주세요.'));if(chosen&&chosen.size>10*1024*1024)throw Error(t('파일은 10MB까지 올릴 수 있어요.'));if(chosen)block.file=await uploadProjectFile(materialProjectId,chosen);if(data.name?.trim())block.file.name=data.name.trim();}
          else if(d.kind==='link'){block={...block,url:data.url.trim()};if(block.preview?.url!==block.url){delete block.preview;const preview=await linkPreview(block.url).catch(()=>null);if(preview)block.preview=preview;}}
          else{block={...block,quote:data.quote};if(data.source?.trim())block.source=data.source.trim();else delete block.source;}
          if(d.mode==='edit')material.blocks[d.index]=block;else material.blocks.push(block);
        }
        if(version!==epoch)return;
        const result=await call('map.material',{projectId:materialProjectId,nodeId,material,expectedRevision:d.revision,expectedMeetingRevision:d.meetingRevision});
        if(version===epoch){if(result.map)opening.map=result.map;if(result.meeting)opening.meeting=result.meeting;materialEditing=null;renderProject();}
      }
      if(kind==='meeting-review'||kind==='meeting-finish'){
        const picked=kind==='meeting-finish'&&nodifyPicks(nodifyScope()),input={projectId:project.id,roundId:opening.roundId||null,meetingId:form.dataset.meetingId,expectedRevision:Number(form.dataset.revision),...(picked?{nodify:{runId:picked.runId,picks:picked.picks,...(Object.keys(picked.edits||{}).length?{edits:picked.edits}:{}),...(Object.keys(picked.anchors||{}).length?{anchors:picked.anchors}:{}),...(picked.followUps?.length?{followUps:picked.followUps}:{}),...(picked.links?.add?.length||picked.links?.remove?.length?{links:picked.links}:{})}}:{}),...(kind==='meeting-review'?{nodeId:form.dataset.nodeId,status:data.status,reason:data.reason||'',...(data.status==='accepted'&&data.check!==undefined?{check:data.check}:{})}:{})};
        const result=await call(kind==='meeting-review'?'meetings.review':'meetings.finish',input);if(picked)clearNodifyPicks(nodifyScope());
        if(version===epoch){opening.meeting=result.meeting;if(result.map)opening.map=result.map;meetingConfirming=false;if(result.sharedMappings){opening.sharedRevision=result.sharedRevision||0;opening.sharedMappings=result.sharedMappings;if(result.resources)opening.resources=result.resources;mapPreview=false;graphSelection=null;}if(kind==='meeting-finish'){opening.questionSuggestions=null;planningAgenda=false;opening.history=[result.meeting,...(opening.history||[])];opening.phase='planning';agendaIndex=0;projectTab='sessions';globalThis.history?.replaceState(null,'',`?workspace=${project.id}&tab=sessions`);}if(kind==='meeting-review')delete meetingDrafts[`${form.dataset.meetingId}:${form.dataset.nodeId}`];renderProject();if(kind==='meeting-finish')app.querySelector('[data-agenda-deck]')?.scrollIntoView?.({block:'start'});}
      }
      if(kind==='project-transfer'){const result=await call('projects.transfer',{projectId:project.id,newOwnerUid:data.newOwnerUid,expectedRevision:Number(form.dataset.revision)});if(version===epoch){project=result.project;members=members.map(m=>({...m,role:m.uid===project.ownerId?'owner':'member'}));projectDanger=null;transferTarget='';inviteResult=null;renderProject();message(t('소유권을 넘겼습니다. 이제 팀원으로 참여합니다.'),true);}}
      if(kind==='invite-recover'){const result=await call('invites.get',{projectId:project.id,code:data.code});if(version===epoch){inviteResult=result;renderInviteTools();}}
      if(kind==='project-leave'||kind==='project-delete'){await call(kind==='project-leave'?'projects.leave':'projects.delete',{projectId:project.id,expectedRevision:Number(form.dataset.revision),...(kind==='project-delete'?{confirmation:data.confirmation}:{})});if(version===epoch&&state.user?.uid===uid)location.assign('./');}
      if(kind==='project-name'){const result=await call('projects.rename',{projectId:project.id,name:data.projectName,expectedRevision:Number(form.dataset.revision)});if(version===epoch){projectNameDraft=null;project=result.project;projects=projects.map(p=>p.id===project.id?project:p);renderProject();}return;}
      if(kind==='settings'){const fields=Object.fromEntries(['name','email','github','phone','studentId'].map(key=>[key,data[key]||'']));const visibility=Object.fromEntries(['name','email','github','phone','studentId'].map(key=>[key,key==='name'||data[`public-${key}`]==='on']));const result=await call('profile.save',{...fields,visibility,color:data.color||''});if(version===epoch){savePreferences();profile=result.profile;setAccountProfile(uid,profile&&{...profile,color:peerColor(uid,profile.color)});members=members.map(member=>member.uid===uid?{...member,color:profile.color,...Object.fromEntries(['name','email','github','phone','studentId'].map(key=>[key,key==='name'||profile.visibility?.[key]===true?profile[key]||'':'']))}:member);settingsDraft=null;if(invitation){backToInvite();return;}renderSettings();}}
      if(kind==='profile'){if(!profile)aiIntro=true;const fields=Object.fromEntries(['name','email','github','phone','studentId'].map(key=>[key,data[key]||'']));await call('profile.save',{...fields,visibility:Object.fromEntries(['name','email','github','phone','studentId'].map(key=>[key,key==='name'||data[`public-${key}`]==='on']))});if(version===epoch){editing=false;await refresh();}}
      if(kind==='requirements'){const {'prep-method':method,...items}=data,result=await call(form.dataset.start==='true'?'projects.start':'projects.requirements',{projectId:project.id,roundId:opening.roundId||null,items,...(method?{method}:{}),expectedRevision:Number(form.dataset.revision)});if(version===epoch){opening.requirements=result.requirements;opening.phase=result.phase;opening.question=result.question||openingQuestion(result.requirements.items);requirementsDraft=null;editingRequirements=false;renderProject();app.querySelector('[data-first-input=raw]')?.focus();}}
      if(kind==='opening'){const result=await call('projects.answer',{projectId:project.id,roundId:opening.roundId||null,answer:data.answer,expectedRevision:Number(form.dataset.revision)});if(version===epoch){opening.answers=opening.answers.filter(a=>a.uid!==uid).concat({uid,...result.answer});answerDraft=null;renderProject();message(t('첫 답변을 저장했어요.'),true);}}
      if(kind==='join')location.assign(`?invite=${encodeURIComponent(data.code.trim())}`);
      if(kind==='team-catalog-add'){
        const result=await call('mcp.teamCatalog',{projectId:project.id,op:'add',url:data.url,purpose:data.purpose,category:teamSetupTab});
        if(version===epoch){opening.work.customTools=result.customTools;const panel=app.querySelector('[data-team-setup-panel]');if(panel)panel.innerHTML=renderTeamAiCategory(opening.work);message(t('목록에 추가했어요. 켜면 팀 AI 설정에 들어가요.'),true);}
        return;
      }
      if(kind==='ai-team-setup'){
        const setup={...opening.work.teamSetup,rules:{enabled:true,text:data.rules||''}};
        const result=await call('mcp.teamSetup',{projectId:project.id,setup});
        if(version===epoch){opening.work.teamSetup=result.setup;opening.work.setupUpdate=result.setupUpdate;renderProject();message(t('저장했어요.'),true);}
        return;
      }
      if(kind==='mcp-token-create'&&data.where==='personal'){
        const panel=app.querySelector('[data-ai-client-panel]');
        const result=await call('mcp.mine',{op:'create',label:data.label,write:data.write==='on'});
        if(panel===app.querySelector('[data-ai-client-panel]')&&panel&&aiClient==='other'&&state.user?.uid===uid){
          panel.innerHTML=renderAiConnection(true,result.token);
          app.querySelector('.mcp-new-token button')?.focus();
        }
        if(state.user?.uid===uid)await paintAiMine();
        return;
      }
      if(kind==='mcp-approve'){let result;try{result=await call('mcp.approve',{requestId:mcpRequest,projectId:data.projectId,write:data.write==='on'});}catch(error){handoff?.close();throw error;}
        if(!handoff){location.assign(result.redirect);return;}
        handoff.location=result.redirect;
        // A local callback (Claude Code, Codex) has the code as soon as the page is asked for; that window can go.
        if(/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(result.redirect))setTimeout(()=>{try{handoff.close();}catch{}},4000);
        renderMcpDone(data.projectId);return;}
      if(kind==='accept'){const result=await call('invites.accept',{code:invitation});if(state.user?.uid===uid)location.assign(`?workspace=${result.project.id}&tab=sessions`);}
    } catch(error){if(version===epoch){status.textContent=kind==='material-edit'&&!error.code?error.message:errorText(error);status.hidden=false;}}finally{busy=false;form.querySelectorAll('button,input,textarea,select').forEach(b=>b.disabled=false);if(kind==='requirements')app.querySelectorAll?.('[data-first-session] button,[data-first-session] textarea').forEach(el=>el.disabled=false);}
  });
  const stopLanguage=watchLanguage(localize);
  app.addEventListener?.('nodify-picks',()=>{if(meetingConfirming)renderProject();});
  const beats=globalThis.setInterval?.(()=>{
    const now=Date.now(),claimExpired=el=>{const at=Number(el?.dataset?.claimAt);return at>0&&now-at>=CLAIM_TIMEOUT_MS;};
    if([...(app.querySelectorAll?.('[data-claim-at]')||[])].some(claimExpired)){
      if([...(app.querySelectorAll?.('[data-ai-job] [data-claim-at]')||[])].some(claimExpired))paintAiJobs();
      if([...(app.querySelectorAll?.('[data-team-setup-status] [data-claim-at]')||[])].some(claimExpired)&&opening?.work)paintTeamAiStatus(opening.work);
      if([...(app.querySelectorAll?.('.ppt-request [data-claim-at]')||[])].some(claimExpired)&&!app.ownerDocument?.activeElement?.matches?.('input,textarea,select')&&project&&opening&&view==='project')renderProject();
    }
  },5000);
  const stopAccount=watch(next=>{if(next.user?.uid!==state?.user?.uid){folderConnection?.close();folderConnection=null;localFolder={state:'idle'};lobbyImportStatus='';aiMine=null;aiClient='claude';prepWriting=null;prepDrafts=Object.create(null);prepReading.clear();outlineMode='nodes';outlineId=validOutlineId(new URLSearchParams(location.search).get('outline'))?new URLSearchParams(location.search).get('outline'):'';outlineNaming=null;prepWriter?.dispose();prepWriter=null;discussionResults?.dispose();discussionResults=null;meetingNotes?.dispose();meetingNotes=null;meetingWorkbench?.dispose();meetingWorkbench=null;liveProject?.dispose();liveProject=null;liveProjectKey='';clearTimeout(liveRefresh);translationEnabled=false;translationDraft=null;contentTranslations.clear();projectDataController?.dispose?.();projectDataController=null;evidenceController?.dispose();evidenceController=null;for(const form of formControllers)form?.dispose?.();formControllers=[];materialEditing=null;adding=null;memoLinking=null;addMenu=false;mapEditing=null;mapDrafts={};dataDrafts={};goalController?.dispose();goalController=null;mapRemoving=null;memoPlanning=null;planningAgenda=false;removeMember='';recordPreview=false;selectedAgenda='';selectedProposal='';proposalDrafts={};proposalsLoaded=false;graphView={};meetingView={};meetingSelection=null;meetingEditing=null;meetingPositions={};meetingDrafts={};meetingPreparing=false;meetingConfirming=false;mapPreview=false;agendaIndex=0;const recordParams=new URLSearchParams(location.search);recordMeeting=recordParams.get('meeting');recordSelection=recordParams.get('node');recordView=recordSelection?'graph':'minutes';profile=null;accountLoaded=false;project=null;members=[];projects=[];projectDanger=null;transferTarget='';opening=null;firstDraft=null;requirementsDraft=null;editingRequirements=false;graphPositions={};graphSelection=null;creation=null;projectNameDraft=null;inviteResult=null;activeDialog=null;answerDraft=null;settingsDraft=null;}const accountChanged=next.user?.uid!==state?.user?.uid;state=next;if(accountChanged)translationEnabled=savedTranslation();editing=false;if(next.ready)try{next.user?globalThis.localStorage?.setItem('tmgo.signedIn','1'):globalThis.localStorage?.removeItem('tmgo.signedIn');}catch{}void refresh();});
  return ()=>{folderConnection?.close();globalThis.clearInterval?.(beats);prepWriter?.dispose();discussionResults?.dispose();meetingNotes?.dispose();liveProject?.dispose();clearTimeout(liveRefresh);projectDataController?.dispose?.();goalController?.dispose();contentTranslations.dispose();evidenceController?.dispose();for(const form of formControllers)form?.dispose?.();stopLanguage();stopAccount?.();navMedia?.removeEventListener?.('change',navigationResize);globalThis.document?.removeEventListener?.('keydown',navigationKey);};
}
