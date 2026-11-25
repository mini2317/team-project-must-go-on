import {translationBatches,alreadyIn} from './content-translation.mjs';
export {alreadyIn};
import {EditorState,EditorView,TextSelection,Decoration,DecorationSet,schema,parseDocument,serializeDocument,writerPlugins,blockAt,selectBlock,changeBlock,addBlock,appendBlock,moveBlock,removeBlock,toggleMark,isInTable,tableCommands} from './editor-kit.mjs';

// Teammate translation inside writers (D207): the saved text is always the original. Each paragraph shows its translation;
// the one being edited shows the original with its translation underneath for reference. Edits are never translated back.
let translator=null;const translated=new Map(),pending=new Set(),live=new Set();let translateTimer=null;
// An outside source (Notion, D208) can fill a block from the block menu; the host decides whether one is available.
let importer=null;export function setWriterImporter(next){importer=next;}
export function setWriterTranslation(next){translator=next;for(const refresh of live)refresh();}
const translationKey=(c,text)=>c.projectId+'\0'+c.language+'\0'+text;
function requestTranslations(){clearTimeout(translateTimer);translateTimer=setTimeout(async()=>{const c=translator?.context();if(!c?.enabled||!c.projectId){pending.clear();return;}const texts=[...pending].filter(t=>!translated.has(translationKey(c,t)));pending.clear();
 for(const batch of translationBatches(texts)){try{const result=await translator.translate({projectId:c.projectId,language:c.language,texts:batch});if(!Array.isArray(result?.texts)||result.texts.length!==batch.length)return;batch.forEach((t,i)=>translated.set(translationKey(c,t),result.texts[i]));while(translated.size>600)translated.delete(translated.keys().next().value);}catch{return;}}
 for(const refresh of live)refresh();},250);}
export function focusWriting(area,from,to=from){if(area?.documentWriter)area.documentWriter.focus(from,to);else{area?.focus();if(Number.isInteger(from))area?.setSelectionRange?.(from,to);}}
const kinds=[['text','일반 글','T'],['heading1','제목 1','H1'],['heading2','제목 2','H2'],['heading3','제목 3','H3'],['bullet','글머리표 목록','•'],['number','번호 목록','1.'],['quote','인용문','❞'],['table','표','▦']];
export function mountDocumentWriters(root,{t,esc,icon=()=>'',selector='textarea[data-preparation-field]'}){
 const writers=[];
 for(const area of root.querySelectorAll(selector)){
  if(!area.ownerDocument?.createElement||area.documentWriter)continue;
  const doc=area.ownerDocument,box=doc.createElement('div'),host=doc.createElement('div'),handles=doc.createElement('div'),menu=doc.createElement('div'),bubble=doc.createElement('div'),status=doc.createElement('p');
  box.className='document-writer';host.className='writing-page';handles.className='writing-handles';menu.className='writing-menu';bubble.className='writing-bubble';status.className='writing-error';status.setAttribute('role','alert');status.hidden=true;menu.hidden=true;bubble.hidden=true;area.before(box);box.append(area,host,handles,menu,bubble,status);area.hidden=true;
  handles.innerHTML=`<button type="button" data-writing-add aria-label="${t('문단 추가')}" title="${t('문단 추가')}">${icon('plus')||'+'}</button><button type="button" data-writing-handle aria-label="${t('문단 메뉴')}" title="${t('드래그해서 순서 바꾸기')}">${icon('grip')||'⠿'}</button>`;
  bubble.innerHTML=`<button type="button" data-writing-mark="strong" aria-label="${t('굵게')}" title="${t('굵게')}"><b>B</b></button><button type="button" data-writing-mark="em" aria-label="${t('기울임')}" title="${t('기울임')}"><i>I</i></button>`;
  let view,timer,selected=0,mode='',slash=null,drag=null,suppressGrip=false,validState,disposed=false;const editable=()=>!area.disabled&&!area.readOnly;
  const tableTools=doc.createElement('div');tableTools.className='writing-table-tools';tableTools.hidden=true;tableTools.innerHTML=`<button type="button" data-table-menu aria-label="${t('표 메뉴')}" title="${t('표 메뉴')}" aria-expanded="false">${icon('table')||'▦'}</button><div class="writing-table-menu" role="menu" hidden>${[['row','행 추가'],['column','열 추가'],['remove-row','행 삭제'],['remove-column','열 삭제'],['remove','표 삭제']].map(([id,label])=>`<button type="button" role="menuitem" data-table-command="${id}">${t(label)}</button>`).join('')}</div>`;box.append(tableTools);
  tableTools.addEventListener('mousedown',e=>e.preventDefault());
  function save(){const value=serializeDocument(view.state.doc);if(value===area.value)return;area.value=value;area.dispatchEvent(new Event('input',{bubbles:true}));}
  // What a block is now, in the menu's terms, so 바꾸기 marks the current one.
  function kindOf(index){const node=view.state.doc.maybeChild(index);if(!node)return '';if(node.type===schema.nodes.heading)return 'heading'+Math.min(3,node.attrs.level);return {bullet_list:'bullet',ordered_list:'number',blockquote:'quote',paragraph:'text'}[node.type.name]||'';}
  function close(){mode='';slash=null;menu.hidden=true;}
  function renderMenu(){menu.innerHTML=`<p class="writing-menu-label">${t(mode==='turn'?'바꾸기':'블록')}</p>`+kinds.map(([id,label,symbol])=>`<button type="button" data-writing-kind="${id}" ${mode==='turn'&&id===kindOf(selected)?'aria-current="true"':''}><span aria-hidden="true">${symbol}</span>${t(label)}</button>`).join('')+(mode!=='turn'&&importer?`<hr><button type="button" data-writing-import><span aria-hidden="true">${importer.symbol||'↓'}</span>${t(importer.label)}</button>`:'')+(mode==='turn'?`<hr><button type="button" data-writing-move="-1" ${selected===0?'disabled':''}>${t('위로 옮기기')}</button><button type="button" data-writing-move="1" ${selected===view.state.doc.childCount-1?'disabled':''}>${t('아래로 옮기기')}</button><button type="button" data-writing-delete>${t('문단 삭제')}</button>`:'');}
  function locate(index){selected=Math.max(0,Math.min(index,view.state.doc.childCount-1));const child=view.dom.children[selected];if(child){const a=box.getBoundingClientRect(),b=child.getBoundingClientRect();handles.style.top=(b.top-a.top)+'px';}handles.hidden=!editable()||view.state.doc.maybeChild(selected)?.type.name==='table';}
  // The menu sits in the viewport so a clipping card or the page's scroll position never hides its lower items; it opens upward near the bottom edge.
  function place(){if(menu.hidden)return;const h=handles.getBoundingClientRect(),vh=doc.defaultView.innerHeight,below=vh-h.bottom-12,above=h.top-12,up=below<240&&above>below;menu.style.left=h.left+34+'px';menu.style.maxHeight=Math.max(120,Math.min(330,up?above:below))+'px';menu.style.top=up?'':h.bottom+4+'px';menu.style.bottom=up?vh-h.top+4+'px':'';}
  function show(modeName){if(!editable())return;mode=modeName;renderMenu();menu.hidden=false;bubble.hidden=true;place();}
  function update(){
   tableTools.hidden=!editable()||!isInTable(view.state)||!view.hasFocus()&&!tableTools.contains(doc.activeElement);
   if(!tableTools.hidden){const row=view.dom.children[blockAt(view.state).index];if(row)tableTools.style.top=Math.max(0,row.getBoundingClientRect().top-box.getBoundingClientRect().top)+'px';}
   else{tableTools.querySelector('.writing-table-menu').hidden=true;tableTools.querySelector('[data-table-menu]').setAttribute('aria-expanded','false');}
   if(disposed)return;view.dom.dataset.empty=String(view.state.doc.childCount===1&&view.state.doc.firstChild.type.name==='paragraph'&&!view.state.doc.textContent);locate(blockAt(view.state).index);
   const selection=view.state.selection;bubble.hidden=!editable()||selection.empty||!view.hasFocus()||!!mode;
   if(!bubble.hidden){const a=box.getBoundingClientRect(),b=view.coordsAtPos(selection.from);bubble.style.top=Math.max(0,b.top-a.top-38)+'px';bubble.style.left=Math.min(Math.max(8,b.left-a.left),box.clientWidth-90)+'px';}
   const current=selection.$from.parent;if(!view.composing&&current.isTextblock&&/^\/$/.test(current.textContent)&&selection.$from.parentOffset===1){slash={from:selection.from-1,to:selection.from};show('slash');}else if(mode==='slash'&&!/^\/$/.test(current.textContent))close();
  }
  function dispatch(tr){
   if(disposed||tr.docChanged&&!editable())return;const next=view.state.apply(tr),value=serializeDocument(next.doc),max=area.maxLength;
   if(tr.docChanged&&max>=0&&value.length>max&&value.length>=serializeDocument(view.state.doc).length&&!view.composing){status.textContent=t('{n}자 이내로 적어 주세요.',{n:max});status.hidden=false;view.updateState(view.state);return;}
   view.updateState(next);if(value.length<=max||max<0){if(!view.composing)validState=next;status.hidden=true;if(tr.docChanged)save();}update();
  }
  // Pasted plain text that reads as Markdown (headings, lists, quotes, bold, code fences) becomes those blocks, as when it is typed.
  // Rich HTML from another page keeps the browser's own paste.
  const pasteMarkdown=(v,event)=>{const data=event.clipboardData;if(!data||data.types.includes('text/html')||!editable())return false;const text=data.getData('text/plain');
   if(!/(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|```|\|)|\*\*[^*\n]+\*\*/.test(text))return false;
   const doc=parseDocument(text);v.dispatch(v.state.tr.replaceSelection(doc.slice(0,doc.content.size)).scrollIntoView());return true;};
  view=new EditorView(host,{handlePaste:pasteMarkdown,state:EditorState.create({doc:parseDocument(area.value),plugins:writerPlugins(t('글을 쓰거나 /로 블록을 골라요.'),t('제목'))}),editable,attributes:{role:'textbox','aria-multiline':'true','aria-readonly':String(!editable()),'aria-label':area.getAttribute('aria-label')||[...(area.labels||[])].map(label=>label.textContent.trim()).join(' ')||t('내용'),'aria-describedby':area.getAttribute('aria-describedby')||'','data-placeholder':area.placeholder||t('생각을 적어 주세요.'),...Object.fromEntries([...area.attributes].filter(a=>a.name.startsWith('data-')).map(a=>[a.name,a.value])),'data-index':area.dataset.index||'0'},dispatchTransaction:dispatch,handleKeyDown(_view,e){
   if(menu.hidden||view.composing)return false;
   if(e.key==='Escape'){e.preventDefault();close();return true;}
   if(e.key==='ArrowDown'){e.preventDefault();menu.querySelector('button:not(:disabled)')?.focus();return true;}
   if(e.key==='Enter'&&mode==='slash'){e.preventDefault();menu.querySelector('button')?.click();return true;}return false;
  }});validState=view.state;
  const api={dom:view.dom,selection:()=>view.state.selection,composing:()=>view.composing,setText(value){if(disposed||value===area.value)return;const selected=view.state.selection;area.value=value;const state=EditorState.create({doc:parseDocument(value),plugins:writerPlugins(t('글을 쓰거나 /로 블록을 골라요.'),t('제목'))});view.updateState(state.apply(state.tr.setSelection(TextSelection.between(state.doc.resolve(Math.min(selected.from,state.doc.content.size)),state.doc.resolve(Math.min(selected.to,state.doc.content.size))))));validState=view.state;close();update();},// A caret given as a plain-text offset (as read from the rendered node) lands at the same character.
  focusText(offset){if(disposed)return;let count=0,first=true,at=null;view.state.doc.descendants((n,pos)=>{if(at!==null)return false;if(n.isTextblock){if(!first)count++;first=false;}else if(n.isText){if(count+n.text.length>=offset){at=pos+(offset-count);return false;}count+=n.text.length;}});api.focus(at??view.state.doc.content.size);},focus(from,to=from){if(disposed)return;if(Number.isInteger(from)){const size=view.state.doc.content.size;view.dispatch(view.state.tr.setSelection(TextSelection.between(view.state.doc.resolve(Math.max(0,Math.min(size,from))),view.state.doc.resolve(Math.max(0,Math.min(size,to))))));}view.focus();},dispose(){disposed=true;live.delete(retranslate);clearTimeout(timer);attributeChanges.disconnect();shell?.removeEventListener('mousedown',below);doc.removeEventListener('pointerdown',outside);doc.defaultView.removeEventListener('scroll',place,true);doc.defaultView.removeEventListener('resize',place);view.destroy();delete area.documentWriter;}};
  area.documentWriter=api;view.dom.documentWriter=api;writers.push(api);view.dom.addEventListener('focusout',()=>queueMicrotask(()=>{if(!disposed)update();}));
  const shown=new Map(),visible=new Map();
  function translationDecorations(state){
   // The paragraph holding the selection head stays open in its original, also while selecting inside it; a selection that
   // reaches other paragraphs highlights their translations, which then copy as translations.
   visible.clear();const c=translator?.context();if(!c?.enabled||!c.projectId)return null;const decorations=[],active=view?.hasFocus()?state.selection.$head:null,{from,to,empty}=state.selection;
   state.doc.descendants((node,pos)=>{if(!node.isTextblock)return true;const text=node.textContent.trim();if(!text||alreadyIn(text,c.language))return false;
    // The paragraph being written is not translated keystroke by keystroke; it is asked once the caret leaves it.
    // While a paragraph is edited its last translation stays underneath as the reference, even after its text changes.
    const editing=active&&active.pos>=pos&&active.pos<=pos+node.nodeSize,fresh=translated.get(translationKey(c,text)),value=fresh??(editing?shown.get(pos):undefined);
    if(fresh!==undefined)shown.set(pos,fresh);
    if(value===undefined){if(!editing)pending.add(text);return false;}if(value.trim()===text)return false;
    if(editing){decorations.push(Decoration.widget(pos+node.nodeSize,()=>{
     // The translation under the open paragraph: its own color and icon, a rule above, selectable, with a copy button.
     const el=doc.createElement('div');el.className='writer-translation-ref';el.contentEditable='false';
     el.innerHTML=`<span class="writer-translation-icon" aria-hidden="true">${icon('translate')}</span><span class="writer-translation-text"></span><button type="button" class="writer-translation-copy" aria-label="${t('번역 복사')}" title="${t('번역 복사')}">${icon('copy')}</button>`;
     el.querySelector('.writer-translation-text').textContent=value;
     el.querySelector('button').addEventListener('click',async()=>{try{await globalThis.navigator?.clipboard?.writeText(value);el.classList.add('is-copied');setTimeout(()=>el.classList.remove('is-copied'),1200);}catch{}});
     return el;},{side:1,ignoreSelection:true,key:'ref:'+value,stopEvent:e=>/^(mouse|pointer|click|copy|dblclick)/.test(e.type)}));
}
    else{visible.set(pos,value);const picked=!empty&&from<pos+node.nodeSize&&to>pos;decorations.push(Decoration.inline(pos+1,pos+node.nodeSize-1,{class:'writer-original-hidden'}));decorations.push(Decoration.widget(pos+1,(_view,getPos)=>{const el=doc.createElement('span');el.className='writer-translation'+(picked?' is-selected':'');el.contentEditable='false';el.textContent=value;
     // A plain click (no drag) opens that paragraph's original with the caret at its end; a drag selects the translation.
     el.addEventListener('click',e=>{if(e.button!==0||!editable()||!doc.getSelection()?.isCollapsed)return;const at=getPos();if(typeof at!=='number')return;const end=view.state.doc.resolve(Math.min(at,view.state.doc.content.size)).end();view.focus();view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,end)));});return el;},{side:-1,key:(picked?'trs:':'tr:')+value,stopEvent:e=>e.type==='click'}));}
    return false;});
   if(pending.size)requestTranslations();return decorations.length?DecorationSet.create(state.doc,decorations):null;}
  const retranslate=()=>{if(!disposed)view.setProps({decorations:state=>translationDecorations(state)});};
  // Copying a selection that shows translations copies what is on screen, not the hidden originals.
  // A translated paragraph is copied whole in translation (a translation does not line up word by word with its original).
  host.addEventListener('copy',e=>{const {from,to,empty}=view.state.selection;if(empty||!visible.size)return;const parts=[];let translatedAny=false;
   view.state.doc.descendants((node,pos)=>{if(!node.isTextblock)return true;if(pos+node.nodeSize<=from||pos>=to)return false;const value=visible.get(pos);if(value!==undefined){parts.push(value);translatedAny=true;}else parts.push(view.state.doc.textBetween(Math.max(from,pos+1),Math.min(to,pos+node.nodeSize-1)));return false;});
   if(!translatedAny)return;e.preventDefault();e.stopPropagation();e.clipboardData?.setData('text/plain',parts.join('\n'));},true);
  live.add(retranslate);retranslate();host.addEventListener('focusin',retranslate);host.addEventListener('focusout',retranslate);
  host.addEventListener('input',e=>e.stopPropagation());
  host.addEventListener('compositionend',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(disposed)return;const value=serializeDocument(view.state.doc);if(area.maxLength>=0&&value.length>area.maxLength){view.updateState(validState);status.textContent=t('{n}자 이내로 적어 주세요.',{n:area.maxLength});status.hidden=false;}save();update();},60);});
  host.addEventListener('focusin',()=>{box.classList.add('is-focused');update();});host.addEventListener('focusout',()=>{box.classList.remove('is-focused');bubble.hidden=true;});
  // A press below the last block opens a new one there, as in Notion; it runs before ProseMirror's own handler, which would put the caret back at the end of the last block.
  host.addEventListener('mousedown',e=>{const last=view.dom.lastElementChild;if(e.button!==0||!editable()||!last||e.clientY<=last.getBoundingClientRect().bottom||e.target.closest('a'))return;e.preventDefault();e.stopPropagation();view.dispatch(appendBlock(view.state).scrollIntoView());view.focus();},true);
  // The writer's own container counts too: a press on its empty space under the writer continues the text.
  const shell=box.parentElement,below=e=>{if(e.target!==shell||e.button!==0||!editable()||e.clientY<=box.getBoundingClientRect().bottom)return;e.preventDefault();view.dispatch(appendBlock(view.state).scrollIntoView());view.focus();};shell?.addEventListener('mousedown',below);
  host.addEventListener('pointermove',e=>{if(drag||!editable())return;const row=e.target.closest('.ProseMirror > *');if(row)locate([...view.dom.children].indexOf(row));});
  box.addEventListener('pointerdown',e=>{if(e.target.closest('.writing-handles,.writing-bubble,.writing-menu'))e.preventDefault();});
  box.addEventListener('click',e=>{
   if(!editable())return;
   const tableMenu=e.target.closest('[data-table-menu]');if(tableMenu){const pop=tableTools.querySelector('.writing-table-menu');pop.hidden=!pop.hidden;tableMenu.setAttribute('aria-expanded',String(!pop.hidden));return;}
   const table=e.target.closest('[data-table-command]');if(table){tableTools.querySelector('.writing-table-menu').hidden=true;tableTools.querySelector('[data-table-menu]').setAttribute('aria-expanded','false');tableCommands[table.dataset.tableCommand]?.(view.state,tr=>view.dispatch(tr));view.focus();update();return;}
   if(e.target.closest('[data-writing-add]')){show('add');return;}
   if(e.target.closest('[data-writing-handle]')){if(suppressGrip){suppressGrip=false;return;}if(blockAt(view.state).index!==selected)view.dispatch(view.state.tr.setSelection(selectBlock(view.state,selected)));show('turn');return;}
   const kind=e.target.closest('[data-writing-kind]')?.dataset.writingKind;
   if(kind){const index=selected,action=mode,range=slash;close();if(action==='add'){const block=view.state.doc.child(index);if(block.textContent)view.dispatch(addBlock(view.state,index));else view.dispatch(view.state.tr.setSelection(selectBlock(view.state,index)));}if(action==='slash'&&range)view.dispatch(view.state.tr.delete(range.from,range.to));changeBlock(kind,view.state,tr=>view.dispatch(tr));view.focus();update();return;}
   // Imported markdown fills the empty block it was asked from, or goes right after the current one.
   if(e.target.closest('[data-writing-import]')){const index=selected,range=slash;close();if(range)view.dispatch(view.state.tr.delete(range.from,range.to));
    void importer?.pick().then(markdown=>{if(disposed||!markdown?.trim())return;const content=parseDocument(markdown).content,block=view.state.doc.child(Math.min(index,view.state.doc.childCount-1));let at=0;for(let i=0;i<Math.min(index,view.state.doc.childCount-1);i++)at+=view.state.doc.child(i).nodeSize;
     const tr=block.textContent.trim()?view.state.tr.insert(at+block.nodeSize,content):view.state.tr.replaceWith(at,at+block.nodeSize,content);view.dispatch(tr.scrollIntoView());view.focus();});return;}
   const mark=e.target.closest('[data-writing-mark]')?.dataset.writingMark;if(mark){toggleMark(schema.marks[mark])(view.state,tr=>view.dispatch(tr));view.focus();update();return;}
   const move=e.target.closest('[data-writing-move]');if(move){const tr=moveBlock(view.state,selected,selected+(+move.dataset.writingMove));close();if(tr)view.dispatch(tr);view.focus();return;}
   if(e.target.closest('[data-writing-delete]')){close();view.dispatch(removeBlock(view.state,selected));view.focus();}
  });
  tableTools.addEventListener('keydown',e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){const items=[...tableTools.querySelectorAll('[data-table-command]')],at=items.indexOf(doc.activeElement);e.preventDefault();tableTools.querySelector('.writing-table-menu').hidden=false;tableTools.querySelector('[data-table-menu]').setAttribute('aria-expanded','true');items[(at+(e.key==='ArrowDown'?1:items.length-1))%items.length]?.focus();}if(e.key==='Escape'){tableTools.querySelector('.writing-table-menu').hidden=true;tableTools.querySelector('[data-table-menu]').setAttribute('aria-expanded','false');view.focus();}});
  menu.addEventListener('keydown',e=>{const buttons=[...menu.querySelectorAll('button:not(:disabled)')],index=buttons.indexOf(doc.activeElement);if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();buttons[(index+(e.key==='ArrowDown'?1:buttons.length-1))%buttons.length]?.focus();}else if(e.key==='Escape'){e.preventDefault();close();view.focus();}});
  const grip=handles.querySelector('[data-writing-handle]');
  grip.addEventListener('pointerdown',e=>{if(e.button!==0||!editable())return;suppressGrip=false;close();drag={from:selected,to:selected,y:e.clientY,moved:false,rows:[...view.dom.children],boxes:[...view.dom.children].map(el=>el.getBoundingClientRect())};grip.setPointerCapture(e.pointerId);});
  grip.addEventListener('pointermove',e=>{if(!drag)return;if(Math.abs(e.clientY-drag.y)<5&&!drag.moved)return;drag.moved=true;box.classList.add('is-moving-block');drag.to=drag.boxes.findIndex(b=>e.clientY<b.top+b.height/2);if(drag.to<0)drag.to=drag.rows.length-1;for(const [i,row] of drag.rows.entries())row.classList.toggle('writing-drop-target',i===drag.to);});
  function release(e){if(!drag)return;const state=drag;drag=null;for(const row of state.rows)row.classList.remove('writing-drop-target');if(state.moved){e.preventDefault();const tr=moveBlock(view.state,state.from,state.to);if(tr)view.dispatch(tr);view.focus();suppressGrip=true;box.classList.remove('is-moving-block');}else box.classList.remove('is-moving-block');}
  const cancelDrag=()=>{if(drag){for(const row of drag.rows)row.classList.remove('writing-drop-target');drag=null;box.classList.remove('is-moving-block');}};
  grip.addEventListener('pointerup',release);grip.addEventListener('pointercancel',cancelDrag);grip.addEventListener('lostpointercapture',cancelDrag);
  // Any press outside the open menu closes it, including one on the text itself; the handles reopen it on click.
  function outside(e){if(!menu.hidden&&!menu.contains(e.target)&&!handles.contains(e.target))close();if(!tableTools.contains(e.target)){tableTools.querySelector('.writing-table-menu').hidden=true;tableTools.querySelector('[data-table-menu]').setAttribute('aria-expanded','false');}if(!box.contains(e.target))bubble.hidden=true;}
  doc.addEventListener('pointerdown',outside);doc.defaultView.addEventListener('scroll',place,true);doc.defaultView.addEventListener('resize',place);
  const attributeChanges=new MutationObserver(()=>{view.setProps({editable});handles.hidden=!editable();if(!editable())close();view.dom.setAttribute('aria-readonly',String(!editable()));});attributeChanges.observe(area,{attributes:true,attributeFilter:['disabled','readonly']});update();
 }
 return {composing:()=>writers.some(w=>w.composing()),dispose:()=>writers.forEach(w=>w.dispose())};
}
