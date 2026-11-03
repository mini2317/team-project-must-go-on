import {FORM_SCHEMA,AGENDA_SCHEMA,isProblemTopology} from '../functions/project-types.mjs';
import {mountMethodPreparation} from './method-preparation.mjs';
import {formDraft,mountPreparationForm} from './preparation-form.mjs';
import {PREPARATION_ITEMS,PREPARATION_MODES,preparationItems,questionMarkup} from '../functions/project-types.mjs';
import {selectSpan,fieldsFromSpans,normalizeSpans} from './spans.mjs';

export const PURPOSE_SCHEMA='purpose-v1';
const labels=Object.fromEntries(PREPARATION_ITEMS.map(item=>[item.id,item.label])),labelKeys=Object.keys(labels);
export function firstSessionDraft(answer,cached,useForm=false,agenda){
  if(agenda)return formDraft(answer,cached,agenda);
  if(answer?.preparation?.schema&&cached?.schema&&answer.preparation.schema!==cached.schema)cached=null;
  if(answer?.preparation?.schema===FORM_SCHEMA||cached?.schema===FORM_SCHEMA||useForm&&!answer?.preparation&&!cached?.schema)return formDraft(answer,cached);
  const prep=answer?.preparation?.schema===PURPOSE_SCHEMA?answer.preparation:null;
  const base={schema:PURPOSE_SCHEMA,raw:answer?.content||'',revision:answer?.revision||0,stage:prep?.stage==='paused'?'write':prep?.stage||'write',spans:prep?.spans||[],statement:prep?.statement||'',reason:prep?.reason||'',pen:null,warned:'',busy:false};
  if(cached&&cached.revision===base.revision&&typeof cached.raw==='string'&&cached.raw.length<=4000){
    if(cached.schema===PURPOSE_SCHEMA&&['write','elements','review','ready'].includes(cached.stage)&&typeof cached.statement==='string'&&typeof cached.reason==='string'){try{return {...base,...cached,spans:normalizeSpans(cached.raw,cached.spans,labelKeys).map(({label,start,end})=>({label,start,end})),busy:false,pen:null,warned:''};}catch{}}
    // Keep legacy unsaved source text without relabeling its who/when/what selections.
    if(cached.schema!==PURPOSE_SCHEMA)return {...base,raw:cached.raw,stage:'write'};
  }
  return base;
}
export function purposeAnalysis(raw){
  const spans=[],goal=/목표|해결|달성|만들|하고\s*싶|하려|하고자|원한|원합|want\s+to|aim|goal/iu,importance=/왜냐하면|때문|중요(?:하|합|해)|필요(?:하|합|해)|힘들|어려|어렵|불편|위험|because|important|difficult/iu;
  const add=(label,start,end)=>{while(start<end&&/\s/u.test(raw[start]))start++;while(end>start&&/\s/u.test(raw[end-1]))end--;if(end>start)spans.push({label,start,end});};
  // shortcut: clause cues create an editable draft, not semantic extraction; replace with evaluated role-specific inference when available.
  for(const match of raw.matchAll(/^[ \t]*(?:(?:해결법|해결 방법|solution|자료|근거|evidence|materials?)\s*[:：]|https?:\/\/)[^\n]+|[^.!?。！？;；\n]+(?:[.!?。！？;；]+|(?=\n|$))/gmu)){
    const text=match[0],start=match.index;
    if(/^\s*(?:해결법|해결 방법|solution)\s*[:：]/iu.test(text)){add('solution',start,start+text.length);continue;}
    if(/^\s*(?:(?:자료|근거|evidence|materials?)\s*[:：]|https?:\/\/)/iu.test(text)){add('evidence',start,start+text.length);continue;}
    for(const clause of text.matchAll(/\S[\s\S]*?(?=\s+(?:근데|그런데|하지만|왜냐하면|because)\s+|$)/giu)){
      const content=clause[0],offset=start+clause.index;
      if(/(?:보고서|논문|연구|조사|통계|기사|자료)/u.test(content)&&/(?:보셈|참고|따르면|의하면|인용)/u.test(content))add('evidence',offset,offset+content.length);
      else if(/왜냐하면|때문|중요(?:하|합|해)|필요(?:하|합|해)|because|important/iu.test(content))add('importance',offset,offset+content.length);
      else if(goal.test(content))add('goal',offset,offset+content.length);
      else if(importance.test(content))add('importance',offset,offset+content.length);
    }
  }
  return normalizeSpans(raw,spans,labelKeys).map(({label,start,end})=>({label,start,end}));
}
export function markedExperience(raw,spans,esc){
  let cursor=0,result='';
  for(const span of spans){result+=esc(raw.slice(cursor,span.start))+`<mark class="mark-${span.label}"><strong>${esc(raw.slice(span.start,span.end))}</strong></mark>`;cursor=span.end;}
  return result+esc(raw.slice(cursor));
}
function glyphs(editor,raw){
  const nodes=[],walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let node,offset=0;
  while((node=walker.nextNode())){nodes.push({node,start:offset,end:offset+node.length});offset+=node.length;}
  const result=[],range=document.createRange();let first=0,last=0;
  for(const {segment,index} of new Intl.Segmenter('ko',{granularity:'grapheme'}).segment(raw)){
    const end=index+segment.length;
    while(first<nodes.length-1&&nodes[first].end<=index)first++;
    while(last<nodes.length-1&&nodes[last].end<end)last++;
    range.setStart(nodes[first].node,index-nodes[first].start);range.setEnd(nodes[last].node,end-nodes[last].start);
    for(const r of range.getClientRects())if(r.width&&r.height)result.push({start:index,end,left:r.left,right:r.right,top:r.top,bottom:r.bottom});
  }
  return result;
}
export function mountFirstSession(root,draft,{t,icon,esc,save,goMap,detect,extract,remember=()=>{},question='',requirements,canEditScope=false,addAnother,offerForm=false,agenda,links,upload,imageUrl,preview,footer=true,rendered,resources,reusableNodes,classify,categoryChange,linkPreview}){
  if(!root?.addEventListener)return;
  // The first discussion (문제정의, as the opening form or its agenda card) can also be prepared as a mind map (D219).
  if((agenda?draft.schema===AGENDA_SCHEMA&&agenda.method==='mindmap'&&!agenda.rebuts&&isProblemTopology(agenda.topology):draft.schema===FORM_SCHEMA&&requirements?.method==='mindmap'&&isProblemTopology(draft.topology))&&detect&&extract)return mountMethodPreparation(root,draft,{t,icon,esc,save,remember,requirements,canEditScope,addAnother,agenda,links,upload,imageUrl,preview,footer,rendered,resources,reusableNodes,classify,categoryChange,linkPreview,question,detect,extract});
  if([FORM_SCHEMA,AGENDA_SCHEMA].includes(draft.schema))return mountPreparationForm(root,draft,{t,icon,esc,save,remember,requirements,canEditScope,addAnother,agenda,links,upload,imageUrl,preview,footer,rendered,resources,reusableNodes,classify,categoryChange,linkPreview});
  const d=draft,modes=preparationItems(requirements);
  d.spans=normalizeSpans(d.raw,d.spans,labelKeys).map(({label,start,end})=>({label,start,end}));
  const visible=()=>Object.entries(labels).filter(([key])=>modes[key]!=='later'||d.pen===key||d.spans.some(span=>span.label===key));
  const modeLabel=key=>t(PREPARATION_MODES.find(mode=>mode.id===modes[key]).label);
  const prep=()=>({schema:PURPOSE_SCHEMA,stage:d.stage,spans:d.spans.map(({label,start,end})=>({label,start,end})),statement:d.statement,reason:d.reason});
  const missing=()=>labelKeys.filter(k=>modes[k]==='required'&&!d.spans.some(s=>s.label===k));
  if(d.stage==='ready'&&missing().length)d.stage='elements';
  const info=text=>`<p class="first-info">${icon('info')}<span>${text}</span></p>`;
  const mode=key=>PREPARATION_MODES.find(m=>m.id===modes[key]);
  // Highlight cards keep only the highlighter color; the scope is noted only when it is not required.
  const tag=key=>modes[key]==='required'?'':` <small class="first-mode-tag">${modeLabel(key)}</small>`;
  // The edit action is handled by the workspace (data-workspace-action), which owns the scope form.
  const editScope=()=>canEditScope?`<button class="text prep-scope-edit" type="button" data-workspace-action="requirements-edit">${icon('edit')} ${t('준비 범위 수정')}</button>`:'';
  function scopeCard(){
    // Excluded items are not shown; recommended items sit below required ones after a thin divider.
    const row=item=>`<li class="mode-${modes[item.id]}"><span class="prep-mode" aria-hidden="true">${icon(mode(item.id).icon)}</span><div><strong>${t(item.label)}<span class="sr-only"> / ${modeLabel(item.id)}</span></strong><p>${t(item.question)}</p></div>${modes[item.id]==='optional'?`<small>${t('권장')}</small>`:''}</li>`;
    const group=id=>PREPARATION_ITEMS.filter(item=>!item.locked&&item.id!=='evidence'&&modes[item.id]===id).map(row).join('');
    const required=group('required'),recommended=group('optional');
    if(!required&&!recommended)return editScope();
    return `<section class="prep-scope"><header><span>${t('이번에 준비할 내용')}</span>${editScope()}</header>${required?`<ul>${required}</ul>`:''}${recommended?`<ul class="prep-recommended">${recommended}</ul>`:''}</section>`;
  }
  function render(){
    const fields=fieldsFromSpans(d.raw,d.spans,labelKeys),step=['write','elements','review'].indexOf(d.stage);
    root.innerHTML=`<section class="first-session"><ol class="first-progress" aria-label="${t('생각 정리 과정')}">${['방향 작성','핵심 정리','방향 살펴보기'].map((text,i)=>`<li ${i===step?'aria-current="step"':''}><span>${i+1}</span>${t(text)}</li>`).join('')}</ol><div class="first-editor-layout"><section class="first-document"><header><h2 class="question-block">${questionMarkup(String(question).split(/(?<=\?)\s+/)[0],t,esc)}</h2>${offerForm?`<button class="text" type="button" data-first-action="new-form">${t('새 폼으로 다른 안 준비하기')}</button>`:''}</header>${d.stage==='write'?`<label class="sr-only" for="first-raw">${t('답변 원문')}</label><textarea id="first-raw" data-first-input="raw" maxlength="4000" placeholder="${t(modes.importance==='later'?'해결하거나 달성하려는 것을 자유롭게 적어 주세요.':'해결하거나 달성하려는 것과 중요하다고 생각하는 이유를 자유롭게 적어 주세요.')}">${esc(d.raw)}</textarea>${d.warned==='raw'?info(t('프로젝트의 방향을 입력해 주세요.')):''}`:`<div class="first-source ${d.pen?'pen-active':''}" data-first-source data-pen="${d.pen||''}" tabindex="0" role="region" aria-label="${t('답변 원문에서 범위 선택')}">${markedExperience(d.raw,d.spans,esc)}</div><button class="text" type="button" data-first-action="edit">${icon('edit')} ${t('원문 수정')}</button>`}</section><aside class="first-navigator"><h3>${t(d.stage==='write'?(modes.importance==='later'?'무엇을 하려는지 자유롭게 적어 주세요.':'무엇을, 왜 하려는지 적어 주세요.'):d.stage==='elements'?(modes.importance==='later'?'무엇을 해결하거나 달성하려는 건가요?':'무엇을 해결/달성하고, 왜 중요한가요?'):d.stage==='ready'?'준비를 마쳤어요.':'정리한 내용을 살펴보세요.')}</h3>${d.stage==='write'?`<p>${t('항목별로 답을 나눠 쓰지 않아도 돼요. 경험과 생각을 자유롭게 적고 다음 화면에서 정리하세요.')}</p>${scopeCard()}<p class="first-nav-note">${t('다음 단계에서 원문의 핵심 구간을 형광펜으로 정리해요.')}</p>`:d.stage==='elements'?`<p>${t('같은 색으로 칠하면 지워지고, 다른 색으로 덧칠하면 바뀝니다.')}</p>${info(t('자동 표시는 BERT 분석이 아닌 규칙 초안이에요. 원문을 보고 고쳐 주세요.'))}${d.warned&&d.warned!=='raw'&&missing().length?info(t('아직 비어 있는 필수 항목: {items}',{items:missing().map(key=>t(labels[key])).join(' / ')})):''}${visible().map(([key,label])=>`<section class="first-field field-${key} ${d.warned&&missing().includes(key)?'needs-input':''}"><header><h4>${t(label)}${tag(key)}</h4><button type="button" aria-label="${t(label)} ${t('형광펜')}" aria-pressed="${d.pen===key}" data-first-action="pen" data-field="${key}">${icon('edit')}</button></header><div class="first-field-content">${fields[key]?esc(fields[key]):`<span class="first-field-empty">${t('아직 고른 구간이 없어요.')}</span>`}</div></section>`).join('')}`:d.stage==='ready'?`<p>${t('회의에서 팀원들의 준비와 함께 보고 판단해요. 맵에는 회의를 마무리할 때 남겨요.')}</p>${d.statement?`<section class="first-review-field"><h4>${t('해결/달성하려는 것')}</h4><p>${esc(d.statement)}</p></section>`:''}${visible().filter(([key])=>fields[key]&&key!=='goal').map(([key,label])=>`<section class="first-review-field field-${key}"><h4>${t(label)}${tag(key)}</h4><p>${esc(fields[key])}</p></section>`).join('')}${info(t('준비한 내용은 회의를 시작할 때 팀원과 함께 볼 수 있어요.'))}`:`<label><strong>${t('해결/달성하려는 것')}</strong><textarea data-first-input="statement" maxlength="4000">${esc(d.statement)}</textarea></label><label>${t('추가 설명')} <span>${t('선택')}</span><textarea data-first-input="reason" maxlength="2000">${esc(d.reason)}</textarea></label>${visible().map(([key,label])=>`<section class="first-review-field field-${key}"><h4>${t(label)}${tag(key)}</h4><p>${esc(fields[key])||t('아직 고른 구간이 없어요.')}</p></section>`).join('')}${d.warned==='statement'?info(t('해결/달성하려는 것을 입력해 주세요.')):''}`}</aside></div><footer class="first-actions">${d.stage!=='write'?`<button type="button" data-first-action="back">${t(d.stage==='ready'?'다시 고치기':'이전')}</button>`:''}<div>${d.stage==='ready'?(addAnother?`<button class="primary" type="button" data-first-action="add">${icon('plus')} ${t('다른 안 준비하기')}</button>`:''):`<button class="primary" type="button" data-first-action="next">${t(d.stage==='review'?'준비 마치기':'다음')} ${d.stage==='review'?'':icon('next')}</button>`}<div data-first-guidance>${d.warned?info(t('필수 항목을 입력해야 다음으로 넘어갈 수 있어요.')):''}</div></div></footer><p class="first-info first-status" data-first-status role="status" hidden>${icon('info')}<span data-first-error></span></p></section>`;
    root.querySelectorAll('button,textarea').forEach(el=>el.disabled=d.busy);
    remember(d);
  }
  const error=text=>{root.querySelector('[data-first-status]').hidden=false;root.querySelector('[data-first-error]').textContent=text;};
  async function advance(){
    if(!d.raw.trim()){
      d.warned='raw';render();return;
    }
    if(d.stage==='write'){
      if(!d.spans.length)d.spans=purposeAnalysis(d.raw);
      d.stage='elements';d.warned='';await persist();render();root.scrollIntoView?.({block:'start'});return;
    }
    const key=d.stage==='elements'?JSON.stringify(missing()):!d.statement.trim()?'statement':'';
    if(key&&key!=='[]'){d.warned=key;render();return;}
    d.warned='';d.pen=null;
    if(d.stage==='elements'){d.stage='review';d.statement ||=fieldsFromSpans(d.raw,d.spans,labelKeys).goal||d.raw;await persist();render();root.scrollIntoView?.({block:'start'});return;}
    d.statement ||=d.raw;
    // Finishing preparation saves it as ready; the shared map is updated only when a meeting wraps up.
    d.stage='ready';await persist();render();root.scrollIntoView?.({block:'start'});return;
  }
  async function persist(){const result=await save({answer:d.raw,preparation:prep(),expectedRevision:d.revision});d.revision=result.answer.revision;remember(d);}
  root.addEventListener('input',e=>{const key=e.target.dataset.firstInput;if(!key)return;if(key==='raw'&&d.raw!==e.target.value){d.spans=[];d.statement='';}d[key]=e.target.value;d.warned='';remember(d);});
  root.addEventListener('click',async e=>{
    const b=e.target.closest('[data-first-action]');if(!b||d.busy)return;
    const action=b.dataset.firstAction;
    if(action==='new-form'){addAnother?.({fresh:true});return;}
    if(action==='add'&&d.stage==='ready'){addAnother?.();return;}
    if(action==='pen'){d.pen=d.pen===b.dataset.field?null:b.dataset.field;render();return;}
    if(action==='edit'||action==='back'){
      const before=d.stage;d.stage=action==='edit'?'write':before==='ready'?'review':before==='review'?'elements':'write';d.warned='';
      if(before==='ready'){
        d.busy=true;render();let failure;
        try{await persist();}catch(err){d.stage=before;failure=err.message;}
        finally{d.busy=false;render();if(failure)error(failure);}
      }else render();
      return;
    }
    const before=d.stage;d.busy=true;root.querySelectorAll('button,textarea').forEach(el=>el.disabled=true);
    try{await advance();}catch(err){d.stage=before;render();error(err.message);}finally{d.busy=false;root.querySelectorAll('button,textarea').forEach(el=>el.disabled=false);}
  });
  // Same continuous, exact source ranges as the mockup; existing painted ranges toggle off.
  let stroke=null;
  root.addEventListener('pointerdown',e=>{const editor=e.target.closest('[data-first-source]');if(!editor||!d.pen||d.busy||e.button!==0||!d.raw)return;e.preventDefault();stroke={editor,pointer:e.pointerId,glyphs:glyphs(editor,d.raw),start:null,end:null};editor.setPointerCapture(e.pointerId);move(e);});
  function move(e){
    if(!stroke||stroke.pointer!==e.pointerId)return;
    const hit=stroke.glyphs.find(g=>e.clientX>=g.left&&e.clientX<=g.right&&e.clientY>=g.top&&e.clientY<=g.bottom);if(!hit)return;
    stroke.start ??=hit;stroke.end=hit;
    const selection=window.getSelection(),range=document.createRange(),walker=document.createTreeWalker(stroke.editor,NodeFilter.SHOW_TEXT);let node,offset=0,startNode,endNode;
    const a=Math.min(stroke.start.start,hit.start),b=Math.max(stroke.start.end,hit.end);
    while((node=walker.nextNode())){if(!startNode&&offset+node.length>a)startNode={node,offset:a-offset};if(offset+node.length>=b){endNode={node,offset:b-offset};break;}offset+=node.length;}
    if(startNode&&endNode){range.setStart(startNode.node,startNode.offset);range.setEnd(endNode.node,endNode.offset);selection.removeAllRanges();selection.addRange(range);}
  }
  root.addEventListener('pointermove',move);
  root.addEventListener('pointerup',e=>{if(!stroke||stroke.pointer!==e.pointerId)return;move(e);const s=stroke;stroke=null;if(s.start&&s.end){d.spans=selectSpan(d.raw,d.spans,d.pen,Math.min(s.start.start,s.end.start),Math.max(s.start.end,s.end.end),labelKeys).map(({label,start,end})=>({label,start,end}));d.warned='';}window.getSelection()?.removeAllRanges();render();});
  root.addEventListener('pointercancel',()=>{stroke=null;window.getSelection()?.removeAllRanges();render();});
  root.addEventListener('keyup',e=>{if(!d.pen||!e.shiftKey)return;const editor=root.querySelector('[data-first-source]'),selection=window.getSelection();if(!editor||!selection?.rangeCount||selection.isCollapsed)return;const range=selection.getRangeAt(0);if(!editor.contains(range.commonAncestorContainer))return;const prefix=range.cloneRange();prefix.selectNodeContents(editor);prefix.setEnd(range.startContainer,range.startOffset);const start=prefix.toString().length;d.spans=selectSpan(d.raw,d.spans,d.pen,start,start+range.toString().length,labelKeys).map(({label,start,end})=>({label,start,end}));selection.removeAllRanges();d.warned='';render();});
  render();
}
