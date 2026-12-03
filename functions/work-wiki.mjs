// 작업 위키 (2026-12-03, user: "결국 사용자 결정만 남고 AI가 뭐하는지는 제대로 파악이 안 되는 구조 … LLM wiki를 좀 더 참고" → "둘 다
// 진행해"): what the AIs did, kept the way the LLM Wiki keeps knowledge. Decisions stay what the person confirmed (submit_work);
// a work page is one topic's current state, rewritten (not appended) when work changes it: what works, what was checked and
// how, what was not, the limits left, the decisions it rests on. Every rewrite adds one line to the log. A page changes only
// from the revision the writer read (base_revision), so two AIs do not overwrite each other. No meeting or chat transcripts.
import {randomBytes} from 'node:crypto';
import {error,hash,joined} from './workspace-common.mjs';
import {decisions} from './mcp-context.mjs';

export const WIKI_SLUG=/^[a-z0-9][a-z0-9-]{1,59}$/;
const LIMITS={title:120,body:20000,change:300,decisions:20,history:20};
const str=(v,max,min=1)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max;
const day=at=>at?new Date(at).toISOString().slice(0,10):'';
const one=t=>String(t||'').replace(/\s+/g,' ').trim();

export function wikiInput(input,project){
  if(!WIKI_SLUG.test(input?.page||''))error('invalid-argument','page는 영문 소문자, 숫자, -로 2~60자예요(예: timetable-ocr-parser).');
  // wiki/index.md is the page list in the local copy; a page by that name would take its place.
  if(input.page==='index')error('invalid-argument','index는 작업 위키 목록 파일 이름이라 page로 쓸 수 없어요. 주제를 나타내는 다른 이름을 써 주세요.');
  if(!str(input.title,LIMITS.title))error('invalid-argument',`title을 ${LIMITS.title}자 이내로 적어 주세요.`);
  if(!str(input.body,LIMITS.body,20))error('invalid-argument',`body에 지금 상태, 확인한 것, 확인하지 못한 것, 남은 한계를 ${LIMITS.body.toLocaleString()}자 이내로 적어 주세요.`);
  if(!str(input.change,LIMITS.change))error('invalid-argument',`change에 이번에 바뀐 것을 한 줄(${LIMITS.change}자 이내)로 적어 주세요.`);
  const base=input.base_revision??0;if(!Number.isInteger(base)||base<0)error('invalid-argument','base_revision은 읽은 페이지의 revision이에요. 새 페이지면 0이에요.');
  if(input.request_id!=null&&!/^[a-f0-9]{24}$/.test(input.request_id))error('invalid-argument','request_id는 24자리 hex로 적어 주세요.');
  const ids=input.decisions??[];if(!Array.isArray(ids)||ids.length>LIMITS.decisions||ids.some(x=>!str(x,120)))error('invalid-argument',`decisions는 결정 id ${LIMITS.decisions}개까지예요.`);
  // Only decisions that are on the map: a page never points at an id the AI made up.
  const known=new Set(decisions(project).map(d=>d.id)),unknown=ids.filter(x=>!known.has(x));
  if(unknown.length)error('invalid-argument',`지금 맵에 없는 결정 id예요: ${unknown.join(', ')}. get_context로 id를 확인해 주세요.`);
  return {page:input.page,title:one(input.title),body:input.body.trim(),change:one(input.change),decisions:[...new Set(ids)],base,requestId:input.request_id||null};
}

// Writes the page and its log line in one transaction. Same request_id + same input repeats the first answer.
export async function updateWorkPage(db,projectId,uid,input,{agent=''}={}){
  const ref=db.doc(`tmgo_projects/${projectId}`),pages=ref.collection('workPages'),log=ref.collection('workLog');
  const submission=hash(JSON.stringify(input));
  return db.runTransaction(async tx=>{
    const project=(await tx.get(ref)).data();joined(project,uid);
    const w=wikiInput(input,project),pageRef=pages.doc(w.page),logRef=log.doc(w.requestId||randomBytes(12).toString('hex'));
    if(w.requestId){const prev=(await tx.get(logRef)).data();if(prev){
      if(prev.uid!==uid||prev.submission!==submission)error('already-exists','같은 request_id로 다른 내용을 올렸어요. 새 request_id를 써 주세요.');
      return {page:prev.page,revision:prev.revision,repeated:true};}}
    const before=(await tx.get(pageRef)).data(),current=before?.revision||0;
    if(w.base!==current)error('failed-precondition',before?`다른 작업이 먼저 이 페이지를 고쳤어요(지금 revision ${current}). read_work_page로 최신 내용을 읽고 합친 뒤 base_revision ${current}으로 다시 올려 주세요.`:'아직 없는 페이지예요. 새 페이지는 base_revision 0으로 올려요.');
    const now=Date.now(),revision=current+1,who={at:now,by:uid,agent:one(agent).slice(0,80)};
    const page={slug:w.page,title:w.title,body:w.body,decisions:w.decisions,revision,updatedAt:now,updatedBy:uid,agent:who.agent,
      createdAt:before?.createdAt||now,createdBy:before?.createdBy||uid,history:[...(before?.history||[]),{revision,...who,change:w.change}].slice(-LIMITS.history)};
    tx.set(pageRef,page);
    tx.set(logRef,{...who,uid,page:w.page,title:w.title,change:w.change,revision,submission});
    tx.update(ref,{wikiRevision:(project.wikiRevision||0)+1,workRevision:(project.workRevision||0)+1,updatedAt:now});
    return {page:w.page,revision,repeated:false};
  });
}

export async function readWiki(db,projectId){
  const ref=db.doc(`tmgo_projects/${projectId}`);
  const [pages,log]=await Promise.all([ref.collection('workPages').orderBy('updatedAt','desc').limit(200).get(),ref.collection('workLog').orderBy('at','desc').limit(100).get()]);
  // Same millisecond: the later revision of a page first (the store orders by time only).
  return {pages:pages.docs.map(d=>d.data()),log:log.docs.map(d=>{const {submission,...row}=d.data();return row;}).sort((a,b)=>b.at-a.at||(a.page===b.page?b.revision-a.revision:0))};
}

export function workPageMarkdown(page){
  const recent=[...(page.history||[])].reverse().slice(0,10).map(h=>`- ${day(h.at)}${h.agent?` ${h.agent}`:''} (r${h.revision}): ${h.change}`);
  return [`# ${page.title}`,'',`페이지: ${page.slug} · revision ${page.revision} · 마지막 갱신 ${day(page.updatedAt)}${page.agent?`, ${page.agent}`:''}`,
    ...(page.decisions?.length?['',`관련 결정: ${page.decisions.map(id=>`[${id}]`).join(' ')}`]:[]),'',page.body.trim(),'','## 바뀐 기록',...recent].join('\n')+'\n';
}
export function wikiIndexMarkdown(pages){
  const rows=pages.map(p=>`- [${p.slug}] ${p.title} (r${p.revision}, ${day(p.updatedAt)}${p.agent?`, ${p.agent}`:''}): wiki/${p.slug}.md`);
  return `# 작업 위키\n\nAI가 한 작업의 지금 상태를 주제마다 한 페이지로 둔다. 결정은 index.md에 있고, 여기는 무엇이 어디까지 됐는지다. 고칠 때는 페이지의 revision을 base_revision으로 넣는다.\n\n${rows.join('\n')||'(아직 없음)'}\n`;
}
export function wikiLogMarkdown(log){
  return `# 작업 로그\n\n최근 100건, 최신부터. 한 줄이 작업 페이지 한 번의 갱신이다.\n\n${log.map(l=>`- ${day(l.at)}${l.agent?` ${l.agent}`:''} [${l.page}] r${l.revision}: ${l.change}`).join('\n')||'(아직 없음)'}\n`;
}
export function wikiFiles(wiki={}){
  const pages=wiki.pages||[],files={'wiki/index.md':wikiIndexMarkdown(pages),'log.md':wikiLogMarkdown(wiki.log||[])};
  for(const p of pages)files[`wiki/${p.slug}.md`]=workPageMarkdown(p);
  return files;
}
