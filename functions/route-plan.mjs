import {goalStates,goalRelevance,GOAL_TOPICS,descendants,selected,real} from './goal-planning.mjs';
import {agendaCards} from './agendas.mjs';
import {preparationGraph,nodeRole} from './preparation-graph.mjs';

// The route to the team's deadlines, laid out from discussions the app can actually hold (agenda cards) and from what
// the shared map already says. Every reason is a fact the app holds, tagged with its source; a discussion the app cannot
// explain is not on the route, and one the team added is explained only by the team's own note.
// Rules used for order (all already true of the app, not new judgments):
export const ROUTE_RULES={
 adopted:'준비 목표는 채택한 해결법만 확인해요. 그래서 이 해결법을 먼저 채택해야 해요.',
 technology:'기술 검토는 검토할 사용 기술이 있어야 할 수 있어요.',
 problem:'해결법과 구성은 채택한 문제가 있어야 이어갈 수 있어요.',
 outlineLater:'다른 내용이 정해진 뒤 구성하면 다시 고칠 일이 줄어요. 먼저 해도 괜찮아요.'
};
export function nextRouteStep({steps},goalId){
 const order=['review','decide-problem','detail','question','verify','outline'];
 const required=s=>s.serves.some(x=>x.goal.id===goalId&&x.required),rank=s=>order.includes(s.kind)?order.indexOf(s.kind):order.length;
 return steps.filter(s=>!s.team&&['ready','optional'].includes(s.state)&&s.serves.some(x=>x.goal.id===goalId)).sort((a,b)=>required(b)-required(a)||rank(a)-rank(b))[0]||null;
}
const short=t=>{t=String(t||'').replace(/\s+/g,' ').trim();return t.length>40?t.slice(0,40)+'…':t;};
const md=d=>d?d.slice(5).split('-').map(Number).join('/'):'';
// Korean particles follow the last syllable of what they attach to (quotes and brackets are skipped).
export const josa=(word,[withFinal,without])=>{const ch=[...String(word).replace(/[’'”"」)\]\s.…]+$/,'')].at(-1)||'',code=ch.charCodeAt(0)-0xac00;return word+(code>=0&&code<11172?(code%28?withFinal:without):`${withFinal}(${without})`);};
const deadlineName=g=>`${g.event?.title||g.title}${g.event?`(${md(g.event.date)})`:''}`;
const kindOf=card=>card.id.startsWith('main:problem-definition')?'decide-problem':card.id.startsWith('main:solution-detail:')?'detail':card.id.startsWith('verify:')?'verify':card.id.startsWith('review:')?'review':card.id==='compose:outline'?'outline':card.id.startsWith('question:')?'question':'other';

export function routePlan(opening,projectType='problem-solving'){
 const goals=goalStates(opening,projectType);if(!goals.length)return {goals:[],steps:[],done:[]};
 const graph=preparationGraph({...opening,mappings:opening?.sharedMappings||[],answers:[]},projectType),byId=new Map(graph.nodes.map(n=>[n.id,n]));
 const nodes=graph.nodes.filter(real),solutions=graph.nodes.filter(n=>!n.temporary&&nodeRole(n)==='solution'&&n.content?.trim()),adopted=solutions.filter(selected),problems=nodes.filter(n=>nodeRole(n)==='problem'&&selected(n));
 const route=opening?.board?.route||{},skipped=new Set(route.skipped||[]);
 const cards=agendaCards(opening,projectType).filter(c=>!c.id.startsWith('memo:'));
 // What each card would move forward, for every deadline (not just the focused one).
 const serves=card=>goals.flatMap(g=>(goalRelevance(card,opening,projectType,g)?.checks||[]).map(c=>({goal:g,type:c.type,label:c.label,required:c.required,check:g.checks.find(x=>x.type===c.type)})));
 const solutionOf=card=>{const k=kindOf(card);if(k==='detail'||k==='review')return byId.get(card.targetId);if(card.scopeId)return byId.get(card.scopeId);
  // A review of a technology belongs to the solution that uses it.
  const from=graph.edges.find(e=>e.to===card.targetId&&nodeRole(byId.get(e.from)||{})==='solution');return from?byId.get(from.from):null;};
 const steps=[];
 for(const card of cards){
  const k=kindOf(card),list=serves(card);if(!list.length)continue;
  const s=['detail','verify','question'].includes(k)?solutionOf(card):null;
  // Detailing or reviewing a solution that is not adopted cannot move a goal; it waits for the decision on it.
  if(s&&nodeRole(s)==='solution'&&!selected(s)&&k!=='review'&&adopted.length&&!adopted.includes(s))continue;
  steps.push({id:card.id,card,kind:k,title:card.title+(s&&k==='detail'?`: ${short(s.content)}`:card.source&&['verify','review'].includes(k)?`: ${short(card.source)}`:''),serves:list,solution:s,requires:[],soft:[],facts:[]});
 }
 const find=pred=>steps.find(pred),deciding=s=>find(x=>x.kind==='review'&&x.card.targetId===s.id)||find(x=>x.kind==='decide-problem');
 for(const st of steps){
  const f=st.facts;
  // One line per deadline, naming the parts this discussion would move forward.
  for(const g of [...new Set(st.serves.map(x=>x.goal))]){const parts=st.serves.filter(x=>x.goal===g),list=parts.map(x=>`‘${x.label}’`).join(', '),unsure=parts.every(x=>x.check?.status==='unknown');f.push({tag:'deadline',message:unsure?'{name}에 필요한 {items}을 아직 확인하지 않았어요.':'{name}에 필요한 {items}이 아직 준비되지 않았어요.',values:{name:deadlineName(g),items:parts.map(x=>x.label)},text:`${deadlineName(g)}에 필요한 ${josa(list,['이','가'])} 아직 ${unsure?'확인되지 않았어요':'준비되지 않았어요'}.`});}
  const s=st.solution;
  if(st.kind==='decide-problem')f.push({tag:'map',message:problems.length?'검토할 해결 방향이 아직 정해지지 않았어요.':'함께 정할 문제가 아직 맵에 없어요.',text:problems.length?`채택한 해결법이 아직 없어요${solutions.length?` (후보 ${solutions.length}개)`:''}.`:'채택한 문제가 아직 없어요.'});
  if(st.kind==='review'){const n=st.card.targetId&&byId.get(st.card.targetId);if(n)f.push({tag:'record',text:`${josa(`‘${short(n.content)}’`,['은','는'])} 회의에서 보류했어요${n.decision?.reason?`: ${short(n.decision.reason)}`:'.'}`});}
  if(st.kind==='detail'&&s){const roles=new Set(descendants(graph,s.id).map(nodeRole)),missing=[['technology','사용 기술'],['flow','사용 흐름']].filter(([r])=>!roles.has(r)).map(([,l])=>l);if(missing.length)f.push({tag:'map',message:'이 해결법의 {items}이 아직 정리되지 않았어요.',values:{items:missing},text:`해결법 ‘${short(s.content)}’에 ${josa(missing.join('과 '),['이','가'])} 아직 없어요.`});}
  if(st.kind==='verify'){const n=byId.get(st.card.targetId);if(n)f.push({tag:'map',message:'이 판단을 확인할 방법과 기준, 결과가 아직 없어요.',text:`‘${short(n.content)}’의 검토 방법·기준·결과가 아직 없어요.`});}
  if(st.kind==='outline'){const sections=opening?.outline?.sections||[],empty=sections.filter(x=>!x.memo?.trim()).length;f.push({tag:'map',message:sections.length?'핵심 주장이 비어 있는 장이 {n}개예요.':'슬라이드에 아직 장이 없어요.',values:{n:empty},text:sections.length?`핵심 주장이 비어 있는 장이 ${empty}개예요.`:'슬라이드에 아직 장이 없어요.'});}
  // Order: an unadopted solution waits for its decision; detailing and reviews need an adopted problem.
  if(s&&nodeRole(s)==='solution'&&!selected(s)&&st.kind!=='review'){const d=deciding(s);if(d&&d!==st){st.requires.push(d.id);f.push({tag:'rule',text:ROUTE_RULES.adopted});}}
  if(['detail','verify','outline'].includes(st.kind)&&!problems.length){const d=find(x=>x.kind==='decide-problem');if(d&&d!==st&&!st.requires.includes(d.id)){st.requires.push(d.id);f.push({tag:'rule',text:ROUTE_RULES.problem});}}
  if(st.kind==='outline'){for(const o of steps)if(o!==st&&o.serves.some(a=>st.serves.some(b=>a.goal.id===b.goal.id)))st.soft.push(o.id);if(st.soft.length)f.push({tag:'rule',text:ROUTE_RULES.outlineLater});}
 }
 // A chosen solution with no technology yet: its technology review cannot exist until detailing adds one.
 for(const g of goals)for(const c of g.checks.filter(c=>c.type==='feasibility'&&c.status!=='met'))for(const s of adopted.filter(s=>!descendants(graph,s.id).some(n=>nodeRole(n)==='technology'))){
  const id=`future:verify:${s.id}`;if(find(x=>x.id===id))continue;const detail=find(x=>x.kind==='detail'&&x.solution===s);
  steps.push({id,kind:'future',title:`기술 검토: ${short(s.content)}`,serves:[{goal:g,type:'feasibility',label:c.text||GOAL_TOPICS.feasibility,required:c.required,check:c}],solution:s,requires:detail?[detail.id]:[],soft:[],future:true,
   facts:[{tag:'deadline',text:`${deadlineName(g)}에 필요한 ${josa(`‘${c.text||GOAL_TOPICS.feasibility}’`,['이','가'])} 아직 준비되지 않았어요.`},{tag:'map',text:`해결법 ‘${short(s.content)}’에 검토할 사용 기술이 아직 없어요.`},{tag:'rule',text:ROUTE_RULES.technology}]});}
 // Before a decision, the solutions being detailed are alternatives: the team follows the one it adopts.
 const open=solutions.filter(s=>!selected(s));for(const st of steps)if(!adopted.length&&open.length>1&&st.kind==='detail')st.alt='solution';
 for(const a of route.added||[])steps.push({id:a.id,kind:'team',title:a.title,serves:[],requires:[],soft:[],team:true,facts:[{tag:'team',text:a.note?`팀이 직접 추가했어요: “${a.note}”`:'팀이 직접 추가했어요. 이 논의의 이유는 앱이 알지 못해요.'}]});
 const ids=new Set(steps.map(s=>s.id));
 for(const st of steps){st.requires=st.requires.filter(r=>ids.has(r));st.soft=st.soft.filter(r=>ids.has(r)&&!skipped.has(r));if(!st.soft.length)st.facts=st.facts.filter(f=>f.text!==ROUTE_RULES.outlineLater);
  // A skipped discussion no longer holds anything up: the team chose to leave that part as it is.
  st.state=skipped.has(st.id)?'skipped':st.requires.some(r=>!skipped.has(r))?'blocked':st.future?'blocked':st.serves.length&&st.serves.every(s=>!s.required)?'optional':'ready';}
 // A part is lost when every discussion that could fill it is skipped.
 const fillers=(g,type)=>steps.filter(s=>s.serves.some(x=>x.goal.id===g.id&&x.type===type));
 for(const g of goals)for(const c of g.checks)c.lost=c.status!=='met'&&fillers(g,c.type).length>0&&fillers(g,c.type).every(s=>s.state==='skipped');
 const done=[...new Map(goals.flatMap(g=>g.checks.filter(c=>c.status==='met').map(c=>[c.type,{label:c.text||GOAL_TOPICS[c.type]}]))).values()];
 return {goals,steps,done};
}
// What changed between two route snapshots, in the route's own words.
export function routeChanges(before,after){
 if(!before)return [];const was=new Map(before.map(s=>[s.id,s])),now=new Map(after.map(s=>[s.id,s])),out=[];
 for(const s of before)if(!now.has(s.id))out.push({id:s.id,title:s.title,change:'gone'});
 for(const s of after){const b=was.get(s.id);if(!b)out.push({id:s.id,title:s.title,change:'new'});else if(b.state==='blocked'&&s.state==='ready')out.push({id:s.id,title:s.title,change:'opened'});}
 return out;
}
