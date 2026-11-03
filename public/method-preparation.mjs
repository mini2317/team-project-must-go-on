import {KINEXIN,HISTRON,formItems,formPreparationItems,agendaItems,agendaModes,PREPARATION_MODES} from '../functions/project-types.mjs';
import {MINDMAP_ROLES,MINDMAP_LIMITS} from '../functions/mindmap-method.mjs';
import {mountPreparationForm,formSubmission} from './preparation-form.mjs';

// 준비 방법 (D219, D221): the owner sets, before the meeting, whether the 문제정의 card is answered like a survey or written as a free mind map. Whatever the
// method, the result is the same form fields (one text per element), so the panel on the right shows the nodes that go to
// the idea map. In the mind map the system (Jev) checks, a second after typing stops, which elements the writing holds; a
// member can mark an element present (or not) by its icon. The AI (Gemini) writes a node text only for elements found.
export const methodsFor=discussion=>Object.entries(KINEXIN.methods||{}).filter(([,m])=>m.for?.includes(discussion)).map(([id,m])=>({id,...m}));
const uid=()=>'m'+Math.random().toString(36).slice(2,10);
const filled=nodes=>nodes.filter(n=>n.text.trim());
const hashOf=value=>JSON.stringify(value);
export const methodPayload=d=>({kind:'mindmap',...(d.method.center?.trim()?{center:d.method.center}:{}),nodes:d.method.nodes.map(({id,parent,text})=>({id,parent,text})),...(Object.keys(d.method.marks||{}).length?{marks:{...d.method.marks}}:{})});

export function mountMethodPreparation(root,d,options){
  const {t,icon,esc,detect,extract,requirements,agenda}=options,methods=methodsFor('problem-definition'),question=agenda?.question?t(agenda.question,agenda.questionValues||{}):options.question||'';
  d.methodChoice='mindmap';d.method??={kind:'mindmap',nodes:[{id:uid(),parent:null,text:''}],marks:{}};d.method.marks??={};
  d.detection??={};d.sources??={};d.edited??={};
  let inner=null,timer=null,detecting=false,again=false,extracting=false,error='',missingShown=false,disposed=false;
  const items=(agenda?agendaItems(agenda):formItems(d.topology)).filter(i=>MINDMAP_ROLES.includes(i.id)),modes=agenda?agendaModes(agenda):formPreparationItems(requirements,d.topology),roles=items.filter(i=>modes[i.id]!=='later').map(i=>i.id);
  // The mind map travels with every save of this preparation, also the form's own (edit after 준비 마치기).
  const save=input=>{if(d.methodChoice==='mindmap')input.preparation.method=methodPayload(d);return options.save(input);};
  const remember=draft=>{options.remember?.(draft);if(!disposed&&d.methodChoice==='mindmap'&&inner?.readyView&&draft.stage==='write'&&!draft.busy)setTimeout(render);};
  const score=role=>d.detection.scores?.[role]??null,mark=role=>d.method.marks[role];
  const present=role=>mark(role)==='manual'||mark(role)!=='none'&&score(role)>.5;
  const state=role=>mark(role)==='manual'?'manual':mark(role)==='none'?'none':detecting&&score(role)===null?'checking':score(role)>.5?'system':'none';
  const nodesHash=()=>hashOf([d.method.center?.trim()||'',...filled(d.method.nodes).map(n=>[n.id,n.parent,n.text.trim()])]);
  const children=parent=>d.method.nodes.filter(n=>n.parent===parent);
  // A mind map: the question in the middle, first branches alternating right and left, each branch with its own color.
  const PALETTE=['#e8590c','#1971c2','#2f9e44','#9c36b5','#c2255c','#0c8599','#5f3dc4','#b08900'];
  const topOf=n=>{let x=n;while(x.parent)x=d.method.nodes.find(m=>m.id===x.parent)||{parent:null};return x;};
  const colorOf=n=>PALETTE[children(null).indexOf(topOf(n))%PALETTE.length]||PALETTE[0];
  const branch=n=>`<div class="mindmap-node" data-mm-id="${esc(n.id)}" style="--branch:${colorOf(n)}"><textarea data-mm-text rows="1" maxlength="${MINDMAP_LIMITS.text}" placeholder="${t('생각을 적어 주세요')}" aria-label="${t('가지')}">${esc(n.text)}</textarea><span class="mindmap-tools"><button type="button" class="icon-button" data-mm-child title="${t('아래 가지 추가 (Tab)')}" aria-label="${t('아래 가지 추가')}">${icon('plus')}</button><button type="button" class="icon-button" data-mm-remove title="${t('가지 지우기')}" aria-label="${t('가지 지우기')}">${icon('close')}</button></span></div>`;
  const statusTitle={system:'시스템이 글에서 찾았어요. 누르면 없다고 표시해요.',manual:'직접 있다고 표시했어요. 누르면 취소해요.',none:'아직 찾지 못했어요. 있다면 눌러서 표시해요.',checking:'확인하는 중이에요.'};
  const card=role=>{const node=HISTRON.nodes[role],s=state(role),on=present(role),mode=PREPARATION_MODES.find(m=>m.id===modes[role]),text=d.fields[role]||'',busy=on&&extracting&&!text.trim();
    return `<article class="element-card${on?' is-present':''}" style="--head:${node.colors.head};--ink:${node.colors.ink};--line:${node.colors.line}"><header><i>${icon(node.icon)}</i><strong>${t(node.label)}</strong><small>${t(mode.label)}</small><button type="button" class="element-status is-${s}" data-mm-mark="${role}" aria-pressed="${on}" title="${t(statusTitle[s])}" aria-label="${t(statusTitle[s])}">${s==='checking'?'<span class="spinner" aria-hidden="true"></span>':on?icon('check'):'<span class="element-ring" aria-hidden="true"></span>'}</button></header>${on?busy?`<p class="element-busy"><span class="spinner" aria-hidden="true"></span>${t('노드 글로 정리하는 중이에요.')}</p>`:`<textarea data-mm-node="${role}" rows="1" maxlength="4000" placeholder="${t('노드 글을 직접 적을 수도 있어요.')}" aria-label="${t('{label} 노드 글',{label:t(node.label)})}">${esc(text)}</textarea>${d.sources[role]?.length&&!d.edited[role]?`<small class="element-source">${t('가지 {n}개에서 정리했어요',{n:d.sources[role].length})}</small>`:''}`:`<p class="element-empty">${t('마인드맵에 이 내용이 생기면 노드가 돼요.')}</p>`}${missingShown&&modes[role]==='required'&&!(on&&text.trim())?`<p class="first-info">${icon('info')}<span>${t('필수 요소예요.')}</span></p>`:''}</article>`;};
  const stale=()=>d.extractedHash&&d.extractedHash!==nodesHash()&&roles.some(r=>present(r)&&d.sources[r]&&!d.edited[r]);
  function panel(){return `<header><h3>${t('맵에 들어갈 노드')}</h3>${stale()?`<button type="button" class="text" data-mm-refresh ${extracting?'disabled':''}>${icon('refresh')} ${t('다시 정리')}</button>`:''}</header><p class="element-intro">${t('어떤 방법으로 준비해도 이 노드들이 아이디어 맵으로 가요.')}</p>${roles.map(card).join('')}${error?`<p class="form-error" role="alert">${esc(error)}</p>`:''}${options.footer===false?'':`<footer><button type="button" class="primary" data-mm-finish ${d.busy?'disabled':''}>${t('준비 마치기')} ${icon('check')}</button></footer>`}`;}
  function render(){
    if(disposed)return;inner?.dispose?.();inner=null;
    root.innerHTML=`<section class="method-preparation"><div data-method-body></div></section>`;
    const body=root.querySelector('[data-method-body]');
    if(d.methodChoice==='form'||d.stage==='ready'){inner=mountPreparationForm(body,d,{...options,save,remember});if(inner&&d.stage==='ready')inner.readyView=true;return;}
    body.innerHTML=`<div class="mindmap-layout"><section class="mindmap-canvas" aria-label="${t('마인드맵')}" data-mm-canvas><div class="mindmap-sizer" data-mm-sizer><div class="mindmap-stage" data-mm-stage><svg class="mindmap-lines" data-mm-lines aria-hidden="true"></svg><div class="mindmap-root" data-mm-root><textarea data-mm-center rows="1" maxlength="500" placeholder="${t('가운데 주제를 자유롭게 적어 주세요')}" aria-label="${t('가운데 주제')}">${esc(d.method.center||'')}</textarea><button type="button" class="icon-button" data-mm-top title="${t('가지 추가')}" aria-label="${t('가지 추가')}">${icon('plus')}</button></div>${d.method.nodes.map(branch).join('')}</div></div></section><p class="mindmap-keys">${t('Enter 옆 가지, Tab 아래 가지, Shift+Tab 위로')}</p><aside class="mindmap-elements" data-mm-panel>${panel()}</aside></div>`;
    for(const area of root.querySelectorAll('textarea'))fit(area);
    layout(true);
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
  const paintPanel=()=>{const el=root.querySelector('[data-mm-panel]');if(!el)return;const focused=root.ownerDocument?.activeElement?.dataset?.mmNode,at=focused&&root.ownerDocument.activeElement.selectionStart;el.innerHTML=panel();for(const area of el.querySelectorAll('textarea'))fit(area);if(focused){const area=el.querySelector(`[data-mm-node="${focused}"]`);area?.focus();area?.setSelectionRange?.(at,at);}};
  const fit=area=>{area.style.height='auto';area.style.height=area.scrollHeight+'px';};
  const changed=()=>{options.remember?.(d);clearTimeout(timer);timer=setTimeout(check,1000);};
  // One judgment at a time; typing during it asks again with the latest text.
  async function check(){
    if(disposed||d.methodChoice!=='mindmap'||d.stage==='ready')return;const hash=nodesHash();if(hash===d.detection.hash){findNodes();return;}
    if(detecting){again=true;return;}if(!filled(d.method.nodes).length&&!d.method.center?.trim()){d.detection={hash,scores:{}};paintPanel();return;}
    detecting=true;paintPanel();
    try{const result=await detect({question:d.method.center?.trim()||question,method:methodPayload(d),roles});d.detection={hash,scores:result.scores||{}};error='';}catch(err){error=err.message;}
    detecting=false;options.remember?.(d);paintPanel();if(again){again=false;check();}else findNodes();
  }
  // Elements found without a node text yet are written by the AI; a text the member edited is never replaced.
  async function findNodes(force=false){
    const wanted=roles.filter(r=>present(r)&&!d.edited[r]&&(force||!d.fields[r]?.trim()));if(!wanted.length||extracting||disposed)return;
    extracting=true;paintPanel();const hash=nodesHash();
    try{const result=await extract({question:d.method.center?.trim()||question,method:methodPayload(d),roles:wanted});for(const r of wanted){const e=result.elements?.[r];if(e&&!d.edited[r]){d.fields[r]=e.text;d.sources[r]=e.sources;}}d.extractedHash=hash;error='';}catch(err){error=err.message;}
    extracting=false;options.remember?.(d);paintPanel();
  }
  async function finish(){
    const lacking=roles.filter(r=>modes[r]==='required'&&!(present(r)&&d.fields[r]?.trim()));if(lacking.length){missingShown=true;paintPanel();return;}
    // Only elements marked present go to the map; others keep their text in this draft.
    const sent={...d,fields:Object.fromEntries(Object.entries(d.fields).map(([k,v])=>[k,MINDMAP_ROLES.includes(k)&&!present(k)?'':v])),stage:'ready'};
    d.busy=true;error='';paintPanel();
    try{const input=formSubmission(sent);if(input.answer.length>4000)throw new Error(t('전체 준비 내용은 4,000자 이내로 적어 주세요.'));const result=await save(input);d.raw=input.answer;d.revision=result.answer.revision;d.stage='ready';missingShown=false;}catch(err){error=err.message;}
    d.busy=false;options.remember?.(d);render();
  }
  const add=(parent,after)=>{if(d.method.nodes.length>=MINDMAP_LIMITS.nodes)return null;const n={id:uid(),parent,text:''},list=d.method.nodes,at=after?list.indexOf(after)+1+descendants(after).length:list.length;list.splice(at,0,n);return n;};
  const descendants=n=>{const out=[];const walk=id=>{for(const c of children(id)){out.push(c);walk(c.id);}};walk(n.id);return out;};
  const focusNode=id=>{const area=root.querySelector(`[data-mm-id="${CSS.escape(id)}"] textarea`);area?.focus({preventScroll:false});area?.scrollIntoView?.({block:'nearest',inline:'nearest'});};
  const nodeOf=el=>d.method.nodes.find(n=>n.id===el.closest('[data-mm-id]')?.dataset.mmId);
  root.addEventListener('click',e=>{const el=e.target.closest('button');if(!el)return;
    if(el.dataset.method){if(d.methodChoice!==el.dataset.method){d.methodChoice=el.dataset.method;options.remember?.(d);render();if(d.methodChoice==='mindmap')check();}return;}
    if(el.dataset.mmMark){const r=el.dataset.mmMark;d.method.marks[r]=present(r)?(score(r)>.5?'none':undefined):score(r)>.5?undefined:'manual';if(!d.method.marks[r])delete d.method.marks[r];options.remember?.(d);paintPanel();findNodes();return;}
    if(el.hasAttribute('data-mm-refresh')){findNodes(true);return;}
    if(el.hasAttribute('data-mm-finish')){finish();return;}
    if(el.hasAttribute('data-mm-top')){const n=add(null);if(n){render();focusNode(n.id);changed();}return;}
    const n=nodeOf(el);if(!n)return;
    if(el.hasAttribute('data-mm-child')){const c=add(n.id);if(c){render();focusNode(c.id);changed();}return;}
    if(el.hasAttribute('data-mm-remove')){const gone=new Set([n.id,...descendants(n).map(x=>x.id)]);d.method.nodes=d.method.nodes.filter(x=>!gone.has(x.id));if(!d.method.nodes.length)d.method.nodes.push({id:uid(),parent:null,text:''});render();changed();}
  });
  root.addEventListener('input',e=>{const area=e.target;
    if(area.dataset.mmCenter!==undefined){d.method.center=area.value;fit(area);layout();changed();return;}
    if(area.dataset.mmText!==undefined){const n=nodeOf(area);if(n){n.text=area.value;fit(area);layout();changed();}return;}
    if(area.dataset.mmNode){d.fields[area.dataset.mmNode]=area.value;d.edited[area.dataset.mmNode]=true;fit(area);options.remember?.(d);}
  });
  root.addEventListener('keydown',e=>{const area=e.target;if(area.dataset?.mmCenter!==undefined&&!e.isComposing&&(e.key==='Tab'&&!e.shiftKey||e.key==='Enter'&&!e.shiftKey)){e.preventDefault();const empty=children(null).find(x=>!x.text.trim()&&!children(x.id).length);if(empty){focusNode(empty.id);return;}const n=add(null);if(n){render();focusNode(n.id);changed();}return;}if(area.dataset?.mmText===undefined||e.isComposing)return;const n=nodeOf(area);if(!n)return;
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const s=add(n.parent,n);if(s){render();focusNode(s.id);changed();}return;}
    if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();const c=add(n.id);if(c){render();focusNode(c.id);changed();}return;}
    if(e.key==='Tab'&&e.shiftKey){e.preventDefault();const parent=d.method.nodes.find(x=>x.id===n.parent);if(!parent)return;
      // Moving up keeps its own branches; it lands right after its old parent's subtree.
      const moving=[n,...descendants(n)],list=d.method.nodes.filter(x=>!moving.includes(x));n.parent=parent.parent;const at=list.indexOf(parent)+1+descendants(parent).filter(x=>!moving.includes(x)).length;list.splice(at,0,...moving);d.method.nodes=list;render();focusNode(n.id);changed();return;}
    if(e.key==='Backspace'&&!area.value&&!children(n.id).length&&d.method.nodes.length>1){e.preventDefault();const list=d.method.nodes,i=list.indexOf(n),prev=list[i-1];d.method.nodes=list.filter(x=>x!==n);render();if(prev)focusNode(prev.id);changed();}
  });
  render();if(d.methodChoice==='mindmap'&&d.stage!=='ready')check();
  return {patchFields:(...a)=>inner?.patchFields?.(...a),finish:async()=>{if(d.methodChoice==='form'||d.stage==='ready')return inner?.finish?.();await finish();return d.stage==='ready';},edit:()=>inner?.edit?.(),ready:()=>d.stage==='ready',composing:()=>!!inner?.composing?.(),dispose:()=>{disposed=true;clearTimeout(timer);inner?.dispose?.();}};
}
