# Promise Archive MVP 계획 승인 초안

- 상태: 2026-07-23 승인 완료; 표준 계획 초안 `.omo/drafts/promise-archive-mvp-coding.md`로 승계
- intent: clear
- review_required: false
- 기준 문서: `docs/PROMISE_ARCHIVE_CONCEPT.md`
- 저장소 상태: greenfield. 기준 문서 외 애플리케이션·설정·테스트 파일 없음
- 산출 범위: 코딩 계획과 디자인/아키텍처 결정. 제품 코드는 아직 작성하지 않음

## 1. 제품 잠금

Promise Archive는 연속 기록이나 보상을 쌓는 습관 게임이 아니다. 사용자가 부담이 있는 날에도 최소 행동으로 시작하고, 그 사실을 다시 꺼내 볼 수 있는 개인 증거 기록실이다.

핵심 세로 흐름:

1. 이메일 OTP 로그인
2. 목표 카테고리 선택 또는 개인 카테고리 생성
3. 추천 행동 검색 또는 개인 행동 생성
4. 최소 행동·보통 행동·주/대체 시작 기회·기록 방식·14일 시험 설정
5. 홈에서 예정 또는 자발적으로 시작
6. 최소 행동 완료 즉시 약속 1회로 기록
7. `여기서 마치기` 또는 `더 이어가기`를 같은 위계로 선택
8. 기록·관찰 문장 확인
9. 14일 후 유지·축소·기회 이동·보관 검토

제품 규칙:

- `작게 지킴`과 `더 이어감`은 실행 결과다.
- `자발적 시작`, `옮겨서 지킴`, `다시 시작함`은 시작 맥락이다.
- 이어가기는 약속 횟수를 추가하지 않는다.
- 누적 횟수는 카운터가 아니라 `minimum_completed_at`이 있는 실행 기록에서 파생한다.
- 사진 업로드나 기록 저장 실패는 이미 완료한 최소 행동을 취소하지 않는다.
- 카테고리와 루틴은 삭제 대신 보관하며 과거 기록을 유지한다.
- 계산 가능한 정기 시작 기회를 놓친 뒤 다시 실행한 경우만 `다시 시작함`으로 파생한다. 자유·상황형 루틴에는 임의의 7일 기준을 만들지 않는다.
- 14일 시험은 사용자가 저장 카드에서 `이 약속으로 시작하기`를 누른 시점부터 시작한다.
- 한 사용자에게 활성 실행은 한 번에 하나만 허용하고 재진입 시 재개 또는 최소 행동 전 취소를 제공한다.

## 2. 시스템 경계

```text
React + Vite + Capacitor
├─ Supabase Auth: 이메일 6자리 OTP
├─ Supabase private Storage: 사진 증거 직접 업로드
└─ FastAPI /api/v1
   ├─ Supabase JWT를 JWKS로 검증
   ├─ 사용자 access token만 요청별 전달
   └─ Supabase Data API의 api 스키마 호출
      ├─ api: 노출된 security-invoker 함수·뷰
      └─ app_private: 비노출 테이블 + RLS + 제약조건
```

경계 원칙:

- 앱 런타임과 일반 사용자 FastAPI 경로에 `service_role`/secret key를 두지 않는다.
- React는 도메인 테이블에 직접 접근하지 않는다.
- Data API의 노출 스키마는 `api`로 한정한다.
- `app_private` 테이블은 명시적 최소 `GRANT`, RLS, 사용자 소유 정책을 적용한다.
- `api` 함수는 `SECURITY INVOKER`가 기본이며 실행 상태 전이·리뷰 적용을 한 트랜잭션으로 처리한다.
- FastAPI는 전역 클라이언트의 Authorization을 변경하지 않고 요청별 헤더로 사용자 토큰을 전달한다.
- refresh token은 FastAPI에 전달하거나 저장하지 않는다.

## 3. SQL 구성

Supabase CLI migration SQL로 빈 DB를 재현하며 원격 프로젝트에는 자동 적용하지 않는다.

필요 테이블:

1. `profiles`
2. `category_templates`
3. `goal_categories`
4. `action_templates`
5. `personal_actions`
6. `routines`
7. `routine_opportunities`
8. `promise_executions`
9. `execution_evidence`
10. `routine_reviews`

설계 원칙:

- 공용 추천 템플릿과 개인 행동은 테이블을 분리해 사용자가 공용 항목으로 자신을 승격할 수 없게 한다.
- `routines`와 `promise_executions`에는 당시 최소/보통 행동, 기록 방식, 시작 기회 라벨·timezone 스냅샷을 저장한다.
- `routine_reviews`에는 조정 전·후 스냅샷을 저장해 과거 의미를 보존한다.
- 사용자 소유 자식 테이블에는 `user_id`와 복합 FK를 두어 부모 소유권 불일치를 차단한다.
- 모든 FK와 RLS 조건 열에 필요한 인덱스를 둔다.
- 진행 중 실행은 partial unique index와 idempotency key로 중복을 막는다.
- 실행 증거는 주 방식 `photo | timer | number | one_line | simple_confirm` 중 하나와 선택적 한 줄 메모 하나를 허용한다. `one_line`은 메모가 필수이며 타입별 열과 CHECK를 둔다.
- JPEG/PNG/WebP 입력은 EXIF를 제거하며 JPEG로 정규화한 뒤 private bucket `promise-evidence`의 `{user_id}/{execution_id}/{object_uuid}.jpg`에 저장한다.
- 사용자 삭제 UI는 MVP에서 제외한다. 보관만 제공한다.

## 4. API와 상태 전이

FastAPI 후보:

- `GET /api/v1/health`
- `GET /api/v1/home`
- 카테고리·행동 검색/생성
- 루틴 생성·조회·수정·보관·복원
- `POST /api/v1/routines/{routine_id}/executions`
- `POST /api/v1/executions/{execution_id}/minimum-complete`
- `POST /api/v1/executions/{execution_id}/finish`
- 실행 취소·증거 연결
- 기록/인사이트 조회
- 검토 대상 조회와 14일 검토 적용

실행 상태:

```text
started
├─ abandoned
└─ minimum_completed
   ├─ finished_small
   └─ finished_continued
```

모든 mutation은 클라이언트 생성 command UUID를 받아 멱등 처리한다. 최소 행동 완료와 증거 저장은 분리한다.

## 5. 클라이언트와 화면

기술:

- React, Vite, JavaScript/JSX
- Capacitor 8, Android/iOS 네이티브 셸
- React Router, TanStack Query, React Hook Form, Zod
- CSS Modules + semantic CSS tokens
- Supabase JS는 Auth와 Storage에만 사용
- Capacitor Camera, Haptics, Preferences, App
- Redux, Tailwind, 범용 UI 프레임워크는 사용하지 않음

탐색:

- 하단 3탭: `홈`, `약속`, `기록`
- 계정·로그아웃·개인정보 안내는 상단 프로필 메뉴
- 14일 검토는 별도 탭이 아니라 홈과 약속 상세의 `검토할 약속` 카드

주요 화면:

- OTP 로그인
- 첫 약속 온보딩
- 홈: 누적 증거, 오늘의 약속, 지금 시작 가능한 약속
- 카테고리/행동 검색과 개인 행동 생성
- 4단계 루틴 설계
- 집중 실행 및 앱 종료 후 재개
- 최소 완료 뒤 종료/이어가기 선택
- 5개 기록 방식
- 약속 목록·상세·보관함
- 기록/얇은 인사이트
- 14일 검토
- 네트워크·권한·빈 상태·재시도 상태

온라인 우선으로 운영하되 루틴 작성 초안, 진행 중 실행, 미전송 완료 command만 로컬 복구한다. 전체 오프라인 CRUD·충돌 해결은 제외한다.

## 6. 디자인 잠금

### 콘셉트

`Warm Evidence Archive / 따뜻한 증거 기록실`

햇빛이 닿는 종이 기록철처럼 따뜻하지만 축하 행사나 보상 게임처럼 보이지 않는 개인 기록실이다. 한지·문서철을 연상시키는 무광 표면, 1px 링과 구분선, 큰 누적 숫자, 짧은 관찰 문장을 사용한다. 캐릭터는 원본 정적 4컷이며 기록을 보조할 뿐 성장·실망·보상을 표현하지 않는다.

### 글꼴

- MaruBuri SemiBold 600: 화면 제목 28–34px
- MaruBuri Regular 400: 관찰 문장 20–22px
- Pretendard 700: 누적 숫자 48–56px, tabular numerals
- Pretendard 600/500/400: 섹션, 버튼·라벨, 본문 16px
- 두 글꼴은 로컬 WOFF2로 번들하고 실제 사용하는 굵기만 포함한다.

### 색상

| 의미 | 값 |
|---|---|
| canvas | `#F7F2E8` |
| surface | `#FFFDF8` |
| primary text | `#26221E` |
| secondary text | `#61594F` |
| muted text | `#746A5F` |
| terracotta accent | `#9A4A32` |
| accent soft | `#F0DDD3` |
| decorative ring | `#D3C7B8` |
| control border | `#998A79` |
| focus ring | `#8F3F2B` |
| bar track | `#E2D7CA` |
| error / error surface | `#A13B39` / `#F7E5E2` |

색으로 성공 등급을 만들지 않는다. gradient, glass, clay, confetti, streak, XP, 배지를 사용하지 않는다. 카드 반경은 10–12px, 주요 CTA 높이는 52px, 나머지 터치 영역은 최소 48px로 한다. safe area, 200% 글자 확대, reduced motion, 색상 외 상태 라벨을 수용 기준에 넣는다.

## 7. 구현 파동

1. 계약·용어·디자인 토큰·저장소 뼈대
2. Supabase migration/RLS/RPC, FastAPI 인증 경계, React/Capacitor 기반을 병렬 구축
3. 카테고리·추천/개인 행동·루틴 설계 세로 기능
4. 홈·실행·5개 증거 기록과 중단 복구
5. 기록·관찰 인사이트·복귀·14일 검토
6. 보안·접근성·시각·Android/iOS 릴리스 후보 QA

집계 파일과 의존성 manifest는 각 파동의 통합 담당 한 명만 수정하도록 계획한다.

## 8. 품질 전략

위험 기반 혼합 방식:

- 상태 전이, RLS/RPC, 멱등성은 같은 작업 안에서 테스트 우선
- FastAPI contract와 React component는 기능 구현 직후
- Playwright 핵심 흐름 2개는 첫 세로 기능부터 PR 차단
- Android/iOS build·권한·생명주기와 시각 QA는 네이티브 변경 및 릴리스 후보 게이트
- Lighthouse와 전체 기기 매트릭스는 공개 베타 이후

P0:

- Ruff format/check, mypy, pytest
- ESLint zero warnings, Vitest, production build
- Supabase DB reset/lint/pgTAP
- 사용자 A/B·anon·직접 Data API 우회·Storage 경로·중복 완료 테스트
- Chromium 핵심 E2E: 작게 종료와 이어가기 모두 누적 1회

P1:

- Android Gradle debug build
- macOS CI의 iOS simulator build
- safe area, 키보드, 뒤로가기, 글자 확대, 카메라 허용/거부, background/resume, 세션 갱신
- 핵심 화면 screenshot baseline과 axe 접근성

## 9. 제외 범위

- 캐릭터 성장·아이템·꾸미기
- 경쟁·소셜 비교·스트릭·손실
- AI 인증·AI 코치
- 푸시/로컬 알림
- 소셜 로그인과 비밀번호 로그인
- 관리자/모더레이션 UI와 개인 행동 공용 승격
- 건강·위치·캘린더 연동
- 다크 모드
- 실시간 구독
- 전체 오프라인 동기화
- 고급 분석·추천 학습·집계 테이블
- 스토어 제출
- 미래용 범용 repository/interface와 사용되지 않는 파일

## 10. 승인 시 기본값

- 인증: 이메일 6자리 OTP, 소셜 로그인 없음, 운영 전 custom SMTP 설정
- 플랫폼: Android/iOS 셸 모두 유지, Android 우선 기기 QA, iOS는 macOS CI
- 사진: JPEG/PNG/WebP, 업로드 전 EXIF 제거·압축, 최대 6MB
- 네트워크: online-first + 진행/미전송 완료만 복구
- 알림: 없음. 홈에서 시작 기회와 검토 시점 노출
- 테스트: 위험 기반 혼합 방식
- 캐릭터: 타 브랜드 형태를 모방하지 않은 원본 정적 4컷

승인된 최종 계획 경로는 `.omo/plans/promise-archive-mvp-coding.md`다. 이 파일은 승인 근거로 보존하며 제품 코드는 계획 완료 전 작성하지 않는다.
