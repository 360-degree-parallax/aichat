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
