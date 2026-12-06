// 발표 조건 (2026-11-22, user: "슬라이드쪽에서 양식을 넣을 수 있게 하자", "kordoc같은 거 이용해서 한글을 던져줘도 잘 전달되게",
// "PPT도 디자인 레퍼런스나 발표 길이 같은 걸 같이 조절해서", "돌려받을 양식도 고르게 해서 받자"). One brief per project for each
// kind (PPT, 보고서): the file format to get back, the template the result follows, design references, and for a PPT the
// talk length and slide range. A template is read once on the server with kordoc (functions/templates.mjs) so every AI
// tool gets the same Markdown, and the original stays in the project's files for the AI to follow or fill.
import {createHash,randomBytes} from 'node:crypto';
import {error} from './workspace-common.mjs';
import {DOCUMENT_STYLES,NO_DOCUMENT_STYLE,defaultDocumentStyle} from './document-styles.mjs';

export const DECK_FORMATS={ppt:['pptx','pdf'],report:['docx','hwpx','pdf','md']};
export const TEMPLATE_TYPES={ppt:['pptx','potx','pdf'],report:['hwp','hwpx','docx','pdf']};
export const REFERENCE_TYPES=['png','jpg','jpeg','webp','pdf','pptx'];
const MAX_REFERENCES=5;
export const MAX_BRIEF_FILE=10*1024*1024;
const extOf=name=>String(name||'').toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]||'';
const text=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const int=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi?v:null;
export const briefFilePath=(path,projectId)=>typeof path==='string'&&path.length<=240&&!path.includes('..')&&
  path.startsWith(`projects/${projectId}/files/`)&&/^[\w-]+\/[^/\\\x00-\x1f]+$/.test(path.slice(`projects/${projectId}/files/`.length));
export const fileKey=path=>createHash('sha256').update(String(path)).digest('hex').slice(0,24);

// A talk of n minutes fits roughly one slide per 1~1.5 minutes.
export const suggestedSlides=minutes=>minutes?{min:Math.max(1,Math.round(minutes/1.5)),max:Math.max(1,minutes)}:null;

function fileInput(f,projectId,types,what){
  if(f==null)return null;
  if(typeof f!=='object'||!briefFilePath(f.path,projectId))error('invalid-argument',`${what} 파일을 다시 올려 주세요.`);
  const ext=extOf(f.path);
  if(!types.includes(ext))error('invalid-argument',`${what}은 ${types.map(x=>x.toUpperCase()).join(', ')} 파일만 받아요.`);
  if(f.size!=null&&!(Number.isSafeInteger(f.size)&&f.size>0&&f.size<=MAX_BRIEF_FILE))error('invalid-argument',`${what} 파일은 10MB까지예요.`);
  return {path:f.path,name:text(f.name,200)||f.path.split('/').at(-1),ext,size:f.size||null,type:text(f.type,100)};
}
function referenceInput(r,projectId){
  if(!r||typeof r!=='object')error('invalid-argument','참고 자료를 확인해 주세요.');
  if(r.url!=null){
    let url;try{url=new URL(String(r.url));}catch{error('invalid-argument','레퍼런스 링크를 확인해 주세요.');}
    if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.href.length>500)error('invalid-argument','레퍼런스 링크는 http(s) 주소만 받아요.');
    return {url:url.href,title:text(r.title,120)};
  }
  return fileInput(r,projectId,REFERENCE_TYPES,'레퍼런스');
}

// One kind's brief, checked. Fields left out keep their saved value; null clears one.
export function briefInput(kind,input,saved={},projectId){
  if(!Object.hasOwn(DECK_FORMATS,kind))error('invalid-argument','문서 종류를 확인해 주세요.');
  if(!input||typeof input!=='object')error('invalid-argument','발표 조건을 확인해 주세요.');
  const has=k=>Object.hasOwn(input,k),out={...saved};
  if(has('format')){if(!DECK_FORMATS[kind].includes(input.format))error('invalid-argument',`돌려받을 형식은 ${DECK_FORMATS[kind].join(', ')} 중 하나예요.`);out.format=input.format;}
  if(has('template'))out.template=fileInput(input.template,projectId,TEMPLATE_TYPES[kind],'양식');
  if(has('references')){
    if(!Array.isArray(input.references)||input.references.length>MAX_REFERENCES)error('invalid-argument',`레퍼런스는 ${MAX_REFERENCES}개까지예요.`);
    out.references=input.references.map(r=>referenceInput(r,projectId));
  }
  if(has('audience'))out.audience=text(input.audience,120);
  if(has('style')){
    if(input.style!=null&&input.style!==NO_DOCUMENT_STYLE&&DOCUMENT_STYLES[input.style]?.kind!==kind)error('invalid-argument','문서 종류에 맞는 기본 양식을 골라 주세요.');
    out.style=input.style||defaultDocumentStyle(kind);
  }
  if(has('note'))out.note=text(input.note,4000);
  // 시각화 (2026-12-07): draw the figures in Overleaf (LaTeX) for one consistent look.
  if(has('overleafFigures')){if(typeof input.overleafFigures!=='boolean')error('invalid-argument','시각화 설정을 확인해 주세요.');out.overleafFigures=input.overleafFigures;}
  if(kind==='ppt'){
    if(has('minutes')){if(input.minutes!=null&&!int(input.minutes,1,60))error('invalid-argument','발표 시간은 1~60분이에요.');out.minutes=input.minutes??null;}
    if(has('slides')){
      const s=input.slides;
      if(s!=null&&!(int(s.min,1,80)&&int(s.max,1,80)&&s.min<=s.max))error('invalid-argument','장 수는 1~80장, 최소가 최대보다 작거나 같아야 해요.');
      out.slides=s?{min:s.min,max:s.max}:null;
    }
    if(has('notes')){if(typeof input.notes!=='boolean')error('invalid-argument','발표자 노트 여부를 확인해 주세요.');out.notes=input.notes;}
    // 발표 대본 (2026-11-23, user: "PPT면 대본도 받을 수 있게"): the AI also writes the spoken script, returned beside the file.
    if(has('script')){if(typeof input.script!=='boolean')error('invalid-argument','발표 대본 여부를 확인해 주세요.');out.script=input.script;}
  }
  // 보고서 분량 (2026-12-07): at most N pages or N characters, or null for no limit.
  if(kind==='report'&&has('length')){
    const l=input.length,max=l?.unit==='pages'?200:200000;
    if(l!=null&&!(['pages','chars'].includes(l.unit)&&int(l.max,1,max)))error('invalid-argument','분량은 1~200쪽 또는 1~200,000자예요.');
    out.length=l?{unit:l.unit,max:l.max}:null;
  }
  if(!out.format)out.format=DECK_FORMATS[kind][0];
  if(!out.style)out.style=defaultDocumentStyle(kind);
  return out;
}

// What a request carries: the brief as it stood when the request was sent (later edits do not change a sent request).
export function briefSnapshot(kind,brief={}){
  const b=brief[kind];
  if(!b)return {style:defaultDocumentStyle(kind)};
  const slides=b.slides||null;
  return {format:b.format||DECK_FORMATS[kind][0],style:b.style===NO_DOCUMENT_STYLE?NO_DOCUMENT_STYLE:DOCUMENT_STYLES[b.style]?.kind===kind?b.style:defaultDocumentStyle(kind),...(b.template?{template:{path:b.template.path,name:b.template.name,ext:b.template.ext}}:{}),
    ...(b.references?.length?{references:b.references}:{}),...(b.audience?{audience:b.audience}:{}),...(b.note?{note:b.note}:{}),
    ...(kind==='report'&&b.length?{length:b.length}:{}),...(b.overleafFigures?{overleafFigures:true}:{}),
    ...(kind==='ppt'?{...(b.minutes?{minutes:b.minutes}:{}),...(slides?{slides}:{}),notes:!!b.notes,script:!!b.script}:{})};
}

// A link an AI can fetch a request's file from without the user's sign-in: one random key per file, valid for an hour,
// served by the mcp function (GET /mcp/file/{key}). Only its hash is stored.
export function fileLink(projectId,uid,path,now=Date.now()){
  const key=randomBytes(24).toString('hex');
  return {key,doc:`tmgo_file_links/${createHash('sha256').update(key).digest('hex')}`,data:{projectId,uid,path,expiresAt:now+3600000}};
}

// The format a returned file has to be when the request named one.
export function checkFormat(request,ext){
  const want=request?.brief?.format;
  if(want&&want!==ext)error('invalid-argument',`요청한 형식은 ${want.toUpperCase()}예요. ${want.toUpperCase()} 파일로 올려 주세요.`);
}
export async function inspectDeckFile(buffer,ext,{strict=false,countPages=false}={}){
  try{
    if(ext==='pdf'){
      if(buffer.subarray(0,5).toString()!=='%PDF-')throw Error();
      if(!countPages)return null;
      const {parsePdf}=await import('kordoc');
      const result=await parsePdf(Uint8Array.from(buffer).buffer,{ocr:false,pages:[1]});
      return result.success&&Number.isInteger(result.pageCount)?result.pageCount:null;
    }
    if(ext==='md'){
      if(new TextDecoder('utf-8',{fatal:true}).decode(buffer).includes('\0'))throw Error();
      return null;
    }
    const {default:JSZip}=await import('jszip');
    const zip=await JSZip.loadAsync(buffer),names=Object.keys(zip.files);
    if(ext==='pptx'){
      const count=names.filter(name=>/^ppt\/slides\/slide\d+\.xml$/.test(name)).length;
      if(strict&&(!count||!zip.file('ppt/presentation.xml')))throw Error();
      return count||null;
    }
    if(ext==='docx'&&!zip.file('word/document.xml')||ext==='hwpx'&&!names.some(name=>/^Contents\/section\d+\.xml$/.test(name)))throw Error();
    return null;
  }catch{
    if(strict)error('invalid-argument',`올린 파일의 내용이 ${ext.toUpperCase()} 형식과 맞는지 확인해 주세요.`);
    return null;
  }
}
