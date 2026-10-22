// Reordering stays inside one list, so evidence never moves to a different answer by accident.
export function moveItem(items,from,to){
  if(!Array.isArray(items)||!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=items.length||to>=items.length||from===to)return false;
  items.splice(to,0,items.splice(from,1)[0]);return true;
}
export const orderGrip=({t,icon})=>`<button type="button" class="order-grip" data-order-handle aria-label="${t('순서 바꾸기')}" title="${t('드래그해서 순서 바꾸기')}">${icon('grip')}</button>`;
export function mountReordering(root,move){
  let drag=null;
  const rows=list=>[...list.querySelectorAll('[data-order-item]')].filter(row=>row.closest('[data-order-list]')===list);
  const clear=()=>{if(!drag)return null;const state=drag;drag=null;state.handle.classList.remove('is-dragging');state.list.querySelectorAll('.order-target').forEach(row=>row.classList.remove('order-target'));return state;};
  root.addEventListener('pointerdown',e=>{
    const handle=e.target.closest?.('[data-order-handle]');if(!handle||e.button!==0||handle.disabled)return;
    const list=handle.closest('[data-order-list]'),row=handle.closest('[data-order-item]');if(!list||!row)return;
    e.preventDefault();e.stopPropagation();drag={handle,list,row,target:row,pointer:e.pointerId};handle.setPointerCapture?.(e.pointerId);handle.classList.add('is-dragging');
  });
  root.addEventListener('pointermove',e=>{
    if(!drag)return;if(e.buttons===0){clear();return;}e.preventDefault();e.stopPropagation();
    const target=rows(drag.list).reduce((best,row)=>{const box=row.getBoundingClientRect(),distance=Math.abs(e.clientY-box.top-box.height/2);return !best||distance<best.distance?{row,distance}:best;},null)?.row;
    if(target&&target!==drag.target){drag.target.classList.remove('order-target');drag.target=target;target.classList.add('order-target');}
  });
  root.addEventListener('pointerup',e=>{const state=clear();if(!state)return;e.preventDefault();e.stopPropagation();if(state.handle.hasPointerCapture?.(state.pointer))state.handle.releasePointerCapture(state.pointer);if(state.target!==state.row)void move(state.list.dataset.orderList,+state.row.dataset.orderItem,+state.target.dataset.orderItem);});
  root.addEventListener('pointercancel',clear);root.addEventListener('lostpointercapture',clear);
  root.addEventListener('keydown',async e=>{const handle=e.target.closest?.('[data-order-handle]');if(!handle||!['ArrowUp','ArrowDown'].includes(e.key))return;const list=handle.closest('[data-order-list]'),row=handle.closest('[data-order-item]'),items=rows(list),at=items.indexOf(row),next=items[at+(e.key==='ArrowUp'?-1:1)];e.preventDefault();e.stopPropagation();if(next){await move(list.dataset.orderList,+row.dataset.orderItem,+next.dataset.orderItem);const fresh=[...root.querySelectorAll?.('[data-order-list]')||[]].find(el=>el.dataset.orderList===list.dataset.orderList);if(fresh)rows(fresh).find(el=>el.dataset.orderItem===next.dataset.orderItem)?.querySelector('[data-order-handle]')?.focus();}});
  root.addEventListener('click',e=>{if(e.target.closest?.('[data-order-handle]')){e.preventDefault();e.stopPropagation();}});
}
