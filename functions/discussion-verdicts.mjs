import {jevJudge} from './jev.mjs';
// 처음 판정 (2026-11-28, user: "채택할 거랑 수정할 거 제외할 거를 선택하게 하고 그 초기 판정은 시스템이 던져주게", "만일 발언 중에
// 있었으면 그걸 다시 판정해서 기본적으로 골라두는거지 물론 사용자가 다시 고를 수 있게"): the system (Jev) reads the meeting document
// and says, for each candidate, whether the meeting decided to do it, to change the decision it names into it, or not to do it;
// and for each decision a teammate's AI sent (팀 확인 전) whether the document dealt with it and how. A default people change,
// never a team decision. Nothing here writes.
const CHUNK=800,MAX_CHUNKS=12;
function chunks(text){
  const out=[];
  for(const p of String(text||'').split(/\n[ \t]*\n/).map(s=>s.trim()).filter(Boolean))for(let i=0;i<p.length;i+=CHUNK)out.push(p.slice(i,i+CHUNK));
  return out.slice(0,MAX_CHUNKS);
}
const ask=(ask,yes,no)=>({ask,yes,no});
export function verdictTask({notes,candidates=[],personal=[],nodes=[]}){
  const byId=new Map(nodes.map(n=>[n.id,n])),list=[],questions={};
  chunks(notes).forEach((text,i)=>list.push({id:`note${i}`,role:'meetingNotes',content:text}));
  candidates.forEach((r,i)=>{
    list.push({id:`c${i}`,role:r.role||(r.kind==='question'?'question':'candidate'),content:r.text});
    questions[`c${i}:adopt`]=ask(`Do the meeting notes (the note nodes) show the team agreed to candidate c${i} as stated? If c${i} itself says something will not be done, agreeing to that counts as yes.`,'The notes state it as agreed or decided.','It is only proposed, asked, rejected, or not stated as decided.');
    questions[`c${i}:drop`]=ask(`Do the meeting notes show the team rejected candidate c${i} as stated, or set it aside? If c${i} itself says something will not be done and the team agreed to that, answer no.`,'The notes reject the statement or set it aside.','The notes do not reject the statement.');
    const target=r.targetId&&byId.get(r.targetId);
    if(target&&r.kind!=='question'){list.push({id:`t${i}`,role:target.role||'decision',content:target.content});
      questions[`c${i}:replace`]=ask(`Do the meeting notes show the team decided to change existing decision t${i} into what candidate c${i} says?`,'The notes change t'+i+' into c'+i+'.','The notes keep t'+i+' or do not change it into c'+i+'.');}
  });
  personal.forEach((n,j)=>{
    list.push({id:`p${j}`,role:n.role||'decision',content:n.content});
    questions[`p${j}:seen`]=ask(`Do the meeting notes discuss decision p${j}?`,'The notes talk about what p'+j+' says.','The notes do not mention it.');
    questions[`p${j}:adopt`]=ask(`Do the meeting notes show the team agreed with decision p${j}?`,'The notes agree with it.','The notes do not agree with it.');
    questions[`p${j}:drop`]=ask(`Do the meeting notes show the team rejected decision p${j} or set it aside?`,'The notes reject it or set it aside.','The notes do not reject it.');
  });
  return {graph:{edges:[]},nodes:list.map(n=>({...n,content:String(n.content||'').slice(0,CHUNK)})),questions,focusIds:list.filter(n=>!n.id.startsWith('note')).map(n=>n.id)};
}
// Candidates (2026-11-28, user: "수정 애초에 선택 못하면 걍 넣지를 말어 … 그냥 아이디어 탭과 똑같이"): the idea map's own states.
// 채택 when the meeting agreed (a change it agreed to stays a change), 제외 when it rejected or set it aside, 검토 필요 when unclear.
// 팀원 AI 판단: confirmed, excluded, or null (the document does not deal with it; leave it as it is).
export function pickVerdicts(scores,{candidates=[],personal=[]}){
  const s=id=>Number.isFinite(scores?.[id])?scores[id]:0;
  return {
    candidates:candidates.map((r,i)=>{
      const add=s(`c${i}:adopt`),drop=s(`c${i}:drop`),change=r.targetId&&r.kind!=='question'?s(`c${i}:replace`):0;
      if(change>0.5&&change>=add&&change>=drop)return {status:'confirmed',kind:'update'};
      if(drop>0.5&&drop>Math.max(add,change))return {status:'excluded',kind:r.kind};
      if(add>0.5)return {status:'confirmed',kind:r.kind};
      return {status:'pending',kind:r.kind};
    }),
    personal:Object.fromEntries(personal.map((n,j)=>{
      if(s(`p${j}:seen`)<=0.5)return [n.id,null];
      const add=s(`p${j}:adopt`),drop=s(`p${j}:drop`);
      return [n.id,drop>0.5&&drop>add?'excluded':add>0.5?'confirmed':null];
    })),
  };
}
export async function judgeDiscussion(task,key,fetcher=fetch){
  const request=verdictTask(task);
  if(!Object.keys(request.questions).length)return pickVerdicts({},task);
  const {scores}=await jevJudge(key,fetcher)(request);
  return pickVerdicts(scores,task);
}
