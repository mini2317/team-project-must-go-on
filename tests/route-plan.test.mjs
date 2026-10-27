import {test} from 'node:test';
import assert from 'node:assert/strict';
import {formDraft,formSubmission} from '../public/preparation-form.mjs';
import {routePlan,routeChanges,josa,ROUTE_RULES} from '../functions/route-plan.mjs';
import {newGoal} from '../functions/goal-planning.mjs';
import {preparationGraph} from '../functions/preparation-graph.mjs';
import {routeInput,scheduleInput} from '../functions/schedule.mjs';

// One problem, two candidate solutions both deferred in a meeting, and a deadline that needs an implementation plan.
function project(){
  const d=formDraft();Object.assign(d.fields,{problem:'팀 회의 시간이 매번 안 맞는다',solution:'투표로 회의 시간 정하기',effect:'결정이 빨라진다'});d.extras.solution=['고정 회의 시간 두기'];d.stage='ready';
  const s=formSubmission(d),m={id:'a',roundId:'a',uid:'one',revision:1,content:s.answer,preparation:s.preparation,decision:{status:'accepted'}};
  const opening={schema:'purpose-v1',answers:[],sharedMappings:[m],today:'2026-10-04'};
  const [A,B]=preparationGraph({...opening,mappings:[m]},'problem-solving').nodes.filter(n=>n.role==='solution');
  m.nodeDecisions={[A.id]:{status:'deferred',reason:'더 비교 필요'},[B.id]:{status:'deferred',reason:''}};
  const goal=newGoal('implementation','plan:00000000-0000-0000-0000-000000000001');goal.eventId='event:1';
  opening.board={revision:1,events:[{id:'event:1',title:'최종 발표',date:'2026-12-04'}],conditions:[],goals:[goal],focusGoalId:goal.id};
  return {opening,m,A,B};
}
const step=(plan,id)=>plan.steps.find(s=>s.id===id);
const TAGS=new Set(['deadline','map','rule','record','team']);

test('every discussion on the route is explained by facts the app holds, each tagged with its source',()=>{
  const {opening}=project(),plan=routePlan(opening);assert.ok(plan.steps.length>3);
  for(const s of plan.steps){assert.ok(s.facts.length,s.id);for(const f of s.facts){assert.ok(TAGS.has(f.tag),f.tag);assert.ok(f.text.trim());}}
  for(const s of plan.steps.filter(s=>!s.team))assert.ok(s.facts.some(f=>f.tag==='deadline'),'it is on the route because a deadline needs it: '+s.id);
  assert.ok(plan.steps.every(s=>s.facts.every(f=>f.tag!=='rule'||Object.values(ROUTE_RULES).includes(f.text))),'rule reasons are only the declared rules');
});

test('before a decision, detailing each solution is an alternative that waits for that solution to be adopted',()=>{
  const {opening,A,B}=project(),plan=routePlan(opening);
  assert.equal(step(plan,'review:'+A.id).state,'ready');assert.equal(step(plan,'review:'+B.id).state,'ready');
  assert.match(step(plan,'review:'+A.id).facts.find(f=>f.tag==='record').text,/보류했어요: 더 비교 필요/);
  for(const s of [A,B]){const detail=step(plan,'main:solution-detail:'+s.id);assert.equal(detail.state,'blocked');assert.deepEqual(detail.requires,['review:'+s.id]);assert.equal(detail.alt,'solution');assert.ok(detail.facts.some(f=>f.text===ROUTE_RULES.adopted));}
  assert.equal(step(plan,'compose:outline').state,'ready');assert.ok(step(plan,'compose:outline').soft.length,'the outline may wait, but is never blocked');
});

test('after adopting one solution the route is recomputed: the other branch leaves and its follow-ups open in order',()=>{
  const {opening,m,A,B}=project(),before=routePlan(opening).steps.map(s=>({id:s.id,title:s.title,state:s.state}));
  m.nodeDecisions[A.id]={status:'accepted',reason:''};const plan=routePlan(opening);
  assert.equal(step(plan,'main:solution-detail:'+A.id).state,'ready');assert.equal(step(plan,'main:solution-detail:'+A.id).alt,undefined);
  assert.ok(!step(plan,'main:solution-detail:'+B.id),'the unadopted direction no longer serves the deadline');
  const review=step(plan,'future:verify:'+A.id);assert.equal(review.state,'blocked');assert.deepEqual(review.requires,['main:solution-detail:'+A.id]);assert.ok(review.facts.some(f=>f.text===ROUTE_RULES.technology));
  assert.ok(plan.steps.filter(s=>s.state==='ready').length>=2,'detailing and the outline can run in parallel');
  assert.deepEqual(plan.done.map(d=>d.label),['해결 방향']);
  const changes=routeChanges(before,plan.steps.map(s=>({id:s.id,title:s.title,state:s.state})));
  assert.ok(changes.some(c=>c.id==='main:solution-detail:'+A.id&&c.change==='opened'));assert.ok(changes.some(c=>c.id==='main:solution-detail:'+B.id&&c.change==='gone'));assert.ok(changes.some(c=>c.id==='future:verify:'+A.id&&c.change==='new'));
});

test('the team can skip a discussion (the part it fills is then shown as lost) and add its own, explained only by its note',()=>{
  const {opening,m,A}=project();m.nodeDecisions[A.id]={status:'accepted',reason:''};
  opening.board.route={skipped:['main:solution-detail:'+A.id],added:[{id:'route:00000000-0000-0000-0000-000000000009',title:'경쟁 서비스 살펴보기',note:'교수님이 비교를 요청함'}]};
  const plan=routePlan(opening),detail=step(plan,'main:solution-detail:'+A.id),team=step(plan,'route:00000000-0000-0000-0000-000000000009');
  assert.equal(detail.state,'skipped');assert.ok(plan.goals[0].checks.find(c=>c.type==='implementation').lost);
  assert.deepEqual(team.facts,[{tag:'team',text:'팀이 직접 추가했어요: “교수님이 비교를 요청함”'}]);assert.equal(team.state,'ready');
  assert.equal(step(plan,'future:verify:'+A.id).state,'blocked','a review cannot open while there is no technology to review');
  assert.ok(!step(plan,'compose:outline').soft.includes(detail.id),'a skipped discussion is not something to wait for');
});

test('route edits are validated: card ids, team discussions with uuid ids, bounded text',()=>{
  assert.deepEqual(routeInput({skipped:['main:x'],added:[{id:'route:00000000-0000-0000-0000-000000000001',title:' 비교 ',note:' 메모 '}]}),{skipped:['main:x'],added:[{id:'route:00000000-0000-0000-0000-000000000001',title:'비교',note:'메모'}]});
  for(const bad of [{skipped:'x'},{skipped:['a','a']},{added:[{id:'x',title:'a'}]},{added:[{id:'route:00000000-0000-0000-0000-000000000001',title:' '}]},{added:[{id:'route:00000000-0000-0000-0000-000000000001',title:'a',note:'x'.repeat(301)}]},{extra:1}])assert.equal(routeInput(bad),null,JSON.stringify(bad));
  assert.ok(scheduleInput({events:[],conditions:[],route:{skipped:[],added:[]}}).route);
  assert.equal(josa('‘핵심 기술 검토’',['이','가']),'‘핵심 기술 검토’가');assert.equal(josa('사용 기술과 사용 흐름',['이','가']),'사용 기술과 사용 흐름이');
});

test('one next action respects prerequisites and the selected goal instead of asking users to configure a plan',async()=>{
 const {nextRouteStep}=await import('../functions/route-plan.mjs'),{opening,m,A}=project(),goal=opening.board.goals[0].id;
 assert.equal(nextRouteStep(routePlan(opening),goal).kind,'review');m.nodeDecisions[A.id]={status:'accepted',reason:''};assert.equal(nextRouteStep(routePlan(opening),goal).kind,'detail');
 opening.board.route={skipped:['main:solution-detail:'+A.id]};assert.equal(nextRouteStep(routePlan(opening),goal).kind,'outline');assert.equal(nextRouteStep(routePlan(opening),'missing'),null);
});
