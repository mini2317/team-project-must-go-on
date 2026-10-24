import {HttpsError} from 'firebase-functions/v2/https';
import PROGRAM from './crisper/technology-questions.json' with {type:'json'};
import {runProgram} from './crisper-program.mjs';
import {jevJudge,JEV_MODEL} from './crisper-jev.mjs';
import {scheduleLines} from './schedule.mjs';

// Sharing a technology does not bring another solution's reasons into this solution's context.
export function discussionContext(graph,solutionId,board){
  const solution=graph.nodes.find(n=>n.id===solutionId&&n.role==='solution'&&!n.temporary);
  if(!solution)throw new HttpsError('invalid-argument','구체화할 해결법을 골라 주세요.');
  const ids=new Set([solutionId]),problems=graph.edges.filter(e=>e.to===solutionId).map(e=>graph.nodes.find(n=>n.id===e.from)).filter(n=>n?.role==='problem');
  for(const p of problems)ids.add(p.id);
  for(const e of graph.edges)if(e.from===solutionId||problems.some(p=>e.to===p.id))ids.add(e.from===solutionId?e.to:e.from);
  const technologies=graph.nodes.filter(n=>ids.has(n.id)&&n.role==='technology');
  for(const n of graph.nodes)if(n.scopeId===solutionId)ids.add(n.id);
  for(const e of graph.edges)if(technologies.some(n=>n.id===e.from)){const target=graph.nodes.find(n=>n.id===e.to);if(!target?.scopeId||target.scopeId===solutionId)ids.add(e.to);}
  const nodes=graph.nodes.filter(n=>ids.has(n.id)&&!n.temporary),edges=graph.edges.filter(e=>ids.has(e.from)&&ids.has(e.to));
  if(scheduleLines(board).length){nodes.push({id:'context:constraints',role:'constraint',content:scheduleLines(board).join('\n')});edges.push({from:solutionId,to:'context:constraints',relation:'context_constraint'});}
  if(nodes.length>16||nodes.some(n=>n.content.length>800))throw new HttpsError('failed-precondition','읽을 내용이 길어요. 기술별로 나누어 검토해 주세요.');
  return {nodes,edges};
}
export async function recommendQuestions(graph,solutionId,board,key,fetcher=fetch){
  if(!key)throw new HttpsError('failed-precondition','질문 추천을 연결하지 못했어요.');
  const context=discussionContext(graph,solutionId,board),technologies=context.nodes.filter(n=>n.role==='technology');
  if(!technologies.length||technologies.length>3)throw new HttpsError('failed-precondition',technologies.length?'기술을 세 개 이하로 나누어 검토해 주세요.':'기술을 먼저 구체화해 주세요.');
  const results=await Promise.all(technologies.map(focus=>runProgram(PROGRAM,{graph:context,focus,judge:jevJudge(key,fetcher)})));
  if(results.some(r=>r.trace.some(s=>['failed','incomplete'].includes(s.status))))throw new HttpsError('unavailable','질문을 판단하지 못했어요. 직접 안건을 고를 수 있어요.');
  return {model:JEV_MODEL,programId:PROGRAM.id,programVersion:PROGRAM.version,cards:results.flatMap(r=>r.outputs).map(o=>({id:`question:${solutionId}:${o.targetId}:${o.role}`,role:o.role,targetId:o.targetId,scopeId:solutionId,question:o.question,title:o.role==='dataPlan'?'데이터 확보 계획':'새롭게 제공하는 가치',source:context.nodes.find(n=>n.id===o.targetId).content,contextIds:o.contextIds,reason:'',recommended:true,score:o.score})),trace:results.map(r=>r.trace)};
}
