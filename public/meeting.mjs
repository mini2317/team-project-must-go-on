import {nodeText,nodeDescription,renderNodeAssets,renderNodeContent} from './preparation-form.mjs';
import {openingGraph,mapControls,nodeIcon} from './workspace-graph.mjs';
import {memoParents} from '../functions/preparation-graph.mjs';
import {isSolutionTopology} from '../functions/project-types.mjs';

// 해결법 구체화 is shared work on one solution: every member's additions are shown together around that solution and judged as one proposal per solution.
const elaborating=c=>isSolutionTopology(c?.preparation?.topology);

const statuses={accepted:'채택',deferred:'보류',rejected:'제외'};
const MARK_ICONS={accepted:'check',deferred:'minus',rejected:'close'};
export const decisionMark=(status,t,icon)=>status?`<i class="decision-mark decision-${status}" title="${t(statuses[status])}" aria-hidden="true">${icon(MARK_ICONS[status])}</i><span class="sr-only">${t(statuses[status])}</span>`:`<i class="decision-mark is-none" aria-hidden="true"></i><span class="sr-only">${t('아직 판단하지 않음')}</span>`;
export function meetingGraph(meeting,{keepRemoved=false}={}){
  const model=openingGraph({schema:'purpose-v1',legacyTopology:!meeting.topology,question:meeting.question,requirements:meeting.requirements,mappings:meeting.candidates.map(c=>meeting.links?.[c.id]?{...c,links:meeting.links[c.id]}:c),answers:[],decisions:meeting.decisions,edits:meeting.edits,memos:{...meeting.contextMemos,...meeting.memos},removals:meeting.removals,keepRemoved,...(meeting.map?{map:meeting.map}:{})},'problem-solving');
  for(const node of model.nodes){
    const candidate=meeting.candidates.find(c=>node.id===`purpose:${c.id}`||node.id.startsWith(`purpose:${c.id}:`)||node.id.startsWith(`gap:purpose:${c.id}:`));
    if(candidate){node.candidateId=candidate.id;if(node.kind!=='memo')node.decision=meeting.decisions[node.id]||(elaborating(candidate)?null:meeting.decisions[`purpose:${candidate.id}`])||null;}
  }
  return model;
}
// Proposals get short names people can call out in a meeting ("A안", "B안") instead of their raw text.
const proposalLabel=(meeting,c,name,t)=>{const i=meeting.candidates.indexOf(c);return (c.shared?t('함께 준비한 내용'):t('{name}님의 {letter}안',{name:name(c.uid),letter:i<26?String.fromCharCode(65+i):String(i+1)}))+(new Set(meeting.candidates.map(c=>c.agenda?.id)).size>1?' / '+t(c.agenda?.title||'제안'):'');};
// The meeting shows one proposal at a time: the one chosen in the tabs, or the one the selected node belongs to.
export function meetingFocus(meeting,selected,canAddMemo=false){
  const model=meetingGraph(meeting);
  const candidate=meeting.candidates.find(c=>model.nodes.find(n=>n.id===selected)?.candidateId===c.id||selected===`purpose:${c.id}`||selected?.startsWith(`purpose:${c.id}:`)||selected?.startsWith(`gap:purpose:${c.id}:`))||meeting.candidates.find(c=>elaborating(c)&&c.agenda?.targetId===selected)||meeting.candidates[0];
  // In elaboration, everyone's answers on the same solution form one view, with that solution drawn as read-only context.
  const group=elaborating(candidate)?meeting.candidates.filter(c=>elaborating(c)&&c.agenda?.targetId===candidate.agenda?.targetId):[candidate];
  const nodes=model.nodes.filter(n=>group.some(c=>c.id===n.candidateId));
  if(elaborating(candidate)&&candidate.agenda?.targetId&&!nodes.some(n=>n.id===candidate.agenda.targetId))nodes.unshift({id:candidate.agenda.targetId,kind:'element',role:'solution',label:'해결법',content:candidate.agenda.source||'',context:true});
  const ids=new Set(nodes.map(n=>n.id));
  const edges=model.edges.filter(e=>ids.has(e.from)&&ids.has(e.to));
  if(canAddMemo&&ids.has(selected)){nodes.push({id:'memo-add',kind:'memo-add',parentId:selected});edges.push({from:selected,to:'memo-add',relation:'memo_add',memo:true});}
  return {candidate,group,model:{nodes,edges}};
}
export function renderMeeting({meeting,members,uid,owner,selected,drafts,confirming,editing,memoLinking=null,memoPickNotice='',map='',memoActions='',gapAction='',linkActions='',t,esc,icon}){
  const name=id=>members.find(m=>m.uid===id)?.name||t('팀원'),full=meetingGraph(meeting);
  const proposalName=c=>proposalLabel(meeting,c,name,t);
  const mark=status=>decisionMark(status,t,icon);
  const results=meeting.candidates.map(c=>({candidate:c,decision:meeting.decisions[`purpose:${c.id}`]||{status:'deferred',reason:''}}));
  const recordedNotes=Object.entries(meeting.notes||{}).flatMap(([author,notes])=>Object.entries(notes).filter(([,note])=>note.text).map(([nodeId,note])=>({author,nodeId,...note})));
  if(meeting.phase==='completed')return `<section class="meeting-completed"><h3>${t('회의를 마쳤어요.')}</h3><p>${t('채택한 안을 아이디어 맵에 반영했어요.')}</p><ul>${results.map(({candidate:c,decision:d})=>`<li><span class="meeting-status ${d.status}">${t(statuses[d.status])}</span><strong>${esc(proposalName(c))}</strong>${d.reason?`<p>${esc(d.reason)}</p>`:''}</li>`).join('')}</ul>${recordedNotes.length?`<section class="meeting-record"><h4>${t('남긴 의견')}</h4>${recordedNotes.map(note=>`<article><strong>${esc(name(note.author))} / ${esc(full.nodes.find(n=>n.id===note.nodeId)?.label||t('제안'))}</strong><p>${esc(full.nodes.find(n=>n.id===note.nodeId)?.content||'')}</p><p>${esc(note.text)}</p></article>`).join('')}</section>`:''}<div class="meeting-actions"><button class="primary" data-workspace-action="project-tab" data-tab="ideas">${t('아이디어 맵 보기')} ${icon('next')}</button><button data-workspace-action="meeting-prepare">${t('다음 안건 고르기')}</button></div></section>`;
  // Reuse the idea map itself: decisions already affect it; finishing only closes the meeting and records it.
  if(confirming&&owner)return `<section class="meeting-wrap-step"><header><h3>${t('회의 마무리')}</h3><p>${t('회의를 마치면 아래 내용이 아이디어 맵에 반영돼요.')}</p></header>${map}<form data-workspace-form="meeting-finish" data-meeting-id="${esc(meeting.id)}" data-revision="${meeting.revision}"><p class="workspace-status" data-workspace-status role="status" hidden></p><footer class="meeting-actions"><button type="button" data-workspace-action="meeting-wrap-cancel">← ${t('회의로 돌아가기')}</button><button type="submit" class="primary">${t('마치고 다음 안건 고르기')} ${icon('next')}</button></footer></form></section>`;
  const {candidate,group,model}=meetingFocus(meeting,selected,owner&&!memoLinking),found=model.nodes.find(n=>n.id===selected)||null,shared=elaborating(candidate),context=found?.context?found:null,node=context?null:found;
  // Selecting a node changes the details, while judgment always belongs to its whole proposal.
  const target=candidate&&`purpose:${group[0].id}`,decision=meeting.decisions[target];
  const draft=drafts[`${meeting.id}:${target}`]||{};
  const memoTargets=memoLinking?new Set(memoParents(full,memoLinking).map(n=>n.id)):null;
  const cards=model.nodes.map(n=>{
    if(n.kind==='memo-add')return `<button class="cloud-map-node memo-add new-project-row" data-cloud-node="memo-add" data-workspace-action="meeting-memo-add" data-id="${esc(n.parentId)}">${icon('plus')}<strong>${t('메모 추가')}</strong></button>`;
    const edit=editing===n.id&&owner,tag=edit?'div':'button',pick=memoLinking?n.id===memoLinking?' add-source':memoTargets.has(n.id)?' add-target':' add-dimmed':'';
    return `<${tag} class="cloud-map-node ${n.kind}${pick}${n.span?' role-'+n.span.label:n.role?' role-'+n.role:''}${n.decision?' meeting-'+n.decision.status:''}${n.context?' is-context':''}" data-cloud-node="${esc(n.id)}" ${edit?'':`data-workspace-action="${memoLinking?'memo-link-target':'meeting-node'}" data-id="${esc(n.id)}"`} aria-pressed="${n.id===found?.id}"><span>${n.kind==='memo'?'':icon(nodeIcon(n))} ${t(n.label||'제안')}${n.temporary||n.kind==='memo'||n.context?'':mark(n.decision?.status)}</span>${edit?`<textarea class="meeting-inline-editor" data-meeting-editor="${esc(n.id)}" rows="1"${n.temporary?` placeholder="${esc(t(n.question||'내용을 적어 주세요.'))}"`:''} aria-label="${t(n.kind==='memo'?'메모 내용':'노드 내용')}" maxlength="${n.kind==='memo'?2000:4000}">${esc(drafts[`${meeting.id}:${n.id}`]?.text??nodeDescription(n))}</textarea>`:n.temporary?'':`${n.context?`<strong>${esc(n.content)}</strong>`:`<strong data-meeting-text${owner?' class="is-editable"':''}>${esc(nodeDescription(n)|| (n.kind==='memo'?t('메모를 적어 주세요.'):''))}</strong>`}${renderNodeAssets(n,{t,esc,icon})}`}</${tag}>`;
  }).join('');
  const toggle=`<fieldset class="decision-toggle proposal-decision"><legend>${t('이 안 전체에 대한 판단')}</legend><div data-decision-index="${['accepted','rejected'].indexOf(draft.status??decision?.status)}"><span class="decision-pill" aria-hidden="true"></span>${Object.entries(statuses).filter(([status])=>status!=='deferred').map(([status,label])=>`<label class="decision-${status}"><input type="radio" name="status" value="${status}" ${(draft.status??decision?.status)===status?'checked':''}><span>${t(label)}</span></label>`).join('')}</div></fieldset><label>${t('왜 그렇게 판단했나요?')} <span>${t('적지 않아도 돼요')}</span><textarea name="reason" maxlength="2000" placeholder="${t('판단을 고른 뒤 적으면 자동으로 저장돼요.')}">${esc(draft.reason??decision?.reason??'')}</textarea></label>`;
  // Results only: the owner records decisions while the team talks face to face; there is no separate comment thread or save button.
  const review=owner?`<form data-workspace-form="meeting-review" data-meeting-id="${esc(meeting.id)}" data-node-id="${esc(target)}" data-revision="${meeting.revision}">${toggle}<p class="workspace-status" data-workspace-status role="status" hidden></p></form>`:'';
  // Meeting actions belong to the side panel the facilitator is already working in.
  const undecided=meeting.candidates.some(c=>!['accepted','rejected'].includes(meeting.decisions[`purpose:${c.id}`]?.status));
  const actions=`<footer class="meeting-actions meeting-panel-actions">${owner?`${undecided?`<p class="workspace-info">${t('각 안의 채택 또는 제외를 먼저 정해 주세요.')}</p>`:''}<button class="primary" data-workspace-action="meeting-wrap" ${undecided?'disabled':''}>${t('회의 마무리')}</button>`:''}</footer>`;
  const content=node&&!node.temporary?renderNodeContent(node,{t,esc,icon,editable:owner&&!!node.material}):'';
  const author=n=>{const c=meeting.candidates.find(c=>c.id===n?.candidateId);return c?(c.shared?t('팀이 함께 작성'):shared?t('{name}님이 적음',{name:name(c.uid)}):proposalName(c)):'';};
  // Elaboration: the solution itself is context only, and with nothing selected the panel says how the review goes.
  const elaboration=shared&&!node?`<aside class="meeting-inspector node-inspector"><header><div><h3>${t('해결법 구체화')}</h3></div></header><section class="inspector-section"><h4>${t('구체화하는 해결법')}</h4><p class="history-content">${esc(candidate.agenda?.source||'')}</p></section><section class="inspector-section"><h4>${t('판단')}</h4>${review}</section>${actions}</aside>`:'';
  const panel=elaboration||(candidate?`<aside class="meeting-inspector node-inspector"><header><div><h3>${node?t(node.label||'제안'):esc(proposalName(candidate))}</h3>${node?`<p class="meeting-node-owner">${esc(author(node))}</p>`:''}</div></header>${node?.temporary?`<section class="inspector-section inspector-gap"><p>${t('아직 비어 있는 칸이에요.')}</p>${owner&&!node.deleted?`<button class="primary" data-workspace-action="meeting-fill" data-id="${esc(node.id)}">${icon('edit')} ${t('이 칸 채우기')}</button>`:''}${gapAction}</section>`:`${node?.kind==='memo'?`<section class="inspector-section"><h4>${t('편집')}</h4>${memoActions}</section>`:`${review?`<section class="inspector-section"><h4>${t('판단')}</h4>${review}</section>`:''}${content?`<section class="inspector-section"><h4>${t('관련 자료')}</h4>${content}</section>`:''}${linkActions}`}`}${actions}</aside>`:'');
  const short=v=>{v=String(v||'').replace(/\s+/g,' ').trim();return v.length>24?v.slice(0,24)+'…':v;};
  const tabItems=meeting.candidates.filter((c,i,all)=>!elaborating(c)||all.findIndex(x=>elaborating(x)&&x.agenda?.targetId===c.agenda?.targetId)===i);
  const tabs=`<nav class="proposal-list meeting-tabs" role="tablist" aria-label="${t('회의에서 검토할 안')}">${tabItems.map(c=>elaborating(c)?`<button class="proposal-tab" role="tab" aria-selected="${elaborating(candidate)&&candidate.agenda?.targetId===c.agenda?.targetId}" data-workspace-action="meeting-node" data-id="${esc(c.agenda?.targetId||'purpose:'+c.id)}"><span>${esc(t('해결법: {text}',{text:short(c.agenda?.source)}))}</span>${mark(meeting.decisions[`purpose:${c.id}`]?.status)}</button>`:`<button class="proposal-tab" role="tab" aria-selected="${candidate?.id===c.id}" data-workspace-action="meeting-node" data-id="purpose:${esc(c.id)}"><span>${esc(proposalName(c))}</span>${mark(meeting.decisions[`purpose:${c.id}`]?.status)}</button>`).join('')}</nav>`;
  return `<section class="meeting-workspace"><header class="meeting-heading"><div><h3>${t('함께 검토하기')}</h3><p>${esc(meeting.candidates.length&&meeting.candidates.every(elaborating)?t('해결법 구체화'):meeting.question)}</p></div><button data-workspace-action="refresh">${t('새로고침')}</button></header>${candidate?.agenda&&!elaborating(candidate)?`<div class="agenda-context"><h4>${t('관련 판단')}</h4><p>${esc(candidate.agenda.source)}</p></div>`:''}${tabs}<div class="cloud-map-layout meeting-board"><section class="cloud-map-frame">${memoPickNotice}${mapControls(t,icon)}<div class="cloud-map" data-meeting-map tabindex="0" aria-label="${t('회의에서 비교할 노드')}"><div class="cloud-map-surface" data-cloud-surface><div class="cloud-map-stage" data-cloud-stage><svg aria-hidden="true"><defs><marker id="cloud-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker></defs><g></g></svg>${cards}</div></div></div></section>${panel}</div>${candidate?'':actions}</section>`;
}
