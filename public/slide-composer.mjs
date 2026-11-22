import {DOCUMENT_MODELS,documentProvider} from '../functions/document-models.mjs';
// The run as a timeline, like a task list (2026-11-22, user: "작업같은 건 너가 하는 것처럼 타임차트로 보여주면 좋을 거 같은데"):
// sent → picked up → reading → writing (minutes) → uploading; the current step turns, failure marks the step it stopped at.
// labels: the same steps under other names (회의록 정리, 이슈 고치기: functions/ai-jobs.mjs); detail: what the runner runs.
export function runTimeline(job,t,now=Date.now(),labels={}){
  const order=['sent','claimed','reading','writing','uploading'],at=job.failure?Math.max(1,order.indexOf(job.stage||'writing')):job.running?order.indexOf(job.stage||'writing'):1;
  const minutes=job.startedAt?Math.max(0,Math.floor((now-job.startedAt)/60000)):null;
  const label={sent:'요청 보냄',claimed:'실행기가 가져감',reading:'요청과 팀 결정 읽기',writing:'문서 만들기',uploading:'자료실에 올리기',...labels};
  const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
  // Under the step it is on: what the AI has written so far and when the runner last beat; under a failed step, why.
  const under=state=>state==='failed'?`<p class="run-now is-failed">${esc(job.failureReason||t(job.failure==='no-file'?'요청한 형식의 파일을 만들지 못했어요.':'실행기 창에서 오류를 확인해 주세요.'))}</p>`
    :state==='active'&&!job.running?`<p class="run-now">${t(job.seen?'실행기가 다시 가져가기를 기다리고 있어요.':'켜 둔 실행기가 가져가기를 기다리고 있어요.')}</p>`
    :state==='active'&&job.activity?`<p class="run-now${now-(Number(job.beatAt)||now)>=90000?' is-stale':''}">${esc(job.activity)} · <span aria-live="off" data-run-beat="${Number(job.beatAt)||0}">${beatText(job.beatAt,t,now)}</span></p>`:'';
  return `<ol class="run-timeline">${order.map((k,i)=>{const state=i<at||(i===at&&k==='sent')?'done':i===at?(job.failure?'failed':'active'):'todo';
    return `<li class="is-${state}"><span aria-hidden="true"></span><div>${t(label[k])}${k==='claimed'&&state==='done'&&job.detail?` <small>${esc(job.detail)}</small>`:''}${state==='active'&&k==='writing'&&minutes!==null?` <small>${minutes<1?t('방금 시작'):t('{n}분째',{n:minutes})}</small>`:''}${under(state)}</div></li>`;}).join('')}</ol>`;
}
// How fresh the runner's last beat is (it beats every 20 seconds): past a minute and a half it has probably stopped.
export function beatText(at,t,now=Date.now()){
  const s=Math.max(0,Math.round((now-(Number(at)||now))/1000));
  return s>=90?t('실행기 신호가 {n}분째 없어요. 실행기 창을 확인해 주세요.',{n:Math.max(1,Math.floor(s/60))}):s<5?t('방금 신호'):t('{n}초 전 신호',{n:s});
}
// The beat ages on screen between refreshes.
export function tickBeats(root,t,now=Date.now()){
  for(const el of root.querySelectorAll?.('[data-run-beat]')||[]){const at=Number(el.dataset.runBeat),text=beatText(at,t,now);if(el.textContent!==text)el.textContent=text;el.closest('.run-now')?.classList.toggle('is-stale',now-at>=90000);}
}
// Where a running document is (2026-11-22, user: "어디까지 했는지 못 보나?"): the runner's stage and how long ago it began.
export function runningStatus(job,t,now=Date.now()){
  const stage={reading:'요청과 팀 결정을 읽고 있어요',writing:'AI가 문서를 만들고 있어요',uploading:'만든 문서를 올리고 있어요'}[job.stage]||'AI가 문서를 만들고 있어요';
  const minutes=job.startedAt?Math.max(0,Math.floor((now-job.startedAt)/60000)):null;
  const when=minutes===null?'':minutes<1?t('방금 시작'):t('{n}분째',{n:minutes});
  return `${t(stage)}${when?` · ${when}`:''}${minutes>=8?` ${t('오래 걸리고 있어요. 실행기 창을 확인해 주세요.')}`:''}`;
}
import {nodeTitle} from './node-preview.mjs';
import {mergeDraft,sameDraft} from './draft-merge.mjs';
import {documentPrompt} from './document-prompt.mjs';
import {outlineMarkdown} from './outline-markdown.mjs';
import {renderMarkdown} from './markdown-preview.mjs';
import {NODE_TYPES,CLAIMS,claimOf} from '../functions/project-types.mjs';
import {renderNodeAssets,renderMaterials,sourceTitle,sourcePreview} from './preparation-form.mjs';
import {evidenceType} from './evidence.mjs';
import {SLIDE_KINDS,OTHER_SLIDE,slideKind,ruleSlideKind,slideKey} from '../functions/slide-kinds.mjs';
import {moveItem,orderGrip,mountReordering} from './reorder.mjs';
import {mountDocumentWriters,focusWriting} from './document-writer.mjs';
import {exportToNotion} from './notion.mjs';

// A palette drag copies a reference; a drag from a page moves it. The graph itself never changes.
export function transferSlideNode(sections,{id,from=null,to=null,index,field='nodeIds'}={}){
 if(!['nodeIds','sourceIds'].includes(field)||typeof id!=='string'||from!==null&&(!Number.isInteger(from)||!sections[from]?.[field]?.includes(id))||to!==null&&(!Number.isInteger(to)||!sections[to]))return false;
 if(from===null&&to===null)return false;
 const target=to===null?null:sections[to][field]||[],origin=from===null?null:sections[from][field];
 if(target?.includes(id)&&from!==to)return false;
 if(target&&from!==to&&target.length>=(field==='sourceIds'?20:60))return false;
 if(from===to){const at=target.indexOf(id),next=index===undefined?target.length-1:Math.max(0,Math.min(target.length-1,index));return moveItem(target,at,next);}
 if(origin)origin.splice(origin.indexOf(id),1);
 if(target){target.splice(index===undefined?target.length:Math.max(0,Math.min(target.length,index)),0,id);sections[to][field]=target;}
 return true;
}
const formatName=f=>f==='md'?'Markdown':f.toUpperCase();
const canvaTypes=new Set(['application/pdf','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
// Canva shows only once the operator has set it up (2026-11-22, user: "Canva 연동은 뭐 안 되는데..?"); until then the button only
// downloaded the file and opened canva.com.
let canvaReady=false;export const setCanvaReady=v=>{canvaReady=!!v;};
export function deckResultCards(decks,{members=[],t,esc,icon}){
 const who=uid=>members.find(m=>m.uid===uid)?.name||t('팀원');
 return Object.entries(decks).sort((a,b)=>b[1].createdAt-a[1].createdAt).map(([id,d])=>{
  const format=d.file.name?.includes('.')?formatName(d.file.name.split('.').at(-1).toLowerCase()):'';
  const count=d.slideCount??d.previews?.length??0,canva=canvaTypes.has(d.file.type)||/\.(pptx|pdf|docx)$/i.test(d.file.name||'');
  const file=`data-file="${esc(d.file.path)}" data-name="${esc(d.file.name)}"`;
  return `<article class="deck-item"><header><div><strong>${esc(d.title)}</strong><small>${esc(who(d.by))}${d.agent?`, ${esc(d.agent)}`:''} · ${new Date(d.createdAt).toLocaleDateString()}${format?` · ${esc(format)}`:''}${count?` · ${t('{n}장',{n:count})}`:''}</small></div>
  <div class="deck-actions"><button type="button" data-workspace-action="material-download" data-id="${esc(d.file.path)}" data-tab="${esc(d.file.name)}">${icon('download')} ${t('내려받기')}</button>
  ${/\.pdf$/i.test(d.file.name||'')||d.file.type==='application/pdf'||d.previewPdf?`<button type="button" data-workspace-action="deck-preview" data-file="${esc(d.previewPdf||d.file.path)}" data-name="${esc(d.file.name)}">${icon('eye')} ${t('미리보기')}</button>`:''}
  ${canva&&canvaReady?`<button type="button" data-workspace-action="deck-canva" data-id="${esc(id)}" ${file}>${t('Canva에서 편집')}</button>`:''}</div></header>
  ${d.asked?`<p class="deck-count${d.slideCount!=null&&(d.slideCount<d.asked.min||d.slideCount>d.asked.max)?' is-outside':''}">${t('요청한 장 수 {min}~{max}장',{min:d.asked.min,max:d.asked.max})}${d.slideCount==null?` · ${t('장 수 미확인')}`:''}</p>`:''}
  ${d.note?`<p class="deck-note">${esc(d.note)}</p>`:''}
  ${d.previews?.length?`<div class="deck-previews">${d.previews.map((p,i)=>`<img data-storage-src="${esc(p)}" alt="${esc(t('{n}번째 장',{n:i+1}))}">`).join('')}</div>`:''}</article>`;
 }).join('');
}
export function mountSlideComposer(root,{decks={},deckBrief={},deckFiles={},saveBrief,readTemplate,upload,aiConnections=[],automaticRun=false,pptJob,reportJob,cancelDeck,aiCanSend=false,deckPending=false,reportPending=false,deckSeen=false,reportSeen=false,requestDeck,outlineMode='nodes',rememberOutlineMode=()=>{},members=[],questions=[],value,cached,graph,sources=[],classifySlide,remember=()=>{},save,reload,copy,imageUrl,constraints={},title='',t,esc,icon}){
 let baseline=structuredClone(cached?.baseline||value||{revision:0,sections:[]}),incoming=null,refreshing=false,remoteStamp,requestingDeck=false,deckError='';
 let draft=structuredClone(cached||value||{revision:0,sections:[]}),dirty=!!cached,current=0,query='',mode=outlineMode,shelf='nodes',preview=false,error='',asking=new Set(),asked=new Map(),kindTimer=null,timer=null,saving=null,pendingSave=null,disposed=false,drag=null,ignoreClickUntil=0;
 delete draft.baseline;
 const shape=v=>({order:v.sections.map(s=>s.id),pages:Object.fromEntries(v.sections.map(s=>[s.id,s]))}),restore=v=>v.order.filter(id=>v.pages[id]).map(id=>v.pages[id]),keep=()=>remember(dirty?{...structuredClone(draft),baseline:structuredClone(baseline)}:null);
 let others=[],tell=()=>{},pointer={},queuedRemote=null,writers=null;
 const briefDrafts={},referenceLinks={},dirtyBriefs=new Set(),execution={ppt:{},report:{}};
 let briefBusy=false,briefStatus='',briefError='',advancedOpen=false;
 const receivers=automaticRun?aiConnections.filter(ai=>ai.runner):aiConnections;
 const receiver=kind=>receivers.find(ai=>ai.id===execution[kind].recipient)||(automaticRun?receivers[0]:null);
 const readyToSend=aiCanSend&&(!automaticRun||receivers.length>0);
 const formats={ppt:['pptx','pdf'],report:['docx','hwpx','pdf','md']};
 const briefFor=kind=>briefDrafts[kind]??=structuredClone(deckBrief[kind]||{});
 const fileAccept={report:'.hwp,.hwpx,.docx,.pdf',ppt:'.pptx,.potx,.pdf',reference:'.png,.jpg,.jpeg,.webp,.pdf,.pptx'};
 const updateBrief=(kind,patch)=>{Object.assign(briefFor(kind),patch);dirtyBriefs.add(kind);briefStatus='';};
 async function persistBrief(kind){
  if(!saveBrief||!dirtyBriefs.has(kind)&&deckBrief[kind])return;
  const current=briefFor(kind),{slideMin,slideMax,...brief}=current,range=current.slides||{};
  if(kind==='ppt'&&(slideMin!==undefined||slideMax!==undefined)){
   const min=slideMin===undefined?range.min:slideMin,max=slideMax===undefined?range.max:slideMax;
   brief.slides=min==null&&max==null?null:{min,max};
  }
  deckBrief=await saveBrief({kind,revision:deckBrief.revision||0,brief:{...brief,format:brief.format||formats[kind][0]}});
  briefDrafts[kind]=structuredClone(deckBrief[kind]);dirtyBriefs.delete(kind);
 }
 const fileName=f=>esc(f.name||f.title||f.url||'');
 function renderBrief(kind){
  if(!saveBrief)return '';
  const b=briefFor(kind),isPpt=kind==='ppt',source=b.template,refs=b.references||[],doc=source&&deckFiles[source.path];
  const number=(field,label,value,max,placeholder='')=>`<label><span>${t(label)}</span><input type="number" min="1" max="${max}" inputmode="numeric" data-brief-field="${field}" value="${esc(value??'')}" placeholder="${placeholder}"></label>`;
  const picker=(type,label,accept)=>`<label class="deck-file-picker">${icon('file')} ${t(label)}<input type="file" data-brief-file="${type}" accept="${accept}" class="sr-only"></label>`;
  const remove=(key,label)=>`<button type="button" class="icon-button" data-brief-remove="${key}" aria-label="${t(label)}" title="${t(label)}">${icon('close')}</button>`;
  return `<fieldset class="deck-brief" ${requestingDeck||briefBusy?'disabled':''}>
   <label class="deck-brief-format"><span>${t('받을 파일 형식')}</span><select data-brief-field="format">${formats[kind].map(f=>`<option value="${f}" ${(b.format||formats[kind][0])===f?'selected':''}>${formatName(f)}</option>`).join('')}</select></label>
   <section class="deck-brief-fields">
     <h4>${t(isPpt?'발표 조건':'보고서 조건')}</h4>
    <div class="deck-brief-columns"><div class="deck-brief-main">
    ${isPpt?`<div class="deck-brief-numbers">${number('minutes','발표 시간(분)',b.minutes,60)}${number('slideMin','최소 장 수',b.slideMin===undefined?b.slides?.min:b.slideMin,80,b.minutes?Math.max(1,Math.round(b.minutes/1.5)):'')}${number('slideMax','최대 장 수',b.slideMax===undefined?b.slides?.max:b.slideMax,80,b.minutes||'')}</div><p class="deck-brief-help">${t('장 수를 비워두면 발표 시간에 맞춰 범위를 제안해요.')}</p>`:''}
    <label><span>${t(isPpt?'발표 대상':'보고서 대상')}</span><input type="text" data-brief-field="audience" maxlength="120" placeholder="${t(isPpt?'예시 · 지도교수와 수강생':'예시 · 팀원과 지도교수')}" value="${esc(b.audience||'')}"></label>
    <label><span>${t('AI에게 전할 내용')}</span><textarea data-brief-field="note" maxlength="500" rows="3">${esc(b.note||'')}</textarea></label>
    ${isPpt?`<label class="deck-brief-check"><input type="checkbox" data-brief-field="notes" ${b.notes?'checked':''}> ${t('발표자 노트 포함')}</label>`:''}
    </div><div class="deck-brief-files">
    <div class="deck-brief-attachment">${source?`<div class="deck-brief-file">${icon('file')}<strong>${fileName(source)}</strong>${remove('template','양식 빼기')}</div>`:''}
     ${upload?picker('template',source?'양식 바꾸기':'양식 넣기',fileAccept[kind]):''}
     ${doc?.markdown?`<details><summary>${t('읽어 온 양식 내용')}</summary><pre>${esc(doc.markdown)}</pre>${doc.cut?`<p>${t('미리보기는 일부만 보여요. AI에도 원본 파일을 보내요.')}</p>`:''}</details>`:source&&readTemplate?`<button type="button" class="text" data-brief-read>${t('양식 내용 읽기')}</button>`:''}</div>
    ${isPpt?`<div class="deck-brief-attachment"><span>${t('디자인 참고 자료')}</span>${refs.map((f,i)=>`<div class="deck-brief-file">${icon(f.url?'link':'file')}<span>${fileName(f)}</span>${remove(i,'참고 자료 빼기')}</div>`).join('')}
     ${refs.length<5?`<div class="deck-reference-input"><input type="url" data-brief-link aria-label="${t('참고 자료 링크')}" placeholder="https://" value="${esc(referenceLinks[kind]||'')}"><button type="button" data-brief-add-link>${t('링크 추가')}</button></div>${upload?picker('reference','참고 파일 넣기',fileAccept.reference):''}`:''}</div>`:''}
    </div></div>
    <button type="button" data-brief-save>${t('요청 조건 저장')}</button>
   </section>
   ${receivers.length||!automaticRun?`<details data-deck-advanced ${advancedOpen?'open':''}><summary>${t('AI 고급 설정')}</summary>
    <div class="deck-advanced-fields">
     <label><span>${t('요청을 받을 AI')}</span><select data-deck-execution="recipient">${!automaticRun?`<option value="">${t('연결한 AI에서 받기')}</option>`:''}${receivers.map(ai=>`<option value="${esc(ai.id)}" ${receiver(kind)?.id===ai.id?'selected':''}>${esc(ai.label)}</option>`).join('')}</select></label>
     <label><span>${t('모델')}</span><select data-deck-execution="model"><option value="">${t('AI 기본값')}</option>${(DOCUMENT_MODELS[receiver(kind)?.runner||documentProvider(receiver(kind)?.label)]||[]).map(([id,label])=>`<option value="${id}" ${execution[kind].model===id?'selected':''}>${label}</option>`).join('')}</select></label>
     <label><span>${t('추론 강도')}</span><select data-deck-execution="effort">${[['','AI 기본값'],['low','낮음'],['medium','보통'],['high','높음']].map(([value,label])=>`<option value="${value}" ${(execution[kind].effort||'')===value?'selected':''}>${t(label)}</option>`).join('')}</select></label>
    </div><p class="deck-brief-help">${t(automaticRun?'선택한 모델과 추론 강도로 문서를 만들어요.':'모델과 추론 강도는 요청에 함께 전해요. AI에서 적용 여부를 확인하세요.')}</p>
   </details>`:''}
  </fieldset>`;
 }
 async function briefAction(action){
  if(briefBusy||requestingDeck)return;
  briefBusy=true;briefError='';briefStatus='';render();
  try{await action();}catch(error){briefError=error.message;}
  finally{briefBusy=false;if(alive())render();}
 }
 async function readBriefFile(file){
  try{deckFiles[file.path]=await readTemplate(file.path);}
  catch(error){throw Error(`${error.message} ${t('원본 파일은 요청에 포함돼요.')}`);}
 }

 const alive=()=>!disposed&&root.isConnected!==false,node=id=>graph.nodes.find(n=>n.id===id&&!n.temporary&&!n.removed);
 const symbol=n=>`<span class="neighbor-symbol role-${esc(n.role||'')}">${icon(NODE_TYPES.nodes[n.role]?.icon||'map')}</span>`;
 const context=n=>{if(n.role==='problem')return '';const seen=new Set([n.id]);let layer=[n.id];for(let depth=0;depth<3;depth++){layer=[...new Set(graph.edges.filter(e=>!e.memo).flatMap(e=>layer.includes(e.from)?[e.to]:layer.includes(e.to)?[e.from]:[]))].filter(id=>!seen.has(id));layer.forEach(id=>seen.add(id));const problems=layer.map(node).filter(n=>n?.role==='problem');if(problems.length)return problems.map(n=>n.content).join(' / ');}return '';};
 const candidates=()=>graph.nodes.filter(n=>!n.temporary&&!n.removed&&!['question','memo-add'].includes(n.kind)).map(n=>({node:n,context:context(n)}));
 // Which claim a node serves: its own role, or for 자료 the node it is attached to.
 const claim=n=>claimOf(n.role)||((n.role||n.kind)==='evidence'?graph.edges.filter(e=>!e.memo&&(e.from===n.id||e.to===n.id)).map(e=>claimOf(node(e.from===n.id?e.to:e.from)?.role)).find(Boolean):null);
 const pick=({node:n,context})=>`<button type="button" class="slide-pick" data-slide-node="${esc(n.id)}" data-slide-drag="${esc(n.id)}" aria-pressed="${!!draft.sections[current]?.nodeIds.includes(n.id)}"><span class="slide-pick-label">${symbol(n)}<strong>${t(n.label||'메모')}</strong>${icon(draft.sections[current]?.nodeIds.includes(n.id)?'check':'plus')}</span><span class="slide-pick-content">${esc(nodeTitle(n.content))}</span>${context?`<small class="slide-pick-context">${esc(context)}</small>`:''}</button>`;
 // The palette is grouped by the claim each node serves, so an empty claim shows before the slides are written.
 const palette=()=>{const shown=candidates().filter(({node:n,context})=>[n.content,t(n.label||'메모'),context].join(' ').toLocaleLowerCase().includes(query));if(!shown.length)return `<p class="slide-library-empty">${t('고를 노드가 없어요.')}</p>`;
  const group=(c,items,empty)=>items.length||!query&&empty?`<section class="slide-claim"><h4>${esc(t(c.label))}<small>${esc(t(c.ask))}</small></h4>${items.length?items.map(pick).join(''):`<p class="slide-claim-empty" style="--claim-bg:${c.colors?.bg||'#f4f6f9'};--claim-ink:${c.colors?.ink||'#68758d'}">${icon(c.icon||'info')}${esc(t('비어 있어요'))}</p>`}</section>`:'';
  return CLAIMS.map(c=>group(c,shown.filter(x=>claim(x.node)?.id===c.id),true)).join('')+group({label:'그 밖',ask:'메모와 어느 주장에도 속하지 않는 노드',sessions:[]},shown.filter(x=>!claim(x.node)),false);};
 // A slide's kind: a manual pick, else the rules, else Jev's answer for this exact content (asked when the rules cannot tell).
 const roleOf=id=>{const n=node(id);return n?.role||n?.kind;},source=id=>sources.find(s=>s.id===id);
 const ruled=(s,i)=>ruleSlideKind(s,{index:i,count:draft.sections.length,roleOf});
 const kindOf=(s,i)=>s.kind?.manual?s.kind.id:ruled(s,i)||(s.kind&&s.kind.key===slideKey(s)?s.kind.id:null);
 const kindMenu=(s,i)=>{const id=kindOf(s,i),k=slideKind(id),auto=asking.has(s.id)?t('분류 중…'):k&&!s.kind?.manual?t('자동 분류: {label}',{label:t(k.label)}):t('자동 분류');return `<label class="slide-kind${k?` slide-kind-${k.id}`:''}">${k?icon(k.icon):''}<select data-slide-kind="${i}" aria-label="${t('슬라이드 종류')}"><option value="auto"${s.kind?.manual?'':' selected'}>${esc(auto)}</option>${[...SLIDE_KINDS,OTHER_SLIDE].map(c=>`<option value="${c.id}"${s.kind?.manual&&s.kind.id===c.id?' selected':''}>${t(c.label)}</option>`).join('')}</select></label>`;};
 const uses=s=>(s.uses||[]).map(u=>`<span class="slide-source-use${draft.sections[current]?.nodeIds.includes(u.nodeId)?' is-here':''}">${t(u.label||'노드')}: ${esc(u.content||'')}</span>`).join('');
 const shelfSources=()=>sources.filter(s=>[sourceTitle(s.material,t),...(s.uses||[]).map(u=>u.content)].join(' ').toLocaleLowerCase().includes(query)).map(s=>{const on=!!draft.sections[current]?.sourceIds?.includes(s.id);return `<article class="slide-pick-source" data-slide-drag="${esc(s.id)}" data-drag-field="sourceIds"><button type="button" class="slide-source-pick" data-slide-source="${esc(s.id)}" aria-pressed="${on}">${sourcePreview(s.material,{t,esc,icon})}<span class="slide-pick-add">${icon(on?'check':'plus')}</span></button>${s.uses?.length?`<div class="slide-source-uses">${uses(s)}</div>`:''}</article>`;}).join('')||`<p class="slide-library-empty">${t('자료실에 자료가 없어요.')}</p>`;
 const tabs=(key,items,value,label)=>`<div class="slide-segments" role="group" aria-label="${t(label)}" data-slide-segments="${key}"><span class="slide-segment-pill" aria-hidden="true"></span>${items.map(([id,text,glyph])=>`<button type="button" data-${key}="${id}" aria-pressed="${value===id}">${icon(glyph)}<span>${t(text)}</span></button>`).join('')}</div>`;
 function positionTabs(before){for(const track of root.querySelectorAll('[data-slide-segments]')){const pill=track.querySelector('.slide-segment-pill'),button=track.querySelector('[aria-pressed=true]');if(!pill||!button)continue;const x=button.offsetLeft,w=button.offsetWidth;Object.assign(pill.style,{left:`${x}px`,width:`${w}px`});const old=before?.key===track.dataset.slideSegments?before:null;if(old&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)pill.animate?.([{left:`${old.x}px`,width:`${old.w}px`},{left:`${x}px`,width:`${w}px`}],{duration:320,easing:'cubic-bezier(.22,.68,0,1)'});}}
 const tabPosition=el=>({key:el.parentElement?.dataset.slideSegments,x:el.parentElement?.querySelector('[aria-pressed=true]')?.offsetLeft,w:el.parentElement?.querySelector('[aria-pressed=true]')?.offsetWidth});
 const kinds=()=>draft.sections.map((s,i)=>kindOf(s,i)),markdown=()=>outlineMarkdown(draft,graph,{title,sources,kinds:kinds(),questions,t}),prompt=format=>documentPrompt({format,markdown:markdown(),title,constraints,deliver:format==='ppt',t}),output=()=>mode==='markdown'?markdown():prompt(mode);
 const errors=()=>incoming?`<section class="shared-conflict" role="alert"><p>${t('같은 내용을 함께 수정했어요. 어느 변경을 반영할까요?')}</p><details><summary>${t('수정 내용 비교')}</summary><h4>${t('내 변경')}</h4><pre>${esc(markdown())}</pre><h4>${t('팀원 변경')}</h4><pre>${esc(outlineMarkdown(incoming.outline,incoming.graph||graph,{title,sources:incoming.sources||sources,t}))}</pre></details><div><button type="button" data-slide-resolve="local">${t('내 변경 반영')}</button><button type="button" data-slide-resolve="remote">${t('팀원 변경 반영')}</button></div></section>`:error?`<p role="alert">${esc(error)} <button type="button" class="text" data-slide-retry>${t('다시 시도')}</button></p>`:'';
 function update(){if(!alive())return;const el=root.querySelector('[data-slide-errors]');if(el)el.innerHTML=errors();const preview=root.querySelector('[data-prompt-text]');if(preview)preview.value=output();const doc=root.querySelector('[data-outline-preview]');if(doc)doc.innerHTML=renderMarkdown(markdown());const raw=root.querySelector('[data-outline-text]');if(raw)raw.value=markdown();}
 function render(before){
  // The slide body is a rich-text writer; keep its caret when the slide re-renders under it.
  const typing=root.ownerDocument?.activeElement?.closest?.('.document-writer')?.querySelector('textarea[data-section-memo]'),at=typing?.documentWriter?.selection();
  writers?.dispose();writers=null;
  clearDrag();
  current=Math.max(0,Math.min(current,draft.sections.length-1));const slide=draft.sections[current];
  const pages=`<aside class="slide-navigation"><div class="slide-thumbnails" data-order-list="outline">${draft.sections.map((s,i)=>`<div class="slide-thumbnail-row" data-order-item="${i}" data-slide-drop="${i}"><div class="slide-thumbnail-number">${i+1}${orderGrip({t,icon})}</div><button class="slide-thumbnail" type="button" data-slide-select="${i}" aria-pressed="${i===current}"><strong data-thumbnail-title="${i}">${esc(s.title?.trim()||t('제목 없음'))}</strong><span class="slide-peer-dots" data-peer-slot="${esc(s.id)}"></span>${s.nodeIds.slice(0,3).map(id=>`<span>${esc(node(id)?.content||t('대상 없음'))}</span>`).join('')}</button></div>`).join('')}</div><button class="slide-add text" type="button" data-section-add ${draft.sections.length>=20?'disabled':''}>${icon('plus')} ${t('장 추가')}</button></aside>`;
  const cards=slide?.nodeIds.map((id,i)=>{const n=node(id);return `<article class="slide-node" data-slide-drag="${esc(id)}" data-from="${current}" data-drop-index="${i}"><header>${n?symbol(n):icon('info')}<strong>${t(n?.label||'대상 없음')}</strong>${n&&claim(n)?`<small class="slide-node-claim">${esc(t(claim(n).label))}</small>`:''}<button type="button" class="order-grip" data-slide-drag="${esc(id)}" data-from="${current}" aria-label="${t('순서 바꾸기')}">${icon('grip')}</button><button type="button" class="icon-button" data-slide-remove-node="${esc(id)}" aria-label="${t('슬라이드에서 빼기')}">${icon('close')}</button></header><p>${esc(n?.content||t('대상 없음'))}</p>${n?renderNodeAssets(n,{t,esc,icon}):''}</article>`;}).join('');
  const attached=(slide?.sourceIds||[]).map(id=>{const s=source(id);return s?`<article class="slide-source" data-slide-drag="${esc(id)}" data-drag-field="sourceIds" data-from="${current}" data-drop-index="${slide.sourceIds.indexOf(id)}"><header>${icon(s.material.question?'question':'file')}<strong>${esc(sourceTitle(s.material,t))}</strong>${evidenceType(s.material,{t,esc,icon})}<button type="button" class="order-grip" data-slide-drag="${esc(id)}" data-drag-field="sourceIds" data-from="${current}" aria-label="${t('순서 바꾸기')}">${icon('grip')}</button><button type="button" class="icon-button" data-slide-remove-source="${esc(id)}" aria-label="${t('슬라이드에서 빼기')}">${icon('close')}</button></header>${renderMaterials({blocks:s.material.blocks||[]},{t,esc,icon})}${s.uses?.length?`<p class="slide-source-uses"><span>${t('연결')}</span>${uses(s)}</p>`:''}</article>`:'';}).join('');
  const report=mode==='report',pending=report?reportPending:deckPending,seen=report?reportSeen:deckSeen,job=report?reportJob:pptJob;
  const setup=`<div class="deck-runner-setup"><h4>${t('문서 자동 실행 연결')}</h4><p>${t('플러그인에 포함된 실행기를 켜고 브라우저에서 이 프로젝트를 연결하세요. 실행기가 켜져 있으면 요청한 문서가 자동으로 자료실에 돌아와요.')}</p><a href="./tmgo-document-runner.mjs" download>${t('실행기 내려받기')}</a><code>node tmgo-document-runner.mjs codex</code><small>${t('Claude Code는 claude, Antigravity는 antigravity를 입력하세요.')}</small><button type="button" data-workspace-action="request-refresh">${icon('refresh')} ${t('연결 확인')}</button></div>`;
  const requestStatus=job?.failure?t(job.failure==='no-file'?'요청한 형식의 파일을 만들지 못했어요.':'문서 생성에 실패했어요. 실행기에서 상태를 확인하세요.'):job?.running?runningStatus(job,t):job?.automatic||automaticRun&&!seen?t('자동 실행기가 요청을 가져가기를 기다리고 있어요.'):t(seen?'AI가 요청을 확인했어요.':'AI가 요청을 읽기를 기다리고 있어요.');
  const documentRequest=`<section class="ppt-request"><span class="ppt-request-icon" aria-hidden="true">${icon(report?'report':'slides')}</span><div>
    <h3>${t(report?'보고서 만들기':'발표 자료 만들기')}</h3><p>${t(report?'지금 구성과 관련 자료로 보고서를 요청해요.':'지금 구성과 관련 자료로 발표 파일을 요청해요.')}</p>
    ${renderBrief(report?'report':'ppt')}
    ${briefStatus?`<p role="status">${esc(briefStatus)}</p>`:''}${briefError?`<p class="deck-brief-error" role="alert">${esc(briefError)}</p>`:''}
    <div class="ppt-request-actions">${pending?`<div class="ai-request-status${job?.automatic?' is-automatic':''}">${job?.automatic?runTimeline(job,t):`<p role="status"><strong>${requestStatus}</strong> ${automaticRun?'':t(seen?'파일이 오면 자료실의 결과물 탭에도 쌓여요.':report?'연결한 AI에서 이 프로젝트를 열고 “팀플에 맡긴 보고서 만들어 줘”라고 말해 보세요.':'연결한 AI에서 이 프로젝트를 열고 “팀플에 맡긴 PPT 만들어 줘”라고 말해 보세요.')}</p><button type="button" data-workspace-action="request-refresh">${icon('refresh')} ${t('결과 확인')}</button>`}${typeof pending==='string'&&cancelDeck?`<button type="button" data-deck-cancel="${esc(pending)}">${t(job?.failure?'요청 지우기':'요청 취소')}</button>`:''}</div>`:readyToSend&&requestDeck?`<button type="button" class="primary" data-deck-request ${requestingDeck?'disabled':''}>${icon('spark')} ${t(automaticRun?(report?'보고서 만들기':'PPT 만들기'):(report?'내 AI에 보고서 맡기기':'내 AI에 PPT 만들기 맡기기'))}</button>`:automaticRun?setup:`<button type="button" data-workspace-action="open-ai-settings">${t('AI 연결 설정')}</button>`}</div>
    ${deckError?`<p class="workspace-status" role="alert">${esc(deckError)}</p>`:''}</div></section>`;
  const editor=slide?`<section class="slide-composer"><div class="slide-composer-toolbar">${tabs('composer-mode',[['nodes','장 편집','slides'],['markdown','마크다운','file'],['report','보고서','report'],['ppt','PPT','slides']],mode,'구성 보기')}${reload?`<button type="button" class="icon-button" data-slide-refresh aria-label="${t('팀원 변경 불러오기')}" title="${t('팀원 변경 불러오기')}">${icon('refresh')}</button>`:''}${mode==='nodes'?`<button type="button" class="icon-button" data-section-remove="${current}" aria-label="${t('슬라이드 지우기')}">${icon('trash')}</button>`:''}</div>${mode==='nodes'?`<div class="slide-canvas" data-slide-drop="${current}"><div class="slide-peers" data-slide-peers aria-hidden="true"></div><span class="slide-peer-typing" data-peer-typing="title"></span>${kindMenu(slide,current)}<textarea class="slide-direct-title" data-section-title="${current}" aria-label="${t('슬라이드 제목')}" maxlength="100" rows="1" placeholder="${esc(t('제목 없이 작성할 수 있어요.'))}">${esc(slide.title||'')}</textarea><label class="slide-memo"><span>${t('본문')}</span><span class="slide-peer-typing" data-peer-typing="memo"></span><textarea data-section-memo="${current}" maxlength="4000" rows="6" placeholder="${t('이 장에서 할 이야기를 자유롭게 적어 주세요.')}">${esc(slide.memo||'')}</textarea></label><div class="slide-canvas-nodes">${cards||(attached?'':`<div class="slide-canvas-empty">${icon('slides')}<p>${t('노드나 자료를 이 장에 담으세요.')}</p></div>`)}</div>${attached?`<section class="slide-sources"><h4>${t('자료')}</h4>${attached}</section>`:''}</div>`:['ppt','report'].includes(mode)?documentRequest:`<section class="document-prompt"><header><p>${t(mode==='markdown'?'장 순서와 본문, 판단의 맥락과 자료를 글로 이었어요. 고치려면 장 구성을 바꾸세요.':'위 마크다운 초안을 바탕으로 보고서를 쓰게 하는 프롬프트예요.')}</p><div class="prompt-actions">${mode==='markdown'?`<button type="button" class="markdown-toggle" role="switch" aria-checked="${preview}" data-outline-preview-toggle>${t('미리보기')}<span aria-hidden="true"></span></button>`:''}${mode==='markdown'?`<button type="button" class="text notion-action" data-slide-notion>${icon('notion')} ${t('노션으로 보내기')}</button>`:''}<button type="button" data-prompt-copy aria-label="${t(mode==='markdown'?'마크다운 복사':'프롬프트 복사')}"><span data-copy-icon>${icon('copy')}</span></button></div></header>${mode==='markdown'?(preview?`<article class="outline-document markdown-body" data-outline-preview>${renderMarkdown(markdown())}</article>`:`<textarea class="outline-text" data-outline-text readonly aria-label="${t('마크다운')}" rows="22">${esc(markdown())}</textarea>`):`<textarea data-prompt-text readonly aria-label="${t('생성할 문서의 프롬프트')}" rows="22">${esc(output())}</textarea>`}</section>`}</section>`:`<section class="slide-start slide-canvas-empty">${icon('slides')}<h2>${t('발표와 보고서의 흐름을 만들어 보세요.')}</h2><p>${t('팀원들과 발표 논리와 흐름을 정리해보세요.')}</p><button type="button" class="primary" data-section-add>${icon('plus')} ${t('첫 장 만들기')}</button></section>`;
  // What teammates' AI made from this outline (decks.mjs): preview, download, open in Canva. Newest first.
  const deckList=Object.fromEntries(Object.entries(decks).filter(([,d])=>mode==='report'?d.kind==='report':d.kind!=='report'));
  // Results live in their own tab now (2026-11-22); the outline keeps one line pointing there so the editor stays clean.
  const deckSection=Object.keys(deckList).length?`<p class="deck-results-link">${icon('download')}<span>${t('이 개요로 만든 결과물 {n}개',{n:Object.keys(deckList).length})}</span><button type="button" class="text" data-workspace-action="project-tab" data-tab="results">${t('결과물에서 보기')}</button></p>`:'';
  root.innerHTML=`<section class="slide-workspace">${deckSection}<div data-slide-errors>${errors()}</div><div class="slide-layout${slide?(mode==='nodes'?'':['ppt','report'].includes(mode)?' is-ppt':' is-empty'):' is-empty'}">${slide&&mode==='nodes'?pages:''}${editor}<aside ${slide&&['ppt','report'].includes(mode)?'hidden':''} class="slide-library" data-slide-drop="library"><header class="slide-library-heading"><h3>${t('아이디어에서 가져오기')}</h3></header>${tabs('slide-shelf',[['nodes','노드','map'],['sources','자료','file']],shelf,'가져올 것')}<input type="search" data-slide-search aria-label="${t(shelf==='nodes'?'노드 찾기':'자료 찾기')}" placeholder="${t(shelf==='nodes'?'노드 찾기':'자료 찾기')}" value="${esc(query)}"><div class="slide-library-list" data-slide-library>${shelf==='nodes'?palette():shelfSources()}</div><p class="slide-drop-remove">${icon('minus')} ${t('여기에 놓으면 이 장에서 빠져요.')}</p></aside></div></section>`;
  writers=mountDocumentWriters(root,{t,esc,icon,selector:'textarea[data-section-memo]'});
  if(at){const body=root.querySelector(`textarea[data-section-memo="${current}"]`);if(body)focusWriting(body,at.from,at.to);}
  fitTitle();positionTabs(before);
  loadImages();paintPeers();say();
 }
 // Teammates on the slides tab: dots on the slides they are on, their pointer on the slide I am on, and who is typing where.
 function paintPeers(){
  if(!alive())return;const here=draft.sections[current]?.id;
  for(const slot of root.querySelectorAll('[data-peer-slot]'))slot.innerHTML=others.filter(p=>p.slide===slot.dataset.peerSlot).slice(0,4).map(p=>`<i style="background:${p.color}" title="${esc(p.name)}">${esc([...p.name][0]||'?')}</i>`).join('');
  const layer=root.querySelector('[data-slide-peers]');if(layer)layer.innerHTML=others.filter(p=>p.slide===here&&Number.isFinite(p.x)&&Number.isFinite(p.y)).map(p=>`<span class="slide-peer-cursor" style="left:${p.x*100}%;top:${p.y*100}%;--peer:${p.color}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 1l11 6-5 1.5L6 14z"/></svg><b>${esc(p.name)}</b></span>`).join('');
  for(const mark of root.querySelectorAll('[data-peer-typing]')){const who=others.filter(p=>p.slide===here&&p.field===mark.dataset.peerTyping);mark.innerHTML=who.length?`<span style="--peer:${who[0].color}">${esc(t('{name}님이 쓰는 중',{name:who.map(p=>p.name).join(', ')}))}</span>`:'';}
 }
 function say(){const el=root.ownerDocument?.activeElement,field=el&&root.contains(el)?el.dataset?.sectionTitle!==undefined?'title':el.dataset?.sectionMemo!==undefined?'memo':null:null;tell({slide:draft.sections[current]?.id||null,field,...pointer});}
 function fitTitle(){const el=root.querySelector('[data-section-title]');if(el){el.style.height='auto';el.style.height=el.scrollHeight+'px';}}
 function loadImages(){for(const img of root.querySelectorAll('img[data-storage-src]'))imageUrl?.(img.dataset.storageSrc).then(url=>{if(img.isConnected)img.src=url;},()=>{img.alt=t('사진을 불러오지 못했어요.');});}
 function schedule(){clearTimeout(timer);timer=setTimeout(()=>{void flush().catch(()=>{});},600);}
 function changed(){dirty=true;error='';keep();update();schedule();askLater();}
 function askLater(){clearTimeout(kindTimer);if(classifySlide)kindTimer=setTimeout(askKinds,1000);}
 async function askKinds(){
  for(const [i,s] of draft.sections.entries()){
   const key=slideKey(s);if(!alive()||s.kind?.manual||ruled(s,i)||s.kind?.key===key||asking.has(s.id)||asked.get(s.id)===key||!s.nodeIds.length&&!s.title?.trim())continue;
   asked.set(s.id,key);asking.add(s.id);
   try{const result=await classifySlide({title:(s.title||'').slice(0,100),index:i,count:draft.sections.length,nodes:s.nodeIds.map(node).filter(Boolean).slice(0,12).map(n=>({role:String(n.role||n.kind||'').slice(0,40),content:n.content.slice(0,800)}))});
    if(alive()&&slideKey(s)===key&&!s.kind?.manual&&slideKind(result?.kind)){s.kind={id:result.kind,manual:false,key};changed();}}catch{}
   finally{asking.delete(s.id);if(alive()&&!drag&&!['INPUT','TEXTAREA'].includes(root.ownerDocument?.activeElement?.tagName))render();}
  }
 }
 async function flush(attempt=0){
  clearTimeout(timer);if(saving){await saving;if(dirty&&!disposed)return flush(attempt+1);return;}if(!dirty||disposed)return;
  if(incoming)throw Error(t('겹친 수정 내용을 먼저 확인해 주세요.'));
  const revision=draft.revision||0,payload={sections:structuredClone(draft.sections)};
  pendingSave={revision:revision+1,sections:structuredClone(payload.sections)};saving=(async()=>{try{const result=await save({kind:'outline',value:payload,expectedRevision:revision});if(result.outline.revision>=(draft.revision||0)){draft.revision=result.outline.revision;baseline=structuredClone(result.outline);}if(!disposed){dirty=!sameDraft(shape(draft),shape(baseline));keep();}}catch(err){error=err.message;if(reload&&!disposed&&attempt<1){try{if(receive(await reload())&&draft.revision>revision&&!incoming){error='';return;}}catch{}}throw err;}finally{saving=null;pendingSave=null;update();}})();
  await saving;if(dirty&&!disposed)return flush(attempt+1);
 }
 function receive(data,prefer){
  if(!alive()||!data)return;
  if(data.deckBrief&&(data.deckBrief.revision||0)>(deckBrief.revision||0)&&!dirtyBriefs.size){
   deckBrief=data.deckBrief;deckFiles={...deckFiles,...data.deckFiles};
   delete briefDrafts.ppt;delete briefDrafts.report;
   if(['ppt','report'].includes(mode)&&!root.ownerDocument?.activeElement?.closest?.('.deck-brief'))render();
  }
  if(drag){queuedRemote=data;return;}const latest=data.outline||{revision:0,sections:[]},changed=data.stamp!==remoteStamp;remoteStamp=data.stamp;
  if(latest.revision>(draft.revision||0)){
   if(pendingSave&&latest.revision===pendingSave.revision&&sameDraft(latest.sections,pendingSave.sections)){baseline=structuredClone(latest);draft.revision=latest.revision;dirty=!sameDraft(shape(draft),shape(baseline));keep();return true;}
   const merged=mergeDraft(shape(baseline),shape(draft),shape(latest),prefer);
   if(merged.conflict){incoming=data;update();return false;}
   const id=draft.sections[current]?.id;draft={revision:latest.revision,sections:restore(merged.value)};baseline=structuredClone(latest);incoming=null;error='';dirty=!sameDraft(shape(draft),shape(baseline));current=Math.max(0,draft.sections.findIndex(s=>s.id===id));keep();
  }else if(!changed)return;
  graph=data.graph||graph;sources=data.sources||sources;constraints=data.constraints||constraints;
  if(!drag){const active=root.ownerDocument?.activeElement,key=active?.hasAttribute?.('data-section-title')?'data-section-title':null,start=active?.selectionStart,end=active?.selectionEnd;render();if(key){const input=root.querySelector(`[${key}="${current}"]`);input?.focus();if(Number.isInteger(start))input?.setSelectionRange?.(start,end);}}
  if(dirty&&!incoming)schedule();return true;
 }
 async function refresh(){
  if(disposed||!reload||refreshing)return;
  refreshing=true;try{receive(await reload());}catch(err){error=err.message;update();}finally{refreshing=false;}
 }
 function addSlide(){if(draft.sections.length>=20)return false;draft.sections.push({id:'section:'+crypto.randomUUID(),title:'',nodeIds:[]});current=draft.sections.length-1;return true;}
 function transfer(data){if(!(data.field==='sourceIds'?source(data.id):node(data.id))&&data.from===null)return false;if(transferSlideNode(draft.sections,data)){changed();render();return true;}return false;}
 root.addEventListener('toggle',e=>{if(e.target.hasAttribute?.('data-deck-advanced'))advancedOpen=e.target.open;},true);
 root.addEventListener('change',e=>{
  const type=e.target.dataset?.briefFile,file=e.target.files?.[0],kind=mode;
  if(!type||!file||!upload)return;
  void briefAction(async()=>{
   if(!file.size||file.size>10*1024*1024)throw Error(t('파일은 10MB까지 올릴 수 있어요.'));
   const ext=file.name.split('.').at(-1).toLowerCase();
   if(!fileAccept[type==='template'?kind:'reference'].split(',').includes('.'+ext))throw Error(t('지원하는 파일 형식을 확인해 주세요.'));
   const saved=await upload(file);
   if(type==='template'){updateBrief(kind,{template:saved});if(readTemplate)await readBriefFile(saved);}
   else updateBrief(kind,{references:[...(briefFor(kind).references||[]),saved]});
  });
 });
 root.addEventListener('input',e=>{
  const field=e.target.dataset?.briefField,value=e.target.value,setting=e.target.dataset?.deckExecution;
  if(setting){
   execution[mode][setting]=value;
   if(setting==='recipient'){
    delete execution[mode].model;advancedOpen=true;render();
    root.querySelector('[data-deck-execution="recipient"]')?.focus?.();
   }
   return;
  }
  if(e.target.hasAttribute?.('data-brief-link'))referenceLinks[mode]=value;
  if(!field)return;
  updateBrief(mode,{[field]:field==='notes'?e.target.checked:['minutes','slideMin','slideMax'].includes(field)?value===''?null:Number(value):value});
  if(field==='minutes'){
   const [min,max]=['slideMin','slideMax'].map(k=>root.querySelector(`[data-brief-field="${k}"]`));
   if(min&&max){min.placeholder=value?Math.max(1,Math.round(Number(value)/1.5)):'';max.placeholder=value;}
  }
 });
 root.addEventListener('change',e=>{const i=e.target.dataset?.slideKind;if(i===undefined)return;const s=draft.sections[+i];if(!s)return;if(e.target.value==='auto'){if(!s.kind?.manual)return;delete s.kind;}else if(slideKind(e.target.value))s.kind={id:e.target.value,manual:true};else return;changed();render();});
 root.addEventListener('input',e=>{if(e.target.dataset?.sectionMemo!==undefined){const s=draft.sections[+e.target.dataset.sectionMemo];if(s){if(e.target.value.trim())s.memo=e.target.value;else delete s.memo;changed();}return;}if(e.target.dataset.sectionTitle!==undefined){draft.sections[+e.target.dataset.sectionTitle].title=e.target.value;fitTitle();const title=root.querySelector(`[data-thumbnail-title="${e.target.dataset.sectionTitle}"]`);if(title)title.textContent=e.target.value.trim()||t('제목 없음');changed();}if(e.target.hasAttribute('data-slide-search')){query=e.target.value.toLocaleLowerCase();root.querySelector('[data-slide-library]').innerHTML=shelf==='nodes'?palette():shelfSources();loadImages();}});
 root.addEventListener('click',async e=>{
  const el=e.target.closest('button');if(!el||Date.now()<ignoreClickUntil)return;
  if(el.hasAttribute('data-slide-refresh')){await refresh();return;}
  if(el.dataset.slideResolve&&incoming){receive(incoming,el.dataset.slideResolve);void flush().catch(()=>{});return;}
  if(el.dataset.composerMode){const before=tabPosition(el);mode=el.dataset.composerMode;rememberOutlineMode(mode);render(before);return;}
  if(el.hasAttribute('data-outline-preview-toggle')){preview=!preview;render();return;}
  if(el.hasAttribute('data-brief-save')){
   const kind=mode;await briefAction(async()=>{await persistBrief(kind);briefStatus=t('요청 조건을 저장했어요.');});return;
  }
  if(el.hasAttribute('data-brief-read')){
   const file=briefFor(mode).template;if(file)await briefAction(()=>readBriefFile(file));return;
  }
  if(el.hasAttribute('data-brief-add-link')){
   const kind=mode;await briefAction(async()=>{
    let url;try{url=new URL(referenceLinks[kind]);}catch{}
    if(!url||!['https:','http:'].includes(url.protocol))throw Error(t('참고 자료 링크를 확인해 주세요.'));
    const refs=briefFor(kind).references||[];
    if(refs.length<5)updateBrief(kind,{references:[...refs,{url:url.href}]});
    referenceLinks[kind]='';
   });return;
  }
  if(el.dataset.briefRemove!==undefined){
   const kind=mode,key=el.dataset.briefRemove;
   updateBrief(kind,key==='template'?{template:null}:{references:(briefFor(kind).references||[]).filter((_,i)=>String(i)!==key)});
   render();return;
  }
  if(el.dataset.deckCancel&&cancelDeck){
    const kind=mode;await briefAction(async()=>{await cancelDeck(el.dataset.deckCancel);if(kind==='report'){reportPending=false;reportJob=null;}else{deckPending=false;pptJob=null;}});return;
  }
  if(el.hasAttribute('data-deck-request')){
    const kind=mode==='report'?'report':'ppt';
    if(!requestDeck||!readyToSend||(kind==='report'?reportPending:deckPending)||requestingDeck||briefBusy)return;
    requestingDeck=true;deckError='';el.disabled=true;
    try{
      await flush();
      if(dirty||incoming)throw Error(t('발표 구성 저장을 끝낸 뒤 다시 보내 주세요.'));
      await persistBrief(kind);
      const request=await requestDeck({kind,revision:baseline.revision,outline:markdown(),...execution[kind],...(automaticRun?{automatic:true,recipient:receiver(kind).id}:{}),...(saveBrief?{briefRevision:deckBrief.revision||0}:{})});
      if(kind==='report')reportPending=request||true;else deckPending=request||true;
    }catch(err){deckError=err?.message||t('발표 자료 요청을 보내지 못했어요.');}
    finally{requestingDeck=false;if(alive())render();}
    return;
  }
  if(el.hasAttribute('data-prompt-copy')){await copy(el,output());return;}
  if(el.hasAttribute('data-slide-notion')){await exportToNotion({kind:'slides',markdown:markdown(),title:title||t('발표 흐름'),t,esc,icon});return;}
  if(el.hasAttribute('data-slide-retry')){void flush().catch(()=>{});return;}
  if(el.dataset.slideSelect!==undefined){current=+el.dataset.slideSelect;mode='nodes';rememberOutlineMode(mode);render();root.querySelector('[data-slide-select][aria-pressed=true]')?.focus?.({preventScroll:true});return;}
  if(el.dataset.slideNode){if(!draft.sections.length&&!addSlide())return;const chosen=draft.sections[current].nodeIds.includes(el.dataset.slideNode);transfer({id:el.dataset.slideNode,from:chosen?current:null,to:chosen?null:current});return;}
  if(el.dataset.slideRemoveNode){transfer({id:el.dataset.slideRemoveNode,from:current,to:null});return;}
  if(el.dataset.slideShelf){const before=tabPosition(el);shelf=el.dataset.slideShelf;query='';render(before);return;}
  if(el.dataset.slideSource||el.dataset.slideRemoveSource){if(!draft.sections.length&&!addSlide())return;const s=draft.sections[current],id=el.dataset.slideSource||el.dataset.slideRemoveSource,list=s.sourceIds||=[];if(list.includes(id))list.splice(list.indexOf(id),1);else if(list.length<20&&source(id))list.push(id);else return;if(!list.length)delete s.sourceIds;changed();render();return;}
  if(el.hasAttribute('data-section-add')){if(addSlide()){mode='nodes';rememberOutlineMode(mode);changed();render();root.querySelector('[data-slide-select][aria-pressed=true]')?.scrollIntoView?.({block:'nearest',inline:'nearest'});root.querySelector('[data-section-title]')?.focus();}return;}
  if(el.dataset.sectionRemove!==undefined){draft.sections.splice(+el.dataset.sectionRemove,1);changed();render();}
 });
 function clearDrag(){if(!drag)return;drag.ghost?.remove();drag.target?.classList.remove('is-drop-target');root.classList?.remove('is-node-dragging');drag=null;if(queuedRemote){const data=queuedRemote;queuedRemote=null;queueMicrotask(()=>receive(data));}}
 root.addEventListener('pointerdown',e=>{const card=e.target.closest?.('[data-slide-drag]');if(!card||e.button!==0||e.pointerType==='touch'&&!card.classList.contains('order-grip'))return;const control=e.target.closest('button,input,textarea');if(control&&control!==card&&!control.hasAttribute('data-slide-drag')&&!control.hasAttribute('data-slide-source'))return;drag={card,id:card.dataset.slideDrag,field:card.dataset.dragField||'nodeIds',from:card.dataset.from===undefined?null:+card.dataset.from,x:e.clientX,y:e.clientY,pointer:e.pointerId};});
 root.addEventListener('pointermove',e=>{if(!drag)return;if(e.buttons===0){clearDrag();return;}if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;e.preventDefault();if(!drag.ghost){drag.card.setPointerCapture?.(e.pointerId);drag.ghost=drag.card.cloneNode(true);drag.ghost.classList.add('slide-drag-ghost');root.append(drag.ghost);root.classList.add('is-node-dragging');}drag.ghost.style.left=`${e.clientX+12}px`;drag.ghost.style.top=`${e.clientY+12}px`;drag.target?.classList.remove('is-drop-target');drag.target=root.ownerDocument.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slide-drop]');if(drag.target&&root.contains(drag.target))drag.target.classList.add('is-drop-target');});
 root.addEventListener('pointerup',e=>{
  if(!drag)return;const state=drag,hit=root.ownerDocument.elementFromPoint(e.clientX,e.clientY),target=hit?.closest('[data-slide-drop]');
  clearDrag();if(state.card.hasPointerCapture?.(e.pointerId))state.card.releasePointerCapture(e.pointerId);
  if(!state.ghost)return;e.preventDefault();ignoreClickUntil=Date.now()+250;
  if(!target||!root.contains(target)||target.dataset.slideDrop==='library'&&state.from===null)return;
  const to=target.dataset.slideDrop==='library'?null:+target.dataset.slideDrop,row=hit.closest('[data-drop-index]');let index;
  if(row&&(row.dataset.dragField||'nodeIds')===state.field){const box=row.getBoundingClientRect(),at=+row.dataset.dropIndex;index=at+(e.clientY>box.top+box.height/2?1:0);if(state.from===to&&draft.sections[to][state.field].indexOf(state.id)<index)index--;}
  transfer({id:state.id,field:state.field,from:state.from,to,index});
 });
 root.addEventListener('pointercancel',clearDrag);root.addEventListener('lostpointercapture',()=>{if(drag&&!drag.card.hasPointerCapture?.(drag.pointer))clearDrag();});
 root.addEventListener('keydown',e=>{const handle=e.target.closest?.('button[data-slide-drag][data-from]');if(!handle||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const from=+handle.dataset.from,field=handle.dataset.dragField||'nodeIds',at=draft.sections[from][field].indexOf(handle.dataset.slideDrag);transfer({id:handle.dataset.slideDrag,field,from,to:from,index:at+(e.key==='ArrowUp'?-1:1)});});
 mountReordering(root,(list,from,to)=>{if(list!=='outline')return;const selected=draft.sections[current]?.id;if(moveItem(draft.sections,from,to)){current=draft.sections.findIndex(s=>s.id===selected);changed();render();}});
 root.addEventListener('focusin',say);root.addEventListener('focusout',()=>setTimeout(say));
 root.addEventListener('pointermove',e=>{const canvas=e.target.closest?.('.slide-canvas');if(!canvas){if(pointer.x!==undefined){pointer={};say();}return;}const box=canvas.getBoundingClientRect();if(!box.width||!box.height)return;pointer={x:Math.min(1,Math.max(0,(e.clientX-box.left)/box.width)),y:Math.min(1,Math.max(0,(e.clientY-box.top)/box.height))};say();});
 render();if(dirty)schedule();askLater();if(reload)void refresh();return {dirty:()=>dirty,flush,dispose:()=>{disposed=true;writers?.dispose();clearTimeout(timer);clearTimeout(kindTimer);clearDrag();},receive:outline=>receive({outline}),follow(id){const i=draft.sections.findIndex(s=>s.id===id);if(i>=0&&i!==current){current=i;render();}},peers(list){others=list;paintPeers();},onPresence(fn){tell=fn;say();}};
}