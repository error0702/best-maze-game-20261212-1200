// Lantern Maze — make.fun entrypoint (Node 22+).
// Copies game/ + screenshots/ into $MAKEFUN_OUTPUT_DIR and writes a
// dossier.json describing the three screenshots. Exits non-zero with a
// clear error when screenshots/ is empty or a file is missing, or when a
// screenshot is not a real PNG or JPEG (checked by magic bytes).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

function fail(message: string): never {
  console.error('main.ts: ' + message);
  process.exit(1);
}

function isImage(buffer: Buffer): boolean {
  return buffer.subarray(0, 4).equals(PNG_MAGIC) || buffer.subarray(0, 3).equals(JPEG_MAGIC);
}

function copyTree(srcDir: string, destDir: string, label: string): string[] {
  if (!fs.existsSync(srcDir)) fail(label + ' directory is missing: ' + srcDir);
  const copied: string[] = [];
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copied.push(...copyTree(src, dest, label));
    } else if (entry.isFile()) {
      fs.copyFileSync(src, dest);
      copied.push(path.relative(srcDir, src));
    }
  }
  return copied;
}

function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR;
  if (!outDir) fail('MAKEFUN_OUTPUT_DIR is not set');
  const out = path.resolve(outDir as string);

  const shotsDir = path.join(__dirname, 'screenshots');
  const shotFiles = fs.existsSync(shotsDir) ? fs.readdirSync(shotsDir).sort() : [];
  if (shotFiles.length === 0) {
    fail('screenshots/ holds no image — add the staged screenshots first (see shots.json)');
  }
  const expected = ['1-start.jpg', '2-play.jpg', '3-end.jpg'];
  for (const name of expected) {
    if (!shotFiles.includes(name)) fail('screenshots/' + name + ' is missing');
  }

  // Every screenshot must be a real PNG or JPEG, checked by magic bytes.
  let payloadBytes = 0;
  const images: { file: string; shot: string; seed: number; bytes: number }[] = [];
  const shotOf: Record<string, string> = {
    '1-start.jpg': 'start',
    '2-play.jpg': 'play',
    '3-end.jpg': 'end',
  };
  for (const name of expected) {
    const buffer = fs.readFileSync(path.join(shotsDir, name));
    if (!isImage(buffer)) {
      fail('screenshots/' + name + ' is not a PNG or JPEG image (its first bytes are not a PNG or JPEG signature)');
    }
    payloadBytes += buffer.length;
    images.push({ file: name, shot: shotOf[name], seed: 1, bytes: buffer.length });
  }

  // Cross-check against shots.json: every staged shot must have exactly
  // one screenshot file, and the dossier must describe the same shots.
  const shotsJsonPath = path.join(__dirname, 'shots.json');
  if (fs.existsSync(shotsJsonPath)) {
    const staged = JSON.parse(fs.readFileSync(shotsJsonPath, 'utf8')) as Record<string, string>;
    const stagedFiles = Object.keys(staged).sort();
    for (const name of stagedFiles) {
      if (!shotFiles.includes(name)) {
        fail('shots.json lists ' + name + ' but screenshots/' + name + ' is missing');
      }
    }
    for (const name of expected) {
      if (!(name in staged)) {
        fail('screenshots/' + name + ' exists but shots.json does not stage it');
      }
    }
    const dossierShots = images.map((i) => i.shot).sort();
    const stagedShots = stagedFiles.map((f) => shotOf[f]).sort();
    if (JSON.stringify(dossierShots) !== JSON.stringify(stagedShots)) {
      fail('dossier shots ' + dossierShots.join(',') + ' do not match shots.json ' + stagedShots.join(','));
    }
  }

  const gameFiles = copyTree(path.join(__dirname, 'game'), path.join(out, 'game'), 'game');
  const copiedShots = copyTree(shotsDir, path.join(out, 'screenshots'), 'screenshots');

  const dossier = {
    game: 'Lantern Maze',
    cover: 0,
    images,
  };
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'dossier.json'), JSON.stringify(dossier, null, 2) + '\n');

  console.log(
    'main.ts: copied ' +
      gameFiles.length +
      ' game files and ' +
      copiedShots.length +
      ' screenshots (' +
      payloadBytes +
      ' bytes) to ' +
      out
  );
}

main();
