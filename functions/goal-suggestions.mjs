import {jevJudge} from './crisper-jev.mjs';
import {GOAL_CHECKS} from './goal-planning.mjs';
export async function suggestGoalChecks(title,key,fetcher=fetch){
 const meanings={problem:'the team must agree on a concrete problem',solution:'the team must select one or more solution directions',implementation:'the team must explain the implementation choices and user flow',feasibility:'the team must review a core technology and record the outcome, which can be negative',slides:'the team must organize claims and supporting materials for a presentation or report'};
 const questions=Object.fromEntries(Object.entries(meanings).map(([id,meaning])=>[id,{ask:`Does the preparation goal explicitly require that ${meaning}? Recommend only conditions grounded in the goal, not a universal project checklist.`,yes:'The goal calls for this condition.',no:'The goal does not call for this condition or is too ambiguous.'}]));
 const result=await jevJudge(key,fetcher)({graph:{edges:[]},nodes:[{id:'goal',role:'preparationGoal',content:title}],questions,focusIds:['goal']});
 return {checks:Object.keys(questions).filter(k=>result.scores[k]>=.7&&Object.hasOwn(GOAL_CHECKS,k))};
}
