// Coach marks for people new to the service: one short tour per screen, skippable (Esc too). Each step is shown once in
// this browser; a step whose target is not on screen yet (an empty meeting has no decision buttons) waits for a later visit.
// A step may list several things at once (items: [[name, one line], ...]). The page re-renders often, so each step finds
// its target again.
const KEY='tmgo.coach.';
// Blocked storage counts as all seen, so a private window is not shown the same tour on every render.
const seenSteps=id=>{try{const v=JSON.parse(localStorage.getItem(KEY+id)||'[]');return Array.isArray(v)?v:[];}catch{return null;}};
const remember=(id,targets)=>{try{localStorage.setItem(KEY+id,JSON.stringify([...new Set([...(seenSteps(id)||[]),...targets])]));}catch{}};
let current=null;

export function coachTour(id,steps,{root=document,t=x=>x,esc=String,force=false}={}){
  const done=force?[]:seenSteps(id);if(current||!done)return false;
  const find=s=>[...root.querySelectorAll(s.target)].find(el=>el.getClientRects().length);
  const list=steps.filter(s=>!done.includes(s.target)&&find(s));if(!list.length)return false;
  const doc=root.ownerDocument||root,win=doc.defaultView;let i=0;
  const ring=doc.createElement('div'),box=doc.createElement('div');
  ring.className='coach-ring';ring.setAttribute('aria-hidden','true');
  box.className='coach-mark';box.setAttribute('role','dialog');box.setAttribute('aria-labelledby','coach-title');box.setAttribute('aria-describedby','coach-body');
  const place=()=>{const el=find(list[i]);if(!el){ring.hidden=true;return;}ring.hidden=false;
    const r=el.getBoundingClientRect(),pad=6,w=box.offsetWidth,h=box.offsetHeight,vw=win.innerWidth,vh=win.innerHeight;
    Object.assign(ring.style,{top:`${r.top-pad}px`,left:`${r.left-pad}px`,width:`${r.width+pad*2}px`,height:`${r.height+pad*2}px`});
    // A narrow target (a rail icon) gets the card at its side, so the card does not cover the icons below it.
    if(r.width<120&&r.right+12+w<=vw){Object.assign(box.style,{top:`${Math.min(Math.max(12,r.top),vh-h-12)}px`,left:`${r.right+12}px`});return;}
    const below=r.bottom+12+h<=vh,top=below?r.bottom+12:Math.max(12,r.top-12-h),left=Math.min(Math.max(12,r.left),vw-w-12);
    Object.assign(box.style,{top:`${top}px`,left:`${Math.max(12,left)}px`});};
  // One placement per frame: scroll events come faster than frames, and placing on each one made the ring shake.
  let frame=0;const later=()=>{if(!frame)frame=win.requestAnimationFrame(()=>{frame=0;place();});};
  const close=()=>{remember(id,list.map(s=>s.target));ring.remove();box.remove();doc.removeEventListener('keydown',key);win.removeEventListener('resize',later);win.removeEventListener('scroll',later,true);clearInterval(follow);if(frame)win.cancelAnimationFrame(frame);current=null;};
  const show=()=>{const s=list[i];find(s)?.scrollIntoView({block:'nearest'});
    box.innerHTML=`${list.length>1?`<p class="coach-step">${i+1} / ${list.length}</p>`:''}<h3 id="coach-title">${esc(t(s.title))}</h3>${String(s.body||'').trim()?`<p id="coach-body">${esc(t(s.body))}</p>`:''}${s.items?`<dl class="coach-list">${s.items.map(([k,v])=>`<div><dt>${esc(t(k))}</dt><dd>${esc(t(v))}</dd></div>`).join('')}</dl>`:''}<footer><button type="button" class="text" data-coach="skip">${esc(t('건너뛰기'))}</button><button type="button" class="primary" data-coach="next">${esc(t(i+1<list.length?'다음':'알겠어요'))}</button></footer>`;
    place();};
  const key=e=>{if(e.key==='Escape')close();};
  box.addEventListener('click',e=>{const a=e.target.closest('[data-coach]')?.dataset.coach;if(a==='skip')close();else if(a==='next'){if(++i<list.length)show();else close();}});
  doc.body.append(ring,box);doc.addEventListener('keydown',key);win.addEventListener('resize',later);win.addEventListener('scroll',later,true);
  // Re-renders and animations move the target without a resize or scroll.
  const follow=setInterval(later,400);
  current={close};show();return true;
}
export const closeCoach=()=>current?.close();
