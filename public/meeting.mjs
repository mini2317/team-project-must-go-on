import {nodeProse,nodeTitle} from './node-preview.mjs';
import {nodeDescription,renderNodeAssets} from './preparation-form.mjs';
import {openingGraph,mapControls,nodeIcon} from './workspace-graph.mjs';
import {memoParents,cardTargets,nodeRole} from '../functions/preparation-graph.mjs';
import {isSolutionTopology} from '../functions/project-types.mjs';

// 해결법 구체화 is shared work on one solution: every member's additions are shown together around that solution and judged as one proposal per solution.
const elaborating=c=>isSolutionTopology(c?.preparation?.topology);

const statuses={accepted:'채택',deferred:'보류',rejected:'제외',alternative:'대안',merged:'합침'};
const MARK_ICONS={accepted:'check',deferred:'history',rejected:'close',alternative:'branch',merged:'merge'};
export const decisionMark=(status,t,icon)=>status==='deferred'?'':status?`<i class="decision-mark decision-${status}" title="${t(statuses[status])}" aria-hidden="true">${icon(MARK_ICONS[status])}</i><span class="sr-only">${t(statuses[status])}</span>`:`<i class="decision-mark is-none" aria-hidden="true"></i><span class="sr-only">${t('아직 판단하지 않음')}</span>`;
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
// The meeting shows one proposal at a time: the one chosen in the proposal list, or the one the selected node belongs to.
// The board is the whole idea map: the proposal under discussion sits on it, the rest stays visible as read-only context.
// `proposal` keeps the proposal in view while a map node is being read.
export function meetingFocus(meeting,selected,canAddMemo=false,{board=null,proposal=null}={}){
  const model=meetingGraph(meeting),onBoard=id=>board?.nodes.some(n=>n.id===id)&&!model.nodes.some(n=>n.id===id)&&!meeting.candidates.some(c=>c.agenda?.targetId===id&&elaborating(c));
  selected=onBoard(selected)||!selected?proposal:selected;
  const candidate=meeting.candidates.find(c=>model.nodes.find(n=>n.id===selected)?.candidateId===c.id||selected===`purpose:${c.id}`||selected?.startsWith(`purpose:${c.id}:`)||selected?.startsWith(`gap:purpose:${c.id}:`))||meeting.candidates.find(c=>elaborating(c)&&c.agenda?.targetId===selected)||meeting.candidates[0];
  // In elaboration, everyone's answers on the same solution form one view, with that solution drawn as read-only context.
  const group=elaborating(candidate)?meeting.candidates.filter(c=>elaborating(c)&&c.agenda?.targetId===candidate.agenda?.targetId):candidate?[candidate]:[];
  const nodes=model.nodes.filter(n=>group.some(c=>c.id===n.candidateId));
  if(elaborating(candidate)&&candidate.agenda?.targetId&&!nodes.some(n=>n.id===candidate.agenda.targetId))nodes.unshift({id:candidate.agenda.targetId,kind:'element',role:'solution',label:'해결법',content:candidate.agenda.source||'',context:true});
  const own=nodes.filter(n=>!n.context&&n.kind!=='memo'),target=candidate?.agenda?.targetId;
  for(const n of board?.nodes||[])if(!model.nodes.some(m=>m.id===n.id)&&!['memo-add','question','future-discussion'].includes(n.kind)&&!n.removed&&!n.rejectedPreview){const at=nodes.findIndex(m=>m.id===n.id);if(at<0)nodes.push({...n,context:true,board:true,agenda:n.id===target});else nodes[at]={...nodes[at],board:true,agenda:n.id===target};}
  const ids=new Set(nodes.map(n=>n.id));
  const edges=model.edges.filter(e=>ids.has(e.from)&&ids.has(e.to));
  for(const e of board?.edges||[])if(ids.has(e.from)&&ids.has(e.to)&&!edges.some(x=>x.from===e.from&&x.to===e.to))edges.push({...e,context:true});
  // A proposal that revisits a map node hangs from it, so the board shows what it would change.
  if(board&&own[0]&&ids.has(target)&&!own.some(n=>edges.some(e=>[e.from,e.to].includes(target)&&[e.from,e.to].includes(n.id))))edges.push({from:target,to:own[0].id,relation:'revisits',temporary:true});
  if(canAddMemo&&ids.has(selected)&&!onBoard(selected)){nodes.push({id:'memo-add',kind:'memo-add',parentId:selected});edges.push({from:selected,to:'memo-add',relation:'memo_add',memo:true});}
  return {candidate,group,model:{nodes,edges}};
}
export function proposalDecision(meeting,c){if(meeting.cardDecisions&&elaborating(c)){const targets=cardTargets(c);return {status:targets.every(n=>meeting.decisions[n.id])?(targets.some(n=>meeting.decisions[n.id].status==='accepted')?'accepted':'rejected'):null,reason:''};}return meeting.decisions['purpose:'+c.id]||{};}
export function renderMeeting({meeting,members,uid,owner,selected,board=null,proposal=null,drafts,confirming,wrapStep=0,lobby=false,decided=[],focus='',editing,memoLinking=null,memoPickNotice='',map='',memoActions='',gapAction='',aiList='',t,esc,icon}){
  const name=id=>members.find(m=>m.uid===id)?.name||t('팀원'),full=meetingGraph(meeting);
  const proposalName=c=>proposalLabel(meeting,c,name,t);
  const mark=status=>decisionMark(status,t,icon);
  const results=meeting.candidates.map(c=>({candidate:c,decision:proposalDecision(meeting,c)}));
  const recordedNotes=Object.entries(meeting.notes||{}).flatMap(([author,notes])=>Object.entries(notes).filter(([,note])=>note.text).map(([nodeId,note])=>({author,nodeId,...note})));
  // The decisions this meeting adopted are what teammates' AI reads next (MCP get_context, D275).
  const accepted=Object.values(meeting.decisions||{}).filter(d=>d?.status==='accepted').length;
  if(meeting.phase==='completed')return `<section class="meeting-completed"><h3>${t('회의를 마쳤어요.')}</h3><p>${t('채택한 안을 아이디어 맵에 반영했어요.')}${accepted?` ${t('팀원 AI는 다음 작업부터 이 결정을 따라요.')}`:''}</p><ul>${results.map(({candidate:c,decision:d})=>`<li><span class="meeting-status ${d.status}">${t(statuses[d.status])}</span><strong>${esc(proposalName(c))}</strong>${d.reason?`<p>${esc(d.reason)}</p>`:''}</li>`).join('')}</ul>${recordedNotes.length?`<section class="meeting-record"><h4>${t('남긴 의견')}</h4>${recordedNotes.map(note=>`<article><strong>${esc(name(note.author))} / ${esc(full.nodes.find(n=>n.id===note.nodeId)?.label||t('제안'))}</strong><p>${esc(full.nodes.find(n=>n.id===note.nodeId)?.content||'')}</p><p>${esc(note.text)}</p></article>`).join('')}</section>`:''}<div class="meeting-actions"><button class="primary" data-workspace-action="project-tab" data-tab="ideas">${t('아이디어 맵 보기')} ${icon('next')}</button><button data-workspace-action="meeting-prepare">${t('다음 안건 고르기')}</button></div></section>`;
  // The wrap-up previews the public map; finishing publishes it.
  // The wrap-up in three steps (2026-11-12): take in the meeting record, choose what to talk about again, then see the map
  // this meeting leaves and finish. The record's picks carry across the steps.
  // The lobby flow's wrap-up (2026-11-20, user: "사용자가 뭘 어떻게 하고 뭐가 어떻게 되는지 하나도 모를 거 같거든"): 정하기 already
  // put each decision on the map, so finishing only shows them. Reading a pasted record stays as an optional extra.
  if(confirming&&owner&&lobby){
    const list=decided.length?`<ul class="wrap-decided">${decided.map(d=>`<li><small>${esc(d.label)}</small><p>${esc(d.content)}</p></li>`).join('')}</ul>`:`<p class="wrap-step-note">${t('이번 회의에서 정한 것이 없어요. 회의 문서만 기록에 남아요.')}</p>`;
    return `<section class="meeting-wrap-step lobby-wrap"><header><h3>${t('회의 마무리')}</h3></header>
      ${decided.length?`<p class="wrap-step-note">${t('이번 회의에서 정한 것 {n}개는 이미 아이디어 맵에 있어요. 마치면 회의 문서가 기록에 남고, 팀원 AI는 다음 작업부터 이 결정을 따라요.',{n:decided.length})}</p>`:''}${list}
      <section class="wrap-more"><h4>${t('따로 적은 회의 내용 (선택)')}</h4><p class="wrap-step-note">${t('카톡, 노션, 메모장에 따로 적은 내용이 있으면 붙여 넣으세요. 그 안에서 정한 것을 찾아 맵에 더할 수 있어요. 없으면 바로 마치면 돼요.')}</p><div class="nodify-host" data-nodify-host data-nodify-stage="record"></div></section>
      <form data-workspace-form="meeting-finish" data-meeting-id="${esc(meeting.id)}" data-revision="${meeting.revision}"><p class="workspace-status" data-workspace-status role="status" hidden></p><footer class="meeting-actions"><button type="button" data-workspace-action="meeting-wrap-cancel">← ${t('회의로 돌아가기')}</button><button type="submit" class="primary">${t('회의 마치기')} ${icon('next')}</button></footer></form></section>`;
  }
  if(confirming&&owner){
    const steps=['회의 기록 받기','다시 이야기할 것','맵에 반영'],step=Math.min(Math.max(wrapStep,0),2);
    const nav=`<ol class="wrap-steps">${steps.map((label,i)=>`<li ${i===step?'aria-current="step"':''} class="${i<step?'is-past':''}"><span>${i+1}</span>${t(label)}</li>`).join('')}</ol>`;
    const back=step?`<button type="button" data-workspace-action="meeting-wrap-step" data-id="${step-1}">← ${t('이전')}</button>`:`<button type="button" data-workspace-action="meeting-wrap-cancel">← ${t('회의로 돌아가기')}</button>`;
    const body=step===0?`<p class="wrap-step-note">${t('회의 문서나 회의록을 넣으면 정한 것과 남은 것을 찾아요. 넣지 않고 넘어가도 돼요.')}</p><div class="nodify-host" data-nodify-host data-nodify-stage="record"></div>`
      :step===1?`<p class="wrap-step-note">${t('반대나 질문이 남은 채 끝난 내용이에요.')}</p><div class="nodify-host" data-nodify-host data-nodify-stage="follow"></div>`
      :`<p class="wrap-step-note">${t('회의를 마치면 아래 내용이 아이디어 맵에 반영돼요.')}${accepted?` ${t('채택한 결정 {n}개는 팀원 AI가 다음 작업부터 따라요.',{n:accepted})}`:''}</p>${map}`;
    const footer=step<2?`<footer class="meeting-actions">${back}<button type="button" class="primary" data-workspace-action="meeting-wrap-step" data-id="${step+1}">${t('다음')} ${icon('next')}</button></footer>`
      :`<form data-workspace-form="meeting-finish" data-meeting-id="${esc(meeting.id)}" data-revision="${meeting.revision}"><p class="workspace-status" data-workspace-status role="status" hidden></p><footer class="meeting-actions">${back}<button type="submit" class="primary">${t('마치고 다음 안건 고르기')} ${icon('next')}</button></footer></form>`;
    return `<section class="meeting-wrap-step"><header><h3>${t('회의 마무리')}</h3>${nav}</header>${body}${footer}</section>`;
  }
  const {candidate,group,model}=meetingFocus(meeting,selected,owner&&!memoLinking,{board,proposal}),shared=elaborating(candidate);let found=model.nodes.find(n=>n.id===selected)||null;if(shared&&meeting.cardDecisions&&(!found||found.context&&!found.board||found.agenda&&found.id===candidate?.agenda?.targetId)){const ids=group.flatMap(c=>cardTargets(c));found=model.nodes.find(n=>ids.some(k=>k.id===n.id)&&!meeting.decisions[n.id])||model.nodes.find(n=>ids.some(k=>k.id===n.id))||null;}const context=found?.context?found:null,node=context?null:found;
  // Technical elaboration judges each card; other discussions judge a whole proposal.
  const cardMode=shared&&meeting.cardDecisions,options=cardMode?group.flatMap(c=>cardTargets(c)):[],target=cardMode?(options.find(n=>n.id===node?.id)||options.find(n=>!meeting.decisions[n.id])||options[0])?.id:candidate&&`purpose:${group[0].id}`,decision=meeting.decisions[target];
  const draft=drafts[`${meeting.id}:${target}`]||{};
  const memoTargets=memoLinking?new Set(memoParents(full,memoLinking).map(n=>n.id)):null;
  const cards=model.nodes.map(n=>{
    if(n.kind==='memo-add')return `<button class="cloud-map-node memo-add new-project-row" data-cloud-node="memo-add" data-workspace-action="meeting-memo-add" data-id="${esc(n.parentId)}">${icon('plus')}<strong>${t('메모 추가')}</strong></button>`;
    const writable=!n.context&&(owner||cardMode&&options.some(k=>k.id===n.id)),edit=editing===n.id&&writable,tag=edit?'div':'button',pick=memoLinking?n.id===memoLinking?' add-source':memoTargets.has(n.id)?' add-target':' add-dimmed':'';
    return `<${tag} class="cloud-map-node ${n.kind}${pick}${n.span?' role-'+n.span.label:n.role?' role-'+n.role:''}${n.decision?' meeting-'+n.decision.status:''}${n.context?' is-context':''}${n.agenda?' is-agenda':''}" data-cloud-node="${esc(n.id)}" ${edit?'':`data-workspace-action="${memoLinking?'memo-link-target':'meeting-node'}" data-id="${esc(n.id)}"`} aria-pressed="${n.id===found?.id}"><span>${n.kind==='memo'?'':icon(nodeIcon(n))} ${t(n.label||'제안')}${n.temporary||n.kind==='memo'||n.context?'':mark(n.decision?.status)}</span>${edit?`<textarea class="meeting-inline-editor" data-meeting-editor="${esc(n.id)}" rows="1"${n.temporary?` placeholder="${esc(t(n.question||'내용을 적어 주세요.'))}"`:''} aria-label="${t(n.kind==='memo'?'메모 내용':'노드 내용')}" maxlength="${n.kind==='memo'?2000:4000}">${esc(drafts[`${meeting.id}:${n.id}`]?.text??nodeDescription(n))}</textarea>`:n.temporary?'':`${n.context?`${nodeProse(n.content,n.role,{esc})}`:`${nodeProse(nodeDescription(n)||(n.kind==='memo'?t('메모를 적어 주세요.'):''),nodeRole(n),{esc,attribute:'data-meeting-text',editable:writable})}`}${renderNodeAssets(n,{t,esc,icon,compact:true})}`}</${tag}>`;
  }).join('');
  // 다음에 정하기 (deferred): left for a follow-up discussion, which the meeting opens when it ends.
  const choices=['accepted','deferred','rejected'],current=draft.status??decision?.status,choiceLabel={deferred:'다음에 정하기'};
  const toggle=`<fieldset class="decision-toggle ${cardMode?'card-decision':'proposal-decision'}"><legend>${t(cardMode?'이 카드에 대한 판단':'이 안 전체에 대한 판단')}</legend><div data-decision-index="${choices.indexOf(current)}">${choices.map(status=>[status,choiceLabel[status]||statuses[status]]).map(([status,label])=>`<label class="decision-${status}"><input type="radio" name="status" value="${status}" ${(draft.status??decision?.status)===status?'checked':''}><span>${icon(MARK_ICONS[status])}${t(label)}</span></label>`).join('')}</div></fieldset>${cardMode?'':`<input type="hidden" name="reason" value="${esc(draft.reason??decision?.reason??'')}">`}`;
  // Results only: the owner records decisions while the team talks face to face; there is no separate comment thread or save button.
  // 관계 검토 (D214): besides adopting a rewrite (or none, which keeps the node), the owner can decide the node leaves the map.
  const reviewId=!cardMode&&candidate?.agenda?.reviewId,drop=reviewId?`<label class="meeting-review-drop"><input type="checkbox" data-review-drop="${esc(`purpose:${group[0].id}`)}" ${meeting.reviewDrops?.[reviewId]?'checked':''}><span>${t('회의를 마치면 ‘{node}’를 맵에서 빼요',{node:esc(nodeTitle(candidate.agenda.source||''))})}</span></label><p class="meeting-review-note">${t('고친 안을 채택하면 그 글로 바뀌고, 아무 안도 채택하지 않으면 지금 글을 그대로 둬요.')}</p>`:'';
  const review=owner&&target?`<form data-workspace-form="meeting-review" data-meeting-id="${esc(meeting.id)}" data-node-id="${esc(target)}" data-revision="${meeting.revision}">${toggle}${drop}<p class="workspace-status" data-workspace-status role="status" hidden></p></form>`:'';
  const actions=`<footer class="meeting-actions meeting-document-actions">${owner?`<button class="primary" data-workspace-action="meeting-wrap">${t('회의 마무리')}</button>`:''}</footer>`;
  const author=n=>{const c=meeting.candidates.find(c=>c.id===n?.candidateId);return c?(c.shared?t('팀이 함께 작성'):shared?t('{name}님이 적음',{name:name(c.uid)}):proposalName(c)):'';};
  // 합치기 (D201): any member folds same-kind cards on this solution into the selected one, then tidies the joined text.
  const nodeCard=cardMode&&node?options.find(k=>k.id===node.id):null,mergedFrom=nodeCard?meeting.edits?.[node.id]?.mergedFrom||[]:[];
  const peers=nodeCard&&!mergedFrom.length?options.filter(k=>k.role===nodeCard.role&&k.id!==node.id&&meeting.decisions[k.id]?.status!=='merged'&&!meeting.removals?.[k.id]&&!meeting.edits?.[k.id]?.mergedFrom?.length).map(k=>full.nodes.find(n=>n.id===k.id)).filter(Boolean):[];
  const merge=!nodeCard?'':mergedFrom.length?`<section class="inspector-section meeting-merge"><h4>${t('합친 카드')}</h4><p>${t('카드 {n}장을 이 카드에 합쳤어요. 글은 누구나 고칠 수 있어요.',{n:mergedFrom.length})}</p><button type="button" class="text" data-workspace-action="meeting-unmerge" data-id="${esc(node.id)}">${t('합치기 풀기')}</button></section>`:peers.length?`<section class="inspector-section meeting-merge"><h4>${t('합치기')}</h4><p>${t('겹치는 카드를 고르면 이 카드 하나로 합쳐요.')}</p>${peers.map(p=>`<label class="meeting-merge-option"><input type="checkbox" data-merge-pick value="${esc(p.id)}"><span>${esc(nodeTitle(nodeDescription(p)))}</span><small>${esc(author(p))}</small></label>`).join('')}<button type="button" data-workspace-action="meeting-merge" data-id="${esc(node.id)}">${icon('merge')} ${t('고른 카드와 합치기')}</button></section>`:'';
  const short=v=>{v=String(v||'').replace(/\s+/g,' ').trim();return v.length>24?v.slice(0,24)+'…':v;};
  const tabItems=meeting.candidates.filter((c,i,all)=>!elaborating(c)||all.findIndex(x=>elaborating(x)&&x.agenda?.targetId===c.agenda?.targetId)===i);
  // 정할 것 (D279): the agendas' proposals, then the AI 작업 proposals waiting for the team.
  const tabs=`<nav class="proposal-list meeting-tabs" role="tablist" aria-orientation="vertical" aria-label="${t('정할 것')}">${tabItems.length||aiList?`<h3 class="meeting-list-head">${t('정할 것')}</h3>`:''}${tabItems.map((c,i)=>{
    const shared=elaborating(c),active=shared?elaborating(candidate)&&candidate.agenda?.targetId===c.agenda?.targetId:candidate?.id===c.id;
    return `<div class="meeting-proposal"><button class="proposal-tab" role="tab" aria-selected="${active}" data-workspace-action="meeting-node" data-id="${esc(shared?c.agenda?.targetId||'purpose:'+c.id:'purpose:'+c.id)}"><small>${i+1}</small><span><strong>${esc(shared?t('해결법: {text}',{text:short(c.agenda?.source)}):proposalName(c))}</strong>${!shared&&c.agenda?.title?`<small>${esc(t(c.agenda.title))}</small>`:''}</span>${mark(proposalDecision(meeting,c).status)}</button>${!cardMode&&active?review:''}</div>`;
  }).join('')}${aiList}</nav>`;
  const selectedTools=node?.kind==='memo'?memoActions:node?.temporary?`${owner?`<button type="button" data-workspace-action="meeting-fill" data-id="${esc(node.id)}">${t('이 칸 채우기')}</button>`:''}${gapAction}`:`${cardMode?review:''}${merge}`;
  const tools=selected&&node&&selectedTools?`<div class="meeting-selection-tools" data-meeting-tools="${esc(node.id)}">${selectedTools}</div>`:'';
  // No graph in the meeting room (2026-11-22, user: "회의실에서도 그래프를 안 써야지"): 정할 것, the open topic, the meeting document.
  if(lobby)return `<section class="meeting-workspace">${tabs}<div class="meeting-board has-focus is-graphless">${focus}<aside class="meeting-document-panel"><div data-meeting-notes-host></div>${actions}</aside></div></section>`;
  return `<section class="meeting-workspace">${tabs}<div class="cloud-map-layout meeting-board${focus?' has-focus':''}">${focus}<section class="cloud-map-frame">${memoPickNotice}${mapControls(t,icon)}<div class="cloud-map" data-meeting-map tabindex="0" aria-label="${t('회의에서 비교할 노드')}"><div class="cloud-map-surface" data-cloud-surface><div class="cloud-map-stage" data-cloud-stage><svg aria-hidden="true"><defs><marker id="cloud-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker></defs><g></g></svg>${cards}${tools}</div></div></div><div data-meeting-workbench-host></div></section><aside class="meeting-document-panel"><div data-meeting-notes-host></div>${actions}</aside></div></section>`;
}
