// Notion in the browser (D208): every call goes to the notion Functions; the browser never sees a Notion token.
// Pages come back as markdown snapshots, shown through the same escaping renderer as other untrusted text.
import {renderMarkdown} from './markdown-preview.mjs';

const call=(action,input={})=>import('./account.mjs').then(m=>m.callWorkspace(action,input));
let status=null;
export async function notionStatus(fresh=false){if(fresh||!status){try{status=await call('notion.status');}catch{status={configured:false,connected:false,exports:{}};}}return status;}
export const forgetNotionStatus=()=>{status=null;};
export async function connectNotion(){const {url}=await call('notion.start');globalThis.location.assign(url);}
export async function disconnectNotion(workspaceId){await call('notion.disconnect',workspaceId?{workspaceId}:{});status=null;}

function dialogShell({t,icon,title}){
  const dialog=document.createElement('dialog');dialog.className='notion-dialog';dialog.setAttribute('aria-label',t(title));
  dialog.innerHTML=`<header><h3>${icon('notion')}${t(title)}</h3><button type="button" class="icon-button" data-notion-close aria-label="${t('닫기')}">${icon('close')}</button></header><div data-notion-body></div>`;
  document.body.append(dialog);dialog.showModal();
  return dialog;
}
// Picks one page the person shared with the app. mode 'read' previews the page and returns its markdown; mode 'parent'
// returns the page under which a new page is created.
export function pickNotionPage({t,esc,icon,mode='read'}){
  return new Promise(resolve=>{
    const dialog=dialogShell({t,icon,title:mode==='read'?'노션에서 가져오기':'노션 어디에 만들까요?'}),body=dialog.querySelector('[data-notion-body]');
    // With several workspaces connected, a switcher above the list picks which one to browse.
    let pages=[],query='',picked=null,preview=null,busy=false,error='',timer=null,done=false,workspaces=[],workspaceId='';
    const finish=value=>{if(done)return;done=true;dialog.close();dialog.remove();resolve(value);};
    const draw=()=>{body.innerHTML=`<div class="notion-layout${mode==='read'?' has-preview':''}"><section class="notion-pages">${workspaces.length>1?`<div class="notion-workspaces" role="tablist" aria-label="${t('노션 워크스페이스')}">${workspaces.map(w=>`<button type="button" role="tab" data-notion-workspace="${esc(w.id)}" aria-selected="${w.id===workspaceId}">${esc(w.name)}</button>`).join('')}</div>`:''}<input type="search" data-notion-search placeholder="${t('페이지 찾기')}" aria-label="${t('페이지 찾기')}" value="${esc(query)}"><ul>${busy&&!pages.length?`<li class="notion-loading"><span class="spinner" aria-hidden="true"></span></li>`:pages.length?pages.map(p=>`<li><button type="button" data-notion-page="${esc(p.id)}" aria-pressed="${picked?.id===p.id}"><strong>${esc(p.title)}</strong>${p.edited?`<small>${esc(p.edited.slice(0,10))}</small>`:''}</button></li>`).join(''):`<li class="notion-empty">${t('보이는 페이지가 없어요. 노션을 연결할 때 공유한 페이지만 보여요.')}</li>`}</ul></section>${mode==='read'?`<section class="notion-preview">${preview?`<h4>${esc(preview.title)}</h4>${preview.truncated?`<p class="notion-note">${t('페이지가 길어서 앞부분만 가져와요.')}</p>`:''}<article class="markdown-preview">${renderMarkdown(preview.markdown||'')}</article>`:picked?`<div class="notion-loading"><span class="spinner" aria-hidden="true"></span></div>`:`<p class="notion-note">${t('왼쪽에서 페이지를 고르면 내용을 미리 볼 수 있어요.')}</p>`}</section>`:''}</div>${error?`<p class="notion-error" role="alert">${esc(error)}</p>`:''}<footer><button type="button" data-notion-close>${t('취소')}</button><button type="button" class="primary" data-notion-pick ${(mode==='read'?preview:picked)?'':'disabled'}>${t(mode==='read'?'가져오기':'여기에 만들기')}</button></footer>`;};
    async function search(){busy=true;draw();try{if(!workspaces.length){const s=await notionStatus(true);workspaces=s.workspaces||[];workspaceId=workspaces[0]?.id||'';}pages=(await call('notion.search',{...(query.trim()?{query}:{}),...(workspaceId?{workspaceId}:{})})).pages;error='';}catch(err){error=err.message;}busy=false;draw();const input=body.querySelector('[data-notion-search]');input?.focus();input?.setSelectionRange?.(query.length,query.length);}
    dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});
    dialog.addEventListener('input',e=>{if(!e.target.matches('[data-notion-search]'))return;query=e.target.value;clearTimeout(timer);timer=setTimeout(search,300);});
    dialog.addEventListener('click',async e=>{const el=e.target.closest('button');if(!el)return;
      if(el.hasAttribute('data-notion-close')){finish(null);return;}
      if(el.dataset.notionWorkspace){if(el.dataset.notionWorkspace===workspaceId)return;workspaceId=el.dataset.notionWorkspace;pages=[];picked=null;preview=null;search();return;}
      if(el.dataset.notionPage){picked={...pages.find(p=>p.id===el.dataset.notionPage),workspaceId};preview=null;draw();if(mode!=='read')return;const id=picked.id;try{const page=await call('notion.read',{pageId:id,...(workspaceId?{workspaceId}:{})});if(picked?.id===id){preview=page;error='';}}catch(err){error=err.message;}draw();return;}
      if(el.hasAttribute('data-notion-pick'))finish(mode==='read'?preview:picked);});
    search();
  });
}
// Sent before: replace that page's content, or make a new page.
function chooseExport({t,icon,url}){return new Promise(resolve=>{const dialog=dialogShell({t,icon,title:'노션으로 보내기'}),body=dialog.querySelector('[data-notion-body]');let done=false;const finish=v=>{if(done)return;done=true;dialog.close();dialog.remove();resolve(v);};
 body.innerHTML=`<p class="notion-note">${t('이 문서는 전에 노션으로 보낸 적이 있어요.')}${url?` <a href="${url.replace(/"/g,'&quot;')}" target="_blank" rel="noopener noreferrer">${t('그 페이지 열기')}</a>`:''}</p><footer><button type="button" data-notion-choice="new">${t('새 페이지로 보내기')}</button><button type="button" class="primary" data-notion-choice="replace">${t('그 페이지 내용 바꾸기')}</button></footer>`;
 dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});dialog.addEventListener('click',e=>{const el=e.target.closest('button');if(!el)return;if(el.hasAttribute('data-notion-close'))finish(null);else if(el.dataset.notionChoice)finish(el.dataset.notionChoice);});});}
// Sends markdown to Notion: replaces the page this key made before, or creates one under a page the person picks.
export async function sendToNotion({markdown,title,key,t,esc,icon}){
  const state=await notionStatus(true);
  if(!state.configured)throw Error(t('노션 연결이 아직 준비되지 않았어요.'));
  if(!state.connected)throw Error(t('설정에서 노션을 먼저 연결해 주세요.'));
  const previous=state.exports?.[key];
  if(previous){const choice=await chooseExport({t,icon,url:previous.url});if(!choice)return null;if(choice==='replace'){const result=await call('notion.export',{markdown,title,key,replace:true});status=null;return result.url;}}
  const parent=await pickNotionPage({t,esc,icon,mode:'parent'});if(!parent)return null;
  const result=await call('notion.export',{markdown,title,key,parentId:parent.id,...(parent.workspaceId?{workspaceId:parent.workspaceId}:{})});status=null;return result.url;
}

// The open project and whether Notion is usable; screens show their Notion buttons only then (html[data-notion=on]).
let context={projectId:'',available:false};
export function setNotionContext(next){context=next;if(globalThis.document)document.documentElement.dataset.notion=next.available?'on':'';}
export const notionAvailable=()=>context.available;
function notice({t,icon,title,text,url}){const dialog=dialogShell({t,icon,title}),body=dialog.querySelector('[data-notion-body]');body.innerHTML=`<p class="notion-note">${text}</p><footer><button type="button" data-notion-close>${t('닫기')}</button>${url?`<a class="primary notion-open" href="${url.replace(/"/g,'&quot;')}" target="_blank" rel="noopener noreferrer">${t('노션에서 열기')}</a>`:''}</footer>`;const close=()=>{dialog.close();dialog.remove();};dialog.addEventListener('click',e=>{if(e.target.closest('[data-notion-close],.notion-open'))close();});dialog.addEventListener('cancel',e=>{e.preventDefault();close();});}
// kind names what is sent (slides, qa, record:<id>); with the project it is the key a re-send replaces.
export async function exportToNotion({kind,markdown,title,t,esc,icon}){
  try{const url=await sendToNotion({markdown,title,key:`${context.projectId}:${kind}`.replace(/[^\w:.-]/g,'-').slice(0,200),t,esc,icon});if(url!==null)notice({t,icon,title:'노션으로 보냈어요',text:esc(t('노션 페이지를 만들었어요.')),url});}
  catch(err){notice({t,icon,title:'노션으로 보내지 못했어요',text:esc(err.message)});}
}

// Keep the shared meeting open while OAuth runs in a separate window.
export async function importNotionPage(options){
 const state=await notionStatus(true);if(!state.configured)throw Error(options.t('노션 연결이 아직 준비되지 않았어요.'));
 if(state.connected)return pickNotionPage(options);
 const d=dialogShell({...options,title:'노션에서 가져오기'}),body=d.querySelector('[data-notion-body]');
 return new Promise((resolve,reject)=>{body.innerHTML=`<p>${options.t('노션을 연결하면 페이지를 새 문서 탭으로 가져올 수 있어요.')}</p><button type="button" class="primary" data-import-connect>${options.t('노션 연결')}</button><p role="alert"></p>`;
  const close=()=>{d.close();d.remove();resolve(null);};d.addEventListener('cancel',e=>{e.preventDefault();close();});d.querySelector('[data-notion-close]').onclick=close;
  body.querySelector('[data-import-connect]').onclick=async()=>{const popup=window.open('about:blank','tmgo-notion-import','width=620,height=760');if(!popup){body.querySelector('[role=alert]').textContent=options.t('노션 연결 창을 열 수 있도록 팝업을 허용해 주세요.');return;}
   let timer;const clean=()=>{window.removeEventListener('message',receive);clearInterval(timer);};
   const receive=async e=>{if(e.origin!==location.origin||e.source!==popup||!['tmgo-notion-connected','tmgo-notion-cancelled'].includes(e.data?.type))return;clean();if(e.data.type==='tmgo-notion-cancelled'){body.querySelector('[role=alert]').textContent=options.t('노션 연결을 마치지 않았어요. 다시 연결할 수 있어요.');return;}status=null;d.close();d.remove();try{resolve(await pickNotionPage(options));}catch(err){reject(err);}};window.addEventListener('message',receive);
   timer=setInterval(()=>{if(popup.closed){clean();body.querySelector('[role=alert]').textContent=options.t('연결 창을 닫았어요. 다시 연결할 수 있어요.');}},500);
   d.addEventListener('close',()=>{clean();if(!popup.closed)popup.close();},{once:true});
   try{const {url}=await call('notion.start');popup.location.assign(url);}catch(err){clean();popup.close();body.querySelector('[role=alert]').textContent=err.message;}
  };
 });
}
