// Only read-only content is translated; forms, identities, URLs, code, export text and saved data remain original.
const SELECTORS=['.cloud-map-node>strong','.agenda-start>p','.agenda-question','.agenda-constraints li','.agenda-queue-list article>div>p','.agenda-memos li','[data-content-text]','.future-details p','.agenda-context p','.linked-node>span','.source-uses button>span','.agenda-queue-list article>div>strong','.slide-node>p','.slide-pick-content','.slide-pick-context','.material-note','.material-description','.material-view blockquote p','.material-view blockquote cite','.material-desc','.source-preview-detail','.library-detail h3','.source-row-title>strong','.material-source strong','.node-asset-quote','.node-support-title','.node-evidence header>strong','.source-use-statement','.record-question-source','.minutes-proposal p','.minutes-memo p','.minutes-reason p','.history-inspector p','.markdown-preview p','.markdown-preview li','.markdown-body p','.markdown-body li','.markdown-body h2','.markdown-body h3','.schedule-title','.schedule-condition p'].join(',');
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
 const originals=new WeakMap(),tracked=new Set(),cache=new Map();let generation=0,timer,disposed=false,running=false;
 const key=(c,text)=>c.projectId+'\0'+c.language+'\0'+text;
 const source=node=>originals.get(node)??node.nodeValue;
 const observer=new MutationObserver(()=>schedule());
 function observe(){if(!disposed)observer.observe(root,{subtree:true,childList:true,characterData:true});}
 function restore(){observer.disconnect();let edited=false;for(const n of tracked)if(n.isConnected&&n.nodeValue!==source(n)){n.nodeValue=source(n);edited=true;}tracked.clear();observe();if(edited)changed(false);}
 function visible(el){const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth&&!el.closest('form,dialog,pre,code,[hidden],[data-preview-map],[data-preparation-preview]');}
 function nodes(){const set=new Set();for(const el of root.querySelectorAll(SELECTORS)){if(!visible(el))continue;const walker=doc.createTreeWalker(el,4);let n;while(n=walker.nextNode()){if(!visible(n.parentElement))continue;const text=source(n);if(!text?.trim()||!/[\p{L}]/u.test(text)||/^\s*(https?:\/\/|[^\s@]+@|(?:[\w-]+\.)+[a-z]{2,}(?:\/\S*)?\s*$)/i.test(text)||n.parentElement?.closest('button[data-copy],code,pre,textarea,input'))continue;if(!originals.has(n))originals.set(n,text);set.add(n);}}return [...set];}
 function apply(list,c){observer.disconnect();let edited=false;for(const n of list){if(!n.isConnected)continue;const text=translationParts(source(n),c.fragments).map(p=>p.translate?cache.get(key(c,p.text))??p.text:p.text).join('');if(n.nodeValue!==text){n.nodeValue=text;tracked.add(n);edited=true;}}observe();if(edited)changed(true);}
 async function run(){
  if(disposed||running)return;const c=context();if(!c.enabled||!c.projectId)return;
  const mark=generation,list=nodes();apply(list,c);const batches=translationBatches(list.flatMap(n=>translationParts(source(n),c.fragments).filter(p=>p.translate).map(p=>p.text)).filter(t=>!cache.has(key(c,t))));if(!batches.length)return;
  running=true;busy(true);
  try{for(const texts of batches){if(mark!==generation||!context().enabled)break;const result=await translate({projectId:c.projectId,language:c.language,texts});if(mark!==generation)break;if(!Array.isArray(result.texts)||result.texts.length!==texts.length)throw Error('Invalid translation');for(let i=0;i<texts.length;i++)cache.set(key(c,texts[i]),result.texts[i]);while(cache.size>300)cache.delete(cache.keys().next().value);apply(list,c);}}
  catch(error){if(mark===generation){restore();failed(error);}}
  finally{running=false;busy(false);if(mark!==generation&&context().enabled)schedule();}
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(run,180);}
 const scrolled=()=>{if(context().enabled)schedule();};root.addEventListener('scroll',scrolled,true);globalThis.addEventListener?.('resize',scrolled);observe();
 return {refresh(){generation++;restore();const c=context();if(c.enabled)apply(nodes(),c);schedule();},clear(){generation++;cache.clear();restore();},dispose(){disposed=true;generation++;clearTimeout(timer);observer.disconnect();root.removeEventListener('scroll',scrolled,true);globalThis.removeEventListener?.('resize',scrolled);restore();observer.disconnect();}};
}
