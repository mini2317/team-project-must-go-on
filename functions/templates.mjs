// 양식 읽기 (functions/deck-brief.mjs): a team's template or reference file is read once with kordoc on the server, so an AI
// without kordoc (Codex, Copilot …) gets the same Markdown, and the team sees what the template asks for. Runs in its own
// function (index.mjs templates) so kordoc loads only there. The Markdown is kept beside the project (deckFiles/{key}).
import {error,joined} from './workspace-common.mjs';
import {fileKey,briefFilePath,MAX_BRIEF_FILE} from './deck-brief.mjs';
import {MEETING_DOCUMENT_LIMIT,meetingSourceFile} from './meeting-documents.mjs';

const MAX_MARKDOWN=40000;
const preview=doc=>({markdown:doc.markdown.slice(0,6000),cut:doc.cut||doc.markdown.length>6000,fileType:doc.fileType,pages:doc.pages});
export const kordocParse=async buffer=>{const {parse}=await import('kordoc');const r=await parse(buffer,{ocr:false});
  if(!r?.success&&!r?.markdown)throw new Error(r?.error||'parse failed');return {markdown:String(r.markdown||''),fileType:r.fileType||'',pages:r.pageCount||null};};

export async function readTemplate({db,bucket,uid,input,parse=kordocParse}){
  const projectId=input?.projectId,path=input?.path;
  if(typeof projectId!=='string'||!/^[a-f\d]{32}$/.test(projectId))error('invalid-argument','프로젝트를 확인해 주세요.');
  if(!briefFilePath(path,projectId)||!/\.(hwp|hwpx|docx|pptx|potx|pdf)$/i.test(path))error('invalid-argument','읽을 파일을 확인해 주세요.');
  const ref=db.doc(`tmgo_projects/${projectId}`);joined((await ref.get()).data(),uid);
  const parsed=ref.collection('deckFiles').doc(fileKey(path)),cached=(await parsed.get()).data();
  if(cached?.markdown)return preview(cached);
  if(!bucket)error('failed-precondition','지금은 파일을 읽을 수 없어요.');
  const file=bucket.file(path),[meta]=await file.getMetadata().catch(()=>[null]);
  if(!meta)error('not-found','파일을 찾지 못했어요. 다시 올려 주세요.');
  if(!(Number(meta.size)>0&&Number(meta.size)<=MAX_BRIEF_FILE))error('invalid-argument','양식 파일은 10MB까지 읽어요.');
  const [buffer]=await file.download();
  if(buffer.length>MAX_BRIEF_FILE)error('invalid-argument','양식 파일은 10MB까지 읽어요.');
  let read;
  try{read=await parse(buffer);}catch{error('failed-precondition','이 파일은 읽지 못했어요. 다른 형식(HWPX, DOCX, PPTX, PDF)으로 저장해 올려 주세요.');}
  const markdown=read.markdown.trim(),cut=markdown.length>MAX_MARKDOWN;
  if(!markdown)error('failed-precondition','파일에서 글을 찾지 못했어요. 그림만 있는 파일은 레퍼런스로 올려 주세요.');
  const doc={path,markdown:markdown.slice(0,MAX_MARKDOWN),cut,fileType:read.fileType||'',pages:read.pages||null,by:uid,readAt:Date.now()};
  await parsed.set(doc);
  return preview(doc);
}

export async function readMeetingImport({db,bucket,uid,input,parse=kordocParse}){
 const id=input?.projectId,path=input?.path;
 if(typeof id!=='string'||!/^[a-f\d]{32}$/.test(id)||!briefFilePath(path,id)||!(/\.(pdf|docx)$/i.test(path)))error('invalid-argument','이 프로젝트의 PDF 또는 DOCX 파일을 선택해 주세요.');
 const ref=db.doc(`tmgo_projects/${id}`),check=async()=>{const project=(await ref.get()).data();joined(project,uid);if(!input.meetingId||project.openingMeeting?.phase!=='active'||project.openingMeeting.id!==input.meetingId)error('failed-precondition','진행 중인 회의를 확인해 주세요.');};
 await check();
 const saved=ref.collection('meetingImports').doc(fileKey(path)),cached=(await saved.get()).data();
 if(cached?.markdown){await check();return cached;}
 if(!bucket)error('failed-precondition','지금은 파일을 읽을 수 없어요.');
 const file=bucket.file(path),[meta]=await file.getMetadata().catch(()=>[null]);
 if(!meta)error('not-found','파일을 찾지 못했어요. 다시 올려 주세요.');
 const size=Number(meta.size);if(!(size>0&&size<=MAX_BRIEF_FILE))error('invalid-argument','회의록 파일은 10MB까지 가져올 수 있어요.');
 const [buffer]=await file.download();if(buffer.length>MAX_BRIEF_FILE)error('invalid-argument','회의록 파일은 10MB까지 가져올 수 있어요.');
 if(/\.pdf$/i.test(path)&&buffer.subarray(0,5).toString()!=='%PDF-')error('failed-precondition','올바른 PDF 파일을 선택해 주세요.');
 if(/\.docx$/i.test(path)){
  try{const {default:JSZip}=await import('jszip'),zip=await JSZip.loadAsync(buffer),entries=Object.values(zip.files);if(!zip.file('word/document.xml')||entries.length>2000||entries.reduce((sum,e)=>sum+(e._data?.uncompressedSize||0),0)>64*1024*1024)throw Error();}
  catch{error('failed-precondition','DOCX 파일을 읽지 못했어요. 암호를 해제하거나 다시 저장해 주세요.');}
 }
 let read;try{read=await parse(buffer);}catch{error('failed-precondition','회의록을 읽지 못했어요. 암호를 해제하거나 PDF 또는 DOCX로 다시 저장해 주세요.');}
 const markdown=String(read.markdown||'').trim();
 if(!markdown)error('failed-precondition','파일에서 글을 찾지 못했어요. 스캔한 PDF는 글자를 선택할 수 있는 PDF로 변환한 뒤 가져와 주세요.');
 if(markdown.length>MEETING_DOCUMENT_LIMIT)error('failed-precondition','회의 문서는 합계 20,000자까지 담을 수 있어요. 필요한 부분만 문서로 저장해 다시 가져와 주세요.');
 await check();
 const result={markdown,fileType:read.fileType||'',pages:read.pages||null,sourceFile:meetingSourceFile({path,name:input.name,size},id)};
 await saved.set(result);return result;
}
