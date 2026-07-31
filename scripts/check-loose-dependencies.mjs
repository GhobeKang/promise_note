import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const repository_root = resolve(import.meta.dirname, "..");
const project_manifests = [
  { manifest_path: "package.json", lock_path: "package-lock.json" },
  { manifest_path: "frontend/package.json", lock_path: "frontend/package-lock.json" },
];
const exact_version_pattern = /^\d+\.\d+\.\d+$/;
const dependency_sections = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
const findings = [];

function read_json(relative_path) {
  try {
    return JSON.parse(readFileSync(resolve(repository_root, relative_path), "utf8"));
  } catch {
    findings.push(`${relative_path} must be valid JSON`);
    return null;
  }
}

for (const project_manifest of project_manifests) {
  if (!existsSync(resolve(repository_root, project_manifest.lock_path))) {
    findings.push(`${project_manifest.lock_path} is required after lock generation`);
    continue;
  }
  const manifest = read_json(project_manifest.manifest_path);
  const lockfile = read_json(project_manifest.lock_path);
  if (!manifest || !lockfile) continue;
  if (lockfile.lockfileVersion !== 3) {
    findings.push(`${project_manifest.lock_path} must use lockfileVersion 3`);
    continue;
  }
  const locked_root = lockfile.packages?.[""];
  if (!locked_root) {
    findings.push(`${project_manifest.lock_path} has no root package entry`);
    continue;
  }
  for (const section of dependency_sections) {
    const declared_dependencies = manifest[section] ?? {};
    const locked_dependencies = locked_root[section] ?? {};
    for (const [package_name, declared_version] of Object.entries(declared_dependencies)) {
      if (typeof declared_version !== "string" || !exact_version_pattern.test(declared_version)) {
        findings.push(`${project_manifest.manifest_path}:${section}.${package_name}=${declared_version}`);
        continue;
      }
      if (locked_dependencies[package_name] !== declared_version) {
        findings.push(`${project_manifest.lock_path}:${section}.${package_name} does not match ${declared_version}`);
      }
    }
  }
}

if (findings.length > 0) {
  console.error(`Dependency lock audit failed:\n${findings.join("\n")}`);
  process.exit(1);
}
console.log("Dependency lock audit passed: exact manifests match generated lockfiles.");
