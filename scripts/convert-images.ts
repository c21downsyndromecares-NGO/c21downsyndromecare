import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { mediaAssets } from "../app/lib/media-manifest";
import { isSafeSvg, sanitizeSvg } from "../app/lib/svg-sanitize";

// Usage: tsx scripts/convert-images.ts [--audit] [--out .generated/media]
// Default: convert each unique raster to AVIF + WebP (max 2560px wide) and write sanitised SVGs.
// --audit: verify every image on disk is in app/lib/media-manifest.ts with a matching hash; exits 1 on drift.

const roots = ["public", "src"];
const imagePattern = /\.(png|jpe?g|svg|ico|webp)$/i;
const maxWidth = 2560;
const args = process.argv.slice(2);
const outDir = args.includes("--out") ? args[args.indexOf("--out") + 1] : ".generated/media";

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
  return nested.flat().filter((file) => imagePattern.test(file)).sort();
}

const hashOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex").slice(0, 10);

async function audit(files: string[]) {
  const manifestFiles = new Map(mediaAssets.flatMap((asset) => asset.files.map((file) => [file, asset.hash] as const)));
  const problems: string[] = [];
  for (const file of files) {
    const hash = hashOf(await readFile(file));
    const expected = manifestFiles.get(file.split(path.sep).join("/"));
    if (!expected) problems.push(`Not in manifest: ${file} (${hash})`);
    else if (expected !== hash) problems.push(`Hash drift: ${file} is ${hash}, manifest has ${expected}`);
  }
  for (const file of manifestFiles.keys()) if (!files.includes(file)) problems.push(`Manifest file missing on disk: ${file}`);
  if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
  console.log(`Audit OK: ${files.length} files, ${mediaAssets.length} unique assets.`);
}

async function convert(files: string[]) {
  await mkdir(outDir, { recursive: true });
  const done = new Set<string>();
  let converted = 0;
  for (const file of files) {
    const bytes = await readFile(file);
    const hash = hashOf(bytes);
    if (done.has(hash)) continue;
    done.add(hash);
    if (/\.svg$/i.test(file)) {
      const clean = sanitizeSvg(bytes.toString("utf8"));
      if (!isSafeSvg(clean)) { console.warn(`Skipped unsafe SVG: ${file}`); continue; }
      await writeFile(path.join(outDir, `${hash}.svg`), clean);
      converted += 1;
      continue;
    }
    // favicon.ico in this repo is a PNG payload; genuine multi-image ICO files are not decodable and are skipped.
    if (/\.ico$/i.test(file) && !(await sharp(bytes).metadata().then(() => true, () => false))) continue;
    const pipeline = () => sharp(bytes).rotate().resize({ width: maxWidth, withoutEnlargement: true });
    await pipeline().avif({ quality: 55 }).toFile(path.join(outDir, `${hash}.avif`));
    await pipeline().webp({ quality: 78 }).toFile(path.join(outDir, `${hash}.webp`));
    converted += 1;
  }
  console.log(`Converted ${converted} unique assets (of ${files.length} files) into ${outDir}.`);
}

async function main() {
  const files = (await Promise.all(roots.map(walk))).flat();
  if (args.includes("--audit")) await audit(files); else await convert(files);
}

main().catch((error) => { console.error(error); process.exit(1); });
