# LUCID(루시드)
한 회차를 비주얼노벨과 일반 노벨로 이어 읽는 AI 채팅 서비스의 기획 저장소.

- [기능과 플레이 예시](features.md)
- [작가 스튜디오와 프론티아 비교](studio.md) · 00은 현장 확인, 28은 노벨과 드라마 비교 및 적용 기준
- [데이터베이스와 API](database.md)

검색 가능한 studio.html은 내려받아 브라우저에서 연다. 원고 수정 후 Pandoc과 Python 3이 설치된 환경에서 `python3 render.py`로 갱신한다. 실제 계정의 초안 주소와 원고는 저장하지 않는다.

## 로컬 채팅 시작

Node.js 24 LTS와 실행 중인 Docker가 필요하다. 저장소 루트에서 실행한다.

```sh
npm ci
npm run local
```

첫 설치에는 npm 패키지와 Docker 이미지 다운로드가 필요하다. [LUCID(루시드) 열기](http://127.0.0.1:3000)에서 윤슬에게 말을 걸어 본다. 로컬 Supabase를 시작하고 SQL 마이그레이션을 적용한 뒤 접속 정보를 Next.js에 자동으로 넘긴다. Supabase 계정이나 Vercel 가입은 필요 없다. 3000번과 Supabase 기본 포트(54321 등)를 비워 둔다. Docker가 공개 네트워크에 포트를 노출하지 않도록 개발 머신의 방화벽을 확인한다.

- 기본 모드는 입력 일부를 되돌려 주는 모의 스트림이다. 모델 호출과 비용이 없다. 별도 터미널에서 서버 실행 중 `npm test`로 모의 채팅, 인증, 중복 방지, 계정 격리를 검사한다.
- 실제 Claude를 쓰려면 `.env.example`을 `.env.local`로 복사한다. CHAT_MODE를 claude로 바꾸고 ANTHROPIC_API_KEY와 계정에서 사용할 수 있는 ANTHROPIC_MODEL ID를 지정한 뒤 서버를 재시작한다. 방 설정, 대화 및 추출 기억이 Anthropic으로 전송되며 요금이 발생한다. 키는 브라우저에 입력하거나 커밋하지 않는다.
- 브라우저별 익명 계정으로 여러 대화방을 사용할 수 있다. 브라우저 저장소 삭제 시 기존 기록에 다시 접근할 수 없다. 완료된 턴은 로컬 DB에 남는다. 중단하려면 Ctrl+C 후 `npm run db:stop`을 실행한다.
- 기존 DB에 새 마이그레이션을 적용하려면 `npx supabase migration up --local`을 사용한다. `npm run build`로 타입과 프로덕션 빌드를 확인한다.

### 채팅 API

모든 요청은 Supabase Bearer 토큰을 사용한다. 본문은 JSON이며 ID는 UUID다. 기존 화면은 기본 방을 사용한다. 다른 방과 분기 선택은 API로 제공한다.

| 요청 | 동작 |
|---|---|
| GET /api/chats | 내 방 목록 |
| POST /api/chats | `{"title":"비 오는 밤","character":"서점 주인","persona":"단골","pinned":"첫 만남은 봄"}`에서 뒤 두 필드는 선택 사항이다. 생성된 id를 반환한다. |
| GET /api/chat?chatId=… | 방 설정, 선택한 head, 전체 턴의 부모 관계, 현재 경로의 최근 12턴과 기억을 반환한다. chatId 생략 시 기본 방을 열거나 생성한다. |
| POST /api/chat | requestId, text, 선택적 chatId와 expectedHead를 받는다. text 대신 regenerate를 true로 보내면 현재 질문에 대한 새 답변을 만든다. 응답은 텍스트 스트림이며 X-Turn-Id가 새 head가 된다. |
| PATCH /api/chats | chatId와 head 또는 pinned를 전달한다. 이전 턴을 선택하고 새 질문을 보내면 분기된다. head가 null이면 처음으로 돌아간다. |
| DELETE /api/chats | chatId를 보내면 모든 분기와 기억을 지운다. 본문 없는 사용량 로그는 유지한다. |

같은 방의 동시 생성과 오래된 expectedHead는 409, 잘못된 입력은 400, 미인증은 401, 다른 사람의 방은 404, 중복 요청 또는 계정당 최근 24시간 100회 초과는 429다. 중단·실패한 턴은 선택 경로에 넣지 않는다.

기존 demo_turns는 방별 chat_turns로 이전된다. 답변 뒤 다음 턴까지 성공하면 이전 8턴 단위로 기억 추출을 예약한다. Next.js after에서 요청당 최대 한 구간을 처리하고 실패한 구간은 2분 후 같은 경로의 다음 생성에서 최대 3회까지 시도한다. 독립적인 상시 워커는 아직 없다. 모의 모드는 사용자 문장을 잘라 저장하고 Claude 모드는 구조화된 요약과 사실을 생성한다. 모델에는 해당 경로의 최근 요약 3개, 사실 최대 5개, 방 설정, 요약 이후 원문 최대 12턴(6천 자 이내) 및 현재 입력을 보낸다. 요약도 별도 과금된다.

작가 도구, 파일 업로드, 결제, 서비스 전체 지출 차단은 후속 범위다. 익명 가입 남용 방지와 요약 비용 집계를 추가한 뒤 공개한다.

### 컴퓨터를 끄고도 사용하려면

관리형 Supabase에 마이그레이션과 인증 설정을 적용하고 앱도 별도 호스팅한다. 기존 로컬 데이터는 자동 이전되지 않는다. Cloudflare Workers를 선택할 경우 OpenNext 어댑터, nodejs_compat, 관리형 DB 풀러 연결과 스트리밍을 배포 전에 검증한다. DATABASE_URL 및 Anthropic 설정은 서버 시크릿으로, NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_ANON_KEY는 빌드 시 공개 설정으로 제공한다. 관리형 환경에서는 대화가 클라우드 DB에 저장된다. 실제 배포 설정 및 데이터 이전은 이 로컬 데모에 포함되지 않는다.
