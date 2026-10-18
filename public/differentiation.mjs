// 한 목표의 명시적 그래프 점검이다. DSL 실행이나 자연어 의미 판별을 수행하지 않는다.
export const CASES = [
  {id:'comparison', title:'작업 비교가 없는 상태'},
  {id:'mechanism', title:'편익의 원리가 빠진 상태'},
  {id:'verification', title:'검증 방법을 정하지 않은 상태'}
];
export const LABELS = {problem:'문제',solution:'제안 방식',alternative:'기존 방식',benefit:'기대하는 편익',comparison:'작업 비교',mechanism:'작동 원리',verification:'검증 계획'};
export const RELATIONS = {addresses:'다루는 방식',expects:'기대효과',compared_in:'함께 비교',explained_by:'작동 원리',explains:'편익을 설명',tested_by:'검증할 방법'};
export const QUESTIONS = [
  {id:'comparison', ruleId:'compare-workflows', title:'기존 방식과 우리 방식에서 팀이 하는 일은 어떻게 달라지나요?', short:'실제 작업 비교', label:'작업 비교',
    prompt:'같은 과업을 기준으로, 기존에 직접 하던 일과 우리 방식에서 달라지는 일을 적어 주세요.',
    placeholder:'기존에는 …을 직접 했다. 우리 방식에서는 …을 하므로, 팀이 하는 일은 …처럼 달라진다.',
    reason:'같은 문제를 다루는 두 방식이 연결돼 있지만, 실제 사용자 작업을 비교한 기록은 확인되지 않습니다.',
    inputs:['problem','solution','alternative'], output:'comparison', links:[['solution','compared_in','answer'],['alternative','compared_in','answer']]},
  {id:'mechanism', ruleId:'explain-benefit', title:'그 차이가 준비 부담을 줄인다고 보는 이유는 무엇인가요?', short:'편익의 작동 원리', label:'작동 원리',
    prompt:'기능 이름보다 어떤 작업이 줄거나 바뀌는지, 그 때문에 왜 부담이 줄어드는지 설명해 주세요.',
    placeholder:'… 작업을 … 방식으로 바꾸면, …을 다시 할 필요가 줄어든다. 다만 …은 확인이 필요하다.',
    reason:'제안 방식에 부담 감소라는 편익이 연결돼 있지만, 둘을 잇는 작동 원리의 기록은 확인되지 않습니다.',
    inputs:['problem','solution','alternative','benefit','comparison'], output:'mechanism', links:[['solution','explained_by','answer'],['answer','explains','benefit']]},
  {id:'verification', ruleId:'plan-verification', title:'준비 부담이 줄었는지 무엇을 비교해 확인할까요?', short:'편익 검증 방법', label:'검증 계획',
    prompt:'비교할 과업과 방식, 관찰할 시간·행동·오류를 적어 주세요. 계획을 남기는 것이 효과를 입증하는 것은 아닙니다.',
    placeholder:'같은 과업에서 … 방식과 … 방식을 비교한다. …을 관찰하고, …이면 다시 검토한다.',
    reason:'기대효과는 주장으로 남아 있습니다. 실제 편익을 확인할 비교·관찰 방법의 기록이 필요합니다.',
    inputs:['problem','solution','alternative','benefit','comparison','mechanism'], output:'verification', links:[['benefit','tested_by','answer']]}
];
const clone = value => structuredClone(value);
const question = id => {
  const found=QUESTIONS.find(q=>q.id===id);
  if(!found)throw new Error('알 수 없는 검토 질문입니다.');
  return found;
};
const nodeId = (state,role) => `${state.caseId}:${role}`;
const byRole = (state,role) => state.nodes.find(n=>n.id===nodeId(state,role));
function value(input,label,max=4000,empty=false) {
  if(typeof input!=='string'||input.length>max||!empty&&!input.trim())throw new Error(`${label}${empty?'은 '+max+'자 이내로':'을 1~'+max+'자로'} 적어 주세요.`);
  return input;
}
function linksFor(state,q) {
  return q.links.map(([from,relation,to])=>({from:nodeId(state,from==='answer'?q.output:from),to:nodeId(state,to==='answer'?q.output:to),relation}));
}
function inputGraph(state,q) {
  const ids=new Set(q.inputs.map(role=>nodeId(state,role)));
  const nodes=state.nodes.filter(n=>ids.has(n.id));
  const shown=new Set(nodes.map(n=>n.id));
  return {nodes,edges:state.edges.filter(e=>shown.has(e.from)&&shown.has(e.to))};
}
function stamp(state,q) {
  const graph=inputGraph(state,q);
  return JSON.stringify({nodes:graph.nodes.map(n=>[n.id,n.version,n.title]).sort(),edges:graph.edges.map(e=>[e.from,e.relation,e.to]).sort()});
}
export function questions(state) {
  validateState(state);
  return QUESTIONS.map(q=>{
    const graph=inputGraph(state,q),answer=byRole(state,q.output),expected=linksFor(state,q);
    const connected=Boolean(answer?.title.trim()&&expected.every(link=>state.edges.some(e=>e.from===link.from&&e.to===link.to&&e.relation===link.relation)));
    const record=state.records.findLast(r=>r.questionId===q.id),basis=stamp(state,q);
    const stale=Boolean(record&&record.basis!==basis);
    const status=stale?'review':record?.action==='defer'?'deferred':connected?'answered':'pending';
    return {...q,status,answer,record,reason:stale?'이 질문에 사용한 내용이나 연결이 바뀌었습니다. 이전 답변이 여전히 맞는지 검토해 주세요.':record?.action==='answer'&&!connected?'이전 답변은 보존돼 있지만 이 목표에 필요한 연결이 확인되지 않습니다. 연결을 다시 검토해 주세요.':status==='answered'?'이전에 남긴 답변과 연결을 다시 살펴봅니다. 필요한 부분을 수정하거나 다른 논의를 선택할 수 있습니다.':status==='deferred'?'이전에 보류한 논의입니다. 기존 입력을 이어서 작성하거나 다시 보류할 수 있습니다.':q.reason,
      trace:{ruleId:q.ruleId,goalId:state.goal.id,nodeIds:graph.nodes.map(n=>n.id),nodes:clone(graph.nodes),edges:clone(graph.edges),missing:connected?null:{role:q.output,links:expected},basis},
      contextIds:[...graph.nodes.map(n=>n.id),...(answer?[answer.id]:[])],
      gap:connected?null:{id:`gap:${q.id}`,type:q.output,title:`${q.label} 기록이 아직 연결되지 않음`,temporary:true,edges:expected.map(e=>({...e,from:e.from===nodeId(state,q.output)?`gap:${q.id}`:e.from,to:e.to===nodeId(state,q.output)?`gap:${q.id}`:e.to,temporary:true}))}};
  });
}
export const recommendedQuestion = state => questions(state).find(q=>['pending','review'].includes(q.status))||null;

export function createCase(caseId) {
  if(!CASES.some(c=>c.id===caseId))throw new Error('준비된 검증 사례를 선택해 주세요.');
  const state={schema:1,caseId,goal:{id:'differentiate-existing-workflow',title:'기존 방식 대신 이 서비스를 사용할 이유 검토'},revision:0,drafts:{},records:[],nodes:[],edges:[],positions:{},activeQuestion:null};
  const titles={problem:'회의 진행자가 이전 기록을 읽고 다음 논의할 내용을 정하는 데 부담을 느낀다.',solution:'기존 판단과 연결을 바탕으로 다음 검토 질문을 제안한다.',alternative:'진행자가 회의 기록을 다시 읽고 다음 질문을 직접 정한다.',benefit:'다음 논의를 준비하는 부담을 줄일 수 있다.'};
  for(const [type,title] of Object.entries(titles))state.nodes.push({id:nodeId(state,type),type,title,version:1,status:'hypothesis',source:{kind:'fixture',text:title,label:'설계 검증용 가상 사례'}});
  for(const [from,relation,to] of [['problem','addresses','solution'],['problem','addresses','alternative'],['solution','expects','benefit']])state.edges.push({id:`${from}:${relation}:${to}`,from:nodeId(state,from),to:nodeId(state,to),relation});
  let next=state;
  if(caseId!=='comparison')next=answerQuestion(next,'comparison','기존 방식에서는 진행자가 회의 기록을 다시 읽고 질문 후보를 적는다. 제안 방식에서는 관련 판단과 질문 후보를 보고 다음 논의를 선택한다.','진행자가 하는 작업이 어떻게 달라지는지를 비교한 가상 예시다.','fixture');
  if(caseId==='verification')next=answerQuestion(next,'mechanism','이전 판단을 다시 찾아 연결하고 질문 후보를 처음부터 작성하는 작업을 줄일 수 있다고 예상한다. 추천이 적절한지는 따로 확인해야 한다.','작동 원리에 대한 가설이며, 실제 편익을 측정한 결과는 아니다.','fixture');
  return next;
}
export function answerQuestion(state,id,text,reason='',sourceKind='user') {
  validateState(state);const q=question(id);
  value(text,'답변');value(reason,'이유',2000,true);
  const next=clone(state),old=byRole(next,q.output),historyId=`record:${next.records.length+1}`;
  const title=text;
  const output={id:nodeId(next,q.output),type:q.output,title,status:q.output==='verification'?'planned':'noted',version:old?old.version+(old.title!==title?1:0):1,
    reason,source:{kind:sourceKind,text,label:sourceKind==='fixture'?'설계 검증용 가상 사례':'사용자가 직접 남긴 답변',recordId:historyId}};
  if(old)next.nodes[next.nodes.indexOf(old)]=output;else next.nodes.push(output);
  for(const link of linksFor(next,q))if(!next.edges.some(e=>e.from===link.from&&e.to===link.to&&e.relation===link.relation))next.edges.push({...link,id:`${link.from}:${link.relation}:${link.to}`});
  next.records.push({id:historyId,questionId:id,action:'answer',text,reason,nodeId:output.id,basis:stamp(next,q),trace:questions(state).find(item=>item.id===id).trace,sourceKind});
  delete next.drafts[id];next.activeQuestion=null;next.revision++;
  return next;
}
export function deferQuestion(state,id,reason='') {
  validateState(state);const q=question(id);value(reason,'보류 이유',2000,true);
  const next=clone(state),current=questions(state).find(item=>item.id===id);
  next.records.push({id:`record:${next.records.length+1}`,questionId:id,action:'defer',reason,basis:stamp(next,q),trace:current.trace});
  next.activeQuestion=null;next.revision++;return next;
}
export function reviseNode(state,id,text,reason='') {
  validateState(state);value(text,'노드 내용');value(reason,'수정 이유',2000,true);
  const next=clone(state),node=next.nodes.find(n=>n.id===id);
  if(!node)throw new Error('수정할 노드를 찾지 못했습니다.');
  if(node.title===text&&(node.reason||'')===reason)return next;
  const changed=node.title!==text;
  const record={id:`record:${next.records.length+1}`,action:'revise',nodeId:id,before:node.title,beforeReason:node.reason||'',text,reason,source:clone(node.source)};
  node.title=text;node.version++;node.reason=reason;
  if(changed)node.source={kind:'user',text,label:'사용자가 수정한 내용',recordId:record.id};
  const q=QUESTIONS.find(item=>item.output===node.type);
  if(q)Object.assign(record,{questionId:q.id,basis:stamp(next,q),sourceKind:'user',trace:questions(state).find(item=>item.id===q.id).trace});
  next.records.push(record);
  next.activeQuestion=null;next.revision++;return next;
}
export function validateState(state) {
  if(!state||state.schema!==1||!CASES.some(c=>c.id===state.caseId)||!Array.isArray(state.nodes)||!Array.isArray(state.edges)||!Array.isArray(state.records)||!state.drafts||typeof state.drafts!=='object'||Array.isArray(state.drafts)||!state.goal||typeof state.goal.id!=='string'||typeof state.goal.title!=='string'||!Number.isSafeInteger(state.revision)||state.revision<0||state.activeQuestion!==null&&!QUESTIONS.some(q=>q.id===state.activeQuestion))throw new Error('저장한 검토 형식을 읽을 수 없습니다. 기존 저장 내용은 변경하지 않았습니다.');
  if(state.nodes.length>200||state.edges.length>500||state.records.length>1000||new Set(state.nodes.map(n=>n.id)).size!==state.nodes.length)throw new Error('저장한 검토 그래프를 확인해 주세요.');
  const ids=new Set(state.nodes.map(n=>n.id));
  for(const node of state.nodes)if(typeof node.id!=='string'||!Object.hasOwn(LABELS,node.type)||typeof node.title!=='string'||node.title.length>4000||!Number.isSafeInteger(node.version)||node.version<1||!node.source||typeof node.source.text!=='string')throw new Error('저장한 노드를 읽을 수 없습니다.');
  for(const edge of state.edges)if(!ids.has(edge.from)||!ids.has(edge.to)||!Object.hasOwn(RELATIONS,edge.relation))throw new Error('저장한 연결을 읽을 수 없습니다.');
  for(const role of ['problem','solution','alternative','benefit'])if(!byRole(state,role))throw new Error('목표에 필요한 기준 노드를 찾지 못했습니다.');
  for(const record of state.records)if(!record||typeof record.id!=='string'||!['answer','defer','revise'].includes(record.action)||record.questionId&&!QUESTIONS.some(q=>q.id===record.questionId))throw new Error('저장한 검토 기록을 읽을 수 없습니다.');
  for(const [id,draft] of Object.entries(state.drafts)){
    question(id);if(!draft||typeof draft!=='object')throw new Error('저장한 답변 초안을 읽을 수 없습니다.');
    value(draft.text,'답변 초안',4000,true);value(draft.reason,'이유 초안',2000,true);
  }
  if(!state.positions||typeof state.positions!=='object'||Array.isArray(state.positions))throw new Error('저장한 노드 위치를 읽을 수 없습니다.');
  for(const [id,p] of Object.entries(state.positions))if(!ids.has(id)||!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>100000||p.y>100000)throw new Error('노드 위치를 확인해 주세요.');
  return state;
}
export function createStore(storage) {
  const snapshots=new Map(),key=id=>`teamflow.adaptive.v02.${id}`;
  return {
    load(id){
      if(!CASES.some(c=>c.id===id))throw new Error('준비된 사례를 선택해 주세요.');
      const raw=storage.getItem(key(id));snapshots.set(id,raw);
      if(raw===null)return createCase(id);
      try{return validateState(JSON.parse(raw));}catch{throw new Error('저장한 검토를 읽을 수 없습니다. 원래 저장 내용은 유지했습니다.');}
    },
    save(state){
      validateState(state);
      if(!snapshots.has(state.caseId)||storage.getItem(key(state.caseId))!==snapshots.get(state.caseId))throw new Error('다른 탭에서 이 사례가 변경됐습니다. 현재 입력을 복사해 둔 뒤 새로고침해 주세요.');
      const raw=JSON.stringify(state);storage.setItem(key(state.caseId),raw);snapshots.set(state.caseId,raw);
    }
  };
}
