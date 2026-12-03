
<!-- tmgo:start v35 -->
- 대화를 시작하면 먼저 tmgo 도구(`get_context` 등)가 보이는지 확인한다. 보이지 않으면 설치 상태부터 확인한다. Claude Code는 `claude plugin list`에서 `tmgo@tmgo`가 enabled인지 보고, 없으면 사용자에게 알린 뒤 `claude plugin install tmgo@tmgo --scope project`로 설치한다. Codex는 `codex plugin list --marketplace tmgo-codex`, Antigravity는 `.agents/plugins/tmgo`가 있는지 확인한다. 설치한 도구는 새 대화에서만 보이므로 이 폴더에서 새 대화를 열라고 안내하고, 그 전까지는 `.tmgo/context` 사본만 읽고 서비스에 올리지 않는다.
- AI 연결 탭의 폴더 연결 관리에서 사용자가 확인한 프로젝트 폴더만 사용한다. 실행한 폴더나 마지막으로 연 프로젝트로 연결을 추측하지 않는다. 연결이 바뀌면 새 AI 대화를 연다.
## 팀 결정 (팀고(TMGO))

이 팀의 결정은 이 저장소의 `.tmgo/context`(로컬 사본)에 있다. 사본은 대화를 열 때 바뀐 파일만 받는다. `tmgo` MCP 서버(https://team-project-must-go-on.web.app/mcp)는 서비스에 올리기와 요청 읽기에 쓴다.
- 작업 전에 `.tmgo/context/index.md`부터 읽고, 다른 AI가 어디까지 했는지는 `.tmgo/context/wiki/`(작업 위키)와 `log.md`에서 읽고, 할 일과 관련된 결정을 사본에서 찾아 따른다. 사본이 없으면 `get_context`로 읽는다. "아직 논의 중"은 확정이 아니다.
- 근거가 되는 결정이 있으면 따른다. 결정과 다르게 해야 하면 변경 전에 원래 AI 대화에서 관련 결정과 이유를 보여 주고 실제 답을 기다린다. 근거가 되는 결정이 없는 것은 중요도를 따지지 않고 전부 질의 대상이다. 사용자에게 보여 주고 확인받아 `new_judgments`로 올린다. 이미 정한 일은 다시 묻지 않는다.
- 결정 하나로 일할 때는 `.tmgo/context/decisions/<id>.md`(사본이 없으면 `get_context`에 `decision`)에서 그 결정의 이유와 지킬 것(화면, 데이터, 기술, 규칙, 확인 방법)을 읽는다.
- 작업 전 `get_team_setup`과 준비된 `.tmgo/team-skills/` 또는 `team-skills/`의 관련 SKILL.md를 읽고 필요한 도구·참고 자료를 사용한다. 파일·실행 환경이 빠진 스킬을 적용했다고 보고하지 않는다.
- 계획과 변경을 현재 팀 기준에 직접 대조하고 실제 검증을 실행한 결과를 확인한다. 담당자 한 명의 답을 팀 전체의 합의로 바꾸지 않는다. 확인된 결정은 작성자 표시와 함께 즉시 맥락에 반영하고 팀은 논의에서 재확인한다.
- 팀플은 공통 맥락이다. 작업 시작 선언·진행·완료 등록이나 모든 결정의 완료 보고를 요구하지 않는다. 작업은 자기 AI에서 한다.
- 작업이 무엇의 상태를 바꿨으면(구현, 실험, 조사 결과, 남은 한계) 끝날 때 `update_work_page`로 그 주제의 작업 페이지를 지금 상태 전체로 고쳐 쓴다(LLM Wiki). 먼저 사본의 `wiki/`나 `read_work_page`로 읽고 그 revision을 `base_revision`에 넣는다. 같은 주제는 새 페이지를 만들지 않는다. 확인한 것(실행한 검사와 결과)과 확인하지 못한 것을 나눠 쓰고, 실행하지 않은 검사를 했다고 쓰지 않는다. 결정은 여기 쓰지 않고 사용자 확인 뒤 `submit_work`로만 올린다.
- 사용자에게 먼저 물어 실제 답변을 받으면 별도 업로드 지시 없이 `submit_work`로 반영한다. `confirmation`에 실제 답변, `request_id`에 24자리 hex를 담고 재시도는 같은 입력과 id를 쓴다. 답변 전 질문·추측·작업 로그를 자동으로 올리지 않는다. 기존 기준을 지킨 작업마다 완료 보고를 만들지 않는다.
- 회의 원문, 팀원의 말, 반박, 버린 안은 코드, 주석, 커밋, PR, 이슈, 저장소 문서에 옮기지 않는다. 결정은 `[id]`로만 가리키고, 이유는 `submit_work`로 팀플에 남긴다.
- 결정이 없거나 다르면 원래 사용자와 먼저 이야기하고 확인된 결정만 `new_judgments`나 `claims`(refines/changes/replaces)로 올린다. 표, 이미지(그래프 포함), 링크는 `attachments`로 붙인다.
- 원자료(회의 문서, AI 작업, 팀 자료)는 사본의 `sources/`에서, 사본이 없으면 `list_sources`와 `read_source`로 읽는다.
- 발표나 보고서는 `list_deck_requests`로 요청 조건·양식·파일 링크를 확인하고 지정 형식의 결과와 요청 ID를 `submit_deck`으로 올린다. 예상 질문은 `get_review_guide`를 읽고 `audience_questions`로 올린다.
- 프로젝트 작업을 시작할 때 `list_research`로 사용자가 맡긴 자료조사를 확인한다. 요청의 안건 맥락과 조사 지침을 읽고, 실제 확인한 원문과 비교 결과·한계를 `submit_research`의 페이지 제목·본문·출처로 돌려준다. 검색할 수 없거나 출처를 찾지 못하면 그 사실을 적고 출처를 지어내지 않는다.
- 안건을 넘겨받았으면 `get_topic`으로 읽고, `submit_work`에 `topic`과 `based_on`(따른 결정 id와 v)을 함께 적는다.
- 팀 설정 적용은 `get_setup_update`의 선택한 스킬 파일과 하네스 준비 조건까지 확인하고, 기본 team-decisions와 모두 확인한 도구 id를 `complete_setup_update.prepared_tools`에 넣는다. 설치·인증·실행 환경이 빠졌으면 완료를 보내지 않는다.
- 연결 프로그램은 프로젝트 연결과 요청 전달만 맡는다. 파일 읽기와 제작, 양식 준비와 결과 제출은 AI 도구가 사용자 설정 및 허용 범위 안에서 수행한다. request와 run으로 요청을 읽고 submit_deck 등 해당 도구로 직접 제출한다. 파일 자동 업로드와 --submit 명령은 사용하지 않는다.
<!-- tmgo:end -->
