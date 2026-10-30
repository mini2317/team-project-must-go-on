// 추천 기준: a point inside a triangle is the share of 목표·마감·필요 (barycentric weights in percent).
const CORNERS={goal:[110,16],deadline:[16,178],need:[204,178]},KEYS=['goal','deadline','need'];
export const WEIGHT_LABELS={goal:['목표','남은 목표 조건 중 이 논의가 채우거나 풀어 주는 비율'],deadline:['마감','목표 날짜가 가까울수록 커져요(4주 이상 남으면 0)'],need:['필요','맵 내용을 보고 Jev가 판단한 필요도와 아직 다루지 않은 정도']};
const point=w=>[0,1].map(i=>KEYS.reduce((n,k)=>n+CORNERS[k][i]*w[k],0)/100);
// Whole percents that add up to 100, keeping the largest remainders.
export function toPercents(raw){
 const total=KEYS.reduce((n,k)=>n+Math.max(0,raw[k]),0)||1,exact=KEYS.map(k=>Math.max(0,raw[k])/total*100),floor=exact.map(Math.floor);let left=100-floor.reduce((a,b)=>a+b,0);
 for(const i of exact.map((v,i)=>i).sort((a,b)=>(exact[b]-floor[b])-(exact[a]-floor[a]))){if(!left)break;floor[i]++;left--;}
 return Object.fromEntries(KEYS.map((k,i)=>[k,floor[i]]));
}
export function weightsAt(x,y){
 const [ax,ay]=CORNERS.goal,[bx,by]=CORNERS.deadline,[cx,cy]=CORNERS.need,d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
 const goal=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/d,deadline=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/d;
 return toPercents({goal,deadline,need:1-goal-deadline});
}
export function weightTriangle(w,{t,editable,open=false}){
 const [px,py]=point(w),corner=(k,anchor,dy)=>`<text x="${CORNERS[k][0]}" y="${CORNERS[k][1]+dy}" text-anchor="${anchor}" data-weight-label="${k}">${t(WEIGHT_LABELS[k][0])} ${w[k]}%</text>`;
 return `<details class="weight-palette"${open?" open":""}><summary>${t('추천 기준')} <span data-weight-summary>${KEYS.map(k=>`${t(WEIGHT_LABELS[k][0])} ${w[k]}%`).join(' · ')}</span></summary><div class="weight-body">
  <svg viewBox="0 -14 220 214" data-weight-triangle ${editable?'data-editable tabindex="0" role="slider"':''} aria-label="${t('추천 기준')}" aria-valuetext="${KEYS.map(k=>`${t(WEIGHT_LABELS[k][0])} ${w[k]}%`).join(', ')}"><polygon points="${KEYS.map(k=>CORNERS[k].join(',')).join(' ')}"/>${corner('goal','middle',-8)}${corner('deadline','start',18)}${corner('need','end',18)}<circle cx="${px}" cy="${py}" r="8" data-weight-point/></svg>
  <dl>${KEYS.map(k=>`<div><dt>${t(WEIGHT_LABELS[k][0])}</dt><dd>${t(WEIGHT_LABELS[k][1])}</dd></div>`).join('')}</dl>
  ${editable?`<button type="button" class="text" data-weight-even>${t('균등하게')}</button>`:`<p>${t('소유자가 정해요.')}</p>`}</div></details>`;
}
export function mountWeightTriangle(root,{weights,change,t}){
 const svg=root.querySelector('[data-weight-triangle][data-editable]');if(!svg)return;let w={...weights},dragging=false;
 const draw=()=>{const [x,y]=point(w);svg.querySelector('[data-weight-point]').setAttribute('cx',x);svg.querySelector('[data-weight-point]').setAttribute('cy',y);for(const k of KEYS)svg.querySelector(`[data-weight-label="${k}"]`).textContent=`${t(WEIGHT_LABELS[k][0])} ${w[k]}%`;root.querySelector('[data-weight-summary]').textContent=KEYS.map(k=>`${t(WEIGHT_LABELS[k][0])} ${w[k]}%`).join(' · ');};
 const at=e=>{const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(svg.getScreenCTM().inverse());w=weightsAt(q.x,q.y);draw();};
 svg.addEventListener('pointerdown',e=>{dragging=true;svg.setPointerCapture(e.pointerId);at(e);});
 svg.addEventListener('pointermove',e=>{if(dragging)at(e);});
 svg.addEventListener('pointerup',()=>{if(!dragging)return;dragging=false;change(w);});
 svg.addEventListener('keydown',e=>{const k={ArrowUp:'goal',ArrowLeft:'deadline',ArrowRight:'need'}[e.key];if(!k)return;e.preventDefault();w=toPercents({...w,[k]:w[k]+5});draw();change(w);});
 root.querySelector('[data-weight-even]')?.addEventListener('click',()=>{w={goal:34,deadline:33,need:33};draw();change(w);});
}
