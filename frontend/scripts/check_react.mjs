import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const react_doctor_entrypoint = require.resolve("react-doctor");

const allowed_deferred_dependencies = new Map([
  ["@phosphor-icons/react", "Todo 4 installs Phosphor React 2 for future icon consumption."],
  ["@supabase/supabase-js", "Todo 4 installs Supabase JS 2 for future public-client consumption."],
  ["react-hook-form", "Todo 4 installs React Hook Form 7 for future form consumption."],
]);

function parse_args(args) {
  const report_index = args.indexOf("--report");
  if (report_index === -1) return { report_path: null };
  const report_path = args[report_index + 1];
  if (typeof report_path !== "string" || report_path.length === 0) {
    throw new Error("Missing path after --report.");
  }
  return { report_path };
}

function run_react_doctor_json() {
  const output_dir = mkdtempSync(join(tmpdir(), "promise-react-doctor-"));
  const report_path = join(output_dir, "react-doctor-report.json");
  const react_doctor_result = spawnSync(
    process.execPath,
    [react_doctor_entrypoint, "src", "--json", "--no-score", "--json-out", report_path],
    { cwd: process.cwd(), encoding: "utf8" },
  );

  if (react_doctor_result.error) {
    rmSync(output_dir, { recursive: true, force: true });
    throw react_doctor_result.error;
  }

  if (react_doctor_result.status !== 0) {
    rmSync(output_dir, { recursive: true, force: true });
    throw new Error(`React Doctor failed with exit code ${react_doctor_result.status}.`);
  }

  return {
    cleanup: () => rmSync(output_dir, { recursive: true, force: true }),
    report_json: readFileSync(report_path, "utf8"),
  };
}

function read_report_json(report_path) {
  return {
    cleanup: () => {},
    report_json: readFileSync(report_path, "utf8"),
  };
}

function parse_report(report_json) {
  const report = JSON.parse(report_json);
  if (!report || !Array.isArray(report.diagnostics)) {
    throw new Error("React Doctor JSON report is missing diagnostics.");
  }
  return report.diagnostics;
}

function package_from_unused_dependency(diagnostic) {
  if (diagnostic?.plugin !== "deslop" || diagnostic?.rule !== "unused-dependency") {
    return null;
  }

  const message = diagnostic.message;
  if (typeof message !== "string") {
    throw new Error("Unused dependency diagnostic is missing a message.");
  }

  const match = message.match(/^Unused dependency: `([^`]+)`$/);
  if (match === null) {
    throw new Error(`Unexpected unused dependency message shape: ${message}`);
  }
  return match[1];
}

function is_blocking_diagnostic(diagnostic) {
  return diagnostic?.severity === "warning" || diagnostic?.severity === "error";
}

function classify_diagnostics(diagnostics) {
  const allowed_waivers = [];
  const unwaived_diagnostics = [];

  for (const diagnostic of diagnostics) {
    if (!is_blocking_diagnostic(diagnostic)) continue;

    const package_name = package_from_unused_dependency(diagnostic);
    if (package_name !== null && allowed_deferred_dependencies.has(package_name)) {
      allowed_waivers.push({
        package_name,
        reason: allowed_deferred_dependencies.get(package_name),
      });
      continue;
    }

    unwaived_diagnostics.push(diagnostic);
  }

  return { allowed_waivers, unwaived_diagnostics };
}

function print_result(classification) {
  for (const waiver of classification.allowed_waivers) {
    console.log(`Allowed React Doctor waiver: ${waiver.package_name} - ${waiver.reason}`);
  }

  console.log(`Allowed React Doctor waiver count: ${classification.allowed_waivers.length}`);
  console.log(`Unwaived React Doctor warning/error count: ${classification.unwaived_diagnostics.length}`);

  for (const diagnostic of classification.unwaived_diagnostics) {
    const location = `${diagnostic.normalizedFilePath ?? diagnostic.filePath ?? "unknown"}:${diagnostic.line ?? 0}`;
    const rule_name = `${diagnostic.plugin ?? "unknown"}/${diagnostic.rule ?? "unknown"}`;
    console.error(`${diagnostic.severity ?? "unknown"} ${rule_name} ${location} ${diagnostic.message ?? ""}`);
  }
}

try {
  const { report_path } = parse_args(process.argv.slice(2));
  const report_source = report_path === null ? run_react_doctor_json() : read_report_json(report_path);
  try {
    const diagnostics = parse_report(report_source.report_json);
    const classification = classify_diagnostics(diagnostics);
    print_result(classification);
    if (classification.unwaived_diagnostics.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    report_source.cleanup();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
