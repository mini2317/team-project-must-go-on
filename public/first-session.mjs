import {sampleAnalysis,selectSpan,fieldsFromSpans,normalizeSpans} from './mock.mjs';

const labels={who:'대상',when:'상황',what:'불편'};
export function firstSessionDraft(answer,cached){
  const prep=answer?.preparation;
  if(cached&&cached.revision===(answer?.revision||0)&&typeof cached.raw==='string'&&cached.raw.length<=4000&&['write','elements','review'].includes(cached.stage)&&typeof cached.problem==='string'&&typeof cached.reason==='string'){try{return {...cached,spans:normalizeSpans(cached.raw,cached.spans).map(({label,start,end})=>({label,start,end})),busy:false,pen:null,warned:''};}catch{}}
  return {raw:answer?.content||'',revision:answer?.revision||0,stage:prep?.stage==='paused'?'write':prep?.stage||'write',spans:prep?.spans||[],problem:prep?.problem||'',reason:prep?.reason||'',pen:null,warned:'',busy:false};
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
export function mountFirstSession(root,draft,{t,icon,esc,save,connect,goMap,remember=()=>{}}){
  if(!root?.addEventListener)return;
  const d=draft;
  const prep=()=>({stage:d.stage,spans:d.spans.map(({label,start,end})=>({label,start,end})),problem:d.problem,reason:d.reason});
  const missing=()=>Object.keys(labels).filter(k=>!d.spans.some(s=>s.label===k));
  const info=text=>`<p class="first-info">${icon('info')}<span>${text}</span></p>`;
  function render(){
    const fields=fieldsFromSpans(d.raw,d.spans),step=['write','elements','review'].indexOf(d.stage);
    root.innerHTML=`<section class="first-session"><ol class="first-progress" aria-label="${t('첫 세션 진행')}">${['경험 작성','핵심 정리','문제 살펴보기'].map((text,i)=>`<li ${i===step?'aria-current="step"':''}><span>${i+1}</span>${t(text)}</li>`).join('')}</ol><div class="first-editor-layout"><section class="first-document"><header><h2>${t('어떤 불편을 겪었나요?')}</h2></header>${d.stage==='write'?`<label class="sr-only" for="first-raw">${t('경험 원문')}</label><textarea id="first-raw" data-first-input="raw" maxlength="4000" placeholder="${t('누가 어떤 상황에서 무엇을 어려워했는지 적어 주세요.')}">${esc(d.raw)}</textarea>${d.warned==='raw'?info(t('경험을 입력하는 것이 좋아요. 다시 누르면 보류하고 넘어갑니다.')):''}`:`<div class="first-source ${d.pen?'pen-active':''}" data-first-source tabindex="0" role="region" aria-label="${t('경험 원문에서 범위 선택')}">${markedExperience(d.raw,d.spans,esc)}</div><button class="text" type="button" data-first-action="edit">${icon('edit')} ${t('원문 수정')}</button>`}</section><aside class="first-navigator"><h3>${t(d.stage==='write'?'경험을 자유롭게 적어 주세요.':d.stage==='elements'?'누가, 어떤 상황에서, 무엇이 불편했나요?':'맵에 연결할 문제를 살펴보세요.')}</h3>${d.stage==='write'?`<p>${t('다음 단계에서 원문의 핵심 구간을 형광펜으로 정리해요.')}</p>`:d.stage==='elements'?`<p>${t('연필을 누르고 원문을 칠하세요. 다시 칠하면 지워집니다.')}</p>${Object.entries(labels).map(([key,label])=>`<section class="first-field field-${key} ${d.warned&&missing().includes(key)?'needs-input':''}"><header><h4>${t(label)}</h4><button type="button" aria-label="${t(label)} ${t('형광펜')}" aria-pressed="${d.pen===key}" data-first-action="pen" data-field="${key}">${icon('edit')}</button></header><div class="first-field-content">${esc(fields[key])||t('아직 고른 구간이 없어요.')}</div>${d.warned&&missing().includes(key)?info(t('해당하는 원문을 표시하면 좋아요.')):''}</section>`).join('')}<p>${t('브라우저 규칙 초안이며 직접 바꿀 수 있어요.')}</p>`:`<label><strong>${t('문제 초안')}</strong><textarea data-first-input="problem" maxlength="4000">${esc(d.problem)}</textarea></label><label>${t('이유')} <span>${t('선택')}</span><textarea data-first-input="reason" maxlength="2000">${esc(d.reason)}</textarea></label>${Object.entries(labels).map(([key,label])=>`<section class="first-review-field field-${key}"><h4>${t(label)}</h4><p>${esc(fields[key])||t('아직 고른 구간이 없어요.')}</p></section>`).join('')}${d.warned==='problem'?info(t('문제 초안을 입력하면 좋아요. 다시 누르면 원문을 초안으로 연결합니다.')):''}`}</aside></div><footer class="first-actions">${d.stage!=='write'?`<button type="button" data-first-action="back">${t('이전')}</button>`:''}<div><button class="primary" type="button" data-first-action="next">${t(d.stage==='review'?'맵으로 이어가기':'다음')} ${icon('next')}</button><div data-first-guidance>${d.warned?info(t('빠진 내용은 나중에 보완해도 됩니다. 다시 누르면 계속합니다.')):''}</div></div></footer><p data-first-status role="status"></p></section>`;
    root.querySelectorAll('button,textarea').forEach(el=>el.disabled=d.busy);
    remember(d);
  }
  const error=text=>{root.querySelector('[data-first-status]').textContent=text;};
  async function advance(){
    if(!d.raw.trim()){
      if(d.warned!=='raw'){d.warned='raw';render();return;}
      d.stage='paused';await persist();goMap();return;
    }
    if(d.stage==='write'){
      if(!d.spans.length)d.spans=sampleAnalysis(d.raw).spans.map(({label,start,end})=>({label,start,end})).filter(s=>d.raw.slice(s.start,s.end).trim());
      d.stage='elements';d.warned='';await persist();render();root.scrollIntoView?.({block:'start'});return;
    }
    const key=d.stage==='elements'?JSON.stringify(missing()):!d.problem.trim()?'problem':'';
    if(key&&key!=='[]'&&d.warned!==key){d.warned=key;render();return;}
    d.warned='';d.pen=null;
    if(d.stage==='elements'){d.stage='review';d.problem ||=fieldsFromSpans(d.raw,d.spans).what||d.raw;await persist();render();root.scrollIntoView?.({block:'start'});return;}
    d.problem ||=d.raw;
    const result=await connect({answer:d.raw,preparation:prep(),expectedRevision:d.revision});d.revision=result.answer.revision;remember(d);goMap(result);return;
  }
  async function persist(){const result=await save({answer:d.raw,preparation:prep(),expectedRevision:d.revision});d.revision=result.answer.revision;remember(d);}
  root.addEventListener('input',e=>{const key=e.target.dataset.firstInput;if(!key)return;if(key==='raw'&&d.raw!==e.target.value){d.spans=[];d.problem='';}d[key]=e.target.value;d.warned='';remember(d);});
  root.addEventListener('click',async e=>{
    const b=e.target.closest('[data-first-action]');if(!b||d.busy)return;
    const action=b.dataset.firstAction;
    if(action==='pen'){d.pen=d.pen===b.dataset.field?null:b.dataset.field;render();return;}
    if(action==='edit'){d.stage='write';d.warned='';render();return;}
    if(action==='back'){d.stage=d.stage==='review'?'elements':'write';d.warned='';render();return;}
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
  root.addEventListener('pointerup',e=>{if(!stroke||stroke.pointer!==e.pointerId)return;move(e);const s=stroke;stroke=null;if(s.start&&s.end){d.spans=selectSpan(d.raw,d.spans,d.pen,Math.min(s.start.start,s.end.start),Math.max(s.start.end,s.end.end)).map(({label,start,end})=>({label,start,end}));d.warned='';}window.getSelection()?.removeAllRanges();render();});
  root.addEventListener('pointercancel',()=>{stroke=null;window.getSelection()?.removeAllRanges();render();});
  root.addEventListener('keyup',e=>{if(!d.pen||!e.shiftKey)return;const editor=root.querySelector('[data-first-source]'),selection=window.getSelection();if(!editor||!selection?.rangeCount||selection.isCollapsed)return;const range=selection.getRangeAt(0);if(!editor.contains(range.commonAncestorContainer))return;const prefix=range.cloneRange();prefix.selectNodeContents(editor);prefix.setEnd(range.startContainer,range.startOffset);const start=prefix.toString().length;d.spans=selectSpan(d.raw,d.spans,d.pen,start,start+range.toString().length).map(({label,start,end})=>({label,start,end}));selection.removeAllRanges();d.warned='';render();});
  render();
}
