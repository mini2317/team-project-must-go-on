import {agendaCards} from '../functions/agendas.mjs';
import {preparationGraph,nodeRole} from '../functions/preparation-graph.mjs';
import {nodeTitle} from './node-preview.mjs';

// 발표 예상 질문: what the team would still have to answer on the day. Questions sessions already ask and the team has not
// settled come first, in the sessions' own words; only what no session asks (how a solution differs when there is no 차별점,
// what burden it adds) is phrased from a template. Rules over the shared map, not a model.
export function presentationQuestions(opening,projectType,{t}){
 if(projectType!=='problem-solving'||!opening)return [];
 const shared={...opening,answers:[],mappings:[]},graph=preparationGraph(shared,projectType);
 const real=graph.nodes.filter(n=>!n.temporary&&n.content?.trim()&&!['memo','question'].includes(n.kind)&&n.decision?.status!=='rejected');
 const near=(id,role)=>real.some(n=>nodeRole(n)===role&&graph.edges.some(e=>!e.memo&&(e.from===id&&e.to===n.id||e.to===id&&e.from===n.id)));
 // Technology questions count only when Jev judged them needed (stored suggestions), not for every technology.
 const judged=new Set((opening.questionSuggestions?.cards||[]).map(c=>c.id));
 const open=agendaCards(shared,projectType).filter(c=>c.question&&(c.fills&&c.source||c.id.startsWith('verify:')&&!near(c.targetId,'verification')||c.id.startsWith('question:')&&judged.has(c.id)&&!near(c.targetId,c.role)));
 const list=open.map(c=>({id:c.id,question:t(c.question,c.questionValues||{}),about:nodeTitle(c.source||''),nodeId:c.fills?null:c.targetId}));
 for(const s of real.filter(n=>nodeRole(n)==='solution')){
  const solution=nodeTitle(s.content);
  if(!near(s.id,'difference'))list.push({id:'extra:difference:'+s.id,question:t('‘{solution}’라는 방법은 지금 쓰는 다른 방법과 무엇이 다른가요?',{solution}),about:solution,nodeId:s.id});
  list.push({id:'extra:burden:'+s.id,question:t('‘{solution}’라는 방법 때문에 사용자에게 새로 생기는 부담이나 위험은 없나요?',{solution}),about:solution,nodeId:s.id});
 }
 return [...new Map(list.map(q=>[q.id,q])).values()];
}
