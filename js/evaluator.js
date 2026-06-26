/* ============================================================
   evaluator.js — Poker hand evaluation (5 best of 7)
   Returns a comparable score array: [category, ...tiebreakers]
   category: 8 straight flush, 7 quads, 6 full house, 5 flush,
             4 straight, 3 trips, 2 two pair, 1 pair, 0 high card
   ============================================================ */

const HAND_CATEGORY_NAMES = [
  'High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight',
  'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'
];

// Evaluate exactly 5 cards -> score array
function evaluate5(cards) {
  const ranks = cards.map(c => c.rank).sort((a, b) => b - a);
  const suits = cards.map(c => c.suit);
  const isFlush = suits.every(s => s === suits[0]);

  const uniq = [...new Set(ranks)].sort((a, b) => b - a);

  // Straight detection (with wheel A-2-3-4-5)
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (uniq[0] - uniq[4] === 4) straightHigh = uniq[0];
    else if (uniq[0] === 14 && uniq[1] === 5 && uniq[4] === 2) straightHigh = 5;
  }
  const isStraight = straightHigh > 0;

  // Rank frequency map
  const countMap = {};
  for (const r of ranks) countMap[r] = (countMap[r] || 0) + 1;
  // sort by count desc, then rank desc
  const counts = Object.keys(countMap)
    .map(r => [parseInt(r, 10), countMap[r]])
    .sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  if (isStraight && isFlush) return [8, straightHigh];
  if (counts[0][1] === 4) return [7, counts[0][0], counts[1][0]];
  if (counts[0][1] === 3 && counts[1][1] === 2) return [6, counts[0][0], counts[1][0]];
  if (isFlush) return [5, ranks[0], ranks[1], ranks[2], ranks[3], ranks[4]];
  if (isStraight) return [4, straightHigh];
  if (counts[0][1] === 3) return [3, counts[0][0], counts[1][0], counts[2][0]];
  if (counts[0][1] === 2 && counts[1][1] === 2)
    return [2, counts[0][0], counts[1][0], counts[2][0]];
  if (counts[0][1] === 2)
    return [1, counts[0][0], counts[1][0], counts[2][0], counts[3][0]];
  return [0, ranks[0], ranks[1], ranks[2], ranks[3], ranks[4]];
}

// Compare two score arrays. Positive if a beats b.
function compareScores(a, b) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] || 0;
    const bv = b[i] || 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

// indices of 5-card combos from 7 cards
const COMBOS_7C5 = (function () {
  const out = [];
  for (let a = 0; a < 7; a++)
    for (let b = a + 1; b < 7; b++)
      for (let c = b + 1; c < 7; c++)
        for (let d = c + 1; d < 7; d++)
          for (let e = d + 1; e < 7; e++)
            out.push([a, b, c, d, e]);
  return out;
})();

// Best 5-card hand from up to 7 cards. Returns { score, cards, category, name }
function bestHand(allCards) {
  let bestScore = null;
  let bestCards = null;

  if (allCards.length <= 5) {
    bestScore = evaluate5(allCards);
    bestCards = allCards.slice();
  } else if (allCards.length === 6) {
    for (let skip = 0; skip < 6; skip++) {
      const five = allCards.filter((_, i) => i !== skip);
      const s = evaluate5(five);
      if (!bestScore || compareScores(s, bestScore) > 0) {
        bestScore = s; bestCards = five;
      }
    }
  } else {
    // exactly 7
    for (const combo of COMBOS_7C5) {
      const five = [
        allCards[combo[0]], allCards[combo[1]], allCards[combo[2]],
        allCards[combo[3]], allCards[combo[4]]
      ];
      const s = evaluate5(five);
      if (!bestScore || compareScores(s, bestScore) > 0) {
        bestScore = s; bestCards = five;
      }
    }
  }

  return {
    score: bestScore,
    cards: bestCards,
    category: bestScore[0],
    name: describeHand(bestScore)
  };
}

// Human-readable description of a hand from its score array
function describeHand(score) {
  const cat = score[0];
  switch (cat) {
    case 8:
      if (score[1] === 14) return 'Royal Flush';
      return 'Straight Flush, ' + RANK_WORD_SINGLE[score[1]] + ' high';
    case 7:
      return 'Four of a Kind, ' + RANK_WORDS[score[1]];
    case 6:
      return 'Full House, ' + RANK_WORDS[score[1]] + ' over ' + RANK_WORDS[score[2]];
    case 5:
      return 'Flush, ' + RANK_WORD_SINGLE[score[1]] + ' high';
    case 4:
      return 'Straight, ' + RANK_WORD_SINGLE[score[1]] + ' high';
    case 3:
      return 'Three of a Kind, ' + RANK_WORDS[score[1]];
    case 2:
      return 'Two Pair, ' + RANK_WORDS[score[1]] + ' & ' + RANK_WORDS[score[2]];
    case 1:
      return 'Pair of ' + RANK_WORDS[score[1]];
    default:
      return RANK_WORD_SINGLE[score[1]] + ' high';
  }
}
