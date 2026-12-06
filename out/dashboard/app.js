const data = window.RADAR;
const $ = (id) => document.getElementById(id);

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}
function usd(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  const trim = v => v.replace(/\.?0+$/, '');
  if (value >= 1e12) return '$' + trim((value / 1e12).toFixed(2)) + 'T';
  if (value >= 1e9) return '$' + trim((value / 1e9).toFixed(2)) + 'B';
  if (value >= 1e6) return '$' + trim((value / 1e6).toFixed(2)) + 'M';
  if (value >= 1e3) return '$' + (value / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return '$' + Math.round(value).toLocaleString('en-US');
}
function pct(v) { return v == null || !Number.isFinite(v) ? '—' : (v > 0 ? '+' : '') + v.toFixed(2) + '%'; }
function days(v) { return v == null ? 'Unknown' : `${v} days`; }
function mult(v) { return v.toFixed(3) + '×'; }
function category(v) { return v || 'Uncategorized'; }
function densityOf(row) { return row.implied_value_usd / row.tvl_usd; }
function fmtDensity(row) {
  const v = row.implied_value_usd / row.tvl_usd * 1e6;
  return '$' + Math.round(v).toLocaleString('en-US') + ' per $1M TVL';
}
function changeClass(v) { return v > 0 ? 'positive' : v < 0 ? 'negative' : ''; }
function protocolLink(row) { return `<a href="#/protocol/${encodeURIComponent(row.slug)}">${esc(row.name)}</a>`; }
const byImplied = (a, b) => b.implied_value_usd - a.implied_value_usd || a.rank - b.rank;

function setRoute() {
  const hash = location.hash;
  let view = 'board-view';
  if (hash.startsWith('#/protocol/')) {
    view = 'detail-view';
    let slug = hash.slice('#/protocol/'.length);
    try { slug = decodeURIComponent(slug); } catch { /* An invalid slug gets the not-found view. */ }
    renderDetail(slug);
  } else if (hash === '#/categories') { view = 'category-view'; renderCategoryView(); }
  else if (hash === '#/live') { view = 'live-view'; renderLive(); }
  else if (hash === '#/method') { view = 'method-view'; renderMethod(); }
  for (const id of ['board-view', 'detail-view', 'category-view', 'live-view', 'method-view']) $(id).hidden = id !== view;
  $('stats').hidden = view === 'detail-view' || view === 'method-view';
  window.__shotReady = true;
}
function renderStats() {
  const cards = [
    ['Watchlist', data.watchlist_size],
    ['Board protocols', data.board_size],
    ['Total implied value', usd(data.rows.reduce((sum, row) => sum + row.implied_value_usd, 0))],
    ['Top protocol', data.rows[0]?.name ?? '—'],
  ];
  $('stats').innerHTML = cards.map(([label, value]) => `<div class="stat-card"><div class="label">${esc(label)}</div><div class="value">${esc(value)}</div></div>`).join('');
  const ageDays = Math.max(0, Math.floor((Date.now() - Date.parse(data.as_of + 'T00:00:00Z')) / 86400000));
  $('as-of').textContent = `Snapshot as of ${data.as_of} · frozen competition snapshot, ${ageDays} days old`;
  $('data-source').textContent = `Data source: ${data.source} · Snapshot: ${data.as_of}`;
}
function initFilters() {
  const categories = [...new Set(data.rows.map(row => row.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const chains = [...new Set(data.rows.flatMap(row => row.chains))].sort((a, b) => a.localeCompare(b));
  $('category').innerHTML += categories.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('');
  $('chain').innerHTML += chains.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('');
  const params = new URLSearchParams(location.search);
  for (const [param, id] of [['q', 'search'], ['category', 'category'], ['chain', 'chain'], ['min_tvl', 'min-tvl'], ['sort', 'sort']]) {
    const value = params.get(param);
    if (value !== null && (id === 'search' || [...$(id).options].some(option => option.value === value))) $(id).value = value;
  }
  renderBoard();
  $('filters').addEventListener('input', renderBoard);
  $('filters').addEventListener('change', renderBoard);
  $('filters').addEventListener('submit', event => event.preventDefault());
}
function chainChips(chains) {
  if (!chains.length) return '—';
  const extra = chains.length - 4;
  return `<div class="chain-chips">${chains.slice(0, 4).map(chain => `<span class="pill" title="${esc(chain)}">${esc(chain)}</span>`).join('')}${extra > 0 ? `<span class="pill chain-more" title="${extra} more chains">+${extra}</span>` : ''}</div>`;
}
function renderBoard() {
  const query = $('search').value.trim().toLowerCase();
  const selectedCategory = $('category').value;
  const selectedChain = $('chain').value;
  const floor = Number($('min-tvl').value);
  const sort = $('sort').value;
  const rows = data.rows.filter(row => (!query || [row.name, row.slug, ...row.chains].join(' ').toLowerCase().includes(query)) && (!selectedCategory || row.category === selectedCategory) && (!selectedChain || row.chains.includes(selectedChain)) && row.tvl_usd >= floor);
  const nullLast = (a, b, key) => a[key] == null ? (b[key] == null ? 0 : 1) : b[key] == null ? -1 : b[key] - a[key];
  rows.sort((a, b) => {
    let difference;
    if (sort === 'tvl') difference = b.tvl_usd - a.tvl_usd;
    else if (sort === 'growth') difference = nullLast(a, b, 'change_7d');
    else if (sort === 'age') difference = nullLast(a, b, 'age_days');
    else if (sort === 'density') difference = densityOf(b) - densityOf(a);
    else difference = b.implied_value_usd - a.implied_value_usd;
    return difference || a.rank - b.rank;
  });
  $('result-count').textContent = `${rows.length.toLocaleString('en-US')} protocols`;
  $('board-body').innerHTML = rows.length ? rows.map(row => `<tr tabindex="0" role="link" data-slug="${esc(row.slug)}" aria-label="View ${esc(row.name)}"><td><span class="rank-badge">${row.rank}</span></td><td><strong>${esc(row.name)}</strong><br><small>${esc(row.slug)}</small></td><td>${esc(category(row.category))}</td><td class="chain-cell">${chainChips(row.chains)}</td><td>${usd(row.tvl_usd)}</td><td class="${changeClass(row.change_7d)}">${pct(row.change_7d)}</td><td><strong>${usd(row.implied_value_usd)}</strong><br><small>${fmtDensity(row)}</small></td></tr>`).join('') : '<tr><td colspan="7" class="empty">No protocols match these filters.</td></tr>';
  for (const row of $('board-body').querySelectorAll('tr[data-slug]')) {
    const go = () => { location.hash = '#/protocol/' + encodeURIComponent(row.dataset.slug); };
    row.addEventListener('click', go);
    row.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); go(); } });
  }
}
function renderCategoryView() {
  const groups = new Map();
  for (const row of data.rows) {
    const name = category(row.category);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(row);
  }
  $('category-view').innerHTML = `<a class="back-link" href="#/">← Back to radar</a><h1>Top 10 by category</h1><p class="muted">Each list ranks protocols in that category by implied value from the sealed snapshot.</p><div class="category-grid">${[...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, protocols]) => {
    const top10 = protocols.slice().sort(byImplied).slice(0, 10);
    const densest = protocols.slice().sort((a, b) => densityOf(b) - densityOf(a) || a.rank - b.rank)[0];
    return `<section class="category-card"><h2>${esc(name)}</h2><p class="muted">Densest: ${esc(densest.name)} — ${fmtDensity(densest)}</p><div class="table-wrap"><table><thead><tr><th>Rank</th><th>Protocol</th><th>Implied value</th></tr></thead><tbody>${top10.map((row, i) => `<tr><td>${i + 1}</td><td>${protocolLink(row)}</td><td>${usd(row.implied_value_usd)}</td></tr>`).join('')}</tbody></table></div></section>`;
  }).join('')}</div>`;
}
function detailFarmPlan(row) {
  const capital = row.tvl_usd >= 5e9 ? 250 : row.tvl_usd >= 1e9 ? 150 : row.tvl_usd >= 1e8 ? 100 : 50;
  const c = category(row.category).toLowerCase();
  let action;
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
  else action = `Deposit $${capital} USDC`;
  const holdDays = row.age_days == null ? 30 : row.age_days < 180 ? 60 : row.age_days < 365 ? 45 : 30;
  const chain = row.chains[0] || 'its main chain';
  return [
    'Create a fresh wallet, store its seed offline, and fund only the wallet you use. Cost: under $3 gas. Time: 5 min.',
    `${action} on ${row.name} using ${chain}; verify the official app and review approvals and risks. Cost: $${capital} + gas. Time: 15 min.`,
    "Perform one qualifying action each week per the protocol's published requirements; avoid unnecessary trades. Cost: ~$2 gas/week. Time: 10 min/week.",
    `Hold the position at least ${holdDays} days; check its health and changing requirements. Cost: capital stays in. Time: ${holdDays} days.`,
    "Check the protocol's own points/rewards page; claim only from the protocol's own link. Cost: no fee to check. Time: 10 min.",
    'Record wallet, dates, positions, and transaction hashes in a farm log. Cost: nothing. Time: 5 min.',
  ];
}
function detailItem(label, value) { return `<div class="detail-item"><span class="label">${esc(label)}</span><strong>${value}</strong></div>`; }
function renderDetail(slug) {
  const row = data.rows.find(row => row.slug === slug);
  const back = '<a class="back-link" href="#/">← Back to radar</a>';
  if (!row) { $('detail-view').innerHTML = back + '<h1>Protocol not found</h1>'; return; }
  const tvlRank = [...data.rows].sort((a, b) => b.tvl_usd - a.tvl_usd || a.rank - b.rank).findIndex(other => other.slug === slug) + 1;
  const densityRank = data.rows.slice().sort((a, b) => densityOf(b) - densityOf(a) || a.rank - b.rank).findIndex((r) => r.slug === row.slug) + 1;
  const peers = data.rows.filter(other => category(other.category) === category(row.category)).sort(byImplied);
  const shownPeers = peers.slice(0, 5);
  if (!shownPeers.some(peer => peer.slug === slug)) shownPeers.push(row);
  $('detail-view').innerHTML = `${back}<h1>${esc(row.name)}</h1><p class="muted">Rank #${row.rank} · ${esc(row.slug)} · ${esc(category(row.category))}</p><div class="detail-grid">${[
    ['Implied value', usd(row.implied_value_usd)], ['TVL', usd(row.tvl_usd)], ['TVL rank', `#${tvlRank} of ${data.rows.length}`], ['Value density', fmtDensity(row)], ['7-day change', `<span class="${changeClass(row.change_7d)}">${pct(row.change_7d)}</span>`], ['Age', days(row.age_days)], ['Listed at', esc(row.listed_at || 'Unknown')], ['Chains', chainChips(row.chains)],
  ].map(([label, value]) => detailItem(label, value)).join('')}</div><h2>Valuation breakdown</h2><p class="formula">${usd(row.tvl_usd)} TVL × ${mult(0.25)} base × ${mult(row.growth_multiplier)} growth × ${mult(row.maturity_multiplier)} maturity × ${mult(row.chain_multiplier)} chain reach ≈ ${usd(row.implied_value_usd)}</p><p class="muted">Value density ${fmtDensity(row)} — #${densityRank} densest of ${data.rows.length} by implied value per dollar of TVL.</p><p class="muted">Base component (TVL × 0.25): ${usd(row.tvl_usd * 0.25)}. This is a comparative model estimate, not a prediction.</p><h2>Category peers</h2><div class="table-wrap"><table class="peer-table"><thead><tr><th>Category rank</th><th>Protocol</th><th>Implied value</th></tr></thead><tbody>${shownPeers.map(peer => `<tr${peer.slug === slug ? ' class="is-current" aria-current="true"' : ''}><td>${peers.indexOf(peer) + 1}</td><td>${protocolLink(peer)}</td><td>${usd(peer.implied_value_usd)}</td></tr>`).join('')}</tbody></table></div><h2>Participation plan</h2><ol>${detailFarmPlan(row).map(step => `<li>${esc(step)}</li>`).join('')}</ol>`;
}
function renderLive() {
  $('live-view').innerHTML = `<a class="back-link" href="#/">← Back to radar</a><h1>Live token view</h1><p class="muted">Tokens with market-cap data provide context alongside the pre-token board.</p><div class="table-wrap"><table><thead><tr><th>Protocol</th><th>Category</th><th>Chains</th><th>TVL</th><th>Market cap</th><th>FDV / TVL</th><th>7d %</th></tr></thead><tbody>${data.live.length ? data.live.map(row => `<tr><td><strong>${esc(row.name)}</strong></td><td>${esc(category(row.category))}</td><td class="chain-cell">${chainChips(row.chains)}</td><td>${usd(row.tvl_usd)}</td><td>${usd(row.mcap_usd)}</td><td>${row.mcap_usd != null && Number.isFinite(row.mcap_usd) && row.tvl_usd > 0 ? (row.mcap_usd / row.tvl_usd).toFixed(2) + '×' : '—'}</td><td class="${changeClass(row.change_7d)}">${pct(row.change_7d)}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">No live tokens available.</td></tr>'}</tbody></table></div>`;
}
function renderMethod() {
  $('method-view').innerHTML = `<a class="back-link" href="#/">← Back to radar</a><h1>Methodology</h1><p>This ranking heuristic compares protocols using a transparent implied value model. It is not an expected token price.</p><p class="formula">Implied value = max($1, round(TVL × 0.25 × growth × maturity × chain reach))</p><div class="detail-grid">${[
    ['Base multiple', '0.25'], ['Growth weight', '0.5 with weekly change clamped -60% to 120%'], ['Maturity', '0.6 to 1.0 over 1095 days'], ['Unknown age', '365 days assumed'], ['Chain reach', '+2% per extra chain capped at +10%'], ['Model version', esc(data.model_version)],
  ].map(([label, value]) => detailItem(label, value)).join('')}</div><h2>Board coverage</h2><p>The sealed watchlist uses a TVL floor of ${usd(data.floor_usd)}. Up to 160 additional qualifying early protocols below that floor are included; those early rows are sorted by TVL before they are scored.</p><h2>Participation plan disclaimer</h2><p>Farm steps are practical examples based on category, chains, TVL, and age. They do not confirm points, rewards, or a token launch. Verify current requirements with each protocol and assess the risk of losing capital.</p><p>Source: ${esc(data.source)} · As of ${esc(data.as_of)}.</p>`;
}
if (data) {
  renderStats();
  initFilters();
  window.addEventListener('hashchange', setRoute);
  setRoute();
} else {
  $('app').innerHTML = '<h1>Snapshot data unavailable</h1><p>Load the generated data.js file alongside this dashboard.</p>';
  window.__shotReady = true;
}

// The explicit grid display on .stats takes precedence over the browser's hidden rule.
function syncStatsVisibility() {
  if (data) $('stats').style.display = $('stats').hidden ? 'none' : '';
}
window.addEventListener('hashchange', syncStatsVisibility);
syncStatsVisibility();
