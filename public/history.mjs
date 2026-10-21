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

// A finished meeting is one sheet: a heading with the tally, then the same record as a node map or as minutes.
export function renderHistory({history,meetingId,selected,view='graph',members,t,esc,icon,dateLabel}){
  if(!history.length)return `<section class="project-empty-view"><h2>${t('기록')}</h2><div class="project-empty-content">${icon('history')}<h3>${t('아직 마친 회의가 없어요.')}</h3><p>${t('회의를 마무리하면 누가 낸 어떤 내용을 어떻게 판단했는지 여기에 남아요.')}</p></div></section>`;
  const meeting=history.find(m=>m.id===meetingId)||history[0],model=historyGraph(meeting,history),name=id=>members.find(m=>m.uid===id)?.name||t('팀원');
  const node=model.nodes.find(n=>n.id===selected),decision=node?.record?.decision;
  const candidate=node&&history.flatMap(m=>m.candidates).find(c=>c.id===node.candidateId),ordinal=candidate?meeting.candidates.findIndex(c=>c.id===candidate.id):-1;
  const title=m=>t('{n}번째 회의',{n:history.length-history.indexOf(m)}),letter=i=>i<26?String.fromCharCode(65+i):String(i+1);
  const judged=model.nodes.filter(n=>!n.context&&!n.temporary&&n.kind!=='memo'&&n.decision),tally=Object.entries(statuses).map(([status,label])=>`<li>${decisionMark(status,t,icon)} ${t(label)} <strong>${judged.filter(n=>n.decision.status===status).length}</strong></li>`).join('');
  // Meetings read as a small chain of node cards, oldest first; fixed-width cards keep a long history to one scrolling row.
  const meetings=history.length>1?`<nav class="history-timeline" aria-label="${t('마친 회의')}"><ol>${[...history].reverse().map(m=>{const topic=m.candidates.find(c=>c.agenda?.title)?.agenda.title;return `<li><button aria-pressed="${m.id===meeting.id}" data-workspace-action="history-meeting" data-id="${esc(m.id)}"><span>${title(m)}</span><strong>${esc(topic?t(topic):m.question||'')}</strong><small>${dateLabel(m.completedAt)}</small></button></li>`;}).join('')}</ol></nav>`:'';
  const views=`<div class="history-views" role="tablist" aria-label="${t('기록 보기 방식')}">${[['graph','노드로 보기'],['minutes','회의록']].map(([id,label])=>`<button role="tab" aria-selected="${view===id}" data-workspace-action="history-view" data-id="${id}">${t(label)}</button>`).join('')}</div>`;
  let body;
  if(view==='minutes'){
    // Minutes: each proposal of this meeting in order, its items with their decisions and memos, then what to revisit.
    // Items read in the order of their links (문제 → 이유 → 해결법 → 기대효과), empty slots included.
    const inFlowOrder=items=>{const ids=new Set(items.map(n=>n.id)),depth=new Map(),walk=(id,d)=>{if(d>50||(depth.get(id)??-1)>=d)return;depth.set(id,d);for(const e of model.edges)if(e.from===id&&ids.has(e.to))walk(e.to,d+1);};for(const n of items)if(!model.edges.some(e=>e.to===n.id&&ids.has(e.from)))walk(n.id,0);return [...items].sort((a,b)=>(depth.get(a.id)??0)-(depth.get(b.id)??0));};
    const memosFor=id=>model.nodes.filter(n=>n.kind==='memo'&&n.memo?.parentId===id&&n.content.trim());
    const proposals=meeting.candidates.map((c,i)=>{
      const root=meeting.decisions[`purpose:${c.id}`],items=inFlowOrder(model.nodes.filter(n=>n.candidateId===c.id&&!n.context&&n.kind!=='memo'));
      const lines=items.map(n=>n.temporary?`<li class="minutes-empty"><span>${t(n.label||'제안')}</span><p>${t('아직 비어 있어요')}</p></li>`:`<li class="minutes-${n.decision?.status||'deferred'}"><span>${t(n.label||'제안')} ${decisionMark(n.decision?.status,t,icon)}</span><p>${esc(n.content)}</p>${n.record?.whole?'':meeting.decisions[n.id]?.reason?`<p class="minutes-reason">${esc(meeting.decisions[n.id].reason)}</p>`:''}${memosFor(n.id).map(m=>`<p class="minutes-memo">${esc(m.content)}</p>`).join('')}</li>`).join('');
      return `<section class="minutes-proposal minutes-${root?.status||'deferred'}"><h4>${decisionMark(root?.status||'deferred',t,icon)} ${esc(t('{name}님의 {letter}안',{name:name(c.uid),letter:letter(i)}))}${c.agenda?.title?` <small>${esc(t(c.agenda.title))}</small>`:''}</h4>${root?.reason?`<p class="minutes-reason">${esc(root.reason)}</p>`:''}<ol>${lines}</ol></section>`;
    }).join('');
    const later=judged.filter(n=>n.decision.status==='deferred');
    body=`<div class="history-minutes">${proposals}${later.length?`<section class="minutes-followup"><h4>${t('다음에 다시 볼 것')}</h4><ul>${later.map(n=>`<li><span>${t(n.label||'제안')}</span> ${esc(n.content)}</li>`).join('')}</ul></section>`:''}</div>`;
  }else{
    const cards=model.nodes.map(n=>`<button class="cloud-map-node ${n.kind}${n.span?' role-'+n.span.label:n.role?' role-'+n.role:''}${n.decision?' meeting-'+n.decision.status:''}${n.context?' record-context':''}" data-cloud-node="${esc(n.id)}" data-workspace-action="history-node" data-id="${esc(n.id)}" aria-pressed="${n.id===selected}"><span>${n.kind==='memo'||n.type==='memo'?'':icon(n.temporary?'info':n.type==='solution'?'solution':'problem')} ${t(n.label||'제안')}${n.temporary||n.kind==='memo'?'':decisionMark(n.decision?.status,t,icon)}</span>${n.temporary?'':`<strong>${esc(n.content)}</strong>`}${n.context?`<small>${t('이전 회의의 연결')}</small>`:n.uid?`<small>${esc(name(n.uid))}</small>`:''}</button>`).join('');
    const notes=node?Object.entries(meeting.notes||{}).filter(([,notes])=>notes[node.id]?.text):[];
    const panel=node?`<aside class="history-inspector"><header><h3>${t(node.label||'제안')}</h3><button data-workspace-action="history-close" aria-label="${t('닫기')}">${icon('close')}</button></header>${node.temporary?`<p>${t('이 회의에서 아직 비어 있던 내용이에요.')}</p>`:`<p class="history-content">${esc(node.content)}</p>${node.kind==='memo'?'':`<p class="history-decision">${decisionMark(node.decision?.status,t,icon)} ${t(statuses[node.decision?.status]||'보류')}</p>`}<dl><div><dt>${t('작성자')}</dt><dd>${esc(name(node.uid))}${ordinal>=0?` · ${t('{letter}안',{letter:letter(ordinal)})}`:''}</dd></div></dl>${node.kind==='memo'?'':`<h4>${t('판단 이유')}</h4><p class="history-content">${esc(decision?.reason||meeting.decisions[`purpose:${node.candidateId}`]?.reason||t('남긴 이유가 없어요.'))}</p>`}`}${node.context?`<p class="muted">${t('선택한 안건과 연결된 이전 회의의 내용이에요.')}</p>`:''}${notes.length?`<section><h4>${t('남긴 의견')}</h4>${notes.map(([uid,values])=>`<article><strong>${esc(name(uid))}</strong><p class="history-content">${esc(values[node.id].text)}</p></article>`).join('')}</section>`:''}</aside>`:'';
    body=`<div class="cloud-map-layout history-board"><section class="cloud-map-frame">${mapControls(t,icon)}<div class="cloud-map" data-history-map tabindex="0" aria-label="${t('당시 연결과 판단')}"><div class="cloud-map-surface" data-cloud-surface><div class="cloud-map-stage" data-cloud-stage><svg aria-hidden="true"><defs><marker id="cloud-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker></defs><g></g></svg>${cards}</div></div></div></section>${panel}</div>`;
  }
  return `<section class="decision-history"><header class="history-top"><h2>${t('기록')}</h2></header>${meetings}<article class="history-sheet"><header class="history-heading"><div><h3>${title(meeting)}</h3><span>${dateLabel(meeting.completedAt)}</span></div><p>${esc(meeting.question||'')}</p><ul class="history-tally">${tally}</ul></header>${views}${body}</article></section>`;
}
