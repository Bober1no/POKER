/* ============================================================
   game.js — Game state machine, betting, abilities, flow
   ============================================================ */

let state = null;
let humanResolver = null;   // resolves the human's pending decision
let foresightStrip = null;  // DOM strip for Oracle peeks

// ---------- setup ----------
function newGame(config) {
  const players = [];
  // human is always seat 0
  players.push({
    seat: 0, id: 'human', type: 'human',
    name: config.humanName || 'Traveller', title: '', glyph: '✦',
    color: '#e8c66a', ability: config.humanAbility,
    chips: config.startingChips, holeCards: [],
    bet: 0, committed: 0, folded: false, allIn: false, hasActed: false,
    abilityUsed: false, cloaked: false, eliminated: false, handStartChips: 0
  });
  // pick bot personalities
  const chosen = BOT_ORDER.slice(0, config.numOpponents);
  chosen.forEach((key, idx) => {
    const pr = PERSONALITIES[key];
    players.push({
      seat: idx + 1, id: key, type: 'bot', personality: pr,
      name: pr.name, title: pr.title, glyph: pr.glyph,
      color: pr.color, ability: pr.ability,
      chips: config.startingChips, holeCards: [],
      bet: 0, committed: 0, folded: false, allIn: false, hasActed: false,
      abilityUsed: false, cloaked: false, eliminated: false, handStartChips: 0
    });
  });

  state = {
    players,
    deck: [], community: [],
    pot: 0, street: 'preflop', handNumber: 0,
    dealerIndex: Math.floor(Math.random() * players.length),
    sbIndex: 0, bbIndex: 0,
    currentBet: 0, minRaise: config.bigBlind,
    smallBlind: config.bigBlind / 2, bigBlind: config.bigBlind,
    activeSeat: -1, lastAggressor: -1,
    startingChips: config.startingChips,
    handsUntilRaise: 8, busy: false
  };

  buildSeats(players);
  renderHud();
  renderPlayers();
  disableControls();
  $('#log').innerHTML = '';
  logLine('A new game begins beneath the cold stars.', 'gold');
  // wait one frame for layout, then start
  setTimeout(() => startHand(), 250);
}

// ---------- seat helpers ----------
function nextOccupiedSeat(from) {
  const n = state.players.length;
  for (let k = 1; k <= n; k++) {
    const s = (from + k) % n;
    if (!state.players[s].eliminated) return s;
  }
  return from;
}
function occupiedCount() { return state.players.filter((p) => !p.eliminated).length; }
function inHandPlayers() { return state.players.filter((p) => !p.folded && !p.eliminated); }
function countNonFolded() { return inHandPlayers().length; }
function activeOpponents(p) {
  return state.players.filter((o) => o !== p && !o.folded && !o.eliminated).length;
}
function livePot() { return state.pot + state.players.reduce((s, p) => s + p.bet, 0); }
// players who can still voluntarily act (not all-in)
function canStillAct() {
  return state.players.filter((p) => !p.folded && !p.eliminated && !p.allIn && p.chips > 0).length;
}

// ---------- start a hand ----------
async function startHand() {
  state.busy = true;
  state.handNumber++;
  state.street = 'preflop';
  state.community = [];
  state.pot = 0;
  state.currentBet = 0;
  state.minRaise = state.bigBlind;
  state.lastAggressor = -1;
  clearForesight();
  disableControls();
  $('#community').innerHTML = '';
  renderChipStack($('#pot-chips'), 0);

  // reset players
  state.players.forEach((p) => {
    p.holeCards = [];
    p.bet = 0; p.committed = 0;
    p.folded = p.eliminated;
    p.allIn = false; p.hasActed = false;
    p.cloaked = false;
    p.handStartChips = p.chips;
    p._cardEls = [];
    const pod = podEl(p.seat);
    if (pod) {
      pod.classList.remove('winner', 'acting');
      pod.querySelector('.pod-cards').innerHTML = '';
      pod.querySelector('.status-tag').classList.remove('show');
    }
  });

  // dealer + blinds
  state.dealerIndex = nextOccupiedSeat(state.dealerIndex);
  state.sbIndex = nextOccupiedSeat(state.dealerIndex);
  state.bbIndex = nextOccupiedSeat(state.sbIndex);

  // fresh deck
  state.deck = shuffle(createDeck());

  renderHud();
  renderPlayers();
  logStreet('Hand #' + state.handNumber + ' · Pre-Flop');
  setActionMessage('Dealing…');

  // deal hole cards
  const dealt = state.players.filter((p) => !p.eliminated);
  dealt.forEach((p) => { p.holeCards = [state.deck.pop(), state.deck.pop()]; });
  await dealHoleCards(dealt);

  // reveal human cards
  const human = state.players[0];
  if (!human.eliminated) await revealOwnCards(human);

  // post blinds
  postBet(state.players[state.sbIndex], state.smallBlind, true);
  showStatus(state.sbIndex, 'SB ' + formatChips(state.smallBlind), 'call');
  postBet(state.players[state.bbIndex], state.bigBlind, true);
  showStatus(state.bbIndex, 'BB ' + formatChips(state.bigBlind), 'call');
  state.currentBet = state.bigBlind;
  state.players[state.sbIndex].hasActed = false;
  state.players[state.bbIndex].hasActed = false;
  logLine(`<b>${state.players[state.sbIndex].name}</b> posts SB, <b>${state.players[state.bbIndex].name}</b> posts BB.`);
  Sound.play('chip');
  renderPlayers();

  await wait(300);

  const firstToAct = nextOccupiedSeat(state.bbIndex);
  const outcome = await runBetting(firstToAct);
  await resolveStreetOutcome(outcome);
}

// ---------- betting ----------
function postBet(p, amount) {
  amount = Math.max(0, Math.min(amount, p.chips));
  p.chips -= amount;
  p.bet += amount;
  p.committed += amount;
  if (p.chips <= 0) { p.chips = 0; p.allIn = true; }
  return amount;
}

function playerNeedsToAct(p) {
  if (p.folded || p.eliminated || p.allIn || p.chips <= 0) return false;
  if (!p.hasActed) return true;
  return p.bet < state.currentBet;
}
function anyoneNeedsToAct() { return state.players.some(playerNeedsToAct); }

// returns 'fold-win' | 'complete'
async function runBetting(startSeat) {
  let seat = startSeat;
  let guard = 0;
  const n = state.players.length;

  while (guard++ < n * 400) {
    if (countNonFolded() <= 1) return 'fold-win';
    if (!anyoneNeedsToAct()) return 'complete';

    const p = state.players[seat];
    if (playerNeedsToAct(p)) {
      state.activeSeat = seat;
      setActivePod(seat);
      renderPlayers();

      let decision;
      if (p.type === 'human') {
        setActionMessage('Your move, ' + p.name + '.', true);
        decision = await humanDecision(p);
      } else {
        decision = await botTurn(p);
      }
      await applyAction(p, decision);
      p.hasActed = true;
      clearActivePod();

      if (countNonFolded() <= 1) return 'fold-win';
    }
    seat = (seat + 1) % n;
  }
  return 'complete';
}

async function applyAction(p, d) {
  const seat = p.seat;
  hideThinking(seat);
  setActionMessage('');

  if (d.action === 'fold') {
    p.folded = true;
    showStatus(seat, 'Fold', 'fold');
    fadeCards(p);
    Sound.play('fold');
    logLine(`<b>${p.name}</b> folds.`);
  } else if (d.action === 'check') {
    showStatus(seat, 'Check', 'check');
    Sound.play('check');
    logLine(`<b>${p.name}</b> checks.`);
  } else if (d.action === 'call') {
    const toCall = Math.min(state.currentBet - p.bet, p.chips);
    postBet(p, toCall);
    const allInTxt = p.allIn ? ' (All-In)' : '';
    showStatus(seat, p.allIn ? 'All-In' : 'Call', p.allIn ? 'allin' : 'call');
    Sound.play(p.allIn ? 'allin' : 'call');
    logLine(`<b>${p.name}</b> calls ${formatChips(toCall)}${allInTxt}.`);
    await betToPodChips(seat, toCall);
  } else if (d.action === 'raise' || d.action === 'allin') {
    const prevBet = state.currentBet;
    let cost;
    if (d.action === 'allin') cost = p.chips;
    else cost = Math.min(d.amount - p.bet, p.chips);
    const moved = postBet(p, cost);

    if (p.bet > prevBet) {
      const inc = p.bet - prevBet;
      if (inc >= state.minRaise) state.minRaise = inc;
      state.currentBet = p.bet;
      state.lastAggressor = seat;
      // reopen action for everyone else still able to act
      state.players.forEach((o) => {
        if (o !== p && !o.folded && !o.eliminated && !o.allIn) o.hasActed = false;
      });
      const label = p.allIn ? 'All-In ' + formatChips(p.bet) : 'Raise ' + formatChips(p.bet);
      showStatus(seat, label, p.allIn ? 'allin' : 'raise');
      Sound.play(p.allIn ? 'allin' : 'raise');
      logLine(`<b>${p.name}</b> ${p.allIn ? 'shoves all-in for' : 'raises to'} ${formatChips(p.bet)}.`, 'gold');
    } else {
      // short all-in that doesn't reopen betting
      showStatus(seat, 'All-In', 'allin');
      Sound.play('allin');
      logLine(`<b>${p.name}</b> is all-in for ${formatChips(p.bet)}.`, 'gold');
    }
    await betToPodChips(seat, moved);
  }

  renderPlayers();
}

function fadeCards(p) {
  (p._cardEls || []).forEach((el) => el.classList.add('muck'));
}

// ---------- street progression ----------
async function resolveStreetOutcome(outcome) {
  clearActivePod();
  if (outcome === 'fold-win') {
    await endHandByFold();
    return;
  }
  // betting complete on this street — sweep the bets into the pot
  await collectBetsToPot();
  state.players.forEach((p) => { state.pot += p.bet; p.bet = 0; p.hasActed = false; });
  state.currentBet = 0;
  state.minRaise = state.bigBlind;
  renderPlayers();

  if (state.street === 'river') {
    await showdown();
    return;
  }

  // if betting is closed because players are all-in, run out the board face-up
  const runOut = canStillAct() <= 1;
  if (runOut) await revealAllInHands();

  await advanceStreet(runOut);
}

async function advanceStreet(runOut) {
  // burn (conceptually) then deal
  if (state.street === 'preflop') {
    state.street = 'flop';
    state.deck.pop(); // burn
    const flop = [state.deck.pop(), state.deck.pop(), state.deck.pop()];
    state.community.push(...flop);
    renderHud(); logStreet('The Flop');
    await dealCommunity(state.community, 0);
  } else if (state.street === 'flop') {
    state.street = 'turn';
    state.deck.pop();
    state.community.push(state.deck.pop());
    renderHud(); logStreet('The Turn');
    await dealCommunity(state.community, 3);
  } else if (state.street === 'turn') {
    state.street = 'river';
    state.deck.pop();
    state.community.push(state.deck.pop());
    renderHud(); logStreet('The River');
    await dealCommunity(state.community, 4);
  }
  Sound.play('turn');
  renderPlayers();
  await wait(runOut ? 600 : 250);

  // betting on the new street
  const firstToAct = firstActorPostflop();
  if (firstToAct < 0 || canStillAct() <= 1) {
    // no betting possible; continue running out / go to showdown
    await resolveStreetOutcome('complete');
  } else {
    const outcome = await runBetting(firstToAct);
    await resolveStreetOutcome(outcome);
  }
}

function firstActorPostflop() {
  // first player left of the dealer who can act
  const n = state.players.length;
  for (let k = 1; k <= n; k++) {
    const s = (state.dealerIndex + k) % n;
    const p = state.players[s];
    if (!p.folded && !p.eliminated && !p.allIn && p.chips > 0) return s;
  }
  return -1;
}

// ---------- showdown ----------
async function revealAllInHands() {
  setActionMessage('All in — revealing hands…');
  for (const p of inHandPlayers()) {
    for (const el of (p._cardEls || [])) revealCardEl(el);
  }
  await wait(700);
}

function computePots() {
  // build from committed amounts
  let remaining = state.players
    .filter((p) => p.committed > 0)
    .map((p) => ({ p, amt: p.committed }));
  const pots = [];
  while (remaining.length > 0) {
    const minAmt = Math.min(...remaining.map((x) => x.amt));
    let total = 0;
    for (const x of remaining) { total += minAmt; x.amt -= minAmt; }
    const eligible = remaining.filter((x) => !x.p.folded && !x.p.eliminated).map((x) => x.p);
    pots.push({ amount: total, eligible });
    remaining = remaining.filter((x) => x.amt > 0);
  }
  // merge consecutive pots with identical eligible sets
  const merged = [];
  for (const pot of pots) {
    const last = merged[merged.length - 1];
    if (last && sameSet(last.eligible, pot.eligible)) last.amount += pot.amount;
    else merged.push(pot);
  }
  return merged;
}
function sameSet(a, b) {
  if (a.length !== b.length) return false;
  const s = new Set(a.map((p) => p.seat));
  return b.every((p) => s.has(p.seat));
}

async function showdown() {
  state.street = 'showdown';
  renderHud();
  logStreet('Showdown');
  Sound.play('showdown');

  const contenders = inHandPlayers();
  // reveal all remaining hands
  for (const p of contenders) {
    for (const el of (p._cardEls || [])) revealCardEl(el);
    await wait(160);
  }
  await wait(300);

  // evaluate
  const evals = {};
  contenders.forEach((p) => {
    p.handResult = bestHand(p.holeCards.concat(state.community));
    evals[p.seat] = p.handResult;
  });

  const pots = computePots();
  const winnings = {};
  state.players.forEach((p) => (winnings[p.seat] = 0));

  pots.forEach((pot) => {
    if (pot.eligible.length === 0) return;
    let best = null;
    pot.eligible.forEach((p) => {
      if (!best || compareScores(p.handResult.score, best) > 0) best = p.handResult.score;
    });
    const winners = pot.eligible.filter((p) => compareScores(p.handResult.score, best) === 0);
    const share = Math.floor(pot.amount / winners.length);
    let remainder = pot.amount - share * winners.length;
    // distribute remainder starting left of dealer
    winners.sort((a, b) => seatOrderFromDealer(a.seat) - seatOrderFromDealer(b.seat));
    winners.forEach((w, i) => {
      winnings[w.seat] += share + (i < remainder ? 1 : 0);
    });
  });

  // apply + animate
  const winnerSeats = Object.keys(winnings).filter((s) => winnings[s] > 0).map(Number);
  await flyPotToWinners(winnerSeats.length ? winnerSeats : [contenders[0].seat]);

  winnerSeats.forEach((s) => {
    state.players[s].chips += winnings[s];
    podEl(s).classList.add('winner');
  });
  state.pot = 0;
  renderPlayers();

  // logs
  winnerSeats.forEach((s) => {
    const p = state.players[s];
    sparkleBurst(podEl(s).querySelector('.avatar'), p.color, 16);
    logLine(`<b>${p.name}</b> wins ${formatChips(winnings[s])} with ${p.handResult.name}.`, 'gold');
  });
  Sound.play(winnerSeats.includes(0) ? 'win' : 'lose');

  await wait(700);
  showSummary(contenders, winnings, winnerSeats);
}

function seatOrderFromDealer(seat) {
  const n = state.players.length;
  return (seat - state.dealerIndex - 1 + n * 2) % n;
}

// fold win — lone survivor takes the pot, no reveal
async function endHandByFold() {
  await collectBetsToPot();
  state.players.forEach((p) => { state.pot += p.bet; p.bet = 0; });
  renderPlayers();
  const winner = inHandPlayers()[0];
  const amount = state.pot;
  await flyPotToWinners([winner.seat]);
  winner.chips += amount;
  state.pot = 0;
  podEl(winner.seat).classList.add('winner');
  sparkleBurst(podEl(winner.seat).querySelector('.avatar'), winner.color, 12);
  renderPlayers();
  logLine(`<b>${winner.name}</b> takes the pot — ${formatChips(amount)} — uncontested.`, 'gold');
  Sound.play(winner.seat === 0 ? 'win' : 'fold');
  setActionMessage(winner.seat === 0 ? 'You scoop the pot.' : `${winner.name} scoops the pot.`);
  await wait(1400);
  finishHand();
}

// ---------- summary ----------
function showSummary(contenders, winnings, winnerSeats) {
  const board = $('#summary-board');
  board.innerHTML = '';
  state.community.forEach((c) => board.appendChild(createCardEl(c, { faceUp: true })));

  const handsEl = $('#summary-hands');
  handsEl.innerHTML = '';

  // order: winners first, then by hand strength (show everyone dealt into the hand)
  const ordered = state.players
    .filter((p) => !p.eliminated)
    .slice()
    .sort((a, b) => {
      const aw = winnerSeats.includes(a.seat) ? 1 : 0;
      const bw = winnerSeats.includes(b.seat) ? 1 : 0;
      if (aw !== bw) return bw - aw;
      const as = a.handResult ? a.handResult.score : [-1];
      const bs = b.handResult ? b.handResult.score : [-1];
      return compareScores(bs, as);
    });

  ordered.forEach((p) => {
    const win = winnerSeats.includes(p.seat);
    const delta = p.chips - p.handStartChips;
    const row = document.createElement('div');
    row.className = 'sum-row' + (win ? ' winner' : '') + (p.folded ? ' folded' : '');
    row.style.setProperty('--pc', p.color);
    const cardsHtml = document.createElement('div');
    cardsHtml.className = 'sum-cards';
    p.holeCards.forEach((c) => cardsHtml.appendChild(createCardEl(c, { faceUp: !p.folded })));
    const handName = p.folded ? 'Folded' : (p.handResult ? p.handResult.name : '—');
    row.innerHTML = `
      <div class="sum-av" style="--pc:${p.color}">${p.glyph}</div>
      <div class="sum-meta">
        <div class="sum-name">${p.name}${win ? ' 👑' : ''}</div>
        <div class="sum-hand">${handName}</div>
      </div>`;
    row.appendChild(cardsHtml);
    const res = document.createElement('div');
    res.className = 'sum-result ' + (delta > 0 ? 'plus' : delta < 0 ? 'minus' : '');
    res.textContent = (delta > 0 ? '+' : '') + formatChips(delta);
    row.appendChild(res);
    handsEl.appendChild(row);
  });

  const split = winnerSeats.length > 1;
  $('#summary-title').textContent = winnerSeats.includes(0)
    ? (split ? 'You Split the Pot' : 'You Win the Pot')
    : (split ? 'Split Pot' : state.players[winnerSeats[0]].name + ' Wins');

  $('#summary').classList.remove('hidden');
}

function closeSummaryAndContinue() {
  $('#summary').classList.add('hidden');
  finishHand();
}

// ---------- end of hand / game ----------
function finishHand() {
  clearForesight();
  // eliminations
  state.players.forEach((p) => {
    if (!p.eliminated && p.chips <= 0) {
      p.eliminated = true;
      p.folded = true;
      logLine(`<b>${p.name}</b> is out of chips — eliminated.`);
      const pod = podEl(p.seat);
      if (pod) pod.classList.add('folded');
    }
  });

  const human = state.players[0];
  const remaining = state.players.filter((p) => !p.eliminated);

  if (human.eliminated) { gameOver(false); return; }
  if (remaining.length === 1) { gameOver(remaining[0].seat === 0); return; }

  // blind escalation
  state.handsUntilRaise--;
  if (state.handsUntilRaise <= 0) {
    state.handsUntilRaise = 8;
    state.bigBlind = roundTo(state.bigBlind * 1.5, state.bigBlind >= 100 ? 50 : 10);
    state.smallBlind = state.bigBlind / 2;
    toast('Blinds raised to ' + formatChips(state.smallBlind) + ' / ' + formatChips(state.bigBlind));
    logLine(`The stakes rise — blinds now ${formatChips(state.smallBlind)} / ${formatChips(state.bigBlind)}.`, 'gold');
  }

  state.busy = false;
  setTimeout(() => startHand(), 400);
}

function roundTo(v, step) { return Math.max(step, Math.round(v / step) * step); }

function gameOver(humanWon) {
  state.busy = false;
  const go = $('#gameover');
  $('#gameover-title').textContent = humanWon ? 'Ascension' : 'The Void Claims You';
  $('#gameover-mark').textContent = humanWon ? '★' : '☄';
  $('#gameover-sub').textContent = humanWon
    ? 'You have taken every chip at the table. The stars are yours.'
    : 'Your stack has vanished into the dark. The others play on without you.';
  go.classList.remove('hidden');
  Sound.play(humanWon ? 'win' : 'lose');
}

// ---------- bot turn ----------
function botTurn(p) {
  return new Promise(async (resolve) => {
    showThinking(p.seat);
    setActionMessage(p.name + ' is thinking…');
    const delay = 650 + Math.random() * 850;
    await wait(delay);

    const numOpp = Math.max(1, activeOpponents(p));
    let evalCommunity = state.community;
    let eq = estimateEquity(p.holeCards, state.community, numOpp, 130);

    const toCall = state.currentBet - p.bet;
    const ctx = {
      pot: livePot(), toCall: Math.max(0, toCall), bigBlind: state.bigBlind,
      street: state.street, equity: eq, abilityUsed: p.abilityUsed
    };

    // maybe trigger ability
    if (!p.abilityUsed && botWantsAbility(p.personality, ctx)) {
      const res = await useBotAbility(p);
      if (res && typeof res.equity === 'number') eq = res.equity;
    }

    hideThinking(p.seat);

    const decision = decideAction(p.personality, {
      toCall: Math.max(0, toCall),
      pot: livePot(),
      minRaise: state.minRaise,
      currentBet: state.currentBet,
      bigBlind: state.bigBlind,
      street: state.street,
      playerChips: p.chips,
      alreadyIn: p.bet,
      activeOpponents: numOpp,
      equity: eq
    });
    resolve(decision);
  });
}

// ---------- abilities ----------
async function useBotAbility(p) {
  p.abilityUsed = true;
  const info = abilityInfo(p.ability);
  const pod = podEl(p.seat);
  const pip = pod.querySelector('.ability-pip');
  pip.classList.add('active');
  abilityFX(pod.querySelector('.avatar'), p.color);
  let result = {};

  if (p.ability === 'oracle') {
    // peek the next community card -> recompute equity with extra board card
    const nextCard = peekNextCommunityCard();
    if (nextCard) {
      const numOpp = Math.max(1, activeOpponents(p));
      const eqWith = estimateEquity(p.holeCards, state.community.concat([nextCard]), numOpp, 150);
      result.equity = eqWith;
    }
    toast(`${p.name} gazes into the void…`);
    logLine(`<b>${p.name}</b> invokes <i>Oracle</i> — foreseeing the deal.`, 'ability');
  } else if (p.ability === 'veil') {
    p.cloaked = true;
    toast(`${p.name} vanishes into shadow.`);
    logLine(`<b>${p.name}</b> draws the <i>Eclipse Veil</i> — her stack fades from sight.`, 'ability');
  } else if (p.ability === 'fortune') {
    // redraw the weaker hole card
    const idx = p.holeCards[0].rank <= p.holeCards[1].rank ? 0 : 1;
    const fresh = state.deck.pop();
    p.holeCards[idx] = fresh;
    const el = p._cardEls[idx];
    if (el) { el.classList.add('dealt-pop'); setCardFace(el, fresh); }
    sparkleBurst(pod.querySelector('.pod-cards'), p.color, 10);
    const numOpp = Math.max(1, activeOpponents(p));
    result.equity = estimateEquity(p.holeCards, state.community, numOpp, 130);
    toast(`${p.name} rewrites a card.`);
    logLine(`<b>${p.name}</b> calls on <i>Fate's Hand</i> — redrawing a card.`, 'ability');
  } else if (p.ability === 'mindseye') {
    toast(`${p.name} reads the table.`);
    logLine(`<b>${p.name}</b> opens the <i>Mind's Eye</i> — reading an opponent.`, 'ability');
    // mechanical: sharper read (handled implicitly via flavour)
  }

  renderPlayers();
  await wait(800);
  pip.classList.remove('active');
  return result;
}

function peekNextCommunityCard() {
  // account for the burn card before the next street
  const need = state.street === 'preflop' ? 1 : 1; // index after burn
  // top of deck is deck[length-1]; burn is that, next is below
  const top = state.deck.length - 1;
  return state.deck[top - 1] || state.deck[top] || null;
}

// ---- human ability ----
async function useHumanAbility() {
  const p = state.players[0];
  if (p.abilityUsed || !humanResolver) return;
  p.abilityUsed = true;
  const info = abilityInfo(p.ability);
  const pod = podEl(0);
  pod.querySelector('.ability-pip').classList.add('spent');
  abilityFX(pod.querySelector('.avatar'), info.color);
  updateAbilityButton();

  if (p.ability === 'mindseye') {
    // reveal all opponents' hole cards for the rest of the hand
    inHandPlayers().forEach((o) => {
      if (o.seat === 0) return;
      (o._cardEls || []).forEach((el) => { el.classList.add('mind-read'); revealCardEl(el); });
    });
    toast("Mind's Eye — opponents laid bare.");
    logLine(`<b>You</b> open the <i>Mind's Eye</i>. The table's secrets unravel.`, 'ability');
  } else if (p.ability === 'oracle') {
    showForesight();
    toast('Oracle — the future is revealed.');
    logLine(`<b>You</b> invoke the <i>Oracle</i>. The cards to come shimmer into view.`, 'ability');
  } else if (p.ability === 'fortune') {
    // redraw both hole cards
    const newCards = [state.deck.pop(), state.deck.pop()];
    for (let i = 0; i < 2; i++) {
      const el = p._cardEls[i];
      if (el) {
        el.classList.remove('revealed');
        await wait(220);
        p.holeCards[i] = newCards[i];
        setCardFace(el, newCards[i]);
        el.classList.add('dealt-pop');
        revealCardEl(el);
      }
    }
    sparkleBurst(pod.querySelector('.pod-cards'), info.color, 14);
    toast("Fate's Hand — your stars, rewritten.");
    logLine(`<b>You</b> call on <i>Fate's Hand</i> and redraw your hole cards.`, 'ability');
  }

  // refresh the human controls (ability now spent), keep waiting for the action
  setupHumanControls(p);
}

// Oracle foresight strip — show remaining community cards
function showForesight() {
  clearForesight();
  // determine remaining board cards from the deck, accounting for burns
  const remaining = 5 - state.community.length;
  if (remaining <= 0) { toast('The board is already complete.'); return; }
  const future = [];
  let idx = state.deck.length - 1;
  // simulate the dealing order: burn, then cards, per street
  const order = [];
  // flop needs 3, turn 1, river 1; but only those not yet dealt
  let toDeal = remaining;
  // pattern of burns: one burn before flop, turn, river respectively
  // walk down the deck mirroring advanceStreet
  let community = state.community.length;
  let pointer = state.deck.length - 1;
  function take() { return state.deck[pointer--]; }
  if (community === 0) { take(); for (let i = 0; i < 3; i++) future.push(take()); community = 3; }
  if (community === 3 && future.length < remaining) { take(); future.push(take()); community = 4; }
  if (community === 4 && future.length < remaining) { take(); future.push(take()); community = 5; }

  foresightStrip = document.createElement('div');
  foresightStrip.style.cssText =
    'position:absolute;left:50%;top:16%;transform:translateX(-50%);display:flex;gap:8px;z-index:9;align-items:center;';
  const label = document.createElement('div');
  label.textContent = 'FORESEEN';
  label.style.cssText =
    'font-family:var(--f-display);font-size:10px;letter-spacing:.25em;color:var(--cyan);margin-right:6px;text-shadow:0 0 12px rgba(110,231,240,.6);';
  foresightStrip.appendChild(label);
  future.slice(0, remaining).forEach((c) => {
    const el = createCardEl(c, { faceUp: true });
    el.classList.add('future-peek');
    el.style.width = '44px'; el.style.height = '62px';
    el.querySelector('.card-pip').style.fontSize = '22px';
    foresightStrip.appendChild(el);
  });
  $('#scene').appendChild(foresightStrip);
}
function clearForesight() {
  if (foresightStrip) { foresightStrip.remove(); foresightStrip = null; }
}

// ---------- human controls ----------
function humanDecision(p) {
  return new Promise((resolve) => {
    humanResolver = (decision) => {
      humanResolver = null;
      disableControls();
      resolve(decision);
    };
    setupHumanControls(p);
  });
}

function setupHumanControls(p) {
  const toCall = Math.max(0, state.currentBet - p.bet);
  const callAmt = Math.min(toCall, p.chips);
  const allInTo = p.bet + p.chips;
  let minRaiseTo = state.currentBet + state.minRaise;
  if (minRaiseTo > allInTo) minRaiseTo = allInTo;
  const canRaise = p.chips > callAmt && allInTo > state.currentBet;

  const fold = $('#btn-fold');
  const check = $('#btn-check');
  const raise = $('#btn-raise');
  const ability = $('#btn-ability');

  fold.disabled = false;
  fold.onclick = () => { if (humanResolver) { Sound.play('button'); humanResolver({ action: 'fold' }); } };

  check.disabled = false;
  if (toCall <= 0) {
    check.textContent = 'Check';
    check.onclick = () => { if (humanResolver) { Sound.play('button'); humanResolver({ action: 'check' }); } };
  } else {
    check.textContent = 'Call ' + formatChips(callAmt);
    check.onclick = () => { if (humanResolver) { Sound.play('button'); humanResolver({ action: 'call' }); } };
  }

  const shaper = $('#bet-shaper');
  if (canRaise) {
    raise.disabled = false;
    shaper.classList.remove('hidden');
    const slider = $('#bet-slider');
    slider.min = String(minRaiseTo);
    slider.max = String(allInTo);
    slider.step = String(Math.max(1, Math.round(state.bigBlind / 2)));
    if (+slider.value < minRaiseTo || +slider.value > allInTo) slider.value = String(minRaiseTo);
    const refresh = () => {
      let v = +slider.value;
      if (v >= allInTo) { $('#bet-amount').textContent = formatChips(allInTo) + ' (All-In)'; raise.textContent = 'All-In'; }
      else { $('#bet-amount').textContent = formatChips(v); raise.textContent = 'Raise'; }
    };
    slider.oninput = refresh;
    refresh();
    buildQuickBets(p, minRaiseTo, allInTo, slider, refresh);
    raise.onclick = () => {
      if (!humanResolver) return;
      Sound.play('button');
      const v = +slider.value;
      humanResolver({ action: 'raise', amount: v });
    };
  } else {
    raise.disabled = true;
    shaper.classList.add('hidden');
  }

  updateAbilityButton();
}

function buildQuickBets(p, minTo, maxTo, slider, refresh) {
  const q = $('#bet-quick');
  q.innerHTML = '';
  const pot = livePot();
  const callAmt = Math.max(0, state.currentBet - p.bet);
  const opts = [
    { label: '½ Pot', to: state.currentBet + Math.round(0.5 * (pot + callAmt)) },
    { label: 'Pot', to: state.currentBet + (pot + callAmt) },
    { label: '2× Pot', to: state.currentBet + 2 * (pot + callAmt) },
    { label: 'All-In', to: maxTo }
  ];
  opts.forEach((o) => {
    const v = Math.max(minTo, Math.min(maxTo, o.to));
    const b = document.createElement('button');
    b.textContent = o.label;
    b.onclick = () => { Sound.play('hover'); slider.value = String(v); refresh(); };
    q.appendChild(b);
  });
}

function updateAbilityButton() {
  const p = state.players[0];
  const ability = $('#btn-ability');
  const info = abilityInfo(p.ability);
  ability.querySelector('.ab-glyph').textContent = info.glyph;
  if (p.abilityUsed) {
    ability.querySelector('.ab-text').textContent = 'Used';
    ability.classList.add('spent');
    ability.disabled = true;
  } else {
    ability.querySelector('.ab-text').textContent = info.name;
    ability.classList.remove('spent');
    ability.disabled = !humanResolver;
    ability.onclick = () => { Sound.play('ability'); useHumanAbility(); };
  }
}

function disableControls() {
  $('#btn-fold').disabled = true;
  $('#btn-check').disabled = true;
  $('#btn-raise').disabled = true;
  $('#btn-ability').disabled = true;
  $('#bet-shaper').classList.add('hidden');
  setActionMessage('');
}

// ---------- controls init (wired once) ----------
function initGameControls() {
  $('#summary-next').onclick = () => { Sound.play('button'); closeSummaryAndContinue(); };

  $('#btn-sound').onclick = () => toggleSound();
  $('#menu-sound') && ($('#menu-sound').onclick = () => toggleSound());

  $('#btn-menu').onclick = () => openMenu();
  $('#menu-resume').onclick = () => { Sound.play('button'); $('#menu-modal').classList.add('hidden'); };
  $('#menu-quit').onclick = () => location.reload();
}

function toggleSound() {
  const on = !Sound.isEnabled();
  Sound.setEnabled(on);
  $('#btn-sound').textContent = on ? '♪' : '♯';
  $('#btn-sound').classList.toggle('off', !on);
  const ms = $('#menu-sound'); if (ms) ms.textContent = 'Sound: ' + (on ? 'On' : 'Off');
}

function openMenu() {
  const human = state.players[0];
  const info = abilityInfo(human.ability);
  $('#menu-rules').innerHTML =
    `<b>Your Power · ${info.name}</b><br>${info.desc}<br><br>` +
    `<b>Goal</b><br>Bust every celestial rival and claim the table. Lose your stack and the void claims you.`;
  $('#menu-modal').classList.remove('hidden');
}
