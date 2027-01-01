# LUCID(루시드) 30차 출시 전 검증

**판정은 출시 보류다.** 관리형 프로젝트, 외부 API 키, ADC, 토스 테스트 키 및 배포 호스트가 연결되지 않았다. 실제 승인, 외부 AI 호출, 외부 배포는 수행하지 않았다.

## 실행 결과

| 범위 | 관찰 결과 | 미검증 |
|---|---|---|
| 데이터베이스 | PostgreSQL 17 + pgvector와 로컬 Supabase Auth의 빈 DB에 마이그레이션 26개 순서대로 적용. public 테이블 RLS 누락 0개 | 관리형 권한, 풀러, TLS, 백업 정책 |
| 인증 | GoTrue v2.200.0 로컬 이메일 가입, 비밀번호 재로그인, 사용자 조회, 약관·연령 확인 API 통과 | 로컬 이메일 자동 확인 사용. SMTP, 실제 확인 링크와 OAuth |
| 결제 흐름 | 같은 계정에서 5000 충전 → 대화 5턴 → 5턴 요약 저장 → 전액 환불. 중복 승인·취소 각각 원장 한 건. 잔액 원복 | 결제사 응답은 모의. 브라우저 결제창, 실제 테스트 승인 및 웹훅 |
| 과금 흐름 | 별도 DB에서 Anthropic SDK에 모의 스트림과 구조화 응답 주입. 10+11+12+13+14=60 차감, 보류 0, 요약 후 10 복귀. 본문 5·관계 5·요약 1건 사용량 및 양수 원가 기록 | 실제 모델 ID 지원, 실측 지연, 비용과 캐시 적중률 |
| Vertex | SDK 테스트에서 모의 ADC와 SSE로 프로젝트·모델 URL, 인증 헤더, 출력 및 사고 토큰 집계 확인 | 실제 IAM, 할당량, 계정별 모델 권한 |
| 정합성 | 두 E2E의 release-check.sql 이상 0건 | 운영 데이터와 결제사 대사 |

결제 시나리오는 무료 모의 턴이므로 충전액이 미사용 상태다. 유료 경로는 가입 크레딧을 쓴다. 사용한 주문의 전액 환불 거절은 tests/payments.mjs에서 별도로 확인한다. 모든 E2E는 HTTP API 수준이다.

## 로컬 재현

Node 24, npm ci, PostgreSQL 17 + pgvector가 필요하다. 각 실행마다 새 로컬 lucid_load_* DB를 준비한다. 외부 환경 파일이 없는 작업 디렉터리를 사용한다.

1. anon, authenticated 역할과 auth 스키마를 준비한다. 실제 로컬 가입 검증에는 동일 DB에 GoTrue를 연결한다. 127.0.0.1:55439에만 바인딩하고 일회용 JWT 비밀키, 이메일 로그인과 로컬 자동 확인을 사용한다. GoTrue 기동 후 auth.users와 auth.uid()를 확인한다. 간이 인증 모드는 auth.users(id uuid primary key), auth.uid()만 있어도 된다.
2. supabase/migrations 파일을 순서대로 각 파일별 단일 트랜잭션으로 적용한다. 55433 포트를 비운다.
3. 아래 로컬 전용 빌드를 사용한다. 두 번째 실행은 별도 DB를 사용한다. 데이터는 확인용으로 남는다.

```sh
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55433 NEXT_PUBLIC_SUPABASE_ANON_KEY=demo NEXT_TELEMETRY_DISABLED=1 npm run build
LOAD_DATABASE_URL=postgres://postgres@127.0.0.1:5432/lucid_load_auth npm run e2e:local -- --gotrue
LOAD_DATABASE_URL=postgres://postgres@127.0.0.1:5432/lucid_load_metered npm run e2e:local -- --metered
```

## 외부 연결 후 점검 순서

- 관리형 Supabase 스테이징부터 적용한다. 마이그레이션 권한과 앱 계정을 구분하고 pgvector, auth.uid(), 외래 키, RLS 및 서버 전용 테이블 접근권한을 대조한다. 전체 행을 볼 수 있는 점검 계정으로 `psql -X -v ON_ERROR_STOP=1 -f scripts/release-check.sql`을 실행한다. 앱 계정의 TLS는 verify-full로 검증한다. 풀러 연결에서 트랜잭션 잠금과 스트리밍 요청을 확인한다.
- 토스 테스트 배포는 CHAT_MODE=mock, TOSS_MODE=test, 한 쌍의 test_ck_ 및 test_sk_ 키로 구성한다. /credits에서 본인 테스트 계정으로 5000원 결제, 성공 리디렉션, 중복 새로고침, 실패·취소, 미사용 전액 환불을 확인한다. PAYMENT_STATUS_CHANGED를 /api/payments/webhook에 연결하고 결제사 조회 결과·원장·지갑을 대조한다.
- 유료 AI 스테이징은 별도 프로젝트에서 CHAT_MODE=claude, TOSS_MODE=off, 서버 Anthropic 키와 Vertex 프로젝트·ADC를 사용한다. 모델 ID와 요율은 실제 계정에서 확인한다. 검증용으로 이메일 확인과 약관 동의를 마친 계정에 충분한 별도 크레딧을 둔다. STAGING_ORIGIN(경로 없는 HTTPS 주소), STAGING_ACCESS_TOKEN, STAGING_CLAUDE_MODEL, STAGING_VERTEX_MODEL, STAGING_MAX_CREDITS를 검증 프로세스에만 주입한다. `npm run e2e:staging -- --spend`는 새 방에서 Claude 3턴과 Vertex 2턴을 번갈아 전송하고 요약과 잔액을 확인한다. 실제 비용이 발생하며 사용자 크레딧 상한은 공급자 청구 한도와 별개다. 중단 시 이미 완료된 턴과 테스트 방이 남는다.
- 운영 웹은 Node 24에서 공개 Supabase URL과 공개 키를 빌드 시 주입하고 다시 빌드한다. 서버 키는 런타임에만 제공한다. 기본 start는 루프백 전용이다. 컨테이너 내부에서는 `npm run start:container`와 PORT를 사용하고 외부 직접 접근을 막는다. 신뢰 프록시가 단일 IP 헤더를 덮어쓰게 하고 SSE/텍스트 스트리밍 버퍼링을 끈다. 요청 제한 시간은 90초 생성과 정산 여유를 포함해 검증한다. Cloudflare용 어댑터와 배포 설정은 현재 레포에 없다.
- 운영 웹은 MEMORY_INLINE=off로 설정하고 worker, payments:worker, monitor, privacy:worker를 각각 상시 실행한다. 백업은 RECOVERY.md에 따라 격리한다. 감시 웹훅은 감시 전용이다. DB 연결 합산, 관리자 TOTP, 법적 고지, 개인정보 보존기간, 무료 지급액, 매출 연동 예산, 장애·복구 알림을 확인한다.
- `npm run security:check`는 운영 전용이다. 빈 환경에서는 25개 실패, .env.example에서는 11개 실패를 확인했다. 미설정 항목이 포함된 수치다. 운영 키를 테스트 배포에 넣어 통과시키지 않는다. 실제 환경에서 다시 실행하고 외부 점검 결과를 함께 기록한다.
