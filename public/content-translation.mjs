// Only read-only content is translated; forms, identities, URLs, code, export text and saved data remain original.
const SELECTORS=['.cloud-map-node>strong','.agenda-start>p','.agenda-question','.agenda-constraints li','.agenda-queue-list article>div>p','.agenda-memos li','[data-content-text]','.future-details p','.agenda-context p','.linked-node>span','.source-uses button>span','.agenda-queue-list article>div>strong','.slide-node>p','.slide-thumbnail>strong','.slide-thumbnail>span:not(.slide-peer-dots)','.slide-pick-content','.slide-pick-context','.material-note','.material-description','.material-view blockquote p','.material-view blockquote cite','.material-desc','.source-preview-detail','.library-detail h3','.source-row-title>strong','.material-source strong','.node-asset-quote','.node-support-title','.node-evidence header>strong','.source-use-statement','.record-question-source','.minutes-proposal p','.minutes-memo p','.minutes-reason p','.history-inspector p','.markdown-preview p','.markdown-preview li','.markdown-body p','.markdown-body li','.markdown-body h2','.markdown-body h3','.schedule-title','.schedule-condition p'].join(',');
const scripts={ko:/[\uac00-\ud7a3]/,ja:/[\u3040-\u30ff]/,zh:/[\u4e00-\u9fff]/};
// Text already written in the reader's language is left alone (a cheap script check, not a language model).
export function alreadyIn(text,language){const letters=text.replace(/[\s\d\p{P}\p{S}]/gu,'');if(!letters)return true;if(language==='ko')return scripts.ko.test(letters);if(language==='ja')return scripts.ja.test(letters);if(language==='zh')return scripts.zh.test(letters)&&!scripts.ja.test(letters)&&!scripts.ko.test(letters);return !scripts.ko.test(letters)&&!scripts.ja.test(letters)&&!scripts.zh.test(letters);}
export function translationBatches(texts){const batches=[];let batch=[],size=0;for(const text of [...new Set(texts)]){if(!text.trim()||text.length>5000)continue;if(batch.length===30||size+text.length>8000){batches.push(batch);batch=[];size=0;}batch.push(text);size+=text.length;}if(batch.length)batches.push(batch);return batches;}
// Generated prose mixes localized labels with user content. Translate the known content independently.
export function translationParts(text,fragments=[]){
 const parts=[];let at=0;
 while(at<text.length){let found=-1,value='';for(const fragment of fragments){if(fragment.length<6)continue;const i=text.indexOf(fragment,at);if(i>=0&&(found<0||i<found||i===found&&fragment.length>value.length)){found=i;value=fragment;}}
  if(found<0)break;if(found>at)parts.push({text:text.slice(at,found),translate:false});parts.push({text:value,translate:true});at=found+value.length;
 }
 if(!parts.length)return [{text,translate:true}];if(at<text.length)parts.push({text:text.slice(at),translate:false});return parts;
}
export function mountContentTranslation(root,{context,translate,changed=()=>{},failed=()=>{},busy=()=>{}}){
 const doc=root?.ownerDocument;if(!doc?.createTreeWalker||!globalThis.MutationObserver)return {refresh(){},clear(){},dispose(){}};
 const originals=new WeakMap(),tracked=new Set(),cache=new Map();let generation=0,cacheEpoch=0,timer,frame,disposed=false,running=false;
 const raf=globalThis.requestAnimationFrame||((fn)=>setTimeout(fn,0)),cancelFrame=globalThis.cancelAnimationFrame||clearTimeout;
 const key=(c,text)=>c.projectId+'\0'+c.language+'\0'+text;
 const source=node=>originals.get(node)??node.nodeValue;
 const observer=new MutationObserver(()=>schedule());
 function observe(){if(!disposed)observer.observe(root,{subtree:true,childList:true,characterData:true});}
 // Names (people, projects) keep their original; the translation is shown beside it from data-translation (D212).
 const asides=()=>[...(root.querySelectorAll('[data-translate-aside]')||[])].filter(el=>el?.dataset&&el.isConnected&&el.getClientRects?.().length);
 const asideText=el=>(el.dataset.translateAside||el.textContent||'').trim();
 function restore(){observer.disconnect();for(const el of root.querySelectorAll('[data-translation]')||[])if(el?.dataset)delete el.dataset.translation;let edited=false;for(const n of tracked)if(n.isConnected&&n.nodeValue!==source(n)){n.nodeValue=source(n);edited=true;}tracked.clear();observe();if(edited)changed(false);}
 function visible(el,seen){if(seen.has(el))return seen.get(el);const r=el.getBoundingClientRect(),value= r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth&&!el.closest('form,dialog,pre,code,[contenteditable],[hidden],[data-preview-map],[data-preparation-preview],[data-local-only]');seen.set(el,value);return value;}
 function nodes(){const set=new Set(),seen=new Map();for(const el of root.querySelectorAll(SELECTORS)){if(!visible(el,seen))continue;const walker=doc.createTreeWalker(el,4);let n;while(n=walker.nextNode()){if(!visible(n.parentElement,seen))continue;const text=source(n);if(!text?.trim()||!/[\p{L}]/u.test(text)||/^\s*(https?:\/\/|[^\s@]+@|(?:[\w-]+\.)+[a-z]{2,}(?:\/\S*)?\s*$)/i.test(text)||n.parentElement?.closest('button[data-copy],code,pre,textarea,input'))continue;if(!originals.has(n))originals.set(n,text);set.add(n);}}return [...set];}
 function apply(list,c){observer.disconnect();for(const el of asides()){const text=asideText(el),value=text&&!alreadyIn(text,c.language)?cache.get(key(c,text)):undefined;if(value&&value.trim()!==text){if(el.dataset.translation!==value)el.dataset.translation=value;}else if(el.dataset.translation)delete el.dataset.translation;}for(const n of tracked)if(!n.isConnected)tracked.delete(n);let edited=false;for(const n of list){if(!n.isConnected)continue;const text=translationParts(source(n),c.fragments).map(p=>p.translate?cache.get(key(c,p.text))??p.text:p.text).join('');if(n.nodeValue!==text){n.nodeValue=text;tracked.add(n);edited=true;}}observe();if(edited)changed(true);}
 async function run(list,c,mark){
  if(disposed||running||mark!==generation||!c.enabled||!c.projectId)return;
  const session=cacheEpoch,batches=translationBatches([...list.flatMap(n=>translationParts(source(n),c.fragments).filter(p=>p.translate).map(p=>p.text)),...asides().map(asideText).filter(t=>t&&!alreadyIn(t,c.language))].filter(t=>!cache.has(key(c,t))));if(!batches.length)return;
  running=true;busy(true);
  try{for(const texts of batches){if(mark!==generation||!context().enabled)break;const result=await translate({projectId:c.projectId,language:c.language,texts});if(session!==cacheEpoch||disposed)break;if(!Array.isArray(result.texts)||result.texts.length!==texts.length)throw Error('Invalid translation');for(let i=0;i<texts.length;i++)cache.set(key(c,texts[i]),result.texts[i]);while(cache.size>300)cache.delete(cache.keys().next().value);if(mark===generation)apply(list,c);}}
  catch(error){if(mark===generation){restore();failed(error);}}
  finally{running=false;busy(false);if(context().enabled)schedule();}
 }
 // Paint navigation first; cached content can render even while another tab's request is in flight.
 function schedule(){if(disposed||frame!==undefined)return;frame=raf(()=>{frame=undefined;const c=context();if(!c.enabled||!c.projectId)return;const list=nodes();apply(list,c);clearTimeout(timer);const mark=generation;timer=setTimeout(()=>run(list,c,mark),180);});}
 const scrolled=()=>{if(context().enabled)schedule();};root.addEventListener('scroll',scrolled,true);globalThis.addEventListener?.('resize',scrolled);observe();
 return {refresh(){generation++;if(!context().enabled)restore();else schedule();},clear(){generation++;cacheEpoch++;cache.clear();restore();},dispose(){disposed=true;generation++;cacheEpoch++;clearTimeout(timer);if(frame!==undefined)cancelFrame(frame);observer.disconnect();root.removeEventListener('scroll',scrolled,true);globalThis.removeEventListener?.('resize',scrolled);restore();observer.disconnect();}};
}
