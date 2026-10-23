import {HttpsError} from 'firebase-functions/v2/https';
import MEMO from './crisper/memo-discussions.json' with {type:'json'};
import {compileProgram,runProgram} from './crisper-program.mjs';
import {jevJudge,JEV_MODEL} from './crisper-jev.mjs';
import {MEMO_TOPICS} from './agendas.mjs';

const program=compileProgram(MEMO);
export async function recommendMemo(graph,memo,key,fetcher=fetch){
  if(!key)throw new HttpsError('failed-precondition','Jev 서버 키가 설정되지 않았어요. 직접 논의 종류를 고를 수 있어요.');
  const result=await runProgram(program,{graph,focus:memo,judge:jevJudge(key,fetcher)});
  if(result.trace.some(step=>step.status==='incomplete'))throw new HttpsError('failed-precondition','읽을 범위를 초과했어요. 메모를 나누거나 직접 논의 종류를 골라 주세요.');
  if(result.trace.some(step=>step.status==='failed'))throw new HttpsError('unavailable','Jev 추천을 가져오지 못했어요. 다시 요청하거나 직접 논의 종류를 골라 주세요.');
  return {model:JEV_MODEL,suggestions:result.outputs.filter(o=>o.kind==='recommend'&&MEMO_TOPICS.some(t=>t.id===o.topic)).map(o=>({id:o.topic,score:o.score})).sort((a,b)=>b.score-a.score).slice(0,3),trace:result.trace};
}
