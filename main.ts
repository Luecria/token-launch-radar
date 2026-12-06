/**
 * Reads the sealed DefiLlama snapshot, scores pre-token protocols, and writes
 * a ranked board, offline dashboard, screenshots, and submission dossier.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

function fail(message: string, code = 1): never {
  console.error(message);
  process.exit(code);
}

function argument(name: string, fallback: string): string {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === name) {
      const value = args[i + 1];
      if (!value || value.startsWith('--')) fail(`Missing value for ${name}`, 2);
      return value;
    }
    if (args[i].startsWith(name + '=')) {
      const value = args[i].slice(name.length + 1);
      if (!value) fail(`Missing value for ${name}`, 2);
      return value;
    }
  }
  return fallback;
}

async function main() {
  const inputArg = argument('--input', '/input');
  const out = resolve(argument('--output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output'));
  const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
  if (!existsSync(inputFile)) fail(`Input snapshot does not exist: ${inputFile}`, 2);
  const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
  const { radar, board } = buildRadar(snapshot);
  const issue = boardIssue(board, snapshot);
  if (issue !== null) fail(issue);

  const root = fileURLToPath(new URL('.', import.meta.url));
  const screenshotDir = join(root, 'screenshots');
  const screenshots = readdirSync(screenshotDir, { withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.startsWith('.'));
  if (screenshots.length < 3) fail('At least three screenshots are required.');
  for (const screenshot of screenshots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(screenshot.name)) {
      fail(`Invalid screenshot filename: ${screenshot.name}`);
    }
  }

  mkdirSync(out, { recursive: true });
  const written: string[] = [];
  function write(name: string, text: string) {
    writeFileSync(join(out, name), text);
    written.push(name);
  }
  write('board.json', JSON.stringify({ rows: board }) + '\n');
  write('data.js', dataScript(radar));
  for (const directory of ['dashboard', 'screenshots']) {
    mkdirSync(join(out, directory), { recursive: true });
    for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      const name = join(directory, entry.name);
      copyFileSync(join(root, name), join(out, name));
      written.push(name);
    }
  }

  const dossier = await buildDossier(out, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 524288 },
    dashboard: { max_files: 400, max_bytes: 4194304 },
  });
  // buildDossier returns canonical JSON bytes; never JSON.stringify this array.
  writeFileSync(join(out, 'dossier.json'), dossier);
  written.push('dossier.json');
  console.log(`Protocols: ${snapshot.protocols.length}; watchlist: ${radar.watchlist_size}; board rows: ${board.length}`);
  console.log(`Files written to ${out}: ${written.join(', ')}`);
  console.log(`dossier.json: ${dossier.byteLength} bytes`);
}

main().catch(error => fail(error instanceof Error ? error.message : String(error)));
