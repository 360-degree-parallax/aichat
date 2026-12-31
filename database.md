# LUCID(루시드) / 데이터베이스 설계서
[기능 기획서](features.md) · PostgreSQL 기준 논리 설계 · 아래 표는 구현 전 데이터 사전이며 실행용 마이그레이션은 별도다.

## 1. 저장 단위와 경계

**작품은 판본으로, 이야기는 턴으로, 읽던 자리는 블록으로 식별한다.** 사용자가 보는 화면의 종류는 이야기의 식별자에 들어가지 않는다. 그림은 비공개 객체 저장소에 두고 DB에는 권리·키·해시·크기만 둔다. 초기에는 PostgreSQL 하나와 비동기 작업자로 운영한다. Redis는 속도 제한과 단기 캐시에만 선택적으로 쓴다.

    계정 ─┬─ 작품 ─ 판본 ─┬─ 인물 / 사실 / 변수 / 사건
          │               └─ 시작점 ─ 장면 ─ 원고 블록
          └─ 회차 ───────── 특정 판본 하나
               ├─ 갈래 ─ 끝 턴 ─ 부모 턴 ─ … ─ 도입 턴
               │          ├─ 재생 블록 ─ 선택지
               │          ├─ 상태 변경 / 인물 지식 / 예약
               │          └─ 요약 / 기억 / 상태 스냅샷
               ├─ 기기별 읽기 위치 / 초안 / 북마크
               └─ 생성 요청 ─ 호출 시도 / 비용 예약 / 원장

공통 규약 — 별도 명시가 없으면 id UUID 기본키, created_at timestamptz. 변경 가능한 행은 updated_at과 lock_version bigint 추가. *_id는 해당 테이블 외래키, ?는 NULL 허용, U는 유일 제약, PK는 복합 기본키. key는 판본 안에서 쓰는 안정적인 문자열 키다. 실제 시각은 UTC, 극중 시각은 시작일부터 누적한 정수 분으로 저장한다. 잔액과 토큰은 정수, 금전은 최소 화폐 단위 bigint. JSONB는 버전이 있는 구조에 한정하고 API와 발행 시 타입을 검증한다.

## 2. 테이블 사전

### A. 계정과 탐색
|테이블|주요 열과 제약|사용처|
|---|---|---|
|accounts|auth_subject U, handle U, status, age_band, locale, deleted_at?|인증 제공자와 연결. 실제 생년월일 저장 최소화|
|reader_settings|account_id PK, default_mode, font_scale, line_height, auto_delay_ms, reduce_motion, sound, prose_style|기본 취향. 범위 검사 적용|
|personas|account_id, name, address_as, intro, avatar_id?, is_default|계정당 기본 한 개 부분 유일 인덱스. 시작할 때 복사|
|works|owner_id, slug U, current_version_id?, visibility, status, published_at?|작품의 영구 주소, 검색과 차단 기준|
|work_members|PK(work_id,account_id), role|소유자·편집자·테스터. 소유권은 works 기준|
|tags / version_tags|tags.slug U, label, category / PK(version_id,tag_id)|장르·관계·경고. 제외 태그도 같은 사전 사용|
|favorites / follows|PK(account_id,work_id) / PK(account_id,creator_id)|찜·작가 구독. 자기 구독 금지|
|blocks|PK(account_id,blocked_account_id)|발견·추천·댓글에서 제외|

### B. 스튜디오와 발행
|테이블|주요 열과 제약|사용처|
|---|---|---|
|work_versions|work_id, revision, base_version_id?, status, title, pitch, synopsis, cover_id?, rating, warnings[], config, schema_rev, checksum, U(work_id,revision)|초안·검토·공개·보관·차단. 작품당 편집 초안 하나|
|assets|owner_id, object_key U, sha256, media_type, bytes, width, height, rights_ref, scan_status|원본 교체 시 새 행. 검수된 파일만 사용|
|version_assets|version_id, asset_id, key, kind, character_id?, emotion?, focus, alt, U(version_id,key)|표정·배경·삽화. 인물별 기본 표정 하나|
|characters|version_id, key, display_name, public_bio, default_look?, U(version_id,key)|공개 가능한 배역 정보. 비밀 배역은 노출 조건 추가|
|character_secrets|character_id PK, motives, speech_rules, examples, boundaries|서버 생성 전용. 상세 조회에서 제외|
|lore|version_id, key, aliases[], body, reveal_expr, priority, U(version_id,key)|세계관과 비밀. 가시성 검사 후 검색|
|lore_readers|PK(lore_id,character_id)|시작부터 아는 인물. 이후 습득은 knowledge_events|
|variables|version_id, key, scope, value_type, default_json, min_val?, max_val?, enum_values?, display_policy, U(version_id,key)|전역·개인·방향성 관계 변수 정의|
|scenes|version_id, key, label, location_key, background_id?, allow_chat, is_ending, U(version_id,key)|장면 원형. 반복 방문은 턴으로 구분|
|starting_points|version_id, key, role_text, editable_fields, scene_id, clock_min, initial_values, U(version_id,key)|시작 역할별 초기 상태|
|script_blocks|scene_id, seq, kind, speaker_id?, body, cues, U(scene_id,seq)|작가가 쓴 원고. 출력용 블록과 구분|
|rules|version_id, key, trigger, priority, condition_ast, effects_ast, cooldown_min, once_only, exclusive_group?, target_scene_id?, U(version_id,key)|안전한 조건 트리와 허용 효과 목록|
|choice_defs|script_block_id, seq, label, rule_id, confirm_copy?, U(script_block_id,seq)|고정 선택지. 버튼명 변경과 행동의 의미 분리|
|studio_cases|version_id, label, start_id, fixtures, actions, expected|테스트 입력·예상 상태·금지 노출 목록|
|release_checks|version_id, checksum, check_key, severity, object_path, result|현재 체크섬과 일치하는 최신 검사만 승인에 사용|

판본에 속한 모든 참조는 같은 판본인지 복합 FK로 확인한다. 예를 들어 scenes에 U(version_id,id)를 두고 starting_points의 (version_id,scene_id)가 이를 참조한다. works의 (id,current_version_id)는 work_versions의 (work_id,id)를 참조한다. 참조가 순환되는 초기 생성은 현재 판본을 비워 둔 뒤 발행할 때 채운다. 공개 뒤에는 내용과 하위 행을 잠그고 상태 열만 전용 함수로 바꾼다. 다음 초안은 안정 키를 유지하면서 새 ID로 복사하고 참조를 다시 연결한다.

### C. 회차와 대화
|테이블|주요 열과 제약|사용처|
|---|---|---|
|runs|account_id, version_id, start_id, persona_snapshot, label, purpose, status, last_played_at|한 독자의 한 판본. purpose는 play/test. 과금·통계 분리|
|branches|run_id, name, source_branch_id?, fork_turn_id?, head_turn_id, revision, archived_at?|갈래별 최신 확정 턴. 생성 중에는 바꾸지 않음|
|turns|run_id, parent_id?, depth, request_id? U, action_kind, input_text?, channel_id, scene_id, clock_min, state_hash, engine_rev|확정된 사건만 추가. 도입은 depth=0, parent 없음|
|channels|run_id, kind, key, title, U(run_id,key)|본편·개인·그룹·공개 피드의 주소. 존재만으로 노출 금지|
|channel_events|turn_id, seq, channel_id, actor_key, op, U(turn_id,seq)|개설·참가·퇴장. 경로상 해당 시점의 멤버십 복원|
|story_blocks|turn_id, seq, channel_id, kind, speaker_id?, body, cues, audience, source_script_id?, U(turn_id,seq)|지문·대사·연락·게시물·단서. 본문은 평문, cues는 등록된 연출 키만|
|turn_choices|turn_id, seq, kind, label, rule_id?, decision_key?, U(turn_id,seq)|추천 문장과 실행 선택 구분. 과거 버튼은 열람 전용|
|decisions|turn_id, decision_key, operation, due_min?, choice_id?, U(turn_id,decision_key)|요청 열림·처리·만료. 진행 중 요청은 경로별 집계|
|read_positions|PK(branch_id,device_id,channel_id), turn_id, block_id, grapheme_offset, mode, seq_no, seen_at|기기별 이어 읽기. 늦게 온 낮은 순번 무시|
|read_receipts|PK(branch_id,channel_id), last_seen_turn_id, last_seen_seq|읽지 않은 메시지 수. 과거 회상으로 감소시키지 않음|
|drafts|PK(branch_id,device_id,channel_id), base_turn_id, encrypted_body, expires_at|미전송 입력. 서버 동기화는 선택, 기본 기기 보관|
|bookmarks|account_id, branch_id, block_id, note?, U(account_id,branch_id,block_id)|장면 회상. 다시 시작은 해당 턴 완료 기준|

모든 플레이 테이블은 run_id를 직접 보유하거나 부모 FK로 회차를 식별한다. 턴 부모와 갈래 끝에 (run_id,id) 복합 FK를 적용한다. 부모 depth+1을 강제하고 도입 턴은 회차당 한 개로 제한한다. 블록은 해당 갈래 끝의 조상이어야 한다. 한 장면에서 개인 연락과 공개 글이 함께 생겨도 턴은 하나다. 각 블록의 channel_id에 따라 독립적으로 읽는다.

### D. 사건과 기억
|테이블|주요 열과 제약|사용처|
|---|---|---|
|state_events|turn_id, seq, rule_id?, op, var_key, subject_key, target_key, old_value, new_value, visibility, U(turn_id,seq)|수치·플래그·소지품·호칭의 변경 이력. 전역은 고정 키 world 사용|
|rule_fires|turn_id, rule_id, occurrence_key, U(turn_id,occurrence_key)|한 경로의 이미 발생한 사건 판정. 다른 분기에서는 같은 사건 허용|
|schedule_events|turn_id, seq, schedule_key, op, due_min, rule_id, payload, U(turn_id,seq)|예약·실행·취소. 활성 예약은 마지막 연산으로 계산|
|knowledge_events|turn_id, seq, holder_key, fact_key, op, source_block_id?, evidence, U(turn_id,seq)|누가 무엇을 언제 알았는지. 독자·각 인물·공개 범위 분리|
|memory_items|turn_id, holder_key, fact_key, text, source_block_id?, confidence, op, supersedes_id?|추론·고정·정정·무시. 기존 행은 보존하고 경로상 최신값 사용|
|summaries|end_turn_id, holder_key, start_turn_id, prompt_rev, body, U(end_turn_id,holder_key,prompt_rev)|화자별 요약. 공통 조상까지 재사용|
|snapshots|turn_id PK, engine_rev, state_json, state_hash|초기·분기점·20턴마다 상태와 연출, 미해결 요청 저장|
|branch_state|branch_id PK, head_turn_id, state_json, state_hash|현재 읽기용 캐시. 불일치 시 스냅샷부터 복원|

예시 변수는 trust(윤서→독자, 0~100, 비공개), file_original(전역 bool), cut_start·cut_end(초 단위 int), promise(enum: open/kept/broken), submitted(bool)다. ‘이담이 원본을 받았다’와 ‘윤서가 그 사실을 안다’는 서로 다른 기록이다. 사건 발생만으로 지식 소유자를 늘리지 않는다.

### E. 모델 호출·비용·운영
|테이블|주요 열과 제약|사용처|
|---|---|---|
|generation_requests|run_id, branch_id, account_id, client_key, payload_hash, expected_head_id, expected_revision, status, lease_until, attempt_no, price_id?, quoted_units, error_code?, U(account_id,client_key)|사용자 동작 한 번의 멱등성. 요청 원문은 처리 중에만 암호화 보관|
|model_attempts|request_id, seq, provider, model, prompt_rev, input_tokens, output_tokens, latency_ms, cost_micros, status, U(request_id,seq)|분류·생성·보정 등 실제 원가. 원문 로그 기본 비활성|
|prices|model_key, length_tier, units, valid_from, valid_to?|가격표 판본. 같은 조합의 유효기간 중첩 금지|
|wallets|account_id PK, balance, held, CHECK(balance ≥ held ≥ 0)|가용량은 balance − held. 무료와 유료 구분 시 자산별 행 확장|
|holds|request_id PK, account_id, units, status, expires_at|예약·확정·해제 중 하나. 만료 복구 작업|
|ledger|account_id, request_id?, kind, delta, external_key U, reversal_of_id?, balance_after|원장 추가 전용. 요청당 차감 한 번, 환불은 반대 전표|
|outbox|event_key U, event_type, aggregate_id, payload, available_at, processed_at?, attempts|요약·통계·전달 재시도. 소비자도 event_key 중복 제거|
|reports|reporter_id, version_id, block_id?, reason, consented_excerpt?, status|신고자가 고른 범위만 운영자에게 노출|
|audit_log|actor_id, action, target_type, target_id, reason, occurred_at|검수·차단·복구·특권 열람 감사|
|product_events|event_id PK, pseudonymous_run_key, version_id, kind, mode, scene_key, occurred_at, properties|허용 목록 기반 분석. 대사·이름·초안 제외|

## 3. 분기 예시와 조회

    t0 도입 → t1 질문 → t2 허락 → t3 편집 → t4 이담에게 전달   [A]
                                  ↘ t5 삭제 → t6 재촬영       [B, 부모 t2]

B를 만들 때 t2를 갈래 끝으로 지정하고 해당 시점의 상태를 복원한다. t5의 부모는 t2다. A와 B가 t0~t2를 공유한다. 회차 전체를 시간순으로 조회하면 B에 A의 대화가 섞인다. 아래 조회는 권한을 검사한 갈래에서 최근 30턴만 읽는 예시다. 채널 열람 권한과 블록별 독자 공개 범위도 적용한다.

~~~sql
WITH RECURSIVE path AS (
  SELECT t.id, t.parent_id, t.depth, 1 AS n
  FROM branches b JOIN runs r ON r.id = b.run_id
  JOIN turns t ON t.id = b.head_turn_id AND t.run_id = r.id
  WHERE b.id = $1 AND r.account_id = $2
  UNION ALL
  SELECT t.id, t.parent_id, t.depth, p.n + 1
  FROM path p JOIN turns t ON t.id = p.parent_id WHERE p.n < 30
)
SELECT s.id, s.kind, s.body, s.cues, p.depth, s.seq
FROM path p JOIN story_blocks s ON s.turn_id = p.id
WHERE s.channel_id = $3 AND s.audience IN ('reader','public')
ORDER BY p.depth, s.seq;
~~~

드문 개인 메시지는 최근 30턴에 없을 수 있다. 페이지 기준은 마지막으로 조사한 부모 턴이며 결과가 빈 경우에도 부모가 남아 있으면 계속 탐색한다. 장편에서 병목이 측정되면 갈래별 채널 색인을 추가한다. 재생성은 기존 턴의 부모를 기준으로 임시 갈래를 만들고 성공 시 공개한다. 공통 조상이 남아 있는 동안 원래 갈래를 보관해도 공유 턴을 지우지 않는다.

## 4. 한 턴의 원자성

1. **접수 트랜잭션** — 계정과 회차 소유권, 판본 차단, 기한·선택 조건 확인. 같은 client_key와 같은 본문이면 기존 결과 반환, 다른 본문이면 409. 갈래 행을 잠그고 expected_head와 revision 비교. 진행 중 요청은 갈래당 하나로 제한한다. 지갑 행을 잠가 가용량 검사 후 held 증가, 예약·요청 생성. 커밋한다.
2. **생성 작업** — DB 잠금을 풀고 워커가 임대를 얻는다. 현재 판본·부모 턴·허용 지식을 고정해 규칙과 모델을 실행한다. 모델에는 DB 쓰기 권한을 주지 않는다. 재시도마다 attempt_no를 올려 늦은 작업 결과를 구분한다.
3. **완료 트랜잭션** — 갈래 → 요청 → 지갑 순으로 잠근다. 최신 임대 번호와 상태, 끝 턴, 판본 안전 상태 재검사. 턴·블록·효과·지식·선택을 삽입하고 갈래 끝과 캐시를 같이 교체한다. balance와 held에서 예약액을 각각 빼고 차감 전표와 outbox를 추가한다. 완료 상태로 커밋한 뒤 결과를 전달한다.
4. **취소·실패** — 같은 잠금 순서로 미확정 예약만 해제한다. 실패한 호출의 원가는 model_attempts에 남는다. 이미 완료됐다면 저장 결과를 반환한다. 워커 중단 시 임대 만료 후 제한 횟수만 재시도하고 최종 실패 시 예약을 해제한다. 무료 대본도 같은 경로를 쓰되 지갑 단계는 생략한다.

예를 들어 잔액 10, 가격 3이면 접수 후 잔액 10·예약 3·가용 7이다. 성공 후 7·0·7, 실패 후 10·0·10이다. 다른 기기가 동일 요청을 재전송해도 잔액 7을 다시 차감하지 않는다.

## 5. API 계약과 검증

|경로|입력 → 반환|검사|
|---|---|---|
|GET /works/:slug|공개 카드, 배역, 시작점, 가격표|공개 판본·등급·차단·허용 열만 조회|
|POST /runs|version_id, start_id, persona → run, branch, 도입 블록|시작점과 판본 일치. 중복 생성 키 적용|
|GET /branches/:id/play|channel, before_turn? → 블록, 진행 가능한 선택, 끝 턴, revision|과거 커서가 현재 경로에 있는지 검사|
|PUT /branches/:id/position|device, channel, block, offset, mode, seq_no → 저장 순번|읽기 위치만 변경. 과금·생성 없음|
|POST /branches/:id/actions|아래 요청 → 202와 request_id 또는 기존 결과|409 끝 턴 충돌, 422 잘못된 선택, 429 빈도 초과|
|GET /requests/:id|요청 상태, 완료 턴, 실제 차감액|요청자만 조회. 끊긴 클라이언트 복구|
|POST /branches/:id/forks|at_turn_id, label → 새 갈래|접근 가능한 조상만 허용|
|POST /branches/:id/memories|source_block, correction, scope → 기억 수정 턴|독자 소유 메모만, 과금 없이 경로 이력에 기록|
|PATCH /studio/versions/:id|If-Match, 수정 필드 → 새 lock_version|초안·편집자 권한, 충돌 시 412|
|POST /studio/versions/:id/publish|checksum, release_note → 판본과 공개 상태|발행 권한, 최신 검사, 원자적 포인터 변경|

아래 ID는 가독성을 위해 축약했다. 요청 헤더 Idempotency-Key는 전송 의도마다 한 번 생성하고 네트워크 재시도에 재사용한다.

~~~json
{
  "expected_head_id": "t1",
  "expected_revision": 1,
  "channel_id": "dm_yun",
  "action": {"kind":"say","text":"그 부분만 잘라서 이담한테 보내도 돼?"},
  "style": "balanced",
  "length": "standard",
  "price_id": "std3"
}
~~~

~~~json
{
  "status": "completed",
  "turn_id": "t2",
  "revision": 2,
  "charged_units": 3,
  "blocks": [
    {"id":"b20","seq":0,"kind":"narration","body":"윤서가 화면을 두 번 짚었다.","cues":{}},
    {"id":"b21","seq":1,"kind":"dialogue","speaker":"yun","body":"앞뒤로 5초씩 더 잘라 주세요.","cues":{"emotion":"worried"}}
  ],
  "choices":[{"id":"c2","kind":"fixed","label":"제외 구간 확인"}],
  "visible_changes":["편집 조건을 확인했다"]
}
~~~

실행 선택은 choice_id만 신뢰 가능한 조회 키로 사용한다. 수신자·파일·가격·규칙은 서버에서 다시 읽는다. 클라이언트 응답에는 비밀 지식, 판정 트리, 모델 원문 응답, 내부 추론을 포함하지 않는다.

## 6. 인덱스·보안·운영

- 보관함은 runs(account_id,last_played_at DESC,id), 작품 목록은 works(status,visibility,published_at DESC,id), 예약 작업은 outbox(available_at) WHERE processed_at IS NULL. 한국어 검색은 초기 제목·인물명 정규화와 pg_trgm을 사용하고 짧은 검색어에는 접두 검색을 병행한다.
- turns(parent_id), story_blocks(turn_id,channel_id,seq), knowledge_events(turn_id,holder_key), rules(version_id,trigger,priority DESC), generation_requests(branch_id) WHERE status IN ('queued','running')의 마지막 인덱스는 UNIQUE다. ledger(request_id) WHERE kind='charge'도 UNIQUE로 둔다.
- RLS에서 독자는 본인 회차만, 작가는 담당 작품의 초안과 테스트 회차 중 본인 소유분만 읽는다. 일반 계정은 상태·지갑·원장에 직접 쓰지 못한다. 공개 API는 허용된 열만 별도 뷰로 반환한다. 파일은 권한 검사 후 짧은 만료의 서명 URL을 발급한다.
- 요약·벡터 검색을 도입해도 회차, 조상 경로, 지식 소유자, 공개 시점, 정정 여부로 먼저 제한한다. 작가 원고와 유저 대화는 데이터로 취급한다. 임의 SQL·스크립트·외부 URL 호출을 사건 효과로 허용하지 않는다.
- 삭제 요청 즉시 열람·생성 중지 후 원문, 파생 요약, 검색 색인, 기기 동기화 초안, 첨부파일 순으로 삭제 작업을 추적한다. 거래 증빙과 신고 보존은 적용 법령·약관에 맞춰 분리한다. 백업 복구 시 삭제 목록을 재적용한다. 보관 기간과 연령 확인 방식은 출시 지역 확정 후 결정한다.
- 매일 지갑과 원장 합계, 활성 예약 합계, 완료 요청과 턴의 일대일 대응, 고아 파일을 검사한다. 임의 회차를 스냅샷부터 재생해 state_hash를 대조한다. 시간·난수·모델 문장을 다시 생성하지 않고 저장된 효과를 적용한다.
- 용량 가정 예시로 일 1만 명 × 20턴 × 6블록이면 하루 20만 턴·120만 블록이다. 턴당 본문과 이벤트가 평균 8KiB라면 하루 약 1.53GiB, 30일 약 45.8GiB다. 인덱스·백업·이미지·복제본은 별도다. 실제 부하 시험으로 파티션 도입 시점을 정한다.

## 7. 구현 순서

1. 계정·작품·판본·장면·인물·원고를 만들고 하나의 도입 턴으로 두 화면을 구현한다. 저장된 JSON 예시로 전환과 복귀를 먼저 검증한다.
2. 회차·갈래·턴·블록·상태 이벤트·읽기 위치를 연결한다. 모델 없이 두 결말을 재현하고 분기 간 상태가 섞이지 않는지 검사한다.
3. 요청·임대·호출 이력·무료 한도·outbox를 추가한다. 느린 응답·연결 끊김·중복 전송을 재현한다.
4. 인물 지식·연락·예약·요약과 스튜디오 발행 검사를 붙인다. 고유 비밀 문구로 경로별 누출을 회귀 테스트한다.
5. 공개 전 권한·신고·삭제·분석을 검증한다. 결제 도입 시 가격·예약·원장 외에 결제 주문, 결제사 이벤트, 환불 및 작가 정산 명세를 별도 설계한다.
