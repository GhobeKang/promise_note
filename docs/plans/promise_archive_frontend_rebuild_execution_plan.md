# 약속 기록실 모바일 frontend 전면 재구축 실행 계획

- 상태: 실행 승인 대기
- 작성일: 2026-08-03
- 대상: 모바일 frontend, 제품 디자인, QA
- 구현 기준: React Native + TypeScript + Expo
- 패키지 관리: pnpm
- 사용자 시작 방식: 게스트 로컬 우선, 계정 연결은 후속 경계로 분리
- 테스트 방식: Domain·저장소·동기화는 테스트 우선, 화면은 구현 후 검증

## 1. 기준 문서와 적용 원칙

이 계획의 제품·UI 판단 근거는 아래 두 파일뿐이다.

1. `docs/promise_archive_product_system_spec_v1.docx`
   - SHA-256: `A608E8E77FFABE892EAF274BB10C06AF21FF39DBA70044AA9E6B5C6A94FFCF39`
2. `docs/promise_archive_ui_design_spec_v1.docx`
   - SHA-256: `9F3B2605C96D30960A1C741B5FB31634F3D9CC8125CBCC14A27FFB6DD8001B97`

현재 `frontend/`의 구조, 화면, 컴포넌트, 스타일, 테스트는 설계 입력으로 사용하지 않는다. 실행을 시작할 때 기존 `frontend/` 전체를 하나의 스냅샷으로 보관하고, 새 디렉터리를 빈 상태에서 만든다. 일부 코드를 복사하거나 기존 화면을 단계적으로 고치는 방식은 사용하지 않는다.

명세가 충돌할 때는 다음 순서로 판단한다.

1. 제품의 MUST·MUST NOT 및 P0 요구사항
2. 화면별 수용 기준과 금지 요소
3. 단순함, 즉시 시작, 원본 로그 보존 원칙
4. P1, P2, MAY 요구사항

최종 판단 문장은 다음과 같다.

> 행동 전에 더 많이 읽고 정하고 입력하게 만드는 기능은 제거하고, 이미 한 행동을 더 쉽게 시작하고 기록하게 만드는 기능은 채택한다.

## 2. 목표와 완료 결과

새 frontend는 다음 결과를 만족해야 한다.

- Summary, Promises, Create를 서로 다른 route와 상태 소유권으로 분리한다.
- 공용 약속은 Create 진입을 포함해 2탭 이내에 생성한다.
- Promises 카드 한 번 탭으로 Action에 진입한다.
- 시작과 완료는 각각 한 번의 명시적 탭으로 기록한다.
- 생성·시작·완료는 네트워크 응답을 기다리지 않고 로컬 트랜잭션 뒤 즉시 반응한다.
- 중복 탭과 재시도 후에도 Promise, Session, 완료 로그가 중복되지 않는다.
- Summary는 원본 Session에서 계산한 projection만 읽으며 Promise 목록을 화면에서 임의 집계하지 않는다.
- 320dp, 동적 글자 200%, Reduce Motion, VoiceOver/TalkBack 조건에서 핵심 흐름이 유지된다.
- 목표량, 빈도, 요일, 마감, 미완료, 연속일수, 점수, 사진 인증, 경쟁, 캐릭터 성장 요소가 없다.
- 오프라인에서도 생성·시작·완료·열람이 가능하고, 재연결 뒤 생성→시작→완료 순서로 동기화된다.

## 3. 범위 결정

### 3.1 MVP에 포함

- 최대 2페이지이며 항상 건너뛸 수 있는 온보딩
- 게스트 로컬 사용자 생성과 안전한 식별자 보관
- Summary 읽기 전용 대시보드
- 활성 Promise 목록
- 번들 그림 템플릿 6~9개를 이용한 즉시 생성
- 아이콘과 24자 이내 이름만 받는 사용자 정의 Promise
- Action의 idle, active, completed 상태
- 24시간 Session 만료
- Promise별 완료 로그 타임라인
- 이름·그림 변경, 일시정지, 보관, 복구
- 약속별 선택적 단순 알림
- SQLite 기반 로컬 저장소, outbox, Summary projection
- 연결 복구 시 백그라운드 동기화
- 명세에 정의된 최소 분석 이벤트
- 접근성, 모션 축소, 촉각 설정

### 3.2 MVP에서 제외

- target_count, target_amount, due_date, repeat_days, streak_goal 및 같은 의미의 필드
- 오늘 할 일, 미완료, 연체, 달성률, 연속일수
- 루틴 빌더, 단계형 생성, 조건부 자동화
- 타이머 성과, 사진·메모·평점 입력
- AI 판정·추천, 건강 플랫폼 연동
- 경쟁, 순위, 친구 피드, 포인트, 배지, 레벨
- 사용자 그림 업로드
- 로그 수정·삭제 UI와 영구 삭제 기본 노출
- 사용자 지정 순서 변경, 원격 템플릿 운영 UI, 관찰 문구
- backend 서비스, worker, 운영 대시보드의 구현

### 3.3 명세의 열린 항목에 대한 실행 결정

| 항목 | 실행 결정 | 이유 |
|---|---|---|
| 회원 가입 | 게스트 UUID로 즉시 시작하며 계정 연결 인터페이스만 둔다. 로그인 UI는 MVP에 포함하지 않는다. | OD-01 권장값과 시작 장벽 최소화 |
| Action 진입 | 카드 탭은 Action 진입만 수행하고, 큰 시작 버튼으로 의도를 한 번 더 확인한다. | OD-02 권장값과 S-05 상태 명세 |
| Session 만료 | started_at 후 24시간 | OD-03 권장값 |
| 복귀 표식 | 직전 완료 후 7일 이상, 기능 flag 기본값은 비노출 | OD-04 및 P1 우선순위 |
| Summary 카드 | 최근 최대 3개 | OD-05와 UI 상수 |
| 활성 Promise 수 | 12개 권장, 강제 제한 없음, 12개부터 검색 표시 | OD-06과 S-02 |
| 알림 | 기능은 MVP에 포함하되 전체와 개별 Promise 모두 기본 꺼짐 | OD-07, FR-021/022, 알림 정책 |
| 사용자 그림 업로드 | 미지원 | OD-08 |
| 일시정지 복구 | `/archive` 안에 `잠시 쉼`과 `보관됨`을 별도 섹션으로 제공한다. | paused 상태를 복구할 경로가 필요하며 새 route 추가를 피함 |
| 데이터 내보내기 | 계약과 capability만 정의하고 backend 지원 전에는 row를 숨긴다. | FR-027은 P1이지만 출시 단계 표에서는 Post-MVP |
| 계정 삭제 | 계정 연결과 서버 삭제 정책이 제공될 때만 노출한다. 게스트 MVP에는 노출하지 않는다. | 법적 정책과 실제 수행 가능성 일치 |
| 원격 동기화 | API URL과 유효한 인증 토큰이 모두 있을 때만 활성화한다. 그 외에는 완전한 로컬 앱으로 동작한다. | 사용자 데이터 소유권과 인증 요구를 지키면서 게스트 시작 지원 |

## 4. 목표 구조

### 4.1 계층

```text
Route Screen
    ↓ user intent
ViewModel / Controller
    ↓ domain command
Domain Policy
    ↓ repository port
Local Repository ──→ SQLite transaction ──→ immediate UI state
    ↓ outbox
Sync Engine ──→ typed /v1 API ──→ reconciliation
    ↓
Summary Projection / Query Cache
```

의존 방향은 화면에서 Domain 쪽으로만 향한다. Screen은 SQLite와 HTTP를 직접 호출하지 않고, Domain은 Expo와 React Native API를 알지 못한다. Sync Engine은 사용자 문구를 결정하지 않는다.

### 4.2 디렉터리

```text
frontend/
├─ app/                         # Expo Router의 얇은 route 파일
├─ src/
│  ├─ design_system/
│  │  ├─ tokens/
│  │  ├─ primitives/
│  │  ├─ feedback/
│  │  └─ navigation/
│  ├─ features/
│  │  ├─ onboarding/
│  │  ├─ summary/
│  │  ├─ promises/
│  │  ├─ create_promise/
│  │  ├─ action/
│  │  ├─ promise_log/
│  │  ├─ promise_edit/
│  │  ├─ settings/
│  │  └─ archive/
│  ├─ domain/
│  │  ├─ entities/
│  │  ├─ policies/
│  │  └─ ports/
│  ├─ infrastructure/
│  │  ├─ database/
│  │  ├─ repositories/
│  │  ├─ sync/
│  │  ├─ api/
│  │  ├─ identity/
│  │  ├─ notifications/
│  │  └─ analytics/
│  ├─ assets/pictograms/
│  └─ shared/
├─ DESIGN.md
├─ app.config.ts
├─ package.json
└─ tsconfig.json
```

Route 파일에는 파라미터 해석과 Screen 연결만 둔다. 컴포넌트는 목적별 feature 또는 design_system 아래에 둔다. 프로젝트 소유 변수·일반 함수·props는 `snake_case`, 컴포넌트와 class는 `PascalCase`, custom hook은 `useCamelCase`를 사용한다.

### 4.3 Route

| Route | 화면 | 하단 내비게이션 |
|---|---|---|
| `/summary` | S-01 Summary | 표시 |
| `/promises` | S-02 Promises | 표시 |
| `/create` | S-03 Create | 표시 |
| `/create/custom` | S-04 Custom Promise | 숨김 |
| `/promise/:id/action` | S-05 Action + S-06 overlay | 숨김 |
| `/promise/:id/log` | S-07 Promise Log | 숨김 |
| `/promise/:id/edit` | S-08 bottom sheet route | 숨김 |
| `/settings` | S-09 Settings | 숨김 |
| `/archive` | paused·archived 관리 | 숨김 |

기본 진입은 온보딩 완료 여부에 따라 온보딩 또는 `/summary`다. Action 딥링크에서 Promise를 찾지 못하면 중립 안내 후 `/promises`로 복귀한다.

## 5. 디자인 시스템 고정값

구현 전에 `frontend/DESIGN.md`를 먼저 만들고 아래 토큰을 단일 원본으로 둔다.

### 5.1 색상

| Token | 값 | 역할 |
|---|---|---|
| `color_bg` | `#F7F3E8` | 앱 배경 |
| `color_surface` | `#FFFDF8` | 카드와 sheet |
| `color_primary` | `#1F493A` | 주요 그림과 행동 |
| `color_primary_soft` | `#E8F0EA` | 그림 배경과 선택 |
| `color_accent` | `#D06B4E` | 완료 표식과 선택 강조 |
| `color_accent_soft` | `#F8E8E2` | 확인과 선택 배경 |
| `color_ink` | `#22302A` | 본문과 제목 |
| `color_muted` | `#5B6861` | 보조 라벨 |
| `color_line` | `#D9DED9` | 경계와 기록 없는 점 |

색은 단독 상태 신호로 사용하지 않는다. 빨강으로 공백·만료·미실행을 표현하지 않는다. 진한 그림자와 순백 전체 배경을 사용하지 않는다.

### 5.2 공간·크기·타입

- 기준 frame: 390×844dp, Android 검수 360×800dp, 최소 폭 320dp
- content inset: 20dp
- grid: 8dp
- 핵심 touch target: 최소 48×48dp, 인접 target 간격 최소 8dp
- top app bar: 56dp
- bottom navigation: 72dp + safe area
- PromiseCard: 권장 160×176dp, radius 24dp
- PrimaryCircleAction: 96dp
- 대표 pictogram: 144~180dp
- 타입: Display 32/40, Title 24/32, Section 18/26, Body 16/24, Label 14/20, Caption 12/18, Micro 11/16sp
- 카드 label: 최대 2줄, 시각 표시는 24자 뒤 말줄임, 접근성 이름은 전체 읽기

### 5.3 공통 컴포넌트

`AppShell`, `TopAppBar`, `BottomNavigation`, `Pictogram`, `PromiseCard`, `SummaryStamp`, `ActivityDots`, `PrimaryCircleAction`, `NeutralToast`, `SyncBadge`, `ConfirmSheet`, `EmptyState`를 공통 계약으로 먼저 정의한다.

각 interactive component는 `default`, `pressed`, `focus`, `disabled`, `loading` 상태와 accessibility role·label 기본값을 가진다. pressed 반응은 100ms 안에 시작하고, focus ring은 3dp다.

## 6. Domain·데이터·동기화 설계

### 6.1 핵심 상태

```text
Promise: active ──pause──> paused ──resume──> active
    │                                  │
    └────────archive──────────────────> archived
                         restore ─────> active

Session: started ──complete──> completed
            └────24h────────> expired
```

- 사용자·Promise별 active Session은 최대 1개다.
- expired는 실패가 아니며 Summary와 실패 UI에 노출하지 않는다.
- archived Promise도 시작 시점이 active였던 오프라인 완료는 수용한다.
- 보관과 복구는 Promise id와 과거 Session을 보존한다.

### 6.2 SQLite v1

최소 테이블은 다음과 같다.

- `local_identity`: guest_user_id, timezone, locale, created_at
- `promise_templates`: id, icon_key, label, asset_version, status, source
- `promises`: id, user_id, template_id, label, icon_key, status, created_at, updated_at, version, sync_state
- `sessions`: id, promise_id, user_id, status, started_at, completed_at, expired_at, source, device_id, client_event_id, event_timezone, sync_state
- `sync_events`: id, client_event_id, event_type, aggregate_id, payload, client_created_at, attempt_count, next_attempt_at, last_error
- `reminders`: id, promise_id, local_time, enabled, timezone
- `summary_projection`: user_id, lifetime_count, recent_log_days_json, promise_cards_json, calculated_at, stale
- `audit_events`: id, user_id, action, target_id, created_at
- `preferences`: key, value, updated_at
- `schema_migrations`: version, applied_at

필수 제약은 다음과 같다.

- `sync_events.client_event_id` unique
- `sessions.client_event_id` unique
- started 상태에 대한 사용자·Promise별 partial unique index
- Promise와 Session의 사용자 소유권 조회 index
- completed_at과 Promise별 log pagination index
- target, due, recurrence, streak 의미의 column 금지

모든 원본 시간은 UTC ISO-8601로 저장하고 이벤트 당시 timezone을 함께 저장한다. 과거 날짜는 현재 timezone 변경에 맞춰 재작성하지 않는다.

### 6.3 로컬 명령 순서

1. 첫 탭에서 `client_event_id`를 만든다.
2. Domain 정책으로 전이를 검증한다.
3. 원본 row와 `sync_events`를 같은 SQLite transaction에 저장한다.
4. transaction 성공 즉시 UI state와 Summary local projection을 갱신한다.
5. motion·haptic을 실행한다.
6. Sync Engine이 background에서 전송한다.

서버 응답은 로컬 성공 피드백을 막지 않는다. transaction 실패만 해당 명령의 성공 처리를 중단한다.

### 6.4 Sync Engine

- 이벤트 의존 순서: `PromiseCreated → SessionStarted → SessionCompleted`
- batch 결과는 항목별 성공·실패로 처리하고 성공 항목만 제거한다.
- 동일 이벤트는 최초 생성한 idempotency key를 모든 retry에서 재사용한다.
- 최초 요청 뒤 자동 재시도는 최대 2회다.
- 429와 5xx는 persisted exponential backoff를 사용한다.
- 400은 재시도하지 않고 최소 필드 오류로 변환한다.
- 401은 토큰 갱신을 한 번 시도하고 실패하면 remote sync를 멈추되 로컬 사용은 유지한다.
- 404는 목록을 재조회해 소유 상태를 정리한다.
- 409는 서버 version을 재조회해 명세의 충돌 정책을 적용한다.
- 큐는 최소 1,000건 또는 7일을 보존하고 자동 삭제하지 않는다.
- 여러 기기 동시 시작은 서버가 먼저 수용한 active Session을 canonical로 삼고, 나머지 시작은 중복 로그로 합치지 않고 conflict 상태로 보존한다.

### 6.5 Summary projection

- completed Session만 `lifetime_count`에 포함한다.
- 같은 local date의 여러 완료는 `recent_days`의 표식 하나로 축약할 수 있다.
- archived Promise의 과거 완료도 누적에 포함한다.
- active card에는 archived·paused Promise를 포함하지 않는다.
- 최근 카드 최대 3개다.
- 캐시가 있으면 300ms 안에 표시하고, stale 상태로 조용히 재검증한다.
- projection은 원본 Session 전체에서 재생성 가능해야 한다.

## 7. 화면별 구현 계약

### 7.1 Summary

- `SummaryStamp`, 7×4 `ActivityDots`, 최근 Promise 최대 3개만 배치한다.
- 최근 카드 탭은 Log로 이동한다.
- 설정 아이콘만 보조 action으로 둔다.
- 빈 상태는 그림과 `첫 약속` 라벨, Create 탭 안내만 제공한다.
- 생성 CTA, 시작 버튼, 전체 목록, 미완료, 목표, 달성률, 연속일수를 금지한다.

### 7.2 Promises

- 기본 2열, 320dp 또는 글자 200%에서 1열이다.
- 카드 전체 탭은 Action으로 이동한다.
- active Session은 3dp 테두리와 형태 표식으로 표시한다.
- 검색은 active Promise 12개 이상에서만 표시한다.
- paused와 archived는 기본 목록에서 제외한다.
- 빈 상태에서만 Create CTA 하나를 허용한다.

### 7.3 Create·Custom

- 한 화면에 번들 template 6~9개와 `내 행동` 카드를 표시한다.
- 공용 template 탭은 즉시 optimistic create 후 Promises로 이동한다.
- 같은 template_id가 있으면 `하나 더`와 `취소`만 있는 confirm sheet를 표시한다.
- Custom은 최대 20개 아이콘, icon_key, 단일 label만 받는다.
- label은 trim 후 1~24자이며 동일 이름은 허용한다.
- 생성 중 알림, 분량, 빈도, 요일, 카테고리 단계를 표시하지 않는다.

### 7.4 Action·Completion

- idle, active, completed, archived UI mode만 둔다.
- idle은 시작, active는 완료를 수행하는 96dp 원형 action 하나만 가진다.
- started·completed 원본은 UI 전환 전에 로컬 저장한다.
- 뒤로 가기와 background 이동은 active Session을 취소하지 않는다.
- 완료 피드백은 `기록했어요`와 단일 도장/잎 표식이며 기준값 500ms 후 Promises로 복귀한다.
- Reduce Motion에서는 완료 전환을 200ms fade로 대체한다.
- 타이머, 수량, 통계, 추가 입력, 공유, 점수, 폭죽을 금지한다.

### 7.5 Log·Edit·Settings·Archive

- Log는 완료 Session만 월별 세로 타임라인으로 표시하며 빈 날짜를 만들지 않는다.
- cursor pagination은 하단 600dp 전 prefetch하고 실패 시 기존 로그를 유지한다.
- Edit는 이름, 그림, 선택 알림, 일시정지, 보관만 제공한다.
- active Session 상태에서 보관하면 해당 Session을 expired로 전이한다.
- Settings는 알림, 접근성, 보관함, capability가 있는 데이터·계정 기능만 분리된 row로 제공한다.
- Archive는 `잠시 쉼`과 `보관됨`을 분리하고 active 복원 시 Promises와 Summary cache를 invalidate한다.
- 영구 삭제와 로그 초기화를 기본 노출하지 않는다.

## 8. 실행 단계

각 단계는 앞 단계의 종료 조건을 통과한 뒤 진행한다. 단계별 자동 검증은 최초 실행과 최대 2회의 재시도만 허용하며, 응답이 없는 검증은 로그와 원인을 남기고 다음 독립 단계로 넘어간다. 필수 gate가 미확인인 상태는 완료가 아니라 `검증 미완료`로 분류한다.

| 단계 | 작업 | 선행 | 주요 산출물 | 종료 조건 |
|---|---|---|---|---|
| 0 | 기존 frontend 격리 | 없음 | 보관 스냅샷, 경로·hash manifest | 기존 frontend가 보관되고 새 frontend가 빈 경로에서 시작 |
| 1 | 프로젝트 bootstrap | 0 | Expo TypeScript 앱, pnpm lock, lint/typecheck/build 명령 | 빈 shell이 iOS/Android/Web target에서 typecheck와 bundle 수행 |
| 2 | DESIGN.md와 design_system | 1 | token, 공통 컴포넌트, pictogram 계약 | hardcoded token 검사와 공통 상태/a11y 검사 통과 |
| 3 | Domain 정책 | 1 | entity, transition, port | Promise/Session 전이와 금지 필드 테스트 통과 |
| 4 | SQLite와 repository | 3 | migration v1, repository adapter | transaction, unique constraint, restart 복원 검증 통과 |
| 5 | identity·API·sync | 4 | guest identity, typed client, outbox worker | offline ordering, idempotency, retry 상한 검증 통과 |
| 6 | app shell·route·onboarding | 2, 4 | route tree, 3-tab nav, onboarding | route 책임과 nav 표시 규칙 통과 |
| 7 | Summary | 2, 4, 6 | S-01과 local projection | 300ms cache, 최대 3 cards, 금지 요소 검사 통과 |
| 8 | Promises·Create·Custom | 2, 4, 6 | S-02~S-04 | 생성 2탭, Action 진입 1탭, duplicate 방지 통과 |
| 9 | Action·Completion | 3, 4, 5, 8 | S-05~S-06 | offline complete, 5회 탭 1로그, 100ms 반응 통과 |
| 10 | Log·Edit·Settings·Archive | 4, 5, 9 | S-07~S-09와 archive | 보관 로그 보존, pause/archive 복구, pagination 통과 |
| 11 | reminder·analytics·privacy | 5, 10 | local notification, event sink, flags | 기본 off, label 미전송, permission 반복 금지 통과 |
| 12 | 통합 QA와 출시 gate | 전체 | 검증 로그, screenshots, 이슈 목록 | 모든 필수 gate가 통과하거나 명시적 blocker로 기록 |

### 단계 0 — 기존 frontend 격리

1. 실행 시점의 `frontend/` 절대 경로와 저장소 root를 확인한다.
2. `review/retired/2026-08-03/frontend-legacy-<timestamp>/`가 root 내부이며 비어 있는 새 경로인지 확인한다.
3. 기존 `frontend/`를 통째로 이동한다. 내부 파일을 선별하거나 수정하지 않는다.
4. 상대 경로, 크기, SHA-256을 기록한 manifest를 만든다.
5. 새 `frontend/`를 만들고 보관본을 import·copy하지 못하도록 정적 검색 규칙을 둔다.

### 단계 1~5 — 기반과 데이터 안전성

1. Expo Router 기반 TypeScript shell과 pnpm 명령을 고정한다.
2. lint warning을 error로 처리하고 TypeScript strict mode를 활성화한다.
3. `DESIGN.md`와 code token의 키가 일치하는지 검사한다.
4. Domain 테스트에서 모든 합법·불법 전이를 먼저 고정한다.
5. migration은 빈 DB, v1 재실행, 중단 후 재시작을 검증한다.
6. create/start/complete 각각에서 원본과 outbox가 단일 transaction인지 검증한다.
7. 앱 종료·재시작 뒤 active Session과 완료 로그가 복원되는지 확인한다.
8. 네트워크 없음, 부분 성공, 401, 409, 429, 5xx를 transport fake로 검증한다.

### 단계 6~11 — 화면과 기능

1. Route Screen은 ViewModel state와 intent만 사용한다.
2. 공통 loading, empty, stale, offline, fatal 우선순위를 모든 화면에 적용한다.
3. 정상 content가 있으면 오류가 화면 전체를 가리지 않게 한다.
4. 사용자 지정 label은 analytics payload, log message, remote template 후보에 포함하지 않는다.
5. motion과 haptic은 preference와 OS 설정을 함께 존중한다.
6. 각 화면 구현 직후 320dp·390dp·440dp, 글자 100%·200%, light theme를 캡처한다.
7. screen reader focus는 화면 진입 시 제목 또는 대표 action으로 이동한다.

## 9. 검증 계획

### 9.1 자동 검증

- `pnpm lint`: warning 0
- `pnpm typecheck`: error 0
- `pnpm check:unused`: 사용하지 않는 source·dependency 0
- Expo configuration 검증
- Android와 iOS bundle 생성 검증
- Domain transition과 Summary projection 테스트
- SQLite migration·constraint·restart 테스트
- Sync ordering·partial success·retry limit·idempotency 테스트
- route와 화면 금지 요소 정적 검사

작업 중 만든 test 파일과 fixture는 검증 로그를 확보한 뒤 삭제한다. 재현 가능한 명령, seed, 결과는 `review/evidence/frontend-rebuild/2026-08-03/`에 남긴다. 제품 source 안에 임시 test 파일을 남기지 않는다.

### 9.2 필수 E2E

1. 빈 게스트에서 독서 그림 선택 → Promise 1건, 추가 설정 폼 없음
2. 독서 카드 → 시작 → 완료 → Session 1건 completed, Summary +1
3. 완료 직전 network 차단 → 성공 UI 유지, 재연결 뒤 서버 1건
4. 완료 버튼 5회 탭 → 로그 1건
5. 보관 → active card 제외, lifetime_count 유지
6. 7일 공백 뒤 완료 → 일반 완료 흐름, 실패 문구 없음
7. 200% 글자 → 잘림과 가로 scroll 없이 핵심 action 가능
8. screen reader → 탭·카드·시작·완료 목적과 상태를 정확히 읽음
9. Reduce Motion → 이동·scale이 fade로 교체
10. 다른 timezone에서 완료 → 사건 당시 timezone 날짜 표식에 반영
11. 앱 종료·재시작 → active Session 복원
12. template/create/start/complete 부분 성공 → 큐 순서와 원본 보존

### 9.3 시각·접근성 검수

- Summary에 CTA·시작·전체 목록·달성 관련 문구가 없는지 확인한다.
- Promises에 체크박스·마감·목표 progress가 없는지 확인한다.
- Create에 빈도·분량·요일·알림 form이 없는지 확인한다.
- Completion에 점수·공유·추가 입력이 없는지 확인한다.
- Log에 빈 날짜·실패 날짜·목표선이 없는지 확인한다.
- 색을 제거해도 active, selected, logged 상태가 구분되는지 확인한다.
- 모든 touch target 48dp 이상, target 간 8dp 이상인지 확인한다.
- `ActivityDots`가 28개 focus item이 아니라 한 문장으로 읽히는지 확인한다.
- 의미 pictogram은 label을, 장식 pictogram은 accessibility tree 제외를 적용한다.
- 대표 template 9개의 무라벨 5초 인지율 80%, 라벨 포함 과업 성공률 95%를 사용자 검수 목표로 둔다.

### 9.4 성능·신뢰성 gate

| 항목 | 통과 기준 | frontend에서 확인할 수 없는 부분 |
|---|---|---|
| Cached Summary | 첫 표시 300ms 이하 | 없음 |
| Completion feedback | 100ms 안에 반응 시작 | 없음 |
| Completion return | 600ms 이내, 기준 500ms | 없음 |
| 중복 로그 | 로컬·transport 검증 0건 | 실제 server idempotency는 backend 확인 필요 |
| Offline queue | 1,000건 또는 7일 보존 | 없음 |
| Asset | bundle 10MB 이하, fallback 동작 | 원격 asset 운영은 backend/ops 필요 |
| Summary API | P95 1.5초 이하 | 실제 배포 API와 관측 시스템 필요 |
| Projection lag | 정상 10초 미만 | backend worker와 운영 dashboard 필요 |

frontend만으로 확인할 수 없는 기준은 성공으로 가정하지 않는다. 별도 책임자의 측정값이 없으면 `외부 검증 대기`로 기록하되 로컬 앱 출시 품질과 분리한다.

## 10. Feature flag와 출시 순서

| Flag | Alpha | Beta | MVP |
|---|---:|---:|---:|
| `remote_templates` | off | off | backend 준비 시 on |
| `summary_return_marker` | off | 실험 가능 | 결정값에 따라 on |
| `optional_reminder` | off | 검증 | on, 개별 기본 off |
| `custom_promise` | off | on | on |
| `insight_copy` | off | off | off |

- Alpha: 번들 template 6개, 생성·목록·시작·완료·Summary, offline과 중복 방지
- Beta: custom, Log, pause/archive, 접근성, device QA
- MVP: 선택 알림, remote capability 연결, 개인정보 검토, store 준비

중복 로그나 로그 손실이 한 건이라도 확인되면 새 UI 기능보다 기록 안전성을 우선해 해당 기능을 끈다. Summary만 실패하면 원본 Session을 유지한 채 cache mode로 전환한다. 원격 pictogram 실패 시 bundle asset으로 즉시 전환한다.

## 11. 커밋 단위

각 단계는 독립 검토가 가능한 단위로 커밋한다. 커밋 메시지는 `[2026-08-03]` 머릿말을 사용한다.

1. `[2026-08-03] frontend 기존 결과물 검토 보관 및 신규 앱 기반 구성`
2. `[2026-08-03] frontend 디자인 시스템과 접근성 기본 컴포넌트 추가`
3. `[2026-08-03] Promise Session 도메인 상태 전이 추가`
4. `[2026-08-03] 로컬 저장소와 오프라인 이벤트 큐 추가`
5. `[2026-08-03] 게스트 식별과 멱등 동기화 엔진 추가`
6. `[2026-08-03] 모바일 route shell과 온보딩 추가`
7. `[2026-08-03] Summary 읽기 전용 화면 추가`
8. `[2026-08-03] 약속 목록과 즉시 생성 흐름 추가`
9. `[2026-08-03] 행동 시작 완료와 로컬 기록 흐름 추가`
10. `[2026-08-03] 기록 관리 설정 보관함 기능 추가`
11. `[2026-08-03] 선택 알림 분석 개인정보 경계 추가`
12. `[2026-08-03] 모바일 접근성 오프라인 통합 검증 보완`

실제 실행 날짜가 다르면 머릿말 날짜도 실제 날짜로 바꾼다. 사용자 요청 없이 push나 PR 생성은 하지 않는다.

## 12. 최종 완료 정의

다음 항목이 모두 충족되어야 frontend 재구축을 완료로 선언한다.

- 기존 frontend 보관본과 SHA-256 manifest가 존재한다.
- 새 frontend에서 기존 source를 import·copy한 흔적이 없다.
- P0 요구사항과 필수 E2E가 모두 통과한다.
- lint warning, type error, unused production file이 없다.
- 생성·시작·완료가 offline에서 작동하고 재연결 뒤 중복 없이 정리된다.
- Session 원본과 Summary projection이 분리되어 있으며 projection 재생성이 가능하다.
- 금지 schema field와 금지 UI 요소가 없다.
- 320dp, 200% 글자, Reduce Motion, screen reader 검수 결과가 있다.
- 모든 핵심 pictogram에 짧은 라벨과 정확한 접근성 이름이 있다.
- 임시 test·fixture 파일이 삭제되고 검증 evidence만 남는다.
- backend 의존 검증은 실제 측정 완료 또는 `외부 검증 대기`로 구분돼 있다.
- 사용자에게 변경 범위, 검증 결과, 남은 외부 의존성을 전달하고 최종 확인을 받는다.
