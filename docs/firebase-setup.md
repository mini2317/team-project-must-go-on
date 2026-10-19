# Firebase 로그인 설정

상태: 개발 브랜치 Google 로그인·재로그인·복원·로그아웃·두 탭 반영 실연결 검증 완료. 갱신일: 2026-10-19.

사용자가 Firebase 사용 경험을 이유로 전환을 요청했다. 실측 성능 우위에 따른 선택은 아니다. 기존 Supabase 코드·main·Pages는 보존한다.

## 연결 범위

Firebase Auth로 Google 팝업 로그인·브라우저 로그인 상태 복원·로그아웃을 처리한다. 설정이 없으면 로그인만 비활성화하고 기존 체험은 제공한다. 취소·팝업 차단·미승인 도메인·제공자 미활성화·네트워크 오류를 안내한다.

로그인 상태는 SDK가 저장한다. 프로젝트·답변·그래프·첨부는 아직 브라우저에만 저장한다. **계정별 저장·접근 통제·기기 간 동기화는 없다.** 같은 브라우저의 다른 로그인 계정에서도 같은 로컬 프로젝트를 볼 수 있다. 로그인·로그아웃으로 프로젝트를 업로드·삭제·변환하지 않는다.

이후 저장은 Firestore, 커서·접속 상태는 Realtime Database를 쓰는 구성을 제안한다. DB·멤버십 Rules·초대·동기화·커서는 이번 구현에 포함하지 않았다. Jev 서버 연결에는 Firebase ID token 검증·프로젝트 권한 확인이 필요하다. 예전 Supabase JWT/UUID 검증을 그대로 쓰면 안 된다.

## 콘솔 설정

1. [Firebase 콘솔](https://console.firebase.google.com/)에서 사용할 프로젝트를 연다. Google Cloud에만 있다면 기존 프로젝트를 Firebase에 연결한다.
2. 프로젝트 설정 → 일반 → 앱 추가에서 **웹 앱 `</>`**을 등록한다. Android 앱이나 SHA 인증서 등록은 웹 Google 로그인에 필요 없다. Firebase Hosting도 이번 로컬 실행에 필요 없다.
3. Authentication → Sign-in method에서 Google을 켜고 필요한 지원 이메일을 설정·저장한다.
4. Authentication → Settings → Authorized domains에 개발 호스트 `localhost`를 확인한다. `127.0.0.1` 주소도 쓸 때만 해당 호스트를 추가한다. 프로토콜·포트·경로를 붙이지 않는다. 새 프로젝트에는 localhost가 자동 등록되지 않을 수 있다. 운영 연결 시 실제 호스트도 등록한다. Pages라면 `mini2317.github.io`다. 운영 프로젝트에 불필요한 개발 권한은 남기지 않는다.
5. 웹 앱 SDK 설정의 `firebaseConfig`를 확인한다. Supabase callback·서비스 계정 JSON·Google client secret은 클라이언트에 넣지 않는다.

출처: [공식 Google 로그인](https://firebase.google.com/docs/auth/web/google-signin), [도메인 문제 해결](https://firebase.google.com/docs/auth/faq-and-troubleshooting), [웹 앱 설정](https://firebase.google.com/docs/web/setup).

## 로컬 연결

루트에서 예제를 복사한다. 기존 설정은 덮어쓰지 않는다.

```sh
cp -n firebase.config.example.json firebase.config.json
```

콘솔의 네 값을 다음 JSON에 입력한다. `const firebaseConfig =`나 주석은 넣지 않는다.

```json
{
  "apiKey": "콘솔의 웹 API 키",
  "authDomain": "프로젝트.firebaseapp.com",
  "projectId": "프로젝트 ID",
  "appId": "웹 앱 ID"
}
```

이 파일은 Git에서 제외한다. 네 값은 **브라우저에 공개되는 웹 설정**이며 빌드 시 `dist/firebase-config.mjs`로 전달한다. 콘솔 객체의 storageBucket·messagingSenderId·measurementId·databaseURL은 받아도 현재 로그인 빌드에서는 제외한다. 다른 항목이나 서버 키가 섞이면 빌드를 중단하고 값은 출력하지 않는다. 웹 설정을 숨기는 것만으로 DB가 보호되지는 않으며 추후 멤버십 Rules가 필요하다.

**Jev 키·서비스 계정 private_key·Google client secret은 넣지 않는다.** 기존 `.env`는 변경하지 않으며 현재 정적 서버는 `.env`를 자동으로 읽지 않는다.

```sh
npm start
```

`http://localhost:4317/`의 상단 Google 로그인을 누른다. 이번 프로젝트에는 localhost가 승인돼 있고 127.0.0.1은 미승인 상태였다. 두 호스트는 브라우저 저장소도 서로 다르므로 기존 주소에서 쓴 프로젝트를 자동 변환하거나 이동하지 않는다. 설정 변경 뒤에는 서버를 재시작한다. 로그인 후 새로고침해 상태 복원, 로그아웃 후 로컬 프로젝트 보존을 확인한다. 실패·취소 시 입력을 지우거나 화면을 이동하지 않는다.

사용자가 설치한 공식 npm `firebase`를 **13.0.0**으로 고정하고 배포용 App/Auth 모듈 두 개만 빌드에 복사한다. SDK 내부 App 참조도 같은 버전의 로컬 파일로 연결한다. 추가 번들러·CDN import는 없다. 설정이 없으면 SDK를 로드하지 않는다. Google 인증에는 인터넷이 필요하며 모바일에서도 현재 팝업 방식을 사용한다. 팝업이 차단되면 허용 후 다시 누른다. 자동 redirect는 추가하지 않았다. [공식 SDK 설치](https://firebase.google.com/docs/web/setup). Node.js 24.12 이상을 사용한다.

## 검증·게시 경계

자동 검사는 공개 설정 allowlist·서버 키 혼입 거부·미설정·복원·팝업 오류·중복 클릭·로그아웃 실패를 확인한다. SDK 모의 검사·로컬 에뮬레이터와 실제 Google OAuth 성공은 구분한다.

2026-10-19 사용자 동의 후 Chrome에서 실제 Google 로그인을 검증했다. npm start의 Node 서버(localhost:14323 테스트 origin)에서 로그인→새로고침 복원→두 번째 탭 복원→로그아웃의 양쪽 탭 반영→새로고침 후 로그아웃 유지→재로그인과 양쪽 탭 복원→새로고침 유지가 동작했다. 작성 중인 테스트 초안도 그대로 남았다. 자동 검사 138개·문법·빌드 통과. 운영 도메인·Pages OAuth·모바일 검증은 별도다.

getAuth의 SDK 기본 로컬 영속성을 그대로 사용한다. 초기화 뒤 다른 저장 방식으로 재전환하거나 매번 Google 계정 선택을 강제하지 않는다. 이전 구버전 탭들이 섞인 테스트 origin에서는 콜백 전달/복원 실패도 관찰했으며 단일 원인을 입증한 것은 아니다. 최종 검증은 최신 코드만 실행한 origin에서 수행했다. 기존 프로젝트 저장소를 삭제하는 조치는 하지 않았다. [공식 영속성 설명](https://firebase.google.com/docs/auth/web/auth-state-persistence).

개발 브랜치에만 적용한다. main·공개 Pages는 그대로다. 현재 Actions에는 Git 제외 설정 파일을 주입하지 않으므로 파일 없이 빌드하면 로그인 미설정 상태다. 추후 게시할 때 웹 설정 전달을 별도로 구성해야 하며 서버 비밀키를 프런트엔드 빌드에 넣지 않는다.

개발 의존성 확인: npm audit는 전체 firebase 패키지의 Node Firestore→grpc-js 경로에서 high 영향 패키지 4개를 보고했다. 이번 빌드는 App/Auth의 브라우저 배포 파일 두 개만 포함하고 Firestore·grpc-js는 실행/배포하지 않는다. SDK를 9.x로 내리는 자동 force 수정은 적용하지 않았다. Node Firestore를 도입하기 전에는 이 경로를 해소해야 한다. [인증서 판정 advisory](https://github.com/grpc/grpc-node/security/advisories/GHSA-m9gg-hp2v-232j), [서버 오류 노출 advisory](https://github.com/grpc/grpc-node/security/advisories/GHSA-f596-whhp-79r4).
