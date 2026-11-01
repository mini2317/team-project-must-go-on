// 추천 기준: a point inside a triangle is the share of 목표·마감·필요 (barycentric weights in percent).
const CORNERS={goal:[110,16],deadline:[16,178],need:[204,178]},KEYS=['goal','deadline','need'];
export const WEIGHT_LABELS={goal:['목표','못 채운 목표 조건을 채우는 논의'],deadline:['마감','목표 날짜가 4주 안으로 가까운 논의'],need:['필요','시스템이 지금 필요하다고 본 논의']};
// Each criterion keeps one icon and color everywhere it appears (corner, legend, summary bar).
const LOOK={goal:{icon:'problem',color:'#3d63c9'},deadline:{icon:'calendar',color:'#c76a12'},need:{icon:'spark',color:'#7a4fc4'}};
const point=w=>[0,1].map(i=>KEYS.reduce((n,k)=>n+CORNERS[k][i]*w[k],0)/100);
// The point splits the triangle in three; the part facing a corner has that criterion's share of the area, so it takes its color.
const regionPoints=(k,[x,y])=>[[x,y],...KEYS.filter(o=>o!==k).map(o=>CORNERS[o])].map(p=>p.join(',')).join(' ');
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
export function weightTriangle(w,{t,editable,open=false,icon=()=>''}){
 const [px,py]=point(w),values=KEYS.map(k=>`${t(WEIGHT_LABELS[k][0])} ${w[k]}%`).join(', ');
 const corner=(k,anchor,dx,dy)=>`<circle cx="${CORNERS[k][0]}" cy="${CORNERS[k][1]}" r="4" fill="${LOOK[k].color}"/><text x="${CORNERS[k][0]+dx}" y="${CORNERS[k][1]+dy}" text-anchor="${anchor}" fill="${LOOK[k].color}">${t(WEIGHT_LABELS[k][0])}</text>`;
 const shape=KEYS.map(k=>CORNERS[k].join(',')).join(' ');
 return `<details class="weight-palette"${open?" open":""}><summary aria-label="${t('추천 기준')}: ${values}">${icon('settings')}<span>${t('추천 기준')}</span><span class="weight-bar" data-weight-bar aria-hidden="true">${KEYS.map(k=>`<i style="flex:${w[k]};background:${LOOK[k].color}"></i>`).join('')}</span></summary><div class="weight-body">
  <header><strong>${t('추천 기준')}</strong><p>${t(editable?'점을 끌어 비중을 정해요.':'소유자가 정한 비중이에요.')}</p></header>
  <svg viewBox="-6 -22 232 222" data-weight-triangle ${editable?'data-editable tabindex="0" role="slider"':''} aria-label="${t('추천 기준')}" aria-valuetext="${values}"><polygon points="${shape}" class="weight-edge"/>${KEYS.map(k=>`<polygon points="${regionPoints(k,[px,py])}" class="weight-region" data-weight-region="${k}" fill="${LOOK[k].color}"/>`).join('')}${KEYS.map(k=>`<line x1="${px}" y1="${py}" x2="${CORNERS[k][0]}" y2="${CORNERS[k][1]}" class="weight-guide" data-weight-guide/>`).join('')}${corner('goal','middle',0,-10)}${corner('deadline','start',-4,20)}${corner('need','end',4,20)}<circle cx="${px}" cy="${py}" r="9" data-weight-point/></svg>
  <ul class="weight-legend">${KEYS.map(k=>`<li style="--weight:${LOOK[k].color}"><span class="weight-icon">${icon(LOOK[k].icon)}</span><div><strong>${t(WEIGHT_LABELS[k][0])}</strong><p>${t(WEIGHT_LABELS[k][1])}</p></div><b data-weight-value="${k}">${w[k]}%</b></li>`).join('')}</ul>
  ${editable?`<footer><button type="button" class="text" data-weight-even>${t('균등하게')}</button></footer>`:''}</div></details>`;
}
// One listener for every palette: a press outside an open palette, or Escape, closes it.
let closing=false;
function closeOnOutside(doc){
 if(closing||!doc)return;closing=true;
 doc.addEventListener('pointerdown',e=>{for(const d of doc.querySelectorAll('.weight-palette[open]'))if(!d.contains(e.target))d.open=false;});
 doc.addEventListener('keydown',e=>{if(e.key!=='Escape')return;for(const d of doc.querySelectorAll('.weight-palette[open]')){d.open=false;d.querySelector('summary')?.focus();}});
}
export function mountWeightTriangle(root,{weights,change,t}){
 closeOnOutside(root.ownerDocument);const svg=root.querySelector('[data-weight-triangle][data-editable]');if(!svg)return;let w={...weights},dragging=false;
 const draw=()=>{const [x,y]=point(w);svg.querySelector('[data-weight-point]').setAttribute('cx',x);svg.querySelector('[data-weight-point]').setAttribute('cy',y);for(const k of KEYS)svg.querySelector(`[data-weight-region="${k}"]`)?.setAttribute('points',regionPoints(k,[x,y]));for(const line of svg.querySelectorAll('[data-weight-guide]')){line.setAttribute('x1',x);line.setAttribute('y1',y);}for(const k of KEYS){const v=root.querySelector(`[data-weight-value="${k}"]`);if(v)v.textContent=`${w[k]}%`;}[...(root.querySelector('[data-weight-bar]')?.children||[])].forEach((bar,i)=>{bar.style.flex=w[KEYS[i]];});};
 const at=e=>{const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(svg.getScreenCTM().inverse());w=weightsAt(q.x,q.y);draw();};
 svg.addEventListener('pointerdown',e=>{dragging=true;svg.setPointerCapture(e.pointerId);at(e);});
 svg.addEventListener('pointermove',e=>{if(dragging)at(e);});
 svg.addEventListener('pointerup',()=>{if(!dragging)return;dragging=false;change(w);});
 svg.addEventListener('keydown',e=>{const k={ArrowUp:'goal',ArrowLeft:'deadline',ArrowRight:'need'}[e.key];if(!k)return;e.preventDefault();w=toPercents({...w,[k]:w[k]+5});draw();change(w);});
 root.querySelector('[data-weight-even]')?.addEventListener('click',()=>{w={goal:34,deadline:33,need:33};draw();change(w);});
}
