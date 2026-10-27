import {jevJudge} from './crisper-jev.mjs';
import {GOAL_CHECKS} from './goal-planning.mjs';
export async function suggestGoalChecks(title,key,fetcher=fetch){
 const meanings={
  problem:'Understanding or justifying a problem: the purpose involves establishing why a problem matters, finding the right problem, or reducing a stated difficulty or harm.',
  solution:'Choosing or designing a solution: the purpose involves solving a problem, building a useful tool, or proposing or defending a solution direction.',
  implementation:'Explaining or planning implementation: the purpose involves building something usable or working, describing how a solution works, or explaining how it can be built.',
  feasibility:'Checking feasibility: the purpose involves establishing that a proposed solution or technology is actually possible, works in practice, or has evidence supporting its feasibility.',
  slides:'Communicating a structured argument: the purpose explicitly involves persuading an audience, presenting, or writing a report with claims and supporting material.'
 };
 const questions=Object.fromEntries(Object.entries(meanings).map(([id,meaning])=>[id,{ask:`Classify the outcome the team describes into this domain of necessary team judgment: ${meaning} Read the meaning, not keyword matches. Include enabling judgments implied by building or defending a solution even if the purpose does not name the discussion. Do not require unrelated domains or a universal checklist. A bare event or document name alone is insufficient. This is planning relevance, never a claim that the outcome is achieved.`,yes:'This domain is part of, or a necessary means to, the intended outcome.',no:'The intended outcome does not imply this domain, or is too ambiguous to tell.'}]));
 const result=await jevJudge(key,fetcher)({graph:{edges:[]},nodes:[{id:'goal',role:'preparationGoal',content:title}],questions,focusIds:['goal']});
 return {checks:Object.keys(questions).filter(k=>result.scores[k]>=.7&&Object.hasOwn(GOAL_CHECKS,k))};
}
