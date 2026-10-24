# CRISPER 0.1 구현 보고서

- 기준일: 2026-10-23 (Asia/Seoul).
- 목적: 그래프에서 어떤 맥락을 읽고, Jev에 무엇을 묻고, 어떤 조건으로 추천하는지 사람이 읽고 수정한다.
- 문법 선택: **JSON 선언형 DSL**. JSON을 읽은 뒤 허용한 연산과 참조를 검사한다. JavaScript 코드를 실행하는 `eval`은 없다.
- 제품 연결: 메모의 ‘안건 추천’이 실제 프로그램을 실행한다. 기존 구조 기반 빈칸 추천과 맵 연결 제약은 유지한다.

## 1. 문서의 구성

- `version`: 문법 버전. 현재 `1`.
- `id`: 프로그램 이름.
- `why`: 이 규칙을 두는 이유. 실행 조건과 분리한 설명이다.
- `steps`: 위에서 아래로 실행하는 단계 목록.
- `let`: 결과에 이름을 붙인다. 같은 이름 재정의는 금지한다.
- `$이름`: 앞에서 구한 결과를 참조한다.
- `$checks.training.value`: 이름 붙인 판별 결과의 속성을 읽는다.
- `$focus`: 사용자가 선택한 노드의 집합. 해당 노드가 없으면 빈 집합이다.

## 2. 사용할 수 있는 연산

| 연산 | 쓰임 | 표현 예 |
| --- | --- | --- |
| `select` | 노드 집합을 분류/상태/판단으로 거른다 | `{"let":"solutions","select":{"from":"$context","role":"solution","state":"filled"}}` |
| `walk` | 관계 방향과 종류를 따라 주변 맥락을 찾는다 | `{"let":"context","walk":{"from":"$focus","direction":"in","relations":["supports"],"depth":2,"limit":16}}` |
| `union` | 여러 노드 집합을 합치고 ID 중복을 없앤다 | `{"let":"all","union":["$focus","$solutions"]}` |
| `count` | 집합의 노드 수를 구한다 | `{"let":"n","count":"$solutions"}` |
| `judge` | 고른 맥락과 질문들을 한 번에 Jev로 판별한다 | 아래 전체 예제 |
| `plan` | HISTRON 제약에 맞는 노드/연결 추가 계획을 만든다 | `{"let":"proposal","plan":{"mode":"append","from":"$focus","role":"effect"}}` |
| `when` | 조건이 참일 때만 출력한다 | `{"when":{"is":["$checks.training.value",true]},"emit":{…}}` |
| `emit.recommend` | 관련 노드 ID와 함께 질문 후보를 출력한다 | 아래 전체 예제 |
| `emit.plan` | 저장하지 않은 변경 계획을 출력한다 | `{"emit":{"plan":"$proposal"}}` |

- `select.from` 생략: 입력 그래프 전체에서 조회한다.
- `select` 필터: `role`, `state`, `decision`. 필터는 AND로 결합한다.
- `walk.direction`: `in` / `out` / `both`. 시작 노드도 결과에 포함한다.
- `walk.relations` 생략: 관계 종류를 제한하지 않는다. 지정하면 해당 관계만 따른다.
- 복수 노드는 ID 순서로 정렬한다. 순서상 첫 이웃 하나를 임의의 정답으로 고르지 않는다.
- 단일 대상을 요구하는 추천/계획에 복수 노드가 들어오면 `ambiguous` 또는 `blocked`로 남긴다.
- `plan.mode`: `append`, `prepend`, `sibling`, `link`. 실제 허용 관계는 기존 HISTRON/CRISPER 계획 함수로 검사한다.

## 3. 조건과 의미 판별

- 조건: `all`(모두), `any`(하나 이상), `not`(부정), `is`(같음), `gte`/`lte`(숫자 비교), `exists`(노드 존재).
- `judge.context`: Jev에 전달할 노드 집합 이름들.
- `judge.questions`: 이름별 `ask`(판별 질문), `yes`(참 기준), `no`(거짓 기준).
- `judge.threshold`: 프로그램별 판정 경계. 데이터 확보 예제는 `yes: 0.7`, `no: 0.3`. 메모도 `yes: 0.7`, `no: 0.3`을 사용한다. 경계는 아직 서비스 검증셋으로 보정하지 않았다.
- 결과: `{score: 0.96, value: true}` 같은 형태.
- 프로그램의 yes 경계 이상: 참. no 경계 이하: 거짓. 사이 구간: `null`(미판정).
- 실패/잘못된 모델 응답: 해당 판별은 `null`, 실행 추적은 `failed`.
- 미판정은 거짓으로 바꾸지 않는다. `not null`도 `null`이며, 조건 전체가 참일 때만 추천한다.
- 임계값은 이번 구현 선택이다. 점수가 보정된 확률이거나 정확도라는 주장은 하지 않는다.

## 4. 실제 프로그램 예: 학습 데이터 확보 질문

- 파일: [training-data.json](functions/crisper/training-data.json).
- 입력: 선택한 해결법과 공유 판단 그래프.
- 목적: 새 학습이 필요하고, 데이터 확보 계획이 아직 없을 때만 질문한다.

```json
{
  "version": 1,
  "id": "training-data",
  "why": "새 학습이 필요한데 데이터 확보 계획이 없을 때만 묻는다.",
  "steps": [
    {"let":"context", "walk":{
      "from":"$focus", "direction":"both", "depth":2, "limit":16
    }},
    {"let":"solutions", "select":{
      "from":"$context", "role":"solution", "state":"filled"
    }},
    {"let":"materials", "select":{
      "from":"$context", "role":"evidence", "state":"filled"
    }},
    {"let":"checks", "judge":{
      "context":["$focus","$solutions","$materials"],
      "threshold":{"yes":0.7,"no":0.3},
      "questions":{
        "training":{
          "ask":"이 해결법에 새 모델 학습이나 미세 조정이 필요한가?",
          "yes":"새 학습 또는 미세 조정 계획이 명시되어 있다.",
          "no":"사전학습 모델의 추론만 사용하거나 학습이 불필요하다."
        },
        "dataPlan":{
          "ask":"이 해결법의 데이터 확보 방법이 이미 기록되어 있는가?",
          "yes":"수집 출처나 확보 방법 등 실행할 계획이 있다.",
          "no":"필요성만 언급하거나 구체적인 확보 계획이 없다."
        }
      }
    }},
    {"when":{"all":[
      {"is":["$checks.training.value",true]},
      {"is":["$checks.dataPlan.value",false]}
    ]}, "emit":{"recommend":{
      "id":"collect-training-data", "topic":"evidence", "role":"evidence",
      "target":"$focus",
      "question":"모델 학습에 필요한 데이터를 어디서, 어떻게 확보할까요?",
      "because":["$focus","$solutions","$materials"],
      "score":"$checks.training.score"
    }}}
  ]
}
```

- 위 코드는 읽기 쉽게 설명 문구를 줄인 예다. 실행 파일에는 더 자세한 질문/기준을 둔다.
- `topic`은 추천할 논의 종류, `role`은 그 논의가 다룰 노드 분류다.
- `targetId`와 `contextIds`로 어느 노드를 보고 추천했는지 연결할 수 있다.
- `question`은 프로그램에 쓴 질문을 그대로 출력한다. 모델에 임의의 질문 문장을 생성시키지 않는다.

## 5. 실제 Jev 호출 결과

- 아래는 최초 D152 구현 당시의 호출 이력이다. 후속 영어 메모 지시/0.7 경계의 성능을 재측정한 결과는 아니다.

- 모델: `jev-1.13.0`.
- 작성자가 만든 한국어 합성 사례 4개, 사례마다 1회 호출/2개 판별.
- 운영 사용자 데이터는 보내지 않았다. 독립 라벨 평가나 일반 성능 측정은 아니다.

| 사례 | 학습 필요 점수 | 확보 계획 존재 점수 | 프로그램 결과 |
| --- | ---: | ---: | --- |
| 직접 학습, 확보 계획 없음 | 0.96 | 0.05 | 데이터 확보 질문 1개 |
| 사전학습 모델 추론만 사용 | 0.05 | 0.09 | 추천 없음 |
| 직접 학습, 확보 계획 있음 | 0.96 | 0.94 | 중복 추천 없음 |
| 학습/추론 방식을 아직 미결정 | 0.36 | 0.06 | 미판정, 추천 없음 |

- 별도 메모 사례: ‘공개 수어 데이터를 어디서 확보할지 조사해야 한다’에서 최종 근거 후보 1개(0.57)를 추천했다.
- 처음의 ‘관련 있는가’ 기준은 3개 후보를 냈다. ‘이번 메모가 직접 요구하는가’로 기준을 좁혔다.
- 중간 실행의 0.7 경계에서는 근거도 미판정이어서, 메모는 기존 0.5 경계를 유지했다. 문구/경계를 바꾼 한 사례의 개발 확인이며 일반적인 개선 효과로 주장하지 않는다.

## 6. 실행 경로를 확인하는 방법

- `runProgram()` 반환값: `program`, `outputs`, `trace`.
- 단계별 추적: 연산, 변수 이름, 읽은 노드 ID, 잘림 여부, 판별 점수/값, 조건 결과.
- 상태: `ok`, `skipped`, `uncertain`, `failed`, `blocked`, `ambiguous`.
- 예: `walk → select → select → judge(training=true, dataPlan=false) → emit(condition=true)`.
- 추적 결과는 반환하며 DB에 자동 저장하지 않는다.
- 메모 추천 응답도 같은 실행 추적을 반환한다. 전용 추적 UI는 이번에 추가하지 않았다.

## 7. 제품에 연결한 곳

- 메모 추천: [memo-discussions.json](functions/crisper/memo-discussions.json).
- 메모 주변 2단계/최대 9개 노드를 조회한다.
- 문제, 불편/피해, 해결법, 기대효과, 근거, 자유 논의의 6개 필요성을 한 Jev 요청으로 판별한다.
- 참으로 나온 후보를 점수순 최대 3개 제안하고, 사용자가 논의 종류를 고른다.
- `training-data`는 실행 가능한 예제/검증 프로그램이다. 일반 안건 덱에 자동 실행하도록 연결하지 않았다.
- 기존 빈칸 패턴은 `session-definition.json`의 `crisper.rules`를 계속 사용한다. 모든 구조 규칙을 새 단계 문법으로 다시 쓰지는 않았다.

## 8. role / type 통합과 UI 변경

- 노드의 분류 필드는 **`role` 하나**로 통합했다.
- HISTRON과 새 그래프 노드의 `type`을 제거했다. `claim`, `reference`, `expected_effect`라는 중복 상위 분류를 쓰지 않는다.
- `kind`는 카드 형태/가노드 같은 UI 구조 구분이다. 파일의 MIME `type`, Jev 응답 `type`, 프로젝트 종류는 별개다.
- 자료 탭 이미지 클릭: 편집기를 바로 열고 이름/자르기/크기/교체를 저장한다. 프로젝트 팀원 권한을 유지한다.
- 완료 회의 기록의 이미지는 계속 읽기 전용이다.
- 선택한 노드가 없으면 속성 패널 자체를 숨겨 캔버스에 공간을 돌려준다.
- 첫 논의: 각자 준비 → 함께 비교 → 결정 이어가기 안내와 첫 필수 질문을 보여준다.
- 개인 준비: 한 가지 제안부터 쓰도록 설명한다. 기존 복수 제안/답변/회의 기능은 유지한다.
- 근거: 준비 범위의 필수/권장/제외 선택에서 뺐다. 답변별 자유 첨부는 유지하며 서버에서도 첫 준비의 필수 조건으로 삼지 않는다.

## 9. 실행 경계와 남은 일

- 프로그램은 읽기와 변경 **계획**만 만든다. DB 변경/팀 판단 확정은 하지 않는다.
- 저장은 기존 Functions의 인증, 멤버십, 권한, revision 검사를 유지한다.
- 모델 호출 주소/모델/키는 서버 어댑터가 고정한다. 프로그램과 브라우저에 비밀키를 넣지 않는다.
- 알 수 없는 연산/필드, 없는 변수, 전방 참조, 프로토타입 경로를 거부한다.
- 최대 32단계, 탐색 깊이 4, 선택 집합 32개, 판별 맥락 32개, 프로그램당 judge 4회로 제한한다.
- 재시도는 자동 수행하지 않는다. 프로그램 작성자는 조회 범위/판별 기준/임계값을 명시해야 한다.
- 전체 KINEXIN 진행 엔진, 범용 텍스트 문법, 사용자 프로그램 업로드/실행 UI는 만들지 않았다.
- 목표 관련성/미해결 정도/선행 필요성을 합쳐 최선의 안건을 고르는 순위 정책은 아직 검증하지 않았다.
- 기술/선택 이유/차별점/플로우/검증 종류는 HISTRON에 추가했고, 도메인별 가노드를 사용한다. 모든 분야의 규칙까지 정의한 것은 아니다.

## 10. 파일과 검증

- 실행기/검사: [crisper-program.mjs](functions/crisper-program.mjs).
- 구조/계획 원시 연산: [crisper.mjs](functions/crisper.mjs).
- Jev 서버 어댑터: [crisper-jev.mjs](functions/crisper-jev.mjs).
- 제품 연결: [memo-suggestions.mjs](functions/memo-suggestions.mjs).
- 검사: `npm run check`, `npm test` 181건, `npm run test:functions` 38건 통과.
- 브라우저: 첫 준비 안내/근거 선택 제거, 이미지 편집 저장, 미선택 패널 숨김 확인.

- 2026-10-23 후속: [CRISPER 문제점과 개선 보고서](CRISPER-REVIEW.md). 잘린 집합의 부재 판정/의미 판별을 미판정으로 처리하고, 실제 메모 질문의 지시와 기준은 영어로 정리했다.

## 11. 기술별 질문 연결 (2026-10-24)

- 프로그램: `functions/crisper/technology-questions.json`. 선택 기술에서 양방향 깊이 3, 최대 16개 노드를 읽는다.
- 서버: `discussion-suggestions.mjs`에서 선택 해결법의 문제·이유·기술·선택 이유·제약조건으로 맥락을 제한한다. 공유 기술을 쓰더라도 다른 해결법의 선택 이유는 섞지 않는다.
- 영어 판별: 학습/미세조정 여부, 데이터 확보 계획 유무, 기존 기술 재사용 여부, 추가 가치 설명 유무. 각각 0.7 이상 참/0.3 이하 거짓, 중간은 미판정이다.
- 학습 계획은 있으나 데이터 계획이 없으면 데이터 확보 질문, 재사용하지만 추가 가치가 없으면 기여 질문을 카드로 제안한다. 자동 팀 판단이나 최선의 질문 순위는 아니다.
- 맵·워크보드 버전과 모델 호출 전후 그래프를 재검사한다. 회의 종료나 맵/조건 변경 뒤에는 이전 추천을 재사용하지 않는다. 800자를 넘는 노드/과도한 맥락은 자동 축약하지 않고 검토를 요청한다.
- 실제 서버 Jev 어댑터에 연결했다. 이번 자동 검사는 가짜 응답으로 흐름·격리·권한·미판정을 검증했으며 실제 의미 정확도 향상은 측정하지 않았다.
