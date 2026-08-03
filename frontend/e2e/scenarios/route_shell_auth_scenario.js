import { expect } from "@playwright/test";

import { setup_api_mocks } from "../support/route_shell_api_mocks.js";
import {
  assert_bottom_tabs_visible_and_unobscured,
  assert_mobile_app_layout,
  save_axe_result,
  save_screenshot,
} from "../support/route_shell_browser_support.js";

export async function run_login_otp_scenario({ page }, test_info) {
  await setup_api_mocks(page);
  await page.goto("/");

  await assert_mobile_app_layout(page);
  await expect(page.locator('input[name="email"]')).toBeVisible();
  await save_screenshot(page, test_info, "login-idle.png");

  await page.locator('input[name="email"]').fill("person@example.test");
  await page.locator("form button").first().click();
  await page.locator('input[name="email_otp"]').fill("000000");
  await page.locator("form button").nth(1).click();
  await expect(page.getByRole("status")).toContainText("테스트 인증 코드가 올바르지 않습니다.");
  await save_screenshot(page, test_info, "login-otp-error.png");

  await page.locator('input[name="email_otp"]').fill("123456");
  await page.locator("form button").nth(1).click();
  await expect(page).toHaveURL(/\/archive$/);
  await assert_mobile_app_layout(page);
  await assert_bottom_tabs_visible_and_unobscured(page);
  await save_screenshot(page, test_info, "login-authenticated-redirect.png");
  await save_axe_result(page, test_info, "login-authenticated-redirect.axe.json");
}
