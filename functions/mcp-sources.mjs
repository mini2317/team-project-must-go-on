import {resourceCatalog} from './workspace-common.mjs';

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
    return [`# AI 작업: ${one(r.summary)}`,'',`날짜: ${day(r.createdAt)}${r.agent?`, ${r.agent}`:''}${r.topic?`, 안건 ${r.topic}`:''}`,'',(r.details||'').trim(),...(r.inspection?['','## 서비스 맥락 검사',`상태: ${r.inspection.status}`,r.inspection.summary||'',...(r.inspection.questions||[]).map(q=>`- ${q.question} — ${q.reason}`),...(r.inspectionAnswer?[`담당자 답(팀 결정 자동 변경 아님): ${r.inspectionAnswer.answer}`]:[])]:[]),...(items.length?['','## 올린 제안',...items]:[]),...((r.artifacts||[]).length?['','## 링크',...r.artifacts.map(a=>`- ${a.url}`)]:[])].join('\n').trim()+'\n';}
  if(id.startsWith('material:')){const s=resourceCatalog(project).find(x=>x.id===id.slice(9));if(!s)return null;
    return [`# 팀 자료`,'',s.material?.text||'',...(s.material?.blocks||[]).map(b=>`- ${blockText(b)}`),...((s.uses||[]).length?['','## 붙은 결정',...s.uses.map(u=>`- [${u.nodeId}] ${one(u.content).slice(0,120)}`)]:[])].join('\n').trim()+'\n';}
  return null;
}
