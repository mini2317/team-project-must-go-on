// Input checks and project readers shared by the workspace actions.
import {validEvidenceType} from './evidence-types.mjs';
import {mindmapInput} from './mindmap-method.mjs';
import {createHash,randomBytes} from 'node:crypto';
import {HttpsError} from 'firebase-functions/v2/https';
import {Timestamp} from 'firebase-admin/firestore';
import {sharedPreparation,agendaQuestion,agendaModes,preparationItems,openingQuestion,FORM_SCHEMA,FORM_TOPOLOGY,formItems,isProblemTopology,AGENDA_SCHEMA,isPreparationSchema,preparationDefinition,formPreparationItems,missingPreparation,isSolutionTopology,PROFILE_COLORS} from './project-types.mjs';
import {preparationGraph,materialUrl,parentRole,graphResources} from './preparation-graph.mjs';

export const error=(code,message)=>{throw new HttpsError(code,message);};
export const hash=value=>createHash('sha256').update(value).digest('hex');
export const required=(value,label,max)=>{
  if(typeof value!=='string'||!value.trim()||value.trim().length>max)error('invalid-argument',`${label}: 1~${max}자로 입력해 주세요.`);
  return value.trim();
};
// Team members read the slides and see each other through the Realtime Database; only these functions write the slides
// and who the members are there. A failed copy never fails the save: the slides tab then just updates on reopen.
export async function syncLive(services,id,project){try{await services.live?.sync(id,project);}catch(err){console.warn('live sync failed',err?.message);}}
export function object(value,keys) {
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!keys.includes(k)))error('invalid-argument','허용된 입력 항목만 보내 주세요.');
  return value;
}
export function profileInput(value) {
  object(value,['name','email','github','phone','studentId','visibility','color']);
  if(value.color!==undefined&&value.color!==''&&!PROFILE_COLORS.includes(value.color))error('invalid-argument','색을 확인해 주세요.');
  for(const [key,max] of Object.entries({name:60,email:254,github:39,phone:30,studentId:20}))if(typeof value[key]==='string'&&value[key].length>max)error('invalid-argument',`${key}: 최대 ${max}자로 입력해 주세요.`);
  const name=required(value.name,'이름',60),email=required(value.email,'이메일',254),github=typeof value.github==='string'?value.github.trim().replace(/^@/,''):'';
  if(value.github!==undefined&&typeof value.github!=='string')error('invalid-argument','GitHub 핸들을 확인해 주세요.');
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))error('invalid-argument','연락받을 이메일 주소를 확인해 주세요.');
  if(github&&!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(github))error('invalid-argument','GitHub 사용자 이름만 입력해 주세요.');
  if(value.phone!==undefined&&typeof value.phone!=='string')error('invalid-argument','전화번호를 확인해 주세요.');
  const phone=(value.phone||'').trim();
  if(value.studentId!==undefined&&typeof value.studentId!=='string')error('invalid-argument','학번을 확인해 주세요.');
  const studentId=(value.studentId||'').trim();
  if(studentId&&!/^[A-Za-z\d-]{1,20}$/.test(studentId))error('invalid-argument','학번은 영문/숫자로 입력해 주세요.');
  if(phone&&(!/^[+()\d .-]{7,30}$/.test(phone)||phone.replace(/\D/g,'').length<7))error('invalid-argument','전화번호를 확인해 주세요.');
  if(value.visibility!==undefined){object(value.visibility,['name','email','github','phone','studentId']);if(['name','email','github','phone'].some(key=>typeof value.visibility[key]!=='boolean')||value.visibility.studentId!==undefined&&typeof value.visibility.studentId!=='boolean')error('invalid-argument','공개 설정을 확인해 주세요.');}
  return {name,email,github,phone,studentId,...(value.color===undefined?{}:{color:value.color}),...(value.visibility===undefined?{}:{visibility:{...value.visibility,name:true}})};
}
export function preparationInput(value,raw) {
  const purpose=isPreparationSchema(value?.schema),contentKey=purpose?'statement':'problem';
  object(value,['stage','spans',contentKey,'reason',...(purpose?['schema','topology']:[]),...(value?.schema===AGENDA_SCHEMA?['links']:[]),...([FORM_SCHEMA,AGENDA_SCHEMA].includes(value?.schema)?['materials','method','originals','ideas']:[])]);
  if(value.topology!==undefined&&(![FORM_SCHEMA,AGENDA_SCHEMA].includes(value.schema)||!['problem-branches-v2',FORM_TOPOLOGY,'solution-details-v1','solution-details-v2','verification-v1','single-slot-v2'].includes(value.topology)))error('invalid-argument','준비 구조를 확인해 주세요.');
  if(value.links!==undefined&&(!Array.isArray(value.links)||!value.links.length||value.links.length>5||value.links.some(id=>typeof id!=='string'||!id||id.length>300)||new Set(value.links).size!==value.links.length))error('invalid-argument','연결할 노드를 확인해 주세요.');
  if(!['write','elements','review','ready','paused'].includes(value.stage)||!Array.isArray(value.spans)||value.spans.length>100)error('invalid-argument','정리 단계를 확인해 주세요.');
  if([FORM_SCHEMA,AGENDA_SCHEMA].includes(value.schema)&&!['write','ready'].includes(value.stage))error('invalid-argument','폼의 준비 단계를 확인해 주세요.');
  // Every slot can take several answers (pages); each is its own node.
  const counts={};for(const span of value.spans)counts[span?.label]=(counts[span?.label]||0)+1;
  if(isProblemTopology(value.topology)&&(counts.problem||0)>1)error('invalid-argument','다른 문제는 새 안으로 적어 주세요.');
  if(value.schema===AGENDA_SCHEMA&&(value.spans.length>40||Object.values(counts).some(n=>n>10)))error('invalid-argument','칸마다 답은 10개까지 적을 수 있어요.');
  const materials=value.materials===undefined?undefined:materialsInput(value.materials,counts.evidence||0);
  let method;if(value.method!==undefined)try{method=mindmapInput(value.method);}catch{error('invalid-argument','마인드맵을 확인해 주세요.');}

  if(materials?.some(page=>page.target&&page.target.index>=(counts[page.target.role]||0)))error('invalid-argument','자료를 붙일 답변을 확인해 주세요.');
  const spans=value.spans.map(span=>{
    object(span,['label','start','end',...([FORM_SCHEMA,AGENDA_SCHEMA].includes(value.schema)?['parent','referenceId']:[])]);
    if(span.referenceId!==undefined&&(!(['technology','flow'].includes(span.label)||span.label==='effect'&&value.schema===AGENDA_SCHEMA&&value.topology==='solution-details-v2')||typeof span.referenceId!=='string'||span.referenceId.length>300))error('invalid-argument','공유할 노드를 확인해 주세요.');
    // A page may name which answer of the question before it it continues, when that question has two or more answers.
    if(span.parent!==undefined){const before=parentRole(span.label);if(!before||!Number.isSafeInteger(span.parent)||span.parent<0||span.parent>=(counts[before]||0)||(counts[before]||0)<2)error('invalid-argument','이어지는 답을 확인해 주세요.');}
    if(!(purpose?(value.topology===FORM_TOPOLOGY?formItems(FORM_TOPOLOGY):preparationDefinition(value.schema)).map(item=>item.id):['who','when','what']).includes(span.label)||!Number.isSafeInteger(span.start)||!Number.isSafeInteger(span.end)||span.start<0||span.end<=span.start||span.end>raw.length||!raw.slice(span.start,span.end).trim())error('invalid-argument','원문 안에서 구간을 선택해 주세요.');
    return {...span};
  }).sort((a,b)=>a.start-b.start);
  if(spans.some((span,i)=>i&&spans[i-1].end>span.start))error('invalid-argument','원문 구간이 서로 겹칩니다.');
  for(const key of [contentKey,'reason'])if(typeof value[key]!=='string'||value[key].length>(key===contentKey?4000:2000))error('invalid-argument','입력 내용의 길이를 확인해 주세요.');
  // 요약 (D225): a node's text may be a confirmed summary; what the member wrote is kept beside its span.
  if(value.originals!==undefined&&(!Array.isArray(value.originals)||value.originals.length!==value.spans.length||value.originals.some(o=>o!==null&&(typeof o!=='string'||o.length>4000))))error('invalid-argument','원문을 확인해 주세요.');
  // A mind map holds several ideas (each first branch); each idea is its own small preparation over its own text.
  let ideas;if(value.ideas!==undefined){if(method?.kind!=='mindmap'||!Array.isArray(value.ideas)||value.ideas.length>10)error('invalid-argument','아이디어를 확인해 주세요.');
    ideas=value.ideas.map(idea=>{object(idea,['id','content','preparation']);if(typeof idea.id!=='string'||!method.nodes.some(n=>n.id===idea.id&&n.parent===null)||typeof idea.content!=='string'||idea.content.length>4000)error('invalid-argument','아이디어를 확인해 주세요.');
      if(idea.preparation?.ideas!==undefined||idea.preparation?.method!==undefined||idea.preparation?.schema!==value.schema||idea.preparation?.topology!==value.topology)error('invalid-argument','아이디어를 확인해 주세요.');return {id:idea.id,content:idea.content,preparation:preparationInput(idea.preparation,idea.content)};});
    if(new Set(ideas.map(i=>i.id)).size!==ideas.length)error('invalid-argument','아이디어를 확인해 주세요.');}
  return {...(purpose?{schema:value.schema}:{}),...(value.topology?{topology:value.topology}:{}),stage:value.stage,spans,[contentKey]:value[contentKey],reason:value.reason,...(materials?{materials}:{}),...(value.links?{links:[...value.links]}:{}),...(method?{method}:{}),...(value.originals?{originals:[...value.originals]}:{}),...(ideas?{ideas}:{})};
}
// Evidence pages beside the evidence spans, in the same order. Each page is blocks: text, an http(s) link, a quote with its source, or an uploaded file's reference.
export function materialsInput(value,count){
  if(!Array.isArray(value)||!value.length||value.length>10||value.length!==count)error('invalid-argument','자료 항목을 확인해 주세요.');
  // A page needs a description or at least one block; the description is optional when there are blocks.
  return value.map(page=>{object(page,['blocks','title','text','target','id','sourceId','usage','category','question']);if(page.title!==undefined&&(typeof page.title!=='string'||page.title.length>160))error('invalid-argument','자료 제목은 160자 이내로 적어 주세요.');if(page.question!==undefined&&page.question!==true)error('invalid-argument','예상 질문 표시를 확인해 주세요.');if(page.category!==undefined&&!validEvidenceType(page.category))error('invalid-argument','자료 성격을 확인해 주세요.');if(page.usage!==undefined&&(typeof page.usage!=='string'||page.usage.length>2000))error('invalid-argument','자료 설명은 2,000자 이내로 적어 주세요.');for(const key of ['id','sourceId'])if(page[key]!==undefined&&(typeof page[key]!=='string'||!page[key]||page[key].length>600))error('invalid-argument','자료 출처를 확인해 주세요.');if(page.target!==undefined){object(page.target,['role','index']);if(![...preparationDefinition(AGENDA_SCHEMA).map(i=>i.id)].includes(page.target.role)||!Number.isSafeInteger(page.target.index)||page.target.index<0||page.target.index>99)error('invalid-argument','자료를 붙일 답변을 확인해 주세요.');}if(!Array.isArray(page.blocks)||page.blocks.length>10||page.text!==undefined&&(typeof page.text!=='string'||page.text.length>2000)||!page.blocks.length&&!page.text?.trim()&&!page.usage?.trim())error('invalid-argument','자료 항목을 확인해 주세요.');return {...(page.title?.trim()?{title:page.title.trim()}:{}),...(page.id?{id:page.id}:{}),...(page.sourceId?{sourceId:page.sourceId}:{}),...(page.text?.trim()?{text:page.text}:{}),...(page.target?{target:{...page.target}}:{}),...(page.usage!==undefined?{usage:page.usage.trim()}:{}),...(page.category?{category:{...page.category}}:{}),...(page.question?{question:true}:{}),blocks:page.blocks.map(blockInput)};});
}
export function blockInput(m){
    object(m,['kind','text','url','quote','source','file','name','preview']);if(m.preview!==undefined){object(m.preview,['url','title','description','site']);const fits=(v,n)=>v===undefined||typeof v==='string'&&v.length<=n;if(m.kind!=='link'||m.preview.url!==m.url||!fits(m.preview.title,200)||!fits(m.preview.description,500)||!fits(m.preview.site,100)||!m.preview.title&&!m.preview.description)error('invalid-argument','링크 미리보기를 다시 불러와 주세요.');}if(m.name!==undefined&&(typeof m.name!=='string'||!m.name.trim()||m.name.length>200))error('invalid-argument','자료 이름을 확인해 주세요.');
    const text=v=>v===undefined||typeof v==='string'&&v.length<=2000;
    if(!['text','link','quote','file','image'].includes(m.kind)||!text(m.text)||!text(m.source)&&!(typeof m.source==='string'&&m.source.length<=500))error('invalid-argument','자료 항목을 확인해 주세요.');
    if(m.kind==='text'&&(!m.text?.trim()||m.url!==undefined||m.quote!==undefined||m.file!==undefined))error('invalid-argument','자료 내용을 적어 주세요.');
    if(m.kind==='link'&&(typeof m.url!=='string'||m.url.length>2000||!materialUrl(m.url)))error('invalid-argument','링크 주소는 http:// 또는 https://로 시작해야 해요.');
    if(m.kind==='quote'&&(typeof m.quote!=='string'||!m.quote.trim()||m.quote.length>4000||m.source!==undefined&&m.source.length>500))error('invalid-argument','인용문을 확인해 주세요.');
    if(m.kind==='image'&&!/^image\//.test(m.file?.type||''))error('invalid-argument','이미지 파일을 골라 주세요.');
    if(m.kind==='file'||m.kind==='image'){object(m.file,['path','name','size','type']);if(typeof m.file.path!=='string'||!/^projects\/[a-f\d]{32}\/files\/[^/]{1,128}\/[^/]{1,100}$/.test(m.file.path)||typeof m.file.name!=='string'||!m.file.name||m.file.name.length>200||!Number.isSafeInteger(m.file.size)||m.file.size<1||m.file.size>10*1024*1024||typeof m.file.type!=='string'||m.file.type.length>100)error('invalid-argument','파일 정보를 확인해 주세요.');}
    return JSON.parse(JSON.stringify(m));
}
export const projectId=value=>{
  if(typeof value!=='string'||!/^[a-f\d]{32}$/.test(value))error('invalid-argument','프로젝트를 확인해 주세요.');
  return value;
};
export const inviteCode=value=>{
  if(typeof value!=='string'||!/^[A-Za-z\d_-]{22}$/.test(value.trim()))error('invalid-argument','초대 코드를 확인해 주세요.');
  return value.trim();
};
export const contactKeys=['name','email','github','phone','studentId'];
// Contacts other than the name are shared only when explicitly marked public; missing settings mean private.
export const ownProfile=p=>({...Object.fromEntries(contactKeys.map(key=>[key,p[key]||''])),visibility:Object.fromEntries(contactKeys.map(key=>[key,key==='name'||p.visibility?.[key]===true])),color:p.color||''});
export const sharedProfile=p=>({...Object.fromEntries(contactKeys.map(key=>[key,key==='name'||p.visibility?.[key]===true?p[key]||'':''])),color:p.color||''});
export const openingPhase=p=>p.openingMeeting?.phase==='completed'?'planning':p.openingMeeting?.phase==='active'?'active':p.openingRequirements?.startedAt||Object.keys(p.openingAnswers||{}).length||Object.keys(p.openingMappings||{}).length?'active':'preparing';
export const summary=(id,p)=>({id,name:p.name,goal:p.goal||'',projectType:p.projectType||null,ownerId:p.ownerId,updatedAt:p.updatedAt,createdAt:p.createdAt,accessRevision:p.accessRevision||0});
export function joined(project,uid,owner=false) {
  if(!project||project.deletedAt||!project.memberIds.includes(uid)||owner&&project.ownerId!==uid)error('permission-denied',owner?'프로젝트 소유자만 초대를 관리할 수 있습니다.':'이 프로젝트의 팀원만 접근할 수 있습니다.');
}
export function onboard(profile) {if(!profile?.completedAt)error('failed-precondition','팀에 공유할 프로필을 먼저 작성해 주세요.');}
export function validInvite(invite,project,codeHash) {
  if(inviteStatus(invite,project,codeHash)!=='active')error('not-found','유효하지 않거나 만료된 초대입니다. 새 초대를 요청해 주세요.');
}
export function inviteStatus(invite,project,codeHash){
  if(!invite||!project||project.deletedAt||project.activeInviteHash!==codeHash||invite.revoked)return 'missing';
  if(invite.expiresAt<=Date.now())return 'expired';
  if(invite.uses>=invite.maxUses)return 'exhausted';
  return 'active';
}
export const inviteSummary=invite=>({status:'active',code:invite.code,expiresAt:invite.expiresAt,maxUses:invite.maxUses,uses:invite.uses});
export const projectAgendas=project=>project.openingAgendas?.length?project.openingAgendas:project.openingAgenda?[project.openingAgenda]:[];
export const queuedPlan=project=>{const plan=project.agendaPlan||{revision:0,choices:{}};return {...plan,revision:plan.revision+1,choices:{...plan.choices,...Object.fromEntries(projectAgendas(project).map(a=>[a.id,'queued']))}};};
export const answerAgenda=(project,answer)=>{const agendas=projectAgendas(project);return answer.agendaId?agendas.find(a=>a.id===answer.agendaId):agendas.length===1?agendas[0]:null;};
export const answerRequirements=(project,answer)=>{const agenda=answerAgenda(project,answer);return agenda?{items:agendaModes(agenda)}:project.openingRequirements;};
// Each idea of a shared mind map is its own proposal in the meeting (D225); other shared preparations stay one answer.
export const ideaAnswers=a=>a.preparation?.ideas?a.preparation.ideas.map(idea=>({...a,proposalId:`${a.proposalId}-${idea.id}`,ideaId:idea.id,content:idea.content,preparation:{...idea.preparation}})):[a];
export const projectAnswers=project=>[...Object.entries(project.openingAnswers||{}).map(([uid,a])=>({uid,...a})),...Object.entries(project.openingProposals||{}).map(([proposalId,a])=>({...a,proposalId})),...Object.values(project.openingCollaborations||{}).filter(a=>a.roundId===project.openingRoundId&&(a.agendaId?sharedPreparation(answerAgenda(project,a)):!projectAgendas(project).length&&sharedPreparation(null,project.openingRequirements))).flatMap(ideaAnswers).map(a=>({...a,uid:'team',shared:true}))].map(a=>{const agenda=answerAgenda(project,a);return {...a,...(agenda?{agendaId:agenda.id,agenda}:{})};});
export const meetingAnswers=project=>{const answers=projectAnswers(project),shared=new Set(answers.filter(a=>a.shared).map(a=>a.agendaId));return answers.filter(a=>a.shared||!shared.has(a.agendaId));};
export const projectScope=project=>project.openingAgenda?project.openingRequirements.items:(project.openingRequirements?.items?.goal||project.projectType==='game'&&!project.openingRequirements?.items?.problem?preparationItems:formPreparationItems)(project.openingRequirements,project.openingRequirements?.items?undefined:FORM_TOPOLOGY);
export const roundInput=(project,input)=>{if(input.roundId!==undefined&&input.roundId!==null&&(typeof input.roundId!=='string'||!/^[a-f\d]{24}$/.test(input.roundId)))error('invalid-argument','안건을 확인해 주세요.');if((input.roundId||null)!==(project.openingRoundId||null))error('failed-precondition','진행하는 안건이 바뀌었습니다. 새로고침해 주세요.');};
export const currentQuestion=project=>projectAgendas(project).map(agendaQuestion).join('\n\n')||openingQuestion(projectScope(project));
// An answer to an agenda taken out of the round stays stored but no longer joins its meeting.
export const readyAnswers=project=>meetingAnswers(project).filter(a=>(a.shared||project.memberIds.includes(a.uid))&&(!projectAgendas(project).length||answerAgenda(project,a))&&isPreparationSchema(a.preparation?.schema)&&(a.shared&&!a.ideaId||a.preparation.stage==='ready')&&a.content?.trim()&&!missingPreparation(a.preparation,a.content,answerRequirements(project,a)).length);
export const belongsTo=(candidate,id)=>id===`purpose:${candidate.id}`||id.startsWith(`purpose:${candidate.id}:`)||id.startsWith(`gap:purpose:${candidate.id}:`);
export const meetingTargets=candidate=>{
  const root=`purpose:${candidate.id}`;
  // A sub-session answer is one proposal over several slots: the first slot is the root, all slots follow its proposal judgment.
  if(candidate.preparation.schema===AGENDA_SCHEMA)return [root,...candidate.preparation.spans.slice(1).map((span,i)=>`${root}:${span.label}:${i+1}`)];
  return [root,...candidate.preparation.spans.flatMap((span,i)=>isProblemTopology(candidate.preparation.topology)&&span.label==='evidence'?[]:[`${root}:${span.label}:${i}`])];
};
export const mapState=project=>({questions:project.mapQuestions||{},selection:project.problemSelection||null,resourceUses:project.resourceUses||{},resources:project.resources||{},revision:project.mapRevision||0,edits:project.mapEdits||{},memos:project.mapMemos||{},removals:project.mapRemovals||{},nodes:project.mapNodes||{},links:project.mapLinks||{},rebuttals:project.mapRebuttals||{},checks:project.mapChecks||{},reviews:project.mapReviews||{},workbench:project.mapWorkbench||{},reviewChecks:project.mapReviewChecks||{},alternatives:project.mapAlternatives||{},judgments:project.mapJudgments||{},implemented:project.mapImplemented||{},log:project.mapLog||[]});
// Every map change is logged with who, when, and what it was before and after; nodes are kept as short snapshots so the log reads after they change.
export const snapshot=node=>node&&{id:node.id,label:node.label||'',content:String(node.content||'').slice(0,120)};
export const logged=(project,uid,now,entry)=>({mapLog:[...(project.mapLog||[]),{id:randomBytes(6).toString('hex'),at:now,by:uid,...entry}].slice(-300)});
export const activeTarget=(project,id)=>typeof id==='string'&&project.openingMeeting?.phase==='active'&&(project.openingMeeting.candidates.some(c=>belongsTo(c,id))||Object.hasOwn(project.openingMeeting.memos||{},id));
export const resourceCatalog=project=>graphResources(projectGraph(project),project.resources);
export const projectGraph=project=>preparationGraph({schema:'purpose-v1',answers:[],meeting:project.openingMeeting,sharedMappings:Object.values(project.openingSharedMappings||{}),map:mapState(project)},project.projectType);
// Meeting editors use frozen candidates, without publishing them to the shared map.
export const meetingGraph=project=>{const m=project.openingMeeting;return preparationGraph({schema:'purpose-v1',legacyTopology:!m.topology,answers:[],mappings:m.candidates.map(c=>m.links?.[c.id]?{...c,links:m.links[c.id]}:c),requirements:m.requirements,decisions:m.decisions,edits:m.edits,memos:{...m.contextMemos,...m.memos},removals:m.removals},project.projectType);};
export const editGraph=(project,id)=>activeTarget(project,id)?meetingGraph(project):projectGraph(project);
export function meetingSize(project,update){if(Buffer.byteLength(JSON.stringify({...project,...update}),'utf8')>786432)error('resource-exhausted','이 프로젝트의 기록이 가득 찼습니다.');}
export async function limit(db,uid,action) {
  const ref=db.doc(`tmgo_limits/${hash(`${uid}:${action}`)}`),now=Date.now();
  const max=action==='text.structure'?15:action==='text.translate'?10:['discussions.suggest','memos.recommend','questions.recommend','agendas.recommend','goals.suggest','schedule.review'].includes(action)?5:['evidence.classify','slides.classify','links.preview','relations.check','preparation.needsSummary'].includes(action)?20:action==='preparation.detect'?40:['preparation.extract','preparation.summarize'].includes(action)?10:['invites.create','projects.create'].includes(action)?10:action.startsWith('invites.')?20:60;
  await db.runTransaction(async tx=>{
    const data=(await tx.get(ref)).data(),same=data&&now-data.start<60000;
    if(same&&data.count>=max)error('resource-exhausted','요청이 많습니다. 잠시 후 다시 시도해 주세요.');
    tx.set(ref,{start:same?data.start:now,count:same?data.count+1:1,cleanupAt:Timestamp.fromMillis(now+24*3600000)});
  });
}
