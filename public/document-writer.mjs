import {nodeProse,needsPreview} from './node-preview.mjs';
// Keep the existing textarea and input events: autosave, IME and shared preparation keep their current behavior.
export function mountDocumentWriters(root,{t,esc}){
 for(const area of root.querySelectorAll('textarea[data-preparation-field]')){
  if(!area.ownerDocument?.createElement||area.closest('.document-writer'))continue;const doc=area.ownerDocument,box=doc.createElement('div');box.className='document-writer';area.before(box);box.append(area);
  const tools=doc.createElement('div');tools.className='writing-tools';tools.innerHTML=`<button type="button" data-writing-command="list" ${area.disabled||area.readOnly?'disabled':''}>${t('목록')}</button><button type="button" data-writing-command="heading" ${area.disabled||area.readOnly?'disabled':''}>${t('소제목')}</button>`;box.prepend(tools);
  const preview=doc.createElement('div');preview.className='writing-preview';box.append(preview);let timer;
  const update=()=>{area.style.height='auto';area.style.height=Math.max(120,Math.min(520,area.scrollHeight))+'px';clearTimeout(timer);timer=setTimeout(()=>{if(!area.isConnected)return;preview.hidden=!needsPreview(area.value);preview.innerHTML=preview.hidden?'':`<small>${t('맵에 표시할 내용')}</small>${nodeProse(area.value,area.dataset.preparationField,{esc})}`;},900);};
  area.addEventListener('input',update);area.addEventListener('blur',update);update();
  tools.addEventListener('click',e=>{const action=e.target.closest('[data-writing-command]')?.dataset.writingCommand;if(!action||area.disabled||area.readOnly)return;const start=area.selectionStart,end=area.selectionEnd,from=area.value.lastIndexOf('\n',start-1)+1,to=area.value.indexOf('\n',end),until=to<0?area.value.length:to,text=area.value.slice(from,until),prefix=action==='list'?'- ':'### ',replacement=text.split('\n').map(line=>line.startsWith(prefix)?line.slice(prefix.length):prefix+line).join('\n');if(area.maxLength>=0&&area.value.length-text.length+replacement.length>area.maxLength)return;area.setRangeText(replacement,from,until,'select');area.focus();area.dispatchEvent(new Event('input',{bubbles:true}));});
 }
}
