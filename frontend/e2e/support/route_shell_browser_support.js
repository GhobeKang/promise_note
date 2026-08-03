import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";

const evidence_root = path.resolve(process.cwd(), "../.omo/evidence/task-8-korean-mobile-app-ui");

function width_name(test_info) {
  return test_info.project.name.replace("width-", "");
}

async function artifact_path(test_info, file_name) {
  const directory = path.join(evidence_root, width_name(test_info));
  await fs.mkdir(directory, { recursive: true });
  return path.join(directory, file_name);
}

export async function save_screenshot(page, test_info, file_name) {
  await page.screenshot({ fullPage: true, path: await artifact_path(test_info, file_name) });
}

export async function save_axe_result(page, test_info, file_name) {
  const axe_result = await new AxeBuilder({ page }).analyze();
  await fs.writeFile(await artifact_path(test_info, file_name), JSON.stringify(axe_result, null, 2));
  const unresolved_incomplete = axe_result.incomplete.filter(
    (incomplete_item) => incomplete_item.impact === "serious" || incomplete_item.impact === "critical"
  );
  expect(unresolved_incomplete).toEqual([]);
  expect(axe_result.violations).toEqual([]);
}

async function assert_centered_app_shell(page) {
  const app_shell = page.locator('section[class*="app_shell"]').first();
  let shell_box = null;
  await expect.poll(async () => {
    shell_box = await app_shell.boundingBox();
    return shell_box === null ? "missing" : "ready";
  }).toBe("ready");
  expect(shell_box).not.toBeNull();
  expect(shell_box.width).toBeLessThanOrEqual(431);
  expect(Math.abs(shell_box.x - (page.viewportSize().width - shell_box.width) / 2)).toBeLessThanOrEqual(1);
}

export async function assert_no_horizontal_overflow(page) {
  const overflow_report = await page.evaluate(() => {
    const visible_overflows = [...document.querySelectorAll("body *")]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return rect.width > 0
          && rect.height > 0
          && style.display !== "none"
          && style.visibility !== "hidden"
          && (rect.left < -1 || rect.right > window.innerWidth + 1);
      })
      .slice(0, 5)
      .map((element) => ({
        class_name: element.className,
        tag_name: element.tagName,
        text: element.textContent?.trim().slice(0, 80),
      }));
    return {
      document_scroll_width: document.documentElement.scrollWidth,
      visible_overflows,
      viewport_width: window.innerWidth,
    };
  });

  expect(overflow_report.document_scroll_width).toBeLessThanOrEqual(overflow_report.viewport_width + 1);
  expect(overflow_report.visible_overflows).toEqual([]);
}

export async function assert_bottom_tabs_visible_and_unobscured(page) {
  const bottom_tab_report = await page.evaluate(() => {
    const bottom_tabs = document.querySelector("nav");
    const scroll_content = document.querySelector('[class*="scroll_content"]');
    if (bottom_tabs === null || scroll_content === null) {
      return null;
    }
    const bottom_tab_rect = bottom_tabs.getBoundingClientRect();
    const scroll_content_style = window.getComputedStyle(scroll_content);
    return {
      bottom_padding: Number.parseFloat(scroll_content_style.paddingBottom),
      tab_height: bottom_tab_rect.height,
      tab_top: bottom_tab_rect.top,
      tab_bottom: bottom_tab_rect.bottom,
      viewport_height: window.innerHeight,
    };
  });

  expect(bottom_tab_report).not.toBeNull();
  expect(bottom_tab_report.tab_top).toBeGreaterThan(0);
  expect(bottom_tab_report.tab_bottom).toBeLessThanOrEqual(bottom_tab_report.viewport_height + 1);
  expect(bottom_tab_report.bottom_padding).toBeGreaterThanOrEqual(bottom_tab_report.tab_height - 1);
}

export async function assert_mobile_app_layout(page) {
  await assert_centered_app_shell(page);
  await assert_no_horizontal_overflow(page);
}

export async function seed_supabase_session(page) {
  await page.addInitScript(() => {
    window.localStorage.setItem("sb-e2e-auth-token", JSON.stringify({
      access_token: "e2e-access-token",
      expires_at: 4102444800,
      refresh_token: "e2e-refresh-token",
      token_type: "bearer",
      user: {
        app_metadata: { provider: "email", providers: ["email"] },
        aud: "authenticated",
        email: "e2e@example.test",
        id: "00000000-0000-4000-8000-000000000001",
        role: "authenticated",
        user_metadata: {},
      },
    }));
  });
}
