import {suggestGoalChecks} from './goal-suggestions.mjs';
import {recommendAgendas} from './agenda-recommendations.mjs';
import {classifyEvidence} from './evidence-classification.mjs';
import {classifySlide} from './slide-classification.mjs';
import {translateTexts} from './text-translation.mjs';
import {initializeApp,applicationDefault} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {defineSecret} from 'firebase-functions/params';
import {recommendQuestions} from './discussion-suggestions.mjs';
import {recommendMemo} from './memo-suggestions.mjs';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {handleWorkspace} from './workspace.mjs';

initializeApp();
export const workspace=onCall({region:'asia-northeast3',maxInstances:3,minInstances:0,memory:'256MiB',timeoutSeconds:30},request=>handleWorkspace(request,getFirestore(),{translate:async(texts,language)=>translateTexts(texts,language,process.env.TRANSLATION_PROJECT_ID||process.env.GCLOUD_PROJECT,(await applicationDefault().getAccessToken()).access_token)}));

const jevKey=defineSecret('TYPESAFE_API_KEY');
export const memoSuggestions=onCall({region:'asia-northeast3',maxInstances:2,minInstances:0,memory:'256MiB',timeoutSeconds:30,secrets:[jevKey]},request=>{
  if(!['memos.recommend','agendas.recommend','goals.suggest','questions.recommend','evidence.classify','slides.classify'].includes(request.data?.action))throw new HttpsError('invalid-argument','지원하지 않는 추천 요청입니다.');
  return handleWorkspace(request,getFirestore(),{suggestGoalChecks:title=>suggestGoalChecks(title,jevKey.value()),recommendAgendas:(opening,type,offset)=>recommendAgendas(opening,type,jevKey.value(),fetch,offset),classifySlide:slide=>classifySlide(slide,jevKey.value()),classifyEvidence:(material,targets)=>classifyEvidence(material,jevKey.value(),fetch,targets),recommendMemo:(graph,memo)=>recommendMemo(graph,memo,jevKey.value()),recommendQuestions:(graph,id,board)=>recommendQuestions(graph,id,board,jevKey.value())});
});
