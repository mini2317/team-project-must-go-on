// Draw a connection without moving the document's blocks. The existing result endpoint validates and saves the link.
export function mountDecisionConnector(root,{targets,connect,start=()=>{},error=()=>{},t=x=>x}){
 const doc=root.ownerDocument,win=doc.defaultView,svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),path=doc.createElementNS('http://www.w3.org/2000/svg','path');
 svg.classList.add('decision-connection-wire');svg.setAttribute('aria-hidden','true');svg.append(path);doc.body.append(svg);
 let key=null,drag=null,point=null,hover=null,saving=false,ignoreClick=false,disposed=false;
 const source=()=>[...root.querySelectorAll('[data-connect-result]')].find(b=>b.dataset.connectResult===key);
 const rows=()=>[...root.querySelectorAll('[data-connect-target]')];
 const eligible=()=>new Set(key?targets(key):[]);
 const targetAt=(x,y)=>doc.elementFromPoint(x,y)?.closest('[data-connect-target]');
 const say=text=>{const status=root.querySelector('[data-connect-status]');if(status)status.textContent=t(text);};
 function paint(){
  const button=source();svg.toggleAttribute('hidden',!key||!button||!point||!root.isConnected);if(svg.hasAttribute('hidden'))return;
  const a=button.getBoundingClientRect(),b=hover?.getBoundingClientRect(),x=a.left+a.width/2,y=a.top+a.height/2,end=b?{x:b.left+(hover.matches('tr')?11:-6.5),y:b.top+b.height/2}:point;
  const bend=Math.max(40,Math.abs(end.x-x)/2);
  path.setAttribute('d',`M ${x} ${y} C ${x+bend} ${y}, ${end.x-bend} ${end.y}, ${end.x} ${end.y}`);
 }
 function refresh(){
  const allowed=eligible(),button=source();if(key&&(!button||button.disabled)){cancel();return;}if(hover&&!root.contains(hover))hover=null;
  root.classList.toggle('is-connecting',!!key);
  for(const b of root.querySelectorAll('[data-connect-result]'))b.setAttribute('aria-pressed',String(b.dataset.connectResult===key));
  for(const row of rows()){
   const valid=allowed.has(row.dataset.connectTarget);row.classList.toggle('can-connect',!!key&&valid);row.classList.toggle('cannot-connect',!!key&&!valid);row.classList.toggle('connection-over',row===hover);
   const b=row.querySelector('[data-connect-pick]');if(b){b.hidden=!key;b.disabled=!valid;}
  }
  if(key)say('연결할 결정을 고르거나 연결점을 끌어 놓으세요. Esc로 취소해요.');paint();
 }
 function release(){if(drag&&root.hasPointerCapture?.(drag.pointer))root.releasePointerCapture(drag.pointer);drag=null;}
 function cancel(){release();key=null;point=null;hover=null;refresh();svg.setAttribute('hidden','');say('');}
 function activate(value){key=value;hover=null;point=null;start(key);refresh();}
 async function choose(id){
  if(!key||saving)return;
  if(!eligible().has(id)){say('이 결정에는 연결할 수 없어요. 다른 결정을 골라 주세요.');return;}
  const picked=key;saving=true;release();say('연결을 저장하고 있어요.');
  try{await connect(picked,id);cancel();say('연결 위치를 바꿨어요. 최종 반영 전까지 맵은 바뀌지 않아요.');}
  catch(e){cancel();error(e);}
  finally{saving=false;}
 }
 function down(e){
  const b=e.target.closest('[data-connect-result]');if(!b||b.disabled||e.button!==0||saving)return;
  e.preventDefault();e.stopPropagation();drag={pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false};root.setPointerCapture?.(e.pointerId);activate(b.dataset.connectResult);
 }
 function move(e){
  if(!key)return;
  point={x:e.clientX,y:e.clientY};const row=targetAt(point.x,point.y);hover=row&&root.contains(row)&&eligible().has(row.dataset.connectTarget)?row:null;
  if(drag){drag.moved||=Math.hypot(point.x-drag.x,point.y-drag.y)>5;e.preventDefault();}
  for(const r of rows())r.classList.toggle('connection-over',r===hover);paint();
 }
 function up(e){
  if(!drag||e.pointerId!==drag.pointer)return;
  const moved=drag.moved,row=targetAt(e.clientX,e.clientY);release();ignoreClick=true;win.setTimeout(()=>{ignoreClick=false;},0);
  e.preventDefault();e.stopPropagation();
  if(moved){if(row&&root.contains(row))void choose(row.dataset.connectTarget);else cancel();}
 }
 function click(e){
  const b=e.target.closest('[data-connect-result]'),row=e.target.closest('[data-connect-target]');
  if(b){e.preventDefault();e.stopPropagation();if(ignoreClick&&e.detail>0||b.disabled||saving)return;key===b.dataset.connectResult?cancel():activate(b.dataset.connectResult);return;}
  if(key&&row&&root.contains(row)){e.preventDefault();e.stopPropagation();void choose(row.dataset.connectTarget);}
 }
 function outside(e){if(key&&!root.contains(e.target))cancel();}
 function keydown(e){if(key&&!saving&&e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel();}}
 function lost(){if(drag&&!root.hasPointerCapture?.(drag.pointer))cancel();}
 const handlers={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,lostpointercapture:lost,click};
 for(const [name,fn] of Object.entries(handlers))root.addEventListener(name,fn,true);
 const repaint=()=>{if(!disposed)paint();};win.addEventListener('resize',repaint);doc.addEventListener('scroll',repaint,true);doc.addEventListener('pointerdown',outside,true);doc.addEventListener('keydown',keydown,true);
 svg.setAttribute('hidden','');
 return {refresh,cancel,active:()=>!!key,saving:()=>saving,dispose(){disposed=true;cancel();for(const [name,fn] of Object.entries(handlers))root.removeEventListener(name,fn,true);win.removeEventListener('resize',repaint);doc.removeEventListener('scroll',repaint,true);doc.removeEventListener('pointerdown',outside,true);doc.removeEventListener('keydown',keydown,true);svg.remove();}};
}
