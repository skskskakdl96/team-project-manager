# 팀플랜 REST API 명세 — 첫 버전(V1)

| 항목 | 내용 |
|---|---|
| 상태 | 초안 (2026-12-23) |
| 기준 문서 | `docs/prd.md`(M1~M14, 7.3 계산 규칙), `docs/features.md`(F-01~F-25), `docs/policies.md`(권한 2장, 규칙 3~7장), `docs/ui-spec.md`(화면 A1~Z1), `docs/erd.md`(테이블과 칼럼), `docs/architecture.md`(6장 API 초안, 11장 결정 사항), `prototype/` |
| 문서 역할 | 화면(Next.js)과 서버(Spring Boot)가 주고받는 **주소, 요청, 응답, 오류, 권한, 검증**을 정해요. 권한과 숫자 규칙의 기준은 `policies.md`이고, 저장 구조는 `erd.md`예요 |

## 읽는 법
- **필수** ○ = 반드시 보내야(또는 반드시 오는) 항목. 선택 항목은 빼거나 `null`로 보내요.
- 응답의 공통 모양(사람, 업무 카드 등)은 2장에 한 번만 정의하고, API에서는 이름으로 가리켜요.
- 테이블 칼럼과 이름이 다른 필드는 3장 대응표에 모았어요.
- 이 문서에서 새로 정한 것은 10장에 결정 내역으로 모았어요.

---

## 1. 공통 규칙

### 1.1 형식
| 항목 | 규칙 |
|---|---|
| 기본 주소 | 모든 API는 `/api`로 시작해요. 로컬에서는 Next.js(`localhost:3000`)가 `/api/*`를 Spring(`localhost:8080`)으로 넘겨요(architecture.md 9장) |
| 본문 | `Content-Type: application/json; charset=UTF-8` |
| 필드 이름 | camelCase. 테이블 칼럼(snake_case)과의 대응은 3장 |
| ID | 숫자(`number`, 테이블의 `BIGINT`) |
| 날짜 | `"YYYY-MM-DD"` 문자열. 한국 시간 기준 날짜 그대로예요 (마감일 등) |
| 시각 | ISO-8601 문자열, 한국 시간 오프셋 포함 `"2026-12-18T14:03:00+09:00"`. DB에는 UTC로 저장하고 서버가 바꿔서 내려줘요 |
| 빈 값 | `null` (빈 문자열은 쓰지 않아요). 글자 입력은 서버가 앞뒤 공백을 지우고, 공백만 있으면 빈 값으로 봐요(policies 7.1) |
| 목록 | 객체로 감싸요. 예: `{ "teams": [ ... ] }`. 페이지 나누기는 하지 않아요(업무 수 상한 없음, 한 화면에 모두 보여줌 — features F-13) |
| 열거값 | 대문자 문자열. 상태 `TODO`/`DOING`/`DONE`, 규모 `SMALL`/`MEDIUM`/`LARGE`, 역할 `LEADER`/`MEMBER` |

### 1.2 인증 (JWT + HttpOnly 쿠키)
| 항목 | 규칙 |
|---|---|
| 발급 | 가입·로그인 성공 응답의 `Set-Cookie`로 JWT를 내려줘요. 화면 코드는 토큰을 읽거나 저장하지 않아요 |
| 쿠키 속성 | `HttpOnly; SameSite=Lax; Path=/; Max-Age=1209600`(14일), 배포 환경에서는 `Secure`. 쿠키 이름은 개발 때 정해요 |
| 보내기 | 브라우저가 같은 주소의 요청에 쿠키를 자동으로 붙여요. `fetch`는 기본값(`credentials: 'same-origin'`)이면 돼요 |
| 확인 | 서버가 서명·만료와 토큰 안의 `tokenVersion`이 `users.token_version`과 같은지 확인해요. 다르면 다른 기기에서 비밀번호를 재설정한 것이라 401이에요 |
| 14일 연장 | 로그인이 필요한 API에 성공하면 만료를 늘린 토큰을 `Set-Cookie`로 다시 내려줄 수 있어요("마지막으로 사용한 때부터 14일", policies 4장). 다시 내려주는 주기는 개발 때 정해요(architecture.md 11장 A6) |
| 로그아웃 | 서버가 `Max-Age=0` 쿠키를 내려 이 기기의 토큰만 지워요. 다른 기기는 유지돼요 |
| 접근 표시 | 각 API의 **인증** 칸: `없음` = 로그인 없이 호출 가능, `필요` = 쿠키가 없거나 무효면 401 |

### 1.3 CSRF 방지
- 쿠키는 `SameSite=Lax`예요.
- `POST`·`PATCH`·`DELETE` 요청은 `Origin` 헤더가 허용 주소(로컬 `http://localhost:3000`, 배포 주소)와 같아야 해요. 다르거나 없으면 403 `ORIGIN_NOT_ALLOWED`. 화면이 따로 붙일 헤더는 없어요.

### 1.4 권한
- 모든 권한은 서버의 `PermissionService`가 `policies.md` 2장 표대로 판단해요. 화면에서 버튼을 숨기는 것은 편의예요(policies 1장).
- **팀원이 아닌 팀, 없는 데이터, 다른 팀의 데이터, 삭제된 업무, 내보내진 팀**은 모두 같은 404 `NOT_FOUND`예요. 데이터가 있는지 드러내지 않기 위해서예요(policies 7.4).
- 팀원이지만 그 작업을 할 수 없으면 403 `FORBIDDEN`이고, `message`에 "이 작업은 OO만 할 수 있어요"를 담아요(OO: `팀장` / `등록자, 담당자, 팀장` / `등록자, 팀장`).
- 응답의 `allowedActions`(2.5)는 같은 판단으로 만들어서 화면 버튼 노출에 써요(ui-spec 1.4).

### 1.5 동시 편집
- 업무를 바꾸는 요청(수정, 상태 변경, 취소, 되돌리기, 삭제)은 화면이 마지막으로 받은 `version`을 함께 보내요.
- 서버의 `version`과 다르면 저장하지 않고 409 `TASK_CONFLICT` + `latest`(최신 업무, 2.4 TaskDetail)를 돌려줘요(policies 3.6).
- 성공하면 `version`이 1 올라간 업무를 돌려줘요.
- 팀 정보 수정은 검사하지 않아요(10장 R3).

### 1.6 오류 응답
```json
{
  "code": "VALIDATION_FAILED",
  "message": "입력한 내용을 확인해 주세요",
  "fieldErrors": [
    { "field": "title", "code": "REQUIRED", "message": "제목을 입력해 주세요" }
  ],
  "latest": null
}
```

| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `code` | string | ○ | 오류 코드 (1.7) |
| `message` | string | ○ | 화면에 그대로 보여줄 수 있는 안내 문구 (policies·ui-spec 문구) |
| `fieldErrors` | array | ○ | 항목별 오류. 없으면 `[]` |
| `fieldErrors[].field` | string | ○ | 요청 필드 이름 |
| `fieldErrors[].code` | string | ○ | `REQUIRED`, `TOO_LONG`, `INVALID_FORMAT`, `EMAIL_TAKEN`, `PASSWORD_RULE`, `NOT_TEAM_MEMBER` |
| `fieldErrors[].message` | string | ○ | 항목 아래 보여줄 문구 (ui-spec 6.2) |
| `latest` | object \| null | ○ | 409 `TASK_CONFLICT`일 때 최신 업무(TaskDetail), 그 밖에는 `null` |

### 1.7 상태 코드와 오류 코드
| HTTP | code | 언제 | 화면 처리 (ui-spec) |
|---|---|---|---|
| 200 / 201 / 204 | — | 성공 (조회·수정 / 생성 / 본문 없음) | |
| 400 | `VALIDATION_FAILED` | 입력 규칙 위반. `fieldErrors`에 항목별 이유 | 항목 아래 문구 (1.3, 6.2) |
| 400 | `CANNOT_REMOVE_SELF` | 팀장이 자기 자신을 내보내려 함 | 잠깐 안내 |
| 401 | `AUTH_REQUIRED` | 로그인 쿠키가 없거나 무효·만료 | A1로 이동, 로그인 뒤 원래 화면 (1.5) |
| 401 | `LOGIN_FAILED` | 이메일 또는 비밀번호가 틀림 (구분하지 않음) | A1 폼 위 "이메일 또는 비밀번호가 맞지 않아요" |
| 403 | `FORBIDDEN` | 권한 없음 | 잠깐 안내 "이 작업은 OO만 할 수 있어요" + 새로 불러오기 |
| 403 | `ORIGIN_NOT_ALLOWED` | CSRF 검사 실패 (1.3) | 네트워크 오류와 같게 |
| 404 | `NOT_FOUND` | 없음·남의 팀·내보내짐·삭제된 업무 | Z1, 또는 잠깐 안내 후 새로 불러오기 (6.6) |
| 404 | `INVITE_INVALID` | 없는 초대 값 | B1 "유효하지 않은 초대 링크예요" |
| 404 | `MEMBER_NOT_FOUND` | 내보내려는 사람이 이미 팀원이 아님 | D4 멤버 목록 새로 불러오기 |
| 409 | `TASK_CONFLICT` | 동시 편집 충돌 (`latest` 포함) | "다른 팀원이 먼저 수정했어요" + 최신 내용 |
| 409 | `TASK_CANCELLED` | 취소된 업무를 수정·상태 변경하려 함 | "취소된 업무예요. 고치려면 먼저 되돌려 주세요" |
| 409 | `TASK_NOT_CANCELLABLE` | 완료되었거나 이미 취소된 업무를 취소하려 함 | 새로 불러오기 |
| 409 | `TASK_NOT_CANCELLED` | 취소되지 않은 업무를 되돌리려 함 | 새로 불러오기 |
| 409 | `TEAM_FULL` | 팀 인원 10명 | B1 "팀 인원이 가득 찼어요" |
| 410 | `INVITE_CHANGED` | 재발급 전 초대 값 | B1 "링크가 바뀌었어요. 팀에 새 링크를 요청해 주세요" |
| 410 | `RESET_TOKEN_EXPIRED` | 재설정 링크가 없음·만료·사용됨·새 요청으로 무효 | A4 "링크가 만료됐어요. 다시 요청해 주세요" |
| 429 | `LOGIN_LOCKED` | 5회 연속 실패 후 10분 이내 | A1 폼 위 "로그인을 여러 번 실패했어요. 10분 뒤에 다시 시도해 주세요" |
| 429 | `RESET_REQUEST_LIMIT` | 같은 이메일로 1시간에 5회 초과 | A3 폼 위 "잠시 뒤에 다시 시도해 주세요" |
| 500 | `INTERNAL_ERROR` | 서버 오류 | "연결이 원활하지 않아요. 잠시 뒤에 다시 시도해 주세요" (6.6) |

**확인 순서:** 인증(401) → CSRF(403) → 입력 형식(400) → 팀원·존재 여부(404) → 동시 편집(409 `TASK_CONFLICT`) → 업무 상태(409) → 권한(403) → 처리.
권한보다 버전을 먼저 보는 이유: 화면이 오래돼서 거부되는 경우 최신 내용을 보여주는 편이 안내가 정확해요.

### 1.8 입력 검증 규칙 (policies 4장, 7.1)
| 항목 | 규칙 | 오류 문구 (ui-spec 6.2) |
|---|---|---|
| 이메일 | 필수, 이메일 형식, 255자까지. 소문자로 바꾸고 앞뒤 공백 제거 | "이메일을 입력해 주세요" / "이메일 형식이 맞지 않아요" / "이미 가입된 이메일이에요" |
| 비밀번호 | 필수, 8~64자, 영문과 숫자 각 1자 이상 (앞뒤 공백을 지우지 않아요) | "비밀번호는 8~64자이고 영문과 숫자를 모두 넣어야 해요" |
| 이름 | 필수, 1~20자 | "이름을 입력해 주세요" / "이름은 20자까지 쓸 수 있어요" |
| 팀 이름 | 필수, 1~30자 | "팀 이름을 입력해 주세요" / "팀 이름은 30자까지 쓸 수 있어요" |
| 최종 마감일 | 필수, 날짜 형식. 지난 날짜도 저장 | "최종 마감일을 골라 주세요" |
| 업무 제목 | 필수, 1~100자 | "제목을 입력해 주세요" / "제목은 100자까지 쓸 수 있어요" |
| 업무 설명 | 선택, 2,000자까지 | "설명은 2,000자까지 쓸 수 있어요" |
| 담당자 | 선택, 그 팀의 현재 팀원 | "지금 팀원이 아니에요. 다시 골라 주세요" |
| 업무 마감일 | 선택, 날짜 형식. 지난 날짜·팀 마감일 이후도 저장 | — |
| 규모 | 선택, `SMALL`/`MEDIUM`/`LARGE` | — |
| 취소 사유 | 선택, 200자까지 | "사유는 200자까지 쓸 수 있어요" |

- **경고는 서버가 막지 않아요.** "이미 지난 날짜예요", "팀 마감일 이후예요"는 화면이 입력할 때 오늘 날짜와 팀 마감일(2.3 TeamHeader)로 계산해서 보여줘요(ui-spec 1.3).

---

## 2. 공통 응답 객체

### 2.1 `Person` — 화면에 보여줄 사람
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `id` | number | ○ | `users.id` |
| `name` | string | ○ | `users.name` (탈퇴 처리된 사람은 '탈퇴한 사용자') |
| `isCurrentMember` | boolean | ○ | 그 팀의 현재 팀원인지 (`team_members`에 행이 있는지). `false`면 화면에 `이름 (나간 멤버)` |

### 2.2 `DueBadge` — 업무 마감 배지 (미완료 업무만)
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `type` | string | ○ | `LATE`(지연) 또는 `SOON`(임박) |
| `days` | number | ○ | `LATE`: 지난 날수(1 이상, `지연 N일`). `SOON`: 남은 날수 0~3 (0이면 `D-day`, 그 밖에는 `D-N`) |

- 완료·취소된 업무, 마감일이 없는 업무, 4일 이상 남은 업무는 `null`이에요(policies 6장).

### 2.3 `TeamHeader` — 팀 공간 공통 정보 (D0)
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `id` | number | ○ | `teams.id` |
| `name` | string | ○ | `teams.name` |
| `deadline` | string(date) | ○ | `teams.deadline` |
| `createdDate` | string(date) | ○ | `teams.created_at`의 한국 날짜 (마감 눈금자 왼쪽 끝) |
| `daysLeft` | number | ○ | 오늘(KST)부터 최종 마감일까지 남은 날수. 당일 0, 지나면 음수 → 화면 `D-N` / `D-day` / `D+N` |
| `deadlineStage` | string | ○ | `SAFE`(8일 이상) / `NEAR`(1~7일) / `OVER`(당일·지남) — ui-spec UI-11 색 단계 |
| `timelineProgress` | number | ○ | 0~1. (오늘 − 생성일) ÷ (마감일 − 생성일). 마감일이 지났거나 생성일 이전이면 1 |
| `myRole` | string | ○ | 내 역할 `LEADER` / `MEMBER` (`team_members.role`) |
| `memberCount` | number | ○ | 현재 팀원 수 |
| `memberLimit` | number | ○ | 항상 10 |

### 2.4 `TaskCard` / `TaskDetail` — 업무
**TaskCard** (보드 D1, 급한 업무 D2)
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `id` | number | ○ | `tasks.id` |
| `title` | string | ○ | `tasks.title` |
| `status` | string | ○ | `TODO` / `DOING` / `DONE` |
| `assignee` | Person \| null | ○ | `null`이면 '담당자 없음' |
| `dueDate` | string(date) \| null | ○ | `null`이면 '마감일 없음' |
| `dueBadge` | DueBadge \| null | ○ | 2.2 |
| `size` | string \| null | ○ | `null`이면 입력하지 않음 |
| `sizeIsDefault` | boolean | ○ | `size`가 `null`이면 `true` → 화면 `◌◌◌ 중(기본값)` |
| `createdAt` | string(datetime) | ○ | 등록 시각 (같은 마감일일 때 정렬 기준) |
| `version` | number | ○ | 동시 편집용 |
| `allowedActions` | string[] | ○ | 2.5 |

**TaskDetail** (업무 상세 D5) = TaskCard의 모든 필드 +
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `description` | string \| null | ○ | `tasks.description` |
| `createdBy` | Person | ○ | 등록자 |
| `completedAt` | string(datetime) \| null | ○ | 완료 시각 (완료 업무만) |
| `cancellation` | Cancellation \| null | ○ | `null`이 아니면 취소된 업무 |

**Cancellation**
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `cancelledAt` | string(datetime) | ○ | `tasks.cancelled_at` |
| `cancelledBy` | Person | ○ | 취소한 사람 |
| `reason` | string \| null | ○ | `null`이면 화면 '사유 없음' |
| `previousStatus` | string | ○ | 취소 전 상태 `TODO`/`DOING` (= 취소된 동안의 `tasks.status`) |

- 취소된 업무의 `status`에는 취소 전 상태가 그대로 있어요. 화면은 `cancellation`이 `null`인지로 취소 여부를 판단해요.

### 2.5 `allowedActions` — 이 사용자가 지금 할 수 있는 작업
| 값 | 뜻 | 조건 (policies 2.2) |
|---|---|---|
| `UPDATE_CONTENT` | 제목·설명·마감일 수정 | 취소 안 됨 + 팀원 |
| `UPDATE_ASSIGNEE_SIZE` | 담당자·규모 수정 | 미완료: 팀원 / 완료: 팀장 / 취소됨: 없음 |
| `MOVE_TO_TODO` | 할 일로 | 진행 중: 팀원 / 완료: 팀장 (완료 해제) |
| `MOVE_TO_DOING` | 진행 중으로 | 할 일: 팀원 / 완료: 팀장 (완료 해제) |
| `MOVE_TO_DONE` | 완료로 | 할 일·진행 중: 팀원 |
| `CANCEL` | 취소 | 미완료 + (등록자·담당자·팀장) |
| `RESTORE` | 취소 되돌리기 | 취소됨 + (등록자·담당자·팀장) |
| `DELETE` | 삭제 | 미완료·취소됨: 등록자·팀장 / 완료: 팀장 |

- 현재 상태로 옮기는 값은 넣지 않아요. 예: 할 일 카드에는 `MOVE_TO_TODO`가 없어요.
- 화면은 `MOVE_TO_DONE`을 누른 사람이 팀장이 아니면 완료 확인 창(UI-4)을 먼저 보여줘요(`TeamHeader.myRole`).

---

## 3. 테이블 칼럼 ↔ API 필드 대응

| 테이블.칼럼 (`erd.md`) | API 필드 | 차이 설명 |
|---|---|---|
| `users.id` | `user.id`, `Person.id`, `userId`, `assigneeId` | 쓰는 자리에 따라 이름이 달라요 |
| `users.email` | `email` | 저장할 때 소문자·공백 제거. 팀 화면에는 내보내지 않아요(UI-5) |
| `users.password_hash` | 요청 `password`, `newPassword` | 원문을 받아 해시로 저장. 응답에는 없어요 |
| `users.name` | `name`, `Person.name` | |
| `users.token_version` | (나오지 않음) | JWT 안에만 담겨요 |
| `users.withdrawn_at` | (나오지 않음) | 탈퇴 처리된 사람은 `name`이 '탈퇴한 사용자' |
| `teams.id` | `teamId`(주소), `TeamHeader.id` | |
| `teams.name` | `name` | |
| `teams.deadline` | `deadline` | |
| `teams.created_at` | `createdDate` | 시각을 한국 날짜로 바꿔서 |
| (계산) | `daysLeft`, `deadlineStage`, `timelineProgress`, `isPast` | 저장하지 않음 |
| `team_members.role` | `myRole`, `role` | |
| `team_members` 행 수 | `memberCount` | |
| `team_members` 행 있음 | `Person.isCurrentMember` | |
| `team_members.joined_at` | (나오지 않음) | V1 화면에서 쓰지 않아요 |
| `invite_codes.code` (`revoked_at IS NULL`) | `inviteCode` | 화면이 `{현재 주소}/invite/{inviteCode}`로 링크를 만들어요 |
| `invite_codes.revoked_at` | 오류 `INVITE_CHANGED` | |
| `tasks.id` | `taskId`(주소), `id` | |
| `tasks.assignee_id` | 요청 `assigneeId`, 응답 `assignee`(Person) | 응답은 이름까지 담은 객체 |
| `tasks.due_date` | `dueDate` | |
| `tasks.size` | `size` + `sizeIsDefault` | NULL이면 `size: null`, `sizeIsDefault: true` |
| `tasks.size_changed_by` | (V1에서 나오지 않음) | 저장만, 표시는 V1.x S2 |
| `tasks.status` | `status`, 취소 중이면 `cancellation.previousStatus`에도 | |
| `tasks.completed_at` | `completedAt` | |
| `tasks.cancelled_at` | `cancellation.cancelledAt` | NULL이면 `cancellation: null` |
| `tasks.cancelled_by` | `cancellation.cancelledBy`(Person) | |
| `tasks.cancel_reason` | 요청 `reason`, 응답 `cancellation.reason` | |
| `tasks.created_by` | `createdBy`(Person) | |
| `tasks.created_at` | `createdAt` | |
| `tasks.version` | `version` | |
| (계산) | `dueBadge`, `allowedActions` | 저장하지 않음 |
| `login_attempts.*`, `password_reset_requests.*` | (나오지 않음) | 서버 안에서만 써요 |
| `password_reset_tokens.token_hash` | 주소 `{token}`, 요청 `token` | 원문은 메일 링크에만, DB에는 해시 |

---

## 4. API 목록

| # | 기능 | 화면 | Method | URL | 인증 | 권한 |
|---|---|---|---|---|---|---|
| A-1 | 가입 (F-01) | A2 | POST | `/api/auth/signup` | 없음 | 비회원 |
| A-2 | 로그인 (F-02) | A1 | POST | `/api/auth/login` | 없음 | 비회원 |
| A-3 | 로그아웃 (F-03) | 계정 메뉴, E1 | POST | `/api/auth/logout` | 없음 | 누구나 |
| A-4 | 내 정보 | 모든 로그인 화면, E1 | GET | `/api/me` | 필요 | 본인 |
| A-5 | 이름 수정 (F-25) | E1 | PATCH | `/api/me` | 필요 | 본인 |
| A-6 | 재설정 요청 (F-23) | A3 | POST | `/api/auth/password/forgot` | 없음 | 누구나 |
| A-7 | 재설정 링크 확인 (F-24) | A4 | GET | `/api/auth/password/reset/{token}` | 없음 | 링크 가진 사람 |
| A-8 | 비밀번호 재설정 (F-24) | A4 | POST | `/api/auth/password/reset` | 없음 | 링크 가진 사람 |
| T-1 | 팀 목록 (F-05) | C1 | GET | `/api/teams` | 필요 | 로그인 |
| T-2 | 팀 생성 (F-04) | 팀 만들기 창 | POST | `/api/teams` | 필요 | 로그인 |
| T-3 | 팀 헤더 정보 | D0 (D1~D5) | GET | `/api/teams/{teamId}` | 필요 | 팀원 |
| T-4 | 팀 정보 수정 (F-06) | D4 | PATCH | `/api/teams/{teamId}` | 필요 | 팀장 |
| T-5 | 초대 링크 보기 (F-07) | D0, D4 | GET | `/api/teams/{teamId}/invite` | 필요 | 팀원 |
| T-6 | 초대 링크 재발급 (F-22) | D4 링크 재발급 창 | POST | `/api/teams/{teamId}/invite/reissue` | 필요 | 팀장 |
| T-7 | 초대 안내 (F-08) | B1, A1·A2 초대 띠 | GET | `/api/invites/{inviteCode}` | 없음 | 누구나 |
| T-8 | 초대 수락 (F-09) | B1 (로그인 상태) | POST | `/api/invites/{inviteCode}/join` | 필요 | 로그인 |
| T-9 | 멤버 목록 | D1 필터, D4, D5 담당자 선택 | GET | `/api/teams/{teamId}/members` | 필요 | 팀원 |
| T-10 | 멤버 내보내기 (F-21) | D4 멤버 내보내기 창 | DELETE | `/api/teams/{teamId}/members/{userId}` | 필요 | 팀장 |
| K-1 | 보드 (F-13) | D1 | GET | `/api/teams/{teamId}/board` | 필요 | 팀원 |
| K-2 | 업무 등록 (F-10) | D1 빠른 등록, D2 빈 상태 | POST | `/api/teams/{teamId}/tasks` | 필요 | 팀원 |
| K-3 | 업무 상세 (F-11) | D5 | GET | `/api/teams/{teamId}/tasks/{taskId}` | 필요 | 팀원 |
| K-4 | 업무 수정 (F-12, F-14) | D5 저장 | PATCH | `/api/teams/{teamId}/tasks/{taskId}` | 필요 | 팀원 (2.2 표) |
| K-5 | 상태 변경 (F-14) | D1 카드 상태 메뉴 | PATCH | `/api/teams/{teamId}/tasks/{taskId}/status` | 필요 | 팀원 (완료 해제는 팀장) |
| K-6 | 업무 삭제 (F-16) | D5, D3 → 업무 삭제 창 | DELETE | `/api/teams/{teamId}/tasks/{taskId}` | 필요 | 등록자·팀장 (완료: 팀장) |
| K-7 | 업무 취소 (F-17) | D5 → 업무 취소 창 | POST | `/api/teams/{teamId}/tasks/{taskId}/cancel` | 필요 | 등록자·담당자·팀장 |
| K-8 | 취소된 업무 목록 (F-18) | D3 | GET | `/api/teams/{teamId}/tasks/cancelled` | 필요 | 팀원 |
| K-9 | 취소 되돌리기 (F-19) | D3, D5(취소된 업무 보기) | POST | `/api/teams/{teamId}/tasks/{taskId}/restore` | 필요 | 등록자·담당자·팀장 |
| D-1 | 대시보드 (F-20) | D2 | GET | `/api/teams/{teamId}/dashboard` | 필요 | 팀원 |

- 담당자별 필터(F-15)는 API가 없어요. K-1이 취소 안 된 업무를 모두 내려주고 화면이 걸러요(architecture.md 6.5).
- `K-8`의 `/tasks/cancelled`는 `/tasks/{taskId}`보다 먼저 연결해서 `cancelled`를 업무 ID로 읽지 않게 해요.

---

## 5. 계정 API

### A-1 가입 — `POST /api/auth/signup`
**사용처:** A2 가입 (F-01). 초대 링크로 왔으면(`/signup?invite=…`) 초대 값을 함께 보내 합류까지 처리해요(F-09).

**Request Body**
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `email` | string | ○ | 1.8 이메일. 정규화 뒤 중복이면 `EMAIL_TAKEN` |
| `password` | string | ○ | 1.8 비밀번호 |
| `name` | string | ○ | 1.8 이름 |
| `inviteCode` | string | | 초대 링크로 왔을 때 |

**Response 201** + `Set-Cookie`(JWT)
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `user.id` | number | ○ | |
| `user.email` | string | ○ | 정규화된 이메일 |
| `user.name` | string | ○ | |
| `join` | object \| null | ○ | `inviteCode`를 보냈을 때만 |
| `join.result` | string | ○ | `JOINED` / `ALREADY_MEMBER` / `FAILED` |
| `join.teamId` | number \| null | ○ | `JOINED`·`ALREADY_MEMBER`일 때 이동할 팀 |
| `join.errorCode` | string \| null | ○ | `FAILED`일 때 `INVITE_INVALID` / `INVITE_CHANGED` / `TEAM_FULL` |

```json
{
  "user": { "id": 12, "email": "jiwoo@example.com", "name": "김지우" },
  "join": { "result": "JOINED", "teamId": 1, "errorCode": null }
}
```

- 가입과 합류는 **다른 트랜잭션**이에요. 합류가 실패해도 계정은 만들어지고 로그인 상태가 돼요. 화면은 `FAILED`면 B1의 해당 예외 상태로 이동해요(ui-spec A2).
- 이동: `join`이 없으면 C1, `JOINED`·`ALREADY_MEMBER`면 그 팀 D1.

**실패**
```json
{ "code": "VALIDATION_FAILED", "message": "입력한 내용을 확인해 주세요",
  "fieldErrors": [ { "field": "email", "code": "EMAIL_TAKEN", "message": "이미 가입된 이메일이에요" } ],
  "latest": null }
```
| HTTP | code | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 형식 오류, 이미 가입된 이메일(대소문자만 달라도), 비밀번호 규칙, 이름 길이 |

### A-2 로그인 — `POST /api/auth/login`
**사용처:** A1 로그인 (F-02).

**Request Body**
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `email` | string | ○ | 비었으면 `REQUIRED` ("이메일을 입력해 주세요") |
| `password` | string | ○ | 비었으면 `REQUIRED` ("비밀번호를 입력해 주세요") |
| `inviteCode` | string | | 초대 링크로 왔을 때 |

**Response 200** + `Set-Cookie`(JWT) — A-1과 같은 모양(`user`, `join`).

**실패**
```json
{ "code": "LOGIN_LOCKED", "message": "로그인을 여러 번 실패했어요. 10분 뒤에 다시 시도해 주세요", "fieldErrors": [], "latest": null }
```
| HTTP | code | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 빈 항목 |
| 401 | `LOGIN_FAILED` | 없는 이메일 또는 틀린 비밀번호 (구분하지 않음). 연속 실패 횟수 +1 |
| 429 | `LOGIN_LOCKED` | 같은 이메일로 5회 연속 실패 후 10분 이내. **가입 여부와 관계없이**, 맞는 비밀번호여도 거부(policies 4장) |

- 성공하면 그 이메일의 실패 기록을 지워요. 이동 우선순위: 초대 팀 D1 → 원래 보려던 화면(`?next=`) → C1 (ui-spec 1.5).

### A-3 로그아웃 — `POST /api/auth/logout`
**사용처:** 계정 메뉴, E1 (F-03). **Request** 없음.
**Response 204** + `Set-Cookie`(같은 이름, `Max-Age=0`). 이미 로그아웃된 상태여도 204예요.

### A-4 내 정보 — `GET /api/me`
**사용처:** 로그인 상태 확인(B1 진입, A1·A2 접근 시 C1으로), 계정 메뉴 이름, E1, 필터 '나'.

**Response 200**
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `id` | number | ○ | |
| `email` | string | ○ | E1에 읽기 전용으로 |
| `name` | string | ○ | |

```json
{ "id": 1, "email": "jiwoo@example.com", "name": "김지우" }
```
| HTTP | code | 경우 |
|---|---|---|
| 401 | `AUTH_REQUIRED` | 로그인하지 않음 |

### A-5 이름 수정 — `PATCH /api/me`
**사용처:** E1 (F-25). **권한:** 본인만(주소에 사용자 ID가 없어서 다른 사람의 이름은 바꿀 수 없어요).

**Request Body**
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `name` | string | ○ | 1.8 이름 |

**Response 200** — A-4와 같은 모양. 모든 팀 화면에 바로 반영돼요.

| HTTP | code | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 빈 값, 20자 초과 |
| 401 | `AUTH_REQUIRED` | |

### A-6 재설정 요청 — `POST /api/auth/password/forgot`
**사용처:** A3 (F-23).

**Request Body**
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `email` | string | ○ | 1.8 이메일 형식 |

**Response 200** — 가입 여부, 메일 발송 성공 여부와 관계없이 같아요.
```json
{ "message": "가입된 이메일이면 비밀번호 재설정 메일을 보냈어요" }
```

**처리**
1. 같은 이메일의 최근 1시간 요청이 5회 이상이면 429.
2. 요청 기록을 1건 남겨요(가입 여부와 관계없이).
3. 가입된 이메일이면: 그 사용자의 **아직 쓰지 않은 이전 재설정 링크를 모두 무효**로 하고(10장 R4), 30분·1회용 새 링크를 만들어 메일로 보내요.
4. 메일 발송이 실패해도 같은 200을 돌려주고 서버 로그에 남겨요.

| HTTP | code | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 이메일 형식 |
| 429 | `RESET_REQUEST_LIMIT` | 1시간 5회 초과 |

### A-7 재설정 링크 확인 — `GET /api/auth/password/reset/{token}`
**사용처:** A4를 열 때, 입력 칸을 보여줄지 만료 안내를 보여줄지 정해요.

| Path | 자료형 | 설명 |
|---|---|---|
| `token` | string | 메일 링크의 값 |

**Response 200** `{ "valid": true }`

| HTTP | code | 경우 |
|---|---|---|
| 410 | `RESET_TOKEN_EXPIRED` | 없음, 30분 지남, 이미 사용, 새 요청으로 무효 — 모두 같은 응답 |

### A-8 비밀번호 재설정 — `POST /api/auth/password/reset`
**사용처:** A4 '비밀번호 바꾸기' (F-24).

**Request Body**
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `token` | string | ○ | 유효한 링크 |
| `newPassword` | string | ○ | 1.8 비밀번호 |

**Response 204** + `Set-Cookie`(`Max-Age=0`). 한 트랜잭션에서 비밀번호 변경, 링크 사용 처리, `users.token_version + 1`(**모든 기기 로그아웃**), 그 이메일의 로그인 실패 기록 삭제. 화면은 A1로 이동하고 "비밀번호를 바꿨어요"를 보여줘요.

| HTTP | code | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 비밀번호 규칙 |
| 410 | `RESET_TOKEN_EXPIRED` | A-7과 같음 |

---

## 6. 팀·초대·멤버 API

### T-1 팀 목록 — `GET /api/teams`
**사용처:** C1 (F-05).

**Response 200**
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `teams` | array | ○ | 내가 현재 팀원인 팀만. 정렬: 마감이 지나지 않은 팀을 마감일이 가까운 순 → 마감이 지난 팀(policies 7.2). 없으면 `[]` (C1 빈 상태) |
| `teams[].id` | number | ○ | |
| `teams[].name` | string | ○ | |
| `teams[].deadline` | string(date) | ○ | |
| `teams[].daysLeft` | number | ○ | 2.3과 같은 계산 |
| `teams[].isPast` | boolean | ○ | 마감일이 지났는지 (`daysLeft < 0`) → 카드를 연하게 |
| `teams[].myRole` | string | ○ | `LEADER` / `MEMBER` → 역할 배지 |

```json
{ "teams": [
  { "id": 1, "name": "캡스톤 디자인 3조", "deadline": "2026-12-31", "daysLeft": 9, "isPast": false, "myRole": "LEADER" },
  { "id": 2, "name": "데이터베이스 기말 프로젝트", "deadline": "2027-01-12", "daysLeft": 21, "isPast": false, "myRole": "MEMBER" },
  { "id": 3, "name": "마케팅원론 조별과제", "deadline": "2026-12-15", "daysLeft": -7, "isPast": true, "myRole": "MEMBER" }
] }
```
| HTTP | code | 경우 |
|---|---|---|
| 401 | `AUTH_REQUIRED` | |

### T-2 팀 생성 — `POST /api/teams`
**사용처:** C1 → 팀 만들기 창 (F-04).

**Request Body**
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `name` | string | ○ | 1.8 팀 이름 |
| `deadline` | string(date) | ○ | 1.8 최종 마감일 (지난 날짜도 저장) |

**Response 201** — TeamHeader(2.3) + `inviteCode`(string). 한 트랜잭션에서 팀, 팀장 멤버십(만든 사람), 초대 값을 만들어요. 화면은 새 팀 D1로 이동해요.

```json
{ "id": 4, "name": "캡스톤 디자인 3조", "deadline": "2026-12-31", "createdDate": "2026-12-23",
  "daysLeft": 8, "deadlineStage": "SAFE", "timelineProgress": 0, "myRole": "LEADER",
  "memberCount": 1, "memberLimit": 10, "inviteCode": "q3Lr8VnX2pKa7MwD1sYt0b" }
```
| HTTP | code | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 이름 빈 값·30자 초과, 마감일 없음·형식 오류 |
| 401 | `AUTH_REQUIRED` | |

### T-3 팀 헤더 정보 — `GET /api/teams/{teamId}`
**사용처:** D0 공통 헤더(팀 이름, 팀 마감일 띠, 마감 눈금자), D4 팀 정보, 화면의 날짜 경고 계산.

| Path | 자료형 | 설명 |
|---|---|---|
| `teamId` | number | |

**Response 200** — TeamHeader(2.3)
```json
{ "id": 1, "name": "캡스톤 디자인 3조", "deadline": "2026-12-31", "createdDate": "2026-10-06",
  "daysLeft": 9, "deadlineStage": "SAFE", "timelineProgress": 0.895, "myRole": "LEADER",
  "memberCount": 4, "memberLimit": 10 }
```
| HTTP | code | 경우 |
|---|---|---|
| 401 | `AUTH_REQUIRED` | |
| 404 | `NOT_FOUND` | 없는 팀, 팀원이 아닌 팀, 내보내진 팀 |

### T-4 팀 정보 수정 — `PATCH /api/teams/{teamId}`
**사용처:** D4 팀 정보 '저장' (F-06). **권한:** 팀장. 동시 편집 검사는 하지 않아요(10장 R3).

**Request Body** — 두 값을 모두 보내요(D4 폼).
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `name` | string | ○ | 1.8 팀 이름 |
| `deadline` | string(date) | ○ | 1.8 최종 마감일 |

**Response 200** — TeamHeader(2.3). 업무 마감일은 바꾸지 않아요.

| HTTP | code | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | |
| 403 | `FORBIDDEN` | 팀원 ("이 작업은 팀장만 할 수 있어요") |
| 404 | `NOT_FOUND` | |

### T-5 초대 링크 보기 — `GET /api/teams/{teamId}/invite`
**사용처:** D0 '초대 링크 복사', D4 초대 링크 영역 (F-07). **권한:** 팀원.

**Response 200** `{ "inviteCode": "k7Qz2mW9xR" }` — 화면이 `{현재 주소}/invite/k7Qz2mW9xR`로 만들어 복사해요.

| HTTP | code | 경우 |
|---|---|---|
| 404 | `NOT_FOUND` | |

### T-6 초대 링크 재발급 — `POST /api/teams/{teamId}/invite/reissue`
**사용처:** D4 '새 링크 만들기' → 링크 재발급 창 (F-22). **권한:** 팀장. **Request** 없음.

**Response 200** `{ "inviteCode": "Zp4tQ9rW1mXc8LvB2nKs7a" }` — 이전 값은 즉시 무효(`INVITE_CHANGED`), 이미 합류한 멤버는 그대로예요.

| HTTP | code | 경우 |
|---|---|---|
| 403 | `FORBIDDEN` | 팀원 |
| 404 | `NOT_FOUND` | |

### T-7 초대 안내 — `GET /api/invites/{inviteCode}`
**사용처:** B1 초대 안내, A1·A2 초대 띠의 팀 이름 (F-08). **인증:** 없음.

| Path | 자료형 | 설명 |
|---|---|---|
| `inviteCode` | string | 초대 링크의 값 |

**Response 200** — 비회원에게는 **팀 이름만** 보여줘요(policies 5장).
```json
{ "teamName": "캡스톤 디자인 3조" }
```
| HTTP | code | 경우 |
|---|---|---|
| 404 | `INVITE_INVALID` | 없는 값 |
| 410 | `INVITE_CHANGED` | 재발급 전 값 |
| 409 | `TEAM_FULL` | 팀 인원 10명 |

- 오류일 때 B1은 팀 이름과 합류 버튼을 숨겨요(ui-spec B1).
- 로그인한 사람이 링크를 열면 화면은 B1을 그리기 전에 T-8을 바로 호출해요. 401이면 T-7로 B1을 보여줘요.

### T-8 초대 수락 — `POST /api/invites/{inviteCode}/join`
**사용처:** 로그인한 상태로 초대 링크를 열었을 때 (F-09). 가입·로그인과 함께 하는 합류는 A-1·A-2의 `inviteCode`로 처리해요.

**Request** 없음. **Response 200**
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `teamId` | number | ○ | 이동할 팀 |
| `result` | string | ○ | `JOINED` / `ALREADY_MEMBER` (이미 팀원이면 합류 처리 없이) |

```json
{ "teamId": 1, "result": "JOINED" }
```

**처리:** 초대 값 확인 → 이미 팀원이면 `ALREADY_MEMBER` → 팀 행을 잠그고 현재 인원이 10명 미만인지 → `MEMBER`로 등록. 예전에 내보내졌던 사람도 새로 합류할 수 있어요.

| HTTP | code | 경우 |
|---|---|---|
| 401 | `AUTH_REQUIRED` | |
| 404 | `INVITE_INVALID` | |
| 410 | `INVITE_CHANGED` | |
| 409 | `TEAM_FULL` | |

### T-9 멤버 목록 — `GET /api/teams/{teamId}/members`
**사용처:** D1 담당자 필터 칩, D4 멤버 목록, D5 담당자 선택 목록. **권한:** 팀원(policies 2.1 "팀 정보와 멤버 목록 보기").

**Response 200**
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `members` | array | ○ | 현재 팀원. 팀장 먼저, 그다음 합류 순 |
| `members[].userId` | number | ○ | |
| `members[].name` | string | ○ | |
| `members[].role` | string | ○ | `LEADER` / `MEMBER` → 팀장 표시 |
| `members[].isMe` | boolean | ○ | 필터 '나', D4 팀장 자신의 행에 내보내기 숨기기 |
| `count` | number | ○ | `n/10`의 n |
| `limit` | number | ○ | 10 |

- 이메일은 내보내지 않아요(UI-5).

```json
{ "members": [
  { "userId": 1, "name": "김지우", "role": "LEADER", "isMe": true },
  { "userId": 2, "name": "박서연", "role": "MEMBER", "isMe": false },
  { "userId": 3, "name": "이도윤", "role": "MEMBER", "isMe": false },
  { "userId": 4, "name": "최하은", "role": "MEMBER", "isMe": false }
], "count": 4, "limit": 10 }
```
| HTTP | code | 경우 |
|---|---|---|
| 404 | `NOT_FOUND` | |

### T-10 멤버 내보내기 — `DELETE /api/teams/{teamId}/members/{userId}`
**사용처:** D4 멤버 행 '내보내기' → 멤버 내보내기 창 (F-21). **권한:** 팀장.

| 위치 | 이름 | 자료형 | 필수 | 설명 |
|---|---|---|:-:|---|
| Path | `teamId` | number | ○ | |
| Path | `userId` | number | ○ | 내보낼 사람 |
| Query | `reissueInvite` | boolean | | 확인 창의 '초대 링크도 새로 만들기'. 기본값 `true` (policies 5장) |

**Response 200**
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `removedUserId` | number | ○ | |
| `unassignedTaskCount` | number | ○ | '담당자 없음'으로 바뀐 업무 수 (미완료 + 취소된 업무) |
| `newInviteCode` | string \| null | ○ | 재발급했으면 새 값 |

```json
{ "removedUserId": 5, "unassignedTaskCount": 2, "newInviteCode": "Zp4tQ9rW1mXc8LvB2nKs7a" }
```

**처리 (한 트랜잭션):** 대상이 담당자인 할 일·진행 중 업무(취소된 업무 포함)의 담당자를 비움 → 완료 업무는 그대로 → 멤버 행 삭제 → `reissueInvite`면 T-6과 같이 재발급. 내보낸 사람의 다음 요청은 404예요.

| HTTP | code | 경우 |
|---|---|---|
| 400 | `CANNOT_REMOVE_SELF` | 팀장 자신 |
| 403 | `FORBIDDEN` | 팀원 |
| 404 | `NOT_FOUND` | 팀이 없거나 요청한 사람이 팀원이 아님 |
| 404 | `MEMBER_NOT_FOUND` | 대상이 이미 팀원이 아님 |

---

## 7. 업무 API

### K-1 보드 — `GET /api/teams/{teamId}/board`
**사용처:** D1 (F-13). 필터(F-15)는 화면이 이 응답을 걸러서 적용해요.

**Response 200**
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `columns.todo` | TaskCard[] | ○ | 할 일 |
| `columns.doing` | TaskCard[] | ○ | 진행 중 |
| `columns.done` | TaskCard[] | ○ | 완료 |

- **취소된 업무는 넣지 않아요.**
- 칸마다 정렬: 마감일이 빠른 순 → 마감일 없음은 맨 뒤 → 같으면 먼저 등록한 순(policies 7.2).
- 칸별 개수는 화면이 거른 결과로 세요.

```json
{ "columns": {
  "todo": [
    { "id": 11, "title": "역할 분담표", "status": "TODO", "assignee": null, "dueDate": "2026-12-19",
      "dueBadge": { "type": "LATE", "days": 3 }, "size": "SMALL", "sizeIsDefault": false,
      "createdAt": "2026-12-01T10:00:00+09:00", "version": 2,
      "allowedActions": ["UPDATE_CONTENT", "UPDATE_ASSIGNEE_SIZE", "MOVE_TO_DOING", "MOVE_TO_DONE", "CANCEL", "DELETE"] }
  ],
  "doing": [],
  "done": [
    { "id": 19, "title": "요구사항 인터뷰", "status": "DONE",
      "assignee": { "id": 5, "name": "정민수", "isCurrentMember": false }, "dueDate": "2026-12-15",
      "dueBadge": null, "size": "MEDIUM", "sizeIsDefault": false,
      "createdAt": "2026-11-20T09:30:00+09:00", "version": 4,
      "allowedActions": ["UPDATE_CONTENT", "UPDATE_ASSIGNEE_SIZE", "MOVE_TO_TODO", "MOVE_TO_DOING", "DELETE"] }
  ]
} }
```
(예시는 팀장 김지우가 본 일부. 팀원이 보면 완료 카드의 `allowedActions`는 `["UPDATE_CONTENT"]`예요.)

| HTTP | code | 경우 |
|---|---|---|
| 404 | `NOT_FOUND` | |

### K-2 업무 등록 — `POST /api/teams/{teamId}/tasks`
**사용처:** D1 빠른 등록(제목만, Enter), '자세히 입력'(등록 뒤 D5 열기), D2 빈 상태 '업무 등록' (F-10). **권한:** 팀원.

**Request Body**
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `title` | string | ○ | 1.8 제목 |
| `description` | string | | 2,000자까지 |
| `assigneeId` | number | | 그 팀의 현재 팀원 (`NOT_TEAM_MEMBER`) |
| `dueDate` | string(date) | | 날짜 형식 |
| `size` | string | | `SMALL`/`MEDIUM`/`LARGE` |

**Response 201** — TaskDetail(2.4). 상태 `TODO`, 등록자 = 요청한 사람.

```json
{ "id": 30, "title": "발표 리허설", "status": "TODO", "assignee": null, "dueDate": null, "dueBadge": null,
  "size": null, "sizeIsDefault": true, "createdAt": "2026-12-23T15:20:00+09:00", "version": 0,
  "allowedActions": ["UPDATE_CONTENT", "UPDATE_ASSIGNEE_SIZE", "MOVE_TO_DOING", "MOVE_TO_DONE", "CANCEL", "DELETE"],
  "description": null, "createdBy": { "id": 1, "name": "김지우", "isCurrentMember": true },
  "completedAt": null, "cancellation": null }
```
| HTTP | code | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 제목 빈 값·100자 초과, 설명 초과, 담당자가 팀원이 아님 |
| 404 | `NOT_FOUND` | |

### K-3 업무 상세 — `GET /api/teams/{teamId}/tasks/{taskId}`
**사용처:** D5 (F-11). 보드·대시보드의 카드를 누르거나 주소로 바로 들어왔을 때, D3 제목(취소된 업무 보기).

**Response 200** — TaskDetail(2.4). 취소된 업무도 돌려주고(`cancellation` 있음), 화면은 모든 항목을 읽기 전용으로 보여줘요.

```json
{ "id": 15, "title": "API 명세 정리", "status": "DOING",
  "assignee": { "id": 2, "name": "박서연", "isCurrentMember": true }, "dueDate": "2026-12-23",
  "dueBadge": { "type": "SOON", "days": 1 }, "size": "LARGE", "sizeIsDefault": false,
  "createdAt": "2026-12-05T11:00:00+09:00", "version": 3,
  "allowedActions": ["UPDATE_CONTENT", "UPDATE_ASSIGNEE_SIZE", "MOVE_TO_TODO", "MOVE_TO_DONE", "CANCEL", "DELETE"],
  "description": "회원, 팀, 업무 API 목록과 요청·응답 형식을 정리해요.\n참고: 드라이브 링크",
  "createdBy": { "id": 1, "name": "김지우", "isCurrentMember": true },
  "completedAt": null, "cancellation": null }
```
| HTTP | code | 경우 |
|---|---|---|
| 404 | `NOT_FOUND` | 없는 업무, 삭제된 업무, 다른 팀 업무, 팀원이 아님 → Z1 |

### K-4 업무 수정 — `PATCH /api/teams/{teamId}/tasks/{taskId}`
**사용처:** D5 '저장' (F-12). 상태 선택도 함께 저장해요(UI-2). 팀원이 `DONE`으로 바꾸면 화면이 먼저 완료 확인 창(UI-4)을 보여줘요.

**Request Body** — D5의 편집 항목을 **모두** 보내요(바꾸지 않은 항목은 받은 값 그대로). 서버는 이전 값과 비교해서 실제로 바뀐 항목만 권한을 확인해요.
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `title` | string | ○ | 1.8 제목 |
| `description` | string \| null | ○ | 2,000자까지 |
| `assigneeId` | number \| null | ○ | `null` = 담당자 없음. 바꿀 때 현재 팀원만 |
| `dueDate` | string(date) \| null | ○ | `null` = 마감일 지우기 |
| `size` | string \| null | ○ | `null` = 선택 안 함('중(기본값)') |
| `status` | string | ○ | `TODO`/`DOING`/`DONE` |
| `version` | number | ○ | 화면이 받은 값 |

**권한 (policies 2.2)**
| 바뀐 항목 | 미완료 | 완료 | 취소됨 |
|---|---|---|---|
| 제목·설명·마감일 | 팀원 | 팀원 | 409 `TASK_CANCELLED` |
| 담당자·규모 | 팀원 | 팀장 | 409 `TASK_CANCELLED` |
| 상태 | 팀원 (→ 완료 포함) | 팀장 (완료 해제) | 409 `TASK_CANCELLED` |

- 완료 업무의 담당자·규모·상태 권한은 **수정 전 상태**로 판단해요. 팀장이 완료를 해제하면서 담당자를 바꾸는 것은 한 번에 할 수 있어요.
- 규모가 바뀌면 `size_changed_by` = 요청한 사람. 상태가 `DONE`이 되면 완료 시각 기록, `DONE`에서 바뀌면 지움.

**Response 200** — TaskDetail(2.4), `version` +1. 화면은 "저장했어요"를 보여주고 패널을 열어 둬요.

**실패 — 동시 편집**
```json
{ "code": "TASK_CONFLICT", "message": "다른 팀원이 먼저 수정했어요", "fieldErrors": [],
  "latest": { "id": 15, "title": "API 명세 정리 (v2)", "version": 4, "...": "TaskDetail 전체" } }
```
| HTTP | code | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 입력 규칙, 담당자가 지금 팀원이 아님 |
| 403 | `FORBIDDEN` | 팀원이 완료 업무의 담당자·규모·상태를 바꾸려 함 ("이 작업은 팀장만 할 수 있어요") |
| 404 | `NOT_FOUND` | |
| 409 | `TASK_CONFLICT` | 버전이 다름 → D5가 최신 값으로 바꾸고 '내가 입력한 값'을 남겨요 |
| 409 | `TASK_CANCELLED` | 취소된 업무 |

### K-5 상태 변경 — `PATCH /api/teams/{teamId}/tasks/{taskId}/status`
**사용처:** D1 카드 상태 메뉴 (F-14, UI-3).

**Request Body**
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `status` | string | ○ | `TODO`/`DOING`/`DONE`, 현재 상태와 달라야 해요 |
| `version` | number | ○ | |

**Response 200** — TaskCard(2.4). 화면은 카드를 새 칸의 정렬 위치로 옮겨요.

| HTTP | code | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 잘못된 값, 현재와 같은 상태 |
| 403 | `FORBIDDEN` | 팀원이 완료 해제 ("이 작업은 팀장만 할 수 있어요") |
| 404 | `NOT_FOUND` | |
| 409 | `TASK_CONFLICT` | 버전이 다름 → 보드 새로 불러오기 |
| 409 | `TASK_CANCELLED` | 취소된 업무 |

### K-6 업무 삭제 — `DELETE /api/teams/{teamId}/tasks/{taskId}`
**사용처:** D5 '삭제', D3 '삭제' → 업무 삭제 창 (F-16).

| 위치 | 이름 | 자료형 | 필수 | 설명 |
|---|---|---|:-:|---|
| Query | `version` | number | ○ | 화면이 받은 값 |

**권한:** 미완료·취소된 업무는 등록자·팀장, 완료 업무는 팀장(policies 2.2).
**Response 204** — 행을 완전히 지워요(기록 없음). 보드·취소 목록·모든 집계에서 빠져요.

| HTTP | code | 경우 |
|---|---|---|
| 403 | `FORBIDDEN` | 권한 없음 ("이 작업은 등록자, 팀장만 할 수 있어요" / 완료 업무는 "이 작업은 팀장만 할 수 있어요") |
| 404 | `NOT_FOUND` | 이미 삭제됨 → 잠깐 안내 후 새로 불러오기 (ui-spec 6.6) |
| 409 | `TASK_CONFLICT` | 버전이 다름 |

### K-7 업무 취소 — `POST /api/teams/{teamId}/tasks/{taskId}/cancel`
**사용처:** D5 '업무 취소' → 업무 취소 창 (F-17).

**Request Body**
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `reason` | string \| null | | 200자까지. 공백만 있으면 `null` |
| `version` | number | ○ | |

**권한:** 등록자·담당자·팀장, 미완료 업무만.
**Response 200** — TaskDetail(2.4), `cancellation` 채워짐. status는 그대로(취소 전 상태). 화면은 패널을 닫고 "업무를 취소했어요" + '취소된 업무 보기'.

```json
{ "id": 21, "title": "로고 디자인", "status": "TODO", "...": "TaskDetail",
  "cancellation": { "cancelledAt": "2026-12-18T16:40:00+09:00",
    "cancelledBy": { "id": 4, "name": "최하은", "isCurrentMember": true },
    "reason": "외부 템플릿을 쓰기로 했어요", "previousStatus": "TODO" } }
```
| HTTP | code | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 사유 200자 초과 |
| 403 | `FORBIDDEN` | 등록자·담당자·팀장이 아님 ("이 작업은 등록자, 담당자, 팀장만 할 수 있어요") |
| 404 | `NOT_FOUND` | |
| 409 | `TASK_CONFLICT` | 버전이 다름 |
| 409 | `TASK_NOT_CANCELLABLE` | 완료 업무, 이미 취소된 업무 |

### K-8 취소된 업무 목록 — `GET /api/teams/{teamId}/tasks/cancelled`
**사용처:** D3 (F-18).

**Response 200**
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `tasks` | array | ○ | 최근에 취소한 순. 없으면 `[]` ("취소된 업무가 없어요") |
| `tasks[].id` | number | ○ | |
| `tasks[].title` | string | ○ | |
| `tasks[].assignee` | Person \| null | ○ | |
| `tasks[].cancellation` | Cancellation | ○ | 취소한 사람, 날짜, 사유, 취소 전 상태 |
| `tasks[].version` | number | ○ | |
| `tasks[].allowedActions` | string[] | ○ | `RESTORE`, `DELETE` 중 이 사람이 할 수 있는 것 |

```json
{ "tasks": [
  { "id": 21, "title": "로고 디자인", "assignee": { "id": 4, "name": "최하은", "isCurrentMember": true },
    "cancellation": { "cancelledAt": "2026-12-18T16:40:00+09:00",
      "cancelledBy": { "id": 4, "name": "최하은", "isCurrentMember": true },
      "reason": "외부 템플릿을 쓰기로 했어요", "previousStatus": "TODO" },
    "version": 3, "allowedActions": ["RESTORE", "DELETE"] },
  { "id": 22, "title": "경쟁 서비스 조사", "assignee": { "id": 2, "name": "박서연", "isCurrentMember": true },
    "cancellation": { "cancelledAt": "2026-12-16T13:10:00+09:00",
      "cancelledBy": { "id": 1, "name": "김지우", "isCurrentMember": true },
      "reason": null, "previousStatus": "DOING" },
    "version": 5, "allowedActions": ["RESTORE", "DELETE"] }
] }
```
| HTTP | code | 경우 |
|---|---|---|
| 404 | `NOT_FOUND` | |

### K-9 취소 되돌리기 — `POST /api/teams/{teamId}/tasks/{taskId}/restore`
**사용처:** D3 '되돌리기', D5(취소된 업무 보기) '되돌리기' (F-19).

**Request Body**
| 필드 | 자료형 | 필수 | 검증 |
|---|---|:-:|---|
| `version` | number | ○ | |

**권한:** 등록자·담당자·팀장.
**Response 200** — TaskDetail(2.4), `cancellation: null`. 취소 전 상태 칸으로 돌아가요. 화면은 "'{취소 전 상태}'로 되돌렸어요" + '보드에서 보기'.

| HTTP | code | 경우 |
|---|---|---|
| 403 | `FORBIDDEN` | ("이 작업은 등록자, 담당자, 팀장만 할 수 있어요") |
| 404 | `NOT_FOUND` | |
| 409 | `TASK_CONFLICT` | 그사이 다른 사람이 되돌리거나 바꿈 → 목록 새로 불러오기 |
| 409 | `TASK_NOT_CANCELLED` | 취소된 업무가 아님 |

---

## 8. 대시보드 API

### D-1 대시보드 — `GET /api/teams/{teamId}/dashboard`
**사용처:** D2 (F-20). 담당자 필터의 영향을 받지 않아요.

**Response 200**
| 필드 | 자료형 | 필수 | 설명 |
|---|---|:-:|---|
| `hasTasks` | boolean | ○ | 취소 안 된 업무가 1개 이상인지. `false`면 화면은 숫자 대신 "아직 업무가 없어요" + '업무 등록' |
| `progress.completionRate` | number \| null | ○ | 완료 ÷ (전체 − 취소) × 100을 **내림**한 정수(10장 R5). `hasTasks`가 `false`면 `null` |
| `progress.todoCount` | number | ○ | 취소 안 된 할 일 수 |
| `progress.doingCount` | number | ○ | 취소 안 된 진행 중 수 |
| `progress.doneCount` | number | ○ | 완료 수 |
| `deadline.deadline` | string(date) | ○ | 팀 최종 마감일 |
| `deadline.daysLeft` | number | ○ | 2.3과 같음 → `최종 마감까지 D-9` |
| `deadline.deadlineStage` | string | ○ | 2.3과 같음 |
| `members` | array | ○ | **현재 팀원만**(UI-6). 팀장 먼저, 그다음 합류 순 |
| `members[].userId` | number | ○ | 누르면 D1 + 그 팀원 필터 |
| `members[].name` | string | ○ | |
| `members[].assignedCount` | number | ○ | 그 사람이 담당인 취소 안 된 업무 수 (완료 포함) → `담당 N` |
| `members[].doneCount` | number | ○ | 그중 완료 수 → `완료 N` |
| `unassignedCount` | number | ○ | 담당자가 없는 **미완료** 업무 수 (취소·완료 제외, 10장 R6) |
| `urgent.late` | TaskCard[] | ○ | 지연: 마감일이 오래된 순 |
| `urgent.soon` | TaskCard[] | ○ | 임박(D-0~D-3): 마감일이 빠른 순 |
| `urgent.noDueDate` | TaskCard[] | ○ | 마감일 없는 미완료: 먼저 등록한 순 |

- 급한 업무 세 묶음은 모두 미완료·취소 안 된 업무예요. 목록 전체를 내려주고, 화면이 묶음마다 처음 5개를 보여준 뒤 '더 보기'로 펼쳐요(ui-spec D2).
- 내보낸 멤버의 완료 업무는 완료율과 상태별 수에만 들어가요(UI-6).

```json
{ "hasTasks": true,
  "progress": { "completionRate": 33, "todoCount": 4, "doingCount": 2, "doneCount": 3 },
  "deadline": { "deadline": "2026-12-31", "daysLeft": 9, "deadlineStage": "SAFE" },
  "members": [
    { "userId": 1, "name": "김지우", "assignedCount": 2, "doneCount": 1 },
    { "userId": 2, "name": "박서연", "assignedCount": 2, "doneCount": 1 },
    { "userId": 3, "name": "이도윤", "assignedCount": 1, "doneCount": 0 },
    { "userId": 4, "name": "최하은", "assignedCount": 1, "doneCount": 0 }
  ],
  "unassignedCount": 2,
  "urgent": {
    "late": [ { "id": 11, "title": "역할 분담표", "dueBadge": { "type": "LATE", "days": 3 }, "...": "TaskCard" },
              { "id": 12, "title": "발표 자료 목차", "dueBadge": { "type": "LATE", "days": 2 }, "...": "TaskCard" } ],
    "soon": [ { "id": 15, "title": "API 명세 정리", "dueBadge": { "type": "SOON", "days": 1 }, "...": "TaskCard" },
              { "id": 16, "title": "화면 와이어프레임", "dueBadge": { "type": "SOON", "days": 3 }, "...": "TaskCard" } ],
    "noDueDate": [ { "id": 14, "title": "설문 문항 작성", "dueBadge": null, "...": "TaskCard" } ]
  } }
```
(prototype D2와 같은 값. 오늘 = 2026-12-22)

| HTTP | code | 경우 |
|---|---|---|
| 404 | `NOT_FOUND` | |

---

## 9. 권한 표 대응 확인

### 9.1 팀과 계정 (policies 2.1)
| 작업 | 비회원 | 팀원 | 팀장 | API · 거부 응답 |
|---|:-:|:-:|:-:|---|
| 초대 안내에서 팀 이름 보기 | ○ | ○ | ○ | T-7 (인증 없음) |
| 보드, 대시보드, 업무 상세, 취소된 업무 보기 | × | ○ | ○ | K-1, D-1, K-3, K-8 · 비회원 401, 팀원 아님 404 |
| 초대 링크 보기와 복사 | × | ○ | ○ | T-5 · 401 / 404 |
| 팀 정보와 멤버 목록 보기 | × | ○ | ○ | T-3, T-9 · 401 / 404 |
| 팀 이름과 최종 마감일 수정 | × | × | ○ | T-4 · 팀원 403 |
| 초대 링크 재발급 | × | × | ○ | T-6 · 팀원 403 |
| 멤버 내보내기 (자기 자신 불가) | × | × | ○ | T-10 · 팀원 403, 자기 자신 400 |
| 내 이름 수정, 비밀번호 재설정 | × | 본인만 | 본인만 | A-5(주소에 사용자 ID 없음), A-6~A-8(링크 소유) |

### 9.2 업무 (policies 2.2)
| 작업 | 미완료 | 완료 | 취소됨 | API · 거부 응답 |
|---|---|---|---|---|
| 업무 등록 | 팀원 누구나 | — | — | K-2 |
| 제목, 설명, 마감일 수정 | 팀원 누구나 | 팀원 누구나 | 할 수 없음 | K-4 · 취소됨 409 `TASK_CANCELLED` |
| 담당자 변경 | 팀원 누구나 | 팀장만 | 할 수 없음 | K-4 · 완료+팀원 403, 취소됨 409 |
| 규모 변경 | 팀원 누구나 | 팀장만 | 할 수 없음 | K-4 · 완료+팀원 403, 취소됨 409 |
| 상태 변경 (할 일 ↔ 진행 중 → 완료) | 팀원 누구나 | — | 할 수 없음 | K-4, K-5 · 취소됨 409 |
| 완료 해제 | — | 팀장만 | — | K-4, K-5 · 팀원 403 |
| 취소 | 등록자, 담당자, 팀장 | 할 수 없음 | — | K-7 · 그 밖의 팀원 403, 완료 409 `TASK_NOT_CANCELLABLE` |
| 취소 되돌리기 | — | — | 등록자, 담당자, 팀장 | K-9 · 그 밖의 팀원 403, 취소 안 됨 409 `TASK_NOT_CANCELLED` |
| 삭제 | 등록자, 팀장 | 팀장만 | 등록자, 팀장 | K-6 · 403 |

자동 테스트는 이 두 표의 칸마다 하나씩 만들어요(prd M10).

---

## 10. 이번 명세에서 정한 것

| # | 항목 | 결정 (2026-12-23 사용자 결정) | 다른 문서 |
|---|---|---|---|
| R1 | JWT 보관 위치 | **HttpOnly 쿠키** (1.2) | architecture.md 11장 A6 [반영 필요] |
| R2 | CSRF 대책 | **SameSite=Lax + 쓰기 요청 Origin 검사** (1.3) | architecture.md 11장 A5 [반영 필요] |
| R3 | 팀 정보 수정의 동시 편집 검사 | **하지 않음.** 팀장 한 명만 고칠 수 있어서 나중 저장이 이겨요 | architecture.md 11장 D5, erd.md 8장 [반영 필요] |
| R4 | 재설정 링크를 다시 요청했을 때 | **이전 링크 무효.** 가장 최근 메일의 링크만 쓸 수 있어요 (A-6) | policies.md 4장, erd.md 4.3·8장 [반영 필요] |
| R5 | 완료율 반올림 | **내림한 정수 %** (2/3 → 66%). 끝나기 전에는 100%가 되지 않아요 | prd.md 7.3 [반영 필요] |
| R6 | 대시보드 '담당자 없음' 수 | **미완료 업무만** 세요(취소·완료 제외) | prd.md 7.1 M9, policies.md [반영 필요] |

**질문 없이 정한 표현 방식 (정책은 바꾸지 않음)**
| 항목 | 정한 내용 | 이유 |
|---|---|---|
| 초대 링크 주소 | 서버는 `inviteCode`만, 화면이 현재 주소로 링크를 만들어요 | 서버에 배포 주소 설정이 필요 없어요 |
| 이메일 중복 | 400 + `fieldErrors`의 `EMAIL_TAKEN` | ui-spec A2가 항목 아래에 보여줘요 |
| 날짜 경고 | 화면이 계산, 서버는 막지 않음 | 경고는 저장을 막지 않아요(policies 6장) |
| 초대 오류 | 404 / 410 / 409로 구분 | B1이 세 경우를 다르게 안내해요 |
| 담당자 필터 | API 없음, 화면이 거름 | architecture.md 6.5 |
| 취소 표시 | `status`는 DB 값 그대로 + `cancellation` 객체 | erd.md E2 |

## 11. 남은 미정 사항

| 미정 사항 | 영향 |
|---|---|
| JWT 다시 발급 주기(매 요청 / 하루 한 번), 쿠키 이름 | 1.2. 응답 모양은 바뀌지 않아요 (architecture.md 11장 A6) |
| 배포 주소 | 1.3 Origin 허용 주소 |
| 메일 발송 수단 | A-6 |
| 운영자 문의 메일 주소 | API 없음 (화면 고정 문구) |

---

## 12. 변경 이력

| 날짜 | 내용 |
|---|---|
| 2026-12-23 | 초안 작성. API 28개(계정 8, 팀·초대·멤버 10, 업무 9, 대시보드 1)의 요청·응답·오류·권한·검증, 칼럼–필드 대응, 권한 표 대응 정리. R1~R6 결정 반영 |
