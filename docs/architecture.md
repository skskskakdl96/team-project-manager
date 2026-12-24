# 팀플랜 시스템 설계 — 첫 버전(V1)

| 항목 | 내용 |
|---|---|
| 상태 | 초안 (2026-12-23) |
| 기술 스택 | Next.js(프론트엔드) · Spring Boot + Spring Data JPA(백엔드) · MySQL(DB) — 2026-12-23 사용자 결정 |
| 기준 문서 | `docs/prd.md`(범위 M1~M14, 저장 데이터 7.4, 완료 기준 8장), `docs/features.md`(F-01~F-25), `docs/policies.md`(권한 2장, 규칙 3~7장), `docs/ui-spec.md`(화면·주소 2장), `docs/design-guide.md`, `prototype/` |
| 문서 역할 | 기술마다 **맡을 일**, 화면 코드와 API 코드의 **경계**, 데이터가 **오가는 과정**, 로컬 연결 방법을 정해요. 권한과 숫자 규칙은 바꾸지 않고 `policies.md`를 그대로 따라요 |

## 읽는 법
- **[결정 필요]** 표시는 아직 정하지 않은 내용이에요. 11장에 선택지와 추천 이유를 모았고, 결정하기 전에는 그 부분을 개발하지 않아요.
- 이 문서의 이름(패키지, 클래스, 주소)은 설계용 제안이에요. 개발하면서 바뀌면 이 문서도 함께 고쳐요.

---

## 1. 설계 원칙

| # | 원칙 | 이유 |
|---|---|---|
| 1 | **권한, 규칙, 계산은 모두 Spring에서** 해요. Next.js는 화면과 화면 상태만 맡아요 | policies 1장 "권한은 모두 서버에서 검사", prd 4.3 원칙 3 |
| 2 | 권한 판단은 **한 곳(PermissionService)**에 모아요 | prd M10 "권한 검사를 한 모듈에 모아서" |
| 3 | 화면은 서버가 내려준 **계산값과 가능한 작업 목록**을 그대로 그려요. 화면에서 규칙을 다시 만들지 않아요 | features F-11 "할 수 있는 작업 계산" |
| 4 | 날짜 계산의 '오늘'은 **서버의 한국 시간(KST)** 하나예요 | policies 6장 |
| 5 | 서비스에 필요하지 않은 서버와 라이브러리는 넣지 않아요 | 1인 개발, 포트폴리오 범위 |

---

## 2. 기술별 역할

| 기술 | 맡는 일 | 맡지 않는 일 |
|---|---|---|
| **Next.js** (App Router, TypeScript) | ui-spec의 화면(A1~E1, Z1)과 주소, 화면 상태(4.3 분석), 입력 1차 검사와 경고 표시(지난 날짜 등), API 호출과 오류 안내, 디자인 토큰(`prototype/styles.css` 1장 변수를 그대로 옮겨 씀) | 권한 판단, 집계 계산, DB 접근, 업무 규칙 |
| **Spring Boot** | REST API(JSON), 로그인과 JWT 발급·검증, 권한 모듈(M10), 입력 최종 검증, KST 기준 계산(D-day, 지연, 임박, 완료율), 트랜잭션(팀 생성, 합류, 내보내기), 비밀번호 재설정 메일 발송 | 화면 그리기 |
| **Spring Data JPA** | Entity ↔ 테이블 매핑, Repository 조회, `@Version` 낙관적 잠금으로 동시 편집 감지(policies 3.6) | 업무 규칙 (Service가 맡음) |
| **MySQL 8** | 4.1 데이터 저장. 마감일은 `DATE`, 시각은 UTC 기준 `DATETIME` | 계산 (서버에서 함) |

**쓰지 않는 것:** Redis, 별도 인증 서버, 메시지 큐, 상태 관리 라이브러리(Redux 등), 데이터 불러오기 라이브러리, UI 컴포넌트 라이브러리, DB 이관 도구(Flyway 등). 메일은 Spring의 메일 기능(`spring-boot-starter-mail`)으로 외부 메일 발송 수단에 연결해요. 발송 수단은 미정이에요(prd 11장).

---

## 3. 저장소와 코드 구분

한 저장소 안에서 화면 코드와 API 코드를 폴더로 나눠요. 두 쪽은 **HTTP와 JSON(6장 API)으로만** 이야기해요.

```
team-project-manager/
├─ docs/              기획·디자인·설계 문서
├─ prototype/         와이어프레임 (참고용, 그대로 둠)
├─ frontend/          Next.js — 화면 코드
└─ backend/           Spring Boot — API 코드 (Gradle)
```

### 3.1 frontend (화면 코드)
| 위치 | 내용 |
|---|---|
| `app/` | 주소별 화면. ui-spec 2장 주소와 같게 둬요 |
| `app/login`, `app/signup` | A1, A2 |
| `app/password/forgot`, `app/password/reset/[token]` | A3, A4 |
| `app/invite/[code]` | B1 |
| `app/teams` | C1 (+ 팀 만들기 창) |
| `app/teams/[teamId]/layout` | D0 공통 헤더 (팀 이름, 마감 띠, 탭) |
| `app/teams/[teamId]/board`, `dashboard`, `cancelled`, `settings` | D1, D2, D3, D4 |
| `app/teams/[teamId]/tasks/[taskId]` | D5 — 보드 위에 패널을 연 상태 (모바일은 전체 화면) |
| `app/account` | E1 |
| `app/not-found` | Z1 |
| `components/` | 공통 요소: 버튼, 배지, 카드, 창, 잠깐 안내, 필터 칩, 담당자 표시 (design-guide 5장) |
| `lib/api/` | API 호출 함수, 공통 오류 처리(401 → A1, 404 → Z1, 403·409 → 안내) |
| `lib/types/` | API 응답·요청 타입 (백엔드 DTO와 같은 모양) |
| `styles/` | 디자인 토큰과 공통 스타일 (`prototype/styles.css`에서 옮김) |

### 3.2 backend (API 코드)
도메인별 패키지 안에 계층별 클래스를 둬요.

| 패키지 | 담당 기능 | 주요 클래스 |
|---|---|---|
| `auth` | M1, M13 가입·로그인·로그아웃·비밀번호 찾기 | `AuthController`, `AuthService`, `SessionService`, `PasswordResetService`, `Session`, `LoginAttempt`, `PasswordResetToken` |
| `user` | M14 이름 수정 | `UserController`, `UserService`, `User`, `UserRepository` |
| `team` | M2, M3, M11, M12 팀·초대·멤버 | `TeamController`, `InviteController`, `MemberController`, `TeamService`, `InviteService`, `MemberService`, `Team`, `TeamMember`, `InviteCode` |
| `task` | M4~M8 업무·보드·취소 | `TaskController`, `TaskService`, `BoardService`, `Task`, `TaskRepository` |
| `dashboard` | M9 대시보드 | `DashboardController`, `DashboardService` |
| `permission` | M10 권한 모듈 | `PermissionService`, `Action`(작업 목록 enum) |
| `common` | 공통 | 오류 응답과 예외 처리(`@RestControllerAdvice`), 현재 사용자 주입, `Clock`(KST) 설정, 날짜 계산 도구(`DeadlineCalculator`) |

---

## 4. 계층별 역할 (Controller · Service · Repository · DTO · Entity)

| 계층 | 하는 일 | 하지 않는 일 | 팀플랜에서의 예 |
|---|---|---|---|
| **Controller** | 주소와 HTTP 메서드 연결, 요청 DTO 받기(`@Valid`로 형식 검사), 현재 로그인 사용자 받기, Service 호출, 응답 DTO와 상태 코드 반환 | 권한 판단, 규칙, DB 접근 | `PATCH /api/teams/{teamId}/tasks/{taskId}/status` → `taskService.changeStatus(...)` |
| **Service** | `@Transactional` 경계, 팀원인지 확인, `PermissionService`로 권한 판단, 업무 규칙 검사, 계산, Entity → 응답 DTO 변환 | HTTP 다루기 | 완료 해제는 팀장만, 완료로 바꾸면 완료 시각 기록 |
| **Repository** | `JpaRepository` 상속, 조회 메서드. 팀 데이터는 **항상 팀 범위로** 조회 | 규칙 | `findByIdAndTeamId(taskId, teamId)` — 다른 팀 업무는 "없음"과 똑같이 처리돼요 |
| **DTO** | 요청·응답 모양 (Java `record`). 응답에 서버 계산값과 `allowedActions`를 담음 | Entity를 그대로 내보내기 | `TaskCardResponse(id, title, assignee, dueDate, size, sizeIsDefault, lateDays, dDay, version)` |
| **Entity** | 테이블 매핑, 상태를 바꾸는 메서드, `@Version` | 다른 Entity의 규칙 판단, 화면용 값 | `task.complete(now)`, `task.cancel(reason, by, now)`, `task.restore()` |

**PermissionService (M10)**
- 입력: 사용자 역할(팀장/팀원), 등록자 여부, 담당자 여부, 업무 상태(미완료/완료/취소됨), 작업 종류.
- 출력: 할 수 있는지(`boolean`). 권한 표(policies 2.1·2.2)의 한 칸이 메서드 한 갈래에 대응해요.
- 같은 판단으로 ① 쓰기 요청을 막고(403), ② 응답의 `allowedActions`를 만들어 화면 버튼을 숨겨요(ui-spec 1.4).

**한 요청을 따라가 보기 — 팀원이 업무를 '완료'로 옮김**

| 단계 | 계층 | 처리 |
|---|---|---|
| 1 | Next.js | D1 카드 메뉴 → 완료 확인 창(UI-4) → `PATCH /api/teams/7/tasks/42/status` `{ "status": "DONE", "version": 3 }` |
| 2 | Controller | 요청 DTO 검사, 현재 사용자 확인 → `taskService.changeStatus(user, 7, 42, request)` |
| 3 | Service | 팀원인지 확인(아니면 404) → `taskRepository.findByIdAndTeamId(42, 7)`(없으면 404) → 버전 비교(다르면 409) → `permissionService.can(user, task, CHANGE_STATUS)`(아니면 403) → `task.complete(now)` |
| 4 | Entity·JPA | 상태 DONE, 완료 시각 저장, 커밋 때 `version` 증가 (그사이 바뀌었으면 잠금 예외 → 409) |
| 5 | Service → Controller | 바뀐 업무를 `TaskCardResponse`로 변환해 200 응답 |
| 6 | Next.js | 카드를 완료 칸의 정렬 위치로 옮김. 409면 "다른 팀원이 먼저 수정했어요" + 보드 다시 불러오기 |

---

## 5. 데이터 모델 (Entity ↔ 테이블)

| Entity / 테이블 | 주요 칼럼 | 근거 |
|---|---|---|
칼럼·자료형·제약조건과 등록·수정·삭제 규칙은 **`docs/erd.md`**가 기준이에요. 여기에는 Entity와 테이블의 대응만 적어요.

| Entity / 테이블 | 주요 칼럼 | 근거 |
|---|---|---|
| `User` / `users` | id, email(정규화, 고유, 운영자 탈퇴 처리 때 비울 수 있음), password_hash, name(1~20), token_version, withdrawn_at, created_at | policies 4장, 8장. `token_version`은 JWT와 함께 비교해서 비밀번호 재설정 때 모든 기기 로그인을 해제해요(11장 A1) |
| `LoginAttempt` / `login_attempts` | email(정규화, PK), fail_count, locked_until | policies 4장 (가입 안 된 이메일도 같은 규칙이라 사용자가 아닌 **이메일 기준**) |
| `PasswordResetToken` / `password_reset_tokens` | id, user_id, token_hash, expires_at(30분), used_at | policies 4장 |
| `PasswordResetRequest` / `password_reset_requests` | id, email, requested_at | 1시간 5회 제한 (메일 발송 실패는 서버 로그로 남겨 운영자가 확인) |
| `Team` / `teams` | id, name(1~30), deadline(DATE), created_at | prd 7.1 M2, 7.4. `created_at`은 마감 눈금자(UI-9)용 |
| `TeamMember` / `team_members` | id, team_id, user_id, role(LEADER/MEMBER), joined_at | policies 5장. 행이 있으면 현재 팀원이에요. 내보내면 행을 지우고, 다시 합류하면 새 행을 만들어요 |
| `InviteCode` / `invite_codes` | id, team_id, code(추측할 수 없는 값, 고유), created_at, revoked_at | policies 5장. 이전 값을 지우지 않아야 "링크가 바뀌었어요"와 "유효하지 않은 초대 링크예요"를 구분할 수 있어요 |
| `Task` / `tasks` | id, team_id, title(1~100), description(≤2,000), assignee_id, due_date(DATE), size(SMALL/MEDIUM/LARGE, 빈 값 = 기본값), status(TODO/DOING/DONE), created_by, created_at, completed_at, size_changed_by, cancelled_at, cancelled_by, cancel_reason(≤200), version | prd 7.4, policies 3장. `cancelled_at`이 있으면 취소된 업무이고, 취소된 동안 status에 직전 상태가 남아요 |

- 삭제(M7)는 행을 **완전히 지워요**(policies 3.4).
- 이름은 `users`에만 있어서 이름을 바꾸면 모든 팀 화면에 바로 반영돼요(F-25).
- '(나간 멤버)'는 저장하지 않고, 담당자(또는 취소한 사람)가 현재 팀원이 아닌지로 계산해요. 업무의 사람 칼럼은 모두 `users`를 참조해요.
- 보드·대시보드 조회에는 반드시 `cancelled_at IS NULL` 조건을 넣어요(erd.md 4.8).
- 팀 인원 10명 상한은 합류할 때 팀 행을 잠그고 현재 인원을 세서 지켜요(동시 합류 대비).

---

## 6. API 목록

모든 주소는 `/api`로 시작해요. 로그인이 필요한 API는 JWT로 사용자를 확인해요(보관 위치는 11장 A6). 업무 쓰기 요청은 본문에 `version`을 담아요.

### 6.1 계정 (M1, M13, M14)
| 기능 | 메서드 · 주소 | 권한 | 응답과 비고 |
|---|---|---|---|
| F-01 가입 | `POST /api/auth/signup` `{email, password, name, inviteCode?}` | 비회원 | JWT 발급. `inviteCode`가 있으면 합류(F-09)까지 처리하고 결과(이동할 팀 또는 초대 오류)를 돌려줘요 |
| F-02 로그인 | `POST /api/auth/login` `{email, password, inviteCode?}` | 비회원 | 같은 방식. 실패는 구분 없이 401, 제한 중이면 429 |
| F-03 로그아웃 | `POST /api/auth/logout` | 로그인 | 이 기기에 보관한 토큰만 삭제 (다른 기기는 유지) |
| 내 정보 | `GET /api/me` | 로그인 | 이름, 이메일. 화면이 로그인 여부를 알 때 써요 |
| F-25 이름 수정 | `PATCH /api/me` `{name}` | 본인 | |
| F-23 재설정 요청 | `POST /api/auth/password/forgot` `{email}` | 누구나 | 가입 여부와 관계없이 같은 200. 1시간 5회 넘으면 429 |
| F-24 링크 확인 | `GET /api/auth/password/reset/{token}` | 링크 가진 사람 | A4를 열 때 만료·사용 여부 확인 |
| F-24 재설정 | `POST /api/auth/password/reset` `{token, newPassword}` | 링크 가진 사람 | `users.token_version`을 올려 모든 기기 로그인 해제, 로그인 실패 횟수 초기화 |

### 6.2 팀, 초대, 멤버 (M2, M3, M11, M12)
| 기능 | 메서드 · 주소 | 권한 | 응답과 비고 |
|---|---|---|---|
| F-05 팀 목록 | `GET /api/teams` | 로그인 | 내 팀만. D-day, 마감 단계, 내 역할, 정렬 끝난 목록 |
| F-04 팀 생성 | `POST /api/teams` `{name, deadline}` | 로그인 | 팀 + 팀장 멤버십 + 초대 값을 한 트랜잭션으로 |
| D0 헤더 | `GET /api/teams/{teamId}` | 팀원 | 팀 이름, 마감일, D-day, 마감 단계(safe/near/over), 눈금자 비율, 내 역할 |
| F-06 팀 정보 수정 | `PATCH /api/teams/{teamId}` `{name, deadline}` | 팀장 | |
| F-07 링크 보기 | `GET /api/teams/{teamId}/invite` | 팀원 | 현재 초대 주소 |
| F-22 재발급 | `POST /api/teams/{teamId}/invite/reissue` | 팀장 | 새 초대 주소 |
| F-08 초대 안내 | `GET /api/invites/{code}` | 누구나 | 유효하면 **팀 이름만**. 아니면 `INVITE_INVALID` / `INVITE_CHANGED` / `TEAM_FULL` |
| F-09 합류 | `POST /api/invites/{code}/join` | 로그인 | 로그인한 사람이 링크를 열었을 때. 이미 팀원이면 그대로 팀 ID 반환 |
| 멤버 목록 | `GET /api/teams/{teamId}/members` | 팀원 (policies 2.1) | 이름, 팀장 표시, `n/10`. 이메일은 내보내지 않음 |
| F-21 내보내기 | `POST /api/teams/{teamId}/members/{userId}/remove` `{reissueInvite}` | 팀장 (자기 자신 불가) | 미완료 업무 담당자 비우기 + 멤버십 해제 + (선택) 재발급을 한 트랜잭션으로 |

### 6.3 업무 (M4~M8)
| 기능 | 메서드 · 주소 | 권한 | 응답과 비고 |
|---|---|---|---|
| F-13 보드 | `GET /api/teams/{teamId}/board` | 팀원 | 취소 안 된 업무를 3칸으로 나누고 정렬해서. 카드마다 지연 N일·D-N·규모 기본값 여부·`allowedActions` |
| F-10 등록 | `POST /api/teams/{teamId}/tasks` `{title, description?, assigneeId?, dueDate?, size?}` | 팀원 | 상태 '할 일', 등록자 저장 |
| F-11 상세 | `GET /api/teams/{teamId}/tasks/{taskId}` | 팀원 | 전체 항목, 등록자, (취소됨이면) 취소 정보, `allowedActions`, 담당자 후보(현재 팀원) |
| F-12 수정 | `PATCH /api/teams/{teamId}/tasks/{taskId}` `{title, description, assigneeId, dueDate, size, status, version}` | 팀원 (완료 업무의 담당자·규모는 팀장, 취소됨 불가) | D5 '저장'은 상태까지 한 번에 저장해요(UI-2). 완료 업무는 담당자·규모가 **실제로 바뀔 때만** 팀장 확인 |
| F-14 상태 변경 | `PATCH /api/teams/{teamId}/tasks/{taskId}/status` `{status, version}` | 팀원 (완료 해제는 팀장) | D1 카드 메뉴용 |
| F-16 삭제 | `DELETE /api/teams/{teamId}/tasks/{taskId}?version=N` | 미완료·취소됨: 등록자·팀장 / 완료: 팀장 | 204 |
| F-17 취소 | `POST /api/teams/{teamId}/tasks/{taskId}/cancel` `{reason?, version}` | 등록자·담당자·팀장, 미완료만 | |
| F-18 취소 목록 | `GET /api/teams/{teamId}/tasks/cancelled` | 팀원 | 최근 취소 순, 행마다 `allowedActions` |
| F-19 되돌리기 | `POST /api/teams/{teamId}/tasks/{taskId}/restore` `{version}` | 등록자·담당자·팀장 | 직전 상태로 복원 |

### 6.4 대시보드 (M9)
| 기능 | 메서드 · 주소 | 권한 | 응답 |
|---|---|---|---|
| F-20 대시보드 | `GET /api/teams/{teamId}/dashboard` | 팀원 | `hasTasks`, 완료율, 상태별 수, D-day와 마감 단계, 멤버별 담당·완료 수(현재 멤버만, UI-6), 담당자 없음 수, 급한 업무 3묶음(정렬 끝난 전체 목록) |

### 6.5 담당자 필터 (M6)
보드 API가 취소 안 된 업무를 모두 내려주므로, **필터는 프론트엔드에서 적용**해요. 칸별 개수도 거른 결과로 다시 세요. 필터를 바꿔도 다시 요청하지 않고, 대시보드에는 영향이 없어요(policies 7.3).

### 6.6 공통 오류 응답
```json
{ "code": "TASK_CONFLICT", "message": "다른 팀원이 먼저 수정했어요", "fieldErrors": [], "latest": { } }
```

| 상태 코드 | 언제 | 화면 처리 (ui-spec) |
|---|---|---|
| 400 | 입력 오류 (`fieldErrors`에 항목별 이유) | 항목 아래 문구 (1.3) |
| 401 | 로그인이 필요함, 로그인 정보 불일치 | A1로 이동 후 원래 화면으로 / "이메일 또는 비밀번호가 맞지 않아요" |
| 403 | 권한 없음 | 잠깐 안내 "이 작업은 OO만 할 수 있어요" + 다시 불러오기 (1.4) |
| 404 | 없는 데이터, 다른 팀, 내보내진 팀, 삭제된 업무 — **모두 같은 응답** | Z1 "찾을 수 없어요" |
| 409 | 동시 편집 충돌 (`latest`에 최신 내용) | "다른 팀원이 먼저 수정했어요" + 최신 내용, D5는 '내가 입력한 값' 유지 (5장, UI-2) |
| 429 | 로그인 10분 제한, 재설정 요청 초과 | A1 / A3 폼 위 안내 |

- 초대 오류(`INVITE_INVALID`, `INVITE_CHANGED`, `TEAM_FULL`)는 B1의 예외 상태로 보여줘요.
- 경고(지난 날짜, 팀 마감일 이후)는 오류가 아니라서 서버는 저장하고, 화면이 입력할 때 보여줘요.

---

## 7. 데이터가 오가는 과정

### 7.1 기본 흐름
```
[브라우저: Next.js 화면]
   │ fetch('/api/...')  + JWT
   ▼
[Next.js 개발 서버 :3000]  ── rewrites로 /api/* 를 그대로 전달 (9장) ──┐
                                                                         ▼
[Spring Boot :8080]  인증 필터(JWT 검증 + token_version 비교 → 현재 사용자)
   → Controller (요청 DTO 검사)
   → Service (@Transactional: 팀원 확인 → 조회 → 버전 비교 → PermissionService → Entity 메서드 → 계산)
   → Repository (JPA)
   → [MySQL :3306]
   ← Entity
   ← 응답 DTO (계산값 + allowedActions)
   ◄─ JSON
[브라우저] 응답을 화면 상태에 넣고 다시 그림
```

### 7.2 초대 링크로 합류 (핵심 흐름 ③)
1. 비회원이 `/invite/{code}`를 열어요 → `GET /api/invites/{code}` → 팀 이름만 받아 B1을 그려요.
2. '가입하고 합류하기' → `/signup?invite={code}` (초대 값은 주소에 담아 유지).
3. 가입 → `POST /api/auth/signup {..., inviteCode}` → 서버가 계정 생성, JWT 발급, 합류를 처리하고 팀 ID를 돌려줘요.
4. 화면은 `/teams/{teamId}/board`로 이동해요(추가 클릭 없음). 합류가 실패하면(링크 바뀜, 인원 가득) B1의 해당 상태로 이동하고, 계정은 만들어진 채 로그인 상태예요.
5. 이미 로그인한 사람이 링크를 열면 1에서 `GET /api/me`로 로그인 상태를 확인하고 바로 `POST /api/invites/{code}/join` → 보드로 가요.

### 7.3 상태 변경과 충돌 (핵심 흐름 ⑤, policies 3.6)
1. 화면은 보드를 불러올 때 받은 카드의 `version`을 갖고 있어요.
2. 그사이 다른 팀원이 같은 업무를 바꾸면 서버의 `version`이 올라가요.
3. 내가 상태를 바꾸면 버전이 달라 409와 최신 내용이 와요 → 안내 후 보드를 다시 불러와요. 덮어쓰지 않아요.

### 7.4 대시보드 (핵심 흐름 ⑥)
1. D2를 열면 `GET /api/teams/{teamId}/dashboard` 한 번으로 모든 영역 데이터를 받아요.
2. 서버가 KST 오늘을 기준으로 완료율·지연·임박을 계산하고, 급한 업무를 정렬해서 내려줘요.
3. 화면은 묶음마다 처음 5개만 보여주고 '더 보기'로 펼쳐요(화면 상태). 항목을 누르면 D5, 멤버 이름을 누르면 그 필터로 D1을 열어요.

---

## 8. 프론트엔드 상태 관리

React 기본 기능(state, context)과 주소만 써요. 서버 데이터는 화면을 열 때와 쓰기가 끝난 뒤에 다시 불러와요(실시간 동기화 없음, policies 3.6).

| 상태 | 두는 곳 |
|---|---|
| 현재 화면, 팀 ID, 업무 ID, D5를 연 출발 화면 | 주소 |
| 초대 값 (가입·로그인 중) | 주소 쿼리 `?invite=` |
| 로그인 뒤 돌아갈 화면 | 주소 쿼리 `?next=` (같은 사이트 주소만 허용) |
| 로그인 사용자 이름 | context (`GET /api/me`) |
| 담당자 필터 선택 (팀마다, 새로고침 유지) | 브라우저 저장소 `localStorage` 추천 [결정 필요: 11장 B1] |
| 모바일 보드의 현재 칸 | 화면 state |
| D5 편집 값, 바뀐 내용 있음, 저장 중, 충돌 때 '내가 입력한 값' | 화면 state |
| 열린 창·메뉴, 취소 사유 입력, 입력 오류·경고 표시 | 화면 state |
| 잠깐 안내, 불러오는 중, 네트워크 오류 | 화면 state (저장 안 함) |
| D2 '더 보기' 펼침, 새 팀 첫 진입 안내 1회 | 화면 state |

---

## 9. 로컬 개발 연결

| 구성 | 주소 | 실행 |
|---|---|---|
| MySQL 8 | `localhost:3306`, DB `teamplan` | 로컬에 설치 [결정 필요: 11장 C2] |
| Spring Boot | `localhost:8080` | `backend/`에서 `./gradlew bootRun` (프로필 `local`) |
| Next.js | `localhost:3000` | `frontend/`에서 `npm run dev` |

**연결 방식 (추천):** 브라우저는 Next.js(`:3000`)에만 요청하고, Next.js 설정의 `rewrites`가 `/api/*`를 `http://localhost:8080/api/*`로 넘겨요.
- 브라우저 입장에서 화면과 API가 **같은 주소**라 CORS 설정이 필요 없어요.
- JWT를 쿠키에 보관한다면(11장 A6) 쿠키가 `localhost:3000`에 붙어서 설정이 단순해요.
- 백엔드 주소는 환경 변수(예: `BACKEND_URL`)로 두고 `next.config`에서 읽어요.

**백엔드 로컬 설정 (`application-local.yml`)에 둘 것**
- DB 주소·계정 (계정 정보는 저장소에 올리지 않음)
- 시간: JVM·JDBC는 UTC로 저장, 계산용 `Clock`은 `Asia/Seoul`
- 메일: 로컬에서는 실제로 보내지 않고 재설정 링크를 **콘솔에 출력** (메일 발송 부분을 인터페이스로 나눠 프로필별로 바꿔 끼움)
- 테이블 생성 방식 [결정 필요: 11장 C1]

**실행 순서:** MySQL → Spring Boot → Next.js → 브라우저에서 `http://localhost:3000`.

---

## 10. 테스트

| 대상 | 방법 | 근거 |
|---|---|---|
| 권한 표 | `PermissionService` 매개변수 테스트: policies 2.1·2.2의 **모든 칸**(역할 × 등록자/담당자 × 업무 상태 × 작업) | prd M10, 8.2 |
| 계산 규칙 | 고정 `Clock`으로 D-day, 지연, 임박(D-0~D-3), 완료율(분모 0 포함), 정렬 검사 | prd 7.3, 8.2 M9 |
| Service | 내보내기 후 업무 담당자, 취소·되돌리기, 재발급 후 이전 링크, 10명 상한, 충돌(409) | features 구현 완료 기준 |
| API | 다른 팀 업무 요청이 404, 권한 없는 요청이 403 | prd 8.2 M10 |
| 테스트 DB | [결정 필요: 11장 C3] | |

---

## 11. 개발 때 결정할 내용

결정하기 전에는 해당 부분을 개발하지 않아요. 하나씩 질문하고, 정해지면 이 문서와 관련 문서에 반영해요.

### A. 인증과 CORS
| # | 정할 것 | 선택지 | 추천과 이유 |
|---|---|---|---|
| A1 | 로그인 상태 유지 방식 | **결정됨 (2026-12-23): JWT.** 세션 테이블 없이 `users.token_version`을 토큰과 함께 비교해서 재설정 후 모든 기기를 해제하고, 사용할 때 만료를 늘린 토큰을 다시 발급해 "마지막 사용부터 14일"을 지켜요. 로그아웃은 그 기기의 토큰 삭제예요 | 한계: 서버에 기록이 없어서 빼앗긴 토큰은 만료나 재설정 전까지 유효해요 (erd.md 4.1) |
| A2 | Spring Security 사용 범위 | ① 쓰기: JWT 인증 필터 + `BCryptPasswordEncoder`, 권한 판단은 PermissionService ② 쓰지 않고 직접 필터 + 암호화 라이브러리만 | **①** — 인증은 검증된 틀에 맡기고, 권한 표는 M10 원칙대로 한 모듈에 모아요 |
| A3 | 프론트–백엔드 연결 | ① Next.js `rewrites` 프록시 ② 브라우저가 `:8080`을 직접 호출 | **①** — CORS가 필요 없고 쿠키가 단순해요. 배포 환경을 정할 때 같은 방식이 되는지 다시 확인해요 |
| A4 | CORS 설정 (A3에서 ②를 고를 때만) | 허용 주소 `http://localhost:3000`(배포 주소 추가), 쿠키 허용(`allowCredentials`), 허용 메서드 GET·POST·PATCH·DELETE | A3 ①이면 정하지 않아도 돼요 |
| A5 | CSRF 대책 | ① 쿠키 `SameSite=Lax` + 쓰기 요청의 `Origin` 검사 ② Spring Security CSRF 토큰 | **①** — 같은 주소 구성(A3 ①)에서 단순하고 충분해요. 배포 구성이 달라지면 ②를 다시 검토해요 |
| A6 | JWT 보관 위치와 속성 | 보관: ① HttpOnly 쿠키 ② 브라우저 저장소 + `Authorization` 헤더. 그 밖에 만료 14일(사용할 때마다 연장)과 재발급 주기(매 요청 / 하루 한 번), 쿠키라면 SameSite·Secure(배포 때만) | **①** — 화면 스크립트가 토큰을 읽을 수 없어 탈취 위험이 낮고, A3 ①·A5 ①과 그대로 맞아요. ②는 CSRF 걱정은 없지만 스크립트 공격에 토큰이 드러나요 |
| A7 | 화면 데이터를 불러오는 곳 | ① 브라우저에서 API 호출 ② Next.js 서버 컴포넌트에서 쿠키를 넘겨 호출 | **①** — 인증 흐름이 한 갈래라 단순해요. 첫 화면 속도가 문제되면 다시 봐요 |

### B. 화면 동작
| # | 정할 것 | 추천과 이유 |
|---|---|---|
| B1 | 담당자 필터 기억 위치 (브라우저 저장소 / 서버) | 브라우저 저장소 — prd 7.4 저장 데이터에 없고, 기기별 화면 선택이라 서버 테이블이 필요 없어요 |
| B2 | 필터 칩에 `나`와 본인 이름을 둘 다 보여줄지 | 본인 이름은 빼고 `나`만 — 같은 결과를 내는 칩이 두 개가 돼요 (ui-spec·prototype 모두 둘 다 있음) |

### C. 개발 환경
| # | 정할 것 | 추천과 이유 |
|---|---|---|
| C1 | 테이블 생성 방식 (JPA 자동 생성 / `schema.sql` 직접 관리) | 초기 개발은 자동 생성(`ddl-auto=update`), 배포 전 `schema.sql`로 고정 — 추가 도구 없이 시작할 수 있어요 |
| C2 | 로컬 MySQL 설치 방식 (직접 설치 / Docker) | 직접 설치 — 추가 도구가 필요 없어요. 이미 Docker를 쓰고 있다면 Docker도 좋아요 |
| C3 | 테스트 DB (로컬 MySQL의 테스트용 DB / 메모리 DB) | 로컬 MySQL 테스트용 DB — 운영과 같은 DB라 날짜·잠금 동작 차이가 없어요 |
| C4 | Java·Node·Spring Boot 버전 | Java 21, Spring Boot 3.x, Node LTS — 현재 지원되는 버전 |

### D. 앞 분석에서 남은 것 (기획 문서 결정 필요)
| # | 정할 것 | 관련 |
|---|---|---|
| D1 | 배포 환경 | prd 11장 (A3·A5와 함께 확인) |
| D2 | 메일 발송 수단 | prd 11장, M13 |
| D3 | ~~내보낸 멤버가 담당자인 취소된 업무의 처리~~ | **결정·반영됨 (2026-12-23):** 내보낼 때 함께 '담당자 없음' (policies 5장, F-21, erd.md E5) |
| D4 | UI-6(멤버별 현황은 현재 멤버만)을 prd M9·policies에 반영 | UI-5·UI-7·팀 생성일은 2026-12-23 반영됨 |
| D5 | 팀 정보 수정(F-06)에도 동시 편집 검사를 둘지 | policies 3.6은 업무만 |

---

## 12. 변경 이력

| 날짜 | 내용 |
|---|---|
| 2026-12-23 | 초안 작성. 기술 스택(Next.js, Spring Boot, Spring Data JPA, MySQL) 기준으로 역할, 코드 구분, 계층 활용, 데이터 모델, API, 데이터 흐름, 로컬 연결, 테스트, 결정 필요 항목 정리 |
| 2026-12-23 | DB 설계(`docs/erd.md`) 결정 반영. 로그인 유지를 JWT로 결정(A1)하고 세션 테이블 삭제, `users.token_version` 추가. 멤버 내보내기는 행 삭제, 업무 취소는 `cancelled_at`으로 표시(status 3가지). A6을 JWT 보관 위치로 바꾸고 D3 해소 |
