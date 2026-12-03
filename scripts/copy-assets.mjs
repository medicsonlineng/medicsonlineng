import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const nextRoot = path.resolve(__dirname, "..");
const laravelRoot = path.resolve(nextRoot, "..");

function copyDir(src, dest) {
  if (!fs.existsSync(src)) {
    console.warn(`[skip] missing source dir: ${src}`);
    return 0;
  }
  fs.mkdirSync(dest, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      count += copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
      count++;
    }
  }
  return count;
}

function copyFile(src, dest) {
  if (!fs.existsSync(src)) {
    console.warn(`[skip] missing source file: ${src}`);
    return 0;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  return 1;
}

const copies = [
  // Frontend CSS, fonts, webfonts, static images & seeded media
  ["public/frontend/css", "public/frontend/css"],
  ["public/frontend/fonts", "public/frontend/fonts"],
  ["public/frontend/webfonts", "public/frontend/webfonts"],
  ["public/frontend/images", "public/frontend/images"],
  ["public/frontend/user", "public/frontend/user"],

  // Backend (Admin) CSS, fonts, webfonts (Karla + FA5), static images & seeded media
  ["public/backend/css", "public/backend/css"],
  ["public/backend/fonts", "public/backend/fonts"],
  ["public/backend/webfonts", "public/backend/webfonts"],
  ["public/backend/images", "public/backend/images"],
  ["public/backend/library/popup", "public/backend/library/popup"],

  // Error illustrations
  ["public/error-images", "public/error-images"],

  // World location JSON datasets & i18n JSON files
  ["resources/world", "data/world"],
  ["lang", "data/lang"],
];

let total = 0;
for (const [relSrc, relDest] of copies) {
  const n = copyDir(path.join(laravelRoot, relSrc), path.join(nextRoot, relDest));
  console.log(`[copied] ${relSrc} -> ${relDest} (${n} files)`);
  total += n;
}

total += copyFile(
  path.join(laravelRoot, "public/favicon.ico"),
  path.join(nextRoot, "public/favicon.ico")
);

// Clean broken line-99 @import in copied frontend/css/style.css (had stray rel="stylesheet" syntax error)
const frontendStylePath = path.join(nextRoot, "public/frontend/css/style.css");
if (fs.existsSync(frontendStylePath)) {
  let css = fs.readFileSync(frontendStylePath, "utf8");
  css = css.replace(
    /@import\s+url\(['"]https:\/\/fonts\.googleapis\.com\/css\?family=Anton&display=swap"[^)]*\);\s*/g,
    "/* Removed malformed legacy Anton @import; Montserrat/Outfit/Inter loaded via next/font */\n"
  );
  // Ensure body/headings inherit next/font Montserrat cleanly while keeping exact fallback
  fs.writeFileSync(frontendStylePath, css, "utf8");
  console.log("[patched] public/frontend/css/style.css (removed malformed Anton @import)");
}

// Copy flatpickr CSS into public/frontend/css for offline/deterministic loading
const flatpickrCssSrc = path.join(nextRoot, "node_modules/flatpickr/dist/flatpickr.min.css");
if (fs.existsSync(flatpickrCssSrc)) {
  copyFile(flatpickrCssSrc, path.join(nextRoot, "public/frontend/css/flatpickr.min.css"));
  console.log("[copied] flatpickr.min.css -> public/frontend/css/flatpickr.min.css");
}

console.log(`Done! Total files copied: ${total}`);
