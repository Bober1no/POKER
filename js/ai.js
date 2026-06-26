/* ============================================================
   ai.js — Equity estimation + personality-driven decisions
   ============================================================ */

// ---- Personality definitions -------------------------------
// aggression   : how big/often it raises
// bluffFreq    : chance to bet/raise with weak holdings
// callTightness: >1 needs better than pot odds to call; <1 calls loose
// betThreshold : equity needed to bet when checked to
// raiseThresh  : equity needed to raise for value
// variance     : random noise added to perceived equity
const PERSONALITIES = {
  vega: {
    key: 'vega', name: 'Vega', title: 'The Calculator', glyph: '✦',
    color: '#6ee7f0', accent: '#9af6ff',
    blurb: 'Plays pure mathematics. Pot odds are gospel; emotion is noise.',
    aggression: 0.55, bluffFreq: 0.05, callTightness: 1.0,
    betThreshold: 0.60, raiseThresh: 0.70, variance: 0.04,
    ability: 'oracle'
  },
  nyx: {
    key: 'nyx', name: 'Nyx', title: 'The Veilweaver', glyph: '☾',
    color: '#c792ff', accent: '#e6c8ff',
    blurb: 'A creature of deception. Half her bets are smoke; good luck reading which.',
    aggression: 0.72, bluffFreq: 0.34, callTightness: 0.85,
    betThreshold: 0.44, raiseThresh: 0.58, variance: 0.15,
    ability: 'veil'
  },
  ares: {
    key: 'ares', name: 'Ares', title: 'The Comet', glyph: '☄',
    color: '#ff7a59', accent: '#ffb199',
    blurb: 'Relentless pressure. Raises first, asks questions never.',
    aggression: 0.92, bluffFreq: 0.24, callTightness: 0.82,
    betThreshold: 0.40, raiseThresh: 0.54, variance: 0.10,
    ability: 'fortune'
  },
  atlas: {
    key: 'atlas', name: 'Atlas', title: 'The Monolith', glyph: '🪐',
    color: '#f0d878', accent: '#ffe9a8',
    blurb: 'Immovable and patient. Folds the galaxy, then crushes you with the nuts.',
    aggression: 0.38, bluffFreq: 0.03, callTightness: 1.18,
    betThreshold: 0.66, raiseThresh: 0.80, variance: 0.04,
    ability: 'mindseye'
  }
};

const BOT_ORDER = ['atlas', 'vega', 'nyx', 'ares'];

// ---- Equity estimation (Monte Carlo) -----------------------
// hole: 2 cards, community: 0..5 cards, numOpponents >=1
// dead: extra cards to exclude (e.g. cards revealed elsewhere) -- optional
function estimateEquity(hole, community, numOpponents, iters, dead) {
  if (numOpponents < 1) return 1;
  iters = iters || 140;

  // Build available deck excluding known cards
  const used = new Set();
  for (const c of hole) used.add(c.id);
  for (const c of community) used.add(c.id);
  if (dead) for (const c of dead) used.add(c.id);

  const available = [];
  for (let s = 0; s < 4; s++)
    for (let r = 2; r <= 14; r++) {
      const id = r + '-' + s;
      if (!used.has(id)) available.push(makeCard(r, s));
    }

  const boardNeeded = 5 - community.length;
  const drawCount = numOpponents * 2 + boardNeeded;

  let wins = 0, ties = 0;

  for (let it = 0; it < iters; it++) {
    // partial Fisher-Yates to pick `drawCount` random cards
    const n = available.length;
    for (let i = 0; i < drawCount; i++) {
      const j = i + Math.floor(Math.random() * (n - i));
      const tmp = available[i]; available[i] = available[j]; available[j] = tmp;
    }

    let p = 0;
    const fullBoard = community.slice();
    for (let i = 0; i < boardNeeded; i++) fullBoard.push(available[p++]);

    const heroScore = bestHand(hole.concat(fullBoard)).score;

    let heroBeatsAll = true;
    let tie = false;
    for (let o = 0; o < numOpponents; o++) {
      const oppHole = [available[p++], available[p++]];
      const oppScore = bestHand(oppHole.concat(fullBoard)).score;
      const cmp = compareScores(heroScore, oppScore);
      if (cmp < 0) { heroBeatsAll = false; break; }
      if (cmp === 0) tie = true;
    }

    if (heroBeatsAll) {
      if (tie) ties++; else wins++;
    }
  }

  return (wins + ties * 0.5) / iters;
}

// ---- Decision logic ----------------------------------------
// Returns { action: 'fold'|'check'|'call'|'raise'|'allin', amount, note }
// ctx: { toCall, pot, minRaise, currentBet, bigBlind, street,
//        playerChips, activeOpponents, equity }
function decideAction(personality, ctx) {
  const p = personality;
  const { toCall, pot, minRaise, currentBet, bigBlind } = ctx;
  const chips = ctx.playerChips;
  const street = ctx.street;

  // Perceived equity with personality noise (clamped)
  let eq = ctx.equity + (Math.random() - 0.5) * 2 * p.variance;
  eq = Math.max(0, Math.min(1, eq));

  const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;
  const canAfford = (amt) => amt <= chips;

  // Helper to build a value/bluff raise sizing
  function buildRaise(strength) {
    // base raise relative to pot, scaled by aggression and strength
    let frac = 0.5 + p.aggression * 0.6 * strength; // ~0.5..1.4 of pot
    frac = Math.max(0.4, Math.min(1.5, frac));
    let target = Math.round((pot + toCall * 2) * frac);
    // Make it a "to" amount: current highest bet + raise size
    let raiseTo = currentBet + Math.max(minRaise, target);
    // round to nearest big blind for cleanliness, then never dip below the legal minimum
    raiseTo = Math.round(raiseTo / bigBlind) * bigBlind;
    raiseTo = Math.max(raiseTo, currentBet + minRaise);
    const cost = raiseTo - ctx.alreadyIn; // chips needed from player now
    if (cost >= chips) {
      return { action: 'allin', amount: chips, note: 'shoves all-in' };
    }
    return { action: 'raise', amount: raiseTo, note: 'raises' };
  }

  // --- No bet to call: check or bet ---
  if (toCall === 0) {
    const wantsValue = eq > p.betThreshold;
    const wantsBluff = street !== 'preflop' && Math.random() < p.bluffFreq;
    if ((wantsValue || wantsBluff) && chips > minRaise) {
      const strength = wantsValue ? (eq - 0.4) / 0.6 : 0.35;
      return buildRaise(Math.max(0.2, strength));
    }
    return { action: 'check', amount: 0, note: 'checks' };
  }

  // --- Facing a bet ---
  // Cost relative to stack (commitment pressure)
  const commit = toCall / (chips + 0.0001);

  // Strong value: raise
  if (eq > p.raiseThresh && chips > toCall + minRaise) {
    // sometimes just call to trap (passive personalities)
    if (Math.random() < (1 - p.aggression) * 0.35) {
      return { action: 'call', amount: Math.min(toCall, chips), note: 'calls' };
    }
    return buildRaise((eq - 0.5) / 0.5);
  }

  // Bluff raise (occasionally, with weak hands, not when facing huge bets)
  if (eq < potOdds * 0.8 && commit < 0.5 &&
      Math.random() < p.bluffFreq * 0.45 && chips > toCall + minRaise) {
    return buildRaise(0.3);
  }

  // Call if equity justifies pot odds (adjusted by tightness)
  const threshold = potOdds * p.callTightness;
  if (eq >= threshold) {
    // implied odds bump on early streets with drawing hands
    return { action: 'call', amount: Math.min(toCall, chips), note: 'calls' };
  }

  // Small calls (cheap relative to stack) for non-rocks
  if (commit < 0.04 && eq > 0.18 && p.callTightness < 1.1) {
    return { action: 'call', amount: Math.min(toCall, chips), note: 'calls' };
  }

  return { action: 'fold', amount: 0, note: 'folds' };
}

// ---- When should a bot use its special ability? ------------
// Returns true if the bot decides to activate now.
function botWantsAbility(personality, ctx) {
  if (ctx.abilityUsed) return false;
  const p = personality;
  const potBig = ctx.pot >= ctx.bigBlind * 14;
  const closeSpot = ctx.equity > 0.30 && ctx.equity < 0.62;

  switch (p.ability) {
    case 'oracle': // Vega — peek next street when pot matters and decision close
      return ctx.street !== 'river' && potBig && closeSpot && Math.random() < 0.6;
    case 'veil': // Nyx — cloak when about to run a big bluff
      return ctx.street !== 'preflop' && ctx.equity < 0.40 && potBig && Math.random() < 0.5;
    case 'fortune': // Ares — redraw a weak hole card preflop/flop
      return (ctx.street === 'preflop' || ctx.street === 'flop') &&
             ctx.equity < 0.34 && ctx.toCall > 0 && Math.random() < 0.55;
    case 'mindseye': // Atlas — read an opponent in a meaningful pot
      return potBig && ctx.toCall > 0 && closeSpot && Math.random() < 0.5;
    default:
      return false;
  }
}
