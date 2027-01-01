import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, "dist");
const excludedDirectories = new Set([".git", ".vercel", "dist", "node_modules"]);

function shouldCopy(source) {
  const relativePath = path.relative(root, source);
  if (!relativePath) return true;

  const pathParts = relativePath.split(path.sep);
  return !pathParts.some((part) => excludedDirectories.has(part))
    && path.basename(source) !== "styles.css"
    && path.basename(source) !== "build.mjs";
}

async function findHtmlFiles(directory) {
  const htmlFiles = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      htmlFiles.push(...await findHtmlFiles(entryPath));
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      htmlFiles.push(entryPath);
    }
  }
  return htmlFiles;
}

async function inlineStylesheets(htmlFile) {
  const sourceHtml = path.join(root, path.relative(output, htmlFile));
  let html = await readFile(htmlFile, "utf8");
  const stylesheetLinks = [...html.matchAll(/<link\b[^>]*>/gi)].map(([tag]) => tag);

  for (const tag of stylesheetLinks) {
    const rel = tag.match(/\brel\s*=\s*(["'])(.*?)\1/i)?.[2];
    if (!rel?.toLowerCase().split(/\s+/).includes("stylesheet")) continue;

    const href = tag.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
    if (!href) throw new Error(`Stylesheet link has no href in ${sourceHtml}`);
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) continue;

    const stylesheetPath = path.resolve(path.dirname(sourceHtml), decodeURIComponent(href.split(/[?#]/, 1)[0]));
    const relativeStylesheetPath = path.relative(root, stylesheetPath);
    if (relativeStylesheetPath === ".."
      || relativeStylesheetPath.startsWith(`..${path.sep}`)
      || path.isAbsolute(relativeStylesheetPath)) {
      throw new Error(`Stylesheet path escapes the project root: ${href}`);
    }

    const css = await readFile(stylesheetPath, "utf8");
    const media = tag.match(/\bmedia\s*=\s*(["'])(.*?)\1/i)?.[2];
    const styleTag = `<style${media ? ` media="${media}"` : ""}>\n${css}\n</style>`;
    html = html.replace(tag, styleTag);
  }

  await writeFile(htmlFile, html);
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const entry of await readdir(root, { withFileTypes: true })) {
  const source = path.join(root, entry.name);
  if (shouldCopy(source)) {
    await cp(source, path.join(output, entry.name), { recursive: true, filter: shouldCopy });
  }
}

for (const htmlFile of await findHtmlFiles(output)) {
  await inlineStylesheets(htmlFile);
}
