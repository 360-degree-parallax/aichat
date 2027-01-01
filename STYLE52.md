# LUCID 문맥 라벨링 52차

## 등록과 검수

STYLE51.md의 관리 API와 JSONB를 그대로 사용한다. 기존 승인본은 style로 처리한다. 자동 재분류나 과거 채팅 수집은 없다. 관리자 GET /api/admin/samples의 taxonomy에 15개 축별 허용값이 있다.

기본 STYLE_LABEL_MODE=local에서는 기존 규칙 분석을 사용한다. haiku로 변경하면 create와 edit 성공 후 ANTHROPIC_RELATION_MODEL과 ANTHROPIC_API_KEY를 사용한다. 편집자가 외부 전송 가능한 자료만 등록해야 한다. 예문 본문과 아래 선택 필드만 전송하며 preview와 approve에는 호출하지 않는다.

```json
{
  "context": {
    "roles": "오랜 경쟁자 두 사람",
    "scene": "경기 직전",
    "before": "상대가 붕대를 감고 돌아왔다.",
    "input": "내 손이 그렇게 걱정돼?",
    "after": "그는 화제를 돌렸다."
  }
}
```

draft.context에 넣는다. before와 after는 각 800자, roles와 scene은 각 200자, input은 500자까지다. 저장 트랜잭션이 끝난 뒤 최대 20초간 한 번 요청한다. 동일 revision의 pending에만 반영하며 경합 시 409를 반환하므로 목록에서 최신 상태를 확인한다. suggestions.ai.state가 review이면 본문 인용과 라벨을 대조한다. 인용 검사는 문자열 존재만 보장한다. insufficient, failed, unconfigured이면 직접 검수하거나 수정 후 재분석한다. 승인 시 labels 예시는 다음과 같다.

```json
{
  "slot":"emotion",
  "purpose":["회피"],
  "relationship":["경쟁"],
  "emotion":["불안"],
  "surface":["태연"],
  "expression":["농담"],
  "direction":["인물→유저"],
  "intensity":["약"],
  "technique":["반어"],
  "avoid":["전투"]
}
```

## 턴별 검색

승인 후보가 있는 플롯에서 기존 관계·행동 판정에 현재 장면 목표와 라벨 요청을 함께 보낸다. 추가 호출은 없지만 토큰은 늘어난다. 규칙 판정이나 장애로 단서가 없으면 기존 단어 근거와 확정 상태로 문체만 검색한다. 관계 라벨은 서버 상태와 대조한다. 감정 연출은 속감정·방향·표현이 맞아야 하며 드러난 태도·관계 역학·강도가 명시적으로 충돌하면 제외한다. avoid는 제외할 상황 목록이다.

기본 배점은 기법 25, 장면 목적 또는 상황 20, 감정과 표현 20, 관계와 역학 15, 범위와 어조 10, 리듬 5, 감각 5다. 같은 목적이면 배경이 달라도 선택할 수 있다. 작품과 장르에는 각각 0.2점과 0.1점을 추가하고 기존 sample 조건의 점수도 합산한다. 가중치는 초기 설계값이며 품질 실측치는 아니다.

기존 판본 예문도 문체 한 자리를 공유한다. 문체 우선으로 각 한 편, 합계 1,200자 이내다. 예산 초과 시 뒤쪽부터 제외한다. usage.styleSlots는 실제 전송 순서이고 styleSamples는 승인 예문의 ID와 버전이다. 분석용 문맥과 검수 근거는 생성 프롬프트에 넣지 않는다.

## 편집 검수 파일

Node 24에서 `node scripts/prepare-style-review.mjs <검수파일.json>`으로 선별본의 본문 일치, 인용, 라벨, 중복을 검사하고 검수 대기용 JSON을 표준 출력으로 만든다. 각 항목은 source.text, draft, labels, quote, reason과 pending 상태를 포함한다. 원고와 결과는 저장소 밖에 보관한다. 편집 제안은 suggestions.editor에서 확인하며 승인 전에는 채팅에 사용하지 않는다.
