import {isDiscussion,discussionMarkdown} from '../functions/discussion-results.mjs';
import {JUDGMENT_STATUS} from '../functions/project-schema.mjs';
import {nodeProse,nodeTitle} from './node-preview.mjs';
import {isSolutionTopology,NODE_TYPES} from '../functions/project-types.mjs';
import {EVIDENCE_TYPES} from '../functions/evidence-types.mjs';
import {nodeText,nodeDescription,renderNodeAssets,renderNodeContent,renderNodeDocument} from './preparation-form.mjs';
import {renderMarkdown} from './markdown-preview.mjs';
import {meetingGraph,decisionMark,proposalDecision} from './meeting.mjs';
import {mapControls,nodeIcon} from './workspace-graph.mjs';

const statuses={accepted:'채택',alternative:'대안',rejected:'제외'};
const belongs=(id,c)=>typeof id==="string"&&(id===`purpose:${c.id}`||id.startsWith(`purpose:${c.id}:`)||id.startsWith(`gap:purpose:${c.id}:`));

// Reconstruct connections from frozen meeting inputs, including dropped proposals and related earlier inputs.
// Items read in the order of their links (문제 → 이유 → 해결법 → 기대효과), empty slots included.
const inFlowOrder=(model,items)=>{const ids=new Set(items.map(n=>n.id)),depth=new Map(),walk=(id,d)=>{if(d>50||(depth.get(id)??-1)>=d)return;depth.set(id,d);for(const e of model.edges)if(e.from===id&&ids.has(e.to))walk(e.to,d+1);};for(const n of items)if(!model.edges.some(e=>e.to===n.id&&ids.has(e.from)))walk(n.id,0);return [...items].sort((a,b)=>(depth.get(a.id)??0)-(depth.get(b.id)??0));};

// A plain report of one meeting's outcomes and the map as it stands now, meant to be pasted into an AI chat.
// It states results (what was decided, what changed, what is open), not how each node was built.
// When the meeting ran: start–end and length; meetings saved before start times were kept show only the date.
export function meetingTime(meeting,{t,dateLabel,timeLabel=()=>''}){
  if(!meeting.startedAt||!meeting.completedAt||!timeLabel(meeting.startedAt))return dateLabel(meeting.completedAt);
  const minutes=Math.max(1,Math.round((meeting.completedAt-meeting.startedAt)/60000));
  return `${dateLabel(meeting.startedAt)} / ${timeLabel(meeting.startedAt)}–${timeLabel(meeting.completedAt)} (${t('{n}분',{n:minutes})})`;
}
export function recordQuestions(meeting,t,esc){
  const agendas=[...new Map(meeting.candidates.filter(c=>c.agenda).map(c=>[c.agenda.id,c.agenda])).values()];
  const items=agendas.length?agendas.map(a=>({title:t(a.title||'제안'),source:a.source||'',text:t(a.question||'',a.questionValues||{})})):[...new Set((meeting.question||'').split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean))].map(text=>({text}));
  if(!items.length)return '';
  // Agendas with the same title are told apart by the judgment they came from.
  const row=item=>`<li>${item.title?`<strong>${esc(item.title)}</strong>`:''}${item.source?`<small class="record-question-source">${esc(item.source.length>60?item.source.slice(0,60)+'…':item.source)}</small>`:''}${item.text.length>180||item.text.includes('\n')?`<details><summary>${t('자세히')}</summary><p>${esc(item.text)}</p></details>`:`<p>${esc(item.text)}</p>`}</li>`;
  return `<div class="record-questions"><ol>${items.slice(0,3).map(row).join('')}</ol>${items.length>3?`<details><summary>${t('나머지 안건 보기')} (${items.length-3})</summary><ol start="4">${items.slice(3).map(row).join('')}</ol></details>`:''}</div>`;
}
export function meetingMarkdown(meeting,history,{members=[],t,dateLabel,timeLabel,current=null}){
  if(isDiscussion(meeting))return discussionMarkdown(meeting,t);
  if(meeting.schema==='problem-selection-v1'){const g=meeting.selectionGraph,winner=g.nodes.find(n=>n.id===meeting.winnerId);return `# ${t('집중할 문제 고르기')}\n\n## ${t('선택한 문제')}\n${winner?.content||''}\n\n## ${t('다른 안')}\n${g.nodes.filter(n=>meeting.problemIds.includes(n.id)&&n.id!==meeting.winnerId).map(n=>'- '+n.content).join('\n')}\n`;}
  const name=id=>members.find(m=>m.uid===id)?.name||t('팀원'),model=historyGraph(meeting,history),one=v=>String(v||'').replace(/\s+/g,' ').trim();
  const label=n=>t(n.label||'제안'),status=s=>t(statuses[s]||'미결정'),letter=i=>i<26?String.fromCharCode(65+i):String(i+1),because=r=>r?` (${t('이유')}: ${one(r)})`:'';
  const own=model.nodes.filter(n=>!n.context&&n.kind!=='memo'&&!n.removed),judged=own.filter(n=>!n.temporary);
  const prior={};for(const m of history.filter(m=>m.id!==meeting.id&&m.completedAt<meeting.completedAt).sort((a,b)=>a.completedAt-b.completedAt))Object.assign(prior,m.decisions);
  const original=new Map(meetingGraph({...meeting,edits:{},decisions:{}}).nodes.map(n=>[n.id,n.content]));
  const out=[`# ${t('{n}번째 회의',{n:history.length-history.indexOf(meeting)})} / ${dateLabel(meeting.completedAt)}`,'',...(timeLabel&&meeting.startedAt?[`- ${t('시간')}: ${meetingTime(meeting,{t,dateLabel,timeLabel})}`]:[]),`- ${t('질문')}: ${one(meeting.question)}`];
  const agenda=meeting.candidates.find(c=>c.agenda)?.agenda,target=agenda&&model.nodes.find(n=>n.id===agenda.targetId);
  if(agenda)out.push(`- ${t('안건')}: ${one(t(agenda.title||'제안'))}`);
  if(target)out.push(`- ${t('대상')}: ${target.temporary?t('비어 있던 {label} 칸',{label:label(target)}):`${label(target)} — ${one(target.content)}`}`);
  out.push(`- ${t('결과')}: ${Object.entries(statuses).filter(([id])=>id!=='alternative'||judged.some(n=>n.decision?.status===id)).map(([id,text])=>`${t(text)} ${judged.filter(n=>n.decision?.status===id).length}`).join(' / ')}`,'',`## ${t('안별 결과')}`);
  meeting.candidates.forEach((c,i)=>{
    const root=proposalDecision(meeting,c);
    out.push('',`### ${(c.shared?t('함께 준비한 내용'):t('{name}님의 {letter}안',{name:name(c.uid),letter:letter(i)}))} — ${status(root?.status)}${because(root?.reason)}`);
    for(const n of inFlowOrder(model,own.filter(n=>n.candidateId===c.id)))out.push(n.temporary?`- ${label(n)}: (${t('비어 있음')})`:`- ${label(n)}: ${one(nodeText(n))} → ${status(n.decision?.status)}${n.decision?.check?` (${t('확인 필요')}: ${one(n.decision.check)})`:''}`);
  });
  const supports=model.nodes.flatMap(n=>(n.evidence||[]).map(e=>`- ${label(n)} ‘${one(n.content)}’: ${one(e.usage||e.material.text||t('참고자료'))}${e.material.category?' ['+t(EVIDENCE_TYPES.find(c=>c.id===e.material.category.kind)?.label||'기타')+']':''}${e.material.blocks?.length?' / '+e.material.blocks.map(b=>b.url||b.file?.name||b.source||b.quote||'').filter(Boolean).join(' / '):''}`));if(supports.length)out.push('',`## ${t('관련 자료')}`,...supports);
  const changes=[...judged.filter(n=>prior[n.id]&&prior[n.id].status!==n.decision?.status).map(n=>`- ${label(n)}: ${status(prior[n.id].status)} → ${status(n.decision?.status)}`),
    ...Object.entries(meeting.edits||{}).filter(([,edit])=>edit.mergedFrom?.length).map(([id,edit])=>{const n=model.nodes.find(n=>n.id===id);return n?`- ${label(n)} ${t('카드 합치기')}: ${[id,...edit.mergedFrom].map(x=>`"${one(original.get(x)||'')}"`).join(' + ')} → "${one(edit.content)}"`:'';}).filter(Boolean),
    ...Object.entries(meeting.edits||{}).filter(([,edit])=>edit.content!==undefined&&!edit.mergedFrom?.length).map(([id,edit])=>{const n=model.nodes.find(n=>n.id===id);if(!n||n.removed)return '';return edit.filled||!original.get(id)?`- ${label(n)} ${t('빈 칸 채움')}: "${one(edit.content)}"`:`- ${label(n)} ${t('문구 수정')}: "${one(original.get(id))}" → "${one(edit.content)}"`;}).filter(Boolean),
    ...Object.entries(meeting.edits||{}).filter(([,edit])=>edit.material).map(([id])=>`- ${label(model.nodes.find(n=>n.id===id)||{})} ${t('사진 변경')}`),
    ...Object.entries(meeting.removals||{}).map(([,removal])=>`- ${t(removal.label||'제안')} ${t('지움')}: "${one(removal.content)}"`)];
  out.push('',`## ${t('이번 회의에서 바뀐 것')}`,...(changes.length?changes:[`- ${t('없음')}`]));
  const memos=model.nodes.filter(n=>!n.context&&n.kind==='memo'&&!n.removed&&n.content.trim());
  if(memos.length)out.push('',`## ${t('메모')}`,...memos.map(m=>{const parent=model.nodes.find(n=>n.id===m.memo?.parentId);return `- ${parent?`[${label(parent)}] `:''}${one(m.content)}`;}));
  const later=judged.filter(n=>n.decision?.status==='deferred');
  if(later.length)out.push('',`## ${t('다음에 다시 볼 것')}`,...later.map(n=>`- ${label(n)}: ${one(nodeText(n))}`));
  if(current){
    const nodes=current.nodes.filter(n=>n.kind!=='question'&&n.kind!=='memo'),filled=nodes.filter(n=>!n.temporary),group=id=>filled.filter(n=>(n.decision?.status||'deferred')===id);
    out.push('',`## ${t('현재 아이디어 맵')}`,`- ${Object.entries(statuses).filter(([id])=>id!=='alternative').map(([id,text])=>`${t(text)} ${group(id).length}`).join(' / ')}`);
    for(const [id,title] of [['accepted','채택된 내용'],['deferred','보류 중인 내용']])if(group(id).length)out.push('',`### ${t(title)}`,...group(id).map(n=>`- ${label(n)}: ${one(nodeText(n))}`));
    const gaps=nodes.filter(n=>n.temporary);if(gaps.length)out.push('',`### ${t('비어 있는 칸')}`,...gaps.map(n=>`- ${label(n)}`));
  }
  if(meeting.document?.trim())out.push('',`## ${t('회의 문서')}`,'',meeting.document.trim());
  if(meeting.nodified?.nodes?.length)out.push('',`## ${t('회의 기록에서 찾아 넣은 것')}`,...meeting.nodified.nodes.map(n=>`- ${t(roleLabel(n.role))}: ${n.content}`));
  return out.join('\n')+'\n';
}

export function historyGraph(meeting,history=[]){
  if(isDiscussion(meeting))return structuredClone(meeting.resultGraph||{nodes:[],edges:[]});
  if(meeting.schema==='problem-selection-v1')return structuredClone(meeting.selectionGraph);
  const candidates=new Map(meeting.candidates.map(c=>[c.id,{...c,requirements:meeting.requirements}])),decisions={};
  const edits={},memos={...meeting.contextMemos},removals={};
  const previous=history.filter(m=>m.id!==meeting.id&&m.completedAt<=meeting.completedAt).sort((a,b)=>a.completedAt-b.completedAt);
  for(const prior of previous){Object.assign(decisions,prior.decisions);Object.assign(edits,prior.edits);Object.assign(memos,prior.memos);Object.assign(removals,prior.removals);}
  Object.assign(decisions,meeting.decisions);Object.assign(edits,meeting.edits);Object.assign(memos,meeting.memos);Object.assign(removals,meeting.removals);
  for(const c of candidates.values())if(c.agenda){
    for(const prior of previous)for(const source of prior.candidates)if((belongs(c.agenda.targetId,source)||prior.memos?.[c.agenda.targetId]?.candidateId===source.id)&&!candidates.has(source.id))candidates.set(source.id,{...source,requirements:prior.requirements});
  }
  // Earlier proposals the map joined to this meeting's inputs at the time (a node added off them, a link across) are shown as context too.
  for(const prior of previous)for(const source of prior.candidates)if(meeting.map?.context?.includes(source.id)&&!candidates.has(source.id))candidates.set(source.id,{...source,requirements:prior.requirements});
  const model=meetingGraph({...meeting,candidates:[...candidates.values()],decisions,edits,memos,removals},{keepRemoved:true}),current=new Set(meeting.candidates.map(c=>c.id));
  for(const node of model.nodes){
    const root=decisions[`purpose:${node.candidateId}`],own=decisions[node.id],sourceMeeting=current.has(node.candidateId)?meeting:previous.find(m=>m.candidates.some(c=>c.id===node.candidateId)),cardLevel=sourceMeeting?.cardDecisions&&isSolutionTopology(candidates.get(node.candidateId)?.preparation?.topology),whole=root?.status==='rejected'&&!cardLevel||!own;
    node.context=!current.has(node.candidateId);node.record={decision:whole?root:own,whole};
    if(node.kind==='memo'){node.record={decision:null,whole:false};continue;}
    if(!node.temporary)node.decision=node.record.decision||{status:'deferred'};
  }
  // Judgments the team took from a meeting record (D234) hang under the map nodes they were linked to then (records saved
  // before 2026-11-13 kept no links, so their nodes stand alone); fixes the record made to other nodes show on those nodes.
  const rec=meeting.nodified,has=id=>model.nodes.some(n=>n.id===id),card=(id,role,content,extra)=>({id,kind:'element',role,label:NODE_TYPES.nodes[role]?.label||role,content,...extra});
  if(rec){
    for(const p of rec.parents||[])if(!has(p.id))model.nodes.push(card(p.id,p.role,p.content,{context:true}));
    for(const c of rec.changes||[]){const n=model.nodes.find(x=>x.id===c.target);if(n){n.recordNote=c.kind==='remove'?'회의 기록으로 뺌':'회의 기록으로 고침';if(c.kind==='edit')n.content=c.after;else n.removed={content:c.before};continue;}
      model.nodes.push(card(c.target,c.role,c.kind==='remove'?c.before:c.after,{context:true,recordNote:c.kind==='remove'?'회의 기록으로 뺌':'회의 기록으로 고침',...(c.kind==='remove'?{removed:{content:c.before}}:{})}));}
    for(const n of rec.nodes||[]){if(has(n.id))continue;const decision={status:'accepted'};model.nodes.push(card(n.id,n.role,n.content,{fromRecord:true,recordNote:'회의 기록에서 찾음',decision,record:{decision,whole:false}}));}
    for(const n of rec.nodes||[])for(const from of n.from||[])if(has(from)&&!model.edges.some(e=>e.from===from&&e.to===n.id))model.edges.push({from,to:n.id});
  }
  for(const edge of model.edges){const endpoints=model.nodes.filter(n=>n.id===edge.from||n.id===edge.to);edge.rejected=endpoints.some(n=>!n.context&&n.decision?.status==='rejected');edge.context=endpoints.every(n=>n.context);}
  return model;
}

// A finished meeting is one sheet: a heading with the tally, then the same record as a node map or as minutes.
// Changes made on the map outside meetings (nodes added, edited or removed, links added, cut or moved).
// They are grouped by the meetings between them, so each group sits in the timeline where it happened.
const roleLabel=role=>NODE_TYPES.nodes[role]?.label||role;
// Korean particle after a word: 을/를, 와/과 depend on whether the last syllable has a final consonant.
const josa=(word,withFinal,without)=>{const c=String(word).trim().slice(-1).charCodeAt(0);return c>=0xac00&&c<=0xd7a3&&(c-0xac00)%28?withFinal:without;};
// Two texts that keep most of their start and end: a touch-up, not a rewrite.
const touchUp=(a='',b='')=>{let p=0;while(p<a.length&&p<b.length&&a[p]===b[p])p++;let q=0;while(q<a.length-p&&q<b.length-p&&a[a.length-1-q]===b[b.length-1-q])q++;return (p+q)/Math.max(a.length,b.length,1)>=.6;};
// Each change says what it did to the proposal (a sentence) and, below it, which text it touched.
function mapChange(e,{t,nodes=[]}){
 const label=n=>t(n?.label||'노드'),quote=n=>n?`‘${nodeTitle(n.content)||t('비어 있음')}’`:t('지워진 노드');
 const say=(text,v={})=>{const values={...v};for(const [k,w] of Object.entries(v))if(typeof w==='string'){values[k+'Eul']=josa(w,'을','를');values[k+'Wa']=josa(w,'과','와');}return t(text,values);};
 const linkDetail=l=>l?`${quote(l.from)} → ${quote(l.to)}`:'';
 if(e.type==='work.assign')return {what:t('작업 담당을 바꿨어요.'),detail:e.summary||''};
 if(e.type==='work.done')return {what:t('구현을 끝냈다고 표시했어요.'),detail:e.summary||''};
 if(e.type==='node.judgment')return {what:t('타당성 판단 상태를 바꿨어요.'),detail:[e.before?.content,`${t(JUDGMENT_STATUS[e.previous])} → ${t(JUDGMENT_STATUS[e.status])}`].filter(Boolean).join(' / ')};
 if(e.type==='node.add'){const first=e.after[0]||{},a=t(roleLabel(first.label));return {what:say(e.after.length>1?'{a}{aEul} 포함해 노드 {n}개를 새로 적었어요':'{a}{aEul} 새로 적었어요',{a,n:String(e.after.length)}),detail:e.after.map(n=>quote(n)).join(', ')};}
 if(e.type==='node.edit')return {what:say(touchUp(e.before?.content,e.after?.content)?'{a}{aEul} 다듬었어요':'{a}{aEul} 고쳐 썼어요',{a:label(e.before)}),detail:`${quote(e.before)} → ${quote(e.after)}`};
 if(e.type==='plan.done'||e.type==='plan.open')return {what:say(e.type==='plan.done'?'{a}{aEul} 끝낸 계획으로 표시했어요':'{a}{aEul} 다시 계획으로 돌렸어요',{a:label(e.before)}),detail:quote(e.before)};
 if(e.type==='alternative.adopt'||e.type==='alternative.exclude'){const a=t(roleLabel(e.after?.label));return {what:say(e.type==='alternative.adopt'?'대안 {a}{aEul} 채택했어요':'대안 {a}{aEul} 제외했어요',{a}),detail:quote(e.after)};}
 if(e.type==='node.remove')return {what:say('{a}{aEul} 맵에서 뺐어요',{a:label(e.before)}),detail:quote(e.before)};
 if(e.type==='material.edit')return {what:say('{a}의 관련 자료를 바꿨어요',{a:label(e.before)}),detail:quote(e.before)};
 if(e.type==='image.edit')return {what:say('{a}의 사진을 바꿨어요',{a:label(e.before)}),detail:`${e.fileBefore||''} → ${e.fileAfter||''}`};
 if(e.type==='link.add')return {what:say('{a}{aWa} {b}{bEul} 이었어요',{a:label(e.after?.from),b:label(e.after?.to)}),detail:linkDetail(e.after)};
 if(e.type==='link.remove')return {what:say('{a}{aWa} {b}의 연결을 끊었어요',{a:label(e.before?.from),b:label(e.before?.to)}),detail:linkDetail(e.before)};
 if(e.type==='link.retarget')return {what:say('{a}{aEul} 다른 {b}에 이었어요',{a:label(e.after?.from),b:label(e.after?.to)}),detail:`${linkDetail(e.before)} ⇒ ${linkDetail(e.after)}`};
 if(e.type==='node.rebuttal'){const node=nodes.find(n=>n.id===e.nodeId),a=label(node);return {what:say(e.op==='raise'?'{a}에 재논의 질문을 올렸어요':e.op==='edit'?'{a}에 올린 재논의 질문을 고쳤어요':'{a}에 올린 재논의 질문을 거뒀어요',{a}),detail:[node&&quote(node),e.question&&`“${e.question}”`].filter(Boolean).join(' / ')};}
 return {what:'',detail:''};
}
export function mapLogGroups(log,history){
  const ends=history.map(m=>m.completedAt).sort((a,b)=>a-b),groups=new Map();
  for(const e of log){if(e.type==='discussion.finish'&&history.some(m=>m.id===e.meetingId))continue;const k=ends.filter(at=>at<e.at).length;if(!groups.has(k))groups.set(k,{id:`map-log:${k}`,entries:[]});groups.get(k).entries.push(e);}
  return [...groups.values()].map(g=>({...g,at:g.entries.at(-1).at}));
}
export function mapLogMarkdown(group,{members,t,dateLabel,timeLabel=()=>'',nodes=[]}){
  const name=id=>members.find(m=>m.uid===id)?.name||t('팀원'),when=at=>`${dateLabel(at)} ${timeLabel(at)}`.trim(),[first,last]=[group.entries[0],group.entries.at(-1)];
  return [`# ${t('맵 변경 기록')} / ${dateLabel(first.at)}`,'',`- ${t('기간')}: ${when(first.at)}${first===last?'':` – ${when(last.at)}`}`,`- ${t('변경')}: ${t('{n}건',{n:group.entries.length})}`,'',`## ${t('바뀐 것')}`,
    ...group.entries.map(e=>{const c=mapChange(e,{t,nodes}),flat=v=>String(v??'').replace(/\s+/g,' ').trim();return `- ${when(e.at)} ${name(e.by)}: ${flat(c.what)}${c.detail?` — ${flat(c.detail)}`:''}`;})].join('\n')+'\n';
}
function markdownPanel(md,preview,{t,esc,icon}){
  return `<div class="history-markdown"><div><button type="button" class="markdown-toggle" role="switch" aria-checked="${preview}" data-workspace-action="history-preview">${t('미리보기')}<span aria-hidden="true"></span></button><button type="button" class="text notion-action" data-workspace-action="history-notion">${icon('notion')} ${t('노션으로 보내기')}</button><button class="primary" data-workspace-action="history-copy"><span data-copy-icon>${icon('copy')}</span> ${t('복사')}</button></div><textarea readonly data-history-markdown aria-label="${t('마크다운')}" ${preview?'hidden':''} rows="${Math.min(40,md.split('\n').length+1)}">${esc(md)}</textarea>${preview?`<article class="markdown-preview">${renderMarkdown(md)}</article>`:''}</div>`;
}
export function renderMapLog(group,{members,t,esc,icon,dateLabel,timeLabel=()=>'',view='timeline',preview=false,nodes=[]}){
  const name=id=>members.find(m=>m.uid===id)?.name||t('팀원'),markdown=view==='markdown';
  const views=`<div class="history-views" role="tablist" aria-label="${t('기록 보기 방식')}">${[['timeline','타임라인'],['markdown','Markdown']].map(([id,label])=>`<button role="tab" aria-selected="${(id==='markdown')===markdown}" data-workspace-action="history-view" data-id="${id}">${t(label)}</button>`).join('')}</div>`;
  const body=markdown?markdownPanel(mapLogMarkdown(group,{members,t,dateLabel,timeLabel,nodes}),preview,{t,esc,icon}):`<ol class="map-log">${[...group.entries].reverse().map(e=>{const c=mapChange(e,{t,nodes});return `<li><p class="map-log-what">${esc(c.what)}</p>${c.detail?`<p class="map-log-detail" data-content-text>${esc(c.detail)}</p>`:''}<small>${esc(name(e.by))} · <time>${dateLabel(e.at)} ${timeLabel(e.at)}</time></small></li>`;}).join('')}</ol>`;
  return `<article class="history-sheet map-log-sheet"><header class="history-heading"><div><h3>${t('맵 변경 기록')}</h3><span>${t('{n}건',{n:group.entries.length})}</span></div></header>${views}${body}</article>`;
}
// The record a meeting's judgments were taken from: a button that loads it, then the text with what was found marked
// (source: {runId, html, loading, error} from the workspace, which reads the run).
function recordOriginal(meeting,source,{t,esc,icon}){
  const runId=meeting.nodified?.runId;if(!runId)return '';const here=source?.runId===runId;
  if(here&&source.html)return `<section class="minutes-original"><header><h4>${t('넣은 회의 기록')}</h4><button type="button" class="text" data-workspace-action="history-source" data-id="">${t('접기')}</button></header>${source.html}</section>`;
  return `<button type="button" class="history-source" data-workspace-action="history-source" data-id="${esc(runId)}" ${here&&source.loading?'disabled':''}>${icon('file')} ${t(here&&source.loading?'불러오는 중…':'넣은 회의 기록 원문 보기')}</button>${here&&source.error?`<p class="muted" role="alert">${esc(source.error)}</p>`:''}`;
}
export function renderHistory({history,meetingId,selected,view='graph',preview=false,members,t,esc,icon,dateLabel,timeLabel,current=null,mapLog=[],nodes=[],recordSource=null}){
  const groups=mapLogGroups(mapLog,history),group=meetingId?.startsWith('map-log')?groups.find(g=>g.id===meetingId)||groups.at(-1):!history.length?groups.at(-1):null;
  if(!history.length&&!group)return `<section class="project-empty-view"><div class="project-empty-content">${icon('history')}<h3>${t('아직 마친 회의가 없어요.')}</h3><p>${t('회의를 마무리하면 누가 낸 어떤 내용을 어떻게 판단했는지 여기에 남아요.')}</p></div></section>`;
  const meeting=group?null:history.find(m=>m.id===meetingId)||history[0],title=m=>t('{n}번째 회의',{n:history.length-history.indexOf(m)});
  const topic=m=>{const agenda=m.candidates.find(c=>c.agenda?.title)?.agenda;return nodeTitle(t(agenda?.question||m.question||'',agenda?.questionValues||{}))||(agenda?t(agenda.title):title(m));};
  const items=[...history.map(m=>({at:m.completedAt,html:`<li><button type="button" aria-pressed="${m===meeting}" data-workspace-action="history-meeting" data-id="${esc(m.id)}"><small>${dateLabel(m.completedAt)} / ${title(m)}</small><strong>${esc(topic(m))}</strong></button></li>`})),
    ...groups.map(g=>({at:g.at,html:`<li><button type="button" class="map-log-entry" aria-pressed="${g===group}" data-workspace-action="history-meeting" data-id="${g.id}"><small>${dateLabel(g.at)} / ${t('{n}건',{n:g.entries.length})}</small><strong>${t('맵 변경 기록')}</strong></button></li>`}))].sort((a,b)=>b.at-a.at);
  const meetings=`<nav class="history-index" aria-label="${t('기록 목록')}"><h2>${t('기록')}</h2><ol>${items.map(i=>i.html).join('')}</ol></nav>`;
  if(group)return `<section class="decision-history">${meetings}${renderMapLog(group,{members,t,esc,icon,dateLabel,timeLabel,view,preview,nodes})}</section>`;
  if(!['graph','minutes','markdown','document'].includes(view))view='minutes';
  const model=historyGraph(meeting,history),name=id=>members.find(m=>m.uid===id)?.name||t('팀원');
  const node=model.nodes.find(n=>n.id===selected),decision=node?.record?.decision;
  const candidate=node&&history.flatMap(m=>m.candidates).find(c=>c.id===node.candidateId),ordinal=candidate?meeting.candidates.findIndex(c=>c.id===candidate.id):-1;
  const letter=i=>i<26?String.fromCharCode(65+i):String(i+1);
  const judged=model.nodes.filter(n=>!n.context&&!n.temporary&&n.kind!=='memo'&&!n.removed&&n.decision),tally=[...Object.entries(statuses),['deferred','보류']].map(([status,label])=>{const count=judged.filter(n=>n.decision.status===status).length;return count?`<li>${decisionMark(status,t,icon)} ${t(label)} <strong>${count}</strong></li>`:'';}).join('');
  const reasons=[...new Set(meeting.candidates.map(c=>meeting.decisions['purpose:'+c.id]?.reason).filter(Boolean))];
  if(view==='document'&&!meeting.document?.trim())view='minutes';
  const views=`<div class="history-views" role="tablist" aria-label="${t('기록 보기 방식')}">${[...(meeting.document?.trim()?[['document','원문']]:[]),['minutes','회의록'],['graph','아이디어 맵'],['markdown','Markdown']].map(([id,label])=>`<button role="tab" aria-selected="${view===id}" data-workspace-action="history-view" data-id="${id}">${t(label)}</button>`).join('')}</div>`;
  let body;
  // 원문 (2026-11-20, user: "기록 탭에서 원문도 그냥 보여주고, 거기서 다시 자료실에서 볼 수 있게"): the meeting document as the team wrote it,
  // with the way to the same text on the 자료실 shelf.
  if(view==='document'&&meeting.document?.trim()){
    body=`<section class="record-original"><header><p>${t('회의 중에 함께 쓴 회의 문서를 넣은 그대로 보여요.')}</p><span class="record-original-actions"><button type="button" class="text topic-handoff" data-workspace-action="copy-code" data-handoff="ingest" data-value="${esc(t('팀 회의 기록을 정리해 줘. tmgo의 read_source로 meeting:{id}를 읽고, get_context로 지금 결정과 비교해 줘. 기록에서 정했다고 적혔는데 맵에 없는 것은 new_judgments로, 바뀐 결정은 claims(changes)로, 정하지 못하고 남은 것은 choices나 claims(questions)로 올려 줘. 새로 판단하지 말고 기록에 있는 것만 올리고, summary는 "회의 기록 정리"로 적어 줘.',{id:meeting.id}))}" title="${t('내 Claude Code나 Codex에 붙여 넣을 한 줄을 복사해요')}"><span data-copy-icon>${icon('spark')}</span>${t('이 회의 정리를 내 AI에게 맡기기')}</button><button type="button" class="text" data-workspace-action="open-material" data-id="raw:meeting:${esc(meeting.id)}">${icon('file')} ${t('자료실에서 보기')}</button></span></header><article class="markdown-preview">${renderMarkdown(meeting.document)}</article></section>`;
  }else if(view==='markdown'){
    body=markdownPanel(meetingMarkdown(meeting,history,{members,t,dateLabel,timeLabel,current}),preview,{t,esc,icon});
  }else if(view==='minutes'){
    // Minutes: each proposal of this meeting in order, its items with their decisions and memos, then what to revisit.
    const memosFor=id=>model.nodes.filter(n=>n.kind==='memo'&&n.memo?.parentId===id&&n.content.trim());
    const proposals=meeting.candidates.map((c,i)=>{
      const root=proposalDecision(meeting,c),items=inFlowOrder(model,model.nodes.filter(n=>n.candidateId===c.id&&!n.context&&n.kind!=='memo'));
      const lines=items.map(n=>n.removed?`<li class="minutes-removed"><span>${t(n.label||'제안')} / ${t('회의에서 지움')}</span><p><s>${esc(n.removed.content||n.content)}</s></p></li>`:n.temporary?`<li class="minutes-empty"><span>${t(n.label||'제안')}</span><p>${t('아직 비어 있어요')}</p></li>`:`<li class="minutes-${n.decision?.status||'deferred'}"><span>${t(n.label||'제안')} ${decisionMark(n.decision?.status,t,icon)}</span><p>${esc(nodeText(n))}</p>${memosFor(n.id).map(m=>`<p class="minutes-memo">${esc(m.content)}</p>`).join('')}</li>`).join('');
      return `<section class="minutes-proposal minutes-${root?.status||'deferred'}"><h4>${decisionMark(root?.status||'deferred',t,icon)} ${esc((c.shared?t('함께 준비한 내용'):t('{name}님의 {letter}안',{name:name(c.uid),letter:letter(i)})))}${c.agenda?.title?` <small>${esc(t(c.agenda.title))}</small>`:''}</h4>${root?.reason?`<p class="minutes-reason">${esc(root.reason)}</p>`:''}<ol>${lines}</ol></section>`;
    }).join('');
    const later=judged.filter(n=>n.decision.status==='deferred');
    const sharedDoc=(!isDiscussion(meeting)&&meeting.document?.trim()?`<section class="minutes-document"><h4>${t('회의 문서')}</h4><div class="markdown-preview">${renderMarkdown(meeting.document)}</div></section>`:'')+(meeting.nodified?`<section class="minutes-document minutes-nodified"><h4>${t('회의 기록에서 찾아 넣은 것')}${meeting.nodified.title?` <small>${esc(meeting.nodified.title)}</small>`:''}</h4>${meeting.nodified.nodes?.length?`<ul>${meeting.nodified.nodes.map(n=>`<li><b>${esc(t(roleLabel(n.role)))}</b> ${esc(n.content)}</li>`).join('')}</ul>`:''}${meeting.nodified.changes?.length?`<h4>${t('회의 기록으로 바뀐 노드')}</h4><ul>${meeting.nodified.changes.map(c=>`<li><b>${esc(t(roleLabel(c.role)))}</b> ${c.kind==='remove'?`<s>${esc(c.before)}</s> <small>${t('맵에서 뺌')}</small>`:`<s>${esc(c.before)}</s> → ${esc(c.after)}`}</li>`).join('')}</ul>`:''}${recordOriginal(meeting,recordSource,{t,esc,icon})}</section>`:'');
    body=`<div class="history-minutes">${isDiscussion(meeting)?`<article class="markdown-body">${renderMarkdown(discussionMarkdown(meeting,t))}</article>`:''}${meeting.schema==='problem-selection-v1'?`<section><h4>${t('선택한 문제')}</h4><p>${esc(model.nodes.find(n=>n.id===meeting.winnerId)?.content||'')}</p><h4>${t('다른 안')}</h4>${model.nodes.filter(n=>meeting.problemIds.includes(n.id)&&n.id!==meeting.winnerId).map(n=>`<p>${esc(n.content)}</p>`).join('')}</section>`:''}${proposals}${later.length?`<section class="minutes-followup"><h4>${t('다음에 다시 볼 것')}</h4><ul>${later.map(n=>`<li><span>${t(n.label||'제안')}</span> ${esc(nodeText(n))}</li>`).join('')}</ul></section>`:''}</div>${sharedDoc}`;
    if(!proposals&&!sharedDoc&&!later.length&&!isDiscussion(meeting)&&meeting.schema!=='problem-selection-v1')body=`<p class="history-no-content">${t('이 회의에 저장된 내용이 없어요.')}</p>`;
  }else{
    const cards=model.nodes.map(n=>`<button class="cloud-map-node ${n.kind}${n.span?' role-'+n.span.label:n.role?' role-'+n.role:''}${n.decision?' meeting-'+n.decision.status:''}${n.context?' record-context':''}${n.removed?' record-removed':''}" data-cloud-node="${esc(n.id)}" data-workspace-action="history-node" data-id="${esc(n.id)}" aria-pressed="${n.id===selected}"><span>${n.kind==='memo'?'':icon(nodeIcon(n))} ${t(n.label||'제안')}${isDiscussion(meeting)||n.temporary||n.kind==='memo'?'':decisionMark(n.decision?.status,t,icon)}</span>${n.temporary?'':`${nodeProse(nodeDescription(n),n.role||n.span?.label,{esc})}${renderNodeAssets(n,{t,esc,icon,compact:true})}`}${n.recordNote?`<small>${t(n.recordNote)}</small>`:n.removed?`<small>${t('회의에서 지움')}</small>`:n.context?`<small>${t('이전 회의의 연결')}</small>`:''}</button>`).join('');
    const notes=node?Object.entries(meeting.notes||{}).filter(([,notes])=>notes[node.id]?.text):[];
    const content=node?.temporary?`<p>${t('이 회의에서 아직 비어 있던 내용이에요.')}</p>`:node?renderNodeContent(node,{t,esc,icon}):'';
    const judgment='';
    const source=node?.fromRecord?`<section class="inspector-section"><h4>${t('출처')}</h4><p>${t('회의 기록에서 찾아 넣었어요.')}</p>${recordOriginal(meeting,recordSource,{t,esc,icon})}</section>`:node&&!node.temporary?`<section class="inspector-section"><h4>${t('출처')}</h4><dl><div><dt>${t('작성자')}</dt><dd>${esc(name(node.uid))}${ordinal>=0?` / ${t('{letter}안',{letter:letter(ordinal)})}`:''}</dd></div></dl>${node.context?`<p class="muted">${t('선택한 안건과 연결된 이전 회의의 내용이에요.')}</p>`:''}</section>`:'';
    const panel=node?`<aside class="history-inspector node-inspector"><header><h3>${t(node.label||'제안')}</h3><button data-workspace-action="history-close" aria-label="${t('닫기')}">${icon('close')}</button></header>${renderNodeDocument(node,{t,esc})}${judgment}${content?`<section class="inspector-section${node.temporary?' inspector-gap':''}">${node.temporary?'':`<h4>${t('관련 자료')}</h4>`}${content}</section>`:''}${source}${notes.length?`<section class="inspector-section"><h4>${t('남긴 의견')}</h4>${notes.map(([uid,values])=>`<article><strong>${esc(name(uid))}</strong><p class="history-content">${esc(values[node.id].text)}</p></article>`).join('')}</section>`:''}</aside>`:'';
    body=`<div class="cloud-map-layout history-board"><section class="cloud-map-frame">${mapControls(t,icon)}<div class="cloud-map" data-history-map tabindex="0" aria-label="${t('당시 연결과 판단')}"><div class="cloud-map-surface" data-cloud-surface><div class="cloud-map-stage" data-cloud-stage><svg aria-hidden="true"><defs><marker id="cloud-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker></defs><g></g></svg>${cards}</div></div></div></section>${panel}</div>`;
  }
  const questions=recordQuestions(meeting,t,esc);
  return `<section class="decision-history">${meetings}<article class="history-sheet"><header class="history-heading"><div><h3>${esc(topic(meeting))}</h3><span>${meetingTime(meeting,{t,dateLabel,timeLabel})}</span></div>${!isDiscussion(meeting)&&tally?`<ul class="history-tally">${tally}</ul>`:''}</header>${views}${questions?`<details class="history-agendas"><summary>${t('다룬 안건 보기')}</summary>${questions}</details>`:''}${view==='graph'&&reasons.length?`<div class="history-reasons">${reasons.map(r=>`<p>${esc(r)}</p>`).join('')}</div>`:''}${body}</article></section>`;
}
