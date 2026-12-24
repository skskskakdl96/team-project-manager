# 팀플랜 데이터베이스 설계 (ERD) — 첫 버전(V1)

| 항목 | 내용 |
|---|---|
| 상태 | 초안 (2026-12-23) |
| DB | MySQL 8.0.16 이상 (CHECK 제약 사용), InnoDB, 문자셋 `utf8mb4` / `utf8mb4_0900_ai_ci` |
| 기준 문서 | `docs/prd.md` 7.4(V1부터 저장할 데이터), `docs/policies.md` 2~7장, `docs/features.md` 처리 과정, `docs/ui-spec.md`, `docs/architecture.md` 5장, `prototype/` 가상 데이터 |
| 문서 역할 | MySQL에 **무엇을, 어떤 테이블에, 어떤 제약으로** 저장할지 정해요. 권한과 규칙의 기준은 `policies.md`이고, 이 문서는 그것을 저장 구조로 옮겨요 |

## 읽는 법
- 표의 **필수**는 `NOT NULL`, **기본값**의 `—`는 기본값 없음(입력 필수 또는 NULL)이에요.
- **DB**로 표시한 규칙은 제약조건(PK·FK·UNIQUE·CHECK)으로 DB가 막아요. **서버**로 표시한 규칙은 Spring Service가 지켜요. 권한 판단은 모두 서버(`PermissionService`)예요.
- 이 설계가 다른 문서에 새로 더한 내용은 7장에 반영 내역으로 모았어요.

---

## 1. 공통 규칙

| 항목 | 규칙 | 이유 |
|---|---|---|
| PK | `BIGINT UNSIGNED AUTO_INCREMENT` | 단순하고 JPA `@GeneratedValue(IDENTITY)`와 맞아요. 주소에 ID가 보여도 다른 팀 데이터는 404로 같게 처리해서(policies 7.4) 드러나는 것이 없어요 |
| 글자 길이 | `VARCHAR(n)`의 n = 정책 글자 수 | `utf8mb4`에서 `VARCHAR(n)`은 글자 수 기준이라 정책(이름 20, 팀 이름 30, 제목 100…)과 그대로 맞아요 |
| 열거값 | `VARCHAR` + `CHECK` | JPA `@Enumerated(EnumType.STRING)`과 맞고, MySQL `ENUM`과 달리 값을 추가할 때 테이블 정의를 크게 바꾸지 않아요 |
| 시각 | `DATETIME(6)`, **UTC**로 저장 | 저장은 한 기준으로, 화면 표시와 계산은 서버에서 KST로 바꿔요(policies 6장) |
| 날짜 | `DATE` | 마감일은 시간 없이 날짜만 입력해요(policies 6장). 값은 KST 날짜 그대로예요 |
| 공백·정규화 | 서버가 저장 전에 앞뒤 공백 제거, 이메일은 소문자로 | policies 4장, 7.1. 빈 문자열은 저장하지 않고 NULL(선택 항목) 또는 오류(필수 항목)로 처리해요 |
| 토큰·초대 값 | 추측할 수 없는 난수(128비트 이상) | 비밀번호 재설정 토큰은 **해시만** 저장해요. 초대 값은 팀원에게 다시 보여줘야 해서 원문으로 저장해요 |
| 삭제 | 업무만 실제로 삭제(`DELETE`). 사용자와 팀은 V1에서 삭제하지 않음 | policies 3.4, 8장. 팀 삭제는 V1.x(S5) |
| FK 동작 | `ON DELETE`/`ON UPDATE`를 지정하지 않음(기본 = 막기) | 지워지면 안 되는 데이터가 실수로 함께 지워지지 않게 해요. MySQL은 CHECK에 쓰는 칼럼의 FK에 연쇄 동작을 허용하지 않기도 해요 |

---

## 2. 이번 설계에서 정한 것

| # | 항목 | 결정 (2026-12-23 사용자 결정) | 다른 방법과 비교 |
|---|---|---|---|
| E1 | 로그인 유지 | **JWT**. 세션 테이블을 두지 않고 `users.token_version`으로 모든 기기 해제를 처리해요 | DB 세션 테이블은 기기별 강제 해제가 정확하지만 요청마다 조회가 늘어요. JWT의 한계는 4.1에 적었어요 |
| E2 | 진행 상태와 취소 | **status는 `TODO`/`DOING`/`DONE` 3가지, 취소는 `cancelled_at`으로 따로** 표시. 취소된 동안 status에는 직전 상태가 그대로 남아요 | status에 `CANCELLED`를 넣는 방법은 칼럼 하나로 위치를 알 수 있지만 직전 상태 칼럼이 하나 더 필요해요. 지금 방식은 칼럼이 적은 대신 **모든 보드·집계 조회에 `cancelled_at IS NULL` 조건이 꼭 필요**해요(4.8 규칙) |
| E3 | 멤버 내보내기 | **멤버 행을 삭제**해요. 다시 합류하면 새 행을 만들어요 | 행을 남기고 `removed_at`을 쓰는 방법은 합류 기록이 남지만 현재 멤버 조회마다 조건이 필요해요. 지금 방식은 `team_members`에 있는 행 = 현재 멤버라 단순해요 |
| E4 | 업무의 사람 칼럼 | 담당자·등록자·취소한 사람·규모 바꾼 사람은 모두 **`users.id`를 참조**해요. 그 팀의 현재 팀원인지는 서버가 확인해요 | E3에 따라 멤버 행이 사라지므로 `team_members`를 참조할 수 없어요. 사용자 행은 지우지 않아서 나간 멤버의 이름도 계속 보여줄 수 있어요 |
| E5 | 내보낸 멤버가 담당자인 **취소된 업무** | **내보낼 때 함께 '담당자 없음'으로** 바꿔요. 완료 업무만 담당자를 남겨요 | 정책 공백을 메운 결정이에요 (policies 5장, features F-21에 반영됨) |
| E6 | 팀장 표시 | `team_members.role`(`LEADER`/`MEMBER`)과, 팀마다 팀장 1명을 보장하는 생성 칼럼 UNIQUE | `teams.leader_id`로 두는 방법도 있지만, 역할 배지(C1·D4)와 권한 판단이 멤버 행 하나로 끝나는 지금 방식이 단순해요. V1.x 팀장 위임도 역할 값 두 개만 바꾸면 돼요 |
| E7 | 초대 링크 | `invite_codes` 테이블에 **이전 값도 남겨요** (`revoked_at`) | 팀 테이블에 칼럼 하나로 두면 "유효하지 않은 초대 링크예요"와 "링크가 바뀌었어요"를 구분할 수 없어요(features F-08) |

---

## 3. ERD

4장 테이블 명세의 **모든 칼럼**을 그대로 옮긴 그림이에요. 4장을 고치면 이 그림도 함께 고쳐요.

- 자료형은 MySQL 자료형 이름만 적고, 길이와 의미는 따옴표 안 설명에 적어요.
- 키 표시: `PK` 기본 키, `FK` 외래 키, `UK` UNIQUE. 여러 칼럼을 묶은 UNIQUE(`team_members`의 `(team_id, user_id)`)는 그림으로 표시할 수 없어서 설명에 적었어요.
- 선 모양: `||` 반드시 1, `|o` 0 또는 1, `|{` 1 이상, `o{` 0 이상.

```mermaid
erDiagram
    users ||--o{ team_members : "참여한다"
    teams ||--|{ team_members : "멤버로 둔다"
    teams ||--|{ invite_codes : "초대 값을 가진다"
    teams ||--o{ tasks : "업무를 가진다"
    users ||--o{ tasks : "등록한다 (created_by)"
    users |o--o{ tasks : "담당한다 (assignee_id)"
    users |o--o{ tasks : "취소했다 (cancelled_by)"
    users |o--o{ tasks : "규모를 바꿨다 (size_changed_by)"
    users ||--o{ password_reset_tokens : "재설정 링크를 받는다"

    users {
        bigint id PK "AUTO_INCREMENT"
        varchar email UK "255, 정규화, 탈퇴 처리 때 NULL"
        varchar password_hash "100, BCrypt, 탈퇴 처리 때 NULL"
        varchar name "20, NOT NULL"
        int token_version "NOT NULL, 기본 0, JWT와 비교"
        datetime withdrawn_at "운영자 탈퇴 처리 시각"
        datetime created_at "NOT NULL"
        datetime updated_at "NOT NULL"
    }
    teams {
        bigint id PK "AUTO_INCREMENT"
        varchar name "30, NOT NULL"
        date deadline "NOT NULL, 최종 마감일"
        datetime created_at "NOT NULL, 마감 눈금자 시작"
        datetime updated_at "NOT NULL"
    }
    team_members {
        bigint id PK "AUTO_INCREMENT"
        bigint team_id FK "NOT NULL, UNIQUE(team_id, user_id)"
        bigint user_id FK "NOT NULL"
        varchar role "10, NOT NULL, LEADER 또는 MEMBER"
        datetime joined_at "NOT NULL"
        bigint leader_team_id UK "생성 칼럼, 팀장 1명 보장"
    }
    invite_codes {
        bigint id PK "AUTO_INCREMENT"
        bigint team_id FK "NOT NULL"
        varchar code UK "32, NOT NULL, 추측 불가 값"
        datetime created_at "NOT NULL"
        datetime revoked_at "재발급으로 무효가 된 시각"
        bigint active_team_id UK "생성 칼럼, 유효 값 1개 보장"
    }
    tasks {
        bigint id PK "AUTO_INCREMENT"
        bigint team_id FK "NOT NULL"
        varchar title "100, NOT NULL"
        varchar description "2000"
        bigint assignee_id FK "NULL이면 담당자 없음"
        date due_date "NULL이면 마감일 없음"
        varchar size "6, SMALL MEDIUM LARGE, NULL이면 중 기본값"
        bigint size_changed_by FK "규모를 마지막으로 바꾼 사람"
        varchar status "5, NOT NULL, TODO DOING DONE"
        datetime completed_at "DONE일 때만"
        datetime cancelled_at "있으면 취소된 업무"
        bigint cancelled_by FK "취소한 사람"
        varchar cancel_reason "200"
        bigint created_by FK "NOT NULL, 등록자"
        datetime created_at "NOT NULL"
        datetime updated_at "NOT NULL"
        bigint version "NOT NULL, 기본 0, 동시 편집"
    }
    password_reset_tokens {
        bigint id PK "AUTO_INCREMENT"
        bigint user_id FK "NOT NULL"
        char token_hash UK "64, SHA-256"
        datetime expires_at "NOT NULL, 만든 뒤 30분"
        datetime used_at "있으면 사용됨"
        datetime created_at "NOT NULL"
    }
    login_attempts {
        varchar email PK "255, 정규화, FK 없음"
        tinyint fail_count "NOT NULL, 기본 0, 0에서 5"
        datetime locked_until "이 시각까지 로그인 불가"
        datetime updated_at "NOT NULL"
    }
    password_reset_requests {
        bigint id PK "AUTO_INCREMENT"
        varchar email "255, NOT NULL, FK 없음"
        datetime requested_at "NOT NULL"
    }
```

### 3.1 관계 종류

| 관계 | 종류 | 연결 칼럼 | 양쪽 개수 | 설명 |
|---|---|---|---|---|
| users ↔ teams | **다대다** (중간 테이블 `team_members`) | `team_members.user_id`, `team_members.team_id` | 사람 1명은 팀 0개 이상, 팀 1개는 멤버 1~10명 | 3.2 참고 |
| users → team_members | 일대다 | `team_members.user_id` → `users.id` | 사람 1 : 멤버 행 0 이상 | 팀마다 행 1개 |
| teams → team_members | 일대다 | `team_members.team_id` → `teams.id` | 팀 1 : 멤버 행 1 이상 | 팀장 행이 늘 있어요(팀 생성 때 만들고 지울 수 없음) |
| teams → invite_codes | 일대다 | `invite_codes.team_id` → `teams.id` | 팀 1 : 초대 값 1 이상 | 유효한 값은 1개(`active_team_id` UNIQUE), 나머지는 재발급 전 값 |
| teams → tasks | 일대다 | `tasks.team_id` → `teams.id` | 팀 1 : 업무 0 이상 | 업무 수 상한 없음 |
| users → tasks (등록자) | 일대다 | `tasks.created_by` → `users.id` | 업무마다 반드시 1명 | 삭제·취소 권한 판단 |
| users → tasks (담당자) | 일대다 | `tasks.assignee_id` → `users.id` | 업무마다 0~1명 | 업무당 담당자 최대 1명(policies 1장) |
| users → tasks (취소한 사람) | 일대다 | `tasks.cancelled_by` → `users.id` | 업무마다 0~1명 | 취소된 업무에만 |
| users → tasks (규모 바꾼 사람) | 일대다 | `tasks.size_changed_by` → `users.id` | 업무마다 0~1명 | V1.x S2에서 표시 |
| users → password_reset_tokens | 일대다 | `password_reset_tokens.user_id` → `users.id` | 사람 1 : 토큰 0 이상 | 요청마다 1개 |
| login_attempts, password_reset_requests | 관계 없음 | — | — | **이메일 기준**이라 FK가 없어요. 가입하지 않은 이메일도 같은 규칙을 적용해야 해요(policies 4장, F-23) |

- **일대일 관계는 없어요.** `login_attempts`는 이메일마다 1행이라 사용자와 1:1처럼 보이지만, 가입하지 않은 이메일도 저장해야 해서 `users`와 연결하지 않았어요.
- `tasks`와 `users` 사이 선이 네 개인 이유: 업무 하나에 사람 역할(등록자·담당자·취소한 사람·규모 바꾼 사람)이 네 가지이고, 역할마다 **최대 1명**이에요. 그래서 다대다가 아니라 일대다 네 갈래이고 중간 테이블이 필요 없어요. 그 사람이 그 팀의 현재 팀원인지는 서버가 확인해요(E4).

### 3.2 중간 테이블 `team_members`가 필요한 이유

사람과 팀은 **다대다**예요. 한 사람이 여러 팀플에 참여하고(prd 2장), 한 팀에는 여러 사람이 있어요.

| 이유 | 설명 |
|---|---|
| 한 칸에 여러 값을 담을 수 없어요 | `teams`에 멤버 칼럼을 두면 한 칸에 사람 여러 명을 넣어야 하고, `users`에 팀 칼럼을 두면 한 칸에 팀 여러 개를 넣어야 해요. 관계형 DB에서는 '팀–사람' 한 쌍을 한 행으로 따로 저장해야 해요 |
| 관계 자체의 정보를 둘 곳이 필요해요 | 팀장인지(`role`)와 합류 시각(`joined_at`)은 사람의 정보도 팀의 정보도 아닌, **그 사람이 그 팀에서 갖는** 정보예요. 같은 사람이 A팀에서는 팀장, B팀에서는 팀원일 수 있어요(prototype C1) |
| 중복 합류를 DB가 막아요 | `UNIQUE(team_id, user_id)`로 같은 사람이 한 팀에 두 번 들어가지 않아요(F-09) |
| 정책을 행 수로 지켜요 | 팀 인원 10명 = 그 팀의 행 수, 팀장 1명 = `leader_team_id` UNIQUE, 내보내기 = 행 삭제, 접근 권한 = 행이 있는지(policies 1장, 5장) |

---

## 4. 테이블 명세

### 4.1 `users` — 계정
**목적:** 로그인할 사람과 화면에 보여줄 이름을 저장해요. 이름은 이곳에만 있어서 바꾸면 모든 팀에 바로 반영돼요(F-25).

| 칼럼 | 자료형 | 필수 | 기본값 | 설명 |
|---|---|:-:|---|---|
| `id` | BIGINT UNSIGNED AUTO_INCREMENT | ○ | 자동 | PK |
| `email` | VARCHAR(255) | | — | 소문자·공백 제거한 이메일. 운영자가 탈퇴 처리하면 NULL |
| `password_hash` | VARCHAR(100) | | — | BCrypt 해시(원문 저장 금지). 탈퇴 처리하면 NULL |
| `name` | VARCHAR(20) | ○ | — | 1~20자. 탈퇴 처리하면 '탈퇴한 사용자' |
| `token_version` | INT UNSIGNED | ○ | `0` | JWT에 함께 담는 값. 서버가 요청마다 비교하고, 비밀번호 재설정 때 1 올려서 모든 기기의 로그인을 끊어요 |
| `withdrawn_at` | DATETIME(6) | | — | 운영자가 탈퇴 처리한 시각 (policies 8장) |
| `created_at` | DATETIME(6) | ○ | `CURRENT_TIMESTAMP(6)` | 가입 시각 |
| `updated_at` | DATETIME(6) | ○ | `CURRENT_TIMESTAMP(6)` ON UPDATE | |

| 제약 | 내용 |
|---|---|
| PK | `id` |
| UNIQUE | `email` — 같은 이메일은 한 번만 가입(policies 4장). NULL은 여러 개 허용돼서 탈퇴 처리한 행끼리 충돌하지 않아요 |
| CHECK | `withdrawn_at IS NOT NULL OR (email IS NOT NULL AND password_hash IS NOT NULL)` — 탈퇴하지 않은 계정은 이메일과 비밀번호가 꼭 있어요 |

| 작업 | 규칙 |
|---|---|
| 등록 (F-01) | 서버: 이메일 정규화 후 중복 확인(대소문자만 다른 이메일도 거부), 비밀번호 8~64자·영문과 숫자 각 1자 이상, 이름 1~20자. DB: UNIQUE가 동시 가입을 막아요 |
| 수정 | 이름(F-25): 본인만. 비밀번호(F-24): 재설정 링크로만, 바꿀 때 `token_version + 1` |
| 삭제 | 하지 않아요. 탈퇴는 운영자가 `email`·`password_hash` NULL, `name` '탈퇴한 사용자', `withdrawn_at` 기록으로 처리해요(policies 8장). 업무 기록이 이 행을 참조하고 있어서예요 |

**JWT의 한계 (E1):** 로그아웃은 그 기기에 보관한 토큰을 지우는 것으로 처리해요(다른 기기는 유지 — policies 4장과 같아요). 서버에 기록이 남지 않아서, 토큰을 빼앗긴 경우 만료나 비밀번호 재설정 전까지 유효해요. "마지막 사용부터 14일"은 사용할 때마다 만료를 늘린 토큰을 다시 발급해서 지켜요. 토큰 보관 위치와 세부(만료·재발급 주기, 쿠키 속성)는 architecture.md 11장 A6에서 정해요.

### 4.2 `login_attempts` — 로그인 실패 제한
**목적:** 같은 이메일로 5회 연속 실패하면 10분 동안 로그인을 막아요(policies 4장). 가입하지 않은 이메일도 똑같이 적용해서(UI-7) 가입 여부가 드러나지 않게 해요.

| 칼럼 | 자료형 | 필수 | 기본값 | 설명 |
|---|---|:-:|---|---|
| `email` | VARCHAR(255) | ○ | — | PK. 정규화한 이메일 |
| `fail_count` | TINYINT UNSIGNED | ○ | `0` | 연속 실패 횟수 |
| `locked_until` | DATETIME(6) | | — | 이 시각까지 로그인 불가 |
| `updated_at` | DATETIME(6) | ○ | `CURRENT_TIMESTAMP(6)` ON UPDATE | |

| 제약 | 내용 |
|---|---|
| PK | `email` (FK 없음 — 가입 안 된 이메일도 저장) |
| CHECK | `fail_count BETWEEN 0 AND 5` |

| 작업 | 규칙 |
|---|---|
| 실패 | 서버: 행이 없으면 만들고 `fail_count + 1`. 5가 되면 `locked_until = 지금 + 10분` |
| 제한 중 | `locked_until`이 지금보다 뒤면 비밀번호를 확인하지 않고 거부. 지나면 `fail_count`를 0으로 하고 다시 시작 |
| 성공 | 행 삭제 (실패 횟수 초기화) |
| 비밀번호 재설정 (F-24) | 그 이메일의 행 삭제 |

### 4.3 `password_reset_tokens` — 비밀번호 재설정 링크
**목적:** 메일로 보낸 재설정 링크를 30분 동안 1회만 쓸 수 있게 해요(policies 4장).

| 칼럼 | 자료형 | 필수 | 기본값 | 설명 |
|---|---|:-:|---|---|
| `id` | BIGINT UNSIGNED AUTO_INCREMENT | ○ | 자동 | PK |
| `user_id` | BIGINT UNSIGNED | ○ | — | FK → `users.id` |
| `token_hash` | CHAR(64) | ○ | — | 링크 값의 SHA-256 해시(원문은 메일에만) |
| `expires_at` | DATETIME(6) | ○ | — | 만든 시각 + 30분 |
| `used_at` | DATETIME(6) | | — | 사용한 시각. 있으면 다시 쓸 수 없음 |
| `created_at` | DATETIME(6) | ○ | `CURRENT_TIMESTAMP(6)` | |

| 제약 | 내용 |
|---|---|
| PK / FK | `id` / `user_id` → `users.id` |
| UNIQUE | `token_hash` |
| 인덱스 | `user_id` |

| 작업 | 규칙 |
|---|---|
| 등록 (F-23) | 가입된 이메일일 때만 만들고 메일 발송. 가입 안 된 이메일은 만들지 않지만 화면 안내는 같아요 |
| 사용 (F-24) | 서버: `used_at IS NULL AND expires_at > 지금`일 때만. 한 트랜잭션에서 비밀번호 변경, `used_at` 기록, `users.token_version + 1`, 그 이메일의 `login_attempts` 삭제 |
| 삭제 | 하지 않아도 돼요(만료된 행은 정리 작업으로 지울 수 있음) |

### 4.4 `password_reset_requests` — 재설정 요청 횟수
**목적:** 같은 이메일로 1시간에 5회까지만 요청하게 해요(policies 4장). 가입 여부와 관계없이 세야 해서 토큰 테이블과 따로 둬요.

| 칼럼 | 자료형 | 필수 | 기본값 | 설명 |
|---|---|:-:|---|---|
| `id` | BIGINT UNSIGNED AUTO_INCREMENT | ○ | 자동 | PK |
| `email` | VARCHAR(255) | ○ | — | 정규화한 이메일 (FK 없음) |
| `requested_at` | DATETIME(6) | ○ | `CURRENT_TIMESTAMP(6)` | |

| 제약 | 내용 |
|---|---|
| 인덱스 | `(email, requested_at)` — 최근 1시간 개수 세기 |

| 작업 | 규칙 |
|---|---|
| 등록 | 서버: 최근 1시간 행이 5개 이상이면 거부("잠시 뒤에 다시 시도해 주세요"), 아니면 1행 추가 |
| 삭제 | 1시간이 지난 행은 정리 작업으로 지울 수 있어요 |
| 메일 발송 실패 | 이 테이블에 남기지 않고 서버 로그로 남겨 운영자가 확인해요(F-23) |

### 4.5 `teams` — 팀
**목적:** 팀 이름과 최종 마감일을 저장해요.

| 칼럼 | 자료형 | 필수 | 기본값 | 설명 |
|---|---|:-:|---|---|
| `id` | BIGINT UNSIGNED AUTO_INCREMENT | ○ | 자동 | PK |
| `name` | VARCHAR(30) | ○ | — | 1~30자 |
| `deadline` | DATE | ○ | — | 최종 마감일. 지난 날짜도 저장 가능(경고만) |
| `created_at` | DATETIME(6) | ○ | `CURRENT_TIMESTAMP(6)` | 팀을 만든 시각. **마감 눈금자의 왼쪽 끝**(UI-9, prd 7.4) |
| `updated_at` | DATETIME(6) | ○ | `CURRENT_TIMESTAMP(6)` ON UPDATE | |

| 제약 | 내용 |
|---|---|
| PK | `id` |
| CHECK | `CHAR_LENGTH(name) BETWEEN 1 AND 30` |

| 작업 | 규칙 |
|---|---|
| 등록 (F-04) | 한 트랜잭션: `teams` 1행 + `team_members` 1행(만든 사람, `LEADER`) + `invite_codes` 1행. 한 사람이 만들 수 있는 팀 수 상한 없음 |
| 수정 (F-06) | 팀장만(서버). 마감일을 바꿔도 업무 마감일은 그대로 |
| 삭제 | V1에서는 하지 않아요 (팀 삭제는 V1.x S5) |

### 4.6 `team_members` — 팀 참여와 역할
**목적:** 누가 어느 팀의 **현재** 팀원인지, 그 팀의 팀장이 누구인지 저장해요. 행이 있으면 현재 팀원이에요(E3).

| 칼럼 | 자료형 | 필수 | 기본값 | 설명 |
|---|---|:-:|---|---|
| `id` | BIGINT UNSIGNED AUTO_INCREMENT | ○ | 자동 | PK |
| `team_id` | BIGINT UNSIGNED | ○ | — | FK → `teams.id` |
| `user_id` | BIGINT UNSIGNED | ○ | — | FK → `users.id` |
| `role` | VARCHAR(10) | ○ | `'MEMBER'` | `LEADER` 또는 `MEMBER` |
| `joined_at` | DATETIME(6) | ○ | `CURRENT_TIMESTAMP(6)` | 합류 시각 (다시 합류하면 새 시각) |
| `leader_team_id` | BIGINT UNSIGNED, 생성 칼럼 `STORED` | | 자동 | `CASE WHEN role = 'LEADER' THEN team_id END`. 팀장 1명 보장용 (JPA에는 매핑하지 않거나 읽기 전용) |

| 제약 | 내용 |
|---|---|
| PK / FK | `id` / `team_id` → `teams.id`, `user_id` → `users.id` |
| UNIQUE | `(team_id, user_id)` — 같은 사람이 한 팀에 두 번 들어가지 않아요(F-09) |
| UNIQUE | `leader_team_id` — 팀마다 팀장은 1명 (NULL인 팀원 행끼리는 충돌하지 않아요) |
| CHECK | `role IN ('LEADER', 'MEMBER')` |
| 인덱스 | `user_id` — 내 팀 목록(F-05) |

| 작업 | 규칙 |
|---|---|
| 등록: 팀 생성 | 만든 사람을 `LEADER`로 |
| 등록: 합류 (F-09) | 한 트랜잭션: ① 초대 값이 유효한지(`invite_codes.revoked_at IS NULL`) ② 이미 행이 있으면 아무것도 하지 않고 보드로 ③ **팀 행을 잠그고**(`SELECT … FOR UPDATE`) 현재 행 수가 10 미만인지 ④ `MEMBER`로 1행 추가. 동시에 여러 명이 합류해도 11명이 되지 않아요. 예전에 내보내졌던 사람도 새 행으로 들어오고, 업무 기록은 `users`를 참조하므로 그대로 이어져요 |
| 수정 | V1에서는 없음 (팀장 위임은 V1.x S1에서 `role` 변경) |
| 삭제: 내보내기 (F-21) | 팀장만, 자기 자신 불가(서버). 한 트랜잭션: ① 대상이 담당자인 그 팀의 **`status IN ('TODO','DOING')` 업무 — 취소된 업무 포함(E5)** — 의 `assignee_id`를 NULL로 ② `DONE` 업무는 그대로 ③ 멤버 행 삭제 ④ '초대 링크도 새로 만들기'가 켜져 있으면 4.7 재발급. 이후 그 사람의 요청은 행이 없어 404예요 |
| 팀장 행 | 내보낼 수 없고 V1에는 팀 나가기가 없어서 팀장 행은 지워지지 않아요 |

### 4.7 `invite_codes` — 초대 링크
**목적:** 팀의 현재 초대 값과 재발급 전 값을 저장해요. 이전 값을 남겨야 "링크가 바뀌었어요"를 안내할 수 있어요(E7).

| 칼럼 | 자료형 | 필수 | 기본값 | 설명 |
|---|---|:-:|---|---|
| `id` | BIGINT UNSIGNED AUTO_INCREMENT | ○ | 자동 | PK |
| `team_id` | BIGINT UNSIGNED | ○ | — | FK → `teams.id` |
| `code` | VARCHAR(32) | ○ | — | 추측할 수 없는 값(예: 16바이트 난수를 base64url로 22자). 주소 `/invite/{code}`에 들어가요 |
| `created_at` | DATETIME(6) | ○ | `CURRENT_TIMESTAMP(6)` | |
| `revoked_at` | DATETIME(6) | | — | 재발급으로 무효가 된 시각. NULL이면 현재 값 |
| `active_team_id` | BIGINT UNSIGNED, 생성 칼럼 `STORED` | | 자동 | `CASE WHEN revoked_at IS NULL THEN team_id END`. 팀마다 유효한 값 1개 보장용 |

| 제약 | 내용 |
|---|---|
| PK / FK | `id` / `team_id` → `teams.id` |
| UNIQUE | `code` — 모든 팀을 통틀어 겹치지 않아요 |
| UNIQUE | `active_team_id` — 팀마다 유효한 초대 값은 1개 |
| 인덱스 | `team_id` |

| 작업 | 규칙 |
|---|---|
| 등록 | 팀 생성 때 1행. 재발급(F-22)은 팀장만, 한 트랜잭션에서 현재 행에 `revoked_at` 기록 → 새 행 추가 (순서를 지켜야 UNIQUE에 걸리지 않아요) |
| 조회 (F-08) | 값이 없음 → "유효하지 않은 초대 링크예요" / `revoked_at` 있음 → "링크가 바뀌었어요…" / 유효 + 인원 10명 → "팀 인원이 가득 찼어요" / 유효 → 팀 이름만 |
| 수정·삭제 | `revoked_at` 기록 외에는 하지 않아요. 이미 합류한 멤버에게는 영향이 없어요 |

### 4.8 `tasks` — 업무
**목적:** 업무 내용, 담당자, 진행 상태와 함께 V1.x 기능이 쓸 기록(등록자, 완료 시각, 규모 바꾼 사람, 취소 정보)을 저장해요(prd 7.4).

| 칼럼 | 자료형 | 필수 | 기본값 | 설명 |
|---|---|:-:|---|---|
| `id` | BIGINT UNSIGNED AUTO_INCREMENT | ○ | 자동 | PK |
| `team_id` | BIGINT UNSIGNED | ○ | — | FK → `teams.id` |
| `title` | VARCHAR(100) | ○ | — | 1~100자 |
| `description` | VARCHAR(2000) | | — | 2,000자까지 |
| `assignee_id` | BIGINT UNSIGNED | | — | FK → `users.id`. NULL = '담당자 없음'. 업무당 최대 1명 |
| `due_date` | DATE | | — | NULL = '마감일 없음'. 지난 날짜·팀 마감일 이후도 저장 가능(경고만) |
| `size` | VARCHAR(6) | | — | `SMALL`(1) / `MEDIUM`(2) / `LARGE`(3). NULL = 계산은 '중(2)', 화면은 '중(기본값)'(policies 3.5) |
| `size_changed_by` | BIGINT UNSIGNED | | — | FK → `users.id`. 규모를 마지막으로 바꾼 사람 (화면 표시는 V1.x S2) |
| `status` | VARCHAR(5) | ○ | `'TODO'` | `TODO` / `DOING` / `DONE`. 새 업무는 늘 `TODO`(policies 3.1). **취소된 동안에는 직전 상태**가 남아 있어요(E2) |
| `completed_at` | DATETIME(6) | | — | 완료로 바꾼 시각. 완료 해제하면 NULL, 다시 완료하면 새로 기록(policies 3.2) |
| `cancelled_at` | DATETIME(6) | | — | **NULL이 아니면 취소된 업무**(E2) |
| `cancelled_by` | BIGINT UNSIGNED | | — | FK → `users.id`. 취소한 사람 |
| `cancel_reason` | VARCHAR(200) | | — | 취소 사유(선택, 200자까지) |
| `created_by` | BIGINT UNSIGNED | ○ | — | FK → `users.id`. 등록자 (삭제·취소 권한 판단) |
| `created_at` | DATETIME(6) | ○ | `CURRENT_TIMESTAMP(6)` | 등록 시각 (정렬의 '먼저 등록한 순') |
| `updated_at` | DATETIME(6) | ○ | `CURRENT_TIMESTAMP(6)` ON UPDATE | |
| `version` | BIGINT UNSIGNED | ○ | `0` | JPA `@Version`. 동시 편집 감지(policies 3.6) |

| 제약 | 내용 |
|---|---|
| PK | `id` |
| FK | `team_id` → `teams.id` / `assignee_id`, `size_changed_by`, `cancelled_by`, `created_by` → `users.id` |
| CHECK | `CHAR_LENGTH(title) BETWEEN 1 AND 100` |
| CHECK | `status IN ('TODO', 'DOING', 'DONE')` |
| CHECK | `size IS NULL OR size IN ('SMALL', 'MEDIUM', 'LARGE')` |
| CHECK | `(status = 'DONE') = (completed_at IS NOT NULL)` — 완료 업무에만 완료 시각 |
| CHECK | `cancelled_at IS NULL OR status IN ('TODO', 'DOING')` — 완료 업무는 취소할 수 없어요(policies 3.3) |
| CHECK | `(cancelled_at IS NULL) = (cancelled_by IS NULL)` — 취소 시각과 취소한 사람은 함께 |
| CHECK | `cancelled_at IS NOT NULL OR cancel_reason IS NULL` — 사유는 취소된 업무에만 |
| 인덱스 | `(team_id, cancelled_at, status, due_date)` — 보드(취소 안 된 업무를 칸별·마감일순으로), 취소된 업무 목록 |
| 인덱스 | `(team_id, assignee_id)` — 내보내기 때 담당 해제, 멤버별 현황 |
| 인덱스 | `created_by`, `cancelled_by`, `size_changed_by` — FK용 |

| 작업 | 규칙 |
|---|---|
| **조회 공통** | 보드·대시보드·급한 업무·멤버별 수에는 **반드시 `cancelled_at IS NULL`**. 취소된 업무 목록은 `cancelled_at IS NOT NULL`, 최근 취소 순. 업무는 늘 `team_id`와 함께 조회해서 다른 팀 업무는 "없음"과 같게 처리해요 |
| 등록 (F-10) | 팀원 누구나. `status = 'TODO'`, `created_by` = 요청한 사람. 서버: 담당자가 그 팀의 현재 팀원(`team_members`에 행이 있음)인지 확인 |
| 수정 (F-12) | 서버: 취소된 업무 거부 → 완료 업무에서 `assignee_id`·`size`가 **실제로 바뀌면** 팀장만 → 담당자는 현재 팀원만 → `version` 비교. 규모가 바뀌면 `size_changed_by` = 요청한 사람 |
| 상태 변경 (F-14) | 취소된 업무 거부. `TODO ↔ DOING → DONE`은 팀원 누구나, `DONE → TODO/DOING`(완료 해제)은 팀장만. `DONE`이 되면 `completed_at` = 지금, 해제하면 NULL |
| 취소 (F-17) | `status IN ('TODO','DOING')`이고 `cancelled_at IS NULL`일 때만, 등록자·담당자·팀장. `cancelled_at`, `cancelled_by`, `cancel_reason` 기록. **status는 바꾸지 않아요**(직전 상태로 남음) |
| 되돌리기 (F-19) | 등록자·담당자·팀장. `cancelled_at`, `cancelled_by`, `cancel_reason`을 NULL로 → 그대로 남은 status 칸으로 돌아가요 |
| 삭제 (F-16) | 행을 **완전히 삭제**(기록 없음). 미완료·취소된 업무는 등록자·팀장, 완료 업무는 팀장만. 다른 테이블이 업무를 참조하지 않아 함께 지울 것이 없어요 |
| 동시 편집 | 수정·상태 변경·취소·되돌리기·삭제 모두 요청의 `version`과 비교, 다르면 저장하지 않고 409 + 최신 내용(policies 3.6) |
| 내보내기 영향 | 4.6 참고. 완료 업무의 담당자는 남고, 화면은 그 사람이 현재 팀원이 아니면 '(나간 멤버)'로 보여줘요 |

**서버에서 계산하고 저장하지 않는 값:** 지연 N일, D-N, 완료율, 상태별 수, 멤버별 담당·완료 수, '(나간 멤버)' 여부, 규모 기본값 표시, 팀 D-day와 마감 단계, 눈금자 비율(architecture.md 4.2 분석).

---

## 5. 기능별 쓰기 묶음 (한 트랜잭션)

| 기능 | 바뀌는 테이블 | 지킬 것 |
|---|---|---|
| F-01 가입 (+ 초대) | `users` (+ F-09) | 초대 합류가 실패해도 가입은 유지(ui-spec A2) — 가입과 합류를 **다른 트랜잭션**으로 |
| F-04 팀 생성 | `teams`, `team_members`, `invite_codes` | 셋 다 성공하거나 모두 취소 |
| F-09 합류 | `team_members` | 팀 행 잠금 후 인원 확인 |
| F-21 내보내기 | `tasks`(담당 해제), `team_members`(삭제), (`invite_codes`) | 담당 해제 → 행 삭제 → 재발급 순서 |
| F-22 재발급 | `invite_codes` | 이전 값 무효 → 새 값 |
| F-24 비밀번호 재설정 | `users`, `password_reset_tokens`, `login_attempts` | 비밀번호·`token_version`·토큰 사용·실패 기록 삭제를 함께 |
| F-12·F-14·F-16·F-17·F-19 | `tasks` | `version` 비교 |

---

## 6. 프로토타입 가상 데이터를 넣어 보기

`prototype/index.html`의 '캡스톤 디자인 3조'(오늘 = 2026-12-22)를 넣으면 다음과 같아요. 등록자처럼 화면에 보이지 않는 값은 예시로 채웠어요.

**users / team_members**
| users.id | name | team_members (team 1) |
|---|---|---|
| 1 | 김지우 | LEADER |
| 2 | 박서연 | MEMBER |
| 3 | 이도윤 | MEMBER |
| 4 | 최하은 | MEMBER |
| 5 | 정민수 | (행 없음 — 내보내짐) |

**teams:** `(1, '캡스톤 디자인 3조', 2026-12-31, created_at 2026-10-06)` · **invite_codes:** `(team 1, 'k7Qz2mW9xR', revoked_at NULL)`

**tasks**
| title | status | assignee | due_date | size | completed_at | cancelled_at · by · reason |
|---|---|---|---|---|---|---|
| 역할 분담표 | TODO | NULL | 12-19 | SMALL | | |
| 발표 자료 목차 | TODO | 1 | 12-20 | MEDIUM | | |
| 참고 문헌 정리 | TODO | 3 | 12-28 | SMALL | | |
| 설문 문항 작성 | TODO | NULL | NULL | NULL (중 기본값) | | |
| API 명세 정리 | DOING | 2 | 12-23 | LARGE | | |
| 화면 와이어프레임 | DOING | 4 | 12-25 | MEDIUM | | |
| 주제 선정 | DONE | 1 | 12-10 | SMALL | 있음 | |
| 팀 규칙 정하기 | DONE | 2 | 12-12 | SMALL | 있음 | |
| 요구사항 인터뷰 | DONE | **5 (나간 멤버)** | 12-15 | MEDIUM | 있음 | |
| 로고 디자인 | **TODO** (직전 상태) | 4 | — | — | | 12-18 · 4 · '외부 템플릿을 쓰기로 했어요' |
| 경쟁 서비스 조사 | **DOING** (직전 상태) | 2 | — | — | | 12-16 · 1 · NULL |

- 보드(`cancelled_at IS NULL`): TODO 4 / DOING 2 / DONE 3 → 완료율 3 ÷ 9 = 33% (프로토타입과 같음).
- 멤버별 현황(현재 멤버만): 김지우 담당 2·완료 1, 박서연 2·1, 이도윤 1·0, 최하은 1·0, 담당자 없음 2. 정민수의 완료 업무는 완료율에만 들어가요(UI-6).
- 모든 행이 4.8의 CHECK를 지켜요. 정민수를 내보낼 때 그가 담당한 TODO·DOING 업무(취소된 업무 포함)는 NULL이 됐고, 완료 업무만 남았어요(E5).

---

## 7. 다른 문서 반영 내역

이 문서가 전제로 한 내용을 2026-12-23에 관련 문서에 반영했어요.

| 문서 | 반영한 내용 |
|---|---|
| `docs/architecture.md` 2·5·6·7·11장 | 로그인 유지 = JWT(E1, 11장 A1 결정됨). `sessions` 테이블 삭제, `users.token_version` 추가. `team_members`는 행 삭제 방식, `tasks.status` 3가지 + `cancelled_at`(E2·E3) |
| `docs/policies.md` 5장, `docs/features.md` F-21, `docs/prd.md` M11 | 내보낼 때 그 사람이 담당자인 **취소된 업무도** '담당자 없음'으로 바뀜(E5) |
| `docs/prd.md` 7.4 | 팀 생성일(마감 눈금자용) 저장 |
| `docs/policies.md` 4장 | 가입 여부와 관계없이 같은 이메일로 5회 연속 실패하면 10분 제한(UI-7) |
| `docs/policies.md` 2.1 | 팀원도 팀 정보와 멤버 목록 보기(UI-5) — 테이블에는 영향 없음, 권한 표만 |

## 8. 남은 미정 사항

| 미정 사항 | 영향 |
|---|---|
| 팀 정보 수정(F-06)에도 동시 편집 검사를 둘지 | 두기로 하면 `teams.version` 칼럼 추가 (architecture.md 11장 D5) |
| 재설정 링크를 다시 요청했을 때 이전 링크를 무효로 할지 | 정책에 없어서 지금은 각 링크가 30분·1회 규칙만 따라요. 무효로 하려면 새 토큰을 만들 때 이전 토큰에 `used_at`을 기록하면 돼요 |
| JWT 보관 위치와 세부 (만료·재발급 주기, 쿠키 속성) | 테이블 영향 없음 (architecture.md 11장 A6) |

---

## 9. 변경 이력

| 날짜 | 내용 |
|---|---|
| 2026-12-23 | 초안 작성. 테이블 8개 설계. JWT(세션 테이블 없음), 상태 3가지 + 취소 칼럼, 멤버 행 삭제, 사람 칼럼은 users 참조, 내보낼 때 취소된 업무 담당자도 비우기로 결정(E1~E5). 팀장 1명·유효 초대 값 1개를 생성 칼럼 UNIQUE로 보장(E6, E7) |
| 2026-12-23 | 3장을 4장 표의 모든 칼럼을 담은 전체 ERD로 교체하고, 관계 종류(3.1)와 중간 테이블이 필요한 이유(3.2)를 추가. 7장을 반영 내역으로 바꿈 (관련 문서에 E1·E5·UI-5·UI-7·팀 생성일 반영) |
