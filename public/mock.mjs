import {citation,attachment,evidenceSources,validateSources} from './evidence-file.mjs';
const randomUUID = () => crypto.randomUUID();

export const TYPES = { problem: '문제 정의', subject: '대상', context: '상황', observation: '불편', solution: '해결안', evidence: '근거', decision: '결정' };
export const ELEMENTS = { subject: 'who', context: 'when', observation: 'what' };
export const RELATIONS = { subject: 'has_subject', context: 'occurs_in', observation: 'manifests_as', solution: 'considers', decision: 'selected_by' };
export const QUESTIONS = {
  subject:'누가 이 문제를 겪나요?', context:'언제/어디서/어떤 조건에서 일어나나요?', observation:'구체적으로 어떤 불편이 있나요?',
  problem: '최근 겪은 불편한 상황은 무엇인가요? 누가, 언제, 어떤 어려움을 겪었는지 설명해 주세요.',
  solution: '이 문제를 해결할 방법 하나는 무엇인가요?',
  evidence: '이 내용이 타당한지 확인할 근거는 무엇인가요? 관찰, 조사 결과, 자료의 출처와 한계도 적어 주세요.',
  decision: '어떤 대안을 어떤 기준으로 선택하나요? 선택 이유와 남아 있는 우려를 적어 주세요.'
};
export function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }
export function text(value, label, max = 4000) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail(`${label}: 1~${max}자로 입력해 주세요.`);
  return value.trim();
}
function sourceText(value,label,max=4000) {
  text(value,label,max);
  if(value.length>max)fail(`${label}: 1~${max}자로 입력해 주세요.`);
  return value;
}
function optionalSourceText(value,label,max=4000) {
  if(value===undefined)return '';
  if(typeof value!=='string'||value.length>max)fail(`${label}: ${max}자 이내로 입력해 주세요.`);
  return value.trim()?value:'';
}
export function kind(value) { if (!Object.hasOwn(TYPES, value)) fail('올바른 노드 유형을 선택해 주세요.'); return value; }
export function newSession(type, targetId = null) {
  return { id: randomUUID(), type, targetId, question: type === 'problem' ? '최근 불편을 겪거나 관찰한 일 하나를 있는 그대로 적어 주세요.' : QUESTIONS[type], status: 'open', ...(type === 'problem' ? { flow: 'problem-selection', stage: 'prepare', reviews: [] } : {}), createdAt: new Date().toISOString(), answers: [] };
}
export function validParent(type, parent) {
  if (type === 'problem') return !parent;
  if (type === 'evidence') return Boolean(parent && parent.type !== 'evidence');
  return parent?.type === ({ subject:'problem', context:'problem', observation:'problem', solution:'problem', decision:'solution' })[type];
}
export function nodeEdge(node, target, relation = 'supports') {
  return node.type === 'evidence' ? { from:node.id, to:target.id, relation } : { from:target.id, to:node.id, relation:RELATIONS[node.type] };
}
export function splitProblem(room, problem, fields, spans=[]) {
  for (const [type, field] of Object.entries(ELEMENTS)) {
    const detail = fields?.[field];
    if (!detail?.trim() || room.edges.some(e => e.from === problem.id && e.relation === RELATIONS[type])) continue;
    const ranges=spans.filter(s=>s.label===field);
    for(const range of ranges.length?ranges:[null]) {
      const value=range?problem.source.slice(range.start,range.end):detail;
      if(!value.trim())continue;
      const node = { id:randomUUID(), type, title:value, detail:value, source:problem.source, author:problem.author, sessionId:problem.sessionId, sourceAnswerId:problem.sourceAnswerId, ...(range?{sourceRange:{start:range.start,end:range.end}}:{}), version:1 };
      room.nodes.push(node); room.edges.push(nodeEdge(node, problem));
    }
  }
}
function reviewStamp(room,id) {
  return JSON.stringify([room.nodes.find(n=>n.id===id)?.version,room.edges.filter(e=>e.to===id&&['supports','challenges'].includes(e.relation)).map(e=>[e.from,e.relation,room.nodes.find(n=>n.id===e.from)?.version]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))]);
}
export function recommendations(room) {
  const result=[],byId=new Map(room.nodes.map(n=>[n.id,n]));
  const children=(id,relation)=>room.edges.filter(e=>e.from===id&&e.relation===relation).map(e=>byId.get(e.to)).filter(Boolean);
  const add=(node,type,reason,{key=`${node.id}:${type}`,contextIds=[node.id],targetIds=[node.id],gap=true,relation=RELATIONS[type],title,question,gapTitle,draftNodeId}={})=>{
    const gapId=`missing:${key}`;
    result.push({key,targetId:targetIds[0],targetIds,targetTitle:node.title,type,action:type==='evidence'?'evidence':'session',title:title||`${TYPES[type]} 보완하기`,question:question||QUESTIONS[type],reason,contextIds,...(draftNodeId?{draftNodeId}:{}),
      gap:gap?{id:gapId,type,title:gapTitle||`${TYPES[type]} 연결 필요`,temporary:true,parentId:targetIds[0],key,edges:targetIds.map(id=>type==='evidence'?{from:gapId,to:id,relation:'supports',temporary:true}:{from:id,to:gapId,relation,temporary:true})}:null,
      deferred:(room.deferred||[]).includes(key),plannedAgendaId:room.sessions.find(s=>s.status==='open'&&!s.archivedAt&&s.planKey===key)?.id||null});
  };
  for(const node of room.nodes.filter(n=>n.type==='problem')) {
    for(const type of Object.keys(ELEMENTS))if(!children(node.id,RELATIONS[type]).length)add(node,type,`이 문제에 ${TYPES[type]}이 연결되어 있지 않습니다.`);
    const solutions=children(node.id,'considers');
    if(!solutions.length)add(node,'solution','문제는 정의했지만 해결 방법을 아직 연결하지 않았습니다.',{title:'해결 방법 찾기'});
    else if(solutions.length===1)add(node,'solution','해결안이 하나뿐이라 다른 방법과 비교할 수 없습니다.',{key:`${node.id}:alternative`,contextIds:[node.id,solutions[0].id],title:'다른 대안도 살펴보기',gapTitle:'비교할 다른 해결안',question:'현재 해결안과 비교할 다른 방법은 무엇인가요?'});
    else if(!children(solutions[0].id,'selected_by').some(d=>solutions.every(n=>children(n.id,'selected_by').some(x=>x.id===d.id)))) {
      add(node,'decision','해결안은 여러 개지만 같은 판단에 함께 연결된 비교 기록이 없습니다.',{key:`${node.id}:comparison`,contextIds:[node.id,...solutions.map(n=>n.id)],targetIds:solutions.map(n=>n.id),title:'대안을 함께 비교하기',gapTitle:'함께 비교한 판단 기록',question:'이 대안들을 어떤 기준으로 비교했나요? 선택/제외 이유와 남은 우려를 함께 기록해 주세요.'});
    }
  }
  for(const node of room.nodes) {
    if(['evidence','decision'].includes(node.type))continue;
    const evidence=room.edges.filter(e=>e.to===node.id&&['supports','challenges'].includes(e.relation)&&byId.get(e.from)?.status!=='draft');
    const drafts=room.edges.filter(e=>e.to===node.id&&e.relation==='supports'&&byId.get(e.from)?.status==='draft').map(e=>e.from);
    const challenged=evidence.some(e=>e.relation==='challenges');
    if(challenged&&!room.sessions.some(s=>s.status==='published'&&s.planKey===`${node.id}:evidence`&&s.reviewStamp===reviewStamp(room,node.id)))add(node,'evidence','반박 자료가 연결되어 있습니다. 지지/반박 자료의 내용과 한계를 함께 검토해야 합니다.',{contextIds:[node.id,...evidence.map(e=>e.from)],gap:false,title:'반박 근거 함께 검토하기',question:'지지/반박 자료의 내용과 한계를 비교하면 무엇을 알 수 있나요?'});
    else if(['observation','solution'].includes(node.type)&&!evidence.some(e=>e.relation==='supports'))add(node,'evidence',drafts.length?'작성 중인 근거가 연결되어 있습니다. 설명과 출처를 보완해 주세요.':`${TYPES[node.type]}은 있지만 이를 뒷받침하는 근거가 직접 연결되어 있지 않습니다.`,{title:drafts.length?'작성 중인 근거 이어쓰기':'근거 확인하기',...(drafts.length?{contextIds:[node.id,...drafts],gap:false,draftNodeId:drafts[0]}:{}),question:node.type==='observation'?'이 불편을 확인할 수 있는 경험이나 자료는 무엇인가요?':'이 해결안의 효과와 한계를 판단할 근거는 무엇인가요?'});
  }
  const priority=r=>ELEMENTS[r.type]?0:r.type==='evidence'?1:r.type==='solution'?2:3;
  return result.sort((a,b)=>priority(a)-priority(b));
}

export function sourceTraces(room) {
  const answers=room.sessions.filter(s=>s.status==='published'||s.type==='evidence'&&room.nodes.some(n=>n.sessionId===s.id)).flatMap(s=>s.answers.map(a=>({...a,sessionId:s.id,excluded:s.reviews?.find(r=>r.answerId===a.id)?.status==='exclude'})));
  return answers.map(a=>({...a,nodeIds:room.nodes.filter(n=>{
    if(n.sourceAnswerId)return n.sourceAnswerId===a.id;
    const candidates=answers.filter(x=>x.sessionId===n.sessionId&&x.raw===n.source);
    return candidates.length===1&&candidates[0].id===a.id;
  }).map(n=>n.id)}));
}

function closeFinishedSessions(room) {
  let changed=false;
  for(const meeting of room.meetings) {
    if(meeting.status!=='open')continue;
    const agendas=room.sessions.filter(s=>s.meetingId===meeting.id);
    if(!agendas.length||agendas.some(s=>s.status==='open'&&!s.archivedAt))continue;
    if(meeting.phase==='planning'&&!agendas.some(s=>s.status==='published'))continue;
    meeting.status='published';meeting.publishedAt=new Date().toISOString();changed=true;
  }
  return changed;
}
function migrateMeetings(room) {
  if(room.meetings)return;
  room.meetings=room.sessions.map((s,i)=>{s.meetingId=s.id;return {id:s.id,title:`세션 ${i+1}`,status:s.status,createdAt:s.createdAt,publishedAt:s.publishedAt};});
}

export function candidateFromText(raw) {
  const first = raw.split(/(?<=[.!?。])\s+|\n/).find(s => s.trim()) || raw;
  return { title: first, detail: raw, method: 'extractive', confirmed: false };
}
function fullTitle(node,room) {
  if(node.version!==1||!node.sourceAnswerId||![56,80].includes(node.title.length)||!node.title.endsWith('…'))return node.title;
  const answer=room.sessions.find(s=>s.id===node.sessionId)?.answers.find(a=>a.id===node.sourceAnswerId);
  const field=ELEMENTS[node.type]||(node.type==='problem'?'what':null);
  return [answer?.candidate?.fields?.[field],node.detail].find(value=>value?.startsWith(node.title.slice(0,-1)))||node.title;
}
function roomView(room) {
  const member=room.members[0],llmEnabled=false;
  const nodes=room.nodes.map(n=>({...n,title:fullTitle(n,room)}));
  const sessions = room.sessions.map(s => ({ ...s, ...(s.stage==='finalize'?{preview:s.flow?problemGraph(s):followupGraph(s,room)}:{}), answers: s.answers.filter(a => s.status === 'published' || ['review','finalize'].includes(s.stage) || a.memberId === member.id).map(a => ({ ...a })), submittedCount: s.answers.length, confirmedCount: s.answers.filter(a => a.candidate?.confirmed).length }));
  const current = room.sessions.find(s => s.status === 'open' && !s.archivedAt);
  return { id: room.id, name: room.name, revision: room.revision, me: { id: member.id, name: member.name, isOwner: member.id === room.ownerId }, members: room.members.map(m => {
    const answer = current?.answers.find(a => a.memberId === m.id);
    return { id: m.id, name: m.name, preparation: answer?.candidate?.confirmed ? 'confirmed' : answer ? 'submitted' : 'waiting' };
  }), sessions, meetings:room.meetings, nodes, edges: room.edges, positions:room.positions||{}, recommendations: recommendations({...room,nodes}), llmEnabled };
}

export const DEMO_EXPERIENCE='대학생 팀원들이 주제 선정 회의에서 다음에 무엇을 논의해야 할지 몰라 같은 이야기를 반복했다.';
const DEMO_FIELDS={who:'대학생 팀원들이',when:'주제 선정 회의에서',what:'다음에 무엇을 논의해야 할지 몰라 같은 이야기를 반복했다'};
export function sampleAnalysis(raw) {
  if(raw.trim()===DEMO_EXPERIENCE){
    const fields={...DEMO_FIELDS};
    return {method:'sample',fields,spans:Object.entries(fields).map(([label,value])=>({label,text:value,start:raw.indexOf(value),end:raw.indexOf(value)+value.length})),missing:[]};
  }
  // shortcut: 한국어 조사/불편 표현의 규칙 초안이다. 실제 AI 단계에서 추출 모델로 교체한다.
  const problem=/(?:못|어렵|불편|부족|없|힘들|모르|지연|반복|늦|실패|위험|헷갈|막히|놓치)/u;
  const sentences=[...raw.matchAll(/[^.!?。]+[.!?。]*/gu)];
  const sentence=sentences.find(s=>problem.test(s[0]))||sentences[0];
  const spans=[];
  if(sentence){
    let cursor=sentence.index+sentence[0].search(/\S/u),end=sentence.index+sentence[0].trimEnd().length;
    const add=(label,start,end)=>{if(end>start)spans.push({label,start,end,text:raw.slice(start,end)});};
    for(let i=0;i<2;i++){
      const prefix=raw.slice(cursor,end).match(/^([^\n,.!?]{1,90}?(?:에서|할 때마다|하는 동안|할 때|중에|동안|마다|은|는|이|가))(?=\s|$)/u);
      if(!prefix)break;
      const label=/(?:에서|때마다|동안|때|중에|마다)$/u.test(prefix[1])?'when':'who';
      if(spans.some(s=>s.label===label))break;
      add(label,cursor,cursor+prefix[1].length);cursor+=prefix[1].length;
      cursor+=raw.slice(cursor,end).match(/^[\s,]*/u)[0].length;
    }
    const intent=raw.slice(cursor,end).search(/\s+(?:그래서|이에|이를\s*위해|감안해도|감안하더라도)(?:\s|$)/u);
    if(intent>=0)end=cursor+intent;
    if(problem.test(raw.slice(cursor,end))&&end-cursor<=2000)add('what',cursor,end);
  }
  const fields=fieldsFromSpans(raw,spans);
  return {method:'rules',fields,spans,missing:Object.keys(fields).filter(k=>!fields[k].trim())};
}
export function normalizeSpans(raw,spans,labels=['who','when','what']) {
  if(!Array.isArray(spans)||spans.length>200)fail('원문 구간이 올바르지 않습니다.');
  const result=spans.map(s=>{
    if(!s||!labels.includes(s.label)||!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<0||s.end>raw.length||s.end<=s.start)fail('원문 안에서 구간을 선택해 주세요.');
    return {label:s.label,start:s.start,end:s.end,text:raw.slice(s.start,s.end)};
  }).filter(s=>s.text.trim()).sort((a,b)=>a.start-b.start);
  if(result.some((s,i)=>i&&result[i-1].end>s.start))fail('원문 구간이 서로 겹칩니다.');
  return result;
}
export function fieldsFromSpans(raw,spans,labels=['who','when','what']) {
  return Object.fromEntries(labels.map(k=>[k,spans.filter(s=>s.label===k).map(s=>raw.slice(s.start,s.end)).join('\n')]));
}
export function selectSpan(raw,spans,label,start,end,labels) {
  const current=normalizeSpans(raw,spans,labels);
  let cursor=start;
  for(const s of current)if(s.label===label&&s.start<=cursor&&s.end>cursor)cursor=Math.min(end,s.end);
  const erase=cursor===end;
  return paintSpan(raw,current,label,start,end,erase,labels);
}
export function paintSpan(raw,spans,label,start,end,erase=false,labels) {
  const current=normalizeSpans(raw,spans,labels),selection=normalizeSpans(raw,[{label,start,end}],labels)[0];
  if(!selection)return current;
  const next=current.flatMap(s=>s.end<=start||s.start>=end?[s]:[
    ...(s.start<start?[{...s,end:start}]:[]),...(s.end>end?[{...s,start:end}]:[])
  ]);
  if(!erase)next.push(selection);
  const merged=[];
  for(const s of next.sort((a,b)=>a.start-b.start)){
    const previous=merged.at(-1);
    if(previous?.label===s.label&&previous.end===s.start)previous.end=s.end;else merged.push({...s});
  }
  return normalizeSpans(raw,merged,labels);
}
function followupGraph(session,room) {
  const graph={nodes:[],edges:[]};
  for(const answer of session.answers){
    const c=answer.candidate;if(!c.title?.trim())continue;
    const node={id:randomUUID(),type:session.type,title:c.title,detail:c.detail,reason:c.reason||'',source:answer.raw,author:answer.author,sessionId:session.id,sourceAnswerId:answer.id,version:1,...(session.type==='evidence'?{sourceRef:c.sourceRef,sourceExcerpt:c.sourceExcerpt,sourceFile:c.sourceFile,attachment:answer.attachment}:{})};
    graph.nodes.push(node);
    for(const targetId of session.targetIds||[session.targetId].filter(Boolean))graph.edges.push(nodeEdge(node,room.nodes.find(n=>n.id===targetId),c.relation));
  }
  return graph;
}
function problemGraph(session) {
  const graph={nodes:[],edges:[]};
  for(const review of session.reviews.filter(r=>r.status!=='exclude')) {
    const answer=session.answers.find(a=>a.id===review.answerId);
    const node={id:randomUUID(),type:'problem',title:review.problemTitle,detail:review.problemDetail,source:answer.raw,reason:review.reason,author:answer.author,sessionId:session.id,sourceAnswerId:answer.id,version:1};
    graph.nodes.push(node);splitProblem(graph,node,answer.candidate.fields,answer.candidate.analysis?.spans);
  }
  return graph;
}
function evidenceValues(input) {
  const relation=input.relation||'supports';
  if(!['supports','challenges'].includes(relation))fail('뒷받침 또는 반박을 선택해 주세요.');
  const sourceExcerpt=optionalSourceText(input.sourceExcerpt,'인용/관찰 내용');
  return {relation,sourceRef:input.sourceRef?text(input.sourceRef,'자료 출처',2000):'',sourceExcerpt,sourceFile:citation(input.sourceFile,sourceExcerpt)};
}
function connections(room,node,input) {
  const ids=input.targetIds??[];
  if(!Array.isArray(ids)||ids.length>100||ids.some(id=>typeof id!=='string'))fail('올바른 연결 대상을 선택해 주세요.');
  if(node.type==='problem'){if(ids.length)fail('문제 정의는 독립된 시작 노드입니다.');return [];}
  if(!ids.length)fail('연결 대상을 하나 이상 선택해 주세요.');
  return [...new Set(ids)].map(id=>{
    const target=room.nodes.find(n=>n.id===id);
    if(!target||id===node.id||!validParent(node.type,target))fail('노드 유형에 맞는 연결 대상을 선택해 주세요.');
    return nodeEdge(node,target,input.relation||'supports');
  });
}
function updateEvidence(room,node,input) {
  const status=input.status||'draft';
  if(!['draft','complete'].includes(status))fail('근거 작성 상태가 올바르지 않습니다.');
  const description=optionalSourceText(input.description,'근거 설명');
  const sources=validateSources(input.sources??evidenceSources(node),status==='complete');
  const relation=input.relation||'supports';
  if(!['supports','challenges'].includes(relation))fail('뒷받침 또는 반박을 선택해 주세요.');
  if(status==='complete'&&(!description.trim()||!sources.length))fail('근거 설명과 출처를 추가하면 작성을 마칠 수 있어요. 초안은 이미 맵에 저장되어 있습니다.');
  const edges=status==='draft'&&Array.isArray(input.targetIds)&&!input.targetIds.length?[]:connections(room,node,{...input,relation});
  if(node.detail&&node.detail!==node.title&&!node.legacyDetail)node.legacyDetail=node.detail;
  Object.assign(node,{title:description,detail:description,sources,status,relation,version:node.version+1});
  room.edges=room.edges.filter(e=>e.from!==node.id||!['supports','challenges'].includes(e.relation));
  room.edges.push(...edges);
}
function exampleRoom(room) {
  const s=room.sessions[0],analysis=sampleAnalysis(DEMO_EXPERIENCE);
  const answer={id:randomUUID(),memberId:room.members[0].id,author:'목업 예시',raw:DEMO_EXPERIENCE,version:randomUUID(),candidate:{title:DEMO_FIELDS.what,detail:DEMO_EXPERIENCE,method:'sample',analysis,fields:analysis.fields,confirmed:true}};
  s.answers=[answer];s.reviews=[{answerId:answer.id,status:'keep',reason:'다음에 논의할 질문을 고르지 못해 회의가 반복되는 문제를 다뤄 보려 합니다. (가상 예시)',problemTitle:DEMO_FIELDS.what,problemDetail:DEMO_EXPERIENCE,version:1}];
  const graph=problemGraph(s);room.nodes=graph.nodes;room.edges=graph.edges;
  s.stage='done';s.status='published';s.publishedAt=new Date().toISOString();
  const problem=room.nodes[0],observation=room.nodes.find(n=>n.type==='observation');
  const add=(type,title,target,relation='supports',reason='')=>{
    const node={id:randomUUID(),type,title,detail:title,reason,source:'목업용 가상 예시이며 실제 조사 결과가 아닙니다.',sourceRef:type==='evidence'?'목업 예시 자료':'',sourceExcerpt:'',author:'목업 예시',version:1,sessionId:null};
    room.nodes.push(node);room.edges.push(nodeEdge(node,target,relation));return node;
  };
  add('evidence','모의 회의에서 같은 논의가 반복됨',observation);
  const first=add('solution','비어 있는 논의에서 다음 질문 제시',problem,'supports','팀이 빠뜨린 내용을 기준으로 다음 대화를 시작할 수 있기 때문입니다. (가상 예시)');
  const second=add('solution','회의 전에 질문 목록 함께 작성',problem,'supports','회의 전에 각자의 질문을 준비하는 대안도 비교하려고 남겼습니다. (가상 예시)');
  add('evidence','질문 제시 후 다음 논의 선택이 쉬워짐',first);
  add('evidence','사전 작성 부담으로 참여가 줄 수 있음',second,'challenges');
  add('decision','질문 제시 방식부터 검증하기',first,'supports','사전 작성 부담이 적은 방식부터 시험하기로 했습니다. 효과는 아직 검증하지 않았습니다. (가상 예시)');
  return room;
}

export function createMock(storage) {
  const key='teamflow.mock.v1';
  const load=()=>{try{const value=JSON.parse(storage.getItem(key));return value?.version===1&&Array.isArray(value.rooms)?value:{version:1,rooms:[]};}catch{fail('목업 저장 데이터를 읽지 못했습니다. 브라우저 저장소 설정을 확인해 주세요.');}};
  const save=store=>{try{storage.setItem(key,JSON.stringify(store));}catch{fail('이 브라우저에 저장할 수 없습니다. 저장 공간과 사이트 데이터 설정을 확인해 주세요.');}};
  return {
    list(){return load().rooms.map(r=>({id:r.id,name:r.name}));},
    async request(action='',input,method='POST',id) {
      const store=load();
      if(action==='projects') {
        const room={id:randomUUID(),name:input?.example?'연결 그래프 예시':'첫 세션 체험',revision:0,ownerId:'local',members:[{id:'local',name:'체험자'}],sessions:[newSession('problem')],nodes:[],edges:[],deferred:[]};
        if(input?.example)exampleRoom(room);
        migrateMeetings(room);
        if(!input?.example)room.meetings[0].phase='planning';
        store.rooms.push(room);save(store);return {room:roomView(room)};
      }
      const room=store.rooms.find(r=>r.id===id);
      if(!room)fail('체험을 찾을 수 없습니다. 새 체험을 시작해 주세요.',404);
      migrateMeetings(room);
      if(input===undefined){if(closeFinishedSessions(room)){room.revision++;save(store);}return roomView(room);}
      closeFinishedSessions(room);
      const session=input.sessionId?room.sessions.find(s=>s.id===input.sessionId):null;
      const sessionActions=['answers','summarize','confirm','publish','review','finalize','back-review','finish'];
      if(sessionActions.includes(action)&&(!session||(session.status!=='open'||session.archivedAt)))fail('진행 중인 세션을 선택해 주세요.');
      const mine=input.append?null:session?.answers.find(a=>a.memberId==='local'&&(!input.answerId||a.id===input.answerId));
      if(input.answerId&&!mine)fail('수정할 답변을 찾을 수 없습니다.');
      if(['answers','summarize','confirm'].includes(action)&&session.flow&&session.stage!=='prepare')fail('후보 검토 단계에서 논의해 주세요.');
      if(action==='answers') {
        const file=session.type==='evidence'?attachment(input.attachment):null;
        const raw=file?optionalSourceText(input.raw,'답변'):sourceText(input.raw,'답변');
        if(!mine){session.answers.push({id:randomUUID(),memberId:'local',author:'체험자',raw,...(file?{attachment:file}:{}),candidate:null,version:randomUUID()});}
        else Object.assign(mine,{raw,attachment:file,candidate:null,error:null,version:randomUUID()});
      } else if(action==='summarize') {
        if(!mine)fail('먼저 경험을 저장해 주세요.');
        if(session.flow){const analysis=sampleAnalysis(mine.raw);mine.candidate={title:analysis.fields.what||candidateFromText(mine.raw).title,detail:mine.raw,method:analysis.method,fields:analysis.fields,analysis,confirmed:false};}
        else mine.candidate=candidateFromText(mine.raw);
      } else if(action==='confirm') {
        if(!mine)fail('먼저 답변을 저장해 주세요.');
        if(session.flow){
          const fields={who:optionalSourceText(input.fields?.who,'대상',500),when:optionalSourceText(input.fields?.when,'상황',500),what:optionalSourceText(input.fields?.what,'불편',2000)};
          const spans=normalizeSpans(mine.raw,input.spans??mine.candidate?.analysis?.spans??[]),sourceFields=fieldsFromSpans(mine.raw,spans);
          // 이전 버전이 공백을 잘라 저장한 표시도, 값과 구간이 그대로면 유지한다.
          const previous=mine.candidate,rangeKey=(list,k)=>JSON.stringify((list||[]).filter(s=>s.label===k).map(s=>[s.start,s.end]));
          const matches=k=>sourceFields[k]===fields[k]||previous?.fields?.[k]===fields[k]
            &&spans.filter(s=>s.label===k).map(s=>s.text.trim()).filter(Boolean).join('\n')===fields[k]
            &&rangeKey(spans,k)===rangeKey(previous?.analysis?.spans,k);
          mine.candidate={...previous,title:fields.what||candidateFromText(mine.raw).title,detail:mine.raw,fields,confirmed:true,analysis:{...previous?.analysis,spans:spans.filter(s=>matches(s.label)),fields,missing:Object.keys(fields).filter(k=>!fields[k].trim())}};
        }
        else {
          const title=optionalSourceText(input.title,'노드 내용')||mine.candidate?.title||candidateFromText(mine.raw).title;
          mine.candidate={title,detail:input.detail===undefined||typeof input.detail==='string'&&!input.detail.trim()?title:text(input.detail,'노드 설명'),reason:optionalSourceText(input.reason,'이유',2000),method:mine.candidate?.method||'manual',confirmed:true,...(session.type==='evidence'?evidenceValues(input):{})};
        }
        mine.version=randomUUID();
      } else if(action==='finish-evidence-agenda') {
        if(!session||session.type!=='evidence'||session.status!=='open'||session.archivedAt)fail('진행 중인 근거 안건을 선택해 주세요.');
        if(!room.nodes.some(n=>n.type==='evidence'&&n.sessionId===session.id))fail('근거를 하나 이상 작성하거나 안건을 보류해 주세요.');
        session.status='published';session.publishedAt=new Date().toISOString();
        if(session.reviewRequired&&room.nodes.some(n=>n.sessionId===session.id&&n.status!=='draft'))session.reviewStamp=reviewStamp(room,session.targetId);
      } else if(action==='publish') {
        if(!session.answers.length||session.answers.some(a=>!a.candidate))fail('먼저 경험이나 의견을 적어 주세요.');
        if(session.flow){
          if(session.stage!=='prepare')fail('이미 공개했습니다.');
          session.stage='review';session.reviews=session.answers.map(a=>({answerId:a.id,status:'pending',reason:'',problemTitle:a.candidate.title,problemDetail:a.raw,version:1}));
        }else{
          const graph=followupGraph(session,room);room.nodes.push(...graph.nodes);room.edges.push(...graph.edges);
          session.status='published';session.publishedAt=new Date().toISOString();
          if(session.reviewRequired)session.reviewStamp=reviewStamp(room,session.targetId);
        }
      } else if(action==='review') {
        if(session.stage!=='review')fail('후보 검토 단계에서 수정해 주세요.');
        const review=session.reviews.find(r=>r.answerId===input.answerId);
        if(!review||!['keep','exclude'].includes(input.status))fail('유지/제외를 선택해 주세요.');
        const answer=session.answers.find(a=>a.id===input.answerId);
        Object.assign(review,{status:input.status,reason:optionalSourceText(input.reason,'판단 이유'),problemTitle:input.status==='keep'?(optionalSourceText(input.problemTitle,'문제 정의')||review.problemTitle||answer.candidate.title):'',problemDetail:input.status==='keep'?text(input.problemDetail||answer.raw,'문제 설명'):'',version:review.version+1});
      } else if(action==='finalize'||action==='back-review') {
        if(session.flow){
          if(session.stage!==(action==='finalize'?'review':'finalize'))fail('현재 단계에서 진행할 수 없습니다.');
          if(action==='finalize'&&!session.reviews.some(r=>r.status!=='exclude'))fail('남길 후보가 없습니다.');
          session.stage=action==='finalize'?'finalize':'review';
        }else{
          if(action==='finalize'&&(!session.answers.length||session.answers.some(a=>!a.candidate)))fail('먼저 의견을 적어 주세요.');
          session.stage=action==='finalize'?'finalize':'prepare';
        }
      } else if(action==='finish') {
        if(!['review','finalize'].includes(session.stage))fail('먼저 경험을 모아 주세요.');

        const graph=problemGraph(session);room.nodes.push(...graph.nodes);room.edges.push(...graph.edges);session.stage='done';session.status='published';session.publishedAt=new Date().toISOString();
      } else if(action==='sessions') {
        const type=kind(input.type),target=room.nodes.find(n=>n.id===input.targetId)||null;
        if(!QUESTIONS[type]||!validParent(type,target))fail('올바른 안건 대상을 선택해 주세요.');
        if(type==='evidence'&&room.sessions.some(s=>s.type==='evidence'&&s.status==='open'&&!s.archivedAt&&(s.targetIds||[s.targetId]).includes(target.id)))fail('이 내용의 근거 안건은 이미 지정되어 있습니다. 세션에서 이어서 작성해 주세요.');
        const rec=recommendations(room).find(r=>r.key===input.key)||recommendations(room).find(r=>r.type===type&&r.targetId===target?.id);
        if(input.key&&(!rec||rec.key!==input.key||rec.type!==type||rec.targetId!==target?.id))fail('현재 추천 안건을 선택해 주세요.');
        if(rec?.plannedAgendaId)fail('이 추천은 이미 지정한 안건에 있습니다.');
        let meeting=room.meetings.find(m=>m.status==='open');
        if(!meeting){meeting={id:randomUUID(),title:`세션 ${room.meetings.length+1}`,status:'open',phase:'planning',createdAt:new Date().toISOString()};room.meetings.push(meeting);}
        const saved=rec&&room.sessions.find(s=>s.status==='deferred'&&!s.archivedAt&&s.planKey===rec.key);
        const next=saved||newSession(type,target?.id);
        if(saved&&next.meetingId!==meeting.id)next.previousMeetingId=next.meetingId;
        next.meetingId=meeting.id;next.status='open';
        if(rec&&!saved){next.question=rec.question;next.planKey=rec.key;next.targetIds=rec.targetIds;next.reviewRequired=rec.type==='evidence'&&!rec.gap;}
        if(type==='evidence')for(const node of room.nodes)if(node.type==='evidence'&&node.status==='draft'&&!node.sessionId&&room.edges.some(e=>e.from===node.id&&(next.targetIds||[next.targetId]).includes(e.to)))node.sessionId=next.id;
        if(!saved)room.sessions.push(next);
      } else if(action==='start-session') {
        const meeting=room.meetings.find(m=>m.id===input.meetingId&&m.status==='open');
        if(!meeting||!room.sessions.some(s=>s.meetingId===meeting.id&&!s.archivedAt&&s.status==='open'))fail('진행할 안건을 먼저 지정해 주세요.');
        meeting.phase='active';
      } else if(action==='defer-agenda'||action==='resume-agenda') {
        if(!session||session.archivedAt)fail('안건을 찾을 수 없습니다.');
        if(action==='defer-agenda'){
          if(session.status!=='open')fail('진행 중인 안건만 보류할 수 있습니다.');
          session.status='deferred';
        }else{
          if(session.status!=='deferred')fail('보류한 안건을 선택해 주세요.');
          if(session.planKey&&room.sessions.some(s=>s.id!==session.id&&s.status==='open'&&!s.archivedAt&&s.planKey===session.planKey))fail('같은 질문으로 진행 중인 안건이 있습니다.');
          if(!room.meetings.some(m=>m.id===session.meetingId&&m.status==='open')){
            let meeting=room.meetings.find(m=>m.status==='open');
            if(!meeting){meeting={id:randomUUID(),title:`세션 ${room.meetings.length+1}`,status:'open',phase:'planning',createdAt:new Date().toISOString()};room.meetings.push(meeting);}
            session.previousMeetingId=session.meetingId;session.meetingId=meeting.id;
          }
          session.status='open';
        }
      } else if(action==='archive-agenda'||action==='restore-agenda') {
        if(!session)fail('안건을 찾을 수 없습니다.');
        if(action==='archive-agenda') {
          if(session.archivedAt)fail('이미 제외한 안건입니다.');
          session.archivedAt=new Date().toISOString();
        }else{
          if(!session.archivedAt)fail('제외한 안건을 선택해 주세요.');
          if(session.status==='open') {
            if(session.planKey&&room.sessions.some(s=>s.id!==session.id&&!s.archivedAt&&s.status==='open'&&s.planKey===session.planKey))fail('같은 추천으로 진행 중인 안건을 먼저 마치거나 제외해 주세요.');
            if(!room.meetings.some(m=>m.id===session.meetingId&&m.status==='open')) {
              let meeting=room.meetings.find(m=>m.status==='open');
              if(!meeting){meeting={id:randomUUID(),title:`세션 ${room.meetings.length+1}`,status:'open',phase:'planning',createdAt:new Date().toISOString()};room.meetings.push(meeting);}
              session.previousMeetingId=session.meetingId;session.meetingId=meeting.id;
            }
          }
          delete session.archivedAt;
        }
      } else if(action==='close-meeting') {
        const meeting=room.meetings.find(m=>m.id===input.meetingId&&m.status==='open');
        if(input.carry!==undefined&&typeof input.carry!=='boolean')fail('남은 안건 보관 여부가 올바르지 않습니다.');
        if(!meeting||!room.sessions.some(s=>s.meetingId===meeting.id)||!input.carry&&room.sessions.some(s=>s.meetingId===meeting.id&&s.status==='open'&&!s.archivedAt))fail('남은 안건을 정리한 뒤 세션을 마쳐 주세요.');
        if(input.carry)for(const s of room.sessions)if(s.meetingId===meeting.id&&s.status==='open'&&!s.archivedAt)s.status='deferred';
        meeting.status='published';meeting.publishedAt=new Date().toISOString();
      } else if(action==='evidence'||action.startsWith('evidence/')) {
        const node=action==='evidence'?{id:randomUUID(),type:'evidence',source:'',author:'체험자',sessionId:null,version:0}:room.nodes.find(n=>n.id===action.slice(9));
        if(!node||node.type!=='evidence')fail('근거 노드를 찾을 수 없습니다.');
        if(action==='evidence'&&input.sessionId){
          if(!session||session.type!=='evidence'||session.status!=='open'||session.archivedAt)fail('작성할 근거 안건을 선택해 주세요.');
          if(input.sources?.length>1)fail('근거 하나씩 나눠 추가해 주세요.');
          node.sessionId=session.id;
        }
        if(method==='DELETE'){
          if(node.status!=='draft')fail('작성 중인 근거만 삭제할 수 있습니다.');
          room.nodes=room.nodes.filter(n=>n.id!==node.id);room.edges=room.edges.filter(e=>e.from!==node.id&&e.to!==node.id);if(room.positions)delete room.positions[node.id];
        }else{
          if(node.sessionId&&evidenceSources(node).length<=1&&input.sources?.length>1)fail('다른 근거는 새 노드로 추가해 주세요.');
          updateEvidence(room,node,input);
          if(action==='evidence')room.nodes.push(node);
        }
      } else if(action==='collect-evidence') {
        if(!session||session.type!=='evidence'||session.status!=='open'||session.archivedAt)fail('이전 근거 안건을 찾을 수 없습니다.');
        if(session.evidencePrepared)fail('이미 근거 초안으로 이어온 안건입니다.');
        const drafts=input.drafts??[];
        if(!Array.isArray(drafts)||drafts.length>100||drafts.some(d=>!d||d.answerId&&!session.answers.some(a=>a.id===d.answerId))||new Set(drafts.filter(d=>d.answerId).map(d=>d.answerId)).size!==drafts.filter(d=>d.answerId).length)fail('이전 근거 초안 정보가 올바르지 않습니다.');
        const answers=[...session.answers];
        for(const draft of drafts.filter(d=>!d.answerId)){
          const answer={id:randomUUID(),memberId:'local',author:'체험자',raw:optionalSourceText(draft.raw,'이전 원문'),candidate:null,version:randomUUID()};
          session.answers.push(answer);answers.push(answer);draft.answerId=answer.id;
        }
        for(const answer of answers.length?answers:[null]){
          if(answer&&room.nodes.some(n=>n.sourceAnswerId===answer.id))continue;
          const draft=drafts.find(d=>d.answerId===answer?.id),c=answer?.candidate||{};
          const node={id:randomUUID(),type:'evidence',title:c.title||'',detail:draft?.detail===undefined?c.detail||'':optionalSourceText(draft.detail,'이전 추가 설명'),reason:draft?.reason===undefined?c.reason||'':optionalSourceText(draft.reason,'이전 이유',2000),source:answer?.raw||'',draftSource:draft?.raw!==undefined&&draft.raw!==answer?.raw?optionalSourceText(draft.raw,'수정 중인 원문'):'',sourceAnswerId:answer?.id,author:answer?.author||'체험자',sessionId:session.id,sourceRef:c.sourceRef,sourceExcerpt:c.sourceExcerpt,sourceFile:c.sourceFile,attachment:answer?.attachment,version:0};
          updateEvidence(room,node,{description:draft?.description??c.title??answer?.raw??'',sources:draft?.sources??evidenceSources(node),targetIds:session.targetIds||[session.targetId].filter(Boolean),relation:draft?.relation||c.relation||'supports'});
          room.nodes.push(node);
        }
        session.evidencePrepared=true;
      } else if(action==='nodes'||(action.startsWith('nodes/')&&method==='PATCH')) {
        let node=action==='nodes'?{id:randomUUID(),type:kind(input.type),source:'',author:'체험자',sessionId:null,version:0}:room.nodes.find(n=>n.id===action.slice(6));
        if(!node)fail('노드를 찾을 수 없습니다.');
        const edges=connections(room,node,input);
        Object.assign(node,{title:text(input.title,'노드 내용'),detail:text(input.detail,'설명'),reason:input.reason===undefined?(node.reason||''):typeof input.reason==='string'&&!input.reason.trim()?'':text(input.reason,'이유',2000),version:node.version+1});
        if(node.type==='evidence'){const values=evidenceValues(input);node.sourceRef=values.sourceRef;node.sourceExcerpt=values.sourceExcerpt;node.sourceFile=values.sourceFile;}
        if(action==='nodes')room.nodes.push(node);
        else room.edges=room.edges.filter(e=>node.type==='evidence'?!(e.from===node.id&&['supports','challenges'].includes(e.relation)):!(e.to===node.id&&!['supports','challenges'].includes(e.relation)));
        room.edges.push(...edges);
      } else if(action==='positions') {
        if(!input.positions||typeof input.positions!=='object'||Array.isArray(input.positions))fail('올바른 노드 위치를 전달해 주세요.');
        room.positions??={};
        for(const [nodeId,p] of Object.entries(input.positions)) {
          if(!room.nodes.some(n=>n.id===nodeId)||p!==null&&(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>100000||p.y>100000))fail('올바른 노드 위치를 전달해 주세요.');
          if(p===null)delete room.positions[nodeId];else room.positions[nodeId]={x:p.x,y:p.y};
        }
      } else if(action==='defer') {
        if(!recommendations(room).some(r=>r.key===input.key))fail('현재 추천을 선택해 주세요.');
        room.deferred=room.deferred.filter(k=>k!==input.key);if(input.deferred)room.deferred.push(input.key);
      } else fail('지원하지 않는 목업 동작입니다.');
      closeFinishedSessions(room);room.revision++;save(store);return roomView(room);
    }
  };
}
