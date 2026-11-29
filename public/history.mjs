import {isDiscussion,discussionMarkdown} from '../functions/discussion-results.mjs';
import {JUDGMENT_STATUS} from '../functions/project-schema.mjs';
import {nodeTitle} from './node-preview.mjs';
import {isSolutionTopology,NODE_TYPES} from '../functions/project-types.mjs';
import {EVIDENCE_TYPES} from '../functions/evidence-types.mjs';
import {nodeText,renderNodeAssets} from './preparation-form.mjs';
import {renderMarkdown} from './markdown-preview.mjs';
import {meetingGraph,decisionMark,proposalDecision} from './meeting.mjs';
import {nodeIcon} from './workspace-graph.mjs';

// Compare only a matching saved result with the current text. Missing IDs never match each other.
export function decisionSnapshot(node,meeting){
 const entries=Object.entries(meeting?.results||{}),sourceId=node.source?.resultId;
 const result=(sourceId?entries.find(([key,r])=>key===sourceId||r.id===sourceId)?.[1]:null)
  ||entries.map(([,r])=>r).findLast(r=>r.nodeId===node.id||(r.kind==='update'&&r.targetId===node.id));
 const saved=meeting?.resultGraph?.nodes?.find(n=>n.id===node.id);
 return {then:String(result?.text??saved?.content??node.source?.quote??'').trim(),now:String(node.content||'').trim()};
}

// 결정의 기록 (2026-11-28, user: "회의 기록을 보여달라고 가장 최근... 수정했으면 수정 기록이 되겠고.. 그걸 쭉 볼 수 있게"): what
// happened to one decision, newest first: the meetings that set or changed it (their result text) and the map log's edits,
// status changes and AI submissions. Log snapshots keep the first 120 characters only.
export function decisionHistory(node,{history=[],log=[],meeting=null}={}){
 const id=node.id,out=[],meetings=[...history,...(meeting&&!history.some(m=>m.id===meeting.id)?[meeting]:[])];
 for(const m of meetings)for(const r of Object.values(m.results||{})){
  if(r.status==='excluded'||!(r.nodeId===id||(r.kind==='update'&&r.targetId===id)||(node.source?.resultId&&r.id===node.source.resultId&&m.id===node.source.meetingId)))continue;
  out.push({type:r.kind==='update'?'meeting-change':'meeting',at:m.completedAt||r.updatedAt||m.startedAt||0,text:r.text||'',reason:r.reason?.text||'',meetingId:m.id,title:m.question||'',done:!!m.completedAt,by:r.by});
 }
 const LOGGED={'node.add':'add','node.edit':'edit','node.judgment':'status','node.review':'review','node.remove':'remove'};
 for(const e of log){
  const type=LOGGED[e.type];if(!type)continue;
  const after=Array.isArray(e.after)?e.after.find(a=>a.id===id):e.after?.id===id?e.after:null;
  if(!after&&e.before?.id!==id)continue;
  out.push({type,at:e.at||0,by:e.by,text:after?.content||'',before:e.before?.id===id?e.before.content:'',status:e.status||e.choice||'',mode:e.mode||''});
 }
 return out.sort((a,b)=>b.at-a.at);
}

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
 if(e.type==='work.start')return {what:t('AI가 작업을 시작했어요.'),detail:e.summary||''};
 if(e.type==='work.done')return {what:t('구현을 끝냈다고 표시했어요.'),detail:e.summary||''};
 if(e.type==='node.review')return {what:t(e.choice==='exclude'?'결정을 검토하고 제외했어요.':'결정을 함께 확인했어요.'),detail:e.before?.content||''};
 if(e.type==='node.judgment')return {what:t('타당성 결정 상태를 바꿨어요.'),detail:[e.before?.content,`${t(JUDGMENT_STATUS[e.previous])} → ${t(JUDGMENT_STATUS[e.status])}`].filter(Boolean).join(' / ')};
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
  const body=markdown?markdownPanel(mapLogMarkdown(group,{members,t,dateLabel,timeLabel,nodes}),preview,{t,esc,icon}):`<ol class="map-log">${[...group.entries].reverse().map(e=>{const c=mapChange(e,{t,nodes});return `<li><p class="map-log-what">${esc(c.what)}</p>${c.detail?`<p class="map-log-detail" data-content-text>${esc(c.detail)}</p>`:''}<small>${esc(name(e.by))}, <time>${dateLabel(e.at)} ${timeLabel(e.at)}</time></small></li>`;}).join('')}</ol>`;
  return `<article class="history-sheet map-log-sheet"><header class="history-heading"><div><h3>${t('맵 변경 기록')}</h3><span>${t('{n}건',{n:group.entries.length})}</span></div></header>${views}${body}</article>`;
}
// The record a meeting's judgments were taken from: a button that loads it, then the text with what was found marked
// (source: {runId, html, loading, error} from the workspace, which reads the run).
function recordOriginal(meeting,source,{t,esc,icon}){
  const runId=meeting.nodified?.runId;if(!runId)return '';const here=source?.runId===runId;
  if(here&&source.html)return `<section class="minutes-original"><header><h4>${t('넣은 회의 기록')}</h4><button type="button" class="text" data-workspace-action="history-source" data-id="">${t('접기')}</button></header>${source.html}</section>`;
  return `<button type="button" class="history-source" data-workspace-action="history-source" data-id="${esc(runId)}" ${here&&source.loading?'disabled':''}>${icon('file')} ${t(here&&source.loading?'불러오는 중…':'넣은 회의 기록 원문 보기')}</button>${here&&source.error?`<p class="muted" role="alert">${esc(source.error)}</p>`:''}`;
}
function historyChanges(meeting,history,model){
  const roles=Object.fromEntries(model.nodes.map(n=>[n.id,n.label]));
  if(isDiscussion(meeting)){
    const labels={add:'새 결정',update:'문구 수정',question:'다음에 확인할 질문'};
    return Object.values(meeting.results||{}).map(r=>({
      id:r.targetId||r.nodeId,title:r.status==='excluded'?'제외':r.status==='pending'?'검토 필요':labels[r.kind],label:r.role?roleLabel(r.role):roles[r.targetId],
      before:r.kind==='update'?r.baseContent:undefined,after:r.text,previousUnknown:r.kind==='update'&&r.baseContent===undefined,
      reason:r.reason?.text||'',
    }));
  }
  if(meeting.schema==='problem-selection-v1'){
    const winner=model.nodes.find(n=>n.id===meeting.winnerId);
    return winner?[{id:winner.id,title:'선택한 문제',after:winner.content}]:[];
  }
  const before=historyGraph({...meeting,edits:{},removals:{},decisions:{},nodified:null},history);
  const original=new Map(before.nodes.map(n=>[n.id,n]));
  const changes=new Map();
  const add=(id,update)=>changes.set(id,{...changes.get(id),id,label:roles[id],...update});
  for(const [id,edit] of Object.entries(meeting.edits||{})){
    const prior=original.get(id);
    if(edit.content!==undefined&&prior?.content!==edit.content)add(id,{title:edit.mergedFrom?.length?'카드 합치기':prior&&!prior.temporary?'문구 수정':'빈 칸 채움',before:prior?.temporary?undefined:prior?.content,after:edit.content,previousUnknown:!prior&&!edit.filled});
    else if(edit.material)add(id,{title:'사진 변경',after:prior?.content});
  }
  for(const [id,removal] of Object.entries(meeting.removals||{}))add(id,{title:'회의에서 지움',label:removal.label||roles[id],before:removal.content,after:undefined});
  for(const n of model.nodes){
    if(n.kind==='memo'||n.temporary||n.removed)continue;
    const decision=(meeting.decisions?.[n.id]||!n.context&&meeting.decisions?.['purpose:'+n.candidateId])&&n.record?.decision;
    if(!decision)continue;
    add(n.id,{title:changes.get(n.id)?.title||'결정 변경',after:changes.get(n.id)?.after??nodeText(n),state:decision.status});
  }
  for(const n of meeting.nodified?.nodes||[])add(n.id,{title:'새 결정',label:roleLabel(n.role),after:n.content});
  for(const c of meeting.nodified?.changes||[])add(c.target,{title:c.kind==='remove'?'회의에서 지움':'문구 수정',label:roleLabel(c.role),before:c.before,after:c.kind==='remove'?undefined:c.after});
  return [...changes.values()];
}

function renderHistoryChanges(meeting,history,model,selected,{t,esc,icon}){
  const changes=historyChanges(meeting,history,model);
  if(!changes.length)return `<p class="history-no-content">${t('이 회의에 저장된 결정 변경이 없어요.')}</p>`;
  return `<ol class="meeting-diff">${changes.map(c=>{
    const node=model.nodes.find(n=>n.id===c.id);
    return `<li class="meeting-diff-entry" data-change-id="${esc(c.id)}"${c.id===selected?' aria-current="true"':''}>
      <header><strong>${esc(t(c.title))}</strong>${c.label?`<span>${node?`<span class="neighbor-symbol idea-kind role-${esc(node.role||node.span?.label||'')}" aria-hidden="true">${icon(nodeIcon(node))}</span>`:icon(NODE_TYPES.nodes[c.label]?.icon||'')} ${esc(t(c.label))}</span>`:''}${c.state?decisionMark(c.state,t,icon):''}</header>
      ${c.before!==undefined?`<div class="meeting-diff-line is-before"><span>${t('변경 전')}</span><del>${esc(c.before)}</del></div>`:c.previousUnknown?`<p class="meeting-diff-note">${t('변경 전 문구가 저장되지 않았어요.')}</p>`:''}
      ${c.after!==undefined?`<div class="meeting-diff-line${c.before!==undefined?' is-after':''}"><span>${t(c.before!==undefined||c.previousUnknown?'변경 후':'내용')}</span><div>${esc(c.after)}</div></div>`:''}
      ${c.reason?`<p class="meeting-diff-note">${esc(c.reason)}</p>`:''}
      ${node?renderNodeAssets(node,{t,esc,icon,compact:true}):''}
    </li>`;
  }).join('')}</ol>`;
}

// 함께 논의하기 기록 (2026-11-28, user: "기록 탭에 남는 디자인 아이디어 탭 디자인 그대로 쓰자... 회의록은 원문대로 남기던 하고"): each result
// as the idea map shows a judgment (kind icon and color, state, text, reason), then the meeting document as it was written.
// 단어 단위 비교: what a change removed and added, shown inline (<del>, <ins>).
export function wordDiff(before,after,esc=s=>s){
  const a=String(before||'').split(/(\s+)/),c=String(after||'').split(/(\s+)/),n=a.length,m=c.length;
  if(n*m>40000)return `<del>${esc(before)}</del> <ins>${esc(after)}</ins>`;
  const L=Array.from({length:n+1},()=>new Array(m+1).fill(0));
  for(let i=n-1;i>=0;i--)for(let k=m-1;k>=0;k--)L[i][k]=a[i]===c[k]?L[i+1][k+1]+1:Math.max(L[i+1][k],L[i][k+1]);
  let i=0,k=0,out='';
  while(i<n&&k<m){if(a[i]===c[k]){out+=esc(a[i]);i++;k++;}else if(L[i+1][k]>=L[i][k+1]){out+=`<del>${esc(a[i])}</del>`;i++;}else{out+=`<ins>${esc(c[k])}</ins>`;k++;}}
  while(i<n)out+=`<del>${esc(a[i++])}</del>`;while(k<m)out+=`<ins>${esc(c[k++])}</ins>`;
  return out.replace(/<\/del><del>/g,'').replace(/<\/ins><ins>/g,'');
}
// The meeting document as written, with each result's source sentence marked (a quote spanning lines is marked line by line).
function markedDocument(doc,results,{t,esc}){
  const OPEN='',SHUT='',END='',ins=[];
  results.forEach((r,idx)=>{const q=String(r.quote||'').trim(),at=q?doc.indexOf(q):-1;if(at<0)return;
    for(let a=at,first=true;a<at+q.length;){const nl=doc.indexOf('\n',a),e=nl<0||nl>=at+q.length?at+q.length:nl;if(e>a){ins.push([a,OPEN+idx+(first?'F':'')+END],[e,SHUT]);first=false;}a=e+1;}});
  ins.sort((x,y)=>x[0]-y[0]||(x[1]===SHUT?-1:1));let text='',pos=0;for(const [p,mk] of ins){text+=doc.slice(pos,p)+mk;pos=p;}text+=doc.slice(pos);
  return renderMarkdown(text).replace(new RegExp(`${OPEN}(\\d+)(F?)${END}`,'g'),(_,i,f)=>`<mark class="history-source-mark"${f?` id="src-${esc(results[i].id)}"`:''}>`).replaceAll(SHUT,'</mark>');
}
// 함께 논의하기의 기록 (2026-11-28, user: "결정 변경 / 채택 / 제외 같은 거는 따로 구분선 그어서 따로 따로 아이콘 박아 놓고 그 아래에
// 해당하는 결정을 넣자", "결정 변경이면 diff가 뭔지 바로 볼 수 있어야"): 회의록 is the document as written with the sentences the
// decisions came from marked; 결정 변경 groups the decisions by what happened, each with its source and its place on the map.
const RECORD_GROUPS=[['confirmed','채택','check'],['changed','결정 변경','edit'],['pending','검토 필요','info'],['question','다음에 확인할 질문','question'],['excluded','제외','close']];
function discussionGroup(r){const s=r.status||'confirmed';return r.kind==='question'?'question':r.kind==='update'&&s==='confirmed'?'changed':s;}
function discussionRecord(meeting,{t,esc,icon},view){
  const results=Object.values(meeting.results||{}),roleOf=r=>r.kind==='add'?r.role:r.kind==='update'?(meeting.resultGraph?.nodes||[]).find(n=>n.id===r.targetId)?.role:null;
  const originals=(meeting.documents||[]).filter(d=>d.sourceFile).map(d=>`<div class="meeting-document-source"><span>${icon('file')} ${esc(d.sourceFile.name)}</span><button type="button" class="text" data-workspace-action="material-download" data-id="${esc(d.sourceFile.path)}" data-tab="${esc(d.sourceFile.name)}">${icon('download')} ${t('원본 내려받기')}</button></div>`).join('');
  if(view==='minutes')return meeting.document?.trim()?`<section class="minutes-document history-source-doc">${originals}<div class="markdown-preview">${markedDocument(meeting.document,results,{t,esc})}</div></section>`:`<p class="history-no-content">${t('회의 문서가 없어요.')}</p>`;
  if(!results.length)return `<p class="history-no-content">${t('이 회의에서 남긴 결정이 없어요.')}</p>`;
  const card=r=>{const role=roleOf(r),node=r.kind==='update'?r.targetId:r.kind==='add'?r.nodeId:null,kind=r.kind==='question'?'다음에 확인할 질문':NODE_TYPES.nodes[role]?.label||role||'결정';
    const source=r.quote&&meeting.document?.includes(String(r.quote).trim())?`<button type="button" class="icon-button" data-workspace-action="history-source-quote" data-id="${esc(r.id)}" aria-label="${esc(t('원문에서 보기'))}" title="${esc(t('원문에서 보기'))}">${icon('quote')}</button>`:'';
    const map=node&&discussionGroup(r)!=='excluded'?`<button type="button" class="icon-button" data-workspace-action="node-locate" data-id="${esc(node)}" aria-label="${esc(t('아이디어 맵에서 보기'))}" title="${esc(t('아이디어 맵에서 보기'))}">${icon('map')}</button>`:'';
    return `<li class="history-decision"><div class="history-decision-head"><span class="neighbor-symbol idea-kind ${role?`role-${esc(role)}`:'is-question'}" aria-hidden="true">${icon(role?NODE_TYPES.nodes[role]?.icon||'problem':'question')}</span><strong>${esc(t(kind))}</strong><span class="history-decision-actions">${source}${map}</span></div>
      ${r.kind==='update'&&r.baseContent?`<p class="history-diff">${wordDiff(r.baseContent,r.text,esc)}</p>`:`<p class="history-decision-text">${esc(r.text)}</p>`}${r.reason?.text?`<p class="decision-reason-text"><small>${t('이유')}</small> ${esc(r.reason.text)}</p>`:''}</li>`;};
  return RECORD_GROUPS.map(([g,label,mark])=>{const list=results.filter(r=>discussionGroup(r)===g);return list.length?`<section class="history-group is-${g}"><h4>${icon(mark)} ${t(label)} <span>${list.length}</span></h4><ol>${list.map(card).join('')}</ol></section>`:'';}).join('');
}

// aiJob: the 회의 기록 정리 request for a meeting, sent to the person's AI and shown as a timeline (workspace.mjs).
export function renderHistory({history,meetingId,selected,view='graph',preview=false,members,t,esc,icon,dateLabel,timeLabel,current=null,mapLog=[],nodes=[],recordSource=null,aiJob=null}){
  const groups=mapLogGroups(mapLog,history),group=meetingId?.startsWith('map-log')?groups.find(g=>g.id===meetingId)||groups.at(-1):!history.length?groups.at(-1):null;
  if(!history.length&&!group)return `<section class="project-empty-view"><div class="project-empty-content">${icon('history')}<h3>${t('아직 마친 회의가 없어요.')}</h3><p>${t('회의를 마무리하면 누가 낸 어떤 내용을 어떻게 결정했는지 여기에 남아요.')}</p></div></section>`;
  const meeting=group?null:history.find(m=>m.id===meetingId)||history[0],title=m=>t('{n}번째 회의',{n:history.length-history.indexOf(m)});
  const topic=m=>{const agenda=m.candidates.find(c=>c.agenda?.title)?.agenda;return nodeTitle(t(agenda?.question||m.question||'',agenda?.questionValues||{}))||(agenda?t(agenda.title):title(m));};
  const items=[...history.map(m=>({at:m.completedAt,html:`<li><button type="button" aria-pressed="${m===meeting}" data-workspace-action="history-meeting" data-id="${esc(m.id)}"><small>${dateLabel(m.completedAt)} / ${title(m)}</small><strong>${esc(topic(m))}</strong></button></li>`})),
    ...groups.map(g=>({at:g.at,html:`<li><button type="button" class="map-log-entry" aria-pressed="${g===group}" data-workspace-action="history-meeting" data-id="${g.id}"><small>${dateLabel(g.at)} / ${t('{n}건',{n:g.entries.length})}</small><strong>${t('맵 변경 기록')}</strong></button></li>`}))].sort((a,b)=>b.at-a.at);
  const meetings=`<nav class="history-index" aria-label="${t('기록 목록')}"><h2>${t('기록')}</h2><ol>${items.map(i=>i.html).join('')}</ol></nav>`;
  if(group)return `<section class="decision-history">${meetings}${renderMapLog(group,{members,t,esc,icon,dateLabel,timeLabel,view,preview,nodes})}</section>`;
  if(!['graph','minutes','markdown'].includes(view))view='minutes';
  const model=historyGraph(meeting,history),name=id=>members.find(m=>m.uid===id)?.name||t('팀원');
  const letter=i=>i<26?String.fromCharCode(65+i):String(i+1);
  const judged=model.nodes.filter(n=>!n.context&&!n.temporary&&n.kind!=='memo'&&!n.removed&&n.decision),tally=[...Object.entries(statuses),['deferred','보류']].map(([status,label])=>{const count=judged.filter(n=>n.decision.status===status).length;return count?`<li>${decisionMark(status,t,icon)} ${t(label)} <strong>${count}</strong></li>`:'';}).join('');
  const reasons=[...new Set(meeting.candidates.map(c=>meeting.decisions['purpose:'+c.id]?.reason).filter(Boolean))];
  const views=`<div class="history-views" role="tablist" aria-label="${t('기록 보기 방식')}">${[['minutes','회의록'],['graph','결정 변경'],['markdown','Markdown']].map(([id,label])=>`<button role="tab" aria-selected="${view===id}" data-workspace-action="history-view" data-id="${id}">${t(label)}</button>`).join('')}</div>`;
  let body;
  if(view==='markdown'){
    body=markdownPanel(meetingMarkdown(meeting,history,{members,t,dateLabel,timeLabel,current}),preview,{t,esc,icon});
  }else if(view==='minutes'){
    // Minutes: each proposal of this meeting in order, its items with their decisions and memos, then what to revisit.
    const memosFor=id=>model.nodes.filter(n=>n.kind==='memo'&&n.memo?.parentId===id&&n.content.trim());
    const proposals=meeting.candidates.map((c,i)=>{
      const root=proposalDecision(meeting,c),items=inFlowOrder(model,model.nodes.filter(n=>n.candidateId===c.id&&!n.context&&n.kind!=='memo'));
      const lines=items.map(n=>n.removed?`<li class="minutes-removed"><span>${t(n.label||'제안')} / ${t('회의에서 지움')}</span><p><s>${esc(n.removed.content||n.content)}</s></p></li>`:n.temporary?`<li class="minutes-empty"><span>${t(n.label||'제안')}</span><p>${t('아직 비어 있어요')}</p></li>`:`<li class="minutes-${n.decision?.status||'deferred'}"><span>${t(n.label||'제안')} ${decisionMark(n.decision?.status,t,icon)}</span><p>${esc(nodeText(n))}</p>${renderNodeAssets(n,{t,esc,icon,compact:true})}${memosFor(n.id).map(m=>`<p class="minutes-memo">${esc(m.content)}</p>`).join('')}</li>`).join('');
      return `<section class="minutes-proposal minutes-${root?.status||'deferred'}"><h4>${decisionMark(root?.status||'deferred',t,icon)} ${esc((c.shared?t('함께 준비한 내용'):t('{name}님의 {letter}안',{name:name(c.uid),letter:letter(i)})))}${c.agenda?.title?` <small>${esc(t(c.agenda.title))}</small>`:''}</h4>${root?.reason?`<p class="minutes-reason">${esc(root.reason)}</p>`:''}<ol>${lines}</ol></section>`;
    }).join('');
    const later=judged.filter(n=>n.decision.status==='deferred');
    const handoff='';
    const written=(!isDiscussion(meeting)&&meeting.document?.trim()?`<section class="minutes-document"><h4>${t('회의 문서')}</h4><div class="markdown-preview">${renderMarkdown(meeting.document)}</div></section>`:'');
    const sharedDoc=(meeting.nodified?`<section class="minutes-document minutes-nodified"><h4>${t('회의 기록에서 찾아 넣은 것')}${meeting.nodified.title?` <small>${esc(meeting.nodified.title)}</small>`:''}</h4>${meeting.nodified.nodes?.length?`<ul>${meeting.nodified.nodes.map(n=>`<li><b>${esc(t(roleLabel(n.role)))}</b> ${esc(n.content)}</li>`).join('')}</ul>`:''}${meeting.nodified.changes?.length?`<h4>${t('회의 기록으로 바뀐 노드')}</h4><ul>${meeting.nodified.changes.map(c=>`<li><b>${esc(t(roleLabel(c.role)))}</b> ${c.kind==='remove'?`<s>${esc(c.before)}</s> <small>${t('맵에서 뺌')}</small>`:`<s>${esc(c.before)}</s> → ${esc(c.after)}`}</li>`).join('')}</ul>`:''}${recordOriginal(meeting,recordSource,{t,esc,icon})}</section>`:'');
    body=`<div class="history-minutes">${handoff}${written}${isDiscussion(meeting)?discussionRecord(meeting,{t,esc,icon},'minutes'):''}${meeting.schema==='problem-selection-v1'?`<section><h4>${t('선택한 문제')}</h4><p>${esc(model.nodes.find(n=>n.id===meeting.winnerId)?.content||'')}</p><h4>${t('다른 안')}</h4>${model.nodes.filter(n=>meeting.problemIds.includes(n.id)&&n.id!==meeting.winnerId).map(n=>`<p>${esc(n.content)}</p>`).join('')}</section>`:''}${proposals}${later.length?`<section class="minutes-followup"><h4>${t('다음에 다시 볼 것')}</h4><ul>${later.map(n=>`<li><span>${t(n.label||'제안')}</span> ${esc(nodeText(n))}</li>`).join('')}</ul></section>`:''}</div>${sharedDoc}`;
    if(!written&&!proposals&&!sharedDoc&&!later.length&&!isDiscussion(meeting)&&meeting.schema!=='problem-selection-v1')body=`<p class="history-no-content">${t('이 회의에 저장된 내용이 없어요.')}</p>`;
  }else{
    body=isDiscussion(meeting)?discussionRecord(meeting,{t,esc,icon},'graph'):renderHistoryChanges(meeting,history,model,selected,{t,esc,icon});
  }
  return `<section class="decision-history">${meetings}<article class="history-sheet"><header class="history-heading"><div><h3>${esc(topic(meeting))}</h3></div>${!isDiscussion(meeting)&&tally?`<ul class="history-tally">${tally}</ul>`:''}</header>${views}${view==='graph'&&reasons.length?`<div class="history-reasons">${reasons.map(r=>`<p>${esc(r)}</p>`).join('')}</div>`:''}${body}</article></section>`;
}
