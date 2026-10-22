const MAX_EDGE=4096,MAX_BYTES=10*1024*1024;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,Math.round(n)));
export function moveCrop(crop,dx,dy,width,height){return {...crop,x:clamp(crop.x+dx,0,width-crop.width),y:clamp(crop.y+dy,0,height-crop.height)};}
export function resizeCrop(crop,handle,point,width,height,min=1){
  let left=crop.x,top=crop.y,right=left+crop.width,bottom=top+crop.height;
  if(handle.includes('w'))left=clamp(point.x,0,right-Math.min(min,crop.width));
  if(handle.includes('e'))right=clamp(point.x,left+Math.min(min,crop.width),width);
  if(handle.includes('n'))top=clamp(point.y,0,bottom-Math.min(min,crop.height));
  if(handle.includes('s'))bottom=clamp(point.y,top+Math.min(min,crop.height),height);
  return {x:left,y:top,width:right-left,height:bottom-top};
}
export function resizedBox(ratio,value,axis='width',locked=true,current=ratio){
  const n=Number(value);if(!Number.isInteger(n)||n<1||n>MAX_EDGE)return null;
  const size=locked?(axis==='height'?{width:Math.max(1,Math.round(n*ratio.width/ratio.height)),height:n}:{width:n,height:Math.max(1,Math.round(n*ratio.height/ratio.width))}):{...current,[axis]:n};
  return Object.values(size).every(n=>Number.isInteger(n)&&n>=1&&n<=MAX_EDGE)?size:null;
}
const HANDLES=[['nw','왼쪽 위'],['n','위'],['ne','오른쪽 위'],['e','오른쪽'],['se','오른쪽 아래'],['s','아래'],['sw','왼쪽 아래'],['w','왼쪽']];
// Editing creates a new upload; the original object and past meetings are never overwritten.
export function mountImageEditor(root,{file,load,upload,apply,t,esc,icon,editable=true}){
  const dialog=document.createElement('dialog');dialog.className='image-editor'+(editable?'':' is-readonly');dialog.setAttribute('aria-label',t(editable?'사진 편집':'사진'));
  dialog.innerHTML=`<header><div><h3>${t(editable?'사진 편집':'사진')}</h3><label class="image-name-field" ${editable?'':'hidden'}>${t('파일 이름')}<input data-image-name aria-label="${t('파일 이름')}" value="${esc(file.name)}" maxlength="200" required></label><p ${editable?'hidden':''}>${esc(file.name)}</p></div><label class="image-replace" ${editable?'':'hidden'}>${icon('image')}<span>${t('사진 바꾸기')}</span><input type="file" accept="image/*" data-image-replace aria-label="${t('사진 바꾸기')}"></label><button class="image-editor-close" type="button" autofocus data-image-action="close" aria-label="${t('닫기')}">${icon('close')}</button></header><div class="image-editor-body"><div class="image-editor-canvas"><div class="image-editor-stage"><img alt="${esc(file.name)}" draggable="false"><svg class="image-crop-mask" aria-hidden="true"><path fill-rule="evenodd"/></svg><div class="image-crop-box" tabindex="0" role="group" aria-label="${t('자를 영역')}"><span class="image-crop-grid" aria-hidden="true"></span>${HANDLES.map(([handle,label])=>`<button type="button" class="crop-handle handle-${handle}" data-crop-handle="${handle}" aria-label="${t('{position} 자르기 조절',{position:t(label)})}"></button>`).join('')}</div></div><canvas class="image-resize-preview" hidden aria-label="${t('크기 조정 미리보기')}"></canvas><span class="image-editor-dimensions" data-image-dimensions></span></div><aside class="image-editor-panel" ${editable?'':'hidden'}><div class="image-editor-tools" style="--image-tool-index:0" role="group" aria-label="${t('편집 도구')}"><span class="image-tool-pill" aria-hidden="true"></span><button type="button" data-image-action="crop" aria-pressed="true">${icon('crop')}${t('자르기')}</button><button type="button" data-image-action="resize" aria-pressed="false">${icon('resize')}${t('크기 조정')}</button></div><section data-crop-controls><h4>${t('자를 영역')}</h4><p>${t('모서리를 끌어 크기를 바꾸고, 선택 영역을 끌어 옮기세요.')}</p><span data-crop-dimensions></span></section><section data-size-controls hidden><h4>${t('이미지 크기')}</h4><div class="image-size-fields">${['width','height'].map((key,i)=>`<label>${t(i?'높이':'너비')}<span><input type="number" data-size-field="${key}" min="1" max="4096" step="1"><small>px</small></span></label>`).join('')}</div><button type="button" class="image-ratio" role="switch" aria-checked="true" data-image-action="ratio"><span data-ratio-icon>${icon('lock')}</span><span>${t('비율 고정')}</span><i aria-hidden="true"></i></button><p>${t('최대 4096px까지 조정해요.')}</p></section><p class="image-editor-status" role="status"></p></aside></div><footer><div><button type="button" data-image-action="download">${icon('download')}${t('다운로드')}</button><button type="button" class="image-restore" ${editable?'':'hidden'} data-image-action="restore">${icon('refresh')}${t('원상 복구')}</button></div><div><button type="button" data-image-action="close">${t('취소')}</button><button type="button" class="primary" data-image-action="apply" ${editable?'':'hidden'} disabled>${t('적용')}</button></div></footer>`;
  root.append(dialog);dialog.showModal();
  const img=dialog.querySelector('img'),preview=dialog.querySelector('.image-resize-preview'),stage=dialog.querySelector('.image-editor-stage'),box=dialog.querySelector('.image-crop-box'),mask=dialog.querySelector('.image-crop-mask'),status=dialog.querySelector('[role=status]');
  let original=null,source=null,crop=null,size=null,ratio=null,replacement=null,ownedUrl=null,mode='crop',locked=true,busy=false,drag=null,closed=false,invalid=false,loading=true;
  const pixelsChanged=()=>replacement||crop&&(crop.x||crop.y||crop.width!==source.naturalWidth||crop.height!==source.naturalHeight||size?.width!==source.naturalWidth||size?.height!==source.naturalHeight);
  const name=dialog.querySelector('[data-image-name]'),filename=()=>name.value.trim(),validName=()=>filename().length>0&&filename().length<=200;
  const changed=()=>pixelsChanged()||filename()!==file.name;
  // The tool pill slides from the old tool to the new one, like the decision pill in meetings; nothing moves when the tool is unchanged.
  let pillAt=0;
  function slidePill(to){
    const tools=dialog.querySelector('.image-editor-tools'),pill=tools?.querySelector('.image-tool-pill');tools?.style.setProperty('--image-tool-index',to);
    if(!pill||to===pillAt)return;const from=pillAt;pillAt=to;
    if(!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)pill.animate?.([{transform:`translateX(calc(${from} * (100% + 3px)))`},{transform:`translateX(calc(${to} * (100% + 3px)))`}],{duration:360,easing:'cubic-bezier(.22,.68,0,1)'});
  }
  function close(){if(busy)return;closed=true;if(ownedUrl)URL.revokeObjectURL(ownedUrl);dialog.close();dialog.remove();}
  function update(focused=null){
    for(const button of dialog.querySelectorAll('button'))button.disabled=busy||loading&&button.dataset.imageAction!=='close'||!editable&&!['close','download'].includes(button.dataset.imageAction);
    dialog.querySelector('[data-image-action=download]').disabled=busy||loading||invalid||!source||!size||!validName();
    dialog.querySelector('[data-image-action=apply]').disabled=!editable||busy||loading||invalid||!source||!size||!validName()||!changed();
    dialog.querySelector('[data-image-action=restore]').disabled=busy||loading||!source||!changed()&&locked;
    dialog.querySelector('[data-crop-controls]').hidden=mode!=='crop';dialog.querySelector('[data-size-controls]').hidden=mode!=='resize';box.hidden=!editable||mode!=='crop'||!source;mask.style.display=box.hidden?'none':'';stage.classList.toggle('is-cropping',editable&&mode==='crop');slidePill(mode==='resize'?1:0);
    for(const button of dialog.querySelectorAll('[aria-pressed]'))button.setAttribute('aria-pressed',String(button.dataset.imageAction===mode));
    const toggle=dialog.querySelector('[data-image-action=ratio]');toggle.setAttribute('aria-checked',String(locked));toggle.querySelector('[data-ratio-icon]').innerHTML=icon(locked?'lock':'unlock');
    for(const input of dialog.querySelectorAll('input'))input.disabled=busy||loading||!editable;
    if(!source)return;
    stage.hidden=mode==='resize';preview.hidden=mode!=='resize';
    if(mode==='resize'&&size){const scale=Math.min(1,800/Math.max(size.width,size.height));preview.width=Math.max(1,Math.round(size.width*scale));preview.height=Math.max(1,Math.round(size.height*scale));preview.getContext('2d').drawImage(source,crop.x,crop.y,crop.width,crop.height,0,0,preview.width,preview.height);}
    Object.assign(box.style,{left:crop.x/source.naturalWidth*100+'%',top:crop.y/source.naturalHeight*100+'%',width:crop.width/source.naturalWidth*100+'%',height:crop.height/source.naturalHeight*100+'%'});
    mask.setAttribute('viewBox',`0 0 ${source.naturalWidth} ${source.naturalHeight}`);mask.querySelector('path').setAttribute('d',`M0 0H${source.naturalWidth}V${source.naturalHeight}H0Z M${crop.x} ${crop.y}h${crop.width}v${crop.height}h${-crop.width}Z`);
    for(const input of dialog.querySelectorAll('[data-size-field]'))if(size&&input!==focused)input.value=size[input.dataset.sizeField];
    dialog.querySelector('[data-image-dimensions]').textContent=size?`${size.width} × ${size.height} px`:'';
    dialog.querySelector('[data-crop-dimensions]').textContent=`${crop.width} × ${crop.height} px`;
  }
  function resetSize(){const scale=Math.min(1,MAX_EDGE/crop.width,MAX_EDGE/crop.height);size={width:Math.max(1,Math.round(crop.width*scale)),height:Math.max(1,Math.round(crop.height*scale))};ratio={...size};}
  function setSource(next,url,localFile=null){
    if(ownedUrl)URL.revokeObjectURL(ownedUrl);ownedUrl=localFile?url:null;replacement=localFile;source=next;img.src=url;img.alt=localFile?.name||file.name;name.value=img.alt;
    crop={x:0,y:0,width:source.naturalWidth,height:source.naturalHeight};locked=true;invalid=false;status.textContent='';resetSize();update();
  }
  async function show(url,localFile=null){
    const next=new Image();next.src=url;await next.decode();
    if(closed||!dialog.isConnected){if(localFile)URL.revokeObjectURL(url);return;}
    if(!next.naturalWidth||!next.naturalHeight)throw Error(t('사진을 불러오지 못했어요.'));
    setSource(next,url,localFile);return next;
  }
  status.textContent='';
  Promise.resolve().then(load).then(async url=>{const source=await show(url);if(source)original={source,url};}).catch(()=>{if(dialog.isConnected)status.textContent=t('사진을 불러오지 못했어요.');}).finally(()=>{loading=false;update();});
  const point=e=>{const r=stage.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*source.naturalWidth,y:(e.clientY-r.top)/r.height*source.naturalHeight};};
  const changeCrop=next=>{crop=next;invalid=false;status.textContent='';resetSize();update();};
  stage.addEventListener('pointerdown',e=>{
    if(!editable||mode!=='crop'||busy||loading||!source||e.button!==0)return;
    const handle=e.target.closest('[data-crop-handle]')?.dataset.cropHandle;if(!handle&&!e.target.closest('.image-crop-box'))return;
    e.preventDefault();drag={crop:{...crop},point:point(e),handle};stage.setPointerCapture(e.pointerId);stage.classList.add('is-crop-dragging');
  });
  stage.addEventListener('pointermove',e=>{if(!drag)return;const p=point(e);changeCrop(drag.handle?resizeCrop(drag.crop,drag.handle,p,source.naturalWidth,source.naturalHeight):moveCrop(drag.crop,p.x-drag.point.x,p.y-drag.point.y,source.naturalWidth,source.naturalHeight));});
  const release=()=>{drag=null;stage.classList.remove('is-crop-dragging');};stage.addEventListener('pointerup',release);stage.addEventListener('pointercancel',release);
  box.addEventListener('keydown',e=>{
    const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!editable||!step||busy||loading||mode!=='crop'||!source)return;e.preventDefault();
    const handle=e.target.dataset.cropHandle,[dx,dy]=step.map(n=>n*(e.shiftKey?10:1)),p={x:crop.x+(handle?.includes('e')?crop.width:0)+dx,y:crop.y+(handle?.includes('s')?crop.height:0)+dy};
    changeCrop(handle?resizeCrop(crop,handle,p,source.naturalWidth,source.naturalHeight):moveCrop(crop,dx,dy,source.naturalWidth,source.naturalHeight));
  });
  // Cancelling a file picker bubbles a cancel event too; only Esc on this dialog closes the editor.
  dialog.addEventListener('cancel',e=>{if(e.target!==dialog)return;e.preventDefault();close();});
  dialog.addEventListener('change',async e=>{
    const input=e.target;if(!editable||busy||loading||!input.matches('[data-image-replace]'))return;
    const next=input.files?.[0];input.value='';if(!next)return;
    if(!next.type.startsWith('image/')||next.size>MAX_BYTES){status.textContent=t(next.size>MAX_BYTES?'파일은 10MB까지 올릴 수 있어요.':'이미지 파일을 골라 주세요.');return;}
    const url=URL.createObjectURL(next);loading=true;update();try{await show(url,next);}catch{URL.revokeObjectURL(url);status.textContent=t('사진을 불러오지 못했어요.');}finally{loading=false;update();}
  });
  dialog.addEventListener('input',e=>{
    const input=e.target;if(!editable||busy||loading||!source)return;if(input===name){name.setCustomValidity(validName()?'':t('파일 이름을 입력해 주세요.'));update(input);return;}if(!input.dataset.sizeField)return;
    size=resizedBox(ratio,input.value,input.dataset.sizeField,locked,size||ratio);invalid=!size;status.textContent=size?'':t('크기는 1~4096px 범위로 입력해 주세요.');update(input);
  });
  dialog.addEventListener('click',async e=>{
    const action=e.target.closest('[data-image-action]')?.dataset.imageAction;if(!action||busy)return;
    if(action==='close'){close();return;}if(loading||!editable&&action!=='download')return;
    if(action==='crop'||action==='resize'){mode=action;update();return;}
    if(action==='ratio'){locked=!locked;if(locked&&size)ratio={...size};update();return;}
    if(action==='restore'&&original){setSource(original.source,original.url);return;}
    if(action==='download'){
      if(!source||!size||!validName()){status.textContent=t('파일 이름을 입력해 주세요.');return;}
      busy=true;update();let url;
      try{const local=await exportImage();url=local?URL.createObjectURL(local):original.url;const link=Object.assign(document.createElement('a'),{href:url,download:local?.name||filename()});dialog.append(link);link.click();link.remove();if(local)setTimeout(()=>URL.revokeObjectURL(url),1000);}
      catch(error){status.textContent=error.message||t('사진을 처리하지 못했어요.');}finally{busy=false;update();}return;
    }
    if(!editable||action!=='apply'||invalid||!source||!size||!validName()||!changed())return;
    busy=true;status.textContent='';update();
    try{
      const next=await exportImage(),saved=next?await upload(next):{...file,name:filename()};if(dialog.isConnected&&!closed)await apply(saved);busy=false;close();
    }catch(error){busy=false;status.textContent=error.message||t('사진을 처리하지 못했어요.');update();}
  });
  async function exportImage(){
    if(!editable)return null;
    let next=replacement;
    const transformed=crop.x||crop.y||crop.width!==source.naturalWidth||crop.height!==source.naturalHeight||size.width!==source.naturalWidth||size.height!==source.naturalHeight;
    if(transformed){
      const canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;
      canvas.getContext('2d').drawImage(source,crop.x,crop.y,crop.width,crop.height,0,0,size.width,size.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error(t('사진을 처리하지 못했어요.'));
      next=new File([blob],filename().replace(/\.[^.]*$/,'').slice(0,196)+'.png',{type:'image/png'});
    }else if(next)next=new File([next],filename(),{type:next.type});
    if(next?.size>MAX_BYTES)throw Error(t('파일은 10MB까지 올릴 수 있어요.'));
    return next;
  }
  update();return {close};
}
