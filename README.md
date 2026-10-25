# 팀플은 계속되어야 한다

[운영 사이트](https://team-project-must-go-on.web.app/)

팀이 무엇을, 왜 만들지 정하는 과정을 돕는 서비스입니다. 세션마다 미리 설계한 질문에 팀원이 각자 준비하고, 얼굴을 보고 회의하며 판단을 기록하면, 그 판단이 아이디어 맵(판단 그래프)으로 이어집니다. 맵의 빈 곳은 다음 안건으로 제안됩니다.

## 지금 되는 것

- Google 로그인, 연락처 온보딩(이름 필수, Gmail·GitHub·전화번호·학번은 선택, 항목별 공개 선택), 프로젝트 만들기·초대(링크·코드·QR)·참여·내보내기·소유권 넘기기
- 문제정의: 한 안에 문제 하나와 여러 해결법·기대효과를 준비하고 복수 채택합니다. 문제 → 해결법, 문제 → 기대효과로 연결하며, 회의를 마친 뒤 맵에 반영합니다.
- 문제정의와 해결법 구체화는 다시 진행할 수 있습니다. 해결법별 기술·선택 이유·차별점·사용자 플로우를 구체화하고, 해결법별 효과는 선택 입력이며, 기존 기술·플로우·기대효과는 골라 재사용합니다. 문제·효과·기술 노드에서 검증 안건을 담을 수 있습니다. 메모는 Jev 추천으로 논의 종류를 고릅니다.
- 맵에서 노드를 골라 근거를 직접 적거나 자료실의 기존 출처를 검색해 가져옵니다. 문제를 선택한 이유는 별도 노드 대신 근거의 설명에 적습니다. 첨부 없이 설명만 저장할 수도 있습니다. 자료는 설명·링크·인용문·이미지·파일(10MB)을 독립적으로 저장합니다. 설명과 자료 성격은 선택입니다. Jev가 입력한 설명과 첨부 정보를 바탕으로 성격을 제안하고, 작은 라벨에서 직접 고칠 수 있습니다. 자동 분류는 현재 브라우저에서 끄고 켤 수 있으며, 수동 분류와 완료 기록을 덮어쓰지 않습니다. 자료실에서 분류와 각 사용처를 확인합니다. 이전 회의 기록은 당시 첨부를 보존합니다.
- 일정에서 마감과 기타 제약조건을 관리합니다. 슬라이드에서는 제목을 직접 고치고, 실제 노드를 끌어 넣고 빼며 발표·보고서의 순서를 구성합니다. 구성은 자동 저장되며 같은 화면의 프롬프트 보기에서 PPT·보고서용 지시문을 복사합니다. 선택한 내용·출처·보류 상태를 유지하며 발표 파일이나 보고서 본문을 자동 생성하지는 않습니다.
- 아이디어 맵(노드 추가, 연결 바꾸기·끊기, 노드 내부 근거), 별도 자료실의 목록·상세·사용처, 회의 기록(노드·회의록·마크다운 보고서), 팀 관리와 초대를 합친 설정(한국어·English·中文·日本語)

프로젝트·논의 데이터 변경은 인증·멤버십·권한을 검사하는 Firebase Functions를 거칩니다. 브라우저가 Firestore에 직접 쓰지 않습니다. 파일 업로드는 Storage 보안 규칙으로 검증합니다.

- **HISTRON** (`functions/histron/`): 노드 종류별 이름·연결·배치 방향·아이콘·색·선택 패널을 정의합니다. 노드 분류는 `role` 하나를 사용합니다. 기존 상위 `type` 분류는 제거했습니다.
- **KINEXIN** (`functions/kinexin.json`): 두 메인 논의와 검증 서브의 질문 묶음·필수 범위·연결 구조를 정의합니다. 개별 질문은 `session-definition.json`을 사용합니다. 전체 진행을 해석하는 범용 엔진은 아닙니다.
- **CRISPER** (`functions/crisper.mjs`): JSON 프로그램으로 그래프 조회/탐색, Jev 의미 판별, 조건, 추천/변경 계획을 표현합니다. 구조 패턴과 연결 계획도 같은 HISTRON 제약을 사용합니다. 안건 추천(`agendas.mjs`), 맵 편집 계획(`preparation-graph.mjs`에서 재노출), 서버 `map.add` 검증에서 실제로 사용합니다. 메모와 기술의 후속 질문 추천은 프로그램 실행기를 거칩니다. 기술 질문은 선택한 해결법의 맥락과 워크보드를 읽고 데이터 확보·추가 가치가 필요한지 판별합니다. 전체 질문 우선순위나 모델 정확도가 검증된 것은 아닙니다.

HISTRON의 `placement`는 화살표의 도착 노드를 출발 노드의 어느 쪽에 둘지 지정합니다. 값은 `right`·`left`·`up`·`down`이며, 생략하면 `right`입니다. 예를 들어 문제의 `"placement": {"solution": "right", "effect": "down"}`은 해결법을 오른쪽에, 기대효과를 아래에 배치합니다. 자동 정렬과 선의 접점에 적용하며 수동 드래그 위치를 우선합니다. 여러 연결의 배치 조건이 충돌하면 자동 배치는 가능한 범위에서 정렬합니다.

## 폴더

| 폴더 | 내용 |
| --- | --- |
| `public/` | 브라우저 앱(화면, 번역 `locales/`) |
| `functions/` | Firebase Functions: 권한 검사와 모든 데이터 변경, 브라우저와 함께 쓰는 그래프 규칙, 세션 정의(`session-definition.json`) |
| `firebase/` | Firestore·Storage 보안 규칙, 인덱스, 웹 설정 예시 |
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

실제 프로젝트에 연결하려면 `firebase/firebase.config.example.json`을 루트 `firebase.config.json`으로 복사해 웹 앱 설정 네 항목을 채웁니다. Firebase Auth에서 Google 로그인을 활성화하고 로컬/운영 도메인을 승인 도메인에 등록합니다. 설정 파일은 Git에서 제외됩니다. 서버 키는 이 파일에 넣지 않습니다. 근거 자동 분류와 메모·기술 질문의 실제 Jev 추천을 사용할 때 서버의 `TYPESAFE_API_KEY` secret이 필요합니다.

## 배포

`npm run deploy:workspace`가 production 빌드 뒤 Functions·Firestore 규칙·Storage 규칙·Hosting을 게시합니다. 먼저 아래 명령으로 자신의 Firebase 프로젝트와 Hosting 사이트를 연결합니다. 생성된 `.firebaserc`는 로컬 설정이며 Git에 넣지 않습니다. 게시 파일에는 브라우저용 공개 Firebase 설정 네 항목만 들어가며, 서버 키·원자료·사용자 데이터는 들어가지 않습니다. `firebase.config.json`은 Git에 넣지 않습니다.

```sh
npx firebase-tools@15.17.0 use --add
npx firebase-tools@15.17.0 target:apply hosting app YOUR_HOSTING_SITE_ID
npm run deploy:workspace
```

`firebase.json`과 `firebase/`의 보안 규칙·인덱스·웹 설정 예시는 재현과 접근 제어를 위해 공개합니다. 실제 웹 설정, 프로젝트 연결, Storage CORS 운영 설정과 서버 secret은 로컬/서버에서 관리합니다. 버킷 CORS가 필요하면 `firebase/storage.cors.example.json`의 도메인을 자신의 Hosting 주소로 바꿔 로컬 `firebase/storage.cors.json`을 만들고 해당 버킷에 적용합니다. Firebase 배포만으로 CORS가 적용되지는 않습니다.

## 이전 목업

로그인 없이 브라우저에만 저장하던 GitHub Pages 목업과 차별성 검토 체험은 2026-10-22에 내렸습니다. 그 버전은 태그 `v0.1.0-mockup`과 Git 이력에 남아 있습니다.
