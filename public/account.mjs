import {firebaseConfig} from './firebase-config.mjs';

async function loadFirebase() {
  const [app,auth]=await Promise.all([
    import('./firebase-app.js'),
    import('./firebase-auth.js')
  ]);
  return {...app,...auth};
}

function authMessage(error) {
  return ({
    'auth/popup-closed-by-user':'로그인을 취소했습니다. 다시 로그인할 수 있습니다.',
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

export async function mountAccount(root,config,loadSdk=loadFirebase) {
  const identity=root.querySelector('[data-account-identity]');
  const status=root.querySelector('[data-account-status]');
  const login=root.querySelector('[data-account-login]');
  const logout=root.querySelector('[data-account-logout]');
  let user=null,busy=false,ready=false;
  function render(message='') {
    identity.textContent=user?.displayName||user?.email||'Google 계정';
    identity.title=user?.email||'';
    login.hidden=!!user;logout.hidden=!user;
    login.disabled=logout.disabled=!ready||busy;
    login.textContent=busy?'로그인 중…':'Google로 로그인';
    status.textContent=message;
    root.setAttribute('aria-busy',String(busy));
  }
  if(!config){render('Firebase 설정 후 로그인할 수 있습니다.');return;}
  render('로그인 상태 확인 중…');
  try {
    const sdk=await loadSdk();
    const auth=sdk.getAuth(sdk.initializeApp(config));auth.languageCode='ko';
    await sdk.setPersistence(auth,sdk.browserLocalPersistence);
    const provider=new sdk.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
    sdk.onAuthStateChanged(auth,next=>{user=next;ready=true;render();},error=>{ready=false;render(authMessage(error));});
    login.addEventListener('click',async()=>{
      if(!ready||busy)return;
      busy=true;render();
      try { await sdk.signInWithPopup(auth,provider);busy=false;render(); }
      catch(error) { busy=false;render(authMessage(error)); }
    });
    logout.addEventListener('click',async()=>{
      if(!ready||busy)return;
      busy=true;render('로그아웃 중…');
      try { await sdk.signOut(auth);busy=false;render('로그아웃했습니다. 브라우저에 저장한 프로젝트는 유지됩니다.'); }
      catch(error) { busy=false;render(authMessage(error)); }
    });
  } catch(error) {render(authMessage(error));}
}

void mountAccount(document.querySelector('#account'),firebaseConfig);
