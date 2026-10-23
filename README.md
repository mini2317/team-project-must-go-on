# 팀플은 계속되어야 한다

[운영 사이트](https://team-project-must-go-on.web.app/)

팀이 무엇을, 왜 만들지 정하는 과정을 돕는 서비스입니다. 세션마다 미리 설계한 질문에 팀원이 각자 준비하고, 얼굴을 보고 회의하며 판단을 기록하면, 그 판단이 아이디어 맵(판단 그래프)으로 이어집니다. 맵의 빈 곳은 다음 안건으로 제안됩니다.

## 지금 되는 것

- Google 로그인, 연락처 온보딩(이름 필수, Gmail·GitHub·전화번호·학번은 선택, 항목별 공개 선택), 프로젝트 만들기·초대(링크·코드·QR)·참여·내보내기·소유권 넘기기
- 문제 정의 세션: 준비 범위(필수·권장) → 개인 준비 → 회의(채택·보류·제외, 노드 수정·채우기·지우기, 메모) → 마무리 → 다음 안건
- 다음 안건은 맵의 구멍 모양으로 고르는 서브 세션입니다(해결 방향 잇기, 기대효과 확인, 다리 놓기, 필요성 확인, 보류한 판단 다시 보기). 메모는 Jev 추천을 받아 사용자가 논의 종류를 골라 안건으로 넣을 수 있습니다.
- 준비에서 이어질 노드 확인과 맵 미리보기, 해법 여러 개, 자료는 글·링크·인용문·파일(10MB, 팀원만 받기)
- 아이디어 맵(노드 추가, 연결 바꾸기·끊기, 맵 변경 기록), 회의 기록(노드·회의록·마크다운 보고서), 팀, 설정(한국어·English·中文·日本語)

프로젝트·논의 데이터 변경은 인증·멤버십·권한을 검사하는 Firebase Functions를 거칩니다. 브라우저가 Firestore에 직접 쓰지 않습니다. 파일 업로드는 Storage 보안 규칙으로 검증합니다.

- **HISTRON** (`functions/histron/`): 노드 종류별 이름·연결·배치 방향·아이콘·색·선택 패널을 정의합니다. `role`은 문제·불편·해결법 같은 논증 역할이고, `type`은 claim·reference 같은 상위 분류입니다. 현재 구조 규칙은 role을 기준으로 동작합니다.
- **KINEXIN**: 논의의 질문·준비 범위·출력·진행 조건을 정의하려는 스키마 이름입니다. 현재 질문과 서브 논의는 `functions/session-definition.json`에 있으며 별도 KINEXIN 파일이나 전체 진행 엔진으로 분리하지 않았습니다.
- **CRISPER** (`functions/crisper.mjs`): JSON 규칙으로 그래프를 조회하고 빈칸 패턴과 연결 계획을 검사합니다. 안건 추천(`agendas.mjs`), 맵 편집 계획(`preparation-graph.mjs`에서 재노출), 서버 `map.add` 검증에서 실제로 사용합니다. 의미·중요도에 대한 모델 판단은 별도입니다.

HISTRON의 `placement`는 화살표의 도착 노드를 출발 노드의 어느 쪽에 둘지 지정합니다. 값은 `right`·`left`·`up`·`down`이며, 생략하면 `right`입니다. 예를 들어 해결법의 `"placement": {"effect": "right", "problem": "down"}`은 기대효과는 오른쪽, 파생 문제는 아래쪽에 배치합니다. 자동 정렬과 선의 접점에 적용하며 수동 드래그 위치를 우선합니다. 여러 연결의 배치 조건이 충돌하면 자동 배치는 가능한 범위에서 정렬합니다.

## 폴더

| 폴더 | 내용 |
| --- | --- |
| `public/` | 브라우저 앱(화면, 번역 `locales/`) |
| `functions/` | Firebase Functions: 권한 검사와 모든 데이터 변경, 브라우저와 함께 쓰는 그래프 규칙, 세션 정의(`session-definition.json`) |
| `firebase/` | Firestore·Storage 보안 규칙, 인덱스, Storage CORS, 웹 설정 예시 |
| `tests/` | 단위 검사와 에뮬레이터 통합 검사 |
| `scripts/` | 빌드·로컬 서버·설정 읽기 |

## 실행과 검증

Node.js 24.12 이상과 에뮬레이터용 Java 21을 사용합니다.

```sh
npm ci
npm ci --prefix functions
npm run check
npm test
```

로컬에서는 Firebase 에뮬레이터와 가상 계정으로 실행합니다. 실제 계정과 데이터와는 분리됩니다.

```sh
npm run emulators
# 다른 터미널
npm run start:emulator
# 에뮬레이터가 켜진 상태에서
npm run test:functions
```

로컬 주소는 `http://localhost:4317/`입니다. `demo-teamflow`의 Auth·Functions·Firestore·Storage에 연결하며 실제 Firebase 설정 없이 가상 계정으로 사용할 수 있습니다.

실제 프로젝트에 연결하려면 `firebase/firebase.config.example.json`을 루트 `firebase.config.json`으로 복사해 웹 앱 설정 네 항목을 채웁니다. Firebase Auth에서 Google 로그인을 활성화하고 로컬/운영 도메인을 승인 도메인에 등록합니다. 설정 파일은 Git에서 제외됩니다. 서버 키는 이 파일에 넣지 않습니다. 메모의 실제 Jev 추천을 사용할 때만 서버의 `TYPESAFE_API_KEY` secret이 필요합니다.

## 배포

`npm run deploy:workspace`가 production 빌드 뒤 Functions·Firestore 규칙·Storage 규칙·Hosting을 게시합니다. 자신의 Firebase 프로젝트에 배포할 때는 `.firebaserc`의 프로젝트 ID와 Hosting target `app`을 먼저 변경합니다. 게시 파일에는 브라우저용 공개 Firebase 설정 네 항목만 들어가며, 서버 키·원자료·사용자 데이터는 들어가지 않습니다. `firebase.config.json`은 Git에 넣지 않습니다.

## 이전 목업

로그인 없이 브라우저에만 저장하던 GitHub Pages 목업과 차별성 검토 체험은 2026-10-22에 내렸습니다. 그 버전은 태그 `v0.1.0-mockup`과 Git 이력에 남아 있습니다.
