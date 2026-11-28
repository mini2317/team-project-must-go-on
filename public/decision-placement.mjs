// Move a meeting result underneath a decision. Only the draft relation is saved until final application.
export function mountDecisionPlacement(root,{targets,label,place,start=()=>{},error=()=>{},t=x=>x}){
 const doc=root.ownerDocument;let key=null,hover=null,hint=null,ghost=null,saving=false,dragging=false;
 const rows=()=>[...root.querySelectorAll('[data-placement-target]')];
 const allowed=()=>new Set(key?targets(key):[]);
 const say=text=>{const el=root.querySelector('[data-placement-status]');if(el)el.textContent=t(text);};
 function clearHint(){hint?.remove();hint=null;hover=null;for(const row of rows())row.classList.remove('placement-over');}
 function refresh(){
  const valid=allowed();root.classList.toggle('is-placing',!!key);
  for(const b of root.querySelectorAll('[data-placement-result]')){b.setAttribute('aria-pressed',String(b.dataset.placementResult===key));b.closest('.decision-card')?.classList.toggle('is-dragging-result',!!key&&dragging&&b.dataset.placementResult===key);}
  for(const row of rows()){
   row.classList.toggle('placement-available',!!key&&valid.has(row.dataset.placementTarget));
   // 놓을 수 없는 곳 (2026-11-28, user: "드래그 못 하는 곳은 … 회색같은 걸로"): greyed out while something is being placed.
   row.classList.toggle('placement-blocked',!!key&&!valid.has(row.dataset.placementTarget));
   const pick=row.querySelector('[data-placement-pick]');if(pick){pick.hidden=!key||dragging;pick.disabled=!valid.has(row.dataset.placementTarget);}
  }
 }
 function cancel(){clearHint();ghost?.remove();ghost=null;key=null;dragging=false;refresh();say('');}
 function activate(value,isDrag=false,keepTab=false){clearHint();key=value;dragging=isDrag;start(key,keepTab);refresh();say('항목을 넣을 부모 아래에 놓으세요. Esc로 취소해요.');}
 function show(row){
  if(hover===row)return;clearHint();if(!row)return;hover=row;row.classList.add('placement-over');
  hint=doc.createElement(row.matches('tr')?'tr':'div');hint.className='decision-placement-slot';
  const body=row.matches('tr')?hint.appendChild(doc.createElement('td')):hint;if(row.matches('tr'))body.colSpan=2;
  // Only where it goes, not what (2026-11-28, user: "드롭하려는 곳에 내용까지 보여줄 필요는 없어보이는데"): an indented insertion line.
  body.setAttribute('aria-hidden','true');row.after(hint);
 }
 async function choose(id){
  if(!key||saving)return;if(!allowed().has(id)){clearHint();say('이 항목 아래에는 넣을 수 없어요.');return;}
  const picked=key;saving=true;say('배치를 저장하고 있어요.');
  try{await place(picked,id);cancel();say('하위 항목으로 옮겼어요. 최종 반영 전까지 맵은 바뀌지 않아요.');}
  catch(e){cancel();error(e);}finally{saving=false;}
 }
 function dragstart(e){
  const handle=e.target.closest('[data-placement-drag]');if(!handle||handle.disabled||saving)return;
  const value=handle.dataset.placementResult;if(!targets(value).length){e.preventDefault();return;}
  // Set the native drag payload before a preview-tab change can redraw the source.
  ghost?.remove();ghost=doc.createElement('div');ghost.className='decision-drag-preview';ghost.textContent=label(value);doc.body.append(ghost);
  e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',label(value));e.dataTransfer.setDragImage(ghost,14,14);e.stopPropagation();activate(value,true,!!handle.closest('.collaboration-preview'));
 }
 function dragover(e){
  if(!key||!dragging||saving)return;const row=e.target.closest('[data-placement-target]');
  if(e.target.closest('.decision-placement-slot')){e.preventDefault();return;}
  const valid=row&&allowed().has(row.dataset.placementTarget);e.preventDefault();e.dataTransfer.dropEffect=valid?'move':'none';show(valid?row:null);
 }
 function drop(e){
  if(!key||!dragging)return;e.preventDefault();e.stopPropagation();const row=e.target.closest('[data-placement-target]')||(e.target.closest('.decision-placement-slot')?hover:null);
  if(row&&allowed().has(row.dataset.placementTarget))void choose(row.dataset.placementTarget);else cancel();
 }
 function click(e){
  const b=e.target.closest('[data-placement-result]');if(b){e.preventDefault();e.stopPropagation();if(b.disabled||saving)return;key===b.dataset.placementResult?cancel():activate(b.dataset.placementResult,false,!!b.closest('.collaboration-preview'));return;}
  const pick=e.target.closest('[data-placement-pick]');if(key&&pick&&!pick.disabled){e.preventDefault();e.stopPropagation();void choose(pick.dataset.placementPick);}
 }
 function keydown(e){if(key&&!saving&&e.key==='Escape'){e.preventDefault();cancel();}}
 function outside(e){if(key&&!saving&&!root.contains(e.target))cancel();}
 const end=()=>{if(dragging&&!saving)cancel();},handlers={dragstart,dragover,drop,click};
 for(const [name,fn] of Object.entries(handlers))root.addEventListener(name,fn,true);
 doc.addEventListener('dragend',end);doc.addEventListener('keydown',keydown,true);doc.addEventListener('pointerdown',outside,true);
 return {refresh,cancel,active:()=>!!key,saving:()=>saving,dispose(){cancel();for(const [name,fn] of Object.entries(handlers))root.removeEventListener(name,fn,true);doc.removeEventListener('dragend',end);doc.removeEventListener('keydown',keydown,true);doc.removeEventListener('pointerdown',outside,true);}};
}
