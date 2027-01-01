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
       "ending":true},
      {"id":"stay","chapter":"2","speaker":"윤","goal":"작별","ending":true}
    ]
  }
}
```

- POST /api/admin/simulate에 `{draft,start,tier,rows,text}`를 보낸다. rows는 시간순으로 question과 선택적 relation(affinity, trust)을 갖는다. 현재 장면·챕터·지침·예정 모델을 확인한다. DB에 턴을 쓰거나 모델을 호출하지 않는다. 모델 표시는 인증 회원 기준이다.
- GET /api/works?scope=public&id=UUID의 works[0]에서 버전, 시작점, directed와 tiers를 받는다. POST /api/works/play에 `{id,version,start:0,tier:"standard",summaryEvery:10}`를 전달한다. 설계 원본은 기존 비공개 chat_secrets에 복사한다. 추가 DB 마이그레이션은 없다.
- GET /api/chat?chatId=UUID&quote=1로 turnPrice와 head를 읽고 POST /api/chat에 chatId, requestId, text 또는 choice, expectedPrice, expectedHead를 보낸다. 플롯 방에는 model을 보내지 않는다. progress.ended가 참이면 새 요청은 409다. 이전 분기로 돌아가거나 재생성하면 해당 경로로 재계산한다. 직접 관계 수치 변경은 차단한다.
- 전환은 현재 장면에서 완료한 턴마다 배열 순으로 첫 일치 규칙 하나를 적용하며 다음 응답부터 반영한다. after는 장면 내 최소 턴, keywords는 입력 부분 일치 중 하나, requires는 미회수 복선 전체다. affinity와 trust는 기존 턴 관계의 하한이다. bonds는 인물별 연출 상태로 다음 지정까지 유지된다. ending 장면은 한 턴 뒤 종료한다.
- 최대 100개 장면, 문체 1200자, 예문 최대 200개 중 최대 2개, 화자·공개 기억 최근 12개, 미회수 복선 최근 10개를 지침에 포함한다. 비밀은 memories에 넣는다. world 및 기존 캐릭터 설명은 전역 자료다. 비공개 기억과 금지어의 문자 일치 및 직전 답변·연속 줄 반복을 검사한다. 의역이나 의미상 누설까지 탐지하지 못한다. 플롯 방만 응답을 검사·저장한 후 전송하므로 첫 표시가 늦다.

## 가격과 모델

| 모드 | 기본 + 증가 | 본문 |
|---|---|---|
| light | 20 + 1 | Haiku |
| standard | 35 + 2 | 설정된 Gemini 3.8 Flash, 없으면 Haiku. 중요 장면은 Sonnet |
| cinematic | 70 + 4 | Sonnet |

기본은 standard이며 게스트 모델은 Haiku로 제한한다. 게스트에게도 선택한 모드의 가격이 적용된다. 체험 잔액 120C는 standard로 체험 3턴을 모두 쓸 수 있는 금액이다. 독자는 플레이 메뉴에서 턴마다 모델을 고를 수 있다(POST /chat의 model). 고르지 않으면 모드에 따라 자동으로 정한다(GET /chat의 model은 auto). 고른 모델은 Haiku 20+1, Sonnet 70+4, Opus 160+10이다. 모의 모드는 무료다. 기존 요약 저장·주기별 상한 규칙을 유지한다. 매 턴 새로 생성하고 검사 실패 시 참고 블록 없이 한 번만 재생성한다. 호출별 한도·예산을 적용하며 독자는 완료된 턴에 한 번만 지불한다. 재검사 실패 시 응답 스트림을 중단하고 보류액을 해제한다.

RELEASE30.md의 격리 DB와 테스트 빌드에서 `npm run e2e:local -- --original`로 모의 과금 흐름을 확인한다.

## 32차 장기 플레이와 자동 키워드북

기존 플롯 방을 포함해 생성 턴에 기본 적용한다. 방에 보관한 원문과 수동 키워드북 50개는 수정하지 않는다. PROMPT_COMPACT=off로 이전 조립 방식을 복원한다. 추가 모델 호출 없이 문단과 문장 경계 중심으로 최대 500자씩 나눈다. 긴 단일 문장은 중간에서 나뉠 수 있다.

- 주인공과 세계관은 각각 앞 1000자 이내, 문체·서문·시작 장면은 각각 앞 500자 이내에서 완전한 카드 단위로 고정한다. 핵심 규칙은 맨 앞에 배치한다. secretPrompt 전체와 [고정]으로 시작하는 카드는 별도 보존한다. 장문 규칙은 500자 이내로 나눠 각각 표시한다.
- 나머지 설정은 두 글자 이상 단어를 추출하고 일부 조사와 대소문자를 정규화한다. 현재 입력, 현재 장면 단서, 최근 두 턴에서 일치한 단어에 각각 5, 3, 1점을 준다. 상위 3개까지 삽입한다. 동의어·한 글자·부정 표현과 문맥 의존적 설정은 놓칠 수 있다. 공개 조건이 있는 비밀은 plot.memories에, 복잡한 활성 조건은 수동 키워드북에 둔다.
- 기존 문체 바이블·장면 예문·관계·수동 키워드북과 최근 기억은 별도다. 예산 초과 시 자동 카드부터 뺀다. 과도한 고정 지침은 여전히 요청 거절을 유발할 수 있다. 운영자 시뮬레이션 compact는 제공한 질문 기록 기준의 예산 적용 전 미리보기다. 실제 응답 usage.prompt.compact에는 원본 글자 수 source, 필수 글자 수 fixed, 후보 개수 available, 최종 카드 수 active, 전달 글자 수 sent를 기록한다. JSON 구조, 시스템 규칙, 대화는 제외한다. 토큰 수와 모델의 실제 준수율은 별개다.

### 33차 문체 예문

plot.samples의 text는 1~1000자다. moods, statuses, situations, scenes, speakers, tags는 각각 최대 20개 문자열이다. minAffinity, maxAffinity, minTrust, maxTrust는 0~100이다. 현재 입력과 장면, 최근 대화, 관계로 예문을 고른다. 일반 examples와 기존 장면 passage 및 fallback도 참고용이다. 합계 1200자까지 사용하고 예산 부족 시 생략한다. referenceCount와 referenceChars로 확인한다.

전체 예문과 생성문을 정규화해 문장과 연속 부분 문자열을 비교한다. 관용구가 오탐될 수 있고 의역과 짧은 부분 인용은 통과할 수 있다. 예문에 미공개 단서를 넣지 않는다.

### 장기 비용 민감도

node scripts/long-play.mjs > long-play.csv 로 재생성한다. 100·500·1000턴, 요약 5·10·20턴, 재시도 0·5·10%를 비교한다. 예문 포함 기본 입력 12000→8000토큰은 가정이다. 1000턴, 10턴 요약, 재시도 5%에서 Vertex 없는 standard의 턴당 원가는 18.10→14.57원이다. 직접 출력이 사라져 기존 생성 비율이 낮을수록 비용이 증가한다. 실측은 공급자 사용량을 따른다.

### 34차 세계 상태

기존 세계관 텍스트인 최상위 world와 별개로 plot.world에 아래 객체를 추가한다. 생략한 작품의 동작은 그대로다. 기존 플롯의 시작 장면과 엔딩 연결 요건도 유지된다.

```json
{
  "places": ["기숙사", "훈련장"],
  "start": "기숙사",
  "day": 1,
  "minute": 1435,
  "actors": [{"id":"루안","place":"훈련장"}],
  "variables": [
    {"id":"행동력","initial":3,"min":0,"max":3},
    {"id":"훈련완료","initial":false},
    {"id":"날씨","owner":"world","initial":"비"},
    {"id":"루안_경쟁심","owner":"루안","initial":30,"min":0,"max":100,"hidden":true}
  ],
  "rules": [
    {"command":"훈련장으로","at":"기숙사","minutes":10,
     "moves":[{"who":"player","to":"훈련장"}]},
    {"command":"함께 훈련","at":"훈련장","when":[{"id":"훈련완료","equals":false}],
     "minutes":30,"changes":[{"id":"행동력","add":-1},{"id":"훈련완료","set":true},{"id":"루안_경쟁심","add":3}]}
  ]
}
```

- 시간은 기본 1일차 08시다. minute은 자정 이후 0~1439분이다. 예시의 첫 이동 후 2일차 00시 05분, 첫 훈련 후 00시 35분이 된다. 일반 대화로는 시간이 흐르지 않는다.
- 장소 최대 100개, 인물 64명, 변수 128개, 규칙 200개다. 이름과 명령은 40자 이내다. 인물은 player와 world를 제외한 고유 ID를 쓴다. 변수 ID는 작품 안에서 고유해야 한다. owner는 player(기본), world, 등록된 인물 중 하나다.
- 정수는 ±100만 이내다. add 결과는 min과 max 범위로 제한한다. set은 초기값과 같은 타입의 범위 내 정수, 불리언 또는 1~40자 문자열을 받는다. 수치 하한만으로 행동을 차단하지 않으므로 필요한 조건은 when으로 지정한다.
- command는 앞뒤 공백을 제거하고 정확히 일치해야 한다. scene을 함께 지정하면 그 장면에서만 작동한다. command 없이 scene만 지정하면 시작과 재진입을 포함한 장면 진입 때 적용한다. at은 플레이어의 장소, when은 모든 값의 일치를 요구한다. 각 시점에 위에서부터 첫 일치 규칙 하나만 적용한다. 한 규칙으로 최대 7일, 이동 16건, 변수 변경 16건까지 처리한다.
- 행동은 해당 턴 본문 생성 전에 적용한다. 기존 플롯의 next는 별도로 판정하여 완료 뒤 다음 장면으로 넘어간다. 이동만으로 장면이나 화자가 바뀌지는 않는다. 상태 조건이 맞지 않아도 기존 next는 실행될 수 있다.
- GET /api/chat의 progress.world에 일차, 분, 위치, 현장 공개 인물과 공개 변수가 담긴다. quote=1도 동일하다. 인물의 hidden은 해당 인물과 소유 변수를 가린다. POST /api/admin/simulate의 world는 관리자용 전체 상태다. 같은 응답의 prompt에는 공개 상태만 들어간다. 비밀은 공개 세계관, 예문, 화자 이름에 중복 기재하지 않는다.
- 기존 방은 개설 시점 설정을 유지한다. 선택한 분기의 완료 턴만 재생하므로 요약과 무관하며 별도 DB 마이그레이션이나 모델 호출이 없다. 공개 변수는 프롬프트 예산을 사용한다.

### 35차 자연어 행동

34차 훈련 예시에서 rules의 두 번째 항목을 아래와 같이 교체한다.

```json
{
  "command": "함께 훈련",
  "intent": "루안과 함께 훈련한다",
  "at": "훈련장",
  "present": ["루안"],
  "when": [{"id":"훈련완료","equals":false}],
  "minutes": 30,
  "changes": [
    {"id":"행동력","add":-1},
    {"id":"훈련완료","set":true},
    {"id":"루안_경쟁심","add":3}
  ]
}
```

- '루안이랑 같이 연습할래'를 입력하면 하이쿠가 관계 변화와 함께 행동 번호 하나 또는 null을 반환한다. intent는 최대 40자의 공개용 설명이다. 장면당 최대 32개이며 scene 미지정 규칙도 포함한다. 효과와 비공개 조건을 설명에 적지 않는다. 장면 안에서 행동 설명은 서로 구별되도록 작성한다.
- 정확한 command가 있으면 기존 명령 처리부터 한다. intent가 없는 규칙은 모델이 고를 수 없다. 기존 방에는 개설 당시 설정이 유지된다. 새 설정으로 발행하고 새 방에서 시험한다.
- 서버는 선택한 규칙의 scene, at, present(지정 인물 전원이 같은 장소), when을 확인한다. intent가 있는 행동에서 음수 add가 하한 아래로 내려가면 전체 행동을 거절한다. 소모성 자원에는 min을 명시한다. 비공개 값과 실패한 조건은 본문 모델에 전달하지 않는다.
- 거절한 행동은 장면 턴과 세계 상태를 진행하지 않는다. 답변이 정상 생성되면 일반 대화처럼 관계 판정과 과금이 적용된다. 선택 없음, 후보 외 번호, 판정 실패는 일반 대화로 처리한다. 기존 after와 keywords는 일반 대화에도 적용되므로 성공이 필수라면 next 항목에 "requiresAction":"함께 훈련"을 지정한다. 다른 전환 조건과 함께 검사한다.
- CHAT_MODE=claude이고 RELATION_MODE가 rules가 아닐 때 자연어 판정이 동작한다. 기존 판정 요청에 후보를 추가한다. 관계 규칙이 일치해 판정을 생략하던 턴도 후보가 있으면 한 번 호출하고 작성된 관계 규칙을 우선한다. 재생성은 원래 판정을 재사용한다. 정확한 명령은 모의 모드에서도 동작한다.
- POST /api/admin/simulate에서 자연어 text를 주고 actions를 확인한 뒤 actionId(규칙 배열의 1부터 시작하는 번호)를 넣어 action과 world를 미리 볼 수 있다. 이전 턴은 rows[].action_id로 재현한다. 이 API는 하이쿠를 호출하지 않는다. 독자용 채팅에는 행동 번호를 입력받지 않는다.

### 36차 사건과 결말

아래 예시는 plot 전체다. 시작 장면 한 개와 조건부 엔딩만으로 자유 진행할 수 있다. 작품의 starts와 cast는 별도로 등록한다.

```json
{
 "starts":["camp"],"bible":"짧은 관찰과 대사",
 "scenes":[{"id":"camp","chapter":"1","speaker":"진","goal":"야영지에서 다음 행동을 기다린다"}],
 "world":{
  "places":["야영지"],"start":"야영지","actors":[{"id":"진","place":"야영지"}],
  "variables":[{"id":"명성","initial":0}],
  "rules":[
   {"command":"쉬기","intent":"둘만의 자유 시간 시작","pace":"free"},
   {"command":"재개","intent":"자유 시간을 끝내고 사건 진행","pace":"story"},
   {"command":"점검","intent":"화로의 불씨를 제거한다"},
   {"command":"다음 날","minutes":1440},
   {"command":"귀환","intent":"여행을 마치고 돌아간다"}
  ],
  "beats":[
   {"id":"q","kind":"quest","title":"야영지 안전","cue":"화로를 점검해 달라는 부탁을 받는다."},
   {"id":"safe","kind":"event","group":"화로","action":"점검","title":"사전 예방","cue":"꺼지지 않은 불씨를 발견해 끈다."},
   {"id":"fire","kind":"event","group":"화로","day":2,"title":"화재","cue":"화로에서 불길이 번진다."},
   {"id":"done","kind":"complete","quest":"q","requires":["safe"],"title":"안전 확보","cue":"감사의 인사를 받는다.","changes":[{"id":"명성","add":5}]},
   {"id":"lost","kind":"fail","quest":"q","requires":["fire"],"title":"실패","cue":"야영지를 떠난다."},
   {"id":"jin","kind":"route","actor":"진","trust":60,"requires":["done"],"title":"동료","cue":"진이 다음 여행을 제안한다."},
   {"id":"rare","kind":"event","chance":10,"at":"야영지","title":"희귀 조우","cue":"숲에서 은빛 새가 다가온다."},
   {"id":"pair","kind":"ending","action":"귀환","requires":["jin"],"title":"동행","cue":"다음 여행을 함께 준비하며 마무리한다."},
   {"id":"alone","kind":"ending","action":"귀환","title":"귀향","cue":"집으로 돌아오며 마무리한다."}
  ]
 }
}
```

- 최대 120개다. id는 고유하며 title은 공개 명칭, cue는 발동한 턴의 서술 지침이다. 명령 적용 후 배열 순으로 한 번씩 판정한다. 각 항목은 분기당 한 번만 발동하고 changes는 기존 변수의 set 또는 add를 사용한다. 후속 항목은 같은 턴의 선행 결과를 본다. 한 턴에 event는 최대 한 개이며 ending은 첫 일치 항목에서 멈춘다.
- scene, at, action(성공한 명령), day와 minute(최초 가능 일시), affinity와 trust(방의 관계 하한), when(변수 일치), requires(선행 항목 ID 전체)를 함께 검사한다. 개인별 수치는 별도 변수로 설정한다. group을 공유하면 먼저 발생한 결과가 다른 결과를 막는다. 이미 발생한 사건을 바꾸려면 해당 ID를 requires에 넣은 후속 사건과 changes를 사용한다.
- quest는 active로 시작하며 complete 또는 fail의 quest에 앞서 정의한 퀘스트 ID를 넣는다. route에는 공개 인물 actor를 지정한다. 전용 장면은 next의 requiresBeat에 해금 ID를 넣는다. chance는 조건이 맞을 때의 1~100 정수 확률이다. 방 ID, 항목 ID, 해당 항목의 판정 횟수로 재현하며 금전 추첨용이 아니다.
- world.free 기본값은 false다. pace가 free인 행동부터 자동 사건, 자동 퀘스트, 엔딩, 장면 전환과 별도 events 지침을 멈춘다. 사용자가 직접 실행한 action 연결 항목과 명시적 시간 변경은 허용한다. story로 돌아오면 현재 조건으로 다시 판정한다. 일시적인 조건을 대기열에 쌓지 않는다. 보류 중 종료 명령은 재개 뒤 다시 실행한다.
- GET /api/chat의 progress.story는 공개 사건·퀘스트·루트·결말을 반환한다. POST /api/admin/simulate의 seed에 방 ID를 넣고 동일한 rows와 관계를 제공하면 같은 판정을 확인할 수 있다. finalTurn은 해당 응답이 결말임을, ended는 이미 종료됐음을 나타낸다. 종료 조건의 실제 도달 가능성은 발행 전 시뮬레이션으로 확인한다.

### 37차 인물별 기억과 관계

신규 작품이나 새 판본의 plot에 minds를 넣어 활성화한다. 빈 객체만 넣어도 화자별 대화와 관계가 분리된다. 기존 방은 시작할 때 고정된 판본을 사용한다. 아래 예시는 등장인물 진과 윤, platform 장면, 입장 명령, 검증 사건이 있는 작품용이다.

```json
{
  "facts": [
    {"id":"key","text":"금고의 열쇠는 서재에 있다","aliases":["은빛열쇠"],"hint":"행방을 물으면 말을 아낀다"}
  ],
  "rules": [
    {"on":{"enter":"platform"},"once":true,"do":[
      {"op":"observe","who":"진","fact":"key"},
      {"op":"believe","who":"윤","fact":"key","claim":"열쇠는 바다에 빠졌다"}
    ]},
    {"on":{"action":"입장"},"once":true,"do":[
      {"op":"bond","from":"진","to":"윤","trust":55,"affinity":10,"status":"동료"},
      {"op":"tell","from":"진","to":"윤","fact":"key","minTrust":50}
    ]},
    {"on":{"beat":"검증"},"do":[{"op":"disclose","who":"진","fact":"key"}]}
  ]
}
```

진이 직접 본 사실은 서버에 남고 본문 모델은 우선 hint만 받는다. 윤의 믿음은 검증되지 않은 주장이다. 입장 성공 시 진이 윤을 신뢰하는 정도가 55가 되어 진에게 들은 내용으로 윤의 믿음이 바뀐다. 검증 사건 전에는 진실의 원문이 나오지 않는다. 사건 이후 진은 목격, 윤은 전언으로 기억한다. 다른 인물에게 자동 전파되지 않는다.

- facts 최대 128개, 사실마다 별칭 8개까지다. rules 최대 200개, 규칙마다 연산 16개까지다. 장면 진입, 성공한 행동, 발동한 사건 순으로 각 시점의 규칙을 작성 순서대로 실행한다. once는 해당 분기에서 첫 트리거에 한 번만 실행되며 연산이 조건 미달로 건너뛰어져도 소비된다.
- observe는 직접 확인, believe는 오해를 포함한 믿음, tell은 전달이다. 전언은 최초 출처와 직전 전달자를 구분한다. 타인의 전언과 믿음은 직접 확인한 내용을 덮어쓰지 못한다. disclose는 목격자에게만 허용된다. 유저 발화나 생성문에서 임의로 사실이나 신뢰를 추가하지 않는다. 이동이나 같은 장소에 있는 것만으로 목격 처리하지 않는다.
- bond는 from에서 to로 향하며 affinity와 trust는 증감량으로 0~100에 제한한다. 반대 방향은 별도로 설정한다. 개인 루트의 actor 조건에는 해당 인물이 화자였을 때 저장한 유저와의 관계를 쓴다.
- 장면 next 항목에 아래 requiresMind 값을 추가하면 전언 출처와 신뢰도를 동시에 검사한다. knowledge와 bond 중 하나만 써도 된다. kind는 observed, reported, belief 중 하나다. 이 조건은 서버가 아는 사실로 판단하며 독자 공개와는 별개다.

```json
{"requiresMind":{"knowledge":{"who":"윤","fact":"key","kind":"reported","source":"진"},"bond":{"from":"진","to":"윤","minTrust":50}}}
```

- 본문에는 현재 화자의 공개 가능한 기억 최근 16개와 비밀 대응 힌트 최근 6개를 사용한다. 방의 혼합 요약과 벡터 검색 대신 해당 화자의 최근 대화와 과거 키워드 일치 인용 최대 4개를 쓴다. 유저의 질문과 인물 답변은 사실의 근거로 승격되지 않는다. 독자에게는 계속 방 전체 기록과 요약을 보여준다. 방 요약 워커는 전체 플레이 기록을 처리한다.
- 공통 세계관·시작 장면·유저 노트·공개 상태·사건 제목과 연출·키워드북에는 공통으로 알려져도 되는 내용만 쓴다. 비밀 원문은 facts에만 둔다. 기존 장면 memories는 이 모드에서 reveal된 공통 기억만 사용한다. 힌트와 claim은 모델에 전달될 수 있다. 고유한 별칭을 쓰고 일반 단어나 짧은 인명은 피한다. 필수 프롬프트가 차단 표현과 충돌하면 생성이 중단될 수 있다.
- 비밀과 별칭은 유니코드 정규화, 대소문자·공백·기호 제거 후 검사한다. 허용되지 않은 화자 태그와 금지 표현은 전송 전에 차단한다. 43차부터 자동 재시도하지 않는다. 의미상 의역, 간접 암시와 태그가 없는 자유 서술까지 완전히 막지는 못한다. 운영자용 POST /api/admin/simulate의 minds에는 공개된 ID, 인물별 기록과 NPC 관계가 포함된다. 독자 API에 이 내부 장부를 노출하지 않는다.

### 37차 후속 프롬프트 압축

생성 직전 시스템 지침, 장면 상태, 하이쿠 행동·관계 판정 및 요약 규칙을 축약한다. 내부 기호는 지침용이다. 작품 원문과 대화 기록, 관리자 추가 규칙, 예문, 서버 판정 데이터는 그대로 둔다. 관리자 미리보기의 prompt도 축약한 장면 JSON을 반환한다. 동일 장소의 인물은 이름만 나열하고 시각은 일차와 시·분으로 표시한다. 개인기억의 전언은 전달자 뒤에 최초 출처가 다를 때만 그 출처를 덧붙인다.

Node 24에서 node scripts/prompt-size.mjs로 합성 입력의 본문 모델 요청을 비교한다. system은 시스템 블록 본문, total은 시스템과 메시지 본문의 유니코드 코드 포인트 합이다. scene은 system에 포함된다. 기준 버전은 3676efc이며 같은 스크립트를 두 작업 사본에서 실행했다.

| 합성 조건 | 시스템 글자 수 | 전체 입력 글자 수 | 전체 입력 구형 토큰 추정 |
|---|---:|---:|---:|
| 기본 장면 | 761 → 363 | 887 → 452 | 641 → 407 |
| 현장 인물 6명, 기억 8개 | 2347 → 996 | 2473 → 1085 | 1516 → 1004 |
| 위 장면에 대화 12턴 추가 | 2347 → 996 | 5823 → 4435 | 5968 → 5456 |

구형 토큰 추정은 별도 로컬 환경에서 size 함수를 @anthropic-ai/tokenizer 0.0.4의 countTokens로 교체한 참고치다. 현행 Claude의 청구 토큰과는 다를 수 있다. 역할 구분 비용, 캐시, 별도 판정·요약 호출과 출력은 제외했다. 실서비스 비용은 제공사 usage 기준으로 확인한다.

## 38차 달력과 NPC 일과

다음은 world.calendar에 넣는 예다. 작품에 장소 도서관, 배우 윤과 진, 불리언 변수 휴관을 먼저 등록한다. 1일 차는 월요일이고 오전 8시에 시작한다고 가정한다.

```json
{
  "epoch": "2028-02-28",
  "turnMinutes": 5,
  "routines": [
    {"who":"윤","minute":540,"place":"도서관","activity":"자료 정리","weekdays":[1,3,5],"when":{"id":"휴관","equals":false}},
    {"who":"진","minute":550,"place":"도서관","activity":"열람"}
  ],
  "meetings": [
    {"id":"조사","minute":560,"place":"도서관","participants":["윤","진"],"weekdays":[1,3,5]}
  ],
  "appointments": [
    {"id":"약속","actor":"윤","title":"책 반납","day":1,"minute":600,"grace":10,"place":"도서관"}
  ],
  "anniversaries": [{"id":"개관","date":"02-29","title":"개관 기념일"}]
}
```

- epoch는 1일 차 날짜다. minute은 자정부터의 분, weekdays는 월요일 1부터 일요일 7까지다. 북반구 기준으로 3·6·9·12월에 계절이 바뀐다. 시작 전 일과는 소급 적용하지 않으므로 초기 위치는 actors에 적는다.
- 일반 대화는 turnMinutes만큼 진행한다. 기본은 0이다. 규칙 행동은 자체 minutes만 쓴다. 자유 진행에서는 이동과 변수 변경을 허용하되 시계는 멈춘다.
- 일과와 모임은 day와 weekdays를 생략하면 매일 반복된다. 일과로 정한 위치와 활동은 다음 이동까지 유지된다. 같은 시각엔 일과, 명시적 이동과 변수 변경, 기념일, 약속 개시, 모임, 약속 판정 순이다. 휴관을 미리 바꾸면 다음 일과가 달라진다. 휴관 시 다른 곳으로 보내려면 반대 조건의 일과도 등록한다.
- 모임은 전원이 그 장소에 있을 때만 열린다. minds.rules에 `{"on":{"meeting":"조사"},"do":[{"op":"bond","from":"윤","to":"진","trust":3}]}`을 추가하면 유저가 없어도 윤의 진에 대한 신뢰가 오른다. tell로 이미 아는 사실을 전할 수 있다. 한 번만 일어나는 효과에는 once를 켠다.
- 약속은 플레이어와 배우의 공개 일정이다. 배우도 직접 도착해야 한다. 두 사람이 10시에 함께 있으면 onTime, 이후 10시 10분까지 만나면 late, 그때까지 못 만나면 missed다. 어느 쪽의 귀책인지는 구분하지 않는다. when은 개시 시점에 확정한다. 다른 조건의 약속을 별도 ID로 등록해 시간을 바꿀 수 있다.
- 기억 규칙의 on에 `{"appointment":"약속","outcome":"late"}` 또는 `{"anniversary":"개관"}`을 사용한다. 기억으로 남길 내용은 facts에 정의하고 observe로 연결한다. 2월 29일은 윤년에만 발생한다.
- progress.world.calendar에 날짜, 요일, 계절, 시간대, 당일 기념일과 공개 약속 상태가 나온다. 비공개 모임은 관리자 시뮬레이션 응답의 world.calendar.meetings에서 최근 32건만 확인한다.

## 39차 소지품과 거래

world에 다음처럼 설정한다. 예시는 진이 있는 장소에서 꽃을 사서 선물하면 개인 루트가 열리는 구성이다. 기존 작품의 places, start, actors, 결말 설정은 유지한다.

```json
{
  "inventory": {
    "currency": "은화",
    "items": [{"id":"꽃"}, {"id":"검","unique":true,"slot":"손"}],
    "stock": [{"owner":"진","item":"꽃","count":3}, {"owner":"world","item":"검"}],
    "wallets": [{"owner":"player","balance":20}],
    "prices": [{"actor":"진","item":"꽃","buy":8,"sell":4}],
    "tastes": [{"actor":"진","item":"꽃","affinity":15}]
  },
  "rules": [
    {"command":"구매","intent":"진에게 꽃 한 송이를 산다","transaction":{"op":"buy","actor":"진","item":"꽃"}},
    {"command":"선물","intent":"진에게 꽃 한 송이를 준다","transaction":{"op":"gift","actor":"진","item":"꽃"}}
  ],
  "beats": [
    {"id":"친구","kind":"route","actor":"진","affinity":15,"action":"선물","title":"첫 선물","cue":"진이 꽃을 소중히 간직한다"}
  ]
}
```

- 수량 count 기본값은 1이다. 공개 배우와 player는 각각 가방과 지갑이 있다. world는 획득용 공동 재고다. pickup에는 규칙의 at으로 장소를 지정한다. lose는 영구 소실, consume은 consumable이 true인 물건만 소비한다.
- equip과 unequip은 owner와 item을 쓴다. 기본 소유자는 player다. 같은 slot에는 한 종류만 착용한다. 마지막 수량이 빠지면 자동 해제된다. 규칙이나 사건에 `"needs":[{"item":"검","equipped":true}]`를 추가해 착용을 요구한다. equipped를 빼면 소지만 검사한다.
- buy와 sell은 유저 관점의 구매와 판매다. 가격표와 별도로 허용할 행동 규칙을 등록한다. 판매가는 구매가 이하다. actor는 같은 장소에 있어야 한다. receive는 배우에게서 받기, gift는 배우에게 주기다. swap은 유저가 item을 count개 주고 배우에게서 take를 amount개 받는다.
- 선물은 배우별 품목당 처음 한 번만 호감도 보정을 준다. 보정 합계는 -100부터 100까지다. 배우가 지정된 사건과 현재 화자의 장면 전환 조건에 반영된다. 원본 감정 점수는 유지한다.
- progress.world.inventory에서 플레이어 잔액, 소지품, 선물 보정, 현장 가격표를 확인한다. 모델에는 현장 가격표를 등록순 최대 8개 전달한다. 관리자 시뮬레이션의 world.inventory.owners에서 배우별 재산과 월드 재고를 확인한다.

## 40차 하루 진행과 행동력

다음은 world 설정 예시다. 평일 수업에 출석하면 훈련을 두 번 할 수 있다. 주말은 자유롭게 대화하다 취침할 수 있다.

```json
{
  "places": ["학교","훈련장"],
  "start": "학교",
  "minute": 480,
  "calendar": {"epoch":"2028-02-28"},
  "variables": [{"id":"근력","initial":0}],
  "rules": [
    {"command":"출석","intent":"오전 수업을 듣는다"},
    {"command":"훈련","intent":"훈련장에 가서 검술을 연습한다","minutes":30,"moves":[{"who":"player","to":"훈련장"}],"changes":[{"id":"근력","add":1}]},
    {"command":"휴식"},
    {"command":"취침","moves":[{"who":"player","to":"학교"}]}
  ],
  "timetable": {
    "slots":[
      {"title":"수업","minute":480,"choices":[{"command":"출석","finish":true}]},
      {"title":"오후","minute":780,"points":2,"places":["훈련장"],"choices":[{"command":"훈련","cost":1},{"command":"휴식","finish":true}]},
      {"title":"밤","minute":1200,"choices":[{"command":"취침","finish":true}]}
    ],
    "overrides":[
      {"weekdays":[6,7],"slots":[{"title":"주말","minute":480,"choices":[{"command":"취침","finish":true}]}]}
    ]
  }
}
```

- 시간표는 하루 최대 24구간이다. 모든 첫 구간의 minute은 world.minute와 같아야 한다. 이름은 같은 날 중복할 수 없고 시각은 오름차순이다. 기본 시간표와 다른 날은 overrides에 먼저 일치하는 것 하나를 쓴다. 시작일과 매일 기상 시 from·to(일차 양끝 포함), weekdays(월 1~일 7), when(변수 id와 equals)을 검사한다. 시험 기간, 축제, 방학은 넓은 조건보다 앞에 둔다.
- 행동력 points는 구간별로 새로 지급하며 이월하지 않는다. 하루 총량을 하나로 관리하려면 구간 하나로 설정한다. cost 기본값은 0이다. finish 또는 행동력 소진 시 다음 시작 시각으로 이동한다. 마지막 구간 종료는 다음 날 기상으로 이어진다. 그 외 행동은 규칙의 minutes만 보낸다. 구간을 넘기는 행동, 허용되지 않은 플레이어 이동 목적지, 시간 밖의 명령은 거절한다.
- choices의 fromMinute와 throughMinute는 행동 시작 시각을 양끝 포함으로 제한한다. 예를 들어 정상 출석은 500분까지, 지각은 501분부터로 두고 별도 지각 규칙에 changes로 감점을 지정한다. 결석도 별도 규칙으로 만든다. 각 구간에 시간 제한 없는 finish 또는 비용 1인 선택을 넣는다. 소지품·장소·장면 조건까지 고려해 항상 실행 가능한 출구를 남긴다.
- 일반 채팅은 turnMinutes를 무시한다. 기본 holdDialogue를 false로 바꾸면 시간이 정지한 채 대화로 사건과 장면을 진행할 수 있다. 기존 free 및 pace 제어와 병용하지 않는다. 장면 입장 규칙은 시간이나 플레이어 위치를 바꿀 수 없다. beats의 slot은 행동 후 도착한 구간 이름으로 판정한다. 필수 사건은 구간 종료 행동과 연결한다.
- 작가가 정한 묶음을 실행하려면 선택에 `"plan":["훈련","훈련","취침"]`처럼 후속 명령을 최대 31개 넣는다. 유저가 해당 선택을 하면 같은 턴 안에서 순서대로 처리한다. 추가 모델 호출은 없다. 자동 실행은 다음 장면 후보가 없는 동적 장면에 사용한다. 사건 연출, 결말, 실행 실패 시 멈추고 완료한 행동은 유지한다. 후속 명령의 plan은 무시한다. 중단한 나머지는 다음 턴으로 이월하지 않는다.
- progress.world.timetable은 현재 구간, 잔여량, 시간과 비용에 맞는 선택, 다음 시작 시각, 직전 하루의 마지막 32개 행동을 제공한다. 선택 이름은 공개 문구로 작성한다. 장소, 재고, 숨은 조건은 실행 시 별도 판정한다. 게임 시간 정지는 채팅 과금과 무관하다.

## 41차 성장과 육성

아래 world 예시는 검술을 수련하고 시험을 통과하면 기사 자격과 검사 직업을 얻는다. 이후 시합에서 공동 1위 이상을 달성하면 기사단 결말을 연다. 달력은 필수이고 시간표는 선택이다.

```json
{
  "places": ["훈련장"],
  "start": "훈련장",
  "calendar": {"epoch": "2028-02-28"},
  "actors": [{"id":"진","place":"훈련장"}],
  "rules": [
    {"command":"수련","intent":"검술 훈련을 한다","minutes":60},
    {"command":"휴식","minutes":120},
    {"command":"취침","minutes":1440},
    {"command":"시험","minutes":30},
    {"command":"시합","minutes":60,"requiresGrowth":{"skill":"베기","job":"검사"}}
  ],
  "growth": {
    "stats": [{"id":"검술","talent":120}],
    "traits": [{"name":"민첩함","stat":"검술","bonus":30}],
    "xpPerLevel": 100,
    "activities": [
      {"command":"수련","effect":{"kind":"train","stat":"검술","gain":10,"xp":50,"chance":95,"critical":10,"fatigue":20,"stress":5}},
      {"command":"휴식","effect":{"kind":"rest","fatigue":60,"stress":50,"treat":true}},
      {"command":"시험","effect":{"kind":"exam","stat":"검술","pass":15,"promotion":"기사"}},
      {"command":"시합","effect":{"kind":"contest","stat":"검술","pass":15,"top":1}}
    ],
    "rivals": [{"actor":"진","stat":"검술","initial":20,"daily":2}],
    "unlocks": [
      {"kind":"skill","name":"베기","ability":{"stat":"검술","min":10,"mastery":1}},
      {"kind":"job","name":"검사","ability":{"stat":"검술","min":15},"promotion":"기사"}
    ]
  },
  "beats": [
    {"id":"기사단","kind":"ending","title":"기사단 입단","cue":"단장이 휘장을 내민다.","action":"시합","requiresGrowth":{"job":"검사","outcome":"pass","top":1}}
  ]
}
```

### 판정 기준

- activities는 이미 등록한 command에 효과 하나를 연결한다. stats는 최대 16개다. 기본 재능 100에 해당 능력치의 trait 보너스를 더하고 0~300%로 제한한다. 예시의 수련은 150%다.
- 훈련 성공률은 chance에서 (피로 + 스트레스) ÷ 5의 정수부를 뺀 백분율이다. 성공하면 critical 확률로 대성공한다. 획득 능력치와 경험치는 각각 기본량 × 성장률 ÷ 당일 해당 능력치 시도 순번으로 계산한다. 대성공은 두 배로 계산한 뒤 소수점을 버린다. 숙련도는 성공 1, 대성공 2가 오른다. 능력치와 숙련도 상한은 각각 10,000이다. 레벨은 1부터 100까지다.
- 같은 능력치는 여러 명령을 합쳐 하루 5회까지 시도한다. 실패해도 시간, 재료, 피로와 시도 횟수가 소모된다. 규칙의 changes는 시도 자체에 대한 효과다. 성공 전용 보상은 사건에 action과 requiresGrowth.outcome을 함께 설정한다. success와 critical은 별개다. 일회성 사건은 기존 beats와 같이 분기에서 한 번만 발생한다.
- 피로 100은 부상, 스트레스 100은 질병이다. 훈련·시험·시합이 제한된다. 자정마다 피로 20, 스트레스 10이 줄며 해당 수치가 0이 되면 회복된다. rest에 treat를 켜면 잔여 수치와 관계없이 치료한다. 시간표를 쓸 때 훈련만으로 진행하는 구간에는 휴식이나 구간 종료 선택도 넣는다.
- 시험과 대회는 각 명령당 하루 1회다. pass는 기준 능력치, top은 대회 순위 상한이다. 경쟁자 점수는 시작 시점 initial에 경과 일수 × daily를 더한다. 동점은 공동 순위로 계산한다. 예를 들어 1위가 두 명이면 다음은 3위다. 참가자는 공개 배우만 허용한다. 승급 자격 promotion은 합격하면 유지된다.
- 규칙과 사건의 requiresGrowth는 ability, level, skill, job, promotion을 모두 만족해야 통과한다. 사건에는 이번 행동의 outcome 및 top도 사용할 수 있다. 결과값은 훈련 success·critical·failure, 시험과 시합 pass·fail, 휴식 rest다. 직업과 스킬은 조건을 만족하면 자동으로 열리며 동시에 여러 개를 보유할 수 있다.
- progress.world.growth에서 현재 성장 상태와 last를 확인한다. 시합 후 다른 활동을 하면 직전 순위표는 previousContest에 남는다. weekly와 monthly는 각각 월요일과 월초에 마감된 직전 기간의 경험치·레벨·능력치·숙련도 증감이다. 월요일이 1일이면 둘 다 마감한다. 자정을 넘기는 행동의 성과는 시작일에 반영한다. 관리자 시뮬레이션에서만 경쟁자의 현재 능력치 전체를 조회한다.

## 42차 전투와 범용 행동 판정

아래 world 예시에서는 설득에 성공하면 전투를 피한다. 실패하면 진을 동료로 영입하고 도전할 수 있다. 도주하거나 항복하면 다시 도전할 수 있다.

```json
{
  "places":["성문"], "start":"성문",
  "actors":[{"id":"진","place":"성문"}],
  "inventory":{"items":[{"id":"문장","unique":true}],"stock":[{"owner":"world","item":"문장"}]},
  "combat":{
    "player":{"hp":30,"mp":5,"attack":5,"defense":2,"speed":8},
    "allies":[{"id":"진","hp":15,"attack":4,"speed":6}],
    "encounters":[{
      "id":"성문 전투","escape":70,
      "enemies":[{"id":"수문장","hp":24,"attack":8,"speed":4,"weak":"빛","tactic":"weakest"}],
      "loot":[{"item":"문장"}]
    }]
  },
  "rules":[
    {"command":"설득","intent":"수문장에게 통행을 부탁한다","challenge":{"kind":"check","chance":40}},
    {"command":"영입","challenge":{"kind":"recruit","actor":"진"}},
    {"command":"도전","challenge":{"kind":"start","encounter":"성문 전투"}},
    {"command":"공격","intent":"무기로 공격한다","challenge":{"kind":"attack"}},
    {"command":"섬광","intent":"빛 마법을 쓴다","challenge":{"kind":"attack","element":"빛","mana":5,"power":3,"status":"stun"}},
    {"command":"방어","challenge":{"kind":"guard"}},
    {"command":"도주","challenge":{"kind":"flee"}},
    {"command":"항복","challenge":{"kind":"surrender"}}
  ],
  "beats":[
    {"id":"허가","kind":"ending","title":"통행 허가","cue":"문이 열린다.","action":"설득","verdict":{"result":"success"}},
    {"id":"승리","kind":"ending","title":"돌파","cue":"문장을 손에 넣는다.","verdict":{"encounter":"성문 전투","result":"victory"}},
    {"id":"패배","kind":"ending","title":"포로","cue":"무기를 빼앗긴다.","verdict":{"result":"defeat"}}
  ]
}
```

### 일반 판정

- combat 없이 check만 등록해도 된다. 설득·잠입·협상·탐색처럼 작가가 정한 명령에 intent를 붙여 자연어 해석을 허용한다. 각 challenge는 고유한 command를 사용한다.
- 성공률은 chance + 성장 능력치 stat 값 − difficulty + 지정한 item을 착용했을 때의 bonus다. 판정 범위는 0~100%다. 방 ID, 명령과 유효 시도 순번으로 판정한다. limit 기본값은 1회, 최대 100회로 분기 전체에 적용된다.
- 실패도 시간표와 소모품 비용을 쓴다. 거래는 consume만 허용한다. 실패 시 moves·changes·성장 효과·행동 기억·일반 장면 이동은 적용하지 않는다. 실패 전용 사건에 action과 verdict.result의 failure를 함께 지정한다. 성공은 success다. 승인 자체가 거절된 행동은 시도에 포함하지 않는다.

### 전투 규칙

- 동료는 공개 배우 중 recruit로 최대 3명 영입한다. dismiss로 내보낼 수 있다. 전투 시작 시 같은 장소에 있는 동료만 참여한다. 조우당 적은 1~6명이며 매 전투는 설정한 HP와 MP로 시작한다. 적과 동료는 skill에 power, mana, element, status를 넣으면 MP가 허용하는 동안 사용한다. tactic은 first, weakest(현재 HP 최저), strongest(공격력 최고) 중 선택한다.
- 전투 시작은 시간표와 비용을 적용한다. 라운드 명령은 시간표에 등록할 필요가 없고 minutes는 0이다. 전투 중 대화는 라운드를 넘기지 않는다. 장비·스킬 조건은 needs 및 requiresGrowth로 제한한다. combat.gear에 `{"item":"검","attack":5,"defense":1,"speed":2}`를 넣으면 착용자에게 적용한다.
- 속도 내림차순으로 행동한다. 동점은 플레이어, 동료, 적의 등록 순이다. 공격은 target을 지정할 수 있다. 공격력과 power 합에 weak 2배 또는 resist 0.5배를 적용하고 방어력을 뺀다. 방어 시 받는 피해를 절반으로 줄인다. 최종 피해는 내림하고 최소 1이다. poison은 다음 3회 행동 직전에 최대 HP의 10%를 올림해 차감한다. stun은 행동 1회를 건너뛴다.
- 플레이어가 쓰러지면 defeat, 모든 적이 쓰러지면 victory다. flee는 escape 확률로 탈출하고 실패하면 적이 행동한다. surrender는 즉시 항복한다. 조건 없이 쓸 수 있는 항복 명령을 하나 둔다. 결과별 사건은 verdict에 victory, defeat, escape, surrender 중 하나와 선택적으로 encounter를 지정한다.
- xp 보상에는 growth가 필요하다. loot 총량은 world 재고 이하여야 한다. 재고가 부족하면 조우를 시작할 수 없다. 같은 분기에서 승리한 조우는 다시 시작하지 않는다. progress.world.challenge에서 동료, 전투, 참가자 상태, 행동 후보, 피해 기록, 판정과 지급 보상을 확인한다.

## 43차 여러 인물의 대화와 연애

아래는 plot 예시다. cast에 진, 윤, 현을 등록한다. 첫 장면에서 진과 비밀 연애를 시작하면 그 자리에 있던 윤이 목격한다. 다음 장면에서 현이 유저를 좋아하게 된 뒤 윤이 소문을 전하면 현이 진을 의식한다.

```json
{
  "starts":["정원"],
  "bible":"표정과 짧은 대사 위주로 진행한다.",
  "world":{
    "places":["학교"],"start":"학교",
    "rules":[
      {"command":"고백","intent":"진에게 사귀자고 고백한다"},
      {"command":"이별","intent":"진과 헤어진다"},
      {"command":"재회","intent":"진에게 다시 만나자고 한다"},
      {"command":"이동"},
      {"command":"호감"},
      {"command":"전달"},
      {"command":"마침"}
    ],
    "beats":[{"id":"막","kind":"ending","title":"종례","cue":"종이 울린다.","action":"마침"}]
  },
  "romance":[
    {"command":"고백","kind":"confess","who":"진","affinity":50,"trust":40,"secret":true},
    {"command":"이별","kind":"breakup","who":"진"},
    {"command":"재회","kind":"reconcile","who":"진","affinity":70,"secret":true},
    {"command":"호감","kind":"crush","who":"현"},
    {"command":"전달","kind":"rumor","who":"진","from":"윤","to":"현"}
  ],
  "scenes":[
    {"id":"정원","chapter":"1","speaker":"진","goal":"종례 전 대화",
     "voices":[{"name":"진","style":"짧은 존댓말"},{"name":"윤","style":"말끝을 흐리는 반말"}],
     "next":[{"to":"교실","requiresAction":"이동","requiresLove":{"who":"진","state":"dating"}}]},
    {"id":"교실","chapter":"2","speaker":"현","goal":"방과 후 계획을 논의한다",
     "voices":[{"name":"현","style":"또박또박 묻는다"},{"name":"윤","style":"말끝을 흐리는 반말"}]}
  ]
}
```

### 대화 작성

- voices는 장면에 실제로 참여하고 서로의 말을 들을 수 있는 명단이다. 기존 세계의 위치만으로 자동 합류하지 않는다. 출입 시 명단이 다른 장면으로 전환한다. 기본 speaker를 포함해 중복 없이 2~4명, style은 각 160자 이내다. 단독 장면에서는 voices를 생략한다.
- 첫 화자는 @이름, 정확한 연애 명령의 대상(전달은 발신자), 이름 호명, 장면 내 턴 순환 순으로 선택한다. 일반 자연어는 기존 행동 판정에서 승인한 명령만 실행한다. 첫 화자의 기분·호감도·신뢰도가 갱신되며 다른 인물은 각자의 마지막 값을 유지한다. 질투는 별도 관계 규칙으로 계산한다.
- 대사 생성은 인원과 관계없이 턴당 한 번이다. 지문과 선택지를 함께 작성할 수 있다. 첫 화자의 대사부터 두 명 이상이 각 줄에 `[대사|진] 안녕하세요.` 형식으로 말한다. 다인 장면의 독백, 명단 밖 화자, 금지 표현, 감지된 비밀·예문 복사는 전체 응답을 폐기하고 예약 크레딧을 해제한다. 단독 장면도 자동 재생성을 하지 않는다. 감정·행동 판정, 토큰 계산, 장기기억 요약은 별도다.
- style, 공통 세계관, 예문과 키워드북은 참여자 모두에게 공개 가능한 내용만 쓴다. 보호할 문구와 별칭은 minds.facts에 등록한다. 의미상 암시나 지문 속 사칭을 전부 검출하지는 못한다.

### 관계 규칙

- romance는 최대 100개다. 각 항목을 서로 다른 일반 world.rules 명령에 연결한다. crush는 짝사랑, reject는 짝사랑 거절, confess는 고백, breakup은 이별, reconcile은 재결합, reveal은 공개, rumor는 소문 전달이다. 상대가 장면에 있어야 하며 소문 전달은 from과 to가 함께 있어야 한다.
- 고백과 재결합은 상대의 호감도에 선물 보정을 합산하고 신뢰도도 확인한다. 기준 생략 시 각각 0이다. 고백 실패는 rejected, 재결합 실패는 ex를 유지한다. next.requiresLove는 single, crush, rejected, dating, ex 중 한 상태와 상대 who를 검사한다.
- secret을 켜도 현장 참여자는 목격한다. 완전히 비밀로 하려면 단독 장면에서 고백한다. 목격자 또는 이미 소문을 들은 사람만 전달할 수 있다. 공개된 연애 또는 자신이 알게 된 비밀 연애에 대해 다른 짝사랑·교제 상대가 질투한다. 이별하면 해당 질투가 해제된다. 다음 장면에 모르는 사람이 있으면 그 비밀 관계를 공동 문맥에 넣지 않는다.
- progress.participants는 현재 다인 장면의 인물별 호감도와 신뢰도다. progress.romance는 유저와 상대의 관계 상태를 반환한다. 관리자 시뮬레이션의 romance에서 목격자와 질투 대상을 확인한다. 기존 방은 생성 당시 판본을 유지한다.

## 44차 서사 품질과 몰입도

아래 예시는 진과 세 턴 이상 대화한 뒤 고백할 수 있는 이야기다. 낡은 편지가 갈등의 원인이며, 대화 중에 해결할 때까지 장면 지침에 남는다.

```json
{
  "starts":["복도"],
  "bible":"말을 아끼고 표정과 주변 소리로 여운을 남긴다.",
  "quality":{
    "maxStep":1,
    "anchors":[{"fact":"학교는 산속에 있다","contradictions":["학교는 도심에 있다"]}],
    "voices":[{"who":"진","guide":"짧은 존댓말. 난처하면 되묻는다.","avoid":["야 너","내가 말이야"]}],
    "threads":[
      {"id":"편지","kind":"clue","cue":"봉투의 번진 잉크","open":{"enter":"복도"},"close":{"action":"해명"},"after":2,"audience":["진"]},
      {"id":"오해","kind":"conflict","cue":"답장이 늦어진 이유","open":{"enter":"복도"},"close":{"action":"해명"},"after":1}
    ]
  },
  "world":{
    "places":["학교"],"start":"학교",
    "rules":[{"command":"해명","intent":"편지의 오해를 푼다"},{"command":"고백","intent":"진에게 교제를 제안한다"},{"command":"귀가"}],
    "beats":[{"id":"끝","kind":"ending","title":"하교","cue":"학교를 떠난다.","action":"귀가"}]
  },
  "romance":[{"command":"고백","kind":"confess","who":"진","minTurns":3,"affinity":20}],
  "scenes":[{"id":"복도","chapter":"1","speaker":"진","goal":"편지에 관한 대화","tension":"build"}]
}
```

### 작가 설정

- quality.maxStep은 첫 화자의 한 턴당 호감도와 신뢰도 변화량을 양방향으로 제한한다. 생략하면 기존 설정을 따른다. 0은 수치를 고정한다. 선물 보정은 별도로 유지된다. 기분 같은 자유 문구에는 숫자 제한을 적용하지 않는다.
- romance에서 confess와 reconcile에 minTurns를 설정할 수 있다. 해당 인물이 첫 화자였던 이전 완료 턴만 센다. 거절된 행동과 판정 실패는 제외하고 일반 대화는 포함한다. 분기를 바꾸면 선택 경로에서 다시 계산한다. 이 설정이 켜진 상대는 서버의 관계 상태가 교제를 확정한다.
- scene.tension은 calm(일상), build(긴장 상승), peak(결정적 순간), release(여파) 중 선택한다. 자유 진행에서는 완급과 미해결 사건의 암시를 생략한다.
- anchors는 현재 작품 전체에 적용되는 공개 불변 설정을 최대 8개 지정한다. fact만 프롬프트에 넣고 contradictions는 서버에서 검사한다. voices는 인물별 성격·화법 guide와 금지 표현 avoid를 지정한다. 참여 중인 인물의 지침만 전달하고 금지 표현은 해당 인물의 태그가 달린 대사·독백에서 검사한다.
- threads는 최대 64개다. open과 close에 장면 진입 enter 또는 행동 action을 지정한다. 분기당 한 번만 열고 닫는다. after는 개시 후 암시를 시작하는 턴 간격으로 기본 3이다. 가장 오래된 미결 항목과 이번 해소 항목을 각각 최대 3개 전달한다. audience는 암시를 알아도 되는 인물 명단이다. 명단 밖 인물이 있으면 암시를 가린다. 비밀의 실제 내용과 별칭은 minds.facts에도 등록한다. 관리자 시뮬레이션의 threads에서 ID와 턴을 확인한다.

### 자동 검사와 압축

- 선택지를 제외하고 공백·문장부호 등을 정규화한 18자 이상 문장이 한 답변 안에서 반복되거나 최근 6턴의 열람 가능한 답변과 일치하면 차단한다. 흔한 행동 묘사가 2턴 이상 겹치면 다음 프롬프트에 반복을 피할 행동 유형만 넣는다.
- 유저 명의 대사·독백과 직접적인 대리 서술 일부를 차단한다. 예를 들어 ‘당신은 결국 고백했다’는 차단하고 그러한 행동을 제안하는 선택지는 허용한다. 문맥을 추론하는 검사까지 하지는 않으므로 의도적 인용이 차단되거나 우회 표현이 통과할 수 있다.
- 검증 실패 시 응답을 저장하거나 다시 생성하지 않는다. 유저 크레딧은 차감하지 않으며 이미 사용한 공급자 비용은 남는다. 실패 유형은 repetition, agency, continuity, voice 또는 기존 검사의 policy다.
- 최근 두 턴을 제외한 지문에서 같은 문장이 3회 이상 연속될 때 프롬프트에 한 번과 횟수로 표시한다. 유저 입력, 대사 태그·인용부호가 있는 줄, 저장 원문은 유지한다. PROMPT_COMPACT=off로 압축을 끌 수 있다.

## 45차 자동 플레이 검수

Node 24에서 플롯 JSON 또는 plot 필드가 있는 작품 JSON을 읽는다. 예제 단가로 저장된 [검수 보고서](playtest-report.json)를 재현하거나 .env.local의 실제 설정으로 검수할 수 있다.

```sh
node --env-file=.env.example scripts/playtest.mjs scripts/playtest-example.json '{"turns":1000}' > playtest-report.json
npm run --silent playtest -- work.json '{"turns":500,"runs":3,"seed":"review","trace":true}' > review.json
```

- 시작점마다 일반 탐색과 고백 대상별 집중 공략을 각각 runs회 실행한다. 기본 3회, 최대 20회다. 경로마다 turns는 기본 100, 최대 1,000이다. 긴 작품은 매 턴 누적 이력을 재생하므로 먼저 1회로 확인한다. trace를 켜면 비공개 명령이 포함될 수 있으므로 실제 작품의 보고서는 공개하지 않는다.
- 일반 탐색은 덜 시도한 명령과 장면 키워드를 우선한다. 공략은 대상 대화와 조건을 만족한 고백을 우선한다. 자연어 해석과 생성 품질은 검사하지 않는다. initialAffinity, initialTrust는 기본 0이고 화자별 호감과 신뢰는 매 턴 step(기본 3, 0~10)만큼 상승하며 작품 maxStep을 적용한다. routes의 성공은 해당 대상 공략 중 한 번이라도 교제한 경로다. median은 성공 경로의 최초 교제 턴 중앙값이다. 실제 사용자 확률로 해석하지 않는다.
- scenes와 beats는 관측 observed, 구조상 불가 unreachable, 그 밖의 미발견 unobserved로 구분한다. 단서 생성, 선행 사건과 배타 그룹, 변경할 수 없는 변수, 앞선 무조건 전이 등을 검사한다. 여러 분기의 가능 조건을 합치므로 모든 모순을 증명하지는 못한다. traps는 분석상 엔딩까지 경로가 없는 장면이다.
- paths에서 ending이 비어 있으면 턴 상한과 stall을 함께 본다. no-candidate는 탐색 후보 소진, repeated-state는 관측 상태 12회 이상 재방문이다. 턴 대기나 확률 사건도 반복처럼 보일 수 있다. blocked는 후보를 건너뛴 횟수로 매출에 포함하지 않는다.
- economicsKRW는 전체 및 공략별로 3개 등급과 5·10·20턴 즉시 요약을 비교한다. PRICING.md의 기본 가정으로 입력 input 12,000, 출력 output 900, 미요약 턴당 history 1,000토큰, 캐시 읽기 0%, Claude는 동적 2,000토큰 제외 쓰기, 환율 fx 기본 1,400원을 적용한다. 판정은 턴마다, 요약은 경로마다 완성된 하위 블록과 3·9블록 단위 상위 요약을 센다. 1C=1원, VAT와 결제 수수료 3%를 제외한 추정 마진이다. 재시도·환불·고정비·작가 정산은 제외한다. MODEL_RATES_USD가 없으면 missingRates를 확인한다. Vertex 미설정 시 스탠다드의 일반 장면은 Haiku다.

## 46차 기획서에서 작품 만들기

Node 24에서 실행한다. [10개 원문 비교](AUTHOR46.md)와 [설계 규격](scripts/author/spec.txt)을 참고한다.

```sh
mkdir -p .author-local
npm run author -- compile scripts/author/samples/e.json .author-local/demo
npm run --silent playtest -- .author-local/demo/work.json '{"turns":1000}' > .author-local/long.json
npm run author -- create .author-local/brief.txt .author-local/story
npm run author -- repair .author-local/story/source.json .author-local/revised
```

- create는 UTF-8 기획서를 Claude에 보내며 .env.local의 ANTHROPIC_API_KEY 및 AUTHOR_MODEL 또는 ANTHROPIC_MODEL을 쓴다. repair는 설계 JSON을 읽고 문제 필드가 있을 때만 교정한다. 교정 시 전체 설계와 오류 경로를 모델에 보내되 응답에서 해당 경로 값만 가져온다. 최대 4회 검증·수정 반복, 최초 생성 포함 최대 6회 API 호출, 호출당 출력 상한 5천 토큰이다. 별도 제작 비용이 발생하며 채팅 크레딧과 무관하다.
- API 없이 npm run --silent author -- prompt .author-local/brief.txt 로 설계 지시문을 받아 별도 모델에 입력하고 결과 JSON을 compile로 변환할 수 있다. compile은 로컬에서만 실행하며 규칙상 값이 정해진 오류만 직접 고친다.
- 새 결과 폴더에는 source.json 원본, blueprint.json 교정본, review.json 변경 경로·재생 명령·45차 검수·호출 기록, work.json 스튜디오 초안을 저장한다. JSON 파싱 실패나 해결되지 않은 검증 오류가 있으면 중단한다. 45차 100턴 상한 탐색 3회와 별도로 모든 엔딩의 행동 경로를 재생한다. 경로 확인에 실패하면 work.json을 쓰지 않는다. DB 저장·공개는 하지 않는다.
- 첫 버전은 무대 1곳, 주요 인물 2~4명의 순환 관계, 개인별 비공개 동기, 아침 훈련·오후 조사나 전투·밤 결정, 성장 능력 1개, 물증 및 반전 1쌍, 선택 전투 1개, 결말 2~4개다. 전투 수치와 시간표는 공통 규칙을 사용한다. 자유 탐색은 쉬운 결말에 편향될 수 있다. 숨겨진 동기는 개별 인물의 기억으로 관리하며 다인 대화에 공개하지 않는다. 문학적 완성도와 설정 간 의미 모순은 편집자가 검토한다.
- node scripts/author/compare.mjs 로 보관된 모델 원문을 다시 검수하고 비교표를 만든다. 편집 평점은 고정된 수동 평가다. 새로운 모델 호출은 없다.

## 50차 문체와 서사 검수

기본 문체 v1.0은 플롯이 연결된 작품에 적용한다. 작품별 시점과 장르를 우선한다. 배역의 심리와 행동은 표현하되 독자가 입력하지 않은 대사·감정·결정은 열어 둔다. 작품 공개 전 설정 예시는 다음과 같다. 기존 plot에 필요한 필드만 합친다.

```json
{
  "quality": {
    "maxStep": 2,
    "minRelationshipTurns": 10,
    "anchors": [
      {
        "fact": "이별 원인은 확정되지 않았으며 가족 간 금전 거래를 창작하지 않는다.",
        "contradictions": ["엄마가 너한테 돈 빌린", "어머니가 네게 돈을 빌"]
      }
    ]
  },
  "samples": [
    {
      "speakers": ["서이건"],
      "situations": ["계약서", "수정본"],
      "text": "이건은 내가 붙인 메모 열두 장 중 열한 장을 떼었다. 마지막 한 장에는 회의가 끝나면 빌린 우산을 돌려달라고 써 뒀다. 저건 왜 검토가 필요한지 모르겠다."
    }
  ]
}
```

- anchors는 모두에게 공개해도 되는 불변 사실만 8개까지 등록한다. 금지 표현은 사실당 8개까지이며 태그·공백·구두점·줄바꿈을 넘어 일치하면 선택지까지 차단한다. 부정문에도 걸릴 수 있어 짧은 단어는 피한다. 비밀은 기존 minds와 공개 조건으로 다룬다. 미등록 설정의 의미적 모순이나 모든 대행을 판별하지 못한다.
- 별도 고백·재결합 명령이 없는 인물은 주 화자로 성공한 이전 10턴 동안 빠른 관계 제안과 연애 상태 도약을 제한한다. minRelationshipTurns 범위는 0~1000이며 0으로 해제한다. 명시적 romance 명령이 있는 인물은 해당 명령의 minTurns·신뢰·호감 조건이 우선하며 공개 가능한 교제 상태가 되기 전에는 생성 모델이 독자적으로 관계를 확정하지 못하게 한다. 장면이나 행동의 강제 전환은 기존 엔진이 판정한다.
- 출력은 태그와 선택지·개행 및 줄 양끝 공백을 제외한 유니코드 문자 수로 센다. 최근 3턴 중 두 번 짧거나 길면 다음 요청에 1,250자 또는 1,050자에 가깝게 쓰도록 한다. 첫 줄·끝 줄 및 말과 글의 교차 패턴이 3회 연속 같거나 10턴 중 7회 이상 대사로 열고 닫으면 변주를 지시한다. 공개 범위 밖의 과거 답변은 제외한다.
- 작품별 첫 플레이 전에 대표 상황 6종(첫 만남·일상·갈등·침묵·화해·사건) 각 2개로 시작하는 것을 권장한다. 150~350자씩, 직접 작성하거나 사용할 권리가 있는 예문을 넣는다. 첫 30~50턴 검수 후 비는 상황부터 보강한다. 장면·화자·기분·관계 필터를 지나 현재 입력, 장면, 최근 문맥을 반영해 선택한다. plot.samples 최대 200개, 개당 1,000자, 65차는 문체·감정·이번 턴 각 최대 1개, 이전 방식은 최대 2개, 모두 합계 1,200자이며 예산에 따라 빠질 수 있다. 사용자 대화 자동 수집은 하지 않는다.
- CHAT_OUTPUT_TOKENS를 명시하면 기존 값이 우선한다. 미설정 시 플롯은 2,048토큰을 예약하고 같은 한도로 생성한다. 상한 증가로 예산 예약액이 늘 수 있다. qualityFailure의 pace, agency, continuity, repetition, voice, truncated 등은 실패로 처리하고 유저 차감 없이 종료한다. 공급자 비용은 발생할 수 있다.
