import { expect } from "@playwright/test";

import { setup_api_mocks } from "../support/route_shell_api_mocks.js";
import {
  assert_bottom_tabs_visible_and_unobscured,
  assert_mobile_app_layout,
  assert_no_horizontal_overflow,
  save_axe_result,
  save_screenshot,
} from "../support/route_shell_browser_support.js";

export async function run_builder_dialog_scenario({ page }, test_info) {
  await setup_api_mocks(page);
  await page.goto("/archive");

  await expect(page.getByText("Health")).toBeVisible();
  await page.getByRole("button", { name: /Read one page/ }).click();
  await expect(page.getByText("Desk after breakfast")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();
  await assert_mobile_app_layout(page);
  await assert_bottom_tabs_visible_and_unobscured(page);
  await save_screenshot(page, test_info, "archive-populated-detail-focus.png");

  await page.locator("nav button").nth(1).click();
  await page.locator('input[name="catalog_template"]').first().check({ force: true });
  await expect(page.locator('input[name="catalog_template"]').first()).toBeChecked();
  await page.locator('section[aria-labelledby="category-selection-title"] > button').click();
  await expect(page.getByRole("button", { name: /Drink water/ })).toBeVisible();
  await page.getByRole("button", { name: /Drink water/ }).click();
  await page.locator("#routine-direction").fill("Drink before coffee");
  await page.locator('section[aria-labelledby="routine-builder-title"] div[class*="actions"] button').last().click();
  await page.locator("#routine-minimum").fill("One sip");
  await page.locator("#routine-normal").fill("One glass");
  await page.locator('section[aria-labelledby="routine-builder-title"] div[class*="actions"] button').last().click();
  await page.locator('input[name="primary_opportunity_type"][value="time_window"]').check({ force: true });
  await page.locator('input[name="primary_weekday"][value="1"]').check({ force: true });
  await page.locator("#primary-time").fill("08:30");
  await page.locator("#primary-window").fill("30");
  await page.locator('input[name="alternative_enabled"][value="yes"]').check({ force: true });
  await page.locator('input[name="alternative_opportunity_type"][value="context"]').check({ force: true });
  await page.locator("#alternative-label").fill("Office desk");
  await page.locator("#alternative-context").fill("Arrive at work");
  await page.locator('section[aria-labelledby="routine-builder-title"] div[class*="actions"] button').last().click();
  await page.locator('input[name="record_method"][value="photo"]').check({ force: true });
  await expect(page.locator('input[name="record_method"][value="photo"]')).toBeChecked();
  await assert_mobile_app_layout(page);
  await assert_bottom_tabs_visible_and_unobscured(page);
  await save_screenshot(page, test_info, "builder-card-choices.png");
  await save_axe_result(page, test_info, "builder-card-choices.axe.json");

  await page.evaluate(() => {
    window.localStorage.setItem("routine_builder_draft_v1", JSON.stringify({ pending: true }));
  });
  await page.locator('section[aria-label] button').first().click();
  await expect(page.locator("dialog")).toBeVisible();
  await assert_no_horizontal_overflow(page);
  await save_screenshot(page, test_info, "logout-dialog.png");
  await save_axe_result(page, test_info, "logout-dialog.axe.json");
}
