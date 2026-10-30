import {renderMarkdown} from './markdown-preview.mjs';
const LABELS={subject:'대상',situation:'상황',problem:'문제',method:'방법',flow:'사용 흐름',change:'변화',condition:'조건',technology:'기술',reason:'이유',data:'데이터',criterion:'판단 기준',difference:'차별점',context:'배경',next:'다음 생각'};
// How another screen names a node: its first heading, else its first sentence, without Markdown marks. Saved text is unchanged.
export function nodeTitle(text){
 const lines=String(text||'').split('\n').map(l=>l.trim()).filter(Boolean),heading=lines.find(l=>/^#{1,6}\s+\S/.test(l));
 const plain=(heading||lines[0]||'').replace(/^#{1,6}\s+|^(?:[-+*]|\d+[.)]|>)\s+/g,'').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/(\*\*|__|\*|_|`|~~)(.+?)\1/g,'$2').trim();
 const sentence=heading?plain:plain.split(/(?<=[.!?。])\s/)[0];
 return sentence.length>80?sentence.slice(0,80)+'…':sentence;
}
export const needsPreview=text=>String(text||'').length>220||String(text||'').split('\n').length>5;
export function nodeProse(text,role,{esc,attribute='',editable=false}={}){return `<div class="node-prose${needsPreview(text)?' has-preview':''}" data-node-preview-role="${esc(role||'memo')}" data-node-source-value="${esc(text||'')}"><div data-node-preview-source data-content-text ${attribute}${editable?' class="is-editable"':''}>${renderMarkdown(text||'')}</div><div data-node-preview-body hidden></div></div>`;}
export function previewMarkup(preview,source,{t,esc,attribute='',editable=false}){
 const text=(quote,tag)=>`<${tag} ${attribute} data-preview-start="${source.indexOf(quote)}"${editable?' class="is-editable"':''} data-content-text>${esc(quote)}</${tag}>`;
 return text(preview.headline,'strong')+(preview.sections?.length?`<dl>${preview.sections.map(s=>`<div><dt>${t(LABELS[s.label]||'내용')}</dt><dd>${text(s.quote,'span')}</dd></div>`).join('')}</dl>`:'');
}
// Source text remains in the DOM and in saved data. Only connected, visible reading cards request previews.
export function mountNodePreviews(root,{context,generate,t,esc,changed=()=>{}}){
 const cache=new Map(),failed=new Map(),pending=new Map();let running=0,epoch=0,disposed=false,observer;
 const current=()=>{const c=context();return c?.projectId&&c?.uid?c:null;},source=el=>el.querySelector('[data-node-preview-source]'),key=(c,el)=>JSON.stringify([c.projectId,c.uid,el.dataset.nodePreviewRole,el.dataset.nodeSourceValue||'']);
 function apply(el,preview,k){const original=source(el),body=el.querySelector('[data-node-preview-body]');if(!original||!body||!el.isConnected||el.dataset.previewApplied===k)return;el.dataset.previewApplied=k;const attribute=original.hasAttribute('data-map-text')?'data-map-text':original.hasAttribute('data-meeting-text')?'data-meeting-text':'';body.innerHTML=previewMarkup(preview,el.dataset.nodeSourceValue,{t,esc,attribute,editable:original.classList.contains('is-editable')});original.hidden=true;body.hidden=false;changed();}
 async function pump(){if(disposed||running>=2)return;const item=[...pending.entries()].find(([,v])=>!v.started);if(!item)return;const [k,task]=item,c=current();if(!c||![...task.elements].some(el=>el.isConnected)||task.c.projectId!==c.projectId||task.c.uid!==c.uid){pending.delete(k);pump();return;}
  task.started=true;running++;const mark=epoch;
  try{const result=await generate({text:task.text,role:task.role});if(mark!==epoch||disposed)return;cache.set(k,result.preview);while(cache.size>100)cache.delete(cache.keys().next().value);for(const el of task.elements)if(current()&&key(current(),el)===k)apply(el,result.preview,k);}
  catch{if(mark===epoch)failed.set(k,Date.now());}
  finally{if(pending.get(k)===task)pending.delete(k);running--;pump();}
  pump();
 }
 function enqueue(el){const c=current(),original=source(el);if(!c||!original||!needsPreview(el.dataset?.nodeSourceValue))return;const k=key(c,el);if(Date.now()-(failed.get(k)||0)<60000)return;if(cache.has(k)){if(cache.get(k))apply(el,cache.get(k),k);return;}if(!pending.has(k))pending.set(k,{c,text:el.dataset.nodeSourceValue,role:el.dataset.nodePreviewRole||'memo',elements:new Set(),started:false});pending.get(k).elements.add(el);void pump();}
 function track(el){if(!needsPreview(el.dataset?.nodeSourceValue))return;if(observer)observer.observe(el);else enqueue(el);}
 if(globalThis.IntersectionObserver)observer=new IntersectionObserver(entries=>{for(const {target,isIntersecting} of entries)if(isIntersecting){observer.unobserve(target);enqueue(target);}});
 const mutations=globalThis.MutationObserver?new MutationObserver(list=>{for(const change of list)for(const node of change.addedNodes)if(node.nodeType===1){if(node.matches?.('[data-node-preview-role]'))track(node);for(const el of node.querySelectorAll?.('[data-node-preview-role]')||[])track(el);}}):null;
 mutations?.observe(root,{childList:true,subtree:true});
 return {refresh(){for(const el of root.querySelectorAll?.('[data-node-preview-role]')||[])track(el);},clear(){epoch++;cache.clear();failed.clear();pending.clear();observer?.disconnect();},dispose(){disposed=true;epoch++;observer?.disconnect();mutations?.disconnect();cache.clear();failed.clear();pending.clear();}};
}
