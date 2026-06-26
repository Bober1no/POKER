/* ============================================================
   abilities.js — Astral Powers (special ability definitions)
   Mechanics that touch game state live in game.js; this module
   holds the metadata, flavour, and selection pool.
   ============================================================ */

const ABILITIES = {
  mindseye: {
    key: 'mindseye',
    name: "Mind's Eye",
    glyph: '👁',
    color: '#c792ff',
    tagline: 'Pierce the veil.',
    desc: "Reveal every opponent's hole cards for the rest of this hand.",
    botDesc: 'Reads an opponent like an open book.'
  },
  oracle: {
    key: 'oracle',
    name: 'Oracle',
    glyph: '🔮',
    color: '#6ee7f0',
    tagline: 'See what the void will deal.',
    desc: 'Reveal every community card still to come this hand.',
    botDesc: 'Glimpses the cards the future holds.'
  },
  fortune: {
    key: 'fortune',
    name: "Fate's Hand",
    glyph: '✷',
    color: '#ff7a59',
    tagline: 'Rewrite your stars.',
    desc: 'Discard and redraw both of your hole cards, once.',
    botDesc: 'Rewrites a card the stars dealt wrong.'
  },
  veil: {
    key: 'veil',
    name: 'Eclipse Veil',
    glyph: '☾',
    color: '#9af6ff',
    tagline: 'Vanish into shadow.',
    desc: 'Cloak your chips and bets in shadow for the rest of this hand.',
    botDesc: 'Cloaks her stack so no read survives.'
  }
};

// Abilities the human may choose from at the start of a game.
const HUMAN_ABILITY_POOL = ['mindseye', 'oracle', 'fortune'];

function abilityInfo(key) {
  return ABILITIES[key] || ABILITIES.mindseye;
}
