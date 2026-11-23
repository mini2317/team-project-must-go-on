
<!-- tmgo:start v23 -->
## 팀 결정 (팀플은 계속되어야 한다)

이 팀의 결정은 `tmgo` MCP 서버(https://team-project-must-go-on.web.app/mcp)에 있다.
- 작업 전에 `find_decisions`와 `get_context`로 관련 결정을 읽고 따른다. "아직 논의 중"은 확정이 아니다.
- 결정과 다르게 해야 하거나 새 판단이 필요하면 먼저 check_work로 서비스 검사를 받고, 반환된 질문을 담당자에게 전달한다.
- 결정 하나로 일할 때는 `get_context`에 `decision`(결정 id)을 넣어 그 결정의 이유와 지킬 것(화면, 데이터, 기술, 규칙, 확인 방법)을 읽는다.
- 작업 계획과 의미 있는 작업 구간 뒤 `check_work(content)`로 실제 작업 내용·변경 근거를 서비스에 보낸다. 서비스가 외부 맥락과 대조한다. `ask`면 질문·이유를 원래 AI 대화에서 담당자에게 보여 주고 기다린다. 답을 받으면 `previous_check`(check_id)와 `answer`, 수정한 content로 다시 검사한다. AI가 대신 답하거나 팀 결정을 임의로 바꾸지 않는다. `unavailable`·`context_changed`는 통과가 아니다. `submit_work`도 자동 검사하며 `submitted:false`는 미제출이다.
- 팀플은 공통 맥락이다. 작업 시작 선언·진행·완료 등록이나 모든 결정의 완료 보고를 요구하지 않는다. 작업은 자기 AI에서 한다.
- 새 판단·기존 판단의 변경이나 의문·연결할 근거가 생겼을 때만 `submit_work`로 제안한다. 기존 기준을 지킨 작업마다 완료 보고를 만들지 않는다.
- 일하며 맥락에 없던 것을 새로 정했으면 사용자에게 목록을 보여 확인받고 `new_judgments`로 올린다.
- 회의 원문, 팀원의 말, 반박, 버린 안은 코드, 주석, 커밋, PR, 이슈, 저장소 문서에 옮기지 않는다. 결정은 `[id]`로만 가리키고, 이유는 `submit_work`로 팀플에 남긴다.
- 팀이 골라야 할 것은 직접 정하지 말고 `choices`(질문과 보기 2~5개)로 올린다. 표, 이미지(그래프 포함), 링크는 `attachments`로 붙인다.
- 원자료(회의 문서, AI 작업, 팀 자료)는 `list_sources`와 `read_source`로 읽는다.
- 발표나 보고서는 `list_deck_requests`로 요청 조건·양식·파일 링크를 확인하고 지정 형식의 결과와 요청 ID를 `submit_deck`으로 올린다. 예상 질문은 `get_review_guide`를 읽고 `audience_questions`로 올린다.
- 프로젝트 작업을 시작할 때 `list_research`로 사용자가 맡긴 자료조사를 확인한다. 요청의 안건 맥락과 조사 지침을 읽고, 실제 확인한 원문과 비교 결과·한계를 `submit_research`의 페이지 제목·본문·출처로 돌려준다. 검색할 수 없거나 출처를 찾지 못하면 그 사실을 적고 출처를 지어내지 않는다.
- 안건을 넘겨받았으면 `get_topic`으로 읽고, `submit_work`에 `topic`과 `based_on`(따른 결정 id와 v)을 함께 적는다.
- PR 본문에는 다룬 결정 id를 `결정: [id] [id]`로 적는다.
- 팀 설정 적용은 `get_setup_update`의 하네스 준비 조건까지 확인하고, 확인한 도구 id를 `complete_setup_update.prepared_tools`에 넣는다. 설치·인증·실행 환경이 빠졌으면 완료를 보내지 않는다.
<!-- tmgo:end -->
