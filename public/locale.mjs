// Dictionaries are compiled from public/locales/*.json by the build.
const dictionaries=__LOCALE_DICTIONARIES__;
export const LANGUAGES=[{id:'ko',label:'한국어'},{id:'en',label:'English'},{id:'zh',label:'中文'},{id:'ja',label:'日本語'}];
let current='ko';
try {const saved=globalThis.localStorage?.getItem('teamflow.language');if(LANGUAGES.some(item=>item.id===saved))current=saved;}catch{}
const listeners=new Set();
export const language=()=>current;
export function t(text,values={}){text=String(text??'');const normalized=text.replaceAll('·','/');if(Object.hasOwn(dictionaries.ko,normalized))text=normalized;return (dictionaries[current]?.[text]||text).replace(/\{(\w+)\}/g,(_,key)=>String(values[key]??''));}
export const timeLabel=value=>new Date(value).toLocaleTimeString({ko:'ko-KR',en:'en-US',zh:'zh-CN',ja:'ja-JP'}[current],{hour:'2-digit',minute:'2-digit'});
export const dateLabel=value=>new Date(value).toLocaleDateString({ko:'ko-KR',en:'en-US',zh:'zh-CN',ja:'ja-JP'}[current],{year:'numeric',month:'short',day:'numeric'});
export function setLanguage(value,{persist=true}={}){
  if(!LANGUAGES.some(item=>item.id===value))return;
  if(persist)try{globalThis.localStorage?.setItem('teamflow.language',value);}catch{}
  if(current===value)return;
  current=value;
  for(const listener of listeners)listener();
}
export function watchLanguage(listener){listeners.add(listener);return()=>listeners.delete(listener);}
