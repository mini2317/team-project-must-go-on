import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connectLiveProject} from '../public/live-project.mjs';
import {liveMirror} from '../functions/live.mjs';
import {focusedProblems} from '../functions/problem-choice.mjs';
const tick=()=>new Promise(r=>setImmediate(r));
function client(){
 const events={},listeners={},writes=[],header={innerHTML:''};let layer,layoutChange,viewportChange,zoom=1,stageTop=30,received=[];
 const root={ownerDocument:{createElement:()=>({dataset:{},remove(){}}),addEventListener(){},removeEventListener(){}},querySelector:q=>q==='[data-project-cursors]'?layer:q==='[data-project-peers]'?header:q==='.workspace-project'?{}:null,append:el=>layer=el,contains:()=>true,addEventListener:(name,fn)=>events[name]=fn,removeEventListener(){}};
 const sdk={ref:(_db,path)=>({path}),onValue:(ref,fn)=>{listeners[ref.path.split('/').at(-1)]=v=>fn({val:()=>v});return ()=>{};},onDisconnect:()=>({remove:async()=>{}}),set:async(ref,value)=>{writes.push({path:ref.path,value});},update:async(ref,value)=>{writes.push({path:ref.path,value});},remove:async()=>{},serverTimestamp:()=>1};
 const graph={room:'ideas',root:{hasAttribute:()=>false,getBoundingClientRect:()=>({left:0,top:0,right:500,bottom:500}),querySelector:()=>({getBoundingClientRect:()=>({left:20,top:stageTop,width:300,height:300})})},onLayout:fn=>layoutChange=fn,onViewport:fn=>viewportChange=fn,snapshot:()=>({positions:{n:{x:100,y:200}},view:{zoom,left:0,top:0}}),receiveLayout:value=>received.push(value)};
 const c=connectLiveProject(root,{projectId:'p',uid:'u',name:'우리',esc:v=>String(v).replaceAll('<','&lt;'),load:async()=>({sdk,db:{}})});c.render({tab:'ideas',meeting:{id:'m',phase:'active'},graphs:[graph]});return {c,listeners,writes,point:(x,y)=>events.pointermove({clientX:x,clientY:y,target:{closest:q=>q==='[data-cloud-map],[data-meeting-map]'?graph.root:null}}),header,layer:()=>layer,received,zoom:value=>{zoom=value;viewportChange();},pan:top=>{stageTop=top;viewportChange();},drag:()=>layoutChange()};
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
 let current=null;const ref={transaction:async fn=>{const next=fn(current);if(next!==undefined)current=structuredClone(next);}};const mirror=liveMirror(()=>({ref:()=>ref})),base={memberIds:['owner','member'],accessRevision:1,openingAnswers:{owner:{content:'private'}},openingAgendas:[{id:'a'}],openingRoundId:'r',openingCollaborations:{a:{agendaId:'a',roundId:'r',content:'shared',revision:1,preparation:{stage:'write'}}}};
 await mirror.sync('p',base);assert.ok(!JSON.stringify(current).includes('private'));assert.match(current.collaborations,/shared/);await mirror.sync('p',{...base,memberIds:['owner'],accessRevision:2});await mirror.sync('p',base);assert.deepEqual(current.members,{owner:true});await mirror.sync('p',{...base,memberIds:[],deletedAt:1,accessRevision:3});await mirror.sync('p',base);assert.equal(current.deleted,true);assert.equal(current.members,undefined);
});
test('selecting a problem keeps shared technology and standalone memos, without rewriting the input graph',()=>{
 const graph={nodes:[{id:'a',role:'problem'},{id:'b',role:'problem'},{id:'sa',role:'solution'},{id:'sb',role:'solution'},{id:'t',role:'technology'},{id:'note',kind:'memo'}],edges:[{from:'a',to:'sa'},{from:'b',to:'sb'},{from:'sa',to:'t'},{from:'sb',to:'t'},{from:'b',to:'note',memo:true}]},before=structuredClone(graph),selected=focusedProblems(graph,{winnerId:'a',excluded:['b']});assert.deepEqual(selected.nodes.map(n=>n.id),['a','sa','t','note']);assert.deepEqual(graph,before);
});
