# LUCID 프론트엔드 연동 명세

기준 마이그레이션은 [20260130000000_studio_settings.sql](supabase/migrations/20260130000000_studio_settings.sql)이다. 기존 로컬 DB에는 누락된 마이그레이션을 순서대로 적용한다. 예시 데이터와 모델 설정은 [README](README.md)에 있다.

## 공통 규약

- 아래 경로 앞에 `/api`를 붙인다. 공개 작품도 Supabase 세션과 `Authorization: Bearer <access_token>`이 필요하다. 게스트도 세션을 발급받는다. 로그인 진입점은 `/login`이다.
- ID는 UUID 문자열이다. GET은 쿼리, 나머지는 기본적으로 JSON 본문을 쓴다. 표의 ?는 생략 가능한 필드다. 응답은 별도 표시가 없으면 200 JSON이다. 204와 본문 없는 오류에 `response.json()`을 호출하지 않는다.
- 응답을 공유 캐시에 보관하지 않는다. 로그아웃 또는 계정 전환 시 상태와 이미지 Blob URL을 정리한다. 브라우저에 서비스 역할 키를 전달하지 않는다.

## 대화 시작과 복구

| 요청                 | 입력                                                                                                         | 성공 응답                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| GET /chats           | 없음                                                                                                         | chats 배열. id, title, story, opening, head, is_default                                        |
| POST /chats          | title, character 또는 characterId, story?, summaryEvery?, persona 또는 personaId 선택, pinned?               | 201 id, 캐릭터 방은 character_version 포함                                                     |
| PATCH /chats         | chatId, head, pinned, summaryEvery 중 하나 이상                                                              | 204. head=null은 시작점                                                                        |
| DELETE /chats        | chatId                                                                                                       | 204. 생성 중이면 409                                                                           |
| GET /chat            | chatId?, model?, quote?, mode? (novel 스토리·기본, vn 씬)                                                    | room, relationship, scene, activeLore, turns, messages, memory, mode. 작품 방에는 reader 추가  |
| POST /chat           | requestId, chatId?, model?, expectedHead?, expectedPrice(Claude 필수), text 또는 regenerate=true 또는 choice | UTF-8 텍스트 스트림. X-Chat-Id와 X-Turn-Id 헤더                                                |
| GET /relationships   | chatId                                                                                                       | head, relationship, history                                                                    |
| PATCH /relationships | chatId, expectedHead, changes 또는 stats                                                                     | head와 relationship 또는 stats. 후속 턴이 있는 지점은 수정 불가. stats는 작가의 시험 대화 전용 |
| POST /memories       | chatId, action=search, text 또는 chatId, action=index                                                        | search는 head, mode, hits. index는 head, indexed                                               |
| GET /wallet          | chatId?, model?                                                                                              | balance, held, available, turnPrice, ledger 최근 50건, costs24h                                |

chatId를 생략하면 기본 방을 사용한다. text는 1~2000자다. relationship의 affinity와 trust는 0~100 정수이고 status와 mood는 문자열이다. 선택지는 reader.choices에서 0부터 세며 현재 room.head를 expectedHead에 반드시 담는다. 일반 전송도 expectedHead를 보내면 다른 탭의 변경을 감지할 수 있다.

```ts
async function sendTurn(
  token: string,
  chatId: string,
  head: string | null,
  text: string,
  render: (chunk: string) => void,
) {
  const requestId = crypto.randomUUID();
  const headers = { Authorization: "Bearer " + token };
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ chatId, expectedHead: head, requestId, text }),
  });
  if (!response.ok || !response.body) throw new Error(String(response.status));
  const stream = response.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await stream.read();
    if (done) break;
    render(value);
  }
  return requestId;
}
```

스트림은 SSE가 아니다. 완료 후 또는 연결이 끊긴 경우 GET /chat으로 저장 상태를 다시 읽는다. turns의 request_id로 반영 여부를 확인한 뒤 재시도를 결정한다. 새 UUID로 무조건 재전송하면 추가 과금될 수 있다. messages는 활성 분기 최근 12턴이고 turns는 대체 분기까지 포함한 연결 목록이다. reader.turns는 활성 분기 전체다. frames와 paragraphs의 공통 id를 읽기 위치로 사용한다. 스토리 스트림의 원문 태그를 HTML로 해석하지 않는다.

## 캐릭터와 이미지

| 요청                | 입력                                                                                                                                             | 성공 응답                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| GET /characters     | id?                                                                                                                                              | characters 배열 또는 id, version, profile                  |
| POST /characters    | name, 기본 설정, initial?, rules?, lorebook?, visuals?                                                                                           | 201 id, version, profile                                   |
| PATCH /characters   | id, version, changes                                                                                                                             | id, 새 version, profile. 중첩 필드는 전체 교체             |
| DELETE /characters  | id, version                                                                                                                                      | 204                                                        |
| POST /lorebook      | characterId 또는 workId, text, state?, history?                                                                                                  | version, relationship, entries                             |
| GET /assets         | id?                                                                                                                                              | assets 배열 또는 image/webp 바이너리                       |
| POST /assets        | 쿼리 kind, name, alt. 본문은 Content-Type이 일치하는 PNG, JPEG, WebP 원본. kind=cover는 4MB 이하 GIF와 움직이는 WebP도 받아 움직이는 WebP로 저장 | 201 id, kind, name, alt, width, height, transparent, bytes |
| PATCH /assets       | id, name, alt                                                                                                                                    | 변경된 메타데이터                                          |
| DELETE /assets      | id                                                                                                                                               | 204. 참조 중이면 409                                       |
| POST /assets/cutout | id(내 이미지)                                                                                                                                    | 201 배경을 지운 새 이미지. 단색 배경이 아니면 422          |

이미지 종류는 portrait, expression, background, cover, media다. 원본과 변환 결과 각각 15 MiB, 입력 1600만 픽셀까지 허용한다. 이미지 GET도 인증 헤더가 필요하다. 계정별 로어북과 표정 규칙은 [캐릭터 스키마](src/lib/character.ts)를 따른다.

## 스튜디오와 탐색

| 요청                | 입력                                                                                       | 성공 응답                                                                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /works          | id?                                                                                        | 내 works 또는 draft, version, published, editions, problems 등                                                                                                                        |
| GET /works          | scope=public, id?, author?, q?, genre?, tag?, place?, exclusive=1?, shelf?, sort?, offset? | 공개 works 최대 30건                                                                                                                                                                  |
| GET /works/intro    | id                                                                                         | version, cast, scenes(시작점별 첫 장면), gallery, locked(플레이해야 보이는 그림 수)                                                                                                   |
| GET /works/prologue | id, start                                                                                  | 계정 없이도 열림. title, scene, frames(프롤로그 전체), choices, stats(보이는 상태값의 첫 값), world                                                                                   |
| GET /works/topics   | 없음                                                                                       | places, tags, genres. 공개 작품에 쓰인 배경, 태그, 장르와 작품 수                                                                                                                     |
| POST /works/import  | text                                                                                       | 메모를 나눈 초안 필드. 저장은 하지 않음                                                                                                                                               |
| POST /works         | title 필수, 나머지는 [초안 스키마](src/lib/studio.ts) 참조                                 | 201 id, version, draft, published                                                                                                                                                     |
| PATCH /works        | id, version, action과 작업별 필드                                                          | id, version, published                                                                                                                                                                |
| DELETE /works       | id, version                                                                                | 204. 먼저 withdraw 필요                                                                                                                                                               |
| POST /works/play    | id, version, preview?, start?, personaId 또는 name?, summaryEvery?                         | 201 방 id, opening                                                                                                                                                                    |
| GET /sns            | workId 또는 chatId                                                                         | workId는 작가용 version, draft, live, changed. chatId는 독자용 title, people, price, link. 열린 연락만 있고, 공개한 SNS가 없으면 404                                                  |
| PATCH /sns          | workId, version, action=save와 sheet, release와 checked=true, close                        | 작가용 상태. release는 운영자 전용, 못 쓰는 그림이 있으면 422                                                                                                                         |
| PUT /sns            | chatId, seen(1개 이상)                                                                     | 바뀐 독자용 화면. 열린 연락만 읽음으로 남는다                                                                                                                                         |
| POST /sns           | chatId, requestId, who, text(200자까지), expectedPrice                                     | 바뀐 독자용 화면. 연락 온 적 없는 사람이면 404, 가격이 다르거나 다른 답을 기다리는 중이면 409, 재화가 모자라면 402, 보낼 수 없는 말이면 422, 답이 오지 않으면 503이고 재화는 돌려준다 |
| GET /realms         | workId 또는 chatId                                                                         | workId는 작가용 pages 초안. chatId는 독자용 turns, pages, story, images. 100턴 전에는 pages가 비어 있음                                                                               |
| POST /realms        | workId, sheet(name, note, color, icon, source)                                             | 201 초안과 built(code 또는 line, error)                                                                                                                                               |
| PATCH /realms       | id, version, action=save와 sheet, release와 checked=true, close                            | 초안. save는 built 포함. release는 운영자 전용, 코드 오류면 422                                                                                                                       |
| PUT /realms         | chatId, id, data                                                                           | 204. 그 대화에만 남는 기록, 64KB까지                                                                                                                                                  |
| DELETE /realms      | id, version                                                                                | 204. 독자 기록도 삭제                                                                                                                                                                 |
| GET /library        | 없음                                                                                       | sessions, met(만난 인물 수), following. sessions의 id는 chatId이고 round는 회차, turns는 턴 수, last는 마지막 대사와 그림, worlds는 열린 월드 페이지 수, sns는 LINK가 있는지          |

save는 draft 전체, publish는 summary와 rightsConfirmed=true, rollback은 edition을 보낸다. withdraw에는 추가 필드가 없다. preview=true는 작가의 초안 version, 일반 입장은 공개 카드의 version을 쓴다. start는 0부터 시작한다. secretPrompt는 모델에 전송되며 생성문에 반영될 수 있다. world와 인물 설명은 공개 카드와 GET /chat 응답에 포함되지 않는다. 작품으로 연 방의 room.character_card는 주인공 이름만 담고, room에 lorebook과 relation_rules가 없다. 작가의 미리보기 방도 같다. prologue와 선택한 시작 장면은 독자에게 보인다. world도 모델에 전송되므로 생성문에 내용이 반영될 수 있다. chats 테이블은 Supabase 클라이언트로 직접 읽을 수 없다.

sort는 latest(최근 업데이트), new(첫 공개), played(플레이 수), popular, trending 중 하나다. shelf는 liked, bookmarked, following 중 하나다. 공개 목록과 댓글은 offset을 30씩 늘린다.

## 회원과 운영

| 요청            | 입력                                                         | 성공 응답                                                                       |
| --------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| GET /account    | id?                                                          | 생략 시 id, profile, personas, blocks, notifications. 지정 시 id, nickname, bio |
| PATCH /account  | kind와 아래 필드                                             | persona는 id, 그 외 204                                                         |
| DELETE /account | confirm에 본인 UUID                                          | 204. 영구 삭제                                                                  |
| GET /social     | workId, offset?                                              | feedback 최대 30건. rating=null은 댓글                                          |
| POST /social    | kind와 아래 필드                                             | comment, review는 id, 그 외 204                                                 |
| DELETE /social  | like, bookmark, follow는 등록과 동일. 글은 kind=feedback, id | 204                                                                             |
| GET /admin      | 운영자 전용                                                  | reports 미처리 최대 100건                                                       |
| PATCH /admin    | id, decision=dismiss 또는 remove                             | 204                                                                             |

회원 작업은 profile(nickname, bio?), persona(name, description?, 수정 시 id), removePersona(id), block(id), unblock(id), read(알림 id)다. 소셜 작업은 follow(author)를 제외하고 workId가 필수다. like, bookmark는 추가 필드가 없다. comment는 body, review는 body와 rating(1~5), report는 reason과 선택적 feedbackId를 쓴다. 신고 결과는 인앱 알림으로 전달된다.

## 오류와 비용

| 상태          | 클라이언트 처리                                                                 |
| ------------- | ------------------------------------------------------------------------------- |
| 400, 415, 422 | 필드와 이미지 형식을 확인한다. 작품 검증 실패는 problems 배열을 표시한다.       |
| 401, 403, 404 | 세션 갱신, 권한 제한, 리소스 접근 불가를 구분한다.                              |
| 402           | 지갑을 다시 읽고 생성 버튼을 잠근다.                                            |
| 409           | 최신 head, version, 닉네임 중복, 참조 또는 대기 상태를 확인한다.                |
| 413           | 이미지 크기나 필수 프롬프트 분량을 줄인다.                                      |
| 429           | requestId 중복 또는 최근 24시간 생성 요청 100회 도달 여부를 확인한다.           |
| 502, 503      | 인증 서비스, 모델 설정, 임베딩 가용성을 확인한다. 자동 반복 결제 요청을 피한다. |

available은 balance에서 held를 제외한 값이다. 비용 집계의 known_nusd는 문자열 또는 null이며 10억으로 나누면 USD다. unknown이 양수이면 일부 호출 가격이 미확정이다. 관계 판정·채팅·요약 비용은 별도로 집계한다. 응답 생성 실패 때도 이미 실행된 모델 호출에 공급자 비용이 생길 수 있다.

## 검증 범위

별도 개발 DB에 마이그레이션을 적용하고 모의 채팅 모드로 `npm run local`을 실행한 뒤 다른 터미널에서 `npm test`를 실행한다. 테스트는 계정 생성, 테스트 운영자 등록, 지갑 지급, 탈퇴를 포함한다. 운영 DB를 연결하지 않는다.

이번 점검은 PostgreSQL 17과 pgvector, Next.js 프로덕션 빌드, 로컬 모의 인증 및 모델로 수행했다. 실제 OAuth, 메일, Claude 과금과 운영 규모 부하 검증은 포함하지 않았다. 전체 경로의 무인증 검사는 [routes.mjs](tests/routes.mjs)에 있다.

## B안 제작 한도

작품 draft와 개인 캐릭터 profile의 world, secretPrompt, style, examples(문자열 최대 10개), 주인공 설명을 합산한다. 작품은 cast[0]과 main이 true인 인물의 description을 모두, 개인 캐릭터는 description을 사용한다. 각 값의 양끝 공백을 제거한 뒤 유니코드 코드 포인트로 총 20,000자까지 허용한다. 이름과 공개 소개는 별도다. 작품 상세 GET과 캐릭터 생성·편집 응답의 budget은 used, limit, remaining을 제공한다. 기존 방에는 생성 당시 판본을 유지한다.

- 작품은 조연 최대 20명(각 3,000자), prologue 5,000자, starts 10개(각 scene 3,000자)를 별도로 저장한다. 최근 두 턴과 현재 입력에 이름이 등장한 조연 중 등록 순서로 최대 3명의 설명을 넣는다.
- lorebook은 최대 50개다. key는 고유하고 keywords는 1~10개(각 50자), content는 500자까지다. 기존 한도 초과 개인 카드에서 다른 필드만 변경할 때는 changes에서 lorebook을 생략한다. 교체 시 새 한도가 적용된다.
- 현재 입력과 이전 두 턴의 질문·응답에서 키워드를 찾는다. require가 있으면 같은 턴에서 보조 키워드 하나 이상도 일치해야 한다. 현재 입력이 exclude에 해당하면 제외한다. hold(0~5)는 이전 검색 범위를 최장 5턴으로 확장한다. 조건을 통과한 상위 3개를 선택한 뒤 약 1,500토큰을 초과하면 낮은 순위부터 뺀다. 전체 입력 한도에 따라 더 줄어들 수 있다.
- 작품 events는 같은 조건으로 평가하되 최대 50개, 각 3,000자, 최고 우선순위 한 건을 별도로 적용한다. POST /api/lorebook은 소유자만 호출한다. history는 오래된 순서로 question과 answer를 담은 최대 5개 턴이다. 반환값 entries와 event는 전체 대화 예산 적용 전의 후보이다. 미리보기는 외부 토큰 계산 호출을 하지 않으므로 실제 생성 때보다 적은 항목을 표시할 수 있다.
- persona, 저장형 페르소나 설명과 사용자 입력은 각각 2,000자다. 유저노트 pinned는 4,000자다. 계정당 페르소나 30개를 초과하는 신규 생성은 409다. 기존 데이터는 보존한다.

## 턴 요금과 기억 요약

- GET /chat과 GET /wallet은 chatId와 model을 생략하면 기본 방과 기본 모델을 사용한다. 허용 모델은 claude-haiku-5-5(10+1), claude-sonnet-5-5(85+5), claude-opus-5-5(160+10)이다. 그 외 요청은 400이다.
- prices에는 모델별 id, name, base, step, cap(기본가 + step × (현재 요약 주기 − 1)), listPrice(기본가 + step × unsummarizedTurns와 cap 중 작은 값), price(실제 예약액, 모의 모드는 0)가 담긴다. GET /chat?quote=1은 대화 본문 없이 견적과 head를 반환한다. summaryPending이면 요약 경계 도달 후 저장 대기 또는 실패 상태다. 요약 결과가 저장되면 해당 경계 이후의 완료 턴만 반영한다.
- POST /chat에 선택한 model과 expectedHead를 함께 보내고 expectedPrice에는 같은 모델의 GET /chat 응답에서 일반 전송 시 turnPrice, 재생성 시 regeneratePrice(현재 마지막 턴 제외)를 넣는다. Claude 모드에서 expectedPrice 누락은 400이다. 서버 가격과 다르면 409로 차감 없이 거절한다. 성공 스트림의 X-Turn-Credits는 예약액이며 최종 차감은 GET /wallet의 ledger에서 request_id로 확인한다.
- 선택지, 직접 입력, 재생성은 각각 답변 저장 성공 시 1턴이다. 되감기, 읽기, 요약 주기 변경, 감정 판정 및 기억 요약에는 추가 차감이 없다. 모의 모드는 무료다.
- POST /chats, POST /works/play에서 summaryEvery에 5, 10, 20 중 하나를 넣는다. 생략하면 10이다. GET /chat은 room.summary_every로, GET /chats는 각 방의 summary_every로 반환한다. PATCH /chats에 chatId와 summaryEvery를 보내 변경한다. 이미 진행 중인 생성이 있으면 409다.
- 변경 후 첫 답변부터 새 주기를 적용한다. 예를 들어 요약되지 않은 7턴이 있을 때 5턴으로 줄이면 다음 답변까지 8턴을 한 번에 묶는다. 이전 구간은 다시 요약하지 않는다. 원문은 전체 토큰 예산에 따라 먼저 줄어들 수 있다.

## 작가 대시보드

로그인 후 `GET /api/creator?days=30&workId=<UUID>`. 한국 시간 오늘 포함 7·30·90일, 기본 30일. 잘못된 조건은 400, 인증 누락은 401, 존재하지 않거나 다른 작가의 작품은 404다.

- works는 본인 작품별 및 전체(id=null) 집계다. workId 선택 시에도 순위와 작품 전환을 위해 전체 목록을 유지한다. 제목은 현재 초안 기준이다. 독자가 보유한 플레이 사본의 완료 답변을 요청일로 집계한다. 재생성과 분기는 포함하고 작가 본인, 미리보기, 실패, 중단은 제외한다. 삭제된 대화는 빠진다.
- readers는 기간 내 고유 독자, turns는 완료 턴이다. newcomers는 최초 대화가 기간 내인 독자, repeat_readers는 기간 내 활동일보다 앞선 날짜에 대화한 적이 있는 독자다. 두 지표는 겹칠 수 있다. single과 reach10/30/100은 기간 내 독자별 합계가 각각 1턴, 10·30·100턴 이상인 인원이다. 전체 집계에서는 작품 간 독자를 중복 제거하고 턴을 합산한다.
- daily는 선택 범위의 일별 turns, likes와 작가 전체의 follows를 제공한다. likes와 follows는 현재 유지 중인 반응의 생성일 기준이며 취소하면 과거 수치도 변한다. 기존 팔로우 중 시각 미상은 현재 총원 followers에만 반영한다. models는 선택 범위별 모델명과 완료 횟수 n이며 데이터가 없으면 null이다.
- 운영 전용 work_model_costs 뷰는 작품·한국 날짜·단계·모델별 추정 비용 known_nusd와 비용 미상 건수 unknown_costs를 구분한다. 보존된 호출 기록 기준이며 이전 요약은 작품 연결 정보가 없어 소급 집계하지 않는다. 실제 청구서 대조 및 정산은 별도 작업이다.

## 운영 제어

- GET /api/admin/operations는 통계 권한이 필요하다. 통제만 가능한 계정은 paused만 조회한다. PATCH는 control 권한과 사유가 필요하다. 요청 예시는 `{"paused":true,"reason":"비용 점검"}`이며 false로 재개한다. 이미 승인되어 실행 중인 호출은 취소하지 않는다. 조회·변경 권한은 각각 401과 403으로 미인증·권한 없음을 구분하고 변경 성공은 204다.
- GET은 paused, limits, spend(오늘·이번 달 예약 포함 추정 원가), models(24시간 모델·단계별 호출 수, 성공 수, 비용 미상 수, 사용량 기반 추정 원가, 미확정 예약액, 평균 처리 시간, 차감 크레딧과 캐시 토큰), events(24시간 제한·경보·중지·재개 건수 및 최근 시각), reservations(최근 24시간 요청의 예약·해제)를 제공한다. scenario는 모든 차감 크레딧이 1원씩 판매되었다고 가정해 부가세와 결제액 3%, 전체 AI 추정 원가를 뺀 모의 마진이다. 무료분도 포함하므로 실제 매출·정산에 쓰면 안 된다.
- Claude 모드에서는 이메일 또는 전화 확인이 없는 계정과 익명 계정에 trial=true를 반환한다(GET /chat). 모든 계정이 Haiku로 시작하고 어떤 모델이든 고를 수 있다. 결제한 적이 없는 계정은 네트워크당 최근 24시간 AI_FREE_IP_DAILY(기본 100)회까지 접수한다. 실패해도 접수 횟수에는 포함하며 차감은 성공한 응답만 한다.
- Claude 모드는 계정당 동시에 하나의 답변만 생성한다(409). 분당 계정·네트워크 한도, 최근 1분 내 3회 실패·중단, 체험 한도, 계정당 24시간 100회 제한은 429다. 비용 상한·단가 누락·중지로 생성할 수 없으면 503이다. 요약 예산만 부족하면 시도 횟수를 소진하지 않고 워커가 1분 뒤부터 다시 시도한다.

관리자 GET /api/admin/operations의 memoryQueue는 전체 미완료 요약의 상태별 건수를 반환한다. ready는 조회 시점에 인계 가능한 후보, waiting은 다음 확인 대기, running은 임대 중, exhausted는 5회 소진 후 임대가 끝난 작업이다. 모의 작업도 포함한다.

### 18차 운영 콘솔

- GET /api/admin/settings는 로그인한 운영자의 roles와 env를 반환한다. section=prompts 또는 featured는 권한 확인 후 active, history, works를 반환한다. 작품 검색은 q로 제목·닉네임·ID를 조회한다.
- POST /api/admin/settings?section=prompts 또는 featured의 본문은 `{base,published,reason,config}`다. base는 최신 저장 ID(없으면 0)이며 충돌은 409, 미공개 작품은 422다. published=false는 초안이다. prompts 설정은 chat, story, relationship, leaf, parent 문자열 객체다. featured 설정은 id, slot(banner 또는 pick), start와 end(UTC ISO 문자열 또는 null) 객체 배열이다.
- GET /api/featured는 사용자 차단을 반영한 공개 카드만 반환한다. 작품 시작은 기존 POST /api/works/play를 사용한다.
- GET /api/admin/operations는 from과 to를 YYYY-MM-DD로 함께 전달하면 양 끝 날짜를 포함한 한국 시간 최대 366일을 조회한다. 생략 시 최근 24시간이다. traffic, daily, works는 해당 기간 집계다. pulse, memoryQueue, spend, paused는 현재 상태다.

### 19차 결제

인증된 이메일 또는 전화번호가 있는 비익명 회원만 접근할 수 있다. GET /api/payments는 mode, packages, 본인 최근 주문 100건을 반환한다. POST /api/payments 본문은 아래 세 종류다.

```json
{"action":"create","requestId":"발급한 UUID","amount":5000}
{"action":"confirm","orderId":"서버가 반환한 UUID","amount":5000,"paymentKey":"토스 결제 성공 키"}
{"action":"refund","orderId":"서버가 반환한 UUID"}
```

- create는 5000·10000·30000·50000원 중 하나를 선택한다. 동일 requestId와 금액으로 재요청하면 기존 주문을 반환한다. orderId, orderName, amount를 결제창에 사용한다.
- confirm은 PG 응답의 키·주문·통화·금액·상태를 대조한다. state=paid일 때만 충전 완료다. refund는 본인의 미사용 주문 전체를 취소하며 state=refunded에서 완료된다. 지갑 원장에 topup과 refund가 기록된다. 남은 유료 크레딧이나 미확정 거래가 있으면 계정 삭제는 409다.
- 미로그인 401, 미인증 회원 403, 입력 오류 400, 다른 계정 주문 404, 금액·상태·잔액 충돌 409, 확정 승인 거절 422, 미확정 또는 처리 오류 502, 결제 비활성 503이다. 응답 유실 시 새 주문을 만들지 말고 같은 요청을 재전송한다.
- GET /api/admin/operations의 cash는 실결제 기준 gross, refunds, net, vat, fee, ai, margin과 미마감 일수 pending을 반환한다. 날짜 생략 시 cash는 한국 시간 오늘이다. 선택한 기간의 일부라도 미마감이면 fee, ai, margin은 null이다.

### 20차 결제창과 상태 알림

- GET /api/payments의 clientKey는 모드와 일치하는 공개 키이며 customerKey는 로그인 계정 UUID다. orders의 review_at이 있으면 운영자 대조가 필요하다. POST에 `{"action":"abandon","orderId":"주문 UUID"}`를 보내면 본인의 미제출 주문만 failed로 종료한다. 이미 승인 처리 중인 주문은 409다.
- POST /api/payments/webhook은 회원 세션을 사용하지 않는 PG 알림 전용 경로다. PAYMENT_STATUS_CHANGED의 data.orderId, data.paymentKey로 기존 주문을 찾는다. 알림 본문의 결제 상태와 금액을 신뢰하지 않는다. 저장된 키로 토스에 직접 조회해 주문 ID, 결제 키, 통화, 금액과 최종 상태를 대조한다.
- DONE은 승인 처리 중인 주문만 충전한다. EXPIRED와 ABORTED는 미확정 승인을 실패 처리한다. CANCELED는 원장의 미사용 전액을 확인하고 기존 보류액이 있다면 함께 해제한다. 중복·미등록·처리 완료·검토 전환은 204, 입력 오류는 400, 모드 비활성은 503, 일시 조회 실패나 응답 불일치는 502다.

### 21차 동의·연령·제재

- GET /api/safety는 현재 version, accepted, suspension을 반환한다. POST는 `{"terms":true,"privacy":true,"version":"24.1","birth":"1990-01-01"}`처럼 보낸다. 버전은 GET 응답을 사용한다. 한국 날짜 기준으로 생년월일을 검사한 뒤 계정·버전·확인 시각만 남긴다. 재전송해도 첫 시각을 유지한다. 잘못된 버전·체크 누락·날짜 형식은 400, 연령 미달은 403이다.
- 콘텐츠·운영 API와 신규 결제 주문은 미확인 시 428, 정지 시 403을 반환한다. 지갑과 본인 계정 관리, 기존 주문의 승인·환불, 웹훅은 별도 인증 규칙을 따른다. 결제 미정리 계정의 탈퇴 제한은 유지한다.
- PATCH /api/account에 kind=hideWork 또는 showWork와 작품 id를 보내면 204다. GET /api/account의 hiddenWorks는 차단한 작품 ID 목록이다. 작품 차단과 block은 별개다. 기존 방의 기록은 보존하고 새 답변 생성을 제한한다.
- POST /api/social에서 kind=report, workId, reason 및 선택적 feedbackId를 받는다. 동일 판본에 진행 중인 같은 신고는 중복 생성하지 않는다. 계정당 최근 24시간 20건을 초과하면 429다.
- GET /api/admin은 reports와 suspensions를 반환한다. PATCH의 기존 dismiss, remove 외에 `{"id":"신고 UUID","decision":"suspend","days":7,"reason":"제재 사유"}`와 `{"id":"정지 UUID","decision":"lift","reason":"해제 사유"}`를 지원한다. 기간은 1·7·30일이다. 대상 변경·이미 처리된 신고·이미 해제된 정지는 409다.

## 23차 결제 검토

- DELETE /api/account는 잔액이 없어도 검토 중인 주문이 있으면 409를 반환한다. 검토 해제 후 다시 요청한다.
- GET /api/admin/operations의 cash.recoveryOnline은 결제 워커의 최근 신호 여부, cash.recoveryDue는 처리 기한이 된 주문 수다. 검토 또는 미확정 거래로 마감이 보류되면 해당 기간 확정 마진은 null이다. 화면에서 0원으로 변환하지 않는다.

## 24차 공통 응답

- 관리자 API는 추가 인증이 필요하면 403과 mfa_required를 반환한다. /admin에서 TOTP 인증 후 갱신된 토큰으로 요청한다.
- 일반 요청 한도 초과는 429와 Retry-After 60, 제한 저장소 장애는 503이다. 결제 재요청에는 기존 주문 ID를 유지한다.
- 채팅과 지갑의 prices에는 설정이 완료된 Vertex 모델도 포함된다. model과 expectedPrice는 기존 견적을 사용한다. 게스트는 Haiku 제한을 유지한다.

## 26차 관리자 집계

GET /api/admin/operations의 analytics 권한 응답에 sampledAt과 economics를 추가했다. economics는 response_model별 turns, paid, legacy, running, unknown(진행 포함), turn_cost, turn_margin, margin_pct를 제공한다. models는 호출 모델·단계별 measured, hits, input_total, output_total, cache_read, cache_write, call_hit_pct, token_hit_pct를 포함한다. PostgreSQL numeric과 bigint는 문자열로 반환될 수 있다. null은 미상 또는 분모 없음이다. ADMIN.md에 집계 기준을 정리했다.

## 31차 자체 제작 작품

[ORIGINALS.md](ORIGINALS.md)에 작성자 권한, 작품 상세·플레이·시뮬레이션과 모드 가격 규약을 정리했다.

## 93차 모델 선택과 정액 과금

공개 ID와 완료 1턴 가격은 veil 45, reve 60, vice 100, lune 120, rose 150, rouge 150, eclat 180이다. 이 규칙이 기존 차등 가격보다 우선한다. 요약 주기와 작품 등급은 가격에 영향을 주지 않는다. 실패·중단은 청구하지 않는다. 공개 API와 클라이언트는 src/lib/models.ts만 사용한다. 공급자 매핑은 서버 전용 generation93.ts에 두고 변경 시 MODEL.md도 갱신한다.

## 99차 채팅 요청 검사

POST /api/chat은 허용되지 않은 지침 추출 또는 제한 변경 요청을 422로 거절한다. 이전에 저장된 페르소나와 고정 메모가 원인인 경우 해당 항목을 수정한다. 일반 채팅도 응답 검사와 정산이 끝난 뒤 일괄 전송한다. 출력 검사에서 거절되면 본문을 전송하지 않고 실패 정산 경로로 보낸다.
