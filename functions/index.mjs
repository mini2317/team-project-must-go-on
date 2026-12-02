import {handleRelations,relationsDeps,EMBED_URL} from './relations.mjs';
import {suggestDiscussionResults} from './discussion-extraction.mjs';
import {judgeDiscussion} from './discussion-verdicts.mjs';
import {structureText} from './text-structure.mjs';
import {reviewSchedule} from './schedule-review.mjs';
import {suggestGoalChecks} from './goal-suggestions.mjs';
import {recommendAgendas} from './agenda-recommendations.mjs';
import {classifyEvidence} from './evidence-classification.mjs';
import {judgeRelation} from './relation-judgment.mjs';
import {detectElements,extractElements,summarizeAnswers,needsSummary} from './mindmap-judgment.mjs';
import {classifySlide} from './slide-classification.mjs';
import {translateTexts} from './text-translation.mjs';
import {initializeApp,applicationDefault} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getDatabase,getDatabaseWithUrl} from 'firebase-admin/database';
import {getStorage} from 'firebase-admin/storage';
import {getAuth} from 'firebase-admin/auth';
import {onSchedule} from 'firebase-functions/v2/scheduler';
import {purgeDeleted} from './purge.mjs';
import {handleCanva,handleCanvaCallback} from './canva.mjs';
import {liveMirror,signalUid,jobSignalRecipients} from './live.mjs';
import {onDocumentUpdated} from 'firebase-functions/v2/firestore';
import {archiveLog,nodeLog} from './log-archive.mjs';
import {defineSecret} from 'firebase-functions/params';
import {recommendQuestions} from './discussion-suggestions.mjs';
import {recommendMemo} from './memo-suggestions.mjs';
import {onCall,onRequest,HttpsError} from 'firebase-functions/v2/https';
import {handleNotion,handleNotionCallback} from './notion.mjs';
import {handleWorkspace} from './workspace.mjs';
import {checkInvite} from './invite-check.mjs';
import {readTemplate,readMeetingImport} from './templates.mjs';
import {handleNodify,nodifyDeps} from './nodify-handler.mjs';

initializeApp();
// The emulator keeps rules on the <project>-default-rtdb namespace, the same name the deployed default instance has.
const emulatedDatabase=process.env.FIREBASE_DATABASE_EMULATOR_HOST;
const live=liveMirror(()=>emulatedDatabase?getDatabaseWithUrl(`http://${emulatedDatabase}?ns=${process.env.GCLOUD_PROJECT}-default-rtdb`):getDatabase());
const jevKey=defineSecret('TYPESAFE_API_KEY');
// Display generation uses runtime credentials and never becomes a team decision.
const workspaceHandler=request=>handleWorkspace(request,getFirestore(),{live,bucket:()=>getStorage().bucket(),judgeDiscussion:task=>judgeDiscussion(task,jevKey.value()),suggestDiscussionResults:async task=>suggestDiscussionResults(task,process.env.STRUCTURE_PROJECT_ID||process.env.GCLOUD_PROJECT,(await applicationDefault().getAccessToken()).access_token),summarizeAnswers:async items=>summarizeAnswers(items,process.env.STRUCTURE_PROJECT_ID||process.env.GCLOUD_PROJECT,(await applicationDefault().getAccessToken()).access_token),extractElements:async task=>extractElements(task,process.env.STRUCTURE_PROJECT_ID||process.env.GCLOUD_PROJECT,(await applicationDefault().getAccessToken()).access_token),structure:async(text,role)=>structureText(text,role,process.env.STRUCTURE_PROJECT_ID||process.env.GCLOUD_PROJECT,(await applicationDefault().getAccessToken()).access_token),translate:async(texts,language)=>translateTexts(texts,language,process.env.TRANSLATION_PROJECT_ID||process.env.GCLOUD_PROJECT,(await applicationDefault().getAccessToken()).access_token)});
// Signed out: whether an invite link still works (invite-check.mjs). No login, no project details.
export const inviteCheck=onCall({region:'asia-northeast3',maxInstances:2,minInstances:0,memory:'256MiB',timeoutSeconds:10},request=>checkInvite(request,getFirestore()));
export const workspace=onCall({region:'asia-northeast3',maxInstances:3,minInstances:0,memory:'256MiB',timeoutSeconds:30,secrets:[jevKey]},workspaceHandler);
// Preview only (2026-11-10): the preview build calls these, so the v6 node types run without changing production.
export const workspacePreview=onCall({region:'asia-northeast3',maxInstances:3,minInstances:0,memory:'256MiB',timeoutSeconds:30,secrets:[jevKey]},workspaceHandler);

const memoHandler=request=>{
  if(!['memos.recommend','agendas.recommend','goals.suggest','schedule.review','questions.recommend','evidence.classify','slides.classify','relations.check','preparation.detect','preparation.needsSummary'].includes(request.data?.action))throw new HttpsError('invalid-argument','지원하지 않는 추천 요청입니다.');
  return handleWorkspace(request,getFirestore(),{live,suggestGoalChecks:title=>suggestGoalChecks(title,jevKey.value()),reviewSchedule:events=>reviewSchedule(events,jevKey.value()),recommendAgendas:(opening,type,offset,weights)=>recommendAgendas(opening,type,jevKey.value(),fetch,offset,weights),classifySlide:slide=>classifySlide(slide,jevKey.value()),detectElements:task=>detectElements(task,jevKey.value()),needsSummary:items=>needsSummary(items,jevKey.value()),judgeRelation:(candidate,texts)=>judgeRelation(candidate,texts,jevKey.value()),classifyEvidence:(material,targets)=>classifyEvidence(material,jevKey.value(),fetch,targets),recommendMemo:(graph,memo)=>recommendMemo(graph,memo,jevKey.value()),recommendQuestions:(graph,id,board)=>recommendQuestions(graph,id,board,jevKey.value())});
};
export const memoSuggestions=onCall({region:'asia-northeast3',maxInstances:2,minInstances:0,memory:'256MiB',timeoutSeconds:30,secrets:[jevKey]},memoHandler);
export const memoSuggestionsPreview=onCall({region:'asia-northeast3',maxInstances:2,minInstances:0,memory:'256MiB',timeoutSeconds:30,secrets:[jevKey]},memoHandler);

// 양식 읽기 (functions/templates.mjs): kordoc loads only in this function, with room for larger files.
export const templates=onCall({region:'asia-northeast3',maxInstances:2,minInstances:0,memory:'1GiB',timeoutSeconds:120},request=>{
  const uid=request.auth?.uid;if(!uid)throw new HttpsError('unauthenticated','Google 로그인이 필요합니다.');
  const {action,input,expectedUid}=request.data||{};
  if(!['templates.read','templates.meeting'].includes(action))throw new HttpsError('invalid-argument','지원하지 않는 요청입니다.');
  if(expectedUid!==uid)throw new HttpsError('permission-denied','계정이 변경되었습니다. 다시 열어 주세요.');
  return (action==='templates.meeting'?readMeetingImport:readTemplate)({db:getFirestore(),bucket:getStorage().bucket(),uid,input});
});

// Notion (D208): separate functions so the workspace function never holds Notion credentials. Both secrets must be set
// (firebase functions:secrets:set NOTION_CLIENT_ID / NOTION_CLIENT_SECRET) before these deploy.
const notionClientId=defineSecret('NOTION_CLIENT_ID'),notionClientSecret=defineSecret('NOTION_CLIENT_SECRET');
// The redirect is the function's own address, so hosting needs no rewrite to a function that may not be deployed yet.
const APP_ORIGIN='https://team-project-must-go-on.web.app',notionRedirect=`https://asia-northeast3-${process.env.GCLOUD_PROJECT||'teamprojectmustgoon'}.cloudfunctions.net/notionOAuth`;
const notionCredentials=()=>({clientId:notionClientId.value(),clientSecret:notionClientSecret.value()});
export const notion=onCall({region:'asia-northeast3',maxInstances:2,minInstances:0,memory:'256MiB',timeoutSeconds:30,secrets:[notionClientId,notionClientSecret]},request=>handleNotion(request,getFirestore(),{credentials:notionCredentials(),redirectUri:notionRedirect}));
export const notionOAuth=onRequest({region:'asia-northeast3',maxInstances:2,minInstances:0,memory:'256MiB',timeoutSeconds:30,secrets:[notionClientId,notionClientSecret]},async(req,res)=>{
  if(req.method!=='GET'){res.status(405).end();return;}
  res.set('Cache-Control','no-store').redirect(302,await handleNotionCallback(req.query||{},getFirestore(),{credentials:notionCredentials(),redirectUri:notionRedirect,appOrigin:APP_ORIGIN}));
});

// Nodification test MVP (wiki/nodification-pipeline.md): uploaded minutes/chats/summaries -> proposed nodes. Never writes the map.
// Qwen runs on Cloud Run (NODIFY_QWEN_URL) behind an API key; Gemini uses runtime credentials; links use Jev.
const nodifyQwenKey=defineSecret('NODIFY_QWEN_KEY');
const nodifyOptions={region:'asia-northeast3',maxInstances:2,minInstances:0,memory:'1GiB',timeoutSeconds:1200,secrets:[jevKey,nodifyQwenKey]};
const nodifyHandler=request=>handleNodify(request,getFirestore(),{signal:uid=>live.signal(uid),...nodifyDeps({jevKey:()=>jevKey.value(),qwenUrl:process.env.NODIFY_QWEN_URL,qwenKey:()=>nodifyQwenKey.value(),projectId:process.env.STRUCTURE_PROJECT_ID||process.env.GCLOUD_PROJECT,accessToken:async()=>(await applicationDefault().getAccessToken()).access_token})});
export const nodify=onCall(nodifyOptions,nodifyHandler);
// MCP endpoint for teammates' AI agents (functions/mcp.mjs, wiki/mcp-design.md). Token auth inside; public invoker.
import {handleMcp,AUTO_CLAIMS_PROMPT,AUTO_CLAIMS_SCHEMA} from './mcp.mjs';
import {gemini} from './nodify-v8d.mjs';
// 영구 기록: copies each new map-log entry to tmgo_projects/{id}/log (log-archive.mjs).
export const mapLogArchive=onDocumentUpdated({document:'tmgo_projects/{projectId}',region:'asia-northeast3',maxInstances:2,memory:'256MiB'},event=>archiveLog(getFirestore(),event.params.projectId,event.data?.before?.data(),event.data?.after?.data()));
export const runnerJobNotifications=onDocumentUpdated({document:'tmgo_projects/{projectId}',region:'asia-northeast3',maxInstances:2,memory:'256MiB',retry:true},async event=>{
  const before=event.data?.before?.data(),after=event.data?.after?.data();
  await Promise.all(jobSignalRecipients(before,after).map(uid=>live.signal(uid)));
});
export const runnerProjectNotifications=onDocumentUpdated({document:'tmgo_private/{uid}',region:'asia-northeast3',maxInstances:2,memory:'256MiB',retry:true},async event=>{
  const before=event.data?.before?.data(),after=event.data?.after?.data();
  if(after?.activeProject&&after.activeProject!==before?.activeProject)await live.signal(event.params.uid);
});
export const mcp=onRequest({region:'asia-northeast3',invoker:'public',maxInstances:3,minInstances:0,memory:'512MiB',timeoutSeconds:120},(req,res)=>handleMcp(req,res,getFirestore(),{live,signalToken:uid=>getAuth().createCustomToken(signalUid(uid),{runnerOf:uid}),bucket:()=>getStorage().bucket(),nodeLog:(projectId,nodeId)=>nodeLog(getFirestore(),projectId,nodeId),
  autoClaims:async(details,list)=>gemini({projectId:process.env.STRUCTURE_PROJECT_ID||process.env.GCLOUD_PROJECT,token:(await applicationDefault().getAccessToken()).access_token},AUTO_CLAIMS_PROMPT,AUTO_CLAIMS_SCHEMA,8192)(JSON.stringify({work:details,decisions:list}))}));
// Preview only (2026-11-11): the preview build calls this, so nodification changes run there before production.
export const nodifyPreview=onCall(nodifyOptions,nodifyHandler);

// +/−/0 inside a 해결법 box (functions/relations.mjs, D261): Gemini writes design questions, the nodify-embed Modal CPU
// server embeds (NODIFY_EMBED_KEY). Longer than the workspace callable allows, so it has its own.
const embedKey=defineSecret('NODIFY_EMBED_KEY');
const relationsOptions={region:'asia-northeast3',maxInstances:2,minInstances:0,memory:'512MiB',timeoutSeconds:300,secrets:[embedKey]};
const relationsHandler=request=>handleRelations(request,getFirestore(),relationsDeps({embedUrl:process.env.NODIFY_EMBED_URL||EMBED_URL,embedKey:()=>embedKey.value(),projectId:process.env.STRUCTURE_PROJECT_ID||process.env.GCLOUD_PROJECT,accessToken:async()=>(await applicationDefault().getAccessToken()).access_token}));
export const relations=onCall(relationsOptions,relationsHandler);
export const relationsPreview=onCall(relationsOptions,relationsHandler);

// Deleted projects are destroyed within 30 days (purge.mjs, 개인정보 처리방침 3항).
export const purgeDeletedProjects=onSchedule({schedule:'every day 04:00',timeZone:'Asia/Seoul',region:'asia-northeast3',memory:'512MiB',timeoutSeconds:540},async()=>{
  const db=getFirestore(),rtdb=emulatedDatabase?getDatabaseWithUrl(`http://${emulatedDatabase}?ns=${process.env.GCLOUD_PROJECT}-default-rtdb`):getDatabase();
  const done=await purgeDeleted(db,{bucket:getStorage().bucket(),live:id=>rtdb.ref(`live/${id}`).remove()});
  if(done.length)console.log('purged deleted projects',done.length);
});

// Canva (canva.mjs): its own functions so only they hold the Canva credentials. Set CANVA_CLIENT_ID and CANVA_CLIENT_SECRET
// (firebase functions:secrets:set) before deploying them; the redirect URL to register in Canva is canvaOAuth's address.
// Off until the operator turns it on: CANVA_ENABLED=true in functions/.env.<project> and both secrets set.
const canvaOn=process.env.CANVA_ENABLED==='true';
const canvaClientId=canvaOn?defineSecret('CANVA_CLIENT_ID'):null,canvaClientSecret=canvaOn?defineSecret('CANVA_CLIENT_SECRET'):null;
const canvaRedirect=`https://asia-northeast3-${process.env.GCLOUD_PROJECT||'teamprojectmustgoon'}.cloudfunctions.net/canvaOAuth`;
const canvaCredentials=()=>({clientId:canvaClientId.value(),clientSecret:canvaClientSecret.value()});
export const canva=!canvaOn?undefined:onCall({region:'asia-northeast3',maxInstances:2,minInstances:0,memory:'512MiB',timeoutSeconds:120,secrets:[canvaClientId,canvaClientSecret]},request=>handleCanva(request,getFirestore(),{credentials:canvaCredentials(),redirectUri:canvaRedirect,bucket:getStorage().bucket()}));
export const canvaOAuth=!canvaOn?undefined:onRequest({region:'asia-northeast3',maxInstances:2,minInstances:0,memory:'256MiB',timeoutSeconds:30,secrets:[canvaClientId,canvaClientSecret]},async(req,res)=>{
  if(req.method!=='GET'){res.status(405).end();return;}
  res.set('Cache-Control','no-store').redirect(302,await handleCanvaCallback(req.query||{},getFirestore(),{credentials:canvaCredentials(),redirectUri:canvaRedirect,appOrigin:APP_ORIGIN}));
});
