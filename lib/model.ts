export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot { as_of: string; source: string; floor_usd: number; protocols: SnapshotProtocol[]; watchlist: string[] }
export interface ModelConstants {
  base_multiple: number; growth_weight: number; growth_floor: number; growth_cap: number;
  maturity_floor: number; maturity_range: number; maturity_days: number; unknown_age_days: number;
}
export interface FarmStep { text: string; cost: string; time: string }
export interface BoardRow extends SnapshotProtocol {
  rank: number; token_status: 'pre-token'; age_days: number | null; implied_value_usd: number;
  model: { base_multiple: number; growth_pct: number; growth_multiplier: number; maturity_multiplier: number; chain_multiplier: number; age_days: number | null };
  farm_steps: string[];
}
export interface RadarRow {
  rank: number; slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null; listed_at: string | null;
  age_days: number | null; implied_value_usd: number; growth_multiplier: number; maturity_multiplier: number; chain_multiplier: number;
}
export interface LiveRow { slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number; mcap_usd: number | null; change_7d: number | null }
export interface BoardSummary { watchlist_size: number; board_size: number; early_size: number; live_size: number }
export interface RadarData extends BoardSummary {
  as_of: string; source: string; floor_usd: number; model: ModelConstants; model_version: string; rows: RadarRow[]; live: LiveRow[];
}
export const MODEL: ModelConstants = { base_multiple: 0.25, growth_weight: 0.5, growth_floor: -60, growth_cap: 120, maturity_floor: 0.6, maturity_range: 0.4, maturity_days: 1095, unknown_age_days: 365 };
export const MODEL_VERSION = 'radar-1';
export const EARLY_ROWS = 160;
export const LIVE_ROWS = 24;
export const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
export const round4 = (n: number): number => Math.round(n * 10000) / 10000;
const clamp = (n: number, lo: number, hi: number): number => Math.min(Math.max(n, lo), hi);
const slugOrder = (a: { slug: string }, b: { slug: string }): number => a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
function dateTime(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const n = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(n) && new Date(n).toISOString().slice(0, 10) === value ? n : null;
}
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const end = dateTime(asOf), start = dateTime(listedAt);
  return end === null || start === null ? null : Math.max(0, Math.floor((end - start) / 86400000));
}
export function impliedValue(p: SnapshotProtocol, asOf: string, model: ModelConstants = MODEL) {
  const growthPct = clamp(p.change_7d ?? 0, model.growth_floor, model.growth_cap);
  const growthMult = 1 + growthPct / 100 * model.growth_weight;
  const age = ageDays(asOf, p.listed_at);
  const maturityMult = model.maturity_floor + clamp(age ?? model.unknown_age_days, 0, model.maturity_days) / model.maturity_days * model.maturity_range;
  const chainMult = 1 + 0.02 * clamp(p.chains.length - 1, 0, 5);
  const implied = Math.max(1, Math.round(p.tvl_usd * model.base_multiple * growthMult * maturityMult * chainMult));
  return { implied, growthPct, growthMult, maturityMult, chainMult, age };
}
export const isPreToken = (p: SnapshotProtocol): boolean => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
export const isRankable = (p: SnapshotProtocol): boolean => isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
export function capitalFor(p: SnapshotProtocol): number { return p.tvl_usd >= 5e9 ? 250 : p.tvl_usd >= 1e9 ? 150 : p.tvl_usd >= 1e8 ? 100 : 50; }
export function actionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase(), capital = capitalFor(p);
  if (/lending|cdp|collateral/.test(c)) return `Supply $${capital} USDC`;
  if (/dex|yield/.test(c)) return `Provide $${capital} of liquidity`;
  if (/bridge/.test(c)) return `Bridge $${capital} USDC`;
  if (/restaking|staking/.test(c)) return `Stake $${capital} of supported assets`;
  if (/perpetual|derivative/.test(c)) return `Deposit $${capital} as margin and hedge the position`;
  if (/prediction/.test(c)) return `Fund with $${capital} and place a small position`;
  if (/curator|allocator/.test(c)) return `Deposit $${capital} into a vault`;
  if (/stable/.test(c)) return `Mint or deposit $${capital} of the supported stablecoin`;
  if (/rwa|real.world/.test(c)) return `Mint $${capital} of a supported yield asset`;
  if (/insurance/.test(c)) return `Buy suitable cover using a $${capital} budget`;
  return `Deposit $${capital} USDC`;
}
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const capital = capitalFor(p), chain = p.chains[0] || 'its main chain';
  const holdDays = age === null ? 30 : age < 180 ? 60 : age < 365 ? 45 : 30;
  return [
    { text: 'Create a fresh wallet and keep its seed phrase offline. Fund only the wallet you intend to use.', cost: 'under $3 gas', time: '5 min' },
    { text: `${actionFor(p)} on ${p.name} using ${chain}. Verify the official application and review approvals and asset risks first.`, cost: `$${capital} + gas`, time: '15 min' },
    { text: 'Perform one qualifying action each week, following the protocol’s published requirements and avoiding unnecessary trades.', cost: '~$2 gas/week', time: '10 min/week' },
    { text: `Hold your eligible position for at least ${holdDays} days, checking its health and any changing participation requirements.`, cost: 'capital stays in the position', time: `${holdDays} days` },
    { text: 'Check the protocol’s own points or rewards page. Claim only from the link published by the protocol itself.', cost: 'no fee to check', time: '10 min' },
    { text: 'Record the wallet, dates, positions and transaction hashes in a farm log so you can review participation later.', cost: 'nothing', time: '5 min' },
  ];
}
export function stepText(step: FarmStep): string {
  const text = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  return text.length > 600 ? text.slice(0, 597) + '...' : text.padEnd(20, ' ');
}
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const chosen = new Map<string, SnapshotProtocol>();
  const protocols = new Map(snapshot.protocols.map(p => [p.slug, p]));
  for (const slug of snapshot.watchlist) { const p = protocols.get(slug); if (p) chosen.set(slug, p); }
  const early = snapshot.protocols.filter(p => isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || slugOrder(a, b)).slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);
  return [...chosen.values()].map(p => ({ p, score: impliedValue(p, snapshot.as_of, model) }))
    .sort((a, b) => b.score.implied - a.score.implied || slugOrder(a.p, b.p))
    .map(({ p, score: s }, i) => ({ ...p, rank: i + 1, token_status: 'pre-token', age_days: s.age,
      implied_value_usd: s.implied, model: { base_multiple: model.base_multiple, growth_pct: s.growthPct,
        growth_multiplier: s.growthMult, maturity_multiplier: s.maturityMult, chain_multiplier: s.chainMult, age_days: s.age },
      farm_steps: farmSteps(p, s.age).map(stepText) }));
}
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols.filter(p => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || slugOrder(a, b))
    .slice(0, LIVE_ROWS).map(({ slug, name, category, chains, tvl_usd, mcap_usd, change_7d }) => ({ slug, name, category, chains, tvl_usd, mcap_usd, change_7d }));
}
export function radarRow(row: BoardRow): RadarRow {
  const { rank, slug, name, category, chains, tvl_usd, change_7d, mcap_usd, listed_at, age_days, implied_value_usd } = row;
  return { rank, slug, name, category, chains, tvl_usd, change_7d, mcap_usd, listed_at, age_days, implied_value_usd,
    growth_multiplier: row.model.growth_multiplier, maturity_multiplier: row.model.maturity_multiplier, chain_multiplier: row.model.chain_multiplier };
}
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model), live = liveRows(snapshot), watch = new Set(snapshot.watchlist);
  return { board, radar: { as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd, model: { ...model }, model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length, board_size: board.length, early_size: board.filter(p => !watch.has(p.slug)).length,
    live_size: live.length, rows: board.map(radarRow), live } };
}
export class SnapshotError extends Error { constructor(message: string) { super(message); this.name = 'SnapshotError'; } }
export function parseSnapshot(text: string): Snapshot {
  let raw: any;
  try { raw = JSON.parse(text); } catch { throw new SnapshotError('Snapshot is not valid JSON'); }
  if (!raw || typeof raw !== 'object' || typeof raw.as_of !== 'string' || dateTime(raw.as_of) === null || typeof raw.source !== 'string' ||
      !Number.isSafeInteger(raw.floor_usd) || raw.floor_usd <= 0 || !Array.isArray(raw.protocols) ||
      !Array.isArray(raw.watchlist) || !raw.watchlist.every((v: unknown) => typeof v === 'string')) throw new SnapshotError('Invalid snapshot shape');
  const nullableString = (v: unknown): string | null => typeof v === 'string' ? v : null;
  const nullableNumber = (v: unknown): number | null => typeof v === 'number' && Number.isFinite(v) ? v : null;
  const protocols = raw.protocols.map((p: any, i: number): SnapshotProtocol => {
    if (!p || typeof p !== 'object' || typeof p.slug !== 'string' || !p.slug || typeof p.name !== 'string' || !p.name ||
        typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd) || p.tvl_usd < 0) throw new SnapshotError(`Invalid protocol at index ${i}`);
    return { slug: p.slug, name: p.name, category: nullableString(p.category), chains: Array.isArray(p.chains) ? p.chains.filter((c: unknown) => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd, change_7d: nullableNumber(p.change_7d), mcap_usd: nullableNumber(p.mcap_usd), listed_at: nullableString(p.listed_at),
      gecko_id: nullableString(p.gecko_id), symbol: nullableString(p.symbol) };
  });
  return { as_of: raw.as_of, source: raw.source, floor_usd: raw.floor_usd, protocols, watchlist: [...raw.watchlist] };
}
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map(r => r.slug));
  for (const slug of snapshot.watchlist) if (!slugs.has(slug)) return `Missing watchlist protocol: ${slug}`;
  if (board.length < 100) return `Board must contain at least 100 rows; got ${board.length}`;
  for (let i = 0; i < board.length; i++) {
    const row = board[i];
    if (row.rank !== i + 1) return `Invalid rank at row ${i + 1}`;
    if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd <= 0) return `Invalid implied value for ${row.slug}`;
    if (i && board[i - 1].implied_value_usd < row.implied_value_usd) return 'Board is not sorted by implied value';
    if (!Array.isArray(row.farm_steps) || row.farm_steps.length < 3 || row.farm_steps.length > 12 ||
      row.farm_steps.some(s => typeof s !== 'string' || s.length < 20 || s.length > 600)) return `Invalid farm steps for ${row.slug}`;
  }
  if (board.length >= 2 && board.every(r => r.implied_value_usd === board[0].implied_value_usd)) return 'All implied values are identical';
  return null;
}
export function dataScript(radar: RadarData): string { return 'window.RADAR=' + JSON.stringify(radar) + ';\n'; }
