export function attachment(value) {
  if(value==null||value==='')return null;
  if(typeof value==='string'){try{value=JSON.parse(value);}catch{throw new Error('첨부 파일 정보가 올바르지 않습니다.');}}
  if(!value||typeof value.id!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(value.id)||typeof value.name!=='string'||!value.name.trim()||value.name.length>255||!['pdf','text','file'].includes(value.kind)||value.size!==undefined&&(!Number.isSafeInteger(value.size)||value.size<1||value.size>FILE_LIMIT))throw new Error('첨부 파일 정보가 올바르지 않습니다.');
  return {id:value.id,name:value.name,kind:value.kind,...(value.size===undefined?{}:{size:value.size})};
}
export const FILE_LIMIT=10*1024*1024;
const TEXT_LIMIT=200000;
export function prepareAttachment(file) {
  if(!file.size||file.size>FILE_LIMIT)throw new Error('비어 있지 않은 10MB 이하 파일을 선택해 주세요.');
  return {...attachment({id:crypto.randomUUID(),name:file.name,size:file.size,kind:/\.pdf$/i.test(file.name)?'pdf':/\.(txt|md)$/i.test(file.name)?'text':'file'}),blob:file};
}
export function sourceUrl(value) {
  try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.href:null;}catch{return null;}
}
export function evidenceSources(node) {
  if(Array.isArray(node.sources))return node.sources;
  const sources=[],file=node.attachment||node.sourceFile;
  if(file)sources.push({id:`file-${file.id}`,type:'file',file:attachment(file)});
  if(node.sourceExcerpt)sources.push({id:'legacy-quote',type:'quote',text:node.sourceExcerpt,reference:node.sourceRef||''});
  else if(node.sourceRef&&node.sourceRef!==file?.name)sources.push(sourceUrl(node.sourceRef)?{id:'legacy-url',type:'url',url:node.sourceRef}:{id:'legacy-quote',type:'quote',text:node.sourceRef,reference:''});
  return sources;
}
export function validateSources(value,complete=false) {
  if(!Array.isArray(value)||value.length>30)throw new Error('출처는 근거 하나에 30개까지 추가할 수 있습니다.');
  const ids=new Set(),string=(v,max)=>{if(typeof v!=='string'||v.length>max)throw new Error(`출처 내용은 ${max}자 이내로 입력해 주세요.`);return v;};
  return value.map(s=>{
    if(!s||typeof s.id!=='string'||!/^[-a-zA-Z0-9]{1,100}$/.test(s.id)||ids.has(s.id))throw new Error('출처 정보가 올바르지 않습니다.');
    ids.add(s.id);
    if(s.type==='file'){const file=attachment(s.file);if(!file)throw new Error('첨부 파일이 없습니다.');return {id:s.id,type:'file',file};}
    if(s.type==='url'){const url=string(s.url,2000);if(complete&&!sourceUrl(url))throw new Error('URL은 https:// 또는 http://로 시작하는 주소를 입력해 주세요.');return {id:s.id,type:'url',url};}
    if(s.type==='quote'){const text=string(s.text,10000),reference=string(s.reference,2000);if(complete&&!text.trim())throw new Error('인용문을 입력하거나 빈 출처를 빼 주세요.');return {id:s.id,type:'quote',text,reference};}
    throw new Error('파일·URL·인용문 중 하나로 출처를 추가해 주세요.');
  });
}
export function citation(value,excerpt) {
  if(value===null||value===undefined||value==='')return null;
  let c=value;
  if(typeof c==='string'){try{c=JSON.parse(c);}catch{throw new Error('파일 인용 정보가 올바르지 않습니다.');}}
  if(!c||typeof c.id!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(c.id)||typeof c.name!=='string'||!c.name.trim()||c.name.length>255||!['pdf','text'].includes(c.kind)||![c.page,c.start,c.end].every(Number.isSafeInteger)||c.page<1||c.page>100||c.start<0||c.end<=c.start||c.end>TEXT_LIMIT||typeof excerpt!=='string'||!excerpt.trim()||excerpt.length>4000||c.end-c.start!==excerpt.length)throw new Error('파일의 인용 범위를 다시 선택해 주세요.');
  return {id:c.id,name:c.name,kind:c.kind,page:c.page,start:c.start,end:c.end};
}
export function originalOffset(text,position) {
  let visible=0,offset=0;
  while(visible<position&&offset<text.length){if(text[offset]==='\r'&&text[offset+1]==='\n')offset++;offset++;visible++;}
  if(!Number.isSafeInteger(position)||position<0||visible!==position)throw new Error('인용 범위를 다시 선택해 주세요.');
  return offset;
}
export function quoteFrom(file,page,start,end) {
  const text=file.pages[page-1];
  if(typeof text!=='string'||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end>text.length)throw new Error('인용할 원문 범위를 선택해 주세요.');
  const excerpt=text.slice(start,end),sourceFile=citation({...file,page,start,end},excerpt);
  return {sourceFile,sourceExcerpt:excerpt,sourceRef:`${file.name} · ${file.kind==='pdf'?page+'쪽':'문자 '+(start+1)+'–'+end}`};
}
async function fileStore(mode,operation) {
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('teamflow.evidence',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('files',{keyPath:'id'});
    open.onerror=()=>reject(new Error('파일 보관함을 열지 못했습니다. 브라우저 저장 설정을 확인해 주세요.'));
    open.onblocked=()=>reject(new Error('다른 탭에서 파일 보관함을 사용하고 있습니다. 잠시 후 다시 시도해 주세요.'));
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('files',mode);let result;
      const request=operation(tx.objectStore('files'));request.onsuccess=()=>{result=request.result;};
      tx.oncomplete=()=>{db.close();resolve(result);};
      tx.onabort=tx.onerror=()=>{db.close();reject(new Error('파일을 저장하거나 읽지 못했습니다. 브라우저 저장 공간과 설정을 확인해 주세요.'));};
    };
  });
}
export const storeEvidenceFile=file=>fileStore('readwrite',store=>store.put(file));
export async function getEvidenceFile(id) {
  const file=await fileStore('readonly',store=>store.get(id));
  if(!file)throw new Error('이 브라우저에 원본 파일이 없습니다. 파일을 다시 첨부해 주세요. 인용문은 그대로 보존되어 있습니다.');
  return file;
}
