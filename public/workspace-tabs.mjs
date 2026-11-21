// The panels may re-render, so animate the selection from the previous tab's position.
export function workspaceTabs(items,selected,{label,esc,icon,attribute,panel}){
  const index=items.findIndex(item=>item.id===selected);
  return `<div class="workspace-tabs" role="tablist" aria-label="${esc(label)}" data-workspace-tabs style="--tab-count:${items.length};--tab-index:${Math.max(0,index)}"><span class="workspace-tab-pill" aria-hidden="true"></span>${items.map(({id,title,symbol,count})=>`<button type="button" id="${panel}-${id}" role="tab" aria-controls="${panel}" aria-selected="${id===selected}" tabindex="${id===selected?0:-1}" ${attribute}="${esc(id)}">${icon(symbol)}<span>${esc(title)}</span>${count?`<small>${count}</small>`:''}</button>`).join('')}</div>`;
}
export function activateWorkspaceTab(track,before){
  if(!track)return;
  const buttons=[...track.querySelectorAll('[role="tab"]')],index=buttons.findIndex(b=>b.getAttribute('aria-selected')==='true');
  if(before!==index&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
    track.querySelector('.workspace-tab-pill')?.animate?.([{transform:`translateX(${before*100}%)`},{transform:`translateX(${index*100}%)`}],{duration:180,easing:'ease-out'});
  buttons[index]?.focus({preventScroll:true});
}
export function tabKey(event){
  const tab=event.target.closest?.('[role="tab"]'),track=tab?.closest('[data-workspace-tabs]');
  if(!track?.querySelectorAll)return;
  const list=[...track.querySelectorAll('[role="tab"]')],index=list.indexOf(tab),last=list.length-1;
  const next={ArrowLeft:index===0?last:index-1,ArrowRight:index===last?0:index+1,Home:0,End:last}[event.key];
  if(next===undefined)return;
  event.preventDefault();
  list[next]?.click();
}
