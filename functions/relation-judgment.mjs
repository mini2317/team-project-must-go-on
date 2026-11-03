import {jevJudge,JEV_MODEL} from './crisper-jev.mjs';
// 관계 검토 (D216): Jev reads the texts behind a rule candidate and answers one yes/no question. Only a candidate Jev leans
// toward (score above one half, i.e. yes is likelier than no) is shown to the team. The score is not a calibrated
// probability; one half is the model's own midpoint, not a tuned threshold.
const QUESTIONS={
  changed:{ask:'The node upper_before was rewritten as upper_after after the team had decided the node lower, which hangs from it directly or through the path nodes between them (path nodes are context the change already reached). Judge whether the rewrite changed what the upper node means (who is affected, what the problem or approach is, its scope or its claim) so much that the lower node, as written, may no longer fit or follow from it. A change in wording, spelling, tone, or added detail that keeps the same meaning is not enough.',
    yes:'The meaning of the upper node changed in a way the lower node, as written, may no longer fit.',no:'The rewrite keeps the meaning; the lower node still fits as written.'},
  parallel:{ask:'Several solution nodes hang from the same problem node. Judge whether they are competing alternatives for the same problem, so a team would normally pick one or explain why both are kept, rather than complementary parts that work together or address different aspects of the problem.',
    yes:'They are competing alternatives for the same problem.',no:'They are complementary or address different aspects.'},
};
export async function judgeRelation(candidate,texts,key,fetcher=fetch){
  const q=QUESTIONS[candidate.kind];if(!q)return null;
  let nodes,edges,focus;
  if(candidate.kind==='changed'){
    const path=(texts.path||[]).map((p,i)=>({id:`path${i}`,role:p.role,content:p.content})),chain=['upper_after',...path.map(p=>p.id),'lower'];
    nodes=[{id:'upper_before',role:texts.upperRole,content:texts.before},{id:'upper_after',role:texts.upperRole,content:texts.after},...path,{id:'lower',role:texts.lowerRole,content:texts.lower}];
    edges=[{from:'upper_before',to:'upper_after',relation:'rewritten_as'},...chain.slice(1).map((to,i)=>({from:chain[i],to,relation:'leads_to'}))];focus=['upper_before','upper_after','lower'];
  }else{
    nodes=[{id:'problem',role:'problem',content:texts.problem},...texts.solutions.map((c,i)=>({id:`solution${i}`,role:'solution',content:c}))];
    edges=texts.solutions.map((_,i)=>({from:'problem',to:`solution${i}`,relation:'has_solution'}));focus=nodes.filter(n=>n.role==='solution').map(n=>n.id);
  }
  nodes=nodes.map(n=>({...n,content:String(n.content||'').trim()||'(empty)'}));
  const result=await jevJudge(key,fetcher)({graph:{edges},nodes,questions:{review:q},focusIds:focus});
  return {model:JEV_MODEL,score:result.scores.review,needed:result.scores.review>.5};
}
