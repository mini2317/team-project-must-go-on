import {SETUP_VERSION} from './tmgo-plugin.mjs';
import {readWiki} from './work-wiki.mjs';
import {documentProvider,modelAllowed,sanitizeModels} from './document-models.mjs';
import {outlineDocument,validOutlineId} from './outline-merge.mjs';
import {TEAM_AI_CATALOG,AI_PURPOSES,CUSTOM_LIMIT,parseGithubUrl} from './team-ai-catalog.mjs';
// Teammates' AI agents and the team's decisions (wiki/mcp-design.md v0~v2, 2026-11-19, user: "v2까지 싹 다 해봐"). Three
// things live here: personal access tokens for the MCP endpoint (only a hash is stored, in a collection no client can read),
// work records an agent submits (stored as proposals, never applied to decisions on their own), and the team's choice on
// each proposal in the service. Every write goes through these functions after a membership check (D58).
import {randomBytes} from 'node:crypto';
import {error,hash,joined,logged,snapshot,activeTarget,blockInput,meetingSize} from './workspace-common.mjs';
import {openRebuttals} from './evidence-types.mjs';
import {decisions} from './mcp-context.mjs';
import {reviewContext,submissionContent} from './work-review.mjs';
import {NODE_TYPES} from './project-types.mjs';
import {topics,basisInput,staleBasis,version} from './mcp-topic.mjs';
import {themeIds} from './review-guide.mjs';
import {IMPLEMENTATION_ROLES} from './project-schema.mjs';
import {briefInput,briefSnapshot} from './deck-brief.mjs';
import {runnerConnection,execution,queueJob} from './ai-jobs.mjs';
import {deckExt,CONTINUABLE} from './decks.mjs';

export const resultFiles=decks=>Object.fromEntries(Object.entries(decks||{}).map(([id,{canva,...deck}])=>[id,deck]));
export const WORK_ACTIONS=['mcp.mine','mcp.access','mcp.runnerUpdate','mcp.projectFolder','mcp.teamSetup','mcp.teamCatalog','mcp.setupUpdate','decks.request','decks.list','decks.cancel','decks.openChat','decks.continue','decks.delete','mcp.tokens','work.decide','work.forward','work.done','work.assign','decks.brief','topics.mark','topics.prepare','topics.research'];
export const TEAM_SETUP={
  skill:'작업 전 관련 맥락을 읽고 따른다. 근거가 없거나 다르면 원래 대화에서 먼저 묻고, 실제 답변을 받은 결정만 바로 반영한다.',
  rules:'사용자가 확인한 결정은 작성자와 함께 즉시 맥락에 반영한다. 팀은 논의에서 재확인하며, 사용자 한 명의 답변을 팀 전체의 합의로 표시하지 않는다.',
  harness:'작업에 맞는 검사와 테스트를 실행하고, 실행한 것과 확인하지 못한 것을 기록한다.',
  plugins:'필요한 경우 팀에서 승인한 읽기 도구로 공식 문서와 저장소 원문을 확인하고, 출처 링크를 남긴다.'
};
export const teamSetup=project=>Object.fromEntries(Object.entries(TEAM_SETUP).map(([key,text])=>[key,project.aiTeamSetup?.[key]??{enabled:key!=='plugins',text}]));
export function setupManifest(project){
  const known=id=>TEAM_AI_CATALOG[id]||project.aiCustomPackages?.[id];
  const setup=teamSetup(project),packages=(project.aiTeamPackages||[]).filter(id=>known(id)).sort().map(id=>{const p=known(id);return p.custom?{id:p.id,category:p.category,name:p.name,purpose:p.purpose,description:p.description,repo:p.repo,ref:p.ref,url:p.url,custom:true,...(p.path?{path:p.path}:{})}:p;});
  return {version:hash(JSON.stringify({setup,packages,protocol:SETUP_VERSION})).slice(0,16),setupVersion:SETUP_VERSION,setup,packages};
}
// 맡긴 일에도 팀 스킬 (2026-11-23, user: "스킬도 적용되게 해"): the skills and plugins the team picked, at the commit they were pinned to,
// for the runner to put in the job's folder (public/tmgo-document-runner.mjs placeSkills). Harnesses are tools, not instructions.
// Document jobs (report/ppt) only receive document/research skills so coding plugins like Ponytail are not copied into every doc folder.
export const teamSkills=(project,{kind=null}={})=>setupManifest(project).packages.filter(p=>{
  if(!['skill','plugins'].includes(p.category))return false;
  if(kind==='report')return (p.purpose==='보고서'||p.purpose==='조사')&&p.id!=='pptx';
  if(kind==='ppt')return p.purpose==='발표'||p.id==='visual-explainer';
  return true;
}).map(({id,name,repo,ref,path})=>({id,name,repo,ref,...(path?{path}:{})}));
export function setupUpdate(project,own,id){
  const manifest=setupManifest(project),applied=own?.aiSetupApplied?.[id],requested=own?.aiSetupRequests?.[id];
  const chosen=manifest.packages.map(p=>p.id),before=applied?.refs||{},appliedPackages=applied?.packages||[],reviewed=new Set(applied?.reviewed||appliedPackages);
  const changes=applied?{
    added:manifest.packages.filter(p=>!reviewed.has(p.id)).map(p=>p.id),
    updated:manifest.packages.filter(p=>before[p.id]&&before[p.id]!==p.ref).map(p=>p.id),
    removed:appliedPackages.filter(k=>!chosen.includes(k)),
    rules:applied.setupHash!==hash(JSON.stringify(manifest.setup))
  }:null;
  return {version:manifest.version,selected:chosen,applied:applied?.version===manifest.version,pending:requested===manifest.version,changes,appliedPackages,appliedConnections:applied?.connections||[],appliedTargets:applied?.targets||[]};
}
export async function completeSetupUpdate(db,projectId,uid,version,preparedTools=[]){
  const ref=db.doc(`tmgo_projects/${projectId}`),pref=db.doc(`tmgo_private/${uid}`);
  return db.runTransaction(async tx=>{
    const project=(await tx.get(ref)).data();joined(project,uid);
    const own=(await tx.get(pref)).data(),manifest=setupManifest(project);
    if(!aiAllowed(own,projectId)||version!==manifest.version||own?.aiSetupRequests?.[projectId]!==version)error('failed-precondition','최신 설정 업데이트 요청을 다시 확인해 주세요.');
    const choice=own?.aiSetupChoices?.[projectId]?.version===version?own.aiSetupChoices[projectId]:null;
    const selectedPackages=choice?manifest.packages.map(p=>p.id).filter(id=>choice.packages.includes(id)):manifest.packages.map(p=>p.id);
    const required=['team-decisions',...selectedPackages];
    if(!Array.isArray(preparedTools)||required.some(id=>!preparedTools.includes(id)))error('failed-precondition','선택한 스킬 파일과 하네스의 설치·실행 환경을 확인한 뒤 prepared_tools로 보고해 주세요. 내 AI 연결이 예전 버전이면 연결 프롬프트로 업데이트해 주세요.');
    const allIds=manifest.packages.map(p=>p.id);
    const prevApplied=own?.aiSetupApplied?.[projectId];
    const setupHash=choice?.includeRules===false?(prevApplied?.setupHash||''):hash(JSON.stringify(manifest.setup));
    tx.set(pref,{aiSetupApplied:{[projectId]:{version,packages:selectedPackages,reviewed:allIds,skipped:allIds.filter(id=>!selectedPackages.includes(id)),refs:Object.fromEntries(manifest.packages.map(p=>[p.id,p.ref])),connections:choice?.connections||[],targets:choice?.targets||['claude','agents'],setupHash}},aiSetupRequests:{[projectId]:null},aiSetupChoices:{[projectId]:null}},{merge:true});
    tx.update(ref,{workRevision:(project.workRevision||0)+1,updatedAt:Date.now()});
    return {version};
  });
}
// A GitHub address a team adds to its tools, read from GitHub's public API and pinned to the commit it points to now.
export async function resolveGithub(value,fetchImpl=globalThis.fetch){
  const parsed=parseGithubUrl(value);if(!parsed)error('invalid-argument','https://github.com/소유자/저장소 형태의 주소를 넣어 주세요.');
  const get=async url=>{let r;try{r=await fetchImpl(url,{headers:{accept:'application/vnd.github+json','user-agent':'tmgo-team-catalog'},signal:AbortSignal.timeout(5000)});}catch{error('unavailable','GitHub에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.');}
    if(r.status===404)error('not-found','GitHub에서 찾지 못했어요. 공개 저장소의 주소인지 확인해 주세요.');if(!r.ok)error('unavailable','GitHub에서 정보를 받지 못했어요. 잠시 뒤 다시 해 주세요.');return r.json();};
  const info=await get(`https://api.github.com/repos/${parsed.repo}`);
  const commit=await get(`https://api.github.com/repos/${info.full_name}/commits/${encodeURIComponent(parsed.ref||info.default_branch)}`);
  if(!/^[a-f\d]{40}$/.test(commit?.sha||''))error('unavailable','GitHub에서 커밋을 확인하지 못했어요.');
  return {repo:info.full_name,ref:commit.sha,path:parsed.path,description:String(info.description||'').trim().slice(0,200)};
}
export const aiAllowed=(own,id)=>!(own?.aiDisabledProjects||[]).includes(id);
const canSend=(project,uid,own,id)=>aiAllowed(own,id)&&mineConnections(project,uid,own).some(t=>t.write&&(t.oauth||t.lastUsedAt));
// A runner names the kinds it takes (record, fix: ai-jobs.mjs); an older runner that names none takes documents only.
// Continuing from a result (decks.continue) needs a runner that says it can (continues, runner 11).
export const deckRequests=(project,uid,recipient,runner=false,kinds=['ppt','report'],continues=false)=>Object.values(project.deckRequests||{})
 .filter(r=>r.uid===uid&&(runner?r.runner&&r.recipient===recipient&&!r.failure&&(!r.run||r.run.until<=Date.now())&&kinds.includes(r.kind||'ppt')&&(!r.from||continues):!r.runner&&(recipient===undefined||!r.recipient||r.recipient===recipient)))
 .map(({id,title,named,outline,kind,brief,execution,outlineId,runId,issue,note,from})=>({id,title,...(named?{named}:{}),outline,...(from?{from}:{}),...(note?{note}:{}),...(outlineId?{outlineId}:{}),...(kind&&kind!=='ppt'?{kind}:{}),...(brief?{brief}:{}),...(execution?{execution}:{}),...(runId?{runId}:{}),...(issue?{issue}:{})}));
// A job as its requester sees it: where the runner is (the stage, since when, what it runs) or why it stopped.
const SAFE_WORK_DIR=/^(?:~\/\.tmgo-work|\.tmgo\/work)\/[\p{L}\p{N}._-]{1,120}$/u;
const validWorkDir=v=>typeof v==='string'&&!v.includes('..')&&SAFE_WORK_DIR.test(v)?v:'';
export const jobView=({id,outlineId,kind,seenAt,createdAt,run,runner,recipient,failure,failureReason,title,target,execution})=>({id,outlineId:outlineId||'',kind:kind||'ppt',seen:!!seenAt,...(createdAt?{createdAt}:{}),...(runner?{provider:runner,recipient:recipient||''}:{}),running:!!run&&run.until>Date.now(),...(run&&run.until>Date.now()&&run.stage==='chatting'?{chat:run.id,...(run.workDir?{chatDir:run.workDir}:{}),...(title?{title}:{}),chatWith:{provider:run.provider||(typeof runner==='string'?runner:''),...(execution?.model?{model:execution.model}:{}),...(execution?.effort?{effort:execution.effort}:{})}}:{}),...(run&&run.until>Date.now()?{stage:run.stage||'writing',startedAt:run.startedAt||null,...(run.detail?{detail:run.detail}:{}),...(run.activity?{activity:run.activity,beatAt:run.beatAt||null}:{})}:{}),automatic:!!runner,failure:failure||null,...(failure&&failureReason?{failureReason}:{}),...(target?{title,target}:{})});
// A run reports where it is (2026-11-22, user: "어디까지 했는지 못 보나?"): reading the request, writing the file, uploading.
export const RUN_STAGES=['reading','writing','chatting','uploading'];
// 대화하며 만들기 (2026-11-26, user: "보고서 쓰라고 하면 그냥 AI가 자동으로 던져주는데 그렇게 말고 사용자가 대화하며 수정할 수 있도록 세션을
// 열어주는 식으로"): the runner readies the folder and stops; the person talks with their AI there and sends the file when they
// say so (public/tmgo-document-runner.mjs submitChat). A conversation takes as long as it takes, so the run holds for a week
// instead of lapsing back to the queue, and the requester sees the command to open it (jobView chat).
export const CHAT_HOLD=7*24*3600000;
// A run shows where it is (2026-11-22, user: "작업이 돌아가는동안 이게 제대로 되고 있는건지 얘가 받았는데 안하고 있는 건지 알 길이
//없는 게 답답"): the runner sends its stage, with what the AI is doing, when the stage changes, and why it stopped. Runners before
// 31 also beat every 20 seconds; the lease below does not depend on beats.
// 작업 세션 이어 대화 (2026-11-22, user: "그 작업한 세션을 사용자가 이어서 채팅하거나 그렇게 할 수 있게"): the runner reports the AI's
// session id; the person's last session per hand-off spot (kind:target) is kept, newest 20, for the 이어서 대화하기 command.
// The folder is .tmgo/work/{slug} or ~/.tmgo-work/{slug}; the person's absolute machine path is never sent.
export const sessionKey=job=>`${job.kind||'ppt'}:${job.target||job.outlineId||job.runId||''}`;
export function keepSession(sessions={},job,provider,id,now){
  const dir=validWorkDir(job.run?.workDir)||`~/.tmgo-work/${job.id}${job.run?.id?'-'+job.run.id:''}`;
  const next={...sessions,[sessionKey(job)]:{provider,id,dir,title:String(job.title||'').slice(0,80),at:now}};
  return Object.fromEntries(Object.entries(next).sort((a,b)=>b[1].at-a[1].at).slice(0,20));
}
// No beats (2026-12-03): a claim holds 30 minutes, longer than the runner's own limits (tmgo-document-runner.mjs: fix 25,
// research 20, others 11 minutes), and every stage report keeps it at least 5 minutes ahead. A runner that dies frees it after that.
export async function documentRun(db,token,{request,run,failure,stage,detail,activity,reason,session,workDir},action){
  if(!token.write||!token.runner||!(/^[a-f\d]{24}$/.test(request||'')))error('permission-denied','문서 자동 실행 연결을 확인해 주세요.');
  const ref=db.doc(`tmgo_projects/${token.projectId}`);
  return db.runTransaction(async tx=>{
    const p=(await tx.get(ref)).data(),own=(await tx.get(db.doc(`tmgo_private/${token.uid}`))).data();joined(p,token.uid);
    // A person's own runner (one connection for all projects) keeps its grant in their private registry.
    const job=p.deckRequests?.[request],grant=token.follow?own?.mcpTokens?.[token.grant]:p.mcpTokens?.[token.grant];
    if(!aiAllowed(own,token.projectId)||grant?.runner!==token.runner||!job?.runner||job.recipient!==(token.follow?'u:'+token.grant:token.grant)||job.uid!==token.uid)
      error('not-found','이 연결에 맡긴 요청을 찾지 못했어요.');
    const now=Date.now();
    if(action==='claim'&&(job.failure||job.run?.until>now))return null;
    if((action==='fail'||action==='progress')&&(!job.run||job.run.id!==run))return null;
    if(action==='progress'&&!RUN_STAGES.includes(stage))error('invalid-argument','진행 단계를 확인해 주세요.');
    const safeDir=action==='progress'?validWorkDir(workDir):'';
    const claimed=action==='claim'?{id:randomBytes(12).toString('hex'),until:now+30*60000,startedAt:now,stage:'reading',stageAt:now}:null;
    const next=action==='claim'?{...job,run:claimed,seenAt:now}:action==='progress'?{...job,run:{...job.run,stage,stageAt:stage===job.run.stage?job.run.stageAt||now:now,beatAt:now,until:stage==='chatting'?Math.max(job.run.until,now+CHAT_HOLD):Math.max(job.run.until,now+5*60000),...(stage==='chatting'?{provider:token.runner}:{}),...(safeDir?{workDir:safeDir}:{}),...(typeof detail==='string'&&detail.trim()?{detail:detail.trim().slice(0,200)}:{}),...(typeof activity==='string'&&activity.trim()?{activity:activity.trim().slice(0,120)}:{})}}:{...job,run:null,failure:failure==='no-file'?'no-file':'run-failed',failureReason:typeof reason==='string'&&reason.trim()?reason.trim().slice(0,200):null};
    const resumable=action==='progress'&&typeof session==='string'&&/^[\w-]{6,100}$/.test(session)&&['claude','codex','antigravity'].includes(token.runner)&&p.aiSessions?.[token.uid]?.[sessionKey(job)]?.id!==session;
    tx.update(ref,{[`deckRequests.${request}`]:next,...(resumable?{[`aiSessions.${token.uid}`]:keepSession(p.aiSessions?.[token.uid],next,token.runner,session,now)}:{}),workRevision:(p.workRevision||0)+1,updatedAt:now});
    return action==='progress'?run:claimed?.id||null;
  });
}
export const RELATIONS=['implements','refines','changes','replaces','questions'];
const str=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max;
// Why the AI proposes it, and what it attaches (prepared by attachmentsFor before the record is written).
const extras=x=>({...(typeof x?.reason==='string'&&x.reason.trim()?{reason:x.reason.trim().slice(0,1000)}:{}),...(x?.material?{material:x.material}:{})});
const LEGACY_ROLE={누구:'audience',규칙:'rule'};
const roleFrom=k=>NODE_TYPES.nodes[k]?k:LEGACY_ROLE[k]||Object.entries(NODE_TYPES.nodes).find(([,v])=>v.label===k)?.[0]||null;

// A submission checked against the decisions that hold now. Returns the items a work record keeps.
// Who decides what (2026-11-21, user: "AI가 아무거나 다 공동 판단으로 올리는 건 되려 안 좋은데", "AI가 올린 건 논의 탭으로"): how a thing
// is built is the person doing the work's call, so a refinement of an implementation decision or a new 기능, 기술, 처리 방식 … is
// kept as that person's implementation record ('recorded'), not put to the team. What the team decides stays 'open' and goes to
// the 논의 tab: a choice, a change or replacement of a decision, a question, and anything on the validity side.
export const teamDecides=role=>!IMPLEMENTATION_ROLES.includes(role);
// 담당자: who a work is with. The person who sent it, until someone hands it on (work.assign, 2026-11-21).
export const assigneeOf=work=>work?.assignee||work?.by||null;
export function workItems(input,current){
  const ids=new Set(current.map(d=>d.id)),sols=new Set(current.filter(d=>d.kind==='solution').map(d=>d.id)),items=[];
  const claims=input.claims??[],fresh=input.new_judgments??[],asks=input.audience_questions??[];
  if(!Array.isArray(claims)||claims.length>30||!Array.isArray(fresh)||fresh.length>20||!Array.isArray(asks)||asks.length>10)error('invalid-argument','claims는 30개, new_judgments는 20개, audience_questions는 10개까지예요.');
  for(const c of claims){
    if(!c||!ids.has(c.decision)||!RELATIONS.includes(c.relation))error('invalid-argument',`claims의 decision(지금 유효한 결정 id)과 relation(${RELATIONS.join(', ')})을 확인해 주세요.`);
    if(c.relation!=='implements'&&!str(c.text,2000))error('invalid-argument','implements가 아닌 claim에는 text(2,000자 이내)가 필요해요.');
    const kind=current.find(d=>d.id===c.decision)?.kind,status=c.relation==='implements'?'applied':c.relation==='refines'&&!teamDecides(kind)?'recorded':'open';
    items.push({type:'claim',decision:c.decision,relation:c.relation,text:typeof c.text==='string'?c.text.trim().slice(0,2000):'',status,...(c.auto?{auto:true}:{}),...extras(c)});
  }
  for(const n of fresh){
    const role=roleFrom(n?.kind);
    if(!role||role==='solution'&&n.solution||!str(n?.text,2000)||n.solution!=null&&!sols.has(n.solution))error('invalid-argument','new_judgments의 kind(노드 종류), text, solution(해결법 id 또는 null)을 확인해 주세요.');
    items.push({type:'new',solution:n.solution??null,kind:role,text:n.text.trim(),status:teamDecides(role)?'open':'recorded',...(n.auto?{auto:true}:{}),...extras(n)});
  }
  // A decision the AI asks the team to make (2026-11-20, user: "AI가 뭐 결정하라고 하는 거는 UI를 잘 깎아서"): a question with 2-5
  // options; the team picks one and it becomes a node of that kind. The AI never picks.
  const picks=input.choices??[];if(!Array.isArray(picks)||picks.length>10)error('invalid-argument','choices는 10개까지예요.');
  for(const q of picks){
    const role=roleFrom(q?.kind);
    if(!str(q?.question,500)||!role||role==='solution'&&q.solution||q.solution!=null&&!sols.has(q.solution)||!Array.isArray(q.options)||q.options.length<2||q.options.length>5||q.options.some(o=>!str(o,500)))error('invalid-argument','choices에는 question(500자), kind(노드 종류), options(2~5개, 각 500자), solution(해결법 id 또는 null)을 적어 주세요.');
    items.push({type:'choice',solution:q.solution??null,kind:role,text:q.question.trim(),options:q.options.map(o=>o.trim()),status:'open',...extras(q)});
  }
  // 예상 질문 (wiki/team-llm-wiki.md): a question the audience may ask, which the agent raises only when it sees one. It goes to
  // the 예상 질문 tab as a suggestion; adding or dismissing it there settles it.
  for(const q of asks){
    if(!str(q?.question,500)||q.about!=null&&!ids.has(q.about)||q.theme!=null&&!themeIds.has(q.theme))error('invalid-argument','audience_questions의 question(500자 이내), about(결정 id 또는 생략), theme(get_review_guide의 관점 id 또는 생략)을 확인해 주세요.');
    items.push({type:'audience',text:q.question.trim(),...(q.about?{decision:q.about}:{}),...(q.theme?{theme:q.theme}:{}),status:'open'});
  }
  return items;
}

// Open proposals that touch the same place in different ways: changes or replaces of one decision, or new judgments of one
// kind under one solution. Returns {key: [{workId, index}]} for groups of two or more.
export function conflicts(records){
  const groups={};
  for(const w of records)(w.items||[]).forEach((it,index)=>{if(it.status!=='open')return;
    // Only different rewrites of one decision clash. New judgments of one kind under a 해결법 can all hold together
    // (several 기능 are normal), so they are not conflicts (found testing on the live service, 2026-11-19).
    const key=it.type==='claim'&&['changes','replaces'].includes(it.relation)?`d:${it.decision}`:null;
    if(key)(groups[key]??=[]).push({workId:w.id,index,text:it.text});});
  return Object.fromEntries(Object.entries(groups).filter(([,g])=>new Set(g.map(x=>x.text)).size>1));
}
// What the team sees first: how many decisions agents implemented, how many proposals wait, how many clash.
export function workSummary(records){
  const items=records.flatMap(w=>w.items||[]);
  return {records:records.length,implemented:items.filter(i=>i.relation==='implements'&&i.status==='applied').length,open:items.filter(i=>i.status==='open').length,conflicts:Object.keys(conflicts(records)).length};
}

// Stores a work record; 'implements' marks the decision at once (evidence only, the decision itself does not change).
// Images (charts drawn as images), Markdown tables and links an AI attaches to a proposal (2026-11-20, user: "AI들이 올리는 거면
// 진짜로 사진이나 표나 그래프 같은 것들도 노드에 잘 넣거나"). Images go to the project's files under ai-{uid}; the proposal keeps one
// material page, which becomes a 관련 자료 node when the team adopts it.
const IMAGE_TYPES={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif'};
export async function attachmentsFor(input,{projectId,uid,workId,bucket}){
  const out={...input};let n=0;
  for(const list of ['claims','new_judgments','choices']){
    if(!Array.isArray(input[list]))continue;
    out[list]=await Promise.all(input[list].map(async(x,i)=>{
      if(x?.attachments==null)return x;
      if(!Array.isArray(x.attachments)||x.attachments.length>4)error('invalid-argument','attachments는 제안마다 4개까지예요.');
      const blocks=[];
      for(const [j,a] of x.attachments.entries()){
        const title=typeof a?.title==='string'?a.title.trim().slice(0,200):'';
        if(a?.kind==='table'){if(!str(a.markdown,1800)||!/^\s*\|/.test(a.markdown))error('invalid-argument','table에는 | 로 시작하는 Markdown 표(1,800자 이내)를 적어 주세요.');blocks.push(blockInput({kind:'text',text:(title?`**${title}**\n\n`:'')+a.markdown.trim()}));}
        else if(a?.kind==='link'){blocks.push(blockInput({kind:'link',url:String(a.url||''),...(title?{text:title}:{})}));}
        else if(a?.kind==='image'){
          const ext=IMAGE_TYPES[a.type];if(!ext||typeof a.data!=='string'||a.data.length>2100000)error('invalid-argument','image에는 type(image/png, jpeg, webp, gif)과 base64 data(1.5MB 이하)를 적어 주세요.');
          const buf=Buffer.from(a.data.replace(/^data:[^,]*,/,''),'base64');if(!buf.length||buf.length>1572864)error('invalid-argument','이미지는 1.5MB까지예요.');
          if(!bucket)error('failed-precondition','지금은 이미지를 받을 수 없어요.');
          if(++n>8)error('invalid-argument','이미지는 한 번에 8개까지예요.');
          const path=`projects/${projectId}/files/ai-${uid}/${workId}-${hash(a.data).slice(0,12)}-${list[0]}${i}-${j}.${ext}`;
          await bucket.file(path).save(buf,{contentType:a.type,resumable:false});
          blocks.push(blockInput({kind:'image',file:{path,name:(title||'image').slice(0,90)+'.'+ext,size:buf.length,type:a.type},...(title?{text:title}:{})}));
        }else error('invalid-argument','attachments의 kind는 image, table, link 중 하나예요.');
      }
      return blocks.length?{...x,material:{text:'',blocks}}:x;
    }));
  }
  return out;
}

// The AI names decisions before coding. Keep that basis even if the team changes a decision while it works.
const OUTCOMES=['as_decided','differs'];
export async function startWork(db,projectId,uid,input){
  const ids=input.decisions;
  if(!Array.isArray(ids)||!ids.length||ids.length>10||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)error('invalid-argument','decisions에는 이번에 다룰 결정 id를 1~10개 적어 주세요.');
  if(!str(input.plan,500))error('invalid-argument','plan에 무엇을 할지 한두 문장(500자 이내)으로 적어 주세요.');
  if(input.request_id!=null&&(typeof input.request_id!=='string'||!/^[a-f\d]{24}$/.test(input.request_id)))error('invalid-argument','request_id는 24자리 소문자 16진수예요.');
  const ref=db.doc(`tmgo_projects/${projectId}`),record=ref.collection('workRecords').doc(input.request_id||randomBytes(12).toString('hex')),now=Date.now();
  return db.runTransaction(async tx=>{
    const project=(await tx.get(ref)).data();joined(project,uid);
    if(!aiAllowed((await tx.get(db.doc(`tmgo_private/${uid}`))).data(),projectId))error('permission-denied','이 프로젝트의 내 AI 접근이 꺼져 있어요.');
    const prev=(await tx.get(record)).data();
    if(prev){
      if(prev.by!==uid||!prev.startedAt||JSON.stringify(prev.items.filter(i=>i.declared&&i.relation==='implements').map(i=>i.decision))!==JSON.stringify(ids)||(prev.plan||prev.summary)!==input.plan.trim())error('already-exists','다른 작업이 쓰고 있는 request_id예요.');
      return {workId:record.id,submitted:!!prev.submittedAt};
    }
    const current=new Map(decisions(project).map(d=>[d.id,d])),missing=ids.filter(id=>!current.has(id));
    if(missing.length)error('invalid-argument',`지금 유효한 결정이 아니에요: ${missing.join(', ')}. get_context로 id를 확인해 주세요.`);
    if(input.topic!=null&&(typeof input.topic!=='string'||!topics(project).some(c=>c.id===input.topic)))error('invalid-argument','topic에는 list_topics나 get_topic에 나온 안건 id를 적어 주세요.');
    const doc={by:uid,agent:typeof input.agent==='string'?input.agent.slice(0,80):'',summary:input.plan.trim(),details:'',artifacts:[],
      items:ids.map(id=>({type:'claim',decision:id,decisionText:current.get(id).text,relation:'implements',text:'',status:'working',declared:true})),
      basis:Object.fromEntries(ids.map(id=>[id,version(current.get(id).text)])),createdAt:now,startedAt:now,...(input.topic?{topic:input.topic}:{})};
    tx.set(record,doc);
    tx.update(ref,{workRevision:(project.workRevision||0)+1,updatedAt:now,...logged(project,uid,now,{type:'work.start',workId:record.id,summary:doc.summary.slice(0,120)})});
    return {workId:record.id,submitted:false};
  });
}
// The outcome per declared decision, checked against the record: every declared decision once, a text when it differs.
export function declaredItems(prev,outcomes){
  const declared=(prev.items||[]).filter(i=>i.declared&&i.relation==='implements');
  if(!Array.isArray(outcomes)||outcomes.length!==declared.length)error('invalid-argument',`outcomes에 시작할 때 밝힌 결정(${declared.map(i=>i.decision).join(', ')})마다 결과를 하나씩 적어 주세요.`);
  const by=new Map(outcomes.map(o=>[o?.decision,o]));
  if(by.size!==declared.length)error('invalid-argument','outcomes의 decision이 겹쳐요.');
  return declared.flatMap(item=>{
    const o=by.get(item.decision);
    if(!o||!OUTCOMES.includes(o.result))error('invalid-argument',`${item.decision}의 result는 as_decided(결정대로) 또는 differs(달라짐)예요.`);
    if(o.result==='differs'&&!str(o.text,2000))error('invalid-argument',`${item.decision}이 결정과 어떻게 달라졌는지 text(2,000자 이내)에 적어 주세요.`);
    const text=typeof o.text==='string'?o.text.trim().slice(0,2000):'';
    const result={...item,text,outcome:o.result,status:o.result==='as_decided'?'applied':'recorded'};
    return o.result==='differs'?[result,{type:'claim',decision:item.decision,relation:'changes',text,status:'open',declared:true}]:[result];
  });
}

export async function submitWork(db,projectId,uid,input,{bucket=null,allowEmpty=false,inspection=null,requireConfirmation=false}={}){
  if(input.work_id!=null&&(typeof input.work_id!=='string'||!/^[a-f\d]{24}$/.test(input.work_id)))error('invalid-argument','work_id에는 start_work가 준 작업 id를 적어 주세요.');
  const started=input.work_id!=null;
  const confirmed=typeof input.confirmation==='string'&&!!input.confirmation.trim();
  if(input.confirmation!=null&&(!confirmed||input.confirmation.length>4000))error('invalid-argument','confirmation에는 실제 사용자 답변을 4,000자 이내로 적어 주세요.');
  if(requireConfirmation&&!started&&!input.evidence_only&&!confirmed)error('failed-precondition','먼저 현재 AI 대화에서 사용자에게 물어보고, 실제 답변을 confirmation에 담아 보내 주세요. 별도의 올리기 지시는 필요 없어요.');
  if(input.request_id!=null&&(typeof input.request_id!=='string'||!/^[a-f0-9]{24}$/.test(input.request_id)))error('invalid-argument','request_id는 24자리 hex로 적어 주세요.');
  const submissionHash=hash(JSON.stringify(input));
  const ref=db.doc(`tmgo_projects/${projectId}`),record=ref.collection('workRecords').doc(started?input.work_id:input.request_id||randomBytes(12).toString('hex'));
  if(!str(input.summary,500))error('invalid-argument','summary(500자 이내)를 적어 주세요.');
  if(['맵점검','mapcheck'].includes(input.summary.replace(/\s/g,'').toLowerCase()))error('failed-precondition','지원이 종료된 점검 요청이에요. 새 구현이나 조사 작업으로 올려 주세요.');
  const artifacts=input.artifacts??[];if(!Array.isArray(artifacts)||artifacts.length>10||artifacts.some(a=>!str(typeof a==='string'?a:a?.url,500)))error('invalid-argument','artifacts는 링크 10개까지예요.');
  if(input.details!=null&&!str(input.details,20000))error('invalid-argument','details는 20,000자 이내로 적어 주세요.');
  const evidenceOnly=input.evidence_only===true;
  if(started&&evidenceOnly)error('invalid-argument','시작한 구현 작업에는 결정별 outcomes를 올려 주세요. evidence_only와 함께 쓸 수 없어요.');
  if(input.evidence_only!=null&&typeof input.evidence_only!=='boolean')error('invalid-argument','evidence_only는 true 또는 false예요.');
  if(evidenceOnly&&(!str(input.topic,200)||(!input.details&&!artifacts.length)||
    [input.claims,input.new_judgments,input.audience_questions].some(list=>list!=null&&(!Array.isArray(list)||list.length))))
    error('invalid-argument','확인 결과에는 안건과 결과 설명 또는 링크를 넣어 주세요. 결정 변경은 별도로 제안하세요.');
  let project=(await ref.get()).data();joined(project,uid);
  if(input.request_id&&!started){const previous=(await record.get()).data();if(previous){
    if(!aiAllowed((await db.doc(`tmgo_private/${uid}`).get()).data(),projectId))error('permission-denied','이 프로젝트의 내 AI 접근이 꺼져 있어요.');
    if(previous.by!==uid||previous.submissionHash!==submissionHash)error('already-exists','같은 request_id에 다른 결정이 있어요.');
    return {workId:record.id,items:previous.items.map((it,index)=>({index,...it})),repeated:true};}}
  // General work logs never manufacture judgments. Old structured records remain readable for compatibility.
  let claimInput=input;
  if(!evidenceOnly&&!allowEmpty&&!started&&![input.claims,input.new_judgments,input.audience_questions,input.choices].some(x=>x?.length))
    error('invalid-argument','사용자가 확인한 결정을 claims나 new_judgments로 적어 주세요. 작업 설명에서 결정을 자동 생성하지 않아요.');
  if(confirmed&&(input.choices?.length||input.claims?.some(c=>c.relation==='questions')))
    error('failed-precondition','답을 기다리는 질문은 현재 사용자와 먼저 이야기해 주세요. 확인된 결정만 보내 주세요.');
  const now=Date.now();
  claimInput=await attachmentsFor({...claimInput,choices:input.choices},{projectId,uid,workId:record.id,bucket});
  return db.runTransaction(async tx=>{
    project=(await tx.get(ref)).data();joined(project,uid);
    if(!aiAllowed((await tx.get(db.doc(`tmgo_private/${uid}`))).data(),projectId))error('permission-denied','이 프로젝트의 내 AI 접근이 꺼져 있어요.');
    if(inspection){
      const checked=(await tx.get(ref.collection('workChecks').doc(inspection.check_id))).data();
      if(checked?.status!=='continue'||checked.workId!==(input.work_id||null)||checked.by!==uid||checked.contentHash!==hash(submissionContent(input))||checked.contextHash!==reviewContext(project))error('failed-precondition','팀 맥락이나 작업 내용이 바뀌었어요. 새 기준으로 다시 검사해 주세요.');
    }
    if(input.request_id&&!started){const previous=(await tx.get(record)).data();if(previous){
      if(previous.by!==uid||previous.submissionHash!==submissionHash)error('already-exists','같은 request_id에 다른 결정이 있어요.');
      return {workId:record.id,items:previous.items.map((it,index)=>({index,...it})),repeated:true};}}
    let items=workItems(claimInput,decisions(project)),prev=null;
    if(started){
      prev=(await tx.get(record)).data();
      if(!prev?.startedAt||prev.by!==uid)error('not-found','start_work로 시작한 내 작업을 찾지 못했어요. work_id를 확인해 주세요.');
      if(prev.submittedAt)error('failed-precondition','이미 올린 작업이에요. 이어서 한 일은 새로 start_work로 시작해 주세요.');
      if(items.some(it=>it.relation==='implements'&&prev.items.some(p=>p.decision===it.decision)))error('invalid-argument','시작할 때 밝힌 결정의 구현 결과는 outcomes에만 적어 주세요.');
      items=[...declaredItems(prev,input.outcomes),...items];
    }else if(input.outcomes!=null)error('invalid-argument','outcomes는 start_work로 시작한 작업(work_id)에만 적어요.');
    // 안건 이어받기 (mcp-topic.mjs): which topic this work answers and which decision versions it worked from.
    if(input.topic!=null&&(typeof input.topic!=='string'||!topics(project).some(c=>c.id===input.topic)))error('invalid-argument','topic에는 list_topics나 get_topic에 나온 안건 id를 적어 주세요.');
    let basis;try{basis=basisInput(input.based_on,project);}catch(e){error('invalid-argument',e.message);}
    if(confirmed&&Object.entries(basis).some(([id,v])=>version(decisions(project).find(d=>d.id===id)?.text||'')!==v))error('failed-precondition','근거 결정이 바뀌었어요. 최신 맥락을 읽고 사용자 답변과 다시 대조해 주세요.');
    // Legacy unconfirmed structured records remain private for compatibility (2026-11-24, user: "일단 담당자에게 보이게 하고 그 다음에 팀으로 넘기도록 해야하지 않을까?"): what the team would
    // decide waits with the person whose AI sent it (forwarded:false) until they pass it on (work.forward). A result that differs from
    // a decision the work started from (declared) goes to the team at once: the person cannot keep a broken decision to themselves.
    items=items.map(it=>it.status==='open'&&it.type!=='audience'&&!it.declared?{...it,forwarded:false}:it);
    // Confirmed judgments of every kind are immediately usable; the team reviews them later.
    let placed=project;
    items=items.map(it=>{
      if(!confirmed||!(it.type==='new'||it.type==='claim'&&['refines','changes','replaces'].includes(it.relation)))return it;
      const target=it.type==='claim'?decisions(placed).find(d=>d.id===it.decision):null;
      if(it.type==='claim'&&(!target||activeTarget(placed,target.id))){if(confirmed)error('failed-precondition','진행 중인 회의의 결정은 회의에서 확인해 주세요.');return it;}
      const {update,adopted}=placeItem(placed,{items},it,{uid,now,workId:record.id,target,personal:true});placed={...placed,...update};
      return {...it,status:'adopted',adoptedNode:adopted,decidedBy:uid,decidedAt:now,personal:true};
    });
    const doc={...(prev||{}),...(confirmed?{confirmation:input.confirmation.trim()}:{}),...(input.request_id?{submissionHash}:{}),by:uid,agent:typeof input.agent==='string'&&input.agent?input.agent.slice(0,80):prev?.agent||'',summary:input.summary.trim(),details:input.details||'',artifacts:artifacts.map(a=>typeof a==='string'?{url:a}:{url:a.url,title:String(a.title||'').slice(0,120)}),items,createdAt:prev?.createdAt||now,...(prev?{plan:prev.summary,submittedAt:now}:{}),...(input.topic?{topic:input.topic}:{}),...((prev?.basis||Object.keys(basis).length)?{basis:{...basis,...prev?.basis}}:{})};
    const marks={...project.mapImplemented};
    const stale=new Set(staleBasis(doc,project).map(d=>d.id));
    items.forEach((it,index)=>{if(it.relation==='implements'&&it.status==='applied'&&!stale.has(it.decision))marks[it.decision]=[...(marks[it.decision]||[]),{workId:record.id,index,summary:doc.summary,url:doc.artifacts[0]?.url||'',by:uid,at:now}].slice(-20);});
    if(inspection){doc.contextChecked={id:inspection.check_id,contextHash:inspection.context_hash,model:inspection.model,at:now};doc.inspection={id:inspection.check_id,status:'continue',summary:inspection.summary,questions:[],at:now};if(input.answer)doc.inspectionAnswer={answer:input.answer,checkId:input.previous_check,at:now};}
    tx.set(record,doc);
    const map=placed===project?{}:{mapNodes:placed.mapNodes||{},mapEdits:placed.mapEdits||{},mapRevision:placed.mapRevision};
    meetingSize(project,{...map});
    tx.update(ref,{...map,mapImplemented:marks,workRevision:(project.workRevision||0)+1,updatedAt:now,...logged(placed,uid,now,{type:'work.submit',workId:record.id,summary:doc.summary.slice(0,120)})});
    return {workId:record.id,items:items.map((it,i)=>({index:i,...it}))};
  });
}

export function researchRequests(project,uid){
  return Object.entries(project.prepResearch||{}).filter(([,r])=>r.uid===uid).map(([id,{topic,question,seenAt}])=>({id,topic,question,...(seenAt?{seenAt}:{})}));
}

// Only mark requests included in the tool response, and only for their requester.
export async function markRequestsSeen(db,projectId,uid,field,ids){
  const ref=db.doc(`tmgo_projects/${projectId}`);
  return db.runTransaction(async tx=>{
    const project=(await tx.get(ref)).data();
    const own=(await tx.get(db.doc(`tmgo_private/${uid}`))).data();
    if(!project||project.deletedAt||!project.memberIds?.includes(uid)||!aiAllowed(own,projectId))return false;
    const requests=project[field]||{},pending=ids.filter(id=>requests[id]?.uid===uid&&!requests[id].seenAt);
    if(!pending.length)return false;
    const now=Date.now();
    const update=Object.fromEntries(pending.map(id=>[`${field}.${id}.seenAt`,now]));
    tx.update(ref,{...update,workRevision:(project.workRevision||0)+1});
    return true;
  });
}

const sourceUrls=urls=>Array.isArray(urls)&&urls.length<=10&&urls.every(url=>typeof url==='string'&&url.length<=500&&URL.canParse(url)&&/^https?:\/\//i.test(url));
function preparationPages(pages,research=false){
  if(pages==null)return null;
  if(!Array.isArray(pages)||!pages.length||pages.length>12||pages.some(p=>!p||typeof p.title!=='string'||p.title.length>120||typeof p.text!=='string'||p.text.length>20000||(!p.text.trim()&&(research||!p.title.trim()))||research&&!sourceUrls(p.sources))
    ||pages.reduce((n,p)=>n+p.text.length,0)>40000)error('invalid-argument','페이지는 12장, 전체 본문은 40,000자까지예요. 각 페이지의 제목과 본문을 확인해 주세요.');
  return pages.map(p=>({title:p.title.trim(),text:p.text.trim(),...(research?{sources:[...new Set(p.sources)]}:{})}));
}

const preparationMarkdown=pages=>pages.map(p=>[p.title?'## '+p.title:'',p.text,...(p.sources?.length?['출처',...p.sources.map(url=>'- <'+url+'>')]:[])].filter(Boolean).join('\n\n')).join('\n\n---\n\n');

export async function submitResearch(db,projectId,uid,input,agent){
  if(!str(input.summary,120))error('invalid-argument','summary에는 120자 이내의 결과 제목을 적고, 요약 문단은 페이지 본문에 넣어 주세요.');
  const pages=preparationPages(input.pages,true),urls=input.sources??[];
  if(typeof input.request!=='string'||!(/^[a-f0-9]{24}$/).test(input.request)
    ||!pages&&(!str(input.details,20000)||!sourceUrls(urls)))error('invalid-argument','요청 ID, 조사 내용과 출처 주소를 확인해 주세요.');
  const ref=db.doc(`tmgo_projects/${projectId}`),record=ref.collection('workRecords').doc(input.request),now=Date.now();
  return db.runTransaction(async tx=>{
    const project=(await tx.get(ref)).data();joined(project,uid);
    if(!aiAllowed((await tx.get(db.doc(`tmgo_private/${uid}`))).data(),projectId))error('permission-denied','이 프로젝트의 내 AI 접근이 꺼져 있어요.');
    const pending={...project.prepResearch},request=pending[input.request];
    if(request?.uid!==uid)error('failed-precondition','진행 중인 내 조사 요청을 찾지 못했어요.');
    delete pending[input.request];
    const doc={by:uid,agent:agent||'AI',research:true,summary:input.summary.trim(),details:pages?preparationMarkdown(pages):input.details.trim(),artifacts:pages?[]:[...new Set(urls)].map(url=>({url})),...(pages?{pages}:{}),items:[],topic:request.topic,createdAt:now};
    tx.set(record,doc);
    tx.update(ref,{prepResearch:pending,workRevision:(project.workRevision||0)+1,updatedAt:now,...logged(project,uid,now,{type:'topic.prepare',workId:record.id,summary:doc.summary})});
    return record.id;
  });
}

// The team's choice on one proposal, in the service. adopt applies it to the map (new node, rewrite or rebuttal); discuss
// opens a follow-up on the decision for the next meeting; exclude closes it. The decision before a rewrite stays in the map log.
export async function workAction(action,input,{db,uid,fetch:fetchImpl,bucket}){
  // 내 AI 연결 (D329, user: "MCP는 사람마다 각자 설정에서 설정하고"): the account settings list every connection a person made,
  // their own login connection that follows the open project and the tokens they made in each project. Cutting one here uses
  // the same path as the project screen, so the project's team list loses it too.
  if(action==='mcp.mine'){
    const ownRef=db.doc(`tmgo_private/${uid}`);
    if(input?.op==='create'){
      if(!str(input.label,40))error('invalid-argument','연결 이름(40자 이내)을 적어 주세요.');
      const token='tmgo_'+randomBytes(24).toString('hex'),h=hash(token),grant=h.slice(0,12),now=Date.now();
      await db.runTransaction(async tx=>{
        const personal=(await tx.get(ownRef)).data()?.mcpTokens||{};
        if(Object.keys(personal).length>=5)error('resource-exhausted','연결은 한 사람당 5개까지예요.');
        const entry={uid,label:input.label.trim(),write:input.write===true,follow:true,createdAt:now,hash:h};
        tx.set(ownRef,{mcpTokens:{[grant]:entry}},{merge:true});
        tx.set(db.doc(`tmgo_mcp_tokens/${h}`),{uid,grant,label:entry.label,write:entry.write,follow:true,createdAt:now});
      });
      return {token,id:'u:'+grant};
    }
    const own=(await ownRef.get()).data()||{},snap=await db.collection('tmgo_projects').where('memberIds','array-contains',uid).get();
    const live=snap.docs.filter(d=>!d.data().deletedAt);
    if(input?.op==='revoke'){
      const id=typeof input.id==='string'?input.id:'';
      if(id.startsWith('u:')){
        const grant=id.slice(2),e=own.mcpTokens?.[grant];if(!e)error('invalid-argument','연결을 찾지 못했어요.');
        if(e.hash){const r=(await db.doc(`tmgo_mcp_tokens/${e.hash}`).get()).data();await db.doc(`tmgo_mcp_tokens/${e.hash}`).delete();if(r?.access)await db.doc(`tmgo_mcp_tokens/${r.access}`).delete();}
        const {FieldValue}=await import('firebase-admin/firestore');await db.doc(`tmgo_private/${uid}`).set({mcpTokens:{[grant]:FieldValue.delete()}},{merge:true});
        for(const d of live)if(d.data().mcpTokens?.[id]){const rest={...d.data().mcpTokens};delete rest[id];await d.ref.update({mcpTokens:rest});}
        return {ok:true};
      }
      const home=live.find(d=>d.id===input.projectId&&d.data().mcpTokens?.[id]?.uid===uid);if(!home)error('invalid-argument','연결을 찾지 못했어요.');
      return workAction('mcp.tokens',{projectId:home.id,op:'revoke',id},{db,uid});
    }
    const personal=Object.entries(own.mcpTokens||{}).map(([g,t])=>({...connection('u:'+g,t),projectId:null,projectName:null}));
    const inProjects=live.flatMap(d=>Object.entries(d.data().mcpTokens||{}).filter(([,t])=>t.uid===uid&&!t.follow).map(([id,t])=>({...connection(id,t),projectId:d.id,projectName:String(d.data().name||'')})));
    return {connections:[...personal,...inProjects].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)),projects:live.map(d=>({id:d.id,name:String(d.data().name||''),aiAllowed:aiAllowed(own,d.id)}))};
  }
  if(action==='mcp.runnerUpdate'){
    const own=(await db.doc(`tmgo_private/${uid}`).get()).data()||{};
    if(!Object.values(own.mcpTokens||{}).some(t=>t.runner))error('not-found','연결된 내 AI 실행기가 없어요.');
    return {update:true};
  }
  const ref=db.doc(`tmgo_projects/${typeof input?.projectId==='string'&&/^[a-f\d]{32}$/.test(input.projectId)?input.projectId:error('invalid-argument','프로젝트를 확인해 주세요.')}`);
  if(action==='mcp.projectFolder'){
    if(Object.keys(input).some(k=>!['projectId','recipient','nonce','mode'].includes(k)))error('invalid-argument','폴더 경로는 이 컴퓨터의 연결 화면에서만 선택해 주세요.');
    const project=(await ref.get()).data();joined(project,uid);
    const own=(await db.doc(`tmgo_private/${uid}`).get()).data()||{};
    // Managing a local folder stays possible when AI access is off, so the person can disconnect it.
    const route=mineConnections(project,uid,own).filter(t=>t.runner&&t.write&&(t.oauth||t.lastUsedAt)&&(!input.recipient||t.id===input.recipient)).sort((a,b)=>(b.lastUsedAt||0)-(a.lastUsedAt||0))[0];
    if(!route)error('failed-precondition','먼저 내 AI 연결을 켜 주세요.');
    if(Number(route.runnerVersion||0)<26)error('failed-precondition','내 AI 연결을 업데이트한 뒤 폴더를 연결해 주세요.');
    const nonce=input.nonce||randomBytes(16).toString('hex'),mode=input.mode||'manage';
    if(!/^[a-f\d]{32}$/.test(nonce)||!['status','manage'].includes(mode))error('invalid-argument','폴더 연결 요청을 확인해 주세요.');
    await db.doc(`tmgo_private/${uid}`).set({folderRequest:{nonce,project:ref.id,provider:route.runner,at:Date.now()}},{merge:true});
    return {folder:{project:ref.id,name:String(project.name||'').slice(0,120),provider:route.runner,nonce,mode}};
  }
  if(action==='decks.list'){
    const project=(await ref.get()).data();joined(project,uid);
    if(!project.deckArchiveReady)return {items:resultFiles(project.decks),next:null};
    const archive=ref.collection('deckResults');
    let page=archive.orderBy('createdAt','desc');
    if(input.after!=null){
      if(typeof input.after!=='string'||!/^[a-f\d]{16}$/.test(input.after))error('invalid-argument','결과물 목록을 확인해 주세요.');
      const cursor=await archive.doc(input.after).get();
      if(!cursor.exists)error('not-found','결과물을 찾지 못했어요.');
      page=page.startAfter(cursor);
    }
    const {docs}=await page.limit(21).get(),items=Object.fromEntries(docs.slice(0,20).map(doc=>[doc.id,doc.data()]));
    return {items:resultFiles(items),next:docs.length>20?docs[19].id:null};
  }
  // Claude 앱에서 열기 (2026-11-26, user: "붙여줘", 경로는 연결 프로그램이 열기): the requester asks their runner to open the report
  // conversation in the Claude app. Only the request and run ids go out (live.mjs signal); the runner turns them into its own folder,
  // so the computer's absolute path still never reaches the service.
  if(action==='decks.openChat'){
    if(typeof input.request!=='string'||!/^[a-f\d]{24}$/.test(input.request))error('invalid-argument','요청을 확인해 주세요.');
    const mode=['app','ide'].includes(input.mode)?input.mode:null;
    const project=(await ref.get()).data();joined(project,uid);
    const job=project.deckRequests?.[input.request];
    if(job?.uid!==uid||job.run?.stage!=='chatting'||!(job.run.until>Date.now())||!['claude','codex','antigravity'].includes(job.run.provider))error('not-found','대화하며 만드는 문서를 찾지 못했어요.');
    return {open:{request:input.request,run:job.run.id,provider:job.run.provider,...(mode?{mode}:{})}};
  }
  // 이어서 작업 (decks.mjs BUNDLE_FILES): any teammate continues from a result. The job goes to their own runner, which opens a
  // conversation in a folder holding that version's file and working context; what it sends back is the line's next version.
  // A failed request from the same result is replaced.
  if(action==='decks.continue'){
    if(typeof input.deckId!=='string'||!/^[a-f\d]{16}$/.test(input.deckId))error('invalid-argument','결과물을 확인해 주세요.');
    const branch=input.branch===true;
    const ownRef=db.doc(`tmgo_private/${uid}`),archived=ref.collection('deckResults').doc(input.deckId);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      const own=(await tx.get(ownRef)).data()||{},deck=(await tx.get(archived)).data()||project.decks?.[input.deckId];
      if(!deck)error('not-found','결과물을 찾지 못했어요.');
      const ext=deckExt(deck);if(!CONTINUABLE.includes(ext))error('failed-precondition','PPTX, DOCX, HWPX, Markdown 결과물에서 이어서 작업할 수 있어요.');
      const current=project.deckRequests||{},mine=r=>r.uid===uid&&r.from===input.deckId&&!!r.branch===branch,open=Object.values(current).find(r=>mine(r)&&!r.failure);
      if(open)return {id:open.id};
      if(input.recipient!=null&&typeof input.recipient!=='string')error('invalid-argument','맡길 AI를 확인해 주세요.');
      const route=runnerConnection(project,ref.id,uid,own,input.recipient||undefined);
      if(!route)error('failed-precondition','문서 자동 실행 연결을 먼저 켜 주세요.');
      const kept=Object.fromEntries(Object.entries(current).filter(([,r])=>!mine(r)));
      if(Object.keys(kept).length>=12)error('resource-exhausted','기다리는 요청이 많아요. 앞의 요청이 끝난 뒤 다시 해 주세요.');
      const id=randomBytes(12).toString('hex'),now=Date.now();
      const job={id,uid,kind:deck.kind||'ppt',title:deck.title,named:true,outline:'',from:input.deckId,...(branch?{branch:true}:{}),target:'result:'+input.deckId,brief:{...(deck.brief||{}),format:ext},recipient:route.id,runner:route.runner,...execution(input,route),createdAt:now};
      tx.update(ref,{deckRequests:{...kept,[id]:job},workRevision:(project.workRevision||0)+1,updatedAt:now});
      return {id};
    });
  }
  if(action==='decks.delete'){
    if(typeof input.deckId!=='string'||!/^[a-f\d]{16}$/.test(input.deckId))error('invalid-argument','결과물을 확인해 주세요.');
    const archiveRef=ref.collection('deckResults').doc(input.deckId);
    const removed=await db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      const archived=(await tx.get(archiveRef)).data(),deck=archived||project.decks?.[input.deckId];
      if(!deck)error('not-found','결과물을 찾지 못했어요.');
      if(deck.by!==uid&&project.ownerId!==uid)error('permission-denied','올린 사람이나 프로젝트 소유자만 지울 수 있어요.');
      if(archived)tx.delete(archiveRef);
      const nextDecks={...project.decks};delete nextDecks[input.deckId];
      const now=Date.now();
      tx.update(ref,{decks:nextDecks,workRevision:(project.workRevision||0)+1,updatedAt:now,...logged(project,uid,now,{type:'deck.delete',deckId:input.deckId,summary:String(deck.title||'').slice(0,120)})});
      return deck;
    });
    if(bucket){
      const prefix=`projects/${ref.id}/files/`;
      const paths=[removed.file?.path,removed.previewPdf,...(removed.previews||[]),removed.script,...Object.values(removed.bundle||{})].filter(p=>typeof p==='string'&&p.startsWith(prefix)&&!p.includes('..'));
      await Promise.allSettled(paths.map(p=>bucket.file(p).delete({ignoreNotFound:true})));
    }
    return {deleted:true,deckId:input.deckId};
  }
  if(action==='decks.cancel')return db.runTransaction(async tx=>{
    const project=(await tx.get(ref)).data();joined(project,uid);
    if(typeof input.request!=='string'||!/^[a-f\d]{24}$/.test(input.request))error('invalid-argument','요청을 확인해 주세요.');
    const pending=project.deckRequests||{},entry=pending[input.request];
    if(entry?.uid!==uid)error('not-found','내 요청을 찾지 못했어요.');
    const next={...pending};delete next[input.request];
    tx.update(ref,{deckRequests:next,workRevision:(project.workRevision||0)+1,updatedAt:Date.now()});
    return {cancelled:true};
  });
  if(['mcp.access','mcp.teamSetup','mcp.teamCatalog','mcp.setupUpdate','decks.request'].includes(action)){
    const ownRef=db.doc(`tmgo_private/${uid}`);
    const resolved=action==='mcp.teamCatalog'&&input.op==='add'?await resolveGithub(input.url,fetchImpl):null;
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      if(action==='mcp.teamCatalog'){
        if(project.ownerId!==uid)error('permission-denied','프로젝트 소유자가 팀 AI 설정을 바꿀 수 있어요.');
        const custom=project.aiCustomPackages||{},now=Date.now();
        if(input.op==='add'){
          if(!['harness','skill','plugins'].includes(input.category)||!AI_PURPOSES.includes(input.purpose))error('invalid-argument','분류와 용도를 골라 주세요.');
          if(Object.keys(custom).length>=CUSTOM_LIMIT)error('resource-exhausted',`직접 넣은 도구는 ${CUSTOM_LIMIT}개까지예요.`);
          if(Object.values(custom).some(c=>c.repo===resolved.repo&&(c.path||'')===resolved.path)||Object.values(TEAM_AI_CATALOG).some(c=>c.repo===resolved.repo&&(c.path||'')===resolved.path))error('already-exists','이미 목록에 있는 도구예요.');
          const id='custom-'+randomBytes(4).toString('hex'),name=(resolved.path?resolved.path.split('/').at(-1):resolved.repo.split('/')[1]).slice(0,60);
          const entry={id,category:input.category,name,purpose:input.purpose,description:resolved.description,repo:resolved.repo,ref:resolved.ref,...(resolved.path?{path:resolved.path}:{}),url:`https://github.com/${resolved.repo}/tree/${resolved.ref}${resolved.path?'/'+resolved.path:''}`,custom:true,by:uid,addedAt:now};
          tx.update(ref,{[`aiCustomPackages.${id}`]:entry,workRevision:(project.workRevision||0)+1,updatedAt:now});
          return {customTools:Object.values({...custom,[id]:entry})};
        }
        if(input.op==='remove'){
          if(!Object.hasOwn(custom,input.id))error('not-found','지울 도구를 찾지 못했어요.');
          const rest={...custom};delete rest[input.id];const aiTeamPackages=(project.aiTeamPackages||[]).filter(id=>id!==input.id),own=(await tx.get(ownRef)).data();
          tx.update(ref,{aiCustomPackages:rest,aiTeamPackages,workRevision:(project.workRevision||0)+1,updatedAt:now});
          return {customTools:Object.values(rest),setupUpdate:setupUpdate({...project,aiCustomPackages:rest,aiTeamPackages},own,ref.id)};
        }
        if(!(Object.hasOwn(TEAM_AI_CATALOG,input.id)||Object.hasOwn(custom,input.id))||typeof input.enabled!=='boolean')error('invalid-argument','설정 항목을 확인해 주세요.');
        const ids=new Set(project.aiTeamPackages||[]);
        if(input.enabled)ids.add(input.id);else ids.delete(input.id);
        const aiTeamPackages=[...ids],own=(await tx.get(ownRef)).data();
        tx.update(ref,{aiTeamPackages,workRevision:(project.workRevision||0)+1,updatedAt:Date.now()});
        return {setupUpdate:setupUpdate({...project,aiTeamPackages},own,ref.id)};
      }
      if(action==='mcp.teamSetup'){
        if(project.ownerId!==uid)error('permission-denied','프로젝트 소유자가 팀 AI 설정을 바꿀 수 있어요.');
        const setup={};
        for(const key of Object.keys(TEAM_SETUP)){
          const value=input.setup?.[key];
          if(typeof value?.enabled!=='boolean'||typeof value.text!=='string'||value.text.length>2000)error('invalid-argument','팀 AI 설정은 항목마다 2,000자까지예요.');
          setup[key]={enabled:value.enabled,text:value.text.trim()};
        }
        const own=(await tx.get(ownRef)).data();
        tx.update(ref,{aiTeamSetup:setup,workRevision:(project.workRevision||0)+1,updatedAt:Date.now()});return {setup,setupUpdate:setupUpdate({...project,aiTeamSetup:setup},own,ref.id)};
      }
      const own=(await tx.get(ownRef)).data()||{};
      if(action==='mcp.setupUpdate'){
        if(!canSend(project,uid,own,ref.id))error('failed-precondition','이 프로젝트에 작업을 올릴 수 있는 AI를 연결해 주세요.');
        const manifest=setupManifest(project),version=manifest.version,allIds=manifest.packages.map(p=>p.id);
        let chosenPackages=allIds;
        if(input.packages!==undefined){
          if(!Array.isArray(input.packages)||input.packages.some(id=>!allIds.includes(id)))error('invalid-argument','적용할 스킬이나 도구를 다시 확인해 주세요.');
          chosenPackages=[...new Set(input.packages)].sort();
        }
        const conns=mineConnections(project,uid,own).filter(t=>t.write&&(t.oauth||t.lastUsedAt));
        let chosenConns=null;
        if(input.connections!==undefined){
          if(!Array.isArray(input.connections))error('invalid-argument','적용할 연결을 확인해 주세요.');
          chosenConns=conns.filter(t=>input.connections.includes(t.id));
          if(!chosenConns.length)error('invalid-argument','적용할 연결을 하나 이상 골라 주세요.');
        }
        let targets=['claude','agents'];
        if(Array.isArray(input.targets)){
          const filtered=[...new Set(input.targets.filter(t=>['claude','agents'].includes(t)))];
          if(filtered.length)targets=filtered;
        }else if(chosenConns){
          const derived=new Set();
          for(const t of chosenConns){
            const tag=`${t.runner||''} ${t.label||''}`;
            if(/claude/i.test(tag))derived.add('claude');
            if(/codex|antigravity|gemini/i.test(tag))derived.add('agents');
          }
          if(derived.size)targets=[...derived];
        }
        const choice={version,packages:chosenPackages,includeRules:input.includeRules!==false,connections:chosenConns?chosenConns.map(t=>t.id):[],targets};
        tx.set(ownRef,{aiSetupRequests:{[ref.id]:version},aiSetupChoices:{[ref.id]:choice}},{merge:true});
        // The runner applies it without a word from the person (ai-jobs.mjs AGENT_KINDS setup); one waiting setup per person.
        // A setup that failed before is replaced by the new one.
        const route=chosenConns?(chosenConns.filter(t=>t.runner).sort((a,b)=>(b.lastUsedAt||0)-(a.lastUsedAt||0)||(b.createdAt||0)-(a.createdAt||0))[0]||null):runnerConnection(project,ref.id,uid,own);
        const mine=r=>r.uid===uid&&r.kind==='setup';
        const kept=Object.fromEntries(Object.entries(project.deckRequests||{}).filter(([,r])=>!(mine(r)&&r.failure)));
        if(route&&!Object.values(kept).some(mine)){
          if(Object.keys(kept).length!==Object.keys(project.deckRequests||{}).length)tx.update(ref,{deckRequests:kept});
          queueJob(tx,ref,{...project,deckRequests:kept},{uid,kind:'setup',title:'팀 AI 설정 적용',target:'setup:'+version,recipient:route.id,runner:route.runner});
        }
        return {setupUpdate:setupUpdate(project,{...own,aiSetupRequests:{[ref.id]:version},aiSetupChoices:{[ref.id]:choice}},ref.id)};
      }
      if(action==='mcp.access'){
        if(typeof input.enabled!=='boolean')error('invalid-argument','AI 접근 설정을 확인해 주세요.');
        const disabled=new Set(own.aiDisabledProjects||[]);
        if(input.enabled)disabled.delete(ref.id);else disabled.add(ref.id);
        tx.set(ownRef,{aiDisabledProjects:[...disabled]},{merge:true});return {enabled:input.enabled};
      }
      if(!canSend(project,uid,own,ref.id))error('failed-precondition','이 프로젝트에 작업을 올릴 수 있는 AI를 연결해 주세요.');
      const outlineId=input.outlineId||'',outline=outlineDocument(project.outline,outlineId);
      if(outlineId&&!validOutlineId(outlineId)||!outline?.sections?.length||!str(input.outline,80000))error('invalid-argument','개요를 확인해 주세요.');
      const savedBrief=(outlineId?project.outlineBriefs?.[outlineId]:project.deckBrief)||{};
      if(input.revision!==outline.revision)error('failed-precondition','최신 발표 구성을 불러온 뒤 다시 보내 주세요.');
      const kind=input.kind??'ppt';
      if(!['ppt','report'].includes(kind))error('invalid-argument','문서 종류를 확인해 주세요.');
      const current=project.deckRequests||{},previous=Object.values(current).find(r=>r.uid===uid&&!r.from&&(r.kind||'ppt')===kind&&(r.outlineId||'')===outlineId);
      if(previous)return {id:previous.id};
      if(input.briefRevision!==undefined&&input.briefRevision!==(savedBrief.revision||0))error('failed-precondition','팀원이 요청 조건을 바꿨어요. 최신 조건을 불러와 다시 확인해 주세요.');
      if(Object.keys(current).length>=12||Object.values(current).reduce((n,r)=>n+Buffer.byteLength(r.outline),Buffer.byteLength(input.outline))>192*1024)error('resource-exhausted','기존 발표 요청의 결과를 받은 뒤 다시 요청해 주세요.');
      const id=randomBytes(12).toString('hex');
      if(input.automatic!==undefined&&typeof input.automatic!=='boolean')error('invalid-argument','자동 실행 설정을 확인해 주세요.');
      const connections=mineConnections(project,uid,own).filter(t=>t.write&&(t.oauth||t.lastUsedAt));
      const route=input.recipient?connections.find(t=>t.id===input.recipient):input.automatic?runnerConnection(project,ref.id,uid,own):null;
      if((input.recipient&&!route)||(input.automatic&&!route?.runner))error('failed-precondition','문서 자동 실행 연결을 먼저 켜 주세요.');
      const recipient=route?.id||'',runner=route?.runner||'';
      const model=typeof input.model==='string'?input.model.trim():'',effort=input.effort??'';
      if(input.model!=null&&typeof input.model!=='string'||model.length>100||!['','low','medium','high','xhigh','max'].includes(effort))error('invalid-argument','모델과 추론 강도를 확인해 주세요.');
      const provider=route?.runner||documentProvider(route?.label);
      if(runner&&model&&!modelAllowed(provider,model,route?.models))error('invalid-argument','이 AI에서 쓸 수 있는 모델을 골라 주세요.');
      const execution=model||effort?{...(model?{model}:{}),...(effort?{effort}:{})}:null;
      const brief=briefSnapshot(kind,savedBrief);
      tx.update(ref,{[`deckRequests.${id}`]:{id,uid,kind,title:outline.name||project.name,...(outline.name?{named:true}:{}),outline:input.outline,...(outlineId?{outlineId}:{}),...(brief?{brief}:{}),...(recipient?{recipient}:{}),...(runner?{runner}:{}),...(execution?{execution}:{}),createdAt:Date.now()}});
      return {id};
    });
  }
  if(action==='mcp.tokens'){
    const project=(await ref.get()).data();joined(project,uid);
    if(input.op==='create'){
      if(!str(input.label,40))error('invalid-argument','연결 이름(40자 이내)을 적어 주세요.');
      const mine=Object.values(project.mcpTokens||{}).filter(t=>t.uid===uid);if(mine.length>=5)error('resource-exhausted','연결은 한 사람당 5개까지예요.');
      const token='tmgo_'+randomBytes(24).toString('hex'),h=hash(token),id=h.slice(0,12),now=Date.now();
      await db.doc(`tmgo_mcp_tokens/${h}`).set({uid,projectId:ref.id,write:input.write!==false,label:input.label.trim(),createdAt:now});
      await ref.update({[`mcpTokens.${id}`]:{uid,label:input.label.trim(),write:input.write!==false,createdAt:now,hash:h}});
      return {token,id};
    }
    // A person's own connection (u:{grant}) lives in their private registry; cutting it ends it everywhere.
    if(input.op==='revoke'&&typeof input.id==='string'&&input.id.startsWith('u:')){const grant=input.id.slice(2),t=project.mcpTokens?.[input.id],owner=t?.uid||uid;
      if(owner!==uid)error('permission-denied','개인 연결은 연결한 사람만 끊을 수 있어요.');
      const pref=db.doc(`tmgo_private/${owner}`),e=((await pref.get()).data()?.mcpTokens||{})[grant];
      if(e?.hash){const r=(await db.doc(`tmgo_mcp_tokens/${e.hash}`).get()).data();await db.doc(`tmgo_mcp_tokens/${e.hash}`).delete();if(r?.access)await db.doc(`tmgo_mcp_tokens/${r.access}`).delete();}
      const {FieldValue}=await import('firebase-admin/firestore');await pref.set({mcpTokens:{[grant]:FieldValue.delete()}},{merge:true});
      if(t){const rest={...project.mcpTokens};delete rest[input.id];await ref.update({mcpTokens:rest});}return {ok:true};}
    if(input.op==='revoke'){const t=project.mcpTokens?.[input.id];if(!t)error('invalid-argument','연결을 찾지 못했어요.');if(t.uid!==uid)error('permission-denied','다른 팀원의 연결은 끊을 수 없어요.');
      await db.doc(`tmgo_mcp_tokens/${t.hash}`).delete();const rest={...project.mcpTokens};delete rest[input.id];await ref.update({mcpTokens:rest});return {ok:true};}
    error('invalid-argument','연결 동작을 확인해 주세요.');
  }
  if(action==='topics.research'){
    const ownRef=db.doc(`tmgo_private/${uid}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      const own=(await tx.get(ownRef)).data();
      if(!canSend(project,uid,own,ref.id))error('failed-precondition','팀플을 읽고 작업을 올릴 수 있는 AI를 먼저 연결해 주세요.');
      const topic=input.topicId,card=topic==='pick-solution'?{title:'지금 팀이 검토 중인 해결법들은 어떤 차이와 제약이 있나요?'}:topics(project).find(c=>c.id===topic);
      if(!card||!project.prepTopics?.[topic])error('failed-precondition','이 안건은 지금 조사할 수 없어요.');
      // With the person's runner on, the AI starts on it at once (ai-jobs.mjs AGENT_KINDS); asking again re-sends a request
      // that waits without a job (one made before the runner) or whose run failed (the failed job is reused).
      const requests=researchRequests(project,uid),route=runnerConnection(project,ref.id,uid,own,input.recipient),jobs=Object.values(project.deckRequests||{});
      const existing=requests.find(r=>r.topic===topic),id=existing?.id||randomBytes(12).toString('hex'),question=existing?.question||card.question||card.title;
      const old=jobs.find(j=>j.uid===uid&&j.kind==='research'&&j.research===id);
      if(existing&&(!route||old&&!old.failure))return {research:requests,deckJobs:jobs.filter(r=>r.uid===uid).map(jobView)};
      if(!existing&&(requests.length>=10||Object.keys(project.prepResearch||{}).length>=80))error('resource-exhausted','기존 조사 요청의 결과를 받은 뒤 다시 요청해 주세요.');
      if(route&&!old&&jobs.length>=12)error('resource-exhausted','기다리는 요청이 많아요. 앞의 요청이 끝난 뒤 다시 해 주세요.');
      const now=Date.now(),jobId=old?.id||randomBytes(12).toString('hex');
      const updated={...project,prepResearch:{...project.prepResearch,[id]:{...project.prepResearch?.[id],uid,topic,question}}};
      const job=route&&{id:jobId,uid,kind:'research',title:question.slice(0,80),target:'research:'+id,research:id,outline:'',recipient:route.id,runner:route.runner,...execution(input,route),createdAt:now};
      tx.update(ref,{prepResearch:updated.prepResearch,...(job?{[`deckRequests.${jobId}`]:job,workRevision:(project.workRevision||0)+1,updatedAt:now}:{})});
      // The requester's jobs with this one, so the timeline shows at once.
      return {research:researchRequests(updated,uid),deckJobs:Object.values({...project.deckRequests,...(job?{[jobId]:job}:{})}).filter(r=>r.uid===uid).map(jobView)};
    });
  }
  // 준비할 안건 (2026-11-20, user: "회의 준비할 안건은 ... 표같은 걸로 구분을 지어서 확실히 준비를 하라고 ... 직접 적건 문서를 올리건 AI한테
  // 던져보건"). Marking a topic puts it in the 준비할 안건 table; a person's own preparation (text, a file, or both) is kept like an
  // AI's, as a work record on that topic, so the meeting shows both the same way.
  if(action==='topics.mark'||action==='topics.prepare'){
    const project=(await ref.get()).data();joined(project,uid);
    if(typeof input.topicId!=='string'||input.topicId!=='pick-solution'&&!topics(project).some(c=>c.id===input.topicId))error('failed-precondition','이 안건이 지금 없어요. 새로고침해 주세요.');
    const now=Date.now();
    if(action==='topics.mark'){
      if(typeof input.on!=='boolean')error('invalid-argument','준비할 안건 표시를 확인해 주세요.');
      return db.runTransaction(async tx=>{
        const current=(await tx.get(ref)).data();joined(current,uid);
        const marks={...current.prepTopics};
        if(input.on){
          if(Object.keys(marks).length>=20&&!marks[input.topicId])error('resource-exhausted','준비할 안건은 20개까지예요.');
          marks[input.topicId]={by:uid,at:now};
        }else delete marks[input.topicId];
        tx.update(ref,{prepTopics:marks,workRevision:(current.workRevision||0)+1,updatedAt:now});
        return {prepTopics:marks};
      });
    }
    const pages=preparationPages(input.pages),text=pages?preparationMarkdown(pages):typeof input.text==='string'?input.text.trim():'',file=input.file??null;
    if(!pages&&text.length>20000)error('invalid-argument','준비한 글은 20,000자까지예요.');
    if(file!=null&&(typeof file!=='object'||typeof file.path!=='string'||!file.path.startsWith(`projects/${ref.id}/files/${uid}/`)||!/^[^/]+$/.test(file.path.slice(`projects/${ref.id}/files/${uid}/`.length))||!str(file.name,200)||!Number.isSafeInteger(file.size)||file.size<=0||file.size>20*1024*1024||typeof file.type!=='string'||file.type.length>100))error('invalid-argument','올린 파일을 확인해 주세요.');
    if(!text&&!file)error('invalid-argument','준비한 글을 적거나 파일을 올려 주세요.');
    const record=ref.collection('workRecords').doc(randomBytes(12).toString('hex'));
    const doc={by:uid,agent:'',human:true,summary:(pages?.[0]?.title||text.split('\n').find(l=>l.trim())||file?.name||'').replace(/^#+\s*/,'').slice(0,120),details:text,...(pages?{pages}:{}),items:[],artifacts:[],...(file?{files:[{path:file.path,name:file.name,size:file.size,type:file.type}]}:{}),topic:input.topicId,createdAt:now};
    await db.runTransaction(async tx=>{
      const current=(await tx.get(ref)).data();joined(current,uid);
      tx.set(record,doc);
      tx.update(ref,{workRevision:(current.workRevision||0)+1,updatedAt:now,...logged(current,uid,now,{type:'topic.prepare',workId:record.id,summary:input.topicId})});
    });
    return {workId:record.id};
  }
  // 담당 바꾸기 (2026-11-21, user chose "만들기"): the 담당자, the person who sent the work, or the owner hands it to another
  // member of the project. From then on that member marks it 구현 끝 and places its records.
  if(action==='work.assign'){
    if(typeof input.workId!=='string'||!/^[a-f\d]{24}$/.test(input.workId)||typeof input.uid!=='string'||!input.uid)error('invalid-argument','담당자를 확인해 주세요.');
    const wref=ref.collection('workRecords').doc(input.workId);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);const work=(await tx.get(wref)).data();
      if(!work||work.research)error('failed-precondition','담당자를 바꿀 작업이 없어요.');
      if(![assigneeOf(work),work.by,project.ownerId].includes(uid))error('permission-denied','담당자, 작업을 올린 사람, 소유자만 담당을 바꿔요.');
      if(!(project.memberIds||[]).includes(input.uid))error('invalid-argument','이 프로젝트 팀원에게만 맡길 수 있어요.');
      if(assigneeOf(work)===input.uid)return {assignee:input.uid};
      const now=Date.now();
      tx.update(wref,{assignee:input.uid,assignedBy:uid,assignedAt:now});
      tx.update(ref,{workRevision:(project.workRevision||0)+1,updatedAt:now,...logged(project,uid,now,{type:'work.assign',workId:input.workId,to:input.uid,summary:String(work.summary||'').slice(0,120)})});
      return {assignee:input.uid};
    });
  }
  // 구현 끝 (2026-11-21, user: "담당자가 구현을 끝냈다고 플래그를 내걸면 그 때 다음 후속 논의를 던져야"): the work's 담당자 or the
  // project owner marks it finished. A follow-up opens only when the work leaves 개발 중 이슈 (user chose "이슈가 있을 때만"): one
  // 구현 이슈 discussion (a rebuttal-style follow-up, kind 'issue') on the node the work built, queued in 논의, asking the team
  // whether to fix it, narrow the scope or keep it. No issue, no discussion: the mark alone. Taking the mark back removes the
  // discussion while nobody has started on it (and the 구현 확인 card the first version of this opened).
  if(action==='work.done'){
    if(typeof input.workId!=='string'||!/^[a-f\d]{24}$/.test(input.workId)||typeof input.done!=='boolean')error('invalid-argument','구현 끝 표시를 확인해 주세요.');
    const wref=ref.collection('workRecords').doc(input.workId);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);const work=(await tx.get(wref)).data();
      if(!work||work.research)error('failed-precondition','구현 끝을 표시할 작업이 없어요.');
      if(work.startedAt&&!work.submittedAt)error('failed-precondition','AI가 작업 결과를 올린 뒤 구현 끝을 표시해 주세요.');
      if(assigneeOf(work)!==uid&&project.ownerId!==uid)error('permission-denied','구현 끝은 담당자가 표시해요.');
      const now=Date.now(),key=hash(`work:${input.workId}`).slice(0,16),rid='rb'+key,cid='ck'+key;
      const rebuttals={...project.mapRebuttals},checks={...project.mapChecks},plan=project.agendaPlan||{revision:0,choices:{}},choices={...plan.choices};
      const started=(card,open)=>open&&choices[card]&&choices[card]!=='queued';
      if(!input.done){
        if(!work.done)return {done:null,issue:null};
        if(rebuttals[rid]&&(rebuttals[rid].outcome!=='discuss'||started(`rebut:${rid}`,true))||checks[cid]&&(checks[cid].outcome!=='open'||started(`check:${cid}`,true)))
          error('failed-precondition','이 작업의 후속 논의가 이미 시작됐어요. 논의에서 정해 주세요.');
        delete rebuttals[rid];delete checks[cid];delete choices[`rebut:${rid}`];delete choices[`check:${cid}`];
        tx.update(wref,{done:null});tx.update(ref,{mapRebuttals:rebuttals,mapChecks:checks,agendaPlan:{...plan,revision:plan.revision+1,choices},workRevision:(project.workRevision||0)+1,updatedAt:now});
        return {done:null,issue:null};
      }
      if(work.done)return {done:work.done,issue:rebuttals[rid]?rid:null};
      const items=work.items||[],issues=items.filter(x=>x.type==='new'&&x.kind==='issue'&&['recorded','open','adopted'].includes(x.status)).map(x=>String(x.text||'').trim()).filter(Boolean);
      // The node the issue is about: what the work built, else what the team adopted from it, else what it refined or answered.
      const ids=new Set(decisions(project).map(d=>d.id));
      const nodeId=[...items.filter(x=>x.relation==='implements').map(x=>x.decision),...items.filter(x=>x.status==='adopted'&&x.kind!=='issue').map(x=>x.personal&&x.relation==='refines'?x.decision:x.adoptedNode||x.decision),...items.filter(x=>x.type==='claim'&&x.status==='recorded').map(x=>x.decision),
        topics(project).find(c=>c.id===work.topic)?.targetId].find(x=>x&&ids.has(x))||null;
      const done={by:uid,at:now};let issue=null;
      if(issues.length&&nodeId&&openRebuttals(rebuttals).length<50){
        const list=issues.slice(0,3).map(x=>x.slice(0,160)).join(' / ');
        rebuttals[rid]={nodeId,question:`「${String(work.summary||'').slice(0,80)}」에 남은 이슈: ${list}. 고칠까요, 범위를 줄일까요, 그대로 둘까요?`.slice(0,500),outcome:'discuss',kind:'issue',work:input.workId,sources:[],by:uid,createdAt:now,updatedAt:now};
        if(Object.values(choices).filter(v=>v==='queued').length<20)choices[`rebut:${rid}`]='queued';issue=rid;
      }
      tx.update(wref,{done});
      tx.update(ref,{...(issue?{mapRebuttals:rebuttals,agendaPlan:{...plan,revision:plan.revision+1,choices}}:{}),workRevision:(project.workRevision||0)+1,updatedAt:now,...logged(project,uid,now,{type:'work.done',workId:input.workId,summary:String(work.summary||'').slice(0,120)})});
      return {done,issue};
    });
  }
  // 발표 조건 (functions/deck-brief.mjs): any member sets the team's brief for a kind; a revision guards two people editing.
  if(action==='decks.brief'){
    const kind=input.kind;
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      const outlineId=input.outlineId||'';
      if(outlineId&&(!validOutlineId(outlineId)||!outlineDocument(project.outline,outlineId)))error('not-found','개요를 찾지 못했어요.');
      const saved=(outlineId?project.outlineBriefs?.[outlineId]:project.deckBrief)||{};
      // merge: the client sends only the fields it changed, and briefInput keeps every other saved field, so no revision check.
      if(input.merge!==true&&input.revision!==(saved.revision||0))error('failed-precondition','다른 팀원이 발표 조건을 바꿨어요. 새로고침한 뒤 다시 저장해 주세요.');
      const now=Date.now(),deckBrief={...saved,[kind]:briefInput(kind,input.brief,saved[kind],ref.id),revision:(saved.revision||0)+1,updatedBy:uid,updatedAt:now};
      tx.update(ref,{[outlineId?'outlineBriefs.'+outlineId:'deckBrief']:deckBrief,workRevision:(project.workRevision||0)+1,updatedAt:now});
      return {deckBrief};
    });
  }
  // 팀에 올리기 (담당자 먼저): the assignee passes a held proposal to the team, as the AI wrote it or reworded (the AI's wording
  // stays as aiText).
  if(action==='work.forward'){
    if(typeof input.workId!=='string'||!/^[a-f\d]{24}$/.test(input.workId)||!Number.isSafeInteger(input.index))error('invalid-argument','작업 제안을 확인해 주세요.');
    if(input.text!=null&&(typeof input.text!=='string'||!input.text.trim()||input.text.length>2000))error('invalid-argument','고친 내용을 확인해 주세요.');
    const wref=ref.collection('workRecords').doc(input.workId);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);const work=(await tx.get(wref)).data(),it=work?.items?.[input.index];
      if(!it||it.status!=='open'||it.forwarded!==false)error('failed-precondition','이미 올렸거나 없는 제안이에요.');
      if(assigneeOf(work)!==uid)error('permission-denied','담당자가 팀에 올려요.');
      const now=Date.now(),text=typeof input.text==='string'?input.text.trim():null;
      const items=work.items.map((x,i)=>i===input.index?{...x,forwarded:true,forwardedBy:uid,forwardedAt:now,...(text&&text!==x.text?{text,aiText:x.text}:{})}:x);
      tx.update(wref,{items});tx.update(ref,{workRevision:(project.workRevision||0)+1,updatedAt:now});
      return {forwarded:true};
    });
  }
  if(action==='work.decide'){
    if(typeof input.workId!=='string'||!/^[a-f\d]{24}$/.test(input.workId)||!Number.isSafeInteger(input.index)||!['adopt','exclude','discuss'].includes(input.choice))error('invalid-argument','작업 제안을 확인해 주세요.');
    if(input.option!=null&&!Number.isSafeInteger(input.option))error('invalid-argument','고른 답을 확인해 주세요.');
    // Adopting after an edit in the meeting (2026-11-20): the team's wording replaces the AI's; the record keeps both.
    if(input.text!=null&&(typeof input.text!=='string'||!input.text.trim()||input.text.length>2000))error('invalid-argument','고친 내용을 확인해 주세요.');
    const edited=typeof input.text==='string'?input.text.trim():null;
    const wref=ref.collection('workRecords').doc(input.workId);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);const work=(await tx.get(wref)).data(),it=work?.items?.[input.index];
      if(!it||!['open','recorded'].includes(it.status))error('failed-precondition','이미 정했거나 없는 제안이에요.');
      // An implementation record is the worker's own: they (or the project owner) put it on the map or drop it, no team step.
      if(it.status==='recorded'&&(assigneeOf(work)!==uid&&project.ownerId!==uid||input.choice==='discuss'))error('permission-denied','구현 기록은 담당자가 맵에 넣거나 빼요.');
      if(it.forwarded===false&&(input.choice!=='exclude'||assigneeOf(work)!==uid))error('permission-denied','담당자가 팀에 올린 뒤 정해요. 올리기 전에는 담당자만 뺄 수 있어요.');
      const now=Date.now(),current=decisions(project),target=it.type==='claim'?current.find(d=>d.id===it.decision):null;
      if(it.type==='claim'&&!target&&input.choice!=='exclude')error('failed-precondition','이 제안이 가리키는 결정이 지금 맵에 없어요.');
      if(it.type==='choice'&&input.choice==='adopt'&&!edited&&!(input.option>=0&&input.option<it.options.length))error('invalid-argument','답을 하나 골라 주세요.');
      let update={},status='excluded',adopted=null;
      const discuss=question=>{const rebuttals={...project.mapRebuttals},plan=project.agendaPlan||{revision:0,choices:{}},choices={...plan.choices},nodeId=target?.id||it.solution;
        if(!nodeId)error('failed-precondition','논의를 열 결정이 없어요. 채택하거나 빼 주세요.');
        if(openRebuttals(rebuttals).length>=50)error('resource-exhausted','열린 재논의는 50개까지 둘 수 있어요.');
        const id='rb'+randomBytes(8).toString('hex');rebuttals[id]={nodeId,question:question.slice(0,500),outcome:'discuss',sources:[],by:uid,createdAt:now,updatedAt:now,work:input.workId};choices[`rebut:${id}`]='queued';
        return {mapRebuttals:rebuttals,agendaPlan:{...plan,revision:plan.revision+1,choices}};};
      if(input.choice==='discuss'||input.choice==='adopt'&&it.relation==='questions'){
        update=discuss(it.relation==='questions'?it.text:`AI 작업 제안: ${it.text}`);status='discussing';
      }else if(input.choice==='adopt'){
        if(target&&activeTarget(project,target.id))error('failed-precondition','진행 중인 회의의 결정은 회의에서 정해 주세요.');
        ({update,adopted}=placeItem(project,work,it,{uid,now,workId:input.workId,target,edited,option:input.option}));
        status='adopted';
      }
      const items=work.items.map((x,i)=>i===input.index?{...x,status,decidedBy:uid,decidedAt:now,...(adopted?{adoptedNode:adopted}:{}),...(it.type==='choice'&&input.choice==='adopt'&&Number.isSafeInteger(input.option)?{option:input.option}:{}),...(edited&&input.choice==='adopt'?{adoptedText:edited}:{})}:x);
      tx.update(wref,{items});tx.update(ref,{...update,workRevision:(project.workRevision||0)+1,updatedAt:now});
      return {status};
    });
  }
  error('invalid-argument','지원하지 않는 요청입니다.');
}

// Puts one work item on the map (work.decide 채택, and an implementation record at submit): a new node for new, choice and
// refines, an edit of the decision for changes and replaces, and what the AI attached as a 관련 자료 node. personal marks a
// node only the person whose AI sent it agreed to (2026-11-25, user: "넣고 누가 넣었는지 해서 일단 넣어야지 ... 한 사람이 동의한
// 부분이고 팀이 동의한 부분은 아직 아니니까 그냥 구분만 지어두고").
function placeItem(project,work,it,{uid,now,workId,target,edited=null,option,personal=false}){
  let update={},adopted=null;const mapRevision=(project.mapRevision||0)+1;
  if(it.type==='new'||it.type==='choice'||it.relation==='refines'){
    // Context stays with the answer (2026-11-21, user: "맥락이 잘 그게 이어져야 하는건데 지금 뭔가 다 따로 놀고"): a chosen option
    // keeps its question ("받을 시간 범위는? → 11:30~13:30", not "11:30~13:30" alone), and a new node without a 해결법 goes
    // under the 해결법 of a decision the same work dealt with, or the project's only 해결법, instead of floating free.
    const ds=decisions(project),sols=ds.filter(d=>d.kind==='solution'),solutionOf=it.solution||work.items.map(x=>x.decision&&ds.find(d=>d.id===x.decision)?.solution).find(Boolean)||(sols.length===1?sols[0].id:null);
    // A worker's implementation record goes under what that work implemented (a 기술 under its 기능), so the 구현 tree nests.
    const built=it.status==='recorded'?work.items.map(x=>x.relation==='implements'&&ds.find(d=>d.id===x.decision)).find(d=>d&&d.kind!=='solution'):null;
    const id='added:'+randomBytes(12).toString('hex'),role=it.type==='claim'?target.kind:it.kind,from=it.type==='claim'?[target.id]:built?[built.id]:(role==='solution'?[]:solutionOf?[solutionOf]:[]),content=it.type==='choice'?`${edited||it.options[option]}\n\n${it.text.trim()}`:edited||it.text;
    if(role==='rule'&&!solutionOf)error('invalid-argument','지킬 조건을 적용할 해결법을 지정해 주세요.');
    if(Object.keys(project.mapNodes||{}).length>=300)error('resource-exhausted','맵에 추가한 노드가 너무 많습니다.');
    update={mapNodes:{...project.mapNodes,[id]:{role,content,from,to:[],by:uid,createdAt:now,work:workId,...(it.reason?{reason:it.reason}:{}),...(personal?{personal:true}:{})}},mapRevision,...logged(project,uid,now,{type:'node.add',mode:'work',after:[{id,label:role,content:content.slice(0,120)}]})};adopted=id;
  }else{
    const before=snapshot({id:target.id,label:target.kind,content:target.text});
    adopted=target.id;update={mapEdits:{...project.mapEdits,[target.id]:{...project.mapEdits?.[target.id],content:edited||it.text,by:uid,updatedAt:now,work:workId,...(it.reason?{reason:it.reason}:{}),...(personal?{personal:true,uid}:{})}},mapRevision,...logged(project,uid,now,{type:'node.edit',before,after:{id:target.id,label:target.kind,content:(edited||it.text).slice(0,120)},work:workId})};
  }
  // What the AI attached goes with it: a 관련 자료 node on the adopted decision.
  if(adopted&&it.material?.blocks?.length){const eid='added:'+randomBytes(12).toString('hex'),material={text:it.material.text||'',blocks:it.material.blocks.map(blockInput)};
    update.mapNodes={...(update.mapNodes||project.mapNodes),[eid]:{role:'evidence',content:material.text||material.blocks.map(b=>b.text||b.file?.name||b.url||'').filter(Boolean).join('\n')||'AI 자료',material,from:[],to:[adopted],by:uid,createdAt:now,work:workId}};}
  return {update,adopted};
}

// A connection as people see it: never the hash. The team list lets everyone see who connected which AI (2026-11-20).
const connection=(id,t)=>({id,label:t.label,write:t.write,createdAt:t.createdAt,oauth:!!t.oauth,...(t.runner?{runner:t.runner,runnerVersion:t.runnerVersion||null}:{}),follow:!!t.follow,lastUsedAt:t.lastUsedAt||null,chatUsedAt:t.chatUsedAt||null});

export function mineConnections(project,uid,own={}){
  return [...Object.entries(project.mcpTokens||{}).filter(([,t])=>t.uid===uid&&!t.follow),
    ...Object.entries(own?.mcpTokens||{}).map(([id,t])=>['u:'+id,t])].map(([id,t])=>{const models=sanitizeModels(t.models);return {...connection(id,t),...(models.length?{models}:{})};});
}

// For projects.get: the latest work records, their conflicts and summary, and the caller's own connections (no secrets).
export async function workView(db,id,project,uid,own={}){
  const [snap,wiki]=await Promise.all([db.doc(`tmgo_projects/${id}`).collection('workRecords').orderBy('createdAt','desc').limit(40).get(),readWiki(db,id)]);
  // An AI audience question is settled in the 예상 질문 tab: added to the document, or dismissed there.
  const added=new Set((project.qa?.items||[]).map(i=>i.from)),dismissed=new Set(project.dismissedQuestions||[]);
  const records=snap.docs.map(d=>({id:d.id,...d.data()})).map(r=>({...r,items:(r.items||[]).map((it,i)=>it.type!=='audience'?it:{...it,status:added.has(`ai:${r.id}.${i}`)?'adopted':dismissed.has(`ai:${r.id}.${i}`)?'excluded':'open'})}));
  // A result whose basis decision changed since it was made is flagged for a second look (only that result).
  const titles=new Map(topics(project).map(c=>[c.id,c.title]));
  const queued=Object.values(project.deckRequests||{}).filter(r=>r.uid===uid),pending=queued.filter(r=>!r.outlineId&&!r.from),deck=pending.find(r=>(r.kind||'ppt')==='ppt'),report=pending.find(r=>r.kind==='report');
  for(const r of records){r.stale=staleBasis(r,project);if(r.topic)r.topicTitle=titles.get(r.topic)||null;}
  return {revision:project.workRevision||0,records,wikiPages:wiki.pages.map(({history,...p})=>({...p,history:(history||[]).slice(-5)})),conflicts:conflicts(records),summary:workSummary(records),aiAllowed:aiAllowed(own,id),canSend:canSend(project,uid,own,id),teamSetup:teamSetup(project),customTools:Object.values(project.aiCustomPackages||{}),setupUpdate:setupUpdate(project,own,id),deckJobs:queued.map(jobView),sessions:project.aiSessions?.[uid]||{},deckRequest:deck?.id||null,reportRequest:report?.id||null,deckRequestSeen:!!project.deckRequests?.[deck?.id]?.seenAt,reportRequestSeen:!!project.deckRequests?.[report?.id]?.seenAt,me:Object.keys(own.mcpTokens||{}).length>0,tokens:mineConnections(project,uid,own),research:researchRequests(project,uid),team:[...Object.entries(project.mcpTokens||{}),...Object.entries(own.mcpTokens||{}).filter(([g])=>!project.mcpTokens?.['u:'+g]).map(([g,t])=>['u:'+g,{...t,uid}])].map(([tid,t])=>({...connection(tid,t),uid:t.uid})).sort((a,b)=>(b.lastUsedAt||0)-(a.lastUsedAt||0)||b.createdAt-a.createdAt)};
}
