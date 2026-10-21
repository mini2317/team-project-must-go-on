// Session definition is hardcoded here for now (question, preparation items, modes, question rule).
// It is the first candidate to move into a DSL/JSON session file; see wiki/graph-dsl.md.
export const OPENING_QUESTION='현재 프로젝트에서 해결하거나 달성하려는 것은 무엇이며, 왜 그것이 중요하다고 생각하나요?';
export const PROJECT_TYPES = [
  {id:'game',label:'게임',description:'플레이어에게 줄 재미를 구상해요.',question:OPENING_QUESTION},
  {id:'problem-solving',label:'문제 해결',description:'사용자가 겪는 불편을 해결해요.',question:'어떤 문제를 해결하고 싶나요? 이 문제로 어떤 불편이나 피해가 생기나요? 해결되면 누구에게 무엇이 달라지나요?'}
];
export const projectKind = id => PROJECT_TYPES.find(type=>type.id===id)||null;

export const PREPARATION_ITEMS=[
  {id:'goal',label:'해결·달성하려는 것',question:'무엇을 해결하거나 달성하려는 건가요?',reason:'프로젝트에서 하려는 일을 구체화하려고 필요해요.',relation:'describes_goal',defaultMode:'required',locked:true},
  {id:'importance',label:'해결이 필요한 이유',question:'이 문제로 어떤 불편이나 피해가 생기나요?',reason:'이 방향을 선택할 이유를 살펴보려고 필요해요.',relation:'has_importance',defaultMode:'required'},
  {id:'solution',label:'해결법',question:'어떤 방법으로 해결하거나 달성할 수 있나요?',reason:'방향을 실행할 방법을 검토하려고 필요해요.',relation:'has_solution',defaultMode:'later'},
  {id:'evidence',label:'자료',question:'이 방향이나 해결법을 뒷받침하는 자료가 있나요?',reason:'판단을 뒷받침할 자료를 살펴보려고 필요해요.',relation:'has_material',defaultMode:'later'}
];
export const PREPARATION_MODES=[{id:'required',symbol:'✓',icon:'check',label:'필수',description:'입력해야 준비를 마칠 수 있어요.'},{id:'optional',symbol:'△',icon:'triangle',label:'권장',description:'적으면 좋지만 따로 알려 주지 않아요.'},{id:'later',symbol:'×',icon:'close',label:'요청하지 않음',description:'이번 준비에서는 묻지 않아요.'}];
// Locked items are always required; older saved values are read as required without rewriting them.
export const preparationItems=value=>Object.fromEntries(PREPARATION_ITEMS.map(item=>[item.id,item.locked?'required':value?.items?.[item.id]||(item.id==='goal'?value?.items?.problem:null)||item.defaultMode]));
export const GOAL_ONLY_QUESTION='현재 프로젝트에서 해결하거나 달성하려는 것은 무엇인가요?';
export const answerKey=answer=>answer.uid+(answer.proposalId?`/${answer.proposalId}`:'');
export const personalQuestion=items=>preparationItems(items).importance==='later'?'이번 프로젝트에서 해결하거나 만들어 보고 싶은 것은 무엇인가요?':'이번 프로젝트에서 해결하거나 만들어 보고 싶은 것은 무엇이고, 왜 그 생각을 했나요?';
// The opening question joins the questions of every included item, keeping the user's combined goal+importance sentence.
export const openingQuestion=items=>{
  if(items?.problem)return FORM_ITEMS.filter(item=>formPreparationItems({items})[item.id]!=='later').map(item=>item.question).join(' ');
  const modes=preparationItems({items}),rest=PREPARATION_ITEMS.filter(item=>!['goal','importance'].includes(item.id)&&modes[item.id]!=='later').map(item=>item.question);
  return [modes.importance==='later'?GOAL_ONLY_QUESTION:OPENING_QUESTION,...rest].join(' ');
};
// Composed questions are translated sentence by sentence.
export const translateQuestion=(question,t)=>String(question||'').split(/(?<=\?)\s+/).map(part=>t(part)).join(' ');
// Long composed questions read better as the main question plus a short list of follow-up questions.
export const questionMarkup=(question,t,esc)=>{const [main,...more]=String(question||'').split(/(?<=\?)\s+/).filter(Boolean).map(part=>esc(t(part)));return `<span class="question-main">${main||''}</span>${more.length?`<ul class="question-more">${more.map(part=>`<li>${part}</li>`).join('')}</ul>`:''}`;};

// The legacy span editor remains readable; new preparations use explicit fields, without automatic classification.
export const FORM_SCHEMA='problem-form-v1';
export const AGENDA_SCHEMA='agenda-form-v1';
export const FORM_ITEMS=[
  {id:'problem',label:'해결하려는 문제',question:'어떤 문제를 해결하고 싶나요?',hint:'언제, 어디서, 누가 겪는 문제인지 적어 주세요.',type:'problem',relation:'identifies_problem',defaultMode:'required',locked:true},
  {id:'importance',label:'해결이 필요한 이유',question:'이 문제로 어떤 불편이나 피해가 생기나요?',hint:'예: 같은 논의를 반복해 회의가 길어지고, 팀장이 결정 부담을 떠안아요.',type:'claim',relation:'motivated_by',defaultMode:'required'},
  {id:'effect',label:'기대효과',question:'해결되면 누구에게 무엇이 달라지나요?',hint:'예: 팀원 모두가 빠진 논의를 확인하고, 결정에 걸리는 시간을 줄일 수 있어요.',type:'expected_effect',relation:'expects_effect',defaultMode:'required'},
  {...PREPARATION_ITEMS[2],type:'solution'},
  {...PREPARATION_ITEMS[3],type:'reference',relation:'cites'}
];
export const AGENDA_ITEMS=[...FORM_ITEMS, {...PREPARATION_ITEMS[0],type:'problem'},{id:'memo',label:'논의할 내용',question:'이 메모에서 이어서 이야기할 내용은 무엇인가요?',hint:'메모와 관련해 검토한 생각이나 다음에 할 일을 적어 주세요.',type:'memo',relation:'follows_up'}];
export const isPreparationSchema=schema=>schema==='purpose-v1'||schema===FORM_SCHEMA||schema===AGENDA_SCHEMA;
export const preparationDefinition=schema=>schema===AGENDA_SCHEMA?AGENDA_ITEMS:schema===FORM_SCHEMA?FORM_ITEMS:PREPARATION_ITEMS;
export const formPreparationItems=value=>Object.fromEntries(FORM_ITEMS.map(item=>[item.id,item.locked?'required':value?.items?.[item.id]||item.defaultMode]));
export function missingPreparation(preparation,raw,requirements){
  if(!isPreparationSchema(preparation?.schema))return [];
  if(preparation.schema===AGENDA_SCHEMA)return AGENDA_ITEMS.filter(item=>requirements?.items?.[item.id]==='required'&&!preparation.spans.some(span=>span.label===item.id&&raw.slice(span.start,span.end).trim()));
  const form=preparation.schema===FORM_SCHEMA||requirements?.items?.problem,items=form?FORM_ITEMS:PREPARATION_ITEMS,modes=(form?formPreparationItems:preparationItems)(requirements);
  return items.filter(item=>modes[item.id]==='required'&&!preparation.spans.some(span=>(span.label===item.id||preparation.schema==='purpose-v1'&&item.id==='problem'&&span.label==='goal')&&raw.slice(span.start,span.end).trim()));
}
