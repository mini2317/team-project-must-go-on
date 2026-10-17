export function attachment(value) {
  if(value==null||value==='')return null;
  if(typeof value==='string'){try{value=JSON.parse(value);}catch{throw new Error('첨부 파일 정보가 올바르지 않습니다.');}}
  if(!value||typeof value.id!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(value.id)||typeof value.name!=='string'||!value.name.trim()||value.name.length>255||!['pdf','text'].includes(value.kind))throw new Error('첨부 파일 정보가 올바르지 않습니다.');
  return {id:value.id,name:value.name,kind:value.kind};
}
export const FILE_LIMIT=10*1024*1024;
const TEXT_LIMIT=200000;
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
export async function readEvidenceFile(file,loadPdf=()=>import('./pdf.min.mjs')) {
  const kind=/\.pdf$/i.test(file.name)?'pdf':/\.(txt|md)$/i.test(file.name)?'text':null;
  if(!kind)throw new Error('텍스트가 있는 PDF 또는 UTF-8 TXT·MD 파일을 선택해 주세요.');
  if(!file.size||file.size>FILE_LIMIT||file.name.length>255)throw new Error('비어 있지 않은 10MB 이하 파일을 선택해 주세요.');
  const data=new Uint8Array(await file.arrayBuffer());let pages=[];
  if(kind==='text'){
    try{pages=[new TextDecoder('utf-8',{fatal:true}).decode(data)];}catch{throw new Error('UTF-8로 저장한 텍스트 파일을 선택해 주세요.');}
  }else{
    const pdfjs=await loadPdf();
    pdfjs.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.min.mjs',import.meta.url).href;
    const task=pdfjs.getDocument({data,cMapUrl:new URL('./cmaps/',import.meta.url).href,cMapPacked:true,isEvalSupported:false,useWasm:false,disableFontFace:true,useSystemFonts:false});
    try{
      const pdf=await task.promise;
      if(pdf.numPages>100)throw new Error('PDF는 100쪽까지 읽을 수 있습니다. 필요한 쪽만 별도 파일로 저장해 주세요.');
      let length=0;
      for(let i=1;i<=pdf.numPages;i++){
        const page=await pdf.getPage(i),content=await page.getTextContent();
        // shortcut: 추출 순서를 따른다. 표·다단 편집을 지원할 때 위치 기반 복원을 추가한다.
        const text=content.items.filter(item=>typeof item.str==='string').map(item=>item.str+(item.hasEOL?'\n':' ')).join('');
        pages.push(text);length+=text.length;page.cleanup();
        if(length>TEXT_LIMIT)throw new Error('텍스트는 20만 자까지 읽을 수 있습니다. 필요한 부분만 별도 파일로 저장해 주세요.');
      }
    }catch(error){
      if(error.name==='PasswordException')throw new Error('암호를 해제한 PDF를 선택해 주세요.');
      if(error.name==='InvalidPDFException')throw new Error('PDF를 읽지 못했습니다. 파일을 확인해 주세요.');
      throw error;
    }finally{await task.destroy();}
  }
  if(pages.join('').length>TEXT_LIMIT)throw new Error('텍스트는 20만 자까지 읽을 수 있습니다.');
  if(!pages.some(text=>text.trim()))throw new Error('선택할 텍스트가 없습니다. 스캔 PDF의 글자 인식(OCR)은 지원하지 않습니다.');
  return {id:crypto.randomUUID(),name:file.name,kind,pages,blob:file};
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
