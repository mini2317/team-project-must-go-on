import {structureInput,structureResult,structureKey,STRUCTURE_VERSION} from './text-structure.mjs';
import {goalStamp,goalsInput} from './goal-planning.mjs';
import {translationInput} from './text-translation.mjs';
import {KINEXIN} from './project-types.mjs';
import {scheduleDate} from './schedule.mjs';
import {agendaCandidates} from './agenda-recommendations.mjs';
import {validEvidenceType,validTargets} from './evidence-types.mjs';
import {fetchLinkPreview,LinkPreviewError} from './link-preview.mjs';
import {validSlideKind} from './slide-kinds.mjs';
import {problemBranch} from './problem-choice.mjs';
import {isDeepStrictEqual} from 'node:util';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {HttpsError} from 'firebase-functions/v2/https';
import {Timestamp} from 'firebase-admin/firestore';
import {mergeOutline} from './outline-merge.mjs';
import {agendaQuestion,agendaRoles,agendaModes,projectKind,PREPARATION_ITEMS,PREPARATION_MODES,preparationItems,openingQuestion,answerKey,FORM_SCHEMA,FORM_ITEMS,FORM_TOPOLOGY,formItems,isProblemTopology,AGENDA_SCHEMA,isPreparationSchema,preparationDefinition,formPreparationItems,missingPreparation,sharedPreparationReady,isSolutionTopology} from './project-types.mjs';
import {agendaCards,preparationCards} from './agendas.mjs';
import {preparationGraph,cardTargets,materialPage,materialUrl,meetingMappings,memoParents,additionPlan,linkPlan,retargetable,linkOptions,suggestedLinks,nodeRole,parentRole,graphResources} from './preparation-graph.mjs';
import {checkPlan} from './crisper.mjs';
import {scheduleInput} from './schedule.mjs';

const error=(code,message)=>{throw new HttpsError(code,message);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const required=(value,label,max)=>{
  if(typeof value!=='string'||!value.trim()||value.trim().length>max)error('invalid-argument',`${label}: 1~${max}자로 입력해 주세요.`);
  return value.trim();
};
// Team members read the slides and see each other through the Realtime Database; only these functions write the slides
// and who the members are there. A failed copy never fails the save: the slides tab then just updates on reopen.
async function syncLive(services,id,project){try{await services.live?.sync(id,project);}catch(err){console.warn('live sync failed',err?.message);}}
function object(value,keys) {
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!keys.includes(k)))error('invalid-argument','허용된 입력 항목만 보내 주세요.');
  return value;
}
export function profileInput(value) {
  object(value,['name','email','github','phone','studentId','visibility']);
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
  return {name,email,github,phone,studentId,...(value.visibility===undefined?{}:{visibility:{...value.visibility,name:true}})};
}
export function preparationInput(value,raw) {
  const purpose=isPreparationSchema(value?.schema),contentKey=purpose?'statement':'problem';
  object(value,['stage','spans',contentKey,'reason',...(purpose?['schema','topology']:[]),...(value?.schema===AGENDA_SCHEMA?['links']:[]),...([FORM_SCHEMA,AGENDA_SCHEMA].includes(value?.schema)?['materials']:[])]);
  if(value.topology!==undefined&&(![FORM_SCHEMA,AGENDA_SCHEMA].includes(value.schema)||!['problem-branches-v2',FORM_TOPOLOGY,'solution-details-v1','solution-details-v2','verification-v1','single-slot-v2'].includes(value.topology)))error('invalid-argument','준비 구조를 확인해 주세요.');
  if(value.links!==undefined&&(!Array.isArray(value.links)||!value.links.length||value.links.length>5||value.links.some(id=>typeof id!=='string'||!id||id.length>300)||new Set(value.links).size!==value.links.length))error('invalid-argument','연결할 노드를 확인해 주세요.');
  if(!['write','elements','review','ready','paused'].includes(value.stage)||!Array.isArray(value.spans)||value.spans.length>100)error('invalid-argument','정리 단계를 확인해 주세요.');
  if([FORM_SCHEMA,AGENDA_SCHEMA].includes(value.schema)&&!['write','ready'].includes(value.stage))error('invalid-argument','폼의 준비 단계를 확인해 주세요.');
  // Every slot can take several answers (pages); each is its own node.
  const counts={};for(const span of value.spans)counts[span?.label]=(counts[span?.label]||0)+1;
  if(isProblemTopology(value.topology)&&(counts.problem||0)>1)error('invalid-argument','다른 문제는 새 안으로 적어 주세요.');
  if(value.schema===AGENDA_SCHEMA&&(value.spans.length>40||Object.values(counts).some(n=>n>10)))error('invalid-argument','칸마다 답은 10개까지 적을 수 있어요.');
  const materials=value.materials===undefined?undefined:materialsInput(value.materials,counts.evidence||0);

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
  return {...(purpose?{schema:value.schema}:{}),...(value.topology?{topology:value.topology}:{}),stage:value.stage,spans,[contentKey]:value[contentKey],reason:value.reason,...(materials?{materials}:{}),...(value.links?{links:[...value.links]}:{})};
}
// Evidence pages beside the evidence spans, in the same order. Each page is blocks: text, an http(s) link, a quote with its source, or an uploaded file's reference.
function materialsInput(value,count){
  if(!Array.isArray(value)||!value.length||value.length>10||value.length!==count)error('invalid-argument','자료 항목을 확인해 주세요.');
  // A page needs a description or at least one block; the description is optional when there are blocks.
  return value.map(page=>{object(page,['blocks','text','target','id','sourceId','usage','category']);if(page.category!==undefined&&!validEvidenceType(page.category))error('invalid-argument','자료 성격을 확인해 주세요.');if(page.usage!==undefined&&(typeof page.usage!=='string'||page.usage.length>2000))error('invalid-argument','자료 설명은 2,000자 이내로 적어 주세요.');for(const key of ['id','sourceId'])if(page[key]!==undefined&&(typeof page[key]!=='string'||!page[key]||page[key].length>600))error('invalid-argument','자료 출처를 확인해 주세요.');if(page.target!==undefined){object(page.target,['role','index']);if(![...preparationDefinition(AGENDA_SCHEMA).map(i=>i.id)].includes(page.target.role)||!Number.isSafeInteger(page.target.index)||page.target.index<0||page.target.index>99)error('invalid-argument','자료를 붙일 답변을 확인해 주세요.');}if(!Array.isArray(page.blocks)||page.blocks.length>10||page.text!==undefined&&(typeof page.text!=='string'||page.text.length>2000)||!page.blocks.length&&!page.text?.trim()&&!page.usage?.trim())error('invalid-argument','자료 항목을 확인해 주세요.');return {...(page.id?{id:page.id}:{}),...(page.sourceId?{sourceId:page.sourceId}:{}),...(page.text?.trim()?{text:page.text}:{}),...(page.target?{target:{...page.target}}:{}),...(page.usage!==undefined?{usage:page.usage.trim()}:{}),...(page.category?{category:{...page.category}}:{}),blocks:page.blocks.map(blockInput)};});
}
function blockInput(m){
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
const projectId=value=>{
  if(typeof value!=='string'||!/^[a-f\d]{32}$/.test(value))error('invalid-argument','프로젝트를 확인해 주세요.');
  return value;
};
const inviteCode=value=>{
  if(typeof value!=='string'||!/^[A-Za-z\d_-]{22}$/.test(value.trim()))error('invalid-argument','초대 코드를 확인해 주세요.');
  return value.trim();
};
const contactKeys=['name','email','github','phone','studentId'];
// Contacts other than the name are shared only when explicitly marked public; missing settings mean private.
export const ownProfile=p=>({...Object.fromEntries(contactKeys.map(key=>[key,p[key]||''])),visibility:Object.fromEntries(contactKeys.map(key=>[key,key==='name'||p.visibility?.[key]===true]))});
export const sharedProfile=p=>Object.fromEntries(contactKeys.map(key=>[key,key==='name'||p.visibility?.[key]===true?p[key]||'':'']));
export const openingPhase=p=>p.openingMeeting?.phase==='completed'?'planning':p.openingMeeting?.phase==='active'?'active':p.openingRequirements?.startedAt||Object.keys(p.openingAnswers||{}).length||Object.keys(p.openingMappings||{}).length?'active':'preparing';
const summary=(id,p)=>({id,name:p.name,goal:p.goal||'',projectType:p.projectType||null,ownerId:p.ownerId,updatedAt:p.updatedAt,createdAt:p.createdAt,accessRevision:p.accessRevision||0});
function joined(project,uid,owner=false) {
  if(!project||project.deletedAt||!project.memberIds.includes(uid)||owner&&project.ownerId!==uid)error('permission-denied',owner?'프로젝트 소유자만 초대를 관리할 수 있습니다.':'이 프로젝트의 팀원만 접근할 수 있습니다.');
}
function onboard(profile) {if(!profile?.completedAt)error('failed-precondition','팀에 공유할 프로필을 먼저 작성해 주세요.');}
export function validInvite(invite,project,codeHash) {
  if(inviteStatus(invite,project,codeHash)!=='active')error('not-found','유효하지 않거나 만료된 초대입니다. 새 초대를 요청해 주세요.');
}
export function inviteStatus(invite,project,codeHash){
  if(!invite||!project||project.deletedAt||project.activeInviteHash!==codeHash||invite.revoked)return 'missing';
  if(invite.expiresAt<=Date.now())return 'expired';
  if(invite.uses>=invite.maxUses)return 'exhausted';
  return 'active';
}
const inviteSummary=invite=>({status:'active',code:invite.code,expiresAt:invite.expiresAt,maxUses:invite.maxUses,uses:invite.uses});
const projectAgendas=project=>project.openingAgendas?.length?project.openingAgendas:project.openingAgenda?[project.openingAgenda]:[];
const queuedPlan=project=>{const plan=project.agendaPlan||{revision:0,choices:{}};return {...plan,revision:plan.revision+1,choices:{...plan.choices,...Object.fromEntries(projectAgendas(project).map(a=>[a.id,'queued']))}};};
const answerAgenda=(project,answer)=>{const agendas=projectAgendas(project);return answer.agendaId?agendas.find(a=>a.id===answer.agendaId):agendas.length===1?agendas[0]:null;};
const answerRequirements=(project,answer)=>{const agenda=answerAgenda(project,answer);return agenda?{items:agendaModes(agenda)}:project.openingRequirements;};
const projectAnswers=project=>[...Object.entries(project.openingAnswers||{}).map(([uid,a])=>({uid,...a})),...Object.entries(project.openingProposals||{}).map(([proposalId,a])=>({...a,proposalId})),...Object.values(project.openingCollaborations||{}).filter(a=>a.roundId===project.openingRoundId&&isSolutionTopology(answerAgenda(project,a)?.topology)).map(a=>({...a,uid:'team',shared:true}))].map(a=>{const agenda=answerAgenda(project,a);return {...a,...(agenda?{agendaId:agenda.id,agenda}:{})};});
const meetingAnswers=project=>{const answers=projectAnswers(project),shared=new Set(answers.filter(a=>a.shared).map(a=>a.agendaId));return answers.filter(a=>a.shared||!shared.has(a.agendaId));};
const projectScope=project=>project.openingAgenda?project.openingRequirements.items:(project.openingRequirements?.items?.goal||project.projectType==='game'&&!project.openingRequirements?.items?.problem?preparationItems:formPreparationItems)(project.openingRequirements,project.openingRequirements?.items?undefined:FORM_TOPOLOGY);
const roundInput=(project,input)=>{if(input.roundId!==undefined&&input.roundId!==null&&(typeof input.roundId!=='string'||!/^[a-f\d]{24}$/.test(input.roundId)))error('invalid-argument','안건을 확인해 주세요.');if((input.roundId||null)!==(project.openingRoundId||null))error('failed-precondition','진행하는 안건이 바뀌었습니다. 새로고침해 주세요.');};
const currentQuestion=project=>projectAgendas(project).map(agendaQuestion).join('\n\n')||openingQuestion(projectScope(project));
// An answer to an agenda taken out of the round stays stored but no longer joins its meeting.
const readyAnswers=project=>meetingAnswers(project).filter(a=>(a.shared||project.memberIds.includes(a.uid))&&(!projectAgendas(project).length||answerAgenda(project,a))&&isPreparationSchema(a.preparation?.schema)&&(a.shared||a.preparation.stage==='ready')&&a.content?.trim()&&!missingPreparation(a.preparation,a.content,answerRequirements(project,a)).length);
const belongsTo=(candidate,id)=>id===`purpose:${candidate.id}`||id.startsWith(`purpose:${candidate.id}:`)||id.startsWith(`gap:purpose:${candidate.id}:`);
const meetingTargets=candidate=>{
  const root=`purpose:${candidate.id}`;
  // A sub-session answer is one proposal over several slots: the first slot is the root, all slots follow its proposal judgment.
  if(candidate.preparation.schema===AGENDA_SCHEMA)return [root,...candidate.preparation.spans.slice(1).map((span,i)=>`${root}:${span.label}:${i+1}`)];
  return [root,...candidate.preparation.spans.flatMap((span,i)=>isProblemTopology(candidate.preparation.topology)&&span.label==='evidence'?[]:[`${root}:${span.label}:${i}`])];
};
const mapState=project=>({selection:project.problemSelection||null,resourceUses:project.resourceUses||{},resources:project.resources||{},revision:project.mapRevision||0,edits:project.mapEdits||{},memos:project.mapMemos||{},removals:project.mapRemovals||{},nodes:project.mapNodes||{},links:project.mapLinks||{},log:project.mapLog||[]});
// Every map change is logged with who, when, and what it was before and after; nodes are kept as short snapshots so the log reads after they change.
const snapshot=node=>node&&{id:node.id,label:node.label||'',content:String(node.content||'').slice(0,120)};
const logged=(project,uid,now,entry)=>({mapLog:[...(project.mapLog||[]),{id:randomBytes(6).toString('hex'),at:now,by:uid,...entry}].slice(-300)});
const activeTarget=(project,id)=>typeof id==='string'&&project.openingMeeting?.phase==='active'&&(project.openingMeeting.candidates.some(c=>belongsTo(c,id))||Object.hasOwn(project.openingMeeting.memos||{},id));
const resourceCatalog=project=>graphResources(projectGraph(project),project.resources);
const projectGraph=project=>preparationGraph({schema:'purpose-v1',answers:[],meeting:project.openingMeeting,sharedMappings:Object.values(project.openingSharedMappings||{}),map:mapState(project)},project.projectType);
// Meeting editors use frozen candidates, without publishing them to the shared map.
const meetingGraph=project=>{const m=project.openingMeeting;return preparationGraph({schema:'purpose-v1',legacyTopology:!m.topology,answers:[],mappings:m.candidates.map(c=>m.links?.[c.id]?{...c,links:m.links[c.id]}:c),requirements:m.requirements,decisions:m.decisions,edits:m.edits,memos:{...m.contextMemos,...m.memos},removals:m.removals},project.projectType);};
const editGraph=(project,id)=>activeTarget(project,id)?meetingGraph(project):projectGraph(project);
function meetingSize(project,update){if(Buffer.byteLength(JSON.stringify({...project,...update}),'utf8')>786432)error('resource-exhausted','이 프로젝트의 기록이 가득 찼습니다.');}
async function limit(db,uid,action) {
  const ref=db.doc(`tmgo_limits/${hash(`${uid}:${action}`)}`),now=Date.now();
  const max=action==='text.structure'?15:action==='text.translate'?10:['memos.recommend','questions.recommend','agendas.recommend','goals.suggest'].includes(action)?5:['evidence.classify','slides.classify','links.preview'].includes(action)?20:['invites.create','projects.create'].includes(action)?10:action.startsWith('invites.')?20:60;
  await db.runTransaction(async tx=>{
    const data=(await tx.get(ref)).data(),same=data&&now-data.start<60000;
    if(same&&data.count>=max)error('resource-exhausted','요청이 많습니다. 잠시 후 다시 시도해 주세요.');
    tx.set(ref,{start:same?data.start:now,count:same?data.count+1:1,cleanupAt:Timestamp.fromMillis(now+24*3600000)});
  });
}
async function executeWorkspace(request,db,services={}) {
  const uid=request.auth?.uid;
  if(!uid)error('unauthenticated','Google 로그인이 필요합니다.');
  object(request.data,['action','input','expectedUid']);
  if(request.data.expectedUid!==uid)error('permission-denied','계정이 변경되었습니다. 다시 열어 주세요.');
  const {action,input={}}=request.data;
  const actions=['text.structure','text.translate','account','profile.save','problems.start','problems.choose','problems.finish','project-data.save','sources.save','sources.attach','sources.detach','projects.create','projects.rename','projects.leave','projects.remove','projects.delete','projects.transfer','projects.get','projects.requirements','projects.start','projects.answer','elaborations.save','projects.connect','meetings.start','meetings.prepare','meetings.review','meetings.finish','meetings.memo','map.edit','map.image','map.material','map.add','map.link','map.remove','map.memo','memos.recommend','questions.recommend','agendas.recommend','goals.suggest','evidence.classify','slides.classify','links.preview','agendas.scope','agendas.choose','agendas.start','agendas.drop','invites.get','invites.create','invites.preview','invites.accept','invites.revoke'];
  if(!actions.includes(action))error('invalid-argument','지원하지 않는 요청입니다.');
  await limit(db,uid,action);
  const profileRef=db.doc(`tmgo_profiles/${uid}`);
  if(action==='account') {
    object(input,[]);
    const profile=(await profileRef.get()).data();
    if(!profile?.completedAt)return {profile:null,projects:[]};
    const projects=await db.collection('tmgo_projects').where('memberIds','array-contains',uid).get();
    return {profile:ownProfile(profile),projects:projects.docs.filter(d=>!d.data().deletedAt).map(d=>({...summary(d.id,d.data()),ownAnswer:d.data().openingAnswers?.[uid]?{revision:d.data().openingAnswers[uid].revision,updatedAt:d.data().openingAnswers[uid].updatedAt}:null})).sort((a,b)=>b.updatedAt-a.updatedAt)};
  }
  if(action==='profile.save') {
    // The contact email is the signed-in account's email and cannot be edited.
    const accountEmail=request.auth?.token?.email,profile=profileInput({...input,...(accountEmail?{email:accountEmail}:{})}),now=Date.now();
    await profileRef.set({...profile,completedAt:now,updatedAt:now},{merge:true});
    return {profile:ownProfile((await profileRef.get()).data())};
  }
  const profile=(await profileRef.get()).data();onboard(profile);
  if(action==='links.preview'){
    object(input,['projectId','url']);if(typeof input.url!=='string'||input.url.length>2000||!materialUrl(input.url))error('invalid-argument','링크 주소는 http:// 또는 https://로 시작해야 해요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);joined((await ref.get()).data(),uid);
    // The page is fetched by the server only for members, and only when it is public; a page that cannot be read is no preview, not an error.
    try{const preview=await (services.linkPreview||fetchLinkPreview)(input.url);return {preview:preview?{url:input.url,...preview}:null};}
    catch(err){if(err instanceof LinkPreviewError&&err.reason==='blocked')error('invalid-argument','공개된 링크만 미리 볼 수 있어요.');return {preview:null};}
  }
  if(action==='goals.suggest'){
    object(input,['projectId','title']);const title=required(input.title,'목적',100),ref=input.projectId===undefined?null:db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    const check=async()=>{if(!ref){onboard((await profileRef.get()).data());return;}const p=(await ref.get()).data();joined(p,uid);if(p.ownerId!==uid)error('permission-denied','소유자만 준비 목표를 정하거나 확인할 수 있어요.');};await check();
    if(!services.suggestGoalChecks)error('failed-precondition','목적에 맞는 논의를 찾지 못했어요. 잠시 후 다시 시도해 주세요.');
    let result;try{result=await services.suggestGoalChecks(title);}catch{error('unavailable','목적에 맞는 논의를 찾지 못했어요. 잠시 후 다시 시도해 주세요.');}await check();
    if(!Array.isArray(result.checks)||result.checks.some(c=>!['problem','solution','implementation','feasibility','slides'].includes(c))||new Set(result.checks).size!==result.checks.length)error('internal','추천 조건을 확인하지 못했어요.');return result;
  }
  if(action==='slides.classify'){
    object(input,['projectId','slide']);const slide=input.slide;object(slide,['title','index','count','nodes']);
    const text=(v,n)=>typeof v==='string'&&v.length<=n;if(!text(slide.title,100)||!Number.isSafeInteger(slide.index)||!Number.isSafeInteger(slide.count)||slide.index<0||slide.count<1||slide.count>20||slide.index>=slide.count||!Array.isArray(slide.nodes)||slide.nodes.length>12||slide.nodes.some(n=>{object(n,['role','content']);return !text(n.role,40)||!text(n.content,800);}))error('invalid-argument','슬라이드 내용을 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);joined((await ref.get()).data(),uid);if(!services.classifySlide)error('failed-precondition','슬라이드 자동 분류를 연결하지 못했어요.');
    const result=await services.classifySlide(slide);joined((await ref.get()).data(),uid);return result;
  }
  if(action==='evidence.classify'){
    object(input,['projectId','material','targets']);if(input.targets!==undefined&&!validTargets(input.targets))error('invalid-argument','자료를 붙인 노드를 확인해 주세요.');const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);joined((await ref.get()).data(),uid);
    // The character being judged is not part of the question; a handed-back (null) or old one is ignored.
    const material=materialsInput([{...input.material,category:undefined}],1)[0];if(!services.classifyEvidence)error('failed-precondition','자료 성격 자동 분류를 연결하지 못했어요.');
    const result=await services.classifyEvidence(material,input.targets||[]);joined((await ref.get()).data(),uid);return result;
  }
  if(action==='sources.attach'||action==='sources.detach'){
    object(input,['projectId','nodeId','sourceId','expectedRevision','sourceRevision','usage']);if(input.usage!==undefined&&(typeof input.usage!=='string'||input.usage.length>2000))error('invalid-argument','이 자료로 무엇을 말하려는지 2,000자 이내로 적어 주세요.');const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{const project=(await tx.get(ref)).data();joined(project,uid);if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision!==(project.mapRevision||0))error('failed-precondition','맵이 바뀌었어요. 다시 열어 주세요.');
      const graph=projectGraph(project),node=graph.nodes.find(n=>n.id===input.nodeId&&!n.temporary&&!['memo','question'].includes(n.kind)),source=resourceCatalog(project).find(s=>s.id===input.sourceId);
      if(!node||!source)error('not-found','자료와 대상 노드를 확인해 주세요.');if(input.sourceRevision!==source.revision)error('failed-precondition','자료가 바뀌었어요. 다시 골라 주세요.');
      const now=Date.now(),key=hash(node.id+'>'+source.id).slice(0,24),update={resources:{...project.resources,[source.id]:{material:source.material,revision:source.revision}},resourceUses:{...project.resourceUses,[key]:{nodeId:node.id,sourceId:source.id,state:action==='sources.attach'?'attached':'removed',...(input.usage!==undefined?{usage:input.usage.trim()}:{})}},mapRevision:input.expectedRevision+1,updatedAt:now,...logged(project,uid,now,{type:'material.edit',before:snapshot(node)})};
      meetingSize(project,update);tx.update(ref,update);const next={...project,...update};return {map:mapState(next),resources:resourceCatalog(next)};
    });
  }
  if(action==='project-data.save'||action==='sources.save'){
    object(input,['projectId','expectedRevision',...(action==='sources.save'?['sourceId','material']:['kind','value',...(input.kind==='outline'?['base']:[])])]);
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','저장 버전을 확인해 주세요.');
    const id=projectId(input.projectId),ref=db.doc(`tmgo_projects/${id}`);let saved=null;
    const result=await db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);let update,updatedSourceId;
      if(action==='sources.save'){
        const previous=input.sourceId&&resourceCatalog(project).find(s=>s.id===input.sourceId);
        if(input.sourceId&&!previous)error('not-found','자료를 찾지 못했어요.');
        if((previous?.revision||0)!==input.expectedRevision)error('failed-precondition','자료가 바뀌었어요. 다시 열어 주세요.');
        object(input.material,['text','blocks','category']);
        // category:null hands the material back to 자동 분류; leaving it out keeps an earlier manual choice (older clients).
        const handedBack=input.material.category===null;if(handedBack)delete input.material.category;const material=materialsInput([input.material],1)[0];if(!handedBack&&!material.category&&previous?.material.category&&(previous.material.category.manual||isDeepStrictEqual(previous.material.blocks,material.blocks)&&String(previous.material.text||'')===String(material.text||'')))material.category=previous.material.category;
        for(const block of material.blocks)if(block.file&&!block.file.path.startsWith(`projects/${id}/files/${uid}/`)&&!previous?.material.blocks.some(b=>b.file?.path===block.file.path&&b.file.size===block.file.size&&b.file.type===block.file.type))error('permission-denied','프로젝트에 올린 파일을 골라 주세요.');
        const sourceId=previous?.id||'source:'+randomBytes(12).toString('hex');updatedSourceId=sourceId;
        update={resources:{...project.resources,[sourceId]:{material,revision:input.expectedRevision+1}},mapRevision:(project.mapRevision||0)+1,updatedAt:Date.now()};
      }else{
        if(!['board','outline'].includes(input.kind))error('invalid-argument','화면을 확인해 주세요.');
        // Slides saved from an older version are merged slide by slide with what teammates saved since (base = where this save started).
        const revision=project[input.kind]?.revision||0,stale=revision!==input.expectedRevision;
        if(stale&&!(input.kind==='outline'&&Array.isArray(input.base)&&input.base.length<=20&&input.base.every(s=>s&&typeof s==='object'&&typeof s.id==='string')&&Array.isArray(input.value?.sections)))error('failed-precondition','다른 팀원이 수정했어요. 다시 열어 주세요.');
        let stored=input.value;
        if(input.kind==='board'){
          stored=scheduleInput(input.value);if(!stored)error('invalid-argument','일정과 조건을 확인해 주세요.');
          // Older schedule clients cannot erase planning data. Only the owner approves or changes goal conditions.
          const old=project.board||{};if(stored.purpose===undefined&&old.purpose!==undefined)stored.purpose=old.purpose;if(stored.purpose!==old.purpose&&project.ownerId!==uid)error('permission-denied','소유자만 프로젝트 목적을 바꿀 수 있어요.');if(old.goals?.some(g=>g.eventId&&!stored.events.some(e=>e.id===g.eventId)&&stored.goals===undefined))error('failed-precondition','이 일정에 연결된 준비 목표의 날짜를 먼저 바꿔 주세요.');if(stored.goals===undefined&&old.goals)Object.assign(stored,{goals:old.goals,focusGoalId:old.focusGoalId||null});
          // The route edits travel with the board; a client that does not send them keeps them, and only the owner changes them.
          if(stored.route===undefined&&old.route)stored.route=old.route;if(!isDeepStrictEqual(stored.route||null,old.route||null)&&project.ownerId!==uid)error('permission-denied','소유자만 논의 경로를 바꿀 수 있어요.');
          if(!isDeepStrictEqual([stored.goals||[],stored.focusGoalId||null],[old.goals||[],old.focusGoalId||null])){
            if(project.ownerId!==uid)error('permission-denied','소유자만 준비 목표를 정하거나 확인할 수 있어요.');
            for(const goal of stored.goals||[])for(const c of goal.checks){const previous=old.goals?.find(g=>g.id===goal.id)?.checks.find(x=>x.type===c.type);
              if(c.confirmation&&!isDeepStrictEqual(c.confirmation,previous?.confirmation)){
                const stamp=goalStamp({map:mapState(project),outline:project.outline,sharedRevision:project.openingSharedRevision||0});if(!isDeepStrictEqual(c.confirmation,stamp))error('failed-precondition','판단이나 슬라이드가 바뀌었어요. 다시 확인해 주세요.');
              }else if(c.confirmation&&(!previous||!isDeepStrictEqual({...c,confirmation:null},{...previous,confirmation:null})))delete c.confirmation;
            }
          }
        }else{
          object(input.value,['sections']);const value=stale?{sections:mergeOutline(input.base,input.value.sections,project.outline?.sections||[])}:input.value;stored=value;if(!Array.isArray(value.sections)||value.sections.length>20)error('invalid-argument','구성은 20개 구역까지 만들 수 있어요.');
          const graph=projectGraph(project),known=new Set([...graph.nodes.map(n=>n.id),...(project.outline?.sections||[]).flatMap(s=>s.nodeIds)]);
          const sources=new Set(resourceCatalog(project).map(s=>s.id)),ids=new Set();for(const section of value.sections){object(section,['id','title','nodeIds','kind','sourceIds','memo']);if(!validSlideKind(section.kind)||section.memo!==undefined&&(typeof section.memo!=='string'||section.memo.length>1000)||section.sourceIds!==undefined&&(!Array.isArray(section.sourceIds)||section.sourceIds.length>20||new Set(section.sourceIds).size!==section.sourceIds.length||section.sourceIds.some(id=>!sources.has(id))))error('invalid-argument','슬라이드 종류와 자료를 확인해 주세요.');if(typeof section.id!=='string'||!/^section:[a-f\d-]{36}$/.test(section.id)||ids.has(section.id)||typeof section.title!=='string'||!section.title.trim()||section.title.length>100||!Array.isArray(section.nodeIds)||section.nodeIds.length>60||new Set(section.nodeIds).size!==section.nodeIds.length||section.nodeIds.some(id=>!known.has(id)))error('invalid-argument','구성에 넣을 노드를 확인해 주세요.');ids.add(section.id);}
        }
        update={[input.kind]:{...stored,revision:revision+1},updatedAt:Date.now()};
      }
      meetingSize(project,update);tx.update(ref,update);const next={...project,...update};if(update.outline)saved=next;return {...(updatedSourceId?{sourceId:updatedSourceId}:{}),board:next.board||null,outline:next.outline||null,resources:resourceCatalog(next),map:mapState(next)};
    });
    if(saved)await syncLive(services,id,saved);
    return result;
  }
  if(action==='projects.create') {
    object(input,['name','projectType','requestId','preparationGoal','initialBoard']);
    const name=required(input.name,'프로젝트 이름',100);
    const kind=projectKind(input.projectType);
    if(!kind)error('invalid-argument','게임 또는 문제 해결 중 만들 SW의 종류를 선택해 주세요.');
    if(typeof input.requestId!=='string'||!/^\w{8}-\w{4}-4\w{3}-[89ab]\w{3}-\w{12}$/i.test(input.requestId))error('invalid-argument','생성 요청을 다시 시작해 주세요.');
    const goals=input.preparationGoal===undefined?null:goalsInput([input.preparationGoal],[]);
    if(input.preparationGoal!==undefined&&(!goals||kind.id!=='problem-solving'||goals[0].checks.some(c=>c.confirmation)))error('invalid-argument','준비 목표를 확인해 주세요.');
    let initialBoard=null;
    if(input.initialBoard!==undefined){
      object(input.initialBoard,['events','goals','focusGoalId','purpose']);initialBoard=scheduleInput({...input.initialBoard,conditions:[]});
      if(!initialBoard||!initialBoard.goals||input.preparationGoal!==undefined||kind.id!=='problem-solving'||initialBoard.goals.some(g=>g.checks.some(c=>c.confirmation)))error('invalid-argument','목표와 일정을 확인해 주세요.');
    }
    const creationSetupHash=initialBoard?hash(JSON.stringify([initialBoard.events.map(e=>[e.id,e.title,e.date]),initialBoard.goals.map(g=>[g.id,g.kind,g.title,g.eventId,g.checks.map(c=>[c.type,c.required,c.scope,c.text??null])]),initialBoard.focusGoalId,...(initialBoard.purpose!==undefined?[initialBoard.purpose]:[])])):null;
    const goal=goals?.[0],creationGoalHash=goal?hash(JSON.stringify({id:goal.id,kind:goal.kind,title:goal.title,eventId:goal.eventId,checks:goal.checks.map(c=>({type:c.type,required:c.required,scope:c.scope,text:c.text??null}))})):null;
    const id=hash(`${uid}:${input.requestId}`).slice(0,32),ref=db.doc(`tmgo_projects/${id}`);
    return db.runTransaction(async tx=>{
      const previous=(await tx.get(ref)).data();
      if(previous?.deletedAt)error('failed-precondition','삭제한 프로젝트입니다.');
      if(previous){if(previous.ownerId!==uid||previous.name!==name||previous.projectType!==kind.id||(previous.creationGoalHash||null)!==creationGoalHash||(previous.creationSetupHash||null)!==creationSetupHash)error('already-exists','이미 처리된 생성 요청입니다.');return {project:summary(id,previous)};}
      const now=Date.now(),project={name,projectType:kind.id,ownerId:uid,memberIds:[uid],createdAt:now,updatedAt:now,activeInviteHash:null,...(initialBoard?{creationSetupHash,board:{revision:1,...initialBoard}}:goal?{creationGoalHash,board:{revision:1,events:[],conditions:[],goals:[goal],focusGoalId:goal.id}}:{})};
      tx.create(ref,project);return {project:summary(id,project)};
    });
  }
  if(action==='projects.rename'){
    object(input,['projectId','name','expectedRevision']);const name=required(input.name,'프로젝트 이름',100),ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','프로젝트 버전을 확인해 주세요.');
    return db.runTransaction(async tx=>{const project=(await tx.get(ref)).data();joined(project,uid);
      if(project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 이름을 바꿀 수 있습니다.');
      if((project.accessRevision||0)!==input.expectedRevision)error('failed-precondition','프로젝트가 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
      if(project.name===name)return {project:summary(ref.id,project)};
      const update={name,accessRevision:input.expectedRevision+1,updatedAt:Date.now()};tx.update(ref,update);return {project:summary(ref.id,{...project,...update})};
    });
  }
  if(['projects.leave','projects.remove','projects.delete'].includes(action)){
    object(input,['projectId','expectedRevision',...(action==='projects.delete'?['confirmation']:action==='projects.remove'?['memberUid']:[])]);
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','프로젝트 버전을 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    const result=await db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();
      joined(project,uid);
      if(action==='projects.leave'&&project.ownerId===uid)error('failed-precondition','소유권을 다른 팀원에게 넘긴 뒤 프로젝트에서 나갈 수 있습니다.');
      if(action==='projects.delete'&&project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 삭제할 수 있습니다.');
      if(action==='projects.remove'&&project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 팀원을 내보낼 수 있습니다.');
      if((project.accessRevision||0)!==input.expectedRevision)error('failed-precondition','프로젝트의 참여 상태가 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
      const now=Date.now(),accessRevision=input.expectedRevision+1;
      if(action==='projects.remove'){
        if(typeof input.memberUid!=='string'||input.memberUid===uid||!project.memberIds.includes(input.memberUid))error('invalid-argument','내보낼 팀원을 확인해 주세요.');
        const update={memberIds:project.memberIds.filter(id=>id!==input.memberUid),removedMembers:{...project.removedMembers,[input.memberUid]:now},accessRevision,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {project:summary(ref.id,{...project,...update})};
      }
      if(action==='projects.leave'){tx.update(ref,{memberIds:project.memberIds.filter(id=>id!==uid),accessRevision,updatedAt:now});return {left:true};}
      if(typeof input.confirmation!=='string'||input.confirmation!==project.name)error('invalid-argument','프로젝트 이름을 정확히 입력해 주세요.');
      // Deletion revokes membership immediately, including Storage access. There is no restore path.
      tx.update(ref,{deletedAt:now,memberIds:[],activeInviteHash:null,accessRevision,updatedAt:now});return {deleted:true};
    });
    // Whoever left or was removed loses live access right away.
    await syncLive(services,ref.id,(await ref.get()).data());
    return result;
  }
  if(action==='projects.transfer'){
    object(input,['projectId','newOwnerUid','expectedRevision']);
    const id=projectId(input.projectId),newOwnerUid=required(input.newOwnerUid,'새 소유자',128),ref=db.doc(`tmgo_projects/${id}`);
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','프로젝트 버전을 확인해 주세요.');
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      if(project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 소유권을 넘길 수 있습니다.');
      if((project.accessRevision||0)!==input.expectedRevision)error('failed-precondition','프로젝트의 참여 상태가 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
      if(newOwnerUid===uid||!project.memberIds.includes(newOwnerUid))error('invalid-argument','다른 프로젝트 팀원을 선택해 주세요.');
      const update={ownerId:newOwnerUid,accessRevision:input.expectedRevision+1,updatedAt:Date.now()};
      tx.update(ref,update);return {project:summary(id,{...project,...update})};
    });
  }
  if(action==='projects.get') {
    object(input,['projectId']);
    const id=projectId(input.projectId),project=(await db.doc(`tmgo_projects/${id}`).get()).data();joined(project,uid);
    // Opening a project keeps its live copy in step (this is how a new member, or an older project, gets one).
    await syncLive(services,id,project);
    const people=await db.getAll(...project.memberIds.map(id=>db.doc(`tmgo_profiles/${id}`)));
    const kind=projectKind(project.projectType);
    return {project:summary(id,project),opening:kind?{agendaRecommendations:project.agendaRecommendations||null,questionSuggestions:project.questionSuggestions||null,board:project.board||null,outline:project.outline||null,resources:resourceCatalog(project),schema:'purpose-v1',roundId:project.openingRoundId||null,agenda:project.openingAgenda||null,agendas:projectAgendas(project),plan:project.agendaPlan||{revision:0,choices:{}},phase:openingPhase(project),question:currentQuestion(project),requirements:{revision:project.openingRequirements?.revision||0,items:projectScope(project),...(project.openingRequirements?.startedAt?{startedAt:project.openingRequirements.startedAt}:{})},answers:projectAnswers(project).filter(a=>a.uid===uid&&!a.shared),collaborations:projectAnswers(project).filter(a=>a.shared),preparations:project.memberIds.flatMap(author=>{const answers=meetingAnswers(project).filter(a=>a.uid===author);return answers.length?answers.map(a=>({uid:author,...(a.proposalId?{proposalId:a.proposalId}:{}),...(a.agendaId?{agendaId:a.agendaId}:{}),stage:a.preparation?.stage||'write',revision:a.revision,missingRequired:!!missingPreparation(a.preparation,a.content,answerRequirements(project,a)).length})): [{uid:author,stage:'write',revision:0}];}).concat(projectAnswers(project).filter(a=>a.shared).map(a=>({uid:a.uid,shared:true,proposalId:a.proposalId,agendaId:a.agendaId,stage:sharedPreparationReady(a,answerAgenda(project,a))?'ready':'write',revision:a.revision,missingRequired:!!missingPreparation(a.preparation,a.content,answerRequirements(project,a)).length}))),meeting:project.openingMeeting||null,map:mapState(project),history:Object.values(project.openingMeetings||{}).sort((a,b)=>b.completedAt-a.completedAt),sharedRevision:project.openingSharedRevision||0,sharedMappings:Object.values(project.openingSharedMappings||{}),mappings:Object.values(project.openingMappings||{}).filter(m=>m.uid===uid)}:null,members:people.filter(p=>p.exists).map(p=>({uid:p.id,...sharedProfile(p.data()),role:p.id===project.ownerId?'owner':'member'}))};
  }
  if(action==='text.structure'){
    object(input,['projectId','text','role']);if(!structureInput(input.text,input.role))error('invalid-argument','정리할 내용을 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`),p=(await ref.get()).data();joined(p,uid);
    // A published claim has one reading preview for everyone; private draft excerpts remain account-scoped.
    const visible=[...projectGraph(p).nodes,...(p.openingMeeting?.phase==='active'?meetingGraph(p).nodes:[])],shared=visible.some(n=>!n.temporary&&nodeRole(n)===input.role&&(n.material&&n.originalContent===undefined?materialPage(n.material)?.text||'':n.content)===input.text);
    const key=structureKey(shared?'shared':'private:'+uid,input.role,input.text),cached=p.nodePreviewCache?.[key];if(cached?.version===STRUCTURE_VERSION)return {preview:cached,cached:true};
    if(!services.structure)error('failed-precondition','자동 정리 연결을 확인해 주세요.');
    // shortcut: a shared monthly character budget bounds MVP spend; tune from actual usage before expanding it.
    const month=scheduleDate().slice(0,7),budget=db.doc(`tmgo_limits/${hash('structure-month:'+month)}`);
    await db.runTransaction(async tx=>{const current=(await tx.get(budget)).data(),used=current?.characters||0;if(used+input.text.length>500000)error('resource-exhausted','이번 달 자동 정리 사용량에 도달했어요. 원문은 계속 볼 수 있어요.');const [year,m]=month.split('-').map(Number);tx.set(budget,{characters:used+input.text.length,cleanupAt:Timestamp.fromMillis(Date.UTC(year,m+1,1))});});
    let result;try{result=await services.structure(input.text,input.role);result={...structureResult({headline:result.headline,sections:result.sections},input.text),model:String(result.model||'').slice(0,80)};}catch{error('unavailable','자동 정리를 불러오지 못했어요. 원문은 그대로 있어요.');}
    const preview=await db.runTransaction(async tx=>{const current=(await tx.get(ref)).data();joined(current,uid);if(current.nodePreviewCache?.[key]?.version===STRUCTURE_VERSION)return current.nodePreviewCache[key];const entries=Object.entries({...current.nodePreviewCache,[key]:result}).slice(-60);while(entries.length&&Buffer.byteLength(JSON.stringify({...current,nodePreviewCache:Object.fromEntries(entries)}),'utf8')>786432)entries.shift();if(entries.length)tx.update(ref,{nodePreviewCache:Object.fromEntries(entries)});return result;});
    return {preview,cached:preview!==result};
  }
  if(action==='text.translate'){
    object(input,['projectId','texts','language']);if(!translationInput(input.texts,input.language))error('invalid-argument','번역할 내용과 언어를 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);joined((await ref.get()).data(),uid);
    if(!services.translate)error('failed-precondition','번역 연결을 확인해 주세요.');
    // shortcut: shared MVP translation budget; raise only after reviewing actual usage and billing.
    const month=scheduleDate().slice(0,7),budget=db.doc(`tmgo_limits/${hash('translation-month:'+month)}`),characters=input.texts.reduce((n,t)=>n+t.length,0);
    await db.runTransaction(async tx=>{const current=(await tx.get(budget)).data(),used=current?.characters||0;if(used+characters>500000)error('resource-exhausted','이번 달 번역 사용량에 도달했어요. 원문은 계속 볼 수 있어요.');const [year,m]=month.split('-').map(Number);tx.set(budget,{characters:used+characters,cleanupAt:Timestamp.fromMillis(Date.UTC(year,m+1,1))});});
    let texts;try{texts=await services.translate(input.texts,input.language);}catch{error('unavailable','번역을 불러오지 못했어요. 원문을 표시합니다.');}
    joined((await ref.get()).data(),uid);
    if(!Array.isArray(texts)||texts.length!==input.texts.length||texts.some(t=>typeof t!=='string'||t.length>20000))error('internal','번역 결과를 확인하지 못했어요.');
    return {texts,language:input.language};
  }
  if(action==='agendas.recommend'){
    object(input,['projectId','expectedRevision','boardRevision','meetingRevision','planRevision','force','offset']);const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    const snapshot=p=>({today:scheduleDate(),sharedRevision:p.openingSharedRevision||0,resources:resourceCatalog(p),outline:p.outline||null,schema:'purpose-v1',roundId:p.openingRoundId||null,requirementsRevision:p.openingRequirements?.revision||0,agendas:projectAgendas(p),sharedMappings:Object.values(p.openingSharedMappings||{}),answers:[],map:mapState(p),board:p.board||null,history:Object.values(p.openingMeetings||{}).sort((a,b)=>b.completedAt-a.completedAt).slice(0,3),meeting:p.openingMeeting||null,plan:p.agendaPlan||{revision:0,choices:{}}});
    const check=p=>{joined(p,uid);if(p.ownerId!==uid)error('permission-denied','소유자만 안건을 추천받을 수 있어요.');if(p.openingMeeting?.phase==='active')error('failed-precondition','회의를 마친 뒤 다음 안건을 추천받을 수 있어요.');if([input.expectedRevision,input.boardRevision,input.meetingRevision,input.planRevision].some(v=>!Number.isSafeInteger(v)||v<0)||input.expectedRevision!==(p.mapRevision||0)||input.boardRevision!==(p.board?.revision||0)||input.meetingRevision!==(p.openingMeeting?.revision||0)||input.planRevision!==(p.agendaPlan?.revision||0))error('failed-precondition','맵이나 논의가 바뀌었어요. 다시 요청해 주세요.');};
    if(input.offset!==undefined&&(!Number.isSafeInteger(input.offset)||input.offset<0||input.offset>10000))error('invalid-argument','추천 범위를 확인해 주세요.');
    if(input.force!==undefined&&typeof input.force!=='boolean')error('invalid-argument','추천 요청을 확인해 주세요.');
    const project=(await ref.get()).data();check(project);const state=snapshot(project),fingerprint=hash(JSON.stringify(state));
    const offset=project.agendaRecommendations?.programVersion===KINEXIN.recommendation.version&&project.agendaRecommendations?.fingerprint===fingerprint?input.offset||0:0;
    if(project.agendaRecommendations?.programVersion===KINEXIN.recommendation.version&&!input.force&&!project.agendaRecommendations?.fallback&&(project.agendaRecommendations.sharedRevision||0)===state.sharedRevision&&(project.agendaRecommendations?.candidateOffset||0)===offset&&project.agendaRecommendations?.fingerprint===fingerprint)return {recommendations:project.agendaRecommendations,cached:true};
    if(!services.recommendAgendas)error('failed-precondition','안건 추천 함수 설정을 확인해 주세요.');
    const result=await services.recommendAgendas(state,project.projectType,offset),allowed=new Set(agendaCandidates(state,project.projectType).map(c=>c.id));
    if(!Array.isArray(result.cards)||result.cards.length>5||new Set(result.cards.map(c=>c.id)).size!==result.cards.length||result.cards.some(c=>!allowed.has(c.id)||typeof c.reason!=='string'||c.reason.length>500||!Number.isFinite(c.score)||c.score<0||c.score>1||!['jev','structure'].includes(c.origin)||c.checks!==undefined&&(!Array.isArray(c.checks)||c.checks.length>12||c.checks.some(k=>!Object.hasOwn(KINEXIN.recommendation.checks,k)))))error('internal','추천 결과를 확인하지 못했어요.');
    if(result.solver&&(!Array.isArray(result.solver.decisions)||result.solver.decisions.length>16||result.solver.decisions.some(d=>!allowed.has(d.id)||typeof d.selected!=='boolean'||!Array.isArray(d.blockedBy)||d.blockedBy.some(k=>typeof k!=='string'||!Object.hasOwn(KINEXIN.recommendation.checks,k.replace(/-unknown$/,''))))))error('internal','추천 결과를 확인하지 못했어요.');
    return db.runTransaction(async tx=>{const current=(await tx.get(ref)).data();check(current);if(hash(JSON.stringify(snapshot(current)))!==fingerprint)error('failed-precondition','맵이나 논의가 바뀌었어요. 다시 요청해 주세요.');const recommendations={...(result.solver?{solver:result.solver}:{}),today:state.today,sharedRevision:state.sharedRevision,outlineRevision:current.outline?.revision||0,cards:result.cards,model:result.model||null,programId:result.programId,programVersion:result.programVersion,fallback:!!result.fallback,evaluated:result.evaluated,available:result.available,candidateOffset:result.candidateOffset||0,nextOffset:result.nextOffset??null,fingerprint,roundId:current.openingRoundId||null,requirementsRevision:current.openingRequirements?.revision||0,mapRevision:input.expectedRevision,boardRevision:input.boardRevision,meetingRevision:input.meetingRevision,meetingId:current.openingMeeting?.id||null};const update={agendaRecommendations:recommendations,updatedAt:Date.now()};meetingSize(current,update);tx.update(ref,update);return {recommendations};});
  }
  if(action==='questions.recommend'){
    object(input,['projectId','nodeId','expectedRevision','boardRevision']);const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    const check=project=>{joined(project,uid);if(project.ownerId!==uid)error('permission-denied','소유자만 다음 질문을 추천받을 수 있어요.');if(input.expectedRevision!==(project.mapRevision||0)||input.boardRevision!==(project.board?.revision||0))error('failed-precondition','판단이나 제약조건이 바뀌었어요. 다시 요청해 주세요.');};
    const project=(await ref.get()).data();check(project);if(!services.recommendQuestions)error('failed-precondition','질문 추천을 연결하지 못했어요.');
    const graph=projectGraph(project),graphHash=hash(JSON.stringify(graph)),result=await services.recommendQuestions(graph,input.nodeId,project.board);
    return db.runTransaction(async tx=>{const current=(await tx.get(ref)).data();check(current);if(hash(JSON.stringify(projectGraph(current)))!==graphHash)error('failed-precondition','판단이나 제약조건이 바뀌었어요. 다시 요청해 주세요.');const questionSuggestions={model:result.model||null,programId:result.programId||null,programVersion:result.programVersion||null,graphHash,mapRevision:input.expectedRevision,boardRevision:input.boardRevision,cards:result.cards};const update={questionSuggestions};meetingSize(current,update);tx.update(ref,update);return {...result,questionSuggestions};});
  }
  if(['map.material','map.image','map.edit','map.remove','map.memo','map.add','map.link','memos.recommend'].includes(action)){
    object(input,['projectId','expectedRevision','expectedMeetingRevision',...(action==='map.material'?['nodeId','material']:action==='map.image'?['nodeId','index','path','file','roundId','meetingId']:action==='map.edit'?['nodeId','text']:action==='map.memo'?['memoId','parentId','content']:action==='map.add'?['mode','nodeId','targetId','role','texts']:action==='map.link'?['op','from','to','newId']:['nodeId'])]);
    const id=projectId(input.projectId),ref=db.doc(`tmgo_projects/${id}`);
    const check=project=>{joined(project,uid);if(action==='memos.recommend'&&project.ownerId!==uid)error('permission-denied','소유자만 안건을 추천받을 수 있습니다.');if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision!==(project.mapRevision||0)||!Number.isSafeInteger(input.expectedMeetingRevision)||input.expectedMeetingRevision!==(project.openingMeeting?.revision||0))error('failed-precondition','맵이나 회의가 바뀌었습니다. 새로고침해 주세요.');};
    if(action==='memos.recommend'){
      const project=(await ref.get()).data();check(project);const graph=editGraph(project,input.nodeId),memo=graph.nodes.find(n=>n.id===input.nodeId&&n.kind==='memo'&&n.content.trim());
      if(!memo)error('invalid-argument','내용이 있는 메모를 선택해 주세요.');
      if(!services.recommendMemo)error('failed-precondition','Jev 추천 함수 설정을 확인해 주세요. 직접 논의 종류를 고를 수도 있어요.');
      const result=await services.recommendMemo(graph,memo);check((await ref.get()).data());return result;
    }
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();check(project);const pending=activeTarget(project,input.nodeId||input.memoId);if(pending&&project.ownerId!==uid)error('permission-denied','진행 중 회의는 소유자만 수정할 수 있습니다.');const graph=editGraph(project,input.nodeId||input.memoId),now=Date.now(),next=(project.mapRevision||0)+1;
      let update;
      if(action==='map.material'){
        const node=graph.nodes.find(n=>n.id===input.nodeId&&!n.temporary&&!['memo','question'].includes(n.kind));
        if(!node)error('invalid-argument','자료를 연결할 노드를 골라 주세요.');
        const value=input.material;object(value,['text','blocks']);
        if(typeof value.text!=='string'||value.text.length>2000||!Array.isArray(value.blocks)||value.blocks.length>10)error('invalid-argument','자료 내용을 확인해 주세요.');
        const material={text:value.text,blocks:value.blocks.map(blockInput)},old=materialPage(node.material);
        const oldFiles=new Map((old?.blocks||[]).filter(b=>b.file).map(b=>[b.file.path,b.file]));
        for(const block of material.blocks)if(block.file){const previous=oldFiles.get(block.file.path);
          if(previous){if(block.file.size!==previous.size||block.file.type!==previous.type)error('invalid-argument','기존 파일 정보는 이름만 바꿀 수 있어요.');}
          else if(!block.file.path.startsWith(`projects/${id}/files/${uid}/`))error('permission-denied','직접 올린 프로젝트 파일을 골라 주세요.');
        }
        if(nodeRole(node)!=='evidence'){
          if(pending)error('failed-precondition','회의 준비에서 이 답변에 관련 자료를 붙여 주세요.');
          if(!material.text.trim()&&!material.blocks.length)error('invalid-argument','자료를 넣어 주세요.');
          const nodeId='added:'+randomBytes(12).toString('hex'),content=material.text||material.blocks.map(b=>b.file?.name||b.url||b.quote||'').join('\n');
          update={mapNodes:{...project.mapNodes,[nodeId]:{role:'evidence',content,material,from:[],to:[node.id],by:uid,createdAt:now}},...logged(project,uid,now,{type:'node.add',after:[{id:nodeId,label:'자료',content}]})};
          if(Object.keys(update.mapNodes).length>300)error('resource-exhausted','맵에 추가한 노드가 너무 많습니다.');
        }else{
          const edit={material,by:uid,updatedAt:now},empty=!material.text.trim()&&!material.blocks.length&&node.originalContent===undefined,removal={label:node.label||'',content:node.content,by:uid,updatedAt:now};
          if(activeTarget(project,node.id)){const previous=project.openingMeeting,meeting={...previous,...(empty?{removals:{...previous.removals,[node.id]:removal}}:{edits:{...previous.edits,[node.id]:{...previous.edits?.[node.id],...edit}}}),revision:previous.revision+1,updatedAt:now};update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};}
          update={...(empty?{mapRemovals:{...project.mapRemovals,[node.id]:removal}}:{mapEdits:{...project.mapEdits,[node.id]:{...project.mapEdits?.[node.id],...edit}}}),...logged(project,uid,now,{type:empty?'node.remove':'material.edit',before:snapshot(node)})};
        }
        if(!pending&&nodeRole(node)==='evidence'&&project.resources?.['node:'+node.id])update.resources={...project.resources,['node:'+node.id]:{material,revision:project.resources['node:'+node.id].revision+1}};
      }else if(action==='map.image'){
        roundInput(project,input);
        const node=graph.nodes.find(n=>n.id===input.nodeId&&!n.temporary),page=materialPage(node?.material);
        if(!page||!Number.isSafeInteger(input.index)||page.blocks?.[input.index]?.kind!=='image'||page.blocks[input.index].file.path!==input.path)error('failed-precondition','사진이 바뀌었습니다. 새로고침해 주세요.');
        const block=blockInput({kind:'image',file:input.file});
        if(!block.file.path.startsWith(`projects/${id}/files/${uid}/`))error('permission-denied','직접 올린 프로젝트 사진을 선택해 주세요.');
        const material={...page,blocks:page.blocks.map((b,i)=>i===input.index?{...b,file:block.file}:b)},edit={material,by:uid,updatedAt:now};
        if(activeTarget(project,node.id)){
          const previous=project.openingMeeting;
          if(input.meetingId!==previous.id)error('failed-precondition','회의가 바뀌었습니다. 새로고침해 주세요.');
          const meeting={...previous,edits:{...previous.edits,[node.id]:{...previous.edits?.[node.id],...edit}},revision:previous.revision+1,updatedAt:now};
          update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
        }
        update={mapEdits:{...project.mapEdits,[node.id]:{...project.mapEdits?.[node.id],...edit}},...logged(project,uid,now,{type:'image.edit',before:snapshot(node),fileBefore:page.blocks[input.index].file.name,fileAfter:block.file.name})};
        if(project.resources?.['node:'+node.id])update.resources={...project.resources,['node:'+node.id]:{material,revision:project.resources['node:'+node.id].revision+1}};
      }else if(action==='map.edit'||action==='map.remove'){
        // Writing into an empty slot fills it; removing needs a node that is actually there.
        const node=graph.nodes.find(n=>n.id===input.nodeId&&(action==='map.edit'||!n.temporary)&&n.kind!=='question');
        if(!node)error('invalid-argument','수정할 노드와 내용을 확인해 주세요.');

        if(action==='map.edit'&&(typeof input.text!=='string'||!input.text.trim()||input.text.length>(node.kind==='memo'?2000:4000)))error('invalid-argument','수정할 노드와 내용을 확인해 주세요.');
        if(activeTarget(project,node.id)){
          const previous=project.openingMeeting,edit={content:input.text,by:uid,updatedAt:now};
          const changes=action==='map.remove'?{removals:{...previous.removals,[node.id]:{label:node.label||'',content:node.content,by:uid,updatedAt:now}}}:node.kind==='memo'?{memos:{...previous.memos,[node.id]:{...previous.memos[node.id],...edit}}}:{edits:{...previous.edits,[node.id]:{...previous.edits?.[node.id],...edit}}};
          const meeting={...previous,...changes,revision:previous.revision+1,updatedAt:now};update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
        }
        if(action==='map.remove')update={mapRemovals:{...project.mapRemovals,[node.id]:{label:node.label||'',content:node.content,by:uid,updatedAt:now}},...logged(project,uid,now,{type:'node.remove',before:snapshot(node)})};
        else{
          if(typeof input.text!=='string'||!input.text.trim()||input.text.length>4000||node.kind==='memo'&&input.text.length>2000)error('invalid-argument','수정할 노드와 내용을 확인해 주세요.');
          const edit={content:input.text,by:uid,updatedAt:now};
          update=project.mapMemos?.[node.id]?{mapMemos:{...project.mapMemos,[node.id]:{...project.mapMemos[node.id],...edit}}}:{mapEdits:{...project.mapEdits,[node.id]:{...project.mapEdits?.[node.id],...edit}}};
          // Filling the slot a map removal left brings the node back with the new text; the removal stays in the change log.
          if(node.deleted&&project.mapRemovals?.[node.id]){const removals={...project.mapRemovals};delete removals[node.id];update.mapRemovals=removals;}
          Object.assign(update,logged(project,uid,now,{type:'node.edit',before:snapshot(node),after:snapshot({...node,content:input.text})}));
        }
      }else if(action==='map.link'){
        // Links change without touching nodes: add (next role only), remove, or move one end of a link (retarget).
        const find=id=>graph.nodes.find(n=>n.id===id),edge=graph.edges.find(e=>!e.memo&&e.from===input.from&&e.to===input.to),links={...project.mapLinks},key=(from,to)=>hash(`${from}>${to}`).slice(0,24);
        if([input.from,input.to,input.newId].some(id=>id!==undefined&&typeof id!=='string'))error('invalid-argument','연결할 노드를 확인해 주세요.');
        let entry;
        if(input.op==='add'){const plan=linkPlan(graph,input.from,input.to);if(!plan||plan.roles.length)error('invalid-argument','바로 이어질 수 있는 노드끼리만 연결할 수 있어요.');links[key(plan.start.id,plan.end.id)]={from:plan.start.id,to:plan.end.id,state:'added',by:uid,at:now};entry={type:'link.add',after:{from:snapshot(plan.start),to:snapshot(plan.end)}};}
        else if(input.op==='remove'){if(!edge)error('invalid-argument','끊을 연결을 확인해 주세요.');links[key(edge.from,edge.to)]={from:edge.from,to:edge.to,state:'removed',by:uid,at:now};entry={type:'link.remove',before:{from:snapshot(find(edge.from)),to:snapshot(find(edge.to))}};}
        else if(input.op==='retarget'){
          const keep=input.newId!==undefined&&input.from&&input.to&&input.newId!==input.from&&input.newId!==input.to?(retargetable(graph,{from:input.from,to:input.to},'from',input.newId)?'from':retargetable(graph,{from:input.from,to:input.to},'to',input.newId)?'to':null):null;
          if(!edge||!keep)error('invalid-argument','바꿀 연결 대상을 확인해 주세요.');
          const [from,to]=keep==='from'?[edge.from,input.newId]:[input.newId,edge.to];
          links[key(edge.from,edge.to)]={from:edge.from,to:edge.to,state:'removed',by:uid,at:now};links[key(from,to)]={from,to,state:'added',by:uid,at:now+1};
          entry={type:'link.retarget',before:{from:snapshot(find(edge.from)),to:snapshot(find(edge.to))},after:{from:snapshot(find(from)),to:snapshot(find(to))}};
        }else error('invalid-argument','연결을 바꿀 방법을 확인해 주세요.');
        if(Object.keys(links).length>500)error('resource-exhausted','맵의 연결 변경이 너무 많습니다.');
        update={mapLinks:links,...logged(project,uid,now,entry)};
      }else if(action==='map.add'){
        // Three ways in: write the roles between this node and another (link), attach the next role alone (append, leaving its next slot empty for a later agenda), or copy this node's links (sibling).
        const plan=additionPlan(graph,{mode:input.mode,from:input.nodeId,target:input.targetId,role:input.role}),texts=input.texts,stamp={by:uid,createdAt:now},nodes={};
        if(!checkPlan(graph,plan))error('invalid-argument','노드를 추가할 위치를 확인해 주세요.');
        if(!Array.isArray(texts)||texts.length!==plan.drafts.length||texts.some(text=>typeof text!=='string'||!text.trim()||text.length>4000))error('invalid-argument','새 노드의 내용을 적어 주세요.');
        // Steps that fall on an existing empty slot fill it (a map edit); the rest become new nodes, and links close the path.
        if(plan.drafts.some(d=>d.gapId&&activeTarget(project,d.gapId)))error('failed-precondition','진행 중 회의의 빈칸은 회의에서 채워 주세요.');
        const ids=plan.drafts.map(d=>d.gapId||'added:'+randomBytes(12).toString('hex')),real=id=>id.startsWith('draft:')?ids[+id.slice(6)]:id,fills={},links={...project.mapLinks};let removals=project.mapRemovals;
        plan.drafts.forEach((draft,i)=>{
          if(draft.gapId){fills[draft.gapId]={...project.mapEdits?.[draft.gapId],content:texts[i],by:uid,updatedAt:now};if(removals?.[draft.gapId]){removals={...removals};delete removals[draft.gapId];}return;}
          nodes[ids[i]]={...(graph.nodes.find(n=>n.id===input.nodeId)?.topology?{topology:graph.nodes.find(n=>n.id===input.nodeId).topology,scopeId:graph.nodes.find(n=>n.id===input.nodeId).scopeId||input.nodeId}:{}),role:draft.role,content:texts[i],from:draft.from.map(real),to:draft.to.map(real),...stamp};
        });
        for(const link of plan.links||[])links[hash(`${link.from}>${link.to}`).slice(0,24)]={from:link.from,to:link.to,state:'added',by:uid,at:now};
        if(plan.gap)nodes['added:'+randomBytes(12).toString('hex')]={role:plan.gap.role,gap:true,from:plan.gap.from.map(real),to:[],...stamp};
        if(Object.keys(project.mapNodes||{}).length+Object.keys(nodes).length>300)error('resource-exhausted','맵에 추가한 노드가 너무 많습니다.');
        update={mapNodes:{...project.mapNodes,...nodes},...(Object.keys(fills).length?{mapEdits:{...project.mapEdits,...fills}}:{}),...(removals!==project.mapRemovals?{mapRemovals:removals}:{}),...(plan.links?.length?{mapLinks:links}:{}),...logged(project,uid,now,{type:'node.add',mode:input.mode,from:snapshot(graph.nodes.find(n=>n.id===input.nodeId)),after:plan.drafts.map((d,i)=>({id:ids[i],label:d.role,content:texts[i].slice(0,120),...(d.gapId?{filled:true}:{})}))})};
        Object.assign(update,{mapRevision:next,updatedAt:now});meetingSize(project,update);tx.update(ref,update);return {map:mapState({...project,...update}),nodeIds:[...ids,...Object.keys(nodes).filter(id=>!ids.includes(id))]};
      }else{
        const existing=graph.nodes.find(n=>n.id===input.memoId&&n.kind==='memo');
        if(input.memoId!==undefined&&!existing)error('invalid-argument','메모를 확인해 주세요.');

        if(input.parentId!==undefined&&input.parentId!==null&&!memoParents(graph,input.memoId).some(n=>n.id===input.parentId))error('invalid-argument','순환하지 않는 연결할 노드를 선택해 주세요.');
        const content=input.content??existing?.content;
        if(typeof content!=='string'||content.length>2000)error('invalid-argument','메모는 2,000자 이내로 적어 주세요.');
        if(!existing&&graph.nodes.filter(n=>n.kind==='memo').length>=100)error('resource-exhausted','메모는 최대 100개까지 만들 수 있습니다.');
        const memoId=existing?.id||'memo:'+randomBytes(12).toString('hex'),memo={...existing?.memo,parentId:input.parentId===undefined?existing?.memo?.parentId||null:input.parentId,content,createdBy:existing?.uid||uid,by:uid,updatedAt:now};
        if(existing&&activeTarget(project,existing.id)){
          const previous=project.openingMeeting,meeting={...previous,memos:{...previous.memos,[memoId]:{...previous.memos[memoId],...memo}},revision:previous.revision+1,updatedAt:now};update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting,memoId};
        }
        update={mapMemos:{...project.mapMemos,[memoId]:memo}};
        Object.assign(update,{mapRevision:next,updatedAt:now});meetingSize(project,update);tx.update(ref,update);return {map:mapState({...project,...update}),memoId};
      }
      Object.assign(update,{mapRevision:next,updatedAt:now});meetingSize(project,update);tx.update(ref,update);return {map:mapState({...project,...update})};
    });
  }
  if(['meetings.start','meetings.prepare','meetings.review','meetings.finish','meetings.memo'].includes(action)){
    const starting=action==='meetings.start',preparing=action==='meetings.prepare',reviewing=action==='meetings.review',memoAction=action==='meetings.memo';
    object(input,['projectId','expectedRevision','roundId',...(starting?['answerRevisions','scopeRevision','accessRevision']:['meetingId']),...(reviewing?['nodeId','status','reason','note','text','remove','misplaced','links']:memoAction?['parentId','memoId','content']:[])]);
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','회의 버전을 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      roundInput(project,input);const previous=project.openingMeeting,now=Date.now();
      if(!reviewing&&project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 회의를 시작하거나 마칠 수 있습니다.');
      if((previous?.revision||0)!==input.expectedRevision)error('failed-precondition','회의 내용이 바뀌었습니다. 새로고침 후 다시 확인해 주세요.');
      if(starting){
        if(previous?.phase==='active'||openingPhase(project)!=='active')error('failed-precondition','준비 상태와 진행 중인 회의를 확인해 주세요.');
        const ready=readyAnswers(project);
        object(input.answerRevisions,[...project.memberIds,...meetingAnswers(project).filter(a=>a.shared||project.memberIds.includes(a.uid)).map(answerKey)]);
        if(!Number.isSafeInteger(input.scopeRevision)||!Number.isSafeInteger(input.accessRevision)||input.scopeRevision!==(project.openingRequirements?.revision||0)||input.accessRevision!==(project.accessRevision||0)||Object.keys(input.answerRevisions).length!==ready.length||ready.some(a=>input.answerRevisions[answerKey(a)]!==a.revision))error('failed-precondition','준비 내용이나 참여자가 바뀌었습니다. 새로고침 후 회의를 시작해 주세요.');
        if(!ready.length)error('failed-precondition','한 명 이상 준비를 마친 뒤 회의를 시작해 주세요.');
        if(projectAgendas(project).some(agenda=>!ready.some(a=>a.agenda?.id===agenda.id)))error('failed-precondition','각 안건마다 한 개 이상의 준비를 마친 뒤 회의를 시작해 주세요.');
        const resumed=previous?.phase==='preparing'?previous:null,id=resumed?.id||randomBytes(12).toString('hex');
        const unchanged=new Set(),same=(a,b)=>a.content===b.content&&JSON.stringify({...a.preparation,stage:'ready'})===JSON.stringify({...b.preparation,stage:'ready'});
        const candidates=ready.map(a=>{const old=resumed?.candidates.find(c=>answerKey(c)===answerKey(a));if(old&&same(old,a))unchanged.add(old.id);return {id:old?.id||hash(`${id}:${answerKey(a)}`).slice(0,24),...a,...(project.openingRoundId?{roundId:project.openingRoundId,agenda:a.agenda||project.openingAgenda}:{})};});
        const changed=resumed?.candidates.filter(c=>!unchanged.has(c.id))||[],keep=id=>!resumed?.candidates.some(c=>belongsTo(c,id)&&!unchanged.has(c.id)),retain=entries=>Object.fromEntries(Object.entries(entries||{}).filter(([id])=>keep(id)));
        const meeting={...resumed,schema:'opening-meeting-v1',cardDecisions:true,topology:'supporting-importance-v1',id,revision:(resumed?.revision||0)+1,phase:'active',startedAt:resumed?.startedAt||now,startedBy:resumed?.startedBy||uid,question:currentQuestion(project),requirements:{revision:project.openingRequirements?.revision||0,items:projectScope(project)},candidates,contextMemos:Object.fromEntries(candidates.filter(c=>c.agenda?.targetId?.startsWith('memo:')).map(c=>[c.agenda.targetId,{parentId:null,content:c.agenda.source,createdBy:uid}])),memos:Object.fromEntries(Object.entries(resumed?.memos||{}).map(([id,memo])=>[id,memo.parentId&&!keep(memo.parentId)?{...memo,parentId:null,previousParentId:memo.parentId}:memo])),decisions:retain(resumed?.decisions),edits:retain(resumed?.edits),removals:retain(resumed?.removals),links:Object.fromEntries(Object.entries(resumed?.links||{}).filter(([id])=>unchanged.has(id))),notes:Object.fromEntries(Object.entries(resumed?.notes||{}).map(([id,notes])=>[id,retain(notes)])),...(changed.length?{superseded:[...(resumed.superseded||[]),{at:now,candidates:changed,decisions:resumed.decisions,edits:resumed.edits||{},removals:resumed.removals||{},notes:resumed.notes||{},memos:resumed.memos||{},links:resumed.links||{}}]}:{})};
        const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
      }
      if(!previous||previous.id!==input.meetingId||previous.phase!=='active')error('failed-precondition','진행 중인 회의를 확인해 주세요.');
      const meeting={...previous,revision:previous.revision+1};
      if(preparing){
        meeting.phase='preparing';
        const nextPlan=queuedPlan(project);
        const update={openingMeeting:meeting,agendaPlan:nextPlan,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting,plan:nextPlan};
      }
      if(memoAction){
        if(project.ownerId!==uid)error('permission-denied','진행자만 메모를 작성할 수 있습니다.');
        if(typeof input.content!=='string'||input.content.length>2000)error('invalid-argument','메모는 2,000자 이내로 적어 주세요.');
        let id=input.memoId,memo=id&&Object.hasOwn(previous.memos||{},id)?previous.memos[id]:null;
        if(id!==undefined&&(typeof id!=='string'||!/^memo:[a-f\d]{24}$/.test(id)||!memo))error('invalid-argument','메모를 확인해 주세요.');
        if(previous.removals?.[id])error('failed-precondition','이미 지운 메모예요.');
        if(!memo){
          const graph=preparationGraph({schema:'purpose-v1',mappings:previous.candidates,answers:[],requirements:previous.requirements},'problem-solving');
          const parent=graph.nodes.find(n=>n.id===input.parentId),parentMemo=Object.hasOwn(previous.memos||{},input.parentId)?previous.memos[input.parentId]:null,candidate=parent&&previous.candidates.find(c=>parent.id===`purpose:${c.id}`||parent.id.startsWith(`purpose:${c.id}:`)||parent.id.startsWith(`gap:purpose:${c.id}:`));
          if(!candidate&&!parentMemo)error('invalid-argument','메모를 연결할 노드를 확인해 주세요.');
          if(Object.keys(previous.memos||{}).length>=100)error('resource-exhausted','회의 메모는 최대 100개까지 만들 수 있습니다.');
          id='memo:'+randomBytes(12).toString('hex');memo={parentId:input.parentId,candidateId:candidate?.id||parentMemo.candidateId,createdBy:uid};
        }else if(input.parentId!==undefined){
          const graph=preparationGraph({schema:'purpose-v1',mappings:previous.candidates,answers:[],requirements:previous.requirements,edits:previous.edits,memos:previous.memos,removals:previous.removals},'problem-solving');
          if(input.parentId!==null&&!memoParents(graph,id).some(n=>n.id===input.parentId))error('invalid-argument','순환하지 않는 연결할 노드를 선택해 주세요.');
          const candidate=previous.candidates.find(c=>belongsTo(c,input.parentId||''));
          memo={...memo,parentId:input.parentId,candidateId:candidate?.id||previous.memos?.[input.parentId]?.candidateId||memo.candidateId};
        }
        meeting.memos={...previous.memos,[id]:{...memo,content:input.content,by:uid,updatedAt:now}};const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting,memoId:id};
      }
      if(reviewing){
        // Targets are judged nodes; empty slots can be filled (and judged once filled); past removals remain readable.
        const graph=preparationGraph({schema:'purpose-v1',mappings:previous.candidates,answers:[],requirements:previous.requirements},'problem-solving');
        const target=typeof input.nodeId==='string'&&previous.candidates.some(c=>meetingTargets(c).includes(input.nodeId)),slot=!target&&graph.nodes.some(n=>n.id===input.nodeId&&n.temporary&&previous.candidates.some(c=>belongsTo(c,n.id)));
        const memo=typeof input.nodeId==='string'&&Object.hasOwn(previous.memos||{},input.nodeId),filled=slot&&!!previous.edits?.[input.nodeId];
        if(!target&&!slot&&!memo)error('invalid-argument','회의에서 검토할 노드를 선택해 주세요.');
        if(previous.removals?.[input.nodeId])error('failed-precondition','이미 지운 노드예요.');
        // The facilitator can point an agenda answer at other (or several) existing nodes; the answer itself is unchanged.
        if(input.links!==undefined){
          if(project.ownerId!==uid)error('permission-denied','진행자만 연결 대상을 바꿀 수 있습니다.');
          const candidate=previous.candidates.find(c=>input.nodeId===`purpose:${c.id}`),shared=projectGraph(project),role=candidate?.preparation.spans[0]?.label;
          if(!candidate?.agenda||[input.status,input.text,input.note,input.remove,input.misplaced].some(v=>v!==undefined))error('invalid-argument','안건 답변을 골라 연결 대상을 바꿔 주세요.');
          const allowed=new Set([...linkOptions(shared,role).filter(n=>!belongsTo(candidate,n.id)).map(n=>n.id),...suggestedLinks(shared,candidate.agenda)]);
          if(!Array.isArray(input.links)||!input.links.length||input.links.length>5||new Set(input.links).size!==input.links.length||input.links.some(id=>!allowed.has(id)))error('invalid-argument','이 판단과 이어질 수 있는 노드를 골라 주세요.');
          meeting.links={...previous.links,[candidate.id]:[...input.links]};
          const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
        }
        if(input.misplaced!==undefined){
          if(project.ownerId!==uid)error('permission-denied','진행자만 함께 내린 판단을 기록할 수 있습니다.');
          error('failed-precondition','안 전체의 채택 또는 제외를 정해 주세요.');
        }
        if(input.remove!==undefined){
          if(project.ownerId!==uid)error('permission-denied','진행자만 회의를 관리할 수 있습니다.');
          error('failed-precondition','회의 중에는 노드를 지우지 않습니다. 안 전체의 채택 또는 제외를 정해 주세요.');
        }
        if(memo)error('invalid-argument','메모는 메모 기능으로 수정해 주세요.');
        if(input.text!==undefined){
          if(project.ownerId!==uid)error('permission-denied','진행자만 노드 내용을 수정할 수 있습니다.');
          if(typeof input.text!=='string'||!input.text.trim()||input.text.length>4000)error('invalid-argument','노드 내용은 1~4,000자로 적어 주세요.');
          if(target&&!graph.nodes.some(n=>n.id===input.nodeId&&!n.temporary))error('invalid-argument','수정할 내용이 있는 노드를 선택해 주세요.');
          meeting.edits={...previous.edits,[input.nodeId]:{...previous.edits?.[input.nodeId],content:input.text,by:uid,updatedAt:now,...(slot?{filled:true}:{})}};
        }
        if(slot&&!filled&&input.text===undefined)error('invalid-argument','빈 칸은 먼저 내용을 채워 주세요.');
        if(input.status!==undefined){
          if(project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 함께 내린 판단을 기록할 수 있습니다.');
          if(!['accepted','rejected'].includes(input.status)||typeof input.reason!=='string'||input.reason.length>2000)error('invalid-argument','채택 또는 제외와 판단 이유를 확인해 주세요.');
          const card=previous.cardDecisions&&previous.candidates.find(c=>isSolutionTopology(c.preparation.topology)&&cardTargets(c).some(n=>n.id===input.nodeId));
          if(card){
            const targets=cardTargets(card),selected=targets.find(n=>n.id===input.nodeId),techs=targets.filter(n=>n.role==='technology'),tech=selected.role==='technologyReason'?techs[selected.parent||0]:null;
            if(input.status==='accepted'&&tech&&previous.decisions[tech.id]?.status==='rejected')error('failed-precondition','사용 기술을 먼저 채택해 주세요.');
            meeting.decisions={...previous.decisions,[input.nodeId]:{status:input.status,reason:'',by:uid,updatedAt:now}};
            if(input.status==='rejected'&&selected.role==='technology')for(const child of targets.filter(n=>n.role==='technologyReason'&&(n.parent||0)===techs.indexOf(selected)))meeting.decisions[child.id]={status:'rejected',reason:'',by:uid,updatedAt:now};
          }else{
            const whole=previous.candidates.find(c=>input.nodeId===`purpose:${c.id}`);if(!whole)error('invalid-argument','안 전체에 대한 판단을 선택해 주세요.');
            const group=isSolutionTopology(whole.preparation.topology)?previous.candidates.filter(c=>isSolutionTopology(c.preparation.topology)&&c.agenda?.targetId===whole.agenda?.targetId):[whole];meeting.decisions={...previous.decisions};
            for(const candidate of group)for(const id of meetingTargets(candidate))meeting.decisions[id]={status:input.status,reason:input.reason,by:uid,updatedAt:now};
          }
        }else if(input.reason!==undefined)error('invalid-argument','판단과 함께 이유를 보내 주세요.');
        if(input.note!==undefined){
          if(typeof input.note!=='string'||input.note.length>2000)error('invalid-argument','의견은 2,000자 이내로 적어 주세요.');
          meeting.notes={...previous.notes,[uid]:{...previous.notes?.[uid],[input.nodeId]:{text:input.note,updatedAt:now}}};
        }
        if(input.status===undefined&&input.note===undefined&&input.text===undefined)error('invalid-argument','판단이나 의견을 남겨 주세요.');
        const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting};
      }
      const decisions={...meeting.decisions};
      for(const candidate of meeting.candidates){if(meeting.cardDecisions&&isSolutionTopology(candidate.preparation.topology)){if(cardTargets(candidate).some(n=>!['accepted','rejected'].includes(decisions[n.id]?.status)))error('failed-precondition','각 카드의 채택 또는 제외를 먼저 정해 주세요.');continue;}const root=`purpose:${candidate.id}`,decision=decisions[root];if(!['accepted','rejected'].includes(decision?.status))error('failed-precondition','각 안의 채택 또는 제외를 먼저 정해 주세요.');for(const id of meetingTargets(candidate))decisions[id]={...decision};}
      Object.assign(meeting,{phase:'completed',decisions,completedAt:now,completedBy:uid});
      // The record keeps the map as it stood around this meeting's inputs: map nodes and links that reach them (through other
      // map nodes and links), the earlier proposals those join, and the map edits and removals on all of these. Later map
      // changes then no longer alter how this record reads, and the rest of the map is not copied into it.
      const owns=(mid,id)=>id===`purpose:${mid}`||id.startsWith(`purpose:${mid}:`)||id.startsWith(`gap:purpose:${mid}:`),reach=new Set();
      for(const c of meeting.candidates){for(const span of c.preparation.spans)if(span.referenceId)reach.add(span.referenceId);reach.add(`purpose:${c.id}`);if(c.agenda?.targetId)reach.add(c.agenda.targetId);}
      const touches=id=>reach.has(id)||meeting.candidates.some(c=>owns(c.id,id));let size;
      do{size=reach.size;
        for(const l of Object.values(project.mapLinks||{}))if(touches(l.from)||touches(l.to)){reach.add(l.from);reach.add(l.to);}
        for(const [id,n] of Object.entries(project.mapNodes||{}))if(touches(id)||[...(n.from||[]),...(n.to||[])].some(touches))for(const x of [id,...(n.from||[]),...(n.to||[])])reach.add(x);
      }while(size!==reach.size);
      const context=Object.keys(project.openingSharedMappings||{}).filter(mid=>[...reach].some(id=>owns(mid,id))),kept=id=>touches(id)||context.some(mid=>owns(mid,id));
      const pick=entries=>Object.fromEntries(Object.entries(entries||{}).filter(([id])=>kept(id)));
      meeting.map={nodes:pick(project.mapNodes),edits:pick(project.mapEdits),removals:pick(project.mapRemovals),links:Object.fromEntries(Object.entries(project.mapLinks||{}).filter(([,l])=>kept(l.from)&&kept(l.to))),context};
      const mappings={...project.openingSharedMappings};
      for(const mapping of meetingMappings(meeting))mappings[mapping.id]=mapping;
      const published={...project,openingSharedMappings:mappings},sources=resourceCatalog(published),resources={...project.resources};for(const source of sources)if(!resources[source.id])resources[source.id]={material:source.material,revision:source.revision||0};
      meeting.map.resourceUses=Object.fromEntries(Object.entries(project.resourceUses||{}).filter(([,use])=>kept(use.nodeId)));
      const usedSources=new Set(sources.filter(s=>s.uses.some(use=>kept(use.nodeId))).map(s=>s.id));meeting.map.resources=Object.fromEntries(Object.entries(resources).filter(([id])=>usedSources.has(id)));
      const sharedRevision=(project.openingSharedRevision||0)+1,update={openingSharedRevision:sharedRevision,questionSuggestions:null,resources,openingMeeting:meeting,openingMeetings:{...project.openingMeetings,[meeting.id]:meeting},openingSharedMappings:mappings,updatedAt:now};
      meetingSize(project,update);tx.update(ref,update);return {meeting,sharedRevision,resources:resourceCatalog({...published,resources}),sharedMappings:Object.values(mappings)};
    });
  }
  // The owner can take an agenda out of the round being prepared; its card returns to the deck as 보류 and answers are kept.
  if(action==='agendas.drop'){
    object(input,['projectId','roundId','agendaId']);
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);roundInput(project,input);
      if(project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 안건을 뺄 수 있습니다.');
      const agendas=projectAgendas(project),rest=agendas.filter(a=>a.id!==input.agendaId);
      if(project.openingMeeting?.phase==='active'||openingPhase(project)!=='active')error('failed-precondition','준비 중인 안건만 뺄 수 있습니다.');
      if(rest.length===agendas.length)error('invalid-argument','뺄 안건을 확인해 주세요.');
      if(!rest.length)error('failed-precondition','마지막 안건은 뺄 수 없어요.');
      const now=Date.now(),plan=project.agendaPlan||{revision:0,choices:{}},nextPlan={...plan,revision:plan.revision+1,choices:{...plan.choices,[input.agendaId]:'deferred'}};
      const update={openingAgendas:rest,openingAgenda:rest[0],openingRequirements:{...project.openingRequirements,items:Object.assign({},...rest.map(agendaModes)),revision:(project.openingRequirements?.revision||0)+1},agendaPlan:nextPlan,updatedAt:now};
      meetingSize(project,update);tx.update(ref,update);
      return {agenda:rest[0],agendas:rest,requirements:update.openingRequirements,plan:nextPlan};
    });
  }
  if(['problems.start','problems.choose','problems.finish'].includes(action)){
    object(input,['projectId','expectedRevision','mapRevision',...(action==='problems.start'?[]:['meetingId','winnerId'])]);if(!Number.isSafeInteger(input.expectedRevision))error('invalid-argument','회의 버전을 확인해 주세요.');const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{const project=(await tx.get(ref)).data();joined(project,uid);if(project.ownerId!==uid)error('permission-denied','소유자만 문제 선택을 기록할 수 있어요.');const previous=project.openingMeeting,now=Date.now();if((previous?.revision||0)!==input.expectedRevision)error('failed-precondition','회의가 바뀌었어요. 다시 확인해 주세요.');
      if(action==='problems.start'){
        if(previous&&['active','preparing'].includes(previous.phase)&&previous.schema!=='problem-selection-v1'||input.mapRevision!==(project.mapRevision||0))error('failed-precondition','진행 중인 논의나 맵을 확인해 주세요.');const graph=projectGraph(project),ids=graph.nodes.filter(n=>n.role==='problem'&&!n.temporary).map(n=>n.id);if(ids.length<2)error('failed-precondition','비교할 문제가 두 개 이상 있어야 해요.');
        const meeting={schema:'problem-selection-v1',id:randomBytes(12).toString('hex'),revision:1,phase:'active',startedAt:now,startedBy:uid,question:'어떤 문제에 집중할까요?',problemIds:ids,selectionGraph:graph,mapRevision:project.mapRevision||0,sharedRevision:project.openingSharedRevision||0,candidates:[],decisions:{},winnerId:null};const update={openingMeeting:meeting,updatedAt:now};meetingSize(project,update);tx.update(ref,update);return {meeting,phase:'active'};
      }
      if(previous?.schema!=='problem-selection-v1'||previous.phase!=='active'||previous.id!==input.meetingId||!previous.problemIds.includes(input.winnerId))error('failed-precondition','선택할 문제와 회의를 확인해 주세요.');if((project.mapRevision||0)!==previous.mapRevision||(project.openingSharedRevision||0)!==previous.sharedRevision)error('failed-precondition','맵이 바뀌었어요. 바뀐 내용을 확인한 뒤 문제 선택을 다시 시작해 주세요.');
      let meeting={...previous,winnerId:input.winnerId,revision:previous.revision+1},update={openingMeeting:meeting,updatedAt:now};
      if(action==='problems.finish'){
        const excluded=previous.problemIds.filter(id=>id!==input.winnerId),keep=problemBranch(previous.selectionGraph,input.winnerId),hidden=new Set(excluded.flatMap(id=>[...problemBranch(previous.selectionGraph,id)].filter(id=>!keep.has(id))));
        meeting={...meeting,phase:'completed',completedAt:now,completedBy:uid,selectionGraph:{...previous.selectionGraph,nodes:previous.selectionGraph.nodes.map(n=>({...n,decision:{status:hidden.has(n.id)?'rejected':'accepted'}}))}};
        update={...update,openingMeeting:meeting,openingMeetings:{...project.openingMeetings,[meeting.id]:meeting},problemSelection:{winnerId:input.winnerId,excluded:[...new Set([...(project.problemSelection?.excluded||[]),...excluded])].filter(id=>id!==input.winnerId)},mapRevision:(project.mapRevision||0)+1,openingSharedRevision:(project.openingSharedRevision||0)+1};
      }
      meetingSize(project,update);tx.update(ref,update);return {meeting,phase:meeting.phase==='completed'?'planning':'active',...(action==='problems.finish'?{map:mapState({...project,...update}),sharedRevision:update.openingSharedRevision}:{})};
    });
  }
  if(action==='agendas.scope'){
    object(input,['projectId','cardId','expectedRevision','modes']);if(typeof input.cardId!=='string'||input.cardId.length>300||!Number.isSafeInteger(input.expectedRevision))error('invalid-argument','준비 범위를 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{const project=(await tx.get(ref)).data();joined(project,uid);if(project.ownerId!==uid)error('permission-denied','소유자만 준비 범위를 정할 수 있어요.');
      const plan=project.agendaPlan||{revision:0,choices:{}};if(plan.revision!==input.expectedRevision||project.openingMeeting?.phase==='active')error('failed-precondition','논의가 바뀌었어요. 다시 확인해 주세요.');
      const card=preparationCards({schema:'purpose-v1',answers:[],agendas:projectAgendas(project),meeting:project.openingMeeting,sharedMappings:Object.values(project.openingSharedMappings||{}),map:mapState(project)},project.projectType).find(c=>c.id===input.cardId)||projectAgendas(project).find(c=>c.id===input.cardId);
      if(!card||agendaRoles(card).length<2)error('invalid-argument','준비 범위가 있는 논의를 골라 주세요.');const roles=agendaRoles(card);object(input.modes,roles);
      if(roles.some(r=>!['required','optional'].includes(input.modes[r]))||input.modes[roles[0]]!=='required')error('invalid-argument','첫 질문은 필수이며 각 질문의 필수 또는 권장을 골라 주세요.');
      const nextPlan={...plan,revision:plan.revision+1,scopes:{...plan.scopes,[card.id]:input.modes}},agendas=projectAgendas(project).map(a=>a.id===card.id?{...a,modes:input.modes}:a),update={agendaPlan:nextPlan,updatedAt:Date.now()};
      if(agendas.some(a=>a.id===card.id)){update.openingAgendas=agendas;update.openingAgenda=agendas[0];update.openingRequirements={...project.openingRequirements,items:Object.assign({},...agendas.map(agendaModes)),revision:(project.openingRequirements?.revision||0)+1};}
      meetingSize(project,update);tx.update(ref,update);return {plan:nextPlan,...(update.openingRequirements?{agendas,agenda:agendas[0],requirements:update.openingRequirements}:{})};});
  }
  if(action==='agendas.choose'||action==='agendas.start'){
    const choosing=action==='agendas.choose';
    object(input,['projectId','meetingId','expectedRevision','mapRevision','cardId',...(choosing?['choice']:['cardIds'])]);
    const ids=choosing?[input.cardId]:input.cardIds||[input.cardId];
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||!Array.isArray(ids)||!ids.length||ids.length>20||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length||input.cardId!==undefined&&input.cardIds!==undefined)error('invalid-argument','안건 목록을 확인해 주세요.');
    if(choosing&&!['queued','deferred'].includes(input.choice))error('invalid-argument','안건의 준비 또는 보류를 선택해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);if(project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 다음 안건을 정할 수 있습니다.');
      const meeting=project.openingMeeting,plan=project.agendaPlan||{revision:0,choices:{}};
      if(input.mapRevision!==undefined&&(!Number.isSafeInteger(input.mapRevision)||input.mapRevision!==(project.mapRevision||0)))error('failed-precondition','맵이 바뀌었습니다. 안건을 다시 선택해 주세요.');
      if((meeting?.id||null)!==(input.meetingId||null)||!choosing&&meeting?.phase==='active'||plan.revision!==input.expectedRevision)error('failed-precondition','회의나 안건 목록이 바뀌었습니다. 새로고침해 주세요.');
      const available=preparationCards({schema:'purpose-v1',questionSuggestions:project.questionSuggestions,board:project.board,plan,agendas:projectAgendas(project),sharedMappings:Object.values(project.openingSharedMappings||{}),answers:[],map:mapState(project),meeting:project.openingMeeting},project.projectType),cards=ids.map(id=>available.find(card=>card.id===id));
      if(cards.some(card=>!card||card.action==='outline'))error('failed-precondition','연결된 판단이 바뀌었습니다. 안건을 다시 선택해 주세요.');
      const choices={...plan.choices,...Object.fromEntries(ids.map(id=>[id,choosing?input.choice:'started']))},nextPlan={...plan,revision:plan.revision+1,choices};
      if(choosing){if(Object.values(choices).filter(c=>c==='queued').length>20)error('resource-exhausted','준비할 안건은 한 번에 20개까지 담을 수 있습니다.');const update={agendaPlan:nextPlan,updatedAt:Date.now()};meetingSize(project,update);tx.update(ref,update);return {plan:nextPlan};}
      if(ids.some(id=>plan.choices[id]!=='queued'))error('failed-precondition','먼저 준비 목록에 추가해 주세요.');
      if(meeting?.phase==='preparing'){
        for(const agenda of projectAgendas(project))if(!ids.includes(agenda.id))nextPlan.choices[agenda.id]='deferred';
        const agendas=cards.map(card=>({...card,fromMeetingId:card.fromMeetingId||null})),requirements={...project.openingRequirements,items:Object.assign({},...agendas.map(agendaModes)),revision:(project.openingRequirements?.revision||0)+1};
        const update={openingAgenda:agendas[0],openingAgendas:agendas,openingRequirements:requirements,agendaPlan:nextPlan,updatedAt:Date.now()};meetingSize(project,update);tx.update(ref,update);return {roundId:project.openingRoundId||null,agenda:agendas[0],agendas,requirements,plan:nextPlan};
      }
      const now=Date.now(),roundId=randomBytes(12).toString('hex'),agendas=cards.map(card=>({...card,fromMeetingId:meeting?.id||null})),agenda=agendas[0];
      // Preserve private drafts and agenda bindings before starting the whole selected batch.
      const archive={collaborations:project.openingCollaborations||{},answers:project.openingAnswers||{},proposals:project.openingProposals||{},mappings:project.openingMappings||{},requirements:project.openingRequirements||null,agenda:project.openingAgenda||null,agendas:projectAgendas(project),meetingId:meeting?.id||null};
      const update={openingRounds:{...project.openingRounds,[project.openingRoundId||'initial']:archive},openingRoundId:roundId,openingAgenda:agenda,openingAgendas:agendas,openingCollaborations:{},openingAnswers:{},openingProposals:{},openingMappings:{},openingMeeting:null,openingRequirements:{items:Object.assign({},...agendas.map(agendaModes)),revision:(project.openingRequirements?.revision||0)+1,startedAt:now},agendaPlan:nextPlan,updatedAt:now};
      meetingSize(project,update);tx.update(ref,update);
      return {roundId,agenda,agendas,requirements:update.openingRequirements,plan:nextPlan};
    });
  }
  if(action==='projects.requirements'||action==='projects.start'){
    object(input,['projectId','items','expectedRevision','roundId']);
    const form=!!input.items?.problem,topology=form&&!Object.hasOwn(input.items,'importance')?FORM_TOPOLOGY:undefined,definition=form?formItems(topology):PREPARATION_ITEMS;
    object(input.items,definition.map(item=>item.id));
    if(definition.some(item=>(item.id!=='evidence'||input.items.evidence!==undefined)&&!PREPARATION_MODES.some(mode=>mode.id===input.items[item.id])))error('invalid-argument','각 준비 항목의 필수/권장/요청하지 않음을 지정해 주세요.');
    if(definition.some(item=>item.locked&&input.items[item.id]!=='required'))error('invalid-argument','해결/달성하려는 것은 항상 필수입니다.');
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','준비 범위 버전을 확인해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      roundInput(project,input);if(project.openingAgenda||openingPhase(project)==='planning')error('failed-precondition','다음 안건을 선택해 주세요.');
      if(project.ownerId!==uid)error('permission-denied','프로젝트 소유자만 준비 범위를 변경할 수 있습니다.');
      if(!projectKind(project.projectType))error('failed-precondition','이 프로젝트에는 SW 종류가 지정되지 않았습니다.');
      if((project.openingRequirements?.revision||0)!==input.expectedRevision)error('failed-precondition','다른 화면에서 준비 범위가 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
      if(action==='projects.start'&&openingPhase(project)==='active')error('failed-precondition','이미 시작한 세션입니다. 새로고침해 주세요.');
      const requirements={...(topology?{topology}:{}),items:(form?formPreparationItems({items:input.items},topology):preparationItems({items:input.items})),revision:input.expectedRevision+1,...(project.openingRequirements?.startedAt?{startedAt:project.openingRequirements.startedAt}:action==='projects.start'?{startedAt:Date.now()}:{})};
      tx.update(ref,{openingRequirements:requirements,updatedAt:Date.now()});
      return {requirements,phase:action==='projects.start'?'active':openingPhase(project),question:openingQuestion(requirements.items)};
    });
  }
  if(action==='elaborations.save'){
    object(input,['projectId','roundId','agendaId','answer','preparation','expectedRevision']);
    if(typeof input.agendaId!=='string'||!input.agendaId||input.agendaId.length>300||typeof input.answer!=='string'||input.answer.length>4000||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','공동 준비 내용을 확인해 주세요.');
    const preparation=preparationInput(input.preparation,input.answer),ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);roundInput(project,input);
      const agenda=answerAgenda(project,input);if(project.openingMeeting?.phase==='active')error('failed-precondition','회의가 시작되어 공동 준비를 수정할 수 없어요.');if(openingPhase(project)!=='active'||!isSolutionTopology(agenda?.topology)||preparation.schema!==AGENDA_SCHEMA||preparation.topology!==agenda.topology||preparation.spans.some(span=>span.label!=='evidence'&&!agendaRoles(agenda).includes(span.label)))error('failed-precondition','현재 구체화 안건을 확인해 주세요.');
      const key=hash(agenda.id).slice(0,24),previous=project.openingCollaborations?.[key];
      if((previous?.revision||0)!==input.expectedRevision)error('failed-precondition','팀원이 공동 준비를 바꿨어요. 최신 내용을 확인해 주세요.');
      const graph=projectGraph(project),catalog=resourceCatalog(project);if(!graph.nodes.some(n=>n.id===agenda.targetId&&!n.temporary&&nodeRole(n)==='solution'))error('failed-precondition','구체화할 해결법이 바뀌었어요. 안건을 다시 확인해 주세요.');
      for(const page of preparation.materials||[]){
        const source=page.sourceId&&catalog.find(s=>s.id===page.sourceId);
        if(page.id&&!page.sourceId&&catalog.some(s=>s.id===page.id)&&!previous?.preparation.materials?.some(m=>m.id===page.id))error('invalid-argument','자료실에서 기존 출처를 골라 주세요.');
        if(page.sourceId&&(!source||!isDeepStrictEqual(source.material.blocks,page.blocks)||String(source.material.text||'').trim()!==String(page.text||'').trim()))error('failed-precondition','자료가 바뀌었어요. 다시 골라 주세요.');
        for(const block of page.blocks)if(block.file&&!block.file.path.startsWith(`projects/${input.projectId}/files/${uid}/`)&&!source?.material.blocks.some(b=>isDeepStrictEqual(b.file,block.file))&&!previous?.preparation.materials?.some(m=>m.blocks.some(b=>b.file?.path===block.file.path&&b.file.size===block.file.size&&b.file.type===block.file.type)))error('permission-denied','프로젝트 자료에서 파일을 골라 주세요.');
      }
      for(const span of preparation.spans)if(span.referenceId){const n=graph.nodes.find(n=>n.id===span.referenceId&&!n.temporary&&nodeRole(n)===span.label);if(!n||n.content!==input.answer.slice(span.start,span.end))error('failed-precondition','공유할 노드가 바뀌었어요. 다시 골라 주세요.');}
      if(preparation.links){const allowed=new Set([...linkOptions(graph,preparation.spans[0]?.label).map(n=>n.id),...suggestedLinks(graph,agenda)]);if(preparation.links.some(id=>!allowed.has(id)))error('invalid-argument','연결할 판단을 확인해 주세요.');}
      if(preparation.stage==='ready'&&missingPreparation(preparation,input.answer,answerRequirements(project,input)).length)error('invalid-argument','필수 항목을 입력해 주세요.');
      preparation.stage=input.answer.trim()&&!missingPreparation(preparation,input.answer,answerRequirements(project,input)).length?'ready':'write';
      const answer={proposalId:previous?.proposalId||randomUUID(),agendaId:agenda.id,roundId:project.openingRoundId,content:input.answer,preparation,revision:input.expectedRevision+1,updatedAt:Date.now()};
      const update={openingCollaborations:{...project.openingCollaborations,[key]:answer},updatedAt:answer.updatedAt};
      meetingSize(project,update);tx.update(ref,update);return {answer:{...answer,uid:'team',shared:true,agenda}};
    });
  }
  if(action==='projects.answer'||action==='projects.connect'){
    object(input,['projectId','answer','expectedRevision','preparation','proposalId','roundId','agendaId']);
    if(input.agendaId!==undefined&&(typeof input.agendaId!=='string'||!input.agendaId||input.agendaId.length>300))error('invalid-argument','준비할 안건을 확인해 주세요.');
    if(input.proposalId!==undefined&&(typeof input.proposalId!=='string'||!/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(input.proposalId)))error('invalid-argument','준비할 안을 확인해 주세요.');
    if(input.proposalId&&action==='projects.connect')error('invalid-argument','추가한 안은 회의에서 함께 검토해 주세요.');
    const ref=db.doc(`tmgo_projects/${projectId(input.projectId)}`);
    if(typeof input.answer!=='string'||input.answer.length>4000||!input.answer.trim()&&input.preparation?.stage!=='paused')error('invalid-argument','첫 답변을 1~4,000자로 입력해 주세요.');
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)error('invalid-argument','답변 버전을 확인해 주세요.');
    const preparation=input.preparation===undefined?undefined:preparationInput(input.preparation,input.answer);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid);
      roundInput(project,input);
      if(openingPhase(project)!=='active')error('failed-precondition','준비 범위를 정하고 세션을 시작해 주세요.');
      const agenda=answerAgenda(project,input);
      if(projectAgendas(project).length?(!agenda||preparation?.schema!==AGENDA_SCHEMA||preparation.spans.some(span=>span.label!=='evidence'&&!agendaRoles(agenda).includes(span.label))):input.agendaId!==undefined||preparation?.schema===AGENDA_SCHEMA)error('invalid-argument','현재 안건에 맞는 준비 내용을 보내 주세요.');
      if(!agenda&&preparation?.topology&&!isProblemTopology(preparation.topology))error('invalid-argument','문제정의 준비 구조를 확인해 주세요.');
      if(agenda?.topology&&preparation?.topology!==agenda.topology)error('invalid-argument','안건의 준비 구조가 바뀌었어요. 다시 열어 주세요.');
      const previous=input.proposalId?project.openingProposals?.[input.proposalId]:project.openingAnswers?.[uid];
      for(const page of preparation?.materials||[]){if(page.id&&!page.sourceId&&resourceCatalog(project).some(s=>s.id===page.id)&&!previous?.preparation?.materials?.some(m=>m.id===page.id))error('invalid-argument','자료에서 기존 출처를 골라 주세요.');const source=page.sourceId&&resourceCatalog(project).find(s=>s.id===page.sourceId);if(page.sourceId&&(!source||!isDeepStrictEqual(source.material.blocks,page.blocks)||String(source.material.text||'').trim()!==String(page.text||'').trim()))error('failed-precondition','자료가 바뀌었어요. 다시 골라 주세요.');if(page.blocks.some(m=>m.file&&!m.file.path.startsWith(`projects/${input.projectId}/files/${uid}/`)&&!source?.material.blocks.some(b=>b.file?.path===m.file.path&&b.file.size===m.file.size&&b.file.type===m.file.type)))error('permission-denied','프로젝트 자료에서 파일을 골라 주세요.');}
      for(const span of preparation?.spans||[])if(span.referenceId){const source=projectGraph(project).nodes.find(n=>n.id===span.referenceId&&!n.temporary&&nodeRole(n)===span.label);if(!source||source.content!==input.answer.slice(span.start,span.end))error('failed-precondition','공유할 노드가 바뀌었어요. 다시 골라 주세요.');}
      if(preparation?.links){const graph=projectGraph(project),role=preparation.spans[0]?.label,allowed=new Set([...linkOptions(graph,role).map(n=>n.id),...suggestedLinks(graph,agenda)]);if(preparation.links.some(id=>!allowed.has(id)))error('invalid-argument','이 판단과 이어질 수 있는 노드를 골라 주세요.');}
      if(preparation&&!isPreparationSchema(preparation.schema)&&project.projectType!=='problem-solving')error('invalid-argument','문제 해결 프로젝트에서만 원문을 정리할 수 있습니다.');
      if(preparation&&(preparation.stage==='ready'||action==='projects.connect')){const missing=missingPreparation(preparation,input.answer,answerRequirements(project,input));if(missing.length)error('invalid-argument','필수 항목을 입력해 주세요: '+missing.map(item=>item.label).join(' / '));}
      if(action==='projects.connect'&&(!preparation||preparation.stage!=='review'||!input.answer.trim()))error('invalid-argument','맵에 연결할 원문과 정리를 확인해 주세요.');
      if(!projectKind(project.projectType))error('failed-precondition','이 프로젝트에는 SW 종류가 지정되지 않았습니다.');

      if(previous&&answerAgenda(project,previous)?.id!==agenda?.id)error('invalid-argument','저장된 안건을 다른 안건으로 바꿀 수 없습니다.');
      if(previous?.uid&&previous.uid!==uid)error('permission-denied','본인이 준비한 안만 수정할 수 있습니다.');
      if(input.proposalId&&!previous&&Object.values(project.openingProposals||{}).filter(a=>a.uid===uid).length>=19)error('resource-exhausted','한 사람당 최대 20개의 안을 준비할 수 있습니다.');
      const mapId=hash(`${uid}:${input.expectedRevision}`).slice(0,24),existing=project.openingMappings?.[mapId];
      if(action==='projects.connect'&&existing){if(existing.content!==input.answer||JSON.stringify(existing.preparation)!==JSON.stringify(preparation))error('already-exists','이미 연결한 내용이 변경되었습니다. 다시 확인해 주세요.');return {answer:previous,mapping:existing};}
      if((previous?.revision||0)!==input.expectedRevision)error('failed-precondition','다른 화면에서 답변이 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.');
      const last=action==='projects.connect'?Object.values(project.openingMappings||{}).find(m=>m.uid===uid&&m.revision===previous?.revision):null;
      if(last&&last.content===input.answer&&JSON.stringify(last.preparation)===JSON.stringify(preparation))return {answer:previous,mapping:last};
      const now=Date.now(),answer={...(agenda?{agendaId:agenda.id}:{}),content:input.answer,revision:(previous?.revision||0)+1,updatedAt:now,...(preparation?{preparation}: {})};
      const mapping=action==='projects.connect'?{id:mapId,uid,content:input.answer,preparation,revision:answer.revision,updatedAt:now}:null;
      const maps=mapping?{...project.openingMappings,[mapId]:mapping}:null;
      // shortcut: 초안 맵은 프로젝트 문서에 누적한다. 256KB를 넘기기 전에 별도 컬렉션으로 이전해야 한다.
      if(maps&&Buffer.byteLength(JSON.stringify(maps),'utf8')>262144)error('resource-exhausted','이 프로젝트의 연결 기록이 가득 찼습니다.');
      const update={...(input.proposalId?{openingProposals:{...project.openingProposals,[input.proposalId]:{uid,...answer}}}:{openingAnswers:{...project.openingAnswers,[uid]:answer}}),...(maps?{openingMappings:maps}:{}),updatedAt:now};
      if(project.openingMeeting?.phase==='active'){update.openingMeeting={...project.openingMeeting,phase:'preparing',revision:project.openingMeeting.revision+1};update.agendaPlan=queuedPlan(project);}
      meetingSize(project,update);tx.update(ref,update);
      return {answer,...(mapping?{mapping}:{}),...(update.openingMeeting?{meeting:update.openingMeeting,plan:update.agendaPlan}:{})};
    });
  }
  if(['invites.get','invites.create','invites.revoke'].includes(action)) {
    object(input,['projectId',...(action==='invites.get'?['code']:[])]);
    const id=projectId(input.projectId),ref=db.doc(`tmgo_projects/${id}`);
    const suppliedCode=input.code===undefined?null:inviteCode(input.code);
    return db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();joined(project,uid,true);
      if(action==='invites.revoke'){tx.update(ref,{activeInviteHash:null});return {revoked:true};}
      const inviteRef=project.activeInviteHash?db.doc(`tmgo_invites/${project.activeInviteHash}`):null;
      const invite=inviteRef?(await tx.get(inviteRef)).data():null,status=inviteStatus(invite,project,project.activeInviteHash);
      if(status==='active'){
        if(suppliedCode&&hash(suppliedCode)!==project.activeInviteHash)error('invalid-argument','이 프로젝트의 기존 초대 코드를 입력해 주세요.');
        // Old records contain only a hash; an owner can preserve their original code by supplying it once.
        if(!invite.code&&suppliedCode){tx.update(inviteRef,{code:suppliedCode});return inviteSummary({...invite,code:suppliedCode});}
        if(invite.code)return inviteSummary(invite);
        if(action==='invites.create')error('failed-precondition','기존 초대 코드를 먼저 불러와 주세요.');
        return {status:'recover',expiresAt:invite.expiresAt};
      }
      if(action==='invites.get')return {status};
      const code=randomBytes(16).toString('base64url'),codeHash=hash(code),now=Date.now();
      const created={projectId:id,code,createdBy:uid,createdAt:now,expiresAt:now+7*24*3600000,cleanupAt:Timestamp.fromMillis(now+7*24*3600000),maxUses:20,uses:0};
      tx.create(db.doc(`tmgo_invites/${codeHash}`),created);
      tx.update(ref,{activeInviteHash:codeHash});
      return inviteSummary(created);
    });
  }
  object(input,['code']);
  const codeHash=hash(inviteCode(input.code)),ref=db.doc(`tmgo_invites/${codeHash}`);
  if(action==='invites.preview') {
    const invite=(await ref.get()).data(),project=invite?(await db.doc(`tmgo_projects/${invite.projectId}`).get()).data():null;
    validInvite(invite,project,codeHash);
    return {project:{name:project.name},expiresAt:invite.expiresAt};
  }
  return db.runTransaction(async tx=>{
    const invite=(await tx.get(ref)).data();
    if(!invite)error('not-found','유효하지 않거나 만료된 초대입니다. 새 초대를 요청해 주세요.');
    const projectRef=db.doc(`tmgo_projects/${invite.projectId}`),project=(await tx.get(projectRef)).data();
    if(project&&!project.deletedAt&&project.memberIds.includes(uid))return {project:summary(invite.projectId,project),alreadyJoined:true};
    validInvite(invite,project,codeHash);
    if(project.removedMembers?.[uid]>=invite.createdAt)error('permission-denied','다시 참여하려면 소유자에게 새 초대를 요청해 주세요.');
    if(project.memberIds.length>=50)error('resource-exhausted','프로젝트는 최대 50명까지 참여할 수 있습니다.');
    const update={memberIds:[...project.memberIds,uid],accessRevision:(project.accessRevision||0)+1,updatedAt:Date.now()};
    tx.update(projectRef,update);tx.update(ref,{uses:invite.uses+1});
    return {project:summary(invite.projectId,{...project,...update}),alreadyJoined:false};
  });
}


// Only shared preparation and meeting/map outcomes enter the live copy; personal answers never do.
export async function handleWorkspace(request,db,services={}){
 const result=await executeWorkspace(request,db,services),action=request.data?.action,id=request.data?.input?.projectId;
 if(services.live&&id&&(/^(meetings\.|map\.|sources\.)/.test(action)||['elaborations.save','agendas.recommend','agendas.start','agendas.drop','problems.start','problems.choose','problems.finish','agendas.scope'].includes(action)))await syncLive(services,id,(await db.doc(`tmgo_projects/${id}`).get()).data());
 return result;
}
