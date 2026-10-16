# 팀플은 계속되어야 한다 · 인터랙션 목업

경험에서 문제를 고르고, 문제·대상·상황·불편을 연결한 뒤 근거·해결안·선택 이유로 발전시키는 화면을 체험합니다.

[GitHub Pages에서 체험하기](https://mini2317.github.io/team-project-must-go-on/)

- 로그인·초대·공동 편집·실시간 커서 없이 한 명이 체험합니다.
- 입력과 진행 상황은 현재 브라우저의 localStorage에만 저장됩니다.
- 샘플 경험의 구간은 미리 준비한 예시입니다. 직접 입력한 경험은 수동으로 정리하며 실제 BERT·LLM을 호출하지 않습니다.
- ‘첫 세션 체험하기’로 시작하거나 ‘연결된 예시 맵 보기’에서 대안·근거·결정의 연결을 살펴볼 수 있습니다.

## 실행과 검증

Node.js 22 이상을 사용합니다. 서버·Python·API 키는 필요 없습니다.

```sh
npm ci
npm test
npm run build
npm start
```

로컬 주소는 `http://127.0.0.1:4317/`입니다. 빌드 결과는 `dist/`에 생성됩니다.

## 배포

`main`에 push하면 `.github/workflows/pages.yml`이 테스트·빌드 후 GitHub Pages에 배포합니다. 수동 실행은 저장소의 Actions → Deploy mockup to GitHub Pages → Run workflow에서 할 수 있습니다.

게시하는 파일은 HTML·CSS·브라우저 JavaScript뿐입니다. 원자료, 기존 프로젝트 데이터, 모델 가중치·백엔드·환경변수는 배포에 포함하지 않습니다.
