import {openingGraph,mapControls} from './workspace-graph.mjs';

const statuses={accepted:'채택',deferred:'보류',rejected:'제외'};
const MARK_ICONS={accepted:'check',deferred:'minus',rejected:'close'};
export const decisionMark=(status,t,icon)=>status?`<i class="decision-mark decision-${status}" title="${t(statuses[status])}" aria-hidden="true">${icon(MARK_ICONS[status])}</i><span class="sr-only">${t(statuses[status])}</span>`:`<i class="decision-mark is-none" aria-hidden="true"></i><span class="sr-only">${t('아직 판단하지 않음')}</span>`;
export function meetingGraph(meeting,{keepRemoved=false}={}){
  const model=openingGraph({schema:'purpose-v1',question:meeting.question,requirements:meeting.requirements,mappings:meeting.candidates,answers:[],edits:meeting.edits,memos:meeting.memos,removals:meeting.removals,keepRemoved},'problem-solving');
  for(const node of model.nodes){
    const candidate=meeting.candidates.find(c=>node.id===`purpose:${c.id}`||node.id.startsWith(`purpose:${c.id}:`)||node.id.startsWith(`gap:purpose:${c.id}:`));
    if(candidate){node.candidateId=candidate.id;if(node.kind!=='memo')node.decision=meeting.decisions[node.id]||meeting.decisions[`purpose:${candidate.id}`]||null;}
  }
  return model;
}
// Proposals get short names people can call out in a meeting ("A안", "B안") instead of their raw text.
const proposalLabel=(meeting,c,name,t)=>{const i=meeting.candidates.indexOf(c);return t('{name}님의 {letter}안',{name:name(c.uid),letter:i<26?String.fromCharCode(65+i):String(i+1)})+(new Set(meeting.candidates.map(c=>c.agenda?.id)).size>1?' · '+t(c.agenda?.title||'제안'):'');};
// Actual content grouped by what each decision did to it; used by the wrap-up preview and the version history.
export function outcomeGroups(meeting,{name,t,esc,icon,outcomes}){
  const full=meetingGraph(meeting),root=n=>meeting.decisions[`purpose:${n.candidateId}`];
  // A dropped proposal is not drawn at all, so all of its nodes are dropped regardless of their own decisions.
  const status=n=>root(n)?.status==='rejected'?'rejected':n.decision?.status||'deferred',items=full.nodes.filter(n=>n.candidateId&&!n.temporary&&n.kind!=='memo'&&n.content);
  const groups=outcomes.map(([id,title,hint])=>{const list=items.filter(n=>status(n)===id);return list.length?`<section class="wrap-group wrap-${id}"><h4>${decisionMark(id,t,icon)} ${t(title)} <small>${list.length}</small></h4>${hint?`<p>${t(hint)}</p>`:''}<ul>${list.map(n=>{const reason=meeting.decisions[n.id]?.reason||root(n)?.reason;return `<li><span class="wrap-owner">${esc(proposalLabel(meeting,meeting.candidates.find(c=>c.id===n.candidateId),name,t))} · ${t(n.label||'제안')}</span><strong>${esc(n.content)}</strong>${reason?`<p class="wrap-reason">${esc(reason)}</p>`:''}</li>`;}).join('')}</ul></section>`:'';}).join('');
  const memos=full.nodes.filter(n=>n.kind==='memo'&&n.content.trim());
  return groups+(memos.length?`<section class="wrap-group wrap-memo"><h4>${t('남긴 메모')} <small>${memos.length}</small></h4><p>${t('맵에 메모로 남아요. 판단 대상은 아니에요.')}</p><ul>${memos.map(n=>`<li><span class="wrap-owner">${esc(name(n.uid))}</span><strong>${esc(n.content)}</strong></li>`).join('')}</ul></section>`:'');
}
// The meeting shows one proposal at a time: the one chosen in the tabs, or the one the selected node belongs to.
export function meetingFocus(meeting,selected,canAddMemo=false){
  const model=meetingGraph(meeting);
  const candidate=meeting.candidates.find(c=>model.nodes.find(n=>n.id===selected)?.candidateId===c.id||selected===`purpose:${c.id}`||selected?.startsWith(`purpose:${c.id}:`)||selected?.startsWith(`gap:purpose:${c.id}:`))||meeting.candidates[0];
  const nodes=model.nodes.filter(n=>n.candidateId===candidate?.id),ids=new Set(nodes.map(n=>n.id));
  const edges=model.edges.filter(e=>ids.has(e.from)&&ids.has(e.to));
  if(canAddMemo&&ids.has(selected)){nodes.push({id:'memo-add',kind:'memo-add',parentId:selected});edges.push({from:selected,to:'memo-add',relation:'memo_add',memo:true});}
  return {candidate,model:{nodes,edges}};
}
export function renderMeeting({meeting,members,uid,owner,selected,drafts,confirming,removing=null,editing,t,esc,icon}){
  const name=id=>members.find(m=>m.uid===id)?.name||t('팀원'),full=meetingGraph(meeting);
  const proposalName=c=>proposalLabel(meeting,c,name,t);
  const mark=status=>decisionMark(status,t,icon);
  const results=meeting.candidates.map(c=>({candidate:c,decision:meeting.decisions[`purpose:${c.id}`]||{status:'deferred',reason:''}}));
  const recordedNotes=Object.entries(meeting.notes||{}).flatMap(([author,notes])=>Object.entries(notes).filter(([,note])=>note.text).map(([nodeId,note])=>({author,nodeId,...note})));
  if(meeting.phase==='completed')return `<section class="meeting-completed"><h3>${t('회의를 마쳤어요.')}</h3><p>${t('채택한 내용과 보류한 내용, 판단 이유를 팀의 맵에 남겼어요.')}</p><ul>${results.map(({candidate:c,decision:d})=>`<li><span class="meeting-status ${d.status}">${t(statuses[d.status])}</span><strong>${esc(proposalName(c))}</strong>${d.reason?`<p>${esc(d.reason)}</p>`:''}</li>`).join('')}</ul>${recordedNotes.length?`<section class="meeting-record"><h4>${t('남긴 의견')}</h4>${recordedNotes.map(note=>`<article><strong>${esc(name(note.author))} · ${esc(full.nodes.find(n=>n.id===note.nodeId)?.label||t('제안'))}</strong><p>${esc(full.nodes.find(n=>n.id===note.nodeId)?.content||'')}</p><p>${esc(note.text)}</p></article>`).join('')}</section>`:''}<div class="meeting-actions"><button class="primary" data-workspace-action="project-tab" data-tab="ideas">${t('아이디어 맵 보기')} ${icon('next')}</button><button data-workspace-action="meeting-prepare">${t('다음 안건 고르기')}</button></div></section>`;
  // Wrap-up is its own step: it previews, by outcome, the actual content each decision sends where, then finishes.
  if(confirming&&owner){
    const outcomes=[['accepted','맵에 남는 것','팀이 채택한 내용으로 아이디어 맵에 남아요.'],['deferred','다음에 다시 볼 것','맵에 주황 테두리로 남고, 다음 안건을 고를 때 카드로 다시 나와요. 판단하지 않은 것도 여기로 가요.'],['rejected','빼는 것','다음 안건 후보에서 빠지고 맵에는 흐리게 남아요. 안 전체를 제외하면 맵에 그리지 않아요.']];
    const groups=outcomeGroups(meeting,{name,t,esc,icon,outcomes});
    return `<form class="meeting-wrap-step" data-workspace-form="meeting-finish" data-meeting-id="${esc(meeting.id)}" data-revision="${meeting.revision}"><header><h3>${t('회의 마무리')}</h3><p>${t('판단한 내용이 아래처럼 정리돼요. 확인한 뒤 마치면 다음 안건을 고르는 단계로 넘어가요.')}</p></header>${groups||`<p class="muted">${t('정리할 내용이 없어요.')}</p>`}<p class="workspace-status" data-workspace-status role="status" hidden></p><footer class="meeting-actions"><button type="button" data-workspace-action="meeting-wrap-cancel">← ${t('회의로 돌아가기')}</button><button type="submit" class="primary">${t('마치고 다음 안건 고르기')} ${icon('next')}</button></footer></form>`;
  }
  const {candidate,model}=meetingFocus(meeting,selected,owner),node=model.nodes.find(n=>n.id===selected)||null;
  // Without a selected node the panel reviews the whole proposal (stored under its root id).
  const target=node?.id||(candidate&&`purpose:${candidate.id}`),rootDecision=candidate&&meeting.decisions[`purpose:${candidate.id}`],decision=meeting.decisions[target];
  const draft=drafts[`${meeting.id}:${target}`]||{};
  const cards=model.nodes.map(n=>{
    if(n.kind==='memo-add')return `<button class="cloud-map-node memo-add new-project-row" data-cloud-node="memo-add" data-workspace-action="meeting-memo-add" data-id="${esc(n.parentId)}">${icon('plus')}<strong>${t('메모 추가')}</strong></button>`;
    const edit=editing===n.id&&owner,tag=edit?'div':'button';
    return `<${tag} class="cloud-map-node ${n.kind}${n.span?' role-'+n.span.label:n.role?' role-'+n.role:''}${n.decision?' meeting-'+n.decision.status:''}" data-cloud-node="${esc(n.id)}" ${edit?'':`data-workspace-action="meeting-node" data-id="${esc(n.id)}"`} aria-pressed="${n.id===node?.id}"><span>${n.kind==='memo'||n.type==='memo'?'':icon(n.temporary?'info':n.span?'observation':'solution')} ${t(n.label||'제안')}${n.temporary||n.kind==='memo'?'':mark(n.decision?.status)}</span>${edit?`<textarea class="meeting-inline-editor" data-meeting-editor="${esc(n.id)}" rows="1"${n.temporary?` placeholder="${esc(t(n.question||'내용을 적어 주세요.'))}"`:''} aria-label="${t(n.kind==='memo'?'메모 내용':'노드 내용')}" maxlength="${n.kind==='memo'?2000:4000}">${esc(drafts[`${meeting.id}:${n.id}`]?.text??n.content)}</textarea>`:n.temporary?'':`<strong data-meeting-text${owner?' class="is-editable"':''}>${esc(n.content|| (n.kind==='memo'?t('메모를 적어 주세요.'):''))}</strong>`}${n.uid?`<small>${esc(name(n.uid))}</small>`:''}</${tag}>`;
  }).join('');
  const toggle=`<fieldset class="decision-toggle"><legend>${t(node?'이 노드에 대한 판단':'이 안 전체에 대한 판단')}</legend><div data-decision-index="${Object.keys(statuses).indexOf(draft.status??decision?.status)}"><span class="decision-pill" aria-hidden="true"></span>${Object.entries(statuses).map(([status,label])=>`<label class="decision-${status}"><input type="radio" name="status" value="${status}" ${(draft.status??decision?.status)===status?'checked':''}><span>${t(label)}</span></label>`).join('')}</div></fieldset><label>${t('왜 그렇게 판단했나요?')} <span>${t('적지 않아도 돼요')}</span><textarea name="reason" maxlength="2000" placeholder="${t('판단을 고른 뒤 적으면 자동으로 저장돼요.')}">${esc(draft.reason??decision?.reason??'')}</textarea></label>`;
  // Results only: the owner records decisions while the team talks face to face; there is no separate comment thread or save button.
  const review=owner?`<form data-workspace-form="meeting-review" data-meeting-id="${esc(meeting.id)}" data-node-id="${esc(target)}" data-revision="${meeting.revision}">${toggle}<p class="workspace-status" data-workspace-status role="status" hidden></p></form>`:'';
  // Meeting actions belong to the side panel the facilitator is already working in.
  const actions=`<footer class="meeting-actions meeting-panel-actions"><button data-workspace-action="meeting-prepare">${t('내 준비 고치기')}</button>${owner?`<button class="primary" data-workspace-action="meeting-wrap">${t('회의 마무리')}</button>`:''}</footer>`;
  // The facilitator can remove a node or memo; it asks once and the removal stays in the meeting record.
  const removal=owner&&node&&!node.temporary?(removing===node.id?`<div class="meeting-remove-confirm" role="group"><p>${t('지우면 맵에서 빠지고, 이 회의 기록에는 남아요.')}</p><div><button data-workspace-action="meeting-remove-cancel">${t('취소')}</button><button class="danger" data-workspace-action="meeting-remove-confirm" data-id="${esc(node.id)}">${t('지우기')}</button></div></div>`:`<button class="meeting-remove" data-workspace-action="meeting-remove" data-id="${esc(node.id)}">${icon('close')} ${t(node.kind==='memo'?'메모 지우기':'노드 지우기')}</button>`):'';
  const panel=candidate?`<aside class="meeting-inspector"><h3>${node?t(node.label||'제안'):esc(proposalName(candidate))}</h3>${node?`<p class="meeting-node-owner">${esc(proposalName(candidate))}</p>`:`<p class="meeting-node-owner">${t('노드를 고르면 그 노드만 따로 판단할 수 있어요.')}</p>`}${node?.kind==='memo'?`<p>${t('나중에 이야기할 내용을 적어 두세요.')}</p>`:node?.temporary?`<p>${t('아직 비어 있는 칸이에요.')}</p>${owner?`<button class="primary" data-workspace-action="meeting-fill" data-id="${esc(node.id)}">${icon('edit')} ${t('이 칸 채우기')}</button>`:''}`:`${node&&!decision&&rootDecision?`<p class="workspace-info">${t('제안 전체의 판단을 따릅니다. 이 노드만 다르게 기록할 수도 있어요.')}</p>`:''}${review}`}${removal}${actions}</aside>`:'';
  const tabs=`<nav class="proposal-list meeting-tabs" role="tablist" aria-label="${t('회의에서 검토할 안')}">${meeting.candidates.map(c=>`<button class="proposal-tab" role="tab" aria-selected="${candidate?.id===c.id}" data-workspace-action="meeting-node" data-id="purpose:${esc(c.id)}"><span>${esc(proposalName(c))}</span>${mark(meeting.decisions[`purpose:${c.id}`]?.status)}</button>`).join('')}</nav>`;
  return `<section class="meeting-workspace"><header class="meeting-heading"><div><h3>${t('함께 검토하기')}</h3><p>${esc(meeting.question)}</p></div><button data-workspace-action="refresh">${t('새로고침')}</button></header>${candidate?.agenda?`<div class="agenda-context"><h4>${t('관련 판단')}</h4><p>${esc(candidate.agenda.source)}</p></div>`:''}<p class="workspace-info">${t('팀원의 변경은 새로고침으로 확인해 주세요. 각자 원문은 회의 시작 때의 내용으로 보존돼요.')}</p>${tabs}<div class="cloud-map-layout meeting-board"><section class="cloud-map-frame">${mapControls(t,icon)}<div class="cloud-map" data-meeting-map tabindex="0" aria-label="${t('회의에서 비교할 노드')}"><div class="cloud-map-surface" data-cloud-surface><div class="cloud-map-stage" data-cloud-stage><svg aria-hidden="true"><defs><marker id="cloud-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker></defs><g></g></svg>${cards}</div></div></div></section>${panel}</div>${candidate?'':actions}</section>`;
}
