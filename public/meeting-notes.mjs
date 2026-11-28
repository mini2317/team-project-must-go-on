import {mountDocumentWriters,focusWriting} from './document-writer.mjs';

// 회의 문서: one page every member writes during the meeting. Typing saves on its own; a teammate's save arrives live and is
// applied when I pause. Saves from an older version merge line by line on the server (functions/text-merge.mjs).
export function mountMeetingNotes(host,{value,meetingId,save,t,esc,icon}){
 let revision=value?.meetingId===meetingId?value.revision:0,text=value?.meetingId===meetingId?value.text:'',base=text,dirty=false,timer=null,saving=null,waiting=null,error='',writers=null,disposed=false;
 function render(){
  const area=host.querySelector('textarea[data-meeting-notes]'),at=area?.documentWriter?.dom.contains(host.ownerDocument?.activeElement)?area.documentWriter.selection():null;
  writers?.dispose();
  host.innerHTML=`<section class="meeting-notes"><header class="meeting-notes-head"><h3>${icon('edit')} ${t('회의 문서')}</h3><label class="meeting-notes-upload">${icon('file')} ${t('회의록 파일 올리기')}<input type="file" data-meeting-notes-file accept=".txt,.md,.markdown,.csv,.vtt,.srt,text/plain"></label></header>${error?`<p role="alert">${esc(error)}</p>`:''}<textarea data-meeting-notes maxlength="20000" rows="6" aria-label="${t('회의 문서')}" placeholder="${t('논의한 내용, 정한 것과 그 이유, 남은 질문을 함께 적어 주세요.')}">${esc(text)}</textarea></section>`;
  writers=mountDocumentWriters(host,{t,esc,icon,selector:'textarea[data-meeting-notes]'});
  if(at)focusWriting(host.querySelector('textarea[data-meeting-notes]'),at.from,at.to);
 }
 async function flush(){
  clearTimeout(timer);timer=null;if(saving)await saving;if(!dirty)return;
  const sent=text;dirty=false;
  saving=(async()=>{try{const result=await save({meetingId,expectedRevision:revision,base,text:sent});revision=result.notes.revision;base=result.notes.text;error='';
   // The server merged a teammate's lines: show them unless I typed again meanwhile.
   if(!dirty&&result.notes.text!==text){text=result.notes.text;if(!disposed)render();}}
   catch(err){dirty=true;error=err.message;if(!disposed)render();}finally{saving=null;}})();
  return saving;
 }
 // 회의록 파일 (2026-11-28, user: "논의쪽 롤백 제대로 한 거 맞아? 파일 올리는 거 어디감?"): a minutes file written elsewhere joins the
 // shared document under its name, so the wrap-up reads it with everything else.
 host.addEventListener('change',async e=>{const input=e.target.closest?.('[data-meeting-notes-file]'),f=input?.files?.[0];if(!f)return;
  try{const body=(await f.text()).replace(/\r\n?/g,'\n').trim();if(!body)return;
   if((text.length+body.length+f.name.length+8)>20000)throw Error(t('회의 문서는 2만 자까지 담을 수 있어요. 파일을 나눠 올려 주세요.'));
   await append(`## ${f.name.replace(/\.[^.]+$/,'')}\n\n${body}`);}
  catch(err){error=err.message;render();}finally{input.value='';}});
 host.addEventListener('input',e=>{if(e.target.dataset?.meetingNotes===undefined)return;text=e.target.value;dirty=true;clearTimeout(timer);timer=setTimeout(()=>{void flush().then(()=>{if(waiting)apply(waiting);});},700);});
 function apply(next){if(disposed||next.meetingId!==meetingId||next.revision<=revision)return;if(dirty||saving){waiting=next;return;}waiting=null;revision=next.revision;base=next.text;if(next.text!==text){text=next.text;render();}}
 render();
 // The page re-renders often during a meeting; the same editor element is moved into the new page instead of rebuilt.
 const focused=()=>{const area=host.querySelector('textarea[data-meeting-notes]');return area?.documentWriter?.dom.contains(host.ownerDocument?.activeElement)?area.documentWriter.selection():null;};
 // A decision written from the 정할 것 list joins the shared document like typed text (merged line by line on save).
 const append=md=>{text=(text.trimEnd()?text.trimEnd()+'\n\n':'')+md;dirty=true;render();return flush();};
 return {host,meetingId,text:()=>text,append,dirty:()=>dirty,flush,receive:apply,focused,refocus(at){if(at)focusWriting(host.querySelector('textarea[data-meeting-notes]'),at.from,at.to);},dispose(){clearTimeout(timer);if(dirty)void flush();disposed=true;writers?.dispose();}};
}
