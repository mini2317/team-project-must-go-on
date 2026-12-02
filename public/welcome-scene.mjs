// First screen scene (2026-12-02): a meeting file comes in, decisions are adopted, every AI reads them, one AI asks
// when its task differs, the team answers. Steps are CSS classes s1..s10 on the stage.
// Wide screens: the stage stays pinned while the chapters on the right scroll by, and each chapter sets the step.
// Narrow screens: no pinning, the scene plays on a timer and starts over.
const TIMED=[600,900,450,450,450,900,1500,2200,1400,900];
const show=(stage,step)=>{stage.className='welcome-stage';for(let i=1;i<=step;i++)stage.classList.add('s'+i);};
export function playWelcomeScene(stage,{chapters=[],wide=globalThis.matchMedia?.('(min-width: 961px)').matches,still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches}={}){
 if(wide&&chapters.length&&globalThis.IntersectionObserver){
  const watch=new IntersectionObserver(entries=>{
   if(!stage.isConnected){watch.disconnect();return;}
   for(const entry of entries)if(entry.isIntersecting){
    chapters.forEach(c=>c.classList.toggle('is-active',c===entry.target));
    show(stage,Number(entry.target.dataset.step)||0);
   }
  },{rootMargin:'-45% 0px -45% 0px'});
  chapters.forEach(c=>watch.observe(c));show(stage,Number(chapters[0].dataset.step)||0);chapters[0].classList.add('is-active');
  return ()=>watch.disconnect();
 }
 const timers=[];
 const stop=()=>{timers.forEach(clearTimeout);timers.length=0;};
 const at=(ms,fn)=>timers.push(setTimeout(()=>{if(stage.isConnected)fn();else stop();},ms));
 function play(){
  stop();show(stage,0);
  if(still){show(stage,TIMED.length);return;}
  let ms=300;TIMED.forEach((wait,i)=>{ms+=wait;at(ms,()=>stage.classList.add('s'+(i+1)));});
  at(ms+3000,()=>stage.classList.add('out'));at(ms+3500,play);
 }
 play();return stop;
}
