const liveDatabase=()=>import('./account.mjs').then(m=>m.liveDatabase());
import {peerColor} from './live-slides.mjs';
const tabs={sessions:'논의',ideas:'아이디어',board:'일정',outline:'슬라이드',materials:'자료실',versions:'기록',settings:'설정'};
const fields={preparation:'preparationField',title:'sectionTitle',memo:'sectionMemo'};
const ownerActions=new Set(['agendas-recommend','agenda-scope','agenda-queue','agenda-defer','agendas-start','meeting-wrap','meeting-prepare','agenda-drop','goal-setup','problem-start']);
const sections={heading:'.workspace-page-heading',flowStep:'.discussion-flow-node',flow:'.discussion-flow',agendaHeading:'.agenda-planner > header',agendaCard:'.agenda-card-body',agendaCardHead:'.agenda-card-heading',agendaList:'.agenda-direct-list',meetingHeading:'.meeting-heading',meetingReview:'form[data-workspace-form="meeting-review"]',meetingPanel:'.meeting-inspector',slide:'.slide-canvas',library:'.library-detail',schedule:'.schedule-section',ideasPanel:'.cloud-map-inspector'};
// Presence and canvas coordinates are ephemeral. Content is still saved by authenticated, revision-checked Functions.
export function connectLiveProject(root,{projectId,uid,name,t=x=>x,esc,load=liveDatabase,outline,preparation,meeting,activity,recommendations}){
 let stopped=false,sdk,db,mine,offs=[],beat,timer,paintTimer,ui={},others=[],all=[],rooms={},state={},outlineState={slide:'',field:''},joined=false,lastPointer=null;
 const connection=crypto.randomUUID(),path=`live/${projectId}`,color=peerColor(uid),active=()=>ui.meeting?.phase==='active',collaborating=()=>others.length>0,graphs=()=>Object.fromEntries((ui.graphs||[]).filter(c=>c?.room).map(c=>[c.room,c]));
 const send=()=>{timer=null;if(stopped||!mine||!joined)return;void sdk.update(mine,{name:String(name||'?').slice(0,60),color,tab:ui.tab||'ideas',meetingId:ui.meeting?.id||'',...state,...outlineState,at:sdk.serverTimestamp()}).catch(()=>{});};
 const schedule=()=>{if(!timer)timer=setTimeout(send,80);};
 const peers=()=>Object.values(Object.fromEntries(others.map(p=>[p.uid,p])));
 function position(peer){
  if(peer.tab!==ui.tab||!Number.isFinite(peer.x)||!Number.isFinite(peer.y))return;
  let element;if(peer.anchor==='graph')element=graphs()[peer.key]?.root?.querySelector('[data-cloud-stage]');
  else if(peer.anchor==='action'){if(!ownerActions.has(peer.key))return;element=[...root.querySelectorAll('[data-workspace-action]')].filter(el=>el.dataset.workspaceAction===peer.key)[peer.index||0];}
  else if(peer.anchor==='section'){const [key,id]=peer.key.split('|');if(!Object.hasOwn(sections,key))return;if(id&&!([...root.querySelectorAll('[data-cloud-node][aria-pressed=true]')].some(n=>n.dataset.cloudNode===id)))return;element=root.querySelectorAll(sections[key])[peer.index||0];}
  else if(fields[peer.anchor])element=[...root.querySelectorAll(`[data-${fields[peer.anchor].replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}]`)].find(el=>el.dataset[fields[peer.anchor]]===peer.key&&String(el.dataset.index||0)===String(peer.index||0));
  else element=root.querySelector('.workspace-page-content');
  if(!element)return;const r=element.getBoundingClientRect();if(!r.width||!r.height)return;
  if(peer.anchor==='graph'){const c=graphs()[peer.key],zoom=c?.snapshot().view.zoom||1,at={x:r.left+peer.x*zoom,y:r.top+peer.y*zoom},frame=c.root.getBoundingClientRect?.();if(frame&&(at.x<frame.left||at.x>frame.right||at.y<frame.top||at.y>frame.bottom))return;return at;}
  return {x:r.left+peer.x*r.width,y:r.top+peer.y*r.height};
 }
 function paint(){
  if(stopped)return;let layer=root.querySelector('[data-project-cursors]');if(!layer){layer=root.ownerDocument.createElement('div');layer.dataset.projectCursors='';layer.className='project-cursors';root.append(layer);}
  layer.innerHTML=collaborating()?peers().map(p=>{const at=position(p);return at?`<span class="project-peer-cursor" style="left:${at.x}px;top:${at.y}px;--peer:${p.color}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 1l11 6-5 1.5L6 14z"/></svg><b>${esc(p.name)}</b></span>`:'';}).join(''):'';
  const avatars=root.querySelector('[data-project-peers]');if(avatars)avatars.innerHTML=joined?[{uid,name,color,tab:ui.tab},...peers()].slice(0,4).map(p=>`<span class="project-peer-avatar" style="--peer:${p.color}" title="${esc(p.name+' / '+t(tabs[p.tab]||''))}" aria-label="${esc(p.name+' / '+t(tabs[p.tab]||''))}">${esc([...p.name][0]||'?')}</span>`).join('')+(peers().length>=4?`<span class="project-peer-more" title="${esc(peers().slice(3).map(p=>p.name).join(', '))}">+${peers().length-3}</span>`:''):'';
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
 const pointer=e=>{
  lastPointer={clientX:e.clientX,clientY:e.clientY,target:e.target};
  if(!root.querySelector('.workspace-project'))return;const graph=e.target.closest?.('[data-cloud-map],[data-meeting-map]'),field=e.target.closest?.('[data-preparation-field],[data-section-title],[data-section-memo]');let element,anchor='page',key='',index=0;
  if(graph){element=graph.querySelector('[data-cloud-stage]');anchor='graph';key=graph.hasAttribute('data-meeting-map')?'meeting':'ideas';}
  else if(field){element=field;anchor=field.hasAttribute('data-preparation-field')?'preparation':field.hasAttribute('data-section-title')?'title':'memo';key=field.dataset[fields[anchor]];index=+field.dataset.index||0;}
  else {const control=e.target.closest?.('[data-workspace-action]');const match=Object.entries(sections).map(([id,selector])=>[id,selector,e.target.closest?.(selector)]).find(([, ,el])=>el&&root.contains(el));if(control&&ownerActions.has(control.dataset.workspaceAction)){element=control;anchor='action';key=control.dataset.workspaceAction;index=[...root.querySelectorAll('[data-workspace-action]')].filter(el=>el.dataset.workspaceAction===key).indexOf(control);}else if(match){[key,,element]=match;anchor='section';index=[...root.querySelectorAll(sections[key])].indexOf(element);if(key==='ideasPanel'||key==='meetingPanel'){const selected=root.querySelector('[data-cloud-node][aria-pressed=true]');if(!selected)return;key+='|'+selected.dataset.cloudNode;}}else element=root.querySelector('.workspace-page-content');}
  if(!element)return;const r=element.getBoundingClientRect();if(!r.width||!r.height)return;const zoom=anchor==='graph'?(graphs()[key]?.snapshot().view.zoom||1):1;
  state={anchor,key,index,x:anchor==='graph'?(e.clientX-r.left)/zoom:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:anchor==='graph'?(e.clientY-r.top)/zoom:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};if(state.x<0||state.y<0)return;schedule();
 };
 function viewport(){paint();if(lastPointer){const target=root.ownerDocument?.elementFromPoint?.(lastPointer.clientX,lastPointer.clientY)||lastPointer.target;if(root.contains?.(target))pointer({...lastPointer,target});}}
 root.addEventListener('pointermove',pointer);root.ownerDocument?.addEventListener('scroll',viewport,true);
 load().then(async client=>{if(stopped||!client)return;({sdk,db}=client);
  const listen=(key,fn)=>offs.push(sdk.onValue(sdk.ref(db,`${path}/${key}`),snap=>{if(!stopped)fn(snap.val());},()=>{others=[];paint();}));
  listen('outline',v=>{if(v)try{outline?.({revision:v.revision,sections:JSON.parse(v.sections)});}catch{}});
  listen('recommendations',v=>{try{recommendations?.(v?JSON.parse(v):null);}catch{}});
  listen('collaborations',v=>{if(v)try{preparation?.(JSON.parse(v));}catch{}});
  listen('meeting',v=>{if(v)try{meeting?.(JSON.parse(v));}catch{}});
  listen('activity',v=>{if(v)activity?.(v);});
  listen('canvases',v=>{rooms=v||{};for(const room of Object.keys(graphs()))adopt(room);paint();});
  listen('participants',v=>{const now=Date.now();all=Object.entries(v||{}).flatMap(([id,connections])=>Object.entries(connections||{}).filter(([,p])=>p&&typeof p.name==='string'&&/^#[0-9a-f]{6}$/.test(p.color)&&Object.hasOwn(tabs,p.tab)&&Number.isFinite(p.at)&&now-p.at<90000).map(([connection,p])=>({uid:id,connection,...p})));others=all.filter(p=>p.uid!==uid);paint();syncRooms();});
  mine=sdk.ref(db,`${path}/participants/${uid}/${connection}`);await sdk.onDisconnect(mine).remove();await sdk.set(mine,{name:String(name||'?').slice(0,60),color,tab:ui.tab||'ideas',meetingId:ui.meeting?.id||'',at:sdk.serverTimestamp(),joinedAt:sdk.serverTimestamp()});joined=true;if(stopped){void sdk.remove(mine);return;}send();paint();beat=setInterval(send,30000);paintTimer=setInterval(()=>{others=others.filter(p=>Date.now()-(p.at||0)<90000);paint();},10000);
 }).catch(()=>{});
 return {forgetCanvas(room){delete rooms[room];},publishCanvas:publish,render(next){ui=next;for(const [room,c] of Object.entries(graphs())){c.onLayout(()=>publish(room));c.onViewport?.(viewport);}if(ui.outline)ui.outline.onPresence?.(next=>{outlineState={slide:next.slide||'',field:next.field||''};schedule();});else outlineState={slide:'',field:''};schedule();paint();syncRooms();},dispose(){stopped=true;offs.forEach(off=>off());clearInterval(beat);clearInterval(paintTimer);clearTimeout(timer);Object.values(canvasTimers).forEach(clearTimeout);root.removeEventListener('pointermove',pointer);root.ownerDocument?.removeEventListener('scroll',viewport,true);if(mine)void sdk.remove(mine).catch(()=>{});root.querySelector('[data-project-cursors]')?.remove();}};
}
