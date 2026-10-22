const MAX_EDGE=4096,MAX_BYTES=10*1024*1024;
export function cropBox(a,b,width,height){
  const x=Math.max(0,Math.min(width-1,Math.round(Math.min(a.x,b.x)))),y=Math.max(0,Math.min(height-1,Math.round(Math.min(a.y,b.y))));
  return {x,y,width:Math.max(1,Math.min(width-x,Math.round(Math.max(a.x,b.x))-x)),height:Math.max(1,Math.min(height-y,Math.round(Math.max(a.y,b.y))-y))};
}
export function resizedBox(crop,value,axis='width'){
  const n=Number(value);if(!Number.isInteger(n)||n<1||n>MAX_EDGE)return null;
  const size=axis==='height'?{width:Math.max(1,Math.round(n*crop.width/crop.height)),height:n}:{width:n,height:Math.max(1,Math.round(n*crop.height/crop.width))};
  return size.width<=MAX_EDGE&&size.height<=MAX_EDGE?size:null;
}
// Editing creates a new upload; the original object and past meetings are never overwritten.
export function mountImageEditor(root,{file,load,upload,apply,t,esc,icon}){
  const dialog=document.createElement('dialog');dialog.className='image-editor';dialog.setAttribute('aria-label',t('사진 편집'));
  dialog.innerHTML=`<header><h3>${esc(file.name)}</h3><button type="button" data-image-action="close" aria-label="${t('닫기')}">${icon('close')}</button></header><div class="image-editor-toolbar"><button type="button" data-image-action="crop" aria-pressed="false">${t('자르기')}</button><button type="button" data-image-action="resize" aria-pressed="false">${t('크기 조정')}</button><label class="image-replace">${t('사진 바꾸기')}<input type="file" accept="image/*" data-image-replace class="file-input" aria-label="${t('사진 바꾸기')}"></label></div><div class="image-editor-canvas"><div class="image-editor-stage"><img alt="${esc(file.name)}" draggable="false"><span class="image-crop-box" hidden></span></div></div><fieldset data-crop-controls hidden><legend>${t('자르기')}</legend>${['x','y','width','height'].map((key,i)=>`<label>${t(['가로 위치','세로 위치','너비','높이'][i])}<input type="number" data-crop-field="${key}" min="${i<2?0:1}" step="1"></label>`).join('')}<button type="button" data-image-action="reset">${t('전체 영역')}</button><p>${t('사진을 드래그하거나 숫자를 입력해 자를 영역을 고르세요.')}</p></fieldset><fieldset data-size-controls hidden><legend>${t('크기 조정')}</legend>${['width','height'].map((key,i)=>`<label>${t(i?'높이':'너비')}<input type="number" data-size-field="${key}" min="1" max="4096" step="1"></label>`).join('')}<p>${t('비율을 유지하며 최대 4096px까지 조정해요.')}</p></fieldset><p class="image-editor-status" role="status"></p><footer><span data-image-dimensions></span><button type="button" data-image-action="close">${t('취소')}</button><button type="button" class="primary" data-image-action="apply" disabled>${t('적용')}</button></footer>`;
  root.append(dialog);dialog.showModal();
  const img=dialog.querySelector('img'),stage=dialog.querySelector('.image-editor-stage'),box=dialog.querySelector('.image-crop-box'),status=dialog.querySelector('[role=status]');
  let source=null,crop=null,size=null,replacement=null,ownedUrl=null,mode='',busy=false,start=null,closed=false,invalid=false,loading=true;
  const changed=()=>replacement||crop&&(crop.x||crop.y||crop.width!==source.naturalWidth||crop.height!==source.naturalHeight||size?.width!==source.naturalWidth||size?.height!==source.naturalHeight);
  function close(){if(busy)return;closed=true;if(ownedUrl)URL.revokeObjectURL(ownedUrl);dialog.close();dialog.remove();}
  function update(focused=null){
    for(const button of dialog.querySelectorAll('[data-image-action]'))button.disabled=busy||loading&&button.dataset.imageAction!=='close';
    dialog.querySelector('[data-image-action=apply]').disabled=busy||loading||invalid||!source||!size||!changed();
    dialog.querySelector('[data-crop-controls]').hidden=mode!=='crop';dialog.querySelector('[data-size-controls]').hidden=mode!=='resize';stage.classList.toggle('is-cropping',mode==='crop');
    for(const button of dialog.querySelectorAll('[aria-pressed]'))button.setAttribute('aria-pressed',String(button.dataset.imageAction===mode));
    for(const input of dialog.querySelectorAll('input'))input.disabled=busy||loading;
    if(!source)return;
    box.hidden=mode!=='crop';
    Object.assign(box.style,{left:crop.x/source.naturalWidth*100+'%',top:crop.y/source.naturalHeight*100+'%',width:crop.width/source.naturalWidth*100+'%',height:crop.height/source.naturalHeight*100+'%'});
    for(const input of dialog.querySelectorAll('[data-crop-field]'))if(input!==focused)input.value=crop[input.dataset.cropField];
    for(const input of dialog.querySelectorAll('[data-size-field]'))if(size&&input!==focused)input.value=size[input.dataset.sizeField];
    dialog.querySelector('[data-image-dimensions]').textContent=size?`${size.width} × ${size.height} px`:'';
  }
  function resetSize(){const scale=Math.min(1,MAX_EDGE/crop.width,MAX_EDGE/crop.height);size={width:Math.max(1,Math.round(crop.width*scale)),height:Math.max(1,Math.round(crop.height*scale))};}
  function reset(){invalid=false;status.textContent='';crop={x:0,y:0,width:source.naturalWidth,height:source.naturalHeight};resetSize();update();}
  async function show(url,localFile=null){
    const next=new Image();next.src=url;await next.decode();
    if(closed||!dialog.isConnected){if(localFile)URL.revokeObjectURL(url);return;}
    if(!next.naturalWidth||!next.naturalHeight)throw Error(t('사진을 불러오지 못했어요.'));
    if(ownedUrl)URL.revokeObjectURL(ownedUrl);ownedUrl=localFile?url:null;replacement=localFile;source=next;img.src=url;img.alt=localFile?.name||file.name;dialog.querySelector('h3').textContent=img.alt;status.textContent='';reset();
  }
  status.textContent=t('사진을 불러오는 중…');
  Promise.resolve().then(load).then(url=>show(url)).catch(()=>{if(dialog.isConnected)status.textContent=t('사진을 불러오지 못했어요.');}).finally(()=>{loading=false;update();});
  const point=e=>{const r=stage.getBoundingClientRect();return {x:Math.max(0,Math.min(source.naturalWidth,(e.clientX-r.left)/r.width*source.naturalWidth)),y:Math.max(0,Math.min(source.naturalHeight,(e.clientY-r.top)/r.height*source.naturalHeight))};};
  stage.addEventListener('pointerdown',e=>{if(mode!=='crop'||busy||loading||!source||e.button!==0)return;e.preventDefault();start={point:point(e),x:e.clientX,y:e.clientY};stage.setPointerCapture(e.pointerId);});
  stage.addEventListener('pointermove',e=>{if(!start||Math.hypot(e.clientX-start.x,e.clientY-start.y)<3)return;invalid=false;status.textContent='';crop=cropBox(start.point,point(e),source.naturalWidth,source.naturalHeight);resetSize();update();});
  const release=()=>{start=null;};stage.addEventListener('pointerup',release);stage.addEventListener('pointercancel',release);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  dialog.addEventListener('change',async e=>{
    const input=e.target;if(busy)return;
    if(input.matches('[data-image-replace]')){
      const next=input.files?.[0];input.value='';if(!next)return;
      if(!next.type.startsWith('image/')||next.size>MAX_BYTES){status.textContent=t(next.size>MAX_BYTES?'파일은 10MB까지 올릴 수 있어요.':'이미지 파일을 골라 주세요.');return;}
      const url=URL.createObjectURL(next);loading=true;update();try{await show(url,next);}catch{URL.revokeObjectURL(url);status.textContent=t('사진을 불러오지 못했어요.');}finally{loading=false;update();}return;
    }
  });
  dialog.addEventListener('input',e=>{
    const input=e.target;if(busy||!source)return;
    if(input.dataset.sizeField){size=resizedBox(crop,input.value,input.dataset.sizeField);invalid=!size;status.textContent=size?'':t('크기는 1~4096px 범위로 입력해 주세요.');update(input);return;}
    const key=input.dataset.cropField;if(!key)return;
    const next={...crop,[key]:input.value===''?NaN:Number(input.value)};
    invalid=!Number.isInteger(next[key])||next.x<0||next.y<0||next.width<1||next.height<1||next.x+next.width>source.naturalWidth||next.y+next.height>source.naturalHeight;
    status.textContent=invalid?t('사진 안의 영역을 입력해 주세요.'):'';
    if(!invalid){crop=next;resetSize();}update(input);
  });
  dialog.addEventListener('click',async e=>{
    const action=e.target.closest('[data-image-action]')?.dataset.imageAction;if(!action||busy)return;
    if(action==='close'){close();return;}
    if(loading)return;
    if(action==='crop'||action==='resize'){mode=mode===action?'':action;update();return;}
    if(action==='reset'&&source){reset();return;}
    if(action!=='apply'||invalid||!source||!size||!changed())return;
    busy=true;status.textContent=t('사진을 적용하는 중…');update();
    try{
      let next=replacement;
      const transformed=crop.x||crop.y||crop.width!==source.naturalWidth||crop.height!==source.naturalHeight||size.width!==source.naturalWidth||size.height!==source.naturalHeight;
      if(transformed){
        const canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;
        canvas.getContext('2d').drawImage(source,crop.x,crop.y,crop.width,crop.height,0,0,size.width,size.height);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error(t('사진을 처리하지 못했어요.'));
        next=new File([blob],(replacement?.name||file.name).replace(/\.[^.]*$/,'')+'.png',{type:'image/png'});
      }
      if(!next||next.size>MAX_BYTES)throw Error(t('파일은 10MB까지 올릴 수 있어요.'));
      const saved=await upload(next);if(dialog.isConnected&&!closed)await apply(saved);busy=false;close();
    }catch(error){busy=false;status.textContent=error.message||t('사진을 처리하지 못했어요.');update();}
  });
  update();return {close};
}
