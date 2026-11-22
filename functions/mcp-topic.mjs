// 안건을 AI가 이어받기 (wiki/team-discussion-to-work.md 「여러 AI가 같은 안건을 이어받는 흐름」, 2026-11-20; Codex designed it,
// Claude built it). A teammate hands an AI one topic; the AI reads the topic's question, the decisions under it with a short
// version stamp, the team rules, and what earlier AIs brought back on the same topic. When it submits, it names the topic and
// the decision versions it worked from (based_on). If one of those decisions changes later, only that result is flagged for a
// second look; unrelated changes flag nothing. Pure except for the records passed in.
import {createHash} from 'node:crypto';
import {agendaCards} from './agendas.mjs';
import {projectAgendas,resourceCatalog,mapState} from './workspace-common.mjs';
import {scheduleDate} from './schedule.mjs';
import {decisions} from './mcp-context.mjs';

export const version=text=>createHash('sha256').update(String(text??'')).digest('hex').slice(0,8);
// The same opening the agenda recommendations read, so an AI sees the topics people see in 논의.
export const agendaOpening=p=>({today:scheduleDate(),sharedRevision:p.openingSharedRevision||0,resources:resourceCatalog(p),outline:p.outline||null,schema:'purpose-v1',roundId:p.openingRoundId||null,requirementsRevision:p.openingRequirements?.revision||0,agendas:projectAgendas(p),sharedMappings:Object.values(p.openingSharedMappings||{}),answers:[],map:mapState(p),board:p.board||null,history:Object.values(p.openingMeetings||{}).sort((a,b)=>b.completedAt-a.completedAt).slice(0,3),meeting:p.openingMeeting||null,plan:p.agendaPlan||{revision:0,choices:{}}});
export const topics=project=>agendaCards(agendaOpening(project),project.projectType).filter(c=>!c.id.startsWith('memo:'));
const oneLine=t=>String(t||'').replace(/\s+/g,' ').trim();

// The decisions a topic is about: its target and everything that hangs under it; a topic without a target (문제정의, 발표 구성)
// is about the whole map.
export function topicDecisions(project,card){
  const all=decisions(project);if(!card?.targetId)return all;
  const below=new Set([card.targetId]);for(let grew=true;grew;){grew=false;for(const d of all)if(d.parent&&below.has(d.parent)&&!below.has(d.id)){below.add(d.id);grew=true;}}
  return all.filter(d=>below.has(d.id));
}
// A result's basis that no longer holds: the decision changed (another version) or left the map.
export function staleBasis(record,project){
  const now=new Map(decisions(project).map(d=>[d.id,d]));
  return Object.entries(record?.basis||{}).filter(([id,v])=>{const d=now.get(id);return !d||version(d.text)!==v;}).map(([id,v])=>({id,was:v,now:now.has(id)?version(now.get(id).text):null,text:now.get(id)?.text||null}));
}
// based_on from submit_work: [{decision, version}] checked against the map; returns {id: version}.
export function basisInput(list,project){
  if(list==null)return {};
  if(!Array.isArray(list)||list.length>40)throw Object.assign(Error('based_on은 40개까지예요.'),{code:'invalid-argument'});
  const ids=new Set(decisions(project).map(d=>d.id)),out={};
  for(const b of list){if(!b||!ids.has(b.decision)||typeof b.version!=='string'||!/^[a-f\d]{8}$/.test(b.version))throw Object.assign(Error('based_on에는 get_topic에 나온 결정 id와 v(8자리)를 적어 주세요.'),{code:'invalid-argument'});out[b.decision]=b.version;}
  return out;
}

export function topicList(project){return topics(project).map(c=>({id:c.id,title:c.title,question:c.question||'',target:c.targetId||null}));}

export function topicMarkdown(project,topicId,records=[],{research=false}={}){
  const card=research&&topicId==='pick-solution'?{title:'해결법 고르기',question:'지금 팀이 검토 중인 해결법들은 어떤 차이와 제약이 있나요?'}:topics(project).find(c=>c.id===topicId);if(!card)return null;
  const all=decisions(project),here=topicDecisions(project,card),target=card.targetId&&all.find(d=>d.id===card.targetId);
  const line=d=>`- [${d.id}] (v:${version(d.text)}) ${d.label}: ${oneLine(d.text)}`;
  const out=[`# 안건: ${card.title}`,'',card.question||'',''];
  if(research&&project.name)out.push(`프로젝트: ${oneLine(project.name)}`,'');
  if(research&&card.source&&!target)out.push(`관련 내용: ${oneLine(card.source)}`,'');
  if(target)out.push(`대상: [${target.id}] ${oneLine(target.text)}`,'');
  const rules=all.filter(d=>d.kind==='rule');if(rules.length)out.push('## 팀 규칙 (모든 작업에서 따른다)',...rules.map(line),'');
  out.push('## 이 안건의 결정',...(here.length?here.filter(d=>d.kind!=='rule').map(line):['(아직 정한 것 없음)']),'');
  const mine=records.filter(r=>r.topic===topicId).sort((a,b)=>a.createdAt-b.createdAt);
  if(mine.length){out.push('## 이 안건에서 돌아온 결과 (앞 작업)');
    for(const r of (research?mine.slice(-8):mine)){const stale=staleBasis(r,project);out.push(`- ${oneLine(r.summary)}${r.startedAt&&!r.submittedAt?' (작업 중)':''}${r.agent?` (${r.agent})`:''}${(r.artifacts||[]).length?` ${r.artifacts.map(a=>a.url).join(' ')}`:''}`);
      if(research&&r.pages?.length)out.push(`  페이지: ${r.pages.map(p=>oneLine(p.title||p.text).slice(0,90)).join(' / ')}`);
      if(r.details)out.push(`  ${oneLine(r.details).slice(0,400)}`);
      if(stale.length)out.push(`  ⚠ 기준이 바뀜: ${stale.map(s=>`[${s.id}] ${s.text?`지금 "${oneLine(s.text).slice(0,80)}"`:'맵에서 빠짐'}`).join(', ')}. 이 결과는 다시 확인이 필요하다.`);}
    out.push('');}
  if(!research)out.push('## 할 일','위 결정과 팀 규칙을 따르고, 앞 작업의 결과가 있으면 이어서 한다.',`마치면 submit_work에 topic: "${topicId}"와 based_on(위에서 따른 결정의 [id]와 v)을 함께 적는다.`);
  return out.join('\n').trim()+'\n';
}
