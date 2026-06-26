/* ============================================================
   renderer.js — DOM construction, 3D cards/chips, animations
   Reads the global `state` (defined in game.js) and updates DOM.
   ============================================================ */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

// ---------- atmosphere ----------
function buildStarfield() {
  const sf = $('#starfield');
  const frag = document.createDocumentFragment();
  for (let i = 0; i < 150; i++) {
    const s = document.createElement('div');
    s.className = 'star';
    const size = Math.random() < 0.85 ? 1 + Math.random() * 1.4 : 2 + Math.random() * 1.6;
    s.style.width = s.style.height = size.toFixed(1) + 'px';
    s.style.left = (Math.random() * 100).toFixed(2) + '%';
    s.style.top = (Math.random() * 100).toFixed(2) + '%';
    s.style.setProperty('--tw', (2.5 + Math.random() * 4).toFixed(1) + 's');
    s.style.animationDelay = (-Math.random() * 6).toFixed(1) + 's';
    if (Math.random() < 0.2) s.style.background = ['#cfe8ff', '#ffe9c8', '#e8d0ff'][Math.floor(Math.random() * 3)];
    frag.appendChild(s);
  }
  sf.appendChild(frag);
  scheduleShootingStar();
}
function scheduleShootingStar() {
  const delay = 6000 + Math.random() * 12000;
  setTimeout(() => { shootingStar(); scheduleShootingStar(); }, delay);
}
function shootingStar() {
  const sf = $('#starfield');
  const s = document.createElement('div');
  s.className = 'shooting';
  const x = 10 + Math.random() * 60, y = 5 + Math.random() * 30;
  s.style.left = x + '%'; s.style.top = y + '%';
  const angle = 20 + Math.random() * 15;
  s.style.transform = `rotate(${angle}deg)`;
  s.style.transition = 'transform 1.1s ease-in, opacity 1.1s';
  sf.appendChild(s);
  requestAnimationFrame(() => {
    s.style.transform = `rotate(${angle}deg) translate(${260 + Math.random() * 160}px, ${120 + Math.random() * 80}px)`;
    s.style.opacity = '0';
  });
  setTimeout(() => s.remove(), 1200);
}

// ---------- card elements ----------
function createCardEl(card, opts) {
  opts = opts || {};
  const el = document.createElement('div');
  el.className = 'card' + (opts.big ? ' big' : '') + (opts.community ? ' community-card' : '');
  if (opts.faceUp) el.classList.add('revealed');
  const colorClass = card ? card.color : 'dark';
  el.innerHTML = `
    <div class="card-inner">
      <div class="card-back"></div>
      <div class="card-face ${colorClass}">
        <div class="card-corner tl"><span class="cr-rank">${card ? card.label : ''}</span><span class="cr-suit">${card ? card.glyph : ''}</span></div>
        <div class="card-pip">${card ? card.glyph : ''}</div>
        <div class="card-corner br"><span class="cr-rank">${card ? card.label : ''}</span><span class="cr-suit">${card ? card.glyph : ''}</span></div>
      </div>
    </div>`;
  return el;
}

function setCardFace(el, card) {
  const face = el.querySelector('.card-face');
  face.className = 'card-face ' + card.color;
  el.querySelectorAll('.cr-rank').forEach((n) => (n.textContent = card.label));
  el.querySelectorAll('.cr-suit').forEach((n) => (n.textContent = card.glyph));
  el.querySelector('.card-pip').textContent = card.glyph;
}

function revealCardEl(el) {
  if (!el.classList.contains('revealed')) {
    el.classList.add('revealed');
    Sound.play('flip');
  }
}

// ---------- chips ----------
const CHIP_TIERS = [
  { v: 1000, base: '#c792ff', edge: '#7b50b8' },
  { v: 500,  base: '#ff6ec7', edge: '#a83b86' },
  { v: 100,  base: '#6ee7f0', edge: '#2f8c97' },
  { v: 25,   base: '#e8c66a', edge: '#9a7d3a' },
  { v: 5,    base: '#e6e0d0', edge: '#9a948a' }
];
function chipColorFor(amount) {
  for (const t of CHIP_TIERS) if (amount >= t.v) return t;
  return CHIP_TIERS[CHIP_TIERS.length - 1];
}
function makeChip(tier) {
  const c = document.createElement('div');
  c.className = 'chip';
  c.style.setProperty('--chip-base', tier.base);
  c.style.setProperty('--chip-edge', tier.edge);
  return c;
}
// render a small decorative stack representing `amount`
function renderChipStack(container, amount, maxChips) {
  container.innerHTML = '';
  if (amount <= 0) return;
  maxChips = maxChips || 5;
  // pick a spread of tiers to look interesting
  const tiers = [];
  let remaining = amount;
  for (const t of CHIP_TIERS) {
    while (remaining >= t.v && tiers.length < maxChips) { tiers.push(t); remaining -= t.v; }
  }
  if (tiers.length === 0) tiers.push(chipColorFor(amount));
  tiers.slice(0, maxChips).reverse().forEach((t, i) => {
    const c = makeChip(t);
    c.style.transform = `translateY(${-i * 4}px)`;
    c.style.zIndex = String(i);
    container.appendChild(c);
  });
}

// ---------- seat layout ----------
const SEAT_LAYOUTS = {
  3: [ {x:50,y:86}, {x:19,y:31}, {x:81,y:31} ],
  4: [ {x:50,y:87}, {x:14,y:50}, {x:50,y:21}, {x:86,y:50} ],
  5: [ {x:50,y:88}, {x:12,y:58}, {x:29,y:23}, {x:71,y:23}, {x:88,y:58} ]
};

function buildSeats(players) {
  const seats = $('#seats');
  seats.innerHTML = '';
  const layout = SEAT_LAYOUTS[players.length] || SEAT_LAYOUTS[4];

  players.forEach((p, i) => {
    const pos = layout[i];
    const pod = document.createElement('div');
    pod.className = 'pod' + (p.type === 'human' ? ' human' : '');
    if (pos.y < 40) pod.classList.add('depth-far');
    pod.style.left = pos.x + '%';
    pod.style.top = pos.y + '%';
    pod.style.setProperty('--pc', p.color || 'var(--violet)');
    pod.dataset.seat = i;

    // bet offset toward table centre
    const dx = 50 - pos.x, dy = 48 - pos.y;
    const len = Math.hypot(dx, dy) || 1;
    const bx = (dx / len) * 78, by = (dy / len) * 70;

    const abil = abilityInfo(p.ability);
    pod.innerHTML = `
      <div class="pod-cards"></div>
      <div class="pod-core">
        <div class="avatar"><span>${p.glyph}</span></div>
        <div class="pod-info">
          <div class="pod-name">${p.name}</div>
          ${p.title ? `<div class="pod-title">${p.title}</div>` : ''}
          <div class="pod-chips">0</div>
        </div>
        <div class="badges"></div>
        <div class="ability-pip" title="${abil.name}">${abil.glyph}</div>
      </div>
      <div class="pod-bet"><span class="bet-pile"></span><span class="bet-num">0</span></div>
      <div class="thinking"><i></i><i></i><i></i></div>
      <div class="status-tag"></div>`;
    const betEl = pod.querySelector('.pod-bet');
    betEl.style.left = '50%'; betEl.style.top = '50%';
    betEl.style.setProperty('--bx', bx + 'px');
    betEl.style.setProperty('--by', by + 'px');
    betEl.style.transform = `translate(calc(-50% + var(--bx)), calc(-50% + var(--by)))`;
    seats.appendChild(pod);
  });
}

function podEl(seat) { return $(`.pod[data-seat="${seat}"]`); }

// ---------- HUD / state render ----------
const STREET_LABELS = { preflop: 'Pre-Flop', flop: 'The Flop', turn: 'The Turn', river: 'The River', showdown: 'Showdown' };

function renderHud() {
  $('#hud-street .v').textContent = STREET_LABELS[state.street] || '—';
  $('#hud-hand .v').textContent = state.handNumber;
  $('#hud-blinds').textContent = `Blinds ${state.smallBlind} / ${state.bigBlind}`;
}

function renderPot() {
  $('#pot-amount').textContent = formatChips(state.pot + pendingBetsTotal());
  renderChipStack($('#pot-chips'), state.pot, 6);
}
function pendingBetsTotal() {
  return state.players.reduce((s, p) => s + (p.bet || 0), 0);
}

function renderPlayers() {
  state.players.forEach((p, i) => {
    const pod = podEl(i);
    if (!pod) return;
    const chipsEl = pod.querySelector('.pod-chips');
    chipsEl.classList.toggle('cloaked', !!p.cloaked && p.type !== 'human');
    chipsEl.classList.toggle('low', p.chips > 0 && p.chips < state.bigBlind * 5);
    chipsEl.textContent = (p.cloaked && p.type !== 'human') ? '???' : formatChips(p.chips);

    pod.classList.toggle('folded', p.folded);
    pod.classList.toggle('out', p.chips <= 0 && p.folded);

    // bet display
    const betEl = pod.querySelector('.pod-bet');
    if (p.bet > 0 && !(p.cloaked && p.type !== 'human')) {
      betEl.classList.add('show');
      betEl.querySelector('.bet-num').textContent = formatChips(p.bet);
      renderChipStack(betEl.querySelector('.bet-pile'), p.bet, 4);
    } else if (p.bet > 0 && p.cloaked) {
      betEl.classList.add('show');
      betEl.querySelector('.bet-num').textContent = '?';
      betEl.querySelector('.bet-pile').innerHTML = '';
    } else {
      betEl.classList.remove('show');
    }

    // badges
    const badges = pod.querySelector('.badges');
    badges.innerHTML = '';
    if (i === state.dealerIndex) badges.innerHTML += '<div class="badge dealer">D</div>';
    if (i === state.sbIndex) badges.innerHTML += '<div class="badge sb">SB</div>';
    if (i === state.bbIndex) badges.innerHTML += '<div class="badge bb">BB</div>';

    // ability pip
    const pip = pod.querySelector('.ability-pip');
    pip.classList.toggle('spent', p.abilityUsed);
  });
  renderPot();
}

function setActivePod(seat) {
  $$('.pod').forEach((pod) => pod.classList.toggle('acting', +pod.dataset.seat === seat));
}
function clearActivePod() { $$('.pod').forEach((pod) => pod.classList.remove('acting')); }

function showThinking(seat) {
  const pod = podEl(seat);
  if (pod) pod.querySelector('.thinking').classList.add('show');
}
function hideThinking(seat) {
  const pod = podEl(seat);
  if (pod) pod.querySelector('.thinking').classList.remove('show');
}

function showStatus(seat, text, kind) {
  const pod = podEl(seat);
  if (!pod) return;
  const tag = pod.querySelector('.status-tag');
  tag.textContent = text;
  tag.className = 'status-tag show ' + (kind || '');
  clearTimeout(tag._t);
  tag._t = setTimeout(() => tag.classList.remove('show'), 2400);
}

// ---------- formatting ----------
function formatChips(n) {
  n = Math.round(n);
  if (n >= 10000) return (n / 1000).toFixed(n % 1000 === 0 ? 0 : 1) + 'k';
  return n.toLocaleString('en-US');
}

// ---------- geometry helpers ----------
function centerOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

// ---------- deal animations ----------
function dealOrigin() {
  return centerOf($('#table-wrap'));
}

// fly a card-back clone from origin to a target element, return promise
function flyCardTo(targetEl, fromXY) {
  return new Promise((resolve) => {
    const fly = document.createElement('div');
    fly.className = 'fly-card';
    const from = fromXY || dealOrigin();
    fly.style.left = (from.x - 29) + 'px';
    fly.style.top = (from.y - 41) + 'px';
    fly.style.transform = 'scale(.5) rotate(' + (Math.random() * 40 - 20) + 'deg)';
    fly.style.opacity = '0.2';
    $('#fx-layer').appendChild(fly);
    const to = centerOf(targetEl);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        fly.style.opacity = '1';
        fly.style.transform = `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(1) rotate(0deg)`;
      });
    });
    setTimeout(() => { fly.remove(); resolve(); }, 430);
  });
}

// Deal hole cards to all players (animated)
async function dealHoleCards(players) {
  // create empty slots first (hidden) so we have target rects
  players.forEach((p, i) => {
    const pod = podEl(i);
    const cont = pod.querySelector('.pod-cards');
    cont.innerHTML = '';
    p._cardEls = [];
    for (let c = 0; c < 2; c++) {
      const faceUp = false;
      const el = createCardEl(p.holeCards[c], { big: p.type === 'human', faceUp });
      el.style.visibility = 'hidden';
      cont.appendChild(el);
      p._cardEls.push(el);
    }
  });

  // deal in rounds (one card to each, twice) like a real dealer
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const el = p._cardEls[round];
      await flyCardTo(el);
      el.style.visibility = 'visible';
      el.classList.add('dealt-pop');
      Sound.play('deal');
      await wait(70);
    }
  }
}

// reveal the human's hole cards
async function revealOwnCards(player) {
  for (const el of player._cardEls) {
    revealCardEl(el);
    await wait(120);
  }
}

// Deal community cards for a street
async function dealCommunity(cards, startIndex) {
  const cont = $('#community');
  for (let k = 0; k < cards.length; k++) {
    const el = createCardEl(cards[startIndex + k], { community: true, faceUp: false });
    el.style.visibility = 'hidden';
    cont.appendChild(el);
    await flyCardTo(el);
    el.style.visibility = 'visible';
    el.classList.add('dealt-pop');
    Sound.play('deal');
    await wait(120);
    revealCardEl(el);
    await wait(180);
  }
}

function communityCardEls() { return $$('#community .card'); }

// ---------- chip movement ----------
function flyChip(fromXY, toXY, tier, delay) {
  return new Promise((resolve) => {
    const chip = document.createElement('div');
    chip.className = 'fly-chip';
    chip.style.setProperty('--chip-base', tier.base);
    chip.style.setProperty('--chip-edge', tier.edge);
    chip.style.background = `repeating-conic-gradient(from 0deg, ${tier.edge} 0 12deg, ${tier.base} 12deg 30deg)`;
    chip.style.boxShadow = `inset 0 0 0 3px ${tier.base}, inset 0 0 0 4px rgba(255,255,255,.25), 0 2px 6px rgba(0,0,0,.5)`;
    chip.style.left = (fromXY.x - 13) + 'px';
    chip.style.top = (fromXY.y - 13) + 'px';
    $('#fx-layer').appendChild(chip);
    setTimeout(() => {
      requestAnimationFrame(() => {
        chip.style.transform = `translate(${toXY.x - fromXY.x}px, ${toXY.y - fromXY.y}px)`;
        chip.style.opacity = '0.85';
      });
    }, delay || 0);
    setTimeout(() => { chip.remove(); resolve(); }, (delay || 0) + 520);
  });
}

// move a player's bet chips into the pot
async function betToPodChips(seat, amount) {
  if (amount <= 0) return;
  const pod = podEl(seat);
  const from = centerOf(pod.querySelector('.pod-bet'));
  const to = centerOf($('#pot-display'));
  const tier = chipColorFor(amount);
  const n = Math.min(4, 1 + Math.floor(amount / state.bigBlind));
  const proms = [];
  for (let i = 0; i < n; i++) proms.push(flyChip(from, to, tier, i * 60));
  Sound.play('chip');
  await Promise.all(proms);
}

// collect all bets to the pot (end of street)
async function collectBetsToPot() {
  const proms = [];
  state.players.forEach((p, i) => {
    if (p.bet > 0) proms.push(betToPodChips(i, p.bet));
  });
  if (proms.length) { await Promise.all(proms); await wait(120); }
}

// award the pot to winners (chips fly out to them)
async function flyPotToWinners(seats) {
  const from = centerOf($('#pot-display'));
  const proms = [];
  seats.forEach((seat, idx) => {
    const pod = podEl(seat);
    const to = centerOf(pod.querySelector('.avatar'));
    const tier = CHIP_TIERS[idx % 3];
    for (let i = 0; i < 5; i++) proms.push(flyChip(from, to, chipColorFor(state.pot / seats.length), i * 70 + idx * 40));
  });
  Sound.fx.chipStack();
  await Promise.all(proms);
}

// ---------- log / toast ----------
function logLine(html, cls) {
  const log = $('#log');
  const line = document.createElement('div');
  line.className = 'log-line ' + (cls || '');
  line.innerHTML = html;
  log.appendChild(line);
  log.scrollTop = log.scrollHeight;
  while (log.children.length > 60) log.removeChild(log.firstChild);
}
function logStreet(name) { logLine(name, 'street'); }

let toastTimer = null;
function toast(msg, ms) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms || 2200);
}

// ---------- ability FX ----------
function abilityFX(originEl, color) {
  const c = color || '#c792ff';
  const center = originEl ? centerOf(originEl) : { x: innerWidth / 2, y: innerHeight / 2 };

  const flash = document.createElement('div');
  flash.className = 'ability-flash';
  flash.style.setProperty('--fc', c);
  flash.style.setProperty('--fx', (center.x / innerWidth * 100) + '%');
  flash.style.setProperty('--fy', (center.y / innerHeight * 100) + '%');
  document.body.appendChild(flash);
  setTimeout(() => flash.remove(), 1000);

  const wave = document.createElement('div');
  wave.className = 'shockwave';
  wave.style.setProperty('--fc', c);
  wave.style.left = center.x + 'px'; wave.style.top = center.y + 'px';
  wave.style.width = wave.style.height = '40px';
  document.body.appendChild(wave);
  setTimeout(() => wave.remove(), 1000);

  Sound.play('ability');
}

function sparkleBurst(el, color, count) {
  const center = centerOf(el);
  count = count || 14;
  for (let i = 0; i < count; i++) {
    const s = document.createElement('div');
    s.className = 'sparkle';
    s.textContent = ['✦', '✧', '★', '◆'][Math.floor(Math.random() * 4)];
    s.style.color = color || '#ffe9a8';
    s.style.left = (center.x + (Math.random() * 120 - 60)) + 'px';
    s.style.top = (center.y + (Math.random() * 60 - 30)) + 'px';
    s.style.fontSize = (10 + Math.random() * 14) + 'px';
    s.style.animationDelay = (Math.random() * 0.3) + 's';
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 1400);
  }
}

// ---------- action message ----------
function setActionMessage(msg, isPrompt) {
  const el = $('#action-message');
  el.textContent = msg;
  el.classList.toggle('prompt', !!isPrompt);
}
