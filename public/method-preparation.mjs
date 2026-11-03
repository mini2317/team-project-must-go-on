import {KINEXIN,HISTRON,formItems,formPreparationItems,agendaItems,agendaModes,PREPARATION_MODES} from '../functions/project-types.mjs';
import {MINDMAP_ROLES,MINDMAP_LIMITS} from '../functions/mindmap-method.mjs';
import {mountPreparationForm,formSubmission,formDraft} from './preparation-form.mjs';

// 준비 방법 (D219, D221, D222): the owner sets, before the meeting, whether the 문제정의 is answered like a survey or written as
// a free mind map. The mind map is one map the whole team writes at once (saved like 해결법 구체화, merged branch by branch,
// teammates' cursors shown by the live layer). A second after typing stops the system (Jev) reads each changed branch and
// tags the element it states (문제, 기대효과 …); an element no branch states can be marked present by its icon. The AI
// (Gemini) writes a node text only for elements found. The result fills the same form fields, so meetings and the map stay.
export const methodsFor=discussion=>Object.entries(KINEXIN.methods||{}).filter(([,m])=>m.for?.includes(discussion)).map(([id,m])=>({id,...m}));
const uid=()=>'m'+Math.random().toString(36).slice(2,10);
const filled=nodes=>nodes.filter(n=>n.text.trim());
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const methodPayload=d=>{const ids=new Set(d.method.nodes.map(n=>n.id)),tags=Object.fromEntries(Object.entries(d.method.tags||{}).filter(([id])=>ids.has(id)));
  return {kind:'mindmap',...(d.method.center?.trim()?{center:d.method.center}:{}),nodes:d.method.nodes.map(({id,parent,text})=>({id,parent,text})),...(Object.keys(d.method.marks||{}).length?{marks:{...d.method.marks}}:{}),...(Object.keys(tags).length?{tags}:{})};};

// Three-way merge of two edits of the same map from a common base: what one side changed wins over the side that did not;
// a branch deleted on one side stays deleted unless the other side edited it; new branches from both sides are kept.
export function mergeMindmap(base,mine,theirs){
  const pick=(b,m,t)=>same(m,b)?t:m,byId=list=>new Map((list||[]).map(n=>[n.id,n]));
  const B=byId(base.nodes),M=byId(mine.nodes),T=byId(theirs.nodes),order=[...M.keys(),...[...T.keys()].filter(id=>!M.has(id))],nodes=[];
  for(const id of order){
    const b=B.get(id),m=M.get(id),t=T.get(id);
    if(b&&!m&&(!t||same(t,b)))continue;if(b&&!t&&(!m||same(m,b)))continue;
    const value=m&&t?{id,parent:pick(b?.parent,m.parent,t.parent),text:pick(b?.text,m.text,t.text)}:{...(m||t)};nodes.push(value);
  }
  const ids=new Set(nodes.map(n=>n.id));for(const n of nodes)if(n.parent&&!ids.has(n.parent))n.parent=null;
  const keyed=(b={},m={},t={})=>Object.fromEntries([...new Set([...Object.keys(m),...Object.keys(t),...Object.keys(b)])].map(k=>[k,pick(b[k],m[k],t[k])]).filter(([k,v])=>v!==undefined&&(k in m||k in t)));
  return {kind:'mindmap',center:pick(base.center||'',mine.center||'',theirs.center||''),nodes,marks:keyed(base.marks,mine.marks,theirs.marks),tags:Object.fromEntries(Object.entries(keyed(base.tags,mine.tags,theirs.tags)).filter(([id])=>ids.has(id)))};
}

export function mountMethodPreparation(root,d,options){
  const {t,icon,esc,detect,extract,requirements,agenda,shared}=options,question=agenda?.question?t(agenda.question,agenda.questionValues||{}):options.question||'';
  d.methodChoice='mindmap';d.method??={kind:'mindmap',nodes:[{id:uid(),parent:null,text:''}]};d.method.marks??={};d.method.tags??={};if(!d.method.nodes.length)d.method.nodes.push({id:uid(),parent:null,text:''});
  d.sources??={};d.edited??={};
  let inner=null,timer=null,saveTimer=null,detecting=false,again=false,extracting=false,error='',missingShown=false,disposed=false,composing=false,deferred=null,writing=null;
  const items=(agenda?agendaItems(agenda):formItems(d.topology)).filter(i=>MINDMAP_ROLES.includes(i.id)),modes=agenda?agendaModes(agenda):formPreparationItems(requirements,d.topology),roles=items.filter(i=>modes[i.id]!=='later').map(i=>i.id);
  const save=input=>{input.preparation.method=methodPayload(d);return options.save(input);};
  const remember=draft=>{options.remember?.(draft);if(!disposed&&!shared&&inner?.readyView&&draft.stage==='write'&&!draft.busy)setTimeout(render);};
  const tags=()=>d.method.tags,mark=role=>d.method.marks[role];
  const found=role=>Object.entries(tags()).filter(([id,g])=>g.r===role&&d.method.nodes.some(n=>n.id===id&&n.text.trim()===g.h));
  const present=role=>mark(role)==='manual'||mark(role)!=='none'&&found(role).length>0;
  const pending=()=>filled(d.method.nodes).filter(n=>tags()[n.id]?.h!==n.text.trim());
  const state=role=>mark(role)==='manual'?'manual':mark(role)==='none'?'none':found(role).length?'system':detecting?'checking':'none';
  const children=parent=>d.method.nodes.filter(n=>n.parent===parent);
  // A mind map: the center in the middle, first branches alternating right and left, each branch with its own color.
  const PALETTE=['#e8590c','#1971c2','#2f9e44','#9c36b5','#c2255c','#0c8599','#5f3dc4','#b08900'];
  const topOf=n=>{let x=n;while(x.parent)x=d.method.nodes.find(m=>m.id===x.parent)||{parent:null};return x;};
  const colorOf=n=>PALETTE[children(null).indexOf(topOf(n))%PALETTE.length]||PALETTE[0];
  // The element the system read in a branch is named on it, in that element's color.
  const tagOf=n=>{const g=tags()[n.id];if(!g?.r||g.h!==n.text.trim())return '';const node=HISTRON.nodes[g.r];return `<span class="mindmap-tag" style="--tag-ink:${node.colors.ink};--tag-bg:${node.colors.head}" title="${t('시스템이 이 가지에서 찾은 요소')}">${icon(node.icon)}${t(node.label)}</span>`;};
  const branch=n=>`<div class="mindmap-node" data-mm-id="${esc(n.id)}" style="--branch:${colorOf(n)}">${tagOf(n)}<textarea data-mm-text rows="1" maxlength="${MINDMAP_LIMITS.text}" placeholder="${t('생각을 적어 주세요')}" aria-label="${t('가지')}">${esc(n.text)}</textarea><span class="mindmap-tools"><button type="button" class="icon-button" data-mm-child title="${t('아래 가지 추가 (Tab)')}" aria-label="${t('아래 가지 추가')}">${icon('plus')}</button><button type="button" class="icon-button" data-mm-remove title="${t('가지 지우기')}" aria-label="${t('가지 지우기')}">${icon('close')}</button></span></div>`;
  const statusTitle={system:'시스템이 가지에서 찾았어요. 누르면 없다고 표시해요.',manual:'직접 있다고 표시했어요. 누르면 취소해요.',none:'아직 찾지 못했어요. 있다면 눌러서 표시해요.',checking:'확인하는 중이에요.'};
  // Each card asks the same question as the survey, so either method asks for the same nodes.
  const card=role=>{const node=HISTRON.nodes[role],item=items.find(i=>i.id===role),s=state(role),on=present(role),mode=PREPARATION_MODES.find(m=>m.id===modes[role]),text=d.fields[role]||'',busy=on&&extracting&&!text.trim(),from=found(role).length;
    return `<article class="element-card${on?' is-present':''}" style="--head:${node.colors.head};--ink:${node.colors.ink};--line:${node.colors.line}"><header><i>${icon(node.icon)}</i><strong>${t(node.label)}</strong><small>${t(mode.label)}</small><button type="button" class="element-status is-${s}" data-mm-mark="${role}" aria-pressed="${on}" title="${t(statusTitle[s])}" aria-label="${t(statusTitle[s])}">${s==='checking'?'<span class="spinner" aria-hidden="true"></span>':on?icon('check'):'<span class="element-ring" aria-hidden="true"></span>'}</button></header>${item?.question?`<p class="element-question">${esc(t(item.question))}</p>`:''}${on?busy?`<p class="element-busy"><span class="spinner" aria-hidden="true"></span>${t('노드 글로 정리하는 중이에요.')}</p>`:`<textarea data-mm-node="${role}" rows="1" maxlength="4000" placeholder="${t('노드 글을 직접 적을 수도 있어요.')}" aria-label="${t('{label} 노드 글',{label:t(node.label)})}">${esc(text)}</textarea>${from?`<small class="element-source">${t('가지 {n}개에서 찾았어요',{n:from})}</small>`:''}`:`<p class="element-empty">${t('마인드맵에 이 내용이 생기면 노드가 돼요.')}</p>`}${missingShown&&modes[role]==='required'&&!(on&&text.trim())?`<p class="first-info">${icon('info')}<span>${t('필수 요소예요.')}</span></p>`:''}</article>`;};
  const nodesKey=()=>JSON.stringify([d.method.center?.trim()||'',...filled(d.method.nodes).map(n=>[n.id,n.parent,n.text.trim()])]);
  const stale=()=>d.extractedHash&&d.extractedHash!==nodesKey()&&roles.some(r=>present(r)&&d.fields[r]?.trim()&&!d.edited[r]);
  const missing=()=>roles.filter(r=>modes[r]==='required'&&!(present(r)&&d.fields[r]?.trim()));
  const footer=()=>shared?`<p class="element-ready${missing().length?'':' is-ready'}">${icon(missing().length?'info':'check')}<span>${t(missing().length?'필수 요소가 모두 노드가 되면 팀 준비가 끝난 것으로 표시돼요.':'필수 요소가 모두 있어요. 회의를 시작할 수 있어요.')}</span></p>`:options.footer===false?'':`<footer><button type="button" class="primary" data-mm-finish ${d.busy?'disabled':''}>${t('준비 마치기')} ${icon('check')}</button></footer>`;
  function panel(){return `<header><h3>${t('맵에 들어갈 노드')}</h3>${stale()?`<button type="button" class="text" data-mm-refresh ${extracting?'disabled':''}>${icon('refresh')} ${t('다시 정리')}</button>`:''}</header><p class="element-intro">${t('어떤 방법으로 준비해도 이 노드들이 아이디어 맵으로 가요.')}</p>${roles.map(card).join('')}${error?`<p class="form-error" role="alert">${esc(error)}</p>`:''}${footer()}`;}
  // Re-rendering keeps the caret: a teammate's change arrives while I type in another branch.
  function focusState(){const a=root.ownerDocument?.activeElement;if(!a||!root.contains(a))return null;return {node:a.closest?.('[data-mm-id]')?.dataset.mmId,center:a.dataset?.mmCenter!==undefined,field:a.dataset?.mmNode,from:a.selectionStart,to:a.selectionEnd};}
  function restore(f){if(!f)return;const el=f.center?root.querySelector('[data-mm-center]'):f.node?root.querySelector(`[data-mm-id="${CSS.escape(f.node)}"] textarea`):f.field?root.querySelector(`[data-mm-node="${f.field}"]`):null;if(!el)return;el.focus({preventScroll:true});el.setSelectionRange?.(Math.min(f.from,el.value.length),Math.min(f.to,el.value.length));}
  function render(center=true){
    if(disposed)return;const f=focusState();inner?.dispose?.();inner=null;
    root.innerHTML=`<section class="method-preparation">${shared?`<div class="shared-heading">${icon('team')}<span>${t('팀이 함께 마인드맵을 써요')}</span></div>`:''}<div data-method-body></div></section>`;
    const body=root.querySelector('[data-method-body]');
    if(!shared&&d.stage==='ready'){inner=mountPreparationForm(body,d,{...options,save,remember});if(inner)inner.readyView=true;return;}
    body.innerHTML=`<div class="mindmap-layout"><section class="mindmap-canvas" aria-label="${t('마인드맵')}" data-mm-canvas><div class="mindmap-sizer" data-mm-sizer><div class="mindmap-stage" data-mm-stage><svg class="mindmap-lines" data-mm-lines aria-hidden="true"></svg><div class="mindmap-root" data-mm-root><textarea data-mm-center rows="1" maxlength="500" placeholder="${t('가운데 주제를 자유롭게 적어 주세요')}" aria-label="${t('가운데 주제')}">${esc(d.method.center||'')}</textarea><button type="button" class="icon-button" data-mm-top title="${t('가지 추가')}" aria-label="${t('가지 추가')}">${icon('plus')}</button></div>${d.method.nodes.map(branch).join('')}</div></div></section><p class="mindmap-keys">${t('Enter 옆 가지, Tab 아래 가지, Shift+Tab 위로')}</p><aside class="mindmap-elements" data-mm-panel>${panel()}</aside></div>`;
    for(const area of root.querySelectorAll('textarea'))fit(area);
    layout(center&&!f);restore(f);
  }
  // Positions follow the measured size of every branch: each subtree takes the height of its branches, stacked outward.
  function layout(center=false){
    const stage=root.querySelector('[data-mm-stage]');if(!stage)return;
    const el=id=>stage.querySelector(`[data-mm-id="${CSS.escape(id)}"]`),rootEl=stage.querySelector('[data-mm-root]'),W=190,GX=44,GY=12,height=new Map(),span=new Map(),pos=new Map();
    const measure=id=>{const kids=children(id),own=el(id).offsetHeight;height.set(id,own);const k=kids.reduce((a,c)=>a+measure(c.id),0)+GY*Math.max(0,kids.length-1);const v=Math.max(own,k);span.set(id,v);return v;};
    // Measure with room to spare: an absolutely placed box in a zero-width stage would wrap to one letter per line.
    stage.style.width='4000px';
    const tops=children(null);tops.forEach(n=>measure(n.id));
    const rw=rootEl.offsetWidth,rh=rootEl.offsetHeight;
    const place=(n,depth,y,side)=>{const sp=span.get(n.id),h=height.get(n.id),x=side==='right'?rw/2+GX+(depth-1)*(W+GX):-rw/2-GX-(depth-1)*(W+GX)-W;pos.set(n.id,{x,y:y+(sp-h)/2,side});
      const kids=children(n.id),k=kids.reduce((a,c)=>a+span.get(c.id),0)+GY*Math.max(0,kids.length-1);let cy=y+(sp-k)/2;for(const c of kids){place(c,depth+1,cy,side);cy+=span.get(c.id)+GY;}};
    for(const side of ['right','left']){const list=tops.filter((_,i)=>i%2===(side==='right'?0:1)),sum=list.reduce((a,n)=>a+span.get(n.id),0)+GY*Math.max(0,list.length-1);let y=-sum/2;for(const n of list){place(n,1,y,side);y+=span.get(n.id)+GY;}}
    let minX=-rw/2,maxX=rw/2,minY=-rh/2,maxY=rh/2;for(const [id,p] of pos){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x+W);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y+height.get(id));}
    // A wide map shrinks to fit the canvas (down to 60%), and a small one sits in its middle.
    const canvas=root.querySelector('[data-mm-canvas]'),cw=canvas?.clientWidth||0,ch=canvas?.clientHeight||0,pad=28,content=maxX-minX+2*pad,scale=Math.max(.6,Math.min(1,cw?cw/content:1));
    const width=Math.max(content,cw/scale),tall=Math.max(maxY-minY+2*pad,ch/scale),ox=(width-(maxX-minX))/2-minX,oy=(tall-(maxY-minY))/2-minY;
    stage.style.width=width+'px';stage.style.height=tall+'px';stage.style.transform=scale<1?`scale(${scale})`:'';
    const sizer=root.querySelector('[data-mm-sizer]');sizer.style.width=width*scale+'px';sizer.style.height=tall*scale+'px';rootEl.style.left=(ox-rw/2)+'px';rootEl.style.top=(oy-rh/2)+'px';
    for(const [id,p] of pos){const e=el(id);e.style.left=(p.x+ox)+'px';e.style.top=(p.y+oy)+'px';}
    const anchor=(id,side,out)=>{if(id===null)return {x:ox+(side==='right'?rw/2:-rw/2),y:oy};const p=pos.get(id),right=(side==='right')===out;return {x:ox+p.x+(right?W:0),y:oy+p.y+height.get(id)/2};};
    const lines=root.querySelector('[data-mm-lines]');lines.setAttribute('width',width);lines.setAttribute('height',tall);
    lines.innerHTML=d.method.nodes.filter(n=>pos.has(n.id)).map(n=>{const side=pos.get(n.id).side,a=anchor(n.parent,side,true),b=anchor(n.id,side,false),mx=(a.x+b.x)/2;return `<path d="M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}" stroke="${colorOf(n)}" stroke-width="${n.parent?2:3}" fill="none" stroke-linecap="round"/>`;}).join('');
    if(center&&canvas){canvas.scrollLeft=ox*scale-cw/2;canvas.scrollTop=oy*scale-ch/2;}
  }
  const paintPanel=()=>{const el=root.querySelector('[data-mm-panel]');if(!el)return;const f=focusState();el.innerHTML=panel();for(const area of el.querySelectorAll('textarea'))fit(area);if(f?.field)restore(f);};
  const paintTags=()=>{for(const n of d.method.nodes){const host=root.querySelector(`[data-mm-id="${CSS.escape(n.id)}"]`);if(!host)continue;host.querySelector('.mindmap-tag')?.remove();const tag=tagOf(n);if(tag)host.insertAdjacentHTML('afterbegin',tag);}layout();paintPanel();};
  const fit=area=>{area.style.height='auto';area.style.height=area.scrollHeight+'px';};
  const changed=()=>{options.remember?.(d);clearTimeout(timer);timer=setTimeout(check,1000);if(shared)saveSoon();};
  // The changed branches go to the system ten at a time; typing meanwhile asks again with the latest text.
  async function check(){
    if(disposed||(!shared&&d.stage==='ready'))return;
    if(detecting){again=true;return;}
    const ids=new Set(d.method.nodes.map(n=>n.id));for(const id of Object.keys(tags()))if(!ids.has(id))delete tags()[id];
    const batch=pending().slice(0,10);if(!batch.length){findNodes();return;}
    detecting=true;paintPanel();const sent=new Map(batch.map(n=>[n.id,n.text.trim()]));
    try{const result=await detect({question:d.method.center?.trim()||question,method:methodPayload(d),roles,targets:batch.map(n=>n.id)});
      for(const [id,h] of sent){const scores=result.scores?.[id]||{},best=roles.map(r=>[r,scores[r]??0]).sort((a,b)=>b[1]-a[1])[0]||[null,0];tags()[id]={h,r:best[1]>.5?best[0]:null,s:best[1]};}error='';}
    catch(err){error=err.message;detecting=false;paintPanel();return;}
    detecting=false;options.remember?.(d);paintTags();if(shared)saveSoon();
    if(again||pending().length){again=false;check();}else findNodes();
  }
  // Elements found without a node text yet are written by the AI; a text someone edited is never replaced.
  async function findNodes(force=false){
    const wanted=roles.filter(r=>present(r)&&!d.edited[r]&&(force||!d.fields[r]?.trim()));if(!wanted.length||extracting||disposed)return;
    extracting=true;paintPanel();const key=nodesKey();
    try{const result=await extract({question:d.method.center?.trim()||question,method:methodPayload(d),roles:wanted});for(const r of wanted){const e=result.elements?.[r];if(e&&!d.edited[r]){d.fields[r]=e.text;d.sources[r]=e.sources;}}d.extractedHash=key;error='';}catch(err){error=err.message;}
    extracting=false;options.remember?.(d);paintPanel();if(shared)saveSoon();
  }
  // Only elements marked present go to the map; others keep their text here.
  const submission=stage=>formSubmission({...d,fields:Object.fromEntries(Object.entries(d.fields).map(([k,v])=>[k,MINDMAP_ROLES.includes(k)&&!present(k)?'':v])),stage});
  async function finish(){
    if(missing().length){missingShown=true;paintPanel();return;}
    d.busy=true;error='';paintPanel();
    try{const input=submission('ready');if(input.answer.length>4000)throw new Error(t('전체 준비 내용은 4,000자 이내로 적어 주세요.'));const result=await save(input);d.raw=input.answer;d.revision=result.answer.revision;d.stage='ready';missingShown=false;}catch(err){error=err.message;}
    d.busy=false;options.remember?.(d);render();
  }
  // 공동 마인드맵: every change is saved shortly after it is made, against the revision it started from; a teammate's newer
  // save is merged in (mergeMindmap) and sent again. Live copies arrive through receive().
  const snapshot=x=>({fields:Object.fromEntries(roles.map(r=>[r,x.fields?.[r]||''])),method:{center:x.method?.center||'',nodes:(x.method?.nodes||[]).map(({id,parent,text})=>({id,parent,text})),marks:{...x.method?.marks},tags:{...x.method?.tags}}});
  let base=shared?snapshot(d):null;
  const dirty=()=>shared&&!same(snapshot(d),base);
  function saveSoon(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>void write().catch(()=>{}),500);}
  async function write(retry=false){
    if(!shared||disposed)return;if(writing){await writing.catch(()=>{});if(dirty())saveSoon();return;}if(!dirty())return;
    const sent=snapshot(d),input=submission('write');input.expectedRevision=d.revision;
    writing=(async()=>{try{const result=await save(input);if(result.answer.revision>d.revision){d.revision=result.answer.revision;base=sent;}error='';shared.changed?.(result.answer,result);}
      catch(err){if(!retry){const latest=await shared.pull().catch(()=>null);if(latest&&latest.revision>d.revision){receive(latest);writing=null;return write(true);}}error=err.message;paintPanel();throw err;}})();
    try{await writing;}finally{writing=null;}if(dirty())saveSoon();
  }
  function receive(latest){
    if(!shared||disposed||!latest||latest.revision<=d.revision)return;if(composing){deferred=latest;return;}
    const remote=formDraft(latest,null,agenda),theirs=snapshot(remote),mine=snapshot(d),method=mergeMindmap(base.method,mine.method,theirs.method);
    for(const r of roles)d.fields[r]=same(mine.fields[r],base.fields[r])?theirs.fields[r]:mine.fields[r];
    const structure=!same(method.nodes.map(n=>[n.id,n.parent]),d.method.nodes.map(n=>[n.id,n.parent]));
    d.method={...d.method,...method};d.revision=latest.revision;base=theirs;
    if(structure||!root.querySelector('[data-mm-stage]'))render(false);else{for(const n of d.method.nodes){const area=root.querySelector(`[data-mm-id="${CSS.escape(n.id)}"] textarea`);if(area&&area!==root.ownerDocument?.activeElement&&area.value!==n.text){area.value=n.text;fit(area);}}const c=root.querySelector('[data-mm-center]');if(c&&c!==root.ownerDocument?.activeElement&&c.value!==(d.method.center||'')){c.value=d.method.center||'';fit(c);}paintTags();}
    if(dirty())saveSoon();
  }
  const add=(parent,after)=>{if(d.method.nodes.length>=MINDMAP_LIMITS.nodes)return null;const n={id:uid(),parent,text:''},list=d.method.nodes,at=after?list.indexOf(after)+1+descendants(after).length:list.length;list.splice(at,0,n);return n;};
  const descendants=n=>{const out=[];const walk=id=>{for(const c of children(id)){out.push(c);walk(c.id);}};walk(n.id);return out;};
  const focusNode=id=>{const area=root.querySelector(`[data-mm-id="${CSS.escape(id)}"] textarea`);area?.focus({preventScroll:false});area?.scrollIntoView?.({block:'nearest',inline:'nearest'});};
  const nodeOf=el=>d.method.nodes.find(n=>n.id===el.closest('[data-mm-id]')?.dataset.mmId);
  const structural=focus=>{render(false);if(focus)focusNode(focus);changed();};
  root.addEventListener('click',e=>{const el=e.target.closest('button');if(!el)return;
    if(el.dataset.mmMark){const r=el.dataset.mmMark,seen=found(r).length>0;d.method.marks[r]=present(r)?(seen?'none':undefined):seen?undefined:'manual';if(!d.method.marks[r])delete d.method.marks[r];options.remember?.(d);paintPanel();findNodes();if(shared)saveSoon();return;}
    if(el.hasAttribute('data-mm-refresh')){findNodes(true);return;}
    if(el.hasAttribute('data-mm-finish')){finish();return;}
    if(el.hasAttribute('data-mm-top')){const n=add(null);if(n)structural(n.id);return;}
    const n=nodeOf(el);if(!n)return;
    if(el.hasAttribute('data-mm-child')){const c=add(n.id);if(c)structural(c.id);return;}
    if(el.hasAttribute('data-mm-remove')){const gone=new Set([n.id,...descendants(n).map(x=>x.id)]);d.method.nodes=d.method.nodes.filter(x=>!gone.has(x.id));if(!d.method.nodes.length)d.method.nodes.push({id:uid(),parent:null,text:''});structural();}
  });
  root.addEventListener('input',e=>{const area=e.target;
    if(area.dataset.mmCenter!==undefined){d.method.center=area.value;fit(area);layout();changed();return;}
    if(area.dataset.mmText!==undefined){const n=nodeOf(area);if(n){n.text=area.value;fit(area);layout();changed();}return;}
    if(area.dataset.mmNode){d.fields[area.dataset.mmNode]=area.value;d.edited[area.dataset.mmNode]=true;fit(area);options.remember?.(d);if(shared)saveSoon();}
  });
  root.addEventListener('compositionstart',()=>{composing=true;});
  root.addEventListener('compositionend',()=>{composing=false;if(deferred){const latest=deferred;deferred=null;setTimeout(()=>receive(latest),0);}});
  root.addEventListener('keydown',e=>{const area=e.target;if(area.dataset?.mmCenter!==undefined&&!e.isComposing&&(e.key==='Tab'&&!e.shiftKey||e.key==='Enter'&&!e.shiftKey)){e.preventDefault();const empty=children(null).find(x=>!x.text.trim()&&!children(x.id).length);if(empty){focusNode(empty.id);return;}const n=add(null);if(n)structural(n.id);return;}if(area.dataset?.mmText===undefined||e.isComposing)return;const n=nodeOf(area);if(!n)return;
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const s=add(n.parent,n);if(s)structural(s.id);return;}
    if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();const c=add(n.id);if(c)structural(c.id);return;}
    if(e.key==='Tab'&&e.shiftKey){e.preventDefault();const parent=d.method.nodes.find(x=>x.id===n.parent);if(!parent)return;
      // Moving up keeps its own branches; it lands right after its old parent's subtree.
      const moving=[n,...descendants(n)],list=d.method.nodes.filter(x=>!moving.includes(x));n.parent=parent.parent;const at=list.indexOf(parent)+1+descendants(parent).filter(x=>!moving.includes(x)).length;list.splice(at,0,...moving);d.method.nodes=list;structural(n.id);return;}
    if(e.key==='Backspace'&&!area.value&&!children(n.id).length&&d.method.nodes.length>1){e.preventDefault();const list=d.method.nodes,i=list.indexOf(n),prev=list[i-1];d.method.nodes=list.filter(x=>x!==n);structural(prev?.id);}
  });
  render();if(shared||d.stage!=='ready')check();
  const flush=async()=>{clearTimeout(saveTimer);await write();};
  return {receive,dirty,flush,patchFields:(...a)=>inner?.patchFields?.(...a),finish:async()=>{if(shared){await flush();return !missing().length;}if(d.stage==='ready')return inner?.finish?.();await finish();return d.stage==='ready';},edit:()=>inner?.edit?.(),ready:()=>shared?!missing().length:d.stage==='ready',composing:()=>composing||!!inner?.composing?.(),dispose:()=>{clearTimeout(timer);clearTimeout(saveTimer);if(dirty())void write().catch(()=>{});disposed=true;inner?.dispose?.();}};
}
