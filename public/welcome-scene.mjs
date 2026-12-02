// First screen scene (2026-12-02): a meeting file comes in, decisions are adopted, every AI reads them, one AI asks
// when its task differs, the team answers, then it starts over. Steps are CSS classes s1..s10 added on a timeline.
const STEPS=[[600,'회의록을 올리면'],[900,'결정 후보를 찾고'],[450],[450],[450],[900,'팀이 확인해 채택해요'],[1500,'팀원 각자의 AI가 같은 결정을 읽고'],[2200,'결정과 다른 작업이면 먼저 물어봐요'],[1400],[900,'팀이 정한 대로 작업해요']];
export const WELCOME_CAPTIONS=STEPS.map(([,text])=>text).filter(Boolean);
export function playWelcomeScene(stage,{t=x=>x,still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches}={}){
 const caption=stage.querySelector('[data-scene-caption]'),timers=[];
 const at=(ms,fn)=>timers.push(setTimeout(()=>{if(stage.isConnected)fn();else stop();},ms));
 function stop(){timers.forEach(clearTimeout);timers.length=0;}
 function play(){
  stop();stage.className='welcome-stage';if(caption)caption.textContent='';
  if(still){STEPS.forEach((_,i)=>stage.classList.add('s'+(i+1)));return;}
  let ms=300;
  STEPS.forEach(([wait,text],i)=>{ms+=wait;at(ms,()=>{stage.classList.add('s'+(i+1));if(text&&caption)caption.textContent=t(text);});});
  at(ms+3000,()=>stage.classList.add('out'));
  at(ms+3500,play);
 }
 play();return stop;
}
