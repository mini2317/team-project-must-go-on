// 맡기기 하나의 모양 (2026-11-22, user: "이런 식으로 맡기는 모든 애들은 어떤 좀 일정한 버튼 모양을 잘 만들면 좋을 거 같은데, 어떤 모델로, 어떤
// 추론 강도로 맡길지", "추론 강도는 슬라이더로", "그 작업한 세션을 사용자가 이어서 채팅하거나 그렇게 할 수 있게"): every hand-off to the
// person's AI is the same control.
// 고른 AI로, 펼치지 않고 (2026-11-23, user: "난 3개를 연결해뒀는데 왜 그 중 아무거나로 보내는거지?", "눌러야 편집이 나오는 게 아니라 그냥
// 기본적으로 입력하고 수정할 수 있는 노션 블록같은 상태여야지"): the card shows which of the person's connected AIs takes the job, its
// model and reasoning effort, and (where the job takes one) a note to the AI, all open. The AI picked is remembered on this
// browser and sent as recipient, which the server checks (functions/ai-jobs.mjs runnerConnection).
import {DOCUMENT_MODELS} from '../functions/document-models.mjs';

export const EFFORTS=[['','AI 기본값'],['low','낮음'],['medium','보통'],['high','높음']];
const NAMES={claude:'Claude Code',codex:'Codex',antigravity:'Antigravity'};
const KEY=provider=>`tmgo.delegate.${provider}`,TO='tmgo.delegate.recipient';
const read=key=>{try{return globalThis.localStorage?.getItem(key)||'';}catch{return '';}};
const write=(key,value)=>{try{globalThis.localStorage?.setItem(key,value);}catch{}};
export function delegateChoice(provider){
  let saved={};try{saved=JSON.parse(read(KEY(provider))||'{}')||{};}catch{}
  const model=(DOCUMENT_MODELS[provider]||[]).some(([id])=>id===saved.model)?saved.model:'',effort=EFFORTS.some(([e])=>e===saved.effort)?saved.effort:'';
  return {model,effort};
}
const saveChoice=(provider,choice)=>write(KEY(provider),JSON.stringify(choice));

// The person's AI connections that take jobs ({id,label,runner,lastUsedAt}); the host sets them on every paint.
let receivers=[];
export function setReceivers(list){receivers=(list||[]).filter(r=>r?.id&&r.runner);}
// A runner beats about every minute while it is on (functions/mcp.mjs); past three minutes it is probably off.
export const receiverOn=(r,now=Date.now())=>!!r?.lastUsedAt&&now-r.lastUsedAt<180000;
// The AI picked on this browser if it is still connected, else the one on now that checked in last.
export function chosenReceiver(list=receivers){
  const saved=list.find(r=>r.id===read(TO));if(saved)return saved;
  return [...list].sort((a,b)=>Number(receiverOn(b))-Number(receiverOn(a))||(b.lastUsedAt||0)-(a.lastUsedAt||0))[0]||null;
}
export const receiverName=r=>NAMES[r?.runner]||r?.label||'';
// What a request sends with the hand-off (functions/ai-jobs.mjs executionInput checks it).
export function delegateInput(provider){const {model,effort}=delegateChoice(provider);return {...(model?{model}:{}),...(effort?{effort}:{})};}
export function chosenInput(list=receivers){const r=chosenReceiver(list);return r?{recipient:r.id,...delegateInput(r.runner)}:{};}
// The runner keeps each job's folder (~/.tmgo-work/{request}-{run}) and the AI's session there (functions/mcp-work.mjs keepSession).
export function resumeCommand(session){
  if(typeof session?.id!=='string'||!/^[\w][\w-]*$/.test(session.id)||!/^~\/\.tmgo-work\/[\w-]+$/.test(session.dir||''))return '';
  return session.provider==='claude'?`cd ${session.dir} && claude --resume ${session.id}`:session.provider==='codex'?`cd ${session.dir} && codex resume ${session.id}`:session.provider==='antigravity'?`cd ${session.dir} && agy --conversation ${session.id}`:'';
}
export const aiMark=(provider,icon)=>provider==='codex'||provider==='antigravity'?`<img class="ai-tool-mark" src="./${provider}-mark.${provider==='codex'?'png':'svg'}" alt="" width="18" height="18">`:icon(provider==='claude'?'claude':'spark');
const SHORT={'':'기본',low:'낮음',medium:'보통',high:'높음'};
function modelSelect(provider,{t,esc}){
  const {model}=delegateChoice(provider);
  return `<select data-delegate-model aria-label="${esc(t('모델'))}"><option value="">${t('기본 모델')}</option>${(DOCUMENT_MODELS[provider]||[]).map(([id,label])=>`<option value="${esc(id)}" ${id===model?'selected':''}>${esc(label)}</option>`).join('')}</select>`;
}
function effortRange(provider,{t,esc}){
  const at=Math.max(0,EFFORTS.findIndex(([e])=>e===delegateChoice(provider).effort));
  return `<span class="delegate-effort"><input type="range" min="0" max="${EFFORTS.length-1}" step="1" value="${at}" data-delegate-effort aria-label="${esc(t('추론 강도'))}" aria-valuetext="${esc(t(EFFORTS[at][1]))}"><output data-delegate-effort-label>${t(SHORT[EFFORTS[at][0]])}</output></span>`;
}
// The fields alone, for a form that has its own button (회의록 정리): which AI, its model and reasoning effort.
export function delegateOptions(_provider,{t,esc,icon=()=>''}){
  const picked=chosenReceiver();if(!picked)return '';
  const now=Date.now();
  return `<div class="delegate-fields" data-delegate="${esc(picked.runner)}">
    <div class="delegate-to" role="radiogroup" aria-label="${esc(t('맡길 AI'))}">${receivers.map(r=>`<button type="button" role="radio" aria-checked="${r.id===picked.id}" data-delegate-to="${esc(r.id)}" title="${esc(t(receiverOn(r,now)?'켜져 있어요':'꺼져 있어요'))}">${aiMark(r.runner,icon)}<span>${esc(receiverName(r))}</span><i class="delegate-dot${receiverOn(r,now)?' is-on':''}" aria-hidden="true"></i></button>`).join('')}</div>
    <div class="delegate-tune">${DOCUMENT_MODELS[picked.runner]?`${modelSelect(picked.runner,{t,esc})}<span class="delegate-effort-label">${t('추론 강도')}</span>${effortRange(picked.runner,{t,esc})}`:''}</div>
  </div>`;
}
export function resumeButton(session,{t,esc,icon}){
  const command=resumeCommand(session);
  return command?`<button type="button" class="text delegate-resume" data-workspace-action="copy-code" data-value="${esc(command)}" title="${esc(t('명령을 복사해 터미널에 붙여 넣으면 이 일을 한 AI와 이어서 이야기해요.'))}">${icon('copy')}${t('터미널에서 이어가기')}</button>`:'';
}
// action and attrs: what the button does (data-workspace-action and its data-*). note: the job takes a note to the AI (the host
// reads it from [data-delegate-note] in the same card when the button is pressed).
export function delegateButton({label,action,attrs='',session,primary=true,note=false,t,esc,icon}){
  return `<div class="delegate" data-delegate-card>${delegateOptions(null,{t,esc,icon})}${note?`<textarea class="delegate-note" data-delegate-note maxlength="2000" rows="2" placeholder="${esc(t('AI에게 덧붙일 말 (선택)'))}" aria-label="${esc(t('AI에게 덧붙일 말'))}"></textarea>`:''}<div class="delegate-actions"><button type="button" class="${primary?'primary':''} delegate-go" data-workspace-action="${esc(action)}"${attrs}>${icon('spark')}${t(label)}</button>${resumeButton(session,{t,esc,icon})}</div></div>`;
}
export const delegateNote=button=>button?.closest?.('[data-delegate-card]')?.querySelector?.('[data-delegate-note]')?.value?.trim()||'';
// Repaint every card after a choice: which AI is picked, and that AI's model and effort.
function repaint(root,{t,esc,icon},except=null){
  const picked=chosenReceiver();if(!picked)return;
  for(const fields of root.querySelectorAll('.delegate-fields')){
    fields.dataset.delegate=picked.runner;
    for(const b of fields.querySelectorAll('[data-delegate-to]'))b.setAttribute('aria-checked',String(b.dataset.delegateTo===picked.id));
    const tune=fields.querySelector('.delegate-tune');
    if(tune&&fields!==except)tune.innerHTML=DOCUMENT_MODELS[picked.runner]?`${modelSelect(picked.runner,{t,esc})}<span class="delegate-effort-label">${t('추론 강도')}</span>${effortRange(picked.runner,{t,esc})}`:'';
  }
}
// Called from the page's own click, input and change handlers. Returns true when the event was the hand-off control's.
export function delegateEvent(e,root,t,{esc=String,icon=()=>''}={}){
  const to=e.type==='click'&&e.target?.closest?.('[data-delegate-to]');
  if(to){write(TO,to.dataset.delegateTo);repaint(root,{t,esc,icon});return true;}
  const fields=e.target?.closest?.('[data-delegate]');if(!fields||!e.target.matches?.('[data-delegate-model],[data-delegate-effort]'))return false;
  const provider=fields.dataset.delegate,choice=delegateChoice(provider);
  if(e.target.matches('[data-delegate-model]'))choice.model=e.target.value;
  else{const at=Math.max(0,Math.min(EFFORTS.length-1,Number(e.target.value)||0));choice.effort=EFFORTS[at][0];}
  saveChoice(provider,choice);
  if(e.target.matches('[data-delegate-effort]')){const out=fields.querySelector('[data-delegate-effort-label]');if(out)out.textContent=t(SHORT[choice.effort]);e.target.setAttribute('aria-valuetext',t(EFFORTS.find(([x])=>x===choice.effort)[1]));}
  repaint(root,{t,esc,icon},fields);
  return true;
}
