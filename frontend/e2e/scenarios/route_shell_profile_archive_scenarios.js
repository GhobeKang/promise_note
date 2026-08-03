import { expect } from "@playwright/test";

import { setup_api_mocks } from "../support/route_shell_api_mocks.js";
import {
  assert_bottom_tabs_visible_and_unobscured,
  assert_mobile_app_layout,
  save_axe_result,
  save_screenshot,
} from "../support/route_shell_browser_support.js";

export async function run_profile_loading_and_error_scenario({ page }, test_info) {
  await setup_api_mocks(page, { profile: "loading" });
  await page.goto("/archive");

  await assert_mobile_app_layout(page);
  await save_screenshot(page, test_info, "profile-loading.png");
  await expect(page.getByText("Health")).toBeVisible();
  await save_axe_result(page, test_info, "profile-loaded.axe.json");

  await page.unroute("**/api/v1/**");
  await setup_api_mocks(page, { profile: "error" });
  await page.goto("/archive");

  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("heading", { name: "나의 기록실" })).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible();
  await assert_mobile_app_layout(page);
  await save_screenshot(page, test_info, "profile-error.png");
  await save_axe_result(page, test_info, "profile-error.axe.json");
}

export async function run_archive_empty_and_error_scenario({ page }, test_info) {
  await setup_api_mocks(page, { routines: "empty" });
  await page.goto("/archive");

  await expect(page.locator("body")).toContainText("아직 만든 약속이 없습니다.");
  await assert_mobile_app_layout(page);
  await assert_bottom_tabs_visible_and_unobscured(page);
  await save_screenshot(page, test_info, "archive-empty.png");
  await save_axe_result(page, test_info, "archive-empty.axe.json");

  await page.unroute("**/api/v1/**");
  await setup_api_mocks(page, { routines: "error" });
  await page.goto("/archive");

  await expect(page.getByRole("button", { name: /다시 시도|새로고침/ }).first()).toBeVisible();
  await assert_mobile_app_layout(page);
  await assert_bottom_tabs_visible_and_unobscured(page);
  await save_screenshot(page, test_info, "archive-error.png");
  await save_axe_result(page, test_info, "archive-error.axe.json");
}
