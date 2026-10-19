export const PROJECT_TYPES = [
  {id:'game',label:'게임',description:'플레이어에게 줄 재미를 구상해요.',question:'플레이어에게 어떤 재미와 경험을 주는 게임을 만들고 싶나요?'},
  {id:'problem-solving',label:'문제 해결',description:'사용자가 겪는 불편을 해결해요.',question:'누가 어떤 상황에서 겪는 불편을 해결하고 싶나요?'}
];
export const projectKind = id => PROJECT_TYPES.find(type=>type.id===id)||null;
