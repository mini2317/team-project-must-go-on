# 팀플은 계속되어야 한다

[운영 사이트](https://team-project-must-go-on.web.app/)

팀이 무엇을, 왜 만들지 정하는 과정을 돕는 서비스입니다. 세션마다 미리 설계한 질문에 팀원이 각자 준비하고, 얼굴을 보고 회의하며 판단을 기록하면, 그 판단이 아이디어 맵(판단 그래프)으로 이어집니다. 맵의 빈 곳은 다음 안건으로 제안됩니다.

## 지금 되는 것

- Google 로그인, 연락처 온보딩(이름 필수, Gmail·GitHub·전화번호·학번은 선택, 항목별 공개 선택), 프로젝트 만들기·초대(링크·코드·QR)·참여·내보내기·소유권 넘기기
- 문제 정의 세션: 준비 범위(필수·권장) → 개인 준비 → 회의(채택·보류·제외, 노드 수정·채우기·지우기, 메모) → 마무리 → 다음 안건
- 다음 안건은 맵의 구멍 모양으로 고르는 서브 세션입니다(해결 방향 잇기, 기대효과 확인, 다리 놓기, 필요성 확인, 보류한 판단 다시 보기). 메모는 Jev 추천을 받아 사용자가 논의 종류를 골라 안건으로 넣을 수 있습니다.
- 준비에서 이어질 노드 확인과 맵 미리보기, 해법 여러 개, 자료는 글·링크·인용문·파일(10MB, 팀원만 받기)
- 아이디어 맵(노드 추가, 연결 바꾸기·끊기, 맵 변경 기록), 회의 기록(노드·회의록·마크다운 보고서), 팀, 설정(한국어·English·中文·日本語)

모든 데이터 변경은 인증·멤버십·권한을 검사하는 Firebase Functions를 거칩니다. 브라우저가 Firestore에 직접 쓰지 않습니다. 세션 정의의 일부(질문·준비 항목·연결 순서·서브 세션 틀)는 `functions/session-definition.json`에 있고, DSL 파서나 실행기는 아직 없습니다.

## 폴더

| 폴더 | 내용 |
| --- | --- |
| `public/` | 브라우저 앱(화면, 번역 `locales/`) |
| `functions/` | Firebase Functions: 권한 검사와 모든 데이터 변경, 브라우저와 함께 쓰는 그래프 규칙, 세션 정의(`session-definition.json`) |
| `firebase/` | Firestore·Storage 보안 규칙, 인덱스, Storage CORS, 웹 설정 예시 |
| `tests/` | 단위 검사와 에뮬레이터 통합 검사 |
| `scripts/` | 빌드·로컬 서버·설정 읽기 |
| `docs/` | [Firebase 설정](docs/firebase-setup.md), 지난 실험과 비교는 `docs/history/` |

## 실행과 검증

Node.js 24.12 이상을 사용합니다.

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

로컬 주소는 `http://localhost:4317/`입니다. 자세한 설정은 [Firebase 설정](docs/firebase-setup.md)을 봅니다.

## 배포

`npm run deploy:workspace`가 production 빌드 뒤 Functions·Firestore 규칙·Storage 규칙·Hosting을 게시합니다. 게시 파일에는 브라우저용 공개 Firebase 설정 네 항목만 들어가며, 서버 키·원자료·사용자 데이터는 들어가지 않습니다. `firebase.config.json`은 Git에 넣지 않습니다.

## 이전 목업

로그인 없이 브라우저에만 저장하던 GitHub Pages 목업과 차별성 검토 체험은 2026-10-22에 내렸습니다. 그 버전은 태그 `v0.1.0-mockup`과 Git 이력에 남아 있습니다.

## 제작 지식

이 저장소는 제작 과정을 LLM Wiki로 관리합니다. 원자료(`raw/`), 종합 지식(`wiki/`), 작업 규칙(`AGENTS.md`)은 로컬에만 두고 Git에 넣지 않습니다.
