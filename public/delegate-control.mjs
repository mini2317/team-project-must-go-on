// 맡기기 하나의 모양 (2026-11-22, user: "이런 식으로 맡기는 모든 애들은 어떤 좀 일정한 버튼 모양을 잘 만들면 좋을 거 같은데, 어떤 모델로, 어떤
// 추론 강도로 맡길지", "추론 강도는 슬라이더로", "그 작업한 세션을 사용자가 이어서 채팅하거나 그렇게 할 수 있게"): every hand-off to the
// person's AI is the same control.
// 고른 AI로 (2026-11-23, user: "난 3개를 연결해뒀는데 왜 그 중 아무거나로 보내는거지?"): the AI picked is remembered on this browser and
// sent as recipient, which the server checks (functions/ai-jobs.mjs runnerConnection).
// 접어서, Claude Code처럼 (2026-11-23, user: "Claude Code에 있는 것같은 UI를 생각했거든.. 저렇게 다 펼쳐버리면 너무 지저분하잖아",
// "기본 / 낮음 / 보통 / 높음으로 되는 건 좀... 이상한"): one small button shows the AI's mark, model and effort ("Opus 높음") and opens a
// menu with the AI, the model and the effort slider. The effort steps are the ones the three CLIs take (claude --effort,
// codex model_reasoning_effort, agy --effort: low…max); nothing is left to an unnamed "default", so what the button says is
// what is sent.
import {DOCUMENT_MODELS,sanitizeModels} from '../functions/document-models.mjs';

export const EFFORTS=[['low','낮음'],['medium','보통'],['high','높음'],['xhigh','엑스트라'],['max','최대']];
const DEFAULT_EFFORT='high';
const NAMES={claude:'Claude Code',codex:'Codex',antigravity:'Antigravity'};
const KEY=provider=>`tmgo.delegate.${provider}`,TO='tmgo.delegate.recipient';
const read=key=>{try{return globalThis.localStorage?.getItem(key)||'';}catch{return '';}};
const write=(key,value)=>{try{globalThis.localStorage?.setItem(key,value);}catch{}};
function modelsFor(provider){
  const r=receivers.find(c=>c.runner===provider);
  const live=sanitizeModels(r?.models);
  if(live.length)return live.map(m=>[m.id,m.label]);
  return DOCUMENT_MODELS[provider]||[];
}
export function delegateChoice(provider){
  let saved={};try{saved=JSON.parse(read(KEY(provider))||'{}')||{};}catch{}
  const models=modelsFor(provider);
  return {model:models.some(([id])=>id===saved.model)?saved.model:models[0]?.[0]||'',effort:EFFORTS.some(([e])=>e===saved.effort)?saved.effort:DEFAULT_EFFORT};
}
const saveChoice=(provider,choice)=>write(KEY(provider),JSON.stringify(choice));

// The person's AI connections that take jobs ({id,label,runner,lastUsedAt}); the host sets them on every paint. One per AI: a
// second connection of the same AI (an older login, 2026-11-23: two "Antigravity" side by side) stays behind the one that checked
// in last.
let connections=[],receivers=[];
export function setReceivers(list){
  connections=(list||[]).filter(r=>r?.id&&r.runner);
  const latest=new Map(),at=r=>r.lastUsedAt||r.createdAt||0;
  for(const r of connections)if(!latest.has(r.runner)||at(r)>at(latest.get(r.runner)))latest.set(r.runner,r);
  receivers=[...latest.values()];
}
// A runner beats about every minute while it is on (functions/mcp.mjs); past three minutes it is probably off.
// The runner looks by itself every 2.5 minutes (tmgo-document-runner.mjs CHECK_EVERY); 5 minutes covers a missed look.
export const receiverOn=(r,now=Date.now())=>!!r?.lastUsedAt&&now-r.lastUsedAt<300000;
// The AI picked on this browser if it is still connected, else the one on now that checked in last.
export function chosenReceiver(){
  const saved=connections.find(r=>r.id===read(TO));
  if(saved)return receivers.find(r=>r.runner===saved.runner)||null;
  return [...receivers].sort((a,b)=>Number(receiverOn(b))-Number(receiverOn(a))||(b.lastUsedAt||0)-(a.lastUsedAt||0))[0]||null;
}
export const receiverName=r=>NAMES[r?.runner]||r?.label||'';
// What a request sends with the hand-off (functions/ai-jobs.mjs executionInput checks it).
export function delegateInput(provider){return modelsFor(provider).length?delegateChoice(provider):{};}
export function chosenInput(){const r=chosenReceiver();return r?{recipient:r.id,...delegateInput(r.runner)}:{};}

// Why a job has not been taken (2026-11-23, user: "걍 실패한 거 아님..? 왜 실패한 건지를 보여줘야 하지 않나?"): the connection it went to
// is off. All the server knows is when that connection last checked in, so that is what is said.
const since=(at,now)=>{const m=Math.round((now-at)/60000),rt=new Intl.RelativeTimeFormat(undefined,{numeric:'auto'});
  return m<60?rt.format(-Math.max(1,m),'minute'):m<1440?rt.format(-Math.round(m/60),'hour'):rt.format(-Math.round(m/1440),'day');};
const jobReceiver=job=>connections.find(c=>c.id===job?.recipient)||chosenReceiver();
// 예전 연결 (2026-11-23, user: "서비스에서 그걸 잘 안내해 최대한 프롬프트 한 번으로 끝내고"): the runner says its version on every call
// (functions/mcp.mjs markUsed, runnerVersion). One from before RUNNER_CURRENT (public/tmgo-document-runner.mjs RUNNER_VERSION; a
// test keeps the two equal) cannot apply the team setup or update itself, so the person runs one command once.
export const RUNNER_CURRENT='19';
export const receiverOld=r=>!!r?.runner&&Number(r.runnerVersion||0)<Number(RUNNER_CURRENT);
// One command for every case: download the latest runner and start it in the background. A newer runner stops an older one
// still running, and from then on it updates itself.
const SITE='https://team-project-must-go-on.web.app';
export function runnerCommand(provider){
  const origin=/^https:\/\/[\w.-]+$/.test(globalThis.location?.origin||'')?globalThis.location.origin:SITE;
  return `mkdir -p ~/.tmgo && curl -fsSL ${origin}/tmgo-document-runner.mjs -o ~/.tmgo/tmgo-runner.mjs && node ~/.tmgo/tmgo-runner.mjs ${provider||'claude'} --background`;
}
export function offReason(job,t,now=Date.now()){
  if(!job||job.running||job.failure)return '';
  const r=jobReceiver(job),ai=receiverName(r)||t('내 AI');
  // 이어서 작업 needs runner 11 (functions/mcp-work.mjs deckRequests continues); an older one updates itself within 15 minutes.
  if(r&&receiverOn(r,now))return job.kind==='setup'&&receiverOld(r)?t('{ai} 연결이 예전 버전이라 팀 설정 적용을 받지 못해요. 아래 명령을 한 번 실행하면 최신으로 바뀌고, 그 뒤로는 저절로 바뀌어요.',{ai})
    :String(job.target||'').startsWith('result:')&&receiverOld(r)?t('{ai} 연결이 예전 버전이라 이어서 작업을 받지 못해요. 아래 명령을 한 번 실행하면 최신으로 바뀌고, 그 뒤로는 저절로 바뀌어요.',{ai}):'';
  return r?.lastUsedAt?t('{ai} 연결이 꺼져 있어서 가져가지 못했어요. 마지막 신호는 {when}이에요.',{ai,when:since(r.lastUsedAt,now)}):t('{ai} 연결이 아직 한 번도 켜지지 않아서 가져가지 못했어요.',{ai});
}
// Under the reason: the command that brings that connection up to date and turns it on, to copy. The job stays queued and is taken
// once it is on. The team setup goes to the repository the runner starts in, so that command is for the team repository.
export function offFix(job,{t,esc,icon}){
  return `<p class="run-fix"><button type="button" class="text" data-workspace-action="copy-code" data-value="${esc(runnerCommand(jobReceiver(job)?.runner))}">${icon('copy')}${t('켜는 명령 복사')}</button><span>${t(job?.kind==='setup'?'팀 저장소를 연 터미널이나 AI 채팅에 붙여 넣으면 최신 내 AI 연결이 켜지고 이 일을 바로 가져가요.':'터미널이나 AI 채팅에 붙여 넣으면 최신 내 AI 연결이 켜지고 이 일을 바로 가져가요.')}</span></p>`;
}

// The runner keeps each job's folder (.tmgo/work/{slug} or ~/.tmgo-work/{slug}) and the AI's session there (functions/mcp-work.mjs keepSession).
const SAFE_WORK_DIR=/^(?:~\/\.tmgo-work|\.tmgo\/work)\/[\p{L}\p{N}._-]{1,120}$/u;
const safeWorkDir=d=>typeof d==='string'&&!d.includes('..')&&SAFE_WORK_DIR.test(d)?d:'';
export function resumeCommand(session){
  const dir=safeWorkDir(session?.dir);
  if(typeof session?.id!=='string'||!/^[\w][\w-]*$/.test(session.id)||!dir)return '';
  return session.provider==='claude'?`cd ${dir} && claude --resume ${session.id}`:session.provider==='codex'?`cd ${dir} && codex resume ${session.id}`:session.provider==='antigravity'?`cd ${dir} && agy --conversation ${session.id}`:'';
}
export const aiMark=(provider,icon)=>provider==='codex'||provider==='antigravity'?`<img class="ai-tool-mark" src="./${provider}-mark.${provider==='codex'?'png':'svg'}" alt="" width="18" height="18">`:icon(provider==='claude'?'claude':'spark');
const modelName=(provider,model)=>(modelsFor(provider).find(([id])=>id===model)?.[1]||'').replace(/^Claude /,'');
const effortName=effort=>EFFORTS.find(([e])=>e===effort)?.[1]||'';

// The button: the AI's mark, its model and effort ("Opus 높음") and whether it is on.
function pickSummary(picked,{t,esc,icon},now){
  const {model,effort}=delegateChoice(picked.runner),on=receiverOn(picked,now),tuned=modelsFor(picked.runner).length>0;
  return `${aiMark(picked.runner,icon)}<span class="delegate-pick-model">${esc(tuned?modelName(picked.runner,model):receiverName(picked))}</span>${tuned?`<span class="delegate-pick-effort">${esc(t(effortName(effort)))}</span>`:''}<i class="delegate-dot${on?' is-on':''}" aria-hidden="true"></i><span class="sr-only">, ${esc(receiverName(picked))}, ${t(on?'켜져 있어요':'꺼져 있어요')}</span>`;
}
// The menu: which AI (and whether it is on), its models, and the effort slider.
function pickMenu(picked,{t,esc,icon},now){
  const check=on=>on?`<span class="delegate-check" aria-hidden="true">${icon('check')}</span>`:'';
  const {model,effort}=delegateChoice(picked.runner),at=Math.max(0,EFFORTS.findIndex(([e])=>e===effort));
  const ais=receivers.length>1?`<p class="delegate-menu-label">${t('맡길 AI')}</p><div role="radiogroup" aria-label="${esc(t('맡길 AI'))}">${receivers.map(r=>`<button type="button" role="radio" aria-checked="${r.id===picked.id}" data-delegate-to="${esc(r.id)}">${aiMark(r.runner,icon)}<span>${esc(receiverName(r))}</span><small class="${receiverOn(r,now)?'is-on':''}">${t(receiverOn(r,now)?'켜짐':'꺼짐')}</small>${check(r.id===picked.id)}</button>`).join('')}</div>`:'';
  const models=modelsFor(picked.runner);if(!models.length)return ais;
  return `${ais}<p class="delegate-menu-label">${t('모델')}</p><div role="radiogroup" aria-label="${esc(t('모델'))}">${models.map(([id,label])=>`<button type="button" role="radio" aria-checked="${id===model}" data-delegate-model="${esc(id)}"><span>${esc(label)}</span>${check(id===model)}</button>`).join('')}</div>
    <label class="delegate-effort"><span class="delegate-menu-label">${t('추론 강도')}<output data-delegate-effort-label>${t(EFFORTS[at][1])}</output></span><input type="range" min="0" max="${EFFORTS.length-1}" step="1" value="${at}" data-delegate-effort aria-valuetext="${esc(t(EFFORTS[at][1]))}"><span class="delegate-ticks" aria-hidden="true">${EFFORTS.map(([,label])=>`<i>${t(label)}</i>`).join('')}</span></label>`;
}
// The picker alone, for a form that has its own button (회의록 정리, 발표 자료 요청).
export function delegateOptions(_provider,{t,esc,icon=()=>''}){
  const picked=chosenReceiver();if(!picked)return '';
  const now=Date.now();
  return `<details class="delegate-pick" data-delegate="${esc(picked.runner)}"><summary title="${esc(t('맡길 AI, 모델, 추론 강도'))}">${pickSummary(picked,{t,esc,icon},now)}</summary><div class="delegate-menu">${pickMenu(picked,{t,esc,icon},now)}</div></details>`;
}
// 대화하며 만들기 (functions/mcp-work.mjs CHAT_HOLD): the command that opens a conversation with the person's AI in the folder the runner
// readied for the report (chat.md tells the AI what to do and how to send the file).
// The AI, model and effort the person picked when asking go into the command (QA 2026-11-26: the AI came as true, so no command).
function chatAsk(job){
  const clean=String(job?.title||'').replace(/["'`$\\;\r\n]/g,' ').replace(/\s+/g,' ').trim().slice(0,50);
  return clean?`[${job.kind==='ppt'?'발표':'보고서'}] ${clean} - chat.md를 읽고 시작해 줘`:'chat.md를 읽고 시작해 줘';
}
export function chatCommand(job){
  if(!/^[a-f\d]{24}$/.test(job?.id||'')||!/^[a-f\d]{24}$/.test(job?.chat||''))return '';
  const w=job.chatWith||{provider:job.provider},model=/^[\w.:-]{1,100}$/.test(w.model||'')?w.model:'',effort=EFFORTS.some(([e])=>e===w.effort)?w.effort:'';
  const dir=safeWorkDir(job.chatDir)||`~/.tmgo-work/${job.id}-${job.chat}`,ask=JSON.stringify(chatAsk(job));
  const flags={claude:[model&&`--model ${model}`,effort&&`--effort ${effort}`],codex:[model&&`-m ${model}`,effort&&`-c model_reasoning_effort=${effort}`],antigravity:[model&&`--model ${model}`,!model&&effort&&`--effort ${effort}`]}[w.provider];
  if(!flags)return '';
  // agy takes the first message as the value of -i, after its other options.
  const cli={claude:'claude',codex:'codex',antigravity:'agy'}[w.provider];
  return `cd ${dir} && ${[cli,...flags.filter(Boolean),w.provider==='antigravity'?`-i ${ask}`:ask].join(' ')}`;
}
const OPEN_LABELS={claude:'Claude 앱에서 열기',codex:'Codex에서 열기',antigravity:'Antigravity에서 열기'};
export function chatButton(job,{t,esc,icon}){
  const command=chatCommand(job);
  const provider=(job.chatWith||{provider:job.provider}).provider;
  const canOpen=['claude','codex','antigravity'].includes(provider);
  const desc=provider==='claude'
    ?t('내 AI 연결이 켜진 컴퓨터의 Claude 앱에 대화를 열어요. 터미널에서 하려면 명령을 붙여 넣으세요. 다 되면 AI에게 올려 달라고 하세요.')
    :canOpen?t('내 AI 연결이 켜진 컴퓨터에서 {ai} 대화를 바로 열어요. 열리지 않으면 아래 명령을 터미널에 붙여 넣으세요. 다 되면 AI에게 올려 달라고 하세요.',{ai:NAMES[provider]})
    :t(job.kind==='ppt'?'명령을 터미널에 붙여 넣으면 내 AI와 대화하며 발표 자료를 고쳐요. 다 되면 AI에게 올려 달라고 하세요.':'명령을 터미널에 붙여 넣으면 내 AI와 대화하며 보고서를 고쳐요. 다 되면 AI에게 올려 달라고 하세요.');
  const buttons=canOpen?`<div class="delegate-chat-actions"><button type="button" class="primary" data-workspace-action="open-chat-app" data-id="${esc(job.id)}">${aiMark(provider,icon)}${t(OPEN_LABELS[provider])}</button>${provider==='antigravity'?`<button type="button" data-workspace-action="open-chat-app" data-id="${esc(job.id)}" data-mode="ide">${icon('external')}${t('Antigravity IDE 열기')}</button>`:''}</div>`:'';
  return command?`<div class="delegate-chat"><p>${desc}</p>${buttons}<div class="copy-field ai-manual-value"><code>${esc(command)}</code><button type="button"${canOpen?'':' class="primary"'} data-workspace-action="copy-code" data-value="${esc(command)}"><span data-copy-icon>${icon('copy')}</span>${t('명령 복사')}</button></div></div>`:'';
}
export function resumeButton(session,{t,esc,icon}){
  const command=resumeCommand(session);
  return command?`<button type="button" class="text delegate-resume" data-workspace-action="copy-code" data-value="${esc(command)}" title="${esc(t('명령을 복사해 터미널에 붙여 넣으면 이 일을 한 AI와 이어서 이야기해요.'))}">${icon('copy')}${t('터미널에서 이어가기')}</button>`:'';
}
// action and attrs: what the button does (data-workspace-action and its data-*; a host with its own handler passes no action).
export function delegateButton({label,action='',attrs='',session,primary=true,t,esc,icon}){
  const go=`<button type="button" class="${primary?'primary':''} delegate-go"${action?` data-workspace-action="${esc(action)}"`:''}${attrs}>${icon('spark')}${t(label)}</button>`;
  return `<div class="delegate" data-delegate-card><div class="delegate-bar">${delegateOptions(null,{t,esc,icon})}<span class="delegate-bar-end">${resumeButton(session,{t,esc,icon})}${go}</span></div></div>`;
}
// Repaint every picker after a choice. The slider being dragged keeps its element; the control pressed gets focus back.
function repaint(root,ui,{dragging=null,focus=''}={}){
  const picked=chosenReceiver();if(!picked)return;const now=Date.now();
  for(const pick of root.querySelectorAll('.delegate-pick')){
    pick.dataset.delegate=picked.runner;
    const summary=pick.querySelector('summary');if(summary)summary.innerHTML=pickSummary(picked,ui,now);
    if(pick.contains(dragging)){const out=pick.querySelector('[data-delegate-effort-label]'),label=effortName(delegateChoice(picked.runner).effort);if(out)out.textContent=ui.t(label);dragging.setAttribute('aria-valuetext',ui.t(label));continue;}
    const menu=pick.querySelector('.delegate-menu');if(menu)menu.innerHTML=pickMenu(picked,ui,now);
    if(focus&&pick.open)pick.querySelector(focus)?.focus?.();
  }
}
// Called from the page's own click, input, change and keydown handlers. Returns true when the event was the picker's.
export function delegateEvent(e,root,t,{esc=String,icon=()=>''}={}){
  const ui={t,esc,icon},target=e.target,pick=target?.closest?.('.delegate-pick');
  if(e.type==='keydown'){if(e.key!=='Escape'||!pick?.open)return false;pick.open=false;pick.querySelector('summary')?.focus?.();return true;}
  if(e.type==='click'){
    for(const other of root.querySelectorAll('.delegate-pick[open]'))if(other!==pick)other.open=false;
    if(!pick)return false;
    // Open toward the side with room: up when the button sits near the bottom of the window.
    if(target.closest('summary')&&!pick.open){const box=pick.getBoundingClientRect?.(),room=globalThis.innerHeight||0;pick.classList.toggle('is-up',!!box&&room-box.bottom<340&&box.top>room-box.bottom);}
    const to=target.closest('[data-delegate-to]'),model=target.closest('[data-delegate-model]');
    if(to){write(TO,to.dataset.delegateTo);repaint(root,ui,{focus:`[data-delegate-to="${to.dataset.delegateTo}"]`});}
    else if(model){const provider=pick.dataset.delegate,choice=delegateChoice(provider);choice.model=model.dataset.delegateModel;saveChoice(provider,choice);repaint(root,ui,{focus:`[data-delegate-model="${model.dataset.delegateModel}"]`});}
    return true;
  }
  if(!pick||!target.matches?.('[data-delegate-effort]'))return false;
  const provider=pick.dataset.delegate,choice=delegateChoice(provider),at=Math.max(0,Math.min(EFFORTS.length-1,Number(target.value)||0));
  choice.effort=EFFORTS[at][0];saveChoice(provider,choice);repaint(root,ui,{dragging:target});
  return true;
}
