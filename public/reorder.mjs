// Reordering stays inside one list, so evidence never moves to a different answer by accident.
export function moveItem(items,from,to){
  if(!Array.isArray(items)||!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=items.length||to>=items.length||from===to)return false;
  items.splice(to,0,items.splice(from,1)[0]);return true;
}
export const orderGrip=({t,icon})=>`<button type="button" class="order-grip" data-order-handle aria-label="${t('순서 바꾸기')}" title="${t('드래그해서 순서 바꾸기')}">${icon('grip')}</button>`;
// Dragging lifts the row under the pointer; the rows it passes slide aside to open its new place, so the move feels direct.
export function mountReordering(root,move){
  let drag=null;
  const rows=list=>[...list.querySelectorAll('[data-order-item]')].filter(row=>row.closest('[data-order-list]')===list);
  const reset=state=>{for(const row of state.items){row.style.transform='';row.style.transition='';row.classList.remove('is-lifted','order-target');}};
  const clear=()=>{if(!drag)return null;const state=drag;drag=null;state.handle.classList.remove('is-dragging');return state;};
  root.addEventListener('pointerdown',e=>{
    const handle=e.target.closest?.('[data-order-handle]');if(!handle||e.button!==0||handle.disabled)return;
    const list=handle.closest('[data-order-list]'),row=handle.closest('[data-order-item]');if(!list||!row)return;
    e.preventDefault();e.stopPropagation();
    const items=rows(list),boxes=items.map(item=>item.getBoundingClientRect?.()||{top:0,height:0,bottom:0}),from=items.indexOf(row),gap=items.length>1?Math.max(0,(boxes[1].top-boxes[0].bottom)||0):0;
    drag={handle,list,row,items,boxes,from,to:from,gap,startY:e.clientY,pointer:e.pointerId};handle.setPointerCapture?.(e.pointerId);handle.classList.add('is-dragging');row.classList.add('is-lifted');
    for(const item of items)if(item!==row)item.style.transition='transform .18s cubic-bezier(.2,.7,.2,1)';
  });
  root.addEventListener('pointermove',e=>{
    if(!drag)return;if(e.buttons===0){const state=clear();if(state)reset(state);return;}e.preventDefault();e.stopPropagation();
    const {row,items,boxes,from,gap}=drag,dy=e.clientY-drag.startY,center=boxes[from].top+boxes[from].height/2+dy,shift=boxes[from].height+gap;
    row.style.transform=`translateY(${dy}px)`;
    let to=from;for(let i=0;i<items.length;i++){const mid=boxes[i].top+boxes[i].height/2;if(i<from&&center<mid){to=i;break;}if(i>from&&center>mid)to=i;}
    drag.to=to;
    items.forEach((item,i)=>{if(item===row)return;item.style.transform=from<to&&i>from&&i<=to?`translateY(${-shift}px)`:from>to&&i<from&&i>=to?`translateY(${shift}px)`:'';});
  });
  root.addEventListener('pointerup',e=>{
    const state=clear();if(!state)return;e.preventDefault();e.stopPropagation();if(state.handle.hasPointerCapture?.(state.pointer))state.handle.releasePointerCapture(state.pointer);
    if(state.to===state.from){reset(state);return;}
    // The row settles where it was dropped before the list is redrawn in the new order.
    const offset=state.items.slice(Math.min(state.from,state.to),Math.max(state.from,state.to)+1).filter(item=>item!==state.row).reduce((sum,item,i,all)=>sum+state.boxes[state.items.indexOf(item)].height+state.gap,0)*(state.to>state.from?1:-1);
    state.row.style.transition='transform .15s ease-out';state.row.style.transform=`translateY(${offset}px)`;
    setTimeout(()=>{void move(state.list.dataset.orderList,+state.row.dataset.orderItem,+state.items[state.to].dataset.orderItem);},150);
  });
  root.addEventListener('pointercancel',()=>{const state=clear();if(state)reset(state);});root.addEventListener('lostpointercapture',()=>{if(drag&&!drag.handle.hasPointerCapture?.(drag.pointer)){const state=clear();if(state)reset(state);}});
  root.addEventListener('keydown',async e=>{const handle=e.target.closest?.('[data-order-handle]');if(!handle||!['ArrowUp','ArrowDown'].includes(e.key))return;const list=handle.closest('[data-order-list]'),row=handle.closest('[data-order-item]'),items=rows(list),at=items.indexOf(row),next=items[at+(e.key==='ArrowUp'?-1:1)];e.preventDefault();e.stopPropagation();if(next){await move(list.dataset.orderList,+row.dataset.orderItem,+next.dataset.orderItem);const fresh=[...root.querySelectorAll?.('[data-order-list]')||[]].find(el=>el.dataset.orderList===list.dataset.orderList);if(fresh)rows(fresh).find(el=>el.dataset.orderItem===next.dataset.orderItem)?.querySelector('[data-order-handle]')?.focus();}});
  root.addEventListener('click',e=>{if(e.target.closest?.('[data-order-handle]')){e.preventDefault();e.stopPropagation();}});
}
