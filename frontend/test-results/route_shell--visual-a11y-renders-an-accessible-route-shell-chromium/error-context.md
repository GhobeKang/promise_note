# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: route_shell.spec.js >> @visual @a11y renders an accessible route shell
- Location: e2e\route_shell.spec.js:4:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Promise Archive' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByRole('heading', { name: 'Promise Archive' })

```

```yaml
- button "메뉴 열기": menu
- button "쿠키일본어 로고 쿠키일본어 KUUKI JP":
  - img "쿠키일본어 로고"
  - text: 쿠키일본어 KUUKI JP
- button "메뉴 닫기"
- button "Study"
- button "Kanji"
- button "Review"
- button "History"
- button "Settings"
- button "Help"
- button "Dev Notes"
- button "Login"
- text: 1 / 5
- button "신고"
- text: NEW 名 SRS Lv.1 주거, 사물, 공간 🪟☀️🏠 방 벽에 난 유리 틀 너머로 햇빛이 들어온다. 커튼을 열자 바깥 풍경이 보인다. 길게 눌러 힌트 보기
- textbox "答えを入力..."
- button "送信" [disabled]
- button "학습하기"
- button "사업자정보"
- link "고객센터":
  - /url: /contact
- link "이용약관":
  - /url: /terms-of-service.html
- link "개인정보처리방침":
  - /url: /privacy-policy.html
- text: 상호명 쿠키일본어 대표자명 강병철 사업자등록번호 222-11-64861 통신판매업번호 제 2026-서울양천-0188호 사업장주소 서울특별시 양천구 지양로11길 16-15 302호 유선번호 070-8080-5273 Copyright © Kuuki-jp. All Rights Reserved
- button
- paragraph: KUUKI에 오신 걸 환영해요! KUUKI는 다양한 자극으로부터 단어를 추론하여 학습하는 앱이에요. 학습 방식이 다른 학습 앱 보다 조금 더 어려울 수 있어요. 실제 언어 사용의 어려움을 학습 안으로 가져왔기 때문이에요. 하지만 이 방식이 익숙해 진다면 좀 더 쉽게 단어를 꺼낼 수 있을거에요. 간단한 사용법을 안내해 드릴게요.
- button "다음"
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | import AxeBuilder from "@axe-core/playwright";
  3  | 
  4  | test("@visual @a11y renders an accessible route shell", async ({ page }) => {
  5  |   await page.goto("/");
  6  | 
> 7  |   await expect(page.getByRole("heading", { name: "Promise Archive" })).toBeVisible();
     |                                                                        ^ Error: expect(locator).toBeVisible() failed
  8  |   await expect(new AxeBuilder({ page }).analyze()).resolves.toMatchObject({ violations: [] });
  9  | });
  10 | 
```