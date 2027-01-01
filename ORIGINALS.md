# 자체 제작 작품 백엔드

## 운영자와 공개 범위

서버 환경에 ORIGINALS_ONLY=true, ORIGINALS_OWNER_ID=운영자 Supabase UUID를 지정한다. 해당 계정에 admin_access.control=true 및 운영 MFA가 필요하다. control은 기존 AI 긴급 중지 권한도 포함하므로 본인 계정만 사용한다. 등록 여부는 npm run security:check에서 확인한다. 외부 환경과 유료 모드에서 기본은 전용이며 소유자 미설정 시 아무 작품도 공개하지 않는다. 설정이 없는 루프백 모의 환경은 기존 회귀 테스트용 공개 제작 모드를 유지한다. 명시적 false는 기존 플랫폼 모드 복귀용이다.

전용 모드는 작품 제작·판본·미리보기·작가 통계·로어북 테스트·캐릭터 및 에셋 쓰기를 운영자에게 한정한다. 목록, 추천, 커뮤니티와 신규 플레이에서 다른 작성자의 작품을 제외한다. 기존 독자의 판본과 개인 대화·페르소나는 유지한다. 기존 API의 세션과 약관 검사를 거친다. UI 메뉴와 리디렉션은 변경하지 않았다.

## 작품 작성

POST /api/works 예시. 기존 PATCH /api/works의 save, publish, rollback, withdraw를 그대로 쓴다. 공개 전 starts와 plot.starts의 길이, 등장인물 참조, 도달 가능성과 결말 경로를 검사한다. 정적 경로 검사는 실제 조건 충족 가능성을 보장하지 않으므로 마지막에 무조건 전환이나 턴 기준 우회 경로를 두는 편이 좋다.

```json
{
  "title":"종착역",
  "world":"매일 밤 한 번만 열리는 역",
  "cast":[{"name":"윤","description":"역무원"},{"name":"진","description":"기관사"}],
  "starts":[{"title":"승강장","scene":"표 한 장이 바닥에 떨어졌다."}],
  "plot":{
    "starts":["platform"],
    "bible":"짧은 문장. 감정은 동작으로 드러낸다.",
    "avoid":["복잡한 감정"],
    "samples":[{"tags":["윤","표"],"text":"윤의 손끝에서 종잇장이 떨렸다."}],
    "scenes":[
      {"id":"platform","chapter":"1","speaker":"윤","goal":"탑승 여부를 묻는다",
       "plant":["표"],"memories":[{"who":"진","fact":"표는 편도다"}],
       "bonds":[{"who":"윤","status":"경계","affinity":5,"trust":10}],
       "next":[{"to":"ride","keywords":["탄다"],"requires":["표"]},{"to":"stay","after":3}]},
      {"id":"ride","chapter":"2","speaker":"진","goal":"도착","important":true,
       "resolve":["표"],"memories":[{"who":"진","fact":"표는 편도다","reveal":true}],
       "ending":true,"passage":"표는 편도다. 창밖으로 바다가 펼쳐졌다."},
      {"id":"stay","chapter":"2","speaker":"윤","goal":"작별","ending":true,
       "fallback":"문이 닫혔다. 시계가 다시 움직였다."}
    ]
  }
}
```

- POST /api/admin/simulate에 `{draft,start,tier,rows,text}`를 보낸다. rows는 시간순으로 question과 선택적 relation(affinity, trust)을 갖는다. 현재 장면·챕터·지침·예정 모델을 확인한다. DB에 턴을 쓰거나 모델을 호출하지 않는다. 모델 표시는 인증 회원 기준이다.
- GET /api/works?scope=public&id=UUID의 works[0]에서 버전, 시작점, directed와 tiers를 받는다. POST /api/works/play에 `{id,version,start:0,tier:"standard",summaryEvery:10}`를 전달한다. 설계 원본은 기존 비공개 chat_secrets에 복사한다. 추가 DB 마이그레이션은 없다.
- GET /api/chat?chatId=UUID&quote=1로 turnPrice와 head를 읽고 POST /api/chat에 chatId, requestId, text 또는 choice, expectedPrice, expectedHead를 보낸다. 플롯 방에는 model을 보내지 않는다. progress.ended가 참이면 새 요청은 409다. 이전 분기로 돌아가거나 재생성하면 해당 경로로 재계산한다. 직접 관계 수치 변경은 차단한다.
- 전환은 현재 장면에서 완료한 턴마다 배열 순으로 첫 일치 규칙 하나를 적용하며 다음 응답부터 반영한다. after는 장면 내 최소 턴, keywords는 입력 부분 일치 중 하나, requires는 미회수 복선 전체다. affinity와 trust는 기존 턴 관계의 하한이다. bonds는 인물별 연출 상태로 다음 지정까지 유지된다. passage는 장면 첫 턴에만 사용한다. ending 장면은 한 턴 뒤 종료한다.
- 최대 100개 장면, 문체 1200자, 예문 최대 50개 중 태그 점수 상위 2개, 화자·공개 기억 최근 12개, 미회수 복선 최근 10개를 지침에 포함한다. 비밀은 memories에 넣는다. world 및 기존 캐릭터 설명은 전역 자료다. 비공개 기억과 금지어의 문자 일치 및 직전 답변·연속 줄 반복을 검사한다. 의역이나 의미상 누설까지 탐지하지 못한다. 플롯 방만 응답을 검사·저장한 후 전송하므로 첫 표시가 늦다.

## 가격과 모델

| 모드 | 기본 + 증가 | 본문 |
|---|---|---|
| light | 20 + 1 | Haiku |
| standard | 35 + 2 | 설정된 Gemini 3.8 Flash, 없으면 Haiku. 중요 장면은 Sonnet |
| cinematic | 70 + 4 | Sonnet |

기본은 standard이며 게스트 모델은 Haiku로 제한한다. 게스트에게도 선택한 모드의 가격이 적용되므로 체험 잔액이 33C라면 light를 선택한다. 모의 모드는 무료다. 기존 요약 저장·주기별 상한 규칙을 유지한다. 집필 본문은 본문 모델 비용이 0이며 관계 판정과 요약은 별도다. 집필 턴도 표시한 모드 가격이 차감된다. 검사 실패 시 fallback을 우선하고 생성문에 한해 없거나 부적합하면 1회 교정한다. 호출별 한도·예산을 적용하며 독자는 완료된 턴에 한 번만 지불한다. 재검사 실패 시 응답 스트림을 중단하고 보류액을 해제한다.

RELEASE30.md의 격리 DB와 테스트 빌드에서 `npm run e2e:local -- --original`로 모의 과금 흐름을 확인한다.

## 32차 장기 플레이와 자동 키워드북

기존 플롯 방을 포함해 생성 턴에 기본 적용한다. 방에 보관한 원문과 수동 키워드북 50개는 수정하지 않는다. PROMPT_COMPACT=off로 이전 조립 방식을 복원한다. 추가 모델 호출 없이 문단과 문장 경계 중심으로 최대 500자씩 나눈다. 긴 단일 문장은 중간에서 나뉠 수 있다.

- 주인공과 세계관은 각각 앞 1000자 이내, 문체·서문·시작 장면은 각각 앞 500자 이내에서 완전한 카드 단위로 고정한다. 핵심 규칙은 맨 앞에 배치한다. secretPrompt 전체와 [고정]으로 시작하는 카드는 별도 보존한다. 장문 규칙은 500자 이내로 나눠 각각 표시한다.
- 나머지와 일반 예문은 두 글자 이상 단어를 추출하고 일부 조사와 대소문자를 정규화한다. 현재 입력, 현재 장면 단서, 최근 두 턴에서 일치한 단어에 각각 5, 3, 1점을 준다. 상위 3개까지 삽입한다. 동의어·한 글자·부정 표현과 문맥 의존적 설정은 놓칠 수 있다. 공개 조건이 있는 비밀은 plot.memories에, 복잡한 활성 조건은 수동 키워드북에 둔다.
- 기존 문체 바이블·장면 예문·관계·수동 키워드북과 최근 기억은 별도다. 예산 초과 시 자동 카드부터 뺀다. 과도한 고정 지침은 여전히 요청 거절을 유발할 수 있다. 운영자 시뮬레이션 compact는 제공한 질문 기록 기준의 예산 적용 전 미리보기다. 실제 응답 usage.prompt.compact에는 원본 글자 수 source, 필수 글자 수 fixed, 후보 개수 available, 최종 카드 수 active, 전달 글자 수 sent를 기록한다. JSON 구조, 시스템 규칙, 대화는 제외한다. 토큰 수와 모델의 실제 준수율은 별개다.

### 장기 비용 민감도

`node scripts/long-play.mjs > long-play.csv`로 재생성한다. 100, 500, 1000턴에서 5·10·20턴 요약과 집필 비율별로 비교한다. PRICING.md의 단가·환율, VAT·PG 3%, 출력 900토큰, 캐시 적중 0%, 미요약 턴당 입력 1000토큰 증가를 적용했다. 기본 입력 12000과 8000은 비교용 가정이다. 집필 비중은 요약 주기 안에 균등하게 분포하고, 생성 턴은 5%가 한 번 더 생성된다고 가정한다. 판정은 매 턴, 요약은 실제 3단계 계획 수대로 즉시 저장한다고 가정한다. standard는 Flash 80%와 Sonnet 20%, standard-no-vertex는 Haiku 80%와 Sonnet 20%다. 모든 비용은 원, 마진율은 판매가 기준이며 제작비·서버비·무료 지급분은 제외한다.

장면 진입 첫 턴에만 passage가 쓰인다. 100개 장면을 한 번씩 쓰면 1000턴 중 최대 100턴이다. 재진입 시 같은 본문이 반복될 수 있다. 표의 높은 비율은 손익 비교를 위한 가정이다. 집필 본문도 이후 대화와 요약에 들어가므로 실제 길이에 따라 원가가 달라진다. 전체 경로와 분기 상태는 매 요청 다시 읽으므로 장기 DB 처리 시간은 별도 계측이 필요하다.
