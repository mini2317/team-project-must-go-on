// Session definition is hardcoded here for now (question, preparation items, modes, question rule).
// It is the first candidate to move into a DSL/JSON session file; see wiki/graph-dsl.md.
export const OPENING_QUESTION='현재 프로젝트에서 해결하거나 달성하려는 것은 무엇이며, 왜 그것이 중요하다고 생각하나요?';
export const PROJECT_TYPES = [
  {id:'game',label:'게임',description:'플레이어에게 줄 재미를 구상해요.',question:OPENING_QUESTION},
  {id:'problem-solving',label:'문제 해결',description:'사용자가 겪는 불편을 해결해요.',question:OPENING_QUESTION}
];
export const projectKind = id => PROJECT_TYPES.find(type=>type.id===id)||null;

export const PREPARATION_ITEMS=[
  {id:'goal',label:'해결·달성하려는 것',question:'무엇을 해결하거나 달성하려는 건가요?',reason:'프로젝트에서 하려는 일을 구체화하려고 필요해요.',relation:'describes_goal',defaultMode:'required',locked:true},
  {id:'importance',label:'중요한 이유',question:'왜 그것이 중요하다고 생각하나요?',reason:'이 방향을 선택할 이유를 살펴보려고 필요해요.',relation:'has_importance',defaultMode:'required'},
  {id:'solution',label:'해결법',question:'어떤 방법으로 해결하거나 달성할 수 있나요?',reason:'방향을 실행할 방법을 검토하려고 필요해요.',relation:'has_solution',defaultMode:'later'},
  {id:'evidence',label:'자료',question:'이 방향이나 해결법을 뒷받침하는 자료가 있나요?',reason:'판단을 뒷받침할 자료를 살펴보려고 필요해요.',relation:'has_material',defaultMode:'later'}
];
export const PREPARATION_MODES=[{id:'required',symbol:'✓',icon:'check',label:'필수',description:'빠져 있으면 다음으로 넘어갈 때 한 번 알려 줘요.'},{id:'optional',symbol:'△',icon:'triangle',label:'권장',description:'적으면 좋지만 따로 알려 주지 않아요.'},{id:'later',symbol:'×',icon:'close',label:'요청하지 않음',description:'이번 준비에서는 묻지 않아요.'}];
// Locked items are always required; older saved values are read as required without rewriting them.
export const preparationItems=value=>Object.fromEntries(PREPARATION_ITEMS.map(item=>[item.id,item.locked?'required':value?.items?.[item.id]||item.defaultMode]));
export const GOAL_ONLY_QUESTION='현재 프로젝트에서 해결하거나 달성하려는 것은 무엇인가요?';
export const answerKey=answer=>answer.uid+(answer.proposalId?`/${answer.proposalId}`:'');
export const personalQuestion=items=>preparationItems(items).importance==='later'?'이번 프로젝트에서 해결하거나 만들어 보고 싶은 것은 무엇인가요?':'이번 프로젝트에서 해결하거나 만들어 보고 싶은 것은 무엇이고, 왜 그 생각을 했나요?';
// The opening question joins the questions of every included item, keeping the user's combined goal+importance sentence.
export const openingQuestion=items=>{
  const modes=preparationItems({items}),rest=PREPARATION_ITEMS.filter(item=>!['goal','importance'].includes(item.id)&&modes[item.id]!=='later').map(item=>item.question);
  return [modes.importance==='later'?GOAL_ONLY_QUESTION:OPENING_QUESTION,...rest].join(' ');
};
// Composed questions are translated sentence by sentence.
export const translateQuestion=(question,t)=>String(question||'').split(/(?<=\?)\s+/).map(part=>t(part)).join(' ');
// Long composed questions read better as the main question plus a short list of follow-up questions.
export const questionMarkup=(question,t,esc)=>{const [main,...more]=String(question||'').split(/(?<=\?)\s+/).filter(Boolean).map(part=>esc(t(part)));return `<span class="question-main">${main||''}</span>${more.length?`<ul class="question-more">${more.map(part=>`<li>${part}</li>`).join('')}</ul>`:''}`;};
