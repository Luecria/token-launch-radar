const data = window.RADAR;
const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const usd = (value) => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const n = Number(value), abs = Math.abs(n);
  if (abs >= 1e12) return `$${(n / 1e12).toFixed(2).replace(/0+$/,'').replace(/\.$/,'')}T`;
  if (abs >= 1e9) return `$${(n / 1e9).toFixed(2).replace(/0+$/,'').replace(/\.$/,'')}B`;
  if (abs >= 1e6) return `$${(n / 1e6).toFixed(2).replace(/0+$/,'').replace(/\.$/,'')}M`;
  if (abs >= 1e3) return `$${(n / 1e3).toFixed(1).replace(/\.0$/,'')}K`;
  return `$${Math.round(n).toLocaleString('en-US')}`;
};
const pct = (v) => v === null || !Number.isFinite(Number(v)) ? '—' : `${Number(v) > 0 ? '+' : ''}${Number(v).toFixed(2)}%`;
const days = (v) => v === null || v === undefined ? 'Unknown' : `${v} days`;
const mult = (v) => `${Number(v).toFixed(3)}×`;
const category = (v) => v || 'Uncategorized';
function setRoute() {
  const hash = location.hash || '#/';
  $('board-view').hidden = !(hash === '#/' || hash === '');
  $('detail-view').hidden = !hash.startsWith('#/protocol/');
  $('category-view').hidden = hash !== '#/categories';
  $('live-view').hidden = hash !== '#/live';
  $('method-view').hidden = hash !== '#/method';
  $('stats').hidden = hash.startsWith('#/protocol/') || hash === '#/method';
  if (hash.startsWith('#/protocol/')) renderDetail(decodeURIComponent(hash.slice('#/protocol/'.length)));
  else if (hash === '#/categories') renderCategoryView();
  else if (hash === '#/live') renderLive();
  else if (hash === '#/method') renderMethod();
  else renderBoard();
  window.__shotReady = true;
}
function renderStats() {
  const total = data.rows.reduce((sum, r) => sum + r.implied_value_usd, 0);
  const top = data.rows[0];
  $('stats').innerHTML = [
    ['Watchlist', data.watchlist_size.toLocaleString('en-US')],
    ['Board protocols', data.board_size.toLocaleString('en-US')],
    ['Total implied value', usd(total)],
    ['Top protocol', top ? esc(top.name) : '—'],
  ].map(([label, value]) => `<div class="stat-card"><div class="label">${label}</div><div class="value">${value}</div></div>`).join('');
  $('as-of').textContent = `Snapshot as of ${data.as_of}`;
  $('data-source').textContent = `Data source: ${data.source} · Snapshot: ${data.as_of}`;
}
function initFilters() {
  const categories = [...new Set(data.rows.map(r => r.category).filter(Boolean))].sort();
  const chains = [...new Set(data.rows.flatMap(r => r.chains))].sort();
  $('category').innerHTML += categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  $('chain').innerHTML += chains.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  const params = new URLSearchParams(location.search);
  const query = params.get('q');
  if (query !== null && query.length > 0) $('search').value = query;
  for (const [key, id] of [['category', 'category'], ['chain', 'chain'], ['min_tvl', 'min-tvl'], ['sort', 'sort']]) {
    const value = params.get(key), control = $(id);
    if (value !== null && [...control.options].some(option => option.value === value)) control.value = value;
  }
  renderBoard();
  $('filters').addEventListener('input', renderBoard);
  $('filters').addEventListener('change', renderBoard);
}
// Board is sorted by implied value, highest first.
function chainChips(chains) {
  if (!chains.length) return '—';
  const visible = chains.slice(0, 4), remainder = chains.length - visible.length;
  return `<div class="chain-chips">${visible.map(c => `<span class="pill chain-chip" title="${esc(c)}">${esc(c)}</span>`).join('')}${remainder ? `<span class="pill chain-more" title="${remainder} more chains">+${remainder}</span>` : ''}</div>`;
}
function renderBoard() {
  if (!data) return;
  const search = $('search').value.trim().toLowerCase(), cat = $('category').value, chain = $('chain').value;
  const floor = Number($('min-tvl').value), sort = $('sort').value;
  let rows = data.rows.filter(r => (!search || `${r.name} ${r.slug} ${r.chains.join(' ')}`.toLowerCase().includes(search)) &&
    (!cat || r.category === cat) && (!chain || r.chains.includes(chain)) && r.tvl_usd >= floor);
  rows = [...rows].sort((a,b) => sort === 'tvl' ? b.tvl_usd - a.tvl_usd || a.rank - b.rank : sort === 'growth' ? (b.change_7d ?? -Infinity) - (a.change_7d ?? -Infinity) || a.rank - b.rank : sort === 'age' ? (b.age_days ?? -1) - (a.age_days ?? -1) || a.rank - b.rank : b.implied_value_usd - a.implied_value_usd || a.rank - b.rank);
  $('result-count').textContent = `${rows.length.toLocaleString('en-US')} protocols`;
  $('board-body').innerHTML = rows.length ? rows.map(r => `<tr data-slug="${esc(r.slug)}" tabindex="0" aria-label="View ${esc(r.name)} detail"><td><span class="rank-badge">${r.rank}</span></td><td><strong>${esc(r.name)}</strong><br><small>${esc(r.slug)}</small></td><td>${esc(category(r.category))}</td><td class="chain-cell">${chainChips(r.chains)}</td><td>${usd(r.tvl_usd)}</td><td class="${r.change_7d === null ? '' : r.change_7d >= 0 ? 'positive' : 'negative'}">${pct(r.change_7d)}</td><td><strong>${usd(r.implied_value_usd)}</strong></td></tr>`).join('') : '<tr><td colspan="7" class="empty">No protocols match these filters.</td></tr>';
  $('board-body').querySelectorAll('tr[data-slug]').forEach(row => {
    const open = () => { location.hash = `#/protocol/${encodeURIComponent(row.dataset.slug)}`; };
    row.addEventListener('click', open); row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
}
function renderCategoryView() {
  const groups = new Map();
  for (const row of data.rows) {
    const key = row.category;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const orderedGroups = [...groups.entries()].sort((a, b) => category(a[0]).localeCompare(category(b[0])));
  $('category-view').innerHTML = `<div class="section-heading"><h1>Top 10 by category</h1><a href="#/">← Radar board</a></div><p class="muted">Each list ranks protocols in that category by implied value from the sealed snapshot.</p><div class="category-grid">${orderedGroups.map(([key, protocols]) => {
    const top = protocols.slice().sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.rank - b.rank).slice(0, 10);
    return `<section class="category-card"><h2>${esc(category(key))}</h2><div class="table-wrap"><table><thead><tr><th>Rank</th><th>Protocol</th><th>Implied value</th></tr></thead><tbody>${top.map((row, index) => `<tr><td>${index + 1}</td><td><a href="#/protocol/${encodeURIComponent(row.slug)}">${esc(row.name)}</a></td><td>${usd(row.implied_value_usd)}</td></tr>`).join('')}</tbody></table></div></section>`;
  }).join('')}</div>`;
}
function detailFarmPlan(row) {
  const capital = row.tvl_usd >= 5e9 ? 250 : row.tvl_usd >= 1e9 ? 150 : row.tvl_usd >= 1e8 ? 100 : 50;
  const c = (row.category || '').toLowerCase();
  let action = `Deposit $${capital} USDC`;
  if (/lending|cdp|collateral/.test(c)) action = `Supply $${capital} USDC`;
  else if (/dex|yield/.test(c)) action = `Provide $${capital} of liquidity`;
  else if (/bridge/.test(c)) action = `Bridge $${capital} USDC`;
  else if (/restaking|staking/.test(c)) action = `Stake $${capital} of supported assets`;
  else if (/perpetual|derivative/.test(c)) action = `Deposit $${capital} as margin and hedge the position`;
  else if (/prediction/.test(c)) action = `Fund with $${capital} and place a small position`;
  else if (/curator|allocator/.test(c)) action = `Deposit $${capital} into a vault`;
  else if (/stable/.test(c)) action = `Mint or deposit $${capital} of the supported stablecoin`;
  else if (/rwa|real.world/.test(c)) action = `Mint $${capital} of a supported yield asset`;
  else if (/insurance/.test(c)) action = `Buy suitable cover using a $${capital} budget`;
  const holdDays = row.age_days === null ? 30 : row.age_days < 180 ? 60 : row.age_days < 365 ? 45 : 30;
  const chain = row.chains[0] || 'its main chain';
  return [
    `Create a fresh wallet and keep its seed phrase offline. Fund only the wallet you intend to use. Cost: under $3 gas. Time: 5 min.`,
    `${action} on ${row.name} using ${chain}. Verify the official application and review approvals and asset risks first. Cost: $${capital} + gas. Time: 15 min.`,
    `Perform one qualifying action each week, following the protocol’s published requirements and avoiding unnecessary trades. Cost: ~$2 gas/week. Time: 10 min/week.`,
    `Hold your eligible position for at least ${holdDays} days, checking its health and any changing participation requirements. Cost: capital stays in the position. Time: ${holdDays} days.`,
    `Check the protocol’s own points or rewards page. Claim only from the link published by the protocol itself. Cost: no fee to check. Time: 10 min.`,
    `Record the wallet, dates, positions and transaction hashes in a farm log so you can review participation later. Cost: nothing. Time: 5 min.`,
  ];
}
function renderDetail(slug) {
  const row = data.rows.find(r => r.slug === slug), target = $('detail-view');
  if (!row) { target.innerHTML = '<a class="back-link" href="#/">← Back to radar</a><h1>Protocol not found</h1>'; return; }
  const base = row.tvl_usd * data.model.base_multiple;
  const steps = detailFarmPlan(row);
  const byTvl = data.rows.slice().sort((a, b) => b.tvl_usd - a.tvl_usd || b.implied_value_usd - a.implied_value_usd || a.rank - b.rank);
  const tvlRank = byTvl.findIndex(protocol => protocol.slug === row.slug) + 1;
  const categoryPeers = data.rows.filter(protocol => protocol.category === row.category)
    .sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.rank - b.rank);
  const topPeers = categoryPeers.slice(0, 5);
  if (!topPeers.some(protocol => protocol.slug === row.slug)) topPeers.push(row);
  const categoryRanks = new Map(categoryPeers.map((protocol, index) => [protocol.slug, index + 1]));
  target.innerHTML = `<a class="back-link" href="#/">← Back to radar</a><h1>${esc(row.name)}</h1><p class="muted">Rank #${row.rank} · ${esc(row.slug)} · ${esc(category(row.category))}</p>
    <div class="detail-grid"><div class="detail-item"><span class="label">Implied value</span><strong>${usd(row.implied_value_usd)}</strong></div><div class="detail-item"><span class="label">TVL</span><strong>${usd(row.tvl_usd)}</strong></div><div class="detail-item"><span class="label">TVL rank</span><strong>#${tvlRank} of ${data.rows.length}</strong></div><div class="detail-item"><span class="label">7-day change</span><strong>${pct(row.change_7d)}</strong></div><div class="detail-item"><span class="label">Age</span><strong>${days(row.age_days)}</strong></div><div class="detail-item"><span class="label">Listed at</span><strong>${esc(row.listed_at || 'Unknown')}</strong></div><div class="detail-item"><span class="label">Chains</span><strong>${row.chains.map(c => `<span class="pill">${esc(c)}</span>`).join('') || 'Unknown'}</strong></div></div>
    <h2>Valuation breakdown</h2><p class="formula">${usd(row.tvl_usd)} TVL × ${mult(data.model.base_multiple)} base × ${mult(row.growth_multiplier)} growth × ${mult(row.maturity_multiplier)} maturity × ${mult(row.chain_multiplier)} chain reach ≈ <strong>${usd(row.implied_value_usd)}</strong></p><p class="muted">Base component before multipliers: ${usd(base)}. This is a comparative model estimate, not a prediction.</p>
    <h2>Category peers</h2><p class="muted">Top five by implied value${topPeers.length > 5 ? ', with the selected protocol included' : ''}.</p><div class="table-wrap"><table class="peer-table"><thead><tr><th>Category rank</th><th>Protocol</th><th>Implied value</th></tr></thead><tbody>${topPeers.map(peer => `<tr class="${peer.slug === row.slug ? 'is-current' : ''}"${peer.slug === row.slug ? ' aria-current="true"' : ''}><td>${categoryRanks.get(peer.slug)}</td><td>${esc(peer.name)}</td><td>${usd(peer.implied_value_usd)}</td></tr>`).join('')}</tbody></table></div>
    <h2>Participation plan</h2><ol>${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>`;
}
function renderLive() {
  const target = $('live-view');
  const rows = data.live;
  target.innerHTML = `<div class="section-heading"><h1>Live token view</h1><a href="#/">← Radar board</a></div><p class="muted">Tokens with market-cap data provide context alongside the pre-token board.</p><div class="table-wrap"><table><thead><tr><th>Protocol</th><th>Category</th><th>Chains</th><th>TVL</th><th>Market cap</th><th>FDV / TVL</th><th>7d %</th></tr></thead><tbody>${rows.length ? rows.map(r => { const ratio = r.mcap_usd !== null && r.tvl_usd > 0 ? `${(r.mcap_usd / r.tvl_usd).toFixed(2)}×` : '—'; return `<tr><td><strong>${esc(r.name)}</strong><br><small>${esc(r.slug)}</small></td><td>${esc(category(r.category))}</td><td>${r.chains.map(c => `<span class="pill">${esc(c)}</span>`).join('') || '—'}</td><td>${usd(r.tvl_usd)}</td><td>${usd(r.mcap_usd)}</td><td>${ratio}</td><td class="${r.change_7d === null ? '' : r.change_7d >= 0 ? 'positive' : 'negative'}">${pct(r.change_7d)}</td></tr>`; }).join('') : '<tr><td colspan="7" class="empty">No live token data in this snapshot.</td></tr>'}</tbody></table></div>`;
}
function renderMethod() {
  const m = data.model, target = $('method-view');
  target.innerHTML = `<a class="back-link" href="#/">← Back to radar</a><h1>Methodology</h1><p>The board estimates a relative implied value from protocol TVL, recent growth, listing maturity, and chain reach. It is a ranking heuristic, not an expected token price.</p>
    <p class="formula"><strong>Implied value = max($1, round(TVL × ${m.base_multiple} × growth × maturity × chain reach))</strong></p>
    <div class="detail-grid"><div class="detail-item"><span class="label">Base multiple</span><strong>${m.base_multiple}</strong></div><div class="detail-item"><span class="label">Growth weight</span><strong>${m.growth_weight}; weekly change clamped ${m.growth_floor}% to ${m.growth_cap}%</strong></div><div class="detail-item"><span class="label">Maturity</span><strong>${m.maturity_floor} to ${m.maturity_floor + m.maturity_range} over ${m.maturity_days} days</strong></div><div class="detail-item"><span class="label">Unknown age</span><strong>${m.unknown_age_days} days assumed</strong></div><div class="detail-item"><span class="label">Chain reach</span><strong>+2% per extra chain, capped at +10%</strong></div><div class="detail-item"><span class="label">Model version</span><strong>${esc(data.model_version)}</strong></div></div>
    <h2>Board coverage</h2><p>The sealed watchlist uses a TVL floor of ${usd(data.floor_usd)}. Up to 160 additional qualifying early protocols below that floor are included; those early rows are sorted by TVL before they are scored.</p><p>Farm steps are practical examples derived from category, chain, TVL and age. They do not imply that points, rewards or a token launch are confirmed.</p><p>Source: ${esc(data.source)} · As of ${esc(data.as_of)}.</p>`;
}
if (data) { renderStats(); initFilters(); window.addEventListener('hashchange', setRoute); setRoute(); }
else { $('app').innerHTML = '<section class="detail"><h1>Snapshot data unavailable</h1><p>Load the generated data.js file alongside this dashboard.</p></section>'; window.__shotReady = true; }
