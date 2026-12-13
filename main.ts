/** Build the frozen launch radar, offline dashboard, and canonical dossier. */
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

async function main() {
  let input = '/input';
  let out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const equal = arg.indexOf('=');
    const flag = equal < 0 ? arg : arg.slice(0, equal);
    if (flag !== '--input' && flag !== '--output') throw new Error(`Unknown argument: ${arg}`);
    const value = equal < 0 ? args[i + 1] : arg.slice(equal + 1);
    if (!value || value.startsWith('--')) {
      console.error(`Missing value for ${flag}`);
      process.exitCode = 2;
      return;
    }
    if (equal < 0) i++;
    if (flag === '--input') input = value;
    else out = value;
  }
  const inputFile = input.toLowerCase().endsWith('.json') ? input : join(input, 'snapshot.json');
  if (!existsSync(inputFile)) {
    console.error(`Input file does not exist: ${inputFile}`);
    process.exitCode = 2;
    return;
  }
  const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
  const { radar, board } = buildRadar(snapshot);
  const issue = boardIssue(board, snapshot);
  if (issue !== null) {
    console.error(issue);
    process.exitCode = 1;
    return;
  }
  const root = dirname(fileURLToPath(import.meta.url));
  const filesIn = directory => readdirSync(join(root, directory), { withFileTypes: true })
    .filter(entry => !entry.name.startsWith('.') && entry.isFile()).map(entry => entry.name);
  const screenshots = filesIn('screenshots');
  if (screenshots.length < 3) throw new Error('At least 3 screenshot files are required');
  for (const name of screenshots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) throw new Error(`Invalid screenshot filename: ${name}`);
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'board.json'), JSON.stringify({ rows: board }) + '\n');
  writeFileSync(join(out, 'data.js'), dataScript(radar));
  let written = 2;
  for (const directory of ['dashboard', 'screenshots']) {
    mkdirSync(join(out, directory), { recursive: true });
    for (const name of directory === 'screenshots' ? screenshots : filesIn(directory)) {
      copyFileSync(join(root, directory, name), join(out, directory, name));
      written++;
    }
  }
  const dossier = await buildDossier(out, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } });
  // The dossier is canonical JSON bytes: write directly, never JSON.stringify the byte array.
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Protocols: ${radar.rows.length + radar.live.length}; watchlist: ${radar.watchlist_size}; board rows: ${board.length}`);
  console.log(`Files written: ${written + 1} to ${out}`);
  console.log(`Dossier bytes: ${dossier.byteLength}`);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
