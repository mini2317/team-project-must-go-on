import {KINEXIN,HISTRON,formItems,formPreparationItems,PREPARATION_MODES} from '../functions/project-types.mjs';
import {MINDMAP_ROLES,MINDMAP_LIMITS} from '../functions/mindmap-method.mjs';
import {mountPreparationForm,formSubmission} from './preparation-form.mjs';

// 준비 방법 (D219): the first discussion can be prepared by answering its questions or by a free mind map. Whatever the
// method, the result is the same form fields (one text per element), so the panel on the right shows the nodes that go to
// the idea map. In the mind map the system (Jev) checks, a second after typing stops, which elements the writing holds; a
// member can mark an element present (or not) by its icon. The AI (Gemini) writes a node text only for elements found.
export const methodsFor=discussion=>Object.entries(KINEXIN.methods||{}).filter(([,m])=>m.for?.includes(discussion)).map(([id,m])=>({id,...m}));
const uid=()=>'m'+Math.random().toString(36).slice(2,10);
const filled=nodes=>nodes.filter(n=>n.text.trim());
const hashOf=value=>JSON.stringify(value);
export const methodPayload=d=>({kind:'mindmap',nodes:d.method.nodes.map(({id,parent,text})=>({id,parent,text})),...(Object.keys(d.method.marks||{}).length?{marks:{...d.method.marks}}:{})});

export function mountMethodPreparation(root,d,options){
  const {t,icon,esc,question='',detect,extract,requirements}=options,methods=methodsFor('problem-definition');
  d.methodChoice??=d.method?'mindmap':'form';d.method??={kind:'mindmap',nodes:[{id:uid(),parent:null,text:''}],marks:{}};d.method.marks??={};
  d.detection??={};d.sources??={};d.edited??={};
  let inner=null,timer=null,detecting=false,again=false,extracting=false,error='',missingShown=false,disposed=false;
  const items=formItems(d.topology).filter(i=>MINDMAP_ROLES.includes(i.id)),modes=formPreparationItems(requirements,d.topology),roles=items.filter(i=>modes[i.id]!=='later').map(i=>i.id);
  // The mind map travels with every save of this preparation, also the form's own (edit after 준비 마치기).
  const save=input=>{if(d.methodChoice==='mindmap')input.preparation.method=methodPayload(d);return options.save(input);};
  const remember=draft=>{options.remember?.(draft);if(!disposed&&d.methodChoice==='mindmap'&&inner?.readyView&&draft.stage==='write'&&!draft.busy)setTimeout(render);};
  const score=role=>d.detection.scores?.[role]??null,mark=role=>d.method.marks[role];
  const present=role=>mark(role)==='manual'||mark(role)!=='none'&&score(role)>.5;
  const state=role=>mark(role)==='manual'?'manual':mark(role)==='none'?'none':detecting&&score(role)===null?'checking':score(role)>.5?'system':'none';
  const nodesHash=()=>hashOf(filled(d.method.nodes).map(n=>[n.id,n.parent,n.text.trim()]));
  const children=parent=>d.method.nodes.filter(n=>n.parent===parent);
  const switcher=()=>`<div class="method-switch" role="radiogroup" aria-label="${t('준비 방법')}">${methods.map(m=>`<div class="method-option-wrap"><button type="button" role="radio" class="method-option" aria-checked="${d.methodChoice===m.id}" data-method="${m.id}" aria-describedby="method-tip-${m.id}">${icon(m.icon)}<span>${t(m.label)}</span></button><div class="method-tip" role="tooltip" id="method-tip-${m.id}"><strong>${icon(m.icon)} ${t(m.label)}</strong><p>${t(m.summary)}</p><ul>${m.details.map(x=>`<li>${t(x)}</li>`).join('')}</ul><p class="method-fits"><b>${t('잘 맞을 때')}</b> ${t(m.fits)}</p></div></div>`).join('')}</div>`;
  const branch=n=>`<li data-mm-id="${esc(n.id)}"><div class="mindmap-node"><textarea data-mm-text rows="1" maxlength="${MINDMAP_LIMITS.text}" placeholder="${t('생각을 적어 주세요')}" aria-label="${t('가지')}">${esc(n.text)}</textarea><span class="mindmap-tools"><button type="button" class="icon-button" data-mm-child title="${t('아래 가지 추가 (Tab)')}" aria-label="${t('아래 가지 추가')}">${icon('plus')}</button><button type="button" class="icon-button" data-mm-remove title="${t('가지 지우기')}" aria-label="${t('가지 지우기')}">${icon('close')}</button></span></div>${children(n.id).length?`<ul>${children(n.id).map(branch).join('')}</ul>`:''}</li>`;
  const statusTitle={system:'시스템이 글에서 찾았어요. 누르면 없다고 표시해요.',manual:'직접 있다고 표시했어요. 누르면 취소해요.',none:'아직 찾지 못했어요. 있다면 눌러서 표시해요.',checking:'확인하는 중이에요.'};
  const card=role=>{const node=HISTRON.nodes[role],s=state(role),on=present(role),mode=PREPARATION_MODES.find(m=>m.id===modes[role]),text=d.fields[role]||'',busy=on&&extracting&&!text.trim();
    return `<article class="element-card${on?' is-present':''}" style="--head:${node.colors.head};--ink:${node.colors.ink};--line:${node.colors.line}"><header><i>${icon(node.icon)}</i><strong>${t(node.label)}</strong><small>${t(mode.label)}</small><button type="button" class="element-status is-${s}" data-mm-mark="${role}" aria-pressed="${on}" title="${t(statusTitle[s])}" aria-label="${t(statusTitle[s])}">${s==='checking'?'<span class="spinner" aria-hidden="true"></span>':on?icon('check'):'<span class="element-ring" aria-hidden="true"></span>'}</button></header>${on?busy?`<p class="element-busy"><span class="spinner" aria-hidden="true"></span>${t('노드 글로 정리하는 중이에요.')}</p>`:`<textarea data-mm-node="${role}" rows="2" maxlength="4000" placeholder="${t('노드 글을 직접 적을 수도 있어요.')}" aria-label="${t('{label} 노드 글',{label:t(node.label)})}">${esc(text)}</textarea>${d.sources[role]?.length&&!d.edited[role]?`<small class="element-source">${t('가지 {n}개에서 정리했어요',{n:d.sources[role].length})}</small>`:''}`:`<p class="element-empty">${t('마인드맵에 이 내용이 생기면 노드가 돼요.')}</p>`}${missingShown&&modes[role]==='required'&&!(on&&text.trim())?`<p class="first-info">${icon('info')}<span>${t('필수 요소예요.')}</span></p>`:''}</article>`;};
  const stale=()=>d.extractedHash&&d.extractedHash!==nodesHash()&&roles.some(r=>present(r)&&d.sources[r]&&!d.edited[r]);
  function panel(){return `<header><h3>${t('맵에 들어갈 노드')}</h3>${stale()?`<button type="button" class="text" data-mm-refresh ${extracting?'disabled':''}>${icon('refresh')} ${t('다시 정리')}</button>`:''}</header><p class="element-intro">${t('어떤 방법으로 준비해도 이 노드들이 아이디어 맵으로 가요.')}</p>${roles.map(card).join('')}${error?`<p class="form-error" role="alert">${esc(error)}</p>`:''}<footer><button type="button" class="primary" data-mm-finish ${d.busy?'disabled':''}>${t('준비 마치기')} ${icon('check')}</button></footer>`;}
  function render(){
    if(disposed)return;inner?.dispose?.();inner=null;
    root.innerHTML=`<section class="method-preparation">${d.stage==='ready'?'':switcher()}<div data-method-body></div></section>`;
    const body=root.querySelector('[data-method-body]');
    if(d.methodChoice==='form'||d.stage==='ready'){inner=mountPreparationForm(body,d,{...options,save,remember});if(inner&&d.stage==='ready')inner.readyView=true;return;}
    body.innerHTML=`<div class="mindmap-layout"><section class="mindmap-canvas" aria-label="${t('마인드맵')}"><div class="mindmap-root">${esc(question)}</div><ul class="mindmap-tree">${children(null).map(branch).join('')}</ul><button type="button" class="text mindmap-add" data-mm-top>${icon('plus')} ${t('가지 추가')}</button><p class="mindmap-keys">${t('Enter 옆 가지, Tab 아래 가지, Shift+Tab 위로')}</p></section><aside class="mindmap-elements" data-mm-panel>${panel()}</aside></div>`;
    for(const area of root.querySelectorAll('textarea'))fit(area);
  }
  const paintPanel=()=>{const el=root.querySelector('[data-mm-panel]');if(!el)return;const focused=root.ownerDocument?.activeElement?.dataset?.mmNode,at=focused&&root.ownerDocument.activeElement.selectionStart;el.innerHTML=panel();for(const area of el.querySelectorAll('textarea'))fit(area);if(focused){const area=el.querySelector(`[data-mm-node="${focused}"]`);area?.focus();area?.setSelectionRange?.(at,at);}};
  const fit=area=>{area.style.height='auto';area.style.height=area.scrollHeight+'px';};
  const changed=()=>{options.remember?.(d);clearTimeout(timer);timer=setTimeout(check,1000);};
  // One judgment at a time; typing during it asks again with the latest text.
  async function check(){
    if(disposed||d.methodChoice!=='mindmap'||d.stage==='ready')return;const hash=nodesHash();if(hash===d.detection.hash){findNodes();return;}
    if(detecting){again=true;return;}if(!filled(d.method.nodes).length){d.detection={hash,scores:{}};paintPanel();return;}
    detecting=true;paintPanel();
    try{const result=await detect({question,method:methodPayload(d),roles});d.detection={hash,scores:result.scores||{}};error='';}catch(err){error=err.message;}
    detecting=false;options.remember?.(d);paintPanel();if(again){again=false;check();}else findNodes();
  }
  // Elements found without a node text yet are written by the AI; a text the member edited is never replaced.
  async function findNodes(force=false){
    const wanted=roles.filter(r=>present(r)&&!d.edited[r]&&(force||!d.fields[r]?.trim()));if(!wanted.length||extracting||disposed)return;
    extracting=true;paintPanel();const hash=nodesHash();
    try{const result=await extract({question,method:methodPayload(d),roles:wanted});for(const r of wanted){const e=result.elements?.[r];if(e&&!d.edited[r]){d.fields[r]=e.text;d.sources[r]=e.sources;}}d.extractedHash=hash;error='';}catch(err){error=err.message;}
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
  const focusNode=id=>{const area=root.querySelector(`[data-mm-id="${CSS.escape(id)}"] > .mindmap-node textarea`);area?.focus();};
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
    if(area.dataset.mmText!==undefined){const n=nodeOf(area);if(n){n.text=area.value;fit(area);changed();}return;}
    if(area.dataset.mmNode){d.fields[area.dataset.mmNode]=area.value;d.edited[area.dataset.mmNode]=true;fit(area);options.remember?.(d);}
  });
  root.addEventListener('keydown',e=>{const area=e.target;if(area.dataset?.mmText===undefined||e.isComposing)return;const n=nodeOf(area);if(!n)return;
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const s=add(n.parent,n);if(s){render();focusNode(s.id);changed();}return;}
    if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();const c=add(n.id);if(c){render();focusNode(c.id);changed();}return;}
    if(e.key==='Tab'&&e.shiftKey){e.preventDefault();const parent=d.method.nodes.find(x=>x.id===n.parent);if(!parent)return;
      // Moving up keeps its own branches; it lands right after its old parent's subtree.
      const moving=[n,...descendants(n)],list=d.method.nodes.filter(x=>!moving.includes(x));n.parent=parent.parent;const at=list.indexOf(parent)+1+descendants(parent).filter(x=>!moving.includes(x)).length;list.splice(at,0,...moving);d.method.nodes=list;render();focusNode(n.id);changed();return;}
    if(e.key==='Backspace'&&!area.value&&!children(n.id).length&&d.method.nodes.length>1){e.preventDefault();const list=d.method.nodes,i=list.indexOf(n),prev=list[i-1];d.method.nodes=list.filter(x=>x!==n);render();if(prev)focusNode(prev.id);changed();}
  });
  render();if(d.methodChoice==='mindmap'&&d.stage!=='ready')check();
  return {finish:()=>d.methodChoice==='form'?inner?.finish?.():finish(),edit:()=>inner?.edit?.(),ready:()=>d.stage==='ready',composing:()=>!!inner?.composing?.(),dispose:()=>{disposed=true;clearTimeout(timer);inner?.dispose?.();}};
}
