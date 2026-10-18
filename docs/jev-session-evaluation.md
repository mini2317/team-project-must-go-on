# Jev 의미 판별 준비와 첫 점검

상태: 별도 브랜치의 로컬 평가 경로 준비·Open-Jev 12건 실행. 공식 Jev 미실행, 제품 적용·학습·독립 성능 평가 아님. 갱신일: 2026-10-18.

## 확인할 문제

현재 차별성 검토 체험은 지정한 답변 노드와 연결이 있으면 기록된 답변으로 센다. 내용이 엉뚱하거나 같은 주장을 반복해도 구분하지 못한다. 의미 판별기는 관련 노드의 원문과 새 답변을 받아 `addresses`(요청한 내용을 구체적으로 설명), `partial`(관련 있지만 필요한 설명 부족), `unrelated`(다른 내용), `uncertain`(모름·판별 곤란)을 제안하도록 준비했다. 설명의 사실성·주장 타당성·팀의 최종 결정을 승인하지 않는다.

[입력 준비](../scripts/prepare-jev.mjs)는 기존 체험의 `questions` 추적 정보를 재사용한다. 질문별로 필요한 실제 노드 2~3개와 그 사이에 있는 관계만 요청에 넣으며 답변의 띄어쓰기·줄바꿈을 보존한다. 전체 추적 정보와 기대 라벨은 평가 파일에 따로 두고 모델에 보내지 않는다. DSL 실행은 구현하지 않았다.

## 실행한 것

[12개 합성 사례](../tests/fixtures/jev-cases.json)는 작업 비교·작동 원리·검증 계획마다 위 네 종류의 답변 하나씩이다. 작성자가 임시 라벨을 정했으며 실제 학생 답변·독립 검수·학습 자료가 아니다. 결과를 보고 문항·라벨·프롬프트를 바꿔 점수를 올리지 않았다.

이전에 로컬에 확보한 `sshalimov04/open-jev-base` revision `bf071a696e3a6ea486bfc16c22cedbfb9c3ee207`의 원래 선택지 점수 헤드를 사용했다. 추출용 추가 학습 헤드를 사용하지 않았다. Python·PyTorch·Transformers 기존 환경과 캐시를 재사용하며 네트워크 다운로드·외부 API 호출 없이 MPS에서 실행했다. 입력은 241~334 tokens였고 512 초과 시 잘라내지 않고 실패하도록 했다.

| 임시 기대 라벨 | 개수 | Open-Jev의 선택 |
| --- | ---: | --- |
| 구체적인 답변 | 3 | 모두 관련 없음 |
| 관련 있지만 설명 부족 | 3 | 모두 관련 없음 |
| 관련 없음 | 3 | 모두 관련 없음 |
| 모름·판별 곤란 | 3 | 모두 관련 없음 |

임시 라벨과 일치는 3/12(25%)다. 모두 같은 선택을 했으므로 이 적용의 의미 구분을 확인하지 못했다. 선택지별 sigmoid를 정규화한 값은 이 과업에서 보정하지 않았고 공식 Jev의 confidence로 바꾸지 않는다. 작은 합성 점검으로 공식 Jev나 다른 공개 모델의 성능·한국어 전반의 능력을 평가하지 않는다. 기존 추출 과제의 F1과도 비교할 수 없다.

현재 구현의 ‘비어 있지 않은 답변을 모두 기록으로 인정’하는 처리를 같은 의미 라벨로 해석하면 모든 답변이 `addresses`가 되어 역시 3/12에 불과하다. 두 수치는 서로 다른 실패를 보이며 모델 채택 근거나 통계적 차이로 쓰지 않는다. 다음에는 실제 익명 사례와 독립 검수 라벨로 불필요한 추가 질문·잘못된 통과·보류율·지연·수정 부담을 비교해야 한다. 이 12건으로 튜닝하지 않았다.

## 공식 Jev 실행 준비

[공식 HTTP API](https://docs.typesafe.ai/api)의 `state`, `model`, `questions.review` Choice 형식을 사용한다. [모델 문서](https://docs.typesafe.ai/models)에서 확인한 안정 버전 `jev-1.13.0`을 고정하고 실제 응답 버전도 남긴다. Open-Jev는 별도 공개 구현이며 공식 Jev 가중치와 같은 모델로 취급하지 않는다. [공개 모델 카드](https://huggingface.co/sshalimov04/open-jev-base)는 최신 upstream 정보이고 이번 실행은 위 revision의 기존 로컬 가중치다.

`TYPESAFE_API_KEY`가 현재 환경에 없어 공식 요청은 보내지 않았다. 키는 채팅·프론트엔드·Git에 넣지 않는다. 다음 명령은 첫 단계에서 가상 사례만 준비하며, `typesafe` 명령을 명시적으로 실행할 때만 해당 평가 입력을 공식 API로 보낸다.

```sh
node scripts/prepare-jev.mjs
python3 scripts/test_jev_eval.py
# 기존 PyTorch/Transformers 환경과 위 캐시가 있는 로컬 머신에서만 실행
.venv-study/bin/python scripts/evaluate-jev.py --backend openjev --output output/jev-session/openjev-next.jsonl
# TYPESAFE_API_KEY를 환경에 설정한 뒤 공식 비교를 명시적으로 실행
python3 scripts/evaluate-jev.py --backend typesafe --output "output/jev-session/typesafe-$(date +%Y%m%d-%H%M%S).jsonl"
```

입력 준비의 기본 출력은 `output/jev-session/requests.json`이다. 이미 있으면 덮어쓰지 않으며, 새 경로를 첫 인자로 줄 수 있다. 평가도 기존 출력 파일을 덮어쓰지 않는다. 실행 모델·입력 SHA-256·분포·소요 시간·혼동표를 JSONL에 기록하고 오류 전까지 완료한 행은 보존한다. 공식 응답의 선택지·확률 합·최대 확률 선택·confidence를 검사하며 리다이렉트는 허용하지 않는다. API 실패를 임의 성공 값으로 바꾸거나 자동 재시도하지 않는다.

결과는 검토 제안으로만 보관한다. 브라우저 그래프·이전 사용자 데이터·main·Pages는 변경하지 않는다. 현재 UI에 모델을 연결하지 않았으며 향후 사용자가 수정·보류·진행할 권한을 모델 판정으로 제한하지 않는다.

## macOS Python 인증서 오류 수정 (2026-10-18 후속)

사용자는 키 설정 뒤 연결 실패를 보고했다. 이 머신의 `python3`(3.14.6)는 기본 신뢰 CA가 0개여서 `SSLCertVerificationError: unable to get local issuer certificate`가 재현됐다. 신뢰 CA가 비어 있는 macOS Python에서는 `/etc/ssl/cert.pem`을 추가로 읽게 수정했다. 사용자가 명시한 `SSL_CERT_FILE`/`SSL_CERT_DIR`는 덮어쓰지 않는다. 인증서 검증과 호스트 이름 검사를 유지하는 [Python SSL context](https://docs.python.org/3/library/ssl.html#ssl.create_default_context)를 사용한다.

수정 뒤 128개 CA·인증서 검증 필수·호스트 검사 활성 상태로 키 없는 `/v1/models` 요청이 서버의 인증 오류 응답(HTTP 403)에 도달했다. TLS 연결 복구 확인이며 실제 키 인증이나 평가 성공 확인은 아니다. 키는 읽거나 전송하지 않았다. 기존 사용자 터미널의 환경변수는 다른 프로세스에 자동 공유되지 않으므로 키를 설정했던 터미널에서 위 명령을 재실행한다.

연결 오류는 인증서·시간 초과·DNS·기타 연결 문제로 구분하고 평가 실패 기록에도 안전한 오류 문구를 남긴다. 원래 오류 문자열·응답 본문·키는 출력하지 않는다. 기존 실패 파일은 보존하고 실행별 다른 출력 이름을 사용한다. Python 검사 7개 통과. 웹 UI 변경이 없어 브라우저 검사는 반복하지 않았다.
