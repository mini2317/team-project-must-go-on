import {firebaseConfig,firebaseRuntime} from './firebase-config.mjs';
import {t,language,watchLanguage} from './locale.mjs';
import {openHelpGuide} from './help-guide.mjs';
import {cachedProjectFile} from './image-cache.mjs';
// The preview build sets this to 'Preview' (scripts/build.mjs FUNCTION_SUFFIX) so it calls the preview-only functions.
const FUNCTION_SUFFIX='';

async function loadFirebase() {
  const [app,auth]=await Promise.all([
    import('./firebase-app.js'),
    import('./firebase-auth.js')
  ]);
  return {...app,...auth};
}

let client=null,functionsClient=null;
let profileIdentity=null,paintAccount=()=>{};
export function setAccountProfile(uid,profile){
  if(accountState.user?.uid!==uid)return;
  profileIdentity={uid,color:profile?.color||'',name:profile?.name||accountState.user.displayName||accountState.user.email||''};paintAccount();
}
let accountState={ready:false,configured:null,user:null,error:''};
const observers=new Set();
function publish(value) {accountState={...accountState,...value};for(const listener of observers)listener(accountState);}
export function watchAccount(listener) {observers.add(listener);listener(accountState);return ()=>observers.delete(listener);}
// Files live in Storage under the project and the uploader (storage.rules: members only, add-only, 10MB). Reading goes through rules too, never a public URL.
let storageClient=null;
function storage(){
  if(!client)throw new Error('Google 로그인이 필요합니다.');
  storageClient??=import('./firebase-storage.js').then(sdk=>{const bucket=sdk.getStorage(client.app,`gs://${client.app.options.storageBucket||client.app.options.projectId+'.firebasestorage.app'}`);if(client.runtime.emulators)sdk.connectStorageEmulator(bucket,'127.0.0.1',9199);return {sdk,bucket};});
  return storageClient;
}
// The live slides copy and who is looking at them (database.rules.json: members read, each writes only their own presence).
let databaseClient=null;
export function liveDatabase(){
  if(!client)throw new Error('Google 로그인이 필요합니다.');
  const emulators=client.runtime.emulators,url=emulators?`http://127.0.0.1:9000?ns=${client.app.options.projectId}-default-rtdb`:client.app.options.databaseURL;
  if(!url)return Promise.resolve(null);
  databaseClient??=import('./firebase-database.js').then(sdk=>{const db=sdk.getDatabase(client.app,url);if(emulators)sdk.connectDatabaseEmulator(db,'127.0.0.1',9000);return {sdk,db};});
  return databaseClient;
}
export async function uploadProjectFile(projectId,file) {
  const uid=accountState.user?.uid;if(!uid)throw new Error('Google 로그인이 필요합니다.');
  const {sdk,bucket}=await storage(),safe=String(file.name||'file').replace(/[^\w.\-가-힣]/g,'_').slice(-50),path=`projects/${projectId}/files/${uid}/${crypto.randomUUID()}-${safe}`;
  await sdk.uploadBytes(sdk.ref(bucket,path),file,{contentType:file.type||'application/octet-stream'});
  return {path,name:String(file.name||'file').slice(0,200),size:file.size,type:String(file.type||'').slice(0,100)};
}
// Images are read through the same rules and shown from a local object URL, cached per path for this page.
export function projectFileUrl(path){
  return cachedProjectFile(path,()=>storage().then(({sdk,bucket})=>sdk.getBlob(sdk.ref(bucket,path))).then(blob=>URL.createObjectURL(blob)));
}
export async function downloadProjectFile(path,name) {
  const {sdk,bucket}=await storage(),blob=await sdk.getBlob(sdk.ref(bucket,path)),url=URL.createObjectURL(blob),link=Object.assign(document.createElement('a'),{href:url,download:name||'file'});
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
// 로그인 전 초대 확인: only the invite's state ('active', 'expired', 'full', 'missing'); works without an account.
export async function checkInvite(code){
  if(!client)throw new Error('Firebase 설정 후 확인할 수 있습니다.');
  const sdk=await import('./firebase-functions.js'),functions=sdk.getFunctions(client.app,'asia-northeast3');
  if(client.runtime.emulators)sdk.connectFunctionsEmulator(functions,'127.0.0.1',5001);
  return (await sdk.httpsCallable(functions,'inviteCheck',{timeout:10000})({code})).data;
}
export async function callWorkspace(action,input={}) {
  const uid=accountState.user?.uid;
  if(!uid||!client)throw new Error('Google 로그인이 필요합니다.');
  if(!functionsClient)functionsClient=import('./firebase-functions.js').then(sdk=>{
    const functions=sdk.getFunctions(client.app,'asia-northeast3');
    if(client.runtime.emulators)sdk.connectFunctionsEmulator(functions,'127.0.0.1',5001);
    return {workspace:sdk.httpsCallable(functions,'workspace'+FUNCTION_SUFFIX,{timeout:30000}),memoSuggestions:sdk.httpsCallable(functions,'memoSuggestions'+FUNCTION_SUFFIX,{timeout:30000}),templates:sdk.httpsCallable(functions,'templates',{timeout:120000}),notion:sdk.httpsCallable(functions,'notion',{timeout:30000}),canva:sdk.httpsCallable(functions,'canva',{timeout:120000}),nodify:sdk.httpsCallable(functions,'nodify'+FUNCTION_SUFFIX,{timeout:1200000}),relations:sdk.httpsCallable(functions,'relations'+FUNCTION_SUFFIX,{timeout:300000})};
  });
  const callable=(await functionsClient)[action.startsWith('nodify.')?'nodify':action==='relations.judge'?'relations':action.startsWith('templates.')?'templates':action.startsWith('notion.')?'notion':action.startsWith('canva.')?'canva':['memos.recommend','agendas.recommend','goals.suggest','schedule.review','questions.recommend','evidence.classify','slides.classify','relations.check','preparation.detect','preparation.needsSummary'].includes(action)?'memoSuggestions':'workspace'];
  if(accountState.user?.uid!==uid)throw new Error('계정이 변경되었습니다. 다시 열어 주세요.');
  const result=await callable({action,input,expectedUid:uid});
  if(accountState.user?.uid!==uid)throw new Error('계정이 변경되었습니다. 다시 열어 주세요.');
  return result.data;
}

// 공식 Auth 에뮬레이터의 가상 자격 증명 방식. 운영 Google 팝업에는 사용하지 않는다.
async function emulatorLogin(sdk,auth) {
  const dialog=document.createElement('dialog');
  dialog.innerHTML=`<form><h2>${t('로컬 테스트 계정')}</h2><p>${t('실제 Google 계정이 아닌 가상 계정입니다.')}</p><label>${t('테스트 이메일')}<input name="email" type="email" value="ui-owner@example.test" required></label><p data-error role="status"></p><div class="dialog-actions"><button type="button">${t('취소')}</button><button type="submit" class="primary">${t('테스트 로그인')}</button></div></form>`;
  document.body.append(dialog);dialog.showModal();
  return new Promise((resolve,reject)=>{
    dialog.addEventListener('close',()=>{dialog.remove();resolve();});
    dialog.querySelector('[type="button"]').addEventListener('click',()=>dialog.close());
    dialog.querySelector('form').addEventListener('submit',async event=>{
      event.preventDefault();const email=new FormData(event.target).get('email').trim().toLowerCase();
      if(!/^[a-z0-9._+-]+@example\.test$/.test(email)){dialog.querySelector('[data-error]').textContent=t('example.test의 가상 이메일을 입력해 주세요.');return;}
      const button=dialog.querySelector('[type="submit"]');button.disabled=true;
      try {await sdk.signInWithCredential(auth,sdk.GoogleAuthProvider.credential(JSON.stringify({sub:email,email,email_verified:true,name:email.split('@')[0]})));dialog.close();}
      catch(error){dialog.remove();reject(error);}
    });
  });
}

function authMessage(error) {
  return ({
    'auth/popup-closed-by-user':'로그인 창이 닫혀 인증을 완료하지 못했습니다. 다시 시도해 주세요.',
    'auth/cancelled-popup-request':'로그인 창을 하나만 열어 주세요.',
    'auth/popup-blocked':'팝업이 차단됐습니다. 이 사이트의 팝업을 허용한 뒤 다시 눌러 주세요.',
    'auth/unauthorized-domain':'Firebase Authentication의 승인된 도메인에 현재 호스트를 추가해 주세요.',
    'auth/operation-not-allowed':'Firebase Authentication에서 Google 로그인을 활성화해 주세요.',
    'auth/invalid-api-key':'Firebase 웹 앱 설정의 API 키를 확인해 주세요.',
    'auth/network-request-failed':'네트워크 연결을 확인한 뒤 다시 눌러 주세요.',
    'auth/web-storage-unsupported':'로그인 상태를 저장할 수 없습니다. 브라우저의 사이트 저장소 설정을 확인해 주세요.',
    'auth/account-exists-with-different-credential':'이 이메일은 다른 로그인 방식에 연결돼 있습니다. Firebase 계정 설정을 확인해 주세요.',
    'auth/too-many-requests':'요청이 너무 많습니다. 잠시 후 다시 로그인해 주세요.'
  })[error?.code]||'계정을 연결하지 못했습니다. Firebase 설정과 네트워크를 확인한 뒤 페이지를 새로고침해 주세요.';
}

export async function mountAccount(root,config,loadSdk=loadFirebase,runtime={}) {
  const identity=root.querySelector('[data-account-identity]');
  const status=root.querySelector('[data-account-status]');
  const login=root.querySelector('[data-account-login]');
  const logout=root.querySelector('[data-account-logout]');
  let user=null,busy=false,ready=false,restoring=!!config,lastMessage='';
  function render(message='') {
    lastMessage=message;root.setAttribute('aria-label',t('계정'));root.setAttribute('aria-busy',String(busy||restoring));
    const known=profileIdentity&&profileIdentity.uid===user?.uid,waiting=!!user&&root.hasAttribute?.('data-workspace-account')&&!known;
    const name=known?profileIdentity.name:user?.displayName||user?.email||'';
    root.setAttribute('data-profile-pending',String(waiting));
    identity.textContent=restoring||waiting?'':name||t('Google 계정');
    identity.title=user?.email||'';
    login.hidden=restoring||!!user;logout.hidden=!user;
    login.disabled=logout.disabled=!ready||busy;
    login.textContent=t(runtime.emulators?'테스트 계정 로그인':'Google로 로그인');
    // Menu labels sit in their own spans so the icons beside them survive a language change.
    for(const label of root.querySelectorAll?.('[data-account-text]')||[]){label.dataset.source??=label.textContent;label.textContent=t(label.dataset.source);}
    root.querySelector('[data-account-help]')?.toggleAttribute('hidden',!user);root.querySelector('[data-account-divider]')?.toggleAttribute('hidden',!user);
    root.querySelector('[data-account-label]').textContent=waiting?'':name||t('내 정보');
    // Avatar shows the first letter of the account name instead of a generic silhouette.
    const avatar=root.querySelector('[data-account-avatar]');if(avatar){avatar.textContent=restoring||waiting?'':[...name.trim()][0]?.toUpperCase()||'';avatar.classList?.toggle('has-initial',!!avatar.textContent);avatar.style?.setProperty('--avatar',known&&profileIdentity.color?profileIdentity.color:'');avatar.classList?.toggle('has-color',!!(known&&profileIdentity.color));}
    status.textContent=t(message||(runtime.emulators?'로컬 에뮬레이터 / 실제 계정/데이터와 분리':''));
  }
  paintAccount=()=>render(lastMessage);
  watchLanguage(()=>{if(client?.auth)client.auth.languageCode=language()==='zh'?'zh-CN':language();render(lastMessage);});
  // The help submenu opens on hover/focus; a tap toggles it for touch screens.
  root.querySelector('[data-account-help-toggle]')?.addEventListener('click',event=>{const help=event.currentTarget.closest('[data-account-help]'),open=!help.classList.contains('is-open');help.classList.toggle('is-open',open);event.currentTarget.setAttribute('aria-expanded',String(open));});
  root.querySelector('[data-account-guide]')?.addEventListener('click',()=>{root.querySelector('[data-account-menu]')?.removeAttribute('open');openHelpGuide({t,returnFocus:root.querySelector('[data-account-menu]>summary')});});
  root.addEventListener('keydown',event=>{if(event.key==='Escape'){const menu=root.querySelector('[data-account-menu]');menu?.removeAttribute('open');menu?.querySelector('summary')?.focus();}});
  publish({emulators:!!runtime.emulators});
  if(!config){render('Firebase 설정 후 로그인할 수 있습니다.');publish({ready:true,configured:false,user:null});return;}
  render();
  try {
    const sdk=await loadSdk();
    const firebaseApp=sdk.initializeApp(config),auth=sdk.getAuth(firebaseApp);auth.languageCode=language()==='zh'?'zh-CN':language();
    if(runtime.emulators)sdk.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
    client={app:firebaseApp,auth,runtime};
    const provider=new sdk.GoogleAuthProvider();
    sdk.onAuthStateChanged(auth,next=>{root.querySelector('[data-account-menu]')?.removeAttribute('open');if(next?.uid!==user?.uid)profileIdentity=null;user=next;ready=true;restoring=false;render();publish({ready:true,configured:true,user:next,error:''});},error=>{ready=false;restoring=false;render(authMessage(error));publish({ready:false,user:null,error:authMessage(error)});});
    login.addEventListener('click',async()=>{
      if(!ready||busy)return;
      busy=true;render();
      try { if(runtime.emulators)await emulatorLogin(sdk,auth);else await sdk.signInWithPopup(auth,provider);busy=false;render(); }
      catch(error) { busy=false;render(authMessage(error)); }
    });
    logout.addEventListener('click',async()=>{
      if(!ready||busy)return;
      busy=true;render();
      try { await sdk.signOut(auth);busy=false;render('로그아웃했습니다.'); }
      catch(error) { busy=false;render(authMessage(error)); }
    });
  } catch(error) {restoring=false;render(authMessage(error));publish({ready:false,user:null,error:authMessage(error)});}
}

void mountAccount(document.querySelector('#account'),firebaseConfig,loadFirebase,firebaseRuntime);
