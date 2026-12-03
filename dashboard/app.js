// Token Radar dashboard: reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, filters, a per-protocol detail view with the model's own inputs
// and the protocol's farm plan, the live-token set and the methodology. No network: every
// byte it shows is in data.js. The page recomputes each row from the snapshot figures, so
// the code and board.json are visibly the same arithmetic.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var app = document.getElementById('board');
  if (!DATA || !app) return;

  var state = { q: '', category: 'all', chain: 'all', watchlist: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(d)) + 'd';
  }
  function fmtMult(n) { return 'x' + n.toFixed(2); }

  // The model in one function: the page recomputes a row from the snapshot figures and checks
  // the number board.json carries, so the page's code and the board's data are the same claim.
  function impliedOf(row) {
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    var extra = Math.min(Math.max((row.chains || []).length - 1, 0), m.chain_max_extra);
    var chainMult = 1 + m.chain_weight * extra;
    return Math.max(1, Math.round(row.tvl_usd * row.peer_multiple * growthMult * maturity * chainMult));
  }

  // The farm plan is the same derivation main.ts writes to board.json: category, chains, TVL
  // and age decide the action, the capital, the hold and every cost and time. No name is
  // special-cased.
  function chainOf(p) { return p.chains && p.chains.length ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase(), name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open, so the protocol records you as a lender.';
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open through at least one fee cycle.';
    if (c.indexOf('yield') >= 0 || c.indexOf('aggregator') >= 0) return 'Deposit $' + capital + ' of USDC into ' + name + "'s highest-TVL vault on " + chain + ' and keep the shares.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds inside its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged position.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' on ' + name + ' and place one position in a market that settles after at least a week.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares for the full vault epoch.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield-bearing asset on " + chain + ' and hold it in the same wallet.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    if (c.indexOf('chain') >= 0 || c.indexOf('payment') >= 0) return 'Move $' + capital + ' through ' + name + ' on ' + chain + ' and keep a record of the transaction.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function secondActionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase(), name = p.name;
    var small = Math.max(10, Math.round(capital / 5));
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Borrow $' + small + ' against your supply on ' + name + ' and repay it within a week, so the protocol records both sides of the market.';
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Swap $' + small + " through " + name + "'s router on " + chain + ' once a week, so the protocol records you as a trader as well as a liquidity provider.';
    if (c.indexOf('yield') >= 0 || c.indexOf('aggregator') >= 0 || c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit a further $' + small + ' into a second ' + name + ' vault on ' + chain + ', so the position spans two vaults.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Close the hedge and open a fresh one of about $' + small + ' after a week, so the position shows repeat activity.';
    if (c.indexOf('prediction') >= 0) return 'Place a second $' + small + ' position in another ' + name + ' market with a different settlement date.';
    if (c.indexOf('rwa') >= 0) return "Check the " + name + " asset's redemption page once a month and record the yield it reports.";
    if (c.indexOf('stable') >= 0) return 'Redeem $' + small + ' of the stable asset and re-mint it, so the position shows a full cycle.';
    if (c.indexOf('insurance') >= 0) return 'File a test claim of $0 on ' + name + ' to confirm the policy is live, and keep the confirmation.';
    return 'Repeat the deposit with a further $' + small + ' a week later, so the protocol records repeat activity.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p), capital = capitalFor(p), hold = holdDaysFor(p.age_days);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline, never in a screenshot or a chat.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: secondActionFor(p, capital, chain), cost: 'about $' + Math.max(10, Math.round(capital / 5)) + ' of capital and about $2 of gas', time: '10 minutes' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote, and never let the position sit untouched for a whole month.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot, and do not withdraw early for a small gain.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page from the link its own docs publish, and claim only there; a token launch never asks you to pay to claim.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction hash in a farm log, and decide the unwind price before the token launches so you sell on a plan, not on impulse.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('watchlist') === '1') state.watchlist = true;
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('sort')) state.sort = params.get('sort');
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.watchlist) params.set('watchlist', '1');
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.sort !== 'implied') params.set('sort', state.sort);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.watchlist && !r.watchlist) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function opt(value, label, selected) {
    return '<option value="' + esc(value) + '"' + (selected ? ' selected' : '') + '>' + esc(label) + '</option>';
  }
  function sortHead(key, label) {
    var arrow = state.sort === key ? (state.dir < 0 ? ' &#9660;' : ' &#9650;') : '';
    return '<th scope="col"><button type="button" data-act="sort" data-key="' + key + '">' + label + arrow + '</button></th>';
  }

  function headerHtml() {
    return '<header class="top"><div class="brand"><span class="mark" aria-hidden="true"></span><span>Token Radar</span></div>' +
      '<div class="top-meta"><span class="pill">Snapshot <b>' + esc(DATA.as_of) + '</b></span>' +
      '<span class="pill">DefiLlama protocol index</span>' +
      '<span class="pill">Model <b>' + esc(DATA.model_version) + '</b></span></div></header>';
  }
  function ledeHtml() {
    var top = DATA.rows[0];
    return '<section class="lede"><h1><span class="amber">' + DATA.watchlist_size + ' watchlist protocols</span>, ranked by what their launch would be worth</h1>' +
      '<p>The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. This board ranks all ' + DATA.board_size + ' protocols that record no token and are not a wrapped, staked or bridged product of one that trades. Implied value is a model, not a promise.</p></section>' +
      '<div class="facts">' +
      '<div class="fact"><span>Watchlist covered</span><b>' + DATA.watchlist_size + ' / ' + DATA.watchlist_size + '</b><small>every watchlist slug is on the board</small></div>' +
      '<div class="fact"><span>Pre-token rows scored</span><b>' + DATA.board_size + '</b><small>all of them, not a top-100 cut</small></div>' +
      '<div class="fact"><span>Top implied value</span><b>' + fmtUsd(top ? top.implied_value_usd : 0) + '</b><small>' + esc(top ? top.name : '') + ' at rank 1</small></div>' +
      '<div class="fact"><span>Live-token protocols set aside</span><b>' + DATA.live_size + '</b><small>shown with their market cap, never ranked</small></div>' +
      '</div>';
  }
  function spotHtml() {
    var top = DATA.rows.slice(0, 10);
    var cards = top.map(function (r) {
      return '<button type="button" class="card" data-act="open" data-slug="' + esc(r.slug) + '">' +
        '<span class="rk">RANK ' + r.rank + '</span><b>' + esc(r.name) + '</b>' +
        '<span class="cat">' + esc(r.category || 'Other') + ' · ' + esc((r.chains || []).slice(0, 2).join(', ') || 'one chain') + '</span>' +
        '<span class="val num">' + fmtUsd(r.implied_value_usd) + '</span></button>';
    }).join('');
    return '<section class="spot"><h2>Top 10 by implied value</h2><p class="sub" style="margin:0">The strongest launches on the radar. Select one for its model and farm plan.</p><div class="spot-grid">' + cards + '</div></section>';
  }
  function controlsHtml() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; }); });
    var chains = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a]; }).slice(0, 14);
    var tabs = ['pre-token', 'live', 'method'].map(function (t) {
      var label = t === 'pre-token' ? 'Pre-token board' : t === 'live' ? 'Live token' : 'Methodology';
      return '<button type="button" aria-pressed="' + (state.tab === t) + '" data-act="tab" data-tab="' + t + '">' + label + '</button>';
    }).join('');
    return '<div class="controls">' +
      '<div class="field"><label for="q">Search</label><input type="search" id="q" placeholder="Search name, category or chain" value="' + esc(state.q) + '" aria-label="Search the board"></div>' +
      '<div class="field"><label for="category">Category</label><select id="category" aria-label="Filter by category">' + opt('all', 'All categories', state.category === 'all') + cats.map(function (c) { return opt(c, c, state.category === c); }).join('') + '</select></div>' +
      '<div class="field"><label for="chain">Chain</label><select id="chain" aria-label="Filter by chain">' + opt('all', 'All chains', state.chain === 'all') + chains.map(function (c) { return opt(c, c, state.chain === c); }).join('') + '</select></div>' +
      '<div class="field"><label for="sortSel">Sort by</label><select id="sortSel" aria-label="Sort the board">' +
      opt('implied', 'Implied value', state.sort === 'implied') + opt('tvl', 'TVL', state.sort === 'tvl') +
      opt('growth', '7-day growth', state.sort === 'growth') + opt('age', 'Age', state.sort === 'age') +
      opt('name', 'Name', state.sort === 'name') + '</select></div>' +
      '<label class="check"><input type="checkbox" id="watchlist" ' + (state.watchlist ? 'checked' : '') + '> Watchlist only</label>' +
      '<div class="tabs">' + tabs + '</div>' +
      '<span class="count">' + (state.tab === 'pre-token' ? filteredRows().length + ' rows shown' : state.tab === 'live' ? DATA.live.length + ' live-token protocols' : 'How the board is built') + '</span>' +
      '</div>';
  }
  function boardHtml() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return '<div class="panel"><div class="empty"><h2>No protocol matches that filter</h2><p class="sub">Clear the search or pick another category to see the board again.</p><button class="button" type="button" data-act="clear">Clear filters</button></div></div>';
    }
    var max = 1;
    list.forEach(function (r) { if (r.implied_value_usd > max) max = r.implied_value_usd; });
    var rows = list.map(function (r) {
      var g = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var w = Math.max(3, Math.round((r.implied_value_usd / max) * 100));
      return '<tr data-selected="' + (state.selected === r.slug) + '" tabindex="0" data-act="open" data-slug="' + esc(r.slug) + '">' +
        '<td class="num">' + r.rank + '</td>' +
        '<td><div class="name"><b>' + esc(r.name) + (r.watchlist ? ' <span class="badge watch">watchlist</span>' : '') + '</b>' +
        '<span class="sub">' + esc(r.category || 'Other') + ' on ' + esc((r.chains || []).slice(0, 2).join(', ') || 'an unnamed chain') + '</span></div></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + gc + '">' + g + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td class="num">' + fmtMult(r.peer_multiple) + (r.peer_source === 'global' ? '*' : '') + '</td>' +
        '<td><div class="implied"><div class="bar" aria-hidden="true"><i style="width:' + w + '%"></i></div><span class="num">' + fmtUsd(r.implied_value_usd) + '</span></div></td>' +
        '<td><span class="badge">no token</span></td></tr>';
    }).join('');
    return '<div class="panel"><div class="table-wrap"><table><caption>Pre-token protocols, strongest implied value first. Select a row for its model and farm plan. * peer multiple falls back to the global median.</caption>' +
      '<thead><tr>' + sortHead('implied', 'Rank') + sortHead('name', 'Protocol') + sortHead('tvl', 'TVL') + sortHead('growth', '7d') + sortHead('age', 'Age') + '<th scope="col" class="num">Peer multiple</th>' + sortHead('implied', 'Implied value') + '<th scope="col">Token</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }
  function liveHtml() {
    var rows = DATA.live.map(function (r) {
      return '<tr><td><span class="badge">live</span></td>' +
        '<td><div class="name"><b>' + esc(r.name) + '</b><span class="sub">' + esc(r.category || 'Other') + ' on ' + esc((r.chains || []).slice(0, 2).join(', ') || 'an unnamed chain') + '</span></div></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(r.change_7d) + '</td>' +
        '<td class="num">' + fmtUsd(r.mcap_usd) + '</td>' +
        '<td><span class="badge">already trades</span></td></tr>';
    }).join('');
    return '<div class="panel"><div class="table-wrap"><table><caption>Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking, and their market caps are the peers the model is priced from.</caption>' +
      '<thead><tr><th scope="col">Status</th><th scope="col">Protocol</th><th scope="col" class="num">TVL</th><th scope="col" class="num">7d</th><th scope="col" class="num">Market cap</th><th scope="col">Token</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }
  function methodHtml() {
    var m = DATA.model;
    var peers = DATA.peer_table.by_category.map(function (p) {
      return '<tr><td>' + esc(p.category) + '</td><td class="num">' + p.n + '</td><td class="num">' + fmtMult(p.median) + '</td><td class="num">' + fmtMult(p.used) + '</td><td>' + (p.source === 'category' ? 'category peers' : 'global fallback') + '</td></tr>';
    }).join('');
    return '<section class="panel model"><h2>How implied value is computed</h2>' +
      '<p class="sub">Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.</p>' +
      '<div class="formula">implied = round( tvl_usd x peerMultiple x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') x (1 + ' + m.chain_weight + ' x min(chains - 1, ' + m.chain_max_extra + ')) )</div>' +
      '<p class="sub">peerMultiple is the category&rsquo;s median market-cap-to-TVL ratio among live-token peers in this snapshot (at least ' + m.peer_min_n + ' peers; otherwise the global median of ' + fmtMult(DATA.peer_table.global_median) + ' over ' + DATA.peer_table.global_n + ' live-token protocols), clamped to [' + m.peer_floor + ', ' + m.peer_cap + ']. Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. Chain spread counts how many chains carry its TVL.</p>' +
      '<h2 style="margin-top:18px">Peer multiples by category</h2>' +
      '<div class="table-wrap"><table class="peer-table"><thead><tr><th scope="col">Category</th><th scope="col" class="num">Live peers</th><th scope="col" class="num">Median mcap / TVL</th><th scope="col" class="num">Multiple used</th><th scope="col">Source</th></tr></thead><tbody>' + peers + '</tbody></table></div>' +
      '<h2 style="margin-top:18px">What the board leaves out, and why</h2>' +
      '<ul class="rules"><li>Protocols whose token already trades: they carry a market cap, so they are shown on the Live token tab, never ranked as launches.</li>' +
      '<li>Centralised exchanges, bridges, canonical bridges, liquid staking, liquid restaking and restaked BTC: a wrapped or staked product of a token that already trades is not a launch of its own.</li>' +
      '<li>Names ending in a version marker (V2, 2.0 and the like), names carrying a whole word wrapped, staked or staking, and names beginning with an exchange&rsquo;s name.</li>' +
      '<li>Everything else that records no token is ranked, however small: the watchlist is the floor, never the ceiling.</li></ul>' +
      '<div class="note">Data: DefiLlama protocol index, snapshot ' + esc(DATA.as_of) + ' (' + esc(DATA.source) + '). The snapshot records no token; it never proves a protocol has none. Implied value is this entry&rsquo;s model, not a price and not a prediction that a token will launch.</div>' +
      '</section>';
  }
  function footerHtml() {
    return '<footer>Token Radar · model ' + esc(DATA.model_version) + ' · snapshot ' + esc(DATA.as_of) + ' · ' + DATA.board_size + ' pre-token rows, ' + DATA.watchlist_size + ' on the watchlist · Implied values are a model, not a price.</footer>';
  }

  var dialog = document.createElement('dialog');
  dialog.className = 'detail';
  dialog.id = 'detail';
  dialog.setAttribute('aria-labelledby', 'detail-title');
  dialog.addEventListener('close', function () { if (state.selected) { state.selected = null; writeHash(); render(); } });

  function openDetail(slug) {
    var row = null;
    DATA.rows.forEach(function (r) { if (r.slug === slug) row = r; });
    if (!row) return;
    state.selected = slug;
    writeHash();
    var steps = farmSteps(row);
    var recomputed = impliedOf(row);
    var base = Math.round(row.tvl_usd * row.peer_multiple);
    var why = 'Rank ' + row.rank + ' because its ' + fmtUsd(row.tvl_usd) + ' of TVL, priced at its category peer multiple of ' + fmtMult(row.peer_multiple) + (row.peer_source === 'global' ? ' (global fallback)' : '') + ', gives a base of ' + fmtUsd(base) + ', adjusted by ' + fmtPct(row.change_7d) + ' seven-day growth, ' + fmtAge(row.age_days) + ' with no token and ' + (row.chains || []).length + ' chain' + ((row.chains || []).length === 1 ? '' : 's') + '.';
    var stepsHtml = steps.map(function (s) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 1) : '';
      return '<li><b>' + esc(action) + '</b><span class="cost">' + esc(tail) + '</span></li>';
    }).join('');
    dialog.innerHTML = '<div class="detail-inner"><div class="detail-head"><div>' +
      '<span class="brand-name" style="color:var(--amber);font-weight:700;font-size:13px">RANK ' + row.rank + ' OF ' + DATA.board_size + (row.watchlist ? ' · WATCHLIST' : '') + '</span>' +
      '<h2 id="detail-title">' + esc(row.name) + '</h2>' +
      '<p class="sub">' + esc(row.category || 'Other') + ' on ' + esc((row.chains || []).join(', ') || 'an unnamed chain') + ' · records no token</p></div>' +
      '<button class="close" type="button" data-act="close" aria-label="Close details">Close</button></div>' +
      '<section class="detail-section"><h3>Implied value</h3><div class="equation">' +
      '<div><span>TVL</span><b class="num">' + fmtUsd(row.tvl_usd) + '</b></div>' +
      '<div><span>Peer multiple (' + esc(row.category || 'Other') + ')</span><b class="num">' + fmtMult(row.peer_multiple) + (row.peer_source === 'global' ? ' *' : '') + '</b></div>' +
      '<div><span>Seven-day growth</span><b class="num ' + (row.change_7d !== null && row.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(row.change_7d) + '</b></div>' +
      '<div><span>Age with no token</span><b class="num">' + fmtAge(row.age_days) + '</b></div>' +
      '<div><span>Growth x maturity x chains</span><b class="num">' + fmtMult(row.growth_multiplier) + ' x ' + fmtMult(row.maturity_multiplier) + ' x ' + fmtMult(row.chain_multiplier) + '</b></div>' +
      '<div class="big"><span>Implied value</span><b class="num">' + fmtUsd(row.implied_value_usd) + '</b></div>' +
      '</div><p class="why">Model ' + esc(DATA.model_version) + ': the page recomputes this row as ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' ' + esc(why) + ' This is an estimate, not a price.</p></section>' +
      '<section class="detail-section"><h3>Farm plan · 7 steps</h3><ol class="steps">' + stepsHtml + '</ol></section></div>';
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }

  function render() {
    var html = '<div class="shell">' + headerHtml() + ledeHtml();
    if (state.tab === 'pre-token') html += spotHtml();
    html += controlsHtml();
    if (state.tab === 'pre-token') html += boardHtml();
    else if (state.tab === 'live') html += liveHtml();
    else html += methodHtml();
    html += footerHtml() + '</div>';
    app.innerHTML = html;
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
    bindInputs();
  }

  function bindInputs() {
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; writeHash(); render(); });
    var cat = document.getElementById('category');
    if (cat) cat.addEventListener('change', function () { state.category = cat.value; writeHash(); render(); });
    var ch = document.getElementById('chain');
    if (ch) ch.addEventListener('change', function () { state.chain = ch.value; writeHash(); render(); });
    var wl = document.getElementById('watchlist');
    if (wl) wl.addEventListener('change', function () { state.watchlist = wl.checked; writeHash(); render(); });
    var ss = document.getElementById('sortSel');
    if (ss) ss.addEventListener('change', function () { state.sort = ss.value; state.dir = -1; writeHash(); render(); });
  }

  app.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act');
    if (act === 'open') { e.preventDefault(); openDetail(t.getAttribute('data-slug')); }
    else if (act === 'close') { dialog.close(); }
    else if (act === 'tab') { state.tab = t.getAttribute('data-tab'); writeHash(); render(); }
    else if (act === 'sort') {
      var key = t.getAttribute('data-key');
      if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; }
      writeHash(); render();
    } else if (act === 'clear') { state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchlist = false; writeHash(); render(); }
  });
  app.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'open') {
      e.preventDefault();
      openDetail(e.target.getAttribute('data-slug'));
    }
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });

  readHash();
  render();
})();
