# Supabase와 Firebase의 커서 사용량·비용 비교

> 보관 기록(2026-10-22 정리): 공급자 선택 전의 계산 기록입니다. 계산 코드와 검사는 [realtime-cost](realtime-cost/)로 옮겼고 기본 검사에서는 빠졌습니다.

2026-10-19 후속: 사용자가 Firebase 사용 경험을 이유로 전환을 선택했습니다. 새 로그인은 [Firebase 설정 안내](../firebase-setup.md)를 따릅니다. 아래 비교는 선택 전의 계산·검토 기록이며 속도 우위의 실측 근거가 아닙니다.

상태: 공식 요금/한도 확인·로컬 payload 크기 확인·가정별 계산 완료. 클라우드 지연·관측 누락·로그인 성공 측정은 미실행. 갱신일: 2026-10-19 (Asia/Seoul).

## 실제 확인 범위

사용자는 비교 측정을 요청했고 양쪽 테스트 프로젝트가 아직 없다고 답했다. 저장소의 연결값이 없고 Supabase 대시보드는 로그인 전이었다. 기존 Firebase 계정의 다른 프로젝트는 테스트에 사용하지 않았다. 외부 프로젝트 생성·권한 변경·유료 결제·클라우드 부하 송신을 하지 않았다.

직접 확인한 것은 보존된 [커서 코드](../../public/collaboration.mjs)의 50ms 전송 제한과 동일 필드의 합성 JSON 크기다. UUID 형태의 scope/clientId/userId·좌표·revision·visible로 구성한 대표 payload는 196 UTF-8 bytes였다. 실제 사용자의 커서 기록을 수집한 값이나 WebSocket/TLS 바이트가 아니다. 현재 Pages는 이 실시간 커서 코드를 실행하지 않는다.

재현:

```sh
node docs/history/realtime-cost/realtime-cost.mjs
node --test docs/history/realtime-cost/realtime-cost.test.mjs
```

[계산 코드](realtime-cost/realtime-cost.mjs)는 네트워크나 키를 사용하지 않는다. 원본 결과는 로컬 `output/realtime-comparison/usage-estimates-2026-10-19.json`에 보관했다.

## 공식 조건 (확인일 2026-10-19)

| 항목 | Supabase | Firebase Realtime Database |
| --- | --- | --- |
| 커서 구현 비교안 | Realtime Broadcast, self=false | SDK로 사용자별 최신 좌표 덮어쓰기·다른 사용자 좌표 구독 |
| 주요 과금 단위 | Broadcast 송신 1건 + 수신 클라이언트마다 1건 | DB storage·다운로드 바이트, protocol/TLS 포함 |
| 무료 동시 연결 한도 | 200 | Spark 100 |
| 무료 메시지/용량 | 월 Realtime 200만 메시지 | Spark 월 다운로드 10GB·저장 1GB |
| 처리율 관련 문서 한도 | Free 100 events/s, Pro 기본 500 events/s | DB당 write 1,000/s. 처리량/지연 보장과 구분 |
| 유료 계산 조건 | 단일 Micro 프로젝트·compute credit 가정 Pro 기본 $25/월. 메시지 500만 포함, 초과 100만 묶음마다 $2.50, 올림 | Blaze 다운로드 일별 360MB 무료, 초과 $1/GB. storage 등 별도 |

출처: [Supabase 요금](https://supabase.com/pricing), [메시지 계산·묶음 올림](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages), [Realtime 한도](https://supabase.com/docs/guides/realtime/limits), [Firebase 요금](https://firebase.google.com/pricing), [RTDB 과금·overhead](https://firebase.google.com/docs/database/usage/billing), [RTDB 한도](https://firebase.google.com/docs/database/usage/limits). 문서 한도는 실측 성능 수치가 아니다.

## 전송량 계산

가정: 팀당 5명, 움직일 때 20 updates/s, 각 사람의 이동 시간 비율 20%, 다른 4명이 각각 수신. 이 활동 비율은 관찰값이 아닌 시나리오다. 월 팀 시간은 모든 팀의 회의 시간을 합한 값이다. 수신 자체를 줄이는 별도 중계/병합은 가정하지 않는다.

- 월 송신: `5 × 20 × 0.2 × 월 팀 시간 × 3600`
- 월 수신: `송신 × 4`
- Supabase 커서 메시지: `송신 + 수신`
- Firebase 애플리케이션 payload 다운로드 하한: `수신 × 196 bytes`

5명이 모두 움직이는 순간에는 송신 100/s·수신 400/s로 Supabase 기준 500 events/s다. 무료 100/s를 넘고 Pro 기본 500/s에도 여유가 없다. 평균 활동 비율이 낮다고 동시 이동 순간의 최대 부하가 사라지지는 않는다. heartbeat·Presence·다른 변경 알림까지 고려해야 한다. 이 조건에서 무료 플랜이 충분하다고 주장할 수 없다.

같은 업데이트에서 Firebase RTDB 쓰기는 100/s로 문서상의 1,000/s보다 낮다. 이 사실만으로 실제 지연이나 처리 성공을 보장하지 않는다. 최신 좌표만 저장하는 구성의 커서 부문 비교이며 Firestore에 모든 움직임을 문서 기록하는 방식을 Firebase의 대표로 두지 않았다.

## 월 비용 시나리오

아래 Supabase 열은 Pro 기본료+커서 메시지 초과분만이다. Firebase 열은 **가정한 다운로드 배수 2배**와 20일 균등 사용에서의 Blaze 다운로드 부분만이다. 2배는 측정한 overhead가 아닌 민감도 가정이다. GB=10^9로 계산했다.

| 월 누적 팀 회의 시간 | Supabase 커서 메시지 | 순수 payload 수신 | Supabase Pro 기본료+메시지 | Firebase Blaze 다운로드 부분, 2배 가정 |
| --- | ---: | ---: | ---: | ---: |
| 10시간 | 360만 | 0.564GB | $25.00 | $0.00 |
| 20시간 | 720만 | 1.129GB | $32.50 | $0.00 |
| 100시간 | 3,600만 | 5.645GB | $102.50 | 약 $4.09 |

20시간의 Supabase 초과는 220만이므로 300만 묶음에 해당하는 $7.50을 더했다. Firebase 무료량을 단순 월 10GB로 차감하지 않고 Blaze 일별 360MB를 반영했다. 같은 월 다운로드라도 하루에 몰리면 금액이 달라진다.

100시간의 Firebase 다운로드 부분은 배수 1/2/3에서 각각 $0/$4.09/$9.73으로 달라진다. 실제 wire 바이트·일별 분포가 없으므로 이 값을 청구액으로 확정하지 않는다. Spark에서 순수 payload가 월 한도 이내여도 protocol/TLS 등을 포함한 실제 사용량은 초과할 수 있다.

양쪽 모두 로그인·프로젝트 영구 데이터·파일·서버·AI·세금·다른 앱 사용량을 합친 전체 비용이 아니다. Supabase egress/connection 초과 등도 별도다. 보존된 코드는 커서가 표시된 상태에서 2초 heartbeat를 보내고 Presence도 사용하므로 위 이동 메시지 전용 계산은 총 사용량을 과소추정할 수 있다. 유료 overage는 Supabase spend cap 해제 등 계정 조건도 필요하며 실제로 변경하지 않았다.

## 판단과 남은 측정

커서의 비용 구조/문서 한도만 보면 Firebase RTDB를 진지하게 비교할 이유가 있다. ‘실시간 커서 때문에 Supabase가 더 좋다’는 이전 설명을 비용·성능 우위의 근거로 쓰지 않는다. PostgreSQL·멤버십 권한·API 연결은 아래 기능 차이/조건부 선택 이유로 구분하며 Firebase 대비 구현/운영 편의 우위를 측정하지 않았다. 최종 공급자는 바꾸지 않았다.

실제 성능 비교는 다음 조건으로 후속 수행해야 한다. 두 테스트 프로젝트·가능하면 같은 리전·같은 클라이언트 머신/SDK 버전 고정·같은 인증/권한·같은 payload와 송신 일정을 사용한다. 5인 방에서 가벼운 부하(2Hz)와 목표 부하(20Hz)를 따로 보고, 각 10초 준비·60초 측정·3회 교차 실행을 제안한다. 기간/횟수는 실험 계획이며 수행 결과가 아니다.

- 같은 프로세스의 단조 시계를 사용해 타 클라이언트가 받은 update의 p50/p95/p99를 측정한다. Firebase 본인 쓰기의 낙관적 로컬 이벤트를 전달 지연에 포함하지 않는다.
- 기대 update ID/seq와 실제 관측을 대조한다. 관측하지 못한 중간 update 비율을 TCP 패킷 손실로 부르지 않고 최신 좌표의 신선도·순서 역전과 함께 보고한다.
- SDK reconnect 후 최신 좌표 도달, 갑작스러운 퇴장 표시를 비교한다. 서로 다른 영속/비영속 전달 특성을 기록한다.
- 인증/초대 없는 계정 차단·Google OAuth 실제 성공·토큰 갱신은 기능 검증으로 따로 확인한다. Google 사용자 클릭 시간을 공급자 지연으로 비교하지 않는다.

현재 p50/p95/p99·관측 누락률·재접속 시간·로그인 성공률·실제 청구 바이트 값은 **없다**. 테스트 프로젝트가 준비되기 전 에뮬레이터나 일반 홈페이지 ping을 실서비스 성능 비교로 대체하지 않는다.

## PostgreSQL·권한·API 편의 주장 정정 (2026-10-19)

‘Supabase가 Firebase보다 세 항목에서 좋다’고 일반화할 근거는 없다.

- **PostgreSQL:** Supabase는 프로젝트에 full PostgreSQL을 제공하므로 직접 SQL·조인·제약·트랜잭션을 중심으로 설계할 때 선택 이유가 있다. Firestore/RTDB와 비교한 데이터 모델 차이다. Firebase 전체에는 [SQL Connect](https://firebase.google.com/docs/sql-connect)의 Cloud SQL for PostgreSQL·GraphQL·생성 SDK 옵션도 있다. 이를 배제하고 Firebase에 관계형 DB가 없다고 말하지 않는다. SQL Connect/Cloud SQL 비용은 위 RTDB 커서 계산과 별도다. [Supabase DB](https://supabase.com/docs/guides/database/overview)
- **멤버십 권한:** Supabase는 DB의 RLS 정책으로 제어하며 Firebase Firestore도 인증 사용자와 membership 문서의 `get`/`exists`를 이용한 Rules로 제어할 수 있다. 어느 쪽이 더 간단하고 안전한지는 구체 권한 모델과 검증에 달려 있다. 서버의 DB 권한과 클라이언트 Rules/RLS 적용 범위를 구분해야 한다. [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Firestore Rules](https://firebase.google.com/docs/firestore/security/rules-conditions)
- **API 연결:** Supabase는 스키마 기반 [Data REST API](https://supabase.com/docs/guides/api)를 제공한다. Firebase도 클라이언트 SDK·서버 SDK와 [Python ID token 검증](https://firebase.google.com/docs/auth/admin/verify-id-tokens)으로 FastAPI 연결이 가능하다. 자체 FastAPI가 필요하다는 이유만으로 Supabase가 우월하다고 결론 내리지 않는다.

보존된 우리 구현은 프로젝트 그래프를 JSONB 한 덩어리로 저장하고 멤버십만 별도 테이블로 관리한다. 본문 CRUD/권한은 FastAPI·psycopg가 처리하며 Realtime 접근에 RLS를 사용한다. 노드/엣지를 각각 정규화한 SQL 조인과 Supabase 자동 REST API의 이점을 현재 구현이 충분히 활용하고 있다고 볼 수 없다.

이미 존재하는 Supabase 전용 ID/JWT/저장 코드를 Firebase로 바꾸는 전환 비용은 있을 수 있지만 이는 현재 구현에 종속된 비용이다. 플랫폼 자체의 우위나 현재 구현의 완성도를 입증하지 않는다. 같은 프로젝트 멤버/소유자 권한·초대·노드 저장·충돌 처리·검증 사례를 각각 구현해 작업량/운영 복잡성을 비교하는 실험은 아직 하지 않았다.
