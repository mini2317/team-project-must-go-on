import {DISCUSSION_CATALOG,NODE_TYPES,formItems,formPreparationItems,agendaItems,agendaModes,PREPARATION_MODES} from '../functions/project-types.mjs';
import {MINDMAP_ROLES,MINDMAP_LIMITS} from '../functions/mindmap-method.mjs';
import {formSubmission,formDraft} from './preparation-form.mjs';

// 준비 방법 (D219, D221, D222, D225): the owner sets, before the meeting, whether the 문제정의 is answered like a survey or written
// as a mind map. The map is one map the whole team writes at once around the discussion's question. Each first branch is one
// idea with everything connected under it, and goes to the meeting as its own proposal. A second after typing stops the
// system (Jev) reads each changed idea as a whole; beside it a checklist shows which elements it has. For an element an idea
// has, the AI (Gemini) picks the branches that state it. If Jev finds them clear they are used as written; otherwise the AI's
// text is shown for a member to confirm or rewrite, and the branches stay as the node's original. The result is the same preparation a survey gives, so meetings and the map stay as they are.
export const methodsFor=discussion=>Object.entries(DISCUSSION_CATALOG.methods||{}).filter(([,m])=>m.for?.includes(discussion)).map(([id,m])=>({id,...m}));
const uid=()=>'m'+Math.random().toString(36).slice(2,10);
const filled=nodes=>nodes.filter(n=>n.text.trim());
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const clean=m=>{const ids=new Set(m.nodes.map(n=>n.id)),inside=key=>ids.has(key.split(':')[0]),only=(o,keep)=>Object.fromEntries(Object.entries(o||{}).filter(([k])=>keep(k)));return {marks:only(m.marks,inside),tags:only(m.tags,id=>ids.has(id)),summaries:only(m.summaries,inside)};};
export const methodPayload=d=>{const {marks,tags,summaries}=clean(d.method);return {kind:'mindmap',nodes:d.method.nodes.map(({id,parent,text})=>({id,parent,text})),...(Object.keys(marks).length?{marks}:{}),...(Object.keys(tags).length?{tags}:{}),...(Object.keys(summaries).length?{summaries}:{})};};

// Three-way merge of two edits of the same map from a common base: what one side changed wins over the side that did not;
// a branch deleted on one side stays deleted unless the other side edited it; new branches from both sides are kept.
export function mergeMindmap(base,mine,theirs){
  const pick=(b,m,t)=>same(m,b)?t:m,byId=list=>new Map((list||[]).map(n=>[n.id,n]));
  const B=byId(base.nodes),M=byId(mine.nodes),T=byId(theirs.nodes),order=[...M.keys(),...[...T.keys()].filter(id=>!M.has(id))],nodes=[];
  for(const id of order){
    const b=B.get(id),m=M.get(id),t=T.get(id);
    if(b&&!m&&(!t||same(t,b)))continue;if(b&&!t&&(!m||same(m,b)))continue;
    nodes.push(m&&t?{id,parent:pick(b?.parent,m.parent,t.parent),text:pick(b?.text,m.text,t.text)}:{...(m||t)});
  }
  const ids=new Set(nodes.map(n=>n.id));for(const n of nodes)if(n.parent&&!ids.has(n.parent))n.parent=null;
  const keyed=(b={},m={},t={})=>Object.fromEntries([...new Set([...Object.keys(m),...Object.keys(t),...Object.keys(b)])].map(k=>[k,pick(b[k],m[k],t[k])]).filter(([,v])=>v!==undefined));
  return {kind:'mindmap',nodes,...clean({nodes,marks:keyed(base.marks,mine.marks,theirs.marks),tags:keyed(base.tags,mine.tags,theirs.tags),summaries:keyed(base.summaries,mine.summaries,theirs.summaries)})};
}
// One idea's preparation: the same shape a survey answer has, so it enters the meeting as a proposal.
export function ideaPreparation(d,idea,{roles,modes,present,originalOf,evidence=[]}){
  const key=role=>`${idea.id}:${role}`,summary=role=>d.method.summaries?.[key(role)],used=roles.filter(r=>present(r)&&summary(r)?.text?.trim());
  const materials=evidence.map(page=>{const {target,...rest}=page;return used.includes('problem')?{...rest,target:{role:'problem',index:0}}:rest;});
  const draft={...d,method:undefined,fields:Object.fromEntries(roles.map(r=>[r,used.includes(r)?summary(r).text.trim():''])),extras:{},parents:{},nodeRefs:{},materials,links:undefined,originals:Object.fromEntries(used.map(r=>[`${r}:0`,originalOf(r)])),stage:'write'};
  const ready=!roles.some(r=>modes[r]==='required'&&!used.includes(r))&&used.every(r=>summary(r).confirmed),input=formSubmission({...draft,stage:ready?'ready':'write'});
  return {id:idea.id,content:input.answer,preparation:input.preparation};
}

export function mountMethodPreparation(root,d,options){
  const {t,icon,esc,detect,extract,needsSummary,requirements,agenda,shared,addMaterial}=options,question=t(agenda?.question||DISCUSSION_CATALOG.main[0].question,agenda?.questionValues||{});
  d.method??={kind:'mindmap',nodes:[{id:uid(),parent:null,text:''}]};d.method.marks??={};d.method.tags??={};d.method.summaries??={};if(!d.method.nodes.length)d.method.nodes.push({id:uid(),parent:null,text:''});
  const pages=answer=>Object.fromEntries((answer?.preparation?.ideas||[]).map(i=>[i.id,i.preparation.materials||[]]).filter(([,list])=>list.length));
  d.evidence=pages(shared.answer);d.extracted??={};
  let timer=null,saveTimer=null,detecting=false,again=false,extracting=new Set(),error='',disposed=false,composing=false,deferred=null,writing=null;
  const items=(agenda?agendaItems(agenda):formItems(d.topology)).filter(i=>MINDMAP_ROLES.includes(i.id)),modes=agenda?agendaModes(agenda):formPreparationItems(requirements,d.topology),roles=items.filter(i=>modes[i.id]!=='later').map(i=>i.id);
  const m=()=>d.method,children=parent=>m().nodes.filter(n=>n.parent===parent),ideas=()=>children(null);
  const descendants=n=>{const out=[];const walk=id=>{for(const c of children(id)){out.push(c);walk(c.id);}};walk(n.id);return out;};
  const subtree=idea=>[idea,...descendants(idea)],topOf=n=>{let x=n;while(x.parent)x=m().nodes.find(y=>y.id===x.parent)||{parent:null};return x;};
  const key=(idea,role)=>`${idea.id}:${role}`,found=(idea,role)=>!!m().tags[idea.id]?.roles?.includes(role);
  const present=(idea,role)=>m().marks[key(idea,role)]==='manual'||m().marks[key(idea,role)]!=='none'&&found(idea,role);
  const state=(idea,role)=>{const mark=m().marks[key(idea,role)];return mark==='manual'?'manual':mark==='none'?'none':found(idea,role)?'system':detecting&&filled(subtree(idea)).length?'checking':'none';};
  const textHash=text=>{let h=0x811c9dc5;for(const c of text){h^=c.codePointAt(0);h=Math.imul(h,16777619)>>>0;}return h.toString(16);};
  const pending=()=>ideas().filter(i=>filled(subtree(i)).length&&m().tags[i.id]?.h!==textHash(ideaKey(i)));
  const summary=(idea,role)=>m().summaries[key(idea,role)];
  const branchesOf=(idea,role)=>{const ids=summary(idea,role)?.sources,list=subtree(idea).filter(n=>n.text.trim()&&(!ids?.length||ids.includes(n.id)));return list.length?list:filled(subtree(idea));};
  const originalOf=(idea,role)=>branchesOf(idea,role).map(n=>n.text.trim()).join('\n').slice(0,4000);
  const ideaKey=idea=>JSON.stringify(filled(subtree(idea)).map(n=>[n.id,n.text.trim()]));
  const preparationOf=idea=>ideaPreparation(d,idea,{roles,modes,present:r=>present(idea,r),originalOf:r=>originalOf(idea,r),evidence:d.evidence[idea.id]||[]});
  const ideaReady=idea=>preparationOf(idea).preparation.stage==='ready';
  // Each first branch has its own color; its checklist sits beside it.
  const PALETTE=['#e8590c','#1971c2','#2f9e44','#9c36b5','#c2255c','#0c8599','#5f3dc4','#b08900'];
  const colorOf=n=>PALETTE[ideas().indexOf(topOf(n))%PALETTE.length]||PALETTE[0];
  const statusTitle={system:'시스템이 이 아이디어에서 찾았어요. 누르면 없다고 표시해요.',manual:'직접 있다고 표시했어요. 누르면 취소해요.',none:'아직 찾지 못했어요. 있다면 눌러서 표시해요.',checking:'확인하는 중이에요.'};
  const mark=(idea,role)=>{const s=state(idea,role),on=present(idea,role);return `<button type="button" class="element-status is-${s}" data-mm-mark="${role}" data-idea="${esc(idea.id)}" aria-pressed="${on}" title="${t(statusTitle[s])}" aria-label="${t(NODE_TYPES.nodes[role].label)}: ${t(statusTitle[s])}">${s==='checking'?'<span class="spinner" aria-hidden="true"></span>':on?icon('check'):'<span class="element-ring" aria-hidden="true"></span>'}</button>`;};
  const checks=idea=>`<div class="mindmap-checks" data-mm-checks="${esc(idea.id)}">${roles.map(r=>`<div class="mindmap-check">${mark(idea,r)}<span>${t(NODE_TYPES.nodes[r].label)}</span>${modes[r]==='required'?`<small>${t('필수')}</small>`:''}</div>`).join('')}</div>`;
  const branch=n=>`<div class="mindmap-node" data-mm-id="${esc(n.id)}" style="--branch:${colorOf(n)}"><textarea data-mm-text rows="1" maxlength="${MINDMAP_LIMITS.text}" placeholder="${t(n.parent?'생각을 적어 주세요':'아이디어를 적어 주세요')}" aria-label="${t(n.parent?'가지':'아이디어')}">${esc(n.text)}</textarea><span class="mindmap-tools"><button type="button" class="icon-button" data-mm-child title="${t('아래 가지 추가 (Tab)')}" aria-label="${t('아래 가지 추가')}">${icon('plus')}</button><button type="button" class="icon-button" data-mm-remove title="${t('가지 지우기')}" aria-label="${t('가지 지우기')}">${icon('close')}</button></span>${n.parent?'':checks(n)}</div>`;
  // Each card asks the same question as the survey, so either method asks for the same nodes.
  const card=(idea,role)=>{const node=NODE_TYPES.nodes[role],item=items.find(i=>i.id===role),on=present(idea,role),mode=PREPARATION_MODES.find(x=>x.id===modes[role]),s=summary(idea,role),text=s?.text||'',busy=on&&extracting.has(idea.id)&&!text.trim();
    return `<article class="element-card${on?' is-present':''}" style="--head:${node.colors.head};--ink:${node.colors.ink};--line:${node.colors.line}"><header><i>${icon(node.icon)}</i><strong>${t(node.label)}</strong><small>${t(mode.label)}</small>${mark(idea,role)}</header>${item?.question?`<p class="element-question">${esc(t(item.question))}</p>`:''}${on?busy?`<p class="element-busy"><span class="spinner" aria-hidden="true"></span>${t('노드 글로 정리하는 중이에요.')}</p>`:`<textarea data-mm-summary="${role}" data-idea="${esc(idea.id)}" rows="1" maxlength="4000" placeholder="${t('노드 글을 직접 적을 수도 있어요.')}" aria-label="${t('{label} 노드 글',{label:t(node.label)})}">${esc(text)}</textarea>${text.trim()?`<div class="element-confirm"><details class="summary-original"><summary>${t('원문')}</summary><p data-content-text>${esc(originalOf(idea,role))}</p></details><button type="button" class="text${s?.confirmed?' is-confirmed':''}" data-mm-confirm="${role}" data-idea="${esc(idea.id)}" aria-pressed="${!!s?.confirmed}">${icon('check')} ${t(s?.confirmed?'확인했어요':'맞아요')}</button></div>`:''}`:`<p class="element-empty">${t('이 아이디어에 이 내용이 생기면 노드가 돼요.')}</p>`}</article>`;};
  const stale=idea=>d.extracted[idea.id]&&d.extracted[idea.id]!==ideaKey(idea)&&roles.some(r=>present(idea,r)&&summary(idea,r)?.text&&!summary(idea,r).edited);
  const materialsOf=idea=>(d.evidence[idea.id]||[]).map((page,i)=>`<li><span data-content-text>${esc(page.usage||page.text||page.blocks?.map(b=>b.preview?.title||b.name||b.file?.name||b.url||b.quote).find(Boolean)||t('자료'))}</span><button type="button" class="icon-button" data-mm-material-remove="${i}" data-idea="${esc(idea.id)}" aria-label="${t('자료 빼기')}">${icon('close')}</button></li>`).join('');
  const ideaBlock=(idea,i)=>`<section class="idea-block" style="--branch:${colorOf(idea)}"><header><h4><span>${t('아이디어 {n}',{n:i+1})}</span><strong data-content-text>${esc(idea.text.trim()||t('아직 비어 있어요'))}</strong></h4>${stale(idea)?`<button type="button" class="text" data-mm-refresh="${esc(idea.id)}" ${extracting.has(idea.id)?'disabled':''}>${icon('refresh')} ${t('다시 정리')}</button>`:''}</header>${roles.map(r=>card(idea,r)).join('')}<div class="idea-materials"><h5>${t('관련 자료')}</h5>${(d.evidence[idea.id]||[]).length?`<ul>${materialsOf(idea)}</ul>`:''}<button type="button" class="text" data-mm-material="${esc(idea.id)}">${icon('plus')} ${t('관련 자료 추가')}</button></div><p class="element-ready${ideaReady(idea)?' is-ready':''}">${icon(ideaReady(idea)?'check':'info')}<span>${t(ideaReady(idea)?'이 아이디어는 회의에 올릴 준비가 됐어요.':'필수 요소가 모두 있고 노드 글을 확인하면 회의에 올라가요.')}</span></p></section>`;
  function panel(){return `<header><h3>${t('맵에 들어갈 노드')}</h3></header><p class="element-intro">${t('어떤 방법으로 준비해도 이 노드들이 아이디어 맵으로 가요.')}</p>${ideas().filter(i=>i.text.trim()).map((idea,i)=>ideaBlock(idea,i)).join('')||`<p class="element-empty">${t('가운데 질문에서 첫 가지를 뻗으면 아이디어 하나가 돼요.')}</p>`}${error?`<p class="form-error" role="alert">${esc(error)}</p>`:''}`;}
  // Re-rendering keeps the caret: a teammate's change arrives while I type in another branch.
  function focusState(){const a=root.ownerDocument?.activeElement;if(!a||!root.contains(a))return null;return {node:a.closest?.('[data-mm-id]')?.dataset.mmId,summary:a.dataset?.mmSummary,idea:a.dataset?.idea,from:a.selectionStart,to:a.selectionEnd};}
  function restore(f){if(!f)return;const el=f.node?root.querySelector(`[data-mm-id="${CSS.escape(f.node)}"] textarea`):f.summary?root.querySelector(`[data-mm-summary="${f.summary}"][data-idea="${CSS.escape(f.idea)}"]`):null;if(!el)return;el.focus({preventScroll:true});el.setSelectionRange?.(Math.min(f.from,el.value.length),Math.min(f.to,el.value.length));}
  function render(center=true){
    if(disposed)return;const f=focusState();
    root.innerHTML=`<section class="method-preparation"><div class="shared-heading">${icon('team')}<span>${t('팀이 함께 마인드맵을 써요')}</span></div><div class="mindmap-layout"><section class="mindmap-canvas" aria-label="${t('마인드맵')}" data-mm-canvas><div class="mindmap-sizer" data-mm-sizer><div class="mindmap-stage" data-mm-stage><svg class="mindmap-lines" data-mm-lines aria-hidden="true"></svg><div class="mindmap-root" data-mm-root><span class="mindmap-root-mark" aria-hidden="true">${icon('question')}</span><span class="mindmap-question" tabindex="0" data-mm-center>${esc(question)}</span><button type="button" class="icon-button" data-mm-top title="${t('아이디어 추가')}" aria-label="${t('아이디어 추가')}">${icon('plus')}</button></div>${m().nodes.map(branch).join('')}</div></div></section><p class="mindmap-keys">${t('Enter 옆 가지, Tab 아래 가지, Shift+Tab 위로')}</p><aside class="mindmap-elements" data-mm-panel>${panel()}</aside></div></section>`;
    for(const area of root.querySelectorAll('textarea'))fit(area);
    layout(center&&!f);restore(f);
  }
  // Positions follow the measured size of every branch: each subtree takes the height of its branches, stacked outward.
  function layout(center=false){
    const stage=root.querySelector('[data-mm-stage]');if(!stage)return;
    const el=id=>stage.querySelector(`[data-mm-id="${CSS.escape(id)}"]`),rootEl=stage.querySelector('[data-mm-root]'),W=190,CHECK=118,GX=44,GY=12,height=new Map(),span=new Map(),pos=new Map();
    const measure=id=>{const kids=children(id),own=el(id).offsetHeight;height.set(id,own);const k=kids.reduce((a,c)=>a+measure(c.id),0)+GY*Math.max(0,kids.length-1);const v=Math.max(own,k);span.set(id,v);return v;};
    // Measure with room to spare: an absolutely placed box in a zero-width stage would wrap to one letter per line.
    stage.style.width='4000px';
    const tops=children(null);tops.forEach(n=>measure(n.id));
    const rw=rootEl.offsetWidth,rh=rootEl.offsetHeight;
    const place=(n,depth,y,side)=>{const sp=span.get(n.id),h=height.get(n.id),gap=depth>1?CHECK:0,x=side==='right'?rw/2+GX+(depth-1)*(W+GX)+gap:-rw/2-GX-(depth-1)*(W+GX)-W-gap;pos.set(n.id,{x,y:y+(sp-h)/2,side,top:depth===1});
      const kids=children(n.id),k=kids.reduce((a,c)=>a+span.get(c.id),0)+GY*Math.max(0,kids.length-1);let cy=y+(sp-k)/2;for(const c of kids){place(c,depth+1,cy,side);cy+=span.get(c.id)+GY;}};
    for(const side of ['right','left']){const list=tops.filter((_,i)=>i%2===(side==='right'?0:1)),sum=list.reduce((a,n)=>a+span.get(n.id),0)+GY*Math.max(0,list.length-1);let y=-sum/2;for(const n of list){place(n,1,y,side);y+=span.get(n.id)+GY;}}
    let minX=-rw/2,maxX=rw/2,minY=-rh/2,maxY=rh/2;for(const [id,p] of pos){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x+W+(p.top&&p.side==='right'?CHECK:0));minX=Math.min(minX,p.top&&p.side==='left'?p.x-CHECK:minX);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y+height.get(id));}
    // A wide map shrinks to fit the canvas (72%, or 45% on a phone), and a small one sits in its middle.
    const canvas=root.querySelector('[data-mm-canvas]'),cw=canvas?.clientWidth||0,ch=canvas?.clientHeight||0,pad=28,content=maxX-minX+2*pad,scale=Math.max(cw&&cw<640?.45:.72,Math.min(1,cw?cw/content:1));
    const width=Math.max(content,cw/scale),tall=Math.max(maxY-minY+2*pad,ch/scale),ox=(width-(maxX-minX))/2-minX,oy=(tall-(maxY-minY))/2-minY;
    stage.style.width=width+'px';stage.style.height=tall+'px';stage.style.transform=scale<1?`scale(${scale})`:'';
    const sizer=root.querySelector('[data-mm-sizer]');sizer.style.width=width*scale+'px';sizer.style.height=tall*scale+'px';rootEl.style.left=(ox-rw/2)+'px';rootEl.style.top=(oy-rh/2)+'px';
    for(const [id,p] of pos){const e=el(id);e.style.left=(p.x+ox)+'px';e.style.top=(p.y+oy)+'px';e.dataset.side=p.side;}
    const anchor=(id,side,out)=>{if(id===null)return {x:ox+(side==='right'?rw/2:-rw/2),y:oy};const p=pos.get(id),right=(side==='right')===out,extra=out&&p.top?CHECK:0;return {x:ox+p.x+(right?W+extra:-extra),y:oy+p.y+height.get(id)/2};};
    const lines=root.querySelector('[data-mm-lines]');lines.setAttribute('width',width);lines.setAttribute('height',tall);
    lines.innerHTML=d.method.nodes.filter(n=>pos.has(n.id)).map(n=>{const side=pos.get(n.id).side,a=anchor(n.parent,side,true),b=anchor(n.id,side,false),mx=(a.x+b.x)/2;return `<path d="M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}" stroke="${colorOf(n)}" stroke-width="${n.parent?2:3}" fill="none" stroke-linecap="round"/>`;}).join('');
    if(center&&canvas){canvas.scrollLeft=ox*scale-cw/2;canvas.scrollTop=oy*scale-ch/2;}
  }
  const paintPanel=()=>{const el=root.querySelector('[data-mm-panel]');if(!el)return;const f=focusState();el.innerHTML=panel();for(const area of el.querySelectorAll('textarea'))fit(area);if(f?.summary)restore(f);};
  const paintChecks=()=>{for(const idea of ideas()){const host=root.querySelector(`[data-mm-checks="${CSS.escape(idea.id)}"]`);if(host)host.outerHTML=checks(idea);}};
  const paintTags=()=>{paintChecks();layout();paintPanel();};
  const fit=area=>{area.style.height='auto';area.style.height=area.scrollHeight+'px';};
  const changed=()=>{clearTimeout(timer);timer=setTimeout(check,1000);saveSoon();};
  // Each changed idea goes to the system as a whole, five at a time; typing meanwhile asks again with the latest text.
  async function check(){
    if(disposed)return;if(detecting){again=true;return;}
    const batch=pending().slice(0,5);if(!batch.length){findNodes();return;}
    detecting=true;paintChecks();paintPanel();const sent=new Map(batch.map(i=>[i.id,textHash(ideaKey(i))]));
    try{const result=await detect({question,method:methodPayload(d),roles,targets:batch.map(i=>i.id)});
      for(const [id,h] of sent)m().tags[id]={h,roles:roles.filter(r=>(result.scores?.[id]?.[r]??0)>.5)};error='';}
    catch(err){error=err.message;detecting=false;paintChecks();paintPanel();return;}
    detecting=false;paintTags();saveSoon();
    if(again||pending().length){again=false;check();}else findNodes();
  }
  // For elements an idea has, the AI finds the branches that state them. Clear branches go in as written (nothing to confirm);
  // only text the system finds long or fragmentary is replaced by the AI's version for a member to check.
  async function findNodes(force=null){
    for(const idea of ideas()){
      const wanted=roles.filter(r=>present(idea,r)&&!summary(idea,r)?.edited&&(force===idea.id||!summary(idea,r)?.text?.trim()));if(!wanted.length||extracting.has(idea.id)||disposed)continue;
      extracting.add(idea.id);paintPanel();const hash=ideaKey(idea),nodes=subtree(idea);
      try{const result=await extract({question,method:{kind:'mindmap',nodes:nodes.map(({id,parent,text})=>({id,parent,text}))},roles:wanted}),written=new Map();
        for(const r of wanted){const e=result.elements?.[r];if(e)written.set(r,{e,original:nodes.filter(n=>e.sources?.includes(n.id)&&n.text.trim()).map(n=>n.text.trim()).join('\n')});}
        const items=[...written].filter(([,w])=>w.original).map(([r,w])=>({key:r,role:r,text:w.original.slice(0,4000)}));let needs={};
        if(items.length)try{needs=(await needsSummary(items)).needs||{};}catch{needs={};}
        for(const [r,w] of written)if(!summary(idea,r)?.edited)m().summaries[key(idea,r)]=w.original&&!needs[r]?{text:w.original,confirmed:true,sources:w.e.sources}:{text:w.e.text,confirmed:false,sources:w.e.sources};
        d.extracted[idea.id]=hash;error='';}catch(err){error=err.message;}
      extracting.delete(idea.id);paintPanel();saveSoon();
    }
  }
  // Every change is saved shortly after it is made, against the revision it started from; a teammate's newer save is merged
  // in (mergeMindmap) and sent again. Live copies arrive through receive().
  const snapshot=x=>({method:{nodes:(x.method?.nodes||[]).map(({id,parent,text})=>({id,parent,text})),marks:{...x.method?.marks},tags:{...x.method?.tags},summaries:{...x.method?.summaries}},evidence:{...x.evidence}});
  let base=snapshot(d);
  const dirty=()=>!same(snapshot(d),base);
  function saveSoon(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>void write().catch(()=>{}),500);}
  function submission(){const input=formSubmission({...d,fields:{},extras:{},parents:{},nodeRefs:{},materials:[],links:undefined,originals:{},stage:'write'});input.preparation.method=methodPayload(d);input.preparation.ideas=ideas().filter(i=>i.text.trim()).slice(0,10).map(preparationOf).filter(i=>i.content.trim());input.expectedRevision=d.revision;return input;}
  async function write(retry=false){
    if(disposed&&!retry&&!dirty())return;if(writing){await writing.catch(()=>{});if(dirty())saveSoon();return;}if(!dirty())return;
    const sent=snapshot(d),input=submission();
    writing=(async()=>{try{const result=await options.save(input);if(result.answer.revision>d.revision){d.revision=result.answer.revision;base=sent;}error='';shared.changed?.(result.answer,result);}
      catch(err){if(!retry){const latest=await shared.pull().catch(()=>null);if(latest&&latest.revision>d.revision){receive(latest);writing=null;return write(true);}}error=err.message;paintPanel();throw err;}})();
    try{await writing;}finally{writing=null;}if(dirty())saveSoon();
  }
  function receive(latest){
    if(disposed||!latest||latest.revision<=d.revision)return;if(composing){deferred=latest;return;}
    const remote=formDraft(latest,null,agenda);remote.evidence=pages(latest);
    const theirs=snapshot(remote),mine=snapshot(d),method=mergeMindmap(base.method,mine.method,theirs.method),evidence={...theirs.evidence};
    for(const id of new Set([...Object.keys(mine.evidence),...Object.keys(base.evidence)]))if(!same(mine.evidence[id],base.evidence[id])){if(mine.evidence[id])evidence[id]=mine.evidence[id];else delete evidence[id];}
    const structure=!same(method.nodes.map(n=>[n.id,n.parent]),m().nodes.map(n=>[n.id,n.parent]));
    d.method={...m(),...method};d.evidence=evidence;d.revision=latest.revision;base=theirs;
    if(structure||!root.querySelector('[data-mm-stage]'))render(false);else{for(const n of m().nodes){const area=root.querySelector(`[data-mm-id="${CSS.escape(n.id)}"] textarea`);if(area&&area!==root.ownerDocument?.activeElement&&area.value!==n.text){area.value=n.text;fit(area);}}paintTags();}
    if(dirty())saveSoon();
  }
  const add=(parent,after)=>{if(m().nodes.length>=MINDMAP_LIMITS.nodes)return null;const n={id:uid(),parent,text:''},list=m().nodes,at=after?list.indexOf(after)+1+descendants(after).length:list.length;list.splice(at,0,n);return n;};
  const focusNode=id=>{const area=root.querySelector(`[data-mm-id="${CSS.escape(id)}"] textarea`);area?.focus({preventScroll:false});area?.scrollIntoView?.({block:'nearest',inline:'nearest'});};
  const nodeOf=el=>m().nodes.find(n=>n.id===el.closest('[data-mm-id]')?.dataset.mmId);
  const structural=focus=>{render(false);if(focus)focusNode(focus);changed();};
  root.addEventListener('click',async e=>{const el=e.target.closest('button');if(!el)return;const idea=el.dataset.idea&&m().nodes.find(n=>n.id===el.dataset.idea);
    if(el.dataset.mmMark&&idea){const r=el.dataset.mmMark,k=key(idea,r),seen=found(idea,r).length>0;m().marks[k]=present(idea,r)?(seen?'none':undefined):seen?undefined:'manual';if(!m().marks[k])delete m().marks[k];paintChecks();paintPanel();findNodes();saveSoon();return;}
    if(el.dataset.mmConfirm&&idea){const k=key(idea,el.dataset.mmConfirm),s=m().summaries[k];if(s){m().summaries[k]={...s,confirmed:!s.confirmed};paintPanel();saveSoon();}return;}
    if(el.dataset.mmRefresh){findNodes(el.dataset.mmRefresh);return;}
    if(el.dataset.mmMaterial){const target=m().nodes.find(n=>n.id===el.dataset.mmMaterial);if(!target||!addMaterial)return;const page=await addMaterial({label:t('아이디어'),content:target.text});if(page&&!disposed){(d.evidence[target.id]??=[]).push(page);d.evidence={...d.evidence};paintPanel();saveSoon();}return;}
    if(el.dataset.mmMaterialRemove!==undefined&&idea){const list=(d.evidence[idea.id]||[]).filter((_,i)=>i!==+el.dataset.mmMaterialRemove);if(list.length)d.evidence[idea.id]=list;else delete d.evidence[idea.id];paintPanel();saveSoon();return;}
    if(el.hasAttribute('data-mm-top')){const n=add(null);if(n)structural(n.id);return;}
    const n=nodeOf(el);if(!n)return;
    if(el.hasAttribute('data-mm-child')){const c=add(n.id);if(c)structural(c.id);return;}
    if(el.hasAttribute('data-mm-remove')){const gone=new Set([n.id,...descendants(n).map(x=>x.id)]);m().nodes=m().nodes.filter(x=>!gone.has(x.id));if(!m().nodes.length)m().nodes.push({id:uid(),parent:null,text:''});structural();}
  });
  root.addEventListener('input',e=>{const area=e.target;
    if(area.dataset.mmText!==undefined){const n=nodeOf(area);if(n){n.text=area.value;fit(area);layout();changed();}return;}
    if(area.dataset.mmSummary){const idea=m().nodes.find(n=>n.id===area.dataset.idea);if(idea){m().summaries[key(idea,area.dataset.mmSummary)]={text:area.value,confirmed:!!area.value.trim(),edited:true};fit(area);saveSoon();}}
  });
  root.addEventListener('compositionstart',()=>{composing=true;});
  root.addEventListener('compositionend',()=>{composing=false;if(deferred){const latest=deferred;deferred=null;setTimeout(()=>receive(latest),0);}});
  root.addEventListener('keydown',e=>{const area=e.target;if(area.dataset?.mmCenter!==undefined&&!e.isComposing&&(e.key==='Tab'&&!e.shiftKey||e.key==='Enter'&&!e.shiftKey)){e.preventDefault();const empty=ideas().find(x=>!x.text.trim()&&!children(x.id).length);if(empty){focusNode(empty.id);return;}const n=add(null);if(n)structural(n.id);return;}if(area.dataset?.mmText===undefined||e.isComposing)return;const n=nodeOf(area);if(!n)return;
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const s=add(n.parent,n);if(s)structural(s.id);return;}
    if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();const c=add(n.id);if(c)structural(c.id);return;}
    if(e.key==='Tab'&&e.shiftKey){e.preventDefault();const parent=m().nodes.find(x=>x.id===n.parent);if(!parent)return;
      // Moving up keeps its own branches; it lands right after its old parent's subtree.
      const moving=[n,...descendants(n)],list=m().nodes.filter(x=>!moving.includes(x));n.parent=parent.parent;const at=list.indexOf(parent)+1+descendants(parent).filter(x=>!moving.includes(x)).length;list.splice(at,0,...moving);m().nodes=list;structural(n.id);return;}
    if(e.key==='Backspace'&&!area.value&&!children(n.id).length&&m().nodes.length>1){e.preventDefault();const list=m().nodes,i=list.indexOf(n),prev=list[i-1];m().nodes=list.filter(x=>x!==n);structural(prev?.id);}
  });
  render();check();
  const flush=async()=>{clearTimeout(saveTimer);await write();};
  return {receive,dirty,flush,finish:async()=>{await flush();return ideas().some(ideaReady);},edit:async()=>{},ready:()=>ideas().some(ideaReady),composing:()=>composing,dispose:()=>{clearTimeout(timer);clearTimeout(saveTimer);if(dirty())void write().catch(()=>{});disposed=true;}};
}
