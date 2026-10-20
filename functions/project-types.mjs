export const OPENING_QUESTION='현재 프로젝트에서 해결하거나 달성하려는 것은 무엇이며, 왜 그것이 중요하다고 생각하나요?';
export const PROJECT_TYPES = [
  {id:'game',label:'게임',description:'플레이어에게 줄 재미를 구상해요.',question:OPENING_QUESTION},
  {id:'problem-solving',label:'문제 해결',description:'사용자가 겪는 불편을 해결해요.',question:OPENING_QUESTION}
];
export const projectKind = id => PROJECT_TYPES.find(type=>type.id===id)||null;
