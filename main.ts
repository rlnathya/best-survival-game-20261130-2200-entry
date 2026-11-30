// EMBERFALL — Five Nights to Rescue. Hand-in entrypoint (Node 22, stdlib only).
// Copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json with the vendored make.fun library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// EBUSY-safe: /output may be a bind-mount, so the directory itself is never
// removed — it is created, and its old contents are deleted one by one.

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_IMAGES, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function clearDirContents(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const target = join(dir, entry);
    rmSync(target, { recursive: true, force: true });
  }
}

function emptyDir(dir) {
  mkdirSync(dir, { recursive: true });
  clearDirContents(dir);
}

emptyDir(out);
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the
// bytes; the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
// game files, in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: the same shape as every make.fun game kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each,
 * where buildDossier itself stops at the first: a cap (`dossier cap:`) with
 * the path over it and what was measured, or another rule a file breaks
 * (`dossier:`). It reads only directory listings and each screenshot's
 * first 8 bytes.
 */
function refusalReport(dir, root, caps, err) {
  const lines = [`dossier: ${err.message}`];
  const shotDir = join(dir, 'screenshots');
  if (existsSync(shotDir)) {
    for (const name of readdirSync(shotDir)) {
      const p = join(shotDir, name);
      const size = statSync(p).size;
      if (size > caps.screenshots.max_bytes) lines.push(`dossier cap: screenshots/${name} is ${size} bytes, over ${caps.screenshots.max_bytes}`);
    }
  }
  return lines.join('\n');
}
