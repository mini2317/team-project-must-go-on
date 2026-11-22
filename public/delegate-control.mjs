// 맡기기 하나의 모양 (2026-11-22, user: "이런 식으로 맡기는 모든 애들은 어떤 좀 일정한 버튼 모양을 잘 만들면 좋을 거 같은데, 어떤 모델로, 어떤
// 추론 강도로 맡길지", "추론 강도는 슬라이더로", "그 작업한 세션을 사용자가 이어서 채팅하거나 그렇게 할 수 있게"): every hand-off to the
// person's AI is the same control — the button, a menu with the model and a reasoning-effort slider (remembered per AI on this
// browser), and once a job has run, the command that reopens that AI's conversation in the person's terminal.
import {DOCUMENT_MODELS} from '../functions/document-models.mjs';

export const EFFORTS=[['','AI 기본값'],['low','낮음'],['medium','보통'],['high','높음']];
const KEY=provider=>`tmgo.delegate.${provider}`;
export function delegateChoice(provider){
  let saved={};try{saved=JSON.parse(globalThis.localStorage?.getItem(KEY(provider))||'{}')||{};}catch{}
  const model=(DOCUMENT_MODELS[provider]||[]).some(([id])=>id===saved.model)?saved.model:'',effort=EFFORTS.some(([e])=>e===saved.effort)?saved.effort:'';
  return {model,effort};
}
function saveChoice(provider,choice){try{globalThis.localStorage?.setItem(KEY(provider),JSON.stringify(choice));}catch{}}
// What a request sends with the hand-off (functions/ai-jobs.mjs executionInput checks it).
export const delegateInput=provider=>{const {model,effort}=delegateChoice(provider);return {...(model?{model}:{}),...(effort?{effort}:{})};};
// The runner keeps each job's folder (~/.tmgo-work/{request}-{run}) and the AI's session there (functions/mcp-work.mjs keepSession).
export function resumeCommand(session){
  if(typeof session?.id!=='string'||!/^[\w][\w-]*$/.test(session.id)||!/^~\/\.tmgo-work\/[\w-]+$/.test(session.dir||''))return '';
  return session.provider==='claude'?`cd ${session.dir} && claude --resume ${session.id}`:session.provider==='codex'?`cd ${session.dir} && codex resume ${session.id}`:session.provider==='antigravity'?`cd ${session.dir} && agy --conversation ${session.id}`:'';
}
const SHORT={'':'기본',low:'낮음',medium:'보통',high:'높음'};
const summaryText=(provider,t)=>{const {model,effort}=delegateChoice(provider),m=(DOCUMENT_MODELS[provider]||[]).find(([id])=>id===model)?.[1];
  return `${m||t('기본 모델')} · ${t('강도 {level}',{level:t(SHORT[effort])})}`;};
// The menu alone, for a form that has its own button (회의록 정리).
export function delegateOptions(provider,{t,esc,recipient=''}){
  if(!DOCUMENT_MODELS[provider])return '';
  const {model,effort}=delegateChoice(provider),at=EFFORTS.findIndex(([e])=>e===effort);
  return `<details class="delegate-menu" data-delegate="${esc(provider)}" data-delegate-recipient="${esc(recipient)}"><summary title="${esc(t('모델과 추론 강도'))}"><span class="sr-only">${t('모델과 추론 강도')}: </span><span data-delegate-summary>${esc(summaryText(provider,t))}</span></summary>
    <div class="delegate-panel"><label><span>${t('모델')}</span><select data-delegate-model><option value="">${t('AI 기본값')}</option>${DOCUMENT_MODELS[provider].map(([id,label])=>`<option value="${esc(id)}" ${id===model?'selected':''}>${esc(label)}</option>`).join('')}</select></label>
    <label><span>${t('추론 강도')} <output data-delegate-effort-label>${t(EFFORTS[at][1])}</output></span><input type="range" min="0" max="${EFFORTS.length-1}" step="1" value="${at}" data-delegate-effort aria-valuetext="${esc(t(EFFORTS[at][1]))}"><span class="delegate-ticks" aria-hidden="true">${EFFORTS.map(([e])=>`<i>${t(SHORT[e])}</i>`).join('')}</span></label>
    <p>${t('고른 값은 이 브라우저에 남아 다음에 맡길 때도 써요.')}</p></div></details>`;
}
export function resumeButton(session,{t,esc,icon}){
  const command=resumeCommand(session);
  return command?`<button type="button" class="text delegate-resume" data-workspace-action="copy-code" data-value="${esc(command)}" title="${esc(t('명령을 복사해 터미널에 붙여 넣으면 이 일을 한 AI와 이어서 이야기해요.'))}">${icon('copy')}${t('터미널에서 이어가기')}</button>`:'';
}
// action and attrs: what the button does (data-workspace-action and its data-*). provider: the AI that takes the job.
export function delegateButton({label,action,attrs='',provider,recipient,session,primary=false,t,esc,icon}){
  return `<span class="delegate"><button type="button" class="${primary?'primary':''} delegate-go" data-workspace-action="${esc(action)}"${attrs}>${icon('spark')}${t(label)}</button>${provider?delegateOptions(provider,{t,esc,recipient}):''}${resumeButton(session,{t,esc,icon})}</span>`;
}
// Called from the page's own input and change handlers: saving a choice repaints the summary of every menu for the same AI.
// Returns true when the event was a hand-off menu's.
export function delegateEvent(e,root,t){
  const menu=e.target?.closest?.('[data-delegate]');if(!menu||!e.target.matches?.('[data-delegate-model],[data-delegate-effort]'))return false;
  const provider=menu.dataset.delegate,choice=delegateChoice(provider);
  if(e.target.matches('[data-delegate-model]'))choice.model=e.target.value;
  else{const at=Math.max(0,Math.min(EFFORTS.length-1,Number(e.target.value)||0));choice.effort=EFFORTS[at][0];e.target.setAttribute('aria-valuetext',t(EFFORTS[at][1]));const out=menu.querySelector('[data-delegate-effort-label]');if(out)out.textContent=t(EFFORTS[at][1]);}
  saveChoice(provider,choice);
  for(const other of root.querySelectorAll(`[data-delegate="${provider}"]`)){
    const model=other.querySelector('[data-delegate-model]'),range=other.querySelector('[data-delegate-effort]'),label=other.querySelector('[data-delegate-effort-label]'),summary=other.querySelector('[data-delegate-summary]');
    if(model)model.value=choice.model;
    if(range){range.value=EFFORTS.findIndex(([e])=>e===choice.effort);range.setAttribute('aria-valuetext',t(EFFORTS[range.value][1]));}
    if(label)label.textContent=t(EFFORTS.find(([e])=>e===choice.effort)[1]);
    if(summary)summary.textContent=summaryText(provider,t);
  }
  return true;
}
