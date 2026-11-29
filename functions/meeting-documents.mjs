import {mergeText} from './text-merge.mjs';
export const MEETING_DOCUMENT_LIMIT=20000;
export const MEETING_FILE_ACCEPT='.pdf,.docx,.txt,.md,.markdown,.csv,.vtt,.srt';
export function meetingSourceFile(file,projectId){
 if(!file||typeof file!=='object'||typeof projectId!=='string'||!/^[a-f\d]{32}$/.test(projectId))throw Error('회의록 원본 파일을 확인해 주세요.');
 const prefix=`projects/${projectId}/files/`,path=file.path;
 if(typeof path!=='string'||path.length>240||!path.startsWith(prefix)||path.includes('..')||!/^[\w-]+\/[^/\\\x00-\x1f]+$/.test(path.slice(prefix.length))||!(/\.(pdf|docx)$/i.test(path)))throw Error('이 프로젝트의 PDF 또는 DOCX 파일을 선택해 주세요.');
 if(!Number.isSafeInteger(file.size)||file.size<1||file.size>10*1024*1024)throw Error('회의록 파일은 10MB까지 가져올 수 있어요.');
 return {path,name:String(file.name||path.split('/').at(-1)).slice(0,200),size:file.size,type:/\.pdf$/i.test(path)?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
}
export const meetingDocuments=notes=>notes?.documents||(notes?.removedDocuments?.length?[]:[{id:'main',title:'회의 메모',text:notes?.text||'',revision:notes?.revision||0,source:'manual'}]);
export const documentText=documents=>documents.length===1?documents[0].text:documents.map(d=>`## ${d.title}\n\n${d.text}`).join('\n\n');
export function documentSources(notes,quote){return quote?meetingDocuments(notes).filter(d=>d.text.includes(quote)).map(d=>({id:d.id,title:d.title,revision:d.revision,quote})):[];}
export function changeDocument(notes,input){
 const docs=structuredClone(meetingDocuments(notes)),old=docs.find(d=>d.id===input.documentId);
 if(!['add','edit','remove'].includes(input.op)||typeof input.documentId!=='string'||['__proto__','constructor','prototype'].includes(input.documentId)||!/^[\w-]{1,80}$/.test(input.documentId))throw Error('문서와 동작을 확인해 주세요.');
 if(input.op==='add'){
  if(old)throw Error('이미 추가된 문서예요.');if(docs.length>=20)throw Error('문서는 20개까지 추가할 수 있어요.');
  if(typeof input.title!=='string'||!input.title.trim()||input.title.length>120||typeof input.text!=='string'||!['manual','file','notion'].includes(input.source))throw Error('문서 제목과 내용을 확인해 주세요.');
  if(input.sourceFile&&input.source!=='file')throw Error('회의록 파일의 출처를 확인해 주세요.');
  docs.push({id:input.documentId,title:input.title.trim(),text:input.text,revision:1,source:input.source,...(input.sourceFile?{sourceFile:meetingSourceFile(input.sourceFile,input.projectId)}:{})});
 }else{
  if(!old)throw Error('다른 팀원이 문서를 제거했어요.');
  if(!Number.isSafeInteger(input.documentRevision)||input.documentRevision<0)throw Error('문서 버전을 확인해 주세요.');
  if(input.op==='remove'){if(old.revision!==input.documentRevision)throw Error('문서가 수정됐어요. 다시 확인해 주세요.');docs.splice(docs.indexOf(old),1);}
  else{
   if(typeof input.text!=='string'||typeof input.base!=='string'||input.text.length>20000||input.base.length>20000)throw Error('문서 내용을 확인해 주세요.');
   if(input.title!==undefined&&(typeof input.title!=='string'||!input.title.trim()||input.title.length>120))throw Error('문서 제목을 확인해 주세요.');
   if(input.title!==undefined&&old.revision!==input.documentRevision&&input.title!==old.title)throw Error('문서 제목이 바뀌었어요. 다시 확인해 주세요.');
   old.text=old.revision===input.documentRevision?input.text:mergeText(input.base,input.text,old.text);old.title=input.title?.trim()||old.title;old.revision++;
  }
 }
 const text=documentText(docs);if(text.length>20000)throw Error('회의 문서는 합계 20,000자까지 담을 수 있어요.');
 return {...notes,documents:docs,text,revision:(notes.revision||0)+1,...(input.op==='remove'?{removedDocuments:[...(notes.removedDocuments||[]),old]}:{})};
}
