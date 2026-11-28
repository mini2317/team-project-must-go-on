const liveDatabase=()=>import('./account.mjs').then(m=>m.liveDatabase());
import {peerColor} from './live-slides.mjs';
const tabs={ai:'AI 작업',results:'결과물',sessions:'논의',ideas:'아이디어',board:'일정',outline:'슬라이드',questions:'예상 질문',materials:'자료실',versions:'기록',settings:'설정'};
const fields={preparation:'preparationField',title:'sectionTitle',memo:'sectionMemo',mindmap:'mmId'};
const ownerActions=new Set(['agendas-recommend','agenda-scope','agenda-queue','agenda-defer','agendas-start','agendas-meet','meeting-wrap','meeting-prepare','agenda-drop','goal-setup','problem-start']);
const sections={notes:'.meeting-notes',results:'.collaboration-results',heading:'.workspace-page-heading',flowStep:'.discussion-flow-node',flow:'.discussion-flow',agendaHeading:'.agenda-planner > header',agendaCard:'.agenda-card-body',agendaCardHead:'.agenda-card-heading',agendaList:'.agenda-direct-list',meetingHeading:'.meeting-heading',meetingReview:'form[data-workspace-form="meeting-review"]',meetingPanel:'.meeting-inspector',slide:'.slide-canvas',library:'.library-detail',schedule:'.schedule-section',ideasPanel:'.cloud-map-inspector',mindmapCenter:'.mindmap-root',mindmapPanel:'.mindmap-elements',mindmap:'.mindmap-canvas',workbench:'.meeting-workbench'};
// Presence and canvas coordinates are ephemeral. Content is still saved by authenticated, revision-checked Functions.
export function connectLiveProject(root,{projectId,uid,name,color:picked,t=x=>x,esc,load=liveDatabase,outline,qa,notes,workbench,preparation,meeting,activity,recommendations,navigate=()=>true}){
 let serverOffset=0,joining=null;
 let stopped=false,sdk,db,mine,offs=[],beat,timer,paintTimer,ui={},others=[],all=[],rooms={},state={},outlineState={slide:'',field:''},joined=false,lastPointer=null,following=null,menu=null,avatarRoot=null,avatarHTML='',followingBusy=false;
 const connection=crypto.randomUUID(),path=`live/${projectId}`,color=peerColor(uid,picked),active=()=>ui.meeting?.phase==='active',collaborating=()=>others.length>0,graphs=()=>Object.fromEntries((ui.graphs||[]).filter(c=>c?.room).map(c=>[c.room,c]));
 const send=()=>{timer=null;if(stopped||!mine||!joined)return;void sdk.update(mine,{name:String(name||'?').slice(0,60),color,tab:ui.tab||'ideas',meetingId:ui.meeting?.id||'',...state,...outlineState,following:following||'',camera:camera(),at:sdk.serverTimestamp()}).catch(()=>{});};
 const schedule=()=>{if(!timer)timer=setTimeout(send,80);};
 const peers=()=>Object.values(Object.fromEntries(others.map(p=>[p.uid,p])));
 function camera(){const c=Object.values(graphs())[0];if(!c)return null;const v=c.snapshot().view;return {room:c.room,zoom:v.zoom,x:(v.left+(c.root.clientWidth||0)/2)/v.zoom,y:(v.top+(c.root.clientHeight||0)/2)/v.zoom};}
 function stopFollowing(){following=null;followingBusy=false;schedule();paint();}
 async function followPeer(){
  if(!following||followingBusy||stopped)return;const peer=peers().find(p=>p.uid===following);if(!peer||peer.following){stopFollowing();return;}
  followingBusy=true;const id=following;
  try{if(!await navigate(peer)){stopFollowing();return;}if(stopped||following!==id)return;
   const cam=peer.camera,c=cam&&graphs()[cam.room];
   if(peer.tab===ui.tab&&c&&['ideas','meeting'].includes(cam.room)&&Number.isFinite(cam.zoom)&&cam.zoom>=.1&&cam.zoom<=2&&[cam.x,cam.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1000000)){
    c.receiveLayout({camera:true,view:{zoom:cam.zoom,left:Math.max(0,cam.x*cam.zoom-(c.root.clientWidth||0)/2),top:Math.max(0,cam.y*cam.zoom-(c.root.clientHeight||0)/2)}});
   }else if(peer.tab===ui.tab){ui.outline?.follow?.(peer.slide);const at=position(peer);if(at&&Number.isFinite(peer.screenY))globalThis.scrollBy?.({top:at.y-peer.screenY*(globalThis.innerHeight||0),behavior:'instant'});}
  }finally{followingBusy=false;}
 }
 function peerHTML(p){const mine=p.uid===uid,label=p.name+' / '+t(tabs[p.tab]||''),isFollowing=p.uid===following;
  if(mine)return `<span class="project-peer-self" title="${esc(p.name)}"><span class="project-peer-avatar" style="--peer:${p.color}">${esc([...p.name][0]||'?')}</span></span>`;
  return `<div class="project-peer${menu===p.uid?' is-open':''}"><button type="button" class="project-peer-avatar${isFollowing?' is-followed':''}" style="--peer:${p.color}" data-peer-id="${esc(p.uid)}" aria-label="${esc(label)}" aria-expanded="${menu===p.uid}">${esc([...p.name][0]||'?')}</button><div class="project-peer-info"><strong>${esc(p.name)}${mine?` <small>${t('나')}</small>`:''}</strong><span>${t(tabs[p.tab]||'')}</span>${mine?'':`<button type="button" data-follow-peer="${esc(p.uid)}" ${p.following&&!isFollowing?'disabled':''}>${t(isFollowing?'따라가기 취소':'따라가기')}</button>`}</div></div>`;
 }
 function peerAction(e){const button=e.target.closest?.('[data-follow-peer],[data-peer-id],[data-peer-more],[data-follow-stop]');if(!button){if(menu){menu=null;paint();}return;}
  if(button.hasAttribute('data-follow-stop')){stopFollowing();return;}
  if(button.hasAttribute('data-follow-peer')){const id=button.dataset.followPeer;if(id===uid)return;if(id===following){stopFollowing();return;}if(!peers().some(p=>p.uid===id&&!p.following))return;following=id;menu=null;schedule();paint();void followPeer();return;}
  menu=button.hasAttribute('data-peer-more')?(menu==='more'?null:'more'):(menu===button.dataset.peerId?null:button.dataset.peerId);paint();
  [...(root.querySelectorAll?.('[data-peer-id],[data-peer-more]')||[])].find(el=>el.dataset.peerId===button.dataset.peerId&&el.hasAttribute('data-peer-more')===button.hasAttribute('data-peer-more'))?.focus?.();
 }
 const leaveFollow=e=>{if(following&&!e.target.closest?.('[data-project-peers]'))stopFollowing();};
 const escape=e=>{if(e.key==='Escape'){menu=null;if(following)stopFollowing();else paint();}};
 root.addEventListener('click',peerAction);root.addEventListener('pointerdown',leaveFollow);root.addEventListener('input',leaveFollow);root.addEventListener('wheel',leaveFollow,{passive:true});root.ownerDocument?.addEventListener('keydown',escape);
 function position(peer){
  if(peer.tab!==ui.tab||!Number.isFinite(peer.x)||!Number.isFinite(peer.y))return;
  let element;if(peer.anchor==='graph')element=graphs()[peer.key]?.root?.querySelector('[data-cloud-stage]');
  else if(peer.anchor==='action'){if(!ownerActions.has(peer.key))return;element=[...root.querySelectorAll('[data-workspace-action]')].filter(el=>el.dataset.workspaceAction===peer.key)[peer.index||0];}
  else if(peer.anchor==='section'){const [key,id]=peer.key.split('|');if(!Object.hasOwn(sections,key))return;if(id&&!([...root.querySelectorAll('[data-cloud-node][aria-pressed=true]')].some(n=>n.dataset.cloudNode===id)))return;element=root.querySelectorAll(sections[key])[peer.index||0];}
  else if(fields[peer.anchor])element=[...root.querySelectorAll(`[data-${fields[peer.anchor].replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}]`)].find(el=>el.dataset[fields[peer.anchor]]===peer.key&&String(el.dataset.index||0)===String(peer.index||0));
  else element=root.querySelector('.workspace-page-content');
  if(element?.documentWriter)element=element.documentWriter.dom;if(!element)return;const r=element.getBoundingClientRect();if(!r.width||!r.height)return;
  if(peer.anchor==='graph'){const c=graphs()[peer.key],zoom=c?.snapshot().view.zoom||1,at={x:r.left+peer.x*zoom,y:r.top+peer.y*zoom},frame=c.root.getBoundingClientRect?.();if(frame&&(at.x<frame.left||at.x>frame.right||at.y<frame.top||at.y>frame.bottom))return;return at;}
  return {x:r.left+peer.x*r.width,y:r.top+peer.y*r.height};
 }
 function paint(){
  if(stopped)return;let layer=root.querySelector('[data-project-cursors]');if(!layer){layer=root.ownerDocument.createElement('div');layer.dataset.projectCursors='';layer.className='project-cursors';root.append(layer);}
  layer.innerHTML=collaborating()?peers().map(p=>{const at=position(p);return at?`<span class="project-peer-cursor${p.typing?' is-typing':''}" style="left:${at.x}px;top:${at.y}px;--peer:${p.color}">${p.typing?'<i class="project-peer-caret" aria-hidden="true"></i>':'<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 1l11 6-5 1.5L6 14z"/></svg>'}<b>${esc(p.name)}</b></span>`:'';}).join(''):'';
  const avatars=root.querySelector('[data-project-peers]'),list=[{uid,name,color,tab:ui.tab},...peers()];
  const html=joined?list.slice(0,4).map(peerHTML).join('')+(list.length>4?`<div class="project-peer${menu==='more'?' is-open':''}"><button type="button" class="project-peer-more" data-peer-more aria-label="${t('접속자 더 보기')}" aria-expanded="${menu==='more'}">+${list.length-4}</button><div class="project-peer-overflow">${list.slice(4).map(peerHTML).join('')}</div></div>`:'')+(following?`<button type="button" class="project-follow-stop" data-follow-stop>${t('따라가기 취소')}</button>`:''):'';
  if(avatars&&(avatarRoot!==avatars||avatarHTML!==html)){avatars.innerHTML=html;avatarRoot=avatars;avatarHTML=html;}

  ui.outline?.peers?.(others.filter(p=>p.tab==='outline').map(({x,y,...p})=>p));
 }
 const roomId=room=>room==='ideas'?'':room==='meeting'&&active()?ui.meeting.id:null;
 let canvasTimers={};
 function publish(room){
  if(!mine||!others.length||!graphs()[room]||roomId(room)===null)return;
  if(canvasTimers[room])return;
  canvasTimers[room]=setTimeout(()=>{delete canvasTimers[room];if(stopped||!others.length||!graphs()[room]||roomId(room)===null)return;const value=graphs()[room].snapshot();void sdk.set(sdk.ref(db,`${path}/canvases/${room}`),{meetingId:roomId(room),positions:JSON.stringify(value.positions),view:JSON.stringify(value.view),by:connection,at:sdk.serverTimestamp()}).catch(()=>{});},80);
 }
 function adopt(room){const value=rooms[room],c=graphs()[room];if(!others.length||!c||roomId(room)===null||value?.meetingId!==roomId(room)||value.by===connection||!all.some(p=>p.connection===value.by))return;try{c.receiveLayout({positions:JSON.parse(value.positions),view:JSON.parse(value.view),camera:false});}catch{};}
 function syncRooms(){for(const [room,c] of Object.entries(graphs()))c.shareLayout?.(roomId(room)!==null&&!!others.length);if(!others.length)return;const leader=all.filter(p=>p.tab===ui.tab).sort((a,b)=>a.joinedAt-b.joinedAt||a.connection.localeCompare(b.connection))[0];for(const room of Object.keys(graphs())){if(roomId(room)===null)continue;if(rooms[room]?.meetingId===roomId(room)&&all.some(p=>p.connection===rooms[room].by))adopt(room);else if(leader?.connection===connection)publish(room);}}
 const pointer=(e,typing=false)=>{
  if(!typing)lastPointer={clientX:e.clientX,clientY:e.clientY,target:e.target};
  if(!root.querySelector('.workspace-project'))return;const graph=e.target.closest?.('[data-cloud-map],[data-meeting-map]'),field=e.target.closest?.('[data-preparation-field],[data-section-title],[data-section-memo],[data-mm-id]');let element,anchor='page',key='',index=0;
  if(graph){element=graph.querySelector('[data-cloud-stage]');anchor='graph';key=graph.hasAttribute('data-meeting-map')?'meeting':'ideas';}
  else if(field){element=field;anchor=field.hasAttribute('data-preparation-field')?'preparation':field.hasAttribute('data-mm-id')?'mindmap':field.hasAttribute('data-section-title')?'title':'memo';key=field.dataset[fields[anchor]];index=+field.dataset.index||0;}
  else {const control=e.target.closest?.('[data-workspace-action]');const match=Object.entries(sections).map(([id,selector])=>[id,selector,e.target.closest?.(selector)]).find(([, ,el])=>el&&root.contains(el));if(control&&ownerActions.has(control.dataset.workspaceAction)){element=control;anchor='action';key=control.dataset.workspaceAction;index=[...root.querySelectorAll('[data-workspace-action]')].filter(el=>el.dataset.workspaceAction===key).indexOf(control);}else if(match){[key,,element]=match;anchor='section';index=[...root.querySelectorAll(sections[key])].indexOf(element);if(key==='ideasPanel'||key==='meetingPanel'){const selected=root.querySelector('[data-cloud-node][aria-pressed=true]');if(!selected)return;key+='|'+selected.dataset.cloudNode;}}else element=root.querySelector('.workspace-page-content');}
  if(element?.documentWriter)element=element.documentWriter.dom;if(!element)return;const r=element.getBoundingClientRect();if(!r.width||!r.height)return;const zoom=anchor==='graph'?(graphs()[key]?.snapshot().view.zoom||1):1;
  state={anchor,key,index,screenY:Math.max(0,Math.min(1,e.clientY/(globalThis.innerHeight||1))),x:anchor==='graph'?(e.clientX-r.left)/zoom:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:anchor==='graph'?(e.clientY-r.top)/zoom:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height)),typing};if(state.x<0||state.y<0)return;schedule();
 };
 // While I type, teammates see a text caret where I am writing instead of my pointer; it turns back after a pause.
 let typingTimer=null;
 function typed(){const doc=root.ownerDocument,el=doc?.activeElement;if(!el||!root.contains(el)||!(el.isContentEditable||el.matches?.('textarea,input')))return;let rect=null;if(el.isContentEditable){const sel=doc.getSelection?.();if(sel?.rangeCount)rect=sel.getRangeAt(0).getClientRects?.()[0]||sel.getRangeAt(0).getBoundingClientRect();}if(!rect?.height){const r=el.getBoundingClientRect();rect={left:r.left+12,top:r.top+8,height:20};}
  pointer({clientX:rect.left,clientY:rect.top+rect.height/2,target:el},true);clearTimeout(typingTimer);typingTimer=setTimeout(()=>{if(state.typing){state={...state,typing:false};schedule();}},2500);}
 function viewport(){paint();schedule();if(lastPointer){const target=root.ownerDocument?.elementFromPoint?.(lastPointer.clientX,lastPointer.clientY)||lastPointer.target;if(root.contains?.(target))pointer({...lastPointer,target});}}
 const move=e=>pointer(e);root.addEventListener('pointermove',move);root.addEventListener('input',typed,true);root.ownerDocument?.addEventListener('scroll',viewport,true);
 load().then(async client=>{if(stopped||!client)return;({sdk,db}=client);
  const listen=(key,fn)=>offs.push(sdk.onValue(sdk.ref(db,`${path}/${key}`),snap=>{if(!stopped)fn(snap.val());},()=>{if(key==='participants'){others=[];all=[];paint();}}));
  listen('outline',v=>{if(v)try{outline?.({...v,sections:JSON.parse(v.sections),...(v.documents?{documents:JSON.parse(v.documents)}:{})});}catch{}});
  listen('notes',v=>{if(v)notes?.(v);});
  listen('workbench',v=>{if(v)try{workbench?.({...v,nodes:JSON.parse(v.nodes)});}catch{}});
  listen('qa',v=>{if(v)try{qa?.({revision:v.revision,items:JSON.parse(v.items)});}catch{}});
  listen('recommendations',v=>{try{recommendations?.(v?JSON.parse(v):null);}catch{}});
  listen('collaborations',v=>{if(v)try{preparation?.(JSON.parse(v));}catch{}});
  listen('meeting',v=>{if(v)try{meeting?.(JSON.parse(v));}catch{}});
  listen('activity',v=>{if(v)activity?.(v);});
  listen('canvases',v=>{rooms=v||{};for(const room of Object.keys(graphs()))adopt(room);paint();});
  listen('participants',v=>{const now=Date.now()+serverOffset;all=Object.entries(v||{}).flatMap(([id,connections])=>Object.entries(connections||{}).filter(([,p])=>p&&typeof p.name==='string'&&/^#[0-9a-f]{6}$/.test(p.color)&&Object.hasOwn(tabs,p.tab)&&Number.isFinite(p.at)&&now-p.at<90000).map(([connection,p])=>({uid:id,connection,...p})));others=all.filter(p=>p.uid!==uid);paint();syncRooms();void followPeer();});
  mine=sdk.ref(db,`${path}/participants/${uid}/${connection}`);
  const join=()=>joining??=(async()=>{await sdk.onDisconnect(mine).remove();if(stopped)return;await sdk.set(mine,{name:String(name||'?').slice(0,60),color,tab:ui.tab||'ideas',meetingId:ui.meeting?.id||'',at:sdk.serverTimestamp(),joinedAt:sdk.serverTimestamp()});if(stopped){void sdk.remove(mine);return;}joined=true;send();paint();})().finally(()=>{joining=null;});
  offs.push(sdk.onValue(sdk.ref(db,'.info/serverTimeOffset'),snap=>{serverOffset=Number(snap.val())||0;}));
  offs.push(sdk.onValue(sdk.ref(db,'.info/connected'),snap=>{if(!snap.val()){joined=false;return;}if(!joined&&!stopped)void join().catch(()=>{});}));
  await join();if(stopped)return;beat=setInterval(send,30000);paintTimer=setInterval(()=>{others=others.filter(p=>Date.now()+serverOffset-(p.at||0)<90000);paint();void followPeer();},10000);
 }).catch(()=>{});
 return {forgetCanvas(room){delete rooms[room];},publishCanvas:publish,render(next){ui=next;for(const [room,c] of Object.entries(graphs())){c.onLayout(()=>publish(room));c.onViewport?.(viewport);}if(ui.outline)ui.outline.onPresence?.(next=>{outlineState={slide:next.slide||'',field:next.field||''};schedule();});else outlineState={slide:'',field:''};schedule();paint();syncRooms();void followPeer();},dispose(){stopped=true;offs.forEach(off=>off());clearInterval(beat);clearInterval(paintTimer);clearTimeout(timer);Object.values(canvasTimers).forEach(clearTimeout);root.removeEventListener('click',peerAction);root.removeEventListener('pointerdown',leaveFollow);root.removeEventListener('input',leaveFollow);root.removeEventListener('wheel',leaveFollow);root.ownerDocument?.removeEventListener('keydown',escape);root.removeEventListener('pointermove',move);root.removeEventListener('input',typed,true);clearTimeout(typingTimer);root.ownerDocument?.removeEventListener('scroll',viewport,true);if(mine)void sdk.remove(mine).catch(()=>{});root.querySelector('[data-project-cursors]')?.remove();}};
}
