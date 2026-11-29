// Keeps decoded static images and fetched Storage object URLs in memory across tab switches.
const objectUrls=new Map(),resolvedObjectUrls=new Map(),warmImages=new Map();

export function warmImage(url){
  if(!url||typeof Image==='undefined'||warmImages.has(url))return;
  const img=new Image();img.decoding='async';img.src=url;img.decode?.().catch(()=>{});warmImages.set(url,img);
}

export function cachedProjectFileUrl(path){
  return resolvedObjectUrls.get(path)||'';
}

export function cachedProjectFile(path,loader){
  if(!objectUrls.has(path)){
    objectUrls.set(path,Promise.resolve().then(()=>loader(path)).then(url=>{
      if(url){resolvedObjectUrls.set(path,url);warmImage(url);}
      return url;
    }).catch(error=>{objectUrls.delete(path);throw error;}));
  }
  return objectUrls.get(path);
}

export function preloadStaticImages(urls=[]){
  for(const url of urls)if(url)warmImage(url);
}

export async function preloadProjectFiles(paths=[],{concurrency=4,load}={}){
  if(typeof load!=='function')return;
  const queue=[...new Set((paths||[]).filter(p=>typeof p==='string'&&p&&!objectUrls.has(p)))];
  if(!queue.length)return;
  const worker=async()=>{while(queue.length){const path=queue.shift();try{await load(path);}catch{}}};
  await Promise.all(Array.from({length:Math.min(concurrency,queue.length)},worker));
}

const listOf=v=>Array.isArray(v)?v:v&&typeof v==='object'?Object.values(v):[];
export function collectProjectImagePaths(opening){
  const paths=new Set();
  const scanBlocks=blocks=>{for(const b of listOf(blocks))if(b?.kind==='image'&&typeof b.file?.path==='string'&&b.file.path)paths.add(b.file.path);};
  const scanMaterial=m=>{if(!m)return;scanBlocks(m.blocks);for(const page of listOf(m.pages))scanBlocks(page?.blocks);};
  const scanNode=n=>{if(!n)return;scanMaterial(n.material);for(const ev of listOf(n.evidence))scanMaterial(ev?.material);};
  for(const s of listOf(opening?.resources))scanMaterial(s?.material);
  for(const n of listOf(opening?.map?.nodes))scanNode(n);
  for(const s of listOf(opening?.map?.resources))scanMaterial(s?.material);
  for(const a of [...listOf(opening?.preparations),...listOf(opening?.proposals),...listOf(opening?.collaborations)])for(const m of listOf(a?.preparation?.materials))scanMaterial(m);
  for(const c of listOf(opening?.meeting?.candidates))for(const m of listOf(c?.preparation?.materials))scanMaterial(m);
  for(const h of listOf(opening?.history))for(const n of listOf(h?.nodes))scanNode(n);
  return [...paths];
}
