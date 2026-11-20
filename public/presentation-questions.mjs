import {agendaCards} from '../functions/agendas.mjs';
import {preparationGraph,nodeRole} from '../functions/preparation-graph.mjs';
import {nodeTitle} from './node-preview.mjs';
import {claimOf} from '../functions/project-types.mjs';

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
 // Session questions are the team's planning questions ("어떻게 측정할까요?"); here they are asked the way an audience would,
 // naming the judgment they are about.
 const asked=c=>{const node=nodeTitle(c.source||'').replace(/[.!?。]+$/,'');
  if(c.id.startsWith('verify:'))return t({problem:'‘{node}’라는 문제가 실제로 있다는 근거가 있나요?',effect:'‘{node}’라는 변화가 생겼는지 어떻게 측정하나요?',technology:'‘{node}’로 정말 구현할 수 있는지 확인해 봤나요?'}[c.reviewRole]||'‘{node}’는 어떻게 확인했나요?',{node});
  if(c.role==='dataPlan')return t('‘{node}’에 필요한 데이터는 어디서 얻나요?',{node});
  if(c.role==='contribution')return t('‘{node}’를 쓰면서 팀이 새로 만든 것은 무엇인가요?',{node});
  return t('‘{node}’에 대해: {question}',{node,question:t(c.question,c.questionValues||{})});};
 // A question a session answers carries that session's card: the answer is to hold the session, not to type one here.
 // Which claim the question tests, so it carries that claim's icon and color: what a check is about, else the node's role.
 const claim=c=>c.id.startsWith('verify:')?{problem:'problem',effect:'evaluation',technology:'feasibility'}[c.reviewRole]:claimOf(c.role)?.id||null;
 // The question almost every audience asks first, once the map has a problem or a solution to sum up.
 const summary=real.some(n=>['problem','solution'].includes(nodeRole(n)))?[{id:'extra:summary',question:t('이 서비스를 한 문장으로 요약해 주세요.'),nodeId:null,claim:null,label:'서비스 요약'}]:[];
 const list=[...summary,...open.map(c=>({id:c.id,question:asked(c),nodeId:c.fills?null:c.targetId,cardId:c.id,claim:claim(c)}))];
 for(const s of real.filter(n=>nodeRole(n)==='solution')){
  const solution=nodeTitle(s.content).replace(/[.!?。]+$/,'');
  if(!near(s.id,'difference'))list.push({id:'extra:difference:'+s.id,question:t('‘{solution}’라는 방법은 지금 쓰는 다른 방법과 무엇이 다른가요?',{solution}),nodeId:s.id,claim:'difference'});
  list.push({id:'extra:burden:'+s.id,question:t('‘{solution}’라는 방법 때문에 사용자에게 새로 생기는 부담이나 위험은 없나요?',{solution}),nodeId:s.id,claim:'feasibility'});
 }
 return [...new Map(list.map(q=>[q.id,q])).values()];
}
// Questions still waiting for the team: suggestions nobody took or set aside, and document questions without an answer.
// Since 2026-11-21 the suggestions are only what arrived with AI work (user: "세션으로 처리할 자동으로 나오는 예상 질문 일단 치워
// ... AI작업이나 회의 끝나서 갱신될 때, 상태가 변할 때 올라오면 될 일"); the rule-made list above is no longer shown.
export function unansweredQuestions(opening,suggestions=[]){
 const items=opening?.qa?.items||[],dismissed=opening?.dismissedQuestions||[];
 return suggestions.filter(q=>!dismissed.includes(q.id)&&!items.some(i=>i.from===q.id)).length+items.filter(i=>i.question?.trim()&&!i.answer?.trim()).length;
}
