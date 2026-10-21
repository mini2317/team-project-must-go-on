import {meetingGraph,decisionMark} from './meeting.mjs';
import {mapControls} from './workspace-graph.mjs';

const statuses={accepted:'채택',deferred:'보류',rejected:'제외'};
const belongs=(id,c)=>id===`purpose:${c.id}`||id.startsWith(`purpose:${c.id}:`)||id.startsWith(`gap:purpose:${c.id}:`);

// Reconstruct connections from frozen meeting inputs, including dropped proposals and related earlier inputs.
export function historyGraph(meeting,history=[]){
  const candidates=new Map(meeting.candidates.map(c=>[c.id,{...c,requirements:meeting.requirements}])),decisions={};
  const edits={},memos={};
  const previous=history.filter(m=>m.id!==meeting.id&&m.completedAt<=meeting.completedAt).sort((a,b)=>a.completedAt-b.completedAt);
  for(const prior of previous){Object.assign(decisions,prior.decisions);Object.assign(edits,prior.edits);Object.assign(memos,prior.memos);}
  Object.assign(decisions,meeting.decisions);Object.assign(edits,meeting.edits);Object.assign(memos,meeting.memos);
  for(const c of candidates.values())if(c.agenda){
    for(const prior of previous)for(const source of prior.candidates)if((belongs(c.agenda.targetId,source)||prior.memos?.[c.agenda.targetId]?.candidateId===source.id)&&!candidates.has(source.id))candidates.set(source.id,{...source,requirements:prior.requirements});
  }
  const model=meetingGraph({...meeting,candidates:[...candidates.values()],decisions,edits,memos}),current=new Set(meeting.candidates.map(c=>c.id));
  for(const node of model.nodes){
    const root=decisions[`purpose:${node.candidateId}`],own=decisions[node.id],whole=root?.status==='rejected'||!own;
    node.context=!current.has(node.candidateId);node.record={decision:whole?root:own,whole};
    if(node.kind==='memo'){node.record={decision:null,whole:false};continue;}
    if(!node.temporary)node.decision=node.record.decision||{status:'deferred'};
  }
  for(const edge of model.edges){const endpoints=model.nodes.filter(n=>n.id===edge.from||n.id===edge.to);edge.rejected=endpoints.some(n=>!n.context&&n.decision?.status==='rejected');edge.context=endpoints.every(n=>n.context);}
  return model;
}

export function renderHistory({history,meetingId,selected,members,t,esc,icon,dateLabel}){
  if(!history.length)return `<section class="project-empty-view"><h2>${t('기록')}</h2><div class="project-empty-content">${icon('history')}<h3>${t('아직 마친 회의가 없어요.')}</h3><p>${t('회의를 마무리하면 누가 낸 어떤 내용을 어떻게 판단했는지 여기에 남아요.')}</p></div></section>`;
  const meeting=history.find(m=>m.id===meetingId)||history[0],model=historyGraph(meeting,history),name=id=>members.find(m=>m.uid===id)?.name||t('팀원');
  const node=model.nodes.find(n=>n.id===selected),decision=node?.record?.decision;
  const candidate=node&&history.flatMap(m=>m.candidates).find(c=>c.id===node.candidateId),ordinal=candidate?meeting.candidates.findIndex(c=>c.id===candidate.id):-1;
  const title=m=>t('{n}번째 회의',{n:history.length-history.indexOf(m)});
  const cards=model.nodes.map(n=>`<button class="cloud-map-node ${n.kind}${n.span?' role-'+n.span.label:n.role?' role-'+n.role:''}${n.decision?' meeting-'+n.decision.status:''}${n.context?' record-context':''}" data-cloud-node="${esc(n.id)}" data-workspace-action="history-node" data-id="${esc(n.id)}" aria-pressed="${n.id===selected}"><span>${icon(n.temporary?'info':n.type==='solution'?'solution':'problem')} ${t(n.label||'제안')}${n.temporary||n.kind==='memo'?'':decisionMark(n.decision?.status,t,icon)}</span>${n.temporary?'':`<strong>${esc(n.content)}</strong>`}${n.context?`<small>${t('이전 회의의 연결')}</small>`:n.uid?`<small>${esc(name(n.uid))}</small>`:''}</button>`).join('');
  const notes=node?Object.entries(meeting.notes||{}).filter(([,notes])=>notes[node.id]?.text):[];
  const panel=node?`<aside class="history-inspector"><header><h3>${t(node.label||'제안')}</h3><button data-workspace-action="history-close" aria-label="${t('닫기')}">${icon('close')}</button></header>${node.temporary?`<p>${t('이 회의에서 아직 비어 있던 내용이에요.')}</p>`:`<p class="history-content">${esc(node.content)}</p>${node.kind==='memo'?'':`<p class="history-decision">${decisionMark(node.decision?.status,t,icon)} ${t(statuses[node.decision?.status]||'보류')}</p>`}<dl><div><dt>${t('작성자')}</dt><dd>${esc(name(node.uid))}${ordinal>=0?` · ${t('{letter}안',{letter:ordinal<26?String.fromCharCode(65+ordinal):String(ordinal+1)})}`:''}</dd></div>${decision?.by?`<div><dt>${t('판단한 사람')}</dt><dd>${esc(name(decision.by))}</dd></div>`:''}${node.kind==='memo'?'':`<div><dt>${t('판단 범위')}</dt><dd>${t(node.record.whole?'안 전체에 대한 판단':'이 노드에 대한 판단')}</dd></div>`}</dl>${node.kind==='memo'?'':`<h4>${t('판단 이유')}</h4><p class="history-content">${esc(decision?.reason||t('남긴 이유가 없어요.'))}</p>`}${node.edit?`<h4>${t('수정 전')}</h4><p class="history-content">${esc(node.originalContent)}</p><small>${t('{name} 님이 문구 수정',{name:esc(name(node.edit.by))})}</small>`:''}`}${node.context?`<p class="muted">${t('선택한 안건과 연결된 이전 회의의 내용이에요.')}</p>`:''}${notes.length?`<section><h4>${t('남긴 의견')}</h4>${notes.map(([uid,values])=>`<article><strong>${esc(name(uid))}</strong><p class="history-content">${esc(values[node.id].text)}</p></article>`).join('')}</section>`:''}${candidate?`<details><summary>${t('준비한 원문')}</summary><p class="history-content">${esc(candidate.content)}</p></details>`:''}</aside>`:'';
  return `<section class="decision-history"><h2>${t('기록')}</h2><nav class="history-meetings" aria-label="${t('마친 회의')}" role="tablist">${history.map(m=>`<button role="tab" aria-selected="${m.id===meeting.id}" data-workspace-action="history-meeting" data-id="${esc(m.id)}"><strong>${title(m)}</strong><span>${dateLabel(m.completedAt)}</span></button>`).join('')}</nav><header class="history-heading"><h3>${title(meeting)}</h3><p>${esc(meeting.question||'')}</p><small>${t('{name} 님이 기록',{name:esc(name(meeting.completedBy))})} · ${dateLabel(meeting.completedAt)}</small></header><div class="history-key"><p>${t('회의 때의 연결에 판단 결과를 겹쳐 보여요. 제외한 내용도 여기서는 남아 있어요.')}</p><ul>${Object.entries(statuses).map(([status,label])=>`<li>${decisionMark(status,t,icon)} ${t(label)}</li>`).join('')}</ul></div><div class="cloud-map-layout history-board"><section class="cloud-map-frame">${mapControls(t,icon)}<div class="cloud-map" data-history-map tabindex="0" aria-label="${t('당시 연결과 판단')}"><div class="cloud-map-surface" data-cloud-surface><div class="cloud-map-stage" data-cloud-stage><svg aria-hidden="true"><defs><marker id="cloud-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker></defs><g></g></svg>${cards}</div></div></div></section>${panel}</div></section>`;
}
