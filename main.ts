/** Token Launch Radar: turn a sealed DefiLlama snapshot into a ranked board,
 * an offline dashboard, screenshots, and a make.fun submission dossier. */
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

function fail(message: string, code = 1): never { console.error(`Token Launch Radar: ${message}`); process.exit(code); }
function argument(name: string, fallback: string): string {
  const args = process.argv.slice(2);
  const inline = args.find(a => a.startsWith(name + '='));
  if (inline) return inline.slice(name.length + 1);
  const index = args.indexOf(name);
  if (index === -1) return fallback;
  if (!args[index + 1] || args[index + 1].startsWith('--')) fail(`Missing value for ${name}`, 2);
  return args[index + 1];
}
async function main() {
  const inputArg = argument('--input', '/input');
  const out = resolve(argument('--output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output'));
  const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
  if (!existsSync(inputFile)) fail(`Snapshot missing: ${inputFile}`, 2);
  const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
  const { board, radar } = buildRadar(snapshot);
  const issue = boardIssue(board, snapshot);
  if (issue) fail(issue);
  const root = fileURLToPath(new URL('.', import.meta.url));
  const screenshotDir = join(root, 'screenshots');
  const shots = existsSync(screenshotDir) ? readdirSync(screenshotDir, { withFileTypes: true }).filter(e => e.isFile() && !e.name.startsWith('.')) : [];
  if (shots.length < 3) fail('At least three screenshot files are required in screenshots/');
  for (const shot of shots) if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(shot.name)) fail(`Invalid screenshot filename: ${shot.name}`);
  mkdirSync(out, { recursive: true });
  const written: string[] = [];
  function write(name: string, text: string) { writeFileSync(join(out, name), text); written.push(name); }
  write('board.json', JSON.stringify({ rows: board }) + '\n');
  write('data.js', dataScript(radar));
  for (const directory of ['dashboard', 'screenshots']) {
    const source = join(root, directory), destination = join(out, directory);
    mkdirSync(destination, { recursive: true });
    for (const entry of readdirSync(source, { withFileTypes: true })) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      const target = join(destination, entry.name);
      if (resolve(join(source, entry.name)) !== resolve(target)) copyFileSync(join(source, entry.name), target);
      written.push(`${directory}/${entry.name}`);
    }
  }
  const dossier = await buildDossier(out, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } });
  write('dossier.json', JSON.stringify(dossier) + '\n');
  console.log(`Protocols: ${snapshot.protocols.length}; watchlist: ${snapshot.watchlist.length}; board rows: ${board.length}`);
  console.log(`Files written to ${out}: ${written.join(', ')}`);
}
main().catch(error => fail(error instanceof Error ? error.message : String(error)));
