import {goalsInput,GOAL_CHECKS,GOAL_PRESETS,PROJECT_PURPOSES} from './goal-planning.mjs';
// The project schedule (일정 탭): dated events (발표, 제출, …) and conditions, one per line, shared by the browser and Functions.
// Older boards kept one deadline and free text; they read as one event and one condition per line, and are rewritten only
// when someone saves the schedule again.
const DATE=/^\d{4}-\d{2}-\d{2}$/;
export const validDate=value=>typeof value==='string'&&DATE.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
export function scheduleOf(board){
  if(!board)return {events:[],conditions:[]};
  const events=Array.isArray(board.events)?board.events:board.deadline?[{id:'event:deadline',title:'마감',date:board.deadline}]:[];
  const conditions=Array.isArray(board.conditions)?board.conditions:String(board.conditions||'').split('\n').map(text=>text.trim()).filter(Boolean).map((text,i)=>({id:`condition:legacy-${i}`,text}));
  return {events:[...events].sort((a,b)=>a.date.localeCompare(b.date)),conditions,...(board.purpose!==undefined?{purpose:board.purpose}:{}),...(board.goals!==undefined?{goals:board.goals,focusGoalId:board.focusGoalId||null}:{}),...(board.route!==undefined?{route:board.route}:{})};
}
// One line per event (date first) and per condition: what recommendations, agendas and slide prompts read.
export const scheduleLines=board=>{const {events,conditions}=scheduleOf(board);return [...(PROJECT_PURPOSES.includes(board?.purpose)?['Project outcome: '+GOAL_PRESETS[board.purpose].title]:[]),...events.map(e=>`${e.date} ${e.title}`),...conditions.map(c=>c.text),...(board?.goals||[]).map(g=>'Preparation goal: '+g.title+' — '+g.checks.map(c=>(c.required?'Required: ':'Optional: ')+(c.text||GOAL_CHECKS[c.type])).join('; '))];};
// Events picked elsewhere (a PDF) join the list as new rows; one already listed with the same date and name is skipped, and the list stops at 30.
export function addEvents(events,picked,newId=()=>'event:'+crypto.randomUUID()){const out=[...events];for(const e of picked){if(out.length>=30)break;if(!out.some(x=>x.date===e.date&&x.title.trim()===e.title.trim()))out.push({id:newId(),title:e.title.trim(),date:e.date});}return out;}
// Days from today to a date (0 = today, negative = past), in the viewer's calendar.
export function daysUntil(date,today=new Date()){const [y,m,d]=date.split('-').map(Number);return Math.round((Date.UTC(y,m-1,d)-Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()))/86400000);}
// The server's check of a saved schedule; returns the value to store, or null when it is not a schedule.
export function scheduleInput(value){
  if(!value||typeof value!=='object'||Object.keys(value).some(k=>!['events','conditions','goals','focusGoalId','route','purpose'].includes(k))||!Array.isArray(value.events)||!Array.isArray(value.conditions)||value.events.length>30||value.conditions.length>50)return null;
  if(value.purpose!==undefined&&value.purpose!==null&&!PROJECT_PURPOSES.includes(value.purpose))return null;
  const ids=new Set(),id=(v,prefix)=>typeof v==='string'&&(new RegExp(`^${prefix}:([a-f\\d-]{36}|deadline|legacy-\\d{1,2})$`)).test(v)&&!ids.has(v)&&ids.add(v);
  const events=value.events.map(e=>e&&typeof e==='object'&&Object.keys(e).every(k=>['id','title','date'].includes(k))&&id(e.id,'event')&&typeof e.title==='string'&&e.title.trim()&&e.title.length<=100&&validDate(e.date)?{id:e.id,title:e.title.trim(),date:e.date}:null);
  const conditions=value.conditions.map(c=>c&&typeof c==='object'&&Object.keys(c).every(k=>['id','text'].includes(k))&&id(c.id,'condition')&&typeof c.text==='string'&&c.text.trim()&&c.text.length<=300?{id:c.id,text:c.text.trim()}:null);
  if(events.includes(null)||conditions.includes(null))return null;
  const goals=value.goals===undefined?undefined:goalsInput(value.goals,events);
  if(goals===null||value.focusGoalId!==undefined&&value.focusGoalId!==null&&!goals?.some(g=>g.id===value.focusGoalId))return null;
  const route=value.route===undefined?undefined:routeInput(value.route);if(route===null)return null;
  return {events,conditions,...(value.purpose!==undefined?{purpose:value.purpose}:{}),...(goals!==undefined?{goals,focusGoalId:value.focusGoalId||null}:{}),...(route!==undefined?{route}:{})};
}

// Recommendation dates use the service calendar, including cached results crossing midnight.
export const scheduleDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

// The team's changes to the suggested route: discussions to leave out (by card id) and ones the team adds itself.
export function routeInput(value){
  const plain=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
  if(!plain(value,['skipped','added'])||!Array.isArray(value.skipped||[])||!Array.isArray(value.added||[]))return null;
  const skipped=value.skipped||[],added=value.added||[];
  if(skipped.length>50||new Set(skipped).size!==skipped.length||skipped.some(id=>typeof id!=='string'||!id||id.length>300))return null;
  if(added.length>20||new Set(added.map(a=>a?.id)).size!==added.length||added.some(a=>!plain(a,['id','title','note'])||typeof a.id!=='string'||!/^route:[a-f\d-]{36}$/.test(a.id)||typeof a.title!=='string'||!a.title.trim()||a.title.length>100||a.note!==undefined&&(typeof a.note!=='string'||a.note.length>300)))return null;
  return {skipped:[...skipped],added:added.map(a=>({id:a.id,title:a.title.trim(),...(a.note?.trim()?{note:a.note.trim()}:{})}))};
}
