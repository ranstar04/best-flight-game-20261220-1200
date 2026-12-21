// EMBERWING — Dusk Courier: entrypoint for the make.fun flight-game bounty.
// The playable game is the static site under game/ (no network, no build step).
// This program hands it in: it copies game/ and screenshots/ beside this file
// into the output directory and writes dossier.json with the vendored
// make.fun library, so the judge reads the same files a player opens.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the scorer's reference limits: at most four screenshots of
// 256 KiB each, a bounded game tree, and a bounded dossier text budget.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Preflight the entry before copying anything, so a broken hand-in fails
// here with a readable reason instead of inside the grader: the game must
// have its index page, and the screenshots must be three or four real
// images inside the scorer's per-file cap.
function preflight(): { gameFiles: number; gameBytes: number; shots: string[] } {
  const problems: string[] = [];
  const gameDir = join(here, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    problems.push('game/index.html is missing');
  }
  let gameFiles = 0;
  let gameBytes = 0;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) {
        gameFiles += 1;
        gameBytes += statSync(path).size;
      }
    }
  };
  if (existsSync(gameDir)) walk(gameDir);
  if (gameFiles > caps.game_max_files) {
    problems.push(`game/ holds ${gameFiles} files, over the ${caps.game_max_files} cap`);
  }
  if (gameBytes > caps.game_max_bytes) {
    problems.push(`game/ weighs ${gameBytes} bytes, over the ${caps.game_max_bytes} cap`);
  }

  const shotDir = join(here, 'screenshots');
  const shots = existsSync(shotDir)
    ? readdirSync(shotDir).filter(name => ['.png', '.jpg', '.jpeg'].includes(extname(name).toLowerCase())).sort()
    : [];
  if (shots.length < 3 || shots.length > caps.screenshots.max) {
    problems.push(`screenshots/ holds ${shots.length} images, the bounty asks for 3 or 4`);
  }
  for (const name of shots) {
    const size = statSync(join(shotDir, name)).size;
    if (size > caps.screenshots.max_bytes) {
      problems.push(`screenshots/${name} is ${size} bytes, over the ${caps.screenshots.max_bytes} cap`);
    }
  }

  if (problems.length > 0) {
    console.error('EMBERWING hand-in refused before copying:');
    for (const problem of problems) console.error(' -', problem);
    process.exit(1);
  }
  return { gameFiles, gameBytes, shots };
}

const checked = preflight();

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(
    `EMBERWING handed in: ${checked.gameFiles} game files (${checked.gameBytes} bytes), ` +
    `${checked.shots.length} screenshots (${checked.shots.join(', ')}), dossier.json -> ${out}`,
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('dossier refused:', err.message);
  process.exitCode = 1;
}
