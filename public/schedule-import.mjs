// PDF 일정 가져오기: reads the text of a class handout (OT, 강의계획서) in the browser and lists date candidates; nothing is
// added until the person picks them. Rules only (date patterns, lines rebuilt from text positions), no model. The file is
// not uploaded. A scanned PDF has no text to read and says so.
import {validDate} from '../functions/schedule.mjs';

const pad=n=>String(n).padStart(2,'0'),iso=(y,m,d)=>`${y}-${pad(m)}-${pad(d)}`;
const shift=(date,days)=>{const [y,m,d]=date.split('-').map(Number),t=new Date(Date.UTC(y,m-1,d+days));return iso(t.getUTCFullYear(),t.getUTCMonth()+1,t.getUTCDate());};
const todayIso=today=>iso(today.getFullYear(),today.getMonth()+1,today.getDate());

// Text pieces on one page become lines: pieces at the same height are one row (a table row too), read left to right.
export function pdfLines(items){
  const rows=[];
  for(const item of items.filter(i=>i.str?.trim())){
    const x=item.transform[4],y=item.transform[5],size=Math.abs(item.transform[3])||item.height||10;
    const row=rows.find(r=>Math.abs(r.y-y)<=Math.max(2,size*0.4));
    if(row)row.items.push({x,width:item.width||0,size,str:item.str});else rows.push({y,items:[{x,width:item.width||0,size,str:item.str}]});
  }
  return rows.sort((a,b)=>b.y-a.y).map(r=>{
    const parts=r.items.sort((a,b)=>a.x-b.x);let text='';
    // A visible gap between pieces is a space; pieces that touch are one word.
    parts.forEach((p,i)=>{const prev=parts[i-1];text+=(prev&&p.x-(prev.x+prev.width)>p.size*0.2?' ':'')+p.str;});
    return text.replace(/\s+/g,' ').trim();
  }).filter(Boolean);
}

const WEEKDAY=String.raw`(?:\s*\(\s*[월화수목금토일]\s*\)|\s*[월화수목금토일]요일)?`;
const PATTERNS=[
  // 2026.10.24, 2026-10-24, 2026/10/24, 2026년 10월 24일
  {re:new RegExp(String.raw`(\d{4})\s*(?:[.\-/]|년)\s*(\d{1,2})\s*(?:[.\-/]|월)\s*(\d{1,2})\s*(?:일|\.)?`+WEEKDAY,'g'),parts:m=>[+m[1],+m[2],+m[3]]},
  // 10월 24일
  {re:new RegExp(String.raw`(\d{1,2})\s*월\s*(\d{1,2})\s*일`+WEEKDAY,'g'),parts:m=>[null,+m[1],+m[2]]},
  // 10/24, and 10.24 only when a weekday or a closing dot follows (so 3.5점 is not a date)
  {re:new RegExp(String.raw`(?<![\d.])(\d{1,2})\s*/\s*(\d{1,2})(?![\d/])`+WEEKDAY,'g'),parts:m=>[null,+m[1],+m[2]]},
  {re:new RegExp(String.raw`(?<![\d.])(\d{1,2})\.(\d{1,2})(?:\.|(?=\s*\(\s*[월화수목금토일]\s*\)))`+WEEKDAY,'g'),parts:m=>[null,+m[1],+m[2]]},
];
const WEEK=/(?<!\d)(\d{1,2})\s*주\s*차?(?![가-힣])/g;

// A date with no year takes the year that puts it no more than four months behind today (a December handout's January is next year).
function resolve([y,m,d],today){
  if(y)return validDate(iso(y,m,d))?iso(y,m,d):null;
  for(const year of [today.getFullYear(),today.getFullYear()+1]){
    const date=iso(year,m,d);if(!validDate(date))continue;
    if(year===today.getFullYear()+1||shift(date,120)>=todayIso(today))return date;
  }
  return null;
}

// One candidate per date (a range 10/20~10/24 keeps its start); its name is the rest of the line. A week number (8주차)
// becomes a date once the first week's start is known. Same date and name twice is listed once.
export function scheduleCandidates(pages,{today=new Date(),termStart=''}={}){
  const out=[],seen=new Set();
  pages.forEach((lines,p)=>lines.forEach((line,l)=>{
    const found=[];
    for(const {re,parts} of PATTERNS)for(const m of line.matchAll(re)){if(found.some(f=>m.index<f.end&&f.start<m.index+m[0].length))continue;const date=resolve(parts(m),today);if(date)found.push({start:m.index,end:m.index+m[0].length,date});}
    found.sort((a,b)=>a.start-b.start);
    // A range (10/20~10/24) is one span that keeps its start date.
    const spans=[];for(const f of found){const last=spans.at(-1);if(last&&/^\s*[~～\-–]\s*$/.test(line.slice(last.end,f.start)))last.end=f.end;else spans.push({...f});}
    // Week numbers name the date only when the line has none; beside a real date they are just labels and leave the name.
    const labels=[...line.matchAll(WEEK)].filter(m=>+m[1]>=1&&+m[1]<=20).map(m=>({start:m.index,end:m.index+m[0].length,week:+m[1]})).filter(w=>!spans.some(f=>w.start<f.end&&f.start<w.end));
    const weeks=spans.length?[]:labels.slice(0,1);
    const cut=[...spans,...(spans.length?labels:weeks)].sort((a,b)=>b.start-a.start).reduce((text,f)=>text.slice(0,f.start)+' '+text.slice(f.end),line);
    const edges=/^[\s\-–—:~～|·•,.()[\]]+|[\s\-–—:~～|·•,.([\]]+$/g;
    const title=cut.replace(/\d{1,2}:\d{2}\s*(?:[~～\-–]\s*\d{1,2}:\d{2})?/g,' ').replace(/\s+/g,' ').replace(edges,'').replace(/\s*(?:까지|부터)$/,'').replace(edges,'').slice(0,100);
    for(const f of spans)push({date:f.date,title,line,page:p+1});
    for(const w of weeks)push({date:termStart&&validDate(termStart)?shift(termStart,7*(w.week-1)):'',week:w.week,title,line,page:p+1});
  }));
  // The key ignores the date a week number gets later, so picks and edits stay on the same row once 1주차 is set.
  function push(c){const key=`${c.week?'w'+c.week:c.date}|${c.title}`;if(seen.has(key)||out.length>=200)return;seen.add(key);out.push({id:`candidate:${out.length}`,...c});}
  return out;
}

// pdf.js is loaded only when a file is picked; scripts inside the PDF never run.
export async function readPdfLines(file,{maxPages=40}={}){
  const pdfjs=await import('../node_modules/pdfjs-dist/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('../node_modules/pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).href;
  const doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,enableScripting:false}).promise,pages=[];
  try{for(let i=1;i<=Math.min(doc.numPages,maxPages);i++){const page=await doc.getPage(i);pages.push(pdfLines((await page.getTextContent()).items));}}
  finally{await doc.destroy();}
  return pages;
}

// The dialog: pick a PDF, see the dates found with the line each came from, fix names or dates, tick the ones to add.
export function mountScheduleImport(host,{t,esc,icon,onAdd,read=readPdfLines,today=new Date()}){
  let state={stage:'pick'},pages=[],termStart='',candidates=[];const picked=new Set();
  host.innerHTML=`<dialog class="schedule-import" aria-labelledby="schedule-import-title"><header><h3 id="schedule-import-title">${t('PDF에서 일정 가져오기')}</h3><button type="button" class="icon-button" data-import-close aria-label="${t('닫기')}">${icon('close')}</button></header><div data-import-body></div></dialog>`;
  const dialog=host.querySelector('dialog'),body=host.querySelector('[data-import-body]');
  const refresh=()=>{candidates=scheduleCandidates(pages,{today,termStart}).map(c=>({...c,...(edits.get(c.id)||{})}));};const edits=new Map();
  function render(){
    if(state.stage==='pick'||state.stage==='reading'||state.stage==='error')return body.innerHTML=`<p>${t('수업 안내(OT)나 강의계획서 PDF에서 날짜를 찾아요. 파일은 이 브라우저에서만 읽고 올리지 않아요.')}</p><label class="schedule-import-pick">${icon('file')} ${t(state.stage==='reading'?'읽는 중…':'PDF 고르기')}<input type="file" accept="application/pdf,.pdf" data-import-file ${state.stage==='reading'?'disabled':''}></label>${state.stage==='error'?`<p class="schedule-import-note" role="alert">${esc(state.message)}</p>`:''}`;
    const weekly=candidates.filter(c=>c.week),ready=candidates.filter(c=>picked.has(c.id)&&c.date&&c.title.trim());
    body.innerHTML=`${weekly.length?`<label class="schedule-import-term">${t('주차로 적힌 일정이 {n}개 있어요. 1주차 시작일',{n:weekly.length})}<input type="date" data-import-term value="${esc(termStart)}"></label>`:''}${candidates.length?`<div class="schedule-import-tools"><span>${t('{n}개 찾음',{n:candidates.length})}</span><button type="button" class="text" data-import-all>${t(candidates.every(c=>picked.has(c.id))?'모두 해제':'모두 선택')}</button></div><ol class="schedule-import-list">${candidates.map(c=>`<li${picked.has(c.id)?' class="is-picked"':''}><input type="checkbox" data-import-pick="${c.id}" ${picked.has(c.id)?'checked':''} ${c.date?'':'disabled'} aria-label="${t('넣기')}"><input type="date" data-import-date="${c.id}" value="${esc(c.date)}" aria-label="${t('날짜')}"><input data-import-title="${c.id}" value="${esc(c.title)}" maxlength="100" placeholder="${t('일정 이름')}" aria-label="${t('일정 이름')}"><small>${t('{page}쪽',{page:c.page})} · ${esc(c.line.length>90?c.line.slice(0,90)+'…':c.line)}</small></li>`).join('')}</ol>`:`<p class="schedule-import-note">${t('날짜를 찾지 못했어요.')}</p>`}<footer><button type="button" data-import-close>${t('취소')}</button><button type="button" class="primary" data-import-add ${ready.length?'':'disabled'}>${t('{n}개 넣기',{n:ready.length})}</button></footer>`;
  }
  body.addEventListener('change',async e=>{
    if(e.target.hasAttribute('data-import-file')){const file=e.target.files?.[0];if(!file)return;state={stage:'reading'};render();
      try{pages=await read(file);if(!pages.some(lines=>lines.length)){state={stage:'error',message:t('글자를 읽을 수 없는 PDF예요. 스캔한 문서는 가져올 수 없어요.')};return render();}
        // A 개강 date in the file is the first guess for week 1; it can be changed.
        state={stage:'list'};refresh();termStart=candidates.find(c=>/개강/.test(c.title)&&c.date)?.date||'';refresh();render();}
      catch{state={stage:'error',message:t('PDF를 읽지 못했어요.')};render();}return;}
    if(e.target.hasAttribute('data-import-term')){termStart=e.target.value;refresh();render();return;}
    // Ticking updates the row and the add button in place, so a scrolled list stays where it is.
    const id=e.target.dataset.importPick;if(id){if(e.target.checked)picked.add(id);else picked.delete(id);e.target.closest?.('li')?.classList.toggle('is-picked',e.target.checked);sync();return;}
    if(e.target.dataset.importDate){const id=e.target.dataset.importDate;edits.set(id,{...edits.get(id),date:e.target.value});refresh();render();}
  });
  const sync=()=>{const add=body.querySelector('[data-import-add]'),all=body.querySelector('[data-import-all]');if(add){const n=candidates.filter(c=>picked.has(c.id)&&c.date&&c.title.trim()).length;add.disabled=!n;add.textContent=t('{n}개 넣기',{n});}if(all)all.textContent=t(candidates.filter(c=>c.date).every(c=>picked.has(c.id))?'모두 해제':'모두 선택');};
  body.addEventListener('input',e=>{const id=e.target.dataset.importTitle;if(!id)return;edits.set(id,{...edits.get(id),title:e.target.value});const c=candidates.find(c=>c.id===id);if(c)c.title=e.target.value;sync();});
  host.addEventListener('click',e=>{
    const el=e.target.closest?.('button');if(!el)return;
    if(el.hasAttribute('data-import-close')){dialog.close();host.innerHTML='';return;}
    if(el.hasAttribute('data-import-all')){const all=candidates.filter(c=>c.date).every(c=>picked.has(c.id));for(const c of candidates)if(c.date){if(all)picked.delete(c.id);else picked.add(c.id);}render();return;}
    if(el.hasAttribute('data-import-add')){const events=candidates.filter(c=>picked.has(c.id)&&c.date&&c.title.trim()).map(c=>({title:c.title.trim(),date:c.date}));if(!events.length)return;onAdd(events);dialog.close();host.innerHTML='';}
  });
  render();dialog.showModal?.();
  return {dialog};
}
