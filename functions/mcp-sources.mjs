// 원자료 읽기와 맵 점검 (2026-11-20, user: "진행해" on adding ingest and lint to MCP; the LLM wiki's raw layer and lint). An AI
// lists and reads what the team put in as it was (meeting documents, AI work records, team materials) and checks the map
// against them. What it finds still goes back through submit_work as proposals the team adopts or drops. Pure: project and
// work records in, Markdown out.
import {resourceCatalog} from './workspace-common.mjs';
import {decisions} from './mcp-context.mjs';
import {upkeepCards} from './upkeep.mjs';

const day=at=>at?new Date(at).toISOString().slice(0,10):'';
const one=t=>String(t||'').replace(/\s+/g,' ').trim();
const meetings=p=>Object.values(p.openingMeetings||{}).filter(m=>m.completedAt).sort((a,b)=>b.completedAt-a.completedAt);
const blockText=b=>b.kind==='link'?`링크: ${b.url}${b.text?` (${b.text})`:''}`:b.kind==='quote'?`인용: "${b.quote}"${b.source?` (${b.source})`:''}`:b.kind==='image'?`이미지: ${b.file?.name||''}${b.text?` (${b.text})`:''}`:b.kind==='file'?`파일: ${b.file?.name||''}`:b.text||'';

export function sourceList(project,records=[]){
  const out=[];
  for(const m of meetings(project))if(m.document?.trim())out.push({id:`meeting:${m.id}`,kind:'회의 문서',title:one(m.question)||'회의',date:day(m.completedAt),size:m.document.length});
  for(const r of records)out.push({id:`work:${r.id}`,kind:'AI 작업',title:one(r.summary),date:day(r.createdAt),agent:r.agent||'',size:(r.details||'').length});
  for(const s of resourceCatalog(project))if(!s.material?.question)out.push({id:`material:${s.id}`,kind:'팀 자료',title:one(s.material?.text||(s.material?.blocks||[]).map(blockText)[0]||'자료').slice(0,120),uses:(s.uses||[]).map(u=>u.nodeId)});
  return out;
}

export function sourceMarkdown(project,records=[],id){
  if(typeof id!=='string')return null;
  if(id.startsWith('meeting:')){const m=meetings(project).find(x=>x.id===id.slice(8));if(!m?.document)return null;
    return `# 회의 문서: ${one(m.question)||'회의'}\n\n날짜: ${day(m.completedAt)}\n\n${m.document.trim()}\n`;}
  if(id.startsWith('work:')){const r=records.find(x=>x.id===id.slice(5));if(!r)return null;
    const items=(r.items||[]).map(it=>`- ${it.type==='claim'?`${it.relation} [${it.decision}]`:it.type==='choice'?'팀이 고를 것':it.type==='audience'?'예상 질문':`새 ${it.kind}`}: ${one(it.text)}${it.options?` (보기: ${it.options.join(' / ')})`:''} → ${it.status}${it.decisionText?`\n  시작할 때 읽은 결정: ${one(it.decisionText)}`:''}${it.adoptedText?` (채택한 글: ${one(it.adoptedText)})`:''}`);
    return [`# AI 작업: ${one(r.summary)}`,'',`날짜: ${day(r.createdAt)}${r.agent?`, ${r.agent}`:''}${r.topic?`, 안건 ${r.topic}`:''}`,'',(r.details||'').trim(),...(items.length?['','## 올린 제안',...items]:[]),...((r.artifacts||[]).length?['','## 링크',...r.artifacts.map(a=>`- ${a.url}`)]:[])].join('\n').trim()+'\n';}
  if(id.startsWith('material:')){const s=resourceCatalog(project).find(x=>x.id===id.slice(9));if(!s)return null;
    return [`# 팀 자료`,'',s.material?.text||'',...(s.material?.blocks||[]).map(b=>`- ${blockText(b)}`),...((s.uses||[]).length?['','## 붙은 결정',...s.uses.map(u=>`- [${u.nodeId}] ${one(u.content).slice(0,120)}`)]:[])].join('\n').trim()+'\n';}
  return null;
}

// 맵 점검: the rule findings the service already has (정비), then what to look for that rules cannot see.
const FINDING={orphan:'해결법에 속하지 않은 결정',unsourced:'출처가 없는 결정',changed:'구현 뒤 바뀐 결정',stale:'오래 손대지 않은 해결법',rebuttal:'오래 열린 재논의',proposal:'오래 기다리는 제안',basis:'기준이 바뀐 AI 결과'};
export function checkMarkdown(project,records=[]){
  const ds=new Map(decisions(project).map(d=>[d.id,d])),cards=upkeepCards(project,{records});
  return ['# 맵 점검','',`결정 ${ds.size}개, 원자료 ${sourceList(project,records).length}개.`,'',
    '## 규칙이 이미 찾은 것',...(cards.length?cards.map(c=>`- ${FINDING[c.kind]||c.kind}: [${c.nodeId}] ${one(ds.get(c.nodeId)?.text||'').slice(0,100)}`):['- 없음']),'',
    '## 할 일',
    '1. get_context로 지금 결정을 읽고, list_sources와 read_source로 최근 회의 문서와 AI 작업을 읽는다.',
    '2. 다음을 찾는다: 서로 어긋나는 결정, 원자료에서 정했다고 했는데 맵에 없는 것, 맵에 있지만 원자료에서 바뀌었거나 뺀 것, 근거 없이 단정한 결정, 해결법과 기대효과가 이어지지 않는 곳.',
    '3. 찾은 것마다 submit_work로 올린다: 결정을 고쳐야 하면 claims(changes, 이유와 근거가 된 원자료 id를 reason에), 맵에 없던 것은 new_judgments, 팀이 골라야 하면 choices, 의문이면 claims(questions). summary는 "맵 점검"으로 적는다.',
    '4. 결정을 직접 바꾸지 않는다. 문제가 없으면 올리지 않는다.'].join('\n')+'\n';
}
