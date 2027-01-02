# 디자이너를 위한 Claude 스킬과 참고 자료 10선

FEVER(피버) 작업에 쓸 도구를 고를 때는 아래 표에서 목적에 맞는 항목을 하나씩 살펴본다. 프로젝트에 적용할 때는 [브랜드와 디자인 기준](AGENTS.md#브랜드와-디자인)을 우선한다.

| 번호 | 작업 | GitHub | 활용 예시 |
| --- | --- | --- | --- |
| 1 | 셀프 리뷰 | [Impeccable](https://github.com/pbakaus/impeccable) | 첫 화면에서 제목보다 보조 정보가 먼저 눈에 띄는지 점검하고 수정 순서를 정한다. |
| 2 | 미감 | [Taste Skill](https://github.com/Leonxlnx/taste-skill) | 같은 원고로 글자 크기와 여백을 달리한 시안을 비교한다. |
| 3 | UX | [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 가입 폼의 터치 영역, 색 대비, 오류 안내를 점검한다. |
| 4 | 랜딩 페이지 | [Hallmark](https://github.com/Nutlope/hallmark) | 작품 소개 페이지에서 첫 문장과 읽기 버튼이 자연스럽게 이어지도록 구성한다. |
| 5 | 마감 다듬기 | [Emil Kowalski의 스킬](https://github.com/emilkowalski/skills) | 버튼을 누른 순간의 반응과 메뉴가 열리고 닫히는 속도를 조정한다. |
| 6 | 공식 예제 | [Anthropic Skills](https://github.com/anthropics/skills) | [frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design)에서 화면 구현을 지시하는 방식과 SKILL.md 구성을 살펴본다. |
| 7 | 브랜드 | [Awesome DESIGN.md](https://github.com/VoltAgent/awesome-design-md) | 여러 브랜드의 색상, 서체, 간격 규칙을 비교하고 우리 서비스의 디자인 원칙을 문서로 남긴다. |
| 8 | 로고 | [Logo Design Skill](https://github.com/kaankiziltug/logo-design-skill) | 새 프로젝트의 심볼 후보를 만들고 작은 크기에서도 형태가 구분되는지 비교한다. |
| 9 | 모션 | [GSAP Skills](https://github.com/greensock/gsap-skills) | 장면 전환에서 이미지와 자막의 등장 순서와 시간을 조절한다. |
| 10 | 스펙 | [Dimensional Drawing](https://github.com/enesozturk/dimensional-drawing) | 완성된 컴포넌트의 크기와 내부 간격을 한 장의 도면으로 정리해 개발자에게 전달한다. |

7번은 원본 링크가 일부만 남아 있어 브랜드별 분석 자료를 골랐다. Claude Design에서 바로 쓸 수 있는 파일을 찾는다면 같은 제작자의 [Awesome Claude Design](https://github.com/VoltAgent/awesome-claude-design)도 참고한다.

## FEVER(피버)에서 써 보기

독자 화면을 검토할 때는 현재 화면과 함께 아래처럼 요청한다.

> 한 장면을 읽고 다음 장면으로 넘기는 과정을 검토해 줘. 그림 하나, 이름 하나, 대사 한 줄, 버튼 하나라는 구성을 유지해 줘. 처음 보는 독자가 어디에서 망설일지 짚고, 가장 중요한 문제 두 가지에 대해 수정안과 확인 방법을 제안해 줘.

시안을 검토할 때는 1번으로 문제를 찾고, 5번으로 버튼과 전환을 다듬는다. 구현이 끝나면 10번으로 치수를 기록한다.
