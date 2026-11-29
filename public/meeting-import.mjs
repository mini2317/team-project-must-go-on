import {MEETING_DOCUMENT_LIMIT,MEETING_FILE_ACCEPT} from '../functions/meeting-documents.mjs';
export {MEETING_FILE_ACCEPT};
export async function readMeetingFile(file,{readDocument,t=x=>x}={}){
 if(!Number.isSafeInteger(file?.size)||file.size<1||file.size>10*1024*1024)throw Error(t('회의록 파일은 10MB까지 가져올 수 있어요.'));
 const extension=String(file.name||'').split('.').at(-1).toLowerCase();
 if(!MEETING_FILE_ACCEPT.split(',').includes('.'+extension))throw Error(t('PDF, DOCX 또는 텍스트 회의록 파일을 선택해 주세요.'));
 let text,sourceFile;
 if(['pdf','docx'].includes(extension)){
  if(!readDocument)throw Error(t('지금은 문서 파일을 읽을 수 없어요. 잠시 뒤 다시 시도해 주세요.'));
  const result=await readDocument(file);text=result.markdown;sourceFile=result.sourceFile;
 }else text=await file.text();
 text=String(text||'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 if(!text.trim())throw Error(t('파일에서 글을 찾지 못했어요. 내용을 확인해 주세요.'));
 if(text.length>MEETING_DOCUMENT_LIMIT)throw Error(t('회의 문서는 합계 20,000자까지 담을 수 있어요. 필요한 부분만 문서로 저장해 다시 가져와 주세요.'));
 return {title:String(file.name).replace(/\.[^.]+$/,'').slice(0,120),text,...(sourceFile?{sourceFile}:{})};
}
