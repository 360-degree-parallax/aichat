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
- 실제 Claude를 쓰려면 `.env.example`을 `.env.local`로 복사한다. CHAT_MODE를 claude로 바꾸고 ANTHROPIC_API_KEY와 계정에서 사용할 수 있는 ANTHROPIC_MODEL ID를 지정한 뒤 서버를 재시작한다. 현재 입력과 최대 12개 이전 완료 턴이 Anthropic으로 전송되며 요금이 발생한다. 키는 브라우저에 입력하거나 커밋하지 않는다.
- 브라우저별 익명 계정 하나에 데모 대화방 하나를 사용한다. 브라우저 저장소 삭제 시 기존 기록에 다시 접근할 수 없다. 완료된 턴은 로컬 DB에 남는다. 중단하려면 Ctrl+C 후 `npm run db:stop`을 실행한다.
- 기존 DB에 새 마이그레이션을 적용하려면 `npx supabase migration up --local`을 사용한다. `npm run build`로 타입과 프로덕션 빌드를 확인한다.

### 현재 범위

이 초기 버전은 전용 demo_turns 테이블을 사용한다. 장기기억 추출, 스토리 분기, 작가 도구, 파일 업로드와 결제는 후속 구현 범위다. 최근 턴 조회와 사용자별 24시간 100회 제한을 제공한다. 익명 계정은 다시 만들 수 있으므로 공개 전에는 서비스 전체 비용 한도와 가입 남용 방지가 필요하다.

### 컴퓨터를 끄고도 사용하려면

관리형 Supabase에 마이그레이션과 인증 설정을 적용하고 앱도 별도 호스팅한다. 기존 로컬 데이터는 자동 이전되지 않는다. Cloudflare Workers를 선택할 경우 OpenNext 어댑터, nodejs_compat, 관리형 DB 풀러 연결과 스트리밍을 배포 전에 검증한다. DATABASE_URL 및 Anthropic 설정은 서버 시크릿으로, NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_ANON_KEY는 빌드 시 공개 설정으로 제공한다. 관리형 환경에서는 대화가 클라우드 DB에 저장된다. 실제 배포 설정 및 데이터 이전은 이 로컬 데모에 포함되지 않는다.
