# 팀플랜 (team-project-manager)

학생 팀 프로젝트용 보드 서비스. "링크 하나로 시작해서 누가 무엇을 하고 있는지 한눈에 보이는 팀 프로젝트 보드". 한 명의 개발자가 AI와 함께 만드는 포트폴리오 프로젝트로, 기능 수보다 완성도·권한 처리·테스트·배포를 우선한다.

현재 단계: 기획·화면·시스템 설계(architecture, erd, api-spec)와 개발 계획(development-plan) 작성 완료. 실제 개발(`frontend/`, `backend/`)은 아직 시작 전이며, development-plan 1장의 착수 전 결정(Q-01~Q-18)이 남아 있다.

## 문서와 역할

| 파일 | 기준이 되는 것 |
|---|---|
| `docs/idea.md` | 서비스 아이디어 |
| `docs/service-proposal.md` | 서비스 목적과 방향 (MVP 기획 확정본 v1) |
| `docs/prd.md` | MVP·개발 범위 (V1 필수 M1~M14 / V1.x S1~S5 / 보류), 완료 기준, 구현 순서 |
| `docs/features.md` | 기능별 요구사항 (F-xx) |
| `docs/policies.md` | 권한 표, 숫자 규칙, 예외 상황 |
| `docs/ui-spec.md` | 화면 구성과 사용자 흐름 (A1~E1, Z1 화면, 결정 UI-1~UI-11) |
| `docs/design-guide.md` | 색·글자·간격·모서리·공통 요소, 화면별 적용, 새 화면 점검표(7장) |
| `docs/screens.md` | 초기 화면 제안 (참고용, 최신 기준은 ui-spec) |
| `docs/architecture.md` | 기술 구조: 스택(Next.js · Spring Boot · Spring Data JPA · MySQL), 역할 분담, 코드 구분, 계층, 데이터 흐름, 로컬 연결, 개발 때 결정할 내용(11장) |
| `docs/erd.md` | 데이터베이스 설계: 테이블·칼럼·제약조건, 등록·수정·삭제 규칙, 트랜잭션 묶음 |
| `docs/api-spec.md` | API 요청·응답·오류·권한·검증, 칼럼–필드 대응, 권한 표 대응 |
| `docs/development-plan.md` | 개발 작업 계획: 착수 전 결정(Q-xx), 디렉터리 구성, 작업(T00~T25)과 순서·의존 관계, 완료 확인 방법 |
| `prototype/index.html`, `prototype/styles.css` | 와이어프레임 (`app.js` 없음) |
| `design-captures/` | 참고 이미지. 레이아웃 아이디어만 참고하고 로고·디자인·아이콘·이미지는 복제하지 않는다 |

영역별 우선 기준: 범위는 prd, 권한·정책은 policies, 화면 동작·문구는 ui-spec, 시각 규칙은 design-guide, 기술 구조는 architecture, 데이터베이스는 erd, 요청·응답과 API 동작은 api-spec, 구현 작업 단위와 순서는 development-plan. 권한·숫자 규칙은 policies가 api-spec·erd보다 우선한다.

## 공통 규칙

- 작업 유형(기획 / 디자인 / 설계·개발)에 맞는 규칙을 적용하고, 시작 전에 관련 문서를 먼저 읽는다.
- 중요한 결정은 사용자가 내린다. 질문은 한 번에 하나씩, 선택지와 추천 이유를 함께 제시한다.
- 문서 간 내용이 충돌하거나 정책이 비어 있으면 임의로 정하지 말고 질문한다.
- 문서는 한국어 해요체, 표 중심으로 쓰고, 고칠 때 각 문서의 변경 이력에 남긴다.

## 기획 업무

- idea → service-proposal로 아이디어와 방향을, prd로 범위를, features로 기능 요구사항을, policies로 정책과 예외를 관리한다.
- 확정된 기능과 정책을 임의로 변경하거나 추가하지 않는다. 보류(Later) 기능은 화면·코드에 넣지 않는다.
- 기획 문서를 고치면 관련 문서(prd · features · policies · ui-spec 등)에 일관되게 반영한다.

## 디자인 업무

- 기획 문서와 policies를 바탕으로, 화면·흐름은 ui-spec, 일관성은 design-guide를 따르고 prototype을 참고한다.
- 디자인 변경은 **ui-spec(필요 시 design-guide) → prototype** 순서로 함께 반영한다.
- 핵심 원칙(design-guide 1장): 강조색은 짙은 초록 `#1E6B52` 하나, 화면마다 주요 버튼 하나, 상태는 색과 함께 반드시 글자로, 사람끼리 비교하는 막대·비율 금지, 빈 값('담당자 없음' 등) 숨기지 않기, 그림자 대신 테두리.
- 글자 대비 4.5:1 이상, 12px 미만 글자 금지(예외는 design-guide 3.2). 새 색·요소는 design-guide에 토큰부터 추가한다.

### 프로토타입 규칙
- 순수 HTML/CSS. 외부 라이브러리·설치·서버 없이 브라우저에서 바로 열리고, 상대 경로만 쓴다.
- 인라인 `style` 금지. 색·크기·간격은 `styles.css` 1장의 CSS 변수(토큰)로만 쓴다.
- 화면 전환은 CSS `:target`. 기본 화면(D1 보드)은 DOM 맨 마지막 `.screen--default`.
- 모바일 전환 기준 720px.
- 확인은 헤드리스 Chrome 스크린샷으로 PC(1400px)와 모바일(헤드리스 최소 폭 때문에 500px)을 본다.

## 아직 정리되지 않은 것 (임의로 처리하지 말고 관련 작업 때 질문)

- prd 10장의 변경 사항이 service-proposal에 반영되지 않았다.
- ui-spec UI-6(멤버별 현황은 현재 멤버만)이 prd M9·policies에 반영되지 않았다.
- design-guide 8장 값(임박색 `#8F5A00`, 완료 글자 `#6B6660`, 비활성 버튼, 입력 오류 벽돌색, 포커스 표시)이 ui-spec 1.7과 `styles.css`에 반영되지 않았다.
- api-spec 10장 R1~R6이 architecture·erd·policies·prd에 반영되지 않았고, architecture 일부(멤버 내보내기 주소, `SessionService` 등)가 api-spec·erd와 다르다. 기술 스택은 architecture에서 정해졌지만 prd 11장에는 아직 미정으로 남아 있다 (development-plan Q-01~Q-03).
- 정책·기술 결정이 필요한 항목은 development-plan 1장(Q-04~Q-18)에 모았다.
- 미정 사항: prd 11장(배포 환경, 메일 발송 수단, 운영자 문의 주소 등), ui-spec 10장(아이콘 세트, 글꼴 확정, 다크 모드, 지원 브라우저, 주소 형식).

## 시스템 설계·개발

- 기술 구조는 `docs/architecture.md`, 데이터베이스 설계는 `docs/erd.md`, 요청·응답과 API 동작은 `docs/api-spec.md`를 기준으로 한다.
- 구현할 기능과 권한은 기획 문서(prd·features)와 서비스 정책(policies)을 따른다. 권한은 서버에서 한 모듈로 검사하고 권한 표 칸마다 자동 테스트를 둔다.
- 구현 작업은 `docs/development-plan.md`에서 선택한 작업(T00~T25)의 범위만 진행한다. 작업의 '먼저 끝낼 것'과 막는 결정(Q-xx)이 끝났는지 먼저 확인하고, '완료 확인'을 통과해야 끝난 것으로 본다.
- 문서가 서로 다르거나 설계를 바꿔야 한다면 구현하기 전에 먼저 사용자에게 확인하고, 문서를 고친 뒤 코드를 바꾼다.
- 화면은 ui-spec·design-guide와 prototype의 토큰을 이어 쓰되, design-guide 8장 값을 반영한 토큰을 쓴다(development-plan Q-14).
- `docs/`, `prototype/`, `design-captures/`는 삭제하거나 옮기지 않는다(내용 수정은 각 업무 규칙을 따른다). 코드는 `frontend/`, `backend/`에만 만든다.
