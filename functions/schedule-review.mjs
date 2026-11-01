import {jevJudge} from './crisper-jev.mjs';
// PDF import (D206): Jev first sets aside dates that are not the team project's own milestones, then reads, for each kept
// date, which kinds of team judgment the state wanted by then needs. Both are suggestions the person can change before adding.
const DOMAINS={
 problem:'Understanding or justifying a problem: the deliverable involves establishing why a problem matters or choosing the right problem.',
 solution:'Choosing or designing a solution: the deliverable involves proposing, choosing or defending a solution direction.',
 implementation:'Explaining or planning implementation: the deliverable involves building something working or explaining how it is built and used.',
 feasibility:'Checking feasibility: the deliverable involves showing that the chosen technology or solution actually works or can be built in time.',
 slides:'Communicating a structured argument: the deliverable is a presentation, pitch, poster or report that argues for the project.'
};
const keepAsk='Decide whether the focused schedule item is a milestone of the team\'s own project work in this course: a proposal, pitch, presentation, report, demo, project submission, project review or team project meeting. Course administration, registration, extra-credit or recruiting programs, lectures or orientations with no team deliverable, holidays and exams are not project milestones. Read the item title and its source line in their original language.';
const node=e=>({id:e.id,role:'scheduleItem',content:`${e.title}\n${e.line||''}`.trim()});
export async function reviewSchedule(events,key,fetcher=fetch){
 const judge=jevJudge(key,fetcher),q=(id,ask,yes,no)=>[id,{ask:`Focus only on node ${id.split(':').slice(1).join(':')}. ${ask}`,yes,no}];
 const first=await judge({graph:{edges:[]},nodes:events.map(node),focusIds:events.map(e=>e.id),questions:Object.fromEntries(events.map(e=>q(`keep:${e.id}`,keepAsk,'It is a milestone or deliverable of the team project.','It is unrelated course administration or has no team project deliverable.')))});
 const kept=events.filter(e=>first.scores[`keep:${e.id}`]>=.7),checks={};
 // Six dates per request keeps each Jev call small; the calls run together.
 const groups=[];for(let i=0;i<kept.length;i+=6)groups.push(kept.slice(i,i+6));
 await Promise.all(groups.map(async group=>{
  const result=await judge({graph:{edges:[]},nodes:group.map(node),focusIds:group.map(e=>e.id),questions:Object.fromEntries(group.flatMap(e=>Object.entries(DOMAINS).map(([type,meaning])=>q(`${type}:${e.id}`,`The team must reach a state by this date. Classify whether the deliverable due on this date needs this domain of team judgment: ${meaning} Read the meaning, not keyword matches. A bare event name with no deliverable is insufficient.`,'This domain is part of, or a necessary means to, what is due on this date.','What is due on this date does not need this domain, or it is too ambiguous to tell.'))))});
  for(const e of group)checks[e.id]=Object.keys(DOMAINS).filter(type=>result.scores[`${type}:${e.id}`]>=.7);
 }));
 return {items:events.map(e=>({id:e.id,keep:kept.includes(e),checks:checks[e.id]||[]}))};
}
