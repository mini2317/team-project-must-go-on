import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connectLiveProject} from '../public/live-project.mjs';
import {liveMirror} from '../functions/live.mjs';
import {focusedProblems} from '../functions/problem-choice.mjs';
const tick=()=>new Promise(r=>setImmediate(r));
function client(navigate=()=>true){
 const events={},listeners={},errors={},writes=[],header={innerHTML:''};let layer,layoutChange,viewportChange,zoom=1,stageTop=30,received=[];
 const root={ownerDocument:{createElement:()=>({dataset:{},remove(){}}),addEventListener(){},removeEventListener(){}},querySelector:q=>q==='[data-project-cursors]'?layer:q==='[data-project-peers]'?header:q==='.workspace-project'?{}:null,append:el=>layer=el,contains:()=>true,addEventListener:(name,fn)=>events[name]=fn,removeEventListener(){}};
 const sdk={ref:(_db,path)=>({path}),onValue:(ref,fn,error)=>{errors[ref.path.split('/').at(-1)]=error;listeners[ref.path.split('/').at(-1)]=v=>fn({val:()=>v});return ()=>{};},onDisconnect:()=>({remove:async()=>{}}),set:async(ref,value)=>{writes.push({path:ref.path,value});},update:async(ref,value)=>{writes.push({path:ref.path,value});},remove:async()=>{},serverTimestamp:()=>1};
 const graph={room:'ideas',root:{clientWidth:400,clientHeight:300,hasAttribute:()=>false,getBoundingClientRect:()=>({left:0,top:0,right:500,bottom:500}),querySelector:()=>({getBoundingClientRect:()=>({left:20,top:stageTop,width:300,height:300})})},onLayout:fn=>layoutChange=fn,onViewport:fn=>viewportChange=fn,snapshot:()=>({positions:{n:{x:100,y:200}},view:{zoom,left:0,top:0}}),receiveLayout:value=>received.push(value)};
 const c=connectLiveProject(root,{projectId:'p',uid:'u',name:'우리',navigate,esc:v=>String(v).replaceAll('<','&lt;'),load:async()=>({sdk,db:{}})});c.render({tab:'ideas',meeting:{id:'m',phase:'active'},graphs:[graph]});return {c,listeners,errors,writes,click:dataset=>events.click({target:{closest:()=>({dataset,hasAttribute:k=>Object.hasOwn(dataset,k.replace(/^data-/,'').replace(/-([a-z])/g,(_,c)=>c.toUpperCase()))})}}),stop:()=>events.pointerdown({target:{closest:()=>null}}),point:(x,y)=>events.pointermove({clientX:x,clientY:y,target:{closest:q=>q==='[data-cloud-map],[data-meeting-map]'?graph.root:null}}),header,layer:()=>layer,received,zoom:value=>{zoom=value;viewportChange();},pan:top=>{stageTop=top;viewportChange();},drag:()=>layoutChange()};
}
test('presence stays hidden when alone, shows teammate tabs, and a later join adopts the existing layout without the camera',async()=>{
 const f=client();await tick();await tick();assert.match(f.header.innerHTML,/우리/);assert.equal(f.writes.filter(w=>w.path.includes('/canvases/')).length,0);
 const connection=f.writes[0].path.split('/').at(-1),now=Date.now();f.listeners.participants({u:{[connection]:{name:'우리',color:'#1971c2',tab:'ideas',joinedAt:2,at:now}},v:{existing:{name:'팀원',color:'#2b8a3e',tab:'ideas',joinedAt:1,at:now,anchor:'graph',key:'ideas',x:40,y:60}}});
 f.listeners.canvases({ideas:{meetingId:'',positions:JSON.stringify({n:{x:200,y:300}}),view:JSON.stringify({zoom:2,left:400,top:500}),by:'existing'}});
 assert.match(f.header.innerHTML,/팀원 \/ 아이디어/);assert.match(f.layer().innerHTML,/left:60px;top:90px/);assert.equal(f.received.at(-1).camera,false);assert.deepEqual(f.received.at(-1).positions,{n:{x:200,y:300}});
 f.zoom(2);assert.match(f.layer().innerHTML,/left:100px;top:150px/,'the same world point follows the receiver zoom immediately');
 f.pan(-300);assert.equal(f.layer().innerHTML,'','a cursor outside the map never covers the surrounding interface');f.pan(30);assert.match(f.layer().innerHTML,/left:100px;top:150px/);
 f.point(60,90);f.zoom(1);await new Promise(r=>setTimeout(r,100));assert.equal(f.writes.at(-1).value.x,40);assert.equal(f.writes.at(-1).value.y,60);f.zoom(2);await new Promise(r=>setTimeout(r,100));assert.equal(f.writes.at(-1).value.x,20,'a stationary pointer is recomputed when the sender zooms');assert.equal(f.writes.at(-1).value.y,30);
 const malicious={name:'팀원',color:'#1971c2',tab:'ideas',at:now,anchor:'graph',key:'__proto__',x:1,y:1};assert.doesNotThrow(()=>f.listeners.participants({v:{forged:malicious}}));assert.equal(f.layer().innerHTML,'');
 f.drag();await new Promise(r=>setTimeout(r,100));assert.equal(f.writes.filter(w=>w.path.includes('/canvases/')).length,1);assert.ok(f.writes.every(w=>!w.path.includes('/collaborations')),'presence never writes shared document content');f.c.dispose();
});
test('live mirrors never expose personal answers or let an older membership snapshot restore removed access',async()=>{
 let current=null;const ref={transaction:async fn=>{const next=fn(current);if(next!==undefined)current=structuredClone(next);}};const mirror=liveMirror(()=>({ref:()=>ref})),base={memberIds:['owner','member'],accessRevision:1,openingAnswers:{owner:{content:'private'}},agendaRecommendations:{cards:[{id:'main:problem-definition',reason:'함께 고를 문제'}]},openingAgendas:[{id:'a'}],openingRoundId:'r',openingCollaborations:{a:{agendaId:'a',roundId:'r',content:'shared',revision:1,preparation:{stage:'write'}}}};
 await mirror.sync('p',base);assert.ok(!JSON.stringify(current).includes('private'));assert.match(current.collaborations,/shared/);assert.equal(JSON.parse(current.recommendations).cards[0].id,'main:problem-definition');await mirror.sync('p',{...base,memberIds:['owner'],accessRevision:2});await mirror.sync('p',base);assert.deepEqual(current.members,{owner:true});await mirror.sync('p',{...base,memberIds:[],deletedAt:1,accessRevision:3});await mirror.sync('p',base);assert.equal(current.deleted,true);assert.equal(current.members,undefined);
});
test('the live activity tells teammates when the plan or someone\'s preparation stage changes, without the answers',async()=>{
 let current=null;const ref={transaction:async fn=>{const next=fn(current);if(next!==undefined)current=structuredClone(next);}},mirror=liveMirror(()=>({ref:()=>ref})),base={memberIds:['owner','member'],accessRevision:1,updatedAt:1,agendaPlan:{revision:3,choices:{}},openingAnswers:{member:{content:'private',preparation:{stage:'write'}}}};
 await mirror.sync('p',base);const before=current.activity;assert.equal(before.planRevision,3);assert.equal(before.workRevision,0);assert.ok(!JSON.stringify(current).includes('private'));
 await mirror.sync('p',{...base,updatedAt:2,openingAnswers:{member:{content:'private edit',preparation:{stage:'write'}}}});assert.equal(current.activity.prepared,before.prepared);
 await mirror.sync('p',{...base,updatedAt:3,openingAnswers:{member:{content:'private',preparation:{stage:'ready'}}}});assert.notEqual(current.activity.prepared,before.prepared);
});
test('selecting a problem keeps shared technology and standalone memos, without rewriting the input graph',()=>{
 const graph={nodes:[{id:'a',role:'problem'},{id:'b',role:'problem'},{id:'sa',role:'solution'},{id:'sb',role:'solution'},{id:'t',role:'technology'},{id:'note',kind:'memo'}],edges:[{from:'a',to:'sa'},{from:'b',to:'sb'},{from:'sa',to:'t'},{from:'sb',to:'t'},{from:'b',to:'note',memo:true}]},before=structuredClone(graph),selected=focusedProblems(graph,{winnerId:'a',excluded:['b']});assert.deepEqual(selected.nodes.map(n=>n.id),['a','sa','t','note']);assert.deepEqual(graph,before);
});

test('a shared section anchors the cursor to matching content when owner and member layouts differ',async()=>{
 const handlers={},listeners={},writes=[];let layer;const section={getBoundingClientRect:()=>({left:120,top:310,width:200,height:100})},root={ownerDocument:{createElement:()=>({dataset:{},remove(){}}),addEventListener(){},removeEventListener(){}},querySelector:q=>q==='[data-project-cursors]'?layer:q==='.workspace-project'?{}:null,querySelectorAll:q=>q==='.agenda-card-body'?[section]:[],contains:()=>true,append:el=>layer=el,addEventListener:(n,fn)=>handlers[n]=fn,removeEventListener(){}};
 const sdk={ref:(_db,path)=>({path}),onValue:(ref,fn)=>{listeners[ref.path.split('/').at(-1)]=v=>fn({val:()=>v});return ()=>{};},onDisconnect:()=>({remove:async()=>{}}),set:async()=>{},update:async(_ref,value)=>writes.push(value),remove:async()=>{},serverTimestamp:()=>1};
 const c=connectLiveProject(root,{projectId:'p',uid:'me',name:'나',esc:String,load:async()=>({sdk,db:{}})});c.render({tab:'sessions',graphs:[]});await tick();await tick();listeners.participants({other:{c:{name:'팀원',color:'#1971c2',tab:'sessions',at:Date.now(),anchor:'section',key:'agendaCard',index:0,x:.5,y:.5}}});assert.match(layer.innerHTML,/left:220px;top:360px/);
 handlers.pointermove({clientX:170,clientY:335,target:{closest:q=>q==='.agenda-card-body'?section:null}});await new Promise(r=>setTimeout(r,100));assert.equal(writes.at(-1).anchor,'section');assert.equal(writes.at(-1).key,'agendaCard');assert.equal(writes.at(-1).x,.25);assert.equal(writes.at(-1).y,.25);listeners.participants({other:{c:{name:'팀원',color:'#1971c2',tab:'sessions',at:Date.now(),anchor:'action',key:'agenda-scope',index:0,x:.5,y:.5}}});assert.equal(layer.innerHTML,'','an owner-only button absent on this screen cannot place a misleading cursor');c.dispose();
});

test('a late mirror from the same millisecond cannot roll slides or meeting results backwards',async()=>{
 let current=null;const ref={transaction:async fn=>{const next=fn(current);if(next!==undefined)current=structuredClone(next);}},mirror=liveMirror(()=>({ref:()=>ref})),base={memberIds:['owner'],accessRevision:1,updatedAt:100,openingRoundId:'r',openingMeeting:{id:'m',phase:'active',revision:2},mapRevision:1,openingSharedRevision:1,outline:{revision:2,sections:[{id:'s',title:'두 노드',nodeIds:['a','b']}]}};
 await mirror.sync('p',base);await mirror.sync('p',{...base,outline:{revision:1,sections:[{id:'s',title:'한 노드',nodeIds:['a']}]}});assert.equal(current.outline.revision,2);assert.deepEqual(JSON.parse(current.outline.sections)[0].nodeIds,['a','b']);await mirror.sync('p',{...base,openingMeeting:{...base.openingMeeting,revision:1}});assert.equal(current.activity.meetingRevision,2);
 await mirror.sync('p',{...base,memberIds:[],deletedAt:1,accessRevision:2});assert.equal(current.deleted,true,'membership revocation always wins');
});

test('following adopts a teammate camera, cancels on interaction or exit, and does not follow a following peer',async()=>{
 const visits=[],f=client(peer=>{visits.push(peer.tab);return true;});await tick();await tick();
 const peer={name:'팀원',color:'#1971c2',tab:'ideas',joinedAt:1,at:Date.now(),camera:{room:'ideas',zoom:1.5,x:600,y:500}};
 f.listeners.participants({v:{existing:peer}});f.click({followPeer:'v'});await tick();
 assert.match(f.header.innerHTML,/따라가기 취소/);assert.deepEqual(f.received.at(-1),{camera:true,view:{zoom:1.5,left:700,top:600}});assert.deepEqual(visits,['ideas']);
 f.stop();assert.doesNotMatch(f.header.innerHTML,/data-follow-stop/);
 f.click({followPeer:'v'});await tick();f.click({followPeer:'v'});assert.doesNotMatch(f.header.innerHTML,/data-follow-stop/);
 f.listeners.participants({v:{existing:{...peer,following:'someone'}}});f.click({followPeer:'v'});assert.doesNotMatch(f.header.innerHTML,/data-follow-stop/);
 f.listeners.participants({v:{existing:peer}});f.click({followPeer:'v'});await tick();f.listeners.participants({});await tick();assert.doesNotMatch(f.header.innerHTML,/data-follow-stop/);f.c.dispose();
});
test('following refuses to navigate away from an unsaved editor and validates camera data',async()=>{
 const f=client(()=>false);await tick();await tick();f.listeners.participants({v:{c:{name:'팀원',color:'#1971c2',tab:'board',at:Date.now()}}});f.click({followPeer:'v'});await tick();assert.doesNotMatch(f.header.innerHTML,/data-follow-stop/);assert.equal(f.received.length,0);f.c.dispose();
});


test('your own presence is a passive identity and never a following target',async()=>{
 const visits=[],f=client(peer=>{visits.push(peer.uid);return true;});await tick();await tick();const now=Date.now();f.listeners.participants({u:{mine:{name:'우리',color:'#1971c2',tab:'ideas',at:now}},v:{other:{name:'우리',color:'#2b8a3e',tab:'ideas',at:now}}});
 assert.match(f.header.innerHTML,/class="project-peer-self"/);assert.doesNotMatch(f.header.innerHTML,/data-follow-peer="u"/);assert.match(f.header.innerHTML,/data-follow-peer="v"/,'same names are still different people');f.click({followPeer:'u'});await tick();assert.deepEqual(visits,[]);assert.doesNotMatch(f.header.innerHTML,/data-follow-stop/);f.c.dispose();
});

test('preparation cursors use the visible document editor rather than its hidden backing field',async()=>{
 const listeners={};let layer;const editor={getBoundingClientRect:()=>({left:100,top:200,width:300,height:120})},field={dataset:{preparationField:'technology',index:'0'},documentWriter:{dom:editor},getBoundingClientRect:()=>({left:0,top:0,width:0,height:0})};
 const root={ownerDocument:{createElement:()=>({dataset:{},remove(){}}),addEventListener(){},removeEventListener(){}},querySelector:q=>q==='[data-project-cursors]'?layer:q==='.workspace-project'?{}:null,querySelectorAll:()=>[field],append:el=>layer=el,addEventListener(){},removeEventListener(){}};
 const sdk={ref:(_db,path)=>({path}),onValue:(ref,fn)=>{listeners[ref.path.split('/').at(-1)]=v=>fn({val:()=>v});return ()=>{};},onDisconnect:()=>({remove:async()=>{}}),set:async()=>{},update:async()=>{},remove:async()=>{},serverTimestamp:()=>1};
 const c=connectLiveProject(root,{projectId:'p',uid:'me',name:'나',esc:String,load:async()=>({sdk,db:{}})});c.render({tab:'sessions',graphs:[]});await tick();await tick();listeners.participants({other:{conn:{name:'팀원',color:'#1971c2',tab:'sessions',at:Date.now(),anchor:'preparation',key:'technology',index:0,x:.5,y:.5}}});assert.match(layer.innerHTML,/left:250px;top:260px/);c.dispose();
});

test('new AI work moves the live activity so teammates in a meeting see it',async()=>{
 let current=null;const ref={transaction:async fn=>{const next=fn(current);if(next!==undefined)current=structuredClone(next);}},mirror=liveMirror(()=>({ref:()=>ref}));
 await mirror.sync('p',{memberIds:['owner'],accessRevision:1,updatedAt:1,workRevision:2});assert.equal(current.activity.workRevision,2);
});

test('unrelated stream errors preserve peers and reconnect republishes presence',async()=>{
 const f=client();await tick();await tick();
 f.listeners.participants({v:{c:{name:'팀원',color:'#1971c2',tab:'ideas',at:Date.now()}}});
 f.errors.workbench?.(Error('permission denied'));assert.match(f.header.innerHTML,/팀원/);
 const before=f.writes.length;f.listeners.connected(false);f.listeners.connected(true);await tick();await tick();assert.ok(f.writes.length>before);
 f.listeners.serverTimeOffset(-600000);f.listeners.participants({v:{c:{name:'시계 차이 팀원',color:'#1971c2',tab:'ideas',at:Date.now()-600000}}});assert.match(f.header.innerHTML,/시계 차이 팀원/);f.c.dispose();
});

test('AI and results tabs are recognized presence locations',async()=>{
 const f=client();await tick();await tick();
 for(const tab of ['ai','results']){f.listeners.participants({v:{c:{name:'팀원',color:'#1971c2',tab,at:Date.now()}}});assert.match(f.header.innerHTML,new RegExp(tab==='ai'?'AI 작업':'결과물'));}f.c.dispose();
});
