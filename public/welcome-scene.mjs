// First screen scene (2026-12-03): a meeting file comes in, decisions are adopted, every AI reads them, one AI asks
// when its task differs, the team answers. Steps are CSS classes s1..s10 on the stage. The scene runs in four segments
// shown as progress bars under it; clicking a segment replays the scene from there. After the last one it starts over.
export const WELCOME_SEGMENTS=[
 {label:'회의록 올리기',steps:[[300,1]],hold:1000},
 {label:'결정 확인',steps:[[0,2],[450,3],[450,4],[450,5],[900,6]],hold:1300},
 {label:'AI가 읽기',steps:[[0,7]],hold:2200},
 {label:'다르면 확인',steps:[[0,8],[2200,9],[1400,10]],hold:2600}
];
const first=i=>WELCOME_SEGMENTS[i].steps[0][1];
const length=seg=>seg.steps.reduce((sum,[wait])=>sum+wait,0)+seg.hold;
const show=(stage,step)=>{stage.className='welcome-stage';for(let i=1;i<=step;i++)stage.classList.add('s'+i);};
export function playWelcomeScene(stage,{bar=null,still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches}={}){
 const timers=[],buttons=[...(bar?.querySelectorAll('[data-scene-segment]')||[])];
 const stop=()=>{timers.forEach(clearTimeout);timers.length=0;};
 const at=(ms,fn)=>timers.push(setTimeout(()=>{if(stage.isConnected)fn();else stop();},ms));
 function mark(current,ms){
  buttons.forEach((button,i)=>{
   button.classList.toggle('is-done',i<current);button.classList.toggle('is-current',i===current);
   button.setAttribute('aria-current',i===current?'step':'false');
   const fill=button.querySelector('i b');if(!fill)return;
   fill.style.animation='none';void fill.offsetWidth;
   fill.style.animation=i===current&&ms?`ws-fill ${ms}ms linear forwards`:'';
  });
 }
 function play(index){
  stop();const seg=WELCOME_SEGMENTS[index];
  show(stage,first(index)-1);
  if(still){show(stage,10);mark(WELCOME_SEGMENTS.length,0);return;}
  mark(index,length(seg));
  let ms=0;seg.steps.forEach(([wait,step])=>{ms+=wait;at(ms,()=>stage.classList.add('s'+step));});
  ms+=seg.hold;
  if(index<WELCOME_SEGMENTS.length-1)at(ms,()=>play(index+1));
  else{at(ms,()=>stage.classList.add('out'));at(ms+500,()=>play(0));}
 }
 const onClick=e=>{const b=e.target.closest?.('[data-scene-segment]');if(b)play(Number(b.dataset.sceneSegment));};
 bar?.addEventListener('click',onClick);
 play(0);
 return ()=>{stop();bar?.removeEventListener('click',onClick);};
}
// 작동 방식: three steps with the real connection screens; picking a step shows its screen.
export function mountWelcomeHow(root){
 root?.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-how-step]');if(!b)return;
  root.querySelectorAll('[data-how-step]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));
  root.querySelectorAll('[data-how-shot]').forEach(x=>{x.hidden=x.dataset.howShot!==b.dataset.howStep;});
 });
}
