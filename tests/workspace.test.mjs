import qrcode from 'qrcode-generator';
import {openingGraph,mountOpeningGraph} from '../public/workspace-graph.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {profileInput,validInvite,handleWorkspace} from '../functions/workspace.mjs';
import {PROJECT_TYPES,projectKind} from '../functions/project-types.mjs';

const code=(await readFile(new URL('../public/workspace.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
const localeDictionaries=Object.fromEntries(await Promise.all(['ko','en','zh','ja'].map(async lang=>[lang,JSON.parse(await readFile(new URL(`../public/locales/${lang}.json`,import.meta.url),'utf8'))])));
const localeCode=(await readFile(new URL('../public/locale.mjs',import.meta.url),'utf8')).replace('__LOCALE_DICTIONARIES__',JSON.stringify(localeDictionaries)).replace(/^export /gm,'');
const localeFixture=()=>runInNewContext(localeCode+'\n({t,language,setLanguage,watchLanguage,dateLabel,LANGUAGES})');
const fields=runInNewContext(code+'\nprofileFields');
const mount=runInNewContext(code+'\nmountWorkspace',{...localeFixture(),PROJECT_TYPES,projectKind,qrcode,openingGraph,mountOpeningGraph,URL,URLSearchParams,location:{search:''}});
test('contact profile accepts name, contact email, GitHub handle and optional phone only',()=>{
  const valid={name:'팀원',email:'member@example.test',github:'@team-member',phone:''};
  assert.deepEqual(profileInput(valid),{...valid,github:'team-member'});
  for(const input of [{...valid,name:''},{...valid,email:'invalid'},{...valid,github:'https://github.com/member'},{...valid,github:'invalid--handle'},{...valid,phone:'abc'},{...valid,ownerId:'other'},{...valid,bio:'intro'},{...valid,phone:1}])assert.throws(()=>profileInput(input));
  assert.equal(profileInput({...valid,phone:'010-1234-5678'}).phone,'010-1234-5678');
});
test('Google profile fills editable defaults and saved contact values take precedence',()=>{
  assert.deepEqual(JSON.parse(JSON.stringify(fields({}, {displayName:'구글 이름',email:'google@example.test'}))),{name:'구글 이름',email:'google@example.test',github:'',phone:''});
  assert.equal(fields({email:'contact@example.test',name:'팀 이름'},{email:'google@example.test'}).email,'contact@example.test');
});
test('signed-out transition clears rendered project contacts immediately',()=>{
  let observer;
  const app={innerHTML:'비공개 연락처',addEventListener(){}};
  mount({app,icon:()=>'',esc:x=>x,watch:next=>{observer=next;next({ready:true,configured:true,user:null});},call:()=>assert.fail('signed out must not query')});
  assert.ok(!app.innerHTML.includes('비공개 연락처'));assert.match(app.innerHTML,/Google로 시작하기/);
  observer({ready:false,configured:true,user:null});assert.match(app.innerHTML,/계정 확인 중/);
});
test('a late account response cannot display a previous account after signout',async()=>{
  let observer,complete;
  const app={innerHTML:'',addEventListener(){}};
  mount({app,icon:()=>'',esc:x=>x,watch:next=>{observer=next;next({ready:true,user:{uid:'a'}});},call:()=>new Promise(resolve=>{complete=resolve;})});
  observer({ready:true,configured:true,user:null});
  complete({profile:{name:'이전 계정'},projects:[{id:'a',name:'비공개 프로젝트'}]});
  await Promise.resolve();await Promise.resolve();
  assert.ok(!app.innerHTML.includes('비공개 프로젝트'));assert.match(app.innerHTML,/Google로 시작하기/);
});

test('expired, exhausted, revoked and replaced invitations cannot authorize membership',()=>{
  const invite={expiresAt:Date.now()+60000,uses:0,maxUses:20},project={activeInviteHash:'current'};
  assert.doesNotThrow(()=>validInvite(invite,project,'current'));
  for(const [i,p,key] of [[null,project,'current'],[invite,null,'current'],[{...invite,expiresAt:Date.now()-1},project,'current'],[{...invite,uses:20},project,'current'],[{...invite,revoked:true},project,'current'],[invite,project,'old']])assert.throws(()=>validInvite(i,p,key),e=>e.code==='not-found');
});

test('the server rejects an action bound to another account before any database access',async()=>{
  await assert.rejects(handleWorkspace({auth:{uid:'new'},data:{action:'profile.save',input:{},expectedUid:'old'}},{}),e=>e.code==='permission-denied');
});

async function creationFixture(create=async()=>({project:{id:'created'}}),reducedMotion=false,invite=async()=>({code:'x'.repeat(22),expiresAt:Date.now()+60000,maxUses:20})) {
  const handlers={},calls=[],destinations=[],animations=[],status={};let observer;
  const requestId='12345678-1234-4234-8234-123456789abc';
  const app={innerHTML:'',addEventListener:(event,handler)=>{handlers[event]=handler;},querySelector:()=>({focus(){},animate:frames=>animations.push(frames),parentElement:{},classList:{toggle(){}}})};
  const location={search:'',pathname:'/',origin:'https://app.example.test',assign:value=>destinations.push(value)};
  const locale=localeFixture();
  const mount=runInNewContext(code+'\nmountWorkspace',{...locale,PROJECT_TYPES,projectKind,qrcode,openingGraph,mountOpeningGraph,URL,URLSearchParams,location,matchMedia:()=>({matches:reducedMotion}),crypto:{randomUUID:()=>requestId},FormData:class{constructor(form){return Object.entries(form.values);}}});
  mount({app,icon:()=>'',esc:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),watch:next=>{observer=next;next({ready:true,user:{uid:'owner'}});},call:async(action,input)=>{
    calls.push({action,input});
    if(action==='account')return {profile:{name:'팀원'},projects:[]};
    if(action==='invites.create')return invite();
    return create(input);
  }});
  await Promise.resolve();await Promise.resolve();
  return {app,calls,destinations,animations,status,observer,requestId,locale,
    click:action=>handlers.click({target:{closest:()=>({dataset:{workspaceAction:action}})}}),
    input:(name,value)=>handlers.input({target:{name,value,closest:()=>true}}),
    submit:values=>handlers.submit({preventDefault(){},target:{closest:()=>({dataset:{workspaceForm:'create',requestId},values,querySelector:()=>status,querySelectorAll:()=>[]})}})
  };
}
test('creation shows title, software kind and invitation as three steps, retaining the selected kind on back',async()=>{
  const f=await creationFixture();await f.click('create');
  assert.match(f.app.innerHTML,/<input name="name"/);assert.doesNotMatch(f.app.innerHTML,/<textarea/);
  for(const label of ['제목','목표','초대'])assert.ok(f.app.innerHTML.includes(`<strong>${label}</strong>`));
  await f.submit({name:'  '});assert.match(f.status.textContent,/이름을 입력/);
  await f.submit({name:'우리 팀'});
  assert.match(f.app.innerHTML,/name="projectType" value="game"/);assert.match(f.app.innerHTML,/value="problem-solving"/);
  assert.doesNotMatch(f.app.innerHTML,/<textarea/);
  f.input('projectType','game');await f.click('creation-back');
  assert.match(f.app.innerHTML,/value="우리 팀"/);
  await f.submit({name:'변경한 이름'});assert.match(f.app.innerHTML,/value="game" checked/);
  assert.ok(f.app.innerHTML.includes(projectKind('game').question));
  assert.equal(f.calls.filter(c=>c.action==='projects.create').length,0);
  await f.submit({projectType:'game'});
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls.find(c=>c.action==='projects.create'))),{action:'projects.create',input:{name:'변경한 이름',projectType:'game',requestId:f.requestId}});
  assert.doesNotMatch(f.app.innerHTML,/data-workspace-action="creation-invite"/);assert.match(f.app.innerHTML,/초대 QR코드/);
  assert.deepEqual(f.destinations,[]);
  await f.submit({});assert.deepEqual(f.destinations,['?workspace=created&tab=sessions']);
});
test('a software kind is required and a failed save retries the same request before the optional invite',async()=>{
  let attempts=0;const f=await creationFixture(async()=>{if(!attempts++)throw {code:'functions/unavailable'};return {project:{id:'created'}};});
  await f.click('create');await f.submit({name:'재시도'});await f.submit({});
  assert.match(f.status.textContent,/게임 또는 문제 해결/);assert.equal(attempts,0);
  await f.submit({projectType:'problem-solving'});
  assert.match(f.status.textContent,/서버에 연결하지 못/);assert.deepEqual(f.destinations,[]);
  await f.submit({projectType:'problem-solving'});
  const writes=f.calls.filter(c=>c.action==='projects.create');
  assert.equal(writes.length,2);assert.deepEqual(writes[0].input,writes[1].input);
  assert.equal(writes[0].input.projectType,'problem-solving');
  await f.submit({});assert.deepEqual(f.destinations,['?workspace=created&tab=sessions']);
});
test('the invitation step issues a real callable request for the just-created project',async()=>{
  const f=await creationFixture();await f.click('create');await f.submit({name:'초대'});await f.submit({projectType:'game'});
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls.at(-1))),{action:'invites.create',input:{projectId:'created'}});
  assert.ok(f.app.innerHTML.includes('https://app.example.test/?invite='+'x'.repeat(22)));
});
test('only the two requested software kinds have distinct opening questions',()=>{
  assert.deepEqual(PROJECT_TYPES.map(type=>type.id),['game','problem-solving']);
  assert.match(projectKind('game').question,/재미/);assert.match(projectKind('problem-solving').question,/불편/);
  for(const value of ['',undefined,'constructor','web',{},[]])assert.equal(projectKind(value),null);
});
test('closing the creation screen retains the draft, switching accounts discards it',async()=>{
  const f=await creationFixture();await f.click('create');assert.doesNotMatch(f.app.innerHTML,/creation-close|취소/);f.input('name','이전 계정의 초안');
  await f.click('home');assert.match(f.app.innerHTML,/<h1>프로젝트<\/h1>/);
  await f.click('create');assert.match(f.app.innerHTML,/value="이전 계정의 초안"/);
  f.observer({ready:true,user:{uid:'other'}});await Promise.resolve();await Promise.resolve();
  await f.click('create');assert.doesNotMatch(f.app.innerHTML,/이전 계정의 초안/);
});

test('the active pill travels forward and backward within the same step track',async()=>{
  const f=await creationFixture();await f.click('create');await f.submit({name:'pill'});await f.click('creation-back');
  assert.match(f.app.innerHTML,/class="creation-track" style="--creation-step:0"/);
  assert.equal(f.animations.length,2);
  assert.equal(f.animations[0][1].transform,'translateX(100%)');
  assert.equal(f.animations[1][0].transform,'translateX(100%)');
  assert.equal(f.animations[1][1].transform,'translateX(0%)');
});

test('language changes retain the creation draft, selected kind and account boundary',async()=>{
  const f=await creationFixture();await f.click('create');f.input('name','한글 제목 · Game');
  f.locale.setLanguage('en');assert.match(f.app.innerHTML,/Give your project a title/);assert.match(f.app.innerHTML,/한글 제목 · Game/);
  await f.submit({name:'한글 제목 · Game'});f.input('projectType','problem-solving');
  f.locale.setLanguage('ko');f.locale.setLanguage('en');
  assert.match(f.app.innerHTML,/value="problem-solving" checked/);assert.match(f.app.innerHTML,/Whose problem/);
  f.observer({ready:true,configured:true,user:null});assert.doesNotMatch(f.app.innerHTML,/한글 제목 · Game/);
  assert.match(f.app.innerHTML,/Get started with Google/);
});
test('language preference survives reload and unavailable browser storage does not break switching',()=>{
  const storage=new Map();const context={localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}};
  const make=()=>runInNewContext(localeCode+'\n({language,setLanguage,t})',{...context});
  const a=make();a.setLanguage('en');assert.equal(make().t('초대'),'Invite');a.setLanguage('invalid');assert.equal(a.language(),'en');
  const blocked=runInNewContext(localeCode+'\n({language,setLanguage})',{localStorage:{getItem(){throw Error();},setItem(){throw Error();}}});
  blocked.setLanguage('en');assert.equal(blocked.language(),'en');
});
test('changing language keeps unsaved contact fields without querying or saving',async()=>{
  const locale=localeFixture(),handlers={},values={name:'작성 중 이름',email:'unsaved@example.test',github:'draft-handle',phone:''};
  let form,calls=0,lastHtml='';
  const app={addEventListener:(name,fn)=>handlers[name]=fn,querySelector:()=>null,querySelectorAll:()=>form?[form]:[]};
  Object.defineProperty(app,'innerHTML',{set(html){
    lastHtml=html;form=html.includes('data-workspace-form="profile"')?{dataset:{workspaceForm:'profile'},elements:Object.keys(values).map(name=>({name,type:'text',value:''}))}:null;
  }});
  const mount=runInNewContext(code+'\nmountWorkspace',{...locale,PROJECT_TYPES,projectKind,qrcode,openingGraph,mountOpeningGraph,URL,URLSearchParams,location:{search:''}});
  mount({app,esc:String,icon:()=>'',watch:next=>next({ready:true,user:{uid:'a'}}),call:async()=>{calls++;return {profile:null,projects:[]};}});
  await new Promise(resolve=>setImmediate(resolve));assert.ok(form,lastHtml);for(const el of form.elements)el.value=values[el.name];
  locale.setLanguage('en');assert.deepEqual(Object.fromEntries(form.elements.map(el=>[el.name,el.value])),values);assert.equal(calls,1);
});

test('reduced motion keeps the current step without running the sliding animation',async()=>{
  const f=await creationFixture(undefined,true);await f.click('create');await f.submit({name:'접근성'});
  assert.match(f.app.innerHTML,/--creation-step:1/);assert.equal(f.animations.length,0);
});

async function projectFixture(){
  const locale=localeFixture(),handlers={},calls=[];let observer,html='';
  const settings={innerHTML:'',open:false,showModal(){this.open=true;},close(){this.open=false;}};
  const app={addEventListener:(name,fn)=>handlers[name]=fn,querySelector:selector=>selector==='#workspace-settings'?settings:selector==='dialog[open]'&&settings.open?settings:null};
  Object.defineProperty(app,'innerHTML',{get:()=>html,set:value=>{html=value;settings.open=false;settings.innerHTML='';}});
  const mount=runInNewContext(code+'\nmountWorkspace',{...locale,PROJECT_TYPES,projectKind,qrcode,openingGraph,mountOpeningGraph,URL,URLSearchParams,location:{search:'?workspace=project',pathname:'/'}});
  mount({app,icon:()=>'',esc:value=>String(value).replaceAll('<','&lt;'),watch:fn=>{observer=fn;fn({ready:true,configured:true,user:{uid:'owner'}});},call:async action=>{
    calls.push(action);return action==='account'?{profile:{name:'연락처 이름'},projects:[]}:{project:{id:'project',name:'게임 제목',projectType:'game',ownerId:'owner'},members:[{uid:'owner',name:'연락처 이름',email:'owner@example.test',github:'owner',role:'owner'}],opening:{question:projectKind('game').question,answers:[{uid:'owner',content:'저장된 생각',revision:3}]}};
  }});
  await new Promise(resolve=>setImmediate(resolve));
  return {app,locale,settings,calls,observer,click:(action,tab)=>handlers.click({preventDefault(){},target:{closest:()=>({dataset:{workspaceAction:action,tab}})}}),input:value=>handlers.input({target:{name:'answer',value,closest:()=>true}})};
}
test('project navigation opens separate views and preserves an unsaved first answer across them',async()=>{
  const f=await projectFixture();assert.match(f.app.innerHTML,/workspace-project/);assert.match(f.app.innerHTML,/data-cloud-node="answer:owner"/);assert.doesNotMatch(f.app.innerHTML,/아이디어 맵을 준비/);assert.doesNotMatch(f.app.innerHTML,/<textarea/);
  for(const label of ['세션','팀','버전','아이디어','보고서'])assert.ok(f.app.innerHTML.includes(label));
  await f.click('project-tab','sessions');assert.match(f.app.innerHTML,/data-revision="3"/);f.input('  작성 중\n두 줄의 생각');
  await f.click('project-tab','team');assert.match(f.app.innerHTML,/owner@example.test/);assert.doesNotMatch(f.app.innerHTML,/<textarea/);
  await f.click('project-tab','sessions');assert.ok(f.app.innerHTML.includes('  작성 중\n두 줄의 생각'));assert.match(f.app.innerHTML,/data-revision="3"/);
  await f.click('project-tab','invalid');assert.match(f.app.innerHTML,/<textarea/);assert.deepEqual(f.calls,['account','projects.get']);
});
test('settings is a page with visibility controls and four language options, retaining the session draft on return',async()=>{
  const f=await projectFixture();await f.click('project-tab','sessions');f.input('번역하면 안 되는 초안');
  assert.doesNotMatch(f.app.innerHTML,/data-language/);await f.click('settings');assert.match(f.app.innerHTML,/<h1>설정<\/h1>/);assert.doesNotMatch(f.app.innerHTML,/settings-back/);assert.match(f.app.innerHTML,/data-workspace-form="settings"/);assert.doesNotMatch(f.app.innerHTML,/<dialog|onboarding-layout/);
  for(const lang of ['ko','en','zh','ja'])assert.ok(f.app.innerHTML.includes(`data-language value="${lang}"`));
  assert.doesNotMatch(f.app.innerHTML,/name="public-name"/);assert.match(f.app.innerHTML,/항상 공개/);assert.doesNotMatch(f.app.innerHTML,/이름은 항상 팀원에게 공개됩니다|언어는 변경 저장을 누르면/);assert.match(f.app.innerHTML,/<strong>이름<\/strong>/);
  for(const [key,max] of Object.entries({name:60,email:254,github:39,phone:30}))assert.match(f.app.innerHTML,new RegExp(`name="${key}"[^>]*maxlength="${max}"`));
  assert.ok(f.app.innerHTML.indexOf('language-settings-title')<f.app.innerHTML.indexOf('class="settings-save"'));
  assert.match(f.app.innerHTML,/name="public-email" checked/);f.locale.setLanguage('en');assert.match(f.app.innerHTML,/Profile information/);
  await f.click('project-tab','sessions');assert.match(f.app.innerHTML,/번역하면 안 되는 초안/);assert.match(f.app.innerHTML,/What kind of fun/);assert.deepEqual(f.calls,['account','projects.get']);
});
test('signing out from a project clears the settings contents and private draft',async()=>{
  const f=await projectFixture();await f.click('project-tab','sessions');f.input('비공개 초안');await f.click('settings');
  f.observer({ready:true,configured:true,user:null});assert.doesNotMatch(f.app.innerHTML,/비공개 초안|연락처 이름|owner@example.test/);assert.equal(f.settings.open,false);assert.equal(f.settings.innerHTML,'');
});

test('visibility accepts four booleans and leaves legacy requests without visibility unchanged',()=>{
  const fields={name:'팀원',email:'member@example.test',github:'member',phone:''},visibility={name:false,email:false,github:true,phone:false};
  assert.deepEqual(profileInput({...fields,visibility}),{...fields,visibility:{...visibility,name:true}});assert.deepEqual(profileInput(fields),fields);
  for(const value of [null,[],{}, {...visibility,email:'false'},{...visibility,admin:true}])assert.throws(()=>profileInput({...fields,visibility:value}));
});
test('all four languages persist and Chinese/Japanese cover the English UI keys and placeholders',()=>{
  const dictionaries=runInNewContext(localeCode+'\n({translations:dictionaries.en,chinese:dictionaries.zh,japanese:dictionaries.ja})');
  for(const dictionary of [dictionaries.chinese,dictionaries.japanese])for(const key of Object.keys(dictionaries.translations)){
    assert.equal(typeof dictionary[key],'string',key);assert.ok(dictionary[key]);
    assert.deepEqual((dictionary[key].match(/\{\w+\}/g)||[]).sort(),(dictionaries.translations[key].match(/\{\w+\}/g)||[]).sort());
  }
  const storage=new Map(),context={localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}};
  const make=()=>runInNewContext(localeCode+'\n({language,setLanguage,t})',{...context});
  for(const [lang,label] of [['ko','설정'],['en','Settings'],['zh','设置'],['ja','設定']]){const f=make();f.setLanguage(lang);assert.equal(make().language(),lang);assert.equal(f.t('설정'),label);assert.equal(f.t('사용자가 쓴 원문'),'사용자가 쓴 원문');}
});

test('profile lengths are bounded and names cannot be hidden',()=>{
 const fields={name:'a'.repeat(60),email:'a'.repeat(242)+'@example.com',github:'a'.repeat(39),phone:'1'.repeat(30)};
 assert.equal(profileInput(fields).name.length,60);
 for(const key of Object.keys(fields))assert.throws(()=>profileInput({...fields,[key]:fields[key]+'a'}));
});
test('language previews are not persisted until saved',()=>{
 const storage=new Map(),f=runInNewContext(localeCode+'\n({language,setLanguage})',{localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
 f.setLanguage('ja',{persist:false});assert.equal(f.language(),'ja');assert.equal(storage.size,0);
 f.setLanguage('ja');assert.equal(storage.get('teamflow.language'),'ja');
});

test('an automatic invitation failure preserves the created project and allows starting without inviting',async()=>{
 const f=await creationFixture(undefined,false,async()=>{throw {code:'functions/unavailable'};});
 await f.click('create');await f.submit({name:'초대 실패'});await f.submit({projectType:'game'});
 assert.match(f.app.innerHTML,/초대 다시 시도/);assert.match(f.app.innerHTML,/초대 없이 시작하기/);
 assert.equal(f.calls.filter(c=>c.action==='projects.create').length,1);
 await f.submit({});assert.deepEqual(f.destinations,['?workspace=created&tab=sessions']);
});
test('opening graph preserves exact source text and revisions as unconfirmed individual proposals',()=>{
 const raw='  원문\n줄바꿈 <script> ';const data={question:'첫 질문',answers:[{uid:'a',content:raw,revision:3,updatedAt:1},{uid:'b',content:'같은 제안',revision:1},{uid:'c',content:'같은 제안',revision:2},{uid:'blank',content:'  '} ]};
 const graph=openingGraph(data);assert.equal(graph.nodes.length,4);assert.equal(graph.edges.length,3);
 assert.equal(graph.nodes[1].content,raw);assert.equal(graph.nodes[1].revision,3);assert.equal(graph.nodes[1].kind,'proposal');
 assert.notEqual(graph.nodes[2].id,graph.nodes[3].id);assert.deepEqual(openingGraph(null),{nodes:[],edges:[]});assert.equal(data.answers.length,4);
});

test('cloud map routes numeric edge paths and follows keyboard movement',()=>{
  const edges={},handlers={},positions={},model=openingGraph({question:'질문',answers:[{uid:'a',content:'제안',revision:1}]});
  const cards=model.nodes.map(n=>({dataset:{cloudNode:n.id},style:{},offsetHeight:150}));
  const svg={setAttribute(){},querySelector:()=>edges};
  const stage={style:{},querySelectorAll:()=>cards,querySelector:()=>svg};
  const root={querySelectorAll(){},querySelector:()=>stage,addEventListener:(name,fn)=>handlers[name]=fn};
  mountOpeningGraph(root,model,positions);
  assert.match(edges.innerHTML,/d="M \d/);assert.doesNotMatch(edges.innerHTML,/object Object|NaN|undefined/);
  const previous=edges.innerHTML;
  handlers.keydown({key:'ArrowDown',shiftKey:true,preventDefault(){},target:{closest:()=>cards[1]}});
  assert.notEqual(edges.innerHTML,previous);assert.equal(positions['answer:a'].y,86);
});
