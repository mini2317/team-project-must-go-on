# Firebase 프로젝트·초대·온보딩 실행

갱신일: 2026-10-19. 개발 브랜치에서 Firebase Auth·HTTPS callable·Firestore·Hosting을 연결한다. GitHub Pages/main의 기존 목업과 구분한다.

## 데이터와 권한

- 이름·팀 연락용 이메일·GitHub 핸들은 필수, 전화번호는 선택이다. 한 줄 소개·전공·기술 목록은 받지 않는다. Google 이름과 이메일은 수정 가능한 초기값이며 연락용 이메일의 소유권을 검증한 것으로 표시하지 않는다.
- 같은 프로젝트에 참여한 팀원만 연락처를 조회한다. 초대 미리보기에는 프로젝트 이름과 만료 시점만 제공한다. 소유자만 초대를 발급·취소한다.
- 프로젝트 생성·프로필 저장·초대·멤버십 변경과 조회는 `workspace` callable의 명시적 action으로 처리한다. 브라우저가 보낸 ownerId/UID/권한을 신뢰하지 않는다. Firestore의 클라이언트 직접 읽기/쓰기는 차단한다.
- 초대는 서버가 생성한 128bit 값이다. SHA-256을 조회 키로 쓰며 원래 코드도 직접 읽기가 금지된 서버 문서에 보관한다. 현재 소유자만 invites.get으로 코드/QR을 다시 표시한다. 7일·20회, 프로젝트 최대 50명은 MVP 구현 선택이다. 유효 초대가 있으면 invites.create도 같은 코드를 반환하고 만료/소진/없음 때만 새로 발급한다. 과거 해시만 있는 유효 초대는 기존 코드를 한 번 입력해 해시 확인 후 복구하며 역산/자동 재발급하지 않는다. 수락과 사용량은 트랜잭션이며 반복 수락으로 중복 추가하지 않는다. UID/동작별 분당 요청 제한이 있다. 요청의 expectedUid를 실제 인증 UID와 대조해 계정 전환 도중 다른 계정에 저장되는 것을 막는다.
- 프로젝트 컨테이너·팀 프로필이 클라우드 범위다. 기존 세션·그래프·파일 원본은 별도 목업의 브라우저 자료로 보존한다. 로그인만으로 이전/업로드하지 않는다. 새 프로젝트에 가상 그래프를 넣지 않는다.

Admin SDK는 Firestore Rules를 우회하므로 함수 내부의 인증·멤버십·역할 검사가 실제 서버 권한 경계다. App Check, 실시간 공동 편집, 커서, 모델 호출은 이번 구현에 포함하지 않는다.

## 설치와 로그인 설정

루트는 Node 24.12 이상, 배포 함수는 지원되는 Node 22를 사용한다.

```sh
npm ci
npm ci --prefix functions
```

루트 `firebase.config.json`은 Git에서 제외한다. 기존 파일을 덮어쓰지 말고 `firebase/firebase.config.example.json`의 apiKey·authDomain·projectId·appId를 Firebase 웹 앱 설정으로 채운다. 공개 웹 설정 네 값만 빌드에 들어간다. 서버 키·Google secret·Jev 키는 넣지 않는다. Google 공급자를 켜고 Auth 승인 도메인에 localhost와 운영 호스트를 확인한다.

```sh
npm start
```

로그인은 `http://localhost:4317/`. 루트는 메인/온보딩이며 `?workspace=<id>`, `?invite=<code>`가 프로젝트/초대 진입이다. `?demo=1`은 이전 목업, `?flow=differentiation`은 가상 사례 기반 검토 체험이다. Functions가 아직 배포되지 않았으면 서버 연결 실패를 표시하며 로컬 저장으로 몰래 대체하지 않는다.

새 프로젝트는 제목 → 목표 → 초대의 세 단계다. 목표는 자연어 입력 대신 게임/문제 해결 SW 종류를 선택한다. 목표에서 만들고 다음으로를 누를 때 Functions로 생성하고 초대 단계에서 링크/QR/코드를 자동 발급해 표시한다. 같은 요청 ID로 재시도하며 생성 전 초안은 계정 변경/새로고침 시 초기화된다. 프로젝트 안에서는 유형별 첫 질문에 답변할 수 있다. projects.answer는 본인 답변만 갱신하고 사람별 revision 검사로 오래된 탭의 덮어쓰기를 거부한다. 이전 자연어 goal이 있는 프로젝트는 수정/자동 분류하지 않는다. 예전 생성 화면은 새로고침해야 새 API를 사용할 수 있다.

## 로컬 통합 검증

Java 21과 Node 24를 준비한다. 저장소의 스크립트는 npm 공식 Firebase CLI 15.17.0을 사용한다. 설치되어 있던 standalone CLI의 내장 Node 20은 최신 Admin SDK 로딩에 실패해 사용하지 않는다.

```sh
npm run emulators
# 다른 터미널
npm run start:emulator
# 자동 검사
npm test
npm run check
npm run test:functions
```

`demo-teamflow`의 Auth 9099·Functions 5001·Firestore 8080·Storage 9199에만 연결한다. 에뮬레이터용 빌드는 실제 프로젝트 설정을 읽지 않는다. 운영 빌드는 `FIREBASE_EMULATORS`를 설정하지 않는다. Auth 에뮬레이터 팝업 relay에서 `No matching frame`이 재현되어 로컬 모드에서는 공식 문서의 가상 Google credential 방식으로 로그인한다. `example.test`의 가상 이메일만 받으며 실제 Google 로그인을 검증한 결과로 간주하지 않는다. 운영은 Google 팝업 그대로다.

## Hosting과 배포

운영 주소는 https://team-project-must-go-on.web.app/ 이다. Firebase 프로젝트 ID는 `teamprojectmustgoon`을 유지한다. 루트 `firebase.json`은 Hosting target `app`에 `dist`만 배포하고 `.firebaserc`에서 이 target을 사이트 `team-project-must-go-on`으로 연결한다. 원자료·키·함수 소스·node_modules·사용자 자료는 정적 배포에 포함하지 않는다. 쿼리 기반 라우팅이라 광범위한 SPA rewrite는 필요 없다. 별도로 생성한 Python 함수 템플릿은 삭제하지 않으며 Node 코드베이스와 함께 중복 배포하지 않는다.

새 호스트를 Auth 승인 도메인에 추가하고 기존 `authDomain`은 `teamprojectmustgoon.firebaseapp.com`을 유지한다. 새 Firebase 프로젝트나 DB를 만들지 않는다. 기존 기본 Hosting 주소는 자료 보존을 위해 유지하고 자동 리다이렉트를 걸지 않는다. 브라우저 로그인 상태와 목업의 로컬 자료는 호스트별로 나뉘므로 새 주소에서 다시 로그인해야 하며 로컬 자료는 자동 이전하지 않는다. 클라우드 계정·프로필·프로젝트·초대는 같은 Firebase 리소스를 사용한다. [공식 multisite 안내](https://firebase.google.com/docs/hosting/multisites)를 따른다.

2026-10-19 새 주소 검증: Hosting 게시·HTTP 200·운영 Firebase 설정·실제 Google 로그인·온보딩 진입·새로고침 후 로그인을 확인했다. 연락처 폼은 제출하지 않았다. 기존 운영 사용자 자료를 변경하거나 실제 프로젝트/초대 생성 검증까지 확대하지 않았다.

```sh
npm run deploy:workspace
npm run deploy:storage
```

Functions 배포에는 Blaze가 필요하다. minInstances 0·maxInstances 3으로 설정했지만 사용량·빌드·이미지 보관에 따라 요금이 발생할 수 있다. 기존 main에 병합하거나 GitHub Pages로 게시하는 명령이 아니다.

## Storage

기본 버킷은 `teamprojectmustgoon.firebasestorage.app`, 리전은 Firestore/Functions와 같은 서울이다. 파일용 Rules는 `projects/<projectId>/files/<uploaderUid>/<fileId>`를 사용한다. 프로젝트 멤버만 읽고, 멤버가 본인 경로에 10MiB 이하의 새 파일을 추가할 수 있다. 덮어쓰기·삭제·메타데이터 변경은 허용하지 않는다. 다른 경로는 기본 거부다. Storage Rules의 Firestore 조회를 위한 서비스 권한 연결이 필요하다.

이번에는 버킷·규칙을 준비하며 기존 근거 첨부 UI의 클라우드 업로드는 아직 연결하지 않는다. 기존 IndexedDB 파일은 자동 업로드하지 않는다. 영구 공개 다운로드 토큰을 생성하는 경로도 추가하지 않는다.

## 검증과 한계

단위 검사와 실제 에뮬레이터 callable·Rules 검사는 별도 명령이다. 권한 없음·소유자 위조·계정 전환 중 늦은 응답·중복 생성/수락·취소/대체/만료/소진 초대·요청 제한·직접 DB 거부와 Storage 접근을 검사한다. 브라우저는 가상 두 계정으로 온보딩→생성→초대→새 계정 온보딩→참여→팀 연락처를 확인한다. 운영 배포/실계정 검증 결과는 작업 완료 시 따로 기록한다. 에뮬레이터가 운영 IAM·모바일을 검증하지 않는다.

Functions 의존성 설치 audit은 경고 0이었다. 루트 Firebase 13의 Node Firestore/grpc-js 경고는 기존 4개이며 브라우저에는 App/Auth/Functions 모듈만 복사한다. CLI는 npm exec로 실행하고 애플리케이션 의존성에 추가하지 않는다.

출처: [callable](https://firebase.google.com/docs/functions/callable), [Admin/Rules 경계](https://firebase.google.com/docs/firestore/security/rules-conditions), [Auth 에뮬레이터 가상 자격 증명](https://firebase.google.com/docs/emulator-suite/connect_auth), [Storage의 Firestore 권한 조회](https://firebase.google.com/docs/storage/security/rules-conditions), [Hosting 설정](https://firebase.google.com/docs/hosting/full-config).

2026-10-19 검증: 단위 145개·에뮬레이터 통합 10개 통과. Hosting·Functions(Node22/서울)·Firestore/Storage Rules 배포 완료, Storage Rules의 Firestore 조회 역할도 연결했다. 함수 이미지 보관은 30일 정리 정책을 설정했다. 운영 callable의 미인증 요청은 401 UNAUTHENTICATED를 확인했다. 실제 사용자 프로필 저장·팀 초대는 가상 2계정의 로컬 검증과 구분한다.

운영 브라우저 초기 확인: 배포 메인/정적 자산은 로드됐다. Google OAuth 팝업이 두 차례 닫히고 `auth/popup-closed-by-user` 안내가 나타났다. 이 시점에는 실계정 로그인·온보딩 진입을 확인하지 못했으며 원인을 확정하지 않았다.

운영 최종 재확인: 사용자가 Chrome 사용을 잠시 멈춘 뒤 https://teamprojectmustgoon.web.app/ 의 실제 Google 로그인·새로고침 후 로그인 유지·첫 연락처 온보딩 진입을 확인했다. 연락처 폼은 제출하지 않았다. 이전 팝업 종료의 원인은 미확인이며 인증 도메인/허용 URI와 서버 권한은 변경하지 않았다. `auth/popup-closed-by-user` 안내는 사용자가 직접 취소했다고 단정하지 않도록 ‘로그인 창이 닫혀 인증을 완료하지 못했습니다’로 정정하고 145개 단위 검사·문법 검사 후 Hosting에 게시했다. 운영 프로필 저장·프로젝트 생성·초대 수락 전체는 로컬 가상 2계정 검증과 구분해 미검증으로 남긴다.


## 설정·항목별 공개 (2026-10-20)

설정은 프로필 정보/언어의 독립 페이지다. 이름·이메일·GitHub·전화번호의 공개 체크는 같은 프로젝트 팀원 대상이며, `profile.save`에 `visibility: {name, email, github, phone}` 네 boolean으로 저장한다. 서버는 타인 조회에서 false 항목의 값을 빈 문자열로 가리고 본인에게는 원문/설정을 반환한다. visibility 없는 기존 자료는 이전 공유 상태를 유지하며, 이전 클라이언트의 visibility 없는 저장도 기존 비공개 값을 보존한다. Firestore 직접 접근은 계속 차단한다.

언어는 한국어/English/中文/日本語 네 선택과 이동 pill이다. 화면 문구·오류·날짜에 적용하며 사용자 작성 글과 기존 목업은 번역하지 않는다. 선택은 브라우저에 저장한다. 로컬 단위 162개와 에뮬레이터 통합 12개를 통과했고, 가상 두 계정으로 비공개 이메일/전화의 팀원 화면 미표시와 본인 설정 복원을 확인했다. 운영 사용자 자료를 임의 생성하지 않았다.

2026-10-20 D83: 이름 외 연락처는 `visibility[key]===true`일 때만 팀원 응답에 포함한다. visibility가 저장되지 않은 프로필은 비공개다(이전의 기본 공개를 대체). 첫 가입 `profile.save`도 visibility를 보낸다.

현재 프로필 정책: 이름은 항상 팀원 공개이며 기존 visibility.name=false도 응답에서 이름을 숨기지 않습니다. 입력 길이는 이름 60 / 이메일 254 / GitHub 핸들 39 / 전화번호 30자로 서버와 화면에서 제한합니다. 언어는 계정 DB가 아닌 브라우저에 설정 하단 저장으로 보관합니다.

문제 해결 첫 세션은 `projects.answer`의 선택 preparation(stage/spans/problem/reason)으로 정리를 저장하고, `projects.connect`로 명시적인 맵 스냅샷을 저장합니다. 둘 다 expectedRevision·인증·멤버십을 검사합니다. 각 span은 label/start/end만 허용하며 원문 범위와 비중첩을 검증합니다. purpose-v1은 게임/문제 해결 모두에서 받으며 span 라벨은 goal/importance/solution/evidence, 요약은 statement입니다. 이전 스키마의 who/when/what/problem은 과거 문제 해결 흐름 호환으로만 유지합니다. 기존 원문 수정은 연결 스냅샷을 재작성하지 않습니다.

### 세션 준비 범위 (D75)

`projects.get`의 opening.requirements는 네 항목(goal/importance/solution/evidence)의 required/optional/later와 revision을 반환합니다. later는 이번에 요청하지 않음입니다. `projects.requirements`는 projectId/items/expectedRevision을 받아 인증·멤버십·소유자·항목/모드·버전을 확인하고 범위만 갱신합니다. 실제 답변/연결을 삭제하거나 필수 누락을 서버에서 차단하지 않습니다. 최초 범위는 목표/이유 required, 해결법/자료 later입니다. 팀원은 읽기 전용이며 클라우드 첫 세션에 적용됩니다.

### 준비와 시작 상태 (D76)

새 프로젝트의 opening.phase는 preparing이며 `projects.start`에 projectId/items/expectedRevision을 보내 소유자가 준비 항목과 시작 시각을 원자적으로 저장하면 active가 됩니다. `projects.requirements`는 준비 저장/진행 중 수정이며 시작 상태를 바꾸지 않습니다. 시작 전 projects.answer/connect는 거부합니다. 기존 openingAnswers/openingMappings가 있는 세션은 데이터 수정 없이 active로 읽습니다. 시작 후 수정은 startedAt을 유지합니다.

### 프로젝트 나가기·삭제 (D77, D80 복원 제거)

D80: `projects.restore`와 `account.deletedProjects`는 제거됐다. 삭제는 되돌릴 수 없으며 아래 복원 설명은 이력이다.

프로젝트 내부 마지막 설정 탭에서 사용합니다. projects.leave/delete/restore는 projectId/expectedRevision(accessRevision)을 받으며 delete는 confirmation(정확한 프로젝트 이름)도 필요합니다. 나가기/소유자 삭제·복원 및 참여 시 accessRevision이 증가합니다. 소유자는 나갈 수 없고, 다른 팀원은 삭제/복원할 수 없습니다. 삭제 시 memberIds를 비워 Storage를 포함한 접근을 차단하고 activeInviteHash를 무효화합니다. 답변/맵/파일은 보관하며 원래 소유자만 account.deletedProjects를 통해 복원합니다. 복원 시 예전 초대는 재활성화하지 않습니다. 영구 제거는 제공하지 않습니다. 소유권 이전은 아래 D78 정책을 따릅니다.


2026-10-20 D78: `projects.transfer({projectId,newOwnerUid,expectedRevision})`는 현재 소유자가 기존 팀원에게 넘기는 transaction이다. 인증·expectedUid·멤버십·accessRevision을 검사하고 이전 소유자는 일반 팀원으로 남긴다. 자료/초대/명단을 유지한다. `invites.get({projectId,code?})`은 소유자 전용으로 active/recover/expired/exhausted/missing 상태를 반환한다. recover에서만 기존 코드를 입력해 원래 초대에 보관한다. UI의 비활성화는 제거하고 기존 revoke API 호환은 유지한다. 삭제/복원 시 초대 취소 정책은 유지한다. 개발 브랜치/Hosting app에만 배포하며 main/Pages는 변경하지 않는다.


### D92 첫 회의 API

`meetings.start`는 `projectId,expectedRevision,answerRevisions,scopeRevision,accessRevision`으로 소유자가 현재 ready 답변을 공개 스냅샷에 담습니다. `meetings.review`는 `projectId,meetingId,expectedRevision,nodeId,note?`(본인 의견)와 소유자만의 `status,reason`을 받습니다. 상태는 accepted/deferred/rejected입니다. `meetings.finish`는 같은 회의 ID/버전으로 소유자가 마치며 미판단 제안을 보류로 남기고 공동 맵·회의 이력을 원자적으로 저장합니다. 준비 원문은 get 응답에서 본인 것만 제공하며 공개 회의 스냅샷·공동 맵은 현재 팀원에게 보냅니다. 모든 변경은 멤버십·권한·revision 검사 후 Functions에서 이루어집니다. 실시간 동기화·실제 BERT/DSL 실행은 추가하지 않았습니다.

## Storage 내려받기 CORS

자료 파일은 브라우저가 Storage 규칙을 거쳐 `getBlob`으로 받습니다. 브라우저에서 받으려면 버킷에 CORS가 필요합니다. 운영 사이트 두 주소의 GET만 허용하는 설정이 `firebase/storage.cors.json`에 있습니다.

```sh
gsutil cors set firebase/storage.cors.json gs://teamprojectmustgoon.firebasestorage.app
```

CORS는 어느 사이트가 브라우저에서 응답을 읽을 수 있는지만 정합니다. 누가 파일을 읽을 수 있는지는 여전히 `firebase/storage.rules`(같은 프로젝트 팀원만)가 정합니다.
