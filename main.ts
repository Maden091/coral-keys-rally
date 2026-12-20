import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, readGameTree } from './vendor/makefun-game.ts';

const ROOT_DIR = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

function syncDir(src: string, dest: string): void {
  if (!existsSync(src)) {
    throw new Error(`Missing required directory: ${src}`);
  }
  if (resolve(src) === resolve(dest)) return;
  if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });
  cpSync(src, dest, { recursive: true });
}

function summarizeScreenshots(shotsDir: string): string[] {
  return readdirSync(shotsDir)
    .filter((name) => !name.startsWith('.'))
    .sort()
    .map((name) => {
      const size = statSync(join(shotsDir, name)).size;
      return `${name} (${size} B)`;
    });
}

mkdirSync(OUTPUT_DIR, { recursive: true });
const outGameDir = join(OUTPUT_DIR, 'game');
const outShotsDir = join(OUTPUT_DIR, 'screenshots');
syncDir(join(ROOT_DIR, 'game'), outGameDir);
syncDir(join(ROOT_DIR, 'screenshots'), outShotsDir);

const tree = readGameTree(outGameDir, {
  game_max_files: DOSSIER_CAPS.game_max_files,
  game_max_bytes: DOSSIER_CAPS.game_max_bytes,
});
const dossierBytes = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
const dossierPath = join(OUTPUT_DIR, 'dossier.json');
writeFileSync(dossierPath, dossierBytes);

const shots = summarizeScreenshots(outShotsDir);
console.log(`Coral Keys Rally v2 (Golden-Hour) dossier built at ${dossierPath}`);
console.log(`Game tree: ${tree.files.length} files, ${tree.totalBytes} bytes`);
console.log(`Screenshots (${shots.length}): ${shots.join(', ')}`);
console.log(`Dossier size: ${dossierBytes.byteLength} bytes`);
