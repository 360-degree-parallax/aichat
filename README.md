# FEVER(피버)
한 회차를 씬(SCENE)과 스토리(STORY)로 이어 읽고, 챗(CHAT)에서 인물과 대화하는 서비스.

- [기능과 플레이 예시](features.md)
- [작가 스튜디오와 프론티아 비교](studio.md) · 00은 현장 확인, 28은 노벨과 드라마 비교 및 적용 기준
- [데이터베이스와 API](database.md)
- [프론트엔드 연동 명세와 검증 범위](API.md)
- [디자이너를 위한 Claude 스킬과 참고 자료 10선](design-skills.md)

검색 가능한 studio.html은 내려받아 브라우저에서 연다. 원고 수정 후 Pandoc과 Python 3이 설치된 환경에서 `python3 render.py`로 갱신한다. 실제 계정의 초안 주소와 원고는 저장하지 않는다.

## 로컬 챗 시작

Node.js 24 LTS와 실행 중인 Docker가 필요하다. 저장소 루트에서 실행한다.

```sh
npm ci
npm run local
```

첫 설치에는 npm 패키지와 Docker 이미지 다운로드가 필요하다. [FEVER(피버)](http://127.0.0.1:3000)를 연다. 처음에는 공개 작품이 없으니 스튜디오에서 작품을 만들어 발행한다. 로컬 Supabase를 시작하고 SQL 마이그레이션을 적용한 뒤 접속 정보를 Next.js에 자동으로 넘긴다. Supabase 계정이나 Vercel 가입은 필요 없다. 3000번과 Supabase 기본 포트(54321 등)를 비워 둔다. Docker가 공개 네트워크에 포트를 노출하지 않도록 개발 머신의 방화벽을 확인한다.

- 통합 테스트만 실행할 때는 3000번 포트를 비우고 `npm run test:local`을 실행한다. 테스트에 필요한 Supabase 서비스만 시작하고 로컬 모의 응답 서버가 준비되면 전체 테스트를 실행한다. 종료 시 앱 서버는 자동으로 닫힌다. 로컬 DB와 테스트 데이터는 유지되며 `npm run db:stop`으로 중지할 수 있다.
- 기본 모드는 입력 일부를 되돌려 주는 모의 스트림이다. 모델 호출과 비용이 없다. 별도 터미널에서 서버 실행 중 `npm test`로 모의 채팅, 인증, 중복 방지, 계정 격리를 검사한다.
- 실제 Claude를 쓰려면 `.env.example`을 `.env.local`로 복사한다. CHAT_MODE를 claude로 바꾸고 ANTHROPIC_API_KEY와 계정에서 사용할 수 있는 ANTHROPIC_MODEL ID를 지정한 뒤 서버를 재시작한다. 방 설정, 대화 및 추출 기억이 Anthropic으로 전송되며 요금이 발생한다. 키는 브라우저에 입력하거나 커밋하지 않는다.
- 브라우저별 익명 계정으로 여러 대화방을 사용할 수 있다. 브라우저 저장소 삭제 시 기존 기록에 다시 접근할 수 없다. 완료된 턴은 로컬 DB에 남는다. 중단하려면 Ctrl+C 후 `npm run db:stop`을 실행한다.
- 기존 DB에 새 마이그레이션을 적용하려면 `npx supabase migration up --local`을 사용한다. `npm run build`로 타입과 프로덕션 빌드를 확인한다.

### 채팅 API

모든 요청은 Supabase Bearer 토큰을 사용한다. 본문은 JSON이며 ID는 UUID다. chatId를 생략하면 기본 방을 쓴다.

| 요청 | 동작 |
|---|---|
| GET /api/chats | 내 방 목록 |
| POST /api/chats | `{"title":"비 오는 밤","character":"서점 주인","persona":"단골","pinned":"첫 만남은 봄"}`에서 뒤 두 필드는 선택 사항이다. 생성된 id를 반환한다. |
| GET /api/chat?chatId=… | 방 설정, 선택한 head, 전체 턴의 부모 관계, 현재 경로의 최근 12턴과 기억을 반환한다. chatId 생략 시 기본 방을 열거나 생성한다. |
| POST /api/chat | requestId, text, 선택적 chatId와 expectedHead를 받는다. text 대신 regenerate를 true로 보내면 현재 질문에 대한 새 답변을 만든다. 응답은 텍스트 스트림이며 X-Turn-Id가 새 head가 된다. |
| PATCH /api/chats | chatId와 head 또는 pinned를 전달한다. 이전 턴을 선택하고 새 질문을 보내면 분기된다. head가 null이면 처음으로 돌아간다. |
| DELETE /api/chats | chatId를 보내면 모든 분기와 기억을 지운다. 본문 없는 사용량 로그는 유지한다. |

같은 방의 동시 생성과 오래된 expectedHead는 409, 잘못된 입력은 400, 미인증은 401, 다른 사람의 방은 404, 중복 요청 또는 계정당 최근 24시간 100회 초과는 429다. 중단·실패한 턴은 선택 경로에 넣지 않는다.

### 감정과 관계 자동 판정

CHAT_MODE=claude에서 작가 규칙과 일치하면 해당 규칙만 적용한다. 그 외에는 캐릭터, 페르소나, 직전 관계 상태, 최근 두 턴과 현재 입력을 별도의 Claude 호출에 보내 호감도와 신뢰도 변화량(각 -3~3), 기분과 관계 명칭을 판정한다. 최종 수치는 0~100으로 제한한다. 구조 검증 실패나 8초 시간 초과 시 기존 관계를 유지한다. 실제 응답이 완료돼야 변경이 저장된다. RELATION_MODE=rules로 자동 판정 호출을 끌 수 있다. 모의 모드에서는 작가 규칙만 적용한다.

### 계층 기억

채팅방별로 5·10·20턴 중 선택하며 기본은 10턴이다. 매 답변이 완료될 때 마지막 요약 구간 이후 쌓인 턴이 설정값 이상이면 해당 답변까지 L1을 생성한다. 연속된 하위 요약 세 개를 모아 L2, L3로 통합한다. 기본값을 유지하면 10·30·90턴 단위다. 각 턴에 당시 설정을 기록해 기존 8턴 기억과 분기별 경계를 유지한다. GET /api/chat의 memory 배열에는 선택된 구간의 level, fromTurn, toTurn이 포함된다. 세부 사실 검색은 모든 조상 L1을 대상으로 한다.

기본적으로 Next.js after가 방별로 최대 세 작업을 시도하며 독립 워커와 같은 큐에서 처리한다. 모의 요약은 사용자 문장을 줄인 테스트용이다. Claude는 대화 원문 또는 하위 요약을 별도 요청으로 처리한다. ANTHROPIC_SUMMARY_MODEL과 ANTHROPIC_RELATION_MODEL을 비우면 ANTHROPIC_MODEL을 사용한다.

### 채팅 토큰과 캐시

- CHAT_INPUT_TOKENS 기본 40000, CHAT_OUTPUT_TOKENS 미설정 시 플롯 작품 2048, 일반 채팅 1024, 생각을 끌 수 없는 Opus는 4096. 생각 토큰도 이 한도를 쓰므로 모든 Claude 요청은 src/lib/thinking.ts에서 Haiku와 Sonnet의 생각을 끄고 Opus는 effort low로 보낸다. 두 설정은 채팅 본문 요청에 적용한다. 별도의 관계 판정과 기억 추출에는 각각 출력 상한 512, 2200을 사용한다. 판정·요약도 과금되며 판정과 토큰 계산은 첫 응답 지연을 늘릴 수 있다.
- 고정 규칙과 방 설정, 요약 최대 12개, 요약 이후 원문 최대 12턴(20턴 주기는 최대 20턴), 현재 관계·로어북·관련 사실 최대 5개와 입력을 조립한다. Claude의 count_tokens API로 전송 전 추정하고 초과하면 낮은 순위의 사실, 오래된 대화 쌍과 요약부터 줄여 다시 검사한다. 모의 모드는 코드 포인트 수, 실제 카운트 장애 시 UTF-8 바이트 기반 근삿값을 사용한다. 필수 내용만으로 초과하면 HTTP 413을 반환한다. 이때도 이미 수행한 판정 비용과 요청 횟수는 발생할 수 있다.
- CLAUDE_CACHE=on이면 고정 시스템 설정, 페르소나·고정 메모·시작 장면, 마지막 과거 답변에 Anthropic ephemeral 캐시 지점을 둔다. 이번 발화에 따라 달라지는 정보는 뒤에 배치한다. 모델별 최소 길이, 동일한 접두부와 유효 시간에 따라 적중 여부가 달라진다. 쓰기 비용이 발생할 수 있으며 off로 비활성화한다.
- generation_logs.usage의 prompt에는 추정 방식과 입력량, judgment에는 판정 출처와 성공 시 사용량, cacheRead와 cacheWrite에는 채팅 모델의 캐시 토큰 수를 기록한다. 요약 사용량은 memory_segments.usage에 남는다. 로컬에서 `node --test tests/context.mjs`로 실제 API 호출 없이 판정과 예산 처리를 확인할 수 있다.

공개 전 실제 모델 단가와 환율, 프록시 신뢰 경계, 가입 단계의 자동화 방지, 예산 경보 수신 체계를 검증한다. [관리자 페이지 계획](ADMIN.md)을 참고한다.

### 개발용 크레딧과 모델별 원가

GET /api/wallet은 인증 사용자 본인의 balance(잔액), held(예약액), available(가용액), turnPrice(다음 생성 가격), ledger(최근 50건), costs24h(최근 24시간 모델·단계별 원가)를 반환한다. 클라이언트에서 잔액을 변경할 수 없다. 충전과 미사용 주문 전액 환불은 결제 API에서 처리한다.

- 회원과 게스트 모두 지갑을 처음 조회하거나 사용할 때 WELCOME_CREDITS(기본 450)를 계정당 한 번 지급한다. 기존 지급 기록과 잔액은 보존한다. Claude 답변과 재생성은 모델별 다음 턴 가격을 예약하고 성공 시 한 번 차감한다. 모의 모델은 무료다. 판정·요약에는 별도 크레딧을 부과하지 않는다.
- 가용액 부족 시 HTTP 402로 거절한다. 실패와 중단 시 예약을 해제한다. 서버 종료 등으로 남은 예약은 2분 경과 후 다음 지갑 조회나 새 생성 접수 시 해제한다. 방 삭제로 원장이나 사용량이 초기화되지 않는다.
- 개발용 추가 지급은 지갑이 생성된 뒤 DB 관리자만 SQL로 실행한다. 예를 들어 `select public.grant_credits('사용자 UUID', 50, 'test-001');`은 같은 계정·참조 키로 한 번만 성공한다. 참조 키에 개인정보를 쓰지 않는다.
- MODEL_RATES_USD는 모델 ID별 100만 토큰당 달러 단가다. 소수점 세 자리까지 지원한다. 아래는 계산 예시이며 실제 공급자 가격표에 맞춰 모델 ID와 단가를 교체한다.

```dotenv
MODEL_RATES_USD={"example-model":{"input":3,"output":15,"read":0.3,"write":3.75}}
```

입력 합계에서 캐시 읽기·쓰기를 분리한 뒤 일반 입력, 출력, 캐시 읽기, 쓰기를 각각 계산한다. 호출 당시 단가와 토큰 수를 model_attempts에 보관한다. known_nusd는 확인 가능한 금액만 합산한 문자열이며 10억으로 나누면 USD다. 단가 미설정·사용량 누락 등은 unknown 건수에 포함한다. 기록 전 서버가 종료된 시도, 별도 할인·세금·구간별 과금은 반영되지 않으므로 공급자 청구와 대조해야 한다. 마이그레이션 이전 사용량은 소급 청구하지 않는다.

### 컴퓨터를 끄고도 사용하려면

관리형 Supabase에 마이그레이션과 인증 설정을 적용하고 앱도 별도 호스팅한다. 기존 로컬 데이터는 자동 이전되지 않는다. Cloudflare Workers를 선택할 경우 OpenNext 어댑터, nodejs_compat, 관리형 DB 풀러 연결과 스트리밍을 배포 전에 검증한다. DATABASE_URL 및 Anthropic 설정은 서버 시크릿으로, NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_ANON_KEY는 빌드 시 공개 설정으로 제공한다. 관리형 환경에서는 대화가 클라우드 DB에 저장된다. 실제 배포 설정 및 데이터 이전은 이 로컬 데모에 포함되지 않는다.

### 캐릭터와 로어북

현재는 개인용 캐릭터 라이브러리다. 아래 API도 사용자 인증이 필요하다. 캐릭터 생성 예시 (`POST /api/characters`)

```json
{
  "name": "해원",
  "description": "섬의 안내인. 짧은 존댓말로 이야기한다.",
  "initial": {"affinity": 10, "trust": 0, "status": "초면", "mood": "평온"},
  "rules": [
    {"keywords": ["약속할게"], "affinity": 2, "trust": 5, "status": "동행", "mood": "안도"},
    {"keywords": ["거짓말이야"], "affinity": -3, "trust": -5, "mood": "경계"}
  ],
  "lorebook": [
    {"key": "등대", "keywords": ["등대", "lighthouse"], "content": "등대 열쇠는 파란 화분에 있다.", "minTrust": 5, "priority": 90, "enabled": true}
  ]
}
```

| 요청 | 입력과 결과 |
|---|---|
| GET /api/characters | 내 캐릭터의 id, version, name 목록 |
| GET /api/characters?id=UUID | 현재 판본의 id, version, profile |
| POST /api/characters | name(1~60자)과 기본 설정 합계 1~20,000자가 필수. 201과 첫 판본을 반환한다. |
| PATCH /api/characters | `{"id":"UUID","version":1,"changes":{"name":"여름"}}`은 이름만 바꾼다. 배열은 전체를 교체한다. |
| DELETE /api/characters | `{"id":"UUID","version":2}`로 라이브러리에서 삭제한다. |
| POST /api/lorebook | `{"characterId":"UUID","text":"약속할게. 등대로 가자."}`로 활성 항목과 관계 변화를 미리 본다. initial 대신 state를 전달할 수도 있다. 저장하거나 모델을 호출하지 않는다. |
| POST /api/chats | `{"title":"여름 섬","characterId":"UUID"}`로 현재 판본을 복사한다. 기존 직접 입력 필드 character와 characterId 중 하나만 사용한다. |

편집과 삭제에는 현재 version을 보낸다. 값이 오래됐으면 409를 반환한다. 로어북을 편집하려면 profile.lorebook을 읽어 항목을 추가·수정·제거하고 changes.lorebook에 전체 배열을 전송한다. 빈 배열은 모두 제거한다. 캐릭터 수정과 삭제는 기존 방에 복사된 설정에 영향을 주지 않는다. 기존 복사본과 대화까지 지우려면 해당 방도 삭제한다.

### 관계와 기억의 적용 순서

1. 기본 상태는 호감도(affinity) 0, 신뢰도(trust) 0, 관계(status) 초면, 기분(mood) 평온이다. 현재 사용자 입력을 유니코드 NFKC로 정규화하고 대소문자를 무시한 부분 문자열로 검사한다. rules 최대 30개 중 키워드 하나라도 맞는 첫 규칙만 적용한다. 턴별 변화량은 각 -10~10이며 결과는 0~100에 제한한다. 지정하지 않은 값은 유지한다. 부정문이나 인용도 일치할 수 있으므로 구체적인 표현을 권장한다.
2. 변경된 관계로 로어북을 평가한다. key가 고유한 항목 최대 50개, 항목별 키워드 1~10개, 내용 최대 500자다. enabled 기본값은 true, minTrust와 minAffinity는 0, priority는 50이다. 두 하한을 충족하고 키워드가 맞으면 높은 우선순위부터 최대 3개, 키와 본문을 포함해 약 1,500토큰까지 포함한다. 동점은 배열 순서로 처리한다. 관계 조건은 연출용이며 비밀 데이터 접근 제어에 사용하지 않는다.
3. 활성 항목과 현재 관계를 캐릭터·기억과 함께 모델에 전달한다. 모의 모드에서는 첫 활성 항목 본문을 확인할 수 있다. 개인 캐릭터의 성공한 턴에 상태와 활성 키를 저장한다. 작품 방은 키를 공개하지 않는다. GET /api/chat 응답의 relationship과 activeLore로 확인한다. 재생성은 부모 턴에서 다시 계산한다.
4. GET /api/relationships?chatId=UUID로 선택 경로의 현재 상태와 이력을 조회한다. PATCH /api/relationships에 `{"chatId":"UUID","expectedHead":"현재 턴 UUID","changes":{"mood":"긴장","trust":25}}`를 보내 직접 보정한다. 빈 방은 expectedHead에 null을 넣는다. 보정은 해당 시점의 상태를 바꾸며 이미 생성된 답변은 다시 쓰지 않는다. 생성 중이거나 선택이 바뀌었거나 후속 턴이 있는 과거 시점은 409로 거절한다.

### 로컬 장기기억 검색

PostgreSQL에 pgvector 확장이 필요하다. Supabase 로컬 DB는 기존 설치라면 `npx supabase migration up --local`로 마이그레이션을 적용한다. 기본값은 키워드 검색이다. 의미 검색을 켜려면 Next.js를 실행하는 컴퓨터에 Ollama를 설치하고 다음 순서로 준비한다.

1. Ollama를 실행한 뒤 `ollama pull embeddinggemma`로 모델을 한 번 내려받는다.
2. `.env.local`에 `LOCAL_EMBED_MODEL=embeddinggemma`를 추가하고 앱을 재시작한다. 로컬 모델만 사용하며 요청은 서버의 127.0.0.1:11434/api/embed로 전송한다. 모델이나 태그를 바꾸면 해당 이름으로 인덱스를 다시 만든다. 같은 태그로 다른 가중치를 덮어쓰지 않는다.
3. 성공한 답변 뒤 현재 경로에서 아직 색인되지 않은 L1 사실을 최신순으로 최대 24개씩 벡터화한다. 처음부터 벡터가 필요한 기존 방은 아래 index 요청을 indexed가 0일 때까지 실행한다. 요약이 생기기 전에는 검색할 사실도 없다.

`POST /api/memories`에 다른 채팅 API와 같은 Bearer 토큰을 보낸다. 두 동작 모두 Claude 호출과 크레딧 차감이 없다.

| JSON 본문 | 결과 |
|---|---|
| `{"action":"index","chatId":"방 UUID"}` | 현재 head와 새로 저장한 사실 개수 indexed. 비활성 또는 색인 장애 시 503 |
| `{"action":"search","chatId":"방 UUID","text":"내 반려동물은?"}` | head, mode, hits. 각 결과에 원문 fact, 출처 endId와 ordinal, 키워드·의미 일치 여부와 합산 순위 점수를 포함 |

현재 선택한 조상 턴만 대상으로 키워드 순위와 코사인 유사도 0.45 이상인 의미 검색 순위를 결합한다. 각 목록에서 0부터 시작하는 순위에 대해 1/(20+순위)를 더한다. 중복을 제거하고 동점은 최신순으로 정렬한다. 일치 항목이 부족하면 최근 사실을 채워 최대 5개를 반환한다. 채팅 입력에서는 토큰 예산에 따라 일부가 빠질 수 있다.

검색 모드는 keyword(비활성 또는 사실 없음), unindexed(해당 모델의 벡터 없음), hybrid(두 검색 경로 사용), fallback(장애 또는 질의 임베딩 1.8초 초과)이다. 채팅의 generation_logs.usage.prompt.retrieval에도 저장된다. 분기를 바꾸면 다른 경로의 벡터는 검색에서 제외되고 방 삭제 시 벡터도 함께 삭제된다.

### 비공개 캐릭터 이미지와 장면

기존 DB에는 20260107000000_assets.sql까지 적용한다. 로컬 MVP에서는 PostgreSQL에 WebP를 저장하므로 이미지 수에 따라 DB와 백업 크기가 증가한다. 모든 요청에 사용자 Bearer 토큰이 필요하다.

- POST /api/assets?kind=portrait&name=...&alt=... 에 PNG, JPEG, WebP 바이너리를 해당 Content-Type으로 전송한다. 종류는 portrait, expression, background 중 하나다. 이름과 대체문은 URL 인코딩한다. 입력 및 변환 결과는 각각 15 MiB, 입력은 1600만 픽셀까지 허용한다. 방향을 보정하고 메타데이터를 제거한다.
- GET /api/assets 는 크기와 투명 여부를 포함한 목록을 반환한다. GET /api/assets?id=UUID 로 이미지를 받아 Blob URL로 표시한다.
- PATCH /api/assets 에 JSON으로 id, name, alt를 보낸다. DELETE는 id만 받으며 캐릭터나 대화방에서 참조 중이면 409를 반환한다. 이미지 교체 시 새로 업로드한다.

캐릭터 생성 또는 수정 시 다음 visuals 필드를 사용한다. 각 ID는 본인이 올린 해당 종류의 UUID로 바꾼다. 수정 시 visuals 전체가 교체된다.

```json
{
  "visuals": {
    "portrait": "기본 인물 ID",
    "background": "기본 배경 ID",
    "expressions": [{ "mood": "기쁨", "assetId": "표정 ID" }],
    "scenes": [{ "keywords": ["등대"], "assetId": "등대 배경 ID" }]
  }
}
```

GET /api/chat?chatId=UUID 의 scene.portrait과 scene.background는 방 생성 시점의 설정으로 계산한다. 현재 감정에 맞는 표정이 없으면 기본 인물을 사용한다. 현재 분기에서 키워드를 포함한 가장 최근 사용자 발화를 찾고 여러 규칙이 맞으면 배열 순서를 따른다. 기본 이미지도 없으면 null이다. 이미지 데이터는 Claude에 보내지 않는다.

### 작품 방의 씬과 스토리

20260108000000_story.sql을 적용한다. 기존 방은 챗으로 유지된다.

1. POST /api/chats 요청에 `"story": true`를 추가한다. characterId를 쓰면 캐릭터의 표정과 배경도 함께 고정된다. 직접 입력한 character의 첫 줄은 대표 화자 이름으로 사용한다.
2. POST /api/chat으로 첫 발화를 보낸다. 스트림은 연출 태그가 포함된 원문이다. 완료 후 GET /api/chat?chatId=UUID&mode=vn 또는 mode=novel로 reader를 읽는다. API에서 vn은 씬, novel은 스토리다. 기본값은 novel이다. 활성 분기의 전체 턴을 반환하며 모드 전환에는 추가 생성 비용이 없다.
3. reader.turns의 각 턴은 stage에 배경과 대표 인물 이미지를 담는다. vn의 frames와 novel의 paragraphs는 같은 id, kind, speaker, text를 공유한다. frames의 portrait는 대표 화자만 표시한다. 다른 화자는 이름으로 구분한다. paragraphs의 display는 따옴표와 화자명을 포함한다. 모든 문자열은 일반 텍스트로 렌더링한다.
4. reader.choices에서 선택하면 POST /api/chat에 아래 형식으로 보낸다. choice는 0부터 시작하며 expectedHead는 조회한 room.head다. 서버에서 저장된 선택 문구를 찾아 발화로 사용한다. 이미 분기가 이동했거나 해당 선택지가 없으면 409를 반환한다.

```json
{
  "chatId": "방 UUID",
  "requestId": "새 요청 UUID",
  "expectedHead": "현재 턴 UUID",
  "choice": 0
}
```

PATCH /api/chats로 이전 head에 돌아가 다른 선택지를 고르면 별도 분기가 생긴다. 직접 text를 보내도 된다. 모델이 유효한 선택지를 두 개 이상 주지 않으면 기본 제안 두 개를 사용한다. 선택지는 대화 본문과 별도 저장하고 실제로 선택한 발화만 이후 대화 기억에 포함한다.

### 제작자 스튜디오 API

20260109000000_studio.sql까지 적용한다. 모든 요청은 Bearer 인증을 사용한다. POST /api/works에 title만 보내도 비공개 초안이 생긴다. GET /api/works는 내 작품, GET /api/works?id=UUID는 초안과 발행 이력, 검사 결과를 반환한다.

PATCH /api/works에 id와 조회한 version을 포함한다. 아래는 초안 전체를 저장하는 예시다. 저장할 때 생략한 선택 필드는 기본값으로 초기화된다.

```json
{
  "id": "작품 UUID",
  "version": 1,
  "action": "save",
  "draft": {
    "title": "여름 섬",
    "intro": "섬에서 보내는 하루",
    "world": "하루에 한 번 배가 들어오는 섬",
    "cast": [{"name":"윤","description":"섬 안내인"},{"name":"진","description":"선장"}],
    "prologue": "뱃고동이 울렸다.",
    "starts": [{"title":"첫 만남","scene":"윤이 부두에서 손을 흔든다."}]
  }
}
```

- 변경마다 version이 증가한다. 오래된 요청은 409를 반환한다. 저장은 최신 초안을 덮어쓰며 발행본은 별도로 보존한다.
- publish에는 summary와 rightsConfirmed=true가 필요하다. 발행 직전 version이 공개판 번호가 된다. 기본 설정, 등장인물 1~50명, 시작점 1~10개를 검사한다. 이름이나 시작점 제목 중복 등은 422로 반환한다.
- rollback과 edition으로 공개판을 교체한다. withdraw는 신규 입장을 중지한다. 비공개 상태에서만 DELETE /api/works에 id와 version을 보내 작품과 판본을 삭제할 수 있다.
- GET /api/works?scope=public에서 공개판 번호와 시작점 목록을 읽는다. POST /api/works/play에 id, version, start(0부터 시작)를 보내 독자 방을 만든다. 작가는 preview=true와 초안 version으로 테스트 방을 만든다. 대화 생성에는 기존 요금 및 한도가 적용된다.
- 방의 id로 기존 채팅 API를 사용한다. reader.opening에 프롤로그와 선택한 장면이 들어 있다. **프롤로그와 선택한 장면은 독자가 볼 수 있다. 세계관과 인물 설명은 독자용 응답에 포함되지 않지만 모델의 답변에 반영될 수 있다. 모두 작품 삭제 이후에도 기존 방에 남는다.** 비밀 설정이나 개인정보를 넣지 않는다. 작가의 개인 캐릭터와 이미지는 연결하지 않는다.

### 화면 구성

20260130000000_studio_settings.sql까지 적용한다. 로그인하지 않은 사람은 게스트로 시작한다.

| 주소 | 화면 |
|---|---|
| / | 홈 |
| /search | 검색. tag, genre, place, shelf, sort를 주소로 받는다 |
| /works/UUID | 작품 상세. 목록에서 누르면 목록 위에 열린다 |
| /start/UUID?start=0 | 이름 정하고 시작 |
| /play/방 UUID | 플레이. 그림과 글 방식을 바꿀 수 있다 |
| /book/방 UUID, /news/방 UUID | 수첩, 소식 |
| /talks, /library, /me, /notices | 챗, 보관함, 마이, 알림 |
| /authors/UUID | 작가 |
| /studio, /creator | 스튜디오, 작가 통계 |

읽는 방식, 글자 크기, 모델, 최근 검색어는 이 브라우저에만 저장한다. 소식은 이미 나눈 대화에서 만들며 AI를 따로 부르지 않는다. 처음 열면 /safety에서 나이와 약관을 확인한 뒤 보던 화면으로 돌아온다. 홈 배너에는 운영자가 고른 작품이 먼저 나온다. 기본 방과 직접 만든 캐릭터 방은 API로만 쓸 수 있다.

### 탐색·소셜·내 서재

20260110000000_discovery.sql까지 적용한다. 모든 요청은 Bearer 인증이 필요하다.

- 작품 draft에 genre(30자), tags(각 30자, 최대 10개), secretPrompt(기본 설정 총량에 포함)를 선택적으로 저장한다. 초안 전체 저장 시 누락된 값은 초기화된다. world와 인물 설명은 독자용 응답에 포함되지 않는다. secretPrompt는 입장 시 서버 전용 테이블로 복사하고 Claude 시스템 지침에 포함한다. 검색과 독자용 방 조회에는 원문이 포함되지 않는다. 모델이 내용을 답변에 반영하거나 재현할 수 있으므로 개인정보나 인증키를 넣지 않는다.
- GET /api/works?scope=public에 q(제목·소개·장르·태그 부분 검색), genre, tag, author, id를 조합한다. sort는 latest(현재 판본 발행일), popular(현재 좋아요 수), trending(최근 7일에 등록해 유지 중인 좋아요 수)을 지원한다. shelf는 liked, bookmarked, following 중 하나다. offset부터 최대 30개씩 반환한다.
- POST /api/social에 kind와 workId를 전송한다. like와 bookmark는 같은 요청을 반복해도 한 번만 적용된다. follow는 workId 대신 공개 카드의 author를 보낸다. 취소할 때 같은 본문으로 DELETE한다.
- comment는 body, review는 body와 rating(1~5)을 추가한다. 작품당 계정별 리뷰 하나를 갱신한다. 작가는 자기 작품에 좋아요나 리뷰를 남길 수 없다. GET /api/social?workId=UUID&offset=0은 공개작의 댓글과 리뷰를 30개씩 반환한다. DELETE /api/social에 kind=feedback과 id를 보내 본인 글을 삭제한다.
- report는 workId, reason과 선택적으로 feedbackId를 받는다. 신고는 비공개로 접수하며 신고된 글의 본문은 삭제 후에도 보존한다. 운영자 처리 화면이나 자동 제재는 포함하지 않는다.
- GET /api/library는 테스트 방을 제외한 내 작품 플레이 기록과 팔로우한 작가 ID를 반환한다. sessions의 id를 GET /api/chat의 chatId로 사용해 기존 판본을 이어 읽는다.

### 회원과 운영

20260111000000_accounts.sql까지 적용한다. /login은 Supabase 이메일·비밀번호(메일 확인은 Supabase의 Confirm email 설정을 따름), Google, 카카오 로그인과 현재 기기 로그아웃을 지원한다. 게스트 세션을 다른 계정으로 바꾸면 기존 기록이 자동 이전되지 않는다. 로컬 이메일은 Supabase CLI의 메일함에서 확인한다. 비밀번호 재설정 메일은 /login으로 돌아온다. 로그인 후에는 보던 화면(next)으로 돌아간다. Google과 카카오는 /login?from=제공자&next=경로로 돌아오므로 Supabase Redirect URLs에 앱 원점/** 을 등록한다. 등록하지 않으면 Site URL로 돌아간다. 로컬에서는 http://127.0.0.1:3000 을 사용한다.

소셜 로그인은 외부 제공자 연결이 필요하다. 사용할 제공자만 Supabase Auth에서 활성화한다. 로컬의 경우 아래 설정을 supabase/config.toml에 추가하고 환경 변수로 발급받은 키를 전달한 후 Supabase를 재시작한다. 각 제공자에 로컬 콜백 http://127.0.0.1:54321/auth/v1/callback 을 등록한다. 운영에서는 해당 프로젝트의 Auth 콜백 URL을 사용한다.

```toml
[auth.external.google]
enabled = true
client_id = "env(GOOGLE_CLIENT_ID)"
secret = "env(GOOGLE_CLIENT_SECRET)"

[auth.external.kakao]
enabled = true
client_id = "env(KAKAO_CLIENT_ID)"
secret = "env(KAKAO_CLIENT_SECRET)"
```

회원 API에는 기존 Bearer 토큰을 전달한다.

- GET /api/account는 본인 id, 프로필, 페르소나, 차단 목록과 최근 인앱 알림 100건을 반환한다. ?id=UUID로는 공개 프로필만 조회한다.
- PATCH /api/account에 kind=profile과 nickname(2~24자), bio를 전송한다. 중복 닉네임은 409를 반환한다.
- kind=persona에는 name, description을 전달하고 수정할 때 id를 추가한다. removePersona와 id로 삭제한다. POST /api/chats와 POST /api/works/play에 personaId를 지정하면 해당 시점의 내용을 방에 복사한다.
- kind=block 또는 unblock에 상대 id를 보낸다. 차단 시 상호 팔로우를 해제하고 양쪽의 공개 프로필, 탐색, 신규 입장, 댓글 노출과 알림을 제한한다. 기존 플레이 기록은 유지한다. 알림은 팔로우, 좋아요, 댓글, 리뷰 및 신고 처리 때 생성하며 kind=read와 알림 id로 읽음 처리한다.
- DELETE /api/account는 confirm에 본인 UUID를 받아 Supabase Auth에서 계정을 영구 삭제한다. npm run local이 서버에만 전달하는 SUPABASE_SERVICE_ROLE_KEY가 필요하다. 이 키를 클라이언트에 노출하지 않는다. 계정 소유 데이터는 외래 키로 함께 삭제되며 다른 독자의 기존 판본 복사본과 타인이 제출한 신고 증거는 남을 수 있다.

운영자가 신원을 확인한 계정의 UUID를 DB의 public.moderators(id)에 직접 등록한다. GET /api/admin은 오래된 미처리 신고부터 100건을 조회한다. PATCH /api/admin에 신고 id와 decision을 전송한다. dismiss는 기각하고 remove는 신고된 본문과 일치하는 글을 삭제하거나 신고된 판본이 여전히 공개 중인 작품의 공개를 중지한다. 대상이 바뀌면 409를 반환한다. 정지된 작품의 재발행과 판본 복귀는 차단된다. 기존 방은 유지된다.

### B안 작성 한도와 비용

기존 DB는 20260114000000_cadence.sql까지 적용한다. 기존 환경 변수는 기본값보다 우선하므로 로컬 설정도 확인한다. [API 연동 규약](API.md)을 참고한다.

[Anthropic 일반 API 요금](https://platform.claude.com/docs/en/about-claude/pricing) 기준으로 .env.example에 Sonnet 5.5(채팅), Haiku 5.5(관계·요약), Opus 5.5 단가를 넣었다. 아래 계산은 비교용 Opus 5.5 예시다. 실제 API 호출은 기본적으로 꺼져 있다. 5분 캐시 기준 USD 계산식은 (일반 입력 × 4 + 캐시 쓰기 × 5 + 캐시 읽기 × 0.2 + 출력 × 20) / 1,000,000이다. 각 입력 토큰은 세 항목 중 하나로만 계산한다.

예를 들어 입력 중 고정 20,000토큰, 일반 4,000토큰에 출력 1,024토큰이면 첫 쓰기 $0.13648, 고정 부분 적중 $0.04048, 캐시 비활성 $0.11648이다. 한글 2만 자의 토큰 수는 원문에 따라 다르다. 최근 대화 캐시 쓰기와 별도 관계 판정 및 요약 호출을 포함한 실제 비용은 /api/wallet의 costs24h를 단계별로 확인한다. 자동 관계 판정에는 캐릭터 정보 앞 1,200자와 페르소나, 최근 대화 최대 2턴, 관계와 입력을 보낸다.

### 반종량제 크레딧

| 모델 | 기본가 | 미요약 1턴당 추가 | 10턴째 요금 |
|---|---:|---:|---:|
| Haiku 5.5 | 10 | 1 | 19 |
| Sonnet 5.5 | 85 | 5 | 130 |
| Opus 5.5 | 160 | 10 | 250 |

플레이 화면의 더 보기에서 모델을 바꾸면 다음 답변 요금이 표시된다. 같은 경로의 미요약 턴 수는 모델을 바꿔도 유지한다. Sonnet의 5턴 주기는 85 → 90 → 95 → 100 → 105이며 요약 저장 직후 다시 85다. 저장 전 추가 전송은 105가 상한이며 이후 요약이 첫 5턴까지 완료되면 다음 가격은 90이다. 주기를 변경하면 미요약 턴 수는 유지하고 현재 주기의 상한을 적용한다.

기존 TURN_CREDITS는 사용하지 않는다. ANTHROPIC_MODEL은 [허용 모델](API.md#턴-요금과-기억-요약) 중 초기 선택값이다. 미지정 또는 목록 밖이면 Sonnet 5.5를 선택한다. 계정에서 실제 호출할 수 있는 모델인지 먼저 확인한다. 모델 선택은 현재 화면에서 유지한다. 모의 모드는 전송 시 0크레딧이다.

### 작가 통계

`20260115000000_creator.sql`까지 적용한 뒤 마이의 **작가 통계** 또는 `/creator`에서 작품별 독자 수와 재방문, 대화 깊이, 일별 반응과 모델 비중을 확인한다. [집계 기준](API.md#작가-대시보드)을 참고한다. 초기 작가 정산은 없다. 향후 작품별 월간 양수 마진의 20%를 배분할 계획이다.

### 16차 운영 설정

1. `20260116000000_guard.sql` 적용 후 서버를 배포한다. 서비스 예산은 적용 이후의 Claude 호출부터 계산한다. 본문, 감정 판정, 요약에 쓰는 모델 각각의 MODEL_RATES_USD 단가가 필요하다. 실제 계정의 계약 단가와 대조한다.
2. 기본 AI_DAILY_KRW=50000, AI_MONTHLY_KRW=500000, AI_USD_KRW=1400이다. 일·월은 한국 시간의 달력 기준이다. 각 호출 직전 입력 추정량에 여유분과 최대 입력 단가 및 출력 상한을 적용해 별도 예약한다. 진행 중이거나 사용량이 누락된 호출은 예약액을 유지한다. 공급자 청구액과 차이가 생길 수 있으므로 공급자 쪽 한도와 대조한다.
3. AI_USER_RPM=10, AI_IP_RPM=20이 기본이다. 실제 네트워크별 제한에는 TRUSTED_IP_HEADER와 서버 전용 IP_HASH_SECRET이 모두 필요하다. 외부에서 직접 원본 서버에 접근할 수 없고 프록시가 헤더를 단일 IP로 덮어쓰는 환경에서만 설정한다. 미설정·잘못된 IP는 한 그룹으로 제한한다. 원본 IP 대신 HMAC을 기록한다. 운영 전 이벤트 보관 기간과 삭제 작업을 정한다.
4. 서비스 전체 예산의 50·80·95%를 예약으로 넘는 시점에 운영 이벤트를 기록한다. 외부 알림 전송은 연결하지 않았다. 관리자만 [운영 API](API.md#운영-제어)에서 확인할 수 있다. 사용자별 누적 비용은 서버 전용 account_ai_costs 뷰에서 조회한다.

### 17차 장기기억 워커

1. 웹과 워커를 갱신하기 전에 `20260117000000_worker.sql`까지 적용한다. 기존 로컬 Supabase는 `npx supabase migration up --local`로 갱신한다.
2. Node 24에서 웹과 별개로 `npm run worker`를 상시 실행한다. 로컬에서는 Supabase 시작 후 두 번째 터미널에서 실행한다. `.env.local`을 읽으며 DATABASE_URL이 없으면 로컬 Supabase를 조회한다. 운영에서는 웹과 같은 DATABASE_URL, CHAT_MODE, 모델·단가·예산 설정과 Claude 키를 주입한다. mock 워커는 mock 턴만 처리한다.
3. 워커가 동작하면 웹에 `MEMORY_INLINE=off`를 설정해 요약을 전부 분리할 수 있다. `npm run worker -- --once`는 실제 작업을 최대 하나 처리하고 종료한다. Claude 모드라면 비용이 발생할 수 있다.

작업이 없으면 2초마다 조회한다. 실패 후 10초, 30초, 2분, 10분을 기다리고 총 5회 시도 후 격리한다. 하위 요약 대기는 15초, 예산 부족·중지는 1분, 비활성 분기는 5분 뒤 다시 확인하며 시도 횟수를 쓰지 않는다. 워커 종료 시 2분 임대가 끝나면 남은 횟수 내에서 다른 워커가 인계한다. 저장은 임대 소유자만 가능하다. 외부 호출 직후 장애가 나면 재호출 비용이 들 수 있으며 미확정 비용 예약은 유지한다.

운영자는 원인을 해결한 뒤 해당 작업만 재등록한다. 아래 세 매개변수에 방 UUID, 마지막 턴 UUID, 단계 번호를 바인딩한다.

```sql
update memory_segments
set attempts=0, lease=null, expires_at=null, last_error=null, next_attempt_at=now()
where chat_id=$1 and end_id=$2 and level=$3 and result is null
  and attempts>=5 and (lease is null or expires_at<=now())
returning end_id;
```

### 18차 관리자 콘솔

`/admin`에서 프롬프트와 메인 작품을 발행하고 비용·사용량과 기억 워커를 확인한다. [권한 설정과 지표 기준](ADMIN.md)을 참고한다.

### 19차 토스페이먼츠와 일 마감

1. `20260119000000_payments.sql`까지 적용한다. `TOSS_MODE=off`가 기본이다. 별도 테스트 DB에는 CHAT_MODE=mock, TOSS_MODE=test, TOSS_SECRET_KEY=test_sk_ 형식의 테스트 시크릿 키를 설정한다. 운영은 별도 DB에서 claude, live, live_sk_ 형식의 운영 키를 사용한다. 테스트 크레딧이 남은 계정은 Claude 유료 요청을 차단한다.
2. [결제 API](API.md#19차-결제)로 주문을 생성한 뒤 토스 결제창에서 같은 주문 ID와 금액으로 원화 카드 결제를 요청한다. 성공 리다이렉트에서 서버 승인 API를 호출한다. 클라이언트에는 공개 클라이언트 키만 사용한다. 20차부터 이 흐름을 충전 화면에서 실행한다.
3. 미확정 주문은 23차 결제 워커가 토스에서 상태를 먼저 조회한다. 일회성 복구는 `npm run payments:retry`로 실행한다. 차지백, 부분 환불, 가상계좌는 자동 정산하지 않는다.
4. 관리자 실매출은 한국 시간 승인액에서 해당 날짜의 취소액과 순부가세를 뺀 금액이다. 승인한 충전액 기준이며 이연 수익이나 미사용 잔액은 따로 조정하지 않는다. 세무 신고용 수익 인식 금액과 다를 수 있다.
5. 토스 정산서와 AI 공급사 청구서를 일별 원화로 대조한 뒤 운영자 전용 환경에서 FINANCE_OPERATOR에 담당자 식별자(1~100자)를 설정하고 `npm run finance:close -- /path/to/days.json`을 실행한다. 파일은 아래 형태의 배열이다. gross는 승인액, refunds는 양수 환불액, vat는 순부가세, fee는 환급 조정 후 결제 수수료, ai는 해당 일 전체 AI 청구 원가다. reference에는 개인정보 없이 증빙 참조를 넣는다. 예시는 가상 수치다.

```json
[{"day":"2025-03-01","gross":5000,"refunds":0,"vat":455,"fee":150,"ai":1200,"reference":"settlement-20250301"}]
```

마감은 지난 날짜만 가능하다. 거래 없는 날도 0원과 실제 원가를 입력한다. 승인액·취소액·부가세가 원장과 다르면 파일 전체를 거절한다. 같은 날짜를 다시 마감하면 마지막 자료로 교체된다. 이후 늦게 도착한 결제가 합계를 바꾸면 재마감할 때까지 마진은 정산 대기로 돌아간다. 실제 마진은 실매출에서 결제 수수료와 AI 청구 원가를 뺀 금액이다. 고정비와 작가 정산은 제외한다. 원가와 수수료는 외부 청구서의 입력값에 의존한다.

### 20차 충전 화면과 웹훅

1. `20260120000000_checkout.sql`까지 적용한다. `TOSS_CLIENT_KEY`에는 시크릿 키와 같은 상점·모드의 토스 API 개별 연동 클라이언트 키(test_ck_ 또는 live_ck_)를 넣는다. 결제위젯 키는 사용하지 않는다. 기본 설정에서 충전은 비활성 상태다.
2. 인증을 마친 회원이 마이의 충전과 환불 링크로 `/credits`에 진입한다. 금액을 선택하면 토스 JS SDK v2 카드 결제창이 열린다. 성공·실패 모두 같은 탭의 `/credits`로 복귀한다. 탭과 주문 정보를 대조하고 서버 승인 뒤에만 완료로 표시한다. 결과 URL에는 결제 키가 포함될 수 있으므로 프록시·분석 도구에서 쿼리 문자열 수집을 끈다.
3. 토스 개발자센터에서 실제 HTTPS 도메인의 `/api/payments/webhook`을 등록하고 PAYMENT_STATUS_CHANGED 이벤트를 선택한다. 테스트와 운영 URL은 분리한다. 서버는 토스 결제 조회 API를 호출할 수 있어야 한다. 등록 후 테스트 키로 승인, 환불, 가맹점 전액 취소와 웹훅 재전송을 확인한다.
4. 충전 내역에서 미사용 주문의 환불 신청을 누른 뒤 환불을 확정한다. 승인 또는 취소 응답이 끊긴 경우 새로 결제하지 않는다. 주문 내역을 갱신하고 웹훅으로 복구되지 않는 주문은 운영자가 `npm run payments:retry`로 대조한다.
5. 사용한 주문의 외부 취소, 부분 취소, 승인 반영 전의 취소처럼 원장을 자동 조정하기 어려운 건은 관리자 검토 대상이다. [운영 절차](ADMIN.md)를 따른다.

### 21차 출시 전 안전장치

`20260121000000_safety.sql`까지 적용한다. 초기 사용자와 이전 버전 사용자는 `/safety`에서 약관에 동의하고 개인정보 처리방침을 확인해야 한다. 홈에서 연령 확인을 완료하기 전에는 게스트 계정을 만들지 않는다. 별도 로그인 경로에서는 기존 계정 인증과 신규 세션 생성이 가능하다. 회원·게스트 모두 서버에서 설정된 최소 연령을 확인한다.

- 공개 문서는 `/terms`와 `/privacy`다. 현재 문구는 검토안이다. 운영자 명칭·사업자 정보, 개인정보 담당 연락처, 시행일, 실제 수탁사와 국외 이전 근거·거부 절차, 항목별 보유 기간과 백업 파기 일정을 확정한 뒤 LEGAL_OPERATOR, LEGAL_CONTACT, LEGAL_EFFECTIVE_DATE, LEGAL_TRANSFERS, LEGAL_RETENTION에 공개 정보를 설정한다. 표시용 설정만으로 데이터 삭제가 실행되지는 않는다. 로그 수집기에서 생년월일과 API 본문을 수집하지 않도록 확인한다.
- 적용 약관과 연령 기준이 바뀌면 `src/lib/policy.ts`의 version을 올린다. 공개 전 개인정보 처리 근거와 별도 동의 필요 여부, 청약철회 및 환불 정책을 실제 사업 조건에 맞게 검토한다. 문서 원본과 배포 버전별 설정을 보존한다.
- 만 19세 기준은 초기 서비스 운영 가정이다. 자기신고는 허위 입력이나 새 게스트 계정을 막지 못한다. 청소년 유해 콘텐츠를 제공하기 전에는 별도 본인·성인 인증과 노출 정책을 구축하고 검증해야 한다.
- `/safety`에서 작품·댓글 신고, 작품별 차단, 작성자 차단, 차단 해제, 신고 결과 확인을 제공한다. `/admin/moderation`은 moderators 등록 계정이 사용한다. [운영 안내](ADMIN.md)를 참고한다.

### 22차 출시 준비 감사

[출시 차단 항목과 검증 결과](RELEASE_AUDIT.md) 및 [읽기 전용 원장·복구 점검 SQL](scripts/release-check.sql)을 참고한다.

### 23차 결제 복구와 마감 보호

1. 웹과 워커 교체 전에 20260123000000_payment_recovery.sql을 적용한다. 기존 미확정 주문도 1분 뒤부터 대상이 된다. 복구한 DB라면 PG와 대조를 끝낸 뒤 워커를 시작한다.
2. Node 24 프로세스에 DATABASE_URL, TOSS_MODE, TOSS_SECRET_KEY, CHAT_MODE를 웹과 동일하게 주입하고 별도로 `npm run payments:worker`를 상시 실행한다. 테스트는 test와 mock, 운영은 live와 claude를 조합한다. **운영에서는 실제 승인과 취소가 발생할 수 있다.**
3. 승인·환불 대기 1분 뒤부터 토스 상태를 조회한다. 이미 처리된 거래는 원장에 반영하고 필요한 경우에만 동일 멱등키로 다시 요청한다. 임대는 2분이며 실패 후 1분, 5분, 15분, 60분 간격으로 총 5회까지 시도한다. 일회 실행은 기한이 된 최대 100건을 처리하고 연기·검토가 나오면 실패 코드로 종료한다.
4. 운영 담당자는 관리자 화면에서 워커 연결과 대기·검토 건수를 확인한다. 연결 끊김은 프로세스와 DB 연결부터 확인한다. 검토 건은 주문 ID로 토스 승인·취소 내역, 충전 원장, 예약액을 대조한다. 결과가 불명확하면 환불 예약과 검토 표시를 유지한다. 부분 취소 등은 수동 조정과 증빙 확인이 필요하다. 외부 경보는 별도 연결한다.
5. 실결제 검토 건이 하나라도 있으면 전 기간 마감과 확정 마진 표시를 보류한다. 승인·환불 대기는 주문 생성일(한국 시간)부터 적용한다. 해결 후 정산서와 다시 대조하고 차이가 있는 날은 재마감한다. 변경 전후와 담당자는 closing_history에서 확인한다.

## 24차 인증과 개인정보 보호

배포 전에 20260124000000_security.sql을 적용한다. Supabase에서 TOTP를 활성화하고 관리자 계정마다 /admin에서 인증 앱을 등록한다. 권한 부여 전에 등록과 본인 확인을 끝낸다. 기존 관리자도 새 세션에서 재검증한다. 동의 버전 24.1부터 선택한 모델에 따라 Google Cloud 전송을 안내한다.

- `npm run security:check`는 운영 설정을 읽고 실패 시 1로 종료한다. 서버 전용 키의 공개 변수 노출, HTTPS, DB 인증서 검증(sslmode=verify-full), 권한과 RLS, 관리자 TOTP 등록, 요청 한도, 예산, 결제 모드, 고지·파기 설정을 확인한다. DB 점검 권한이 부족하면 실패한다. 웹 역할에 인증 테이블 전역 읽기 권한을 추가하지 말고 별도 점검 환경에서 등록 상태를 대조한다. 설정값이나 키는 출력하지 않는다.
- 프록시가 TRUSTED_IP_HEADER를 단일 주소로 덮어쓰고 원본 서버 직접 접근을 차단해야 한다. IP_HASH_SECRET은 임의의 32자 이상으로 설정한다. 유효한 주소나 키가 없으면 네트워크 한도를 공유한다. 요청 한도는 첫 요청부터 60초다. 인증 전 주소당 600건, 인증 후 계정당 180건이 기본이다. 결제 웹훅은 별도 주소 한도를 쓴다. AI 생성 제한은 추가로 적용한다. 프록시의 본문 크기 제한과 트래픽 방어도 유지한다.
- `npm run privacy:preview`로 대상별 건수를 먼저 확인한다. 예시 기간은 AI 접속 식별자 30일, 처리 완료 신고 90일이다. 실제 기간과 보존 예외를 승인하고 LEGAL_RETENTION에 반영한 뒤 PRIVACY_EVENT_DAYS(2~3650), PRIVACY_REPORT_DAYS(1~3650), PRIVACY_ENABLED=true를 지정한다. `npm run privacy:worker`를 재시작 정책이 있는 별도 프로세스로 실행한다. 1분마다 분류별 최대 5000건씩 처리하고 가득 차면 1초 뒤 재개한다. 설정 오류·DB 실패 시 종료하므로 종료 경보를 연결한다.
- 만료된 요청 한도 행을 삭제하고 AI 이벤트의 네트워크와 계정 식별자를 지운다. 무료 체험 중복 방지를 위한 trial 계정 연결은 탈퇴 시까지 유지한다. 보존이 필요한 신고는 reports.retention_hold를 true로 지정한다. 미처리·제재 연결·보존 신고는 정기 삭제에서 제외한다. 이 플래그는 계정 탈퇴 시 연쇄 삭제까지 막지 않는다. 별도 법적 보존이 필요하면 탈퇴 처리 전에 별도 보존 절차를 확정한다. 결제 증빙, 채팅, 백업, 외부 로그는 이 작업 범위에서 제외한다.
- API 예외와 npm 운영 명령의 오류 로그는 허용한 사건명만 기록한다. 프록시·호스팅·외부 SDK의 독립 로그는 별도 설정이 필요하다. 특히 결제 복귀 URL 쿼리, 인증 헤더, 요청 본문을 수집하지 않는다.

### Gemini 답변을 Vertex AI로 사용하기

1. Google Cloud 프로젝트에 Vertex AI API와 결제를 활성화하고 실행 서비스 계정에 필요한 추론 권한을 부여한다. 로컬은 `gcloud auth application-default login`, 배포는 연결된 서비스 계정 또는 Workload Identity로 ADC를 제공한다. 키 파일을 저장소에 두지 않는다. GOOGLE_VERTEX_API_KEY는 설정하지 않는다.
2. GOOGLE_VERTEX_PROJECT와 GOOGLE_VERTEX_LOCATION을 지정한다. 기본 global 외에 us, eu를 허용한다. 모델별 지원 위치와 데이터 처리 지역을 확인한다. 기존 CHAT_MODE=claude가 유료 실행 스위치다. 기본 모델과 관계·요약은 Anthropic 설정을 유지하므로 ANTHROPIC_API_KEY도 필요하다.
3. VERTEX_PRICES에 모델 ID별 base와 step을 정수 크레딧으로 지정한다. MODEL_RATES_USD에는 동일 ID로 백만 토큰당 input, output, read, write를 추가한다. 실제 계약 단가로 입력한다. .env.example에는 [25차 권장 판매가와 손익](PRICING.md)을 반영했다. 프로젝트·판매가·원가가 누락된 모델은 숨기고 요청도 거부한다. mock 모드에서는 모의 응답만 제공한다.
4. 허용 ID는 gemini-3.8-flash, gemini-3.5-flash, gemini-3.5-flash-lite, gemini-3.1-flash-lite, gemini-4-argon, gemini-4-carbon, gemini-4-hydrogen, gemini-4-neon이다. [모델 수명 주기](https://docs.cloud.google.com/gemini/platform/models/model-versions)와 프로젝트 접근 권한을 대조한다. 본문은 Vertex 스트리밍을 사용한다. 입력 예산은 UTF-8 바이트로 보수적으로 추정하므로 긴 한국어 대화가 일찍 잘릴 수 있다. Claude 토큰 계산·캐싱 옵션은 Gemini에 보내지 않는다. 완료 후 SDK 사용량으로 추론과 캐시를 집계한다. 다른 공급자로 자동 재시도하지 않는다.

### 26차 캐시와 모델 손익

웹과 기억 워커를 업데이트하기 전에 20260126000000_model_metrics.sql을 적용한다. 기존 ai_spend의 토큰과 모델 연결을 채우므로 대량 데이터 환경에서는 점검 시간에 실행한다. 과거 무료분과 유료분을 추정하여 채우지 않는다. Claude는 고정 지침, 프로필, 저장된 요약, 마지막 완료 대화까지 최대 4개 캐시 지점을 사용한다. 현재 입력·검색 결과·관계 상태는 마지막 캐시 지점 뒤에 둔다. CLAUDE_CACHE=off로 비활성화한다. Vertex는 공급자의 자동 캐시 사용량을 집계한다. [관리자 지표와 산식](ADMIN.md)을 참고한다.

### 27차 백업과 복구

[복구 절차와 설정](RECOVERY.md)에 따라 전용 환경에서 `npm run integrity:check`와 `npm run backup:once`를 먼저 실행한다. `npm run backup:worker`는 기본 6시간마다 암호화 백업을 생성하고 격리 복구와 원본 대조까지 실행한다. `npm run backup:health`로 최신 검증 상태를 점검한다. 운영 배포와 외부 저장소 설정은 별도다.

## 28차 부하 테스트

[측정 결과와 재현 절차](PERFORMANCE.md)를 참고한다. 28차 DB 마이그레이션을 앱보다 먼저 적용한다. 기본 DB 연결 상한은 프로세스당 3개다.

## 29차 트래픽 보호

[운영 설정과 복구 절차](TRAFFIC.md)를 확인하고 29차 마이그레이션 적용 후 앱, 워커 및 `npm run monitor`를 함께 운영한다. 매출이 없는 달의 기본 AI 예산은 5만원이다.

## 30차 출시 검증

[환경별 E2E와 배포 점검표](RELEASE30.md). `npm run e2e:local`로 격리 DB의 결제 흐름을, `npm run e2e:local -- --metered`로 모의 유료 경로를 검사한다. 실제 외부 공급자 호출은 별도 스테이징에서 수행한다.

## 자체 제작 작품

[운영자 설정, 플롯 작성과 API 예제](ORIGINALS.md). 프론트엔드와 독립된 서버 기능이다. 운영자 지정 전 전용 모드는 빈 카탈로그를 반환한다.
