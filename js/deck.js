/* ============================================================
   deck.js — Cards, deck construction, shuffling, formatting
   Stardust Hold'em
   ============================================================ */

// Suit indices: 0 = spades, 1 = hearts, 2 = diamonds, 3 = clubs
const SUIT_GLYPHS = ['♠', '♥', '♦', '♣']; // ♠ ♥ ♦ ♣
const SUIT_NAMES  = ['spades', 'hearts', 'diamonds', 'clubs'];
const SUIT_COLORS = ['dark', 'red', 'red', 'dark'];

const RANK_LABELS = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
  10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A'
};

const RANK_WORDS = {
  2: 'Twos', 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens',
  8: 'Eights', 9: 'Nines', 10: 'Tens', 11: 'Jacks', 12: 'Queens',
  13: 'Kings', 14: 'Aces'
};

const RANK_WORD_SINGLE = {
  2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven',
  8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Jack', 12: 'Queen',
  13: 'King', 14: 'Ace'
};

function makeCard(rank, suit) {
  return {
    rank,
    suit,
    id: rank + '-' + suit,
    label: RANK_LABELS[rank],
    glyph: SUIT_GLYPHS[suit],
    color: SUIT_COLORS[suit]
  };
}

function createDeck() {
  const deck = [];
  for (let s = 0; s < 4; s++) {
    for (let r = 2; r <= 14; r++) {
      deck.push(makeCard(r, s));
    }
  }
  return deck;
}

// Fisher-Yates shuffle (in place), returns the same array
function shuffle(deck) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

function cardKey(card) {
  return card.rank + '-' + card.suit;
}

// Quick text form for logs e.g. "A♠"
function cardText(card) {
  return card.label + card.glyph;
}
