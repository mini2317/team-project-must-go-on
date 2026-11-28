# 기여 안내

버그 보고, 문구 개선, 테스트와 코드 기여를 환영합니다. 큰 기능 변경은 먼저 이슈에서 목적과 사용자 흐름을 설명해 주세요.

## 로컬 실행

Node.js 24.12 이상, Java 21(Firebase 에뮬레이터), npm을 준비합니다.

```sh
npm ci
npm ci --prefix functions
npm run check
npm test
FIREBASE_EMULATORS=1 npm run build
npm run emulators
```

다른 터미널에서 `FIREBASE_EMULATORS=1 npm start`를 실행하고 http://localhost:4317 에 접속합니다. 에뮬레이터의 시험 계정을 사용하세요. 운영 Firebase 설정이나 실제 사용자 데이터는 필요하지 않습니다. 모델·외부 서비스 연동에는 각 공급자의 별도 인증이 필요합니다.

서버 변경은 에뮬레이터가 켜진 상태에서 아래 검사도 실행합니다.

```sh
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199 npm run test:functions
```

## 변경과 검토

- main에서 브랜치를 만들고 PR의 대상도 main으로 둡니다.
- 문제와 변경 후 동작, 재현 방법, 실행한 검사를 PR에 적습니다. 화면 변경에는 캡처를 붙입니다.
- 관련된 동작만 고치고 기존 원문·자료·ID를 자동으로 변환하거나 지우지 않습니다.
- 저장되는 데이터 변경은 Functions의 인증·멤버십·버전 검사를 거칩니다. RTDB의 본인 커서와 접속 상태는 비저장 표시 정보입니다.
- 사용자에게 보이는 문구를 바꾸면 public/locales의 네 언어를 확인합니다.
- 키, 토큰, .env, 개인 AI 설정, 실제 회의록과 실험 데이터는 커밋하지 않습니다. 검증에는 가상 자료를 씁니다.
- 운영 배포와 저장소 관리 설정 변경은 유지관리자가 진행합니다.

기여자는 자신이 제공할 권리가 있는 코드와 자료만 제출해야 합니다. 프로젝트 코드 기여에는 [MIT 라이선스](LICENSE)를 적용합니다. 외부 코드는 출처와 원래 라이선스를 유지합니다. 보안 문제는 [비공개 신고 안내](SECURITY.md)를 따릅니다.
