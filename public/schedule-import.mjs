// PDF 일정 가져오기: reads the text of a class handout (OT, 강의계획서) in the browser and lists date candidates; nothing is
// added until the person picks them. Dates come from rules (date patterns, lines rebuilt from text positions). The file is
// not uploaded. A scanned PDF has no text to read and says so. Finding dates is rules only; Jev then only suggests which
// dates matter to the project and what each should reach (D206).
import {validDate} from '../functions/schedule.mjs';
import {GOAL_TOPICS,GOAL_ICONS} from '../functions/goal-planning.mjs';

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
    // A visible gap between pieces is a space and a wide one a table column (a tab); pieces that touch are one word.
    parts.forEach((p,i)=>{const prev=parts[i-1],gap=prev?p.x-(prev.x+prev.width):0;text+=(prev&&gap>p.size*1.5?'\t':prev&&gap>p.size*0.2?' ':'')+p.str;});
    return text.replace(/[^\S\t]+/g,' ').replace(/ *\t[\t ]*/g,'\t').trim();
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
// 3주차 이후/부터/마다 is a period, not something that happens in week 3.
const WEEK=/(?<!\d)(\d{1,2})\s*주\s*차?(?![가-힣])(?!\s*(?:이후|이전|부터|까지|동안|마다))/g;
const MARK=/^([•●○◦▪▫■□◆◇►▶➢➤\-–*※])\s*/;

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
  pages.forEach((lines,p)=>{
  // Bullet depth on this page, by the order markers first appear (• then ○ then ▪); an unmarked line is a heading and names nothing.
  const order=[],level=line=>{const m=line.match(MARK)?.[1];if(!m)return 0;if(!order.includes(m))order.push(m);return order.indexOf(m)+1;},levels=lines.map(level);
  const parentOf=l=>{for(let i=l-1;i>=0;i--)if(levels[i]<levels[l])return levels[i]===0?'':lines[i].replace(MARK,'').split('\t')[0].trim();return '';};
  lines.forEach((line,l)=>{
    const found=[];
    for(const {re,parts} of PATTERNS)for(const m of line.matchAll(re)){if(found.some(f=>m.index<f.end&&f.start<m.index+m[0].length))continue;const date=resolve(parts(m),today);if(date)found.push({start:m.index,end:m.index+m[0].length,date});}
    found.sort((a,b)=>a.start-b.start);
    // A range (10/20~10/24) is one span that keeps its start date.
    // A particle stuck to the date (9월 8일까지) belongs to the date, not the name.
    for(const f of found){const tail=line.slice(f.end).match(/^\s*(?:까지|부터|에는|에)(?=[\s,.]|$)/);if(tail)f.end+=tail[0].length;}
    const spans=[];for(const f of found){const last=spans.at(-1);if(last&&/^\s*[~～\-–]\s*$/.test(line.slice(last.end,f.start))){last.end=f.end;last.until=f.date;}else spans.push({...f});}
    // Week numbers name the date only when the line has none; beside a real date they are just labels and leave the name.
    const labels=[...line.matchAll(WEEK)].filter(m=>+m[1]>=1&&+m[1]<=20).map(m=>({start:m.index,end:m.index+m[0].length,week:+m[1]})).filter(w=>!spans.some(f=>w.start<f.end&&f.start<w.end));
    const weeks=spans.length?[]:labels.slice(0,1);
    const cut=[...spans,...(spans.length?labels:weeks)].sort((a,b)=>b.start-a.start).reduce((text,f)=>text.slice(0,f.start)+' '.repeat(f.end-f.start)+text.slice(f.end),line);
    const edges=/^[\s\-–—:~～|·•,.()[\]]+|[\s\-–—:~～|·•,.([\]]+$/g,marker=/^(?:[-–•·*▶►➢➤※□■○●◦▪▫◆◇]|\(?\d{1,2}[.)](?!\d)|[①-⑳])\s*/;
    const tidy=text=>text.replace(/\d{1,2}:\d{2}\s*(?:[~～\-–]\s*\d{1,2}:\d{2})?/g,' ').replace(/\s+/g,' ').replace(edges,'').replace(marker,'').replace(/\s*(?:까지|부터)$/,'').replace(edges,'').trim();
    // In a table row the name is the date's own cell, or the next cell that says something, not the whole row.
    const cells=line.split('\t'),cellAt=at=>{let pos=0;for(const [i,c] of cells.entries()){if(at<pos+c.length+1)return i;pos+=c.length+1;}return cells.length-1;};
    const titleFor=at=>{if(cells.length<2)return tidy(cut).slice(0,100);let pos=0;const parts=cells.map(c=>{const part=cut.slice(pos,pos+c.length);pos+=c.length+1;return tidy(part);}),i=cellAt(at);return (parts[i]||parts.slice(i+1).find(Boolean)||parts.slice(0,i).reverse().find(Boolean)||'').slice(0,100);};
    const md=date=>date.slice(5).replace('-','/').replace(/^0/,'').replace('/0','/'),shown=line.replace(/\t/g,' · ');
    // A short or label-style name (모집 : 8/31, 수업시간) says little alone, so it takes the bullet it sits under.
    const parent=parentOf(l),named=(at,name)=>parent&&name&&(name.length<=6||/[:：]\s*$/.test(line.slice(0,at)))?`${tidy(parent)} · ${name}`:name;
    for(const f of spans)push({date:f.date,title:named(f.start,titleFor(f.start)).slice(0,100)+(f.until&&f.until!==f.date?` (~${md(f.until)})`:''),line:shown,...(parent?{parent}:{}),page:p+1});
    for(const w of weeks)push({date:termStart&&validDate(termStart)?shift(termStart,7*(w.week-1)):'',week:w.week,title:named(w.start,titleFor(w.start)).slice(0,100),line:shown,...(parent?{parent}:{}),page:p+1});
  });});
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

// The dialog: pick a PDF, and Jev sets aside dates that are not project milestones and suggests the state each kept date
// should reach (D206). Everything stays editable: names, dates, goals, and which ones to add.
export function mountScheduleImport(host,{t,esc,icon,onAdd,read=readPdfLines,review=events=>import('./account.mjs').then(m=>m.callWorkspace('schedule.review',{events})),today=new Date()}){
  let state={stage:'pick'},pages=[],termStart='',candidates=[],addError='',adding=false,reviewed=false;const picked=new Set(),aside=new Set(),edits=new Map();
  host.innerHTML=`<dialog class="schedule-import" aria-labelledby="schedule-import-title"><header><h3 id="schedule-import-title">${t('PDF에서 일정 가져오기')}</h3><button type="button" class="icon-button" data-import-close aria-label="${t('닫기')}">${icon('close')}</button></header><div data-import-body></div></dialog>`;
  const dialog=host.querySelector('dialog'),body=host.querySelector('[data-import-body]');
  // Shown in date order, so each month appears once; undated (week-only) ones come last.
  const refresh=()=>{candidates=scheduleCandidates(pages,{today,termStart}).map(c=>({checks:[],...c,...(edits.get(c.id)||{})})).sort((a,b)=>(a.date||'9').localeCompare(b.date||'9'));};
  const month=c=>c?(c.date?c.date.slice(5,7):''):undefined;
  const goals=c=>`<div class="schedule-import-goals" role="group" aria-label="${t('이번 일정에서 어떤 상태에 도달하고 싶나요?')}">${Object.entries(GOAL_TOPICS).filter(([type])=>type!=='custom').map(([type,label])=>`<button type="button" data-import-check="${type}" data-import-id="${c.id}" aria-pressed="${c.checks.includes(type)}" title="${t(label)}">${icon(GOAL_ICONS[type])}<span>${t(label)}</span></button>`).join('')}</div>`;
  const row=(c,i,list)=>`${month(c)!==month(list[i-1])?`<li class="schedule-import-month" aria-hidden="true">${month(c)?t('{m}월',{m:+month(c)}):t('날짜 미정')}</li>`:''}<li class="schedule-import-row${picked.has(c.id)?' is-picked':''}"><input type="checkbox" data-import-pick="${c.id}" ${picked.has(c.id)?'checked':''} ${c.date?'':'disabled'} aria-label="${t('넣기')}"><input type="date" data-import-date="${c.id}" value="${esc(c.date)}" aria-label="${t('날짜')}"><div class="schedule-import-what"><input data-import-title="${c.id}" value="${esc(c.title)}" maxlength="100" placeholder="${t('일정 이름')}" aria-label="${t('일정 이름')}"><small>${t('{page}쪽',{page:c.page})} / ${c.parent?`${esc(c.parent)} › `:''}${esc(c.line.length>120?c.line.slice(0,120)+'…':c.line)}</small></div>${goals(c)}</li>`;
  function render(){
    const close=host.querySelector('[data-import-close]');if(close)close.disabled=adding;
    if(state.stage==='reading'||state.stage==='reviewing')return body.innerHTML=`<div class="schedule-import-loading" role="status"><span class="spinner" aria-hidden="true"></span><p>${t(state.stage==='reading'?'PDF를 읽고 있어요.':'프로젝트 일정과 목표를 고르고 있어요.')}</p></div>`;
    if(state.stage==='pick'||state.stage==='error')return body.innerHTML=`<p>${t('수업 안내(OT)나 강의계획서 PDF에서 날짜를 찾아요. 파일은 이 브라우저에서만 읽고 올리지 않아요.')}</p><label class="schedule-import-pick">${icon('file')} ${t('PDF 고르기')}<input type="file" accept="application/pdf,.pdf" data-import-file></label>${state.stage==='error'?`<p class="schedule-import-note" role="alert">${esc(state.message)}</p>`:''}`;
    const weekly=candidates.filter(c=>c.week),main=candidates.filter(c=>!aside.has(c.id)),rest=candidates.filter(c=>aside.has(c.id)),ready=candidates.filter(c=>picked.has(c.id)&&c.date&&c.title.trim());
    body.innerHTML=`${weekly.length?`<label class="schedule-import-term"><span>${t('날짜 대신 주차로만 적힌 일정이 {n}개 있어요. 1주차 시작일을 정하면 날짜로 바꿔요.',{n:weekly.length})}</span><input type="date" data-import-term value="${esc(termStart)}" aria-label="${t('1주차 시작일')}"></label>`:''}${candidates.length?`<div class="schedule-import-tools"><span>${reviewed?t('프로젝트 일정 {n}개를 골랐어요. 목표는 날짜마다 바꿀 수 있어요.',{n:main.length}):t('{n}개 찾음',{n:candidates.length})}</span><button type="button" class="text" data-import-all>${t(main.filter(c=>c.date).every(c=>picked.has(c.id))?'모두 해제':'모두 선택')}</button></div><div class="schedule-import-scroll"><ol class="schedule-import-list">${main.map(row).join('')}</ol>${rest.length?`<details class="schedule-import-aside"><summary>${icon('next')}<span>${t('프로젝트와 관련 없어 보이는 일정 {n}개',{n:rest.length})}</span></summary><ol class="schedule-import-list">${rest.map(row).join('')}</ol></details>`:''}</div>`:`<p class="schedule-import-note">${t('날짜를 찾지 못했어요.')}</p>`}${state.notice?`<p class="schedule-import-note">${esc(state.notice)}</p>`:''}${addError?`<p class="schedule-import-note" role="alert">${esc(addError)}</p>`:''}<footer><button type="button" data-import-close>${t('취소')}</button><button type="button" class="primary" data-import-add ${ready.length&&!adding?'':'disabled'}>${t('{n}개 넣기',{n:ready.length})}</button></footer>`;
    if(adding)body.querySelectorAll?.('input,button').forEach(el=>el.disabled=true);
  }
  // Jev reads the found dates once; a failure leaves every date in the list for the person to pick.
  async function ask(){
    const list=candidates.slice(0,40);if(!list.length)return;state={stage:'reviewing'};render();
    try{const {items}=await review(list.map(c=>({id:c.id,title:c.title.slice(0,100)||t('일정'),line:c.line.slice(0,300)})));
      for(const r of items){if(!r.keep){aside.add(r.id);continue;}edits.set(r.id,{...edits.get(r.id),checks:r.checks});const c=candidates.find(c=>c.id===r.id);if(c?.date)picked.add(r.id);}
      reviewed=true;state={stage:'list'};}
    catch{state={stage:'list',notice:t('자동으로 고르지 못했어요. 넣을 일정을 직접 골라 주세요.')};}
    refresh();render();
  }
  body.addEventListener('change',async e=>{
    if(e.target.hasAttribute('data-import-file')){const file=e.target.files?.[0];if(!file)return;state={stage:'reading'};render();if(!dialog.open)dialog.showModal?.();
      try{pages=await read(file);if(!pages.some(lines=>lines.length)){state={stage:'error',message:t('글자를 읽을 수 없는 PDF예요. 스캔한 문서는 가져올 수 없어요.')};return render();}
        // A 개강 date in the file is the first guess for week 1; it can be changed.
        refresh();termStart=candidates.find(c=>/개강/.test(c.title)&&c.date)?.date||'';refresh();await ask();}
      catch{state={stage:'error',message:t('PDF를 읽지 못했어요.')};render();}return;}
    if(e.target.hasAttribute('data-import-term')){termStart=e.target.value;refresh();render();return;}
    // Ticking updates the row and the add button in place, so a scrolled list stays where it is.
    const id=e.target.dataset.importPick;if(id){if(e.target.checked)picked.add(id);else picked.delete(id);e.target.closest?.('li')?.classList.toggle('is-picked',e.target.checked);sync();return;}
    if(e.target.dataset.importDate){const id=e.target.dataset.importDate;edits.set(id,{...edits.get(id),date:e.target.value});refresh();render();}
  });
  const sync=()=>{const add=body.querySelector('[data-import-add]'),all=body.querySelector('[data-import-all]');if(add){const n=candidates.filter(c=>picked.has(c.id)&&c.date&&c.title.trim()).length;add.disabled=!n;add.textContent=t('{n}개 넣기',{n});}if(all)all.textContent=t(candidates.filter(c=>!aside.has(c.id)&&c.date).every(c=>picked.has(c.id))?'모두 해제':'모두 선택');};
  body.addEventListener('input',e=>{const id=e.target.dataset.importTitle;if(!id)return;edits.set(id,{...edits.get(id),title:e.target.value});const c=candidates.find(c=>c.id===id);if(c)c.title=e.target.value;sync();});
  dialog.addEventListener?.('cancel',e=>{if(adding)e.preventDefault();});
  host.addEventListener('click',async e=>{
    const el=e.target.closest?.('button');if(!el||adding)return;
    if(el.hasAttribute('data-import-close')){dialog.close();host.innerHTML='';return;}
    if(el.dataset?.importCheck){const c=candidates.find(c=>c.id===el.dataset.importId);if(!c)return;const checks=c.checks.includes(el.dataset.importCheck)?c.checks.filter(x=>x!==el.dataset.importCheck):[...c.checks,el.dataset.importCheck];c.checks=checks;edits.set(c.id,{...edits.get(c.id),checks});el.setAttribute('aria-pressed',String(checks.includes(el.dataset.importCheck)));return;}
    if(el.hasAttribute('data-import-all')){const list=candidates.filter(c=>!aside.has(c.id)&&c.date),all=list.every(c=>picked.has(c.id));for(const c of list){if(all)picked.delete(c.id);else picked.add(c.id);}render();return;}
    if(el.hasAttribute('data-import-add')){const events=candidates.filter(c=>picked.has(c.id)&&c.date&&c.title.trim()).map(c=>({title:c.title.trim(),date:c.date,checks:[...c.checks]}));if(!events.length)return;adding=true;addError='';render();try{const error=await onAdd(events);if(typeof error==='string')addError=error;else{if(dialog.open)dialog.close();host.innerHTML='';}}catch(err){addError=err.message;}finally{adding=false;if(addError)render();}}
  });
  // The file picker opens at once; the dialog shows only once a file is chosen (or to retry after a failure).
  render();const input=body.querySelector?.('[data-import-file]');
  if(input?.click){input.addEventListener?.('cancel',()=>{if(!dialog.open)host.innerHTML='';});input.click();}else dialog.showModal?.();
  return {dialog};
}
