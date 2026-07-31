import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { relative, resolve, sep } from "node:path";

const repository_root = resolve(import.meta.dirname, "..");
const built_dist_directory = "frontend/dist";
const non_source_tracked_prefixes = ["backend/src/promise_archive/__pycache__", "backend/tests/__pycache__", "frontend/test-results"];
const tracked_source_roots = [".github", "backend", "contracts", "frontend", "scripts", "supabase"];
const tracked_source_files = ["package.json", "package-lock.json"];
const supplied_targets = process.argv.slice(2);
const public_config_name_pattern = /(?:VITE_SUPABASE_(?:URL|PUBLISHABLE_KEY)|NEXT_PUBLIC_SUPABASE_(?:URL|ANON_KEY)|SUPABASE_(?:URL|ANON_KEY))\s*[:=]/i;
const pem_pattern = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/;
const credential_value_pattern = /(?:\bsb_secret_[A-Za-z0-9_-]+\b|\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b|\b(?:ghp|github_pat)_[A-Za-z0-9_]{20,}\b|\bAKIA[0-9A-Z]{16}\b)/;
const forbidden_name_pattern = /(?:SUPABASE_)?SERVICE[_-]?ROLE(?:[_-]?KEY)?|(?:SUPABASE_)?(?:JWT[_-]?SECRET|SECRET[_-]?KEY)|(?:DATABASE|PRIVATE)[_-]?KEY/i;
const ignored_directory_names = new Set(["node_modules", ".git", ".supabase", "__pycache__"]);

function is_path_inside_repository(file_path) {
  const path_from_root = relative(repository_root, file_path);
  return path_from_root !== "" && !path_from_root.startsWith(`..${sep}`) && path_from_root !== "..";
}

function collect_file_paths(target_path) {
  if (!existsSync(target_path)) return [];
  const target_stats = statSync(target_path);
  if (target_stats.isFile()) return [target_path];
  return readdirSync(target_path, { withFileTypes: true }).flatMap((directory_entry) => {
    if (ignored_directory_names.has(directory_entry.name)) return [];
    return collect_file_paths(resolve(target_path, directory_entry.name));
  });
}

function tracked_source_file_paths() {
  let tracked_paths;
  try {
    tracked_paths = execFileSync("git", ["ls-files", "-z"], {
      cwd: repository_root,
      encoding: "utf8",
    })
      .split("\0")
      .filter(Boolean);
  } catch {
    console.error("Secret scan requires Git-tracked source files.");
    process.exit(1);
  }
  return tracked_paths
    .filter((tracked_path) => (
      (tracked_source_files.includes(tracked_path)
        || tracked_source_roots.some((source_root) => tracked_path.startsWith(`${source_root}/`)))
      && !tracked_path.startsWith(`${built_dist_directory}/`)
      && !non_source_tracked_prefixes.some((excluded_prefix) => tracked_path.startsWith(`${excluded_prefix}/`))
    ))
    .map((tracked_path) => resolve(repository_root, tracked_path));
}

function decode_jwt_payload(token_value) {
  const payload_segment = token_value.split(".")[1];
  if (!payload_segment) return null;
  try {
    return JSON.parse(Buffer.from(payload_segment, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function is_approved_public_supabase_value(line, credential_value) {
  if (/\bsb_publishable_[A-Za-z0-9_-]+\b/i.test(credential_value)) return true;
  if (public_config_name_pattern.test(line) && !/\bsb_secret_/i.test(line)) return true;
  const jwt_payload = decode_jwt_payload(credential_value);
  return jwt_payload?.role === "anon";
}

function scan_file(file_path) {
  const contents = readFileSync(file_path);
  if (contents.includes(0)) return [];
  const findings = [];
  const normalized_path = relative(repository_root, file_path).replaceAll("\\", "/");
  for (const [line_index, line] of contents.toString("utf8").split(/\r?\n/).entries()) {
    const credential_value = line.match(credential_value_pattern)?.[0];
    const has_forbidden_name = forbidden_name_pattern.test(line);
    const has_unapproved_credential = credential_value !== undefined
      && !is_approved_public_supabase_value(line, credential_value);
    if (pem_pattern.test(line) || has_forbidden_name || has_unapproved_credential) {
      findings.push(`${normalized_path}:${line_index + 1}`);
    }
  }
  return findings;
}

function selected_file_paths() {
  if (supplied_targets.length > 0) {
    const fixture_paths = supplied_targets.map((target) => resolve(repository_root, target));
    if (fixture_paths.some((fixture_path) => !is_path_inside_repository(fixture_path))) {
      console.error("Secret scan targets must stay inside the repository.");
      process.exit(1);
    }
    return fixture_paths.flatMap(collect_file_paths);
  }
  const built_dist_paths = collect_file_paths(resolve(repository_root, built_dist_directory));
  if (built_dist_paths.length === 0) {
    console.error(`Secret scan requires built distribution files in ${built_dist_directory}.`);
    process.exit(1);
  }
  return [...new Set([...tracked_source_file_paths(), ...built_dist_paths])];
}

const file_paths = selected_file_paths();
if (file_paths.length === 0) {
  console.error("Secret scan found no source or built-dist files to inspect.");
  process.exit(1);
}

const missing_file_paths = file_paths.filter((file_path) => !existsSync(file_path));
const findings = [
  ...missing_file_paths.map((file_path) => `${relative(repository_root, file_path).replaceAll("\\", "/")}: missing tracked source file`),
  ...file_paths.filter((file_path) => existsSync(file_path)).flatMap(scan_file),
];
if (findings.length > 0) {
  console.error(`Secret scan failed (${findings.length} finding(s)):\n${findings.join("\n")}`);
  process.exit(1);
}
console.log(`Secret scan passed (${file_paths.length} tracked-source and built-dist file(s) checked).`);
