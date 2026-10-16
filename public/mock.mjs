const randomUUID = () => crypto.randomUUID();

export const TYPES = { problem: '문제 정의', subject: '대상', context: '상황', observation: '불편', solution: '해결안', evidence: '근거', decision: '결정' };
export const ELEMENTS = { subject: 'who', context: 'when', observation: 'what' };
export const RELATIONS = { subject: 'has_subject', context: 'occurs_in', observation: 'manifests_as', solution: 'considers', decision: 'selected_by' };
export const QUESTIONS = {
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
export function splitProblem(room, problem, fields) {
  for (const [type, field] of Object.entries(ELEMENTS)) {
    const detail = fields?.[field]?.trim();
    if (!detail || room.edges.some(e => e.from === problem.id && e.relation === RELATIONS[type])) continue;
    const node = { id:randomUUID(), type, title:detail.length > 80 ? `${detail.slice(0,79)}…` : detail, detail, source:problem.source, author:problem.author, sessionId:problem.sessionId, version:1 };
    room.nodes.push(node); room.edges.push(nodeEdge(node, problem));
  }
}
export function recommendations(room) {
  const child = (id, type) => room.edges.some(e => e.from === id && e.relation === RELATIONS[type]);
  const result = [];
  for (const node of room.nodes) {
    const missing = node.type === 'problem' ? [...Object.keys(ELEMENTS),'solution'] : node.type === 'solution' ? ['decision'] : [];
    for (const type of missing) {
      if (child(node.id, type)) continue;
      const key = `${node.id}:${type}`;
      const reason = { solution:'이 문제에 연결된 해결안이 아직 없습니다.', decision:'이 해결안의 선택 여부와 이유가 아직 기록되지 않았습니다.' }[type] || `문제 정의에 ${TYPES[type]} 노드가 없습니다. 해당 내용을 보완해 주세요.`;
      result.push({ key, targetId:node.id, targetTitle:node.title, type, action:ELEMENTS[type]?'node':'session', title:{solution:'해결 방법 살펴보기',decision:'대안 비교와 선택 이유 남기기'}[type] || `${TYPES[type]} 보완하기`, question:QUESTIONS[type], reason, deferred:room.deferred.includes(key) });
    }
    if (node.type === 'evidence' || node.type === 'decision') continue;
    const evidence = room.edges.filter(e => e.to === node.id && ['supports','challenges'].includes(e.relation));
    if (evidence.some(e => e.relation === 'supports') && !evidence.some(e => e.relation === 'challenges')) continue;
    const key = `${node.id}:evidence`, challenged = evidence.some(e => e.relation === 'challenges');
    result.push({key,targetId:node.id,targetTitle:node.title,type:'evidence',action:'session',title:challenged?'반박 근거 함께 검토하기':'근거 확인하기',question:challenged?'뒷받침·반박 자료의 내용과 한계를 비교하면 무엇을 알 수 있나요?':({observation:'이 불편을 확인할 수 있는 경험이나 자료는 무엇인가요?',solution:'이 해결안의 효과와 한계를 판단할 근거는 무엇인가요?'})[node.type]||QUESTIONS.evidence,reason:challenged?'반박하는 근거가 연결되어 있습니다. 지지·반박 자료의 내용과 한계를 비교해 주세요.':`${TYPES[node.type]}에 직접 연결된 지지 근거가 없습니다. 자료나 관찰을 확인해 주세요.`,deferred:room.deferred.includes(key)});
  }
  const priority=r=>{
    const node=room.nodes.find(n=>n.id===r.targetId);
    if(ELEMENTS[r.type]) return 0;
    if(r.type==='evidence'&&room.edges.some(e=>e.to===node.id&&e.relation==='challenges')) return 1;
    if(r.type==='evidence'&&node.type==='observation') return 2;
    if(r.type==='solution')return 3;
    if(r.type==='evidence'&&node.type==='solution')return 4;
    if(r.type==='decision')return 5;
    return 6;
  };
  return result.sort((a,b)=>priority(a)-priority(b));
}

export function candidateFromText(raw) {
  const first = raw.split(/(?<=[.!?。])\s+|\n/).find(s => s.trim()) || raw;
  return { title: first.length > 56 ? `${first.slice(0, 55)}…` : first, detail: raw, method: 'extractive', confirmed: false };
}
function roomView(room) {
  const member=room.members[0],llmEnabled=false;
  const sessions = room.sessions.map(s => ({ ...s, ...(s.stage==='finalize'?{preview:problemGraph(s)}:{}), answers: s.answers.filter(a => s.status === 'published' || ['review','finalize'].includes(s.stage) || a.memberId === member.id).map(a => ({ ...a })), submittedCount: s.answers.length, confirmedCount: s.answers.filter(a => a.candidate?.confirmed).length }));
  const current = room.sessions.find(s => s.status === 'open');
  return { id: room.id, name: room.name, revision: room.revision, me: { id: member.id, name: member.name, isOwner: member.id === room.ownerId }, members: room.members.map(m => {
    const answer = current?.answers.find(a => a.memberId === m.id);
    return { id: m.id, name: m.name, preparation: answer?.candidate?.confirmed ? 'confirmed' : answer ? 'submitted' : 'waiting' };
  }), sessions, nodes: room.nodes, edges: room.edges, positions:room.positions||{}, recommendations: recommendations(room), llmEnabled };
}

export const DEMO_EXPERIENCE='대학생 팀원들이 주제 선정 회의에서 다음에 무엇을 논의해야 할지 몰라 같은 이야기를 반복했다.';
const DEMO_FIELDS={who:'대학생 팀원들이',when:'주제 선정 회의에서',what:'다음에 무엇을 논의해야 할지 몰라 같은 이야기를 반복했다'};
export function sampleAnalysis(raw) {
  const sample=raw.trim()===DEMO_EXPERIENCE;
  const fields=sample?{...DEMO_FIELDS}:{who:'',when:'',what:''};
  return {method:sample?'sample':'manual',fields,spans:sample?Object.entries(fields).map(([label,value])=>({label,text:value,start:raw.indexOf(value),end:raw.indexOf(value)+value.length})):[],missing:Object.keys(fields).filter(key=>!fields[key])};
}
function problemGraph(session) {
  const graph={nodes:[],edges:[]};
  for(const review of session.reviews.filter(r=>r.status==='keep')) {
    const answer=session.answers.find(a=>a.id===review.answerId);
    const node={id:randomUUID(),type:'problem',title:review.problemTitle,detail:review.problemDetail,source:answer.raw,reason:review.reason,author:answer.author,sessionId:session.id,version:1};
    graph.nodes.push(node);splitProblem(graph,node,answer.candidate.fields);
  }
  return graph;
}
function evidenceValues(input) {
  const relation=input.relation||'supports';
  if(!['supports','challenges'].includes(relation))fail('뒷받침 또는 반박을 선택해 주세요.');
  return {relation,sourceRef:input.sourceRef?text(input.sourceRef,'자료 출처',2000):'',sourceExcerpt:input.sourceExcerpt?text(input.sourceExcerpt,'인용·관찰 내용'):''};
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
        store.rooms.push(room);save(store);return {room:roomView(room)};
      }
      const room=store.rooms.find(r=>r.id===id);
      if(!room)fail('체험을 찾을 수 없습니다. 새 체험을 시작해 주세요.',404);
      if(input===undefined)return roomView(room);
      const session=input.sessionId?room.sessions.find(s=>s.id===input.sessionId):null;
      const sessionActions=['answers','summarize','confirm','publish','review','finalize','back-review','finish'];
      if(sessionActions.includes(action)&&(!session||session.status!=='open'))fail('진행 중인 세션을 선택해 주세요.');
      const mine=session?.answers.find(a=>a.memberId==='local');
      if(['answers','summarize','confirm'].includes(action)&&session.flow&&session.stage!=='prepare')fail('후보 검토 단계에서 논의해 주세요.');
      if(action==='answers') {
        const raw=text(input.raw,'답변');
        if(!mine){session.answers.push({id:randomUUID(),memberId:'local',author:'체험자',raw,candidate:null,version:randomUUID()});}
        else Object.assign(mine,{raw,candidate:null,error:null,version:randomUUID()});
      } else if(action==='summarize') {
        if(!mine)fail('먼저 경험을 저장해 주세요.');
        if(session.flow){const analysis=sampleAnalysis(mine.raw);mine.candidate={title:analysis.fields.what.slice(0,80),detail:mine.raw,method:analysis.method,fields:analysis.fields,analysis,confirmed:false};}
        else mine.candidate=candidateFromText(mine.raw);
      } else if(action==='confirm') {
        if(!mine)fail('먼저 답변을 저장해 주세요.');
        if(session.flow){const fields={who:text(input.fields?.who,'대상',500),when:text(input.fields?.when,'상황',500),what:text(input.fields?.what,'불편',2000)};mine.candidate={...mine.candidate,title:fields.what.length>80?`${fields.what.slice(0,79)}…`:fields.what,detail:mine.raw,fields,confirmed:true};}
        else mine.candidate={title:text(input.title,'노드 제목',80),detail:text(input.detail,'노드 설명'),reason:input.reason===undefined||typeof input.reason==='string'&&!input.reason.trim()?'':text(input.reason,'이유',2000),method:mine.candidate?.method||'manual',confirmed:true,...(session.type==='evidence'?evidenceValues(input):{})};
        mine.version=randomUUID();
      } else if(action==='publish') {
        if(!session.answers.length||session.answers.some(a=>!a.candidate?.confirmed))fail('답변을 먼저 확인해 주세요.');
        if(session.flow){
          if(session.stage!=='prepare')fail('이미 공개했습니다.');
          session.stage='review';session.reviews=session.answers.map(a=>({answerId:a.id,status:'pending',reason:'',problemTitle:a.candidate.title,problemDetail:a.raw,version:1}));
        }else{
          for(const answer of session.answers){const c=answer.candidate;const node={id:randomUUID(),type:session.type,title:c.title,detail:c.detail,reason:c.reason||'',source:answer.raw,author:answer.author,sessionId:session.id,version:1,...(session.type==='evidence'?{sourceRef:c.sourceRef,sourceExcerpt:c.sourceExcerpt}:{})};room.nodes.push(node);if(session.targetId)room.edges.push(nodeEdge(node,room.nodes.find(n=>n.id===session.targetId),c.relation));}
          session.status='published';session.publishedAt=new Date().toISOString();
        }
      } else if(action==='review') {
        if(session.stage!=='review')fail('후보 검토 단계에서 수정해 주세요.');
        const review=session.reviews.find(r=>r.answerId===input.answerId);
        if(!review||!['keep','exclude'].includes(input.status))fail('유지·제외를 선택해 주세요.');
        const answer=session.answers.find(a=>a.id===input.answerId);
        Object.assign(review,{status:input.status,reason:text(input.reason,'판단 이유'),problemTitle:input.status==='keep'?text(input.problemTitle??(review.problemTitle||answer.candidate.title),'문제 정의',80):'',problemDetail:input.status==='keep'?text(input.problemDetail||answer.raw,'문제 설명'):'',version:review.version+1});
      } else if(action==='finalize'||action==='back-review') {
        if(session.stage!==(action==='finalize'?'review':'finalize'))fail('현재 단계에서 진행할 수 없습니다.');
        if(action==='finalize'&&(session.reviews.some(r=>r.status==='pending')||!session.reviews.some(r=>r.status==='keep')))fail('후보를 모두 검토해 주세요.');
        session.stage=action==='finalize'?'finalize':'review';
      } else if(action==='finish') {
        if(!['review','finalize'].includes(session.stage)||session.reviews.some(r=>r.status==='pending'))fail('후보를 모두 검토해 주세요.');
        if(session.reviews.some(r=>r.status==='keep')&&session.stage!=='finalize')fail('연결을 확인한 뒤 확정해 주세요.');
        const graph=problemGraph(session);room.nodes.push(...graph.nodes);room.edges.push(...graph.edges);session.stage='done';session.status='published';session.publishedAt=new Date().toISOString();
      } else if(action==='sessions') {
        if(room.sessions.some(s=>s.status==='open'))fail('현재 세션을 먼저 마쳐 주세요.');
        const type=kind(input.type),target=room.nodes.find(n=>n.id===input.targetId)||null;
        if(!QUESTIONS[type]||!validParent(type,target))fail('올바른 세션 대상을 선택해 주세요.');
        const next=newSession(type,target?.id);const rec=recommendations(room).find(r=>r.type===type&&r.targetId===target?.id);if(rec)next.question=rec.question;room.sessions.push(next);
      } else if(action==='nodes'||(action.startsWith('nodes/')&&method==='PATCH')) {
        let node=action==='nodes'?{id:randomUUID(),type:kind(input.type),source:'',author:'체험자',sessionId:null,version:0}:room.nodes.find(n=>n.id===action.slice(6));
        if(!node)fail('노드를 찾을 수 없습니다.');
        const edges=connections(room,node,input);
        Object.assign(node,{title:text(input.title,'제목',80),detail:text(input.detail,'설명'),reason:input.reason===undefined?(node.reason||''):typeof input.reason==='string'&&!input.reason.trim()?'':text(input.reason,'이유',2000),version:node.version+1});
        if(node.type==='evidence'){const values=evidenceValues(input);node.sourceRef=values.sourceRef;node.sourceExcerpt=values.sourceExcerpt;}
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
      room.revision++;save(store);return roomView(room);
    }
  };
}
