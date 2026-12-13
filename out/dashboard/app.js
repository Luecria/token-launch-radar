const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const trim = value => value.replace(/\.?0+$/, '');
function usd(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  const magnitude = Math.abs(value);
  for (const [unit, suffix] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) {
    if (magnitude >= unit) return `$${trim((value / unit).toFixed(2))}${suffix}`;
  }
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}
const pct = value => value == null ? '—' : `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
const days = value => value == null ? 'Unknown' : `${value.toLocaleString('en-US')} days`;
const mult = value => `${value.toFixed(3)}×`;
const category = row => row.category || 'Uncategorized';
const densityOf = row => row.tvl_usd > 0 ? row.implied_value_usd / row.tvl_usd : 0;
const fmtDensity = row => `$${Math.round(densityOf(row) * 1e6).toLocaleString('en-US')} per $1M TVL`;
const changeClass = value => value > 0 ? 'positive' : value < 0 ? 'negative' : '';
const protocolLink = row => `<a href="#/protocol/${encodeURIComponent(row.slug)}">${esc(row.name)}</a>`;
const farmCapital = row => row.tvl_usd >= 5e9 ? 250 : row.tvl_usd >= 1e9 ? 150 : row.tvl_usd >= 1e8 ? 100 : 50;
function riskFlags(row) {
  const flags = [];
  const add = (label, note) => flags.push({ label, note });
  if (row.chains.length <= 1) add('Single chain', 'TVL sits on one chain, so one chain outage or incentive change hits the whole protocol.');
  if (row.age_days != null && row.age_days < 180) add('Young protocol', 'Listed under 180 days ago in the snapshot; little track record.');
  if (row.age_days == null) add('Unknown age', 'No listing date in the snapshot; maturity assumes 365 days.');
  if (row.change_7d != null && row.change_7d < -20) add('TVL dropping fast', 'TVL fell more than 20% in the snapshot week.');
  if (densityOf(row) > 0.26) add('High density', 'Implied value per TVL is in the board top range; the estimate is model-sensitive.');
  if (densityOf(row) < 0.15) add('Low density', 'Implied value per TVL is in the board bottom range.');
  if (row.tvl_usd < 1e7) add('Small TVL', 'Under $10M TVL; positions can be illiquid and volatile.');
  return flags;
}
function flagChips(row, cap = Infinity) {
  const flags = riskFlags(row);
  return `<div class="risk-chips">${flags.slice(0, cap).map(f => `<span class="risk-chip" title="${esc(f.note)}">${esc(f.label)}</span>`).join('')}${flags.length > cap ? `<span class="risk-chip" title="${esc(flags.slice(cap).map(f => f.label).join(', '))}">+${flags.length - cap}</span>` : ''}</div>`;
}
function flagNotes(row) {
  const flags = riskFlags(row);
  return flags.length ? `<ul class="risk-notes">${flags.map(f => `<li><span class="risk-chip">${esc(f.label)}</span> ${esc(f.note)}</li>`).join('')}</ul>` : 'None from snapshot data';
}
function chainChips(row, cap = 4) {
  return `<div class="chain-chips">${row.chains.slice(0, cap).map(c => `<span class="chain-chip" title="${esc(c)}">${esc(c)}</span>`).join('')}${row.chains.length > cap ? `<span class="chain-chip" title="${esc(row.chains.slice(cap).join(', '))}">+${row.chains.length - cap}</span>` : ''}</div>`;
}

const data = window.RADAR;
if (!data) {
  $('app').innerHTML = '<h1>Snapshot data unavailable</h1>';
  window.__shotReady = true;
} else {
  const rows = data.rows;
  const bySlug = new Map(rows.map(row => [row.slug, row]));
  const validPins = values => [...new Set(values)].filter(slug => bySlug.has(slug)).slice(0, 3);
  const query = new URLSearchParams(location.search);
  let pins = validPins((query.get('pin') || '').split(','));
  let filteredRows = [];
  let trayMessage = '';
  let trayTimer;
  const views = ['board', 'detail', 'category', 'compare', 'live', 'method'];
  const pinButton = row => `<button type="button" class="pin-button${pins.includes(row.slug) ? ' pinned' : ''}" data-pin="${esc(row.slug)}" aria-pressed="${pins.includes(row.slug)}" aria-label="${pins.includes(row.slug) ? 'Unpin' : 'Pin'} ${esc(row.name)}">${pins.includes(row.slug) ? 'Pinned ✓' : 'Pin'}</button>`;
  const sortedBy = (items, value) => [...items].sort((a, b) => {
    const av = value(a), bv = value(b);
    if (av == null && bv != null) return 1;
    if (bv == null && av != null) return -1;
    return (bv ?? 0) - (av ?? 0) || a.rank - b.rank;
  });
  const tvlOrder = sortedBy(rows, row => row.tvl_usd);
  const densityOrder = sortedBy(rows, densityOf);
  const age = Math.max(0, Math.floor((Date.now() - Date.parse(data.as_of)) / 86400000));
  $('as-of').textContent = `Snapshot as of ${data.as_of} · frozen competition snapshot, ${Number.isFinite(age) ? age : 0} days old`;
  $('data-source').textContent = `Data source: ${data.source} · Snapshot: ${data.as_of}`;
  $('stats').innerHTML = [
    ['Watchlist', data.watchlist_size], ['Board protocols', data.board_size],
    ['Total implied value', usd(rows.reduce((sum, row) => sum + row.implied_value_usd, 0))],
    ['Top protocol', rows[0]?.name ?? '—']
  ].map(([label, value]) => `<article class="stat-card"><span class="muted">${esc(label)}</span><strong>${esc(value)}</strong></article>`).join('');
  function populate(id, values) {
    $(id).insertAdjacentHTML('beforeend', values.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join(''));
  }
  populate('category', [...new Set(rows.map(category))].sort((a, b) => a.localeCompare(b)));
  populate('chain', [...new Set(rows.flatMap(row => row.chains))].sort((a, b) => a.localeCompare(b)));
  $('search').value = query.get('q') || '';
  for (const [id, key] of [['category', 'category'], ['chain', 'chain'], ['min-tvl', 'min_tvl'], ['sort', 'sort']]) {
    const value = query.get(key);
    if ([...$(id).options].some(option => option.value === value)) $(id).value = value;
  }
  function renderTray() {
    $('compare-tray').innerHTML = `<strong>Compare tray (${pins.length}/3):</strong>${pins.map(slug => `<span class="pinned-chip">${esc(bySlug.get(slug).name)}<button type="button" data-pin="${esc(slug)}" aria-label="Remove ${esc(bySlug.get(slug).name)}">×</button></span>`).join('')}${pins.length === 0 ? '<span class="muted">Pin up to 3 protocols to compare them side by side.</span>' : ''}${pins.length >= 2 ? `<a class="button" href="#/compare/${pins.map(encodeURIComponent).join(',')}">Compare →</a>` : ''}${pins.length ? '<button type="button" data-clear-pins>Clear</button>' : ''}${trayMessage ? `<span class="tray-message" role="status">${esc(trayMessage)}</span>` : ''}`;
  }
  function renderBoard() {
    const q = $('search').value.trim().toLowerCase();
    const matches = rows.filter(row => (!q || [row.name, row.slug, ...row.chains].join(' ').toLowerCase().includes(q)) && (!$('category').value || category(row) === $('category').value) && (!$('chain').value || row.chains.includes($('chain').value)) && row.tvl_usd >= Number($('min-tvl').value));
    const getters = { implied: row => row.implied_value_usd, tvl: row => row.tvl_usd, growth: row => row.change_7d, age: row => row.age_days, density: densityOf };
    filteredRows = sortedBy(matches, getters[$('sort').value] || getters.implied);
    $('result-count').textContent = `${filteredRows.length} protocols`;
    $('board-body').innerHTML = filteredRows.length ? filteredRows.map(row => `<tr tabindex="0" data-protocol="${esc(row.slug)}" aria-label="View ${esc(row.name)}"><td><span class="rank-badge">${row.rank}</span></td><td class="protocol-cell"><strong>${esc(row.name)}</strong><small>${esc(row.slug)}</small>${flagChips(row, 3)}</td><td class="category-cell">${esc(category(row))}</td><td class="chain-cell">${chainChips(row)}</td><td>${usd(row.tvl_usd)}</td><td class="${changeClass(row.change_7d)}">${pct(row.change_7d)}</td><td><strong>${usd(row.implied_value_usd)}</strong><small class="density-line">${fmtDensity(row)}</small></td><td>${pinButton(row)}</td></tr>`).join('') : '<tr><td colspan="8">No protocols match these filters.</td></tr>';
    renderTray();
  }
  function farmPlan(row) {
    const kind = category(row).toLowerCase();
    let action = 'Deposit USDC';
    if (/lending|cdp/.test(kind)) action = 'Supply USDC';
    else if (/dex|yield/.test(kind)) action = 'Provide liquidity';
    else if (/bridge/.test(kind)) action = 'Bridge USDC';
    else if (/restaking|staking/.test(kind)) action = 'Stake';
    else if (/perpetual|derivative/.test(kind)) action = 'Add margin and hedge exposure';
    else if (/prediction/.test(kind)) action = 'Fund the account and open a small position';
    else if (/curator|allocator/.test(kind)) action = 'Deposit into a vault';
    else if (/stable/.test(kind)) action = 'Mint or deposit a stablecoin';
    else if (/rwa|real.world/.test(kind)) action = 'Mint a yield asset';
    else if (/insurance/.test(kind)) action = 'Buy cover';
    const hold = row.age_days == null ? 30 : row.age_days < 180 ? 60 : row.age_days < 365 ? 45 : 30;
    return `<ol class="farm-plan"><li>Create a fresh wallet and keep its seed offline. Cost: under $3 gas. Time: 5 min.</li><li>${esc(action)} on ${esc(row.chains[0] || 'the protocol’s supported chain')}; verify the official app first. Cost: $${farmCapital(row)} capital + gas. Time: 15 min.</li><li>Perform a weekly qualifying action when the protocol offers one. Cost: about $2 gas/week. Time: 5 min/week.</li><li>Hold the position for ${hold} days and monitor exposure. Cost: capital remains at risk; variable fees. Time: ${hold} days.</li><li>Claim only from the protocol’s own page if a claim exists. Cost: variable claim gas. Time: 5 min.</li><li>Keep a farm log of transactions, fees, dates, and results. Cost: $0. Time: 5 min per update.</li></ol>`;
  }
  function peerTable(items, current) {
    return `<div class="table-wrap"><table><thead><tr><th>Rank</th><th>Protocol</th><th>Implied value</th></tr></thead><tbody>${items.map((row, index) => `<tr${row.slug === current ? ' class="current"' : ''}><td>${index + 1}</td><td>${protocolLink(row)}${row.slug === current ? ' · Current' : ''}</td><td>${usd(row.implied_value_usd)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function renderDetail(slug) {
    const row = bySlug.get(slug);
    if (!row) { $('detail-view').innerHTML = '<a href="#/">← Back to board</a><h1>Protocol not found</h1>'; return; }
    const peers = sortedBy(rows.filter(peer => category(peer) === category(row)), peer => peer.implied_value_usd).slice(0, 5);
    if (!peers.some(peer => peer.slug === slug)) peers.push(row);
    const metrics = [['Implied value', usd(row.implied_value_usd)], ['TVL', usd(row.tvl_usd)], ['TVL rank', `#${tvlOrder.indexOf(row) + 1} of ${rows.length}`], ['Value density', fmtDensity(row)], ['7-day change', `<span class="${changeClass(row.change_7d)}">${pct(row.change_7d)}</span>`], ['Age', days(row.age_days)], ['Listed at', esc(row.listed_at || 'Unknown')], ['Chains', chainChips(row)]];
    $('detail-view').innerHTML = `<a href="#/">← Back to board</a><article class="detail-card"><div class="section-heading"><h1>${esc(row.name)}</h1>${pinButton(row)}</div><p class="muted">Rank #${row.rank} · ${esc(row.slug)} · ${esc(category(row))}</p><div class="detail-grid">${metrics.map(([label, value]) => `<div><span class="muted">${label}</span><strong>${value}</strong></div>`).join('')}</div><h2>Risk flags</h2>${riskFlags(row).length ? flagNotes(row) : '<p>No risk flags from the snapshot data for this protocol.</p>'}<h2>Valuation breakdown</h2><div class="formula">${usd(row.tvl_usd)} TVL × 0.250× base × ${mult(row.growth_multiplier)} growth × ${mult(row.maturity_multiplier)} maturity × ${mult(row.chain_multiplier)} chain reach ≈ ${usd(row.implied_value_usd)}</div><p>#${densityOrder.indexOf(row) + 1} densest of ${rows.length} · ${fmtDensity(row)}.</p><p class="muted">Base component: ${usd(row.tvl_usd * 0.25)} (TVL × 0.250×), before growth, maturity, and chain reach.</p><h2>Category peers</h2>${peerTable(peers, slug)}<h2>Participation plan</h2>${farmPlan(row)}<p class="muted">Illustrative participation only. Fees, eligibility, and returns are uncertain; capital can be lost and no airdrop is guaranteed.</p></article>`;
  }
  function renderCategories() {
    const categories = [...new Set(rows.map(category))].sort((a, b) => a.localeCompare(b));
    $('category-view').innerHTML = `<h1>Top 10 by category</h1><div class="category-grid">${categories.map(name => {
      const members = rows.filter(row => category(row) === name);
      const densest = sortedBy(members, densityOf)[0];
      return `<article class="category-card"><h2>${esc(name)}</h2><p class="muted">Densest: ${esc(densest.name)} — ${fmtDensity(densest)}</p>${peerTable(sortedBy(members, row => row.implied_value_usd).slice(0, 10))}</article>`;
    }).join('')}</div>`;
  }
  function renderCompare() {
    const selected = pins.map(slug => bySlug.get(slug));
    const target = $('compare-view');
    if (selected.length < 2) { target.innerHTML = '<h1>Compare protocols</h1><p>Pin at least 2 protocols on the board to compare up to 3 side by side.</p><a href="#/">← Back to board</a>'; return; }
    const metrics = [
      ['Implied value', row => row.implied_value_usd, row => usd(row.implied_value_usd)],
      ['TVL', row => row.tvl_usd, row => usd(row.tvl_usd)],
      ['Value density', densityOf, fmtDensity],
      ['Category', null, row => esc(category(row))],
      ['Chains', row => row.chains.length, row => `${row.chains.length}: ${esc(row.chains.join(', '))}`],
      ['Age', row => row.age_days, row => days(row.age_days)],
      ['Growth 7d', row => row.change_7d, row => `<span class="${changeClass(row.change_7d)}">${pct(row.change_7d)}</span>`],
      ['Farm capital', row => -farmCapital(row), row => `$${farmCapital(row)}`],
      ['Risk flags', null, flagNotes]
    ];
    target.innerHTML = `<h1>Compare protocols</h1><table class="compare-table"><thead><tr><th scope="col">Metric</th>${selected.map(row => `<th scope="col">${protocolLink(row)}<small>Rank #${row.rank}</small></th>`).join('')}</tr></thead><tbody>${metrics.map(([label, score, format]) => {
      const values = score ? selected.map(score).filter(value => value != null) : [];
      const best = values.length ? Math.max(...values) : null;
      return `<tr><th scope="row">${label}</th>${selected.map(row => {
        const winner = score && best != null && score(row) != null && score(row) === best;
        return `<td${winner ? ' class="best"' : ''}>${winner ? '<span class="star" aria-label="Strongest value">★</span> ' : ''}${format(row)}</td>`;
      }).join('')}</tr>`;
    }).join('')}</tbody></table><p class="muted">★ marks the strongest value in each row; category and risk flags are context, not scored.</p><a href="#/">← Back to board</a>`;
  }
  function renderLive() {
    $('live-view').innerHTML = `<h1>Live tokens</h1><p class="muted">Top live protocols by snapshot market cap. The ratio uses market cap as supplied by the snapshot.</p><div class="table-wrap"><table><thead><tr><th>Protocol</th><th>Category</th><th>Chains</th><th>TVL</th><th>Market cap</th><th>FDV/TVL ratio</th><th>7d %</th></tr></thead><tbody>${data.live.map(row => `<tr><td><strong>${esc(row.name)}</strong><small>${esc(row.slug)}</small></td><td>${esc(category(row))}</td><td>${chainChips(row)}</td><td>${usd(row.tvl_usd)}</td><td>${usd(row.mcap_usd)}</td><td>${row.tvl_usd > 0 && row.mcap_usd != null ? `${(row.mcap_usd / row.tvl_usd).toFixed(2)}×` : '—'}</td><td class="${changeClass(row.change_7d)}">${pct(row.change_7d)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function renderMethod() {
    $('method-view').innerHTML = `<article class="detail-card"><h1>Methodology</h1><div class="formula">Implied value = max($1, round(TVL × 0.25 × growth × maturity × chain reach))</div><div class="detail-grid">${[['Base multiple', '0.25'], ['Growth weight', '0.5 clamped -60%..120%'], ['Maturity', '0.6..1.0 over 1095 days'], ['Unknown age', '365 days assumed'], ['Chain reach', '+2% per extra chain capped +10%'], ['Model version', data.model_version]].map(([label, value]) => `<div><span class="muted">${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('')}</div><h2>Board coverage</h2><p>The watchlist covers pre-token protocols above the ${usd(data.floor_usd)} TVL floor. The board includes up to 160 early rows alongside the leading watchlist protocols, ranked by implied value. Model: ${esc(data.model_version)}.</p><h2>Risk flags</h2><p>These are snapshot-derived heuristics, not a security audit or a prediction. Single chain means at most one listed chain (an empty chain list also triggers this conservative flag). Young protocol means a known age under 180 days. Unknown age means no listing date; the model assumes 365 days. TVL dropping fast means 7-day change below -20%. High density means implied value / TVL above 0.26; low density means below 0.15. These fixed density thresholds describe the board’s ranges and model sensitivity, not measured risk probabilities. Small TVL means below $10M. Missing growth does not trigger a drop flag.</p><h2>Compare and CSV export</h2><p>Pin up to 3 protocols for the side-by-side compare view. ★ marks every tied best value in a scored row: larger values win except farm capital, where lower wins; unknown ages and growth are never best. Category and risk flags provide context. Export filtered CSV downloads exactly the current filtered and sorted board, including whole-dollar value density per $1M TVL and snapshot-derived flag labels.</p><h2>Participation plans</h2><p>Plans use category, first listed chain, TVL-based capital tiers ($50, $100, $150, or $250), and age-based holding periods. They are illustrative, not investment advice. Verify official apps, understand contract and market risks, and never share a wallet seed. Participation can lose capital; eligibility, rewards, and airdrops are never guaranteed.</p><p class="muted">Source: ${esc(data.source)} · Snapshot: ${esc(data.as_of)}</p><a href="#/">← Back to board</a></article>`;
  }
  function route() {
    window.__shotReady = false;
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    let view = 'board';
    if (parts[0] === 'protocol') view = 'detail';
    else if (parts[0] === 'categories') view = 'category';
    else if (['compare', 'live', 'method'].includes(parts[0])) view = parts[0];
    for (const name of views) $(`${name}-view`).hidden = name !== view;
    const showStats = !['detail', 'method', 'compare'].includes(view);
    $('stats').hidden = !showStats;
    $('stats').style.display = showStats ? 'grid' : 'none';
    document.querySelectorAll('nav a').forEach(link => {
      if (link.hash === (view === 'category' ? '#/categories' : view === 'board' ? '#/' : `#/${view}`)) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    if (view === 'board') renderBoard();
    if (view === 'detail') {
      let slug = '';
      try { slug = decodeURIComponent(parts.slice(1).join('/')); } catch { /* Malformed paths resolve as unknown protocols. */ }
      renderDetail(slug);
    }
    if (view === 'category') renderCategories();
    if (view === 'compare') {
      if (parts.length > 1) pins = validPins(parts.slice(1).join('/').split(',').map(slug => { try { return decodeURIComponent(slug); } catch { return ''; } }));
      renderCompare();
      renderTray();
    }
    if (view === 'live') renderLive();
    if (view === 'method') renderMethod();
    window.__shotReady = true;
  }
  function togglePin(slug) {
    if (!bySlug.has(slug)) return;
    if (pins.includes(slug)) pins = pins.filter(pin => pin !== slug);
    else if (pins.length < 3) pins.push(slug);
    else {
      trayMessage = 'Compare holds up to 3 protocols — unpin one first.';
      clearTimeout(trayTimer);
      trayTimer = setTimeout(() => { trayMessage = ''; renderTray(); }, 3500);
    }
    renderBoard();
    if (!$('detail-view').hidden) renderDetail(slug);
  }
  document.addEventListener('click', event => {
    const pin = event.target.closest('[data-pin]');
    if (pin) { event.preventDefault(); event.stopPropagation(); togglePin(pin.dataset.pin); return; }
    if (event.target.closest('[data-clear-pins]')) { pins = []; trayMessage = ''; renderBoard(); return; }
    const row = event.target.closest('[data-protocol]');
    if (row) location.hash = `/protocol/${encodeURIComponent(row.dataset.protocol)}`;
  });
  $('board-body').addEventListener('keydown', event => {
    if (event.target.matches('[data-protocol]') && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      location.hash = `/protocol/${encodeURIComponent(event.target.dataset.protocol)}`;
    }
  });
  $('filters').addEventListener('submit', event => event.preventDefault());
  $('filters').addEventListener('input', renderBoard);
  $('filters').addEventListener('change', renderBoard);
  $('export-csv').addEventListener('click', () => {
    const quote = value => {
      const text = value == null ? '' : String(value);
      return /[,"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const header = ['rank', 'slug', 'name', 'category', 'chains', 'tvl_usd', 'change_7d', 'age_days', 'implied_value_usd', 'value_density_per_1m_tvl', 'risk_flags'];
    const csv = [header, ...filteredRows.map(row => [row.rank, row.slug, row.name, row.category, row.chains.join(';'), row.tvl_usd, row.change_7d, row.age_days, row.implied_value_usd, Math.round(densityOf(row) * 1e6), riskFlags(row).map(flag => flag.label).join(';')])].map(line => line.map(quote).join(',')).join('\r\n') + '\r\n';
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'token-radar-board.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  window.addEventListener('hashchange', route);
  route();
}
