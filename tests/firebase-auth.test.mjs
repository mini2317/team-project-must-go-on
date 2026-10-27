import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {browserConfig,loadFirebaseConfig} from '../scripts/firebase-config.mjs';

const config={apiKey:'test-browser-key',authDomain:'test-project.firebaseapp.com',projectId:'test-project',appId:'1:123:web:abc'};
const code=(await readFile(new URL('../public/account.mjs',import.meta.url),'utf8'))
  .replace(/^import .*;\n/gm,'').replace(/^export /gm,'').replace(/^void mountAccount.*;\n?/m,'');
const localeDictionaries=Object.fromEntries(await Promise.all(['ko','en','zh','ja'].map(async lang=>[lang,JSON.parse(await readFile(new URL(`../public/locales/${lang}.json`,import.meta.url),'utf8'))])));
const localeCode=(await readFile(new URL('../public/locale.mjs',import.meta.url),'utf8')).replace('__LOCALE_DICTIONARIES__',JSON.stringify(localeDictionaries)).replace(/^export /gm,'');
const localeFixture=()=>runInNewContext(localeCode+'\n({t,language,setLanguage,watchLanguage})');
const mount=runInNewContext(code+'\nmountAccount',localeFixture());
function fixture({restored=null,loginError=null,logoutError=null,initializationError=null}={}) {
  const elements=Object.fromEntries(['identity','status','login','logout','settings','label','avatar'].map(name=>[name,{textContent:'',hidden:false,disabled:false,setAttribute(){},addEventListener(_event,handler){this.click=handler;}}]));
  const handlers={},attributes={};
  const root={querySelector:selector=>elements[selector.match(/data-account-(.*)\]/)[1]],setAttribute:(name,value)=>attributes[name]=value,addEventListener:(name,fn)=>handlers[name]=fn};
  const auth={};let observer,failure;const calls=[];
  const sdk={
    initializeApp:input=>{assert.equal(input,config);calls.push('initialize');return {};},getAuth:()=>{if(initializationError)throw initializationError;return auth;},
    GoogleAuthProvider:class {},
    onAuthStateChanged:(_auth,next,error)=>{observer=next;failure=error;next(restored);},
    signInWithPopup:async()=>{calls.push('popup');if(loginError)throw loginError;observer({displayName:'팀원',email:'member@example.test'});},
    signOut:async()=>{calls.push('signOut');if(logoutError)throw logoutError;observer(null);}
  };
  return {root,elements,sdk,calls,auth,handlers,attributes,fail:error=>failure(error)};
}

test('only public Firebase web settings can reach the generated module',()=>{
  assert.deepEqual(browserConfig({...config,storageBucket:'bucket'}),config);
  const databaseURL='https://demo-default-rtdb.asia-southeast1.firebasedatabase.app';assert.deepEqual(browserConfig({...config,databaseURL}),{...config,databaseURL},'the live slides database address is public and kept');
  for(const value of [null,[],{...config,databaseURL:'https://test.invalid'},{...config,databaseURL:'http://x.firebaseio.com'},{...config,appId:''},{...config,authDomain:'https://test.invalid/path'},{...config,private_key:'secret'},{...config,TYPESAFE_API_KEY:'secret'}])assert.throws(()=>browserConfig(value));
});
test('missing config is optional, malformed or mixed secret config fails closed',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'teamflow-config-'));const path=join(directory,'firebase.config.json');
  try {
    assert.equal(await loadFirebaseConfig(path),null);
    await writeFile(path,'const firebaseConfig = {}');await assert.rejects(loadFirebaseConfig(path),/JSON/);
    await writeFile(path,JSON.stringify({...config,private_key:'never-print-this'}));
    await assert.rejects(loadFirebaseConfig(path),error=>!error.message.includes('never-print-this'));
    await writeFile(path,JSON.stringify(config));assert.deepEqual(await loadFirebaseConfig(path),config);
  } finally {await rm(directory,{recursive:true,force:true});}
});
test('unconfigured login leaves the demo usable and never loads Firebase',async()=>{
  const f=fixture();await mount(f.root,null,()=>assert.fail('SDK must not load'));
  assert.equal(f.elements.login.disabled,true);assert.equal(f.elements.logout.hidden,true);
  assert.match(f.elements.status.textContent,/설정 후/);assert.deepEqual(f.calls,[]);
});
test('Google login, persisted-session restoration and logout use Firebase Auth',async()=>{
  const f=fixture();await mount(f.root,config,async()=>f.sdk);
  assert.equal(f.auth.languageCode,'ko');assert.deepEqual(f.calls,['initialize']);
  assert.equal(f.elements.login.disabled,false);assert.equal(f.elements.login.hidden,false);await f.elements.login.click();
  assert.equal(f.elements.identity.textContent,'팀원');assert.equal(f.elements.login.hidden,true);assert.equal(f.elements.logout.hidden,false);
  await f.elements.logout.click();assert.equal(f.elements.login.hidden,false);assert.match(f.elements.status.textContent,/로그아웃했습니다/);
  const restored=fixture({restored:{displayName:'<img onerror=alert(1)>',email:'restored@example.test'}});
  await mount(restored.root,config,async()=>restored.sdk);
  assert.equal(restored.elements.identity.textContent,'<img onerror=alert(1)>');assert.equal(restored.elements.label.textContent,'<img onerror=alert(1)>');assert.equal(restored.elements.avatar.textContent,'<');assert.equal(restored.elements.logout.hidden,false);
  assert.equal(restored.calls.includes('popup'),false);
});
test('popup failures are actionable, allow retry, and never display raw error secrets',async()=>{
  for(const [code,expected] of [['auth/popup-blocked',/팝업/],['auth/popup-closed-by-user',/로그인 창이 닫혀 인증을 완료하지 못/],['auth/unauthorized-domain',/도메인/],['auth/operation-not-allowed',/활성화/],['auth/network-request-failed',/네트워크/],['unknown',/설정과 네트워크/]]) {
    const f=fixture({loginError:{code,message:'private-token'}});await mount(f.root,config,async()=>f.sdk);await f.elements.login.click();
    assert.match(f.elements.status.textContent,expected);assert.ok(!f.elements.status.textContent.includes('private-token'));
    assert.equal(f.elements.login.disabled,false);assert.equal(f.elements.logout.hidden,true);
  }
});
test('double clicking cannot open another popup while login is pending',async()=>{
  const f=fixture();let complete;f.sdk.signInWithPopup=()=>{f.calls.push('popup');return new Promise(resolve=>{complete=resolve;});};
  await mount(f.root,config,async()=>f.sdk);const first=f.elements.login.click();await f.elements.login.click();
  assert.equal(f.calls.filter(value=>value==='popup').length,1);assert.equal(f.elements.login.disabled,true);
  complete();await first;assert.equal(f.elements.login.disabled,false);
});
test('initialization or SDK load errors cannot enable an unusable login',async()=>{
  const f=fixture({initializationError:{code:'auth/web-storage-unsupported'}});await mount(f.root,config,async()=>f.sdk);
  assert.match(f.elements.status.textContent,/저장/);assert.equal(f.elements.login.disabled,true);
  const network=fixture();await mount(network.root,config,async()=>{throw new Error('CDN unavailable');});
  assert.match(network.elements.status.textContent,/네트워크/);assert.equal(network.elements.login.disabled,true);
});
test('login waits until Firebase finishes restoring the existing session',async()=>{
  const f=fixture();let restore;
  f.sdk.onAuthStateChanged=(_auth,next)=>{restore=next;};
  await mount(f.root,config,async()=>f.sdk);assert.equal(f.elements.login.disabled,true);assert.equal(f.elements.login.hidden,true);assert.equal(f.elements.status.textContent,'');assert.equal(f.attributes['aria-busy'],'true');
  await f.elements.login.click();assert.equal(f.calls.includes('popup'),false);
  restore({displayName:'복원한 팀원'});assert.equal(f.elements.identity.textContent,'복원한 팀원');assert.equal(f.elements.logout.disabled,false);assert.equal(f.elements.status.textContent,'');assert.equal(f.attributes['aria-busy'],'false');
});
test('workspace identity waits for the saved profile and never flashes the old Google avatar initial',async()=>{
 const locale=localeFixture(),context=runInNewContext(code+'\n({mountAccount,setAccountProfile})',locale),f=fixture({restored:{uid:'one',displayName:'Old Google name'}});
 f.root.hasAttribute=name=>name==='data-workspace-account';await context.mountAccount(f.root,config,async()=>f.sdk);
 assert.equal(f.elements.identity.textContent,'');assert.equal(f.elements.avatar.textContent,'');
 context.setAccountProfile('other',{name:'다른 사람'});assert.equal(f.elements.identity.textContent,'');
 context.setAccountProfile('one',{name:'새 프로필'});assert.equal(f.elements.identity.textContent,'새 프로필');assert.equal(f.elements.avatar.textContent,'새');
 locale.setLanguage('en');assert.equal(f.elements.avatar.textContent,'새');await f.elements.logout.click();assert.equal(f.elements.avatar.textContent,'');
});
test('SDK loading stays silent and restoration failures reveal useful errors',async()=>{
 const f=fixture();let complete;
 const pending=mount(f.root,config,()=>new Promise(resolve=>complete=resolve));
 assert.equal(f.elements.status.textContent,'');assert.equal(f.elements.identity.textContent,'');assert.equal(f.attributes['aria-busy'],'true');
 complete(f.sdk);await pending;
 assert.equal(f.attributes['aria-busy'],'false');
 f.fail({code:'auth/network-request-failed'});assert.match(f.elements.status.textContent,/네트워크/);assert.equal(f.attributes['aria-busy'],'false');
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/<header id="account"[^>]*aria-busy="true"/);assert.match(html,/data-account-status[^>]*><\/p>/);assert.doesNotMatch(html,/로그인 준비 중/);
 assert.match(html,/<button[^>]*data-account-login[^>]*hidden/);
});
test('failed signout preserves the signed-in identity, observer failure disables actions',async()=>{
  const f=fixture({restored:{displayName:'기존 팀원'},logoutError:{code:'auth/network-request-failed'}});await mount(f.root,config,async()=>f.sdk);
  await f.elements.logout.click();assert.equal(f.elements.identity.textContent,'기존 팀원');assert.equal(f.elements.logout.disabled,false);assert.match(f.elements.status.textContent,/네트워크/);
  f.fail({code:'auth/network-request-failed'});assert.equal(f.elements.logout.disabled,true);
});

test('lazy Functions loading cannot dispatch a previous account action after switching accounts',async()=>{
  const context=runInNewContext(code+`
({callWorkspace,setup:(state,call)=>{accountState=state;client={};functionsClient=call;},switchUser:uid=>{accountState.user={uid};}})`,localeFixture());
  let ready,called=false;
  context.setup({user:{uid:'old'}},new Promise(resolve=>{ready=resolve;}));
  const pending=context.callWorkspace('profile.save',{name:'previous'});
  context.switchUser('new');ready(()=>{called=true;});
  await assert.rejects(pending,/계정이 변경/);assert.equal(called,false);
});

test('account language switches preserve identity and translate the current error without a new popup',async()=>{
  const locale=localeFixture(),localizedMount=runInNewContext(code+'\nmountAccount',locale);
  const f=fixture({loginError:{code:'auth/popup-blocked'}});await localizedMount(f.root,config,async()=>f.sdk);
  await f.elements.login.click();locale.setLanguage('en');
  assert.equal(f.elements.login.textContent,'Sign in with Google');assert.match(f.elements.status.textContent,/Allow pop-ups/);
  assert.equal(f.auth.languageCode,'en');assert.equal(f.calls.filter(x=>x==='popup').length,1);
});

test('Escape closes the account toggle and restores focus to it',async()=>{
  const f=fixture();let closed=false,focused=false;
  const query=f.root.querySelector;f.root.querySelector=selector=>selector==='[data-account-menu]'?{removeAttribute:()=>closed=true,querySelector:()=>({focus:()=>focused=true})}:query(selector);
  await mount(f.root,config,async()=>f.sdk);closed=false;f.handlers.keydown({key:'Escape'});assert.ok(closed&&focused);
});
