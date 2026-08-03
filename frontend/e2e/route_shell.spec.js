import { test } from "@playwright/test";

import { run_builder_dialog_scenario } from "./scenarios/route_shell_builder_dialog_scenario.js";
import {
  run_archive_empty_and_error_scenario,
  run_profile_loading_and_error_scenario,
} from "./scenarios/route_shell_profile_archive_scenarios.js";
import { run_login_otp_scenario } from "./scenarios/route_shell_auth_scenario.js";
import { seed_supabase_session } from "./support/route_shell_browser_support.js";

test.beforeEach(async ({ page }) => {
  await seed_supabase_session(page);
});

test("@visual @a11y covers login idle, OTP error, and OTP success", run_login_otp_scenario);

test("@visual @a11y covers profile loading and profile error", run_profile_loading_and_error_scenario);

test("@visual @a11y covers archive empty and archive API error", run_archive_empty_and_error_scenario);

test("@visual @a11y covers authenticated tabs, cards, focus, and dialogs", run_builder_dialog_scenario);
