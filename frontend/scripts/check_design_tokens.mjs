import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";

const root = new URL("..", import.meta.url).pathname.replace(/^\/[A-Z]:/, "");
const styles_dir = join(root, "src", "styles");
const fonts_dir = join(root, "src", "assets", "fonts");
const index_html = readFileSync(join(root, "index.html"), "utf8");
const tokens_fixture_path = process.env.CHECK_DESIGN_TOKENS_FIXTURE;
const fonts_fixture_path = process.env.CHECK_DESIGN_FONTS_FIXTURE;
const sources_fixture_path = process.env.CHECK_DESIGN_SOURCES_FIXTURE;
const tokens_css = tokens_fixture_path && existsSync(tokens_fixture_path) ? readFileSync(tokens_fixture_path, "utf8") : readFileSync(join(styles_dir, "tokens.css"), "utf8");
const fonts_css = fonts_fixture_path && existsSync(fonts_fixture_path) ? readFileSync(fonts_fixture_path, "utf8") : readFileSync(join(styles_dir, "fonts.css"), "utf8");
const global_css = readFileSync(join(styles_dir, "global.css"), "utf8");
const sources_path = join(fonts_dir, "ASSET_SOURCES.md");
const sources_text = sources_fixture_path && existsSync(sources_fixture_path) ? readFileSync(sources_fixture_path, "utf8") : existsSync(sources_path) ? readFileSync(sources_path, "utf8") : "";
const component_style_dir = join(root, "src", "components");
const app_style_dir = join(root, "src", "app");
function list_files(directory_path) {
  if (!existsSync(directory_path)) return [];
  return readdirSync(directory_path, { recursive: true })
    .map((file_name) => join(directory_path, file_name))
    .filter((file_path) => statSync(file_path).isFile());
}
const style_files = [
  ...list_files(styles_dir).filter((file_name) => file_name.endsWith(".css") && file_name !== join(styles_dir, "tokens.css")),
  ...list_files(component_style_dir).filter((file_name) => file_name.endsWith(".css")),
  ...list_files(app_style_dir).filter((file_name) => file_name.endsWith(".css")),
];
const style_text = style_files.map((file_name) => readFileSync(file_name, "utf8")).join("\n");
const fixture_path = process.env.CHECK_DESIGN_FIXTURE;
const fixture_text = fixture_path && existsSync(fixture_path) ? readFileSync(fixture_path, "utf8") : "";
const checked_style_text = `${style_text}\n${fixture_text}`;
const violations = [];
if (checked_style_text.match(/#[0-9a-f]{3}(?:[0-9a-f]{3})?(?:[0-9a-f]{2})?\b|rgba?\(|hsla?\(/i)) violations.push("raw color outside tokens.css");
if (checked_style_text.includes("\\\\n")) violations.push("literal \\\\n escape in CSS");
const opening_braces = (checked_style_text.match(/{/g) ?? []).length;
const closing_braces = (checked_style_text.match(/}/g) ?? []).length;
if (opening_braces !== closing_braces) violations.push("invalid CSS: unbalanced braces");
if (/gradient|backdrop-filter|backdrop/i.test(checked_style_text)) violations.push("gradient/glass effect");
const required_tokens = {
  "--color-canvas": "#f7f2e8",
  "--color-surface": "#fffdf8",
  "--color-primary": "#26221e",
  "--color-secondary": "#61594f",
  "--color-muted": "#746a5f",
  "--color-terracotta": "#9a4a32",
  "--color-accent-soft": "#f0ddd3",
  "--color-decorative-ring": "#d3c7b8",
  "--color-control-border": "#998a79",
  "--color-focus": "#8f3f2b",
  "--color-error": "#a13b39",
  "--color-error-surface": "#f7e5e2",
};
const token_values = Object.fromEntries([...tokens_css.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/gi)].map((match) => [match[1], match[2].trim().toLowerCase()]));
for (const [token_name, token_value] of Object.entries(required_tokens)) {
  if (token_values[token_name] !== token_value) violations.push(`token ${token_name} must equal ${token_value}`);
}
if (token_values["--control-height"] !== "48px") violations.push("--control-height must equal 48px");
if (token_values["--cta-height"] !== "52px") violations.push("--cta-height must equal 52px");
if (!/min-height:\s*var\(--control-height\)|min-block-size:\s*var\(--control-height\)|min-height:\s*48px/.test(style_text + tokens_css)) violations.push("touch target below 48px");
if (!/min-height:\s*var\(--cta-height\)|min-block-size:\s*var\(--cta-height\)|min-height:\s*52px/.test(style_text + tokens_css)) violations.push("primary CTA below 52px");
for (const match of checked_style_text.matchAll(/min-(?:height|block-size):\s*(\d+)px/gi)) {
  const target_size = Number.parseInt(match[1], 10);
  if (target_size < 48) violations.push(`explicit target below 48px: ${target_size}px`);
}
const token_dom = new JSDOM(`<style>${tokens_css}</style>`);
const computed_shadow = token_dom.window.getComputedStyle(token_dom.window.document.documentElement).getPropertyValue("--shadow-surface").trim();
if (!computed_shadow) violations.push("--shadow-surface missing from jsdom computed styles");
for (const font_file of ["MaruBuri-Regular.woff2", "MaruBuri-SemiBold.woff2", "PretendardVariable.woff2"]) {
  if (!fonts_css.includes(font_file) || !fonts_css.includes("font-display: swap")) violations.push(`font declaration missing ${font_file}`);
}
const expected_font_hashes = {
  "MaruBuri-Regular.woff2": "4CF1341CF2F23FB3E263712DFDE1D8F25EEDCC328B696A2E5A2C8ADD55E5C17B",
  "MaruBuri-SemiBold.woff2": "7AEF4862FA3219B0A7DEB6746E27116A38C4069F4424EB51EDF103B29795F5C2",
  "PretendardVariable.woff2": "9599F12FD42FC0BCE1CD50B47A0C022E108D7AA64DD0D1BB0ED44F3282D900B4",
};
for (const [font_file, expected_hash] of Object.entries(expected_font_hashes)) {
  const font_path = join(fonts_dir, font_file);
  if (!existsSync(font_path)) {
    violations.push(`missing font file ${font_file}`);
    continue;
  }
  const actual_hash = createHash("sha256").update(readFileSync(font_path)).digest("hex").toUpperCase();
  if (actual_hash !== expected_hash) violations.push(`unexpected checksum for ${font_file}`);
}
if (!existsSync(join(fonts_dir, "ASSET_SOURCES.md"))) violations.push("missing font license/source provenance");
for (const [font_file, expected_hash] of Object.entries(expected_font_hashes)) {
  const provenance_row = sources_text.split(/\r?\n/).some((line) => line.startsWith("| `" + font_file + "` |") && /https?:\/\//.test(line) && line.includes("2026-07-25") && line.includes(expected_hash));
  if (!provenance_row) violations.push(`incomplete provenance for ${font_file}`);
}
if (!/hangeul\.pstatic\.net|hangeul\.naver\.com/.test(sources_text)) violations.push("MaruBuri official source missing");
if (!/github\.com\/orioncactus\/pretendard/.test(sources_text)) violations.push("Pretendard official source missing");
if (!global_css.includes('@import "./fonts.css";')) violations.push("global.css must import fonts.css");
if (!global_css.includes('@import "./tokens.css";')) violations.push("global.css must import tokens.css");
const index_dom = new JSDOM(index_html);
const viewport_meta = index_dom.window.document.querySelector('meta[name="viewport"]');
if (viewport_meta?.getAttribute("content") !== "width=device-width, initial-scale=1, viewport-fit=cover") {
  violations.push("viewport meta must be canonical width/device initial-scale viewport-fit only");
}
if (/user-scalable\s*=|maximum-scale\s*=|color-scheme\s*=/i.test(viewport_meta?.getAttribute("content") ?? "")) {
  violations.push("viewport meta must not contain accessibility-hostile or nonstandard keys");
}
const color_scheme_meta = index_dom.window.document.querySelector('meta[name="color-scheme"]');
if (color_scheme_meta?.getAttribute("content") !== "light") violations.push("color-scheme meta must be light");
if (!/\bcolor-scheme:\s*light\s*;/.test(tokens_css + global_css)) violations.push("CSS must declare light color-scheme");
for (const safe_area_var of ["--safe-top", "--safe-right", "--safe-bottom", "--safe-left"]) {
  if (!tokens_css.includes(`${safe_area_var}: env(safe-area-inset-`)) violations.push(`${safe_area_var} must map to safe-area env()`);
  if (!checked_style_text.includes(`var(${safe_area_var})`) && !global_css.includes(`var(${safe_area_var})`)) violations.push(`${safe_area_var} must be consumed by layout CSS`);
}
if (!/100dvh/.test(global_css) || !/100dvh/.test(checked_style_text)) violations.push("100dvh must be consumed by global and route layout CSS");
const android_styles = readFileSync(join(root, "android", "app", "src", "main", "res", "values", "styles.xml"), "utf8");
const android_colors_path = join(root, "android", "app", "src", "main", "res", "values", "colors.xml");
const android_colors = existsSync(android_colors_path) ? readFileSync(android_colors_path, "utf8") : "";
for (const required_android_fragment of [
  '<color name="warm_canvas">#F7F2E8</color>',
  '<color name="warm_surface">#FFFDF8</color>',
  '<item name="android:windowLightStatusBar">true</item>',
  '<item name="android:windowLightNavigationBar">true</item>',
  '<item name="android:statusBarColor">@color/warm_canvas</item>',
  '<item name="android:navigationBarColor">@color/warm_canvas</item>',
  '<item name="windowSplashScreenBackground">@color/warm_canvas</item>',
  '<item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>',
]) {
  if (!(android_styles + android_colors).includes(required_android_fragment)) violations.push(`Android light surface missing ${required_android_fragment}`);
}
const ios_info = readFileSync(join(root, "ios", "App", "App", "Info.plist"), "utf8");
const ios_launch = readFileSync(join(root, "ios", "App", "App", "Base.lproj", "LaunchScreen.storyboard"), "utf8");
for (const required_ios_fragment of [
  "<key>UIUserInterfaceStyle</key>",
  "<string>Light</string>",
  "<key>UIStatusBarStyle</key>",
  "<string>UIStatusBarStyleDarkContent</string>",
  "red=\"0.968627451\" green=\"0.949019608\" blue=\"0.909803922\"",
]) {
  if (!(ios_info + ios_launch).includes(required_ios_fragment)) violations.push(`iOS light surface missing ${required_ios_fragment}`);
}
function relative_source_path(file_path) {
  return file_path.replace(root, "").replaceAll("\\", "/").replace(/^\//, "");
}
const source_files = list_files(join(root, "src")).filter((file_name) => /\.(jsx|js|css)$/.test(file_name));
const source_text = source_files.map((file_name) => `\n/* ${relative_source_path(file_name)} */\n${readFileSync(file_name, "utf8")}`).join("\n");
const entry_candidates = ["main.jsx", "main.js"].map((file_name) => join(root, "src", file_name));
const entry_path = entry_candidates.find((file_name) => existsSync(file_name));
if (!entry_path) {
  violations.push("missing frontend entry file");
} else {
  const entry_text = readFileSync(entry_path, "utf8");
  if (!/import\s+["']\.\/styles\/global\.css["'];?/m.test(entry_text)) violations.push("entry must import ./styles/global.css");
}
for (const primitive_name of ["Button", "TextField", "Surface", "StatusLabel"]) {
  const component_path = join(component_style_dir, "primitives", primitive_name + ".jsx");
  if (!existsSync(component_path)) violations.push(`missing primitive ${primitive_name}`);
  if (!source_text.includes(`<${primitive_name}`)) violations.push(`primitive ${primitive_name} is not consumed`);
}
function hex_to_rgb(hex_value) {
  const match = hex_value.match(/^#([0-9a-f]{6})$/i);
  if (!match) return null;
  return [0, 2, 4].map((offset) => Number.parseInt(match[1].slice(offset, offset + 2), 16) / 255);
}
function luminance(rgb_value) {
  return rgb_value.map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
}
function contrast_ratio(foreground, background) {
  const foreground_rgb = hex_to_rgb(foreground);
  const background_rgb = hex_to_rgb(background);
  if (!foreground_rgb || !background_rgb) return 0;
  const foreground_luminance = luminance(foreground_rgb);
  const background_luminance = luminance(background_rgb);
  const lighter = Math.max(foreground_luminance, background_luminance);
  const darker = Math.min(foreground_luminance, background_luminance);
  return (lighter + 0.05) / (darker + 0.05);
}
for (const [foreground, background, minimum_ratio] of [
  ["--color-primary", "--color-canvas", 4.5],
  ["--color-secondary", "--color-surface", 4.5],
  ["--color-muted", "--color-surface", 4.5],
  ["--color-terracotta", "--color-surface", 4.5],
  ["--color-control-border", "--color-surface", 3],
  ["--color-focus", "--color-surface", 3],
]) {
  const actual_ratio = contrast_ratio(token_values[foreground], token_values[background]);
  if (actual_ratio < minimum_ratio) violations.push(`contrast ${foreground} on ${background} below ${minimum_ratio}: ${actual_ratio.toFixed(2)}`);
}
if (violations.length) { console.error(`Design token check failed:\n- ${violations.join("\n- ")}`); process.exitCode = 1; } else console.log("Design token check passed.");




