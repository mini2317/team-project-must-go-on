// 교수 피드백 관점 (2026-11-20, user: "교수 피드백 분석했던 거 토대로 AI한테 넣어라"). Grouped by Claude from the 36 confirmed
// professor comments in DGU OSS course meeting records (wiki/dgu-oss-professor-feedback.md, partial review of 141 candidates).
// They are what those professors kept asking about, not an official rubric. An AI reads them through get_review_guide and
// raises audience questions on this team's map; the team keeps or dismisses them in 예상 질문.
export const REVIEW_THEMES=[
  {id:'need',title:'필요성과 제공 가치',ask:'이 서비스가 왜 필요하고, 사용자에게 새로 주는 가치는 무엇인가?',looks:['해결할 문제','대상 사용자','제공하는 변화','기대효과'],refs:[2,4,9,11,27,28,30,34]},
  {id:'difference',title:'기존 서비스와 차별점',ask:'비슷한 서비스나 선행 기술과 같은 항목으로 비교하면 무엇이 다른가?',looks:['기존과 다른 점','새롭게 제공하는 가치','해결법'],refs:[2,3,4,9,11,13,19,23,24,25,26,27,28,29]},
  {id:'scope',title:'한 학기 범위와 MVP',ask:'이번 학기에 실제로 만드는 핵심은 무엇이고, 뒤로 미룬 것은 무엇인가?',looks:['범위','기능','해결법'],refs:[1,5,6,12,19,20,35,36]},
  {id:'progress',title:'구현 현황과 남은 검증',ask:'계획 대비 무엇을 구현했고, 성능이나 효과는 어떤 수치로 확인했나? 남은 것은 무엇인가?',looks:['기능','확인 방법','확인 기준','확인 결과'],refs:[2,3,4,9,10,13,14,15,30]},
  {id:'design',title:'설계 문서와 코드의 연결',ask:'유스케이스, 시퀀스, 시스템 구성도가 실제 코드와 어떻게 이어지나?',looks:['처리 방식','화면과 흐름','데이터','기술'],refs:[6,7,14,15,16,20,22,25,35]},
  {id:'opensource',title:'오픈소스 활용과 직접 만든 부분',ask:'가져다 쓴 오픈소스와 직접 개발한 부분은 어디까지이고, 출처는 무엇인가?',looks:['기술','기술로 얻는 것'],refs:[7,8,17,21,33]},
  {id:'demo',title:'시연, 배포, 실행 방법',ask:'다른 사람이 설치하고 실행할 수 있나? 무엇을 시연하나?',looks:['기능','기술'],refs:[3,5,7,8,10]},
  {id:'record',title:'협업 기록과 방향 변화',ask:'회의, 이슈, PR에 무엇을 남겼고, 방향이 바뀐 이유를 설명할 수 있나?',looks:['개발 중 이슈','지킬 조건'],refs:[6,8,12,14,32,33,35]},
  {id:'business',title:'사업성과 비용',ask:'운영 비용이나 수익, 실제 사용처에서 쓰일 가능성은 어떤가?',looks:['기대효과','범위'],refs:[11,12,30,31]},
  {id:'chain',title:'대상, 문제, 방법, 효과의 연결',ask:'누구의 어떤 문제를 어떤 방법으로 풀어 어떤 효과를 내는지 한 줄로 이어지나?',looks:['대상 사용자','해결할 문제','해결법','기대효과'],refs:[18,21,28,30,34]}
];
export const themeIds=new Set(REVIEW_THEMES.map(t=>t.id));
export function reviewGuideMarkdown(){
  return ['# 교수 피드백에서 반복된 관점','','동국대 OSS 수업 회의록에 교수 의견으로 기록된 36건을 묶은 것이다(141개 후보 중 확인분, 공식 평가 기준이 아니다). 발표와 질의응답에서 받을 만한 질문을 고를 때 쓴다.','',
    ...REVIEW_THEMES.map(t=>`## ${t.title} (\`${t.id}\`, ${t.refs.length}건)\n- 묻는 것: ${t.ask}\n- 맵에서 볼 곳: ${t.looks.join(', ')}`),'',
    '## 할 일','get_context로 지금 결정을 읽고, 위 관점마다 이 팀의 맵에서 아직 답이 약하거나 빠진 곳을 찾아 발표에서 받을 만한 질문을 만든다. 질문은 이 팀의 실제 결정을 짚어야 하고, 맵에 없는 개념을 끌어오지 않는다. submit_work의 audience_questions에 {question, about(결정 id), theme(관점 id)}로 올린다. 이미 답이 충분한 관점은 건너뛴다.'].join('\n')+'\n';
}
